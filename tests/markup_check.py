#!/usr/bin/env python3
"""Разметка и скрипт должны совпадать: браузера на сервере нет, это единственная проверка опечаток в id.

Смысл: admin.js ищет элементы по id. Если такого id нет ни в разметке, ни среди элементов, которые
скрипт создаёт сам, раздел открывается пустым — выглядит как «данные пропали», хотя сломан один идентификатор. Проверка сравнивает, что скрипт
ищет, с тем, что есть в разметке или создаётся этим же скриптом.
"""
import re
import sys

PAIRS = [("../admin.html", "../admin.js"), ("../index.html", "../app.js")]
fails = []


def used_ids(script):
    """id, за которыми скрипт приходит сам"""
    found = set(re.findall(r'getElementById\(\s*["\']([\w-]+)["\']', script))
    found |= set(re.findall(r'querySelector(?:All)?\(\s*["\']#([\w-]+)', script))
    return found


def declared_ids(*sources):
    """id, которые существуют на странице до запуска скрипта, и те, что скрипт делает сам"""
    ids = set()
    for text in sources:
        ids |= set(re.findall(r'\bid="([^"$(]+)"', text))          # id="managersBody"
        ids |= set(re.findall(r'\bid=`([^`$]+)`', text))
        ids |= set(re.findall(r"\bid='([^'$(]+)'", text))
        ids |= set(re.findall(r'\.id\s*=\s*["\']([\w-]+)["\']', text))   # элемент, созданный скриптом
    return ids


def section_blocks(page):
    """блоки разделов в разметке: <section class="admin-section" id="managersSection">"""
    return set(re.findall(r'<section class="admin-section[^"]*"\s+id="([\w-]+)Section"', page))


def server_sections(source):
    """адреса разделов, которые отдаёт сервер (api/src/pages/sections.ts)"""
    return set(re.findall(r'\bid:\s*"([\w-]+)"', source))


for html_path, js_path in PAIRS:
    with open(html_path, encoding="utf-8") as handle:
        page = handle.read()
    with open(js_path, encoding="utf-8") as handle:
        script = handle.read()

    missing = sorted(used_ids(script) - declared_ids(page, script))
    name = js_path.split("/")[-1]
    if missing:
        print(f"FAIL {name}: ищет элементы, которых нет в {html_path.split('/')[-1]}: {', '.join(missing)}")
        fails.append(name)
    else:
        print(f"ok   {name}: все запрошенные элементы есть в разметке")

with open("../api/src/pages/sections.ts", encoding="utf-8") as handle:
    sections_source = handle.read()
with open("../admin.html", encoding="utf-8") as handle:
    admin_page = handle.read()

# адрес /admin/special-offers и блок specialOffersSection — разные имена: если они разъехались,
# раздел открывается пустым, и это выглядит как «данные пропали», а не как опечатка
addresses = {s for s in server_sections(sections_source) if s != "login"}
blocks = section_blocks(admin_page)
only_server = sorted(a for a in addresses if a not in blocks)
only_page = sorted(b for b in blocks if b not in addresses)
if only_server:
    print(f"FAIL разделы отдаются, но блока в разметке нет: {', '.join(only_server)}")
    fails.append("section ids")
if only_page:
    print(f"FAIL блоки в разметке без адреса на сервере: {', '.join(only_page)}")
    fails.append("section ids")
if not (only_server or only_page):
    print(f"ok   адреса разделов и блоки в разметке соответствуют друг другу ({len(addresses)} разделов)")

print()
print(f"итог: отказов {len(fails)}" + (": " + ", ".join(fails) if fails else ""))
sys.exit(1 if fails else 0)
