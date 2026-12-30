import type { Ctx, EventDef } from '../../types';
import { careerOf } from '../ancestors';
import { aOrAn } from '../util';
import { trHome } from '../events-flavour';
import { lowerEn, lowerTr, openTrade } from './shared';
import {
  RefE,
  RefT,
  alive,
  cap,
  costs,
  dat,
  fmtAmt,
  founderOf,
  gen,
  gone,
  gx,
  heE,
  hisE,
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
  say,
  siblings,
  storyLine,
  firstName,
  wage,
  acc,
} from './kit';

// Generation 2 and later: the first heir meets what the founder left behind.

// ------------------------------------------------------------------ 1. the ancestor's trade calls (Ataların meslekleri)

const tradeCall = gx({
  id: 'base.gx_trade_call',
  minGen: 2,
  minAge: 18,
  maxAge: 45,
  once: true,
  repeat: 'once_per_generation',
  cands: (c) => pastLives(c).filter((l) => gone(l) && !!careerOf(c, l) && !careerOf(c, l)!.jobIds.includes(c.p.jobId ?? '')),
  title: (c) => c.t(`${RefE(c, recAt(c))}'s old trade calls`, `${RefT(c, recAt(c), 'gen')} mesleği kapını çalıyor`),
  text: (c) => {
    const r = recAt(c);
    const job = careerOf(c, r)!;
    return c.t(
      `${RefE(c, r)} worked as ${aOrAn(lowerEn(job.en))}. One of ${hisE(r)} old colleagues has tracked you down: "We are short of hands, and you have the family's hands."`,
      `${RefT(c, r)} ${lowerTr(job.tr)} olarak çalışmıştı. Eski bir iş arkadaşı seni buldu: "Elimiz eksik. Sende o ailenin eli var."`,
    );
  },
  choices: [
    opt(
      'switch',
      (c) => c.t('Take the job', 'İşi kabul et'),
      (c) => {
        const r = recAt(c);
        const j = openTrade(c, r)!;
        c.h.setJob(j.id);
        return say(
          c,
          { hap: [2, 5], leg: [10, 20] },
          `You start on Monday. Before lunch an older colleague calls you "${firstName(r)}" twice and does not apologise either time.`,
          `Pazartesi başlıyorsun. Öğleden önce yaşlı bir meslektaş sana iki kez "${firstName(r)}" diye sesleniyor ve ikisinde de özür dilemiyor.`,
        );
      },
      { badge: 'Big change', hidden: (c) => !openTrade(c, recAt(c)) || !!c.p.retired, tone: 'big' },
    ),
    opt(
      'weekends',
      (c) => c.t('Learn it on weekends', 'Hafta sonları öğren'),
      (c) =>
        say(
          c,
          { sma: [2, 4], hea: [-2, -1], hap: [1, 3] },
          'Six months of Saturdays. Your hands are slower than the family legend says, but by the end they know what they are doing.',
          'Altı ay boyunca cumartesiler. Ellerin aile efsanesinin anlattığından yavaş ama sonunda ne yaptıklarını biliyorlar.',
        ),
    ),
    opt(
      'tools',
      (c) => c.t(`Ask for ${firstName(recAt(c))}'s old things instead`, `Onun yerine ${gen(firstName(recAt(c)))} eski eşyalarını iste`),
      (c) =>
        say(
          c,
          { hap: [2, 4], leg: [5, 15] },
          'The colleague brings a dented tin with a name scratched on the lid. You keep it on a shelf and lift it now and then, for the weight.',
          'Meslektaş kapağına bir isim kazınmış, ezik bir teneke kutu getiriyor. Rafta duruyor; ara sıra ağırlığını hissetmek için kaldırıyorsun.',
        ),
      { tone: 'good' },
    ),
    opt(
      'no',
      (c) => c.t('Say it is not your path', 'Bunun senin yolun olmadığını söyle'),
      (c) =>
        say(
          c,
          { hap: [-1, 2] },
          'The colleague nods as if he had expected it. "It ended with them, then." It sounds less like a verdict than a date on a stone.',
          'Meslektaş bunu bekliyormuş gibi başını sallıyor. "Demek onlarla bitti." Bir hükümden çok bir taşa kazınmış tarih gibi duruyor.',
        ),
      { badge: 'Safe' },
    ),
  ],
});

