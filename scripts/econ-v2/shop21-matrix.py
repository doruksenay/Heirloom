"""V2.1 task 4: before/after on the main matrix routes (engine simulation, scripts/econ-v2/sim.ts shards).

Usage: python3 -I scripts/econ-v2/shop21-matrix.py <before-dir> <after-dir> [out.md]
Per route and mode: lives, gen-10 (last generation) net worth median/mean/P10/P90/P99 in TL, all-lives death net worth,
business years, loss-year share, what the business paid home per business year (companyDistribution / bizYears),
the business value at death (bizValue), personal bankruptcies, liquidations, closures. Paired: dynasties present in
both runs (same route|mode|idx), how many end gen 10 richer after.
"""
import json, sys, glob, os

TL = 40


def load(d):
    out = {}
    for f in sorted(glob.glob(os.path.join(d, '*.jsonl'))):
        for line in open(f):
            line = line.strip()
            if not line:
                continue
            try:
                x = json.loads(line)
            except Exception:
                continue
            if x.get('seed', 0) == -1:
                continue
            out[(x['route'], x['mode'], x['style'], x['klass'], x['idx'])] = x
    return out


def q(xs, p):
    if not xs:
        return 0
    a = sorted(xs)
    return a[min(len(a) - 1, int(p * len(a)))]


def M(n):
    return f"{n / 1e6:.2f}"


def stats(dyn):
    rows = [r for d in dyn for r in d['rows']]
    last = [d['rows'][-1] for d in dyn if d['rows']]
    g10 = [d['rows'][-1]['endNW'] * TL for d in dyn if d['rows'] and d['rows'][-1]['gen'] >= 10]
    biz_years = sum(r.get('bizYears', 0) for r in rows)
    loss = sum(r.get('bizLossYears', 0) for r in rows)
    paid = sum(r['cats'].get('companyDistribution', 0) for r in rows) * TL
    capital = -sum(min(0, r['cats'].get('companyCapital', 0)) for r in rows) * TL
    bizv = [r['bizValue'] * TL for r in rows if r.get('bizValue')]
    death = [r['endNW'] * TL for r in rows]
    return dict(
        dyn=len(dyn), lives=len(rows), g10=len(g10),
        med=q(g10, .5), mean=sum(g10) / max(1, len(g10)), p10=q(g10, .1), p90=q(g10, .9), p99=q(g10, .99),
        death_med=q(death, .5),
        biz_years=biz_years, loss_share=loss / max(1, biz_years), paid_per_year=paid / max(1, biz_years), capital=capital,
        bizv_n=len(bizv), bizv_med=q(bizv, .5),
        bankrupt=sum(1 for r in rows if (r.get('bankruptcies') or 0) > 0),
        liq=sum(r.get('bizLiquidated') or 0 for r in rows), closed=sum(r.get('bizClosed') or 0 for r in rows), sold=sum(r.get('bizSold') or 0 for r in rows),
        famloan=sum(1 for r in rows if (r.get('bizFamilyLoan') or 0) > 0),
    )


def main():
    before, after = load(sys.argv[1]), load(sys.argv[2])
    out = sys.argv[3] if len(sys.argv) > 3 else None
    lines = []
    routes = sorted({k[0] for k in before} | {k[0] for k in after})
    modes = sorted({k[1] for k in before} | {k[1] for k in after})
    lines.append('| Rota | Mod | Sürüm | Hanedan | Hayat | 10. kuşak n | Medyan | Ortalama | P10 | P90 | P99 | İşletme yılı | Zararlı yıl | Eve giden / işletme yılı | Ölümde işletme değeri (n, medyan) | Kişisel iflaslı hayat | Tasfiye / kapanış / satış | Aile kredili hayat |')
    lines.append('|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|')
    paired_lines = []
    for r in routes:
        for m in modes:
            for lab, data in (('önce', before), ('sonra', after)):
                dyn = [v for k, v in data.items() if k[0] == r and k[1] == m]
                if not dyn:
                    continue
                s = stats(dyn)
                lines.append(f"| {r} | {m} | {lab} | {s['dyn']} | {s['lives']} | {s['g10']} | {M(s['med'])} | {M(s['mean'])} | {M(s['p10'])} | {M(s['p90'])} | {M(s['p99'])} | {s['biz_years']} | %{100 * s['loss_share']:.1f} | {s['paid_per_year'] / 1000:.0f}K | {s['bizv_n']}, {M(s['bizv_med'])} | {s['bankrupt']} | {s['liq']} / {s['closed']} / {s['sold']} | {s['famloan']} |")
            keys = [k for k in before if k[0] == r and k[1] == m and k in after]
            both = [(before[k]['rows'][-1]['endNW'], after[k]['rows'][-1]['endNW']) for k in keys if before[k]['rows'] and after[k]['rows'] and before[k]['rows'][-1]['gen'] >= 10 and after[k]['rows'][-1]['gen'] >= 10]
            if both:
                up = sum(1 for b, a in both if a > b)
                paired_lines.append(f"| {r} | {m} | {len(both)} | {up} | {M(q([b * TL for b, _ in both], .5))} | {M(q([a * TL for _, a in both], .5))} |")
    lines.append('')
    lines.append('Eşleştirilmiş (iki sürümde de 10. kuşağa ulaşan aynı hanedan):')
    lines.append('')
    lines.append('| Rota | Mod | n | Sonra daha zengin | Önce medyan | Sonra medyan |')
    lines.append('|---|---|---:|---:|---:|---:|')
    lines += paired_lines
    txt = '\n'.join(lines)
    print(txt)
    if out:
        open(out, 'w').write(txt + '\n')


main()
