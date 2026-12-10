import { lifestyleOf } from '../../engine/economy';
import type { ActivityDef, Ctx, EventDef } from '../types';
import type { Person } from '../../engine/types';
import { pickFrom as pickRecent } from './lines';
import { inMourning } from '../../engine/context';
import { acc, dat, gen, wth } from '../../i18n/tr-grammar';
import { wage } from './util';
import { say, type Pair } from './lines';
import { dateGender } from './events-scheduled';

// Love and nightlife (content plan batch 6, free). The Love tab had four actions (date, partner time, propose,
// baby); this adds the ways people actually meet and keep each other: a dating app, a blind date set up by a
// friend, flirting, date nights, gifts, a weekend away and couples counselling. Nightlife sits under Mind & Body:
// a club, a concert, karaoke, a pub quiz, a house party. Nothing here is explicit; the 18+ ones are about age, not
// content.

const single = (c: Ctx) => !c.h.partner() && c.h.relatives('spouse').length === 0 && c.p.jailYears === 0;
const partnerOf = (c: Ctx) => c.h.partner();
const nm = (c: Ctx, key = 'pid') => c.h.person(String(c.vars[key]))?.firstName ?? '';
const fill = (c: Ctx, [en, tr]: Pair, key = 'pid') => {
  const n = nm(c, key);
  const m = (s: string, t: Record<string, string>) => s.replace(/\{(n|acc|dat|gen|wth)\}/g, (_, k: string) => t[k]);
  return c.t(m(en, { n, acc: n, dat: n, gen: `${n}'s`, wth: n }), m(tr, { n, acc: acc(n), dat: dat(n), gen: gen(n), wth: wth(n) }));
};
/** Odds that someone you like likes you back: looks and mood, as in the base date. */
/** Extra chance that a date clicks while living lavishly. */
export const LAVISH_DATING = 0.08;
// a lavish lifestyle (economy.ts) dresses better and goes out more: a little more luck in love
const clicks = (c: Ctx, base: number) => Math.min(0.85, base + c.p.stats.looks / 250 + c.p.stats.happiness / 500 + (lifestyleOf(c.p) === 'lavish' ? LAVISH_DATING : 0));

function startDating(c: Ctx, q: Person): void {
  c.h.addRelation(q, 'partner', c.rng.int(55, 78));
  c.h.stat('happiness', 8);
}

// ------------------------------------------------------------------ a dating app

const BIOS: Pair[] = [
  ['"Looking for someone to share my fries with. Not all of them."', '"Patateslerimi paylaşacak birini arıyorum. Hepsini değil."'],
  ['"Six photos with dogs. None of the dogs are mine."', '"Köpeklerle altı fotoğraf. Hiçbiri benim değil."'],
  ['"Hiking, books, and arguing about films."', '"Doğa yürüyüşü, kitaplar ve filmler hakkında tartışmak."'],
  ['"I make a very serious lasagne."', '"Çok ciddi bir lazanya yaparım."'],
  ['"Two truths and a lie: I have climbed a volcano, I hate cheese, I am fluent in sarcasm."', '"İki doğru bir yalan: Bir yanardağa tırmandım, peynirden nefret ederim, ironiyi anadilim gibi konuşurum."'],
  ['"Just moved here. Show me the good café."', '"Buraya yeni taşındım. Bana güzel kafeyi göster."'],
  ['"Gym in the morning, sofa at night. Balance."', '"Sabah spor salonu, akşam kanepe. Denge."'],
  ['"Will beat you at board games. Will be gracious about it."', '"Kutu oyunlarında seni yenerim. Bunu da kibarca yaparım."'],
  ['"Plants: 14. Plants alive: 9."', '"Bitki sayısı: 14. Yaşayan bitki: 9."'],
  ['"Night owl, coffee snob, terrible singer."', '"Gece kuşu, kahve ukalası, berbat şarkıcı."'],
  ['"If you can make me laugh, you have already won."', '"Beni güldürebiliyorsan çoktan kazandın."'],
  ['"Learning to cook. Looking for a brave taster."', '"Yemek yapmayı öğreniyorum. Cesur bir tadımcı arıyorum."'],
];

