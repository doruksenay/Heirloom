"""Credit-free night-theme contrast fix: lift dark tones of a transparent cut-out (keeps hue, slightly more saturation).

usage: python3 scripts/careers/lift.py in.webp out.webp [strength=0.6]
Only pixels darker than 55% value are lifted (v -> v**strength, blended by how dark they are); then re-run export.py.
"""
import sys
from PIL import Image

src, dst = sys.argv[1:3]
k = float(sys.argv[3]) if len(sys.argv) > 3 else 0.6
im = Image.open(src).convert('RGBA')
r, g, b, a = im.split()
h, s, v = Image.merge('RGB', (r, g, b)).convert('HSV').split()


def lift(x: int) -> int:
    f = x / 255
    w = max(0.0, (0.55 - f) / 0.55)
    return round(255 * (f + w * (f ** k - f)))


v = v.point(lift)
s = s.point(lambda x: min(255, round(x * 1.15)))
out = Image.merge('HSV', (h, s, v)).convert('RGB')
out.putalpha(a)
out.save(dst, lossless=True)
