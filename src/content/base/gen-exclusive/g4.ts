import type { Ctx, EventDef } from '../../types';
import { abl } from './kit';
import {
  cap,
  costs,
  echo,
  fmtAmt,
  founderOf,
  gen,
  gx,
  hw,
  itemAt,
  opt,
  pay,
  say,
  storyLine,
  wage,
} from './kit';

// Generations 4 and 5: the family is old enough for its choices to come back, and for its trades and things to have a
// length of their own.

// ------------------------------------------------------------------ 9. the debt comes back (Geçmiş kuşakların kararları)

/** The latest echo of the gen-2+ debt choice (base.gx_shared_debt): 'paid' or 'left'. */
function debtEcho(c: Ctx): { kind: 'paid' | 'left'; generation: number; name: string } | undefined {
  const p = echo(c, 'mr_gx_debt_paid');
  const l = echo(c, 'mr_gx_debt_left');
  const e = p && (!l || p.generation >= l.generation) ? { kind: 'paid' as const, ...p } : l ? { kind: 'left' as const, ...l } : undefined;
  return e && c.s.dynasty.generation - e.generation >= 2 ? e : undefined; // at least two generations on: "his grandfather"
}

const debtReturns = gx({
  id: 'base.gx_debt_returns',
  minGen: 4,
  minAge: 22,
  maxAge: 80,
  once: true,
  repeat: 'once_per_dynasty', // the story of that debt ends here, one way or the other
  category: 'money',
  weight: 400, // the payoff of a choice made generations ago: when it can open, it should
  gate: (c) => !!debtEcho(c),
  prep: (c) => {
    c.vars.kd = debtEcho(c)!.kind === 'paid' ? 0 : 1;
    c.vars.who = debtEcho(c)!.name;
    c.vars.amt = wage(c, c.rng.int(1500, 3000));
  },
  title: (c) => (Number(c.vars.kd) === 0 ? c.t('A favour, returned', 'Bir iyilik geri dönüyor') : c.t('The old IOU', 'Eski borç senedi')),
  text: (c) => {
    const w = String(c.vars.who);
    return Number(c.vars.kd) === 0
      ? c.t(
          `A woman introduces herself at a funeral: her grandfather once lent money to your family, and ${w} paid it back when nobody had to. "We never forgot," she says. She runs a business now and wants to return the favour.`,
          `Bir cenazede bir kadın kendini tanıtıyor: dedesi bir zamanlar ailene borç vermiş ve kimse zorlamazken ${w} o parayı geri ödemiş. "Hiç unutmadık," diyor. Şimdi bir işletmesi var ve iyiliği ödemek istiyor.`,
        )
      : c.t(
          `A man shows you an old IOU and the story behind it: in ${w}'s time your family refused to repay his grandfather. "I am not here for the money," he says. "I am here for the name."`,
          `Bir adam sana eski bir borç senedini ve hikâyesini gösteriyor: ${gen(w)} zamanında ailen, onun dedesine borcunu ödemeyi reddetmiş. "Para için gelmedim," diyor. "İsim için geldim."`,
        );
  },
  choices: [
    // the debt that was paid
    opt(
      'accept',
      (c) => c.t('Accept her help', 'Yardımını kabul et'),
      (c) => say(c, { usd: [800, 2000], hap: [3, 5] }, 'She sends work your way for a year and refuses to be thanked properly. Somewhere, a debt is being paid twice, in both directions.', 'Bir yıl boyunca sana iş yönlendiriyor ve düzgünce teşekkür edilmesine izin vermiyor. Bir yerlerde bir borç iki kez, iki yöne ödeniyor.'),
      { hidden: (c) => Number(c.vars.kd) !== 0, tone: 'good' },
    ),
    opt(
      'forward',
      (c) => c.t('Ask her to help someone else instead', 'Onun yerine başka birine yardım etmesini iste'),
      (c) => say(c, { hap: [2, 4], leg: [20, 35] }, 'She helps a young baker you point her to. The baker will tell this story one day and get your family name slightly wrong.', 'Gösterdiğin genç bir fırıncıya yardım ediyor. Fırıncı bu hikâyeyi bir gün anlatacak ve soyadınızı biraz yanlış söyleyecek.'),
      { hidden: (c) => Number(c.vars.kd) !== 0, tone: 'good' },
    ),
    // the debt that was left
    opt(
      'repay',
      (c) => c.t(`Pay it, with interest: ${fmtAmt(c)}`, `Faiziyle öde: ${fmtAmt(c)}`),
      (c) => {
        pay(c);
        return say(c, { hap: [1, 3], leg: [25, 40] }, 'He takes the money, tears the paper in two and gives you half. "For your children," he says. "So they know it ended."', 'Parayı alıyor, kâğıdı ikiye yırtıp yarısını sana veriyor. "Çocukların için," diyor. "Bittiğini bilsinler."');
      },
      { ...costs(), hidden: (c) => Number(c.vars.kd) !== 1, badge: 'Costs more', tone: 'good' },
    ),
    opt(
      'sorry',
      (c) => c.t('Apologise, in public', 'Herkesin önünde özür dile'),
      (c) => say(c, { hap: [-4, -2], leg: [10, 20] }, 'You say it at the coffee house, where these things were always said. It costs nothing and is the most expensive thing you have ever done.', 'Bu sözlerin hep söylendiği kahvede söylüyorsun. Hiçbir şeye mal olmuyor ve yaptığın en pahalı şey bu.'),
      { hidden: (c) => Number(c.vars.kd) !== 1 },
    ),
    opt(
      'refuse',
      (c) => c.t('Refuse again', 'Yine reddet'),
      (c) => say(c, { hap: [0, 2], leg: [-25, -15] }, 'He nods as if this, too, were family tradition. The story goes round town again, with one more generation in it.', 'Bunun da bir aile geleneği olduğunu biliyormuş gibi başını sallıyor. Hikâye kasabayı yeniden dolaşıyor, bu kez bir kuşak daha uzun.'),
      { hidden: (c) => Number(c.vars.kd) !== 1, tone: 'bad' },
    ),
  ],
});

