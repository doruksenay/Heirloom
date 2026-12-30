// Garage pilot (Doruk, 2026-12-14, yol haritası 3 "Araç ve garaj"): a car is a yearly decision, not a one-off
// purchase. The player sees the price, today's value, the yearly running cost and what is still owed; pays cash or
// takes a car loan; sells with the loan settled first; and the car (with its loan) goes to the heir. A car opens one
// real choice (a better job across town, an ageing parent in another town) and a carless player has a way too
// (bus, shuttle, a hired car, the phone). A classic coupé kept in the family is a family story, not an investment:
// its value only holds while it is looked after (no automatic rise).
// The car itself lives in p.ext.car (street-cars.ts); this file adds the payment and sale questions, the two life
// decisions, the heir's classic, the commute and the Money tab's garage card.
import type { ChoiceDef, Ctx, EventDef, PackPanel } from '../types';
import type { GameState, Player } from '../../engine/types';
import { fmtMoney, promoteAnyway } from '../../engine/context';
import { RANK_RULES, salaryFor } from '../../engine/careers';
import { hasCareerPath } from '../../engine/career-paths';
import { getCountry } from '../../engine/world';
import { creditIncome } from '../../engine/economy';
import { carLoanRefusal } from './credit-reasons';
import { discOfJob } from './fight-state';
import {
  CAR_GOOD,
  CAR_LOAN_TERM,
  CAR_TIERS,
  CLASSIC_TIER,
  SPORTS_TIER,
  carAge,
  carLoanPayoff,
  carLoanQuote,
  carOf,
  carOffer,
  carRunningCost,
  carUid,
  clearCar,
  hasLicence,
  newCarLoan,
  priceOf,
  takeCar,
  type Car,
} from './street-cars';
import { acc, cap, dat, employee, gen, nm, wage, wth } from './util';
import { atParents, trHome } from './events-flavour';
import { placed } from '../shared/care-parent';

const free = (c: Ctx) => c.p.jailYears === 0;
/** A car that can actually take you somewhere this year: in good shape, and you have a licence. */
export const workingCar = (p: Player): Car | undefined => {
  const car = carOf(p);
  return car && 'license' in p.flags && !car.scrap && car.condition >= CAR_GOOD ? car : undefined;
};
const salary = (c: Ctx) => {
  const job = c.h.job();
  return job ? salaryFor(job, c.p.jobLevel, getCountry(c.p.countryId).wageFactor, c.p.jobYears) : 0;
};
/** Short names for the garage card (one line in half a phone width). */
const SHORT: [string, string][] = [
  ['Old hatchback', 'Eski hatchback'],
  ['Family car', 'Aile arabası'],
  ['Sedan', 'Sedan'],
  ['Electric car', 'Elektrikli'],
  ['Sports car', 'Spor araba'],
  ['Classic coupé', 'Klasik kupe'],
];
const tierName = (tier: number, tr: boolean) => {
  const t = CAR_TIERS[tier];
  return tr ? t.tr.replace(/ bir /, ' ').replace(/^bir /, '') : t.en.replace(/^an? /, '');
};

// ------------------------------------------------------------------ garage state (p.ext.garage)

interface GarageExt {
  /** A job taken across town (base.garage_far_job): a long commute every year without a working car. */
  commute?: { jobId: string; since: number };
}
const garageOf = (p: Player): GarageExt | undefined => p.ext?.garage as GarageExt | undefined;
const garage = (p: Player): GarageExt => ((p.ext ??= {}).garage ??= {}) as GarageExt;
/** The car picked in the showroom, waiting for the payment question (base.car_shop → base.car_pay). */
interface CarPick {
  tier: number;
  price: number;
  year: number;
}

/** The commute is long while the player keeps the job across town and has no working car. */
export const longCommute = (p: Player) => {
  const g = garageOf(p)?.commute;
  return !!g && p.jobId === g.jobId && !workingCar(p);
};

