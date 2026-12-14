import type { ChoiceDef, Ctx, EventDef } from '../types';
import { allJobs } from '../registry';
import { promoteAnyway } from '../../engine/context';
import { jobGaps } from './util';
import { inTr } from './events-flavour';
import { L, cash, onAny } from './career-helpers';

/**
 * Career bridges: a job that leads into another one (a waiter who becomes a cook, a lawyer who sits the judges' exam).
 * Before these, 41 jobs had no way out except the midlife daydream (base.career_change) and a same-field headhunter.
 * Each bridge fires at most once a life, only while the player is in the from-job, after two or more years there, and
 * only when the target job would really hire them (jobGaps: degree, major, age limits, record, KPSS, police school…).
 * Experienced moves start one rung up (promoteAnyway). No new mechanics.
 */

/** The target job would hire this player now (shown in their country, no gaps). */
export function bridgeOpen(c: Ctx, id: string): boolean {
  const j = allJobs(c.s.enabledPacks).find((x) => x.id === id);
  if (!j) return false;
  if (j.countries && !j.countries.includes(c.p.countryId)) return false;
  return jobGaps(c, j).length === 0;
}

/** In `from` for two years or more (plus `extra`), and `to` is open to them. */
const bridge =
  (from: string, to: string, extra?: (c: Ctx) => boolean) =>
  (c: Ctx): boolean =>
    onAny(from)(c) && c.p.jobYears >= 2 && (extra ? extra(c) : true) && bridgeOpen(c, to);

/** Take the new job, `ups` rungs above the entry title; returns the new title. */
function move(c: Ctx, to: string, ups = 0, joy = 6): string {
  c.h.setJob(to);
  for (let i = 0; i < ups; i++) promoteAnyway(c);
  c.h.stat('happiness', joy);
  return c.h.jobTitle() ?? '';
}

/** Stay where you are: a short line and a small mood change. */
const stay = (id: string, label: [string, string], line: [string, string], joy = 2, stat?: 'smarts' | 'health' | 'looks'): ChoiceDef => ({
  id,
  label: L(label[0], label[1]),
  resolve: (c) => {
    c.h.stat('happiness', joy);
    if (stat) c.h.stat(stat, 2);
    return c.t(line[0], line[1]);
  },
  tone: 'neutral',
});

const tr = (c: Ctx) => inTr(c);

