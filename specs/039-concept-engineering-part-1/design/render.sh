#!/bin/sh
# Renders every screen to a PNG beside it, light mode, 1440 px wide.
cd "$(dirname "$0")" || exit 1
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
shot() { P=$(mktemp -d); "$CHROME" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$P" --blink-settings=preferredColorScheme="${4:-1}" --window-size="$3" --screenshot="$PWD/$2" "file://$PWD/$1" >/dev/null 2>&1; rm -rf "$P"; }
if [ $# -gt 0 ]; then shot "$@"; exit; fi
shot 1-concepts.html 1-concepts.png 1440,860 &
shot 2-session.html 2-session.png 1440,1180 &
shot 3-approve.html 3-approve.png 1440,1060 &
shot 4-prd.html 4-prd.png 1440,1040 &
wait
shot 5-roadmap-gate.html 5-roadmap-gate.png 1440,1120 &
shot 5-roadmap-gate.html#before 5-roadmap-gate-before.png 1440,860 &
shot 6-setup.html 6-setup.png 1440,860 &
shot 7-terminal.html 7-terminal.png 1440,1000 &
wait