/** Every year: a job across town without a car is two hours a day on buses (tired, a little less happy). No RNG. */
export function garageOnYear(c: Ctx): void {
  const g = garageOf(c.p);
  if (!g?.commute) return;
  if (c.p.jobId !== g.commute.jobId) {
    delete g.commute;
    return;
  }
  if (!longCommute(c.p) || c.p.jailYears > 0) return;
  c.h.stat('happiness', -2);
  c.h.stat('health', -1);
}

// ------------------------------------------------------------------ events

const payEvent: EventDef = {
  id: 'base.car_pay',
  category: 'money',
  scheduled: true, // opened by the showroom choice
  minAge: 18,
  setup: (c) => {
    const pick = c.p.ext?.carPick as CarPick | undefined;
    if (c.p.ext) delete c.p.ext.carPick;
    if (!pick) return;
    const q = carLoanQuote(c.p, pick.price, salary(c), creditIncome(c.p, c.s.year));
    c.vars.tier = pick.tier;
    c.vars.price = pick.price;
    c.vars.down = q.down;
    c.vars.pay = q.payment;
    c.vars.total = q.total;
    c.vars.loanOk = q.ok ? 1 : 0;
    c.vars.run = carRunningCost(c.p, { tier: pick.tier, boughtYear: c.s.year, price: pick.price, value: pick.price, condition: 100 });
  },
  title: (c) => (c.vars.tier === undefined ? c.t('Car shopping', 'Araba bakıyorsun') : cap(c.t(tierName(Number(c.vars.tier), false), tierName(Number(c.vars.tier), true)))),
  text: (c) => {
    if (c.vars.tier === undefined) return c.t('The salesman has gone for coffee.', 'Satıcı kahve almaya gitti.');
    const f = (k: string) => c.h.fmt(Number(c.vars[k]));
    // V2.1 (P2): a refused loan says why (credit-reasons.ts, the same tests as carLoanQuote)
    const q = carLoanQuote(c.p, Number(c.vars.price), salary(c), creditIncome(c.p, c.s.year));
    const why = Number(c.vars.loanOk) === 1 ? undefined : carLoanRefusal(c, q, salary(c));
    return c.t(
      `Price ${f('price')}. Running it costs about ${f('run')} a year (insurance, tax, servicing). On a loan: ${f('down')} down, then ${f('pay')} a year for ${CAR_LOAN_TERM} years, ${f('total')} in all. A car loses value every year; a sold car pays off its loan first.`,
      `Fiyatı ${f('price')}. Yıllık gideri yaklaşık ${f('run')} (sigorta, vergi, bakım). Krediyle: ${f('down')} peşinat, sonra ${CAR_LOAN_TERM} yıl boyunca yılda ${f('pay')}; toplam ${f('total')}. Araba her yıl değer kaybeder; satarken önce kredisi kapanır.`,
    ) + (why ? ` ${c.t(why[0], why[1])}` : '');
  },
  choices: [
    {
      id: 'cash',
      label: (c) => c.t(`Pay cash (${c.h.fmt(Number(c.vars.price ?? 0))})`, `Peşin öde (${c.h.fmt(Number(c.vars.price ?? 0))})`),
      requires: (c) => c.vars.tier !== undefined && !carOf(c.p) && c.p.money >= Number(c.vars.price),
      requiresLabel: 'Not enough money',
      tone: 'big',
      resolve: (c) => {
        const price = Number(c.vars.price);
        if (carOf(c.p) || c.p.money < price) return c.t('You walked out without a car.', 'Galeriden arabasız çıktın.');
        c.h.money(-price, 'assetPurchase');
        return takeCar(c, Number(c.vars.tier), price);
      },
    },
    {
      id: 'loan',
      label: (c) => c.t(`Car loan (${c.h.fmt(Number(c.vars.down ?? 0))} down, ${c.h.fmt(Number(c.vars.pay ?? 0))} a year)`, `Kredi (${c.h.fmt(Number(c.vars.down ?? 0))} peşinat, yılda ${c.h.fmt(Number(c.vars.pay ?? 0))})`),
      requires: (c) => Number(c.vars.loanOk) === 1 && !carOf(c.p),
      requiresLabel: 'The bank will not lend',
      tone: 'big',
      resolve: (c) => {
        const price = Number(c.vars.price);
        const down = Number(c.vars.down);
        if (carOf(c.p) || c.p.money < down) return c.t('You walked out without a car.', 'Galeriden arabasız çıktın.');
        c.h.money(-down, 'assetPurchase');
        const loan = newCarLoan(price - down, c.p.countryId);
        const line = takeCar(c, Number(c.vars.tier), price, loan);
        return (
          line +
          c.t(
            ` The bank paid the rest: ${c.h.fmt(loan.payment)} a year for ${loan.term} years.`,
            ` Gerisini banka ödedi: ${loan.term} yıl boyunca yılda ${c.h.fmt(loan.payment)}.`,
          )
        );
      },
    },
    {
      id: 'back',
      label: (c) => c.t('Not today', 'Bugün değil'),
      resolve: (c) => c.t('You said you would think about it. The salesman said he would call.', 'Düşüneceğini söyledin. Satıcı arayacağını söyledi.'),
    },
  ],
};

