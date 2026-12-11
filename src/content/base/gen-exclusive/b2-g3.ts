import type { Ctx, EventDef } from '../../types';
import type { LifeRecord } from '../../../engine/types';
import { careerOf, lifeAge } from '../ancestors';
import { getCountry } from '../../../engine/world';
import { cityName } from '../../../engine/places';
import { lowerEn, lowerTr } from './shared';
import {
  RefE,
  RefT,
  abl,
  alive,
  bumpPerson,
  costs,
  dat,
  echo,
  elders,
  firstName,
  fmtAmt,
  founderOf,
  gen,
  gone,
  gx,
  hw,
  itemAt,
  keepRec,
  kidsAged,
  near,
  nearAll,
  opt,
  pastLives,
  pay,
  person,
  pname,
  recAt,
  recB,
  say,
  siblings,
  storyLine,
  tt,
  wage,
} from './kit';

// Batch 2, generation 3 and later (10 here, with base.gx_bereaved_elder in b2-g2.ts: 11 of the 38). Two or more
// lives behind the player: patterns across lives (money, jobs, ages), choices that come back, the old country.

// ------------------------------------------------------------------ 1. the school poster (Ataların meslekleri, eğitim)

/** Two earlier lives with different jobs we can name. */
function twoTrades(c: Ctx): [LifeRecord, LifeRecord] | undefined {
  const withJob = pastLives(c).filter((l) => !!careerOf(c, l));
  for (let i = 0; i < withJob.length; i++)
    for (let j = i + 1; j < withJob.length; j++) if (careerOf(c, withJob[i])!.en !== careerOf(c, withJob[j])!.en) return [withJob[i], withJob[j]];
  return undefined;
}

const schoolPoster = gx({
  id: 'base.gx_school_poster',
  minGen: 3,
  minAge: 28,
  maxAge: 65,
  once: true,
  repeat: 'once_per_generation',
  needs: ['child'],
  gate: (c) => kidsAged(c, 8, 15).length > 0 && !!twoTrades(c),
  prep: (c) => {
    const [a, b] = twoTrades(c)!;
    keepRec(c, a, 'ai');
    keepRec(c, b, 'bi');
    c.vars.kid = c.rng.pick(kidsAged(c, 8, 15)).person.id;
  },
  title: (c) => c.t(`${pname(c, 'kid')}'s family poster`, `${gen(pname(c, 'kid'))} aile panosu`),
  text: (c) => {
    const a = recAt(c);
    const b = recB(c);
    const ja = careerOf(c, a)!;
    const jb = careerOf(c, b)!;
    const k = pname(c, 'kid');
    return c.t(
      `The teacher wants a poster: "What did my family do?" ${k} has found two: ${a.name}, ${lowerEn(ja.en)}, and ${b.name}, ${lowerEn(jb.en)}. There is room for one.`,
      `Öğretmen bir pano istiyor: "Ailem ne iş yapardı?" ${k} iki isim buldu: ${lowerTr(ja.tr)} ${a.name} ve ${lowerTr(jb.tr)} ${b.name}. Panoda birine yer var.`,
    );
  },
  choices: [
    opt(
      'a',
      (c) => c.t(`Make it about ${firstName(recAt(c))}`, `${firstName(recAt(c))} üzerine olsun`),
      (c) => {
        bumpPerson(c, c.vars.kid, 'smarts', [2, 4]);
        near(c, c.vars.kid, [2, 4]);
        return say(c, { hap: [1, 2] }, `You dig out a payslip and a photo. The poster is neat, factual and gets a solid mark. ${pname(c, 'kid')} can now explain a job that has changed beyond recognition.`, `Bir maaş bordrosu ve bir fotoğraf buluyorsun. Pano derli toplu, gerçeklere dayalı ve iyi bir not alıyor. ${pname(c, 'kid')} artık tanınmayacak kadar değişmiş bir mesleği anlatabiliyor.`);
      },
    ),
    opt(
      'b',
      (c) => c.t(`Make it about ${firstName(recB(c))}`, `${firstName(recB(c))} üzerine olsun`),
      (c) => {
        if (c.rng.chance(0.5)) {
          bumpPerson(c, c.vars.kid, 'smarts', [3, 5]);
          near(c, c.vars.kid, [3, 5]);
          return say(c, { hap: [2, 4] }, 'You tell the stories you were told. The poster has more glitter than facts, and the class votes it the best. The teacher asks to meet the family.', 'Sana anlatılan hikâyeleri anlatıyorsun. Panoda gerçekten çok sim var ve sınıf onu en iyisi seçiyor. Öğretmen aileyle tanışmak istiyor.');
        }
        bumpPerson(c, c.vars.kid, 'smarts', [0, 1]);
        return say(c, { hap: [-2, 0] }, 'Half the stories turn out to be about someone else. The poster gets "please check your sources" in red, which is the most honest review the family has had.', 'Hikâyelerin yarısı başka birine aitmiş. Panoya kırmızı kalemle "lütfen kaynaklarını kontrol et" yazılıyor; ailenin aldığı en dürüst eleştiri.');
      },
      { badge: 'Risky' },
    ),
    opt(
      'both',
      (c) => c.t('Fit both in, somehow', 'İkisini de bir şekilde sığdır'),
      (c) => {
        bumpPerson(c, c.vars.kid, 'smarts', [1, 3]);
        return say(c, { hap: [-2, -1], leg: [5, 10] }, 'You stay up until one with scissors and a timeline. The poster folds out. Nobody asked for a fold-out poster. It is magnificent.', 'Gece birde makas ve bir zaman çizelgesiyle hâlâ ayaktasın. Pano katlanarak açılıyor. Kimse katlanır pano istememişti. Muhteşem oluyor.');
      },
      { requires: (c) => c.p.stats.smarts >= 60, requiresLabel: 'Needs Smarts 60+' },
    ),
    opt(
      'kid',
      (c) => c.t(`Let ${pname(c, 'kid')} choose`, `${pname(c, 'kid')} seçsin`),
      (c) => {
        near(c, c.vars.kid, [4, 7]);
        return say(c, { hap: [1, 3] }, `${pname(c, 'kid')} chooses neither and draws you, at work, looking tired. "You are in the family too," says the caption. You keep it.`, `${pname(c, 'kid')} ikisini de seçmiyor, seni işte yorgun hâlde çiziyor. Altında "Sen de ailedensin" yazıyor. Saklıyorsun.`);
      },
      { tone: 'good' },
    ),
  ],
});

