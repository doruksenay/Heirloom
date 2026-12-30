import { RESTORE_LEGACY, bestJob } from './family-invest';
import type { Ctx, EventDef, ChoiceDef, ActivityDef } from '../content/types';
import type { GameState, LifeRecord, Person, Player, Profile, Gender, Education } from './types';
import { makeCtx, ageOf, clamp, freshFirstNames, driftPerformance, jobBehindTitle, lastJobOf, leftWorkAge, localTitle, minYearsAtLevel, relocaliseJobs, yearsAtLevel } from './context';
import { createRng, randomSeed, stableSeed, type Rng } from './rng';
import { getCountry } from './world';
import { ownsJobBusiness } from './income-groups';
import { BASE_JOBS, EDUCATION_RANK, hireableIn, majorForJob, promotionOdds, salaryFor, stepRaisePct, titleFor } from './careers';
import { abl, acc, dat, gen, gen as gen_, loc } from '../i18n/tr-grammar';
import { playerHousingYear } from './housing';
import { COMFORT_COSY, comfortOf, currentTier, furniture, hasGarden, homeTier, houseState, type FurnitureDef } from './home';
import { keepSkin, skinTone } from './skin';
import { keepPortrait, keepPortraits } from './portraits';
import { ribbonFor } from './ribbons';
import { assignGoals, checkGoals, goalChapter } from './goals';
import { highSchoolGradLine, highSchoolStartLine, primaryStartLine } from './common-lines';
import { degreeYears } from './degree';
import { activityCashCategory, budgetCashParts, changeCash, closeCashYear, eventCashCategory, startCashYear, startHeirCashYear } from './cash-ledger';
import { careerTitle } from './career-paths';
import { heirLevel, heirRung, tickNpcPlans } from './npc-plans';
import { tickFamilyReferral } from './family-referral';
import { yearlyStatDrift } from './stats';
import { instalmentSplit, loanAmounts } from './money-story';
import { ESTATE_DRAWDOWN, ESTATE_FLOOR, PARENTS_HOME_AGE, PENSION_AGE, BENEFIT, DEFAULT_BENEFIT, addServiceYear, homeEquity, inheritanceTax, selfEmployed, payMortgage, safetyNet, pendingTrueUp, trueUpSupport, tuitionFor, usableOutside, yearBudget, lifestyleOf, type BudgetLines, type Lifestyle, type YearLineKey } from './economy';
import { peakFameTitle, peekFame } from '../content/base/fame-state';
import { babyOdds, bailoutHelpers, canHaveBaby } from '../content/base/events-scheduled';
import { debtNudge, debtOf, debtTerms, insolventNow, lavishCutDue, repayFamily } from '../content/base/debt-cascade';
import { econOf, payScar, trackEconYear } from './econ-status';
import { canAdopt } from '../content/base/adoption';
import { cityName } from './places';
import { carryFamilyStory } from './dynasty';
import { CLAWBACK_YEARS, settleEstate, type EstateMode, type EstateSettlement, type HomeChoice } from './estate';
import { newMortgage, mortgagePayment, mortgagePayoff } from './economy';
import { ensureGrandkids, type Grandkid } from '../content/base/events-elder';
import { say, sayWith, type Pair } from '../content/base/lines';
import { goalsReached, lifeStartWorth, noteChallengeLife, ragsFounder, scoreLife } from './challenge';
import { courtPending, isPetty, peekCrime } from '../content/base/street-law';
import { MORE_LAST_WORDS } from '../content/base/heirloom-more';
import { KID_WED_FLAG, kidReadyForBaby } from '../content/base/kid-milestones';
import { fullTimeFounder } from '../content/base/software-state';
import { familyLoanAsk, setupFamilyLoan } from '../content/base/family-loan';
import { claimClosedByDeath } from '../content/base/sibling-business';
import { householdsYear } from '../content/base/households';
import { capThings } from '../content/base/leisure';
import { partnershipsYear } from '../content/base/partnership';
import { homeTitle } from '../content/base/activities-home';
import { allJobs, enabledPacks, findActivity, findEvent, eventsFor, packNetWorth, resolveEnabledPacks } from '../content/registry';
import { localizeEn } from '../i18n/dialect';
import { logTap } from './context'; // round 7 continuity: event ids for the log tap (scripts/continuity-scan.ts)
import { RECURRING_EVENTS, rememberEvent, repeatBlocked, repeatFactor } from './event-repeat';
import { rotateWith } from '../content/base/lines';
import { PARENTS_COVER, PROMOTED, RELATIVE_DIED } from '../content/base/repeat-lines';
import { ANNIVERSARY_EVENTS, anniversaryDue, markAnniversary, markTravelled, stateAllows } from './continuity';

export const START_YEAR = 2026;
/** Free activities per year (review 5 §3.11: 4 felt stingy next to the ad card); Heirloom+ adds PLUS_EXTRA_ACTIVITIES. */
export const ACTIVITY_LIMIT_PER_YEAR = 5;

export interface NewLifeOptions {
  firstName: string;
  lastName: string;
  gender: Gender;
  countryId: string;
  city: string;
  seed?: number;
  /** Built-in test scenario with a preset family history. */
  scenario?: 'sano' | 'family_loan';
  /** Dynasty Challenge (engine/challenge.ts): a family that starts with nothing, scored over ten lives. */
  challenge?: boolean;
}

/** What a founding heirloom story needs to know about the great-grandparent who started it. */
interface FounderInfo {
  name: string;
  year: number;
  /** "Your great-grandfather" / "Büyük deden". */
  who: string;
  whoTr: string;
  she: string;
  her: string;
  city: string;
  cityTr: string;
}

interface FounderStory {
  /** Range of years the story can be set in. */
  years: [number, number];
  en: (f: FounderInfo) => string;
  tr: (f: FounderInfo) => string;
}

/**
 * How the first heirloom came into the family, per type (playtest 2: "an unexplained name with a one-size story").
 * Years are written as "1958 yılında", never with a suffix after the digits.
 */
const FOUNDER_STORIES: Record<'clock' | 'ring' | 'quilt' | 'recipes', FounderStory[]> = {
  clock: [
    {
      years: [1958, 1976],
      en: (f) => `${f.who} ${f.name} bought it in ${f.year} with ${f.her} first wage and wound it every morning for fifty years.`,
      tr: (f) => `${f.whoTr} ${f.name} onu ${f.year} yılında ilk maaşıyla almış ve elli yıl boyunca her sabah kurmuş.`,
    },
    {
      years: [1955, 1972],
      en: (f) => `${f.who} ${f.name} won it at a card table in ${f.city} in ${f.year}, and never played cards again.`,
      tr: (f) => `${f.whoTr} ${f.name} onu ${f.year} yılında ${loc(f.cityTr)} bir iskambil masasında kazanmış ve bir daha eline kâğıt almamış.`,
    },
    {
      years: [1960, 1978],
      en: (f) => `${f.who} ${f.name} got it as a wedding present in ${f.year}. It has run five minutes fast ever since, and nobody dares to fix it.`,
      tr: (f) => `${f.whoTr} ${f.name} onu ${f.year} yılında düğün hediyesi olarak almış. O günden beri beş dakika ileri gidiyor; ayarlamaya kimse cesaret edemiyor.`,
    },
    {
      years: [1956, 1975],
      en: (f) => `In the hard winter of ${f.year}, when there was nothing left to sell, ${f.who.toLowerCase()} ${f.name} still refused to sell it.`,
      tr: (f) => `${f.year} yılının o zor kışında, satacak başka hiçbir şey kalmadığında bile ${f.whoTr.toLocaleLowerCase('tr')} ${f.name} onu satmamış.`,
    },
  ],
  ring: [
    {
      years: [1960, 1978],
      en: (f) => `${f.who} ${f.name} wore it at the wedding in ${f.year}. The stone is small; the story is not.`,
      tr: (f) => `${f.whoTr} ${f.name} onu ${f.year} yılındaki düğününde takmış. Taşı küçük ama hikâyesi büyük.`,
    },
    {
      years: [1958, 1976],
      en: (f) => `${f.who} ${f.name} saved for a whole year to buy it, coin by coin, and finally did in ${f.year}.`,
      tr: (f) => `${f.whoTr} ${f.name} onu almak için koca bir yıl kuruş kuruş biriktirmiş ve sonunda ${f.year} yılında almış.`,
    },
    {
      years: [1960, 1978],
      en: (f) => `${f.who} ${f.name} found it at a market stall in ${f.city} in ${f.year} and swore it had chosen ${f.her === 'her' ? 'her' : 'him'}.`,
      tr: (f) => `${f.whoTr} ${f.name} onu ${f.year} yılında ${loc(f.cityTr)} bir pazar tezgâhında bulmuş ve yüzüğün kendisini seçtiğine yemin edermiş.`,
    },
  ],
  quilt: [
    {
      years: [1956, 1975],
      en: (f) => `${f.who} ${f.name} stitched it by lamplight in the winter of ${f.year}, one square for every member of the family.`,
      tr: (f) => `${f.whoTr} ${f.name} onu ${f.year} kışında lamba ışığında dikmiş; ailedeki herkes için bir parça.`,
    },
    {
      years: [1958, 1978],
      en: (f) => `${f.who} ${f.name} sewed it in ${f.year} from old dresses and a wedding shirt. Every patch has a name.`,
      tr: (f) => `${f.whoTr} ${f.name} onu ${f.year} yılında eski elbiselerden ve bir düğün gömleğinden dikmiş. Her yamanın bir adı var.`,
    },
    {
      years: [1960, 1978],
      en: (f) => `In ${f.year}, ${f.who.toLowerCase()} ${f.name} carried it all the way to ${f.city} on moving day. It was the first thing unpacked.`,
      tr: (f) => `${f.whoTr} ${f.name} ${f.year} yılında ${dat(f.cityTr)} taşınırken onu kucağında getirmiş. Yeni evde ilk açılan bohça o olmuş.`,
    },
  ],
  recipes: [
    {
      years: [1956, 1975],
      en: (f) => `${f.who} ${f.name} started it in ${f.year} with a soup recipe and one warning in the margin: "Salt by eye, but have a good eye."`,
      tr: (f) => `${f.whoTr} ${f.name} deftere ${f.year} yılında bir çorba tarifiyle başlamış. Kenarda hâlâ o not duruyor: "Tuzu göz kararı koy, ama gözün iyi olsun."`,
    },
    {
      years: [1960, 1978],
      en: (f) => `${f.who} ${f.name} began writing down every dish cooked in ${f.city} in ${f.year}, plus a few that were only rumours.`,
      tr: (f) => `${f.whoTr} ${f.name}, ${f.year} yılında ${loc(f.cityTr)} ne pişiyorsa bu deftere yazmaya başlamış; birkaç da kulaktan dolma efsaneyi.`,
    },
    {
      years: [1955, 1972],
      en: (f) => `${f.who} ${f.name} wrote the first page in ${f.year}. Every kitchen since has left a stain on it.`,
      tr: (f) => `${f.whoTr} ${f.name} ilk sayfayı ${f.year} yılında yazmış. O günden beri her mutfak deftere bir leke bırakmış.`,
    },
  ],
};

/** "İspanya'nın", "Birleşik Krallık'ın", "Amerika Birleşik Devletleri'nin" (round 7: "İspanya'nın Barselona şehrinde", review 6 §4.18). */
const countryGenTr = (name: string) => gen(name);

// event titles, texts and choice labels: plain strings do not pass through Ctx.t, so English is localized here too
// (i18n/dialect.ts; running it twice changes nothing)
const txt = (t: string | ((c: Ctx) => string) | undefined, c: Ctx) => {
  const r = typeof t === 'function' ? t(c) : t;
  return r === undefined || c.lang === 'tr' ? r : localizeEn(r, c.p.countryId);
};

// ---------------------------------------------------------------- creation

function makePlayer(base: Person, countryId: string, city: string): Player {
  return {
    ...base,
    countryId,
    city,
    money: 0,
    education: 'none',
    school: null,
    schoolYears: 0,
    jobId: null,
    jobLevel: 0,
    jobYears: 0,
    retired: false,
    relations: [],
    flags: {},
    eventLastAge: {},
    log: [],
    home: { name: "Your parents' home", value: 0, owned: false, furniture: [] },
    actionsThisYear: {},
    usedRewind: false,
    jailYears: 0,
    criminalRecord: 0,
    achievements: [],
  };
}

export function newGame(opts: NewLifeOptions, profile: Profile): GameState {
  const seed = opts.seed ?? randomSeed();
  const pre = createRng(seed);
  const person: Person = {
    id: 'p0',
    firstName: opts.firstName,
    lastName: opts.lastName,
    gender: opts.gender,
    birthYear: START_YEAR,
    stats: {
      happiness: pre.int(60, 90),
      health: pre.int(65, 100),
      smarts: pre.int(15, 95),
      looks: pre.int(15, 95),
    },
  };
  const s: GameState = {
    version: 1,
    rng: pre.state(),
    year: START_YEAR,
    nextId: 1,
    player: makePlayer(person, opts.countryId, opts.city),
    people: {},
    dynasty: {
      familyName: opts.lastName,
      generation: 1,
      startYear: START_YEAR,
      lives: [],
      heirlooms: [],
      legacyScore: 0,
    },
    pending: null,
    dead: null,
    enabledPacks: resolveEnabledPacks(profile),
    perks: perksFor(profile),
    lang: profile.settings.language ?? 'en',
  };

  const c = makeCtx(s);
  const { h, rng } = c;
  const country = getCountry(opts.countryId);

  const mother = h.newPerson({ gender: 'female', age: rng.int(22, 38) });
  const father = h.newPerson({ gender: 'male', age: rng.int(24, 42), lastName: opts.lastName });
  // one pick per parent from the jobs that exist in this country for them (no çaycı in Boston, no part-time parents);
  // a Dynasty Challenge family picks from the five lowest-paid (the same rng calls)
  const parentJobs = (g: Gender) => {
    const all = BASE_JOBS.filter((j) => hireableIn(j, opts.countryId, g));
    return opts.challenge ? [...all].sort((a, b) => a.baseSalary - b.baseSalary).slice(0, 5) : all;
  };
  mother.jobTitle = titleFor(rng.pick(parentJobs('female')), 0, s.lang);
  father.jobTitle = titleFor(rng.pick(parentJobs('male')), 0, s.lang);
  h.addRelation(mother, 'mother', rng.int(60, 95));
  h.addRelation(father, 'father', rng.int(55, 95));
  const siblings = rng.weighted([0, 1, 2], (n) => [5, 4, 2][n]) ?? 0;
  const sibs: Person[] = [];
  for (let i = 0; i < siblings; i++) {
    const sib = h.newPerson({ age: rng.int(2, 10), lastName: opts.lastName });
    h.addRelation(sib, 'sibling', rng.int(40, 85));
    sibs.push(sib);
  }

  const girlOrBoy = opts.gender === 'female' ? 'a girl' : 'a boy';
  h.log(
    c.t(
      `You were born ${girlOrBoy} in ${opts.city}, ${country.name}.`,
      // a life in Türkiye does not name the country (review 5 §4.23: "İstanbul'da, Türkiye'de")
      opts.countryId === 'tr'
        ? `${loc(cityName(opts.city, 'tr'))} ${opts.gender === 'female' ? 'bir kız' : 'bir erkek'} bebek olarak dünyaya geldin.`
        : `${countryGenTr(country.nameTr)} ${cityName(opts.city, 'tr')} şehrinde ${opts.gender === 'female' ? 'bir kız' : 'bir erkek'} bebek olarak dünyaya geldin.`,
    ),
    'big',
  );
  h.log(
    c.t(
      `Your mother ${mother.firstName} (${h.ageOf(mother)}) and father ${father.firstName} (${h.ageOf(father)}) brought you home.`,
      `Annen ${mother.firstName} (${h.ageOf(mother)}) ve baban ${father.firstName} (${h.ageOf(father)}) seni kucaklarında eve getirdi.`,
    ),
  );
  // the brothers and sisters, eldest first, so they do not first appear years later (playtest 3); no rng
  if (sibs.length) {
    sibs.sort((a, b) => a.birthYear - b.birthYear);
    const en = sibs.map((q) => `big ${q.gender === 'female' ? 'sister' : 'brother'} ${q.firstName} (${h.ageOf(q)})`);
    // round 7 (review 6 §4.21): "Ablaların Derya (7) ve Elif (6)", not "Ablan Derya (7) ve ablan Elif (6)"
    const sameKind = sibs.length > 1 && sibs.every((q) => q.gender === sibs[0].gender);
    const names = sibs.map((q) => `${q.firstName} (${h.ageOf(q)})`);
    const trList = sameKind
      ? `${sibs[0].gender === 'female' ? 'ablaların' : 'ağabeylerin'} ${names.slice(0, -1).join(', ')} ve ${names[names.length - 1]}`
      : sibs.map((q, i) => `${q.gender === 'female' ? 'ablan' : 'ağabeyin'} ${names[i]}`).join(' ve ');
    h.log(
      c.t(
        `Your ${en.join(' and your ')} ${sibs.length > 1 ? 'were' : 'was'} waiting at the door to meet you.`,
        `${trList[0].toLocaleUpperCase('tr')}${trList.slice(1)} seni kapıda bekliyordu.`,
      ),
    );
  }

  if (opts.scenario === 'sano') {
    h.addHeirloom('clock', c.t("Grandpa Mehmet's mantel clock", "Mehmet Dede'nin masa saati"), c.t('Mehmet Baba bought it with his first wage from the Zonguldak mines in 1961.', 'Mehmet Baba onu 1961 yılında Zonguldak madenlerindeki ilk maaşıyla almıştı.'));
    h.addHeirloom('ring', c.t("Grandma Ayşe's ring", "Ayşe Nine'nin yüzüğü"), c.t('Ayşe wore it at her wedding in 1964.', 'Ayşe onu 1964 yılındaki düğününde takmıştı.'));
    s.dynasty.heirlooms.forEach((x) => (x.sinceYear = x.defId === 'ring' ? 1964 : 1961));
    h.log(c.t("The family's treasures, Grandpa Mehmet's mantel clock and Grandma Ayşe's ring, are waiting for you.", "Ailenin hazineleri, Mehmet Dede'nin masa saati ve Ayşe Nine'nin yüzüğü, seni bekliyor."));
  } else if (opts.challenge) {
    // Dynasty Challenge: nothing to inherit but the name
    s.challenge = { kind: 'rags', from: 0, lives: [] };
    h.log(c.t('Your family has no savings, no treasures and no connections. Only a name, and ten generations to make something of it.', 'Ailenin ne birikimi var, ne hazinesi, ne de tanıdığı. Sadece bir soyadı ve ondan bir şey çıkarmak için on kuşak.'), 'big');
  } else {
    // the founder: a great-grandparent with a name nobody in the family has yet (same rng calls as a plain pick)
    const female = rng.chance(0.5);
    const names = freshFirstNames(s, female ? 'female' : 'male');
    const grand = rng.pick(names);
    // playtest round 2 (#13): the intro promises the mantel clock's rewind, so half of all families start with it
    // (one in four before: a tester never saw it in seven lives). Still one rng call.
    const defId = rng.pick(['clock', 'clock', 'clock', 'ring', 'quilt', 'recipes'] as const);
    const label = { clock: 'mantel clock', ring: 'ring', quilt: 'quilt', recipes: 'recipe book' }[defId];
    const labelTr = { clock: 'masa saati', ring: 'yüzüğü', quilt: 'yorganı', recipes: 'tarif defteri' }[defId];
    const title = female ? { en: 'Great-grandma', tr: 'Nine' } : { en: 'Great-grandpa', tr: 'Dede' };
    // "Ayşe Nine" is a Turkish title; a Sophie or a Leo is "Büyük ninen Sophie" (review 5 §4.25)
    const itemTr = opts.countryId === 'tr' ? `${gen(`${grand} ${title.tr}`)} ${labelTr}` : `${female ? 'Büyük ninen' : 'Büyük deden'} ${gen(grand)} ${labelTr}`;
    const itemEn = `${title.en} ${grand}'s ${label}`;
    const item = c.t(itemEn, itemTr);
    const stories = FOUNDER_STORIES[defId];
    const story = stories[rng.int(0, stories.length - 1)];
    const year = rng.int(story.years[0], story.years[1]);
    const city = rng.pick(country.cities);
    const f: FounderInfo = {
      name: grand,
      year,
      who: female ? 'Your great-grandmother' : 'Your great-grandfather',
      whoTr: female ? 'Büyük ninen' : 'Büyük deden',
      she: female ? 'she' : 'he',
      her: female ? 'her' : 'his',
      city,
      cityTr: cityName(city, 'tr'),
    };
    const line = c.t(story.en(f), story.tr(f));
    h.addHeirloom(defId, item, line);
    const founding = s.dynasty.heirlooms[s.dynasty.heirlooms.length - 1];
    founding.sinceYear = year;
    founding.alt = { en: itemEn, tr: itemTr };
    // it came down through the family to the player's father, who keeps it until the player is grown
    founding.holders = [grand, father.firstName];
    // friend playtest (2026-12-10): "seni bekliyor" read as a prize still to win. It is already the family's (Home ›
    // Heirlooms); the parent keeps it until the player turns 18 (handover line in ageUp)
    h.log(
      c.t(
        `The family's oldest treasure: ${item}. ${line} Your father keeps it for now; it will be yours when you grow up (Home › Heirlooms).`,
        `Ailenin en eski hazinesi: ${item}. ${line} Şimdilik baban saklıyor; büyüyünce senin olacak (Ev › Yadigârlar).`,
      ),
    );
  }
  // family-loan pilot: the same family, sixty-three years on, with a sibling about to ask for a loan
  if (opts.scenario === 'family_loan') setupFamilyLoan(s);
  assignGoals(s, rng);
  startCashYear(s);
  if (opts.scenario === 'family_loan') openEvent(s, familyLoanAsk);
  return s;
}

export const PLUS_ENTITLEMENT = 'premium.no_ads';
export const PLUS_EXTRA_ACTIVITIES = 3;

function perksFor(profile: Profile): string[] {
  return profile.entitlements.includes(PLUS_ENTITLEMENT) ? ['plus'] : [];
}

export const hasPlus = (s: GameState) => !!s.perks?.includes('plus');

export function refreshPacks(s: GameState, profile: Profile) {
  healPending(s);
  if (s.daily) {
    // a Daily Challenge plays with the same packs and no perks for everyone; only the language follows settings
    s.lang = profile.settings.language ?? 'en';
    relocaliseJobs(s); // job titles follow the story language (careers, round 5)
    relocalizeHeirlooms(s);
    return;
  }
  s.enabledPacks = resolveEnabledPacks(profile);
  s.perks = perksFor(profile);
  s.lang = profile.settings.language ?? 'en';
  relocaliseJobs(s); // job titles follow the story language (careers, round 5)
  relocalizeHeirlooms(s);
}

/**
 * Heirloom names known in both languages follow the story language (review 5 §3.12: "Leo Dede'nin yüzüğü to
 * Freya" in an English life). The life records keep the item name too, so they are renamed with it. No RNG.
 */
export function relocalizeHeirlooms(s: GameState): void {
  const lang = s.lang ?? 'en';
  for (const item of s.dynasty.heirlooms) {
    if (!item.alt) continue;
    const next = item.alt[lang];
    const prev = item.name;
    if (next === prev) continue;
    item.name = next;
    for (const life of s.dynasty.lives) {
      if (life.heirloomItem !== prev) continue;
      life.heirloomItem = next;
      if (life.heirName) life.heirloomNote = lang === 'tr' ? `${next}, ${dat(life.heirName)}` : `${next} to ${life.heirName}`;
    }
  }
}

// ---------------------------------------------------------------- yearly simulation

/**
 * Yearly chance of dying of natural causes. A Gompertz curve
 * (risk doubles about every 6 years) tuned so a healthy player dies at a median of about 80
 * and about one in twenty reaches 95.
 * Health moves the curve, but even perfect health only buys a few years: it can no longer push
 * the median toward 90 as it did before v0.8.
 */
export function annualMortality(age: number, health: number, shift = 0, pivot = 80): number {
  const base = age < 1 ? 0.002 : 0.000012 * Math.exp(0.11 * age);
  const healthFactor = Math.max(0.8, Math.min(2.5, 1 + (pivot - health) / 50));
  return Math.min(0.95, base * healthFactor * (1 + shift * 5) + 0.0002);
}

/**
 * The player's health pivot (round 7): health now fades with age and neglect (stats.ts), so a well-kept 80-year-old
 * has health near 60, not 100. Relatives keep their fixed health and the old pivot of 80.
 */
