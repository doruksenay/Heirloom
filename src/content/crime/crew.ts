import type { ActivityDef, ChoiceDef, Ctx, EventDef, PackPanel } from '../types';
import type { GameState, Player } from '../../engine/types';
import { sayWith, type Pair } from '../base/lines';
import { inMourning } from '../../engine/context';
import { wage } from '../base/util';
import { arrest, convictFor, crimeState, free, gotAway, heatOf, inCrew, leaveCrew, peekCrime, petty, type CrewBook } from './state';

// The crew as a membership (Doruk, 2026-12-30: "Üyelik görünür olsun ve düzenli işleri gelsin"). flags.gang says who
// belongs; p.ext.crime.crew keeps the book. The first job comes the year after joining, then one every CREW_GAP years,
// in turn from the quiet errand to the getaway car. The Life tile and the After dark card show it, and the way out is
// always there. Members only: nothing here runs or draws a number for anyone else.

/** Years between two jobs. */
export const CREW_GAP = 2;
/** The crew stops calling after this age. */
export const CREW_LAST_AGE = 70;
/** Said "not this time" this often in a row: the crew stops asking. */
export const CREW_SKIPS = 3;
/** US-baseline price of leaving without a beating. */
const EXIT_USD = 6000;

const sinceOf = (p: Player) => peekCrime(p)?.crew?.since ?? p.flags.gang;
const crewBook = (c: Ctx): CrewBook => (crimeState(c.p).crew ??= { since: c.p.flags.gang ?? c.s.year, turn: 0, done: 0, earned: 0, skips: 0 });

/** The year the next job may come. */
const nextJob = (p: Player): number => {
  const last = peekCrime(p)?.crew?.last;
  return last === undefined ? sinceOf(p) + 1 : last + CREW_GAP;
};
const onHold = (p: Player) => {
  const st = peekCrime(p);
  return p.jailYears > 0 || !!st?.charge || !!st?.fugitive;
};

/** What a job that went well pays, and what the police make of one that did not. */
interface CrewJob {
  id: string;
  usd: number;
  /** Chance it goes well at heat 0; every 3 points of heat take one off. */
  odds: number;
  title: Pair;
  text: Pair;
  go: Pair;
  ok: ((x: string) => Pair)[];
  win: (c: Ctx, take: number) => void;
  fail: (c: Ctx) => string;
}