// ------------------------------------------------------------------ 2. the last debt, shared with a sibling (Servet ve borçlar)

const sharedDebt = gx({
  id: 'base.gx_shared_debt',
  minGen: 2,
  minAge: 22,
  maxAge: 75,
  once: true,
  repeat: 'once_per_generation',
  category: 'money',
  needs: ['sibling'],
  gate: (c) => siblings(c).length > 0,
  // Only the life just before this one (a parent, or a grandparent when the torch skipped a generation), so a debt is
  // offered once, to the next heir, and never collected again by a later one: the record keeps no "settled" mark per
  // ancestor. The total is the life's real negative net worth; the part owed to the friend is never more than that.
  cands: (c) => pastLives(c).filter((l) => l === c.s.dynasty.lives[c.s.dynasty.lives.length - 1] && gone(l) && -l.netWorth >= wage(c, 300)),
  prep: (c) => {
    c.vars.sib = c.rng.pick(siblings(c)).person.id;
    c.vars.amt = Math.min(-recAt(c).netWorth, wage(c, c.rng.int(1500, 4000)));
    c.vars.tot = -recAt(c).netWorth;
  },
  title: (c) => c.t(`${RefE(c, recAt(c))}'s last debt`, `${RefT(c, recAt(c), 'gen')} son borcu`),
  text: (c) => {
    const r = recAt(c);
    const s = pname(c, 'sib');
    return c.t(
      `${cap(refE(c, r))} died ${fmtAmt(c, 'tot')} in debt, and the estate closed it. Now ${s} has found out that ${fmtAmt(c)} of it was owed to an old friend of the family, not to any bank. Nobody can make you pay. ${s} wants to split it.`,
      `${RefT(c, r)} ${fmtAmt(c, 'tot')} borçla öldü ve miras o hesabı kapattı. Şimdi ${s}, bunun ${fmtAmt(c)} kadarının bir bankaya değil, eski bir aile dostuna olduğunu öğrenmiş. Kimse seni ödemeye zorlayamaz. ${s} yarı yarıya ödemek istiyor.`,
    );
  },
  choices: [
    opt(
      'half',
      (c) => c.t('Pay your half', 'Yarısını sen öde'),
      (c) => {
        pay(c, 'amt', 0.5);
        c.h.flag('mr_gx_debt_paid');
        near(c, c.vars.sib, [4, 8]);
        return say(c, { leg: [5, 10] }, 'You meet the old friend together. He counts nothing, says "your family" twice and pours three glasses of something strong.', 'Eski dostla birlikte buluşuyorsunuz. Hiçbir şey saymıyor, iki kez "sizin aile" diyor ve üç bardak sert bir şey dolduruyor.');
      },
      { ...costs('amt', 0.5), tone: 'good' },
    ),
    opt(
      'all',
      (c) => c.t('Pay all of it yourself', 'Hepsini sen öde'),
      (c) => {
        pay(c);
        c.h.flag('mr_gx_debt_paid');
        near(c, c.vars.sib, [6, 10]);
        return say(
          c,
          { hap: [1, 3], leg: [15, 25] },
          `${pname(c, 'sib')} tries to argue and then hugs you instead. The old friend writes "paid" in the margin of a notebook older than both of you.`,
          `${pname(c, 'sib')} itiraz etmeye çalışıyor, sonra vazgeçip sana sarılıyor. Eski dost, ikinizden de yaşlı bir defterin kenarına "ödendi" yazıyor.`,
        );
      },
      { ...costs(), badge: 'Costs more', tone: 'good' },
    ),
    opt(
      'forgive',
      (c) => c.t('Ask the friend to let it go', 'Dosttan borcu silmesini rica et'),
      (c) => {
        if (c.rng.chance(0.6)) {
          c.h.flag('mr_gx_debt_forgiven'); // not "paid": no one paid it, so the favour in base.gx_debt_returns never comes
          near(c, c.vars.sib, [2, 4]);
          return say(c, { leg: [5, 10] }, '"I lent it to a friend, not to a family," he says, and tears the page out in front of you.', '"Ben o parayı bir dosta verdim, bir aileye değil," diyor ve sayfayı önünüzde yırtıyor.');
        }
        return say(c, { hap: [-3, -1] }, 'He listens, then says he is not a bank and not a saint either. You leave with the debt and a jar of his pickles.', 'Dinliyor, sonra ne banka ne de aziz olduğunu söylüyor. Borçla ve onun turşusundan bir kavanozla çıkıyorsun.');
      },
      { requires: (c) => c.p.stats.smarts >= 60, requiresLabel: 'Needs Smarts 60+', badge: 'Risky' },
    ),
    opt(
      'no',
      (c) => c.t('It is not your debt', 'Bu senin borcun değil'),
      (c) => {
        c.h.flag('mr_gx_debt_left');
        near(c, c.vars.sib, [-10, -6]);
        return say(c, { hap: [0, 2] }, `${pname(c, 'sib')} goes quiet on the phone. "Fine. I cannot carry it alone, so it stays open." The friend's notebook keeps the page.`, `${pname(c, 'sib')} telefonda susuyor. "Peki. Tek başıma taşıyamam, açık kalsın." Dostun defteri o sayfayı saklıyor.`);
      },
      { tone: 'bad' },
    ),
  ],
});

