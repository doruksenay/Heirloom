/**
 * Economy V2.1 (Doruk §10): the matrix bot's decision policies, measured apart.
 *
 * A policy answers the economic decisions (business fork, a hole in the till, loans asked and offered, the debt
 * cascade, home and car purchases, partnership calls) and, for two policies, adds yearly actions (career-focused:
 * study and career activities; active business manager: runs the business every year). The route (bot.ts ROUTES)
 * still says WHAT the family does (doctor, small business, ...); the policy says HOW it decides.
 *
 *   random     rastgele (default): every decision not fixed by the route is a seeded random pick, as in V2. Old
 *              numbers reproduce bit for bit with POLICY unset or POLICY=random.
 *   cautious   temkinli: no new debt, no new business, pays from savings, refuses lending, cuts spending early.
 *   balanced   dengeli: savings first, then the cheapest financing; lends a little; plans repayments.
 *   risky      riskli: opens and grows businesses, borrows, signs big clients, lends in full.
 *   financing  finansman arayan: always funds a gap (bank, family, deferral, home, partner), takes every loan offered.
 *   waiter     sürekli bekleyen: waits, defers, keeps, "later" wherever that is an answer.
 *   career     kariyer odaklı: studies at school, takes courses, networks and finds a mentor, no business of its own.
 *   manager    işletmesini aktif yöneten: buys/opens the shop when the fork comes, runs it every year (prices, staff,
 *              payout by the till), grows and pushes it, funds gaps sensibly, keeps it rather than selling.
 *
 * The env knobs that existed before still work and win over the policy: GAP=fund (base.sb_gap financed), FORK=stay|open
 * (base.shop_choice), EDU_BOT=old (school years as before V2.1 task 7).
 *
 * Old trees: an event that does not exist there never comes, so its answer is simply never used. Nothing here imports
 * the engine, so this file copies onto any tree.
 */

export const POLICIES = ['random', 'cautious', 'balanced', 'risky', 'financing', 'waiter', 'career', 'manager'] as const;
export type Policy = (typeof POLICIES)[number];
export const POLICY_TR: Record<Policy, string> = {
  random: 'rastgele', cautious: 'temkinli', balanced: 'dengeli', risky: 'riskli', financing: 'finansman arayan',
  waiter: 'sürekli bekleyen', career: 'kariyer odaklı', manager: 'işletmesini aktif yöneten',
};

/** The env policy (POLICY), or random. An unknown name is an error, never a silent default. */
export function policyFromEnv(env: Record<string, string | undefined> | undefined): Policy {
  const v = env?.POLICY?.trim();
  if (!v) return 'random';
  if (!(POLICIES as readonly string[]).includes(v)) throw new Error(`POLICY=${v}: unknown (one of ${POLICIES.join(', ')})`);
  return v as Policy;
}

/** Events whose answers are economic decisions (the generic preference lists apply only to these). */
export const ECON_EVENT = /^(base\.(sb_|shop_|pt_|fl_|hh_ask|debt_|mortgage_|home_listings|car_pay|car_shop|sibling_|career_change|job_recruiter|mr_lend|hl_borrow|ad_kid_house_loan|lv_inlaws_loan|lz_shop)|sc\.fr_loan|prop\.)/;

/** Per policy: answers by event id (first available wins; `x*` = first id starting with x), then generic lists. */
interface PolicyDef {
  events: Record<string, string[]>;
  /** For any economic event without its own list. */
  econ: string[];
  /** For every event (economic or not). */
  all?: string[];
}

const LEND_NONE = { 'base.hh_ask': ['refuse'], 'base.fl_ask': ['refuse'], 'base.sibling_loan': ['refuse'], 'base.lv_inlaws_loan': ['no'], 'base.mr_lend_friend': ['no'], 'base.hl_borrow': ['no'], 'sc.fr_loan': ['no'] };
const LEND_SMALL = { 'base.hh_ask': ['small', 'refuse'], 'base.fl_ask': ['refuse'], 'base.sibling_loan': ['refuse'], 'base.lv_inlaws_loan': ['small', 'no'], 'base.mr_lend_friend': ['half', 'no'], 'base.hl_borrow': ['no'], 'sc.fr_loan': ['no'] };
const LEND_ALL = { 'base.hh_ask': ['lend', 'gift'], 'base.fl_ask': ['lend'], 'base.sibling_loan': ['lend'], 'base.lv_inlaws_loan': ['lend'], 'base.mr_lend_friend': ['all'], 'base.hl_borrow': ['lend'], 'sc.fr_loan': ['lend'] };

