import type { ChoiceDef, Ctx, EventDef } from '../types';
import { fixedWeight, quickEvent, type QuickEvent } from '../base/quick-event';
import { rotate, rotateIndex, rotateWith, type Pair } from '../base/lines';
import { IGNORED_GREW, REMEDY_NOTHING } from '../base/repeat-lines';
import * as TL from './treat-lines';
import { affords, payFor, wage } from '../base/util';
import { CONDITIONS, condDef, type CondDef } from './conditions';
import { careUsd, conds, hasAny, hasCond, hasKind, healthOf, peekHealth, publicCare, shiftCond, worst, condName } from './state';

// Body & Mind events: the diagnosis (scheduled the year after a condition starts), treatment (from the activity),
// the emergency room, one "living with it" moment per condition and a handful of moments around care itself.
// Every choice makes at most one rng draw, and the same one in both languages.

// a minor's care is the parents' to pay (playtest round 2, P1: a 6-year-old with asthma could not see a doctor)
const can = (c: Ctx, usd: number) => affords(c, wage(c, usd));
// playtest round 3 (Y9): in a public system the GP co-payment (about 18 dollars) is never refused for a small debt
const copay = (c: Ctx, usd: number) => can(c, usd) || (publicCare(c) && usd <= 60);
const priced = (usd: (c: Ctx) => number, copayOk = false) => ({
  requires: (c: Ctx) => (copayOk ? copay(c, usd(c)) : can(c, usd(c))),
  requiresLabel: 'Not enough money',
  badge: 'Costs more',
});

const condOf = (c: Ctx): CondDef | undefined => condDef(String(c.vars.cond ?? ''));
const levelOf = (c: Ctx) => conds(c.p).find((x) => x.id === c.vars.cond)?.level ?? 0;
const nameOf = (c: Ctx) => condName(c, String(c.vars.cond ?? ''));
const isMind = (c: Ctx) => condOf(c)?.kind === 'mind';
const isBody = (c: Ctx) => !!condOf(c) && !isMind(c);

/** Better by one level; a chronic condition never clears, it is brought under control. */
function improve(c: Ctx): boolean {
  const d = condOf(c);
  const x = conds(c.p).find((k) => k.id === c.vars.cond);
  if (!d || !x) return false;
  if (d.kind === 'chronic') {
    x.managed = true;
    x.level = Math.max(1, x.level - 1);
    return false;
  }
  if (d.kind === 'mind') x.managed = true;
  return shiftCond(c.p, x.id, d.kind === 'acute' ? -9 : -1, c.s.year);
}
const worsen = (c: Ctx) => shiftCond(c.p, String(c.vars.cond), 1, c.s.year);

const GP = (c: Ctx) => careUsd(c, 150);
const SPECIALIST = (c: Ctx) => (publicCare(c) ? 400 : 1200); // in a public system you go private to skip the queue
const THERAPY = (c: Ctx) => (publicCare(c) ? 120 : 300);

/** It had passed before the appointment. */
const CLINIC_OK: Pair[] = [
  ['You walked out of the clinic lighter than you walked in.', 'Klinikten girdiğinden daha hafif çıktın.'],
  ['The doctor found nothing left to treat and sent you home with a smile and a leaflet.', 'Doktor tedavi edecek bir şey bulamadı; seni bir gülümseme ve bir broşürle eve yolladı.'],
  ['By the time your turn came, it had already gone. You read a whole magazine in the waiting room anyway.', 'Sıra sana geldiğinde çoktan geçmişti. Yine de bekleme salonunda koca bir dergi okudun.'],
  ['"Your body sorted it out by itself," said the doctor. You felt oddly proud of your body.', '"Vücudun kendi hâlletmiş" dedi doktor. Vücudunla tuhaf bir şekilde gurur duydun.'],
];

