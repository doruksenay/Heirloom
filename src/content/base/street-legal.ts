import type { ActivityDef, ChoiceDef, Ctx, EventDef } from '../types';
import type { Player, StatKey } from '../../engine/types';
import { currentTier } from '../../engine/home';
import { inMourning } from '../../engine/context';
import { inYears, wage, earn, earnOrPay } from './util';
import { rotate, rotateWith, say, type Pair } from './lines';
import { free, juvenile, petty, streetAct } from './street-law';
import { cite } from './street-crime';
import { hasCar, hasLicence } from './street-cars';
import { hasPet } from './activities-home';
import { because, locks } from '../locks';

// Law in everyday life and light crime (content plan batch 4, free). The citizen's side of the law: jury duty,
// tickets, small claims, being sued, a will, scams, found money, a bribe. Plus four grey-area street activities.
// A lawsuit you file (the "Take someone to court" activity) or one filed against you is decided the next year
// (lg.verdict / lg.defence), which win the first random draw after that (a weight far above the pool). State lives in p.ext.legal.

// ------------------------------------------------------------------ state

type SuitKind = 'deposit' | 'repair' | 'product' | 'invoice' | 'tree';
type ClaimKind = 'fender' | 'slip' | 'invoice';

interface LegalExt {
  /** A case you filed: decided the year after. */
  suit?: { k: SuitKind; usd: number; year: number; lawyer: boolean };
  /** A case filed against you that you chose to fight. */
  claim?: { k: ClaimKind; usd: number; year: number; lawyer: boolean };
  will?: number;
  wins?: number;
  losses?: number;
}

const legalOf = (p: Player): LegalExt => {
  p.ext = p.ext ?? {};
  return (p.ext.legal ??= {}) as LegalExt;
};
const peekLegal = (p: Player) => p.ext?.legal as LegalExt | undefined;

const SUIT: Record<SuitKind, { en: string; tr: string; usd: [number, number] }> = {
  deposit: { en: 'a landlord who kept your deposit', tr: 'depozitonu iade etmeyen bir ev sahibi', usd: [600, 1500] },
  repair: { en: 'a builder who botched your bathroom', tr: 'banyonu berbat eden bir usta', usd: [900, 2500] },
  product: { en: 'a shop that sold you a broken fridge and refused a refund', tr: 'sana bozuk bir buzdolabı satıp parayı iade etmeyen bir mağaza', usd: [400, 1200] },
  invoice: { en: 'a client who never paid you for a job', tr: 'yaptığın bir işin parasını hiç ödemeyen bir müşteri', usd: [700, 2000] },
  tree: { en: 'the neighbour whose tree fell on your roof', tr: 'ağacı çatına devrilen komşun', usd: [1000, 3000] },
};
const SUIT_KINDS: SuitKind[] = ['deposit', 'repair', 'product', 'invoice'];

const CLAIM: Record<ClaimKind, { en: string; tr: string; usd: [number, number] }> = {
  fender: { en: 'A driver says you scratched their car in a car park and wants you to pay for a whole new door.', tr: 'Bir sürücü, otoparkta arabasını çizdiğini söylüyor ve koca bir kapının parasını istiyor.', usd: [800, 2000] },
  slip: { en: 'A delivery man slipped on your front steps and is suing you for his sore back.', tr: 'Bir kurye kapının önündeki basamaklarda kaydı ve ağrıyan beli için sana dava açıyor.', usd: [1500, 4000] },
  invoice: { en: 'A company says you never paid a bill from years ago. You are fairly sure you did.', tr: 'Bir şirket yıllar önceki bir faturayı ödemediğini iddia ediyor. Ödediğinden epey eminsin.', usd: [500, 1500] },
};
const CLAIM_KINDS: ClaimKind[] = ['fender', 'slip', 'invoice'];

// Playtest round 2 (#15): suing yourself was free money (expected +$560 to +$790 a case) and a lawyer always lost
// money. Now filing costs a fee, a lost case pays the other side's costs, and a lawyer costs less and wins more:
// at average smarts a case is worth about +$70 alone and +$120 with a lawyer (a sharp player does better alone), and
// a defence with a lawyer costs about what one without does (-$900). The verdict is a court date (legalSchedule), not a random draw that could wait 11 years.
const lawyerFee = (c: Ctx) => wage(c, 600);
export const FILING_USD = 200;
export const COSTS_USD = 300;
export const SUE_COOLDOWN = 3;
/** Odds of winning your own case. */
export const sueOdds = (smarts: number, lawyer: boolean) => (lawyer ? 0.8 : Math.min(0.6, 0.25 + smarts / 400));
/** Odds of beating a claim against you. */
export const defenceOdds = (smarts: number, lawyer: boolean) => (lawyer ? 0.8 : Math.min(0.65, 0.3 + smarts / 300));

// ------------------------------------------------------------------ a small event kit

interface Opt {
  id: string;
  label: Pair;
  stats?: Partial<Record<StatKey, number>>;
  /** US dollars before the wage factor; a negative amount needs the money. */
  usd?: number;
  badge?: string;
  tone?: 'good' | 'bad' | 'big';
  /** A single coin: one rng draw, the same in both languages. */
  roll?: { p: number | ((c: Ctx) => number); win: Outcome; lose: Outcome };
  /** Anything beyond numbers (no rng). */
  apply?: (c: Ctx) => void;
  needs?: (c: Ctx) => boolean;
  result?: Pair;
}
interface Outcome {
  stats?: Partial<Record<StatKey, number>>;
  usd?: number;
  apply?: (c: Ctx) => string | void;
  result: Pair;
}

const fx = (c: Ctx, stats?: Partial<Record<StatKey, number>>, usd?: number) => {
  for (const [k, d] of Object.entries(stats ?? {}) as [StatKey, number][]) c.h.stat(k, d);
  if (usd) c.h.money(earnOrPay(c, usd));
};
const outcome = (c: Ctx, o: Outcome): string => {
  fx(c, o.stats, o.usd);
  const extra = o.apply?.(c);
  return c.t(...o.result) + (extra ? ` ${extra}` : '');
};

function choice(o: Opt): ChoiceDef {
  const cost = (o.usd ?? 0) < 0;
  return {
    id: o.id,
    label: (c) => c.t(...o.label),
    badge: o.badge as ChoiceDef['badge'],
    tone: o.tone,
    requires: cost || o.needs ? (c) => (!cost || c.p.money >= wage(c, -(o.usd ?? 0))) && (!o.needs || o.needs(c)) : undefined,
    requiresLabel: cost ? 'Not enough money' : o.needs ? 'Not possible' : undefined,
    resolve: (c) => {
      fx(c, o.stats, o.usd);
      o.apply?.(c);
      if (o.roll) {
        const p = typeof o.roll.p === 'function' ? o.roll.p(c) : o.roll.p;
        return outcome(c, c.rng.chance(p) ? o.roll.win : o.roll.lose);
      }
      return c.t(...(o.result ?? ['', '']));
    },
  };
}

interface Ev {
  id: string;
  category: EventDef['category'];
  ages: [number, number];
  once?: boolean;
  cooldown?: number;
  w?: number;
  when?: (c: Ctx) => boolean;
  title: Pair;
  text: Pair;
  options: Opt[];
}

const W = 12;
function ev(e: Ev): EventDef {
  const w = e.w ?? W;
  return {
    id: `lg.${e.id}`,
    category: e.category,
    minAge: e.ages[0],
    maxAge: e.ages[1],
    once: e.once,
    cooldown: e.cooldown ?? 8,
    weight: (c) => (free(c) && !inMourning(c.s) && (!e.when || e.when(c)) ? w : 0),
    title: (c) => c.t(...e.title),
    text: (c) => c.t(...e.text),
    choices: e.options.map(choice),
  };
}

/** Countries that call ordinary people to a jury (the same three as base.ad_witness; S4-04). */
export const juryCountry = (c: Ctx) => ['us', 'uk', 'ca'].includes(c.p.countryId);
const renting = (c: Ctx) => !c.p.home.owned && currentTier(c.p) !== 'parents' && c.age >= 18;
const employed = (c: Ctx) => !!c.p.jobId && !c.p.retired;
const smartsOdds = (base: number) => (c: Ctx) => Math.min(0.9, base + c.p.stats.smarts / 300);

// ------------------------------------------------------------------ everyday law

