"""Career art pilot sheets: Golden Sheet comparison and the 32/48/64/96 px readability sheet.

usage: python3 scripts/careers/sheets.py <pilot_out_dir> <items_dir> <outdir>
Pictures are the real runtime WebPs (192 px), downscaled the way the browser does; nothing is retouched.
"""
import sys
from PIL import Image, ImageDraw, ImageFont

pilot, items, outdir = sys.argv[1:4]
F = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
FB = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
font = lambda s, b=False: ImageFont.truetype(FB if b else F, s)
BG, NIGHT, SURF, CREAM = (12, 11, 38), (31, 26, 84), (42, 37, 96), (255, 255, 255)
CAREERS = [('doctor', 'Doktor'), ('engineer', 'Yazılımcı'), ('boxer', 'Boksör'), ('chef', 'Aşçı')]
REF = [('clock', 'masa saati'), ('toolbox', 'alet çantası'), ('typewriter', 'daktilo'), ('camera', 'fotoğraf mak.'),
       ('teaset', 'çay takımı'), ('trophy', 'kupa'), ('sofa_velvet', 'kadife kanepe'), ('lamp_mosaic', 'mozaik avize')]


def pic(path, size):
    im = Image.open(path).convert('RGBA')
    return im.resize((size, size), Image.LANCZOS)


def card(d, img, x, y, w, h, bg, items_, label, lc):
    d.rounded_rectangle((x, y, x + w, y + h), 22, fill=bg)
    big, small = items_
    img.alpha_composite(big, (x + (w - big.width) // 2, y + 18))
    img.alpha_composite(small, (x + (w - small.width) // 2, y + 18 + big.height + 10))
    tw = d.textlength(label, font=font(19))
    d.text((x + (w - tw) / 2, y + h - 34), label, font=font(19), fill=lc)


# ---- Golden Sheet: approved heirlooms + furniture vs the 8 career candidates, each at 96 and 56 px (as in yadigarlar-16)
S = 2  # draw at 2x for a sharp sheet
W, cw, ch, gap = 8 * 232 + 9 * 16, 232, 384, 16
rows = [('Onaylı referans: yadigâr + mobilya (oyundaki dosyalar)', [(f'{items}/{i}.webp', n) for i, n in REF]),
        ('Meslek adayları A: tek güçlü sembol   |   B: 2-3 nesnelik mini kompozisyon',
         [(f'{pilot}/{c}-{v}.webp', f'{n} {v}') for c, n in CAREERS for v in 'AB'])]
H = 90 + len(rows) * 2 * (ch + gap + 46) + 20
img = Image.new('RGBA', (W, H), BG + (255,))
d = ImageDraw.Draw(img)
d.text((24, 24), 'Meslek görselleri pilotu · Golden Sheet · her kartta 96 ve 56 px · gece ve gündüz zemini', font=font(30, True), fill=(255, 244, 236))
y = 90
for title, entries in rows:
    for bg, lc in ((NIGHT, (230, 225, 255)), (CREAM, (60, 50, 90))):
        d.text((24, y), title + ('' if bg == NIGHT else ' (açık zemin)'), font=font(20, True), fill=(255, 179, 71))
        y += 34
        for k, (p, n) in enumerate(entries):
            card(d, img, 16 + k * (cw + gap), y, cw, ch, bg, (pic(p, 96 * S), pic(p, 56 * S)), n, lc)
        y += ch + gap + 12
img = img.crop((0, 0, W, y + 10))
img.convert('RGB').save(f'{outdir}/golden-sheet.png')

# ---- Readability: each candidate (and 2 approved heirlooms) at 32/48/64/96 css px, rendered at 3x like an iPhone
SIZES = [32, 48, 64, 96]
DPR = 3
entries = [(f'{pilot}/{c}-{v}.webp', f'{n} {v}') for c, n in CAREERS for v in 'AB'] + [(f'{items}/clock.webp', 'ref: masa saati'), (f'{items}/toolbox.webp', 'ref: alet çantası')]
bgs = [('gece', SURF), ('açık', (255, 244, 236))]
colw = sum(s * DPR + 24 for s in SIZES) + 30
W = 300 + colw * len(bgs)
rowh = 96 * DPR + 30
H = 120 + rowh * len(entries)
img = Image.new('RGBA', (W, H), BG + (255,))
d = ImageDraw.Draw(img)
d.text((24, 24), 'Okunabilirlik: 32 / 48 / 64 / 96 px (3x ekran yoğunluğunda, oyundaki 192 px WebP\'den)', font=font(30, True), fill=(255, 244, 236))
for bi, (bn, bc) in enumerate(bgs):
    x0 = 300 + bi * colw
    d.rectangle((x0, 80, x0 + colw - 30, H - 10), fill=bc)
    d.text((x0 + 10, 84), f'zemin: {bn}   ' + '   '.join(f'{s}px' for s in SIZES), font=font(18), fill=(255, 179, 71))
for ri, (p, n) in enumerate(entries):
    y = 120 + ri * rowh
    d.text((24, y + rowh // 2 - 20), n, font=font(24, True), fill=(230, 225, 255))
    for bi in range(len(bgs)):
        x = 300 + bi * colw + 10
        for s in SIZES:
            im = pic(p, s * DPR)
            img.alpha_composite(im, (x, y + (96 * DPR - s * DPR)))
            x += s * DPR + 24
img.convert('RGB').save(f'{outdir}/okunabilirlik.png')
print('ok')
