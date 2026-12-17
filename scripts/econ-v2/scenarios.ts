/**
 * Economy V2.1 (Doruk §10): the focused scenario tests the A/B/C runner (run-abc.sh) needs besides the matrix. Engine
 * only (no UI). Copies onto older trees with the rest of the harness: what a tree does not have is reported as
 * "yok (bu ağaçta yok)", never imitated.
 *
 *   npx vite-node scripts/econ-v2/scenarios.ts <cmd> <outDir> [n]
 *
 *   capacity   CONTROLLED TEST. Payment capacity by income source: the same household debt and the same usable income
 *              (₺600.000 a year) arriving as salary, pension, small-business profit, company distribution, rent,
 *              dividends or freelance work, plus money that is NOT income (a loan, an asset sale, an inheritance):
 *              does the engine call the household insolvent (debt-cascade insolventNow) and what income does it see.
 *   famloans   CONTROLLED TEST. Two family loans at once (GPT case: ₺240.000 from one family, then ₺340.000 from
 *              another): what the business records, what each lender paid, and what each gets back over 8 years.
 *   unemp      ENGINE SIMULATION. Unemployment and re-employment: a worker laid off at 40, out of work 1/3/6 years
 *              (turning the job board down), then looking every year; vs the same seed kept in work.
 *   bankrupt   ENGINE SIMULATION. Personal bankruptcy and recovery: a lavish low earner (barista, 30) starting 2/4/8
 *              years of living costs in debt, played to 60 under the random, cautious, balanced and waiter policies.
 *   handover   ENGINE SIMULATION. Business hand-over to the heir: small-business and job+business dynasties, 3
 *              generations: the business at the end of a life, what the heir holds after the take-over, and later.
 *   saves      CONTROLLED TEST. Old save loading: `saves make <dir>` writes real saves from this tree (mid-life, with a
 *              business, debts, a mortgage, an heir); `saves load <dir> <outDir>` opens them on this tree
 *              (save-guard checkGame), checks nothing was lost, and plays 10 more years.
 *   all        capacity, famloans, unemp, bankrupt, handover into <outDir>/<cmd>.{json,md}
 *
 * n = seeds per cell (default: unemp 20, bankrupt 20, handover 10, saves 6). Env SHARD=i/n plays every n-th seed.
 * Seeds: fixed lists from FNV hashes of the scenario name and the index (same on every tree).
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ageUp, choose, doActivity, newGame, playerAge } from '../../src/engine/game';
import { makeCtx } from '../../src/engine/context';
import { getCountry } from '../../src/engine/world';
import { createRng, type Rng } from '../../src/engine/rng';
import { activitiesFor, allJobs, packNetWorth } from '../../src/content/registry';
import { homeEquity } from '../../src/engine/economy';
import { EDUCATION_RANK, JOB_MAJORS, majorOf, salaryFor, setMajor } from '../../src/engine/careers';
import { applyToJob, jobListing, JOB_BOARD_EVENT } from '../../src/content/base/job-board';
import { saleValue, sideBiz } from '../../src/content/base/side-business';
import { checkGame } from '../../src/platform/save-guard';
import type { GameState, Profile } from '../../src/engine/types';
import { hash, HAS_BIZ_HISTORY, HAS_ECON, HARNESS, playDynasty, srcHas, type GenRow } from './bot';
import { policyAnswer, type Policy } from './policy';
import { setLifestyle } from '../../src/engine/game';

const TL = getCountry('tr').currency.rate;
const COL = getCountry('tr').costOfLiving;
const NA = 'yok (bu ağaçta yok)';
/** Optional engine module (absent on older trees: null). */
async function opt(rel: string): Promise<Record<string, any> | null> {
  if (!srcHas(rel)) return null;
  return (await import(/* @vite-ignore */ fileURLToPath(new URL(`../../src/${rel}`, import.meta.url)))) as Record<string, any>;
}
const [si, sn] = (process.env.SHARD ?? '0/1').split('/').map(Number);
const seeds = (name: string, n: number) => Array.from({ length: n }, (_, i) => i).filter((i) => i % sn === si).map((i) => ({ i, seed: hash(`scen|${name}|${i}`) }));
const pct = (xs: number[], q: number) => {
  if (!xs.length) return NaN;
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.max(0, Math.ceil(q * a.length) - 1))];
};
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const tl = (v: number) => (Number.isFinite(v) ? `${Math.round(v * TL).toLocaleString('tr-TR')} TL` : '-');
const kn = (k: number, n: number) => (n ? `${k}/${n} (${Math.round((100 * k) / n)}%)` : '-');
const table = (head: string[], rows: (string | number)[][]) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
const PROFILE: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false } };