const EVERYDAY: EventDef[] = [
  ev({
    id: 'jury',
    category: 'random',
    ages: [21, 72],
    when: juryCountry,
    once: true,
    title: ['A letter: you have been called for jury duty.', 'Bir mektup: jüri görevine çağrıldın.'],
    text: ['Two weeks in a courtroom deciding a stranger\'s fate. The letter is very firm about it.', 'İki hafta boyunca bir mahkeme salonunda bir yabancının kaderine karar vereceksin. Mektup bu konuda çok kesin.'],
    options: [
      { id: 'serve', label: ['Serve', 'Görevi yap'], stats: { smarts: 3, happiness: 1 }, result: ['Two weeks of evidence, bad coffee and one long argument in a small room. You came out believing in something, mostly.', 'İki hafta delil, kötü kahve ve küçük bir odada uzun bir tartışma. Çıktığında bir şeye inanıyordun; çoğunlukla.'] },
      { id: 'foreman', label: ['Volunteer to lead the jury', 'Jüri başkanı olmaya gönüllü ol'], stats: { smarts: 2 }, roll: { p: smartsOdds(0.3), win: { stats: { happiness: 4 }, result: ['You kept twelve strangers calm, fair and mostly awake. The judge thanked you by name.', 'On iki yabancıyı sakin, adil ve çoğunlukla uyanık tuttun. Hâkim adını anarak teşekkür etti.'] }, lose: { stats: { happiness: -2 }, result: ['Leading the jury meant refereeing a feud between a retired teacher and a plumber. Nobody won. Justice, eventually, did.', 'Jüriye başkanlık etmek, emekli bir öğretmenle bir tesisatçı arasındaki kavgada hakemlik demekti. Kimse kazanmadı. Sonunda adalet kazandı.'] } } },
      { id: 'excuse', label: ['Ask to be excused', 'Muafiyet iste'], stats: { happiness: -1 }, result: ['You wrote a careful letter. They let you off this time, with a note that "this time" is doing a lot of work.', 'Özenli bir mektup yazdın. Bu seferlik muaf tuttular; "bu seferlik" kısmının altını çizerek.'] },
    ],
  }),
  ev({
    id: 'parking',
    category: 'money',
    ages: [18, 85],
    when: (c) => hasCar(c) && hasLicence(c),
    title: ['A parking ticket under your wiper.', 'Silecek altında bir park cezası.'],
    text: ['You were gone for six minutes. The sign was behind a tree. Probably.', 'Altı dakika yoktun. Tabela bir ağacın arkasındaydı. Herhalde.'],
    options: [
      { id: 'pay', label: ['Pay it and move on', 'Öde ve geç'], usd: -60, result: ['Paid online in two minutes. The tree remains unpunished.', 'İki dakikada internetten ödedin. Ağaç cezasız kaldı.'] },
      { id: 'appeal', label: ['Appeal with photos of the tree', 'Ağacın fotoğraflarıyla itiraz et'], roll: { p: 0.45, win: { stats: { happiness: 4 }, result: ['Appeal accepted. You have printed the letter and may frame it.', 'İtiraz kabul edildi. Mektubu bastırdın, belki çerçeveletirsin.'] }, lose: { usd: -90, stats: { happiness: -2 }, result: ['Appeal rejected, and now the fine is bigger. The tree, it turns out, was not in the way.', 'İtiraz reddedildi, üstelik ceza da büyüdü. Meğer ağaç hiç engel değilmiş.'] } } },
    ],
  }),
  ev({
    id: 'speeding',
    category: 'money',
    ages: [18, 85],
    when: (c) => hasCar(c) && hasLicence(c),
    title: ['A flash on the motorway. A speed camera.', 'Otoyolda bir flaş. Hız kamerası.'],
    text: ['The letter arrives a week later with a photo of you looking very surprised.', 'Bir hafta sonra mektup geliyor; içinde çok şaşkın göründüğün bir fotoğraf var.'],
    options: [
      { id: 'pay', label: ['Pay the fine', 'Cezayı öde'], usd: -150, result: ['Paid. You drive like a grandparent for a month.', 'Ödedin. Bir ay boyunca dede gibi araba kullanıyorsun.'] },
      { id: 'course', label: ['Take the safe-driving course instead', 'Bunun yerine güvenli sürüş kursuna git'], usd: -90, stats: { smarts: 1, happiness: -1 }, result: ['A Saturday in a classroom with eleven other surprised faces. You learned what the little triangle signs mean.', 'Bir cumartesi, on bir şaşkın yüzle aynı sınıfta. Küçük üçgen tabelaların ne anlama geldiğini öğrendin.'] },
      { id: 'argue', label: ['Claim someone else was driving', 'Arabayı başkasının kullandığını iddia et'], roll: { p: 0.15, win: { result: ['Somehow it worked. You feel worse than if you had paid.', 'Bir şekilde işe yaradı. Ödesen daha az kötü hissederdin.'] }, lose: { usd: -350, stats: { happiness: -3 }, result: ['The photo was very clear. A much bigger fine, and a stern letter about honesty.', 'Fotoğraf gayet netti. Çok daha büyük bir ceza ve dürüstlük üzerine sert bir mektup.'] } } },
    ],
  }),
  ev({
    id: 'witness',
    category: 'random',
    ages: [16, 85],
    once: true,
    title: ['You saw the accident. Now they need a witness.', 'Kazayı gördün. Şimdi bir tanığa ihtiyaçları var.'],
    text: ['A cyclist and a van, and everyone tells it differently. The cyclist\'s lawyer found your number.', 'Bir bisikletli ve bir minibüs; herkes başka anlatıyor. Bisikletlinin avukatı numaranı bulmuş.'],
    options: [
      { id: 'testify', label: ['Testify', 'Tanıklık et'], stats: { happiness: 3, smarts: 1 }, result: ['Your hands shook, your voice did not. The cyclist won. She sent you a card with a drawing of a bicycle.', 'Ellerin titredi, sesin titremedi. Bisikletli kazandı. Sana üstünde bisiklet çizimi olan bir kart yolladı.'] },
      { id: 'out', label: ['Stay out of it', 'Bulaşma'], stats: { happiness: -2 }, result: ['You let the phone ring out. The van driver\'s version is now the official one.', 'Telefonu çalıp susmaya bıraktın. Artık resmî olan, minibüs şoförünün anlattığı.'] },
    ],
  }),
  ev({
    id: 'identity',
    category: 'money',
    ages: [20, 85],
    once: true,
    title: ['Someone opened a credit card in your name.', 'Biri senin adına bir kredi kartı çıkarmış.'],
    text: ['A statement arrives for a card you never had: a television, two phones and a lot of pizza.', 'Hiç sahip olmadığın bir kartın ekstresi geliyor: bir televizyon, iki telefon ve bolca pizza.'],
    options: [
      { id: 'report', label: ['Report it, freeze everything', 'Bildir, her şeyi dondur'], stats: { smarts: 2, happiness: -2 }, result: ['Three weeks of phone calls and forms. The bank wrote it all off. You now have a password manager and trust issues.', 'Üç hafta telefon ve form. Banka hepsini sildi. Artık bir şifre yöneticin ve güven sorunların var.'] },
      { id: 'later', label: ['Deal with it later', 'Sonra hallederim'], roll: { p: 0.4, win: { stats: { happiness: -1 }, result: ['The bank noticed on its own and cancelled the card. You got lucky, and you know it.', 'Banka kendisi fark edip kartı iptal etti. Şanslıydın ve bunu biliyorsun.'] }, lose: { usd: -700, stats: { happiness: -5 }, result: ['By the time you called, the pizza had turned into a debt collector. Some of it you had to pay.', 'Sen arayana kadar pizzalar bir icra takibine dönüşmüştü. Bir kısmını sen ödemek zorunda kaldın.'] } } },
    ],
  }),
  ev({
    id: 'scam_call',
    category: 'money',
    ages: [45, 95],
    once: true,
    title: ['"This is the police. Your bank account is in danger."', '"Ben polisten arıyorum. Banka hesabınız tehlikede."'],
    text: ['The voice is calm and official. To "protect" your savings, you must move them to a "safe account" today.', 'Ses sakin ve resmî. Birikimlerini "korumak" için bugün "güvenli bir hesaba" aktarman gerekiyormuş.'],
    options: [
      { id: 'hang', label: ['Hang up', 'Telefonu kapat'], stats: { happiness: 1 }, result: ['You hung up. Real police do not ask for money on the phone. You told everyone you know.', 'Kapattın. Gerçek polis telefonda para istemez. Tanıdığın herkese anlattın.'] },
      { id: 'report', label: ['Call the real police', 'Gerçek polisi ara'], stats: { happiness: 3, smarts: 1 }, result: ['The real police were very interested. Two weeks later they arrested a whole call centre. You feel like a detective.', 'Gerçek polis çok ilgilendi. İki hafta sonra koca bir çağrı merkezini topladılar. Kendini dedektif gibi hissediyorsun.'] },
      { id: 'move', label: ['Do what the voice says', 'Sesin dediğini yap'], roll: { p: 0.5, win: { stats: { happiness: -2 }, result: ['At the bank the teller asked one gentle question, and you understood. The money never left.', 'Bankada gişedeki görevli nazikçe tek bir soru sordu ve anladın. Para hiç çıkmadı.'] }, lose: { usd: -2500, stats: { happiness: -8 }, result: ['The money was gone by evening. The police took a statement and were kind. Kindness does not pay the rent.', 'Akşama para gitmişti. Polis ifadeni aldı ve nazikti. Nezaket kirayı ödemiyor.'] } } },
    ],
  }),
  ev({
    id: 'gym_contract',
    category: 'money',
    ages: [18, 65],
    once: true,
    title: ['The gym will not let you cancel.', 'Spor salonu üyeliğini iptal ettirmiyor.'],
    text: ['Page eleven of the contract, in very small print, says you must cancel in person, on a Tuesday, in writing, in triplicate.', 'Sözleşmenin on birinci sayfasında, minicik harflerle, iptalin şahsen, salı günü, yazılı ve üç nüsha yapılması gerektiği yazıyor.'],
    options: [
      { id: 'pay', label: ['Pay the exit fee', 'Çıkış ücretini öde'], usd: -200, result: ['You paid to leave. It felt like a breakup, but with a receipt.', 'Ayrılmak için para ödedin. Bir ayrılık gibiydi, ama fişli.'] },
      { id: 'letter', label: ['Write a letter quoting consumer law', 'Tüketici hukukundan alıntılarla bir dilekçe yaz'], stats: { smarts: 2 }, roll: { p: smartsOdds(0.35), win: { stats: { happiness: 4 }, result: ['Membership cancelled, fee waived. The manager called you "very thorough", which is not a compliment from a manager.', 'Üyelik iptal, ücret yok. Müdür sana "çok titiz" dedi; bir müdürden gelince bu iltifat sayılmaz.'] }, lose: { usd: -200, stats: { happiness: -2 }, result: ['They replied with page twelve. You paid.', 'On ikinci sayfayla cevap verdiler. Ödedin.'] } } },
      { id: 'go', label: ['Fine, actually go to the gym', 'Peki, gerçekten salona git'], stats: { health: 4, happiness: -1 }, result: ['If you are paying anyway, you might as well. You are, annoyingly, fitter.', 'Madem para veriyorsun, bari git. Can sıkıcı bir şekilde, formdasın.'] },
    ],
  }),
  ev({
    id: 'wallet',
    category: 'random',
    ages: [12, 90],
    once: true,
    title: ['A wallet on the pavement, full of cash.', 'Kaldırımda, içi para dolu bir cüzdan.'],
    text: ['There is an ID card inside, and a photo of a small child with a birthday cake.', 'İçinde bir kimlik kartı ve doğum günü pastasının başında küçük bir çocuğun fotoğrafı var.'],
    options: [
      { id: 'return', label: ['Return it to the owner', 'Sahibine geri ver'], stats: { happiness: 3 }, roll: { p: 0.35, win: { usd: 50, result: ['The owner cried, hugged you and pressed a reward into your hand. You tried to refuse, but not very hard.', 'Sahibi ağladı, sana sarıldı ve eline bir ödül sıkıştırdı. Reddetmeye çalıştın, ama pek de uğraşmadın.'] }, lose: { result: ['You handed it in. The owner sent a thank-you message with a photo of the little one waving.', 'Teslim ettin. Sahibi el sallayan küçüğün fotoğrafıyla bir teşekkür mesajı yolladı.'] } } },
      { id: 'police', label: ['Hand it in at the police station', 'Karakola teslim et'], stats: { happiness: 2 }, result: ['The officer wrote down your name. "You would be surprised how rare this is." You were not.', 'Polis adını not etti. "Bunun ne kadar nadir olduğunu bilseniz şaşırırsınız." Şaşırmadın.'] },
      { id: 'keep', label: ['Keep the cash, post the wallet back', 'Parayı al, cüzdanı postala'], usd: 120, stats: { happiness: -3 }, apply: (c) => (c.age >= 18 ? petty(c, 2) : undefined), result: ['The money spent fast. The photo of the little one with the cake stayed with you much longer.', 'Para çabuk bitti. Pastanın başındaki küçüğün fotoğrafı aklından çok daha uzun süre çıkmadı.'] },
    ],
  }),
  ev({
    id: 'deposit',
    category: 'money',
    ages: [19, 60],
    when: renting,
    title: ['Your landlord is keeping your deposit.', 'Ev sahibin depozitonu vermiyor.'],
    text: ['For "damages": a scuff on one wall and a lightbulb that was broken when you moved in.', '"Hasar" yüzünden: bir duvarda bir sürtme izi ve sen taşındığında zaten bozuk olan bir ampul.'],
    options: [
      { id: 'claim', label: ['Take it to small claims', 'Küçük davalar mahkemesine götür'], stats: { smarts: 1 }, roll: { p: smartsOdds(0.45), win: { usd: 900, stats: { happiness: 5 }, result: ['You had photos from move-in day, with dates. The judge took four minutes. Deposit returned in full.', 'Taşındığın günün tarihli fotoğrafları vardı. Hâkim dört dakika sürdü. Depozito tamamen iade edildi.'] }, lose: { stats: { happiness: -3 }, result: ['The judge split the difference. You got a third back and a strong opinion about landlords.', 'Hâkim ortasını buldu. Üçte birini geri aldın, bir de ev sahipleri hakkında güçlü bir fikir.'] } } },
      { id: 'let', label: ['Let it go', 'Boş ver'], stats: { happiness: -2 }, result: ['You let it go. Every lightbulb you change from now on is a little act of protest.', 'Boş verdin. Bundan sonra değiştirdiğin her ampul küçük bir protesto.'] },
    ],
  }),
  ev({
    id: 'noise',
    category: 'random',
    ages: [17, 40],
    once: true,
    title: ['The police are at the door. It is about the party.', 'Polis kapıda. Parti yüzünden.'],
    text: ['Your music has been reported by four neighbours and, apparently, a dog.', 'Müziğini dört komşu ve anlaşılan bir de köpek şikâyet etmiş.'],
    options: [
      { id: 'down', label: ['Apologise and turn it down', 'Özür dile ve sesi kıs'], stats: { happiness: -1 }, result: ['You turned it down. The party moved to the kitchen and got better.', 'Sesi kıstın. Parti mutfağa taşındı ve daha güzel oldu.'] },
      { id: 'argue', label: ['Argue that it is not that loud', 'O kadar da yüksek olmadığını savun'], roll: { p: 0.3, win: { stats: { happiness: 2 }, result: ['The officers listened, shrugged, and asked you to close the windows. A victory, of sorts.', 'Polisler dinledi, omuz silkti ve pencereleri kapatmanı istedi. Bir tür zafer.'] }, lose: { usd: -200, stats: { happiness: -3 }, result: ['They wrote you a noise fine while the song played on. It was a very long song.', 'Şarkı çalmaya devam ederken sana gürültü cezası yazdılar. Çok uzun bir şarkıydı.'] } } },
    ],
  }),
  ev({
    id: 'accused',
    category: 'random',
    ages: [14, 85],
    once: true,
    title: ['A shop guard says you stole something. You did not.', 'Bir mağaza görevlisi bir şey çaldığını söylüyor. Çalmadın.'],
    text: ['The alarm went off at the door. Everyone is looking at you.', 'Kapıda alarm öttü. Herkes sana bakıyor.'],
    options: [
      { id: 'calm', label: ['Calmly open your bag', 'Sakince çantanı aç'], stats: { happiness: -1 }, result: ['The alarm was a tag left on a shirt you bought last week. The guard apologised, very quietly.', 'Alarmın sebebi geçen hafta aldığın bir gömlekte unutulan etiketmiş. Görevli çok sessizce özür diledi.'] },
      { id: 'manager', label: ['Demand the manager', 'Müdürü çağırt'], roll: { p: 0.5, win: { stats: { happiness: 3 }, usd: 40, result: ['The manager apologised and gave you a voucher. You bought socks with it, out of spite.', 'Müdür özür diledi ve sana bir hediye çeki verdi. İnadına onunla çorap aldın.'] }, lose: { stats: { happiness: -3 }, result: ['The manager was "on a break". You waited forty minutes and left with your dignity and nothing else.', 'Müdür "moladaymış". Kırk dakika bekledin ve onurundan başka hiçbir şeyle çıkmadın.'] } } },
    ],
  }),
  ev({
    id: 'snatcher',
    category: 'random',
    ages: [16, 70],
    once: true,
    title: ['A man snatches a bag and runs right past you.', 'Bir adam bir çantayı kapıp tam yanından koşarak geçiyor.'],
    text: ['The owner is shouting. You have about a second to decide.', 'Çantanın sahibi bağırıyor. Karar vermek için aşağı yukarı bir saniyen var.'],
    options: [
      { id: 'chase', label: ['Chase him', 'Peşinden koş'], roll: { p: (c) => Math.min(0.85, 0.2 + c.p.stats.health / 200), win: { stats: { happiness: 6, health: -1 }, result: ['You caught him at the corner and sat on him until the police came. The local paper called you "a passer-by". You will take it.', 'Köşede yakalayıp polis gelene kadar üstüne oturdun. Yerel gazete senden "bir vatandaş" diye bahsetti. Kabul.'] }, lose: { stats: { health: -3, happiness: -1 }, result: ['He was faster. You were slower, and then you were on the ground. The bag was found later in a bin, empty.', 'O daha hızlıydı. Sen daha yavaştın, sonra da yerdeydin. Çanta sonra bir çöp kutusunda boş bulundu.'] } } },
      { id: 'police', label: ['Call the police and stay with the owner', 'Polisi ara ve sahibinin yanında kal'], stats: { happiness: 2 }, result: ['You gave a description and a lot of tissues. The owner thanked you for staying, which mattered more than you expected.', 'Bir eşkâl ve bolca mendil verdin. Sahibi yanında kaldığın için teşekkür etti; bu beklediğinden daha önemliydi.'] },
    ],
  }),
  ev({
    id: 'copyright',
    category: 'random',
    ages: [13, 50],
    once: true,
    title: ['Your video was taken down for copyright.', 'Videon telif hakkı yüzünden kaldırıldı.'],
    text: ['Twelve seconds of a song playing in a café behind you. A company in another country owns those twelve seconds.', 'Arkanda bir kafede çalan bir şarkının on iki saniyesi. O on iki saniyenin sahibi başka bir ülkedeki bir şirket.'],
    options: [
      { id: 'dispute', label: ['Dispute it', 'İtiraz et'], stats: { smarts: 1 }, roll: { p: 0.45, win: { stats: { happiness: 3 }, result: ['Claim released. Your video is back, with the café music and all.', 'Talep geri çekildi. Videon geri geldi; kafe müziği dahil.'] }, lose: { stats: { happiness: -2 }, result: ['Dispute rejected by what was clearly a robot. You re-uploaded it with the sound off and subtitles.', 'İtirazın, belli ki bir robot tarafından reddedildi. Sesi kapatıp altyazıyla yeniden yükledin.'] } } },
      { id: 'accept', label: ['Mute it and move on', 'Sesi kapat ve geç'], result: ['Muted. It is now a silent film about a coffee. Arguably better.', 'Ses kapatıldı. Artık bir kahve hakkında sessiz bir film. Tartışmalı ama daha iyi.'] },
    ],
  }),
  ev({
    id: 'class_action',
    category: 'money',
    ages: [25, 95],
    once: true,
    title: ['A cheque from a class action you forgot you joined.', 'Katıldığını unuttuğun bir toplu davadan bir çek.'],
    text: ['Years ago a phone company overcharged half the country. Your share has finally arrived.', 'Yıllar önce bir telefon şirketi ülkenin yarısına fazla fatura kesmişti. Payın sonunda geldi.'],
    options: [
      { id: 'cash', label: ['Cash it', 'Bozdur'], usd: 60, stats: { happiness: 2 }, result: ['Not life-changing, but it bought a very good dinner, and justice tasted fine.', 'Hayatını değiştirmedi ama çok güzel bir akşam yemeğine yetti; adaletin tadı fena değildi.'] },
      { id: 'give', label: ['Give it to a legal aid charity', 'Adli yardım yapan bir derneğe bağışla'], stats: { happiness: 3 }, result: ['You gave it to people who help others sue. It felt neat, like a circle closing.', 'Başkalarının hakkını aramasına yardım eden insanlara bağışladın. Bir çemberin kapanması gibi, derli toplu hissettirdi.'] },
    ],
  }),
  ev({
    id: 'audit',
    category: 'money',
    ages: [25, 70],
    once: true,
    when: employed,
    title: ['A letter from the tax office: an audit.', 'Vergi dairesinden bir mektup: inceleme.'],
    text: ['They would like to see every receipt from the last three years. You have a shoebox.', 'Son üç yılın bütün fişlerini görmek istiyorlar. Sende bir ayakkabı kutusu var.'],
    options: [
      { id: 'self', label: ['Sort the shoebox yourself', 'Ayakkabı kutusunu kendin düzenle'], stats: { smarts: 1, happiness: -2 }, roll: { p: smartsOdds(0.4), win: { stats: { happiness: 3 }, result: ['Three weekends of sorting. Everything matched. The inspector seemed almost disappointed.', 'Üç hafta sonu boyunca ayıkladın. Her şey tuttu. Müfettiş neredeyse hayal kırıklığına uğramış gibiydi.'] }, lose: { usd: -600, result: ['One missing receipt from three years ago. A fine, plus interest, plus a lesson.', 'Üç yıl önceden tek bir kayıp fiş. Bir ceza, artı faiz, artı bir ders.'] } } },
      { id: 'accountant', label: ['Hire an accountant', 'Mali müşavir tut'], usd: -400, stats: { happiness: 1 }, result: ['The accountant took the shoebox, sighed once and fixed everything. You will never be without one again.', 'Mali müşavir ayakkabı kutusunu aldı, bir kere iç çekti ve her şeyi düzeltti. Bir daha asla onsuz olmayacaksın.'] },
    ],
  }),
  ev({
    id: 'dog_bite',
    category: 'pets',
    ages: [14, 90],
    once: true,
    when: (c) => hasPet(c, 'dog'),
    title: ['Your dog nipped a jogger.', 'Köpeğin bir koşucuyu ısırdı.'],
    text: ['Not badly. The jogger is more angry than hurt, and is talking about lawyers.', 'Fena değil. Koşucu yaralı olmaktan çok sinirli ve avukatlardan bahsediyor.'],
    options: [
      { id: 'pay', label: ['Apologise and pay for the doctor', 'Özür dile ve doktor masrafını öde'], usd: -250, stats: { happiness: -1 }, result: ['You paid, apologised twice and bought a new lead. The jogger now waves, from a distance.', 'Ödedin, iki kere özür diledin ve yeni bir tasma aldın. Koşucu artık uzaktan el sallıyor.'] },
      { id: 'stand', label: ['Say the jogger startled the dog', 'Koşucunun köpeği ürküttüğünü söyle'], roll: { p: 0.35, win: { result: ['A witness agreed: the jogger had jumped out of a bush. The matter was dropped.', 'Bir tanık doğruladı: koşucu bir çalılığın içinden fırlamış. Mesele kapandı.'] }, lose: { usd: -900, stats: { happiness: -4 }, result: ['The jogger had a lawyer cousin. You paid much more than a doctor\'s bill.', 'Koşucunun avukat bir kuzeni varmış. Bir doktor faturasından çok daha fazlasını ödedin.'] } } },
    ],
  }),
  ev({
    id: 'found_cash',
    category: 'money',
    ages: [18, 90],
    once: true,
    w: 8,
    title: ['A bag on a park bench, stuffed with banknotes.', 'Bir park bankında, içi banknot dolu bir çanta.'],
    text: ['Nobody around. No name, no note. Just a lot of money.', 'Etrafta kimse yok. Ne isim var, ne not. Sadece bir sürü para.'],
    options: [
      { id: 'hand', label: ['Hand it to the police', 'Polise teslim et'], stats: { happiness: 3 }, roll: { p: 0.4, win: { usd: 1500, result: ['Nobody claimed it within the year. The police called: by law, it is yours now. Honesty, with interest.', 'Bir yıl içinde kimse sahip çıkmadı. Polis aradı: yasaya göre artık senin. Dürüstlük, faiziyle birlikte.'] }, lose: { result: ['A man came for it the same day. He said thank you without making eye contact. You decided not to wonder.', 'Aynı gün bir adam gelip aldı. Göz göze gelmeden teşekkür etti. Merak etmemeye karar verdin.'] } } },
      { id: 'keep', label: ['Take it home', 'Eve götür'], roll: { p: 0.8, win: { usd: 1500, stats: { happiness: -1 }, apply: (c) => void petty(c, 5), result: ['You kept it. Every knock on the door for a year made your heart stop.', 'Sende kaldı. Bir yıl boyunca kapı her çaldığında kalbin durdu.'] }, lose: { apply: (c) => cite(c, 'theft'), result: ['There was a camera on the lamp post.', 'Sokak lambasında bir kamera varmış.'] } } },
      { id: 'leave', label: ['Walk away', 'Yürüyüp git'], result: ['You walked away. Some bags are best left on benches.', 'Yürüyüp gittin. Bazı çantalar bankta kalsa daha iyi.'] },
    ],
  }),
  ev({
    id: 'bribe',
    category: 'money',
    ages: [25, 75],
    once: true,
    title: ['Your permit is stuck, and a clerk hints at a "fee".', 'İzin belgen takıldı ve bir memur bir "harç" ima ediyor.'],
    text: ['"It could take a year," he says, "or it could take a week." He leaves the drawer open.', '"Bir yıl da sürebilir," diyor, "bir hafta da." Çekmeceyi açık bırakıyor.'],
    options: [
      { id: 'wait', label: ['Wait the year', 'Bir yıl bekle'], stats: { happiness: -2 }, result: ['It took eleven months. You got the permit and kept your conscience. Both feel thin.', 'On bir ay sürdü. İzni aldın ve vicdanını korudun. İkisi de biraz incelmiş gibi.'] },
      { id: 'pay', label: ['Pay the "fee"', '"Harcı" öde'], usd: -300, roll: { p: 0.85, win: { stats: { happiness: -1 }, result: ['Permit stamped in a week. You did not feel good about it, and you did not stop thinking about it.', 'İzin bir haftada damgalandı. İçin rahat etmedi, aklından da çıkmadı.'] }, lose: { apply: (c) => cite(c, 'bribery'), result: ['The clerk was already under investigation. So, now, are you.', 'Memur zaten soruşturma altındaymış. Artık sen de öylesin.'] } } },
      { id: 'report', label: ['Report him', 'Onu şikâyet et'], roll: { p: 0.55, win: { stats: { happiness: 5 }, result: ['An inspector took it seriously. The clerk was moved, and your permit came through in a fortnight.', 'Bir müfettiş ciddiye aldı. Memurun yeri değişti; izin de iki haftada çıktı.'] }, lose: { stats: { happiness: -3 }, result: ['Your complaint was "noted". Your permit took a year and a half. Coincidence, apparently.', 'Şikâyetin "not edildi". İzin bir buçuk yıl sürdü. Tesadüf, anlaşılan.'] } } },
    ],
  }),
  ev({
    id: 'review_threat',
    category: 'random',
    ages: [18, 80],
    once: true,
    title: ['A restaurant threatens to sue you over a bad review.', 'Bir restoran kötü yorumun yüzünden sana dava açmakla tehdit ediyor.'],
    text: ['You gave them two stars and the word "soggy". Their lawyer has used the word "defamation" six times.', 'İki yıldız ve "pörsümüş" kelimesini vermiştin. Avukatları altı kere "iftira" kelimesini kullanmış.'],
    options: [
      { id: 'delete', label: ['Delete the review', 'Yorumu sil'], stats: { happiness: -2 }, result: ['Deleted. The chips are still soggy. Now only you know.', 'Silindi. Patatesler hâlâ pörsümüş. Artık bunu bir tek sen biliyorsun.'] },
      { id: 'stand', label: ['Stand by every word', 'Her kelimesinin arkasında dur'], roll: { p: 0.85, win: { stats: { happiness: 4 }, result: ['Nothing happened. Then a local news site picked up the story and the review went viral. The restaurant changed its chips.', 'Hiçbir şey olmadı. Sonra yerel bir haber sitesi konuyu duydu ve yorum yayıldı. Restoran patateslerini değiştirdi.'] }, lose: { usd: -500, stats: { happiness: -3 }, result: ['They actually filed. You settled to make it stop, and now you write reviews with a lawyer\'s caution.', 'Gerçekten dava açtılar. Bitsin diye uzlaştın; artık yorumlarını bir avukat temkiniyle yazıyorsun.'] } } },
    ],
  }),
  ev({
    id: 'tree',
    category: 'money',
    ages: [28, 90],
    once: true,
    when: (c) => c.p.home.owned && !peekLegal(c.p)?.suit,
    title: ['The neighbour\'s old tree fell on your roof.', 'Komşunun yaşlı ağacı çatına devrildi.'],
    text: ['You warned them twice, in writing. They say it was "an act of God".', 'İki kere, yazılı olarak uyarmıştın. "Allah\'ın işi" diyorlar.'],
    options: [
      { id: 'talk', label: ['Talk it out over coffee', 'Bir kahve içip konuşun'], roll: { p: 0.5, win: { stats: { happiness: 3 }, result: ['They agreed to pay half. You agreed the tree was beautiful. Peace.', 'Yarısını ödemeyi kabul ettiler. Sen de ağacın çok güzel olduğunu kabul ettin. Barış.'] }, lose: { usd: -800, stats: { happiness: -2 }, result: ['The coffee went cold, the conversation colder. You paid for the roof yourself.', 'Kahve soğudu, sohbet daha da soğudu. Çatıyı kendin ödedin.'] } } },
      {
        id: 'sue',
        label: ['Take them to court, with your letters', 'Mektuplarınla mahkemeye ver'],
        stats: { happiness: -1 },
        apply: (c) => {
          legalOf(c.p).suit = { k: 'tree', usd: 1800, year: c.s.year, lawyer: false };
        },
        result: ['You filed the case with copies of both warnings. The hearing is next year. The neighbours have stopped saying good morning.', 'Her iki uyarının kopyasıyla davayı açtın. Duruşma seneye. Komşular günaydın demeyi bıraktı.'],
      },
    ],
  }),
  ev({
    id: 'sued',
    category: 'money',
    ages: [22, 85],
    once: true,
    w: 8,
    when: (c) => !peekLegal(c.p)?.claim,
    title: ['You are being sued.', 'Sana dava açıldı.'],
    text: ['', ''],
    options: [],
  }),
];