// ------------------------------------------------------------------ 2. the family's red ink (Geçmiş kuşakların hataları)

const inRed = (c: Ctx) => pastLives(c).filter((l) => gone(l) && l.netWorth < 0);

const redPattern = gx({
  id: 'base.gx_red_pattern',
  minGen: 3,
  minAge: 22,
  maxAge: 65,
  once: true,
  repeat: 'once_per_generation',
  category: 'money',
  gate: (c) => inRed(c).length >= 2 || (inRed(c).length >= 1 && c.p.money < 0),
  prep: (c) => {
    const reds = inRed(c);
    const a = c.rng.pick(reds);
    keepRec(c, a, 'ai');
    const b = reds.find((x) => x !== a);
    c.vars.bi = b ? c.s.dynasty.lives.indexOf(b) : -1;
    const e = elders(c);
    c.vars.eld = e.length ? e[0].person.id : '';
  },
  title: tt('The family habit', 'Ailenin huyu'),
  text: (c) => {
    const a = recAt(c);
    const b = Number(c.vars.bi) >= 0 ? recB(c) : undefined;
    return b
      ? c.t(
          `Going through old papers you notice it: ${a.name} and ${b.name} both ended their lives owing money. The letter from your bank this morning looks very familiar.`,
          `Eski kâğıtları karıştırırken fark ediyorsun: ${a.name} da ${b.name} da hayatlarını borçlu kapattı. Bu sabah bankadan gelen mektup çok tanıdık görünüyor.`,
        )
      : c.t(
          `${RefE(c, a)} ended in the red, and so, this month, does your account. The bank's letter reads like one from the family box.`,
          `${RefT(c, a)} hayatını ekside kapattı; bu ay senin hesabın da ekside. Bankanın mektubu aile kutusundaki mektuplardan biri gibi.`,
        );
  },
  choices: [
    opt(
      'vow',
      (c) => c.t('Cut up the cards, today', 'Kartları bugün kes'),
      (c) => say(c, { hap: [-5, -3], usd: [300, 900], sma: [1, 1], leg: [5, 10] }, 'Scissors, a list and a very boring year. By December there is money left at the end of a month, and you write the date down.', 'Bir makas, bir liste ve çok sıkıcı bir yıl. Aralıkta ay sonunda para artıyor ve tarihi bir kenara yazıyorsun.'),
      { badge: 'Breaks the chain', tone: 'good' },
    ),
    opt(
      'ask',
      (c) => c.t('Ask the eldest how it happened', 'En büyüğe nasıl olduğunu sor'),
      (c) => {
        near(c, c.vars.eld, [2, 5]);
        return say(c, { sma: [2, 4], hap: [0, 2] }, 'The answer is long and flatters nobody: a good year spent as if every year would be one. You write the warning signs inside a cupboard door.', 'Cevap uzun ve kimseyi parlatmıyor: her yıl öyle olacakmış gibi harcanmış iyi bir yıl. Uyarı işaretlerini bir dolap kapağının içine yazıyorsun.');
      },
      { hidden: (c) => !alive(person(c, 'eld')) },
    ),
    opt(
      'curse',
      (c) => c.t('It is not a curse', 'Bu bir lanet değil'),
      (c) =>
        c.rng.chance(0.5)
          ? say(c, { hap: [2, 4] }, 'You decide history is not a sentence. You sleep well. That, at least, is new in this family.', 'Tarihin bir hüküm olmadığına karar veriyorsun. İyi uyuyorsun. Bu en azından bu ailede yeni.')
          : say(c, { usd: [-600, -200], hap: [-2, -1] }, 'To prove it is not a curse you buy something you do not need. It is, you realise in the car park, exactly how it starts.', 'Lanet olmadığını kanıtlamak için ihtiyacın olmayan bir şey alıyorsun. Otoparkta, işin tam da böyle başladığını fark ediyorsun.'),
      { badge: 'Risky' },
    ),
  ],
});

// ------------------------------------------------------------------ 3. the heirloom at a family wedding (Yadigâr, akrabalık)

