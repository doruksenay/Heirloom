import type { Ctx, EventDef } from '../../types';
import type { LifeRecord } from '../../../engine/types';
import { careerOf, cityEn, cityTr } from '../ancestors';
import { lowerEn, lowerTr } from './shared';
import {
  RefE,
  RefT,
  alive,
  bumpPerson,
  cap,
  costs,
  dat,
  firstName,
  gen,
  gone,
  gx,
  heE,
  kidsAged,
  loc,
  near,
  nearAll,
  opt,
  pastLives,
  pay,
  person,
  pname,
  recAt,
  refE,
  refT,
  say,
  siblings,
  tt,
  wage,
} from './kit';

// Generation 3 and later: two or more lives behind the player, so the family has patterns, anniversaries and archives.

// ------------------------------------------------------------------ 6. a hundred years since they were born (Anma)

const centenary = gx({
  id: 'base.gx_centenary',
  minGen: 3,
  minAge: 18,
  maxAge: 90,
  once: true,
  repeat: 'once_per_generation',
  weight: 500, // a five-year window: rare by nature
  cands: (c) => pastLives(c).filter((l) => gone(l) && c.s.year - l.birthYear >= 100 && c.s.year - l.birthYear <= 104),
  prep: (c) => {
    c.vars.amt = wage(c, c.rng.int(200, 500));
  },
  title: (c) => {
    const r = recAt(c);
    return c.t(`${firstName(r)} would be ${c.s.year - r.birthYear}`, `${firstName(r)} bu yıl ${c.s.year - r.birthYear} yaşında olacaktı`);
  },
  text: (c) => {
    const r = recAt(c);
    return c.t(
      `${RefE(c, r)} was born in ${r.birthYear}${r.city ? `, in ${cityEn(r)}` : ''}. Nobody alive remembers ${heE(r) === 'she' ? 'her' : 'him'} young. Somebody has circled the date on a calendar, and the calendar is yours.`,
      `${RefT(c, r)} ${r.birthYear} yılında${r.city ? ` ${loc(cityTr(r))}` : ''} doğdu. Gençliğini hatırlayan kimse kalmadı. Biri takvimde o tarihi yuvarlak içine almış; takvim de senin.`,
    );
  },
  choices: [
    opt(
      'gather',
      (c) => c.t('Gather the whole family', 'Bütün aileyi topla'),
      (c) => {
        pay(c);
        nearAll(c, ['mother', 'father', 'sibling', 'child', 'grandparent'], [3, 6]);
        return say(c, { hap: [3, 6], leg: [10, 20] }, 'Three generations at one long table, one empty chair at the end. The stories contradict each other by dessert. Nobody minds.', 'Uzun bir masada üç kuşak, ucunda bir boş sandalye. Tatlıya kadar hikâyeler birbirini yalanlıyor. Kimse aldırmıyor.');
      },
      { ...costs(), badge: 'Costs more', tone: 'good' },
    ),
    opt(
      'paper',
      (c) => c.t(`Write ${firstName(recAt(c))}'s story for the local paper`, `${gen(firstName(recAt(c)))} hikâyesini yerel gazeteye yaz`),
      (c) => say(c, { sma: [1, 2], leg: [15, 30] }, 'It runs on page six, under a photo that is a little too dark. Two strangers write in to say they remember the name.', 'Altıncı sayfada, biraz fazla karanlık bir fotoğrafın altında çıkıyor. İki yabancı, ismi hatırladıklarını yazıyor.'),
      { requires: (c) => c.p.stats.smarts >= 50, requiresLabel: 'Needs Smarts 50+' },
    ),
    opt('candle', (c) => c.t('Light a candle, alone', 'Tek başına bir mum yak'), (c) => say(c, { hap: [1, 3] }, 'You sit with it until it burns down. It is the quietest hour of the year, and one of the best.', 'Sönene kadar yanında oturuyorsun. Yılın en sessiz saati ve en güzellerinden biri.')),
    opt(
      'skip',
      (c) => c.t('Let the day pass', 'Günü geçiştir'),
      (c) => {
        const s = siblings(c);
        if (s.length) near(c, s[0].person.id, [-4, -2]);
        return say(c, { hap: [-2, -1] }, 'The day passes. Somebody else in the family remembers it the next morning and mentions, once, that nobody called.', 'Gün geçiyor. Ertesi sabah ailede başka biri hatırlıyor ve kimsenin aramadığını bir kez söylüyor.');
      },
    ),
  ],
});

