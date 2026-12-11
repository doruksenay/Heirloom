import type { ActivityDef, Ctx, EventDef, ChoiceDef } from '../types';
import type { Player, StatKey } from '../../engine/types';
import { inYears, wage, earnOrPay } from './util';
import { bookYearLine } from '../../engine/economy';
import { didBefore, markDone, pickFrom, rotate, say, type Pair } from './lines';
import { inTr } from './events-flavour';
import { LEMONADE_SUMMERS, hadLemonade, lemonadeSummers } from './lemonade';
import { lemonadeBeat } from './progress-beats';

// A small business of your own (content plan batch 8, free): a market stall, an online craft shop, tutoring, home
// baking, a repair bench or a plant nursery. One at a time, run beside a job or instead of one. It earns a profit
// every year from its size (level 0–3) and its name around town (reputation 0–100), with one roll for the year's
// luck; it can grow, have a good or a bad year, and be sold. The Boss pack is the full company (staff, investors,
// an IPO); this stays small on purpose. A child can run a lemonade stand. State: p.ext.side.

export type SideKind = 'stall' | 'crafts' | 'tutor' | 'bakery' | 'repair' | 'plants';

interface SideExt {
  kind: SideKind;
  since: number;
  level: number;
  rep: number;
  /** Last year's profit (local money), for the lines and the sale price. */
  last: number;
  /** Extra hours put in this year (one activity a year). */
  pushed?: number;
}

interface KindDef {
  en: string;
  tr: string;
  /** Start-up cost and yearly profit at level 0 with an average name, in US dollars. */
  start: number;
  profit: number;
  /** Names of the four sizes. */
  levels: Pair[];
}

export const SIDE: Record<SideKind, KindDef> = {
  stall: { en: 'a market stall', tr: 'bir pazar tezgâhı', start: 600, profit: 3500, levels: [['a market stall', 'pazar tezgâhı'], ['two stalls', 'iki tezgâh'], ['a little shop', 'küçük bir dükkân'], ['a shop with a name', 'adı bilinen bir dükkân']] },
  crafts: { en: 'an online craft shop', tr: 'internette bir el işi dükkânı', start: 400, profit: 2800, levels: [['an online craft shop', 'internetteki el işi dükkânı'], ['a busy craft shop', 'yoğun bir el işi dükkânı'], ['a craft brand', 'bir el işi markası'], ['a craft brand with a studio', 'atölyesi olan bir el işi markası']] },
  tutor: { en: 'private tutoring', tr: 'özel ders', start: 300, profit: 3300, levels: [['private lessons', 'özel dersler'], ['a full timetable', 'dolu bir ders programı'], ['a small study centre', 'küçük bir etüt merkezi'], ['a study centre with a waiting list', 'bekleme listesi olan bir etüt merkezi']] },
  bakery: { en: 'baking from home', tr: 'evden ev yapımı yiyecek satışı', start: 500, profit: 3200, levels: [['home baking', 'ev pastacılığı'], ['a catering sideline', 'küçük bir catering işi'], ['a tiny bakery', 'minicik bir fırın'], ['the bakery everyone queues for', 'önünde kuyruk olan fırın']] },
  repair: { en: 'a repair bench', tr: 'bir tamir tezgâhı', start: 700, profit: 3800, levels: [['a repair bench in the garage', 'garajda bir tamir tezgâhı'], ['a repair corner', 'bir tamir köşesi'], ['a repair shop', 'bir tamirhane'], ['the repair shop the whole town uses', 'bütün şehrin gittiği tamirhane']] },
  plants: { en: 'a plant nursery', tr: 'bir fide ve çiçek bahçesi', start: 800, profit: 3000, levels: [['a few rows of seedlings', 'birkaç sıra fide'], ['a plant stall', 'bir çiçek tezgâhı'], ['a small nursery', 'küçük bir fidanlık'], ['a garden centre', 'bir bahçe merkezi']] },
};
export const SIDE_KINDS = Object.keys(SIDE) as SideKind[];

const peek = (p: Player) => p.ext?.side as SideExt | undefined;
export const sideBiz = peek;
const hasBiz = (c: Ctx) => !!peek(c.p);
const out = (c: Ctx) => c.p.jailYears === 0;
const bizName = (c: Ctx) => {
  const b = peek(c.p);
  if (!b) return c.t('your business', 'işin');
  const [en, tr] = SIDE[b.kind].levels[Math.min(3, b.level)];
  return c.t(en, tr);
};
const clampRep = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
// playtest round 2: growing private lessons cost a third of a shop's, which made tutoring the one right answer
const growCost = (c: Ctx, b: SideExt) => wage(c, Math.max(600, SIDE[b.kind].start) * 3 * (b.level + 1));
/** Years before a buyer pays the full multiple of a year's profit for the name and the customers. */
export const SALE_FULL_YEARS = 8;
/** After a sale, years before you can start another business (the buyer's contract says so). */
export const RESTART_YEARS = 3;
/**
 * What a buyer pays (playtest round 2, P1: "start, wait a year, sell for 2.5x, repeat" printed money; a $150 tutoring
 * business sold for $11,280 a year later). Now:
 * - the goodwill part is a steady year's profit (luck and extra hours left out, a lucky last year is not paid for)
 *   times a multiple that grows with the years the business has run: 0.3x after one year, 2.5x from SALE_FULL_YEARS;
 * - plus the kit at half its cost (start-up and growth);
 * - and selling bars a new start for RESTART_YEARS.
 * So a business you build and keep is worth a lot, and one flipped after a year is worth about its kit.
 */
