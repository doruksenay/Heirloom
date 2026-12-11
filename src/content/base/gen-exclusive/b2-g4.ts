import type { Ctx, EventDef } from '../../types';
import { cityEn, cityTr } from '../ancestors';
import { cityName } from '../../../engine/places';
import { familyTrade, lowerEn, lowerTr } from './shared';
import { aOrAn } from '../util';
import {
  acc,
  abl,
  alive,
  bumpPerson,
  cap,
  costs,
  dat,
  elders,
  firstName,
  founderOf,
  gen,
  gx,
  heE,
  hw,
  itemAt,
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
  say,
  storyLine,
  tt,
  wage,
} from './kit';

// Batch 2, generations 4 and 5 (7 of the 38): a family long enough for a trade, a town, a round number of years and
// an heirloom's thin story to mean something.

// ------------------------------------------------------------------ 1. a trade across lives and a teenager (Ataların meslekleri)

const tradeLine = gx({
  id: 'base.gx_trade_line',
  minGen: 4,
  minAge: 35,
  maxAge: 70,
  once: true,
  repeat: 'once_per_generation',
  needs: ['child'],
  gate: (c) => !!familyTrade(c) && kidsAged(c, 14, 25).length > 0,
  prep: (c) => {
    c.vars.kid = c.rng.pick(kidsAged(c, 14, 25)).person.id;
  },
  title: (c) => c.t(`${familyTrade(c)!.recs.length} lives, one trade`, `${familyTrade(c)!.recs.length} hayat, tek meslek`),
  text: (c) => {
    const t = familyTrade(c)!;
    const names = t.recs.map((r) => firstName(r)).join(', ');
    const k = pname(c, 'kid');
    return c.t(
      `${names}: ${t.recs.length} people in this family worked as ${aOrAn(lowerEn(t.en))}. At dinner ${k} says, to nobody in particular, that ${heE(person(c, 'kid'))} would rather do anything else.`,
      `${names}: bu ailede ${t.recs.length} kişi ${lowerTr(t.tr)} olarak çalıştı. Akşam yemeğinde ${k}, kimseye bakmadan, başka herhangi bir iş yapmayı tercih edeceğini söylüyor.`,
    );
  },
  choices: [
    opt(
      'insist',
      (c) => c.t('Insist on the family trade', 'Aile mesleğinde ısrar et'),
      (c) => {
        near(c, c.vars.kid, [-10, -6]);
        bumpPerson(c, c.vars.kid, 'happiness', [-6, -3]);
        return say(c, { leg: [10, 20] }, 'You win the argument, which is the problem. The family line holds for now, held mostly by your voice.', 'Tartışmayı kazanıyorsun, sorun da bu. Aile çizgisi şimdilik tutuyor; daha çok senin sesinle.');
      },
      { tone: 'bad' },
    ),
    opt(
      'bless',
      (c) => c.t(`Bless ${pname(c, 'kid')}'s own path`, `${gen(pname(c, 'kid'))} kendi yolunu kutsa`),
      (c) => {
        near(c, c.vars.kid, [5, 9]);
        bumpPerson(c, c.vars.kid, 'happiness', [2, 5]);
        return say(c, { hap: [0, 2], leg: [-10, -5] }, 'You say it out loud: the trade can end with you. It is a strange relief, like putting down a bag you forgot you were carrying.', 'Yüksek sesle söylüyorsun: bu meslek seninle bitebilir. Taşıdığını unuttuğun bir çantayı yere bırakmak gibi tuhaf bir rahatlama.');
      },
      { tone: 'good' },
    ),
    opt(
      'summer',
      (c) => c.t('Make a deal: one summer in the trade', 'Anlaşma yap: bir yaz bu işte'),
      (c) => {
        if (c.rng.chance(0.5)) {
          near(c, c.vars.kid, [3, 5]);
          bumpPerson(c, c.vars.kid, 'smarts', [1, 3]);
          return say(c, { hap: [2, 4], leg: [10, 15] }, `${pname(c, 'kid')} hates the opening week and then, quietly, starts to be good at it. Nothing is promised. Something has changed.`, `${pname(c, 'kid')} başlangıçta nefret ediyor, sonra sessizce işinde iyi olmaya başlıyor. Hiçbir söz verilmiyor. Bir şey değişiyor.`);
        }
        near(c, c.vars.kid, [-3, -1]);
        return say(c, { hap: [-2, -1] }, `${pname(c, 'kid')} keeps the deal to the day and not one hour more. "Now you know," ${heE(person(c, 'kid'))} says. You do.`, `${pname(c, 'kid')} anlaşmaya gününe kadar uyuyor, bir saat fazla değil. "Artık biliyorsun," diyor. Biliyorsun.`);
      },
      { badge: 'Risky' },
    ),
    opt(
      'stories',
      (c) => c.t('Tell the trade\'s stories, without asking for anything', 'Hiçbir şey istemeden mesleğin hikâyelerini anlat'),
      (c) => {
        near(c, c.vars.kid, [2, 5]);
        return say(c, { hap: [1, 2], leg: [5, 10] }, 'You tell the funny ones and the hard ones and you do not end with a moral. Weeks later you hear one of them retold to a friend, improved.', 'Komik olanları ve zor olanları anlatıyorsun, sonunda bir ders çıkarmıyorsun. Haftalar sonra birinin bir arkadaşına anlatıldığını duyuyorsun; daha da güzelleşmiş.');
      },
    ),
  ],
});