// ------------------------------------------------------------------ 7. the box of papers, and what is in it (Aile arşivleri)

/** What the archive can really hold about a record: its job, its debts or fortune, its city, its children. */
function findKind(c: Ctx, l: LifeRecord): number {
  if (careerOf(c, l)) return 0;
  if (l.netWorth < 0) return 1;
  if (l.children >= 2) return 2;
  if (l.city) return 3;
  return -1; // nothing the record really holds: the box has no find about this life
}
const findable = (c: Ctx) => pastLives(c).filter((l) => findKind(c, l) >= 0);

const archive = gx({
  id: 'base.gx_family_archive',
  minGen: 3,
  minAge: 30,
  maxAge: 85,
  once: true,
  repeat: 'once_per_dynasty', // one box per family: the next generation inherits it read, scanned, given away or gone
  gate: (c) => pastLives(c).length >= 2 && findable(c).length > 0,
  prep: (c) => {
    c.vars.amt = wage(c, c.rng.int(150, 300));
  },
  title: tt('A box of family papers', 'Bir kutu aile evrakı'),
  text: (c) => {
    const n = pastLives(c).length;
    const a = pastLives(c)[0];
    return c.t(
      `A cousin is moving house and leaves you a box: the papers of ${n} lifetimes. Payslips, receipts nobody can explain, and on top, in faded ink, the name ${a.name}.`,
      `Taşınan bir kuzen sana bir kutu bırakıyor: ${n} hayatın kâğıtları. Maaş bordroları, kimsenin açıklayamadığı makbuzlar ve en üstte, solmuş mürekkeple ${a.name} adı.`,
    );
  },
  choices: [
    opt(
      'read',
      (c) => c.t('Read every page', 'Her sayfayı oku'),
      (c) => say(c, { sma: [1, 3], hap: [-1, 1] }, 'It takes three evenings. Near the bottom of the box there is something you were not looking for.', 'Üç akşam sürüyor. Kutunun dibine yakın, aramadığın bir şey var.'),
      { next: () => 'base.gx_archive_find' },
    ),
    opt(
      'scan',
      (c) => c.t('Pay to have it all scanned', 'Hepsini taratmak için para ver'),
      (c) => {
        pay(c);
        return say(c, { leg: [15, 25] }, 'The box becomes a folder that every cousin can open. Within a week there are forty comments, mostly arguing about a hat.', 'Kutu, her kuzenin açabildiği bir klasöre dönüşüyor. Bir hafta içinde kırk yorum geliyor, çoğu bir şapka hakkında tartışma.');
      },
      { ...costs(), badge: 'Costs more' },
    ),
    opt('give', (c) => c.t('Give it to the city archive', 'Şehir arşivine bağışla'), (c) => say(c, { hap: [1, 2], leg: [10, 20] }, 'An archivist with white gloves thanks you twice. The family is now a catalogue number, which sounds sad and is oddly comforting.', 'Beyaz eldivenli bir arşivci iki kez teşekkür ediyor. Aile artık bir katalog numarası; kulağa hüzünlü geliyor ama tuhaf biçimde huzur veriyor.')),
    opt('bin', (c) => c.t('Throw it out', 'Atıp kurtul'), (c) => say(c, { hap: [1, 2], leg: [-20, -10] }, 'The recycling men take it on a Tuesday. The relief lasts until the first time someone asks, "Do we have anything from back then?"', 'Geri dönüşümcüler kutuyu bir salı günü alıyor. Rahatlama, biri ilk kez "O zamandan bir şeyimiz var mı?" diye sorana kadar sürüyor.'), { badge: 'No way back', tone: 'bad' }),
  ],
});