export function saleValue(c: Ctx, b: SideExt): number {
  const years = Math.max(0, c.s.year - b.since);
  const steady = Math.max(0, Math.min(b.last, yearProfit(c, { ...b, pushed: undefined }, 1)));
  const multiple = years < 1 ? 0 : Math.min(2.5, 0.3 + (2.2 * (years - 1)) / (SALE_FULL_YEARS - 1));
  let kit = SIDE[b.kind].start;
  for (let l = 0; l < b.level; l++) kit += Math.max(600, SIDE[b.kind].start) * 3 * (l + 1);
  return Math.round(steady * multiple) + wage(c, kit * 0.5);
}
/** Marks a sale: no new business for RESTART_YEARS. */
const markSold = (c: Ctx) => {
  (c.p.ext ??= {}).sideSold = c.s.year;
};
export const canRestart = (c: Ctx) => {
  const sold = c.p.ext?.sideSold as number | undefined;
  return sold === undefined || c.s.year - sold >= RESTART_YEARS;
};

/** This year's profit: size, name and one roll of luck. Exported for tests. */
export function yearProfit(c: Ctx, b: SideExt, luck: number): number {
  // playtest round 2: a level-3 business with a full name earned more than most careers (a jobless $401K life); a
  // level now adds 70% of the base, not 90%
  const base = SIDE[b.kind].profit * (1 + b.level * 0.7) * (0.5 + b.rep / 100) * luck;
  // a business beside a full-time job gets the evenings only
  const time = c.p.jobId && !c.p.retired ? 0.7 : 1;
  return wage(c, base * time * (1 + (b.pushed === c.s.year ? 0.25 : 0)));
}

const LINE_GOOD: Pair[] = [
  ['A good year for {x}: {m} in profit, and regulars who know your name.', '{x} için iyi bir yıl: {m} kâr ve adını bilen müdavimler.'],
  ['{x} made {m} this year. You framed the first banknote of the year by the till.', '{x} bu yıl {m} kazandırdı. Yılın ilk banknotunu çerçeveletip kasanın yanına astın.'],
];
const LINE_BAD: Pair[] = [
  ['A slow year for {x}: {m}. You told yourself next year, and you mostly believed it.', '{x} için durgun bir yıl: {m}. Kendine "seneye" dedin ve çoğunlukla inandın.'],
  ['{x} barely covered its costs this year ({m}). The accounts looked at you sadly.', '{x} bu yıl masraflarını zar zor çıkardı ({m}). Hesap defteri sana üzgün üzgün baktı.'],
];

/** Yearly: the profit, a drift of the name, and a line when the year was notably good or bad. One rng draw. */
export function sideOnYear(c: Ctx): void {
  const b = peek(c.p);
  if (!b) return;
  if (c.p.jailYears > 0) {
    b.rep = clampRep(b.rep - 10);
    b.last = 0;
    return;
  }
  const luck = 0.7 + c.rng.next() * 0.6;
  const profit = yearProfit(c, b, luck);
  b.last = profit;
  c.h.money(profit);
  bookYearLine(c.p, c.s.year, 'side', profit);
  b.rep = clampRep(b.rep + (luck > 1.1 ? 3 : luck < 0.8 ? -3 : 0) - 1);
  if (luck > 1.2 || luck < 0.78) {
    const lines = luck > 1.2 ? LINE_GOOD : LINE_BAD;
    const [en, tr] = lines[(c.s.year + b.since) % lines.length];
    const x = bizName(c);
    const m = c.h.fmt(profit);
    const cap = (s: string) => s.charAt(0).toLocaleUpperCase(c.lang === 'tr' ? 'tr' : 'en') + s.slice(1);
    c.h.log(c.t(en, tr).replace(/^\{x\}/, cap(x)).replace('{x}', x).replace('{m}', m), luck > 1.2 ? 'good' : undefined);
  }
}

// ------------------------------------------------------------------ events

interface Opt {
  id: string;
  label: Pair;
  stats?: Partial<Record<StatKey, number>>;
  usd?: number;
  rep?: number;
  /** Change to the business size. */
  level?: number;
  close?: boolean;
  roll?: { p: number | ((c: Ctx) => number); win: Omit<Opt, 'id' | 'label' | 'roll'> & { result: Pair }; lose: Omit<Opt, 'id' | 'label' | 'roll'> & { result: Pair } };
  result?: Pair;
}

function act(c: Ctx, o: Omit<Opt, 'id' | 'label' | 'roll'>): void {
  for (const [k, d] of Object.entries(o.stats ?? {}) as [StatKey, number][]) c.h.stat(k, d);
  if (o.usd) c.h.money(earnOrPay(c, o.usd));
  const b = peek(c.p);
  if (b && o.rep) b.rep = clampRep(b.rep + o.rep);
  if (b && o.level) b.level = Math.max(0, Math.min(3, b.level + o.level));
  if (o.close && c.p.ext) delete c.p.ext.side;
}
const txt = (c: Ctx, [en, tr]: Pair) => {
  const x = bizName(c);
  return c.t(en, tr).replace(/\{x\}/g, x);
};

function bizEvent(e: { id: string; ages?: [number, number]; once?: boolean; cooldown?: number; kinds?: SideKind[]; when?: (c: Ctx) => boolean; title: Pair; text: Pair; options: Opt[] }): EventDef {
  return {
    id: `base.sb_${e.id}`,
    category: 'business',
    minAge: e.ages?.[0] ?? 16,
    maxAge: e.ages?.[1],
    once: e.once,
    cooldown: e.cooldown ?? 6,
    weight: (c) => {
      const b = peek(c.p);
      return b && out(c) && (!e.kinds || e.kinds.includes(b.kind)) && (!e.when || e.when(c)) ? 30 : 0;
    },
    title: (c) => txt(c, e.title),
    text: (c) => txt(c, e.text),
    choices: e.options.map((o): ChoiceDef => {
      const cost = (o.usd ?? 0) < 0;
      return {
        id: o.id,
        label: (c) => txt(c, o.label),
        requires: cost ? (c) => c.p.money >= wage(c, -(o.usd ?? 0)) : undefined,
        requiresLabel: cost ? 'Not enough money' : undefined,
        resolve: (c) => {
          act(c, o);
          if (o.roll) {
            const p = typeof o.roll.p === 'function' ? o.roll.p(c) : o.roll.p;
            const r = c.rng.chance(p) ? o.roll.win : o.roll.lose;
            act(c, r);
            return txt(c, r.result);
          }
          return txt(c, o.result ?? ['', '']);
        },
      };
    }),
  };
}