// ------------------------------------------------------------------ 2. a bench in the park (Aile itibarı)

const localLives = (c: Ctx) => pastLives(c).filter((l) => !!l.city && l.city === c.p.city);

const townBench = gx({
  id: 'base.gx_town_bench',
  minGen: 4,
  minAge: 30,
  maxAge: 90,
  once: true,
  repeat: 'once_per_generation',
  gate: (c) => localLives(c).length >= 2,
  prep: (c) => {
    // the plate can carry the earlier life with the highest legacy here
    const best = [...localLives(c)].sort((a, b) => b.legacy - a.legacy)[0];
    c.vars.ai = c.s.dynasty.lives.indexOf(best);
    c.vars.amt = wage(c, c.rng.int(100, 250));
  },
  title: tt('A bench with the family name', 'Aile adıyla bir bank'),
  text: (c) => {
    const n = localLives(c).length + 1;
    return c.t(
      `The town is putting names on the new park benches: families who have lived here for generations. The ${c.p.lastName}s made the list, with ${n} generations. They ask whose name goes on the brass plate.`,
      `Belediye parktaki yeni banklara isim veriyor: burada kuşaklardır yaşayan aileler. ${c.p.lastName} ailesi ${n} kuşakla listede. Pirinç levhaya kimin adının yazılacağını soruyorlar.`,
    );
  },
  choices: [
    opt('family', (c) => c.t('The family name', 'Aile adı'), (c) => say(c, { hap: [2, 3], leg: [15, 25] }, 'The plate says only the surname. Couples sit on it. Pigeons sit on it. A child traces the letters with a finger. That is the whole point.', 'Levhada yalnızca soyadı var. Çiftler oturuyor. Güvercinler oturuyor. Bir çocuk harfleri parmağıyla takip ediyor. Bütün mesele bu.')),
    opt(
      'ancestor',
      (c) => c.t(`${firstName(recAt(c))}'s name`, `${gen(firstName(recAt(c)))} adı`),
      (c) => {
        const r = recAt(c);
        return say(c, { hap: [3, 5], leg: [10, 20] }, `"${r.name}, ${r.birthYear}–${r.diedYear ?? r.deathYear}." An old man sits on it every morning and says he knew ${firstName(r)}. Maybe he did.`, `"${r.name}, ${r.birthYear}–${r.diedYear ?? r.deathYear}." Yaşlı bir adam her sabah oturuyor ve ${firstName(r)} ile tanıştığını söylüyor. Belki tanışmıştır.`);
      },
    ),
    opt(
      'self',
      (c) => c.t('Your own name', 'Kendi adın'),
      (c) => {
        nearAll(c, ['sibling'], [-4, -2]);
        return say(c, { hap: [4, 6], leg: [-10, -5] }, 'You sit on your own bench the day it goes in. It is very comfortable. Your relatives find this less funny than you do.', 'Bank konduğu gün kendi bankına oturuyorsun. Çok rahat. Akrabaların bunu senin kadar komik bulmuyor.');
      },
      { badge: 'Risky' },
    ),
    opt(
      'trees',
      (c) => c.t('No plate: pay for trees instead', 'Levha olmasın: onun yerine ağaç diktir'),
      (c) => {
        pay(c);
        return say(c, { hea: [0, 1], leg: [20, 30] }, 'Six plane trees, no names. In twenty years there will be shade where nobody knows to thank you, which seems right.', 'Altı çınar, isimsiz. Yirmi yıl sonra kime teşekkür edeceğini bilmeyen insanlar için gölge olacak; doğrusu da bu.');
      },
      { ...costs(), badge: 'Costs more' },
    ),
  ],
});