const APP_YES: Pair[] = [
  ['You matched with {n}. The messages turned into a coffee, the coffee into dinner, and dinner into "so, are we a thing?" You are.', '{wth} eşleştin. Mesajlar kahveye, kahve akşam yemeğine, akşam yemeği de "Peki biz şimdi ne oluyoruz?" sorusuna dönüştü. Birliktesiniz.'],
  ['{n} was even better in person. Three dates later you deleted the app at the same time, by accident, and laughed about it.', '{n} yüz yüze daha da iyiydi. Üç buluşma sonra ikiniz de uygulamayı aynı anda, tesadüfen sildiniz ve buna güldünüz.'],
  ['A first date that lasted seven hours. {n} is your partner now. The app sent you a survey. You ignored it, happily.', 'Yedi saat süren bir ilk buluşma. {n} artık sevgilin. Uygulama sana bir anket yolladı. Mutlu mutlu görmezden geldin.'],
];
const APP_NO: Pair[] = [
  ['You matched with {n}, chatted for a week, and then {n} simply vanished. Ghosted. The app suggested twelve more people.', '{wth} eşleştin, bir hafta yazıştınız, sonra {n} bir anda ortadan kayboldu. Sessizce gitti. Uygulama on iki kişi daha önerdi.'],
  ['The date with {n} was fine. Fine is not enough. You both knew it by the second coffee.', '{wth} buluşma fena değildi. Fena değil, yetmiyor. İkinci kahvede ikiniz de biliyordunuz.'],
  ['{n} looked nothing like the photos. Also, {n} talked about crypto for an hour.', '{n} fotoğraflarına hiç benzemiyordu. Üstelik bir saat boyunca kripto paradan bahsetti.'],
];

const APP: EventDef = {
  id: 'lv.app',
  category: 'love',
  scheduled: true,
  setup: (c) => {
    for (let i = 0; i < 3; i++) {
      const g = dateGender(c);
      c.vars[`p${i}`] = c.h.newPerson({ gender: g, age: Math.max(18, c.age + c.rng.int(-6, 6)) }).id;
      c.vars[`b${i}`] = c.rng.int(0, BIOS.length - 1);
    }
  },
  title: (c) => c.t('You open a dating app. Three profiles catch your eye.', 'Bir tanışma uygulaması açtın. Üç profil gözüne çarptı.'),
  text: (c) => c.t('Swipe, and hope they swipe back.', 'Kaydır ve onların da kaydırmasını um.'),
  choices: [
    ...[0, 1, 2].map((i) => ({
      id: `p${i}`,
      label: (c: Ctx) => {
        const q = c.h.person(String(c.vars[`p${i}`]));
        const [en, tr] = BIOS[Number(c.vars[`b${i}`]) % BIOS.length];
        return c.t(`${q.firstName}, ${c.h.ageOf(q)}: ${en}`, `${q.firstName}, ${c.h.ageOf(q)}: ${tr}`);
      },
      resolve: (c: Ctx) => {
        c.vars.pid = c.vars[`p${i}`];
        const q = c.h.person(String(c.vars.pid));
        if (c.rng.chance(clicks(c, 0.25))) {
          startDating(c, q);
          return fill(c, pickRecent(c, 'lv_app.yes', APP_YES));
        }
        c.h.stat('happiness', -2);
        return fill(c, pickRecent(c, 'lv_app.no', APP_NO));
      },
    })),
    {
      id: 'delete',
      label: (c) => c.t('Delete the app', 'Uygulamayı sil'),
      resolve: (c) => {
        c.h.stat('happiness', 1);
        return c.t('You deleted it. You will meet someone the old way, by spilling coffee on them.', 'Sildin. Biriyle eski usul tanışacaksın: üstüne kahve dökerek.');
      },
    },
  ],
};

// ------------------------------------------------------------------ a blind date

