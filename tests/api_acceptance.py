#!/usr/bin/env python3
"""Приёмка API конструктора КП — раздел 3 ТЗ (права, реестр, метрики, справочник, журнал).

Запускается против поднятого kp-api на ОТДЕЛЬНОЙ тестовой базе, боевую не трогает:

    cd tests && ./run-instance.sh && ./acceptance.sh

или вручную:

    cd api && KP_DB_PATH=/tmp/kptest/kp.sqlite PORT=18081 node dist/main.js &
    cd .. && ACCESS_FILE=/tmp/kptest/INITIAL_ACCESS.txt BASE=http://127.0.0.1:18081 python3 tests/api_acceptance.py

Выход 0 — все проверки пройдены. Расчёты конструктора (app.js) тест не меняет.
"""
import base64
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta

BASE = os.environ.get("BASE", "http://127.0.0.1:18081")
ADMIN = os.environ.get("ADMIN_EMAIL", "admin@skorozvon.ru")
ACCESS_FILE = os.environ.get("ACCESS_FILE", "/tmp/kptest/INITIAL_ACCESS.txt")
MANAGER_ID = os.environ.get("MANAGER_ID", "5")
ROP_EMAIL = "rop.discovery@skorozvon.ru"     # учётка из сида, пароль известный из старого кода
ROP_PASSWORD = "rop12345"
STAMP = date.today().strftime("%H%M%S")

if "ADMIN_PASS" in os.environ:
    ADMIN_PASS = os.environ["ADMIN_PASS"]
else:
    ADMIN_PASS = next(line.split("—")[-1].strip() for line in open(ACCESS_FILE, encoding="utf-8") if line.startswith(ADMIN))

passed = failed = 0


def call(method, path, payload=None, jar=None):
    """jar — словарь cookie; None — запрос без сессии."""
    data = None
    headers = {"Accept": "application/json"}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    if jar:
        headers["Cookie"] = "; ".join(f"{k}={v}" for k, v in jar.items())
    request = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            status, body, hdrs = response.status, response.read(), response.headers
    except urllib.error.HTTPError as error:
        status, body, hdrs = error.code, error.read(), error.headers
    except Exception as error:                                   # noqa: BLE001
        return 0, b"", {}
    for line in hdrs.get_all("Set-Cookie") or []:
        name, _, value = line.split(";")[0].partition("=")
        if jar is not None:
            if value.strip():
                jar[name] = value.strip()
            else:
                jar.pop(name, None)
    return status, body, hdrs


def json_call(method, path, payload=None, jar=None):
    status, body, hdrs = call(method, path, payload, jar)
    try:
        parsed = json.loads(body.decode("utf-8"))
    except Exception:                                             # noqa: BLE001
        parsed = None
    return status, parsed, body, hdrs


def check(name, expected, actual):
    global passed, failed
    if expected == actual:
        passed += 1
        print(f"ok   {name}")
    else:
        failed += 1
        print(f"FAIL {name}: ожидали {expected!r}, получили {actual!r}")


def status_is(name, expected, method, path, payload=None, jar=None):
    status, parsed, _, _ = json_call(method, path, payload, jar)
    check(name, expected, status)
    return parsed


def note(text):
    print(f"     · {text}")


today = date.today()
FRM = date(today.year, 1, 1).isoformat()
TO = (today + timedelta(days=1)).isoformat()
WINDOW = f"from={FRM}&to={TO}"

print(f"=== приёмка {BASE} ===")

