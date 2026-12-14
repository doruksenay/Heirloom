import type { Ctx, EventDef } from '../types';
import { conditioning } from './fitness-state';
import { allParents, befriend, friendsOf, gamble, near, newAdult, newKid, nmc, opt, out, siblingsOf, tt } from './young-kit';

// Progress beats (Doruk + GPT, 2026-12-11, "deneyim tekrarı"): an activity done often enough opens a decision the
// player has not met before, instead of one more line. Pilot: the lemonade stand (summers 2 and 3) and the gym
// (four milestones by visits and age). No new mechanic: the counters live in p.ext (lemonade, gym, gymBeats), every
// beat opens once per life, and an activity opens at most one beat a year. Ids start with base.pg_ so
// scripts/experience-repeat-scan.ts counts them as progress-gated decisions.
// The beats are opened only by their activity (weight 0: the yearly draw never picks them), so the family history
// (dynasty.eventLives) still remembers them and the gym prefers a beat the family has not had yet.

/** Fitness pilot (2026-12-14): the contest is won on conditioning, less fatigue and injury, not on the health stat. */
export function contestOdds(c: Ctx): number {
  const k = conditioning(c.p, c.s.year);
  const x = 0.15 + (k.value - 30) / 60 - (k.overloaded ? 0.15 : 0) - (k.injured ? 0.25 : 0);
  return Math.max(0.1, Math.min(0.85, x));
}

const beat = { category: 'random' as const, weight: 0, once: true };

// ------------------------------------------------------------------ lemonade (ages 7–13, three summers)

/** The event a lemonade summer opens: none in the first summer, a price choice in the second, a partner or a rival in the third. */
export function lemonadeBeat(c: Ctx, summer: number): string | undefined {
  if (summer === 2) return 'base.pg_lemonade_price';
  if (summer === 3) return friendsOf(c).length || siblingsOf(c).length ? 'base.pg_lemonade_partner' : 'base.pg_lemonade_rival';
  return undefined;
}

/** A friend if there is one, otherwise a brother or sister, in vars.pt. */
function pickPartner(c: Ctx) {
  const list = friendsOf(c).length ? friendsOf(c) : siblingsOf(c);
  if (list.length) c.vars.pt = c.rng.pick(list).person.id;
}

