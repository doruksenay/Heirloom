/**
 * Economy V2 matrix report. Reads the sim's shard files (JSON lines, one dynasty each) and writes:
 *   <out>/rows.csv          one row per generation (all fields), amounts in game money AND in local currency (_loc)
 *   <out>/dynasties.csv     one row per dynasty (lineage end, generations played)
 *   <out>/all.jsonl         merged dynasties
 *   <out>/tables.md         the tables (Turkish headings), mean / median / P10 / P90 / P99 apart
 *   <out>/series.json       per route × style × gen percentiles of net worth (for the charts)
 *
 *   npx vite-node scripts/econ-v2/report.ts <out> <shardDir> [<shardDir> ...]
 *   npx vite-node scripts/econ-v2/report.ts compare <out.md> <beforeDir> <afterDir>     before vs after, same seeds
 *
 * Money: TR tables are in TL (game money × currency rate 40). Country validation tables also show net worth in
 * years of living costs (net worth / country costOfLiving), which is scale-free.
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { CLASS_BANDS, ROUTE_TR, ROUTES, type DynastyResult, type GenRow } from './bot';
import { POLICIES, POLICY_TR } from './policy';

const JOB_ROUTES = ['doctor', 'nurse', 'police', 'engineer', 'teacher', 'lawyer', 'barista', 'mechanic', 'farmer', 'artist', 'boxer', 'athlete'];

export function load(dirs: string[]): DynastyResult[] {
  const out: DynastyResult[] = [];
  const seen = new Set<string>();
  for (const dir of dirs) {
    const files = statSync(dir).isDirectory() ? readdirSync(dir).filter((f: string) => /^.*shard-.*\.jsonl(\.gz)?$/.test(f) || /^all\.jsonl(\.gz)?$/.test(f)).map((f: string) => join(dir, f)) : [dir];
    for (const f of files)
      for (const line of (f.endsWith('.gz') ? gunzipSync(readFileSync(f)).toString('utf8') : readFileSync(f, 'utf8')).split('\n')) {
        if (!line.trim()) continue;
        let d: DynastyResult;
        try {
          d = JSON.parse(line);
        } catch {
          continue;
        }
        const k = dkey(d);
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(d);
      }
  }
  return out;
}
/** Dynasty key (as sim.ts): the policy only when it is not random, so V2 result files keep their keys. */
const dkey = (d: { country: string; mode: string; route: string; style: string; klass: string; idx: number; policy?: string }) =>
  `${d.country}|${d.mode}|${d.route}|${d.style}|${d.klass}|${d.idx}${d.policy && d.policy !== 'random' ? `|${d.policy}` : ''}`;
/** The decision policy of a result (older files: random). */
const pol = (d: { policy?: string }) => d.policy ?? 'random';

// ------------------------------------------------------------------ stats
const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);
/** Nearest-rank percentile. */
export const pct = (xs: number[], q: number) => {
  if (!xs.length) return NaN;
  const a = sorted(xs);
  return a[Math.min(a.length - 1, Math.max(0, Math.ceil(q * a.length) - 1))];
};
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const share = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : '-');
/** Short Turkish money: 1,2 Mn / 350 B (thousand) / -40 B. */
export const m = (v: number) => {
  if (!Number.isFinite(v)) return '-';
  const a = Math.abs(v);
  const s = v < 0 ? '-' : '';
  if (a >= 1e9) return `${s}${(a / 1e9).toFixed(1).replace('.', ',')} Mr`;
  if (a >= 1e6) return `${s}${(a / 1e6).toFixed(a >= 1e8 ? 0 : 2).replace('.', ',')} Mn`;
  if (a >= 1e3) return `${s}${Math.round(a / 1e3)} B`;
  return `${s}${Math.round(a)}`;
};
const loc = (r: GenRow, v: number) => v * r.rate;
const five = (xs: number[], f = m) => [f(mean(xs)), f(pct(xs, 0.5)), f(pct(xs, 0.1)), f(pct(xs, 0.9)), f(pct(xs, 0.99))];

function table(title: string, head: string[], rows: (string | number)[][], note?: string): string {
  const out = [`### ${title}`, ''];
  if (note) out.push(note, '');
  out.push(`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`);
  for (const r of rows) out.push(`| ${r.join(' | ')} |`);
  return out.join('\n');
}
function group<T>(xs: T[], by: (x: T) => string): Map<string, T[]> {
  const g = new Map<string, T[]>();
  for (const x of xs) {
    const k = by(x);
    const arr = g.get(k);
    if (arr) arr.push(x);
    else g.set(k, [x]);
  }
  return g;
}
const ORDER: Record<string, number> = { frugal: 1, normal: 2, lavish: 3, poor: 1, middle: 2, rich: 3 };
const sub = (k: string) => k.split(' · ')[1] ?? '';
const routeOrder = (a: string, b: string) => ROUTES.indexOf(a.split(' ')[0] as never) - ROUTES.indexOf(b.split(' ')[0] as never) || (ORDER[sub(a)] ?? 0) - (ORDER[sub(b)] ?? 0) || a.localeCompare(b);

/** Net worth distribution table for groups of generation rows (local currency). */
function nwTable(title: string, rows: GenRow[], by: (r: GenRow) => string, label: (k: string) => string, note?: string) {
  const g = group(rows, by);
  const body = [...g.entries()].sort(([a], [b]) => routeOrder(a, b)).map(([k, rs]) => {
    const nw = rs.map((r) => loc(r, r.endNW));
    return [label(k), rs.length, ...five(nw), m(pct(rs.map((r) => loc(r, r.endNW - (r.thingsValue ?? 0))), 0.5)), share(rs.filter((r) => r.endNW < 0).length, rs.length), share(rs.filter((r) => r.homeOwned).length, rs.length)];
  });
  return table(title, ['grup', 'n', 'ort.', 'medyan', 'P10', 'P90', 'P99', 'eşya hariç medyan', 'net borçlu', 'ev sahibi'], body, note);
}

/** Every measured quantity for one group, mean/median/P10/P90/P99 apart. */
function detailTable(title: string, rows: GenRow[]) {
  const q: [string, (r: GenRow) => number | null, boolean][] = [
    ['başlangıç nakdi', (r) => r.startCash, true],
    ['bitiş nakdi', (r) => r.endCash, true],
    ['net servet (bitiş)', (r) => r.endNW, true],
    ['toplam gelir (defter)', (r) => r.income, true],
    ['toplam gider (defter)', (r) => r.expense, true],
    ['  maaş', (r) => r.pay, true],
    ['  sosyal destek/emekli', (r) => r.support, true],
    ['  borç faizi', (r) => r.interest, true],
    ['miras (alınan, toplam)', (r) => (r.gen > 1 ? r.inheritance : null), true],
    ['miras (nakit kısmı)', (r) => (r.gen > 1 ? r.inheritanceCash : null), true],
    ['konut değeri', (r) => r.homeValue, true],
    ['işletme değeri (yan iş satış değeri)', (r) => r.bizValue, true],
    ['paket varlıkları (packNetWorth)', (r) => r.packNW, true],
    ['  eşyalar (altın, sanat, koleksiyon, tekne)', (r) => r.thingsValue ?? null, true],
    ['borç (eksi nakit + konut kredisi)', (r) => r.debt, true],
    ['işsiz yıllar', (r) => r.unemployedYears, false],
    ['eksi nakitte yıllar', (r) => r.negCashYears, false],
    ['eksi net servette yıllar', (r) => r.negNWYears, false],
    ['kişisel iflas sayısı (p.ext.econ)', (r) => r.bankruptcies, false],
    ['kişisel iflas sonrası toparlanma yılı (p.ext.econ)', (r) => r.bankruptcyRecoveryYears, false],
    ['ağır borç dönemi (NW < -1 yıl gider)', (r) => r.insolvEpisodes, false],
    ['ağır borçtan toparlanma yılı', (r) => r.insolvRecoveryYears, false],
    ['yaş (bitiş)', (r) => r.ageEnd, false],
  ];
  const body = q.map(([name, f, money]) => {
    const xs = rows.map((r) => {
      const v = f(r);
      return v === null ? null : money ? loc(r, v) : v;
    }).filter((v): v is number => v !== null && Number.isFinite(v));
    if (!xs.length) return [name, 0, '-', '-', '-', '-', '-'];
    const fmt = money ? m : (v: number) => (Number.isFinite(v) ? (Math.round(v * 10) / 10).toString().replace('.', ',') : '-');
    return [name, xs.length, ...five(xs, fmt)];
  });
  return table(title, ['ölçü', 'n', 'ort.', 'medyan', 'P10', 'P90', 'P99'], body);
}