const heirloomWedding = gx({
  id: 'base.gx_heirloom_wedding',
  minGen: 3,
  minAge: 35,
  maxAge: 85,
  once: true,
  repeat: 'once_per_generation',
  category: 'heirloom',
  needs: ['sibling'],
  gate: (c) => siblings(c).length > 0 && c.s.dynasty.heirlooms.some((x) => x.generations >= 2),
  prep: (c) => {
    c.vars.uid = c.rng.pick(c.s.dynasty.heirlooms.filter((x) => x.generations >= 2)).uid;
    c.vars.sib = c.rng.pick(siblings(c)).person.id;
    c.vars.amt = wage(c, c.rng.int(150, 300));
  },
  title: (c) => c.t(`${pname(c, 'sib')} asks for the ${hw(itemAt(c)!).en}`, `${pname(c, 'sib')} ${hw(itemAt(c)!).acc} istiyor`),
  text: (c) => {
    const item = itemAt(c)!;
    const w = hw(item);
    const s = pname(c, 'sib');
    const from = founderOf(item);
    return c.t(
      `${s}'s child is getting married, and ${s} wants the ${w.en}${from ? ` that ${from} once kept` : ''} on the table, so the day has "something of the family". It has changed hands ${item.generations} times and never left the heir's house.`,
      `${gen(s)} çocuğu evleniyor; ${s}, düğün gününde "aileden bir şey" olsun diye ${from ? `bir zamanlar ${gen(from)} sakladığı ` : ''}${w.acc} masada görmek istiyor. ${item.generations} kez el değiştirdi ve mirasçının evinden hiç çıkmadı.`,
    );
  },
  choices: [
    opt(
      'lend',
      (c) => c.t('Lend it for the day', 'Bir günlüğüne ver'),
      (c) => {
        const item = itemAt(c);
        if (c.rng.chance(0.8)) {
          near(c, c.vars.sib, [5, 9]);
          storyLine(c, item, `In ${c.s.year} it stood on the head table at a family wedding.`, `${c.s.year} yılında bir aile düğününde baş masada durdu.`);
          return say(c, { leg: [5, 10] }, "It sits on the head table in every photo. It comes back wrapped in a napkin with the couple's names on it.", 'Bütün fotoğraflarda baş masada duruyor. Gelinle damadın isimleri yazılı bir peçeteye sarılı olarak geri geliyor.');
        }
        storyLine(c, item, `It came back from a family wedding in ${c.s.year} with a new scratch.`, `${c.s.year} yılında bir aile düğününden yeni bir çizikle döndü.`);
        near(c, c.vars.sib, [3, 5]);
        return say(c, { hap: [-4, -2] }, 'It comes back with a scratch and a long apology. The scratch is small. You look at it for a long time anyway.', 'Bir çizik ve uzun bir özürle geri geliyor. Çizik küçük. Yine de ona uzun uzun bakıyorsun.');
      },
      { badge: 'Risky' },
    ),
    opt(
      'bring',
      (c) => c.t('Bring it yourself and stay for the wedding', 'Kendin götür, düğüne de kal'),
      (c) => {
        pay(c);
        near(c, c.vars.sib, [6, 10]);
        storyLine(c, itemAt(c), `In ${c.s.year} it went to a family wedding on the heir's lap and came home the same night.`, `${c.s.year} yılında mirasçının kucağında bir aile düğününe gitti ve aynı gece eve döndü.`);
        return say(c, { hap: [3, 5] }, 'You hold it on your lap in the car like a cake. At the reception you tell its story twice and dance once, badly.', 'Arabada pasta taşır gibi kucağında tutuyorsun. Düğünde hikâyesini iki kez anlatıp bir kez, kötü dans ediyorsun.');
      },
      { ...costs(), badge: 'Costs more', tone: 'good' },
    ),
    opt(
      'photo',
      (c) => c.t('Send a framed photo of it instead', 'Onun yerine çerçeveli bir fotoğrafını gönder'),
      (c) => {
        near(c, c.vars.sib, [0, 3]);
        return say(c, { hap: [0, 1] }, 'The photo stands on the head table, a little smaller than everyone imagined. A few guests ask where the real one is. "Safe," says the bride\'s parent, with a look.', 'Fotoğraf baş masada duruyor, herkesin hayal ettiğinden biraz küçük. Birkaç misafir aslının nerede olduğunu soruyor. "Güvende," diyor gelinin ailesi, anlamlı bir bakışla.');
      },
    ),
    opt(
      'no',
      (c) => c.t('Say it does not leave the house', 'Evden çıkmayacağını söyle'),
      (c) => {
        near(c, c.vars.sib, [-10, -6]);
        return say(c, { hap: [-1, 1] }, `"It is not only yours, you know," says ${pname(c, 'sib')}, and hangs up. You hear about the wedding from photos.`, `"Yalnızca senin değil, biliyorsun," diyor ${pname(c, 'sib')} ve telefonu kapatıyor. Düğünü fotoğraflardan öğreniyorsun.`);
      },
      { tone: 'bad' },
    ),
  ],
});

// ------------------------------------------------------------------ 4. an invitation from the old country (Göç ve memleket)

