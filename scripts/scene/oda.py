#!/usr/bin/env python3
"""Heirloom sahne hattı: her yeni odada tekrar eden işleri tek komuta indirir.

  kes     <girdi> <id> --cm W [--footprint w,d] [--view room-front|wall] [--key]
          Recraft çıktısını keser (alfa yoksa düz zemini anahtarlar), itemlab/scene/<id>-master.png yazar,
          temas noktası + ayak temaslarını bulur, src/ui/scene/manifest.json'a kaydeder.
  zemin   <doku.png> <oda> x0 x1 z0 z1 <cikti_id>
          Üstten düz dokuyu (halı, kilim) odanın kamerasıyla zemine çarpıtır -> scene/<cikti_id>.png (tuval boyu).
  kamera  <kabuk> --back L,R --backY y --left x,y --right x,y --wall-cm W
          Boş kabuktan kamera profilini kalibre eder (arka duvar köşeleri + yan duvar-zemin çizgisinde birer nokta).
  yer     <oda> sx sy
          Kamera referansındaki bir temas noktasının (ekran px) zemin koordinatını verir.
  kontrol <oda>
          Geometri testleri: footprint çakışması, kadraj sınırı, eksik asset.
"""
import argparse, json, os, sys
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SCENE = os.path.join(ROOT, 'itemlab/scene'); KIT = os.path.join(ROOT, 'src/ui/scene')
MAN = os.path.join(KIT, 'manifest.json')

def load(p):
    return json.load(open(p)) if os.path.exists(p) else {}

def room(rid):
    return json.load(open(os.path.join(KIT, 'rooms', rid + '.json')))

def alpha_of(im):
    a = np.array(im.getchannel('A')) if im.mode == 'RGBA' else None
    if a is not None and a.min() < 250:
        return np.array(im.convert('RGB')), a
    rgb = np.array(im.convert('RGB')).astype(float)
    corners = np.concatenate([rgb[:12, :12].reshape(-1, 3), rgb[:12, -12:].reshape(-1, 3)])
    bg = np.median(corners, axis=0)
    d = np.sqrt(((rgb - bg) ** 2).sum(-1))
    a = np.clip((d - 14) * 12, 0, 255).astype('uint8')
    a = Image.fromarray(a).filter(ImageFilter.MinFilter(3))   # gri hale kalmasın: kenarı 1 px içeri al
    a = np.array(a.filter(ImageFilter.GaussianBlur(0.7)))
    return rgb.astype('uint8'), a

