import type { Ctx, EventDef } from '../../types';
import type { LifeRecord } from '../../../engine/types';
import { cityEn, cityTr } from '../ancestors';
import { hasRibbon, lastLife, livingHeads } from './shared';
import {
  RefE,
  RefT,
  abl,
  alive,
  cap,
  costs,
  dat,
  firstName,
  fmtAmt,
  founderOf,
  gen,
  gone,
  gx,
  heE,
  hw,
  itemAt,
  kidsAged,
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
  roll,
  say,
  siblings,
  storyLine,
  surnameOf,
  tt,
  wage,
} from './kit';
import { bumpPerson } from './kit';

// Batch 2, generation 2 and later (Gameplay Depth brief 4.2.3: 15 of the 38). Each decision stands on one real record
// of the family (a city, a ribbon, a cause of death, the size of a family, an heirloom that came down, a hand-over) and
// asks a question no other decision family asks. Nothing is invented about the ancestor beyond what the record holds.

const lastIf = (c: Ctx, ok: (l: LifeRecord) => boolean) => {
  const l = lastLife(c);
  return l && ok(l) ? [l] : [];
};

// ------------------------------------------------------------------ 1. the street where they lived (Eski aile evleri)

const oldStreet = gx({
  id: 'base.gx_old_street',
  minGen: 2,
  minAge: 20,
  maxAge: 80,
  once: true,
  repeat: 'once_per_generation',
  cands: (c) => pastLives(c).filter((l) => gone(l) && !!l.city && l.city !== c.p.city),
  prep: (c) => {
    c.vars.amt = wage(c, c.rng.int(250, 450));
  },
  title: (c) => c.t(`The street where ${firstName(recAt(c))} lived`, `${RefT(c, recAt(c), 'gen')} yaşadığı sokak`),
  text: (c) => {
    const r = recAt(c);
    return c.t(
      `A letter from ${cityEn(r)}: the block where ${refE(c, r)} lived is coming down for a wider road. Families of old residents may take one thing before the bulldozers do.`,
      `${abl(cityTr(r))} bir mektup var: ${refT(c, r, 'gen')} yaşadığı bina, yol genişletmesi için yıkılacak. Eski sakinlerin aileleri, iş makineleri gelmeden bir hatıra alabilirmiş.`,
    );
  },
  choices: [
    opt(
      'go',
      (c) => c.t(`Go to ${cityEn(recAt(c))} and say goodbye`, `${dat(cityTr(recAt(c)))} git, vedalaş`),
      (c) => {
        pay(c);
        return say(
          c,
          { hap: [3, 6], leg: [10, 20] },
          'You stand on stairs that were climbed with shopping bags for decades and unscrew the brass door number. It weighs almost nothing. You carry it home like a brick.',
          'Onlarca yıl pazar fileleriyle çıkılmış merdivenlerde durup pirinç kapı numarasını söküyorsun. Neredeyse hiç ağırlığı yok. Eve bir tuğla taşır gibi götürüyorsun.',
        );
      },
      { ...costs(), badge: 'Costs more', tone: 'good' },
    ),
    opt(
      'petition',
      (c) => c.t("Join the residents' petition", 'Sakinlerin dilekçesine katıl'),
      (c) =>
        c.rng.chance(0.2 + c.p.stats.smarts / 400)
          ? say(c, { hap: [4, 7], leg: [20, 35] }, 'The petition works. The road bends round the block by six metres and the council puts up a small sign. Your family name is the third signature.', 'Dilekçe işe yarıyor. Yol binanın etrafından altı metre kıvrılıyor ve belediye küçük bir tabela asıyor. Aile adın üçüncü imza.')
          : say(c, { hap: [-4, -2] }, 'The petition gets a polite reply and a demolition date. Someone posts a photo of the empty lot. You do not open it for a week.', 'Dilekçeye kibar bir cevap ve bir yıkım tarihi geliyor. Biri boş arsanın fotoğrafını paylaşıyor. Bir hafta açıp bakmıyorsun.'),
      { badge: 'Risky' },
    ),
    opt(
      'photos',
      (c) => c.t('Ask the neighbours for photos', 'Komşulardan fotoğraf iste'),
      (c) =>
        say(
          c,
          { hap: [1, 2], sma: [0, 1], leg: [3, 8] },
          'A woman from the second floor sends forty photos, mostly of her own cat. In one, behind the cat, a window on your family\'s floor is open.',
          'İkinci kattan bir kadın kırk fotoğraf yolluyor, çoğunda kendi kedisi var. Birinde, kedinin arkasında, ailenin katındaki bir pencere açık.',
        ),
    ),
    opt('let', (c) => c.t('Let the street go', 'Sokağı bırak'), (c) => say(c, { hap: [-2, 0] }, 'You fold the letter in four. Streets are for the living, you tell yourself, and nearly believe it.', 'Mektubu dörde katlıyorsun. Sokaklar yaşayanlar içindir, diyorsun kendine; neredeyse inanıyorsun.')),
  ],
});

// ------------------------------------------------------------------ 2. a sibling's child asks for a room (Akrabalık ilişkileri)

const kinLodger = gx({
  id: 'base.gx_kin_lodger',
  minGen: 2,
  minAge: 35,
  maxAge: 75,
  once: true,
  repeat: 'once_per_generation',
  needs: ['sibling'],
  // a family that grew branches: the last life raised three or more children, and one of the player's siblings lives
  cands: (c) => lastIf(c, (l) => l.children >= 3),
  gate: (c) => siblings(c).length > 0,
  prep: (c) => {
    c.vars.sib = c.rng.pick(siblings(c)).person.id;
    const sib = person(c, 'sib');
    const q = c.h.newPerson({ age: 18, lastName: sib.lastName });
    c.vars.q = q.id;
    c.vars.amt = wage(c, c.rng.int(900, 1600));
    c.vars.amt2 = wage(c, c.rng.int(250, 450));
  },
  title: (c) => c.t(`${pname(c, 'q')} needs a room`, `${dat(pname(c, 'q'))} bir oda lazım`),
  text: (c) => {
    const r = recAt(c);
    const s = pname(c, 'sib');
    const q = person(c, 'q');
    return c.t(
      `${RefE(c, r)} raised ${r.children} children, and now their children are grown. ${s}'s ${q.gender === 'female' ? 'daughter' : 'son'} ${q.firstName} has a university place in your city and asks to live with you for the year.`,
      `${RefT(c, r)} ${r.children} çocuk büyüttü; şimdi onların çocukları da büyüdü. ${gen(s)} ${q.gender === 'female' ? 'kızı' : 'oğlu'} ${q.firstName}, senin şehrinde üniversiteyi kazanmış ve bir yıl senin yanında kalmak istiyor.`,
    );
  },
  choices: [
    opt(
      'host',
      (c) => c.t(`Give ${pname(c, 'q')} the spare room for a year`, `Boş odayı bir yıllığına ${dat(pname(c, 'q'))} ver`),
      (c) => {
        pay(c);
        c.h.addRelation(person(c, 'q'), 'friend', roll(c, [60, 75]));
        near(c, c.vars.sib, [6, 10]);
        return say(c, { hap: [-2, 3] }, `The fridge empties twice as fast and the bathroom is never free. By spring ${pname(c, 'q')} cooks on Sundays and you have a ${person(c, 'q').gender === 'female' ? 'niece' : 'nephew'} who calls you before anyone else.`, `Buzdolabı iki kat hızlı boşalıyor, banyo hiç boş değil. Bahara doğru pazarları ${pname(c, 'q')} yemek yapıyor ve seni herkesten önce arayan bir yeğenin oluyor.`);
      },
      { ...costs(), badge: 'Costs more', tone: 'good' },
    ),
    opt(
      'dorm',
      (c) => c.t('Find a place nearby and pay the deposit', 'Yakında bir yer bul, depozitosunu öde'),
      (c) => {
        pay(c, 'amt2');
        c.h.addRelation(person(c, 'q'), 'friend', roll(c, [45, 60]));
        near(c, c.vars.sib, [3, 6]);
        return say(c, { hap: [1, 2] }, `A shared flat ten minutes away. ${pname(c, 'q')} comes for dinner on Thursdays and leaves with leftovers. Everyone keeps their own bathroom.`, `On dakika ötede paylaşımlı bir ev. ${pname(c, 'q')} perşembeleri yemeğe geliyor, artan yemekle dönüyor. Herkesin banyosu kendine.`);
      },
      { ...costs('amt2') },
    ),
    opt(
      'work',
      (c) => c.t('Offer a part-time job lead instead', 'Onun yerine yarı zamanlı bir iş bağlantısı ver'),
      (c) =>
        c.rng.chance(0.55)
          ? (c.h.addRelation(person(c, 'q'), 'friend', roll(c, [45, 60])), say(c, { hap: [1, 3] }, `${pname(c, 'q')} gets the shifts and pays for a room alone. "You helped me stand up," ${pname(c, 'sib')} quotes back to you, months later.`, `${pname(c, 'q')} vardiyaları alıyor ve odasını kendi ödüyor. Aylar sonra ${pname(c, 'sib')} "Ayağa kalkmasına yardım ettin" diye senin sözlerini sana geri okuyor.`))
          : (near(c, c.vars.sib, [-4, -2]), say(c, { hap: [-2, -1] }, 'The lead goes nowhere. The room is found by somebody else\'s aunt.', 'Bağlantı bir yere varmıyor. Odayı başka birinin teyzesi buluyor.')),
      { badge: 'Risky', hidden: (c) => !c.p.jobId || !!c.p.retired },
    ),
    opt(
      'no',
      (c) => c.t('Say it is not a good year', 'Bu yılın uygun olmadığını söyle'),
      (c) => {
        near(c, c.vars.sib, [-8, -4]);
        return say(c, { hap: [0, 2] }, `${pname(c, 'sib')} says "of course" in the voice that means the opposite. Your evenings stay quiet.`, `${pname(c, 'sib')} tam tersini anlatan o sesle "tabii" diyor. Akşamların sessiz kalıyor.`);
      },
      { tone: 'bad' },
    ),
  ],
});

