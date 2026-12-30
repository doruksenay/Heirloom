import type { ActivityDef, ChoiceDef, Ctx, EventDef } from '../types';
import type { Player, StatKey } from '../../engine/types';
import { wage, earnOrPay } from './util';
import { rotateIndex, say, type Pair } from './lines';
import { stableSeed } from '../../engine/rng';
import { because } from '../locks';
import { plotHere } from '../shared/homestead-plot';

// Holidays, hobbies and nice things (content plan batch 9, free).
// - Holidays: a beach, the snow, a cruise, a trek, a tent, or the whole family to a resort. One roll for a twist.
// - Hobbies: twelve of them, each with a skill 0–100 in p.ext.hobby that grows with practice and opens its own
//   events (a chess tournament, a marathon, a café exhibition...).
// - Things: watches, gold, art, records, stamps, coins, a bag, a boat. Each keeps its price and the year it was
//   bought in p.ext.assets; what it is worth now is worked out from those (no yearly bookkeeping), and can be sold.

// ------------------------------------------------------------------ helpers

type Opt = { id: string; label: Pair; stats?: Partial<Record<StatKey, number>>; usd?: number; result: Pair; tone?: 'good' | 'bad' };
const stats = (c: Ctx, s?: Partial<Record<StatKey, number>>) => {
  for (const [k, d] of Object.entries(s ?? {}) as [StatKey, number][]) c.h.stat(k, d);
};
const out = (c: Ctx) => c.p.jailYears === 0;
const cap = (c: Ctx, t: string) => t.charAt(0).toLocaleUpperCase(c.lang === 'tr' ? 'tr' : 'en') + t.slice(1);
const kidsAtHome = (c: Ctx) => c.h.relatives('child').filter((r) => r.person.deathYear === undefined && c.h.ageOf(r.person) < 18);

// ------------------------------------------------------------------ holidays

interface HolidayDef {
  id: string;
  label: Pair;
  usd: number;
  abroad: boolean;
  minAge?: number;
  /** A holiday on foot or on skis: not offered past this age or below this health (playtest round 7, #73). */
  fit?: { maxAge: number; health: number };
  happy: number;
  health?: number;
  lines: Pair[];
}

const HOLIDAYS: HolidayDef[] = [
  {
    id: 'beach',
    label: ['A week on a beach abroad', 'Yurt dışında bir hafta deniz kenarı'],
    usd: 1400,
    abroad: true,
    happy: 8,
    lines: [
      ['A week of sun, salt and nothing to do. You read three books and remember none of them, in the best way.', 'Bir hafta güneş, tuz ve yapacak hiçbir şey. Üç kitap okudun ve hiçbirini hatırlamıyorsun; en güzel anlamda.'],
      ['Turquoise water, a hammock and grilled fish every night. You came home browner and slower.', 'Turkuaz deniz, bir hamak ve her akşam ızgara balık. Daha esmer ve daha yavaş döndün.'],
      ['Seven days of swimming before breakfast. By the end you had a favourite rock and a nodding friendship with a fisherman.', 'Yedi gün boyunca kahvaltıdan önce yüzdün. Sonunda en sevdiğin bir kaya ve bir balıkçıyla selamlaşacak kadar bir dostluğun vardı.'],
      ['The hotel was nothing special, the sea was everything. You came back with sand in places sand should not be.', 'Otel sıradandı, deniz her şeydi. Kumun olmaması gereken yerlerde kumla döndün.'],
      ['You took a boat to a beach with no road. Three hours there, a picnic and the long blue way back.', 'Yolu olmayan bir plaja tekneyle gittiniz. Orada üç saat, bir piknik ve uzun, masmavi bir dönüş yolu.'],
      ['Afternoon naps, evening walks along the harbour, ice cream twice a day. Your phone stayed in the drawer.', 'Öğleden sonra şekerlemeleri, akşamları limanda yürüyüşler, günde iki dondurma. Telefonun çekmecede kaldı.'],
      ['A storm rolled in on the third day and you watched it from the balcony with a blanket. It was the best night of the week.', 'Üçüncü gün bir fırtına geldi ve battaniyeye sarınıp balkondan izledin. Haftanın en güzel gecesiydi.'],
      ['You learned to snorkel and saw a fish the colour of a highlighter. You told everyone about it, at length.', 'Şnorkelle yüzmeyi öğrendin ve fosforlu kalem renginde bir balık gördün. Herkese uzun uzun anlattın.'],
    ],
  },
  {
    id: 'ski',
    label: ['A ski week in the mountains', 'Dağlarda bir hafta kayak'],
    usd: 1800,
    abroad: true,
    minAge: 12,
    fit: { maxAge: 75, health: 35 },
    happy: 7,
    health: 1,
    lines: [
      ['You fell over forty times on the first day and twice on the last. That is progress.', 'İlk gün kırk kere, son gün iki kere düştün. Buna ilerleme denir.'],
      ['Fresh snow, blue sky and hot chocolate at the top. Your legs complained for a week afterwards.', 'Taze kar, masmavi gökyüzü ve tepede sıcak çikolata. Bacakların bir hafta boyunca şikâyet etti.'],
      ['You took a lesson with a group of six-year-olds. They were better than you and kind about it.', 'Altı yaşındaki çocuklardan oluşan bir grupla ders aldın. Senden iyiydiler ve buna rağmen nazik davrandılar.'],
      ['Fog all week, except one perfect morning when the whole valley shone. That morning paid for everything.', 'Bütün hafta sis, yalnızca bir sabah hariç; o sabah bütün vadi parlıyordu. O sabah her şeye değdi.'],
      ['You spent more time in the mountain café than on the slopes. The soup there was famous for a reason.', 'Pistten çok dağdaki kafede vakit geçirdin. Oranın çorbası boşuna ünlü değildi.'],
      ['You finally made it down a red run without stopping. Nobody saw, so you did it again for witnesses.', 'Sonunda kırmızı pisti durmadan inebildin. Kimse görmedi; sen de şahitler için bir kez daha indin.'],
      ['A week of cold cheeks, warm socks and a chalet that smelled of wood smoke. You slept ten hours every night.', 'Bir hafta soğuk yanaklar, sıcak çoraplar ve odun dumanı kokan bir dağ evi. Her gece on saat uyudun.'],
    ],
  },
  {
    id: 'cruise',
    label: ['A cruise', 'Bir gemi turu'],
    usd: 3200,
    abroad: true,
    minAge: 25,
    happy: 8,
    lines: [
      ['Six ports in ten days and a buffet that never closed. You waved at the shore every morning like royalty.', 'On günde altı liman ve hiç kapanmayan bir açık büfe. Her sabah kıyıya bir kral gibi el salladın.'],
      ['A ship the size of a town. You got lost on it twice, and found a quiet deck that became yours.', 'Bir kasaba büyüklüğünde bir gemi. İki kere kayboldun ve sonunda sana ait olan sessiz bir güverte buldun.'],
      ['You ate dinner at the captain\'s table once, by mistake. The captain was very nice about it.', 'Bir kere yanlışlıkla kaptanın masasında akşam yemeği yedin. Kaptan buna çok nazik davrandı.'],
      ['The sea was rough for two days and calm for eight. You remember the two days better.', 'Deniz iki gün dalgalı, sekiz gün sakindi. O iki günü daha iyi hatırlıyorsun.'],
      ['Every evening there was a show, and every evening you said you would skip it. You went to all of them.', 'Her akşam bir gösteri vardı ve her akşam gitmeyeceğini söyledin. Hepsine gittin.'],
      ['You woke up in a new city every morning. By the end they blurred together into one long, sunny street.', 'Her sabah yeni bir şehirde uyandın. Sonunda hepsi uzun, güneşli tek bir sokakta birbirine karıştı.'],
      ['You made friends with a retired couple from the next cabin. You still send each other postcards.', 'Yan kamaradaki emekli bir çiftle arkadaş oldun. Hâlâ birbirinize kartpostal yolluyorsunuz.'],
    ],
  },
  {
    id: 'trek',
    label: ['A trek far from home', 'Uzaklarda bir doğa yürüyüşü'],
    usd: 2200,
    abroad: true,
    minAge: 18,
    fit: { maxAge: 80, health: 35 },
    happy: 9,
    health: 2,
    lines: [
      ['Ten days on foot through valleys you had only seen on screens. Your boots did not survive. You did.', 'Sadece ekranlarda gördüğün vadilerde on gün yürüdün. Botların dayanmadı. Sen dayandın.'],
      ['Mountain huts, strangers who became friends and a view at the top you will describe for the rest of your life.', 'Dağ evleri, dosta dönüşen yabancılar ve hayatın boyunca anlatacağın bir zirve manzarası.'],
      ['A guide who never stopped singing, a mule called Captain and a sunrise from a pass so high your ears popped.', 'Hiç susmadan şarkı söyleyen bir rehber, Kaptan adında bir katır ve kulaklarını tıkayacak kadar yüksek bir geçitte gün doğumu.'],
      ['You carried too much and threw half of it away by day three. You have never felt lighter.', 'Fazla yük taşıdın ve üçüncü gün yarısını bıraktın. Hiç bu kadar hafif hissetmemiştin.'],
      ['Rain, mud and a blister the size of a coin. On the last day the clouds opened and you forgot all of it.', 'Yağmur, çamur ve madeni para büyüklüğünde bir su toplaması. Son gün bulutlar açıldı ve hepsini unuttun.'],
      ['You slept in a village house where the family cooked for you like a son or daughter come home.', 'Bir köy evinde kaldın; aile sana, eve dönen bir evladı gibi yemek pişirdi.'],
      ['Twelve days without a mirror. You came back thinner, browner and much quieter inside.', 'On iki gün aynasız. Daha zayıf, daha esmer ve içinde çok daha sessiz döndün.'],
    ],
  },
  {
    id: 'camping',
    label: ['Camping, close to home', 'Yakınlarda kamp'],
    usd: 150,
    abroad: false,
    happy: 5,
    health: 1,
    lines: [
      ['A tent, a fire, burnt sausages and more stars than you knew existed.', 'Bir çadır, bir ateş, yanmış sosisler ve var olduğunu bilmediğin kadar çok yıldız.'],
      ['It rained on the second night and the tent leaked. You will tell this story for years and laugh every time.', 'İkinci gece yağmur yağdı ve çadır su aldı. Bunu yıllarca anlatıp her seferinde güleceksin.'],
      ['You forgot the tent pegs and used spoons. It held. You are now an expert.', 'Çadır kazıklarını unuttun ve kaşık kullandın. Dayandı. Artık uzmansın.'],
      ['A lake, a fishing rod and nothing biting. You did not mind at all.', 'Bir göl, bir olta ve hiç vurmayan balıklar. Hiç dert etmedin.'],
      ['You heard something big outside the tent at night. In the morning there were hoofprints and no sleep behind you.', 'Gece çadırın dışında büyük bir şey duydun. Sabah ortada toynak izleri, arkanda da uykusuz bir gece vardı.'],
      ['Coffee on a little stove at dawn, mist on the water and not a sound. You stood still for a long time.', 'Şafakta küçük bir ocakta kahve, suyun üstünde sis ve tek bir ses yok. Uzun süre kıpırdamadan durdun.'],
      ['You cooked everything on the fire and burnt everything a little. It was the best food of the year.', 'Her şeyi ateşte pişirdin ve her şeyi biraz yaktın. Yılın en güzel yemekleriydi.'],
    ],
  },
  {
    id: 'resort',
    label: ['An all-inclusive resort with the kids', 'Çocuklarla her şey dahil bir otel'],
    usd: 2400,
    abroad: true,
    minAge: 20,
    happy: 6,
    lines: [
      ['Kids club, a waterslide and ice cream at every hour. The children say it was the best week of their lives. They may be right.', 'Çocuk kulübü, bir su kaydırağı ve her saat dondurma. Çocuklar hayatlarının en güzel haftası olduğunu söylüyor. Haklı olabilirler.'],
      ['You spent the week counting heads at the pool. They spent it in the pool. Everyone came home happy and sunburnt.', 'Haftayı havuz başında kafa sayarak geçirdin. Onlar havuzda geçirdi. Herkes mutlu ve güneşten kızarmış döndü.'],
      ['The kids made friends with half the hotel by the second day. You made friends with a sunbed.', 'Çocuklar ikinci gün otelin yarısıyla arkadaş olmuştu. Sen de bir şezlongla arkadaş oldun.'],
      ['A week of buffets. Everyone ate pudding for breakfast at least once, including you.', 'Bir hafta açık büfe. Herkes en az bir kere kahvaltıda puding yedi; sen de dahil.'],
      ['The evening disco was terrible and the kids loved it. You were made to dance every night.', 'Akşam diskosu berbattı ve çocuklar bayıldı. Her gece dans etmek zorunda bırakıldın.'],
      ['Someone lost a shoe in the pool, someone lost a tooth at dinner, and everyone came home happy.', 'Biri havuzda ayakkabısını, biri akşam yemeğinde dişini kaybetti; herkes mutlu döndü.'],
      ['You read one whole book while the children were at the kids club. It felt like a miracle.', 'Çocuklar çocuk kulübündeyken koca bir kitap okudun. Mucize gibi geldi.'],
    ],
  },
];

