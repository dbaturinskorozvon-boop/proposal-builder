#!/bin/bash
# Прогон приёмки API — TypeScript (api/test/acceptance.ts). Первичный пароль суперадмина берётся
# из файла доступов тестового экземпляра (tests/run-instance.sh) — читает его сам тест.
# Рабочий стек не трогать: приёмка создаёт учётки, меняет пароли и правит справочник.
#   ./acceptance.sh                                   # http://127.0.0.1:18082, доступы из /tmp/kp-accept
#   BASE=http://127.0.0.1:19000 KP_DIR=/tmp/other ./acceptance.sh
set -u
BASE=${BASE:-http://127.0.0.1:18082}
KP_DIR=${KP_DIR:-/tmp/kp-accept}
ACCESS_FILE=${ACCESS_FILE:-$KP_DIR/INITIAL_ACCESS.txt}

if [ ! -f "$ACCESS_FILE" ]; then echo "нет файла доступов $ACCESS_FILE — поднять: ./run-instance.sh"; exit 2; fi
grep -q "^admin@" "$ACCESS_FILE" || { echo "в $ACCESS_FILE нет строки admin@…"; exit 2; }

cd "$(dirname "$0")/../api"
BASE="$BASE" ACCESS_FILE="$ACCESS_FILE" npm run --silent test:acceptance