// ------------------------------------------------------------------ a small bot for scripted lives
function life(seed: number, age: number): GameState {
  const s = newGame({ firstName: 'Ada', lastName: 'Deniz', gender: seed % 2 ? 'female' : 'male', countryId: 'tr', city: 'Mersin', seed }, PROFILE);
  s.player.birthYear = s.year - age;
  s.player.school = null;
  s.pending = null;
  return s;
}
function giveJob(s: GameState, jobId: string) {
  const p = s.player;
  const job = allJobs(s.enabledPacks).find((j) => j.id === jobId);
  if (!job) return;
  if (EDUCATION_RANK[p.education] < EDUCATION_RANK[job.education]) p.education = job.education;
  const m = JOB_MAJORS[jobId]?.[0];
  if (m && majorOf(p) !== m) setMajor(makeCtx(s), m);
  makeCtx(s).h.setJob(jobId);
}
type Answer = (ev: string, ids: string[]) => string | undefined;
function settle(s: GameState, rng: Rng, answer?: Answer) {
  let n = 0;
  while (s.pending && !s.dead && n++ < 40) {
    const opts = s.pending.choices.filter((c) => !c.disabled);
    if (!opts.length) {
      s.pending = null;
      break;
    }
    const ids = opts.map((x) => x.id);
    const want = answer?.(s.pending.eventId, ids);
    choose(s, want && ids.includes(want) ? want : rng.pick(opts).id);
  }
}
const has = (s: GameState, id: string) => activitiesFor(s.enabledPacks).some((a) => a.id === id);
function act(s: GameState, rng: Rng, id: string, answer?: Answer) {
  if (s.dead || s.pending || !has(s, id)) return;
  doActivity(s, id);
  settle(s, rng, answer);
}
const nw = (s: GameState) => s.player.money + homeEquity(s.player.home) + packNetWorth(s);
const econ = (s: GameState) => (s.player.ext?.econ ?? {}) as Record<string, number | undefined>;
/** One year: answer what is pending, age up, answer again. */
function year(s: GameState, rng: Rng, answer?: Answer, before?: () => void) {
  settle(s, rng, answer);
  before?.();
  if (s.dead) return;
  ageUp(s);
  settle(s, rng, answer);
}
const salaryNow = (s: GameState) => {
  const j = s.player.jobId ? allJobs(s.enabledPacks).find((x) => x.id === s.player.jobId) : undefined;
  return j ? salaryFor(j, s.player.jobLevel, getCountry(s.player.countryId).wageFactor, s.player.jobYears) : 0;
};