// ------------------------------------------------------------------ 3. the years they did not get (Yarım kalan hayaller)
// The family record holds an early death (age, year) and nothing about what that person wanted, so the event attributes
// no dream to them. The heir, now close to the age the ancestor died at, decides what to do with their own years.

const SOMEDAY: { en: string; tr: string; done: [string, string]; fx: { hap: [number, number]; hea?: [number, number]; sma?: [number, number] } }[] = [
  {
    en: 'see the sea from a boat at dawn',
    tr: 'şafakta bir tekneden denizi görmek',
    done: ['You hire a fisherman at four in the morning. The sea is grey, then pink, then simply the sea. You stop saying "one day" about it.', 'Sabahın dördünde bir balıkçı tutuyorsun. Deniz önce gri, sonra pembe, sonra sadece deniz oluyor. Bunun için artık "bir gün" demiyorsun.'],
    fx: { hap: [5, 8], hea: [0, 1] },
  },
  {
    en: 'run ten kilometres without stopping',
    tr: 'on kilometreyi durmadan koşmak',
    done: ['It takes four months of training and one blister the size of a coin. At the finish a marshal hands you water and you laugh for no reason anyone else can see.', 'Dört ay antrenman ve bozuk para büyüklüğünde bir su toplaması. Bitişte bir görevli su uzatıyor; başkalarının göremediği bir sebeple gülüyorsun.'],
    fx: { hap: [3, 6], hea: [2, 4] },
  },
  {
    en: 'learn one song properly, start to finish',
    tr: 'bir şarkıyı baştan sona düzgünce öğrenmek',
    done: ['Three months later you play it, badly but all the way through, for an audience of one framed photo.', 'Üç ay sonra onu kötü ama baştan sona çalıyorsun; dinleyici bir çerçeveli fotoğraf.'],
    fx: { hap: [4, 7], sma: [1, 3] },
  },
  {
    en: 'sleep one night under the stars',
    tr: 'bir gece yıldızların altında uyumak',
    done: ['You drive out of town with a blanket and no tent. You do not sleep much. You count more stars than you thought there were, and that seems to be the point.', 'Bir battaniyeyle, çadırsız şehir dışına çıkıyorsun. Pek uyumuyorsun. Sandığından çok yıldız sayıyorsun; galiba mesele de buydu.'],
    fx: { hap: [4, 7], hea: [-1, 1] },
  },
];