// ------------------------------------------------------------------ 3. the family's round birthday (Aile tarihçesi, anma)

const familyAge = (c: Ctx) => c.s.year - c.s.dynasty.startYear;

const familyYears = gx({
  id: 'base.gx_family_years',
  minGen: 5,
  minAge: 18,
  maxAge: 90,
  once: true,
  repeat: 'once_per_generation',
  weight: 400, // a three-year window every 25 years
  gate: (c) => familyAge(c) >= 100 && familyAge(c) % 25 <= 2 && c.s.dynasty.lives.length > 0,
  prep: (c) => {
    const n = c.s.dynasty.lives.length;
    c.vars.amt = wage(c, c.rng.int(100, 150) * (n + 1));
    c.vars.amt2 = wage(c, 30 * (n + 1));
    c.vars.y = familyAge(c) - (familyAge(c) % 25);
  },
  title: (c) => c.t(`${c.vars.y} years of the ${c.s.dynasty.familyName} family`, `${c.s.dynasty.familyName} ailesinin ${c.vars.y}. yılı`),
  text: (c) => {
    const f = c.s.dynasty.lives[0];
    const n = c.s.dynasty.lives.length;
    const h = c.s.dynasty.heirlooms.length;
    const where = f.city ? c.t(` in ${cityEn(f)}`, ` ${loc(cityTr(f))}`) : '';
    return c.t(
      `${c.vars.y} years ago the family's record began with ${f.name}${where}. Since then: ${n} lives, ${h} heirloom${h === 1 ? '' : 's'}, and you. Someone says it should be marked.`,
      `${c.vars.y} yıl önce ailenin kaydı${where} ${f.name} ile başladı. O günden bu yana ${n} hayat, ${h} yadigâr ve sen. Biri bunun kutlanması gerektiğini söylüyor.`,
    );
  },
  choices: [
    opt(
      'feast',
      (c) => c.t('Throw a feast for every branch', 'Bütün dallara bir şölen ver'),
      (c) => {
        pay(c);
        nearAll(c, ['mother', 'father', 'sibling', 'child', 'grandparent', 'friend'], [4, 7]);
        return say(c, { hap: [4, 7], leg: [20, 30] }, 'Long tables, a banner with the wrong date and four generations of the same laugh. Someone reads all the names aloud. It takes longer than anyone expected.', 'Uzun masalar, tarihi yanlış bir pankart ve dört kuşaktır aynı kahkaha. Biri bütün isimleri yüksek sesle okuyor. Kimsenin beklemediği kadar uzun sürüyor.');
      },
      { ...costs(), badge: 'Costs more', tone: 'good' },
    ),
    opt(
      'book',
      (c) => c.t('Write a short book of all the lives', 'Bütün hayatların kısa bir kitabını yaz'),
      (c) => say(c, { sma: [2, 3], hap: [-1, 2], leg: [25, 40] }, 'A winter of evenings. One page a life, no more. The hardest page is your own, which you leave for the next generation to finish.', 'Bir kış boyunca akşamlar. Her hayata bir sayfa, fazlası değil. En zor sayfa kendi sayfan; onu bitirmeyi bir sonraki kuşağa bırakıyorsun.'),
      { requires: (c) => c.p.stats.smarts >= 55, requiresLabel: 'Needs Smarts 55+' },
    ),
    opt(
      'trees',
      (c) => c.t('Plant one tree for each generation', 'Her kuşak için bir ağaç dik'),
      (c) => {
        pay(c, 'amt2');
        return say(c, { hea: [1, 3], hap: [2, 4], leg: [10, 15] }, "A short row of saplings with no labels. You know which is which. In spring the founder's tree comes out early, which feels deliberate.", 'Etiketsiz, kısa bir fidan sırası. Hangisinin hangisi olduğunu biliyorsun. Baharda kurucunun ağacı erkenden yaprak açıyor; bilerek yapıyormuş gibi.');
      },
      { ...costs('amt2') },
    ),
    opt('none', (c) => c.t("Families don't need birthdays", 'Ailelerin doğum günü olmaz'), (c) => say(c, { hap: [0, 1] }, 'You let the year pass like any other. Which, you suppose, is how the family\'s opening year passed too.', 'Yılı herhangi bir yıl gibi geçiriyorsun. Ailenin başlangıç yılı da muhtemelen böyle geçmişti.')),
  ],
});