const CLASS_NAMES = CLASS_BANDS.map(([n]) => n);
function mobility(title: string, rows: GenRow[], from: (r: GenRow) => string, to: (r: GenRow) => string) {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(`${from(r)}>${to(r)}`, (counts.get(`${from(r)}>${to(r)}`) ?? 0) + 1);
  const body = CLASS_NAMES.map((a) => {
    const tot = CLASS_NAMES.reduce((x, b) => x + (counts.get(`${a}>${b}`) ?? 0), 0);
    return [a, tot, ...CLASS_NAMES.map((b) => (tot ? `${Math.round((100 * (counts.get(`${a}>${b}`) ?? 0)) / tot)}%` : '-'))];
  });
  return table(title, ['başlangıç \\ bitiş', 'n', ...CLASS_NAMES], body);
}

// ------------------------------------------------------------------ the report
export function tables(ds: DynastyResult[]): string {
  const rows = ds.flatMap((d) => d.rows);
  const tr = rows.filter((r) => r.country === 'tr');
  const out: string[] = [];
  const modes = [...new Set(tr.map((r) => r.mode))];
  out.push(`## Kapsam\n\n${ds.length} soy, ${rows.length} hayat (nesil satırı). Ülkeler: ${[...new Set(ds.map((d) => d.country))].join(', ')}. Modlar: ${[...new Set(ds.map((d) => d.mode))].join(', ')}.`);
  const errs = ds.filter((d) => d.lineageEnd.startsWith('error'));
  if (errs.length) out.push(`**Hata ile biten soy: ${errs.length}** (ör. ${errs[0].lineageEnd})`);
  const mism = rows.reduce((x, r) => x + r.ledgerMismatch, 0);
  out.push(`Nakit defteri mutabakatı: ${mism} uyuşmazlık (${rows.length} hayatta; açılış + defter = kapanış ve yıllar arası zincir kontrolü).`);

  for (const mode of modes) {
    const R = tr.filter((r) => r.mode === mode);
    const D = ds.filter((d) => d.country === 'tr' && d.mode === mode);
    const title = mode === 'controlled' ? 'KONTROLLÜ meslek testi (iş 24 yaşında atanır)' : 'GERÇEK kariyer testi (oyun kurallarıyla)';
    out.push(`\n## ${title} — Türkiye (TL)\n`);
    out.push(nwTable('Yol × nesil (1, 2, 5, 10): bitiş net serveti', R.filter((r) => [1, 2, 5, 10].includes(r.gen)), (r) => `${r.route} · n${String(r.gen).padStart(2, '0')}`, (k) => `${ROUTE_TR[k.split(' ')[0] as keyof typeof ROUTE_TR]} · ${k.split(' · ')[1]}`));
    out.push(nwTable('Yol × yaşam tarzı (tüm nesiller)', R, (r) => `${r.route} · ${r.style}`, (k) => `${ROUTE_TR[k.split(' ')[0] as keyof typeof ROUTE_TR]} · ${k.split(' · ')[1]}`));
    out.push(nwTable('Yol × başlangıç sınıfı (1. nesil)', R.filter((r) => r.gen === 1), (r) => `${r.route} · ${r.klass}`, (k) => `${ROUTE_TR[k.split(' ')[0] as keyof typeof ROUTE_TR]} · ${k.split(' · ')[1]}`));
    out.push(nwTable('Yol × başlangıç sınıfı (10. nesil)', R.filter((r) => r.gen === 10), (r) => `${r.route} · ${r.klass}`, (k) => `${ROUTE_TR[k.split(' ')[0] as keyof typeof ROUTE_TR]} · ${k.split(' · ')[1]}`));
    // career outcomes
    const car = [...group(R.filter((r) => r.target), (r) => r.route).entries()].sort(([a], [b]) => routeOrder(a, b)).map(([k, rs]) => {
      const g1 = rs.filter((r) => r.gen === 1);
      return [ROUTE_TR[k as keyof typeof ROUTE_TR], rs.length, share(rs.filter((r) => r.targetReached).length, rs.length), share(g1.filter((r) => r.targetReached).length, g1.length), share(rs.filter((r) => r.reachedTop).length, rs.length), share(rs.filter((r) => r.reachedTop).length, rs.filter((r) => r.targetReached).length)];
    });
    out.push(table('Hedef meslek ve kariyer zirvesi', ['yol', 'n hayat', 'hedef işe girdi', '1. nesilde girdi', 'zirveye ulaştı (tüm)', 'zirve (girenler içinde)'], car));
    // lineage
    const lin = [...group(D, (d) => d.route).entries()].sort(([a], [b]) => routeOrder(a, b)).map(([k, ds2]) => {
      const ends = group(ds2, (d) => d.lineageEnd);
      return [ROUTE_TR[k as keyof typeof ROUTE_TR], ds2.length, share(ds2.filter((d) => d.gens >= 10).length, ds2.length), (mean(ds2.map((d) => d.gens)) || 0).toFixed(1), [...ends.entries()].map(([e, x]) => `${e} ${x.length}`).join(', ')];
    });
    out.push(table('Soyun sonu', ['yol', 'soy', '10 nesle ulaşan', 'ort. nesil', 'bitiş nedenleri'], lin));
    // per-family ending positive
    const fam = [...group(D, (d) => d.route).entries()].sort(([a], [b]) => routeOrder(a, b)).map(([k, ds2]) => {
      const last = ds2.map((d) => d.rows[d.rows.length - 1]).filter(Boolean);
      const ten = ds2.filter((d) => d.gens >= 10).map((d) => d.rows[9]);
      const mid = ds2.filter((d) => d.rows.slice(0, -1).some((r) => r.endNW < 0));
      return [ROUTE_TR[k as keyof typeof ROUTE_TR], ds2.length, share(last.filter((r) => r.endNW > 0).length, last.length), ten.length, share(ten.filter((r) => r.endNW > 0).length, ten.length), m(pct(ten.map((r) => loc(r, r.endNW)), 0.5)), share(mid.length, ds2.length)];
    });
    out.push(table('Aileler: son nesli pozitif bitiren, 10. nesil, ara nesilde net borç', ['yol', 'soy', 'son nesil pozitif', '10. nesle ulaşan', '10. nesil pozitif', '10. nesil medyan', 'bir ara nesil net borçla kapandı'], fam));
    out.push(mobility('Sınıf hareketliliği (her hayat: başlangıç → bitiş; NW / yıllık yaşam gideri)', R, (r) => r.classStart, (r) => r.classEnd));
    out.push(mobility('Aile içi: ebeveynin bitiş sınıfı → çocuğun bitiş sınıfı', R.filter((r) => r.gen > 1).map((r) => {
      const prev = R.find((x) => x.seed === r.seed && x.route === r.route && x.style === r.style && x.klass === r.klass && x.idx === r.idx && x.gen === r.gen - 1);
      return prev ? { ...r, classStart: prev.classEnd } : null;
    }).filter((x): x is GenRow => !!x), (r) => r.classStart, (r) => r.classEnd));
    // distress
    const dis = [...group(R, (r) => `${r.route} · ${r.style}`).entries()].sort(([a], [b]) => routeOrder(a, b)).map(([k, rs]) => {
      const ep = rs.reduce((x, r) => x + r.insolvEpisodes, 0);
      const rec = rs.reduce((x, r) => x + r.insolvRecovered, 0);
      const ry = rs.map((r) => r.insolvRecoveryYears).filter((x): x is number => x !== null);
      const bk = rs.map((r) => r.bankruptcies).filter((x): x is number => x !== null);
      return [`${ROUTE_TR[k.split(' ')[0] as keyof typeof ROUTE_TR]} · ${k.split(' · ')[1]}`, rs.length, share(rs.filter((r) => r.negCashYears > 0).length, rs.length), (mean(rs.map((r) => r.negCashYears)) || 0).toFixed(1), share(rs.filter((r) => r.insolvEpisodes > 0).length, rs.length), ep, share(rec, ep), ry.length ? pct(ry, 0.5).toFixed(0) : '-', bk.length ? `${bk.reduce((a, b) => a + b, 0)}` : 'ölçülemez (alan yok)', (mean(rs.map((r) => r.unemployedYears)) || 0).toFixed(1)];
    });
    out.push(table('Borç / iflas / toparlanma (yol × yaşam tarzı)', ['grup', 'n', 'eksi nakit yaşayan', 'ort. eksi nakit yılı', 'ağır borç dönemi yaşayan', 'dönem sayısı', 'toparlanan', 'toparlanma medyan yıl', 'kişisel iflas (p.ext.econ)', 'ort. işsiz yıl'], dis, 'Ağır borç dönemi: net servet bir yıllık yaşam giderinin altına iner; toparlanma: net servet yeniden 0 veya üstü.'));
    // home owners vs others at gen 10 / last
    const last = D.map((d) => d.rows[d.rows.length - 1]).filter(Boolean);
    const own = last.filter((r) => r.homeEquity > 0);
    const not = last.filter((r) => r.homeEquity <= 0);
    out.push(table('Son nesil: ev sahibi aileler ve diğerleri', ['grup', 'n', 'ort.', 'medyan', 'P10', 'P90', 'P99'], [
      ['konutta öz varlığı olan', own.length, ...five(own.map((r) => loc(r, r.endNW)))],
      ['olmayan', not.length, ...five(not.map((r) => loc(r, r.endNW)))],
    ]));
    const top = [...last].sort((a, b) => b.endNW - a.endNW).slice(0, 10);
    out.push(table('En zengin 10 aile (son nesil)', ['yol', 'tarz', 'sınıf', 'seed', 'nesil', 'net servet', 'konut öz varlığı', 'konut payı', 'nakit', 'paket', 'eşyalar'], top.map((r) => [ROUTE_TR[r.route], r.style, r.klass, r.idx, r.gen, m(loc(r, r.endNW)), m(loc(r, r.homeEquity)), share(r.homeEquity, r.endNW), m(loc(r, r.endCash)), m(loc(r, r.packNW)), m(loc(r, r.thingsValue ?? 0))])));
    out.push(v21Tables(R, D));
    for (const route of ['doctor', 'teacher', 'barista', 'unemployed', 'smallbiz', 'property']) {
      const rs = R.filter((r) => r.route === route && r.style === 'normal');
      if (rs.length) out.push(detailTable(`Ayrıntı: ${ROUTE_TR[route as keyof typeof ROUTE_TR]} · normal (tüm nesiller, TL)`, rs));
    }
  }
  // controlled vs real
  if (modes.length > 1) {
    const body = ROUTES.map((route) => {
      const c = tr.filter((r) => r.route === route && r.mode === 'controlled');
      const rr = tr.filter((r) => r.route === route && r.mode === 'real');
      return [ROUTE_TR[route], m(pct(c.map((r) => loc(r, r.endNW)), 0.5)), m(pct(rr.map((r) => loc(r, r.endNW)), 0.5)), share(c.filter((r) => r.targetReached).length, c.length), share(rr.filter((r) => r.targetReached).length, rr.length), share(c.filter((r) => r.endNW < 0).length, c.length), share(rr.filter((r) => r.endNW < 0).length, rr.length)];
    });
    out.push(table('Kontrollü ve gerçek mod yan yana (TR, tüm nesiller)', ['yol', 'medyan NW kontrollü', 'medyan NW gerçek', 'hedef işte kontrollü', 'hedef işte gerçek', 'net borçlu kontrollü', 'net borçlu gerçek'], body));
  }
  // countries
  const countries = [...new Set(rows.map((r) => r.country))];
  if (countries.length > 1) {
    const sub = rows.filter((r) => r.style === 'normal' && r.klass === 'middle');
    const body: (string | number)[][] = [];
    for (const mode of [...new Set(sub.map((r) => r.mode))])
      for (const route of ROUTES) {
        const cells: (string | number)[] = [`${ROUTE_TR[route]} · ${mode === 'controlled' ? 'kontr.' : 'gerçek'}`];
        for (const c of countries) {
          const rs = sub.filter((r) => r.route === route && r.country === c && r.mode === mode);
          cells.push(rs.length ? `${(pct(rs.map((r) => r.endNW / r.col), 0.5)).toFixed(1)} y · ${m(pct(rs.map((r) => loc(r, r.endNW)), 0.5))} · borç ${share(rs.filter((r) => r.endNW < 0).length, rs.length)}` : '-');
        }
        body.push(cells);
      }
    out.push(table('Ülke doğrulaması (normal × orta sınıf, tüm nesiller): medyan NW yıllık yaşam gideri cinsinden · yerel para · net borçlu payı', ['yol · mod', ...countries], body));
  }
  return out.join('\n\n');
}

