# The launcher on the Wii U

The launcher as one program for a Wii U with [Aroma](https://aroma.foryour.cafe): it shows the four games, starts the ones on the SD card,
changes their settings and backs up their memory cards. It is the PS5's launcher (`ps5/src`, the same screens, planets and sounds) with
this console's own parts here in `wiiu/`; what differs between the two is in `ps5/src/console.h`. No game code or data is in it.

**State: it builds, and its screens are tested on a computer. On a console (2026-12-29) it opens from its icon
and starts R&C 1. Leaving it for the Wii U Menu and closing it from the HOME menu have not been tried there yet.**

| Screen | What it does |
| --- | --- |
| Library | the four games, which are on the card, the planet reached, the time played; starts a game |
| Settings | the language and the game's own options (`config/advanced_options.txt`), saved at every change |
| Memory card | backups: made, restored (the card in use is backed up first), deleted |
| Launcher | the language, the volumes, the SD card looked at again |

The picture is the same on the television and on the GamePad. Controllers: GamePad, Pro, Classic, and an upright Wii Remote.

## On the SD card

```
wiiu/apps/rac-native/rac-native.wuhb     the launcher: the only file to copy
rac-native/                              its choices (launcher.json) and backups/<id>/: written by it
wiiu/apps/rac1-native/rac1-native.rpx    a game's program, and
rac1-native/                             its files: put there from a PC, by the desktop launcher's Wii U page
```

A game is there when its program and `assets/disc/layout.txt` are. Each game is a program of its own, started through Aroma's RPX loader:
when it ends, the console goes back to the Wii U Menu, not to the launcher.

## Building

```sh
npm ci            # (the fonts)
wiiu/build.sh     # dist/wiiu/rac-native.wuhb
```

It takes devkitPro with `wiiu-dev`, Aroma's [librpxloader](https://github.com/wiiu-env/librpxloader) in `$DEVKITPRO/wums` and
[libmocha](https://github.com/wiiu-env/libmocha) in `$DEVKITPRO/wut/usr`, and Python with Pillow for the icon and the starting picture (the PS5 app's original scene, `ps5/art`).

## Without a console

`wiiu/tests/run.sh` builds the same launcher for the computer and drives it through its screens on a made-up SD card, with the picture at
both of the television's sizes; it checks what is written and that nothing else on the card changes. `OUT=<folder>` keeps the pictures.

## How it is drawn

The CPU draws the picture, 1920 x 1080 or 1280 x 720 by the television's mode, and OSScreen shows it. Only what changed is drawn again: with
no button pressed, the planet's square, 30 times a second at most. The log (UDP port 4405) says how long a picture and the sound take.

## If it hangs as it starts

`rac-native/start.txt` has the steps of every start, the first written before anything else in the program runs. No new lines there: the
console stopped before the program's own code (the system, Aroma, or the file). `build.sh` also makes `rac-native-rpx/`, the same launcher as
a plain `.rpx` with its files beside it, to tell a fault of the `.wuhb` from one of the program: it goes in `wiiu/apps/`.

## If it hangs as it closes

The console restarts by itself: 25 seconds after "Quit" or a game's start with no answer from the console, or after the console's own word
to end, the system is asked to, 15 seconds later the hardware is. `rac-native/exit.txt` has the
steps of the last end, the last line being the one that did not finish. Time spent in the HOME menu is not counted (`src/watch.h`).
