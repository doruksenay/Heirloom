import type { ActivityDef, ChoiceDef, Ctx, EventDef, PackPanel } from '../types';
import type { GameState, Player } from '../../engine/types';
import type { RibbonDef } from '../../engine/ribbons';
import { promoteAnyway } from '../../engine/context';
import { cityName } from '../../engine/places';
import { acc, atAcademy, cap, dat, gen, kin, loc, wage } from './util';
import { didBefore, markDone, rotate, rotateWith, say, type Pair } from './lines';
import { demote, inCareer } from './activities-careers';
import { compact } from './fame-state';
import { acuteIllness, condName, healthOf } from '../health/state';
import { illReason, wellEnough } from './fitness';
import { conditioning, conditionWord, fightCondition, fightTraining } from './fight-condition';
import { tiredForHard } from './fitness-state';
import {
  AM,
  ARENA,
  CHAMP,
  COACH_JOB,
  DISC_NAME,
  DISCS,
  FIGHT_JOB,
  LEAGUE,
  PRO,
  RANK_MAX,
  RANKED,
  TITLE_RANK,
  UNDISPUTED,
  discOfJob,
  fightLegacyOf,
  fightOf,
  hasFought,
  isFightCoach,
  isFighter,
  peekFight,
  recordLine,
  recordOf,
  type Bout,
  type BoutKind,
  type Disc,
  type FightExt,
  type FightLegacy,
  type FightNight,
  type Opp,
  type Prep,
  type Style,
  type Tactic,
} from './fight-state';

// Combat sports (free base pack, Doruk's MVP exception to the feature freeze): boxing, kickboxing and MMA as one career
// with three branches. A kid or an adult trains at a fight gym, enters amateur tournaments, gets invited onto the
// amateur circuit (the job), turns pro, climbs the made-up world rankings, fights for a belt and defends it, and one
// day hangs up the gloves to train others or open a gym. The year's main fight is a three-round mini-game (each round
// is an event; ChoiceDef.next opens the next one): read the opponent's style, listen to your corner, pick a tactic.
// Injuries go into the health system, damage adds up over a career, the first belt becomes a family heirloom, and the
// family remembers (fight_fam* flags carry to the heir, engine/dynasty.ts).

const free = (c: Ctx) => c.p.jailYears === 0;
const f = (c: Ctx) => fightOf(c.p);
const disc = (c: Ctx): Disc => discOfJob(c.p.jobId) ?? peekFight(c.p)?.disc ?? 'boxing';
const T = (c: Ctx, p: Pair) => c.t(p[0], p[1]);
const healthOn = (c: Ctx) => c.s.enabledPacks.includes('health');

/** Can sign up as an amateur: young enough, healthy, free, and not already in another career or at university. */
export const canCompete = (c: Ctx) =>
  c.age >= 16 &&
  c.age <= 30 &&
  c.p.stats.health >= 55 &&
  free(c) &&
  !inCareer(c) &&
  c.p.school !== 'university' &&
  !atAcademy(c) &&
  !c.p.retired &&
  !doneFighting(c);

/** Retired, banned, or a professional who has left the sport: the amateur circuit is closed (playtest round 7, #62). */
function doneFighting(c: Ctx): boolean {
  const st = peekFight(c.p);
  return c.h.has('fx_banned') || (!!st && (st.retired !== undefined || (!isFighter(c) && (st.peak >= PRO || st.w + st.l + st.d > 0))));
}

// ------------------------------------------------------------------ names

/** Opponents' ring names: [English, Turkish] nicknames and international surnames. */
const NICKS: Pair[] = [
  ['The Hammer', 'Çekiç'],
  ['Iron', 'Demir Yumruk'],
  ['Hurricane', 'Kasırga'],
  ['The Butcher', 'Kasap'],
  ['Silent', 'Sessiz'],
  ['Kid', 'Velet'],
  ['The Wall', 'Duvar'],
  ['Lightning', 'Şimşek'],
  ['Bulldozer', 'Dozer'],
  ['The Professor', 'Profesör'],
  ['Wolf', 'Kurt'],
  ['Granite', 'Granit'],
  ['Cobra', 'Kobra'],
  ['The Saint', 'Aziz'],
];
const SURS = ['Okafor', 'Petrov', 'Mendes', 'Kowalski', 'Nakamura', 'Brennan', 'Haddad', 'Dubois', 'Kaya', 'Novak', 'Ivanov', 'Santos', 'Mensah', 'Fischer', 'Rossi', 'Aydın', 'Lindqvist', 'Moreno', 'Tanaka', 'Volkov'];
const oppName = (c: Ctx, o: Pick<Opp, 'nick' | 'sur'>) => c.t(`"${NICKS[o.nick][0]}" ${SURS[o.sur]}`, `"${NICKS[o.nick][1]}" ${SURS[o.sur]}`);
const sur = (o: Pick<Opp, 'sur'>) => SURS[o.sur];

/** Ring names the fans give you. */
const NICKNAMES: Pair[] = [
  ['The Storm', 'Fırtına'],
  ['Thunder', 'Gök Gürültüsü'],
  ['The Lion', 'Aslan'],
  ['Stonehands', 'Taş El'],
  ['The Ghost', 'Hayalet'],
  ['Mad Dog', 'Kuduz'],
];

/** How an opponent fights, by discipline and profile (0 fast, 1 durable but slow, 2 heavy puncher who fades). */
const STYLE: Record<Disc, Pair[]> = {
  boxing: [
    ['is quick, light on their feet and scores with a fast jab', 'hızlı, ayakları hafif ve seri cebiyle puan topluyor'],
    ['is slow, but takes a punch like a wall and keeps walking forward', 'yavaş ama duvar gibi yumruk kaldırıyor ve hep öne yürüyor'],
    ['hits very hard, but tires after the early rounds', 'çok sert vuruyor ama ilk rauntlardan sonra yoruluyor'],
  ],
  kickboxing: [
    ['moves fast, kicks from range and never stands still', 'hızlı hareket ediyor, mesafeden tekmeliyor ve hiç yerinde durmuyor'],
    ['is slow but tough, and walks straight through kicks', 'yavaş ama sağlam; tekmeleri yiyip yürümeye devam ediyor'],
    ['throws heavy low kicks and big hooks, and fades late', 'ağır alçak tekmeler ve büyük kroşeler atıyor, sonlara doğru sönüyor'],
  ],
  mma: [
    ['is a fast striker who circles on the outside', 'dışarıda dönen hızlı bir vurucu'],
    ['is a slow, durable wrestler who grinds you against the cage', 'seni kafese yaslayıp ezen, yavaş ama dayanıklı bir güreşçi'],
    ['comes out swinging like the bar is closing, and gasses early', 'bar kapanıyormuş gibi savurarak çıkıyor ve erken yoruluyor'],
  ],
};
/** Profile names and what the tape says about them (shown on the fight card). */
export const PROFILE: Pair[] = [
  ['Fast and technical', 'Hızlı teknisyen'],
  ['Durable but slow', 'Dayanıklı ama yavaş'],
  ['Heavy puncher', 'Ağır yumruklu'],
];
const TRAITS: Pair[] = [
  ['speed high, power light, chin weak, gas good', 'hız yüksek, yumruk hafif, çene zayıf, nefes iyi'],
  ['speed low, power medium, chin iron, gas medium', 'hız düşük, yumruk orta, çene demir gibi, nefes orta'],
  ['speed medium, power very heavy, chin medium, gas short', 'hız orta, yumruk çok sert, çene orta, nefes kısa'],
];
/** An opponent's gas tank by profile, against yours in the last round. */
const OPP_GAS = [70, 55, 35];
/** What each tactic costs your tank in one round. */
const GAS_COST: Record<Tactic, number> = { press: 22, allin: 28, box: 14, guard: 8 };

/**
 * Why a round went the way it did. The sign says whether it helps you (+1) or them (-1); the explanation after the
 * fight picks the reasons that match the result.
 */
export const REASON: { sign: 1 | -1; t: Pair; alt?: Partial<Record<Disc, Pair>> }[] = [
  /* 0 */ { sign: 1, t: ['You kept your distance from the fast one, and your jab banked the points.', 'Hızlı rakibe karşı mesafeyi korudun; cebin puanları topladı.'], alt: {
    kickboxing: ['You kept your distance from the fast one, and your kicks banked the points.', 'Hızlı rakibe karşı mesafeyi korudun; tekmelerin puanları topladı.'],
    mma: ['You kept your distance from the fast one, and your strikes banked the points.', 'Hızlı rakibe karşı mesafeyi korudun; vuruşların puanları topladı.'],
  } },
  /* 1 */ { sign: -1, t: ['You chased the fast one; they made you miss and countered.', 'Hızlı rakibi kovaladın; seni boşa attırıp kontra vurdu.'] },
  /* 2 */ { sign: -1, t: ['You covered up and waited; the fast one stacked up points.', 'Kapanıp bekledin; hızlı rakip puanları üst üste koydu.'] },
  /* 3 */ { sign: 1, t: ['You put the slow, durable one under pressure; there was nowhere for them to go.', 'Yavaş ama dayanıklı rakibe baskı kurdun; kaçacak yeri yoktu.'] },
  /* 4 */ { sign: -1, t: ['Your jabs landed, but the durable one just walked through them.', 'Ceplerin yerini buldu ama dayanıklı rakip hiç umursamadan yürüdü.'], alt: {
    kickboxing: ['Your kicks landed, but the durable one just walked through them.', 'Tekmelerin yerini buldu ama dayanıklı rakip hiç umursamadan yürüdü.'],
    mma: ['Your strikes landed, but the durable one just walked through them.', 'Vuruşların yerini buldu ama dayanıklı rakip hiç umursamadan yürüdü.'],
  } },
  /* 5 */ { sign: -1, t: ['You gave the slow one time and space, and they used it.', 'Yavaş rakibe zaman ve alan verdin; o da bunu kullandı.'] },
  /* 6 */ { sign: 1, t: ['You stayed tight against the puncher and caught them coming in.', 'Sert vurana karşı kapalı durdun ve gelirken yakaladın.'] },
  /* 7 */ { sign: -1, t: ['You walked into the puncher\'s range too early and ate a heavy shot.', 'Sert vuranın menziline erken girdin ve ağır bir yumruk yedin.'] },
  /* 8 */ { sign: 1, t: ['The puncher was out of gas late, and you walked them down.', 'Sert vuranın nefesi sonlara doğru bitti; üstüne yürüdün.'] },
  /* 9 */ { sign: -1, t: ['The puncher was tired, and you let them rest.', 'Sert vuran yorgundu ama sen onu dinlendirdin.'] },
  /* 10 */ { sign: 1, t: ['You boxed the puncher at range and kept out of trouble.', 'Sert vuranla mesafeden boks yaptın, beladan uzak durdun.'], alt: {
    kickboxing: ['You kicked the puncher from range and kept out of trouble.', 'Sert vuranı mesafeden tekmeledin, beladan uzak durdun.'],
    mma: ['You hit the puncher, moved off and kept out of trouble.', 'Sert vurana vurup çıktın, beladan uzak durdun.'],
  } },
  /* 11 */ { sign: -1, t: ['You ran out of gas; your hands felt like bricks.', 'Nefesin kesildi; ellerin tuğla gibi ağırlaştı.'] },
  /* 12 */ { sign: 1, t: ['Your conditioning carried you: in the last round you were the fresher one.', 'Kondisyonun seni taşıdı: son rauntta daha taze olan sendin.'] },
  /* 13 */ { sign: -1, t: ['In the last round they were fresher than you.', 'Son rauntta onlar senden daha tazeydi.'] },
  /* 14 */ { sign: 1, t: ['On craft alone you were the better fighter.', 'Teknik olarak ondan iyiydin.'] },
  /* 15 */ { sign: -1, t: ['On craft alone they were a level above you.', 'Teknik olarak senden bir seviye yukarıdaydı.'] },
];

/** A reason in the words of the fighter's own sport. */
const reason = (c: Ctx, i: number) => T(c, REASON[i].alt?.[disc(c)] ?? REASON[i].t);

interface Matchup {
  /** Change to the round's win chance. */
  p: number;
  /** Index into REASON. */
  why: number;
  /** Extra damage you take if you lose the round, and damage you fail to deal if you win it. */
  hurt?: number;
  soft?: number;
}

/**
 * The plan each profile asks for. Fast: keep your distance and score. Durable but slow: pressure. Puncher: stay tight
 * early, then walk them down once their gas is gone. No tactic is best against all three.
 */
export function matchup(style: Style, t: Exclude<Tactic, 'allin'>, late: boolean): Matchup {
  if (style === 0) return t === 'box' ? { p: 0.15, why: 0 } : t === 'press' ? { p: -0.12, why: 1, hurt: 1 } : { p: -0.06, why: 2 };
  if (style === 1) return t === 'press' ? { p: 0.15, why: 3 } : t === 'box' ? { p: -0.04, why: 4, soft: 1 } : { p: -0.08, why: 5 };
  if (!late) return t === 'guard' ? { p: 0.12, why: 6 } : t === 'press' ? { p: -0.12, why: 7, hurt: 1 } : { p: 0.03, why: 10 };
  return t === 'press' ? { p: 0.14, why: 8 } : t === 'guard' ? { p: 0, why: 9 } : { p: 0.06, why: 10 };
}

/** The right plan for this round (what a corner that reads the opponent well would say). */
export function bestTactic(style: Style, late: boolean): Exclude<Tactic, 'allin'> {
  const ts = ['press', 'box', 'guard'] as const;
  return ts.reduce((a, b) => (matchup(style, b, late).p > matchup(style, a, late).p ? b : a));
}

/** The corner's call for a round: right three times in four, always right after a camp built for this opponent. */
function cornerTip(c: Ctx, b: Bout): Tactic {
  const late = b.round >= b.rounds;
  if ((b.gas ?? 60) < 25 && !late) return 'guard';
  const right = bestTactic(b.opp.style, late);
  if (b.prep === 'spar') return right;
  return c.rng.chance(0.7) ? right : (['press', 'box', 'guard'] as const)[c.rng.int(0, 2)];
}

/** Tactic labels by discipline. */
const TACTIC: Record<Disc, Record<Exclude<Tactic, 'allin'>, Pair>> = {
  boxing: { press: ['Press forward', 'Baskı kur, öne yürü'], box: ['Jab and move', 'Cebi çalıştır, hareket et'], guard: ['Tie them up and counter', 'Sarıl, kontra bekle'] },
  kickboxing: { press: ['Walk them down', 'Üstüne yürü'], box: ['Kick from range', 'Mesafeden tekmele'], guard: ['Check the kicks and counter', 'Tekmeleri blokla, kontra at'] },
  mma: { press: ['Swarm them', 'Üstüne çullan'], box: ['Strike and move', 'Vur, çık, hareket et'], guard: ['Defend the takedown, stay up', 'Güreşini savun, ayakta kal'] },
};
/** What the corner shouts, by tactic. */
const CORNER: Record<Exclude<Tactic, 'allin'>, Pair> = {
  press: ['"Cut off the ring! Don\'t let them breathe!"', '"Ringi daralt! Nefes aldırma!"'],
  box: ['"Stay long! Make them miss and make them pay!"', '"Uzak dur! Boşa attır, cezasını kes!"'],
  guard: ['"Hands up, stay tight, catch them coming in!"', '"Eller yukarı, kapalı kal, gelirken yakala!"'],
};

// ------------------------------------------------------------------ fan and money helpers

/** Fans gained, slowing toward a few million (a fighter is famous, not a pop star). */
function gainFans(f: FightExt, n: number): number {
  const cap = 5_000_000;
  const got = Math.max(0, Math.round(n * Math.max(0, 1 - f.fans / cap)));
  f.fans += got;
  return got;
}

/** Pays a purse: the team (coach, manager, gym) takes 30%. Returns what reached your account. */
function payPurse(c: Ctx, usd: number): number {
  const net = Math.round(wage(c, usd) * 0.7);
  if (net > 0) {
    c.h.money(net);
    f(c).earned += net;
  }
  return net;
}

/** A condition from a fight, when the health system is on and has room. Returns its name, '' when nothing new happened. */
function injure(c: Ctx, id: 'concussion' | 'broken_arm' | 'sprained_ankle'): string {
  if (!healthOn(c)) return '';
  const h = healthOf(c.p);
  if (h.conds.length >= 3 || h.conds.some((x) => x.id === id)) return '';
  h.conds.push({ id, level: 1, since: c.s.year });
  return condName(c, id);
}
/** The sentence that names a new injury after a fight ('' without one). */
const hurtLine = (c: Ctx, name: string) => (name ? c.t(` You came out of it injured: ${name}.`, ` Maçtan sakatlıkla çıktın: ${name}.`) : '');

/** Marks the family: the heir keeps these flags (engine/dynasty.ts FAMILY_FLAG). */
function markFamily(c: Ctx, d: Disc): void {
  if (!c.h.has('fight_fam')) c.h.flag('fight_fam');
  c.h.flag(`fight_fam_${d}`);
}

