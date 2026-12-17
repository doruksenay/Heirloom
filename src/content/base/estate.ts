import type { GameState, Player } from '../../engine/types';
import { fmtMoneyShort, makeCtx } from '../../engine/context';
import { bizDebts, bizNameOf, famLoansOf, ownerEquity, remember, settleFamLoansFor, sideBiz, tillOf, type SideExt } from './side-business';
import { MAX_ASSETS, assetValue, assets } from './leisure';

// What a life owns besides money and the home (playtest round 2, P2 #10 and #11): the small business and the things
// bought with "Buy something nice". They count towards net worth, show on the Life screen, and go to the heir instead
// of vanishing at the funeral. No RNG anywhere here.

/**
 * What the small business would fetch today, less the equipment loan still owed (0 when there is none). Economy V2:
 * can be negative, a loan bigger than what a buyer pays is a debt the business brings with it.
 */
export function businessWorth(s: GameState, p: Player = s.player): number {
  const b = sideBiz(p);
  if (!b) return 0;
  const c = makeCtx(s);
  return ownerEquity(c, b as SideExt);
}

/** What the owned things would sell for this year. */
export function thingsWorth(p: Player, year: number): number {
  return assets(p).reduce((sum, a) => sum + assetValue(a, year), 0);
}

/** A new owner loses this much of the name while the regulars get to know them (Economy V2). */
export const HEIR_REP_DROP = 8;

export function estateNetWorth(s: GameState): number {
  return businessWorth(s) + thingsWorth(s.player, s.year);
}

/** Life-screen tiles: the business (size and last year's profit) and the things owned. */
export function estateTiles(s: GameState): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  const tr = s.lang === 'tr';
  const p = s.player;
  const b = sideBiz(p);
  if (b) {
    const nm = bizNameOf(s.lang ?? "en", b);
    const name = tr ? nm.charAt(0).toLocaleUpperCase('tr') + nm.slice(1) : nm.charAt(0).toUpperCase() + nm.slice(1);
    const profit = b.last > 0 ? ` · ${fmtMoneyShort(b.last, p.countryId, s.lang)}${tr ? '/yıl' : '/yr'}` : b.last < 0 ? ` · −${fmtMoneyShort(-b.last, p.countryId, s.lang)}${tr ? '/yıl zarar' : '/yr loss'}` : '';
    out.push({ label: 'Own business', value: `${name}${profit}` });
  }
  const things = assets(p);
  if (things.length) {
    const worth = fmtMoneyShort(thingsWorth(p, s.year), p.countryId, s.lang);
    out.push({ label: 'Things', value: tr ? `${things.length} eşya · ${worth}` : `${things.length} item${things.length > 1 ? 's' : ''} · ${worth}` });
  }
  return out;
}

/**
 * The heir takes over the business and the things (base pack onInherit). An heir under 16 cannot run a business:
 * it is sold and the money goes to them. Returns the line for the log, or nothing.
 */