// ------------------------------------------------------------------ 3. the rich ancestor's school roof (Aile itibarı)

const foundationAsk = gx({
  id: 'base.gx_foundation_ask',
  minGen: 2,
  minAge: 25,
  maxAge: 85,
  once: true,
  repeat: 'once_per_generation',
  category: 'money',
  cands: (c) => pastLives(c).filter((l) => gone(l) && (hasRibbon(l, 'tycoon') || l.netWorth >= wage(c, 750_000))),
  prep: (c) => {
    // a share of what the player has, never less than a small sum: the ask follows your money, not the ancestor's
    c.vars.amt = Math.max(wage(c, 400), Math.round((Math.max(0, c.p.money) * c.rng.int(4, 8)) / 100));
  },
  title: (c) => c.t(`The ${surnameOf(recAt(c))} name and the school roof`, `${surnameOf(recAt(c))} adı ve okulun çatısı`),
  text: (c) => {
    const r = recAt(c);
    return c.t(
      `${RefE(c, r)} died with ${c.h.fmt(r.netWorth)}, and the town has not forgotten it. The school foundation writes to "the heir", hoping the family will pay for the new roof: ${fmtAmt(c)}.`,
      `${RefT(c, r)} ${c.h.fmt(r.netWorth)} bırakarak öldü ve kasaba bunu unutmadı. Okul vakfı "mirasçıya" yazıyor; ailenin yeni çatıyı karşılamasını umuyorlar: ${fmtAmt(c)}.`,
    );
  },
  choices: [
    opt(
      'pay',
      (c) => c.t('Pay for the roof', 'Çatıyı sen karşıla'),
      (c) => {
        pay(c);
        return say(c, { hap: [2, 4], leg: [15, 30] }, 'A small plaque goes up by the door. Children touch it on exam days. Nobody asks how much of the fortune reached you; you paid as if all of it had.', 'Kapının yanına küçük bir levha asılıyor. Çocuklar sınav günlerinde ona dokunuyor. Servetin ne kadarının sana ulaştığını kimse sormuyor; hepsi ulaşmış gibi ödedin.');
      },
      { ...costs(), badge: 'Costs more', tone: 'good' },
    ),
    opt(
      'half',
      (c) => c.t('Give half, and your Saturdays', 'Yarısını ve cumartesilerini ver'),
      (c) => {
        pay(c, 'amt', 0.5);
        return say(c, { hea: [-2, -1], sma: [1, 2], leg: [10, 20] }, 'You carry tiles up a ladder for six weekends. The roof is finished in a mix of money and stubbornness, which is how most roofs are finished.', 'Altı hafta sonu merdivenden kiremit taşıyorsun. Çatı biraz parayla, biraz inatla bitiyor; çoğu çatı böyle biter.');
      },
      { ...costs('amt', 0.5) },
    ),
    opt(
      'no',
      (c) => c.t("Say the fortune isn't yours to repeat", 'O servetin seninle tekrarlanmayacağını söyle'),
      (c) => say(c, { hap: [1, 3], leg: [-10, -5] }, 'The foundation is polite about it. The town is less polite, at the bakery, for about a year.', 'Vakıf bunu nazikçe karşılıyor. Kasaba ise fırında, yaklaşık bir yıl boyunca, pek nazik değil.'),
    ),
  ],
});

// ------------------------------------------------------------------ 4. a sibling and what came to the heir (Akrabalık, yadigâr)

