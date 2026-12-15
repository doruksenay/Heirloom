// Economy V2 (P1, careers; Doruk 2026-12-15): the yearly income profile of a career (careers.ts CAREER_PROFILES risk).
// Measured first (scripts/econ-v2/career-identity.ts, RAPOR in /mnt/project-files/ekonomi-v2-2026-12-15/meslek/):
// every ladder paid a smooth, rising salary, so a farmer's year, a software engineer's year and a police officer's
// year differed only in the number on the payslip. Each profile reuses the existing money keys and stays in
// proportion to the job's own pay (salaryFor), so it holds in every country and at every scale. At most two rng calls
// a year, only for a player in a profiled job.
//
// - sector  (engineer, data scientist, game developer): a boom year pays a bonus; a bust year the company folds or
//           cuts staff: months without pay before the next employer, severance for the years served, seniority
//           starts again at the new firm (the rung is kept: experience moves with you).
// - harvest (farmer): the year's yield moves income in proportion to pay: bumper, ordinary, poor, or a disaster year.
// - uniform (police, soldier, officer, firefighter): duty injuries with compensation, a quarter year of extra service a
//           year for the pension (yıpranma payı), a medical discharge with a pension after a bad injury, and an early
//           service pension after UNIFORM_PENSION_YEARS (activity career_service_pension).
// - owner   (trades whose top rung is a shop): from the rung below the player may open the shop with a year of the
//           owner's pay as capital (activity career_own_shop); then profit moves with good and bad years, the shop
//           gains or loses value, a crisis while in debt closes it, and it is sold when the owner retires or leaves.
import type { ActivityDef, Ctx } from '../types';
import type { GameState, Player } from '../../engine/types';
import { careerProfile, salaryFor, titleFor, type JobDef } from '../../engine/careers';
import { serviceYears } from '../../engine/economy';
import { yearsAtLevel } from '../../engine/context';
import { hasCareerPath } from '../../engine/career-paths';
import { getCountry } from '../../engine/world';
import { say } from './lines';
import type { Pair } from './lines';

/** Saved on p.ext.careerShop while the player owns the shop of a trade (optional; older saves have none). */
export interface CareerShop {
  job: string;
  /** Year it opened. */
  since: number;
  /** What the shop would sell for (game money). */
  value: number;
  /** Capital put in. */
  capital: number;
}

/** Years of service (with yıpranma payı) after which a uniformed career may take its service pension. */
export const UNIFORM_PENSION_YEARS = 25;
/** Extra service a year in uniform counts for the pension (fiili hizmet zammı / yıpranma payı). */
export const UNIFORM_SERVICE_BONUS = 0.25;
/** Yearly chance of a duty injury in uniform. */
export const DUTY_INJURY = 0.025;
/** Health below which a duty injury ends the career on a disability pension. */
export const DISCHARGE_HEALTH = 20;
/** Yearly odds of a boom and of a bust year in the software sector. */
export const SECTOR_BOOM = 0.12;
export const SECTOR_BUST = 0.06;
/** The shop's capital, in years of the owner rung's pay. */
export const SHOP_CAPITAL_YEARS = 1;

const job = (c: Ctx): JobDef | undefined => (c.p.jobId && !c.p.retired && c.p.jailYears === 0 ? c.h.job() : undefined);
const payOf = (c: Ctx, j: JobDef, level = c.p.jobLevel) => salaryFor(j, level, getCountry(c.p.countryId).wageFactor, c.p.jobYears);
const pct = (c: Ctx, lo: number, hi: number) => c.rng.int(lo, hi) / 100;
export const shopOf = (p: Player): CareerShop | undefined => (p.ext as { careerShop?: CareerShop } | undefined)?.careerShop;
const setShop = (p: Player, shop: CareerShop | undefined) => {
  const ext = (p.ext ??= {}) as { careerShop?: CareerShop };
  if (shop) ext.careerShop = shop;
  else delete ext.careerShop;
};

// ------------------------------------------------------------------ lines