const BLIND: EventDef = {
  id: 'lv.blind',
  category: 'love',
  scheduled: true,
  setup: (c) => {
    const fr = c.h.relatives('friend');
    c.vars.fid = fr.length ? c.rng.pick(fr).person.id : '';
    c.vars.pid = c.h.newPerson({ gender: dateGender(c), age: Math.max(18, c.age + c.rng.int(-4, 4)) }).id;
  },
  title: (c) => (c.vars.fid ? fill(c, ['{n} wants to set you up with someone.', '{n} seni biriyle tanıştırmak istiyor.'], 'fid') : c.t('A friend wants to set you up with someone.', 'Bir arkadaşın seni biriyle tanıştırmak istiyor.')),
  text: (c) => fill(c, ['"Trust me. {n} is perfect for you. Saturday, eight o\'clock, the Italian place."', '"Bana güven. {n} tam sana göre. Cumartesi, saat sekiz, İtalyan restoranı."']),
  choices: [
    {
      id: 'go',
      label: (c) => c.t('Go on the blind date', 'Kör randevuya git'),
      resolve: (c) => {
        const q = c.h.person(String(c.vars.pid));
        if (c.vars.fid) c.h.closeness(String(c.vars.fid), 3);
        if (c.rng.chance(clicks(c, 0.3))) {
          startDating(c, q);
          return fill(c, ['Your friend was right, which they will never let you forget. You and {n} are together now.', 'Arkadaşın haklı çıktı ve bunu sana asla unutturmayacak. {n} ile artık birliktesiniz.']);
        }
        c.h.stat('happiness', -1);
        return fill(c, ['{n} was lovely, and so were you, and there was absolutely nothing there. You split the tiramisu as friends.', '{n} çok hoştu, sen de öyleydin ve aranızda kesinlikle hiçbir şey yoktu. Tiramisuyu arkadaş olarak paylaştınız.']);
      },
    },
    {
      id: 'no',
      label: (c) => c.t('Politely decline', 'Kibarca reddet'),
      resolve: (c) => {
        if (c.vars.fid) c.h.closeness(String(c.vars.fid), -2);
        return c.t('You said no. Your friend sighed the sigh of the misunderstood matchmaker.', 'Hayır dedin. Arkadaşın, anlaşılmamış çöpçatanların o iç çekişiyle iç çekti.');
      },
    },
  ],
};

// ------------------------------------------------------------------ date night and gifts

interface Plan {
  id: string;
  label: Pair;
  usd: number;
  close: number;
  hap: number;
  lines: Pair[];
}
const DATE_NIGHT: Plan[] = [
  { id: 'dinner', label: ['A fancy dinner', 'Şık bir akşam yemeği'], usd: 120, close: 8, hap: 3, lines: [
    ['Candles, three courses and a waiter who called you both "the lovely couple". {n} held your hand under the table.', 'Mumlar, üç çeşit yemek ve ikinize "ne güzel çift" diyen bir garson. {n} masanın altından elini tuttu.'],
    ['You ordered something you could not pronounce. It was delicious. {n} laughed at you all evening, lovingly.', 'Telaffuz edemediğin bir şey sipariş ettin. Çok lezzetliydi. {n} bütün akşam sana sevgiyle güldü.'],
  ] },
  { id: 'picnic', label: ['A picnic in the park', 'Parkta piknik'], usd: 0, close: 6, hap: 3, lines: [
    ['Sandwiches, a blanket and a very interested pigeon. You talked until the sun went down.', 'Sandviçler, bir battaniye ve çok meraklı bir güvercin. Güneş batana kadar konuştunuz.'],
    ['It rained after ten minutes. You ate the picnic in the car, steaming up the windows, laughing.', 'On dakika sonra yağmur başladı. Pikniği arabada, camları buğulandırarak ve gülerek yediniz.'],
  ] },
  { id: 'class', label: ['A cooking class together', 'Birlikte yemek kursu'], usd: 80, close: 9, hap: 3, lines: [
    ['You made pasta from scratch. Most of the flour ended up on {n}. Best date in months.', 'Sıfırdan makarna yaptınız. Unun çoğu {gen} üstüne gitti. Aylardır çıktığınız en güzel randevu.'],
    ['The chef said your sauce was "brave". {n} has called you "brave" ever since.', 'Şef sosunun "cesur" olduğunu söyledi. {n} o günden beri sana "cesur" diyor.'],
  ] },
  { id: 'dance', label: ['Go dancing', 'Dansa gidin'], usd: 40, close: 7, hap: 4, lines: [
    ['Neither of you can dance. You danced anyway, badly, joyfully, until your feet hurt.', 'İkiniz de dans etmeyi bilmiyorsunuz. Yine de ayaklarınız ağrıyana kadar, kötü ama neşeyle dans ettiniz.'],
    ['A salsa class for beginners. You stepped on {gen} foot eleven times. {n} counted.', 'Yeni başlayanlar için bir salsa dersi. {gen} ayağına on bir kere bastın. {n} saydı.'],
  ] },
  { id: 'home', label: ['A film and takeaway at home', 'Evde film ve paket yemek'], usd: 20, close: 5, hap: 2, lines: [
    ['Forty minutes choosing a film, ten minutes watching it, then you both fell asleep. Perfect.', 'Film seçmek kırk dakika, izlemek on dakika sürdü; sonra ikiniz de uyuyakaldınız. Kusursuz.'],
    ['Takeaway on the floor, a film you had both seen, and {gen} head on your shoulder by the end.', 'Yerde paket yemek, ikinizin de izlediği bir film ve sonunda omzunda {gen} başı.'],
  ] },
];