export const PLAYER_HEALTH_PIVOT = 50;

/**
 * Playtest round 2 (P1): health 0 barely mattered (one player lived 43 years at 0 and was promoted at 85). Under
 * FRAIL_HEALTH a worn-down body adds its own yearly risk on top of the age curve: about 4% a year at 0 health in the
 * forties and about 5.5% at seventy, so health 0 is serious but not a death sentence, and the warnings come first
 * (bodyAndMind). Children are spared: their care is the parents' to pay. No RNG.
 */
export const FRAIL_HEALTH = 25;
export function frailtyRisk(age: number, health: number, frailYears = 0): number {
  if (age < 16 || health >= FRAIL_HEALTH) return 0;
  const k = (FRAIL_HEALTH - health) / FRAIL_HEALTH;
  // a body left worn down for years wears out faster: up to 2x after ten years in a row under FRAIL_HEALTH
  return Math.pow(k, 2) * (0.005 + 0.0006 * age) * (1 + 0.1 * Math.min(10, frailYears));
}
/** The player's yearly chance of dying: the age curve moved by health, plus the frailty risk. */
export function playerMortality(age: number, health: number, shift = 0, frailYears = 0): number {
  return Math.min(0.95, annualMortality(age, health, shift, PLAYER_HEALTH_PIVOT) + frailtyRisk(age, health, frailYears));
}

/**
 * Causes of a natural death by age band, with weights (playtest 3: a car accident killed 15% of
 * Turkish lives, at 53, 65 and 68, because every cause had the same chance at any age).
 * Accidents and rare causes belong to the young; cancer and heart attacks to midlife; heart failure,
 * pneumonia, falls and old age to the very old. Every cause here has a sentence in DEATH_LINES.
 */
const CAUSES_BY_AGE: { max: number; causes: [string, number][] }[] = [
  { max: 39, causes: [['a car accident', 30], ['a sudden aneurysm', 20], ['a rare infection', 20], ['cancer', 18], ['a heart attack', 6]] },
  { max: 59, causes: [['cancer', 38], ['a heart attack', 30], ['a stroke', 12], ['a long illness', 8], ['a car accident', 4], ['a sudden aneurysm', 4]] },
  { max: 77, causes: [['cancer', 32], ['a heart attack', 22], ['a stroke', 15], ['heart failure', 12], ['a long illness', 9], ['pneumonia', 6], ['a car accident', 1]] },
  { max: 89, causes: [['heart failure', 22], ['peacefully in sleep', 16], ['old age', 14], ['a stroke', 14], ['cancer', 12], ['pneumonia', 10], ['a heart attack', 6], ['a fall', 6]] },
  { max: Infinity, causes: [['old age', 30], ['peacefully in sleep', 26], ['heart failure', 20], ['pneumonia', 12], ['a stroke', 6], ['a fall', 6]] },
];
/** A body worn down by poor health (health under 20) usually goes slowly. */
const FRAIL_CAUSES: [string, number][] = [['a long illness', 40], ['heart failure', 25], ['pneumonia', 20], ['cancer', 15]];

/** One weighted pick (one rng call whatever the age or language). Stored in English; see CAUSE_TR and deathLine. */
export function deathCauseFor(age: number, health: number, rng: Rng, jailed = false): string {
  const all = health < 20 && age >= 40 ? FRAIL_CAUSES : CAUSES_BY_AGE.find((b) => age <= b.max)!.causes;
  const list = jailed ? all.filter(([cause]) => cause !== 'a car accident') : all; // nobody drives in prison (S4-16)
  return rng.weighted(list, (x) => x[1])?.[0] ?? 'old age';
}
const deathCause = (c: Ctx) => deathCauseFor(c.age, c.p.stats.health, c.rng, c.p.jailYears > 0);

/** The last mortgage payment (round 6: one line in a quarter of all lives). */
const MORTGAGE_DONE: Pair[] = [
  ['You made the last mortgage payment. The home is all yours now, every brick.', 'Konut kredisinin son taksitini ödedin. Ev artık tuğlasına kadar senin.'],
  ['The bank sent a letter: the mortgage is paid off. You read it four times and put it in a frame.', 'Bankadan mektup geldi: kredi bitti. Dört kez okudun, sonra çerçeveletip duvara astın.'],
  ['Last mortgage payment made. You walked round the home touching the walls like a new owner.', 'Kredinin son taksiti de ödendi. Evi yeni sahibiymiş gibi duvarlara dokunarak dolaştın.'],
  ['The mortgage is paid off. That night you slept like someone who owns their own ceiling.', 'Konut kredisi bitti. O gece, başının üstündeki tavan artık senin olduğu için mışıl mışıl uyudun.'],
  ['You paid the last instalment and opened something fizzy. The home is yours, every creaky step of it.', 'Son taksiti ödeyip bir gazoz açtın. Ev artık gıcırdayan her basamağıyla senin.'],
  ['No more mortgage. The first month without the payment felt like a pay rise nobody gave you.', 'Kredi bitti. Taksitsiz geçen ilk ay, kimsenin vermediği bir zam gibi geldi.'],
];

/** Only for someone with no family left (playtest round 7, S4-10). */
const RELEASE_ALONE: Pair = ['Release day. Nobody was waiting outside, so you took the bus and watched every stop.', 'Tahliye günü. Kapıda bekleyen yoktu; otobüse binip her durağı tek tek izledin.'];
/** Leaving prison (playtest 2: one line, 106 times in 202 lives). */
const RELEASE_LINES: Pair[] = [
  ['You were released from prison. The air outside smells different.', 'Cezaevinden çıktın. Dışarının havası bambaşka kokuyor.'],
  ['The gate closed behind you. For once, you were on the right side of it.', 'Kapı arkandan kapandı. Bu sefer doğru taraftaydın.'],
  ['You walked out with a plastic bag of belongings and a phone that no longer turns on.', 'Elinde bir naylon poşet eşya ve artık açılmayan bir telefonla dışarı çıktın.'],
  ['Free at last. The first thing you did was order something you could choose yourself.', 'Sonunda özgürsün. İlk iş, kendi seçtiğin bir yemeği sipariş ettin.'],
  ['You walked out on the last day of your sentence. The guards seemed almost sorry to see you go.', 'Cezanın son günü kapıdan çıktın. Gardiyanlar gidişine neredeyse üzüldü.'],
  ['You stepped outside and squinted. The sky is much bigger than the yard.', 'Dışarı adım atıp gözlerini kıstın. Gökyüzü havalandırmadan çok daha büyükmüş.'],
  ['Your sentence is over. Prices have gone up and your shoes are out of fashion.', 'Cezan bitti. Fiyatlar artmış, ayakkabıların da modası geçmiş.'],
];

/**
 * University graduation (review 5 §3.6/§4.30: "…teyzen bile" in 413 of 728 lives, with no aunt in the family).
 * The line names only family who are alive; one rng call whichever pool applies.
 */
const GRAD_PARENTS: Pair[] = [
  ['You graduated from university! Your parents sat in the front row and filmed the whole ceremony, sideways.', 'Üniversiteden mezun oldun! Annenle baban en ön sırada oturup bütün töreni yan tutulmuş telefonla çekti.'],
  ['You graduated from university! Your mom cried at the first speech, your dad at the last one.', 'Üniversiteden mezun oldun! Annen ilk konuşmada ağladı, baban son konuşmada.'],
  ['You graduated from university! Your parents brought flowers, home-made biscuits and their best clothes.', 'Üniversiteden mezun oldun! Annenle baban çiçekleri, ev yapımı kurabiyeleri ve en güzel kıyafetlerini getirdi.'],
  ['You graduated from university! Your dad shook hands with three professors as if he had taught them himself.', 'Üniversiteden mezun oldun! Baban üç hocanın elini, onları kendisi yetiştirmiş gibi sıktı.'],
  ['You graduated from university! Your parents framed the diploma before you had even seen it properly.', 'Üniversiteden mezun oldun! Annenle baban diplomayı sen daha doğru dürüst görmeden çerçeveletti.'],
  ['You graduated from university! Your mom told the photographer where to stand; your dad told him again.', 'Üniversiteden mezun oldun! Annen fotoğrafçıya nerede durması gerektiğini söyledi, baban bir daha söyledi.'],
  ['You graduated from university! Your parents took you to dinner and paid, and for once you let them.', 'Üniversiteden mezun oldun! Annenle baban seni yemeğe götürdü, hesabı da onlar ödedi; bu sefer itiraz etmedin.'],
];
const GRAD_ONE: ((k: [string, string]) => Pair)[] = [
  (k) => [`You graduated from university! Your ${k[0]} clapped louder than anyone in the hall.`, `Üniversiteden mezun oldun! Salonda en çok ${k[1]} alkışladı.`],
  (k) => [`You graduated from university! Your ${k[0]} kept the program and has read it ever since.`, `Üniversiteden mezun oldun! ${k[1] === 'annen' ? 'Annen' : 'Baban'} tören programını sakladı, hâlâ arada bir okuyor.`],
  (k) => [`You graduated from university! Your ${k[0]} took forty photos, all of them of you.`, `Üniversiteden mezun oldun! ${k[1] === 'annen' ? 'Annen' : 'Baban'} kırk fotoğraf çekti, hepsinde sen varsın.`],
  (k) => [`You graduated from university! Your ${k[0]} told everyone in the row behind that you were the one in the middle.`, `Üniversiteden mezun oldun! ${k[1] === 'annen' ? 'Annen' : 'Baban'} arka sıradaki herkese ortadakinin sen olduğunu anlattı.`],
  (k) => [`You graduated from university! Your ${k[0]} dressed up for the day and carried your cap all the way home.`, `Üniversiteden mezun oldun! ${k[1] === 'annen' ? 'Annen' : 'Baban'} en güzel kıyafetini giydi, kepini de eve kadar elinden bırakmadı.`],
];
const GRAD_ALONE: Pair[] = [
  ['You graduated from university! You threw your cap in the air and caught somebody else\'s.', 'Üniversiteden mezun oldun! Kepini havaya attın, inerken eline başkasınınki geçti.'],
  ['You graduated from university! Your friends cheered your name as if it were a goal.', 'Üniversiteden mezun oldun! Arkadaşların adını gol olmuş gibi bağırdı.'],
  ['You graduated from university! You walked across the stage and did not trip. A personal best.', 'Üniversiteden mezun oldun! Sahneden geçerken tökezlemedin; bu bile bir başarı.'],
  ['You graduated from university! Your flatmates made a banner with your name spelled wrong. You kept it.', 'Üniversiteden mezun oldun! Ev arkadaşların adını yanlış yazdıkları bir pankart hazırladı. Sakladın.'],
  ['You graduated from university! You had your photo taken with the dean, who had no idea who you were.', 'Üniversiteden mezun oldun! Seni hiç tanımayan dekanla fotoğraf çektirdin.'],
  ['You graduated from university! Afterwards you sat on the steps in your gown and ate an ice cream. Perfect day.', 'Üniversiteden mezun oldun! Sonra cübbenle merdivenlere oturup bir dondurma yedin. Kusursuz bir gün.'],
];

function graduationLine(c: Ctx): string {
  const mom = c.h.relatives('mother').length > 0;
  const dad = c.h.relatives('father').length > 0;
  if (mom && dad) return say(c, 'engine.grad.parents', GRAD_PARENTS);
  if (mom || dad) return sayWith(c, 'engine.grad.one', GRAD_ONE, mom ? (['mom', 'annen'] as [string, string]) : (['dad', 'baban'] as [string, string]));
  return say(c, 'engine.grad.alone', GRAD_ALONE);
}

/**
 * A student in prison keeps the place and nothing moves (flag `uni_frozen` while it lasts): one line when it is frozen,
 * one when it opens again (a one-year sentence hears both in one). No RNG.
 */
function freezeUniversity(c: Ctx): void {
  const { p, h } = c;
  const first = !h.has('uni_frozen');
  if (p.jailYears > 0) h.flag('uni_frozen');
  else h.unflag('uni_frozen');
  if (p.jailYears === 0)
    h.log(
      first
        ? c.t('The university froze your place while you were inside: no classes, no exams, no fees. You go on where you left off.', 'İçerideyken üniversite kaydın donduruldu: ders, sınav ve ücret işlemedi. Kaldığın yerden devam ediyorsun.')
        : c.t('The university opened your place again. You go on where you left off.', 'Üniversite kaydın yeniden açıldı. Kaldığın yerden devam ediyorsun.'),
      'good',
    );
  else if (first) h.log(c.t('The university froze your place until you are out: no classes, no exams, no fees.', 'Üniversite kaydını tahliyene kadar dondurdu: ders, sınav ve ücret işlemiyor.'));
}

function yearlyTick(c: Ctx): string | null {
  const { p, h, rng, s, age } = c;
  const country = getCountry(p.countryId);
  let scheduled: string | null = null;

  // --- stats drift
  // round 7: diminishing gains and decay with age and neglect (stats.ts)
  yearlyStatDrift(p, age, s.year, rng);
  h.stat('happiness', Math.round((60 - p.stats.happiness) * 0.08) + rng.int(-3, 3));
  if (p.money < 0 && age >= 18) h.stat('happiness', -4);

  // --- heirloom effects
  if (h.hasHeirloom('gramophone') && age < 18) h.stat('smarts', 1);
  if (h.hasHeirloom('quilt') && age >= 60) h.stat('health', 1);
  if (h.hasHeirloom('trophy')) h.stat('happiness', 1);

  // --- jail
  const servedYear = p.jailYears > 0; // the year that just ended was spent inside
  if (servedYear) {
    p.jailYears--;
    h.stat('happiness', -6);
    if (p.jailYears === 0) {
      const family = h.relatives(['spouse', 'partner', 'mother', 'father', 'child', 'sibling']).length > 0;
      h.log(say(c, 'engine.release', family ? RELEASE_LINES : [...RELEASE_LINES, RELEASE_ALONE]), 'big');
    }
  }

  // friend playtest (2026-12-10): the founding heirloom "waits" for the first heir, so say when it is handed over
  if (age === 18 && s.dynasty.generation === 1 && !h.has('founding_handed')) {
    const first = s.dynasty.heirlooms.find((x) => x.holders?.length);
    if (first) {
      h.flag('founding_handed');
      const dad = h.relatives('father')[0]?.person;
      const ring = first.defId === 'ring' ? c.t(' You will wear it at your wedding.', ' Düğününde takacaksın.') : '';
      h.log(
        dad
          ? c.t(`On your 18th birthday, your father ${dad.firstName} handed you a box: ${first.name}. It is yours now.${ring}`, `On sekizinci yaş gününde baban ${dad.firstName} sana bir kutu uzattı: ${first.name}. Artık senin.${ring}`)
          : c.t(`On your 18th birthday, ${first.name} became yours.${ring}`, `On sekizinci yaş gününde ${first.name} artık senin oldu.${ring}`),
        'good',
      );
    }
  }

  // --- school
  if (age === 6) {
    p.school = 'primary';
    p.schoolYears = 0;
    h.log(primaryStartLine(c)); // round 6: varied by city, school, an older sibling, the weather (common-lines.ts)
  } else if (age === 14 && p.school === 'primary') {
    p.education = 'primary';
    p.school = 'highschool';
    p.schoolYears = 0;
    h.log(highSchoolStartLine(c));
  } else if (age === 18 && p.school === 'highschool') {
    p.school = null;
    if (p.stats.smarts >= 25 || rng.chance(0.6)) {
      p.education = 'highschool';
      h.log(highSchoolGradLine(c), 'good');
      scheduled = 'base.after_highschool';
    } else {
      h.log(c.t('You failed your final exams and left high school without a diploma.', 'Bitirme sınavlarında çaktın ve liseyi diplomasız bıraktın.'), 'bad');
      h.stat('happiness', -8);
    }
  } else if (p.school === 'university' && servedYear) {
    freezeUniversity(c); // playtest round 7 (#56): no classes, no fee and no graduation from inside
  } else if (p.school === 'university') {
    if (h.has('uni_frozen')) freezeUniversity(c); // out early (parole): the place opens again
    p.schoolYears++;
    const fee = tuitionFor(p.countryId);
    if (!h.has('scholarship') && fee > 0) h.money(-fee, 'education'); // tuition: none at a Turkish state university
    // round 6: medicine takes six years, a few majors five, an English prep year one more (degree.ts)
    if (p.schoolYears >= degreeYears(p)) {
      p.school = null;
      p.education = 'university';
      p.prepYear = undefined;
      p.degreeYears = undefined;
      h.log(graduationLine(c), 'big');
      h.achieve('graduate');
      h.stat('happiness', 8);
    }
  }
  if (p.school) p.schoolYears = p.school === 'university' ? p.schoolYears : p.schoolYears + 1;

  // --- a pack's own life-stage moment (Türkiye: sünnet, LGS, YKS and the tercih, askerlik, the wedding parties)
  for (const pack of enabledPacks(s.enabledPacks)) if (pack.schedule) scheduled = pack.schedule(c, scheduled);

  // --- work & money (see economy.ts)
  const job = h.job();
  let salary = 0;
  // Economy V2 · shopkeeping round 2: the owner of their own trade's shop draws no salary from that job; the shop's books
  // pay the household what the till can (content/base/side-business.ts). The years still count for the pension (Bağ-Kur).
  const owner = !!job && ownsJobBusiness(p);
  if (job && owner && p.jailYears === 0) {
    if (!job.partTime) addServiceYear(p, age);
    p.jobYears++;
  } else if (job && p.jailYears === 0) {
    // round 5: seniority raises within a job, gradual raises per rung (careers.salaryFor)
    salary = salaryFor(job, p.jobLevel, country.wageFactor, p.jobYears);
    // Economy V2: a hire after a long gap may start on less pay for a few years (econ-status.ts reentryOffer)
    salary = Math.round(salary * payScar(p, s.year));
    p.lastSalary = salary;
    const peak = engineExt(p).peakJob;
    if (!job.partTime && (!peak || salary >= peak.salary)) engineExt(p).peakJob = { id: job.id, level: p.jobLevel, salary, ...(p.careerDistinction && { distinction: p.careerDistinction }) };
    p.jobYears++;
    if (!job.partTime) addServiceYear(p, age); // round 7: the pension follows the years of service (economy.ts)
    // ranked jobs (soldier, officer) climb by years of service in their own yearly logic instead.
    // Round 5: performance-driven, after a minimum stay that grows toward the top (context.minYearsAtLevel)
    const perf = driftPerformance(p);
    const roll = rng.chance(promotionOdds(job, p.jobLevel, perf, age));
    // playtest round 2: no promotions for a body at the end of its strength (health 0 at 85 got a promotion)
    if (!job.ranked && roll && p.stats.health >= 15 && yearsAtLevel(s) >= minYearsAtLevel(p.jobLevel, job.titles.length)) {
      const pct = stepRaisePct(p.jobLevel);
      if (h.promote()) {
        h.log(rotateWith(c, 'promoted', PROMOTED, { T: h.jobTitle() ?? '', p: pct }, s.year), 'good');
        h.stat('happiness', 6);
      }
    }
  }
  // round 7: a minor's overspending is the parents' to pay, and so is a small overdraft of a young adult still living
  // with them; nobody starts adult life with a teenager's debt
  if (p.money < 0 && parentsCover(c)) {
    if (age > 18) h.log(rotateWith(c, 'parents_cover', PARENTS_COVER, { a: h.fmt(-p.money) }));
    h.money(-p.money, 'family');
  }
  familyHomeLease(c); // before the budget: an older save, or an heir whose parents are gone
  if (age >= 18) {
    const kids = h.relatives('child').filter((k) => h.ageOf(k.person) < 18).length + raisedGrandkids(s).filter((g) => ageOf(s, g) < 18).length;
    // a payment break on the home loan ends with the first wage (household income V2, debt-cascade.ts)
    if (salary && p.home.loan?.breakLeft) delete p.home.loan.breakLeft;
    const b = yearBudget(p, age, salary, !!h.partner(), kids, { year: s.year });
    if (b.parentsHome && !h.relatives(['mother', 'father']).length) delete b.parentsHome; // nobody left to contribute to (#59)
    const net = safetyNet(p, age, b);
    // household income V2: the means test waits for the year-end true-up (settleSupport) on this year's real income
    if (b.means) econOf(p).mt = b.means;
    else delete econOf(p).mt;
    h.money(b.pay + b.support + net - b.cost, budgetCashParts(b, net));
    const level = lifestyleOf(p);
    const lines = b.lines ? (Object.fromEntries(Object.entries(b.lines).map(([key, v]) => [key, Math.round(v)])) as unknown as BudgetLines) : undefined;
    // econ v2 (interface): the instalment's interest and principal, read before payMortgage books it (money-story.ts)
    const loanSplit = lines?.instalment ? instalmentSplit(p.home.loan, lines.instalment) : undefined;
    // play test 2026-12-15 (item 5): the business's books run before the budget (shop-owner.ts shopSchedule), so what
    // they paid home this year is already in the year's statement: it starts the record's yearly lines
    const pre = p.cashLedger?.find((x) => x.year === s.year)?.credits;
    const preLines: Partial<Record<YearLineKey, number>> = {};
    if (pre?.companyDistribution) preLines.companyDistribution = pre.companyDistribution;
    if (pre?.side) preLines.side = pre.side;
    engineExt(p).budget = { year: s.year, age, gross: salary, ...(Object.keys(preLines).length && { extra: preLines }), pay: b.pay, support: b.support + net, cost: b.cost, lifestyle: b.lifestyle, level, saved: b.pay + b.support + net - b.cost, lines, owned: p.home.owned, ...(b.parentsHome && { parentsHome: true }), ...(b.surplus !== undefined && { surplus: Math.round(b.surplus) }), ...(loanSplit && { loanSplit: { interest: loanSplit.interest, principal: loanSplit.principal } }) };
    // the chosen lifestyle shows in how the year feels (no rng: the draw stays the same whatever is chosen)
    if (p.jailYears === 0 && p.money >= 0 && (b.lifestyle ?? 0) > 0) {
      if (level === 'frugal') {
        const cost = frugalMood(b.lifestyle ?? 0, getCountry(p.countryId).costOfLiving);
        if (cost) h.stat('happiness', -cost);
      }
      if (level === 'lavish') {
        h.stat('happiness', LIFESTYLE_MOOD.lavish);
        if (age % 3 === 0) h.stat('looks', 1);
        // a generous host: friends and partner feel it
        for (const r of p.relations) if (r.kind === 'friend' || r.kind === 'partner' || r.kind === 'spouse') r.closeness = Math.min(100, r.closeness + 2);
      }
    }
    warnBudget(c, b.pay + b.support + net - b.cost, !!job?.partTime);
    econYear(c, b.hardship === true, b.pay + b.support + net);
    // housing V2 (engine/housing.ts): the building wears, the upkeep paid above keeps it, the value follows the city's
    // reference price for its age and condition (no more compounding for ever); a cosy, lived-in home wears more slowly
    if (p.home.owned) playerHousingYear(p, s.year, b.lines?.upkeep ?? 0, comfortOf(p.home.furniture) >= COMFORT_COSY);
    // the instalment left with the budget; book it on the loan (paused in prison, like the budget)
    if (p.home.loan && p.jailYears === 0 && payMortgage(p))
      h.log(say(c, 'engine.mortgage_done', MORTGAGE_DONE), 'good');
  } else if (salary) {
    h.money(salary * 0.75, 'pay'); // a teenager's wages, no bills yet
  }
  if (age === 65 && job && !p.retired) scheduled = scheduled ?? 'base.retirement';
  if (p.money >= 0 && h.has('debt_plan')) h.unflag('debt_plan');
  if (p.money >= 0 && h.has('debt_belt')) h.unflag('debt_belt');

  // --- a life-stage event pushed back a year by a death in the family (see the relatives loop below)
  const eng = engineExt(p);
  if (!scheduled && eng.deferred) {
    const d = eng.deferred;
    delete eng.deferred;
    // a pushed-back bank letter only comes if the debt is still there (an inheritance that year may have cleared it:
    // "You owe -$90,692")
    const stillOwes = -p.money - homeEquity(p.home) > 0;
    // playtest round 6 (#30): nor a pushed-back baby once the couple that was trying is over
    if ((d !== 'base.retirement' || (job && !p.retired)) && (d !== 'base.debt_letter' || stillOwes) && (d !== 'base.baby_name' || h.has('trying'))) scheduled = d;
  }

  // --- a charge waiting for court takes the scheduled slot, so nudges and life events can't starve it year after year
  if (courtPending(c)) {
    const ch = peekCrime(p)!.charge!;
    const court = isPetty(ch.crime) || !s.enabledPacks.includes('crime_world') ? 'base.court_date' : 'crime.trial';
    if (!scheduled) scheduled = court;
    else if (!eng.deferred && scheduled !== court) {
      eng.deferred = scheduled;
      scheduled = court;
    }
  }

  // --- a pack's milestone that can wait a year: only when nothing above took the slot (ContentPack.lateSchedule)
  if (!scheduled && p.jailYears === 0)
    for (const pack of enabledPacks(s.enabledPacks)) if (!scheduled && pack.lateSchedule) scheduled = pack.lateSchedule(c);

  // --- nudges the engine opens as scheduled events (at most one scheduled event a year)
  if (!scheduled && p.jailYears === 0) scheduled = lifeNudge(c, country.costOfLiving);

  // --- expansion yearly hooks
  for (const pack of enabledPacks(s.enabledPacks)) pack.onYear?.(c);

  // --- relatives
  let loss: { person: Person; kind: 'child' | 'spouse' | 'parent' } | undefined;
  for (const rel of p.relations) {
    const person = s.people[rel.personId];
    if (!person || person.deathYear !== undefined) continue;
    const pa = ageOf(s, person);
    if (rel.kind !== 'child') rel.closeness = clamp(rel.closeness - rng.int(0, 2) + (h.hasHeirloom('recipes') ? 1 : 0));
    // round 7 (content-fix): no grandchild before the player has seen the child marry or move in (kid-milestones.ts);
    // the check comes after the rng call, so the rng sequence is unchanged
    if (rel.kind === 'child' && pa >= 24 && pa <= 42 && rng.chance(0.07) && kidReadyForBaby(c, person)) {
      // "You're a grandparent!" only for the first grandchild; later ones are "another" (playtest 2)
      const firstGrandkid = ensureGrandkids(c).length === 0;
      const again = (person.kids ?? 0) > 0;
      addGrandchild(c, person);
      const dEn = person.gender === 'female' ? 'daughter' : 'son';
      const dTr = person.gender === 'female' ? 'Kızın' : 'Oğlun';
      const n = person.firstName;
      h.log(
        firstGrandkid
          ? c.t(`Your ${dEn} ${n} had a baby. You're a grandparent!`, `${dTr} ${gen(n)} bebeği oldu. Artık ${p.gender === 'female' ? (person.gender === 'female' ? 'anneanne' : 'babaanne') : 'dede'} oldun!`)
          : again
            ? c.t(`Your ${dEn} ${n} had another baby. One more grandchild!`, `${dTr} ${gen(n)} bir bebeği daha oldu. Bir torunun daha var!`)
            : c.t(`Your ${dEn} ${n} had ${person.gender === 'female' ? 'her' : 'his'} first baby. Another grandchild for you!`, `${dTr} ${gen(n)} ilk bebeği oldu. Bir torunun daha var!`),
        'good',
      );
      h.stat('happiness', firstGrandkid ? 5 : 3);
    }
    // brothers and sisters have children too: nieces and nephews, who can carry on a childless life's family
    if (rel.kind === 'sibling' && pa >= 24 && pa <= 42 && rng.chance(0.06)) addNibling(c, person);
    if (rng.chance(annualMortality(pa, person.stats.health, country.mortalityShift))) {
      person.deathYear = s.year;
      // a former player who passed the torch: their family-tree entry now gets a death year too
      const record = s.dynasty.lives.find((l) => l.personId === person.id && l.handedOver && l.diedYear === undefined);
      if (record) record.diedYear = s.year;
      const f = person.gender === 'female';
      const label = rel.step
        ? f ? 'stepmother' : 'stepfather'
        : { mother: 'mother', father: 'father', sibling: f ? 'sister' : 'brother', spouse: f ? 'wife' : 'husband', partner: 'partner', ex: 'ex', child: f ? 'daughter' : 'son', friend: 'friend', grandparent: f ? 'grandmother' : 'grandfather', aunt: f ? 'aunt' : 'uncle' }[rel.kind];
      if (rel.kind === 'ex' || rel.kind === 'friend') continue;
      const labelTr = rel.step
        ? f ? 'Üvey annen' : 'Üvey baban'
        : { mother: 'Annen', father: 'Baban', sibling: person.birthYear < p.birthYear ? (f ? 'Ablan' : 'Ağabeyin') : f ? 'Kız kardeşin' : 'Erkek kardeşin', spouse: f ? 'Karın' : 'Kocan', partner: 'Sevgilin', ex: 'Eski sevgilin', child: f ? 'Kızın' : 'Oğlun', friend: 'Arkadaşın', grandparent: f ? (rel.side === 'mother' ? 'Anneannen' : rel.side === 'father' ? 'Babaannen' : 'Büyükannen') : 'Deden', aunt: rel.side === 'mother' ? (f ? 'Teyzen' : 'Dayın') : f ? 'Halan' : 'Amcan' }[rel.kind];
      // round 4 (dynasty repetition): the line turns over for the family, without an RNG call (repeat-lines.ts)
      h.log(rotateWith(c, 'relative_died', RELATIVE_DIED, { L: labelTr, l: labelTr.toLocaleLowerCase('tr'), label, N: person.firstName, a: pa, He: f ? 'She' : 'He' }, s.year), 'bad');
      claimClosedByDeath(c, person); // play test round 5 (#10): a claim on them closes here, in words
      h.stat('happiness', -Math.round(rel.closeness / 6));
      // playtest round 6 (#30): the plan for a baby was made with them (as in setKind for a separation)
      if (rel.kind === 'spouse' || rel.kind === 'partner') h.unflag('trying');
      // a child or a partner: the year belongs to the loss (playtest 3: a class reunion right after a daughter died)
      if (rel.kind === 'child' && loss?.kind !== 'child') loss = { person, kind: 'child' };
      else if ((rel.kind === 'spouse' || rel.kind === 'partner') && (!loss || loss.kind === 'parent')) loss = { person, kind: 'spouse' };
      // a parent who dies in the player's adult years has a moment of its own too (review 5 §3.8); a younger
      // player has base.grief_parent (events-more.ts), which the random pool picks up in the year of the loss
      else if ((rel.kind === 'mother' || rel.kind === 'father') && !rel.step && !loss && age >= 26 && p.jailYears === 0) loss = { person, kind: 'parent' };
      const parentLike = (rel.kind === 'mother' || rel.kind === 'father' || rel.kind === 'grandparent') && !rel.step;
      const lucky = parentLike && rng.chance(0.6);
      // a parent who handed the family over left you your share of what they kept: spent down by the years
      // of retirement since, then taxed; other parents leave a little at random
      let inheritance = 0;
      if (person.estate !== undefined) {
        const years = record ? s.year - record.deathYear : 0;
        const left = Math.max(0, person.estate) * Math.max(ESTATE_FLOOR, 1 - ESTATE_DRAWDOWN * years);
        // econ v2: the tax is on the whole sum the parent kept, with one allowance, not one allowance per child
        const ways = Math.max(1, person.estateWays ?? 1);
        inheritance = Math.round(left - inheritanceTax(left * ways, country.wageFactor) / ways);
      } else if (lucky && rel.kind !== 'grandparent' && !(person.id === p.coParentId && s.dynasty.lives.length > 0)) inheritance = Math.round((ragsFounder(s) ? rng.int(200, 3000) : rng.int(2000, 40000)) * country.wageFactor);
      person.estate = undefined;
      delete person.estateWays;
      if (inheritance > 0) {
        h.money(inheritance, 'inheritance');
        h.log(c.t(`You inherited ${h.fmt(inheritance)} from ${person.firstName}.`, `${abl(person.firstName)} sana ${h.fmt(inheritance)} miras kaldı.`));
      }
    }
  }
  familyHomeLease(c);
  syncGrandkids(c);
  growUpHeirs(c);
  tickNpcPlans(s);
  tickFamilyReferral(s);
  // living NPC households: their own year, drawn from stableSeed only (s.rng is not touched)
  householdsYear(c);
  // shops shared with another family (engine/partnership.ts): after the households' year, stableSeed only
  partnershipsYear(c);
  if (loss) {
    // the grief event takes this year's scheduled slot; whatever it pushed aside opens next year
    h.flag('mourning');
    eng.loss = loss.person.id;
    const orphans = loss.kind === 'child' && (loss.person.childIds ?? []).some((id) => s.people[id] && s.people[id].deathYear === undefined && ageOf(s, s.people[id]) < 18);
    const ev = loss.kind === 'parent' ? 'base.grief_parent_adult' : loss.kind === 'spouse' ? 'base.grief_spouse' : orphans ? 'base.grief_orphan' : 'base.grief_child';
    if (scheduled && scheduled !== ev) eng.deferred = scheduled;
    scheduled = ev;
  }
  return scheduled;
}