/** Rule-of-thumb observations against Doruk's design targets (observations only, nothing is forced). */
export function targets(ds: DynastyResult[]): string {
  const rows = ds.flatMap((d) => d.rows).filter((r) => r.country === 'tr');
  const negLife = (rs: GenRow[]) => (rs.length ? rs.filter((r) => r.endNW < 0).length / rs.length : NaN);
  const anyNeg = (rs: GenRow[]) => (rs.length ? rs.filter((r) => r.negCashYears > 0).length / rs.length : NaN);
  const p = (x: number) => (Number.isFinite(x) ? `${Math.round(100 * x)}%` : '-');
  const jobs = rows.filter((r) => JOB_ROUTES.includes(r.route) && !['boxer', 'athlete', 'artist'].includes(r.route));
  const frugal = jobs.filter((r) => r.style === 'frugal');
  const normal = jobs.filter((r) => r.style === 'normal');
  const lowInc = ['barista', 'farmer', 'artist', 'mechanic'];
  const lavLow = rows.filter((r) => r.style === 'lavish' && lowInc.includes(r.route));
  const unemp = rows.filter((r) => r.route === 'unemployed');
  const work = rows.filter((r) => r.route === 'teacher');
  const biz = rows.filter((r) => r.route === 'smallbiz' || r.route === 'jobbiz');
  const bizTop = biz.length ? pct(biz.map((r) => r.endNW / r.col), 0.9) : NaN;
  const jobTop = jobs.length ? pct(jobs.map((r) => r.endNW / r.col), 0.9) : NaN;
  const bizFail = biz.filter((r) => r.endNW < r.startNW || r.endNW < 0);
  const richLavish = rows.filter((r) => r.klass === 'rich' && r.style === 'lavish' && r.gen === 1);
  const richBurn = richLavish.filter((r) => r.endNW < r.startNW * 0.5);
  const poorUp = rows.filter((r) => r.klass === 'poor' && r.gen === 1 && JOB_ROUTES.includes(r.route));
  const climbed = poorUp.filter((r) => ['orta', 'ust', 'zengin'].includes(r.classEnd));
  const rowsT: string[][] = [
    ['Tutumlu ve düzenli çalışan: düşük çöküş riski', `net borçla ölen ${p(negLife(frugal))}, eksi nakit yaşayan ${p(anyNeg(frugal))} (n=${frugal.length})`, negLife(frugal) < 0.05 ? 'karşılanıyor' : 'karşılanmıyor'],
    ['Normal yaşam: zaman zaman sıkıntı', `eksi nakit yaşayan ${p(anyNeg(normal))}, net borçla ölen ${p(negLife(normal))} (n=${normal.length})`, anyNeg(normal) >= 0.15 && negLife(normal) < 0.15 ? 'karşılanıyor' : anyNeg(normal) < 0.15 ? 'sıkıntı çok az' : 'fazla sıkıntı'],
    ['Lüks + düşük gelir: belirgin borç riski', `net borçla ölen ${p(negLife(lavLow))}, eksi nakit yaşayan ${p(anyNeg(lavLow))} (n=${lavLow.length})`, negLife(lavLow) >= 0.2 || anyNeg(lavLow) >= 0.5 ? 'karşılanıyor' : 'risk düşük'],
    ['Sürekli işsizlik: ciddi yaşam standardı kaybı', `işsiz medyan NW ${m(pct(unemp.map((r) => r.endNW * r.rate), 0.5))} vs öğretmen ${m(pct(work.map((r) => r.endNW * r.rate), 0.5))}; eksi nakit yaşayan ${p(anyNeg(unemp))}`, !unemp.length ? 'veri yok' : pct(unemp.map((r) => r.endNW), 0.5) < 0.2 * pct(work.map((r) => r.endNW), 0.5) ? 'karşılanıyor' : 'kayıp sınırlı'],
    ['Başarılı işletmeci: yüksek servet potansiyeli', `işletme yolları P90 NW ${Number.isFinite(bizTop) ? bizTop.toFixed(0) : '-'} yıl gider vs meslekler P90 ${Number.isFinite(jobTop) ? jobTop.toFixed(0) : '-'}`, bizTop > jobTop ? 'karşılanıyor' : 'karşılanmıyor'],
    ['Başarısız işletmeci: sermaye kaybı / borç ihtimali', `başladığından fakir ya da net borçlu biten işletme hayatı ${p(biz.length ? bizFail.length / biz.length : NaN)}`, bizFail.length / Math.max(1, biz.length) >= 0.1 ? 'karşılanıyor' : 'risk düşük'],
    ['Zengin mirasyedi servetini tüketebilir', `zengin + lüks 1. nesil: servetinin yarısını kaybeden ${p(richLavish.length ? richBurn.length / richLavish.length : NaN)} (n=${richLavish.length})`, richBurn.length / Math.max(1, richLavish.length) >= 0.1 ? 'karşılanıyor' : 'tüketmek zor'],
    ['Yoksul ama başarılı varis sınıf atlayabilir', `yoksul başlayan meslek hayatlarının orta sınıf ve üstüne çıkanı ${p(poorUp.length ? climbed.length / poorUp.length : NaN)} (n=${poorUp.length})`, climbed.length / Math.max(1, poorUp.length) >= 0.3 ? 'karşılanıyor' : 'zor'],
  ];
  return table('Denge hedefleri: gözlem tablosu (TR, iki mod birlikte)', ['hedef', 'ölçülen', 'değerlendirme'], rowsT, 'Eşikler yalnızca gözlem içindir (hiçbir sonuç zorlanmadı): tutumlu net borçla ölüm < %5; normalde eksi nakit görenler ≥ %15 ama net borçla ölüm < %15; lüks + düşük gelirde net borçla ölüm ≥ %20 veya eksi nakit ≥ %50; işsiz medyanı öğretmenin %20\'sinin altında; işletme P90 > meslek P90; işletme hayatlarının ≥ %10\'u sermaye kaybı; zengin + lüksün ≥ %10\'u servetinin yarısını kaybeder; yoksul başlayanların ≥ %30\'u orta sınıfa çıkar. Meslekler: doktor, hemşire, polis, yazılım, öğretmen, avukat, barista, tamirci, çiftçi.');
}

