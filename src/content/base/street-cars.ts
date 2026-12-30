import type { ActivityDef, ChoiceDef, Ctx, EventDef } from '../types';
import type { GameState, Player } from '../../engine/types';
import { cap, gen, nm, wage, wth } from './util';
import { rotate, say, sayWith, type Pair } from './lines';
import { inTr } from './events-flavour';
import { getCountry } from '../../engine/world';
import { addPerformance, fmtMoney } from '../../engine/context';
import { annuity, bookYearLine, mortgagePayoff, mortgageRate, NET_PAY } from '../../engine/economy';
import { loanAmounts } from '../../engine/money-story';
import type { Mortgage } from '../../engine/types';
import { locks, when } from '../locks';

// Cars (round 4): a driving test, buying a car by budget, selling it, and the car's life: the first car, breakdowns,
// a small accident, a road trip, a teenager who wants the keys. The car lives in p.ext.car (one car at a time) and
// its value counts toward net worth (streetNetWorth in street.ts). Old saves simply have no car.

export interface Car {
  /** Index into CAR_TIERS. */
  tier: number;
  boughtYear: number;
  price: number;
  /** Resale value now, in local money; drops every year. */
  value: number;
  /** 0..100; low condition means breakdowns. */
  condition: number;
  /** Year the car was built (a used car is older than its purchase). Older saves: derived (carBuilt). */
  madeYear?: number;
  /** An ordinary car past its years: worth only scrap, gives nothing (carsOnYear). */
  scrap?: boolean;
  /** The scrapyard question was asked (carSchedule). */
  scrapAsked?: boolean;
  /**
   * A classic: a sports car that reached CLASSIC_AGE (an icon now, it stops losing value), or the garage pilot's
   * classic coupé (CLASSIC_TIER), bought old. Either one's value only holds while it is looked after.
   */
  classic?: boolean;
  /** Garage pilot (2026-12-14): a car loan, equal yearly instalments with interest included, like a home loan. */
  loan?: Mortgage;
  /** Who in the family drove it before, first owner first (the garage and the heir read it). */
  family?: string[];
  /** Year the car came to this player from the family. */
  inheritedYear?: number;
  /** The heir was asked what to do with the family classic (garage.ts). */
  heirAsked?: boolean;
  /** Fixed id of this car, so an offer made for it never sells another car. Older saves: derived (carUid). */
  uid?: string;
}

// Cars age (Doruk, 2026-12-10): an ordinary car becomes scrap somewhere between 20 and 30 years old; a sports car
// that makes it to 30 becomes a classic that keeps its value and turns heads, a family car worth handing down. While a
// car is in good shape it pays off every year: a nicer car lifts the mood, and getting to work is easier.
/** The sports car tier: the only one that can become a classic. */
export const SPORTS_TIER = 4;
/** Age (years since it was built) at which a sports car becomes a classic. */
export const CLASSIC_AGE = 30;
/** At the switch, a classic is worth at least this share of its first price. */
export const CLASSIC_FLOOR = 0.5;
/** Below this condition a car gives nothing (it spends the year at the mechanic's). */
export const CAR_GOOD = 50;
/** How old a used car is when it is bought, by tier (the cheapest two are used, the classic coupé is old). */
const USED_AGE = [10, 5, 0, 0, 0, 45];
/** Garage pilot: the classic coupé bought from a collector. Never scrap; its value holds only while kept up. */
export const CLASSIC_TIER = 5;

/** Year the car was built (older saves: purchase year minus the tier's used age). */
export const carBuilt = (car: Car) => car.madeYear ?? car.boughtYear - (USED_AGE[car.tier] ?? 0);
export const carAge = (car: Car, year: number) => year - carBuilt(car);
/** The age at which an ordinary car is done: 20–30, fixed per car (no RNG, from the year it was built and its tier). */
export const scrapAge = (car: Car) => 20 + ((carBuilt(car) * 7 + car.tier * 3) % 11);

/** Budget tiers: price in US dollars (scaled by the country's wage factor), English and Turkish names. */
export const CAR_TIERS: { usd: number; en: string; tr: string; trAcc: string }[] = [
  { usd: 3000, en: 'a rusty old hatchback', tr: 'paslı, eski bir hatchback', trAcc: 'paslı, eski hatchback\'ini' },
  { usd: 9000, en: 'a sensible used family car', tr: 'aklı başında, ikinci el bir aile arabası', trAcc: 'ikinci el aile arabanı' },
  { usd: 24000, en: 'a brand-new sedan', tr: 'sıfır kilometre bir sedan', trAcc: 'sedanını' },
  { usd: 38000, en: 'a quiet electric car', tr: 'sessiz bir elektrikli araba', trAcc: 'elektrikli arabanı' },
  { usd: 85000, en: 'a shiny sports car', tr: 'pırıl pırıl bir spor araba', trAcc: 'spor arabanı' },
  { usd: 16000, en: 'a classic coupé', tr: 'klasik bir kupe', trAcc: 'klasik kupeni' },
];

// ------------------------------------------------------------------ garage pilot: running costs and car loans
// Doruk, 2026-12-14 (yol haritası 3): the price is not the whole story. Every car costs something every year
// (insurance, tax, servicing; fuel is part of the household's getting-about costs), a car can be bought on a loan,
// and the garage shows price, value, yearly cost and what is still owed. Amounts are US dollars, scaled by wageFactor.
/** Yearly running cost by tier: insurance, road tax and servicing. The electric car is cheap to run; the classic is driven little. */
export const RUNNING_USD = [800, 1200, 1500, 1000, 3000, 1400];
/** A car loan: this share down, the rest over CAR_LOAN_TERM years at the country's home-loan rate plus CAR_LOAN_EXTRA. */
export const CAR_LOAN_DOWN = 0.25;
export const CAR_LOAN_TERM = 4;
export const CAR_LOAN_EXTRA = 0.04;
/** A bank lends only while the yearly instalment stays within this share of take-home pay. */
export const CAR_LOAN_MAX_SHARE = 0.25;