const lemonadeEvents: EventDef[] = [
  {
    ...beat,
    id: 'base.pg_lemonade_price',
    minAge: 7,
    maxAge: 13,
    title: tt('Second summer, same corner', 'İkinci yaz, aynı köşe'),
    text: tt(
      'The stand is back and so are some of last year\'s customers. You could change something this time.',
      'Tezgâh yine kuruldu; geçen yılın müşterilerinden bazıları da geri geldi. Bu sefer bir şeyi değiştirebilirsin.',
    ),
    choices: [
      opt('ice', ['Add ice and raise the price', 'Buz ekle, fiyatı artır'], (c) =>
        gamble(
          c,
          0.6,
          (c) => out(c, { usd: 25, hap: 3 }, 'A hot summer: iced lemonade sold out every afternoon. Raising the price took nerve, and your money box got heavy.', 'Sıcak bir yaz: buzlu limonata her öğleden sonra kapış kapış gitti. Fiyatı artırmak cesaret istedi; kumbaran ağırlaştı.'),
          (c) => out(c, { usd: 4, hap: -2 }, 'A cool summer came, and nobody wanted the dear lemonade. The ice melted while you waited.', 'Serin bir yaz geldi; pahalı limonatayı kimse istemedi. Sen beklerken buzlar eridi.'),
        ),
      ),
      opt('cookies', ['Sell cookies too', 'Yanında kurabiye de sat'], (c) => {
        allParents(c, 3);
        return out(c, { usd: 12, hap: 2 }, 'The cookies went faster than the lemonade. Cleaning the kitchen was your job, but the afternoons baking at home were the best part.', 'Kurabiyeler limonatadan hızlı gitti. Mutfağı toplamak sana kaldı ama evde hamur yoğurduğunuz o öğleden sonralar işin en güzel yeriydi.');
      }),
      opt('same', ['Change nothing', 'Hiçbir şeyi değiştirme'], (c) =>
        out(c, { usd: 8, sma: 1 }, 'Same recipe, same price, same corner. You already have regulars: the same three neighbours every afternoon.', 'Aynı tarif, aynı fiyat, aynı köşe. Müdavimlerin bile oldu: her öğleden sonra aynı üç komşu.'),
      ),
    ],
  },
  {
    ...beat,
    id: 'base.pg_lemonade_partner',
    minAge: 7,
    maxAge: 13,
    setup: pickPartner,
    title: tt('A partner for the stand?', 'Tezgâha ortak mı?'),
    text: (c) =>
      c.t(
        `${nmc(c, 'pt')} wants in on the stand: ${nmc(c, 'pt')} will wash the cups, and the money is split down the middle.`,
        `${nmc(c, 'pt')} tezgâhına ortak olmak istiyor: bardakları o yıkayacak, kazanç yarı yarıya.`,
      ),
    choices: [
      opt('yes', ['Take them in', 'Ortak al'], (c) => {
        near(c, 'pt', 10);
        return out(c, { usd: 10, hap: 3 }, `The stand was twice as much fun with ${nmc(c, 'pt')}. Half the money, a whole summer of jokes.`, `${nmc(c, 'pt', 'wth')} tezgâh iki kat eğlenceliydi. Paranın yarısı gitti, yerine bütün bir yazın şakaları geldi.`);
      }),
      opt('hire', ['Not a partner: pay them to help', 'Ortak değil, harçlıkla yardımcı olsun'], (c) => {
        near(c, 'pt', -6);
        return out(c, { usd: 18, sma: 1 }, `${nmc(c, 'pt')} washed cups all summer for pocket money. More stayed in your box, and things between you cooled a little.`, `${nmc(c, 'pt')} bütün yaz harçlık karşılığı bardak yıkadı. Kasanda daha çok para kaldı; aranız biraz soğudu.`);
      }),
      opt('no', ['It is my stand', 'Tezgâh benim'], (c) => {
        near(c, 'pt', -3);
        return out(c, { usd: 14, hap: -1 }, `You said no. You ran the stand alone all summer; ${nmc(c, 'pt')} rode past on a bike and waved, but did not stop.`, `Hayır dedin. Bütün yaz tezgâhta tek başınaydın; ${nmc(c, 'pt')} bisikletle önünden geçerken el salladı ama durmadı.`);
      }),
    ],
  },
  {
    ...beat,
    id: 'base.pg_lemonade_rival',
    minAge: 7,
    maxAge: 13,
    setup: (c) => {
      newKid(c, 'rv', 2);
    },
    title: tt('A rival across the street', 'Karşı kaldırımda rakip'),
    text: (c) => c.t(`${nmc(c, 'rv')} opened a lemonade stand right across the street, and it is cheaper.`, `${nmc(c, 'rv')} tam karşı kaldırımda bir limonata tezgâhı açtı; üstelik daha ucuz.`),
    choices: [
      opt('cut', ['Cut your price', 'Fiyat kır'], (c) => out(c, { usd: 6, hap: 1 }, 'A price war on a quiet street. You won it, for very little money.', 'Sakin bir sokakta fiyat savaşı. Kazandın; çok az paraya.')),
      opt('sign', ['Paint a better sign', 'Daha güzel bir tabela yap'], (c) =>
        gamble(
          c,
          0.5,
          (c) => out(c, { usd: 16, hap: 3 }, 'Your new sign had a smiling lemon on it. The street chose the lemon.', 'Yeni tabelanda gülümseyen bir limon vardı. Sokak limonu seçti.'),
          (c) => out(c, { usd: 5, hap: -1 }, 'A lovely sign. The customers still crossed the street for the cheaper cup.', 'Çok güzel bir tabela. Müşteriler yine de ucuz bardak için karşıya geçti.'),
        ),
      ),
      opt('join', ['Join forces', 'Birleşelim'], (c) => {
        befriend(c, 'rv', 45);
        return out(c, { usd: 10, hap: 2 }, `You carried your table across the street. By August you and ${nmc(c, 'rv')} were friends and shared one big stand.`, `Masanı karşıya taşıdın. Ağustosa gelindiğinde ${nmc(c, 'rv')} ile arkadaş olmuştunuz ve tek büyük bir tezgâhı paylaşıyordunuz.`);
      }),
    ],
  },
];

// ------------------------------------------------------------------ gym (visits counted in p.ext.gym)

interface GymBeat {
  id: string;
  visits: number;
  ok: (c: Ctx) => boolean;
}
const GYM_BEATS: GymBeat[] = [
  { id: 'base.pg_gym_rethink', visits: 6, ok: (c) => c.age >= 55 },
  { id: 'base.pg_gym_mentor', visits: 18, ok: (c) => c.age >= 25 && c.age < 65 },
  { id: 'base.pg_gym_contest', visits: 10, ok: (c) => c.age >= 18 && c.age <= 50 && c.p.stats.health >= 50 },
  { id: 'base.pg_gym_buddy', visits: 4, ok: (c) => c.age >= 16 && c.age < 55 },
];