/** GPT's independent test (main 80c86b5), the same questions on this run: controlled mode, TR, generation 10. */
export function gptCheck(ds: DynastyResult[]): string {
  const out: string[] = ['## GPT bulgularıyla karşılaştırma (TR, kontrollü mod, 10. nesil)'];
  const C = ds.filter((d) => d.country === 'tr' && d.mode === 'controlled');
  const gpt: Record<string, [number, number]> = { doctor: [5.71, 2.92], nurse: [4.16, 2.0], police: [4.13, 1.96], engineer: [3.86, 1.99], teacher: [3.13, 2.01], barista: [1.67, 1.23], farmer: [1.57, 1.34], mechanic: [1.57, 1.14], artist: [1.25, 1.29], boxer: [1.16, 1.15] };
  const g10 = (route: string, style: string, klass?: string) => C.filter((d) => d.route === route && d.style === style && (!klass || d.klass === klass) && d.rows.length >= 10).map((d) => d.rows[9]);
  const body = Object.keys(gpt).map((route) => {
    const n = g10(route, 'normal');
    const l = g10(route, 'lavish');
    const nm = g10(route, 'normal', 'middle');
    const lm = g10(route, 'lavish', 'middle');
    const md = (rs: GenRow[]) => (rs.length ? `${m(pct(rs.map((r) => loc(r, r.endNW)), 0.5))} (${rs.length})` : '-');
    const nx = (rs: GenRow[]) => (rs.length ? m(pct(rs.map((r) => loc(r, r.endNW - (r.thingsValue ?? 0))), 0.5)) : '-');
    return [ROUTE_TR[route as keyof typeof ROUTE_TR], `${gpt[route][0]} Mn / ${gpt[route][1]} Mn`, md(n), md(l), md(nm), md(lm), `${nx(n)} / ${nx(l)}`];
  });
  out.push(table('10. nesil medyan net servet: GPT (normal / lüks) ve bu koşu', ['meslek', 'GPT normal / lüks', 'bu koşu normal (tüm sınıflar)', 'lüks (tüm sınıflar)', 'normal, orta sınıf', 'lüks, orta sınıf', 'eşya hariç normal / lüks'], body, 'Parantez içinde 10. nesle ulaşan aile sayısı. GPT orta sınıf benzeri bir başlangıç ve normal + lüks kullandı; birebir aynı bot değil.'));
  const careers = C.filter((d) => JOB_ROUTES.includes(d.route) && d.rows.length >= 10);
  const pos = careers.filter((d) => d.rows[9].endNW > 0);
  const midDebt = careers.filter((d) => d.rows.slice(0, 9).some((r) => r.endNW < 0));
  const last = careers.map((d) => d.rows[9]);
  const own = last.filter((r) => r.homeEquity > 0);
  const not = last.filter((r) => r.homeEquity <= 0);
  const top = [...last].sort((a, b) => b.endNW - a.endNW);
  const top10own = top.slice(0, 10).filter((r) => r.homeEquity > 0).length;
  const max = top[0];
  const hop = C.filter((d) => d.route === 'jobhopper' && d.rows.length);
  const hopDebt = hop.filter((d) => d.rows[d.rows.length - 1].endNW < 0);
  const un = C.filter((d) => d.route === 'unemployed');
  const unRows = un.flatMap((d) => d.rows);
  const unLast = un.map((d) => d.rows[d.rows.length - 1]).filter(Boolean);
  out.push(table('Diğer GPT soruları', ['soru', 'GPT', 'bu koşu'], [
    ['10. nesle ulaşan meslek ailelerinden pozitif servetle biten', '481 / 481', `${pos.length} / ${careers.length}`],
    ['ara nesli net borçla kapatan meslek ailesi', '2', `${midDebt.length} / ${careers.length}`],
    ['en zengin 10 ailenin ev sahibi olanı', '10 / 10', `${top10own} / 10`],
    ['konutta öz varlığı olan ailelerin 10. nesil medyanı', '21,62 Mn', `${m(pct(own.map((r) => loc(r, r.endNW)), 0.5))} (n=${own.length})`],
    ['olmayanların medyanı', '1,75 Mn', `${m(pct(not.map((r) => loc(r, r.endNW)), 0.5))} (n=${not.length})`],
    ['en zengin aile ve evin payı', '192 Mn, 185,9 Mn tek ev', max ? `${m(loc(max, max.endNW))} (${ROUTE_TR[max.route]}, ${max.style}, ${max.klass}), konut öz varlığı ${m(loc(max, max.homeEquity))} (${share(max.homeEquity, max.endNW)}), eşyalar ${m(loc(max, max.thingsValue ?? 0))} (${share(max.thingsValue ?? 0, max.endNW)})` : '-'],
    ['en zengin 10 ailenin servetinde eşyaların payı (toplam)', '-', share(top.slice(0, 10).reduce((x, r) => x + (r.thingsValue ?? 0), 0), top.slice(0, 10).reduce((x, r) => x + r.endNW, 0))],
    ['sürekli iş değiştiren aileler net borçla biten', '1 / 31', `${hopDebt.length} / ${hop.length}`],
    ['işsiz aileler: son nesil medyan NW, net borçla biten', '-', `${m(pct(unLast.map((r) => loc(r, r.endNW)), 0.5))}, ${share(unLast.filter((r) => r.endNW < 0).length, unLast.length)} (n=${unLast.length})`],
    ['işsiz hayatlar: eksi nakitte geçen yıl (ort.), 10 nesle ulaşan soy', '-', `${(mean(unRows.map((r) => r.negCashYears)) || 0).toFixed(1)} yıl, ${un.filter((d) => d.rows.length >= 10).length} / ${un.length}`],
  ]));
  return out.join('\n\n');
}

