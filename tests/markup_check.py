#!/usr/bin/env python3
"""Разметка и скрипт должны совпадать: это единственная проверка опечаток в id без браузера.

Смысл: admin.js ищет элементы по id. Если такого id нет ни в разметке, ни среди элементов, которые
скрипт создаёт сам, раздел открывается пустым — выглядит как «данные пропали», хотя сломан один
идентификатор. Разметка админки лежит в views/ (каркас, вход и по файлу на раздел), поэтому id
собираются со всех этих файлов сразу.
"""
import glob
import re
import sys

FAILS = []


def used_ids(script):
    """id, за которыми скрипт приходит сам"""
    found = set(re.findall(r'getElementById\(\s*["\']([\w-]+)["\']', script))
    found |= set(re.findall(r'querySelector(?:All)?\(\s*["\']#([\w-]+)', script))
    return found


def declared_ids(*sources):
    """id, которые существуют на странице до запуска скрипта, и те, что скрипт делает сам"""
    ids = set()
    for text in sources:
        ids |= set(re.findall(r'\bid="([^"$(]+)"', text))          # id="managersTable"
        ids |= set(re.findall(r'\bid=`([^`$]+)`', text))
        ids |= set(re.findall(r"\bid='([^'$(]+)'", text))
        ids |= set(re.findall(r'\.id\s*=\s*["\']([\w-]+)["\']', text))   # элемент, созданный скриптом
    return ids


def read(path):
    with open(path, encoding="utf-8") as handle:
        return handle.read()


def server_sections():
    """разделы, которые отдаёт сервер (api/src/pages/sections.ts)"""
    return set(re.findall(r'\bid:\s*"([\w-]+)"', read("../api/src/pages/sections.ts")))


def section_templates():
    """файлы разделов: views/sections/managers.html → managers"""
    return {path.split("/")[-1][:-len(".html")]: path for path in sorted(glob.glob("../views/sections/*.html"))}


# — id из скрипта против разметки —
admin_sources = [read("../views/layout-admin.html"), read("../views/login.html")] + \
                [read(path) for path in section_templates().values()]
for markup, script_path, label in [(admin_sources, "../admin.js", "admin.js"),
                                   ([read("../index.html")], "../app.js", "app.js")]:
    script = read(script_path)
    missing = sorted(used_ids(script) - declared_ids(*(markup + [script])))
    if missing:
        print(f"FAIL {label}: ищет элементы, которых нет в разметке: {', '.join(missing)}")
        FAILS.append(label)
    else:
        print(f"ok   {label}: все запрошенные элементы есть в разметке")

# — адрес раздела и его файл: разъехались — раздел открывается пустым —
addresses = server_sections()
templates = section_templates()
without_file = sorted(a for a in addresses if a not in templates)
without_address = sorted(name for name in templates if name not in addresses)
if without_file:
    print(f"FAIL раздел отдаётся по адресу, файла разметки нет: {', '.join(without_file)}")
    FAILS.append("файлы разделов")
if without_address:
    print(f"FAIL файл разметки есть, адреса на сервере нет: {', '.join(without_address)}")
    FAILS.append("файлы разделов")
if not (without_file or without_address):
    print(f"ok   адреса разделов и файлы разметки соответствуют друг другу ({len(addresses)} разделов)")

# — экран входа не должен содержать админного каркаса: иначе «мелькание» возвращается —
login = read("../views/login.html")
if 'id="adminLayout"' in login or 'class="admin-nav"' in login:
    print("FAIL на странице входа оказалась админная разметка")
    FAILS.append("экран входа")
else:
    print("ok   страница входа отдельно: админной разметки в ней нет")

# — блоки разделов: id ставит каркас из id раздела, проверка, что шаблон одного раздела —
layout = read("../views/layout-admin.html")
if 'class="admin-section active"' not in layout or "{{{content}}}" not in layout:
    print("FAIL каркас не помечает раздел активным или не вставляет его содержимое")
    FAILS.append("каркас")
else:
    print("ok   каркас вставляет раздел готовым и помеченным активным")

print()
print(f"итог: отказов {len(FAILS)}" + (": " + ", ".join(FAILS) if FAILS else ""))
sys.exit(1 if FAILS else 0)
