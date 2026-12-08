/**
 * Админка конструктора КП. Все данные — через API (бэкенд api/, NestJS + SQLite на сервере):
 * справочник цен, реестр КП, учётки, журнал. Авторизация серверная: сессия в cookie kp_session,
 * пароли — scrypt-хэши в базе, никаких списков пользователей в коде.
 *
 * Коды ответа, на которые здесь реагируем: 401 — входа нет (час сел), 403 — не та роль,
 * 423 — выданный пароль ещё не сменили, 409 — справочник изменил кто-то другой, 429 — перебор пароля.
 */
const API_BASE = "/api";   // адреса абсолютные: разделы админки лежат по своим путям (/admin/managers)

class ApiError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

async function api(path, options = {}) {
    const init = { method: options.method || "GET", credentials: "same-origin", headers: {} };
    if (options.body !== undefined) {
        init.headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(options.body);
    }

    const response = await fetch(`${API_BASE}${path}`, init).catch(() => null);
    if (!response) throw new ApiError(0, "Сервер не отвечает — проверьте соединение и повторите");
    if (response.status === 204) return null;

    const text = await response.text();
    let payload = null;
    if (text) {
        try { payload = JSON.parse(text); } catch (e) { payload = text; }
    }

    if (!response.ok) {
        // сервер отвечает и message, и error (Nest): читаем оба, иначе человек видит «Ошибка 400»;
        // 5xx — это сбой сервера, а не ошибка формы: свои слова и приглашение повторить
        const serverMessage = response.status < 500 && payload && (payload.message || payload.error);
        const message = serverMessage ||
            (response.status === 401 ? "Сессия истекла — войдите заново" : "") ||
            (response.status === 403 ? "Недостаточно прав" : "") ||
            (response.status >= 500 ? `Сервер ошибается (${response.status}) — попробуйте ещё раз` : "") ||
            `Ошибка ${response.status}`;
        throw new ApiError(response.status, Array.isArray(message) ? message.join("; ") : message);
    }
    return payload;
}

/**UTF-8 строка в base64 — так справочник уходит на сервер (в API принято и то и другое) */
function toBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
}

async function loadData() {
    // справочник пришёл вместе со страницей: сервер его уже прочитал, второго запроса нет
    if (window.__ADMIN_DATA__) return window.__ADMIN_DATA__;
    // запасной путь (например, страница отдана без данных) — тот же адрес, что у конструктора
    const response = await fetch("/data.json?v=" + Date.now(), { credentials: "same-origin" });
    if (!response.ok) throw new Error("Не удалось получить справочник: HTTP " + response.status);
    return await response.json();
}

const DEFAULT_DIRECTIONS = [
    { id: "kor2", name: "КОР-2", label: "Основной продукт" },
    { id: "discovery", name: "Дискавери", label: "Дискавери-продукты" },
    { id: "active", name: "Активные", label: "Активные продажи" },
    { id: "service", name: "Сервисные", label: "Сервисные продажи" }
];

/**
 * Направления читаются из справочника, а не только из кода: иначе переименование,
 * сделанное в админке, жило бы до первой перезагрузки страницы.
 * Если в справочнике их нет — берём четыре вида КП, которые знает калькулятор.
 */
let DIRECTIONS = DEFAULT_DIRECTIONS.slice();

function useCatalogDirections(catalog) {
    const stored = catalog && Array.isArray(catalog.directions) && catalog.directions.length ? catalog.directions : null;
    const list = stored || DEFAULT_DIRECTIONS;
    DIRECTIONS = list.map(item => ({ id: String(item.id), name: String(item.name || item.id), label: String(item.label || "") }));
    if (!stored) catalog.directions = DIRECTIONS.map(item => ({ ...item }));
}

let currentUser = null;
let dataSha = null;          // версия справочника, которую прочитали: без неё сохранение нельзя
let dataUpdatedAt = null;
let adminData = null;
let savedSnapshot = null;    // справочник в том виде, в каком его приняла база: по нему видно несохранённые правки
let proposalsData = null;    // {rows: [...]} из /api/proposals
let statsData = null;
let usersData = null;      // список учёток ещё не дочитан из API: пустой массив на этом месте выглядел бы
                           // как «прочитано, но пусто», и повторного запроса бы не случилось
let journalData = [];
let journalOffset = 0;
let journalTotal = 0;
const JOURNAL_PAGE = 100;
let dashboardStats = null;   // цифры за 30 дней: их рисуют карточки обзора

const ROLE_NAMES = { superadmin: "Суперадмин", rop: "Руководитель отдела", manager: "Менеджер" };

/** ответ /api/me и /api/login приводим к тому виду, с которым работает остальной код админки */
function toAdminUser(payload) {
    // сервер отдаёт пользователя плоско; обёртку { user: … } тоже принимаем, чтобы не упасть на старой версии API
    const me = payload && payload.user ? payload.user : payload;
    return {
        id: me.id,
        email: me.email,
        name: me.fullName,
        role: me.role,
        directions: me.departments || [],
        mustChangePassword: !!me.mustChangePassword
    };
}

async function login(email, password) {
    const me = await api("/login", { method: "POST", body: { email, password } });
    return toAdminUser(me);
}

/** обязательная смена выданного пароля: до неё сервер не пускает ни в один раздел */
async function changePassword(current, next) {
    await api("/password", { method: "POST", body: { current, next } });
}

function hasDirectionAccess(directionId) {
    if (!currentUser) return false;
    return currentUser.role === "superadmin" || currentUser.directions.includes(directionId);
}

function getAccessibleDirections() {
    if (!currentUser) return [];
    if (currentUser.role === "superadmin") return DIRECTIONS;
    return DIRECTIONS.filter(d => currentUser.directions.includes(d.id));
}

/**
 * Разметка админки лежит в views/ по файлу на раздел, поэтому на странице есть только элементы
 * своего раздела: навешивать обработчики на всё подряд нельзя — половинки элементов нет.
 */
function on(id, event, handler) {
    const el = document.getElementById(id);
    if (el) el.addEventListener(event, handler);
    return el;
}

/** Tab не уходит из модального окна под подложку: на крайних точках переносим фокус в другую сторону */
function wireModalFocusTrap() {
    document.addEventListener("keydown", (e) => {
        if (e.key !== "Tab") return;
        const overlay = document.getElementById("modalOverlay");
        if (!overlay || overlay.style.display === "none") return;
        const focusables = Array.from(overlay.querySelectorAll("button, input, select, textarea, a[href]"))
            .filter(node => !node.disabled && node.offsetParent !== null);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        else if (!overlay.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    });
}

/** генерация пароля и копирование выданного: кнопки живут внутри модалки, поэтому через делегирование */
function wireModalButtons() {
    document.addEventListener("click", (e) => {
        const target = e.target.closest("button");
        if (!target) return;
        if (target.id === "genPasswordBtn") {
            const input = document.getElementById("userPassword");
            if (input) { input.value = generatePassword(); input.focus(); }
        }
        if (target.id === "copyIssuedPasswordBtn") {
            const input = document.getElementById("issuedPassword");
            if (!input) return;
            navigator.clipboard.writeText(input.value).then(
                () => notify("Пароль скопирован", true),
                () => notify("Браузер не дал скопировать — выделите пароль вручную")
            );
        }
    });
}

/** генерация пароля тем же алфавитом, что и серверный readablePassword: читается вслух, без путаницы */
function generatePassword(length = 12) {
    const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    const bytes = new Uint8Array(length * 2);
    crypto.getRandomValues(bytes);
    let out = "";
    for (let i = 0; i < bytes.length && out.length < length; i++) out += alphabet[bytes[i] % alphabet.length];
    return out;
}

async function init() {
    // экран входа и страница смены выданного пароля — отдельные страницы (views/login.hbs,
    // views/change_password.hbs): админного каркаса в них нет, здесь только их формы
    if (!document.getElementById("adminLayout")) {
        on("loginForm", "submit", handleLogin);
        on("changePasswordForm", "submit", handleChangePassword);
        on("logoutBtn", "click", handleLogout);
        return;
    }

    on("logoutBtn", "click", handleLogout);
    on("modalClose", "click", closeModal);
    on("modalCancel", "click", closeModal);

    // esc и клик по подложке закрывают окно: для диалогов подтверждения это «отменить»
    document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        const overlay = document.getElementById("modalOverlay");
        if (!overlay || overlay.style.display === "none") return;
        if (pendingConfirm) pendingConfirm();
        else closeModal();
    });
    document.getElementById("modalOverlay").addEventListener("click", (e) => {
        if (e.target !== e.currentTarget) return;
        if (pendingConfirm) pendingConfirm();
        else closeModal();
    });
    wireModalFocusTrap();
    wireModalButtons();

    // пункты меню — обычные ссылки на разделы: адрес раздела показывает сервер, а не переключает скрипт
    on("addManagerBtn", "click", () => openManagerModal());
    on("addOfferBtn", "click", () => openOfferModal());
    on("addBonusBtn", "click", () => openBonusModal());
    on("addUserBtn", "click", () => openUserModal());
    on("usersTable", "click", handleUserAction);
    on("changeOwnPasswordBtn", "click", changeOwnPassword);
    on("showCatalogHistoryBtn", "click", showCatalogHistory);
    on("saveCatalogBtn", "click", () => saveData().catch(e => notify(e.message)));
    on("discardCatalogBtn", "click", discardCatalogChanges);

    // правки справочника видны сразу, без кнопки «проверить»: пересчитываем состояние на любое изменение формы
    document.body.addEventListener("input", renderDirty);
    document.body.addEventListener("click", () => setTimeout(renderDirty, 0));
    on("refreshJournalBtn", "click", () => loadJournal(true));
    on("journalApplyBtn", "click", () => loadJournal(true));
    on("journalMoreBtn", "click", () => loadJournal(false, true));
    on("journalActionFilter", "change", () => loadJournal(true));
    on("exportReportCsvBtn", "click", exportReportCsv);

    // фильтр направления: без скрипта он работает кнопкой «Показать» и адресом (?direction=…);
    // скрипт лишь перерисовывает строки сразу, не дожидаясь перезагрузки
    on("managersDirectionFilter", "change", renderManagers);
    on("offersDirectionFilter", "change", renderSpecialOffers);
    on("bonusesDirectionFilter", "change", renderBonuses);

    for (const field of document.querySelectorAll(".report-filters input, .report-filters select")) {
        field.addEventListener("change", () => field.form.requestSubmit());
    }
    on("refreshReportBtn", "click", () => handleReportRefresh());
    on("reportMoreBtn", "click", () => handleReportRefresh(true));

    // строки менеджеров и спецпредложений нарисовал сервер: обработчик висит на контейнере,
    // поэтому видит и те строки, что появились позже (после модалки)
    on("managersTable", "click", handleManagerAction);
    on("offersList", "click", handleOfferAction);

    // кто мы — знает сервер, он положил это в ответ: проверять сессию запросом не нужно
    currentUser = window.__ADMIN_SESSION__ || null;
    if (currentUser) await showAdminLayout();
}