// ------------------------------------------------------------------ 10. a museum asks for the oldest heirloom (Yadigârlar)
// An heirloom is never sold ("passed down, never sold" in the album), so the museum only ever borrows it, copies it or
// takes its story. The loan is told, not modelled: the item stays in the family's list the whole time, as it does in the
// game, and its story gains a line.

const museumOffer = gx({
  id: 'base.gx_museum_offer',
  minGen: 5,
  minAge: 30,
  maxAge: 85,
  once: true,
  repeat: 'once_per_generation',
  category: 'heirloom',
  gate: (c) => c.s.dynasty.heirlooms.some((x) => x.generations >= 4),
  prep: (c) => {
    const item = [...c.s.dynasty.heirlooms].filter((x) => x.generations >= 4).sort((a, b) => b.generations - a.generations)[0];
    c.vars.uid = item.uid;
    c.vars.amt2 = wage(c, c.rng.int(400, 800));
  },
  title: (c) => c.t(`A museum asks about the ${hw(itemAt(c)!).en}`, `Bir müze ${hw(itemAt(c)!).acc} soruyor`),
  text: (c) => {
    const item = itemAt(c)!;
    const w = hw(item);
    const from = founderOf(item);
    return c.t(
      `${item.generations + 1} generations have kept the ${w.en}${from ? `, from ${from} to you` : ''}. The city museum is planning a room on family life and would like it for a year, in a glass case with the family's name underneath. They know it is not for sale; they ask what they may have.`,
      `${cap(w.nom)} ${item.generations + 1} kuşaktır${from ? `, ${abl(from)} sana kadar,` : ''} ailede. Şehir müzesi aile hayatı üzerine bir salon hazırlıyor ve onu bir yıllığına, altında aile adının yazdığı bir camlı dolapta sergilemek istiyor. Satılık olmadığını biliyorlar; neyi verebileceğini soruyorlar.`,
    );
  },
  choices: [
    opt(
      'lend',
      (c) => c.t('Lend it for a year', 'Bir yıllığına ödünç ver'),
      (c) => {
        storyLine(c, itemAt(c), `In ${c.s.year} it spent a year in the city museum, and came home.`, `${c.s.year} yılında şehir müzesinde bir yıl geçirdi ve eve döndü.`);
        return say(c, { hap: [2, 4], leg: [25, 40] }, 'Strangers stand in front of it for a long time. When it comes home it smells of cedar and attention.', 'Yabancılar önünde uzun uzun duruyor. Eve döndüğünde sedir ve ilgi kokuyor.');
      },
      { tone: 'good' },
    ),
    opt(
      'copy',
      (c) => c.t('Pay for a copy to go in the case', 'Dolaba konacak bir kopyasını yaptır'),
      (c) => {
        pay(c, 'amt2');
        storyLine(c, itemAt(c), `In ${c.s.year} a copy of it went on show in the city museum; the real one stayed home.`, `${c.s.year} yılında bir kopyası şehir müzesinde sergilendi; aslı evde kaldı.`);
        return say(c, { hap: [2, 4], leg: [10, 20] }, 'The copy is good enough that the curator asks twice which one is which. Visitors admire the copy; the original stays on its shelf, unbothered.', 'Kopya o kadar iyi ki küratör hangisinin hangisi olduğunu iki kez soruyor. Ziyaretçiler kopyayı beğeniyor; aslı rafında, kimseye aldırmadan duruyor.');
      },
      { ...costs('amt2'), badge: 'Costs more' },
    ),
    opt(
      'story',
      (c) => c.t('Give them its story, not the thing', 'Eşyayı değil, hikâyesini ver'),
      (c) => {
        storyLine(c, itemAt(c), `In ${c.s.year} its story was written on a museum wall, without it.`, `${c.s.year} yılında hikâyesi, kendisi olmadan, bir müze duvarına yazıldı.`);
        return say(c, { hap: [1, 3], sma: [1, 2], leg: [15, 25] }, 'You spend an afternoon telling a young curator who kept it when. The wall text gets one name wrong; you decide to let it stand.', 'Bir öğleden sonra genç bir küratöre onu kimin ne zaman sakladığını anlatıyorsun. Duvar yazısında bir isim yanlış çıkıyor; öyle kalsın diyorsun.');
      },
    ),
    opt('keep', (c) => c.t('It stays at home', 'Evde kalsın'), (c) => say(c, { hap: [1, 2] }, 'The curator understands, or says so. You put it back where it always stood, and it looks very slightly prouder.', 'Küratör anlıyor, ya da öyle diyor. Her zaman durduğu yere geri koyuyorsun; biraz daha gururlu görünüyor.')),
  ],
});

export const gen4Events: EventDef[] = [debtReturns, museumOffer];