const rootsInvite = gx({
  id: 'base.gx_roots_invite',
  minGen: 3,
  minAge: 18,
  maxAge: 75,
  once: true,
  repeat: 'once_per_generation',
  // the grandchildren of the life that left, and later: locals now, with a homeland they never lived in
  gate: (c) => {
    const r = c.s.dynasty.roots;
    return !!r && !!r.city && r.countryId !== c.p.countryId && c.s.dynasty.generation >= r.generation + 2;
  },
  prep: (c) => {
    c.vars.amt = wage(c, c.rng.int(500, 1000));
    c.vars.amt2 = wage(c, c.rng.int(900, 1600));
  },
  title: (c) => c.t(`An invitation from ${cityName(c.s.dynasty.roots!.city, 'en')}`, `${abl(cityName(c.s.dynasty.roots!.city, 'tr'))} bir davet`),
  text: (c) => {
    const r = c.s.dynasty.roots!;
    const co = getCountry(r.countryId);
    return c.t(
      `The family left ${cityName(r.city, 'en')}, ${co.name}, in generation ${r.generation}. A distant relative there has found you and invites you to a wedding. You have never been. Your name is spelled the old way on the envelope.`,
      `Aile ${r.generation}. kuşakta ${co.nameTr}, ${abl(cityName(r.city, 'tr'))} ayrılmıştı. Oradaki uzak bir akraban seni bulmuş ve bir düğüne çağırıyor. Hiç gitmedin. Zarfta adın eski usulle yazılmış.`,
    );
  },
  choices: [
    opt(
      'go',
      (c) => c.t('Go', 'Git'),
      (c) => {
        pay(c);
        c.h.flag('travelled');
        return say(c, { hap: [4, 7], sma: [1, 3], leg: [10, 20] }, 'Everyone there knows a version of your family that you do not. An old woman holds your face in both hands and says a name that is not yours. You let her.', 'Oradaki herkes ailenin senin bilmediğin bir hâlini tanıyor. Yaşlı bir kadın yüzünü iki eliyle tutup sana ait olmayan bir isim söylüyor. Bırakıyorsun.');
      },
      { ...costs(), badge: 'Costs more', tone: 'good' },
    ),
    opt(
      'kids',
      (c) => c.t('Go, and take the children', 'Git, çocukları da götür'),
      (c) => {
        pay(c, 'amt2');
        c.h.flag('travelled');
        nearAll(c, ['child'], [4, 7]);
        return say(c, { hap: [4, 6], leg: [15, 25] }, 'The children are bored for a day and then refuse to leave. They come home with three words of the old language and use them on you constantly.', 'Çocuklar bir gün sıkılıyor, sonra dönmek istemiyor. Eski dilden üç kelimeyle dönüyorlar ve sürekli sana karşı kullanıyorlar.');
      },
      { ...costs('amt2'), badge: 'Costs more', hidden: (c) => kidsAged(c, 5, 30).length === 0 },
    ),
    opt('gift', (c) => c.t('Send a gift instead', 'Onun yerine bir hediye gönder'), (c) => say(c, { usd: [-120, -60], leg: [3, 6] }, 'You send a gift and a family photo. A video comes back of everyone dancing, and one person holding your photo up, dancing with it.', 'Bir hediye ve bir aile fotoğrafı gönderiyorsun. Herkesin dans ettiği bir video geliyor; biri senin fotoğrafını havaya kaldırmış, onunla dans ediyor.')),
    opt('no', (c) => c.t('Decline', 'Gitme'), (c) => say(c, { hap: [-3, -1] }, 'You write a kind no. The envelope with the old spelling stays on the fridge for a year.', 'Nazik bir hayır yazıyorsun. Adının eski usulle yazıldığı zarf bir yıl buzdolabında kalıyor.')),
  ],
});

// ------------------------------------------------------------------ 5. the same offer, one generation on (Geçmiş kuşakların hataları)

type Temptation = { en: [string, string]; tr: [string, string]; gain: [number, number] };
/** The private choices (dynasty.echoes) that can be offered again: what was done, and the offer now. */
const TEMPTATIONS: Record<string, Temptation> = {
  mr_paid_bribe: {
    en: ['paid a clerk to move a permit along', 'A clerk at the planning office tells you your permit could move faster, "with a little consideration".'],
    tr: ['bir izni hızlandırmak için memura para verdiğini', 'İmar müdürlüğünde bir memur, iznin "ufak bir jestle" daha hızlı çıkabileceğini söylüyor.'],
    gain: [300, 800],
  },
  mr_cash_deal: {
    en: ['took a cash deal to keep a job off the books', 'A builder offers you a much better price if you pay in cash and nobody writes anything down.'],
    tr: ['bir işi kayıt dışı tutmak için elden anlaşma yaptığını', 'Bir usta, nakit ödersen ve kimse bir şey yazmazsa çok daha iyi bir fiyat teklif ediyor.'],
    gain: [400, 1000],
  },
  mr_vote_cash: {
    en: ['took money for a vote', "A local candidate's man is going door to door with envelopes. He knows your surname. He seems to expect a yes."],
    tr: ['oyu için para aldığını', 'Yerel bir adayın adamı kapı kapı zarf dağıtıyor. Soyadını biliyor. Evet dememi bekliyor gibi.'],
    gain: [150, 400],
  },
};
const temptations = (c: Ctx) =>
  Object.keys(TEMPTATIONS)
    .map((k) => [k, echo(c, k)] as const)
    .filter(([, e]) => !!e && c.s.dynasty.generation - e.generation <= 2);

