// Family story card (Doruk, 2026-12-14): the share card at the end of the family-loan pilot. Built from the save, the
// same after a reload, different words for each ending, TR and EN, and the campaign link the card carries.
import { describe, expect, it } from 'vitest';
import { ageUp, choose, continueAsChild, newGame, passTorch, canPassTorch, torchHeirs } from '../src/engine/game';
import { checkGame } from '../src/platform/save-guard';
import { familyStory } from '../src/content/base/family-loan';
import { drawFamilyStoryCard, STORY_H, STORY_W, type StoryCtx } from '../src/ui/familyStoryCard';
import { familyStoryCardData } from '../src/ui/familyStoryShare';
import { cardLink, cardShortLink, readArrival, CARD_SOURCE } from '../src/platform/campaign';
import type { GameState, Lang } from '../src/engine/types';

function play(seed: number, first: 'lend' | 'refuse', heir: string, lang: Lang = 'tr', heirYears = 1): GameState {
  const s = newGame(
    { firstName: 'Nur', lastName: 'Aksoy', gender: seed % 2 ? 'female' : 'male', countryId: lang === 'tr' ? 'tr' : 'us', city: lang === 'tr' ? 'İzmir' : 'Austin', seed, scenario: 'family_loan' },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } },
  );
  const answer = (prefer?: string) => {
    for (let g = 0; s.pending && g < 8; g++) {
      const open = s.pending.choices.filter((c) => !c.disabled);
      choose(s, (open.find((c) => c.id === prefer) ?? open[0]).id);
    }
  };
  answer(first);
  for (let g = 0; !canPassTorch(s) && !s.dead && g < 6; g++) {
    ageUp(s);
    answer();
  }
  if (!s.dead) passTorch(s, torchHeirs(s)[0].person.id);
  continueAsChild(s, s.dead!.heirId ?? torchHeirs(s)[0].person.id);
  answer(heir);
  for (let y = 0; y < heirYears && !s.dead; y++) {
    ageUp(s);
    answer();
  }
  return s;
}

/** Answers whatever the year opened with its first open choice. */
function settle(s: GameState) {
  for (let g = 0; s.pending && g < 8; g++) choose(s, s.pending.choices.filter((c) => !c.disabled)[0].id);
}

const roundTrip = (s: GameState): GameState => {
  const c = checkGame(JSON.parse(JSON.stringify(s)));
  expect(c.ok).toBe(true);
  return (c as { game: GameState }).game;
};

describe('family story: when it is ready and what it says', () => {
  it('is not ready right after the heir decides, and is ready a year later, written once', () => {
    const s = play(12, 'lend', 'extend', 'tr', 0);
    expect(familyStory(s)).toBeNull();
    ageUp(s);
    settle(s);
    const st = Object.values(s.people).find((q) => q.familyLoan)!.familyLoan!;
    const first = { ...st.heirOutcome! };
    expect(first.year).toBe(st.heirYear! + 1);
    expect(familyStory(s)?.outcome).toBe('lent_extend');
    ageUp(s);
    settle(s);
    expect(st.heirOutcome).toEqual(first);
  });

  it('tells a different second sentence for each ending, from the game numbers', () => {
    const extend = familyStory(play(12, 'lend', 'extend'))!;
    const collect = familyStory(play(12, 'lend', 'collect'))!;
    const repaid = familyStory(play(12, 'lend', 'collect', 'tr', 2))!;
    const refused = familyStory(play(12, 'refuse', 'distance'))!;
    const helped = familyStory(play(12, 'refuse', 'help'))!;
    const stuck = familyStory(play(11, 'lend', 'collect'))!;
    expect([extend.outcome, collect.outcome, repaid.outcome, refused.outcome, helped.outcome, stuck.outcome]).toEqual(['lent_extend', 'lent_collect', 'repaid', 'refused_distance', 'refused_help', 'lent_collect']);
    expect(extend.first).toMatch(/borç verdi\.$/);
    expect(refused.first).toMatch(/borç vermedi/);
    expect(extend.heir).toMatch(/vadeyi uzattı/);
    expect(collect.heir).toMatch(/şartları korudu\. Varis 2028 yılından beri ₺75\.000 tahsil etti/);
    expect(collect.facts[0]).toBe('Varis ₺75.000 tahsil etti · kalan: ₺75.000');
    // the card names what the heir really collected, never a family total, and says "Aile bağları güçlendi"
    expect(extend.heir).toMatch(/^Ecrin vadeyi uzattı ve aile bağları güçlendi\. Varis 2028 yılından beri .+ tahsil etti/);
    expect(repaid.heir).toMatch(/Varis ₺150\.000 tahsil etti\.$/);
    expect(repaid.facts[0]).toBe('Varis ₺150.000 tahsil etti · borç kalmadı');
    expect(stuck.facts[0]).toMatch(/^Varis hiçbir şey tahsil edemedi · kalan: /);
    for (const x of [extend, collect, repaid, refused, helped, stuck]) {
      expect([x.heir, ...x.facts].join(' ')).not.toMatch(/döndü|geri geldi|hiç olmadığı kadar yakın/);
    }
    expect(repaid.heir).toMatch(/borç kapandı/);
    expect(repaid.tag).toBe('Borç kapandı');
    expect(stuck.heir).toMatch(/varis 2028 yılından beri hiçbir şey tahsil edemedi/);
    expect(helped.heir).toMatch(/₺120\.000 destek oldu/);
    expect(refused.heir).toMatch(/^Ecrin de mesafesini korudu/);
    const all = [extend, collect, repaid, refused, helped, stuck].map((x) => x.heir);
    expect(new Set(all).size).toBe(all.length);
    // names, never kin words: the card is read by strangers
    for (const x of [extend, refused]) expect(x.first).not.toMatch(/annen|baban/);
    expect(extend.names).toEqual({ decider: 'Nur', heir: 'Ecrin', kin: 'Merve' });
    expect(extend.generation).toEqual({ first: 1, heir: 2 });
    expect(extend.kinWord).toBe('Hala');
  });

  it('works in English', () => {
    const s = familyStory(play(12, 'lend', 'extend', 'en'))!;
    expect(s.first).toBe('In 2026, Nur lent their sister Scarlett $17,000 to open a repair shop.');
    expect(s.heir).toMatch(/^Mia extended the term and family ties grew stronger\. Since 2028 the heir has collected \$2,125 from Scarlett's wages/);
    expect(s.facts[0]).toBe('The heir collected $2,125 · still owed: $6,375');
    expect([s.heir, ...s.facts].join(' ')).not.toMatch(/come back|closer than ever/);
    expect(s.tag).toBe('Term extended');
    expect(familyStory(play(12, 'refuse', 'distance', 'en'))!.tag).toBe('Not lent');
  });

  it('a saved and reloaded game makes the same story, and plays on to the same one', () => {
    for (const [f, h] of [['lend', 'extend'], ['refuse', 'help']] as const) {
      const s = play(21, f, h);
      const a = roundTrip(s);
      expect(familyStory(a)).toEqual(familyStory(s));
      ageUp(s);
      ageUp(a);
      settle(s);
      settle(a);
      expect(familyStory(roundTrip(a))).toEqual(familyStory(s));
    }
  });

  it('a normal game never has a story', () => {
    const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'İzmir', seed: 5 }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'tr' } });
    for (let i = 0; i < 20; i++) {
      ageUp(s);
      settle(s);
    }
    expect(familyStory(s)).toBeNull();
  });
});