const factor = (p: Player) => getCountry(p.countryId).wageFactor;
/** This car's yearly running cost in game money (0 for a scrap car standing in the yard). */
export const carRunningCost = (p: Player, car: Car) => (car.scrap ? 0 : Math.round((RUNNING_USD[car.tier] ?? RUNNING_USD[1]) * factor(p)));
export const carLoanRate = (countryId?: string) => mortgageRate(countryId) + CAR_LOAN_EXTRA;
/** A new car loan of `principal`: equal yearly instalments; `balance` is what is still to pay, interest included. */
export function newCarLoan(principal: number, countryId?: string): Mortgage {
  const rate = carLoanRate(countryId);
  const payment = Math.ceil(annuity(principal, rate, CAR_LOAN_TERM));
  return { balance: payment * CAR_LOAN_TERM, payment, yearsLeft: CAR_LOAN_TERM, term: CAR_LOAN_TERM, principal: Math.round(principal), rate };
}
/** What it takes to clear the car's loan today (the remaining instalments discounted at its rate). */
export const carLoanPayoff = (car: Car) => mortgagePayoff(car.loan);
/** What a buyer pays for the car now: its value, less a little for a tired car. */
export const carOffer = (car: Car) => Math.max(0, Math.round(car.value * (0.85 + (car.condition / 100) * 0.15)));
export const carUid = (car: Car) => car.uid ?? `${carBuilt(car)}-${car.tier}-${car.boughtYear}-${car.price}`;
export interface CarLoanQuote { price: number; down: number; principal: number; payment: number; total: number; term: number; ok: boolean }
/** The bank's answer for a loan on a car of this price, for a buyer with this yearly salary (0: no job, no loan). */
// V2.1 P0: `other` is the usable income beside the salary (economy.ts creditIncome), so a practice owner can borrow too
export function carLoanQuote(p: Player, price: number, salary: number, other = 0): CarLoanQuote {
  const down = Math.round(price * CAR_LOAN_DOWN);
  const principal = price - down;
  const loan = newCarLoan(principal, p.countryId);
  // Economy V2: no car loan while a bankruptcy is on the record (flag credit_blocked)
  const income = salary * NET_PAY + Math.max(0, other);
  const ok = income > 0 && !('credit_blocked' in p.flags) && p.money >= down && loan.payment <= CAR_LOAN_MAX_SHARE * income;
  return { price, down, principal, payment: loan.payment, total: down + loan.balance, term: CAR_LOAN_TERM, ok };
}

const KEY = 'car';
export const carOf = (p: Player): Car | undefined => {
  const v = p.ext?.[KEY] as Car | undefined;
  return v && typeof v.tier === 'number' ? v : undefined;
};
export const hasCar = (c: Ctx) => !!carOf(c.p);
export const removeCar = (p: Player) => {
  if (p.ext) delete p.ext[KEY];
};
/**
 * The car leaves the player. A loan does not vanish with it: `settle` pays what is still owed from cash (scrapped,
 * written off); without it the loan goes with the car (an ex who takes the car takes its loan). One place, so a car
 * can never leave twice or leave its debt behind unseen.
 */
export function clearCar(c: Ctx, settle: boolean): number {
  const car = carOf(c.p);
  if (!car) return 0;
  const owed = settle ? carLoanPayoff(car) : 0;
  if (owed > 0) c.h.money(-owed, 'loan');
  removeCar(c.p);
  return owed;
}
/** " The last ₺X of the car loan was paid off too." when a leaving car still had a loan. */
export const loanClosedLine = (c: Ctx, owed: number) =>
  owed > 0 ? c.t(` The ${c.h.fmt(owed)} still owed on the car loan was paid off from your savings.`, ` Araba kredisinden kalan ${c.h.fmt(owed)} de birikiminden kapatıldı.`) : '';
export const hasLicence = (c: Ctx) => c.h.has('license');
/** Has a car and may drive it. An heir can inherit a car without a licence: it can be sold or serviced, not driven. */
const owner = (c: Ctx) => free(c) && hasCar(c) && hasLicence(c);
export const priceOf = (c: Ctx, tier: number) => wage(c, CAR_TIERS[tier].usd);
const free = (c: Ctx) => c.p.jailYears === 0;
const carName = (c: Ctx) => {
  const t = CAR_TIERS[carOf(c.p)?.tier ?? 0];
  return { en: t.en.replace(/^an? /, ''), tr: t.tr.replace(/ bir /, ' ').replace(/^bir /, '') };
};

/** What the player's car is worth to them: its value minus what is still owed on it (0 without one). */
export const carValue = (s: GameState) => {
  const car = carOf(s.player);
  return car ? car.value - carLoanPayoff(car) : 0;
};

// ------------------------------------------------------------------ activities

const TEST_FAIL: Pair[] = [
  ['You failed the driving test at the roundabout. The examiner wrote something long.', 'Ehliyet sınavında göbekte kaldın. Sınav görevlisi uzun bir şey yazdı.'],
  ['You parallel parked beautifully, one metre from the kerb. You failed.', 'Paralel parkı çok güzel yaptın; kaldırıma bir metre mesafeyle. Kaldın.'],
  ['You signalled left and turned right with total confidence. The examiner said nothing for a long time, then "fail".', 'Sola sinyal verip büyük bir özgüvenle sağa döndün. Görevli uzun süre sustu, sonra "Kaldınız" dedi.'],
  ['You stalled the car four times before leaving the car park. Try again next year.', 'Daha otoparktan çıkmadan arabayı dört kez stop ettirdin. Seneye tekrar.'],
];
const TEST_PASS: Pair[] = [
  ['You passed your driving test. The examiner shook your hand like he was surprised too.', 'Ehliyet sınavını geçtin. Görevli senin elini, kendisi de şaşırmış gibi sıktı.'],
  ['You passed first time and celebrated by driving nowhere in particular for an hour.', 'İlk seferde geçtin ve kutlamak için bir saat boyunca amaçsızca araba sürdün.'],
  ['You passed. You now hold a licence with the worst photo ever taken of you.', 'Geçtin. Artık hayatında çekilmiş en kötü fotoğrafının olduğu bir ehliyetin var.'],
];
const DRIVE: ((car: { en: string; tr: string }) => Pair)[] = [
  (k) => [`You took your ${k.en} out with the windows down and the radio too loud. Bliss.`, 'Arabanla camlar açık, radyo son ses yola çıktın. Huzur.'],
  (k) => [`You drove your ${k.en} to the edge of town just to watch the sun go down.`, 'Sırf gün batımını izlemek için arabayla şehrin dışına kadar gittin.'],
  (k) => [`You washed your ${k.en} by hand, then drove it around the block so people would see.`, 'Arabanı elinle yıkadın, sonra herkes görsün diye mahallede bir tur attın.'],
  (k) => [`You took a long night drive in your ${k.en} and sang every song you know the words to.`, 'Gece arabanla uzun bir yola çıktın ve sözlerini bildiğin bütün şarkıları söyledin.'],
  (k) => [`You drove your ${k.en} to a village bakery forty minutes away for one loaf. Worth it.`, 'Arabanla kırk dakika uzaktaki bir köy fırınına, tek bir ekmek için gittin. Dönüş yolunda yarısı bitmişti.'],
];

