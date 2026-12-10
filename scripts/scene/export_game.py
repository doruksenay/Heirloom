#!/usr/bin/env python3
"""Oyun içi sahne görsellerini üretir: itemlab/scene/ masterlarından src/ui/scene/assets/*.webp.

Her görsel, sahnede görülebileceği en büyük genişliğe (1024 px sahne = telefonda ~3x DPR) küçültülür,
böylece telefon belleğine ve pakete gereksiz piksel girmez. Masterlar kaynak olarak itemlab/scene/'de kalır.

  python3 scripts/scene/export_game.py          # hepsini yeniden yazar, boyut özeti basar
"""
import glob, json, os, shutil
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SCENE = os.path.join(ROOT, 'itemlab/scene')
KIT = os.path.join(ROOT, 'src/ui/scene')
OUT = os.path.join(KIT, 'assets')
Q_ITEM, Q_BG = 82, 78

# Salon (src/ui/scene/Salon.tsx F tablosu): master adı -> sahnedeki gerçek cm genişliği
# küçük eşyaların ölçüleri src/ui/scene/physical.ts'teki gerçek boylardan (genişlik = boy x en/boy oranı); burada yalnız export çözünürlüğü
SALON = {
    'sofa_basic': 185, 'sofa_sedir': 205, 'sofa_linen': 210, 'sofa_velvet-on': 205, 'console_wood': 118, 'tv_tube': 62,
    'tv_flat': 118, 'pillow_teal': 46, 'table_side': 62, 'table_coffee': 112, 'plant_tulips': 31, 'h_teaset_scene': 58,
    'lamp_brass': 46, 'lamp_paper': 52, 'lamp_lava': 14, 'art_botanical': 45, 'art_print': 50, 'art_calligraphy': 84,
    'art_sunburst': 62, 'rug_kilim': 330, 'rug_wool': 330, 'rug_shag': 320, 'shelf_books': 92, 'shelf_walnut': 112,
    'shelf_ladder': 80, 'plant_cactus': 15, 'plant_fig': 92, 'bed_cat': 58, 'lamp_mosaic': 34,
    'pet_dog': 76, 'pet_cat': 24, 'pet_rabbit': 22, 'pet_turtle': 28, 'pet_bird': 32, 'pet_fish': 24, 'pet_hamster': 43,
    'h_clock': 30, 'h_trophy': 24, 'h_gramophone': 34, 'h_baglama': 33,
}
SALON_PX, SALON_DZ = 1.95, 1.25   # 1 cm = 1.95 px, en öndeki eşya en çok ~1.25x büyür


def stem(name):
    n = os.path.splitext(os.path.basename(name))[0]
    return n[:-len('-master')] if n.endswith('-master') else n


def save(src, name, width=None, q=Q_ITEM):
    im = Image.open(os.path.join(SCENE, src))
    if src.endswith('.webp') and (not width or im.width <= width):   # zaten webp: yeniden sıkıştırma kalite kaybettirir
        p = os.path.join(OUT, name + '.webp'); shutil.copyfile(os.path.join(SCENE, src), p)
        return os.path.getsize(p), im.size
    im = im.convert('RGBA') if im.mode in ('RGBA', 'LA', 'P') else im.convert('RGB' if im.mode != 'L' else 'L')
    if width and im.width > width:
        im = im.resize((width, max(1, round(im.height * width / im.width))), Image.LANCZOS)
    if im.mode == 'L':
        im = im.convert('RGB')
    p = os.path.join(OUT, name + '.webp')
    im.save(p, 'WEBP', quality=q, method=6)
    return os.path.getsize(p), im.size


# Temas gölgesi (siluetten): her sütunun en alt opak noktası yere (ya da destek yüzeyine) değiyorsa orada yumuşak koyu leke.
# tol = en alttaki satırdan ne kadar yukarıdaki alt kenar hâlâ temas sayılır (yükseklik oranı; yatan köpek gövdesiyle değer).
SHADOW = {'pet_dog': 0.42, 'pet_cat': 0.12, 'pet_rabbit': 0.12, 'pet_turtle': 0.16, 'pet_fish': 0.04, 'h_trophy': 0.03, 'h_clock': 0.03, 'h_gramophone': 0.03, 'pet_hamster': 0.04}
PAD_X, PAD_B = 0.10, 0.20