// the "you are being sued" event names the claim, so it is written out in full
const SUED: EventDef = {
  ...EVERYDAY[EVERYDAY.length - 1],
  setup: (c) => {
    const k = CLAIM_KINDS[c.rng.int(0, CLAIM_KINDS.length - 1)];
    c.vars.ck = k;
    c.vars.usd = c.rng.int(CLAIM[k].usd[0], CLAIM[k].usd[1]);
  },
  text: (c) => {
    const k = (String(c.vars.ck) as ClaimKind) in CLAIM ? (String(c.vars.ck) as ClaimKind) : 'invoice';
    return c.t(`${CLAIM[k].en} They want ${c.h.fmt(wage(c, Number(c.vars.usd) || 800))}.`, `${CLAIM[k].tr} ${c.h.fmt(wage(c, Number(c.vars.usd) || 800))} istiyor.`);
  },
  choices: [
    {
      id: 'settle',
      label: (c) => c.t(`Settle for half (${c.h.fmt(wage(c, Math.round((Number(c.vars.usd) || 800) / 2)))})`, `Yarısına uzlaş (${c.h.fmt(wage(c, Math.round((Number(c.vars.usd) || 800) / 2)))})`),
      requires: (c) => c.p.money >= wage(c, Math.round((Number(c.vars.usd) || 800) / 2)),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        c.h.money(-wage(c, Math.round((Number(c.vars.usd) || 800) / 2)));
        c.h.stat('happiness', -2);
        return c.t('You settled. It is not justice, exactly, but it is over.', 'Uzlaştın. Tam olarak adalet sayılmaz ama bitti.');
      },
    },
    {
      id: 'lawyer',
      label: (c) => c.t(`Fight it with a lawyer (${c.h.fmt(lawyerFee(c))})`, `Avukatla savun (${c.h.fmt(lawyerFee(c))})`),
      badge: 'Costs more',
      requires: (c) => c.p.money >= lawyerFee(c),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        c.h.money(-lawyerFee(c));
        legalOf(c.p).claim = { k: String(c.vars.ck) as ClaimKind, usd: Number(c.vars.usd) || 800, year: c.s.year, lawyer: true };
        return c.t('Your lawyer read the claim and smiled in a way you found very reassuring. The hearing is next year.', 'Avukatın dava dilekçesini okudu ve seni çok rahatlatan bir şekilde gülümsedi. Duruşma seneye.');
      },
    },
    {
      id: 'self',
      label: (c) => c.t('Fight it yourself', 'Kendin savun'),
      badge: 'Risky',
      resolve: (c) => {
        legalOf(c.p).claim = { k: String(c.vars.ck) as ClaimKind, usd: Number(c.vars.usd) || 800, year: c.s.year, lawyer: false };
        c.h.stat('smarts', 1);
        return c.t('You bought a book called "Your Day in Court" and read it twice. The hearing is next year.', '"Mahkemede Kendini Savunmak" diye bir kitap aldın ve iki kere okudun. Duruşma seneye.');
      },
    },
  ],
};
EVERYDAY[EVERYDAY.length - 1] = SUED;

