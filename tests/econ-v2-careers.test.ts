// Economy V2 (P1, careers): each career's economic identity holds (careers.ts CAREER_PROFILES, content/base/career-profiles.ts).
import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { BASE_JOBS, CAREER_PROFILES, DEFAULT_SUMMIT, levelMultiplier, promotionOdds, salaryFor, STEP_RAISES, summitOpen, summitShare } from '../src/engine/careers';
import { makeCtx } from '../src/engine/context';
import { careerProgressView } from '../src/engine/career-progress';
import { careerProfileYear, careerShopWorth, shopCapital, shopOf, UNIFORM_PENSION_YEARS, UNIFORM_SERVICE_BONUS } from '../src/content/base/career-profiles';
import { packNetWorth } from '../src/content/registry';
import type { GameState } from '../src/engine/types';
import { getCountry } from '../src/engine/world';
import { checkGame } from '../src/platform/save-guard';
import { careerOnYear } from '../src/content/base/activities-careers';

const ageUpCareer = (c: ReturnType<typeof makeCtx>) => careerOnYear(c);

const job = (id: string) => BASE_JOBS.find((j) => j.id === id)!;
const TR = getCountry('tr').wageFactor;

function worker(id: string, seed = 7, level = 0, age = 30): GameState {
  const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'Ankara', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false } });
  s.player.birthYear = s.year - age;
  s.player.school = null;
  s.player.education = 'university';
  s.player.stats = { ...s.player.stats, health: 90, smarts: 70, happiness: 70 };
  s.player.money = 0;
  makeCtx(s).h.setJob(id);
  s.player.jobLevel = level;
  s.player.jobYears = 6;
  return s;
}
const settle = (s: GameState) => {
  for (let i = 0; i < 10 && s.pending; i++) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
};
/** The yearly profile alone, `years` times (the year moves on so seniority and the ledger behave). */
function profileYears(s: GameState, years: number, each?: (s: GameState) => void): void {
  for (let i = 0; i < years; i++) {
    careerProfileYear(makeCtx(s));
    each?.(s);
    s.year++;
  }
}

describe('no automatic raise: the pay of a rung is unchanged', () => {
  it('pins base salaries and the rung multipliers', () => {
    expect(STEP_RAISES).toEqual([0.12, 0.15, 0.18, 0.2]);
    expect(levelMultiplier(3)).toBeCloseTo(1.12 * 1.15 * 1.18, 10);
    const pins: Record<string, number> = { doctor: 95000, nurse: 58000, police: 45000, engineer: 72000, teacher: 46000, barista: 24000, retail: 26000, mechanic: 29000, farmer: 21000, artist: 13000, boxer: 14000, athlete: 30000, soldier: 30000, officer: 46000 };
    for (const [id, base] of Object.entries(pins)) {
      expect(job(id).baseSalary).toBe(base);
      expect(salaryFor(job(id), 0, 1)).toBe(base);
    }
  });
});

describe('summit: only some reach the top rung by ordinary promotion', () => {
  it('has a share per job and a default', () => {
    expect(summitShare('doctor')).toBeLessThan(0.2);
    expect(summitShare('police')).toBeLessThan(summitShare('teacher'));
    expect(summitShare('soldier')).toBeGreaterThanOrEqual(0.5);
    expect(summitShare('officer')).toBe(0);
    expect(summitShare('accountant')).toBe(DEFAULT_SUMMIT);
    for (const p of Object.values(CAREER_PROFILES)) if (p.summit !== undefined) expect(p.summit).toBeGreaterThanOrEqual(0);
  });
  it('opens wider with job performance, within 0.7–1.5×', () => {
    expect(summitOpen('nurse', 0.12, 50)).toBe(true); // 0.15 × 0.83
    expect(summitOpen('nurse', 0.12, 20)).toBe(false); // 0.15 × 0.7
    expect(summitOpen('nurse', 0.2, 100)).toBe(true); // 0.15 × 1.5
    expect(summitOpen('nurse', 0.23, 100)).toBe(false);
  });
  it('blocks the yearly-roll promotion to the top without a ticket, allows it with one', () => {
    for (const [u, ok] of [[0.99, false], [0.01, true]] as const) {
      const s = worker('nurse', 3, 2, 50);
      (s.player.ext as Record<string, unknown>).summit = { job: 'nurse', u };
      (s.player.ext as Record<string, unknown>).levelYear = s.year - 10;
      expect(makeCtx(s).h.promote()).toBe(ok);
      expect(s.player.jobLevel).toBe(ok ? 3 : 2);
    }
  });
  it('draws the ticket once for an older save and keeps it', () => {
    const s = worker('barista', 4, 2, 50);
    (s.player.ext as Record<string, unknown>).levelYear = s.year - 10;
    expect((s.player.ext as Record<string, unknown>).summit).toBeUndefined();
    makeCtx(s).h.promote();
    const t = (s.player.ext as { summit?: { job: string; u: number } }).summit;
    expect(t?.job).toBe('barista');
    const loaded = checkGame(JSON.parse(JSON.stringify(s)), {});
    expect(loaded.ok).toBe(true);
  });
  it("a hard-working nurse reaches the top rung in far fewer lives than before (was ~75–85%)", () => {
    let top = 0;
    const N = 12;
    for (let seed = 1; seed <= N; seed++) {
      const s = worker('nurse', seed * 31, 0, 25);
      for (let y = 0; y < 38 && !s.dead; y++) {
        doActivity(s, 'work_hard');
        settle(s);
        ageUp(s);
        settle(s);
        if (s.player.jobId === 'nurse' && s.player.jobLevel === 3) {
          top++;
          break;
        }
      }
    }
    expect(top / N).toBeLessThan(0.45);
  });
});

