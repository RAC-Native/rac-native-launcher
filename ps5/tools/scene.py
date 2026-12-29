"""The scene of the launcher's pictures (art/scene.cpp) and the lettering on them: for art.py and the Wii U's wiiu/tools/art.py.
Needs a C++ compiler and Pillow."""
import os
import pathlib
import subprocess

from PIL import Image, ImageDraw, ImageFilter, ImageFont

here = pathlib.Path(__file__).resolve().parent.parent


class Scene:
    def __init__(self, font, out):
        self.font, self.out = font, pathlib.Path(out)
        self.out.mkdir(parents=True, exist_ok=True)
        self.program = self.out / "scene"
        subprocess.run([os.environ.get("CXX", "c++"), "-std=c++20", "-O3", "-ffast-math", here / "art/scene.cpp", "-o", self.program, "-lpthread"], check=True)

    def draw(self, w, h, samples, view, *more):
        ppm = self.out / "scene.ppm"
        subprocess.run([self.program, str(w), str(h), str(samples), str(view), ppm, *more], check=True)
        return Image.open(ppm).convert("RGB")

    def lettering(self, image, text, middle, base, size, track):
        f = ImageFont.truetype(self.font, size)
        wide = sum(f.getlength(c) + track for c in text) - track
        ink = Image.new("L", image.size, 0)
        d, x = ImageDraw.Draw(ink), middle - wide / 2
        for c in text:
            d.text((x, base), c, font=f, fill=255, anchor="ls", stroke_width=max(1, size // 60), stroke_fill=255)
            x += f.getlength(c) + track
        small = ink.resize((image.width // 4, image.height // 4))
        for radius, colour, k in ((size / 9, (0, 6, 20), 1.0), (size / 5, (20, 190, 215), 0.55)):
            glow = small.filter(ImageFilter.GaussianBlur(radius / 4)).resize(image.size).point(lambda v, k=k: int(min(255, v * k * 1.6)))
            image.paste(Image.new("RGB", image.size, colour), (0, 0), glow)
        image.paste(Image.new("RGB", image.size, (240, 246, 255)), (0, 0), ink)