/**
 * Смена выданного пароля — отдельная страница, которую отдаёт сервер: пока пароль свой
 * не поставили, он не показывает ни одного раздела (API на это отвечает 423). Здесь только
 * длины да отправка: после смены сервер закрывает все входы, поэтому возвращаемся на вход.
 */
async function handleChangePassword(e) {
    e.preventDefault();
    const email = document.getElementById("changePasswordEmail").value;
    const current = document.getElementById("currentPassword").value;
    const next = document.getElementById("newPassword").value;
    const repeat = document.getElementById("newPasswordRepeat").value;
    const errorEl = document.getElementById("loginError");

    if (next.length < 8) return showLoginError("Новый пароль короче 8 символов");
    if (next !== repeat) return showLoginError("Новый пароль и повтор не совпадают");
    try {
        await changePassword(current, next);
        window.location.href = `/admin?changed=1&email=${encodeURIComponent(email)}`;
    } catch (err) {
        showLoginError(err.message || "Не удалось сменить пароль");
    }

    function showLoginError(text) {
        errorEl.textContent = text;
        errorEl.style.display = "block";
    }
}

function setPasswordStatus(id, text, ok) {
    const el = document.getElementById(id);
    if (el) {
        el.textContent = text;
        el.style.color = ok === undefined ? "var(--text-secondary)" : (ok ? "var(--success)" : "var(--danger)");
    }
    return el;
}

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const errorEl = document.getElementById("loginError");

    try {
        const user = await login(email, password);
        currentUser = user;
        errorEl.style.display = "none";
        document.getElementById("loginForm").reset();
        if (user.mustChangePassword) {
            // пока выданный пароль не заменён, сервер не отдаёт разделы: он отдаёт страницу смены
            window.location.href = "/admin";
            return;
        }
        // вход открыл доступ к тому адресу, по которому человек пришёл: перечитываем страницу,
        // чтобы сервер отдал нужный раздел с активным пунктом меню
        window.location.reload();
    } catch (err) {
        errorEl.textContent = err.message || "Неверный email или пароль";
        errorEl.style.display = "block";
    }
}

function showLoginScreen() {
    // экрана входа внутри админки больше нет: это отдельная страница, и сервер отдаёт её сам
    window.location.href = "/admin";
}

async function handleLogout() {
    try { await api("/logout", { method: "POST" }); } catch (e) { /* сессию всё равно закрываем */ }
    currentUser = null;
    proposalsData = null;
    statsData = null;
    window.location.href = "/admin";
}

/**
 * Каркас, имя, меню и строки раздела пришли готовым HTML из сервера, справочник — в том же
 * ответе (window.__ADMIN_DATA__). Поэтому здесь нет ни окна ожидания, ни второго кадра:
 * досчитываем только то, что пока считается на клиенте — обзор, бонусы, направления,
 * реестр, журнал и учётки.
 */
async function showAdminLayout() {
    adminData = await loadData();
    useCatalogDirections(adminData);
    savedSnapshot = JSON.parse(JSON.stringify(adminData));
    dataSha = window.__ADMIN_SHA__ || null;
    dataUpdatedAt = window.__ADMIN_UPDATED_AT__ || null;

    const section = window.__ADMIN_SECTION__ || "dashboard";
    if (section === "dashboard") {
        await loadDashboardStats();
        renderDashboard();
    } else if (section === "bonuses") {
        renderBonuses();
    } else if (section === "directions") {
        renderDirections();
    } else if (section === "report") {
        await loadProposalsFromApi();
        populateReportManagerFilter();
        renderReport();
        await loadAnalytics();
    } else if (section === "journal") {
        await loadJournal();
    } else if (section === "users") {
        await renderUsers();
    }
    renderDirty();
}

/** окно обзора — последние 30 дней; сервер считает по тем же строкам, что и отчёт */
async function loadDashboardStats() {
    const to = new Date();
    const from = new Date(to.getTime() - 29 * 86400000);
    const iso = (date) => date.toISOString().slice(0, 10);
    dashWindow = { from: iso(from), to: iso(to) };
    try {
        dashboardStats = await api(`/stats?from=${dashWindow.from}&to=${dashWindow.to}`);
    } catch (e) {
        dashboardStats = null;   // обзор без цифр остаётся рабочим
    }
}

/** окно, показанное на обзоре: те же даты уходят в отчёт при клике по плиткам */
let dashWindow = null;
let dashTilesWired = false;
const SVG_NS = "http://www.w3.org/2000/svg";

/** плитки обзора кликабельны: уходят в отчёт с тем же периодом, что и цифры на плитках */
function wireDashboardTiles() {
    if (dashTilesWired) return;
    const cards = document.querySelectorAll("[data-report-link]");
    if (!cards.length) return;
    dashTilesWired = true;
    cards.forEach(card => card.addEventListener("click", () => {
        // переход через якорь: адрес собираем из своих же дат, но правило не любит присваивание location.href из переменной
        const link = document.createElement("a");
        link.href = "/admin/report?" + new URLSearchParams(dashWindow || {}).toString();
        link.click();
    }));
}

/** спарклайн генераций по дням: инлайн-SVG без внешних библиотек */
function renderDashboardSpark(daily) {
    const box = document.getElementById("dashSpark");
    if (!box) return;
    box.textContent = "";
    if (!Array.isArray(daily) || daily.length < 2) {
        box.textContent = "Дневных данных за период нет";
        return;
    }
    const max = Math.max(...daily.map(d => d.count), 1);
    const width = 300;
    const height = 56;
    const points = daily.map((d, i) => `${((i * width) / (daily.length - 1)).toFixed(1)},${(height - 4 - (d.count / max) * (height - 8)).toFixed(1)}`);
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("class", "spark-svg");
    const area = document.createElementNS(SVG_NS, "path");
    area.setAttribute("d", `M0,${height} L${points.join(" L")} L${width},${height} Z`);
    area.setAttribute("class", "spark-area");
    const line = document.createElementNS(SVG_NS, "path");
    line.setAttribute("d", `M${points.join(" L")}`);
    line.setAttribute("class", "spark-line");
    svg.append(area, line);
    box.appendChild(svg);
    box.appendChild(el("div", "spark-caption", `${daily[0].date} — ${daily[daily.length - 1].date} · максимум ${max} в день`));
}

/**
 * Окна «Загрузка данных…» больше нет: оно само выглядело как смена страницы. Данные приходят
 * с серверным HTML, остальное дорисовывается на месте, не закрывая экран. Функция осталась
 * пустой — вызовы в коде сохранены, чтобы не плохить соседние места; убираются вместе с ними.
 */
function showGlobalLoading(_show) { /* намеренно ничего не делает */ }

function populateDirectionFilters() {
    const directions = getAccessibleDirections();
    ["managersDirectionFilter", "offersDirectionFilter", "bonusesDirectionFilter"].forEach(id => {
        const select = document.getElementById(id);
        if (!select) return;
        const currentValue = select.value;
        select.innerHTML = '<option value="all">Все</option>';
        directions.forEach(d => {
            const option = document.createElement("option");
            option.value = d.id;
            option.textContent = d.name;
            select.appendChild(option);
        });
        select.value = currentValue || "all";
    });
}

function showSection(section) {
    document.querySelectorAll(".admin-section").forEach(s => s.classList.remove("active"));
    document.querySelectorAll(".admin-nav-item").forEach(i => i.classList.remove("active"));

    // блок раздела называется по его адресу: special-offers → special-offersSection
    // (проверка есть в tests/pages_check.py: разнобой здесь молча оставляет раздел пустым)
    const target = document.getElementById(section + "Section");
    if (target) target.classList.add("active");

    const navItem = document.querySelector(`.admin-nav-item[data-section="${section}"]`);
    if (navItem) navItem.classList.add("active");

    if (section === "managers") renderManagers();
    if (section === "special-offers") renderSpecialOffers();
    if (section === "bonuses") renderBonuses();
    if (section === "directions") renderDirections();
    if (section === "settings") renderSettings();
    if (section === "report") showReport();
    if (section === "users") { renderUsers(); loadUsers(); }
    if (section === "journal") loadJournal();
}

function renderDashboard() {
    // сервер рендерит только активную секцию: на чужой странице плиток обзора нет, и падать из-за этого после сохранения нельзя
    if (!document.getElementById("dashboardManagersCount")) return;
    const directions = getAccessibleDirections();
    const managersShown = filterByDirection(adminData.managers, directions).length;
    const managersTotal = (adminData.managers || []).length;
    document.getElementById("dashboardManagersCount").textContent = managersShown;
    document.getElementById("dashboardOffersCount").textContent = filterByDirection(adminData.specialOffers, directions).length;
    document.getElementById("dashboardBonusesCount").textContent = filterByDirection(adminData.bonuses, directions).length;
    renderDashboardSpark(dashboardStats && dashboardStats.daily);
    wireDashboardTiles();

    // сколько видно и по какому основанию: число без пояснения читается как «часть пропала»
    const byDirection = directions
        .map(d => `${d.name} ${(adminData.managers || []).filter(m => (m.directions || []).includes(d.id)).length}`)
        .join(" · ");
    setSectionHeading("dashboard", "Обзор",
        directions.length === DIRECTIONS.length
            ? `видно всех менеджеров справочника (${managersTotal}); по направлениям: ${byDirection}`
            : `показано ${managersShown} из ${managersTotal}: у вас направления ${directions.map(d => d.name).join(", ")}; по направлениям: ${byDirection}`);

    const list = document.getElementById("directionsList");
    list.innerHTML = "";
    directions.forEach(d => {
        const badge = document.createElement("div");
        badge.className = "direction-badge";
        badge.textContent = d.name;
        list.appendChild(badge);
    });

    const totals = dashboardStats && dashboardStats.totals;
    document.getElementById("dashboardDeals30").textContent = totals ? totals.dealsIssued : "—";
    document.getElementById("dashboardSum30").textContent = totals ? formatMoney(totals.sumTotal) : "—";
    document.getElementById("dashboardAvg30").textContent = totals ? formatMoney(totals.avgCheck) : "—";
}

