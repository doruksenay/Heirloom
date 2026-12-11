import type { Ctx, EventDef } from '../../types';
import { cityEn, cityTr } from '../ancestors';
import { cityName } from '../../../engine/places';
import { hasRibbon } from './shared';
import {
  alive,
  bumpPerson,
  costs,
  dat,
  firstName,
  fmtAmt,
  gen,
  gx,
  kidsAged,
  near,
  nearAll,
  opt,
  pastLives,
  pay,
  person,
  pname,
  recAt,
  roll,
  say,
  tt,
  wage,
  wth,
} from './kit';

// Batch 2, generations 6 to 9 (4 of the 38) and generation 10 (1): a family long enough to have branches it lost
// touch with, a gallery of faces, a name worth lending to strangers, and a message to people not yet born.

// ------------------------------------------------------------------ 1. a lost branch writes (Akrabalık ilişkileri)

/** Earlier heads who raised two or more children: every one of them left at least one branch the line did not follow. */
const forks = (c: Ctx) => pastLives(c).filter((l) => l.children >= 2 && l.generation <= c.s.dynasty.generation - 3);

const lostBranch = gx({
  id: 'base.gx_lost_branch',
  minGen: 6,
  minAge: 25,
  maxAge: 85,
  once: true,
  repeat: 'once_per_generation',
  cands: forks,
  prep: (c) => {
    const q = c.h.newPerson({ age: Math.max(22, c.age + c.rng.int(-10, 10)), lastName: c.rng.chance(0.5) ? c.p.lastName : undefined });
    c.vars.q = q.id;
    c.vars.ago = c.s.dynasty.generation - recAt(c).generation;
  },
  title: tt('A message from another branch', 'Başka bir daldan bir mesaj'),
  text: (c) => {
    const r = recAt(c);
    const q = pname(c, 'q');
    return c.t(
      `${r.name} raised ${r.children} children, ${c.vars.ago} generations ago. Only one of them carried the family on to you. ${q} writes to say ${person(c, 'q').gender === 'female' ? 'she' : 'he'} comes from one of the others, and has a photo of ${firstName(r)} you have never seen.`,
      `${r.name}, ${c.vars.ago} kuşak önce ${r.children} çocuk büyüttü. Aileyi sana kadar getiren yalnızca biriydi. ${q}, kendisinin ötekilerden birinin soyundan geldiğini ve ${gen(firstName(r))} hiç görmediğin bir fotoğrafının olduğunu yazıyor.`,
    );
  },
  choices: [
    opt(
      'meet',
      (c) => c.t(`Meet ${pname(c, 'q')} and compare notes`, `${wth(pname(c, 'q'))} buluşup bildiklerinizi karşılaştırın`),
      (c) => {
        c.h.addRelation(person(c, 'q'), 'friend', roll(c, [55, 70]));
        return say(c, { hap: [3, 5], sma: [1, 2], leg: [10, 20] }, 'Two family stories that agree on the names and disagree on almost everything else. You leave with the photo and a new person who does that ancestor\'s laugh perfectly.', 'İsimlerde anlaşan, neredeyse geri kalan her şeyde ayrılan iki aile hikâyesi. Fotoğrafla ve o atanın gülüşünü kusursuz taklit eden yeni biriyle ayrılıyorsun.');
      },
      { tone: 'good' },
    ),
    opt(
      'invite',
      (c) => c.t('Invite the whole branch to the next family dinner', 'Bütün dalı bir sonraki aile yemeğine çağır'),
      (c) => {
        c.h.addRelation(person(c, 'q'), 'friend', roll(c, [45, 60]));
        nearAll(c, ['sibling', 'child'], [-2, 3]);
        return say(c, { hap: [1, 4], leg: [15, 25] }, 'Eleven strangers with your nose. The dinner is loud and slightly awkward and goes on until two. Somebody proposes doing it yearly. Nobody says no.', 'Senin burnunu taşıyan on bir yabancı. Yemek gürültülü, biraz tuhaf ve gece ikiye kadar sürüyor. Biri bunu her yıl yapmayı öneriyor. Kimse hayır demiyor.');
      },
      { badge: 'Risky' },
    ),
    opt('photo', (c) => c.t('Ask for a copy of the photo, nothing more', 'Fotoğrafın bir kopyasını iste, o kadar'), (c) => say(c, { hap: [1, 2], leg: [3, 8] }, 'The copy arrives with a polite note. You put it on the shelf and the family looks back at you from a second angle.', 'Kopya nazik bir notla geliyor. Rafa koyuyorsun; aile sana ikinci bir açıdan bakıyor.')),
  ],
});