const BOOM: Pair[] = [
  ['The sector had a hot year: every recruiter wrote to you, and your company paid a retention bonus of {m}.', 'Sektör bu yıl çok hareketliydi: her işe alımcı sana yazdı, şirketin de seni tutmak için {m} prim ödedi.'],
  ['A product you worked on took off. The year-end bonus was {m}.', 'Üzerinde çalıştığın ürün patladı. Yıl sonu primi {m} oldu.'],
  ['Investors poured money into the sector and your company shared some of it: a bonus of {m}.', 'Yatırımcılar sektöre para yağdırdı, şirketin de bir kısmını paylaştı: {m} prim.'],
];
const BUST: Pair[] = [
  ['Funding dried up and your company let a third of the staff go, you among them. {n} months later another firm hired you at the same level. Severance: {s}; the months without pay cost {m}.', 'Yatırım kesildi ve şirket çalışanların üçte birini çıkardı; sen de aralarındaydın. {n} ay sonra başka bir firma seni aynı seviyeden işe aldı. Kıdem tazminatı: {s}; maaşsız geçen aylar {m} götürdü.'],
  ['Your company was bought and your team closed. You found a new job after {n} months. Severance: {s}; the gap cost {m}.', 'Şirketin satın alındı ve ekibin kapatıldı. {n} ay sonra yeni bir iş buldun. Kıdem tazminatı: {s}; aradaki boşluk {m} götürdü.'],
];
/** Good farm years (moved from activities-careers.ts seasonYear); hazelnuts only in Türkiye. */
const harvestGood = (c: Ctx): Pair[] => [
  ['Bumper harvest! The tomatoes alone could feed a town. +{m}.', 'Bereketli bir hasat! Sadece domatesler bir kasabayı doyurur. Hesabına {m} fazladan girdi.'],
  ['Perfect rain, perfect sun. Even the scarecrow looks pleased. +{m}.', 'Yağmur da güneş de tam kıvamında. Korkuluk bile memnun görünüyor. Hesabına {m} fazladan girdi.'],
  c.p.countryId === 'tr'
    ? ['Hazelnut prices shot up just as you finished picking. +{m}.', 'Tam toplamayı bitirdiğinde fındık fiyatları uçtu. Hesabına {m} fazladan girdi.']
    : ['Grain prices shot up just as you finished the harvest. +{m}.', 'Tam hasadı bitirdiğinde tahıl fiyatları uçtu. Hesabına {m} fazladan girdi.'],
];
const HARVEST_POOR: Pair[] = [
  ['A late frost took the blossoms in one night. The crop brought in {m} less.', 'Geç gelen bir don, çiçekleri tek gecede aldı götürdü. Ürün {m} daha az getirdi.'],
  ['Prices fell at harvest time. You sold for {m} less than you had counted on.', 'Hasat zamanı fiyatlar düştü. Hesapladığından {m} daha aza sattın.'],
  ['The tractor broke down in the middle of the harvest. The repair and the lost days cost {m}.', 'Traktör hasadın tam ortasında bozuldu. Tamir ve kaybolan günler {m} tuttu.'],
];
const HARVEST_DISASTER: Pair[] = [
  ['Hail flattened the fields in one afternoon. Seed, fertiliser and diesel were already paid: the year cost you {m}.', 'Dolu bir öğleden sonra tarlaları yerle bir etti. Tohum, gübre ve mazot çoktan ödenmişti: bu yıl sana {m} kaybettirdi.'],
  ['Drought. The field cracked like an old plate, and the inputs were already paid for. The year cost you {m}.', 'Kuraklık. Tarla eski bir tabak gibi çatladı; girdiler çoktan ödenmişti. Bu yıl sana {m} kaybettirdi.'],
];
const INJURY: Pair[] = [
  ['You were hurt on duty. Weeks of treatment; the duty compensation paid {m}.', 'Görev sırasında yaralandın. Haftalarca tedavi gördün; görev tazminatı olarak {m} ödendi.'],
  ['An operation went wrong and you came out of it injured. Compensation: {m}.', 'Bir operasyon ters gitti ve yaralı çıktın. Tazminat: {m}.'],
];
const SHOP_GOOD: Pair[] = [
  ['A good year at {shop}: regulars came back and brought friends. Extra profit: {m}.', '{shop} için iyi bir yıl: müdavimler geri geldi, yanlarında yeni müşteriler getirdi. Fazladan kâr: {m}.'],
  ['{shop} was busy all year; you took on an apprentice. Extra profit: {m}.', '{shop} bütün yıl doluydu; bir çırak aldın. Fazladan kâr: {m}.'],
];
const SHOP_BAD: Pair[] = [
  ['A slow year at {shop}: a chain opened down the street. You earned {m} less.', '{shop} için durgun bir yıl: sokağın başına bir zincir açıldı. {m} daha az kazandın.'],
  ['Rent and supplies went up at {shop} and prices could not follow. {m} less this year.', '{shop} için kira ve malzeme zamlandı, fiyatlar yetişemedi. Bu yıl {m} daha az.'],
];
const SHOP_CRISIS: Pair[] = [
  ['A terrible year at {shop}: a lawsuit, a broken machine and a quiet season. It cost you {m}.', '{shop} için berbat bir yıl: bir dava, bozulan bir makine ve ölü bir sezon. Sana {m} kaybettirdi.'],
];