// ------------------------------------------------------------------ capacity
async function capacity() {
  const dc = await opt('content/base/debt-cascade.ts');
  if (!dc?.insolventNow) return { label: 'kontrollü test', available: false, md: `Ödeme gücü karşılaştırması: ${NA} (borç kademesi / ödeme güçlüğü testi bu ağaçta yok).` };
  const income = 600_000 / TL;
  const debts = [600_000, 1_300_000, 2_500_000].map((x) => x / TL);
  type Src = { id: string; tr: string; income: boolean; setup: (s: GameState) => void };
  const ledger = (k: string) => (s: GameState) => {
    s.player.cashLedger = [{ year: s.year, countryId: 'tr', opening: s.player.money, closing: s.player.money, credits: { [k]: income }, debits: {} } as never];
  };
  const budget = (pay: number, support: number) => (s: GameState) => {
    ((s.player.ext ??= {}).engine ??= {} as never);
    (s.player.ext.engine as Record<string, unknown>).budget = { year: s.year, pay, support, cost: 0 };
  };
  const srcs: Src[] = [
    { id: 'pay', tr: 'maaş (net)', income: true, setup: (s) => { giveJob(s, 'teacher'); budget(income, 0)(s); } },
    { id: 'pension', tr: 'emekli aylığı', income: true, setup: (s) => { s.player.retired = true; s.player.birthYear = s.year - 66; budget(0, income)(s); } },
    { id: 'side', tr: 'küçük işletme kârı', income: true, setup: ledger('side') },
    { id: 'companyDistribution', tr: 'işletmeden eve dağıtım', income: true, setup: ledger('companyDistribution') },
    { id: 'rentIn', tr: 'kira geliri', income: true, setup: ledger('rentIn') },
    { id: 'divIn', tr: 'temettü', income: true, setup: ledger('divIn') },
    { id: 'work', tr: 'serbest meslek / iş geliri', income: true, setup: ledger('work') },
    { id: 'loan', tr: 'kredi girişi (gelir değil)', income: false, setup: ledger('loan') },
    { id: 'assetSale', tr: 'mal satışı (gelir değil)', income: false, setup: ledger('assetSale') },
    { id: 'inheritance', tr: 'miras (gelir değil)', income: false, setup: ledger('inheritance') },
    { id: 'none', tr: 'hiç gelir yok', income: false, setup: () => {} },
  ];
  const rows: (string | number)[][] = [];
  const raw: Record<string, unknown>[] = [];
  for (const src of srcs) {
    const cells: (string | number)[] = [src.tr];
    for (const d of debts) {
      const s = life(hash(`cap|${src.id}`), 45);
      s.player.money = -d;
      src.setup(s);
      const c = makeCtx(s);
      const ins = !!dc.insolventNow(c);
      const seen = typeof dc.yearIncome === 'function' ? dc.yearIncome(c) : null;
      raw.push({ src: src.id, debtTL: Math.round(d * TL), insolvent: ins, incomeSeenTL: seen === null ? null : Math.round(seen * TL) });
      cells.push(`${ins ? 'ÖDEME GÜÇLÜĞÜ' : 'ödeyebilir'}${seen === null ? '' : ` (görülen gelir ${tl(seen)})`}`);
    }
    rows.push(cells);
  }
  const md = [
    '**Kontrollü test** (motor fonksiyonu, oyun oynanmadı). Aynı hane: 45 yaş, Mersin, yılda 600.000 TL kullanılabilir para; yalnız kaynağı değişir.',
    'Beklenen (Doruk §1): aynı kullanılabilir gelir + aynı borçta kaynak tek başına ödeme güçlüğü yaratmamalı; kredi girişi, mal satışı ve miras düzenli gelir sayılmamalı.',
    '"görülen gelir": borç kademesinin gördüğü yıllık gelir (yalnız bu fonksiyonu dışa açan ağaçta).',
    table(['para nereden geliyor', ...debts.map((d) => `borç ${tl(d)}`)], rows),
  ].join('\n\n');
  return { label: 'kontrollü test', available: true, raw, md };
}