/** The buyer's offer, the loan to clear and what is left, set when the sale question opens. */
function offerVars(c: Ctx, car: Car): void {
  const offer = carOffer(car);
  const owed = carLoanPayoff(car);
  c.vars.uid = carUid(car);
  c.vars.offer = offer;
  c.vars.owed = owed;
  c.vars.net = offer - owed;
}

/** Sells the car the question was opened for, once: a car already gone (or another car) sells nothing. */
function sellCar(c: Ctx): { ok: boolean; line: string; net: number } {
  const car = carOf(c.p);
  if (!car || carUid(car) !== String(c.vars.uid)) return { ok: false, net: 0, line: c.t('There was no car left to sell.', 'Satacak araba kalmamıştı.') };
  const offer = carOffer(car);
  const owed = carLoanPayoff(car);
  if (offer < owed && c.p.money + offer < owed) return { ok: false, net: 0, line: c.t('The offer did not cover the loan. You kept the car.', 'Teklif krediyi kapatmıyordu. Arabayı tuttun.') };
  c.h.money(offer, 'assetSale');
  clearCar(c, true);
  return { ok: true, net: offer - owed, line: '' };
}

const familyOf = (car: Car | undefined) => car?.family ?? [];
/** A sale can go ahead when the offer clears the loan, or the savings make up the difference. */
const coversLoan = (c: Ctx) => {
  const offer = Number(c.vars.offer ?? 0);
  const owed = Number(c.vars.owed ?? 0);
  return offer >= owed || c.p.money + offer >= owed;
};

