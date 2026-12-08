#!/bin/bash
# Проверка вида админки настоящим Chromium: первый кадр раздела, квадратные галочки,
# отступы между блоками, ширина раздела (test/layout_check.mjs).
#
# Экземпляр поднимается свой, на чистой базе в /tmp: проверка входит суперадмином и меняет
# выданный пароль — на боевом стеке так делать нельзя.
#
#   ./layout.sh
#   PORT=19000 CONTAINER=browser-playwright ./layout.sh
#
# Без контейнера browser-playwright проверка не считается проваленной: выход 3, остальное
# можно проверять и дальше.
set -u
cd "$(dirname "$0")"
PORT=${PORT:-18082}
KP_DIR=${KP_DIR:-/tmp/kp-accept}
CONTAINER=${CONTAINER:-browser-playwright}
BASE="http://176.53.245.238:${PORT}"

if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
    echo "пропуск: нет контейнера $CONTAINER — проверки вида не было"
    exit 3
fi

./run-instance.sh > /dev/null || { echo "не поднялся тестовый экземпляр (см. test/run-instance.sh)"; exit 2; }

# вход: выданный пароль → свой (после смены сервер пускает в разделы) → cookie для браузера
jar=$(mktemp)
# доступ из файла первичных паролей: строка вида «admin@skorozvon.ru — AbCd1234»
line=$(grep '^admin@' "$KP_DIR/INITIAL_ACCESS.txt" | head -1)
EMAIL=${line%% *}
PASS=$(printf '%s' "$line" | awk -F'— ' '{print $2}')

new_pass="Layout-Check-2026"
curl -s -o /dev/null -c "$jar" -X POST "$BASE/api/login" -H 'Content-Type: application/json' \
     -d "{\"email\":\"$EMAIL\",\"password\":\"$PASS\"}"
# поля у смены пароля — current и next (src/shared/contracts/auth.shape.ts)
changed=$(curl -s -b "$jar" -c "$jar" -X POST "$BASE/api/password" -H 'Content-Type: application/json' \
     -d "{\"current\":\"$PASS\",\"next\":\"$new_pass\"}")
echo "$changed" | grep -q '"ok":true' || { echo "не вышли из обязательной смены пароля: $changed"; rm -f "$jar"; exit 2; }

# смена пароля закрыла все открытые входы — входим заново, уже своим паролем
curl -s -o /dev/null -c "$jar" -X POST "$BASE/api/login" -H 'Content-Type: application/json' \
     -d "{\"email\":\"$EMAIL\",\"password\":\"$new_pass\"}"
COOKIE=$(awk '$6=="kp_session" {print $6"="$7}' "$jar"); rm -f "$jar"
if [ -z "$COOKIE" ]; then echo "не получили cookie входа — проверьте $KP_DIR/api.log"; exit 2; fi

docker cp layout_check.mjs "$CONTAINER":/tmp/layout_check.mjs > /dev/null || { echo "не скопировали скрипт в $CONTAINER"; exit 2; }
docker exec "$CONTAINER" node /tmp/layout_check.mjs "$BASE" "$COOKIE" "${WIDTH:-2168}"
exit $?