export const POLICY_DEFS: Record<Exclude<Policy, 'random'>, PolicyDef> = {
  cautious: {
    events: {
      ...LEND_NONE,
      'base.shop_choice': ['stay'],
      'base.sb_old_shop': ['pass'],
      'base.sb_start': ['tutor', 'crafts', 'stall', 'plants'],
      'base.sb_gap': ['savings', 'family_gift', 'close', 'wait'],
      'base.sb_losing': ['smaller', 'sell', 'close'],
      'base.sb_close': ['sell', 'close'],
      'base.sb_buyout': ['sell'],
      'base.pt_offer': ['no'],
      'base.pt_call': ['sell', 'close', 'pay'],
      'base.pt_out': ['buyout', 'close'],
      'base.debt_cut': ['frugal', 'belt'],
      'base.debt_letter': ['plan', 'sell', 'family'],
      'base.debt_family': ['ask0', 'none'],
      'base.debt_sell': ['sell_*', 'keep'],
      'base.debt_home': ['sell_*', 'rent_*', 'stay'],
      'base.debt_bankrupt': ['keep'],
      'base.mortgage_break': ['keep'],
      'base.home_listings': ['stay'],
      'base.car_pay': ['cash', 'back'],
      'base.car_shop': ['leave'],
      'base.lz_shop': ['none'],
      'base.career_change': ['stay'],
    },
    econ: ['no', 'refuse', 'none', 'stay', 'pass', 'keep', 'leave', 'savings', 'cash', 'small'],
  },
  balanced: {
    events: {
      ...LEND_SMALL,
      'base.sb_gap': ['savings', 'loan', 'family_loan', 'defer', 'home', 'close'],
      'base.sb_losing': ['smaller', 'keep'],
      'base.pt_offer': ['minor', 'no'],
      'base.pt_call': ['pay', 'cover', 'sell'],
      'base.debt_cut': ['belt', 'frugal'],
      'base.debt_letter': ['plan', 'family'],
      'base.debt_family': ['ask0', 'none'],
      'base.debt_sell': ['sell_*', 'keep'],
      'base.debt_home': ['stay'],
      'base.debt_bankrupt': ['file'],
      'base.mortgage_break': ['keep'],
      'base.home_listings': ['l0', 'loan', 'stay'],
      'base.car_pay': ['cash', 'loan'],
    },
    econ: [],
  },
  risky: {
    events: {
      ...LEND_ALL,
      'base.shop_choice': ['open', 'partner', 'buy'],
      'base.sb_old_shop': ['reopen'],
      'base.sb_start': ['bakery', 'repair', 'stall', 'crafts'],
      'base.sb_gap': ['loan', 'home', 'family_loan', 'defer', 'partner', 'savings', 'wait'],
      'base.sb_losing': ['keep'],
      'base.sb_close': ['keep'],
      'base.sb_buyout': ['keep'],
      'base.sb_big_client': ['sign'],
      'base.sb_rush_order': ['yes'],
      'base.sb_viral': ['all'],
      'base.sb_burnout': ['push'],
      'base.pt_offer': ['join'],
      'base.pt_call': ['pay', 'cover'],
      'base.debt_cut': ['carry'],
      'base.debt_letter': ['ignore', 'plan'],
      'base.debt_sell': ['keep'],
      'base.debt_home': ['stay'],
      'base.debt_bankrupt': ['file'],
      'base.mortgage_break': ['keep'],
      'base.home_listings': ['loan', 'l1', 'l0'],
      'base.car_pay': ['loan'],
      'base.career_change': ['leap'],
    },
    econ: ['yes', 'sign', 'join', 'buy', 'loan', 'lend', 'keep', 'push', 'all'],
  },
  financing: {
    events: {
      ...LEND_SMALL,
      'base.shop_choice': ['buy', 'open', 'partner'],
      'base.sb_gap': ['savings', 'loan', 'family_loan', 'defer', 'home', 'partner', 'family_gift'],
      'base.sb_losing': ['keep', 'smaller'],
      'base.sb_close': ['keep'],
      'base.pt_offer': ['join', 'minor'],
      'base.pt_call': ['pay', 'cover'],
      'base.debt_cut': ['belt', 'carry'],
      'base.debt_letter': ['family', 'plan'],
      'base.debt_family': ['ask0', 'ask1', 'ask2', 'ask*'],
      'base.debt_sell': ['keep'],
      'base.debt_home': ['stay'],
      'base.debt_bankrupt': ['keep'],
      'base.mortgage_break': ['keep'],
      'base.home_listings': ['loan', 'l0', 'l1'],
      'base.car_pay': ['loan'],
    },
    econ: ['loan', 'family_loan', 'ask*', 'pay', 'cover', 'keep'],
  },
  waiter: {
    events: {
      'base.shop_choice': ['stay'],
      'base.sb_gap': ['wait', 'defer'],
      'base.sb_losing': ['keep'],
      'base.sb_close': ['keep'],
      'base.debt_cut': ['carry'],
      'base.debt_letter': ['ignore'],
      'base.debt_family': ['none'],
      'base.debt_sell': ['keep'],
      'base.debt_home': ['stay'],
      'base.debt_bankrupt': ['keep'],
      'base.mortgage_break': ['keep'],
      'base.home_listings': ['stay'],
      'base.pt_offer': ['no'],
    },
    econ: ['wait', 'later', 'defer', 'keep', 'stay', 'pass', 'none', 'carry', 'ignore', 'no', 'refuse'],
    all: ['wait', 'later', 'defer'],
  },
  career: {
    events: {
      ...LEND_SMALL,
      'base.shop_choice': ['stay'],
      'base.sb_old_shop': ['pass'],
      'base.sb_start': ['no'],
      'base.pt_offer': ['no'],
      'base.career_change': ['course', 'leap', 'stay'],
      'base.job_recruiter': ['enlist'],
      'base.debt_cut': ['belt', 'frugal'],
      'base.debt_letter': ['plan'],
      'base.debt_bankrupt': ['file'],
    },
    econ: [],
    all: ['promote', 'accept', 'course', 'study'],
  },
  manager: {
    events: {
      ...LEND_SMALL,
      'base.shop_choice': ['buy', 'open', 'partner'],
      'base.sb_old_shop': ['reopen'],
      'base.sb_start': ['bakery', 'repair', 'stall'],
      'base.sb_gap': ['savings', 'loan', 'family_loan', 'defer', 'partner', 'home'],
      'base.sb_losing': ['smaller', 'keep'],
      'base.sb_close': ['keep'],
      'base.sb_buyout': ['keep'],
      'base.sb_big_client': ['sign'],
      'base.sb_rush_order': ['yes'],
      'base.sb_competitor': ['quality'],
      'base.sb_bad_review': ['reply'],
      'base.sb_apprentice': ['teach'],
      'base.sb_burnout': ['rest'],
      'base.sb_theft': ['restock'],
      'base.sb_supplier': ['pay'],
      'base.sb_inspector': ['show'],
      'base.sb_viral': ['list'],
      'base.pt_offer': ['minor', 'join'],
      'base.pt_call': ['pay', 'cover'],
      'base.pt_out': ['buyout'],
      'base.debt_cut': ['belt'],
      'base.debt_letter': ['plan'],
      'base.debt_bankrupt': ['file'],
    },
    econ: [],
  },
};

