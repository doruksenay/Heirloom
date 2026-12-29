import type { Ctx, EventDef } from '../types';
import type { StatKey } from '../../engine/types';
import type { HeirloomInstance } from '../../engine/types';
import { inMourning } from '../../engine/context';
import { cap, wage, earnOrPay } from './util';
import { holdsItYet, owned, words, type HeirloomType } from './heirloom-words';
import { hasGrandkids, trHome } from './events-flavour';

// Heirloom moments (content plan batch 3): small, everyday scenes with whatever heirloom the family owns, between
// the big heirloom beats (events-heirloom.ts). Each picks one owned heirloom in setup (one rng call, the same in
// both languages) and words itself with that heirloom's nouns:
//   {it}  "the mantel clock"  / "masa saati"        {It} the same, capitalised
//   {w}   "mantel clock"      / "masa saati"        (after "your", "an old")
//   {acc} "the mantel clock"  / "masa saatini"      {dat} … / "masa saatine"   {gen} … / "masa saatinin"
//   {poss} "your mantel clock" / "masa saatin"      {possAcc} "your mantel clock" / "masa saatini"
//   {y}   the current year
// Spacing: their own flag, at least six years apart in a life, three years clear of a big beat, none in mourning.

type Pair = [string, string];

interface MomentOption {
  id: string;
  label: Pair;
  stats?: Partial<Record<StatKey, number>>;
  /** US dollars before the wage factor; negative costs money and needs it. */
  usd?: number;
  legacy?: number;
  /** A line added to the heirloom's story (it stays with the heirloom for every later life). */
  story?: Pair;
  tone?: 'good' | 'bad';
  result: Pair;
}

interface Moment {
  id: string;
  ages: [number, number];
  types?: readonly HeirloomType[];
  when?: (c: Ctx) => boolean;
  /** Relative weight inside the moments (default 10). */
  w?: number;
  title: Pair;
  text: Pair;
  options: MomentOption[];
}

const FLAG = 'hl_moment';
const BEAT = 'hl_beat';

const itemOf = (c: Ctx): HeirloomInstance | undefined => c.s.dynasty.heirlooms.find((x) => x.uid === c.vars.hid);

function fill(c: Ctx, [en, tr]: Pair): string {
  const it = itemOf(c) ?? c.s.dynasty.heirlooms[0];
  const w = it ? words(it) : undefined;
  if (!w) return c.t(en, tr);
  const enMap: Record<string, string> = {
    it: `the ${w.en}`,
    It: `The ${w.en}`,
    w: w.en,
    acc: `the ${w.en}`,
    dat: `the ${w.en}`,
    gen: `the ${w.en}'s`,
    Gen: `The ${w.en}'s`,
    Acc: `The ${w.en}`,
    poss: `your ${w.en}`,
    possAcc: `your ${w.en}`,
    y: String(c.s.year),
  };
  const trMap: Record<string, string> = {
    it: w.nom,
    It: cap(w.nom),
    w: w.nom,
    acc: w.acc,
    dat: w.dat,
    gen: w.gen,
    Gen: cap(w.gen),
    Acc: cap(w.acc),
    poss: w.poss,
    possAcc: w.possAcc,
    bay: trHome(c) ? 'bayram' : 'yılbaşı', // the family holiday, outside a Turkish home (#46)
    y: String(c.s.year),
  };
  const sub = (s: string, m: Record<string, string>) => s.replace(/\{(It|it|w|acc|Acc|dat|gen|Gen|poss|possAcc|y|bay)\}/g, (_, k: string) => m[k]);
  return c.t(sub(en, enMap), sub(tr, trMap));
}

const gap = (c: Ctx, flag: string, fallback: number) => c.s.year - (c.p.flags[flag] ?? fallback);

function moment(m: Moment): EventDef {
  const base = (m.w ?? 10) * 2.5;
  return {
    id: `base.hlm_${m.id}`,
    category: 'heirloom',
    minAge: m.ages[0],
    maxAge: m.ages[1],
    once: true,
    weight: (c) => {
      if (inMourning(c.s) || !holdsItYet(c)) return 0;
      if (!owned(c, m.types).length) return 0;
      if (m.when && !m.when(c)) return 0;
      if (gap(c, FLAG, c.p.birthYear + 12) < 6 || gap(c, BEAT, c.p.birthYear) < 3) return 0;
      return base;
    },
    setup: (c) => {
      const list = owned(c, m.types);
      c.vars.hid = list.length ? c.rng.pick(list).uid : '';
      c.h.flag(FLAG);
    },
    title: (c) => fill(c, m.title),
    text: (c) => fill(c, m.text),
    choices: m.options.map((o) => ({
      id: o.id,
      label: (c: Ctx) => fill(c, o.label),
      tone: o.tone,
      requires: (o.usd ?? 0) < 0 ? (c: Ctx) => c.p.money >= wage(c, -(o.usd ?? 0)) : undefined,
      requiresLabel: (o.usd ?? 0) < 0 ? 'Not enough money' : undefined,
      resolve: (c: Ctx) => {
        for (const [k, d] of Object.entries(o.stats ?? {}) as [StatKey, number][]) c.h.stat(k, d);
        if (o.usd) c.h.money(earnOrPay(c, o.usd));
        if (o.legacy) c.s.dynasty.legacyScore = Math.max(0, c.s.dynasty.legacyScore + o.legacy);
        const it = itemOf(c);
        if (o.story && it) it.story.push(fill(c, o.story));
        return fill(c, o.result);
      },
    })),
  };
}

const hasKids = (c: Ctx) => c.h.relatives('child').length > 0;
const hasPartner = (c: Ctx) => !!c.h.partner();
const hasSibling = (c: Ctx) => c.h.relatives('sibling').length > 0;

