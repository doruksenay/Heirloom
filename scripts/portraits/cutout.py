# Local background removal (rembg isnet-general-use) + alpha hardening. usage: cutout.py in out [in out ...]
import sys, numpy as np
from rembg import remove, new_session
from PIL import Image
s=new_session('isnet-general-use')
a=sys.argv[1:]
for i in range(0,len(a),2):
    im=Image.open(a[i]).convert('RGB'); o=remove(im,session=s)
    arr=np.array(o).astype(float); al=arr[...,3]/255; arr[...,3]=np.clip((al-0.12)/0.45,0,1)*255
    # rembg blends RGB toward black where its mask is soft; keep the painted colour wherever the hardened alpha is solid
    src=np.array(im).astype(float); solid=arr[...,3]>=128; arr[...,:3][solid]=src[solid]
    Image.fromarray(arr.astype(np.uint8),'RGBA').save(a[i+1],lossless=True); print('ok',a[i+1])