print("\n--- вход и анонимный доступ ---")
status_is("реестр без входа закрыт", 401, "GET", "/api/proposals")
status_is("список пользователей без входа", 401, "GET", "/api/users")
status_is("журнал без входа", 401, "GET", "/api/audit")
status_is("метрики без входа", 401, "GET", f"/api/stats?{WINDOW}")
status_is("CSV без входа", 401, "GET", f"/api/export/proposals.csv?{WINDOW}")
status_is("data.json через API без входа", 401, "GET", "/api/doc/data.json")
status_is("несуществующий маршрут", 404, "DELETE", "/api/users")
status_is("неверный пароль", 401, "POST", "/api/login", {"email": ADMIN, "password": "ne-parol-voobshche"}, {})
admin = {}
status_is("вход суперадмина", 200, "POST", "/api/login", {"email": ADMIN, "password": ADMIN_PASS}, admin)
me = status_is("/me после входа", 200, "GET", "/api/me", None, admin)
check("выпущенный пароль требует смены", True, bool((me or {}).get("mustChangePassword")))
check("до смены пароля в реестр не пускает", 423, call("GET", "/api/proposals", None, admin)[0])
ADMIN_NEW = f"Acc-{STAMP}-admin"
status_is("смена выпущенного пароля", 200, "POST", "/api/password", {"current": ADMIN_PASS, "next": ADMIN_NEW}, admin)
admin.clear()
status_is("выпущенный пароль больше не подходит", 401, "POST", "/api/login", {"email": ADMIN, "password": ADMIN_PASS}, {})
status_is("вход со своим паролем", 200, "POST", "/api/login", {"email": ADMIN, "password": ADMIN_NEW}, admin)
me = status_is("/me после смены", 200, "GET", "/api/me", None, admin)
check("роль из /api/me", "superadmin", (me or {}).get("role"))
check("требования смены больше нет", False, bool((me or {}).get("mustChangePassword")))

print("\n--- учётки: создание, пароль, деактивация, блокировка (ТЗ 3.2) ---")
users_before = len(status_is("список пользователей", 200, "GET", "/api/users", None, admin)["rows"])
email_mgr = f"tester.{STAMP}@skorozvon.ru"
password_mgr = "Tester-2026-pass"
created = status_is("создание менеджера", 201, "POST", "/api/users", {
    "email": email_mgr, "full_name": "Тест Приёмка", "role": "manager",
    "password": password_mgr, "managerId": MANAGER_ID}, admin)
manager_id_new = (created or {}).get("id")
status_is("второй раз тот же email", 400, "POST", "/api/users", {
    "email": email_mgr, "full_name": "дубль", "role": "manager", "password": password_mgr}, admin)
status_is("пароль короче 8 символов", 400, "POST", "/api/users", {
    "email": f"short.{STAMP}@skorozvon.ru", "full_name": "короткий", "role": "manager", "password": "abc"}, admin)
status_is("непохожий email", 400, "POST", "/api/users", {
    "email": "ne-email", "full_name": "почта", "role": "manager", "password": password_mgr}, admin)

manager = {}
status_is("вход созданного менеджера", 200, "POST", "/api/login", {"email": email_mgr, "password": password_mgr}, manager)
status_is("менеджер: свой список пользователей", 403, "GET", "/api/users", None, manager)
status_is("менеджер: журнал", 403, "GET", "/api/audit", None, manager)
status_is("менеджер: создать пользователя", 403, "POST", "/api/users", {
    "email": "hos@skorozvon.ru", "full_name": "х", "role": "manager", "password": password_mgr}, manager)
status_is("менеджер: сохранить справочник", 403, "PUT", "/api/doc/data.json", {"sha": "x", "content": "e30="}, manager)
status_is("менеджер: дать себе пароль", 403, "POST", f"/api/users/{manager_id_new}/password", {}, manager)
status_is("менеджер: метрики со своими цифрами", 200, "GET", f"/api/stats?{WINDOW}", None, manager)
status_is("смену пароля видит только суперадмин", 403, "POST", "/api/users/1/password", {}, manager)