export const carActivities: ActivityDef[] = [
  {
    id: 'car_licence',
    label: (c) => c.t('Take your driving test', 'Ehliyet sınavına gir'),
    description: (c) => c.t('Needed before you can buy a car', 'Araba almadan önce gerekli'),
    group: 'Money',
    minAge: 17,
    maxAge: 85,
    available: (c) => free(c) && !hasLicence(c),
    onlyWhere: (c) => !hasLicence(c),
    run: (c) => {
      c.h.money(-wage(c, 150));
      if (c.rng.chance(0.5 + c.p.stats.smarts / 300)) {
        c.h.flag('license');
        c.h.stat('happiness', 5);
        return say(c, 'car_licence.pass', TEST_PASS);
      }
      c.h.stat('happiness', -3);
      return say(c, 'car_licence.fail', TEST_FAIL);
    },
  },
  {
    id: 'car_buy',
    label: (c) => c.t('Buy a car', 'Araba al'),
    description: (c) => c.t('From a rusty hatchback to a sports car', 'Paslı bir hatchback\'ten spor arabaya'),
    group: 'Money',
    minAge: 18,
    available: (c) => free(c) && hasLicence(c) && !hasCar(c) && c.p.money >= Math.round(priceOf(c, 0) * CAR_LOAN_DOWN),
    lockReason: locks(when((c) => hasCar(c), 'You already have a car', 'Zaten araban var'), when((c) => !hasLicence(c), 'Needs a driving licence', 'Önce ehliyet al')),
    run: () => ({ event: 'base.car_shop' }),
  },
  {
    id: 'car_drive',
    label: (c) => c.t('Go for a drive', 'Arabayla gezmeye çık'),
    description: (c) => c.t('+Happiness', '+Mutluluk'),
    group: 'Money',
    minAge: 18,
    available: owner,
    lockReason: locks(when((c) => !hasCar(c), 'No car', 'Araban yok'), when((c) => !hasLicence(c), 'Needs a driving licence', 'Önce ehliyet al')),
    run: (c) => {
      const car = carOf(c.p)!;
      c.h.stat('happiness', c.rng.int(2, 5));
      car.condition = Math.max(0, car.condition - 2);
      return sayWith(c, 'car_drive', DRIVE, carName(c));
    },
  },
  {
    id: 'car_service',
    label: (c) => c.t('Take the car to a mechanic', 'Arabayı tamirciye götür'),
    description: (c) => c.t('Fewer breakdowns', 'Daha az arıza'),
    group: 'Money',
    minAge: 18,
    available: (c) => free(c) && hasCar(c) && carOf(c.p)!.condition < 80 && c.p.money >= wage(c, 300),
    // playtest round 3 (Y7): say why, instead of "Not right now"
    lockReason: (c) => (!hasCar(c) ? c.t('No car', 'Araban yok') : carOf(c.p)!.condition >= 80 ? c.t('The car is fine', 'Arabanın bir şeyi yok') : c.t('Not enough money', 'Para yetmiyor')),
    run: (c) => {
      const car = carOf(c.p)!;
      const cost = wage(c, 150 + (Math.min(car.tier, SPORTS_TIER) + 1) * 100);
      c.h.money(-cost, 'vehicle');
      car.condition = 100;
      const i = c.rng.int(0, 2);
      return c.t(
        [
          `The mechanic fixed three things and found two more. ${c.h.fmt(cost)}, and the car purrs.`,
          `The mechanic said "who drove this, a goat?" and fixed it anyway. ${c.h.fmt(cost)}.`,
          `A full service: ${c.h.fmt(cost)}, a free air freshener and a lecture about tyre pressure.`,
        ][i],
        [
          `Tamirci üç şeyi tamir etti, iki şey daha buldu. ${c.h.fmt(cost)} tuttu; araba şimdi kedi gibi mırlıyor.`,
          `Tamirci "Bunu kim kullandı, keçi mi?" dedi ama yine de tamir etti. Hesap: ${c.h.fmt(cost)}.`,
          `Tam bakım: ${c.h.fmt(cost)}, bedava bir koku ağacı ve lastik basıncı üzerine bir nutuk.`,
        ][i],
      );
    },
  },
  {
    id: 'car_sell',
    label: (c) => c.t('Sell your car', 'Arabanı sat'),
    // the garage pilot: the offer, what is still owed and what is left are shown before anything is sold (garage.ts)
    description: (c) => c.t('See an offer first', 'Önce teklifi gör'),
    group: 'Money',
    minAge: 18,
    available: (c) => free(c) && hasCar(c),
    lockReason: locks(when((c) => !hasCar(c), 'No car', 'Araban yok')),
    run: () => ({ event: 'base.car_sell_offer' }),
  },
];

// ------------------------------------------------------------------ events

/** Pays nothing yet: the choice of car opens the payment question (garage.ts base.car_pay), cash or a loan. */
function buyTier(tier: number): ChoiceDef {
  return {
    id: `tier${tier}`,
    label: (c) => c.t(`${cap(CAR_TIERS[tier].en.replace(/^an? /, ''))} (${c.h.fmt(priceOf(c, tier))})`, `${cap(CAR_TIERS[tier].tr.replace(/ bir /, ' ').replace(/^bir /, ''))} (${c.h.fmt(priceOf(c, tier))})`),
    badge: tier >= 3 && tier !== CLASSIC_TIER ? 'Big money' : undefined,
    requires: (c) => c.p.money >= priceOf(c, tier) || c.p.money >= Math.round(priceOf(c, tier) * CAR_LOAN_DOWN),
    requiresLabel: 'Not enough money',
    resolve: (c) => {
      c.p.ext = c.p.ext ?? {};
      c.p.ext.carPick = { tier, price: priceOf(c, tier), year: c.s.year };
      return '';
    },
    next: () => 'base.car_pay',
  };
}

