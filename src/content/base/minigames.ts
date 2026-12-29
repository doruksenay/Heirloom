import type { ActivityDef, ChoiceDef, Ctx, EventDef } from '../types';
import type { Player } from '../../engine/types';
import { wage } from './util';
import { rotate, type Pair } from './lines';
import { SCHOOL_GROUP, inSchool, nudgeGrades } from './young-kit';
import { assets, MAX_ASSETS, type Asset } from './leisure';

// Mini-games (content plan batch 11, free), played in the ordinary event card: each round is an event, and a
// choice's `next` opens the following round at once (engine: ChoiceDef.next). Rounds in the middle write nothing to
// the log; the last one writes the result. State between rounds lives in p.ext.mini and is removed at the end.
//
// - Quick quiz: three sums against the clock of your own nerves, sized to your age. Good scores lift grades.
// - Haggle: a seller at a flea market has a price she will not go below and a limited patience. Read her
//   reactions, offer, wait, or walk away.

interface QuizState {
  kind: 'quiz';
  round: number;
  right: number;
}
interface HaggleState {
  kind: 'haggle';
  item: number;
  ask: number;
  floor: number;
  worth: number;
  patience: number;
  round: number;
  /** Your last offer, 0 before the first. */
  last: number;
  /** The seller's reaction to the last offer, an index into REACT. */
  mood: number;
  /** What a dealer nearby guesses it is worth (worth ± 15%), shown to the player. Older saves have none. */
  hint?: number;
}
type Mini = QuizState | HaggleState;

const mini = (p: Player) => p.ext?.mini as Mini | undefined;
const setMini = (c: Ctx, m: Mini | undefined) => {
  const ext = (c.p.ext ??= {});
  if (m) ext.mini = m;
  else delete ext.mini;
};

// ------------------------------------------------------------------ quick quiz

export const QUIZ_ROUNDS = 3;

/** A sum for this age: [question, answer]. One to three rng draws. */
function sum(c: Ctx): [string, number] {
  const r = (a: number, b: number) => c.rng.int(a, b);
  if (c.age <= 9) {
    const a = r(3, 15);
    const b = r(2, 12);
    return c.rng.chance(0.5) || a <= b ? [`${a} + ${b}`, a + b] : [`${a} − ${b}`, a - b];
  }
  if (c.age <= 12) {
    const a = r(3, 12);
    const b = r(3, 12);
    return [`${a} × ${b}`, a * b];
  }
  // playtest round 2 (#17): every grown-up tester scored 3/3; from 13 the sums take real work in your head
  const a = r(12, 29);
  const b = r(6, 9);
  const d = r(15, 60);
  return [`${a} × ${b} − ${d}`, a * b - d];
}

const QUIZ: EventDef = {
  id: 'base.mg_quiz',
  category: 'school',
  scheduled: true,
  noRewind: true,
  setup: (c) => {
    const m = mini(c.p);
    if (!m || m.kind !== 'quiz') setMini(c, { kind: 'quiz', round: 0, right: 0 });
    const [q, ans] = sum(c);
    // two near misses, then the right answer goes in one of three places
    // from 13 the near misses end in the same digit, so the last digit gives nothing away
    const big = c.age > 12 ? 10 : 1;
    const off1 = c.rng.int(1, 3) * big * (c.rng.chance(0.5) ? 1 : -1);
    let off2 = c.rng.int(1, 10) * big * (c.rng.chance(0.5) ? 1 : -1);
    if (off2 === off1) off2 = -off1 * 2;
    const opts = [ans, Math.max(0, ans + off1), Math.max(0, ans + off2)];
    if (new Set(opts).size < 3) opts[2] = ans + 11;
    const at = c.rng.int(0, 2);
    [opts[0], opts[at]] = [opts[at], opts[0]];
    c.vars.q = q;
    c.vars.ans = ans;
    opts.forEach((o, i) => (c.vars[`o${i}`] = o));
  },
  title: (c) => {
    const m = mini(c.p) as QuizState | undefined;
    const n = (m?.round ?? 0) + 1;
    return c.t(`Quick quiz: question ${n} of ${QUIZ_ROUNDS}`, `Hızlı sınav: soru ${n}/${QUIZ_ROUNDS}`);
  },
  text: (c) => `${c.vars.q} = ?`,
  choices: [0, 1, 2].map(
    (i): ChoiceDef => ({
      id: `o${i}`,
      label: (c) => String(c.vars[`o${i}`] ?? '?'),
      resolve: (c) => {
        const m = (mini(c.p) as QuizState | undefined) ?? { kind: 'quiz', round: 0, right: 0 };
        m.round++;
        if (Number(c.vars[`o${i}`]) === Number(c.vars.ans)) m.right++;
        if (m.round < QUIZ_ROUNDS) {
          setMini(c, m);
          return '';
        }
        setMini(c, undefined);
        return quizResult(c, m.right);
      },
      next: (c) => (mini(c.p)?.kind === 'quiz' ? 'base.mg_quiz' : undefined),
    }),
  ),
};

