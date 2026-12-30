// Playtest round 9, texts and small screens: items 126, 127, 129, 133 (E5) and 134 (E6, E8).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { PACKS } from '../src/content/registry';
import type { ChoiceDef } from '../src/content/types';
import { INDUSTRIES, bossState, type Industry } from '../src/content/shared/boss-state';
import { makeCtx } from '../src/engine/context';
import { newGame, type YearMoney } from '../src/engine/game';
import type { GameState, Lang } from '../src/engine/types';
import { getCountry } from '../src/engine/world';
import { localizeEn } from '../src/i18n/dialect';
import { TR_CHALLENGE } from '../src/i18n/ui-challenge';
import { budgetRows } from '../src/ui/life-money';
import { fileDate } from '../src/ui/screens/Backup';

const life = (countryId: string, lang: Lang): GameState => {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId, city: getCountry(countryId).cities[0], seed: 9 },
    { entitlements: ['pack_boss'], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } },
  );
  s.lang = lang;
  s.player.birthYear = s.year - 35;
  s.player.school = null;
  return s;
};

describe('126: the founding line names the company and its kind', () => {
  const found = PACKS.flatMap((p) => p.events ?? []).find((e) => e.id === 'boss.found')!;
  const line = (id: Industry, money: number) => {
    const s = life('us', 'en');
    s.player.money = money;
    const c = makeCtx(s);
    const text = String((found.choices as ChoiceDef[]).find((o) => o.id === id)!.resolve(c));
    return { text, name: bossState(s.player).company!.name };
  };
  const KIND: Record<Industry, string> = {
    cafe: 'a neighborhood café',
    tea: 'a tea brand',
    fashion: 'a clothing label',
    food: 'a food delivery business',
    app: 'a tech startup',
    games: 'a mobile game studio',
  };
  it.each(Object.keys(INDUSTRIES) as Industry[])('%s', (id) => {
    const own = line(id, 500_000);
    expect(own.text).toMatch(/^You put \$[\d,]+ into /);
    expect(own.text).toContain(` into ${own.name}, ${KIND[id]}. You are the founder`);
    const loan = line(id, 0);
    expect(loan.text).toContain(` bank loan in your own name to start ${loan.name}, ${KIND[id]}. No pressure.`);
    expect(own.text + loan.text).not.toContain(' called ');
  });
});

describe('127: the challenge rule does not promise a country', () => {
  it('US dollars or their local equivalent, whatever Custom life says', () => {
    const src = readFileSync('src/ui/screens/NewLife.tsx', 'utf8');
    const rule = src.split('\n').find((l) => l.includes('Points: 10 a year'))!;
    expect(rule).not.toContain('countryId');
    const key = Object.keys(TR_CHALLENGE).find((k) => k.startsWith('Points: 10 a year'))!;
    expect(rule).toContain(key);
    expect(key).toContain('in US dollars or their local equivalent');
    expect(TR_CHALLENGE[key]).toContain('ya da yerel karşılığı');
  });
});

describe('129: the budget in foreign money, in Turkish', () => {
  const year = (k: number): YearMoney =>
    ({
      year: 2060, age: 35, gross: 43_478 * k, pay: 32_617 * k, support: 0, cost: 0, owned: false,
      lines: { living: 17_396 * k, kids: 2_345 * k, rent: 6_860 * k, instalment: 0, upkeep: 0, care: 0, interest: 0, lifestyle: 2_945 * k, wealth: 0, plan: 0 },
    }) as unknown as YearMoney;
  /** The amount a reader takes from "−€16.005", "€1.079 bin". */
  const read = (v: string) => (v.startsWith('−') ? -1 : 1) * Number(v.replace(/[^\d,]/g, '').replace(',', '.')) * (/bin/.test(v) ? 1e3 : 1);
  it.each(['fr', 'us', 'uk', 'jp', 'br'])('%s: exact amounts that add up on screen', (country) => {
    for (const k of [0.2, 1, 7, 90]) {
      const b = year(k);
      const p = life(country, 'tr').player;
      const { rows, total, amount } = budgetRows(b, p, 'tr');
      const rate = getCountry(country).currency.rate;
      const l = b.lines!;
      const raw = (b.pay - l.living - l.kids - l.rent - l.lifestyle) * rate;
      expect(Math.abs(total * rate - raw), `${country} x${k}`).toBeLessThan(5);
      const shown = rows.filter((r) => !r.head && !r.note).reduce((a, r) => a + read(r.v), 0);
      expect(shown).toBe(Math.round(total * rate));
      expect(read(amount(total))).toBe(Math.abs(shown));
      expect(rows.map((r) => r.v).join(' ')).not.toContain('bin');
    }
  });
  it('lira keeps its thousands', () => {
    const { rows } = budgetRows(year(1), life('tr', 'tr').player, 'tr');
    expect(rows.find((r) => r.note)!.v).toMatch(/ bin$/);
  });
});