/** One twist in four, the same roll in both languages. */
const TWISTS: { line: Pair; stats?: Partial<Record<StatKey, number>>; usd?: number; abroad?: boolean; warm?: boolean }[] = [
  { line: ['On the first day you fell asleep in the sun and spent the second looking like a tomato.', 'İlk gün güneşte uyuyakaldın, ikinci günü domates gibi geçirdin.'], stats: { health: -1 }, warm: true },
  { line: ['Your suitcase went somewhere else for three days. You bought a shirt with a palm tree on it and kept it.', 'Bavulun üç gün boyunca başka bir yere gitti. Üzerinde palmiye olan bir gömlek aldın ve hâlâ duruyor.'], usd: -80, abroad: true, warm: true },
  { line: ['Something you ate disagreed with you for two days. You know exactly which prawn it was.', 'Yediğin bir şey iki gün boyunca seninle anlaşamadı. Hangi karides olduğunu çok iyi biliyorsun.'], stats: { health: -3 }, warm: true },
  { line: ['A mix-up at the desk gave you the best room in the place. You did not correct them.', 'Resepsiyondaki bir karışıklık yüzünden en güzel oda sana verildi. Düzeltmedin.'], stats: { happiness: 2 } },
  { line: ['A local took you to a place no guidebook knows. You still talk about that dinner.', 'Yerel biri seni hiçbir rehberde olmayan bir yere götürdü. O akşam yemeğinden hâlâ bahsediyorsun.'], stats: { happiness: 2 } },
  { line: ['It rained every single day. You saw a lot of museums and a lot of cafés, and liked it more than you expected.', 'Her gün yağmur yağdı. Bir sürü müze ve bir sürü kafe gördün ve beklediğinden çok sevdin.'] },
];

const holidayCost = (c: Ctx, h: HolidayDef) => {
  // a family pays for everyone at home
  const heads = 1 + (c.h.partner() ? 1 : 0) + kidsAtHome(c).length;
  return wage(c, h.usd * (h.id === 'camping' ? 1 : 0.55 + heads * 0.45));
};

const HOLIDAY: EventDef = {
  id: 'base.lz_holiday',
  category: 'random',
  scheduled: true,
  title: (c) => c.t('Time for a proper holiday.', 'Gerçek bir tatilin zamanı geldi.'),
  text: (c) => {
    const p = c.h.partner();
    const kids = kidsAtHome(c).length;
    if (kids) return c.t('Everyone at home is coming. Where to?', 'Evdeki herkes geliyor. Nereye?');
    if (p) return c.t(`You and ${p.person.firstName}. Where to?`, `Sen ve ${p.person.firstName}. Nereye?`);
    return c.t('Just you, a bag and a free week. Where to?', 'Bir sen, bir çanta ve boş bir hafta. Nereye?');
  },
  choices: [
    ...HOLIDAYS.map(
      (h): ChoiceDef => ({
        id: h.id,
        label: (c) => `${c.t(...h.label)} (${c.h.fmt(holidayCost(c, h))})`,
        hidden: (c) => (h.minAge !== undefined && c.age < h.minAge) || (!!h.fit && (c.age > h.fit.maxAge || c.p.stats.health < h.fit.health)) || (h.id === 'resort' && kidsAtHome(c).length === 0),
        requires: (c) => c.p.money >= holidayCost(c, h),
        requiresLabel: 'Not enough money',
        tone: 'good',
        resolve: (c) => {
          c.h.money(-holidayCost(c, h));
          c.h.stat('happiness', h.happy);
          if (h.health) c.h.stat('health', h.health);
          if (h.abroad) c.h.flag('travelled');
          const p = c.h.partner();
          if (p) c.h.closeness(p.person.id, 4);
          for (const k of kidsAtHome(c)) c.h.closeness(k.person.id, 3);
          const line = say(c, `lz_holiday.${h.id}`, h.lines);
          // one roll for the twist, whatever happens
          const r = c.rng.next();
          const tw = TWISTS[Math.floor(r * 4 * TWISTS.length) % TWISTS.length];
          if (r < 0.25 && (h.abroad || !tw.abroad) && !(tw.warm && h.id === 'ski')) {
            stats(c, tw.stats);
            if (tw.usd) c.h.money(earnOrPay(c, tw.usd));
            return `${line} ${c.t(...tw.line)}`;
          }
          return line;
        },
      }),
    ),
    {
      id: 'home',
      label: (c) => c.t('A week off at home instead', 'Onun yerine evde bir hafta izin'),
      resolve: (c) => {
        c.h.stat('happiness', 2);
        return rotLine(c, 'lz.home', HOME_WEEK);
      },
    },
  ],
};

const rotLine = (c: Ctx, key: string, lines: Pair[]): string => {
  const [en, tr] = lines[rotateIndex(c, key, lines.length, c.s.year)];
  return c.t(en, tr);
};
const HOME_WEEK: Pair[] = [
  ['You took the week off and went nowhere. You slept, cooked, walked, and felt like a tourist in your own street.', 'Bir hafta izin aldın ve hiçbir yere gitmedin. Uyudun, yemek yaptın, yürüdün; kendi sokağında turist gibi hissettin.'],
  ['You stayed home and fixed the squeaky door, the dripping tap and the drawer that never closed. Oddly restful.', 'Evde kalıp gıcırdayan kapıyı, damlayan musluğu ve hiç kapanmayan çekmeceyi tamir ettin. Garip bir şekilde dinlendirici.'],
  ['A week at home with the curtains open and no alarm. You read on the sofa until the light went orange.', 'Perdeler açık, alarm yok, evde bir hafta. Işık turuncuya dönene kadar kanepede kitap okudun.'],
  ['You visited the museum in your own town that you had walked past for years. It was better than you expected.', 'Yıllardır önünden geçtiğin, kendi şehrindeki müzeye gittin. Beklediğinden güzeldi.'],
  ['You spent the week cooking things that take all day. The house smelled wonderful and nobody complained.', 'Haftayı bütün gün süren yemekler pişirerek geçirdin. Ev mis gibi koktu ve kimse şikâyet etmedi.'],
  ['Long walks, short naps and an afternoon in the park with a newspaper. Cheaper than a plane and almost as good.', 'Uzun yürüyüşler, kısa şekerlemeler ve parkta gazeteyle bir öğleden sonra. Uçaktan ucuz, neredeyse onun kadar iyi.'],
  ['You turned your phone off on Monday and back on on Friday. Nothing important had happened. You felt new.', 'Telefonunu pazartesi kapattın, cuma açtın. Önemli hiçbir şey olmamıştı. Yenilenmiş hissettin.'],
  ['You took day trips to places an hour away and came home every night to your own bed. A good compromise.', 'Bir saat uzaklıktaki yerlere günübirlik gittin ve her gece kendi yatağına döndün. İyi bir orta yol.'],
  ['You spent the week sorting old photos into albums. You laughed, cried a little and labelled everything.', 'Haftayı eski fotoğrafları albümlere yerleştirerek geçirdin. Güldün, biraz ağladın ve hepsini etiketledin.'],
  ['A week of breakfasts on the balcony, each one longer than the last.', 'Balkonda kahvaltılarla geçen bir hafta; her biri bir öncekinden uzun.'],
  ['You took the week off and finally read the thick book on your shelf. It was worth the wait.', 'Bir hafta izin aldın ve sonunda rafındaki kalın kitabı okudun. Beklemeye değdi.'],
  ['You spent the week visiting relatives in the same city. Lots of tea, lots of food, lots of advice.', 'Haftayı aynı şehirdeki akrabaları ziyaret ederek geçirdin. Bol çay, bol yemek, bol nasihat.'],
  ['You stayed home and learned to bake bread. By Friday it was edible. By Sunday it was good.', 'Evde kalıp ekmek yapmayı öğrendin. Cumaya kadar yenir oldu. Pazara kadar güzel oldu.'],
  ['A week of sleeping late and going to bed early. Your body said thank you in a language you had forgotten.', 'Geç kalkıp erken yattığın bir hafta. Vücudun unuttuğun bir dilde teşekkür etti.'],
];

// ------------------------------------------------------------------ hobbies

export type HobbyId = 'guitar' | 'piano' | 'painting' | 'chess' | 'running' | 'cooking' | 'photo' | 'garden' | 'knitting' | 'fishing' | 'dance' | 'writing';

interface HobbyDef {
  /** The name, in the nominative: [English, Turkish]. */
  name: Pair;
  /** A practice line. */
  did: Pair[];
  stat: StatKey;
  minAge: number;
}

export const HOBBIES: Record<HobbyId, HobbyDef> = {
  guitar: { name: ['the guitar', 'gitar'], stat: 'happiness', minAge: 8, did: [['You played the guitar until your fingertips went hard. The neighbours have learned the chords too.', 'Parmak uçların sertleşene kadar gitar çaldın. Komşular da akorları öğrendi.'], ['A new song a week on the guitar. Some of them even sounded like the original.', 'Gitarda haftada bir yeni şarkı. Bazıları aslına bile benziyordu.']] },
  piano: { name: ['the piano', 'piyano'], stat: 'smarts', minAge: 6, did: [['Scales every morning on the piano. Boring, then less boring, then something like music.', 'Her sabah piyanoda gamlar. Önce sıkıcı, sonra daha az sıkıcı, sonra müziğe benzer bir şey.'], ['You learned a whole piece on the piano by heart and played it for anyone who sat still.', 'Piyanoda koca bir parçayı ezberledin ve yerinde duran herkese çaldın.']] },
  painting: { name: ['painting', 'resim'], stat: 'happiness', minAge: 6, did: [['You painted the same bowl of fruit eleven times. The eleventh was good.', 'Aynı meyve tabağını on bir kere çizdin. On birincisi güzeldi.'], ['Weekends with watercolours by the window. The kitchen table is permanently a little blue.', 'Hafta sonları pencere kenarında suluboya. Mutfak masası artık hep biraz mavi.']] },
  chess: { name: ['chess', 'satranç'], stat: 'smarts', minAge: 7, did: [['Chess puzzles every night. You now see knights moving when you close your eyes.', 'Her gece satranç problemleri. Gözlerini kapatınca atların hareket ettiğini görüyorsun.'], ['You played chess in the park against the old men. You lost to all of them and learned from each.', 'Parkta yaşlı amcalarla satranç oynadın. Hepsine yenildin ve her birinden bir şey öğrendin.']] },
  running: { name: ['running', 'koşu'], stat: 'health', minAge: 10, did: [['You ran three mornings a week, even in the rain. Especially in the rain, by the end.', 'Haftada üç sabah koştun, yağmurda bile. Sonlara doğru özellikle yağmurda.'], ['A little further every week. Your longest run yet ended with you lying on the grass, grinning.', 'Her hafta biraz daha uzağa. Şimdiye kadarki en uzun koşun çimlere uzanıp sırıtmanla bitti.']] },
  cooking: { name: ['cooking', 'yemek'], stat: 'happiness', minAge: 10, did: [['You cooked your way through half a cookbook. The other half is stuck together with sauce.', 'Bir yemek kitabının yarısını pişirdin. Diğer yarısının sayfaları sosla yapışmış.'], ['A new dish every Sunday. Most were a triumph; one is not spoken of.', 'Her pazar yeni bir yemek. Çoğu zaferdi; biri hakkında konuşulmuyor.']] },
  photo: { name: ['photography', 'fotoğrafçılık'], stat: 'smarts', minAge: 10, did: [['You took two thousand photos this year and kept forty. The forty are good.', 'Bu yıl iki bin fotoğraf çektin ve kırkını sakladın. O kırkı güzel.'], ['Early mornings chasing the light. You now notice shadows everywhere.', 'Işığın peşinde sabahın köründe kalkmalar. Artık her yerde gölgeleri fark ediyorsun.']] },
  garden: { name: ['gardening', 'bahçecilik'], stat: 'health', minAge: 10, did: [['Tomatoes, beans and one stubborn lemon tree in a pot. You talk to all of them.', 'Domates, fasulye ve saksıda inatçı bir limon ağacı. Hepsiyle konuşuyorsun.'], ['Your hands smelled of soil all summer. Every ripe strawberry was a small ceremony.', 'Bütün yaz ellerin toprak koktu. Olgunlaşan her çilek küçük bir törendi.']] },
  knitting: { name: ['knitting', 'örgü'], stat: 'happiness', minAge: 8, did: [['A scarf, then a hat, then a jumper with one arm slightly longer. Everyone got one anyway.', 'Önce bir atkı, sonra bir bere, sonra bir kolu biraz uzun bir kazak. Yine de herkese bir tane düştü.'], ['You knitted on the bus, in queues and during films. Your bag is mostly wool now.', 'Otobüste, kuyruklarda ve film izlerken ördün. Çantan artık çoğunlukla yün.']] },
  fishing: { name: ['fishing', 'balıkçılık'], stat: 'happiness', minAge: 8, did: [['Dawns by the water with a rod and a flask. You caught little and minded less.', 'Elinde bir olta ve termosla su kenarında şafaklar. Az tuttun, hiç dert etmedin.'], ['You learned knots, tides and patience. Mostly patience.', 'Düğümleri, gelgitleri ve sabrı öğrendin. Çoğunlukla sabrı.']] },
  dance: { name: ['dancing', 'dans'], stat: 'looks', minAge: 6, did: [['Two evenings a week at a dance class. You stopped counting the steps out loud in spring.', 'Haftada iki akşam dans dersi. Baharda adımları sesli saymayı bıraktın.'], ['You danced in the kitchen, in the hall and once, unwisely, in a supermarket.', 'Mutfakta, koridorda ve bir kere de, pek akıllıca olmasa da, markette dans ettin.']] },
  writing: { name: ['writing', 'yazarlık'], stat: 'smarts', minAge: 10, did: [['A page every morning before anyone else was up. By December there was a stack.', 'Her sabah herkesten önce kalkıp bir sayfa. Aralık geldiğinde koca bir yığın vardı.'], ['You wrote short stories and read them to nobody. Then to one person. Then to three.', 'Kısa öyküler yazdın ve kimseye okumadın. Sonra bir kişiye. Sonra üç kişiye.']] },
};
export const HOBBY_IDS = Object.keys(HOBBIES) as HobbyId[];

