#!/usr/bin/env bash
# The launcher for the Wii U: wiiu/build.sh. wiiu/README.md. Out: dist/wiiu/rac-native.wuhb, the only file the SD card needs
# (wiiu/apps/rac-native/rac-native.wuhb).
# Needs devkitPro with wiiu-dev and wut-tools (DEVKITPRO, /opt/devkitpro unless given), Aroma's librpxloader in $DEVKITPRO/wums and libmocha in
# $DEVKITPRO/wut/usr, python3 with Pillow, a C++ compiler for the pictures, and the npm packages (npm ci), or FONTS=<a node_modules> with @fontsource.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(dirname "$here")
export DEVKITPRO=${DEVKITPRO:-/opt/devkitpro}
export DEVKITPPC=${DEVKITPPC:-$DEVKITPRO/devkitPPC}
out=${OUT:-$root/dist/wiiu}
build=${BUILD:-$root/dist/wiiu-build}
[ -f "$DEVKITPRO/wums/lib/librpxloader.a" ] || { echo "no librpxloader in $DEVKITPRO/wums: https://github.com/wiiu-env/librpxloader" >&2; exit 1; }
[ -f "$DEVKITPRO/wut/usr/lib/libmocha.a" ] || { echo "no libmocha in $DEVKITPRO/wut/usr: https://github.com/wiiu-env/libmocha" >&2; exit 1; }
version=$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["version"])' "$root/package.json")
# (which build this is, on the launcher's own page and in its logs: the commit, "+" with changes not in it)
if commit=$(git -C "$root" rev-parse --short=7 HEAD 2>/dev/null); then
    git -C "$root" diff --quiet HEAD -- wiiu ps5 games src/renderer/src/assets 2>/dev/null || commit+=+
    version+=" ($commit)"
fi
content=$build/content
rm -rf "$content"
mkdir -p "$content/games" "$out"
python3 "$root/ps5/tools/fonts.py" "${FONTS:-$root/node_modules}" "$content/fonts"
cp "$root"/games/*.json "$content/games/"
cp "$root/src/renderer/src/assets/music.mp3" "$content/"
art=${ART:-$build/art}  # (the pictures, drawn once)
[ -f "$art/gamepad.png" ] || python3 "$here/tools/art.py" "$content/fonts/display.ttf" "$art"
"$DEVKITPRO/portlibs/wiiu/bin/powerpc-eabi-cmake" -S "$here" -B "$build/cmake" -DCMAKE_BUILD_TYPE=Release -DCONTENT="$content" -DART="$art" -DVERSION="$version" >/dev/null
cmake --build "$build/cmake" -j "${JOBS:-2}"
cp "$build/cmake/rac-native.wuhb" "$out/"
# the same as a plain program with its files beside it, for a console where the .wuhb is the suspect: wiiu/apps/rac-native-rpx/ on the card
rm -rf "$out/rac-native-rpx"
mkdir -p "$out/rac-native-rpx"
cp "$build/cmake/rac-native.rpx" "$out/rac-native-rpx/"
cp -r "$content" "$out/rac-native-rpx/content"
ls -l "$out/rac-native.wuhb"