function filterByDirection(items, directions) {
    if (!directions || directions.length === 0) return items;
    const directionIds = directions.map(d => d.id || d);
    return items.filter(item => {
        if (!item.directions || item.directions.length === 0) return true;
        return item.directions.some(d => directionIds.includes(d));
    });
}

function renderManagers() {
    const filter = document.getElementById("managersDirectionFilter").value;
    const total = (adminData.managers || []).length;
    let managers = adminData.managers || [];
    if (filter !== "all") {
        managers = managers.filter(m => m.directions && m.directions.includes(filter));
    }
    setSectionHeading("managers", `Менеджеры: ${managers.length}`,
        filter === "all"
            ? `справочник общий для всей компании, всего ${total}`
            : `${plural(managers.length, "менеджер", "менеджера", "менеджеров")} в направлении «${directionName(filter)}», всего в справочнике ${total}`);

    const tbody = document.querySelector("#managersTable tbody");
    tbody.innerHTML = "";

    if (managers.length === 0) {
        const total = (adminData.managers || []).length;
        tbody.innerHTML = `<tr><td colspan="7" class="empty-state">${total === 0
            ? "Менеджеров нет — добавьте его кнопкой выше"
            : `В направлении «${escapeHtml(directionName(filter))}» менеджеров нет. Всего в справочнике ${total} — снимите фильтр.`}</td></tr>`;
        return;
    }

    managers.forEach(manager => {
        const tr = document.createElement("tr");
        [manager.name, manager.email || "", manager.phone || "", manager.telegram || "", manager.max || "",
            (manager.directions || []).map(d => directionName(d)).join(", ")].forEach(value => tr.appendChild(el("td", "", value)));
        const actionsCell = el("td");
        const btns = el("div", "action-btns");
        btns.append(
            elButton("edit-manager", manager.id, "Изменить"),
            elButton("delete-manager", manager.id, "Удалить", "btn-danger btn-small"));
        actionsCell.appendChild(btns);
        tr.appendChild(actionsCell);
        tbody.appendChild(tr);
    });

    tbody.querySelectorAll("[data-action]").forEach(btn => {
        btn.addEventListener("click", handleManagerAction);
    });

    renderDirty();
}

async function handleManagerAction(e) {
    const action = e.target.dataset.action;
    const id = parseInt(e.target.dataset.id);
    if (action === "edit-manager") {
        openManagerModal(id);
    } else if (action === "delete-manager") {
        if (await confirmDialog("Удаление менеджера", "Удалить менеджера из справочника?", "Удалить")) {
            adminData.managers = adminData.managers.filter(m => m.id !== id);
            saveData();
        }
    }
}

function renderSpecialOffers() {
    const filter = document.getElementById("offersDirectionFilter").value;
    const total = (adminData.specialOffers || []).length;
    let offers = adminData.specialOffers || [];
    if (filter !== "all") {
        offers = offers.filter(o => o.directions && o.directions.includes(filter));
    }
    setSectionHeading("offers", `Спецпредложения: ${offers.length}`,
        filter === "all" ? `в справочнике ${plural(total, "предложение", "предложения", "предложений")}`
            : `в направлении «${directionName(filter)}» всего в справочнике ${total}`);

    const container = document.getElementById("offersList");
    container.innerHTML = "";

    if (offers.length === 0) {
        const total = (adminData.specialOffers || []).length;
        // пустой раздел без объяснения выглядит как потерянные данные: говорим, пуст ли справочник или виноват фильтр
        const box = el("div", "empty-state", total === 0
            ? "Спецпредложений нет ни в одном направлении — добавьте его кнопкой выше"
            : `В направлении «${directionName(filter)}» спецпредложений нет. Всего в справочнике ${total} — снимите фильтр.`);
        container.textContent = "";
        container.appendChild(box);
        return;
    }

    offers.forEach(offer => {
        const card = el("div", "editor-card");
        const header = el("div", "editor-card-header");
        const headWrap = el("div");
        headWrap.append(
            el("div", "editor-card-title", offer.title),
            el("div", "editor-card-subtitle", (offer.directions || []).map(d => directionName(d)).join(", ")));
        header.appendChild(headWrap);
        const body = el("div", "editor-card-body");
        body.appendChild(el("p", "", offer.description));
        (offer.bonuses || []).forEach(b => {
            const block = el("div");
            block.setAttribute("style", "margin-top: 12px; padding: 12px; background: var(--accent-bg); border-radius: 8px;");
            block.appendChild(el("strong", "", b.title));
            if (b.intro) {
                const intro = el("p", "", b.intro);
                intro.style.marginTop = "4px";
                block.appendChild(intro);
            }
            const list = el("ul");
            (b.items || []).forEach(i => list.appendChild(el("li", "", i)));
            block.appendChild(list);
            body.appendChild(block);
        });
        const actions = el("div", "editor-card-actions");
        actions.append(
            elButton("edit-offer", offer.id, "Изменить"),
            elButton("delete-offer", offer.id, "Удалить", "btn-danger btn-small"));
        card.append(header, body, actions);
        container.appendChild(card);
    });

    container.querySelectorAll("[data-action]").forEach(btn => {
        btn.addEventListener("click", handleOfferAction);
    });

    renderDirty();
}

async function handleOfferAction(e) {
    const action = e.target.dataset.action;
    const id = e.target.dataset.id;
    if (action === "edit-offer") {
        openOfferModal(id);
    } else if (action === "delete-offer") {
        if (await confirmDialog("Удаление спецпредложения", "Удалить спецпредложение из справочника?", "Удалить")) {
            adminData.specialOffers = adminData.specialOffers.filter(o => o.id !== id);
            saveData();
        }
    }
}

function renderBonuses() {
    const filter = document.getElementById("bonusesDirectionFilter").value;
    const total = (adminData.bonuses || []).length;
    let bonuses = adminData.bonuses || [];
    if (filter !== "all") {
        bonuses = bonuses.filter(b => b.directions && b.directions.includes(filter));
    }
    setSectionHeading("bonuses", `Бонусы: ${bonuses.length}`,
        filter === "all" ? `в справочнике ${plural(total, "бонус", "бонуса", "бонусов")}`
            : `в направлении «${directionName(filter)}» всего в справочнике ${total}`);

    const container = document.getElementById("bonusesList");
    container.innerHTML = "";

    if (bonuses.length === 0) {
        const total = (adminData.bonuses || []).length;
        const box = el("div", "empty-state", total === 0
            ? "Бонусов нет ни в одном направлении — добавьте его кнопкой выше"
            : `В направлении «${directionName(filter)}» бонусов нет. Всего в справочнике ${total} — снимите фильтр.`);
        container.textContent = "";
        container.appendChild(box);
        return;
    }

    bonuses.forEach(bonus => {
        const card = el("div", "editor-card");
        const header = el("div", "editor-card-header");
        const headWrap = el("div");
        headWrap.append(
            el("div", "editor-card-title", (bonus.icon ? bonus.icon + " " : "") + (bonus.title || "")),
            el("div", "editor-card-subtitle", (bonus.directions || []).map(d => directionName(d)).join(", ")));
        header.appendChild(headWrap);
        const body = el("div", "editor-card-body", bonus.description);
        const actions = el("div", "editor-card-actions");
        actions.append(
            elButton("edit-bonus", bonus.id, "Изменить"),
            elButton("delete-bonus", bonus.id, "Удалить", "btn-danger btn-small"));
        card.append(header, body, actions);
        container.appendChild(card);
    });

    container.querySelectorAll("[data-action]").forEach(btn => {
        btn.addEventListener("click", handleBonusAction);
    });

    renderDirty();
}

async function handleBonusAction(e) {
    const action = e.target.dataset.action;
    const id = e.target.dataset.id;
    if (action === "edit-bonus") {
        openBonusModal(id);
    } else if (action === "delete-bonus") {
        if (await confirmDialog("Удаление бонуса", "Удалить бонус из справочника?", "Удалить")) {
            adminData.bonuses = adminData.bonuses.filter(b => b.id !== id);
            saveData();
        }
    }
}

/**
 * Раздел «Направления»: здесь направление переименовывают и убирают. Рядом — сколько в нём
 * менеджеров и предложений, чтобы решать про пустое направление не на глаз.
 */
function renderDirections() {
    const container = document.getElementById("directionsEditorList");
    container.innerHTML = "";

    DIRECTIONS.forEach((direction, index) => {
        const counters = [
            [plural((adminData.managers || []).filter(m => (m.directions || []).includes(direction.id)).length, "менеджер", "менеджера", "менеджеров")],
            [plural((adminData.specialOffers || []).filter(o => (o.directions || []).includes(direction.id)).length, "спецпредложение", "спецпредложения", "спецпредложений")],
            [plural((adminData.bonuses || []).filter(b => (b.directions || []).includes(direction.id)).length, "бонус", "бонуса", "бонусов")]
        ];
        const inUse = (adminData.managers || []).concat(adminData.specialOffers || [], adminData.bonuses || [])
            .some(item => (item.directions || []).includes(direction.id));
        const button = inUse
            ? '<button class="btn-secondary btn-small" disabled>Направление занято</button>'
            : `<button class="btn-danger btn-small" data-action="delete-direction" data-id="${escapeHtml(direction.id)}">Убрать направление</button>`;

        const card = document.createElement("div");
        card.className = "editor-card";
        card.innerHTML = `
            <div class="editor-card-header">
                <div>
                    <div class="editor-card-title">${escapeHtml(direction.name)}</div>
                    <div class="editor-card-subtitle">${counters.map(pair => pair[0]).join(" · ")}${inUse ? "" : " · в направлении никто не работает"}</div>
                </div>
            </div>
            <div class="editor-card-body">
                <div class="form-row">
                    <div class="form-group">
                        <label>Название</label>
                        <input type="text" data-direction-index="${index}" data-direction-field="name" value="${escapeHtml(direction.name)}">
                    </div>
                    <div class="form-group">
                        <label>Подпись в меню конструктора</label>
                        <input type="text" data-direction-index="${index}" data-direction-field="label" value="${escapeHtml(direction.label)}">
                    </div>
                </div>
                <div class="editor-card-meta">Код направления — <code>${escapeHtml(direction.id)}</code>: на него смотрит калькулятор, его не меняют.</div>
            </div>
            <div class="editor-card-actions">
                ${button}
            </div>
        `;
        container.appendChild(card);
    });

    container.querySelectorAll("[data-direction-index]").forEach(input => {
        input.addEventListener("input", () => {
            const direction = DIRECTIONS[Number(input.dataset.directionIndex)];
            direction[input.dataset.directionField] = input.value;
            adminData.directions = DIRECTIONS.map(item => ({ ...item }));
            renderDirty();
        });
    });

    container.querySelectorAll("[data-action='delete-direction']").forEach(button => {
        button.addEventListener("click", () => deleteDirection(button.dataset.id));
    });

    renderDirty();
}

