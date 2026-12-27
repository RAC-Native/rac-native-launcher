#!/usr/bin/env bash
# Links the launcher for the PS5: link.sh <PS5_Vulkan> <output> <objects...>. PS5_Vulkan's recipe for a large C++ app
# (tools/radv-link.sh), with an empty archive in the Vulkan driver's place: the launcher draws with the CPU.
set -euo pipefail
root=$1 output=$2
shift 2
sdk=$root/.deps/native/ps5-payload-sdk
native=$root/tooling/native
work=$output.link
rm -rf "$work"
mkdir -p "$work/res/lib/linux"
clang=${PS5_CLANG:-$("${LLVM_CONFIG:-llvm-config}" --bindir)/clang}
for unit in app_crt app_cpp_runtime; do
    PS5_CLANG=$clang PS5_PAYLOAD_SDK=$sdk sh "$root/tooling/prospero-clang18" -std=c++20 -O2 -fno-exceptions -fno-rtti -c "$native/$unit.cpp" -o "$work/$unit.o"
done
# (the recipe takes __emutls_get_address from the host's x86-64 compiler-rt, which macOS and ARM lack: the SDK's own instead)
(cd "$work" && "$sdk/bin/prospero-ar" x "$sdk/target/lib/libc.a" emutls.o)
"$sdk/bin/prospero-ar" rcs "$work/res/lib/linux/libclang_rt.builtins-x86_64.a" "$work/emutls.o"
"$sdk/bin/prospero-ar" rcs "$work/nothing.a"
printf '#!/bin/sh\necho "%s"\n' "$work/res" >"$work/clang"
chmod +x "$work/clang"
# shellcheck source=/dev/null
source "$root/tools/radv-link.sh"
PS5_CLANG=$work/clang radv_link_recipe "$root" "$sdk" "$work/nothing.a"

# (functions that no module an app loads has, which libc++'s std::filesystem would name: not used here, refused below if they are)
"$sdk/bin/prospero-lld" "${radv_linker_script[@]}" --eh-frame-hdr --gc-sections "${radv_link_flags[@]}" --no-dynamic-linker \
    --version-script "$native/app-symbols.map" --exclude-libs=ALL -e _start -o "$work/pie.elf" \
    "$work/app_crt.o" "$work/app_cpp_runtime.o" "$@" "${radv_link_inputs[@]}" --as-needed "$sdk"/target/lib/*.so
names() { "$sdk/bin/prospero-nm" -D "$1" "$2" | awk '{ print $NF }' | LC_ALL=C sort -u; }
for m in libkernel libSceLibcInternal libSceVideoOut libSceSystemService libSceAudioOut libScePad libSceUserService; do
    names --defined-only "$sdk/target/lib/$m.so"
done | LC_ALL=C sort -u >"$work/given"
missing=$(names --undefined-only "$work/pie.elf" | LC_ALL=C comm -23 - "$work/given")
[ -z "$missing" ] || { echo "no module of an app gives:" $missing >&2; exit 1; }
"$root/build/runtime-shim/ps5-native-tool" link --in "$work/pie.elf" --out "$output" --stub-dir "$sdk/target/lib" \
    --module-sdk 0x02000009 --companion-sdk 0x08050001 --file-name eboot.elf
