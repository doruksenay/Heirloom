export type Gender = 'female' | 'male';
export type StatKey = 'happiness' | 'health' | 'smarts' | 'looks';
export type Stats = Record<StatKey, number>;

/**
 * 'aunt': a parent's brother or sister (aunt or uncle; `side` says which parent). Added only when an heir takes over a
 * family matter with them (family-loan pilot, content/base/family-loan.ts); no random content uses it.
 */
export type RelationKind = 'mother' | 'father' | 'sibling' | 'partner' | 'spouse' | 'ex' | 'child' | 'friend' | 'grandparent' | 'aunt';
export type Education = 'none' | 'primary' | 'highschool' | 'university';
export type Tone = 'good' | 'bad' | 'big' | 'neutral';

/**
 * A person's lasting looks, kept in the save apart from any picture (portrait review, 9 Dec 2026: Football Manager
 * newgen note). The painted pool (engine/portraits.ts) fills it from the identity a person first gets; a later
 * modular or procedural portrait resolver draws from it, so a save keeps its people when the drawing method changes.
 * Skin tone lives in Person.skin. Looks never set or follow the looks stat. Family resemblance is not used yet.
 */
export interface Appearance {
  face: 'round' | 'oval' | 'long' | 'square';
  build: 'slim' | 'average' | 'heavy';
  hairColor: 'black' | 'brown' | 'blond' | 'red';
  hairType: 'straight' | 'wavy' | 'curly' | 'coily';
  eyeColor: 'brown' | 'hazel' | 'blue' | 'grey';
  freckles: boolean;
  mole: boolean;
}

/**
 * The portrait engine's layers over a painted identity (engine/looks.ts, ui/portraits/compose.ts): how a person
 * dresses and wears their face, not who they are. Kept apart from Appearance and never tied to the looks stat.
 */
export interface Presentation {
  /** Index into the outfit palette (ui/portraits/compose.ts OUTFITS); -1 = the clothes as painted. */
  outfit: number;
  /** Glasses from this age on. */
  glasses?: { shape: 'round' | 'rect'; frame: 'black' | 'tortoise' | 'gold' | 'clear'; from: number };
  /** Facial hair from this age on, where the pool has a layer for the stage (men only). */
  beardFrom?: number;
}

export type CareerActionId = 'deliver' | 'mentor' | 'design' | 'leadership';
export type CareerDistinction = 'craft' | 'technical' | 'management';

export interface Person {
  /** An earned title on a player-directed career path, retained when this person enters the family archive. */
  careerDistinction?: CareerDistinction;
  id: string;
  firstName: string;
  lastName: string;
  gender: Gender;
  birthYear: number;
  deathYear?: number;
  stats: Stats;
  jobTitle?: string;
  /** Number of children this (non-player) person has; used for grandchildren counts. */
  kids?: number;
  /** Real records of this person's children (the player's grandchildren), when they exist. Can be shorter than `kids` in old saves. */
  childIds?: string[];
  /** Avatar skin tone index, inherited from the parents (Avatar.tsx). Older saves derive one from the id. */
  skin?: number;
  /** Painted portrait identity (content/portraits/identities.ts), fixed once chosen (engine/portraits.ts). Older saves: unset. */
  portrait?: string;
  /** Lasting looks (Appearance), set together with the first portrait. Older saves: unset until then. */
  look?: Appearance;
  /** How the portrait is dressed (engine/looks.ts): outfit colour, glasses, facial hair. Older saves: derived from the id. */
  presentation?: Presentation;
  /** Money this person leaves to the player when they die (a retired former player keeps part of their savings). */
  estate?: number;
  /**
   * Econ v2 (engine/estate.ts): how many children share the savings a retired former player kept (`estate` is one
   * child's part). At their death the tax is worked out on the whole kept sum, once, not once per child. Older saves:
   * unset, read as 1 (the old per-share tax).
   */
  estateWays?: number;
  /**
   * Econ v2: what this brother or sister of an heir received from the family estate (game dollars, cash and the
   * buy-out of their part of the home). Their household starts with it (engine/households.ts). Older saves: unset.
   */
  inherited?: number;
  /** For a child of the player: the other parent at birth, when known (older saves do not have it). */
  coParentId?: string;
  /** For a possible heir (child, grandchild, niece, nephew): education and job settled when they grow up (game.ts growUpHeirs). null = no job. */
  education?: Education;
  jobId?: string | null;
  /** Field of study (careers.ts MAJOR_IDS) for a graduate or a student who declared one. Older saves: unset. */
  major?: string | null;
  /**
   * For a child of the player: the partner named on screen when they got engaged, married or moved in (kid-milestones.ts),
   * so the same person is their spouse when they carry on the family (playtest round 2, P1). Older saves: unset.
   */
  partnerName?: string;
  /** How they live with that partner: married, or together without the paperwork. */
  partnerKind?: 'spouse' | 'partner';
  /** For a child of the player: what the family put into them (engine/family-invest.ts). Older saves: unset. */
  invest?: ChildInvest;
  /** The vocational course this person took up, retained on the family record. Older saves have none. */
  npcPlan?: NpcPlan;
  /** Personal business and loan from a sibling. A declined request never opens books. */
  siblingBusiness?: SiblingBusiness;
  /** Family-loan pilot (content/base/family-loan.ts): the first generation's answer and the heir's. Older saves: unset. */
  familyLoan?: FamilyLoanStory;
}

