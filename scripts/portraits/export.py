# Export one identity's six cut-out stages into the app: crop to the shared head frame, resize, WebP.
# usage: export.py <identity-id> <src-dir> <prefix> <baby,child,teen,adult,middle,old ages>   e.g.
#   export.py ayla-001 /mnt/project-files/portraits/pilot-p0 ayla 01,09,16,28,52,76
import sys, os
from PIL import Image
SIZE = 192          # 2x the largest list avatar (92 px summary shows it at ~2x on most phones)
CROP = 0.72         # face fills the circle: the shared frame (eyes ~45% from the top)
Y_BIAS = 0.35       # keep more of the top than the bottom when cropping
STAGES = ['baby', 'child', 'teen', 'adult', 'middle', 'old']
ident, src, prefix, ages = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4].split(',')
out = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'ui', 'portraits', 'img')
for stage, age in zip(STAGES, ages):
    im = Image.open(os.path.join(src, f'{prefix}-{age}.webp')).convert('RGBA')
    w = im.width; s = int(w * CROP); x = (w - s) // 2; y = int((w - s) * Y_BIAS)
    im = im.crop((x, y, x + s, y + s)).resize((SIZE, SIZE), Image.LANCZOS)
    p = os.path.join(out, f'{ident}-{stage}.webp')
    im.save(p, quality=82, method=6)
    print(p, os.path.getsize(p))