const archiveFind: EventDef = {
  id: 'base.gx_archive_find',
  category: 'family',
  scheduled: true, // only opened by base.gx_family_archive ("Read every page")
  once: true,
  repeat: 'once_per_dynasty',
  setup: (c) => {
    const rec = c.rng.pick(findable(c));
    c.vars.ai = c.s.dynasty.lives.indexOf(rec);
    c.vars.fk = findKind(c, rec);
    const s = siblings(c);
    c.vars.sib = s.length ? s[0].person.id : '';
  },
  title: tt('At the bottom of the box', 'Kutunun dibinde'),
  text: (c) => {
    const r = recAt(c);
    const fk = Number(c.vars.fk);
    if (fk === 0) {
      const j = careerOf(c, r)!;
      return c.t(
        `A reference letter for ${r.name}, ${lowerEn(j.en)}: "Honest, slow, and the only one who stayed late without being asked." It was never sent.`,
        `${cap(lowerTr(j.tr))} ${r.name} için yazılmış bir referans mektubu: "Dürüst, yavaş ve istenmeden mesaiye kalan tek kişi." Hiç gönderilmemiş.`,
      );
    }
    if (fk === 1)
      return c.t(
        `A bundle of IOUs in ${r.name}'s hand, each one paid off and crossed out except the last three. Nobody in the family ever mentioned them.`,
        `${gen(r.name)} el yazısıyla bir deste borç senedi; sonuncu üçü hariç hepsi ödenmiş, üstü çizilmiş. Ailede kimse bunlardan hiç söz etmemiş.`,
      );
    if (fk === 2)
      return c.t(
        `${r.children} birth certificates clipped together by ${r.name}, with a note on each in pencil: a first word, a fever, a lost shoe.`,
        `${gen(r.name)} bir ataşla tutturduğu ${r.children} doğum belgesi; her birinin üstünde kurşun kalemle bir not var: ilk kelime, bir ateş, kaybolan bir ayakkabı.`,
      );
    return c.t(
      `A ticket to ${cityEn(r)}, one way, in ${r.name}'s name. On the back, in a hurry: "Do not tell them yet."`,
      `${r.name} adına ${dat(cityTr(r))} tek yön bir bilet. Arkasında aceleyle yazılmış: "Onlara henüz söyleme."`,
    );
  },
  choices: [
    opt(
      'tell',
      (c) => c.t('Read it out at the next family dinner', 'Bir sonraki aile yemeğinde oku'),
      (c) => {
        nearAll(c, ['sibling', 'child', 'mother', 'father'], [2, 5]);
        return say(c, { hap: [2, 4], leg: [10, 20] }, 'The table goes quiet, then loud. By the end everyone has a theory and one aunt has a better one.', 'Masa önce susuyor, sonra gürültüleniyor. Sonunda herkesin bir teorisi var, bir teyzenin daha iyisi.');
      },
      { tone: 'good' },
    ),
    opt(
      'frame',
      (c) => c.t('Frame it', 'Çerçevelet'),
      (c) => say(c, { usd: [-60, -30], hap: [2, 3], leg: [5, 10] }, 'It hangs in the hall now. Guests read it with their coats still on.', 'Artık holde asılı. Misafirler paltolarını çıkarmadan okuyor.'),
    ),
    opt(
      'keep',
      (c) => c.t('Keep it to yourself', 'Kendine sakla'),
      (c) => {
        if (alive(person(c, 'sib'))) near(c, c.vars.sib, [-2, 0]);
        return say(c, { hap: [-1, 2] }, 'Some things belong to whoever finds them. You put it back at the bottom of the box, a little neater than it was.', 'Bazı şeyler onu bulana aittir. Kutunun dibine, eskisinden biraz daha düzgün geri koyuyorsun.');
      },
    ),
  ],
};

// ------------------------------------------------------------------ 8. "Was anyone in our family famous?" (Spor ve eğitim başarıları, sıradan aileler)

const DONE: Record<string, [string, string]> = {
  scholar: ['finished university with the sharpest mind in the family', 'üniversiteyi ailenin en keskin aklıyla bitirdi'],
  star: ['once won a stage in front of the whole town', 'bir zamanlar bütün kasabanın önünde sahneyi kazandı'],
  top_ladder: ['reached the very top of a career', 'bir mesleğin en tepesine çıktı'],
  centenarian: ['lived past a hundred', 'yüz yaşını geçti'],
  tycoon: ['made a fortune from nothing', 'yoktan bir servet yaptı'],
  soulmates: ['stayed with one love for forty years and more', 'kırk yıldan fazla tek bir aşkla kaldı'],
};
const achievers = (c: Ctx) => pastLives(c).filter((l) => !!l.ribbon && l.ribbon in DONE);