const smartOdds = (base: number) => (c: Ctx) => Math.min(0.85, base + c.p.stats.smarts / 300);

const EVENTS: EventDef[] = [
  bizEvent({
    id: 'rush_order',
    title: ['A huge order, due in a week.', 'Koca bir sipariş, bir haftaya teslim.'],
    text: ['A company wants ten times what {x} usually makes in a month. The money is wonderful. The week is not.', 'Bir şirket, {x} için normalde bir ayda yapılanın on katını istiyor. Para harika. Hafta değil.'],
    options: [
      { id: 'yes', label: ['Take it and work nights', 'Kabul et, geceleri çalış'], stats: { health: -3 }, roll: { p: 0.7, win: { usd: 1500, rep: 6, stats: { happiness: 4 }, result: ['Delivered on time, barely. The company has already asked about next year.', 'Kıl payı da olsa zamanında teslim edildi. Şirket şimdiden seneyi soruyor.'] }, lose: { usd: 400, rep: -6, stats: { happiness: -3 }, result: ['Two days late and a little rough. They paid, but less, and you will not hear from them again.', 'İki gün gecikmeli ve biraz özensiz. Ödediler ama daha az; bir daha da aramayacaklar.'] } } },
      { id: 'no', label: ['Turn it down', 'Geri çevir'], result: ['You said no and slept eight hours. Somewhere, a competitor did not.', 'Hayır dedin ve sekiz saat uyudun. Bir yerlerde bir rakip uyumadı.'] },
    ],
  }),
  bizEvent({
    id: 'bad_review',
    title: ['A one-star review, and it is mean.', 'Bir yıldızlı bir yorum ve epey acımasız.'],
    text: ['Three paragraphs about {x}, mostly unfair, one sentence painfully true.', '{x} hakkında üç paragraf; çoğu haksız, bir cümlesi acı verecek kadar doğru.'],
    options: [
      { id: 'reply', label: ['Reply kindly and fix the true part', 'Nazikçe cevap ver ve doğru kısmı düzelt'], rep: 4, stats: { happiness: 1 }, result: ['Your calm reply got more likes than the review. The reviewer changed it to three stars.', 'Sakin cevabın yorumdan çok beğeni aldı. Yorumu yazan kişi puanı üç yıldıza çıkardı.'] },
      { id: 'fight', label: ['Reply with the full truth', 'Bütün gerçeği yaz'], roll: { p: 0.3, win: { rep: 3, result: ['Somehow it worked: your regulars rallied, and the review sank under twenty five-star ones.', 'Nasılsa işe yaradı: müdavimlerin seferber oldu ve yorum yirmi tane beş yıldızın altında kayboldu.'] }, lose: { rep: -8, stats: { happiness: -3 }, result: ['The argument went round the neighbourhood group. People who had never visited now had opinions.', 'Tartışma mahalle grubunda dolaştı. Hiç uğramamış insanların bile artık bir fikri vardı.'] } } },
      { id: 'ignore', label: ['Ignore it', 'Görmezden gel'], rep: -2, result: ['You ignored it. It is still the first thing people see.', 'Görmezden geldin. Hâlâ insanların ilk gördüğü şey o.'] },
    ],
  }),
  bizEvent({
    id: 'competitor',
    title: ['A competitor opened right next door.', 'Hemen yan tarafa bir rakip açıldı.'],
    text: ['Shinier, cheaper, and with a sign that is frankly too big.', 'Daha parlak, daha ucuz ve açık konuşmak gerekirse fazla büyük bir tabelası var.'],
    options: [
      { id: 'quality', label: ['Compete on quality', 'Kaliteyle rekabet et'], usd: -300, roll: { p: smartOdds(0.4), win: { rep: 8, result: ['People tried the shiny place once and came back. The big sign is now a "For rent" sign.', 'İnsanlar parlak yeri bir kere denedi ve geri döndü. O büyük tabelanın yerinde artık "Kiralık" yazıyor.'] }, lose: { rep: -5, result: ['You held on, but they took a slice of your customers. It is a smaller {x} now.', 'Dayandın ama müşterilerinin bir kısmını aldılar. Artık biraz daha küçük bir {x}.'] } } },
      { id: 'prices', label: ['Cut your prices', 'Fiyatları düşür'], rep: 2, usd: -500, result: ['A price war. You both lost money for a year, then they gave up first.', 'Bir fiyat savaşı. Bir yıl ikiniz de para kaybettiniz, sonra ilk onlar pes etti.'] },
      { id: 'friends', label: ['Go over and introduce yourself', 'Gidip kendini tanıt'], stats: { happiness: 2 }, rep: 1, result: ['They turned out to be lovely and terrified. You now send each other customers.', 'Meğer çok tatlı ve çok tedirgin insanlarmış. Artık birbirinize müşteri gönderiyorsunuz.'] },
    ],
  }),
  bizEvent({
    id: 'newspaper',
    once: true,
    title: ['The local paper wants to write about {x}.', 'Yerel gazete {x} hakkında yazmak istiyor.'],
    text: ['A photographer, a few questions, half a page on Saturday.', 'Bir fotoğrafçı, birkaç soru ve cumartesi günü yarım sayfa.'],
    options: [
      { id: 'yes', label: ['Do the interview', 'Röportajı ver'], rep: 10, stats: { happiness: 4 }, result: ['Half a page and a photo where you look surprisingly competent. Customers came in holding the article.', 'Yarım sayfa ve şaşırtıcı derecede işini bilir göründüğün bir fotoğraf. Müşteriler elinde gazeteyle geldi.'] },
      { id: 'no', label: ['Stay out of the paper', 'Gazeteye çıkma'], result: ['You said no. Word of mouth was good enough for your grandmother.', 'Hayır dedin. Kulaktan kulağa reklam büyükannene yetiyordu, sana da yeter.'] },
    ],
  }),
  bizEvent({
    id: 'big_client',
    when: (c) => (peek(c.p)?.rep ?? 0) >= 50,
    title: ['A big client wants a regular deal.', 'Büyük bir müşteri düzenli bir anlaşma istiyor.'],
    text: ['Steady money every month for {x}, if you can promise the volume.', 'Hacmi garanti edebilirsen {x} için her ay düzenli para.'],
    options: [
      { id: 'sign', label: ['Sign it', 'İmzala'], roll: { p: 0.65, win: { usd: 2500, level: 1, stats: { happiness: 4 }, result: ['The deal held, and {x} grew around it. You hired help for the first time.', 'Anlaşma tuttu ve {x} onun etrafında büyüdü. İlk kez yardımcı tuttun.'] }, lose: { rep: -6, stats: { happiness: -3 }, result: ['They cancelled after three months, and you had already bought the supplies.', 'Üç ay sonra iptal ettiler; sen malzemeleri çoktan almıştın.'] } } },
      { id: 'no', label: ['Stay small and free', 'Küçük ve özgür kal'], stats: { happiness: 2 }, result: ['You stayed small. Nobody tells you when to open, and you like that more than the money.', 'Küçük kaldın. Kimse sana ne zaman açacağını söylemiyor ve bunu paradan çok seviyorsun.'] },
    ],
  }),
  bizEvent({
    id: 'supplier',
    title: ['Your supplier doubled their prices.', 'Tedarikçin fiyatları ikiye katladı.'],
    text: ['Overnight, with a letter that says "market conditions".', 'Bir gecede, "piyasa koşulları" diyen bir mektupla.'],
    options: [
      { id: 'new', label: ['Hunt for a new supplier', 'Yeni bir tedarikçi ara'], stats: { smarts: 1 }, roll: { p: 0.6, win: { rep: 2, result: ['Three weeks of calls, and you found someone better and cheaper. Market conditions, indeed.', 'Üç hafta telefon trafiği ve daha iyi, daha ucuz birini buldun. Piyasa koşulları, değil mi?'] }, lose: { usd: -400, result: ['Nobody cheaper. You paid the new prices and raised yours a little.', 'Daha ucuzu yok. Yeni fiyatları ödedin, kendi fiyatlarını da biraz artırdın.'] } } },
      { id: 'pay', label: ['Pay it and raise your prices', 'Öde ve sen de fiyat artır'], rep: -3, result: ['You raised prices. A few regulars grumbled and stayed. One left with a speech.', 'Fiyatları artırdın. Birkaç müdavim söylendi ama kaldı. Biri nutuk atarak gitti.'] },
    ],
  }),
  bizEvent({
    id: 'viral',
    once: true,
    kinds: ['crafts', 'bakery', 'plants'],
    title: ['A video of your work went viral.', 'İşinin bir videosu viral oldu.'],
    text: ['Two million views overnight. Your inbox has four hundred orders and one marriage proposal.', 'Bir gecede iki milyon izlenme. Gelen kutunda dört yüz sipariş ve bir evlilik teklifi var.'],
    options: [
      { id: 'all', label: ['Take every order', 'Bütün siparişleri al'], stats: { health: -4 }, roll: { p: 0.55, win: { usd: 3000, rep: 10, level: 1, result: ['Three months of chaos, a friend roped in to help, every order shipped. {x} is a real business now.', 'Üç ay kaos, yardıma çağrılan bir arkadaş ve gönderilen her sipariş. {x} artık gerçek bir iş.'] }, lose: { usd: 800, rep: -10, result: ['Half the orders went out late. The comments turned. You learned what "too much, too fast" means.', 'Siparişlerin yarısı geç gitti. Yorumlar tersine döndü. "Çok fazla, çok hızlı" ne demek öğrendin.'] } } },
      { id: 'list', label: ['Open a waiting list', 'Bir bekleme listesi aç'], usd: 1200, rep: 6, stats: { happiness: 3 }, result: ['A waiting list made everyone want it more. You shipped slowly and well.', 'Bekleme listesi herkesin daha çok istemesine yol açtı. Yavaş ama özenle gönderdin.'] },
    ],
  }),
  bizEvent({
    id: 'inspector',
    kinds: ['bakery'],
    title: ['A food inspector is at the door.', 'Kapıda bir gıda denetçisi var.'],
    text: ['Clipboard, gloves and a face that has seen things.', 'Elinde not panosu, ellerinde eldiven ve çok şey görmüş bir yüz.'],
    options: [
      { id: 'show', label: ['Show everything, proudly', 'Her şeyi gururla göster'], roll: { p: smartOdds(0.5), win: { rep: 5, result: ['Top marks. The certificate is now taped to the window, slightly crooked, on purpose.', 'Tam not. Belge artık camda, biraz yamuk ve bilerek yamuk.'] }, lose: { usd: -300, rep: -4, result: ['A fridge two degrees too warm and a fine. You bought a thermometer and a better fridge.', 'İki derece fazla ılık bir buzdolabı ve bir ceza. Bir termometre ve daha iyi bir buzdolabı aldın.'] } } },
    ],
  }),
  bizEvent({
    id: 'family_job',
    when: (c) => c.h.relatives(['child', 'sibling']).some((r) => c.h.ageOf(r.person) >= 16 && c.h.ageOf(r.person) <= 30),
    title: ['Someone in the family wants a job at {x}.', 'Aileden biri {x} işinde çalışmak istiyor.'],
    text: ['They are keen, a bit young, and they will not be easy to fire.', 'Hevesli, biraz genç ve kovması hiç kolay olmayacak.'],
    options: [
      { id: 'hire', label: ['Hire them', 'İşe al'], roll: { p: 0.6, win: { rep: 4, stats: { happiness: 4 }, result: ['They turned out to be good, maybe better than you at the customers. Family business, after all.', 'Meğer iyiymiş; müşterilerle belki senden de iyi. Aile işi ne de olsa.'] }, lose: { rep: -3, stats: { happiness: -3 }, result: ['Late every day, sorry every day. Christmas dinner was tense.', 'Her gün geç, her gün özür. Bayram yemeği gergin geçti.'] } } },
      { id: 'no', label: ['Say no, kindly', 'Nazikçe hayır de'], result: ['You said no and helped them find something else. It was the right call, and it still stung.', 'Hayır dedin ve başka bir iş bulmalarına yardım ettin. Doğru karardı ama yine de acıttı.'] },
    ],
  }),
  bizEvent({
    id: 'buyout',
    when: (c) => (peek(c.p)?.level ?? 0) >= 1,
    title: ['Someone wants to buy {x}.', 'Biri {x} işini satın almak istiyor.'],
    text: ['A real offer, in writing, from someone who has clearly done the sums.', 'Hesabını belli ki yapmış birinden, yazılı ve ciddi bir teklif.'],
    options: [
      {
        id: 'sell',
        label: ['Sell', 'Sat'],
        result: ['You signed. Strange, light and a little sad. The new owner kept the sign.', 'İmzaladın. Tuhaf, hafif ve biraz hüzünlü. Yeni sahibi tabelayı değiştirmedi.'],
      },
      { id: 'keep', label: ['Keep it', 'Sende kalsın'], stats: { happiness: 2 }, result: ['You said no. It is yours, and that is worth more than the number on the paper.', 'Hayır dedin. O senin ve bu, kâğıttaki rakamdan daha değerli.'] },
    ],
  }),
  bizEvent({
    id: 'theft',
    kinds: ['stall', 'repair', 'plants'],
    title: ['Someone broke into {x} overnight.', 'Gece {x} işine hırsız girmiş.'],
    text: ['The cash box is gone, and so is a lot of stock.', 'Para kutusu yok, malların da çoğu.'],
    options: [
      { id: 'restock', label: ['Restock and add a lock', 'Malı yenile ve kilit tak'], usd: -600, rep: 2, result: ['Open again by Monday with a new lock and a hand-written sign: "Still here."', 'Pazartesiye yeni bir kilit ve el yazısıyla bir tabelayla yeniden açıktın: "Hâlâ buradayız."'] },
      { id: 'slow', label: ['Rebuild slowly', 'Yavaş yavaş toparla'], rep: -4, stats: { happiness: -2 }, result: ['Half-empty shelves for a season. The regulars brought tea and sympathy.', 'Bir sezon boyunca yarı boş raflar. Müdavimler teselli etmeye geldi.'] },
    ],
  }),
  bizEvent({
    id: 'burnout',
    when: (c) => !!c.p.jobId && !c.p.retired,
    title: ['A job and {x}: you are running on empty.', 'Hem iş hem {x}: tükenmek üzeresin.'],
    text: ['Evenings, weekends, every holiday. Your body has started sending letters.', 'Akşamlar, hafta sonları, her tatil. Vücudun mektup göndermeye başladı.'],
    options: [
      { id: 'rest', label: ['Close for a month and rest', 'Bir ay kapat ve dinlen'], usd: -300, rep: -3, stats: { health: 4, happiness: 4 }, result: ['A month off. You came back slower and happier, and so, somehow, did the business.', 'Bir ay izin. Daha yavaş ve daha mutlu döndün; iş de nasılsa öyle.'] },
      { id: 'push', label: ['Push through', 'Dişini sık'], stats: { health: -5, happiness: -3 }, result: ['You pushed through. The year ended. You do not remember much of it.', 'Dişini sıktın. Yıl bitti. Pek bir şey hatırlamıyorsun.'] },
    ],
  }),
  bizEvent({
    id: 'apprentice',
    once: true,
    ages: [35, 90],
    title: ['A teenager asks to learn the trade from you.', 'Bir genç, işi senden öğrenmek istiyor.'],
    text: ['They have been watching {x} for months from across the street.', 'Aylardır karşı kaldırımdan {x} işini izliyormuş.'],
    options: [
      { id: 'teach', label: ['Take them on', 'Yanına al'], rep: 4, stats: { happiness: 5 }, result: ['They learned fast and asked good questions. One day they will run their own, and they will say your name when they do.', 'Hızlı öğrendi, iyi sorular sordu. Bir gün kendi işini açacak ve açarken senin adını anacak.'] },
      { id: 'no', label: ['You have no time', 'Vaktin yok'], result: ['You said no. They nodded and kept watching from across the street.', 'Hayır dedin. Başını salladı ve karşı kaldırımdan izlemeye devam etti.'] },
    ],
  }),
];