const NIGHT: EventDef = {
  id: 'lv.date_night',
  category: 'love',
  scheduled: true,
  setup: (c) => {
    c.vars.pid = partnerOf(c)?.person.id ?? '';
  },
  title: (c) => fill(c, ['Date night with {n}.', '{wth} romantik bir akşam.']),
  text: (c) => c.t('Where to?', 'Nereye?'),
  choices: DATE_NIGHT.map((d) => ({
    id: d.id,
    label: (c: Ctx) => (d.usd ? c.t(`${d.label[0]} (${c.h.fmt(wage(c, d.usd))})`, `${d.label[1]} (${c.h.fmt(wage(c, d.usd))})`) : c.t(...d.label)),
    requires: d.usd ? (c: Ctx) => c.p.money >= wage(c, d.usd) : undefined,
    requiresLabel: d.usd ? ('Not enough money' as const) : undefined,
    resolve: (c: Ctx) => {
      if (d.usd) c.h.money(-wage(c, d.usd));
      if (c.vars.pid) c.h.closeness(String(c.vars.pid), d.close);
      c.h.stat('happiness', d.hap);
      return fill(c, pickRecent(c, `lv.date.${d.lines[0][0].slice(0, 24)}`, d.lines));
    },
  })),
};

const GIFTS: Plan[] = [
  { id: 'flowers', label: ['Flowers, for no reason', 'Sebepsiz yere çiçek'], usd: 40, close: 6, hap: 2, lines: [
    ['"What did you do?" {n} asked, suspicious. "Nothing," you said. The flowers are still on the table, a week later.', '"Ne yaptın?" diye sordu {n}, şüpheyle. "Hiçbir şey," dedin. Çiçekler bir hafta sonra hâlâ masada.'],
    ['{n} put the flowers in the only vase you own, which is a jug. They looked wonderful anyway.', '{n} çiçekleri evdeki tek vazoya koydu; yani bir sürahiye. Yine de harika göründüler.'],
    ['You hid the flowers behind your back for the whole walk home. {n} pretended not to see them for exactly four seconds.', 'Eve kadar çiçekleri arkanda sakladın. {n} tam dört saniye görmemiş gibi yaptı.'],
  ] },
  { id: 'jewel', label: ['Something that sparkles', 'Parıldayan bir şey'], usd: 400, close: 10, hap: 3, lines: [
    ['{n} opened the box and went quiet in the good way. It has not come off since.', '{n} kutuyu açtı ve güzel bir şekilde sessizleşti. O günden beri hiç çıkarmadı.'],
    ['"You remembered," {n} said, holding up the very one from the shop window last spring. You had, barely.', '"Hatırlamışsın," dedi {n}, geçen bahar vitrinde gördüğü şeyi kaldırarak. Hatırlamıştın, kıl payı.'],
    ['{n} wore it to dinner that same night and touched it every few minutes, as if checking it was real.', '{n} onu aynı akşam yemeğe taktı ve gerçek mi diye birkaç dakikada bir dokunup durdu.'],
  ] },
  { id: 'tickets', label: ['Tickets to their favourite band', 'En sevdiği grubun konserine bilet'], usd: 150, close: 9, hap: 4, lines: [
    ['{n} screamed. Then hugged you. Then screamed again. You went together and sang every word, badly.', '{n} çığlık attı. Sonra sarıldı. Sonra yine çığlık attı. Birlikte gittiniz ve bütün şarkılara kötü ama eksiksiz eşlik ettiniz.'],
    ['The band played the song {n} loves most as the very last one. {n} cried, and pretended it was the smoke machine.', 'Grup, {n} en çok sevdiği şarkıyı en sona sakladı. {n} ağladı ve sis makinesinden diye geçiştirdi.'],
    ['You were too far back to see anything. {n} sat on your shoulders for one song and you felt it for a week.', 'Hiçbir şey göremeyecek kadar arkadaydınız. {n} bir şarkı boyunca omuzlarına çıktı; bir hafta boyunca hissettin.'],
  ] },
  { id: 'letter', label: ['A handwritten letter', 'El yazısıyla bir mektup'], usd: 0, close: 8, hap: 2, lines: [
    ['Three pages about why you love {acc}. {n} read it twice and put it somewhere safe. You know where. You will never mention it.', '{acc} neden sevdiğini anlatan üç sayfa. {n} iki kere okudu ve güvenli bir yere koydu. Neresi olduğunu biliyorsun. Bundan asla bahsetmeyeceksin.'],
    ['You wrote it four times before you were happy with it. {n} read it once, then looked at you for a long time.', 'Beğenene kadar dört kere yazdın. {n} bir kere okudu, sonra uzun uzun sana baktı.'],
    ['A short letter, mostly crossed out. {n} said it was the best thing anyone had ever given them, crossings and all.', 'Kısa bir mektup, çoğu karalanmış. {n}, karalamalarıyla birlikte, şimdiye kadar aldığı en güzel şey olduğunu söyledi.'],
  ] },
];