async function deleteDirection(id) {
    const occupied = ["managers", "specialOffers", "bonuses"].some(key => (adminData[key] || []).some(item => (item.directions || []).includes(id)));
    if (occupied) {
        notify("Направление занято: сначала уберите его у менеджеров и из предложений", false);
        return;
    }
    if (!(await confirmDialog("Убрать направление", "Убрать направление из справочника? Уже выставленные КП от этого не изменятся.", "Убрать"))) return;

    DIRECTIONS = DIRECTIONS.filter(d => d.id !== id);
    adminData.directions = DIRECTIONS.map(item => ({ ...item }));
    renderDirections();
}

/**
 * Панель несохранённых правок. Правку вносят в менеджерах, а кнопку сохранения искали
 * в «Настройках» — отсюда вопрос «что сохранять-то?». Теперь видно, что изменено, там, где работают.
 */
const CATALOG_PART_LABELS = {
    managers: "менеджеры",
    specialOffers: "спецпредложения",
    bonuses: "бонусы",
    directions: "направления",
    features: "услуги",
    discoveryProducts: "дисcovery-продукты",
    clientProblems: "проблемы клиентов",
    clientLogos: "логотипы клиентов",
    sharedContacts: "общие контакты",
    tariffs: "тарифы"
};

function renderDirty() {
    const bar = document.getElementById("unsavedBar");
    const note = document.getElementById("unsavedNote");
    if (!bar || !note || !adminData || !savedSnapshot) return;

    const changed = Object.keys(CATALOG_PART_LABELS)
        .filter(key => JSON.stringify(adminData[key] ?? null) !== JSON.stringify(savedSnapshot[key] ?? null))
        .map(key => CATALOG_PART_LABELS[key]);

    if (!changed.length) {
        bar.style.display = "none";
        return;
    }
    bar.style.display = "flex";
    note.textContent = `Изменено: ${changed.join(", ")}. В конструкторе правка появится после сохранения.`;
}

/** отменить правки = перечитать то, что лежиt в базе: своих черновиков мы не держим */
async function discardCatalogChanges() {
    if (!(await confirmDialog("Отменить правки", "Отменить несохранённые правки и заново прочитать справочник из базы?", "Отменить правки"))) return;
    showGlobalLoading(true);
    try {
        adminData = await loadData();
        useCatalogDirections(adminData);
        savedSnapshot = JSON.parse(JSON.stringify(adminData));
        renderCurrentSection();
        renderDirty();
    } catch (e) {
        notify("Не удалось прочитать справочник: " + e.message);
    } finally {
        showGlobalLoading(false);
    }
}

function renderCurrentSection() {
    const section = activeSectionId();
    if (!section) return;
    if (section === "dashboard") renderDashboard();
    if (section === "managers") renderManagers();
    if (section === "special-offers") renderSpecialOffers();
    if (section === "bonuses") renderBonuses();
    if (section === "directions") renderDirections();
}

/** какой раздел сейчас открыт — по его блоку: адрес и имя блока различаются, сравнение по id хрупкое */
function activeSectionId() {
    const active = document.querySelector(".admin-section.active");
    return active ? active.id.replace(/Section$/, "") : null;
}

function renderSettings() {
    setPasswordStatus("passwordStatus", dataUpdatedAt
        ? `Справочник сохранён ${new Date(dataUpdatedAt).toLocaleString("ru-RU")}`
        : "");
}

async function changeOwnPassword() {
    const current = document.getElementById("currentPasswordInput").value;
    const next = document.getElementById("newPasswordInput").value;
    const repeat = document.getElementById("newPasswordRepeatInput").value;

    if (next.length < 8) { setPasswordStatus("passwordStatus", "Новый пароль короче 8 символов", false); return; }
    if (next !== repeat) { setPasswordStatus("passwordStatus", "Новый пароль и повтор не совпадают", false); return; }

    try {
        await changePassword(current, next);
        ["currentPasswordInput", "newPasswordInput", "newPasswordRepeatInput"].forEach(id => document.getElementById(id).value = "");
        setPasswordStatus("passwordStatus", "Пароль изменён. Войдитесь новым паролем.", true);
        // смена пароля закрывает все открытые сессии этого человека
        currentUser = null;
        setTimeout(() => showLoginScreen(), 800);
    } catch (e) {
        setPasswordStatus("passwordStatus", e.message, false);
    }
}