// the buyout's "sell" needs the sale price and closing the business: written out
const BUY = EVENTS.find((e) => e.id === 'base.sb_buyout')!;
BUY.setup = (c) => {
  const b = peek(c.p);
  c.vars.price = b ? Math.round(saleValue(c, b) * 1.2) : 0;
};
BUY.text = (c) => {
  const x = bizName(c);
  return c.t(`A real offer for ${x}, in writing: ${c.h.fmt(Number(c.vars.price))}.`, `${x} için yazılı ve ciddi bir teklif: ${c.h.fmt(Number(c.vars.price))}.`);
};
BUY.choices![0] = {
  ...BUY.choices![0],
  label: (c) => c.t(`Sell for ${c.h.fmt(Number(c.vars.price))}`, `${c.h.fmt(Number(c.vars.price))} karşılığında sat`),
  resolve: (c) => {
    c.h.money(Number(c.vars.price));
    if (c.p.ext) delete c.p.ext.side;
    markSold(c);
    c.h.stat('happiness', 3);
    return c.t('You signed. Strange, light and a little sad. The new owner kept the sign.', 'İmzaladın. Tuhaf, hafif ve biraz hüzünlü. Yeni sahibi tabelayı değiştirmedi.');
  },
};

// ------------------------------------------------------------------ starting, growing, selling

