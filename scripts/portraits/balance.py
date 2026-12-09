# Balance warm/pink cast across one identity's stages: shift a*/b* of the whole figure toward identity median skin chroma.
import sys, numpy as np
from PIL import Image, ImageCms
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
files=sys.argv[1:]
ims=[Image.open(f).convert('RGBA') for f in files]
S=[skin(i) for i in ims]
tgt=np.median(np.array(S),axis=0)
for f,im,s in zip(files,ims,S):
    da,db=tgt[1]-s[1],tgt[2]-s[2]; dE=(da**2+db**2)**.5
    print(f.split('/')[-1],'L a b',np.round(s,1),'dE_ab',round(dE,1))
    if dE>4:
        lab=lab_arrays(im); lab[...,1]+=da*0.8; lab[...,2]+=db*0.8
        out=to_rgb(np.clip(lab,0,255)).convert('RGBA'); out.putalpha(im.getchannel('A'))
        out.save(f,lossless=True); print('  -> balanced')