export interface FamilyLoanStory {
  /** The first generation's answer to the shop loan. */
  decision: 'lent' | 'refused';
  year: number;
  /** Player id and first name of the relative who decided. */
  byId: string;
  byName: string;
  /** Set when an heir took the matter over (player id, year) and once they decided. */
  heirId?: string;
  heirYear?: number;
  heirChoice?: 'collect' | 'extend' | 'help' | 'distance' | 'thank';
  /** The amount asked for (lent or refused), in base money. */
  amount?: number;
  /** What stood when the heir decided: the claim still owed and the gift given (help). */
  heirStart?: { remaining: number; gift?: number };
  /**
   * The heir's first year after the decision, written once at the next year's turn: what came back, what is still
   * owed, the shop and the closeness with the aunt or uncle. The family story card (share) is built from it.
   */
  heirOutcome?: { year: number; paid: number; remaining: number; closed: boolean; shop?: 'trading' | 'growing' | 'failed'; closeness: number };
  /** The story card was offered to the player once (the Life screen opens it by itself only then). */
  cardSeen?: boolean;
}

export interface SiblingBusiness {
  lenderId: string;
  principal: number;
  remaining: number;
  /** Working cash net of opening costs and all instalments; never player-owned. */
  cash: number;
  state: 'trading' | 'growing' | 'failed';
  disposition: 'steadfast' | 'evasive';
  startedYear: number;
  lastYear: number;
  reviewAfter: number;
  pauseUntil?: number;
  lastPaymentYear?: number;
  lastOutcome?: 'paid' | 'refused' | 'short';
  /** Most the borrower pays in one year; unset = a quarter of the principal. An heir who extends the term halves it. */
  instalment?: number;
  /**
   * Extended terms (family-loan pilot): the borrower pays the smaller instalment every year from wages, whatever the
   * shop's till holds, and never refuses. Unset: payments come from the shop's cash as before.
   */
  fromWages?: boolean;
  /** The year the lender, in debt, sold the claim to the bank (lenderId is BANK_ID from then on). */
  soldY?: number;
  /** When the lender's heir took the claim over at a hand-over or a death: the first lender's id and the year. */
  inheritedFrom?: string;
  inheritedYear?: number;
  /** The last overdue talk this lender had about it (sibling-business.ts siblingRepayment). Older saves lack it. */
  talk?: { by: string; year: number; n: number; how: 'asked' | 'waited' };
}

export interface NpcPlan {
  startedYear: number;
  progress: number;
  required: number;
  helped?: boolean;
  completedYear?: number;
  outcome?: 'qualification' | 'hired' | 'promoted';
  /** The position obtained on completion, independent of later work and display language. */
  jobId?: string;
  level?: number;
}

