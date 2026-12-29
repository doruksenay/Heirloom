/**
 * Economy V2 "things": a small dynasty before/after (same seeds). Play the same matrix on both trees with the matrix
 * sim (scripts/econ-v2/sim.ts), then compare the last generation here:
 *
 *   SEEDS=8 ROUTES=barista,teacher,doctor,farmer,unemployed,smallbiz STYLES=frugal,normal,lavish CLASSES=middle \
 *     MODES=real COUNTRIES=tr npx vite-node scripts/econ-v2/sim.ts run /tmp/things-dyn-<before|after>
 *   npx vite-node scripts/econ-v2/things-dynasty.ts <before dir> <after dir> [out.md]
 *
 * Per side: dynasties present on both sides only; the last generation each reached (gen 10 for a complete lineage);
 * median / P90 / P99 / max net worth at the end of that life in TL (game money × currency rate), the share of all net
 * worth that is things, and the richest families with their things.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface Row { route: string; style: string; seed: number; idx: number; gen: number; endNW: number; thingsValue: number; homeEquity: number; rate: number }
interface Dyn { route: string; style: string; seed: number; idx: number; country: string; mode: string; rows: Row[] }

const [beforeDir, afterDir, out = '/mnt/project-files/ekonomi-v2-2026-12-15/esya/things-dynasty.md'] = process.argv.slice(2);
const load = (dir: string) => {
  const m = new Map<string, Dyn>();
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.jsonl')))
    for (const line of readFileSync(join(dir, f), 'utf8').split('\n'))
      if (line.trim()) {
        const d = JSON.parse(line) as Dyn;
        m.set(`${d.country}|${d.mode}|${d.route}|${d.style}|${d.idx}`, d);
      }
  return m;
};
const before = load(beforeDir);
const after = load(afterDir);
const keys = [...before.keys()].filter((k) => after.has(k)).sort();
const q = (xs: number[], p: number) => {
  const s = xs.slice().sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0;
};
const tl = (x: number) => {
  const a = Math.abs(x);
  const s = a >= 1e9 ? `${(a / 1e9).toFixed(2)} mr` : a >= 1e6 ? `${(a / 1e6).toFixed(2)} mn` : a >= 1e3 ? `${(a / 1e3).toFixed(0)} bin` : a.toFixed(0);
  return (x < 0 ? '−' : '') + s;
};

const md: string[] = [
  '# Hanedan önce/sonra (eşya değerlemesi)',
  '',
  `Önce = econ-v2/integration f32bb5c, sonra = econ-v2/things. Aynı tohumlar, ${keys.length} hanedan (TR, orta sınıf, gerçek mod; ` +
    'barista, öğretmen, doktor, çiftçi, işsiz, küçük işletme × tutumlu/normal/savurgan × 8 tohum). Son kuşak = hanedanın ulaştığı son kuşak (tamamlanan soylarda 10). Net servet hayatın sonunda, TL.',
  '',
];
type Pick = (d: Dyn) => Row | undefined;
const lastGen: Pick = (d) => d.rows[d.rows.length - 1];
const gen10: Pick = (d) => d.rows.find((r) => r.gen === 10);
for (const [label, pick] of [['10. kuşak (yalnız 10. kuşağa ulaşanlar)', gen10], ['son kuşak (bütün hanedanlar)', lastGen]] as const) {
  md.push(`## ${label}`, '', '| | hanedan | medyan | P90 | P99 | en yüksek | eşya payı (toplam eşya / toplam net servet) | eşya medyanı | eşyası 1 Mn TL üstü |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const [side, map] of [['önce', before], ['sonra', after]] as const) {
    const rows = keys.map((k) => pick(map.get(k)!)).filter((r): r is Row => !!r);
    const nw = rows.map((r) => r.endNW * r.rate);
    const things = rows.map((r) => r.thingsValue * r.rate);
    const totalNW = nw.reduce((t, x) => t + Math.max(0, x), 0);
    const totalThings = things.reduce((t, x) => t + x, 0);
    md.push(`| ${side} | ${rows.length} | ${tl(q(nw, 0.5))} | ${tl(q(nw, 0.9))} | ${tl(q(nw, 0.99))} | ${tl(Math.max(...nw))} | %${((totalThings / totalNW) * 100).toFixed(1)} | ${tl(q(things, 0.5))} | ${things.filter((x) => x > 1e6).length} |`);
  }
  md.push('');
}
// per route, gen 10
md.push('## Rota bazında 10. kuşak medyanı (önce → sonra)', '', '| rota | tarz | n | medyan önce | medyan sonra | P90 önce | P90 sonra | eşya payı önce | eşya payı sonra |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
const groups = new Map<string, string[]>();
for (const k of keys) {
  const d = before.get(k)!;
  const g = `${d.route}|${d.style}`;
  groups.set(g, [...(groups.get(g) ?? []), k]);
}
for (const [g, ks] of [...groups].sort()) {
  const side = (map: Map<string, Dyn>) => {
    const rows = ks.map((k) => gen10(map.get(k)!)).filter((r): r is Row => !!r);
    const nw = rows.map((r) => r.endNW * r.rate);
    const th = rows.reduce((t, r) => t + r.thingsValue * r.rate, 0);
    const tot = nw.reduce((t, x) => t + Math.max(0, x), 0);
    return { n: rows.length, med: q(nw, 0.5), p90: q(nw, 0.9), share: tot > 0 ? th / tot : 0 };
  };
  const b = side(before);
  const a = side(after);
  const [route, style] = g.split('|');
  md.push(`| ${route} | ${style} | ${b.n}/${a.n} | ${tl(b.med)} | ${tl(a.med)} | ${tl(b.p90)} | ${tl(a.p90)} | %${(b.share * 100).toFixed(1)} | %${(a.share * 100).toFixed(1)} |`);
}
md.push('');
// richest five before, and the same families after
md.push('## Önce en zengin 5 aile (son kuşak) ve aynı aileler sonra', '', '| aile | önce net servet | önce eşya | sonra net servet | sonra eşya |', '| --- | --- | --- | --- | --- |');
const top = keys.map((k) => ({ k, r: lastGen(before.get(k)!)! })).sort((x, y) => y.r.endNW - x.r.endNW).slice(0, 5);
for (const { k, r } of top) {
  const a = lastGen(after.get(k)!)!;
  md.push(`| ${k.split('|').slice(2).join(' / ')} (kuşak ${r.gen}/${a.gen}) | ${tl(r.endNW * r.rate)} | ${tl(r.thingsValue * r.rate)} | ${tl(a.endNW * a.rate)} | ${tl(a.thingsValue * a.rate)} |`);
}
md.push('', 'Not: iki ağaçta eşya değerleri farklı olduğu için eşya satışları, miras ve olay seçimleri de farklılaşabilir; aynı tohum aynı hayatı birebir oynamaz (değişiklik yalnız eşya değerinden yayılıyor).');
writeFileSync(out, md.join('\n') + '\n');
console.log(md.join('\n'));