/** Happiness at or under this is a low mood; two years of it in a row start to wear on the body (bodyAndMind). */
export const LOW_MOOD = 10;

const FRAIL_LINES: Pair[] = [
  ['Your doctor looked at your results for a long time. "Your body is running on fumes. Rest, eat, and come and see me."', 'Doktor tahlillerine uzun uzun baktı. "Vücudun alarm veriyor. Dinlen, iyi beslen, bana da gel."'],
  ['Stairs have become a negotiation. Something has to change: a doctor, a walk, a proper night of sleep.', 'Merdiven çıkmak artık başlı başına bir iş. Bir şeylerin değişmesi lazım: bir doktor, bir yürüyüş, deliksiz bir uyku.'],
  ['You fainted in the queue at the bank. The cashier said you should see a doctor before you see her again.', 'Bankadaki sırada bayıldın. Gişedeki kadın, onu bir daha görmeden önce bir doktora görünmeni söyledi.'],
  ['Your body sent a clear message this year. It is tired, and it would like you to look after it.', 'Vücudun bu yıl net bir mesaj gönderdi: yorgun ve biraz ilgi istiyor.'],
];
const FRAIL_ELDER: Pair[] = [
  ['You need a hand to get out of a chair now. Your doctor wants to see you more often.', 'Artık sandalyeden kalkarken bir ele ihtiyacın oluyor. Doktorun seni daha sık görmek istiyor.'],
  ['The family has started whispering about your health when they think you cannot hear. You can hear.', 'Ailen, duymadığını sandığında sağlığın hakkında fısıldaşmaya başladı. Duyuyorsun.'],
];
const MOOD_LINES: Pair[] = [
  ['You have not felt like yourself for a long time. Sleep is bad, food is grey. Someone to talk to would help.', 'Uzun zamandır kendin gibi hissetmiyorsun. Uyku kötü, yemeklerin tadı yok. Konuşacak biri iyi gelirdi.'],
  ['Getting out of bed has become the hardest part of the day. Your body is starting to feel it too.', 'Yataktan kalkmak günün en zor kısmı oldu. Vücudun da bunu hissetmeye başladı.'],
  ['A friend said you look tired. You have looked tired for two years. Maybe it is time to ask for help.', 'Bir arkadaşın yorgun göründüğünü söyledi. İki yıldır yorgun görünüyorsun. Belki yardım istemenin vakti gelmiştir.'],
];

/**
 * Playtest round 2 (P1): health 0 and happiness 0 had almost no consequences. Once a year, before the mortality roll:
 * - Health under FRAIL_HEALTH: a warning that names the way back (a doctor, the gym, rest), at most every 4 years.
 *   The risk itself is in playerMortality.
 * - Happiness at LOW_MOOD or under for two years in a row starts to cost health (2 a year) and brings a warning every
 *   3 years; the Body & Mind pack may also start a depression that can be treated (health/state.ts).
 * Recoverable by design: the drift pulls happiness back toward 60 and the doctor and gym still lift health.
 * Line picks use the say() pools (one rng call each, the same in both languages).
 */
export function bodyAndMind(c: Ctx): void {
  const { p, s } = c;
  if (c.age < 16) return;
  const eng = engineExt(p);
  if (p.stats.happiness <= LOW_MOOD) eng.lowMood = (eng.lowMood ?? 0) + 1;
  else eng.lowMood = 0;
  if ((eng.lowMood ?? 0) >= 2) {
    c.h.stat('health', -2);
    if (eng.moodWarn === undefined || s.year - eng.moodWarn >= 3) {
      eng.moodWarn = s.year;
      c.h.log(say(c, 'engine.low_mood', MOOD_LINES), 'bad');
    }
  }
  eng.frailYears = p.stats.health < FRAIL_HEALTH ? (eng.frailYears ?? 0) + 1 : 0;
  // playtest round 3 (Y2): no separate warning line within three years of the Body & Mind wake-up call, which says it
  const wake = p.eventLastAge['hl.wakeup'];
  const wokeLately = wake !== undefined && c.age - wake < 3;
  if (p.stats.health < FRAIL_HEALTH && !wokeLately && (eng.frailWarn === undefined || s.year - eng.frailWarn >= 4)) {
    eng.frailWarn = s.year;
    c.h.log(c.age >= 70 ? say(c, 'engine.frail.elder', FRAIL_ELDER) : say(c, 'engine.frail', FRAIL_LINES), 'bad');
  }
}

/** Engine bookkeeping kept on the player (p.ext.engine; optional, so old saves load). */
interface EngineExt {
  /** A scheduled life-stage event that a death in the family pushed to next year. */
  deferred?: string;
  /** The child or partner most recently lost (for the grief events and the quiet year after). */
  loss?: string;
  /** The first-debt warning was shown this life. */
  debtWarned?: boolean;
  /**
   * The best-paid job of this life (id, rung, salary), kept when the job ends: quitting, a firing, prison or a later
   * odd job cleared the title, and a surgeon's life record read "University graduate". Older saves lack it.
   */
  peakJob?: { id: string; level: number; salary: number; distinction?: Person['careerDistinction'] };
  /** The year in which the yearly draw opened a decision; once it is resolved the year may get a second one (see choose). */
  follow?: number;
  /** Year of the last warning about a worn-down body (bodyAndMind). */
  frailWarn?: number;
  /** Years in a row with health under FRAIL_HEALTH. */
  frailYears?: number;
  /** Years in a row with happiness at LOW_MOOD or below. */
  lowMood?: number;
  /** Year of the last warning about a long low mood. */
  moodWarn?: number;
  /** Last year's household budget, for the Bank breakdown on the Life screen (friend playtest, 2026-12-10). */
  budget?: YearMoney;
  /** This life's lifestyle (economy.ts lifestyleOf); unset = normal. */
  lifestyle?: Lifestyle;
}
/**
 * One year's household budget as the Life screen shows it when the Bank tile is tapped: gross salary, take-home pay,
 * pension or benefits, living costs and spending, and what was left for savings. A friend's cabin crew showed a
 * salary of 612k a year while the bank grew by ~50k, and nothing said where the rest went.
 */
export interface YearMoney {
  year: number;
  age: number;
  gross: number;
  pay: number;
  support: number;
  cost: number;
  /** The lifestyle part of `cost`, and the level chosen that year. */
  lifestyle?: number;
  level?: Lifestyle;
  saved: number;
  /** `cost` split by what it pays for, rounded (money P0, 2026-12-11; older saves have none). */
  lines?: BudgetLines;
  /** Whether the home was owned that year (rent or upkeep on the Housing line). */
  owned?: boolean;
  /** Lived in the parents' home that year: `lines.rent` is a household contribution (economy.ts Budget.parentsHome). */
  parentsHome?: boolean;
  /**
   * Yearly money the packs paid outside the budget right after it (economy.ts bookYearLine): rent of a bigger home or
   * a home's tier upkeep, a small business's profit, rent from let property. Positive = money in.
   */
  extra?: Partial<Record<YearLineKey, number>>;
  /**
   * Household income V2: the year-end true-up of the support on the year's real income (settleSupport), already in
   * `support` and `saved`. Positive = paid on top, negative = clawed back.
   */
  trueUp?: number;
  /** Household income V2: the money left above the basics this year (economy.ts Budget.surplus), for debt texts. */
  surplus?: number;
  /** Econ v2: the home-loan instalment split into interest and principal (they add up to lines.instalment). */
  loanSplit?: { interest: number; principal: number };
}
/**
 * Play test round 5 (item 2): at PARENTS_HOME_AGE the free years at the parents' home end and the budget charges the
 * full basics. The log says so, once, in the year it begins. Returns whether it did. No RNG.
 */
function parentsHomeNote(c: Ctx): boolean {
  const b = lastYearMoney(c.p);
  if (c.age !== PARENTS_HOME_AGE || b?.year !== c.s.year || !b.parentsHome || !b.lines?.rent) return false;
  const share = c.h.fmt(b.lines.rent);
  c.h.log(
    c.t(
      `You are ${c.age} and still live at your parents' home. From now on you cover your own costs, and ${share} a year goes to the household as your contribution.`,
      `${c.age} yaşındasın ve hâlâ ailenin evinde yaşıyorsun. Artık masraflarını kendin karşılıyorsun; eve de yılda ${share} katkı payı veriyorsun.`,
    ),
  );
  return true;
}
/**
 * Playtest round 7 (#59): with both parents gone, the home still read "your parents' home" and the Bank a "contribution"
 * to nobody, for decades. The family home was rented: the lease passes to the player and it is a rented flat from then
 * on. The costs do not change (both are the baseline rent from PARENTS_HOME_AGE on; a younger orphan waits until then).
 * No RNG.
 */
function familyHomeLease(c: Ctx): void {
  const { p, h, age } = c;
  if (age < PARENTS_HOME_AGE || p.home.owned || p.jailYears > 0 || currentTier(p) !== 'parents' || h.relatives(['mother', 'father']).length) return;
  houseState(p).tier = 'flat';
  p.home.name = homeTitle('flat', p.city, c.lang, p.countryId);
  const b = lastYearMoney(p);
  const rent = b?.parentsHome && b.lines?.rent ? h.fmt(b.lines.rent) : '';
  h.log(
    c.t(
      `The home you grew up in was always a rented one. With your parents gone, the lease is in your name now. ${rent ? `What you gave as your contribution, ${rent} a year, is the rent from here on.` : 'Your costs stay the same.'}`,
      `Büyüdüğün ev hep kiralıktı. Annenle baban artık olmadığı için sözleşme senin adına geçti. ${rent ? `Eve katkı payı olarak verdiğin yılda ${rent}, bundan sonra evin kirası.` : 'Giderlerin aynı kalıyor.'}`,
    ),
  );
}
/**
 * Yearly happiness cost of a frugal life and gain of a lavish one. The yearly drift pays back 8% of the distance to 60, so
 * a small yearly cost adds up: measured on whole lives with events (ages 30-64, playtest round 7), 2 a year settles about
 * 11 points under Normal with no more depression; 3 is 17 under with more depression, 5 is 31 under.
 */
export const LIFESTYLE_MOOD = { frugal: 2, lavish: 3 };
/** Going without is a choice only with money to go without: the cost starts when the frugal lifestyle spending of the year
 * is a tenth of the living costs, and is full from a fifth. */
export const frugalMood = (spent: number, col: number): number =>
  spent >= col * 0.2 ? LIFESTYLE_MOOD.frugal : spent >= col * 0.1 ? Math.round(LIFESTYLE_MOOD.frugal / 2) : 0;
/** Sets this life's lifestyle (the Bank breakdown on the Life screen). */
export function setLifestyle(s: GameState, level: Lifestyle): void {
  engineExt(s.player).lifestyle = level;
}
/** Last year's budget, when the life has one (from 18). */
export const lastYearMoney = (p: Player): YearMoney | undefined => (p.ext?.engine as EngineExt | undefined)?.budget;
const engineExt = (p: Player): EngineExt => ((p.ext ??= {}).engine ??= {}) as EngineExt;

/** Times an event opened this life (scheduled ones too) and years since it last did. */
const opened = (p: Player, id: string) => p.eventCount?.[id] ?? (p.eventLastAge[id] !== undefined ? 1 : 0);
const yearsSince = (p: Player, age: number, id: string) => (p.eventLastAge[id] === undefined ? Infinity : age - p.eventLastAge[id]);

/** Most bank letters per life (review item 6: the same red letter four times in one life). */
export const DEBT_LETTERS_PER_LIFE = 2;

/** Years between two "your savings are running out" warnings. */
export const BUDGET_WARN_GAP = 6;
/** V2.1 (P2): the "household cuts back to the bare minimum" line comes back after this many years at the earliest, unless the household's situation changed. */
export const HARDSHIP_NOTE_GAP = 5;
/** The warning comes when the savings would last fewer years than this at the current rate. */
export const BUDGET_WARN_YEARS = 4;

/**
 * Playtest round 4 (P1): a part-time worker or a pensioner whose costs ran ahead of the income slid into debt without
 * a word; the first word was the overdraft. When a year ends in the red and the savings would be gone within a few
 * years, the log says so once (at most every BUDGET_WARN_GAP years), with the likely reason and a way out. Also the
 * rent of a home above the baseline, paid after the budget (houseOnYear), counts. No RNG.
 */
/** A number rounded to `digits` significant figures (for "about" amounts). */
const roundSig = (x: number, digits: number) => {
  if (x === 0) return 0;
  const f = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.abs(x))) - digits + 1));
  return Math.round(x / f) * f;
};

/**
 * Money the household gets every year outside the budget, as this year's and last year's statements booked it: what
 * a business paid home (its till's wage and payout, a company's dividends), its profit or loss, rent and fund returns,
 * less the investment property's costs. With no statement at all: what the business paid at its last books.
 * Play test 2026-12-15 (item 5): the "savings shrink" warning saw only the pension of an owner whose shop paid
 * ₺604,280 a year, and said the savings would run out in 4 years while they grew. No RNG.
 */
export function outsideIncome(p: Player, year: number): number {
  // V2.1 P0: the shared usable income (economy.ts usableOutside: business payout, net rent, dividends, freelance work, with
  // its timing rule), less the let property's loan instalment, which leaves the savings every year like a cost
  const now = p.cashLedger?.find((x) => x.year === year);
  const last = p.cashLedger?.find((x) => x.year === year - 1);
  const propLoan = (now?.debits.propLoan ?? 0) || (last?.debits.propLoan ?? 0);
  return Math.round(usableOutside(p, year).outside + propLoan);
}

export function warnBudget(c: Ctx, budgetNet: number, partTime: boolean): void {
  const { p, h, age } = c;
  if (age < 23 || p.jailYears > 0 || p.money < 0) return; // a debt already has its own warning (watchDebt)
  const tier = currentTier(p);
  const def = homeTier(tier);
  const col = getCountry(p.countryId).costOfLiving;
  const homeExtra = def && !p.home.owned && tier !== 'parents' ? Math.max(0, col * def.rent) : def && p.home.owned ? col * def.upkeep : 0;
  const yearNet = budgetNet - homeExtra + outsideIncome(p, c.s.year);
  if (yearNet >= 0) return;
  // round 5: this runs before this year's rent or upkeep is taken (houseOnYear), so take it off first; the warning
  // said one year too many next to the bank balance on screen
  const years = Math.max(0, p.money - homeExtra) / -yearNet;
  if (years >= BUDGET_WARN_YEARS) return;
  const last = p.flags.budget_warned;
  if (last !== undefined && c.s.year - last < BUDGET_WARN_GAP) return;
  p.flags.budget_warned = c.s.year;
  const pensioner = p.retired || (!p.jobId && age >= PENSION_AGE);
  // Economy V2: a jobless adult lives on benefits that cover part of the costs and fall after the first year(s)
  const jobless = !p.jobId && !pensioner && !p.school;
  const bYears = (BENEFIT[p.countryId] ?? DEFAULT_BENEFIT)[2];
  const fell = (econOf(p).jobless ?? 0) >= bYears;
  const instalment = mortgagePayment(p);
  const loanYears = p.home.loan && instalment > 0 ? p.home.loan.yearsLeft : 0;
  const [why, whyTr, out, outTr] = jobless
    ? [
        fell ? 'benefits cover only part of your costs, and after a long spell they are down to the lower rate' : `benefits cover only part of your costs, and they fall after ${bYears === 1 ? 'a year' : `${bYears} years`} out of work`,
        fell ? 'sosyal destek giderlerinin ancak bir kısmını karşılıyor ve uzun işsizlikten sonra alt seviyeye indi' : `sosyal destek giderlerinin ancak bir kısmını karşılıyor ve ${bYears === 1 ? 'bir' : bYears} yıl işsiz kaldıktan sonra azalıyor`, 'A job from the listings would change that; a cheaper home would slow it.', 'İş ilanlarından bir iş bunu değiştirir; daha ucuz bir ev erimeyi yavaşlatır.']
    : partTime
    ? ['your part-time job pays the basics, with no raises and nothing toward a pension', 'yarı zamanlı işin temel giderleri karşılıyor ama zam da emeklilik de getirmiyor', 'A full-time job from the listings would change that.', 'İş ilanlarındaki tam zamanlı bir iş bunu değiştirir.']
    : pensioner
      ? ['your pension does not cover what you spend', 'emekli maaşın harcamalarını karşılamıyor', 'A cheaper home or a smaller budget would help.', 'Daha ucuz bir ev ya da daha küçük bir bütçe işe yarar.']
      : homeExtra > 0 && -yearNet <= homeExtra * 1.5
        ? ['your home costs more than your income covers', 'evin gelirinin karşılayabileceğinden pahalı', 'A cheaper home would help.', 'Daha ucuz bir ev işe yarar.']
        : loanYears > 0 && instalment >= -yearNet
          // V2.1 task 6: a home loan's instalment is the reason, and it has an end: say what it is and when it ends
          ? [
              `the home loan instalment (${h.fmt(instalment)} a year) takes more than your income leaves`,
              `konut kredisi taksiti (yılda ${h.fmt(instalment)}) gelirinden artandan fazlasını alıyor`,
              `The instalments end in ${loanYears === 1 ? 'a year' : `${loanYears} years`}; until then a smaller budget would help, or a cheaper home.`,
              `Taksitler ${loanYears} yıl sonra bitiyor; o zamana kadar daha küçük bir bütçe ya da daha ucuz bir ev işe yarar.`,
            ]
          : ['you spend more than you earn', 'kazandığından fazlasını harcıyorsun', 'A better job, a cheaper home or fewer outings would help.', 'Daha iyi bir iş, daha ucuz bir ev ya da daha az gezme işe yarar.'];
  const n = Math.max(1, Math.round(years));
  const loss = roundSig(-yearNet, 2); // "about ₺200,000", not "about ₺203,484"
  h.log(
    c.t(
      `Your savings shrink by about ${h.fmt(loss)} a year: ${why}. At this rate they run out in ${n === 1 ? 'about a year' : `about ${n} years`}. ${out}`,
      `Birikimin yılda yaklaşık ${h.fmt(loss)} eriyor: ${whyTr}. Bu gidişle ${n === 1 ? 'bir yıl' : `${n} yıl`} içinde biter. ${outTr}`,
    ),
    'bad',
  );
}