const sellEvent: EventDef = {
  id: 'base.car_sell_offer',
  category: 'money',
  scheduled: true, // opened by the "Sell your car" activity
  minAge: 18,
  setup: (c) => {
    const car = carOf(c.p);
    if (car) offerVars(c, car);
  },
  title: (c) => c.t('A buyer for your car', 'Arabana bir alıcı'),
  text: (c) => {
    const f = (k: string) => c.h.fmt(Number(c.vars[k] ?? 0));
    const owed = Number(c.vars.owed ?? 0);
    const fam = familyOf(carOf(c.p));
    const story = fam.length ? c.t(` It was ${fam[fam.length - 1]}'s before it was yours.`, ` Senden önce onu ${fam[fam.length - 1]} sürüyordu.`) : '';
    return owed > 0
      ? c.t(
          `The buyer offers ${f('offer')}. ${f('owed')} still owed on the loan goes to the bank first, so ${f('net')} is yours.${story}`,
          `Alıcı ${f('offer')} veriyor. Krediden kalan ${f('owed')} önce bankaya gider; sana ${f('net')} kalır.${story}`,
        )
      : c.t(`The buyer offers ${f('offer')}, cash in hand.${story}`, `Alıcı peşin ${f('offer')} veriyor.${story}`);
  },
  choices: [
    {
      id: 'sell',
      label: (c) => c.t(`Sell (${c.h.fmt(Number(c.vars.net ?? 0))} to you)`, `Sat (sana ${c.h.fmt(Number(c.vars.net ?? 0))})`),
      requires: (c) => !!carOf(c.p) && coversLoan(c),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        const fam = familyOf(carOf(c.p));
        const classic = !!carOf(c.p)?.classic;
        const r = sellCar(c);
        if (!r.ok) return r.line;
        const owed = Number(c.vars.owed ?? 0);
        const base =
          owed > 0
            ? c.t(`You sold the car. The bank took ${c.h.fmt(owed)} for the loan and ${c.h.fmt(r.net)} was left for you.`, `Arabayı sattın. Banka kredi için ${c.h.fmt(owed)} aldı, sana ${c.h.fmt(r.net)} kaldı.`)
            : c.t(`You sold the car for ${c.h.fmt(r.net)}. You took the air freshener with you.`, `Arabayı ${c.h.fmt(r.net)} karşılığında sattın. Koku ağacını yanında götürdün.`);
        if (classic && fam.length) {
          c.h.stat('happiness', -3);
          return base + c.t(` ${fam[0]}'s car is in a stranger's garage now.`, ` ${gen(fam[0])} arabası artık bir yabancının garajında.`);
        }
        return base;
      },
    },
    {
      id: 'keep',
      label: (c) => c.t('Keep it', 'Satma, kalsın'),
      resolve: (c) => c.t('You thanked the buyer and kept the car.', 'Alıcıya teşekkür edip arabayı tuttun.'),
    },
  ],
};

/** A better post across town: the car makes it easy, the bus makes it long, and a shuttle may or may not exist. */
const farJobEvent: EventDef = {
  id: 'base.garage_far_job',
  category: 'work',
  minAge: 24,
  maxAge: 58,
  once: true,
  weight: 6,
  when: (c) => {
    const j = c.h.job();
    return free(c) && employee(c) && !!j && c.p.jobLevel < j.titles.length - 1 && !hasCareerPath(j.id) && !RANK_RULES[j.id] && !j.ranked && !discOfJob(j.id) && !garageOf(c.p)?.commute;
  },
  title: (c) => c.t('A better post across town', 'Şehrin öbür ucunda daha iyi bir kadro'),
  text: (c) =>
    workingCar(c.p)
      ? c.t('A post one step up has opened at the branch on the far side of town. Forty minutes by car; nearly two hours by bus.', 'Şehrin öbür ucundaki şubede bir üst kademe açıldı. Arabayla kırk dakika; otobüsle neredeyse iki saat.')
      : c.t('A post one step up has opened at the branch on the far side of town. By bus it is nearly two hours each way, with two changes.', 'Şehrin öbür ucundaki şubede bir üst kademe açıldı. Otobüsle iki aktarma, gidişi neredeyse iki saat.'),
  choices: [
    {
      id: 'drive',
      label: (c) => c.t('Take it and drive there', 'Kabul et, arabayla git'),
      hidden: (c) => !workingCar(c.p),
      tone: 'good',
      resolve: (c) => {
        const up = promoteAnyway(c);
        garage(c.p).commute = { jobId: c.p.jobId!, since: c.s.year };
        const car = carOf(c.p)!;
        car.condition = Math.max(0, car.condition - 6);
        return up
          ? c.t(`You took the post: ${c.h.jobTitle()}. The car knows the ring road by heart now.`, `Kadroyu kabul ettin: ${c.h.jobTitle()}. Araba çevre yolunu artık ezbere biliyor.`)
          : c.t('You asked for the post, but it went to someone already there.', 'Kadroya talip oldun ama oradaki birine verildi.');
      },
    },
    {
      id: 'bus',
      label: (c) => c.t('Take it and go by bus', 'Kabul et, otobüsle git'),
      resolve: (c) => {
        const up = promoteAnyway(c);
        if (!up) return c.t('You asked for the post, but it went to someone already there.', 'Kadroya talip oldun ama oradaki birine verildi.');
        garage(c.p).commute = { jobId: c.p.jobId!, since: c.s.year };
        return c.t(
          `You took the post: ${c.h.jobTitle()}. Four hours a day on buses: you read a lot, you sleep less.`,
          `Kadroyu kabul ettin: ${c.h.jobTitle()}. Günde dört saat otobüste: çok kitap okuyorsun, az uyuyorsun.`,
        );
      },
    },
    {
      id: 'buy',
      label: (c) => c.t('Take it and look for a car', 'Kabul et, araba bak'),
      hidden: (c) => !!carOf(c.p) || !hasLicence(c),
      requires: (c) => c.p.money >= Math.round(priceOf(c, 0) * 0.25),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        const up = promoteAnyway(c);
        if (!up) return c.t('You asked for the post, but it went to someone already there.', 'Kadroya talip oldun ama oradaki birine verildi.');
        garage(c.p).commute = { jobId: c.p.jobId!, since: c.s.year };
        return c.t(`You took the post: ${c.h.jobTitle()}. The first thing you did was visit a car dealer.`, `Kadroyu kabul ettin: ${c.h.jobTitle()}. İlk iş bir galeriye uğradın.`);
      },
      next: (c) => (garageOf(c.p)?.commute ? 'base.car_shop' : undefined),
    },
    {
      id: 'shuttle',
      label: (c) => c.t('Ask if there is a staff shuttle', 'Personel servisi var mı diye sor'),
      hidden: (c) => !!workingCar(c.p),
      badge: 'Risky',
      resolve: (c) => {
        if (c.rng.chance(0.5)) {
          const up = promoteAnyway(c);
          return up
            ? c.t(`There was a shuttle. You took the post (${c.h.jobTitle()}) and sleep on the way in.`, `Servis varmış. Kadroyu aldın (${c.h.jobTitle()}); yolda uyuyorsun.`)
            : c.t('There was a shuttle, but the post went to someone already there.', 'Servis varmış ama kadro oradaki birine verildi.');
        }
        return c.t('No shuttle. You let the post go to someone who lives nearby.', 'Servis yokmuş. Kadroyu yakında oturan birine bıraktın.');
      },
    },
    {
      id: 'stay',
      label: (c) => c.t('Stay where you are', 'Olduğun yerde kal'),
      resolve: (c) => {
        c.h.stat('happiness', 1);
        return c.t('You stayed. Ten minutes on foot to work is worth something too.', 'Kaldın. İşe on dakika yürümenin de bir değeri var.');
      },
    },
  ],
};