const heirFairness = gx({
  id: 'base.gx_heir_fairness',
  minGen: 2,
  minAge: 22,
  maxAge: 75,
  once: true,
  repeat: 'once_per_generation',
  needs: ['sibling'],
  // the estate's money was split between the children, but the heirlooms came to the heir alone (game.ts hand-on)
  cands: (c) => lastIf(c, () => c.s.dynasty.heirlooms.length > 0),
  gate: (c) => siblings(c).length > 0,
  prep: (c) => {
    c.vars.sib = c.rng.pick(siblings(c)).person.id;
    c.vars.uid = c.s.dynasty.heirlooms[0].uid;
    c.vars.amt = wage(c, c.rng.int(800, 2000));
  },
  title: (c) => c.t(`${pname(c, 'sib')} and the ${hw(itemAt(c)!).en}`, `${pname(c, 'sib')} ve ${hw(itemAt(c)!).nom}`),
  text: (c) => {
    const r = recAt(c);
    const w = hw(itemAt(c)!);
    const s = pname(c, 'sib');
    return c.t(
      `After ${refE(c, r)} died, the money was split between the children, but the ${w.en} came to you alone, as heirlooms do in this family. ${s} has been polite since. Too polite.`,
      `${RefT(c, r)} öldükten sonra para çocuklar arasında bölündü ama yadigârlar bu ailede hep nasıl gittiyse öyle gitti: ${w.nom} yalnızca sana geldi. ${s} o günden beri kibar. Fazla kibar.`,
    );
  },
  choices: [
    opt(
      'turns',
      (c) => c.t(`Let it spend holidays at ${pname(c, 'sib')}'s`, `Bayramları ${gen(pname(c, 'sib'))} evinde geçirsin`),
      (c) => {
        storyLine(c, itemAt(c), `From ${c.s.year} it spent the holidays with ${pname(c, 'sib')}'s family and came back after.`, `${c.s.year} yılından itibaren bayramları ${gen(pname(c, 'sib'))} ailesiyle geçirip geri döndü.`);
        near(c, c.vars.sib, [6, 10]);
        return say(c, { hap: [1, 3], leg: [5, 10] }, 'It travels in a padded bag twice a year. It still belongs where it belongs. It just has two addresses now.', 'Yılda iki kez dolgulu bir çantada yolculuk ediyor. Hâlâ ait olduğu yere ait. Sadece artık iki adresi var.');
      },
      { tone: 'good' },
    ),
    opt(
      'money',
      (c) => c.t(`Give ${pname(c, 'sib')} ${fmtAmt(c)} from your share`, `Kendi payından ${dat(pname(c, 'sib'))} ${fmtAmt(c)} ver`),
      (c) => {
        pay(c);
        near(c, c.vars.sib, [3, 6]);
        return say(c, { hap: [-1, 1] }, `${pname(c, 'sib')} takes it, says thank you, and something stays unsaid. Money evens a sum. It does not always even a feeling.`, `${pname(c, 'sib')} alıyor, teşekkür ediyor ve bir şey söylenmeden kalıyor. Para bir hesabı denkler. Bir duyguyu her zaman denklemez.`);
      },
      { ...costs(), badge: 'Costs more' },
    ),
    opt(
      'talk',
      (c) => c.t('Talk it through, properly', 'Konuyu adam akıllı konuşun'),
      (c) =>
        c.rng.chance(0.35 + c.p.stats.smarts / 250)
          ? (near(c, c.vars.sib, [8, 12]), say(c, { hap: [2, 4] }, `It takes a long evening. It was never about the thing; it was about who was asked. You ask now. ${pname(c, 'sib')} cries, then laughs at crying.`, `Uzun bir akşam sürüyor. Mesele hiçbir zaman eşya değildi; kime sorulduğuydu. Şimdi soruyorsun. ${pname(c, 'sib')} ağlıyor, sonra ağladığına gülüyor.`))
          : (near(c, c.vars.sib, [-6, -3]), say(c, { hap: [-3, -1] }, 'You say the wrong thing early and spend the rest of the evening defending it. You both go home with more than you came with.', 'Erken bir yanlış söz ediyor, akşamın geri kalanını onu savunarak geçiriyorsun. İkiniz de eve geldiğinizden daha yüklü dönüyorsunuz.')),
      { badge: 'Risky' },
    ),
    opt(
      'keep',
      (c) => c.t('It is the rule of the family', 'Ailenin kuralı bu'),
      (c) => {
        near(c, c.vars.sib, [-8, -4]);
        return say(c, { hap: [0, 1], leg: [2, 5] }, `The rule stands. So does the distance. ${pname(c, 'sib')} sends birthday messages that are exactly one line long.`, `Kural yerinde duruyor. Mesafe de. ${pname(c, 'sib')} tam bir satırlık doğum günü mesajları yolluyor.`);
      },
      { tone: 'bad' },
    ),
  ],
});

// ------------------------------------------------------------------ 5. the family scholar and a teenager's report (Eğitim başarıları)

const scholarPressure = gx({
  id: 'base.gx_scholar_pressure',
  minGen: 2,
  minAge: 30,
  maxAge: 70,
  once: true,
  repeat: 'once_per_generation',
  needs: ['child'],
  cands: (c) => pastLives(c).filter((l) => hasRibbon(l, 'scholar', 'overachiever')),
  gate: (c) => kidsAged(c, 14, 18).length > 0,
  prep: (c) => {
    c.vars.kid = c.rng.pick(kidsAged(c, 14, 18)).person.id;
    c.vars.amt = wage(c, c.rng.int(400, 900));
  },
  title: (c) => c.t(`${pname(c, 'kid')} and the family scholar`, `${pname(c, 'kid')} ve ailenin okumuşu`),
  text: (c) => {
    const r = recAt(c);
    const k = pname(c, 'kid');
    return c.t(
      `${k}'s report is fine. Just fine. At every family dinner somebody mentions ${refE(c, r)}, the one who studied, and looks at ${k} a moment too long.`,
      `${gen(k)} karnesi iyi. Sadece iyi. Her aile yemeğinde biri ${refT(c, r, 'acc')}, ailenin okuyanını anıyor ve ${dat(k)} bir an fazla uzun bakıyor.`,
    );
  },
  choices: [
    opt(
      'tutor',
      (c) => c.t(`Hire a tutor: ${fmtAmt(c)} a term`, `Özel ders tut: dönemi ${fmtAmt(c)}`),
      (c) => {
        pay(c);
        bumpPerson(c, c.vars.kid, 'smarts', [3, 6]);
        bumpPerson(c, c.vars.kid, 'happiness', [-5, -2]);
        near(c, c.vars.kid, [-4, -1]);
        return say(c, { hap: [-1, 1] }, `The grades climb. ${pname(c, 'kid')} stops coming to the family dinners "to study", which may be true.`, `Notlar yükseliyor. ${pname(c, 'kid')} aile yemeklerine "ders var" diye gelmemeye başlıyor; belki doğrudur.`);
      },
      { ...costs(), badge: 'Costs more' },
    ),
    opt(
      'shield',
      (c) => c.t('Tell the relatives to stop comparing', 'Akrabalara kıyaslamayı bırakmalarını söyle'),
      (c) => {
        near(c, c.vars.kid, [6, 10]);
        bumpPerson(c, c.vars.kid, 'happiness', [3, 6]);
        nearAll(c, ['mother', 'father', 'grandparent', 'sibling'], [-3, -1]);
        return say(c, { hap: [1, 3] }, `You say it at the table, in front of everyone. There is a cold week. ${pname(c, 'kid')} brings you tea without being asked.`, `Masada, herkesin önünde söylüyorsun. Soğuk bir hafta geçiyor. ${pname(c, 'kid')} istemeden sana çay getiriyor.`);
      },
      { tone: 'good' },
    ),
    opt(
      'story',
      (c) => c.t(`Tell ${pname(c, 'kid')} how ${firstName(recAt(c))} really studied`, `${dat(pname(c, 'kid'))} ${firstName(recAt(c))} nasıl çalışırdı, anlat`),
      (c) => {
        bumpPerson(c, c.vars.kid, 'smarts', [1, 3]);
        near(c, c.vars.kid, [2, 5]);
        return say(c, { sma: [0, 1] }, `You tell the parts nobody repeats: the failed years, the borrowed books, the late start. ${pname(c, 'kid')} looks relieved that the legend was a person.`, `Kimsenin tekrarlamadığı kısımları anlatıyorsun: kaybedilen yıllar, ödünç kitaplar, geç başlangıç. Efsanenin bir insan olduğunu öğrenmek ${dat(pname(c, 'kid'))} iyi geliyor.`);
      },
    ),
  ],
});

// ------------------------------------------------------------------ 6. the marriage everyone measures yours by (Aile gelenekleri)