// ------------------------------------------------------------------ 4. an old heirloom with a thin story (Yadigârlar, aile arşivleri)

const thinStory = (c: Ctx) => c.s.dynasty.heirlooms.filter((x) => x.generations >= 3 && (x.story?.length ?? 0) <= 1);

const heirloomStory = gx({
  id: 'base.gx_heirloom_story',
  minGen: 4,
  minAge: 25,
  maxAge: 85,
  once: true,
  repeat: 'once_per_generation',
  category: 'heirloom',
  gate: (c) => thinStory(c).length > 0,
  prep: (c) => {
    c.vars.uid = c.rng.pick(thinStory(c)).uid;
    const e = elders(c);
    c.vars.eld = e.length ? e[0].person.id : '';
    c.vars.amt = wage(c, c.rng.int(150, 350));
  },
  title: (c) => c.t(`The ${hw(itemAt(c)!).en} has almost no story`, `${cap(hw(itemAt(c)!).gen)} neredeyse hiç hikâyesi yok`),
  text: (c) => {
    const item = itemAt(c)!;
    const from = founderOf(item);
    return c.t(
      `The ${hw(item).en} has changed hands ${item.generations} times${from ? `, starting with ${from}` : ''}, and its written story is ${item.story?.length ? 'a single line' : 'empty'}. A grandchild asks what happened to it in all those years, and you do not know.`,
      `${cap(hw(item).nom)}${from ? `, ${abl(from)} başlayarak` : ''} ${item.generations} kez el değiştirdi ve yazılı hikâyesi ${item.story?.length ? 'tek bir satır' : 'boş'}. Bir torun bunca yılda başından neler geçtiğini soruyor; bilmiyorsun.`,
    );
  },
  choices: [
    opt(
      'ask',
      (c) => c.t(`Ask ${pname(c, 'eld')} what they remember`, `${dat(pname(c, 'eld'))} neyi hatırladığını sor`),
      (c) => {
        near(c, c.vars.eld, [4, 7]);
        storyLine(c, itemAt(c), `In ${c.s.year} ${pname(c, 'eld')} told what they remembered of it, and it was written down.`, `${c.s.year} yılında ${pname(c, 'eld')} onunla ilgili hatırladıklarını anlattı ve yazıya geçirildi.`);
        return say(c, { hap: [2, 4], leg: [10, 15] }, 'Two afternoons, one recorder, a lot of "or was it the other house?" You end with half a page that is mostly true.', 'İki öğleden sonra, bir ses kaydedici ve bolca "yoksa öbür ev miydi?". Sonunda çoğu doğru yarım sayfan oluyor.');
      },
      { hidden: (c) => !alive(person(c, 'eld')), tone: 'good' },
    ),
    opt(
      'research',
      (c) => c.t('Pay a restorer to read its marks', 'Bir restoratöre izlerini okut'),
      (c) => {
        pay(c);
        storyLine(c, itemAt(c), `In ${c.s.year} a restorer dated its repairs: three hands, three different decades.`, `${c.s.year} yılında bir restoratör onarımlarını tarihlendirdi: üç el, üç ayrı on yıl.`);
        return say(c, { sma: [1, 3], leg: [10, 20] }, 'Three repairs, three different hands, three decades apart. The object has been telling its own story all along, in glue.', 'Üç onarım, üç ayrı el, aralarında onar yıl. Eşya baştan beri kendi hikâyesini anlatıyormuş; tutkalla.');
      },
      { ...costs() },
    ),
    opt(
      'legend',
      (c) => c.t('Write a family legend for it, marked as one', 'Ona bir aile efsanesi yaz, efsane olduğunu belirterek'),
      (c) => {
        storyLine(c, itemAt(c), `In ${c.s.year} a story was written for it, labelled "a family legend, not a record".`, `${c.s.year} yılında ona bir hikâye yazıldı; üstünde "kayıt değil, aile efsanesi" notuyla.`);
        return say(c, { hap: [2, 4], leg: [3, 8] }, 'It involves a storm and a train and is labelled honestly. The grandchild prefers it to the truth, and remembers the label too.', 'İçinde bir fırtına ve bir tren var ve dürüstçe etiketlenmiş. Torun onu gerçeğe tercih ediyor, etiketi de hatırlıyor.');
      },
    ),
    opt('blank', (c) => c.t('Leave the gaps as they are', 'Boşluklar olduğu gibi kalsın'), (c) => say(c, { hap: [0, 1] }, 'Some things are kept, not explained. You tell the grandchild exactly that, and they seem satisfied, for now.', 'Bazı şeyler açıklanmaz, saklanır. Toruna tam olarak bunu söylüyorsun; şimdilik yetiyor gibi.')),
  ],
});

