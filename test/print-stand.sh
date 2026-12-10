#!/usr/bin/env bash
# Стенд печати КП: тестовый экземпляр на /tmp + Chromium в browser-playwright → print-media, метрики, PDF.
#   ./print-stand.sh            прогон и численная проверка вёрстки
# Артефакты остаются в контейнере browser-playwright:/tmp/kp-print.{pdf,png}.
set -euo pipefail
cd "$(dirname "$0")"

./run-instance.sh >/dev/null
dir=${KP_DIR:-/tmp/kp-accept}
base="http://176.53.245.238:18082"
line=$(grep '^admin@' "$dir/INITIAL_ACCESS.txt" | head -1)
email=${line%% *}
pass=$(printf '%s' "$line" | awk -F'— ' '{print $2}')

docker ps --format '{{.Names}}' | grep -qx browser-playwright || { echo "нет контейнера browser-playwright"; exit 1; }
docker cp print-stand.mjs browser-playwright:/tmp/e2e/print-stand.mjs >/dev/null
docker exec -e KP_BASE_URL="$base" -e KP_ADMIN_EMAIL="$email" -e KP_ADMIN_PASS="$pass" -e PW_CHROMIUM=/usr/bin/chromium \
    browser-playwright sh -c 'cd /tmp/e2e && node print-stand.mjs'