/**
 * The yearly life-stage nudge, if any (round 4, review items 3 and 6). Each one is a scheduled event with choices,
 * and every choice is a fine answer: the engine never marries anyone off or forces a child.
 * - money: the bank letter (at most twice a life) when debt outgrows the home's value;
 * - love: a set-up date for a single player of 20–34, a "where is this going?" moment for a couple, then
 *   "thinking about kids?"; a couple that chose to try has a baby within a few years, by age;
 * - family: "who will carry on the name?" once in the late thirties, and a clear "you have no heir" warning from 45;
 * - work: the job listings for an adult who has been without work for a while.
 * RNG calls depend only on the state, never on the language.
 */
function lifeNudge(c: Ctx, costOfLiving: number): string | null {
  const { p, h, rng, age } = c;
  const partner = h.partner();
  const kids = h.relatives('child');
  // money first: the debt cascade (Economy V2, content/base/debt-cascade.ts): the spending question, the bank's letter,
  // family, selling, a cheaper home, and bankruptcy only when nothing else is left
  // V2.1 task 8: a lavish life that costs more than comes in: cutting back is the player's decision (debt-cascade.ts)
  if (opened(p, 'base.lavish_cut') < 3 && yearsSince(p, age, 'base.lavish_cut') >= 4 && lavishCutDue(c)) return 'base.lavish_cut';
  if (age >= 23 && p.money < 0) {
    const step = debtNudge(c, opened(p, 'base.debt_letter') < DEBT_LETTERS_PER_LIFE && yearsSince(p, age, 'base.debt_letter') >= 4);
    if (step) return step;
  }
  // family steps in with a debt that keeps hanging on (at most twice a life)
  if (age >= 23 && p.money < -0.3 * costOfLiving && opened(p, 'base.family_bailout') < 2 && yearsSince(p, age, 'base.family_bailout') >= 5 && bailoutHelpers(c).length) {
    // play test round 5 (item 8): a founding loan is the founder's own to repay (as in parentsCover); the draw stays
    if (rng.chance(0.25) && p.flags.own_loan === undefined) return 'base.family_bailout';
  }
  // a couple trying for a baby: the odds follow age, children so far and money
  if (h.has('trying') && partner) {
    if (rng.chance(babyOdds(c))) return 'base.baby_name';
  } else if (h.has('trying') && !partner) h.unflag('trying');
  // love, in the order life usually brings it
  if (!partner && age >= 20 && age <= 34 && !h.has('single_by_choice') && opened(p, 'base.nudge_date') < 4 && yearsSince(p, age, 'base.nudge_date') >= 2) {
    if (rng.chance(age < 23 ? 0.3 : 0.45)) return 'base.nudge_date';
  }
  if (partner?.rel.kind === 'partner' && age >= 21 && age <= 50 && c.s.year - partner.rel.sinceYear >= 2 && opened(p, 'base.nudge_together') < 2 && yearsSince(p, age, 'base.nudge_together') >= 3) {
    if (rng.chance(0.5)) return 'base.nudge_together';
  }
  if (partner && !h.has('trying') && !h.has('no_more_kids') && (canHaveBaby(c) || canAdopt(c)) && opened(p, 'base.nudge_kids') < 3 && yearsSince(p, age, 'base.nudge_kids') >= 3) {
    const youngest = kids.length ? Math.min(...kids.map((k) => h.ageOf(k.person))) : Infinity;
    const want = kids.length === 0 ? age >= 24 && c.s.year - partner.rel.sinceYear >= 1 : kids.length < 3 && youngest >= 3;
    if (want && rng.chance(kids.length ? 0.3 : 0.5)) return 'base.nudge_kids';
  }
  // family: who carries on
  if (!kids.length) {
    if (age >= 35 && age <= 44 && opened(p, 'base.family_name') === 0 && rng.chance(0.2)) return 'base.family_name';
    if (age >= 45 && age <= 75 && opened(p, 'base.no_heir') < 2 && yearsSince(p, age, 'base.no_heir') >= 10) return 'base.no_heir';
  }
  // work: an adult who has gone without a job for a while sees this week's listings
  // (round 5: the job board with salaries, not the old salary-less 'base.job_search', kept only for old saves)
  // software pilot: a full-time founder of their own small business is working, not jobless (content/base/software.ts)
  if (!p.jobId && !p.school && !p.retired && !fullTimeFounder(p) && !selfEmployed(p) && age >= 19 && age <= 55 && yearsSince(p, age, 'base.job_board') >= 2 && opened(p, 'base.job_board') < 8) {
    if (rng.chance(0.5)) return 'base.job_board';
  }
  // playtest round 4 (P1): a part-time job taken as a student stayed for life, with no raises and no pension, and the
  // job board only ever came to the jobless. A part-timer past 24 sees the listings now and then (no RNG).
  if (p.jobId && h.job()?.partTime && !p.school && age >= 24 && age <= 55 && yearsSince(p, age, 'base.job_board') >= 4 && opened(p, 'base.job_board') < 8) return 'base.job_board';
  return null;
}

/**
 * The first time the money goes below zero (age 16+), one plain warning with the ways out (review item 6).
 * Called after every year, choice and activity. Once per life; no RNG.
 */
/** Round 7: the first-debt warning waits until the overdraft passes this share of a year's living costs. */
export const DEBT_WARN_MIN = 0.05;

/**
 * Round 7: who pays a small debt. Under 18 the parents always do; a young adult (up to PARENTS_HOME_AGE) who still lives
 * with a living parent has an overdraft of up to half a year's living costs covered at the next birthday. No RNG.
 */
export function parentsCover(c: Ctx): boolean {
  const { p } = c;
  // round 5 (P1): a loan taken to found a company (Boss pack, flag 'own_loan') is the founder's own debt to repay
  if (p.flags.own_loan !== undefined) return false;
  if (c.age <= 18) return true;
  if (ragsFounder(c.s)) return false; // the challenge founder really starts from nothing (playtest round 2, #12)
  if (c.age >= PARENTS_HOME_AGE || p.home.owned || currentTier(p) !== 'parents' || p.retired) return false;
  if (-p.money > 0.5 * getCountry(p.countryId).costOfLiving) return false;
  return c.h.relatives(['mother', 'father']).length > 0;
}

export function watchDebt(c: Ctx): void {
  const { p } = c;
  if (p.money >= 0 || parentsCover(c)) return; // round 7: the parents pay, so no warning
  // round 7: an overdraft of a couple of weeks' living costs is everyday life, not a warning
  if (-p.money < DEBT_WARN_MIN * getCountry(p.countryId).costOfLiving) return;
  const eng = engineExt(p);
  if (eng.debtWarned) return;
  eng.debtWarned = true;
  econStage1(c);
  // the way out depends on the life: a working player is not told to find a job (review 5 §3.7)
  const working = !!p.jobId && p.jailYears === 0;
  // round 5 (P2): a 73-year-old pensioner was told to find a job
  const retired = !working && (p.retired || c.age >= PENSION_AGE);
  // Economy V2 (web test, Begüm Koç at 19): the warning said "debt grows with interest" for a debt the home covered,
  // which paid none. It now states the terms the yearly budget really applies (debtInterest), and why it happened.
  const terms = debtTerms(c, debtOf(c));
  const cause = debtCause(c);
  const [outEn, outTr] = retired
    ? ['A cheaper home, selling something or help from family will get you out.', 'Daha ucuz bir ev, bir şeyler satmak ya da aileden yardım istemek seni kurtarır.']
    : working
      ? ['Spending less for a while, selling something or help from family will get you out.', 'Bir süre harcamaları kısmak, bir şeyler satmak ya da aileden yardım istemek seni kurtarır.']
      : ['A job, selling something or help from family will get you out.', 'Bir iş bulmak, bir şeyler satmak ya da aileden yardım istemek seni kurtarır.'];
  c.h.log(
    c.t(
      `Your account is in the red for the first time: you owe ${c.h.fmt(-p.money)}. ${cause ? `${cause[0]} ` : ''}${terms} ${outEn}`,
      `Hesabın ilk kez eksiye düştü, ${c.h.fmt(-p.money)} borçlusun. ${cause ? `${cause[1]} ` : ''}${terms} ${outTr}`,
    ),
    'bad',
  );
}

/** Stage 1 of the debt cascade: the first warning (econ-status.ts). */
function econStage1(c: Ctx): void {
  const e = econOf(c.p);
  e.stage = Math.max(e.stage ?? 0, 1);
}

/**
 * Why the account went below zero, when last year's budget says it plainly: a home's upkeep with no income (the web
 * test: an 18-year-old heir in the family flat, no job, ₺36K a year of upkeep and property tax), or living costs above
 * the income. Undefined when an event or a purchase did it. No RNG.
 */
function debtCause(c: Ctx): [string, string] | undefined {
  const b = lastYearMoney(c.p);
  if (!b || b.year !== c.s.year) return undefined;
  // V2.1 P0: what a business, rent or dividends paid home this year came in too
  const saved = b.saved + usableOutside(c.p, c.s.year).outside;
  if (saved >= 0) return undefined;
  const income = b.pay + b.support + usableOutside(c.p, c.s.year).outside;
  const upkeep = b.lines?.upkeep ?? 0;
  if (b.owned && upkeep > 0 && income < upkeep)
    return [
      `Your home's upkeep and property tax (${c.h.fmt(upkeep)} a year) have no income to pay them.`,
      `Evinin bakımı ve emlak vergisi (yılda ${c.h.fmt(upkeep)}) karşılayacak bir gelir olmadan ödeniyor.`,
    ];
  return [`This year you spent ${c.h.fmt(-saved)} more than came in.`, `Bu yıl gelirinden ${c.h.fmt(-saved)} fazla harcadın.`];
}

/**
 * Economy V2: the money story of the year (econ-status.ts): the counters, a household living on the floor, the
 * fresh start after a bankruptcy, credit coming back, and family loans paid back once there are savings. No RNG.
 */
function econYear(c: Ctx, hardship: boolean, income: number): void {
  const { p, h, s, age } = c;
  const working = !!p.jobId && p.jailYears === 0;
  const jobless = !p.jobId && age >= 23 && age < PENSION_AGE && !p.school && !p.retired && p.jailYears === 0 && !fullTimeFounder(p);
  const e = econOf(p);
  if (hardship && p.jailYears === 0) {
    h.stat('happiness', -3);
    if (e.hardshipY === undefined) {
      e.hardshipY = s.year;
      // play test 2026-12-15 (item 7): "₺0 a year in benefits" for a shop owner whose business pays the household; the
      // amount is named only when there is one, and the business when there is one
      const support = Math.round(income);
      const biz = !!(p.ext as Record<string, unknown> | undefined)?.side;
      // V2.1 (P2): the spell ends whenever a year closes with the account at zero or above, so a household living on the
      // floor (the safety net tops it up to break even) heard the same line every year (engine sim: 17 years running). The
      // line now comes when the spell starts and the household's situation is new: the first time, after a quiet
      // HARDSHIP_NOTE_GAP years, or when what keeps it going changed (a business, benefits, nothing).
      const kind = biz ? 'biz' : support > 0 ? 'support' : 'none';
      const last = e.hardshipNote;
      // benefits that fell by a quarter or more (the lower rate after a long spell) are news too
      const fell = kind === 'support' && last?.k === 'support' && support < 0.75 * (last.a ?? support);
      const fresh = last === undefined || last.k !== kind || fell || s.year - last.y >= HARDSHIP_NOTE_GAP;
      if (fresh) {
        e.hardshipNote = { y: s.year, k: kind, ...(kind === 'support' && { a: support }) };
        // V2.1 (P2): a year the business sent money home says so ("Hane asgariye indi" read as if nothing came in)
        const paid = Math.round(p.cashLedger?.find((x) => x.year === s.year)?.credits.companyDistribution ?? 0);
        h.log(
          biz
            ? paid > 0
              ? c.t(
                  `The savings are gone and there is no wage. The business paid ${h.fmt(paid)} home this year, not enough for the household's costs: it cuts back to the bare minimum, the cheapest of everything, nothing extra.`,
                  `Birikim bitti, maaş yok. İşletme bu yıl eve ${h.fmt(paid)} verdi ama hanenin giderine yetmedi: hane asgariye indi, her şeyin en ucuzu, fazlası yok.`,
                )
              : c.t(
                  `The savings are gone, there is no wage and the business paid nothing home this year. The household cuts back to the bare minimum: the cheapest of everything, nothing extra.`,
                  `Birikim bitti, maaş yok ve işletme bu yıl eve bir şey vermedi. Hane asgariye indi: her şeyin en ucuzu, fazlası yok.`,
                )
            : support > 0
              ? c.t(
                  `The savings are gone and there is no wage. The household lives on the bare minimum now: ${h.fmt(support)} a year in benefits, the cheapest of everything, nothing extra.`,
                  `Birikim bitti, maaş yok. Hane artık asgariyle yaşıyor: yılda ${h.fmt(support)} sosyal destek, her şeyin en ucuzu, fazlası yok.`,
                )
              : c.t(
                  `The savings are gone and there is no wage. The household lives on the bare minimum now: the cheapest of everything, nothing extra.`,
                  `Birikim bitti, maaş yok. Hane artık asgariyle yaşıyor: her şeyin en ucuzu, fazlası yok.`,
                ),
          'bad',
        );
      }
    }
  }
  const worth = p.money + homeEquity(p.home) + packNetWorth(s);
  const r = trackEconYear(p, { year: s.year, age, working, jobless, money: p.money, worth, insolvent: insolventNow(c), col: getCountry(p.countryId).costOfLiving });
  if (r.recovered !== undefined)
    h.log(
      c.t(
        `${r.recovered} year${r.recovered === 1 ? '' : 's'} after the bankruptcy, you have savings of your own again: half a year of living costs. A fresh start, earned.`,
        `İflastan ${r.recovered} yıl sonra yeniden kendine ait bir birikimin var: yarım yıllık yaşam gideri kadar. Hak edilmiş yeni bir başlangıç.`,
      ),
      'good',
    );
  if (r.creditBack) {
    h.unflag('credit_blocked');
    h.log(c.t('The bankruptcy has dropped off your record. Banks will lend to you again.', 'İflas kaydın silindi. Bankalar yeniden kredi verebilir.'), 'good');
  }
  repayFamily(c);
}

/** Everything the heir picker shows for one option (review item 5). See heirCards. */
export interface HeirCard extends HeirOption {
  age: number;
  /** Job title (localized as stored), or undefined for a child, a student or someone without work. */
  job?: string;
  /** 'school' under 18, otherwise undefined. */
  student?: boolean;
  /** The heir's closeness to the player, 0–100 (undefined for a grandchild or niece without a direct relation). */
  closeness?: number;
  /** Cash this heir would start with (estimated share of the estate after tax; same formula as continueAsChild). */
  money: number;
  /** Whether the family home goes to this heir. */
  home: boolean;
  /** What that home is worth (0 without one). With brothers and sisters the home counts towards the heir's part, so
   * a valuable home can leave `money` at 0: the card shows the home's value next to the cash. */
  homeValue: number;
  /** A small business and things owned, which go to whoever continues (playtest round 3: the card said $68.6K and the
   * heir got $97K). 0 without either. */
  estate: number;
  /** Names of the heirlooms they would carry on (every heirloom goes to whoever continues). */
  heirlooms: string[];
  /** Their own children and partner, as far as the family records know. */
  kids: number;
  stats: Person['stats'];
  /** Named as heir in the will (flag heir:<id>). */
  named: boolean;
  /** Econ v2: the itemised settlement behind these numbers (engine/estate.ts), with the default home choice. */
  settlement: EstateSettlement;
}

/** The cash an heir starts with after a settlement (with what the packs' hooks add or take: EstateSettlement.packCash). */
export const startCash = (st: EstateSettlement): number => st.cashShare + st.own - st.clawback - st.buyoutOwn - st.familyDebt;

/**
 * The part of a dead player's debt that the estate covers (playtest round 2, #21). Debts are paid from the estate
 * before anything is shared out: what the home, the business and the things can cover comes to the heir with them;
 * whatever they cannot cover dies with the player. Read while s.player is still the old player. No RNG.
 */
export function estateDebt(s: GameState): { owed: number; carried: number } {
  const owed = Math.max(0, -s.player.money);
  if (!owed) return { owed: 0, carried: 0 };
  // Launch P0 (gap doc İ7): a hand-over is not a death. The heir takes the family's books as they are, debt included;
  // before, everything above the home and the business vanished, so passing the torch wiped a debt for free.
  if (s.dead?.handedOver) return { owed, carried: Math.round(owed) };
  return { owed, carried: Math.round(Math.min(owed, Math.max(0, homeEquity(s.player.home) + packNetWorth(s)))) };
}

/** What the heir will owe if the player passes the torch now (all of the debt; see estateDebt). No RNG. */
export const torchDebt = (s: GameState): number => Math.max(0, Math.round(-s.player.money - pendingTrueUp(s.player, s.year)));

/**
 * Econ v2: the itemised settlement for one heir (engine/estate.ts settleEstate), the same for the heir card and for
 * continueAsChild. After a death or a hand-over (s.dead set) it settles that end; while the player is alive it previews
 * a hand-over (the pass-the-torch sheet). `choice` keeps or sells the family home when brothers and sisters must be
 * paid for it. No RNG. Undefined when this person cannot carry on.
 */
export function estateSettlement(s: GameState, heirId: string, choice?: HomeChoice): EstateSettlement | undefined {
  const opt = (s.dead ? heirOptions(s) : torchHeirs(s)).find((o) => o.person.id === heirId);
  if (!opt) return undefined;
  const mode: EstateMode = s.dead ? (s.dead.handedOver ? 'handover' : 'death') : 'handover';
  // V2.1 (P2): before the life closes (pass the torch) the heir's job is not settled yet: preview it as it will be; the
  // same for the year-end true-up of the support, which closes with the life (closeLife settleSupport)
  const books = s.dead ? s : { ...s, player: { ...s.player, money: s.player.money + pendingTrueUp(s.player, s.year) } };
  return settleEstate(books, { person: s.dead ? opt.person : settledHeir(s, opt.person), kind: opt.kind }, livingChildren(s), mode, choice);
}

export { heirOwnSavings } from './context';

/**
 * The heir options with what the picker should show: age, job, closeness, starting money, the home and the
 * heirlooms (review item 5). Same order as heirs(s). No RNG; safe to call while rendering.
 */
export function heirCards(s: GameState): HeirCard[] {
  const opts = heirOptions(s);
  const ids = new Set(heirs(s).map((q) => q.id));
  const heirlooms = s.dynasty.heirlooms.map((x) => x.name);
  const kids = livingChildren(s);
  return opts
    .filter((o) => ids.has(o.person.id))
    .map((o) => {
      const q = o.person;
      const age = ageOf(s, q);
      const rel = s.player.relations.find((r) => r.personId === q.id);
      const st = settleEstate(s, { person: q, kind: o.kind }, kids, s.dead?.handedOver ? 'handover' : 'death');
      // the cash this heir starts with: their part of the cash, their own savings, less the debt and what they pay
      // their brothers and sisters from their own pocket (econ v2: the same numbers continueAsChild applies)
      const money = startCash(st);
      return {
        ...o,
        age,
        job: age >= 18 ? heirJobTitle(s, q) : undefined,
        student: age >= 6 && age < 18,
        closeness: rel?.closeness,
        money,
        home: st.homeTo === 'heir' || (st.homeTo === 'none' && st.ownFlat > 0),
        homeValue: st.homeTo === 'heir' ? st.home - st.buyoutLoan - (st.loanRounding ?? 0) : st.homeTo === 'none' ? st.ownFlat : 0,
        // before (econ v2 finding): debt above the home's equity was taken off here AND off `money`, so it counted twice
        estate: Math.max(0, st.inKind),
        settlement: st,
        heirlooms,
        kids: Math.max(q.childIds?.length ?? 0, q.kids ?? 0),
        stats: { ...q.stats },
        named: `heir:${q.id}` in s.player.flags,
      };
    });
}

/** Grandchildren the player took in after their parent died (flag `raising:<id>`, set by base.grief_orphan). */
export function raisedGrandkids(s: GameState): Person[] {
  return grandchildren(s)
    .map((g) => g.person)
    .filter((q) => `raising:${q.id}` in s.player.flags && q.deathYear === undefined);
}

const capTr = (w: string) => (w ? w[0].toLocaleUpperCase('tr') + w.slice(1) : w);

/** Turkish word for the player as this sibling's child's aunt or uncle: teyze, hala, dayı, amca. */
export function auntWordTr(player: Gender, sibling: Gender): string {
  if (player === 'female') return sibling === 'female' ? 'teyze' : 'hala';
  return sibling === 'female' ? 'dayı' : 'amca';
}

/** A brother or sister of the player had a baby: a real niece or nephew who can inherit (no heirs of one's own). */
function addNibling(c: Ctx, sib: Person): Person {
  const { h, p, s } = c;
  const firstEver = !p.relations.some((r) => r.kind === 'sibling' && (s.people[r.personId]?.childIds?.length ?? 0) > 0);
  const again = (sib.childIds?.length ?? 0) > 0;
  // a brother's children carry his surname; a sister's usually their father's
  const baby = h.newPerson({ age: 0, lastName: sib.gender === 'male' ? sib.lastName : undefined });
  sib.kids = (sib.kids ?? 0) + 1;
  sib.childIds = [...(sib.childIds ?? []), baby.id];
  const sf = sib.gender === 'female';
  const bf = baby.gender === 'female';
  const older = sib.birthYear < p.birthYear;
  const sEn = sf ? 'sister' : 'brother';
  const sTr = older ? (sf ? 'Ablan' : 'Ağabeyin') : sf ? 'Kız kardeşin' : 'Erkek kardeşin';
  const n = sib.firstName;
  const b = baby.firstName;
  const child = bf ? 'kızı' : 'oğlu';
  h.log(
    again
      ? c.t(`Your ${sEn} ${n} had another baby: ${b}.`, `${sTr} ${gen(n)} bir ${child} daha oldu: ${b}.`)
      : firstEver
        ? c.t(
            `Your ${sEn} ${n} had a baby ${bf ? 'girl' : 'boy'}, ${b}. You're an ${p.gender === 'female' ? 'aunt' : 'uncle'}!`,
            `${sTr} ${gen(n)} bir ${child} oldu: ${b}. ${capTr(auntWordTr(p.gender, sib.gender))} oldun!`,
          )
        : c.t(`Your ${sEn} ${n} had a baby ${bf ? 'girl' : 'boy'}, ${b}. One more ${bf ? 'niece' : 'nephew'} for you.`, `${sTr} ${gen(n)} bir ${child} oldu: ${b}. Bir yeğenin daha var.`),
    'good',
  );
  h.stat('happiness', 2);
  return baby;
}