// ------------------------------------------------------------------ CSV and series
const COLS: (keyof GenRow)[] = ['mode', 'route', 'style', 'klass', 'country', 'seed', 'idx', 'gen', 'famGen', 'ageStart', 'ageEnd', 'endCause', 'handedOver', 'startCash', 'endCash', 'startNW', 'endNW', 'income', 'expense', 'pay', 'support', 'interest', 'unlabelled', 'ledgerYears', 'ledgerMismatch', 'inheritance', 'inheritanceCash', 'ownSavings', 'homeOwned', 'homeValue', 'homeEquity', 'mortgage', 'bizValue', 'packNW', 'thingsValue', 'debt', 'adultYears', 'unemployedYears', 'jobYears', 'negCashYears', 'negNWYears', 'bankruptcies', 'bankruptcyRecoveryYears', 'insolvEpisodes', 'insolvRecovered', 'insolvRecoveryYears', 'classStart', 'classEnd', 'target', 'targetReached', 'peakRung', 'topRung', 'reachedTop', 'finalJob', 'education', 'col', 'rate', 'wageFactor', 'policy', 'mainJob', 'jobsHeld', 'targetYears', 'bankruptRecovered', 'engInsolvYears', 'engInsolvEpisodes', 'bizYears', 'bizLossYears', 'bizOpened', 'bizSold', 'bizClosed', 'bizLiquidated', 'bizFamilyLoan', 'bizGap', 'bizInherited'];
const csvCell = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'string' && /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : String(v));
function csv(ds: DynastyResult[]) {
  const lines = [[...COLS, 'endNW_loc', 'endCash_loc', 'startNW_loc', 'lineageEnd'].join(',')];
  for (const d of ds) for (const r of d.rows) lines.push([...COLS.map((c) => csvCell(r[c])), Math.round(r.endNW * r.rate), Math.round(r.endCash * r.rate), Math.round(r.startNW * r.rate), d.lineageEnd].join(','));
  return lines.join('\n') + '\n';
}
function series(ds: DynastyResult[]) {
  const rows = ds.flatMap((d) => d.rows);
  const out: Record<string, { gen: number; n: number; p10: number; p50: number; p90: number }[]> = {};
  for (const [k, rs] of group(rows, (r) => `${r.country}|${r.mode}|${r.route}|${r.style}`)) {
    out[k] = [...group(rs, (r) => String(r.gen)).entries()].map(([g, x]) => {
      const v = x.map((r) => r.endNW * r.rate);
      return { gen: Number(g), n: x.length, p10: pct(v, 0.1), p50: pct(v, 0.5), p90: pct(v, 0.9) };
    }).sort((a, b) => a.gen - b.gen);
  }
  return out;
}

// ------------------------------------------------------------------ V2.1: outcomes kept apart (Doruk §10)
/** "k/n (%)": a count with its denominator, never a bare percentage. */
const kn = (k: number, n: number) => (n ? `${k}/${n} (${Math.round((100 * k) / n)}%)` : '-');
/** A life that had a business at some point (shop, side business, practice). */
const hadBiz = (r: GenRow) => r.bizYears > 0 || (r.bizOpened ?? 0) > 0 || (r.bizInherited ?? 0) > 0;
const measured = <T>(rs: GenRow[], f: (r: GenRow) => T | null | undefined) => rs.filter((r) => f(r) !== null && f(r) !== undefined);

/**
 * The outcome categories, strictly apart, each with its own denominator (Doruk §10: "karıştırma"). Personal bankruptcy
 * (debt cascade, p.ext.econ) is never a business outcome; business closures and liquidations come from s.bizHistory.
 * A cell is "ölçülemez" when the tree has no such record (the old main has neither).
 */
