#!/usr/bin/env python3
"""Tables for scripts/econ-v2/house-buyrent.ts output (Turkish markdown).

python3 -I scripts/econ-v2/house-buyrent-report.py LABEL=file.jsonl [LABEL=file.jsonl ...] > tables.md
"""
import json, sys, statistics as st

def load(path):
    rows = {}  # resumed/parallel runs may append the same key twice; results are deterministic
    for l in open(path):
        if l.strip():
            r = json.loads(l)
            rows[r['key']] = r
    return list(rows.values())

def pct(xs, q):
    if not xs: return 0
    a = sorted(xs)
    return a[min(len(a) - 1, int(q * len(a)))]

def m(x):
    return f"{x/1e6:.2f}"

def stats(xs):
    if not xs: return "0 | - | - | - | - | -"
    return f"{len(xs)} | {m(pct(xs,.5))} | {m(st.mean(xs))} | {m(pct(xs,.1))} | {m(pct(xs,.9))} | {m(pct(xs,.99))}"

AGES = [30, 35, 45, 55]
import os
FEE = 0.03
FEE_LABELS = set(os.environ.get('FEE_LABELS', '').split(','))
HZ = {30: 5, 35: 10, 45: 20, 55: 30}
STR = ['rent', 'm25', 'm30', 'm35', 'cash']
STR_TR = {'rent': 'hep kira', 'm25': 'kredi 25', 'm30': 'kredi 30', 'm35': 'kredi 35', 'cash': 'peşin (birikince)'}

def snap(r, age):
    for s in r['snaps']:
        if s['age'] == age: return s
    return None