const QUIZ_3: Pair[] = [
  ['Three out of three in the quick quiz. The teacher wrote "Excellent!" and underlined it twice.', 'Hızlı sınavda üçte üç. Öğretmen "Mükemmel!" yazdı ve altını iki kez çizdi.'],
  ['Three out of three. You finished first and spent the rest of the lesson pretending to check your work.', 'Üçte üç. İlk sen bitirdin ve dersin geri kalanında kontrol ediyormuş gibi yaptın.'],
  ['Full marks in the quick quiz. The teacher read your name out and you went pink.', 'Hızlı sınavda tam puan. Öğretmen adını yüksek sesle okudu ve yanakların kızardı.'],
  ['Three right. Your desk mate copied your last answer and also got three. You let it go.', 'Üç doğru. Sıra arkadaşın son cevabını kopyaladı ve o da üç aldı. Üstelemedin.'],
  ['All three right, and you did the last one in your head. You walked home feeling very clever.', 'Üçü de doğru; sonuncusunu kafadan yaptın. Eve çok zeki hissederek yürüdün.'],
  ['A perfect quiz. The teacher gave you a sticker that you are far too old for. You kept it anyway.', 'Kusursuz bir sınav. Öğretmen sana artık çok büyük olduğun bir çıkartma verdi. Yine de sakladın.'],
];
const QUIZ_2: Pair[] = [
  ['Two out of three in the quick quiz. You knew the third one the moment you handed it in.', 'Hızlı sınavda üçte iki. Üçüncüsünü kâğıdı verdiğin an hatırladın.'],
  ['Two right. You rushed the last one and carried a one that was not there.', 'İki doğru. Sonuncusunda acele ettin ve olmayan bir eldeyi taşıdın.'],
  ['Two out of three. The teacher said "nearly" in the voice that means it.', 'Üçte iki. Öğretmen "az kaldı" dedi, gerçekten öyle olduğunu belli eden bir sesle.'],
  ['Two right and one rubbed out so many times there was a hole in the paper.', 'İki doğru, bir de kâğıtta delik açılana kadar silinmiş bir cevap.'],
  ['Two out of three, which is better than last time, which is what counts.', 'Üçte iki; geçen seferden iyi ve önemli olan da bu.'],
  ['Two right. You checked the wrong one twice and still did not see it.', 'İki doğru. Yanlış olanı iki kere kontrol ettin ve yine de göremedin.'],
];
const QUIZ_1: Pair[] = [
  ['One out of three in the quick quiz. Your brain arrived about a minute after the bell.', 'Hızlı sınavda üçte bir. Beynin zil çaldıktan bir dakika sonra geldi.'],
  ['One right. You were thinking about lunch for the other two.', 'Bir doğru. Diğer ikisinde öğle yemeğini düşünüyordun.'],
  ['One out of three. The teacher drew a small sad face and then, kindly, rubbed it out.', 'Üçte bir. Öğretmen küçük üzgün bir surat çizdi, sonra iyi niyetle sildi.'],
  ['One right, and that one was a guess. You decided not to mention it.', 'Bir doğru, o da tahmindi. Bunu söylememeye karar verdin.'],
  ['One out of three. You promised yourself to practise your times tables. You did, for a day.', 'Üçte bir. Kendine çarpım tablosunu çalışacağına söz verdin. Çalıştın da, bir gün boyunca.'],
  ['Just one right. The numbers swam around the page and would not sit still.', 'Yalnızca bir doğru. Rakamlar sayfada yüzüp durdu, bir türlü yerinde durmadı.'],
];
const QUIZ_0: Pair[] = [
  ['Nothing right in the quick quiz. You stared at the numbers and they stared back.', 'Hızlı sınavda hiç doğru yok. Rakamlara baktın, onlar da sana baktı.'],
  ['Zero out of three. You wrote very neatly, at least.', 'Üçte sıfır. En azından çok düzgün yazdın.'],
  ['None right. The teacher asked if you were feeling well. You said yes, which was the fourth wrong answer.', 'Hiç doğru yok. Öğretmen iyi olup olmadığını sordu. Evet dedin; bu da dördüncü yanlış cevaptı.'],
  ['A blank. Your mind went white the moment the paper landed on your desk.', 'Bomboş. Kâğıt sırana konduğu an zihnin bembeyaz oldu.'],
  ['Nothing right. On the bus home you worked out all three correctly, too late.', 'Hiç doğru yok. Eve giderken otobüste üçünü de doğru çözdün; çok geç.'],
  ['Zero. You had been sure of every one, which made it worse.', 'Sıfır. Hepsinden emindin; bu da işi daha kötü yaptı.'],
];
/** Result lines by number of right answers (index = score). */
export const QUIZ_LINES: readonly Pair[][] = [QUIZ_0, QUIZ_1, QUIZ_2, QUIZ_3];

