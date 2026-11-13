"""Prepare Mohamed Mady's own images for the web.

    ~/craft-suite/.venv/bin/python art/images/prep.py "<portfolio.pdf>"

1. Pull the embedded images out of the portfolio PDF (pdfimages, lossless).
2. Renders -> WebP at two widths. Line drawings that live in PDF soft masks
   (white lines on black) become ink-on-transparent WebP so they sit on any
   background and can be revealed or drawn on.
3. Every portfolio page -> two half pages for the page-flip "Mappe".
Nothing is retouched: only resized and re-encoded.
"""
import os
import subprocess
import sys
import tempfile

from PIL import Image, ImageOps

PDF = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
IMG = os.path.join(ROOT, "public", "img")
MAPPE = os.path.join(ROOT, "public", "mappe")
os.makedirs(IMG, exist_ok=True)
os.makedirs(MAPPE, exist_ok=True)
INK = (28, 27, 25)

# name: (pdfimages file, kind, widths)
PHOTO, MASK, DARKLINES, DRAWING = "photo", "mask", "darklines", "drawing"
MAP = {
    "portrait": ("p-002-002.jpg", PHOTO, [520]),
    "church-ext": ("p-004-007.jpg", PHOTO, [1245, 720]),
    "church-int-1": ("p-005-009.jpg", PHOTO, [838, 520]),
    "church-int-2": ("p-007-016.jpg", PHOTO, [1280, 720]),
    "church-int-3": ("p-007-017.jpg", PHOTO, [1280, 720]),
    "church-int-4": ("p-008-018.jpg", PHOTO, [1486, 820]),
    "church-vault": ("p-007-015.jpg", PHOTO, [1100, 640]),
    "church-plan": ("p-005-008.jpg", DARKLINES, [1280, 720]),
    "church-plan-og": ("p-005-010.jpg", DARKLINES, [1276, 720]),
    "church-section": ("p-006-011.jpg", DRAWING, [1600, 900]),
    "detail-glas": ("p-006-012.jpg", DRAWING, [241]),
    "detail-spitzbogen": ("p-006-013.jpg", DRAWING, [298]),
    "detail-rippe": ("p-006-014.jpg", DRAWING, [358]),
    "gov-aerial": ("p-009-019.jpg", PHOTO, [1261, 720]),
    "gov-atrium": ("p-010-020.jpg", PHOTO, [1536, 820]),
    "gov-aerial-2": ("p-013-029.jpg", PHOTO, [1438, 820]),
    "gov-plan": ("p-011-022.jpg", MASK, [1298, 720]),
    "gov-plan-og": ("p-011-024.jpg", MASK, [1303, 720]),
    "gov-section-a": ("p-012-026.png", MASK, [2400, 1200]),
    "gov-section-b": ("p-012-028.jpg", MASK, [2400, 1200]),
    "house-top": ("p-014-030.jpg", PHOTO, [1600, 820]),
    "house-1": ("p-015-031.jpg", PHOTO, [1528, 820]),
    "house-plan": ("p-015-032.jpg", PHOTO, [1024, 620]),
    "house-2": ("p-015-033.jpg", PHOTO, [1536, 820]),
    "house-main": ("p-016-034.jpg", PHOTO, [2000, 1100]),
    "loft-main": ("p-017-035.jpg", PHOTO, [1895, 1000]),
    "loft-1": ("p-018-036.jpg", PHOTO, [1366, 760]),
    "loft-plan": ("p-018-037.jpg", PHOTO, [961, 600]),
    "loft-2": ("p-018-038.jpg", PHOTO, [1350, 760]),
    "loft-wide": ("p-019-039.jpg", PHOTO, [2000, 1100]),
}


def fit(im, w):
    if im.width <= w:
        return im
    return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)


def main():
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["pdfimages", "-all", "-p", PDF, os.path.join(tmp, "p")], check=True)
        for name, (src, kind, widths) in MAP.items():
            im = Image.open(os.path.join(tmp, src))
            if kind == MASK:
                alpha = im.convert("L")
                im = Image.new("RGBA", alpha.size, INK + (255,))
                im.putalpha(alpha)
                im = im.crop(alpha.getbbox())
            elif kind == DARKLINES:
                alpha = ImageOps.invert(im.convert("L"))
                im = Image.new("RGBA", alpha.size, INK + (255,))
                im.putalpha(alpha)
                im = im.crop(alpha.getbbox())
            else:
                im = im.convert("RGB")
            for i, w in enumerate(widths):
                suffix = "" if i == 0 else f"-{w}"
                out = os.path.join(IMG, f"{name}{suffix}.webp")
                fit(im, w).save(out, "WEBP", quality=80 if kind == PHOTO else 88, method=6)
            print(f"{name:18s} {kind:9s} {im.size}")

        # Mappe: every 16:9 spread -> left and right half pages
        subprocess.run(["pdftoppm", "-scale-to-x", "1440", "-scale-to-y", "-1", "-jpeg", "-jpegopt", "quality=95",
                        PDF, os.path.join(tmp, "page")], check=True)
        pages = sorted(f for f in os.listdir(tmp) if f.startswith("page"))
        for i, f in enumerate(pages, 1):
            im = Image.open(os.path.join(tmp, f)).convert("RGB")
            half = im.width // 2
            for side, box in (("l", (0, 0, half, im.height)), ("r", (half, 0, im.width, im.height))):
                im.crop(box).save(os.path.join(MAPPE, f"{i:02d}-{side}.webp"), "WEBP", quality=78, method=6)
        print("mappe pages", len(pages) * 2)


main()