/** What a parent has put into a child (engine/family-invest.ts): lessons, study abroad, starting capital, a flat. */
export interface ChildInvest {
  /** Years of private lessons paid for. */
  tutor?: number;
  /** University abroad, paid by the family: a degree, the best-paid job it opens and one rung up. */
  abroad?: boolean;
  /** Starting capital given, game dollars. The heir starts with it on top of their own savings. */
  capital?: number;
  /** A flat bought for them: what it cost (game dollars). */
  home?: number;
  /**
   * Econ v2: each gift of money or a flat, with its year (engine/estate.ts claws back gifts of the last few years when
   * the giver dies owing more than the estate can pay). Older saves: unset, so nothing is clawed back.
   */
  gifts?: { y: number; amt: number }[];
}

export interface Relation {
  personId: string;
  kind: RelationKind;
  closeness: number; // 0..100
  sinceYear: number;
  /** A step-parent (kind 'mother' or 'father'): a parent's later spouse, not the biological parent. Content helpers skip them. */
  step?: boolean;
  /** They were married: an ex with this is a former husband or wife. Older saves lack it. */
  married?: boolean;
  /** A grandparent: on the mother's or the father's side (anneanne / babaanne in Turkish). Older saves lack it. */
  side?: 'mother' | 'father';
}

export interface LogEntry {
  age: number;
  year: number;
  text: string;
  tone?: Tone;
  /** The title of the event this line answers (set when a choice is resolved), so the log reads in context. */
  title?: string;
}

export interface Home {
  name: string;
  value: number;
  owned: boolean;
  furniture: string[];
  /**
   * Friend playtest (2026-12-11): pieces the family owns but has not placed (one piece per spot). Buying a new piece
   * for a taken spot stores the old one instead of selling it; a stored piece goes back in for free or is sold.
   * Older saves have none.
   */
  stored?: string[];
  /** A mortgage on the owned home (economy.ts). Older saves carried the loan as negative money instead. */
  loan?: Mortgage;
  // ---- housing economy V2 (engine/housing.ts). All optional: a home without them (older saves, a home just bought)
  // gets them derived the first time they are needed. They travel with the home object to the heir.
  /** The tier the building fields describe: another tier (a downsize in place) means another building. */
  bTier?: string;
  /** Year the building was built (or rebuilt by an urban renewal). */
  builtYear?: number;
  /** Year of the last major (comprehensive) renovation. */
  majorRenoYear?: number;
  /** Year of the last urban renewal (kentsel dönüşüm) of this building. */
  renewedYear?: number;
  /** Physical condition, 0-100. */
  condition?: number;
  /** This home's premium over a typical home of its tier in its city (size, floor, location), around 1. */
  premium?: number;
  /** Maintenance history: running share of the yearly maintenance paid (about the last ten years), 0-1. */
  kept?: number;
  /** Maintenance history: years in a row the maintenance was not paid in full. */
  neglect?: number;
}

/** A home loan: paid in equal yearly instalments, interest included. All amounts in game dollars. */
export interface Mortgage {
  /** What is still owed, interest included. */
  balance: number;
  /** The yearly instalment. */
  payment: number;
  /** Instalments left. */
  yearsLeft: number;
  /** Length of the loan in years. */
  term: number;
  /** The amount borrowed, before interest. */
  principal: number;
  /** Real yearly interest rate (round 7, economy.ts MORTGAGE_RATE). Older loans lack it (flat 1.25% a year). */
  rate?: number;
  /**
   * Household income V2: a payment break agreed with the bank while out of work (debt-cascade.ts base.mortgage_break):
   * years of interest-only instalments left; the loan runs that much longer. breakUsed: the break was offered once.
   */
  breakLeft?: number;
  breakUsed?: boolean;
}

export type TradeJobId = 'mechanic' | 'baker' | 'hairdresser';
/** A relative's invitation to a real position. A missing tradeJobId denotes the original law-office offer. */
export interface FamilyReferral {
  sponsorId: string;
  countryId: string;
  tradeJobId?: TradeJobId;
  stage: 'offered' | 'studying' | 'office' | 'lawyer' | 'apprentice' | 'closed';
  offerSeen?: boolean;
  qualifiedSeen?: boolean;
}

