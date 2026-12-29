import type { Ctx, EventDef } from '../../types';
import { cityEn, cityTr } from '../ancestors';
import { familyTrade, lowerEn, lowerTr } from './shared';
import { cap, costs, gx, hw, opt, pay, say, wage, abl } from './kit';

// Generation 6 and later: a family with a written history, where an ancestor's choice from three or more generations
// back is now public record. Generation 10: the family decides what it is known for.

// ------------------------------------------------------------------ 11. the town historian (Aile sırları, geçmiş hatalar)

type Deed = { pol: 1 | -1 | 0; en: string; tr: string };
/** What each remembered choice (dynasty.echoes) says in a history book. pol: +1 to be proud of, -1 to answer for, 0 a myth. */
const DEEDS: Record<string, Deed> = {
  mr_whistleblower: { pol: 1, en: 'reported a fraud that everyone else kept quiet about', tr: 'herkesin sustuğu bir yolsuzluğu ihbar etmiş' },
  mr_chair: { pol: 1, en: 'chaired the residents\' committee and got the street its lights', tr: 'mahalle komitesine başkanlık edip sokağa ışık getirmiş' },
  mr_gx_debt_paid: { pol: 1, en: 'paid back a dead relative\'s debt that nobody could have collected', tr: 'kimsenin isteyemeyeceği, ölmüş bir akrabanın borcunu ödemiş' },
  mr_paid_bribe: { pol: -1, en: 'paid a bribe to get a permit through', tr: 'bir izni çıkarmak için rüşvet vermiş' },
  mr_cheated: { pol: -1, en: 'was caught cheating in an exam', tr: 'bir sınavda kopya çekerken yakalanmış' },
  mr_cash_deal: { pol: -1, en: 'made a cash deal to dodge the tax', tr: 'vergiden kaçmak için elden bir anlaşma yapmış' },
  mr_vote_cash: { pol: -1, en: 'took money for a vote', tr: 'oyu için para almış' },
  mr_gx_debt_left: { pol: -1, en: 'refused to repay a debt the family owed', tr: 'ailenin borcunu ödemeyi reddetmiş' },
  mr_gx_legend: { pol: 0, en: 'started the family legend of the storm and the king, which the records show never happened', tr: 'fırtına ve kral efsanesini başlatmış; kayıtlara göre hiç yaşanmamış' },
};

/** Remembered choices at least three generations back, oldest first. */
const oldDeeds = (c: Ctx) =>
  Object.entries(c.s.dynasty.echoes ?? {})
    .filter(([k, e]) => k in DEEDS && c.s.dynasty.generation - e.generation >= 3)
    .sort((a, b) => a[1].generation - b[1].generation);