// ------------------------------------------------------------------ your own lawsuit (activity) and both verdicts

const due = (x: { year: number } | undefined, c: Ctx) => !!x && x.year < c.s.year;

/** Dropping a case you meant to bring (no RNG call: rotated per family). */
const LET_GO: Pair[] = [
  ['You let it go. Your blood pressure thanks you.', 'Vazgeçtin. Tansiyonun teşekkür ediyor.'],
  ['You drafted an angry letter, read it out loud once, and deleted it. That was enough.', 'Öfkeli bir mektup taslağı yazdın, bir kez yüksek sesle okudun ve sildin. Bu kadarı yetti.'],
  ['You decided the money was not worth a year of thinking about them. You were right.', 'O paranın, onları bir yıl boyunca düşünmeye değmeyeceğine karar verdin. Haklıydın.'],
  ['A friend talked you out of it over tea. You paid for the tea. Cheaper than court.', 'Bir arkadaşın bir çay içimi sürede seni vazgeçirdi. Çayı sen ısmarladın. Mahkemeden ucuz.'],
  ['You let it go, and told the story at dinner instead. It got a better reaction than any verdict would have.', 'Vazgeçtin ve onun yerine hikâyeyi yemekte anlattın. Hiçbir karar bu kadar ilgi görmezdi.'],
  ['You slept on it, and in the morning it seemed smaller. You left it there.', 'Üstüne bir gece uyudun; sabah daha küçük göründü. Orada bıraktın.'],
  ['You looked at the court fees, then at your calendar, and decided life was short.', 'Önce mahkeme harçlarına, sonra takvimine baktın ve hayatın kısa olduğuna karar verdin.'],
  ['You wrote them a short, polite message instead. They never answered. You felt better anyway.', 'Onun yerine kısa, kibar bir mesaj yazdın. Hiç cevap vermediler. Yine de rahatladın.'],
  ['You let it go and spent the fee on something nice. Much nicer than a courtroom.', 'Vazgeçtin ve harç parasını güzel bir şeye harcadın. Bir mahkeme salonundan çok daha güzel.'],
];