const parentsMarriage = gx({
  id: 'base.gx_parents_marriage',
  minGen: 2,
  minAge: 25,
  maxAge: 75,
  once: true,
  repeat: 'once_per_generation',
  needs: ['partnered'],
  cands: (c) => pastLives(c).filter((l) => !!l.partnerName && (hasRibbon(l, 'soulmates') || (l.partnerYears ?? 0) >= 35)),
  gate: (c) => !!c.h.partner(),
  prep: (c) => {
    c.vars.amt = wage(c, c.rng.int(300, 700));
  },
  title: tt('A toast to the next ones', 'Sıradakilerin şerefine'),
  text: (c) => {
    const r = recAt(c);
    const y = r.partnerYears ?? 0;
    const p = c.h.partner()!.person.firstName;
    return c.t(
      `${RefE(c, r)} and ${r.partnerName}${y ? ` had ${y} years together` : ' were the couple the family still talks about'}. At a family dinner someone raises a glass to you and ${p}: "May you be like them." ${p} smiles at you in a way you cannot read.`,
      `${RefT(c, r)} ile ${r.partnerName}${y ? ` ${y} yıl birlikte yaşadı` : ', ailenin hâlâ andığı çiftti'}. Bir aile yemeğinde biri sana ve ${dat(p)} kadeh kaldırıyor: "Onlar gibi olun." ${p} sana anlamını çözemediğin bir gülümsemeyle bakıyor.`,
    );
  },
  choices: [
    opt(
      'ours',
      (c) => c.t('Raise your glass: "Like us, thanks"', 'Kadehini kaldır: "Biz gibi olalım, sağ ol"'),
      (c) => {
        const p = c.h.partner();
        if (p) near(c, p.person.id, [4, 8]);
        return say(c, { hap: [2, 4] }, 'A short laugh round the table. Later, in the car, your partner says it was the best thing anyone said all night.', 'Masada kısa bir kahkaha. Sonra arabada eşin, gecenin en iyi lafının bu olduğunu söylüyor.');
      },
      { tone: 'good' },
    ),
    opt(
      'ask',
      (c) => c.t('Ask the old couple\'s friends what it really took', 'Onların eski dostlarına bunun neye mal olduğunu sor'),
      (c) => {
        const p = c.h.partner();
        if (p) near(c, p.person.id, [2, 5]);
        return say(c, { sma: [1, 2], hap: [0, 2] }, 'The answer is not romance. It is two people who kept choosing the same boring kindness for decades. You find this more hopeful, not less.', 'Cevap romantizm değil. On yıllar boyunca aynı sıkıcı nezaketi seçmeye devam eden iki insan. Bunu daha az değil, daha çok umut verici buluyorsun.');
      },
    ),
    opt(
      'trip',
      (c) => c.t(`Take ${c.h.partner()?.person.firstName ?? ''} away for a weekend`, `${dat(c.h.partner()?.person.firstName ?? '')} bir hafta sonu kaçamağı yap`),
      (c) => {
        pay(c);
        const p = c.h.partner();
        if (p) near(c, p.person.id, [5, 9]);
        return say(c, { hap: [3, 5] }, 'Two days with no family dinners. You talk about everything except the toast, which is exactly how it gets answered.', 'Aile yemeksiz iki gün. Kadeh dışında her şeyi konuşuyorsunuz; cevabı da tam böyle veriliyor.');
      },
      { ...costs(), badge: 'Costs more' },
    ),
    opt(
      'weight',
      (c) => c.t('Admit the comparison weighs on you', 'Kıyaslamanın seni ezdiğini itiraf et'),
      (c) => {
        const p = c.h.partner();
        const ok = c.rng.chance(0.6);
        if (p) near(c, p.person.id, ok ? [6, 10] : [-5, -2]);
        return ok
          ? say(c, { hap: [1, 3] }, '"Me too," your partner says, and it is the closest you have been in years.', '"Beni de," diyor eşin; yıllardır birbirinize bu kadar yakın olmamıştınız.')
          : say(c, { hap: [-3, -1] }, 'It comes out as a complaint about the marriage instead. It takes a week to put back.', 'Ağzından evliliğe dair bir şikâyet gibi çıkıyor. Toparlaması bir hafta sürüyor.');
      },
      { badge: 'Risky' },
    ),
  ],
});

// ------------------------------------------------------------------ 7. the ancestor who lived alone (Aile sırları)

const loneWolf = gx({
  id: 'base.gx_lone_wolf',
  minGen: 2,
  minAge: 32,
  maxAge: 60,
  once: true,
  repeat: 'once_per_generation',
  cands: (c) => pastLives(c).filter((l) => gone(l) && (hasRibbon(l, 'lone_wolf') || !l.hadPartner)),
  gate: (c) => !c.h.partner() && c.h.relatives(['ex']).length === 0,
  prep: () => {},
  title: tt('"Just like…"', '"Tıpkı…"'),
  text: (c) => {
    const r = recAt(c);
    return c.t(
      `${RefE(c, r)} never married, and the family says it the way it says the weather. You are ${c.age} and on your own. At a wedding an aunt does the arithmetic out loud, and then says ${firstName(r)}'s name.`,
      `${RefT(c, r)} hiç evlenmedi; aile bunu hava durumundan bahseder gibi söyler. Sen ${c.age} yaşındasın ve yalnızsın. Bir düğünde bir teyze hesabı yüksek sesle yapıyor, sonra ${gen(firstName(r))} adını anıyor.`,
    );
  },
  choices: [
    opt('look', (c) => c.t('Start looking, seriously', 'Ciddi ciddi aramaya başla'), (c) => say(c, { hap: [-2, 3], loo: [0, 2] }, 'You download the apps, say yes to the set-ups and sit through four very long coffees. The fifth one is short and you laugh twice.', 'Uygulamaları indiriyor, tanıştırmalara evet diyor ve dört çok uzun kahveye katlanıyorsun. Beşincisi kısa sürüyor ve iki kez gülüyorsun.')),
    opt(
      'own',
      (c) => c.t('Say you like your life as it is', 'Hayatını olduğu gibi sevdiğini söyle'),
      (c) => {
        nearAll(c, ['mother', 'father', 'grandparent'], [-3, -1]);
        return say(c, { hap: [3, 5] }, 'You say it calmly, with cake in your hand. The aunt is offended for a song and a half, then asks for your recipe.', 'Elinde pastayla, sakince söylüyorsun. Teyze bir buçuk şarkı boyunca alınıyor, sonra tarifini istiyor.');
      },
      { tone: 'good' },
    ),
    opt(
      'ask',
      (c) => c.t(`Ask what ${firstName(recAt(c))}'s life was actually like`, `${gen(firstName(recAt(c)))} hayatı gerçekte nasıldı, sor`),
      (c) => say(c, { sma: [1, 2], hap: [1, 3] }, 'Nobody knows much, which says plenty. There were friends, a long job, a lot of travel the family never asked about. It sounds less like a warning than a life.', 'Kimse pek bir şey bilmiyor; bu da çok şey anlatıyor. Dostlar, uzun bir iş, ailenin hiç sormadığı bir sürü yolculuk. Bir uyarıdan çok bir hayata benziyor.'),
    ),
  ],
});

// ------------------------------------------------------------------ 8. who hosts the holiday table now (Aile gelenekleri)

