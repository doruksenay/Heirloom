"""Career art export (same pipeline as heirloom inventory art, scripts/scene/export.py).

usage: python3 scripts/careers/export.py in.webp out_master_dir out_runtime_dir name
  in.webp            Recraft remove_background output (RGBA)
  <name>-master.png  512x512 lossless archive
  <name>.webp        192x192 runtime picture, WebP q82 (stepped down to >=70 when over 15.5 KB) (shown at 32-64 css px, sharp up to 3x DPR)
Framing: the object is fitted to 84% of the square (8% safe margin per side, as the heirlooms). Objects with a thin or
wide silhouette (a coiled stethoscope, a pan with a long handle) look lighter at that size, so the export grows them
until they cover ~40% of the square (the approved heirlooms cover 41-46%), never past 88% (6% margin).
"""
import os
import sys
from PIL import Image

FIT, MAX_FIT, TARGET = 0.84, 0.88, 0.40
src, out_master, out_rt, name = sys.argv[1:5]
im = Image.open(src).convert('RGBA')
a = im.getchannel('A').point(lambda v: 0 if v < 10 else v)
im.putalpha(a)
im = im.crop(a.point(lambda v: 255 if v > 24 else 0).getbbox())


def coverage(sq: Image.Image) -> float:
    al = sq.getchannel('A')
    return sum(1 for v in al.tobytes() if v > 128) / (sq.width * sq.height)


def square(size: int, fit: float) -> Image.Image:
    box = int(size * fit)
    k = box / max(im.width, im.height)
    t = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    sq = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    sq.paste(t, ((size - t.width) // 2, (size - t.height) // 2), t)
    return sq


fit = FIT
c = coverage(square(512, fit))
if c < TARGET:
    fit = min(MAX_FIT, fit * (TARGET / c) ** 0.5)
m = square(512, fit)
m.save(f'{out_master}/{name}-master.png')
rt, q = square(192, fit), 82
while True:  # busy textures (bristles, comb teeth) can pass 16 KB at q82: step down, never below 70
    rt.save(f'{out_rt}/{name}.webp', quality=q, method=6)
    if os.path.getsize(f'{out_rt}/{name}.webp') <= 15.5 * 1024 or q <= 70:
        break
    q -= 4
print(f'{name}: fit {fit:.0%}, coverage {coverage(m):.0%}, q{q}')
