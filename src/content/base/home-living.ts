// Living homes pilot (Doruk, 2026-12-14): the renovation decision and the words that tell a home's story.
// Engine state: engine/home-story.ts. The living room draws the renovation's paint (ui/scene/Salon.tsx salonFrom).
import type { Ctx, EventDef } from '../types';
import type { GameState, Player } from '../../engine/types';
import { currentTier, furniture, houseState } from '../../engine/home';
import { localizeEn } from '../../i18n/dialect';
import { ALL_WALL_FINISHES, WALL_FINISHES, familyPieces, finishWords, homeLook, liveStory, noteRenovation, type HomeStory, type WallFinish } from '../../engine/home-story';
import { abl, gen, wage } from './util';
import { playerImprove, previewImprove, replacementCost } from '../../engine/housing';

/** Years between two renovations. */
export const RENOVATE_EVERY = 5;
/**
 * Kept for old callers. Housing V2 (engine/housing.ts): a renovation no longer adds a share of its cost to the value; it
 * lifts the building's condition by RENOVATE_CONDITION and the value moves by what that condition is worth today, so it
 * pays more on a run-down house than on one in good shape.
 */
export const RENOVATE_VALUE = 0.9;
/** Condition points a renovation adds (up to the condition of a new building). */
export const RENOVATE_CONDITION = 20;

/** The price follows the building's replacement cost (not a market value that may have run away from it). */
export function renovationCost(c: Ctx): number {
  return Math.max(wage(c, 6000), Math.round(replacementCost(c.p, c.s.year) * 0.1));
}
/** What the renovation adds to the value today. */
export const renovationGain = (c: Ctx) => previewImprove(c.p, c.s.year, { condition: RENOVATE_CONDITION });

/** Why the home cannot be renovated now, or '' when it can. */
export function renovateBlock(c: Ctx): string {
  const p = c.p;
  if (!p.home.owned) return c.t('A rented place keeps the landlord’s walls.', 'Kiralık evde duvarlar ev sahibinin.');
  if (p.jailYears > 0) return c.t('Not from prison.', 'Hapisteyken olmaz.');
  const last = (p.ext?.house as { renovatedYear?: number } | undefined)?.renovatedYear;
  if (last !== undefined && c.s.year - last < RENOVATE_EVERY)
    return c.t(`Next renovation from ${last + RENOVATE_EVERY}.`, `Bir sonraki tadilat ${last + RENOVATE_EVERY} yılından itibaren.`);
  if (p.money < renovationCost(c)) return c.t(`Needs ${c.h.fmt(renovationCost(c))} in the bank.`, `Bankada ${c.h.fmt(renovationCost(c))} gerekir.`);
  return '';
}

/** Pays for the renovation once, raises the value, and writes the paint into the home's story. */
export function renovate(c: Ctx, finish: WallFinish): string {
  const cost = Number(c.vars.cost) || renovationCost(c);
  if (renovateBlock(c)) return c.t('The builders never came.', 'Ustalar hiç gelmedi.');
  c.h.money(-cost, 'assetPurchase'); // shared ledger contract: no new statement label; the value lands in the home
  playerImprove(c.p, c.s.year, { condition: RENOVATE_CONDITION });
  houseState(c.p).renovatedYear = c.s.year;
  noteRenovation(c.p, c.s.year, finish, cost);
  c.p.eventLastAge['base.renovation'] = c.age; // no kitchen crisis right after the builders leave
  c.h.stat('happiness', 5);
  const w = finishWords(finish, c.lang);
  return c.t(
    `You spent ${c.h.fmt(cost)} on the house: ${w} and a new oak floor in the living room. The builders left. Their radio stayed.`,
    `Eve ${c.h.fmt(cost)} harcadın: salonda ${w} ve yeni meşe parke. Ustalar gitti, radyoları kaldı.`,
  );
}