// ------------------------------------------------------------------ 5. stayers or movers (Göç ve memleket)

const cities = (c: Ctx) => [...new Set(pastLives(c).map((l) => l.city).filter((x) => !!x))];
/** 1: every earlier life lived in the player's own city; -1: three or more different cities; 0: neither. */
const placeKind = (c: Ctx) => {
  const lives = pastLives(c);
  if (lives.length < 3) return 0;
  const cs = cities(c);
  if (cs.length === 1 && cs[0] === c.p.city && lives.every((l) => l.city === c.p.city)) return 1;
  return cs.length >= 3 ? -1 : 0;
};

const placeIdentity = gx({
  id: 'base.gx_place_identity',
  minGen: 4,
  minAge: 25,
  maxAge: 80,
  once: true,
  repeat: 'once_per_generation',
  gate: (c) => placeKind(c) !== 0,
  prep: (c) => {
    c.vars.pk = placeKind(c);
    c.vars.amt = wage(c, c.rng.int(300, 700));
  },
  title: (c) => (Number(c.vars.pk) === 1 ? c.t('Never left', 'Hiç ayrılmadılar') : c.t('Never stayed', 'Hiç durmadılar')),
  text: (c) => {
    const n = pastLives(c).length;
    if (Number(c.vars.pk) === 1)
      return c.t(
        `All ${n} lives before you were lived in ${cityName(c.p.city, 'en')}. ${kidsAged(c, 17, 40).length ? 'Your child has been offered a place far away' : 'A cousin is moving abroad'}, and the family is waiting to hear what its head thinks about leaving.`,
        `Senden önceki ${n} hayatın hepsi ${loc(cityName(c.p.city, 'tr'))} geçti. ${kidsAged(c, 17, 40).length ? 'Çocuğuna uzak bir yerde bir fırsat çıktı' : 'Bir kuzen yurt dışına taşınıyor'} ve aile, büyüğünün ayrılmak hakkında ne düşündüğünü bekliyor.`,
      );
    const cs = cities(c);
    return c.t(
      `The family has lived in ${cs.length} different cities in ${n} lives: ${cs.map((x) => cityName(x, 'en')).join(', ')}. Your partner asks, half joking, whether this one is going to be home.`,
      `Aile ${n} hayatta ${cs.length} ayrı şehirde yaşadı: ${cs.map((x) => cityName(x, 'tr')).join(', ')}. Eşin yarı şaka, burasının ev olup olmayacağını soruyor.`,
    );
  },
  choices: [
    // stayers
    opt(
      'go',
      (c) => c.t('Tell the child to go', 'Çocuğa gitmesini söyle'),
      (c) => {
        nearAll(c, ['child'], [3, 6]);
        return say(c, { hap: [-2, 2], leg: [5, 10] }, 'You say it at the station, which is the hardest place to say it. The train is on time. You stand there until it is out of sight anyway.', 'İstasyonda söylüyorsun; söylemek için en zor yer. Tren tam vaktinde. Yine de gözden kaybolana kadar orada duruyorsun.');
      },
      { hidden: (c) => Number(c.vars.pk) !== 1 || kidsAged(c, 17, 40).length === 0 },
    ),
    opt(
      'stay',
      (c) => c.t('Ask them to stay close', 'Yakında kalmalarını iste'),
      (c) => {
        nearAll(c, ['child'], [-3, 2]);
        return say(c, { hap: [1, 3] }, 'They stay, for now, and you never quite know whether it was for you. The family table keeps its chairs.', 'Şimdilik kalıyorlar ve bunu senin için mi yaptıklarını hiç tam bilemiyorsun. Aile sofrası sandalyelerini koruyor.');
      },
      { hidden: (c) => Number(c.vars.pk) !== 1 || kidsAged(c, 17, 40).length === 0 },
    ),
    opt(
      'history',
      (c) => c.t("Join the town's history society", 'Şehrin tarih derneğine katıl'),
      (c) => say(c, { sma: [1, 3], hap: [1, 3], leg: [10, 15] }, 'Monthly meetings, bad coffee, very good maps. Your family name appears in three of them, in the same street.', 'Aylık toplantılar, kötü kahve, çok iyi haritalar. Aile adın üçünde, aynı sokakta geçiyor.'),
      { hidden: (c) => Number(c.vars.pk) !== 1 },
    ),
    // movers
    opt(
      'home',
      (c) => c.t('Say yes: this is home now', 'Evet de: artık burası ev'),
      (c) => {
        const p = c.h.partner();
        if (p) near(c, p.person.id, [4, 7]);
        return say(c, { hap: [2, 4], leg: [5, 10] }, 'You plant something that takes ten years to grow. It is the most permanent thing anyone in the family has bought.', 'Büyümesi on yıl sürecek bir şey dikiyorsun. Ailede birinin aldığı en kalıcı şey bu.');
      },
      { hidden: (c) => Number(c.vars.pk) !== -1 },
    ),
    opt(
      'map',
      (c) => c.t('Hang a map with all the cities on it', 'Bütün şehirlerin olduğu bir harita as'),
      (c) => {
        pay(c);
        return say(c, { hap: [2, 3], leg: [10, 15] }, 'Pins, thread, a name and a year at each stop. Guests follow the thread with a finger and ask which one was the best. Nobody agrees.', 'Raptiyeler, iplik, her durakta bir isim ve bir yıl. Misafirler ipliği parmaklarıyla takip edip hangisinin en iyisi olduğunu soruyor. Kimse anlaşamıyor.');
      },
      { ...costs(), hidden: (c) => Number(c.vars.pk) !== -1 },
    ),
    opt('road', (c) => c.t('Say the road is the family home', 'Yolun ailenin evi olduğunu söyle'), (c) => say(c, { hap: [1, 3] }, 'Your partner laughs and does not unpack the last box. It stays in the hall, labelled "next time".', 'Eşin gülüyor ve son koliyi açmıyor. Koridorda, üstünde "bir dahaki sefere" yazısıyla duruyor.'), { hidden: (c) => Number(c.vars.pk) !== -1 }),
  ],
});