describe('133 (E5): British and Turkish words in a US life', () => {
  const us = (s: string) => localizeEn(s, 'us');
  it('a home called a flat is an apartment, whatever stands before it', () => {
    expect(us('A second flat in the same street comes up. One flat is plenty.')).toBe('A second apartment in the same street comes up. One apartment is plenty.');
    expect(us('a run-down flat, your parents’ flat, Ann\'s flat, a “cosy” flat, forty flats, a leak in flat 4. Flat 7 has a lawyer.')).toBe(
      'a run-down apartment, your parents’ apartment, Ann\'s apartment, a “cozy” apartment, forty apartments, a leak in apartment 4. Apartment 7 has a lawyer.',
    );
    expect(us('A flat. He has a flat.')).toBe('An apartment. He has an apartment.');
    expect(localizeEn('One flat is plenty.', 'uk')).toBe('One flat is plenty.');
    expect(localizeEn('One flat is plenty.', 'ca')).toBe('One apartment is plenty.');
  });
  it('the other flats stay flat', () => {
    const same = [
      'A flat tire. Two flat tires. Your tires were flat.', 'Your joke fell flat. The soda went flat.', 'She sighed in B flat. A sonata in A flat major. It is in E-flat.',
      'A flat rate, a flat fee of $20, a flat-screen TV, a flat screen.', 'They worked flat out.', 'Everyone lay flat for ten minutes. Lie flat.', 'The cake was a bit flat.', 'Two flat whites.',
      'A flat box, a flat thing, a flat roof, every flat surface.', 'Done in ten seconds flat.', 'A very flat Saturday.', 'The bay was flat as glass.',
    ];
    for (const s of same) expect(us(s)).toBe(s);
  });
  it('a footballer is a football player in the US and Canada', () => {
    expect(us('A famous footballer wants to be the face of it. Two footballers.')).toBe('A famous football player wants to be the face of it. Two football players.');
    expect(localizeEn('A famous footballer', 'uk')).toBe('A famous footballer');
  });

  const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []));
  /** Every sentence in the source that says "flat" (template holes become a name). */
  const sentences = (): string[] => {
    const out: string[] = [];
    for (const f of files('src')) {
      if (/dialect\.ts$|identities\.ts$/.test(f)) continue;
      const text = readFileSync(f, 'utf8');
      if (!/\bflats?\b/i.test(text)) continue;
      const visit = (n: ts.Node): void => {
        const s = ts.isStringLiteralLike(n) ? n.text : ts.isTemplateExpression(n) ? n.head.text + n.templateSpans.map((x) => `Ann${x.literal.text}`).join('') : '';
        if (/\bflats?\b/i.test(s) && /\s/.test(s) && !/^url\(/.test(s)) out.push(s);
        ts.forEachChild(n, visit);
      };
      visit(ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS));
    }
    return out;
  };
  it('no home is called a flat in any line of a US or Canadian life', () => {
    // every other sense the content uses, written out: a new line lands here only after someone has read it
    const OTHER = /flat[ -]pack|flat (?:whites?|tyres?|tires?|out from the first day|out for a week|on the floor|for ten minutes|surface|box|thing|roof|Saturday|as glass|screen)\b|flat-screen|(?:joke fell|bit|in B|ironed|(?:tyres|tires) were) flat/gi;
    const all = sentences();
    expect(all.length).toBeGreaterThan(120);
    for (const country of ['us', 'ca']) {
      const left = all.map((s) => localizeEn(s, country)).filter((s) => /\bflats?\b/i.test(s.replace(OTHER, '')) || /\ba apartment/i.test(s));
      expect(left).toEqual([]);
    }
    // and the other senses are not turned into homes
    for (const s of all) expect((localizeEn(s, 'us').match(OTHER) ?? []).length, s).toBe((s.match(OTHER) ?? []).length);
  });

  it('no dolma or Aunt Sevgi outside the Türkiye packs', () => {
    for (const f of ['src/content/property/events.ts', 'src/content/lineage/events-more.ts']) expect(readFileSync(f, 'utf8')).not.toMatch(/\bof dolma\b|\bThe dolma\b|Sevgi/);
  });
  it('the pack pages word their descriptions in the dialect of the life', () => {
    for (const f of ['src/ui/screens/WebPacks.tsx', 'src/ui/screens/Store.tsx']) {
      const src = readFileSync(f, 'utf8');
      expect(src).toContain('inDialect(p.description)');
      expect(src).toContain('inDialect(b)');
    }
  });
});

describe('134: the file reminder and its date', () => {
  it('the date names the month in English', () => {
    expect(fileDate('2026-12-03T12:00:00.000Z', 'en')).toBe('December 3, 2026');
    expect(fileDate('2026-12-03T12:00:00.000Z', 'tr')).toBe('03.12.2026');
  });
  it('the reminder is built like a coaching tip, so the short-screen rules reach it', () => {
    const src = readFileSync('src/ui/WebAlpha.tsx', 'utf8');
    const nudge = src.slice(src.indexOf('export function FamilyFileNudge'), src.indexOf('export function AlphaSettingsCard'));
    expect(nudge).toContain('class="tip"');
    expect(nudge).toContain('class="icon-box"');
    expect(nudge).toContain('class="grow"');
    // the plain padding stands before the short-screen one, or it wins on every screen
    const css = readFileSync('src/ui/styles.css', 'utf8');
    expect(css.indexOf('.life .tip { padding: 10px 12px; }')).toBeGreaterThan(0);
    expect(css.lastIndexOf('.life .tip { padding: 10px 12px; }')).toBeLessThan(css.indexOf('.life .tip { padding: 6px 10px; }'));
  });
});