rop = {}
status_is("вход РОПа", 200, "POST", "/api/login", {"email": ROP_EMAIL, "password": ROP_PASSWORD}, rop)
ROP_NEW = f"Acc-{STAMP}-rop"
status_is("РОП меняет пароль из старого кода", 200, "POST", "/api/password", {"current": ROP_PASSWORD, "next": ROP_NEW}, rop)
rop.clear()
status_is("вход РОПа со своим паролем", 200, "POST", "/api/login", {"email": ROP_EMAIL, "password": ROP_NEW}, rop)
status_is("РОПу чужие пользователи не видны", 403, "GET", "/api/users", None, rop)

print("\n--- каждая генерация КП попадает в реестр, повтор = версия (ТЗ 3.5) ---")
company = f"ООО Приёмка {STAMP}"


def proposal(extra=None):
    payload = {"company": company, "managerId": MANAGER_ID, "managerName": "Тест Приёмка",
               "proposalType": "skorozvon", "productTotal": 100000, "extrasTotal": 25000,
               "total": 122500, "discountAmount": 2500}
    payload.update(extra or {})
    return payload


first = status_is("менеджер записал КП", 201, "POST", "/api/proposals", proposal({"id": f"acc-{STAMP}-1"}))
second = status_is("та же компания второй раз", 201, "POST", "/api/proposals",
                   proposal({"id": f"acc-{STAMP}-2", "total": 115000, "productTotal": 90000, "extrasTotal": 30000}))
check("версия второй записи", 2, (second or {}).get("version"))
third = status_is("КП с ссылкой на сделку amoCRM", 201, "POST", "/api/proposals", proposal({
    "id": f"acc-{STAMP}-3", "company": f"ООО Сделка {STAMP}",
    "dealUrl": "https://s150200544464454.amocrm.ru/leads/detail/987654"}))
check("ссылка распознана, id сделки сохранён", "987654", str(status_is(
    "запись видна фильтру по сделке", 200, "GET", "/api/proposals?dealId=987654", None, admin)["rows"][0]["dealId"]))
family = status_is("поиск по компании", 200, "GET", f"/api/proposals?company={urllib.parse.quote(company)}", None, admin)["rows"]
check("в реестре обе версии компании", 2, len(family))
check("последняя ровно одна", 1, sum(1 for r in family if r["isLatest"]))
check("последняя — вторая", (second or {}).get("id"), next((r["id"] for r in family if r["isLatest"]), None))
check("старая версия помечена не последней", False, next((r["isLatest"] for r in family if r["id"] == (first or {}).get("id")), None))
single = status_is("запись по её id", 200, "GET", f"/api/proposals?id={first['id']}", None, admin)["rows"]
check("фильтр по id отдаёт одну запись", 1, len(single))
check("фильтр по несуществующему id — пусто", 0, len(status_is("несуществующий id", 200, "GET", "/api/proposals?id=net-takogo", None, admin)["rows"]))
status_is("пустая компания отклонена", 400, "POST", "/api/proposals", {"company": "", "managerId": MANAGER_ID, "total": 1})
status_is("черновик сохраняется", 201, "POST", "/api/proposals", proposal({"id": f"acc-{STAMP}-4", "status": "draft"}))

print("\n--- видимость: менеджер — только свои, РОП — свой отдел (ТЗ 3.8) ---")
mine = status_is("менеджер читает реестр", 200, "GET", "/api/proposals?limit=2000", None, manager)["rows"]
check("чужих записей у менеджера нет", 0, sum(1 for r in mine if str(r["managerId"]) != str(MANAGER_ID)))
note(f"своих записей у менеджера: {len(mine)}")
alls = status_is("суперадмин читает реестр", 200, "GET", f"/api/proposals?{WINDOW}&limit=5000", None, admin)["rows"]
check("у суперадмина записей больше", True, len(alls) > len(mine))
note(f"всего записей в окне: {len(alls)}")
rop_rows = status_is("РОП читает реестр", 200, "GET", "/api/proposals?limit=5000", None, rop)["rows"]
check("РОП видит только свой отдел", 0, sum(1 for r in rop_rows if r["departmentKey"] not in ("discovery", None)))
note(f"записей в отделе «Активные продажи»: {len(rop_rows)}")
status_is("фильтр по направлению не расширяет права менеджера", 403 if False else 200, "GET", "/api/proposals?department=kor2", None, manager)
check("и у менеджера в этой выборке только свои", 0, sum(
    1 for r in status_is("менеджер с фильтром по направлению", 200, "GET", "/api/proposals?department=kor2", None, manager)["rows"]
    if str(r["managerId"]) != str(MANAGER_ID)))