def contact_shadow(name):
    from PIL import ImageDraw, ImageFilter
    import numpy as np
    im = Image.open(os.path.join(OUT, name + '.webp')).convert('RGBA')
    a = np.array(im.getchannel('A')) > 110; H, W = a.shape; tol = SHADOW[name]
    out = Image.new('L', (round(W * (1 + 2 * PAD_X)), round(H * (1 + PAD_B))), 0); d = ImageDraw.Draw(out)
    ox = W * PAD_X; rx = max(2.0, W * 0.025); ry = max(1.5, H * 0.018)
    for x in range(W):
        ys = np.where(a[:, x])[0]
        if not len(ys):
            continue
        gap = (H - 1 - ys.max()) / H
        if gap > tol:
            continue
        k = 1 - 0.55 * gap / max(tol, 1e-6)          # alttaki temas daha koyu
        cx, cy = ox + x + W * 0.012, ys.max() + H * 0.006
        d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=int(255 * k))
    out = out.filter(ImageFilter.GaussianBlur(max(1.5, W * 0.018)))
    rgba = Image.new('RGBA', out.size, (18, 6, 15, 0)); rgba.putalpha(out)
    p = os.path.join(OUT, name + '-golge.webp'); rgba.save(p, 'WEBP', quality=80, method=6)
    return os.path.getsize(p)


def rim_mask(name='bed_cat'):
    """kedi yatağının ön kenarı: krem iç minderin altındaki opak pikseller; kedi bunun ARKASINA çizilir (yatağın içinde görünür)"""
    import numpy as np
    im = Image.open(os.path.join(OUT, name + '.webp')).convert('RGBA'); a = np.array(im); H, W = a.shape[:2]
    lum = a[:, :, :3].mean(2); op = a[:, :, 3] > 100; m = np.zeros((H, W), bool)
    for x in range(W):
        cream = np.where(op[:, x] & (lum[:, x] > 165))[0]
        y0 = (cream.max() + 2) if len(cream) else int(H * 0.5)
        m[y0:, x] = op[y0:, x]
    a[:, :, 3] = np.where(m, a[:, :, 3], 0)
    p = os.path.join(OUT, name + '-kenar.webp'); Image.fromarray(a).save(p, 'WEBP', quality=82, method=6)
    return os.path.getsize(p)


def main():
    os.makedirs(OUT, exist_ok=True)
    for f in glob.glob(os.path.join(OUT, '*.webp')):
        os.remove(f)
    man = json.load(open(os.path.join(KIT, 'manifest.json')))
    need = {}   # stem -> (kaynak dosya, en büyük görünen genişlik px, kalite)
    bg = lambda f: need.__setitem__(stem(f), (f, 1024, Q_BG))
    for rp in sorted(glob.glob(os.path.join(KIT, 'rooms', '*.json'))):
        r = json.load(open(rp)); c = r['camera']; vb = c.get('viewBox', [0, 0, 1024, 572]); zoom = 1024 / vb[2]
        bg(r['shell'])
        for f in r['floor']:
            bg(f['img'])
        for p in r['items']:
            spots = [(p['asset'], p.get('z', 0), p.get('h'))]
            for a in (p.get('alts') or {}).values():
                spots.append((a, p.get('z', 0), p.get('h')) if isinstance(a, str) else (a['asset'], a.get('z', p.get('z', 0)), p.get('h')))
            for asset, z, h in spots:
                a = man[asset]
                s = c['s0'] if h is not None else c['s0'] / (1 - (z or 0) / c['D'])
                w = int(a['cmW'] * s * zoom * 1.05) + 2
                old = need.get(stem(a['img']))
                need[stem(a['img'])] = (a['img'], max(w, old[1] if old else 0), Q_ITEM)
    for k, cm in SALON.items():
        need[k] = (k + '-master.png', int(cm * SALON_PX * SALON_DZ) + 2, Q_ITEM)
    need['salon-v3b'] = ('salon-v3b.webp', 1024, Q_BG)
    need['wallmask'] = ('wallmask.png', 1024, 70)
    tot = 0
    for k, (src, w, q) in sorted(need.items()):
        b, sz = save(src, k, w, q); tot += b
        print(f'{k:28s} {sz[0]:5d}x{sz[1]:<5d} {b / 1024:6.1f} KB')
    for k in SHADOW:
        tot += contact_shadow(k)
    tot += rim_mask()
    print(f'TOPLAM {len(need) + len(SHADOW)} dosya, {tot / 1024:.0f} KB')


if __name__ == '__main__':
    main()
