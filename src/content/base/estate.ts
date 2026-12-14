import type { GameState, Player } from '../../engine/types';
import { fmtMoneyShort, makeCtx } from '../../engine/context';
import { SIDE, saleValue, sideBiz } from './side-business';
import { MAX_ASSETS, assetValue, assets } from './leisure';

// What a life owns besides money and the home (playtest round 2, P2 #10 and #11): the small business and the things
// bought with "Buy something nice". They count towards net worth, show on the Life screen, and go to the heir instead
// of vanishing at the funeral. No RNG anywhere here.

/** What the small business would fetch today (0 when there is none). */
export function businessWorth(s: GameState, p: Player = s.player): number {
  const b = sideBiz(p);
  if (!b) return 0;
  const c = makeCtx(s);
  return saleValue(c, b as Parameters<typeof saleValue>[1]);
}

/** What the owned things would sell for this year. */
export function thingsWorth(p: Player, year: number): number {
  return assets(p).reduce((sum, a) => sum + assetValue(a, year), 0);
}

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
    const [en, trName] = SIDE[b.kind].levels[Math.min(3, b.level)];
    const name = tr ? trName.charAt(0).toLocaleUpperCase('tr') + trName.slice(1) : en.charAt(0).toUpperCase() + en.slice(1);
    const profit = b.last > 0 ? ` · ${fmtMoneyShort(b.last, p.countryId, s.lang)}${tr ? '/yıl' : '/yr'}` : '';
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
    const [en, trName] = SIDE[b.kind].levels[Math.min(3, b.level)];
    if (age >= 16) {
      next.ext = next.ext ?? {};
      next.ext.side = { ...b, pushed: undefined };
      lines.push(tr ? `${trName.charAt(0).toLocaleUpperCase('tr') + trName.slice(1)} artık senin; müdavimler yeni patronu merak ediyor.` : `${en.charAt(0).toUpperCase() + en.slice(1)} is yours now, and the regulars are curious about the new boss.`);
    } else {
      // a child cannot run it: it is sold for them (priced as the old owner's business, from the old owner's view)
      const price = saleValueFor(s, prev);
      next.money += price;
      lines.push(tr ? `Aile işi satıldı; parası (${fmtMoneyShort(price, next.countryId, s.lang)}) senin adına kenara kondu.` : `The family business was sold, and the money (${fmtMoneyShort(price, next.countryId, s.lang)}) was put aside for you.`);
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