const START: EventDef = {
  id: 'base.sb_start',
  category: 'business',
  scheduled: true,
  title: (c) => c.t('Start a small business', 'Küçük bir iş kur'),
  text: (c) => c.t('Something of your own, on the side. What will it be?', 'Kendine ait, yan bir iş. Ne olsun?'),
  choices: [
    ...SIDE_KINDS.map(
      (k): ChoiceDef => ({
        id: k,
        label: (c) => {
          const d = SIDE[k];
          const name = k === 'stall' && inTr(c) ? 'Pazarda bir tezgâh' : d.tr.charAt(0).toLocaleUpperCase('tr') + d.tr.slice(1);
          return c.t(`${d.en.charAt(0).toUpperCase()}${d.en.slice(1)} (${c.h.fmt(wage(c, d.start))})`, `${name} (${c.h.fmt(wage(c, d.start))})`);
        },
        hidden: k === 'tutor' ? (c) => c.p.stats.smarts < 50 : undefined,
        requires: (c) => c.p.money >= wage(c, SIDE[k].start),
        requiresLabel: 'Not enough money',
        resolve: (c) => {
          c.h.money(-wage(c, SIDE[k].start));
          (c.p.ext ??= {}).side = { kind: k, since: c.s.year, level: 0, rep: 40, last: 0 } satisfies SideExt;
          c.h.stat('happiness', 5);
          // a second business of the same kind in one life is not "your first order" again (Doruk, 2026-12-10)
          // one rng call either way, as before
          const again = didBefore(c, `sb.start.${k}`);
          markDone(c, `sb.start.${k}`);
          return again ? say(c, `sb.restart.${k}`, [RESTART_LINES[k]]) : say(c, `sb.start.${k}`, START_LINES[k]);
        },
      }),
    ),
    { id: 'no', label: (c) => c.t('Not yet', 'Şimdilik değil'), resolve: (c) => c.t('Not yet. You wrote the idea down and kept it in your wallet.', 'Şimdilik değil. Fikri bir kâğıda yazıp cüzdanına koydun.') },
  ],
};