// ------------------------------------------------------------------ 6. who keeps the heirloom next (Yadigârlar, akrabalık)

const nextHolder = gx({
  id: 'base.gx_next_holder',
  minGen: 4,
  minAge: 45,
  maxAge: 90,
  once: true,
  repeat: 'once_per_generation',
  category: 'heirloom',
  needs: ['child'],
  gate: (c) => c.s.dynasty.heirlooms.some((x) => x.generations >= 3) && kidsAged(c, 16, 60).length >= 2,
  prep: (c) => {
    c.vars.uid = [...c.s.dynasty.heirlooms].sort((a, b) => b.generations - a.generations)[0].uid;
    const ks = [...kidsAged(c, 16, 60)].sort((a, b) => c.h.ageOf(b.person) - c.h.ageOf(a.person));
    c.vars.a = ks[0].person.id;
    c.vars.b = ks[1].person.id;
  },
  title: (c) => c.t(`Two hands for the ${hw(itemAt(c)!).en}`, `${cap(hw(itemAt(c)!).dat)} iki el`),
  text: (c) => {
    const item = itemAt(c)!;
    return c.t(
      `The ${hw(item).en} has gone to the head of the family ${item.generations} times. ${pname(c, 'a')} and ${pname(c, 'b')} both want to be next, and both have started being very helpful around the house.`,
      `${cap(hw(item).nom)} ${item.generations} kez ailenin başına geçene gitti. ${pname(c, 'a')} da ${pname(c, 'b')} da sıradaki olmak istiyor ve ikisi de evde birden çok yardımsever oldu.`,
    );
  },
  choices: [
    opt(
      'will',
      (c) => c.t(`Name ${pname(c, 'a')} in your will`, `Vasiyetine ${acc(pname(c, 'a'))} yaz`),
      (c) => {
        // the will is the engine's own choice of heir (game.ts: `heir:<id>` in the player's flags)
        for (const f of Object.keys(c.p.flags)) if (f.startsWith('heir:')) c.h.unflag(f);
        c.h.flag(`heir:${c.vars.a}`);
        near(c, c.vars.a, [5, 8]);
        near(c, c.vars.b, [-8, -4]);
        return say(c, { hap: [-1, 1], leg: [3, 8] }, `It is settled, on paper. ${pname(c, 'b')} says it is fine, in a voice that has decided to be fine later.`, `Kâğıt üstünde karar verildi. ${pname(c, 'b')} sorun olmadığını söylüyor; sonra sorun olmamaya karar vermiş bir sesle.`);
      },
      { badge: 'Big change' },
    ),
    opt(
      'willb',
      (c) => c.t(`Name ${pname(c, 'b')} in your will`, `Vasiyetine ${acc(pname(c, 'b'))} yaz`),
      (c) => {
        for (const f of Object.keys(c.p.flags)) if (f.startsWith('heir:')) c.h.unflag(f);
        c.h.flag(`heir:${c.vars.b}`);
        near(c, c.vars.b, [5, 8]);
        near(c, c.vars.a, [-8, -4]);
        return say(c, { hap: [-1, 1], leg: [3, 8] }, `The younger one, then. ${pname(c, 'a')} takes it with a smile that does not reach the eyes and asks to keep something smaller instead.`, `Küçük olan o hâlde. ${pname(c, 'a')} gözlerine ulaşmayan bir gülümsemeyle kabul ediyor ve yerine daha küçük bir şey saklamak istiyor.`);
      },
      { badge: 'Big change' },
    ),
    opt(
      'together',
      (c) => c.t('Tell them it goes with the family, not a favourite', 'Gözdeye değil, ailenin başına gittiğini söyle'),
      (c) => {
        near(c, c.vars.a, [1, 3]);
        near(c, c.vars.b, [1, 3]);
        return say(c, { hap: [1, 2], leg: [5, 10] }, 'The rule disappoints both of them equally, which is a kind of fairness. The helpfulness around the house continues, just in case.', 'Kural ikisini de aynı ölçüde hayal kırıklığına uğratıyor; bu da bir tür adalet. Evdeki yardımseverlik, ne olur ne olmaz diye, sürüyor.');
      },
    ),
  ],
});

