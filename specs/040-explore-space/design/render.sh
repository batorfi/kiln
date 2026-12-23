#!/bin/sh
# Renders every screen to a PNG beside it, light mode, 1440 px wide.
cd "$(dirname "$0")" || exit 1
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
shot() { P=$(mktemp -d); "$CHROME" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$P" --blink-settings=preferredColorScheme="${4:-1}" --window-size="$3" --screenshot="$PWD/$2" "file://$PWD/$1" >/dev/null 2>&1; rm -rf "$P"; }
if [ $# -gt 0 ]; then shot "$@"; exit; fi
shot 1-spaces.html#look 1-spaces.png 1440,960 &
shot 2-start.html 2-start.png 1440,1180 &
shot 3-map.html 3-map.png 1440,980 &
wait
shot 4-hot-spots.html 4-hot-spots.png 1440,1240 &
shot 5-ask.html 5-ask.png 1440,1000 &
shot 6-trace.html 6-trace.png 1440,1180 &
wait
shot 7-tests.html 7-tests.png 1440,960 &
shot 8-factory.html 8-factory.png 1440,960 &
shot 9-terminal.html 9-terminal.png 1440,1240 &
wait