const START_LINES: Record<SideKind, Pair[]> = {
  stall: [['A folding table, a striped awning and a cash box. You sold four things on the first morning and felt like a tycoon.', 'Katlanır bir masa, çizgili bir tente ve bir para kutusu. İlk sabah dört şey sattın ve kendini iş insanı gibi hissettin.']],
  crafts: [['You photographed your first ten pieces on the kitchen table. Two sold before dinner.', 'İlk on parçanı mutfak masasında fotoğrafladın. İkisi akşam yemeğinden önce satıldı.']],
  tutor: [['A notice in the corner shop window, and the next day your first student and their very hopeful parent.', 'Bakkalın camına bir ilan; ertesi gün de ilk öğrencin ve çok umutlu velisi.']],
  bakery: [['The first order was for a birthday. You stayed up till two decorating it. They cried when they saw it.', 'İlk sipariş bir doğum günü içindi. Süslemek için gece ikiye kadar uyumadın. Görünce ağladılar.']],
  repair: [['A workbench in the garage, a box of tools and a sign: "If it is broken, bring it." They brought everything.', 'Garajda bir tezgâh, bir kutu alet ve bir tabela: "Bozuksa getir." Her şeyi getirdiler.']],
  plants: [['A hundred seedlings in yoghurt pots along every windowsill. Your home is a jungle, and it is open for business.', 'Bütün pencere önlerinde yoğurt kaplarında yüz fide. Evin bir orman ve artık müşteri kabul ediyor.']],
};

/** Opening the same kind of business again later in the same life. */
const RESTART_LINES: Record<SideKind, Pair> = {
  stall: ['The folding table came out of the cellar, still sticky in one corner. By noon the regulars had found you again.', 'Katlanır masa bodrumdan çıktı; bir köşesi hâlâ yapış yapış. Öğlene kadar eski müdavimler seni yeniden buldu.'],
  crafts: ['You cleared the kitchen table again and laid out a new batch. Your hands were slower, and the pieces were better.', 'Mutfak masasını yine boşalttın ve yeni bir parti dizdin. Ellerin biraz yavaşlamıştı; parçalar daha güzeldi.'],
  tutor: ['You put the old notice back in the shop window. A parent called within the hour: their older child had been your student.', 'Eski ilanı yine bakkalın camına astın. Bir saat içinde bir veli aradı: büyük çocuğu bir zamanlar senin öğrencinmiş.'],
  bakery: ['You fired up the oven again. The smell went down the street before the sign did, and the orders followed.', 'Fırını yeniden yaktın. Koku tabeladan önce sokağa yayıldı, siparişler de arkasından geldi.'],
  repair: ['You dusted off the workbench and hung the sign back up. The first thing someone brought was the radio you had fixed years ago.', 'Tezgâhın tozunu aldın ve tabelayı yeniden astın. Biri hemen yıllar önce tamir ettiğin radyoyu getirdi.'],
  plants: ['The windowsills filled up again, pot by pot. The old customers came back with their own cuttings to swap.', 'Pencere önleri saksı saksı yeniden doldu. Eski müşteriler takas için kendi çeliklerini getirdi.'],
};