// ------------------------------------------------------------------ two family loans
async function famloans() {
  const sb = await opt('content/base/side-business.ts');
  const so = await opt('content/base/shop-owner.ts');
  const gap = so?.gapEvent as { choices?: { id: string; hidden?: (c: unknown) => boolean; resolve: (c: unknown) => unknown }[] } | undefined;
  const fl = gap?.choices?.find((x) => x.id === 'family_loan');
  if (!sb || !fl || !srcHas('engine/households.ts')) return { label: 'kontrollü test', available: false, md: `Aynı anda birden fazla aile kredisi: ${NA} (dükkân açığı / aile kredisi bu ağaçta yok).` };
  const hh = (id: string, name: string, cash: number, kind: string) => ({ id, kind, name, anchorId: 'x-' + id, headId: 'x-' + id, memberIds: [], spouses: {}, parentsOf: {}, gone: {}, cash, band: 'comfortable', since: 2000, lastYear: 2000, bond: 60, tie: { byId: 'p', byName: 'Ali', gen: 1, y: 2000 }, decisions: [], log: [] });
  const s = life(11, 40);
  s.player.stats = { ...s.player.stats, health: 95, smarts: 60, happiness: 70 };
  const A = hh('hA', 'Yıldız', 40 * COL, 'parents');
  const B = hh('hB', 'Demir', 2 * COL, 'sibling');
  (s as unknown as { households: unknown }).households = { salt: 1, nextId: 3, list: [A, B], people: {} };
  const b: Record<string, any> = { kind: 'bakery', level: 2, since: s.year - 10, rep: 60, last: 0, kit: 22_500, cash: 0, market: 1, payables: 240_000 / TL };
  (s.player.ext ??= {}).side = b;
  const owed = () => (typeof sb.famOwed === 'function' ? sb.famOwed(b) : Math.round(b.famLoan?.left ?? 0));
  const list = () => (typeof sb.famLoansOf === 'function' ? sb.famLoansOf(b) : b.famLoan ? [b.famLoan] : []).map((f: Record<string, any>) => `${f.name ?? f.hhId ?? '?'} ${tl(f.left)}`).join(', ');
  const a0 = A.cash;
  const okA = !fl.hidden?.(makeCtx(s));
  if (okA) fl.resolve(makeCtx(s));
  const lentA = a0 - A.cash;
  A.cash = COL;
  B.cash = 40 * COL;
  b.payables = (b.payables ?? 0) + 340_000 / TL;
  const b0 = B.cash;
  const okB = !fl.hidden?.(makeCtx(s));
  if (okB) fl.resolve(makeCtx(s));
  const lentB = b0 - B.cash;
  const afterBoth = owed();
  const recorded = list();
  // eight booked years at an ordinary luck with a full till
  let gotA = 0;
  let gotB = 0;
  for (let i = 0; i < 8; i++) {
    s.year++;
    delete b.payables;
    delete b.overdue;
    b.cash = 50 * COL;
    if (sb.SHOP_SIM) sb.SHOP_SIM.luck = () => 1;
    const ca = A.cash;
    const cb = B.cash;
    sb.sideOnYear(makeCtx(s));
    gotA += A.cash - ca;
    gotB += B.cash - cb;
  }
  if (sb.SHOP_SIM) sb.SHOP_SIM.luck = undefined;
  const raw = { lentA_TL: Math.round(lentA * TL), lentB_TL: Math.round(lentB * TL), recordedOwedTL: Math.round(afterBoth * TL), backA_TL: Math.round(gotA * TL), backB_TL: Math.round(gotB * TL), leftTL: Math.round(owed() * TL), secondAllowed: okB };
  const md = [
    '**Kontrollü test** (GPT vakası). 40 yaş fırıncı, 2. seviye fırın; önce 240.000 TL açık birinci aileden (Yıldız), sonra 340.000 TL açık ikinci aileden (Demir) aile kredisiyle kapatılır; ardından 8 olağan yıl.',
    table(['ölçü', 'değer'], [
      ['birinci aileden çıkan', tl(lentA)],
      ['ikinci aileden çıkan', okB ? tl(lentB) : 'ikinci kredi engellendi (açık kredi varken farklı aile)'],
      ['ailelerden çıkan toplam', tl(lentA + lentB)],
      ['işletmenin kaydettiği aile borcu', `${tl(afterBoth)} (${recorded || '-'})`],
      ['kayıp (çıkan − kaydedilen)', tl(lentA + lentB - afterBoth)],
      ['8 yılda birinci aileye dönen', tl(gotA)],
      ['8 yılda ikinci aileye dönen', tl(gotB)],
      ['8 yıl sonra kalan borç', tl(owed())],
      ['fazla tahsilat (dönen − çıkan, + ise fazla)', tl(gotA + gotB - (lentA + lentB))],
    ]),
    'Not: aile kredisinin vadesi/faizi ağaca göre değişebilir; "fazla tahsilat" faizsiz anapara varsayımıyla okunur.',
  ].join('\n\n');
  return { label: 'kontrollü test', available: true, raw, md };
}