// ------------------------------------------------------------------ 2. a gallery of faces (Anma ve aile tarihçesi)

const gallery = gx({
  id: 'base.gx_ancestor_gallery',
  minGen: 6,
  minAge: 30,
  maxAge: 90,
  once: true,
  repeat: 'once_per_generation',
  gate: (c) => pastLives(c).length >= 5,
  prep: (c) => {
    const n = pastLives(c).length;
    c.vars.amt = wage(c, c.rng.int(250, 400) * n);
    c.vars.amt2 = wage(c, c.rng.int(15, 30) * n);
  },
  title: tt('Every face on one wall', 'Bütün yüzler tek bir duvarda'),
  text: (c) => {
    const n = pastLives(c).length;
    return c.t(
      `${n} lives came before you. A painter who restores old photographs offers to make a portrait of each, for one long wall: ${fmtAmt(c)}. Some of the faces exist only in one blurred picture.`,
      `Senden önce ${n} hayat yaşandı. Eski fotoğrafları onaran bir ressam, uzun bir duvar için her birinin portresini yapmayı öneriyor: ${fmtAmt(c)}. Bazı yüzler yalnızca tek bir bulanık fotoğrafta var.`,
    );
  },
  choices: [
    opt(
      'paint',
      (c) => c.t('Commission all of them', 'Hepsini yaptır'),
      (c) => {
        pay(c);
        return say(c, { hap: [3, 5], leg: [25, 40] }, 'It takes a year. The wall becomes the place everyone stops on the way to the kitchen. A grandchild finds their own chin three portraits back.', 'Bir yıl sürüyor. Duvar, mutfağa giderken herkesin durduğu yer oluyor. Bir torun kendi çenesini üç portre geride buluyor.');
      },
      { ...costs(), badge: 'Costs more', tone: 'good' },
    ),
    opt(
      'prints',
      (c) => c.t('Restore the photos and frame them yourself', 'Fotoğrafları onart, kendin çerçevele'),
      (c) => {
        pay(c, 'amt2');
        return say(c, { hap: [2, 3], sma: [0, 1], leg: [10, 20] }, 'Mismatched frames from three markets, hung by eye. It looks like a family, which is to say not quite straight.', 'Üç ayrı pazardan uyumsuz çerçeveler, göz kararı asılmış. Bir aileye benziyor; yani tam olarak düz değil.');
      },
      { ...costs('amt2') },
    ),
    opt(
      'founder',
      (c) => c.t(`Just ${firstName(c.s.dynasty.lives[0])}, in the middle`, `Yalnızca ${firstName(c.s.dynasty.lives[0])}, ortada`),
      (c) => say(c, { hap: [1, 2], leg: [5, 10] }, 'One portrait, a lot of wall. Visitors ask who it is and get the whole family story whether they want it or not.', 'Tek bir portre, bolca duvar. Misafirler kim olduğunu soruyor ve isteseler de istemeseler de bütün aile hikâyesini dinliyor.'),
    ),
  ],
});

// ------------------------------------------------------------------ 3. the family name on a scholarship (Eğitim başarıları, aile itibarı)

const scholarlyLives = (c: Ctx) => pastLives(c).filter((l) => hasRibbon(l, 'scholar', 'overachiever'));