export interface Player extends Person {
  /** Cash statements for the twelve most recent tracked years of this life. */
  cashLedger?: import('./cash-ledger').CashLedger;
  /**
   * Econ v2: the itemised settlement this life started from (engine/estate.ts EstateSettlement; the same object is on
   * the previous life's LifeRecord.settlement). Unset for a founder and in older saves.
   */
  inheritance?: import('./estate').EstateSettlement;
  /** Evidence for the current position only. A new employer or promotion starts a fresh record. */
  careerPractice?: { jobId: string; level: number; evidence: Partial<Record<CareerActionId, number>> };
  familyReferral?: FamilyReferral;
  countryId: string;
  city: string;
  money: number;
  education: Education;
  school: null | 'primary' | 'highschool' | 'university';
  schoolYears: number;
  /**
   * Round 6: years this university place takes, the prep year included (engine/degree.ts): set when the place is
   * taken (the Türkiye tercih, or a base enrolment that has a prep year). Unset: the major decides (medicine 6,
   * dentistry, pharmacy and vet 5, others 4). Older saves: unset.
   */
  degreeYears?: number;
  /** Round 6: the first university year is an English prep year (hazırlık), which does not count as a class year. */
  prepYear?: boolean;
  jobId: string | null;
  jobLevel: number;
  jobYears: number;
  retired: boolean;
  relations: Relation[];
  flags: Record<string, number>; // flag -> year it was set
  eventLastAge: Record<string, number>; // eventId -> age when it last fired
  /** eventId -> times it fired this life (repeat cap, see game.ts eligible). Optional: older saves start empty. */
  eventCount?: Record<string, number>;
  log: LogEntry[];
  home: Home;
  actionsThisYear: Record<string, number>; // activity id or "rel:<personId>" -> uses this year
  bonusActions?: number; // extra activities earned this year (rewarded ad)
  usedRewind: boolean;
  rewinds?: number; // rewinds used this life (Heirloom+ allows two)
  goals?: { id: string; done: boolean; year?: number }[];
  /** Gross salary of the last job held; sets the pension. */
  lastSalary?: number;
  jailYears: number;
  criminalRecord: number;
  achievements: string[];
  /** Set by an event that ends the life; the engine finishes the life after the event resolves. */
  deathCause?: string;
  /** What the last choice changed (money and the four stats, non-zero only); shown as chips until the next age-up. */
  lastChange?: Partial<Record<StatKey | 'money', number>>;
  /** Expansion-specific state, keyed by pack id. Must stay JSON-serializable. */
  ext?: Record<string, unknown>;
}

export interface HeirloomInstance {
  uid: string;
  defId: string;
  name: string;
  sinceYear: number;
  generations: number;
  story: string[];
  /** The name in both languages, when known, so it follows a language change (the founding heirloom). */
  alt?: { en: string; tr: string };
  /** First names of everyone who held it, in order (the founder or finder first). Older saves lack it. */
  holders?: string[];
  /** The generation that last had it restored (content/base/heirloom-finds.ts): it counts for that life's legacy. */
  restoredGen?: number;
}

export interface LifeRecord {
  personId: string;
  name: string;
  gender: Gender;
  birthYear: number;
  deathYear: number;
  age: number;
  city: string;
  career: string;
  cause: string;
  generation: number;
  partnerName?: string;
  partnerYears?: number;
  /** Married or together with someone at some point (an ex counts). */
  hadPartner?: boolean;
  children: number;
  grandchildren: number;
  netWorth: number;
  legacy: number;
  heirloomNote?: string;
  heirloomItem?: string;
  heirName?: string;
  finalWords: string;
  ribbon?: string;
  /** The player passed the torch at `age` instead of dying; they live on as a relative of the heir. */
  handedOver?: boolean;
  /** For a hand-over: the heir who was chosen. */
  heirId?: string;
  /** For a hand-over: the year this person finally died as a relative. */
  diedYear?: number;
  /**
   * Econ v2: how this life's estate was settled for the heir who carried on (engine/estate.ts EstateSettlement), set
   * by continueAsChild. Older saves and lives that ended the family: unset.
   */
  settlement?: import('./estate').EstateSettlement;
}