const historian = gx({
  id: 'base.gx_historian',
  minGen: 6,
  minAge: 25,
  maxAge: 90,
  once: true,
  repeat: 'once_per_generation',
  gate: (c) => oldDeeds(c).length > 0,
  prep: (c) => {
    const [k, e] = c.rng.pick(oldDeeds(c));
    c.vars.dk = k;
    c.vars.who = e.name;
    c.vars.ago = c.s.dynasty.generation - e.generation;
    c.vars.amt = wage(c, c.rng.int(150, 350));
  },
  title: (c) => (c.s.dynasty.lives[0]?.city ? c.t(`A history of ${cityEn(c.s.dynasty.lives[0])}`, `${cityTr(c.s.dynasty.lives[0])} tarihi yazılıyor`) : c.t('A local history', 'Bir yerel tarih yazılıyor')),
  text: (c) => {
    const d = DEEDS[String(c.vars.dk)];
    const w = String(c.vars.who);
    const ago = Number(c.vars.ago);
    return c.t(
      `A local historian has found ${w} of your family in the archive, ${ago} generations back: ${w} ${d.en}. The chapter goes to print next month. Would the family like to comment?`,
      `Yerel bir tarihçi arşivde ailenden ${w} adlı birini bulmuş, ${ago} kuşak öncesinden: ${w} ${d.tr}. Bölüm gelecek ay basılıyor. Aile bir şey söylemek ister mi?`,
    );
  },
  choices: [
    opt(
      'confirm',
      (c) => c.t('Confirm it, plainly', 'Açıkça doğrula'),
      (c) => {
        const d = DEEDS[String(c.vars.dk)];
        if (d.pol > 0) return say(c, { hap: [2, 4], leg: [10, 20] }, 'Your one line goes under the chapter: "Yes, that was us." Strangers say the surname a little differently afterwards.', 'Bölümün altına tek satırın giriyor: "Evet, o bizdik." Yabancılar soyadını artık biraz farklı söylüyor.');
        if (d.pol < 0) return say(c, { hap: [-4, -2], leg: [5, 15] }, '"Yes, it happened, and we are not proud of it." It is printed word for word. People are kinder about it than you expected, and harder on it than you hoped.', '"Evet, oldu ve gurur duymuyoruz." Kelimesi kelimesine basılıyor. İnsanlar beklediğinden nazik, umduğundan sert.');
        return say(c, { hap: [-3, -1], leg: [5, 10] }, 'You admit the storm and the king were made up. Your youngest relatives take it worst. The oldest ones say they always knew.', 'Fırtınanın da kralın da uydurma olduğunu kabul ediyorsun. En çok en küçükler üzülüyor. En yaşlılar zaten bildiklerini söylüyor.');
      },
    ),
    opt(
      'omit',
      (c) => c.t('Ask to leave it out', 'Çıkarılmasını rica et'),
      (c) =>
        c.rng.chance(0.4)
          ? say(c, { hap: [1, 2] }, 'The historian cuts it, for space, she says. The chapter is shorter and the family is a little lighter.', 'Tarihçi "yer kalmadı" diyerek çıkarıyor. Bölüm kısalıyor, aile biraz hafifliyor.')
          : say(c, { hap: [-3, -1], leg: [-20, -10] }, 'It stays in, with a new footnote: "The family asked for this to be removed." The footnote is what everyone reads.', 'Kalıyor, üstelik yeni bir dipnotla: "Aile bunun çıkarılmasını istedi." Herkes o dipnotu okuyor.'),
      { badge: 'Risky', hidden: (c) => DEEDS[String(c.vars.dk)].pol > 0 },
    ),
    opt(
      'context',
      (c) => c.t('Give the historian the whole story', 'Tarihçiye bütün hikâyeyi anlat'),
      (c) => say(c, { sma: [1, 2], leg: [10, 25] }, 'You bring letters, dates and the reasons nobody wrote down. The chapter becomes a page longer and a great deal fairer.', 'Mektuplar, tarihler ve kimsenin yazmadığı nedenlerle gidiyorsun. Bölüm bir sayfa uzuyor ve çok daha adil oluyor.'),
      { requires: (c) => c.p.stats.smarts >= 55, requiresLabel: 'Needs Smarts 55+' },
    ),
    opt(
      'launch',
      (c) => c.t('Host the book launch', 'Kitap tanıtımını sen düzenle'),
      (c) => {
        pay(c);
        return say(c, { hap: [3, 5], leg: [15, 25] }, `Forty chairs, sixty people. Someone reads out what ${String(c.vars.who)} did, and the room applauds a person none of them met.`, `Kırk sandalye, altmış kişi. Biri ${String(c.vars.who)} adlı atanın yaptığını okuyor ve salon hiçbirinin tanımadığı birini alkışlıyor.`);
      },
      { ...costs(), badge: 'Costs more', hidden: (c) => DEEDS[String(c.vars.dk)].pol <= 0, tone: 'good' },
    ),
  ],
});

// ------------------------------------------------------------------ 12. ten generations: the family's words (Aile gelenekleri, itibar)

const oldestItem = (c: Ctx) => [...c.s.dynasty.heirlooms].sort((a, b) => b.generations - a.generations)[0];
const hasTrade = (c: Ctx) => !!familyTrade(c);
const hasKeepers = (c: Ctx) => (oldestItem(c)?.generations ?? 0) >= 5;
const hadDebt = (c: Ctx) => c.s.dynasty.lives.some((l) => l.netWorth < 0);