function treatmentChoices(): ChoiceDef[] {
  return [
    // nothing left to treat (it passed before the appointment)
    {
      id: 'ok',
      hidden: (c) => !!condOf(c),
      label: (c) => c.t('Good news', 'İyi haber'),
      resolve: (c) => {
        c.h.stat('happiness', 2);
        return rotate(c, 'hl.treat.ok', CLINIC_OK, c.s.year);
      },
      tone: 'good',
    },
    // ---- the body
    {
      id: 'gp',
      hidden: (c) => !isBody(c),
      label: (c) => c.t('See your doctor', 'Doktoruna git'),
      ...priced(GP, true),
      resolve: (c) => {
        payFor(c, wage(c, GP(c)));
        const d = condOf(c)!;
        if (!c.rng.chance(d.cure)) return rotateWith(c, 'hl.treat.gp_no', TL.GP_NOT_YET, { n: d.name[0], T: cap(d.name[1]) }, c.s.year);
        const cleared = improve(c);
        c.h.stat('health', 4);
        const nm = { n: d.name[0].replace(/^(a|an) /, ''), T: cap(d.name[1]) };
        if (cleared) return rotateWith(c, 'hl.treat.gp_ok', TL.GP_CLEARED, nm, c.s.year);
        return rotateWith(c, 'hl.treat.gp_chronic', TL.GP_CHRONIC, nm, c.s.year);
      },
      tone: 'good',
    },
    {
      id: 'specialist',
      hidden: (c) => !isBody(c),
      label: (c) => (publicCare(c) ? c.t('Go private, see a specialist', 'Özel hastanede uzmana git') : c.t('See a specialist', 'Uzmana git')),
      ...priced(SPECIALIST),
      resolve: (c) => {
        payFor(c, wage(c, SPECIALIST(c)));
        const d = condOf(c)!;
        if (!c.rng.chance(Math.min(0.97, d.cure + 0.15))) return rotate(c, 'hl.treat.spec_no', TL.SPEC_FAIL, c.s.year);
        const cleared = improve(c);
        if (!cleared && d.kind === 'chronic') {
          const x = conds(c.p).find((k) => k.id === d.id);
          if (x) x.level = 1;
        }
        c.h.stat('health', 6);
        return cleared
          ? rotate(c, 'hl.treat.spec_ok', TL.SPEC_CLEARED, c.s.year)
          : rotateWith(c, 'hl.treat.spec_chronic', TL.SPEC_CHRONIC, { n: d.name[0], T: cap(d.name[1]) }, c.s.year);
      },
      tone: 'good',
    },
    {
      id: 'home',
      hidden: (c) => !isBody(c),
      label: (c) => c.t('Home remedies', 'Evde kendi usulünce'),
      badge: 'Free',
      resolve: (c) => {
        const d = condOf(c)!;
        if (d.kind === 'acute') {
          if (c.rng.chance(0.3)) {
            improve(c);
            return rotate(c, 'hl.treat.home_ok', TL.HOME_OK, c.s.year);
          }
          return rotate(c, 'hl.treat.home_no', TL.HOME_NO, c.s.year);
        }
        c.h.stat('happiness', 1);
        return rotateWith(c, 'hl_remedy', REMEDY_NOTHING, { C: [cap(d.name[0], 'en'), cap(d.name[1])] }, c.s.year);
      },
    },
    {
      id: 'ignore',
      hidden: (c) => !isBody(c),
      // playtest round 3 (Y5): ignoring a chronic condition makes it worse, so the label says so before the choice
      label: (c) => (condOf(c)?.kind === 'chronic' ? c.t('Ignore it (it may get worse)', 'Boş ver (kötüleşebilir)') : c.t('Ignore it', 'Boş ver')),
      resolve: (c) => {
        const d = condOf(c)!;
        if (d.kind === 'chronic') {
          worsen(c);
          return rotateWith(c, 'hl_ignored', IGNORED_GREW, undefined, c.s.year);
        }
        c.h.stat('happiness', 1);
        return rotate(c, 'hl.treat.ignore', TL.IGNORE_ACUTE, c.s.year);
      },
      tone: 'bad',
    },
    // ---- the mind
    {
      id: 'therapy',
      hidden: (c) => !isMind(c),
      label: (c) => c.t('See a therapist', 'Bir terapiste git'),
      ...priced(THERAPY),
      resolve: (c) => {
        payFor(c, wage(c, THERAPY(c)));
        c.h.stat('happiness', 4);
        const d = condOf(c)!;
        if (!c.rng.chance(d.cure)) return rotate(c, 'hl.treat.therapy_no', TL.THERAPY_SLOW, c.s.year);
        const cleared = improve(c);
        return cleared
          ? rotate(c, 'hl.treat.therapy_ok', TL.THERAPY_CLEARED, c.s.year)
          : rotate(c, 'hl.treat.therapy_part', TL.THERAPY_PART, c.s.year);
      },
      tone: 'good',
    },
    {
      id: 'meds',
      hidden: (c) => !isMind(c),
      label: (c) => c.t('Talk to your doctor about medication', 'Doktorunla ilaç seçeneğini konuş'),
      ...priced(GP),
      resolve: (c) => {
        payFor(c, wage(c, GP(c)));
        const d = condOf(c)!;
        if (!c.rng.chance(Math.max(0.3, d.cure - 0.1))) return rotate(c, 'hl.treat.meds_no', TL.MEDS_FAIL, c.s.year);
        improve(c);
        c.h.stat('happiness', 3);
        return rotate(c, 'hl.treat.meds_ok', TL.MEDS_OK, c.s.year);
      },
    },
    {
      id: 'talk',
      hidden: (c) => !isMind(c),
      label: (c) => c.t('Talk to someone close', 'Yakın birine aç'),
      badge: 'Free',
      resolve: (c) => {
        c.h.stat('happiness', 3);
        if (c.rng.chance(0.25)) {
          improve(c);
          return rotate(c, 'hl.treat.talk_ok', TL.TALK_OK, c.s.year);
        }
        return rotate(c, 'hl.treat.talk', TL.TALK_SOFT, c.s.year);
      },
      tone: 'good',
    },
    {
      id: 'push',
      hidden: (c) => !isMind(c),
      label: (c) => c.t('Push it down and carry on', 'İçine at, devam et'),
      resolve: (c) => {
        worsen(c);
        c.h.stat('happiness', -2);
        return rotate(c, 'hl.treat.push', TL.PUSH_ON, c.s.year);
      },
      tone: 'bad',
    },
  ];
}

const treatText = (c: Ctx) => {
  if (!condOf(c)) return c.t('You feel fine, actually. Nothing to treat.', 'Aslında iyisin. Tedavi edilecek bir şey yok.');
  const lv = levelOf(c);
  const sev = lv >= 3 ? c.t(' It has become severe.', ' Ağır bir hâl aldı.') : lv === 2 ? c.t(' It is getting worse.', ' Kötüleşiyor.') : '';
  return isMind(c)
    ? c.t(`You are living with ${nameOf(c)}.${sev} What do you want to do about it?`, `${cap(nameOf(c))} ile yaşıyorsun.${sev} Bu konuda ne yapmak istersin?`)
    : c.t(`You are dealing with ${nameOf(c)}.${sev} How do you want to treat it?`, `${cap(nameOf(c))} ile uğraşıyorsun.${sev} Nasıl tedavi etmek istersin?`);
};

