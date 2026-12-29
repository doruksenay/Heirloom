import type { Ctx, EventDef, ChoiceDef } from '../types';
import type { Person, Player, StatKey } from '../../engine/types';
import { inMourning } from '../../engine/context';
import { abl, acc, da, dat, gen, loc, wth } from '../../i18n/tr-grammar';
import { officeJob, wage, earnOrPay } from './util';
import { type Pair } from './lines';

// The social circle (content plan batch 5, free): the people around a life who are not family. Coworkers and a
// rival live in p.ext.social as plain people (no relation card, so the People screen stays as it is); friends and
// exes are the existing relations. Coworkers belong to the current job and are met lazily, in the setup of the
// first workplace event that needs one; a rival is made by a choice (or by someone who simply decides to dislike
// you) and can come back over the years until you make peace or outlive each other.
//
// Text placeholders for the person in c.vars.pid: {n} the first name; Turkish {acc} {dat} {gen} {abl} {loc} {wth}
// add the suffix (in English they are the bare name, and {gen} is "Name's").

// ------------------------------------------------------------------ state

interface SocialExt {
  /** Coworkers met at the current job. */
  work?: { jobId: string; mates: string[] };
  /** The rival (a person id) and the year it started. */
  rival?: { id: string; since: number; peace?: number };
  /** People who were once rivals and made peace. */
  former?: string[];
}

const socialOf = (p: Player): SocialExt => {
  p.ext = p.ext ?? {};
  return (p.ext.social ??= {}) as SocialExt;
};
const peekSocial = (p: Player) => p.ext?.social as SocialExt | undefined;

const alive = (c: Ctx, id: string | undefined): Person | undefined => {
  const q = id ? c.s.people[id] : undefined;
  return q && q.deathYear === undefined ? q : undefined;
};
const employed = (c: Ctx) => !!c.p.jobId && !c.p.retired && c.p.jailYears === 0;
const matesNow = (c: Ctx): string[] => {
  const w = peekSocial(c.p)?.work;
  return w && w.jobId === c.p.jobId ? w.mates.filter((id) => alive(c, id)) : [];
};
const rivalOf = (c: Ctx): Person | undefined => {
  const r = peekSocial(c.p)?.rival;
  return r && r.peace === undefined ? alive(c, r.id) : undefined;
};
const hasRival = (c: Ctx) => !!rivalOf(c);
const friends = (c: Ctx, test: (q: Person) => boolean = () => true) => c.h.relatives('friend').filter((f) => test(f.person));
const exes = (c: Ctx) => c.h.relatives('ex');
const single = (c: Ctx) => !c.h.partner() && c.h.relatives('spouse').length === 0;

/** A coworker for this event: a new one while fewer than three are known, otherwise one of them. */
function pickMate(c: Ctx): string {
  const s = socialOf(c.p);
  if (!s.work || s.work.jobId !== c.p.jobId) s.work = { jobId: c.p.jobId ?? '', mates: [] };
  const known = matesNow(c);
  if (known.length < 3) {
    const q = c.h.newPerson({ age: Math.max(19, Math.min(66, c.age + c.rng.int(-10, 10))) });
    s.work.mates = [...known, q.id];
    return q.id;
  }
  return c.rng.pick(known);
}

/** Makes this person the rival (or keeps the current one). */
function makeRival(c: Ctx, id: string) {
  const s = socialOf(c.p);
  if (rivalOf(c)) return;
  s.rival = { id, since: c.s.year };
}
function makePeace(c: Ctx) {
  const s = socialOf(c.p);
  if (!s.rival) return;
  s.former = [...(s.former ?? []), s.rival.id];
  s.rival.peace = c.s.year;
}
/** Turns a coworker or a former rival into a friend on the People screen. */
function befriend(c: Ctx, id: string, closeness = 55) {
  const q = alive(c, id);
  if (!q || c.p.relations.some((r) => r.personId === id)) return;
  c.h.addRelation(q, 'friend', closeness);
}

// ------------------------------------------------------------------ text

function fill(c: Ctx, [en, tr]: Pair): string {
  const q = c.vars.pid ? c.s.people[String(c.vars.pid)] : undefined;
  const n = q?.firstName ?? '';
  // {da}: the name with "de/da" in vowel harmony (playtest round 2, #24: "{n} da" read "Mehmet da")
  const sub = (s: string, m: Record<string, string>) => s.replace(/\{(n|acc|dat|gen|abl|loc|wth|Acc|Dat|Gen|da)\}/g, (_, k: string) => m[k]);
  return c.t(
    sub(en, { n, acc: n, dat: n, gen: `${n}'s`, abl: n, loc: n, wth: n, Acc: n, Dat: n, Gen: `${n}'s`, da: n }),
    sub(tr, { n, acc: acc(n), dat: dat(n), gen: gen(n), abl: abl(n), loc: loc(n), wth: wth(n), Acc: acc(n), Dat: dat(n), Gen: gen(n), da: da(n) }),
  );
}

// ------------------------------------------------------------------ the kit

type Who = 'mate' | 'rival' | 'friend' | 'ex' | 'none';

interface Outcome {
  stats?: Partial<Record<StatKey, number>>;
  usd?: number;
  close?: number;
  apply?: (c: Ctx, id: string) => void;
  result: Pair;
}
interface Opt extends Omit<Outcome, 'result'> {
  id: string;
  label: Pair;
  badge?: ChoiceDef['badge'];
  tone?: 'good' | 'bad' | 'big';
  /** Without a roll the option needs a result. */
  result?: Pair;
  /** A single coin: one rng draw, the same in both languages. */
  roll?: { p: number | ((c: Ctx) => number); win: Outcome; lose: Outcome };
}
interface Ev {
  id: string;
  who: Who;
  category: EventDef['category'];
  ages: [number, number];
  once?: boolean;
  cooldown?: number;
  w?: number;
  /** Desk-job wording (meetings, slides, desks): only for office jobs. */
  office?: boolean;
  /** Extra test; for friends and exes, `pool` narrows who can be picked. */
  when?: (c: Ctx) => boolean;
  pool?: (c: Ctx, q: Person) => boolean;
  title: Pair;
  text: Pair;
  options: Opt[];
}

const W = 16;

function apply(c: Ctx, o: Outcome): string {
  for (const [k, d] of Object.entries(o.stats ?? {}) as [StatKey, number][]) c.h.stat(k, d);
  if (o.usd) c.h.money(earnOrPay(c, o.usd));
  const id = String(c.vars.pid ?? '');
  if (o.close && id && c.p.relations.some((r) => r.personId === id)) c.h.closeness(id, o.close);
  o.apply?.(c, id);
  return fill(c, o.result);
}

const poolOf = (c: Ctx, e: Ev): Person[] => {
  if (e.who === 'friend') return friends(c, (q) => !e.pool || e.pool(c, q)).map((f) => f.person);
  if (e.who === 'ex') return exes(c).map((f) => f.person).filter((q) => q.deathYear === undefined && (!e.pool || e.pool(c, q)));
  return [];
};

