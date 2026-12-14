"""Erzeugt die App-Icons (icons/icon-180.png, -192.png, -512.png).

Aufruf:  python tools/make_icons.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "icons"
OUT.mkdir(exist_ok=True)

S = 1024  # Arbeitsgroesse, wird am Ende verkleinert


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def build():
    top, bottom = (15, 139, 125), (31, 111, 178)
    img = Image.new("RGB", (S, S))
    px = img.load()
    for y in range(S):
        for x in range(S):
            px[x, y] = lerp(top, bottom, (x + y) / (2 * S))

    d = ImageDraw.Draw(img)

    # Aufgeschlagenes Heft
    shadow = Image.new("L", (S, S), 0)
    ImageDraw.Draw(shadow).rounded_rectangle((212, 300, 812, 760), 60, fill=90)
    img.paste((8, 60, 70), (0, 24), shadow.filter(ImageFilter.GaussianBlur(28)))
    d.rounded_rectangle((212, 280, 508, 740), 44, fill=(255, 255, 255))
    d.rounded_rectangle((516, 280, 812, 740), 44, fill=(240, 247, 250))
    d.rectangle((490, 280, 534, 740), fill=(226, 236, 242))
    for i in range(4):
        y = 380 + i * 82
        d.rounded_rectangle((270, y, 450 - (i % 2) * 50, y + 22), 11, fill=(186, 214, 222))
        d.rounded_rectangle((574, y, 754 - ((i + 1) % 2) * 60, y + 22), 11, fill=(186, 214, 222))

    # Funke (KI)
    cx, cy, r = 770, 250, 120
    star = [(cx, cy - r), (cx + r * 0.28, cy - r * 0.28), (cx + r, cy), (cx + r * 0.28, cy + r * 0.28),
            (cx, cy + r), (cx - r * 0.28, cy + r * 0.28), (cx - r, cy), (cx - r * 0.28, cy - r * 0.28)]
    d.polygon(star, fill=(255, 208, 64))
    return img


icon = build()
for size in (180, 192, 512):
    icon.resize((size, size), Image.LANCZOS).save(OUT / f"icon-{size}.png", optimize=True)
print("Icons geschrieben nach", OUT)