/** What a diet felt like; a life picks a diet every few years, so each has a few lines (friend feedback, 2026-12-10). */
const DIET_LINES: Record<'med' | 'lowsugar' | 'veg' | 'crash' | 'stop', Pair[]> = {
  med: [
    ['Olive oil on everything. You feel lighter.', 'Her şeye zeytinyağı. Kendini daha hafif hissediyorsun.'],
    ['Grilled fish, a mountain of salad and bread you dip in oil. This does not feel like a diet at all.', 'Izgara balık, bir dağ salata ve zeytinyağına bandırdığın ekmek. Bu hiç diyet gibi gelmiyor.'],
    ['You learned to cook six vegetables you used to walk past at the market. Two of them are now favourites.', 'Pazarda yanından geçip gittiğin altı sebzeyi pişirmeyi öğrendin. İkisi artık favorin.'],
    ['Lemon, garlic and herbs instead of sauces from a jar. Your kitchen smells like a holiday.', 'Kavanoz soslar yerine limon, sarımsak ve otlar. Mutfağın tatil gibi kokuyor.'],
    ['A summer of tomatoes, bread and cheese on the balcony. Your doctor approved; so did you.', 'Balkonda domates, ekmek ve peynirle geçen bir yaz. Doktorun onayladı; sen de.'],
    ['You swapped butter for olive oil and found you did not miss it at all.', 'Tereyağını zeytinyağıyla değiştirdin ve hiç özlemediğini fark ettin.'],
  ],
  lowsugar: [
    ['Three grumpy weeks, then you stopped missing it. Mostly.', 'Üç huysuz hafta, sonra özlemeyi bıraktın. Çoğunlukla.'],
    ['You read the labels in the supermarket and put back half your basket. Sugar is in everything, even the bread.', 'Markette etiketleri okudun ve sepetin yarısını geri koydun. Şeker her şeyde var, ekmekte bile.'],
    ['Tea without sugar tasted like punishment for a month. Now sweet tea tastes like syrup.', 'Şekersiz çay bir ay boyunca ceza gibi geldi. Şimdi şekerli çay şurup gibi geliyor.'],
    ['You found you were not hungry at four o\'clock anymore. The biscuit tin gathers dust.', 'Saat dörtte artık acıkmadığını fark ettin. Bisküvi kutusu toz tutuyor.'],
    ['You learned to love fruit as dessert. A peach can be a whole event.', 'Tatlı olarak meyveyi sevmeyi öğrendin. Bir şeftali başlı başına bir olay olabiliyor.'],
    ['Coffee without sugar at last. Your colleagues call it brave.', 'Sonunda şekersiz kahve. İş arkadaşların buna cesaret diyor.'],
  ],
  veg: [
    ['Lentils, beans and a new respect for aubergines.', 'Mercimek, fasulye ve patlıcana yeni bir saygı.'],
    ['Your family asked what you would eat at the next big dinner. You brought your own dish and they ate all of it.', 'Ailen büyük sofrada ne yiyeceğini sordu. Kendi yemeğini getirdin, hepsini onlar yedi.'],
    ['Chickpeas in every form. You did not know there were this many forms.', 'Her biçimde nohut. Bu kadar çok biçimi olduğunu bilmiyordun.'],
    ['You missed meat for exactly two weeks, then found a stuffed pepper recipe that changed your life.', 'Eti tam iki hafta özledin; sonra hayatını değiştiren bir biber dolması tarifi buldun.'],
    ['You cooked a vegetable stew so good that the meat-lovers in the family asked for the recipe.', 'Öyle güzel bir sebze yahnisi yaptın ki ailenin et sevenleri tarifini istedi.'],
    ['Your fridge is now mostly green. You feel virtuous and slightly confused about tofu.', 'Buzdolabın artık çoğunlukla yeşil. Kendini erdemli ve tofu konusunda biraz kafası karışık hissediyorsun.'],
  ],
  crash: [
    ['You lost weight, patience and two friendships.', 'Kilo verdin; sabrını ve iki arkadaşlığını da.'],
    ['Soup for breakfast, soup for lunch, a dream about bread at night. The scale moved. So did your temper.', 'Kahvaltıda çorba, öğlen çorba, gece rüyanda ekmek. Tartı oynadı. Sinirlerin de.'],
    ['Two weeks of shakes. You look sharper and feel like a phone on two percent battery.', 'İki hafta boyunca shake. Daha keskin görünüyorsun ama yüzde iki şarjı kalmış bir telefon gibi hissediyorsun.'],
    ['You skipped dinner for a month. The weight came off, and every evening was ten hours long.', 'Bir ay akşam yemeğini atladın. Kilolar gitti; her akşam on saat sürdü.'],
    ['Lemon water and willpower for three weeks. The willpower ran out first.', 'Üç hafta limonlu su ve irade. Önce irade bitti.'],
    ['You lost the weight fast and found it again almost as fast.', 'Kiloları hızla verdin ve neredeyse aynı hızla geri buldun.'],
  ],
  stop: [
    ['You ate a whole pastry standing up in the bakery.', 'Fırında ayakta koca bir poğaçayı yedin.'],
    ['You stopped counting. Dinner tasted like dinner again.', 'Saymayı bıraktın. Akşam yemeği yeniden akşam yemeği tadında.'],
    ['The diet ended at a wedding, with a second plate of rice and no regrets.', 'Diyet bir düğünde, ikinci tabak pilavla ve hiç pişmanlık duymadan bitti.'],
    ['You had cake at a birthday and then a second slice to be polite. The diet was over by the candles.', 'Bir doğum gününde pasta yedin, sonra nezaketen ikinci dilimi de. Diyet mumlarla birlikte bitti.'],
    ['You went back to your old breakfast and felt like you had come home.', 'Eski kahvaltına döndün ve eve gelmiş gibi hissettin.'],
    ['The diet ended quietly, one biscuit at a time.', 'Diyet sessizce, bisküvi bisküvi bitti.'],
    ['You decided life was too short to weigh rice. You still eat a lot of salad, by choice.', 'Hayatın pilav tartmak için fazla kısa olduğuna karar verdin. Yine de bolca salata yiyorsun; kendi isteğinle.'],
  ],
};