function ev(e: Ev): EventDef {
  const w = e.w ?? W;
  const can = (c: Ctx) => {
    if (inMourning(c.s) || c.p.jailYears > 0) return false;
    if (e.who === 'mate' && !employed(c)) return false;
    if (e.office && !(employed(c) && officeJob(c))) return false;
    if (e.who === 'rival' && !hasRival(c)) return false;
    if ((e.who === 'friend' || e.who === 'ex') && !poolOf(c, e).length) return false;
    return !e.when || e.when(c);
  };
  return {
    id: `sc.${e.id}`,
    category: e.category,
    minAge: e.ages[0],
    maxAge: e.ages[1],
    once: e.once,
    cooldown: e.cooldown ?? 8,
    weight: (c) => (can(c) ? w : 0),
    setup: (c) => {
      if (e.who === 'mate') c.vars.pid = pickMate(c);
      else if (e.who === 'rival') c.vars.pid = rivalOf(c)!.id;
      else if (e.who === 'friend' || e.who === 'ex') c.vars.pid = c.rng.pick(poolOf(c, e)).id;
    },
    title: (c) => fill(c, e.title),
    text: (c) => fill(c, e.text),
    choices: e.options.map((o) => {
      const cost = (o.usd ?? 0) < 0;
      return {
        id: o.id,
        label: (c: Ctx) => fill(c, o.label),
        badge: o.badge,
        tone: o.tone,
        requires: cost ? (c: Ctx) => c.p.money >= wage(c, -(o.usd ?? 0)) : undefined,
        requiresLabel: cost ? 'Not enough money' : undefined,
        resolve: (c: Ctx) => {
          if (o.roll) {
            // the option's own effects first, then the coin
            apply(c, { ...o, result: ['', ''] });
            const p = typeof o.roll.p === 'function' ? o.roll.p(c) : o.roll.p;
            return apply(c, c.rng.chance(p) ? o.roll.win : o.roll.lose);
          }
          return apply(c, { ...o, result: o.result ?? ['', ''] });
        },
      } satisfies ChoiceDef;
    }),
  };
}

const rivalYears = (c: Ctx) => c.s.year - (peekSocial(c.p)?.rival?.since ?? c.s.year);

// ------------------------------------------------------------------ coworkers

