# RAC Native Launcher for Android · developer preview

The preview runs in its own package, `it.racnative.launcher.preview`. It keeps its own saves. Uninstalling the preview removes the private copies, including those saves. The older RAC1 APK can stay installed.

## Preview 15

**Library** shows the last planet and play time reported by each game. Choose a visited planet to preview its artwork. The percentage is the game's progress indicator. Changing the preview never changes a save.

**Settings** controls the launcher language (system, Italian, English), text scale, immersive mode, confirm and back buttons, effects and ambience volume, and how many backup copies to keep per game. L1 and R1 change chapter, X opens Setup and Y opens Game options for an installed game. In a setting row the horizontal directions step through values. A tap advances one step.

**Game options** reads the game's private settings files. The Android UI and the native validator use the same definitions from the desktop catalog. Changes apply on the next launch. Unknown keys and comments stay in the file. Setting Render Resolution clears RAC1's separate quick override. Android uses Vulkan and a native surface. Desktop window, renderer and launcher-only options are excluded.

**Memory card** lists local backups. Create a manual backup or export a verified ZIP using the system file picker. An install or update automatically backs up any existing saves after validating the disc. Restore checks the backup, backs up current saves and swaps directories. If interrupted during the swap, the launcher recovers before the next game start. Choose 3, 5, 10 or 20 copies in Settings. Retention applies when a new backup is created. Export important copies before uninstalling. A ZIP contains only the memory card. It excludes game data, credentials, the disc and settings.

**Recovery** checks the shared library header before switching builds or launching. The game log is available from Setup. On Android 11 or later a recent crash or app-not-responding report can show recovery actions on return. A loader failure has its own diagnostic. No automatic change to the renderer or user settings is involved.

## On the device

1. Install the debug APK on an ARM64 Android 10+ device with Vulkan 1.3. Allow at least 12 GiB free in addition to the source ISO. Keep the launcher open during setup.
2. Select RAC1 and choose a supported personal disc image with the Android document picker. The launcher makes a private copy. No all-files permission, root, PC connection or separate Termux app is needed for setup.
3. The installer checks the disc, extracts its files, runs the game's generators, compiles the disc-dependent translation units with Clang, links against the packaged native port and engine and checks the files against the entire ISO. It runs the game's own data conversion steps before switching slots. A failure leaves the selected installation unchanged.
4. Start the game with Play. D-pad or left stick navigates the library. Down selects the actions, left/right cycles them, A confirms, B returns. The touchscreen toggle enables or hides both sticks and the virtual buttons. In RAC1 the Touchscreen page enables the overlay again. Use Edit touch controls to move individual controls, adjust scale and opacity or reset the layout. The launcher keeps each chapter’s layout separately.
5. Open **Setup** to choose a new disc or rebuild from the saved copy. Review the space estimate and the previous version before proceeding. After disc verification a new build replaces the inactive slot. The active game and saves remain in place. The log shows the last 8 KiB of installer output on this device. **3D scale** in RAC1 can override the 3D resolution at launch (75% or 50%). Choose **In-game** to follow the saved setting. The override does not edit the game's settings.

### Launcher updates

**Updates** is separate from the per-game setup. Direct APK builds default to manual checks. Tap the mode button to cycle through manual, daily check at startup, and automatic download on unmetered connections. Checks use the latest 30 GitHub releases. Only debug builds consider pre-releases. The download stays in private cache until Android confirms installation. After granting Android permission to install from this source, return and tap **Install APK** again. Updating the launcher never triggers an unattended game build.

For direct distribution, use a stable signing key and upload an asset named `rac-native-android-arm64-<versionCode>.apk` with the matching Android version code. The launcher requires a SHA-256 digest from GitHub, a matching package ID and signer, and a higher version code. An APK signed by another developer’s debug key will fail verification. Never uninstall to bypass a signature error. Uninstalling erases the app’s private saves.

Use `gradle -Pdistribution=play :app:assembleDebug` to test the store-specific source set. It delegates updates to Google Play and excludes the direct updater and installation permission. This preview still uses the development package ID. A production package, signing, SDK requirements, licensing and review of locally generated native code are still pending. No store submission has been made.

### Updates and controls in preview 9

During installation, **Dim screen** hides the navigation bar and displays the percentage on a black background at low brightness. It also starts after one minute. Tap anywhere or press a controller button to see the details again. The launcher restores normal brightness when setup ends. This setting affects the window only.

**Switch build** is available after a successful update from the same disc. Switching preserves shared saves. A disc change invalidates this option. A failed ISO check leaves both slots intact. Once the actual rebuild starts, only the previously active slot is guaranteed to survive.

On Deadlocked, **Auto scale** cycles between Window, a 1× cap and a 2× cap. An explicit in-game scale always wins. The cap only applies to automatic resolution. All four kits enable the engine’s built-in MPEG-2 decoder. Rebuild the installed games to pick up native changes.