const tenthWords = gx({
  id: 'base.gx_tenth_words',
  minGen: 10,
  minAge: 25,
  maxAge: 90,
  once: true,
  repeat: 'once_per_dynasty', // the family chooses its words once
  weight: 400,
  gate: (c) => c.s.dynasty.lives.length > 0,
  title: (c) => c.t(`${c.s.dynasty.generation} generations`, `${c.s.dynasty.generation} kuşak`),
  text: (c) => {
    const f = c.s.dynasty.lives[0];
    return c.t(
      `${f.name} started this family with nothing but a name. ${c.s.dynasty.generation} generations later, at a crowded table, everyone agrees on one thing: the family needs words to be remembered by. Every branch has its own.`,
      `${f.name} bu aileyi bir soyadından başka hiçbir şey olmadan kurdu. ${c.s.dynasty.generation} kuşak sonra, kalabalık bir sofrada herkes tek bir şeyde birleşiyor: ailenin hatırlanacağı bir söz lazım. Her dalın kendi önerisi var.`,
    );
  },
  choices: [
    opt(
      'trade',
      (c) => {
        const t = familyTrade(c)!;
        return c.t(`"${cap(lowerEn(t.en))}s, every one of us"`, `"Hepimiz ${lowerTr(t.tr)}"`);
      },
      (c) => {
        c.h.flag('mr_gx_words');
        return say(c, { hap: [2, 4], leg: [20, 30] }, 'It goes over the door. The children who chose other jobs grumble, and then quietly ask for a copy.', 'Kapının üstüne yazılıyor. Başka meslek seçen çocuklar söyleniyor, sonra sessizce bir kopya istiyor.');
      },
      { hidden: (c) => !hasTrade(c) },
    ),
    opt(
      'keepers',
      (c) => c.t(`"Keepers of the ${hw(oldestItem(c)).en}"`, `"${cap(hw(oldestItem(c)).gen)} bekçileri"`),
      (c) => {
        c.h.flag('mr_gx_words');
        return say(c, { hap: [2, 4], leg: [25, 35] }, 'The oldest thing the family owns becomes what the family is. It has never been so carefully dusted.', 'Ailenin en eski eşyası, ailenin kendisi oluyor. Hiç bu kadar özenle tozu alınmamıştı.');
      },
      { hidden: (c) => !hasKeepers(c), tone: 'good' },
    ),
    opt(
      'roots',
      (c) => c.t(`"From ${cityEn(c.s.dynasty.lives[0])}"`, `"${abl(cityTr(c.s.dynasty.lives[0]))} geldik"`),
      (c) => {
        c.h.flag('mr_gx_words');
        return say(c, { hap: [2, 4], leg: [15, 25] }, 'Words short enough for a ring and a gravestone. Half the family has never been there. All of them say it like they have.', 'Bir yüzüğe de mezar taşına da sığacak kadar kısa. Ailenin yarısı oraya hiç gitmedi. Hepsi gitmiş gibi söylüyor.');
      },
      { hidden: (c) => !c.s.dynasty.lives[0]?.city },
    ),
    opt(
      'upagain',
      (c) => c.t('"We always got back up"', '"Biz hep ayağa kalktık"'),
      (c) => {
        c.h.flag('mr_gx_words');
        return say(c, { hap: [3, 5], leg: [15, 25] }, 'Nobody pretends the family was always lucky. The words are about the debts and the bad years, and that is why the young ones like them.', 'Kimse ailenin hep şanslı olduğunu iddia etmiyor. Bu sözler borçlar ve kötü yıllar hakkında; gençlerin onu sevmesinin nedeni de bu.');
      },
      { hidden: (c) => !hadDebt(c) || (hasTrade(c) && hasKeepers(c)) },
    ),
    opt(
      'plain',
      (c) => c.t('"Ordinary, and proud of it"', '"Sıradan ve bundan gururlu"'),
      (c) => {
        c.h.flag('mr_gx_words');
        return say(c, { hap: [4, 6], leg: [10, 15] }, 'There is a long laugh and then a longer silence, because it is true. It is painted on a tea tray, which is exactly right.', 'Önce uzun bir kahkaha, sonra daha uzun bir sessizlik; çünkü doğru. Bir çay tepsisine yazılıyor; tam da olması gereken yer.');
      },
    ),
  ],
});

export const gen6Events: EventDef[] = [historian, tenthWords];
export { DEEDS };