export const homeLivingEvents: EventDef[] = [
  {
    id: 'base.home_renovate',
    category: 'money',
    scheduled: true, // opened by "Renovate your home"
    setup: (c) => {
      c.vars.cost = renovationCost(c);
      c.vars.gain = renovationGain(c);
    },
    title: (c) => c.t(`The ${placeWord(c.p)} could do with some work.`, 'Ev biraz elden geçmeyi bekliyor.'),
    text: (c) => {
      const cost = Number(c.vars.cost);
      return c.t(
        `New paint and an oak floor would cost ${c.h.fmt(cost)}. The ${placeWord(c.p)} would be worth about ${c.h.fmt(Number(c.vars.gain))} more, and the wear would stop showing. Or keep the money in the bank.`,
        `Yeni boya ve meşe parke ${c.h.fmt(cost)} tutar. Evin değeri yaklaşık ${c.h.fmt(Number(c.vars.gain))} artar, yıpranmışlığı da geçer. Ya da para bankada kalsın.`,
      );
    },
    choices: [
      // a retired paint stays as a hidden choice, so a save with this card already open still resolves it
      ...ALL_WALL_FINISHES.map((f) => ({
        id: f.id,
        hidden: () => !WALL_FINISHES.includes(f),
        label: (c: Ctx) => c.t(`Do it up: ${f.en}`, `Yenile: ${f.tr}`),
        resolve: (c: Ctx) => renovate(c, f.id),
        tone: 'good' as const,
      })),
      {
        id: 'keep',
        label: (c) => c.t('Keep the money', 'Para bankada kalsın'),
        resolve: (c) => c.t('You left the walls as they are. The money stays in the bank, and the crack above the door stays too.', 'Duvarları olduğu gibi bıraktın. Para bankada kaldı, kapının üstündeki çatlak da.'),
      },
    ],
  },
];

// ---------------------------------------------------------------- the home's story in words