const holidayHost = gx({
  id: 'base.gx_holiday_host',
  minGen: 2,
  minAge: 28,
  maxAge: 80,
  once: true,
  repeat: 'once_per_generation',
  needs: ['sibling'],
  cands: (c) => lastIf(c, (l) => l.children >= 3),
  gate: (c) => siblings(c).length > 0,
  prep: (c) => {
    c.vars.amt = wage(c, c.rng.int(300, 600));
    c.vars.amt2 = wage(c, c.rng.int(700, 1200));
  },
  title: tt('Whose table now?', 'Sofra şimdi kimde?'),
  text: (c) => {
    const r = recAt(c);
    return c.t(
      `For years the holiday meal was at ${refE(c, r)}'s: ${r.children} children, their partners, whoever came along. This year nobody has said where. Everyone is looking at the heir.`,
      `Yıllarca bayram sofrası ${refT(c, r, 'gen')} evinde kurulurdu: ${r.children} çocuk, eşleri, yanlarında kim gelirse. Bu yıl kimse nerede olacağını söylemedi. Herkes mirasçıya bakıyor.`,
    );
  },
  choices: [
    opt(
      'host',
      (c) => c.t('Host it at yours, every year', 'Her yıl seninkinde olsun'),
      (c) => {
        pay(c);
        nearAll(c, ['sibling', 'mother', 'father', 'child', 'grandparent'], [4, 7]);
        return say(c, { hap: [-1, 3], hea: [-1, 0], leg: [10, 20] }, 'Two days of cooking, one of washing up, and a table that needs both leaves in. Somebody sits where the old head used to and nobody says anything about it.', 'İki gün yemek, bir gün bulaşık ve iki kanadı da açılmış bir masa. Biri eski büyüğün oturduğu yere oturuyor ve kimse bir şey demiyor.');
      },
      { ...costs(), badge: 'Costs more', tone: 'good' },
    ),
    opt(
      'rotate',
      (c) => c.t('Take turns between the siblings', 'Kardeşler arasında sırayla olsun'),
      (c) => {
        nearAll(c, ['sibling'], [3, 6]);
        return say(c, { hap: [1, 3], leg: [5, 10] }, 'A rota goes on the family group. The year at someone else\'s house is strange and fine. The food changes. The arguments do not.', 'Aile grubuna bir sıra listesi düşüyor. Başka birinin evinde geçen o yıl tuhaf ama güzel. Yemekler değişiyor. Tartışmalar değişmiyor.');
      },
    ),
    opt(
      'out',
      (c) => c.t('Book a restaurant for everyone', 'Herkes için bir lokanta ayarla'),
      (c) => {
        pay(c, 'amt2');
        nearAll(c, ['sibling'], [1, 3]);
        return say(c, { hap: [2, 4] }, 'Nobody cooks, nobody washes up, the waiter learns six names. It is easier, and somebody says so, and somebody else says that is the problem.', 'Kimse yemek yapmıyor, kimse bulaşık yıkamıyor, garson altı isim öğreniyor. Daha kolay; biri bunu söylüyor, bir başkası da sorunun tam bu olduğunu.');
      },
      { ...costs('amt2'), badge: 'Costs more' },
    ),
    opt(
      'lapse',
      (c) => c.t('Let everyone do their own', 'Herkes kendi evinde yapsın'),
      (c) => {
        nearAll(c, ['sibling'], [-5, -2]);
        return say(c, { hap: [1, 2], leg: [-10, -5] }, 'The holiday comes and goes in separate kitchens. Photos arrive from four tables. You recognise the plates in all of them.', 'Bayram ayrı mutfaklarda gelip geçiyor. Dört ayrı sofradan fotoğraflar geliyor. Hepsindeki tabakları tanıyorsun.');
      },
    ),
  ],
});

// ------------------------------------------------------------------ 9. an heirloom in daily life or behind glass (Yadigârlar)

const heirloomUse = gx({
  id: 'base.gx_heirloom_use',
  minGen: 2,
  minAge: 22,
  maxAge: 80,
  once: true,
  repeat: 'once_per_generation',
  category: 'heirloom',
  gate: (c) => c.s.dynasty.heirlooms.some((x) => x.generations === 1),
  prep: (c) => {
    c.vars.uid = c.rng.pick(c.s.dynasty.heirlooms.filter((x) => x.generations === 1)).uid;
    const k = kidsAged(c, 6, 17);
    c.vars.kid = k.length ? c.rng.pick(k).person.id : '';
  },
  title: (c) => c.t(`What the ${hw(itemAt(c)!).en} is for`, `${cap(hw(itemAt(c)!).nom)} ne içindir?`),
  text: (c) => {
    const item = itemAt(c)!;
    const w = hw(item);
    const from = founderOf(item);
    return c.t(
      `The ${w.en} has changed hands only once${from ? `, from ${from} to you` : ''}. It still has the marks of being used. Your home has a shelf where it would be safe, and a life where it would be used.`,
      `${cap(w.nom)} yalnızca bir kez el değiştirdi${from ? `, ${abl(from)} sana` : ''}. Üzerinde hâlâ kullanılmanın izleri var. Evinde onun güvende kalacağı bir raf, kullanılacağı bir hayat var.`,
    );
  },
  choices: [
    opt(
      'use',
      (c) => c.t('Use it, every day, as it was', 'Eskisi gibi her gün kullan'),
      (c) => {
        storyLine(c, itemAt(c), `From ${c.s.year} it was used every day again.`, `${c.s.year} yılından itibaren yeniden her gün kullanıldı.`);
        return say(c, { hap: [2, 4] }, 'It gets a new scuff in a month and you mind less than you thought. Things that are used are remembered by more people.', 'Bir ay içinde yeni bir sıyrık alıyor; sandığından az dert ediyorsun. Kullanılan şeyleri daha çok insan hatırlıyor.');
      },
    ),
    opt(
      'shelf',
      (c) => c.t('Give it a place of honour, out of reach', 'Ona ulaşılmaz bir başköşe ver'),
      (c) => {
        storyLine(c, itemAt(c), `In ${c.s.year} it was put on a shelf of its own.`, `${c.s.year} yılında kendine ait bir rafa kondu.`);
        return say(c, { hap: [0, 2], leg: [5, 10] }, 'It looks finer on the shelf and a little lonelier. Guests ask about it, which is a kind of use.', 'Rafta daha zarif ve biraz daha yalnız görünüyor. Misafirler onu soruyor; bu da bir tür kullanım.');
      },
    ),
    opt(
      'kid',
      (c) => c.t(`Put it in ${pname(c, 'kid')}'s room`, `${gen(pname(c, 'kid'))} odasına koy`),
      (c) => {
        near(c, c.vars.kid, [4, 7]);
        storyLine(c, itemAt(c), `From ${c.s.year} it stood in ${pname(c, 'kid')}'s room.`, `${c.s.year} yılından itibaren ${gen(pname(c, 'kid'))} odasında durdu.`);
        return say(c, { hap: [1, 2] }, `${pname(c, 'kid')} pretends not to care and dusts it when nobody is looking.`, `${pname(c, 'kid')} umursamıyormuş gibi yapıyor ve kimse bakmazken tozunu alıyor.`);
      },
      { hidden: (c) => !alive(person(c, 'kid')), tone: 'good' },
    ),
  ],
});

// ------------------------------------------------------------------ 10. the pace of the last life (Ataların meslekleri)

const BUSY = ['top_ladder', 'overachiever', 'tycoon'];
const QUIET = ['content', 'ordinary'];

