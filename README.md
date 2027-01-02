# RAC Native Launcher

One launcher for the RAC Native ports (Ratchet & Clank, Going Commando, and the ones to come). The games are
planets on a galactic map; the launcher installs a port from your own disc image, keeps it up to date, edits its
settings, and starts it. It works with a mouse, a keyboard or a controller, in a window or full screen (Steam Deck
included).

No game data is included or downloaded: every port is built on your computer from **your own copy** of the game.

*Ratchet & Clank* is a trademark of Sony Interactive Entertainment. This project is not affiliated with, authorised or
endorsed by Sony Interactive Entertainment or Insomniac Games.

## What it does

- **Install** a port from your disc image: choose the `.iso` (or drop it on the window), the launcher checks the disc,
  the free space and shows the time left while the port builds.
- **Update** a port, and **back up its memory card** first (before every install and update; the newest copies
  are kept, 10 by default). *Settings → Backups* makes a copy by hand or restores one.
- **Choose a PCSX2 texture pack** under *Settings → Textures* in a game built with pack support.
  Select a disc folder containing `replacements`, the `replacements` folder itself, or a ZIP named
  after the disc code. The launcher enables it for the next start. The switch is shared with the
  game's *Options → Mods*. Removing the selection keeps the original files. No pack is bundled.
  The game must be able to read the selected path. Missing textures use the game's own artwork.
  The port's own high-resolution fonts stay. A pack can change the panels of the pause menu.
  The page is there only when the installed game reads packs.
