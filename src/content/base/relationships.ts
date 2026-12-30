import type { Ctx } from '../types';
import { dat, gen, wth } from './util';
import { carOf, removeCar } from './street-cars';
import type { Player } from '../../engine/types';
import { homeEquity } from '../../engine/economy';
import { furniture } from '../../engine/home';

// Ending a relationship from an event. A partner is a break-up; a spouse is a real divorce:
// "boşandınız", the savings split, the house bought out, and the children stay in the family.

/** What a divorce takes, worked out before anything moves: divorceTerms carries it out, the album's question shows it. */
export interface DivorceQuote {
  /** Half of the savings. */
  half: number;
  /** There is an owned home to settle. */
  home: boolean;
  /** The ex's share of the home: a quarter of what it is worth after its loan (playtest round 6, #31). */
  share: number;
  /** What the player can pay of that share from the savings left; never into debt. */
  buyout: number;
  /** Short of the share, the ex takes the car (with its loan) and the sofa, when there are any. */
  car: boolean;
  /** Furniture id of the sofa that goes. */
  sofa?: string;
}

/** The terms of a divorce today. Reads only, no rng. */
export function divorceQuote(p: Player): DivorceQuote {
  const half = Math.max(0, Math.round(p.money / 2));
  const home = p.home.owned && p.home.value > 0;
  const share = home ? Math.round(homeEquity(p.home) * 0.25) : 0;
  const buyout = Math.min(share, Math.max(0, p.money - half));
  const short = buyout < share;
  return { half, home, share, buyout, car: short && !!carOf(p), sofa: short ? p.home.furniture.find((id) => furniture(id)?.slot === 'sofa') : undefined };
}

/** The sofas mid-sentence: English with the article, Turkish in the accusative. */
const SOFA_NAMES: Record<string, [string, string]> = {
  sofa_basic: ['the second-hand sofa', 'ikinci el kanepeyi'],
  sofa_sedir: ['the sedir divan', 'minderli sediri'],
  sofa_linen: ['the linen sofa', 'keten kanepeyi'],
  sofa_velvet: ['the velvet sofa', 'kadife kanepeyi'],
};

/** "the car and the linen sofa" / "arabayı ve keten kanepeyi"; empty when the ex takes nothing. */
function takenThings(c: Ctx, q: DivorceQuote): string {
  const sofa = q.sofa ? SOFA_NAMES[q.sofa] ?? ['the sofa', 'kanepeyi'] : undefined;
  return [q.car ? c.t('the car', 'arabayı') : '', sofa ? c.t(sofa[0], sofa[1]) : ''].filter(Boolean).join(c.t(' and ', ' ve '));
}

/** What happened to the home, naming only what really changed hands. */
function homeLine(c: Ctx, n: string, q: DivorceQuote): string {
  const fmt = c.h.fmt;
  const kept = c.p.jailYears > 0 ? 'Ev sende kaldı' : 'Evde sen kaldın';
  if (q.share <= 0) return c.t('You kept the house; the loan on it was as big as its value, so there was no share to pay.', `${kept}; kredisi değeri kadar olduğu için ödenecek bir pay çıkmadı.`);
  if (q.buyout >= q.share) return c.t(`You kept the house; buying out ${n}'s share cost ${fmt(q.buyout)}.`, `${kept}; ${gen(n)} payını ödemek ${fmt(q.buyout)} tuttu.`);
  const things = takenThings(c, q);
  const head =
    q.buyout > 0
      ? c.t(`You kept the house. ${n}'s share was ${fmt(q.share)} and you could pay ${fmt(q.buyout)} of it;`, `Ev sende kaldı. ${gen(n)} payı ${fmt(q.share)} tutuyordu, ${fmt(q.buyout)} ödeyebildin;`)
      : c.t(`You kept the house, with nothing left to pay ${n}'s share of ${fmt(q.share)};`, `Ev sende kaldı ama ${gen(n)} ${fmt(q.share)} tutan payını ödeyecek paran yoktu;`);
  return `${head} ${
    things ? c.t(`${n} took ${things} instead.`, `${n} onun yerine ${things} aldı.`) : q.buyout > 0 ? c.t(`${n} let the rest go.`, `${n} kalanından vazgeçti.`) : c.t(`${n} let it go.`, `${n} bundan vazgeçti.`)
  }`;
}

/**
 * Ends the relationship with `pid` and returns the consequence sentences (no lead-in): for a partner an empty
 * string, for a spouse the divorce, split and children lines. No rng calls, so callers keep their rng count.
 */