export const hobbies = (p: Player) => (p.ext?.hobby ?? {}) as Partial<Record<HobbyId, number>>;
export const skill = (c: Ctx, id: HobbyId) => hobbies(c.p)[id] ?? 0;
const bestAt = (c: Ctx, ids: HobbyId[], min: number) => ids.filter((id) => skill(c, id) >= min).sort((a, b) => skill(c, b) - skill(c, a))[0];

const LEVEL_LINES: [number, Pair][] = [
  [90, ['At {n}, you are now better than anyone you know.', '{n} konusunda artık tanıdığın herkesten iyisin.']],
  [60, ['You are genuinely good at {n} now. People ask you for advice.', '{n} konusunda artık gerçekten iyisin. İnsanlar sana akıl danışıyor.']],
  [30, ['You are getting decent at {n}. People have stopped wincing.', '{n} konusunda fena değilsin artık. İnsanlar yüzünü buruşturmayı bıraktı.']],
];

/**
 * Lines for every hobby by how far along you are (friend playtest, 2026-12-10: gardening said the same thing every
 * third time, because each hobby had two lines). A beginner gets the hobby's own two lines and eight more; each later
 * stage has eight of its own (repetition batch 5). No line comes back within a stage, and the words move on as the skill grows. {n} is the
 * hobby's name.
 */
const STAGE_LINES: Pair[][] = [
  [
    ['You are still at the stage of {n} where every small thing is a discovery. You discovered several.', '{n} işinde hâlâ her küçük şeyin bir keşif olduğu aşamadasın. Birkaç tane keşfettin.'],
    ['A beginner\'s year of {n}: more mistakes than results, and you enjoyed both.', '{n} için bir acemi yılı: sonuçtan çok hata, ikisinden de keyif aldın.'],
    ['You watched people who are good at {n} and stole one trick from each of them.', '{n} konusunda iyi olanları izledin ve her birinden bir numara aşırdın.'],
    ['{N} took up most of your Sundays. Your hands are learning faster than your head.', '{N} pazarlarının çoğunu aldı. Ellerin kafandan hızlı öğreniyor.'],
    ['You spent more on {n} this year than you will admit. Some of it was even useful.', 'Bu yıl {n} için itiraf edeceğinden fazlasını harcadın. Bir kısmı işe bile yaradı.'],
    ['Every week of {n} brought one small win and two small disasters. The wins are growing.', 'Her hafta {n} konusunda bir küçük başarı ve iki küçük felaket getirdi. Başarılar büyüyor.'],
    ['You found a group of other beginners at {n}. Being bad together is much more fun.', '{n} konusunda başka acemilerden oluşan bir grup buldun. Birlikte kötü olmak çok daha eğlenceli.'],
    ['You nearly gave up on {n} in March. By April you were glad you had not.', 'Martta neredeyse {n} işini bırakıyordun. Nisanda bırakmadığına sevindin.'],
  ],
  [
    ['You can now do things in {n} that you could not do last year. You checked, twice.', 'Artık {n} işinde geçen yıl yapamadığın şeyleri yapabiliyorsun. İki kez kontrol ettin.'],
    ['Somebody asked you a question about {n} and you knew the answer. You enjoyed that far too much.', 'Biri sana {n} hakkında bir şey sordu ve cevabı biliyordun. Bundan fazlasıyla keyif aldın.'],
    ['You set yourself a harder goal in {n} this year, and only half failed.', 'Bu yıl {n} işinde kendine daha zor bir hedef koydun ve sadece yarısında çuvalladın.'],
    ['{N} has become the quiet part of your week that keeps the rest in place.', '{N} haftanın geri kalanını yerinde tutan sessiz kısmı oldu.'],
    ['You had a bad month at {n} and then, suddenly, a very good week.', '{n} konusunda kötü bir ay geçirdin, sonra birden çok iyi bir hafta.'],
    ['You bought better equipment for {n}. It made less difference than you hoped and more than you admit.', '{n} için daha iyi malzeme aldın. Umduğundan az, itiraf ettiğinden fazla fark yarattı.'],
    ['A friend watched you at {n} and asked when you got good. You did not know either.', 'Bir arkadaşın {n} konusunda seni izledi ve ne zaman bu kadar iyi olduğunu sordu. Sen de bilmiyordun.'],
    ['{N} filled the long winter evenings. By spring you were better at it, and calmer.', '{N} kışın uzun akşamlarını doldurdu. Bahar geldiğinde hem daha ustaydın hem daha sakin.'],
  ],
  [
    ['People who know about {n} have started to take you seriously. You pretend not to notice.', '{n} işinden anlayanlar seni ciddiye almaya başladı. Fark etmemiş gibi yapıyorsun.'],
    ['You taught a beginner the basics of {n} and saw yourself ten years ago.', 'Bir acemiye {n} işinin temellerini gösterdin ve on yıl önceki kendini gördün.'],
    ['This year in {n} you made something you are proud of. It is in a place where you can see it.', 'Bu yıl {n} işinde gurur duyduğun bir şey yaptın. Görebileceğin bir yerde duruyor.'],
    ['{N} no longer feels like effort. It feels like coming home.', '{N} artık çaba gibi gelmiyor. Eve dönmek gibi geliyor.'],
    ['Someone offered to pay you for {n}. You said no, and felt ten feet tall.', 'Biri {n} için sana para teklif etti. Hayır dedin ve kendini dev gibi hissettin.'],
    ['You spent a whole weekend on {n} and did not once notice the time passing.', 'Bütün bir hafta sonunu {n} ile geçirdin ve zamanın geçtiğini bir kez bile fark etmedin.'],
    ['Other people\'s mistakes at {n} jump out at you now. Yours too, which is the useful part.', 'Başkalarının {n} konusundaki hataları artık gözüne batıyor. Seninkiler de; işin faydalı kısmı da bu.'],
    ['You made a plan for the next level of {n} and stuck to it. Mostly.', '{n} konusunda bir sonraki seviye için plan yaptın ve ona uydun. Çoğunlukla.'],
  ],
  [
    ['At this point, {n} is part of who you are. Strangers can tell.', 'Bu noktada {n} kim olduğunun bir parçası. Yabancılar bile anlıyor.'],
    ['You no longer practise {n} to get better. You do it because the day is wrong without it.', '{n} işini artık daha iyi olmak için yapmıyorsun. Onsuz gün eksik kalıyor diye yapıyorsun.'],
    ['Someone called you a master of {n}. You laughed, and then kept thinking about it all evening.', 'Biri sana {n} ustası dedi. Güldün, sonra bütün akşam bunu düşündün.'],
    ['You found a new corner of {n} you had never explored. After all these years, it is still surprising you.', '{n} içinde hiç keşfetmediğin yeni bir köşe buldun. Bunca yıldan sonra hâlâ seni şaşırtıyor.'],
    ['You were asked to teach {n} to a small group. Nervous at the start, happy for the rest.', 'Küçük bir gruba {n} öğretmen istendi. Başta heyecanlıydın, sonrası hep keyifti.'],
    ['Young people who take up {n} come to you for advice now. You try very hard not to say "in my day".', '{n} ile uğraşan gençler artık sana akıl danışmaya geliyor. "Bizim zamanımızda" dememek için çok uğraşıyorsun.'],
    ['Some days, even now, {n} goes wrong. You have learned to enjoy those days too.', 'Bazı günler {n} hâlâ ters gidiyor. O günlerden de keyif almayı öğrendin.'],
    ['You looked back at what you did at {n} years ago and smiled at how far you have come.', 'Yıllar önce {n} konusunda yaptıklarına baktın ve ne kadar yol aldığına gülümsedin.'],
  ],
];
const stageOf = (skillNow: number) => (skillNow >= 90 ? 3 : skillNow >= 60 ? 2 : skillNow >= 30 ? 1 : 0);

/** Practise one hobby: the skill grows by 7–11 (more when sharp), with a line when it crosses 30, 60 or 90. */
export function practise(c: Ctx, id: HobbyId): string {
  const h = HOBBIES[id];
  const all = ((c.p.ext ??= {}).hobby ??= {}) as Partial<Record<HobbyId, number>>;
  const before = all[id] ?? 0;
  // friend playtest: "gıdım gıdım ilerliyorum"; a hobby practised once a year now reaches "decent" in about three
  // years and the top in about ten (was 5–9 a year)
  const gain = 7 + c.rng.int(0, 4) + Math.floor(c.p.stats.smarts / 40);
  const now = Math.min(100, before + gain);
  all[id] = now;
  c.h.stat(h.stat, 2);
  if (h.stat !== 'happiness') c.h.stat('happiness', 1);
  const name = c.t(h.name[0], h.name[1]);
  const capName = name.charAt(0).toLocaleUpperCase(c.lang === 'tr' ? 'tr' : 'en') + name.slice(1);
  const stage = stageOf(before);
  // the hobby's own lines belong to the first stage; each later stage has its own eight, never repeated within the stage
  const pool: Pair[] = [...(stage === 0 ? h.did : []), ...STAGE_LINES[stage].map(([en, tr]): Pair => [en.replace('{n}', h.name[0]).replace('{N}', cap(c, h.name[0])), tr.replace('{n}', h.name[1]).replace('{N}', h.name[1].charAt(0).toLocaleUpperCase('tr') + h.name[1].slice(1))])];
  const line = say(c, `lz_hobby.${id}.${stage}`, pool, pool.length - 1);
  const lvl = LEVEL_LINES.find(([n]) => before < n && now >= n);
  // the skill is shown after every practice, so the progress is visible
  const tag = ` (${capName} ${now}/100)`;
  if (!lvl) return line + tag;
  const extra = c.t(...lvl[1]).replace('{n}', name);
  return `${line} ${extra.charAt(0).toLocaleUpperCase(c.lang === 'tr' ? 'tr' : 'en')}${extra.slice(1)}${tag}`;
}