/** Children of the player's brothers and sisters (any age, living or not). */
export function niblings(s: GameState): { person: Person; parent: Person }[] {
  const out: { person: Person; parent: Person }[] = [];
  for (const r of s.player.relations) {
    if (r.kind !== 'sibling') continue;
    const parent = s.people[r.personId];
    for (const id of parent?.childIds ?? []) if (s.people[id] && id !== s.player.id) out.push({ person: s.people[id], parent });
  }
  return out;
}

// ---------------------------------------------------------------- grandchildren

type GrandkidRec = Grandkid & { id?: string };

function newRecord(c: Ctx, opts: { id?: string; firstName: string; lastName: string; gender: Gender; birthYear: number }): Person {
  const { rng, s } = c;
  const person: Person = {
    id: opts.id ?? 'p' + s.nextId++,
    firstName: opts.firstName,
    lastName: opts.lastName,
    gender: opts.gender,
    birthYear: opts.birthYear,
    stats: { happiness: rng.int(40, 90), health: rng.int(50, 95), smarts: rng.int(15, 95), looks: rng.int(15, 95) },
  };
  s.people[person.id] = person;
  return person;
}

/** A child of the player had a baby: a real person record, also known to the elder events by the same name. */
function addGrandchild(c: Ctx, parent: Person): Person {
  // name the grandchildren counted so far first, so the new entry lines up with the counter
  const list = ensureGrandkids(c);
  const baby = c.h.newPerson({ age: 0, lastName: parent.lastName });
  parent.kids = (parent.kids ?? 0) + 1;
  parent.childIds = [...(parent.childIds ?? []), baby.id];
  const gk: GrandkidRec = { n: baby.firstName, g: baby.gender, by: baby.birthYear, p: parent.id, id: baby.id };
  list.push(gk);
  return baby;
}

/**
 * Gives every grandchild the engine or the elder events counted (child.kids) a real person record,
 * using the name the elder events gave it, so an adult grandchild can become the heir.
 */
export function syncGrandkids(c: Ctx): void {
  const { s, p } = c;
  const hasKids = p.relations.some((r) => r.kind === 'child' && (s.people[r.personId]?.kids ?? 0) > (s.people[r.personId]?.childIds?.length ?? 0));
  if (!hasKids) return;
  const all = ensureGrandkids(c) as GrandkidRec[];
  for (const g of all) {
    if (g.id && s.people[g.id]) continue;
    const parent = s.people[g.p];
    if (!parent) continue;
    // a name honouring a grandparent is a family tradition (base.elder_grandbaby), but two living brothers or
    // sisters never share one: pick the first fresh name instead (no RNG, so the call count stays the same)
    const sibs = new Set((parent.childIds ?? []).map((id) => s.people[id]).filter((q) => q && q.deathYear === undefined).map((q) => q!.firstName));
    if (sibs.has(g.n)) g.n = freshFirstNames(s, g.g).find((n) => !sibs.has(n)) ?? g.n;
    const rec = newRecord(c, { firstName: g.n, lastName: parent.lastName, gender: g.g, birthYear: Math.min(g.by, s.year) });
    g.id = rec.id;
    parent.childIds = [...(parent.childIds ?? []), rec.id];
  }
}

/** Real grandchildren of the player (any age, living or not). */
export function grandchildren(s: GameState): { person: Person; parent: Person }[] {
  const out: { person: Person; parent: Person }[] = [];
  for (const r of s.player.relations) {
    if (r.kind !== 'child') continue;
    const parent = s.people[r.personId];
    for (const id of parent?.childIds ?? []) if (s.people[id]) out.push({ person: s.people[id], parent });
  }
  return out;
}

export { RECURRING_EVENTS } from './event-repeat';

/** Default number of times a choice event may fire at random in one life (review item 10). */
export const DEFAULT_MAX_PER_LIFE = 2;

/** How often this event may fire at random in one life; Infinity for no cap. See EventDef.maxPerLife. */
export function maxPerLife(def: EventDef): number {
  if (def.maxPerLife !== undefined) return def.maxPerLife;
  if (def.once) return 1;
  if (!def.choices?.length || RECURRING_EVENTS.has(def.id)) return Infinity;
  if (def.cooldown !== undefined && def.cooldown <= 2) return Infinity; // a pack's own loop (business years, campus terms)
  return DEFAULT_MAX_PER_LIFE;
}

function eligible(c: Ctx, def: EventDef): boolean {
  const { p, age } = c;
  if (def.scheduled) return false;
  if (def.minAge !== undefined && age < def.minAge) return false;
  if (def.maxAge !== undefined && age > def.maxAge) return false;
  const last = p.eventLastAge[def.id];
  if (last !== undefined) {
    if (def.once) return false;
    if (age - last < (def.cooldown ?? 4)) return false;
    // older saves have no counts: they start counting from now
    if ((p.eventCount?.[def.id] ?? 0) >= maxPerLife(def)) return false;
  }
  // round 7: prison (only events marked inJail fire inside) and the state an event needs (engine/continuity.ts);
  // anniversaries are opened by the engine on their round years, never at random
  if (ANNIVERSARY_EVENTS.has(def.id) || !stateAllows(c.s, def) || repeatBlocked(c.s, def)) return false;
  return def.when ? def.when(c) : true;
}

/**
 * Dynasty-wide repeats (review 5 §3.5: the grandson lived his grandfather's appendicitis, model trains and pot of
 * sarma under another name; round 4: half of the fifth generation's events were old). The event's repeat policy
 * and the family's event history set the weight (engine/event-repeat.ts). Kept for callers of the old name.
 */
export function dynastyRepeatFactor(s: GameState, def: EventDef): number {
  return repeatFactor(s, s.player, def);
}

/**
 * The older events were written with weights of 4-10 when the pool was a few hundred events; today the eligible pool
 * adds up to thousands, and a 6 fires in about one life of a thousand. A plain weight (not a function) never counts
 * for less than this, so the quiet small moments of every age still turn up.
 */
export const WEIGHT_FLOOR = 40;
/** Career moments (base.job_*) only exist while the player has that job; once a life that has it is looking for them, they need real weight. */
export const JOB_WEIGHT_FLOOR = 260;

/** Sims and tests only: told the id of every event the yearly random draw picks (scripts/dynasty-repeat-sim.ts). */
export const drawTap: { fn?: (id: string) => void } = {};

function pickRandomEvent(s: GameState): EventDef | undefined {
  const ev = drawRandomEvent(s);
  if (ev) drawTap.fn?.(ev.id);
  return ev;
}

function drawRandomEvent(s: GameState): EventDef | undefined {
  const c = makeCtx(s);
  const pool = eventsFor(s.enabledPacks).filter((d) => eligible(c, d));
  // pack content is not diluted by the free events (the base pool grew by hundreds): its eligible events count double
  return c.rng.weighted(pool, (d) => {
    const w = typeof d.weight === 'function' ? d.weight(c) : Math.max(d.weight ?? 10, d.weight === 0 ? 0 : d.id.startsWith('base.job_') ? JOB_WEIGHT_FLOOR : WEIGHT_FLOOR);
    return w * repeatFactor(s, s.player, d) * (d.id.startsWith('base.') ? 1 : 2);
  });
}

/** Runs an event: applies it directly, or opens it as a pending choice. Returns true if a choice is pending. */
export function openEvent(s: GameState, def: EventDef): boolean {
  const prevSrc = logTap.src;
  logTap.src = def.id;
  try {
    return openEventInner(s, def);
  } finally {
    logTap.src = prevSrc;
  }
}

function openEventInner(s: GameState, def: EventDef): boolean {
  const c = makeCtx(s, {}, eventCashCategory(def.id, def.category));
  def.setup?.(c);
  s.player.eventLastAge[def.id] = c.age;
  const counts = (s.player.eventCount ??= {});
  counts[def.id] = (counts[def.id] ?? 0) + 1;
  // remembered for the whole family (not for a Daily Challenge, which is a single life)
  rememberEvent(s, def);
  const body = txt(def.text, c) ?? '';
  if (!def.choices || def.choices.length === 0) {
    const line = def.apply?.(c);
    c.h.log(line || body, def.tone);
    return false;
  }
  s.pending = {
    eventId: def.id,
    category: def.category,
    title: txt(def.title, c) ?? body,
    body: def.title ? body : '',
    choices: def.choices.filter((ch: ChoiceDef) => !ch.hidden?.(c)).map((ch: ChoiceDef) => {
      const ok = !ch.requires || ch.requires(c);
      return { id: ch.id, label: txt(ch.label, c) ?? ch.id, badge: ok ? ch.badge : typeof ch.requiresLabel === 'function' ? ch.requiresLabel(c) : ch.requiresLabel, disabled: !ok };
    }),
    vars: { ...c.vars },
  };
  return true;
}

/**
 * Household income V2 (hane-geliri/SOZLESME.md): the year-end true-up. The budget paid support on an estimate of the
 * year's business, rent and dividend income (last year's); now that the year is over, the support is recomputed on what
 * the household really received this year (cash ledger) and the difference is paid or clawed back on the support line.
 * Called just before the year's cash statement closes (ageUp, closeLife). No RNG.
 */
export function settleSupport(s: GameState): number {
  const p = s.player;
  const d = trueUpSupport(p, s.year);
  if (!d) return 0;
  changeCash(s, d, 'support');
  const b = engineExt(p).budget;
  if (b && b.year === s.year) {
    b.support += d;
    if (typeof b.saved === 'number') b.saved += d;
    b.trueUp = (b.trueUp ?? 0) + d;
  }
  return d;
}

export function ageUp(s: GameState): void {
  if (s.pending || s.dead) return;
  settleSupport(s);
  closeCashYear(s);
  s.year++;
  startCashYear(s);
  capThings(s.player, s.year); // standard collections: the cap meets each thing once (content/base/leisure.ts)
  s.player.lastChange = undefined;
  s.player.actionsThisYear = {};
  s.player.bonusActions = 0;
  keepPortraits(s); // a new relative gets their face once, and keeps it (engine/portraits.ts)
  const c = makeCtx(s);
  let logStart = s.player.log.length;
  const scheduled = yearlyTick(c);
  if (parentsHomeNote(c)) logStart++; // not news that fills a quiet year: the draws below stay as they were
  goalChapter(s); // round 6: new goals at 30 and 50 (goals.ts)

  const country = getCountry(s.player.countryId);
  bodyAndMind(c);
  if (c.rng.chance(playerMortality(c.age, s.player.stats.health, country.mortalityShift, engineExt(s.player).frailYears ?? 0))) {
    s.player.deathCause = deathCause(c);
  }
  if (s.player.deathCause) return finishLife(s);

  if (scheduled) {
    const found = findEvent(scheduled);
    if (found && !stateAllows(s, found.def)) {
      // round 7: nothing from outside fires in prison (review 6: "the first weeks in Torino" while inside). A
      // life-stage moment waits for the release; grief and the rest do not.
      const eng = engineExt(s.player);
      if (s.player.jailYears > 0 && !eng.deferred && !scheduled.startsWith('base.grief')) eng.deferred = scheduled;
    }
    // a scheduled event may still check that its moment holds (a partner who died later the same year)
    else if (found && (!found.def.when || found.def.when(makeCtx(s))) && openEvent(s, found.def)) return;
  }
  // round 7: one anniversary system, on the round years of the current marriage, in order (engine/continuity.ts)
  const anniv = anniversaryDue(s);
  if (anniv) {
    const found = findEvent(anniv.eventId);
    if (found && stateAllows(s, found.def) && (!found.def.when || found.def.when(makeCtx(s)))) {
      markAnniversary(s.player, anniv.spouseId, anniv.years);
      if (openEvent(s, found.def)) return;
    }
  }
  if (c.rng.chance(0.85)) {
    const ev = pickRandomEvent(s);
    if (ev && openEvent(s, ev)) {
      engineExt(s.player).follow = s.year;
      return;
    }
    if (s.player.deathCause) return finishLife(s);
    if (c.rng.chance(0.35)) {
      const ev2 = pickRandomEvent(s);
      if (ev2) openEvent(s, ev2);
    }
  }
  if (!s.pending && s.player.log.length === logStart) quietYear(makeCtx(s));
  checkGoals(s);
  watchDebt(makeCtx(s));
  if (s.player.deathCause) finishLife(s);
}

/**
 * Launch P0: an open question whose event no longer exists (removed or renamed in an update) or that offers no
 * choice the player can still take would block the year forever (ageUp and every activity wait on it). It is
 * dropped instead: nothing was resolved yet, so dropping it changes no stat, and the year plays on.
 * Returns true when it dropped the question.
 */
export function healPending(s: GameState): boolean {
  const pend = s.pending;
  if (!pend) return false;
  const def = findEvent(pend.eventId)?.def;
  // a choice an update removed is taken off the card, so no button does nothing
  const shown = (Array.isArray(pend.choices) ? pend.choices : []).filter((x) => !!def?.choices?.some((d) => d.id === x.id));
  if (def && shown.some((x) => !x.disabled)) {
    pend.choices = shown;
    return false;
  }
  s.pending = null;
  return true;
}

export function choose(s: GameState, choiceId: string): void {
  const pend = s.pending;
  if (!pend) return;
  const found = findEvent(pend.eventId);
  const ch = found?.def.choices?.find((x) => x.id === choiceId);
  const shown = pend.choices.find((x) => x.id === choiceId);
  if (!found || !ch) {
    healPending(s); // an event or choice an update removed: never leave the player stuck on it
    return;
  }
  if (!shown || shown.disabled) return;
  s.pending = null;
  const c = makeCtx(s, { ...pend.vars }, eventCashCategory(pend.eventId, found.def.category));
  const logStart = s.player.log.length;
  const before = { money: s.player.money, ...s.player.stats };
  const prevSrc = logTap.src;
  logTap.src = pend.eventId;
  let next: string | undefined;
  try {
    const line = ch.resolve(c);
    const tone = typeof ch.tone === 'function' ? ch.tone(c) : ch.tone;
    if (line) c.h.log(line, tone);
    next = ch.next?.(c);
  } finally {
    logTap.src = prevSrc;
  }
  {
    const ch2: NonNullable<GameState['player']['lastChange']> = {};
    for (const k of ['money', 'happiness', 'health', 'smarts', 'looks'] as const) {
      const now = k === 'money' ? s.player.money : s.player.stats[k];
      const d = Math.round(now - before[k]);
      if (d) ch2[k] = d;
    }
    s.player.lastChange = Object.keys(ch2).length ? ch2 : undefined;
  }
  markTravelled(s.player, pend.eventId, choiceId, s.year); // round 7: a trip abroad unlocks the travel events
  // the event's title goes on the first line it wrote, so the log reads in context (review item 4)
  const first = s.player.log[logStart];
  if (first && pend.title && !first.title) first.title = pend.title;
  checkGoals(s);
  watchDebt(c);
  keepPortraits(s); // someone met in this answer gets their face now, before other faces are handed out
  if (s.player.deathCause) return finishLife(s);
  // a mini-game's next round opens at once, and the year's follow-on waits until the game is over
  const nextDef = next ? findEvent(next)?.def : undefined;
  if (nextDef && openEvent(s, nextDef)) return;
  followOn(s);
}

/**
 * A year is not over after one decision: BitLife gives one to three a year and so do we. When the yearly draw opened
 * a decision and the player has resolved it, a second random event may follow in the same year (more often for a
 * child, whose moments are light). Only the yearly draw does this, never an activity, a scheduled life-stage event,
 * grief or an anniversary, and never twice in a year.
 */
export const FOLLOW_ON_CHANCE = { child: 0.5, rest: 0.4 };
function followOn(s: GameState): void {
  const eng = engineExt(s.player);
  if (eng.follow !== s.year || s.pending || s.dead) return;
  eng.follow = undefined;
  const c = makeCtx(s);
  if (!c.rng.chance(c.age < 13 ? FOLLOW_ON_CHANCE.child : FOLLOW_ON_CHANCE.rest)) return;
  const ev = pickRandomEvent(s);
  if (ev) openEvent(s, ev);
  if (s.player.deathCause && !s.pending) finishLife(s);
}

export function rewindsLeft(s: GameState): number {
  const used = s.player.rewinds ?? (s.player.usedRewind ? 1 : 0);
  return Math.max(0, (hasPlus(s) ? 2 : 1) - used);
}

export function canRewind(s: GameState): boolean {
  return !!s.pending && rewindsLeft(s) > 0 && s.dynasty.heirlooms.some((x) => x.defId === 'clock') && !findEvent(s.pending.eventId)?.def.noRewind;
}

export function rewind(s: GameState): void {
  if (!canRewind(s)) return;
  const watch = s.dynasty.heirlooms.find((x) => x.defId === 'clock')!;
  s.player.usedRewind = true;
  s.player.rewinds = (s.player.rewinds ?? 0) + 1;
  s.pending = null;
  const rc = makeCtx(s);
  rc.h.log(rc.t(`You wound ${watch.name} back. That moment never happened.`, `${watch.name} elinde, zamanı geri sardın. O an hiç yaşanmadı.`), 'neutral');
}

// ---------------------------------------------------------------- activities

/** Marks an activity that opened only locked options this year: free, and not offered again until next year. */
export const deadEndKey = (id: string) => `rel:dead:${id}`;
/** Choice ids that mean "never mind" in the events activities open (base.pet_adopt, adopt, ad_trip, lz_holiday,
 * lz_shop, hlf_antique, lg.sue, ab_choose). */
const BACK_OUT = new Set(['none', 'later', 'home', 'leave', 'drop', 'stay']);

/** The Career progress promotion request (career-progress.ts useKey('review')): marked once a year, costs no activity. */
export const FREE_REVIEW_KEY = 'career_practice_review';
export function activityUsesLeft(s: GameState): number {
  const used = Object.entries(s.player.actionsThisYear)
    // econ v2 (interface): asking for the promotion one's reviewed work has earned is not an activity (career-progress.ts)
    .filter(([k]) => !k.startsWith('rel:') && k !== FREE_REVIEW_KEY)
    .reduce((a, [, b]) => a + b, 0);
  return Math.max(0, activityLimit(s) - used);
}

export function activityLimit(s: GameState): number {
  return ACTIVITY_LIMIT_PER_YEAR + (hasPlus(s) ? PLUS_EXTRA_ACTIVITIES : 0) + (s.player.bonusActions ?? 0);
}

/** Reward for watching an ad: extra activities this year. */
export function grantBonusActions(s: GameState, n: number): void {
  s.player.bonusActions = (s.player.bonusActions ?? 0) + n;
}

/** Can this activity be done in prison? `jailOk` decides when set; otherwise only 'Mind & Body' activities. */
export function allowedInJail(def: ActivityDef): boolean {
  return def.jailOk ?? def.group === 'Mind & Body';
}

export function doActivity(s: GameState, id: string): void {
  if (s.pending || s.dead) return;
  const def = findActivity(s.enabledPacks, id);
  if (!def) return;
  const c = makeCtx(s, {}, activityCashCategory(id, def.group));
  if (c.age < def.minAge || (def.maxAge !== undefined && c.age > def.maxAge)) return;
  if ((s.player.actionsThisYear[id] ?? 0) >= (def.perYear ?? 1)) return;
  if (s.player.actionsThisYear[deadEndKey(id)]) return; // looked at this year, nothing on offer
  if (activityUsesLeft(s) <= 0) return;
  if (def.available && !def.available(c)) return;
  if (s.player.jailYears > 0 && !allowedInJail(def)) return;
  s.player.actionsThisYear[id] = (s.player.actionsThisYear[id] ?? 0) + 1;
  const result = def.run(c);
  if (typeof result === 'string') {
    c.h.log(result);
  } else {
    const found = findEvent(result.event);
    if (found) openEvent(s, found.def);
    // playtest round 2 (#9): a holiday, a shop or a pet with every option locked left only "never mind" and still
    // used up one of the year's activities. Such a dead end is free; it can't be reopened this year (no rerolls).
    const pend = (s as { pending?: GameState['pending'] }).pending; // set by openEvent (TS narrowed it to null above)
    // playtest round 3 (Y6): only when the one open choice is a way out ("Just looking", "Stay home after all"); a
    // handwritten letter or a picnic is a real thing to do and uses up the activity like any other
    const open = pend?.choices.filter((x) => !x.disabled) ?? [];
    if (pend && pend.choices.length >= 2 && open.length === 1 && BACK_OUT.has(open[0].id)) {
      s.player.actionsThisYear[id] = Math.max(0, (s.player.actionsThisYear[id] ?? 1) - 1);
      if (!s.player.actionsThisYear[id]) delete s.player.actionsThisYear[id];
      s.player.actionsThisYear[deadEndKey(id)] = 1;
      pend.body += c.t(' (Nothing here is within reach right now, so this did not use up an activity.)', ' (Şu an buradaki hiçbir seçenek elinin altında değil; bu yüzden bir aktivite hakkı gitmedi.)');
    }
  }
  checkGoals(s);
  watchDebt(c);
  if (s.player.deathCause && !s.pending) finishLife(s);
}

export function buyFurniture(s: GameState, id: string): boolean {
  const item = furniture(id);
  const p = s.player;
  if (!item || p.home.furniture.includes(id) || p.jailYears > 0) return false;
  if (item.slot === 'garden' && !hasGarden(p)) return false; // garden pieces need a home with a garden
  // a piece already in storage goes back in for free (friend playtest 2026-12-11: it was lost when replaced)
  if (p.home.stored?.includes(id)) return placeFurniture(s, id);
  const price = Math.round(item.price * getCountry(p.countryId).wageFactor);
  if (p.money < price) return false;
  const c = makeCtx(s);
  c.h.money(-price, 'assetPurchase');
  c.h.stat('happiness', item.happiness);
  const old = swapIn(p, item);
  c.h.log(c.t(`You bought a ${item.name.toLowerCase()} for ${c.h.fmt(price)}.`, `${c.h.fmt(price)} verip ${item.nameTr.toLocaleLowerCase('tr')} aldın.`));
  // friend playtest (2026-12-11): the piece it replaces is kept in storage (it used to go second-hand for a third of
  // its price, so trying a new look lost money and the old piece was gone); it can be put back or sold from the list
  if (old) c.h.log(c.t(`The old ${old.name.toLowerCase()} went into storage.`, `Eski ${old.nameTr.toLocaleLowerCase('tr')} depoya kaldırıldı.`));
  checkGoals(s);
  return true;
}

/** Places `item` in its spot; the piece that was there goes into storage. Returns that piece. No RNG, no money. */
function swapIn(p: GameState['player'], item: FurnitureDef): FurnitureDef | undefined {
  const old = p.home.furniture.map((f) => furniture(f)).find((f) => f?.slot === item.slot);
  p.home.furniture = p.home.furniture.filter((f) => furniture(f)?.slot !== item.slot);
  p.home.furniture.push(item.id);
  const stored = (p.home.stored ?? []).filter((f) => f !== item.id);
  if (old && !stored.includes(old.id)) stored.push(old.id);
  if (stored.length) p.home.stored = stored;
  else delete p.home.stored;
  return old;
}

/** Puts a stored piece back in its spot, free; whatever stood there goes into storage. No happiness (that came with the purchase). */
export function placeFurniture(s: GameState, id: string): boolean {
  const item = furniture(id);
  const p = s.player;
  if (!item || !p.home.stored?.includes(id) || p.jailYears > 0) return false;
  if (item.slot === 'garden' && !hasGarden(p)) return false;
  swapIn(p, item);
  return true;
}

/** What a stored piece fetches second-hand: a third of its price. */
export function storedSalePrice(s: GameState, id: string): number {
  return Math.round(furniturePrice(s, id) / 3);
}

/** Sells a stored piece second-hand, for a third of its price. */
export function sellStoredFurniture(s: GameState, id: string): boolean {
  const item = furniture(id);
  const p = s.player;
  if (!item || !p.home.stored?.includes(id)) return false;
  const back = storedSalePrice(s, id);
  const c = makeCtx(s);
  c.h.money(back, 'assetSale');
  p.home.stored = p.home.stored.filter((f) => f !== id);
  if (!p.home.stored.length) delete p.home.stored;
  c.h.log(c.t(`You sold the ${item.name.toLowerCase()} second-hand for ${c.h.fmt(back)}.`, `${cap1Tr(item.nameTr)} ${c.h.fmt(back)} karşılığında ikinci ele gitti.`));
  return true;
}

