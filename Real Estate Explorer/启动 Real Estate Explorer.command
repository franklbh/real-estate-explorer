#!/bin/zsh
set -e
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
url=http://127.0.0.1:4173/
open_explorer_window() {
  /usr/bin/open -a "Google Chrome" "$url" || /usr/bin/open "$url"
}
explorer_is_ready() {
  /usr/bin/curl --silent --fail --noproxy '*' --max-time 1 "$url" | /usr/bin/grep -q '<title>Real Estate Explorer</title>'
}
if explorer_is_ready; then
  open_explorer_window
  exit 0
fi
if ! command -v node >/dev/null; then
  echo '请安装 Node.js 22.12 或更高版本。'
  exit 1
fi
if [[ ! -f dist/index.html ]]; then
  [[ -d node_modules ]] || npm ci
  npm run build
fi
echo "本地运行中。请保留此窗口，按 Control + C 可停止。"
(
  for wait_try in {1..40}; do
    if explorer_is_ready; then
      open_explorer_window
      exit 0
    fi
    sleep 0.25
  done
) &
exec node scripts/serve.mjs