function fakeCtx() {
  const texts: { s: string; x: number; y: number }[] = [];
  const grad = { addColorStop() {} };
  const g = {
    font: '10px x',
    measureText: (s: string) => ({ width: s.length * 22 }),
    fillText: (s: string, x: number, y: number) => texts.push({ s, x, y }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
  } as unknown as Record<string, unknown>;
  const noop = () => {};
  for (const k of ['fillRect', 'beginPath', 'arc', 'moveTo', 'lineTo', 'closePath', 'fill', 'stroke', 'save', 'restore', 'quadraticCurveTo', 'clip', 'drawImage']) g[k] = noop;
  return { g: g as unknown as StoryCtx, texts };
}

describe('family story card: drawing and the link', () => {
  it('draws the family, both sentences, the ending and the web alpha link inside a 9:16 card', () => {
    expect(STORY_H / STORY_W).toBeCloseTo(16 / 9, 2);
    const s = play(12, 'lend', 'extend', 'en');
    const data = familyStoryCardData(s, familyStory(s)!, 'en');
    const { g, texts } = fakeCtx();
    drawFamilyStoryCard(g, data);
    const said = texts.map((t) => t.s).join('\n');
    expect(said).toContain('The Aksoy family');
    expect(said).toContain('Term extended');
    expect(said).toContain('play.beyond9.studio/?c=family');
    expect(said).toContain('Scarlett');
    for (const t of texts) {
      expect(t.y, t.s).toBeGreaterThan(0);
      expect(t.y, t.s).toBeLessThanOrEqual(STORY_H);
      expect(t.x, t.s).toBeLessThanOrEqual(STORY_W);
    }
  });

  it('carries a campaign the game recognises when someone arrives', () => {
    const link = cardLink('https://play.beyond9.studio', 'lent_extend');
    expect(link).toBe('https://play.beyond9.studio/?utm_source=family_card&utm_medium=share&utm_campaign=family_loan_pilot&utm_content=lent_extend');
    expect(readArrival(new URL(link).search)).toEqual({ source: CARD_SOURCE, campaign: 'family_loan_pilot', content: 'lent_extend', medium: 'share' });
    expect(cardShortLink('https://play.beyond9.studio', 'tr')).toBe('play.beyond9.studio/?c=aile');
    expect(readArrival('?c=aile')?.source).toBe(CARD_SOURCE);
    expect(readArrival('?c=family')?.source).toBe(CARD_SOURCE);
    expect(readArrival('?utm_source=newsletter')).toBeNull();
    expect(readArrival('')).toBeNull();
  });
});
