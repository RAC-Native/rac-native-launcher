# The launcher for the Wii U: wiiu/build.sh runs this with devkitPro's own cmake (portlibs/wiiu/bin/powerpc-eabi-cmake), and gives it
# CONTENT (the fonts, the manifests and the music, put in the .wuhb), ART (tools/art.py's pictures) and VERSION.
cmake_minimum_required(VERSION 3.13)
project(rac_native_wiiu CXX)
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(PS5 ${CMAKE_CURRENT_SOURCE_DIR}/../ps5/src)

add_executable(rac-native src/wiiu_main.cpp src/card_log.cpp src/ending.cpp src/shrink.cpp src/no_intro.cpp ${PS5}/app.cpp ${PS5}/canvas.cpp ${PS5}/files.cpp ${PS5}/planet.cpp ${PS5}/sound.cpp)
# (the SD card does not rename over a file; sixteen samples of a sound's voice between two looks at its volume and pitch)
target_compile_definitions(rac-native PRIVATE LAUNCHER_VERSION="${VERSION}" LAUNCHER_RENAME_ASIDE LAUNCHER_SOUND_HOLD=16)
target_compile_options(rac-native PRIVATE -O2 -Wall -Wextra -ffunction-sections -fdata-sections)
# (Aroma's RPX loader, which starts the games: librpxloader; the restart of a console that hangs: libmocha)
target_include_directories(rac-native PRIVATE ${DEVKITPRO}/wums/include ${DEVKITPRO}/wut/usr/include)
target_link_directories(rac-native PRIVATE ${DEVKITPRO}/wums/lib ${DEVKITPRO}/wut/usr/lib)
target_link_libraries(rac-native PRIVATE rpxloader mocha)
wut_create_rpx(rac-native)
wut_create_wuhb(rac-native CONTENT ${CONTENT} NAME "RAC Native Launcher" SHORTNAME "RAC Native" AUTHOR "RAC Native"
                ICON ${ART}/icon.png TVSPLASH ${ART}/tv.png DRCSPLASH ${ART}/gamepad.png)
