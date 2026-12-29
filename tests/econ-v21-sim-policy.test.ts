import { describe, expect, it } from 'vitest';
import { firstOf, manageAnswer, POLICIES, POLICY_DEFS, policyAnswer, policyFromEnv } from '../scripts/econ-v2/policy';
import { HARNESS, playDynasty, poorRuleFromEnv } from '../scripts/econ-v2/bot';

// Economy V2.1 (Doruk §10): the matrix bot's decision policies (scripts/econ-v2/policy.ts) and the V2.1 harness fields.
describe('econ-v2.1 sim: bot policies', () => {
  it('selects the policy from POLICY, random by default, and rejects unknown names', () => {
    expect(policyFromEnv({})).toBe('random');
    expect(policyFromEnv({ POLICY: 'manager' })).toBe('manager');
    expect(() => policyFromEnv({ POLICY: 'yolo' })).toThrow(/unknown/);
    expect(POLICIES).toHaveLength(8);
  });

  it('random has no opinion (the V2 bot\'s seeded pick decides, so old numbers reproduce)', () => {
    for (const ev of ['base.sb_gap', 'base.shop_choice', 'base.debt_bankrupt', 'base.hh_ask', 'life.anything'])
      expect(policyAnswer('random', ev, ['savings', 'loan', 'stay', 'open', 'file', 'keep', 'lend', 'refuse', 'wait'])).toBeUndefined();
  });

  it('answers the key economic decisions in character', () => {
    const gap = ['savings', 'defer', 'loan', 'home', 'family_loan', 'family_gift', 'partner', 'close', 'wait'];
    expect(policyAnswer('cautious', 'base.sb_gap', gap)).toBe('savings');
    expect(policyAnswer('risky', 'base.sb_gap', gap)).toBe('loan');
    expect(policyAnswer('waiter', 'base.sb_gap', gap)).toBe('wait');
    // the financing seeker funds the gap with what is offered when there are no savings
    expect(policyAnswer('financing', 'base.sb_gap', ['defer', 'family_loan', 'close', 'wait'])).toBe('family_loan');
    const fork = ['stay', 'open', 'buy', 'partner'];
    expect(policyAnswer('cautious', 'base.shop_choice', fork)).toBe('stay');
    expect(policyAnswer('career', 'base.shop_choice', fork)).toBe('stay');
    expect(policyAnswer('risky', 'base.shop_choice', fork)).toBe('open');
    expect(policyAnswer('manager', 'base.shop_choice', fork)).toBe('buy');
    expect(policyAnswer('cautious', 'base.hh_ask', ['lend', 'small', 'gift', 'refuse'])).toBe('refuse');
    expect(policyAnswer('risky', 'base.hh_ask', ['lend', 'small', 'gift', 'refuse'])).toBe('lend');
    expect(policyAnswer('waiter', 'base.debt_bankrupt', ['file', 'keep'])).toBe('keep');
    expect(policyAnswer('balanced', 'base.debt_bankrupt', ['file', 'keep'])).toBe('file');
    // generic lists only touch economic events, except the waiter's wait/later everywhere
    expect(policyAnswer('cautious', 'life.street_music', ['tip', 'sing', 'walk'])).toBeUndefined();
    expect(policyAnswer('waiter', 'base.ad_root_canal', ['save', 'pull', 'wait'])).toBe('wait');
    // an answer that is not offered falls through (random pick)
    expect(policyAnswer('cautious', 'base.shop_choice', ['open', 'buy'])).toBeUndefined();
  });

  it('policy tables name real event namespaces and the wildcard picks the first match', () => {
    for (const d of Object.values(POLICY_DEFS))
      for (const [ev, ids] of Object.entries(d.events)) {
        expect(ev).toMatch(/^(base|sc)\./);
        expect(ids.length).toBeGreaterThan(0);
      }
    expect(firstOf(['sell_*', 'keep'], ['keep', 'sell_car'])).toBe('sell_car');
    expect(firstOf(['ask*'], ['none', 'ask1'])).toBe('ask1');
  });

  it('the active manager cuts staff after a loss, reinvests while the till is thin, takes the surplus home later', () => {
    const ids = ['price_low', 'price_high', 'lean', 'pay_keep', 'pay_max', 'wage'];
    expect(manageAnswer({ last: -10, cash: 0 }, 50, ids)).toBe('lean');
    expect(manageAnswer({ last: 10, lean: true, cash: 0 }, 50, ids)).toBe('lean');
    expect(manageAnswer({ last: 10, cash: 10, payout: 'normal' }, 50, ids)).toBe('pay_keep');
    expect(manageAnswer({ last: 10, cash: 100, payout: 'keep' }, 50, [...ids, 'pay_normal'])).toBe('pay_normal');
    expect(manageAnswer({ last: 10, cash: 100, payout: 'normal' }, 50, ids)).toBeUndefined();
    expect(manageAnswer(undefined, 0, ids)).toBeUndefined();
  });

  it('a dynasty records its policy, the poor-class rule and the job it worked', () => {
    expect(poorRuleFromEnv({})).toBe('money');
    expect(poorRuleFromEnv({ POOR: 'smarts' })).toBe('money+smarts');
    const d = playDynasty({ mode: 'controlled', route: 'teacher', style: 'normal', klass: 'poor', country: 'tr', idx: 0, gens: 1, policy: 'cautious' });
    expect(d.policy).toBe('cautious');
    expect(d.poorRule).toBe('money');
    expect(d.harness).toBe(HARNESS);
    const r = d.rows[0];
    expect(r.policy).toBe('cautious');
    expect(r.mainJob).toBe('teacher');
    expect(r.targetYears).toBeGreaterThan(20);
    // the random policy writes no policy field on the dynasty (V2 result files keep their keys)
    expect(playDynasty({ mode: 'controlled', route: 'teacher', style: 'normal', klass: 'middle', country: 'tr', idx: 0, gens: 1 }).policy).toBeUndefined();
  }, 60_000);
});
