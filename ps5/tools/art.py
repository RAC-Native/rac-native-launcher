#!/usr/bin/env python3
"""The app's pictures, drawn by art/scene.cpp with the launcher's lettering: art.py <display font .ttf> <out folder>.
icon0.png (512 x 512), pic0.dds (the home screen's background), pic1.dds (shown as the app starts), 3840 x 2160 BC7, and
intro.rgb (1920 x 1080 raw: the launcher's intro). Needs a C++ compiler, Pillow and etcpak (pip)."""
import pathlib
import struct
import sys

import etcpak
from PIL import Image

from scene import Scene

out = pathlib.Path(sys.argv[2])
scene = Scene(sys.argv[1], out)
draw, lettering = scene.draw, scene.lettering


def dds(image, path):
    data = etcpak.compress_bc7(image.convert("RGBA").tobytes(), image.width, image.height)
    assert len(data) == image.width * image.height
    head = struct.pack("<4sIIIIIII44x", b"DDS ", 124, 0xA1007, image.height, image.width, len(data), 1, 1)
    head += struct.pack("<II4sIIIII", 32, 4, b"DX10", 0, 0, 0, 0, 0) + struct.pack("<IIIII", 0x1000, 0, 0, 0, 0)
    head += struct.pack("<IIIII", 98, 3, 0, 1, 1)  # (BC7_UNORM, a 2D texture, straight alpha)
    assert len(head) == 148
    path.write_bytes(head + data)


icon = draw(2048, 2048, 2, 2)
lettering(icon, "RAC", 1024, 1690, 430, 60)
lettering(icon, "NATIVE", 1024, 1890, 170, 62)
icon.resize((512, 512), Image.LANCZOS).save(out / "icon0.png")
home = draw(3840, 2160, 2, 0)
dds(home, out / "pic0.dds")
start = draw(3840, 2160, 2, 1)
lettering(start, "RAC NATIVE", 1920, 1960, 260, 74)
dds(start, out / "pic1.dds")
(out / "intro.rgb").write_bytes(draw(1920, 1080, 3, 1, "no").tobytes())
if len(sys.argv) > 3:  # (to look at)
    home.save(out / "pic0.png")
    start.save(out / "pic1.png")
(out / "scene.ppm").unlink()
scene.program.unlink()
