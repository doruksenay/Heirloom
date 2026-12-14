import { describe, expect, it } from 'vitest';
import '../src/content/base/index';
import { griefEvents } from '../src/content/base/events-grief';
import type { Ctx } from '../src/content/types';

// The second parent's house must not give back what the first parent's house already did
// (Tur 3: "the first drawing you ever made" was found twice in one life once the dice shifted).
const ev = griefEvents.find((e) => e.id === 'base.grief_parent_adult')!;

function ctx(roll: number, logTexts: string[]): Ctx {
  const vars: Record<string, unknown> = {};
  const p = {
    relations: [
      { personId: 'mum', kind: 'mother' },
      { personId: 'dad', kind: 'father' },
    ],
    log: logTexts.map((text) => ({ text })),
  };
  return {
    vars,
    rng: { int: () => roll },
    p,
    s: { player: p, people: { mum: { deathYear: 2040 }, dad: { deathYear: 2050 } } },
    h: { flag: () => {} },
  } as unknown as Ctx;
}

describe('grief: parent house finds', () => {
  it('keeps the rolled find when nothing was found before', () => {
    const c = ctx(1, []);
    ev.setup!(c);
    expect(c.vars.find).toBe(1);
  });

  it('skips a find already told in this life (EN or TR text)', () => {
    const drawingEn = 'At the back of a cupboard you found the first drawing you ever made, framed, behind the wardrobe.';
    const drawingTr = 'Bir dolabın en arkasında ilk yaptığın resmi; çerçevelenmiş, dolabın arkasında buldun.';
    for (const told of [drawingEn, drawingTr]) {
      const c = ctx(3, [told]);
      ev.setup!(c);
      expect(c.vars.find).not.toBe(3);
    }
  });
});