const fameQuestion = gx({
  id: 'base.gx_fame_question',
  minGen: 3,
  minAge: 28,
  maxAge: 70,
  once: true,
  repeat: 'once_per_generation',
  needs: ['child'],
  gate: (c) => kidsAged(c, 6, 14).length > 0 && pastLives(c).length >= 2,
  prep: (c) => {
    c.vars.kid = c.rng.pick(kidsAged(c, 6, 14)).person.id;
    const a = achievers(c);
    c.vars.ai = a.length ? c.s.dynasty.lives.indexOf(c.rng.pick(a)) : -1;
  },
  title: tt('"Was anyone in our family famous?"', '"Ailemizde ünlü biri var mıydı?"'),
  text: (c) => {
    const k = pname(c, 'kid');
    const n = pastLives(c).length;
    if (Number(c.vars.ai) >= 0) {
      const r = recAt(c);
      const d = DONE[r.ribbon!];
      return c.t(`${k} wants to know if anyone in the family was ever famous. You think of ${refE(c, r)}, who ${d[0]}.`, `${k} ailede hiç ünlü biri olup olmadığını soruyor. Aklına ${refT(c, r)} geliyor: ${d[1]}.`);
    }
    return c.t(
      `${k} wants to know if anyone in the family was ever famous. You go through ${n} lives in your head: plenty of good people, not one headline.`,
      `${k} ailede hiç ünlü biri olup olmadığını soruyor. Kafanda ${n} hayatı tek tek geçiyorsun: bir sürü iyi insan, tek bir manşet yok.`,
    );
  },
  choices: [
    opt(
      'hero',
      (c) => c.t(`Tell ${firstName(recAt(c))}'s story properly`, `${gen(firstName(recAt(c)))} hikâyesini hakkıyla anlat`),
      (c) => {
        bumpPerson(c, c.vars.kid, 'smarts', [2, 4]);
        near(c, c.vars.kid, [3, 5]);
        return say(c, { hap: [2, 3], leg: [5, 10] }, `You tell it slowly, with the boring parts left in. ${pname(c, 'kid')} asks for it again the next night, and corrects you on a detail.`, `Sıkıcı kısımlarını da bırakarak yavaş yavaş anlatıyorsun. ${pname(c, 'kid')} ertesi gece yeniden istiyor ve bir ayrıntıda seni düzeltiyor.`);
      },
      { hidden: (c) => Number(c.vars.ai) < 0, tone: 'good' },
    ),
    opt(
      'truth',
      (c) => c.t('Good people, no headlines: say so', 'İyi insanlar, manşet yok: bunu söyle'),
      (c) => {
        near(c, c.vars.kid, [3, 6]);
        bumpPerson(c, c.vars.kid, 'happiness', [1, 3]);
        return say(c, { hap: [1, 3] }, `You list them: who fed the street, who fixed things for free, who never once lied about a tomato. ${pname(c, 'kid')} looks unimpressed and then, at bedtime, asks for more.`, `Tek tek sayıyorsun: sokağı kim doyurdu, kim bedavaya tamir etti, kim domates hakkında hiç yalan söylemedi. ${pname(c, 'kid')} etkilenmemiş görünüyor; yatmadan önce daha fazlasını istiyor.`);
      },
    ),
    opt(
      'legend',
      (c) => c.t('Invent a legend', 'Bir efsane uydur'),
      (c) => {
        c.h.flag('mr_gx_legend');
        near(c, c.vars.kid, [2, 4]);
        return say(c, { hap: [2, 4] }, 'A great-great-somebody who out-sailed a storm and beat a king at cards. It goes round the school by Friday. It will outlive you.', 'Bir fırtınayı alt eden ve bir kralı iskambilde yenen, adı belirsiz bir büyük büyük dede. Cumaya kadar bütün okulu dolaşıyor. Senden uzun yaşayacak.');
      },
      { badge: 'Risky' },
    ),
    opt(
      'first',
      (c) => c.t(`"Then you be the first"`, '"O zaman ilk sen ol"'),
      (c) => {
        if (c.rng.chance(0.5)) {
          bumpPerson(c, c.vars.kid, 'smarts', [3, 5]);
          return say(c, { hap: [1, 3] }, `${pname(c, 'kid')} takes it as a dare. The homework gets done before dinner for a whole month.`, `${pname(c, 'kid')} bunu bir meydan okuma sayıyor. Bir ay boyunca ödevler akşam yemeğinden önce bitiyor.`);
        }
        near(c, c.vars.kid, [-4, -2]);
        return say(c, { hap: [-2, -1] }, `${pname(c, 'kid')} hears it as an order. "So I have to be famous now?" You did not mean it like that, and it lands like that anyway.`, `${pname(c, 'kid')} bunu emir gibi duyuyor. "Yani şimdi ünlü mü olmam lazım?" Öyle demek istemedin ama öyle anlaşılıyor.`);
      },
      { badge: 'Risky' },
    ),
  ],
});

export const gen3Events: EventDef[] = [centenary, archive, archiveFind, fameQuestion];
