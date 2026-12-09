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
SALON = {
    'sofa_basic': 185, 'sofa_sedir': 205, 'sofa_linen': 210, 'sofa_velvet-on': 205, 'console_wood': 118, 'tv_tube': 62,
    'tv_flat': 118, 'pillow_teal': 46, 'table_side': 62, 'table_coffee': 112, 'plant_tulips': 36, 'h_teaset_scene': 58,
    'lamp_brass': 46, 'lamp_paper': 52, 'lamp_lava': 14, 'art_botanical': 45, 'art_print': 50, 'art_calligraphy': 84,
    'art_sunburst': 62, 'rug_kilim': 330, 'rug_wool': 330, 'rug_shag': 320, 'shelf_books': 92, 'shelf_walnut': 112,
    'shelf_ladder': 80, 'plant_cactus': 15, 'plant_fig': 92, 'bed_cat': 58, 'lamp_mosaic': 34,
    'pet_dog': 76, 'pet_cat': 30, 'pet_rabbit': 30, 'pet_turtle': 32, 'pet_bird': 38, 'pet_fish': 24,
    'h_clock': 38, 'h_piano': 150, 'h_trophy': 19,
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
    print(f'TOPLAM {len(need)} dosya, {tot / 1024:.0f} KB')


if __name__ == '__main__':
    main()