/** The purchase itself, once paid for (garage.ts base.car_pay): the car, with its loan when there is one. */
export function takeCar(c: Ctx, tier: number, price: number, loan?: Mortgage): string {
  const used = tier <= 1;
  c.p.ext = c.p.ext ?? {};
  const car: Car = { tier, boughtYear: c.s.year, madeYear: c.s.year - USED_AGE[tier], price, value: price, condition: tier === CLASSIC_TIER ? 75 : used ? 70 : 100 };
  if (tier === CLASSIC_TIER) car.classic = true;
  if (loan) car.loan = loan;
  car.uid = `${car.madeYear}-${tier}-${c.s.year}-${price}`;
  c.p.ext[KEY] = car;
  c.h.stat('happiness', 4 + Math.min(tier, SPORTS_TIER));
  c.h.flag('car_owner');
  const t = CAR_TIERS[tier];
  return [
    c.t(`You bought ${t.en} for ${c.h.fmt(price)}. It smells of someone else's life and a pine air freshener.`, `${c.h.fmt(price)} verip ${t.tr} aldın. Başka birinin hayatı ve çam kokulu bir koku ağacı kokuyor.`),
    c.t(`You bought ${t.en} for ${c.h.fmt(price)}. The salesman shook your hand for slightly too long.`, `${c.h.fmt(price)} verip ${t.tr} aldın. Satıcı elini biraz fazla uzun sıktı.`),
    c.t(`You bought ${t.en} for ${c.h.fmt(price)}. You sat in it in the car park for twenty minutes, just because.`, `${c.h.fmt(price)} verip ${t.tr} aldın. Sırf öyle, otoparkta yirmi dakika içinde oturdun.`),
    c.t(`You bought ${t.en} for ${c.h.fmt(price)}. It is very quiet. You keep checking it is on.`, `${c.h.fmt(price)} verip ${t.tr} aldın. Çok sessiz; çalışıp çalışmadığını durmadan kontrol ediyorsun.`),
    c.t(`You bought ${t.en} for ${c.h.fmt(price)}. The whole street came out to look.`, `${c.h.fmt(price)} verip ${t.tr} aldın. Bütün sokak bakmaya çıktı.`),
    c.t(`You bought ${t.en} from a collector for ${c.h.fmt(price)}. It smells of old leather and other people's Sundays.`, `${c.h.fmt(price)} verip bir koleksiyoncudan ${t.tr} aldın. Eski deri ve başkalarının pazar sabahları kokuyor.`),
  ][tier];
}

const BREAKDOWN_FIX: ((x: string) => Pair)[] = [
  (x) => [`The mechanic replaced a part with a name like a spell. ${x}.`, `Tamirci büyü gibi bir adı olan bir parçayı değiştirdi. Hesap: ${x}.`],
  (x) => [`A new clutch, a new belt and a mechanic who now knows you by name. ${x}.`, `Yeni bir debriyaj, yeni bir kayış ve artık seni adınla tanıyan bir tamirci. Hesap: ${x}.`],
  (x) => [`It was the alternator. It is always the alternator. ${x}.`, `Şarj dinamosuymuş. Hep şarj dinamosu çıkıyor zaten. Hesap: ${x}.`],
];