const nameScholarship = gx({
  id: 'base.gx_name_scholarship',
  minGen: 6,
  minAge: 35,
  maxAge: 90,
  once: true,
  repeat: 'once_per_generation',
  gate: (c) => scholarlyLives(c).length > 0 || c.s.dynasty.legacyScore >= 5000,
  prep: (c) => {
    const s = scholarlyLives(c);
    c.vars.ai = s.length ? c.s.dynasty.lives.indexOf(c.rng.pick(s)) : -1;
    c.vars.amt = wage(c, c.rng.int(2500, 5000));
    const k = kidsAged(c, 16, 40);
    c.vars.kid = k.length ? c.rng.pick(k).person.id : '';
  },
  title: tt('A scholarship with the family name', 'Aile adıyla bir burs'),
  text: (c) => {
    const who = Number(c.vars.ai) >= 0 ? recAt(c) : undefined;
    return who
      ? c.t(
          `The old school of ${who.name}, the family's scholar, asks whether the family would fund a yearly scholarship in that name: ${fmtAmt(c)} to start it.`,
          `Ailenin okumuşu ${gen(who.name)} eski okulu, ailenin bu isimle yıllık bir burs kurup kurmayacağını soruyor: başlatmak için ${fmtAmt(c)}.`,
        )
      : c.t(
          `The family name means something in town now. The high school asks whether the family would fund a yearly scholarship in it: ${fmtAmt(c)} to start it.`,
          `Aile adı artık kasabada bir şey ifade ediyor. Lise, ailenin bu isimle yıllık bir burs kurup kurmayacağını soruyor: başlatmak için ${fmtAmt(c)}.`,
        );
  },
  choices: [
    opt(
      'fund',
      (c) => c.t('Fund it', 'Bursu kur'),
      (c) => {
        pay(c);
        return say(c, { hap: [3, 5], leg: [40, 60] }, 'Each June a letter arrives from a stranger whose year you changed. You keep them in a box that is filling faster than you expected.', 'Her haziran, yılını değiştirdiğin bir yabancıdan mektup geliyor. Onları beklediğinden hızlı dolan bir kutuda saklıyorsun.');
      },
      { ...costs(), badge: 'Costs more', tone: 'good' },
    ),
    opt(
      'mentor',
      (c) => c.t('Offer your time instead: mentor two students', 'Onun yerine vaktini ver: iki öğrenciye akıl hocalığı yap'),
      (c) => say(c, { hap: [2, 4], sma: [1, 2], leg: [15, 25] }, 'Saturday mornings, two teenagers and a lot of forms. One of them gets in somewhere nobody in their family has been. The other one teaches you something.', 'Cumartesi sabahları, iki genç ve bir sürü form. Biri ailesinden kimsenin girmediği bir yere giriyor. Öteki sana bir şey öğretiyor.'),
    ),
    opt(
      'kid',
      (c) => c.t(`Let ${pname(c, 'kid')} run it`, `Bursu ${pname(c, 'kid')} yönetsin`),
      (c) => {
        pay(c, 'amt', 0.5);
        near(c, c.vars.kid, [4, 7]);
        bumpPerson(c, c.vars.kid, 'smarts', [1, 3]);
        return say(c, { leg: [25, 35] }, `Half the money and all the paperwork go to ${pname(c, 'kid')}, who takes it far more seriously than you would have. The selection meetings run long.`, `Paranın yarısı ve bütün evrak işi ${dat(pname(c, 'kid'))} gidiyor; senin yapacağından çok daha ciddiye alıyor. Seçim toplantıları uzun sürüyor.`);
      },
      { ...costs('amt', 0.5), hidden: (c) => !alive(person(c, 'kid')) },
    ),
    opt('no', (c) => c.t('Decline politely', 'Kibarca reddet'), (c) => say(c, { hap: [0, 1], leg: [-5, 0] }, 'The school understands. The name goes on a list of families "to approach again", which you suspect is permanent.', 'Okul anlayışla karşılıyor. Aile adı "yeniden başvurulacaklar" listesine giriyor; bunun kalıcı olduğundan şüpheleniyorsun.')),
  ],
});

