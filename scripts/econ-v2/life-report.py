"""V2.1 task 8: tables from scripts/econ-v2/life-sim.ts shards.

python3 -I scripts/econ-v2/life-report.py <outDir> [<beforeDir>]   -> markdown on stdout
python3 -I scripts/econ-v2/life-report.py compact <afterDir> <beforeDir>   -> before -> after, side by side
With a before dir, every table shows before -> after (same seeds; only dynasties present in both are kept).
"""
import glob, json, os, statistics, sys
from collections import defaultdict

TL = None  # money is printed in local currency (game money x rate)


def load(d):
    out = {}
    for f in glob.glob(os.path.join(d, '*.jsonl')):
        for l in open(f):
            l = l.strip()
            if not l:
                continue
            try:
                x = json.loads(l)
            except Exception:
                continue
            out[(x['country'], x['mode'], x['route'], x['style'], x['klass'], x['idx'])] = x
    return out


def q(v, p):
    if not v:
        return None
    v = sorted(v)
    k = (len(v) - 1) * p
    lo = int(k)
    hi = min(lo + 1, len(v) - 1)
    return v[lo] + (v[hi] - v[lo]) * (k - lo)


def mn(v):
    return f"{v / 1e6:.2f}" if v is not None else '–'


def pct(a, b):
    return f"{100 * a / b:.0f}% ({a}/{b})" if b else '–'


def life_stats(lives):
    n = len(lives)
    r = lambda f: sum(1 for l in lives if f(l))
    nw = [l['endNW'] * l['rate'] for l in lives]
    ep = [l for l in lives if (l.get('insolvEpisodes') or 0) > 0]
    return {
        'n': n,
        'negCash': r(lambda l: (l['negCashYears'] or 0) > 0),
        'negCash5': r(lambda l: (l['negCashYears'] or 0) >= 5),
        'endNegCash': r(lambda l: l['endCash'] < 0),
        'endNegNW': r(lambda l: l['endNW'] < 0),
        'insolv': r(lambda l: (l.get('engInsolvYears') or 0) > 0),
        'bankrupt': r(lambda l: (l.get('bankruptcies') or 0) > 0),
        'ep': len(ep),
        'rec': sum(1 for l in ep if (l.get('insolvRecovered') or 0) > 0),
        'cut': r(lambda l: bool(l['x'].get('cutBy'))),
        'nw': nw,
    }


def fam_stats(lives):
    n = len(lives)
    r = lambda f: sum(1 for l in lives if f(l))
    adult = [l for l in lives if l['ageEnd'] >= 46]
    na = len(adult)
    ra = lambda f: sum(1 for l in adult if f(l))
    return {
        'n': n, 'na': na,
        'partner': ra(lambda l: l['x']['firstPartner'] is not None and l['x']['firstPartner'] <= 45),
        'married': ra(lambda l: l['x']['firstMarried'] is not None and l['x']['firstMarried'] <= 45),
        'kid45': ra(lambda l: l['x']['kidsAt45'] > 0),
        'kids': r(lambda l: l['x']['kidsBorn'] + l['x']['kidsAdopted'] > 0),
        'adopted': r(lambda l: l['x']['kidsAdopted'] > 0),
        'single': r(lambda l: l['x']['singleByChoice']),
        'hap': statistics.mean([l['x']['hap2045'] for l in adult]) if adult else None,
        'neg2045': sum(l['x']['negCash2045'] for l in adult) / max(1, sum(l['x']['years2045'] for l in adult)),
        'partnerYrs': sum(l['x']['partnerYears2045'] for l in adult) / max(1, sum(l['x']['years2045'] for l in adult)),
        'breakups': statistics.mean([l['x']['breakups'] for l in adult]) if adult else None,
        'firstPartnerMed': q([l['x']['firstPartner'] for l in adult if l['x']['firstPartner'] is not None], 0.5),
        'early': r(lambda l: l['ageEnd'] < 46),
    }


def lavish_table(data, title, keyf, rowsf=lambda d: d['lives']):
    groups = defaultdict(list)
    for d in data.values():
        for l in rowsf(d):
            groups[keyf(d, l)].append(l)
    print(f"\n### {title}\n")
    print('| grup | hayat n | eksi nakit gören | ≥5 yıl eksi nakit | eksi nakitle ölen | eksi net servetle ölen | ödeme güçlüğü (motor) | kişisel iflas | ödeme güçlüğü dönemi → toparlanan | standardı düşüren | son net servet medyan / P10 / P90 / P99 (Mn) |')
    print('|---|---|---|---|---|---|---|---|---|---|---|')
    for k in sorted(groups):
        s = life_stats(groups[k])
        print(f"| {' · '.join(k)} | {s['n']} | {pct(s['negCash'], s['n'])} | {pct(s['negCash5'], s['n'])} | {pct(s['endNegCash'], s['n'])} | {pct(s['endNegNW'], s['n'])} | {pct(s['insolv'], s['n'])} | {pct(s['bankrupt'], s['n'])} | {pct(s['rec'], s['ep'])} | {pct(s['cut'], s['n'])} | {mn(q(s['nw'], .5))} / {mn(q(s['nw'], .1))} / {mn(q(s['nw'], .9))} / {mn(q(s['nw'], .99))} |")