const parentPace = gx({
  id: 'base.gx_parent_pace',
  minGen: 2,
  minAge: 26,
  maxAge: 50,
  once: true,
  repeat: 'once_per_generation',
  category: 'work',
  cands: (c) => lastIf(c, (l) => hasRibbon(l, ...BUSY, ...QUIET)),
  gate: (c) => !!c.p.jobId && !c.p.retired,
  prep: (c) => {
    c.vars.busy = hasRibbon(recAt(c), ...BUSY) ? 1 : 0;
  },
  title: (c) => (Number(c.vars.busy) ? c.t('The hours they kept', 'Onun çalıştığı saatler') : c.t('The quiet they chose', 'Onun seçtiği sessizlik')),
  text: (c) => {
    const r = recAt(c);
    return Number(c.vars.busy)
      ? c.t(
          `${RefE(c, r)} climbed as high as anyone in the family and was rarely home before nine. Your manager has just offered you the kind of role that starts at seven and ends at nine.`,
          `${RefT(c, r)} ailede herkesten yükseğe çıktı ve dokuzdan önce eve pek gelmezdi. Müdürün sana tam da yedide başlayıp dokuzda biten türden bir görev teklif etti.`,
        )
      : c.t(
          `${RefE(c, r)} had a modest, contented life and said so often. Your manager has just offered you the kind of role ${heE(r)} always turned down.`,
          `${RefT(c, r)} mütevazı, halinden memnun bir hayat sürdü ve bunu sık sık söylerdi. Müdürün sana onun hep geri çevirdiği türden bir görev teklif etti.`,
        );
  },
  choices: [
    opt(
      'take',
      (c) => c.t('Take the role', 'Görevi kabul et'),
      (c) => {
        const up = c.h.promote();
        return up
          ? say(c, { hap: [1, 3], hea: [-3, -1] }, 'New title, new hours. You see your home in daylight mostly at weekends now.', 'Yeni unvan, yeni saatler. Evini gün ışığında artık çoğunlukla hafta sonları görüyorsun.')
          : say(c, { hap: [-3, -1] }, 'You say yes and the role goes to somebody else after all, to "keep the structure flat". You are oddly relieved and also furious.', 'Evet diyorsun ama görev sonunda "yapıyı yatay tutmak" için başkasına gidiyor. Tuhaf biçimde rahatlıyorsun, bir yandan da öfkelisin.');
      },
      { badge: 'Risky' },
    ),
    opt(
      'no',
      (c) => c.t('Turn it down and keep your evenings', 'Geri çevir, akşamların senin kalsın'),
      (c) => {
        nearAll(c, ['partner', 'spouse', 'child'], [2, 5]);
        return say(c, { hap: [2, 4], hea: [0, 2] }, 'You say no politely and go home at six. Nobody at home can quite believe it, and then everybody gets used to it.', 'Kibarca hayır diyor ve altıda eve gidiyorsun. Evde önce kimse inanamıyor, sonra herkes alışıyor.');
      },
    ),
    opt(
      'terms',
      (c) => c.t('Take it on your own terms', 'Kendi şartlarınla kabul et'),
      (c) => {
        const ok = c.rng.chance(0.3 + c.p.stats.smarts / 300);
        if (ok) c.h.promote();
        return ok
          ? say(c, { hap: [3, 5], sma: [1, 2] }, 'Four days in the office, no meetings after five. They agree faster than you expected. It turns out nobody had ever asked.', 'Ofiste dört gün, beşten sonra toplantı yok. Beklediğinden hızlı kabul ediyorlar. Meğer daha önce kimse istememiş.')
          : say(c, { hap: [-2, 0] }, 'They hear "conditions" and stop listening. The role stays open, and so does the question.', '"Şartlar" sözünü duyunca dinlemeyi bırakıyorlar. Görev açık kalıyor, soru da.');
      },
      { badge: 'Risky' },
    ),
  ],
});

// ------------------------------------------------------------------ 11. a local legend on the radio (Aile itibarı)
// ribbon 'star': won the talent show or went viral (ribbons.ts) - a local legend, not a celebrity

const famousParent = gx({
  id: 'base.gx_local_legend',
  minGen: 2,
  minAge: 20,
  maxAge: 75,
  once: true,
  repeat: 'once_per_generation',
  cands: (c) => pastLives(c).filter((l) => gone(l) && hasRibbon(l, 'star')),
  prep: (c) => {
    c.vars.amt = wage(c, c.rng.int(80, 200));
  },
  title: (c) => c.t(`"Whatever happened to ${firstName(recAt(c))}?"`, `"${firstName(recAt(c))} ne oldu?"`),
  text: (c) => {
    const r = recAt(c);
    return c.t(
      `${RefE(c, r)} was a local legend once: the talent show, the video everyone forwarded. A local radio show is doing a "whatever happened to" hour and wants the family on air, with the old recordings.`,
      `${RefT(c, r)} bir zamanlar mahallenin yıldızıydı: yetenek yarışması, herkesin birbirine yolladığı o video. Yerel bir radyo "şimdi nerede" programı hazırlıyor ve aileyi eski kayıtlarla birlikte yayında istiyor.`,
    );
  },
  choices: [
    opt(
      'all',
      (c) => c.t('Go on air, and bring the recordings', 'Yayına çık, kayıtları da götür'),
      (c) => {
        c.h.money(Number(c.vars.amt));
        return c.rng.chance(0.6)
          ? say(c, { hap: [2, 4], leg: [10, 20] }, 'They play the old recording twice. Listeners call in with where they were the night it happened. The fee buys a very good dinner.', 'Eski kaydı iki kez çalıyorlar. Dinleyiciler o gece nerede olduklarını anlatmak için arıyor. Ücretle çok iyi bir akşam yemeği yeniyor.')
          : say(c, { hap: [-3, -1], leg: [3, 8] }, 'The host is more interested in the embarrassing part. You laugh along on air and not at all in the car.', 'Sunucu daha çok utandırıcı kısımla ilgileniyor. Yayında gülüp geçiyorsun; arabada hiç gülmüyorsun.');
      },
      { badge: 'Risky' },
    ),
    opt('words', (c) => c.t('Talk, but keep the recordings private', 'Konuş ama kayıtları verme'), (c) => say(c, { hap: [1, 2], leg: [5, 12] }, 'You talk for ten minutes and say one thing worth keeping. The recordings stay in the drawer, where the family can still be embarrassed in private.', 'On dakika konuşup saklanmaya değer tek bir şey söylüyorsun. Kayıtlar çekmecede kalıyor; aile hâlâ kendi arasında utanabiliyor.')),
    opt(
      'no',
      (c) => c.t('Decline: one moment of fame is enough', 'Reddet: bir an şöhret yeter'),
      (c) => say(c, { hap: [0, 2], leg: [-3, 0] }, 'The hour goes ahead without you. Someone else\'s aunt tells the story, with the wrong ending.', 'Program sensiz yapılıyor. Hikâyeyi başka birinin teyzesi anlatıyor; sonunu yanlış.'),
    ),
  ],
});

// ------------------------------------------------------------------ 12. an heirloom by the cradle (Yadigârlar, gelenekler)

const cradleHeirloom = gx({
  id: 'base.gx_cradle_heirloom',
  minGen: 2,
  minAge: 18,
  maxAge: 55,
  once: true,
  repeat: 'once_per_generation',
  category: 'heirloom',
  needs: ['child'],
  gate: (c) => kidsAged(c, 0, 1).length > 0 && c.s.dynasty.heirlooms.length > 0,
  prep: (c) => {
    c.vars.kid = c.rng.pick(kidsAged(c, 0, 1)).person.id;
    c.vars.uid = [...c.s.dynasty.heirlooms].sort((a, b) => b.generations - a.generations)[0].uid;
  },
  title: (c) => c.t(`${pname(c, 'kid')} and the ${hw(itemAt(c)!).en}`, `${pname(c, 'kid')} ve ${hw(itemAt(c)!).nom}`),
  text: (c) => {
    const item = itemAt(c)!;
    const from = founderOf(item);
    return c.t(
      `${pname(c, 'kid')} is a few months old. The ${hw(item).en}${from ? ` that ${from} once kept` : ''} has changed hands ${item.generations === 1 ? 'once' : `${item.generations} times`}. The new parents of the family usually decide what the baby's link to it will be.`,
      `${pname(c, 'kid')} birkaç aylık. ${from ? `Bir zamanlar ${gen(from)} sakladığı ` : ''}${hw(item).nom} ${item.generations === 1 ? 'bir kez' : `${item.generations} kez`} el değiştirdi. Bebeğin onunla bağının ne olacağına genelde ailenin yeni anne babası karar verir.`,
    );
  },
  choices: [
    opt(
      'photo',
      (c) => c.t('A photo of the two of them, every birthday', 'Her doğum gününde ikisinin bir fotoğrafı'),
      (c) => {
        storyLine(c, itemAt(c), `From ${c.s.year} it was photographed with ${pname(c, 'kid')} every birthday.`, `${c.s.year} yılından itibaren her doğum gününde ${pname(c, 'kid')} ile fotoğraflandı.`);
        near(c, c.vars.kid, [3, 6]);
        return say(c, { hap: [2, 4], leg: [5, 10] }, 'Year one: a baby and an heirloom, both unimpressed. You already know the album is going to be the best thing you make.', 'Birinci yıl: bir bebek ve bir yadigâr, ikisi de pek etkilenmemiş. Bu albümün yapacağın en güzel şey olacağını şimdiden biliyorsun.');
      },
      { tone: 'good' },
    ),
    opt(
      'name',
      (c) => c.t("Write the baby's name in its story", 'Bebeğin adını onun hikâyesine yaz'),
      (c) => {
        storyLine(c, itemAt(c), `${pname(c, 'kid')} was born in ${c.s.year}; the next name in line, maybe.`, `${pname(c, 'kid')} ${c.s.year} yılında doğdu; belki sıradaki isim.`);
        return say(c, { leg: [8, 15] }, 'One line in pencil, because nobody knows yet who will keep it next. Pencil is the honest choice.', 'Kurşun kalemle bir satır; çünkü bir sonraki saklayanın kim olacağını henüz kimse bilmiyor. Kurşun kalem dürüst olan.');
      },
    ),
    opt('safe', (c) => c.t('Move it out of reach until the baby is older', 'Bebek büyüyene kadar onu ulaşılmaz bir yere kaldır'), (c) => say(c, { hap: [1, 2] }, 'It goes to the top of the wardrobe. Traditions can wait for a person who can stand up.', 'Dolabın en üstüne gidiyor. Gelenekler ayakta durabilen birini bekleyebilir.')),
  ],
});