const WORK: Ev[] = [
  {
    id: 'cw_lunch',
    who: 'mate',
    office: true,
    category: 'work',
    ages: [18, 70],
    once: true,
    title: ['{n} from work asks if you want to get lunch.', 'İşten {n} öğle yemeğine çıkmak isteyip istemediğini soruyor.'],
    text: ['Every day you eat at your desk. {n} has noticed.', 'Her gün masanda yemek yiyorsun. {n} bunu fark etmiş.'],
    options: [
      { id: 'yes', label: ['Go', 'Git'], stats: { happiness: 3 }, apply: (c, id) => befriend(c, id, 50), result: ['Lunch became a habit, and {n} became a friend. You now know far too much about each other\'s families.', 'Öğle yemeği alışkanlık oldu, {da} arkadaşın. Artık birbirinizin aileleri hakkında fazlasıyla şey biliyorsunuz.'] },
      { id: 'no', label: ['Say you are busy', 'Meşgul olduğunu söyle'], result: ['"Another time," you said. {n} did not ask again. The sandwich at your desk tasted of nothing.', '"Başka zaman," dedin. {n} bir daha sormadı. Masandaki sandviçin hiç tadı yoktu.'] },
    ],
  },
  {
    id: 'cw_credit',
    who: 'mate',
    office: true,
    category: 'work',
    ages: [20, 67],
    once: true,
    title: ['{n} presented your idea as their own.', '{n} senin fikrini kendi fikriymiş gibi sundu.'],
    text: ['In the meeting, in front of everyone, with your slides. The boss loved it.', 'Toplantıda, herkesin önünde, senin slaytlarınla. Patron bayıldı.'],
    options: [
      { id: 'confront', label: ['Confront {acc} in private', '{Acc} baş başa konuşarak yüzleştir'], roll: { p: 0.5, win: { stats: { happiness: 3 }, result: ['{n} went red and apologised, then told the boss whose idea it was. Respect, of a sort.', '{n} kızardı, özür diledi, sonra patrona fikrin kimin olduğunu söyledi. Bir tür saygı.'] }, lose: { stats: { happiness: -3 }, apply: (c, id) => makeRival(c, id), result: ['{n} laughed and said ideas belong to the team. You now have a rival, and they sit four desks away.', '{n} güldü ve fikirlerin ekibe ait olduğunu söyledi. Artık bir rakibin var ve dört masa ötede oturuyor.'] } } },
      { id: 'boss', label: ['Show the boss your old drafts', 'Patrona eski taslaklarını göster'], stats: { smarts: 1 }, apply: (c, id) => makeRival(c, id), result: ['The boss saw the dates and nodded slowly. You got the credit, and {n} will not forget it.', 'Patron tarihleri gördü ve yavaşça başını salladı. Takdiri sen aldın; {n} bunu unutmayacak.'] },
      { id: 'let', label: ['Let it go this time', 'Bu seferlik boş ver'], stats: { happiness: -2 }, result: ['You let it go. You now email every idea to yourself first, with a timestamp.', 'Boş verdin. Artık her fikrini önce kendine, saatiyle birlikte e-postalıyorsun.'] },
    ],
  },
  {
    id: 'cw_collection',
    who: 'mate',
    category: 'work',
    ages: [18, 70],
    title: ['An envelope goes round: it is {gen} birthday.', 'Elden ele bir zarf dolaşıyor: {gen} doğum günü.'],
    text: ['You have spoken to {n} twice. The envelope is already quite heavy.', '{n} ile iki kere konuştun. Zarf şimdiden epey ağır.'],
    options: [
      { id: 'give', label: ['Put something in and sign the card', 'Biraz para koy ve kartı imzala'], usd: -20, stats: { happiness: 1 }, result: ['You wrote "Happy birthday!" and, after some thought, "Have a great one!" Nobody will read it, and that is fine.', '"İyi ki doğdun!" yazdın, biraz düşünüp altına "Nice yıllara!" ekledin. Kimse okumayacak, olsun.'] },
      { id: 'sign', label: ['Just sign the card', 'Sadece kartı imzala'], result: ['You signed in very small letters, between two very big ones.', 'İki kocaman imzanın arasına minicik harflerle imzanı attın.'] },
    ],
  },
  {
    id: 'cw_fridge',
    who: 'none',
    office: true,
    category: 'work',
    ages: [18, 67],
    once: true,
    when: employed,
    title: ['Someone at work keeps eating your lunch.', 'İşte biri sürekli öğle yemeğini yiyor.'],
    text: ['Labelled, dated, in a bag with your name on it. Gone again.', 'Etiketli, tarihli, üstünde adın yazan bir poşette. Yine yok.'],
    options: [
      { id: 'note', label: ['Leave a passive-aggressive note', 'Pasif agresif bir not bırak'], stats: { happiness: 2 }, result: ['"To whoever enjoyed my lasagne: I hope it was worth it." Three people replied on the note. A whole correspondence began.', '"Lazanyamı beğenerek yiyen kişiye: Umarım değmiştir." Notun altına üç kişi cevap yazdı. Koca bir yazışma başladı.'] },
      { id: 'spicy', label: ['Make it very, very spicy', 'Yemeği çok ama çok acı yap'], stats: { happiness: 4 }, result: ['At 12:40 someone in accounts was seen drinking milk straight from the carton. The thefts stopped.', 'Saat 12.40\'ta muhasebeden biri kutudan süt içerken görüldü. Hırsızlıklar durdu.'] },
      { id: 'out', label: ['Start eating out', 'Dışarıda yemeye başla'], usd: -100, stats: { happiness: 1 }, result: ['You eat out now. It costs more and tastes better, and you have stopped trusting the fridge.', 'Artık dışarıda yiyorsun. Daha pahalı ve daha lezzetli; buzdolabına da güvenmiyorsun.'] },
    ],
  },
  {
    id: 'cw_mentor',
    who: 'mate',
    category: 'work',
    ages: [18, 35],
    once: true,
    title: ['{n}, the oldest hand at work, offers to show you the ropes.', 'İşyerinin en eskisi {n}, sana işin inceliklerini göstermeyi teklif ediyor.'],
    text: ['"Nobody told me anything when I started. I would rather you did not have to guess."', '"Ben başladığımda kimse bana bir şey söylemedi. Senin tahmin etmek zorunda kalmanı istemem."'],
    options: [
      { id: 'yes', label: ['Gratefully accept', 'Minnetle kabul et'], stats: { smarts: 4, happiness: 2 }, apply: (c, id) => befriend(c, id, 60), result: ['A year of coffees and hard truths. {n} taught you more than any course. You still hear their voice before every big decision.', 'Bir yıl boyunca kahveler ve acı gerçekler. {n} sana hiçbir kursun öğretemeyeceği kadarını öğretti. Her büyük kararından önce hâlâ onun sesini duyuyorsun.'] },
      { id: 'no', label: ['You will figure it out yourself', 'Kendin çözersin'], stats: { smarts: 1 }, result: ['You figured it out yourself, slowly, through mistakes {n} could have warned you about.', 'Kendin çözdün; yavaş yavaş, {gen} seni önceden uyarabileceği hatalarla.'] },
    ],
  },
  {
    id: 'cw_night_out',
    who: 'none',
    category: 'work',
    ages: [18, 60],
    once: true,
    when: employed,
    title: ['The team is going out after work.', 'Ekip mesaiden sonra dışarı çıkıyor.'],
    text: ['Karaoke, apparently. The manager has already chosen a song.', 'Karaoke, anlaşılan. Müdür şarkısını çoktan seçmiş.'],
    options: [
      { id: 'sing', label: ['Go, and sing', 'Git ve şarkı söyle'], stats: { happiness: 5 }, result: ['You sang a power ballad with your whole chest. On Monday three people you had never spoken to said good morning.', 'Bütün gücünle bir aşk şarkısı söyledin. Pazartesi hiç konuşmadığın üç kişi sana günaydın dedi.'] },
      { id: 'watch', label: ['Go, but only watch', 'Git ama sadece izle'], stats: { happiness: 2 }, result: ['You watched, clapped and filmed the manager\'s song. You will never use the video. You will never delete it either.', 'İzledin, alkışladın ve müdürün şarkısını kaydettin. Videoyu asla kullanmayacaksın. Asla silmeyeceksin de.'] },
      { id: 'home', label: ['Go home', 'Eve git'], result: ['You went home. The photos in the group chat the next morning looked like a very good night.', 'Eve gittin. Ertesi sabah gruptaki fotoğraflara bakılırsa çok güzel bir gece olmuş.'] },
    ],
  },
  {
    id: 'cw_cover',
    who: 'mate',
    category: 'work',
    ages: [18, 67],
    title: ['{n} asks you to cover for them on Friday.', '{n} cuma günü onun yerine bakmanı istiyor.'],
    text: ['"A family thing. I would do the same for you." Would they?', '"Ailevi bir mesele. Ben de senin için yapardım." Yapar mıydı?'],
    options: [
      { id: 'yes', label: ['Cover', 'Yerine bak'], stats: { happiness: -1 }, roll: { p: 0.65, win: { stats: { happiness: 3 }, result: ['{n} brought you pastries on Monday and covered your next dentist appointment without being asked.', '{n} pazartesi sana poğaça getirdi ve bir sonraki diş randevunda istemeden yerine baktı.'] }, lose: { stats: { happiness: -2 }, result: ['You later saw {gen} photos from a music festival. The "family thing" had a stage.', 'Sonra {gen} bir müzik festivalinden fotoğraflarını gördün. "Ailevi meselenin" bir de sahnesi varmış.'] } } },
      { id: 'no', label: ['Say you cannot', 'Yapamayacağını söyle'], result: ['{n} said "no worries" in the voice people use when there are worries.', '{n}, insanların aslında dert varken kullandığı o ses tonuyla "Dert etme" dedi.'] },
    ],
  },
  {
    id: 'cw_rumour',
    who: 'none',
    office: true,
    category: 'work',
    ages: [20, 67],
    once: true,
    when: employed,
    title: ['There is a rumour at work, and it is about you.', 'İşte bir dedikodu dolaşıyor ve senin hakkında.'],
    text: ['Apparently you are leaving. Or getting married. Or both. Nobody agrees on the details.', 'Anlaşılan ayrılıyormuşsun. Ya da evleniyormuşsun. Ya da ikisi birden. Ayrıntılarda kimse anlaşamıyor.'],
    options: [
      { id: 'laugh', label: ['Laugh it off', 'Gülüp geç'], stats: { happiness: 1 }, result: ['You laughed it off. The rumour got bored and moved on to someone in marketing.', 'Gülüp geçtin. Dedikodu sıkılıp pazarlamadan birine geçti.'] },
      { id: 'source', label: ['Track down who started it', 'Kimin başlattığını bul'], roll: { p: 0.5, win: { stats: { happiness: 3, smarts: 1 }, result: ['It was the intern. They had misheard a phone call. You both laughed, and the intern now brings you coffee.', 'Stajyermiş. Bir telefon konuşmasını yanlış duymuş. İkiniz de güldünüz; stajyer artık sana kahve getiriyor.'] }, lose: { stats: { happiness: -2 }, result: ['You asked so many people that a new rumour started: that you are paranoid.', 'O kadar çok kişiye sordun ki yeni bir dedikodu başladı: paranoyakmışsın.'] } } },
    ],
  },
  {
    id: 'cw_leaving',
    who: 'mate',
    category: 'work',
    ages: [20, 70],
    once: true,
    title: ['{n} is leaving the company, and asks you to give the speech.', '{n} şirketten ayrılıyor ve veda konuşmasını senin yapmanı istiyor.'],
    text: ['Cake in the break room at four. Everyone will be there, holding paper plates.', 'Saat dörtte dinlenme odasında pasta. Herkes elinde karton tabaklarla orada olacak.'],
    options: [
      { id: 'speech', label: ['Give a heartfelt speech', 'İçten bir konuşma yap'], stats: { happiness: 4 }, apply: (c, id) => befriend(c, id, 60), result: ['You told the story of {gen} first week. People laughed, then went quiet. {n} hugged you and said "keep in touch", and meant it.', '{gen} ilk haftasının hikâyesini anlattın. Herkes güldü, sonra sustu. {n} sana sarıldı ve "Görüşelim" dedi; ciddiydi.'] },
      { id: 'short', label: ['Keep it short and funny', 'Kısa ve komik tut'], stats: { happiness: 2 }, result: ['Two jokes, a toast, done. The cake was the real speech anyway.', 'İki şaka, bir kadeh, bitti. Asıl konuşmayı zaten pasta yaptı.'] },
    ],
  },
  {
    id: 'cw_vent',
    who: 'mate',
    office: true,
    category: 'work',
    ages: [20, 67],
    title: ['{n} complains about the boss to you, loudly.', '{n} sana patrondan yüksek sesle yakınıyor.'],
    text: ['In the kitchen, near the open door. The boss\'s office is very close to the open door.', 'Mutfakta, açık kapının yanında. Patronun odası açık kapıya çok yakın.'],
    options: [
      { id: 'join', label: ['Agree, with examples', 'Örneklerle katıl'], roll: { p: 0.7, win: { stats: { happiness: 3 }, apply: (c, id) => befriend(c, id, 45), result: ['Ten very satisfying minutes. A friendship was born from shared suffering, the strongest kind.', 'On dakika boyunca çok tatmin edici bir dertleşme. Ortak acıdan bir dostluk doğdu; en sağlamından.'] }, lose: { stats: { happiness: -4 }, result: ['The boss walked in during your best example. Nobody said anything. Nobody needed to.', 'Patron tam en güzel örneğinde içeri girdi. Kimse bir şey demedi. Demeye gerek yoktu.'] } } },
      { id: 'neutral', label: ['Make a neutral noise and leave', 'Belirsiz bir ses çıkar ve uzaklaş'], result: ['"Hmm." A masterpiece of diplomacy. You left with your coffee and your career.', '"Hımm." Bir diplomasi şaheseri. Kahvenle ve kariyerinle birlikte uzaklaştın.'] },
    ],
  },
  {
    id: 'cw_new_hire',
    who: 'mate',
    category: 'work',
    ages: [24, 67],
    once: true,
    title: ['You are asked to train the new hire, {n}.', 'Yeni gelen {acc} yetiştirmen isteniyor.'],
    text: ['{n} is keen, nervous and asks a lot of questions, some of them very good.', '{n} hevesli, gergin ve çok soru soruyor; bazıları da çok iyi sorular.'],
    options: [
      { id: 'kind', label: ['Take the time to teach properly', 'Vakit ayırıp düzgünce öğret'], stats: { happiness: 3, smarts: 1 }, apply: (c, id) => befriend(c, id, 50), result: ['In a month {n} was better at some things than you. You were proud, mostly.', 'Bir ayda {n} bazı işlerde senden iyi olmuştu. Gurur duydun; çoğunlukla.'] },
      { id: 'quick', label: ['Hand over a manual and hope', 'Bir kılavuz verip umut et'], result: ['{n} read the whole manual in a weekend and found three mistakes in it, two of them yours.', '{n} bütün kılavuzu bir hafta sonunda okudu ve içinde üç hata buldu; ikisi seninmiş.'] },
    ],
  },
  {
    id: 'cw_secret_santa',
    who: 'mate',
    category: 'work',
    ages: [18, 70],
    once: true,
    title: ['Secret gift exchange at work: you drew {n}.', 'İşte gizli hediyeleşme: sana {n} çıktı.'],
    text: ['The limit is small. Your knowledge of {n} is smaller.', 'Bütçe küçük. {n} hakkında bildiklerin daha da küçük.'],
    options: [
      { id: 'thoughtful', label: ['Ask around and find the perfect gift', 'Etrafa sorup en uygun hediyeyi bul'], usd: -25, stats: { happiness: 3 }, apply: (c, id) => befriend(c, id, 45), result: ['A book by the author {n} once mentioned in passing. {n} was so touched that you are now lunch friends.', '{gen} bir kere laf arasında andığı yazarın bir kitabı. {n} o kadar duygulandı ki artık öğle yemeği arkadaşısınız.'] },
      { id: 'candle', label: ['A scented candle', 'Kokulu bir mum'], usd: -15, result: ['A scented candle. {n} said "lovely!" with real professionalism.', 'Kokulu bir mum. {n} gerçek bir profesyonellikle "Ne güzel!" dedi.'] },
      { id: 'regift', label: ['Regift something from your drawer', 'Çekmecedeki bir hediyeyi yeniden paketle'], stats: { happiness: -1 }, result: ['A mug from last year\'s exchange, rewrapped. {n} recognised it. It had been {gen} gift to someone else.', 'Geçen yılki hediyeleşmeden kalma bir kupa, yeniden paketlenmiş. {n} tanıdı: kendi başkasına aldığı hediyeymiş.'] },
    ],
  },
];