/** First available id of `want` (`x*` = first id starting with x). */
export function firstOf(want: string[], ids: string[]): string | undefined {
  for (const w of want) {
    if (w.endsWith('*')) {
      const hit = ids.find((id) => id.startsWith(w.slice(0, -1)));
      if (hit) return hit;
    } else if (ids.includes(w)) return w;
  }
  return undefined;
}

/** The policy's answer to an event (undefined: no opinion, the bot's seeded random pick decides, as before). */
export function policyAnswer(policy: Policy, ev: string, ids: string[]): string | undefined {
  if (policy === 'random') return undefined;
  const d = POLICY_DEFS[policy];
  const own = d.events[ev];
  if (own) {
    const hit = firstOf(own, ids);
    if (hit) return hit;
  }
  if (ECON_EVENT.test(ev) && d.econ.length) {
    const hit = firstOf(d.econ, ids);
    if (hit) return hit;
  }
  if (d.all) return firstOf(d.all, ids);
  return undefined;
}

/** Yearly career actions of the career-focused policy (each run only when the game offers it). */
export const CAREER_ACTS = ['career_course', 'career_network', 'career_mentor'];

/**
 * The active manager's answer to base.sb_manage, from the business's own numbers: staff back when the last year made
 * money and staff were cut; staff cut after a loss; payout "keep" while the till is under its reserve (reinvest),
 * "normal" once it is above; list prices. Fields are read defensively (older trees: no such event).
 */
export function manageAnswer(b: { last?: number; lean?: boolean; payout?: string; price?: string; cash?: number } | undefined, reserve: number, ids: string[]): string | undefined {
  if (!b) return undefined;
  const last = b.last ?? 0;
  if (last < 0 && !b.lean && ids.includes('lean')) return 'lean';
  if (last > 0 && b.lean && ids.includes('lean')) return 'lean';
  const till = b.cash ?? 0;
  if (till < reserve && b.payout !== 'keep' && ids.includes('pay_keep')) return 'pay_keep';
  if (till >= reserve && b.payout === 'keep' && ids.includes('pay_normal')) return 'pay_normal';
  if ((b.price ?? 'list') !== 'list' && ids.includes('price_list')) return 'price_list';
  return undefined;
}
