/**
 * Economy V2 · shopkeeping round 2 (Doruk 2026-12-15, brief §2 and §5): every job's way of earning, as data.
 *
 * Three ways money reaches a household from work, kept apart everywhere:
 *  - salaried (`pay`): an employer pays a wage (salaryFor), with the job's yearly risk profile on top
 *    (careers.ts CAREER_PROFILES: sector, harvest, uniform, tips, fares, commission, gigs);
 *  - self-employed: the person sells their own work (fees, fares, commissions, concerts): the same yearly profile,
 *    but what comes in moves with the work found;
 *  - owner (`companyDistribution`): the business pays the household only what it really pays out (a wage it can
 *    afford, a payout), never a salary rung. engine/business.ts keeps the books.
 *
 * OWNER_JOBS lists the jobs whose ownership is a real business: from the rung `from` a player may open, buy or join one
 * (content/base/shop-owner.ts); `rung` is the ownership title (null: no title change, e.g. a doctor's own practice).
 * Ordinary promotion never reaches an ownership rung of these jobs (context.ts promote): no shop for free.
 * Ownership-sounding titles of jobs NOT in OWNER_JOBS stay a salaried rung (OWNER_TITLE_SALARIED, listed in the report).
 */

export type IncomeGroup =
  | 'public' // civil servant, teacher, police: steady pay and seniority
  | 'private' // private-sector employee: pay, a bonus in good years, the risk of losing the job
  | 'tipped' // waiter, hairdresser employee: base pay + tips that follow the customers
  | 'shopkeeper' // a trade with a shop of its own: sales, costs, the till, the ownership share
  | 'farmer' // harvest, climate, prices and inputs
  | 'driver' // taxi and dolmuş: passengers, fuel, upkeep, the plate's rent
  | 'professional' // doctor, lawyer: salaried at an institution, or an own practice
  | 'fighter' // boxer: fights, results, sponsors, injuries
  | 'musician' // concerts, popularity, royalties, costs
  | 'software' // salary, freelance projects or a startup share
  | 'commission'; // realtor, sales: commission on what really sold, dry spells

/** A job whose ownership is a business with books. */
export interface OwnerJob {
  /** engine/business.ts BIZ_KINDS id. */
  kind: string;
  /** The size it opens at (0–3). */
  tier: number;
  /** The rung index of the ownership title; null when the title does not change. */
  rung: number | null;
  /** The rung (index) from which the choice opens. */
  from: number;
  /** The shop's scale against the kind's data (a dentist's practice is a little smaller than a doctor's). */
  scale?: number;
  /** What the place is called. */
  place: readonly [string, string];
}

export const OWNER_JOBS: Record<string, OwnerJob> = {
  baker: { kind: 'bakery', tier: 2, rung: 4, from: 3, place: ['bakery', 'fırın'] },
  simitci: { kind: 'bakery', tier: 2, rung: 4, from: 3, scale: 0.8, place: ['simit bakery', 'simit fırını'] },
  butcher: { kind: 'butcher', tier: 2, rung: 3, from: 2, place: ['butcher shop', 'kasap dükkânı'] },
  florist: { kind: 'plants', tier: 2, rung: 3, from: 2, scale: 0.8, place: ['flower shop', 'çiçekçi dükkânı'] },
  doner: { kind: 'doner', tier: 2, rung: 3, from: 2, place: ['döner shop', 'döner salonu'] },
  jeweler: { kind: 'jeweler', tier: 2, rung: 3, from: 2, place: ['jewellery shop', 'kuyumcu dükkânı'] },
  hairdresser: { kind: 'salon', tier: 2, rung: 3, from: 2, place: ['salon', 'kuaför salonu'] },
  mechanic: { kind: 'repair', tier: 2, rung: 3, from: 2, place: ['garage', 'tamirhane'] },
  tailor: { kind: 'workshop', tier: 2, rung: 3, from: 2, scale: 0.85, place: ['atelier', 'terzihane'] },
  carpenter: { kind: 'workshop', tier: 2, rung: 3, from: 2, place: ['joinery', 'mobilya atölyesi'] },
  welder: { kind: 'workshop', tier: 2, rung: 4, from: 3, scale: 1.1, place: ['metal shop', 'metal atölyesi'] },
  cayci: { kind: 'cafe', tier: 2, rung: 3, from: 2, place: ['coffeehouse', 'kahvehane'] },
  photographer: { kind: 'crafts', tier: 2, rung: 4, from: 3, place: ['photo studio', 'fotoğraf stüdyosu'] },
  dentist: { kind: 'practice', tier: 2, rung: 3, from: 2, scale: 0.9, place: ['clinic', 'muayenehane'] },
  pharmacist: { kind: 'pharmacy', tier: 2, rung: 3, from: 2, place: ['pharmacy', 'eczane'] },
  // own practice beside the institution's ladder: the title stays, the salary stops
  doctor: { kind: 'practice', tier: 2, rung: null, from: 2, place: ['practice', 'muayenehane'] },
  lawyer: { kind: 'practice', tier: 2, rung: null, from: 1, scale: 0.85, place: ['law office', 'avukatlık bürosu'] },
  psychologist: { kind: 'practice', tier: 2, rung: null, from: 2, scale: 0.55, place: ['practice', 'danışmanlık merkezi'] },
  vet: { kind: 'practice', tier: 2, rung: null, from: 2, scale: 0.6, place: ['vet clinic', 'veteriner kliniği'] },
};

