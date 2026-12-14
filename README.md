# RAC Native Launcher

One launcher for the RAC Native ports (Ratchet & Clank, Going Commando, and the ones to come). The games are
planets on a galactic map; the launcher installs a port from your own disc image, keeps it up to date, edits its
settings, and starts it. It works with a mouse, a keyboard or a controller, in a window or full screen (Steam Deck
included).

No game data is included or downloaded: every port is built on your computer from **your own copy** of the game.

## What it does

- **Install** a port from your disc image: choose the `.iso` (or drop it on the window), the launcher checks the disc,
  the free space and shows the time left while the port builds.
- **Update** a port, and **back up its memory card** first (before every install and update; the newest copies
  are kept, 10 by default). *Settings → Backups* makes a copy by hand or restores one.
- **Launch** it. If the game stops with an error, the launcher shows its last lines, opens the full log, copies the
  system info, or opens a GitHub issue with all of it filled in (nothing is sent until you submit it).
- **Add to Steam**: a game or the launcher itself, as a non-Steam shortcut with its own artwork (Big Picture and the
  Steam Deck's Game Mode included). Steam rewrites its shortcuts when it closes, so the launcher offers to close it
  first; `shortcuts.vdf` is copied once to `shortcuts.vdf.rac-native.bak` before the first change.
- **Controllers**: the button pictures follow the controller in use (Xbox, PlayStation, Nintendo, Steam Deck) or the
  keyboard; Start opens a quick menu, Select (or F11, Alt+Enter) switches full screen, holding B on the library
  quits. Folders and disc images can be chosen with the controller (an on-screen file browser and keyboard).
- **Launcher settings** (the gear, top right): language (Italiano, English, Français, Español, Deutsch), what happens
  while a game runs (minimize, stay open, quit), full screen at start, button pictures, vibration, sound volumes,
  interface size, backups kept, launcher updates.
- **Launcher updates** from the GitHub releases: installed in place on Windows and with the AppImage; on macOS the
  launcher opens the release page.

Where it keeps things (`<userData>` is `~/Library/Application Support/RAC Native Launcher` on macOS,
`%APPDATA%\RAC Native Launcher` on Windows, `~/.config/RAC Native Launcher` on Linux):

| What                    | Where                                                                  |
| ----------------------- | ---------------------------------------------------------------------- |
| state and preferences   | `<userData>/launcher.json`                                             |
| memory card backups     | `<userData>/backups/<game>/<date>-<reason>/`                           |
| the games' output (log) | `<userData>/logs/<game>.log` (macOS: `~/Library/Logs/RAC Native Launcher`) |

## Run it from the sources

You need:

- [Node.js](https://nodejs.org) 22 or newer (with npm)
- [git](https://git-scm.com) (the launcher downloads the ports' sources with it)

Then:

```sh
git clone https://github.com/RAC-Native/rac-native-launcher.git
cd rac-native-launcher
npm install
npm run dev
```

`npm run dev` opens the launcher with live reload: changes to the interface show at once.
`npm run build` then `npm start` runs the built version instead.

Each port's setup installs its own build tools the first time (see that port's README for what it needs).

## Build the app

Build on the system you are building for: electron-builder makes each system's package on that system.

| System  | Command              | Result (in `dist/`)       |
| ------- | -------------------- | ------------------------- |
| macOS   | `npm run dist:mac`   | `.dmg`                    |
| Windows | `npm run dist:win`   | `Setup .exe` (NSIS)       |
| Linux   | `npm run dist:linux` | `.AppImage`               |

The CI (`.github/workflows/build.yml`) builds all three when a release is published, or when started by
hand (Actions > Build > Run workflow: the packages are then in the run's artifacts). Pushes and pull requests start
nothing, to save the paid minutes: before merging, run `npm run typecheck` and the system's `npm run dist:...` here. To release, set `version` in `package.json`, then publish a GitHub release tagged `v<version>`
(for example `v0.2.0`): the CI builds it and attaches the `.AppImage`, the `Setup .exe` and the two `.dmg`
(Apple silicon and Intel) to the release.

Notes:

- **macOS:** the app is not signed. The first time, right-click it and choose *Open* (or run
  `xattr -dr com.apple.quarantine "/Applications/RAC Native Launcher.app"`).
- **Windows:** SmartScreen may warn about an unknown publisher: *More info*, then *Run anyway*.
- **Linux:** make the AppImage executable (`chmod +x RAC*.AppImage`). On the Steam Deck, add it to Steam as a
  non-Steam game: in Game Mode it opens full screen.

## How it works

- `games/*.json`: one manifest per game (its repository, disc check, setup and update commands, executable,
  settings, actions, and the planets the map shows). A game marked `"status": "planned"` shows as an uncharted planet.
  A setting is a line of one of the port's settings files (`settingsFiles`: `key=value` or `key value`, in its config or
  data folder) or one the launcher keeps itself (`"file": "launcher"`); once chosen, its value can add arguments to the
  game's start (`runArgs`), the setup (`setupArgs`) or an update (`updateArgs`), and pick the branch updates follow
  (`branch`). An action is a Settings button that runs the setup again with some arguments, or copies files from a zip.
- The ports write `progress.json` in their data folder (`~/Library/Application Support/<port>` on macOS,
  `%APPDATA%\<port>` on Windows, `~/.local/share/<port>` on Linux): the current planet, the planets reached, the
  share of the galaxy explored and the time played. The map's planet and the progress follow it.
- `build/icon.svg` is the app icon; `npm run icon` renders it to `build/icon.png`, which electron-builder turns into
  every system's icon.

Development switches (environment variables):

| Variable                       | What it does                                                               |
| ------------------------------ | -------------------------------------------------------------------------- |
| `LAUNCHER_USER_DATA=<dir>`     | keeps the launcher's own state (installed games) in `<dir>`                |
| `LAUNCHER_DATA_ROOT=<dir>`     | reads the ports' settings and progress from `<dir>/<port>`                 |
| `LAUNCHER_START=<screen>:<id>` | opens a screen first (`library`, `install`, `settings`, `update`, `prefs`) |
| `LAUNCHER_SIZE=<w>x<h>`        | the window's size                                                          |
| `LAUNCHER_SHOT=<file.png>`     | saves a picture of the window after `LAUNCHER_SHOT_DELAY` ms, then quits   |
| `LAUNCHER_EVAL=<js>`           | with `LAUNCHER_SHOT`: runs this in the page first and prints its result    |
| `LAUNCHER_STEAM_ROOT=<dir>`    | *Add to Steam* writes to this Steam folder instead (and never closes Steam) |

A game's manifest can translate its own texts (kicker, chips, settings) with `"l10n": { "it": { "English text":
"translation" } }`, and give the space its build needs with `"diskGB"`. The launcher's own texts are in
`src/shared/i18n.ts`: every language must have every key (the typecheck fails otherwise).