print("\n--- метрики против ручного счёта по реестру (ТЗ 3.8) ---")
stats = status_is("метрики суперадмина", 200, "GET", f"/api/stats?{WINDOW}", None, admin)
window_rows = [r for r in alls if FRM <= r["dayLocal"] <= TO]
latest_issued = [r for r in window_rows if r["isLatest"] and r["status"] == "issued"]
check("КП выставлено = уникальных сделок в реестре",
      len({(r["dealKey"] or f"p:{r['id']}") for r in window_rows if r["status"] == "issued"}),
      stats["totals"]["dealsIssued"])
check("всего генераций = строк реестра", len(window_rows), stats["totals"]["generations"])
check("сумма КП = ручной сумме последних выставленных",
      round(sum(r["total"] for r in latest_issued), 2), round(stats["totals"]["sumTotal"], 2))
check("сумма продуктов = ручной счёт",
      round(sum(r["productTotal"] for r in latest_issued), 2), round(stats["totals"]["sumProduct"], 2))
check("сумма допов = ручной счёт",
      round(sum(r["extrasTotal"] for r in latest_issued), 2), round(stats["totals"]["sumExtras"], 2))
deals = len({(r["dealKey"] or f"p:{r['id']}") for r in window_rows if r["status"] == "issued"})
check("средний чек = сумма / сделки",
      round(sum(r["total"] for r in latest_issued) / deals) if deals else 0, stats["totals"]["avgCheck"])
check("скидки = ручной счёт", round(sum(r["discountAmount"] or 0 for r in latest_issued), 2),
      round(stats["totals"]["discountSum"], 2))
check("разбивка по менеджерам в сумме = итог", round(sum(r["total"] for r in latest_issued), 2),
      round(sum(b["sumTotal"] for b in stats["byManager"]), 2))
check("разбивка по отделам в сумме = итог", round(sum(r["total"] for r in latest_issued), 2),
      round(sum(b["sumTotal"] for b in stats["byDepartment"]), 2))
manual_by_manager = {}
for r in latest_issued:
    manual_by_manager[r["managerName"]] = round(manual_by_manager.get(r["managerName"], 0) + r["total"], 2)
report_by_manager = {b["key"]: round(b["sumTotal"], 2) for b in stats["byManager"]}
check("разбивка по менеджерам = ручной счёт", True,
      all(abs(report_by_manager.get(k, 0) - v) < 0.01 for k, v in manual_by_manager.items()))
mgr_stats = status_is("метрики менеджера", 200, "GET", f"/api/stats?{WINDOW}", None, manager)
mine_window = [r for r in mine if FRM <= r["dayLocal"] <= TO and r["isLatest"] and r["status"] == "issued"]
check("цифры менеджера = сумме его записей", round(sum(r["total"] for r in mine_window), 2),
      round(mgr_stats["totals"]["sumTotal"], 2))
check("в разбивке менеджера только его генерации",
      len([r for r in mine if FRM <= r["dayLocal"] <= TO]),
      sum(b["generations"] for b in mgr_stats["byManager"]))
one_day = status_is("метрики за один день", 200, "GET", f"/api/stats?from={today.isoformat()}&to={today.isoformat()}", None, admin)
check("день — это подмножество года", True, one_day["totals"]["generations"] <= stats["totals"]["generations"])