// ------------------------------------------------------------------ talent and growth

/**
 * Natural ceiling of a fighter's craft, drawn once (one rng draw) when they first train. Most people top out well
 * short of a world title; a family of fighters gives a slightly better start.
 */
function talentOf(c: Ctx, st: FightExt): number {
  if (st.talent === undefined) st.talent = c.rng.int(c.h.has('fight_fam_champ') ? 72 : 62, 98);
  return st.talent;
}
/** Raises skill by n, never past the fighter's talent. */
function grow(c: Ctx, st: FightExt, n: number): void {
  st.skill = Math.max(0, Math.min(talentOf(c, st), st.skill + n));
}

// ------------------------------------------------------------------ joining

function startCareer(c: Ctx, d: Disc): void {
  const st = f(c);
  st.disc = d;
  c.h.setJob(FIGHT_JOB[d]);
  st.next = c.s.year + 1;
  st.peak = Math.max(st.peak, AM);
  delete st.invite;
  markFamily(c, d);
}

// ------------------------------------------------------------------ retirement

type Why = 'age' | 'health' | 'head' | 'choice' | 'top' | 'ban';

/** Ends the fighting career and returns the log line. The follow-up offer (coaching, a gym) opens next year. */
function retire(c: Ctx, why: Why): string {
  const st = f(c);
  const title = c.h.jobTitle() ?? '';
  const d = disc(c);
  st.peak = Math.max(st.peak, c.p.jobLevel);
  c.h.setJob(null);
  st.retired = c.s.year;
  st.why = why;
  st.after = why === 'ban' ? undefined : c.s.year + 1;
  delete st.bout;
  c.h.flag('fx_retired');
  if (why === 'top') c.h.flag('fx_retired_champ');
  const rec = st.w + st.l + st.d > 0 ? recordLine(st, c.lang === 'tr') : `${st.amW}-${st.amL}`;
  switch (why) {
    case 'age':
      return c.t(`Your body voted, and the vote was unanimous. You retired as ${title}, with a record of ${rec}.`, `Vücudun oylamaya gitti; karar oy birliğiyle çıktı. ${title} olarak, ${rec} rekorla emekli oldun.`);
    case 'health':
      return c.t(`The doctors would not clear you to fight again. Your career as ${title} ended at ${rec}.`, `Doktorlar bir daha dövüşmene izin vermedi. ${title} olarak kariyerin ${rec} rekorla bitti.`);
    case 'head':
      return c.t(`The commission would not renew your licence after the last scans. You retired as ${title}, ${rec}. It was the right call, and it still hurt.`, `Son tetkiklerden sonra federasyon lisansını yenilemedi. ${title} olarak, ${rec} rekorla bıraktın. Doğru karardı ama yine de acıttı.`);
    case 'top':
      return c.t(`You walked away as champion, belt on your shoulder, record ${rec}. Very few people get to leave like that.`, `Kemer omzunda, ${rec} rekorla şampiyon olarak bıraktın. Çok az insan böyle veda edebiliyor.`);
    case 'ban':
      return c.t(`The commission banned you for life. Your career as ${title} ended in a hearing room, not in ${T(c, ARENA[d])}.`, `Federasyon seni ömür boyu men etti. ${title} olarak kariyerin ${d === 'mma' ? 'kafeste' : 'ringde'} değil, bir disiplin kurulu odasında bitti.`);
    default:
      return c.t(`You hung up your gloves after a career as ${title}. Record: ${rec}. You kept the hand wraps.`, `${title} olarak geçen kariyerinin ardından eldivenlerini astın. Rekorun: ${rec}. Bandajları sakladın.`);
  }
}

/** A fighter's own choice to stop: from "Hang up the gloves", or a professional's "Quit your job" (activities.ts). */
export function hangUpGloves(c: Ctx): string {
  c.h.stat('happiness', -2);
  return retire(c, c.p.jobLevel >= CHAMP ? 'top' : 'choice');
}
/** Leaving the job means leaving a professional fighting career. */
export const isProFighter = (c: Ctx) => isFighter(c) && (c.p.jobLevel >= PRO || (peekFight(c.p)?.peak ?? 0) >= PRO);

// ------------------------------------------------------------------ opponents and the fight card

const OPP_SKILL: Record<BoutKind, [number, number]> = {
  am: [22, 50],
  pro: [45, 70],
  rematch: [58, 78],
  title: [80, 95],
  defense: [74, 94],
  unify: [80, 95],
};

/** The kind of the year's main fight for this fighter. One rng draw. */
function kindFor(c: Ctx, st: FightExt): BoutKind {
  const l = c.p.jobLevel;
  const r = c.rng.next();
  if (l === AM) return 'am';
  if (l >= CHAMP) return l === CHAMP && st.defenses >= 3 && !c.h.has('fx_unify_done') ? 'unify' : 'defense';
  if (l === RANKED && st.rank > 0 && st.rank <= TITLE_RANK) return 'title';
  if (st.rival && st.rival.beat > 0 && r < 0.4) return 'rematch';
  return 'pro';
}

/** Purse in US dollars before the wage factor. */
function purseFor(c: Ctx, kind: BoutKind, st: FightExt): number {
  const l = c.p.jobLevel;
  switch (kind) {
    case 'am':
      return 0;
    case 'pro':
      return l >= RANKED ? c.rng.int(12, 35) * 1000 : c.rng.int(2, 7) * 1000 + Math.min(st.w, 10) * 200;
    case 'rematch':
      return Math.round((l >= RANKED ? c.rng.int(15, 40) : c.rng.int(4, 9)) * 1300);
    case 'title':
      return c.rng.int(60, 120) * 1000;
    case 'defense':
      return (l >= UNDISPUTED ? c.rng.int(200, 400) : c.rng.int(90, 180) + st.defenses * 20) * 1000;
    case 'unify':
      return c.rng.int(250, 450) * 1000;
  }
}

function makeOpp(c: Ctx, kind: BoutKind, st: FightExt): Opp {
  if (kind === 'rematch' && st.rival) {
    return { nick: st.rival.nick, sur: st.rival.sur, style: c.rng.int(0, 2) as Style, skill: c.rng.int(...OPP_SKILL.rematch), w: c.rng.int(10, 24), l: c.rng.int(1, 5) };
  }
  const [lo, hi] = OPP_SKILL[kind];
  const pro = kind !== 'am';
  return {
    nick: c.rng.int(0, NICKS.length - 1),
    sur: c.rng.int(0, SURS.length - 1),
    style: c.rng.int(0, 2) as Style,
    skill: c.rng.int(lo, hi),
    w: pro ? c.rng.int(4, 26) : c.rng.int(2, 12),
    l: pro ? c.rng.int(0, 6) : c.rng.int(0, 5),
  };
}

const KIND_TITLE: Record<BoutKind, (c: Ctx, o: string) => string> = {
  am: (c, o) => c.t(`Amateur bout: you against ${o}.`, `Amatör maç: sen ve ${o}.`),
  pro: (c, o) => c.t(`Fight offer: ${o}.`, `Maç teklifi: ${o}.`),
  rematch: (c, o) => c.t(`The rematch: ${o} again.`, `Rövanş: yine ${o}.`),
  title: (c, o) => c.t(`Title shot! The champion, ${o}.`, `Unvan maçı! Karşında şampiyon ${o}.`),
  defense: (c, o) => c.t(`Title defence: ${o} wants your belt.`, `Unvan savunması: ${o} kemerini istiyor.`),
  unify: (c, o) => c.t(`Unification fight: you and ${o}, both champions.`, `Birleştirme maçı: sen ve ${o}, iki şampiyon.`),
};

/** Your fighting strength today: craft, this year's edge, health, conditioning, wear and age. */
function strength(c: Ctx, st: FightExt): number {
  const health = Math.max(-12, Math.min(4, (c.p.stats.health - 70) / 5));
  const age = c.age > 33 ? (c.age - 33) * 1.6 : 0;
  const camp = st.camp === c.s.year ? 5 : 0;
  // conditioning (fitness pilot's readiness, -10..+10): a separate axis from health
  const ready = fightCondition(c.p, c.s.year).readiness;
  return st.skill + (st.edge ?? 0) + camp + health + ready - st.head * 0.8 - age;
}

interface RoundRead {
  p: number;
  /** Reasons for this round (REASON indices). */
  why: number[];
  hurt: number;
  soft: number;
}

/** Chance to win a round with a tactic, and why. No rng. */
function readRound(c: Ctx, st: FightExt, b: Bout, t: Tactic): RoundRead {
  const gap = strength(c, st) - b.opp.skill;
  let p = 0.5 + gap / 60;
  const why: number[] = [];
  let hurt = 0;
  let soft = 0;
  const late = b.round >= b.rounds;
  if (t !== 'allin') {
    const m = matchup(b.opp.style, t, late);
    p += m.p;
    why.push(m.why);
    hurt = m.hurt ?? 0;
    soft = m.soft ?? 0;
  }
  if (Math.abs(gap) >= 6) why.push(gap > 0 ? 14 : 15);
  const gas = b.gas ?? 60;
  if (gas < 25) {
    p -= 0.1;
    why.push(11);
  } else if (late) {
    const edge = Math.max(-0.12, Math.min(0.12, (gas - OPP_GAS[b.opp.style]) / 200));
    p += edge;
    if (edge >= 0.05) why.push(12);
    else if (edge <= -0.05) why.push(13);
  }
  return { p: Math.max(0.08, Math.min(0.92, p)), why, hurt, soft };
}

/** Chance to win a round with a tactic. */
export function roundOdds(c: Ctx, st: FightExt, b: Bout, t: Tactic): number {
  return readRound(c, st, b, t).p;
}

// ------------------------------------------------------------------ resolving a fight

type Outcome = 'koW' | 'decW' | 'draw' | 'decL' | 'koL';

/** Applies a finished main fight and returns the log line. */
function finish(c: Ctx, out: Outcome, tuneup = false): string {
  const st = f(c);
  const b = st.bout!;
  const d = disc(c);
  const o = oppName(c, b.opp);
  const am = b.kind === 'am';
  const won = out === 'koW' || out === 'decW';
  const lost = out === 'koL' || out === 'decL';
  delete st.bout;
  delete st.edge;
  st.declined = 0;
  st.next = c.s.year + (c.rng.chance(0.5) ? 1 : 2);

  // the record
  if (am) {
    if (won) st.amW++;
    else if (lost) st.amL++;
  } else {
    if (won) st.w++;
    else if (lost) st.l++;
    else st.d++;
    if (out === 'koW') st.ko++;
    if (out === 'koL') st.koL++;
  }

  // body
  const hurtHp = c.rng.int(1, 4) + (out === 'koL' ? 5 : 0) + (b.hurt >= 4 ? 2 : 0);
  c.h.stat('health', -hurtHp);
  st.head += out === 'koL' ? 2 : lost && b.hurt >= 4 ? 1 : 0;
  let hurtName = '';
  if (out === 'koL' && c.rng.chance(0.4)) hurtName = injure(c, 'concussion');
  else if (c.rng.chance(0.06)) hurtName = injure(c, d === 'kickboxing' ? 'sprained_ankle' : 'broken_arm');

  // skill: a fight teaches more than a month in the gym
  grow(c, st, lost ? 1 : c.rng.chance(0.5) ? 1 : 0);

  // money and fans
  const purseUsd = Math.round(b.usd * (won ? (out === 'koW' ? 1.1 : 1) : lost ? 0.6 : 0.8));
  const net = payPurse(c, purseUsd);
  const FAN_BASE: Record<BoutKind, number> = { am: 300, pro: 2500, rematch: 6000, title: 60000, defense: 80000, unify: 250000 };
  const fans = gainFans(st, FAN_BASE[b.kind] * (out === 'koW' ? 1.5 : won ? 1 : 0.3) * (b.callout ? 1.4 : 1));
  c.h.stat('happiness', won ? 8 : lost ? -6 : 1);

  // rankings and rungs
  let step = '';
  const l = c.p.jobLevel;
  if (b.kind === 'title') {
    if (won) {
      promoteAnyway(c);
      st.titles++;
      st.defenses = 0;
      st.rank = 0;
      step = winBelt(c, d, o);
    } else st.rank = c.rng.int(5, 9);
  } else if (b.kind === 'defense') {
    if (won) st.defenses++;
    else if (lost) {
      demote(c);
      if (l >= UNDISPUTED) demote(c);
      st.rank = c.rng.int(4, 8);
      st.defenses = 0;
      step = c.t(' The belt went home with someone else.', ' Kemer başkasıyla eve gitti.');
    }
  } else if (b.kind === 'unify') {
    c.h.flag('fx_unify_done');
    if (won) {
      promoteAnyway(c);
      st.defenses = 0;
      c.h.flag('fight_fam_champ');
      step = c.t(` Every belt in the division is yours now: ${c.h.jobTitle()}.`, ` Sıklettaki bütün kemerler artık senin: ${c.h.jobTitle()}.`);
    } else st.defenses = 0;
  } else if (!am) {
    if (b.kind === 'rematch' && st.rival) {
      if (won) {
        step = c.t(` That settles it with ${sur(st.rival)}.`, ` ${sur(st.rival)} meselesi kapandı.`);
        delete st.rival;
      } else if (lost) st.rival.beat++;
    }
    // a tune-up wins nothing in the rankings (a loss still costs)
    if (l === PRO && won && !tuneup && st.w >= 10 && st.w >= (st.w + st.l) * 0.75) {
      promoteAnyway(c);
      st.rank = c.rng.int(11, RANK_MAX);
      step = c.t(` You broke into the world rankings at number ${st.rank}. New title: ${c.h.jobTitle()}.`, ` Dünya sıralamasına ${st.rank}. sıradan girdin. Yeni unvanın: ${c.h.jobTitle()}.`);
    } else if (l === RANKED && !(tuneup && won)) {
      if (won) st.rank = Math.max(1, st.rank - c.rng.int(1, 3));
      else if (lost) st.rank += c.rng.int(3, 5);
      if (st.rank > RANK_MAX) {
        demote(c);
        st.rank = 0;
        step = c.t(' You dropped out of the rankings.', ' Sıralamanın dışına düştün.');
      } else if (won) step = st.rank <= TITLE_RANK ? c.t(` You are number ${st.rank} now. The champion's team has stopped returning calls.`, ` Artık ${st.rank} numarasın. Şampiyonun ekibi telefonlara çıkmamaya başladı.`) : c.t(` Up to number ${st.rank} in the rankings.`, ` Sıralamada ${st.rank} numaraya yükseldin.`);
    }
    if (lost && !st.rival && b.kind === 'pro' && c.rng.chance(0.5)) st.rival = { nick: b.opp.nick, sur: b.opp.sur, beat: 1 };
  }
  st.peak = Math.max(st.peak, c.p.jobLevel);

  // the line
  const cash = net > 0 ? c.t(` Your share of the purse: ${c.h.fmt(net)}.`, ` Ekibin payı düştükten sonra hesabına ${c.h.fmt(net)} yattı.`) : '';
  const fanLine = fans >= 1000 ? c.t(` ${compact(fans, 'en')} new fans.`, ` ${compact(fans, 'tr')} yeni hayran.`) : '';
  const rec = am ? `${st.amW}-${st.amL}` : recordOf(st);
  const res = resultLine(c, out, o, d, am, rec);
  rememberNight(st, b, out, c.s.year);
  return `${res}${hurtLine(c, hurtName)}${step}${explain(c, b, out)}${cash}${fanLine}`;
}

/**
 * Keeps the most memorable night of the career (the family will tell it later): a unification win, a title won, a
 * knockout in a defence, a comeback, a title fight lost on the cards, a first knockout as a pro.
 */
function rememberNight(st: FightExt, b: Bout, out: Outcome, year: number): void {
  const won = out === 'koW' || out === 'decW';
  // behind on the cards after a round and won anyway
  const comeback = won && b.down === true;
  let score = 0;
  if (b.kind === 'unify' && won) score = 6;
  else if (b.kind === 'title' && won) score = 5;
  else if (b.kind === 'defense' && out === 'koW') score = 4;
  else if (comeback && b.kind !== 'am') score = 3;
  else if ((b.kind === 'title' || b.kind === 'unify') && !won) score = 2;
  else if (b.kind !== 'am' && out === 'koW' && st.ko === 1) score = 1;
  if (!score || (st.night && st.night.score > score)) return;
  st.night = { year, kind: b.kind, nick: b.opp.nick, sur: b.opp.sur, style: b.opp.style, out, comeback: comeback || undefined, score };
}