/** One line of the pool (lines.ts say: one rng call, no recent repeats) with its {placeholders} filled. */
const pick = (c: Ctx, key: string, pool: Pair[], vars: Record<string, string | number>) => {
  let line = say(c, key, pool);
  for (const [k, v] of Object.entries(vars)) line = line.split(`{${k}}`).join(String(v));
  return line;
};
const shopName = (c: Ctx, j: JobDef) => titleFor(j, j.titles.length - 1, c.lang === 'tr' ? 'tr' : 'en').replace(/ Owner$| Sahibi$/, '').trim();

// ------------------------------------------------------------------ the yearly profile

/** Called every year from careerOnYear, before the job logic. */
export function careerProfileYear(c: Ctx): void {
  shopYear(c);
  const j = job(c);
  if (!j) return;
  // the evidence ladders (career-paths.ts) show the top post's opening as a requirement: draw its ticket on the rung below
  const ext = (c.p.ext ??= {}) as { summit?: { job: string; u: number } };
  if (hasCareerPath(j.id) && c.p.jobLevel === j.titles.length - 2 && ext.summit?.job !== j.id) ext.summit = { job: j.id, u: c.rng.next() };
  switch (careerProfile(j).risk) {
    case 'sector':
      return sectorYear(c, j);
    case 'harvest':
      return harvestYear(c, j);
    case 'uniform':
      return uniformYear(c, j);
    default:
      return;
  }
}

function sectorYear(c: Ctx, j: JobDef): void {
  if (c.p.jobYears < 1) return;
  const pay = payOf(c, j);
  const roll = c.rng.next();
  if (roll < SECTOR_BOOM) {
    const m = Math.round(pay * pct(c, 10, 40));
    c.h.money(m, 'work');
    c.h.stat('happiness', 4);
    c.h.log(pick(c, 'cv2.sector_boom', BOOM, { m: c.h.fmt(m) }), 'good');
  } else if (roll > 1 - SECTOR_BUST) {
    const months = c.rng.int(3, 10);
    const lost = Math.round(((pay * 0.75) / 12) * months);
    // severance: half a month's pay per year served, up to ten years (the rest went in the negotiation)
    const sev = Math.round((pay / 24) * Math.min(c.p.jobYears, 10));
    c.h.money(sev - lost, 'work');
    // a new employer: the seniority raise starts again, the rung (experience) is kept
    c.p.jobYears = 0;
    c.h.stat('happiness', -6);
    c.h.log(pick(c, 'cv2.sector_bust', BUST, { n: months, s: c.h.fmt(sev), m: c.h.fmt(lost) }), 'bad');
  }
}

function harvestYear(c: Ctx, j: JobDef): void {
  const pay = payOf(c, j);
  const roll = c.rng.next();
  if (roll < 0.2) {
    const m = Math.round(pay * pct(c, 35, 80));
    c.h.money(m, 'work');
    c.h.stat('happiness', 4);
    c.h.log(pick(c, 'cv2.harvest_good', harvestGood(c), { m: c.h.fmt(m) }), 'good');
  } else if (roll >= 0.7 && roll < 0.92) {
    const m = Math.round(pay * pct(c, 15, 40));
    c.h.money(-m, 'work');
    c.h.stat('happiness', -3);
    c.h.log(pick(c, 'cv2.harvest_poor', HARVEST_POOR, { m: c.h.fmt(m) }), 'bad');
  } else if (roll >= 0.92) {
    const m = Math.round(pay * pct(c, 50, 90));
    c.h.money(-m, 'work');
    c.h.stat('happiness', -6);
    c.h.log(pick(c, 'cv2.harvest_disaster', HARVEST_DISASTER, { m: c.h.fmt(m) }), 'bad');
  }
}