// ------------------------------------------------------------------ 13. the road that took one of them (Anma ve duygusal olaylar)

const accidentFear = gx({
  id: 'base.gx_accident_fear',
  minGen: 2,
  minAge: 17,
  maxAge: 70,
  once: true,
  repeat: 'once_per_generation',
  cands: (c) => pastLives(c).filter((l) => gone(l) && !l.handedOver && l.cause === 'a car accident'),
  gate: (c) => kidsAged(c, 17, 19).length > 0 || (c.age >= 17 && c.age <= 20),
  prep: (c) => {
    const k = kidsAged(c, 17, 19);
    c.vars.kid = k.length ? c.rng.pick(k).person.id : '';
    c.vars.amt = wage(c, c.rng.int(500, 900));
  },
  title: tt('Driving lessons', 'Direksiyon dersleri'),
  text: (c) => {
    const r = recAt(c);
    const k = alive(person(c, 'kid')) ? pname(c, 'kid') : '';
    return k
      ? c.t(
          `${RefE(c, r)} died in a car accident at ${r.age}. ${k} has just turned ${c.h.ageOf(person(c, 'kid'))} and wants to learn to drive. You have been finding reasons all month.`,
          `${RefT(c, r)} ${r.age} yaşında bir trafik kazasında öldü. ${k} ${c.h.ageOf(person(c, 'kid'))} yaşına girdi ve araba kullanmayı öğrenmek istiyor. Bütün ay bahane buldun.`,
        )
      : c.t(
          `${RefE(c, r)} died in a car accident at ${r.age}. You are ${c.age} and every friend has a licence. Your hands go cold at the thought.`,
          `${RefT(c, r)} ${r.age} yaşında bir trafik kazasında öldü. Sen ${c.age} yaşındasın ve her arkadaşının ehliyeti var. Düşüncesi bile ellerini soğutuyor.`,
        );
  },
  choices: [
    opt(
      'proper',
      (c) => c.t(`Pay for a proper course: ${fmtAmt(c)}`, `İyi bir kursa yazdır: ${fmtAmt(c)}`),
      (c) => {
        pay(c);
        near(c, c.vars.kid, [2, 4]);
        return say(c, { hap: [1, 3], sma: [1, 2] }, 'Twice the lessons anyone needs, a defensive-driving day and an instructor who has heard every reason. Fear does not go away. It learns to check mirrors.', 'Gerekenin iki katı ders, bir günlük güvenli sürüş eğitimi ve her bahaneyi duymuş bir eğitmen. Korku gitmiyor. Ayna kontrol etmeyi öğreniyor.');
      },
      { ...costs(), tone: 'good' },
    ),
    opt(
      'no',
      (c) => c.t('Not yet. Not this year', 'Daha değil. Bu yıl değil'),
      (c) => {
        near(c, c.vars.kid, [-6, -3]);
        return say(c, { hap: [-1, 1] }, 'The car keys stay in your pocket. The argument stays at the table. Next year is a long way off and very close.', 'Arabanın anahtarı cebinde kalıyor. Tartışma masada. Gelecek yıl hem çok uzak hem çok yakın.');
      },
    ),
    opt(
      'talk',
      (c) => c.t(`Tell the story of the accident, all of it`, 'Kazanın hikâyesini baştan sona anlat'),
      (c) => {
        near(c, c.vars.kid, [4, 8]);
        return say(c, { hap: [-2, 2], leg: [3, 8] }, 'You say it out loud at the kitchen table, the date and the road and the call. Saying it does not make it smaller. It makes it shared.', 'Mutfak masasında yüksek sesle anlatıyorsun: tarih, yol, o telefon. Anlatmak onu küçültmüyor. Paylaşılır kılıyor.');
      },
    ),
  ],
});

// ------------------------------------------------------------------ 14. the age they handed over (Aile gelenekleri)

const handoverAge = gx({
  id: 'base.gx_handover_age',
  minGen: 2,
  minAge: 55,
  maxAge: 80,
  once: true,
  repeat: 'once_per_generation',
  cands: (c) => pastLives(c).filter((l) => l.handedOver && c.age >= l.age - 3 && c.age <= l.age),
  gate: (c) => kidsAged(c, 18, 60).length > 0,
  prep: (c) => {
    c.vars.kid = [...kidsAged(c, 18, 60)].sort((a, b) => c.h.ageOf(b.person) - c.h.ageOf(a.person))[0].person.id;
  },
  title: (c) => c.t(`${firstName(recAt(c))} handed over at ${recAt(c).age}`, `${firstName(recAt(c))} bayrağı ${recAt(c).age} yaşında devretti`),
  text: (c) => {
    const r = recAt(c);
    return c.t(
      `${RefE(c, r)} handed the family on at ${r.age}. You are ${c.age}. Nobody has asked, which is how you know everybody is thinking it.`,
      `${RefT(c, r)} aileyi ${r.age} yaşında devretti. Sen ${c.age} yaşındasın. Kimse sormadı; herkesin bunu düşündüğünü buradan anlıyorsun.`,
    );
  },
  choices: [
    opt(
      'prepare',
      (c) => c.t(`Start showing ${pname(c, 'kid')} how things work`, `${dat(pname(c, 'kid'))} işlerin nasıl yürüdüğünü göstermeye başla`),
      (c) => {
        near(c, c.vars.kid, [4, 8]);
        bumpPerson(c, c.vars.kid, 'smarts', [1, 3]);
        return say(c, { leg: [8, 15], hap: [0, 2] }, 'Accounts, phone numbers, which cousin to never lend to. It is a strange feeling, teaching someone to need you less.', 'Hesaplar, telefon numaraları, hangi kuzene asla borç verilmeyeceği. Birine sana daha az ihtiyaç duymayı öğretmek tuhaf bir his.');
      },
      { tone: 'good' },
    ),
    opt('not', (c) => c.t('Say you are not done yet', 'Daha bitirmediğini söyle'), (c) => say(c, { hap: [2, 4] }, 'You say it at Sunday lunch and the table laughs, relieved. There is time. There is always slightly less of it than you said.', 'Pazar yemeğinde söylüyorsun; masa rahatlayıp gülüyor. Zaman var. Hep söylediğinden biraz daha az.')),
    opt(
      'ask',
      (c) => c.t('Ask the children what they want', 'Çocuklara ne istediklerini sor'),
      (c) => {
        nearAll(c, ['child'], [2, 5]);
        return say(c, { sma: [0, 2], hap: [-1, 2] }, 'Nobody wants the same thing and everyone wants you to stay well. That turns out to be the only agreement you need for now.', 'Kimse aynı şeyi istemiyor ve herkes senin iyi kalmanı istiyor. Şimdilik ihtiyacın olan tek uzlaşmanın bu olduğu anlaşılıyor.');
      },
    ),
  ],
});

