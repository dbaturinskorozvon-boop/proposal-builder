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

print()
print(f"итог: отказов {len(fails)}" + (": " + ", ".join(fails) if fails else ""))
sys.exit(1 if fails else 0)
