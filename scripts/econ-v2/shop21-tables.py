"""V2.1 task 4: markdown tables from scripts/econ-v2/shop21-paired.ts output (gpt-testi-<job>-<label>-<scenario>.json).

Usage: python3 -I scripts/econ-v2/shop21-tables.py <dir> <job: firin|tamir> <scenario> <label1,label2,...>
"""
import json, sys, os

d, job, sc, labels = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4].split(',')
NAMES = {'maas': 'maaşlı ustabaşı', 'maas_yan': 'maaş + yan işletme', 'borclu': 'borçla satın alma', 'sahip': 'kendi fırını/tamirhanesi (GPT)',
         'yedek': 'kârı kasada tut', 'ortak': 'ortak dükkân', 'pasif': 'kendi dükkânı, yönetimsiz', 'iyi': 'iyi yönetilen', 'kotu': 'kötü yönetilen (personel kesik, düşük fiyat)',
         'yan_buyu': 'maaş + büyüyen yan işletme'}
M = lambda n: f"{n / 1e6:.2f}".replace('.', ',')
data = {}
for l in labels:
    f = os.path.join(d, f'gpt-testi-{job}-{l}-{sc}.json')
    if os.path.exists(f):
        data[l] = {r['route']: r for r in json.load(open(f))['summary']}
routes = []
for l in labels:
    for r in data.get(l, {}):
        if r not in routes:
            routes.append(r)
print('| Rota | Sürüm | n | Medyan | Ortalama | P10 | P90 | P99 | Maaşlıyı geçen |')
print('|---|---|---:|---:|---:|---:|---:|---:|---:|')
for r in routes:
    for l in labels:
        s = data.get(l, {}).get(r)
        if not s:
            continue
        print(f"| {NAMES.get(r, r)} | {l} | {s['n']} | {M(s['med'])} | {M(s['mean'])} | {M(s['p10'])} | {M(s['p90'])} | {M(s['p99'])} | {s['wins_vs_maas']} |")
print()
print('Para nereden (son sürüm; 10 yıl, medyanlar, Mn TL):')
print()
print('| Rota | Eve giden 10 yıl (medyan / ortalama) | 10. yıl işletme değeri (sahip payı) | Başlangıçta işletme değeri | 10. yılda kapatılsa eline geçen | Hane nakdi | Zararlı yıl ort. | Hanesi eksiye düşen | Büyüyen |')
print('|---|---:|---:|---:|---:|---:|---:|---:|---:|')
last = labels[-1]
for r in routes:
    s = data.get(last, {}).get(r)
    if not s:
        continue
    print(f"| {NAMES.get(r, r)} | {M(s['paidHome_med'])} / {M(s['paidHome_mean'])} | {M(s['bizEquity_med'])} | {M(s['startEq_med']) if 'startEq_med' in s else '–'} | {M(s['liq_med']) if 'liq_med' in s else '–'} | {M(s['money_med'])} | {str(s['lossYears']).replace('.', ',')} | {s['personalNeg']}/{s['n']} | {s.get('level3', 0)} |")