const names = (list: string[], tr: boolean) => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} ${tr ? 've' : 'and'} ${list[list.length - 1]}`);
const pieceName = (id: string, tr: boolean) => {
  const f = furniture(id);
  return f ? (tr ? f.nameTr : f.name) : id;
};

export interface HomeStoryView {
  look: ReturnType<typeof homeLook>;
  /** Short state label: "Rented", "First family home", "Your own home", "Done up in 2031". */
  state: string;
  lines: string[];
}

/** What the home screen says about the home: its state, its owners, its changes and the pieces from the family. */
export function homeStoryView(p: Player, lang: 'en' | 'tr' | undefined): HomeStoryView {
  const tr = lang === 'tr';
  const look = homeLook(p);
  const story = liveStory(p);
  const lines: string[] = [];
  let state = '';
  if (look === 'parents') state = tr ? 'Ailenin evi' : "Your parents' home";
  else if (look === 'rented') {
    state = tr ? 'Kiralık' : 'Rented';
    lines.push(tr ? 'Duvarlar ev sahibinin: boya ve parke ancak kendi evinde değişir.' : 'The walls are the landlord’s: paint and floors change only in a home of your own.');
  } else if (story) {
    const done = [...story.changes].reverse().find((c) => c.kind === 'renovated');
    state = done ? (tr ? `${done.year} yılında yenilendi` : `Done up in ${done.year}`) : story.owners.length > 1 ? (tr ? 'Aile evi' : 'Family home') : story.first ? (tr ? 'İlk aile evi' : 'First family home') : tr ? 'Kendi evin' : 'Your own home';
    lines.push(ownersLine(story, p, tr));
    if (done) lines.push(tr ? `${done.by}, ${done.year} yılında ${finishWords(done.finish!, 'tr')} ve meşe parke yaptırdı.` : `${done.by} had it done up in ${done.year}: ${finishWords(done.finish!, 'en')} and an oak floor.`);
    else lines.push(tr ? 'Duvarlar ilk günkü gibi. Tadilat yapılırsa salonda görünür.' : 'The walls are as they were on day one. A renovation would show in the living room.');
  }
  const fam = familyPieces(p);
  if (fam.length) {
    const byWho = new Map<string, string[]>();
    for (const x of fam) byWho.set(x.note.by, [...(byWho.get(x.note.by) ?? []), pieceName(x.id, tr)]);
    for (const [who, all] of byWho) {
      // at most three named pieces a person, the rest counted
      const list = all.length > 3 ? [...all.slice(0, 3), tr ? `${all.length - 3} eşya daha` : `${all.length - 3} more`] : all;
      const items = tr ? names(list, tr).toLocaleLowerCase('tr') : names(list, tr).toLowerCase();
      // in the family's own home the pieces are "still here"; in a rented place they came along
      lines.push(
        look === 'owned' || look === 'improved'
          ? tr ? `${gen(who)} aldığı ${items} hâlâ evde.` : `Still here from ${who}: ${items}.`
          : tr ? `${abl(who)} kalan ${items} seninle taşındı.` : `Moved in with you, from ${who}: ${items}.`,
      );
    }
  }
  return { look, state, lines: tr ? lines : lines.map((l) => localizeEn(l, p.countryId)) };
}

/** What the family calls the place in English: a flat is not a house (T5-03). */
const placeWord = (p: Player) => {
  const tier = currentTier(p);
  return tier === 'parents' || tier === 'room' ? 'home' : tier === 'farm' ? 'farmhouse' : tier;
};

function ownersLine(story: HomeStory, p: Player, tr: boolean): string {
  const first = story.owners[0];
  const before = story.owners.filter((o) => o.id !== p.id).map((o) => o.name);
  if (story.owners.length === 1) {
    // a home that was theirs before the records began names no year (HomeStory.yearUnknown)
    if (story.yearUnknown) return tr ? 'Bu ev senin.' : 'This home is your own.';
    const bought = tr ? `${story.since} yılında aldın.` : `You bought it in ${story.since}.`;
    return story.first ? `${bought} ${tr ? 'Ailenin ilk kendi evi.' : 'The family’s first home of its own.'}` : bought;
  }
  if (story.yearUnknown)
    return before.length === 1
      ? tr ? `Senden önce ${gen(first.name)} eviydi. Ev artık sende.` : `It was ${first.name}'s before you. Now it is yours.`
      : tr ? `Senden önce ${names(before, true)} burada yaşadı.` : `${names(before, false)} lived here before you.`;
  if (before.length === 1) return tr ? `${first.name} ${story.since} yılında aldı. Ev artık sende.` : `${first.name} bought it in ${story.since}. Now it is yours.`;
  return tr
    ? `${first.name} ${story.since} yılında aldı. Senden önce ${names(before, true)} burada yaşadı.`
    : `${first.name} bought it in ${story.since}. ${names(before, false)} lived here before you.`;
}

/** The line in the log when the heir takes over the house (base onInherit). */
export function inheritHomeLine(s: GameState, next: Player): string | undefined {
  const story = liveStory(next);
  const tr = s.lang === 'tr';
  const fam = familyPieces(next);
  const piece = fam.length ? fam.sort((a, b) => a.note.year - b.note.year)[0] : undefined;
  const parts: string[] = [];
  if (story && story.owners.length > 1) {
    const first = story.owners[0];
    parts.push(
      tr
        ? story.yearUnknown ? `${gen(first.name)} evi ailede kaldı; artık senin evin.` : `${first.name} ${story.since} yılında aldığından beri ev ailede; artık senin evin.`
        : localizeEn(
            story.yearUnknown ? `The ${placeWord(next)} stays in the family after ${first.name}. Now it is yours.` : `The ${placeWord(next)} has been in the family since ${first.name} bought it in ${story.since}. Now it is yours.`,
            next.countryId,
          ),
    );
  }
  if (piece)
    parts.push(
      tr
        ? `${gen(piece.note.by)} ${piece.note.year} yılında aldığı ${pieceName(piece.id, true).toLocaleLowerCase('tr')} hâlâ evde.`
        : localizeEn(`${piece.note.by}'s ${pieceName(piece.id, false).toLowerCase()} from ${piece.note.year} is still in the ${placeWord(next)}.`, next.countryId),
    );
  return parts.length ? parts.join(' ') : undefined;
}