const GIFT: EventDef = {
  ...NIGHT,
  id: 'lv.gift',
  title: (c) => fill(c, ['A surprise for {n}.', '{dat} bir sürpriz.']),
  text: (c) => c.t('What will it be?', 'Ne olsun?'),
  choices: GIFTS.map((d) => ({
    id: d.id,
    label: (c: Ctx) => (d.usd ? c.t(`${d.label[0]} (${c.h.fmt(wage(c, d.usd))})`, `${d.label[1]} (${c.h.fmt(wage(c, d.usd))})`) : c.t(...d.label)),
    requires: d.usd ? (c: Ctx) => c.p.money >= wage(c, d.usd) : undefined,
    requiresLabel: d.usd ? ('Not enough money' as const) : undefined,
    resolve: (c: Ctx) => {
      if (d.usd) c.h.money(-wage(c, d.usd));
      if (c.vars.pid) c.h.closeness(String(c.vars.pid), d.close);
      c.h.stat('happiness', d.hap);
      // playtest round 3 (Y8): the new lines were never shown; turn through them without an rng draw
      return fill(c, d.lines[((c.p.eventCount?.['lv.gift'] ?? 1) - 1) % d.lines.length]);
    },
  })),
};

// ------------------------------------------------------------------ lines for the direct activities

const FLIRT_YES: Pair[] = [
  ['You made eye contact across the café, smiled, and they smiled back. Then they came over. You have a date on Friday.', 'Kafede göz göze geldiniz, gülümsedin, o da gülümsedi. Sonra masana geldi. Cuma günü bir randevun var.'],
  ['You complimented their book. They complimented your terrible joke. Numbers were exchanged.', 'Kitabını övdün. O da berbat şakanı övdü. Numaralar alındı verildi.'],
];
const FLIRT_MEH: Pair[] = [
  ['You tried a line you had rehearsed. It came out in the wrong order. They were kind about it.', 'Prova ettiğin bir cümleyi denedin. Kelimeler yanlış sırayla çıktı. Kibar davrandı.'],
  ['You flirted. They were wearing headphones. You flirted with nobody, very charmingly.', 'Flört ettin. Kulaklık takıyormuş. Kimseyle, çok çekici bir şekilde flört ettin.'],
  ['A smile, a laugh, and then their partner arrived with two coffees. You admired the coffees.', 'Bir gülümseme, bir kahkaha, sonra sevgilisi elinde iki kahveyle geldi. Sen de kahveleri övdün.'],
];
const GETAWAY: Pair[] = [
  ['A cabin, no signal, rain on the roof and {n} beside you. You came back looking five years younger.', 'Bir dağ evi, çekmeyen telefonlar, çatıda yağmur ve yanında {n}. Beş yaş gençleşmiş döndün.'],
  ['A seaside town out of season: empty beach, open bakery, nobody else. Just the two of you and the gulls.', 'Mevsim dışı bir sahil kasabası: boş plaj, açık bir fırın ve başka kimse. Sadece ikiniz ve martılar.'],
  ['You got lost twice on the way and found a village festival by accident. {n} says it was the best weekend of your lives.', 'Yolda iki kere kayboldunuz ve tesadüfen bir köy şenliğine denk geldiniz. {n} bunun hayatınızın en güzel hafta sonu olduğunu söylüyor.'],
];
const COUNSEL_OK: Pair[] = [
  ['Six sessions. Hard ones. You learned how to argue without winning, which turns out to be the point.', 'Altı seans. Zor seanslar. Kazanmadan tartışmayı öğrendiniz; meğer mesele buymuş.'],
  ['The counsellor asked one question that neither of you could answer. You answered it together, on the drive home.', 'Danışman ikinizin de cevaplayamadığı bir soru sordu. Eve dönerken arabada birlikte cevapladınız.'],
];
const COUNSEL_MEH: Pair[] = [
  ['The sessions were awkward and expensive. Something shifted a little. It is a start.', 'Seanslar tuhaf ve pahalıydı. Bir şeyler biraz kıpırdadı. Bir başlangıç.'],
];