// ------------------------------------------------------------------ unemployment and re-employment
function unemp(n: number) {
  const JOBS = ['teacher', 'barista', 'mechanic', 'nurse'];
  const GAPS = [1, 3, 6];
  const out: Record<string, unknown>[] = [];
  for (const job of JOBS)
    for (const { i, seed } of seeds(`unemp|${job}`, n)) {
      const s = life(seed, 30);
      const rng = createRng(hash(`unemp-bot|${seed}`));
      giveJob(s, job);
      setLifestyle(s, 'normal');
      for (let y = 0; y < 10 && !s.dead; y++) year(s, rng);
      if (s.dead || !s.player.jobId) continue;
      const base = JSON.stringify(s);
      const pay0 = salaryNow(s);
      const job0 = s.player.jobId;
      const run = (gap: number | null) => {
        const t: GameState = JSON.parse(base);
        const r = createRng(hash(`unemp-bot|${seed}|after`));
        if (gap !== null) makeCtx(t).h.setJob(null);
        let back: number | null = null;
        let pay1 = 0;
        let negCash = 0;
        const refuse: Answer = (ev) => (ev === JOB_BOARD_EVENT ? 'none' : undefined);
        const seek: Answer = (ev, ids) => (ev === JOB_BOARD_EVENT ? (ids.includes('job0') ? applyToJob(t, bestOpen(t) ?? '') ?? 'none' : 'none') : undefined);
        for (let y = 0; y < 15 && !t.dead; y++) {
          const out_ = gap !== null && y < gap;
          year(t, r, out_ ? refuse : seek, () => {
            if (out_ && t.player.jobId) makeCtx(t).h.setJob(null);
            if (!out_ && gap !== null && !t.player.jobId && bestOpen(t)) act(t, r, 'job_search', seek);
          });
          if (t.player.money < 0) negCash++;
          if (gap !== null && back === null && !out_ && t.player.jobId) {
            back = y + 1 - gap;
            pay1 = salaryNow(t);
          }
        }
        return { back, pay1, nw55: t.dead ? null : nw(t), negCash, jobEnd: t.player.jobId, joblessMax: HAS_ECON ? (econ(t).joblessMax ?? 0) : null };
      };
      const ctl = run(null);
      for (const g of GAPS) out.push({ job, i, seed, gap: g, job0, pay0, ...run(g), ctlNW55: ctl.nw55 });
    }
  const rows: (string | number)[][] = [];
  for (const job of JOBS)
    for (const g of GAPS) {
      const x = out.filter((r) => r.job === job && r.gap === g) as { back: number | null; pay1: number; pay0: number; nw55: number | null; ctlNW55: number | null; negCash: number }[];
      if (!x.length) continue;
      const back = x.filter((r) => r.back !== null);
      const paired = x.filter((r) => r.nw55 !== null && r.ctlNW55 !== null);
      rows.push([job, g, x.length, kn(back.filter((r) => (r.back ?? 99) <= 1).length, x.length), kn(back.filter((r) => (r.back ?? 99) <= 5).length, x.length), back.length ? (mean(back.map((r) => r.back!)) ).toFixed(1) : '-', back.length ? `%${Math.round(100 * pct(back.map((r) => r.pay1 / Math.max(1, r.pay0)), 0.5))}` : '-', paired.length ? tl(pct(paired.map((r) => r.nw55! - r.ctlNW55!), 0.5)) : '-', (mean(x.map((r) => r.negCash)) || 0).toFixed(1)]);
    }
  const md = [
    `**Motor simülasyonu.** 30 yaşında işe giren (normal yaşam), 40'ında işten çıkarılır; ${GAPS.join('/')} yıl iş ilanlarını reddeder, sonra her yıl iş arar (en iyi ücret × şans). Kontrol: aynı tohum, işten çıkmadan. 15 yıl izlenir.`,
    table(['meslek', 'boşluk (yıl)', 'n', 'boşluktan sonraki ilk yıl işte', '5 yıl içinde işte', 'işe dönüş ort. yıl', 'yeni brüt ücret / eski (medyan)', '55 yaş NW farkı (eş, medyan)', 'ort. eksi nakit yılı'], rows),
  ].join('\n\n');
  return { label: 'motor simülasyonu', available: true, raw: out, md };
}
function bestOpen(s: GameState): string | undefined {
  const odds = { high: 0.75, medium: 0.45, low: 0.15 } as const;
  return jobListing(makeCtx(s)).filter((r) => r.qualifies && !r.partTime).sort((x, z) => z.salary * odds[z.odds] - x.salary * odds[x.odds])[0]?.id;
}