// ------------------------------------------------------------------ rivals

const RIVAL: Ev[] = [
  {
    id: 'rv_new',
    who: 'none',
    category: 'random',
    ages: [14, 75],
    once: true,
    w: 8,
    when: (c) => !hasRival(c) && !(peekSocial(c.p)?.former?.length),
    title: ['Someone has decided they do not like you.', 'Biri senden hoşlanmamaya karar vermiş.'],
    text: ['No reason you can name. A look at a party, a comment about your shoes, and now a cold war.', 'Söyleyebileceğin bir sebebi yok. Bir partide bir bakış, ayakkabıların hakkında bir laf ve şimdi bir soğuk savaş.'],
    options: [
      { id: 'ignore', label: ['Ignore it', 'Görmezden gel'], stats: { happiness: -1 }, apply: (c) => makeRival(c, c.h.newPerson({ age: Math.max(14, c.age) }).id), result: ['You ignored it. They did not. You have a rival, whether you like it or not.', 'Görmezden geldin. O gelmedi. Hoşuna gitse de gitmese de bir rakibin var.'] },
      { id: 'charm', label: ['Kill them with kindness', 'Nezaketle öldür'], stats: { happiness: 1 }, apply: (c) => makeRival(c, c.h.newPerson({ age: Math.max(14, c.age) }).id), result: ['You were relentlessly nice. It made them furious. The rivalry is now official.', 'Durmaksızın kibar davrandın. Bu onu çileden çıkardı. Rekabet artık resmî.'] },
    ],
  },
  {
    id: 'rv_promotion',
    who: 'rival',
    category: 'work',
    ages: [20, 67],
    when: employed,
    title: ['{n} got the promotion you wanted.', 'İstediğin terfiyi {n} aldı.'],
    text: ['Of course they did. They are already telling everyone how "humbled" they feel.', 'Elbette o aldı. Şimdiden herkese ne kadar "mütevazı" hissettiğini anlatıyor.'],
    options: [
      { id: 'congrats', label: ['Congratulate {acc}, through your teeth', 'Dişlerini sıkarak {acc} tebrik et'], stats: { happiness: -1 }, result: ['"Congratulations." You smiled. Your jaw ached for an hour.', '"Tebrikler." Gülümsedin. Bir saat boyunca çenen ağrıdı.'] },
      { id: 'work', label: ['Work twice as hard', 'İki kat çalış'], stats: { smarts: 2, health: -2 }, result: ['Revenge, but make it a spreadsheet. Your boss noticed. So did your back.', 'İntikam, ama bir tablo olarak. Patronun fark etti. Belin de.'] },
    ],
  },
  {
    id: 'rv_party',
    who: 'rival',
    category: 'random',
    ages: [16, 90],
    title: ['{n} is at the same party, in the same outfit.', '{da} aynı partide, üstelik aynı kıyafetle.'],
    text: ['Everyone has noticed. Someone is already taking a photo.', 'Herkes fark etti. Biri şimdiden fotoğraf çekiyor.'],
    options: [
      { id: 'pose', label: ['Pose together for the photo', 'Fotoğraf için birlikte poz ver'], stats: { happiness: 3 }, roll: { p: 0.4, win: { apply: (c) => makePeace(c), result: ['You both laughed despite yourselves. It was the end of the war, though neither of you said so.', 'İkiniz de elinizde olmadan güldünüz. Savaşın sonu buydu, gerçi ikiniz de bunu söylemediniz.'] }, lose: { result: ['A great photo, and a ceasefire that lasted exactly as long as the party.', 'Harika bir fotoğraf ve tam olarak parti boyunca süren bir ateşkes.'] } } },
      { id: 'leave', label: ['Leave early', 'Erken ayrıl'], stats: { happiness: -2 }, result: ['You left. {n} stayed and, you hear, was the life of the party.', 'Ayrıldın. {n} kaldı ve duyduğuna göre partinin yıldızı oldu.'] },
    ],
  },
  {
    id: 'rv_post',
    who: 'rival',
    category: 'random',
    ages: [14, 80],
    title: ['{n} posted something about you. Not by name. Not needed.', '{n} senin hakkında bir şey paylaştı. İsim vermeden. Gerek yok.'],
    text: ['"Some people think they are so special." Fourteen likes, three of them from people you know.', '"Bazı insanlar kendini çok özel sanıyor." On dört beğeni, üçü tanıdığın insanlardan.'],
    options: [
      { id: 'reply', label: ['Post a reply', 'Cevap paylaş'], roll: { p: 0.4, win: { stats: { happiness: 4 }, result: ['Your reply was funnier. The likes moved to your side like a crowd at a tennis match.', 'Senin cevabın daha komikti. Beğeniler, tenis maçındaki seyirciler gibi senin tarafına geçti.'] }, lose: { stats: { happiness: -4 }, result: ['It turned into a public argument you are still embarrassed about. Neither of you won. The internet did.', 'Hâlâ utandığın herkese açık bir kavgaya dönüştü. İkiniz de kazanmadınız. İnternet kazandı.'] } } },
      { id: 'mute', label: ['Mute {acc} and live your life', '{Acc} sessize al ve hayatına bak'], stats: { happiness: 2 }, result: ['Muted. The silence was so peaceful you wondered why you had not done it years ago.', 'Sessize aldın. Sessizlik o kadar huzurluydu ki bunu neden yıllar önce yapmadığını merak ettin.'] },
    ],
  },
  {
    id: 'rv_help',
    who: 'rival',
    category: 'random',
    ages: [25, 90],
    when: (c) => rivalYears(c) >= 3,
    title: ['{n} needs help, and you are the only one who can give it.', '{gen} yardıma ihtiyacı var ve yardım edebilecek tek kişi sensin.'],
    text: ['A flat tyre on a dark road, a dead phone, and you, driving past.', 'Karanlık bir yolda patlak bir lastik, şarjı bitmiş bir telefon ve oradan geçen sen.'],
    options: [
      { id: 'help', label: ['Stop and help', 'Dur ve yardım et'], stats: { happiness: 4 }, apply: (c, id) => (makePeace(c), befriend(c, id, 35)), result: ['You changed the tyre together in silence. At the end {n} said "thank you", and it sounded like it cost a lot. The war is over.', 'Lastiği sessizce birlikte değiştirdiniz. Sonunda {n} "Teşekkür ederim" dedi; söylemesi pahalıya patlamış gibiydi. Savaş bitti.'] },
      { id: 'call', label: ['Call a tow truck for {acc} and drive on', '{Dat} bir çekici çağır ve yoluna devam et'], stats: { happiness: 1 }, result: ['You called for help and drove on. Decent, not saintly. You can live with that.', 'Yardım çağırdın ve yoluna devam ettin. Düzgün ama aziz değil. Bununla yaşayabilirsin.'] },
    ],
  },
  {
    id: 'rv_peace',
    who: 'rival',
    category: 'random',
    ages: [40, 100],
    when: (c) => rivalYears(c) >= 10,
    title: ['A letter from {n}, after all these years.', 'Bunca yıldan sonra {abl} bir mektup.'],
    text: ['Two pages. The word "sorry" appears once, near the end, in smaller handwriting.', 'İki sayfa. "Özür dilerim" kelimesi bir kez geçiyor, sona doğru, daha küçük bir el yazısıyla.'],
    options: [
      { id: 'meet', label: ['Meet for coffee', 'Bir kahveye buluş'], stats: { happiness: 5 }, apply: (c, id) => (makePeace(c), befriend(c, id, 45)), result: ['Two old people laughing at how stupid they were. You agreed you were both right and both wrong. Best coffee in years.', 'Ne kadar aptal olduklarına gülen iki yaşlı insan. İkinizin de hem haklı hem haksız olduğunda anlaştınız. Yılların en güzel kahvesi.'] },
      { id: 'write', label: ['Write back, kindly', 'Nazikçe cevap yaz'], stats: { happiness: 3 }, apply: (c) => makePeace(c), result: ['You wrote back. You did not meet, but the war is over, and you sleep better.', 'Cevap yazdın. Buluşmadınız ama savaş bitti ve daha iyi uyuyorsun.'] },
      { id: 'drawer', label: ['Put it in a drawer', 'Bir çekmeceye koy'], result: ['It is in the drawer. Sometimes you take it out and read the small handwriting again.', 'Çekmecede duruyor. Bazen çıkarıp o küçük el yazısını yeniden okuyorsun.'] },
    ],
  },
  {
    id: 'rv_neighbour',
    who: 'rival',
    category: 'random',
    ages: [25, 95],
    title: ['{n} just moved in across the street.', '{n} tam karşı sokağa taşındı.'],
    text: ['Of all the streets in all the towns. They waved. It was not a friendly wave.', 'Bunca şehirdeki bunca sokaktan. El salladı. Dostça bir el sallama değildi.'],
    options: [
      { id: 'garden', label: ['Out-garden {acc}', 'Bahçede {acc} geride bırak'], usd: -150, stats: { happiness: 3, health: 1 }, result: ['Roses, a lemon tree, a small fountain. {gen} window boxes look tired by comparison. You have never been so happy with a hose.', 'Güller, bir limon ağacı, küçük bir çeşme. {gen} saksıları yanında yorgun görünüyor. Bir hortumla hiç bu kadar mutlu olmamıştın.'] },
      { id: 'bake', label: ['Bring over a cake', 'Bir kek götür'], roll: { p: 0.45, win: { stats: { happiness: 4 }, apply: (c) => makePeace(c), result: ['{n} looked at the cake, then at you, then invited you in. You talked till midnight. Neighbours, then.', '{n} önce keke, sonra sana baktı, sonra içeri davet etti. Gece yarısına kadar konuştunuz. Komşuyuz o zaman.'] }, lose: { stats: { happiness: -1 }, result: ['{n} took the cake and closed the door. You saw it in their bin the next day. Or a cake very like it.', '{n} keki aldı ve kapıyı kapattı. Ertesi gün çöpünde gördün. Ya da ona çok benzeyen bir keki.'] } } },
    ],
  },
];