function resultLine(c: Ctx, out: Outcome, o: string, d: Disc, am: boolean, rec: string): string {
  const r = c.rng.int(0, 1);
  const recT = c.t(`Record: ${rec}.`, `Rekorun: ${rec}.`);
  switch (out) {
    case 'koW':
      return r
        ? c.t(`You dropped ${o} with a shot you will be watching on your phone for years. KO! ${recT}`, `${acc(o)} yıllarca telefonundan izleyeceğin bir vuruşla yere serdin. Nakavt! ${recT}`)
        : c.t(`The referee jumped in to save ${o}. You won ${am ? 'inside the distance' : 'by stoppage'}! ${recT}`, `Hakem ${acc(o)} kurtarmak için araya girdi. Maçı erken bitirdin! ${recT}`);
    case 'decW':
      return r
        ? c.t(`All three judges had it for you. A clear win over ${o}. ${recT}`, `Üç hakem de seni önde gördü. ${o} karşısında net bir galibiyet. ${recT}`)
        : c.t(`Close, ugly and yours: a points win over ${o}. ${recT}`, `Çekişmeli, çirkin ve senin: ${o} karşısında puanla galibiyet. ${recT}`);
    case 'draw':
      return c.t(`The judges could not split you and ${o}. A draw, and two very unhappy corners. ${recT}`, `Hakemler seni ve ${acc(o)} ayıramadı. Berabere; iki köşe de hiç memnun değil. ${recT}`);
    case 'decL':
      return r
        ? c.t(`You went the distance, but the judges gave it to ${o}. ${recT}`, `Maçı sonuna kadar götürdün ama hakemler ${dat(o)} verdi. ${recT}`)
        : c.t(`${cap(o)} won on points. You will be replaying round two in your head for a month. ${recT}`, `${cap(o)} puanla kazandı. İkinci raundu bir ay boyunca kafanda tekrar oynatacaksın. ${recT}`);
    case 'koL':
      return c.t(`${cap(o)} caught you clean. You woke up looking at the lights of ${T(c, ARENA[d])}. ${recT}`, `${cap(o)} seni tam yakaladı. Gözlerini ${d === 'mma' ? 'kafesin' : 'ringin'} ışıklarına açtın. ${recT}`);
  }
}

/** First title in a discipline: the belt joins the family's heirlooms (a trophy: +happiness every year). */
function winBelt(c: Ctx, d: Disc, opp: string): string {
  c.h.flag('fx_champ');
  c.h.flag('fight_fam_champ');
  c.h.achieve('fx_champion');
  const key = `fx_belt_${d}`;
  const line = c.t(` You are the ${LEAGUE[d][0]} champion: ${c.h.jobTitle()}!`, ` Artık ${LEAGUE[d][1]} şampiyonusun: ${c.h.jobTitle()}!`);
  if (c.h.has(key)) return line;
  c.h.flag(key);
  const name = c.t(`${LEAGUE[d][0]} belt`, `${LEAGUE[d][1]} kemeri`);
  const who = c.p.firstName;
  c.h.addHeirloom('trophy', name, c.t(`${who} won it in ${c.s.year} against ${opp} and slept with it on the pillow that night.`, `${who} onu ${c.s.year} yılında ${acc(opp)} yenerek kazandı ve o gece yastığının yanında uyudu.`));
  return line;
}

/** A quick bout with no mini-game (tune-ups, the yearly undercard). Returns the outcome. */
function quickBout(c: Ctx, st: FightExt, oppSkill: number): Outcome {
  const p = Math.max(0.1, Math.min(0.92, 0.55 + (strength(c, st) - oppSkill) / 60));
  const r = c.rng.next();
  if (r < p) return c.rng.chance(0.4) ? 'koW' : 'decW';
  if (r < p + 0.04) return 'draw';
  return c.rng.chance(0.3) ? 'koL' : 'decL';
}

// ------------------------------------------------------------------ the main fight (scheduled) and its rounds

const ROUND_NOTE: Pair[] = [
  ['You took that round clearly.', 'O raundu açık farkla aldın.'],
  ['You edged that round.', 'O raundu kıl payı aldın.'],
  ['That round was theirs.', 'O raunt rakibindi.'],
  ['You got hurt in that round and only just made it to your stool.', 'O raunt sarsıldın ve taburene zor ulaştın.'],
  ['You hurt them badly in that round. They are breathing through their mouth.', 'O raunt rakibini fena sarstın. Ağzından nefes alıyor.'],
];

/** A camp's cost: sparring partners and a strength coach. The club pays most of it for an amateur. */
export function campFee(c: Ctx): number {
  const b = f(c).bout;
  const usd = !b || b.kind === 'am' ? 150 : Math.max(800, Math.round(b.usd * 0.08));
  return wage(c, usd);
}

/**
 * Signs for the fight with a camp. The usual camp is free. A camp built for this opponent (sparring partners who fight
 * like them) makes the corner's read right every round and adds a little edge. A conditioning camp fills your tank
 * for the late rounds, but an older or overtrained body can break in it. The fee is paid here, once.
 */
function startBout(c: Ctx, prep: Prep): string {
  const st = f(c);
  const b = st.bout!;
  const k = fightCondition(c.p, c.s.year);
  b.prep = prep;
  b.gas = k.value;
  b.why = [];
  let line = '';
  if (prep !== 'std') c.h.money(-campFee(c), 'work');
  if (prep === 'spar') {
    st.edge = (st.edge ?? 0) + 2;
    b.tip = bestTactic(b.opp.style, false);
    line = c.t('Two sparring partners who fight just like them, every day for six weeks. You know this fight by heart.', 'Altı hafta boyunca her gün tam onun gibi dövüşen iki sparing partneri. Bu maçı ezbere biliyorsun.');
  } else if (prep === 'cardio') {
    // a hard camp: its load and its one injury roll are booked in fitness-state (age, load and an old injury raise the
    // risk there), so the camp's fatigue is counted once and later readers (the fight's strength) see it
    if (fightTraining(c, 'camp').injured) {
      c.h.stat('health', -4);
      b.gas = Math.max(0, k.value - 10);
      line = c.t('You pushed too hard in week four and pulled something. You will walk out tired.', 'Dördüncü haftada fazla yüklendin ve bir yerini zorladın. Ringe yorgun çıkacaksın.');
    } else {
      b.gas = Math.min(100, k.value + 15);
      line = c.t('Hill sprints, rounds on rounds, a strict diet. Your lungs will last longer than theirs.', 'Yokuş koşuları, üst üste rauntlar, sıkı bir diyet. Ciğerlerin onunkinden uzun dayanacak.');
    }
  }
  b.round = 1;
  return line;
}

const card: EventDef = {
  id: 'base.job_fx_card',
  category: 'work',
  scheduled: true,
  noRewind: true,
  when: (c) => isFighter(c) && c.p.stats.health >= 20,
  setup: (c) => {
    const st = f(c);
    if (st.bout && st.bout.round === 0) return;
    const kind = kindFor(c, st);
    const opp = makeOpp(c, kind, st);
    const callout = c.h.has('fx_callout');
    let usd = purseFor(c, kind, st);
    if (callout) usd = Math.round(usd * 1.3);
    st.bout = { kind, opp, usd, round: 0, rounds: 3, me: 0, them: 0, hurt: 0, dealt: 0, tip: 'box', note: -1, callout };
    // the corner reads the opponent right three times in four
    st.bout.tip = cornerTip(c, st.bout);
    c.h.unflag('fx_callout');
  },
  title: (c) => {
    const b = f(c).bout!;
    return KIND_TITLE[b.kind](c, oppName(c, b.opp));
  },
  text: (c) => {
    const b = f(c).bout!;
    const d = disc(c);
    // playtest round 6 (#44): the team's 30% (payPurse) and the smaller purse after a loss are said before signing
    const purse = b.usd > 0
      ? c.t(
          ` Purse: ${c.h.fmt(wage(c, b.usd))}. Your team takes 30% of it, and a loss pays less.`,
          ` Ödül: ${c.h.fmt(wage(c, b.usd))}. Bunun %30’u ekibine gider; yenilirsen ödül düşer.`,
        )
      : '';
    const style = T(c, STYLE[d][b.opp.style]);
    const prof = T(c, PROFILE[b.opp.style]);
    const traits = T(c, TRAITS[b.opp.style]);
    const k = fightCondition(c.p, c.s.year);
    const word = conditionWord(k.value, c.lang === 'tr');
    // warn whenever the body makes a hard camp riskier than for a fresh one: injured, tired or overtrained (Doruk, 2026-12-14)
    const hurt = k.injured
      ? c.t(' You are carrying a strain into camp: a conditioning camp could hurt you again.', ' Kampa sakatlıkla giriyorsun: kondisyon kampı seni yeniden sakatlayabilir.')
      : k.overloaded
        ? c.t(' You are overtrained and tired: a conditioning camp is a big injury risk.', ' Fazla yüklendin, yorgunsun: kondisyon kampında sakatlanma riskin çok yüksek.')
        : tiredForHard(c.p, c.s.year)
          ? c.t(' You are tired this year: a conditioning camp raises your injury risk.', ' Bu yıl yorgunsun: kondisyon kampı sakatlanma riskini artırır.')
          : '';
    return c.t(
      `Record ${b.opp.w}-${b.opp.l}. The tape says this one ${style}. Profile: ${prof} (${traits}). Your conditioning: ${word}.${hurt}${purse}`,
      `Rekoru ${b.opp.w}-${b.opp.l}. Maç kayıtlarına göre bu rakip ${style}. Profil: ${prof} (${traits}). Senin kondisyonun: ${word}.${hurt}${purse}`,
    );
  },
  choices: [
    {
      id: 'fight',
      label: (c) => c.t('Sign: the usual camp', 'İmzala: her zamanki kamp'),
      tone: 'big',
      resolve: (c) => startBout(c, 'std'),
      next: () => 'base.job_fx_round',
    },
    {
      id: 'spar',
      label: (c) => c.t(`Camp built for this opponent (${c.h.fmt(campFee(c))})`, `Bu rakibe özel kamp (${c.h.fmt(campFee(c))})`),
      badge: 'Costs more',
      hidden: (c) => !f(c).bout || f(c).bout!.round > 0,
      requires: (c) => c.p.money >= campFee(c),
      requiresLabel: 'Not enough money',
      resolve: (c) => startBout(c, 'spar'),
      next: () => 'base.job_fx_round',
    },
    {
      id: 'cardio',
      label: (c) => c.t(`Conditioning camp (${c.h.fmt(campFee(c))})`, `Kondisyon kampı (${c.h.fmt(campFee(c))})`),
      badge: 'Costs more',
      hidden: (c) => !f(c).bout || f(c).bout!.round > 0,
      requires: (c) => c.p.money >= campFee(c),
      requiresLabel: 'Not enough money',
      resolve: (c) => startBout(c, 'cardio'),
      next: () => 'base.job_fx_round',
    },
    {
      id: 'tuneup',
      label: (c) => c.t('Ask for an easier opponent', 'Daha kolay bir rakip iste'),
      hidden: (c) => {
        const k = f(c).bout?.kind;
        return k !== 'pro' && k !== 'rematch';
      },
      resolve: (c) => {
        const st = f(c);
        const b = st.bout!;
        b.usd = Math.round(b.usd * 0.4);
        b.kind = 'pro';
        b.opp = { ...b.opp, skill: Math.max(25, b.opp.skill - 18), w: c.rng.int(3, 12), l: c.rng.int(3, 9) };
        const out = quickBout(c, st, b.opp.skill);
        return c.t(`A tune-up fight. `, `Isınma maçı. `) + finish(c, out, true);
      },
    },
    {
      id: 'retire_top',
      label: (c) => c.t('Retire as champion', 'Şampiyonken bırak'),
      hidden: (c) => c.p.jobLevel < CHAMP || c.age < 28,
      badge: 'No way back',
      resolve: (c) => {
        c.h.stat('happiness', 10);
        return retire(c, 'top');
      },
    },
    {
      id: 'decline',
      label: (c) => c.t('Turn it down this year', 'Bu yıl reddet'),
      resolve: (c) => {
        const st = f(c);
        delete st.bout;
        st.next = c.s.year + 1;
        st.declined = (st.declined ?? 0) + 1;
        c.h.stat('health', 3);
        st.fans = Math.round(st.fans * 0.95);
        if (c.p.jobLevel >= CHAMP && st.declined >= 2) {
          demote(c);
          if (c.p.jobLevel >= CHAMP) demote(c);
          st.rank = 2;
          st.defenses = 0;
          return c.t('You said no again. The council stripped you of the belt and handed it to the next in line.', 'Yine hayır dedin. Konsey kemerini elinden alıp sıradaki isme verdi.');
        }
        return c.t('You turned the fight down and let your body heal. The fans grumbled online for a week.', 'Maçı reddedip vücudunun iyileşmesine izin verdin. Hayranların bir hafta internette söylendi.');
      },
    },
  ],
};

/** One round: three tactics, plus going for the knockout in the last round or when the fight is slipping. */
const tactic = (t: Tactic): ChoiceDef => ({
  id: t,
  label: (c) => (t === 'allin' ? c.t('Go for the knockout', 'Nakavtı ara') : T(c, TACTIC[disc(c)][t])),
  badge: t === 'allin' ? 'Risky' : undefined,
  hidden:
    t === 'allin'
      ? (c) => {
          const b = f(c).bout;
          return !b || (b.round < b.rounds && b.me >= b.them);
        }
      : undefined,
  resolve: (c) => playRound(c, t),
  next: (c) => (f(c).bout && f(c).bout!.round > 0 ? 'base.job_fx_round' : undefined),
});

function playRound(c: Ctx, t: Tactic): string {
  const st = f(c);
  const b = st.bout;
  if (!b) return '';
  const read = readRound(c, st, b, t);
  const p = read.p;
  const late = b.round >= b.rounds;
  b.gas = Math.max(0, (b.gas ?? 60) - GAS_COST[t]);
  if (t === 'allin') {
    const r = c.rng.next();
    // a weak chin goes, an iron one does not; a puncher is most dangerous while still fresh
    const chin = b.opp.style === 0 ? 1.3 : b.opp.style === 1 ? 0.5 : late ? 1.2 : 1;
    const risk = b.opp.style === 2 && !late ? 1.4 : 1;
    const koWin = (0.12 + p * 0.4) * chin;
    const koLose = (0.08 + (1 - p) * 0.35) * risk;
    if (r < koWin) {
      remember(b, read.why, 1);
      return finish(c, 'koW');
    }
    if (r < koWin + koLose) {
      remember(b, read.why, -1);
      return finish(c, 'koL');
    }
  }
  const won = c.rng.chance(p);
  const blow = 1 + c.rng.int(0, 2) + (t === 'press' || t === 'allin' ? 1 : 0);
  if (won) {
    b.me++;
    b.dealt += Math.max(1, blow - read.soft);
    b.note = blow >= 3 ? 4 : blow >= 2 ? 0 : 1;
  } else {
    b.them++;
    b.hurt += Math.max(1, blow - (t === 'guard' ? 1 : 0) + read.hurt);
    b.note = b.hurt >= 4 ? 3 : 2;
  }
  remember(b, read.why, won ? 1 : -1);
  if (b.them > b.me) b.down = true;
  // a stoppage once the damage piles up
  const stop = c.rng.next();
  if (b.dealt >= 5 && stop < (b.dealt - 4) * 0.3) return finish(c, 'koW');
  if (b.hurt >= 5 && stop < (b.hurt - 4) * 0.25) return finish(c, 'koL');
  if (b.round >= b.rounds) {
    if (b.me > b.them) return finish(c, 'decW');
    if (b.them > b.me) return finish(c, 'decL');
    return finish(c, 'draw');
  }
  b.round++;
  b.tip = cornerTip(c, b);
  return '';
}

/** Keeps the reasons that explain how the round went (the ones on the winning side of it). */
function remember(b: Bout, why: number[], sign: 1 | -1): void {
  const hit = why.filter((i) => REASON[i].sign === sign);
  b.lastWhy = hit[0];
  (b.why ??= []).push(...hit);
}

/** "Why you won / lost": the two reasons that came up most on the side of the result. */
function explain(c: Ctx, b: Bout, out: Outcome): string {
  if (!b.why?.length || out === 'draw') return '';
  const sign = out === 'koW' || out === 'decW' ? 1 : -1;
  const count = new Map<number, number>();
  for (const i of b.why) if (REASON[i].sign === sign) count.set(i, (count.get(i) ?? 0) + 1);
  const top = [...count.entries()].sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 2).map(([i]) => reason(c, i));
  if (!top.length) return '';
  return ' ' + (sign > 0 ? c.t('Why you won: ', 'Neden kazandın: ') : c.t('Why you lost: ', 'Neden kaybettin: ')) + top.join(' ');
}

