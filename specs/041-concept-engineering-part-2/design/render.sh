#!/bin/sh
# Renders the designs and their states to PNG, light mode, 1440 px wide. `render.sh <page> <png> <width,height> [0 for dark]` renders one.
cd "$(dirname "$0")" || exit 1
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
shot() { P=$(mktemp -d); "$CHROME" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$P" --blink-settings=preferredColorScheme="${4:-1}" --window-size="$3" --screenshot="$PWD/$2" "file://$PWD/$1" >/dev/null 2>&1; rm -rf "$P"; }
if [ $# -gt 0 ]; then shot "$@"; exit; fi
node scenes.mjs
shot 1-set.html 1-set.png 1440,1340 &
shot 1-set.html#empty 1-set-empty.png 1440,860 &
shot 1-set.html#failed 1-set-failed.png 1440,860 &
shot 2-session.html 2-session.png 1440,1560 &
wait
shot 2-session.html#waiting 2-session-waiting.png 1440,960 &
shot 2-session.html#failed 2-session-failed.png 1440,1020 &
shot 2-session.html#conflict 2-session-conflict.png 1440,1780 &
shot 3-page.html 3-page.png 1440,1920 &
wait
shot 4-picture.html 4-picture.png 1440,1080 &
shot 4-picture.html#fault 4-picture-fault.png 1440,1080 &
shot 4-picture-kinds.html 4-picture-kinds.png 1440,1660 &
shot 5-approve.html 5-approve.png 1440,860 &
wait
shot 5-approve.html#stopped 5-approve-stopped.png 1440,860 &
shot 5-approve.html#changed 5-approve-changed.png 1440,900 &
shot 6-versions.html 6-versions.png 1440,900 &
shot 7-prd.html 7-prd.png 1440,860 &
wait
shot 8-differences.html 8-differences.png 1440,900 &
shot 8-differences.html#empty 8-differences-empty.png 1440,860 &
wait
# stage 3
shot 9-team.html 9-team.png 1440,1300 &
shot 9-team.html#own 9-team-own.png 1440,860 &
shot 9-team.html#nothing 9-team-nothing.png 1440,860 &
shot 9-team.html#unreachable 9-team-unreachable.png 1440,1460 &
wait
shot 10-proposal.html 10-proposal.png 1440,1080 &
shot 10-proposal.html#signed 10-proposal-signed.png 1440,860 &
shot 10-proposal.html#owner 10-proposal-owner.png 1440,860 &
shot 10-proposal.html#changed 10-proposal-changed.png 1440,1180 &
wait
shot 10-proposal.html#stopped 10-proposal-stopped.png 1440,860 &
shot 11-share.html 11-share.png 1440,860 &
shot 11-share.html#chosen 11-share-chosen.png 1440,980 &
shot 11-share.html#stopped 11-share-stopped.png 1440,980 &
wait
shot 11-share.html#sent 11-share-sent.png 1440,860 &
shot 12-opinion.html 12-opinion.png 1440,1140 &
shot 12-opinion.html#before 12-opinion-before.png 1440,900 &
shot 12-opinion.html#waiting 12-opinion-waiting.png 1440,860 &
wait
shot 12-opinion.html#failed 12-opinion-failed.png 1440,860 &
shot 12-opinion.html#none 12-opinion-none.png 1440,860 &
shot 12-opinion.html#taken 12-opinion-taken.png 1440,1140 &
shot 13-approve-team.html 13-approve-team.png 1440,860 &
wait
shot 13-approve-team.html#mine 13-approve-team-mine.png 1440,860 &
shot 13-approve-team.html#moved 13-approve-team-moved.png 1440,860 &
shot 13-approve-team.html#sent 13-approve-team-sent.png 1440,860 &
wait