export function outcomeRows(rows: GenRow[], ds: DynastyResult[]): (string | number)[] {
  const ins = measured(rows, (r) => r.engInsolvYears);
  const bk = measured(rows, (r) => r.bankruptcies);
  const bkLives = bk.filter((r) => (r.bankruptcies ?? 0) > 0);
  const bizR = rows.filter(hadBiz);
  const bizH = measured(bizR, (r) => r.bizClosed);
  const bizYears = bizR.reduce((a, r) => a + r.bizYears, 0);
  const lossYears = bizR.reduce((a, r) => a + r.bizLossYears, 0);
  const tgt = rows.filter((r) => r.target);
  const nm = (xs: GenRow[], s2: string) => (xs.length || !rows.length ? s2 : 'ölçülemez');
  return [
    rows.length,
    kn(rows.filter((r) => r.negCashYears > 0).length, rows.length),
    kn(rows.filter((r) => r.negNWYears > 0).length, rows.length),
    kn(rows.filter((r) => r.endNW < 0).length, rows.length),
    nm(ins, kn(ins.filter((r) => (r.engInsolvYears ?? 0) > 0).length, ins.length)),
    nm(bk, `${kn(bkLives.length, bk.length)}; ${bk.reduce((a, r) => a + (r.bankruptcies ?? 0), 0)} kez`),
    nm(bk, kn(bkLives.filter((r) => r.bankruptRecovered).length, bkLives.length)),
    `${kn(bizR.filter((r) => r.bizLossYears > 0).length, bizR.length)}; ${kn(lossYears, bizYears)} yıl`,
    nm(bizH, kn(bizH.filter((r) => (r.bizClosed ?? 0) > 0).length, bizH.length)),
    nm(bizH, kn(bizH.filter((r) => (r.bizSold ?? 0) > 0).length, bizH.length)),
    nm(bizH, kn(bizH.filter((r) => (r.bizLiquidated ?? 0) > 0).length, bizH.length)),
    kn(ds.filter((d) => d.lineageEnd === 'no_heir').length, ds.length),
    kn(tgt.filter((r) => r.targetReached === false).length, tgt.length),
    kn(rows.filter((r) => r.insolvEpisodes > 0).length, rows.length),
  ];
}
export const OUTCOME_HEAD = [
  'n hayat', 'eksi nakit (≥1 yıl)', 'eksi net servet (≥1 yıl)', 'net borçla biten', 'ödeme güçlüğü (motor, ≥1 yıl)',
  'kişisel iflas (hayat; kez)', 'kişisel iflastan toparlanan', 'işletme zarar yılı (hayat; yıl)', 'gönüllü kapanış', 'işletme satışı',
  'zorunlu tasfiye', 'varissiz biten soy', 'hedef mesleğe ulaşamayan', 'ağır borç dönemi (sim tanımı)',
];
export const OUTCOME_NOTE =
  'Paydalar: hayatlar (nesil satırları); ödeme güçlüğü ve kişisel iflas yalnız bu kaydı olan ağaçta (econ-status, 9111d14 ve sonrası); ' +
  'kişisel iflastan toparlanan / kişisel iflas yaşayan hayat; işletme sütunları / işletmesi olan hayat (zarar yılı ayrıca / işletme yılı); ' +
  'kapanış, satış, tasfiye s.bizHistory\'den (9111d14 ve sonrası); varissiz biten soy / soy; hedef mesleğe ulaşamayan / hedefi olan hayat; ' +
  'ağır borç dönemi = net servet bir yıllık yaşam giderinin altına iner (simülasyonun kendi tanımı, motorun ödeme güçlüğü değildir). ' +
  'Kişisel iflas bir hanenin borç iflasıdır, işletme iflası DEĞİLDİR; işletmenin sonu yalnız kapanış / satış / tasfiye sütunlarındadır.';

function outcomeTable(title: string, ds: DynastyResult[], by: (d: DynastyResult) => string, label: (k: string) => string = (k) => k, order: (a: string, b: string) => number = routeOrder) {
  const body = [...group(ds, by).entries()].sort(([a], [b]) => order(a, b)).map(([k, dd]) => [label(k), ...outcomeRows(dd.flatMap((d) => d.rows), dd)]);
  return table(title, ['grup', ...OUTCOME_HEAD], body, OUTCOME_NOTE);
}
const routeLabel = (k: string) => {
  const [r, rest] = k.split(' · ');
  return `${ROUTE_TR[r as keyof typeof ROUTE_TR] ?? r}${rest ? ` · ${rest}` : ''}`;
};

/**
 * Real mode: the target job vs the job actually worked, the first generation apart from the heirs. Heirs who take over
 * as adults bring the education the game's NPC life gave them (random, not the bot's study plan), so they are apart.
 */
export function careerSplit(R: GenRow[]): string {
  const real = R.filter((r) => r.mode === 'real' && r.target);
  if (!real.length) return '';
  const kinds: [string, (r: GenRow) => boolean][] = [
    ['1. nesil (18 yaşından bot oynar)', (r) => r.gen === 1],
    ['varis, devri çocukken aldı (<18)', (r) => r.gen > 1 && r.ageStart < 18],
    ['varis, devri yetişkin aldı (≥18; eğitimi NPC hayatından)', (r) => r.gen > 1 && r.ageStart >= 18],
  ];
  const body: (string | number)[][] = [];
  for (const [route, rs] of [...group(real, (r) => r.route).entries()].sort(([a], [b]) => routeOrder(a, b)))
    for (const [kind, f] of kinds) {
      const x = rs.filter(f);
      if (!x.length) continue;
      const main = [...group(x.filter((r) => r.mainJob), (r) => r.mainJob as string).entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 3);
      const yrs = x.map((r) => r.targetYears ?? 0);
      body.push([
        ROUTE_TR[route as keyof typeof ROUTE_TR], kind, x.length,
        kn(x.filter((r) => r.targetReached).length, x.length),
        kn(x.filter((r) => r.mainJob === r.target).length, x.length),
        (mean(yrs) || 0).toFixed(1),
        kn(x.filter((r) => !r.mainJob).length, x.length),
        main.map(([j, v]) => `${j} ${v.length}`).join(', ') || '-',
      ]);
    }
  if (!body.length || real.every((r) => r.mainJob === undefined)) return '';
  return table('Hedef meslek ve gerçekten çalışılan meslek (gerçek mod)', ['yol', 'kim', 'n', 'hedef işe en az bir kez girdi', 'en uzun çalıştığı iş = hedef', 'hedef işte ort. yıl', 'hiç tam zamanlı çalışmadı', 'en uzun çalışılan işler (ilk 3)'], body,
    'Hedef işe girmek ve o işte asıl çalışmak ayrı ölçülür. "En uzun çalıştığı iş": 18 yaşından sonra yıl sonunda tam zamanlı tutulan iş, en çok yıl.');
}

/** The household's main income source over the life, from the cash ledger (salary, pension/support, business, company, rent, dividends, work). */
const SOURCES: [string, string[]][] = [
  ['maaş', ['pay']], ['emekli/sosyal destek', ['support']], ['küçük işletme', ['side']], ['şirket dağıtımı', ['companyDistribution']],
  ['kira', ['rentIn']], ['temettü', ['divIn']], ['serbest iş / sanat', ['work', 'creative']],
];
export const mainSource = (r: GenRow): string => {
  const c = r.cats ?? {};
  let best = 'gelir yok';
  let v = 0;
  for (const [name, keys] of SOURCES) {
    const x = keys.reduce((a, k) => a + Math.max(0, c[k] ?? 0), 0);
    if (x > v) {
      v = x;
      best = name;
    }
  }
  return best;
};
/**
 * Payment capacity by income source (engine simulation, not a controlled test): among lives that had debt (negative cash
 * at least one year), how often the engine called the household insolvent and how often it ended in personal bankruptcy,
 * by the life's main income source. The controlled same-debt same-income test is scenarios.ts capacity.
 */
