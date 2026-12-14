"""Career art automated asset check (run before showing any candidate; results go next to the images).

usage: python3 scripts/careers/check.py file.webp [...]
Checks each runtime picture against the technical standard (scripts/careers/README.md):
  size      192x192 RGBA, at most 16 KB
  corners   fully transparent
  margin    object bbox keeps >= 5% free on every side
  weight    alpha coverage 30-55% (approved heirlooms: 41-46%)
  fringe    edge pixels left over from the grey generation background (light neutral grey) <= 6%
  remnant   opaque flat-grey background pixels <= 0.5%
  contrast  object vs the night theme (#1B1446) and the light theme (#FFF4EC): WCAG ratio, fail below 1.7, warn below 2.0
  read32    silhouette at 32 px still covers >= 20% of the square (it does not shrink to a few specks)
What it cannot judge (recognisability, style match) is left to the art review and said so in the report.
"""
import os
import sys
from PIL import Image

NIGHT, CREAM = (0x1B, 0x14, 0x46), (0xFF, 0xF4, 0xEC)


def lum(c):
    def ch(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = c
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def ratio(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def greyish(r, g, b):
    return abs(r - g) < 10 and abs(g - b) < 10 and 165 < (r + g + b) / 3 < 235


def check(path):
    im = Image.open(path).convert('RGBA')
    W, H = im.size
    px = im.load()
    out = {'file': os.path.basename(path), 'kb': round(os.path.getsize(path) / 1024, 1)}
    fails, warns = [], []
    if (W, H) != (192, 192):
        fails.append(f'size {W}x{H}')
    if out['kb'] > 16:
        fails.append(f'{out["kb"]} KB > 16')
    if any(px[x, y][3] for x, y in ((0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1))):
        fails.append('corners not transparent')
    a = im.getchannel('A')
    bb = a.point(lambda v: 255 if v > 24 else 0).getbbox()
    margin = min(bb[0], bb[1], W - bb[2], H - bb[3]) / W
    out['margin'] = f'{margin:.0%}'
    if margin < 0.05:
        fails.append(f'margin {margin:.0%} < 5%')
    alpha = list(a.tobytes())
    cov = sum(1 for v in alpha if v > 128) / (W * H)
    out['weight'] = f'{cov:.0%}'
    if not 0.30 <= cov <= 0.55:
        fails.append(f'coverage {cov:.0%} outside 30-55%')
    edge = [(x, y) for y in range(H) for x in range(W) if 24 < px[x, y][3] < 230]
    fr = sum(1 for x, y in edge if greyish(*px[x, y][:3])) / max(1, len(edge))
    out['fringe'] = f'{fr:.1%}'
    if fr > 0.06:
        fails.append(f'grey fringe {fr:.1%}')
    opaque = [(x, y) for y in range(H) for x in range(W) if px[x, y][3] >= 230]
    rem = sum(1 for x, y in opaque if greyish(*px[x, y][:3]) and abs(px[x, y][0] - 200) < 8) / max(1, len(opaque))
    out['remnant'] = f'{rem:.1%}'
    if rem > 0.005:
        warns.append(f'flat grey {rem:.1%} (check by eye: may be real metal)')
    n = len(opaque)
    mean = tuple(sum(px[x, y][i] for x, y in opaque) / n for i in range(3))
    cn, cc = ratio(mean, NIGHT), ratio(mean, CREAM)
    out['contrast'] = f'{cn:.1f} / {cc:.1f}'
    # Doruk 2026-12-10: the navy safety cap (1.5) got lost on the night theme -> below 1.7 is a fail, below 2.0 a warn.
    if min(cn, cc) < 1.7:
        fails.append(f'contrast {min(cn, cc):.1f} on {"night" if cn < cc else "light"} theme < 1.7 (lift darks from the master)')
    elif min(cn, cc) < 2.0:
        warns.append(f'low mean contrast on {"night" if cn < cc else "light"} theme ({min(cn, cc):.1f}); relies on rim light/edges')
    s32 = im.resize((32, 32), Image.LANCZOS).getchannel('A')
    r32 = sum(1 for v in s32.tobytes() if v > 128) / (32 * 32)
    out['read32'] = f'{r32:.0%}'
    if r32 < 0.20:
        fails.append(f'32px silhouette {r32:.0%} < 20%')
    out['result'] = 'FAIL: ' + '; '.join(fails) if fails else ('PASS' + (' (warn: ' + '; '.join(warns) + ')' if warns else ''))
    return out, not fails


ok_all = True
rows = []
for f in sys.argv[1:]:
    r, ok = check(f)
    ok_all &= ok
    rows.append(r)
cols = ['file', 'kb', 'margin', 'weight', 'fringe', 'remnant', 'contrast', 'read32', 'result']
print('| ' + ' | '.join(cols) + ' |')
print('|' + '---|' * len(cols))
for r in rows:
    print('| ' + ' | '.join(str(r[c]) for c in cols) + ' |')
print(f'\n{sum(1 for r in rows if r["result"].startswith("PASS"))}/{len(rows)} passed')
sys.exit(0 if ok_all else 1)
