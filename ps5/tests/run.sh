#!/usr/bin/env bash
# The PS5 launcher on a computer: a made-up app folder, the launcher driven through its screens, and what it wrote checked.
# tests/run.sh [a node_modules with @fontsource]; OUT=<folder>: the pictures (.ppm) kept there.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
out=${OUT:-$work/out}
app=$work/app
mkdir -p "$out" "$app/launcher/games" "$app/games/rac2" "$app/assets/mrp" "$app/data/memcard/BASCUS"
python3 "$here/tools/shared.py" "$here/.." "$work/include/shared.h" --strict
"${CXX:-c++}" "-I$work/include" -std=c++20 -O1 -g -fsanitize=address,undefined -Wall -Wextra "$here"/src/{app,canvas,intro,planet,files,sound}.cpp "$here/tests/host.cpp" -pthread -o "$work/host"
python3 "$here/tools/fonts.py" "${1:-$here/../node_modules}" "$app/launcher/fonts"
cp "$here"/../games/*.json "$app/launcher/games/"
python3 - "$app/rac2.iso" <<'P'
import struct, sys
s = bytearray(2048 * 24)
s[16 * 2048:16 * 2048 + 6] = b"\x01CD001"
struct.pack_into("<I", s, 16 * 2048 + 80, 24)
struct.pack_into("<I", s, 16 * 2048 + 158, 20)
struct.pack_into("<I", s, 16 * 2048 + 166, 2048)
cnf, name = b"BOOT2 = cdrom0:\\SCUS_972.68;1\r\nVER = 1.01\r\nVMODE = NTSC\r\n", b"SYSTEM.CNF;1"
r = bytearray(46)
r[0], r[32] = 46, len(name)
struct.pack_into("<I", r, 2, 21)
struct.pack_into("<I", r, 10, len(cnf))
r[33:33 + len(name)] = name
s[20 * 2048:20 * 2048 + 46] = r
s[21 * 2048:21 * 2048 + len(cnf)] = cnf
open(sys.argv[1], "wb").write(s)
P
echo x >"$app/games/rac2/rac2.bin"
echo A >"$app/data/memcard/BASCUS/save"
run() { "$work/host" "$app" "$out" "$@"; }
fail() { echo "FAIL: $1" >&2; exit 1; }
card=$app/data/rac2/memcard/BASCUS/save

head -c 6220800 /dev/urandom >"$app/launcher/intro.rgb"  # (any picture)
run wait shot:intro wait wait wait shot:library cross wait shot:refused >"$work/said"
grep -q 'start /games/rac2/rac2.bin --launcher' "$work/said" || fail "the game not started"
[ -f "$app/isos/rac2.iso" ] && [ -d "$app/games/rac2/assets/mrp" ] && [ "$(cat "$card")" = A ] || fail "the first test app's files not moved"
grep -qx "RAC2_ISO=$app/isos/rac2.iso" "$app/data/rac2/launch.txt" || fail "launch.txt"
[ ! -e "$app/data/launcher/running.txt" ] || fail "a refused start remembered"

rm "$app/launcher/intro.rgb"
run square cross shot:card >/dev/null
echo B >"$card"
run square down cross shot:ask cross shot:restored >/dev/null
[ "$(cat "$card")" = A ] || fail "the backup not restored"
[ "$(cat "$app"/data/backups/rac2/*-restore/BASCUS/save)" = B ] || fail "the card in use not backed up"
run square down square cross >/dev/null
[ "$(ls "$app/data/backups/rac2" | wc -l)" -eq 1 ] || fail "a backup not deleted"

mkdir -p "$app/data/rac2/rac2-native"
printf 'mine = kept\nother=1\n' >"$app/data/rac2/rac2-native/settings.ini"
run triangle down left shot:settings >/dev/null
grep -qx 'mine = kept' "$app/data/rac2/rac2-native/settings.ini" || fail "a line of settings.ini lost"
[ "$(wc -l <"$app/data/rac2/rac2-native/settings.ini")" -gt 2 ] || fail "no setting written"
cp "$app/data/rac2/rac2-native/settings.ini" "$work/one"
run triangle down right left >/dev/null
cmp -s "$work/one" "$app/data/rac2/rac2-native/settings.ini" || fail "a setting written twice"

printf 'one\n\nSTOPPED in the game by signal 11\n' >"$app/data/rac2/game.txt"
echo rac2 >"$app/data/launcher/running.txt"
run shot:stopped cross shot:log >/dev/null
[ ! -e "$app/data/launcher/running.txt" ] || fail "the stop told twice"
for i in 0 1 2 3 4; do LAUNCHER_LANGUAGE=$i run options shot:launcher$i circle circle cross | grep -q quit || fail "quit"; done
run options down right right shot:volume >/dev/null
grep -q '"sfxVolume": 100.*"intro": 1' "$app/data/launcher/launcher.json" || fail "the volume not kept"
cp "$here/../src/renderer/src/assets/music.mp3" "$out/music.mp3"
run sounds || fail "the sounds"
echo PASS
