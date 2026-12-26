#!/usr/bin/env python3
"""The launcher's fonts for the PS5: fonts.py <node_modules> <out folder>. The desktop launcher's own (@fontsource: Space Grotesk,
Inter, IBM Plex Mono, SIL Open Font License), their WOFF files' tables unpacked into plain TrueType."""
import pathlib
import struct
import sys
import zlib

FONTS = {"display": ("space-grotesk", 500), "body": ("inter", 400), "strong": ("inter", 600), "mono": ("ibm-plex-mono", 400)}


def ttf(woff):
    magic, flavor, _, count = struct.unpack(">4sIIH", woff[:14])
    assert magic == b"wOFF"
    power = 1
    while power * 2 <= count:
        power *= 2
    head, body = b"", b""
    at = 12 + 16 * count
    for i in range(count):
        tag, offset, packed, size, check = struct.unpack(">4sIIII", woff[44 + 20 * i:64 + 20 * i])
        data = woff[offset:offset + packed]
        data = zlib.decompress(data) if packed != size else data
        assert len(data) == size
        head += struct.pack(">4sIII", tag, check, at + len(body), size)
        body += data + b"\0" * (-size % 4)
    return struct.pack(">IHHHH", flavor, count, power * 16, power.bit_length() - 1, count * 16 - power * 16) + head + body


modules, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
for name, (family, weight) in FONTS.items():
    package = modules / "@fontsource" / family
    (out / f"{name}.ttf").write_bytes(ttf((package / "files" / f"{family}-latin-{weight}-normal.woff").read_bytes()))
    (out / f"LICENSE-{family}.txt").write_bytes((package / "LICENSE").read_bytes())
