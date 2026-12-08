#!/usr/bin/env bash
# Все проверки конструктора КП одной командой. Каждый прогон поднимает свой экземпляр
# на свежей базе в /tmp — боевая база не участвует. Разметка, страницы и вид — node-скрипты
# в test/ (*.mjs); приёмка API — следующей за этим переводом на TypeScript.
#
#   ./checks.sh              оба набора
#   ./checks.sh acceptance   только API
#   ./checks.sh pages        только разделы админки и раздача файлов
#   ./checks.sh web          только фронт-гейты: типы, юнит-спек-и, сборка Vue
#   ./checks.sh layout       только вид админки в Chromium (нужен контейнер browser-playwright)
set -euo pipefail
cd "$(dirname "$0")"

which=${1:-all}
failed=0

run_acceptance() {
    echo "== API: права, реестр, метрики, справочник, журнал =="
    ./run-instance.sh >/dev/null
    ./acceptance.sh
}

run_web() {
    echo "== Web: типы Vue, юнит-спек-и, сборка бандла =="
    npm run typecheck:web >/dev/null 2>&1 || failed=1
    npm run test:unit >/dev/null 2>&1 || failed=1
    npm run build:web >/dev/null 2>&1 || failed=1
}

run_webe2e() {
    echo "== Playwright: браузерная приёмка Vue против тестового экземпляра =="
    ./run-instance.sh >/dev/null || return 1
    docker ps --format '{{.Names}}' | grep -qx browser-playwright || {
        echo "нет контейнера browser-playwright — браузерной приёмки не было"
        return 1
    }
    local dir=${KP_DIR:-/tmp/kp-accept}
    local base="http://176.53.245.238:18082"
    local line email pass
    line=$(grep '^admin@' "$dir/INITIAL_ACCESS.txt" | head -1)
    email=${line%% *}
    pass=$(printf '%s' "$line" | awk -F'— ' '{print $2}')
    # раннер живёт в контейнере с Chromium: на хосте браузера нет, а из реестра он не нужен
    docker exec browser-playwright sh -c 'test -d /tmp/e2e/node_modules/@playwright/test || { mkdir -p /tmp/e2e && cd /tmp/e2e && npm init -y >/dev/null 2>&1 && npm i @playwright/test --no-fund --no-audit >/dev/null 2>&1; }' || return 1
    docker cp ../playwright.config.ts browser-playwright:/tmp/e2e/playwright.config.ts >/dev/null || return 1
    docker exec -u root browser-playwright sh -c 'rm -rf /tmp/e2e/test/web-e2e && mkdir -p /tmp/e2e/test' || return 1
    docker cp ../test/web-e2e browser-playwright:/tmp/e2e/test/web-e2e >/dev/null || return 1
    # РОП-учётка тестового экземпляра: пароль rop12345 из старого кода (см. INITIAL_ACCESS.txt),
    # смена обязательна - сценарий сам её проходит
    docker exec -e KP_BASE_URL="$base" -e PW_CHROMIUM=/usr/bin/chromium \
        -e KP_ADMIN_EMAIL="$email" -e KP_ADMIN_PASS="$pass" -e KP_ADMIN_NEW="Web-E2e-Admin-2026" \
        -e KP_ROP_EMAIL="rop.kor2@skorozvon.ru" -e KP_ROP_PASS="rop12345" -e KP_ROP_NEW="Web-E2e-Rop-2026" \
        browser-playwright sh -c 'cd /tmp/e2e && npx playwright test' || return 1
}

run_pages() {
    echo "== Страницы: адреса разделов, меню по роли, закрытые файлы =="
    ./run-instance.sh >/dev/null
    node pages_check.mjs
}

run_layout() {
    echo "== Вид: первый кадр раздела, галочки, отступы, ширина =="
    ./layout.sh
}

run_amocrm() {
    echo "== amoCRM: обмен сделками на подставном CRM (живой не трогаем) =="
    node amocrm_check.mjs
}

run_shape() {
    echo "== Схемы: приведение «1», null и мусора к строгим типам =="
    node shape_check.mjs
}

run_jest() {
    echo "== Jest: e2e-приёмка приложения и контракты схем (временная база, CRM выключена) =="
    npx jest -c jest-e2e.json --runInBand || failed=1
}

run_robust() {
    echo "== Надёжность: двоичные тела, битый JSON, мусор вместо объекта =="
    node robust_check.mjs
}

case "$which" in
    structure) node structure_check.mjs || failed=1 ;;
    acceptance) run_acceptance || failed=1 ;;
    pages)      run_pages || failed=1 ;;
    web)        run_web || failed=1 ;;
    layout)     run_layout || failed=1 ;;
    webe2e)     run_webe2e || failed=1 ;;
    amocrm)     run_amocrm || failed=1 ;;
    shape)      run_shape || failed=1 ;;
    robust)     run_robust || failed=1 ;;
    jest)       run_jest || failed=1 ;;
    all)        node structure_check.mjs || failed=1; run_web || failed=1; run_acceptance || failed=1; run_amocrm || failed=1; run_shape || failed=1
              run_jest || failed=1
              run_robust || failed=1; run_pages || failed=1; run_webe2e || failed=1
              # выход 3 — браузера нет: это не отказ, а отсутствие проверки
              run_layout || [ $? -eq 3 ] || failed=1 ;;
    *) echo "не понимаю: $which (acceptance | amocrm | shape | robust | pages | web | layout | jest | all)"; exit 2 ;;
esac

if [ "$failed" -eq 0 ]; then echo; echo "все проверки пройдены"; else
    echo; echo "есть отказы — подробности выше"
fi
exit $failed
