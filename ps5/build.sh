#!/usr/bin/env bash
# The launcher as a PS5 app: ps5/build.sh, then the games' programs in it (rac2-native's tools/ps5/title.sh with APP=<the app>).
# ps5/README.md. The app: dist/ps5/PPSA99402, a folder for the console's /data/homebrew.
# PS5_VULKAN: the PS5_Vulkan checkout with its dependencies set up, rac2-native's (beside this repository) unless given.
# ART: the folder of tools/art.py's pictures, made when they are missing (Pillow and etcpak: pip install pillow etcpak).
# Needs clang, lld and llvm-config of LLVM 18, python3, and the npm packages (npm ci), or FONTS=<a node_modules> with @fontsource.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(dirname "$here")
vulkan=${PS5_VULKAN:-$root/../rac2-native/.toolchain/ps5/title/PS5_Vulkan}
out=${OUT:-$root/dist/ps5}
build=${BUILD:-$root/dist/ps5-build}
[ -d "$vulkan/.deps/native/ps5-payload-sdk" ] || { echo "no PS5_Vulkan set up in $vulkan: run rac2-native's tools/ps5/title.sh once, or set PS5_VULKAN" >&2; exit 1; }
vulkan=$(cd "$vulkan" && pwd)
export LLVM_CONFIG=${LLVM_CONFIG:-$(command -v llvm-config-18 || command -v llvm-config)}
export PS5_PAYLOAD_SDK=$vulkan/.deps/native/ps5-payload-sdk
export PS5_CLANG=${PS5_CLANG:-$("$LLVM_CONFIG" --bindir)/clang}
version=$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["version"])' "$root/package.json")
mkdir -p "$build"
python3 "$here/tools/shared.py" "$root" "$build/include/shared.h"
objects=()
for f in app canvas intro planet files sound ps5_main; do
    sh "$vulkan/tooling/prospero-clang18" -std=c++20 -O3 -march=znver2 -ffunction-sections -Wall -Wextra "-I$build/include" "-DLAUNCHER_VERSION=\"$version\"" \
        -c "$here/src/$f.cpp" -o "$build/$f.o"
    objects+=("$build/$f.o")
done
"$here/link.sh" "$vulkan" "$build/launcher.elf" "${objects[@]}"
art=${ART:-$build/art}  # (the pictures, drawn once: about a minute)
if [ ! -f "$art/pic1.dds" ]; then
    python3 "$here/tools/fonts.py" "${FONTS:-$root/node_modules}" "$build/fonts"
    python3 "$here/tools/art.py" "$build/fonts/display.ttf" "$art"
fi
python3 "$here/tools/package.py" "$vulkan" "$build/launcher.elf" "$out" "$root" "${FONTS:-$root/node_modules}" "$art"
