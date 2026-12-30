// Playtest round 7, screen package: double taps on "are you sure?" (S5-01, S5-02), the Life screen on short phones
// (S5-03..05), long surnames (S5-06), the forgotten dead of the households (S5-07) and closed buttons in prison (S4-12).
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ageUp, choose, newGame } from '../src/engine/game';
import { PRUNE, householdChild, livingMembers, pruneHouseholds } from '../src/engine/households';
import { ENDINGS, interactionsFor } from '../src/engine/interactions';
import type { GameState, Person, Profile } from '../src/engine/types';

const read = (f: string) => readFileSync(f, 'utf8');
const profile = { entitlements: [], settings: { themeId: 'evening', language: 'tr', adultContent: false, sound: false } } as unknown as Profile;
const family = (seed: number, years: number) => {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'İzmir', seed }, profile);
  play(s, years);
  return s;
};
function play(s: GameState, years: number) {
  for (let y = 0; y < years && !s.dead; y++) {
    ageUp(s);
    for (let g = 0; g < 20 && s.pending; g++) choose(s, s.pending.choices.filter((c) => !c.disabled)[0].id);
  }
}

describe('S5-01/02: a double tap never answers a destructive question', () => {
  it('both buttons of ConfirmEnd wait until it is armed, without being disabled or restyled', () => {
    const c = read('src/ui/ConfirmEnd.tsx');
    expect(c).toContain("useArmed('open')");
    expect(c).toContain('onClick={() => armed && onNo()}');
    expect(c).toContain('onClick={() => armed && onYes()}');
    expect(c).not.toMatch(/disabled=|class=\{/);
  });
  it('no question with a delete button is drawn outside ConfirmEnd without the same guard', () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.tsx') ? [join(dir, e.name)] : []));
    for (const f of files('src/ui')) {
      const src = read(f);
      if (/btn small danger|class="btn small" style=\{\{ color: 'var\(--text-bad\)' \}\}/.test(src)) expect(src, f).toContain('useArmed(');
    }
  });
});

describe('S5-03..06: small screens', () => {
  const css = read('src/ui/styles.css');
  it('the +n button is never alone on a second row below 390 px', () => {
    expect(css).toMatch(/@media \(max-width: 389px\) \{\s*\.life \.ledger\[data-n='3'\] \.ledger-item:not\(\.ledger-more\) \{ flex-basis: min-content; \}/);
  });
  it('a long surname breaks in a title, and very large text moves the generation to a second line', () => {
    expect(css).toMatch(/\.title-xl \{[^}]*overflow-wrap: anywhere/);
    expect(css).toContain("html[data-text='xlarge'] .life-family { flex-wrap: wrap; }");
  });
});

describe('S5-07: the forgotten dead of the households', () => {
  const over = PRUNE.over;
  afterEach(() => void (PRUNE.over = over));
  const seen = (s: GameState) => {
    const { households: b, ...game } = s;
    return JSON.stringify([game, b!.nextId, b!.list.map(({ spouses: _s, parentsOf: _p, ...h }) => [h.archived ? { ...h, memberIds: 0 } : h, livingMembers(s, h as never), householdChild(s, { ...h, spouses: _s, parentsOf: _p })?.id])]);
  };
  it('drops only dead people nothing else names, and the years after are the same', () => {
    let dropped = 0;
    for (const seed of [3, 4, 5]) {
      // both from a stored save: a key left undefined in memory changes the order of keys
      const raw = JSON.stringify(family(seed, 60));
      const [a, b]: GameState[] = [JSON.parse(raw), JSON.parse(raw)];
      for (let y = 0; y < 25 && !a.dead; y++) {
        PRUNE.over = 1e9;
        play(a, 1);
        PRUNE.over = 0;
        play(b, 1);
        const [x, z] = [seen(a), seen(b)];
        // a short message: the whole save would be printed otherwise
        const at = [...x].findIndex((ch, i) => ch !== z[i]);
        expect(z === x || `${x.slice(at - 60, at + 60)} <> ${z.slice(at - 60, at + 60)}`).toBe(true);
      }
      const gone = Object.keys(a.households!.people).filter((id) => !b.households!.people[id]);
      for (const id of gone) expect(a.households!.people[id].deathYear).toBeDefined();
      dropped += gone.length;
    }
    expect(dropped).toBeGreaterThan(0);
  });
  it('keeps a dead person a decision names, and leaves an ordinary family alone', () => {
    const s = family(4, 40);
    const b = s.households!;
    const like = Object.values(b.people)[0];
    const dead = (id: string): Person => ({ ...like, id, deathYear: s.year - 1 });
    b.people.n9001 = dead('n9001');
    b.people.n9002 = dead('n9002');
    b.list[0].decisions.push({ y: s.year, gen: 1, byId: s.player.id, byName: 'Deniz', kind: 'gift', withId: 'n9001', withName: 'A' });
    pruneHouseholds(s);
    expect(b.people.n9002).toBeDefined();
    PRUNE.over = 0;
    pruneHouseholds(s);
    expect(b.people.n9001).toBeDefined();
    expect(b.people.n9002).toBeUndefined();
  });
});

describe('S4-12: prison says why', () => {
  it('every closed button of a person names the reason, and leaving someone stays open', () => {
    const s = family(4, 12);
    const id = s.player.relations.find((r) => s.people[r.personId].deathYear === undefined)!.personId;
    expect(interactionsFor(s, id).some((o) => o.reason === 'Cezaevindesin')).toBe(false);
    s.player.jailYears = 3;
    const list = interactionsFor(s, id).filter((o) => !ENDINGS.has(o.id));
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((o) => o.disabled && o.reason === 'Cezaevindesin')).toBe(true);
    s.lang = 'en';
    expect(interactionsFor(s, id)[0].reason).toBe('You are in prison');
  });
  it('the yearly count is hidden and furniture names the reason', () => {
    expect(read('src/ui/screens/Family.tsx')).toContain('options.length > 0 && s.player.jailYears === 0 &&');
    expect(read('src/ui/screens/Home.tsx')).toContain('{busy && !placed && <div class="furn-sub">{inPrison(app.lang)}</div>}');
  });
});