def main():
    sets = []
    for a in sys.argv[1:]:
        lab, path = a.split('=', 1)
        sets.append((lab, load(path)))
    print("## Net servet (Mn TL) — n | medyan | ortalama | P10 | P90 | P99\n")
    for lab, rows in sets:
        print(f"### {lab}\n")
        print("| yıl (yaş) | strateji | n | medyan | ortalama | P10 | P90 | P99 |")
        print("|---|---|---|---|---|---|---|---|")
        for age in AGES:
            for sname in STR:
                xs = [snap(r, age)['nw'] for r in rows if r['strat'] == sname and snap(r, age)]
                if xs: print(f"| {HZ[age]} ({age}) | {STR_TR[sname]} | {stats(xs)} |")
        print()
    print("## Eşleştirilmiş fark: strateji − hep kira (aynı meslek, aynı tohum), Mn TL\n")
    print("Satışta: ev bugün %5 satış masrafıyla satılsaydı (tasfiye değeri) aynı karşılaştırma.\n")
    print("| sürüm | yıl | strateji | çift n | medyan fark | ortalama | P10 | P90 | kiradan iyi % | ev sahibi % | satışta medyan fark | satışta kiradan iyi % |")
    print("|---|---|---|---|---|---|---|---|---|---|---|---|")
    for lab, rows in sets:
        base = {(r['job'], r['seed'], r['city'], r['tier'], r['style']): r for r in rows if r['strat'] == 'rent'}
        for age in AGES:
            for sname in STR[1:]:
                d = []; own = 0; dl = []
                for r in rows:
                    if r['strat'] != sname: continue
                    b = base.get((r['job'], r['seed'], r['city'], r['tier'], r['style']))
                    if not b: continue
                    s1, s0 = snap(r, age), snap(b, age)
                    if not s1 or not s0: continue
                    d.append(s1['nw'] - s0['nw']); own += s1['owned']
                    dl.append((s1['nw'] - 0.05 * s1['value']) - (s0['nw'] - 0.05 * s0['value']))
                if d:
                    win = sum(1 for x in d if x > 0) / len(d)
                    winl = sum(1 for x in dl if x > 0) / len(dl)
                    print(f"| {lab} | {HZ[age]} | {STR_TR[sname]} | {len(d)} | {m(pct(d,.5))} | {m(st.mean(d))} | {m(pct(d,.1))} | {m(pct(d,.9))} | {100*win:.1f} | {100*own/len(d):.0f} | {m(pct(dl,.5))} | {100*winl:.1f} |")
    print()
    print("## Kredili ev sahibi: nakdi eksi olan (yaş anında), kiracıyla karşılaştırma\n")
    print("| sürüm | yıl | grup | n | nakit < 0 % | nakit medyan (Mn) | eksi nakit yılı ort. |")
    print("|---|---|---|---|---|---|---|")
    for lab, rows in sets:
        for age in AGES:
            for grp, f in [('kredili sahip', lambda r, s: r['strat'] in ('m25', 'm30', 'm35') and s['owned'] and s['bought'] and s['payoff'] > 0),
                           ('kredisi bitmiş/peşin sahip', lambda r, s: s['owned'] and s['payoff'] == 0),
                           ('kiracı', lambda r, s: not s['owned'])]:
                ss = [snap(r, age) for r in rows if snap(r, age) and f(r, snap(r, age))]
                if ss:
                    neg = sum(1 for s in ss if s['cash'] < 0) / len(ss)
                    print(f"| {lab} | {HZ[age]} | {grp} | {len(ss)} | {100*neg:.1f} | {m(pct([s['cash'] for s in ss], .5))} | {st.mean(s['negCashYears'] for s in ss):.1f} |")
    print()
    print("## Ayrıştırma (ortalama, 25 yaşından itibaren birikimli, Mn TL)\n")
    print("| sürüm | yıl | strateji | n | kira ödenen | kredi faizi | anapara | bakım+vergi | borç faizi | yaşam tarzı | servet harcaması | ev değeri − alış | satış masrafı yok sayıldı |")
    print("|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for lab, rows in sets:
        for age in AGES:
            for sname in STR:
                ss = [snap(r, age) for r in rows if r['strat'] == sname and snap(r, age)]
                if not ss: continue
                own = [s for s in ss if s['owned'] and s['bought']]
                gain = st.mean(s['value'] - s['bought'] for s in own) if own else 0
                mean = lambda k: st.mean(s[k] for s in ss)
                print(f"| {lab} | {HZ[age]} | {STR_TR[sname]} | {len(ss)} | {m(mean('rent'))} | {m(mean('interestLoan'))} | {m(mean('principal'))} | {m(mean('upkeep'))} | {m(mean('debtInt'))} | {m(mean('lifestyle'))} | {m(mean('wealth'))} | {m(gain)} (n {len(own)}) | |")

    print()
    print("## Eşleştirilmiş ayrıştırma: strateji − hep kira, çift başına ortalama (Mn TL; + ev sahibinin lehine)\n")
    print("Kira tasarrufu = kiracının temel giderleri (kira + faturalar + çocuk) − stratejinin temel giderleri: ödenmeyen kira, eşin konut payı dahil. Faiz, bakım+vergi: stratejinin ödediği (eksi yazıldı). "
          "Değer farkı = bugünkü değer − alış fiyatı (alım masrafı hariç). Yaşam tarzı / servet harcaması farkı = kiracının bu kalemlere fazladan harcadığı "
          "(ev sahibinin taksit yüzünden daha az harcaması; NW'ye + yazar). Kalan: borç faizi, sosyal destek, olaylar.\n")
    print("| sürüm | yıl | strateji | çift n | kira tasarrufu | kredi faizi | bakım+vergi | değer farkı | alım masrafı | yaşam tarzı farkı | servet harcaması farkı | kalan | NW farkı |")
    print("|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for lab, rows in sets:
        base = {(r['job'], r['seed'], r['city'], r['tier'], r['style']): r for r in rows if r['strat'] == 'rent'}
        for age in AGES:
            for sname in STR[1:]:
                acc = []
                for r in rows:
                    if r['strat'] != sname: continue
                    b = base.get((r['job'], r['seed'], r['city'], r['tier'], r['style']))
                    if not b: continue
                    s1, s0 = snap(r, age), snap(b, age)
                    if not s1 or not s0: continue
                    vc = (s1['value'] - s1['bought']) if (s1['owned'] and s1['bought']) else 0
                    fee = -FEE * s1['bought'] if (lab in FEE_LABELS and s1['bought']) else 0
                    parts = [(s0['basics'] - s1['basics']) if 'basics' in s0 else (s0['rent'] - s1['rent']), -s1['interestLoan'], -s1['upkeep'], vc, fee, s0['lifestyle'] - s1['lifestyle'], s0['wealth'] - s1['wealth']]
                    nw = s1['nw'] - s0['nw']
                    acc.append(parts + [nw - sum(parts), nw])
                if acc:
                    mm = [st.mean(a[i] for a in acc) for i in range(9)]
                    print(f"| {lab} | {HZ[age]} | {STR_TR[sname]} | {len(acc)} | " + " | ".join(m(x) for x in mm) + " |")
    print()
    print("## Meslek bazında 10 ve 30 yıl: kredi 25 − hep kira, medyan fark (Mn) / kiradan iyi %\n")
    jobs = sorted({r['job'] for _, rows in sets for r in rows})
    print("| meslek | " + " | ".join(f"{lab} 10y | {lab} 30y" for lab, _ in sets) + " |")
    print("|---|" + "---|---|" * len(sets))
    for j in jobs:
        cells = []
        for lab, rows in sets:
            base = {(r['seed'], r['city'], r['tier'], r['style']): r for r in rows if r['strat'] == 'rent' and r['job'] == j}
            for age in (35, 55):
                d = []
                for r in rows:
                    if r['job'] != j or r['strat'] != 'm25': continue
                    b = base.get((r['seed'], r['city'], r['tier'], r['style']))
                    if b and snap(r, age) and snap(b, age): d.append(snap(r, age)['nw'] - snap(b, age)['nw'])
                cells.append(f"{m(pct(d,.5))} / {100*sum(1 for x in d if x>0)/max(1,len(d)):.0f}%" if d else "-")
        print(f"| {j} | " + " | ".join(cells) + " |")

main()