const round: EventDef = {
  id: 'base.job_fx_round',
  category: 'work',
  scheduled: true,
  noRewind: true,
  when: (c) => !!f(c).bout && f(c).bout!.round > 0,
  title: (c) => {
    const b = f(c).bout!;
    return b.round >= b.rounds ? c.t(`Final round. ${b.me}-${b.them} on your cards.`, `Son raunt. Senin hesabına göre ${b.me}-${b.them}.`) : c.t(`Round ${b.round} of ${b.rounds}.`, `Raunt ${b.round}/${b.rounds}.`);
  },
  text: (c) => {
    const b = f(c).bout!;
    const d = disc(c);
    const o = oppName(c, b.opp);
    const why = b.note >= 0 && b.lastWhy !== undefined ? `${reason(c, b.lastWhy)} ` : '';
    const before = b.note >= 0 ? `${T(c, ROUND_NOTE[b.note])} ${why}` : c.t(`The bell. ${cap(o)} ${T(c, STYLE[d][b.opp.style])}. `, `Gong çaldı. ${cap(o)} ${T(c, STYLE[d][b.opp.style])}. `);
    const gas = b.gas ?? 60;
    const tank = gas < 25 ? c.t('Your legs are heavy. ', 'Bacakların ağırlaştı. ') : '';
    const tip = b.tip === 'allin' ? '' : c.t(`Your corner: ${T(c, CORNER[b.tip])}`, `Köşen: ${T(c, CORNER[b.tip])}`);
    return `${before}${tank}${tip}`;
  },
  choices: [tactic('press'), tactic('box'), tactic('guard'), tactic('allin')],
};

/** Opens after retiring: train others, open a gym, or close the door. */
const after: EventDef = {
  id: 'base.fx_after',
  category: 'work',
  scheduled: true,
  when: (c) => free(c) && !c.p.retired && !isFighter(c) && c.age < 70,
  setup: (c) => {
    delete f(c).after;
  },
  title: (c) => c.t('Life after the gloves.', 'Eldivenlerden sonra hayat.'),
  text: (c) => c.t('Your old gym wants you back, this time on the other side of the pads. Or you could put your name over a door of your own.', 'Eski salonun seni geri istiyor; bu sefer lapaların öbür tarafında. Ya da kendi adını bir kapının üstüne asabilirsin.'),
  choices: [
    {
      id: 'coach',
      label: (c) => c.t('Become a trainer', 'Antrenör ol'),
      resolve: (c) => {
        const champ = c.h.has('fx_champ');
        c.h.setJob(COACH_JOB);
        // a former champion starts as head trainer, a former contender one step up
        const peak = f(c).peak;
        if (champ || peak >= RANKED) promoteAnyway(c);
        if (champ) promoteAnyway(c);
        c.h.stat('happiness', 5);
        return c.t(`You are ${c.h.jobTitle()} now. The young ones go quiet when you walk in.`, `Artık ${c.h.jobTitle()} oldun. İçeri girdiğinde gençler susuyor.`);
      },
    },
    {
      id: 'gym',
      label: (c) => c.t(`Open your own gym (${c.h.fmt(wage(c, 30000))})`, `Kendi salonunu aç (${c.h.fmt(wage(c, 30000))})`),
      badge: 'Costs more',
      requires: (c) => c.p.money >= wage(c, 30000),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        c.h.money(-wage(c, 30000));
        c.h.setJob(COACH_JOB);
        promoteAnyway(c);
        promoteAnyway(c);
        promoteAnyway(c);
        c.h.flag('fight_fam_gym');
        c.h.stat('happiness', 8);
        const champ = c.h.has('fx_champ');
        return c.t(
          `Mats, bags, a ring and your name over the door. ${champ ? 'Your belt hangs behind the front desk.' : 'Your old gloves hang behind the front desk.'}`,
          `Minderler, torbalar, bir ring ve kapının üstünde senin adın. ${champ ? 'Kemerin resepsiyonun arkasında asılı.' : 'Eski eldivenlerin resepsiyonun arkasında asılı.'}`,
        );
      },
    },
    {
      id: 'walk',
      label: (c) => c.t('Close that chapter', 'O sayfayı kapat'),
      resolve: (c) => c.t('You put the gloves in a box and the box on a high shelf. Some days you still shadow-box at the bus stop.', 'Eldivenleri bir kutuya, kutuyu da yüksek bir rafa koydun. Bazı günler hâlâ otobüs durağında gölge boksu yapıyorsun.'),
    },
  ],
};

// ------------------------------------------------------------------ picking a discipline

const pickChoice = (d: Disc): ChoiceDef => ({
  id: d,
  label: (c) =>
    d === 'boxing' ? c.t('Boxing', 'Boks') : d === 'kickboxing' ? c.t('Kickboxing', 'Kick boks') : c.t('MMA', 'MMA'),
  resolve: (c) => {
    const st = f(c);
    st.disc = d;
    talentOf(c, st);
    st.skill = Math.max(st.skill, 5);
    st.gym = c.s.year;
    c.h.stat('health', 2);
    if (didBefore(c, `fx_${d}`))
      return c.t('Back in a gym after a long break. Your hands remembered the wraps before you did.', 'Uzun bir aradan sonra yine salondasın. Bandajları sen hatırlamadan ellerin hatırladı.');
    markDone(c, `fx_${d}`);
    return d === 'boxing'
      ? c.t('You wrapped your hands for the first time. It took twenty minutes and a coach laughing kindly.', 'Ellerini ilk kez sardın. Yirmi dakika sürdü; hoca da tatlı tatlı güldü.')
      : d === 'kickboxing'
        ? c.t('First kickboxing class: you kicked the pad, then the floor, then the pad again. Progress.', 'İlk kick boks dersi: önce lapaya, sonra yere, sonra yine lapaya tekme attın. İlerleme var.')
        : c.t('First MMA class: you learned how to fall, how to get up and how much a mat smells. All useful.', 'İlk MMA dersi: düşmeyi, kalkmayı ve bir minderin ne kadar koktuğunu öğrendin. Hepsi işe yarar.');
  },
});

const pick: EventDef = {
  id: 'base.fx_pick',
  category: 'health',
  scheduled: true,
  title: (c) => c.t('The fight gym has three classes.', 'Dövüş salonunda üç ayrı ders var.'),
  text: (c) => c.t('Bags in one corner, a ring in the middle, a cage at the back. The coach asks what you came for.', 'Bir köşede torbalar, ortada bir ring, arkada bir kafes. Hoca ne için geldiğini soruyor.'),
  choices: DISCS.map(pickChoice),
};

// ------------------------------------------------------------------ career events (random draw, fighters only)

const fighterAt = (min: number) => (c: Ctx) => isFighter(c) && c.p.jobLevel >= min && !f(c).bout;
/** Career moments: a weight function, so the JOB_WEIGHT_FLOOR does not apply; they only exist for fighters. */
const W = (w: number) => () => w;