const core: EventDef[] = [
  {
    id: 'hl.diagnosis',
    category: 'health',
    noRewind: true,
    // not a scheduled slot (those belong to life stages, court dates and nudges): while a new condition waits for its
    // name, this all but wins the year's random draw
    weight: () => 3000,
    cooldown: 0,
    maxPerLife: 99,
    when: (c) => !!peekHealth(c.p)?.pending,
    inJail: true,
    setup: (c) => {
      const h = healthOf(c.p);
      // the slot can be pushed to next year by a death in the family, and the condition can pass in between
      const id = h.pending && h.conds.some((x) => x.id === h.pending) ? h.pending : (worst(c.p)?.id ?? '');
      c.vars.cond = id;
      h.pending = undefined;
    },
    // playtest round 3 (#18): the most repeated title of all; now one per kind of news
    title: (c) =>
      !condOf(c)
        ? c.t('The tests came back.', 'Tahliller geldi.')
        : isMind(c)
          ? c.t('It has a name.', 'Bunun bir adı var.')
          : condOf(c)?.kind === 'chronic'
            ? c.t('A diagnosis to live with.', 'Birlikte yaşanacak bir teşhis.')
            : c.t('The doctor has a name for it.', 'Doktor buna bir isim koydu.'),
    text: (c) =>
      !condOf(c)
        ? c.t('The tests came back. Whatever it was, it has already gone.', 'Tahliller geldi. Her neyse, çoktan geçip gitmiş.')
        : isMind(c)
        ? c.t(`What you have been feeling has a name: ${nameOf(c)}. It is common, it is real, and it can get better.`, `Hissettiğin şeyin bir adı var: ${nameOf(c)}. Yaygın, gerçek ve iyileşebilir.`)
        : condOf(c)?.kind === 'chronic'
          ? c.t(`It is ${nameOf(c)}. It will not go away, but it can be kept in check.`, `Teşhis: ${nameOf(c)}. Geçip gitmeyecek ama kontrol altında tutulabilir.`)
          : c.t(`It is ${nameOf(c)}. It should pass, faster with the right care.`, `Teşhis: ${nameOf(c)}. Geçecek; doğru bakımla daha çabuk.`),
    choices: treatmentChoices(),
  },
  {
    id: 'hl.treat',
    category: 'health',
    scheduled: true,
    inJail: true,
    setup: (c) => {
      c.vars.cond = worst(c.p)?.id ?? '';
    },
    title: (c) => c.t('Taking care of yourself.', 'Kendine bakma vakti.'),
    text: treatText,
    choices: treatmentChoices(),
  },
  {
    id: 'hl.er',
    category: 'health',
    weight: () => 2000,
    cooldown: 3,
    maxPerLife: 99,
    when: (c) => {
      const h = peekHealth(c.p);
      if (!h || c.p.stats.health >= 35 || (h.er !== undefined && c.s.year - h.er < 3)) return false;
      return h.conds.some((x) => x.level >= 3 && condDef(x.id)?.kind !== 'mind');
    },
    inJail: true,
    setup: (c) => {
      const x = [...conds(c.p)].filter((k) => condDef(k.id)?.kind !== 'mind').sort((a, b) => b.level - a.level)[0];
      c.vars.cond = x?.id ?? '';
      healthOf(c.p).er = c.s.year;
    },
    title: (c) => c.t('A bad night.', 'Kötü bir gece.'),
    text: (c) => c.t(`${cap(nameOf(c), 'en')} took a sharp turn in the night. You can barely stand.`, `${cap(nameOf(c))} gece birden kötüleşti. Ayakta zor duruyorsun.`),
    choices: [
      {
        id: 'er',
        label: (c) => c.t('Go to the emergency room', 'Acile git'),
        resolve: (c) => {
          // never blocked by money: the bill comes later, and it can push you into debt
          payFor(c, wage(c, publicCare(c) ? 60 : 3000));
          c.h.stat('health', 12);
          if (conds(c.p).some((k) => k.id === c.vars.cond)) shiftCond(c.p, String(c.vars.cond), -1, c.s.year);
          return publicCare(c)
            ? c.t('Four hours in a plastic chair, then quick, kind hands. You went home steadier.', 'Plastik bir sandalyede dört saat, sonra hızlı ve şefkatli eller. Eve daha sağlam döndün.')
            : c.t('Quick, kind hands and, a month later, a bill with a comma in it.', 'Hızlı ve şefkatli eller; bir ay sonra da içinde virgül olan bir fatura.');
        },
        tone: 'good',
      },
      {
        id: 'wait',
        label: (c) => c.t('Wait for the morning', 'Sabahı bekle'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('health', 2);
            return c.t('A long night. By morning it had eased, a little.', 'Uzun bir geceydi. Sabaha doğru biraz hafifledi.');
          }
          c.h.stat('health', -8);
          return c.t('By morning it was worse. You should have gone.', 'Sabaha kötüleşmişti. Gitmeliydin.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'hl.diet',
    category: 'health',
    scheduled: true,
    title: (c) => c.t('Time to change how you eat?', 'Beslenmeni değiştirme vakti mi?'),
    text: (c) => {
      const d = peekHealth(c.p)?.diet;
      return d
        ? c.t('You have been on a diet for a while. Keep going, switch, or stop?', 'Bir süredir diyettesin. Devam mı, değişiklik mi, bırakmak mı?')
        : c.t('Everyone has a theory. Your fridge has a sad lettuce in it.', 'Herkesin bir teorisi var. Buzdolabında da üzgün bir marul.');
    },
    choices: [
      dietChoice('med', ['Mediterranean: olive oil, greens, fish', 'Akdeniz usulü: zeytinyağı, sebze, balık'], DIET_LINES.med),
      dietChoice('lowsugar', ['Cut the sugar', 'Şekeri kes'], DIET_LINES.lowsugar),
      dietChoice('veg', ['Go vegetarian', 'Vejetaryen ol'], DIET_LINES.veg),
      dietChoice('crash', ['A crash diet', 'Şok diyet'], DIET_LINES.crash),
      {
        id: 'stop',
        hidden: (c) => !peekHealth(c.p)?.diet,
        label: (c) => c.t('Stop dieting', 'Diyeti bırak'),
        resolve: (c) => {
          healthOf(c.p).diet = undefined;
          c.h.stat('happiness', 3);
          return rotate(c, 'hl.diet.stop', DIET_LINES.stop, c.s.year);
        },
      },
    ],
  },
];

function dietChoice(id: string, label: [string, string], lines: Pair[]): ChoiceDef {
  return {
    id,
    hidden: (c) => peekHealth(c.p)?.diet === id,
    label: (c) => c.t(...label),
    resolve: (c) => {
      const h = healthOf(c.p);
      h.diet = id;
      h.dietSince = c.s.year;
      if (id === 'crash') {
        c.h.stat('looks', 3);
        c.h.stat('happiness', -3);
      } else {
        c.h.stat('health', 2);
      }
      return rotate(c, `hl.diet.${id}`, lines, c.s.year);
    },
  };
}

/** The diet's yearly effect: a sensible one keeps you well, a crash diet takes as much as it gives. No rng. */
export function dietYear(c: Ctx): void {
  const d = peekHealth(c.p)?.diet;
  if (!d) return;
  if (d === 'crash') {
    c.h.stat('health', -2);
    c.h.stat('happiness', -1);
    c.h.stat('looks', 1);
  } else c.h.stat('health', 1);
}

// ---------------------------------------------------------------- living with it: one moment per condition

const LIVE: EventDef[] = CONDITIONS.map((d) =>
  quickEvent({
    id: `hl.live_${d.id}`,
    category: 'health',
    ages: [d.ages[0], 100],
    cooldown: 5,
    weight: 10,
    when: (c) => hasCond(c.p, d.id),
    title: d.live.title,
    text: d.live.text,
    options: d.live.options.map((o) => ({
      id: o.id,
      label: o.label,
      stats: o.stats,
      usd: o.usd,
      tone: o.level === -1 ? 'good' : o.level === 1 ? 'bad' : undefined,
      apply: o.level ? (c) => void shiftCond(c.p, d.id, d.kind === 'acute' && o.level === -1 ? -9 : o.level!, c.s.year) : undefined,
      result: o.result,
    })),
  }),
);

// ---------------------------------------------------------------- around care

const chronicOrMind = (c: Ctx) => hasKind(c.p, 'chronic') || hasKind(c.p, 'mind');
const employed = (c: Ctx) => !!c.p.jobId && !c.p.retired;
const manageWorst = (c: Ctx) => {
  const x = conds(c.p).filter((k) => condDef(k.id)?.kind === 'chronic').sort((a, b) => b.level - a.level)[0];
  if (x) x.managed = true;
};
const easeWorst = (c: Ctx) => {
  const x = worst(c.p);
  if (x) shiftCond(c.p, x.id, condDef(x.id)?.kind === 'acute' ? -9 : -1, c.s.year);
};

const CARE: QuickEvent[] = [
  {
    id: 'hl.second_opinion', category: 'health', ages: [18, 95], cooldown: 8, when: (c) => hasKind(c.p, 'chronic'),
    title: ['A second opinion?', 'İkinci bir görüş?'],
    text: ['A friend swears by a doctor across town who "actually listens".', 'Bir arkadaşın, şehrin öbür ucunda "gerçekten dinleyen" bir doktora yemin ediyor.'],
    options: [
      { id: 'go', label: ['Make the appointment', 'Randevu al'], usd: -200, stats: { happiness: 2 }, apply: manageWorst, result: ['They did actually listen, and changed one small thing that mattered.', 'Gerçekten dinledi ve önemli olan küçük bir şeyi değiştirdi.'] },
      { id: 'stay', label: ['Stick with your doctor', 'Kendi doktorunla devam et'], result: ['Better the doctor you know.', 'Bildiğin doktor, bilmediğin doktordan iyidir.'] },
    ],
  },
  {
    id: 'hl.support_group', category: 'health', ages: [16, 95], once: true, when: chronicOrMind,
    title: ['A support group meets on Thursdays.', 'Perşembe günleri bir destek grubu toplanıyor.'],
    text: ['Folding chairs, weak coffee and people who get it.', 'Katlanır sandalyeler, açık bir kahve ve seni anlayan insanlar.'],
    options: [
      { id: 'join', label: ['Go along', 'Git'], stats: { happiness: 5 }, result: ['You laughed more than you expected, and once, nearly cried. You went back.', 'Beklediğinden çok güldün, bir keresinde de az kalsın ağlıyordun. Yine gittin.'] },
      { id: 'skip', label: ['Not your thing', 'Sana göre değil'], result: ['You read their newsletter instead. It was oddly comforting.', 'Onun yerine bültenlerini okudun. Garip bir şekilde iyi geldi.'] },
    ],
  },
  {
    id: 'hl.pharmacy_mixup', category: 'health', ages: [16, 95], once: true, when: (c) => hasAny(c.p),
    title: ['These pills look different.', 'Bu haplar farklı görünüyor.'],
    text: ['Your usual tablets were white. These are a cheerful pink.', 'Her zamanki tabletlerin beyazdı. Bunlar neşeli bir pembe.'],
    options: [
      { id: 'check', label: ['Go back and ask', 'Geri dönüp sor'], stats: { smarts: 2 }, result: ['They had given you someone else\'s. The pharmacist turned the same pink.', 'Sana başkasının ilacını vermişler. Eczacı da aynı pembeye döndü.'] },
      { id: 'take', label: ['Take them anyway', 'Yine de iç'], stats: { health: -4 }, result: ['A very strange afternoon. Always ask.', 'Çok tuhaf bir öğleden sonra. Her zaman sor.'] },
    ],
  },
  {
    id: 'hl.waiting_list', category: 'health', ages: [18, 95], cooldown: 8,
    when: (c) => publicCare(c) && conds(c.p).some((k) => k.level >= 2 && condDef(k.id)?.kind !== 'mind'),
    title: ['The waiting list is long.', 'Bekleme listesi çok uzun.'],
    text: ['The public appointment is in five months. A private clinic can see you on Monday.', 'Devlet hastanesindeki randevu beş ay sonra. Özel bir klinik seni pazartesi görebilir.'],
    options: [
      { id: 'wait', label: ['Wait your turn', 'Sıranı bekle'], stats: { happiness: -2 }, result: ['Five months of patience. The care, when it came, was good.', 'Beş ay sabır. Sıra gelince bakım iyiydi.'] },
      { id: 'private', label: ['Pay for Monday', 'Pazartesi için öde'], usd: -800, stats: { health: 3 }, apply: easeWorst, result: ['Monday it was. Your bank account flinched.', 'Pazartesi oldu. Banka hesabın irkildi.'] },
    ],
  },
  {
    id: 'hl.step_app', category: 'health', ages: [16, 80], once: true,
    title: ['The step-count challenge.', 'Adım sayma yarışması.'],
    text: ['Your group chat has started a step competition. The leaderboard is public.', 'Grup sohbetinde adım yarışması başladı. Sıralama herkese açık.'],
    options: [
      { id: 'walk', label: ['Walk everywhere', 'Her yere yürü'], stats: { health: 3, happiness: 2 }, result: ['You came second and found three new bakeries.', 'İkinci oldun ve üç yeni fırın keşfettin.'] },
      { id: 'shake', label: ['Shake the phone in bed', 'Yatakta telefonu salla'], stats: { happiness: 3 }, result: ['You won with ninety thousand steps on a Tuesday. Nobody believes you.', 'Bir salı günü doksan bin adımla kazandın. Kimse inanmıyor.'] },
      { id: 'mute', label: ['Mute the chat', 'Sohbeti sessize al'], result: ['Peace and quiet. No steps.', 'Huzur ve sükûn. Adım yok.'] },
    ],
  },
  {
    id: 'hl.sick_day', category: 'health', ages: [18, 70], cooldown: 6, when: (c) => employed(c) && hasAny(c.p),
    title: ['Call in sick?', 'Rapor mu alsan?'],
    text: ['You feel terrible, and today of all days they are counting on you at work.', 'Berbat hissediyorsun; üstelik bugün işte herkes sana güveniyor.'],
    options: [
      { id: 'stay', label: ['Stay in bed', 'Yatakta kal'], stats: { health: 3 }, result: ['The day went on without you. It was fine. It is always fine.', 'Gün sensiz de geçti. Sorun olmadı. Hiç olmaz zaten.'] },
      { id: 'go', label: ['Go in anyway', 'Yine de git'], stats: { health: -3, happiness: -1 }, result: ['You got through the day and gave half your workplace your cold.', 'Günü çıkardın ve iş yerinin yarısına soğuk algınlığını bulaştırdın.'] },
    ],
  },
  {
    id: 'hl.miracle_cure', category: 'health', ages: [12, 95], cooldown: 10, when: (c) => hasAny(c.p),
    title: ['A relative has a miracle cure.', 'Bir akrabanın mucize bir tarifi var.'],
    text: ['It involves onions, a sock and the full moon. They are very sure.', 'İçinde soğan, bir çorap ve dolunay var. Çok eminler.'],
    options: [
      { id: 'try', label: ['Try it, to be polite', 'Kibarlık olsun diye dene'], stats: { happiness: 2 }, result: ['Your room smelled of onions for a week. They were delighted.', 'Odan bir hafta soğan koktu. Onlar çok mutlu oldu.'] },
      { id: 'thank', label: ['Thank them and do not', 'Teşekkür et ama yapma'], result: ['They will ask about it at every family dinner, forever.', 'Her aile yemeğinde bunu soracaklar, sonsuza dek.'] },
    ],
  },
  {
    id: 'hl.clean_bill', category: 'health', ages: [40, 95], cooldown: 10, when: (c) => !hasAny(c.p) && c.p.stats.health >= 60,
    title: ['All clear.', 'Her şey yolunda.'],
    text: ['Your blood tests came back without a single bold number.', 'Kan tahlillerin tek bir kalın harfli sayı olmadan geldi.'],
    options: [
      { id: 'celebrate', label: ['Celebrate with a walk', 'Bir yürüyüşle kutla'], stats: { happiness: 4, health: 1 }, result: ['A long walk, smug the whole way.', 'Uzun bir yürüyüş, yol boyunca kendinden memnun.'] },
      { id: 'cake', label: ['Celebrate with cake', 'Pastayla kutla'], stats: { happiness: 5, health: -1 }, result: ['The irony was delicious.', 'İroni çok lezzetliydi.'] },
    ],
  },
  {
    id: 'hl.insurance_letter', category: 'money', ages: [22, 70], cooldown: 8, when: (c) => c.p.countryId === 'us' && hasAny(c.p),
    title: ['Your health insurance went up.', 'Sağlık sigortana zam geldi.'],
    text: ['A letter, three pages, one number that matters.', 'Üç sayfalık bir mektup ve önemli olan tek bir sayı.'],
    options: [
      { id: 'pay', label: ['Pay it', 'Öde'], usd: -600, result: ['Paid. You looked at the number for a long time.', 'Ödendi. O sayıya uzun uzun baktın.'] },
      { id: 'shop', label: ['Shop around', 'Başka teklif ara'], usd: -300, stats: { smarts: 2, happiness: -1 }, result: ['Four hours on hold, and a slightly better plan.', 'Hatta dört saat bekleme ve biraz daha iyi bir plan.'] },
      { id: 'drop', label: ['Drop to a cheaper plan', 'Daha ucuz plana geç'], stats: { happiness: -2 }, result: ['Cheaper, with a lot of small print you hope you never need.', 'Daha ucuz; asla ihtiyaç duymamayı umduğun bir sürü dipnotla.'] },
    ],
  },
  {
    id: 'hl.flare_up', category: 'health', ages: [18, 95], cooldown: 8, light: true, when: (c) => hasKind(c.p, 'chronic'),
    title: ['A flare-up, today of all days.', 'Bir alevlenme; hem de bugün.'],
    text: ['It is your best friend\'s wedding, and your body has chosen violence.', 'En yakın arkadaşının düğünü ve bedenin savaş ilan etti.'],
    options: [
      { id: 'go', label: ['Go, carefully', 'Dikkatlice git'], stats: { happiness: 4, health: -2 }, result: ['You sat out the dancing and gave the best speech of the night.', 'Dansları oturarak geçirdin ve gecenin en iyi konuşmasını yaptın.'] },
      { id: 'stay', label: ['Stay home and watch the live stream', 'Evde kalıp canlı yayını izle'], stats: { happiness: -3, health: 2 }, result: ['They waved at the camera for you. It helped a little.', 'Kameraya senin için el salladılar. Biraz iyi geldi.'] },
    ],
  },
  {
    id: 'hl.recovered', category: 'health', ages: [6, 100], cooldown: 6,
    when: (c) => {
      const h = peekHealth(c.p);
      return !!h?.overYear && c.s.year - h.overYear <= 2 && c.s.year - h.overYear >= 0 && (h.over?.length ?? 0) > 0;
    },
    title: ['Feeling like yourself again.', 'Yeniden kendin gibisin.'],
    text: ['It has been a while since you last thought about being ill.', 'Hasta olmayı düşünmeyeli epey oldu.'],
    options: [
      { id: 'thank', label: ['Thank the people who helped', 'Yardım edenlere teşekkür et'], stats: { happiness: 4 }, result: ['A box of chocolates for the nurses, a long dinner for the family.', 'Hemşirelere bir kutu çikolata, ailene uzun bir akşam yemeği.'] },
      { id: 'plan', label: ['Plan something you put off', 'Ertelediğin bir şeyi planla'], stats: { happiness: 5 }, result: ['You booked it before you could talk yourself out of it.', 'Kendini vazgeçirmeye fırsat bulmadan rezervasyonu yaptın.'] },
    ],
  },
  {
    id: 'hl.diet_temptation', category: 'health', ages: [14, 95], cooldown: 4, when: (c) => !!peekHealth(c.p)?.diet,
    title: ['There is cake in the kitchen.', 'Mutfakta pasta var.'],
    text: ['Someone\'s birthday. Someone you barely know. It is a very good cake.', 'Birinin doğum günü. Neredeyse tanımadığın biri. Çok güzel bir pasta.'],
    options: [
      { id: 'resist', label: ['Resist', 'Direnç göster'], stats: { health: 1, happiness: -1 }, result: ['You ate an apple at the cake. Iconic.', 'Pastaya bakarak elma yedin. Efsane.'] },
      { id: 'slice', label: ['One slice', 'Bir dilim'], stats: { happiness: 3 }, result: ['One slice. Fine. Two. Nobody saw.', 'Bir dilim. Tamam, iki. Kimse görmedi.'] },
      { id: 'quit', label: ['Give up the diet', 'Diyeti bırak'], stats: { happiness: 4 }, apply: (c) => void (healthOf(c.p).diet = undefined), result: ['You took the last slice home. Freedom.', 'Son dilimi eve götürdün. Özgürlük.'] },
    ],
  },
  {
    id: 'hl.blood_drive', category: 'health', ages: [18, 65], cooldown: 8, when: (c) => !conds(c.p).some((k) => k.level >= 2),
    title: ['A blood drive on your street.', 'Sokağında kan bağışı kampanyası.'],
    text: ['A bus with a red cross is parked outside. They have biscuits.', 'Kapının önüne kızılaylı bir otobüs park etmiş. Bisküvileri var.'],
    options: [
      { id: 'give', label: ['Donate', 'Bağış yap'], stats: { happiness: 4, health: -1 }, result: ['Half a litre lighter and very proud. The biscuits were excellent.', 'Yarım litre hafifledin ve çok gururlusun. Bisküviler harikaydı.'] },
      { id: 'skip', label: ['Not today', 'Bugün değil'], result: ['You walked past, feeling slightly watched by the biscuits.', 'Yanından geçtin; bisküviler seni izliyormuş gibi geldi.'] },
    ],
  },
];

// A living-with moment only opens while you have that condition, so it can carry real weight in a pool of thousands.
// The engine counts every non-base event double (so free events do not drown the paid packs); this pack is free, so
// its weights are written at half.
/**
 * Playtest round 2 (P1): health 0 had no consequence and no way back was offered. A worn-down body (health under 25)
 * now gets a wake-up call at most every 4 years, in the pack's free schedule slot (state.ts healthSchedule): two of
 * the three answers lift health a lot, so the passive player is given a real chance to recover before the frailty risk
 * (engine playerMortality) catches up. Each choice makes at most one rng draw.
 */
/** Brings the worst unmanaged chronic condition under control; returns its name, or '' when there was none. */
function manageWorstChronic(c: Ctx, all: boolean): string {
  const list = conds(c.p).filter((x) => condDef(x.id)?.kind === 'chronic' && !x.managed).sort((a, b) => b.level - a.level || a.since - b.since);
  if (!list.length) return '';
  for (const x of all ? list : list.slice(0, 1)) x.managed = true;
  return condName(c, list[0].id).replace(/^(a|an) /, '');
}
/** The chronic condition the notice is about, if any (no rng). */
const chronicBehind = (c: Ctx) => conds(c.p).filter((x) => condDef(x.id)?.kind === 'chronic' && !x.managed).sort((a, b) => b.level - a.level || a.since - b.since)[0];

/**
 * Playtest round 2 (P1): health 0 had no consequence and no way back was offered. A worn-down body (health under 25)
 * gets a wake-up call in the pack's free schedule slot (state.ts healthSchedule): two of the three answers lift health
 * a lot, so the passive player is given a real chance to recover before the frailty risk (engine playerMortality)
 * catches up. Playtest round 3 (P1): the two good answers also bring the chronic condition behind it under control
 * (an ignored diabetes kept pulling health back to 0 every four years), the text names that condition, and a repeat
 * reads as a repeat. Each choice makes at most one rng draw.
 */
const WAKE_HABITS: Pair[] = [
  ['Early nights, real food, a walk after dinner. It is boring, and it is working.', 'Erken yatmak, düzgün yemek, akşam yemeğinden sonra bir yürüyüş. Sıkıcı ama işe yarıyor.'],
  ['You swapped the lift for the stairs and the sofa for a walk. Hard for a month, then normal.', 'Asansörü merdivenle, kanepeyi yürüyüşle değiştirdin. Bir ay zor geldi, sonra alıştın.'],
  ['Water instead of the third coffee, vegetables on every plate, bed before midnight. Slowly, you came back.', 'Üçüncü kahve yerine su, her tabakta sebze, gece yarısından önce yatak. Yavaş yavaş kendine geldin.'],
  ['You wrote the new rules on the fridge and followed most of them. Most was enough.', 'Yeni kuralları buzdolabına yazdın ve çoğuna uydun. Çoğu yetti.'],
  ['A morning walk with a neighbour turned into a habit, and the habit turned into a friendship. Your body thanked you both.', 'Bir komşuyla sabah yürüyüşü alışkanlığa, alışkanlık da dostluğa dönüştü. Vücudun ikinize de teşekkür etti.'],
];
const WAKE_CARE: Pair[] = [
  ['Tests, a plan and a doctor who checks on you. Within a year you were climbing the stairs again.', 'Tahliller, bir plan ve seni takip eden bir doktor. Bir yıl içinde merdivenleri yeniden çıkıyordun.'],
  ['A day of tests and a doctor who took the results seriously. A few months later the tiredness lifted.', 'Bir gün süren tahliller ve sonuçları ciddiye alan bir doktor. Birkaç ay sonra yorgunluk geçti.'],
  ['The check-up found three small problems before they became big ones. You feel years younger.', 'Check-up üç küçük sorunu büyümeden yakaladı. Yıllarca gençleşmiş gibisin.'],
  ['New pills, a diet sheet and a check-up every three months. By the summer you were walking to work again.', 'Yeni haplar, bir diyet listesi ve üç ayda bir kontrol. Yaz geldiğinde işe yine yürüyerek gidiyordun.'],
  ['Your doctor drew you a little graph of where you were heading. It scared you into doing everything right.', 'Doktorun gittiğin yönü gösteren küçük bir grafik çizdi. Seni her şeyi doğru yapmaya korkutarak ikna etti.'],
];
const WAKE_IGNORE: Pair[] = [
  ['You ignored it. Your body made a note.', 'Boş verdin. Vücudun bunu bir kenara yazdı.'],
  ['You said you would start on Monday. Several Mondays have passed.', 'Pazartesi başlayacağını söyledin. Epey pazartesi geçti.'],
  ['You bought running shoes and that felt like enough for now.', 'Koşu ayakkabısı aldın ve şimdilik bu yeterli gibi geldi.'],
  ['You decided the doctor was exaggerating. The stairs did not agree.', 'Doktorun abarttığına karar verdin. Merdivenler aynı fikirde değildi.'],
  ['You were too busy this year. Your body is keeping count.', 'Bu yıl çok meşguldün. Vücudun hesabı tutuyor.'],
];

/** The warning comes back every few years of a neglected life: a new picture each time, and a repeat reads as one. */
const WAKE_TEXT: Pair[] = [
  ['You are tired all the time, stairs have become hard work, and your doctor said "seriously" three times.', 'Sürekli yorgunsun, merdiven çıkmak zor gelmeye başladı ve doktorun üç kez "ciddiyim" dedi.'],
  ['A short walk leaves you breathless, you wake up tired, and your doctor no longer smiles at your results.', 'Kısa bir yürüyüşte nefesin kesiliyor, sabahları yorgun kalkıyorsun ve doktorun sonuçlarına artık gülümseyerek bakmıyor.'],
  ['You fell asleep in the waiting room, and the doctor added that to the list. The list is getting long.', 'Bekleme odasında uyuyakaldın; doktor bunu da listeye ekledi. Liste uzuyor.'],
  ['Getting dressed now takes a pause in the middle. The doctor wants to talk about it, sitting down.', 'Giyinirken bile durup soluklanman gerekiyor. Doktorun bunu oturup konuşmak istiyor.'],
];
const WAKE_AGAIN: Pair[] = [
  ['Your body is warning you again.', 'Vücudun yine alarm veriyor.'],
  ['The same warning, louder this time.', 'Aynı uyarı, bu sefer daha yüksek sesle.'],
  ['The warning signs are back.', 'Uyarı işaretleri geri döndü.'],
  ['Your body is asking for help once more.', 'Vücudun yeniden yardım istiyor.'],
];

const WAKEUP: EventDef = {
  id: 'hl.wakeup',
  category: 'health',
  scheduled: true,
  inJail: true,
  setup: (c) => {
    c.vars.v = rotateIndex(c, 'hl.wakeup.text', WAKE_TEXT.length);
    // counted after setup: this is the second call or a later one
    if ((c.p.eventCount?.['hl.wakeup'] ?? 0) > 0) c.vars.again = rotateIndex(c, 'hl.wakeup.again', WAKE_AGAIN.length);
  },
  title: (c) =>
    c.vars.again !== undefined
      ? c.t(...WAKE_AGAIN[Number(c.vars.again)])
      : c.t('Your body is sending you a warning.', 'Vücudun sana bir uyarı gönderiyor.'),
  text: (c) => {
    const x = chronicBehind(c);
    const why = x
      ? c.t(` Most of it is ${condName(c, x.id)}, left untreated.`, ` Bunun çoğu, tedavi edilmeyen ${condName(c, x.id)} yüzünden.`)
      : '';
    return c.t(...WAKE_TEXT[Number(c.vars.v ?? 0)]) + why;
  },
  choices: [
    {
      id: 'habits',
      label: (c) => c.t('Change your habits, starting today', 'Bugünden başlayarak alışkanlıklarını değiştir'),
      resolve: (c) => {
        c.h.stat('health', 16);
        c.h.stat('happiness', -2);
        const name = manageWorstChronic(c, false);
        const base = rotate(c, 'hl.wakeup.habits', WAKE_HABITS, c.s.year);
        return name ? base + c.t(` Even the ${name} is under control now.`, ` ${cap(name)} bile artık kontrol altında.`) : base;
      },
      tone: 'good',
    },
    {
      id: 'care',
      label: (c) => c.t(`Get a full check-up (${c.h.fmt(wage(c, careUsd(c, 400)))})`, `Kapsamlı check-up yaptır (${c.h.fmt(wage(c, careUsd(c, 400)))})`),
      // never blocked by money: a minor's parents pay, and an adult may go into debt for it
      resolve: (c) => {
        payFor(c, wage(c, careUsd(c, 400)));
        c.h.stat('health', 22);
        healthOf(c.p).checkup = c.s.year;
        const name = manageWorstChronic(c, true);
        const base = rotate(c, 'hl.wakeup.care', WAKE_CARE, c.s.year);
        return name ? base + c.t(` The ${name} has a treatment plan now.`, ` ${cap(name)} için artık bir tedavi planı var.`) : base;
      },
      tone: 'good',
    },
    {
      id: 'ignore',
      label: (c) => c.t('Ignore it', 'Boş ver'),
      resolve: (c) => {
        c.h.stat('happiness', 1);
        return rotate(c, 'hl.wakeup.ignore', WAKE_IGNORE, c.s.year);
      },
      tone: 'bad',
    },
  ],
};

export const healthEvents: EventDef[] = [WAKEUP, ...core, ...fixedWeight(LIVE, 44), ...fixedWeight(CARE.map(quickEvent), 8)];

/** Capitalises the first letter; Turkish i takes a dot (İ) only in Turkish text. */
const cap = (s: string, lang: 'en' | 'tr' = 'tr') => (s ? (lang === 'tr' && s[0] === 'i' ? 'İ' : s[0].toUpperCase()) + s.slice(1) : s);