/** версии справочника и откат — только суперадмин, сервер это и проверяет */
async function showCatalogHistory() {
    try {
        const rows = await api("/doc/data.json/history");
        const body = `
            <div class="data-table-wrapper">
                <table class="data-table">
                    <thead><tr><th>Когда</th><th>Кто сохранил</th><th>Размер</th><th></th></tr></thead>
                    <tbody>
                        ${rows.map(row => `
                            <tr>
                                <td>${new Date(row.updatedAt).toLocaleString("ru-RU")}</td>
                                <td>${escapeHtml(row.updatedBy || "—")}</td>
                                <td>${Math.round(row.size / 1024)} КБ</td>
                                <td>${row.replacedAt === "" ? "действующая" : `<button class="btn-secondary btn-small" data-restore-sha="${row.sha}">Вернуть</button>`}</td>
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            </div>
        `;
        openModal("История версий справочника", body, () => closeModal());
        document.querySelectorAll("[data-restore-sha]").forEach(button => {
            button.addEventListener("click", async () => {
                if (!(await confirmDialog("Возврат версии", "Вернуть эту версию? Текущая останется в истории.", "Вернуть"))) return;
                try {
                    const result = await api("/doc/data.json/restore", { method: "POST", body: { sha: button.dataset.restoreSha } });
                    dataSha = result.sha;
                    adminData = await loadData();
                    useCatalogDirections(adminData);
                    savedSnapshot = JSON.parse(JSON.stringify(adminData));
                    closeModal();
                    renderManagers();
                    renderSpecialOffers();
                    renderBonuses();
                    renderDirty();
                    notify("Вернули прежнюю версию.", true);
                } catch (e) {
                    showModalError(e.message);
                }
            });
        });
    } catch (e) {
        notify(e.message);
    }
}

/**
 * Модалка в админке одна, поэтому надпись главной кнопки берётся из названия окна:
 * безликое «Сохранить» не отличает добавление менеджера от смены пароля.
 * options.okLabel и options.hideCancel — когда названия мало.
 */
function actionLabel(title) {
    if (/^(Добавить |Новый |Новая )/.test(title)) return title;
    if (/^Изменить /.test(title)) return "Сохранить";
    if (/Смен.*парол/i.test(title)) return "Сменить пароль";
    if (/История/.test(title)) return "Закрыть";
    if (/выдан/i.test(title)) return "Готово";
    return "Сохранить";
}

function openModal(title, bodyHtml, onSave, options = {}) {
    const overlay = document.getElementById("modalOverlay");
    if (!overlay) {
        // окно живёт в админном каркасе; на странице входа или смены пароля его нет,
        // и падать из-за этого — значит оставить человека без объяснения (так и случилось раз)
        console.warn("На этой странице нет окна:", title);
        return false;
    }
    document.getElementById("modalTitle").textContent = title;
    document.getElementById("modalBody").innerHTML = bodyHtml;
    document.getElementById("modalSave").textContent = options.okLabel || actionLabel(title);
    // в окнах без выбора (история, выданный пароль) вторая кнопка только путает
    document.getElementById("modalCancel").style.display = ("hideCancel" in options ? options.hideCancel : /История|выдан/.test(title)) ? "none" : "";
    document.getElementById("modalOverlay").style.display = "flex";
    hideModalError();
    document.getElementById("modalSave").onclick = async () => {
        try {
            await onSave();
        } catch (e) {
            // ошибка формы живёт в окне, где человек работает, а не в тосте где-то внизу
            showModalError(e.message || "Не удалось сохранить");
        }
    };
    // у диалога подтверждения свои кнопки: ссылки previous окна не должны остаться
    document.getElementById("modalCancel").onclick = null;
    document.getElementById("modalClose").onclick = null;
    pendingConfirm = null;
    const firstField = document.getElementById("modalBody").querySelector("input, select, textarea");
    if (firstField) firstField.focus();
    wireEmailValidation();
    return true;
}

/** email проверяется на месте: blur подсвечивает поле, не дожидаясь ответа сервера */
function wireEmailValidation() {
    ["userEmail", "managerEmail"].forEach(id => {
        const input = document.getElementById(id);
        if (!input || input.dataset.emailWired) return;
        input.dataset.emailWired = "1";
        input.addEventListener("blur", () => {
            const value = input.value.trim();
            const bad = value !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
            input.classList.toggle("input-error", bad);
            if (bad) showModalError("Email выглядит неполным — проверьте адрес целиком");
        });
        input.addEventListener("input", () => input.classList.remove("input-error"));
    });
}

function closeModal() {
    const overlay = document.getElementById("modalOverlay");
    if (!overlay) return;
    overlay.style.display = "none";
    // обязательная смена пароля прячет «Отмена» и крестик — вернуть для обычных окон
    document.getElementById("modalCancel").style.visibility = "";
    document.getElementById("modalClose").style.visibility = "";
}

/** ошибка внутри окна: показываем над кнопками и возвращаем фокус к первому полю */
function showModalError(text) {
    const errEl = document.getElementById("modalError");
    if (!errEl) return;
    errEl.textContent = text;
    errEl.hidden = false;
    errEl.scrollIntoView({ block: "nearest" });
}

function hideModalError() {
    const errEl = document.getElementById("modalError");
    if (!errEl) return;
    errEl.hidden = true;
    errEl.textContent = "";
}

/** диалог подтверждения вместо confirm(): своё окно с теми же кнопками, promise вместо блокировки */
function confirmDialog(title, text, okLabel = "Подтвердить") {
    return new Promise(resolve => {
        openModal(title, `<p class="confirm-text">${escapeHtml(text)}</p>`, () => {
            closeModal();
            resolve(true);
        }, { okLabel });
        const decline = () => {
            closeModal();
            resolve(false);
        };
        document.getElementById("modalCancel").onclick = decline;
        document.getElementById("modalClose").onclick = decline;
        pendingConfirm = decline;
    });
}

let pendingConfirm = null;

/** всплывающая подсказка вместо alert(): не блокирует страницу и не прячется за окнами */
let toastTimer = null;
function notify(text, ok = false) {
    let toast = document.getElementById("adminToast");
    if (!toast) {
        toast = document.createElement("div");
        toast.id = "adminToast";
        toast.setAttribute("role", "status");
        toast.setAttribute("aria-live", "polite");
        document.body.appendChild(toast);
    }
    toast.textContent = text;
    toast.className = ok ? "toast toast-ok toast-show" : "toast toast-error toast-show";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("toast-show"), 4500);
}

function directionCheckboxesHtml(selectedDirections, name) {
    const directions = getAccessibleDirections();
    return `<div class="form-group">
        <label>Направления</label>
        <div class="checkbox-list">
            ${directions.map(d => `
                <label class="checkbox-item">
                    <input type="checkbox" name="${name}" value="${d.id}" ${selectedDirections && selectedDirections.includes(d.id) ? "checked" : ""}>
                    <div class="item-name">${d.name}</div>
                </label>
            `).join("")}
        </div>
    </div>`;
}

function getCheckedDirections(name) {
    return Array.from(document.querySelectorAll(`input[name="${name}"]:checked`)).map(cb => cb.value);
}

function openManagerModal(id) {
    const manager = id ? adminData.managers.find(m => m.id === id) : null;
    const body = `
        <div class="form-row">
            <div class="form-group">
                <label>ФИО</label>
                <input type="text" id="managerName" value="${manager ? escapeHtml(manager.name) : ""}">
            </div>
            <div class="form-group">
                <label>Email</label>
                <input type="email" id="managerEmail" value="${manager ? escapeHtml(manager.email || "") : ""}">
            </div>
        </div>
        <div class="form-row">
            <div class="form-group">
                <label>Телефон</label>
                <input type="text" id="managerPhone" value="${manager ? escapeHtml(manager.phone || "") : ""}">
            </div>
            <div class="form-group">
                <label>Telegram</label>
                <input type="text" id="managerTelegram" value="${manager ? escapeHtml(manager.telegram || "") : ""}">
            </div>
        </div>
        <div class="form-row">
            <div class="form-group">
                <label>MAX</label>
                <input type="text" id="managerMax" value="${manager ? escapeHtml(manager.max || "") : ""}">
            </div>
            <div class="form-group">
                <label>Ссылка на фото</label>
                <input type="text" id="managerPhoto" value="${manager ? escapeHtml(manager.photo || "") : ""}">
                <small>Оставьте пустым, если фото нет</small>
            </div>
        </div>
        ${directionCheckboxesHtml(manager ? manager.directions : ["kor2"], "managerDirections")}
    `;

    openModal(manager ? "Изменить менеджера" : "Добавить менеджера", body, () => {
        const newManager = {
            id: manager ? manager.id : Date.now(),
            name: document.getElementById("managerName").value.trim(),
            email: document.getElementById("managerEmail").value.trim(),
            phone: document.getElementById("managerPhone").value.trim(),
            telegram: document.getElementById("managerTelegram").value.trim(),
            max: document.getElementById("managerMax").value.trim(),
            photo: document.getElementById("managerPhoto").value.trim(),
            directions: getCheckedDirections("managerDirections")
        };

        if (!newManager.name) {
            showModalError("Укажите ФИО");
            document.getElementById("managerName").focus();
            return;
        }

        if (manager) {
            const idx = adminData.managers.findIndex(m => m.id === manager.id);
            if (idx >= 0) adminData.managers[idx] = newManager;
        } else {
            adminData.managers.push(newManager);
        }

        saveData();
        closeModal();
    });
}

function openOfferModal(id) {
    const offer = id ? adminData.specialOffers.find(o => o.id === id) : null;
    const bonus = offer && offer.bonuses ? offer.bonuses[0] : null;

    const body = `
        <div class="form-group">
            <label>Название спецпредложения</label>
            <input type="text" id="offerTitle" value="${offer ? escapeHtml(offer.title) : ""}">
        </div>
        <div class="form-group">
            <label>Описание</label>
            <textarea id="offerDescription">${offer ? escapeHtml(offer.description) : ""}</textarea>
        </div>
        ${directionCheckboxesHtml(offer ? offer.directions : ["kor2"], "offerDirections")}
        <hr style="margin: 24px 0; border: none; border-top: 1px solid var(--border);">
        <div class="form-group">
            <label>Название бонуса внутри предложения</label>
            <input type="text" id="offerBonusTitle" value="${bonus ? escapeHtml(bonus.title) : ""}">
        </div>
        <div class="form-group">
            <label>Вступление к бонусу</label>
            <textarea id="offerBonusIntro">${bonus ? escapeHtml(bonus.intro || "") : ""}</textarea>
        </div>
        <div class="form-group">
            <label>Пункты бонуса (по одному на строку)</label>
            <textarea id="offerBonusItems" rows="5">${bonus ? (bonus.items || []).map(i => escapeHtml(i)).join("\n") : ""}</textarea>
        </div>
    `;

    openModal(offer ? "Изменить спецпредложение" : "Добавить спецпредложение", body, () => {
        const bonusTitle = document.getElementById("offerBonusTitle").value.trim();
        const bonusIntro = document.getElementById("offerBonusIntro").value.trim();
        const bonusItems = document.getElementById("offerBonusItems").value.split("\n").map(i => i.trim()).filter(i => i);
        const newOffer = {
            id: offer ? offer.id : "so-" + Date.now(),
            title: document.getElementById("offerTitle").value.trim(),
            description: document.getElementById("offerDescription").value.trim(),
            directions: getCheckedDirections("offerDirections"),
            bonuses: (bonusTitle || bonusIntro || bonusItems.length > 0)
                ? [{ title: bonusTitle, intro: bonusIntro, items: bonusItems }]
                : []
        };

        if (!newOffer.title) {
            showModalError("Укажите название");
            document.getElementById("offerTitle").focus();
            return;
        }

        if (offer) {
            const idx = adminData.specialOffers.findIndex(o => o.id === offer.id);
            if (idx >= 0) adminData.specialOffers[idx] = newOffer;
        } else {
            adminData.specialOffers.push(newOffer);
        }

        saveData();
        closeModal();
    });
}

function openBonusModal(id) {
    const bonus = id ? adminData.bonuses.find(b => b.id === id) : null;
    const body = `
        <div class="form-group">
            <label>Иконка</label>
            <input type="text" id="bonusIcon" value="${bonus ? escapeHtml(bonus.icon) : "🎁"}">
            <small>эмодзи, например 🎁 или 🤖</small>
        </div>
        <div class="form-group">
            <label>Название</label>
            <input type="text" id="bonusTitle" value="${bonus ? escapeHtml(bonus.title) : ""}">
        </div>
        <div class="form-group">
            <label>Описание</label>
            <textarea id="bonusDescription">${bonus ? escapeHtml(bonus.description) : ""}</textarea>
        </div>
        ${directionCheckboxesHtml(bonus ? bonus.directions : ["kor2"], "bonusDirections")}
    `;

    openModal(bonus ? "Изменить бонус" : "Добавить бонус", body, () => {
        const newBonus = {
            id: bonus ? bonus.id : "b-" + Date.now(),
            icon: document.getElementById("bonusIcon").value.trim() || "🎁",
            title: document.getElementById("bonusTitle").value.trim(),
            description: document.getElementById("bonusDescription").value.trim(),
            directions: getCheckedDirections("bonusDirections")
        };

        if (!newBonus.title) {
            showModalError("Укажите название");
            document.getElementById("bonusTitle").focus();
            return;
        }

        if (bonus) {
            const idx = adminData.bonuses.findIndex(b => b.id === bonus.id);
            if (idx >= 0) adminData.bonuses[idx] = newBonus;
        } else {
            adminData.bonuses.push(newBonus);
        }

        saveData();
        closeModal();
    });
}

/** реестр из API: сервер сам ограничивает строки ролью (менеджер — свои, РОП — свой отдел);
 * строки приходят страницами: «Показать ещё» добирает offset'ом, чтобы сотни строк не висели в DOM */
const REPORT_PAGE = 100;
let reportOffset = 0;
let reportTotal = 0;

async function loadProposalsFromApi(append = false) {
    const base = reportWindowParams() || "";
    const query = base ? base + "&" : "";
    const offset = append ? reportOffset : 0;
    const [list, stats] = await Promise.all([
        api(`/proposals?${query}limit=${REPORT_PAGE}&offset=${offset}`),
        api(`/stats?${query}`)
    ]);
    const rows = list.rows || [];
    reportTotal = list.total || rows.length;
    if (append) proposalsData = (proposalsData || []).concat(rows);
    else proposalsData = rows;
    reportOffset = proposalsData.length;
    statsData = stats;
    renderReportPagination();
}

function renderReportPagination() {
    const note = document.getElementById("reportRowsNote");
    const more = document.getElementById("reportMoreBtn");
    const shown = (proposalsData || []).length;
    if (note) note.textContent = shown ? `Показано ${shown} из ${reportTotal}` : "";
    if (more) more.hidden = shown >= reportTotal;
}

/** окно отчёта одним параметром: его же передаём и в CSV, чтобы выгрузка совпадала с таблицей */
function reportWindowParams() {
    const from = document.getElementById("reportDateFrom").value;
    const to = document.getElementById("reportDateTo").value;
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const form = document.querySelector(".report-filters");
    if (form) for (const [key, value] of new FormData(form)) {
        if (value && value !== "all") params.set(key, value);
    }
    return params.toString();
}

/** CSV считает сервер: те же строки окна, UTF-8 BOM и разделитель «;» — Excel открывает правильно */
function exportReportCsv() {
    window.location.href = `${API_BASE}/export/proposals.csv?${reportWindowParams()}`;
}

/** обновление реестра: append=true добирает следующую страницу вместо перезагрузки */
async function handleReportRefresh(append = false) {
    try {
        await loadProposalsFromApi(append);
        populateReportManagerFilter();
        renderReport();
    } catch (e) {
        notify(append ? "Не удалось догрузить реестр КП: " + e.message : "Не удалось загрузить реестр КП: " + e.message);
    }
}

async function showReport() {
    if (proposalsData === null) {
        showGlobalLoading(true);
        initReportDates();
        try {
            await loadProposalsFromApi();
            populateReportManagerFilter();
        } catch (e) {
            proposalsData = [];
            statsData = null;
            notify("Не удалось загрузить реестр КП: " + e.message);
        } finally {
            showGlobalLoading(false);
        }
    }
    renderReport();
}

function initReportDates() {
    const from = document.getElementById("reportDateFrom");
    const to = document.getElementById("reportDateTo");
    if (!from.value) {
        const d = new Date();
        d.setDate(1);
        from.value = d.toISOString().split("T")[0];
    }
    if (!to.value) {
        to.value = new Date().toISOString().split("T")[0];
    }
}

function proposalManagerKey(p) {
    return p.managerId ? String(p.managerId) : "name:" + (p.managerName || "Не указан");
}

function populateReportManagerFilter() {
    const select = document.getElementById("reportManagerFilter");
    const currentValue = select.value;
    const names = new Map();
    (adminData.managers || []).forEach(m => names.set(String(m.id), m.name));
    (proposalsData || []).forEach(p => {
        const key = proposalManagerKey(p);
        if (!names.has(key)) names.set(key, p.managerName || "Не указан");
    });
    select.innerHTML = '<option value="all">Все</option>';
    names.forEach((name, id) => {
        const option = document.createElement("option");
        option.value = id;
        option.textContent = name;
        select.appendChild(option);
    });
    select.value = currentValue || "all";
}

function formatMoney(value) {
    return new Intl.NumberFormat("ru-RU").format(Math.round(value || 0)) + " ₽";
}

function getFilteredProposals() {
    const from = document.getElementById("reportDateFrom").value;
    const to = document.getElementById("reportDateTo").value;
    const manager = document.getElementById("reportManagerFilter").value;
    return (proposalsData || []).filter(p => {
        const day = p.dayLocal || (p.createdAt || "").split("T")[0];
        if (from && day < from) return false;
        if (to && day > to) return false;
        if (manager !== "all" && proposalManagerKey(p) !== manager) return false;
        return true;
    });
}

function proposalTypeLabel(type) {
    if (type === "skorozvon") return "КОР-2";
    if (type === "discovery") return "Дискавери";
    if (type === "both") return "КОР-2 + Дискавери";
    return type || "—";
}

function renderReport() {
    if (proposalsData === null) return;
    const filtered = getFilteredProposals();

    // карточки: цифры сервера (он считает по последним выставленным версиям всего окна);
    // если выбран ещё и менеджер — считаем по тем же строкам, что показаны в таблице
    const useServerStats = Boolean(statsData);
    const issued = new Map();
    for (const proposal of filtered) {
        if (proposal.status !== "issued") continue;
        const key = proposal.dealKey || proposal.id;
        const prior = issued.get(key);
        if (!prior || prior.version < proposal.version) issued.set(key, proposal);
    }
    const latest = [...issued.values()];
    const deals = new Set(latest.map(p => p.dealKey || `p:${p.id}`));
    const localProduct = latest.reduce((s, p) => s + (p.productTotal || 0), 0);
    const localExtras = latest.reduce((s, p) => s + (p.extrasTotal || 0), 0);
    const localTotal = latest.reduce((s, p) => s + (p.total || 0), 0);

    const totals = statsData?.totals;
    document.getElementById("reportCount").textContent = totals?.generations ?? filtered.length;
    document.getElementById("reportConversion").textContent = totals ? totals.conversionPercent + "%" : "—";
    document.getElementById("reportPaidAmount").textContent = totals ? formatMoney(totals.paidAmount) : "—";
    document.getElementById("reportPaidProposal").textContent = totals ? formatMoney(totals.paidProposalAmount) : "—";
    document.getElementById("reportAddonShare").textContent = totals?.sumTotal ? (100 * totals.sumExtras / totals.sumTotal).toFixed(1) + "%" : "—";
    document.getElementById("reportProductSum").textContent = formatMoney(useServerStats ? statsData.totals.sumProduct : localProduct);
    document.getElementById("reportExtrasSum").textContent = formatMoney(useServerStats ? statsData.totals.sumExtras : localExtras);
    document.getElementById("reportTotalSum").textContent = formatMoney(useServerStats ? statsData.totals.sumTotal : localTotal);
    document.getElementById("reportDealsCount").textContent = useServerStats ? statsData.totals.dealsIssued : deals.size;
    document.getElementById("reportAvgCheck").textContent = formatMoney(useServerStats ? statsData.totals.avgCheck : (deals.size ? Math.round(localTotal / deals.size) : 0));

    const managerFilter = document.getElementById("reportManagerFilter").value;
    const showCompany = managerFilter !== "all";



    const byRow = new Map();
    // по менеджерам считаем последние версии: иначе перевыставленное КП считается дважды
    latest.forEach(p => {
        const key = showCompany
            ? proposalManagerKey(p) + "|" + (p.company || "") + "|" + (p.proposalType || "")
            : proposalManagerKey(p) + "|" + (p.proposalType || "");
        if (!byRow.has(key)) {
            byRow.set(key, {
                name: p.managerName || "Не указан",
                company: p.company || "—",
                direction: proposalTypeLabel(p.proposalType),
                count: 0, product: 0, extras: 0, total: 0
            });
        }
        const row = byRow.get(key);
        row.count += 1;
        row.product += p.productTotal || 0;
        row.extras += p.extrasTotal || 0;
        row.total += p.total || 0;
    });

    const managersTable = document.getElementById("reportManagersTable");
    const companyHeader = managersTable.querySelector("th[data-col='company']");
    if (companyHeader) companyHeader.style.display = showCompany ? "" : "none";

    const managersTbody = managersTable.querySelector("tbody");
    managersTbody.innerHTML = "";
    const emptyColspan = showCompany ? 7 : 6;
    if (byRow.size === 0) {
        managersTbody.innerHTML = `<tr><td colspan="${emptyColspan}" class="empty-state">Нет данных за выбранный период</td></tr>`;
    } else {
        Array.from(byRow.values()).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)).forEach(row => {
            const tr = document.createElement("tr");
            tr.appendChild(el("td", "", row.name));
            if (showCompany) tr.appendChild(el("td", "", row.company));
            tr.appendChild(el("td", "", row.direction));
            tr.appendChild(el("td", "num", String(row.count)));
            tr.appendChild(el("td", "num", formatMoney(row.product)));
            tr.appendChild(el("td", "num", formatMoney(row.extras)));
            tr.appendChild(el("td", "num", formatMoney(row.total)));
            managersTbody.appendChild(tr);
        });
    }

    const proposalsTbody = document.querySelector("#reportProposalsTable tbody");
    proposalsTbody.innerHTML = "";
    if (filtered.length === 0) {
        proposalsTbody.innerHTML = '<tr><td colspan="11" class="empty-state">Нет данных за выбранный период</td></tr>';
    } else {
        filtered.slice().sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")).forEach(p => {
            const tr = document.createElement("tr");
            const date = p.createdAt ? new Date(p.createdAt).toLocaleDateString("ru-RU") : "";
            const status = p.status === "draft" ? "Черновик" : "Выставлено";
            const names = compositionNames(p.composition);
            const shown = names.length > 3 ? names.slice(0, 3).join(", ") + " …" : names.join(", ");
            const dealTitle = p.deal && p.deal.stage ? p.deal.stage + (p.deal.price ? " — " + formatMoney(p.deal.price) : "") : "";
            const mismatchTitle =
                p.totalsMismatch && p.clientTotals
                    ? `Клиентские суммы расходятся с серверным пересчётом по прайсу: клиент ${formatMoney(p.clientTotals.total)} / сервер ${formatMoney(p.total)}`
                    : "";
            tr.appendChild(el("td", "", date));
            tr.appendChild(el("td", "", p.managerName || "Не указан"));
            const companyCell = el("td", "", p.company || "—");
            if (p.version > 1) {
                companyCell.appendChild(document.createTextNode(" "));
                companyCell.appendChild(el("span", "editor-card-subtitle", "в." + p.version));
            }
            tr.appendChild(companyCell);
            tr.appendChild(el("td", "", proposalTypeLabel(p.proposalType)));
            tr.appendChild(el("td", "", status));
            const compCell = el("td", "cell-composition", shown ? shown : "—");
            if (names.length) compCell.title = names.join(", ");
            tr.appendChild(compCell);
            tr.appendChild(el("td", "num", formatMoney(p.productTotal)));
            tr.appendChild(el("td", "num", formatMoney(p.extrasTotal)));
            const totalCell = el("td", "num", formatMoney(p.total));
            if (mismatchTitle) totalCell.title = mismatchTitle;
            if (p.totalsMismatch) {
                const warn = el("span", "", "⚠");
                warn.title = "расхождение с серверным пересчётом";
                totalCell.appendChild(document.createTextNode(" "));
                totalCell.appendChild(warn);
            }
            tr.appendChild(totalCell);
            const dealCell = el("td");
            if (p.dealUrl) {
                const link = el("a", "", "сделка");
                link.href = p.dealUrl;
                link.target = "_blank";
                link.rel = "noopener";
                if (dealTitle) link.title = dealTitle;
                dealCell.appendChild(link);
            } else {
                dealCell.textContent = "—";
            }
            tr.appendChild(dealCell);
            const openCell = el("td");
            const openBtn = el("button", "btn-secondary btn-small", "Открыть");
            openBtn.dataset.openKp = p.id;
            openCell.appendChild(openBtn);
            tr.appendChild(openCell);
            proposalsTbody.appendChild(tr);
        });
    }
}

function directionName(id) {
    const d = DIRECTIONS.find(dir => dir.id === id);
    return d ? d.name : id;
}

/** состав КП из реестра: старые записи хранят массив строк, новые — объекты {name, …} */
function compositionNames(composition) {
    if (!Array.isArray(composition)) return [];
    return composition
        .map(entry => typeof entry === "string" ? entry : (entry && typeof entry === "object" && entry.name) || "")
        .map(name => String(name).trim())
        .filter(Boolean);
}

/** «1 бонус», «2 бонуса», «5 бонусов»: счётчик должен читаться как текст */
function plural(count, one, few, many) {
    const last = count % 10, tail = count % 100;
    const word = last === 1 && tail !== 11 ? one : (last >= 2 && last <= 4 && (tail < 12 || tail > 14) ? few : many);
    return `${count} ${word}`;
}

/**
 * Заголовок раздела говорит, сколько в нём записей и почему именно столько: число без основания
 * читается как потерянные данные (на этом не раз останавливались).
 */
function setSectionHeading(section, title, scope) {
    const heading = document.getElementById(section + "Heading");
    if (!heading) return;
    if (heading.firstChild) heading.firstChild.nodeValue = title; else heading.textContent = title;
    let note = heading.querySelector(".admin-section-scope");
    if (!note) {
        note = document.createElement("span");
        note.className = "admin-section-scope";
        heading.appendChild(note);
    }
    note.textContent = scope ? ` — ${scope}` : "";
}

/**
 * Сохранение справочника: только через API и только с sha прочитанной версии.
 * 409 означает, что тем временем сохранял кто-то другой — перезатирать его правку не будем.
 */
async function saveData() {
    showGlobalLoading(true);
    try {
        const result = await api("/doc/data.json", {
            method: "PUT",
            body: {
                sha: dataSha,
                content: toBase64(JSON.stringify(adminData, null, 2)),
                message: "правка из админки"
            }
        });
        dataSha = result.sha;
        dataUpdatedAt = result.updatedAt;
        savedSnapshot = JSON.parse(JSON.stringify(adminData));
        renderDashboard();
        renderCurrentSection();          // перерисовать тот раздел, в котором сейчас работают
        renderDirty();
        notify("Сохранено. Конструктор подхватит новые цены при следующем открытии.", true);
    } catch (e) {
        if (e.status === 409) {
            const reload = await confirmDialog("Справочник изменился", "Справочник изменил кто-то другой. Перечитать актуальную версию? Ваша правка не сохранится.", "Перечитать");
            if (reload) {
                try {
                    adminData = await loadData();
                    useCatalogDirections(adminData);
                    savedSnapshot = JSON.parse(JSON.stringify(adminData));
                    const meta = await api("/doc/data.json");
                    dataSha = meta.sha;
                    renderManagers();
                    renderSpecialOffers();
                    renderBonuses();
                    renderDirty();
                    notify("Загрузили актуальную версию.", true);
                } catch (err) {
                    notify(err.message);
                }
                throw new Error("Справочник перечитан с сервера — повторите правку");
            } else {
                throw new Error("Сохранение отменено: справочник изменился. Перечитайте данные и повторите правку.");
            }
        } else {
            throw e;
        }
    } finally {
        showGlobalLoading(false);
    }
}

/** DOM-конструктор: текст только через textContent, разметка — нодами (без innerHTML) */
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function elButton(action, id, label, className = "btn-secondary btn-small") {
    const btn = el("button", className, label);
    btn.dataset.action = action;
    btn.dataset.id = id;
    return btn;
}

function escapeHtml(text) {
    if (!text) return "";
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

/* ---- Пользователи и доступы (только суперадмин; сервер проверяет роль) ---- */

const USER_STATE_LABELS = {
    active: "работает",
    mustChange: "ждёт смены пароля",
    locked: "вход закрыт до %s",
    disabled: "отключена"
};

function userState(user) {
    if (!user.isActive) return USER_STATE_LABELS.disabled;
    if (user.lockedUntil) return USER_STATE_LABELS.locked.replace("%s", new Date(user.lockedUntil).toLocaleString("ru-RU"));
    if (user.mustChangePassword) return USER_STATE_LABELS.mustChange;
    return USER_STATE_LABELS.active;
}

async function loadUsers(force) {
    if (usersData && !force) return usersData;
    const response = await api("/users");
    usersData = response.rows || [];
    return usersData;
}

async function renderUsers() {
    const tbody = document.querySelector("#usersTable tbody");
    try {
        await loadUsers();
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty-state">${escapeHtml(e.message)}</td></tr>`;
        return;
    }

    tbody.innerHTML = "";
    if (!usersData.length) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-state">Учётных записей нет</td></tr>';
        return;
    }

    usersData.forEach(user => {
        const tr = document.createElement("tr");
        [user.fullName, user.email, ROLE_NAMES[user.role] || user.role,
            (user.departments || []).map(directionName).join(", ") || "—",
            userState(user),
            user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString("ru-RU") : "—"].forEach(value =>
            tr.appendChild(el("td", "", value)));
        const actionsCell = el("td", "editor-card-actions");
        const mkButton = (action, label) => {
            const btn = el("button", "btn-secondary btn-small", label);
            btn.dataset.userAction = action;
            btn.dataset.id = user.id;
            return btn;
        };
        actionsCell.append(mkButton("edit", "Изменить"), mkButton("password", "Пароль"));
        if (user.lockedUntil) actionsCell.append(mkButton("unlock", "Разблокировать"));
        actionsCell.append(mkButton("toggle", user.isActive ? "Отключить" : "Включить"));
        tr.appendChild(actionsCell);
        tbody.appendChild(tr);
    });
}