export interface Dynasty {
  familyName: string;
  generation: number;
  startYear: number;
  lives: LifeRecord[];
  heirlooms: HeirloomInstance[];
  legacyScore: number;
  /** Recently used line indices per text pool, shared by every life of the dynasty (content/base/lines.ts). Older saves start empty. */
  lineMemory?: Record<string, number[]>;
  /** Random event id -> index of the life (dynasty.lives.length at the time) in which it last fired (game.ts). */
  eventMemory?: Record<string, number>;
  /**
   * Event id -> how many lives of the family opened it (engine/event-repeat.ts: the repeat policy weighs it). Older
   * saves start without it; their `eventMemory` counts as one life.
   */
  eventLives?: Record<string, number>;
  /**
   * Where the family came from, set when a life first moves abroad (content/base/abroad.ts): the home country and
   * city, and the generation that left. The children of that life grow up between two countries; the grandchildren
   * are locals. Older saves have none.
   */
  roots?: { countryId: string; city: string; generation: number };
  /** The country the Homestead pack's plot is in (content/shared/homestead-plot.ts). Older saves work it out from the move abroad. */
  plotCountry?: string;
  /**
   * Round 6 (naming): first names of each generation's close family (parents, grandparents, siblings, partners,
   * children, living or dead), by generation, so a new person is never named after a relative from the last two
   * generations who is no longer in the heir's own relations (engine/context.ts freshFirstNames). Older saves have none.
   */
  closeNames?: Record<string, string[]>;
  /**
   * Dynasty echoes: the moral choices (flags `mr_*`) an earlier life made, by flag, with the generation and the name of
   * the person. Written when a life closes (engine/game.ts closeLife), read by the echo events (content/base/events-w-echo.ts).
   */
  echoes?: Record<string, { generation: number; name: string }>;
}

export interface PendingChoice {
  id: string;
  label: string;
  badge?: string;
  disabled?: boolean;
}

export interface PendingEvent {
  eventId: string;
  category: string;
  title: string;
  body: string;
  choices: PendingChoice[];
  vars: Record<string, string | number>;
}

export type Lang = 'en' | 'tr';

export interface Settings {
  themeId: string;
  language?: Lang; // UI and story language (default English)
  adultContent: boolean; // player opted in AND confirmed 18+
  /** Anonymous usage stats and crash reports. undefined = not asked yet (nothing is sent). */
  analytics?: boolean;
  /** Sound effects on (audio/index.ts). The other audio settings below are optional: older profiles keep the defaults. */
  sound: boolean;
  /** Music on. Default on. */
  music?: boolean;
  /** Vibration on phones. Default on. */
  haptics?: boolean;
  /** 0..1; unset = the default level (audio/catalog.ts). */
  sfxVolume?: number;
  musicVolume?: number;
  /** Accessibility (ui/a11y.ts). All optional: older profiles keep the defaults. */
  textSize?: 'normal' | 'large' | 'xlarge';
  easyFont?: boolean; // Lexend instead of the theme fonts
  reduceMotion?: boolean; // true: no animation; undefined follows the device setting
  highContrast?: boolean;
  /** Card layout for moral-dilemma events (ui/EventCards.tsx). Default on. */
  cardEvents?: boolean;
}

/** Things that live outside a single save: purchases and settings. */
export interface Profile {
  entitlements: string[];
  settings: Settings;
  ribbons?: string[]; // collected end-of-life ribbons
  /** Dynasty Challenge: best total and finished runs (engine/challenge.ts). */
  challenge?: { best: number; runs: number };
  introSeen?: boolean; // first-launch "how it works" pages
  /** Friends' test build: the player has seen the "this test version always collects anonymous data" notice. */
  playtestNoticeSeen?: boolean;
  feedback?: FeedbackEntry[]; // what the player asked for in the feedback sheet (kept on the phone, last 20)
  tips?: string[]; // one-time coaching tips already dismissed
  daily?: DailyProfile; // Daily Challenge streak and results (see engine/daily.ts)
  cloud?: CloudProfile; // opt-in cloud save, Daily leaderboard and gift codes (see platform/cloud.ts)
  /** Purchase recovery code (platform/recovery.ts): the store knows this player by it. */
  purchaseCode?: string;
  /** The one-time "keep your code" card after the first purchase was shown. */
  purchaseCodeShown?: boolean;
  /** Playtest mini survey (platform/survey.ts): sent, or how many times the player said "not now". */
  survey?: { sent?: boolean; asks: number; /** answers not delivered yet (offline, blocked): sent again on a later launch */ pending?: Record<string, string | number> };
  /** Web alpha: packs (and 'mobile') the player said they are interested in, so each is counted once. */
  webInterest?: string[];
  /** Web alpha: the last time the family was saved to a file (platform/web-alpha.ts reminds from it). */
  familyExport?: { at: string; gen: number; year: number };
  /** Web alpha: when "Later" was tapped on the family-file reminder. */
  familyNudgeSnoozed?: string;
  /** Web alpha: the one-time welcome card (what an alpha is, where saves live, feedback) was closed. */
  alphaNoticeSeen?: boolean;
}