const youngDream = gx({
  id: 'base.gx_young_dream',
  minGen: 2,
  minAge: 18,
  maxAge: 60,
  once: true,
  repeat: 'once_per_generation',
  // an ancestor who died (not handed over) before 50, when the heir is within a few years of that age
  cands: (c) => pastLives(c).filter((l) => !l.handedOver && l.age < 50 && Math.abs(c.age - l.age) <= 6),
  prep: (c) => {
    c.vars.dr = c.rng.int(0, SOMEDAY.length - 1);
    const kid = kidsAged(c, 8, 40);
    c.vars.kid = kid.length ? c.rng.pick(kid).person.id : '';
  },
  title: (c) => c.t(`The age ${firstName(recAt(c))} reached`, `${gen(firstName(recAt(c)))} ulaştığı yaş`),
  text: (c) => {
    const r = recAt(c);
    return c.t(
      `${RefE(c, recAt(c))} died at ${r.age}. You are ${c.age} now, and lately you catch yourself counting the years ${heE(r)} never got. What do you want from the ones you have?`,
      `${RefT(c, r)} ${r.age} yaşında öldü. Sen şimdi ${c.age} yaşındasın ve son zamanlarda onun yaşayamadığı yılları saydığını fark ediyorsun. Sahip olduğun yıllardan ne istiyorsun?`,
    );
  },
  choices: [
    opt(
      'now',
      (c) => {
        const d = SOMEDAY[Number(c.vars.dr)];
        return c.t(`Stop putting it off: ${d.en}`, `Ertelemeyi bırak: ${d.tr}`);
      },
      (c) => {
        const d = SOMEDAY[Number(c.vars.dr)];
        return say(c, d.fx, d.done[0], d.done[1]);
      },
      { tone: 'good' },
    ),
    opt(
      'health',
      (c) => c.t('Take your own health seriously', 'Kendi sağlığını ciddiye al'),
      (c) => say(c, { hea: [3, 6], hap: [-1, 1] }, 'You book the check-up you have skipped for years and go to all of it, even the part with the treadmill. The doctor says "good" more often than you expected.', 'Yıllardır ertelediğin check-up için randevu alıyor ve hepsine gidiyorsun, koşu bandı kısmı dahil. Doktor beklediğinden daha sık "iyi" diyor.'),
    ),
    opt(
      'people',
      (c) => c.t('Spend more of it with your people', 'Daha çok vaktini sevdiklerine ayır'),
      (c) => {
        nearAll(c, ['partner', 'spouse', 'child', 'mother', 'father', 'sibling'], [2, 5]);
        return say(c, { hap: [2, 4], usd: [-400, -150] }, 'You turn down two late meetings and one trip, and say yes to dinners that used to be "next month". Nobody remarks on it. Everybody notices.', 'İki geç toplantıyı ve bir seyahati geri çeviriyor, eskiden "gelecek ay"a kalan yemeklere evet diyorsun. Kimse bir şey söylemiyor. Herkes fark ediyor.');
      },
    ),
    opt(
      'tell',
      (c) => c.t(`Tell ${pname(c, 'kid')} about ${firstName(recAt(c))}`, `${dat(pname(c, 'kid'))} ${firstName(recAt(c))} hakkında anlat`),
      (c) => {
        near(c, c.vars.kid, [4, 8]);
        return say(
          c,
          { hap: [1, 2], leg: [10, 15] },
          `${pname(c, 'kid')} has only seen the photo. You tell the rest, as much as you know, and the age it ended at. ${pname(c, 'kid')} asks how old you are now, and then is very quiet.`,
          `${pname(c, 'kid')} yalnızca fotoğrafı görmüştü. Gerisini, bildiğin kadarını ve kaç yaşında bittiğini anlatıyorsun. ${pname(c, 'kid')} sana şimdi kaç yaşında olduğunu soruyor, sonra çok sessizleşiyor.`,
        );
      },
      { hidden: (c) => !alive(person(c, 'kid')) },
    ),
  ],
});

// ------------------------------------------------------------------ 4. the elder who handed over still runs the table (Aile gelenekleri)

/** Earlier heads of the family who handed over and are still alive as the player's relatives. */
const retiredHeads = (c: Ctx) =>
  c.s.dynasty.lives.filter((l) => l.handedOver && l.diedYear === undefined && l.personId !== c.p.id && alive(c.s.people[l.personId]) && c.p.relations.some((r) => r.personId === l.personId));