// ------------------------------------------------------------------ 4. a letter to a generation not yet born (Aile gelenekleri)

const timeCapsule = gx({
  id: 'base.gx_time_capsule',
  minGen: 7,
  minAge: 30,
  maxAge: 90,
  once: true,
  repeat: 'once_per_dynasty', // one capsule per family; what it says is kept as this life's mark (mr_gx_capsule_*)
  gate: (c) => pastLives(c).length >= 3,
  prep: (c) => {
    c.vars.amt = wage(c, c.rng.int(150, 300));
  },
  title: tt('For whoever opens this', 'Bunu açacak olana'),
  text: (c) =>
    c.t(
      `The family has been going for ${c.s.dynasty.generation} generations. The local school is burying a time capsule, to be opened in fifty years, and each family may put in one thing.`,
      `Aile ${c.s.dynasty.generation} kuşaktır sürüyor. Mahalledeki okul elli yıl sonra açılacak bir zaman kapsülü gömüyor ve her aile içine bir şey koyabiliyor.`,
    ),
  choices: [
    opt(
      'letter',
      (c) => c.t('A letter to the family of fifty years from now', 'Elli yıl sonraki aileye bir mektup'),
      (c) => {
        c.h.flag('mr_gx_capsule_letter');
        return say(c, { hap: [2, 4], sma: [1, 2], leg: [10, 20] }, 'You write it four times. The final version is short: the names, the years, and one piece of advice you are not sure you have followed.', 'Dört kez yazıyorsun. Son hâli kısa: isimler, yıllar ve kendinin de uyup uymadığından emin olmadığın bir öğüt.');
      },
      { tone: 'good' },
    ),
    opt(
      'list',
      (c) => c.t('The list of every life so far', 'Şimdiye kadarki bütün hayatların listesi'),
      (c) => {
        c.h.flag('mr_gx_capsule_list');
        return say(c, { leg: [15, 25] }, `${c.s.dynasty.lives.length} names, ${c.s.dynasty.lives.length} pairs of years, and a blank line at the bottom. You leave the blank line on purpose.`, `${c.s.dynasty.lives.length} isim, ${c.s.dynasty.lives.length} çift yıl ve en altta boş bir satır. Boş satırı bilerek bırakıyorsun.`);
      },
    ),
    opt(
      'photo',
      (c) => c.t('A photo of everyone, taken properly', 'Herkesin düzgünce çekilmiş bir fotoğrafı'),
      (c) => {
        pay(c);
        c.h.flag('mr_gx_capsule_photo');
        nearAll(c, ['child', 'sibling', 'partner', 'spouse'], [2, 4]);
        return say(c, { hap: [2, 4], leg: [8, 15] }, 'A professional photographer and forty minutes of "everyone look this way". In the chosen shot one child is mid-sneeze. You choose it anyway.', 'Profesyonel bir fotoğrafçı ve kırk dakika "herkes buraya baksın". Seçilen karede bir çocuk tam hapşırıyor. Yine de onu seçiyorsun.');
      },
      { ...costs() },
    ),
  ],
});

// ------------------------------------------------------------------ 5. generation 10: the journey to where it began (Göç ve memleket, anma)

