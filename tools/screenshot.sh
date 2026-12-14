#!/usr/bin/env bash
# Скриншот игры через headless Chrome.
# Использование: tools/screenshot.sh <имя> "<параметры URL>"
# Примеры:
#   tools/screenshot.sh title ""
#   tools/screenshot.sh level3 "level=3&x=40"
#   tools/screenshot.sh yas-attack "hero=yas&level=1&x=18&atk=0.5"
#   tools/screenshot.sh select "state=select&sel=1"
# Параметры: level=1..10, x=<клетка>, hero=mir|yas, state=map|select|intro|win|finale,
#            page=0..5 (для intro; 3..5 — вторая часть), big=1 (большой финал), sel=0|1 (для select), atk=0..1 (фаза удара).
# Картинки сохраняются в tools/shots/.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
CHROME="${CHROME:-$(command -v google-chrome || command -v chromium || command -v chromium-browser || true)}"
mkdir -p "$DIR/shots"
URL="file://$(cd "$DIR/.." && pwd)/index.html?${2:-}"
if [ -n "$CHROME" ]; then
  "$CHROME" --headless=new --disable-gpu --no-sandbox --hide-scrollbars \
    --window-size=960,540 --virtual-time-budget=3000 \
    --screenshot="$DIR/shots/$1.png" "$URL" >/dev/null 2>&1
else
  # запасной вариант — Firefox
  PROF="$(mktemp -d)"; trap 'rm -rf "$PROF"' EXIT
  firefox --headless --no-remote --profile "$PROF" --window-size=960,540 --screenshot "$DIR/shots/$1.png" "$URL" >/dev/null 2>&1
fi
echo "$DIR/shots/$1.png"