const sameOffer = gx({
  id: 'base.gx_same_offer',
  minGen: 3,
  minAge: 25,
  maxAge: 75,
  once: true,
  repeat: 'once_per_generation',
  category: 'money',
  gate: (c) => temptations(c).length > 0,
  prep: (c) => {
    const [k, e] = c.rng.pick(temptations(c));
    c.vars.tk = k;
    c.vars.who = e!.name;
  },
  title: tt('The same offer', 'Aynı teklif'),
  text: (c) => {
    const t = TEMPTATIONS[String(c.vars.tk)];
    const w = String(c.vars.who);
    return c.t(`${t.en[1]} The family knows that ${w} once ${t.en[0]}. You know it too.`, `${t.tr[1]} Aile, ${gen(w)} bir zamanlar ${t.tr[0]} biliyor. Sen de biliyorsun.`);
  },
  choices: [
    opt(
      'take',
      (c) => c.t('Take it, like they did', 'Kabul et, onun yaptığı gibi'),
      (c) => {
        const k = String(c.vars.tk);
        c.h.flag(k); // the same remembered choice, now this life's: a later historian reads it (base.gx_historian)
        return say(c, { usd: TEMPTATIONS[k].gain, hap: [-1, 2], leg: [-20, -10] }, 'It is quick and it works, and that is the worst part. You understand the ancestor better now, and like the understanding less.', 'Hızlı oluyor ve işe yarıyor; en kötü yanı da bu. Atanı şimdi daha iyi anlıyorsun ve bu anlayışı daha az seviyorsun.');
      },
      { tone: 'bad' },
    ),
    opt('no', (c) => c.t('Say no, and pay the full way', 'Hayır de, işi usulünce yap'), (c) => say(c, { usd: [-300, -100], hap: [1, 3], leg: [10, 20] }, 'It costs more and takes longer. When it is done you tell nobody, and still feel taller.', 'Daha pahalı ve daha uzun sürüyor. Bittiğinde kimseye anlatmıyorsun, yine de kendini daha dik hissediyorsun.'), { tone: 'good' }),
    opt(
      'report',
      (c) => c.t('Report it', 'İhbar et'),
      (c) => {
        if (c.rng.chance(0.5)) {
          c.h.flag('mr_whistleblower');
          return say(c, { hap: [2, 4], leg: [20, 30] }, 'An inspector takes your statement seriously. Months later a short article runs. Your name is in it, spelled correctly.', 'Bir müfettiş ifadeni ciddiye alıyor. Aylar sonra kısa bir haber çıkıyor. Adın içinde, doğru yazılmış.');
        }
        return say(c, { hap: [-4, -2] }, 'The complaint disappears into a drawer. The offer does not come again. Neither does the help you needed.', 'Şikâyet bir çekmecede kayboluyor. Teklif bir daha gelmiyor. İhtiyacın olan yardım da.');
      },
      { badge: 'Risky' },
    ),
  ],
});

// ------------------------------------------------------------------ 6. a noble ancestor for sale (Aile arşivleri ve tarihçesi)

const genealogyClaim = gx({
  id: 'base.gx_genealogy_claim',
  minGen: 3,
  minAge: 25,
  maxAge: 85,
  once: true,
  repeat: 'once_per_generation',
  gate: (c) => pastLives(c).length >= 2,
  prep: (c) => {
    c.vars.amt = wage(c, c.rng.int(150, 300));
    c.vars.amt2 = wage(c, c.rng.int(120, 250));
  },
  title: tt('A coat of arms, for a fee', 'Ücreti karşılığında bir arma'),
  text: (c) => {
    const f = c.s.dynasty.lives[0];
    return c.t(
      `A genealogy website has "traced" the ${c.p.lastName} name to a line of minor nobles and offers a framed certificate for ${fmtAmt(c)}. The family's own records begin with ${f.name}, born in ${f.birthYear}, and say nothing of the kind.`,
      `Bir soy ağacı sitesi ${c.p.lastName} adını küçük bir soylu sülaleye "dayandırmış" ve ${fmtAmt(c)} karşılığında çerçeveli bir sertifika öneriyor. Ailenin kendi kayıtları ${f.birthYear} doğumlu ${f.name} ile başlıyor ve böyle bir şey söylemiyor.`,
    );
  },
  choices: [
    opt(
      'buy',
      (c) => c.t('Buy it for the hallway', 'Antre için satın al'),
      (c) => {
        pay(c);
        return say(c, { hap: [2, 4], leg: [-8, -3] }, 'It looks magnificent and means nothing. Guests are impressed for exactly as long as it takes them to read the small print.', 'Muhteşem görünüyor ve hiçbir anlamı yok. Misafirler, küçük harfleri okuyana kadar etkileniyor.');
      },
      { ...costs() },
    ),
    opt(
      'dna',
      (c) => c.t('Take a real test instead', 'Onun yerine gerçek bir test yaptır'),
      (c) => {
        pay(c, 'amt2');
        return say(c, { sma: [1, 3], hap: [1, 3] }, `The results say what the family records say: ordinary people from ordinary places. You print them out and hang them where the coat of arms would have gone.`, 'Sonuçlar aile kayıtlarının söylediğini söylüyor: sıradan yerlerden sıradan insanlar. Çıktısını alıp armanın asılacağı yere asıyorsun.');
      },
      { ...costs('amt2') },
    ),
    opt(
      'post',
      (c) => c.t('Post the family\'s real tree in reply', 'Cevap olarak ailenin gerçek ağacını paylaş'),
      (c) => say(c, { sma: [0, 2], leg: [5, 12] }, `${c.s.dynasty.lives.length} lives, real names, real years, no castles. It is shared more than the advert ever was.`, `${c.s.dynasty.lives.length} hayat, gerçek isimler, gerçek yıllar, şato yok. Reklamdan çok daha fazla paylaşılıyor.`),
      { tone: 'good' },
    ),
  ],
});

