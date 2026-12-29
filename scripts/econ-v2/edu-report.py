"""Economy V2.1 task 7: tables from scripts/econ-v2/edu-paths.ts runs (before/after, paired seeds).
Run: python3 -I scripts/econ-v2/edu-report.py before.json after.json out_dir"""
import json, sys, csv, os, statistics as S

def load(p):
    rows = []
    for f in p.split(','):
        rows += json.load(open(f))
    return rows

B, A, OUT = load(sys.argv[1]), load(sys.argv[2]), sys.argv[3]
MAJ = {'doctor': 'medicine', 'lawyer': 'law', 'teacher': 'education', 'engineer': 'engineering'}
def pct(rs, f): return 100 * sum(1 for r in rs if f(r)) / len(rs) if rs else float('nan')
def q(xs, p):
    xs = sorted(xs)
    if not xs: return float('nan')
    return xs[min(len(xs) - 1, int(p * len(xs)))]
def sband(x): return '<40' if x < 40 else '40-59' if x < 60 else '60-79' if x < 80 else '80+'
def pband(x): return 'dusuk' if x < 30000 else 'orta' if x < 55000 else 'yuksek'
alive = lambda r: r['died'] is None or r['died'] >= 30

out = []
def row(tag, rs_b, rs_a):
    m = lambda r: r['major'] == MAJ[r['target']]
    t = lambda r: r['targetAge'] is not None
    w = lambda r: r['job35'] == r['target']
    out.append([tag, len(rs_a), round(pct(rs_b, m), 1), round(pct(rs_a, m), 1), round(pct(rs_b, t), 1), round(pct(rs_a, t), 1), round(pct(rs_b, w), 1), round(pct(rs_a, w), 1)])

head = ['grup', 'n', 'bolum_once', 'bolum_sonra', 'hedef_is_once', 'hedef_is_sonra', '35te_hedefte_once', '35te_hedefte_sonra']
tgts = sorted({r['target'] for r in A}); pols = ['diligent', 'bot', 'bot2', 'neglect']
for t in tgts:
    for p in pols:
        f = lambda r: r['target'] == t and r['policy'] == p and alive(r)
        row(f'{t}|{p}', [r for r in B if f(r)], [r for r in A if f(r)])
for t in ['doctor', 'lawyer']:
    for p in ['diligent', 'bot2', 'neglect']:
        for b in ['<40', '40-59', '60-79', '80+']:
            f = lambda r: r['target'] == t and r['policy'] == p and alive(r) and sband(r['smarts0']) == b
            row(f'{t}|{p}|zeka0 {b}', [r for r in B if f(r)], [r for r in A if f(r)])
        for b in ['dusuk', 'orta', 'yuksek']:
            f = lambda r: r['target'] == t and r['policy'] == p and alive(r) and pband(r['parentsPay']) == b
            row(f'{t}|{p}|aile {b}', [r for r in B if f(r)], [r for r in A if f(r)])
os.makedirs(OUT, exist_ok=True)
with open(os.path.join(OUT, 'edu-oranlar.csv'), 'w', newline='') as fh:
    wr = csv.writer(fh); wr.writerow(head); wr.writerows(out)
for r in out: print(' | '.join(str(x) for x in r))
print()
print('YKS (ilk giris) ve en iyi puan, doktor hedefi: n, medyan, ortalama, P10, P90, P99')
stat = []
for p in pols:
    for tag, rs in (('once', B), ('sonra', A)):
        xs = [r['yks'][0] for r in rs if r['target'] == 'doctor' and r['policy'] == p and r['yks']]
        bs = [max(r['yks']) for r in rs if r['target'] == 'doctor' and r['policy'] == p and r['yks']]
        g = [r['grades17'] for r in rs if r['target'] == 'doctor' and r['policy'] == p and r['grades17'] is not None]
        sm = [r['smarts17'] for r in rs if r['target'] == 'doctor' and r['policy'] == p and r['smarts17']]
        line = [p, tag, len(xs), S.median(xs), round(S.mean(xs)), q(xs, .1), q(xs, .9), q(xs, .99), S.median(bs), q(bs, .9), S.median(g), S.median(sm)]
        stat.append(line); print(line)
with open(os.path.join(OUT, 'edu-yks-dagilim.csv'), 'w', newline='') as fh:
    wr = csv.writer(fh); wr.writerow(['politika', 'surum', 'n', 'yks1_medyan', 'yks1_ort', 'yks1_P10', 'yks1_P90', 'yks1_P99', 'eniyi_medyan', 'eniyi_P90', 'not17_medyan', 'zeka17_medyan']); wr.writerows(stat)
# how medicine was entered (state / vakif) and at which try
for tag, rs in (('once', B), ('sonra', A)):
    for p in ['diligent', 'bot2']:
        d = [r for r in rs if r['target'] == 'doctor' and r['policy'] == p and r['major'] == 'medicine']
        st = sum(1 for r in d if not r['vakif']); vk = sum(1 for r in d if r['vakif'])
        tries = [len(r['yks']) for r in d]
        print(tag, p, 'tip: devlet', st, 'vakif', vk, 'deneme medyan', S.median(tries) if tries else None, 'ilk denemede', sum(1 for x in tries if x == 1))