def family_table(data, title, keyf):
    groups = defaultdict(list)
    dyn = defaultdict(list)
    for d in data.values():
        k = keyf(d)
        groups[k] += d['lives']
        dyn[k].append(d)
    print(f"\n### {title}\n")
    print('| grup | soy n | varissiz biten soy | hayat n (46+ yaşayan) | 45’e kadar sevgili | 45’e kadar evlenen | 45’te çocuğu olan | hayatta çocuğu olan (tümü) | evlat edinen | bekârlığı seçen | 20–45 mutluluk ort. | 20–45 eksi nakit yılı | 20–45 ilişkide geçen yıl | ilk sevgili yaşı medyan | 46’dan önce ölen |')
    print('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')
    for k in sorted(groups):
        s = fam_stats(groups[k])
        nd = len(dyn[k])
        nh = sum(1 for d in dyn[k] if d['lineageEnd'] == 'no_heir')
        hap = f"{s['hap']:.0f}" if s['hap'] is not None else '–'
        fp = f"{s['firstPartnerMed']:.0f}" if s['firstPartnerMed'] is not None else '–'
        print(f"| {' · '.join(k)} | {nd} | {pct(nh, nd)} | {s['na']} | {pct(s['partner'], s['na'])} | {pct(s['married'], s['na'])} | {pct(s['kid45'], s['na'])} | {pct(s['kids'], s['n'])} | {pct(s['adopted'], s['n'])} | {pct(s['single'], s['n'])} | {hap} | {100 * s['neg2045']:.0f}% | {100 * s['partnerYrs']:.0f}% | {fp} | {pct(s['early'], s['n'])} |")


def rich_heirs(data, title):
    """Heirs who inherited at least 10 years of living costs: how many lost half of it (or all) by the end of their life."""
    groups = defaultdict(lambda: [0, 0, 0])
    for d in data.values():
        for l in d['lives']:
            if l['gen'] < 2:
                continue
            inh = l.get('inheritance') or 0
            if inh < 10 * l['col']:
                continue
            g = groups[(d['mode'], d['style'])]
            g[0] += 1
            start = (l.get('startNW') or 0)
            if l['endNW'] < 0.5 * start:
                g[1] += 1
            if l['endNW'] < 0:
                g[2] += 1
    print(f"\n### {title}\n")
    print('| mod · tarz | ≥10 yıllık gider devralan varis n | ölürken başladığının yarısından azı kalan | net borçla ölen |')
    print('|---|---|---|---|')
    for k in sorted(groups):
        n, h, z = groups[k]
        print(f"| {' · '.join(k)} | {n} | {pct(h, n)} | {pct(z, n)} |")


