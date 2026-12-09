# usage: export.py in.webp outdir name   (input already has alpha)
import sys; from PIL import Image
src, out, name = sys.argv[1:4]
im = Image.open(src).convert('RGBA')
a = im.getchannel('A').point(lambda v: 0 if v < 10 else v); im.putalpha(a)
im = im.crop(a.point(lambda v: 255 if v > 24 else 0).getbbox())
im.save(f'{out}/{name}-master.png')
S = 192; box = int(S * 0.84); t = im.copy(); t.thumbnail((box, box), Image.LANCZOS)
sq = Image.new('RGBA', (S, S), (0,0,0,0)); sq.paste(t, ((S-t.width)//2, (S-t.height)//2), t)
sq.save(f'{out}/{name}.webp', quality=82, method=6)
r = im.copy(); r.thumbnail((288, 288), Image.LANCZOS); r.save(f'{out}/{name}-oda.webp', quality=82, method=6)