const SUE_WON: ((a: { amt: string }) => Pair)[] = [
  ({ amt }) => [`You won. The judge ordered them to pay ${amt}. You walked out into the sunshine like a film ending.`, `Kazandın. Hâkim ${amt} ödemelerine hükmetti. Güneşe bir film sonu gibi çıktın.`],
  ({ amt }) => [`The judge listened for ten minutes and ruled for you: ${amt}. You tried very hard not to smile.`, `Hâkim on dakika dinledi ve senin lehine karar verdi: ${amt}. Gülümsememek için çok uğraştın.`],
  ({ amt }) => [`You won ${amt}. The other side did not look at you once, which was its own kind of victory.`, `${amt} kazandın. Karşı taraf sana bir kere bile bakmadı; bu da ayrı bir zaferdi.`],
  ({ amt }) => [`Case won, ${amt} awarded. You kept the court papers in a folder you will never need to open again.`, `Dava kazanıldı, ${amt} hükmedildi. Mahkeme kâğıtlarını bir daha hiç açman gerekmeyecek bir dosyada sakladın.`],
  ({ amt }) => [`The judge called your evidence "admirably organised" and gave you ${amt}. You framed neither, but you thought about it.`, `Hâkim delillerine "takdire değer biçimde düzenli" dedi ve sana ${amt} verdi. İkisini de çerçeveletmedin ama düşündün.`],
  ({ amt }) => [`You won. ${amt}, and a long lunch afterwards to celebrate with whoever had listened to you complain all year.`, `Kazandın. ${amt} ve bütün yıl şikâyetlerini dinleyen kim varsa onunla kutlama için uzun bir öğle yemeği.`],
];

const SUE_LOST: Pair[] = [
  ['You lost, and paid the other side\'s costs. The judge said your case was "understandable but unproven", which you will be quoting bitterly for years.', 'Kaybettin ve karşı tarafın masraflarını ödedin. Hâkim davanın "anlaşılır ama kanıtlanmamış" olduğunu söyledi; bunu yıllarca acı acı tekrarlayacaksın.'],
  ['You lost, and the costs came out of your pocket. The other side shook your hand on the steps, which was worse.', 'Kaybettin ve masraflar senin cebinden çıktı. Karşı taraf merdivenlerde elini sıktı; bu daha da kötüydü.'],
  ['The judge was sympathetic and ruled against you anyway. You paid the costs and went home to be angry in private.', 'Hâkim anlayışlıydı ama yine de aleyhine karar verdi. Masrafları ödedin ve öfkeni evde, yalnız başına yaşamak için eve döndün.'],
  ['Lost, on a technicality you still do not understand. You paid the costs and read the law for a week out of spite.', 'Hâlâ anlamadığın bir usul hatası yüzünden kaybettin. Masrafları ödedin ve inadına bir hafta kanun okudun.'],
  ['You lost. Your best piece of evidence turned out to prove the opposite. You paid the costs and laughed, eventually.', 'Kaybettin. En güçlü delilin tam tersini kanıtladı. Masrafları ödedin ve sonunda güldün de.'],
  ['The case went against you in under fifteen minutes. You paid the costs and swore off courts for good.', 'Dava on beş dakikadan kısa sürede aleyhine sonuçlandı. Masrafları ödedin ve mahkemelere tövbe ettin.'],
];
const DEF_WON: Pair[] = [
  ['Case dismissed. You owe nothing. You called everyone you know, twice.', 'Dava düştü. Hiçbir şey ödemiyorsun. Tanıdığın herkesi iki kere aradın.'],
  ['The judge threw the case out before lunch. You owe nothing, and you bought yourself a very good lunch.', 'Hâkim davayı öğleden önce reddetti. Hiçbir şey ödemiyorsun; kendine çok güzel bir öğle yemeği ısmarladın.'],
  ['Dismissed. The other side did not even turn up. You had ironed a shirt for nothing, and you did not mind.', 'Dava düştü. Karşı taraf gelmedi bile. Boşuna gömlek ütülemiştin ve hiç umursamadın.'],
  ['You won. You walked out owing nothing and slept better that night than you had all year.', 'Kazandın. Hiçbir borcun olmadan çıktın ve o gece bütün yıldan daha iyi uyudun.'],
  ['Case dismissed for lack of evidence. You owe nothing. You kept the verdict in your wallet for a month.', 'Dava delil yetersizliğinden düştü. Hiçbir şey ödemiyorsun. Kararı bir ay cüzdanında taşıdın.'],
];
const DEF_LOST: ((a: { amt: string }) => Pair)[] = [
  ({ amt }) => [`You lost and must pay ${amt}. You paid it, and then you went for a very long walk.`, `Kaybettin ve ${amt} ödemen gerekiyor. Ödedin, sonra çok uzun bir yürüyüşe çıktın.`],
  ({ amt }) => [`The judge ruled against you: ${amt}. You paid it in instalments and remembered every one.`, `Hâkim aleyhine karar verdi: ${amt}. Taksit taksit ödedin ve her birini hatırladın.`],
  ({ amt }) => [`You lost: ${amt}. The court clerk said "these things happen". You said a few things too.`, `Kaybettin: ${amt}. Mahkeme kâtibi "böyle şeyler olur" dedi. Sen de birkaç şey söyledin.`],
  ({ amt }) => [`${amt}, payable within the month. You paid on the last possible day, out of principle.`, `${amt}, bir ay içinde ödenecek. İlke gereği son gün ödedin.`],
  ({ amt }) => [`You lost and paid ${amt}. Afterwards you sat on a bench outside the court for an hour, just breathing.`, `Kaybettin ve ${amt} ödedin. Sonra mahkemenin önündeki bir bankta bir saat oturup sadece nefes aldın.`],
];

const SUE: EventDef = {
  id: 'lg.sue',
  category: 'money',
  minAge: 18,
  scheduled: true, // opened by the activity
  setup: (c) => {
    const drawn = SUIT_KINDS[c.rng.int(0, SUIT_KINDS.length - 1)];
    // a home owner has no landlord to sue (continuity scan: "owns the flat"); the same draw becomes a repair dispute
    const k: SuitKind = drawn === 'deposit' && c.p.home.owned ? 'repair' : drawn;
    c.vars.sk = k;
    c.vars.usd = c.rng.int(SUIT[k].usd[0], SUIT[k].usd[1]);
  },
  title: (c) => c.t('Take someone to court', 'Birini mahkemeye ver'),
  text: (c) => {
    const k = (String(c.vars.sk) as SuitKind) in SUIT ? (String(c.vars.sk) as SuitKind) : 'deposit';
    return c.t(`The one that still makes your blood boil: ${SUIT[k].en}. They owe you about ${c.h.fmt(wage(c, Number(c.vars.usd)))}.`, `Hâlâ kanını kaynatan: ${SUIT[k].tr}. Sana aşağı yukarı ${c.h.fmt(wage(c, Number(c.vars.usd)))} borçlu.`);
  },
  choices: [
    {
      id: 'self',
      label: (c) => c.t(`File in small claims yourself (${c.h.fmt(wage(c, FILING_USD))} fee)`, `Küçük davalar mahkemesine kendin başvur (harç ${c.h.fmt(wage(c, FILING_USD))})`),
      requires: (c) => c.p.money >= wage(c, FILING_USD),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        c.h.money(-wage(c, FILING_USD));
        legalOf(c.p).suit = { k: String(c.vars.sk) as SuitKind, usd: Number(c.vars.usd), year: c.s.year, lawyer: false };
        return rotate(c, 'lg.sue.self', SUE_FILED, c.s.year);
      },
    },
    {
      id: 'lawyer',
      label: (c) => c.t(`Hire a lawyer (${c.h.fmt(lawyerFee(c) + wage(c, FILING_USD))} with the fee)`, `Avukat tut (harçla ${c.h.fmt(lawyerFee(c) + wage(c, FILING_USD))})`),
      badge: 'Costs more',
      requires: (c) => c.p.money >= lawyerFee(c) + wage(c, FILING_USD),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        c.h.money(-lawyerFee(c) - wage(c, FILING_USD));
        legalOf(c.p).suit = { k: String(c.vars.sk) as SuitKind, usd: Number(c.vars.usd), year: c.s.year, lawyer: true };
        return rotate(c, 'lg.sue.lawyer', SUE_LAWYER, c.s.year);
      },
    },
    {
      id: 'drop',
      label: (c) => c.t('Let it go after all', 'Vazgeç'),
      resolve: (c) => {
        c.h.stat('happiness', 1);
        return rotate(c, 'lg.sue.drop', LET_GO, c.s.year);
      },
    },
  ],
};