const JOBS: CrewJob[] = [
  {
    id: 'crime.gang_front',
    usd: 3500,
    odds: 0.93,
    title: ['The boss needs someone behind the till.', 'Patrona kasada duracak biri lazım.'],
    text: ['It is a café with no menu and very loyal customers. You sit there, smile and ask nothing.', 'Menüsü olmayan ama müdavimi bol bir kafe. Oturacak, gülümseyecek, hiçbir şey sormayacaksın.'],
    go: ['Sit behind the till', 'Kasaya otur'],
    ok: [
      (x) => [`You sold two teas in a month and the till was always full. Your part was ${x}.`, `Bir ayda iki çay sattın ama kasa hep doluydu. Payına ${x} düştü.`],
      (x) => [`Nobody ordered anything and everybody paid. You took home ${x} and no questions.`, `Kimse bir şey ısmarlamadı, herkes hesap ödedi. Eve ${x} götürdün, soru götürmedin.`],
      (x) => [`You learned every regular's name and forgot it again on the way home. ${x} was in the envelope.`, `Bütün müdavimlerin adını öğrendin, eve dönerken hepsini unuttun. Zarfta ${x} vardı.`],
    ],
    win: (c) => petty(c, 4),
    fail: (c) => {
      petty(c, 20);
      c.h.stat('happiness', -4);
      return c.t('Two officers sat down and asked for the menu. You had no answer and no menu. They wrote down your name and the café closed that week. Nobody paid you.', 'İki polis oturup menüyü istedi. Ne cevabın vardı ne menün. Adını not ettiler, kafe o hafta kapandı. Paranı da veren olmadı.');
    },
  },
  {
    id: 'crime.gang_delivery',
    usd: 5000,
    odds: 0.85,
    title: ['The crew has a van that needs to be somewhere else.', 'Çetenin başka bir yerde olması gereken bir minibüsü var.'],
    text: ['Boxes of "designer" bags, one address, no receipt. Do not open the boxes, they say.', 'Kutu kutu "markalı" çanta, tek bir adres, fiş yok. Kutuları açma diyorlar.'],
    go: ['Deliver the boxes', 'Kutuları teslim et'],
    ok: [
      (x) => [`You drove under the limit the whole way and even let a pensioner cross. ${x} for one afternoon.`, `Yol boyunca hız sınırını hiç aşmadın, bir emekliye yol bile verdin. Bir öğleden sonraya ${x}.`],
      (x) => [`The man at the other end counted the boxes twice and you once. You got ${x}.`, `Öbür uçtaki adam kutuları iki kez, seni bir kez saydı. ${x} aldın.`],
      (x) => [`One box fell open. Forty identical handbags looked back at you. You closed it and collected ${x}.`, `Kutunun biri açıldı. Birbirinin aynı kırk çanta sana baktı. Kapağı kapatıp ${x} aldın.`],
    ],
    win: (c, take) => gotAway(c, 'counterfeit', take, 6),
    fail: (c) => c.t('A routine check, a broken tail light and a van full of boxes. ', 'Sıradan bir çevirme, yanmayan bir stop lambası ve kutu dolu bir minibüs. ') + arrest(c, 'counterfeit'),
  },
  {
    id: 'crime.gang_lookout',
    usd: 8000,
    odds: 0.78,
    title: ['The crew needs a pair of eyes outside a warehouse.', 'Çeteye bir deponun önünde göz kulak olacak biri lazım.'],
    text: ['You stand on the corner and whistle if anyone comes. You have been practising the whistle.', 'Köşede duracak, biri gelirse ıslık çalacaksın. Islığa evde çalıştın bile.'],
    go: ['Keep watch', 'Nöbet tut'],
    ok: [
      (x) => [`Nobody came but a cat. You whistled anyway and everyone lay flat for ten minutes. Your part was ${x}.`, `Bir kediden başka gelen olmadı. Sen yine de ıslık çaldın, herkes on dakika yere yattı. Payın ${x}.`],
      (x) => [`Three hours in the rain, one very cold sandwich and ${x} at the end of it.`, `Yağmurda üç saat, buz gibi bir sandviç ve sonunda ${x}.`],
      (x) => [`A night guard asked you for a light and walked on. You breathed again around dawn. ${x}.`, `Bir gece bekçisi senden ateş isteyip yoluna gitti. Ancak sabaha karşı nefes alabildin. ${x} kazandın.`],
    ],
    win: (c, take) => gotAway(c, 'burglary', take, 10),
    fail: (c) => c.t('You whistled. The police officer behind you whistled back. ', 'Islık çaldın. Arkandaki polis de ıslıkla karşılık verdi. ') + arrest(c, 'burglary'),
  },
  {
    id: 'crime.gang_job',
    usd: 12000,
    odds: 0.7,
    title: ['The crew needs a driver tonight.', 'Çetenin bu gece bir şoföre ihtiyacı var.'],
    text: ['No questions. The biggest cut, and the longest sentence if it goes wrong.', 'Soru sormak yok. En büyük pay bu işte, ters giderse en uzun ceza da.'],
    go: ['Drive', 'Direksiyona geç'],
    ok: [
      (x) => [`The job went smoothly. You counted ${x} with shaking hands.`, `İş tıkırında gitti. ${x} parayı titreyen ellerle saydın.`],
      (x) => [`Four doors slammed, you drove, nobody spoke until the bridge. Your cut was ${x}.`, `Dört kapı çarptı, sen sürdün, köprüye kadar kimse konuşmadı. Payın ${x}.`],
      (x) => [`You stalled the engine once and aged five years. You still left with ${x}.`, `Motoru bir kez stop ettirdin, beş yaş yaşlandın. Yine de ${x} ile ayrıldın.`],
    ],
    win: (c, take) => gotAway(c, 'robbery', take, 15),
    fail: (c) =>
      c.t('Two came out running, the third did not. You had the engine on and a police car across the bonnet. ', 'İki kişi koşarak çıktı, üçüncüsü çıkamadı. Motor çalışıyordu ama önünü bir polis arabası kesmişti. ') +
      convictFor(c, 'robbery', c.rng.int(3, 8)),
  },
];