// ------------------------------------------------------------------ 15. the old head who outlived a child (Anma ve duygusal olaylar)

/** A retired head still alive whose own successor (a later life) has died: the old one buried a child. */
const bereavedHeads = (c: Ctx) => {
  const last = lastLife(c);
  if (!last || last.handedOver || c.s.year - last.deathYear > 3) return [];
  return livingHeads(c).filter((h) => h.generation < last.generation);
};

const bereavedElder = gx({
  id: 'base.gx_bereaved_elder',
  minGen: 3, // a living head above a life that already ended: only from the third generation
  minAge: 20,
  maxAge: 70,
  once: true,
  repeat: 'once_per_generation',
  weight: 400, // the window is the year or two after a death with the older head still alive
  cands: bereavedHeads,
  prep: (c) => {
    c.vars.li = c.s.dynasty.lives.length - 1;
    c.vars.amt = wage(c, c.rng.int(200, 500));
  },
  title: (c) => c.t(`${firstName(recAt(c))} outlived a child`, `${firstName(recAt(c))} evladını toprağa verdi`),
  text: (c) => {
    const h = recAt(c);
    const l = recAt(c, 'li');
    return c.t(
      `${RefE(c, h)} handed the family on years ago and is still here. ${cap(heE(h))} has now outlived ${firstName(l)}, and since the funeral ${heE(h)} has stopped answering the phone after dark.`,
      `${RefT(c, h)} aileyi yıllar önce devretti ve hâlâ aramızda. ${firstName(l)} ondan önce gitti; cenazeden beri hava kararınca telefonu açmıyor.`,
    );
  },
  choices: [
    opt(
      'move',
      (c) => c.t('Ask them to come and live with you', 'Yanına gelip yaşamasını iste'),
      (c) => {
        near(c, recAt(c).personId, [8, 14]);
        return say(c, { hap: [-2, 3] }, 'One suitcase, a radio and a photo in a frame. Evenings change: the news is on louder, and nobody eats alone.', 'Bir bavul, bir radyo ve çerçeveli bir fotoğraf. Akşamlar değişiyor: haberler daha yüksek sesle açılıyor ve kimse yalnız yemek yemiyor.');
      },
      { badge: 'Big change', tone: 'good' },
    ),
    opt(
      'calls',
      (c) => c.t('Call every evening at nine', 'Her akşam dokuzda ara'),
      (c) => {
        near(c, recAt(c).personId, [4, 8]);
        return say(c, { hap: [1, 2] }, 'Some calls are four minutes and some are an hour. After a month the phone is answered on the second ring.', 'Kimi arama dört dakika, kimi bir saat. Bir ay sonra telefon ikinci çalışta açılıyor.');
      },
    ),
    opt(
      'photos',
      (c) => c.t(`Ask for help sorting ${firstName(recAt(c, 'li'))}'s photos`, `${gen(firstName(recAt(c, 'li')))} fotoğraflarını ayırmak için yardım iste`),
      (c) => {
        near(c, recAt(c).personId, [5, 9]);
        return say(c, { hap: [0, 2], leg: [5, 10] }, 'Three afternoons on the floor with boxes. You learn who everyone in the pictures is, and the old voice gets stronger with each name.', 'Kutularla yerde üç öğleden sonra. Fotoğraflardaki herkesin kim olduğunu öğreniyorsun ve yaşlı ses her isimde biraz daha güçleniyor.');
      },
    ),
    opt(
      'space',
      (c) => c.t('Give them space', 'Ona alan tanı'),
      (c) => {
        near(c, recAt(c).personId, [-4, -1]);
        return say(c, { hap: [-1, 1] }, 'You leave food at the door on Sundays. It is taken in. Nothing else is said, for now.', 'Pazarları kapıya yemek bırakıyorsun. İçeri alınıyor. Şimdilik başka bir şey konuşulmuyor.');
      },
    ),
  ],
});


// ------------------------------------------------------------------ 16. the keeper's treasures (Yadigârlar)
// ribbon 'keeper': held three or more heirlooms (ribbons.ts)

const keeperRoom = gx({
  id: 'base.gx_keeper_room',
  minGen: 2,
  minAge: 25,
  maxAge: 85,
  once: true,
  repeat: 'once_per_generation',
  category: 'heirloom',
  cands: (c) => lastIf(c, (l) => hasRibbon(l, 'keeper')),
  gate: (c) => c.s.dynasty.heirlooms.length >= 3,
  prep: (c) => {
    c.vars.amt = wage(c, c.rng.int(400, 900));
  },
  title: tt('Where the treasures live', 'Hazineler nerede dursun'),
  text: (c) => {
    const r = recAt(c);
    const n = c.s.dynasty.heirlooms.length;
    return c.t(
      `${RefE(c, r)} kept ${n} heirlooms and knew where each one stood. They are all yours now, in boxes in the hall, and you keep walking round them.`,
      `${RefT(c, r)} ${n} yadigârı saklıyordu ve her birinin yerini bilirdi. Şimdi hepsi senin; koridorda kutuların içinde duruyorlar ve sen hep etraflarından dolaşıyorsun.`,
    );
  },
  choices: [
    opt(
      'cabinet',
      (c) => c.t(`A glass cabinet for all of them: ${fmtAmt(c)}`, `Hepsine camlı bir dolap: ${fmtAmt(c)}`),
      (c) => {
        pay(c);
        for (const x of c.s.dynasty.heirlooms) storyLine(c, x, `In ${c.s.year} it went into the family cabinet with the others.`, `${c.s.year} yılında diğerleriyle birlikte aile dolabına girdi.`);
        return say(c, { hap: [2, 4], leg: [10, 20] }, 'Lit from above, labelled in your handwriting. You catch yourself standing in front of it in the evenings like it is a window.', 'Yukarıdan aydınlatılmış, senin el yazınla etiketlenmiş. Akşamları kendini onun önünde, bir pencerenin önündeymiş gibi dururken buluyorsun.');
      },
      { ...costs(), badge: 'Costs more', tone: 'good' },
    ),
    opt(
      'kids',
      (c) => c.t('Let each child look after one', 'Her çocuk birine baksın'),
      (c) => {
        nearAll(c, ['child'], [3, 6]);
        return say(c, { hap: [1, 3], leg: [5, 10] }, 'Each one is dusted on a different day by a different person, with opinions. The heirlooms are better known in the house than they have been for years.', 'Her biri farklı bir gün, farklı biri tarafından, yorumlarla birlikte tozlanıyor. Yadigârlar evde yıllardır olmadığı kadar tanınıyor.');
      },
      { hidden: (c) => kidsAged(c, 6, 40).length === 0 },
    ),
    opt('one', (c) => c.t('Keep one out, the rest safely stored', 'Birini çıkar, gerisini güvenle sakla'), (c) => say(c, { hap: [0, 2] }, 'You choose one for the shelf and change it each spring. The boxes go to the top of the wardrobe, labelled, and the hall is a hall again.', 'Raf için birini seçiyor, her bahar değiştiriyorsun. Kutular etiketlenip dolabın üstüne gidiyor; koridor yeniden koridor oluyor.')),
  ],
});

export const batch2Gen2Events: EventDef[] = [
  oldStreet,
  kinLodger,
  foundationAsk,
  heirFairness,
  scholarPressure,
  parentsMarriage,
  loneWolf,
  holidayHost,
  heirloomUse,
  parentPace,
  famousParent,
  cradleHeirloom,
  accidentFear,
  handoverAge,
  bereavedElder,
  keeperRoom,
];