const VERDICT: EventDef = {
  id: 'lg.verdict',
  category: 'money',
  minAge: 18,
  cooldown: 0,
  maxPerLife: 40,
  scheduled: true, // a court date: legalSchedule opens it the year after the filing
  setup: (c) => {
    // a court date can be deferred a year by a bigger moment: read the case as it stands when it opens
    const s = legalOf(c.p).suit;
    c.h.flag('been_in_court'); // playtest round 3: a later criminal court date no longer says "your first time"
    const odds = sueOdds(c.p.stats.smarts, !!s?.lawyer);
    c.vars.won = c.rng.chance(odds) ? 1 : 0;
  },
  title: (c) => c.t('Your day in court.', 'Duruşma günü.'),
  text: (c) => {
    const s = peekLegal(c.p)?.suit;
    const k = s && s.k in SUIT ? s.k : 'deposit';
    return c.t(`Your case against ${SUIT[k].en} is heard today.`, `${cap1(SUIT[k].tr)} aleyhine açtığın dava bugün görülüyor.`);
  },
  choices: [
    {
      id: 'hear',
      label: (c) => c.t('Hear the verdict', 'Kararı dinle'),
      resolve: (c) => {
        const l = legalOf(c.p);
        const s = l.suit;
        l.suit = undefined;
        if (!s) return c.t('The case was closed.', 'Dava kapandı.');
        if (Number(c.vars.won)) {
          l.wins = (l.wins ?? 0) + 1;
          c.h.money(wage(c, s.usd));
          c.h.stat('happiness', 6);
          return rotateWith(c, 'lg.verdict.won', SUE_WON, { amt: c.h.fmt(wage(c, s.usd)) }, c.s.year);
        }
        l.losses = (l.losses ?? 0) + 1;
        c.h.money(-wage(c, COSTS_USD));
        c.h.stat('happiness', -5);
        return rotate(c, 'lg.verdict.lost', SUE_LOST, c.s.year);
      },
    },
  ],
};

const DEFENCE: EventDef = {
  id: 'lg.defence',
  category: 'money',
  minAge: 18,
  cooldown: 0,
  maxPerLife: 40,
  scheduled: true, // a court date: legalSchedule opens it the year after the filing
  setup: (c) => {
    const s = legalOf(c.p).claim;
    c.h.flag('been_in_court');
    const odds = defenceOdds(c.p.stats.smarts, !!s?.lawyer);
    c.vars.won = c.rng.chance(odds) ? 1 : 0;
  },
  title: (c) => c.t('The hearing: the case against you.', 'Duruşma: sana açılan dava.'),
  text: (c) => c.t('You wear your best clothes and sit very straight.', 'En güzel kıyafetlerini giydin ve dimdik oturuyorsun.'),
  choices: [
    {
      id: 'hear',
      label: (c) => c.t('Hear the verdict', 'Kararı dinle'),
      resolve: (c) => {
        const l = legalOf(c.p);
        const s = l.claim;
        l.claim = undefined;
        if (!s) return c.t('The case was closed.', 'Dava kapandı.');
        if (Number(c.vars.won)) {
          l.wins = (l.wins ?? 0) + 1;
          c.h.stat('happiness', 6);
          return rotate(c, 'lg.defence.won', DEF_WON, c.s.year);
        }
        l.losses = (l.losses ?? 0) + 1;
        c.h.money(-wage(c, s.usd));
        c.h.stat('happiness', -6);
        return rotateWith(c, 'lg.defence.lost', DEF_LOST, { amt: c.h.fmt(wage(c, s.usd)) }, c.s.year);
      },
    },
  ],
};

/** Capitalises the first letter of a Turkish phrase. */
const cap1 = (s: string) => (s ? (s[0] === 'i' ? 'İ' : s[0].toLocaleUpperCase('tr')) + s.slice(1) : s);

// ------------------------------------------------------------------ light crime (street)

