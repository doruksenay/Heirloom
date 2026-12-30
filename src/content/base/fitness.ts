import type { ActivityDef, Ctx, EventDef, PackPanel } from '../types';
import type { GameState } from '../../engine/types';
import { fmtMoney } from '../../engine/context';
import { getCountry } from '../../engine/world';
import { rotate, type Pair } from './lines';
import { wage } from './util';
import { opt, tt } from './young-kit';
import { acuteIllness, condTitle } from '../health/state';
import {
  addTraining,
  conditioning,
  fitnessOf,
  fitnessYearStep,
  HOME_SOFT_CAP,
  injuryRisk,
  isMember,
  loadCap,
  memberUsd,
  noteSpent,
  noteWon,
  peekFitness,
  restFitness,
  sessionGain,
} from './fitness-state';

// Fitness pilot (Doruk, 2026-12-14). The loop: train at home (free, tops out), at the gym (a yearly membership,
// paid once a year, more gain), push a hard session (more gain, an injury risk that grows with age, load and an
// old injury) or rest (sheds load, heals). Regular years keep conditioning up; idle years lose it. Conditioning is
// read by the city race (below), the gym contest (progress-beats.ts), uniform jobs (job-board.ts hireChance) and,
// through conditioning(), by the fight career. State and rules: fitness-state.ts.

const RACE_USD = 30;
const RACE_PRIZE_USD = 400;
const PHYSIO_USD = 200;

const free = (c: Ctx) => c.p.jailYears === 0;
/** Playtest round 5 (#12): no hard session and no race while seriously ill (acute, level 2 or 3). Resting stays open. */
export const wellEnough = (c: Ctx) => !acuteIllness(c.p);
export const illReason = (c: Ctx) => {
  const name = condTitle(c, acuteIllness(c.p)!.id);
  return c.t(`${name}: get better first`, `${name}: önce iyileşmen gerekir`);
};
/** A gain for a label: whole numbers from 1, one decimal below (comma in Turkish). */
const n1 = (c: Ctx, x: number) => (x >= 1 || x === 0 ? String(Math.round(x)) : c.t(x.toFixed(1), x.toFixed(1).replace('.', ',')));
const kondNow = (c: Ctx) => Math.round(conditioning(c.p, c.s.year).value);

/** "Conditioning 48 → 52" in both languages. */
function kondLine(c: Ctx, before: number): string {
  const after = kondNow(c);
  if (after === Math.round(before)) return c.t(` Conditioning holds at ${after}.`, ` Kondisyon değişmedi: ${after}.`);
  return c.t(` Conditioning ${Math.round(before)} → ${after}.`, ` Kondisyon ${Math.round(before)} → ${after}.`);
}

// ------------------------------------------------------------------ lines

const HOME: Pair[] = [
  ['Push-ups, squats and a plank on the living-room rug. The neighbours below heard every jump.', 'Salondaki halının üstünde şınav, çömelme ve plank. Alt kattakiler her zıplamayı duydu.'],
  ['A workout video, a water bottle and twenty minutes nobody could take from you.', 'Bir antrenman videosu, bir su şişesi ve kimsenin elinden alamayacağı yirmi dakika.'],
  ['You ran the same loop around the block three times. The baker started waving.', 'Mahallenin etrafında aynı turu üç kez koştun. Fırıncı el sallamaya başladı.'],
  ['Two chairs, a broom handle and a lot of determination. A home gym, sort of.', 'İki sandalye, bir süpürge sapı ve bolca kararlılık. Bir çeşit ev salonu.'],
  ['The stairs of your building, up and down, ten times. Your legs filed a complaint at the top.', 'Apartmanın merdivenleri, aşağı yukarı on kez. Bacakların en üst katta şikâyet dilekçesi verdi.'],
  ['Skipping rope in the yard until the rope won. A good session anyway.', 'Avluda ip atladın, ta ki ip kazanana kadar. Yine de iyi bir antrenmandı.'],
];
const HOME_CAPPED: Pair[] = [
  ['The same home routine. It still helps, but your body has learned it by heart.', 'Aynı ev programı. Hâlâ işe yarıyor ama vücudun onu ezberledi.'],
  ['Bodyweight alone is not enough any more; the gains come slower now.', 'Kendi ağırlığın artık yetmiyor; ilerleme yavaşladı.'],
  ['You added a backpack full of books to the squats. Creative, and still not a gym.', 'Çömelmelere kitap dolu bir sırt çantası ekledin. Yaratıcı, ama yine de salon değil.'],
];
const REST: Pair[] = [
  ['You slept in, walked slowly and stretched for a long time. Your body said thank you.', 'Geç kalktın, ağır ağır yürüdün, uzun uzun esnedin. Vücudun teşekkür etti.'],
  ['A week with no training at all. The soreness left and the spring came back to your step.', 'Hiç antrenmansız bir hafta. Ağrılar gitti, adımlarına yaylanma geri geldi.'],
  ['A massage, a sauna and early nights. Rest is training too, the coach always said.', 'Masaj, sauna ve erken yatmalar. Hoca hep "Dinlenmek de antrenmandır" derdi.'],
];