const careerEvents: EventDef[] = [
  {
    id: 'base.fx_go_am',
    category: 'work',
    minAge: 16,
    maxAge: 30,
    maxPerLife: 2,
    weight: (c) => (f(c).invite !== undefined && f(c).invite! >= c.s.year - 3 ? 400 : 0),
    when: (c) => canCompete(c) && !!peekFight(c.p)?.disc && f(c).invite !== undefined,
    setup: (c) => {
      f(c).invite = c.s.year;
    },
    title: (c) => c.t('Your coach wants you on the amateur circuit.', 'Hocan seni amatör maçlara çıkarmak istiyor.'),
    text: (c) => c.t(`"You have something," the coach says after training. "Train with the fight team, compete every month, and we will see how far it goes."`, `Antrenmandan sonra hoca yanına geliyor: "Sende bir şey var. Müsabaka takımıyla çalış, her ay maça çık; bakalım nereye kadar gidecek."`),
    choices: [
      {
        id: 'go',
        label: (c) => c.t('Commit to fighting', 'Kendini dövüşe ada'),
        badge: 'Big change',
        tone: 'big',
        resolve: (c) => {
          const d = disc(c);
          startCareer(c, d);
          c.h.stat('happiness', 6);
          return c.t(`You signed up with the fight team. New title: ${c.h.jobTitle()}.`, `Müsabaka takımına yazıldın. Yeni unvanın: ${c.h.jobTitle()}.`);
        },
      },
      {
        id: 'hobby',
        label: (c) => c.t('Keep it a hobby', 'Hobi olarak kalsın'),
        resolve: (c) => {
          delete f(c).invite;
          return c.t('You told the coach no. You still come three times a week and hit the bag like it owes you money.', 'Hocaya hayır dedin. Yine de haftada üç gün gelip torbaya borcu varmış gibi vuruyorsun.');
        },
      },
    ],
  },
  {
    id: 'base.job_fx_turn_pro',
    category: 'work',
    scheduled: true,
    when: (c) => fighterAt(AM)(c) && c.p.jobLevel === AM,
    setup: (c) => {
      f(c).proAsk = c.s.year;
    },
    title: (c) => c.t('A promoter wants to sign you as a pro.', 'Bir organizatör seni profesyonel olarak imzalatmak istiyor.'),
    text: (c) => c.t(`Amateur record ${f(c).amW}-${f(c).amL}. He talks fast, smiles a lot and has a contract in his inside pocket.`, `Amatör rekorun ${f(c).amW}-${f(c).amL}. Adam hızlı konuşuyor, çok gülümsüyor ve iç cebinde bir sözleşme var.`),
    choices: [
      {
        id: 'pro',
        label: (c) => c.t('Turn pro', 'Profesyonele geç'),
        badge: 'Big change',
        tone: 'big',
        resolve: (c) => {
          promoteAnyway(c);
          const bonus = wage(c, 4000);
          c.h.money(bonus);
          f(c).next = c.s.year + 1;
          return c.t(`You signed. Signing bonus: ${c.h.fmt(bonus)}. New title: ${c.h.jobTitle()}.`, `İmzaladın. İmza parası: ${c.h.fmt(bonus)}. Yeni unvanın: ${c.h.jobTitle()}.`);
        },
      },
      {
        id: 'national',
        label: (c) => c.t('Stay amateur for the national team', 'Milli takım için amatör kal'),
        hidden: (c) => disc(c) === 'mma' || f(c).national === true || c.age > 26,
        resolve: (c) => {
          const st = f(c);
          st.national = true;
          grow(c, st, 4);
          gainFans(st, 2000);
          c.h.stat('happiness', 4);
          return c.t('You made the national squad. The tracksuit has your name on the back, spelled correctly.', 'Milli takım kadrosuna girdin. Eşofmanın arkasında adın yazıyor, hem de doğru yazılmış.');
        },
      },
      {
        id: 'wait',
        label: (c) => c.t('Not yet', 'Henüz değil'),
        resolve: (c) => c.t('You told him you need more fights first. He left a card and a cloud of aftershave.', 'Önce daha fazla maça çıkman gerektiğini söyledin. Arkasında bir kartvizit ve bir bulut tıraş losyonu kokusu bıraktı.'),
      },
    ],
  },
  {
    id: 'base.job_fx_worlds',
    category: 'work',
    scheduled: true,
    when: (c) => fighterAt(AM)(c) && c.p.jobLevel === AM && f(c).national === true && !c.h.has('fx_worlds'),
    setup: (c) => c.h.flag('fx_worlds'),
    title: (c) => c.t('The World Amateur Championships.', 'Dünya Amatör Şampiyonası.'),
    text: (c) => c.t('Five fights in eight days, the flag on your vest and your whole family glued to a grainy stream.', 'Sekiz günde beş maç, formanda bayrak ve bütün ailen bulanık bir canlı yayına kilitlenmiş.'),
    choices: [
      {
        id: 'gold',
        label: (c) => c.t('Fight for gold', 'Altın için dövüş'),
        tone: 'big',
        resolve: (c) => {
          const st = f(c);
          const p = Math.max(0.1, Math.min(0.75, 0.2 + (st.skill - 45) / 80));
          const r = c.rng.next();
          if (r < p) {
            st.amW += 5;
            gainFans(st, 40000);
            c.h.stat('happiness', 12);
            c.h.flag('fx_gold');
            c.h.addHeirloom('trophy', c.t('World amateur gold medal', 'Dünya amatör şampiyonluğu altın madalyası'), c.t(`${c.p.firstName} won it in ${c.s.year}, with the whole family shouting at a laptop.`, `${c.p.firstName} onu ${c.s.year} yılında, bütün aile bir dizüstü bilgisayara bağırırken kazandı.`));
            return c.t('Gold! They played the anthem and you forgot every word of it. The promoters are lining up now.', 'Altın! Marşı çaldılar ve sen bütün sözlerini unuttun. Organizatörler artık sıraya girdi.');
          }
          if (r < p + 0.3) {
            st.amW += 3;
            st.amL += 1;
            gainFans(st, 12000);
            c.h.stat('happiness', 6);
            return c.t('A bronze medal, after a semi-final you still think you won.', 'Hâlâ kazandığını düşündüğün bir yarı finalin ardından bronz madalya.');
          }
          st.amW += 1;
          st.amL += 1;
          c.h.stat('happiness', -4);
          return c.t('Out in the second round to a fighter who later won the whole thing. It stings less every year.', 'İkinci turda, sonradan şampiyon olan birine elendin. Her yıl biraz daha az acıtıyor.');
        },
      },
      {
        id: 'skip',
        label: (c) => c.t('Skip it and turn pro', 'Katılma, profesyonele geç'),
        resolve: (c) => {
          promoteAnyway(c);
          f(c).next = c.s.year + 1;
          return c.t(`You left the national team and signed a pro contract. New title: ${c.h.jobTitle()}.`, `Milli takımdan ayrılıp profesyonel sözleşme imzaladın. Yeni unvanın: ${c.h.jobTitle()}.`);
        },
      },
    ],
  },
  {
    id: 'base.job_fx_weighin',
    category: 'work',
    cooldown: 3,
    maxPerLife: 3,
    weight: W(300),
    when: fighterAt(PRO),
    title: (c) => c.t('Weigh-in tomorrow, and you are two kilos over.', 'Tartı yarın ve iki kilo fazlan var.'),
    text: (c) => c.t('Your coach hands you a sauna suit and a look. The next fight depends on tonight.', 'Hocan eline bir sauna kıyafeti ve anlamlı bir bakış tutuşturuyor. Sıradaki maç bu geceye bağlı.'),
    choices: [
      {
        id: 'cut',
        label: (c) => c.t('Cut the weight, whatever it takes', 'Ne gerekiyorsa yap, kiloyu düş'),
        resolve: (c) => {
          c.h.stat('health', -4);
          f(c).edge = (f(c).edge ?? 0) + 4;
          return c.t('A night in the sauna and a day of chewing ice. You made weight on the dot and felt like a raisin.', 'Saunada bir gece, buz çiğneyerek geçen bir gün. Kiloyu tam tutturdun ve kendini kuru üzüm gibi hissettin.');
        },
      },
      {
        id: 'heavy',
        label: (c) => c.t('Come in heavy and pay the fine', 'Fazla kiloyla çık, cezayı öde'),
        resolve: (c) => {
          const fine = wage(c, 2000 + c.p.jobLevel * 1500);
          c.h.money(-fine);
          const st = f(c);
          st.edge = (st.edge ?? 0) - 2;
          st.fans = Math.round(st.fans * 0.95);
          return c.t(`You missed weight. The fine was ${c.h.fmt(fine)} and the boos were free.`, `Kiloyu tutturamadın. Ceza ${c.h.fmt(fine)}; yuhalar ise bedavaydı.`);
        },
      },
      {
        id: 'up',
        label: (c) => c.t('Move up a weight class for good', 'Kalıcı olarak bir üst sıklete çık'),
        hidden: (c) => c.h.has('fx_moved_up'),
        resolve: (c) => {
          c.h.flag('fx_moved_up');
          c.h.stat('health', 4);
          f(c).edge = (f(c).edge ?? 0) - 3;
          return c.t('You moved up a division. The new opponents are bigger, but you can eat bread again.', 'Bir üst sıklete çıktın. Yeni rakipler daha iri ama artık yeniden ekmek yiyebiliyorsun.');
        },
      },
    ],
  },
  {
    id: 'base.job_fx_presser',
    category: 'fame',
    cooldown: 3,
    maxPerLife: 3,
    weight: W(300),
    when: fighterAt(PRO),
    title: (c) => c.t('Press conference: your opponent calls you a fraud.', 'Basın toplantısı: rakibin sana "sahtekâr" diyor.'),
    text: (c) => c.t('Cameras flash. Your opponent leans into the microphone and smirks at you.', 'Flaşlar patlıyor. Rakibin mikrofona eğilip sana sırıtıyor.'),
    choices: [
      {
        id: 'trash',
        label: (c) => c.t('Trash-talk right back', 'Lafını ağzına tıka'),
        resolve: (c) => {
          const st = f(c);
          const got = gainFans(st, 3000 + c.p.jobLevel * 6000);
          if (c.rng.chance(0.25)) {
            const fine = wage(c, 3000);
            c.h.money(-fine);
            return c.t(`It turned into a shoving match on stage. The clip went everywhere: ${compact(got, 'en')} new fans and a ${c.h.fmt(fine)} fine.`, `Sahnede itiş kakışa döndü. Görüntüler her yere yayıldı: ${compact(got, 'tr')} yeni hayran ve ${c.h.fmt(fine)} ceza.`);
          }
          return c.t(`Your line about his haircut is now a sticker. ${compact(got, 'en')} new fans.`, `Saç kesimi hakkındaki lafın artık bir çıkartma oldu. ${compact(got, 'tr')} yeni hayran.`);
        },
      },
      {
        id: 'calm',
        label: (c) => c.t('Stay calm and polite', 'Sakin ve kibar kal'),
        resolve: (c) => {
          gainFans(f(c), 1500);
          c.h.stat('happiness', 2);
          return c.t('"We will see on fight night," you said, and smiled. Somehow that was scarier.', '"Maç gecesi görürüz," dedin ve gülümsedin. Her nasılsa bu daha korkutucuydu.');
        },
      },
      {
        id: 'stare',
        label: (c) => c.t('Say nothing, just stare', 'Hiçbir şey deme, sadece bak'),
        resolve: (c) => {
          f(c).edge = (f(c).edge ?? 0) + 2;
          return c.t('You stared until he looked away first. Your coach called it the best round you have ever won.', 'O gözlerini kaçırana kadar baktın. Hocan bunun kazandığın en iyi raunt olduğunu söyledi.');
        },
      },
    ],
  },
  {
    id: 'base.job_fx_sponsor',
    category: 'money',
    cooldown: 3,
    maxPerLife: 3,
    weight: W(260),
    when: (c) => fighterAt(PRO)(c) && f(c).fans >= 3000,
    title: (c) => c.t('A sponsor wants their logo on your shorts.', 'Bir sponsor logosunu şortuna basmak istiyor.'),
    text: (c) => c.t('Two offers: a local kebab shop that has supported you since your first fight, or a bigger brand of energy drink that tastes like a battery.', 'İki teklif var: ilk maçından beri seni destekleyen mahalledeki kebapçı ya da tadı pil gibi olan, daha büyük bir enerji içeceği markası.'),
    choices: [
      {
        id: 'brand',
        label: (c) => c.t('Take the energy drink', 'Enerji içeceğini seç'),
        badge: 'Big money',
        resolve: (c) => {
          const pay = wage(c, 6000 * (c.p.jobLevel + 1));
          c.h.money(pay);
          return c.t(`${c.h.fmt(pay)} for a logo and two adverts. You have to drink the stuff on camera.`, `Bir logo ve iki reklam için ${c.h.fmt(pay)}. Kamera önünde o şeyi içmen gerekiyor.`);
        },
      },
      {
        id: 'local',
        label: (c) => c.t('Stay with the kebab shop', 'Kebapçıyla devam et'),
        resolve: (c) => {
          const pay = wage(c, 1500);
          c.h.money(pay);
          c.h.stat('happiness', 4);
          gainFans(f(c), 2000);
          return c.t(`${c.h.fmt(pay)} and free lunches for life. The whole neighbourhood comes to your fights now.`, `${c.h.fmt(pay)} ve ömür boyu bedava öğle yemeği. Artık bütün mahalle maçlarına geliyor.`);
        },
      },
    ],
  },
  {
    id: 'base.job_fx_fix',
    category: 'crime',
    once: true,
    weight: W(200),
    when: fighterAt(PRO),
    title: (c) => c.t('A promoter asks you to lose on purpose.', 'Bir organizatör senden bilerek kaybetmeni istiyor.'),
    text: (c) => c.t('"Fall in the fourth. Nobody gets hurt and you get a new car." He slides an envelope across the table.', '"Dördüncü rauntta yere yat. Kimse incinmez, sen de yeni bir araba alırsın." Masanın üstünden bir zarf itiyor.'),
    choices: [
      {
        id: 'dive',
        label: (c) => c.t('Take the envelope', 'Zarfı al'),
        badge: 'Illegal',
        resolve: (c) => {
          const st = f(c);
          const cash = wage(c, 25000 + c.p.jobLevel * 15000);
          c.h.money(cash);
          st.l++;
          st.fans = Math.round(st.fans * 0.8);
          if (c.rng.chance(0.3)) {
            c.h.flag('fx_banned');
            c.p.criminalRecord++;
            const line = retire(c, 'ban');
            return c.t(`You took a dive for ${c.h.fmt(cash)}. Investigators found the bets. `, `${c.h.fmt(cash)} için maçı sattın. Müfettişler bahisleri buldu. `) + line;
          }
          return c.t(`You went down in the fourth, as agreed. ${c.h.fmt(cash)} in cash and a feeling that will not wash off.`, `Anlaşıldığı gibi dördüncü rauntta yere yattın. Nakit ${c.h.fmt(cash)} ve bir türlü üstünden atamadığın bir his.`);
        },
      },
      {
        id: 'refuse',
        label: (c) => c.t('Refuse', 'Reddet'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          const st = f(c);
          if (c.p.jobLevel === RANKED && c.rng.chance(0.3)) {
            st.rank = Math.min(RANK_MAX, st.rank + 2);
            return c.t('You pushed the envelope back. Funny how your next two fights fell through.', 'Zarfı geri ittin. Sonraki iki maçının iptal olması ne tesadüf.');
          }
          return c.t('You pushed the envelope back and walked out. Your hands are clean and still dangerous.', 'Zarfı geri itip çıktın. Ellerin temiz ve hâlâ tehlikeli.');
        },
      },
      {
        id: 'report',
        label: (c) => c.t('Report him to the commission', 'Federasyona ihbar et'),
        resolve: (c) => {
          gainFans(f(c), 5000);
          c.h.stat('happiness', 3);
          return c.t('He was banned and you were on the evening news. Some promoters now avoid you; the fans love you.', 'Adam men edildi, sen de akşam haberlerine çıktın. Bazı organizatörler artık senden kaçıyor; hayranlar ise bayılıyor.');
        },
      },
    ],
  },
  {
    id: 'base.job_fx_ringside',
    category: 'family',
    cooldown: 4,
    weight: W(260),
    when: (c) => fighterAt(AM)(c) && c.h.relatives(['mother', 'father', 'spouse', 'partner']).length > 0,
    setup: (c) => {
      const rel = c.rng.pick(c.h.relatives(['mother', 'father', 'spouse', 'partner']));
      c.vars.who = rel.person.id;
      c.vars.kind = rel.rel.kind;
    },
    title: (c) => {
      const p = c.h.person(String(c.vars.who));
      return c.t(`Your ${kin(c, p, String(c.vars.kind))} cannot watch you fight.`, `${cap(kin(c, p, String(c.vars.kind)))} maçlarını izleyemiyor.`);
    },
    text: (c) => c.t('Every fight night they pace the kitchen and wait for your text. This time they asked if they should come.', 'Her maç gecesi mutfakta volta atıp mesajını bekliyor. Bu sefer gelip gelmemesi gerektiğini sordu.'),
    choices: [
      {
        id: 'come',
        label: (c) => c.t('Get them a ringside seat', 'Ring kenarında yer ayarla'),
        resolve: (c) => {
          c.h.closeness(String(c.vars.who), 8);
          c.h.stat('happiness', 5);
          f(c).edge = (f(c).edge ?? 0) + 2;
          return c.t('They watched through their fingers, then stood on the chair shouting. You fought better than ever.', 'Önce parmaklarının arasından izledi, sonra sandalyeye çıkıp bağırdı. Hiç olmadığın kadar iyi dövüştün.');
        },
      },
      {
        id: 'text',
        label: (c) => c.t('Text them after, as always', 'Her zamanki gibi sonra mesaj at'),
        resolve: (c) => {
          c.h.closeness(String(c.vars.who), 3);
          return c.t('"I\'m fine. Won." Two words, and they could finally sleep.', '"İyiyim. Kazandım." İki kelime, ve sonunda uyuyabildi.');
        },
      },
    ],
  },
  {
    id: 'base.job_fx_doctor',
    category: 'health',
    cooldown: 2,
    maxPerLife: 3,
    weight: W(400),
    when: (c) => fighterAt(PRO)(c) && f(c).head >= 6,
    title: (c) => c.t('The ringside doctor wants a word.', 'Ring doktoru seninle konuşmak istiyor.'),
    text: (c) => c.t('"Your scans are not what they were. You can keep going, but every fight now costs more than it pays."', '"Tetkiklerin eskisi gibi değil. Devam edebilirsin ama artık her maç sana ödediğinden fazlasını götürüyor."'),
    choices: [
      {
        id: 'retire',
        label: (c) => c.t('Retire now', 'Şimdi bırak'),
        badge: 'No way back',
        resolve: (c) => {
          c.h.stat('health', 5);
          return retire(c, 'choice');
        },
        next: () => undefined,
      },
      {
        id: 'rest',
        label: (c) => c.t('Take a long break', 'Uzun bir ara ver'),
        resolve: (c) => {
          const st = f(c);
          st.next = Math.max(st.next ?? 0, c.s.year + 2);
          st.head = Math.max(0, st.head - 2);
          c.h.stat('health', 4);
          return c.t('A year away from sparring. Your head felt clearer; your rank did not enjoy it.', 'Spardan bir yıl uzak kaldın. Kafan daha berrak; sıralaman bundan hoşlanmadı.');
        },
      },
      {
        id: 'ignore',
        label: (c) => c.t('Keep fighting', 'Dövüşmeye devam et'),
        badge: 'Risky',
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('You signed the form that says you were warned. Your coach did not look at you.', 'Uyarıldığını belirten formu imzaladın. Hocan yüzüne bakmadı.');
        },
      },
    ],
  },
  {
    id: 'base.job_fx_nickname',
    category: 'fame',
    once: true,
    weight: W(400),
    when: (c) => fighterAt(PRO)(c) && f(c).fans >= 2000 && f(c).nick === undefined,
    title: (c) => c.t('The fans want to give you a ring name.', 'Hayranların sana bir ring adı vermek istiyor.'),
    text: (c) => c.t('Three names are trending under your last fight. Pick one before they pick it for you.', 'Son maçının altında üç isim öne çıkıyor. Onlar senin yerine seçmeden sen birini seç.'),
    choices: [0, 1, 2].map(
      (k): ChoiceDef => ({
        id: `n${k}`,
        label: (c) => {
          const i = (Number(c.p.flags.fight_fam ?? 0) + k * 2) % NICKNAMES.length;
          return `"${T(c, NICKNAMES[i])}"`;
        },
        resolve: (c) => {
          const i = (Number(c.p.flags.fight_fam ?? 0) + k * 2) % NICKNAMES.length;
          const st = f(c);
          st.nick = i;
          const got = gainFans(st, 5000);
          return c.t(`"${NICKNAMES[i][0]}" it is. The walkout song writes itself. ${compact(got, 'en')} new fans.`, `"${NICKNAMES[i][1]}" olsun. Ringe çıkış şarkısı kendini yazıyor. ${compact(got, 'tr')} yeni hayran.`);
        },
      }),
    ),
  },
  {
    id: 'base.job_fx_camp_abroad',
    category: 'work',
    cooldown: 4,
    maxPerLife: 2,
    weight: W(260),
    when: (c) => fighterAt(RANKED)(c) && wellEnough(c),
    title: (c) => c.t('An elite camp abroad has a spot for you.', 'Yurt dışındaki seçkin bir kampta sana yer var.'),
    text: (c) => c.t('Eight weeks in the mountains with world-class sparring partners. Your old coach says nothing, loudly.', 'Dağlarda, dünya çapında sparing partnerleriyle sekiz hafta. Eski hocan hiçbir şey söylemiyor, hem de çok yüksek sesle.'),
    choices: [
      {
        id: 'go',
        label: (c) => c.t('Go to the camp', 'Kampa git'),
        badge: 'Costs more',
        requires: (c) => c.p.money >= wage(c, 12000),
        requiresLabel: 'Not enough money',
        resolve: (c) => {
          c.h.money(-wage(c, 12000));
          const st = f(c);
          grow(c, st, 5);
          st.edge = (st.edge ?? 0) + 3;
          const p = c.h.partner();
          if (p) c.h.closeness(p.person.id, -4);
          return c.t('You came back leaner, sharper and with a new way to slip a jab. Your phone bill was a horror story.', 'Daha zayıf, daha keskin ve bir cebi kaçmanın yeni bir yoluyla döndün. Telefon faturan ise tam bir korku hikâyesiydi.');
        },
      },
      {
        id: 'home',
        label: (c) => c.t('Stay with your old coach', 'Eski hocanla kal'),
        resolve: (c) => {
          const st = f(c);
          grow(c, st, 2);
          c.h.stat('happiness', 4);
          return c.t('You stayed. Your coach pretended it did not matter and then bought everyone pide.', 'Kaldın. Hocan bunun önemli olmadığını söyler gibi yaptı, sonra herkese pide ısmarladı.');
        },
      },
    ],
  },
  {
    id: 'base.job_fx_rival',
    category: 'fame',
    cooldown: 3,
    maxPerLife: 2,
    weight: W(350),
    when: (c) => fighterAt(PRO)(c) && !!f(c).rival,
    title: (c) => c.t(`${sur(f(c).rival!)} is mocking you online again.`, `${sur(f(c).rival!)} yine internette seninle dalga geçiyor.`),
    text: (c) => c.t('A video of your loss to him, in slow motion, with sad violin music. It has a lot of views.', 'Ona kaybettiğin maçın ağır çekim, hüzünlü keman müzikli bir videosu. Epey izlenmiş.'),
    choices: [
      {
        id: 'callout',
        label: (c) => c.t('Demand a rematch', 'Rövanş iste'),
        resolve: (c) => {
          const st = f(c);
          st.rival!.beat = Math.max(1, st.rival!.beat);
          gainFans(st, 3000);
          c.h.flag('fx_callout');
          st.next = Math.min(st.next ?? c.s.year + 1, c.s.year + 1);
          return c.t('"Any time, any place." The promoters are already printing posters.', '"Ne zaman, nerede istersen." Organizatörler afişleri bastırmaya başladı bile.');
        },
      },
      {
        id: 'ignore',
        label: (c) => c.t('Ignore him', 'Takma'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('You muted him and went for a run. The violin music stayed in your head for a day.', 'Onu sessize alıp koşuya çıktın. Keman müziği bir gün boyunca kafanda çaldı.');
        },
      },
    ],
  },
  {
    id: 'base.job_fx_legacy',
    category: 'family',
    once: true,
    weight: W(400),
    when: (c) => fighterAt(PRO)(c) && c.h.has('fight_fam_champ') && !c.h.has('fx_champ') && (c.p.flags.fight_fam_champ ?? c.s.year) < c.s.year - 15,
    title: (c) => c.t('"Can you live up to the family name?"', '"Ailenin adına layık olabilecek misin?"'),
    text: (c) => c.t('A journalist holds up an old photo: someone from your family, a belt on their shoulder, a grin you recognise from the mirror.', 'Bir gazeteci eski bir fotoğraf gösteriyor: ailenden biri, omzunda kemer, aynadan tanıdığın bir sırıtış.'),
    choices: [
      {
        id: 'embrace',
        label: (c) => c.t('"I fight for the family."', '"Ailem için dövüşüyorum."'),
        resolve: (c) => {
          gainFans(f(c), 8000);
          f(c).edge = (f(c).edge ?? 0) + 2;
          return c.t('The headline wrote itself. The old photo now hangs in your corner of the locker room.', 'Manşet kendini yazdı. O eski fotoğraf artık soyunma odasında senin köşende asılı.');
        },
      },
      {
        id: 'own',
        label: (c) => c.t('"I fight for myself."', '"Kendim için dövüşüyorum."'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('"My own name, my own record." It sounded cold on paper and true in your chest.', '"Kendi adım, kendi rekorum." Kâğıt üstünde soğuk durdu ama içinde doğru geldi.');
        },
      },
    ],
  },
  {
    id: 'base.job_fx_last_dance',
    category: 'work',
    once: true,
    weight: W(500),
    when: (c) => fighterAt(RANKED)(c) && c.age >= 34,
    title: (c) => c.t('Everyone is asking when you will retire.', 'Herkes ne zaman bırakacağını soruyor.'),
    text: (c) => c.t('Your knees ask the loudest. Your coach just says, "One more good one, or none."', 'En yüksek sesle dizlerin soruyor. Hocan sadece "Ya bir iyi maç daha, ya hiç," diyor.'),
    choices: [
      {
        id: 'retire',
        label: (c) => c.t('Retire on your own terms', 'Kendi şartlarınla bırak'),
        badge: 'No way back',
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return retire(c, c.p.jobLevel >= CHAMP ? 'top' : 'choice');
        },
      },
      {
        id: 'one',
        label: (c) => c.t('One last fight', 'Son bir maç'),
        resolve: (c) => {
          c.h.flag('fx_callout');
          f(c).next = c.s.year + 1;
          gainFans(f(c), 6000);
          return c.t('"The farewell fight." The tickets sold out in an hour. Your mother bought ten.', '"Veda maçı." Biletler bir saatte tükendi. Annen on tane aldı.');
        },
      },
    ],
  },
  {
    id: 'base.job_fx_kid_gym',
    category: 'work',
    cooldown: 5,
    maxPerLife: 2,
    weight: W(200),
    when: fighterAt(RANKED),
    title: (c) => c.t('Your old neighbourhood gym needs a new roof.', 'Eski mahalle salonunun çatısı akıtıyor.'),
    text: (c) => c.t('Buckets under the ring, kids training in coats. The owner would never ask, so his nephew did.', 'Ringin altında kovalar, montla antrenman yapan çocuklar. Salonun sahibi asla istemez; o yüzden yeğeni istedi.'),
    choices: [
      {
        id: 'pay',
        label: (c) => c.t('Pay for the roof', 'Çatıyı yaptır'),
        badge: 'Costs more',
        requires: (c) => c.p.money >= wage(c, 8000),
        requiresLabel: 'Not enough money',
        resolve: (c) => {
          c.h.money(-wage(c, 8000));
          c.h.stat('happiness', 8);
          gainFans(f(c), 4000);
          return c.t('A new roof, and a plaque with your name that you asked them not to put up. They put it up.', 'Yeni bir çatı, bir de asmamalarını rica ettiğin, adının yazılı olduğu bir plaket. Astılar.');
        },
      },
      {
        id: 'visit',
        label: (c) => c.t('Visit and train with the kids', 'Gidip çocuklarla antrenman yap'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('You held pads for every kid in the place. One of them hits like you did at twelve.', 'Salondaki her çocuğa lapa tuttun. İçlerinden biri senin on iki yaşındaki gibi vuruyor.');
        },
      },
    ],
  },
  {
    id: 'base.job_fx_student',
    category: 'work',
    cooldown: 3,
    maxPerLife: 3,
    weight: W(300),
    when: (c) => isFightCoach(c),
    title: (c) => c.t('One of your fighters has a title shot.', 'Dövüşçülerinden birine unvan maçı çıktı.'),
    text: (c) => c.t('Ten years in your gym, from skinny kid to number one contender. Fight night is in a month.', 'Senin salonunda on yıl: sıska bir çocuktan bir numaralı adaya. Maç gecesine bir ay var.'),
    choices: [
      {
        id: 'corner',
        label: (c) => c.t('Work the corner yourself', 'Köşede bizzat sen dur'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            const bonus = wage(c, 15000 + c.p.jobLevel * 10000);
            c.h.money(bonus);
            c.h.stat('happiness', 10);
            return c.t(`Your fighter won the belt and handed it to you first. Your share: ${c.h.fmt(bonus)}. You did not cry. Much.`, `Dövüşçün kemeri kazandı ve önce sana uzattı. Senin payın: ${c.h.fmt(bonus)}. Ağlamadın. Pek.`);
          }
          c.h.stat('happiness', -4);
          return c.t('A split decision, the wrong way. You held the ice pack and said the right things all night.', 'Hakemlerden ikiye bir karar, ama yanlış taraf için. Bütün gece buz torbasını tuttun ve doğru şeyleri söyledin.');
        },
      },
      {
        id: 'plan',
        label: (c) => c.t('Write the game plan, let others corner', 'Oyun planını yaz, köşeyi başkasına bırak'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('You watched from the third row with your heart in your mouth. The plan worked for nine rounds out of twelve.', 'Üçüncü sıradan yüreğin ağzında izledin. Plan on iki rauntun dokuzunda işledi.');
        },
      },
    ],
  },
];