print("\n--- CSV: Excel открывает без танцев (ТЗ 3.6) ---")
status_csv, raw, _ = call("GET", f"/api/export/proposals.csv?{WINDOW}", None, admin)
check("экспорт доступен", 200, status_csv)
check("BOM для Excel", b"\xef\xbb\xbf", raw[:3])
lines = raw.decode("utf-8-sig").splitlines()
check("разделитель «;»", True, ";" in lines[0])
check("кириллица в заголовке", True, "Менеджер" in lines[0] and "Итого" in lines[0])
check("строк = записи + заголовок", len(window_rows) + 1, len(lines))
csv_manager_raw = call("GET", f"/api/export/proposals.csv?{WINDOW}", None, manager)[1].decode("utf-8-sig").splitlines()
check("CSV менеджера доступен", 200, call("GET", f"/api/export/proposals.csv?{WINDOW}", None, manager)[0])
check("в CSV менеджера только его записи", len([r for r in mine if FRM <= r["dayLocal"] <= TO]) + 1, len(csv_manager_raw))

print("\n--- справочник: версионность, запрет затирания, откат (ТЗ 3.4) ---")
doc = status_is("справочник читается по API", 200, "GET", "/api/doc/data.json", None, admin)
original = base64.b64decode(doc["content"]).decode("utf-8")
catalog = json.loads(original)
marker = " (приёмка)"
catalog["bonuses"][0]["title"] += marker
status_is("сохранение по актуальному sha", 200, "PUT", "/api/doc/data.json", {
    "sha": doc["sha"], "message": "приёмка: правка бонуса",
    "content": base64.b64encode(json.dumps(catalog, ensure_ascii=False).encode("utf-8")).decode()}, admin)
check("общая ссылка /data.json отдаёт исправленное", True,
      marker in call("GET", "/data.json")[1].decode("utf-8"))
status_is("устаревший sha не затирает правку коллеги", 409, "PUT", "/api/doc/data.json", {
    "sha": doc["sha"], "content": base64.b64encode(b"{}").decode()}, admin)
status_is("сохранение без sha запрещено", 400, "PUT", "/api/doc/data.json", {
    "content": base64.b64encode(b"{}").decode()}, admin)
fresh = status_is("перечитать справочник", 200, "GET", "/api/doc/data.json", None, admin)["sha"]


def put_broken(name, obj_or_bytes):
    raw_body = obj_or_bytes if isinstance(obj_or_bytes, bytes) else json.dumps(obj_or_bytes, ensure_ascii=False).encode("utf-8")
    status_is(name, 400, "PUT", "/api/doc/data.json", {
        "sha": fresh, "content": base64.b64encode(raw_body).decode()}, admin)


put_broken("пустой справочник отклонён", {})
incomplete = json.loads(original)
del incomplete["tariffs"]
put_broken("справочник без тарифов отклонён", incomplete)
nomgr = json.loads(original)
nomgr["managers"] = []
put_broken("без менеджеров отклонён", nomgr)
put_broken("битый JSON отклонён", b'{"managers": ')
status_is("история версий есть", 200, "GET", "/api/doc/data.json/history", None, admin)
history = status_is("история доступна", 200, "GET", "/api/doc/data.json/history", None, admin)
check("в истории минимум две версии", True, len(history) >= 2)
status_is("откат на прежнюю версию", 200, "POST", "/api/doc/data.json/restore", {"sha": doc["sha"]}, admin)
check("тестовой правки после отката нет", False, marker in call("GET", "/data.json")[1].decode("utf-8"))
check("содержимое равно исходному", original, base64.b64decode(
    status_is("справочник снова читается", 200, "GET", "/api/doc/data.json", None, admin)["content"]).decode("utf-8"))
status_is("история — только суперадмину", 403, "GET", "/api/doc/data.json/history", None, manager)
status_is("откат — только суперадмину", 403, "POST", "/api/doc/data.json/restore", {"sha": doc["sha"]}, manager)

