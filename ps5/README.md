# The launcher on the PS5 (branch `port/ps5`)

The launcher as an app for a PS5 that already runs homebrew (a folder for `/data/homebrew`, mounted by ShadowMountPlus): one tile on
the home screen, with the games' programs inside. Electron does not run there, so this is a program of its own in C++, with the same
manifests (`games/*.json`), fonts, planets and settings files as the desktop launcher. No Sony SDK, key or game data is here.

| Screen | What it does |
| --- | --- |
| Library | the four games, what each one lacks (its program, the disc image), the planet reached, the time played; starts a game |
| Settings | the manifest's settings that mean something on a console, saved in the game's own files at every change |
| Memory card | backups: made, restored (the card in use is backed up first), deleted |
| Log | the game's last run; shown by itself after a game that stopped with an error |
| Launcher | the language, the intro, the sounds' volumes (the desktop launcher's sounds, synthesised), the disc images found |

## The app's folder

```
PPSA99402/
  eboot.bin  sce_sys/  sce_module/     the launcher
  launcher/                            its fonts and the games' manifests
  games/<id>/<id>.bin                  a game's program (rac2/rac2.bin), beside its assets
  isos/                                the disc images, of any name: each is recognised by its SYSTEM.CNF
  data/<id>/                           a game's settings, memory card, log (game.txt), shaders
  data/backups/  data/launcher/        the backups; the launcher's own choices and log (launcher.txt)
```

An app may not start another app, but it may be replaced by another program of its own folder (`sceSystemServiceLoadExec`): the
launcher becomes the game, and the game becomes the launcher again at its end. In a game, hold the touchpad and OPTIONS for a second
to come back. The launcher writes `data/<id>/launch.txt` (`NAME=value`: the disc image's path), which the game reads at its start.

## Building

```sh
ps5/build.sh                                               # dist/ps5/PPSA99402
APP=$PWD/dist/ps5/PPSA99402 ../rac2-native/tools/ps5/title.sh   # Going Commando in it (rac2-native's branch port/ps5)
```

The tools are PS5_Vulkan's and its payload SDK's (GPL-3.0-or-later), which rac2-native's script fetches and builds at pinned
revisions; the app links their start code, so an app handed out is under that licence. A game's program is made from your disc:
do not share it.

## The pictures

The icon, the home screen's background, the picture shown as the app starts and the intro's scene are original art, drawn by
`art/scene.cpp` and lettered by `tools/art.py`: nothing of the games is in them.

## Without a console

`tests/run.sh` builds the same launcher for the computer, drives it through its screens in a made-up app folder and checks what it
writes; `OUT=<folder>` keeps the pictures.

The tile's music on the home screen: `snd0.at9` in the pictures' folder (`ART`), ATRAC9 at 48 kHz, 192 kbit/s and 2 MiB at most. None is in the repository.