export const carEvents: EventDef[] = [
  {
    id: 'base.car_shop',
    category: 'money',
    scheduled: true, // opened by the activity
    title: (c) => c.t('Car shopping', 'Araba bakıyorsun'),
    text: (c) => c.t('A salesman in a shiny jacket is already walking towards you. What is your budget?', 'Parlak ceketli bir satıcı çoktan sana doğru yürüyor. Bütçen ne kadar?'),
    choices: [
      ...CAR_TIERS.map((_, i) => buyTier(i)),
      { id: 'leave', label: (c) => c.t('Just looking', 'Sadece bakıyorum'), resolve: (c) => rotate(c, 'car.look', CAR_LOOK, c.s.year) },
    ],
  },
  {
    id: 'base.car_first',
    category: 'money',
    minAge: 18,
    once: true,
    weight: 60,
    when: (c) => owner(c) && carOf(c.p)!.boughtYear === c.s.year - 1,
    title: (c) => c.t('Your first car', 'İlk araban'),
    text: (c) => c.t('A year in, it already has a dent you love and a smell you cannot explain.', 'Daha bir yıl olmadan, sevdiğin bir göçüğü ve açıklayamadığın bir kokusu var.'),
    choices: [
      {
        id: 'name',
        label: (c) => c.t('Give it a name', 'Ona bir isim koy'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          const i = c.rng.int(0, 2);
          return c.t(['You named the car "Old Faithful". It has never once been faithful.', 'You named the car "Bullet". It does not go above ninety.', 'You named the car "Professor". It has taught you a great deal about patience.'][i], ['Arabaya "Sadık Dost" adını verdin. Bir kez bile sadık olmadı.', 'Arabaya "Mermi" adını verdin. Doksanı geçmiyor.', 'Arabaya "Profesör" adını verdin. Sana sabır konusunda çok şey öğretti.'][i]);
        },
        tone: 'good',
      },
      {
        id: 'charm',
        label: (c) => (inTr(c) ? c.t('Hang an evil eye bead on the mirror', 'Aynaya nazar boncuğu as') : c.t('Hang something lucky on the mirror', 'Aynaya uğurlu bir şey as')),
        resolve: (c) => {
          const car = carOf(c.p)!;
          car.condition = Math.min(100, car.condition + 10);
          return inTr(c)
            ? c.t('You hung an evil eye bead on the mirror. Nothing has gone wrong since. Coincidence, probably.', 'Dikiz aynasına bir nazar boncuğu astın. O günden beri hiçbir şey ters gitmedi. Tesadüf herhalde.')
            : c.t('You hung a tiny wooden horseshoe on the mirror. Nothing has gone wrong since. Coincidence, probably.', 'Dikiz aynasına minicik tahta bir at nalı astın. O günden beri hiçbir şey ters gitmedi. Tesadüf herhalde.');
        },
      },
      {
        id: 'wash',
        label: (c) => c.t('Wash it every Sunday', 'Her pazar yıka'),
        resolve: (c) => {
          c.h.stat('health', 1);
          return c.t('You now wash the car every Sunday morning. The neighbours set their watches by you.', 'Artık her pazar sabahı arabayı yıkıyorsun. Komşular saatlerini sana göre ayarlıyor.');
        },
      },
    ],
  },
  {
    id: 'base.car_wont_start',
    category: 'money',
    minAge: 18,
    cooldown: 3,
    weight: (c) => Math.round(4 + (100 - (carOf(c.p)?.condition ?? 100)) / 6),
    when: owner,
    setup: (c) => {
      c.vars.cost = wage(c, c.rng.int(300, 1200) * (1 + (carOf(c.p)?.tier ?? 0) * 0.4));
    },
    title: (c) => c.t('The car will not start', 'Araba çalışmıyor'),
    text: (c) => c.t('A cough, a click, then silence. You are already late.', 'Bir öksürük, bir tık, sonra sessizlik. Zaten geç kalmıştın.'),
    choices: [
      {
        id: 'fix',
        label: (c) => c.t(`Fix it properly (${c.h.fmt(Number(c.vars.cost))})`, `Adam akıllı tamir ettir (${c.h.fmt(Number(c.vars.cost))})`),
        badge: 'Costs more',
        resolve: (c) => {
          const cost = Number(c.vars.cost);
          c.h.money(-cost, 'vehicle');
          carOf(c.p)!.condition = 95;
          return sayWith(c, 'car_wont_start.fix', BREAKDOWN_FIX, c.h.fmt(cost));
        },
      },
      {
        id: 'cheap',
        label: (c) => c.t('Find a cheap fix', 'Ucuz bir çözüm bul'),
        badge: 'Risky',
        resolve: (c) => {
          const car = carOf(c.p)!;
          c.h.money(-Math.round(Number(c.vars.cost) / 4), 'vehicle');
          if (c.rng.chance(0.6)) {
            car.condition = Math.min(100, car.condition + 25);
            return inTr(c)
              ? c.t('A man at the sanayi fixed it with a hammer and a prayer. It works.', 'Sanayideki bir usta çekiç ve duayla tamir etti. Çalışıyor.')
              : c.t('A friend of a friend fixed it in a car park with a hammer and a prayer. It works.', 'Bir arkadaşının arkadaşı otoparkta çekiç ve duayla tamir etti. Çalışıyor.');
          }
          car.condition = Math.max(0, car.condition - 10);
          return c.t('The cheap fix lasted until the end of the street. You walked home.', 'Ucuz çözüm sokağın sonuna kadar dayandı. Eve yürüyerek döndün.');
        },
      },
      {
        id: 'scrap',
        label: (c) => c.t('Sell it for scrap', 'Hurdaya sat'),
        resolve: (c) => {
          const car = carOf(c.p)!;
          const got = Math.round(car.value * 0.3);
          c.h.money(got, 'assetSale');
          const owed = clearCar(c, true);
          c.h.stat('happiness', -3);
          return c.t(`You sold it for scrap and got ${c.h.fmt(got)}. You took a photo of it before the truck came.`, `Hurdaya sattın; eline ${c.h.fmt(got)} geçti. Kamyon gelmeden önce bir fotoğrafını çektin.`) + loanClosedLine(c, owed);
        },
      },
    ],
  },
  {
    id: 'base.car_accident',
    category: 'money',
    minAge: 18,
    cooldown: 8,
    weight: 4,
    when: owner,
    setup: (c) => {
      c.vars.pid = c.h.newPerson({ age: c.rng.int(20, 70) }).id;
      c.vars.cost = wage(c, c.rng.int(300, 1500));
    },
    title: (c) => c.t('A bump at the lights', 'Işıklarda küçük bir kaza'),
    text: (c) => c.t(`You tapped the car in front. ${nm(c)} gets out, looks at the bumper, then at you.`, `Öndeki arabaya hafifçe çarptın. ${nm(c)} iniyor, önce tampona, sonra sana bakıyor.`),
    choices: [
      {
        id: 'details',
        label: (c) => c.t('Apologise and swap details', 'Özür dile, bilgileri al ver'),
        resolve: (c) => {
          const cost = Number(c.vars.cost);
          c.h.money(-cost, 'vehicle');
          carOf(c.p)!.condition = Math.max(0, carOf(c.p)!.condition - 10);
          return inTr(c)
            ? c.t(`You filled in the accident form together on the bonnet. ${nm(c)} offered you a cigarette and then a simit. Repairs: ${c.h.fmt(cost)}.`, `Kaza tespit tutanağını kaputun üstünde birlikte doldurdunuz. ${nm(c)} sana önce sigara, sonra simit ikram etti. Tamir masrafı: ${c.h.fmt(cost)}.`)
            : c.t(`You swapped details very politely. ${nm(c)} turned out to be lovely. Repairs: ${c.h.fmt(cost)}.`, `Bilgilerinizi çok kibarca alıp verdiniz. ${nm(c)} çok tatlı biri çıktı. Tamir masrafı: ${c.h.fmt(cost)}.`);
        },
      },
      {
        id: 'argue',
        label: (c) => c.t('Insist it was their fault', 'Onun suçu olduğunda ısrar et'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.4)) {
            c.h.stat('happiness', 3);
            return c.t(`You argued so confidently that ${nm(c)} apologised to you. You still do not know how.`, `O kadar emin konuştun ki ${nm(c)} senden özür diledi. Nasıl olduğunu hâlâ bilmiyorsun.`);
          }
          const cost = Number(c.vars.cost) * 2;
          c.h.money(-cost, 'vehicle');
          c.h.stat('happiness', -4);
          return c.t(`${nm(c)} had a dash camera. You paid for both cars: ${c.h.fmt(cost)}.`, `${gen(nm(c))} araç kamerası varmış. İki arabanın masrafını da sen ödedin: ${c.h.fmt(cost)}.`);
        },
      },
      {
        id: 'hurt',
        label: (c) => c.t('Check everyone is all right first', 'Önce herkes iyi mi diye bak'),
        resolve: (c) => {
          c.h.stat('health', -2);
          c.h.addRelation(c.h.person(String(c.vars.pid)), 'friend', c.rng.int(25, 45));
          c.h.money(-Number(c.vars.cost), 'vehicle');
          return c.t(`Everyone was fine, just shaken. You and ${nm(c)} ended up having a tea together while waiting. Repairs: ${c.h.fmt(Number(c.vars.cost))}.`, `Herkes iyiydi, sadece biraz sarsılmıştınız. Beklerken ${wth(nm(c))} birlikte çay içtiniz. Tamir masrafı: ${c.h.fmt(Number(c.vars.cost))}.`);
        },
        tone: 'good',
      },
    ],
  },
  {
    id: 'base.car_road_trip',
    category: 'money',
    minAge: 18,
    cooldown: 6,
    weight: 6,
    when: (c) => owner(c) && c.h.relatives(['spouse', 'partner', 'friend']).length > 0,
    setup: (c) => {
      const r = c.rng.pick(c.h.relatives(['spouse', 'partner', 'friend']));
      c.vars.pid = r.person.id;
      c.vars.kind = r.rel.kind;
      c.vars.cost = wage(c, c.rng.int(150, 500));
    },
    title: (c) => c.t('A road trip?', 'Bir yolculuk?'),
    text: (c) => c.t(`${nm(c)} says: "Full tank, three days, no plan." It is a very good argument.`, `${nm(c)} diyor ki: "Depo dolu, üç gün, plan yok." Çok sağlam bir argüman.`),
    choices: [
      {
        id: 'coast',
        label: (c) => c.t('Follow the coast', 'Sahil yolunu tut'),
        resolve: (c) => {
          c.h.money(-Number(c.vars.cost));
          c.h.closeness(String(c.vars.pid), 10);
          c.h.stat('happiness', 8);
          return c.t(`You and ${nm(c)} drove along the sea with the windows down and argued about music for three days. Perfect.`, `${wth(nm(c))} camlar açık deniz kenarından gittiniz ve üç gün boyunca müzik yüzünden tartıştınız. Mükemmeldi.`);
        },
        tone: 'good',
      },
      {
        id: 'mountains',
        label: (c) => c.t('Head for the mountains', 'Dağlara çık'),
        resolve: (c) => {
          c.h.money(-Number(c.vars.cost));
          c.h.closeness(String(c.vars.pid), 8);
          c.h.stat('health', 3);
          const car = carOf(c.p)!;
          car.condition = Math.max(0, car.condition - 15);
          return c.t(`The roads were narrow, the views were enormous and the car made a new noise on every hairpin. You and ${nm(c)} loved every minute.`, `Yollar dardı, manzara uçsuz bucaksızdı ve araba her virajda yeni bir ses çıkardı. ${wth(nm(c))} her dakikasına bayıldınız.`);
        },
      },
      {
        id: 'no',
        label: (c) => c.t('Not this year', 'Bu yıl olmaz'),
        resolve: (c) => {
          c.h.closeness(String(c.vars.pid), -3);
          return c.t(`You said not this year. ${nm(c)} sent you photos from the bus instead.`, `Bu yıl olmaz dedin. ${nm(c)} sana otobüsten fotoğraf yolladı.`);
        },
      },
    ],
  },
  {
    id: 'base.car_teen_keys',
    category: 'family',
    minAge: 33,
    cooldown: 5,
    weight: 8,
    when: (c) => owner(c) && c.h.relatives('child').some((r) => c.h.ageOf(r.person) >= 17 && c.h.ageOf(r.person) <= 20),
    setup: (c) => {
      const r = c.rng.pick(c.h.relatives('child').filter((x) => c.h.ageOf(x.person) >= 17 && c.h.ageOf(x.person) <= 20));
      c.vars.pid = r.person.id;
    },
    title: (c) => c.t(`${nm(c)} wants the car keys`, `${nm(c)} arabanın anahtarını istiyor`),
    text: (c) => c.t(`${nm(c)} has just got a licence and is holding out a hand. "Just to the cinema. I swear."`, `${nm(c)} ehliyetini daha yeni aldı ve elini uzatmış bekliyor. "Sadece sinemaya kadar. Yemin ederim."`),
    choices: [
      {
        id: 'yes',
        label: (c) => c.t('Hand over the keys', 'Anahtarı ver'),
        resolve: (c) => {
          c.h.closeness(String(c.vars.pid), 8);
          if (c.rng.chance(0.3)) {
            const cost = wage(c, c.rng.int(200, 700));
            c.h.money(-cost, 'vehicle');
            carOf(c.p)!.condition = Math.max(0, carOf(c.p)!.condition - 10);
            return c.t(`${nm(c)} came back with the car, a new scratch and a very detailed story about a pillar that moved. ${c.h.fmt(cost)} to fix.`, `${nm(c)} arabayla, yeni bir çizikle ve yerinden oynayan bir direk hakkında çok ayrıntılı bir hikâyeyle döndü. Tamiri ${c.h.fmt(cost)} tuttu.`);
          }
          return c.t(`${nm(c)} brought the car back clean, with a full tank. You checked twice for damage. There was none.`, `${nm(c)} arabayı tertemiz ve deposu dolu getirdi. Hasar var mı diye iki kez baktın. Yoktu.`);
        },
      },
      {
        id: 'ride',
        label: (c) => c.t('Sit in the passenger seat', 'Yan koltuğa sen otur'),
        resolve: (c) => {
          c.h.closeness(String(c.vars.pid), 3);
          c.h.stat('health', -1);
          return c.t(`You sat in the passenger seat and pressed an imaginary brake forty times. ${nm(c)} will never forget it, and not in a good way.`, `Yan koltukta oturdun ve hayali frene kırk kez bastın. ${nm(c)} bunu asla unutmayacak, ama güzel bir anı olarak değil.`);
        },
      },
      {
        id: 'no',
        label: (c) => c.t('Say no', 'Hayır de'),
        resolve: (c) => {
          c.h.closeness(String(c.vars.pid), -6);
          return c.t(`You said no. ${nm(c)} took the bus and texted you a photo of every stop.`, `Hayır dedin. ${nm(c)} otobüse bindi ve her duraktan sana bir fotoğraf yolladı.`);
        },
      },
    ],
  },
  {
    id: 'base.car_parking',
    category: 'money',
    minAge: 18,
    cooldown: 6,
    weight: 5,
    when: owner,
    title: (c) => (inTr(c) ? c.t('Someone parked across your gate', 'Biri kapının önüne park etmiş') : c.t('Someone took your parking space', 'Biri park yerini kapmış')),
    text: (c) => c.t('No note, no number, just a car where yours should be. Again.', 'Ne bir not ne bir telefon numarası; senin araban olması gereken yerde başka bir araba. Yine.'),
    choices: [
      {
        id: 'note',
        label: (c) => c.t('Leave a polite note', 'Kibar bir not bırak'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('You left a polite note. The next day there was a reply, an apology and a box of biscuits.', 'Kibar bir not bıraktın. Ertesi gün bir cevap, bir özür ve bir kutu bisküvi vardı.');
        },
        tone: 'good',
      },
      {
        id: 'horn',
        label: (c) => c.t('Lean on the horn', 'Kornaya asıl'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('You honked for a full minute. Six windows opened. None of them belonged to the driver.', 'Tam bir dakika korna çaldın. Altı pencere açıldı. Hiçbiri o arabanın sahibine ait değildi.');
        },
      },
      {
        id: 'walk',
        label: (c) => c.t('Leave the car and walk', 'Arabayı bırak, yürü'),
        resolve: (c) => {
          c.h.stat('health', 2);
          return c.t('You walked instead and found a café you had driven past for years.', 'Onun yerine yürüdün ve yıllardır önünden arabayla geçtiğin bir kafe keşfettin.');
        },
      },
    ],
  },
  {
    id: 'base.car_scrap',
    category: 'money',
    scheduled: true, // opened by carSchedule once the car is past its years
    minAge: 18,
    title: (c) => {
      const car = carOf(c.p);
      const age = car ? carAge(car, c.s.year) : 20;
      return c.t(`Your car is ${age} years old and done`, `Araban ${age} yaşında ve artık hurda`);
    },
    text: (c) =>
      c.t(
        'The mechanic shook his head: parts are not made any more, and the rust has opinions. It is worth only what the scrapyard pays. Kept, it gives you nothing but breakdowns.',
        'Tamirci başını salladı: parçası artık üretilmiyor, pas da kendi bildiğini okuyor. Değeri sadece hurdacının vereceği kadar. Tutarsan arızadan başka bir şey vermez.',
      ),
    choices: [
      {
        id: 'scrap',
        label: (c) => c.t(`Take it to the scrapyard (${c.h.fmt(carOf(c.p)?.value ?? 0)})`, `Hurdacıya ver (${c.h.fmt(carOf(c.p)?.value ?? 0)})`),
        tone: 'good',
        resolve: (c) => {
          const got = carOf(c.p)?.value ?? 0;
          c.h.money(got, 'assetSale');
          const owed = clearCar(c, true);
          c.h.stat('happiness', -1);
          return c.t(`The scrapyard paid ${c.h.fmt(got)}. You took the air freshener and one last photo.`, `Hurdacı ${c.h.fmt(got)} verdi. Koku ağacını ve son bir fotoğrafı yanına aldın.`) + loanClosedLine(c, owed);
        },
      },
      {
        id: 'keep',
        label: (c) => c.t('Keep it anyway', 'Yine de tut'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('You kept it. It is less a car now than a member of the family that does not start in the cold.', 'Tuttun. Artık bir arabadan çok, soğukta çalışmayan bir aile üyesi.');
        },
      },
    ],
  },
];