function managerOptionsHtml(selected) {
    const managers = (adminData && adminData.managers) || [];
    return `<option value="">— не привязана —</option>` + managers.map(m =>
        `<option value="${m.id}" ${String(selected) === String(m.id) ? "selected" : ""}>${escapeHtml(m.name)}</option>`
    ).join("");
}

function openUserModal(id) {
    const user = id ? usersData.find(u => u.id === Number(id)) : null;
    const body = `
        <div class="form-row">
            <div class="form-group">
                <label>ФИО</label>
                <input type="text" id="userFullName" value="${user ? escapeHtml(user.fullName) : ""}">
            </div>
            <div class="form-group">
                <label>Email</label>
                <input type="email" id="userEmail" value="${user ? escapeHtml(user.email) : ""}">
            </div>
        </div>
        <div class="form-row">
            <div class="form-group">
                <label>Роль</label>
                <select id="userRole">
                    ${Object.keys(ROLE_NAMES).map(role => `<option value="${role}" ${user && user.role === role ? "selected" : ""}>${ROLE_NAMES[role]}</option>`).join("")}
                </select>
            </div>
            <div class="form-group">
                <label>Менеджер в справочнике</label>
                <select id="userManagerId">${managerOptionsHtml(user ? user.managerId : "")}</select>
                <small>Нужно, чтобы менеджер видел в реестре свои КП</small>
            </div>
        </div>
        ${directionCheckboxesHtml(user ? user.departments : ["kor2"], "userDirections")}
        ${user ? "" : `
        <div class="form-group">
            <label>Пароль для первого входа</label>
            <input type="password" id="userPassword" placeholder="оставьте пустым — сгенерируем" autocomplete="new-password">
            <button type="button" class="btn-secondary btn-small" id="genPasswordBtn">Сгенерировать</button>
            <small>Показан будет один раз. Человек обязан сменить его при входе.</small>
        </div>`}
    `;

    openModal(user ? "Изменить доступ" : "Новый доступ", body, async () => {
        const payload = {
            fullName: document.getElementById("userFullName").value.trim(),
            email: document.getElementById("userEmail").value.trim(),
            role: document.getElementById("userRole").value,
            departments: getCheckedDirections("userDirections"),
            managerId: document.getElementById("userManagerId").value ? Number(document.getElementById("userManagerId").value) : null
        };
        if (!payload.fullName) {
            showModalError("Укажите ФИО");
            document.getElementById("userFullName").focus();
            return;
        }

        try {
            if (user) {
                await api(`/users/${user.id}`, { method: "PATCH", body: payload });
            } else {
                const password = document.getElementById("userPassword").value.trim();
                if (password) payload.password = password;
                const created = await api("/users", { method: "POST", body: payload });
                if (created && created.password) showIssuedPassword(payload.email, created.password);
            }
            closeModal();
            await loadUsers(true);
            renderUsers();
        } catch (e) {
            showModalError(e.message);
        }
    });
}