const CLOSE_SELL: Pair[] = [
  ['You handed over the keys and a notebook of everything you know. It felt like sending a child to school.', 'Anahtarları ve bildiğin her şeyin yazılı olduğu bir defteri teslim ettin. Çocuğu okula gönderir gibiydi.'],
  ['The new owner asked a hundred questions and wrote down every answer. You left feeling it was in good hands.', 'Yeni sahibi yüz soru sordu ve her cevabı not etti. Emin ellerde olduğunu hissederek ayrıldın.'],
  ['You shook hands on the sale and walked around the block twice before you could go home.', 'Satış için el sıkıştınız ve eve gidebilmek için mahalleyi iki kere dolaştın.'],
  ['A young couple bought it with all their savings and enormous hope. You gave them your best customers\' names for free.', 'Genç bir çift bütün birikimleri ve kocaman bir umutla satın aldı. En iyi müşterilerinin isimlerini onlara bedavaya verdin.'],
  ['You sold it to a regular customer who had always said they would love to run it. Now they do.', 'Hep işletmeyi çok isteyeceğini söyleyen müdavim bir müşterine sattın. Artık o işletiyor.'],
  ['The money was good and the goodbye was hard. You kept one thing from the shelf as a souvenir.', 'Para iyiydi, veda zordu. Raftan bir şeyi hatıra olarak sakladın.'],
];
const CLOSE_SHUT: Pair[] = [
  ['You closed up for the last time and took the sign home. It is in the hall now.', 'Son kez kapattın ve tabelayı eve götürdün. Şimdi koridorda duruyor.'],
  ['You put a thank-you note in the window and turned the key for the last time.', 'Cama bir teşekkür notu astın ve anahtarı son kez çevirdin.'],
  ['You gave the last of the stock away to neighbours. It felt better than selling it.', 'Kalan malları komşulara dağıttın. Satmaktan daha iyi hissettirdi.'],
  ['You closed it quietly, on a Tuesday. A few regulars noticed and sent kind messages.', 'Bir salı günü sessizce kapattın. Birkaç müdavim fark etti ve güzel mesajlar yolladı.'],
  ['You kept the order book, every page of it. Someday you will read it and smile.', 'Sipariş defterini, her sayfasıyla sakladın. Bir gün okuyup gülümseyeceksin.'],
];
const CLOSE_KEEP: Pair[] = [
  ['Not today. You opened up as usual.', 'Bugün değil. Her zamanki gibi açtın.'],
  ['You thought about it over coffee and then put the sign out anyway.', 'Kahve içerken düşündün, sonra yine de tabelayı dışarı çıkardın.'],
  ['A regular came in while you were deciding. You decided.', 'Sen karar verirken bir müdavim içeri girdi. Kararını verdin.'],
  ['One more season, you said. You have said that before. You meant it then, too.', 'Bir sezon daha, dedin. Bunu daha önce de demiştin. O zaman da ciddiydin.'],
  ['You looked at the books, looked at the shop and kept going. Some things are not about numbers.', 'Defterlere baktın, dükkâna baktın ve devam ettin. Bazı şeyler rakamlarla ilgili değil.'],
];

const CLOSE: EventDef = {
  id: 'base.sb_close',
  category: 'business',
  scheduled: true,
  setup: (c) => {
    const b = peek(c.p);
    c.vars.price = b ? saleValue(c, b) : 0;
  },
  title: (c) => c.t(`What to do with ${bizName(c)}?`, `${bizName(c).charAt(0).toLocaleUpperCase('tr')}${bizName(c).slice(1)} ne olacak?`),
  text: (c) =>
    c.t(
      `Every business ends one way or another. Buyers pay for the years behind a name, and a sale means no new business for ${RESTART_YEARS} years.`,
      `Her iş bir şekilde biter. Alıcılar bir ismin arkasındaki yıllara para öder; satarsan ${RESTART_YEARS} yıl yeni iş kuramazsın.`,
    ),
  choices: [
    {
      id: 'sell',
      label: (c) => c.t(`Sell it (${c.h.fmt(Number(c.vars.price))})`, `Sat (${c.h.fmt(Number(c.vars.price))})`),
      resolve: (c) => {
        c.h.money(Number(c.vars.price));
        if (c.p.ext) delete c.p.ext.side;
        markSold(c);
        return rotate(c, 'sb.close.sell', CLOSE_SELL, c.s.year);
      },
    },
    {
      id: 'close',
      label: (c) => c.t('Close it for good', 'Tamamen kapat'),
      resolve: (c) => {
        if (c.p.ext) delete c.p.ext.side;
        c.h.stat('happiness', -1);
        return rotate(c, 'sb.close.shut', CLOSE_SHUT, c.s.year);
      },
    },
    { id: 'keep', label: (c) => c.t('Keep going', 'Devam et'), resolve: (c) => rotate(c, 'sb.close.keep', CLOSE_KEEP, c.s.year) },
  ],
};

// ------------------------------------------------------------------ activities

const PUSH: Pair[] = [
  ['A whole weekend on {x}: new stock, a fresh coat of paint, a sign that people can actually read.', 'Koca bir hafta sonu {x} için: yeni mal, taze bir kat boya ve sonunda okunabilen bir tabela.'],
  ['You stayed late every night this week. The numbers noticed. So did your back.', 'Bu hafta her gece geç saate kadar kaldın. Rakamlar fark etti. Belin de.'],
  ['You handed out flyers in the rain and gave away samples until your arm hurt. Worth it.', 'Yağmurda el ilanı dağıttın ve kolun ağrıyana kadar numune verdin. Değdi.'],
  ['You asked every happy customer for a review. Twelve said yes. Three actually wrote one, and one of them was a poem.', 'Memnun kalan her müşteriden yorum istedin. On ikisi tamam dedi. Üçü gerçekten yazdı; biri şiirdi.'],
  ['You rearranged everything so the best things are seen first. Sales went up, and you could not stop rearranging.', 'En iyi şeyler önce görünsün diye her şeyi yeniden düzenledin. Satışlar arttı; sen de düzenlemeyi bırakamadın.'],
  ['You did a deal with the shop next door: they send you customers, you send them customers. Everybody wins.', 'Yan dükkânla anlaştınız: onlar sana müşteri yollayacak, sen onlara. Herkes kazanıyor.'],
  ['You opened on Sundays for a month. Tired, yes. But the regulars started to bring their friends.', 'Bir ay boyunca pazar günleri de açtın. Yorgundun, evet. Ama müdavimler arkadaşlarını getirmeye başladı.'],
  ['You took a hundred photos of {x} and posted the best ten. Someone you went to school with shared them all.', '{x} için yüz fotoğraf çekip en iyi onunu paylaştın. Okuldan bir tanıdık hepsini paylaştı.'],
  ['A stall at the weekend fair: long hours, cold tea and forty new people who now know your name.', 'Hafta sonu panayırında bir tezgâh: uzun saatler, soğuk çay ve artık adını bilen kırk yeni insan.'],
];
const LEMONADE: Pair[] = [
  ['A lemonade stand on the corner: you made a small fortune in coins and drank half the stock.', 'Köşede bir limonata tezgâhı: bozuk para olarak küçük bir servet kazandın, malın yarısını da kendin içtin.'],
  ['You sold lemonade all afternoon. A neighbour paid double "for the business plan".', 'Bütün öğleden sonra limonata sattın. Bir komşu "iş planı için" iki katını ödedi.'],
  ['It rained. You sold three cups, all to your own family, at a discount.', 'Yağmur yağdı. Üç bardak sattın, hepsini indirimle kendi ailene.'],
  // the price choice and the rival are decisions of the second and third summer now (progress-beats.ts)
  ['You painted the sign yourself. "LEMONADE" had two Ms, and people stopped to point it out, and then they bought a cup.', 'Tabelayı kendin boyadın. "LİMONATA"da bir harf eksikti; insanlar bunu söylemek için durdu, sonra da bir bardak aldı.'],
  ['Your first customer was the postman. He drank it in one go and told you to charge more.', 'İlk müşterin postacıydı. Bir dikişte içti ve daha pahalıya satmanı söyledi.'],
];