// ------------------------------------------------------------------ yearly tick

/**
 * Every year: the car ages, wears and loses value, except a classic. Any classic (a sports car that turned 30, or the
 * garage pilot's coupé) only holds its value while it is in good shape; there is no automatic rise (Doruk,
 * 2026-12-14: the PR 76 +4%/yr for sports classics is gone). The car costs its running cost and its loan instalment (garage pilot), both on the bank statement. A car
 * in good shape pays off: a nicer car lifts the mood (sedan or electric +1, sports car or classic +2), a sports car or
 * a classic turns heads (looks every third year, the closest friends love a ride), and any working car makes getting
 * to work easier (job performance). A scrap car gives nothing. No RNG.
 */
export function carsOnYear(c: Ctx): void {
  const car = carOf(c.p);
  if (!car) return;
  const age = carAge(car, c.s.year);
  if (car.tier === SPORTS_TIER && !car.classic && age >= CLASSIC_AGE) {
    car.classic = true;
    car.value = Math.max(car.value, Math.round(car.price * CLASSIC_FLOOR));
    c.h.log(
      c.t(
        `Your sports car turned ${age}. It is not an old car any more, it is a classic: people stop on the pavement to look, and collectors leave notes under the wiper.`,
        `Spor araban ${age} yaşına girdi. Artık eski bir araba değil, bir klasik: kaldırımda durup bakıyorlar, koleksiyoncular silecek altına not bırakıyor.`,
      ),
      'good',
    );
  } else if (car.tier !== SPORTS_TIER && !car.classic && !car.scrap && age >= scrapAge(car)) {
    car.scrap = true;
    car.value = Math.round(car.price * 0.03);
  }
  if (car.classic) {
    // kept up, a classic holds what it is worth; left to rust, it loses it (never below CLASSIC_KEEP of its price)
    if (car.condition < CAR_GOOD) car.value = Math.max(Math.round(car.price * CLASSIC_KEEP), Math.round(car.value * 0.94));
  } else if (!car.scrap) car.value = Math.max(Math.round(car.price * 0.1), Math.round(car.value * 0.86));
  // a classic is driven little and wears slower (sports classic or coupé alike)
  car.condition = Math.max(0, car.condition - (car.classic ? 4 : 6));
  payCarYear(c, car);
  if (car.scrap || car.condition < CAR_GOOD || c.age < 18 || c.p.jailYears > 0 || !hasLicence(c)) return;
  const showy = car.classic || car.tier === SPORTS_TIER;
  // a classic the family has kept for a generation is more than a car (garage pilot)
  const mood = (showy ? 2 : car.tier >= 2 ? 1 : 0) + (car.classic && car.family?.length ? 1 : 0);
  if (mood) c.h.stat('happiness', mood);
  if (c.p.jobId) addPerformance(c.p, 2);
  if (showy) {
    if (c.age % 3 === 0) c.h.stat('looks', 1);
    const friends = c.p.relations.filter((r) => r.kind === 'friend').sort((a, b) => b.closeness - a.closeness).slice(0, 3);
    for (const r of friends) r.closeness = Math.min(100, r.closeness + 1);
  }
}