const cap1Tr = (t: string) => t.charAt(0).toLocaleUpperCase('tr') + t.slice(1);

export function furniturePrice(s: GameState, id: string): number {
  const item = furniture(id);
  return item ? Math.round(item.price * getCountry(s.player.countryId).wageFactor) : 0;
}

// ---------------------------------------------------------------- end of life & generations

/** Last words about a heirloom, used only when the family owns one of that type (playtest 2: "Wind the clock" without a clock). */
const HEIRLOOM_WORDS: Record<string, [string, string]> = {
  clock: ['Wind the clock, {heir}.', 'Saati kurmayı unutma, {heir}.'],
  ring: ['Give the ring to someone who makes you laugh, {heir}.', 'Yüzüğü seni güldüren birine tak, {heir}.'],
  gramophone: ['Wind the gramophone gently, {heir}. Play the old records, and loudly.', 'Gramofonu nazikçe kur, {heir}. Eski plakları çal, hem de yüksek sesle.'],
  quilt: ['Use the quilt, {heir}. It was made for cold nights, not for cupboards.', 'Yorganı dolapta saklama, {heir}. O soğuk geceler için dikildi.'],
  recipes: ['Page twelve of the recipe book, {heir}. Use less salt than it says.', 'Tarif defterinin on ikinci sayfası, {heir}. Yazandan az tuz koy.'],
  trophy: ['Polish the trophy, {heir}. And tell them I was fast.', 'Kupayı parlat, {heir}. Bir de herkese ne kadar hızlı olduğumu anlat.'],
  painting: ['Never sell the painting, {heir}. Unless you really must.', 'Tabloyu satma, {heir}. Gerçekten mecbur kalmadıkça.'],
  ...MORE_LAST_WORDS,
};

const FINAL_WORDS: [string, string][] = [
  ["Don't fight over the furniture.", 'Eşyalar için kavga etmeyin.'],
  ['I regret nothing. Well, almost nothing.', 'Hiçbir şeyden pişman değilim. Yani, neredeyse hiçbir şeyden.'],
  ['Look after each other.', 'Birbirinize iyi bakın.'],
  ['Tell them I was funny.', 'Herkese ne kadar komik olduğumu anlatın.'],
  ['Water the plants.', 'Çiçekleri sulayın.'],
  ['It went by so fast.', 'Ne çabuk geçti.'],
];

/** Last words with no one in the family left to hear them. */
const ALONE_WORDS: [string, string][] = [
  ['Open the window. I want to hear the street.', 'Pencereyi açın. Sokağın sesini duymak istiyorum.'],
  ['It was a good run.', 'Güzel bir yolculuktu.'],
  ['Give my books to someone who will read them.', 'Kitaplarımı okuyacak birine verin.'],
  ['Water the plants.', 'Çiçekleri sulayın.'],
  ['It went by so fast.', 'Ne çabuk geçti.'],
];

/** Turkish for the built-in causes of death (content may already pass localized causes). */
export const CAUSE_TR: Record<string, string> = {
  'a long illness': 'uzun süren bir hastalık',
  'heart failure': 'kalp yetmezliği',
  pneumonia: 'zatürre',
  'old age': 'yaşlılık',
  'peacefully in sleep': 'uykuda, huzur içinde',
  'a stroke': 'felç',
  'a car accident': 'bir trafik kazası',
  'a sudden aneurysm': 'ani bir anevrizma',
  'a rare infection': 'nadir bir enfeksiyon',
  'a heart attack': 'kalp krizi',
  cancer: 'kanser',
  'a fall': 'evde düşme',
};
export const causeTr = (cause: string) => CAUSE_TR[cause] ?? cause;

/**
 * The last line of a life, one full sentence per cause (playtest 3: "You died at 81 of peacefully in sleep.").
 * `{n}` is the age; it never takes a Turkish suffix.
 */
const DEATH_LINES: Record<string, [string, string]> = {
  'a long illness': ['You died at {n}, after a long illness.', '{n} yaşında, uzun süren bir hastalığın ardından hayata gözlerini yumdun.'],
  'heart failure': ['Your heart finally gave out at {n}.', '{n} yaşında kalbin daha fazla dayanamadı.'],
  pneumonia: ['You died of pneumonia at {n}.', '{n} yaşında zatürreye yenik düştün.'],
  'old age': ['You died of old age at {n}, with a full life behind you.', '{n} yaşında, dolu dolu bir ömrün ardından yaşlılıktan hayata gözlerini yumdun.'],
  'peacefully in sleep': ['You died peacefully in your sleep at {n}.', '{n} yaşında, bir gece uykunda huzur içinde göçüp gittin.'],
  'a stroke': ['You died of a stroke at {n}.', '{n} yaşında geçirdiğin bir felç sonucu hayatını kaybettin.'],
  'a car accident': ['You died in a car accident at {n}.', '{n} yaşında bir trafik kazasında hayatını kaybettin.'],
  'a sudden aneurysm': ['A sudden aneurysm took you at {n}.', 'Ani bir anevrizma, {n} yaşında hayatına son verdi.'],
  'a rare infection': ['You died of a rare infection at {n}.', '{n} yaşında nadir görülen bir enfeksiyon yüzünden hayatını kaybettin.'],
  'a heart attack': ['You died of a heart attack at {n}.', '{n} yaşında geçirdiğin bir kalp kriziyle hayata veda ettin.'],
  cancer: ['You died of cancer at {n}.', '{n} yaşında kansere yenik düştün.'],
  'a fall': ['You died at {n}, after a bad fall at home.', '{n} yaşında evde kötü bir şekilde düştün ve bir daha ayağa kalkamadın.'],
};

/** The life's closing sentence for a cause of death, in the story language. Unknown causes fall back to "Cause: …". */
export function deathLine(cause: string, age: number, lang: 'en' | 'tr' = 'en'): string {
  const l = DEATH_LINES[cause];
  if (l) return l[lang === 'tr' ? 1 : 0].split('{n}').join(String(age));
  return lang === 'tr' ? `${age} yaşında hayata gözlerini yumdun. Sebep: ${causeTr(cause)}.` : `You died at ${age}. Cause: ${cause}.`;
}


const HANDOVER_WORDS: [string, string][] = [
  ['The spare keys are on the hook, {heir}.', 'Yedek anahtarlar askıda, {heir}.'],
  ['Call me. Not only when something breaks.', 'Ara beni. Sadece bir şey bozulunca değil.'],
  ["I'll be in the garden. Supervising.", 'Ben bahçede olacağım. Denetleyeceğim.'],
  ["Don't repaint the kitchen. I mean it.", 'Mutfağı boyamayın. Ciddiyim.'],
  ['Your turn. Do it better than me, or at least differently.', 'Sıra sende. Benden iyisini yap, olmadı farklısını.'],
];

/** From this age the player may pass the torch to an adult child or grandchild and live on as their parent. */
export const TORCH_AGE = 65;
/** The LifeRecord cause for a life that ended by passing the torch. */
export const HANDED_OVER = 'handed over';

export interface HeirOption {
  person: Person;
  /** 'nibling': a niece or nephew (a brother's or sister's child), offered only when no child or grandchild can carry on. */
  kind: 'child' | 'grandchild' | 'nibling';
  /** For a grandchild: the player's child who is its parent. For a niece or nephew: the player's brother or sister. */
  parent?: Person;
}

const livingChildren = (s: GameState): Person[] =>
  s.player.relations
    .filter((r) => r.kind === 'child')
    .map((r) => s.people[r.personId])
    .filter((x): x is Person => !!x && x.deathYear === undefined);

/**
 * Everyone who could carry on: living children (from `minChildAge`), adult grandchildren and any grandchild the
 * player is raising. With none of those, the children of the player's brothers and sisters (playtest 3: one life
 * in seven ended the dynasty for want of a child).
 */
export function heirOptions(s: GameState, minChildAge = 0): HeirOption[] {
  const kids = livingChildren(s)
    .filter((k) => ageOf(s, k) >= minChildAge)
    .map((person): HeirOption => ({ person, kind: 'child' }));
  const raising = new Set(raisedGrandkids(s).map((q) => q.id));
  const gks = grandchildren(s)
    .filter(({ person }) => person.deathYear === undefined && (ageOf(s, person) >= 18 || (raising.has(person.id) && ageOf(s, person) >= minChildAge)))
    .map(({ person, parent }): HeirOption => ({ person, kind: 'grandchild', parent }));
  if (kids.length || gks.length || livingChildren(s).length) return [...kids, ...gks];
  return niblings(s)
    .filter(({ person }) => person.deathYear === undefined && ageOf(s, person) >= minChildAge)
    .map(({ person, parent }): HeirOption => ({ person, kind: 'nibling', parent }));
}

/**
 * Who gets what is left when nobody carries the family on (playtest round 6, #42: the summary never said): the closest
 * living relative, or undefined for the state. For the closing words only; nothing is paid.
 */
export function estateTaker(s: GameState): Person | undefined {
  for (const kind of ['spouse', 'child', 'mother', 'father', 'sibling', 'partner'] as const)
    for (const r of s.player.relations) {
      const q = s.people[r.personId];
      if (r.kind === kind && !r.step && q && q.deathYear === undefined) return q;
    }
  return undefined;
}

/** Heirs offered on the summary screen. After a hand-over, only the heir who was chosen. */
export function heirs(s: GameState): Person[] {
  if (s.dead?.handedOver) {
    const h = s.dead.heirId ? s.people[s.dead.heirId] : undefined;
    return h && h.deathYear === undefined ? [h] : [];
  }
  return heirOptions(s).map((x) => x.person);
}

/** Adult children and adult grandchildren who could take over now (nieces and nephews inherit only at a death). */
export const torchHeirs = (s: GameState): (HeirOption & { kind: 'child' | 'grandchild' })[] =>
  heirOptions(s, 18).filter((o): o is HeirOption & { kind: 'child' | 'grandchild' } => o.kind !== 'nibling');

/** Whether the player can pass the torch right now. */
export function canPassTorch(s: GameState): boolean {
  return !s.dead && !s.pending && playerAge(s) >= TORCH_AGE && s.player.jailYears === 0 && torchHeirs(s).length > 0;
}

/**
 * The career line of a finished life, matching the log (review 5 §3.12): the job held at the end; "Retired …" with
 * the job they retired from (not an earlier, better-paid one); "Former …" with the best job of a life that left
 * work without retiring; then the education. Titles in the current story language.
 */
export function careerLine(s: GameState, c: Ctx = makeCtx(s)): string {
  const p = s.player;
  const jobs = allJobs(s.enabledPacks);
  const cur = p.jobId ? jobs.find((j) => j.id === p.jobId) : undefined;
  if (cur) return careerTitle(cur, p.jobLevel, c.lang, p.careerDistinction);
  if (p.jobId && p.jobTitle) return p.jobTitle;
  const peak = engineExt(p).peakJob;
  const peakDef = peak ? jobs.find((j) => j.id === peak.id) : undefined;
  const lvl = peakDef ? Math.min(peak!.level, peakDef.titles.length - 1) : 0;
  const peakEn = peakDef ? careerTitle(peakDef, lvl, 'en', peak?.distinction) : undefined;
  const peakTr = peakDef ? careerTitle(peakDef, lvl, 'tr', peak?.distinction) : undefined;
  const last = lastJobOf(p);
  const lastDef = last ? jobs.find((j) => j.id === last.id) : undefined;
  if (p.retired && p.jobTitle) {
    // the job they retired from, as the log said; only a part-time job at the end defers to the real career
    if (!lastDef?.partTime || !peakEn) {
      const t = localTitle(s, p.jobTitle, last?.id) ?? p.jobTitle;
      return c.t(`Retired ${t}`, `Emekli ${t}`);
    }
  }
  if (peakEn && peakTr) {
    // left work close to pension age and lived past it: retired in all but name; left long before: "Former"
    const left = leftWorkAge(p);
    const age = s.year - p.birthYear;
    const retiredish = p.retired || (age >= PENSION_AGE && (left === undefined || left >= PENSION_AGE - 7));
    return retiredish ? c.t(`Retired ${peakEn}`, `Emekli ${peakTr}`) : c.t(`Former ${peakEn}`, `Eski ${peakTr}`);
  }
  if (p.jobTitle) return p.retired ? c.t(`Retired ${p.jobTitle}`, `Emekli ${p.jobTitle}`) : p.jobTitle;
  // round 9 (#122): a star who left the spotlight, or whom the public forgot, is no longer titled by it, but was one
  if (s.enabledPacks.includes('fame')) {
    const [en, tr] = [peakFameTitle(peekFame(p), 'en'), peakFameTitle(peekFame(p), 'tr')];
    if (en && tr) return c.t(`Former ${en}`, `Eski ${tr}`);
  }
  // thirty years of part-time work is still a working life (playtest round 2, #25: "No career")
  if (lastDef) {
    const en = titleFor(lastDef, Math.min(last!.level, lastDef.titles.length - 1), 'en');
    const tr = titleFor(lastDef, Math.min(last!.level, lastDef.titles.length - 1), 'tr');
    return c.t(`Former ${en}`, `Eski ${tr}`);
  }
  return p.education === 'university' ? c.t('University graduate', 'Üniversite mezunu') : c.t('No career', 'Kariyeri yok');
}

/** Dynasty Challenge: what the life being played would score if it ended today (the Life header shows it). No RNG. */
export function challengeLiveScore(s: GameState): number {
  if (!s.challenge || s.challenge.done || s.dead) return 0;
  const p = s.player;
  const kids = p.relations.filter((r) => r.kind === 'child');
  const grandchildren = kids.reduce((n, r) => n + (s.people[r.personId]?.kids ?? 0), 0);
  const netWorth = p.money + homeEquity(p.home) + packNetWorth(s);
  return scoreLife({ age: s.year - p.birthYear, netWorth, children: kids.length, grandchildren }, getCountry(p.countryId).wageFactor, goalsReached(s), s.dynasty.heirlooms.length, lifeStartWorth(s));
}

/** Ends the player's life (death or hand-over) and records it in the family history. */
function closeLife(s: GameState, handover?: { heir: Person }): LifeRecord {
  settleSupport(s);
  closeCashYear(s);
  checkGoals(s);
  const p = s.player;
  const c = makeCtx(s);
  syncGrandkids(c);
  const cause = handover ? HANDED_OVER : p.deathCause ?? 'old age';
  const children = p.relations.filter((r) => r.kind === 'child');
  const aliveKids = c.h.relatives('child');
  const grandkids = children.reduce((n, r) => n + (s.people[r.personId]?.kids ?? 0), 0);
  const netWorth = p.money + homeEquity(p.home) + packNetWorth(s);
  const partnerRel = p.relations.find((r) => (r.kind === 'spouse' || r.kind === 'partner') && s.people[r.personId]) ?? undefined;
  const partner = partnerRel ? s.people[partnerRel.personId] : undefined;
  const named = aliveKids.find((k) => `heir:${k.person.id}` in p.flags)?.person; // chosen in the will
  const heir = handover?.heir ?? named ?? [...aliveKids].sort((a, b) => b.rel.closeness - a.rel.closeness)[0]?.person ?? heirOptions(s)[0]?.person;
  const age = s.year - p.birthYear;
  // heirlooms this life had restored count again (engine/family-invest.ts RESTORE_LEGACY)
  const restored = s.dynasty.heirlooms.filter((x) => x.restoredGen === s.dynasty.generation).length;
  const legacy = Math.round(
    age * 10 + Math.max(0, netWorth) / 1000 + children.length * 80 + grandkids * 40 + p.achievements.length * 150 + s.dynasty.heirlooms.length * 50 + restored * RESTORE_LEGACY,
  );
  const career = careerLine(s, c);
  // heirloom words only for the types the family really owns, and only with someone to say them to
  const owned = [...new Set(s.dynasty.heirlooms.map((x) => x.defId))].filter((id) => HEIRLOOM_WORDS[id]);
  const aboutHeirloom = c.rng.chance(0.35) && !handover && !!heir && owned.length > 0;
  // playtest round 3: "Don't fight over the furniture." with nobody to fight, and the same words as the parent
  const words = handover ? HANDOVER_WORDS : aboutHeirloom ? owned.map((id) => HEIRLOOM_WORDS[id]) : heir ? FINAL_WORDS : ALONE_WORDS;
  let picked = c.rng.pick(words);
  const lastWords = s.dynasty.lives[s.dynasty.lives.length - 1]?.finalWords;
  if (lastWords && words.length > 1 && (lastWords === picked[0] || lastWords === picked[1])) picked = words[(words.indexOf(picked) + 1) % words.length];
  const finalWords = c.t(picked[0], picked[1]).replace('{heir}', heir?.firstName ?? '');
  const record: LifeRecord = {
    personId: p.id,
    name: `${p.firstName} ${p.lastName}`,
    gender: p.gender,
    birthYear: p.birthYear,
    deathYear: s.year,
    age,
    city: p.city,
    career,
    cause,
    generation: s.dynasty.generation,
    partnerName: partner ? partner.firstName : undefined,
    partnerYears: partnerRel ? (partner?.deathYear ?? s.year) - partnerRel.sinceYear : undefined,
    // playtest round 3: a divorce read "Never settled down" next to "Get married ✓"
    hadPartner: p.relations.some((r) => r.kind === 'ex' || r.kind === 'spouse' || r.kind === 'partner'),
    children: children.length,
    grandchildren: grandkids,
    netWorth,
    legacy,
    heirloomNote: heir && s.dynasty.heirlooms.length > 0 ? c.t(`${s.dynasty.heirlooms[0].name} to ${heir.firstName}`, `${s.dynasty.heirlooms[0].name}, ${dat(heir.firstName)}`) : undefined,
    heirloomItem: heir && s.dynasty.heirlooms.length > 0 ? s.dynasty.heirlooms[0].name : undefined,
    heirName: heir && s.dynasty.heirlooms.length > 0 ? heir.firstName : undefined,
    finalWords,
  };
  if (handover) {
    record.handedOver = true;
    record.heirId = handover.heir.id;
  }
  record.ribbon = ribbonFor(record, p, s).id;
  if (handover) {
    c.h.log(c.t(`At ${age}, you passed the torch to ${handover.heir.firstName}.`, `${age} yaşında bayrağı ${dat(handover.heir.firstName)} devrettin.`), 'big');
  } else {
    c.h.log(deathLine(cause, age, c.lang), 'big');
  }
  settleHeirJobs(s);
  s.dead = record;
  s.pending = null;
  for (const f of Object.keys(p.flags)) if (f.startsWith('mr_')) (s.dynasty.echoes ??= {})[f] = { generation: s.dynasty.generation, name: p.firstName };
  s.dynasty.lives.push(record);
  s.dynasty.legacyScore += legacy;
  noteChallengeLife(s, record);
  // keep the finished life in the people table: the family tree shows it, and after a hand-over it lives on as a relative
  const asPerson: Person = {
    id: p.id,
    firstName: p.firstName,
    lastName: p.lastName,
    gender: p.gender,
    birthYear: p.birthYear,
    ...(!handover && { deathYear: s.year }),
    stats: { ...p.stats },
    jobTitle: p.retired && p.jobTitle ? c.t(`Retired ${p.jobTitle}`, `Emekli ${p.jobTitle}`) : p.jobTitle,
    kids: children.length,
    ...(p.careerDistinction && { careerDistinction: p.careerDistinction, jobId: p.jobId, education: p.education, major: p.major }),
    ...(p.npcPlan && { npcPlan: { ...p.npcPlan }, jobId: p.jobId, education: p.education, major: p.major }),
    // the portrait keeps its tone once the life is a relative of the heir (engine/skin.ts)
    skin: skinTone(s, p),
  };
  if (handover) {
    // the job they held or retired from stays theirs (T5-01); a life without one stays without one
    const hint = p.jobId ?? lastJobOf(p)?.id ?? engineExt(p).peakJob?.id;
    if (hint) asPerson.jobId = hint;
    keepOwnJob(s, asPerson, record);
  }
  s.people[p.id] = asPerson;
  return record;
}

export function finishLife(s: GameState): void {
  closeLife(s);
}

/**
 * "Pass the torch": from 65 the player retires from the story and hands the family to an adult
 * child or grandchild. The summary screen follows, then the game continues as that heir, with
 * the old player alive as their parent (or grandparent) until they die like any relative.
 */
export function passTorch(s: GameState, heirId: string): boolean {
  if (!canPassTorch(s)) return false;
  const opt = torchHeirs(s).find((o) => o.person.id === heirId);
  if (!opt) return false;
  closeLife(s, { heir: opt.person });
  return true;
}

/** Jobs an heir of this education and smarts could hold: the graduate jobs for a graduate when there are any. */
function heirJobPool(s: GameState, education: Education, smarts: number, gender?: Gender) {
  const options = allJobs(s.enabledPacks).filter((j) => hireableIn(j, s.player.countryId, gender) && EDUCATION_RANK[j.education] <= EDUCATION_RANK[education] && j.minSmarts <= smarts);
  const matched = options.filter((j) => EDUCATION_RANK[j.education] === EDUCATION_RANK[education]);
  return matched.length ? matched : options;
}

/** The finished life behind a relative who once was the player. */
const lifeOf = (s: GameState, q: Person): LifeRecord | undefined => s.dynasty.lives.find((l) => l.personId === q.id);

/**
 * T5-01: a former player keeps the working life they really had, as the album tells it. The job is found behind the
 * record's career line ("Retired Master Mechanic", "Emekli Usta Tamirci"), which also mends saves where another job had
 * been drawn for them. No RNG.
 */
function keepOwnJob(s: GameState, q: Person, life: LifeRecord): void {
  const job = jobBehindTitle(s, life.career, q.jobId);
  if (job) {
    q.jobId = job.id;
    q.jobTitle = life.career;
  } else if (!q.jobTitle || !life.career.endsWith(q.jobTitle.replace(/^(Retired|Emekli) /, ''))) {
    // the record names no job (studies, "No career"): neither do they
    q.jobId = null;
    delete q.jobTitle;
  }
}

/**
 * Relatives settle their education and a job when they reach 22, so the heir picker and the family screen show
 * what they do (review item 5) and an heir keeps that job when they take over. Round 5 (review 5 §3.9): every adult
 * relative, not only possible heirs (parents, siblings, partners too), nine in ten work, someone out of work looks
 * again every few years (no 54-year-old "no job yet"), graduates get the degree their job needs, and the stored
 * titles climb with age and follow the story language. One `chance` for the degree (when it is in doubt), one for
 * having a job and one pick; the same in both languages.
 */
function growUpHeirs(c: Ctx): void {
  const { s, rng } = c;
  const kin = s.player.relations
    .filter((r) => r.kind === 'mother' || r.kind === 'father' || r.kind === 'sibling' || r.kind === 'spouse' || r.kind === 'partner'
      || (r.kind === 'friend' && !!s.people[r.personId]?.npcPlan?.jobId && !!s.people[r.personId].jobId))
    .map((r) => s.people[r.personId])
    .filter((q): q is Person => !!q);
  const people = [...new Set([...livingChildren(s), ...grandchildren(s).map((g) => g.person), ...niblings(s).map((g) => g.person), ...kin])];
  const jobs = allJobs(s.enabledPacks);
  for (const q of people) {
    if (q.deathYear !== undefined || q.id === s.player.id) continue;
    const age = ageOf(s, q);
    if (age < 22) continue;
    // The career a former player actually played is final when they pass the torch.
    const life = lifeOf(s, q);
    if (life) {
      keepOwnJob(s, q, life);
      continue;
    }
    // a relative created with only a title (the player's parents): find the job behind it, no RNG
    if (q.jobId === undefined && q.jobTitle) {
      const j = jobs.find((x) => x.titles.includes(q.jobTitle!) || !!x.titlesTr?.includes(q.jobTitle!));
      if (j) q.jobId = j.id;
    }
    const retry = q.jobId === null && age < 58 && age % 4 === 0;
    if (q.jobId === undefined || retry) {
      if (q.jobId === undefined) q.education = q.education ?? educationForAge(age, q.stats.smarts, rng.chance);
      const pool = heirJobPool(s, q.education ?? 'highschool', q.stats.smarts, q.gender);
      if (pool.length && (rng.chance(retry ? 0.5 : 0.9) || !!q.invest?.abroad)) {
        // a degree from abroad opens the best-paid door the relative qualifies for (engine/family-invest.ts)
        const job = bestJob(q, pool, rng.pick(pool));
        q.jobId = job.id;
        if (q.education === 'university') q.major = majorForJob(job.id);
      } else q.jobId = null;
    }
    if (q.jobId) q.jobTitle = heirJobTitle(s, q);
  }
}

