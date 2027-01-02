#!/bin/bash
# Writes the drawings and renders each to a PNG beside it. usage: render.sh [<html> <png> <width,height> [1 light | 0 dark]]
cd "$(dirname "$0")" || exit 1
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
shot() { P=$(mktemp -d); "$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files --user-data-dir="$P" --blink-settings=preferredColorScheme="${4:-1}" --window-size="$3" --screenshot="$PWD/$2" "file://$PWD/$1" >/dev/null 2>&1; rm -rf "$P"; }
if [ $# -gt 0 ]; then shot "$@"; exit; fi
python3 -I gen.py
n=0; while read -r f h w; do shot "$f.html" "$f.png" "${w:-1440},$h" & n=$((n+1)); [ $((n%4)) = 0 ] && wait; done < heights.txt; wait
shot d1-home.html d1-home-dark.png 1440,1290 0 & shot d3-sequence.html d3-sequence-dark.png 1440,1900 0 & wait