const CLUB_GOOD: Pair[] = [
  ['The music was loud, the floor was sticky and you danced until three. Your ears are still ringing, happily.', 'Müzik yüksekti, zemin yapış yapıştı ve sabahın üçüne kadar dans ettin. Kulakların hâlâ çınlıyor; mutlu mutlu.'],
  ['The DJ played your song, the one from years ago. Everyone on the floor knew the words. Pure joy.', 'DJ senin şarkını çaldı, yıllar öncekini. Pistteki herkes sözleri biliyordu. Saf mutluluk.'],
  ['You went out "for one hour" and came home with the sunrise and a new best friend whose name you cannot remember.', '"Bir saatliğine" çıktın; güneşin doğuşuyla ve adını hatırlayamadığın yeni bir can dostuyla eve döndün.'],
];
const CLUB_BAD: Pair[] = [
  ['A queue for forty minutes, a cover charge, and a song you hate on repeat. You went home early with sore feet.', 'Kırk dakika kuyruk, bir giriş ücreti ve tekrar tekrar çalan nefret ettiğin bir şarkı. Ayakların ağrıyarak erkenden eve döndün.'],
  ['You lost your phone somewhere between the bar and the dance floor. It is having a better night than you.', 'Telefonunu bar ile dans pisti arasında bir yerde kaybettin. Şu an senden daha iyi bir gece geçiriyor.'],
  ['The next morning was very, very long.', 'Ertesi sabah çok ama çok uzundu.'],
];
const CONCERT: Pair[] = [
  ['Ten thousand people singing the same chorus. You felt it in your chest for days.', 'Aynı nakaratı söyleyen on bin kişi. Günlerce göğsünde hissettin.'],
  ['A small band in a small bar, eleven people in the audience. You bought the T-shirt to support them.', 'Küçük bir barda küçük bir grup, salonda on bir kişi. Destek olmak için tişörtlerini aldın.'],
  ['You were so far back that the band were the size of ants. Ants with excellent sound. Worth it.', 'O kadar arkadaydın ki grup karınca boyundaydı. Ses sistemi harika olan karıncalar. Değdi.'],
  ['The encore was the song you came for. You cried a little. So did the man next to you.', 'Bis, tam da gelmene sebep olan şarkıydı. Biraz ağladın. Yanındaki adam da.'],
];
const KARAOKE: Pair[] = [
  ['You sang a power ballad and hit the high note. Nobody believes you, but you were there.', 'Güçlü bir aşk şarkısı söyledin ve tiz notaya çıktın. Kimse inanmıyor ama sen oradaydın.'],
  ['You sang a duet with a stranger. You were terrible together. The room loved it.', 'Bir yabancıyla düet yaptın. Birlikte berbattınız. Salon bayıldı.'],
  ['You chose a song with a three-minute rap in the middle. You did not know the rap. You hummed it.', 'Ortasında üç dakikalık rap olan bir şarkı seçtin. Rap kısmını bilmiyordun. Mırıldandın.'],
];
const QUIZ_WIN: Pair[] = [
  ['Your team won the pub quiz by one point, on a question about capital cities. You knew it. You will mention it forever.', 'Takımın bilgi yarışmasını başkentlerle ilgili bir soruyla tek puan farkla kazandı. Cevabı sen bildin. Bunu sonsuza kadar anlatacaksın.'],
  ['First place! The prize was a voucher for the same pub. The circle of life.', 'Birincilik! Ödül, aynı mekânda geçerli bir hediye çekiydi. Hayatın döngüsü.'],
];
const QUIZ_LOSE: Pair[] = [
  ['Second to last, beaten by a team of retired teachers who did not even confer.', 'Sondan ikinci; birbirine danışmaya bile gerek duymayan emekli öğretmenlerden oluşan bir takıma yenildiniz.'],
  ['You knew the music round. You did not know anything else. Respectable middle.', 'Müzik turunu bildiniz. Başka hiçbir şeyi bilmediniz. Saygın bir orta sıra.'],
];
const PARTY_GOOD: Pair[] = [
  ['Thirty people in your home, a playlist that worked, and someone you do not know asleep in the bath at the end. A success.', 'Evinde otuz kişi, tutan bir çalma listesi ve sonunda küvette uyuyan, tanımadığın biri. Başarı.'],
  ['The kitchen was the best room, as always. You talked until three with people you will remember for years.', 'Her zamanki gibi en güzel oda mutfaktı. Yıllarca hatırlayacağın insanlarla sabaha karşı üçe kadar konuştun.'],
];

// ------------------------------------------------------------------ activities

