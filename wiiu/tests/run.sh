#!/usr/bin/env bash
# The Wii U launcher on a computer: a made-up SD card, the launcher driven through its screens at both of the television's sizes, and what
# it wrote checked; the two screens' pictures; the sounds. No console, no devkitPro.
# tests/run.sh [a node_modules with @fontsource]; OUT=<folder>: the pictures (.ppm) kept there.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
ps5=$here/../ps5
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
out=${OUT:-$work/out}
card=$work/card
flags=(-std=c++20 -O2 -g -fsanitize=address,undefined -Wall -Wextra)
mkdir -p "$out" "$card/content/games" "$card/wiiu/environments/aroma"
"${CXX:-c++}" "${flags[@]}" -DLAUNCHER_RENAME_ASIDE -DLAUNCHER_SOUND_HOLD=16 "$ps5"/src/{app,canvas,planet,files,sound}.cpp "$here/src/no_intro.cpp" "$ps5/tests/host.cpp" -o "$work/host" &
"${CXX:-c++}" "${flags[@]}" "$here/tests/shrink.cpp" "$here/src/shrink.cpp" -o "$work/shrink" &
"${CXX:-c++}" "${flags[@]}" "$here/tests/watch.cpp" -o "$work/watch" &
wait -n && wait -n && wait -n
python3 "$ps5/tools/fonts.py" "${1:-$here/../node_modules}" "$card/content/fonts"
cp "$here"/../games/*.json "$card/content/games/"
export LAUNCHER_CONSOLE=wiiu LAUNCHER_SCALE=0.6666667
run() { "$work/host" "$card" "$out" "$@"; }
fail() { echo "FAIL: $1" >&2; exit 1; }
game=$card/rac1-native
echo aroma >"$card/wiiu/environments/aroma/root.rpx"
"$work/shrink"
"$work/watch"

# no game on the card: said, not started
run wait shot:empty right wait shot:other triangle square left cross shot:refused | grep -q start && fail "a game that is not there started"

mkdir -p "$game/assets/disc" "$game/memcard/BASCUS" "$game/config" "$game/data" "$card/wiiu/apps/rac1-native"
echo x >"$card/wiiu/apps/rac1-native/rac1-native.rpx"
run cross | grep -q start && fail "a game without its files started"
echo x >"$game/assets/disc/layout.txt"
echo A >"$game/memcard/BASCUS/save"
echo '{"planet": "novalis", "planet_name": "Novalis", "playtime_s": 5400, "percent": 12}' >"$game/data/progress.json"
run wait shot:library cross wait shot:start-failed >"$work/said"
grep -q 'start /wiiu/apps/rac1-native/rac1-native.rpx' "$work/said" || fail "the game not started"
[ ! -e "$card/rac-native/running.txt" ] || fail "a refused start remembered"
LAUNCHER_STARTS=1 run cross wait wait circle shot:starting >"$work/said"
[ "$(grep -c start "$work/said")" -eq 1 ] || fail "a game started twice"

# its settings: the game's own file, the lines the launcher does not know kept
printf 'mine kept\nsubtitles off\n' >"$game/config/advanced_options.txt"
run triangle down right shot:settings r1 shot:advanced r1 shot:tab >/dev/null
grep -qx 'mine kept' "$game/config/advanced_options.txt" || fail "a line of the options lost"
grep -qx 'subtitles on' "$game/config/advanced_options.txt" || fail "no setting written"
grep -q vibration "$game/config/advanced_options.txt" && fail "a setting the console does not have"
[ ! -e "$game/config/advanced_options.txt.old" ] && [ ! -e "$game/config/advanced_options.txt.new" ] || fail "a file left behind"
# (stopped between the two renames: the old file is still read)
mv "$game/config/advanced_options.txt" "$game/config/advanced_options.txt.old"
run triangle down down right >/dev/null
grep -qx 'mine kept' "$game/config/advanced_options.txt" || fail "the options put aside not found again"

# the memory card's backups
run square cross shot:card >/dev/null
echo B >"$game/memcard/BASCUS/save"
run square down cross shot:ask cross >/dev/null
[ "$(cat "$game/memcard/BASCUS/save")" = A ] || fail "the backup not restored"
[ "$(cat "$card"/rac-native/backups/rac1/*-restore/BASCUS/save)" = B ] || fail "the card in use not backed up"

# the picture drawn where it changed only, at both sizes, and the sounds: each with a card of its own, side by side
for n in turn720 turn1080 sounds; do cp -r "$card" "$work/$n"; done
cp "$here/../src/renderer/src/assets/music.mp3" "$out/music.mp3"
"$work/host" "$work/turn720" "$out" turn & a=$!
LAUNCHER_SCALE=1 "$work/host" "$work/turn1080" "$out" turn & b=$!
"$work/host" "$work/sounds" "$out" sounds & c=$!
LAUNCHER_SCALE=1 run wait shot:library-1080 >/dev/null
for i in 0 1 2 3 4; do rm -f "$card/rac-native/launcher.json"; LAUNCHER_LANGUAGE=$i run wait shot:library$i options down down down shot:launcher$i cross circle circle cross | grep -q quit || fail "quit"; done
wait $a || fail "the parts redrawn"
wait $b || fail "the parts redrawn at 1080p"
wait $c || fail "the sounds"

# nothing else on the card touched
[ "$(cat "$card/wiiu/environments/aroma/root.rpx")" = aroma ] && [ -z "$(ls "$card" | grep -vx -e content -e wiiu -e rac-native -e rac1-native)" ] || fail "the card's other files"
[ "$(ls "$card/wiiu/apps")" = rac1-native ] && [ ! -e "$card/rac2-native" ] && [ ! -e "$card/data" ] && [ ! -e "$card/isos" ] || fail "folders of another console"
echo PASS