/**
 * Ownership-sounding titles that stay a salaried rung (no business behind them yet; listed for Doruk, brief §2):
 * job id → rung index. A save that reached one keeps its pay; it is not a shop and never becomes one by itself.
 */
export const OWNER_TITLE_SALARIED: Record<string, number> = {
  fight_coach: 3,
  farmer: 2,
  fisher: 3,
  taxi: 2,
  realtor: 3,
  shepherd: 3,
  beekeeper: 3,
  trucker: 4,
  trainer: 3,
  driving_instructor: 3,
  translator: 4,
  tour_guide: 3,
  pazarci: 2,
  dolmus: 2,
  electrician: 3,
  construction: 4,
  gardener: 3,
  house_painter: 3,
  plumber: 3,
};

export const INCOME_GROUPS: Record<string, IncomeGroup> = {
  // steady pay and seniority
  police: 'public', teacher: 'public', soldier: 'public', officer: 'public', firefighter: 'public', nurse: 'public',
  civil_servant: 'public', postal: 'public', bus_driver: 'public', social_worker: 'public', librarian: 'public',
  diplomat: 'public', judge: 'public', preschool: 'public', prison_officer: 'public', ranger: 'public', bekci: 'public',
  muhtar: 'public', imam: 'public', politician: 'public', midwife: 'public', paramedic: 'public', atc: 'public',
  kapici: 'public',
  // private employees
  retail: 'private', miner: 'private', chef: 'private', designer: 'private', accountant: 'private', journalist: 'private',
  cabin_crew: 'private', architect: 'private', pilot: 'private', cleaner: 'private', construction: 'private',
  courier: 'private', warehouse: 'private', gardener: 'private', house_painter: 'private', security: 'private',
  trucker: 'private', factory: 'private', plumber: 'private', electrician: 'private', caregiver: 'private',
  hotel: 'private', call_center: 'private', secretary: 'private', bank_teller: 'private', lab_tech: 'private',
  it_support: 'private', zookeeper: 'private', sailor: 'private', trainer: 'private', driving_instructor: 'private',
  physio: 'private', banker: 'private', marketing: 'private', hr: 'private', civil_engineer: 'private',
  tour_guide: 'private', curator: 'private', coach: 'private', fight_coach: 'private', athlete: 'private',
  newspaper: 'private', babysitter: 'private', dog_walker: 'private', tutor: 'private', lifeguard: 'private',
  fast_food: 'private', cashier: 'private', shop_helper: 'private', car_wash: 'private', cinema_usher: 'private',
  seasonal_hotel: 'private', translator: 'private', writer: 'private', artist: 'private', photographer: 'shopkeeper',
  // tips
  waiter: 'tipped', barista: 'tipped', hairdresser: 'shopkeeper', cayci: 'shopkeeper',
  // shopkeepers (OWNER_JOBS)
  baker: 'shopkeeper', simitci: 'shopkeeper', butcher: 'shopkeeper', florist: 'shopkeeper', doner: 'shopkeeper',
  jeweler: 'shopkeeper', mechanic: 'shopkeeper', tailor: 'shopkeeper', carpenter: 'shopkeeper', welder: 'shopkeeper',
  pazarci: 'shopkeeper',
  // the land
  farmer: 'farmer', fisher: 'farmer', shepherd: 'farmer', beekeeper: 'farmer',
  // fares
  taxi: 'driver', dolmus: 'driver',
  // institution or own practice
  doctor: 'professional', surgeon: 'professional', lawyer: 'professional', dentist: 'professional',
  pharmacist: 'professional', psychologist: 'professional', vet: 'professional',
  // fights
  boxer: 'fighter', kickboxer: 'fighter', mma_fighter: 'fighter',
  musician: 'musician',
  engineer: 'software', data_scientist: 'software', game_dev: 'software',
  realtor: 'commission', sales: 'commission',
};
export const incomeGroup = (jobId: string): IncomeGroup => INCOME_GROUPS[jobId] ?? 'private';

/** Professions the brief names that the game does not have as jobs (brief §5: listed, no new career pack). */
export const MISSING_PROFESSIONS = ['grocer (bakkal)', 'greengrocer (manav)', 'freelance software developer (as a job of its own)', 'startup founder (as a job; the Boss pack has the company)', 'notary', 'insurance agent', 'ride-hailing driver'] as const;

/** Whether this rung of this job is a business-owner rung (no salary when the player owns the business). */
export const isOwnerRung = (jobId: string | null | undefined, level: number): boolean => {
  const o = jobId ? OWNER_JOBS[jobId] : undefined;
  return !!o && o.rung !== null && level === o.rung;
};

/**
 * Whether the player owns the business of their own job (an ownership rung of OWNER_JOBS, or a doctor's own practice):
 * then the job pays no salary (game.ts), the business's books pay the household (content/base/side-business.ts).
 */
export function ownsJobBusiness(p: { jobId: string | null; jobLevel: number; retired?: boolean; ext?: Record<string, unknown> }): boolean {
  const b = p.ext?.side as { job?: string } | undefined;
  if (!b?.job || p.jobId !== b.job || p.retired) return false;
  const o = OWNER_JOBS[b.job];
  return !!o && (o.rung === null || p.jobLevel === o.rung);
}