// ------------------------------------------------------------------ events around the career (free draw)

// ------------------------------------------------------------------ the family's fight story (boxer pilot)

/** The fight, as a place in the story (Turkish in the locative). */
const KIND_WORD: Record<BoutKind, Pair> = {
  am: ['an amateur bout', 'bir amatör maçta'],
  pro: ['a pro fight', 'bir profesyonel maçta'],
  rematch: ['the rematch', 'rövanş maçında'],
  title: ['the title fight', 'unvan maçında'],
  defense: ['a title defence', 'bir unvan savunmasında'],
  unify: ['the unification fight', 'birleştirme maçında'],
};
const STORY_PROF: Pair[] = [
  ['fast and technical', 'hızlı ve teknik'],
  ['durable but slow', 'dayanıklı ama yavaş'],
  ['a heavy puncher', 'ağır yumruklu'],
];

/** "In 2061, in the title fight, Ali faced "The Wall" Novak, who was durable but slow. ... Ali won by knockout." */
export function nightLine(c: Ctx, who: string, n: FightNight): string {
  const o = oppName(c, n);
  const prof = T(c, STORY_PROF[n.style]);
  const kind = T(c, KIND_WORD[n.kind]);
  const plan = T(c, PLAN_TOLD[n.style]);
  const won = n.out === 'koW' || n.out === 'decW';
  const how = n.out === 'koW' ? c.t('won by knockout', 'nakavtla kazandı') : n.out === 'decW' ? c.t('won on points', 'puanla kazandı') : n.out === 'draw' ? c.t('drew', 'berabere kaldı') : c.t('lost, still standing', 'ayakta kaldı ama kaybetti');
  return c.t(
    `In ${n.year}, in ${kind}, ${who} faced ${o}, who was ${prof}. ${plan} ${who} ${how}${n.comeback ? ' after being behind on the cards' : ''}.${won ? '' : ' The family still says the judges were wrong.'}`,
    `${n.year} yılında ${kind} ${who}, ${o} ile karşılaştı. Rakip ${prof} biriydi. ${plan} ${who}${n.comeback ? ' hakem kartlarında gerideyken' : ''} ${how}.${won ? '' : ' Ailede herkes hâlâ hakemlerin yanıldığını söyler.'}`,
  );
}
/** How the family tells the plan that night, by profile. */
const PLAN_TOLD: Pair[] = [
  ['"Never chase a fast one," they always said, and kept their distance all night.', '"Hızlıyı kovalamazsın," derdi hep; bütün gece mesafeyi korudu.'],
  ['"A slow one you don\'t let breathe," they always said, and walked forward all night.', '"Yavaşa nefes aldırmayacaksın," derdi hep; bütün gece öne yürüdü.'],
  ['"Survive the first rounds, then go," they always said, and did exactly that.', '"İlk rauntları atlat, sonra git," derdi hep; aynen öyle yaptı.'],
];

/** The heir hears the story of the family's fighter (scheduled once, between 8 and 14). */
const familyStory: EventDef = {
  id: 'base.fx_family_story',
  category: 'family',
  scheduled: true,
  repeat: 'once_per_character',
  when: (c) => free(c) && !c.h.has('fx_story') && storyTeller(c.p) !== undefined,
  setup: (c) => c.h.flag('fx_story'),
  title: (c) => c.t(`The night ${storyTeller(c.p)!.name} is remembered for.`, `${storyTeller(c.p)!.name} denince akla gelen o gece.`),
  text: (c) => {
    const L = storyTeller(c.p)!;
    const belt = L.belt ? c.t(` The ${L.belt} still hangs in the family.`, ` ${cap(L.belt)} hâlâ ailede duruyor.`) : '';
    const told = L.night ? nightLine(c, L.name, L.night) : c.t(`${L.name} fought ${L.record} as a ${DISC_NAME[L.disc][0]} fighter.`, `${L.name}, ${DISC_NAME[L.disc][1]} ringlerinde ${L.record} rekorla dövüştü.`);
    return `${told}${belt}`;
  },
  choices: [
    {
      id: 'learn',
      label: (c) => c.t('"Teach me to fight like that."', '"Bana da böyle dövüşmeyi öğretin."'),
      resolve: (c) => {
        const L = storyTeller(c.p)!;
        const st = f(c);
        st.disc = L.disc;
        talentOf(c, st);
        st.skill = Math.max(st.skill, 15);
        st.gym = c.s.year;
        c.h.stat('happiness', 4);
        c.h.stat('health', 2);
        return c.t(`You started ${DISC_NAME[L.disc][0]} the next week. The coach had heard of ${L.name}.`, `Ertesi hafta ${DISC_NAME[L.disc][1]} dersine başladın. Hoca ${gen(L.name)} adını duymuştu.`);
      },
    },
    {
      id: 'keep',
      label: (c) => c.t('Keep it as a story', 'Bir hikâye olarak kalsın'),
      resolve: (c) => {
        c.h.stat('happiness', 3);
        return c.t('You asked to hear it again at every family dinner. It got a round longer each time.', 'Her aile yemeğinde yeniden anlatılmasını istedin. Her seferinde bir raunt daha uzadı.');
      },
    },
  ],
};

/** The family's fighter the heir hears about: the latest one with a belt or a night to tell, else the latest. */
function storyTeller(p: Player): FightLegacy | undefined {
  const all = fightLegacyOf(p);
  return [...all].reverse().find((x) => x.belt || x.night) ?? all[all.length - 1];
}

/**
 * Hands the fight story to the heir (base pack onInherit): the earlier generations' fighters plus the one who just
 * closed a life, if they ever fought. Kept on the heir's own ext, so it saves and loads with them. No rng.
 */
export function fightOnInherit(prev: Player, next: Player, s: GameState): string | undefined {
  const old = fightLegacyOf(prev);
  const st = peekFight(prev);
  const tr = s.lang === 'tr';
  let entry: FightLegacy | undefined;
  if (st?.disc && hasFought(st)) {
    const belt = Object.keys(prev.flags).some((k) => k === `fx_belt_${st.disc}`) ? LEAGUE[st.disc][tr ? 1 : 0] + (tr ? ' kemeri' : ' belt') : undefined;
    const pro = st.w + st.l + st.d > 0;
    entry = { name: prev.firstName, disc: st.disc, peak: st.peak, record: pro ? recordLine(st, tr) : `${st.amW}-${st.amL}`, titles: st.titles, belt, night: st.night, year: s.year };
  }
  const list = entry ? [...old, entry].slice(-4) : old;
  if (!list.length) return undefined;
  next.ext = { ...(next.ext ?? {}), fightLegacy: list };
  if (!entry || (!entry.belt && !entry.night)) return undefined;
  return tr
    ? `${entry.name} ailenin ring hikâyesini sana bıraktı${entry.belt ? `: ${entry.belt} ve anlatılacak bir gece` : ''}.`
    : `${entry.name} left you the family's fight story${entry.belt ? `: the ${entry.belt} and a night worth telling` : ''}.`;
}

const lifeEvents: EventDef[] = [
  {
    id: 'base.fx_spotted',
    category: 'health',
    minAge: 14,
    maxAge: 24,
    once: true,
    weight: () => 10,
    when: (c) => free(c) && !peekFight(c.p)?.disc && c.p.stats.health >= 60 && !inCareer(c) && c.p.school !== 'university',
    title: (c) => c.t('A gym owner saw you on the heavy bag.', 'Bir salon sahibi seni kum torbasına vururken gördü.'),
    text: (c) => c.t('You were only messing about at the sports centre. He says you have fast hands and offers a month of free classes.', 'Spor merkezinde öylesine oyalanıyordun. Ellerinin hızlı olduğunu söylüyor ve bir ay bedava ders teklif ediyor.'),
    choices: [
      ...DISCS.map(
        (d): ChoiceDef => ({
          id: d,
          label: (c) => (d === 'boxing' ? c.t('Try boxing', 'Boksu dene') : d === 'kickboxing' ? c.t('Try kickboxing', 'Kick boksu dene') : c.t('Try MMA', 'MMA dene')),
          resolve: (c) => {
            const st = f(c);
            st.disc = d;
            talentOf(c, st);
            st.skill = Math.max(st.skill, 18);
            st.gym = c.s.year;
            c.h.stat('health', 3);
            return c.t(`A month of ${DISC_NAME[d][0]} and you were hooked. The owner says you could compete one day.`, `Bir ay ${DISC_NAME[d][1]} ve bağımlı oldun. Salon sahibi bir gün müsabakalara çıkabileceğini söylüyor.`);
          },
        }),
      ),
      {
        id: 'no',
        label: (c) => c.t('Thank him and leave', 'Teşekkür et ve çık'),
        resolve: (c) => c.t('You took the flyer. It is still on your fridge, under a magnet shaped like a lemon.', 'Broşürü aldın. Hâlâ buzdolabında, limon şeklinde bir magnetin altında duruyor.'),
      },
    ],
  },
  {
    id: 'base.fx_gloves',
    category: 'heirloom',
    minAge: 8,
    maxAge: 16,
    once: true,
    repeat: 'once_per_character',
    weight: () => 400,
    when: (c) => free(c) && c.h.has('fight_fam') && !c.h.has('fx_story') && !peekFight(c.p)?.disc && (c.p.flags.fight_fam ?? c.s.year) < c.s.year - 8,
    title: (c) => c.t('A pair of old gloves in the attic.', 'Tavan arasında bir çift eski eldiven.'),
    text: (c) =>
      c.t(
        `Cracked leather, a name written inside in marker. Someone in your family once fought${c.h.has('fight_fam_champ') ? ' for a belt, and won' : ''}.`,
        `Çatlamış deri, içinde keçeli kalemle yazılmış bir isim. Ailenden biri bir zamanlar ${c.h.has('fight_fam_champ') ? 'kemer için dövüşmüş ve kazanmış' : 'dövüşmüş'}.`,
      ),
    choices: [
      {
        id: 'train',
        label: (c) => c.t('Ask to join a fight gym', 'Bir dövüş salonuna yazılmak iste'),
        resolve: (c) => {
          const st = f(c);
          const d = DISCS.find((x) => c.h.has(`fight_fam_${x}`)) ?? 'boxing';
          st.disc = d;
          talentOf(c, st);
          st.skill = Math.max(st.skill, 15);
          st.gym = c.s.year;
          c.h.stat('happiness', 5);
          return c.t(`You started ${DISC_NAME[d][0]} the next week. The coach looked at your name twice and smiled.`, `Ertesi hafta ${DISC_NAME[d][1]} dersine başladın. Hoca adına iki kez bakıp gülümsedi.`);
        },
      },
      {
        id: 'keep',
        label: (c) => c.t('Hang them on your wall', 'Duvarına as'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('The gloves hang over your bed now. Your friends think they are very cool, and they are right.', 'Eldivenler artık yatağının üstünde asılı. Arkadaşların çok havalı olduklarını düşünüyor; haklılar.');
        },
      },
    ],
  },
  {
    id: 'base.fx_bully',
    category: 'school',
    minAge: 9,
    maxAge: 16,
    once: true,
    weight: () => 40,
    when: (c) => free(c) && (peekFight(c.p)?.skill ?? 0) >= 12 && c.p.school !== null,
    title: (c) => c.t('The school bully picked the wrong kid.', 'Okulun zorbası yanlış çocuğa bulaştı.'),
    text: (c) => c.t('He shoves a smaller kid into the lockers. You have been training for a while now, and he does not know that.', 'Daha küçük bir çocuğu dolaplara itiyor. Bir süredir antrenman yapıyorsun ve onun bundan haberi yok.'),
    choices: [
      {
        id: 'step',
        label: (c) => c.t('Step in and stand your ground', 'Araya gir, geri adım atma'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          if (c.rng.chance(0.3)) return c.t('He swung, you slipped it, he fell over his own bag. Detention for both of you, legend status for you.', 'O savurdu, sen sıyırdın, o da kendi çantasına takılıp düştü. İkinize de ceza, sana efsane statüsü.');
          return c.t('You stood in front of the kid and did not move. The bully looked at your stance and remembered an appointment.', 'Çocuğun önüne geçip kıpırdamadın. Zorba duruşuna baktı ve aniden bir randevusu olduğunu hatırladı.');
        },
      },
      {
        id: 'teacher',
        label: (c) => c.t('Get a teacher', 'Öğretmeni çağır'),
        resolve: (c) => c.t('Your coach always says the best fight is the one you never have. The teacher agreed.', 'Hocan hep en iyi kavganın hiç yapılmayan kavga olduğunu söyler. Öğretmen de aynı fikirdeydi.'),
      },
    ],
  },
  {
    id: 'base.fx_kid_wants',
    category: 'family',
    once: true,
    weight: () => 200,
    when: (c) => free(c) && hasFought(peekFight(c.p)) && c.h.relatives('child').some((k) => c.h.ageOf(k.person) >= 10 && c.h.ageOf(k.person) <= 17),
    setup: (c) => {
      const kids = c.h.relatives('child').filter((k) => c.h.ageOf(k.person) >= 10 && c.h.ageOf(k.person) <= 17);
      c.vars.kid = c.rng.pick(kids).person.id;
    },
    title: (c) => {
      const k = c.h.person(String(c.vars.kid));
      return c.t(`${k.firstName} wants to fight, like you.`, `${k.firstName} da senin gibi dövüşmek istiyor.`);
    },
    text: (c) => {
      const k = c.h.person(String(c.vars.kid));
      return c.t(`${k.firstName} found your old fight tapes and watched every single one. Twice.`, `${k.firstName} eski maç kayıtlarını bulmuş ve hepsini izlemiş. İki kez.`);
    },
    choices: [
      {
        id: 'train',
        label: (c) => c.t('Train them yourself', 'Kendin çalıştır'),
        resolve: (c) => {
          const k = c.h.person(String(c.vars.kid));
          c.h.closeness(k.id, 10);
          c.h.flag('fight_fam_coached');
          c.h.stat('happiness', 5);
          return c.t(`Early mornings in the garage, you and ${k.firstName}, a bag and a radio. The best hours of your week.`, `Sabahın köründe garajda sen, ${k.firstName}, bir torba ve bir radyo. Haftanın en güzel saatleri.`);
        },
      },
      {
        id: 'no',
        label: (c) => c.t('Forbid it', 'Yasakla'),
        resolve: (c) => {
          const k = c.h.person(String(c.vars.kid));
          c.h.closeness(k.id, -6);
          return c.t(`"You know what it costs," you said. ${k.firstName} slammed the door, then went to the gym anyway.`, `"Neye mal olduğunu biliyorsun," dedin. ${k.firstName} kapıyı çarptı, sonra yine de salona gitti.`);
        },
      },
      {
        id: 'gym',
        label: (c) => c.t("Send them to a friend's gym", 'Bir arkadaşının salonuna gönder'),
        resolve: (c) => {
          const k = c.h.person(String(c.vars.kid));
          c.h.closeness(k.id, 4);
          return c.t(`Your old teammate runs a good gym. ${k.firstName} came home sore and grinning.`, `Eski takım arkadaşın iyi bir salon işletiyor. ${k.firstName} eve her yeri ağrıyarak ve sırıtarak döndü.`);
        },
      },
    ],
  },
  {
    id: 'base.fx_comeback',
    category: 'money',
    minAge: 38,
    maxAge: 55,
    once: true,
    weight: () => 150,
    when: (c) => free(c) && c.h.has('fx_retired') && !c.h.has('fx_banned') && !isFighter(c) && (peekFight(c.p)?.peak ?? 0) >= RANKED && c.p.stats.health >= 45 && wellEnough(c),
    title: (c) => c.t('An exhibition fight offer, for old times\' sake.', 'Eski günlerin hatırına bir gösteri maçı teklifi.'),
    text: (c) => c.t('Eight rounds against another retired name. Big arena, bigger money, and your body has opinions.', 'Emekli bir başka isme karşı sekiz raunt. Büyük salon, daha büyük para; vücudunun da bu konuda fikirleri var.'),
    choices: [
      {
        id: 'yes',
        label: (c) => c.t('Lace up one more time', 'Bir kez daha eldivenleri giy'),
        badge: 'Big money',
        resolve: (c) => {
          const st = f(c);
          const pay = wage(c, (st.peak >= CHAMP ? 150000 : 40000) + c.rng.int(0, 30) * 1000);
          c.h.money(pay);
          c.h.stat('health', -6);
          st.head += 1;
          const hurt = c.rng.chance(0.2) ? injure(c, 'concussion') : '';
          gainFans(st, 20000);
          return c.t(`You went the distance, slower and smarter. ${c.h.fmt(pay)}, and a week of walking like a robot.`, `Daha yavaş ama daha akıllıca, maçı sonuna kadar götürdün. ${c.h.fmt(pay)} ve bir hafta robot gibi yürümek.`) + hurtLine(c, hurt);
        },
      },
      {
        id: 'no',
        label: (c) => c.t('Politely decline', 'Kibarca reddet'),
        resolve: (c) => c.t('You said no and watched the fight from your sofa, commentating louder than the commentators.', 'Hayır dedin ve maçı kanepeden, spikerlerden yüksek sesle yorum yaparak izledin.'),
      },
    ],
  },
  {
    id: 'base.fx_hall',
    category: 'fame',
    minAge: 45,
    once: true,
    weight: () => 300,
    when: (c) => free(c) && c.h.has('fx_champ') && !isFighter(c),
    title: (c) => c.t('The Hall of Fame is calling.', 'Şöhretler Müzesi arıyor.'),
    text: (c) => c.t('They want your old gloves for a glass case and you on a stage, in a suit, saying something wise.', 'Eski eldivenlerini bir vitrine, seni de takım elbiseyle sahneye, bilgece bir şeyler söylemen için istiyorlar.'),
    apply: (c) => {
      c.h.stat('happiness', 10);
      gainFans(f(c), 15000);
      return c.t('You were inducted into the Hall of Fame. You thanked your first coach, your mother and your chin, in that order.', 'Şöhretler Müzesi\'ne alındın. Sırasıyla ilk hocana, annene ve çenene teşekkür ettin.');
    },
    tone: 'good',
  },
];