/** выданный пароль показываем ровно один раз — больше его нигде нет */
function showIssuedPassword(email, password) {
    openModal("Пароль выдан", `
        <div class="admin-note"><p>Скопируйте и передайте ${escapeHtml(email)}. В второй раз пароль не покажется — при необходимости сбросите новый.</p></div>
        <div class="form-group">
            <input type="text" id="issuedPassword" value="${escapeHtml(password)}" onclick="this.select()">
            <button type="button" class="btn-secondary btn-small" id="copyIssuedPasswordBtn">Скопировать</button>
        </div>
    `, () => closeModal());
}

async function handleUserAction(e) {
    const button = e.target.closest("[data-user-action]");
    if (!button) return;
    const id = button.dataset.id;
    const action = button.dataset.userAction;
    const user = usersData.find(u => u.id === Number(id));

    try {
        if (action === "edit") { openUserModal(id); return; }
        if (action === "password") {
            const chosen = prompt("Новый пароль (пусто — сгенерировать):", "");
            if (chosen === null) return;
            const body = chosen.trim() ? { password: chosen.trim() } : {};
            const result = await api(`/users/${id}/password`, { method: "POST", body });
            showIssuedPassword(user ? user.email : "", result.password);
        } else if (action === "unlock") {
            await api(`/users/${id}/unlock`, { method: "POST" });
        } else if (action === "toggle") {
            await api(`/users/${id}`, { method: "PATCH", body: { isActive: !user.isActive } });
        }
        await loadUsers(true);
        renderUsers();
    } catch (err) {
        notify(err.message);
    }
}

/* ---- Журнал действий ---- */

const JOURNAL_LABELS = {
    "login": "вход в админку",
    "login.failed": "неудачная попытка входа",
    "logout": "выход",
    "user.create": "создана учётка",
    "user.update": "изменена учётка",
    "user.password.reset": "сброшен пароль",
    "user.unlock": "вход разблокирован",
    "document.save": "сохранён справочник",
    "document.restore": "возвращена версия справочника",
    "proposal.create": "записано КП",
    "password.change": "смена пароля",
    "proposal.export_csv": "выгрузка CSV реестра",
    "amocrm.sync": "синхронизация сделок с amoCRM",
    "amocrm.sync_visible": "синхронизация видимых сделок",
    "amocrm.webhook": "вебхук amoCRM"
};

/** фильтры журнала уходят на сервер: действие, автор и период */
function journalFiltersParams() {
    const params = new URLSearchParams();
    const action = (document.getElementById("journalActionFilter") || {}).value || "all";
    const actor = ((document.getElementById("journalActorFilter") || {}).value || "").trim();
    const from = (document.getElementById("journalFrom") || {}).value || "";
    const to = (document.getElementById("journalTo") || {}).value || "";
    if (action && action !== "all") params.set("action", action);
    if (actor) params.set("actor", actor);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    return params;
}