def compact(before, after):
    """One table per question, before -> after side by side (same dynasties)."""
    def groups(data, keyf, gen1=False):
        g = defaultdict(list)
        for d in data.values():
            for l in d['lives']:
                if gen1 and l['gen'] != 1:
                    continue
                g[keyf(d)].append(l)
        return g
    ar = lambda a, b: f"{a} → {b}"
    for title, keyf, gen1 in [
        ('Borç ve iflas · tarz (tüm meslek, mod, kuşak)', lambda d: (d['style'],), False),
        ('Borç ve iflas · tarz · sınıf (yalnız 1. kuşak: sınıf yalnız onun başlangıcı)', lambda d: (d['style'], d['klass']), True),
        ('Borç ve iflas · mod · meslek · tarz (tüm kuşaklar)', lambda d: (d['mode'], d['route'], d['style']), False),
    ]:
        gb, ga = groups(before, keyf, gen1), groups(after, keyf, gen1)
        print(f"\n### {title}\n")
        print('| grup | hayat n (önce → sonra) | eksi nakit gören | ≥5 yıl eksi nakit | eksi net servetle ölen | ödeme güçlüğü | kişisel iflas | ödeme güçlüğünden toparlanan | standardı düşüren (sonra) | son net servet medyanı (Mn) | P10 | P90 |')
        print('|---|---|---|---|---|---|---|---|---|---|---|---|')
        for k in sorted(set(gb) | set(ga)):
            b, a = life_stats(gb.get(k, [])), life_stats(ga.get(k, []))
            p = lambda s, key: f"{100 * s[key] / s['n']:.0f}%" if s['n'] else '–'
            r = lambda s: f"{100 * s['rec'] / s['ep']:.0f}%" if s['ep'] else '–'
            print(f"| {' · '.join(k)} | {ar(b['n'], a['n'])} | {ar(p(b, 'negCash'), p(a, 'negCash'))} | {ar(p(b, 'negCash5'), p(a, 'negCash5'))} | {ar(p(b, 'endNegNW'), p(a, 'endNegNW'))} | {ar(p(b, 'insolv'), p(a, 'insolv'))} | {ar(p(b, 'bankrupt'), p(a, 'bankrupt'))} | {ar(r(b), r(a))} | {p(a, 'cut')} | {ar(mn(q(b['nw'], .5)), mn(q(a['nw'], .5)))} | {ar(mn(q(b['nw'], .1)), mn(q(a['nw'], .1)))} | {ar(mn(q(b['nw'], .9)), mn(q(a['nw'], .9)))} |")
    for title, keyf in [('Aile · mod · meslek', lambda d: (d['mode'], d['route'])), ('Aile · meslek · sınıf', lambda d: (d['route'], d['klass'])), ('Aile · meslek · tarz', lambda d: (d['route'], d['style']))]:
        print(f"\n### {title}\n")
        print('| grup | soy n | varissiz biten soy | 45’e kadar evlenen (46+ yaşayan) | 45’te çocuğu olan | hayatta çocuğu olan | evlat edinen | 3+ çocuklu | 20–45 mutluluk | 20–45 eksi nakit yılı |')
        print('|---|---|---|---|---|---|---|---|---|---|')
        keys = sorted({keyf(d) for d in after.values()})
        for k in keys:
            row = []
            for data in (before, after):
                ds = [d for d in data.values() if keyf(d) == k]
                lives = [l for d in ds for l in d['lives']]
                s = fam_stats(lives)
                big = sum(1 for l in lives if l['x']['kidsBorn'] + l['x']['kidsAdopted'] >= 3)
                row.append((len(ds), sum(1 for d in ds if d['lineageEnd'] == 'no_heir'), s, big, len(lives)))
            (nb, hb, sb, bb, lb), (na, ha, sa, ba, la) = row
            pp = lambda x, n: f"{100 * x / n:.0f}%" if n else '–'
            print(f"| {' · '.join(k)} | {nb} | {ar(pp(hb, nb) + f' ({hb})', pp(ha, na) + f' ({ha})')} | {ar(pp(sb['married'], sb['na']), pp(sa['married'], sa['na']))} | {ar(pp(sb['kid45'], sb['na']), pp(sa['kid45'], sa['na']))} | {ar(pp(sb['kids'], sb['n']), pp(sa['kids'], sa['n']))} | {ar(pp(sb['adopted'], sb['n']), pp(sa['adopted'], sa['n']))} | {ar(pp(bb, lb), pp(ba, la))} | {sb['hap']:.0f} → {sa['hap']:.0f} | {100 * sb['neg2045']:.0f}% → {100 * sa['neg2045']:.0f}% |")


def main():
    if sys.argv[1] == 'compact':
        a, b = load(sys.argv[2]), load(sys.argv[3])
        both = set(a) & set(b)
        print(f"Eşleştirilmiş soy: {len(both)} (yalnız iki sürümde de oynanan aynı tohumlar)")
        compact({k: b[k] for k in both}, {k: a[k] for k in both})
        return
    after = load(sys.argv[1])
    before = load(sys.argv[2]) if len(sys.argv) > 2 else None
    runs = [('sonra', after)]
    if before is not None:
        both = set(after) & set(before)
        runs = [('önce (24139c5)', {k: before[k] for k in both}), ('sonra', {k: after[k] for k in both})]
    for name, data in runs:
        print(f"\n## {name}: {len(data)} soy\n")
        lavish_table(data, f'{name} · borç ve iflas: mod · meslek · tarz · sınıf (sınıf yalnız 1. kuşak)', lambda d, l: (d['mode'], d['route'], d['style'], d['klass']), lambda d: [l for l in d['lives'] if l['gen'] == 1])
        lavish_table(data, f'{name} · borç ve iflas: mod · meslek · tarz (tüm kuşaklar)', lambda d, l: (d['mode'], d['route'], d['style']))
        lavish_table(data, f'{name} · borç ve iflas: tarz (tüm meslekler, tüm kuşaklar)', lambda d, l: (d['style'],))
        rich_heirs(data, f'{name} · zengin varis')
        family_table(data, f'{name} · aile: mod · meslek', lambda d: (d['mode'], d['route']))
        family_table(data, f'{name} · aile: meslek · sınıf', lambda d: (d['route'], d['klass']))
        family_table(data, f'{name} · aile: meslek · tarz', lambda d: (d['route'], d['style']))


main()