describe('artist: rungs from exhibitions, a wide gap between success and failure', () => {
  it('the yearly roll and hard work cannot promote a painter', () => {
    expect(promotionOdds(job('artist'), 0, 100, 40)).toBe(0);
    const s = worker('artist', 5, 0, 40);
    (s.player.ext as Record<string, unknown>).levelYear = s.year - 10;
    expect(makeCtx(s).h.promote()).toBe(false);
  });
  it('a renowned painter sells for many times what a struggling one does', () => {
    const sales = (level: number) => {
      let total = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const s = worker('artist', seed, level, 40);
        s.player.flags.breakthrough = s.year; // no second breakthrough
        for (let y = 0; y < 20; y++) {
          const before = s.player.money;
          makeCtx(s).h.job(); // keep the job
          (s.player.ext as Record<string, unknown>).levelYear = s.year; // no exhibition step during the measure
          const c = makeCtx(s);
          // the base pack's yearly career logic
          ageUpCareer(c);
          total += Math.max(0, s.player.money - before);
          s.year++;
        }
      }
      return total;
    };
    expect(sales(3)).toBeGreaterThan(sales(0) * 20);
  });
});


describe('farmer: the harvest moves income up and down in proportion to pay', () => {
  it('has bumper and loss years, and a mean close to zero', () => {
    const s = worker('farmer', 9, 1, 40);
    const pay = salaryFor(job('farmer'), 1, TR, s.player.jobYears);
    const deltas: number[] = [];
    profileYears(s, 400, (st) => {
      deltas.push(st.player.money);
    });
    const years = deltas.map((m, i) => m - (i ? deltas[i - 1] : 0));
    const ups = years.filter((d) => d > 0).length / years.length;
    const downs = years.filter((d) => d < 0).length / years.length;
    expect(ups).toBeGreaterThan(0.12);
    expect(downs).toBeGreaterThan(0.2);
    const mean = years.reduce((a, b) => a + b, 0) / years.length;
    expect(Math.abs(mean)).toBeLessThan(0.08 * pay);
    expect(Math.min(...years)).toBeLessThan(-0.45 * pay);
  });
});

