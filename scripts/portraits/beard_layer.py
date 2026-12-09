"""Facial hair layer for the portrait engine (src/ui/portraits/compose.ts), cut from an AI edit of a pool image.

1. Recraft image_edit, model nano_banana_2p1 (7 credits), input = the stage's logged source URL
   (/mnt/project-files/portraits/pool/kaynak/URLS.md), prompt like: "Add a short full beard and moustache in his hair
   colour, same painted style and light. Change nothing else; same framing." Short prompts time out less.
2. python3 scripts/portraits/beard_layer.py <source 1024.webp> <edited 1024.webp> src/ui/portraits/img/<id>-<stage>.webp \
       src/ui/portraits/layers/<id>-<stage>.beard.webp lower
   It crops both like export.py, keeps only the largest region the edit changed (inside the person), feathers it and
   saves a 192 px transparent WebP (~5 KB) that sits exactly on the painting. The device recolours it with the hair.
Check the coverage it prints (beard ≈ 0.05–0.10); a much larger number means the edit moved the whole picture.
"""
import sys, os
import numpy as np, cv2
from PIL import Image
base_src, edit_src, base192, out, _ = sys.argv[1:6]
SIZE, CROP, YB = 192, 0.72, 0.35
def frame(im):
    w = im.width; s = int(w*CROP); x = (w-s)//2; y = int((w-s)*YB)
    return im.crop((x,y,x+s,y+s))
A = frame(Image.open(base_src).convert('RGB')); B = frame(Image.open(edit_src).convert('RGB').resize(Image.open(base_src).size, Image.LANCZOS))
W = 768; A = A.resize((W,W), Image.LANCZOS); B = B.resize((W,W), Image.LANCZOS)
la = cv2.cvtColor(np.array(A), cv2.COLOR_RGB2LAB).astype(np.float32); lb = cv2.cvtColor(np.array(B), cv2.COLOR_RGB2LAB).astype(np.float32)
d = np.sqrt(((la-lb)**2).sum(2)); d = cv2.GaussianBlur(d, (0,0), 3)
m = (d > 14).astype(np.uint8)
m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((15,15),np.uint8))
n, lab, st, _ = cv2.connectedComponentsWithStats(m)
if n > 1:
    big = 1 + np.argmax(st[1:, cv2.CC_STAT_AREA]); m = (lab == big).astype(np.uint8)
# fill holes
ff = m.copy(); h, w = m.shape; cv2.floodFill(ff, np.zeros((h+2,w+2),np.uint8), (0,0), 1); m = m | (1-ff)
base_alpha = np.array(Image.open(base192).convert('RGBA').resize((W,W), Image.LANCZOS))[:,:,3] > 128
m = m & base_alpha
a = cv2.GaussianBlur(m.astype(np.float32), (0,0), 2.5)
# soft alpha also from diff strength so faint stubble edges fade in
a = np.clip(a * np.clip(d/18, 0.35, 1), 0, 1)
rgba = np.dstack([np.array(B), (a*255).astype(np.uint8)])
Image.fromarray(rgba, 'RGBA').resize((SIZE,SIZE), Image.LANCZOS).save(out, 'WEBP', quality=85, method=6)
print(out, os.path.getsize(out), 'bytes, coverage', round(m.mean(),3))