/** A neglected classic coupé never falls below this share of its price (the garage pilot's classic). */
export const CLASSIC_KEEP = 0.4;

/**
 * The car's money for the year (garage pilot): the running cost (not for a child, a prisoner or a scrap car) and the
 * loan instalment, which is due whatever happens. Each is one line on the bank statement. No RNG.
 */
export function payCarYear(c: Ctx, car: Car): void {
  if (c.age >= 18 && c.p.jailYears === 0) {
    const run = carRunningCost(c.p, car);
    if (run > 0) {
      c.h.money(-run, 'vehicle');
      // the yearly budget's own lines: repairs and a loan paid off on a sale share the statement's categories, not these
      bookYearLine(c.p, c.s.year, 'carRun', -run);
    }
  }
  const loan = car.loan;
  if (!loan) return;
  const due = Math.min(loan.payment, loan.balance);
  if (due > 0) {
    c.h.money(-due, 'loan');
    bookYearLine(c.p, c.s.year, 'carLoan', -due);
  }
  loan.balance = Math.max(0, loan.balance - due);
  loan.yearsLeft = Math.max(0, loan.yearsLeft - 1);
  if (loan.balance > 0 && loan.yearsLeft > 0) return;
  delete car.loan;
  c.h.log(c.t('You paid the last instalment on the car. It is all yours now.', 'Arabanın son taksitini ödedin. Artık tamamen senin.'), 'good');
}