export const sideActivities: ActivityDef[] = [
  {
    id: 'sb_lemonade',
    label: (c) => (inTr(c) ? c.t('Sell lemonade on the street', 'Sokakta limonata sat') : c.t('Run a lemonade stand', 'Limonata tezgâhı aç')),
    // "your first business" only the first time (friend playtest, 2026-12-10)
    description: (c) => (hadLemonade(c) ? c.t('A few coins for the summer', 'Yaz harçlığı') : c.t('Your first business', 'İlk işin')),
    group: 'Business',
    minAge: 7,
    maxAge: 13,
    jailOk: false,
    available: (c) => lemonadeSummers(c.p) < LEMONADE_SUMMERS,
    hideWhenUnavailable: true,
    run: (c) => {
      const summer = ((c.p.ext ??= {}).lemonade = lemonadeSummers(c.p) + 1);
      // the second and third summers ask something new (progress-beats.ts); the first is a plain line
      const next = lemonadeBeat(c, summer);
      if (next) return { event: next };
      c.h.money(wage(c, c.rng.int(3, 20)));
      c.h.stat('happiness', 3);
      c.h.stat('smarts', 1);
      return say(c, 'sb_lemonade', LEMONADE);
    },
  },
  {
    id: 'sb_start',
    label: (c) => c.t('Start a small business', 'Küçük bir iş kur'),
    description: (c) => c.t('A stall, a shop online, lessons, baking...', 'Tezgâh, internet dükkânı, ders, ev yemekleri...'),
    group: 'Business',
    minAge: 16,
    maxAge: 80,
    jailOk: false,
    available: (c) => !hasBiz(c) && canRestart(c) && c.p.money >= wage(c, 300),
    // playtest round 3 (Y7): say why, instead of "Not right now"
    lockReason: (c) => (hasBiz(c) ? c.t('You already run one', 'Zaten bir işin var') : !canRestart(c) ? inYears(c, RESTART_YEARS - (c.s.year - (c.p.ext?.sideSold as number))) : c.t('Not enough money', 'Para yetmiyor')),
    run: () => ({ event: 'base.sb_start' }),
  },
  {
    id: 'sb_push',
    label: (c) => c.t('Put extra hours into your business', 'İşine fazladan mesai ver'),
    description: (c) => c.t('More profit, less sleep', 'Daha çok kâr, daha az uyku'),
    group: 'Business',
    minAge: 16,
    jailOk: false,
    available: (c) => hasBiz(c) && peek(c.p)!.pushed !== c.s.year,
    run: (c) => {
      const b = peek(c.p)!;
      b.pushed = c.s.year;
      b.rep = clampRep(b.rep + 4);
      c.h.stat('health', -1);
      c.h.stat('happiness', 1);
      const [en, tr] = pickFrom(c, 'sb_push', PUSH);
      return c.t(en, tr).replace(/\{x\}/g, bizName(c));
    },
  },
  {
    id: 'sb_grow',
    label: (c) => c.t('Grow your business', 'İşini büyüt'),
    description: (c) => {
      const b = peek(c.p);
      return b ? c.t(`Next step: ${SIDE[b.kind].levels[Math.min(3, b.level + 1)][0]} (${c.h.fmt(growCost(c, b))})`, `Sonraki adım: ${SIDE[b.kind].levels[Math.min(3, b.level + 1)][1]} (${c.h.fmt(growCost(c, b))})`) : c.t('A bigger business', 'Daha büyük bir iş');
    },
    group: 'Business',
    minAge: 18,
    jailOk: false,
    available: (c) => {
      const b = peek(c.p);
      return !!b && b.level < 3 && b.rep >= 35 + b.level * 15 && c.p.money >= growCost(c, b);
    },
    run: (c) => {
      const b = peek(c.p)!;
      const cost = growCost(c, b);
      c.h.money(-cost);
      if (c.rng.chance(Math.min(0.9, 0.55 + b.rep / 250))) {
        b.level++;
        c.h.stat('happiness', 5);
        const x = bizName(c);
        return c.t(`It worked: you now run ${x}. Bigger rent, bigger dreams.`, `İşe yaradı: artık ${x} senin. Kira da büyük, hayaller de.`);
      }
      b.rep = clampRep(b.rep - 5);
      c.h.stat('happiness', -4);
      return c.t('The bigger place never quite filled up. You moved back to the old size, a little poorer and a lot wiser.', 'Büyük yer bir türlü dolmadı. Eski boyuta geri döndün; biraz daha fakir ama çok daha akıllı.');
    },
  },
  {
    id: 'sb_close',
    label: (c) => c.t('Sell or close your business', 'İşini sat ya da kapat'),
    description: (c) => c.t('Every business ends one way or another', 'Her iş bir şekilde biter'),
    group: 'Business',
    minAge: 16,
    jailOk: false,
    available: hasBiz,
    run: () => ({ event: 'base.sb_close' }),
  },
];

export const sideEvents: EventDef[] = [START, CLOSE, ...EVENTS];