function quizResult(c: Ctx, right: number): string {
  if (right === QUIZ_ROUNDS) {
    nudgeGrades(c, 4);
    c.h.stat('smarts', 2);
    c.h.stat('happiness', 3);
    return rotate(c, 'mg.quiz.3', QUIZ_3, c.s.year);
  }
  if (right === 2) {
    nudgeGrades(c, 2);
    c.h.stat('smarts', 1);
    return rotate(c, 'mg.quiz.2', QUIZ_2, c.s.year);
  }
  if (right === 1) return rotate(c, 'mg.quiz.1', QUIZ_1, c.s.year);
  nudgeGrades(c, -2);
  c.h.stat('happiness', -2);
  return rotate(c, 'mg.quiz.0', QUIZ_0, c.s.year);
}

// ------------------------------------------------------------------ haggle

const ITEMS: { name: Pair; usd: number; trAcc: string }[] = [
  { name: ['a hand-woven rug', 'el dokuması bir halı'], usd: 600, trAcc: 'el dokuması halıyı' },
  { name: ['an old brass lamp', 'eski bir pirinç lamba'], usd: 250, trAcc: 'eski pirinç lambayı' },
  { name: ['a valve radio that still works', 'hâlâ çalışan lambalı bir radyo'], usd: 300, trAcc: 'hâlâ çalışan lambalı radyoyu' },
  { name: ['a carved wooden chest', 'oymalı ahşap bir sandık'], usd: 450, trAcc: 'oymalı ahşap sandığı' },
  { name: ['a racing bicycle', 'bir yarış bisikleti'], usd: 500, trAcc: 'yarış bisikletini' },
  { name: ['a framed landscape painting', 'çerçeveli bir manzara tablosu'], usd: 350, trAcc: 'çerçeveli manzara tablosunu' },
];

/** The seller's reaction to an offer: far below, below, close, or a deal. */
const REACT: Pair[] = [
  ['She laughs out loud and starts wrapping it up for someone else.', 'Kahkahayı basıyor ve onu başkası için paketlemeye başlıyor.'],
  ['She sighs and looks at the sky, as if asking it for patience.', 'İç çekiyor ve sabır diler gibi gökyüzüne bakıyor.'],
  ['She hesitates, turns the price tag over, and bites her lip.', 'Duraksıyor, etiketi çeviriyor ve dudağını ısırıyor.'],
];
const OPENING: Pair = ['The seller names her price and waits.', 'Satıcı fiyatını söylüyor ve bekliyor.'];

const hs = (c: Ctx) => mini(c.p) as HaggleState | undefined;
/** The three offers on the table: from just above your last offer up to just under her price. */
function offers(m: HaggleState): number[] {
  const lo = Math.max(m.last, Math.round(m.ask * 0.45));
  const hi = Math.round(m.ask * 0.95);
  const span = Math.max(1, hi - lo);
  return [lo + span * 0.15, lo + span * 0.5, lo + span * 0.85].map((x) => Math.round(x));
}

