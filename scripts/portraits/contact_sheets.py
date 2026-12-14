import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
D=sys.argv[1]; prefix=sys.argv[2]; label=sys.argv[3]
ages=sys.argv[4].split(',')
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',15)
FB=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',17)
src=[Image.open(f'{D}/{prefix}-{a}.webp').convert('RGBA') for a in ages]
def crop(im,f=0.72):
    w=im.width; s=int(w*f); x=(w-s)//2; y=int((w-s)*0.35); return im.crop((x,y,x+s,y+s))
T=[('Heirloom Dusk',(20,18,56),(255,138,110),(81,68,100),(255,179,71),(240,230,220)),
   ('Evening Album',(42,30,36),(232,160,120),(90,60,70),(214,170,120),(240,225,210)),
   ('Daylight',(246,241,232),(255,214,170),(236,214,200),(200,150,110),(60,50,50)),
   ('Coal & Gold',(18,18,20),(214,170,80),(50,44,36),(212,175,55),(230,220,200)),
   ('Bloom',(253,236,240),(255,178,196),(240,206,222),(232,120,150),(80,50,60))]
def avatar(im,s,th,ring=1.0):
    SS=4; S=s*SS
    bg=Image.new('RGBA',(S,S),th[3]+(255,))
    halo=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(halo)
    for i in range(40,0,-1):
        r=int(S*0.55*i/40); t=i/40
        c=tuple(int(th[2][k]*(1-t)+th[3][k]*t) for k in range(3))
        d.ellipse((S//2-r,int(S*0.42)-r,S//2+r,int(S*0.42)+r),fill=c+(255,))
    bg=Image.alpha_composite(bg,halo.filter(ImageFilter.GaussianBlur(S//20)))
    bg=Image.alpha_composite(bg,crop(im).resize((S,S),Image.LANCZOS))
    m=Image.new('L',(S,S),0); ImageDraw.Draw(m).ellipse((0,0,S-1,S-1),fill=255)
    out=Image.new('RGBA',(S,S),(0,0,0,0)); out.paste(bg,(0,0),m)
    if ring>0:
        w=max(1,round(S/40*ring)); ImageDraw.Draw(out).ellipse((w//2,w//2,S-1-w//2,S-1-w//2),outline=th[4]+(255,),width=w)
    return out.resize((s,s),Image.LANCZOS)
# identity strip
n=len(ages); strip=Image.new('RGB',(20+n*220,290),(20,18,56)); d=ImageDraw.Draw(strip)
for i,a in enumerate(ages):
    av=avatar(src[i],200,T[0]); strip.paste(av,(20+i*220,20),av); d.text((20+i*220+70,240),f'{label} {int(a)}',fill=(240,230,220),font=FB)
strip.save(f'{D}/{prefix}-kimlik-seridi.png')
# theme matrix 5 themes x 4 sizes, all ages
sizes=[76,64,52,44]; colw=sum(s+8 for s in sizes)+16
W=160+n*colw; rowh=100; H=40+len(T)*rowh
sh=Image.new('RGB',(W,H),(255,255,255)); d=ImageDraw.Draw(sh)
for j,th in enumerate(T):
    y=40+j*rowh; sh.paste(Image.new('RGB',(W,rowh),th[1]),(0,y)); d.text((8,y+40),th[0],fill=th[5],font=FB)
    for i in range(n):
        x=160+i*colw
        for s in sizes:
            av=avatar(src[i],s,th); sh.paste(av,(x,y+(rowh-s)//2),av); x+=s+8
for i,a in enumerate(ages): d.text((160+i*colw,12),f'{label} {int(a)}',fill=(30,30,30),font=F)
sh.save(f'{D}/{prefix}-tema-matrisi.png')
# frame A/B on Dusk: ring 1.0 vs 0.75, sizes 76/52/44
W=40+2*(n*90)+60; ab=Image.new('RGB',(W,330),(20,18,56)); d=ImageDraw.Draw(ab)
for k,(r,name) in enumerate([(1.0,'A: mevcut çerçeve'),(0.75,'B: %25 ince')]):
    x0=20+k*(n*90+40); d.text((x0,10),name,fill=(240,230,220),font=FB)
    for i in range(n):
        y=40
        for s in [76,52,44]:
            av=avatar(src[i],s,T[0],ring=r); ab.paste(av,(x0+i*90,y),av); y+=s+20
ab.save(f'{D}/{prefix}-cerceve-ab.png')