const HOBBY: EventDef = {
  id: 'base.lz_hobby',
  category: 'random',
  scheduled: true,
  setup: (c) => {
    // the hobbies you have (best first), then new ones picked at random, four in all
    const have = HOBBY_IDS.filter((id) => skill(c, id) > 0).sort((a, b) => skill(c, b) - skill(c, a)).slice(0, 3);
    const fresh = HOBBY_IDS.filter((id) => !have.includes(id) && c.age >= HOBBIES[id].minAge);
    while (have.length < 4 && fresh.length) have.push(fresh.splice(c.rng.int(0, fresh.length - 1), 1)[0]);
    have.forEach((id, i) => (c.vars[`h${i}`] = id));
  },
  title: (c) => c.t('Time for a hobby.', 'Bir hobiye vakit ayır.'),
  text: (c) => c.t('Something just for you, with no boss and no marks.', 'Sadece senin için; patronu da notu da olmayan bir şey.'),
  choices: [
    ...[0, 1, 2, 3].map(
      (i): ChoiceDef => ({
        id: `h${i}`,
        hidden: (c) => c.vars[`h${i}`] === undefined,
        label: (c) => {
          const id = c.vars[`h${i}`] as HobbyId | undefined;
          if (!id) return '-';
          const [en, tr] = HOBBIES[id].name;
          const s = skill(c, id);
          const name = c.t(en.replace(/^the /, ''), tr);
          const cap = name.charAt(0).toLocaleUpperCase(c.lang === 'tr' ? 'tr' : 'en') + name.slice(1);
          return s > 0 ? `${cap} (${s}/100)` : c.t(`Try ${en.replace(/^the /, '')}`, `${cap} dene`);
        },
        resolve: (c) => practise(c, (c.vars[`h${i}`] as HobbyId) ?? 'running'),
        // a keen gardener with the Homestead pack hears of a plot (the "take on a vegetable plot" goal had no way in
        // but a rare random event; a friend gardened for years waiting for it)
        next: (c) =>
          c.vars[`h${i}`] === 'garden' && c.s.enabledPacks.includes('homestead') && skill(c, 'garden') >= 20 && c.age >= 20 && !('home_plot' in c.p.flags) && c.p.eventLastAge['hs.plot'] === undefined
            ? 'hs.plot'
            : undefined,
      }),
    ),
    { id: 'rest', label: (c) => c.t('Not this year', 'Bu yıl değil'), resolve: (c) => rotLine(c, 'lz.hobby.rest', HOBBY_REST) },
  ],
};

// ------------------------------------------------------------------ things you own

export type AssetKind = 'watch' | 'gold' | 'print' | 'painting' | 'records' | 'stamps' | 'coins' | 'bag' | 'sailboat' | 'motorboat' | 'find';
interface AssetDef {
  name: Pair;
  usd: number;
  /** Yearly drift of the value, and how far one year's price can swing around it. */
  drift: number;
  spread: number;
  happy: number;
  group: 'wear' | 'art' | 'collect' | 'boat';
  /** Turkish object form, "yelkenlini sattın" (playtest round 2, #24: "Küçük bir yelkenli … sattın"). */
  trAcc: string;
}
export const ASSETS: Record<AssetKind, AssetDef> = {
  watch: { name: ['a good watch', 'iyi bir saat'], usd: 1500, drift: 1.01, spread: 0.25, happy: 3, group: 'wear', trAcc: 'saatini' },
  gold: { name: ['a gold necklace', 'altın bir kolye'], usd: 2500, drift: 1.04, spread: 0.15, happy: 3, group: 'wear', trAcc: 'altın kolyeni' },
  bag: { name: ['a designer bag', 'markalı bir çanta'], usd: 2000, drift: 0.96, spread: 0.3, happy: 3, group: 'wear', trAcc: 'markalı çantanı' },
  print: { name: ['a signed print', 'imzalı bir baskı'], usd: 400, drift: 1.02, spread: 0.4, happy: 2, group: 'art', trAcc: 'imzalı baskını' },
  painting: { name: ['a painting by a young local artist', 'genç bir yerel sanatçının tablosu'], usd: 1200, drift: 1.03, spread: 1, happy: 3, group: 'art', trAcc: 'genç yerel sanatçının tablosunu' },
  records: { name: ['a box of rare records', 'bir kutu nadir plak'], usd: 600, drift: 1.05, spread: 0.5, happy: 3, group: 'collect', trAcc: 'nadir plaklarını' },
  stamps: { name: ['a stamp collection', 'bir pul koleksiyonu'], usd: 800, drift: 1.02, spread: 0.5, happy: 2, group: 'collect', trAcc: 'pul koleksiyonunu' },
  coins: { name: ['a set of old coins', 'eski sikkelerden bir set'], usd: 1000, drift: 1.03, spread: 0.4, happy: 2, group: 'collect', trAcc: 'eski sikkelerini' },
  sailboat: { name: ['a small sailboat', 'küçük bir yelkenli'], usd: 15000, drift: 0.93, spread: 0.2, happy: 6, group: 'boat', trAcc: 'küçük yelkenlini' },
  motorboat: { name: ['a motorboat', 'bir sürat teknesi'], usd: 40000, drift: 0.9, spread: 0.15, happy: 7, group: 'boat', trAcc: 'sürat tekneni' },
  // a market find from the haggling mini-game (base/minigames.ts): its own name on the asset, never in the shop
  find: { name: ['a market find', 'pazardan bir parça'], usd: 400, drift: 1.01, spread: 0.3, happy: 2, group: 'collect', trAcc: 'pazardan aldığın parçayı' },
};
export const ASSET_KINDS = Object.keys(ASSETS) as AssetKind[];
/** What the shop offers (a market find comes only from haggling). */
const SHOP_KINDS = ASSET_KINDS.filter((k) => k !== 'find');
export const MAX_ASSETS = 8;

export interface Asset {
  kind: AssetKind;
  /** Price paid, local money. */
  price: number;
  year: number;
  /** Fixed per item: the year-to-year swing of its price. */
  seed: number;
  /** Set by events: an appraisal, a famous artist, damage. */
  mult?: number;
  /** Its own name (a market find), instead of the kind's, and its Turkish object form. */
  name?: Pair;
  acc?: string;
  /**
   * Standard-collection cap (Tur 3 economy, Doruk 2026-12-15), both optional so older saves load as they are.
   * capSeen: the cap has met this thing. held: an old thing that was already above the cap when the cap first met it
   * keeps that value (no cut on an old save); it only stops growing.
   */
  capSeen?: 1;
  held?: number;
  /**
   * Category valuation (Economy V2 "things", Doruk 2026-12-15), both optional so older saves load as they are.
   * cat: the category model has met this thing (every kind; set when it is bought, or at the start of the first year
   * for an old or inherited thing). cv: an old thing whose value on the old formula (v) differed from the model's (m)
   * in the year the model met it (y); the difference fades by CONVERGE a year (no one-year cut).
   */
  cat?: 1;
  cv?: { v: number; m: number; y: number };
}
/** The name of one owned thing. */
export const assetPair = (a: Asset): Pair => a.name ?? ASSETS[a.kind].name;
export const assets = (p: Player) => (p.ext?.assets ?? []) as Asset[];

/**
 * Standard collections (records, stamps, coins, market finds: the 'collect' group) stop growing at THING_CAP × the
 * price paid (Tur 3 economy v2, 1,000-seed sim: a record box reached ₺134,454 billion by generation 10 on the old
 * formula). The cap is a fixed number from the list price, never from the revalued thing; the yearly swing still moves
 * the price under it, and event multipliers (an appraisal, a lucky market find) come on top. Every other kind has its
 * own category model (thingModel below).
 */
export const THING_CAP = 3;
export const isStandardCollection = (kind: AssetKind) => ASSETS[kind].group === 'collect';

/**
 * What it would sell for this year. A thing the category model has not met yet (an old save, before its first new
 * year) keeps the old formula; after that its category decides (thingModel), and an old thing's own number fades into
 * the model's over the years (cv).
 */
export function assetValue(a: Asset, year: number): number {
  if (!a.cat) return legacyValue(a, year);
  let v = thingModel(a, year) * Math.min(a.mult ?? 1, MULT_MAX);
  if (a.cv) {
    // above the model: a fixed sum that fades (it does not ride the gold or art market); below it: a share that fades
    const fade = Math.pow(CONVERGE, Math.max(0, year - a.cv.y));
    v = a.cv.v >= a.cv.m ? v + (a.cv.v - a.cv.m) * fade : v * (1 + (a.cv.v / a.cv.m - 1) * fade);
  }
  return Math.max(1, Math.round(v));
}
/** The formula before Economy V2 "things": drift since the purchase, the swing, the collection cap, every event. */
export function legacyValue(a: Asset, year: number): number {
  return Math.max(1, Math.round(assetBase(a, year) * (a.mult ?? 1)));
}
/** The value before event multipliers: drift and swing, under the cap for a standard collection. */
function assetBase(a: Asset, year: number): number {
  const raw = driftValue(a, year);
  if (!isStandardCollection(a.kind) || !a.capSeen) return raw;
  const cap = THING_CAP * a.price;
  return Math.min(raw, a.held !== undefined ? Math.max(cap, a.held) : cap);
}
/** A fixed 0..1 number per thing and year: the year-to-year swing of its price (no game RNG). */
const swingHash = (a: Asset, years: number) => Math.abs(Math.sin(a.seed * 12.9898 + years * 78.233) * 43758.5453) % 1;
function driftValue(a: Asset, year: number): number {
  const d = ASSETS[a.kind];
  const years = Math.max(0, year - a.year);
  const swing = years === 0 ? FRESH : 1 + (swingHash(a, years) - 0.5) * d.spread;
  return a.price * Math.pow(d.drift, years) * swing;
}

// ------------------------------------------------------------------ category valuation (Economy V2 "things")
//
// Before-sim 2026-12-15: gold (×1.04 a year), art (×1.02–1.03) and watches (×1.01) compounded with no end and passed
// to the heir with their purchase year; 55% of all net worth was things, a 45K TL gold necklace was worth 885M TL
// after ~280 years. Each kind now has its category's model, every number relative to the price paid (so it works in
// every country) and none of it from the game's dice (stableSeed): nothing can grow without limit.
//  gold      one world gold price, mean-reverting around its long-run real level and bounded (×0.5–×2): the necklace
//            is the same gold, so it is worth what was paid (less the jeweller's margin) × the index since then.
//  art       the artist's tier, fixed per piece: most end up worth a fraction of the price, a few climb (a recognised
//            or breakout artist). The value converges to the tier's level; an art-market index moves it a little.
//  luxury    watches and bags lose value toward a floor; a collectible piece (a classic watch, a vintage bag) climbs
//            slowly to its collector price and stays there.
//  standard  records, stamps, coins, market finds: the 3× cap of #122, unchanged.
//  boat      as before (they lose value every year).
// Event multipliers (appraisal, a famous artist, damage) still apply, at most MULT_MAX in all.

export type ThingCategory = 'gold' | 'art' | 'luxury' | 'standard' | 'boat';
export const THING_CATEGORY: Record<AssetKind, ThingCategory> = {
  gold: 'gold',
  print: 'art',
  painting: 'art',
  watch: 'luxury',
  bag: 'luxury',
  records: 'standard',
  stamps: 'standard',
  coins: 'standard',
  find: 'standard',
  sailboat: 'boat',
  motorboat: 'boat',
};
/** What a thing resells for the year it is bought (the shop's and the jeweller's margin), as before. */
export const FRESH = 0.85;
/** Event multipliers on a thing (appraisals, a famous artist, damage) count at most this much in all. */
export const MULT_MAX = 9;
/** An old thing's own number (from before this model) fades into the model's: the gap keeps 80% a year (89% gone in
 * 10 years, 99% in 20). */
export const CONVERGE = 0.8;

/** Tier of a piece: the chance (shares add up to 1) and the multiple of the price paid it settles at. */
interface Tier {
  share: number;
  at: number;
}
interface CategoryCurve {
  /** Years over which the value moves most of the way (63%) from FRESH to the tier's level. */
  tau: number;
  /** Share of the old yearly swing (ASSETS spread) kept around the curve. */
  swing: number;
  tiers: Tier[];
}
/**
 * Art and luxury curves (proposals; expected long-run multiple in brackets). Most pieces lose value, a few gain.
 * painting [0.89]: unknown 0.25 · local name 0.8 · recognised 2.5 · breakout 8
 * print [0.57]: 0.2 · 0.6 · 1.5 · 4
 * watch [0.53]: ordinary 0.3 · good brand 0.7 · collectible 1.6
 * bag [0.27]: 0.15 · 0.5 · 1.2
 */
