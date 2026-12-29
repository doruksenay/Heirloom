import { lifestyleOf } from '../../engine/economy';
import type { ActivityDef, Ctx, EventDef } from '../types';
import type { Person } from '../../engine/types';
import { pickFrom as pickRecent, rotate } from './lines';
import { inMourning } from '../../engine/context';
import { acc, dat, gen, wth } from '../../i18n/tr-grammar';
import { wage } from './util';
import { pickFrom, say, type Pair } from './lines';
import { dateGender } from './events-scheduled';
import { locks, needFriend, needPartner, needSingle, when } from '../locks';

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
        return rotate(c, 'lv.app.delete', APP_DELETE, c.s.year);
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
        return rotate(c, 'lv.blind.no', BLIND_NO, c.s.year);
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
    ['The restaurant lost your booking and gave you the table by the window to make up for it. {n} called it fate.', 'Restoran rezervasyonunuzu kaybetti ve telafi için pencere kenarındaki masayı verdi. {n} buna kader dedi.'],
    ['You shared a dessert that cost more than the main course. {n} ate most of it and said it was your idea.', 'Ana yemekten pahalı bir tatlıyı paylaştınız. Çoğunu {n} yedi ve senin fikrin olduğunu söyledi.'],
    ['You both dressed up for no reason at all. Walking home, {n} said you should do it more often.', 'İkiniz de hiçbir sebep yokken şık giyindiniz. Eve yürürken {n} bunu daha sık yapmanız gerektiğini söyledi.'],
    ['The waiter brought the wrong wine and you both liked it better. You asked for the name and forgot it by morning.', 'Garson yanlış şarabı getirdi ve ikiniz de onu daha çok beğendiniz. Adını sordunuz ve sabaha unuttunuz.'],
    ['A long dinner with no phones on the table. {n} told you a story from childhood you had never heard.', 'Masada telefon olmadan uzun bir akşam yemeği. {n} sana hiç duymadığın bir çocukluk hikâyesi anlattı.'],
  ] },
  { id: 'picnic', label: ['A picnic in the park', 'Parkta piknik'], usd: 0, close: 6, hap: 3, lines: [
    ['Sandwiches, a blanket and a very interested pigeon. You talked until the sun went down.', 'Sandviçler, bir battaniye ve çok meraklı bir güvercin. Güneş batana kadar konuştunuz.'],
    ['It rained after ten minutes. You ate the picnic in the car, steaming up the windows, laughing.', 'On dakika sonra yağmur başladı. Pikniği arabada, camları buğulandırarak ve gülerek yediniz.'],
    ['You took the long way to the park and found a spot by the water. {n} fell asleep in the sun, mid-sentence.', 'Parka uzun yoldan gittiniz ve suyun kenarında bir yer buldunuz. {n} güneşte, cümlenin ortasında uyuyakaldı.'],
    ['You forgot the bottle opener and spent twenty happy minutes solving it with a shoe.', 'Şişe açacağını unuttunuz ve sorunu bir ayakkabıyla çözmek için mutlu yirmi dakika harcadınız.'],
    ['A dog stole a sandwich and its owner apologised for ten minutes. {n} has told the story ever since.', 'Bir köpek sandviç çaldı ve sahibi on dakika özür diledi. {n} o günden beri bu hikâyeyi anlatıyor.'],
    ['Fruit, cheese, a borrowed blanket and a long talk about where you want to be in ten years.', 'Meyve, peynir, ödünç bir battaniye ve on yıl sonra nerede olmak istediğinize dair uzun bir sohbet.'],
    ['You lay on the grass and named the clouds. {n} was very serious about it.', 'Çimlerin üstüne uzanıp bulutlara isim verdiniz. {n} bu işi çok ciddiye aldı.'],
  ] },
  { id: 'class', label: ['A cooking class together', 'Birlikte yemek kursu'], usd: 80, close: 9, hap: 3, lines: [
    ['You made pasta from scratch. Most of the flour ended up on {n}. Best date in months.', 'Sıfırdan makarna yaptınız. Unun çoğu {gen} üstüne gitti. Aylardır çıktığınız en güzel randevu.'],
    ['The chef said your sauce was "brave". {n} has called you "brave" ever since.', 'Şef sosunun "cesur" olduğunu söyledi. {n} o günden beri sana "cesur" diyor.'],
    ['A dumpling class. Yours looked like little bags and {gen} looked like little bags that had given up. All delicious.', 'Mantı kursu. Seninkiler küçük keselere benziyordu, {gen} ise pes etmiş küçük keselere. Hepsi lezzetliydi.'],
    ['You were put in different teams and became fierce rivals for an hour. {n} won. You are still contesting it.', 'Farklı takımlara düştünüz ve bir saatliğine kıyasıya rakip oldunuz. {n} kazandı. Hâlâ itiraz ediyorsun.'],
    ['A baking class. The bread rose, the cake did not, and {n} laughed so hard the teacher came to check.', 'Bir hamur işi kursu. Ekmek kabardı, kek kabarmadı ve {n} öyle güldü ki hoca kontrole geldi.'],
    ['You cooked a curry together and brought the leftovers home. Lunch for three days and a good memory.', 'Birlikte köri pişirdiniz ve artanları eve getirdiniz. Üç günlük öğle yemeği ve güzel bir anı.'],
    ['You chopped, {n} stirred, and nobody burned anything. The teacher called you the calmest couple of the night.', 'Sen doğradın, {n} karıştırdı ve hiçbir şey yanmadı. Hoca ikinize gecenin en sakin çifti dedi.'],
  ] },
  { id: 'dance', label: ['Go dancing', 'Dansa gidin'], usd: 40, close: 7, hap: 4, lines: [
    ['Neither of you can dance. You danced anyway, badly, joyfully, until your feet hurt.', 'İkiniz de dans etmeyi bilmiyorsunuz. Yine de ayaklarınız ağrıyana kadar, kötü ama neşeyle dans ettiniz.'],
    ['A salsa class for beginners. You stepped on {gen} foot eleven times. {n} counted.', 'Yeni başlayanlar için bir salsa dersi. {gen} ayağına on bir kere bastın. {n} saydı.'],
    ['An old-fashioned dance hall full of couples three times your age. They were much better, and very encouraging.', 'Sizden üç kat yaşlı çiftlerle dolu eski moda bir dans salonu. Sizden çok daha iyiydiler ve çok cesaret verdiler.'],
    ['The band played one slow song and {n} pulled you close. The rest of the night hardly mattered.', 'Grup bir tane yavaş şarkı çaldı ve {n} seni kendine çekti. Gecenin geri kalanı pek önemli değildi.'],
    ['You danced until the club closed and ate chips on the kerb at two in the morning. Still the best part.', 'Kulüp kapanana kadar dans ettiniz ve gece ikide kaldırımda patates kızartması yediniz. Hâlâ en güzel kısmı o.'],
    ['A tango lesson. You took it far too seriously and {n} could not stop laughing at your face.', 'Bir tango dersi. Fazla ciddiye aldın ve {n} yüz ifadene gülmekten kendini alamadı.'],
    ['A wedding band was playing in the square and you joined in without being invited. Nobody minded.', 'Meydanda bir düğün orkestrası çalıyordu ve davetsiz katıldınız. Kimse aldırmadı.'],
  ] },
  { id: 'home', label: ['A film and takeaway at home', 'Evde film ve paket yemek'], usd: 20, close: 5, hap: 2, lines: [
    ['Forty minutes choosing a film, ten minutes watching it, then you both fell asleep. Perfect.', 'Film seçmek kırk dakika, izlemek on dakika sürdü; sonra ikiniz de uyuyakaldınız. Kusursuz.'],
    ['Takeaway on the floor, a film you had both seen, and {gen} head on your shoulder by the end.', 'Yerde paket yemek, ikinizin de izlediği bir film ve sonunda omzunda {gen} başı.'],
    ['You built a blanket fort like children and watched a film inside it. {n} refused to take it down for days.', 'Çocuklar gibi battaniyeden bir çadır kurup içinde film izlediniz. {n} günlerce sökmeye razı olmadı.'],
    ['You ordered from a new place and it was terrible. You laughed about it through the whole film.', 'Yeni bir yerden sipariş verdiniz ve berbattı. Bütün film boyunca buna güldünüz.'],
    ['A horror film, chosen by {n}, who then watched most of it from behind a cushion.', 'Bir korku filmi; {n} seçti ve çoğunu bir yastığın arkasından izledi.'],
    ['You paused the film to argue about the ending and never pressed play again. A very good evening.', 'Sonu hakkında tartışmak için filmi durdurdunuz ve bir daha hiç başlatmadınız. Çok güzel bir akşamdı.'],
    ['An old film you both loved as teenagers. {n} knew every line and said them all, a second early.', 'İkinizin de gençken sevdiği eski bir film. {n} bütün replikleri biliyordu ve hepsini bir saniye önce söyledi.'],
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
    ['Wild flowers from the roadside, wrapped in a page of newspaper. {n} said they were the best ones yet.', 'Yol kenarından toplanmış kır çiçekleri, bir gazete sayfasına sarılı. {n} şimdiye kadarkilerin en güzeli olduklarını söyledi.'],
    ['You chose the flowers {n} had admired in a shop window months ago. {n} noticed at once.', '{gen} aylar önce bir vitrinde beğendiği çiçekleri seçtin. {n} hemen fark etti.'],
    ['A single flower in a jar on the kitchen table, with a note. Small, and exactly right.', 'Mutfak masasında, kavanozda tek bir çiçek ve bir not. Küçük ve tam yerinde.'],
    ['You brought a potted plant, so it would last. {n} named it and talks to it in the mornings.', 'Uzun dayansın diye saksıda bir çiçek getirdin. {n} ona bir isim verdi ve sabahları onunla konuşuyor.'],
    ['You came home with tulips. {n} pretended not to cry at a bunch of tulips, and failed.', 'Eve lalelerle geldin. {n} bir demet lale yüzünden ağlamıyormuş gibi yapmaya çalıştı ama başaramadı.'],
    ['A bunch of sunflowers, taller than seemed sensible. {n} laughed and found a bucket for them.', 'Makul görünenden uzun bir demet ayçiçeği. {n} güldü ve onlara bir kova buldu.'],
    ['You left flowers on {gen} desk at work with no name. {n} knew at once.', 'İşte {gen} masasına isimsiz çiçek bıraktın. {n} hemen anladı.'],
    ['Flowers from the market at closing time, half price and slightly tired. {n} said they had character.', 'Kapanış saatinde pazardan alınmış, yarı fiyatına ve biraz yorgun çiçekler. {n} karakterli olduklarını söyledi.'],
  ] },
  { id: 'jewel', label: ['Something that sparkles', 'Parıldayan bir şey'], usd: 400, close: 10, hap: 3, lines: [
    ['{n} opened the box and went quiet in the good way. It has not come off since.', '{n} kutuyu açtı ve güzel bir şekilde sessizleşti. O günden beri hiç çıkarmadı.'],
    ['"You remembered," {n} said, holding up the very one from the shop window last spring. You had, barely.', '"Hatırlamışsın," dedi {n}, geçen bahar vitrinde gördüğü şeyi kaldırarak. Hatırlamıştın, kıl payı.'],
    ['{n} wore it to dinner that same night and touched it every few minutes, as if checking it was real.', '{n} onu aynı akşam yemeğe taktı ve gerçek mi diye birkaç dakikada bir dokunup durdu.'],
    ['A thin bracelet with the date you met engraved inside. {n} read it and had to sit down.', 'İç tarafına tanıştığınız tarih kazınmış ince bir bilezik. {n} yazıyı okudu ve oturmak zorunda kaldı.'],
    ['You hid the box in the bread bin. {n} found it at breakfast and the toast went cold.', 'Kutuyu ekmek kutusuna sakladın. {n} kahvaltıda buldu ve kızarmış ekmekler soğudu.'],
    ['A small pair of earrings, chosen after three shops and a lot of worry. {n} put them in straight away.', 'Üç dükkân ve epey kaygıdan sonra seçilmiş küçük bir çift küpe. {n} hemen taktı.'],
    ['"You shouldn\'t have," said {n}, and then wore it every day for a month.', '"Zahmet etmeseydin," dedi {n}. Sonra bir ay boyunca her gün taktı.'],
  ] },
  { id: 'tickets', label: ['Tickets to their favourite band', 'En sevdiği grubun konserine bilet'], usd: 150, close: 9, hap: 4, lines: [
    ['{n} screamed. Then hugged you. Then screamed again. You went together and sang every word, badly.', '{n} çığlık attı. Sonra sarıldı. Sonra yine çığlık attı. Birlikte gittiniz ve bütün şarkılara kötü ama eksiksiz eşlik ettiniz.'],
    ['The band played the song {n} loves most as the very last one. {n} cried, and pretended it was the smoke machine.', 'Grup, {n} en çok sevdiği şarkıyı en sona sakladı. {n} ağladı ve sis makinesinden diye geçiştirdi.'],
    ['You were too far back to see anything. {n} sat on your shoulders for one song and you felt it for a week.', 'Hiçbir şey göremeyecek kadar arkadaydınız. {n} bir şarkı boyunca omuzlarına çıktı; bir hafta boyunca hissettin.'],
    ['You slipped the tickets into a book {n} was reading. {n} found them on page forty and shouted the house down.', 'Biletleri {gen} okuduğu kitabın arasına sakladın. {n} kırkıncı sayfada buldu ve evi ayağa kaldırdı.'],
    ['The concert was in another city, so it became a weekend. The wristband is still on {gen} wrist.', 'Konser başka bir şehirdeydi, böylece bir hafta sonu tatiline dönüştü. Bileklik hâlâ {gen} bileğinde.'],
    ['It poured with rain the whole concert. Soaked and hoarse, {n} said it was perfect.', 'Bütün konser boyunca bardaktan boşalırcasına yağmur yağdı. Sırılsıklam ve sesi kısılmış hâlde, {n} kusursuz olduğunu söyledi.'],
    ['You did not know a single song. By the encore you knew the chorus of three. {n} was very proud of you.', 'Tek bir şarkıyı bilmiyordun. Bisde üç şarkının nakaratını öğrenmiştin. {n} seninle çok gurur duydu.'],
  ] },
  { id: 'letter', label: ['A handwritten letter', 'El yazısıyla bir mektup'], usd: 0, close: 8, hap: 2, lines: [
    ['Three pages about why you love {acc}. {n} read it twice and put it somewhere safe. You know where. You will never mention it.', '{acc} neden sevdiğini anlatan üç sayfa. {n} iki kere okudu ve güvenli bir yere koydu. Neresi olduğunu biliyorsun. Bundan asla bahsetmeyeceksin.'],
    ['You wrote it four times before you were happy with it. {n} read it once, then looked at you for a long time.', 'Beğenene kadar dört kere yazdın. {n} bir kere okudu, sonra uzun uzun sana baktı.'],
    ['A short letter, mostly crossed out. {n} said it was the best thing anyone had ever given them, crossings and all.', 'Kısa bir mektup, çoğu karalanmış. {n}, karalamalarıyla birlikte, şimdiye kadar aldığı en güzel şey olduğunu söyledi.'],
    ['A letter left on the pillow before an early shift. {n} kept it in a coat pocket all week.', 'Erken vardiyadan önce yastığın üstüne bırakılmış bir mektup. {n} bütün hafta onu montunun cebinde taşıdı.'],
    ['You wrote down ten small things you love about {acc}. {n} added an eleventh and gave it back.', '{gen} en sevdiğin on küçük huyunu yazdın. {n} on birincisini ekleyip geri verdi.'],
    ['A letter by post, with a real stamp. {n} did not recognise the handwriting at first, then laughed out loud.', 'Gerçek pulu olan, postayla gelen bir mektup. {n} önce el yazısını tanımadı, sonra kahkaha attı.'],
    ['You wrote about the day you met, from your side. {n} said you got two details wrong and the important ones right.', 'Tanıştığınız günü kendi gözünden yazdın. {n} iki ayrıntıyı yanlış, önemli olanları doğru hatırladığını söyledi.'],
    ['You wrote {n} a letter on the back of a map of the place you went together. {n} framed it.', '{dat} birlikte gittiğiniz yerin haritasının arkasına bir mektup yazdın. {n} onu çerçeveletti.'],
    ['A letter with a small drawing in the corner. The drawing was bad. {n} loved the drawing most.', 'Köşesinde küçük bir çizim olan bir mektup. Çizim kötüydü. {n} en çok çizimi sevdi.'],
    ['You wrote the letter in a café and nearly lost your nerve. {n} read it at the same table a week later.', 'Mektubu bir kafede yazdın ve az kalsın cesaretini kaybediyordun. {n} onu bir hafta sonra aynı masada okudu.'],
    ['A letter full of plans for the next ten years. {n} wrote "yes" in the margin next to every one.', 'Önümüzdeki on yılın planlarıyla dolu bir mektup. {n} her birinin yanına kenar boşluğuna "evet" yazdı.'],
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
  ['You both reached for the last pastry. You let them have it. They split it in two and asked your name.', 'İkiniz de son poğaçaya uzandınız. Sen bıraktın. O ikiye böldü ve adını sordu.'],
  ['You helped them carry a ridiculous plant onto the bus. By the third stop you had a coffee date.', 'Saçma büyüklükte bir saksıyı otobüse taşımasına yardım ettin. Üçüncü durakta bir kahve randevunuz vardı.'],
  ['You laughed at the same moment at something nobody else noticed. That was enough. You meet again on Sunday.', 'Kimsenin fark etmediği bir şeye aynı anda güldünüz. Bu yetti. Pazar günü yeniden buluşuyorsunuz.'],
];
const FLIRT_MEH: Pair[] = [
  ['You tried a line you had rehearsed. It came out in the wrong order. They were kind about it.', 'Prova ettiğin bir cümleyi denedin. Kelimeler yanlış sırayla çıktı. Kibar davrandı.'],
  ['You flirted. They were wearing headphones. You flirted with nobody, very charmingly.', 'Flört ettin. Kulaklık takıyormuş. Kimseyle, çok çekici bir şekilde flört ettin.'],
  ['A smile, a laugh, and then their partner arrived with two coffees. You admired the coffees.', 'Bir gülümseme, bir kahkaha, sonra sevgilisi elinde iki kahveyle geldi. Sen de kahveleri övdün.'],
  ['You said something clever about the weather. It was not clever. It was about the weather.', 'Hava hakkında zekice bir şey söyledin. Zekice değildi. Havayla ilgiliydi.'],
  ['They laughed at your joke, then explained it to their friend, who did not laugh. The moment passed.', 'Şakana güldü, sonra arkadaşına anlattı; arkadaşı gülmedi. An geçti gitti.'],
  ['You waited too long to say hello, and then their stop came. You waved at the window like an idiot. They waved back, at least.', 'Merhaba demek için fazla bekledin ve onun durağı geldi. Cama aptal gibi el salladın. En azından o da salladı.'],
];
const GETAWAY: Pair[] = [
  ['A cabin, no signal, rain on the roof and {n} beside you. You came back looking five years younger.', 'Bir dağ evi, çekmeyen telefonlar, çatıda yağmur ve yanında {n}. Beş yaş gençleşmiş döndün.'],
  ['A seaside town out of season: empty beach, open bakery, nobody else. Just the two of you and the gulls.', 'Mevsim dışı bir sahil kasabası: boş plaj, açık bir fırın ve başka kimse. Sadece ikiniz ve martılar.'],
  ['You got lost twice on the way and found a village festival by accident. {n} says it was the best weekend of your lives.', 'Yolda iki kere kayboldunuz ve tesadüfen bir köy şenliğine denk geldiniz. {n} bunun hayatınızın en güzel hafta sonu olduğunu söylüyor.'],
  ['A tiny hotel above a bakery. You woke up to the smell of bread both mornings and did not leave the street once.', 'Bir fırının üstünde minicik bir otel. İki sabah da ekmek kokusuyla uyandınız ve sokaktan bir kez bile çıkmadınız.'],
  ['You rented bikes, got a flat tyre and pushed them the last five kilometres. {n} sang the whole way.', 'Bisiklet kiraladınız, lastik patladı ve son beş kilometreyi iterek gittiniz. {n} yol boyu şarkı söyledi.'],
  ['A lake, two folding chairs and a flask of tea. You talked about nothing important for two days and felt rich.', 'Bir göl, iki katlanır sandalye ve bir termos çay. İki gün boyunca önemsiz şeyler konuştunuz ve kendinizi zengin hissettiniz.'],
  ['The weather was awful, so you stayed in and played every board game the guesthouse owned. {n} cheats at all of them.', 'Hava berbattı; siz de pansiyondaki bütün kutu oyunlarını oynadınız. {n} hepsinde hile yapıyor.'],
  ['A mountain village with one restaurant and no menu. You ate whatever came and planned a life there, half joking.', 'Tek lokantası olan, menüsü olmayan bir dağ köyü. Ne geldiyse yediniz ve yarı şaka orada bir hayat planladınız.'],
  ['You drove to the coast to watch the sun come up. It was cloudy. You laughed, ate breakfast in the car and called it perfect.', 'Güneşin doğuşunu izlemek için sahile gittiniz. Hava bulutluydu. Güldünüz, arabada kahvaltı ettiniz ve buna mükemmel dediniz.'],
  ['An old spa hotel with creaky floors and a pool from another century. {n} fell asleep in the sauna, and you did not wake {acc}.', 'Gıcırdayan döşemeli, havuzu başka bir yüzyıldan kalma eski bir kaplıca oteli. {n} saunada uyuyakaldı. Uyandırmadın.'],
];
const COUNSEL_OK: Pair[] = [
  ['Six sessions. Hard ones. You learned how to argue without winning, which turns out to be the point.', 'Altı seans. Zor seanslar. Kazanmadan tartışmayı öğrendiniz; meğer mesele buymuş.'],
  ['The counsellor asked one question that neither of you could answer. You answered it together, on the drive home.', 'Danışman ikinizin de cevaplayamadığı bir soru sordu. Eve dönerken arabada birlikte cevapladınız.'],
  ['You both brought a list of complaints. By the fourth session the lists were shorter and you were holding hands in the waiting room.', 'İkiniz de bir şikâyet listesiyle geldiniz. Dördüncü seansta listeler kısalmıştı ve bekleme salonunda el ele tutuşuyordunuz.'],
  ['The counsellor made you each say one thing you admire about the other. It took you a minute. It took them no time at all.', 'Danışman ikinizden de diğerinde hayran olduğu bir şeyi söylemenizi istedi. Sana bir dakika gerekti. Ona hiç gerekmedi.'],
  ['You learned to say \'I feel\' instead of \'you always\'. It sounds silly. It works.', '"Sen hep" yerine "Ben hissediyorum" demeyi öğrendiniz. Kulağa saçma geliyor. İşe yarıyor.'],
];
const COUNSEL_MEH: Pair[] = [
  ['The sessions were awkward and expensive. Something shifted a little. It is a start.', 'Seanslar tuhaf ve pahalıydı. Bir şeyler biraz kıpırdadı. Bir başlangıç.'],
  ['You spent most of a session arguing about who was late. The counsellor wrote something down. Progress, maybe.', 'Bir seansın çoğunu kimin geç kaldığını tartışarak geçirdiniz. Danışman bir şey not etti. Belki bir ilerlemedir.'],
  ['You agreed on homework: one walk together a week. You managed two out of six. It is more than before.', 'Bir ödevde anlaştınız: haftada bir birlikte yürüyüş. Altı haftada iki kez yapabildiniz. Öncekinden fazla.'],
];

const CLUB_GOOD: Pair[] = [
  ['The music was loud, the floor was sticky and you danced until three. Your ears are still ringing, happily.', 'Müzik yüksekti, zemin yapış yapıştı ve sabahın üçüne kadar dans ettin. Kulakların hâlâ çınlıyor; mutlu mutlu.'],
  ['The DJ played your song, the one from years ago. Everyone on the floor knew the words. Pure joy.', 'DJ senin şarkını çaldı, yıllar öncekini. Pistteki herkes sözleri biliyordu. Saf mutluluk.'],
  ['You went out "for one hour" and came home with the sunrise and a new best friend whose name you cannot remember.', '"Bir saatliğine" çıktın; güneşin doğuşuyla ve adını hatırlayamadığın yeni bir can dostuyla eve döndün.'],
  ['You found the small room at the back where the music was better and the people were kinder. You stayed there all night.', 'Arkada müziğin daha iyi, insanların daha nazik olduğu küçük bir oda buldun. Bütün gece orada kaldın.'],
  ['A stranger taught you a dance step. You taught it to three other strangers. By two o\'clock the whole floor was doing it.', 'Bir yabancı sana bir dans figürü öğretti. Sen de üç yabancıya daha öğrettin. Saat ikide bütün pist onu yapıyordu.'],
  ['You danced so much you forgot to drink anything but water. You woke up feeling like an athlete.', 'O kadar çok dans ettin ki sudan başka bir şey içmeyi unuttun. Sabah kendini sporcu gibi hissederek uyandın.'],
];
const CLUB_BAD: Pair[] = [
  ['A queue for forty minutes, a cover charge, and a song you hate on repeat. You went home early with sore feet.', 'Kırk dakika kuyruk, bir giriş ücreti ve tekrar tekrar çalan nefret ettiğin bir şarkı. Ayakların ağrıyarak erkenden eve döndün.'],
  ['You lost your phone somewhere between the bar and the dance floor. It is having a better night than you.', 'Telefonunu bar ile dans pisti arasında bir yerde kaybettin. Şu an senden daha iyi bir gece geçiriyor.'],
  ['The next morning was very, very long.', 'Ertesi sabah çok ama çok uzundu.'],
  ['The bouncer looked at your shoes for a long time and said no. You had a kebab instead. The kebab was great.', 'Kapıdaki görevli ayakkabılarına uzun uzun baktı ve hayır dedi. Onun yerine dürüm yedin. Dürüm harikaydı.'],
  ['Your friends left one by one, and you found yourself dancing next to strangers at four in the morning. Time to go.', 'Arkadaşların birer birer gitti ve sabahın dördünde kendini yabancıların yanında dans ederken buldun. Gitme vakti.'],
];
const CONCERT: Pair[] = [
  ['Ten thousand people singing the same chorus. You felt it in your chest for days.', 'Aynı nakaratı söyleyen on bin kişi. Günlerce göğsünde hissettin.'],
  ['A small band in a small bar, eleven people in the audience. You bought the T-shirt to support them.', 'Küçük bir barda küçük bir grup, salonda on bir kişi. Destek olmak için tişörtlerini aldın.'],
  ['You were so far back that the band were the size of ants. Ants with excellent sound. Worth it.', 'O kadar arkadaydın ki grup karınca boyundaydı. Ses sistemi harika olan karıncalar. Değdi.'],
  ['The encore was the song you came for. You cried a little. So did the man next to you.', 'Bis, tam da gelmene sebep olan şarkıydı. Biraz ağladın. Yanındaki adam da.'],
  ['It rained through the whole set. Nobody left. You were soaked, hoarse and very happy.', 'Konser boyunca yağmur yağdı. Kimse gitmedi. Sırılsıklam, sesin kısılmış ve çok mutluydun.'],
  ['The singer forgot the words to their biggest hit. The crowd sang it for them. You will remember that more than the song.', 'Şarkıcı en büyük hitinin sözlerini unuttu. Seyirci onun yerine söyledi. Bunu şarkının kendisinden daha çok hatırlayacaksın.'],
  ['An orchestra in an old hall. You did not know the piece, and for an hour you did not think about anything else.', 'Eski bir salonda bir orkestra. Eseri bilmiyordun ve bir saat boyunca başka hiçbir şey düşünmedin.'],
  ['You queued for hours to be at the front. The drummer threw a stick and it hit the person next to you. They gave it to you anyway.', 'En önde olmak için saatlerce sıra bekledin. Davulcu bir baget fırlattı, yanındakinin kafasına geldi. O da bageti sana verdi.'],
  ['A festival in a field: mud to the ankles, three bands you loved and one you will now never forgive.', 'Bir tarlada festival: ayak bileğine kadar çamur, sevdiğin üç grup ve artık asla affetmeyeceğin bir grup.'],
  ['An old band on a reunion tour. They were slower and greyer and every bit as good. So was the crowd.', 'Yeniden bir araya gelen eski bir grup. Daha yavaş ve daha kırlaşmışlardı ama aynı derecede iyiydiler. Seyirciler de öyle.'],
  ['A jazz trio in a basement. You did not understand all of it and loved every minute.', 'Bir bodrum katında caz üçlüsü. Hepsini anlamadın ama her dakikasını sevdin.'],
  ['The support act was better than the main band. You bought their album on the way out and told everyone.', 'Ön grup asıl gruptan iyiydi. Çıkarken albümlerini aldın ve herkese anlattın.'],
  ['An open-air concert on a summer night. The sun went down during the slow song, as if somebody had planned it.', 'Bir yaz gecesi açık hava konseri. Yavaş şarkı sırasında güneş battı; sanki biri planlamış gibi.'],
  ['You lost your friends in the crowd and danced alone for an hour. It was the best hour of the night.', 'Kalabalıkta arkadaşlarını kaybettin ve bir saat tek başına dans ettin. Gecenin en güzel saatiydi.'],
  ['Your ears rang for two days afterwards. You would do it again tomorrow.', 'Sonrasında iki gün kulakların çınladı. Yarın yine olsa yine giderdin.'],
  ['A choir in a church, by candlelight. You had come for a friend and stayed for yourself.', 'Bir kilisede mum ışığında bir koro. Bir arkadaşın için gelmiştin, kendin için kaldın.'],
  ['The band played a song you had forgotten you loved. Ten years came back in three minutes.', 'Grup sevdiğini unuttuğun bir şarkı çaldı. On yıl üç dakikada geri geldi.'],
];
const KARAOKE: Pair[] = [
  ['You sang a power ballad and hit the high note. Nobody believes you, but you were there.', 'Güçlü bir aşk şarkısı söyledin ve tiz notaya çıktın. Kimse inanmıyor ama sen oradaydın.'],
  ['You sang a duet with a stranger. You were terrible together. The room loved it.', 'Bir yabancıyla düet yaptın. Birlikte berbattınız. Salon bayıldı.'],
  ['You chose a song with a three-minute rap in the middle. You did not know the rap. You hummed it.', 'Ortasında üç dakikalık rap olan bir şarkı seçtin. Rap kısmını bilmiyordun. Mırıldandın.'],
  ['You picked a slow song by mistake. You committed anyway. Two people slow-danced to it, so it was not wasted.', 'Yanlışlıkla yavaş bir şarkı seçtin. Yine de sonuna kadar gittin. İki kişi dans etti; yani boşa gitmedi.'],
  ['Your friends dared you to sing something from your childhood. You knew every word, which was worse.', 'Arkadaşların çocukluğundan bir şarkı söylemen için iddiaya girdi. Bütün sözleri biliyordun; asıl kötüsü buydu.'],
  ['The machine gave you a score of 98. You will never be this good at anything again, and you know it.', 'Makine sana 98 puan verdi. Hiçbir şeyde bir daha bu kadar iyi olamayacaksın ve bunu biliyorsun.'],
  ['You sang in a language you do not speak. A table of tourists stood up and cheered. Apparently your accent was perfect.', 'Konuşmadığın bir dilde şarkı söyledin. Turistlerden oluşan bir masa ayağa kalkıp alkışladı. Görünüşe göre aksanın kusursuzmuş.'],
  ['You waited two hours for your turn. The bar closed one song before it. You sang it on the walk home instead.', 'Sıra sana gelsin diye iki saat bekledin. Bar senden bir şarkı önce kapandı. Sen de eve yürürken söyledin.'],
  ['You sang the song you sing in the shower. It sounds better in the shower.', 'Duşta söylediğin şarkıyı söyledin. Duşta daha güzel çıkıyor.'],
  ['A group song with your whole table. Nobody knew the verses and everyone knew the chorus. Perfect.', 'Bütün masayla bir grup şarkısı. Kimse kıtaları bilmiyordu, herkes nakaratı biliyordu. Kusursuz.'],
  ['You got so into the song that you forgot the screen and sang your own words. Better words, you think.', 'Şarkıya o kadar kaptırdın ki ekranı unutup kendi sözlerini söyledin. Bence daha iyi sözler.'],
  ['A shy friend went up after you and was brilliant. You have never been prouder of anyone.', 'Utangaç bir arkadaşın senden sonra sahneye çıktı ve harikaydı. Hiç kimseyle bu kadar gurur duymamıştın.'],
  ['You sang a sad song very seriously. Halfway through, the whole bar was swaying with lighters and phones.', 'Hüzünlü bir şarkıyı çok ciddi söyledin. Yarısında bütün bar çakmak ve telefonlarla sallanıyordu.'],
  ['The microphone squealed every time you took a breath. You turned it into part of the act.', 'Her nefes alışında mikrofon cızırdadı. Bunu gösterinin bir parçası yaptın.'],
  ['You and a friend did a rock song with all the moves. A waiter filmed it. It still turns up at birthdays.', 'Bir arkadaşınla bütün hareketleriyle bir rock şarkısı yaptınız. Bir garson videoya çekti. Hâlâ doğum günlerinde ortaya çıkıyor.'],
];
const QUIZ_WIN: Pair[] = [
  ['Your team won the pub quiz by one point, on a question about capital cities. You knew it. You will mention it forever.', 'Takımın bilgi yarışmasını başkentlerle ilgili bir soruyla tek puan farkla kazandı. Cevabı sen bildin. Bunu sonsuza kadar anlatacaksın.'],
  ['First place! The prize was a voucher for the same pub. The circle of life.', 'Birincilik! Ödül, aynı mekânda geçerli bir hediye çekiydi. Hayatın döngüsü.'],
  ['You won on the tiebreaker: how many steps up the town hall tower. You had counted them as a child. Finally it paid off.', 'Eşitlik sorusunda kazandınız: belediye kulesinin kaç basamağı var? Çocukken saymıştın. Sonunda işe yaradı.'],
  ['Your team\'s name got more laughs than any answer, and then you won anyway. A perfect night.', 'Takımınızın adı bütün cevaplardan daha çok güldürdü; sonra bir de kazandınız. Kusursuz bir gece.'],
  ['A clean sweep in the picture round. Nobody else knew what a floppy disk was. Age has its uses.', 'Resim turunu süpürdünüz. Disketin ne olduğunu başka kimse bilmiyordu. Yaşın da faydası var.'],
  ['You won a bottle of something nobody wanted and a lot of glory. The glory is still on the shelf at home.', 'Kimsenin istemediği bir şişe ve bolca şan kazandınız. Şan hâlâ evde rafta duruyor.'],
  ['You won on a question about cheese. Your teammates carried you to the bar. Briefly.', 'Peynirle ilgili bir soruda kazandınız. Takım arkadaşların seni bara kadar omuzlarında taşıdı. Kısa bir süre.'],
  ['A new team, a good night: three strangers, one of you, and the trophy. You are meeting again next month.', 'Yeni bir takım, güzel bir gece: üç yabancı, bir sen ve kupa. Gelecek ay yine buluşuyorsunuz.'],
  ['You came first, and the quizmaster checked your phones. All clean. Pure genius, it turns out.', 'Birinci oldunuz ve sunucu telefonlarınızı kontrol etti. Hepsi temiz. Demek ki saf dahilik.'],
  ['A question about an old cartoon theme song won it. You sang the answer. That counted.', 'Eski bir çizgi film şarkısıyla ilgili bir soru kazandırdı. Cevabı şarkıyla söyledin. Kabul edildi.'],
  ['You won by half a point after an argument about spelling. The quizmaster gave up and gave it to you.', 'Yazım konusunda bir tartışmadan sonra yarım puan farkla kazandınız. Sunucu pes etti ve puanı size verdi.'],
];
const QUIZ_LOSE: Pair[] = [
  ['Second to last, beaten by a team of retired teachers who did not even confer.', 'Sondan ikinci; birbirine danışmaya bile gerek duymayan emekli öğretmenlerden oluşan bir takıma yenildiniz.'],
  ['You knew the music round. You did not know anything else. Respectable middle.', 'Müzik turunu bildiniz. Başka hiçbir şeyi bilmediniz. Saygın bir orta sıra.'],
  ['You changed a right answer to a wrong one at the last second. Your team has forgiven you. Mostly.', 'Son saniyede doğru bir cevabı yanlışla değiştirdin. Takım seni affetti. Çoğunlukla.'],
  ['Last place, but you won the prize for the best team name. You are taking that.', 'Sonuncu oldunuz ama en iyi takım adı ödülünü aldınız. Bunu da sayıyorsun.'],
  ['Every sports question went to a man at the next table who answered them out loud. Unfair, and also wrong.', 'Bütün spor sorularını yan masadaki bir adam yüksek sesle cevapladı. Haksızlıktı; üstelik yanlıştı.'],
  ['You argued for ten minutes about a capital city and lost the argument, the point and the round.', 'Bir başkent için on dakika tartıştınız; tartışmayı, puanı ve turu kaybettiniz.'],
  ['Your team was distracted by the chips. Excellent chips. Terrible score.', 'Takımın aklı patates kızartmasındaydı. Harika kızartma. Berbat puan.'],
  ['You were winning until the round about football. You are no longer winning.', 'Futbol turuna kadar öndeydiniz. Artık değilsiniz.'],
  ['Your best player went home early. Without her, you knew very little, and proved it.', 'En iyi oyuncunuz erken gitti. O olmadan pek az şey biliyordunuz ve bunu kanıtladınız.'],
  ['Fifth out of nine, which your team has decided to call "the top half".', 'Dokuz takım içinde beşinci; takımın buna "üst yarı" demeye karar verdi.'],
  ['You lost, but you learned that a group of crows is called a murder. A fair trade.', 'Kaybettiniz ama bir karga sürüsüne İngilizcede "cinayet" dendiğini öğrendiniz. Adil bir takas.'],
  ['You knew all the answers on the way home. Every single one.', 'Eve dönerken bütün cevapları biliyordun. Her birini.'],
];
const PARTY_GOOD: Pair[] = [
  ['Thirty people in your home, a playlist that worked, and someone you do not know asleep in the bath at the end. A success.', 'Evinde otuz kişi, tutan bir çalma listesi ve sonunda küvette uyuyan, tanımadığın biri. Başarı.'],
  ['The kitchen was the best room, as always. You talked until three with people you will remember for years.', 'Her zamanki gibi en güzel oda mutfaktı. Yıllarca hatırlayacağın insanlarla sabaha karşı üçe kadar konuştun.'],
  ['Somebody brought a guitar and nobody stopped them. By midnight it was the best thing that had happened all year.', 'Biri gitar getirdi ve kimse durdurmadı. Gece yarısı olduğunda yılın en güzel olayına dönüşmüştü.'],
  ['Your friends from three different parts of your life finally met and got on far too well. They have a group chat without you now.', 'Hayatının üç ayrı döneminden arkadaşların sonunda tanıştı ve fazlasıyla iyi anlaştı. Artık sensiz bir mesaj grupları var.'],
  ['The food ran out at ten. Someone ordered pizza for everyone and refused to take your money. Good people.', 'Yemek saat onda bitti. Biri herkese pizza söyledi ve senden para almayı reddetti. İyi insanlar.'],
  ['You fell asleep on your own sofa at one while the party went on around you. People tucked a blanket over you. A classic.', 'Parti etrafında sürerken saat birde kendi kanepende uyuyakaldın. Birileri üstüne battaniye örttü. Klasik.'],
  ['A slow, warm evening: good music, a balcony and conversations that went somewhere. Nobody wanted to go home.', 'Ağır ağır akan sıcak bir akşam: güzel müzik, bir balkon ve bir yere varan sohbetler. Kimse eve gitmek istemedi.'],
  ['Somebody started a dance-off in the hallway. You did not win, but you were magnificent.', 'Biri koridorda dans yarışması başlattı. Kazanmadın ama muhteşemdin.'],
  ['A small party, eight people and a long table. You laughed so much your face hurt the next day.', 'Küçük bir parti, sekiz kişi ve uzun bir masa. O kadar güldün ki ertesi gün yüzün ağrıdı.'],
  ['Your neighbours came to complain about the noise and stayed until two.', 'Komşuların gürültüden şikâyet etmeye geldi ve saat ikiye kadar kaldı.'],
  ['A themed party that nobody followed except one friend, who came fully dressed as a lighthouse. Legendary.', 'Kimsenin uymadığı temalı bir parti; bir arkadaşın hariç, o da baştan aşağı deniz feneri kılığında geldi. Efsane.'],
  ['Old friends, old songs and a cake that collapsed. You ate it with spoons out of the tin.', 'Eski dostlar, eski şarkılar ve çöken bir pasta. Kalıbın içinden kaşıkla yediniz.'],
  ['You played a board game at one in the morning and it got very competitive. Two friendships survived, just.', 'Gece birde bir kutu oyunu oynadınız ve iş çok kızıştı. İki arkadaşlık kıl payı kurtuldu.'],
  ['The party moved to the roof at midnight. The city lights did the rest.', 'Parti gece yarısı çatıya taşındı. Gerisini şehrin ışıkları halletti.'],
];

// ------------------------------------------------------------------ activities

const fmtNeed = (c: Ctx, usd: number) => c.p.money >= wage(c, usd);
const quietYear = (c: Ctx) => !inMourning(c.s);
const mourning = when((c) => !quietYear(c), 'You are in mourning', 'Yas tutuyorsun');

export const loveNightActivities: ActivityDef[] = [
  {
    id: 'lv_app',
    label: (c) => c.t('Try a dating app', 'Tanışma uygulamasını dene'),
    description: (c) => c.t('Three profiles, one swipe', 'Üç profil, tek kaydırma'),
    group: 'Love',
    minAge: 18,
    jailOk: false,
    available: (c) => single(c) && quietYear(c),
    lockReason: locks(needSingle, mourning),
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
    lockReason: locks(needSingle, mourning, needFriend),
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
    lockReason: locks(needSingle, mourning),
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
    lockReason: locks(needPartner),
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
    lockReason: locks(needPartner),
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
    lockReason: locks(needPartner),
    run: (c) => {
      const p = partnerOf(c)!;
      c.vars.pid = p.person.id;
      c.h.money(-wage(c, 500));
      c.h.closeness(p.person.id, 10);
      c.h.stat('happiness', 6);
      c.h.stat('health', 1);
      return fill(c, pickFrom(c, 'lv_getaway', GETAWAY));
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
    lockReason: locks(needPartner, when((c) => c.h.partner()!.rel.closeness >= 60, 'You two are doing fine', 'Aranız iyi, gerek yok')),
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
    lockReason: locks(mourning),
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
    lockReason: locks(mourning),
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
    lockReason: locks(mourning),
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
    lockReason: locks(mourning, needFriend),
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
    lockReason: locks(mourning, when((c) => c.h.relatives(['friend', 'sibling', 'partner', 'spouse']).length === 0, 'Nobody to invite', 'Çağıracak kimsen yok')),
    run: (c) => {
      c.h.money(-wage(c, 150));
      for (const f of c.h.relatives('friend')) c.h.closeness(f.person.id, 4);
      if (c.rng.chance(0.2)) {
        c.h.money(-wage(c, 100));
        c.h.stat('happiness', 2);
        return rotate(c, 'nl.party.bad', PARTY_BAD, c.s.year);
      }
      c.h.stat('happiness', 6);
      return say(c, 'nl_party', PARTY_GOOD);
    },
  },
];

export const loveNightEvents: EventDef[] = [APP, BLIND, NIGHT, GIFT];

// repetition batch 6: one-line outcomes that came back most often in a life, now turned per life (no rng draw)
const BLIND_NO: Pair[] = [
  ['You said no. Your friend sighed the sigh of the misunderstood matchmaker.', 'Hayır dedin. Arkadaşın, anlaşılmamış çöpçatanların o iç çekişiyle iç çekti.'],
  ['You said no. Your friend said the person was "really very nice" four more times.', 'Hayır dedin. Arkadaşın kişinin "gerçekten çok iyi biri" olduğunu dört kez daha söyledi.'],
  ['You said you were busy. You were busy on the sofa. Your friend suspected as much.', 'Meşgul olduğunu söyledin. Kanepede meşguldün. Arkadaşın da öyle tahmin etmişti.'],
  ['You declined politely. Your friend has started looking for someone even better, which is worrying.', 'Kibarca reddettin. Arkadaşın daha da iyisini aramaya başladı; bu endişe verici.'],
  ['No, thank you. You like to find your own disasters.', 'Hayır, teşekkürler. Felaketlerini kendin bulmayı seviyorsun.'],
];

const APP_DELETE: Pair[] = [
  ['You deleted it. You will meet someone the old way, by spilling coffee on them.', 'Sildin. Biriyle eski usul tanışacaksın: üstüne kahve dökerek.'],
  ['You deleted the app and felt lighter at once. Your thumb kept looking for it for a week.', 'Uygulamayı sildin ve hemen hafifledin. Başparmağın bir hafta boyunca onu aradı.'],
  ['You uninstalled it at midnight with great ceremony. You told a friend, who did the same.', 'Gece yarısı büyük bir törenle kaldırdın. Bir arkadaşına anlattın, o da aynısını yaptı.'],
  ['Deleted. You will try a cooking class instead. People there at least bring food.', 'Silindi. Onun yerine bir yemek kursu deneyeceksin. Oradakiler en azından yiyecek getiriyor.'],
  ['You deleted it after one more look, just to be sure. You were sure.', 'Emin olmak için son bir kez baktıktan sonra sildin. Emindin.'],
];

const PARTY_BAD: Pair[] = [
  ['A great party, until a neighbour complained and someone broke a lamp. You paid for the lamp. Worth it, mostly.', 'Bir komşu şikâyet edip biri lambayı kırana kadar harika bir partiydi. Lambayı sen ödedin. Çoğunlukla değdi.'],
  ['The music was loud, the police were polite, and the party ended at eleven. You paid a fine.', 'Müzik yüksekti, polis kibardı ve parti saat on birde bitti. Ceza ödedin.'],
  ['Someone spilled red wine on the sofa, and someone else tried to fix it with more wine. You bought a new cover.', 'Biri kanepeye kırmızı şarap döktü, bir başkası da daha fazla şarapla düzeltmeye çalıştı. Yeni bir kılıf aldın.'],
  ['A guest brought three uninvited friends, who brought a speaker. You paid to fix the door.', 'Bir misafir davetsiz üç arkadaş getirdi, onlar da bir hoparlör getirdi. Kapının tamirini sen ödedin.'],
  ['The cake fell on the carpet and the dog got there first. The cleaning cost more than the cake.', 'Pasta halıya düştü ve köpek herkesten önce yetişti. Temizlik pastadan pahalıya geldi.'],
  ['The bathroom flooded at midnight and the party moved to the stairwell. The plumber came at nine. You paid.', 'Gece yarısı banyoyu su bastı ve parti merdiven boşluğuna taşındı. Tesisatçı dokuzda geldi. Sen ödedin.'],
];