// ------------------------------------------------------------------ friends

const FRIEND: Ev[] = [
  {
    id: 'fr_witness',
    who: 'friend',
    category: 'love',
    ages: [20, 50],
    once: true,
    pool: (c, q) => c.h.ageOf(q) >= 20 && c.h.ageOf(q) <= 50,
    title: ['{n} is getting married and wants you by their side.', '{n} evleniyor ve seni yanında istiyor.'],
    text: ['Best friend at the wedding: the speech, the rings, the panicking.', 'Düğünde sağdıç ya da nedime: konuşma, yüzükler, panik.'],
    options: [
      { id: 'yes', label: ['Accept, and write a great speech', 'Kabul et ve harika bir konuşma yaz'], usd: -150, close: 12, stats: { happiness: 5 }, result: ['Your speech made a grandmother cry and an uncle laugh so hard he had to sit down. Legendary.', 'Konuşman büyükanneleri ağlattı, bir amcayı da öyle güldürdü ki oturmak zorunda kaldı. Efsane.'] },
      { id: 'yes_short', label: ['Accept, but keep it simple', 'Kabul et ama sade tut'], close: 8, stats: { happiness: 3 }, result: ['You did not lose the rings, you did not cry in the speech, and you danced with everyone\'s aunt. Perfect.', 'Yüzükleri kaybetmedin, konuşmada ağlamadın ve herkesin teyzesiyle dans ettin. Kusursuz.'] },
      { id: 'no', label: ['Say you cannot', 'Yapamayacağını söyle'], close: -10, stats: { happiness: -2 }, result: ['{n} said they understood. They asked someone else. It was quieter between you after that.', '{n} anladığını söyledi. Başka birinden istedi. Ondan sonra aranız biraz durgunlaştı.'] },
    ],
  },
  {
    id: 'fr_loan',
    who: 'friend',
    category: 'money',
    ages: [18, 85],
    title: ['{n} asks to borrow money.', '{n} borç para istiyor.'],
    text: ['Not a little. "Just until the end of the month," they say, looking at the table.', 'Az değil. "Sadece ay sonuna kadar," diyor, gözlerini masadan kaldırmadan.'],
    options: [
      { id: 'lend', label: ['Lend it', 'Ver'], usd: -500, close: 6, roll: { p: 0.6, win: { usd: 500, stats: { happiness: 2 }, result: ['Paid back in full, on the last day of the month, with a bottle of wine. {n} is a good one.', 'Ayın son günü, bir şişe şarapla birlikte tamamen geri ödendi. {n} iyi biri.'] }, lose: { stats: { happiness: -3 }, close: -8, result: ['The end of the month came and went, and so did the next one. You have stopped mentioning it. So has {n}.', 'Ay sonu geldi geçti, ertesi ay da. Artık bundan bahsetmiyorsun. {da}.'] } } },
      { id: 'gift', label: ['Give a smaller amount, as a gift', 'Daha az bir miktarı hediye olarak ver'], usd: -150, close: 8, stats: { happiness: 2 }, result: ['"Do not pay me back." {n} cried a little. Some money is better spent than lent.', '"Geri ödeme." {n} biraz ağladı. Bazı paralar borç vermektense harcanmaya daha layık.'] },
      { id: 'no', label: ['Say no, gently', 'Nazikçe hayır de'], close: -4, result: ['You said no. {n} said it was fine. It was mostly fine.', 'Hayır dedin. {n} sorun olmadığını söyledi. Çoğunlukla sorun değildi.'] },
    ],
  },
  {
    id: 'fr_drift',
    who: 'friend',
    category: 'random',
    ages: [22, 90],
    pool: (c, q) => (c.p.relations.find((r) => r.personId === q.id)?.closeness ?? 100) < 50,
    title: ['You realise you have not spoken to {n} in a year.', '{n} ile bir yıldır konuşmadığını fark ettin.'],
    text: ['No fight. Just life, slowly filling the space where the friendship was.', 'Kavga yok. Sadece hayat, dostluğun durduğu yeri yavaş yavaş doldurmuş.'],
    options: [
      { id: 'call', label: ['Call {acc} right now', '{Acc} hemen ara'], close: 15, stats: { happiness: 4 }, result: ['Two hours on the phone. It was as if no time had passed, which is the whole definition of a real friend.', 'Telefonda iki saat. Sanki hiç zaman geçmemiş gibiydi; gerçek dostun tanımı da bu zaten.'] },
      { id: 'let', label: ['Let it fade', 'Solup gitsin'], close: -10, result: ['Some friendships are for a chapter, not a book. You wish {n} well, from a distance.', 'Bazı dostluklar bir kitap için değil, bir bölüm içindir. {dat} uzaktan iyilikler diliyorsun.'] },
    ],
  },
  {
    id: 'fr_3am',
    who: 'friend',
    category: 'random',
    ages: [16, 85],
    title: ['{n} calls at three in the morning.', '{n} gecenin üçünde arıyor.'],
    text: ['Crying, or trying not to. "Sorry. I did not know who else to call."', 'Ağlıyor ya da ağlamamaya çalışıyor. "Kusura bakma. Başka kimi arayacağımı bilemedim."'],
    options: [
      { id: 'go', label: ['Get dressed and go over', 'Giyin ve yanına git'], close: 15, stats: { happiness: 2, health: -1 }, result: ['You sat on {gen} kitchen floor until the sun came up. You did not fix anything. You did not need to.', 'Güneş doğana kadar {gen} mutfağının yerinde oturdunuz. Hiçbir şeyi düzeltmedin. Gerek yoktu.'] },
      { id: 'talk', label: ['Stay on the phone as long as it takes', 'Gerektiği kadar telefonda kal'], close: 10, stats: { happiness: 1 }, result: ['Two hours, mostly listening. At the end {n} laughed once, tiredly. That was the sound you were waiting for.', 'İki saat, çoğunlukla dinleyerek. Sonunda {n} yorgun bir şekilde bir kez güldü. Beklediğin ses buydu.'] },
    ],
  },
  {
    id: 'fr_partner',
    who: 'friend',
    category: 'love',
    ages: [18, 70],
    once: true,
    title: ['{gen} new partner is, frankly, awful.', '{gen} yeni sevgilisi, açık konuşmak gerekirse, berbat biri.'],
    text: ['Rude to waiters, rude to you, and somehow {n} cannot see it.', 'Garsonlara kaba, sana kaba ve {n} nedense bunu göremiyor.'],
    options: [
      { id: 'tell', label: ['Tell {acc} honestly', '{Dat} dürüstçe söyle'], roll: { p: 0.45, win: { close: 10, stats: { happiness: 3 }, result: ['{n} was quiet for a week, then called: "You were right." They broke up. You did not say "I told you so". Out loud.', '{n} bir hafta sessiz kaldı, sonra aradı: "Haklıydın." Ayrıldılar. "Ben demiştim" demedin. Yüksek sesle.'] }, lose: { close: -15, stats: { happiness: -3 }, result: ['{n} took their side. You have not been invited to anything since.', '{n} onun tarafını tuttu. O günden beri hiçbir şeye davet edilmedin.'] } } },
      { id: 'wait', label: ['Say nothing and stay close', 'Bir şey söyleme, yakınında ol'], close: 4, result: ['You stayed close and kept quiet. When it ended, a year later, you were the first person {n} called.', 'Yakınında kaldın ve sustun. Bir yıl sonra bittiğinde {gen} ilk aradığı kişi sendin.'] },
    ],
  },
  {
    id: 'fr_business',
    who: 'friend',
    category: 'money',
    ages: [22, 65],
    once: true,
    title: ['{n} wants you to go into business together.', '{n} birlikte iş kurmanızı istiyor.'],
    text: ['A food truck. {n} has a name for it, a logo, and no money.', 'Bir yemek kamyoneti. {gen} bunun için bir adı, bir logosu var; parası yok.'],
    options: [
      { id: 'in', label: ['Put money in', 'Para koy'], usd: -2000, roll: { p: 0.45, win: { usd: 4500, close: 10, stats: { happiness: 6 }, result: ['The truck was a hit. Queues round the corner, a review in the paper, and a friendship that survived a business. Rare.', 'Kamyonet tuttu. Köşeyi dönen kuyruklar, gazetede bir yazı ve bir ortaklıktan sağ çıkan bir dostluk. Nadir görülür.'] }, lose: { close: -6, stats: { happiness: -5 }, result: ['The truck broke down in its second month and never really recovered. Neither did your savings. You are still friends, carefully.', 'Kamyonet ikinci ayında bozuldu ve bir daha toparlanamadı. Birikimlerin de. Hâlâ arkadaşsınız; dikkatlice.'] } } },
      { id: 'advice', label: ['Help with advice, not money', 'Parayla değil, fikirle yardım et'], close: 4, stats: { smarts: 1 }, result: ['You spent a weekend on the business plan with {n}. It is better now. Whether it happens is up to the bank.', '{n} ile bir hafta sonu iş planı üzerinde çalıştın. Artık daha iyi. Olup olmayacağı bankaya kalmış.'] },
      { id: 'no', label: ['Wish {acc} luck', '{Dat} bol şans dile'], result: ['You wished {n} luck. You will be first in the queue, if there is one.', '{dat} şans diledin. Bir kuyruk olursa, en önde sen olacaksın.'] },
    ],
  },
  {
    id: 'fr_forgot',
    who: 'friend',
    category: 'random',
    ages: [14, 90],
    title: ['You forgot {gen} birthday.', '{gen} doğum gününü unuttun.'],
    text: ['Completely. You saw the photos of the party this morning.', 'Tamamen. Partinin fotoğraflarını bu sabah gördün.'],
    options: [
      { id: 'big', label: ['Make a big apology, with cake', 'Kocaman bir özür dile, pastayla'], usd: -40, close: 6, stats: { happiness: 2 }, result: ['You turned up with a cake and a song. {n} pretended to still be annoyed for four whole seconds.', 'Bir pasta ve bir şarkıyla kapıya dayandın. {n} dört koca saniye boyunca hâlâ kırgınmış gibi yaptı.'] },
      { id: 'text', label: ['Send a late message', 'Geç de olsa bir mesaj at'], close: -3, result: ['"Happy belated birthday!!" Two exclamation marks did not quite cover it.', '"Geç de olsa iyi ki doğdun!!" İki ünlem işareti durumu pek kurtarmadı.'] },
    ],
  },
  {
    id: 'fr_trip',
    who: 'friend',
    category: 'random',
    ages: [20, 80],
    title: ['{n} is organising a trip for the old group.', '{n} eski grup için bir gezi düzenliyor.'],
    text: ['A long weekend, a rented house, the people who knew you before you were who you are.', 'Uzun bir hafta sonu, kiralık bir ev ve sen şimdiki sen olmadan önce seni tanıyan insanlar.'],
    options: [
      { id: 'go', label: ['Go', 'Git'], usd: -300, close: 10, stats: { happiness: 6 }, result: ['Three days of old jokes and new stories. You laughed until your face hurt. Some things do not change, thank goodness.', 'Üç gün boyunca eski şakalar ve yeni hikâyeler. Yüzün ağrıyana kadar güldün. Bazı şeyler değişmiyor, iyi ki.'] },
      { id: 'skip', label: ['Skip it this time', 'Bu sefer atla'], close: -3, result: ['You stayed home and watched the photos arrive one by one. Next time, you told yourself.', 'Evde kaldın ve fotoğrafların teker teker gelişini izledin. Bir dahakine, dedin kendine.'] },
    ],
  },
  {
    id: 'fr_secret',
    who: 'friend',
    category: 'random',
    ages: [14, 80],
    once: true,
    title: ['{n} tells you a secret you wish you had not heard.', '{n} sana keşke duymasaydım dediğin bir sır veriyor.'],
    text: ['It is about someone else you both know, and it changes things.', 'İkinizin de tanıdığı başka biriyle ilgili ve her şeyi değiştiriyor.'],
    options: [
      { id: 'keep', label: ['Keep it', 'Sakla'], close: 6, stats: { happiness: -1 }, result: ['You kept it. It sits in you like a stone in a shoe, but {n} trusted you, and you were worth it.', 'Sakladın. İçinde ayakkabıdaki bir taş gibi duruyor ama {n} sana güvendi ve buna layık oldun.'] },
      { id: 'urge', label: ['Urge {acc} to tell the truth', '{Acc} doğruyu söylemeye ikna et'], roll: { p: 0.5, win: { close: 8, stats: { happiness: 3 }, result: ['{n} told the truth. It was messy for a month and better for years.', '{n} doğruyu söyledi. Bir ay karışık geçti, sonra yıllarca daha iyi oldu.'] }, lose: { close: -8, result: ['{n} wished they had never told you. The secret is still a secret, and now so is your friendship, a little.', '{n} sana hiç anlatmamış olmayı diledi. Sır hâlâ sır; artık dostluğunuz da biraz öyle.'] } } },
    ],
  },
  {
    id: 'fr_move',
    who: 'friend',
    category: 'random',
    ages: [20, 75],
    once: true,
    title: ['{n} is moving to another country.', '{n} başka bir ülkeye taşınıyor.'],
    text: ['A job, a fresh start, a one-way ticket. The farewell party is on Saturday.', 'Bir iş, yeni bir başlangıç, tek yön bir bilet. Veda partisi cumartesi.'],
    options: [
      { id: 'party', label: ['Throw the party yourself', 'Partiyi sen ver'], usd: -100, close: 10, stats: { happiness: 2 }, result: ['You threw a party with a map on the wall and everyone wrote where {n} should visit. You have a standing invitation now.', 'Duvarda bir harita olan bir parti verdin; herkes {gen} gezmesi gereken yerleri yazdı. Artık senin de her zaman geçerli bir davetin var.'] },
      { id: 'go', label: ['Go, and promise to visit', 'Git ve ziyaret edeceğine söz ver'], close: 5, stats: { happiness: 1 }, result: ['You hugged at the door and promised to visit. You meant it. Whether you will is next year\'s question.', 'Kapıda sarıldınız ve ziyarete gideceğine söz verdin. Ciddiydin. Gidip gitmeyeceğin seneye ait bir soru.'] },
    ],
  },
];