// ------------------------------------------------------------------ activities

const GYM_LINES: Pair[] = [
  ['Pads, bag, skipping rope, repeat. You left the gym walking like a cowboy.', 'Lapa, torba, ip, tekrar. Salondan kovboy gibi yürüyerek çıktın.'],
  ['You finally landed the combination the coach has been shouting for a month.', 'Hocanın bir aydır bağırdığı kombinasyonu sonunda oturttun.'],
  ['Light sparring: you got hit in the face and liked it a little. That is how it starts.', 'Hafif sparing: yüzüne bir tane yedin ve biraz hoşuna gitti. Her şey böyle başlıyor.'],
  ['The coach made the whole class do burpees because someone laughed. It was you. Everybody knows.', 'Biri güldüğü için hoca bütün sınıfa şınav-sıçrama yaptırdı. Gülen sendin. Herkes biliyor.'],
  ['You did five rounds on the bag and your shoulders now belong to someone else.', 'Torbada beş raunt çalıştın ve omuzların artık başkasına ait.'],
  ['You drilled the same move for an hour. In the shower, your body was still drilling it.', 'Aynı hareketi bir saat çalıştın. Duşta bile vücudun hâlâ çalışıyordu.'],
  ['Footwork drills for an hour. No punching at all. You have never been so tired from moving your feet.', 'Bir saat ayak çalışması. Hiç yumruk yok. Ayaklarını oynatmaktan hiç bu kadar yorulmamıştın.'],
  ['You held the pads for a beginner. Watching them get better in one hour reminded you how far you have come.', 'Yeni başlayan birine lapa tuttun. Onun bir saatte gelişmesini izlemek, senin ne kadar yol aldığını hatırlattı.'],
  ['The old fighter in the corner gave you one piece of advice about your elbow. It changed everything.', 'Köşedeki eski dövüşçü dirseğinle ilgili tek bir tavsiye verdi. Her şeyi değiştirdi.'],
  ['A shadowboxing round in front of the mirror. You look more like a fighter than you did last year.', 'Aynanın karşısında bir raunt gölge boksu. Geçen yıla göre daha çok dövüşçüye benziyorsun.'],
  ['Ten minutes of skipping without tripping once. The coach nodded. A nod from that coach is a medal.', 'On dakika boyunca bir kez bile takılmadan ip atladın. Hoca başını salladı. O hocadan bir baş selamı madalya demek.'],
  ['You sparred with someone left-handed and everything you knew went backwards. Good lesson. Sore lesson.', 'Solak biriyle sparing yaptın ve bildiğin her şey tersine döndü. İyi bir ders. Acıtan bir ders.'],
  ['You sparred with someone much taller and learned all about distance, mostly the hard way.', 'Çok daha uzun biriyle antrenman maçı yaptın ve mesafe hakkında her şeyi öğrendin; çoğunu zor yoldan.'],
  ['An hour of core work. Laughing hurts now. Everything is a little bit funny, which is unfortunate.', 'Bir saat karın çalışması. Artık gülmek acıtıyor. Her şey biraz komik; bu da talihsizlik.'],
  ['The gym was nearly empty, so the coach gave you a private lesson. You learned more in an hour than in a month.', 'Salon neredeyse boştu, koç sana özel ders verdi. Bir saatte bir ayda öğrendiğinden fazlasını öğrendin.'],
  ['You wrapped your hands perfectly without help. The rest of the session went just as smoothly.', 'Ellerini yardım almadan mükemmel sardın. Antrenmanın geri kalanı da aynı rahatlıkla geçti.'],
];

/** A camp that ends in an injury: true of any discipline and any injury. Turned without an RNG call (lines.ts rotate). */
const CAMP_HURT: Pair[] = [
  ['A sparring partner caught you clean in week three. You finished camp hurt and told nobody.', 'Üçüncü haftada sparing partnerinden sert bir darbe aldın. Kampı sakat bitirdin ve kimseye söylemedin.'],
  ['You trained through the pain in the last week of camp. The pain won, and you went home hurt.', 'Kampın son haftasında ağrıya rağmen çalıştın. Ağrı kazandı; eve sakat döndün.'],
  ['One round too many at the end of a long day, and something gave. You spent the rest of camp on ice packs.', 'Uzun bir günün sonunda bir raunt fazla yaptın ve sakatlandın. Kampın kalanını buz torbalarıyla geçirdin.'],
  ['You slipped on a wet mat in week two and hurt yourself. "I am fine," you told your coach, who did not believe it.', 'İkinci haftada ıslak minderde kayıp sakatlandın. Hocana "İyiyim" dedin; inanmadı.'],
];

const CAMP_LINES: Pair[] = [
  ['Six weeks of two-a-days. You can do a hundred push-ups and can no longer climb stairs.', 'Altı hafta günde iki idman. Yüz şınav çekebiliyorsun ama artık merdiven çıkamıyorsun.'],
  ['Hard sparring every Tuesday and Friday. You know every one of your teammates by the shape of their fists.', 'Her salı ve cuma sert sparing. Takım arkadaşlarının hepsini yumruklarının şeklinden tanıyorsun.'],
  ['Your coach brought in a sparring partner who fights exactly like your next opponent. You hate him now.', 'Hocan sıradaki rakibinle aynı stilde dövüşen bir sparing partneri getirdi. Artık ondan nefret ediyorsun.'],
  ['Hill sprints at dawn, film study at night. You dream in rounds.', 'Şafakta yokuş koşusu, gece maç analizi. Rüyalarını bile raunt raunt görüyorsun.'],
  ['You cut sugar, bread and joy for eight weeks. You made weight with a kilo to spare and dreamed about cake.', 'Sekiz hafta şekeri, ekmeği ve keyfi kestin. Kiloya bir kilo payla girdin ve rüyanda pasta gördün.'],
  ['The camp was in a small town with one gym and no distractions. You came back sharper than you have ever been.', 'Kamp tek salonu olan, oyalanacak hiçbir şeyi olmayan küçük bir kasabadaydı. Hiç olmadığın kadar keskin döndün.'],
  ['Your coach changed your whole game plan two weeks out. You argued, then you drilled it until it felt like yours.', 'Hocan maça iki hafta kala bütün oyun planını değiştirdi. Tartıştın; sonra seninmiş gibi gelene kadar çalıştın.'],
];

/** Whether amateur tournaments are for this player at all (a serious illness only puts one off). */
const tournamentOpen = (c: Ctx) => free(c) && !isFighter(c) && (peekFight(c.p)?.skill ?? 0) >= 20 && !!peekFight(c.p)?.disc && c.p.stats.health >= 40 && !doneFighting(c);
/** A fighter's one camp of the year is still to come. */
const campOpen = (c: Ctx) => isFighter(c) && f(c).camp !== c.s.year;
/** Practice adds up to a cap, and never takes away what a fighter already has. */
const practise = (c: Ctx, st: FightExt, cap: number, gain: number) => Math.max(st.skill, Math.min(cap, talentOf(c, st), st.skill + gain));

const activities: ActivityDef[] = [
  {
    id: 'fx_gym',
    label: (c) => c.t('Train at a fight gym', 'Dövüş salonunda antrenman yap'),
    description: (c) => c.t('Boxing, kickboxing or MMA: +Health, skill', 'Boks, kick boks ya da MMA: +Sağlık, beceri'),
    group: 'Mind & Body',
    minAge: 8,
    available: (c) => free(c) && !isFighter(c) && c.p.stats.health >= 25 && (c.age < 18 || c.p.money >= wage(c, 300)),
    lockReason: (c) => (isFighter(c) ? c.t('You train for your fights already', 'Zaten maçların için çalışıyorsun') : c.p.stats.health < 25 ? c.t('Needs Health 25+', 'Sağlık 25+ gerekir') : c.t('Not enough money', 'Para yetmiyor')),
    run: (c) => {
      const st = f(c);
      if (!st.disc) return { event: 'base.fx_pick' };
      if (c.age >= 18) c.h.money(-wage(c, 300));
      const gain = c.age < 25 ? c.rng.int(3, 6) : c.age < 40 ? c.rng.int(2, 4) : 1;
      st.skill = practise(c, st, c.age < 16 ? 40 : 60, gain);
      st.gym = c.s.year;
      c.h.stat('health', 2);
      c.h.stat('happiness', 2);
      if (c.rng.chance(0.05)) {
        c.h.stat('health', -4);
        return c.t('You rolled your ankle skipping rope, which the coach says has never happened before in human history.', 'İp atlarken bileğini burktun; hocaya göre insanlık tarihinde bu daha önce hiç olmamış.');
      }
      const base = say(c, 'fx_gym', GYM_LINES);
      // a talent the coach notices: the invitation to compete opens (base.fx_go_am)
      if (st.skill >= 30 && canCompete(c) && st.invite === undefined) return { event: 'base.fx_go_am' };
      return base;
    },
  },
  {
    id: 'fx_tournament',
    label: (c) => c.t('Enter an amateur tournament', 'Amatör turnuvaya katıl'),
    description: (c) => c.t('Test yourself in a real bout', 'Gerçek bir maçta kendini dene'),
    group: 'Mind & Body',
    minAge: 12,
    maxAge: 35,
    available: (c) => tournamentOpen(c) && wellEnough(c),
    onlyWhere: tournamentOpen,
    lockReason: illReason,
    run: (c) => {
      const st = f(c);
      const opp = c.rng.int(15, 45);
      const p = Math.max(0.1, Math.min(0.85, 0.5 + (st.skill - opp) / 60));
      st.gym = c.s.year;
      if (c.rng.chance(p)) {
        st.amW++;
        st.skill = practise(c, st, 70, 2);
        c.h.stat('happiness', 6);
        if (canCompete(c) && (st.invite === undefined || st.invite <= c.s.year - 3)) return { event: 'base.fx_go_am' };
        const city = c.p.city;
        return say(c, 'fx_tour_win', [
          [`You won your bout at a sports hall in ${city}. The medal is cheap and you will keep it forever.`, `${loc(cityName(city, 'tr'))} bir spor salonunda maçını kazandın. Madalya ucuz, ama onu sonsuza dek saklayacaksın.`],
          ['Three fights in one weekend, three wins. You slept on the bus home with the trophy in your lap.', 'Bir hafta sonunda üç maç, üç galibiyet. Eve dönerken otobüste kupa kucağında uyudun.'],
          ['You won the final on a split decision. Your coach hugged you so hard your headguard came off.', 'Finali ikiye bir hakem kararıyla kazandın. Hocan sana öyle sarıldı ki kaskın çıktı.'],
          ['A clean win in the regional championship. The local paper spelled your name wrong, and you bought five copies.', 'Bölge şampiyonasında temiz bir galibiyet. Yerel gazete adını yanlış yazdı; sen yine de beş tane aldın.'],
        ]);
      }
      st.amL++;
      st.skill = practise(c, st, 70, 1);
      c.h.stat('happiness', -3);
      c.h.stat('health', -2);
      return say(c, 'fx_tour_loss', [
        ['You lost a close one on points. Your coach says the judges had a long day. You had a longer one.', 'Puanla, kıl payı kaybettin. Hocan hakemlerin uzun bir gün geçirdiğini söylüyor. Seninki daha da uzundu.'],
        ['Out in the first round to a kid with arms like a crane. You will remember his name.', 'İlk turda kolları vinç gibi bir çocuğa elendin. Adını unutmayacaksın.'],
        ['You gassed out in the third round. Tomorrow: more running, less complaining.', 'Üçüncü rauntta nefesin kesildi. Yarın: daha çok koşu, daha az şikâyet.'],
      ]);
    },
  },
  {
    id: 'fx_camp',
    label: (c) => c.t('Hard training camp', 'Sert hazırlık kampı'),
    description: (c) => {
      const k = conditioning(c.p, c.s.year);
      if (k.injured) return c.t('Skill and an edge in your next fight; you are injured: high injury risk', 'Beceri ve sıradaki maçta avantaj; sakatsın: sakatlık riski yüksek');
      if (tiredForHard(c.p, c.s.year)) return c.t('Skill and an edge in your next fight; you are tired: high injury risk', 'Beceri ve sıradaki maçta avantaj; yorgunsun: sakatlık riski yüksek');
      return c.t('Skill and an edge in your next fight; injury risk', 'Beceri ve sıradaki maçta avantaj; sakatlık riski');
    },
    group: 'Career',
    minAge: 16,
    available: (c) => campOpen(c) && wellEnough(c),
    onlyWhere: campOpen,
    lockReason: illReason,
    run: (c) => {
      const st = f(c);
      st.camp = c.s.year;
      // the camp's load and its single injury roll are fitness-state's, so its fatigue is counted once
      const r = fightTraining(c, 'camp');
      if (r.injured) {
        c.h.stat('health', -6);
        st.edge = (st.edge ?? 0) - 2;
        const hurt = r.injured === 'tear' ? injure(c, disc(c) === 'kickboxing' ? 'sprained_ankle' : 'broken_arm') : '';
        return rotate(c, 'fx_camp.hurt', CAMP_HURT) + (hurt ? c.t(` The injury: ${hurt}.`, ` Sakatlığın: ${hurt}.`) : '');
      }
      grow(c, st, c.age < 33 ? c.rng.int(1, 2) : 1);
      c.h.stat('health', 1);
      c.h.stat('happiness', -1);
      return say(c, 'fx_camp', CAMP_LINES);
    },
  },
  {
    id: 'fx_hype',
    label: (c) => c.t('Promote yourself online', 'Kendini internette tanıt'),
    description: (c) => c.t('Training clips and fight talk: more fans', 'Antrenman videoları ve maç sohbetleri: daha çok hayran'),
    group: 'Career',
    minAge: 16,
    hideWhenUnavailable: true,
    available: (c) => isFighter(c) && c.p.jobLevel >= PRO,
    run: (c) => {
      const st = f(c);
      const got = gainFans(st, 800 + c.p.jobLevel * 1500 + st.fans * 0.03);
      if (c.rng.chance(0.15)) {
        st.fans = Math.max(0, st.fans - Math.round(got * 1.5));
        return c.t('You posted a hot take about your next opponent. It aged badly within the hour.', 'Sıradaki rakibin hakkında iddialı bir paylaşım yaptın. Bir saat içinde kötü eskidi.');
      }
      return c.t(`A training clip of you on the speed bag went around. ${compact(got, 'en')} new fans.`, `Hız topunda çalıştığın bir antrenman videosu elden ele dolaştı. ${compact(got, 'tr')} yeni hayran.`);
    },
  },
  {
    id: 'fx_callout',
    label: (c) => c.t('Call out a bigger name', 'Daha büyük bir isme meydan oku'),
    description: (c) => c.t('A bigger fight and purse next time, more fans', 'Sonraki maç ve ödül daha büyük, daha çok hayran'),
    group: 'Career',
    minAge: 16,
    hideWhenUnavailable: true,
    available: (c) => isFighter(c) && c.p.jobLevel >= PRO && !c.h.has('fx_callout'),
    run: (c) => {
      const st = f(c);
      c.h.flag('fx_callout');
      st.next = Math.min(st.next ?? c.s.year + 1, c.s.year + 1);
      if (c.rng.chance(0.3)) {
        st.fans = Math.round(st.fans * 0.97);
        return c.t('You called him out on camera. He replied with one laughing emoji, and the internet laughed with him. The fight is still on.', 'Kameraya bakıp ona meydan okudun. O tek bir gülen emojiyle cevap verdi, internet de onunla birlikte güldü. Maç yine de yapılacak.');
      }
      const got = gainFans(st, 2500 + c.p.jobLevel * 3000);
      return c.t(`"Sign the contract or stop calling yourself a fighter." The clip did numbers: ${compact(got, 'en')} new fans. The fight is booked.`, `"Ya sözleşmeyi imzala ya da kendine dövüşçü demeyi bırak." Video patladı: ${compact(got, 'tr')} yeni hayran. Maç ayarlandı.`);
    },
  },
  {
    id: 'fx_retire',
    label: (c) => c.t('Hang up the gloves', 'Eldivenleri as'),
    description: (c) => c.t('Retire from fighting', 'Dövüş kariyerini bitir'),
    group: 'Career',
    minAge: 16,
    hideWhenUnavailable: true,
    available: (c) => isFighter(c) && !f(c).bout,
    run: hangUpGloves,
  },
  {
    id: 'fx_class',
    label: (c) => c.t('Run an extra class', 'Fazladan ders ver'),
    description: (c) => c.t('Kids, beginners or a fighters\' class: a little money', 'Çocuklar, yeni başlayanlar ya da dövüşçüler: biraz ek gelir'),
    group: 'Career',
    minAge: 18,
    hideWhenUnavailable: true,
    available: (c) => isFightCoach(c),
    run: (c) => {
      const pay = wage(c, 600 + c.p.jobLevel * 500);
      c.h.money(pay);
      c.h.stat('happiness', 3);
      return say(c, 'fx_class', [
        [`A Saturday class for kids: forty minutes of chaos and one perfect jab. ${c.h.fmt(pay)}.`, `Cumartesi çocuk dersi: kırk dakika kaos ve tek bir kusursuz direkt. ${c.h.fmt(pay)}.`],
        [`An evening class for office workers who wanted to hit something. They hit things. ${c.h.fmt(pay)}.`, `Bir şeylere vurmak isteyen ofis çalışanları için akşam dersi. Vurdular. ${c.h.fmt(pay)}.`],
        [`A self-defence workshop for a women's club. The best students you have had in years. ${c.h.fmt(pay)}.`, `Bir kadın derneğine kendini savunma atölyesi. Yıllardır gördüğün en iyi öğrenciler. ${c.h.fmt(pay)}.`],
      ]);
    },
  },
];