export const CURVES: Record<'painting' | 'print' | 'watch' | 'bag', CategoryCurve> = {
  painting: { tau: 12, swing: 0.5, tiers: [{ share: 0.6, at: 0.25 }, { share: 0.25, at: 0.8 }, { share: 0.12, at: 2.5 }, { share: 0.03, at: 8 }] },
  print: { tau: 12, swing: 0.5, tiers: [{ share: 0.65, at: 0.2 }, { share: 0.25, at: 0.6 }, { share: 0.09, at: 1.5 }, { share: 0.01, at: 4 }] },
  watch: { tau: 15, swing: 0.5, tiers: [{ share: 0.6, at: 0.3 }, { share: 0.3, at: 0.7 }, { share: 0.1, at: 1.6 }] },
  bag: { tau: 8, swing: 0.5, tiers: [{ share: 0.75, at: 0.15 }, { share: 0.2, at: 0.5 }, { share: 0.05, at: 1.2 }] },
};
/** A fixed 0..1 number for a key: stableSeed, then a full avalanche (murmur3 fmix32), so near keys spread evenly. */
export function unitHash(key: string): number {
  let h = stableSeed(key);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}
/** The level a piece settles at (its tier), fixed by its kind and seed. */
export function thingTier(a: Asset): number {
  const curve = CURVES[a.kind as keyof typeof CURVES];
  if (!curve) return 1;
  const u = unitHash(`thing:${a.kind}:${a.seed}`);
  let acc = 0;
  for (const t of curve.tiers) if (u < (acc += t.share)) return t.at;
  return curve.tiers[curve.tiers.length - 1].at;
}

/** A bounded, mean-reverting price index: a latent AR(1) walk squeezed into ×e^−band … ×e^band (tanh). */
interface IndexDef {
  key: string;
  keep: number;
  vol: number;
  band: number;
}
/** Gold: one world price; long-run sd of the latent ≈ 0.23, bounded ×0.5–×2 around the long-run real price. */
export const GOLD_INDEX: IndexDef = { key: 'gold', keep: 0.9, vol: 0.1, band: Math.log(2) };
/** Art market demand: calmer, bounded ×0.7–×1.42. */
export const ART_INDEX: IndexDef = { key: 'art', keep: 0.85, vol: 0.06, band: 0.35 };
/** First year of every index: the game's first year (engine/game.ts START_YEAR); in it and before it the level is 1. */
const INDEX_FROM = 2026;
const indexMemo = new Map<string, number[]>();
/** A fixed normal draw for (key, year), from stableSeed: no game RNG. */
function shock(key: string, year: number): number {
  const u1 = unitHash(`${key}:${year}:a`) + 0.5 / 2 ** 32;
  const u2 = unitHash(`${key}:${year}:b`);
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}
export function indexLevel(def: IndexDef, year: number): number {
  if (year <= INDEX_FROM) return 1;
  let xs = indexMemo.get(def.key);
  if (!xs) indexMemo.set(def.key, (xs = [0]));
  for (let y = INDEX_FROM + xs.length; y <= year; y++) xs.push(def.keep * xs[xs.length - 1] + def.vol * shock(def.key, y));
  return Math.exp(def.band * Math.tanh(xs[year - INDEX_FROM] / def.band));
}
export const goldIndex = (year: number) => indexLevel(GOLD_INDEX, year);
export const artIndex = (year: number) => indexLevel(ART_INDEX, year);

/** The category model's value (before event multipliers and an old thing's fading gap). */
export function thingModel(a: Asset, year: number): number {
  const cat = THING_CATEGORY[a.kind];
  const years = Math.max(0, year - a.year);
  if (cat === 'standard') return assetBase(a, year);
  if (cat === 'boat') return driftValue(a, year);
  if (cat === 'gold') return a.price * FRESH * (goldIndex(year) / goldIndex(a.year));
  const curve = CURVES[a.kind as keyof typeof CURVES];
  const at = thingTier(a);
  const level = at + (FRESH - at) * Math.exp(-years / curve.tau);
  const swing = years === 0 ? 1 : 1 + (swingHash(a, years) - 0.5) * ASSETS[a.kind].spread * curve.swing;
  const market = cat === 'art' ? artIndex(year) / artIndex(a.year) : 1;
  return a.price * level * swing * market;
}

/**
 * Once a year before anything is valued (engine/game.ts ageUp) and when a thing is bought: the standard-collection
 * cap (#122) and the category model meet each thing once. A thing bought this year joins the model as it is (the same
 * number). An older one (an old save, an inherited thing from an old save) keeps this year's old number and the gap to
 * the model fades by CONVERGE a year (cv): no sale, no cut, no RNG.
 */
export function capThings(p: Player, year: number): void {
  for (const a of assets(p)) {
    if (!a.capSeen && isStandardCollection(a.kind)) {
      const raw = driftValue(a, year);
      if (raw > THING_CAP * a.price) a.held = raw;
      a.capSeen = 1;
    }
    if (a.cat) continue;
    if (a.year < year) {
      const m = thingModel(a, year) * Math.min(a.mult ?? 1, MULT_MAX);
      const v = legacyValue(a, year);
      if (m > 0 && Math.abs(v - m) > 0.5) a.cv = { v, m, y: year };
    }
    a.cat = 1;
  }
}
const assetName = (c: Ctx, a: Asset | undefined, fallback: Pair = ['it', 'onu']) => (a ? c.t(...assetPair(a)) : c.t(...fallback));
const stripArticle = (s: string) => s.replace(/^(a|an) /, '');

const SHOP: EventDef = {
  id: 'base.lz_shop',
  category: 'money',
  scheduled: true,
  setup: (c) => {
    const pool = SHOP_KINDS.slice();
    for (let i = 0; i < 4; i++) c.vars[`k${i}`] = pool.splice(c.rng.int(0, pool.length - 1), 1)[0];
  },
  title: (c) => c.t('Something nice for yourself.', 'Kendine güzel bir şey.'),
  text: (c) => c.t('You have a little put by, and a few things have caught your eye.', 'Bir kenarda biraz paran var ve birkaç şey gözüne çarptı.'),
  choices: [
    ...[0, 1, 2, 3].map(
      (i): ChoiceDef => ({
        id: `k${i}`,
        label: (c) => {
          const k = c.vars[`k${i}`] as AssetKind;
          const [en, tr] = ASSETS[k].name;
          const tx = c.t(stripArticle(en), tr.replace(/^bir /, ''));
          return `${tx.charAt(0).toLocaleUpperCase(c.lang === 'tr' ? 'tr' : 'en')}${tx.slice(1)} (${c.h.fmt(wage(c, ASSETS[k].usd))})`;
        },
        requires: (c) => {
          const d = ASSETS[c.vars[`k${i}`] as AssetKind];
          return !!d && c.p.money >= wage(c, d.usd) && assets(c.p).length < MAX_ASSETS;
        },
        requiresLabel: 'Not enough money',
        resolve: (c) => {
          const k = c.vars[`k${i}`] as AssetKind;
          const price = wage(c, ASSETS[k].usd);
          c.h.money(-price);
          c.h.stat('happiness', ASSETS[k].happy);
          (((c.p.ext ??= {}).assets ??= []) as Asset[]).push({ kind: k, price, year: c.s.year, seed: c.rng.int(1, 9999) });
          capThings(c.p, c.s.year);
          return cap(c, say(c, `lz_shop.${ASSETS[k].group}`, BUY_LINES[ASSETS[k].group]).replace('{x}', c.t(...ASSETS[k].name)));
        },
      }),
    ),
    { id: 'none', label: (c) => c.t('Keep the money', 'Para cepte kalsın'), resolve: (c) => rotLine(c, 'lz.shopnone', SHOP_NONE) },
  ],
};

const BUY_LINES: Record<AssetDef['group'], Pair[]> = {
  wear: [
    ['You bought {x}. You checked it in every shop window on the way home.', '{x} aldın. Eve dönerken her vitrinde ona baktın.'],
    ['You bought {x}, and wore it to dinner the same night.', '{x} aldın ve aynı akşam onunla yemeğe çıktın.'],
    ['You bought {x}. Someone at work asked where it came from, and you pretended not to remember.', '{x} aldın. İşte biri nereden aldığını sordu; hatırlamıyormuş gibi yaptın.'],
    ['You bought {x} and kept the box, just in case. The box is in a cupboard, being admired.', '{x} aldın ve kutusunu da sakladın, ne olur ne olmaz. Kutu bir dolapta takdir edilmeyi bekliyor.'],
    ['You bought {x}. It felt like a reward for a year nobody else saw.', '{x} aldın. Başka kimsenin görmediği bir yılın ödülü gibi geldi.'],
    ['You bought {x} on the way home from a hard day. It fixed nothing and helped anyway.', 'Zor bir günün sonunda eve dönerken {x} aldın. Hiçbir şeyi düzeltmedi ama yine de iyi geldi.'],
  ],
  art: [
    ['You bought {x} and spent a whole evening choosing the right wall.', '{x} aldın ve doğru duvarı seçmek için koca bir akşam harcadın.'],
    ['You bought {x}. Guests now stand in front of it and nod.', '{x} aldın. Misafirler artık önünde durup başını sallıyor.'],
    ['You bought {x}. Every morning it looks slightly different, depending on the light.', '{x} aldın. Her sabah ışığa göre biraz farklı görünüyor.'],
    ['You bought {x} and moved it to four rooms before it found its home.', '{x} aldın ve yerini bulana kadar dört odada gezdirdin.'],
    ['You bought {x}. The artist wrote a short thank-you note on the back. You read it more than you look at the front.', '{x} aldın. Sanatçı arkasına kısa bir teşekkür notu yazmış. Önüne baktığından çok o notu okuyorsun.'],
  ],
  collect: [
    ['You bought {x} and catalogued it the same night, with gloves on.', '{x} aldın ve aynı gece eldivenle tek tek kayda geçirdin.'],
    ['You bought {x}. It is the start of something, you can feel it.', '{x} aldın. Bir şeyin başlangıcı bu, hissediyorsun.'],
    ['You bought {x} from a dealer who talked about it for an hour. You would have paid for the talk alone.', '{x} bir saat boyunca ondan bahseden bir satıcıdan aldın. Sırf o sohbet için bile öderdin.'],
    ['You bought {x} and found a shelf for it that was clearly waiting.', '{x} aldın ve belli ki onu bekleyen bir raf buldun.'],
    ['You bought {x}. Your family does not understand, and that is part of the pleasure.', '{x} aldın. Ailen anlamıyor; zevkin bir kısmı da bu.'],
  ],
  boat: [
    ['You bought {x}. You named it after someone you love, and painted the name on yourself, a little crooked.', '{x} aldın. Ona sevdiğin birinin adını verdin ve adı kendin, biraz yamuk yazdın.'],
    ['You bought {x}. The day you took it out, you laughed out loud at nothing.', '{x} aldın. Denize açıldığın gün hiçbir şeye yüksek sesle güldün.'],
  ],
};