RAC1 listens for gamepad addition and removal. Its single-player motor requests go to the selected physical controller only. RAC3 uses SDL rumble, as do RAC2 and Deadlocked. The Android VIBRATE permission allows supported controllers to vibrate. Hardware support and the driver determine whether pulses reach a specific pad.

### Preview 10

The header distinguishes the installed APK, the selected chapter’s kit and its installed game. The per-chapter kit revisions in `android/app/build.gradle` identify the last APK requiring a rebuild of each game. Increase the entries affected by a new runtime or game update. For preview 10 only Deadlocked needs rebuilding from preview 9.

The Deadlocked installer compiles the generated boot and level 0 code in smaller units at the regular optimization level. It joins them with a relocatable link before caching. The registration table, entry point and each generated function are defined once. The existing low-memory path is retained for other large files.

## Following dev

Run `python3 android/dev_snapshot.py --fetch` from the launcher checkout. It prints JSON with the current branch, full HEAD and origin/dev revisions and ahead/behind counts for each of the six sibling checkouts. It returns a nonzero status if a checkout is behind dev, has uncommitted changes or cannot be inspected. Omit `--fetch` for offline checks. The command never switches branches, rebases, tags or publishes. Save its output outside the checkout before and after a coordinated build and compare both snapshots. Record the APK checksum separately. Generated files ignored by Git and the external toolchains still need independent verification.

## Packaging on Linux

Use sibling checkouts of rac-native-launcher, rac1-native-game and rac-engine on their respective Android branches. The PC build needs Git, Node and npm, JDK 17, Gradle 8.7, Android SDK 34, NDK 27.3.13750724, CMake with Ninja, glslc, Python 3.11+, curl and dpkg-deb. Set ANDROID_HOME and put Gradle on PATH. The optional variables RAC1_DIR, RAC_ENGINE_DIR, RAC_ANDROID_BUILD, RAC_TOOL_CACHE and JOBS override the defaults in build.sh.

The reference build needs the game's generated source tree in assets/generated/src. Use an existing local setup or generate it with your own supported ISO. Ensure the game's engine/tools points to the matching engine tools. In a fresh checkout with an empty engine directory:

