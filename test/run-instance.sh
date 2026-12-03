#!/bin/bash
# Поднять тестовый экземпляр kp-api на своей базе и порту, чтобы гонять приёмку, не трогая рабочий стек.
#   ./run-instance.sh                # база и доступы в /tmp/kp-accept, порт 18082
#   PORT=19000 KP_DIR=/tmp/other ./run-instance.sh
set -u
cd "$(dirname "$0")/.."
PORT=${PORT:-18082}
KP_DIR=${KP_DIR:-/tmp/kp-accept}

if [ ! -d dist ]; then echo "нет dist — собрать: npx nest build"; exit 2; fi

# старый экземпляр должен реально освободить порт: иначе новый не сможет встать,
# а health ответит со старого процесса на старой базе — и приёмка «не угадает» пароль
sudo fuser -k "$PORT/tcp" 2>/dev/null
for _ in $(seq 1 30); do
    sudo fuser "$PORT/tcp" >/dev/null 2>&1 || break
    sleep 0.5
done
if sudo fuser "$PORT/tcp" >/dev/null 2>&1; then echo "порт $PORT всё ещё занят"; exit 2; fi

rm -rf "$KP_DIR"
mkdir -p "$KP_DIR"
# KP_AMOCRM_DISABLE=1: даже если рядом лежит .env с ключом, тесты не должны ничего слать в CRM
setsid env KP_DB_PATH="$KP_DIR/kp.sqlite" PORT="$PORT" KP_AMOCRM_DISABLE=1 node dist/main.js > "$KP_DIR/api.log" 2>&1 &
disown

ready=no
for _ in $(seq 1 40); do
    curl -s -m 2 "http://127.0.0.1:$PORT/api/health" > /dev/null 2>&1 && { ready=yes; break; }
    sleep 0.5
done
[ "$ready" = yes ] || { echo "api не поднялся, последние строки лога:"; tail -5 "$KP_DIR/api.log"; exit 2; }

# проверяем, что отвечает именно этот запуск: файл доступов создаётся только при сиде новой базы
[ -f "$KP_DIR/INITIAL_ACCESS.txt" ] || { echo "нет $KP_DIR/INITIAL_ACCESS.txt — база не просиделась:"; tail -5 "$KP_DIR/api.log"; exit 2; }

curl -s -m 5 "http://127.0.0.1:$PORT/api/health"; echo
echo "тестовый экземпляр: http://127.0.0.1:$PORT  база: $KP_DIR/kp.sqlite"
echo "первичные доступы:  $KP_DIR/INITIAL_ACCESS.txt"
echo "приёмка:            ./acceptance.sh"
