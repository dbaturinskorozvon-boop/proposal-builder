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
    amocrm)     run_amocrm || failed=1 ;;
    shape)      run_shape || failed=1 ;;
    robust)     run_robust || failed=1 ;;
    jest)       run_jest || failed=1 ;;
    all)        node structure_check.mjs || failed=1; run_web || failed=1; run_acceptance || failed=1; run_amocrm || failed=1; run_shape || failed=1
              run_jest || failed=1
              run_robust || failed=1; run_pages || failed=1
              # выход 3 — браузера нет: это не отказ, а отсутствие проверки
              run_layout || [ $? -eq 3 ] || failed=1 ;;
    *) echo "не понимаю: $which (acceptance | amocrm | shape | robust | pages | web | layout | jest | all)"; exit 2 ;;
esac

if [ "$failed" -eq 0 ]; then echo; echo "все проверки пройдены"; else
    echo; echo "есть отказы — подробности выше"
fi
exit $failed