// ------------------------------------------------------------------ exes

const EX: Ev[] = [
  {
    id: 'ex_late_text',
    who: 'ex',
    category: 'love',
    ages: [18, 60],
    title: ['A message from {n}, at midnight: "hey. you up?"', 'Gece yarısı {abl} bir mesaj: "selam. uyanık mısın?"'],
    text: ['Years of silence, and then four words.', 'Yıllarca sessizlik ve ardından üç kelime.'],
    options: [
      { id: 'ignore', label: ['Ignore it and sleep', 'Görmezden gel ve uyu'], stats: { happiness: 2 }, result: ['You put the phone face down and slept like a person with excellent judgement.', 'Telefonu ters çevirdin ve sağduyusu yerinde biri gibi uyudun.'] },
      { id: 'reply', label: ['Reply', 'Cevap ver'], roll: { p: 0.5, win: { stats: { happiness: 2 }, result: ['An hour of messages, mostly about how weird life is. Then a polite goodnight. It was nice, and it was enough.', 'Bir saat mesajlaştınız, çoğunlukla hayatın ne kadar tuhaf olduğu hakkında. Sonra kibar bir iyi geceler. Güzeldi ve yeterdi.'] }, lose: { stats: { happiness: -4 }, result: ['By two in the morning you were arguing about something from years ago. Nothing changes.', 'Gece ikide yıllar önceki bir şey hakkında tartışıyordunuz. Hiçbir şey değişmiyor.'] } } },
      { id: 'block', label: ['Block the number', 'Numarayı engelle'], stats: { happiness: 1 }, result: ['Blocked. A small click, a large relief.', 'Engellendi. Küçük bir tık, büyük bir rahatlama.'] },
    ],
  },
  {
    id: 'ex_wedding',
    who: 'ex',
    category: 'love',
    ages: [22, 70],
    once: true,
    pool: (c, q) => c.h.ageOf(q) >= 22,
    title: ['{n} is getting married, and you are invited.', '{n} evleniyor ve sen de davetlisin.'],
    text: ['A heavy card, a gold envelope, and a handwritten note: "It would mean a lot."', 'Kalın bir kart, altın yaldızlı bir zarf ve el yazısıyla bir not: "Gelirsen çok sevinirim."'],
    options: [
      { id: 'go', label: ['Go, and be gracious', 'Git ve zarafetini koru'], usd: -100, stats: { happiness: 3 }, result: ['You danced, you toasted, and you found that you were genuinely happy for {n}. Growing up is strange.', 'Dans ettin, kadeh kaldırdın ve {n} için gerçekten mutlu olduğunu fark ettin. Büyümek tuhaf bir şey.'] },
      { id: 'gift', label: ['Send a gift with regrets', 'Bir hediye gönder, gelemeyeceğini bildir'], usd: -50, stats: { happiness: 1 }, result: ['A nice gift and a kind card. Some chapters close best by post.', 'Güzel bir hediye ve nazik bir kart. Bazı bölümler en iyi postayla kapanır.'] },
      { id: 'no', label: ['Do not reply', 'Cevap verme'], stats: { happiness: -1 }, result: ['The card is in a drawer. You think about it more than you would like.', 'Kart bir çekmecede. İstediğinden daha çok düşünüyorsun.'] },
    ],
  },
  {
    id: 'ex_supermarket',
    who: 'ex',
    category: 'love',
    ages: [18, 90],
    title: ['You run into {n} at the supermarket.', 'Süpermarkette {dat} rastladın.'],
    text: ['Frozen food aisle. You are holding ice cream and wearing the worst clothes you own.', 'Dondurulmuş gıda reyonu. Elinde dondurma var ve sahip olduğun en kötü kıyafetler üstünde.'],
    options: [
      { id: 'chat', label: ['Chat like grown-ups', 'Yetişkinler gibi sohbet et'], stats: { happiness: 2 }, result: ['Five minutes of "you look well" and "how is your mother". It was fine. It was actually fine.', 'Beş dakika boyunca "İyi görünüyorsun" ve "Annen nasıl". İyiydi. Gerçekten iyiydi.'] },
      { id: 'hide', label: ['Hide behind the frozen peas', 'Dondurulmuş bezelyelerin arkasına saklan'], stats: { happiness: -1 }, result: ['You hid for nine minutes. Your ice cream melted. {n} saw you anyway and waved.', 'Dokuz dakika saklandın. Dondurman eridi. {n} seni yine de gördü ve el salladı.'] },
    ],
  },
  {
    id: 'ex_box',
    who: 'ex',
    category: 'love',
    ages: [18, 70],
    once: true,
    title: ['A box from {n} arrives on your doorstep.', 'Kapına {abl} bir koli geldi.'],
    text: ['Your things, years later: a jumper, three books, a mug with a joke on it that is no longer funny.', 'Yıllar sonra eşyaların: bir kazak, üç kitap ve üstündeki şaka artık komik olmayan bir kupa.'],
    options: [
      { id: 'keep', label: ['Keep the mug', 'Kupayı sakla'], stats: { happiness: 2 }, result: ['You kept the mug. The joke is funny again, a little, in a different way.', 'Kupayı sakladın. Şaka yeniden komik, biraz, başka bir şekilde.'] },
      { id: 'donate', label: ['Give it all away', 'Hepsini bağışla'], stats: { happiness: 3 }, result: ['You gave the box to a charity shop without opening it twice. Lighter, in every way.', 'Koliyi iki kere açmadan bir yardım mağazasına verdin. Her anlamda daha hafif.'] },
    ],
  },
  {
    id: 'ex_again',
    who: 'ex',
    category: 'love',
    ages: [22, 75],
    once: true,
    when: single,
    title: ['{n} wants to try again.', '{n} yeniden denemek istiyor.'],
    text: ['Over coffee, nervous, very sure. "We were young. We are not now."', 'Bir kahve eşliğinde, gergin ama çok emin. "Gençtik. Artık değiliz."'],
    options: [
      { id: 'try', label: ['Give it a chance', 'Bir şans ver'], roll: { p: 0.4, win: { stats: { happiness: 6 }, apply: (c, id) => { const r = c.p.relations.find((x) => x.personId === id); if (r) { c.h.setKind(id, 'partner'); r.closeness = Math.max(r.closeness, 60); } }, result: ['It was different this time. Slower, kinder. You are together again, and this time it fits.', 'Bu sefer farklıydı. Daha yavaş, daha nazik. Yeniden birliktesiniz ve bu sefer oturuyor.'] }, lose: { stats: { happiness: -4 }, result: ['Three dates, and then the same old argument, word for word. You both laughed, sadly, and let it go for good.', 'Üç buluşma, sonra kelimesi kelimesine aynı eski kavga. İkiniz de hüzünle güldünüz ve bu sefer tamamen bıraktınız.'] } } },
      { id: 'closure', label: ['Thank {acc} and say no', '{Dat} teşekkür et ve hayır de'], stats: { happiness: 2 }, result: ['"I am glad we talked." You meant it. It was the ending you never got the first time.', '"Konuştuğumuza sevindim." Ciddiydin. İlk seferinde hiç yaşamadığın bir sondu bu.'] },
    ],
  },
];

export const socialEvents: EventDef[] = [...WORK, ...RIVAL, ...FRIEND, ...EX].map(ev);

/** For tests and the playtest scripts. */
export const socialState = peekSocial;
