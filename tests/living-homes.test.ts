import { describe, expect, it } from 'vitest';
import { ageUp, buyFurniture, choose, continueAsChild, doActivity, finishLife, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { moveTo, tierPrice } from '../src/content/base/activities-home';
import { homeStoryView, renovateBlock, renovationCost, renovationGain } from '../src/content/base/home-living';
import { familyPieces, homeLook, liveStory } from '../src/engine/home-story';
import { homeTier, houseState } from '../src/engine/home';
import { salonFrom, salonLayout } from '../src/ui/scene/Salon';
import { checkGame } from '../src/platform/save-guard';
import type { GameState, Lang } from '../src/engine/types';

// Living homes pilot (Doruk, 2026-12-14): rented / first family home / done up, the home's story across a hand-over,
// a renovation decision charged once, and a sold home that leaves no family property behind.

function adult(seed = 1, lang: Lang = 'tr', age = 35): GameState {
  const s = newGame(
    { firstName: 'Ayşe', lastName: 'Yılmaz', gender: 'female', countryId: 'tr', city: 'İzmir', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } },
  );
  s.player.birthYear = s.year - age;
  s.player.money = 50_000_000;
  return s;
}
const roundTrip = (s: GameState): GameState => JSON.parse(JSON.stringify(s));
const debit = (s: GameState, key: string) => s.player.cashLedger?.[s.player.cashLedger.length - 1]?.debits[key as never] ?? 0;
const buy = (s: GameState, tier: 'flat' | 'house' = 'flat') => moveTo(makeCtx(s), tier, 'buy');
const renovateWith = (s: GameState, choice: string) => {
  doActivity(s, 'home_renovate');
  expect(s.pending?.eventId).toBe('base.home_renovate');
  choose(s, choice);
};

describe('living homes: three readable states', () => {
  it('a rented place keeps the landlord’s walls and cannot be renovated', () => {
    const s = adult();
    moveTo(makeCtx(s), 'flat', 'rent');
    expect(homeLook(s.player)).toBe('rented');
    expect(liveStory(s.player)).toBeUndefined();
    expect(renovateBlock(makeCtx(s))).toMatch(/Kiralık/);
    expect(homeStoryView(s.player, 'tr').state).toBe('Kiralık');
    const cfg = salonFrom({ sofa: 'sofa_velvet' }, [], [], liveStory(s.player)?.finish);
    expect(cfg.wall).toBeUndefined();
    expect(cfg.floor).toBeUndefined();
  });

  it('buying starts the family home’s story; the salon keeps its painted walls', () => {
    const s = adult();
    buy(s);
    expect(homeLook(s.player)).toBe('owned');
    const story = liveStory(s.player)!;
    expect(story.since).toBe(s.year);
    expect(story.owners.map((o) => o.name)).toEqual(['Ayşe']);
    const v = homeStoryView(s.player, 'tr');
    expect(v.state).toBe('İlk aile evi');
    expect(v.lines[0]).toMatch(/ilk kendi evi/);
    expect(salonFrom({ sofa: 'sofa_velvet' }, [], [], story.finish).wall).toBeUndefined();
  });

  it('a renovation is charged once, shows in the bank statement, the value and the salon', () => {
    const s = adult();
    buy(s);
    const cost = renovationCost(makeCtx(s));
    const money = s.player.money;
    const value = s.player.home.value;
    // housing V2: the value moves by what the condition the renovation adds is worth (engine/housing.ts)
    const gain = renovationGain(makeCtx(s));
    expect(gain).toBeGreaterThan(0);
    const before = debit(s, 'assetPurchase');
    renovateWith(s, 'sage');
    expect(s.player.money).toBe(money - cost);
    expect(debit(s, 'assetPurchase') - before).toBe(-cost);
    expect(s.player.home.value).toBe(value + gain);
    expect(homeLook(s.player)).toBe('improved');
    expect(homeStoryView(s.player, 'en').state).toBe(`Done up in ${s.year}`);
    const cfg = salonFrom({ sofa: 'sofa_velvet' }, [], [], liveStory(s.player)!.finish);
    expect(cfg.wall).toBe('sage');
    expect(cfg.floor).toBe('oak');
    // the same year again: blocked, nothing more is charged
    expect(renovateBlock(makeCtx(s))).toMatch(/Bir sonraki tadilat/);
    const after = s.player.money;
    doActivity(s, 'home_renovate');
    expect(s.pending).toBeFalsy();
    expect(s.player.money).toBe(after);
    // a reload keeps the paint
    const t = roundTrip(s);
    expect(checkGame(t).ok).toBe(true);
    expect(homeLook(t.player)).toBe('improved');
  });

  it('keeping the money changes nothing but the activity used', () => {
    const s = adult();
    buy(s);
    const money = s.player.money;
    renovateWith(s, 'keep');
    expect(s.player.money).toBe(money);
    expect(homeLook(s.player)).toBe('owned');
  });

  it('the scandi sofa’s cream wall gives way to the chosen paint; the layout is unchanged by the paint', () => {
    expect(salonFrom({ sofa: 'sofa_linen' }, [], []).wall).toBe('cream');
    expect(salonFrom({ sofa: 'sofa_linen' }, [], [], 'sage').wall).toBe('sage');
    const a = salonLayout(salonFrom({ sofa: 'sofa_velvet', lamp: 'lamp_brass' }, ['clock'], ['cat']));
    const b = salonLayout(salonFrom({ sofa: 'sofa_velvet', lamp: 'lamp_brass' }, ['clock'], ['cat'], 'sage'));
    expect(JSON.stringify(b.put)).toBe(JSON.stringify(a.put));
    expect(b.hidden).toEqual(a.hidden);
  });
});