// ------------------------------------------------------------------ yearly tick, schedule, tiles, panel

const PUT_OFF: ((n: string) => Pair)[] = [
  (n) => [`Your big fight was put off to next year: ${n}. Get well first.`, `Büyük maçın gelecek yıla ertelendi: ${n}. Önce iyileşmen gerek.`],
  (n) => [`The doctor would not sign for this year's big fight: ${n}. New date next year.`, `Doktor bu yılki büyük maçına onay vermedi: ${n}. Yeni tarih gelecek yıl.`],
];
const CALLED_OFF: ((n: string) => Pair)[] = [
  (n) => [`You did not fight this year: ${n}. Get well first.`, `Bu yıl maça çıkmadın: ${n}. Önce iyileşmen gerek.`],
  (n) => [`The doctor kept you off every card this year: ${n}.`, `Doktor bu yıl hiçbir maça çıkmana izin vermedi: ${n}.`],
];

/** Once a year: the fighter's body and craft, the smaller fights on the undercard, forced retirement. */
export function fightOnYear(c: Ctx): void {
  const st = peekFight(c.p);
  if (!st) return;
  // a hobbyist's skill rusts without the gym
  if (!isFighter(c)) {
    if (st.gym !== undefined && c.s.year - st.gym >= 2 && st.skill > 0) st.skill = Math.max(0, st.skill - 2);
    return;
  }
  st.disc ??= discOfJob(c.p.jobId);
  // forced endings
  if (c.age >= 41 || c.p.stats.health < 20 || st.head >= 12) {
    c.h.log(retire(c, st.head >= 12 ? 'head' : c.age >= 41 ? 'age' : 'health'), 'big');
    return;
  }
  if (c.age >= 37 && c.rng.chance(0.15 + (c.age - 37) * 0.08)) {
    c.h.log(retire(c, c.p.jobLevel >= CHAMP ? 'top' : 'age'), 'big');
    return;
  }
  // craft grows young and fades after the early thirties
  const drift = c.age < 24 ? 2 : c.age < 30 ? 1 : c.age < 34 ? 0 : -2 - Math.floor((c.age - 34) / 2);
  if (drift > 0) grow(c, st, drift);
  else st.skill = Math.max(0, st.skill + drift);
  if (st.head >= 8) c.h.stat('smarts', -1);
  // daily training keeps a fighter's body strong, less so with age; it is booked as two gym sessions (no rng), so
  // the fighter's conditioning, load and habit are the fitness pilot's numbers
  c.h.stat('health', c.age < 30 ? 3 : c.age < 35 ? 2 : 1);
  fightTraining(c, 'gym');
  fightTraining(c, 'gym');
  // the smaller fights of the year (no mini-game): amateurs fight often, contenders rarely
  let n = c.p.jobLevel === AM ? 2 : c.p.jobLevel === PRO ? 2 : c.p.jobLevel === RANKED ? 1 : 0;
  // no bout with a serious illness or injury: the big one is put off, the smaller ones are called off
  const sick = acuteIllness(c.p);
  if (sick) {
    const due = (st.next ?? 0) <= c.s.year;
    if (due) st.next = c.s.year + 1;
    if (due || n > 0) c.h.log(rotateWith(c, due ? 'fx.put_off' : 'fx.called_off', due ? PUT_OFF : CALLED_OFF, condName(c, sick.id)), 'bad');
    n = 0;
  }
  if (n > 0) {
    let w = 0;
    let l = 0;
    let usd = 0;
    for (let i = 0; i < n; i++) {
      const opp = c.p.jobLevel === AM ? c.rng.int(18, 45) : c.p.jobLevel === PRO ? c.rng.int(42, 66) : c.rng.int(58, 80);
      const out = quickBout(c, st, opp);
      const won = out === 'koW' || out === 'decW';
      if (c.p.jobLevel === AM) {
        if (won) st.amW++;
        else if (out !== 'draw') st.amL++;
      } else {
        if (won) st.w++;
        else if (out === 'draw') st.d++;
        else st.l++;
        if (out === 'koW') st.ko++;
        if (out === 'koL') {
          st.koL++;
          st.head += 1;
        }
        usd += (won ? c.rng.int(2, 5) * 1000 : 1500) * (c.p.jobLevel >= RANKED ? 2 : 1);
      }
      if (won) w++;
      else if (out !== 'draw') l++;
    }
    const net = payPurse(c, usd);
    gainFans(st, (c.p.jobLevel + 1) * 300 * w);
    const rec = c.p.jobLevel === AM ? `${st.amW}-${st.amL}` : recordOf(st);
    const res = l === 0 ? c.t('won them all', 'hepsini kazandın') : w === 0 ? c.t('lost them all', 'hepsini kaybettin') : c.t(`won ${w}, lost ${l}`, `${w} galibiyet, ${l} mağlubiyet`);
    const cash = net > 0 ? c.t(` Purses: ${c.h.fmt(net)}.`, ` Kazanç: ${c.h.fmt(net)}.`) : '';
    c.h.log(
      n === 1
        ? c.t(`A smaller fight on another card this year: you ${l ? 'lost it' : w ? 'won it' : 'drew'}. Record: ${rec}.${cash}`, `Bu yıl alt kartta küçük bir maç: ${l ? 'kaybettin' : w ? 'kazandın' : 'berabere kaldın'}. Rekorun: ${rec}.${cash}`)
        : c.t(`Two smaller bouts this year: you ${res}. Record: ${rec}.${cash}`, `Bu yıl iki küçük maç: ${res}. Rekorun: ${rec}.${cash}`),
      l > w ? 'bad' : 'good',
    );
  }
  // a fighter's following fades a little between big nights
  st.fans = Math.round(st.fans * 0.96);
}

/** The year's main fight (or the after-career offer), only in a year nobody else scheduled. No rng. */
export function fightSchedule(c: Ctx, current: string | null): string | null {
  if (current || c.p.jailYears > 0) return current;
  // the family's fight story, once, at an age to be told it (boxer pilot)
  if (c.age >= 8 && c.age <= 14 && !c.h.has('fx_story') && storyTeller(c.p) && !isFighter(c)) return 'base.fx_family_story';
  const st = peekFight(c.p);
  if (!st) return current;
  if (isFighter(c) && c.p.jobLevel === AM && !st.bout) {
    // the amateur's big moments come first: the world championships, then a promoter at the door
    if (st.national && !c.h.has('fx_worlds') && st.amW >= 3 && wellEnough(c)) return 'base.job_fx_worlds';
    if ((st.amW >= 4 || (c.age >= 20 && st.amW >= 2)) && (st.proAsk ?? -99) <= c.s.year - 2) return 'base.job_fx_turn_pro';
  }
  if (isFighter(c) && !st.bout && (st.next ?? 0) <= c.s.year && c.p.stats.health >= 20 && wellEnough(c)) return 'base.job_fx_card';
  if (!isFighter(c) && st.after !== undefined && st.after <= c.s.year) return 'base.fx_after';
  return current;
}

export function fightTiles(s: GameState): { label: string; value: string }[] {
  const st = peekFight(s.player);
  if (!st || !hasFought(st)) return [];
  const tr = s.lang === 'tr';
  const p = s.player;
  const fighting = FIGHT_JOB_IDS_ARR.includes(p.jobId ?? '');
  if (!fighting && st.retired === undefined) return [];
  const out: { label: string; value: string }[] = [];
  if (fighting && p.jobLevel === AM) out.push({ label: tr ? 'Amatör rekor' : 'Amateur record', value: `${st.amW}-${st.amL}` });
  else if (st.w + st.l + st.d > 0) out.push({ label: tr ? 'Rekor' : 'Record', value: recordLine(st, tr) });
  if (fighting && p.jobLevel === RANKED && st.rank > 0) out.push({ label: tr ? 'Sıralama' : 'Ranking', value: `#${st.rank}` });
  if (st.fans >= 1000) out.push({ label: tr ? 'Hayran' : 'Fans', value: compact(st.fans, s.lang ?? 'en') });
  return out;
}
const FIGHT_JOB_IDS_ARR = Object.values(FIGHT_JOB);

/** The fight record card on the Career tab. No rng. */
export function fightPanel(s: GameState): PackPanel | null {
  const p = s.player;
  const st = peekFight(p);
  const d = discOfJob(p.jobId);
  if (!st || !d || p.retired) return null;
  const tr = s.lang === 'tr';
  const rows: PackPanel['rows'] = [];
  rows.push({ label: tr ? 'Branş' : 'Discipline', value: tr ? cap(DISC_NAME[d][1]) : DISC_NAME[d][0].charAt(0).toUpperCase() + DISC_NAME[d][0].slice(1) });
  if (st.amW + st.amL > 0) rows.push({ label: tr ? 'Amatör rekor' : 'Amateur record', value: `${st.amW}-${st.amL}` });
  if (p.jobLevel >= PRO) rows.push({ label: tr ? 'Profesyonel rekor' : 'Pro record', value: recordLine(st, tr) });
  if (p.jobLevel === RANKED) rows.push({ label: tr ? 'Dünya sıralaması' : 'World ranking', value: st.rank > 0 ? `#${st.rank}` : '—', tone: st.rank > 0 && st.rank <= TITLE_RANK ? 'good' : undefined });
  if (p.jobLevel >= CHAMP) rows.push({ label: tr ? 'Unvan savunması' : 'Title defences', value: String(st.defenses), tone: 'good' });
  rows.push({ label: tr ? 'Beceri' : 'Skill', value: `${Math.round(st.skill)}/100` });
  if (st.fans >= 100) rows.push({ label: tr ? 'Hayran' : 'Fans', value: compact(st.fans, s.lang ?? 'en') });
  if (st.head >= 6) rows.push({ label: tr ? 'Doktor' : 'Doctor', value: tr ? 'Endişeli' : 'Worried', tone: 'bad' });
  const L = storyTeller(p);
  if (L) rows.push({ label: tr ? 'Aile mirası' : 'Family legacy', value: L.belt ? `${L.name}: ${L.belt}` : `${L.name}: ${L.record}` });
  const nextYear = st.next ?? s.year + 1;
  rows.push({ label: tr ? 'Sıradaki büyük maç' : 'Next big fight', value: nextYear <= s.year + 1 ? (tr ? 'Gelecek yıl' : 'Next year') : tr ? `${nextYear - s.year} yıl sonra` : `In ${nextYear - s.year} years` });
  const note =
    p.jobLevel === AM
      ? tr
        ? 'Amatör maçları kazan; organizatörler profesyonel sözleşmeyle gelir.'
        : 'Win amateur bouts and the promoters come with a pro contract.'
      : p.jobLevel === PRO
        ? tr
          ? 'On galibiyet ve iyi bir rekor seni dünya sıralamasına sokar.'
          : 'Ten wins and a good record put you in the world rankings.'
        : p.jobLevel === RANKED
          ? tr
            ? `İlk ${TITLE_RANK}'e gir, unvan maçı gelsin.`
            : `Reach the top ${TITLE_RANK} for a title shot.`
          : tr
            ? 'Kemerini koru; üç savunmadan sonra birleştirme maçı gelir.'
            : 'Defend your belt; after three defences comes a unification fight.';
  return { group: 'Career', title: tr ? 'Dövüş karnesi' : 'Fight record', rows, note };
}

export const fightRibbons: RibbonDef[] = [
  {
    id: 'fx_belt',
    name: 'Belt Holder',
    nameTr: 'Kemer Sahibi',
    desc: 'Won a championship belt.',
    descTr: 'Bir şampiyonluk kemeri kazandı.',
    test: (_r, p) => p.flags.fx_champ !== undefined,
  },
];

export const fightEvents: EventDef[] = [card, round, after, pick, familyStory, ...careerEvents, ...lifeEvents];
export const fightActivities: ActivityDef[] = activities;

export { fightOf, peekFight, FIGHT_JOB };
