#!/usr/bin/env python3
"""Lays out the PS5 app: package.py <PS5_Vulkan> <the linked launcher> <out dir> <this repository> <node_modules> <art.py's folder>

<out dir>/PPSA99402/: eboot.bin (the launcher), sce_module/libc.prx (PS5_Vulkan's clean-room module), sce_sys/, launcher/ (the
fonts and the games' manifests), and the folders for the rest: games/<id>/<id>.bin, isos/, data/.
"""
import json
import pathlib
import shutil
import subprocess
import sys

TITLE_ID = "PPSA99402"
NAME = "RAC Native"


def param(version):
    numbers = (version.split("-")[0].split(".") + ["0", "0"])[:3]
    return {
        "ageLevel": {"default": 0},
        "applicationCategoryType": 0,
        "applicationDrmType": "free",
        "attribute": 0,
        "attribute2": 0,
        "attribute3": 0,
        "conceptId": TITLE_ID[4:],
        "contentBadgeType": 1,
        "contentId": f"UP9000-{TITLE_ID}_00-RAC2NATIVETEST01",
        "contentVersion": f"{int(numbers[0]) + 1:02d}.{int(numbers[1]):03d}.{int(numbers[2]):03d}",
        "downloadDataSize": 256,
        "gameIntent": {"permittedIntents": [{"intentType": "launchActivity"}]},
        "localizedParameters": {"defaultLanguage": "en-US", "en-US": {"titleName": NAME}},
        "masterVersion": "01.00",
        "pubtools": {"creationDate": "2026-12-26 00:00:00", "loudnessSnd0": "-28.00", "toolVersion": "2.00"},
        "requiredSystemSoftwareVersion": "0x0000000000000000",
        "sdkVersion": "0x0000000000000000",
        "titleId": TITLE_ID,
        "versionFileUri": "",
    }


def main():
    vulkan, program, out, repo, modules, art = (pathlib.Path(a) for a in sys.argv[1:7])
    tool = vulkan / "build/runtime-shim/ps5-native-tool"
    app = out / TITLE_ID
    for d in ("sce_sys", "sce_module", "launcher/games", "games", "isos", "data"):
        (app / d).mkdir(parents=True, exist_ok=True)
    subprocess.run([tool, "self", "--sign", "--in", program, "--out", app / "eboot.bin", "--magic", "0x1D3D154F"],
                   check=True, stdout=subprocess.DEVNULL)
    shutil.copyfile(vulkan / "runtime/libc.prx", app / "sce_module/libc.prx")
    version = json.loads((repo / "package.json").read_text())["version"]
    (app / "sce_sys/param.json").write_text(json.dumps(param(version), indent=2) + "\n")
    for f in ("icon0.png", "pic0.dds", "pic1.dds"):
        shutil.copyfile(art / f, app / "sce_sys" / f)
    if (art / "snd0.at9").is_file():  # (the tile's music on the home screen: ATRAC9, 48 kHz, 2 MiB at most)
        if (art / "snd0.at9").stat().st_size > 2 << 20:
            sys.exit("snd0.at9: larger than the 2 MiB the console takes")
        shutil.copyfile(art / "snd0.at9", app / "sce_sys/snd0.at9")
    shutil.copyfile(art / "intro.rgb", app / "launcher/intro.rgb")
    shutil.copyfile(repo / "src/renderer/src/assets/music.mp3", app / "launcher/music.mp3")
    for f in (repo / "games").glob("*.json"):
        shutil.copyfile(f, app / "launcher/games" / f.name)
    subprocess.run([sys.executable, repo / "ps5/tools/fonts.py", modules, app / "launcher/fonts"], check=True)
    for f in (app / "eboot.bin", app / "sce_module/libc.prx"):
        subprocess.run([tool, "self", "--inspect", "--file", f], check=True, stdout=subprocess.DEVNULL)
    print(f"built: {app}")


main()