// ------------------------------------------------------------------ activities

function homeWorkout(c: Ctx): string {
  const before = conditioning(c.p, c.s.year).value;
  addTraining(c, 'home');
  c.h.stat('health', 2);
  const capped = before >= HOME_SOFT_CAP;
  const line = capped ? rotate(c, 'fit.home.cap', HOME_CAPPED) : rotate(c, 'fit.home', HOME);
  return line + kondLine(c, before);
}

function restRun(c: Ctx): string {
  const before = conditioning(c.p, c.s.year);
  restFitness(c);
  c.h.stat('happiness', 3);
  const after = conditioning(c.p, c.s.year);
  let tail = c.t(` Fatigue ${before.fatigue} → ${after.fatigue}.`, ` Yorgunluk ${before.fatigue} → ${after.fatigue}.`);
  if (before.injured === 'strain' && !after.injured) tail += c.t(' The strain has healed.', ' Zorlanan kas iyileşti.');
  else if (before.injured === 'tear') tail += c.t(' The tear is healing faster with rest.', ' Yırtık dinlenmeyle daha çabuk iyileşiyor.');
  return rotate(c, 'fit.rest', REST) + tail;
}

/** The yearly gym membership, paid on the first adult visit of a year (activities.ts gym). Returns the line to add. */
export function payMembership(c: Ctx): string {
  if (!free(c) || c.age < 18 || isMember(c.p, c.s.year)) return '';
  const fee = wage(c, memberUsd(c.age));
  c.h.money(-fee, 'activity');
  noteSpent(c, fee);
  fitnessOf(c.p, c.s.year).member = c.s.year;
  return c.t(` You paid this year's membership: ${c.h.fmt(fee)}.`, ` Bu yılın üyeliğini ödedin: ${c.h.fmt(fee)}.`);
}

/** Whether an adult can use the gym this year: paid already, or can pay now. */
export function gymOpen(c: Ctx): boolean {
  if (!free(c) || c.age < 18 || isMember(c.p, c.s.year)) return true;
  return c.p.money >= wage(c, memberUsd(c.age));
}

/** One gym session's conditioning, after the gym's own stat lines. No RNG. */
export function gymSession(c: Ctx): string {
  const before = conditioning(c.p, c.s.year).value;
  addTraining(c, 'gym');
  return kondLine(c, before);
}