describe('software: sector booms and busts, the rung is kept', () => {
  it('pays bonuses in boom years and costs months of pay in bust years', () => {
    const s = worker('engineer', 13, 2, 35);
    let busts = 0;
    let booms = 0;
    profileYears(s, 300, (st) => {
      const log = st.player.log[st.player.log.length - 1]?.text ?? '';
      if (/let a third|was bought/.test(log)) busts++;
      if (/bonus/.test(log)) booms++;
      st.player.log.push({ text: '' } as never);
      if (st.player.jobYears === 0) st.player.jobYears = 5;
      expect(st.player.jobLevel).toBe(2);
      expect(st.player.jobId).toBe('engineer');
    });
    expect(booms / 300).toBeGreaterThan(0.06);
    expect(busts / 300).toBeGreaterThan(0.02);
    expect(busts).toBeLessThan(booms);
  });
  it('shows the opening at the top as a visible requirement on the evidence ladder', () => {
    const s = worker('engineer', 21, 3, 45);
    s.player.careerDistinction = 'technical';
    (s.player.ext as Record<string, unknown>).summit = { job: 'engineer', u: 0.99 };
    const route = careerProgressView(s)!.routes[0];
    const row = route.requirements.find((r) => r.label === 'Üst kademede açık pozisyon' || r.label === 'An opening at the top');
    expect(row).toEqual(expect.objectContaining({ value: 0, needed: 1 }));
    (s.player.ext as Record<string, unknown>).summit = { job: 'engineer', u: 0.01 };
    expect(careerProgressView(s)!.routes[0].requirements.find((r) => r.needed === 1 && r.value === 1 && /açık|opening/i.test(r.label))).toBeTruthy();
  });
});

describe('uniform: seniority, duty risk and an early service pension', () => {
  it('counts a quarter extra service a year (yıpranma payı)', () => {
    const s = worker('police', 17, 1, 40);
    (s.player.ext as Record<string, unknown>).econ = { service: 10 };
    profileYears(s, 4);
    const service = (s.player.ext as { econ: { service: number } }).econ.service;
    expect(service).toBeCloseTo(10 + 4 * UNIFORM_SERVICE_BONUS, 5);
  });
  it('offers the service pension after the service years, and it retires the player', () => {
    const s = worker('soldier', 19, 3, 48);
    (s.player.ext as Record<string, unknown>).econ = { service: UNIFORM_PENSION_YEARS - 1 };
    doActivity(s, 'career_service_pension');
    expect(s.player.retired).toBeFalsy();
    (s.player.ext as Record<string, unknown>).econ = { service: UNIFORM_PENSION_YEARS };
    doActivity(s, 'career_service_pension');
    expect(s.player.retired).toBe(true);
    expect(s.player.jobId).toBeNull();
  });
});

describe('owner: a master opens a shop with capital; profit and value move; sold on retirement', () => {
  it('needs the capital, then makes the player the owner', () => {
    const s = worker('mechanic', 23, 2, 38);
    (s.player.ext as Record<string, unknown>).levelYear = s.year - 3;
    const cap = shopCapital(job('mechanic'), 'tr');
    s.player.money = cap - 1;
    doActivity(s, 'career_own_shop');
    expect(shopOf(s.player)).toBeUndefined();
    s.player.money = cap + 10;
    s.player.actionsThisYear = {};
    doActivity(s, 'career_own_shop');
    expect(s.player.jobLevel).toBe(3);
    expect(shopOf(s.player)?.capital).toBe(cap);
    expect(s.player.money).toBe(10);
    expect(careerShopWorth(s)).toBeGreaterThan(0);
    expect(packNetWorth(s)).toBeGreaterThanOrEqual(careerShopWorth(s));
  });
  it('spreads outcomes: some shops grow, and the sale on retirement pays the value', () => {
    const values: number[] = [];
    for (let seed = 1; seed <= 10; seed++) {
      const s = worker('mechanic', seed * 7, 3, 40);
      s.player.money = 1_000_000;
      (s.player.ext as Record<string, unknown>).careerShop = { job: 'mechanic', since: s.year, value: 10000, capital: 12000 };
      profileYears(s, 20);
      const shop = shopOf(s.player);
      values.push(shop?.value ?? 0);
      if (shop) {
        const before = s.player.money;
        s.player.retired = true;
        s.player.jobId = null;
        careerProfileYear(makeCtx(s));
        expect(s.player.money).toBe(before + shop.value);
        expect(shopOf(s.player)).toBeUndefined();
      }
    }
    expect(Math.max(...values)).toBeGreaterThan(Math.min(...values) * 1.5);
  });
  it('closes the shop in a crisis year when the owner is in debt', () => {
    let closed = 0;
    for (let seed = 1; seed <= 30 && !closed; seed++) {
      const s = worker('baker', seed, 4, 45);
      (s.player.ext as Record<string, unknown>).careerShop = { job: 'baker', since: s.year, value: 10000, capital: 12000 };
      profileYears(s, 40, (st) => {
        st.player.money = -1;
      });
      if (!shopOf(s.player)) {
        closed++;
        expect(s.player.jobLevel).toBe(3);
      }
    }
    expect(closed).toBe(1);
  });
});