export function incomeSourceTable(R: GenRow[]): string {
  const debt = R.filter((r) => r.negCashYears > 0 && r.cats);
  if (!debt.length) return '';
  const body = [...group(debt, mainSource).entries()].sort((a, b) => b[1].length - a[1].length).map(([k, rs]) => {
    const ins = measured(rs, (r) => r.engInsolvYears);
    const bk = measured(rs, (r) => r.bankruptcies);
    return [k, rs.length, (mean(rs.map((r) => r.negCashYears)) || 0).toFixed(1), ins.length ? kn(ins.filter((r) => (r.engInsolvYears ?? 0) > 0).length, ins.length) : 'ölçülemez', ins.length ? (mean(ins.map((r) => r.engInsolvYears ?? 0)) || 0).toFixed(1) : '-', bk.length ? kn(bk.filter((r) => (r.bankruptcies ?? 0) > 0).length, bk.length) : 'ölçülemez', kn(rs.filter((r) => r.endNW < 0).length, rs.length)];
  });
  return table('Gelir kaynağına göre ödeme gücü (borçlu hayatlar)', ['ana gelir kaynağı (defter)', 'n (eksi nakit yaşamış)', 'ort. eksi nakit yılı', 'ödeme güçlüğü yaşayan', 'ort. ödeme güçlüğü yılı', 'kişisel iflas yaşayan', 'net borçla biten'], body,
    'Motor simülasyonu: hayatın ana gelir kaynağı defterdeki en büyük gelir kalemi. Aynı borç ve aynı gelirle kontrollü karşılaştırma: scripts/econ-v2/scenarios.ts capacity.');
}

/** Tables shared by every mode (V2.1 additions to `tables`). */
export function v21Tables(R: GenRow[], D: DynastyResult[]): string {
  const out = [
    outcomeTable('Ayrı sonuç kategorileri (yol)', D, (d) => d.route, routeLabel),
    outcomeTable('Ayrı sonuç kategorileri (yol × yaşam tarzı)', D, (d) => `${d.route} · ${d.style}`, routeLabel),
    outcomeTable('Ayrı sonuç kategorileri (yol × başlangıç sınıfı)', D, (d) => `${d.route} · ${d.klass}`, routeLabel),
    careerSplit(R),
    incomeSourceTable(R),
  ];
  return out.filter(Boolean).join('\n\n');
}

/** Policies side by side (only when the data has more than one policy): wealth and outcomes per policy, per route. */
export function policyTables(all: DynastyResult[]): string {
  const ps = [...new Set(all.map(pol))];
  if (ps.length < 2) return '';
  // the same starts for every policy: random rows (from the full matrix) only where another policy played that start
  const start = (d: DynastyResult) => `${d.country}|${d.mode}|${d.route}|${d.style}|${d.klass}|${d.idx}`;
  const others = new Set(all.filter((d) => pol(d) !== 'random').map(start));
  const ds = all.filter((d) => pol(d) !== 'random' || others.has(start(d)));
  const label = (k: string) => POLICY_TR[k as keyof typeof POLICY_TR] ?? k;
  const order = (a: string, b: string) => POLICIES.indexOf(a as never) - POLICIES.indexOf(b as never);
  const out: string[] = ['## Bot politikaları (ayrı ölçüm, aynı tohumlar)', 'Her politika aynı başlangıçlarda (yol, tarz, sınıf, tohum) ölçülür; rastgele politika yalnız diğerlerinin oynadığı başlangıçlarla alınır. Politika yalnız kararları değiştirir, oyun tohumu aynıdır.'];
  for (const mode of [...new Set(ds.map((d) => d.mode))]) {
    const D = ds.filter((d) => d.mode === mode && d.country === 'tr');
    if (!D.length) continue;
    const R = D.flatMap((d) => d.rows.map((r) => ({ ...r, policy: pol(d) as GenRow['policy'] })));
    const body = [...group(R, (r) => r.policy ?? 'random').entries()].sort(([a], [b]) => order(a, b)).map(([k, rs]) => [label(k), rs.length, ...five(rs.map((r) => loc(r, r.endNW))), share(rs.filter((r) => r.endNW < 0).length, rs.length)]);
    out.push(table(`${mode}: politika başına bitiş net serveti (TL, tüm yollar ve nesiller)`, ['politika', 'n', 'ort.', 'medyan', 'P10', 'P90', 'P99', 'net borçlu'], body));
    out.push(outcomeTable(`${mode}: politika başına ayrı sonuç kategorileri`, D, pol, label, order).replace('| grup |', '| politika |'));
    const pr = [...group(R, (r) => `${r.route} · ${r.policy ?? 'random'}`).entries()].sort(([a], [b]) => ROUTES.indexOf(a.split(' · ')[0] as never) - ROUTES.indexOf(b.split(' · ')[0] as never) || order(sub(a), sub(b))).map(([k, rs]) => [`${ROUTE_TR[k.split(' · ')[0] as keyof typeof ROUTE_TR]} · ${label(sub(k))}`, rs.length, ...five(rs.map((r) => loc(r, r.endNW))), share(rs.filter((r) => r.endNW < 0).length, rs.length)]);
    out.push(table(`${mode}: yol × politika, bitiş net serveti (TL)`, ['yol · politika', 'n', 'ort.', 'medyan', 'P10', 'P90', 'P99', 'net borçlu'], pr));
    out.push(outcomeTable(`${mode}: yol × politika, ayrı sonuç kategorileri`, D, (d) => `${d.route} · ${pol(d)}`, (k) => `${ROUTE_TR[k.split(' · ')[0] as keyof typeof ROUTE_TR]} · ${label(sub(k))}`, (a, b) => ROUTES.indexOf(a.split(' · ')[0] as never) - ROUTES.indexOf(b.split(' · ')[0] as never) || order(sub(a), sub(b))));
  }
  return out.join('\n\n');
}

// ------------------------------------------------------------------ before vs after (paired) and A/B/C
const ok = (d: DynastyResult | undefined): d is DynastyResult => !!d && !d.lineageEnd.startsWith('error') && d.rows.length > 0;
/** Keys present, without an error, in every version: the paired set. */
function paired(versions: DynastyResult[][]): DynastyResult[][] {
  const maps = versions.map((v) => new Map(v.filter(ok).map((d) => [dkey(d), d])));
  const keys = [...maps[0].keys()].filter((k) => maps.every((mm) => mm.has(k)));
  return keys.map((k) => maps.map((mm) => mm.get(k)!));
}

/**
 * Before vs after, PAIRED: only dynasties played without an error in both versions, and per generation only the pairs
 * where both versions reached that generation. Medians of each side and the median of the per-pair difference.
 */
export function compare(before: DynastyResult[], after: DynastyResult[], names: [string, string] = ['önce', 'sonra']): string {
  return compareN([before, after], names);
}