export const fitnessActivities: ActivityDef[] = [
  {
    id: 'fit_home',
    label: (c) => c.t('Work out at home', 'Evde spor yap'),
    description: (c) =>
      kondNow(c) >= HOME_SOFT_CAP
        ? c.t('Free · +Conditioning (slow above 55)', 'Ücretsiz · +Kondisyon (55 üstünde yavaş)')
        : c.t('Free · +Conditioning, +Health', 'Ücretsiz · +Kondisyon, +Sağlık'),
    group: 'Mind & Body',
    minAge: 10,
    perYear: 2,
    jailOk: false,
    run: homeWorkout,
  },
  {
    id: 'fit_hard',
    label: (c) => c.t('Train hard', 'Yoğun antrenman yap'),
    description: (c) => c.t(`Big gains, injury risk ${Math.round(injuryRisk(c.p, c.s.year) * 100)}%`, `Büyük ilerleme, sakatlık riski %${Math.round(injuryRisk(c.p, c.s.year) * 100)}`),
    group: 'Mind & Body',
    minAge: 14,
    maxAge: 80,
    jailOk: false,
    available: wellEnough,
    lockReason: illReason,
    run: () => ({ event: 'base.fit_hard' }),
  },
  {
    id: 'fit_rest',
    label: (c) => c.t('Rest and recover', 'Dinlen ve toparlan'),
    description: (c) => {
      const k = conditioning(c.p, c.s.year);
      return k.injured ? c.t('Helps the injury heal', 'Sakatlığın iyileşmesine yardım eder') : c.t(`Fatigue ${k.fatigue}/10 · −3`, `Yorgunluk ${k.fatigue}/10 · −3`);
    },
    group: 'Mind & Body',
    minAge: 14,
    jailOk: false,
    available: (c) => {
      const k = conditioning(c.p, c.s.year);
      return k.fatigue > 0 || !!k.injured;
    },
    lockReason: (c) => c.t('You are fresh: nothing to recover from', 'Dinçsin: toparlanacak bir şey yok'),
    run: restRun,
  },
  {
    id: 'fit_race',
    label: (c) => c.t('Run the city 10K', 'Şehir koşusuna katıl (10 km)'),
    description: (c) => (c.age < 18 ? c.t('Free for under-18s', '18 yaş altına ücretsiz') : c.t(`Entry ${c.h.fmt(wage(c, RACE_USD))} · prize money on the podium`, `Kayıt ${c.h.fmt(wage(c, RACE_USD))} · podyuma para ödülü`)),
    group: 'Mind & Body',
    minAge: 12,
    maxAge: 80,
    jailOk: false,
    available: (c) => wellEnough(c) && (c.age < 18 || c.p.money >= wage(c, RACE_USD)),
    lockReason: (c) => (wellEnough(c) ? c.t('Not enough money', 'Para yetmiyor') : illReason(c)),
    run: (c) => {
      if (c.age >= 18) {
        const fee = wage(c, RACE_USD);
        c.h.money(-fee, 'activity');
        noteSpent(c, fee);
      }
      return { event: 'base.fit_race' };
    },
  },
];

// ------------------------------------------------------------------ hard session

function stateText(c: Ctx): string {
  const k = conditioning(c.p, c.s.year);
  const cap = loadCap(c.age);
  const inj = k.injured === 'tear' ? c.t(' A torn muscle is still healing.', ' Yırtık bir kas hâlâ iyileşiyor.') : k.injured === 'strain' ? c.t(' A strained muscle still aches.', ' Zorlanmış bir kas hâlâ sızlıyor.') : '';
  const load = k.overloaded
    ? c.t(`Fatigue ${k.fatigue}/10, above the ${cap} your body takes at ${c.age}.`, `Yorgunluk ${k.fatigue}/10; ${c.age} yaşında vücudun ${cap}'e kadar kaldırıyor.`)
    : c.t(`Fatigue ${k.fatigue}/10 (your limit at ${c.age}: ${cap}).`, `Yorgunluk ${k.fatigue}/10 (${c.age} yaşında sınırın: ${cap}).`);
  return c.t(`Conditioning ${Math.round(k.value)}/100. `, `Kondisyon ${Math.round(k.value)}/100. `) + load + inj;
}

const HARD_WIN: Pair[] = [
  ['Intervals until your lungs burned, then one more. You walked home taller.', 'Ciğerlerin yanana kadar interval, sonra bir tane daha. Eve daha dik yürüdün.'],
  ['The heaviest session of your year. You were sore for three days and proud for longer.', 'Yılın en ağır antrenmanı. Üç gün ağrıdın, daha uzun süre gurur duydun.'],
  ['Hill sprints at dawn. Nobody saw it, and it counted anyway.', 'Şafakta yokuş koşuları. Kimse görmedi ama yine de sayıldı.'],
];