/** The living parent (or grandparent) aged 65+ the visit is about. */
/** Old enough to visit, and not under the same roof: a parent you live with, or who is in a care home, is not alone hours away. */
const elders = (c: Ctx) =>
  c.h.relatives(atParents(c) ? ['grandparent'] : ['mother', 'father', 'grandparent']).filter((r) => !r.rel.step && c.h.ageOf(r.person) >= 65 && !placed(c, r.person.id));

const visitEvent: EventDef = {
  id: 'base.garage_family_visit',
  category: 'family',
  minAge: 25,
  maxAge: 75,
  cooldown: 6,
  weight: 6,
  when: (c) => free(c) && elders(c).length > 0,
  setup: (c) => {
    const r = c.rng.pick(elders(c));
    c.vars.pid = r.person.id;
    c.vars.kind = r.rel.kind;
  },
  title: (c) => c.t(`${nm(c)} lives a long way off now`, `${nm(c)} artık uzakta`),
  text: (c) =>
    c.t(
      `${nm(c)} is getting older in a town three hours away and says on the phone that it has been too long.`,
      `${nm(c)} üç saat uzaktaki kasabada yaşlanıyor ve telefonda "Çok oldu" diyor.`,
    ),
  choices: [
    {
      id: 'drive',
      label: (c) => c.t('Drive there every month', 'Her ay arabayla git'),
      hidden: (c) => !workingCar(c.p),
      tone: 'good',
      resolve: (c) => {
        const car = carOf(c.p)!;
        const pid = String(c.vars.pid);
        c.h.money(-wage(c, 200), 'vehicle');
        car.condition = Math.max(0, car.condition - 4);
        c.h.stat('happiness', 2);
        // the car the family has always had: the one who drove it first sees it at the gate
        if (familyOf(car).includes(nm(c))) {
          c.h.closeness(pid, 12);
          return c.t(
            `You drove up in ${nm(c)}'s old car. ${nm(c)} walked round it twice, patted the bonnet and could not speak for a moment.`,
            `${gen(nm(c))} eski arabasıyla kapıya dayandın. ${nm(c)} arabanın etrafında iki tur attı, kaputu okşadı ve bir an konuşamadı.`,
          );
        }
        c.h.closeness(pid, 8);
        return car.tier === 1 && c.h.relatives('child').some((k) => c.h.ageOf(k.person) < 18)
          ? c.t(`Once a month you load the family car and drive the three hours to ${nm(c)}. The children know every service station.`, `Ayda bir aile arabasını doldurup üç saatlik yola çıkıyorsunuz. Çocuklar yoldaki bütün dinlenme tesislerini ezbere biliyor.`)
          : c.t(`Once a month you drive the three hours to ${nm(c)}. You know every bend of the road now.`, `Ayda bir, üç saatlik yolu ${dat(nm(c))} gidiyorsun. Yolun her virajını artık ezbere biliyorsun.`);
      },
    },
    {
      id: 'hire',
      label: (c) => c.t('Hire a car for the holidays', trHome(c) ? 'Bayramda araba kirala' : 'Tatilde araba kirala'),
      hidden: (c) => !!workingCar(c.p) || !hasLicence(c),
      requires: (c) => c.p.money >= wage(c, 400),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        c.h.money(-wage(c, 400), 'vehicle');
        c.h.closeness(String(c.vars.pid), 6);
        return c.t(`You hired a car for the holidays and spent four days with ${nm(c)}. The hire car smelled of someone else's cigarettes.`, `${trHome(c) ? 'Bayramda' : 'Tatilde'} araba kiraladın ve ${wth(nm(c))} dört gün geçirdin. Kiralık araba başkasının sigarası kokuyordu.`);
      },
    },
    {
      id: 'bus',
      label: (c) => c.t('Take the coach twice a year', 'Yılda iki kez otobüsle git'),
      resolve: (c) => {
        c.h.money(-wage(c, 150));
        c.h.closeness(String(c.vars.pid), 4);
        c.h.stat('health', -1);
        return c.t(`Twice a year you take the coach to ${nm(c)}. Six hours there, six back, worth every one.`, `Yılda iki kez otobüsle ${dat(nm(c))} gidiyorsun. Gidiş altı saat, dönüş altı saat; her dakikasına değiyor.`);
      },
    },
    {
      id: 'call',
      label: (c) => c.t('Call more often instead', 'Onun yerine daha sık ara'),
      resolve: (c) => {
        c.h.closeness(String(c.vars.pid), 1);
        return c.t(`You call ${nm(c)} every Sunday now. It is not the same, and you both know it.`, `Artık her pazar ${acc(nm(c))} arıyorsun. Aynı şey değil, ikiniz de biliyorsunuz.`);
      },
    },
  ],
};