// ------------------------------------------------------------------ 7. the family's money, life after life (Aile serveti ve borçları)

/** The last three ended lives in order: 1 when each died richer than the one before, -1 when each died poorer, else 0. */
function trend(c: Ctx): { dir: 1 | -1; recs: LifeRecord[] } | undefined {
  const recs = pastLives(c).filter(gone).slice(-3);
  if (recs.length < 2) return undefined;
  const up = recs.every((r, i) => i === 0 || r.netWorth > recs[i - 1].netWorth);
  const down = recs.every((r, i) => i === 0 || r.netWorth < recs[i - 1].netWorth);
  return up ? { dir: 1, recs } : down ? { dir: -1, recs } : undefined;
}

const fortuneTrend = gx({
  id: 'base.gx_fortune_trend',
  minGen: 3,
  minAge: 30,
  maxAge: 70,
  once: true,
  repeat: 'once_per_generation',
  category: 'money',
  gate: (c) => !!trend(c),
  prep: (c) => {
    c.vars.dir = trend(c)!.dir;
    c.vars.amt = wage(c, c.rng.int(600, 1500));
  },
  title: (c) => (Number(c.vars.dir) === 1 ? c.t('Each one left more', 'Her biri daha fazlasını bıraktı') : c.t('Each one left less', 'Her biri daha azını bıraktı')),
  text: (c) => {
    const t = trend(c)!;
    const list = t.recs.map((r) => `${firstName(r)} ${c.h.fmt(r.netWorth)}`).join(', ');
    return Number(c.vars.dir) === 1
      ? c.t(`Your accountant lays out what each life left: ${list}. Up every time. "No pressure," she says.`, `Muhasebecin her hayatın ne bıraktığını sıralıyor: ${list}. Her seferinde yukarı. "Baskı yok," diyor.`)
      : c.t(`Your accountant lays out what each life left: ${list}. Down every time. "Trends are not destiny," he says, not very convincingly.`, `Muhasebecin her hayatın ne bıraktığını sıralıyor: ${list}. Her seferinde aşağı. "Eğilim kader değildir," diyor, pek ikna edici olmadan.`);
  },
  choices: [
    // richer every time
    opt('climb', (c) => c.t('Keep the line going up', 'Çizgiyi yukarıda tut'), (c) => say(c, { usd: [500, 1500], hap: [-3, -1], hea: [-1, 0] }, 'Longer hours, sharper deals. The numbers rise. You check them more often than you check on people.', 'Daha uzun saatler, daha keskin anlaşmalar. Rakamlar yükseliyor. Onlara insanlardan daha sık bakıyorsun.'), { hidden: (c) => Number(c.vars.dir) !== 1 }),
    opt(
      'share',
      (c) => c.t('Spend some of it on the family, now', 'Bir kısmını şimdi aileye harca'),
      (c) => {
        pay(c);
        nearAll(c, ['child', 'sibling', 'mother', 'father', 'grandparent', 'partner', 'spouse'], [3, 6]);
        return say(c, { hap: [3, 5] }, 'A summer house rented for August, everyone invited. The line on the chart dips a little. Nobody at the long table notices.', 'Ağustos için kiralanmış bir yazlık, herkes davetli. Grafikteki çizgi biraz düşüyor. Uzun masada kimse fark etmiyor.');
      },
      { ...costs(), hidden: (c) => Number(c.vars.dir) !== 1, tone: 'good' },
    ),
    // poorer every time
    opt('turn', (c) => c.t('Make a plan to turn it round', 'Gidişatı çevirmek için plan yap'), (c) => say(c, { sma: [1, 3], usd: [200, 600], hap: [-2, 0] }, 'A spreadsheet, a budget and a rule about not lending to anyone with the surname. It is not exciting. It is an upward line, for once.', 'Bir tablo, bir bütçe ve soyadını taşıyan hiç kimseye borç vermeme kuralı. Heyecanlı değil. Bu kez çizgi yukarı gidiyor.'), { hidden: (c) => Number(c.vars.dir) !== -1, tone: 'good' }),
    opt(
      'kids',
      (c) => c.t('Teach the children about money, early', 'Çocuklara parayı erkenden öğret'),
      (c) => {
        nearAll(c, ['child'], [2, 4]);
        return say(c, { sma: [0, 2], leg: [5, 10] }, 'Pocket money with a ledger, a jar for later and a long talk about interest. The children find it boring, which is how you know it is working.', 'Defterli harçlık, sonrası için bir kavanoz ve faiz üzerine uzun bir konuşma. Çocuklar sıkıcı buluyor; işe yaradığını buradan anlıyorsun.');
      },
      { hidden: (c) => Number(c.vars.dir) !== -1 || kidsAged(c, 6, 25).length === 0 },
    ),
    opt('measure', (c) => c.t('Stop measuring a family in money', 'Bir aileyi parayla ölçmeyi bırak'), (c) => say(c, { hap: [2, 4] }, 'You close the folder. The family left other things, and you write three of them on the back of the accountant\'s printout.', 'Dosyayı kapatıyorsun. Aile başka şeyler de bıraktı; üçünü muhasebecinin çıktısının arkasına yazıyorsun.')),
  ],
});

// ------------------------------------------------------------------ 8. older than anyone before (Geçmiş başarılar)