```sh
cd ../rac1-native-game
mkdir -p engine
test -e engine/tools || ln -s ../../rac-engine/tools engine/tools
python3 - "$ISO" <<'PY'
from pathlib import Path
import sys
sys.path.insert(0, 'tools')
import setup
disc = Path(sys.argv[1]).resolve()
setup.check_disc(str(disc))
setup.prepare_code(disc, set(), 4)
PY
cd ../rac-native-launcher
npm ci --ignore-scripts
cd android
export PATH="$ANDROID_HOME/cmake/3.31.6/bin:$PATH"
python3 -m unittest test_install
./build.sh
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

The build produces a debug APK only. The package lock records SHA-256 digests of the ARM64 tool dependencies. The kit exporter rebuilds the game archive without the disc-generated objects. It fails if the omitted list differs from the generated units in the compile database. Only tracked game data and generators, headers, the link kit and tools enter the package. Review tool licenses and redistribution terms before release.

## Debugging

```sh
adb logcat -s RacInstall:I RacBoot:E
adb shell run-as it.racnative.launcher.preview cat shared_prefs/library.xml
adb shell run-as it.racnative.launcher.preview tail -40 files/setup.log
# slotB=true selects b, false selects a
adb shell run-as it.racnative.launcher.preview tail -40 files/a/game.log
```

For LAN tests see the sibling rac1-native-game repository's ports/android/README.md. Track remaining work in [ROADMAP.md](ROADMAP.md).

## Touch and controller regression checks

Use preview APK 3 or newer and rebuild RAC1 with **Update**. The previously installed game keeps its old input implementation until the new library is linked. The menu overlay moves the buttons to the edges and hides the sticks. Touches on the page use the game's existing pointer hitboxes. The overlay and the game's pointer share the same native window coordinates. Outside menus, two sticks and simultaneous pad input are available again.

Run these checks without a physical controller first.

1. Tap the title screen, then Options and Controls. Select a grid entry other than the highlighted one with a single tap.
2. Open Buttons and tap Device repeatedly to cycle Touchscreen, Gamepad and Keyboard. Select a gamepad binding while disconnected. Verify that the menu remains responsive, no pad is bound and a missing-controller message appears.
3. Return to Controls and select Controller. Try to listen for a button with no hardware attached. Leave with Triangle and reopen the same page. Confirm the game frame counter is still advancing and there is no new crash report.
4. Send the app to the background, return and use the menu again. Test direct taps with the virtual controller disabled as well.
5. With a USB or Bluetooth gamepad, check selection, input capture, unplug and reconnect. Verify that the virtual controls cannot take over a physical binding.

The game uses a separate stack for the emulated thread. Queue requests to the Android looper before entering Java from menu handlers. Attaching the switched stack to ART can abort the process.

### RAC1 movement in preview 4

After updating the game, stand on level ground with the wrench. Hold left or right on the virtual cross, release, then repeat with the left stick.

- Modern, shoulder and centred views: the cross engages the configured aim camera while held. Release returns to normal movement. Check that changing camera settings still affects the view.
- Lock-Strafe: the cross holds the character facing forward even with the wrench. Verify the stick still turns the character normally with the wrench.
- Third Person: both inputs should still turn the character. Check that no automatic aim remains after returning from the pause menu.
- Repeat with a physical D-pad. Only the virtual cross should request this extra behaviour.

## Four-chapter developer build

Run `bash android/build.sh` from the launcher checkout. The default adds RAC2 and RAC3 when their reference trees are present. Deadlocked is paused and excluded from normal builds. Set `RAC_ANDROID_GAMES="2 3 4"` to require all three, or set it to an empty string for RAC1 alone. Set `SDL_ANDROID_DIR` to an existing Android SDL 3.4.2 install prefix or let the script verify and build the pinned upstream source. The build host also needs Ninja on PATH.

| Chapter | Optional root override | Local reference input | Current Android disc support |
| --- | --- | --- | --- |
| Going Commando | RAC2_DIR | build/gen/images.cpp and siblings | SCUS-97268 v1.01 |
| Up Your Arsenal | RAC3_DIR | assets/generated/src and assets/dumps | SCUS-97353 |
| Deadlocked | DL_DIR | assets/generated/src and assets/dumps | SCUS-97465 |

Use the same engine checkout for generation and packaging. Run each game's setup using your own disc first. Never distribute the reference tree, device installation, dumps or linked game libraries. The APK contains the installer, engine, native host and compiler inputs. The build checks the link after removing the disc objects and using the reference objects externally. The device reconstructs those objects from the selected disc. RAC3's additional VU translations are recorded from the CMake build graph. Its exporters and Deadlocked's run from the locally linked module.

RAC2 and Deadlocked import Vulkan 1.3 commands and require Android 13+. Allow at least 19 GiB free before a new import. Keep the launcher in the foreground. Each new chapter has its own private disc, two slots, settings and saves. The first game's existing directories are unchanged. The first install or update with preview 7 recompiles the generated units. Later updates may reuse those objects as described below. Keep the previous APK and back up your saves before testing. There is no migration from other package names.

### Local updates for RAC2, RAC3 and Deadlocked

If compilation is interrupted, retry with the same disc. The installer regenerates the source, then verifies each finished object against the kit and ISO key, generated source and object checksums. A changed kit or disc invalidates that attempt. These temporary files stay in the chapter’s private `partial-a` or `partial-b` directory until linking and export succeed. A compiler that outlives its parent writes only to a unique temporary file.

Each new slot retains a private `compiled` directory. Only **Build from saved ISO** can reuse it. For RAC2 and RAC3 the kit can identify known equivalent installer revisions by SHA-256. A changed installer disables this migration unless both versions are explicitly reviewed. Every other translation input and object digest must still match. The installer hashes the full image, ordered compilation recipe, translator inputs, installer, compiler, unpacker and headers. It copies each numbered object from the active slot and checks its SHA-256 against the saved manifest. A missing, damaged or incompatible cache triggers a full translation and compilation. Host objects and linker arguments always come from the newly installed kit. The installer links again and creates fresh runtime exports before activation. Each slot needs space for its own copy. Never share these directories or include them in an APK.

On a Linux host with SDL3 and a JDK, run these checks from this directory.

```sh
python3 -m unittest test_install test_sdl_install test_dl_units test_sample_device
cc -I"$JAVA_HOME/include" -I"$JAVA_HOME/include/linux" test_sdlpad.c -lSDL3 -o /tmp/rac-test-sdlpad
/tmp/rac-test-sdlpad
```

### Device performance samples

With only the target device connected, open the game and run
`python3 android/sample_device.py --samples 12 --interval 5` from the launcher checkout.
This read-only ADB tool stops when the preview loses focus. It reports process PSS in KiB, battery temperature in °C and Android's thermal status when available. SurfaceFlinger data is optional. Its rolling history can overlap across samples. An unchanged last presentation timestamp means no new frame was observed. Presentation frequency is distinct from simulation speed. Record the scene, renderer, graphics settings, game build and device with the results.

## Device regression checks

Run `bash android/test-device.sh` after building the web UI and installing the debug APK. Set `ANDROID_SERIAL` if more than one device is connected. The script runs assertions with Android's Java runtime against temporary files in the debug app's cache. It checks launcher settings for all three chapters, interrupted memory card restores, corrupted backups and the ARM64 header check. No real save is loaded or replaced by these tests.