// ------------------------------------------------------------------ personal bankruptcy and recovery
function bankrupt(n: number) {
  const POL: Policy[] = ['random', 'cautious', 'balanced', 'waiter'];
  const K = [2, 4, 8];
  const out: Record<string, unknown>[] = [];
  for (const k of K)
    for (const pol of POL)
      for (const { i, seed } of seeds(`bankrupt|${k}`, n)) {
        const s = life(seed, 30);
        const rng = createRng(hash(`bk-bot|${seed}|${pol}`));
        giveJob(s, 'barista');
        setLifestyle(s, 'lavish');
        s.player.money = -k * COL;
        const answer: Answer = (ev, ids) => policyAnswer(pol, ev, ids);
        let negNW = 0;
        let firstPos: number | null = null;
        let nw45: number | null = null;
        for (let y = 0; y < 30 && !s.dead; y++) {
          year(s, rng, answer);
          const w = nw(s);
          if (w < 0) negNW++;
          else if (firstPos === null) firstPos = y + 1;
          if (playerAge(s) === 45) nw45 = w;
        }
        const e = econ(s);
        out.push({ k, pol, i, seed, dead: !!s.dead, nw60: nw(s), nw45, negNW, firstPos, bankrupt: HAS_ECON ? (e.bankrupt ?? 0) : null, bankruptY: e.bankruptY ?? null, recoverYears: e.recoverYears ?? null, insolventTotal: HAS_ECON ? (e.insolventTotal ?? 0) : null });
      }
  const rows: (string | number)[][] = [];
  for (const k of K)
    for (const pol of POL) {
      const x = out.filter((r) => r.k === k && r.pol === pol) as { bankrupt: number | null; recoverYears: number | null; nw60: number; firstPos: number | null; insolventTotal: number | null }[];
      if (!x.length) continue;
      const bk = x.filter((r) => (r.bankrupt ?? 0) > 0);
      rows.push([`${k} yıl gider`, pol, x.length, HAS_ECON ? kn(bk.length, x.length) : NA, HAS_ECON ? kn(bk.filter((r) => r.recoverYears !== null).length, bk.length) : NA, bk.filter((r) => r.recoverYears !== null).length ? pct(bk.filter((r) => r.recoverYears !== null).map((r) => r.recoverYears!), 0.5) : '-', HAS_ECON ? (mean(x.map((r) => r.insolventTotal ?? 0)) || 0).toFixed(1) : NA, kn(x.filter((r) => r.firstPos !== null).length, x.length), tl(pct(x.map((r) => r.nw60), 0.5)), kn(x.filter((r) => r.nw60 < 0).length, x.length)]);
    }
  const md = [
    '**Motor simülasyonu.** 30 yaş barista, gösterişli yaşam, başlangıçta 2/4/8 yıllık yaşam gideri kadar borç (TR yıllık gider ≈ ' + tl(COL) + '); 60 yaşına kadar oynanır. Borç kademesi kararları politikaya göre (rastgele, temkinli, dengeli, bekleyen).',
    'Kişisel iflas = hanenin borç iflası (debt-cascade, p.ext.econ); işletme iflası değildir. "İflastan toparlanma": motorun kaydı (iflastan sonra net servetin yarım yıllık gideri geçtiği yıl). "Net servet ≥ 0\'a çıktı": simülasyonun kendi ölçüsü, her ağaçta.',
    table(['başlangıç borcu', 'politika', 'n', 'kişisel iflas yaşayan', 'iflastan toparlanan', 'toparlanma medyan yıl', 'ort. ödeme güçlüğü yılı', 'net servet ≥ 0\'a çıktı', '60 yaş NW medyan', '60\'ta net borçlu'], rows),
  ].join('\n\n');
  return { label: 'motor simülasyonu', available: true, raw: out, md };
}