const SHOP_NONE: Pair[] = [
  ['You looked, you touched, you walked away. Your bank account sent a silent thank-you.', 'Baktın, dokundun, çekip gittin. Banka hesabın sessizce teşekkür etti.'],
  ['You tried everything on and bought nothing. The shop assistant was not surprised.', 'Her şeyi denedin ve hiçbir şey almadın. Tezgâhtar hiç şaşırmadı.'],
  ['You put it in the basket, walked around the shop twice and put it back. Willpower, this year.', 'Sepete koydun, dükkânı iki kere dolaştın ve geri bıraktın. Bu yıl irade kazandı.'],
  ['You decided to wait for the sales. By the sales you had forgotten what you wanted.', 'İndirimleri beklemeye karar verdin. İndirimler geldiğinde ne istediğini unutmuştun.'],
  ['You walked out with nothing but a coffee. It was a very good coffee.', 'Elinde yalnızca bir kahveyle çıktın. Çok güzel bir kahveydi.'],
  ['You asked yourself if you really needed it. The honest answer saved you a lot of money.', 'Gerçekten ihtiyacın var mı diye kendine sordun. Dürüst cevap sana epey para kazandırdı.'],
  ['Window shopping only. You picked out a whole new life and left it behind the glass.', 'Yalnızca vitrin gezdin. Koca bir yeni hayat seçtin ve camın arkasında bıraktın.'],
  ['You found the perfect thing, checked the price tag and found the perfect reason not to buy it.', 'Mükemmel şeyi buldun, etikete baktın ve onu almamak için mükemmel bir sebep buldun.'],
  ['You left the shop with a bag. It held the receipt for something you returned.', 'Dükkândan bir poşetle çıktın. İçinde iade ettiğin bir şeyin fişi vardı.'],
  ['You talked yourself out of it in the queue. The person behind you bought it instead.', 'Kuyrukta kendini vazgeçirdin. Onun yerine arkandaki kişi aldı.'],
  ['You browsed for an hour, bought a pair of socks and called it a successful day.', 'Bir saat dolaştın, bir çift çorap aldın ve buna başarılı bir gün dedin.'],
  ['The shop was too crowded and the music too loud. You left and went for a walk instead.', 'Dükkân çok kalabalık, müzik çok yüksekti. Çıkıp onun yerine yürüyüşe gittin.'],
];
const KEEP_LINES: Pair[] = [
  ['You thanked the dealer and kept it all. Some things are not for sale, at least not this year.', 'Alım satımcıya teşekkür edip hepsini sakladın. Bazı şeyler satılık değil; en azından bu yıl.'],
  ['The dealer named a price and you heard yourself say no before you had thought about it.', 'Alım satımcı bir fiyat söyledi ve daha düşünmeden hayır dediğini duydun.'],
  ['You kept everything. Each thing came with a memory, and the memories were not on the price list.', 'Hepsini sakladın. Her eşyanın bir anısı vardı ve anılar fiyat listesinde yoktu.'],
  ['You said you would think about it. You both knew you would not sell.', 'Düşüneceğini söyledin. İkiniz de satmayacağını biliyordunuz.'],
  ['You put everything back where it was and dusted it while you were there.', 'Her şeyi yerine koydun ve hazır elin değmişken tozunu da aldın.'],
  ['The offer was fair. You kept it all anyway. Money is easier to find than these things.', 'Teklif adildi. Yine de hepsini sakladın. Para bulmak bu eşyaları bulmaktan kolay.'],
];
const KEEP_ALL: ChoiceDef = {
  id: 'keep',
  label: (c) => c.t('Keep everything', 'Hepsi kalsın'),
  resolve: (c) => rotLine(c, 'lz.keepall', KEEP_LINES),
};
const SELL: EventDef = {
  id: 'base.lz_sell',
  category: 'money',
  scheduled: true,
  title: (c) => c.t('Your things, and what they are worth now.', 'Eşyaların ve bugünkü değerleri.'),
  text: (c) => c.t('A dealer looked everything over and named a price for each.', 'Bir alım satımcı her şeye baktı ve her biri için bir fiyat söyledi.'),
  choices: [
    ...[0, 1, 2, 3, 4, 5, 6, 7].map(
      (i): ChoiceDef => ({
        id: `a${i}`,
        hidden: (c) => !assets(c.p)[i],
        label: (c) => {
          const a = assets(c.p)[i];
          if (!a) return '-';
          const v = assetValue(a, c.s.year);
          const [en, tr] = assetPair(a);
          const tx = c.t(`Sell ${en}`, `Sat: ${tr}`);
          const tag = c.t(`${c.h.fmt(v)}, you paid ${c.h.fmt(a.price)}`, `${c.h.fmt(v)}, ${c.h.fmt(a.price)} ödemiştin`);
          return `${tx.charAt(0).toLocaleUpperCase(c.lang === 'tr' ? 'tr' : 'en')}${tx.slice(1)} (${tag})`;
        },
        resolve: (c) => {
          const list = assets(c.p);
          const a = list[i];
          if (!a) return c.t('Nothing to sell.', 'Satacak bir şey yok.');
          const v = assetValue(a, c.s.year);
          list.splice(i, 1);
          c.h.money(v);
          const name = c.t(assetPair(a)[0], a.acc ?? ASSETS[a.kind].trAcc);
          return cap(c, sold(c, name, v, a.price));
        },
      }),
    ),
    KEEP_ALL,
  ],
};
function sold(c: Ctx, name: string, v: number, price: number): string {
  if (v >= price * 1.5) return c.t(`You sold ${name} for ${c.h.fmt(v)}. You bought it for ${c.h.fmt(price)}. Taste, it turns out, pays.`, `${name} ${c.h.fmt(v)} karşılığında sattın. ${c.h.fmt(price)} vermiştin. Zevkin karşılığı varmış.`);
  if (v >= price) return c.t(`You sold ${name} for ${c.h.fmt(v)}, a little more than you paid.`, `${name} ${c.h.fmt(v)} karşılığında sattın; verdiğinden biraz fazlasına.`);
  return c.t(`You sold ${name} for ${c.h.fmt(v)}. Less than you paid, but you had the years with it.`, `${name} ${c.h.fmt(v)} karşılığında sattın. Verdiğinden az, ama onunla geçen yıllar senindi.`);
}

// ------------------------------------------------------------------ random events: hobbies and things

const stake = (c: Ctx, o: Opt) => {
  stats(c, o.stats);
  if (o.usd) c.h.money(earnOrPay(c, o.usd));
  return c.t(...o.result);
};

/** A hobby event: fires when one of `ids` is at `min` or above; `best` in vars names that hobby. */
function hobbyEvent(e: {
  id: string;
  ids: HobbyId[];
  min: number;
  ages?: [number, number];
  title: Pair;
  text: Pair;
  /** Odds of the good result of `go`, from the skill (0–100). */
  odds: (s: number) => number;
  go: { label: Pair; win: Omit<Opt, 'id' | 'label'>; lose: Omit<Opt, 'id' | 'label'> };
  no: { label: Pair; result: Pair };
}): EventDef {
  return {
    id: `base.lz_${e.id}`,
    category: 'random',
    minAge: e.ages?.[0] ?? 10,
    maxAge: e.ages?.[1],
    once: true,
    weight: (c) => (out(c) && bestAt(c, e.ids, e.min) ? 200 : 0),
    title: (c) => c.t(...e.title),
    text: (c) => c.t(...e.text),
    choices: [
      {
        id: 'go',
        label: (c) => c.t(...e.go.label),
        resolve: (c) => {
          const s = skill(c, bestAt(c, e.ids, 0) ?? e.ids[0]);
          const win = c.rng.chance(Math.max(0.05, Math.min(0.9, e.odds(s))));
          return stake(c, { id: 'go', label: e.go.label, ...(win ? e.go.win : e.go.lose) });
        },
      },
      { id: 'no', label: (c) => c.t(...e.no.label), resolve: (c) => c.t(...e.no.result) },
    ],
  };
}