/**
 * Play test 2026-12-15 (item 3): an adult heir whose working life was never settled (growUpHeirs runs from 22; a heir
 * of 20–21, or a relative an older save or a script made) showed "No job yet" and their own savings as 0 on the heir
 * card, and continueAsChild then drew a job for them (Begüm, 40: "No job yet" on the card, Head Coach a moment later).
 * The same draw now happens when the life closes, before the card is shown, from a stable seed per person (s.rng is
 * not touched), so the card, the savings and the life that follows agree. Same odds as the takeover's draw.
 */
function settleHeirJobs(s: GameState): void {
  for (const o of heirOptions(s)) {
    const q = o.person;
    const d = heirJobDraw(s, q);
    if (!d) continue;
    q.education = d.education;
    q.jobId = d.jobId;
    if (d.jobId) q.jobTitle = heirJobTitle(s, q);
  }
}

/**
 * V2.1 (interface, P2): the job settleHeirJobs will give this heir when the life closes, without changing anything. The
 * pass-the-torch sheet is shown before the life closes, so a 20–21-year-old heir read "No job yet" (and their own savings
 * as nothing) there and had a job a moment later. The sheet now reads this draw: the same stable seed per person, so the
 * preview, the hand-over and the life that follows agree; s.rng is not touched. Undefined when nothing is to be settled.
 */
export function heirJobDraw(s: GameState, q: Person): { education: Education; jobId: string | null } | undefined {
  const age = ageOf(s, q);
  if (q.jobId !== undefined || age < 20 || q.deathYear !== undefined) return undefined;
  const r = createRng(stableSeed(`heir-job:${q.id}:${q.birthYear}`));
  const education = q.education ?? educationForAge(age, q.stats.smarts, r.chance);
  const pool = heirJobPool(s, education, q.stats.smarts, q.gender);
  return { education, jobId: pool.length && r.chance(0.75) ? r.pick(pool).id : null };
}

/** The heir as they will be once the life closes (heirJobDraw applied to a copy); the person itself when nothing changes. */
export function settledHeir(s: GameState, q: Person): Person {
  const d = heirJobDraw(s, q);
  if (!d) return q;
  const v: Person = { ...q, education: d.education, jobId: d.jobId };
  if (d.jobId) v.jobTitle = heirJobTitle(s, v);
  return v;
}

/** An heir's (or any relative's) job title at their current age, in the story language (undefined without a job). */
export function heirJobTitle(s: GameState, q: Person): string | undefined {
  if (!q.jobId) return q.jobId === null ? undefined : q.jobTitle;
  if (lifeOf(s, q)) return q.jobTitle; // a former player's rung does not move with age
  const job = allJobs(s.enabledPacks).find((j) => j.id === q.jobId);
  if (!job) return q.jobTitle;
  const t = titleFor(job, heirRung(q, job, ageOf(s, q)), s.lang);
  return ageOf(s, q) > 65 ? (s.lang === 'tr' ? `Emekli ${t}` : `Retired ${t}`) : t;
}

function educationForAge(age: number, smarts: number, rngChance: (p: number) => boolean): Education {
  if (age >= 22 && (smarts > 60 || (smarts > 40 && rngChance(0.5)))) return 'university';
  if (age >= 18) return 'highschool';
  if (age >= 14) return 'primary';
  return 'none';
}

/**
 * Last words that name the heir, said to the one who carries on (playtest round 6, #33: they were written at the death
 * for the likeliest heir and kept that name when another was picked). Words that name nobody come back unchanged.
 * Matched against the lines themselves, so a save waiting on the summary screen is put right too.
 */
export function wordsForHeir(words: string, name: string, countryId: string): string {
  for (const [en, tr] of Object.values(HEIRLOOM_WORDS))
    for (const line of [en, localizeEn(en, countryId), tr]) {
      const [before, after] = line.split('{heir}');
      if (after !== undefined && words.length > before.length + after.length && words.startsWith(before) && words.endsWith(after)) return before + name + after;
    }
  return words;
}

export function continueAsChild(s: GameState, heirId: string, homeChoice?: HomeChoice): void {
  if (!s.dead) return;
  const prev = s.player;
  const life = s.dead;
  const handedOver = !!life.handedOver;
  if (handedOver && life.heirId !== heirId) return;
  const opt = heirOptions(s).find((o) => o.person.id === heirId);
  const child = s.people[heirId];
  if (!opt || !child || child.deathYear !== undefined) return;
  const c = makeCtx(s);
  const { rng } = c;
  const kids = livingChildren(s);
  const age = ageOf(s, child);
  const wageFactor = getCountry(prev.countryId).wageFactor;
  // Econ v2 (engine/estate.ts): one settlement, the same the heir card showed. The estate is split equally between the
  // living children (a grandchild heir takes a part beside them); the heir takes the home, the business and the
  // holdings in kind and pays their brothers and sisters for what is above their part (from the estate's cash, at a
  // hand-over from what the parent keeps, then from their own savings, then a loan on the home, else the home is
  // sold). A hand-over gives half of the savings now; the parent keeps the rest and leaves it at their death. Debts:
  // at a hand-over all of them pass; at a death what the estate cannot pay dies with the parent, less recent gifts.
  const st = settleEstate(s, { person: child, kind: opt.kind }, kids, handedOver ? 'handover' : 'death', homeChoice);
  const splitWays = st.ways;
  const tax = st.tax;
  const prevPerson = s.people[prev.id];
  if (handedOver && prevPerson) {
    prevPerson.estate = Math.round(st.kept / splitWays);
    prevPerson.estateWays = splitWays;
  }
  // the brothers' and sisters' parts are theirs now: their own household starts with it (engine/households.ts)
  for (const sib of st.siblings) {
    const q = s.people[sib.id];
    const got = sib.amount - sib.owed;
    if (!q || got <= 0) continue;
    q.inherited = (q.inherited ?? 0) + got;
    const hh = s.households?.list.find((h) => !h.archived && h.anchorId === q.id);
    if (hh) hh.cash += got;
  }

  // fix the family's skin tones as seen from the old player before the point of view moves (engine/skin.ts)
  for (const r of prev.relations) if (s.people[r.personId]) keepSkin(s, s.people[r.personId]);
  for (const g of [...grandchildren(s), ...niblings(s)]) keepSkin(s, g.person);
  keepSkin(s, child);
  // and their portrait identities, so nobody changes face when the family is seen from the heir (engine/portraits.ts)
  keepPortraits(s);
  if (prevPerson && prevPerson.portrait === undefined && prev.portrait) prevPerson.portrait = prev.portrait;
  for (const g of [...grandchildren(s), ...niblings(s)]) keepPortrait(s, g.person);
  keepPortrait(s, child);
  const { childIds: ownKids = [], kids: kidCount = 0 } = child;
  // Once this person is playable, work and study are their player's choices. Keep earned qualifications.
  if (child.npcPlan && child.npcPlan.completedYear === undefined) delete child.npcPlan;
  const np = makePlayer({ ...child }, prev.countryId, prev.city);
  delete np.childIds;
  delete np.kids;
  delete np.estate;
  delete np.estateWays;
  delete np.inherited;
  np.money = st.cashShare - (st.packCash ?? 0); // the packs' hooks below move that part themselves
  // a flat the family bought the heir becomes the family's home when the parents rented (engine/family-invest.ts)
  const ownFlat = st.ownFlat;
  // the heir's own savings come on top (computed before the job below, from the record the heir card read)
  const own = st.own;
  np.education = child.education ?? educationForAge(age, child.stats.smarts, rng.chance);
  np.school = age >= 6 && age < 14 ? 'primary' : age >= 14 && age < 18 ? 'highschool' : null;
  // the home comes with whatever is still owed on it
  // (econ v2: unless it was sold to pay the brothers and sisters; then the heir rents a flat and keeps the furniture)
  const sold = st.homeTo === 'sold';
  np.home = prev.home.owned && !sold
    ? { ...prev.home, furniture: [...prev.home.furniture], loan: prev.home.loan ? { ...prev.home.loan } : undefined }
    : sold
      ? { name: c.t('Flat', 'Daire'), value: 0, owned: false, furniture: prev.home.furniture.filter((id) => furniture(id)?.slot !== 'garden') }
      : ownFlat > 0
      ? { name: c.t('Flat', 'Daire'), value: ownFlat, owned: true, furniture: prev.home.furniture.filter((id) => furniture(id)?.slot !== 'garden') }
      : // a renting family's furniture still goes to the heir (garden pieces need a garden to stand in)
        { ...np.home, furniture: prev.home.furniture.filter((id) => furniture(id)?.slot !== 'garden') };
  if (!prev.home.owned && ownFlat > 0) np.ext = { ...(np.ext ?? {}), house: { tier: 'flat' } };
  // stored pieces go to the heir too, and so do garden pieces that have no garden to stand in now (friend playtest 2026-12-11)
  const keep = [...(prev.home.stored ?? []), ...prev.home.furniture.filter((id) => !np.home.furniture.includes(id))];
  if (keep.length) np.home.stored = [...new Set(keep)];
  else delete np.home.stored;
  delete np.invest;
  // the part of the brothers' and sisters' share the heir borrowed against the home: one loan with what was owed on it
  if (st.buyoutLoan > 0 && np.home.owned) np.home.loan = newMortgage(mortgagePayoff(np.home.loan) + st.buyoutLoan, age, prev.countryId);
  if (!np.home.loan) delete np.home.loan;
  // the job the heir already had (growUpHeirs, shown on the heir card); older saves and heirs under 22 draw one
  const known = child.jobId ? allJobs(s.enabledPacks).find((j) => j.id === child.jobId) : undefined;
  delete np.jobTitle;
  if (known) {
    np.jobId = known.id;
    np.jobLevel = heirRung(child, known, age);
    np.jobTitle = titleFor(known, np.jobLevel, s.lang);
  } else if (child.jobId === undefined && age >= 20 && rng.chance(0.75)) {
    // a graduate works in a graduate job when there is one (no doctors down the mine)
    const options = heirJobPool(s, np.education, child.stats.smarts, child.gender);
    if (options.length) {
      const job = rng.pick(options);
      np.jobId = job.id;
      np.jobLevel = heirLevel(job.titles.length, age);
      np.jobTitle = titleFor(job, np.jobLevel, s.lang);
    }
  }
  if (np.jobId) np.lastSalary = salaryFor(allJobs(s.enabledPacks).find((j) => j.id === np.jobId)!, np.jobLevel, wageFactor);
  // family links
  const prevAsParent = prev.gender === 'female' ? 'mother' : 'father';
  const other = prev.relations.find((r) => r.kind === 'spouse' || r.kind === 'partner');
  const op = other ? s.people[other.personId] : undefined;
  if (opt.kind === 'child') {
    np.relations.push({ personId: prev.id, kind: prevAsParent, closeness: 80, sinceYear: child.birthYear });
    // the other biological parent stays the heir's mother or father (alive, divorced or dead); a later spouse of the
    // old player is a step-parent (playtest 2: the stepmother became "annen" and the real mother vanished).
    // Older saves did not record the other parent: the current partner counts as the parent, as before.
    const bio = child.coParentId ? s.people[child.coParentId] : op;
    if (bio && bio.id !== prev.id) np.relations.push({ personId: bio.id, kind: bio.gender === 'female' ? 'mother' : 'father', closeness: bio.deathYear === undefined ? 75 : 60, sinceYear: child.birthYear });
    const current = prev.relations.find((r) => (r.kind === 'spouse' || r.kind === 'partner') && s.people[r.personId] && s.people[r.personId].deathYear === undefined);
    const step = current ? s.people[current.personId] : undefined;
    if (step && step.id !== bio?.id && step.id !== prev.id)
      np.relations.push({ personId: step.id, kind: step.gender === 'female' ? 'mother' : 'father', closeness: 55, sinceYear: Math.max(child.birthYear, current!.sinceYear), step: true });
    for (const k of kids) if (k.id !== child.id) np.relations.push({ personId: k.id, kind: 'sibling', closeness: rng.int(40, 85), sinceYear: k.birthYear });
    // econ v2: a grandparent who handed the family over earlier and is still alive keeps their savings for their
    // children; the old player cannot inherit them now, so their part comes down to the heir (before, it was lost)
    for (const r of prev.relations) {
      const gp = s.people[r.personId];
      if ((r.kind === 'mother' || r.kind === 'father') && !r.step && gp && gp.deathYear === undefined && gp.estate !== undefined)
        np.relations.push({ personId: gp.id, kind: 'grandparent', closeness: 60, sinceYear: child.birthYear, side: prev.gender === 'female' ? 'mother' : 'father' });
    }
  } else if (opt.kind === 'nibling') {
    // a niece or nephew: their own parent (the old player's brother or sister), brothers and sisters, and the old
    // player's parents, who are their grandparents too
    const parent = opt.parent!;
    np.relations.push({ personId: parent.id, kind: parent.gender === 'female' ? 'mother' : 'father', closeness: rng.int(60, 90), sinceYear: child.birthYear });
    for (const r of prev.relations)
      if ((r.kind === 'mother' || r.kind === 'father') && !r.step && s.people[r.personId])
        np.relations.push({ personId: r.personId, kind: 'grandparent', closeness: 70, sinceYear: child.birthYear, side: parent.gender === 'female' ? 'mother' : 'father' });
    for (const id of parent.childIds ?? []) {
      const sib = s.people[id];
      if (sib && id !== child.id && sib.deathYear === undefined) np.relations.push({ personId: id, kind: 'sibling', closeness: rng.int(40, 85), sinceYear: sib.birthYear });
    }
  } else {
    const parent = opt.parent!;
    np.relations.push({ personId: parent.id, kind: parent.gender === 'female' ? 'mother' : 'father', closeness: rng.int(60, 90), sinceYear: child.birthYear });
    const side = parent.gender === 'female' ? 'mother' : 'father';
    np.relations.push({ personId: prev.id, kind: 'grandparent', closeness: 80, sinceYear: child.birthYear, side });
    if (op) np.relations.push({ personId: op.id, kind: 'grandparent', closeness: 70, sinceYear: child.birthYear, side });
    for (const id of parent.childIds ?? []) {
      const sib = s.people[id];
      if (sib && id !== child.id && sib.deathYear === undefined) np.relations.push({ personId: id, kind: 'sibling', closeness: rng.int(40, 85), sinceYear: sib.birthYear });
    }
  }

  s.player = np;
  const c2 = makeCtx(s);
  // the heir's own children: the grandchildren the old player already knew, then any the counter has without a record
  for (const id of ownKids) {
    const k = s.people[id];
    if (k && k.deathYear === undefined) c2.h.addRelation(k, 'child', rng.int(60, 95));
  }
  for (let i = ownKids.length; i < kidCount; i++) {
    c2.h.addRelation(c2.h.newPerson({ age: rng.int(0, Math.max(0, age - 22)), lastName: child.lastName }), 'child', rng.int(60, 95));
  }
  // playtest round 2 (P1): the spouse the log named ("Your son Kuzey married Hilal") is the one the heir lives with. A
  // random spouse is drawn only when the family never heard of a wedding (older saves, or the wedding flag without a
  // name), and an heir the log never married stays single unless they already have children.
  const settled = !!prev.flags[KID_WED_FLAG + child.id];
  const knownPartner = child.partnerName;
  const drawSpouse = knownPartner ? true : settled ? age >= 26 || kidCount > 0 : kidCount > 0 && rng.chance(0.6);
  if (drawSpouse) {
    const spouse = c2.h.newPerson({ gender: child.gender === 'female' ? 'male' : 'female', age: age + rng.int(-4, 4) });
    if (knownPartner) spouse.firstName = knownPartner;
    c2.h.addRelation(spouse, knownPartner && child.partnerKind === 'partner' ? 'partner' : 'spouse', rng.int(55, 90));
    // married years ago, not this morning: a wedding in their twenties, before the eldest child (playtest 2:
    // a 40-year-old celebrating a "1st anniversary")
    const rel = np.relations[np.relations.length - 1];
    const eldest = Math.min(s.year, ...np.relations.filter((r) => r.kind === 'child').map((r) => s.people[r.personId]?.birthYear ?? s.year));
    const wedding = Math.min(child.birthYear + rng.int(23, 30), eldest - 1, s.year - 1);
    rel.sinceYear = Math.max(child.birthYear + 18, wedding);
    // the wedding the family saw happened in a known year
    const seen = prev.flags[KID_WED_FLAG + child.id];
    if (typeof seen === 'number' && seen <= s.year) rel.sinceYear = seen;
    for (const r of np.relations) if (r.kind === 'child' && s.people[r.personId] && !s.people[r.personId].coParentId) s.people[r.personId].coParentId = spouse.id;
  }
  // the family's story goes with the family: events an ancestor lived through do not start over, and what the family
  // owns and has settled (the seat, the feud, the flat, the plot) stays flagged. The pack hooks below add their own.
  carryFamilyStory(prev, np, eventsFor(s.enabledPacks), age, s.year);
  // the settlement is on the heir before the packs' hooks run (play test 2026-12-15 item 2: the business hand-over line
  // names the heir's own savings, which are added below); `actual` is filled in at the end
  np.inheritance = st;
  for (const pack of enabledPacks(s.enabledPacks)) {
    const line = pack.onInherit?.(prev, np, s);
    if (line) c2.h.log(line, 'big');
  }
  const transferredCash = np.money; // net cash share, including liquidations and trusts settled by the estate hooks
  // the heirlooms go to whoever carries on, whatever the will said
  const lastLife = s.dynasty.lives[s.dynasty.lives.length - 1];
  if (lastLife && s.dynasty.heirlooms.length) {
    lastLife.heirloomNote =
      s.lang === 'tr' ? `${s.dynasty.heirlooms[0].name}, ${dat(child.firstName)}` : `${s.dynasty.heirlooms[0].name} to ${child.firstName}`;
    lastLife.heirloomItem = s.dynasty.heirlooms[0].name;
    lastLife.heirName = child.firstName;
  }
  if (lastLife && !handedOver) lastLife.finalWords = wordsForHeir(lastLife.finalWords, child.firstName, prev.countryId);
  for (const item of s.dynasty.heirlooms) {
    item.generations++;
    item.story.push(
      s.lang === 'tr'
        ? `${prev.firstName}, ${s.year} yılında onu ${dat(child.firstName)} bıraktı.`
        : `Passed from ${prev.firstName} to ${child.firstName} in ${s.year}.`,
    );
  }
  // the generation number follows the family tree: a grandchild is two steps down, a niece or nephew one
  // (playtest 3: a biological third generation was told "Gen 2 begins with you")
  s.dynasty.generation += opt.kind === 'grandchild' ? 2 : 1;
  s.dead = null;
  s.pending = null;
  const f = prev.gender === 'female';
  // Turkish names the side of the family: anneanne/babaanne, teyze/hala/dayı/amca
  const sideFemale = opt.parent?.gender === 'female';
  const who =
    opt.kind === 'child'
      ? { en: f ? 'mother' : 'father', tr: f ? 'Annen' : 'Baban' }
      : opt.kind === 'grandchild'
        ? { en: f ? 'grandmother' : 'grandfather', tr: f ? (sideFemale ? 'Anneannen' : 'Babaannen') : 'Deden' }
        : { en: f ? 'aunt' : 'uncle', tr: capTr(auntWordTr(prev.gender, opt.parent?.gender ?? 'female')) + 'n' };
  const gk = opt.kind === 'grandchild';
  const pn = prev.firstName;
  const gen = s.dynasty.generation;
  const fam = s.dynasty.familyName;
  // one brother or sister is named; several are "your brothers and sisters" (review 5 §3.9: "split between 2
  // siblings" and "your brothers and sisters shared the savings" for a single sister)
  const sibs = opt.kind === 'child' ? kids.filter((k) => k.id !== child.id) : [];
  const one = sibs.length === 1 ? sibs[0] : undefined;
  const oneF = one?.gender === 'female';
  const oneTr = one ? (one.birthYear < child.birthYear ? (oneF ? 'ablan' : 'ağabeyin') : oneF ? 'kız kardeşin' : 'erkek kardeşin') : '';
  const sibEn = one ? `your ${oneF ? 'sister' : 'brother'} ${one.firstName}` : 'your brothers and sisters';
  const sibTr = one ? `${oneTr} ${one.firstName}` : 'kardeşlerin';
  const fmt = (n: number) => c2.h.fmt(n);
  const hl = s.dynasty.heirlooms.length > 0;
  // the cash named below is what is left once the tax on the property is paid from it (#54); the property line says how much
  const taxed = (st.packCash ?? 0) < 0;
  // a family trust comes on top of the equal part: it is in that cash, not in what brothers and sisters got
  const [inclEn, inclTr] = st.extra ? [' (the family trust included)', ' (aile vakfı dahil)'] : ['', ''];
  const [afterEn, afterTr] = taxed ? [' once the tax on the property was paid', ' (mülk vergisi ödendikten sonra)'] : ['', ''];
  if (handedOver) {
    c2.h.log(
      c2.t(
        `Your ${who.en}, ${prev.firstName}, handed the family over to you. Gen ${gen} of the ${fam} family begins with you.`,
        `${who.tr} ${prev.firstName} bayrağı sana devretti. ${fam} ailesinin ${gen}. kuşağı seninle başlıyor.`,
      ),
      'big',
    );
    if (st.cashShare > 0)
      c2.h.log(
        splitWays > 1
          ? c2.t(`${pn} shared out half of the family savings between the heirs. Your part in cash: ${fmt(st.cashShare)}${inclEn}${afterEn}.`, `${pn} aile birikiminin yarısını mirasçılar arasında paylaştırdı. Sana nakit olarak düşen: ${fmt(st.cashShare)}${inclTr}${afterTr}.`)
          : c2.t(`${prev.firstName} gave you half of the family savings: ${fmt(st.cashShare)}${inclEn}${afterEn}.`, `${prev.firstName} aile birikiminin yarısını sana verdi: ${fmt(st.cashShare)}${inclTr}${afterTr}.`),
      );
    if (tax > 0) c2.h.log(c2.t(`The tax office took its cut of the gift: ${fmt(tax)}.`, `Vergi dairesi bu bağıştan payını aldı: ${fmt(tax)} intikal vergisi.`));
    if (st.kept > 0)
      c2.h.log(
        c2.t(
          `${pn} keeps ${fmt(st.kept)} to live on. Whatever is left of it is shared between the children at ${f ? 'her' : 'his'} death.`,
          `${pn} geçinmek için ${fmt(st.kept)} ayırdı. Ondan kalan, öldüğünde çocuklar arasında paylaşılacak.`,
        ),
      );
    if (hl) c2.h.log(c2.t('The family heirlooms are yours to keep now.', 'Aile yadigârları artık sende.'));
  } else {
    c2.h.log(
      opt.kind === 'nibling'
        ? c2.t(
            `You lost your ${who.en}, ${pn}. With no children left to carry on, ${f ? 'she' : 'he'} left the family to you. Gen ${gen} of the ${fam} family begins with you.`,
            `${who.tr} ${acc(pn)} kaybettin. Geride çocuğu kalmamıştı; aileyi sana bıraktı. ${fam} ailesinin ${gen}. kuşağı seninle başlıyor.`,
          )
        : c2.t(
            `You lost your ${who.en}, ${pn}. Gen ${gen} of the ${fam} family begins with you.`,
            `${who.tr} ${acc(pn)} kaybettin. ${fam} ailesinin ${gen}. kuşağı seninle başlıyor.`,
          ),
      'big',
    );
    if (tax > 0 || splitWays > 1) {
      const tx = fmt(tax);
      c2.h.log(
        tax > 0 && splitWays > 1
          ? gk
            ? c2.t(`The estate was settled: ${tx} in inheritance tax, and the rest split between ${pn}'s children and you.`, `Miras paylaştırıldı: ${tx} veraset vergisi ödendi, kalanı ${gen_(pn)} çocuklarıyla senin aranda bölündü.`)
            : one
              ? c2.t(`The estate was settled: ${tx} in inheritance tax, and the rest split between you and ${sibEn}.`, `Miras paylaştırıldı: ${tx} veraset vergisi ödendi, kalanı seninle ${sibTr} arasında bölündü.`)
              : c2.t(`The estate was settled: ${tx} in inheritance tax, and the rest split between ${splitWays} children.`, `Miras paylaştırıldı: ${tx} veraset vergisi ödendi, kalanı ${splitWays} kardeş arasında bölündü.`)
          : tax > 0
            ? c2.t(`The estate was settled. The tax office took ${tx} in inheritance tax.`, `Miras işlemleri bitti. Vergi dairesi ${tx} veraset vergisi aldı.`)
            : gk
              ? c2.t(`The estate was split between ${pn}'s children and you.`, `Miras, ${gen_(pn)} çocuklarıyla senin aranda bölündü.`)
              : one
                ? c2.t(`The estate was split between you and ${sibEn}.`, `Miras, seninle ${sibTr} arasında bölündü.`)
                : c2.t(`The estate was split between ${splitWays} children.`, `Miras ${splitWays} kardeş arasında bölündü.`),
      );
    }
    const home = st.homeTo === 'heir';
    if (st.cashShare > 0)
      c2.h.log(
        c2.t(
          `You inherited ${fmt(st.cashShare)}${inclEn}${taxed ? ' in cash after the tax on the property' : ''}${home ? (hl ? ', the family home and the heirlooms' : ' and the family home') : hl ? ' and the family heirlooms' : ''}.`,
          `Sana ${taxed ? 'mülk vergisinden sonra ' : ''}${fmt(st.cashShare)}${inclTr}${home ? (hl ? ', aile evi ve yadigârlar' : ' ve aile evi') : hl ? ' ve aile yadigârları' : ''} miras kaldı.`,
        ),
      );
    else if (home)
      c2.h.log(c2.t(`The family home${hl ? ' and the heirlooms' : ''} came to you.`, `Aile evi${hl ? ' ve yadigârlar' : ''} sana kaldı.`));
  }
  // econ v2: the brothers' and sisters' parts, by name (before, they were never shown)
  const parts = st.siblings.filter((x) => x.amount > 0);
  if (parts.length) {
    const names = parts.map((x) => x.name);
    const [exEn, exTr] = st.extra ? [' (the family trust aside)', ' (aile vakfı hariç)'] : ['', ''];
    const list = (and: string) => (names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} ${and} ${names[names.length - 1]}`);
    c2.h.log(
      gk
        ? c2.t(`${pn}'s children each got a part of ${fmt(st.fairShare)}, the same as yours${exEn}: ${list('and')}.`, `${gen_(pn)} çocuklarının her biri seninkiyle aynı${exTr}, ${fmt(st.fairShare)} pay aldı: ${list('ve')}.`)
        : one
          ? c2.t(`${sibEn[0].toUpperCase()}${sibEn.slice(1)} got the same part as you${exEn}: ${fmt(st.fairShare)}.`, `${capTr(sibTr)} da seninle aynı payı aldı${exTr}: ${fmt(st.fairShare)}.`)
          : c2.t(`Your brothers and sisters each got the same part as you${exEn}, ${fmt(st.fairShare)}: ${list('and')}.`, `Kardeşlerinin her biri seninle aynı payı aldı${exTr}, ${fmt(st.fairShare)}: ${list('ve')}.`),
    );
  }
  if (st.homeTo === 'sold')
    c2.h.log(
      c2.t(
        `The family home was sold so that everyone could have their part. After its loan it brought ${fmt(st.homeEquity)}.`,
        `Herkes payını alabilsin diye aile evi satıldı. Kredisi kapandıktan sonra ${fmt(st.homeEquity)} getirdi.`,
      ),
      'big',
    );
  if (st.buyoutOwn > 0)
    c2.h.log(
      c2.t(
        `To keep ${st.homeTo === 'heir' ? 'the family home' : 'what came to you'} whole, you paid ${fmt(st.buyoutOwn)} of their parts from your own savings.`,
        `${st.homeTo === 'heir' ? 'Aile evini' : 'Sana kalanları'} bölmemek için payların ${fmt(st.buyoutOwn)} kadarını kendi birikiminden ödedin.`,
      ),
    );
  if (st.buyoutLoan > 0 && np.home.loan)
    c2.h.log(
      c2.t(
        `For the rest you took a loan of ${fmt(st.buyoutLoan)} on the home: ${fmt(np.home.loan.payment)} a year for ${np.home.loan.yearsLeft} years, together with anything still owed on it.`,
        `Kalanı için eve ${fmt(st.buyoutLoan)} kredi çektin: evin eski borcuyla birlikte ${np.home.loan.yearsLeft} yıl boyunca yılda ${fmt(np.home.loan.payment)}.`,
      ),
      'big',
    );
  if (st.familyDebt > 0)
    c2.h.log(
      c2.t(
        `You still owe your brothers and sisters ${fmt(st.familyDebt)} of their part. It is a family debt now, to pay back as you can.`,
        `Kardeşlerine paylarından ${fmt(st.familyDebt)} borçlu kaldın. Bu artık bir aile borcu; gücün yettikçe ödeyeceksin.`,
      ),
      'big',
    );
  if (own !== 0) {
    np.money += own;
    c2.h.log(
      own > 0
        ? c2.t(`You also had savings of your own put by: ${fmt(own)}.`, `Kenarda kendi birikimin de vardı: ${fmt(own)}.`)
        : c2.t(`You came to it with a debt of your own: ${fmt(-own)}.`, `Sen de kendi borcunla geldin: ${fmt(-own)}.`),
    );
  }
  np.money -= st.buyoutOwn + st.familyDebt + st.clawback;
  const owed = Math.max(0, -st.cash);
  const lost = st.writtenOff - (st.guaranteeOff ?? 0); // of the parent's own debt, not a company's
  if (st.debt > 0 && handedOver) {
    // the old player is alive: never "died owing" (the TR line told a living mother she had died in debt)
    c2.h.log(
      c2.t(
        `${prev.firstName} handed the family over with a debt of ${fmt(st.debt)}. It came with everything else, and it is yours to pay now.`,
        `${prev.firstName} bayrağı ${fmt(st.debt)} borçla devretti. Borç da her şeyle birlikte sana geçti; artık onu sen ödeyeceksin.`,
      ),
      'big',
    );
  } else if (owed > 0) {
    const pron = prev.gender === 'female' ? 'her' : 'him';
    c2.h.log(
      lost >= owed
        ? c2.t(
            `${prev.firstName} died owing ${fmt(owed)}. There was nothing in the estate to pay it with, so the debt died with ${pron}. You owe nothing.`,
            `${prev.firstName} ${fmt(owed)} borçla öldü. Mirasta bunu ödeyecek bir şey yoktu; borç onunla birlikte kapandı. Sana bir borç kalmadı.`,
          )
        : lost > 0
        ? c2.t(
            `${prev.firstName} died owing ${fmt(owed)}. The estate covers ${fmt(owed - lost)} of it, and that is now yours to pay; the rest died with ${pron}.`,
            `${prev.firstName} ${fmt(owed)} borçla öldü. Bunun ${fmt(owed - lost)} kadarını miras karşılıyor ve onu artık sen ödeyeceksin; gerisi onunla birlikte gitti.`,
          )
        : c2.t(
            `${prev.firstName} died owing ${fmt(owed)}. The debt came with the estate, and it is yours to pay now.`,
            `${prev.firstName} ${fmt(owed)} borçla öldü. Borç mirasla birlikte geldi; artık onu sen ödeyeceksin.`,
          ),
      'big',
    );
  }
  if (st.clawback > 0)
    c2.h.log(
      c2.t(
        `The creditors took back ${fmt(st.clawback)} of what ${pn} had given you in the last ${CLAWBACK_YEARS} years.`,
        `Alacaklılar, ${gen_(pn)} son ${CLAWBACK_YEARS} yılda sana verdiklerinden ${fmt(st.clawback)} geri aldı.`,
      ),
      'big',
    );
  if (np.home.loan && !st.buyoutLoan) {
    const [owedEn, owedTr] = loanAmounts(np.home.loan, fmt);
    c2.h.log(
      c2.t(
        `The home came with its mortgage: ${owedEn}. The instalment is ${fmt(np.home.loan.payment)} a year.`,
        `Ev, kredisiyle birlikte geldi: ${owedTr}. Yıllık taksit ${fmt(np.home.loan.payment)}.`,
      ),
    );
  }
  // a sold home leaves the heir renting a flat (the house tier and story stay with the house that was sold)
  if (sold) np.ext = { ...(np.ext ?? {}), house: { tier: 'flat' } };
  // econ v2: the settlement as it ended, on the new life and on the old life's record (the sims and the album read it)
  st.actual = Math.round(np.money + homeEquity(np.home) + packNetWorth(s));
  np.inheritance = st;
  if (lastLife && lastLife.personId === prev.id) lastLife.settlement = st;
  c2.h.log(
    c2.t(
      `The settlement in short: ${pn} left a net worth of ${fmt(st.parentNetWorth)}. Your part ${fmt(st.heirPart)}, your own savings ${fmt(own)}; you start with a net worth of ${fmt(st.actual)}.`,
      `Kısaca devir: ${pn} ${fmt(st.parentNetWorth)} net servet bıraktı. Senin payın ${fmt(st.heirPart)}, kendi birikimin ${fmt(own)}; ${fmt(st.actual)} net servetle başlıyorsun.`,
    ),
  );
  assignGoals(s, c2.rng);
  // the cash that actually passed: the estate's cash (with what the pack hooks added or took) less the debt it carried
  startHeirCashYear(s, own, transferredCash + st.debt, st.debt + st.familyDebt + st.clawback, !!handedOver, st.buyoutOwn);
  // a family matter the heir takes over (family-loan pilot): one summary of what came to them, why, and what now
  for (const pack of enabledPacks(s.enabledPacks)) {
    const id = pack.afterInherit?.(s);
    const def = id ? findEvent(id)?.def : undefined;
    if (def && openEvent(s, def)) break;
  }
}

