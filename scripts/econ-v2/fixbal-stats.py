"""Balance fix (denge-2) stats: owner vs salaried, loss years, gen-5/10 net worth, per route.
Usage: python3 -I fixbal-stats.py <jsonl or jsonl.gz> [...]   (env ROUTES=doctor,lawyer,... MODE=controlled COUNTRY=tr)"""
import gzip, json, os, sys, statistics as st

routes = os.environ.get('ROUTES', 'doctor,lawyer,smallbiz,mechanic,nurse').split(',')
mode = os.environ.get('MODE', 'controlled'); country = os.environ.get('COUNTRY', 'tr')
dyn = []
for f in sys.argv[1:]:
    op = gzip.open if f.endswith('.gz') else open
    with op(f, 'rt') as fh:
        for line in fh:
            if not line.strip(): continue
            try: d = json.loads(line)
            except Exception: continue
            if d['mode'] == mode and d['country'] == country and d['route'] in routes: dyn.append(d)

def q(xs, p):
    xs = sorted(xs)
    if not xs: return float('nan')
    k = (len(xs) - 1) * p; i = int(k); j = min(i + 1, len(xs) - 1)
    return xs[i] + (xs[j] - xs[i]) * (k - i)
M = lambda x: f"{x/1e6:.2f}"
print(f"| route | dyn | lives | owner % | biz yrs | loss yrs % | owner TL/biz-yr | salaried TL/job-yr | gen5 P10/med/P90 (Mn TL) | gen10 P10/med/P90 (Mn TL) |")
print("|---|---:|---:|---:|---:|---:|---:|---:|---|---|")
for r in routes:
    ds = [d for d in dyn if d['route'] == r]
    rows = [x for d in ds for x in d['rows']]
    if not rows: continue
    owners = [x for x in rows if x['bizYears'] > 0]
    sal = [x for x in rows if x['bizYears'] == 0 and x['jobYears'] > 0]
    by = sum(x['bizYears'] for x in rows); bl = sum(x['bizLossYears'] for x in rows)
    rate = rows[0]['rate']
    own_inc = sum(x['cats'].get('companyDistribution', 0) for x in owners) / max(1, sum(x['bizYears'] for x in owners)) * rate
    sal_inc = sum(x['cats'].get('pay', 0) for x in sal) / max(1, sum(x['jobYears'] for x in sal)) * rate
    def g(n):
        v = [x['endNW'] * x['rate'] for d in ds for x in d['rows'] if x['gen'] == n]
        return f"{M(q(v,.1))} / {M(q(v,.5))} / {M(q(v,.9))} (n={len(v)})" if v else '-'
    print(f"| {r} | {len(ds)} | {len(rows)} | {100*len(owners)/len(rows):.0f} | {by} | {100*bl/max(1,by):.1f} | {own_inc/1e3:,.0f}K | {sal_inc/1e3:,.0f}K | {g(5)} | {g(10)} |")