const HOBBY_EVENTS: EventDef[] = [
  hobbyEvent({
    id: 'chess_cup',
    ids: ['chess'],
    min: 20,
    title: ['A chess tournament is coming to town.', 'Şehre bir satranç turnuvası geliyor.'],
    text: ['Seven rounds over a weekend, a small cup and a smaller cash prize.', 'Bir hafta sonunda yedi tur, küçük bir kupa ve daha da küçük bir para ödülü.'],
    odds: (s) => s / 110,
    go: {
      label: ['Enter', 'Katıl'],
      win: { usd: 300, stats: { happiness: 6, smarts: 2 }, result: ['You won the final on time, with seconds left. The cup is small. You are very proud of it.', 'Finali süre bitmeden, saniyeler kala kazandın. Kupa küçük. Sen onunla çok gururlusun.'] },
      lose: { stats: { happiness: 1, smarts: 1 }, result: ['Out in round four to a twelve-year-old who did not look up once. You learned a new opening, painfully.', 'Dördüncü turda başını bir kez bile kaldırmayan on iki yaşında birine elendin. Yeni bir açılış öğrendin; acıyla.'] },
    },
    no: { label: ['Watch instead', 'Seyirci ol'], result: ['You watched from the back and whispered better moves to nobody.', 'En arkadan izledin ve daha iyi hamleleri kimseye fısıldamadan kendi kendine söyledin.'] },
  }),
  hobbyEvent({
    id: 'marathon',
    ids: ['running'],
    min: 30,
    ages: [16, 75],
    title: ['A marathon, and a place in it with your name on.', 'Bir maraton ve üzerinde adın yazan bir kayıt.'],
    text: ['Forty-two kilometres. You have run every one of them, just never on the same day.', 'Kırk iki kilometre. Hepsini koştun; sadece hiçbiri aynı gün değildi.'],
    odds: (s) => 0.25 + s / 130,
    go: {
      label: ['Run it', 'Koş'],
      win: { stats: { health: 3, happiness: 8 }, result: ['You crossed the line, cried a little, and wore the medal to work the next day.', 'Bitiş çizgisini geçtin, biraz ağladın ve ertesi gün madalyayı işe takıp gittin.'] },
      lose: { stats: { health: -2, happiness: -2 }, result: ['Kilometre thirty, a cramp and a kind paramedic. Next year, you said, still on the stretcher.', 'Otuzuncu kilometre, bir kramp ve nazik bir sağlık görevlisi. Seneye, dedin; daha sedyedeyken.'] },
    },
    no: { label: ['Cheer from the side', 'Kenardan tezahürat et'], result: ['You stood at kilometre thirty with oranges and a sign. Strangers thanked you.', 'Otuzuncu kilometrede elinde portakallar ve bir pankartla durdun. Tanımadığın insanlar teşekkür etti.'] },
  }),
  hobbyEvent({
    id: 'exhibition',
    ids: ['painting', 'photo'],
    min: 35,
    ages: [16, 100],
    title: ['A café wants to hang your work.', 'Bir kafe eserlerini asmak istiyor.'],
    text: ['A month on their walls, with little price tags.', 'Bir ay boyunca duvarlarında, küçük fiyat etiketleriyle.'],
    odds: (s) => s / 100,
    go: {
      label: ['Say yes', 'Kabul et'],
      win: { usd: 900, stats: { happiness: 7 }, result: ['Six pieces sold, one to a stranger who wrote you a letter about it. You keep the letter in a drawer.', 'Altı eser satıldı; biri hakkında sana mektup yazan bir yabancıya. Mektubu bir çekmecede saklıyorsun.'] },
      lose: { stats: { happiness: 2 }, result: ['Nothing sold, but the café owner bought you a coffee every day of the month. A fair trade.', 'Hiçbir şey satılmadı ama kafe sahibi o ay her gün sana kahve ısmarladı. Adil bir takas.'] },
    },
    no: { label: ['Not ready yet', 'Henüz hazır değilsin'], result: ['You said not yet. The work went back under the bed, waiting.', 'Henüz değil dedin. Eserler bekleyerek yatağın altına geri döndü.'] },
  }),
  hobbyEvent({
    id: 'band',
    ids: ['guitar', 'piano'],
    min: 30,
    ages: [14, 70],
    title: ['Some friends are starting a band.', 'Birkaç arkadaş bir grup kuruyor.'],
    text: ['They need someone who can actually play.', 'Gerçekten çalabilen birine ihtiyaçları var.'],
    odds: (s) => 0.3 + s / 200,
    go: {
      label: ['Join', 'Katıl'],
      win: { usd: 200, stats: { happiness: 8 }, result: ['Three gigs in a bar that smelled of beer, and one night when the whole room sang along. That night was everything.', 'Bira kokan bir barda üç konser ve bütün salonun eşlik ettiği bir gece. O gece her şeydi.'] },
      lose: { stats: { happiness: 2 }, result: ['Six rehearsals, two arguments about the name and one gig to eleven people. Still, those eleven clapped.', 'Altı prova, isim yüzünden iki tartışma ve on bir kişiye bir konser. Yine de o on bir kişi alkışladı.'] },
    },
    no: { label: ['Play alone', 'Yalnız çal'], result: ['You prefer playing alone, in the evening, with the window open.', 'Akşamları, pencere açık, yalnız çalmayı tercih ediyorsun.'] },
  }),
  hobbyEvent({
    id: 'cook_off',
    ids: ['cooking'],
    min: 30,
    ages: [14, 100],
    title: ['A neighbourhood cooking contest.', 'Mahallede bir yemek yarışması.'],
    text: ['One dish, three judges, and a neighbour who has won four years running.', 'Tek bir yemek, üç jüri ve dört yıldır üst üste kazanan bir komşu.'],
    odds: (s) => s / 105,
    go: {
      label: ['Enter your best dish', 'En iyi yemeğinle katıl'],
      win: { usd: 150, stats: { happiness: 7 }, result: ['You won. The four-time champion shook your hand and asked for the recipe. You said no, smiling.', 'Kazandın. Dört kez şampiyon olan komşu elini sıktı ve tarifi istedi. Gülümseyerek hayır dedin.'] },
      lose: { stats: { happiness: 1 }, result: ['Third place and a note from a judge: "more salt". You have thought about that note every day since.', 'Üçüncülük ve bir jüriden bir not: "Daha çok tuz." O gün bugündür o notu düşünüyorsun.'] },
    },
    no: { label: ['Just bring a plate to share', 'Sadece paylaşmak için bir tabak getir'], result: ['You brought a plate for the table. It was empty before the judges finished.', 'Masaya bir tabak getirdin. Jüri bitirmeden tabak boşalmıştı.'] },
  }),
  hobbyEvent({
    id: 'giant_veg',
    ids: ['garden'],
    min: 30,
    ages: [16, 100],
    title: ['Something in your garden got enormous.', 'Bahçende bir şey kocaman oldu.'],
    text: ['There is a show for that at the end of summer, with rosettes.', 'Yaz sonunda bunun için bir yarışma var; rozetli.'],
    odds: (s) => s / 100,
    go: {
      label: ['Enter it in the show', 'Yarışmaya sok'],
      win: { usd: 100, stats: { happiness: 6 }, result: ['First prize and a photo in the local paper, you and the vegetable, both beaming.', 'Birincilik ve yerel gazetede bir fotoğraf: sen ve sebze, ikiniz de ışıl ışıl.'] },
      lose: { stats: { happiness: 1 }, result: ['Someone else had a bigger one. You suspect fertiliser. You have no proof.', 'Başka birinin ki daha büyüktü. Gübreden şüpheleniyorsun. Kanıtın yok.'] },
    },
    no: { label: ['Eat it', 'Ye gitsin'], result: ['You ate it, over a week, in every dish you know.', 'Bir hafta boyunca, bildiğin her yemekte onu yedin.'] },
  }),
  hobbyEvent({
    id: 'story_prize',
    ids: ['writing'],
    min: 30,
    ages: [14, 100],
    title: ['A short story competition.', 'Bir öykü yarışması.'],
    text: ['Five thousand words, a deadline in a month, and publication for the winner.', 'Beş bin kelime, bir ay sonra son teslim ve kazanana yayın.'],
    odds: (s) => s / 120,
    go: {
      label: ['Send something in', 'Bir öykü gönder'],
      win: { usd: 500, stats: { happiness: 8, smarts: 2 }, result: ['Your story won. You held the printed copy for a long time before you could open it.', 'Öykün kazandı. Basılı nüshayı açabilmeden önce uzun süre elinde tuttun.'] },
      lose: { stats: { happiness: 1 }, result: ['A polite no, with one handwritten line: "Keep going." You will.', 'Kibar bir ret ve el yazısıyla tek bir satır: "Devam edin." Edeceksin.'] },
    },
    no: { label: ['Keep it in the drawer', 'Çekmecede kalsın'], result: ['You kept your stories in the drawer. Some days that feels safe. Some days it feels like a waste.', 'Öykülerini çekmecede tuttun. Bazı günler bu güvenli geliyor. Bazı günler ziyan.'] },
  }),
  hobbyEvent({
    id: 'big_fish',
    ids: ['fishing'],
    min: 20,
    ages: [10, 100],
    title: ['Something huge is on the line.', 'Oltaya kocaman bir şey takıldı.'],
    text: ['The rod is bent double. Whatever it is, it is not happy.', 'Olta iki büklüm. Her neyse, hiç memnun değil.'],
    odds: (s) => 0.2 + s / 140,
    go: {
      label: ['Reel it in slowly', 'Yavaş yavaş çek'],
      win: { stats: { happiness: 7 }, result: ['Forty minutes and both arms shaking: the biggest fish anyone at the water had seen. There is a photo. There will always be the photo.', 'Kırk dakika ve titreyen iki kol: su kenarındaki herkesin gördüğü en büyük balık. Bir fotoğraf var. O fotoğraf hep olacak.'] },
      lose: { stats: { happiness: -1 }, result: ['The line snapped at the very end. Nobody believes how big it was. You know.', 'Misina tam son anda koptu. Ne kadar büyük olduğuna kimse inanmıyor. Sen biliyorsun.'] },
    },
    no: { label: ['Cut the line and let it go', 'Misinayı kes, bırak gitsin'], result: ['You let it go. It deserved the river more than your kitchen.', 'Bıraktın gitsin. Mutfağından çok nehri hak ediyordu.'] },
  }),
  hobbyEvent({
    id: 'dance_comp',
    ids: ['dance'],
    min: 30,
    ages: [12, 80],
    title: ['Your dance class is entering a competition.', 'Dans kursun bir yarışmaya katılıyor.'],
    text: ['Matching costumes, a stage and a lot of sequins.', 'Aynı kostümler, bir sahne ve bir sürü pul.'],
    odds: (s) => s / 100,
    go: {
      label: ['Dance', 'Sahneye çık'],
      win: { stats: { happiness: 7, looks: 2 }, result: ['Second place, a trophy for the class shelf and a video your family watches far too often.', 'İkincilik, kursun rafına bir kupa ve ailenin çok sık izlediği bir video.'] },
      lose: { stats: { happiness: 2 }, result: ['You missed one turn and the whole row went with you. It was, everyone agrees, the most memorable routine of the night.', 'Bir dönüşü kaçırdın ve bütün sıra seninle gitti. Herkes, gecenin en akılda kalan gösterisi olduğunda hemfikir.'] },
    },
    no: { label: ['Sit this one out', 'Bu sefer katılma'], result: ['You sat this one out and cheered the loudest.', 'Bu sefer katılmadın ve en yüksek sesle sen alkışladın.'] },
  }),
  hobbyEvent({
    id: 'teach_hobby',
    ids: ['guitar', 'piano', 'painting', 'chess', 'cooking', 'photo', 'knitting', 'dance'],
    min: 50,
    ages: [18, 100],
    title: ['Someone asks you for lessons.', 'Biri senden ders istiyor.'],
    text: ['They have seen what you can do and will pay to learn it.', 'Neler yapabildiğini görmüşler ve öğrenmek için para vermeye hazırlar.'],
    odds: () => 0.75,
    go: {
      label: ['Teach them', 'Ders ver'],
      win: { usd: 1200, stats: { happiness: 5 }, result: ['A year of Saturday lessons. Watching them get it, the first time, was better than the money.', 'Bir yıl boyunca cumartesi dersleri. İlk kez kavradıklarını görmek paradan da güzeldi.'] },
      lose: { usd: 300, stats: { happiness: -1 }, result: ['Three lessons, then they stopped coming. Teaching, it turns out, is a different hobby.', 'Üç ders, sonra gelmeyi bıraktılar. Öğretmek başka bir hobiymiş meğer.'] },
    },
    no: { label: ['Keep it just for you', 'Sadece senin olsun'], result: ['You said no. This one is yours.', 'Hayır dedin. Bu senin.'] },
  }),
  {
    id: 'base.lz_knit_gift',
    category: 'family',
    minAge: 14,
    once: true,
    weight: (c) => (out(c) && skill(c, 'knitting') >= 20 && c.h.relatives(['child', 'partner', 'spouse', 'mother', 'father', 'sibling']).length > 0 ? 200 : 0),
    setup: (c) => {
      const fam = c.h.relatives(['child', 'partner', 'spouse', 'mother', 'father', 'sibling']).filter((r) => r.person.deathYear === undefined);
      c.vars.who = fam.length ? fam[c.rng.int(0, fam.length - 1)].person.id : '';
    },
    title: (c) => c.t('You knitted something for someone.', 'Birine bir şey ördün.'),
    text: (c) => {
      const w = c.vars.who ? c.h.person(String(c.vars.who)).firstName : c.t('someone you love', 'sevdiğin biri');
      return c.t(`A jumper for ${w}, three months of evenings.`, `${w} için bir kazak; üç aylık akşamlar.`);
    },
    choices: [
      {
        id: 'give',
        label: (c) => c.t('Give it to them', 'Hediye et'),
        resolve: (c) => {
          if (c.vars.who) c.h.closeness(String(c.vars.who), 6);
          c.h.stat('happiness', 4);
          return c.t('They put it on at once, even though it was summer. They wore it all winter.', 'Yaz olmasına rağmen hemen giydi. Bütün kış da çıkarmadı.');
        },
      },
      {
        id: 'keep',
        label: (c) => c.t('It came out wonky. Keep it yourself', 'Biraz yamuk oldu. Sende kalsın'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('You kept it yourself. It is the warmest thing you own, wonky arm and all.', 'Kendine sakladın. Yamuk koluyla birlikte sahip olduğun en sıcak şey.');
        },
      },
    ],
  },
];

/** An event about one thing you own. vars.ai holds its index. */
function assetEvent(e: { id: string; group: AssetDef['group'][]; title: Pair; text: Pair; options: { id: string; label: Pair; run: (c: Ctx, a: Asset | undefined, i: number) => string }[]; once?: boolean; minAge?: number }): EventDef {
  const owned = (c: Ctx) => assets(c.p).findIndex((a) => a.kind !== 'find' && e.group.includes(ASSETS[a.kind].group));
  const cur = (c: Ctx) => assets(c.p)[Number(c.vars.ai ?? -1)];
  return {
    id: `base.lz_${e.id}`,
    category: 'money',
    minAge: e.minAge ?? 18,
    once: e.once,
    cooldown: 8,
    weight: (c) => (out(c) && owned(c) >= 0 ? 50 : 0),
    setup: (c) => {
      c.vars.ai = owned(c);
    },
    title: (c) => c.t(...e.title).replace('{x}', assetName(c, cur(c))),
    text: (c) => c.t(...e.text).replace('{x}', assetName(c, cur(c))),
    choices: e.options.map((o) => ({ id: o.id, label: (c: Ctx) => c.t(...o.label), resolve: (c: Ctx) => o.run(c, cur(c), Number(c.vars.ai ?? -1)).replace('{x}', assetName(c, cur(c))) })),
  };
}
const drop = (c: Ctx, i: number) => {
  if (i >= 0) assets(c.p).splice(i, 1);
};