const DINE_OK: Pair[] = [
  ['Three courses and a dash for the door. Your heart was louder than the restaurant.', 'Üç çeşit yemek ve kapıya bir koşu. Kalbin restorandan daha gürültülüydü.'],
  ['You ordered dessert to look innocent, then left through the toilets. Dessert was excellent.', 'Masum görünmek için tatlı söyledin, sonra tuvaletlerin oradan çıktın. Tatlı harikaydı.'],
  ['You walked out slowly, as if you had paid. Nobody stopped you. You felt sick all evening anyway.', 'Ödemiş gibi ağır ağır çıktın. Kimse durdurmadı. Yine de bütün akşam midende bir ağırlık vardı.'],
  ['You said you were going out for a cigarette. You do not smoke. You did not come back.', 'Sigara içmeye çıkıyorum dedin. Sigara içmiyorsun. Geri dönmedin.'],
  ['The waiter was busy with a birthday table. You were three streets away before the candles were out.', 'Garson bir doğum günü masasıyla uğraşıyordu. Mumlar sönmeden sen üç sokak ötedeydin.'],
  ['A big group, a confusing bill and everyone left in different directions. You are not sure anyone paid. You are sure you did not.', 'Kalabalık bir grup, karışık bir hesap ve herkes başka bir yöne dağıldı. Kimin ödediğinden emin değilsin. Senin ödemediğinden eminsin.'],
  ['You ran for the bus with a napkin still tucked into your collar. Nobody chased you. You felt chased all week.', 'Yakanda hâlâ peçeteyle otobüse koştun. Kimse kovalamadı. Bütün hafta kovalanıyormuş gibi hissettin.'],
  ['You complained loudly about a hair in the soup, and while they fetched the manager you fetched your coat.', 'Çorbada saç var diye yüksek sesle şikâyet ettin; onlar müdürü çağırırken sen de montunu aldın.'],
  ['You paid for the drinks and not for the food, which felt like half an honest evening.', 'İçecekleri ödedin, yemeği ödemedin; yarı dürüst bir akşam gibi geldi.'],
  ['A crowded terrace, a waiter with too many tables, and a gap in the hedge. You used all three.', 'Kalabalık bir teras, fazla masaya bakan bir garson ve çitte bir boşluk. Üçünü de kullandın.'],
  ['You left a note saying "back in five minutes". It has been considerably longer.', '"Beş dakikaya dönerim" diye not bıraktın. Epey daha uzun sürdü.'],
  ['You pretended to take a phone call and walked out still talking. Nobody follows a person on the phone.', 'Telefonla konuşuyormuş gibi yapıp konuşa konuşa çıktın. Telefondaki birinin peşinden kimse gitmez.'],
  ['A fancy place, a full meal, and the long way home through three side streets. You will never eat there again, sadly.', 'Şık bir yer, dolu dolu bir yemek ve üç ara sokaktan geçen uzun bir eve dönüş. Ne yazık ki orada bir daha yiyemezsin.'],
  ['The card machine was broken. "I\'ll get cash," you said. You did not get cash.', 'Kart makinesi bozuktu. "Nakit çekip geliyorum," dedin. Nakit çekmedin.'],
  ['You got away with it and then left a generous tip at the next place, out of guilt.', 'Paçayı kurtardın, sonra suçluluktan bir sonraki yerde cömert bir bahşiş bıraktın.'],
];
const SCALP_WIN: Pair[] = [
  ['You sold four tickets outside the stadium for double. A man in a scarf bought two and hugged you.', 'Stadyumun önünde dört bileti iki katına sattın. Atkılı bir adam ikisini aldı ve sana sarıldı.'],
  ['The concert sold out in minutes. You had six tickets. You now have a profit and no friends who like that band.', 'Konser biletleri dakikalar içinde tükendi. Sende altı tane vardı. Artık bir kârın var ve o grubu seven hiç arkadaşın yok.'],
  ['The match was a derby. You could have charged triple. You charged double and still felt like a pirate.', 'Maç bir derbiydi. Üç katını isteyebilirdin. İki katını istedin ve yine de korsan gibi hissettin.'],
  ['A nervous teenager paid you in coins and small notes for two tickets. You almost gave them a discount. Almost.', 'Gergin bir genç iki bilet için sana bozuk para ve küçük banknotlarla ödedi. Neredeyse indirim yapacaktın. Neredeyse.'],
  ['You sold the tickets in ten minutes and spent the profit on the best seat for the next show. Business is circular.', 'Biletleri on dakikada sattın ve kârı bir sonraki gösterinin en iyi koltuğuna harcadın. İş dediğin bir döngü.'],
  ['A father with two children in team shirts paid whatever you asked. You charged him less than you meant to.', 'Takım formalı iki çocuğu olan bir baba ne istersen vermeye hazırdı. Ona niyet ettiğinden az fiyat söyledin.'],
  ['You sold the last ticket two minutes before kick-off for three times the price. Your hands were shaking.', 'Son bileti maçın başlamasına iki dakika kala üç katına sattın. Ellerin titriyordu.'],
  ['A group of students pooled their coins for your tickets. You made money and felt like a cheat.', 'Bir grup öğrenci biletlerin için bozukluklarını birleştirdi. Para kazandın ve kendini dolandırıcı gibi hissettin.'],
  ['You stood by the right exit of the metro, said very little and sold everything in a quarter of an hour.', 'Metronun doğru çıkışında durdun, pek az konuştun ve çeyrek saatte hepsini sattın.'],
  ['A tourist paid in a foreign currency. You checked the rate later and grinned all evening.', 'Bir turist yabancı parayla ödedi. Sonra kuru kontrol ettin ve bütün akşam sırıttın.'],
  ['You sold the tickets online in the car park. Easy money, and an uneasy evening.', 'Biletleri otoparkta internetten sattın. Kolay para, huzursuz bir akşam.'],
];
const SCALP_LOSE: Pair[] = [
  ['The band cancelled. You are holding six tickets to nothing.', 'Grup konseri iptal etti. Elinde hiçbir şeye ait altı bilet var.'],
  ['It rained, nobody came, and you sold the tickets for less than you paid.', 'Yağmur yağdı, kimse gelmedi; biletleri aldığından ucuza sattın.'],
  ['A steward watched you for twenty minutes and then stood right next to you. You sold nothing and went home.', 'Bir görevli seni yirmi dakika izledi, sonra tam yanında durdu. Hiçbir şey satamadın ve eve döndün.'],
  ['The tickets were fakes. You had bought them from someone who also stood outside a stadium. Lesson learned.', 'Biletler sahteydi. Onları da bir stadyumun önünde duran birinden almıştın. Ders alındı.'],
  ['Everyone outside was selling. Nobody was buying. You went in and watched the match yourself, alone, with five empty seats.', 'Dışarıda herkes satıyordu, kimse almıyordu. İçeri girip maçı kendin izledin; yalnız, yanında beş boş koltukla.'],
  ['You priced them too high, then too low, then gave the last two away to a crying fan.', 'Önce çok pahalı, sonra çok ucuz fiyat söyledin, son ikisini de ağlayan bir hayrana verdin.'],
  ['The match was moved to another day. Half your buyers wanted their money back. You gave it.', 'Maç başka bir güne alındı. Alıcılarının yarısı parasını geri istedi. Verdin.'],
  ['A real ticket office opened a second window outside. Your prices made no sense any more.', 'Gerçek gişe dışarıda ikinci bir pencere açtı. Senin fiyatlarının artık hiçbir anlamı kalmadı.'],
  ['You dropped two tickets in the crowd. Somebody enjoyed the show for free.', 'Kalabalıkta iki bilet düşürdün. Biri gösteriyi bedavaya izledi.'],
];
const CASH_OK: Pair[] = [
  ['A weekend of painting someone\'s flat, paid in an envelope. No receipt, no questions.', 'Birinin evini boyadığın bir hafta sonu, parası zarfla. Ne fiş var ne soru.'],
  ['You helped a friend of a friend move house for cash. Your back paid tax, even if you did not.', 'Bir arkadaşının arkadaşının taşınmasına nakit karşılığı yardım ettin. Sen vergi ödemedin ama belin ödedi.'],
  ['Two days at a wedding as a waiter, cash in hand. You also ate very well.', 'Bir düğünde iki gün garsonluk, elden nakit. Bir de çok iyi yemek yedin.'],
  ['You fixed a neighbour\'s fence over two Saturdays. Cash, a cold drink and a lot of advice you did not ask for.', 'İki cumartesi boyunca bir komşunun çitini tamir ettin. Nakit, soğuk bir içecek ve istemediğin bolca tavsiye.'],
  ['A week of night shifts loading a warehouse. Cash in an envelope and a new respect for forklifts.', 'Bir depoda bir hafta gece yükleme. Zarfta nakit ve forkliftlere yeni bir saygı.'],
  ['You cleaned out an old man\'s garage. He paid in cash and insisted you take a box of records too.', 'Yaşlı bir adamın garajını boşalttın. Nakit ödedi ve bir kutu plağı da almanda ısrar etti.'],
  ['Gardening for a family who were away on holiday. You got paid, and you got very attached to their tomatoes.', 'Tatildeki bir ailenin bahçesine baktın. Parası ödendi; sen de domateslerine fazlasıyla bağlandın.'],
  ['You carried crates at the market from five in the morning. Cash at noon, and you slept until evening.', 'Pazarda sabah beşten kasa taşıdın. Öğlen nakit para, akşama kadar uyku.'],
  ['You tiled a bathroom for a friend\'s uncle. The lines are not perfectly straight. He paid anyway and called you an artist.', 'Bir arkadaşın amcasının banyosunu fayansladın. Derzler tam düz değil. Yine de ödedi ve sana sanatçı dedi.'],
  ['A weekend of washing up in a busy restaurant, cash at the back door. Your hands smelled of lemon for days.', 'Kalabalık bir restoranda bir hafta sonu bulaşık yıkadın; para arka kapıda, elden. Ellerin günlerce limon koktu.'],
  ['You handed out leaflets in the rain for two days. Cash, and a cold you did not get paid for.', 'İki gün yağmurda el ilanı dağıttın. Nakit para, bir de karşılığını almadığın bir nezle.'],
  ['You drove a van for a man who asked no questions and expected none. You took the money and did not ask.', 'Soru sormayan ve soru beklemeyen bir adam için kamyonet sürdün. Parayı aldın ve sormadın.'],
  ['You babysat three children for a whole weekend. Cash, and a new respect for every parent you know.', 'Bütün hafta sonu üç çocuğa baktın. Nakit para, bir de tanıdığın her ebeveyne yeni bir saygı.'],
  ['You helped a shop clear out its stockroom. Cash and a bag of things they could not sell.', 'Bir dükkânın deposunu boşaltmasına yardım ettin. Nakit para ve satamadıkları şeylerle dolu bir torba.'],
  ['Two days picking fruit on a farm outside town. Cash, sunburn, and the best peach of your life.', 'Şehir dışındaki bir çiftlikte iki gün meyve topladın. Nakit para, güneş yanığı ve hayatının en güzel şeftalisi.'],
  ['You put up shelves in a café in exchange for cash and free coffee for a month.', 'Bir kafeye raf taktın; karşılığında nakit para ve bir ay bedava kahve.'],
];

const WILL_UPDATE: Pair[] = [
  ['You updated your will. One cousin is out, one charity is in. You told nobody.', 'Vasiyetini güncelledin. Bir kuzen çıktı, bir dernek girdi. Kimseye söylemedin.'],
  ['You updated your will to mention the grandchildren by name. The notary said it was the nicest will he had read all week.', 'Vasiyetine torunları tek tek adlarıyla yazdırdın. Noter, bu hafta okuduğu en güzel vasiyet olduğunu söyledi.'],
  ['A new will: the good china goes to whoever actually uses it. You expect an argument, and you will not be there for it.', 'Yeni bir vasiyet: güzel porselenler, gerçekten kullanacak olana. Bir tartışma bekliyorsun ve o tartışmada olmayacaksın.'],
  ['You read your old will and laughed at who you were five years ago. Then you rewrote most of it.', 'Eski vasiyetini okudun ve beş yıl önceki hâline güldün. Sonra çoğunu yeniden yazdın.'],
  ['You added one line to your will: "Be kind to each other." The notary charged for the whole page anyway.', 'Vasiyetine tek bir satır ekledin: "Birbirinize iyi davranın." Noter yine de bütün sayfanın parasını aldı.'],
];