export const jobBridgeEvents: EventDef[] = [
  // ================================================================ service and the street
  {
    id: 'base.job_bridge_waiter_chef',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: bridge('waiter', 'chef', (c) => c.p.jobLevel >= 2),
    title: L('The kitchen is one cook short, and the head chef is looking at you.', 'Mutfakta bir aşçı eksik ve şef doğrudan sana bakıyor.'),
    text: L(
      'For years you have carried plates out and listened to the shouting behind the pass. You know every dish by heart. Tonight the chef asks whether you can hold a knife as well as you hold a tray.',
      'Yıllardır tabakları salona taşıyor, mutfaktan gelen bağırışları dinliyorsun. Menüdeki her yemeği ezbere biliyorsun. Bu akşam şef, tepsiyi tuttuğun gibi bıçağı da tutup tutamayacağını soruyor.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Put on the apron and step behind the pass', 'Önlüğü tak, tezgâhın arkasına geç'),
        resolve: (c) => {
          const t = move(c, 'chef');
          return c.t(
            `Your tips are gone and your forearms are covered in small burns, and you have never been happier. New title: ${t}.`,
            `Bahşişler bitti, kolların küçük yanıklarla doldu ve hiç bu kadar mutlu olmamıştın. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      {
        id: 'sundays',
        label: L('Help in the kitchen on Sundays only', 'Sadece pazar günleri mutfağa yardım et'),
        resolve: (c) => {
          c.h.stat('smarts', 2);
          c.h.stat('happiness', 3);
          return c.t(
            'You keep the floor and spend Sundays peeling, chopping and learning. The chef says the door stays open.',
            'Salonu bırakmadın; pazarları soyup doğrayarak öğreniyorsun. Şef, kapının açık olduğunu söyledi.',
          );
        },
      },
      stay('stay', ['Stay on the floor', 'Salonda kal'], ['The floor is your stage. The regulars ask for you by name, and that is worth something.', 'Salon senin sahnen. Müdavimler seni adınla soruyor; bunun da bir değeri var.']),
    ],
  },
  {
    id: 'base.job_bridge_cleaner_caregiver',
    category: 'work',
    minAge: 20,
    weight: 14,
    maxPerLife: 1,
    when: bridge('cleaner', 'caregiver'),
    title: L('The old woman on the third floor only lets you help her up.', 'Üçüncü kattaki yaşlı kadın kalkmak için yalnızca senin elini tutuyor.'),
    text: L(
      'You clean the care home every morning, and somehow you ended up doing more than mopping. The manager noticed and offers you a place on the care team, with a short course paid for.',
      'Her sabah bakımevini temizliyorsun ve bir şekilde işin paspasla sınırlı kalmadı. Müdür bunu fark etti; kursunu kurumun ödeyeceği bir bakım ekibi kadrosu öneriyor.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Join the care team', 'Bakım ekibine katıl'),
        resolve: (c) => {
          const t = move(c, 'caregiver');
          return c.t(
            `The course took six weeks. On your first day in the new uniform, the old woman on the third floor clapped. New title: ${t}.`,
            `Kurs altı hafta sürdü. Yeni önlüğünle geldiğin gün üçüncü kattaki teyze seni alkışladı. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Keep your mop and your quiet mornings', 'Paspasını ve sessiz sabahlarını bırakma'], ['You still stop by the third floor every morning. You just do not get paid for that part.', 'Her sabah yine üçüncü kata uğruyorsun. Sadece o kısmın parasını almıyorsun.'], 3),
    ],
  },
  {
    id: 'base.job_bridge_courier_trucker',
    category: 'work',
    minAge: 21,
    weight: 14,
    maxPerLife: 1,
    when: bridge('courier', 'trucker'),
    title: L('A haulage firm wants drivers who know every back street in town.', 'Bir nakliye firması şehrin her ara sokağını bilen şoför arıyor.'),
    text: L(
      'Your knees hate the stairs and your scooter hates the rain. The depot manager says a van comes with a heater, a fixed route and a proper contract.',
      'Dizlerin merdivenlerden, motorun yağmurdan nefret ediyor. Depo müdürü, kamyonetin kaloriferli olduğunu, güzergâhın belli olduğunu ve düzgün bir sözleşme verdiklerini söylüyor.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Trade the scooter for a van', 'Motoru bırak, kamyonete geç'),
        resolve: (c) => {
          const t = move(c, 'trucker');
          return c.t(
            `Your first winter with a heater felt like a holiday. New title: ${t}.`,
            `Kaloriferli ilk kışın tatil gibi geçti. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'good',
      },
      stay('stay', ['Keep riding', 'Motora devam'], ['You like the speed and the small talk at a hundred doors. The van can wait.', 'Hızı da, yüz kapıda yapılan iki çift lafı da seviyorsun. Kamyonet bekleyebilir.']),
    ],
  },
  {
    id: 'base.job_bridge_taxi_bus_driver',
    category: 'work',
    minAge: 25,
    weight: 14,
    maxPerLife: 1,
    when: bridge('taxi', 'bus_driver'),
    title: L('The city is hiring bus drivers, with a pension and no night fares.', 'Belediye otobüs şoförü alıyor: emeklilik hakkı var, gece müşterisi yok.'),
    text: L(
      'Twelve hours a day you wait for fares, argue about the route and count the meter. A friend at the depot says the city needs drivers who stay calm in traffic. Nobody stays calmer than you.',
      'Günde on iki saat müşteri bekliyor, güzergâh tartışıyor, taksimetre sayıyorsun. Garajdaki bir arkadaşın belediyenin trafikte sakin kalan şoförler aradığını söylüyor. Senden sakini yok.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Apply at the depot', 'Garaja başvur'),
        resolve: (c) => {
          const t = move(c, 'bus_driver');
          return c.t(
            `Fixed hours, a uniform and sixty passengers who never ask you to take a shortcut. New title: ${t}.`,
            `Belli bir mesai, bir üniforma ve sana asla "şuradan kestirme git" demeyen altmış yolcu. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'good',
      },
      stay('stay', ['Keep the taxi', 'Taksiyi bırakma'], ['You like being your own boss, even on the bad nights. The cab stays yours.', 'Kötü gecelerde bile kendi işinin patronu olmayı seviyorsun. Taksi senin.']),
    ],
  },
  {
    id: 'base.job_bridge_warehouse_trucker',
    category: 'work',
    minAge: 23,
    weight: 14,
    maxPerLife: 1,
    when: bridge('warehouse', 'trucker', (c) => c.p.jobLevel >= 2),
    title: L('A retiring driver offers you his truck, and his customers with it.', 'Emekli olan bir şoför kamyonunu, müşterileriyle birlikte sana devretmek istiyor.'),
    text: L(
      'For years you loaded his truck at the dock. Now his back has given up, and he says he would rather sell to someone who knows how a pallet should sit than to a stranger.',
      'Yıllarca onun kamyonunu rampada sen yükledin. Şimdi beli artık dayanmıyor; kamyonu tanımadığı birine değil, paletin nasıl dizileceğini bilen birine satmak istiyor.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Buy the truck and drive your own loads', 'Kamyonu al, kendi yükünü taşı'),
        resolve: (c) => {
          const paid = cash(c, -9000);
          const t = move(c, 'trucker', 1, 7);
          return c.t(
            `You paid ${paid} down and painted your name on the door. New title: ${t}.`,
            `Peşin ${paid} ödedin ve kapıya kendi adını yazdırdın. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Stay on the dock', 'Rampada kal'], ['You shook his hand and wished him well. A truck is a loan with wheels, and the dock is warm.', 'Elini sıktın, ona hayırlı emeklilikler diledin. Kamyon tekerlekli bir borç; rampa ise sıcak.']),
    ],
  },
  {
    id: 'base.job_bridge_retail_sales',
    category: 'work',
    minAge: 20,
    weight: 14,
    maxPerLife: 1,
    when: bridge('retail', 'sales', (c) => c.p.jobLevel >= 1),
    title: L('The supplier rep who visits your store wants you on her team.', 'Mağazana gelen tedarikçi temsilcisi seni ekibinde istiyor.'),
    text: L(
      'You moved more of her stock than any shop in the district. She leaves a business card on the counter: a company car, a territory, commission.',
      'Onun ürünlerini ilçedeki bütün mağazalardan daha çok sattın. Tezgâha bir kartvizit bırakıyor: şirket arabası, kendi bölgen ve prim.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Call the number on the card', 'Kartvizitteki numarayı ara'),
        resolve: (c) => {
          const t = move(c, 'sales');
          return c.t(
            `Now you are the one standing on the other side of the counter. New title: ${t}.`,
            `Artık tezgâhın öbür tarafında duran sensin. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'good',
      },
      stay('stay', ['Keep the card in a drawer', 'Kartviziti çekmecede tut'], ['The store is home. The card is still in the drawer, just in case.', 'Mağaza senin evin. Kartvizit, ne olur ne olmaz, hâlâ çekmecede.']),
    ],
  },
  {
    id: 'base.job_bridge_gardener_florist',
    category: 'work',
    minAge: 20,
    weight: 14,
    maxPerLife: 1,
    when: bridge('gardener', 'florist'),
    title: L('The flower shop on the corner is for rent, and you grow better roses than they sell.', 'Köşedeki çiçekçi kiralık ve sen onların sattığından güzel güller yetiştiriyorsun.'),
    text: L(
      'Your clients keep asking where they can buy what you grow. The old florist is retiring and leaves you her fridge and her wedding customers if you want them.',
      'Müşterilerin, yetiştirdiklerini nereden alabileceklerini sorup duruyor. Yaşlı çiçekçi kadın emekli oluyor; istersen soğutucusunu ve düğün müşterilerini sana bırakacak.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Take over the shop', 'Dükkânı devral'),
        resolve: (c) => {
          const paid = cash(c, -2500);
          const t = move(c, 'florist');
          return c.t(
            `The first month's rent cost ${paid}, and the first wedding paid it back. New title: ${t}.`,
            `İlk ayın kirası ${paid} tuttu; ilk düğün hepsini geri getirdi. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'good',
      },
      stay('stay', ['Keep your hands in the soil', 'Ellerin topraktan çıkmasın'], ['A shop has walls. You prefer the sky. You sell her a box of roses every Friday instead.', 'Dükkânın duvarları var, sen gökyüzünü seviyorsun. Onun yerine her cuma ona bir kasa gül satıyorsun.'], 3, 'health'),
    ],
  },

  // ================================================================ land and sea
  {
    id: 'base.job_bridge_fisher_sailor',
    category: 'work',
    minAge: 20,
    weight: 14,
    maxPerLife: 1,
    when: bridge('fisher', 'sailor'),
    title: L('A cargo ship in the harbour needs a deckhand who can tie a knot in a storm.', 'Limandaki yük gemisi fırtınada düğüm atabilen bir gemici arıyor.'),
    text: L(
      'The catch gets smaller every year and the diesel dearer. The bosun of a cargo ship watched you bring the boat in through a gale. Six months at sea, he says, then a month at home, with a salary that does not depend on the fish.',
      'Av her yıl azalıyor, mazot pahalanıyor. Bir yük gemisinin lostromosu seni fırtınada tekneyi limana sokarken izledi. Altı ay deniz, bir ay ev, diyor; maaşın da balığa bağlı değil.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Sign on', 'Gemiye yazıl'),
        resolve: (c) => {
          const t = move(c, 'sailor', 1);
          return c.t(
            `You sold your nets to a nephew and saw three oceans in your first year. New title: ${t}.`,
            `Ağlarını bir yeğene sattın ve ilk yılında üç okyanus gördün. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Stay with your own boat', 'Kendi teknenden ayrılma'], ['You would rather be poor and home by dinner. The harbour cats agree.', 'Fakir ama akşam yemeğine evde olmayı tercih ediyorsun. Limandaki kediler de aynı fikirde.']),
    ],
  },
  {
    id: 'base.job_bridge_shepherd_farmer',
    category: 'work',
    minAge: 22,
    weight: 14,
    maxPerLife: 1,
    when: bridge('shepherd', 'farmer'),
    title: L('The village wants to rent you the fields above the river.', 'Köy, derenin üstündeki tarlaları sana kiralamak istiyor.'),
    text: L(
      'The flock grazes those fields every autumn and you know every stone in them. The family that owned them moved to the city. A field, they say, needs someone who stays.',
      'Sürü her sonbaharda o tarlalarda otluyor; her taşını biliyorsun. Sahibi olan aile şehre taşındı. Tarla, diyorlar, kalan birini ister.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Rent the fields and plough them', 'Tarlaları kirala ve sür'),
        resolve: (c) => {
          const paid = cash(c, -1500);
          const t = move(c, 'farmer', 1);
          return c.t(
            `The first year's rent was ${paid}. The flock still grazes the stubble after harvest. New title: ${t}.`,
            `İlk yılın kirası ${paid} oldu. Hasattan sonra sürü yine anızda otluyor. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'good',
      },
      stay('stay', ['Stay with the flock', 'Sürüyle kal'], ['A field ties you to one place. The mountain does not. You whistle the dog back and walk on.', 'Tarla insanı bir yere bağlar, dağ bağlamaz. Köpeği ıslıkla çağırıp yürümeye devam ettin.'], 2, 'health'),
    ],
  },
  {
    id: 'base.job_bridge_ranger_firefighter',
    category: 'work',
    minAge: 20,
    weight: 14,
    maxPerLife: 1,
    when: bridge('ranger', 'firefighter'),
    title: L('After the summer fires, the fire chief wants you in his station.', 'Yaz yangınlarından sonra itfaiye amiri seni kendi istasyonunda istiyor.'),
    text: L(
      'You led his crews up the forest roads for three nights and knew where the wind would turn before it did. He says the station needs someone like that all year round, not just in August.',
      'Üç gece boyunca onun ekiplerine orman yollarında rehberlik ettin; rüzgârın nereden döneceğini o dönmeden bildin. Amir, istasyonun böyle birine yalnızca ağustosta değil, bütün yıl ihtiyacı olduğunu söylüyor.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Join the fire service', 'İtfaiyeye geç'),
        resolve: (c) => {
          const t = move(c, 'firefighter');
          return c.t(
            `You traded the quiet of the forest for the station bell. New title: ${t}.`,
            `Ormanın sessizliğini istasyonun zili ile değiştin. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Stay in the forest', 'Ormanda kal'], ['Someone has to see the smoke first. You go back to your watchtower.', 'Dumanı önce birinin görmesi gerek. Gözetleme kulene geri döndün.']),
    ],
  },

  // ================================================================ uniforms
  {
    id: 'base.job_bridge_soldier_security',
    category: 'work',
    minAge: 22,
    weight: 14,
    maxPerLife: 1,
    when: bridge('soldier', 'security', (c) => c.p.jobYears >= 4),
    title: L('A security firm wants a former soldier to run its night shift.', 'Bir güvenlik şirketi gece vardiyasının başına eski bir asker istiyor.'),
    text: L(
      'Your contract is up for renewal. A man you served with now works for a security firm and says they would hire you a rung up, with your own room on base replaced by your own bed at home.',
      'Sözleşmenin yenilenme zamanı geldi. Birlikte görev yaptığın biri şimdi bir güvenlik şirketinde çalışıyor; seni bir kademe yukarıdan alacaklarını söylüyor. Koğuş yerine her gece kendi yatağın.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Hang up the uniform for another one', 'Üniformanı başka bir üniformayla değiştir'),
        resolve: (c) => {
          const t = move(c, 'security', 1);
          return c.t(
            `The pay is steadier and nobody wakes you at four for a drill. New title: ${t}.`,
            `Maaş daha düzenli ve kimse seni sabahın dördünde talim için uyandırmıyor. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'good',
      },
      stay('stay', ['Sign the new contract', 'Yeni sözleşmeyi imzala'], ['The army is what you know. You signed for another term and polished your boots.', 'Ordu senin bildiğin hayat. Bir dönem daha imzaladın ve postallarını parlattın.']),
    ],
  },
  {
    id: 'base.job_bridge_security_police',
    category: 'work',
    minAge: 20,
    weight: 14,
    maxPerLife: 1,
    when: bridge('security', 'police'),
    title: L('The police officer who comes to every alarm at your building says: "Why not join us?"', 'Binandaki her alarma gelen polis memuru soruyor: "Neden bize katılmıyorsun?"'),
    text: L(
      'You caught a thief at the shopping centre and held him until the patrol came. The officer saw how you did it and slipped you the recruitment form.',
      'Alışveriş merkezinde bir hırsızı yakalayıp ekip gelene kadar tuttun. Memur bunu nasıl yaptığını gördü ve sana başvuru formunu uzattı.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Fill in the form', 'Formu doldur'),
        resolve: (c) => {
          const t = move(c, 'police', 0, 7);
          return c.t(
            `Training was hard, and your old colleagues still salute you as a joke. New title: ${t}.`,
            `Eğitim zorluydu; eski mesai arkadaşların hâlâ şakayla sana selam duruyor. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Stay in private security', 'Özel güvenlikte kal'], ['You like knowing which doors you lock at night. The form went into a drawer.', 'Gece hangi kapıları kilitleyeceğini bilmek hoşuna gidiyor. Form çekmeceye girdi.']),
    ],
  },
  {
    id: 'base.job_bridge_prison_officer_police',
    category: 'work',
    minAge: 22,
    weight: 14,
    maxPerLife: 1,
    when: bridge('prison_officer', 'police'),
    title: L('You keep meeting the same men inside. Maybe you should meet them earlier.', 'İçeride hep aynı adamlarla karşılaşıyorsun. Belki onlarla daha erken karşılaşmalısın.'),
    text: L(
      'A detective who brings prisoners to your wing says you read people better than half his squad. The police are recruiting, and your service counts.',
      'Koğuşuna mahkûm getiren bir komiser, insanları onun ekibinin yarısından iyi okuduğunu söylüyor. Emniyet alım yapıyor ve hizmet yılın sayılıyor.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Apply to the police', 'Emniyete başvur'),
        resolve: (c) => {
          const t = move(c, 'police');
          return c.t(
            `You traded the keys for a badge. Some faces from your old wing still nod at you in the street. New title: ${t}.`,
            `Anahtarları bırakıp rozeti taktın. Eski koğuşundan bazı yüzler sokakta hâlâ sana başını sallıyor. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Stay inside the walls', 'Duvarların içinde kal'], ['Somebody has to be decent in there. You stay, and the wing is calmer for it.', 'İçeride de düzgün biri olmalı. Kaldın ve koğuş bu sayede daha sakin.']),
    ],
  },
  {
    id: 'base.job_bridge_bekci_police',
    category: 'work',
    minAge: 22,
    weight: 14,
    maxPerLife: 1,
    when: (c) => tr(c) && bridge('bekci', 'police')(c),
    title: L('The precinct chief says your whistle is wasted on the night streets.', 'Karakol amiri, düdüğünün gece sokaklarında harcandığını söylüyor.'),
    text: L(
      'You know every shop shutter in the neighbourhood and which windows stay lit too late. The chief wants you in a patrol car instead of on foot.',
      'Mahalledeki her kepengi, hangi pencerenin geç saate kadar yandığını biliyorsun. Amir seni yaya devriye yerine ekip otosunda görmek istiyor.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Join the police', 'Polisliğe geç'),
        resolve: (c) => {
          const t = move(c, 'police');
          return c.t(
            `The shopkeepers threw you a little farewell with tea and simit. New title: ${t}.`,
            `Esnaf sana çay ve simitle küçük bir veda yaptı. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Keep walking your streets', 'Sokaklarında yürümeye devam et'], ['The neighbourhood sleeps easier when it hears your whistle. You stay.', 'Mahalle senin düdüğünü duyunca daha rahat uyuyor. Kaldın.']),
    ],
  },
  {
    id: 'base.job_bridge_paramedic_firefighter',
    category: 'work',
    minAge: 20,
    weight: 14,
    maxPerLife: 1,
    when: bridge('paramedic', 'firefighter'),
    title: L('At every crash you work beside the same fire crew. They want you on the truck.', 'Her kazada aynı itfaiye ekibiyle yan yana çalışıyorsun. Seni araçlarında istiyorlar.'),
    text: L(
      'They cut people out of cars, you keep them alive. Their chief says a firefighter who knows first aid is worth two who do not.',
      'Onlar insanları arabalardan kesip çıkarıyor, sen hayatta tutuyorsun. Amirleri, ilk yardım bilen bir itfaiyecinin bilmeyen ikisine bedel olduğunu söylüyor.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Join the fire service', 'İtfaiyeye geç'),
        resolve: (c) => {
          const t = move(c, 'firefighter');
          return c.t(
            `You swapped the siren for a bigger one. New title: ${t}.`,
            `Sireni daha büyüğüyle değiştin. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Stay in the ambulance', 'Ambulansta kal'], ['Someone has to be in the back of the ambulance. You stay.', 'Ambulansın arkasında birinin olması gerek. Kaldın.']),
    ],
  },

  // ================================================================ public life
  {
    id: 'base.job_bridge_police_politician',
    category: 'work',
    minAge: 30,
    weight: 14,
    maxPerLife: 1,
    when: bridge('police', 'politician', (c) => c.p.jobLevel >= 3),
    title: L('A party wants a tough, honest officer on its list for the council.', 'Bir parti, belediye meclisi listesine sert ama dürüst bir emniyetçi istiyor.'),
    text: L(
      'Everyone in the district knows your face and your record. The party chairman says the voters trust a uniform more than a suit. You would have to take the uniform off.',
      'İlçede herkes yüzünü de sicilini de biliyor. Parti başkanı, seçmenin takım elbiseden çok üniformaya güvendiğini söylüyor. Ama üniformayı çıkarman gerekecek.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Resign and run', 'İstifa et ve aday ol'),
        resolve: (c) => {
          const t = move(c, 'politician', 1, 7);
          return c.t(
            `You won a seat on your first ballot, with your old precinct voting as one. New title: ${t}.`,
            `Aday olduğun ilk seçimde koltuğu kazandın; eski karakolun tek vücut oy verdi. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Stay in the force', 'Teşkilatta kal'], ['Politics is a different kind of crime scene. You stay where the rules are clear.', 'Siyaset başka türlü bir olay yeri. Kuralların net olduğu yerde kaldın.']),
    ],
  },
  {
    id: 'base.job_bridge_muhtar_politician',
    category: 'work',
    minAge: 30,
    weight: 14,
    maxPerLife: 1,
    when: (c) => tr(c) && bridge('muhtar', 'politician', (x) => x.p.jobLevel >= 2)(c),
    title: L('The party offers the muhtar who fixed the street lamps a council seat.', 'Parti, sokak lambalarını yaktıran muhtara meclis üyeliği teklif ediyor.'),
    text: L(
      'The mayor\'s people noticed that your neighbourhood votes as one. They want you on the list for the municipal council. Someone else would have to take the muhtar\'s stamp.',
      'Belediye başkanının ekibi, mahallenin tek vücut oy verdiğini fark etti. Seni belediye meclisi listesine almak istiyorlar. Muhtarlık mührünü de başkası alacak.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Hand over the stamp and run', 'Mührü devret ve aday ol'),
        resolve: (c) => {
          const t = move(c, 'politician', 1, 7);
          return c.t(
            `The coffeehouse campaigned for you without being asked. New title: ${t}.`,
            `Kahvehane sen istemeden kampanyanı yürüttü. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Stay the neighbourhood\'s muhtar', 'Mahallenin muhtarı kal'], ['Up there you would be one of forty. Here you are the one they knock for.', 'Orada kırk kişiden biri olurdun. Burada kapısı çalınan sensin.'], 3),
    ],
  },
  {
    id: 'base.job_bridge_civil_servant_politician',
    category: 'work',
    minAge: 30,
    weight: 14,
    maxPerLife: 1,
    when: bridge('civil_servant', 'politician', (c) => c.p.jobLevel >= 2),
    title: L('You wrote the plans the council voted on. Now they want you to vote.', 'Meclisin oyladığı planları sen yazdın. Şimdi oyu senin vermeni istiyorlar.'),
    text: L(
      'You know where every budget line goes and which pipes are rotten. A local party wants someone who understands the machine. You would have to leave your pension track.',
      'Her bütçe kaleminin nereye gittiğini ve hangi boruların çürük olduğunu biliyorsun. Yerel bir parti, çarkın nasıl döndüğünü bilen birini arıyor. Kadroyu bırakman gerekecek.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Leave the office and stand for council', 'Kadroyu bırak, meclise aday ol'),
        resolve: (c) => {
          const t = move(c, 'politician', 1, 7);
          return c.t(
            `Your first speech was about drainage, and it won the room. New title: ${t}.`,
            `İlk konuşman kanalizasyon üzerineydi ve salonu kazandı. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Keep your desk and your pension', 'Masanı ve emekliliğini koru'], ['Councillors come and go. The clerk who knows where the files are stays.', 'Meclis üyeleri gelir geçer. Dosyaların yerini bilen memur kalır.']),
    ],
  },
  {
    id: 'base.job_bridge_imam_muhtar',
    category: 'work',
    minAge: 28,
    weight: 14,
    maxPerLife: 1,
    when: (c) => tr(c) && bridge('imam', 'muhtar', (x) => x.p.jobYears >= 3)(c),
    title: L('After Friday prayer, the elders ask you to run for muhtar.', 'Cuma namazından sonra mahallenin büyükleri muhtarlığa aday olmanı istiyor.'),
    text: L(
      'The old muhtar is retiring. The elders say you already know who is ill, who is out of work and whose son needs a job. "You do the work anyway," they say, "you might as well have the stamp."',
      'Eski muhtar bırakıyor. Büyükler, kimin hasta olduğunu, kimin işsiz kaldığını, kimin oğluna iş lazım olduğunu zaten bildiğini söylüyor. "İşi zaten sen yapıyorsun," diyorlar, "mühür de sende olsun."',
    ),
    choices: [
      {
        id: 'take',
        label: L('Leave the mosque and run', 'Camiden ayrıl ve aday ol'),
        resolve: (c) => {
          const t = move(c, 'muhtar', 1, 7);
          return c.t(
            `The ballot boxes were opened in the coffeehouse, and the count was not close. New title: ${t}.`,
            `Sandıklar kahvehanede açıldı ve sonuç hiç çekişmeli olmadı. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Stay with your congregation', 'Cemaatinle kal'], ['You thanked the elders and promised to help whoever wins. The mosque needs you more.', 'Büyüklere teşekkür ettin ve kim kazanırsa ona yardım edeceğine söz verdin. Caminin sana daha çok ihtiyacı var.'], 3),
    ],
  },
  {
    id: 'base.job_bridge_lawyer_judge',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: bridge('lawyer', 'judge', (c) => c.p.jobYears >= 3),
    title: (c) =>
      c.t('The bench is taking applications, and an old judge asks if you will sit the exam.', 'Hâkimlik sınavı açıldı; emekliliği yaklaşan bir hâkim sınava girip girmeyeceğini soruyor.'),
    text: (c) =>
      c.t(
        'You have argued in front of the same judge for years. After your last case, he asked you into his chambers and said the bench needs people who know what it is like on the other side. The pay is lower than a partner\'s, and the robe is heavier.',
        'Yıllardır aynı hâkimin önünde savunma yaptın. Son davandan sonra seni odasına çağırdı ve kürsünün, karşı tarafta durmanın ne demek olduğunu bilen insanlara ihtiyacı olduğunu söyledi. Maaş bir ortağınkinden az, cübbe ise daha ağır.',
      ),
    choices: [
      {
        id: 'take',
        label: (c) => c.t('Apply to the bench', 'Sınava gir'),
        resolve: (c) => {
          const t = move(c, 'judge', 0, 7);
          return c.t(
            `You passed, and the first case you heard was in the room where you once lost your first trial. New title: ${t}.`,
            `Sınavı geçtin; dinlediğin ilk dava, yıllar önce ilk davanı kaybettiğin salondaydı. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      {
        id: 'later',
        label: L('Buy the exam books and think about it', 'Sınav kitaplarını al, biraz düşün'),
        resolve: (c) => {
          c.h.stat('smarts', 2);
          return c.t('The books sit on your desk, under the files. You read a chapter a night, just in case.', 'Kitaplar masanda, dosyaların altında duruyor. Ne olur ne olmaz, her gece bir bölüm okuyorsun.');
        },
      },
      stay('stay', ['Stay at the bar', 'Avukatlığa devam et'], ['You like to fight for one side. Let someone else weigh both.', 'Bir tarafın kavgasını vermeyi seviyorsun. İki tarafı başkası tartsın.']),
    ],
  },
  {
    id: 'base.job_bridge_translator_diplomat',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: bridge('translator', 'diplomat'),
    title: L('You interpreted for a delegation, and the ambassador asked for your name.', 'Bir heyete tercümanlık yaptın ve büyükelçi adını sordu.'),
    text: L(
      'Three days of talks, and you caught the one sentence that would have ruined them. The foreign ministry is taking new attachés this year, and the ambassador says she will write a letter.',
      'Üç günlük görüşmede, her şeyi mahvedecek o tek cümleyi sen yakaladın. Dışişleri bu yıl yeni ataşe alıyor; büyükelçi sana bir referans mektubu yazacağını söylüyor.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Apply to the foreign service', 'Dışişlerine başvur'),
        resolve: (c) => {
          const t = move(c, 'diplomat', 0, 8);
          return c.t(
            `Now you do the talking, and someone else translates. New title: ${t}.`,
            `Artık konuşan sensin, çeviren başkası. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Stay behind the microphone', 'Mikrofonun arkasında kal'], ['You prefer to carry other people\'s words. They are lighter.', 'Başkalarının sözlerini taşımayı tercih ediyorsun. Daha hafif oluyorlar.']),
    ],
  },
  {
    id: 'base.job_bridge_teacher_preschool',
    category: 'work',
    minAge: 28,
    weight: 14,
    maxPerLife: 1,
    when: bridge('teacher', 'preschool', (c) => c.p.jobLevel >= 2),
    title: L('Parents keep asking you where to send their little ones. Why not to you?', 'Veliler küçük çocuklarını nereye vereceklerini hep sana soruyor. Neden sana değil?'),
    text: L(
      'There is no good nursery in the neighbourhood, and the ground floor of your building is empty. A small loan, two classrooms and your name on the gate.',
      'Mahallede doğru dürüst bir anaokulu yok ve apartmanının zemin katı boş. Küçük bir kredi, iki sınıf ve kapıda senin adın.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Open your own nursery', 'Kendi anaokulunu aç'),
        resolve: (c) => {
          const paid = cash(c, -12000);
          const t = move(c, 'preschool', 2, 7);
          return c.t(
            `Setting it up cost ${paid}, and every place was taken in a week. New title: ${t}.`,
            `Kurması ${paid} tuttu; bir haftada bütün kontenjan doldu. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Stay at your school', 'Okulunda kal'], ['You recommended a colleague\'s nursery instead. Your own class needs you in September.', 'Velilere bir meslektaşının anaokulunu önerdin. Eylülde senin sınıfın sana lazım.']),
    ],
  },

  // ================================================================ health
  {
    id: 'base.job_bridge_nurse_midwife',
    category: 'work',
    minAge: 23,
    weight: 14,
    maxPerLife: 1,
    when: bridge('nurse', 'midwife'),
    title: L('You delivered a baby in the lift, and the head midwife wants you in her unit.', 'Asansörde bir bebek doğurttun; başebe seni kendi servisinde istiyor.'),
    text: L(
      'The mother could not wait for the third floor. You did everything right, calmly, between the second and the third. The head midwife says the delivery ward has a place for you.',
      'Anne üçüncü katı bekleyemedi. İkinci katla üçüncü kat arasında, sakin sakin her şeyi doğru yaptın. Başebe, doğumhanede sana bir yer olduğunu söylüyor.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Move to the delivery ward', 'Doğumhaneye geç'),
        resolve: (c) => {
          const t = move(c, 'midwife');
          return c.t(
            `The family named the baby after the lift's floor number. Almost. New title: ${t}.`,
            `Aile bebeğe neredeyse asansörün kat numarasını ad koyacaktı. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Stay on your ward', 'Servisinde kal'], ['Your ward needs you more. You still visit the baby\'s photo on the delivery ward wall.', 'Servisinin sana daha çok ihtiyacı var. Doğumhanenin duvarındaki o bebeğin fotoğrafına hâlâ bakmaya gidiyorsun.']),
    ],
  },
  {
    id: 'base.job_bridge_physio_trainer',
    category: 'work',
    minAge: 25,
    weight: 14,
    maxPerLife: 1,
    when: bridge('physio', 'trainer'),
    title: L('A gym owner wants a partner who can fix the people his trainers break.', 'Bir spor salonu sahibi, hocalarının sakatladıklarını iyileştirecek bir ortak arıyor.'),
    text: L(
      'Half your patients come from the gym down the road. Its owner is tired and wants to sell a share to someone who knows a knee from the inside. In a few years the place could be yours.',
      'Hastalarının yarısı yolun aşağısındaki spor salonundan geliyor. Salonun sahibi yorulmuş; dizi içinden tanıyan birine hisse satmak istiyor. Birkaç yıla salon tamamen senin olabilir.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Buy into the gym', 'Salona ortak ol'),
        resolve: (c) => {
          const paid = cash(c, -6000);
          const t = move(c, 'trainer', 1);
          return c.t(
            `Your share cost ${paid}. Nobody in your gym squats wrong twice. New title: ${t}.`,
            `Hissen ${paid} tuttu. Senin salonunda kimse ikinci kez yanlış squat yapmıyor. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'good',
      },
      stay('stay', ['Stay in the clinic', 'Klinikte kal'], ['You send the owner a thank-you card for every patient. The clinic is quieter.', 'Gelen her hasta için salon sahibine bir teşekkür kartı gönderiyorsun. Klinik daha sakin.']),
    ],
  },

  // ================================================================ office
  {
    id: 'base.job_bridge_sales_marketing',
    category: 'work',
    minAge: 23,
    weight: 14,
    maxPerLife: 1,
    when: bridge('sales', 'marketing', (c) => c.p.jobLevel >= 2),
    title: L('Marketing wants the rep whose pitch they keep stealing.', 'Pazarlama ekibi, sunumunu hep kopyaladıkları satışçıyı istiyor.'),
    text: L(
      'Your one-liner ended up on a billboard and nobody told you. The marketing manager finally admits it and offers you a desk on her floor, with a smaller car and a bigger title one day.',
      'Senin bir cümlen kimse sana söylemeden bir reklam panosuna çıktı. Pazarlama müdürü sonunda bunu kabul ediyor ve kendi katında sana bir masa öneriyor: şirket arabası küçülür ama unvan bir gün büyür.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Move up to marketing', 'Pazarlamaya geç'),
        resolve: (c) => {
          const t = move(c, 'marketing', 1);
          return c.t(
            `No more quotas, and the next billboard has your name in the credits. New title: ${t}.`,
            `Artık kota yok ve bir sonraki reklamda adın künyede. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'good',
      },
      stay('stay', ['Keep selling', 'Satışa devam'], ['You like the handshake at the end of a deal. Billboards cannot shake hands.', 'Anlaşmanın sonundaki el sıkışmayı seviyorsun. Reklam panoları el sıkışamaz.']),
    ],
  },
  {
    id: 'base.job_bridge_accountant_banker',
    category: 'work',
    minAge: 25,
    weight: 14,
    maxPerLife: 1,
    when: bridge('accountant', 'banker', (c) => c.p.jobLevel >= 2),
    title: L('An investment bank wants the accountant who spotted the hole in its client\'s books.', 'Bir yatırım bankası, müşterisinin defterindeki açığı bulan muhasebeciyi istiyor.'),
    text: L(
      'You found the missing money in a company the bank was about to buy. The deal team wants you on their side of the table. Longer nights, much larger numbers.',
      'Bankanın satın almak üzere olduğu bir şirketin kayıp parasını sen buldun. Satın alma ekibi seni masanın kendi tarafında istiyor. Geceler daha uzun, rakamlar çok daha büyük.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Join the bank', 'Bankaya geç'),
        resolve: (c) => {
          const t = move(c, 'banker');
          return c.t(
            `Your first bonus was more than a year of your old salary. You still check the sums by hand. New title: ${t}.`,
            `İlk primin eski maaşının bir yılından fazlaydı. Hesapları hâlâ elle kontrol ediyorsun. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Keep your calm ledgers', 'Sakin defterlerinden ayrılma'], ['You like going home at six. The numbers are smaller, the evenings longer.', 'Altıda eve gitmeyi seviyorsun. Rakamlar küçük, akşamlar uzun.']),
    ],
  },
  {
    id: 'base.job_bridge_bank_teller_banker',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: bridge('bank_teller', 'banker', (c) => c.p.jobLevel >= 3),
    title: L('Head office wants the branch manager whose branch never misses a target.', 'Genel müdürlük, şubesi hiçbir hedefi kaçırmayan şube müdürünü istiyor.'),
    text: L(
      'You started behind the counter counting other people\'s money. Now the investment side wants someone who understands what real customers do with it.',
      'Gişenin arkasında başkalarının parasını sayarak başladın. Şimdi yatırım tarafı, gerçek müşterilerin parayla ne yaptığını bilen birini istiyor.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Move to head office', 'Genel müdürlüğe geç'),
        resolve: (c) => {
          const t = move(c, 'banker', 1);
          return c.t(
            `Your branch threw you a farewell with the good biscuits. New title: ${t}.`,
            `Şuben sana güzel bisküvilerle bir veda yaptı. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Keep your branch', 'Şubeni bırakma'], ['You know every customer by name. Head office would only know you by a number.', 'Her müşteriyi adıyla tanıyorsun. Genel müdürlük seni yalnızca bir sicil numarasıyla tanırdı.']),
    ],
  },
  {
    id: 'base.job_bridge_secretary_hr',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: bridge('secretary', 'hr', (c) => c.p.jobLevel >= 2),
    title: L('Everyone comes to your desk with their problems. HR has noticed.', 'Herkes derdini senin masana getiriyor. İnsan kaynakları bunu fark etti.'),
    text: L(
      'You know who is unhappy before they do, and who will quit before the letter. The HR manager says you have been doing her job for free.',
      'Kimin mutsuz olduğunu o fark etmeden, kimin istifa edeceğini mektup gelmeden biliyorsun. İK müdürü, yıllardır onun işini bedavaya yaptığını söylüyor.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Move to HR', 'İnsan kaynaklarına geç'),
        resolve: (c) => {
          const t = move(c, 'hr', 1);
          return c.t(
            `Now the problems come with forms and you get paid for listening. New title: ${t}.`,
            `Artık dertler formlarla geliyor ve dinlemenin karşılığını alıyorsun. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'good',
      },
      stay('stay', ['Keep the front desk', 'Ön masada kal'], ['The building runs through your desk. You like it that way.', 'Bütün bina senin masandan geçiyor. Böyle olması hoşuna gidiyor.']),
    ],
  },
  {
    id: 'base.job_bridge_engineer_data_scientist',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: bridge('engineer', 'data_scientist'),
    title: L('The data team keeps borrowing you. Now they want to keep you.', 'Veri ekibi seni sürekli ödünç alıyordu. Şimdi kalıcı olarak istiyor.'),
    text: L(
      'Your side project explained why customers leave better than three consultants did. The head of data says she can match your salary and give you the hardest questions in the company.',
      'Yan projen, müşterilerin neden gittiğini üç danışmandan iyi açıkladı. Veri ekibinin başındaki kadın maaşını eşleyebileceğini ve şirketin en zor sorularını sana vereceğini söylüyor.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Switch to the data team', 'Veri ekibine geç'),
        resolve: (c) => {
          const t = move(c, 'data_scientist', 1);
          return c.t(
            `You traded bug reports for charts that make executives go quiet. New title: ${t}.`,
            `Hata raporlarını, yöneticileri susturan grafiklerle değiştin. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'good',
      },
      stay('stay', ['Keep building things', 'Bir şeyler inşa etmeye devam et'], ['You would rather build the thing than measure it. They can still borrow you on Fridays.', 'Bir şeyi ölçmektense yapmayı tercih ediyorsun. Cumaları seni yine ödünç alabilirler.'], 2, 'smarts'),
    ],
  },

  // ================================================================ creative
  {
    id: 'base.job_bridge_journalist_writer',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: bridge('journalist', 'writer', (c) => c.p.jobYears >= 3),
    title: L('A publisher read your series and wants it as a book.', 'Bir yayınevi dizi haberlerini okudu ve bunu kitap yapmak istiyor.'),
    text: L(
      'Your long story about the town that lost its factory went further than anything you wrote. An editor calls with a book deal and an advance. You would have to leave the newsroom to write it.',
      'Fabrikasını kaybeden kasaba üzerine yazdığın uzun dizi, yazdığın her şeyden daha çok ses getirdi. Bir editör, avans ve kitap sözleşmesiyle arıyor. Yazmak için haber merkezinden ayrılman gerekecek.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Sign the book deal', 'Sözleşmeyi imzala'),
        resolve: (c) => {
          const adv = cash(c, 8000);
          const t = move(c, 'writer', 2, 8);
          return c.t(
            `The advance was ${adv}, and the book came out a year later with your name in large letters. New title: ${t}.`,
            `Avans ${adv} oldu; kitap bir yıl sonra kapağında büyük harflerle adınla çıktı. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      {
        id: 'nights',
        label: L('Keep the job and write it at night', 'İşi bırakma, geceleri yaz'),
        resolve: (c) => {
          const adv = cash(c, 2000);
          c.h.stat('health', -2);
          c.h.stat('smarts', 2);
          return c.t(`A smaller advance, ${adv}, and two years of very little sleep. The book is slowly getting there.`, `Daha küçük bir avans, ${adv}, ve iki yıl boyunca çok az uyku. Kitap yavaş yavaş ilerliyor.`);
        },
      },
      stay('stay', ['Say no and chase the next story', 'Reddet, bir sonraki haberin peşine düş'], ['A book is one story. The newsroom gives you a new one every morning.', 'Bir kitap tek bir hikâyedir. Haber merkezi sana her sabah yenisini veriyor.']),
    ],
  },
  {
    id: 'base.job_bridge_photographer_journalist',
    category: 'work',
    minAge: 22,
    weight: 14,
    maxPerLife: 1,
    when: bridge('photographer', 'journalist'),
    title: L('Your photo of the flood made the front page. The paper wants more.', 'Selde çektiğin fotoğraf manşete çıktı. Gazete devamını istiyor.'),
    text: L(
      'You were shooting a wedding when the river burst its banks, and you kept shooting. The editor wants a photojournalist with a press card, a fixed salary and no more brides.',
      'Dere taştığında bir düğün çekiyordun ve çekmeye devam ettin. Editör, basın kartı ve sabit maaşı olan bir foto muhabiri istiyor. Gelinlere veda.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Take the press card', 'Basın kartını al'),
        resolve: (c) => {
          const t = move(c, 'journalist');
          return c.t(
            `Your pictures now come with captions you write yourself. New title: ${t}.`,
            `Fotoğrafların artık senin yazdığın altyazılarla çıkıyor. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Stay freelance', 'Serbest çalışmaya devam et'], ['You sold them the flood photo and went back to weddings. Brides pay on time.', 'Sel fotoğrafını onlara sattın ve düğünlere döndün. Gelinler parayı zamanında ödüyor.']),
    ],
  },

  // ================================================================ the air
  {
    id: 'base.job_bridge_cabin_crew_pilot',
    category: 'work',
    minAge: 21,
    weight: 14,
    maxPerLife: 1,
    when: bridge('cabin_crew', 'pilot'),
    title: L('The airline\'s cadet scheme is open to its own crew this year.', 'Havayolunun pilot adayı programı bu yıl kendi kabin ekibine açıldı.'),
    text: L(
      'You have stood at the cockpit door a thousand times. The captain you fly with most says you have the calm for it, and the airline pays for training if you sign for seven years.',
      'Kokpit kapısının önünde bin kez durdun. En çok birlikte uçtuğun kaptan, bu iş için gereken sakinliğin sende olduğunu söylüyor. Yedi yıllık sözleşme imzalarsan eğitimi havayolu ödüyor.',
    ),
    choices: [
      {
        id: 'take',
        label: L('Apply for the cadet scheme', 'Pilot adaylığına başvur'),
        resolve: (c) => {
          const t = move(c, 'pilot', 0, 8);
          return c.t(
            `Eighteen months of study, and now you are the one making the announcements. New title: ${t}.`,
            `On sekiz ay ders çalıştın; artık anonsları yapan sensin. Yeni unvanın: ${t}.`,
          );
        },
        tone: 'big',
      },
      stay('stay', ['Stay in the cabin', 'Kabinde kal'], ['You like the passengers more than the instruments. The cockpit door stays closed.', 'Yolcuları göstergelerden daha çok seviyorsun. Kokpit kapısı kapalı kalsın.']),
    ],
  },
];