function uniformYear(c: Ctx, j: JobDef): void {
  // yıpranma payı: the years in uniform count a quarter more for the pension (only once the service record exists)
  const econ = (c.p.ext as { econ?: { service?: number } } | undefined)?.econ;
  if (econ?.service !== undefined) econ.service += UNIFORM_SERVICE_BONUS;
  if (!c.rng.chance(DUTY_INJURY)) return;
  const hurt = c.rng.int(6, 16);
  c.h.stat('health', -hurt);
  c.h.stat('happiness', -4);
  const m = Math.round(payOf(c, j) * 0.2);
  c.h.money(m, 'work');
  c.h.log(pick(c, 'cv2.duty_injury', INJURY, { m: c.h.fmt(m) }), 'bad');
  if (c.p.stats.health < DISCHARGE_HEALTH) {
    // medical discharge (vazife malulü): retired from the service on the pension of the years served
    const title = c.h.jobTitle();
    c.p.retired = true;
    c.p.jobId = null;
    c.p.jobTitle = title;
    c.h.log(
      c.t(
        `The medical board found you unfit for duty. You were retired from the service as ${title}, on the pension of your years in uniform.`,
        `Sağlık kurulu görev yapamayacağına karar verdi. ${title} olarak, üniformalı yıllarının emekli aylığıyla emekliye ayrıldın.`,
      ),
      'big',
    );
  }
}

/** The owner's year: profit up or down, the shop's value with it; sold when the owner retires or leaves the trade. */
function shopYear(c: Ctx): void {
  const shop = shopOf(c.p);
  if (!shop) return;
  const j = c.h.job();
  const owner = !!j && j.id === shop.job && c.p.jobLevel === j.titles.length - 1 && !c.p.retired;
  if (!owner) return sellShop(c, shop);
  if (c.p.jailYears > 0) return;
  const pay = payOf(c, j);
  const name = shopName(c, j);
  const roll = c.rng.next();
  if (roll < 0.2) {
    const m = Math.round(pay * pct(c, 15, 50));
    c.h.money(m, 'business');
    shop.value = Math.round(shop.value * 1.12);
    c.h.log(pick(c, 'cv2.shop_good', SHOP_GOOD, { shop: name, m: c.h.fmt(m) }), 'good');
  } else if (roll < 0.75) {
    shop.value = Math.round(shop.value * 1.03);
  } else if (roll < 0.95) {
    const m = Math.round(pay * pct(c, 15, 45));
    c.h.money(-m, 'business');
    shop.value = Math.round(shop.value * 0.9);
    c.h.log(pick(c, 'cv2.shop_bad', SHOP_BAD, { shop: name, m: c.h.fmt(m) }), 'bad');
  } else {
    const m = Math.round(pay * pct(c, 50, 90));
    c.h.money(-m, 'business');
    shop.value = Math.round(shop.value * 0.7);
    c.h.log(pick(c, 'cv2.shop_crisis', SHOP_CRISIS, { shop: name, m: c.h.fmt(m) }), 'bad');
    if (c.p.money < 0) {
      // closed in debt: the capital is gone, back to working for someone else one rung down
      setShop(c.p, undefined);
      c.p.jobLevel = j.titles.length - 2;
      c.p.jobTitle = c.h.jobTitle();
      c.h.stat('happiness', -10);
      c.h.log(
        c.t(
          `You could not carry the debts and closed your own shop. The capital you put in is gone; you went back to work as ${c.p.jobTitle} for another owner.`,
          `Borçları taşıyamadın ve dükkânını kapattın. Koyduğun sermaye gitti; başka bir patronun yanında yeniden ${c.p.jobTitle} olarak çalışmaya başladın.`,
        ),
        'bad',
      );
    }
  }
}

function sellShop(c: Ctx, shop: CareerShop): void {
  setShop(c.p, undefined);
  if (shop.value <= 0) return;
  c.h.money(shop.value, 'assetSale');
  c.h.log(
    c.t(
      `You sold the business you had built since ${shop.since}: ${c.h.fmt(shop.value)} (you had put in ${c.h.fmt(shop.capital)}).`,
      `${shop.since} yılından beri büyüttüğün işletmeni devrettin: ${c.h.fmt(shop.value)} (başlarken ${c.h.fmt(shop.capital)} koymuştun).`,
    ),
    'good',
  );
}