const elderTable = gx({
  id: 'base.gx_elder_table',
  minGen: 2,
  minAge: 25,
  maxAge: 70,
  once: true,
  repeat: 'once_per_generation',
  cands: retiredHeads,
  prep: (c) => {
    const kid = kidsAged(c, 6, 30);
    c.vars.kid = kid.length ? c.rng.pick(kid).person.id : '';
  },
  title: (c) => c.t(`${firstName(recAt(c))} still runs the table`, `Sofranın başında hâlâ ${firstName(recAt(c))} var`),
  text: (c) => {
    const r = recAt(c);
    return c.t(
      `${RefE(c, r)} handed the family over to you, but at every holiday dinner ${heE(r)} still sits at the head, carves, decides who speaks, and asks about your money in front of everyone.`,
      `${RefT(c, r)} aileyi sana devretti ama her ${trHome(c) ? 'bayram' : 'yılbaşı'} sofrasında başköşeye yine o oturuyor, eti o bölüyor, kimin konuşacağına o karar veriyor ve herkesin önünde paranı soruyor.`,
    );
  },
  choices: [
    opt(
      'let',
      (c) => c.t('Let them keep the head of the table', 'Başköşe onda kalsın'),
      (c) => {
        near(c, recAt(c).personId, [4, 8]);
        return say(c, { hap: [-3, -1] }, 'You sit where you are put. The carving is uneven and the questions are worse, and the old face at the end of the table is very happy.', 'Gösterilen yere oturuyorsun. Et yamuk kesiliyor, sorular daha da beter ama masanın ucundaki yaşlı yüz çok mutlu.');
      },
    ),
    opt(
      'take',
      (c) => c.t('Take the seat, kindly', 'Başköşeye nazikçe sen geç'),
      (c) => {
        near(c, recAt(c).personId, [-8, -4]);
        return say(c, { hap: [2, 4], leg: [8, 15] }, 'You pull out the chair before anyone else can. There is a silence, then a sniff, then the bread is passed to you first. It is done.', 'Herkesten önce sandalyeyi çekiyorsun. Bir sessizlik, bir burun çekme, sonra ekmek ilk sana uzatılıyor. Tamam, oldu.');
      },
      { badge: 'Big change' },
    ),
    opt(
      'teach',
      (c) => c.t(`Ask them to teach ${pname(c, 'kid')} the old dishes`, `Eski yemekleri ${dat(pname(c, 'kid'))} öğretmesini iste`),
      (c) => {
        near(c, recAt(c).personId, [3, 6]);
        near(c, c.vars.kid, [2, 5]);
        return say(c, { leg: [5, 10] }, `The kitchen becomes a classroom with no chairs. ${pname(c, 'kid')} learns three recipes and two curses, and the head of the table is busy elsewhere.`, `Mutfak, sandalyesiz bir sınıfa dönüyor. ${pname(c, 'kid')} üç tarif ve iki beddua öğreniyor; sofranın başı da başka işlerle meşgul.`);
      },
      { hidden: (c) => !alive(person(c, 'kid')), tone: 'good' },
    ),
    opt(
      'memoir',
      (c) => c.t('Suggest they write the family story down', 'Aile hikâyesini yazmasını öner'),
      (c) =>
        c.rng.chance(0.5)
          ? say(c, { hap: [1, 3], leg: [15, 25] }, 'A notebook arrives a year later, full of names and grudges and one very good joke. The head of the table has moved to the head of the page.', 'Bir yıl sonra isimler, kırgınlıklar ve çok iyi bir fıkrayla dolu bir defter geliyor. Sofranın başı, sayfanın başına geçmiş.')
          : (near(c, recAt(c).personId, [-5, -2]), say(c, { hap: [-2, -1] }, '"Writing is for people who have stopped living," comes the answer. The carving knife is held a little higher at the next dinner.', '"Yazmak, yaşamayı bırakanların işi," diye cevap geliyor. Bir sonraki yemekte bıçak biraz daha yukarıda tutuluyor.')),
      { badge: 'Risky' },
    ),
  ],
});

// ------------------------------------------------------------------ 5. a crack in the heirloom (Yadigârlar)