function endHaggle(c: Ctx, m: HaggleState, price: number | undefined, how: Pair | undefined): string {
  setMini(c, undefined);
  const item = c.t(...ITEMS[m.item].name);
  // the object of "aldın" takes the accusative (playtest round 2, #24: "Eski bir pirinç lamba … aldın")
  const itemAcc = c.t(ITEMS[m.item].name[0], ITEMS[m.item].trAcc);
  if (price === undefined) {
    c.h.stat('happiness', -1);
    return `${how ? c.t(...how) + ' ' : ''}${c.t(`You went home without ${item}.`, `${cap(c, item)} olmadan eve döndün.`)}`;
  }
  c.h.money(-price);
  const pct = Math.round((price / m.ask) * 100);
  const good = price <= m.worth;
  c.h.stat('happiness', good ? 4 : 1);
  // playtest round 2 (#17): what you buy is yours now, with its real worth, in "Value and sell your things"
  // playtest round 3 (Y5): "you paid" is what you paid (its worth rides on mult), and with every shelf full the dealer
  // down the row takes it off your hands at its worth instead of the money silently vanishing
  const keep = (): string => {
    const list = assets(c.p);
    if (list.length >= MAX_ASSETS) {
      c.h.money(m.worth);
      return ' ' + c.t(`You already own ${MAX_ASSETS} things and have nowhere to put it, so a dealer down the row bought it from you for ${c.h.fmt(m.worth)}.`, `Zaten ${MAX_ASSETS} eşyan var ve koyacak yer yok; sıranın ilerisindeki bir antikacı onu senden ${c.h.fmt(m.worth)} karşılığında aldı.`);
    }
    c.p.ext ??= {};
    c.p.ext.assets = [...list, { kind: 'find', price, mult: m.worth / price, year: c.s.year, seed: m.item * 97 + m.floor, name: ITEMS[m.item].name, acc: ITEMS[m.item].trAcc } satisfies Asset];
    return '';
  };
  if (!good) {
    const extra = keep();
    return c.t(`You bought ${item} for ${c.h.fmt(price)}, ${pct}% of her first price. Later you saw one like it for less, and decided not to think about it.`, `${cap(c, itemAcc)} ${c.h.fmt(price)} karşılığında, ilk fiyatın %${pct} kadarına aldın. Sonra daha ucuzunu gördün ve düşünmemeye karar verdin.`) + extra;
  }
  if (price <= m.worth * 0.75) {
    // a real bargain: a dealer down the row offers you what it is worth
    c.h.money(m.worth);
    c.h.stat('happiness', 3);
    return c.t(`You got ${item} for ${c.h.fmt(price)}, ${pct}% of her first price. Ten stalls down, a dealer offered you ${c.h.fmt(m.worth)} for it on the spot. You took it, and walked home very slowly, grinning.`, `${cap(c, itemAcc)} ${c.h.fmt(price)} karşılığında, ilk fiyatın %${pct} kadarına aldın. On tezgâh ötede bir antikacı hemen ${c.h.fmt(m.worth)} teklif etti. Kabul ettin ve eve sırıtarak, ağır ağır yürüdün.`);
  }
  const extra = keep();
  return c.t(`You got ${item} for ${c.h.fmt(price)}, ${pct}% of her first price. She shook your hand like you had both won.`, `${cap(c, itemAcc)} ${c.h.fmt(price)} karşılığında, ilk fiyatın %${pct} kadarına aldın. Satıcı ikiniz de kazanmışsınız gibi elini sıktı.`) + extra;
}
const cap = (c: Ctx, s: string) => s.charAt(0).toLocaleUpperCase(c.lang === 'tr' ? 'tr' : 'en') + s.slice(1);

/** One offer: a deal at or above her floor; otherwise her price comes down, and her patience runs down. */
function offer(c: Ctx, k: number): string {
  const m = hs(c);
  if (!m) return '';
  const o = offers(m)[k];
  m.round++;
  if (o >= m.floor) return endHaggle(c, m, o, undefined);
  const gap = o / m.floor;
  m.mood = gap < 0.75 ? 0 : gap < 0.9 ? 1 : 2;
  m.patience -= gap < 0.75 ? 2 : 1;
  m.last = o;
  m.ask = Math.max(m.floor, Math.round(m.ask - (m.ask - m.floor) * 0.35));
  if (m.patience <= 0) return endHaggle(c, m, undefined, ['"No. Enough." She turns to the next customer.', '"Hayır. Yeter." Bir sonraki müşteriye dönüyor.']);
  setMini(c, m);
  return '';
}