- **Install the HD texture pack for Ratchet & Clank** from the same page. It is Panda_Venom's work, made for the USA disc.
  The launcher opens [the author's page](https://gbatemp.net/threads/ratchet-clank-usa-hd-remaster.622060/) in your browser:
  download the file there, and the launcher finds it in your downloads, checks it, unpacks it into
  `RAC-Native/texture-packs` in your home folder and turns it on. The same page deletes it again. Nothing of the pack is in
  this repository or in the launcher.
- **Choose the update channel** of a port (*Settings → Launcher → Update Channel*): Stable gets the releases,
  Development the newest changes on the `dev` branch. Every port is built on the shared engine,
  [rac-engine](https://github.com/RAC-Native/rac-engine).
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

## Install it

On Linux (x86_64), for your user only, no sudo:

```sh
curl -fsSL https://raw.githubusercontent.com/RAC-Native/rac-native-launcher/main/install.sh | sh
```

It downloads the newest release's AppImage (pre-releases included), checks its SHA-256, and adds the launcher to the
applications menu (`install.sh` says what it writes where). Run it again to update or repair it; the launcher also
updates itself from then on. `... | sh -s -- --uninstall` removes it, and leaves the games, saves and settings.

## What a player needs (Linux)

The games are compiled on the player's computer. A fresh Ubuntu 26.04 Desktop has Python and the graphics drivers, and lacks
two things; the launcher names each one, with the command to install it, when an install needs it:

- git: `sudo apt install git`
- the compiler and the development packages: the port's setup lists the ones missing, and the launcher shows its command.

On **Steam Deck, Bazzite, Fedora Silverblue and other read-only Linux systems**, install or update **RAC1** in
Desktop Mode. Keep the game and disc in folders the container can see. When build tools are missing, choose
**Continue** to use a [distrobox](https://distrobox.it/) or toolbox container. The launcher reuses `rac1-native`
if it exists. Creating it downloads about 1 GB. Use a rootless setup with passwordless sudo inside the container.
You can leave the system read-only.

Play and **Add to Steam** use `play-in-container.sh` in the game folder. If you already added the game executable
to Steam, add the game again through the launcher to update the shortcut. Your saves stay in the same data folder.

<details>
<summary>What the launcher asks and shows during setup</summary>

![Container confirmation](docs/container-question.png)
![Container setup progress](docs/container-progress.png)

</details>

The AppImage needs nothing installed (its runtime is static: `toolsets.appimage` in `package.json`; electron-builder's older
default needs `libfuse2`, which Ubuntu no longer installs, and without it a double click does nothing).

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

## Texture packs the launcher offers

Each is one entry of `texturePacks` in `games/<game>.json`: the author's page, and the download's name, size, SHA-256, number
of textures and unpacked size. For a dead link or a better version, change the entry. To stop offering a pack, delete the
entry: packs already installed stay, and go on working. Use the page where the author offers the file. The launcher never
downloads it itself, because file hosts such as MediaFire forbid automatic downloads. Only `.7z` archives that hold
`<disc code>/replacements/` with PCSX2 textures and nothing else are accepted.

## Build the app

Build on the system you are building for: electron-builder makes each system's package on that system.

| System  | Command              | Result (in `dist/`)       |
| ------- | -------------------- | ------------------------- |
| macOS   | `npm run dist:mac`   | `.dmg`                    |
| Windows | `npm run dist:win`   | `Setup .exe` (NSIS)       |
| Linux   | `npm run dist:linux` | `.AppImage`               |

The CI (`.github/workflows/build.yml`) builds all three when a release is published, or when started by
hand (Actions > Build > Run workflow: the packages are then in the run's artifacts). Pushes and pull requests start
nothing, to save the paid minutes: before merging, run `npm run typecheck`, `npm test` and the system's `npm run dist:...` here. To release, set `version` in `package.json`, then publish a GitHub release tagged `v<version>`
(for example `v0.2.0`): the CI builds it and attaches the `.AppImage`, the `Setup .exe` and the two `.dmg`
(Apple silicon and Intel) to the release. A pre-release starts nothing: build its packages here (Linux can make
the Windows one too) and attach them by hand, with their names as built: `latest.yml` and `latest-linux.yml`
name those files (`RAC-Native-Launcher-<version>.AppImage`, `RAC-Native-Launcher-Setup-<version>.exe` and its `.blockmap`), and
the installed launchers update only from files of those names.

**The first final release is 0.1.1**, not 0.1.0: the betas 0.1.0-beta.1 to beta.4 take a plain 0.1.0 for older than themselves
and would never offer it.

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
  (`branch`) or the branch the launcher itself keeps the clone on (`line`, below; none of the ports uses one now).
  A setting that only newer versions of the port know says so with `needs` (a text in one of its source files): the row, or a
  value of its own (`more`), shows only when the installed version has it. An action can say it too (with `missing` it is shown off, with those words, instead of left out); one with `alone` gives the
  setup its own arguments only, and `exits` has its own words for some of the setup's exit codes. What an action needs first is its `pick`:
  a file, a folder, or a console's network address (kept for the next time).
  The *Consoles* page is made of these alone, a heading (`group`) for each console: *PS5* is two actions that run the port's
  `setup.py --ps5` (its files in a folder, or sent by FTP), rac1's *Wii U* its `setup.py --wiiu`. Another console adds its heading and its
  port's own command.
  `retired` lists what an older launcher left behind: lines a clone may still be on (the next update moves it to the
  update channel's branch) and settings that are gone (their value turned once into the settings that replace them:
  the old Game Version's *Shared engine* became the Development channel). `oldSaves` names where older versions of a port kept
  the memory card (rac2 0.1.0: `saves/mc0`): backups copy it with the card, a restore puts each folder back where it was. An action is a Settings button that runs the setup again with some arguments, or copies files from a zip.
- **devPlay** (for developers, in `launcher.json` only, never in a manifest): `"games": {"rac1": {"devPlay": {"command":
  ["/path/to/your/start-script", "rac1"], "data": "/folder/with/progress.json"}}}`. Play runs that command instead of
  the build, and the game shows nothing to install or update; `data` is the folder whose `progress.json` the map reads.
  A command that only starts the game and returns (one that hands it to `systemd-run`) adds `"running": ["systemctl",
  "--user", "is-active", "-q", "<unit>"]`: the launcher then waits for the game as for its own (running state, sound,
  coming back). Remove the entry to go back.
- **preview** (for developers): a manifest with `"preview": true` is of a port that is not open to players yet. It shows as a planned
  game, whatever its status says; `LAUNCHER_PREVIEW=<id>`, or `"games": {"<id>": {"preview": true}}` in `launcher.json`, shows it as
  it will be, to install, update and start. For a private repository git needs a login of its own on the computer. To open the port
  to everyone, take the line out of the manifest.
- **The shared engine** is the git submodule `engine/` of the ports. The launcher installs with
  `git clone`, then runs `git submodule update --init --recursive`, so `engine/` is at the commit those sources pin.
  A port's own `setup --update` only follows its release channels, so on a `line` branch the launcher does the update:
  fetch, checkout, engine, then the plain setup; if that fails it puts back the sources, the engine and the program
  (`src/main/repo.ts`, tested by `npm test`). Edited files and unpublished commits are never overwritten.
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
| `LAUNCHER_PREVIEW=<id>,...`    | shows the games that are not open to players yet (**preview**, above)      |
| `LAUNCHER_START=<screen>:<id>` | opens a screen first (`library`, `install`, `settings`, `update`, `prefs`) |
| `LAUNCHER_SIZE=<w>x<h>`        | the window's size                                                          |
| `LAUNCHER_SHOT=<file.png>`     | saves a picture of the window after `LAUNCHER_SHOT_DELAY` ms, then quits   |
| `LAUNCHER_EVAL=<js>`           | with `LAUNCHER_SHOT`: runs this in the page first and prints its result    |
| `LAUNCHER_STEAM_ROOT=<dir>`    | *Add to Steam* writes to this Steam folder instead (and never closes Steam) |

A game's manifest can translate its own texts (kicker, settings) with `"l10n": { "it": { "English text":
"translation" } }`, and give the space its build needs with `"diskGB"`. The launcher's own texts are in
`src/shared/i18n.ts`: every language must have every key (the typecheck fails otherwise).

## Adding a port

What a port's repository needs before its manifest can say `"status": "available"`:

| Need | Why |
| ---- | --- |
| `setup.sh` (and `setup.cmd` for Windows) taking `--iso <image>` and `--no-play` | the install; nothing may wait for an answer (there is no input) |
| `--update`, or a `line` in the manifest | the updates: with a `line` the launcher fetches the sources and runs the plain setup |
| a setup run again without `--iso` that finds the disc it was given before | the updates and the Settings' actions |
| `--check`, which changes nothing and exits with 10 when a setup is due, printing why | the *Rebuild due* notice (other exit codes are ignored) |
| `[n/N] step` and `  42%` lines | the progress (without them the log still shows) |
| a file in `isoFile` that gives the disc image's path, and `exe`, `saves`, `logs` | launching, backups, the log |
| a repository anyone can clone over https | the launcher has no GitHub login (`GIT_TERMINAL_PROMPT=0`) |

State on 2026-12-22:

- **rac3** is `"available"` on this branch, for when its repository is public. Its setup still needs `--no-play`,
  `--channel` and an `--update` that updates the sources itself (asked of the port); until then installs and updates
  from the launcher stop at the setup's first step.
- **deadlocked** (private repository): `"preview"`, installed from its `dev` branch. Before it opens: the repository public, and an
  *Update Channel* setting as the other games' once it has a first release.

## How we use AI

RAC Native is a fan project led by people and built with heavy use of AI coding tools, mainly Claude. AI writes much of the code. We decide what to build, set the direction and playtest the games. The code is public, so you can judge it for yourself.

## Licence

MIT ([LICENSE](LICENSE)), RAC-Native contributors ([CREDITS.md](CREDITS.md)). The npm dependencies keep their own licences.
[7z-wasm](https://github.com/use-strict/7z-wasm) is 7-Zip, by Igor Pavlov: GNU LGPL with the unRAR restriction.