const hardEvent: EventDef = {
  id: 'base.fit_hard',
  category: 'health',
  weight: 0,
  maxPerLife: 999,
  repeat: 'repeatable',
  title: tt('A hard session', 'Yoğun bir antrenman'),
  text: (c) => {
    const risk = Math.round(injuryRisk(c.p, c.s.year) * 100);
    return stateText(c) + c.t(` Pushing hard now carries a ${risk}% chance of injury.`, ` Şimdi yüklenirsen sakatlanma ihtimali %${risk}.`);
  },
  choices: [
    opt('push', (c) => c.t(`Push hard (+${n1(c, sessionGain(c.p, c.s.year, 'hard'))} conditioning)`, `Yüklen (+${n1(c, sessionGain(c.p, c.s.year, 'hard'))} kondisyon)`), (c) => {
      const before = conditioning(c.p, c.s.year).value;
      const r = addTraining(c, 'hard');
      if (r.injured) {
        c.h.stat('health', r.injured === 'tear' ? -8 : -4);
        c.h.stat('happiness', -3);
        const until = fitnessOf(c.p, c.s.year).injury?.until ?? c.s.year + 1;
        return r.injured === 'tear'
          ? c.t(`Something tore in the last set. Two years before it is right, unless you rest it (heals by ${until}).`, `Son sette bir şey yırtıldı. Dinlendirmezsen düzelmesi iki yıl sürecek (${until}'e kadar).`)
          : c.t('A muscle pulled halfway through. Ice, a limp and a year of taking it easy.', 'Yarı yolda bir kas zorlandı. Buz, biraz topallama ve bir yıl yavaş gitmek.');
      }
      c.h.stat('health', 3);
      c.h.stat('looks', 1);
      return rotate(c, 'fit.hard', HARD_WIN) + kondLine(c, before);
    }, { tone: (c) => (conditioning(c.p, c.s.year).injured ? 'bad' : 'good') }),
    opt('steady', (c) => c.t(`Keep it moderate (+${n1(c, sessionGain(c.p, c.s.year, 'home'))}, no risk)`, `Ölçülü çalış (+${n1(c, sessionGain(c.p, c.s.year, 'home'))}, risksiz)`), (c) => {
      const before = conditioning(c.p, c.s.year).value;
      addTraining(c, 'home');
      c.h.stat('health', 1);
      return c.t('You kept the pace you could hold. Not heroic, and nothing hurts tomorrow.', 'Sürdürebileceğin tempoda kaldın. Kahramanca değil ama yarın hiçbir yerin ağrımayacak.') + kondLine(c, before);
    }),
    opt('physio', (c) => c.t(`See a physio (${c.h.fmt(wage(c, PHYSIO_USD))})`, `Fizyoterapiste git (${c.h.fmt(wage(c, PHYSIO_USD))})`), (c) => {
      const fee = wage(c, PHYSIO_USD);
      c.h.money(-fee, 'health');
      noteSpent(c, fee);
      restFitness(c);
      c.h.stat('health', 2);
      return c.t('Six sessions of physio and a sheet of exercises. The injury is on its way out.', 'Altı seans fizik tedavi ve bir sayfa egzersiz. Sakatlık yolun sonunda.');
    }, {
      hidden: (c) => !conditioning(c.p, c.s.year).injured,
      requires: (c) => c.p.money >= wage(c, PHYSIO_USD),
      requiresLabel: 'Not enough money',
    }),
    opt('rest', ['Skip it and rest', 'Bırak, dinlen'], restRun),
  ],
};

// ------------------------------------------------------------------ the city race

type Pace = 'even' | 'fast' | 'easy';