def feet(a):
    """alfa maskesinden zemine değen uçlar: sütun başına en alt opak piksel, belirgin yerel maksimumlar"""
    from scipy.signal import find_peaks
    H, W = a.shape; m = a > 128
    low = np.where(m.any(0), H - 1 - np.argmax(m[::-1], 0), 0).astype(float)
    if (low > low.max() - H * 0.012).mean() > 0.3:
        return []   # düz tabanlı (platform yatak, sepet, halı): temas = alt kenar
    pk, _ = find_peaks(low, prominence=H * 0.03, distance=max(3, W // 40))
    pts = [(round(float(p) / W, 3), round(float(low[p]) / H, 3)) for p in pk if low[p] > H * 0.6]
    return pts

def cmd_kes(o):
    im = Image.open(o.girdi); im.load()
    rgb, a = alpha_of(im.convert('RGBA') if im.mode in ('RGBA', 'LA', 'P') else im)
    if o.bolge:  # yerinde ayırma: kamera referansıyla aynı tuvalde, yalnız bu x aralığı
        x0, x1 = map(int, o.bolge.split(',')); a = a.copy(); a[:, :x0] = 0; a[:, x1:] = 0
    m = Image.fromarray(a).point(lambda v: 255 if v > 20 else 0); bb = m.getbbox()
    out = Image.fromarray(np.dstack([rgb, a]), 'RGBA').crop(bb)
    fn = o.id + '-master.png'; out.save(os.path.join(SCENE, fn))
    A = np.array(out.getchannel('A')); H, W = A.shape
    ft = feet(A) if o.view == 'room-front' and not o.flat else []
    # temas noktası: en öndeki (en alttaki) temasın altı; yoksa alt-orta
    if ft and not o.orta:
        u, v = max(ft, key=lambda p: p[1])
    else:
        u, v = 0.5, 1.0
    cm = o.cm; place = None
    if o.oda:  # yerinde görsel: ekran konumundan zemin koordinatı ve gerçek ölçü otomatik
        c = room(o.oda)['camera']; sx = bb[0] + u * W; sy = bb[1] + v * H
        k = (sy - c['horizon']) / (c['backY'] - c['horizon']); s_ = c['s0'] * k
        if o.view == 'wall':
            place = {'id': o.id, 'asset': o.id, 'x': round((bb[0] + W / 2 - c['vpX']) / c['s0']), 'h': round((c['backY'] - bb[3]) / c['s0'])}; cm = round(W / c['s0'], 1)
        else:
            place = {'id': o.id, 'asset': o.id, 'x': round((sx - c['vpX']) / s_, 1), 'z': round(c['D'] * (1 - 1 / k), 1)}; cm = round(W / s_, 1)
        rp = os.path.join(KIT, 'rooms', o.oda + '.json'); r = json.load(open(rp))
        r['items'] = [i for i in r['items'] if i['id'] != o.id] + [place]; json.dump(r, open(rp, 'w'), indent=1, ensure_ascii=False)
    man = load(MAN)
    e = man.get(o.id, {})
    e.update({  # elle eklenen alanlar (edges, glow) korunur
       'id': o.id, 'img': fn, 'view': o.view, 'px': [W, H], 'anchor': [u, v], 'cmW': cm, 'feet': ft})
    if o.footprint: e['footprint'] = [float(x) for x in o.footprint.split(',')]
    man[o.id] = e; json.dump(man, open(MAN, 'w'), indent=1, ensure_ascii=False)
    print(f"{o.id}: {W}x{H} anchor=({u},{v}) cmW={cm} feet={len(ft)} yer={place}")

def proj(c, x, z, h=0):
    k = 1 / (1 - z / c['D']); s = c['s0'] * k
    return c['vpX'] + x * s, c['horizon'] + (c['backY'] - c['horizon']) * k - h * s

def cmd_zemin(o):
    c = room(o.oda)['camera']; tex = Image.open(o.doku).convert('RGBA')
    tex = tex.resize((tex.width * 2, tex.height * 2), Image.LANCZOS)
    x0, x1, z0, z1 = map(float, (o.x0, o.x1, o.z0, o.z1))
    dst = [proj(c, x0, z0), proj(c, x1, z0), proj(c, x1, z1), proj(c, x0, z1)]
    W, H = tex.size; src = [(0, 0), (W, 0), (W, H), (0, H)]
    A, b = [], []
    for (x, y), (u, v) in zip(dst, src):
        A.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.append(u)
        A.append([0, 0, 0, x, y, 1, -v * x, -v * y]); b.append(v)
    co = np.linalg.solve(np.array(A, float), np.array(b, float))
    tex.transform((1024, 572), Image.PERSPECTIVE, tuple(co), Image.BICUBIC).save(os.path.join(SCENE, o.cikti + '.png'))
    print('zemin ->', o.cikti, [tuple(round(v) for v in p) for p in dst])

def cmd_kamera(o):
    L, R = map(float, o.back.split(',')); by = float(o.backY)
    lx, ly = map(float, o.left.split(',')); rx, ry = map(float, o.right.split(','))
    m1 = (ly - by) / (lx - L); m2 = (ry - by) / (rx - R)
    vx = (m1 * L - m2 * R) / (m1 - m2); vy = by + m1 * (vx - L)
    s0 = (R - L) / float(o.wall_cm)
    eye = (by - vy) / s0
    # D: çerçeve altı (y=572) ~ z=300 cm kabulü; oda derinliği hissi için
    kb = (572 - vy) / (by - vy); D = 300 / (1 - 1 / kb)
    cam = {'horizon': round(vy, 1), 'vpX': round(vx, 1), 'backY': by, 's0': round(s0, 3), 'D': round(D)}
    print(json.dumps(cam), f"# göz yüksekliği ≈ {eye:.0f} cm")

def cmd_yer(o):
    c = room(o.oda)['camera']; sx, sy = float(o.sx), float(o.sy)
    k = (sy - c['horizon']) / (c['backY'] - c['horizon']); z = c['D'] * (1 - 1 / k); x = (sx - c['vpX']) / (c['s0'] * k)
    print(f"x={x:.0f} z={z:.0f}  (1 cm = {c['s0'] * k:.2f} px)")

def resolve(r, owned):
    """Scene.tsx resolve() ile aynı kural: slot boşsa gizle, alternatif varsa onun asset/konumu, showIf koşulu"""
    out = []
    for it in r['items']:
        if 'showIf' in it:
            h = owned.get(it['showIf']['slot']); nt = it['showIf'].get('not')
            if not (h != nt if nt else not h): continue
        if 'slot' not in it: out.append(it); continue
        h = owned.get(it['slot']); alt = (it.get('alts') or {}).get(h) if h else None
        if not alt: continue
        it2 = dict(it)
        if isinstance(alt, str): it2['asset'] = alt
        else: it2.update({k: v for k, v in alt.items()})
        out.append(it2)
    return out

def check(r, items, man, tag=''):
    c = r['camera']; ok = True; pos = {}; msgs = []
    for it in items:
        a = man.get(it['asset'])
        if not a: msgs.append(f'EKSİK asset {it["asset"]}'); ok = False; continue
        if 'z' in it and 'x' in it and a.get('footprint'):
            w, d = a['footprint']; cx = it['x'] + (0.5 - a['anchor'][0]) * a['cmW']
            pos[it['id']] = (cx - w / 2, cx + w / 2, it['z'] - d, it['z'])
        if 'z' in it and 'x' in it:
            x, y = proj(c, it['x'], it['z']); s_ = c['s0'] / (1 - it['z'] / c['D'])
            wpx = a['cmW'] * s_; hpx = wpx * a['px'][1] / a['px'][0]
            vb = c.get('viewBox', [0, 0, 1024, 572])
            L = x - a['anchor'][0] * wpx; T = y - a['anchor'][1] * hpx
            if L < vb[0] - 2 or L + wpx > vb[0] + vb[2] + 2 or T < vb[1] - 2:
                msgs.append(f'KADRAJ dışına taşıyor: {it["id"]}'); ok = False
    ids = list(pos); allow = set(tuple(sorted(p)) for p in r.get('overlapOk', []))
    for i in range(len(ids)):
        for j in range(i + 1, len(ids)):
            A, B = pos[ids[i]], pos[ids[j]]; pair = tuple(sorted((ids[i], ids[j])))
            if A[0] < B[1] and B[0] < A[1] and A[2] < B[3] and B[2] < A[3]:
                if pair not in allow: msgs.append(f'ÇAKIŞMA: {ids[i]} {ids[j]}'); ok = False
            else:
                gap = max(B[0] - A[1], A[0] - B[1], B[2] - A[3], A[2] - B[3])
                if gap < 8 and pair not in allow: msgs.append(f'DAR GEÇİŞ ({gap:.0f} cm): {ids[i]} {ids[j]}')
    return ok, msgs

def cmd_kontrol(o):
    """Odanın bütün mobilya kombinasyonlarını (her slot: boş + her sahne alternatifi) dener."""
    import itertools
    r = room(o.oda); man = load(MAN)
    slots = {}
    for it in r['items']:
        if 'slot' in it: slots.setdefault(it['slot'], set()).update((it.get('alts') or {}).keys())
        if 'showIf' in it: slots.setdefault(it['showIf']['slot'], set())
    for f in r.get('floor', []):
        if f.get('slot'): slots.setdefault(f['slot'], set()).add(f['slot'] + '_var')
    names = sorted(slots); choices = [[None] + sorted(slots[n]) for n in names]
    total = bad = 0; seen = set()
    for combo in itertools.product(*choices):
        owned = {n: v for n, v in zip(names, combo) if v}
        ok, msgs = check(r, resolve(r, owned), man)
        total += 1
        if not ok: bad += 1
        for m in msgs:
            if (m, ok) not in seen: seen.add((m, ok)); print(('HATA ' if not ok else 'uyarı ') + m, '←', owned)
    print(f'kontrol {o.oda}: {total} kombinasyon, {bad} hatalı ->', 'GEÇTİ' if bad == 0 else 'KALDI'); sys.exit(0 if bad == 0 else 1)

p = argparse.ArgumentParser(); sp = p.add_subparsers(dest='c', required=True)
k = sp.add_parser('kes'); k.add_argument('girdi'); k.add_argument('id'); k.add_argument('--cm', type=float); k.add_argument('--oda', help='yerinde görselse odaya otomatik yerleştir'); k.add_argument('--bolge', help='x0,x1 ekran aralığı')
k.add_argument('--footprint'); k.add_argument('--flat', action='store_true', help='yuvarlak/düz taban: temas = alt-orta'); k.add_argument('--orta', action='store_true', help='ayakları tut ama temas = alt-orta'); k.add_argument('--view', default='room-front')
z = sp.add_parser('zemin'); [z.add_argument(n) for n in ('doku', 'oda', 'x0', 'x1', 'z0', 'z1', 'cikti')]
q = sp.add_parser('kamera'); q.add_argument('kabuk'); q.add_argument('--back'); q.add_argument('--backY'); q.add_argument('--left'); q.add_argument('--right'); q.add_argument('--wall-cm', dest='wall_cm')
y = sp.add_parser('yer'); [y.add_argument(n) for n in ('oda', 'sx', 'sy')]
t = sp.add_parser('kontrol'); t.add_argument('oda')
o = p.parse_args(); {'kes': cmd_kes, 'zemin': cmd_zemin, 'kamera': cmd_kamera, 'kontrol': cmd_kontrol, 'yer': cmd_yer}[o.c](o)
