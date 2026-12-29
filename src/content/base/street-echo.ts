import type { Ctx, EventDef } from '../types';
import { Kw, inSchool, kw, near, nudgeGrades, opt, out, pickParent, tt } from './young-kit';
import { nudgePop } from './school-life';
import { crimeState, free, heatOf, streetActs, streetRecent } from './street-law';

// Street echoes (Doruk, 2026-12-10: "boş etkinlik gibi olmuş bunlar"). The free street activities gave a little money
// or happiness and the record they built only mattered much later, out of sight. These events follow an act within a
// year and make it visible: word gets around at school, a parent hears about it, the older crowd notices, a promise
// gets broken, the local officer learns your face, the family goes quiet at dinner. They only read the state the
// activities already keep (flags.street_acts / street_last from street-law.ts streetAct, juvenile, the record, heat).
// Weights follow school life (SCHOOL_WEIGHT 600): an echo has to arrive while the act is still fresh.

const W = 900;
const recentW = (c: Ctx) => (streetRecent(c) ? W : 0);
const pp = (c: Ctx) => pickParent(c, 'par');

/** A teen with at least `n` street acts, one of them this year or last. */
const teenActs = (c: Ctx, n: number) => free(c) && streetActs(c) >= n && streetRecent(c);

export const streetEchoEvents: EventDef[] = [
  // ------------------------------------------------------------------ 12-17: school
  {
    id: 'base.se_whispers',
    category: 'school',
    minAge: 12,
    maxAge: 17,
    once: true,
    repeat: 'once_per_character',
    weight: recentW,
    when: (c) => teenActs(c, 2) && inSchool(c),
    title: tt('Word gets around at school', 'Okulda adın çıktı'),
    text: (c) =>
      c.t(
        'Two kids in the corridor go quiet as you pass. Then one of them whispers, not quietly enough: "That is the one." Everyone seems to know what you did.',
        'Koridorda iki kişi sen geçerken susuyor. Sonra biri, yeterince alçak olmayan bir sesle fısıldıyor: "Bu o işte." Yaptığını herkes biliyor gibi.',
      ),
    choices: [
      opt('own', ['Enjoy the reputation', 'Havanı at'], (c) => {
        nudgePop(c, 6);
        nudgeGrades(c, -3);
        c.h.flag('street_rep');
        return out(c, { hap: 3 }, 'For a week you were the most interesting person at school. The teachers thought so too: your desk moved to the front row.', 'Bir hafta boyunca okulun en ilginç insanı sendin. Öğretmenler de öyle düşündü: sıran en öne alındı.');
      }, { tone: 'big' }),
      opt('deny', ['Deny everything', 'Her şeyi inkâr et'], (c) => {
        nudgePop(c, -2);
        return out(c, { hap: -1 }, 'Nobody believed you, but nobody pushed it either. The story got bigger every time someone else told it.', 'Kimse inanmadı ama kimse de üstelemedi. Hikâye her anlatılışında biraz daha büyüdü.');
      }),
      opt('stop', ['Decide it ends here', 'Burada bitirmeye karar ver'], (c) => {
        c.h.flag('street_quit');
        return out(c, { sma: 1, hap: -1 }, 'That evening you threw away the thing you had kept as a trophy. Something in you felt lighter. Something else missed it.', 'O akşam hatıra diye sakladığın şeyi çöpe attın. İçinde bir şey hafifledi. Başka bir şey de özledi.');
      }, { tone: 'good' }),
    ],
  },
  // ------------------------------------------------------------------ 12-17: a parent hears
  {
    id: 'base.se_parent',
    category: 'family',
    minAge: 12,
    maxAge: 17,
    once: true,
    repeat: 'once_per_character',
    weight: recentW,
    needs: ['parent'],
    when: (c) => teenActs(c, 3),
    setup: pp,
    title: (c) => c.t(`${Kw(c, 'par')} heard something`, `${Kw(c, 'par')} bir şey duymuş`),
    text: (c) =>
      c.t(
        `A neighbour said something to ${kw(c, 'par')}. Now ${kw(c, 'par')} is sitting at the kitchen table, waiting for you. "Sit down. We need to talk."`,
        `Bir komşu ${kw(c, 'par', 'dat')} bir şey söylemiş. Şimdi mutfak masasında oturmuş seni bekliyor. "Otur," diyor. "Konuşmamız lazım."`,
      ),
    choices: [
      opt('confess', ['Tell the truth', 'Doğruyu anlat'], (c) => {
        near(c, 'par', 5);
        return out(c, { hap: -2 }, `You told the whole story. There was a long silence. Then ${kw(c, 'par')} hugged you and stopped your pocket money for a month. Both were deserved.`, `Her şeyi anlattın. Uzun bir sessizlik oldu. Sonra ${kw(c, 'par')} sana sarıldı ve bir ay harçlığını kesti. İkisini de hak etmiştin.`);
      }, { tone: 'good' }),
      opt('promise', ['Promise it will not happen again', 'Bir daha olmayacağına söz ver'], (c) => {
        near(c, 'par', 3);
        c.h.flag('street_promise');
        return out(c, {}, `You promised. ${Kw(c, 'par')} looked you in the eye for a long time and said "All right." The promise belongs to both of you now.`, `Söz verdin. ${Kw(c, 'par')} uzun uzun gözlerinin içine baktı ve "Peki" dedi. Bu söz artık ikinizin.`);
      }),
      opt('lie', ['Say the neighbour is confused', 'Komşunun karıştırdığını söyle'], (c) => {
        if (c.rng.chance(0.5)) {
          near(c, 'par', -1);
          return out(c, { hap: 1 }, `${Kw(c, 'par')} believed you. Or decided to. You will never be sure which.`, `${Kw(c, 'par')} sana inandı. Ya da inanmaya karar verdi. Hangisi olduğunu hiç bilemeyeceksin.`);
        }
        near(c, 'par', -8);
        return out(c, { hap: -4 }, 'Halfway through your story the neighbour rang the doorbell with more details. The rest of the evening was very quiet.', 'Hikâyenin tam ortasında komşu kapıyı çaldı; yanında yeni ayrıntılarla. Akşamın geri kalanı çok sessiz geçti.');
      }, { badge: 'Risky' }),
    ],
  },
  // ------------------------------------------------------------------ the promise, broken
  {
    id: 'base.se_promise_broken',
    category: 'family',
    minAge: 12,
    maxAge: 30,
    once: true,
    repeat: 'once_per_character',
    weight: (c) => ('street_broke' in c.p.flags && c.s.year - c.p.flags.street_broke <= 1 ? W : 0),
    needs: ['parent'],
    when: (c) => free(c) && 'street_broke' in c.p.flags,
    setup: pp,
    title: tt('The promise', 'Söz'),
    text: (c) =>
      c.t(
        `${Kw(c, 'par')} heard again. This time there is no shouting. Just: "You promised me." Then a door closing, very gently.`,
        `${Kw(c, 'par')} yine duymuş. Bu sefer bağırmıyor. Sadece "Bana söz vermiştin" diyor. Sonra bir kapı, çok yavaşça kapanıyor.`,
      ),
    choices: [
      opt('sorry', ['Knock and apologise', 'Kapıyı çal, özür dile'], (c) => {
        near(c, 'par', -3);
        return out(c, { hap: -3 }, `You knocked. It took a while to open. "I know," ${kw(c, 'par')} said, before you had finished. It still hurt, but less.`, `Kapıyı çaldın. Açılması biraz sürdü. Sen daha bitirmeden "Biliyorum" dedi ${kw(c, 'par')}. Yine de acıttı ama daha az.`);
      }, { tone: 'good' }),
      opt('shrug', ['Shrug it off', 'Omuz silk'], (c) => {
        near(c, 'par', -10);
        c.h.flag('street_rep');
        return out(c, { hap: -1 }, `You shrugged and went out. ${Kw(c, 'par')} stopped asking where you were going. That was worse.`, `Omuz silkip çıktın. ${Kw(c, 'par')} artık nereye gittiğini sormuyor. Bu daha kötüydü.`);
      }),
    ],
  },
  // ------------------------------------------------------------------ 14-17: the older crowd
  {
    id: 'base.se_older_crowd',
    category: 'crime',
    minAge: 14,
    maxAge: 17,
    once: true,
    repeat: 'once_per_character',
    weight: recentW,
    when: (c) => teenActs(c, 4) && !c.h.has('street_quit'),
    title: tt('The older crowd noticed you', 'Mahallenin büyükleri seni fark etti'),
    text: (c) =>
      c.t(
        'The man who is always at the same corner of the park calls you over for the first time. "I have heard about you," he says. "Quick hands."',
        'Parkın hep aynı köşesinde duran adam ilk kez seni yanına çağırıyor. "Seni duydum," diyor. "Elin çabukmuş."',
      ),
    choices: [
      opt('listen', ['Hear him out', 'Ne diyeceğini dinle'], (c) => {
        c.h.flag('street_crowd');
        return out(c, { hap: 3 }, '"Come and see me when you are eighteen," he said, and turned back to his friends. The sentence went round in your head for months.', '"On sekizini doldurunca bir uğra," dedi ve arkadaşlarına döndü. O cümle aylarca kafanda döndü.');
      }, { tone: 'big' }),
      opt('walk', ['Keep walking', 'Yürümeye devam et'], (c) => {
        c.h.flag('street_quit');
        return out(c, { sma: 1, hap: -1 }, 'You put your head down and kept walking. He laughed behind you. You did not look back until you were home.', 'Başını eğip yürüdün. Arkandan güldü. Eve varana kadar dönüp bakmadın.');
      }, { tone: 'good' }),
    ],
  },
  // ------------------------------------------------------------------ adults: the local officer
  {
    id: 'base.se_beat_cop',
    category: 'crime',
    minAge: 18,
    maxAge: 70,
    cooldown: 6,
    maxPerLife: 2,
    repeat: 'cooldown',
    weight: recentW,
    when: (c) => free(c) && streetRecent(c) && (heatOf(c) >= 8 || c.p.criminalRecord >= 1),
    title: tt('The local officer knows your face', 'Mahallenin polisi seni tanıyor'),
    text: (c) =>
      c.t(
        'A patrol car slows down beside you. The officer rolls the window down and greets you by name. The smile does not reach the eyes.',
        'Bir devriye arabası yanında yavaşlıyor. Memur camı indirip seni adınla selamlıyor. Gülümsüyor ama gözleri gülmüyor.',
      ),
    choices: [
      opt('low', ['Keep your head down for a while', 'Bir süre sesini çıkarma'], (c) => {
        const st = crimeState(c.p);
        st.heat = Math.max(0, st.heat - 10);
        return out(c, { hap: -1 }, 'You kept your head down for a few months. The patrol car stopped slowing down beside you.', 'Birkaç ay başını eğik tuttun. Devriye arabası artık yanında yavaşlamıyor.');
      }, { tone: 'good' }),
      opt('wave', ['Wave back, cheerfully', 'Neşeyle el salla'], (c) => {
        const st = crimeState(c.p);
        st.heat = Math.min(100, st.heat + 6);
        return out(c, { hap: 3 }, 'You waved like an old friend. The officer wrote something down. You never found out what.', 'Eski bir dostmuş gibi el salladın. Memur bir şey not etti. Ne yazdığını hiç öğrenemedin.');
      }, { badge: 'Risky' }),
    ],
  },
  // ------------------------------------------------------------------ adults: the record reaches the family table
  {
    id: 'base.se_family_table',
    category: 'family',
    minAge: 18,
    maxAge: 60,
    once: true,
    repeat: 'once_per_character',
    weight: (c) => (c.s.year - (crimeState(c.p).lastCrimeYear || -99) <= 1 ? W : 0),
    needs: ['parent'],
    when: (c) => free(c) && c.p.criminalRecord >= 1,
    setup: pp,
    title: tt('The family goes quiet', 'Sofrada sessizlik'),
    text: (c) =>
      c.t(
        `At the family dinner the talk stops when you walk in. ${Kw(c, 'par')} puts extra food on your plate. Nobody mentions your record. They are trying very hard not to.`,
        `Aile yemeğinde sen girince konuşma kesiliyor. ${Kw(c, 'par')} tabağına fazladan yemek koyuyor. Kimse sicilinden bahsetmiyor. Bahsetmemek için çok uğraşıyorlar.`,
      ),
    choices: [
      opt('say', ['Bring it up yourself', 'Konuyu kendin aç'], (c) => {
        near(c, 'par', 5);
        return out(c, { hap: 2 }, 'You said it out loud before anyone else could. The table breathed out. Someone at the far end told a story about their own youth that nobody had ever heard.', 'Herkesten önce sen söyledin. Sofra bir nefes aldı. Masanın öbür ucundan biri, kendi gençliğinden kimsenin daha önce duymadığı bir hikâye anlattı.');
      }, { tone: 'good' }),
      opt('joke', ['Make a joke of it', 'Şakaya vur'], (c) => {
        near(c, 'par', -2);
        return out(c, { hap: 1 }, 'You joked that you now have a file, like someone famous. Your cousins laughed. Your parents did not.', 'Artık ünlüler gibi bir dosyan olduğunu söyleyip şaka yaptın. Kuzenlerin güldü. Ailen gülmedi.');
      }),
      opt('leave', ['Leave early', 'Erkenden kalk'], (c) => {
        near(c, 'par', -4);
        return out(c, { hap: -3 }, 'You left before dessert. Someone wrapped a piece for you anyway, and it was waiting at your door the next day.', 'Tatlıdan önce kalktın. Biri yine de sana bir dilim sarmış; ertesi gün kapında bekliyordu.');
      }),
    ],
  },
];