/** Race power: conditioning, less fatigue and injury. The pace adds its own swing. No RNG. */
export function racePower(c: Ctx): number {
  const k = conditioning(c.p, c.s.year);
  return k.value - (k.overloaded ? 12 : 0) - (k.injured === 'tear' ? 30 : k.injured === 'strain' ? 15 : 0) - (c.age > 50 ? (c.age - 50) * 0.5 : 0);
}

function raceWhy(c: Ctx): string {
  const k = conditioning(c.p, c.s.year);
  const bits: string[] = [];
  bits.push(c.t(`conditioning ${Math.round(k.value)}`, `kondisyon ${Math.round(k.value)}`));
  if (k.overloaded) bits.push(c.t('tired legs from too much training', 'fazla antrenmandan yorgun bacaklar'));
  if (k.injured) bits.push(c.t('an injury not yet healed', 'henüz iyileşmemiş bir sakatlık'));
  if (k.regular) bits.push(c.t('years of regular training', 'yıllardır düzenli spor'));
  return c.t(` (What decided it: ${bits.join(', ')}.)`, ` (Belirleyen: ${bits.join(', ')}.)`);
}

function runRace(c: Ctx, pace: Pace): string {
  const k = conditioning(c.p, c.s.year);
  const power = racePower(c);
  // one roll per race, whatever the pace
  const roll = c.rng.int(-8, 8);
  let score = power + roll;
  if (pace === 'fast') score += power >= 65 ? 8 : -12;
  if (pace === 'easy') score = Math.min(score, 62);
  const f = fitnessOf(c.p, c.s.year);
  if (k.injured && pace === 'fast') {
    c.h.stat('health', -4);
    f.injury = { kind: 'tear', until: c.s.year + 2 };
  }
  let line: string;
  if (score >= 82) {
    const prize = wage(c, RACE_PRIZE_USD);
    c.h.money(prize, 'activity');
    noteWon(c, prize);
    c.h.stat('happiness', 8);
    c.h.flag('fit_podium');
    line = c.t(`On the podium! A medal, a handshake from the mayor and ${c.h.fmt(prize)} in prize money.`, `Podyumdasın! Bir madalya, belediye başkanıyla tokalaşma ve ${c.h.fmt(prize)} ödül.`);
  } else if (score >= 62) {
    c.h.stat('happiness', 5);
    line = c.t('A strong time, in the top tenth of the field. Your name is in the results list in bold.', 'Güçlü bir derece; koşanların en hızlı onda birindesin. Adın sonuç listesinde kalın harflerle.');
  } else if (score >= 38) {
    c.h.stat('happiness', 3);
    line = pace === 'easy' ? c.t('You jogged it, chatted at the water stations and finished smiling.', 'Keyfine koştun, su istasyonlarında sohbet ettin ve gülümseyerek bitirdin.') : c.t('Middle of the pack, and you finished. The medal is the same for everyone.', 'Kalabalığın ortasında bitirdin. Madalya herkese aynı.');
  } else {
    c.h.stat('happiness', -2);
    line = c.t('You walked the last three kilometres. The sweeper bus kept you company.', 'Son üç kilometreyi yürüdün. Toplama otobüsü sana eşlik etti.');
  }
  if (k.injured && pace === 'fast') line += c.t(' Racing on the injury made it worse.', ' Sakatlıkla hızlı koşmak işi kötüleştirdi.');
  f.load = Math.min(10, f.load + 2);
  return line + raceWhy(c) + c.t(` Sport this life: ${c.h.fmt(f.spent)} spent, ${c.h.fmt(f.won)} won.`, ` Bu hayatta spora harcanan: ${c.h.fmt(f.spent)}, kazanılan: ${c.h.fmt(f.won)}.`);
}

const raceEvent: EventDef = {
  id: 'base.fit_race',
  category: 'health',
  weight: 0,
  maxPerLife: 999,
  repeat: 'repeatable',
  title: tt('Race morning', 'Koşu sabahı'),
  text: (c) => stateText(c) + c.t(' The start gun is in ten minutes. How will you run it?', ' Start silahına on dakika var. Nasıl koşacaksın?'),
  choices: [
    opt('even', ['Hold an even pace', 'Temponu koru'], (c) => runRace(c, 'even')),
    opt('fast', ['Go out fast', 'Baştan bas'], (c) => runRace(c, 'fast')),
    opt('easy', ['Just enjoy it', 'Keyfine koş'], (c) => runRace(c, 'easy')),
  ],
};

