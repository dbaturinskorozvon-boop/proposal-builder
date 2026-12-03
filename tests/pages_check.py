#!/usr/bin/env python3
"""Разделы админки по адресам: сервер решает, что показать, и не показывает чужое."""
import http.cookiejar
import json
import re
import urllib.error
import urllib.request

BASE = "http://127.0.0.1:18082"
jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
fails = []


def call(method, path, payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    request = urllib.request.Request(BASE + path, data=data, method=method, headers={"Content-Type": "application/json"} if data else {})
    try:
        with opener.open(request, timeout=10) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")


def check(label, condition, detail=""):
    print(("ok   " if condition else "FAIL ") + label + ((" — " + detail) if detail and not condition else ""))
    if not condition:
        fails.append(label)


def login(email, password):
    status, _ = call("POST", "/api/login", {"email": email, "password": password})
    return status


def active_section(html):
    found = re.search(r'window\.__ADMIN_SECTION__ = "([\w-]+)"', html)
    return found.group(1) if found else None


def nav_items(html):
    nav = re.search(r'<nav class="admin-nav">([\s\S]*?)</nav>', html)
    return re.findall(r'data-section="([\w-]+)"', nav.group(1) if nav else "")


def initial_password(email):
    with open("/tmp/kp-accept/INITIAL_ACCESS.txt", encoding="utf-8") as handle:
        for line in handle:
            if line.startswith(email):
                return line.split("—", 1)[1].strip()
    raise SystemExit(f"нет доступа для {email}")


print("--- адреса без входа ---")
status, body = call("GET", "/admin")
check("человека без входа пускает только на экран входа", "loginScreen" in body and 'id="adminLayout"' not in body)
status, body = call("GET", "/admin/managers")
check("чужому разделу — тот же экран входа", "loginScreen" in body and 'id="adminLayout"' not in body)
status, _ = call("GET", "/admin/kompas")
check("несуществующий раздел — 404", status == 404, str(status))
status, _ = call("GET", "/admin.html")
check("старый адрес редиректит", status == 200, str(status))   # urllib сам проходит 301
check("конструктор живёт на главном адресе", call("GET", "/")[1].count("app.js") > 0)
check("справочник доступен конструктору", call("GET", "/data.json")[0] == 200)
for path in ("/proposals.json", "/.git/config", "/tests/api_acceptance.py", "/api/../data.json", "/views/layout-admin.html", "/views/sections/managers.html"):
    check(f"{path} закрыт", call("GET", path)[0] == 404)

print("--- суперадмин: каждый раздел по своему адресу ---")
initial = initial_password("admin@skorozvon.ru")
check("вход", login("admin@skorozvon.ru", initial) == 200)
call("POST", "/api/password", {"current": initial, "next": "Super-Test-2026"})
jar.clear()
check("вход после смены пароля", login("admin@skorozvon.ru", "Super-Test-2026") == 200)

expect = {
    "dashboard": "Обзор",
    "managers": "Менеджеры",
    "special-offers": "Спецпредложения",
    "bonuses": "Бонусы",
    "report": "Отчёт по выставленным КП",
    "journal": "Журнал действий",
    "users": "Пользователи и доступы",
    "directions": "Направления",
    "settings": "Настройки",
}
for path, title in expect.items():
    status, body = call("GET", f"/admin/{path}")
    check(f"/admin/{path}: раздел {path}", status == 200 and active_section(body) == path, f"{status}, раздел {active_section(body)}")
    check(f"/admin/{path}: заголовок вкладки", f"<title>{title}" in body)
    check(f"/admin/{path}: активный пункт меню", f'admin-nav-item active" data-section="{path}"' in body)

status, body = call("GET", "/admin")
check("адрес без раздела — это обзор", active_section(body) == "dashboard")
check("меню строит сервер: все девять разделов", len(nav_items(body)) == 9, str(len(nav_items(body))))
check("ресурсы по абсолютным адресам", 'src="/admin.js' in body and 'href="/admin.css' in body)
check("версия ресурса подставляется", re.search(r'src="/admin\.js\?v=\d+"', body) is not None)

print("--- раздел приходит с данными, а не пустым ---")
status, body = call("GET", "/admin/managers")
rows = re.findall(r'<tr>\s*<td>', body)
check("строки менеджеров в ответе сервера", len(rows) > 0, f"строк {len(rows)}")
check("окна ожидания нет", "globalLoadingOverlay" not in body)
check("справочник передан странице", "window.__ADMIN_DATA__" in body and "window.__ADMIN_SHA__" in body)
check("фильтр направления отмечен сервером", re.search(r'<option value="all" selected>', body) is not None)


def heading_and_rows(html):
    """сколько сервер написал в заголовке и сколько строк положил в таблицу: расхождение
    выглядит как «данные потерялись», поэтому проверяем равенством"""
    title = re.search(r'\u041c\u0435\u043d\u0435\u0434\u0436\u0435\u0440\u044b: (\d+)', html)
    return (int(title.group(1)) if title else None, len(re.findall(r'<tr>\s*<td>', html)))


total_title, total_rows = heading_and_rows(body)
check("заголовок равен числу строк", total_title == total_rows and total_rows > 0, f"{total_title} против {total_rows}")
status, filtered = call("GET", "/admin/managers?direction=service")
check("фильтр из адреса попал в разметку", '<option value="service" selected>' in filtered)
filtered_title, filtered_rows = heading_and_rows(filtered)
check("заголовок после фильтра равен строкам",
      filtered_title is not None and filtered_title == filtered_rows, f"{filtered_title} против {filtered_rows}")
check("фильтр не добавляет строк", filtered_title is not None and total_title is not None and filtered_title <= total_title)

status, body = call("GET", "/admin/special-offers")
check("спецпредложения нарисованы сервером", 'editor-card-title' in body or 'empty-state' in body)

status, body = call("GET", "/admin/settings")
check("дата сохранения справочника в ответе", "Справочник сохранён" in body)

print("--- руководитель отдела: чужих разделов нет ---")
jar.clear()
check("вход РОПа", login("rop.kor2@skorozvon.ru", "rop12345") == 200)
call("POST", "/api/password", {"current": "rop12345", "next": "Rop-Test-2026"})
jar.clear()
check("вход после смены пароля", login("rop.kor2@skorozvon.ru", "Rop-Test-2026") == 200)
status, body = call("GET", "/admin")
check("в меню нет пользователей", "data-section=\"users\"" not in body)
check("в меню нет направлений", "data-section=\"directions\"" not in body)
check("журнал руководителю показан", "data-section=\"journal\"" in body)
status, body = call("GET", "/admin/users")
check("прямой адрес чужого раздела уводит на обзор", status == 200 and active_section(body) == "dashboard", active_section(body))
status, body = call("GET", "/admin/directions")
check("направления руководителю недоступны", active_section(body) == "dashboard")
check("данные пользователей не утекли в страницу", "api/users" not in body or "usersTable" in body)

print("--- ресурс не должен обгонять API ---")
status, _ = call("GET", "/api/doc/data.json")
check("API справочника отвечает", status == 200, str(status))
status, _ = call("GET", "/api/health")
check("health на месте", status == 200)

print()
print(f"итог: отказов {len(fails)}" + (": " + "; ".join(fails) if fails else ""))