export const legalActivities: ActivityDef[] = [
  {
    id: 'lg_will',
    label: (c) => (peekLegal(c.p)?.will ? c.t('Update your will', 'Vasiyetini güncelle') : c.t('Write a will', 'Vasiyet yaz')),
    description: (c) => c.t('Say who gets what, while you can', 'Kime ne kalacağını, elin ermişken söyle'),
    group: 'Money',
    minAge: 25,
    available: (c) => free(c) && c.p.money >= wage(c, 250) && c.s.year - (peekLegal(c.p)?.will ?? -99) >= 5,
    lockReason: locks((c) => c.s.year - (peekLegal(c.p)?.will ?? -99) < 5 && inYears(c, 5 - (c.s.year - (peekLegal(c.p)?.will ?? 0)))),
    run: (c) => {
      const l = legalOf(c.p);
      const first = !l.will;
      l.will = c.s.year;
      c.h.money(-wage(c, 250));
      c.h.stat('happiness', 2);
      if (first) {
        c.s.dynasty.legacyScore += 3;
        return c.t('A notary, a pen that cost more than your shoes, and a will. It felt strangely good to be prepared.', 'Bir noter, ayakkabılarından pahalı bir kalem ve bir vasiyet. Hazırlıklı olmak tuhaf bir şekilde iyi hissettirdi.');
      }
      // playtest round 2 (#18): one line every five years, three or four times a life
      // playtest round 3: "the grandchildren by name" without a grandchild
      return say(c, 'lg_will', c.h.relatives('child').some((r) => (r.person.childIds?.length ?? 0) > 0 || (r.person.kids ?? 0) > 0) ? WILL_UPDATE : WILL_UPDATE.filter((x) => !x[0].includes('grandchildren')));
    },
  },
  {
    id: 'lg_sue',
    label: (c) => c.t('Take someone to court', 'Birini mahkemeye ver'),
    description: (c) => c.t('Small claims, big feelings', 'Küçük davalar, büyük duygular'),
    group: 'Money',
    minAge: 18,
    // once every few years: the same landlord and the same blood-boiling line every year was the loop (#15)
    available: (c) => free(c) && !peekLegal(c.p)?.suit && c.s.year - (c.p.flags.lg_sued ?? -99) >= SUE_COOLDOWN,
    // playtest round 3 (Y7): say why, instead of "Not right now"
    lockReason: (c) => (peekLegal(c.p)?.suit ? c.t('A case is already open', 'Zaten açık bir davan var') : c.s.year - (c.p.flags.lg_sued ?? -99) < SUE_COOLDOWN ? inYears(c, SUE_COOLDOWN - (c.s.year - (c.p.flags.lg_sued ?? 0))) : c.t('Not in prison', 'Hapisteyken olmaz')),
    run: (c) => {
      c.p.flags.lg_sued = c.s.year;
      return { event: 'lg.sue' };
    },
  },
  {
    id: 'st_dine_dash',
    label: (c) => c.t('Dine and dash', 'Yemeği ye, hesabı ödemeden kaç'),
    description: (c) => c.t('A free meal, if you are fast', 'Hızlıysan bedava yemek'),
    group: 'Street',
    minAge: 15,
    maxAge: 70,
    available: free,
    run: (c) => {
      streetAct(c);
      const roll = c.rng.next();
      if (roll < 0.6) {
        c.h.stat('happiness', 1);
        if (c.age >= 18) petty(c, 2);
        return say(c, 'st_dine_dash', DINE_OK);
      }
      if (roll < 0.85) {
        c.h.money(-wage(c, 60));
        c.h.stat('happiness', -3);
        return rotate(c, 'st.dine.caught', DINE_CAUGHT, c.s.year);
      }
      if (c.age < 18) {
        c.h.stat('happiness', -5);
        juvenile(c);
        return c.t('The owner called your parents. You washed dishes there every Saturday for a month.', 'Dükkân sahibi aileni aradı. Bir ay boyunca her cumartesi orada bulaşık yıkadın.');
      }
      return c.t('The owner knew someone at the station. ', 'Dükkân sahibinin karakolda tanıdığı varmış. ') + cite(c, 'theft');
    },
  },
  {
    id: 'st_fake_id',
    label: (c) => c.t('Get a fake ID', 'Sahte kimlik edin'),
    description: (c) => c.t('Older on paper', 'Kâğıt üstünde daha büyük'),
    group: 'Street',
    minAge: 15,
    maxAge: 17,
    available: (c) => free(c) && !c.h.has('lg_fake_id'),
    lockReason: because('You have had one already', 'Bir kez edindin zaten'),
    run: (c) => {
      streetAct(c);
      c.h.flag('lg_fake_id');
      if (c.rng.chance(0.55)) {
        c.h.money(-wage(c, 40));
        c.h.stat('happiness', 4);
        return c.t('It said you were twenty-one and from a town you had never heard of. It worked exactly once.', 'Üstünde yirmi bir yaşında olduğun ve adını hiç duymadığın bir kasabadan geldiğin yazıyordu. Tam bir kere işe yaradı.');
      }
      c.h.money(-wage(c, 40));
      c.h.stat('happiness', -4);
      return c.t('The bouncer looked at it, then at you, then cut it in half. Someone told your parents by morning.', 'Kapıdaki görevli önce kimliğe, sonra sana baktı, sonra ikiye kesti. Sabaha ailenin haberi olmuştu.');
    },
  },
  {
    id: 'st_scalp',
    label: (c) => c.t('Resell concert tickets', 'Konser biletlerini karaborsaya sat'),
    description: (c) => c.t('Buy low, sell outside', 'Ucuza al, kapıda sat'),
    group: 'Street',
    minAge: 16,
    maxAge: 60,
    available: (c) => free(c) && c.p.money >= wage(c, 200),
    run: (c) => {
      const roll = c.rng.next();
      if (roll < 0.6) {
        c.h.money(earn(c, 180));
        return say(c, 'st_scalp', SCALP_WIN);
      }
      if (roll < 0.88) {
        c.h.money(-wage(c, 120));
        c.h.stat('happiness', -2);
        return say(c, 'st_scalp.lose', SCALP_LOSE);
      }
      c.h.money(-wage(c, 250));
      c.h.stat('happiness', -3);
      return rotate(c, 'st.scalp.caught', SCALP_CAUGHT, c.s.year);
    },
  },
  {
    id: 'st_cash_job',
    label: (c) => c.t('Work a cash-in-hand weekend', 'Bir hafta sonu kayıt dışı çalış'),
    description: (c) => c.t('No receipts, no questions', 'Fiş yok, soru yok'),
    group: 'Street',
    minAge: 16,
    maxAge: 70,
    available: free,
    run: (c) => {
      if (c.rng.chance(0.88)) {
        c.h.money(earn(c, 150));
        c.h.stat('health', -1);
        return say(c, 'st_cash_job', CASH_OK);
      }
      c.h.money(-wage(c, 300));
      c.h.stat('happiness', -3);
      return rotate(c, 'st.cash.caught', CASH_CAUGHT, c.s.year);
    },
  },
];

export const legalEvents: EventDef[] = [...EVERYDAY, SUE, VERDICT, DEFENCE];

/** Base pack schedule: a court date is kept the year after the filing (only takes a slot nobody else wanted). */
export function legalSchedule(c: Ctx, current: string | null): string | null {
  if (current || !free(c)) return current;
  // already pushed back a year by a bigger moment: the engine opens it next
  const deferred = (c.p.ext?.engine as { deferred?: string } | undefined)?.deferred;
  if (deferred === 'lg.verdict' || deferred === 'lg.defence') return current;
  const l = peekLegal(c.p);
  if (due(l?.claim, c)) return 'lg.defence';
  if (due(l?.suit, c)) return 'lg.verdict';
  return current;
}

// repetition batch 6: one-line outcomes that came back most often in a life, now turned per life (no rng draw)
const DINE_CAUGHT: Pair[] = [
  ['The waiter caught you at the door, smiling. You paid, plus a tip you did not choose.', 'Garson seni kapıda gülümseyerek yakaladı. Ödedin, üstüne seçmediğin bir de bahşiş.'],
  ['The manager was standing outside having a smoke. He held the door open for you, back inside.', 'Müdür dışarıda sigara içiyordu. Kapıyı senin için açık tuttu; içeriye doğru.'],
  ['You got as far as the pavement. The waiter was faster, and very polite about it. You paid in full.', 'Kaldırıma kadar gidebildin. Garson daha hızlıydı ve çok kibardı. Hesabın tamamını ödedin.'],
  ['The owner caught your sleeve and said "forgot something?" You paid, red to the ears.', 'Sahibi kolundan tuttu ve "Bir şey mi unuttun?" dedi. Kulaklarına kadar kızararak ödedin.'],
  ['A diner at the next table pointed at you helpfully. You paid, and glared at the diner on the way out.', 'Yan masadaki biri yardımsever bir şekilde seni gösterdi. Ödedin ve çıkarken ona ters ters baktın.'],
  ['You tripped over a chair on the way out. Everyone looked. You went back and paid.', 'Çıkarken bir sandalyeye takıldın. Herkes baktı. Geri dönüp ödedin.'],
  ['The waiter had seen this before and stood by the door with the bill on a little tray. You paid.', 'Garson bunu daha önce de görmüştü; hesap küçük bir tepside, kapının yanında bekliyordu. Ödedin.'],
];

const CASH_CAUGHT: Pair[] = [
  ['An inspector turned up on the second day. You paid a fine instead of being paid.', 'İkinci gün bir müfettiş çıkageldi. Para kazanacağına ceza ödedin.'],
  ['The neighbour reported the noise, and the noise was you. A fine instead of pay.', 'Komşu gürültüyü şikâyet etti; gürültü de sendin. Ücret yerine ceza.'],
  ['The man who hired you vanished without paying. Then a letter came with a fine for the work.', 'Seni çalıştıran adam ödemeden ortadan kayboldu. Sonra iş için ceza yazan bir mektup geldi.'],
  ['Someone took a photo of you on the scaffolding. The photo reached an office. The office sent a fine.', 'Biri iskelede fotoğrafını çekti. Fotoğraf bir daireye ulaştı. Daire de ceza yolladı.'],
  ['An inspector asked for your papers. You had a sandwich. The fine was larger than the sandwich.', 'Bir müfettiş evraklarını istedi. Sende bir sandviç vardı. Ceza sandviçten büyüktü.'],
];

const SCALP_CAUGHT: Pair[] = [
  ['A steward took the tickets and a police officer wrote you a fine. The band played on without you.', 'Bir görevli biletlere el koydu, bir polis de ceza yazdı. Grup sensiz çalmaya devam etti.'],
  ['Plain-clothes police were buying tickets too. Yours. Then they wrote you a fine.', 'Sivil polisler de bilet alıyordu. Seninkileri. Sonra sana ceza yazdılar.'],
  ['A steward recognised you from last time and took the tickets without a word. A fine followed by post.', 'Bir görevli seni geçen seferden tanıdı ve tek kelime etmeden biletleri aldı. Arkasından postayla ceza geldi.'],
  ['You tried to sell to an off-duty steward. Tickets gone, fine written, evening over.', 'İzinli bir görevliye satmaya çalıştın. Biletler gitti, ceza yazıldı, akşam bitti.'],
  ['The police were doing a sweep outside the gates. You were swept, with a fine.', 'Polis kapıların önünde temizlik yapıyordu. Sen de temizlendin; üstüne ceza.'],
];

// repetition batch 6: one-line outcomes that came back most often in a life, now turned per life (no rng draw)
const SUE_FILED: Pair[] = [
  ['You filled in the forms, made three copies and filed the case. The hearing is next year.', 'Formları doldurdun, üç kopya çıkardın ve davayı açtın. Duruşma seneye.'],
  ['You filled in the forms at the kitchen table, twice, because of a coffee stain. The case is filed; the hearing is next year.', 'Formları mutfak masasında doldurdun; bir kahve lekesi yüzünden iki kez. Dava açıldı, duruşma seneye.'],
  ['You queued at the court office for an hour and filed the case. A clerk stamped it with great force. The hearing is next year.', 'Adliyede bir saat sıra bekleyip davayı açtın. Bir memur evrakı büyük bir güçle damgaladı. Duruşma seneye.'],
  ['You read three guides, filed the case yourself and felt very official. The hearing is next year.', 'Üç rehber okudun, davayı kendin açtın ve kendini çok resmî hissettin. Duruşma seneye.'],
  ['You put every receipt in a folder with coloured tabs and filed the case. The hearing is next year.', 'Bütün fişleri renkli ayraçlı bir dosyaya koyup davayı açtın. Duruşma seneye.'],
];

const SUE_LAWYER: Pair[] = [
  ['Your lawyer sent a letter on heavy paper. The other side went very quiet. The hearing is next year.', 'Avukatın kalın bir kâğıda bir ihtarname yazdı. Karşı taraf bir anda sustu. Duruşma seneye.'],
  ['Your lawyer listened, nodded and said "we will win this" in a voice you believed. The hearing is next year.', 'Avukatın dinledi, başını salladı ve inandığın bir sesle "Bunu kazanacağız" dedi. Duruşma seneye.'],
  ['Your lawyer charged for every phone call, including the one about the charges. The hearing is next year.', 'Avukatın her telefon görüşmesi için ücret aldı; ücretlerle ilgili olanı da dahil. Duruşma seneye.'],
  ['Your lawyer found two things you had missed and one the other side would rather you had. The hearing is next year.', 'Avukatın senin gözden kaçırdığın iki şeyi ve karşı tarafın hiç bulunmamasını isteyeceği bir şeyi buldu. Duruşma seneye.'],
  ['Your lawyer\'s office smelled of old paper and confidence. The case is filed; the hearing is next year.', 'Avukatının bürosu eski kâğıt ve özgüven kokuyordu. Dava açıldı; duruşma seneye.'],
];
