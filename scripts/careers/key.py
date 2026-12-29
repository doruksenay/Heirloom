"""Credit-free background cut for a Recraft generation on the flat light-grey background (fallback when
remove_background eats part of the object, e.g. a blue blueprint).

usage: python3 scripts/careers/key.py in.webp out.webp [tolerance=22]
Flood-fills from the border every pixel close to the border colour, then softens the edge by 1 px.
"""
import sys
from collections import deque
from PIL import Image, ImageFilter

src, dst = sys.argv[1:3]
tol = int(sys.argv[3]) if len(sys.argv) > 3 else 22
im = Image.open(src).convert('RGB')
W, H = im.size
px = im.load()
corners = [px[2, 2], px[W - 3, 2], px[2, H - 3], px[W - 3, H - 3]]
bg = tuple(sorted(c[i] for c in corners)[1] for i in range(3))


def near(c):
    return max(abs(c[i] - bg[i]) for i in range(3)) <= tol


mask = Image.new('L', (W, H), 255)
m = mask.load()
q = deque([(x, y) for x in range(W) for y in (0, H - 1)] + [(x, y) for y in range(H) for x in (0, W - 1)])
while q:
    x, y = q.popleft()
    if m[x, y] == 0 or not near(px[x, y]):
        continue
    m[x, y] = 0
    for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
        if 0 <= nx < W and 0 <= ny < H and m[nx, ny]:
            q.append((nx, ny))
mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
out = im.convert('RGBA')
out.putalpha(mask)
out.save(dst, lossless=True)
print(f'{dst}: bg {bg}, tol {tol}')