const oldestAlive = gx({
  id: 'base.gx_oldest_alive',
  minGen: 3,
  minAge: 70,
  maxAge: 120,
  once: true,
  repeat: 'once_per_generation',
  gate: (c) => pastLives(c).length >= 2 && pastLives(c).every((l) => lifeAge(l) < c.age),
  prep: (c) => {
    c.vars.amt = wage(c, c.rng.int(300, 700));
    c.vars.top = Math.max(...pastLives(c).map(lifeAge));
  },
  title: tt('Older than anyone before you', 'Senden önce kimse bu yaşa gelmedi'),
  text: (c) =>
    c.t(
      `You are ${c.age}. Of the ${pastLives(c).length} lives before you, none passed ${c.vars.top}. A grandchild works this out on a napkin and announces it at lunch.`,
      `${c.age} yaşındasın. Senden önceki ${pastLives(c).length} hayatın hiçbiri ${c.vars.top} yaşını geçmedi. Bir torun bunu bir peçeteye hesaplayıp öğle yemeğinde ilan ediyor.`,
    ),
  choices: [
    opt(
      'party',
      (c) => c.t('Throw a party for the record', 'Rekor için bir parti ver'),
      (c) => {
        pay(c);
        nearAll(c, ['child', 'sibling', 'friend'], [3, 6]);
        return say(c, { hap: [4, 6], leg: [5, 10] }, 'A cake with the number on it and a speech you did not plan. You dance one dance, sitting down, and it counts.', 'Üzerinde rakam olan bir pasta ve planlamadığın bir konuşma. Bir dans ediyorsun, oturarak; sayılır.');
      },
      { ...costs(), tone: 'good' },
    ),
    opt('write', (c) => c.t('Write down what the others never got to see', 'Ötekilerin göremediklerini yaz'), (c) => say(c, { sma: [1, 2], hap: [1, 3], leg: [10, 20] }, 'A notebook of the years nobody before you saw: the prices, the songs, the grandchildren\'s jokes. You write it for the ones behind you and the ones ahead.', 'Senden öncekilerin göremediği yılların defteri: fiyatlar, şarkılar, torunların şakaları. Arkandakiler ve önündekiler için yazıyorsun.')),
    opt('quiet', (c) => c.t('Shrug it off: it is only arithmetic', 'Omuz silk: sadece aritmetik'), (c) => say(c, { hap: [1, 2], hea: [0, 1] }, 'You say every year is borrowed and go back to your crossword. Privately you start walking a little further each morning.', 'Her yılın ödünç olduğunu söyleyip bulmacana dönüyorsun. Kimseye söylemeden her sabah biraz daha uzun yürümeye başlıyorsun.')),
  ],
});

// ------------------------------------------------------------------ 9. the generation the torch skipped (Akrabalık ilişkileri)

/** The player took over from a grandparent while the parent in between still lives. */
const skippedParent = (c: Ctx) => {
  const last = c.s.dynasty.lives[c.s.dynasty.lives.length - 1];
  if (!last || last.generation !== c.s.dynasty.generation - 2) return undefined;
  return c.h.relatives(['mother', 'father']).find((k) => alive(k.person) && !k.rel.step);
};

const skippedGen = gx({
  id: 'base.gx_skipped_gen',
  minGen: 3,
  minAge: 18,
  maxAge: 70,
  once: true,
  repeat: 'once_per_generation',
  gate: (c) => !!skippedParent(c),
  prep: (c) => {
    keepRec(c, c.s.dynasty.lives[c.s.dynasty.lives.length - 1], 'ai');
    c.vars.par = skippedParent(c)!.person.id;
  },
  title: tt('The one in between', 'Aradaki'),
  text: (c) => {
    const r = recAt(c);
    const p = pname(c, 'par');
    return c.t(
      `${RefE(c, r)} passed the family straight to you, past ${p}. ${p} has never said a word about it. At family dinners ${p} sits a little further from the head of the table each year.`,
      `${RefT(c, r)} aileyi ${p} yerine doğrudan sana devretti. ${p} bu konuda hiç tek kelime etmedi. Aile yemeklerinde her yıl başköşeden biraz daha uzağa oturuyor.`,
    );
  },
  choices: [
    opt(
      'blessing',
      (c) => c.t(`Ask for ${pname(c, 'par')}'s blessing, late as it is`, `Geç de olsa ${gen(pname(c, 'par'))} hayır duasını iste`),
      (c) => {
        near(c, c.vars.par, [6, 10]);
        return say(c, { hap: [2, 4], leg: [5, 10] }, 'A long pause, then a hand on your cheek. "I did not want it," comes the answer. "I wanted to be asked."', 'Uzun bir sessizlik, sonra yanağına bir el. "Ben istemedim," diye geliyor cevap. "Sorulmak istedim."');
      },
      { tone: 'good' },
    ),
    opt(
      'role',
      (c) => c.t(`Give ${pname(c, 'par')} a role: keeper of the family's dates`, `${dat(pname(c, 'par'))} bir görev ver: ailenin tarihlerini o tutsun`),
      (c) => {
        near(c, c.vars.par, [4, 8]);
        return say(c, { hap: [1, 3] }, 'Birthdays, anniversaries, the dates of the dead. The reminders start arriving a week early, with opinions attached.', 'Doğum günleri, yıldönümleri, ölenlerin tarihleri. Hatırlatmalar bir hafta önceden, yorumlarla birlikte gelmeye başlıyor.');
      },
    ),
    opt(
      'leave',
      (c) => c.t('Leave it unspoken', 'Konuşulmadan kalsın'),
      (c) => {
        near(c, c.vars.par, [-6, -3]);
        return say(c, { hap: [0, 1] }, 'Nothing is said, and the nothing grows a little every year, like a chair being moved by an inch.', 'Hiçbir şey söylenmiyor ve o hiçbir şey her yıl biraz büyüyor; bir sandalyenin santim santim kaydırılması gibi.');
      },
      { tone: 'bad' },
    ),
  ],
});