print("\n--- журнал действий (ТЗ 3.7) — сверяется в конце, когда все действия совершены ---")

print("\n--- ограничение попыток входа и разблокировка (ТЗ 3.2) ---")
email_lock = f"locked.{STAMP}@skorozvon.ru"
locked = status_is("создание учётки для блокировки", 201, "POST", "/api/users", {
    "email": email_lock, "full_name": "Тест Блокировка", "role": "manager",
    "password": "Locked-2026-pass", "managerId": "9002"}, admin)
for _ in range(5):
    status_is("неверный пароль", 401, "POST", "/api/login", {"email": email_lock, "password": "wrong"}, {})
status_is("шестая попытка, даже верная, отклонена", 429, "POST", "/api/login", {
    "email": email_lock, "password": "Locked-2026-pass"}, {})
locked_user = next(u for u in status_is("пользователи", 200, "GET", "/api/users", None, admin)["rows"] if u["email"] == email_lock)
check("в списке видно блокировку", True, bool(locked_user.get("lockedUntil")))
status_is("суперадмин снимает блокировку", 200, "POST", f"/api/users/{locked_user['id']}/unlock", {}, admin)
status_is("после разблокировки вход проходит", 200, "POST", "/api/login", {
    "email": email_lock, "password": "Locked-2026-pass"}, {})

print("\n--- сброс пароля и деактивация ---")
issued = status_is("сброс пароля", 200, "POST", f"/api/users/{manager_id_new}/password", {}, admin).get("password")
check("новый пароль выдан одним разом", True, bool(issued) and len(issued) >= 10)
status_is("старый пароль больше не подходит", 401, "POST", "/api/login", {"email": email_mgr, "password": password_mgr}, {})
fresh_jar = {}
status_is("вход со сброшенным паролем", 200, "POST", "/api/login", {"email": email_mgr, "password": issued}, fresh_jar)
check("требование сменить пароль выставлено", True, bool(status_is("менеджер вошёл", 200, "GET", "/api/me", None, fresh_jar).get("mustChangePassword")))
records_before = len([r for r in status_is("реестр", 200, "GET", "/api/proposals?limit=5000", None, admin)["rows"] if str(r["managerId"]) == str(MANAGER_ID)])
status_is("деактивация", 200, "PATCH", f"/api/users/{manager_id_new}", {"isActive": False}, admin)
status_is("сессия деактивированного закрыта", 401, "GET", "/api/me", None, fresh_jar)
status_is("деактивированный не входит", 401, "POST", "/api/login", {"email": email_mgr, "password": issued}, {})
records_after = len([r for r in status_is("реестр снова", 200, "GET", "/api/proposals?limit=5000", None, admin)["rows"] if str(r["managerId"]) == str(MANAGER_ID)])
check("его записи в реестре сохранились", records_before, records_after)

print("\n--- журнал действий: все действия на месте (ТЗ 3.7) ---")
audit = status_is("журнал доступен", 200, "GET", "/api/audit?limit=500", None, admin)["rows"]
actions = {r["action"] for r in audit}
for action in ("login", "login.failed", "user.create", "user.update", "user.password.reset",
               "user.unlock", "document.save", "document.restore"):
    check(f"в журнале есть {action}", True, action in actions)
check("у записей есть кто и откуда", True, all(r.get("actorEmail") and r.get("ip") for r in audit[:20]))
check("журнал сортирован от новых к старым", True, audit == sorted(audit, key=lambda r: -r["id"]))

print("\n--- выход ---")
status_is("выход", 200, "POST", "/api/logout", {}, rop)
status_is("после выхода API закрыт", 401, "GET", "/api/me", None, rop)
check("число пользователей вернулось к исходному плюс тестовые", True,
      len(status_is("список", 200, "GET", "/api/users", None, admin)["rows"]) == users_before + 2)

print(f"\nпройдено: {passed}, провалено: {failed}")
sys.exit(0 if failed == 0 else 1)
