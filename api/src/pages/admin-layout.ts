import { readFileSync, statSync } from "fs";
import { join } from "path";
import { ADMIN_SECTIONS, ADMIN_ROOT, AdminSection } from "./sections";

/**
 * Разметка админки — один файл ../admin.html, он не копируется в образ и не собирается:
 * правка вёрстки видна после перезапуска контейнера. Здесь из неё собирается страница
 * конкретного раздела: сервер решает, какой раздел открыт, какие пункты меню показывать
 * и какой заголовок поставить во вкладку.
 */

/** адрес ресурса с версией по времени правки: после изменения файла браузер получит свежий без ручной смены ?v= */
function versionedAsset(root: string, file: string): string {
    try {
        return `/${file}?v=${Math.floor(statSync(join(root, file)).mtimeMs)}`;
    } catch {
        return `/${file}`;
    }
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

/**
 * Меню строит сервер по таблице разделов: пункт существует ровно там, где есть адрес,
 * и его не видно там, где вход на адрес закрыт.
 */
function navigation(active: AdminSection | null, canSee: (section: AdminSection) => boolean): string {
    const items = ADMIN_SECTIONS.filter(canSee).map((section) => {
        const current = active && section.id === active.id ? " active" : "";
        return `                    <a href="${ADMIN_ROOT}/${section.path}" class="admin-nav-item${current}" data-section="${section.id}">${escapeHtml(section.nav)}</a>`;
    });
    return items.join("\n");
}

const MISSING = "Админка: не найден файл admin.html";

/** страница раздела админки */
export function renderAdminPage(root: string, active: AdminSection | null, canSee: (section: AdminSection) => boolean): string {
    let html: string;
    try {
        html = readFileSync(join(root, "admin.html"), "utf8");
    } catch {
        // без файла вёрстки админку собрать не из чего: отвечаем текстом, а не падающим стеком
        return `<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>${MISSING}</title></head><body><h1>${MISSING}</h1></body></html>`;
    }

    const title = active ? `${active.title} — админка конструктора КП` : "Админка конструктора КП";

    return html
        .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`)
        .replace(/<nav class="admin-nav">[\s\S]*?<\/nav>/, `<nav class="admin-nav">\n${navigation(active, canSee)}\n                </nav>`)
        // открытый раздел подсвечивается сразу в ответе, а не после того, как доедут данные:
        // иначе человек успевает увидеть обзор и только потом — то, что выбрал
        .replace(/class="admin-section active"/g, 'class="admin-section"')
        .replace(
            new RegExp(`<section class="admin-section" id="${(active ? active.id : "dashboard")}Section"`),
            (matched) => matched.replace('class="admin-section"', 'class="admin-section active"')
        )
        // ссылки на ресурсы делаем абсолютными: у разделов теперь свои адреса, и относительный путь искал бы файл рядом с адресом
        .replace(/<link rel="stylesheet" href="[^"]*admin\.css[^"]*">/, `<link rel="stylesheet" href="${versionedAsset(root, "admin.css")}">`)
        .replace(
            /<script src="[^"]*admin\.js[^"]*"><\/script>/,
            // скрипт узнаёт открытый раздел от сервера — своего роутера у админки больше нет
            `<script>window.__ADMIN_SECTION__ = ${JSON.stringify(active ? active.id : "dashboard")};</script>\n    <script src="${versionedAsset(root, "admin.js")}"></script>`
        );
}

/** ответа для адреса, которого нет: без путей на диске и без стека */
export function renderNotFound(): string {
    return `<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <title>Страница не найдена</title>
    <style>
        body { font: 15px/1.5 -apple-system, "Segoe UI", sans-serif; margin: 15vh auto; max-width: 34rem; padding: 0 1.2rem; color: #1f2430; }
        p { color: #5c6472; }
        a { color: #1a4fd6; }
    </style>
</head>
<body>
    <h1>Страница не найдена</h1>
    <p>Такой страницы нет. Конструктор — <a href="/">там, где собирают КП</a>, админка — <a href="/admin">по списку разделов</a>.</p>
</body>
</html>`;
}