/** One piece of feedback from the "What should we add?" sheet. */
export interface FeedbackEntry {
  at: string; // ISO time
  cats: string[]; // ids from platform/feedback.ts
  text: string;
  sent: boolean; // false when it could not be delivered (offline, no key): it stays here
}

/** The cloud side of the profile. Never uploaded itself; nothing here is personal. */
export interface CloudProfile {
  /** Cloud save consent ("Bulut kaydı"). */
  on?: boolean;
  /** Daily leaderboard consent. */
  board?: boolean;
  /** Random install id and secret made on this phone (the server keeps only the secret's hash). */
  id?: string;
  secret?: string;
  /** Family code (HLM-XXXX-XXXX) and PIN, shown so the player can move the family to a new phone. */
  code?: string;
  pin?: string;
  /** Optional name on the leaderboard. */
  nickname?: string;
  /** Entitlements the server grants (admin or gift codes), and which of them the cloud itself added to the profile. */
  grants?: string[];
  added?: string[];
  /** Last successful upload (ms). */
  syncedAt?: number;
  /** The server no longer accepts this phone's secret: the family was restored on another phone. */
  moved?: boolean;
  /** "You beat X% of players" per Daily date: category id -> percent, plus the player count. */
  ranks?: Record<string, { pct: Record<string, number>; n: number }>;
}

/** A finished Daily Challenge, kept on the profile. */
export interface DailyResult {
  date: string; // YYYY-MM-DD (UTC day the challenge belongs to)
  scores: Record<string, number>; // category id -> raw value
  medals: Record<string, 0 | 1 | 2 | 3>; // category id -> none/bronze/silver/gold
}

export interface DailyProfile {
  streak: number;
  bestStreak: number;
  lastDate?: string;
  results: DailyResult[]; // newest last, trimmed to the last 30
}

/** Marks a save as today's Daily Challenge life rather than a family saga. */
export interface DailyMeta {
  date: string;
  categories: string[];
  featuredPack?: string;
  /** Highest values reached during the life, for categories measured at their peak. */
  peak: Record<string, number>;
}

export interface GameState {
  version: 1;
  rng: number;
  year: number;
  nextId: number;
  player: Player;
  people: Record<string, Person>;
  dynasty: Dynasty;
  pending: PendingEvent | null;
  dead: LifeRecord | null;
  enabledPacks: string[]; // content packs active in this save (resolved from entitlements + settings)
  perks?: string[]; // premium perks from the profile, e.g. 'plus'
  lang?: Lang; // language new story text is written in (copied from settings)
  daily?: DailyMeta; // set only for a Daily Challenge life
  /** Dynasty Challenge run (engine/challenge.ts): ten scored generations from nothing. */
  challenge?: import('./challenge').ChallengeMeta;
  /** The last portrait identities handed out, oldest first (engine/portraits.ts), so a new face favours others. Older saves: unset. */
  portraitRecent?: string[];
  /** Per-save salt for the portrait face order (engine/portraits.ts portraitSalt). Older saves: set on first use. */
  portraitSalt?: string;
  /**
   * Living NPC households (engine/households.ts): the families around the player and their own people. Older saves:
   * unset; the circle is built at the next year's turn from the relations.
   */
  households?: import('./households').HouseholdBook;
  /**
   * Shops the family owns with another family (engine/partnership.ts): each side's capital, share, payouts and debts,
   * kept apart from both families' money. Older saves: unset, read as none.
   */
  partnerships?: import('./partnership').Partnership[];
  /** Economy V2 shopkeeping round 2: what happened to the family's businesses (engine/business.ts). Optional. */
  bizHistory?: import('./business').BizHistoryEntry[];
}