export const gymVisits = (c: Ctx) => Number(c.p.ext?.gym ?? 0) || 0;
const gymDone = (c: Ctx) => (Array.isArray(c.p.ext?.gymBeats) ? (c.p.ext!.gymBeats as string[]) : []);

/**
 * Counts a gym visit and returns the milestone it opens, if any: only on the first visit of a year, never in prison,
 * each milestone once a life; among those due, the one this family has met in the fewest lives (then the list order).
 * No rng.
 */
export function gymBeat(c: Ctx, jail: boolean): string | undefined {
  const ext = (c.p.ext ??= {});
  ext.gym = gymVisits(c) + 1;
  if (jail || (c.p.actionsThisYear.gym ?? 0) > 1) return undefined;
  const done = gymDone(c);
  const lives = c.s.dynasty.eventLives ?? {};
  const due = GYM_BEATS.filter((b) => !done.includes(b.id) && gymVisits(c) >= b.visits && b.ok(c));
  if (!due.length) return undefined;
  const best = due.reduce((a, b) => ((lives[b.id] ?? 0) < (lives[a.id] ?? 0) ? b : a));
  ext.gymBeats = [...done, best.id];
  return best.id;
}

const gymEvents: EventDef[] = [
  {
    ...beat,
    id: 'base.pg_gym_buddy',
    minAge: 16,
    setup: (c) => {
      newAdult(c, 'gb', Math.max(16, c.age - 4), c.age + 4);
    },
    title: tt('A familiar face at the gym', 'Salonda tanıdık bir yüz'),
    text: (c) => c.t(`${nmc(c, 'gb')} is always there when you are, and today asks if you want to train together.`, `${nmc(c, 'gb')} sen ne zaman gitsen orada; bugün birlikte çalışmak isteyip istemediğini sordu.`),
    choices: [
      opt('pair', ['Train together', 'Birlikte çalışalım'], (c) => {
        befriend(c, 'gb', 50);
        return out(c, { hea: 3, hap: 2 }, `Tuesdays and Thursdays are with ${nmc(c, 'gb')} now. Neither of you skips, so as not to let the other down.`, `Salı ve perşembeler artık ${nmc(c, 'gb', 'wth')}. Birbirinizi bekletmemek için ikiniz de hiç ekmiyorsunuz.`);
      }),
      opt('solo', ['Keep your headphones on', 'Kulaklığımı takarım'], (c) => out(c, { hea: 4 }, 'You smiled and put your headphones back on. Your own pace, nobody to wait for, and your body thanked you.', 'Gülümseyip kulaklığını taktın. Kendi temponda, kimseyi beklemeden; vücudun teşekkür etti.')),
      opt('nod', ['A nod is enough', 'Selamlaşmak yeter'], (c) => out(c, { hap: 1 }, 'Now you nod to each other every time. The quiet friendship of the gym.', 'Artık her karşılaştığınızda başınızla selamlaşıyorsunuz. Salonun sessiz dostluğu.')),
    ],
  },
  {
    ...beat,
    id: 'base.pg_gym_contest',
    minAge: 18,
    maxAge: 50,
    title: tt('A contest at your gym', 'Salonunda bir yarışma'),
    text: (c) =>
      c.t(
        `A fitness course for members: rope, rowing, sled, a small cup and your name on the board. Your conditioning: ${Math.round(conditioning(c.p, c.s.year).value)}/100.`,
        `Üyeler için bir kondisyon parkuru: halat, kürek, kızak; küçük bir kupa ve panoda adın. Kondisyonun: ${Math.round(conditioning(c.p, c.s.year).value)}/100.`,
      ),
    choices: [
      opt('enter', ['Enter', 'Katıl'], (c) =>
        gamble(
          c,
          contestOdds(c),
          (c) => out(c, { usd: 150, hap: 6, loo: 2 }, 'Third place, and a photo on the board for a whole year. You walk past it slower than you need to.', 'Üçüncülük ve bir yıl boyunca panoda bir fotoğraf. Önünden gereğinden yavaş geçiyorsun.'),
          (c) => out(c, { hap: -2, hea: 1 }, 'Your breath ran out at the last station. Everyone clapped anyway; you did not feel like clapping.', 'Son istasyonda nefesin bitti. Herkes yine de alkışladı; senin alkışlayacak halin yoktu.'),
        ),
      ),
      opt('cheer', ['Cheer from the side', 'Kenardan tezahürat yap'], (c) => out(c, { hap: 2 }, 'You shouted yourself hoarse for people you only know by their towels.', 'Yalnızca havlusundan tanıdığın insanlar için sesin kısılana kadar bağırdın.')),
      opt('prepare', ['Not this year: train for the next', 'Bu yıl değil, seneye hazırlan'], (c) => out(c, { hea: 3, hap: -1 }, 'You watched, took notes and made your programme harder. Next year.', 'İzledin, not aldın ve programını ağırlaştırdın. Seneye.')),
    ],
  },
  {
    ...beat,
    id: 'base.pg_gym_mentor',
    minAge: 25,
    maxAge: 64,
    setup: (c) => {
      newAdult(c, 'nb', 18, 30);
    },
    title: tt('A beginner asks you', 'Yeni başlayan biri sana soruyor'),
    text: (c) => c.t(`${nmc(c, 'nb')} has been watching you for weeks and finally asks how you started.`, `${nmc(c, 'nb')} haftalardır seni izliyordu; sonunda nasıl başladığını sordu.`),
    choices: [
      opt('coach', ['Write them a programme', 'Ona bir program yaz'], (c) => out(c, { hap: 4, sma: 1 }, `Three months later ${nmc(c, 'nb')} did a first pull-up and ran over to tell you. It felt better than any record of yours.`, `Üç ay sonra ${nmc(c, 'nb')} ilk barfiksini çekti ve sana anlatmaya koştu. Kendi rekorlarından daha güzeldi.`)),
      opt('paid', ['Give paid lessons at weekends', 'Hafta sonları ücretli ders ver'], (c) => out(c, { usd: 600, hea: -1, hap: 1 }, 'Saturday mornings are work now: four beginners, a whistle you never use, and some money on the side.', 'Cumartesi sabahları artık iş: dört yeni başlayan, hiç çalmadığın bir düdük ve biraz ek gelir.')),
      opt('refer', ['Point them to the trainer', 'Salon hocasına yönlendir'], (c) => out(c, { hea: 2 }, 'You pointed politely at the trainer and went back to your set.', 'Kibarca salon hocasını gösterdin ve kendi setine döndün.')),
    ],
  },
  {
    ...beat,
    id: 'base.pg_gym_rethink',
    minAge: 55,
    title: tt('Time to train differently', 'Farklı çalışma vakti'),
    text: tt('The weights you lifted for years feel heavier this year. The trainer suggests a change.', 'Yıllardır kaldırdığın ağırlıklar bu yıl daha ağır geliyor. Hoca bir değişiklik öneriyor.'),
    choices: [
      opt('swim', ['Switch to swimming', 'Yüzmeye geç'], (c) => out(c, { hea: 5, usd: -100 }, 'A pool membership and an old swimsuit. Your knees stopped complaining within a month.', 'Bir havuz üyeliği ve eski bir mayo. Dizlerin bir ay içinde şikâyet etmeyi bıraktı.')),
      opt('lighter', ['Lighter weights, more stretching', 'Ağırlığı azalt, esnemeyi artır'], (c) => out(c, { hea: 2, hap: 2 }, 'Less iron, more stretching. You leave the gym in a better mood than you used to.', 'Daha az demir, daha çok esneme. Salondan eskisinden daha iyi bir ruh haliyle çıkıyorsun.')),
      opt('same', ['Keep the same programme', 'Aynı programa devam'], (c) =>
        gamble(
          c,
          0.7,
          (c) => out(c, { hea: 4, loo: 1 }, 'You still can. The young ones at the next bench noticed.', 'Hâlâ yapabiliyorsun. Yan sehpadaki gençler de fark etti.'),
          (c) => out(c, { hea: -6, hap: -2 }, 'Your shoulder objected. Two months of physiotherapy.', 'Omzun itiraz etti. İki ay fizik tedavi.'),
        ),
      ),
      opt('walk', ['Quit the gym, walk instead', 'Salonu bırak, yürüyüş yeter'], (c) => out(c, { hap: 3, hea: -1, usd: 100 }, 'You cancelled the membership. Long walks with no mirrors, and the fee stays in your pocket.', 'Üyeliği iptal ettin. Aynasız uzun yürüyüşler; aidat da cebinde kalıyor.')),
    ],
  },
];

export const progressBeatEvents: EventDef[] = [...lemonadeEvents, ...gymEvents];