export function divorceTerms(c: Ctx, pid: string): string {
  const rel = c.p.relations.find((r) => r.personId === pid);
  const person = c.h.person(pid);
  if (!rel || !person) return '';
  const married = rel.kind === 'spouse';
  c.h.setKind(pid, 'ex');
  if (!married) return '';
  const n = person.firstName;
  const parts: string[] = [];
  const q = divorceQuote(c.p);
  // the savings: half goes to the ex
  if (q.half > 0) {
    c.h.money(-q.half);
    parts.push(c.t(`The lawyers split the savings: ${c.h.fmt(q.half)} went to ${n}.`, `Avukatlar birikimi ikiye böldü: ${c.h.fmt(q.half)} ${dat(n)} gitti.`));
  }
  // the home: you keep it and buy out a share from what is left
  if (q.home) {
    if (q.buyout > 0) c.h.money(-q.buyout);
    if (q.car) removeCar(c.p);
    if (q.sofa) c.p.home.furniture = c.p.home.furniture.filter((id) => id !== q.sofa);
    parts.push(homeLine(c, n, q));
  }
  // the children stay family: young ones split the week (or stay with the ex during a sentence), grown ones get two dinners
  const kids = c.h.relatives('child');
  const young = kids.filter((k) => c.h.ageOf(k.person) < 18);
  if (young.length) {
    young.forEach((k) => c.h.closeness(k.person.id, -4));
    parts.push(
      c.p.jailYears > 0
        ? young.length === 1
          ? c.t(`${young[0].person.firstName} lives with ${n} while you are inside.`, `Sen içerideyken ${young[0].person.firstName} ${wth(n)} kalacak.`)
          : c.t(`The kids live with ${n} while you are inside.`, `Sen içerideyken çocuklar ${wth(n)} kalacak.`)
        : young.length === 1
        ? c.t(
            `${young[0].person.firstName} lives with you in the week and with ${n} at weekends.`,
            `${young[0].person.firstName} hafta içi seninle, hafta sonları ${wth(n)} kalıyor.`,
          )
        : c.t(`The kids live with you in the week and with ${n} at weekends.`, `Çocuklar hafta içi seninle, hafta sonları ${wth(n)} kalıyor.`),
    );
  } else if (kids.length) {
    parts.push(c.t('Your grown children now go to two family dinners instead of one.', 'Büyümüş çocukların artık tek bir aile yemeğine değil, ikisine gidiyor.'));
  }
  c.h.stat('happiness', -4);
  return parts.join(' ');
}

/** What a divorce from `pid` would take, for the question asked before it (the same quote divorceTerms carries out). */
export function divorcePreview(c: Ctx, pid: string): string {
  const n = c.h.person(pid)?.firstName ?? '';
  const q = divorceQuote(c.p);
  const fmt = c.h.fmt;
  const parts: string[] = [];
  if (q.half > 0) parts.push(c.t(`Half of your savings, ${fmt(q.half)}, goes to ${n}.`, `Birikiminin yarısı, ${fmt(q.half)}, ${dat(n)} gider.`));
  if (q.home) {
    const things = takenThings(c, q);
    parts.push(
      q.share <= 0
        ? c.t('You keep the house and owe no share: its loan is as big as its value.', 'Ev sende kalır; kredisi değeri kadar olduğu için pay ödemezsin.')
        : q.buyout >= q.share
          ? c.t(`You keep the house and pay ${n}'s share of it: ${fmt(q.buyout)}.`, `Ev sende kalır; ${gen(n)} evdeki payını ödersin: ${fmt(q.buyout)}.`)
          : `${
              q.buyout > 0
                ? c.t(`You keep the house. ${n}'s share is ${fmt(q.share)}; you can pay ${fmt(q.buyout)} of it.`, `Ev sende kalır. ${gen(n)} payı ${fmt(q.share)}; bunun ${fmt(q.buyout)} kadarını ödeyebilirsin.`)
                : c.t(`You keep the house, but cannot pay ${n}'s share of ${fmt(q.share)}.`, `Ev sende kalır ama ${gen(n)} ${fmt(q.share)} tutan payını ödeyecek paran yok.`)
            }${things ? c.t(` ${n} takes ${things} instead.`, ` ${n} onun yerine ${things} alır.`) : ''}`,
    );
  }
  if (q.half + q.buyout > 0) parts.push(c.t(`You are left with ${fmt(c.p.money - q.half - q.buyout)}.`, `Sana ${fmt(c.p.money - q.half - q.buyout)} kalır.`));
  const young = c.h.relatives('child').filter((k) => c.h.ageOf(k.person) < 18);
  if (young.length === 1) {
    const kid = young[0].person.firstName;
    parts.push(c.t(`${kid} will spend weekends with ${n}, which will strain things between you a little.`, `${kid} hafta sonlarını ${wth(n)} geçirir; bu aranızı biraz açar.`));
  } else if (young.length) parts.push(c.t(`The children will spend weekends with ${n}, which will strain things between you a little.`, `Çocuklar hafta sonlarını ${wth(n)} geçirir; bu aranızı biraz açar.`));
  return parts.join(' ') || c.t('There are no savings and no house to split.', 'Bölüşülecek birikim ya da ev yok.');
}

/** Years married to `pid` (0 when not a spouse). */
export const yearsWith = (c: Ctx, pid: string) => {
  const rel = c.p.relations.find((r) => r.personId === pid);
  return rel ? Math.max(0, c.s.year - rel.sinceYear) : 0;
};

/** "After 17 years of marriage, you divorced." / "17 yıllık evliliğin ardından boşandınız." */
export function divorcedLine(c: Ctx, pid: string): string {
  const y = yearsWith(c, pid);
  const n = c.h.person(pid)?.firstName ?? '';
  if (y < 1) return c.t(`You and ${n} divorced within the year.`, `${wth(n)} daha bir yıl dolmadan boşandınız.`);
  return c.t(
    `After ${y} ${y === 1 ? 'year' : 'years'} of marriage, you and ${n} divorced.`,
    `${y} yıllık evliliğin ardından ${wth(n)} boşandınız.`,
  );
}

/** "ex-wife" / "Eski eşin" for someone the player was married to, "ex" / "Eski sevgilin" otherwise. No rng. */
export const wasMarried = (c: Ctx, pid: string): boolean => !!c.p.relations.find((r) => r.personId === pid)?.married;
export function exWord(c: Ctx, pid: string): string {
  if (!wasMarried(c, pid)) return c.t('ex', 'Eski sevgilin');
  return c.t(c.s.people[pid]?.gender === 'female' ? 'ex-wife' : 'ex-husband', 'Eski eşin');
}
