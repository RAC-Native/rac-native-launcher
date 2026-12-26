#!/usr/bin/env bash
# Package the port and tools. Disc-dependent objects are excluded by kit.py.
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?Set ANDROID_HOME to the SDK root}"
game=$(realpath "${RAC1_DIR:-../../rac1-native-game}")
engine=$(realpath "${RAC_ENGINE_DIR:-../../rac-engine}")
build=$(realpath -m "${RAC_ANDROID_BUILD:-app/build/arm64}")
ndk="$ANDROID_HOME/ndk/27.3.13750724"
cmake -S "$game" -B "$build" -G Ninja \
  -DCMAKE_TOOLCHAIN_FILE="$ndk/build/cmake/android.toolchain.cmake" \
  -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-29 -DANDROID_STL=c++_static \
  -DCMAKE_EXPORT_COMPILE_COMMANDS=ON -DCMAKE_BUILD_TYPE=Release \
  -DRAC_ENGINE_DIR="$engine" -DRAC1_NET_LOBBY=ON -DRAC1_MOVIES=OFF \
  -DRAC1_VULKAN=REQUIRED -DRAC1_GLSLC="$(command -v glslc)" -DRAC1_NO_GENERATED=OFF
cmake --build "$build" --target rac1-native -j "${JOBS:-6}"
python3 tools.py "${RAC_TOOL_CACHE:-$HOME/.cache/rac-android}"
bash sdl.sh
bash build-sdl.sh
"$ndk/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android29-clang" \
  -shared -fPIC boot.c -o app/build/bundle/jniLibs/arm64-v8a/libracboot.so \
  -landroid -llog -ldl -Wl,-z,max-page-size=16384
python3 kit.py "$game" "$engine" "$build"
python3 bundle.py "$game" "$engine"
../node_modules/.bin/vite build --config web/vite.config.mjs
gradle :app:assembleDebug