const founderJourney = gx({
  id: 'base.gx_founder_journey',
  minGen: 10,
  minAge: 25,
  maxAge: 85,
  once: true,
  repeat: 'once_per_dynasty',
  weight: 400, // a once-a-family journey at the tenth generation
  gate: (c) => !!c.s.dynasty.lives[0]?.city,
  prep: (c) => {
    c.vars.amt = wage(c, c.rng.int(800, 1500));
    c.vars.amt2 = wage(c, c.rng.int(300, 600));
  },
  title: (c) => c.t(`Back to ${cityEn(c.s.dynasty.lives[0])}`, `${dat(cityTr(c.s.dynasty.lives[0]))} dönüş`),
  text: (c) => {
    const f = c.s.dynasty.lives[0];
    const here = c.p.city === f.city;
    return here
      ? c.t(
          `${c.s.dynasty.generation} generations, and the family is still in ${cityEn(f)}, where ${f.name} began it. Someone suggests walking the whole family through the streets ${firstName(f)} would have known, on the founder's birthday.`,
          `${c.s.dynasty.generation} kuşak geçti ve aile hâlâ ${f.name} ile başladığı yerde, ${cityName(f.city, 'tr')} şehrinde. Biri, kurucunun doğum gününde bütün aileyi ${gen(firstName(f))} bilmiş olacağı sokaklarda yürütmeyi öneriyor.`,
        )
      : c.t(
          `${c.s.dynasty.generation - 1} generations back, ${f.name} began this family in ${cityEn(f)}. None of you has been. Someone finds cheap tickets and asks whether it is time.`,
          `${c.s.dynasty.generation - 1} kuşak önce ${f.name} bu aileyi ${cityName(f.city, 'tr')} şehrinde başlattı. Hiçbiriniz oraya gitmediniz. Biri ucuz bilet buluyor ve zamanının gelip gelmediğini soruyor.`,
        );
  },
  choices: [
    opt(
      'all',
      (c) => c.t('Everyone goes, together', 'Herkes birlikte gitsin'),
      (c) => {
        pay(c);
        nearAll(c, ['child', 'sibling', 'partner', 'spouse', 'mother', 'father', 'grandparent'], [4, 8]);
        return say(c, { hap: [5, 8], leg: [40, 60] }, 'A crowd of one surname walks slowly through ordinary streets, stopping at nothing in particular. A shopkeeper asks if it is a tour. "Sort of," says a grandchild. "Of us."', 'Tek bir soyadından bir kalabalık sıradan sokaklarda yavaşça yürüyor, belli bir yerde durmadan. Bir esnaf bunun bir tur olup olmadığını soruyor. "Bir bakıma," diyor bir torun. "Bizim turumuz."');
      },
      { ...costs(), badge: 'Costs more', tone: 'good' },
    ),
    opt(
      'alone',
      (c) => c.t('Go alone, quietly', 'Tek başına, sessizce git'),
      (c) => {
        pay(c, 'amt2');
        return say(c, { hap: [3, 6], sma: [0, 1], leg: [15, 25] }, 'You find no house, no grave and no sign. You sit in a square for an hour and watch other people\'s families. It is enough, which surprises you.', 'Ne bir ev, ne bir mezar, ne bir tabela buluyorsun. Bir meydanda bir saat oturup başkalarının ailelerini izliyorsun. Yetiyor; bu seni şaşırtıyor.');
      },
      { ...costs('amt2') },
    ),
    opt(
      'kids',
      (c) => c.t('Send the young ones; you have seen enough places', 'Gençler gitsin; sen yeterince yer gördün'),
      (c) => {
        pay(c, 'amt2');
        nearAll(c, ['child'], [3, 5]);
        return say(c, { hap: [2, 4], leg: [20, 30] }, 'They come back with four hundred photos and one stone from the river, which they give to you in a very formal way. It goes on the mantelpiece and stays there.', 'Dört yüz fotoğraf ve nehirden bir taşla dönüyorlar; taşı sana çok resmi bir şekilde veriyorlar. Şömine rafına gidiyor ve orada kalıyor.');
      },
      { ...costs('amt2'), hidden: (c) => kidsAged(c, 16, 60).length === 0 },
    ),
    opt('not', (c) => c.t('Home is where the family is now', 'Ev, ailenin şimdi yaşadığı yerdir'), (c) => say(c, { hap: [1, 2], leg: [0, 5] }, 'You say it at dinner and mostly mean it. The tickets stay in someone\'s inbox, unbooked, for a long time.', 'Akşam yemeğinde söylüyorsun ve çoğunlukla öyle düşünüyorsun. Biletler uzun süre birinin gelen kutusunda, alınmadan duruyor.')),
  ],
});

export const batch2Gen6Events: EventDef[] = [lostBranch, gallery, nameScholarship, timeCapsule, founderJourney];