export const fitnessEvents: EventDef[] = [hardEvent, raceEvent];

// ------------------------------------------------------------------ yearly step and the card

export function fitnessOnYear(c: Ctx): void {
  const r = fitnessYearStep(c.p, c.s.year);
  if (r?.healed) c.h.log(r.healed === 'tear' ? c.t('The torn muscle has finally healed.', 'Yırtık kas sonunda iyileşti.') : c.t('The strained muscle no longer bothers you.', 'Zorlanan kas artık rahatsız etmiyor.'), 'good');
}

/** The conditioning card on the Mind & Body tab. No RNG. */
export function fitnessPanel(s: GameState): PackPanel | null {
  const p = s.player;
  const age = s.year - p.birthYear;
  if (age < 10 || p.jailYears > 0) return null;
  const tr = s.lang === 'tr';
  const k = conditioning(p, s.year);
  const f = peekFitness(p);
  const rows: PackPanel['rows'] = [];
  rows.push({ label: tr ? 'Kondisyon' : 'Conditioning', value: `${Math.round(k.value)}/100`, tone: k.value >= 65 ? 'good' : k.value < 35 ? 'bad' : undefined });
  const streak = f?.streak ?? 0;
  rows.push({ label: tr ? 'Alışkanlık' : 'Habit', value: k.regular ? (tr ? `Düzenli · ${streak} yıl` : `Regular · ${streak} years`) : f && f.yr === s.year && f.n > 0 ? (tr ? `Bu yıl ${f.n} antrenman` : `${f.n} sessions this year`) : tr ? 'Yok' : 'None' });
  rows.push({ label: tr ? 'Yorgunluk' : 'Fatigue', value: `${k.fatigue}/10`, tone: k.overloaded ? 'bad' : undefined });
  if (k.injured) rows.push({ label: tr ? 'Sakatlık' : 'Injury', value: k.injured === 'tear' ? (tr ? 'Kas yırtığı' : 'Torn muscle') : tr ? 'Kas zorlanması' : 'Strain', tone: 'bad' });
  if (age >= 18) {
    const fee = fmtMoney(Math.round(memberUsd(age) * getCountry(p.countryId).wageFactor), p.countryId, s.lang);
    rows.push({ label: tr ? 'Salon üyeliği' : 'Gym membership', value: isMember(p, s.year) ? (tr ? 'Bu yıl ödendi' : 'Paid this year') : tr ? `Yok · yıllık ${fee}` : `None · ${fee}/yr` });
  }
  if (f && (f.spent > 0 || f.won > 0)) {
    const money = (n: number) => fmtMoney(n, p.countryId, s.lang);
    rows.push({ label: tr ? 'Spor bu hayatta' : 'Sport this life', value: tr ? `${money(f.spent)} harcandı · ${money(f.won)} kazanıldı` : `${money(f.spent)} spent · ${money(f.won)} won` });
  }
  const note = k.injured
    ? tr
      ? 'Sakatken yüklenmek riski büyütür. Dinlen ya da fizyoterapiye git.'
      : 'Pushing while injured raises the risk. Rest or see a physio.'
    : k.overloaded
      ? tr
        ? 'Yükün sınırını aştı: ilerleme yarıya indi. Bir dinlenme işe yarar.'
        : 'Your load is over the limit: gains are halved. A rest pays off.'
      : tr
        ? 'Yılda en az iki antrenman kondisyonu korur. Kondisyon koşuyu, salon yarışmasını ve üniformalı işlerin fiziki testini etkiler.'
        : 'Two sessions a year keep conditioning up. It counts in the race, the gym contest and the physical test for uniformed jobs.';
  return { group: 'Mind & Body', title: tr ? 'Kondisyon' : 'Conditioning', rows, note };
}
