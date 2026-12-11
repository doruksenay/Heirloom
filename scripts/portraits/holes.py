# Report (and optionally fill) see-through holes inside a cut-out, e.g. rembg treating a pale forehead as background.
# usage: holes.py file.webp ...                 prints each file's hole pixels and largest hole
#        holes.py --fill MIN src.webp cut.webp   holes of MIN px or more become opaque, painted from the source render
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
a = sys.argv[1:]; fill = 0
src = None
if a and a[0] == '--fill': fill = int(a[1]); src = a[2]; a = a[3:]
for p in a:
    im = np.array(Image.open(p).convert('RGBA')); al = im[..., 3]
    m = al > 250; holes = nd.binary_fill_holes(al > 8) & ~m
    lab, n = nd.label(holes); sizes = nd.sum(holes, lab, range(1, n + 1)) if n else []
    big = max(sizes, default=0); print(p, int(holes.sum()), 'largest', int(big))
    if fill and big >= fill:
        keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= fill])
        keep = nd.binary_dilation(keep, iterations=3) & nd.binary_fill_holes(m)
        sr = np.array(Image.open(src).convert('RGB')); im[..., :3] = np.where(keep[..., None], sr, im[..., :3])
        im[..., 3] = np.where(keep, 255, al); Image.fromarray(im).save(p, lossless=True); print('  filled')
