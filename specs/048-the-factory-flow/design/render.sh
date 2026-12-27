#!/bin/bash
# Renders every screen to a PNG beside it: light at 1440 px, and some in dark. usage: render.sh [<html> <png> <width,height> [1 light | 0 dark]]
cd "$(dirname "$0")" || exit 1
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
shot() { P=$(mktemp -d); "$CHROME" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$P" --blink-settings=preferredColorScheme="${4:-1}" --window-size="$3" --screenshot="$PWD/$2" "file://$PWD/$1" >/dev/null 2>&1; rm -rf "$P"; }
if [ $# -gt 0 ]; then shot "$@"; exit; fi
n=0; while read -r f h w; do shot "$f.html" "$f.png" "${w:-1440},$h" & n=$((n+1)); [ $((n%4)) = 0 ] && wait; done < heights.txt; wait
shot g05-specification.html g05-specification-dark.png 1440,2760 0 & shot 1-now.html 1-now-dark.png 1440,900 0 & wait
