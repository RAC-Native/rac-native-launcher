#!/usr/bin/env python3
"""The Wii U launcher's pictures: art.py <display font .ttf> <out folder>. icon.png (128 x 128, the Wii U Menu's), tv.png (1280 x 720)
and gamepad.png (854 x 480), shown as it starts: the PS5 app's own scene and lettering (ps5/tools/scene.py)."""
import pathlib
import sys

from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "ps5/tools"))
from scene import Scene  # noqa: E402

out = pathlib.Path(sys.argv[2])
scene = Scene(sys.argv[1], out)
icon = scene.draw(1024, 1024, 2, 2)
scene.lettering(icon, "RAC", 512, 845, 215, 30)
scene.lettering(icon, "NATIVE", 512, 945, 85, 31)
icon.resize((128, 128), Image.LANCZOS).save(out / "icon.png")
start = scene.draw(2560, 1440, 2, 1)
scene.lettering(start, "RAC NATIVE", 1280, 1306, 172, 49)
# (each colour in steps of four: a third of the size in the .wuhb)
for name, size in (("tv", (1280, 720)), ("gamepad", (854, 480))):
    start.resize(size, Image.LANCZOS).point(lambda v: v & ~3).save(out / f"{name}.png")
(out / "scene.ppm").unlink()
scene.program.unlink()