const MOMENTS: Moment[] = [
  {
    id: 'polish',
    ages: [20, 90],
    title: ['A slow Sunday with {it}.', 'Ağır akan bir pazar, bir de {it}.'],
    text: ['You take {acc} down to clean it properly, the way nobody has in years.', '{acc} yıllardır kimsenin yapmadığı gibi, adamakıllı temizlemek için yerinden indiriyorsun.'],
    options: [
      { id: 'careful', label: ['Take your time with it', 'Acele etme, özenle temizle'], stats: { happiness: 3 }, story: ['Cleaned with great care on a quiet Sunday in {y}.', '{y} yılında sakin bir pazar günü özenle temizlendi.'], result: ['Two hours, a soft cloth and a lot of thinking about the people who held it. It looks younger than you.', 'İki saat, yumuşak bir bez ve onu tutan insanlar hakkında uzun uzun düşünceler. Senden daha genç görünüyor.'] },
      { id: 'quick', label: ['A quick dust and back on the shelf', 'Hızlıca tozunu al, yerine koy'], stats: { happiness: 1 }, result: ['A quick dust. Good enough. It has survived worse than a busy week.', 'Hızlıca tozunu aldın. Yeter de artar. Yoğun bir haftadan beterlerini atlattı.'] },
    ],
  },
  {
    id: 'insurance',
    ages: [28, 85],
    title: ['The insurance company wants a photo of {it}.', 'Sigorta şirketi {gen} fotoğrafını istiyor.'],
    text: ['Your home policy renewal asks about "items of special value". There is a box to tick, and a fee.', 'Konut sigortası yenilemesinde "özel değerli eşyalar" diye bir bölüm var. İşaretlenecek bir kutu ve bir ek ücret.'],
    options: [
      { id: 'insure', label: ['Insure it properly', 'Düzgünce sigortalat'], usd: -120, stats: { happiness: 2 }, story: ['Insured for the first time in {y}.', '{y} yılında ilk kez sigortalandı.'], result: ['Photographed from four sides and insured. You sleep a little better, and so, apparently, does the insurer.', 'Dört yanından fotoğraflandı ve sigortalandı. Biraz daha rahat uyuyorsun; sigortacı da öyle anlaşılan.'] },
      { id: 'skip', label: ['It is priceless anyway', 'Zaten paha biçilmez'], result: ['You left the box empty. Some things are not about money. You hope nothing tests that theory.', 'Kutuyu boş bıraktın. Bazı şeyler parayla ilgili değil. Umarım hiçbir şey bu teoriyi sınamaz.'] },
    ],
  },
  {
    id: 'tv_show',
    ages: [25, 90],
    w: 8,
    title: ['An antiques show is filming in your town.', 'Bir antika programı senin şehrinde çekim yapıyor.'],
    text: ['People are queueing round the block with their attics. A friend says you should bring {acc}.', 'İnsanlar tavan aralarıyla birlikte sokağın sonuna kadar kuyruk olmuş. Bir arkadaşın {acc} götürmen gerektiğini söylüyor.'],
    options: [
      { id: 'go', label: ['Bring it and queue', 'Götür ve kuyruğa gir'], stats: { happiness: 4 }, legacy: 2, story: ['Shown on a television antiques programme in {y}.', '{y} yılında televizyondaki bir antika programında gösterildi.'], result: ['Four hours in the queue, ninety seconds on camera. The expert was kind about its age and very interested in its story. Your aunt recorded it twice.', 'Dört saat kuyruk, doksan saniye kamera. Uzman yaşı konusunda nazikti, hikâyesiyle ise çok ilgilendi. Teyzen bölümü iki kere kaydetti.'] },
      { id: 'no', label: ['Keep it at home', 'Evde kalsın'], result: ['You watched the episode at home. Somebody had a vase worth a house. You looked at {acc} and felt no envy at all.', 'Bölümü evde izledin. Birinin ev fiyatına bir vazosu varmış. {dat} baktın ve hiç kıskanmadın.'] },
    ],
  },
  {
    id: 'move_box',
    ages: [22, 85],
    title: ['Moving day. Which box is {it} in?', 'Taşınma günü. {It} hangi kutuda?'],
    text: ['Forty boxes, all labelled "misc". The movers are leaving in ten minutes.', 'Kırk koli, hepsinin üstünde "çeşitli" yazıyor. Nakliyeciler on dakikaya çıkıyor.'],
    options: [
      { id: 'search', label: ['Open every box until you find it', 'Bulana kadar bütün kolileri aç'], stats: { happiness: -1 }, result: ['Box thirty-eight. Wrapped in a towel, next to the toaster. Someone in the past was very wise, or very tired.', 'Otuz sekizinci koli. Bir havluya sarılmış, tost makinesinin yanında. Geçmişteki biri ya çok akıllıymış ya da çok yorgun.'] },
      { id: 'trust', label: ['Trust that it is somewhere', 'Bir yerlerde olduğuna güven'], stats: { happiness: 1 }, result: ['It turned up three weeks later in the box marked "bathroom". Nobody can explain this.', 'Üç hafta sonra "banyo" yazan kolide çıktı. Bunu kimse açıklayamıyor.'] },
    ],
  },
  {
    id: 'kid_question',
    ages: [28, 70],
    when: hasKids,
    title: ['"Why is {it} so special?"', '"{It} neden bu kadar özel?"'],
    text: ['Your child asks in the middle of dinner, with ketchup on one cheek and real curiosity in both eyes.', 'Çocuğun bunu yemeğin ortasında soruyor; bir yanağında ketçap, iki gözünde gerçek bir merak.'],
    options: [
      { id: 'tell', label: ['Tell the whole story', 'Bütün hikâyeyi anlat'], stats: { happiness: 3 }, legacy: 1, result: ['Dinner went cold. Nobody minded. Your child retold it at school the next day, with improvements.', 'Yemek soğudu. Kimse aldırmadı. Çocuğun ertesi gün okulda hikâyeyi, biraz da süsleyerek anlattı.'] },
      { id: 'later', label: ['"When you are older."', '"Büyüyünce anlatırım."'], result: ['"You always say that." They are right. You make a note to fix it.', '"Hep böyle diyorsun." Haklı. Bunu düzeltmek için kendine not alıyorsun.'] },
    ],
  },
  {
    id: 'school_project',
    ages: [30, 65],
    when: hasKids,
    title: ['A school project on "an object with a history".', '"Geçmişi olan bir eşya" konulu bir okul ödevi.'],
    text: ['Your child wants to take {acc} to school for show and tell.', 'Çocuğun {acc} sınıfta göstermek için okula götürmek istiyor.'],
    options: [
      { id: 'yes', label: ['Let them take it, carefully', 'Dikkat etmek şartıyla götürsün'], stats: { happiness: 3 }, story: ['Taken to school for a history project in {y}. Came back with a gold star.', '{y} yılında bir tarih ödevi için okula götürüldü. Altın yıldızla döndü.'], result: ['It came home in one piece with a gold star sticker on the case. You have decided the sticker is part of it now.', 'Tek parça halinde, kutusunda altın yıldız çıkartmasıyla döndü. Çıkartmanın artık ona dahil olduğuna karar verdin.'] },
      { id: 'photo', label: ['Send a photo instead', 'Onun yerine fotoğrafını gönder'], stats: { happiness: 1 }, result: ['A photo and a page of notes in your handwriting. The teacher read the notes aloud. Your child was mortified and proud.', 'Bir fotoğraf ve senin el yazınla bir sayfa not. Öğretmen notları yüksek sesle okudu. Çocuğun hem utandı hem gurur duydu.'] },
    ],
  },
  {
    id: 'stranger_knows',
    ages: [25, 90],
    w: 7,
    title: ['A visitor goes quiet in front of {it}.', 'Bir misafir {gen} önünde susup kalıyor.'],
    text: ['"My grandmother had one exactly like this," they say, and their voice wobbles a little.', '"Babaannemin de tıpkı böyle bir tane vardı," diyor; sesi hafifçe titriyor.'],
    options: [
      { id: 'listen', label: ['Make tea and listen', 'Çay koy ve dinle'], stats: { happiness: 3 }, result: ['An hour of someone else\'s family stories. They left lighter, and you learned two things about {acc} you did not know.', 'Bir saat boyunca başka bir ailenin hikâyeleri. Hafiflemiş olarak gitti; sen de {dat} dair bilmediğin iki şey öğrendin.'] },
      { id: 'nod', label: ['Nod politely', 'Kibarca başını salla'], result: ['You nodded. They nodded. The moment passed, like a train you could have taken.', 'Başını salladın. O da salladı. An, binebileceğin bir tren gibi geçip gitti.'] },
    ],
  },
  {
    id: 'cousin_claim',
    ages: [30, 85],
    w: 8,
    title: ['A cousin says {it} was promised to their side of the family.', 'Bir kuzenin, {gen} aslında kendi tarafına sözü verildiğini söylüyor.'],
    text: ['They have a story, a vague memory and a lot of confidence. You have the thing itself.', 'Elinde bir hikâye, bulanık bir anı ve epey özgüven var. Sende ise eşyanın kendisi.'],
    options: [
      { id: 'share', label: ['Offer to share it a few years at a time', 'Birkaç yılda bir dönüşümlü paylaşmayı öner'], stats: { happiness: 2 }, legacy: 1, result: ['They were so surprised by the offer that they said no, and you are friends again.', 'Teklife öyle şaşırdı ki hayır dedi; yeniden arkadaşsınız.'] },
      { id: 'firm', label: ['Politely, firmly, no', 'Kibar ama kararlı bir hayır'], stats: { happiness: -1 }, result: ['You stood your ground. Family gatherings will be a degree cooler for a while.', 'Geri adım atmadın. Aile toplantıları bir süre bir derece daha soğuk geçecek.'] },
      { id: 'papers', label: ['Dig out the old letters to settle it', 'Meseleyi çözmek için eski mektupları çıkar'], stats: { smarts: 2 }, result: ['The letters settled it, in your favour, and also revealed that your great-aunt was much funnier than anyone remembered.', 'Mektuplar meseleyi senin lehine çözdü; ayrıca büyük teyzenin herkesin hatırladığından çok daha komik biri olduğunu ortaya çıkardı.'] },
    ],
  },
  {
    id: 'write_down',
    ages: [45, 95],
    title: ['Nobody has ever written down the story of {it}.', '{Gen} hikâyesini şimdiye kadar kimse yazıya dökmemiş.'],
    text: ['It lives in a few memories, some of them yours. Memories are not a filing system.', 'Birkaç kişinin hafızasında yaşıyor, bazıları da senin. Hafıza bir arşiv değil.'],
    options: [
      { id: 'write', label: ['Write it all down by hand', 'Hepsini elle yaz'], stats: { smarts: 2, happiness: 2 }, legacy: 3, story: ['In {y}, its whole story was written down by hand and tucked in beside it.', '{y} yılında bütün hikâyesi elle yazıldı ve yanına konuldu.'], result: ['Six pages, three crossings-out, one coffee ring. It is the most important thing you have written.', 'Altı sayfa, üç karalama, bir kahve lekesi. Şimdiye kadar yazdığın en önemli şey.'] },
      { id: 'record', label: ['Record yourself telling it', 'Anlatırken kendini kaydet'], stats: { happiness: 2 }, legacy: 2, story: ['A recording of its story was made in {y}.', '{y} yılında hikâyesinin bir ses kaydı yapıldı.'], result: ['Twenty minutes of your voice, two long pauses and a dog barking. Perfect.', 'Yirmi dakika senin sesin, iki uzun sessizlik ve havlayan bir köpek. Kusursuz.'] },
      { id: 'someday', label: ['Someday', 'Bir gün'], result: ['Someday. It is the busiest day of the year.', 'Bir gün. Yılın en yoğun günü.'] },
    ],
  },
  {
    id: 'museum_letter',
    ages: [35, 90],
    w: 6,
    title: ['A local museum asks to borrow {acc} for an exhibition.', 'Yerel bir müze bir sergi için {acc} ödünç istiyor.'],
    text: ['"Everyday Treasures: Objects Families Kept". Three months, behind glass, with a little card.', '"Gündelik Hazineler: Ailelerin Sakladığı Eşyalar". Üç ay, camın arkasında, küçük bir kartla.'],
    options: [
      { id: 'lend', label: ['Lend it', 'Ödünç ver'], stats: { happiness: 4 }, legacy: 3, story: ['Shown in a museum exhibition in {y}, with a little card telling its story.', '{y} yılında bir müze sergisinde, hikâyesini anlatan küçük bir kartla sergilendi.'], result: ['You visited it four times. Once you stood near a stranger reading the card and did not say a word. It was wonderful.', 'Dört kere ziyaretine gittin. Bir keresinde kartı okuyan bir yabancının yanında durdun ve tek kelime etmedin. Harikaydı.'] },
      { id: 'no', label: ['It stays home', 'Evde kalsın'], result: ['It stays home. Its exhibition is the kitchen, and the visitors are family.', 'Evde kalıyor. Onun sergisi mutfak, ziyaretçileri de aile.'] },
    ],
  },
  {
    id: 'fake_online',
    ages: [25, 80],
    w: 7,
    title: ['Someone online is selling "the same one" as {it}.', 'İnternette biri {gen} "aynısını" satıyor.'],
    text: ['Same look, same age, they claim. The price is either a bargain or a joke.', 'Aynı görünüm, aynı yaş, öyle diyor. Fiyat ya kelepir ya da şaka.'],
    options: [
      { id: 'compare', label: ['Compare the photos closely', 'Fotoğrafları dikkatle karşılaştır'], stats: { smarts: 2 }, result: ['It is a copy, and not a good one. You now know three details about {acc} that prove it, and you feel like a detective.', 'Bir kopya, hem de iyisi değil. Artık bunu kanıtlayan, {gen} üç ayrıntısını biliyorsun ve kendini dedektif gibi hissediyorsun.'] },
      { id: 'ignore', label: ['Close the tab', 'Sekmeyi kapat'], result: ['Yours is the only one that matters. You closed the tab.', 'Önemli olan tek tanesi seninki. Sekmeyi kapattın.'] },
    ],
  },
  {
    id: 'power_cut',
    ages: [15, 95],
    title: ['A power cut, a candle, and {it}.', 'Elektrik kesintisi, bir mum ve {it}.'],
    text: ['No screens, no lights. In the candlelight it looks the way it must have looked a hundred years ago.', 'Ekran yok, ışık yok. Mum ışığında yüz yıl önce nasıl görünüyorsa öyle görünüyor.'],
    options: [
      { id: 'sit', label: ['Sit with it and remember', 'Yanında otur ve hatırla'], stats: { happiness: 3 }, result: ['The lights came back after two hours. You were almost sorry.', 'Işıklar iki saat sonra geldi. Neredeyse üzüldün.'] },
      { id: 'stories', label: ['Gather everyone for stories', 'Herkesi hikâye için topla'], stats: { happiness: 3 }, legacy: 1, result: ['By candlelight every family story sounds a little more true. The best power cut in years.', 'Mum ışığında her aile hikâyesi biraz daha gerçek gibi geliyor. Yılların en güzel elektrik kesintisi.'] },
    ],
  },
  {
    id: 'cat_shelf',
    ages: [18, 90],
    title: ['Something on the shelf next to {it} just fell.', '{Gen} yanındaki raftan bir şey düştü.'],
    text: ['You hear it from the next room: a crash, and then a very guilty silence.', 'Yan odadan duyuyorsun: bir şangırtı, ardından çok suçlu bir sessizlik.'],
    options: [
      { id: 'run', label: ['Run', 'Koş'], stats: { health: -1 }, result: ['A vase, not {it}. You stubbed your toe on the way, so something did get broken after all.', 'Bir vazoymuş, {it} değil. Yolda ayak parmağını çarptın; yani bir şey yine de kırıldı.'] },
      { id: 'move', label: ['Move it somewhere safer, today', 'Bugün daha güvenli bir yere kaldır'], stats: { happiness: 1 }, story: ['Moved to a safer place in {y} after a near miss on the shelf.', '{y} yılında raftaki bir ramak kaladan sonra daha güvenli bir yere kaldırıldı.'], result: ['It has a new home, higher up and away from elbows, tails and gravity.', 'Artık yeni bir yeri var: daha yukarıda, dirseklerden, kuyruklardan ve yerçekiminden uzakta.'] },
    ],
  },
  {
    id: 'dream',
    ages: [30, 95],
    w: 6,
    title: ['You dreamt about {it} last night.', 'Dün gece {it} rüyana girdi.'],
    text: ['Someone you have lost was holding it in the dream, and said something you could not quite hear.', 'Rüyada kaybettiğin biri onu elinde tutuyordu ve tam duyamadığın bir şey söyledi.'],
    when: (c) => c.s.dynasty.lives.length > 0,
    options: [
      { id: 'call', label: ['Call a relative and talk about it', 'Bir akrabanı ara ve anlat'], stats: { happiness: 3 }, result: ['They had dreamt something similar years ago. You talked for an hour and both felt less alone.', 'O da yıllar önce benzer bir rüya görmüş. Bir saat konuştunuz ve ikiniz de kendinizi daha az yalnız hissettiniz.'] },
      { id: 'keep', label: ['Keep it to yourself', 'Kendine sakla'], stats: { happiness: 1 }, result: ['You held {acc} for a while in the morning. That was enough.', 'Sabah bir süre {acc} elinde tuttun. Bu yetti.'] },
    ],
  },
  {
    id: 'partner_eye',
    ages: [22, 70],
    when: hasPartner,
    title: ['Your partner thinks {it} would look better somewhere else.', 'Partnerin {gen} başka bir yerde daha iyi duracağını düşünüyor.'],
    text: ['"Somewhere else" turns out to mean the loft.', '"Başka bir yer" meğer tavan arası demekmiş.'],
    options: [
      { id: 'compromise', label: ['Find a third place together', 'Birlikte üçüncü bir yer bulun'], stats: { happiness: 2 }, result: ['A new corner, a new lamp, a new truce. It looks better there. You will not be saying so.', 'Yeni bir köşe, yeni bir lamba, yeni bir ateşkes. Orada daha iyi duruyor. Bunu söylemeyeceksin.'] },
      { id: 'stand', label: ['It stays exactly where it is', 'Olduğu yerde kalıyor'], stats: { happiness: -1 }, result: ['It stays. The discussion will return every spring, like the swallows.', 'Kalıyor. Bu tartışma her bahar kırlangıçlar gibi geri gelecek.'] },
    ],
  },
  {
    id: 'grandkid_hold',
    ages: [50, 95],
    when: hasGrandkids,
    title: ['Your grandchild asks to hold {acc}.', 'Torunun {acc} tutmak istiyor.'],
    text: ['Small hands, big eyes, and a promise to be "very, very careful".', 'Küçük eller, kocaman gözler ve "çok ama çok dikkatli" olacağına dair bir söz.'],
    options: [
      { id: 'let', label: ['Let them, with your hands underneath', 'Ellerin altında olmak şartıyla tutsun'], stats: { happiness: 4 }, legacy: 1, story: ['Held by the youngest of the family for the first time in {y}.', '{y} yılında ailenin küçüklerinden biri onu ilk kez eline aldı.'], result: ['They held it as if it were made of air. For a second you saw your own childhood in their face.', 'Onu havadan yapılmış gibi tuttu. Bir anlığına onun yüzünde kendi çocukluğunu gördün.'] },
      { id: 'look', label: ['Look, but no touching yet', 'Bak ama henüz dokunma'], stats: { happiness: 1 }, result: ['"When you are bigger," you said. They measured themselves against the door frame that evening.', '"Biraz daha büyüyünce," dedin. O akşam kendini kapı pervazında ölçtü.'] },
    ],
  },
  {
    id: 'next_keeper',
    ages: [55, 95],
    when: (c) => c.h.relatives('child').length >= 2,
    title: ['Who gets {it} after you?', 'Senden sonra {it} kime kalacak?'],
    text: ['Two of your children have each, separately and very casually, mentioned it this year.', 'Çocuklarından ikisi bu yıl, ayrı ayrı ve çok rastgeleymiş gibi, ondan bahsetti.'],
    options: [
      { id: 'talk', label: ['Talk it through with them together', 'Hepsiyle birlikte konuş'], stats: { happiness: 2 }, legacy: 2, result: ['An awkward hour that ended in laughter and a plan. That is the whole job of a family, really.', 'Kahkahayla ve bir planla biten tuhaf bir saat. Aslında bir ailenin bütün işi bu.'] },
      { id: 'will', label: ['Write it into your will', 'Vasiyetine yaz'], usd: -150, stats: { happiness: 1 }, result: ['A lawyer, a paragraph, a signature. Settled, and nobody has to ask again.', 'Bir avukat, bir paragraf, bir imza. Karar verildi; kimsenin bir daha sormasına gerek yok.'] },
      { id: 'decide_later', label: ['"It will sort itself out."', '"Kendiliğinden çözülür."'], result: ['It will not sort itself out. But that is next year\'s problem.', 'Kendiliğinden çözülmeyecek. Ama bu, seneye ait bir dert.'] },
    ],
  },
  {
    id: 'sibling_memory',
    ages: [25, 90],
    when: hasSibling,
    title: ['You and your sibling remember the story of {it} differently.', 'Kardeşinle {gen} hikâyesini farklı hatırlıyorsunuz.'],
    text: ['Very differently. One version has a war in it. The other has a picnic.', 'Hem de çok farklı. Birinde bir savaş var. Diğerinde bir piknik.'],
    options: [
      { id: 'laugh', label: ['Agree that both are true', 'İkisinin de doğru olduğunda anlaşın'], stats: { happiness: 3 }, result: ['A war and a picnic. Families are like that.', 'Bir savaş ve bir piknik. Aileler böyledir.'] },
      { id: 'prove', label: ['Find out who is right', 'Kim haklı, bul'], stats: { smarts: 2 }, result: ['You were both wrong. It was a wedding. There was a fight at the wedding, and a picnic after it.', 'İkiniz de yanılmışsınız. Bir düğünmüş. Düğünde kavga çıkmış, ardından da piknik yapılmış.'] },
    ],
  },
  {
    id: 'photo_shoot',
    ages: [18, 80],
    title: ['Someone wants to photograph {acc} for a magazine.', 'Biri bir dergi için {gen} fotoğrafını çekmek istiyor.'],
    text: ['A small interiors magazine is doing a feature on "homes with history". They saw it through your window.', 'Küçük bir dekorasyon dergisi "geçmişi olan evler" diye bir dosya hazırlıyor. Pencereden görmüşler.'],
    w: 6,
    options: [
      { id: 'yes', label: ['Let them in', 'İçeri al'], stats: { happiness: 3 }, story: ['Photographed for a magazine in {y}.', '{y} yılında bir dergi için fotoğraflandı.'], result: ['Half a page, a nice caption, and your messy bookshelf in the background forever.', 'Yarım sayfa, güzel bir açıklama ve arka planda sonsuza kadar senin dağınık kitaplığın.'] },
      { id: 'no', label: ['No thank you', 'Hayır, teşekkürler'], result: ['They photographed your neighbour\'s fridge instead. It was in the magazine. It looked great.', 'Onun yerine komşunun buzdolabını çektiler. Dergiye girdi. Çok güzel görünüyordu.'] },
    ],
  },
  {
    id: 'burglary',
    ages: [25, 90],
    w: 6,
    title: ['Someone broke in while you were out.', 'Sen dışarıdayken eve hırsız girmiş.'],
    text: ['Drawers open, the TV gone. Your heart is in your mouth as you go to check on {acc}.', 'Çekmeceler açık, televizyon yok. {Acc} kontrol etmeye giderken yüreğin ağzında.'],
    options: [
      { id: 'safe', label: ['Check', 'Kontrol et'], stats: { happiness: -2 }, story: ['Survived a burglary in {y}: the thieves took the television and left it behind.', '{y} yılında bir hırsızlığı atlattı: hırsızlar televizyonu alıp onu bıraktılar.'], result: ['Still there. The thieves did not know what it was. You have never been so grateful for burglars with no taste.', 'Hâlâ yerinde. Hırsızlar ne olduğunu anlamamış. Zevksiz hırsızlara hiç bu kadar minnettar olmamıştın.'] },
    ],
  },
  {
    id: 'restore_video',
    ages: [20, 75],
    title: ['A video promises to restore anything like {it} "in 10 easy steps".', 'Bir video {it} gibi her şeyi "10 kolay adımda" yenilemeyi vaat ediyor.'],
    text: ['The man in the video has very confident hands. Yours are less sure.', 'Videodaki adamın elleri çok kendinden emin. Seninkiler o kadar değil.'],
    options: [
      { id: 'watch', label: ['Watch it, try nothing', 'İzle, hiçbir şey deneme'], stats: { smarts: 1 }, result: ['You watched all ten steps and did none of them. This is the wisest thing you did all year.', 'On adımın hepsini izledin, hiçbirini yapmadın. Bu yıl yaptığın en akıllıca şey.'] },
      { id: 'pro', label: ['Find a real restorer for a check-up', 'Kontrol için gerçek bir usta bul'], usd: -80, stats: { happiness: 2 }, result: ['The restorer looked it over and said: "Leave it alone, it is in better shape than you are." Fair.', 'Usta şöyle bir baktı ve "Ellemeyin, sizden daha sağlam" dedi. Haklı.'] },
    ],
  },
  {
    id: 'family_tree',
    ages: [30, 90],
    title: ['A family tree website has a photo with {it} in it.', 'Bir soy ağacı sitesinde içinde {gen} göründüğü bir fotoğraf var.'],
    text: ['Uploaded by a distant relative you have never heard of. The people in the photo are smiling at a wedding.', 'Hiç duymadığın uzak bir akraba yüklemiş. Fotoğraftaki insanlar bir düğünde gülümsüyor.'],
    options: [
      { id: 'write', label: ['Message the relative', 'Akrabaya mesaj at'], stats: { happiness: 3 }, legacy: 2, story: ['In {y} an old wedding photo with it turned up online, sent by a distant cousin.', '{y} yılında içinde onun da olduğu eski bir düğün fotoğrafı internette çıktı; uzak bir kuzen göndermişti.'], result: ['A distant cousin, three time zones away, who had been looking for your branch for years. You talk every month now.', 'Üç saat dilimi uzakta, yıllardır senin kolunu arayan uzak bir kuzen. Artık her ay konuşuyorsunuz.'] },
      { id: 'save', label: ['Save the photo quietly', 'Fotoğrafı sessizce kaydet'], stats: { happiness: 1 }, result: ['You saved it and printed it. It sits next to {it} now, which feels right.', 'Kaydettin ve bastırdın. Artık {gen} yanında duruyor; doğru geliyor.'] },
    ],
  },
  {
    id: 'flood',
    ages: [20, 90],
    w: 5,
    title: ['A pipe burst above the room where {it} is kept.', '{Gen} durduğu odanın tavanında bir boru patladı.'],
    text: ['Water is coming through the ceiling in a slow, determined drip.', 'Tavandan yavaş ama kararlı bir şekilde su damlıyor.'],
    options: [
      { id: 'save', label: ['Save {it} first, then the floor', 'Önce {acc} kurtar, sonra yeri'], stats: { health: -1, happiness: 1 }, story: ['Rescued from a burst pipe in {y}, before anything else in the room.', '{y} yılında patlayan bir borudan, odadaki her şeyden önce kurtarıldı.'], result: ['It was dry and wrapped in a blanket before the bucket was even under the drip. Priorities.', 'Kova daha damlanın altına konmadan onu kurulayıp bir battaniyeye sarmıştın. Öncelikler.'] },
      { id: 'plumber', label: ['Call a plumber immediately', 'Hemen tesisatçı çağır'], usd: -200, result: ['The plumber came in forty minutes. {It} got a little damp and a lot of attention afterwards.', 'Tesisatçı kırk dakikada geldi. {It} biraz ıslandı, sonrasında da epey ilgi gördü.'] },
    ],
  },
  {
    id: 'appraiser_call',
    ages: [40, 90],
    w: 6,
    when: (c) => c.p.money < wage(c, 3000),
    title: ['Money is tight, and {it} is worth something.', 'Para sıkışık ve {gen} bir değeri var.'],
    text: ['You catch yourself looking up prices at two in the morning.', 'Gece ikide kendini fiyatlara bakarken yakalıyorsun.'],
    options: [
      { id: 'no', label: ['Close the laptop. Not this.', 'Bilgisayarı kapat. Bu olmaz.'], stats: { happiness: 1 }, legacy: 1, result: ['Not this. You will find the money somewhere else, the hard way, like the people before you did.', 'Bu olmaz. Parayı başka yerden, zor yoldan bulacaksın; senden öncekilerin yaptığı gibi.'] },
      { id: 'ask', label: ['Ask the family for a loan instead', 'Bunun yerine aileden borç iste'], usd: 600, stats: { happiness: -1 }, result: ['It was an uncomfortable phone call. But {it} stays, and the family helped.', 'Rahatsız edici bir telefon konuşmasıydı. Ama {it} kalıyor ve aile yardım etti.'] },
    ],
  },
  {
    id: 'birthday_photo',
    ages: [20, 90],
    title: ['A family photo with {it} in the middle.', 'Ortasında {gen} durduğu bir aile fotoğrafı.'],
    text: ['Everyone is home for once. Someone suggests the same photo the family took a generation ago.', 'Bir kez olsun herkes evde. Biri, ailenin bir kuşak önce çektirdiği fotoğrafın aynısını çekmeyi öneriyor.'],
    options: [
      { id: 'pose', label: ['Recreate the old photo exactly', 'Eski fotoğrafı birebir canlandır'], stats: { happiness: 4 }, legacy: 1, story: ['At the centre of a family photo in {y}, the same pose as a generation before.', '{y} yılında, bir kuşak öncekiyle aynı pozda bir aile fotoğrafının ortasındaydı.'], result: ['Same pose, same spot, different faces. You put the two photos side by side, and everyone went quiet for a moment.', 'Aynı poz, aynı yer, farklı yüzler. İki fotoğrafı yan yana koydun; herkes bir an sustu.'] },
      { id: 'candid', label: ['Just take a messy one', 'Dağınık bir tane çek, yeter'], stats: { happiness: 2 }, result: ['Half the eyes are closed and somebody is mid-sneeze. It is the best photo of the decade.', 'Gözlerin yarısı kapalı, biri tam hapşırıyor. On yılın en güzel fotoğrafı.'] },
    ],
  },
  {
    id: 'lockdown_find',
    ages: [20, 90],
    title: ['Something tucked inside {it} that nobody noticed.', '{Gen} içine sıkıştırılmış, kimsenin fark etmediği bir şey.'],
    text: ['A tiny folded paper, yellow with age. A shopping list? A love note? A secret?', 'Yıllardan sararmış, katlanmış minicik bir kâğıt. Alışveriş listesi mi? Aşk notu mu? Bir sır mı?'],
    options: [
      { id: 'read', label: ['Unfold it', 'Aç'], stats: { happiness: 3 }, story: ['In {y}, a tiny folded note was found tucked inside it: a shopping list, in a hand nobody recognised.', '{y} yılında içinde katlanmış minicik bir not bulundu: kimsenin tanımadığı bir el yazısıyla bir alışveriş listesi.'], result: ['A shopping list: eggs, thread, "something for her birthday". In a hand nobody recognises. The family has been guessing for weeks.', 'Bir alışveriş listesi: yumurta, iplik, "onun doğum günü için bir şey". Kimsenin tanımadığı bir el yazısı. Aile haftalardır tahmin yürütüyor.'] },
      { id: 'leave', label: ['Leave it folded, where it was', 'Katlı kalsın, olduğu yerde'], stats: { happiness: 1 }, result: ['Some secrets have earned their rest. You put it back exactly where it was.', 'Bazı sırlar dinlenmeyi hak etmiştir. Tam bulduğun yere geri koydun.'] },
    ],
  },
  {
    id: 'craft_copy',
    ages: [20, 80],
    title: ['A craftsperson offers to make a copy of {it}.', 'Bir zanaatkâr {gen} bir kopyasını yapmayı öneriyor.'],
    text: ['"One for each of your children," they say, "so nobody has to fight over the real one."', '"Her çocuğunuza bir tane," diyor, "böylece kimse gerçeği için kavga etmez."'],
    when: hasKids,
    options: [
      { id: 'yes', label: ['Order copies', 'Kopyalar sipariş et'], usd: -300, stats: { happiness: 3 }, legacy: 1, result: ['The copies are good. Everyone can tell which one is real anyway, which is somehow the point.', 'Kopyalar güzel. Yine de herkes hangisinin gerçek olduğunu anlıyor; belki de mesele tam bu.'] },
      { id: 'no', label: ['There is only one', 'Bir tane var, o kadar'], result: ['There is only one. That is the whole idea of an heirloom.', 'Bir tane var. Yadigârın bütün olayı da bu zaten.'] },
    ],
  },
  {
    id: 'holiday_out',
    ages: [15, 95],
    title: ['A holiday tradition with {it} at the centre.', 'Ortasında {gen} olduğu bir {bay} geleneği.'],
    text: ['Every year at the holidays it comes out of its place for one evening. This year it is your turn to do it.', 'Her {bay} bir akşamlığına yerinden çıkarılır. Bu yıl sıra sende.'],
    options: [
      { id: 'tradition', label: ['Do it exactly as it was always done', 'Hep yapıldığı gibi yap'], stats: { happiness: 3 }, result: ['Same words, same order, same tears from the same aunt. Perfect.', 'Aynı sözler, aynı sıra, aynı teyzeden aynı gözyaşları. Kusursuz.'] },
      { id: 'new', label: ['Add something new of your own', 'Kendinden yeni bir şey ekle'], stats: { happiness: 3 }, legacy: 1, story: ['A new holiday custom was added to it in {y}.', '{y} yılında ona yeni bir {bay} geleneği eklendi.'], result: ['You added a toast to the people who are missing. It will be part of the tradition from now on.', 'Aramızda olmayanlar için bir kadeh kaldırmayı ekledin. Bundan sonra geleneğin bir parçası olacak.'] },
    ],
  },
  {
    id: 'tattoo',
    ages: [18, 45],
    w: 5,
    title: ['A friend suggests a tattoo of {it}.', 'Bir arkadaşın {gen} dövmesini yaptırmanı öneriyor.'],
    text: ['A small one. Somewhere discreet. They have a guy.', 'Küçük bir tane. Göze batmayan bir yere. Tanıdığı biri varmış.'],
    options: [
      { id: 'ink', label: ['Get the tattoo', 'Dövmeyi yaptır'], usd: -150, stats: { happiness: 4 }, result: ['A tiny line drawing of it on your wrist. Your grandmother would have hated it. Your grandmother would have loved it.', 'Bileğinde onun minicik bir çizimi. Büyükannen bundan nefret ederdi. Büyükannen buna bayılırdı.'] },
      { id: 'draw', label: ['Draw it in a notebook instead', 'Onun yerine bir deftere çiz'], stats: { happiness: 2, smarts: 1 }, result: ['A careful drawing in pencil, which is easier to explain at a job interview.', 'Kurşun kalemle özenli bir çizim; iş görüşmesinde açıklaması çok daha kolay.'] },
      { id: 'no', label: ['No', 'Hayır'], result: ['No. Your guy will have to wait.', 'Hayır. Tanıdık biraz bekleyecek.'] },
    ],
  },
  {
    id: 'charity_auction',
    ages: [35, 90],
    w: 5,
    title: ['A charity auction asks if you would donate {acc}.', 'Bir hayır müzayedesi {acc} bağışlayıp bağışlamayacağını soruyor.'],
    text: ['A good cause: the children\'s hospital. They would make it the star lot.', 'İyi bir amaç: çocuk hastanesi. Onu gecenin yıldız parçası yapacaklar.'],
    options: [
      { id: 'evening', label: ['Donate an evening of its story instead', 'Onun yerine hikâyesini anlatacağın bir akşam bağışla'], stats: { happiness: 3 }, legacy: 2, result: ['They auctioned "an evening of family stories, with the object itself". It went for more than anyone expected. {It} came home.', '"Eşyanın kendisiyle birlikte bir akşam aile hikâyeleri" açık artırmaya çıktı. Herkesin beklediğinden fazlasına gitti. {It} eve döndü.'] },
      { id: 'cash', label: ['Give money, keep {it}', 'Para bağışla, {it} kalsın'], usd: -250, stats: { happiness: 2 }, result: ['A cheque and a kind note. The hospital was grateful and {it} stayed on its shelf.', 'Bir çek ve nazik bir not. Hastane minnettar kaldı; {it} da rafında kaldı.'] },
      { id: 'no', label: ['Say no', 'Hayır de'], result: ['You said no. You bought three raffle tickets out of guilt and won a toaster.', 'Hayır dedin. Vicdan azabından üç piyango bileti aldın ve bir tost makinesi kazandın.'] },
    ],
  },
  {
    id: 'old_age',
    ages: [70, 100],
    title: ['You and {it} have grown old together.', '{It} ile birlikte yaşlandınız.'],
    text: ['You notice its scratches the way you notice your own wrinkles: fondly, mostly.', 'Çiziklerini kendi kırışıklıklarını fark eder gibi fark ediyorsun: çoğunlukla sevgiyle.'],
    options: [
      { id: 'talk', label: ['Tell it a thing or two', 'Ona birkaç çift laf et'], stats: { happiness: 3 }, result: ['Nobody heard you. {It} took it well.', 'Seni kimse duymadı. {It} iyi karşıladı.'] },
      { id: 'note', label: ['Leave a note for the next keeper', 'Bir sonraki sahibine not bırak'], stats: { happiness: 2 }, legacy: 2, story: ['In {y} its keeper left a note inside for whoever came next: "Be kind to it. It was kind to us."', '{y} yılında sahibi içine, sonra gelecek kişi için bir not bıraktı: "Ona iyi bak. O bize iyi baktı."'], result: ['"Be kind to it. It was kind to us." You folded it twice and tucked it in.', '"Ona iyi bak. O bize iyi baktı." İki kere katlayıp içine yerleştirdin.'] },
    ],
  },
  {
    id: 'guest_breaks',
    ages: [25, 85],
    w: 6,
    title: ['A guest picks up {acc} without asking.', 'Bir misafir sormadan {acc} eline alıyor.'],
    text: ['They are holding it the way people hold a phone. You can feel your pulse in your ears.', 'Onu telefon tutar gibi tutuyor. Nabzını kulaklarında hissediyorsun.'],
    options: [
      { id: 'calm', label: ['Calmly tell them its story', 'Sakince hikâyesini anlat'], stats: { happiness: 2 }, result: ['By the second sentence they were holding it with both hands. By the end, they put it back like a bomb disposal expert.', 'İkinci cümlede onu iki eliyle tutuyordu. Sonunda bomba imha uzmanı gibi yerine koydu.'] },
      { id: 'grab', label: ['Take it back, quickly', 'Hızlıca geri al'], stats: { happiness: -1 }, result: ['You took it back a little too fast. The rest of the evening was very polite.', 'Biraz fazla hızlı geri aldın. Akşamın geri kalanı çok kibar geçti.'] },
    ],
  },
  {
    id: 'scan',
    ages: [20, 70],
    w: 6,
    title: ['A university project is scanning old family objects in 3D.', 'Bir üniversite projesi eski aile eşyalarını 3B taramayla arşivliyor.'],
    text: ['"So that even if the object is lost, the shape is kept forever." They would love to scan {acc}.', '"Eşya kaybolsa bile biçimi sonsuza dek kalsın diye." {Acc} taramak istiyorlar.'],
    options: [
      { id: 'yes', label: ['Book a scan', 'Tarama için randevu al'], stats: { smarts: 2, happiness: 2 }, legacy: 1, story: ['Scanned in 3D for a university archive in {y}: a copy of its shape is kept there forever.', '{y} yılında bir üniversite arşivi için 3B tarandı: biçiminin bir kopyası orada sonsuza dek saklanıyor.'], result: ['You watched it spin slowly on a screen, every scratch in place. It felt like seeing a relative on television.', 'Ekranda yavaşça dönüşünü izledin, her çiziği yerli yerinde. Bir akrabanı televizyonda görmek gibiydi.'] },
      { id: 'no', label: ['It is not a museum piece', 'O bir müze parçası değil'], result: ['It is a family piece. That is a different kind of museum.', 'O bir aile parçası. Bu da başka türden bir müze.'] },
    ],
  },
  // ---- type-specific moments
  {
    id: 'music_night',
    ages: [15, 90],
    types: ['gramophone', 'radio'],
    title: ['The neighbours knock: they can hear {it}.', 'Komşular kapıyı çalıyor: {gen} sesini duyabiliyorlarmış.'],
    text: ['Not a complaint. They want to know if they can come and listen.', 'Şikâyet değil. Gelip dinleyip dinleyemeyeceklerini soruyorlar.'],
    options: [
      { id: 'invite', label: ['Invite the whole floor', 'Bütün katı davet et'], stats: { happiness: 4 }, legacy: 1, story: ['In {y} the neighbours came round to listen to it, and stayed until midnight.', '{y} yılında komşular onu dinlemeye geldi ve gece yarısına kadar kaldı.'], result: ['Eleven people in your living room, one bottle of wine, and a neighbour you never liked turned out to sing beautifully.', 'Salonunda on bir kişi, bir şişe şarap; hiç sevmediğin bir komşunun meğer sesi çok güzelmiş.'] },
      { id: 'quiet', label: ['Promise to keep it down', 'Sesini kısacağına söz ver'], result: ['You played it quieter. Somehow you could still hear them listening through the wall.', 'Daha sessiz çaldın. Yine de duvarın öbür yanında dinlediklerini duyabiliyordun.'] },
    ],
  },
  {
    id: 'recipe_test',
    ages: [16, 90],
    types: ['recipes', 'teaset'],
    title: ['A dinner where {it} has to prove itself.', '{Gen} kendini kanıtlaması gereken bir akşam yemeği.'],
    text: ['Your partner\'s family is coming. Very particular people.', 'Partnerinin ailesi geliyor. Çok titiz insanlar.'],
    when: hasPartner,
    options: [
      { id: 'old', label: ['Do everything the old family way', 'Her şeyi ailenin eski usulüyle yap'], stats: { happiness: 4 }, result: ['Silence at the table, then: "Can we have the recipe?" A diplomatic triumph.', 'Masada sessizlik, ardından: "Tarifini alabilir miyiz?" Diplomatik bir zafer.'] },
      { id: 'modern', label: ['Modernise it a little', 'Biraz modernleştir'], stats: { happiness: 1 }, result: ['They were polite. You could tell, though. The old way exists for a reason.', 'Kibar davrandılar. Yine de anlaşılıyordu. Eski usulün bir sebebi var.'] },
    ],
  },
  {
    id: 'letters_read',
    ages: [20, 95],
    types: ['letters', 'typewriter', 'camera'],
    title: ['A rainy afternoon with {it}.', 'Yağmurlu bir öğleden sonra, bir de {it}.'],
    text: ['You find a line, a photo, a word you had never seen before, from someone long gone.', 'Çoktan gitmiş birinden, daha önce hiç görmediğin bir satır, bir fotoğraf, bir kelime buluyorsun.'],
    options: [
      { id: 'share', label: ['Send it to the family group', 'Aile grubuna gönder'], stats: { happiness: 3 }, legacy: 1, result: ['Forty messages in an hour. Your uncle, who never writes, wrote a paragraph.', 'Bir saatte kırk mesaj. Hiç yazmayan amcan koca bir paragraf yazdı.'] },
      { id: 'keep', label: ['Keep it for yourself a while', 'Bir süre kendine sakla'], stats: { happiness: 2 }, result: ['You carried that line around in your head all week. It still fits.', 'O satırı bütün hafta kafanda taşıdın. Hâlâ yerine oturuyor.'] },
    ],
  },
  {
    id: 'tool_fix',
    ages: [16, 85],
    types: ['toolbox', 'sewing'],
    title: ['A neighbour needs something fixed, and you have {it}.', 'Bir komşunun bir şeyi tamir ettirmesi lazım ve sende {it} var.'],
    text: ['Their child\'s favourite thing is broken, and the shops are closed.', 'Çocuğunun en sevdiği şey bozulmuş ve dükkânlar kapalı.'],
    options: [
      { id: 'fix', label: ['Fix it with {it}', '{It} ile tamir et'], stats: { happiness: 4 }, story: ['Used in {y} to fix a neighbour child\'s favourite toy, on a Sunday when the shops were closed.', '{y} yılında, dükkânların kapalı olduğu bir pazar günü bir komşu çocuğunun en sevdiği oyuncağı tamir etmekte kullanıldı.'], result: ['Half an hour, one swear word, and a child who now thinks you are a wizard.', 'Yarım saat, bir küfür ve artık seni büyücü sanan bir çocuk.'] },
      { id: 'lend', label: ['Lend it to them', 'Onlara ödünç ver'], stats: { happiness: 1 }, result: ['It came back the next day, cleaner than it left, with a jar of jam.', 'Ertesi gün gittiğinden daha temiz ve bir kavanoz reçelle döndü.'] },
    ],
  },
  {
    id: 'board_game',
    ages: [10, 95],
    types: ['tavla', 'trophy'],
    title: ['A family rivalry, decided over {it}.', 'Bir aile rekabeti, {it} üzerinden çözülüyor.'],
    text: ['An old argument, a new challenge, and every relative within earshot taking sides.', 'Eski bir tartışma, yeni bir meydan okuma ve kulak menziline giren her akraba bir taraf tutuyor.'],
    options: [
      { id: 'win', label: ['Play to win', 'Kazanmak için oyna'], stats: { happiness: 3 }, result: ['You won, narrowly, and will be mentioning it at every family meal until one of you dies.', 'Kıl payı kazandın ve biriniz ölene kadar her aile yemeğinde bunu anacaksın.'] },
      { id: 'lose', label: ['Let the youngest win', 'En küçük kazansın'], stats: { happiness: 2 }, legacy: 1, result: ['The youngest won and did a victory lap of the house. Nobody believes you lost on purpose. That is fine.', 'En küçük kazandı ve evin etrafında zafer turu attı. Kimse bilerek kaybettiğine inanmıyor. Olsun.'] },
    ],
  },
];

export const heirloomMomentEvents: EventDef[] = MOMENTS.map(moment);