const takeOf = (c: Ctx, j: CrewJob) => wage(c, j.usd);

const jobEvent = (j: CrewJob): EventDef => ({
  id: j.id,
  category: 'crime',
  minAge: 18,
  maxAge: CREW_LAST_AGE,
  scheduled: true, // crewSchedule
  when: (c) => free(c) && inCrew(c),
  title: (c) => c.t(...j.title),
  text: (c) => c.t(...j.text),
  choices: [
    {
      id: 'drive',
      label: (c) => `${c.t(...j.go)} (${c.h.fmt(takeOf(c, j))})`,
      badge: 'Risky',
      resolve: (c) => {
        const b = crewBook(c);
        b.turn++;
        b.last = c.s.year;
        b.skips = 0;
        if (!c.rng.chance(j.odds - heatOf(c) / 300)) return j.fail(c);
        const take = takeOf(c, j);
        b.done++;
        b.earned += take;
        c.h.money(take);
        j.win(c, take);
        return sayWith(c, j.id, j.ok, c.h.fmt(take));
      },
      tone: 'bad',
    },
    {
      id: 'skip',
      label: (c) => c.t('Not this time', 'Bu sefer ben yokum'),
      resolve: (c) => {
        const b = crewBook(c);
        b.turn++;
        b.last = c.s.year;
        b.skips++;
        if (b.skips >= CREW_SKIPS) {
          return c.t('You said no again. The boss sighed, crossed your name out and told you to forget the address.', 'Yine hayır dedin. Patron iç çekti, adının üstünü çizdi ve adresi unutmanı söyledi.') + leaveCrew(c);
        }
        c.h.stat('happiness', -1);
        return b.skips === CREW_SKIPS - 1
          ? c.t('You passed. "Twice now," said the boss, who can count. One more no and they will stop asking.', 'Bu işe girmedin. Patron, "Bu ikinci," dedi; saymayı bilir. Bir kez daha hayır dersen artık aramazlar.')
          : c.t('You passed. The boss said it was fine, in the voice people use when it is not.', 'Bu işe girmedin. Patron "Sorun değil," dedi, sorun olduğunda kullanılan ses tonuyla.');
      },
    },
    walkOut('out'),
  ],
});

/** Out the hard way: free, and it hurts. */
function walkOut(id: string): ChoiceDef {
  return {
    id,
    label: (c) => c.t('Walk out of the crew and take what comes', 'Çeteden ayrıl, başına geleceği göze al'),
    resolve: (c) => {
      c.h.stat('health', -10);
      return c.t('You told them you were out. They made sure you would remember the conversation.', 'Artık yokum dedin. O konuşmayı asla unutmayacağından emin oldular.') + leaveCrew(c);
    },
  };
}

const leaveEvent: EventDef = {
  id: 'crime.crew_leave',
  category: 'crime',
  scheduled: true,
  when: (c) => free(c) && inCrew(c),
  title: (c) => c.t('You want out of the crew.', 'Çeteden çıkmak istiyorsun.'),
  text: (c) => c.t('The boss listens, stirring a tea that went cold an hour ago. "People leave," the boss says. "It is only a question of how."', 'Patron bir saat önce soğumuş çayını karıştırarak seni dinliyor. "Çıkan çıkar," diyor. "Mesele nasıl çıktığı."'),
  choices: [
    {
      id: 'pay',
      label: (c) => c.t(`Pay your way out (${c.h.fmt(wage(c, EXIT_USD))})`, `Bedelini öde, öyle çık (${c.h.fmt(wage(c, EXIT_USD))})`),
      requires: (c) => c.p.money >= wage(c, EXIT_USD),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        const cost = wage(c, EXIT_USD);
        c.h.money(-cost);
        c.h.stat('happiness', 4);
        return c.t(`You put ${c.h.fmt(cost)} on the table. The boss counted it, nodded and wished you a boring life.`, `Masaya ${c.h.fmt(cost)} koydun. Patron saydı, başını salladı ve sana sıkıcı bir hayat diledi.`) + leaveCrew(c);
      },
      tone: 'good',
    },
    walkOut('walk'),
    {
      id: 'stay',
      label: (c) => c.t('Stay after all', 'Vazgeç, kal'),
      resolve: (c) => c.t('You said you had only come for the tea. Nobody believed it, but nobody said so.', 'Sadece çay içmeye geldiğini söyledin. Kimse inanmadı ama kimse de bir şey demedi.'),
    },
  ],
};