const ASSET_EVENTS: EventDef[] = [
  assetEvent({
    id: 'appraiser',
    group: ['art', 'collect'],
    once: true,
    title: ['An appraisal day at the town hall.', 'Belediyede bir ekspertiz günü.'],
    text: ['Experts with magnifying glasses, a camera crew, and you holding {x}.', 'Büyüteçli uzmanlar, bir kamera ekibi ve elinde {x} ile sen.'],
    options: [
      {
        id: 'show',
        label: ['Have it looked at', 'Baktır'],
        run: (c, a) => {
          const good = c.rng.chance(0.4);
          if (!a) return c.t('There was nothing to show after all.', 'Meğer gösterecek bir şey yokmuş.');
          a.mult = (a.mult ?? 1) * (good ? 3 : 0.5);
          c.h.stat('happiness', good ? 5 : -2);
          return good
            ? c.t(`The expert went very quiet, then said a number on camera. ${c.h.fmt(assetValue(a, c.s.year))}. Your knees went soft.`, `Uzman bir süre sustu, sonra kameraya bir rakam söyledi: ${c.h.fmt(assetValue(a, c.s.year))}. Dizlerinin bağı çözüldü.`)
            : c.t('"A lovely copy," said the expert, kindly. Worth half what you paid. You still like it.', '"Çok güzel bir kopya," dedi uzman, nazikçe. Ödediğinin yarısı eder. Sen yine de seviyorsun.');
        },
      },
      { id: 'no', label: ['Stay home', 'Evde kal'], run: (c) => c.t('You stayed home. Some things are better not knowing.', 'Evde kaldın. Bazı şeyleri bilmemek daha iyi.') },
    ],
  }),
  assetEvent({
    id: 'artist_famous',
    group: ['art'],
    once: true,
    minAge: 25,
    title: ['The artist behind {x} is suddenly famous.', 'Duvarındaki eserin sanatçısı birden ünlendi.'],
    text: ['A big gallery, a newspaper profile, and prices that went up overnight.', 'Büyük bir galeri, gazetede bir portre ve bir gecede yükselen fiyatlar.'],
    options: [
      {
        id: 'sell',
        label: ['Sell while it is hot', 'Sıcağı sıcağına sat'],
        run: (c, a, i) => {
          if (!a) return c.t('You had nothing of theirs left.', 'Elinde ondan bir şey kalmamıştı.');
          a.mult = (a.mult ?? 1) * 4;
          const v = assetValue(a, c.s.year);
          drop(c, i);
          c.h.money(v);
          return c.t(`Sold for ${c.h.fmt(v)}. You wrote the artist a thank-you card. They wrote back.`, `${c.h.fmt(v)} karşılığında satıldı. Sanatçıya bir teşekkür kartı yazdın. Cevap verdi.`);
        },
      },
      {
        id: 'keep',
        label: ['Keep it on the wall', 'Duvarda kalsın'],
        run: (c, a) => {
          if (a) a.mult = (a.mult ?? 1) * 3;
          c.h.stat('happiness', 3);
          return c.t('You kept it. It is the same picture it always was; you just look at it differently now.', 'Sakladın. Hep olduğu resim; sadece artık ona başka gözle bakıyorsun.');
        },
      },
    ],
  }),
  assetEvent({
    id: 'burglary',
    group: ['wear'],
    title: ['Someone broke in while you were out.', 'Sen dışarıdayken eve hırsız girmiş.'],
    text: ['A drawer pulled out, a window open, and {x} gone.', 'Çekilmiş bir çekmece, açık bir pencere ve kayıp bir değerli eşya: {x}.'],
    options: [
      {
        id: 'police',
        label: ['Report it to the police', 'Polise bildir'],
        run: (c, _a, i) => {
          if (c.rng.chance(0.35)) {
            c.h.stat('happiness', 3);
            return c.t('Two months later, a call: they found it at a pawnshop. It is back in the drawer, which now has a lock.', 'İki ay sonra bir telefon: bir rehincide bulmuşlar. Şimdi yine çekmecede; çekmecenin artık bir kilidi var.');
          }
          drop(c, i);
          c.h.stat('happiness', -4);
          return c.t('A report number and a sympathetic shrug. It never came back.', 'Bir tutanak numarası ve anlayışlı bir omuz silkme. Hiç geri gelmedi.');
        },
      },
      {
        id: 'let',
        label: ['Let it go', 'Boş ver'],
        run: (c, _a, i) => {
          drop(c, i);
          c.h.stat('happiness', -3);
          return c.t('You changed the locks and let it go. It was only a thing, you told yourself, several times.', 'Kilitleri değiştirdin ve boş verdin. Sadece bir eşyaydı, dedin kendine, birkaç kez.');
        },
      },
    ],
  }),
  assetEvent({
    id: 'boat_day',
    group: ['boat'],
    title: ['A perfect day for the water.', 'Denize açılmak için kusursuz bir gün.'],
    text: ['Blue sky, a light wind and {x} waiting at the pier.', 'Mavi gökyüzü, hafif bir rüzgâr ve iskelede seni bekleyen teknen.'],
    options: [
      {
        id: 'family',
        label: ['Take the family out', 'Aileyi gezdir'],
        run: (c) => {
          c.h.stat('happiness', 6);
          const p = c.h.partner();
          if (p) c.h.closeness(p.person.id, 4);
          for (const k of kidsAtHome(c)) c.h.closeness(k.person.id, 4);
          return c.t('Sandwiches, sun cream and one person who got seasick and did not mind. A day everyone will remember.', 'Sandviçler, güneş kremi ve deniz tutup hiç aldırmayan biri. Herkesin hatırlayacağı bir gün.');
        },
      },
      {
        id: 'lend',
        label: ['Lend it to a friend', 'Bir arkadaşına ödünç ver'],
        run: (c, a) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 2);
            return c.t('It came back clean, with a bottle of wine on the seat. Good friend.', 'Tertemiz geri geldi; koltuğunda bir şişe şarapla. İyi arkadaş.');
          }
          if (a) a.mult = (a.mult ?? 1) * 0.8;
          c.h.stat('happiness', -3);
          return c.t('It came back with a long scratch down one side and a long story to go with it.', 'Bir yanında uzun bir çizik ve ona eşlik eden uzun bir hikâyeyle geri geldi.');
        },
      },
    ],
  }),
  assetEvent({
    id: 'boat_storm',
    group: ['boat'],
    title: ['A storm hit the harbour overnight.', 'Gece limanı bir fırtına vurdu.'],
    text: ['{x} is still afloat, but it has seen better days.', 'Teknen hâlâ su üstünde ama daha iyi günler görmüş.'],
    options: [
      {
        id: 'fix',
        label: ['Pay for proper repairs', 'Düzgünce tamir ettir'],
        run: (c) => {
          if (c.p.money < wage(c, 1500)) {
            const a = assets(c.p)[Number(c.vars.ai)];
            if (a) a.mult = (a.mult ?? 1) * 0.7;
            return c.t('You could not afford the yard, so you patched it up yourself. It floats. Mostly.', 'Tersaneye gücün yetmedi, kendin yamadın. Yüzüyor. Çoğunlukla.');
          }
          c.h.money(-wage(c, 1500));
          return c.t('A week in the yard and a bill you read twice. It looks better than before.', 'Tersanede bir hafta ve iki kere okuduğun bir fatura. Eskisinden iyi görünüyor.');
        },
      },
      {
        id: 'patch',
        label: ['Patch it up yourself', 'Kendin yama'],
        run: (c, a) => {
          if (a) a.mult = (a.mult ?? 1) * 0.7;
          c.h.stat('health', -1);
          return c.t('Three weekends with resin and a radio. It floats, and you know every inch of it now.', 'Reçine ve bir radyoyla üç hafta sonu. Yüzüyor ve artık her santimini biliyorsun.');
        },
      },
    ],
  }),
  assetEvent({
    id: 'collector',
    group: ['collect'],
    once: true,
    title: ['A collector wants {x}.', 'Bir koleksiyoncu {x} istiyor.'],
    text: ['They have been looking for exactly this for years, and their offer is generous.', 'Yıllardır tam olarak bunu arıyorlarmış ve teklifleri cömert.'],
    options: [
      {
        id: 'sell',
        label: ['Sell it to them', 'Sat'],
        run: (c, a, i) => {
          if (!a) return c.t('You had already parted with it.', 'Ondan zaten ayrılmıştın.');
          const v = Math.round(assetValue(a, c.s.year) * 1.6);
          drop(c, i);
          c.h.money(v);
          return c.t(`They paid ${c.h.fmt(v)} and held it like a newborn. It went to the right home.`, `${c.h.fmt(v)} ödedi ve onu yeni doğmuş bir bebek gibi tuttu. Doğru eve gitti.`);
        },
      },
      {
        id: 'keep',
        label: ['Keep your collection', 'Koleksiyonun sende kalsın'],
        run: (c) => {
          c.h.stat('happiness', 2);
          return c.t('You said no. You showed them the rest of it, though, and they stayed for dinner.', 'Hayır dedin. Ama gerisini de gösterdin ve akşam yemeğine kaldılar.');
        },
      },
    ],
  }),
];

// ------------------------------------------------------------------ activities

export const leisureActivities: ActivityDef[] = [
  {
    id: 'lz_holiday',
    label: (c) => c.t('Go on holiday', 'Tatile çık'),
    description: (c) => c.t('Beach, snow, a cruise, a trek, a tent', 'Deniz, kar, gemi, doğa yürüyüşü, çadır'),
    group: 'Mind & Body',
    minAge: 18,
    jailOk: false,
    run: () => ({ event: 'base.lz_holiday' }),
  },
  {
    id: 'lz_hobby',
    label: (c) => c.t('Practise a hobby', 'Hobiyle uğraş'),
    description: (c) => {
      const best = HOBBY_IDS.filter((id) => skill(c, id) > 0).sort((a, b) => skill(c, b) - skill(c, a))[0];
      if (!best) return c.t('Music, art, chess, running and more', 'Müzik, resim, satranç, koşu ve dahası');
      const [en, tr] = HOBBIES[best].name;
      return c.t(`Best at ${en.replace(/^the /, '')}: ${skill(c, best)}/100`, `En iyisi ${tr}: ${skill(c, best)}/100`);
    },
    group: 'Mind & Body',
    minAge: 8,
    jailOk: false,
    run: () => ({ event: 'base.lz_hobby' }),
  },
  {
    id: 'lz_shop',
    label: (c) => c.t('Buy something nice', 'Kendine güzel bir şey al'),
    description: (c) => c.t('Jewellery, art, collections, a boat', 'Mücevher, sanat, koleksiyon, tekne'),
    group: 'Money',
    minAge: 18,
    jailOk: false,
    available: (c) => assets(c.p).length < MAX_ASSETS,
    lockReason: because('No room left: sell something first', 'Yer kalmadı: önce bir şey sat'),
    run: () => ({ event: 'base.lz_shop' }),
  },
  {
    id: 'lz_sell',
    label: (c) => c.t('Value and sell your things', 'Eşyalarına değer biçtir, sat'),
    description: (c) => {
      const all = assets(c.p);
      const v = all.reduce((t, a) => t + assetValue(a, c.s.year), 0);
      return c.t(`${all.length} item(s), about ${c.h.fmt(v)}`, `${all.length} parça, yaklaşık ${c.h.fmt(v)}`);
    },
    group: 'Money',
    minAge: 18,
    jailOk: false,
    available: (c) => assets(c.p).length > 0,
    lockReason: because('Nothing to sell', 'Satacak bir şey yok'),
    run: () => ({ event: 'base.lz_sell' }),
  },
];

/**
 * Doruk (friend playtest, 2026-12-10): vegetables from your own garden now and then do you good. A gardener
 * (gardening 20+), a home with a garden, or a Homestead plot: a small health and happiness lift, every few years.
 */
const GARDEN_TABLE_LINES: Pair[] = [
  ['A whole summer of eating from your own garden. Your doctor asked what you had changed.', 'Bütün bir yaz kendi bahçenden yedin. Doktorun neyi değiştirdiğini sordu.'],
  ['Tomatoes still warm from the sun, straight from the plant. You have not been ill all year.', 'Güneşten hâlâ ılık domatesler, doğrudan dalından. Bütün yıl hasta olmadın.'],
  ['Salads from the garden every evening. You feel lighter, and you sleep better.', 'Her akşam bahçeden salata. Daha hafif hissediyorsun, daha iyi uyuyorsun.'],
  ['You made a big pot of soup from things you grew yourself. It tasted of the whole year.', 'Kendi yetiştirdiklerinden kocaman bir tencere çorba yaptın. Bütün yılın tadı vardı.'],
  ['Beans, peppers, courgettes: the kitchen smells of the garden. Your body seems to have noticed.', 'Fasulye, biber, kabak: mutfak bahçe kokuyor. Vücudun bunu fark etmiş gibi.'],
  ['You pickled, dried and froze the harvest. All winter you ate summer.', 'Hasadı turşu yaptın, kuruttun, dondurdun. Bütün kış yazı yedin.'],
];
export const GARDEN_TABLE: EventDef = {
  id: 'base.garden_table',
  category: 'random',
  minAge: 14,
  cooldown: 4,
  weight: 6,
  when: (c) => out(c) && (skill(c, 'garden') >= 20 || plotHere(c.s)),
  text: '',
  apply: (c) => {
    c.h.stat('health', 3);
    c.h.stat('happiness', 2);
    return say(c, 'garden_table', GARDEN_TABLE_LINES);
  },
  tone: 'good',
};

export const leisureEvents: EventDef[] = [HOLIDAY, HOBBY, SHOP, SELL, ...HOBBY_EVENTS, ...ASSET_EVENTS];

// repetition batch 6: one-line outcomes that came back most often in a life, now turned per life (no rng draw)
const HOBBY_REST: Pair[] = [
  ['You meant to start something. You started a series on the sofa instead.', 'Bir şeye başlamayı düşünüyordun. Onun yerine koltukta bir diziye başladın.'],
  ['You bought a beginner\'s book and put it on the shelf, where it looks very hopeful.', 'Yeni başlayanlar için bir kitap aldın ve rafa koydun; orada çok umutlu görünüyor.'],
  ['You watched a lot of videos of other people doing hobbies. Almost the same thing.', 'Başkalarının hobilerini yaptığı bir sürü video izledin. Neredeyse aynı şey.'],
  ['Not this year. This year your hobby was sleeping in on Sundays, and you were excellent at it.', 'Bu yıl değil. Bu yılki hobin pazar günleri geç kalkmaktı ve bu işte çok iyiydin.'],
  ['You signed up for a class, went once, and kept the receipt as a souvenir.', 'Bir kursa yazıldın, bir kez gittin ve makbuzu hatıra olarak sakladın.'],
  ['You said "next year" with real conviction. You almost believed it.', '"Seneye" dedin, gerçekten inanarak. Neredeyse sen de inandın.'],
  ['You had no free evenings this year. The hobby can wait; it is patient.', 'Bu yıl hiç boş akşamın olmadı. Hobi bekleyebilir; sabırlıdır.'],
  ['You tidied the cupboard where the old hobby things live. That counts as something.', 'Eski hobi malzemelerinin durduğu dolabı topladın. Bu da bir şey sayılır.'],
];