/** Two or three versions (A/B/C), paired on the same starts. */
export function compareN(versions: DynastyResult[][], names: string[]): string {
  const P = paired(versions);
  const V = names.length;
  const out = [
    `## ${names.join(' / ')} karşılaştırması (aynı tohumlar, eşleştirilmiş)`,
    `${P.length} eşleşen soy (${names.map((n, i) => `${n} ${versions[i].length}, hatasız ${versions[i].filter(ok).length}`).join('; ')}). Yalnız her sürümde hatasız oynanan başlangıçlar; ` +
      'nesil satırları yalnız o nesle her sürümde ulaşılan çiftlerde karşılaştırılır. Eşleşmeyen sonuçlar ayrıca aşağıdaki "tüm koşular" tablosunda.',
  ];
  const mid = (xs: number[]) => m(pct(xs, 0.5));
  const pols = [...new Set(P.map((p) => pol(p[0])))].sort((a, b) => POLICIES.indexOf(a as never) - POLICIES.indexOf(b as never));
  for (const policy of pols)
  for (const mode of [...new Set(P.map((p) => p[0].mode))])
    for (const country of [...new Set(P.map((p) => p[0].country))]) {
      const body: (string | number)[][] = [];
      for (const route of ROUTES)
        for (const g of [1, 2, 5, 10]) {
          const pp = P.filter((p) => pol(p[0]) === policy && p[0].mode === mode && p[0].country === country && p[0].route === route && p.every((d) => d.rows.length >= g));
          if (!pp.length) continue;
          const cols = names.map((_, i) => pp.map((p) => loc(p[i].rows[g - 1], p[i].rows[g - 1].endNW)));
          const row: (string | number)[] = [`${ROUTE_TR[route]} · n${g}`, pp.length];
          for (let i = 0; i < V; i++) row.push(`${mid(cols[i])} [${m(pct(cols[i], 0.1))} … ${m(pct(cols[i], 0.9))}]`);
          for (let i = 1; i < V; i++) {
            const d = cols[i].map((x, j) => x - cols[i - 1][j]);
            row.push(`${m(pct(d, 0.5))}; ${kn(d.filter((x) => x > 0).length, d.length)} ↑`);
          }
          row.push(names.map((_, i) => share(pp.filter((p) => p[i].rows[g - 1].endNW < 0).length, pp.length)).join(' → '));
          body.push(row);
        }
      const head = ['yol · nesil', 'n eş', ...names.map((n) => `${n} medyan [P10 … P90]`), ...names.slice(1).map((n, i) => `eş farkı ${n} − ${names[i]} (medyan; artan)`), 'net borçlu'];
      if (body.length) out.push(table(`${country.toUpperCase()} · ${mode}${pols.length > 1 ? ` · politika ${POLICY_TR[policy as keyof typeof POLICY_TR] ?? policy}` : ''}: bitiş net serveti (${country === 'tr' ? 'TL' : 'yerel para'}), eşleştirilmiş`, head, body));
    }
  // full five-number tables per version on the paired set
  for (let i = 0; i < V; i++) {
    const R = P.map((p) => p[i]).flatMap((d) => d.rows).filter((r) => r.country === 'tr');
    out.push(nwTable(`${names[i]}: yol × mod, tüm nesiller (TR, eşleştirilmiş küme${pols.length > 1 ? ', politikalar birlikte' : ''})`, R, (r) => `${r.route} · ${r.mode}`, routeLabel));
  }
  // lineage
  const lin = ROUTES.map((route) => {
    const pp = P.filter((p) => p[0].route === route);
    const row: (string | number)[] = [ROUTE_TR[route], pp.length, ...names.map((_, i) => (mean(pp.map((p) => p[i].gens)) || 0).toFixed(1)), ...names.map((_, i) => kn(pp.filter((p) => p[i].lineageEnd === 'no_heir').length, pp.length))];
    for (let i = 1; i < V; i++) {
      const d = pp.map((p) => {
        const a = p[i].rows[p[i].rows.length - 1];
        const b = p[i - 1].rows[p[i - 1].rows.length - 1];
        return loc(a, a.endNW) - loc(b, b.endNW);
      });
      row.push(`${m(pct(d, 0.5))}; ${kn(d.filter((x) => x > 0).length, d.length)} ↑`);
    }
    return row;
  }).filter((r) => (r[1] as number) > 0);
  out.push(table('Soy: ortalama nesil, varissiz biten, son nesil NW eş farkı', ['yol', 'eş', ...names.map((n) => `ort. nesil ${n}`), ...names.map((n) => `varissiz ${n}`), ...names.slice(1).map((n, i) => `son nesil Δ ${n} − ${names[i]}`)], lin));
  // outcomes per version (paired set), then on all runs
  for (const [title, sets] of [['eşleştirilmiş küme', names.map((_, i) => P.map((p) => p[i]))], ['tüm koşular (eşleşmeyenler dahil)', versions]] as const) {
    const body: (string | number)[][] = [];
    for (const mode of [...new Set(versions.flat().map((d) => d.mode))])
      for (let i = 0; i < V; i++) {
        for (const policy of pols) {
          const D = sets[i].filter((d) => d.mode === mode && d.country === 'tr' && pol(d) === policy);
          if (D.length) body.push([`${mode} · ${pols.length > 1 ? `${POLICY_TR[policy as keyof typeof POLICY_TR] ?? policy} · ` : ''}${names[i]}`, ...outcomeRows(D.flatMap((d) => d.rows), D)]);
        }
      }
    out.push(table(`Ayrı sonuç kategorileri, sürüm başına (TR, ${title})`, ['mod · sürüm', ...OUTCOME_HEAD], body, OUTCOME_NOTE));
  }
  for (let i = 0; i < V; i++) out.push(`### Hedef tablosu — ${names[i]} (eşleştirilmiş)\n\n` + targets(P.map((p) => p[i])));
  return out.join('\n\n');
}

// ------------------------------------------------------------------ CLI
const [a0, ...rest] = process.argv.slice(2);
if (a0 === 'compare') {
  // compare <out.md> <before> <after> [nameBefore nameAfter]
  const [outFile, b, a, nb = 'önce', na = 'sonra'] = rest;
  writeFileSync(outFile, `# Ekonomi — ${nb} / ${na}\n\n${compare(load([b]), load([a]), [nb, na])}\n`);
  console.log(`wrote ${outFile}`);
} else if (a0 === 'abc') {
  // abc <out.md> <A> <B> <C> [names=A,B,C]   (each a shard dir or all.jsonl[.gz]; a comma list of dirs is merged)
  const [outFile, A, B, C, names = 'A,B,C'] = rest;
  const vs = [A, B, C].filter(Boolean).map((x) => load(x.split(',')));
  writeFileSync(outFile, `# Ekonomi — üç sürüm (${names})\n\n${compareN(vs, names.split(',').slice(0, vs.length))}\n`);
  console.log(`wrote ${outFile}`);
} else if (a0) {
  const ds = load(rest);
  mkdirSync(a0, { recursive: true });
  writeFileSync(join(a0, 'all.jsonl'), ds.map((d) => JSON.stringify(d)).join('\n') + '\n');
  writeFileSync(join(a0, 'rows.csv'), csv(ds));
  writeFileSync(join(a0, 'dynasties.csv'), ['country,mode,route,style,klass,idx,seed,policy,gens,lineageEnd,ms', ...ds.map((d) => [d.country, d.mode, d.route, d.style, d.klass, d.idx, d.seed, pol(d), d.gens, d.lineageEnd, d.ms].join(','))].join('\n') + '\n');
  const ps = [...new Set(ds.map(pol))].sort((a, b) => POLICIES.indexOf(a as never) - POLICIES.indexOf(b as never));
  const main = ps.includes('random') ? 'random' : ps[0];
  // series.json: the main policy (random when present); series-<policy>.json for the others (charts.py reads any)
  writeFileSync(join(a0, 'series.json'), JSON.stringify(series(ds.filter((d) => pol(d) === main))));
  for (const p of ps) if (p !== main) writeFileSync(join(a0, `series-${p}.json`), JSON.stringify(series(ds.filter((d) => pol(d) === p))));
  const sections = ps.map((p) => {
    const dp = ds.filter((d) => pol(d) === p);
    const head = ps.length > 1 ? `# Politika: ${POLICY_TR[p as keyof typeof POLICY_TR] ?? p} (${p})\n\n` : '';
    return `${head}${tables(dp)}\n\n${gptCheck(dp)}\n\n${targets(dp)}`;
  });
  writeFileSync(join(a0, 'tables.md'), `# Ekonomi matris simülasyonu — tablolar\n\n${policyTables(ds)}\n\n${sections.join('\n\n')}\n`);
  console.log(`${ds.length} dynasties, ${ds.reduce((x, d) => x + d.rows.length, 0)} lives, policies ${ps.join(',')} -> ${a0}`);
}
