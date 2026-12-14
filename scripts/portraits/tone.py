# Credit-free skin lightness fix for one stage that came out lighter/darker than the identity's other stages.
# usage: tone.py <cut-out.webp> <L target> : scales L* of skin-coloured pixels (near the face-patch chroma) so the
# face patch median reaches the target; hair, clothes and eyes (far from skin chroma) are left alone.
import sys, numpy as np
from PIL import Image
from PIL import ImageCms
def lab_arrays(im):
    rgb=im.convert('RGB'); srgb=ImageCms.createProfile('sRGB'); lab=ImageCms.createProfile('LAB')
    t=ImageCms.buildTransform(srgb,lab,'RGB','LAB'); L=ImageCms.applyTransform(rgb,t)
    return np.array(L).astype(float)
def to_rgb(arr):
    srgb=ImageCms.createProfile('sRGB'); lab=ImageCms.createProfile('LAB')
    t=ImageCms.buildTransform(lab,srgb,'LAB','RGB'); return ImageCms.applyTransform(Image.fromarray(arr.astype(np.uint8),'LAB'),t)
def skin(im):
    a=lab_arrays(im); w=im.width
    p=a[int(w*.47):int(w*.58), int(w*.36):int(w*.64)]
    return np.median(p.reshape(-1,3),axis=0)
f, tgt = sys.argv[1], float(sys.argv[2])
im = Image.open(f).convert('RGBA'); s = skin(im); lab = lab_arrays(im)
d = np.sqrt((lab[..., 1] - s[1]) ** 2 + (lab[..., 2] - s[2]) ** 2)
w = np.clip(1 - (d - 6) / 14, 0, 1) * (lab[..., 0] > 15)          # soft skin mask by chroma distance
k = tgt / s[0]
lab[..., 0] = lab[..., 0] * (1 + (k - 1) * w)
out = to_rgb(np.clip(lab, 0, 255)).convert('RGBA'); out.putalpha(im.getchannel('A')); out.save(f, lossless=True)
print(f, 'L', round(s[0]), '->', round(skin(out)[0]))