export const crewEvents: EventDef[] = [...JOBS.map(jobEvent), leaveEvent];

export const crewActivities: ActivityDef[] = [
  {
    id: 'crime_crew_leave',
    label: (c) => c.t('Leave the crew', 'Çeteden ayrıl'),
    description: (c) => c.t('With money or with a limp', 'Ya parayla ya topallayarak'),
    group: 'After dark',
    minAge: 18,
    available: (c) => free(c) && inCrew(c),
    hideWhenUnavailable: true,
    run: () => ({ event: 'crime.crew_leave' }),
  },
];

/** ContentPack.lateSchedule: this year's job, when nothing else took the slot. It waits out a trial and a fresh loss. */
export function crewSchedule(c: Ctx): string | null {
  if (!inCrew(c) || onHold(c.p) || c.age < 18 || c.age > CREW_LAST_AGE || inMourning(c.s) || c.s.year < nextJob(c.p)) return null;
  return JOBS[(peekCrime(c.p)?.crew?.turn ?? 0) % JOBS.length].id;
}

/** ContentPack.onYear: opens the book of a member, closes one left open by a card of an older version, and retires the old. */
export function crewYear(c: Ctx): void {
  if (!inCrew(c)) {
    const st = peekCrime(c.p);
    if (st?.crew) delete st.crew;
    return;
  }
  if (c.age > CREW_LAST_AGE) {
    leaveCrew(c);
    c.h.log(c.t('The crew has stopped calling. Someone younger drives now. The boss sent a cake with no name on it.', 'Çete artık aramıyor. Direksiyonda daha genç biri var. Patron, üstünde isim yazmayan bir pasta yolladı.'));
    return;
  }
  crewBook(c);
}

/** The Life tile: in the crew, and for how long. */
export function crewTile(s: GameState): { label: string; value: string } | null {
  if (!('gang' in s.player.flags)) return null;
  const tr = s.lang === 'tr';
  const y = Math.max(0, s.year - sinceOf(s.player));
  return { label: tr ? 'Çete' : 'Crew', value: y === 0 ? (tr ? 'Yeni üye' : 'New member') : tr ? `${y} yıllık üye` : `Member, ${y} year${y > 1 ? 's' : ''}` };
}

/** The After dark card: the membership in numbers and when the next job is due. */
export function crewPanel(s: GameState, fmt: (n: number) => string): PackPanel | null {
  const p = s.player;
  if (!('gang' in p.flags)) return null;
  const tr = s.lang === 'tr';
  const b = peekCrime(p)?.crew;
  const wait = nextJob(p) - s.year;
  const next = onHold(p) ? (tr ? 'Şimdilik beklemede' : 'On hold for now') : wait <= 1 ? (tr ? 'Çok yakında' : 'Any day now') : tr ? `${wait} yıl sonra` : `In ${wait} years`;
  return {
    group: 'After dark',
    title: tr ? 'Çete' : 'The crew',
    rows: [
      { label: tr ? 'Üyelik' : 'Member since', value: tr ? `${sinceOf(p)} yılından beri` : `${sinceOf(p)}` },
      { label: tr ? 'Tamamlanan iş' : 'Jobs done', value: `${b?.done ?? 0}` },
      { label: tr ? 'Bu işlerden kazanç' : 'Earned from them', value: fmt(b?.earned ?? 0) },
      { label: tr ? 'Sıradaki iş' : 'Next job', value: next },
    ],
    note: tr ? `${CREW_GAP} yılda bir iş gelir. Üst üste ${CREW_SKIPS} kez hayır dersen aramayı bırakırlar.` : `A job comes every ${CREW_GAP} years. Say no ${CREW_SKIPS} times in a row and they stop asking.`,
  };
}
