#!/usr/bin/env bash
# Run from android/build.sh. Only include chapters with locally generated reference code.
set -euo pipefail
sdl=$(realpath "${SDL_ANDROID_DIR:-app/build/sdl/install}")
engine=$(realpath "${RAC_ENGINE_DIR:-../../rac-engine}")
out=$(realpath -m "${RAC_ANDROID_BUILD:-app/build/arm64}")
ndk="$ANDROID_HOME/ndk/27.3.13750724"
common=(-G Ninja -DCMAKE_TOOLCHAIN_FILE="$ndk/build/cmake/android.toolchain.cmake"
    -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-29 -DANDROID_STL=c++_static
    -DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON -DCMAKE_BUILD_TYPE=Release
    -DCMAKE_EXPORT_COMPILE_COMMANDS=ON -DRAC_ENGINE_DIR="$engine" -DSDL3_DIR="$sdl/lib/cmake/SDL3")
# RAC2 and DL import Vulkan 1.3 commands directly. Library checks API 33 before enabling them.
vk=(-DVulkan_INCLUDE_DIR="$out/_deps/vulkan_headers-src/include"
    -DVulkan_LIBRARY="$ndk/toolchains/llvm/prebuilt/linux-x86_64/sysroot/usr/lib/aarch64-linux-android/33/libvulkan.so")
jni=app/build/bundle/jniLibs/arm64-v8a
rm -f app/build/bundle/assets/port{2,3,4}.zip "$jni"/lib{rac2-extract,rac3-unpack,rac3-levelcore,dl-unpack,dl-levelcore}.so
read -r -a chapters <<< "${RAC_ANDROID_GAMES-2 3 4}"
for n in "${chapters[@]}"; do
    case "$n" in
        2) game=${RAC2_DIR:-../../rac2-native-game}; target=rac2-native; ref=build/gen/images.cpp; prefix=RAC2;;
        3) game=${RAC3_DIR:-../../rac3-native-game}; target=rac3-native; ref=assets/generated/src/generated_sources.cmake; prefix=RAC3;;
        4) game=${DL_DIR:-../../deadlocked-native-game}; target=deadlocked-native; ref=assets/generated/src/generated_sources.cmake; prefix=DL;;
        *) echo "Unexpected Android chapter $n" >&2; exit 1;;
    esac
    if [[ ! -s "$game/$ref" ]]; then
        echo "Skipping $target (missing $game/$ref). Run the chapter's setup first." >&2
        if [[ -v RAC_ANDROID_GAMES ]]; then exit 1; fi
        continue
    fi
    game=$(realpath "$game")
    build="${out}-$n"
    flags=("${common[@]}" "-D${prefix}_GLSLC=$(command -v glslc)" "-D${prefix}_MOVIES=OFF")
    if [[ "$n" != 3 ]]; then flags+=("${vk[@]}"); fi
    if [[ "$n" != 4 ]]; then flags+=("-D${prefix}_DEVTOOLS=OFF"); fi
    kit=()
    targets=("$target")
    if [[ "$n" == 2 ]]; then
        flags+=("-DRAC2_GEN_DIR=$game/build/gen")
        targets+=(rac2-extract)
    else
        tools=(dl-unpack dl-levelcore)
        if [[ "$n" == 3 ]]; then
            flags+=(-DRAC3_VULKAN=REQUIRED)
            tools=(rac3-unpack rac3-levelcore)
        fi
        cmake -S "$game" -B "$build-setup" "${flags[@]}" "-D${prefix}_NO_GENERATED=ON"
        cmake --build "$build-setup" --target "${tools[@]}" -j "${JOBS:-6}"
        kit+=(--setup "$build-setup")
        flags+=("-D${prefix}_NO_GENERATED=OFF")
    fi
    cmake -S "$game" -B "$build" "${flags[@]}"
    cmake --build "$build" --target "${targets[@]}" -j "${JOBS:-6}"
    python3 sdlkit.py "$n" "$game" "$engine" "$build" "$sdl" "${kit[@]}"
done