// ------------------------------------------------------------------ 7. how big the family has become (Akrabalık ilişkileri)

const branches = (c: Ctx) => pastLives(c).reduce((a, l) => a + l.children, 0);

const reunion = gx({
  id: 'base.gx_reunion',
  minGen: 4,
  minAge: 30,
  maxAge: 85,
  once: true,
  repeat: 'once_per_generation',
  gate: (c) => pastLives(c).length >= 3 && branches(c) >= 8,
  prep: (c) => {
    c.vars.amt = wage(c, c.rng.int(600, 1400));
  },
  title: tt('Everyone, in one place?', 'Herkes, tek bir yerde mi?'),
  text: (c) => {
    const f = c.s.dynasty.lives[0];
    return c.t(
      `Counting from ${f.name}, the heads of this family alone raised ${branches(c)} children. Their children had children. A cousin you know only from messages suggests getting everyone in one place, once.`,
      `${abl(f.name)} bu yana yalnızca bu ailenin büyükleri ${branches(c)} çocuk büyüttü. Onların da çocukları oldu. Yalnızca mesajlardan tanıdığın bir kuzen herkesi bir kez, tek bir yerde toplamayı öneriyor.`,
    );
  },
  choices: [
    opt(
      'big',
      (c) => c.t('Organise it, all of it', 'Hepsini sen organize et'),
      (c) => {
        pay(c);
        nearAll(c, ['sibling', 'child', 'mother', 'father', 'grandparent'], [3, 6]);
        return say(c, { hap: [2, 5], hea: [-1, 0], leg: [20, 30] }, 'Name tags with the branch in brackets, a photographer on a ladder and two cousins who turn out to have worked in the same building for years.', 'Parantez içinde dalın yazdığı yaka kartları, merdivende bir fotoğrafçı ve yıllardır aynı binada çalıştıkları ortaya çıkan iki kuzen.');
      },
      { ...costs(), badge: 'Costs more', tone: 'good' },
    ),
    opt('group', (c) => c.t('Start a family tree everyone can add to', 'Herkesin ekleyebileceği bir aile ağacı başlat'), (c) => say(c, { sma: [1, 3], leg: [10, 15] }, 'Within a month the tree has two hundred names and one long argument about a great-aunt\'s birth year. It is the liveliest the family has been in years.', 'Bir ay içinde ağaçta iki yüz isim ve bir büyük teyzenin doğum yılı üzerine uzun bir tartışma var. Aile yıllardır bu kadar canlı olmamıştı.')),
    opt('small', (c) => c.t('Keep to your own branch', 'Kendi dalınla yetin'), (c) => say(c, { hap: [1, 2] }, 'You send your apologies and a photo. The reunion happens without you and the photo is in the middle of the table, which is something.', 'Özrünü ve bir fotoğraf gönderiyorsun. Buluşma sensiz oluyor ve fotoğraf masanın ortasında duruyor; o da bir şey.')),
  ],
});

export const batch2Gen4Events: EventDef[] = [tradeLine, townBench, familyYears, heirloomStory, placeIdentity, nextHolder, reunion];