// ------------------------------------------------------------------ business hand-over to the heir
function handover(n: number) {
  const out: Record<string, unknown>[] = [];
  for (const route of ['smallbiz', 'jobbiz', 'mechanic'] as const)
    for (const policy of ['random', 'manager'] as Policy[])
      for (const { i } of seeds(`handover|${route}`, n)) {
        let endBiz: { kind: string; level: number; value: number } | null = null;
        const lives: Record<string, unknown>[] = [];
        playDynasty({
          mode: 'real', route, style: 'normal', klass: 'middle', country: 'tr', idx: 100 + i, gens: 3, policy,
          onLifeEnd: (s) => {
            const b = sideBiz(s.player) as { kind: string; level: number } | undefined;
            endBiz = b ? { kind: b.kind, level: b.level, value: saleValue(makeCtx(s), b as never) } : null;
          },
          onHeir: (s, prev: GenRow) => {
            const b = sideBiz(s.player) as { kind: string; level: number } | undefined;
            lives.push({ gen: prev.gen, handedOver: prev.handedOver, endBiz, heirBiz: b ? { kind: b.kind, level: b.level, value: saleValue(makeCtx(s), b as never) } : null, heirAge: playerAge(s) });
          },
        }).rows.forEach((r) => {
          const l = lives.find((x) => x.gen === r.gen - 1);
          if (l) Object.assign(l, { heirBizYears: r.bizYears, heirBizInherited: r.bizInherited ?? null, heirBizClosed: r.bizClosed ?? null, heirBizSold: r.bizSold ?? null, heirBizLiquidated: r.bizLiquidated ?? null, heirEndBizValue: r.bizValue, heirEndNW: r.endNW });
        });
        for (const l of lives) out.push({ route, policy, i, ...l });
      }
  const rows: (string | number)[][] = [];
  for (const route of ['smallbiz', 'jobbiz', 'mechanic'])
    for (const policy of ['random', 'manager']) {
      const x = out.filter((r) => r.route === route && r.policy === policy) as { endBiz: { value: number } | null; heirBiz: { value: number } | null; heirBizYears?: number; heirBizClosed?: number | null; heirBizSold?: number | null; heirBizLiquidated?: number | null; heirEndBizValue?: number }[];
      const withBiz = x.filter((r) => r.endBiz);
      const got = withBiz.filter((r) => r.heirBiz);
      const h = got.filter((r) => r.heirBizClosed !== null && r.heirBizClosed !== undefined);
      rows.push([route, policy, x.length, kn(withBiz.length, x.length), kn(got.length, withBiz.length), got.length ? `${tl(pct(got.map((r) => r.endBiz!.value), 0.5))} → ${tl(pct(got.map((r) => r.heirBiz!.value), 0.5))}` : '-', kn(got.filter((r) => (r.heirEndBizValue ?? 0) > 0).length, got.length), HAS_BIZ_HISTORY ? `${kn(h.filter((r) => (r.heirBizClosed ?? 0) > 0).length, h.length)} / ${kn(h.filter((r) => (r.heirBizSold ?? 0) > 0).length, h.length)} / ${kn(h.filter((r) => (r.heirBizLiquidated ?? 0) > 0).length, h.length)}` : NA]);
    }
  const md = [
    '**Motor simülasyonu.** Gerçek mod, normal yaşam, orta sınıf, 3 kuşak (matris botu, tohumlar idx 100+). Bir hayat işletmeyle biterse varis devraldı mı, değer ne oldu, varisin hayatı sonunda işletme hâlâ var mı.',
    table(['yol', 'politika', 'devir (n)', 'işletmeyle biten hayat', 'varis işletmeyi aldı', 'satış değeri medyan: devirden önce → sonra', 'varisin hayatı sonunda işletme hâlâ var', 'varis: kapattı / sattı / tasfiye'], rows),
  ].join('\n\n');
  return { label: 'motor simülasyonu', available: true, raw: out, md };
}

// ------------------------------------------------------------------ old saves
function savesMake(dir: string, n: number) {
  mkdirSync(dir, { recursive: true });
  let k = 0;
  for (const route of ['smallbiz', 'jobbiz', 'doctor', 'mechanic', 'unemployed'] as const)
    for (const { i } of seeds(`saves|${route}`, n)) {
      const taken = new Set<string>();
      playDynasty({
        mode: 'real', route, style: i % 2 ? 'lavish' : 'normal', klass: (['poor', 'middle', 'rich'] as const)[i % 3], country: 'tr', idx: 200 + i, gens: 2,
        onYear: (s, gen) => {
          const a = playerAge(s);
          const tag = `${gen}-${a}`;
          if (![30, 45, 60].includes(a) || taken.has(tag)) return;
          taken.add(tag);
          const file = join(dir, `${route}-${i}-g${gen}-a${a}.json`);
          writeFileSync(file, JSON.stringify({ meta: { harness: HARNESS, route, i, gen, age: a, money: s.player.money, nw: nw(s), biz: !!sideBiz(s.player), owned: s.player.home.owned }, game: s }));
          k++;
        },
      });
    }
  return { label: 'kontrollü test', available: true, md: `${k} kayıt yazıldı: ${dir}` };
}
function savesLoad(dir: string) {
  // the save files written by `saves make` (not its own summary saves.json)
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'saves.json') : [];
  const fx = fileURLToPath(new URL('../../tests/packs/fixtures/', import.meta.url));
  const fixtures = existsSync(fx) ? readdirSync(fx).filter((f) => f.endsWith('.json')).map((f) => join(fx, f)) : [];
  const res: Record<string, unknown>[] = [];
  for (const f of [...files.map((x) => join(dir, x)), ...fixtures]) {
    const raw = JSON.parse(readFileSync(f, 'utf8'));
    const game = raw.game ?? raw;
    const money0 = game.player?.money;
    const ext0 = Object.keys(game.player?.ext ?? {});
    const r: Record<string, unknown> = { file: f.split('/').pop(), fixture: fixtures.includes(f) };
    try {
      const c = checkGame(JSON.parse(JSON.stringify(game)));
      r.ok = c.ok;
      if (!c.ok) {
        r.problems = c.problems;
        res.push(r);
        continue;
      }
      const s = c.game as GameState;
      r.repaired = (c as { repaired?: string[] }).repaired ?? [];
      r.moneySame = Math.abs(s.player.money - money0) < 1e-6;
      r.extKept = ext0.every((k) => k in (s.player.ext ?? {}));
      r.nw0 = nw(s);
      const rng = createRng(hash(`load|${r.file}`));
      for (let y = 0; y < 10 && !s.dead; y++) year(s, rng);
      r.played = true;
      r.nw10 = nw(s);
      r.again = checkGame(JSON.parse(JSON.stringify(s))).ok;
    } catch (e) {
      r.error = String((e as Error).message).slice(0, 200);
    }
    res.push(r);
  }
  const ok = res.filter((r) => r.ok && r.played && r.again && r.moneySame && r.extKept);
  const md = [
    '**Kontrollü test.** Başka (eski) bir ağaçta yazılmış gerçek kayıtlar bu ağaçta açılır (save-guard checkGame), para ve paket alanları korunmuş mu bakılır, 10 yıl daha oynanır, sonra kayıt yeniden denetlenir. Depodaki kayıt fikstürleri (tests/packs/fixtures) de eklenir.',
    table(['ölçü', 'değer'], [
      ['kayıt', res.length],
      ['açıldı (checkGame ok)', kn(res.filter((r) => r.ok).length, res.length)],
      ['para aynı', kn(res.filter((r) => r.moneySame).length, res.filter((r) => r.ok).length)],
      ['paket alanları korunmuş', kn(res.filter((r) => r.extKept).length, res.filter((r) => r.ok).length)],
      ['10 yıl oynandı, yine geçerli kayıt', kn(res.filter((r) => r.played && r.again).length, res.filter((r) => r.ok).length)],
      ['hepsi tamam', kn(ok.length, res.length)],
      ['hata', res.filter((r) => r.error || r.ok === false).map((r) => `${r.file}: ${r.error ?? (r.problems as string[]).join(', ')}`).join('; ') || '-'],
    ]),
  ].join('\n\n');
  return { label: 'kontrollü test', available: true, raw: res, md };
}

