import type { Ctx } from '../content/types';
import type { ChildInvest, GameState, Person } from './types';
import type { JobDef } from './careers';
import { getCountry } from './world';
import { HOME_TIERS } from './home';
import { dat, gen } from '../i18n/tr-grammar';
import { fmtMoneyShort } from './context';

export type { ChildInvest };

// Money for the next generation (Doruk, 2026-12-10: "once the house and the car are bought, money has no point").
// A dynasty game's money should buy the heir a better start. Three sinks on top of the existing systems, all paid
// from savings and all bounded: lessons and study abroad for a child (smarts, a degree, a better first job), starting
// capital or a flat for a grown child (the heir starts ahead), and heirloom restoration (legacy, content/base).
// Prices follow the country's cost of living (Türkiye: ₺300K a year), so they mean the same in every country.

/** Private lessons for a school-age child: a fifth of a year's living costs (Türkiye ₺60K). */
export const TUTOR_COL = 0.2;
/** University abroad: four years of living costs (Türkiye ₺1.2M). */
export const ABROAD_COL = 4;
/** One gift of starting capital: a year of living costs (Türkiye ₺300K). */
export const CAPITAL_COL = 1;
/** Smarts a child needs before a university abroad takes them. */
export const ABROAD_MIN_SMARTS = 35;
/** Legacy points for each heirloom restored in a life (closeLife). */
export const RESTORE_LEGACY = 60;

const col = (s: GameState) => getCountry(s.player.countryId).costOfLiving;
export const tutorCost = (s: GameState) => Math.round(col(s) * TUTOR_COL);
export const abroadCost = (s: GameState) => Math.round(col(s) * ABROAD_COL);
export const capitalGift = (s: GameState) => Math.round(col(s) * CAPITAL_COL);
/** A flat, at the price the housing listings ask (content/base/activities-home.ts tierPrice). */
export const flatPrice = (s: GameState) => Math.round((HOME_TIERS.find((t) => t.id === 'flat')!.price ?? 0) * (col(s) / 17000));

export const investOf = (q: Person): ChildInvest => q.invest ?? {};
function setInvest(q: Person, patch: Partial<ChildInvest>): ChildInvest {
  q.invest = { ...(q.invest ?? {}), ...patch };
  return q.invest;
}

/** A child who studied abroad starts one rung higher (capped at the top of the ladder). */
export const rungBonus = (q: Person, titles: number, level: number) => Math.min(titles - 1, level + (investOf(q).abroad ? 1 : 0));

/** For a relative who studied abroad: the best-paid job they qualify for (the one their degree opens). */
export function bestJob(q: Person, pool: JobDef[], picked: JobDef): JobDef {
  if (!investOf(q).abroad || pool.length < 2) return picked;
  return pool.reduce((a, b) => (b.baseSalary > a.baseSalary ? b : a), picked);
}

/**
 * What the heir brings of their own from the family's gifts: the capital, and the flat when it is not their home.
 * When the family home goes to them, they sell their flat and keep the money. No RNG.
 */
export function giftsToHeir(s: GameState, q: Person): number {
  const inv = investOf(q);
  return Math.round((inv.capital ?? 0) + (s.player.home.owned ? inv.home ?? 0 : 0));
}

/** The flat the family bought this heir, when they move into it as the family's home (the parents rented). */
export const heirOwnFlat = (s: GameState, q: Person): number => (s.player.home.owned ? 0 : investOf(q).home ?? 0);

// ---------------------------------------------------------------- the child interactions (engine/interactions.ts)

type Run = (c: Ctx, p: Person) => string;
interface InvestDef {
  id: string;
  label: (c: Ctx) => string;
  /** Shown only for children this applies to (the age range, once-only things already done). */
  shown: (c: Ctx, p: Person) => boolean;
  cost: (s: GameState) => number;
  /** A reason it cannot be done now other than money, or undefined. */
  blocked?: (c: Ctx, p: Person) => [string, string] | undefined;
  run: Run;
}

const usedThisYear = (c: Ctx, p: Person, id: string) => (c.p.actionsThisYear[`rel:${p.id}:${id}`] ?? 0) > 0;
const fmt = (c: Ctx, n: number) => c.h.fmt(n);
const short = (c: Ctx, n: number) => fmtMoneyShort(n, c.p.countryId, c.lang);