function family(seed: number) {
  const s = adult(seed, 'tr', 70);
  const c = makeCtx(s);
  const heir = c.h.newPerson({ age: 40, gender: 'male', lastName: 'Yılmaz' });
  heir.firstName = 'Mehmet';
  c.h.addRelation(heir, 'child', 80);
  return { s, heir };
}
const die = (s: GameState) => {
  s.player.deathCause = 'old age';
  finishLife(s);
};

describe('living homes: the heir moves into the same house', () => {
  it('sees who owned it, what was done and which pieces came from the family', () => {
    const { s, heir } = family(7);
    buy(s, 'house');
    const since = s.year;
    expect(buyFurniture(s, 'sofa_velvet')).toBe(true);
    expect(buyFurniture(s, 'rug_kilim')).toBe(true);
    ageUp(s); // the pieces are noted at the turn of the year
    while (s.pending) choose(s, s.pending.choices.find((x) => !x.disabled)!.id);
    s.player.money = 50_000_000;
    renovateWith(s, 'sage');
    die(s);
    continueAsChild(s, heir.id);
    const p = s.player;
    expect(p.firstName).toBe('Mehmet');
    expect(p.home.owned).toBe(true);
    const story = liveStory(p)!;
    expect(story.since).toBe(since);
    expect(story.owners.map((o) => o.name)).toEqual(['Ayşe', 'Mehmet']);
    expect(story.changes.map((x) => x.kind)).toEqual(['bought', 'renovated', 'inherited']);
    expect(homeLook(p)).toBe('improved');
    expect(renovateBlock(makeCtx(s))).toMatch(/Bir sonraki tadilat/); // the last renovation stays with the house
    expect(familyPieces(p).map((x) => x.id).sort()).toEqual(['rug_kilim', 'sofa_velvet']);
    const v = homeStoryView(p, 'tr');
    expect(v.lines.join(' ')).toMatch(/Ayşe \d+ yılında aldı\. Ev artık sende/);
    expect(v.lines.join(' ')).toMatch(/Ayşe'nin aldığı kadife kanepe ve kilim hâlâ evde/);
    expect(p.log.some((l) => /ev ailede; artık senin evin/.test(l.text))).toBe(true);
    // after a reload the same
    const t = roundTrip(s);
    expect(checkGame(t).ok).toBe(true);
    expect(liveStory(t.player)?.owners.length).toBe(2);
    expect(familyPieces(t.player).length).toBe(2);
  });

  it('a third generation reads both earlier owners, and the heir’s own purchases are not "from the family"', () => {
    const { s, heir } = family(8);
    buy(s);
    die(s);
    continueAsChild(s, heir.id);
    s.player.birthYear = s.year - 70;
    s.player.money = 50_000_000;
    buyFurniture(s, 'lamp_brass');
    expect(familyPieces(s.player).map((x) => x.id)).not.toContain('lamp_brass');
    const c = makeCtx(s);
    const g = c.h.newPerson({ age: 40, gender: 'female', lastName: 'Yılmaz' });
    g.firstName = 'Zeynep';
    c.h.addRelation(g, 'child', 80);
    die(s);
    continueAsChild(s, g.id);
    expect(liveStory(s.player)!.owners.map((o) => o.name)).toEqual(['Ayşe', 'Mehmet', 'Zeynep']);
    expect(familyPieces(s.player).map((x) => x.note.by)).toContain('Mehmet');
    expect(homeStoryView(s.player, 'en').lines[0]).toMatch(/Ayşe and Mehmet lived here before you/);
  });

  it('a sold home does not come back as family property', () => {
    const { s, heir } = family(9);
    buy(s);
    renovateWith(s, 'cream');
    moveTo(makeCtx(s), 'flat', 'rent'); // sell and rent
    expect(s.player.home.owned).toBe(false);
    expect(liveStory(s.player)).toBeUndefined();
    const t = roundTrip(s);
    expect(homeLook(t.player)).toBe('rented');
    s.player.home.furniture.push('sofa_velvet');
    s.year += 1;
    ageUp(s);
    while (s.pending) choose(s, s.pending.choices.find((x) => !x.disabled)!.id);
    expect(homeStoryView(s.player, 'tr').lines.join(' ')).not.toMatch(/hâlâ evde/);
    die(s);
    continueAsChild(s, heir.id);
    expect(s.player.home.owned).toBe(false);
    expect(liveStory(s.player)).toBeUndefined();
    expect(homeLook(s.player)).not.toBe('improved');
  });

  it('buying another home starts a new story; the old paint stays behind', () => {
    const s = adult();
    buy(s);
    renovateWith(s, 'sage');
    s.year += 1;
    buy(s, 'house');
    const story = liveStory(s.player)!;
    expect(story.finish).toBeUndefined();
    expect(story.changes.map((x) => x.kind)).toEqual(['bought']);
    expect(homeLook(s.player)).toBe('owned');
  });
});

describe('living homes: older saves', () => {
  it('an owned home without a story gets one at the next birthday, from its move year', () => {
    const s = adult();
    s.player.home = { name: 'Dairen', value: tierPrice(makeCtx(s), homeTier('flat')!), owned: true, furniture: ['sofa_basic'] };
    s.player.ext = { house: { tier: 'flat', movedYear: s.year - 6 } };
    const t = roundTrip(s);
    expect(liveStory(t.player)).toBeUndefined();
    expect(homeLook(t.player)).toBe('owned');
    ageUp(t);
    const story = liveStory(t.player)!;
    expect(story.since).toBe(s.year - 6);
    expect(houseState(t.player).tier).toBe('flat');
  });
});

describe('living homes: paint choices (Doruk, 2026-12-14)', () => {
  it('offers sage green and cream, not dusty blue', () => {
    const s = adult();
    buy(s);
    doActivity(s, 'home_renovate');
    expect(s.pending!.choices.map((x) => x.id)).toEqual(['sage', 'cream', 'keep']);
  });

  it('a pilot save already painted dusty blue still loads, reads and draws', () => {
    const s = adult();
    buy(s);
    renovateWith(s, 'sage');
    const story = liveStory(s.player)!;
    story.finish = 'dustyblue';
    story.changes[story.changes.length - 1].finish = 'dustyblue';
    const t = roundTrip(s);
    expect(checkGame(t).ok).toBe(true);
    expect(homeLook(t.player)).toBe('improved');
    expect(homeStoryView(t.player, 'tr').lines.join(' ')).toMatch(/toz mavisi duvarlar/);
    expect(salonFrom({ sofa: 'sofa_velvet' }, [], [], liveStory(t.player)!.finish).wall).toBe('dustyblue');
    ageUp(t);
    expect(liveStory(t.player)!.finish).toBe('dustyblue');
  });

  it('a renovation card already open with dusty blue still resolves it once', () => {
    const s = adult();
    buy(s);
    doActivity(s, 'home_renovate');
    const money = s.player.money;
    const cost = Number(s.pending!.vars.cost);
    s.pending!.choices.push({ id: 'dustyblue', label: 'Yenile: toz mavisi duvarlar' } as never);
    choose(s, 'dustyblue');
    expect(s.player.money).toBe(money - cost);
    expect(liveStory(s.player)!.finish).toBe('dustyblue');
  });
});