// ------------------------------------------------------------------ CLI
const TITLES: Record<string, string> = {
  capacity: 'Gelir kaynakları arasında ödeme gücü', famloans: 'Aynı anda birden fazla aile kredisi', unemp: 'İşsizlik ve yeniden işe giriş',
  bankrupt: 'Kişisel iflas ve toparlanma', handover: 'İşletmenin varise devri', saves: 'Eski kayıt yükleme',
};
type Res = { label: string; available: boolean; md: string; raw?: unknown };
function write(outDir: string, cmd: string, r: Res) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, `${cmd}.json`), JSON.stringify({ cmd, harness: HARNESS, shard: `${si}/${sn}`, available: r.available, raw: r.raw ?? null }, null, 1));
  writeFileSync(join(outDir, `${cmd}.md`), `## ${TITLES[cmd] ?? cmd} (${r.label})\n\n${r.md}\n`);
  console.log(`${cmd}: ${r.available ? 'ok' : 'not on this tree'} -> ${join(outDir, cmd)}.md`);
}
const [cmd = 'all', outDir = 'scen-out', a3, a4] = process.argv.slice(2);
const N = (d: number) => (a3 && /^\d+$/.test(a3) ? Number(a3) : d);
const t0 = Date.now();
if (cmd === 'saves') {
  // saves make <dir> [n] | saves load <dir> <outDir>
  if (outDir === 'make') write(a3 ?? 'saves', 'saves', savesMake(a3 ?? 'saves', a4 ? Number(a4) : 6));
  else if (outDir === 'load') write(a4 ?? 'scen-out', 'saves', savesLoad(a3 ?? 'saves'));
  else throw new Error('saves make <dir> [n] | saves load <dir> <outDir>');
} else {
  const all = cmd === 'all' ? ['capacity', 'famloans', 'unemp', 'bankrupt', 'handover'] : [cmd];
  for (const c of all) {
    if (c === 'capacity') write(outDir, c, await capacity());
    else if (c === 'famloans') write(outDir, c, await famloans());
    else if (c === 'unemp') write(outDir, c, unemp(N(20)));
    else if (c === 'bankrupt') write(outDir, c, bankrupt(N(20)));
    else if (c === 'handover') write(outDir, c, handover(N(10)));
    else throw new Error(`unknown scenario ${c}`);
  }
}
console.log(`done in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