export const INVEST: InvestDef[] = [
  {
    id: 'tutor',
    label: (c) => c.t(`Pay for private lessons (${short(c, tutorCost(c.s))})`, `Özel ders aldır (${short(c, tutorCost(c.s))})`),
    shown: (c, p) => c.h.ageOf(p) >= 6 && c.h.ageOf(p) <= 17,
    cost: tutorCost,
    blocked: (c, p) => (usedThisYear(c, p, 'tutor') ? ['Already paid for this year', 'Bu yıl zaten ödendi'] : undefined),
    run: (c, p) => {
      const cost = tutorCost(c.s);
      c.h.money(-cost, 'education');
      // more help for a child who is behind than for one already at the top
      const gain = Math.max(1, Math.round((100 - p.stats.smarts) * 0.1));
      p.stats.smarts = Math.min(100, p.stats.smarts + gain);
      const years = (investOf(p).tutor ?? 0) + 1;
      setInvest(p, { tutor: years });
      c.h.closeness(p.id, 3);
      const N = p.firstName;
      const lines: [string, string][] = [
        [`You paid ${fmt(c, cost)} for a year of private lessons for ${N}. The grades came up; the complaining did not stop.`, `${dat(N)} bir yıllık özel ders için ${fmt(c, cost)} ödedin. Notlar yükseldi, söylenmeler bitmedi.`],
        [`${N} spent the year's Saturdays with a tutor (${fmt(c, cost)}). By spring ${c.h.he(p)} was explaining fractions to you.`, `${N} bu yılın cumartesilerini bir öğretmenle geçirdi (${fmt(c, cost)}). Bahara doğru kesirleri sana o anlatıyordu.`],
        [`A course for ${N}: ${fmt(c, cost)} and a lot of evenings. It showed in the report card.`, `${N} için dershane: ${fmt(c, cost)} ve bir sürü akşam. Karnede belli oldu.`],
      ];
      const [en, tr] = lines[c.rng.int(0, lines.length - 1)];
      return c.t(en, tr) + c.t(` (+${gain} Smarts for ${N})`, ` (${N}: +${gain} Zekâ)`);
    },
  },
  {
    id: 'abroad',
    label: (c) => c.t(`Pay for university abroad (${short(c, abroadCost(c.s))})`, `Yurt dışında okut (${short(c, abroadCost(c.s))})`),
    shown: (c, p) => {
      const a = c.h.ageOf(p);
      return a >= 17 && a <= 21 && !investOf(p).abroad && p.jobId === undefined;
    },
    cost: abroadCost,
    blocked: (_c, p) => (p.stats.smarts < ABROAD_MIN_SMARTS ? [`Needs Smarts ${ABROAD_MIN_SMARTS}+`, `Zekâ ${ABROAD_MIN_SMARTS}+ gerekir`] : undefined),
    run: (c, p) => {
      const cost = abroadCost(c.s);
      c.h.money(-cost, 'education');
      setInvest(p, { abroad: true });
      p.education = 'university';
      p.stats.smarts = Math.min(100, p.stats.smarts + 6);
      c.h.closeness(p.id, 10);
      c.h.stat('happiness', 2);
      const N = p.firstName;
      return c.t(
        `You paid ${fmt(c, cost)} so ${N} could study abroad. At the airport ${c.h.he(p)} hugged you twice. ${N} will start working life with a better degree and a better first job.`,
        `${gen(N)} yurt dışında okuması için ${fmt(c, cost)} ödedin. Havaalanında sana iki kez sarıldı. İş hayatına daha iyi bir diploma ve daha iyi bir ilk işle başlayacak.`,
      );
    },
  },
  {
    id: 'capital',
    label: (c) => c.t(`Give starting capital (${short(c, capitalGift(c.s))})`, `Hayata başlama sermayesi ver (${short(c, capitalGift(c.s))})`),
    shown: (c, p) => c.h.ageOf(p) >= 18,
    cost: capitalGift,
    blocked: (c, p) => (usedThisYear(c, p, 'capital') ? ['Already helped this year', 'Bu yıl zaten yardım ettin'] : undefined),
    run: (c, p) => {
      const amt = capitalGift(c.s);
      c.h.money(-amt, 'family');
      const total = (investOf(p).capital ?? 0) + amt;
      setInvest(p, { capital: total, gifts: [...(investOf(p).gifts ?? []), { y: c.s.year, amt }] });
      c.h.closeness(p.id, 6);
      c.h.stat('happiness', 2);
      const N = p.firstName;
      return c.t(
        `You transferred ${fmt(c, amt)} to ${N} "to get started". In all you have given ${fmt(c, total)}. If ${N} carries on the family, it comes with ${p.gender === 'female' ? 'her' : 'him'}.`,
        `${dat(N)} "hayata başlaması için" ${fmt(c, amt)} gönderdin. Şimdiye kadar toplam ${fmt(c, total)} verdin. Aileyi ${N} devralırsa bu para onunla gelir.`,
      );
    },
  },
  {
    id: 'flat',
    label: (c) => c.t(`Buy them a flat (${short(c, flatPrice(c.s))})`, `Ona bir daire al (${short(c, flatPrice(c.s))})`),
    shown: (c, p) => c.h.ageOf(p) >= 20 && !investOf(p).home,
    cost: flatPrice,
    run: (c, p) => {
      const price = flatPrice(c.s);
      c.h.money(-price, 'family');
      setInvest(p, { home: price, gifts: [...(investOf(p).gifts ?? []), { y: c.s.year, amt: price }] });
      c.h.closeness(p.id, 15);
      c.h.stat('happiness', 4);
      const N = p.firstName;
      return c.t(
        `You bought ${N} a flat for ${fmt(c, price)}, deed and keys in an envelope. ${N} will never pay rent again. If ${c.h.he(p)} carries on the family, ${c.h.he(p)} starts with a home of ${c.h.his(p)} own.`,
        `${dat(N)} ${fmt(c, price)} karşılığında bir daire aldın; tapu ve anahtarlar bir zarfın içindeydi. ${N} bir daha kira ödemeyecek. Aileyi devralırsa kendi eviyle başlar.`,
      );
    },
  },
];