const fmtNeed = (c: Ctx, usd: number) => c.p.money >= wage(c, usd);
const quietYear = (c: Ctx) => !inMourning(c.s);

export const loveNightActivities: ActivityDef[] = [
  {
    id: 'lv_app',
    label: (c) => c.t('Try a dating app', 'Tanışma uygulamasını dene'),
    description: (c) => c.t('Three profiles, one swipe', 'Üç profil, tek kaydırma'),
    group: 'Love',
    minAge: 18,
    jailOk: false,
    available: (c) => single(c) && quietYear(c),
    run: () => ({ event: 'lv.app' }),
  },
  {
    id: 'lv_blind',
    label: (c) => c.t('Let a friend set you up', 'Bir arkadaşın seni biriyle tanıştırsın'),
    description: (c) => c.t('A blind date', 'Tanımadığın biriyle buluşma'),
    group: 'Love',
    minAge: 18,
    jailOk: false,
    available: (c) => single(c) && quietYear(c) && c.h.relatives('friend').length > 0,
    run: () => ({ event: 'lv.blind' }),
  },
  {
    id: 'lv_flirt',
    label: (c) => c.t('Flirt with someone', 'Biriyle flört et'),
    description: (c) => c.t('A look, a smile, a risk', 'Bir bakış, bir gülümseme, bir risk'),
    group: 'Love',
    minAge: 16,
    jailOk: false,
    available: (c) => single(c) && quietYear(c),
    run: (c) => {
      if (c.rng.chance(clicks(c, 0.15))) {
        const q = c.h.newPerson({ gender: dateGender(c), age: Math.max(16, c.age + c.rng.int(-3, 3)) });
        c.h.addRelation(q, 'partner', c.rng.int(50, 70));
        c.h.stat('happiness', 6);
        return say(c, 'lv_flirt.yes', FLIRT_YES);
      }
      c.h.stat('happiness', -1);
      return say(c, 'lv_flirt.meh', FLIRT_MEH);
    },
  },
  {
    id: 'lv_date_night',
    label: (c) => c.t('Plan a date night', 'Romantik bir akşam planla'),
    description: (c) => c.t('Dinner, dancing or a sofa', 'Yemek, dans ya da kanepe'),
    group: 'Love',
    minAge: 16,
    jailOk: false,
    available: (c) => !!partnerOf(c),
    run: () => ({ event: 'lv.date_night' }),
  },
  {
    id: 'lv_gift',
    label: (c) => c.t('Surprise your partner', 'Sevdiğine sürpriz yap'),
    description: (c) => c.t('A gift, big or small', 'Küçük ya da büyük bir hediye'),
    group: 'Love',
    minAge: 16,
    jailOk: false,
    available: (c) => !!partnerOf(c),
    run: () => ({ event: 'lv.gift' }),
  },
  {
    id: 'lv_getaway',
    label: (c) => c.t('A weekend away together', 'Birlikte bir hafta sonu kaçamağı'),
    description: (c) => c.t('Just the two of you', 'Sadece ikiniz'),
    group: 'Love',
    minAge: 18,
    jailOk: false,
    available: (c) => !!partnerOf(c) && fmtNeed(c, 500),
    run: (c) => {
      const p = partnerOf(c)!;
      c.vars.pid = p.person.id;
      c.h.money(-wage(c, 500));
      c.h.closeness(p.person.id, 10);
      c.h.stat('happiness', 6);
      c.h.stat('health', 1);
      return fill(c, GETAWAY[c.rng.int(0, GETAWAY.length - 1)]);
    },
  },
  {
    id: 'lv_counselling',
    label: (c) => c.t('Couples counselling', 'Çift terapisi'),
    description: (c) => c.t('When talking at home is not working', 'Evde konuşmak işe yaramadığında'),
    group: 'Love',
    minAge: 20,
    jailOk: false,
    available: (c) => {
      const p = partnerOf(c);
      return !!p && p.rel.closeness < 60 && fmtNeed(c, 300);
    },
    run: (c) => {
      const p = partnerOf(c)!;
      c.h.money(-wage(c, 300));
      if (c.rng.chance(0.7)) {
        c.h.closeness(p.person.id, 14);
        c.h.stat('happiness', 3);
        return say(c, 'lv_counselling.ok', COUNSEL_OK);
      }
      c.h.closeness(p.person.id, 4);
      return say(c, 'lv_counselling.meh', COUNSEL_MEH);
    },
  },
  // ---- nightlife
  {
    id: 'nl_club',
    label: (c) => c.t('Go clubbing', 'Kulübe git'),
    description: (c) => c.t('Loud music, late nights', 'Yüksek müzik, geç saatler'),
    group: 'Mind & Body',
    minAge: 18,
    maxAge: 55,
    jailOk: false,
    available: (c) => quietYear(c) && fmtNeed(c, 50),
    run: (c) => {
      c.h.money(-wage(c, 50));
      const roll = c.rng.next();
      if (roll < 0.55) {
        c.h.stat('happiness', 5);
        return say(c, 'nl_club', CLUB_GOOD);
      }
      if (roll < 0.7 && single(c)) {
        const q = c.h.newPerson({ gender: dateGender(c), age: Math.max(18, c.age + c.rng.int(-4, 4)) });
        c.h.addRelation(q, 'partner', 55);
        c.h.stat('happiness', 6);
        return c.t(`You met ${q.firstName} at the bar, shouting over the music. By the end of the night you were not shouting any more. You are seeing each other.`, `Barda müziğin üstüne bağırarak ${wth(q.firstName)} tanıştın. Gecenin sonunda artık bağırmıyordunuz. Görüşüyorsunuz.`);
      }
      c.h.stat('happiness', -1);
      c.h.stat('health', -2);
      return say(c, 'nl_club.bad', CLUB_BAD);
    },
  },
  {
    id: 'nl_concert',
    label: (c) => c.t('Go to a concert', 'Konsere git'),
    description: (c) => c.t('Live music', 'Canlı müzik'),
    group: 'Mind & Body',
    minAge: 13,
    jailOk: false,
    available: (c) => quietYear(c) && fmtNeed(c, 70),
    run: (c) => {
      c.h.money(-wage(c, 70));
      c.h.stat('happiness', 6);
      return say(c, 'nl_concert', CONCERT);
    },
  },
  {
    id: 'nl_karaoke',
    label: (c) => c.t('Karaoke night', 'Karaoke gecesi'),
    description: (c) => c.t('Courage optional', 'Cesaret isteğe bağlı'),
    group: 'Mind & Body',
    minAge: 16,
    jailOk: false,
    available: (c) => quietYear(c) && c.p.money >= wage(c, 15), // playtest round 2 (#27): it took money it never checked
    run: (c) => {
      c.h.money(-wage(c, 15));
      c.h.stat('happiness', 4);
      for (const f of c.h.relatives('friend').slice(0, 3)) c.h.closeness(f.person.id, 2);
      return say(c, 'nl_karaoke', KARAOKE);
    },
  },
  {
    id: 'nl_quiz',
    label: (c) => c.t('Pub quiz with friends', 'Arkadaşlarla bilgi yarışması'),
    description: (c) => c.t('Trivia, teams, glory', 'Sorular, takımlar, şan'),
    group: 'Mind & Body',
    minAge: 18,
    jailOk: false,
    // "with friends" needs a friend (playtest round 2, #27)
    available: (c) => quietYear(c) && c.h.relatives('friend').length > 0,
    run: (c) => {
      c.h.stat('smarts', 1);
      if (c.rng.chance(Math.min(0.6, 0.1 + c.p.stats.smarts / 200))) {
        c.h.stat('happiness', 5);
        return say(c, 'nl_quiz.win', QUIZ_WIN);
      }
      c.h.stat('happiness', 2);
      return say(c, 'nl_quiz.lose', QUIZ_LOSE);
    },
  },
  {
    id: 'nl_party',
    label: (c) => c.t('Throw a house party', 'Evde parti ver'),
    description: (c) => c.t('Invite everyone', 'Herkesi davet et'),
    group: 'Mind & Body',
    minAge: 18,
    maxAge: 70,
    jailOk: false,
    available: (c) => quietYear(c) && fmtNeed(c, 150) && c.h.relatives(['friend', 'sibling', 'partner', 'spouse']).length > 0,
    run: (c) => {
      c.h.money(-wage(c, 150));
      for (const f of c.h.relatives('friend')) c.h.closeness(f.person.id, 4);
      if (c.rng.chance(0.2)) {
        c.h.money(-wage(c, 100));
        c.h.stat('happiness', 2);
        return c.t('A great party, until a neighbour complained and someone broke a lamp. You paid for the lamp. Worth it, mostly.', 'Bir komşu şikâyet edip biri lambayı kırana kadar harika bir partiydi. Lambayı sen ödedin. Çoğunlukla değdi.');
      }
      c.h.stat('happiness', 6);
      return say(c, 'nl_party', PARTY_GOOD);
    },
  },
];

export const loveNightEvents: EventDef[] = [APP, BLIND, NIGHT, GIFT];