/** The scrapyard question, once, the year after an ordinary car became scrap. For the base pack's schedule. */
export function carSchedule(c: Ctx, current: string | null): string | null {
  const car = carOf(c.p);
  if (current || !car || !car.scrap || car.scrapAsked || !free(c) || c.age < 18) return current;
  car.scrapAsked = true;
  return 'base.car_scrap';
}

/**
 * The family car goes with the family: the heir drives it now, with whatever is still owed on it (a scrap car stays
 * behind). It leaves the old player in the same step, so it can never be handed on twice. An heir who already has a
 * car (rare) gets the family car sold for them instead: the buyer's price less the loan, into the heir's cash.
 */
export function carOnInherit(prev: Player, next: Player, s: GameState): string | void {
  const car = carOf(prev);
  if (!car || car.scrap) return;
  removeCar(prev);
  const tr = s.lang === 'tr';
  const fmt = (n: number) => fmtMoney(n, next.countryId, s.lang ?? 'en');
  if (carOf(next)) {
    const net = carOffer(car) - carLoanPayoff(car);
    next.money += net;
    return tr
      ? `${gen(prev.firstName)} arabasını senin araban varken tutamadın; satıldı, krediden kalan ödendikten sonra sana ${fmt(net)} geçti.`
      : `You already had a car, so ${prev.firstName}'s was sold: after the loan, ${fmt(net)} came to you.`;
  }
  next.ext = next.ext ?? {};
  next.ext[KEY] = { ...car, uid: carUid(car), loan: car.loan ? { ...car.loan } : undefined, family: [...(car.family ?? []), prev.firstName], inheritedYear: s.year, heirAsked: undefined } satisfies Car;
  if (!car.loan) delete (next.ext[KEY] as Car).loan;
  const t = CAR_TIERS[car.tier];
  const name = tr ? t.tr.replace(/ bir /, ' ').replace(/^bir /, '') : t.en.replace(/^an? /, '');
  const loanLine = car.loan
    ? tr
      ? ` Kredisi de seninle: ${loanAmounts(car.loan, fmt)[1]}. Yıllık taksit ${fmt(car.loan.payment)}.`
      : ` Its loan came too: ${loanAmounts(car.loan, fmt)[0]}. The instalment is ${fmt(car.loan.payment)} a year.`
    : '';
  const kind = car.tier === SPORTS_TIER ? (tr ? 'klasik spor arabası' : 'classic sports car') : tr ? 'klasik arabası' : 'classic car';
  if (car.classic) return (tr ? `${gen(prev.firstName)} ${kind} artık senin. Anahtarı eline alırken ellerin titredi.` : `${prev.firstName}'s ${kind} is yours now. Your hands shook a little as you took the keys.`) + loanLine;
  return (tr ? `${gen(prev.firstName)} arabası (${name}) artık senin.` : `${prev.firstName}'s car (${name}) is yours now.`) + loanLine;
}

/** A local-money car price without a Ctx (tests and UI). */
export const carPrice = (p: Player, tier: number) => Math.round(CAR_TIERS[tier].usd * getCountry(p.countryId).wageFactor);

// repetition batch 6: one-line outcomes that came back most often in a life, now turned per life (no rng draw)
const CAR_LOOK: Pair[] = [
  ['You said you were just looking. The salesman gave you his card anyway.', 'Sadece baktığını söyledin. Satıcı yine de kartvizitini verdi.'],
  ['You sat in every car in the showroom and bought nothing. The salesman\'s smile got thinner.', 'Galerideki her arabaya oturdun ve hiçbirini almadın. Satıcının gülümsemesi incelip durdu.'],
  ['You took a brochure and a free coffee. The coffee was good.', 'Bir broşür ve bedava bir kahve aldın. Kahve güzeldi.'],
  ['You asked about the price twice, as if it might change. It did not.', 'Fiyatı iki kez sordun; değişebilirmiş gibi. Değişmedi.'],
  ['A test drive around the block, then home on the bus. It was a lovely test drive.', 'Mahallede bir test sürüşü, sonra otobüsle eve. Çok güzel bir test sürüşüydü.'],
  ['You said you would think about it. The salesman has called twice to help you think.', 'Düşüneceğini söyledin. Satıcı düşünmene yardım etmek için iki kez aradı.'],
];