/** What the shop adds to net worth (and hands to the heir in kind). */
export const careerShopWorth = (s: GameState): number => shopOf(s.player)?.value ?? 0;

// ------------------------------------------------------------------ activities

/** The capital a shop of this trade needs: a year of the owner rung's pay. No RNG. */
export const shopCapital = (j: JobDef, countryId: string) => Math.round(salaryFor(j, j.titles.length - 1, getCountry(countryId).wageFactor) * SHOP_CAPITAL_YEARS);

const shopReady = (c: Ctx) => {
  const j = job(c);
  return !!j && careerProfile(j).risk === 'owner' && !shopOf(c.p) && c.p.jobLevel === j.titles.length - 2 && yearsAtLevel(c.s) >= 2 && c.age >= 25 && c.age <= 60;
};

export const careerProfileActivities: ActivityDef[] = [
  {
    id: 'career_own_shop',
    label: (c) => {
      const j = c.h.job();
      return j ? c.t(`Open your own: ${titleFor(j, j.titles.length - 1, 'en')}`, `Kendi işini kur: ${titleFor(j, j.titles.length - 1, 'tr')}`) : '';
    },
    description: (c) => {
      const j = c.h.job();
      const cap = j ? c.h.fmt(shopCapital(j, c.p.countryId)) : '';
      return c.t(`Capital ${cap}. Your profit rises and falls with the year; the business can grow, shrink or close`, `Sermaye ${cap}. Kâr yıla göre iner çıkar; işletme büyüyebilir, küçülebilir ya da kapanabilir`);
    },
    group: 'Career',
    minAge: 25,
    maxAge: 60,
    hideWhenUnavailable: true,
    available: (c) => shopReady(c) && c.p.money >= shopCapital(c.h.job()!, c.p.countryId),
    run: (c) => {
      const j = c.h.job()!;
      const capital = shopCapital(j, c.p.countryId);
      c.h.money(-capital, 'business');
      c.p.jobLevel = j.titles.length - 1;
      c.p.jobYears = 0;
      c.p.jobTitle = c.h.jobTitle();
      const ext = (c.p.ext ??= {}) as { lastJob?: { id: string; level: number }; levelYear?: number };
      ext.lastJob = { id: j.id, level: c.p.jobLevel };
      ext.levelYear = c.s.year;
      c.h.achieve('top_job');
      setShop(c.p, { job: j.id, since: c.s.year, value: Math.round(capital * 0.8), capital });
      c.h.stat('happiness', 8);
      return c.t(
        `You put ${c.h.fmt(capital)} on the counter and opened your own place. New title: ${c.p.jobTitle}. From now on the good years and the bad ones are yours.`,
        `${c.h.fmt(capital)} sermayeyi koydun ve kendi yerini açtın. Yeni unvanın: ${c.p.jobTitle}. Bundan sonra iyi yıllar da kötü yıllar da senin.`,
      );
    },
  },
  {
    id: 'career_service_pension',
    label: (c) => c.t('Retire on your service pension', 'Hizmet emekliliğini iste'),
    description: (c) => c.t(`After ${UNIFORM_PENSION_YEARS} years of service (with the extra years for duty): a pension now, no more salary`, `${UNIFORM_PENSION_YEARS} hizmet yılından sonra (yıpranma payıyla): maaş biter, emekli aylığı başlar`),
    group: 'Career',
    minAge: 43,
    maxAge: 64,
    hideWhenUnavailable: true,
    available: (c) => {
      const j = job(c);
      return !!j && careerProfile(j).risk === 'uniform' && serviceYears(c.p, c.age) >= UNIFORM_PENSION_YEARS;
    },
    run: (c) => {
      const title = c.h.jobTitle();
      c.p.retired = true;
      c.p.jobId = null;
      c.p.jobTitle = title;
      c.h.stat('happiness', 8);
      return c.t(
        `After ${Math.round(serviceYears(c.p, c.age))} years of service you handed in your uniform as ${title}. From now on: a pension, and your mornings.`,
        `${Math.round(serviceYears(c.p, c.age))} yıllık hizmetin ardından ${title} olarak üniformanı teslim ettin. Bundan sonrası emekli aylığı ve sabahların senin.`,
      );
    },
  },
];