// ------------------------------------------------------------------ 10. an ancestor's good deed honoured (Geçmiş başarılar, aile itibarı)

type Honour = { en: [string, string]; tr: [string, string] };
const HONOURS: Record<string, Honour> = {
  mr_whistleblower: {
    en: ['reported a fraud everyone else kept quiet about', 'The firm that was cleaned up after that report is giving an integrity prize in their name and wants a family member to present it.'],
    tr: ['herkesin sustuğu bir yolsuzluğu ihbar etmişti', 'O ihbardan sonra temizlenen şirket onun adına bir dürüstlük ödülü veriyor ve ödülü ailenden birinin vermesini istiyor.'],
  },
  mr_chair: {
    en: ['chaired the residents\' committee and got the street its lights', 'The neighbourhood is naming the new community room after them and wants a family member to cut the ribbon.'],
    tr: ['mahalle komitesine başkanlık edip sokağa ışık getirmişti', 'Mahalle yeni toplantı salonuna onun adını veriyor ve kurdeleyi ailenden birinin kesmesini istiyor.'],
  },
};
const honours = (c: Ctx) =>
  Object.keys(HONOURS)
    .map((k) => [k, echo(c, k)] as const)
    .filter(([, e]) => !!e && c.s.dynasty.generation - e.generation <= 2);

const deedHonoured = gx({
  id: 'base.gx_deed_honoured',
  minGen: 3,
  minAge: 18,
  maxAge: 85,
  once: true,
  repeat: 'once_per_generation',
  gate: (c) => honours(c).length > 0,
  prep: (c) => {
    const [k, e] = c.rng.pick(honours(c));
    c.vars.hk = k;
    c.vars.who = e!.name;
    const kids = kidsAged(c, 10, 30);
    c.vars.kid = kids.length ? c.rng.pick(kids).person.id : '';
    c.vars.amt = wage(c, c.rng.int(200, 500));
  },
  title: (c) => c.t(`${String(c.vars.who)}'s name on a door`, `Bir kapıda ${gen(String(c.vars.who))} adı`),
  text: (c) => {
    const h = HONOURS[String(c.vars.hk)];
    const w = String(c.vars.who);
    return c.t(`${w} ${h.en[0]}. ${h.en[1]}`, `${w} ${h.tr[0]}. ${h.tr[1]}`);
  },
  choices: [
    opt('speak', (c) => c.t('Go and say a few words', 'Git ve birkaç söz söyle'), (c) => say(c, { hap: [3, 5], leg: [15, 25] }, 'You keep it short and true. An old neighbour cries in the second row and shakes your hand for too long afterwards.', 'Kısa ve doğru tutuyorsun. İkinci sırada yaşlı bir komşu ağlıyor ve sonra elini fazla uzun sıkıyor.'), { tone: 'good' }),
    opt(
      'kid',
      (c) => c.t(`Send ${pname(c, 'kid')} to do it`, `Bunu ${pname(c, 'kid')} yapsın`),
      (c) => {
        near(c, c.vars.kid, [4, 7]);
        bumpPerson(c, c.vars.kid, 'smarts', [1, 2]);
        return say(c, { leg: [10, 20] }, `${pname(c, 'kid')} reads the speech too fast and gets the biggest applause of the evening. The story has a new teller now.`, `${pname(c, 'kid')} konuşmayı çok hızlı okuyor ve gecenin en büyük alkışını alıyor. Hikâyenin artık yeni bir anlatıcısı var.`);
      },
      { hidden: (c) => !alive(person(c, 'kid')) },
    ),
    opt(
      'fund',
      (c) => c.t('Add a small fund in their name', 'Onun adına küçük bir fon kur'),
      (c) => {
        pay(c);
        return say(c, { hap: [1, 3], leg: [20, 30] }, 'Every year a little money goes, in that name, to someone young from the neighbourhood. You will never meet most of them. That seems the right way round.', 'Her yıl o isimle mahalleden bir gence biraz para gidiyor. Çoğuyla hiç tanışmayacaksın. Doğrusu da bu gibi geliyor.');
      },
      { ...costs(), badge: 'Costs more' },
    ),
    opt('decline', (c) => c.t('Send a letter of thanks, and stay home', 'Bir teşekkür mektubu gönder, evde kal'), (c) => say(c, { hap: [0, 1], leg: [3, 6] }, 'They read your letter out. It is fine. Someone in the audience remarks that the family never did like a fuss.', 'Mektubunu okuyorlar. Güzel. Salondan biri bu ailenin zaten hiç gösterişi sevmediğini söylüyor.')),
  ],
});

export const batch2Gen3Events: EventDef[] = [schoolPoster, redPattern, heirloomWedding, rootsInvite, sameOffer, genealogyClaim, fortuneTrend, oldestAlive, skippedGen, deedHonoured];