// ---------------------------------------------------------------- quiet years

type Line = [string, string];
/** One short line for a year in which nothing else happened, by life stage. Each fits every age in its bucket. */
const QUIET: { max: number; lines: Line[] }[] = [
  {
    max: 2,
    lines: [
      ['You discovered your feet. Big year.', 'Ayaklarını keşfettin. Büyük bir yıldı.'],
      ['You said a word. Everyone argued about which word it was.', 'Bir kelime söyledin. Hangi kelime olduğu hâlâ tartışılıyor.'],
      ['You took three steps, then sat down to think about it.', 'Üç adım attın, sonra oturup bunu bir düşündün.'],
      ['You threw a spoon on the floor about four hundred times. Science.', 'Kaşığı aşağı yukarı dört yüz kez yere attın. Bilim bu.'],
      ['You slept through the night once. Nobody believed it.', 'Bir gece deliksiz uyudun. Kimse inanmadı.'],
      ['You put the remote control in your mouth. It was confiscated.', 'Kumandayı ağzına soktun. El konuldu.'],
      ['You laughed at a sneeze for a full minute.', 'Bir hapşırığa tam bir dakika güldün.'],
      ['A new tooth. You bit everything to test it.', 'Yeni bir diş çıktı. Denemek için her şeyi ısırdın.'],
    ],
  },
  {
    max: 5,
    lines: [
      ['You asked "why?" about four hundred times a day.', 'Günde aşağı yukarı dört yüz kez "Neden?" diye sordun.'],
      ['You drew on the wall. You said it was a horse.', 'Duvara resim çizdin. At olduğunu söyledin.'],
      ['You refused to wear anything but your rain boots.', 'Yağmur çizmelerinden başka bir şey giymeyi reddettin.'],
      ['You built a tower of blocks and knocked it down. Again. And again.', 'Küplerden kule yapıp yıktın. Sonra yine. Sonra yine.'],
      ['You had an imaginary friend called Mr. Pickle.', 'Turşu Bey adında hayali bir arkadaşın vardı.'],
      ['You learned to count to ten. Eleven is still a mystery.', 'Ona kadar saymayı öğrendin. On bir hâlâ bir sır.'],
      ['You hid under the table during every thunderstorm.', 'Her gök gürültüsünde masanın altına saklandın.'],
      ['You insisted on pouring your own juice. The floor got most of it.', 'Meyve suyunu kendin koymakta ısrar ettin. Çoğunu yer içti.'],
    ],
  },
  {
    max: 12,
    lines: [
      ['You collected stickers as if it were a job.', 'Çıkartma biriktirmeyi iş gibi yaptın.'],
      ['You lost a tooth and negotiated a better rate for it.', 'Bir dişin düştü, karşılığı için sıkı bir pazarlık yaptın.'],
      ['You learned to ride a bike. Your knees paid for it.', 'Bisiklete binmeyi öğrendin. Bedelini dizlerin ödedi.'],
      ['You read under the covers with a torch until far too late.', 'Yorganın altında el feneriyle geç saatlere kadar kitap okudun.'],
      ['You and a classmate started a club. It had rules and a password, but no activities.', 'Bir sınıf arkadaşınla kulüp kurdunuz. Kuralları ve şifresi vardı, etkinliği yoktu.'],
      ['You were sure something lived under your bed.', 'Yatağının altında bir şey yaşadığından emindin.'],
      ['You spent the summer building a den out of cardboard.', 'Yazı kartondan bir kulübe yaparak geçirdin.'],
      ['You memorised every flag in the world, then forgot half of them.', 'Dünyadaki bütün bayrakları ezberledin, sonra yarısını unuttun.'],
    ],
  },
  {
    max: 17,
    lines: [
      ['You spent most of the year with headphones on.', 'Yılın çoğunu kulaklık takarak geçirdin.'],
      ['You changed your hairstyle three times. The first one was best.', 'Saç modelini üç kez değiştirdin. En iyisi ilkiydi.'],
      ['You stayed up far too late talking to friends about nothing.', 'Arkadaşlarınla hiçbir şey hakkında sabaha kadar konuştun.'],
      ['You decided you were going to be famous. Details to follow.', 'Ünlü olmaya karar verdin. Ayrıntılar sonra.'],
      ['You grew five centimetres and none of your trousers fit.', 'Beş santim uzadın, hiçbir pantolonun olmuyor.'],
      ['You wrote very serious poems and hid them.', 'Çok ciddi şiirler yazıp sakladın.'],
      ['You discovered an old band and made it your whole personality.', 'Eski bir grup keşfettin; artık bütün kimliğin o grup.'],
      ['You slept until noon every weekend. Growing, apparently.', 'Her hafta sonu öğlene kadar uyudun. Büyüme çağı, diyorlar.'],
    ],
  },
  {
    max: 29,
    lines: [
      ['You learned to cook exactly three dishes and took turns with them.', 'Tam üç yemek yapmayı öğrendin, sırayla pişirip durdun.'],
      ['You kept a houseplant alive for a whole year. Personal best.', 'Bir saksı çiçeğini koca bir yıl yaşattın. Bu evde bir ilk.'],
      ['You went to bed too late every night, on purpose.', 'Her gece bile bile geç yattın.'],
      ['You bought a second-hand sofa and carried it up four flights of stairs.', 'İkinci el bir kanepe alıp dört kat merdivenden taşıdın.'],
      ['You started a hobby with great enthusiasm, then quietly stopped.', 'Büyük bir hevesle bir hobiye başladın, sonra sessizce bıraktın.'],
      ['You went to a lot of birthday parties and remember most of them.', 'Bir sürü doğum günü partisine gittin, çoğunu hatırlıyorsun.'],
      ['You watched a whole TV series in one weekend.', 'Koca bir diziyi bir hafta sonunda bitirdin.'],
      ['A quiet year. You finally learned to iron a shirt.', 'Sakin bir yıl. Sonunda gömlek ütülemeyi öğrendin.'],
    ],
  },
  {
    max: 49,
    lines: [
      ['A quiet year. You fixed the wobbly table with a folded coaster.', 'Sakin bir yıl. Sallanan masayı katlanmış bir bardak altlığıyla düzelttin.'],
      ['You started going to bed at ten and liked it.', 'Saat onda yatmaya başladın ve bundan hoşlandın.'],
      ['You bought a really good kitchen knife. It changed everything.', 'Çok iyi bir mutfak bıçağı aldın. Her şey değişti.'],
      ['The year went by in a blur of errands and small wins.', 'Yıl, ayak işleri ve küçük zaferler arasında su gibi geçti.'],
      ['You finally learned the names of all your neighbours.', 'Sonunda bütün komşularının adını öğrendin.'],
      ['You found a grey hair and pretended you had not.', 'Bir beyaz saç buldun ve görmemiş gibi yaptın.'],
      ['You got strangely good at one card game.', 'Nedense bir kâğıt oyununda çok iyi oldun.'],
      ['You cleared out a drawer of cables for things you no longer own.', 'Artık sahip olmadığın şeylerin kablolarıyla dolu bir çekmeceyi boşalttın.'],
    ],
  },
  {
    max: 64,
    lines: [
      ['You started making a little noise every time you sat down.', 'Her oturuşunda ufak bir ses çıkarmaya başladın.'],
      ['You got reading glasses and found out what the small print says.', 'Okuma gözlüğü aldın ve küçük yazılarda ne yazdığını nihayet öğrendin.'],
      ['You took up walking. Mostly to the bakery.', 'Yürüyüşe başladın. Çoğunlukla fırına kadar.'],
      ['A quiet year. You sorted the spice rack alphabetically.', 'Sakin bir yıl. Baharat rafını alfabetik sıraya dizdin.'],
      ['You told the same story twice at one dinner. Nobody stopped you.', 'Aynı yemekte aynı hikâyeyi iki kez anlattın. Kimse durdurmadı.'],
      ['You found an old photo of yourself and did not recognise the haircut.', 'Eski bir fotoğrafını buldun ve o saç modelini tanıyamadın.'],
      ['You realised you now have opinions about the weather forecast.', 'Hava durumu hakkında artık fikirlerin olduğunu fark ettin.'],
      ['You fixed something yourself instead of calling someone. It held.', 'Birini çağırmak yerine bir şeyi kendin tamir ettin. Dayandı.'],
    ],
  },
  {
    max: 79,
    lines: [
      ['A quiet year. You watched the seasons change from your favourite chair.', 'Sakin bir yıl. Mevsimlerin değişmesini en sevdiğin koltuktan izledin.'],
      ['You started every phone call with a weather report.', 'Her telefon konuşmasına hava durumuyla başladın.'],
      ['You did the crossword every morning. In pen.', 'Her sabah bulmaca çözdün. Tükenmez kalemle.'],
      ['You learned to send voice messages. Long ones.', 'Sesli mesaj göndermeyi öğrendin. Uzun uzun.'],
      ['You kept a list of birthdays and never missed one.', 'Doğum günlerinin listesini tuttun, hiçbirini kaçırmadın.'],
      ['You napped after lunch and called it resting your eyes.', 'Öğleden sonra kestirdin ve buna "gözlerimi dinlendiriyorum" dedin.'],
      ['You went to the market every week and knew every stallholder by name.', 'Her hafta pazara gittin, bütün tezgâhçıları adıyla tanıdın.'],
      ['You sorted old photos into albums and labelled every one.', 'Eski fotoğrafları albümlere yerleştirip hepsinin altına not düştün.'],
    ],
  },
  {
    max: 200,
    lines: [
      ['A quiet year. Slow mornings, long afternoons.', 'Sakin bir yıl. Ağır sabahlar, uzun öğleden sonralar.'],
      ['You told the old stories again. Some of them even happened.', 'Eski hikâyeleri yine anlattın. Bazıları gerçekten yaşanmıştı bile.'],
      ['You have now outlived three televisions and a fridge.', 'Bugüne kadar üç televizyon ve bir buzdolabı eskittin.'],
      ['You sat by the window and watched the street for hours.', 'Pencerenin önüne oturup saatlerce sokağı izledin.'],
      ['You decided you were too old to pretend to like things.', 'Bir şeyleri seviyormuş gibi yapmak için fazla yaşlı olduğuna karar verdin.'],
      ['Every visitor left with food, whether they wanted it or not.', 'Her misafir, istese de istemese de elinde yemekle gitti.'],
      ['You kept the radio on all day, mostly for company.', 'Radyo bütün gün açık kaldı, çoğunlukla sana arkadaşlık etsin diye.'],
      ['You remembered a song from your childhood, word for word.', 'Çocukluğundan bir şarkıyı kelimesi kelimesine hatırladın.'],
    ],
  },
];
const QUIET_JAIL: Line[] = [
  ['Another year inside. You counted the bricks again.', 'İçeride bir yıl daha. Tuğlaları yine saydın.'],
  ['You learned to make almost anything out of instant noodles.', 'Hazır erişteden neredeyse her şeyi yapmayı öğrendin.'],
  ['A quiet year on the block. Quiet is good in here.', 'Koğuşta sakin bir yıl. Burada sakin iyidir.'],
  ['You read every book in the prison library. Twice.', 'Cezaevi kütüphanesindeki bütün kitapları okudun. İki kez.'],
  ['You wrote letters you never sent.', 'Hiç göndermediğin mektuplar yazdın.'],
  ['You marked the days on the wall. That is a lot of marks.', 'Günleri duvara çentik atarak saydın. Çok çentik oldu.'],
];

/** A quiet year in or just after the year a child or partner died: no jokes (playtest 3 §2.4). `{n}` name, `{g}` Turkish genitive. */
const QUIET_GRIEF: Line[] = [
  ['A quiet year, the first without {n}. Some days were almost ordinary.', '{n} olmadan geçirdiğin ilk yıl. Bazı günler neredeyse sıradandı.'],
  ["{n}'s number is still in your phone. You cannot bring yourself to delete it.", '{g} numarası hâlâ telefonunda kayıtlı. Silmeye elin varmıyor.'],
  ["On {n}'s birthday you baked a cake anyway, and the whole family came.", '{g} doğum gününde yine de pasta yaptın; bütün aile geldi.'],
  ["You visited {n}'s grave every week and told the news, the small things first.", 'Her hafta {g} mezarına gidip olan biteni anlattın; önce küçük şeyleri.'],
];

/** Logs one short life-stage line in a year where nothing else was written. One rng call; recent lines are skipped deterministically. */
export function quietYear(c: Ctx): void {
  const { p, age } = c;
  const lossId = (p.ext?.engine as EngineExt | undefined)?.loss;
  const lostOne = lossId ? c.s.people[lossId] : undefined;
  if (lostOne && p.flags.mourning !== undefined && c.s.year - p.flags.mourning <= 1 && p.jailYears === 0) {
    const i = c.rng.int(0, QUIET_GRIEF.length - 1);
    const [en, tr] = QUIET_GRIEF[i];
    c.h.log(c.t(en.split('{n}').join(lostOne.firstName), tr.split('{g}').join(gen(lostOne.firstName)).split('{n}').join(lostOne.firstName)));
    return;
  }
  const bucket = p.jailYears > 0 ? -1 : QUIET.findIndex((b) => age <= b.max);
  const lines = bucket < 0 ? QUIET_JAIL : QUIET[bucket].lines;
  p.ext = p.ext ?? {};
  const seen = ((p.ext.quiet as Record<string, number[]> | undefined) ??= {});
  const used = (seen[bucket] ??= []);
  if (used.length >= lines.length) used.length = 0;
  let i = c.rng.int(0, lines.length - 1);
  while (used.includes(i)) i = (i + 1) % lines.length;
  used.push(i);
  c.h.log(c.t(lines[i][0], lines[i][1]));
}

// ---------------------------------------------------------------- derived info for the UI

export function playerAge(s: GameState): number {
  return s.year - s.player.birthYear;
}

/**
 * Econ v2 (interface): the gross salary the next year will pay, exactly as the yearly tick computes it (seniority raises
 * and a re-entry pay cut included). The Salary tile showed the rung's base pay, which a long-serving worker never saw
 * on the Bank sheet. No RNG.
 */
export function nextSalaryOf(s: GameState): number {
  const p = s.player;
  // UI fixes (play test 2026-12-15, item 1): the owner of their own trade's shop draws no salary (yearlyTick); the
  // Salary tile showed the rung's pay all the same
  if (ownsJobBusiness(p)) return 0;
  if (!p.jobId || p.jailYears > 0) return salaryOf(s);
  const job = allJobs(s.enabledPacks).find((j) => j.id === p.jobId);
  return job ? Math.round(salaryFor(job, p.jobLevel, getCountry(p.countryId).wageFactor, p.jobYears) * payScar(p, s.year + 1)) : 0;
}

export function salaryOf(s: GameState): number {
  const p = s.player;
  if (!p.jobId) return 0;
  const job = allJobs(s.enabledPacks).find((j) => j.id === p.jobId);
  return job ? salaryFor(job, p.jobLevel, getCountry(p.countryId).wageFactor) : 0;
}

export function lifeStage(age: number): string {
  if (age < 3) return 'Baby';
  if (age < 13) return 'Child';
  if (age < 18) return 'Teen';
  if (age < 65) return 'Adult';
  return 'Elder';
}