const HAGGLE: EventDef = {
  id: 'base.mg_haggle',
  category: 'money',
  scheduled: true,
  noRewind: true,
  setup: (c) => {
    if (hs(c)) return;
    const item = c.rng.int(0, ITEMS.length - 1);
    const ask = wage(c, ITEMS[item].usd);
    const floor = Math.round(ask * (0.55 + c.rng.next() * 0.3));
    const worth = Math.round(ask * (0.6 + c.rng.next() * 0.7));
    const hint = Math.round(worth * (0.85 + c.rng.next() * 0.3));
    setMini(c, { kind: 'haggle', item, ask, floor, worth, patience: 4, round: 0, last: 0, mood: -1, hint });
  },
  title: (c) => {
    const m = hs(c);
    const item = m ? c.t(...ITEMS[m.item].name) : c.t('something', 'bir şey');
    return c.t(`Haggling for ${item}: she wants ${c.h.fmt(m?.ask ?? 0)}`, `${cap(c, item)} için pazarlık: ${c.h.fmt(m?.ask ?? 0)} istiyor`);
  },
  text: (c) => {
    const m = hs(c);
    if (!m) return '';
    const said = m.mood < 0 ? c.t(...OPENING) : c.t(...REACT[m.mood]);
    // the patience line follows her reaction: "sighs … She is relaxed" read as a contradiction (playtest round 2, #17)
    const i = m.round === 0 ? 0 : Math.min(3, Math.max(1, 4 - m.patience));
    const patience = c.t(['She is relaxed.', 'She is still willing to talk.', 'She is getting impatient.', 'She is about to send you away.'][i], ['Rahat görünüyor.', 'Hâlâ konuşmaya razı.', 'Sabırsızlanmaya başladı.', 'Seni göndermek üzere.'][i]);
    const hint = m.hint ? c.t(` A dealer at the next stall mutters that it is worth about ${c.h.fmt(m.hint)}.`, ` Yandaki tezgâhtaki antikacı, bunun aşağı yukarı ${c.h.fmt(m.hint)} ettiğini mırıldanıyor.`) : '';
    return `${said} ${patience}${hint}`;
  },
  choices: [
    ...[0, 1, 2].map(
      (k): ChoiceDef => ({
        id: `o${k}`,
        label: (c) => {
          const m = hs(c);
          return m ? c.t(`Offer ${c.h.fmt(offers(m)[k])}`, `${c.h.fmt(offers(m)[k])} teklif et`) : '-';
        },
        requires: (c) => {
          const m = hs(c);
          return !!m && c.p.money >= offers(m)[k];
        },
        requiresLabel: 'Not enough money',
        resolve: (c) => offer(c, k),
        next: (c) => (hs(c) ? 'base.mg_haggle' : undefined),
      }),
    ),
    {
      id: 'walk',
      label: (c) => c.t('Walk away', 'Arkanı dön, git'),
      resolve: (c) => {
        const m = hs(c);
        if (!m) return '';
        // a bluff: the closer her price is to her floor, the less likely she calls you back
        const room = (m.ask - m.floor) / m.ask;
        if (m.round > 0 && c.rng.chance(Math.min(0.7, 0.2 + room * 1.5)) && c.p.money >= m.floor) {
          const price = Math.round(m.floor * 1.03);
          return endHaggle(c, m, Math.min(price, c.p.money), ['Three steps away, she calls you back: "All right, all right. For you."', 'Üç adım uzaklaşmıştın ki arkandan seslendi: "Peki, peki. Sana olsun."']);
        }
        return endHaggle(c, m, undefined, m.round > 0 ? ['You walked away. She let you.', 'Arkanı dönüp gittin. Seni durdurmadı.'] : undefined);
      },
      next: (c) => (hs(c) ? 'base.mg_haggle' : undefined),
    },
  ],
};

// ------------------------------------------------------------------ activities

export const minigameActivities: ActivityDef[] = [
  {
    id: 'mg_quiz',
    label: (c) => c.t('Take a quick quiz', 'Hızlı sınava gir'),
    description: (c) => c.t('Three sums, no calculator', 'Üç işlem, hesap makinesi yok'),
    group: SCHOOL_GROUP,
    minAge: 7,
    maxAge: 17,
    jailOk: false,
    available: inSchool,
    hideWhenUnavailable: true,
    run: (c) => {
      setMini(c, undefined);
      return { event: 'base.mg_quiz' };
    },
  },
  {
    id: 'mg_haggle',
    label: (c) => c.t('Haggle at the flea market', 'Bit pazarında pazarlık yap'),
    description: (c) => c.t('Read the seller, name your price', 'Satıcıyı oku, fiyatını söyle'),
    group: 'Money',
    minAge: 16,
    jailOk: false,
    available: (c) => c.p.money >= wage(c, 150),
    run: (c) => {
      setMini(c, undefined);
      return { event: 'base.mg_haggle' };
    },
  },
];

export const minigameEvents: EventDef[] = [QUIZ, HAGGLE];