const heirloomCrack = gx({
  id: 'base.gx_heirloom_crack',
  minGen: 2,
  minAge: 25,
  maxAge: 80,
  once: true,
  repeat: 'once_per_generation',
  category: 'heirloom',
  needs: ['child'],
  gate: (c) => c.s.dynasty.heirlooms.some((x) => x.generations >= 2) && kidsAged(c, 3, 14).length > 0,
  prep: (c) => {
    const item = c.rng.pick(c.s.dynasty.heirlooms.filter((x) => x.generations >= 2));
    c.vars.uid = item.uid;
    c.vars.kid = c.rng.pick(kidsAged(c, 3, 14)).person.id;
    c.vars.amt = wage(c, c.rng.int(300, 700));
  },
  title: (c) => {
    const w = hw(itemAt(c)!);
    return c.t(`A crack in the ${w.en}`, `${cap(w.nom)} çatladı`);
  },
  text: (c) => {
    const item = itemAt(c)!;
    const w = hw(item);
    const k = pname(c, 'kid');
    const n = item.generations; // the first keeper counts as one
    const from = founderOf(item);
    return c.t(
      `${k} was playing near the ${w.en}${from ? ` ${from} first kept` : ''}, in the family for ${n} generations. Now there is a crack, and ${k} is under the table.`,
      `${k}, ${from ? `ilk sahibi ${from} olan, ` : ''}${n} kuşaktır ailede duran ${w.gen} yanında oynuyordu. Şimdi bir çatlak var ve ${k} masanın altında.`,
    );
  },
  choices: [
    opt(
      'restore',
      (c) => c.t('Have it restored properly', 'Usulüne uygun onarttır'),
      (c) => {
        pay(c);
        const item = itemAt(c);
        if (item) item.restoredGen = c.s.dynasty.generation;
        return say(c, { hap: [1, 3] }, 'The restorer works for a month and charges like a surgeon. The crack is gone. Only you know where it was, and you look there first every time.', 'Restoratör bir ay çalışıp cerrah gibi para alıyor. Çatlak gitti. Nerede olduğunu bir tek sen biliyorsun ve her seferinde ilk oraya bakıyorsun.');
      },
      { ...costs(), badge: 'Costs more' },
    ),
    opt(
      'glue',
      (c) => c.t('Fix it yourself', 'Kendin onar'),
      (c) =>
        c.rng.chance(0.3 + c.p.stats.smarts / 250)
          ? say(c, { hap: [3, 5] }, 'Two evenings, a magnifying glass and the right glue. The repair is nearly invisible, and you are unbearably proud of it.', 'İki akşam, bir büyüteç ve doğru yapıştırıcı. Onarım neredeyse görünmüyor ve sen buna dayanılmaz derecede gururlusun.')
          : say(c, { hap: [-4, -2], leg: [-8, -3] }, 'The glue goes everywhere except the crack. Now there is a crack and a shiny thumbprint. The family will talk about both.', 'Yapıştırıcı çatlak hariç her yere bulaşıyor. Artık bir çatlak ve parlak bir başparmak izi var. Aile ikisini de konuşacak.'),
      { badge: 'Risky' },
    ),
    opt(
      'story',
      (c) => c.t(`Leave the crack: it is ${pname(c, 'kid')}'s chapter now`, `Çatlak kalsın: artık ${gen(pname(c, 'kid'))} sayfası`),
      (c) => {
        const k = pname(c, 'kid');
        storyLine(c, itemAt(c), `${k} gave it a crack in ${c.s.year}, and it stayed.`, `${k} ${c.s.year} yılında onu çatlattı ve çatlak kaldı.`);
        near(c, c.vars.kid, [4, 8]);
        return say(c, { leg: [5, 10] }, `You pull ${k} out from under the table and show the other marks: a dent, a scratch, a stain. Each one is somebody's. Now one is ${k}'s.`, `${acc(k)} masanın altından çıkarıp diğer izleri gösteriyorsun: bir göçük, bir çizik, bir leke. Her biri birinin izi. Şimdi biri de ${gen(k)}.`);
      },
      { tone: 'good' },
    ),
    opt(
      'scold',
      (c) => c.t(`Tell ${pname(c, 'kid')} off`, `${dat(pname(c, 'kid'))} kız`),
      (c) => {
        near(c, c.vars.kid, [-10, -5]);
        return say(c, { hap: [-3, -1] }, 'You raise your voice more than you mean to. The crack stays, and so does the look on a small face.', 'Sesini istediğinden fazla yükseltiyorsun. Çatlak kalıyor; küçük bir yüzdeki o bakış da.');
      },
      { tone: 'bad' },
    ),
  ],
});

export const gen2Events: EventDef[] = [tradeCall, sharedDebt, youngDream, elderTable, heirloomCrack];