async function loadJournal(force, append = false) {
    if (journalData.length && !force && !append) { renderJournal(); return; }
    const params = journalFiltersParams();
    params.set("limit", String(JOURNAL_PAGE));
    params.set("offset", String(append ? journalOffset : 0));
    try {
        const response = await api("/audit?" + params.toString());
        const rows = response.rows || [];
        journalTotal = response.total || rows.length;
        journalData = append ? journalData.concat(rows) : rows;
        journalOffset = journalData.length;
        populateJournalActionFilter();
        renderJournal();
    } catch (e) {
        const tbody = document.querySelector("#journalTable tbody");
        tbody.textContent = "";
        const tr = document.createElement("tr");
        const td = el("td", "", "Не удалось загрузить журнал: " + e.message);
        td.colSpan = 5;
        tr.appendChild(td);
        tbody.appendChild(tr);
    }
}

/** фильтр действий заполняем известными действиями; найденное в журнале дописываем, текущий выбор сохраняем */
function populateJournalActionFilter() {
    const select = document.getElementById("journalActionFilter");
    if (!select) return;
    const known = new Set(["all", ...Object.keys(JOURNAL_LABELS)]);
    journalData.forEach(row => { if (row.action) known.add(row.action); });
    const current = select.value || "all";
    select.textContent = "";
    known.forEach(action => {
        const option = document.createElement("option");
        option.value = action;
        option.textContent = action === "all" ? "Все" : (JOURNAL_LABELS[action] || action);
        select.appendChild(option);
    });
    select.value = known.has(current) ? current : "all";
}

function renderJournal() {
    const tbody = document.querySelector("#journalTable tbody");
    const note = document.getElementById("journalCount");
    const more = document.getElementById("journalMoreBtn");
    if (note) note.textContent = journalData.length ? `Показано ${journalData.length} из ${journalTotal}` : "";
    if (more) more.hidden = journalData.length >= journalTotal;
    tbody.textContent = "";
    if (!journalData.length) {
        const tr = document.createElement("tr");
        const td = el("td", "empty-state", "Записей нет");
        td.colSpan = 5;
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
    }
    journalData.forEach(row => {
        const details = row.payload ? JSON.stringify(row.payload) : "";
        const tr = document.createElement("tr");
        tr.appendChild(el("td", "", new Date(row.createdAt).toLocaleString("ru-RU")));
        tr.appendChild(el("td", "", row.actorEmail || "—"));
        tr.appendChild(el("td", "", JOURNAL_LABELS[row.action] || row.action));
        const detailsCell = el("td", "cell-composition");
        if (details.length > 160) {
            const span = el("span", "", details.slice(0, 160) + "…");
            const toggle = el("button", "btn-link", "показать целиком");
            toggle.type = "button";
            toggle.addEventListener("click", () => {
                const truncated = span.textContent.endsWith("…");
                span.textContent = truncated ? details : details.slice(0, 160) + "…";
                toggle.textContent = truncated ? "свернуть" : "показать целиком";
            });
            detailsCell.append(span, document.createTextNode(" "), toggle);
        } else {
            detailsCell.textContent = details;
        }
        tr.appendChild(detailsCell);
        tr.appendChild(el("td", "", row.ip || "—"));
        tbody.appendChild(tr);
    });
}

init();

/**
 * Карточка КП из сохранённого снимка: кнопка «Открыть» в реестре (ТЗ 3.6). Состав и итоги берутся
 * из реестра и снимка расчёта, печать — в PDF через системный диалог печати браузера.
 */
async function openKpCard(id) {
    let response;
    try {
        response = await fetch("/api/proposals/" + encodeURIComponent(id) + "/card", { credentials: "same-origin" });
    } catch (e) {
        return;
    }
    if (!response.ok) return;
    const card = await response.json();
    const row = card.row || {};
    const items = Array.isArray(card.items) ? card.items : [];
    const overlay = document.createElement("div");
    overlay.className = "kp-card-overlay";
    const totals = [];
    if (row.productTotal != null) totals.push(`<tr><td>Продукт</td><td>${formatMoney(row.productTotal)}</td></tr>`);
    if (row.extrasTotal != null) totals.push(`<tr><td>Допы</td><td>${formatMoney(row.extrasTotal)}</td></tr>`);
    if (row.discountAmount) totals.push(`<tr><td>Скидка</td><td>−${formatMoney(row.discountAmount)}</td></tr>`);
    totals.push(`<tr><td>Итого</td><td><strong>${formatMoney(row.total)}</strong></td></tr>`);
    if (row.totalsMismatch && row.clientTotals) {
        totals.push(`<tr><td>Клиентский итог</td><td>${formatMoney(row.clientTotals.total)} — расходится с серверным пересчётом</td></tr>`);
    }
    const rowsHtml = items.length
        ? items.map(item => `<tr><td>${escapeHtml(item.name)}</td><td>${item.category === "addon" ? "доп." : "продукт"}</td><td>${formatMoney(item.monthly)}/мес</td><td>${item.oneTime ? formatMoney(item.oneTime) : "—"}</td><td>${item.qty}</td></tr>`).join("")
        : '<tr><td colspan="5">Состав не сохранён</td></tr>';
    overlay.innerHTML = `
        <div class="kp-card">
            <h2>${escapeHtml([row.managerName, row.company].filter(Boolean).join(" — "))}</h2>
            <p>${row.createdAt ? new Date(row.createdAt).toLocaleDateString("ru-RU") : ""} · ${escapeHtml(proposalTypeLabel(row.proposalType))} · версия ${row.version || 1} · ${row.status === "draft" ? "Черновик" : "Выставлено"}</p>
            <table><thead><tr><th>Позиция</th><th>Категория</th><th>В месяц</th><th>Разово</th><th>Кол-во</th></tr></thead><tbody>${rowsHtml}</tbody></table>
            <table><tbody>${totals.join("")}</tbody></table>
            <p>${row.dealUrl ? `<a href="${escapeHtml(row.dealUrl)}" target="_blank" rel="noopener">сделка amoCRM</a>` : ""} · версия прайса ${escapeHtml(row.priceVersion || "—")}</p>
            <div class="kp-card-actions">
                <button class="btn-secondary" data-kp-close>Закрыть</button>
                <button class="btn-primary" data-kp-print>Печать / PDF</button>
            </div>
        </div>`;
    overlay.addEventListener("click", event => {
        if (event.target === overlay || event.target.closest("[data-kp-close]")) overlay.remove();
    });
    overlay.querySelector("[data-kp-print]").addEventListener("click", () => window.print());
    document.body.appendChild(overlay);
}

document.addEventListener("click", event => {
    const button = event.target.closest("[data-open-kp]");
    if (button) openKpCard(button.getAttribute("data-open-kp"));
});

/**
 * Аналитика этапа 2 (ТЗ 4): рейтинг позиций и срезы по сегментам. Окно то же, что у обзора —
 * последние 30 дней; фильтр сегмента сужает только рейтинг позиций.
 */
let analyticsData = null;
async function loadAnalytics() {
    const to = new Date();
    const from = new Date(to.getTime() - 29 * 86400000);
    const iso = (date) => date.toISOString().slice(0, 10);
    const segment = document.getElementById("positionsSegmentFilter")?.value || "";
    try {
        analyticsData = await api(`/analytics?from=${iso(from)}&to=${iso(to)}${segment ? "&segment=" + encodeURIComponent(segment) : ""}`);
    } catch (e) {
        analyticsData = null;   // аналитика без цифр остаётся рабочим
    }
    renderAnalytics();
}

function renderAnalytics() {
    const positionsTbody = document.querySelector("#reportPositionsTable tbody");
    const segmentsTbody = document.querySelector("#reportSegmentsTable tbody");
    if (!positionsTbody || !segmentsTbody) return;
    const positions = (analyticsData && analyticsData.positions) || [];
    const segments = (analyticsData && analyticsData.segments) || [];
    positionsTbody.textContent = "";
    if (!positions.length) {
        const tr = document.createElement("tr");
        const td = el("td", "empty-state");
        td.colSpan = 5;
        td.appendChild(document.createTextNode("Нет данных за выбранный период: у КП в окне нет сохранённого состава — рейтинг собирает позиции из конструктора. "));
        const link = el("a", "", "Открыть реестр");
        link.href = "/admin/report";
        td.appendChild(link);
        tr.appendChild(td);
        positionsTbody.appendChild(tr);
    } else {
        positions.forEach(p => {
            const tr = document.createElement("tr");
            tr.appendChild(el("td", "", p.name));
            tr.appendChild(el("td", "num", String(p.count)));
            tr.appendChild(el("td", "num", String(p.paidCount)));
            tr.appendChild(el("td", "num", p.paidShare + "%"));
            tr.appendChild(el("td", "num", formatMoney(p.sum)));
            positionsTbody.appendChild(tr);
        });
    }
    segmentsTbody.textContent = "";
    if (!segments.length) {
        const tr = document.createElement("tr");
        const td = el("td", "empty-state");
        td.colSpan = 8;
        td.textContent = "Нет данных за выбранный период: сегменты берутся из сделок amoCRM — если у сделок нет сегмента, строка «не указан» и суммы нулевые";
        tr.appendChild(td);
        segmentsTbody.appendChild(tr);
    } else {
        segments.forEach(s => {
            const tr = document.createElement("tr");
            tr.appendChild(el("td", "", s.key));
            tr.appendChild(el("td", "num", String(s.deals)));
            tr.appendChild(el("td", "num", String(s.paid)));
            tr.appendChild(el("td", "num", s.conversion + "%"));
            tr.appendChild(el("td", "num", formatMoney(s.sumKp)));
            tr.appendChild(el("td", "num", formatMoney(s.avgCheck)));
            tr.appendChild(el("td", "num", formatMoney(s.sumDeal)));
            tr.appendChild(el("td", "num", s.addonShare + "%"));
            segmentsTbody.appendChild(tr);
        });
    }
    const filter = document.getElementById("positionsSegmentFilter");
    if (filter) {
        const current = filter.value;
        filter.innerHTML = '<option value="">Все сегменты</option>' +
            segments.map(s => `<option value="${escapeHtml(s.key)}">${escapeHtml(s.key)}</option>`).join("");
        filter.value = Array.from(filter.options).some(option => option.value === current) ? current : "";
    }
}

document.getElementById("positionsSegmentFilter")?.addEventListener("change", () => loadAnalytics());
