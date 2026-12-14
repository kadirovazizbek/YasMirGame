#!/usr/bin/env bash
# Скриншот игры через headless Chrome.
# Использование: tools/screenshot.sh <имя> "<параметры URL>"
# Примеры:
#   tools/screenshot.sh title ""
#   tools/screenshot.sh level3 "level=3&x=40"
#   tools/screenshot.sh yas-attack "hero=yas&level=1&x=18&atk=0.5"
#   tools/screenshot.sh select "state=select&sel=1"
# Параметры: level=1..5, x=<клетка>, hero=mir|yas, state=map|select|intro|win|finale,
#            page=0..2 (для intro), sel=0|1 (для select), atk=0..1 (фаза удара).
# Картинки сохраняются в tools/shots/.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
CHROME="${CHROME:-$(command -v google-chrome || command -v chromium || command -v chromium-browser)}"
mkdir -p "$DIR/shots"
"$CHROME" --headless=new --disable-gpu --no-sandbox --hide-scrollbars \
  --window-size=960,540 --virtual-time-budget=3000 \
  --screenshot="$DIR/shots/$1.png" "file://$DIR/../index.html?${2:-}" >/dev/null 2>&1
echo "$DIR/shots/$1.png"