export function estateOnInherit(prev: Player, next: Player, s: GameState): string | void {
  const tr = s.lang === 'tr';
  const lines: string[] = [];
  const b = sideBiz(prev);
  if (b) {
    const age = s.year - next.birthYear;
    const nm = bizNameOf(s.lang ?? "en", b);
    const Nm = tr ? nm.charAt(0).toLocaleUpperCase('tr') + nm.slice(1) : nm.charAt(0).toUpperCase() + nm.slice(1);
    if (age >= 16) {
      next.ext = next.ext ?? {};
      // Economy V2: the business comes with its till, its loan and its other debts (they stay the business's, apart from
      // the heir's own savings), and a new boss loses a few regulars while they get to know you. The ownership title
      // of the parent's trade does not pass: the heir is the owner of the business, not of the parent's job.
      // Play test 2026-12-15 (item 4): the regulars drift off with the first year's books (sideOnYear, `newBoss`), not
      // on the day of the hand-over: the estate was valued at the old name, so the hand-over line, the estate table and
      // the Bank sheet showed three different net worths when the name dropped in between.
      next.ext.side = { ...b, pushed: undefined, loan: b.loan ? { ...b.loan } : undefined, famLoan: undefined, famLoans: famLoansOf(b).length ? famLoansOf(b).map((x) => ({ ...x })) : undefined, partner: b.partner ? { ...b.partner } : undefined, inflow: b.inflow ? { ...b.inflow } : undefined, since: b.since, newBoss: HEIR_REP_DROP };
      const f = (n: number) => fmtMoneyShort(n, next.countryId, s.lang);
      const till = tillOf(b);
      const debts = bizDebts(b);
      const share = Math.round((b.share ?? 1) * 100);
      // V2.1 P0-2: every family loan, by family (before: only the last family's loan was kept)
      const fams = famLoansOf(b);
      const yearsLeft = b.loan?.pay ? Math.ceil(b.loan.left / b.loan.pay) : 0;
      // play test 2026-12-15 (item 2): the heir's own savings (the settlement's `own`, continueAsChild adds them after
      // this hook); before, the line showed the inherited cash in hand here as "your own savings"
      const own = next.inheritance?.own ?? 0;
      lines.push(tr ? `${Nm} artık senin; müdavimler yeni patronu merak ediyor.` : `${Nm} is yours now, and the regulars are curious about the new boss.`);
      // the hand-over, line by line (brief §4): the till, the share, the debts, the instalments, the heir's own money
      lines.push(
        tr
          ? `Devir: kasa ${f(till)}, payın %${share}${b.partner ? ` (kalanı ortak ${b.partner.name})` : ''}, işletme borcu ${f(debts)}${b.loan?.left ? ` (ekipman kredisi ${f(b.loan.left)}${yearsLeft ? `, ${yearsLeft} taksit kaldı, yılda ${f(b.loan.pay)}` : ''})` : ''}${fams.map((x) => `, ${x.name} ailesine ${f(x.left)}`).join('')}; ${own < 0 ? `kendi borcun ayrı: ${f(-own)}` : `kendi birikimin ayrı: ${f(own)}`}.`
          : `Hand-over: till ${f(till)}, your share ${share}%${b.partner ? ` (partner ${b.partner.name} holds the rest)` : ''}, business debts ${f(debts)}${b.loan?.left ? ` (equipment loan ${f(b.loan.left)}${yearsLeft ? `, ${yearsLeft} instalments of ${f(b.loan.pay)} left` : ''})` : ''}${fams.map((x) => `, ${f(x.left)} owed to the ${x.name} family`).join('')}; ${own < 0 ? `your own debt stays apart: ${f(-own)}` : `your own savings stay apart: ${f(own)}`}.`,
      );
      const keep = s.player;
      s.player = next;
      try {
        remember(makeCtx(s), b, 'inherited', ownerEquity(makeCtx(s), next.ext.side as SideExt));
      } finally {
        s.player = keep;
      }
    } else {
      // a child cannot run it: it is sold for them (priced as the old owner's business, from the old owner's view); the
      // price pays the equipment loan first (Economy V2), and a loan bigger than the price is the estate's debt
      const price = saleValueFor(s, prev);
      next.money += price;
      // V2.1 P0-2: the price is net of every family loan (ownerEquity); the lending families get what they are owed
      settleFamLoansFor(s, b as SideExt);
      lines.push(
        price >= 0
          ? tr ? `Aile işi satıldı; parası (${fmtMoneyShort(price, next.countryId, s.lang)}) senin adına kenara kondu.` : `The family business was sold, and the money (${fmtMoneyShort(price, next.countryId, s.lang)}) was put aside for you.`
          : tr ? `Aile işi satıldı ama parası ekipman kredisini kapatmaya yetmedi; ${fmtMoneyShort(-price, next.countryId, s.lang)} borç sana kaldı.` : `The family business was sold, but the price did not cover its equipment loan; ${fmtMoneyShort(-price, next.countryId, s.lang)} of debt came to you.`,
      );
    }
  }
  const things = assets(prev);
  if (things.length) {
    next.ext = next.ext ?? {};
    const mine = assets(next);
    const all = [...mine, ...things.map((a) => ({ ...a }))];
    next.ext.assets = all.slice(0, MAX_ASSETS);
    // playtest round 3 (Y5): what does not fit (8 things at most) is sold for the heir, not dropped without a word
    const over = all.slice(MAX_ASSETS);
    const overWorth = over.reduce((sum, a) => sum + assetValue(a, s.year), 0);
    next.money += overWorth;
    const kept = things.length - over.length;
    if (kept > 0)
      lines.push(
        tr
          ? `${kept === 1 ? 'Bir eşyası' : `${kept} eşyası`} da sana kaldı; Eşyalarını değerlendir aktivitesinde duruyor.`
          : `${kept === 1 ? 'One of their things' : `${kept} of their things`} came to you too; they are under "Value and sell your things".`,
      );
    if (over.length)
      lines.push(
        tr
          ? `Sığmayan ${over.length} eşya satıldı; parası (${fmtMoneyShort(overWorth, next.countryId, s.lang)}) sana geçti.`
          : `${over.length} more did not fit (${MAX_ASSETS} things at most) and were sold; the money (${fmtMoneyShort(overWorth, next.countryId, s.lang)}) came to you.`,
      );
  }
  return lines.length ? lines.join(' ') : undefined;
}

function saleValueFor(s: GameState, owner: Player): number {
  const keep = s.player;
  s.player = owner;
  try {
    return businessWorth(s, owner);
  } finally {
    s.player = keep;
  }
}