/** The heir's first year with the family classic: bring it back to life, sell it, or leave it under its cover. */
const classicHeirEvent: EventDef = {
  id: 'base.garage_classic_heir',
  category: 'family',
  scheduled: true, // opened by garageSchedule the first year after the classic came to the heir
  noRewind: true,
  minAge: 18,
  setup: (c) => {
    const car = carOf(c.p);
    if (car) offerVars(c, car);
    c.vars.fix = wage(c, 1500);
    c.vars.first = familyOf(car)[0] ?? '';
    c.vars.last = familyOf(car)[familyOf(car).length - 1] ?? '';
  },
  title: (c) => c.t(`${c.vars.last}'s classic in the garage`, `Garajda ${gen(String(c.vars.last))} klasik arabası`),
  text: (c) => {
    const car = carOf(c.p);
    const age = car ? carAge(car, c.s.year) : 40;
    const fam = familyOf(car);
    const chain = fam.length > 1 ? ` (${fam.join(' → ')})` : '';
    return c.t(
      `Under a dusty cover: a ${age}-year-old car that has been in the family since ${c.vars.first}${chain}. A collector has already rung: ${c.h.fmt(Number(c.vars.offer ?? 0))}.`,
      `Tozlu bir örtünün altında ${age} yaşında bir araba; ${String(c.vars.first)} zamanından beri ailede${chain}. Bir koleksiyoncu çoktan aradı bile: ${c.h.fmt(Number(c.vars.offer ?? 0))}.`,
    );
  },
  choices: [
    {
      id: 'restore',
      label: (c) => c.t(`Bring it back to life (${c.h.fmt(Number(c.vars.fix))})`, `Elden geçir, yaşat (${c.h.fmt(Number(c.vars.fix))})`),
      requires: (c) => !!carOf(c.p) && c.p.money >= Number(c.vars.fix),
      requiresLabel: 'Not enough money',
      tone: 'good',
      resolve: (c) => {
        const car = carOf(c.p);
        if (!car) return '';
        c.h.money(-Number(c.vars.fix), 'vehicle');
        car.condition = 100;
        c.h.stat('happiness', 4);
        for (const r of c.h.relatives(['mother', 'father', 'sibling'])) c.h.closeness(r.person.id, 3);
        return c.t(
          `You had it restored, bolt by bolt. On its first Sunday out the whole family came to the gate, and someone cried.`,
          `Cıvatasına kadar elden geçirttin. İlk pazar sabahı bütün aile kapıya çıktı; biri ağladı.`,
        );
      },
    },
    {
      id: 'sell',
      label: (c) => c.t(`Sell it to the collector (${c.h.fmt(Number(c.vars.net ?? 0))} to you)`, `Koleksiyoncuya sat (sana ${c.h.fmt(Number(c.vars.net ?? 0))})`),
      requires: (c) => !!carOf(c.p) && coversLoan(c),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        const r = sellCar(c);
        if (!r.ok) return r.line;
        c.h.stat('happiness', -3);
        return c.t(
          `The collector paid and drove it away himself. ${c.vars.first}'s car is in a stranger's garage now. ${c.h.fmt(r.net)} came to you.`,
          `Koleksiyoncu parayı ödeyip arabayı kendisi sürüp götürdü. ${gen(String(c.vars.first))} arabası artık bir yabancının garajında. Sana ${c.h.fmt(r.net)} kaldı.`,
        );
      },
    },
    {
      id: 'leave',
      label: (c) => c.t('Leave it under its cover', 'Örtüsünün altında kalsın'),
      resolve: (c) =>
        c.t('You put the cover back. A car that is not driven does not get any younger, but it is still there.', 'Örtüyü geri çektin. Sürülmeyen araba gençleşmez ama hâlâ orada.'),
    },
  ],
};

