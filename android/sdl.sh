#!/usr/bin/env bash
set -euo pipefail
out="$PWD/app/build"
jni="$out/bundle/jniLibs/arm64-v8a"
mkdir -p "$out/sdl" "$jni" "$out/bundle/assets"
ndk="$ANDROID_HOME/ndk/27.3.13750724"
sdl="${SDL_ANDROID_DIR:-$out/sdl/install}"
if [[ ! -f "$sdl/lib/libSDL3.so" ]]; then
    archive="$out/sdl/SDL3.tar.gz"
    curl -fsSL --retry 3 https://codeload.github.com/libsdl-org/SDL/tar.gz/refs/tags/release-3.4.2 -o "$archive"
    echo "515ee4ad6e910e0ad8d8bbccb24ac52dd16c419e23eea3fb83541d20130c7aaa  $archive" | sha256sum -c -
    tar xf "$archive" -C "$out/sdl"
    cmake -S "$out/sdl/SDL-release-3.4.2" -B "$out/sdl/build" -G Ninja \
        -DCMAKE_TOOLCHAIN_FILE="$ndk/build/cmake/android.toolchain.cmake" -DANDROID_ABI=arm64-v8a \
        -DANDROID_PLATFORM=android-29 -DANDROID_STL=c++_static -DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON \
        -DCMAKE_BUILD_TYPE=Release -DSDL_SHARED=ON -DSDL_STATIC=OFF -DSDL_TEST_LIBRARY=OFF -DCMAKE_INSTALL_PREFIX="$sdl"
    cmake --build "$out/sdl/build" --target install -j "${JOBS:-6}"
fi
cp "$sdl/share/java/SDL3/SDL3-3.4.2.jar" "$out/sdl/SDL3.jar"
cp "$sdl/share/licenses/SDL3/LICENSE.txt" "$out/bundle/assets/SDL3-LICENSE.txt"
cp "$sdl/lib/libSDL3.so" "$jni/"
"$ndk/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android29-clang" \
    -shared -fPIC sdlboot.c -o "$jni/libsdlboot.so" -I"$sdl/include" -L"$sdl/lib" \
    -lSDL3 -ldl -Wl,--no-undefined,-z,max-page-size=16384