export const garageEvents: EventDef[] = [payEvent, sellEvent, farJobEvent, visitEvent, classicHeirEvent];

/** The heir's classic question, once, the first year after a classic came with the family. For the base schedule. */
export function garageSchedule(c: Ctx, current: string | null): string | null {
  const car = carOf(c.p);
  if (current || !car || !car.classic || car.inheritedYear === undefined || car.heirAsked || !free(c) || c.age < 18) return current;
  car.heirAsked = true;
  return 'base.garage_classic_heir';
}

// ------------------------------------------------------------------ the garage card (Money tab)

/** The Money tab's garage card: what the car cost, what it is worth, what it costs a year, what is owed. No RNG. */
export function garagePanel(s: GameState): PackPanel | null {
  const p = s.player;
  const car = carOf(p);
  const commute = longCommute(p);
  if (!car && !commute) return null;
  const tr = s.lang === 'tr';
  const lang = s.lang ?? 'en';
  const f = (n: number) => fmtMoney(n, p.countryId, lang);
  const rows: PackPanel['rows'] = [];
  // the card is a two-column grid of one-line values (styles.css .books-rows): every value stays short
  if (car) {
    const name = car.classic && car.tier === SPORTS_TIER ? (tr ? 'Klasik spor' : 'Classic sports') : SHORT[car.tier]?.[tr ? 1 : 0] ?? '';
    rows.push({ label: tr ? 'Araç' : 'Car', value: name });
    rows.push({ label: tr ? 'Durumu' : 'Condition', value: car.scrap ? (tr ? 'Hurda' : 'Scrap') : `${Math.round(car.condition)}/100`, tone: car.scrap || car.condition < CAR_GOOD ? 'bad' : undefined });
    rows.push({ label: tr ? 'Alış fiyatı' : 'Bought for', value: f(car.price) });
    rows.push({ label: tr ? 'Bugünkü değeri' : 'Worth today', value: f(car.value), tone: car.value >= car.price ? 'good' : undefined });
    rows.push({ label: tr ? 'Yıllık gider' : 'Yearly cost', value: f(carRunningCost(p, car)) });
    const net = carOffer(car) - carLoanPayoff(car);
    rows.push({ label: tr ? 'Satarsan eline' : 'Net if sold', value: f(net), tone: net < 0 ? 'bad' : undefined });
    if (car.loan) {
      rows.push({ label: tr ? 'Kalan kredi' : 'Loan owed', value: f(carLoanPayoff(car)), tone: 'bad' });
      rows.push({ label: tr ? 'Yıllık taksit' : 'Yearly instalment', value: tr ? `${f(car.loan.payment)} · ${car.loan.yearsLeft} yıl` : `${f(car.loan.payment)} · ${car.loan.yearsLeft} yr` });
    }
    if (car.family?.length) rows.push({ label: tr ? 'Ailede' : 'In the family', value: tr ? `${car.family.length + 1}. kuşak` : `gen ${car.family.length + 1}` });
  }
  if (garageOf(p)?.commute && p.jobId === garageOf(p)!.commute!.jobId)
    rows.push({ label: tr ? 'İşe yol' : 'Commute', value: commute ? (tr ? 'Otobüsle 4 saat' : '4 h by bus') : tr ? 'Arabayla 40 dk' : '40 min by car', tone: commute ? 'bad' : 'good' });
  const first = car?.family?.[0];
  const since = first ? (tr ? ` İlk sahibi ${first}.` : ` First owner: ${first}.`) : '';
  const unlicensed = !car || 'license' in p.flags ? '' : tr ? ' Ehliyetin yok: satabilirsin ama kullanamazsın.' : ' You have no licence: you can sell it, not drive it.';
  const note = !car
    ? tr
      ? 'Uzaktaki işe her gün otobüsle gidiyorsun: yorgunluk ve mutsuzluk birikiyor. Bir araba bunu bitirir.'
      : 'The job across town is a long bus ride every day: it wears you down. A car would end it.'
    : car.classic
      ? tr
        ? 'Klasik araba bakıldıkça değerini korur; ihmal edilirse kaybeder. Kendiliğinden değerlenmez.' + since
        : 'A classic holds its value while it is looked after and loses it when neglected. It does not grow by itself.' + since
      : car.scrap
        ? tr
          ? 'Hurda araba bir şey kazandırmaz; hurdacıya vermek seçeneğin.'
          : 'A scrap car gives nothing; the scrapyard is an option.'
        : tr
          ? 'Araba her yıl değer kaybeder. Satarken önce kalan kredi kapanır; varis arabayı kredisiyle birlikte alır.' + since
          : 'A car loses value every year. A sale pays off the loan first; an heir takes the car with its loan.' + since;
  return { group: 'Money', title: tr ? 'Garaj' : 'Garage', rows, note: note + unlicensed };
}


/** For tests: the choices a carless and a car-owning player see on the far-job question. */
export const farJobChoices = (): ChoiceDef[] => farJobEvent.choices ?? [];
/** For the demo script: a classic coupé priced like the showroom's. */
export const classicPrice = (c: Ctx) => priceOf(c, CLASSIC_TIER);
