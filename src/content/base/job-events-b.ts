import type { EventDef } from '../types';
import { inTr } from './events-flavour';
import { L, cash, fire, onAny, promo } from './career-helpers';

// Job events, group B: trades, the land and the sea, workshops, uniforms. Two per job (three for the big careers):
// one for anyone in the job, one only from the middle of the ladder up, so a long career climbs. Each fires once per life.

export const jobEventsB: EventDef[] = [
  // ================================================================ miner
  {
    id: 'base.job_miner_newlad',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('miner'),
    title: L('The new lad freezes at the cage door before the descent.', 'Yeni gelen çocuk inişten önce kafesin kapısında donup kaldı.'),
    text: L('Six hundred metres down, and he has gone white. The cage operator taps his watch.', 'Aşağısı altı yüz metre ve çocuğun yüzü kireç gibi. Kafesçi saatine vuruyor.'),
    choices: [
      {
        id: 'talk',
        label: L('Ride down beside him and talk the whole way', 'Yanında in, yol boyu konuş'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('You told him about your worst shift. By the bottom he was laughing. The foreman noticed who steadied him.', 'Ona en kötü vardiyanı anlattın. Dibe vardığınızda gülüyordu. Ustabaşı onu kimin toparladığını gördü.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'home',
        label: L('Send him up for the day', 'Bugünlük yukarıda kalsın'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('He came back the next morning and went down without a word. Some people need one day.', 'Ertesi sabah geldi ve tek kelime etmeden indi. Bazılarına bir gün lazım.');
        },
      },
      {
        id: 'push',
        label: L('Tell him the mine waits for no one', 'Maden kimseyi beklemez de'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('He went down shaking and quit at the end of the week. You heard he works in a bakery now. Good for him.', 'Titreyerek indi, hafta sonunda da bıraktı. Şimdi bir fırında çalışıyormuş. İyi de yapmış.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_miner_quota',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('miner')(c) && c.p.jobLevel >= 2,
    title: L('Head office wants twenty percent more coal with the same crew.', 'Merkez aynı ekiple yüzde yirmi fazla kömür istiyor.'),
    text: L('The order came by email, with a smiley. The props in the east gallery are already groaning.', 'Talimat e-postayla geldi, sonunda bir de gülen surat. Doğu galerisindeki dikmeler zaten inliyor.'),
    choices: [
      {
        id: 'refuse',
        label: L('Refuse in writing, with the safety report', 'Güvenlik raporuyla yazılı olarak reddet'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          c.h.stat('smarts', 1);
          return c.t('They sent an engineer, who read your report and quietly sided with you. The target went back to normal.', 'Bir mühendis yolladılar; raporunu okudu ve sessizce senden yana çıktı. Hedef eski hâline döndü.');
        },
        tone: 'good',
      },
      {
        id: 'shift',
        label: L('Add a paid extra shift', 'Ücretli ek vardiya koy'),
        resolve: (c) => {
          c.h.stat('health', -2);
          return c.t('The numbers came in and the crew got their overtime. You slept four hours a night for two months.', 'Rakamlar tuttu, ekip de mesaisini aldı. İki ay boyunca gecede dört saat uyudun.') + promo(c);
        },
      },
      {
        id: 'push',
        label: L('Push the crew harder', 'Ekibi daha çok sıkıştır'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', -2);
            return c.t('You hit the number. Nobody brought you çay for a month, and in a mine that is a verdict.', 'Hedefi tutturdun. Bir ay kimse sana çay getirmedi; madende bu bir hükümdür.');
          }
          c.h.stat('health', -4);
          c.h.stat('happiness', -6);
          return c.t('A prop gave way in the east gallery. Nobody was under it, by a minute. You did not sleep that night.', 'Doğu galerisinde bir dikme çöktü. Altında kimse yoktu; bir dakika farkla. O gece uyuyamadın.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ electrician
  {
    id: 'base.job_electrician_lights',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('electrician'),
    title: L('The street wants festive lights strung from balcony to balcony.', 'Sokak, balkondan balkona süs ışıkları gerilmesini istiyor.'),
    text: L('Everyone chipped in for the bulbs. Nobody chipped in for the cable, the ladder or you.', 'Ampuller için herkes para verdi. Kablo, merdiven ya da senin için veren yok.'),
    choices: [
      {
        id: 'proper',
        label: L('Do it properly, with a fused line', 'Sigortalı hatla, usulüne uygun yap'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('Took you a whole Sunday. The lights stayed on all season and the corner shop never charged you for bread again.', 'Koca bir pazarını aldı. Işıklar bütün sezon yandı; köşedeki bakkal da bir daha senden ekmek parası almadı.');
        },
        tone: 'good',
      },
      {
        id: 'quick',
        label: L('Run it off someone\'s kitchen socket', 'Birinin mutfak prizinden çek gitsin'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 3);
            return c.t('It held. You do not want to know how, and you will never put it on your website.', 'Dayandı. Nasıl dayandığını bilmek istemiyorsun; bunu kimseye de anlatmayacaksın.');
          }
          c.h.stat('happiness', -4);
          return c.t('The first rainy night blew the whole building\'s fuses. Six neighbours knocked on your door, in slippers.', 'İlk yağmurlu gece bütün apartmanın sigortası attı. Altı komşu terlikle kapına dayandı.');
        },
      },
      {
        id: 'quote',
        label: L('Give them a fair quote', 'Makul bir fiyat ver'),
        resolve: (c) => {
          const amt = cash(c, 150);
          return c.t(`They grumbled, paid ${amt}, and then admired the lights for a month.`, `Söylendiler, ${amt} ödediler, sonra da bir ay boyunca ışıklara hayran hayran baktılar.`);
        },
      },
    ],
  },
  {
    id: 'base.job_electrician_apprentice_panel',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('electrician')(c) && c.p.jobLevel >= 2,
    title: L('Your apprentice wired a panel backwards, and the inspector comes at nine.', 'Çırağın bir panoyu ters bağlamış; denetçi saat dokuzda geliyor.'),
    text: L('He has not noticed. It is eight-fifteen. He is whistling.', 'Kendisi fark etmemiş. Saat sekizi çeyrek geçiyor. Islık çalıyor.'),
    choices: [
      {
        id: 'teach',
        label: L('Make him find it himself, fast', 'Hatayı kendisi bulsun, hem de çabuk'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          c.h.stat('smarts', 1);
          return c.t('He found it at eight-fifty, white as a sheet. The panel passed. He will never wire one backwards again.', 'Dokuza on kala buldu, rengi atmıştı. Pano denetimden geçti. Bir daha asla ters bağlamayacak.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'fix',
        label: L('Fix it yourself in silence', 'Sessizce kendin düzelt'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('It passed. He still does not know. You are not sure that was kind.', 'Denetimden geçti. Çırak hâlâ bilmiyor. Bunun iyilik olduğundan emin değilsin.');
        },
      },
      {
        id: 'delay',
        label: L('Ask the inspector to come tomorrow', 'Denetçiden yarına ertelemesini iste'),
        resolve: (c) => {
          const amt = cash(c, -120);
          return c.t(`Rebooking cost you ${amt} and a very long sigh on the phone.`, `Randevuyu kaydırmak ${amt} ve telefonda çok uzun bir iç çekişe mal oldu.`);
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ farmer
  {
    id: 'base.job_farmer_tractor',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('farmer'),
    title: L('The tractor dies in the middle of sowing, with rain due Thursday.', 'Ekimin ortasında traktör öldü; perşembe yağmur bekleniyor.'),
    text: L('Smoke, a clank, then silence. Half the field is sown, half is waiting.', 'Önce duman, sonra bir tıngırtı, sonra sessizlik. Tarlanın yarısı ekili, yarısı bekliyor.'),
    choices: [
      {
        id: 'neighbour',
        label: L('Borrow the neighbour\'s tractor', 'Komşunun traktörünü iste'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('He lent it with a full tank and a lecture. You finished before the rain and owe him a harvest day.', 'Depoyu doldurup bir de nasihatle verdi. Yağmurdan önce bitirdin; ona bir hasat günü borçlusun.');
        },
        tone: 'good',
      },
      {
        id: 'fix',
        label: L('Fix it yourself under the stars', 'Yıldızların altında kendin tamir et'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.55)) {
            c.h.stat('smarts', 2);
            c.h.stat('happiness', 4);
            return c.t('A cracked fuel line and a lot of tape. It started at two in the morning. You cheered alone in a field.', 'Çatlak bir yakıt hortumu ve bolca bant. Gece ikide çalıştı. Tarlanın ortasında tek başına sevinç çığlığı attın.');
          }
          c.h.stat('happiness', -4);
          const amt = cash(c, -300);
          return c.t(`You made it worse. The mechanic charged ${amt} and the face he made was free.`, `Daha da beter ettin. Tamirci ${amt} aldı; yüzünü buruşturması bedavaydı.`);
        },
      },
      {
        id: 'wait',
        label: L('Sow the rest after the rain', 'Kalanını yağmurdan sonra ek'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('The late half came up thin. Not a disaster, just a smaller year.', 'Geç ekilen yarı cılız çıktı. Felaket değil; sadece daha küçük bir yıl.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_farmer_developer',
    category: 'work',
    minAge: 25,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('farmer')(c) && c.p.jobLevel >= 2,
    title: L('A developer wants to buy your lower field for a housing estate.', 'Bir müteahhit alt tarlanı site yapmak için satın almak istiyor.'),
    text: L('He walks the edge of it in clean shoes and names a number that makes your knees soft.', 'Temiz ayakkabılarıyla tarlanın kenarında yürüyor ve dizlerinin bağını çözen bir rakam söylüyor.'),
    choices: [
      {
        id: 'sell',
        label: L('Sell the lower field', 'Alt tarlayı sat'),
        resolve: (c) => {
          const amt = cash(c, 20000);
          c.h.stat('happiness', -1);
          return c.t(`${amt} in the bank. Some evenings you drive past the new roofs and cannot quite look.`, `Bankada ${amt}. Bazı akşamlar yeni çatıların önünden geçerken başını çeviremiyorsun.`);
        },
      },
      {
        id: 'keep',
        label: L('Keep it. Your grandfather planted those walnuts', 'Satma; o cevizleri deden dikti'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('The walnuts gave a record crop that autumn, as if they knew.', 'Cevizler o sonbahar rekor verdi; sanki biliyorlardı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'haggle',
        label: L('Hold out for more', 'Daha fazlasını bekle'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.4)) {
            const amt = cash(c, 28000);
            return c.t(`He came back a month later and paid ${amt}. You bought a better tractor before the ink was dry.`, `Bir ay sonra geri geldi ve ${amt} ödedi. Mürekkep kurumadan daha iyi bir traktör aldın.`);
          }
          c.h.stat('happiness', -3);
          return c.t('He bought the field next door instead. Now you have a view of a car park.', 'Onun yerine yandaki tarlayı aldı. Artık manzaran bir otopark.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ fisher
  {
    id: 'base.job_fisher_plastic',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('fisher'),
    title: L('The nets come up full of plastic instead of fish.', 'Ağlar balık yerine plastikle dolu çıktı.'),
    text: L('Bottles, a sandal, a whole garden chair. Three fish look embarrassed in the middle.', 'Şişeler, bir terlik, koca bir bahçe sandalyesi. Ortada üç balık mahcup mahcup bakıyor.'),
    choices: [
      {
        id: 'haul',
        label: L('Bring it all back to port', 'Hepsini limana götür'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('The harbour master took a photo of you with the chair. It ended up on the noticeboard, then in the local paper.', 'Liman başkanı sandalyeyle fotoğrafını çekti. Önce ilan panosuna, sonra yerel gazeteye çıktı.');
        },
        tone: 'good',
      },
      {
        id: 'dump',
        label: L('Throw it back and shoot the net again', 'Denize geri at, ağı yeniden at'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('The same chair came up two hours later. The sea has a sense of humour.', 'İki saat sonra aynı sandalye yine çıktı. Denizin de bir espri anlayışı var.');
        },
        tone: 'bad',
      },
      {
        id: 'keep',
        label: L('Keep the chair', 'Sandalyeyi al'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('It sits on the deck now. The skipper says it is the most comfortable thing on the boat.', 'Artık güvertede duruyor. Reis teknedeki en rahat şeyin o olduğunu söylüyor.');
        },
      },
    ],
  },
  {
    id: 'base.job_fisher_closed_season',
    category: 'work',
    minAge: 23,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('fisher')(c) && c.p.jobLevel >= 2,
    title: L('Your crew wants to fish one night in the closed season.', 'Tayfan av yasağında bir gece çıkmak istiyor.'),
    text: L('Just one night, they say. The bank wants its payment and the shoal is right there on the sonar.', 'Bir geceliğine, diyorlar. Banka taksitini istiyor, sürü de sonarda tam orada.'),
    choices: [
      {
        id: 'refuse',
        label: L('Refuse. The ban is there for a reason', 'Reddet; yasak boşuna konmadı'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('They sulked for a week. When the season opened, the catch was the best in years, and they stopped sulking.', 'Bir hafta surat astılar. Sezon açılınca av yılların en iyisiydi; surat da kalmadı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'pay',
        label: L('Lend them the money yourself', 'Parayı cebinden ver'),
        resolve: (c) => {
          const amt = cash(c, -800);
          return c.t(`${amt} out of your pocket. Two of them paid it back. One of them still owes you, and always will.`, `Cebinden ${amt} çıktı. İkisi geri ödedi. Biri hâlâ borçlu; hep de öyle kalacak.`);
        },
      },
      {
        id: 'go',
        label: L('Go out, lights off', 'Işıkları söndürüp çık'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            const amt = cash(c, 900);
            c.h.stat('happiness', -1);
            return c.t(`A full hold and ${amt}. Nobody saw. You still look away from the coast guard on the quay.`, `Ambar doldu, ${amt} kazandın. Kimse görmedi. Rıhtımda sahil güvenlikle göz göze gelmemeye hâlâ dikkat ediyorsun.`);
          }
          const amt = cash(c, -1500);
          c.h.stat('happiness', -6);
          return c.t(`The coast guard was waiting. A fine of ${amt}, the catch confiscated, and your name in a file.`, `Sahil güvenlik bekliyormuş. ${amt} ceza, av el konuldu, adın da bir dosyaya geçti.`);
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ mechanic
  {
    id: 'base.job_mechanic_envelope',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('mechanic'),
    title: L('Under a customer\'s spare tyre you find an envelope stuffed with cash.', 'Bir müşterinin stepnesinin altında para dolu bir zarf buldun.'),
    text: L('A lot of cash. The customer is a retired teacher who brings you biscuits.', 'Epey para. Müşteri sana bisküvi getiren emekli bir öğretmen.'),
    choices: [
      {
        id: 'call',
        label: L('Call her right away', 'Hemen ara'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('It was her savings, hidden "from burglars". She cried, then sent half the street to your garage.', 'Birikimiymiş, "hırsızlardan" saklamış. Ağladı, sonra yarım mahalleyi senin dükkâna yolladı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'leave',
        label: L('Put it back exactly where it was', 'Tam bulduğun yere geri koy'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('You said nothing. Every time she comes in now, you wonder if it is still there.', 'Hiçbir şey demedin. Her geldiğinde zarfın hâlâ orada olup olmadığını merak ediyorsun.');
        },
      },
      {
        id: 'note',
        label: L('Leave a note: "Banks exist"', 'İçine not bırak: "Bankalar diye bir şey var"'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('She came back the next week, mortified, and opened an account. She also brought a whole cake.', 'Bir hafta sonra utana sıkıla geldi ve hesap açtırdığını söyledi. Bu sefer koca bir pasta getirdi.');
        },
      },
    ],
  },
  {
    id: 'base.job_mechanic_rival',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('mechanic')(c) && c.p.jobLevel >= 2,
    title: L('A shiny new garage opens across the street at half your prices.', 'Karşıya yepyeni bir tamirhane açıldı, fiyatları seninkinin yarısı.'),
    text: L('Balloons, a sign, free çay. Two of your regulars are already parked there.', 'Balonlar, tabela, bedava çay. Müdavimlerinden ikisi şimdiden orada park etmiş.'),
    choices: [
      {
        id: 'quality',
        label: L('Change nothing. Let the work speak', 'Hiçbir şeyi değiştirme; işin konuşsun'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Within three months both regulars came back with cars the other place had "fixed". You fixed them again.', 'Üç ay içinde iki müdavim de öteki dükkânın "tamir ettiği" arabalarla geri geldi. Sen yeniden tamir ettin.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'cut',
        label: L('Cut your prices too', 'Sen de fiyat kır'),
        resolve: (c) => {
          const amt = cash(c, -600);
          return c.t(`A price war. You lost about ${amt} over the season and both garages look tired now.`, `Fiyat savaşı. Sezon boyunca aşağı yukarı ${amt} kaybettin; artık iki dükkân da yorgun görünüyor.`);
        },
        tone: 'bad',
      },
      {
        id: 'visit',
        label: L('Walk over and say hello', 'Gidip bir merhaba de'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('The owner is twenty-six and terrified. Now he sends you the gearboxes and you send him the tyres.', 'Sahibi yirmi altı yaşında ve ödü kopuyor. Artık şanzımanları sana yolluyor, sen de lastikleri ona.');
        },
      },
    ],
  },

  // ================================================================ construction
  {
    id: 'base.job_construction_concrete',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('construction'),
    title: L('The concrete mixer arrives two hours early and the forms are not ready.', 'Beton mikseri iki saat erken geldi, kalıplar daha hazır değil.'),
    text: L('The driver keeps the drum turning and the meter running. Concrete does not wait.', 'Şoför tamburu döndürüyor, saat de işliyor. Beton beklemez.'),
    choices: [
      {
        id: 'rush',
        label: L('Rally the crew and finish the forms', 'Ekibi topla, kalıpları bitirin'),
        resolve: (c) => {
          c.h.stat('health', -1);
          c.h.stat('happiness', 4);
          return c.t('Forty minutes of shouting and hammering. The pour went in clean. The foreman bought everyone pide.', 'Kırk dakika bağırış çağırış ve çekiç sesi. Döküm tertemiz oldu. Usta herkese pide ısmarladı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'send',
        label: L('Send the truck away', 'Mikseri geri gönder'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('The plant charged for the wasted load and the boss made a face. But nothing poured into a crooked form.', 'Santral boşa giden yükün parasını kesti, patron da surat yaptı. Ama eğri kalıba beton dökülmedi.');
        },
      },
      {
        id: 'pour',
        label: L('Pour into what is ready', 'Hazır olan kısma dök'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 2);
            return c.t('It held. The joint is ugly, but it is behind plaster now and only you know.', 'Dayandı. Ek yeri çirkin oldu ama şimdi sıvanın arkasında; bir tek sen biliyorsun.');
          }
          c.h.stat('happiness', -5);
          return c.t('A form burst. Concrete everywhere, a long day with shovels and a longer talk with the boss.', 'Bir kalıp patladı. Her yer beton; küreklerle uzun bir gün, patronla daha da uzun bir konuşma.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_construction_shards',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('construction'),
    title: L('Your shovel hits old pottery at the bottom of the foundation trench.', 'Temel çukurunun dibinde küreğin eski bir çömleğe çarptı.'),
    text: L('Painted pieces, very old, and more under them. If you report it, the site stops for months.', 'Boyalı parçalar, çok eski, altında da daha fazlası var. Haber verirsen şantiye aylarca durur.'),
    choices: [
      {
        id: 'report',
        label: L('Report it', 'Haber ver'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          c.h.stat('smarts', 2);
          return c.t('The archaeologists came. The boss swore for a week. Your name is on a museum card now, in very small letters.', 'Arkeologlar geldi. Patron bir hafta sövdü. Artık bir müze etiketinde adın yazıyor; çok küçük harflerle.');
        },
        tone: 'good',
      },
      {
        id: 'cover',
        label: L('Cover it and keep digging, like the boss would want', 'Üstünü ört, kazmaya devam; patron da bunu ister'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('The slab went over it on Monday. Sometimes, standing on that floor, you feel it under your feet.', 'Pazartesi üstüne döşeme döküldü. Bazen o katta dururken ayağının altında hissediyorsun.');
        },
        tone: 'bad',
      },
      {
        id: 'pocket',
        label: L('Pocket one small piece', 'Küçük bir parçayı cebe at'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('It sits on your shelf. A potter touched it thousands of years ago. You dust it more carefully than anything you own.', 'Rafında duruyor. Binlerce yıl önce bir çömlekçi dokunmuş ona. Sahip olduğun her şeyden daha özenle tozunu alıyorsun.');
        },
      },
    ],
  },
  {
    id: 'base.job_construction_nets',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('construction')(c) && c.p.jobLevel >= 3,
    title: L('Inspection day, and the safety nets are still in their packaging.', 'Denetim günü ve güvenlik ağları hâlâ ambalajında.'),
    text: L('The inspector parks at the gate. Your site has six floors and zero nets up.', 'Denetçi kapıya park ediyor. Şantiyen altı katlı, gerilmiş tek bir ağ yok.'),
    choices: [
      {
        id: 'honest',
        label: L('Meet him at the gate and say it straight', 'Kapıda karşıla, dobra dobra söyle'),
        resolve: (c) => {
          const amt = cash(c, -400);
          c.h.stat('happiness', 3);
          return c.t(`A fine of ${amt} and a week to fix it. He said honesty is rarer on sites than nets.`, `${amt} ceza ve düzeltmek için bir hafta. Şantiyelerde dürüstlüğün ağdan daha nadir olduğunu söyledi.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'stall',
        label: L('Stall him with çay while the crew hangs nets', 'Ekip ağları gerene kadar çayla oyala'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 2);
            return c.t('Three glasses of çay and a long story about your uncle. By the time he went up, the nets were on.', 'Üç bardak çay ve amcan hakkında uzun bir hikâye. Yukarı çıktığında ağlar gerilmişti.');
          }
          const amt = cash(c, -1200);
          c.h.stat('happiness', -5);
          return c.t(`He saw a worker on the fifth floor waving a net like a flag. ${amt} in fines and the site shut for a week.`, `Beşinci katta ağı bayrak gibi sallayan bir işçi gördü. ${amt} ceza ve bir hafta mühür.`);
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ butcher
  {
    id: 'base.job_butcher_coldroom',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('butcher'),
    title: L('The cold room breaks down on the hottest Friday of the year.', 'Yılın en sıcak cumasında soğuk hava deposu bozuldu.'),
    text: L('The thermometer climbs one degree every twenty minutes. The repairman says "after the weekend".', 'Termometre her yirmi dakikada bir derece çıkıyor. Tamirci "hafta sonundan sonra" diyor.'),
    choices: [
      {
        id: 'sale',
        label: L('Sell everything cheap today', 'Bugün her şeyi ucuza sat'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('A queue to the corner. You sold out by four and half the neighbourhood had a barbecue in your honour.', 'Köşeye kadar kuyruk. Saat dörtte her şey bitti; mahallenin yarısı senin şerefine mangal yaktı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'ice',
        label: L('Buy every bag of ice in town', 'Şehirdeki bütün buzu satın al'),
        resolve: (c) => {
          const amt = cash(c, -250);
          return c.t(`${amt} of ice and a sleepless night. Most of it survived. You smell of sawdust and cold.`, `${amt} buz parası ve uykusuz bir gece. Çoğu kurtuldu. Üstün başın talaş ve soğuk kokuyor.`);
        },
      },
      {
        id: 'hope',
        label: L('Close the door and hope', 'Kapıyı kapat, umut et'),
        resolve: (c) => {
          const amt = cash(c, -900);
          c.h.stat('happiness', -5);
          return c.t(`Monday morning you opened the door and closed it again. ${amt} into the bin.`, `Pazartesi sabahı kapıyı açtın ve hemen geri kapattın. ${amt} çöpe gitti.`);
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_butcher_restaurant',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('butcher')(c) && c.p.jobLevel >= 2,
    title: L('A smart restaurant wants your whole weekly lamb supply under contract.', 'Şık bir restoran haftalık bütün kuzunu sözleşmeyle almak istiyor.'),
    text: L('Good money, every week. But your neighbourhood customers would get none.', 'İyi para, her hafta. Ama mahalledeki müşterilerine hiç kalmayacak.'),
    choices: [
      {
        id: 'half',
        label: L('Offer them half', 'Yarısını teklif et'),
        resolve: (c) => {
          const amt = cash(c, 1500);
          c.h.stat('happiness', 4);
          return c.t(`They took it. ${amt} over the year, and the old ladies still get their Saturday chops.`, `Kabul ettiler. Yıl boyunca ${amt}; yaşlı teyzeler de cumartesi pirzolalarını almaya devam ediyor.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'all',
        label: L('Sign for all of it', 'Hepsini imzala'),
        resolve: (c) => {
          const amt = cash(c, 3000);
          c.h.stat('happiness', -3);
          return c.t(`${amt} richer. The neighbourhood started going to the supermarket. Some of them stopped saying hello.`, `${amt} daha zenginsin. Mahalle markete gitmeye başladı. Bazıları selamı da kesti.`);
        },
      },
      {
        id: 'no',
        label: L('Say no. You are a neighbourhood butcher', 'Hayır de; sen mahalle kasabısın'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('The chef sulked, then came in on a Saturday and queued like everyone else.', 'Şef küstü, sonra bir cumartesi gelip herkes gibi sıraya girdi.');
        },
      },
    ],
  },

  // ================================================================ baker
  {
    id: 'base.job_baker_halfloaf',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('baker'),
    title: L('A child comes every morning with exactly half the price of a loaf.', 'Bir çocuk her sabah tam yarım ekmek parasıyla geliyor.'),
    text: L('Always the same coins, always counted twice on the counter.', 'Hep aynı bozukluklar; tezgâhta hep iki kere sayılıyor.'),
    choices: [
      {
        id: 'hook',
        label: (c) => (inTr(c) ? c.t('Start a pay-it-forward hook', 'Askıda ekmek başlat') : c.t('Start a pay-it-forward board', 'Askıda ekmek başlat')),
        resolve: (c) => {
          c.h.stat('happiness', 7);
          return c.t('Customers started paying for an extra loaf. The child now takes a whole one with his head up.', 'Müşteriler fazladan bir ekmek parası bırakmaya başladı. Çocuk artık bütün ekmeği başı dik alıyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'half',
        label: L('Sell him half a loaf', 'Yarım ekmek ver'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Fair is fair. He says thank you every time. You cut the half a little generously.', 'Hak neyse o. Her seferinde teşekkür ediyor. Sen de yarımı biraz cömert kesiyorsun.');
        },
      },
      {
        id: 'ask',
        label: L('Ask him what is going on at home', 'Evde neler olduğunu sor'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('He went red and did not come back for a week. Some questions cost more than bread.', 'Kıpkırmızı oldu ve bir hafta gelmedi. Bazı sorular ekmekten pahalıya patlar.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_baker_starter',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('baker')(c) && c.p.jobLevel >= 2,
    title: L('Someone wants to buy your old sourdough starter.', 'Biri yıllanmış ekşi mayanı satın almak istiyor.'),
    text: L('A city bakery heard about it. They offer real money for a jar of what you feed every night.', 'Şehirdeki bir fırın duymuş. Her gece beslediğin şeyin bir kavanozu için ciddi para teklif ediyorlar.'),
    choices: [
      {
        id: 'sell',
        label: L('Sell them a jar', 'Bir kavanoz sat'),
        resolve: (c) => {
          const amt = cash(c, 400);
          return c.t(`${amt} for flour and water. Their bread is fine. Yours is still better; it is the hands, not the jar.`, `Un ve su için ${amt}. Onların ekmeği fena değil. Seninki hâlâ daha iyi; mesele kavanoz değil, el.`);
        },
      },
      {
        id: 'gift',
        label: L('Give it away and teach them to feed it', 'Hediye et, nasıl besleneceğini öğret'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('They printed your name on their bags: "starter from a master in the old quarter". Customers came looking for you.', 'Poşetlerine adını bastılar: "Mayası eski mahallenin ustasından." Müşteriler seni aramaya geldi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'refuse',
        label: L('Refuse. That starter is family', 'Reddet; o maya aileden'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('You fed it extra that night, as if it had been through something.', 'O gece mayayı fazladan besledin; sanki başından bir şey geçmiş gibi.');
        },
      },
    ],
  },

  // ================================================================ warehouse
  {
    id: 'base.job_warehouse_lean',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('warehouse'),
    title: L('A pallet tower in aisle seven is leaning. Slightly. Then a bit more.', 'Yedinci koridordaki palet kulesi yatıyor. Hafifçe. Sonra biraz daha.'),
    text: L('Someone stacked it in a hurry on the night shift. People walk past it with their headphones on.', 'Gece vardiyasında biri aceleyle istiflemiş. İnsanlar kulaklıklarıyla yanından geçip gidiyor.'),
    choices: [
      {
        id: 'cordon',
        label: L('Tape off the aisle and call it in', 'Koridoru şeritle kapat, bildir'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('The supervisor grumbled about the delay, then saw the tilt and went quiet. Your name went into the safety report, kindly.', 'Amir gecikmeye söylendi, sonra eğimi görünce sustu. Adın güvenlik raporuna geçti; iyi anlamda.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'fix',
        label: L('Restack it yourself with the forklift', 'Forkliftle kendin yeniden istifle'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 3);
            return c.t('Slow, careful, sweaty. Done. Someone clapped from the loading bay.', 'Yavaş, dikkatli, ter içinde. Bitti. Yükleme rampasından biri alkışladı.');
          }
          c.h.stat('health', -5);
          return c.t('Two boxes came down. One clipped your shoulder. It was only toilet paper, which is not how you will tell it.', 'İki koli düştü. Biri omzunu sıyırdı. Sadece tuvalet kâğıdıydı; ama sen hikâyeyi öyle anlatmayacaksın.');
        },
      },
      {
        id: 'ignore',
        label: L('Not your aisle', 'Senin koridorun değil'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('It came down at two in the morning on nobody. The meeting about it lasted three hours.', 'Gece ikide kimsenin üstüne düşmeden yıkıldı. Bununla ilgili toplantı üç saat sürdü.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_warehouse_peak',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('warehouse')(c) && c.p.jobLevel >= 2,
    title: L('Peak season: the order backlog hits three days and head office is calling.', 'Yoğun sezon: sipariş birikmesi üç güne çıktı, merkez arıyor.'),
    text: L('The conveyor is full, the trucks are late, and your best picker has the flu.', 'Bant dolu, kamyonlar gecikiyor, en iyi toplayıcın da grip.'),
    choices: [
      {
        id: 'temps',
        label: L('Bring in temps and train them fast', 'Geçici işçi al, hızlıca eğit'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          c.h.stat('smarts', 1);
          return c.t('Chaotic for two days, smooth by the fourth. One of the temps turned out brilliant and stayed.', 'İki gün kaos, dördüncü gün tıkır tıkır. Geçicilerden biri cevher çıktı ve kaldı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'overtime',
        label: L('Everyone on overtime, you included', 'Herkes fazla mesaiye, sen de'),
        resolve: (c) => {
          c.h.stat('health', -3);
          return c.t('The backlog cleared in a week. So did everyone\'s patience.', 'Birikme bir haftada eridi. Herkesin sabrı da.');
        },
      },
      {
        id: 'honest',
        label: L('Tell head office the truth: it takes a week', 'Merkeze doğruyu söyle: bir hafta sürer'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('They did not like it. They liked it even less when the other depots, who had promised two days, took ten.', 'Hoşlarına gitmedi. İki gün sözü verip on günde bitiren öteki depoları görünce daha da az hoşlarına gitti.');
        },
      },
    ],
  },

  // ================================================================ gardener
  {
    id: 'base.job_gardener_drought',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('gardener'),
    title: L('A client wants a green lawn all summer, during a hosepipe ban.', 'Bir müşteri, sulama yasağı varken bütün yaz yemyeşil çim istiyor.'),
    text: L('"I don\'t care how," she says, from the shade.', '"Nasıl yaparsan yap," diyor gölgeden.'),
    choices: [
      {
        id: 'meadow',
        label: L('Talk her into a wildflower meadow', 'Onu kır çiçeği tarhına ikna et'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('Poppies, bees, butterflies. The neighbours now ask her who her gardener is. She tells them, proudly.', 'Gelincikler, arılar, kelebekler. Komşular artık bahçıvanının kim olduğunu soruyor. O da gururla adını veriyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'night',
        label: L('Water it at night with a watering can', 'Gece kovayla sula'),
        resolve: (c) => {
          c.h.stat('health', -2);
          return c.t('The lawn stayed green. You did not stay rested. The neighbour across the road knows, and says nothing.', 'Çim yeşil kaldı. Sen dinç kalmadın. Karşı komşu biliyor ama bir şey demiyor.');
        },
      },
      {
        id: 'paint',
        label: L('Suggest lawn paint, as a joke', 'Şaka olsun diye çim boyası öner'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('She said yes. You spent a day spray-painting grass and you will not be putting it on your business card.', 'Kabul etti. Bir günün çim boyamakla geçti; bunu kartvizitine yazmayacaksın.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_gardener_park_tender',
    category: 'work',
    minAge: 25,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('gardener')(c) && c.p.jobLevel >= 2,
    title: L('The council opens a tender to landscape the new park.', 'Belediye yeni parkın peyzajı için ihale açtı.'),
    text: L('A real project: three hectares, a pond, a playground. The big firms are bidding too.', 'Gerçek bir proje: otuz dönüm, bir gölet, bir oyun parkı. Büyük firmalar da teklif veriyor.'),
    choices: [
      {
        id: 'native',
        label: L('Bid fair, with native plants that need little water', 'Az su isteyen yerli bitkilerle makul teklif ver'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            const amt = cash(c, 6000);
            c.h.stat('happiness', 6);
            return c.t(`You won on the water budget alone. ${amt} and a park that will outlive you.`, `Sırf su bütçesi sayesinde kazandın. ${amt} ve senden uzun yaşayacak bir park.`);
          }
          c.h.stat('happiness', -2);
          return c.t('A big firm won with lawn and palm trees. Three summers later they called you to fix it.', 'Büyük bir firma çimle ve palmiyelerle kazandı. Üç yaz sonra düzeltmen için seni aradılar.');
        },
        tone: 'good',
      },
      {
        id: 'low',
        label: L('Bid low to win', 'Kazanmak için düşük teklif ver'),
        resolve: (c) => {
          const amt = cash(c, 1000);
          c.h.stat('health', -3);
          return c.t(`You won and made ${amt}, barely, working Sundays for a year.`, `Kazandın; bir yıl boyunca pazarları da çalışıp zar zor ${amt} kâr ettin.`);
        },
      },
      {
        id: 'skip',
        label: L('Skip it. Too big for you', 'Boş ver; sana büyük'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('You walk past the park sometimes and rearrange it in your head.', 'Bazen parkın yanından geçerken kafanda yeniden düzenliyorsun.');
        },
      },
    ],
  },

  // ================================================================ house painter
  {
    id: 'base.job_painter_different',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('house_painter'),
    title: L('Two coats in, the client says the colour looks "different on the wall".', 'İki kat sürmüşsün, müşteri rengin "duvarda başka durduğunu" söylüyor.'),
    text: L('She is holding the swatch she chose against the wall she painted. They are the same.', 'Seçtiği renk kartelasını boyadığın duvara tutuyor. İkisi aynı.'),
    choices: [
      {
        id: 'light',
        label: L('Show her the wall in morning light', 'Duvarı sabah ışığında göster'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('At nine the next morning she gasped and said it was perfect. She also booked you for the bedroom.', 'Ertesi sabah dokuzda "mükemmel" deyip iç geçirdi. Yatak odasını da sana verdi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'redo',
        label: L('Repaint it a shade lighter', 'Bir ton açığıyla yeniden boya'),
        resolve: (c) => {
          const amt = cash(c, 120);
          c.h.stat('health', -1);
          return c.t(`She paid ${amt} extra and loved it. It looks exactly the same.`, `${amt} fazladan ödedi ve bayıldı. Tıpatıp aynı görünüyor.`);
        },
      },
      {
        id: 'argue',
        label: L('Tell her it is the same colour', 'Aynı renk olduğunu söyle'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('You were right. She did not call you again. Being right is a poor customer.', 'Haklıydın. Bir daha aramadı. Haklı çıkmak kötü bir müşteridir.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_painter_hotel',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('house_painter')(c) && c.p.jobLevel >= 2,
    title: L('A hotel wants forty rooms painted in eleven days, before the season.', 'Bir otel sezondan önce kırk odanın on bir günde boyanmasını istiyor.'),
    text: L('Good money. You have three painters and one of them is your cousin.', 'Para iyi. Elinde üç boyacı var, biri de kuzenin.'),
    choices: [
      {
        id: 'crew',
        label: L('Hire two more and run shifts', 'İki kişi daha al, vardiyalı çalışın'),
        resolve: (c) => {
          const amt = cash(c, 3500);
          c.h.stat('happiness', 4);
          return c.t(`Done on day ten. ${amt} after wages, and the hotel wants you for the lobby next year.`, `Onuncu gün bitti. Yevmiyelerden sonra ${amt}; otel seneye lobiyi de sana yaptırmak istiyor.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'half',
        label: L('Take twenty rooms only', 'Sadece yirmi odayı al'),
        resolve: (c) => {
          const amt = cash(c, 1500);
          return c.t(`${amt}, no drama. Someone else did the other twenty, badly, and you could tell from the corridor.`, `${amt}, olaysız. Öteki yirmisini başkası yaptı, kötü yaptı; koridordan bile belliydi.`);
        },
      },
      {
        id: 'all',
        label: L('Take all forty with your three', 'Kırkını da üç kişiyle al'),
        badge: 'Risky',
        resolve: (c) => {
          c.h.stat('health', -4);
          if (c.rng.chance(0.4)) {
            const amt = cash(c, 4000);
            return c.t(`You finished at midnight on day eleven. ${amt} and nobody in the crew can lift their arms.`, `On birinci günün gece yarısında bitirdiniz. ${amt}; ekipte kolunu kaldırabilen kalmadı.`);
          }
          const amt = cash(c, 800);
          c.h.stat('happiness', -4);
          return c.t(`Twelve rooms were still wet when the guests arrived. The hotel paid ${amt} and a lot of complaints.`, `Misafirler geldiğinde on iki oda hâlâ yaştı. Otel ${amt} ödedi, bir de bolca şikâyet.`);
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ shepherd
  {
    id: 'base.job_shepherd_snowlamb',
    category: 'work',
    minAge: 16,
    weight: 14,
    maxPerLife: 1,
    when: onAny('shepherd'),
    title: L('A lamb is born in the snow, far from the fold.', 'Ağıldan çok uzakta, karın içinde bir kuzu doğdu.'),
    text: L('The ewe is calling. The lamb is not moving much. It is an hour back, and getting dark.', 'Koyun meliyor. Kuzu pek kıpırdamıyor. Geri dönüş bir saat ve hava kararıyor.'),
    choices: [
      {
        id: 'carry',
        label: L('Carry it inside your coat', 'Paltonun içinde taşı'),
        resolve: (c) => {
          c.h.stat('health', -1);
          c.h.stat('happiness', 7);
          return c.t('It warmed against your chest all the way back. By morning it was butting its mother for milk.', 'Yol boyu göğsünde ısındı. Sabaha karşı annesini süt için tosluyordu.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'shelter',
        label: L('Build a windbreak and wait with them', 'Bir rüzgârlık yap, yanlarında bekle'),
        resolve: (c) => {
          c.h.stat('health', -3);
          c.h.stat('happiness', 3);
          return c.t('A long, cold night under the stars. Both made it. Your toes took a week to forgive you.', 'Yıldızların altında uzun, soğuk bir gece. İkisi de kurtuldu. Ayak parmakların seni bir haftada affetti.');
        },
      },
      {
        id: 'leave',
        label: L('Take the flock home first', 'Önce sürüyü eve götür'),
        resolve: (c) => {
          c.h.stat('happiness', -5);
          return c.t('By the time you came back with a torch, it was too late. The ewe stood there all night.', 'Fenerle geri döndüğünde çok geçti. Koyun bütün gece orada bekledi.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_shepherd_solar',
    category: 'work',
    minAge: 25,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('shepherd')(c) && c.p.jobLevel >= 2,
    title: L('The common pasture is being fenced off for a solar farm.', 'Ortak mera güneş enerjisi santrali için çitle çevriliyor.'),
    text: L('Your flock has grazed that hill for generations. The company offers grazing rights between the panels.', 'Sürün o yamaçta kuşaklardır otluyor. Şirket panellerin arasında otlatma hakkı teklif ediyor.'),
    choices: [
      {
        id: 'deal',
        label: L('Take the deal: your sheep mow their grass', 'Anlaşmayı kabul et: koyunların otlarını biçsin'),
        resolve: (c) => {
          const amt = cash(c, 1200);
          c.h.stat('happiness', 3);
          return c.t(`They pay you ${amt} a year to let sheep eat. The sheep like the shade under the panels.`, `Koyunların otlasın diye sana yılda ${amt} ödüyorlar. Koyunlar da panellerin gölgesini sevdi.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'fight',
        label: L('Fight it with the village', 'Köyle birlikte karşı çık'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.35)) {
            c.h.stat('happiness', 8);
            return c.t('The fence stopped at the old spring. The hill stays open. They still talk about the meeting in the coffeehouse.', 'Çit eski çeşmede durdu. Yamaç açık kalıyor. Kahvede o toplantıyı hâlâ konuşuyorlar.');
          }
          c.h.stat('happiness', -4);
          return c.t('Months of meetings, and the fence went up anyway. You moved the flock to a thinner hill.', 'Aylarca toplantı; çit yine de dikildi. Sürüyü daha çorak bir yamaca taşıdın.');
        },
      },
      {
        id: 'sell',
        label: L('Sell part of the flock', 'Sürünün bir kısmını sat'),
        resolve: (c) => {
          const amt = cash(c, 2000);
          c.h.stat('happiness', -3);
          return c.t(`${amt}, and forty fewer bells in the morning. The silence is the worst part.`, `${amt}; sabahları kırk çan sesi eksik. En kötüsü o sessizlik.`);
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ beekeeper
  {
    id: 'base.job_beekeeper_spray',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('beekeeper'),
    title: L('The neighbouring field is being sprayed tomorrow, and your hives are open.', 'Yandaki tarla yarın ilaçlanacak ve kovanların açık.'),
    text: L('You hear it from the farmer\'s nephew, by chance, at the petrol station.', 'Benzinlikte, tesadüfen, çiftçinin yeğeninden duydun.'),
    choices: [
      {
        id: 'talk',
        label: L('Go and talk to the farmer', 'Gidip çiftçiyle konuş'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('He agreed to spray at dusk, when the bees are home. Now he texts you before every spray, with a bee emoji.', 'Arılar kovandayken, akşam karanlığında ilaçlamayı kabul etti. Artık her ilaçlamadan önce arı emojisiyle mesaj atıyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'close',
        label: L('Close the hives for the day', 'Kovanları bir günlüğüne kapat'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Very angry bees and a lost day of nectar. But everyone is alive, and still angry.', 'Çok sinirli arılar ve bir günlük kayıp nektar. Ama herkes hayatta; hâlâ sinirli.');
        },
      },
      {
        id: 'hope',
        label: L('Hope the wind blows the other way', 'Rüzgârın öteki yana esmesini um'),
        resolve: (c) => {
          const amt = cash(c, -500);
          c.h.stat('happiness', -6);
          return c.t(`It did not. You lost two hives, about ${amt} of honey, and a lot of sleep.`, `Esmedi. İki kovan, aşağı yukarı ${amt} değerinde bal ve bolca uyku kaybettin.`);
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_beekeeper_labtest',
    category: 'work',
    minAge: 25,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('beekeeper')(c) && c.p.jobLevel >= 2,
    title: L('A buyer says your honey is too good to be real and wants a lab test.', 'Bir alıcı balının gerçek olamayacak kadar iyi olduğunu söylüyor, laboratuvar testi istiyor.'),
    text: L('A big order hangs on it. The test is expensive, and you pay for it.', 'Büyük bir sipariş buna bağlı. Test pahalı ve parasını sen ödüyorsun.'),
    choices: [
      {
        id: 'test',
        label: L('Pay for the test', 'Testi yaptır'),
        resolve: (c) => {
          const amt = cash(c, 2500);
          c.h.stat('happiness', 5);
          return c.t(`Pure, flower-rich, exceptional. The certificate hangs in your shop now. The order came to ${amt}.`, `Saf, çiçek çeşidi bol, olağanüstü. Sertifika artık dükkânında asılı. Sipariş ${amt} tuttu.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'visit',
        label: L('Invite him to the hives instead', 'Onun yerine adamı kovanlara davet et'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('He came in a suit and left with three stings and a signed contract. He never mentioned labs again.', 'Takım elbiseyle geldi; üç arı sokması ve imzalı bir sözleşmeyle gitti. Bir daha laboratuvar lafı etmedi.');
        },
      },
      {
        id: 'insult',
        label: L('Take offence and walk away', 'Alın ve çek git'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('Your pride is intact. Your storeroom is full of unsold jars.', 'Gururun yerinde. Deponun da satılmamış kavanozlarla dolu.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ tailor
  {
    id: 'base.job_tailor_groom',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('tailor'),
    title: L('A groom bursts in an hour before the wedding: his trousers have split.', 'Düğüne bir saat kala bir damat içeri daldı: pantolonu yırtılmış.'),
    text: L('Right down the back seam. His mother is on the phone, loudly.', 'Arka dikiş boydan boya. Annesi telefonda, yüksek sesle.'),
    choices: [
      {
        id: 'sew',
        label: L('Sew it while he waits behind the curtain', 'O perdenin arkasında beklerken dik'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('Eighteen minutes. He danced all night and the seam held. You are invited to his sister\'s wedding.', 'On sekiz dakika. Bütün gece oynadı, dikiş dayandı. Kız kardeşinin düğününe davetlisin.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'lend',
        label: L('Lend him a pair from the shop window', 'Vitrindeki pantolonu ödünç ver'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('Slightly too short. He wore it proudly. In every wedding photo, the socks are visible.', 'Biraz kısa kaldı. Gururla giydi. Bütün düğün fotoğraflarında çorapları görünüyor.');
        },
      },
      {
        id: 'rush',
        label: L('Charge him double for the rush', 'Acele işi için iki kat iste'),
        resolve: (c) => {
          const amt = cash(c, 80);
          c.h.stat('happiness', -2);
          return c.t(`You made ${amt}. The mother heard about it. The whole family uses another tailor now.`, `${amt} kazandın. Annesi duydu. Bütün aile artık başka terziye gidiyor.`);
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_tailor_designer',
    category: 'work',
    minAge: 25,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('tailor')(c) && c.p.jobLevel >= 2,
    title: L('A young designer wants to rent your machines at night.', 'Genç bir tasarımcı makinelerini geceleri kiralamak istiyor.'),
    text: L('She has a collection, no workshop and a lot of nerve. Her sketches are good. Very good.', 'Bir koleksiyonu var, atölyesi yok, cesareti bol. Çizimleri iyi. Çok iyi.'),
    choices: [
      {
        id: 'teach',
        label: L('Rent cheap and teach her finishing', 'Ucuza kirala, ona bitirme işini öğret'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('Her collection showed in the city. In the interview she said she learnt seams from "a master in a tiny shop". You framed it.', 'Koleksiyonu şehirde sahneye çıktı. Röportajda dikişi "küçük bir dükkândaki bir ustadan" öğrendiğini söyledi. Çerçeveletip astın.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'rent',
        label: L('Rent at the going rate', 'Piyasa fiyatından kirala'),
        resolve: (c) => {
          const amt = cash(c, 900);
          return c.t(`${amt} over the year. She leaves the place tidier than you do.`, `Yıl boyunca ${amt}. Dükkânı senden daha toplu bırakıyor.`);
        },
      },
      {
        id: 'no',
        label: L('No one touches your machines', 'Makinelerime kimse dokunamaz'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('She found another shop. You saw her name in a magazine later and felt a small, strange pang.', 'Başka bir dükkân buldu. Sonra adını bir dergide gördün ve içinde küçük, tuhaf bir sızı hissettin.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ trucker
  {
    id: 'base.job_trucker_hitchhiker',
    category: 'work',
    minAge: 21,
    weight: 14,
    maxPerLife: 1,
    when: onAny('trucker'),
    title: L('A hitchhiker stands in the rain at the edge of the highway.', 'Otoyolun kenarında yağmurun altında otostop çeken biri var.'),
    text: L('Soaked to the bone, a backpack, a cardboard sign. Company rules say no passengers.', 'Sırılsıklam, sırtında çanta, elinde karton bir yazı. Şirket kuralı: yolcu yok.'),
    choices: [
      {
        id: 'pick',
        label: L('Pick them up anyway', 'Yine de al'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.8)) {
            c.h.stat('happiness', 6);
            return c.t('A student going home for her grandmother\'s birthday. Two hundred kilometres of the best conversation you have had in months.', 'Babaannesinin doğum gününe giden bir öğrenciymiş. İki yüz kilometre, aylardır ettiğin en güzel sohbet.');
          }
          c.h.stat('happiness', -4);
          return c.t('The GPS tracker showed the stop. Your manager wrote you up. The passenger, at least, got home dry.', 'Takip cihazı duraklamayı göstermiş. Müdürün tutanak tuttu. Yolcu en azından eve kuru vardı.');
        },
        tone: 'good',
      },
      {
        id: 'call',
        label: L('Call the highway patrol for them', 'Onlar için yol polisini ara'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('The patrol car stopped as you passed. In your mirror, someone was being handed a blanket.', 'Sen geçerken devriye aracı durdu. Aynada birine battaniye uzatıldığını gördün.');
        },
      },
      {
        id: 'drive',
        label: L('Drive on', 'Devam et'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('Rules are rules. The wipers were very loud for the next hour.', 'Kural kuraldır. Sonraki bir saat sileceklerin sesi çok yüksek geldi.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_trucker_weighstation',
    category: 'work',
    minAge: 21,
    weight: 14,
    maxPerLife: 1,
    when: onAny('trucker'),
    title: L('The weigh station says you are eight hundred kilos over.', 'Kantar sekiz yüz kilo fazla yükün olduğunu söylüyor.'),
    text: L('The depot loaded it. The depot also said, "It\'s fine, don\'t worry."', 'Yükü depo yükledi. Depo bir de "Sorun yok, merak etme" demişti.'),
    choices: [
      {
        id: 'call',
        label: L('Call the depot and make them pay the fine', 'Depoyu ara, cezayı onlara ödet'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('A long, loud call. They paid. The next load was weighed twice, with an apology.', 'Uzun ve gürültülü bir telefon. Ödediler. Bir sonraki yük iki kere tartıldı, bir de özür geldi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'pay',
        label: L('Pay it and drive on', 'Öde, yoluna devam et'),
        resolve: (c) => {
          const amt = cash(c, -350);
          return c.t(`${amt} out of your pocket, which you will never see again. Lesson learnt, expensively.`, `Cebinden ${amt}; bir daha yüzünü göremeyeceksin. Ders alındı, pahalıya.`);
        },
        tone: 'bad',
      },
      {
        id: 'unload',
        label: L('Unload the extra at a nearby warehouse', 'Fazlayı yakındaki bir depoya indir'),
        resolve: (c) => {
          c.h.stat('health', -2);
          return c.t('Two hours of shifting boxes in a lay-by. No fine, sore back, late delivery.', 'Bir cep alanında iki saat koli taşıdın. Ceza yok, bel ağrısı var, teslimat geç.');
        },
      },
    ],
  },
  {
    id: 'base.job_trucker_driver_quits',
    category: 'work',
    minAge: 28,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('trucker')(c) && c.p.jobLevel >= 3,
    title: L('Your best driver hands in his keys: he wants to see his kids grow up.', 'En iyi şoförün anahtarları teslim etti: çocuklarının büyüdüğünü görmek istiyor.'),
    text: L('Twelve years, never late, never a scratch. He puts the keys on your desk very gently.', 'On iki yıl; ne bir gecikme ne bir çizik. Anahtarları masana çok yavaşça bıraktı.'),
    choices: [
      {
        id: 'local',
        label: L('Give him the local routes, home every night', 'Ona şehir içi hatları ver, her gece evinde olsun'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('He stayed. Now he trains the new drivers and goes to every school play. Your whole fleet heard about it.', 'Kaldı. Artık yeni şoförleri yetiştiriyor ve her okul gösterisine gidiyor. Bütün filo duydu bunu.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'raise',
        label: L('Offer him a big raise to stay on long haul', 'Uzun yolda kalsın diye büyük zam teklif et'),
        resolve: (c) => {
          const amt = cash(c, -2000);
          c.h.stat('happiness', -1);
          return c.t(`He took it, for a year. It cost ${amt}. Then he left anyway, with a sad smile.`, `Kabul etti; bir yıllığına. ${amt} tuttu. Sonra yine gitti, buruk bir gülümsemeyle.`);
        },
      },
      {
        id: 'let',
        label: L('Shake his hand and let him go', 'Elini sık, uğurla'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('He sends you a photo every New Year: him, the kids, and a barbecue. The new driver scratched a truck in week one.', 'Her yılbaşı sana bir fotoğraf yolluyor: kendisi, çocuklar, bir mangal. Yeni şoför ilk haftasında bir kamyonu çizdi.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ factory
  {
    id: 'base.job_factory_double',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('factory'),
    title: L('The night shift is short and the foreman asks you to stay for a double.', 'Gece vardiyası eksik, ustabaşı senden çift vardiya kalmanı istiyor.'),
    text: L('Sixteen hours on the line. He says he will remember it. Foremen say that a lot.', 'Bantta on altı saat. Unutmayacağını söylüyor. Ustabaşılar bunu çok söyler.'),
    choices: [
      {
        id: 'stay',
        label: L('Stay', 'Kal'),
        resolve: (c) => {
          const amt = cash(c, 120);
          c.h.stat('health', -2);
          return c.t(`${amt} in overtime and a strange, quiet bond with the night crew. He did remember, this time.`, `${amt} mesai ve gece ekibiyle tuhaf, sessiz bir yakınlık. Bu sefer gerçekten unutmadı.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'half',
        label: L('Stay four more hours, not eight', 'Sekiz değil, dört saat daha kal'),
        resolve: (c) => {
          const amt = cash(c, 60);
          return c.t(`A fair compromise and ${amt}. He found someone else for the rest.`, `Makul bir orta yol ve ${amt}. Gerisi için başka birini buldu.`);
        },
      },
      {
        id: 'no',
        label: L('Go home. You are exhausted', 'Eve git; bitkinsin'),
        resolve: (c) => {
          c.h.stat('health', 1);
          c.h.stat('happiness', -1);
          return c.t('You slept eleven hours. He was cool with you for a week, then forgot.', 'On bir saat uyudun. Bir hafta sana soğuk davrandı, sonra unuttu.');
        },
      },
    ],
  },
  {
    id: 'base.job_factory_buddy_punch',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('factory'),
    title: L('A coworker is clocking in for a friend who is not here.', 'Bir iş arkadaşın, gelmeyen bir arkadaşı için kart basıyor.'),
    text: L('Third time this month. He catches you watching and winks.', 'Bu ay üçüncü kez. Senin baktığını görüp göz kırpıyor.'),
    choices: [
      {
        id: 'talk',
        label: L('Have a word with him at the break', 'Molada onunla konuş'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('The friend\'s mother is ill. They sorted out proper leave with HR. He owes you a lahmacun, and knows it.', 'Arkadaşının annesi hastaymış. İnsan kaynaklarıyla düzgün bir izin ayarladılar. Sana bir lahmacun borçlu ve bunu biliyor.');
        },
        tone: 'good',
      },
      {
        id: 'report',
        label: L('Report it', 'Bildir'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('Both got warnings. The canteen table goes quiet when you sit down now.', 'İkisi de uyarı aldı. Artık sen oturunca yemekhane masası susuyor.');
        },
        tone: 'bad',
      },
      {
        id: 'nothing',
        label: L('Pretend you saw nothing', 'Görmemiş ol'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('You saw nothing three more times. It sits in your stomach a little.', 'Üç kez daha hiçbir şey görmedin. Midende hafif bir ağırlık bıraktı.');
        },
      },
    ],
  },
  {
    id: 'base.job_factory_holiday_order',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('factory')(c) && c.p.jobLevel >= 2,
    title: (c) => c.t('A huge order means the line must run through the holiday weekend.', inTr(c) ? 'Dev bir sipariş yüzünden bandın bayram tatilinde de çalışması gerekiyor.' : 'Dev bir sipariş yüzünden bandın resmî tatilde de çalışması gerekiyor.'),
    text: (c) =>
      inTr(c)
        ? c.t('Everyone had bus tickets home for the bayram. The client will not move the date.', 'Herkesin memlekete bayram bileti alınmış. Müşteri tarihi kaydırmıyor.')
        : c.t('Everyone had plans for the long weekend. The client will not move the date.', 'Herkesin uzun hafta sonu için planı var. Müşteri tarihi kaydırmıyor.'),
    choices: [
      {
        id: 'volunteers',
        label: L('Ask for volunteers at triple pay, and work it yourself', 'Üç kat ücretle gönüllü iste, sen de başında dur'),
        resolve: (c) => {
          c.h.stat('health', -2);
          c.h.stat('happiness', 4);
          return c.t('Enough people came. You brought baklava for the line. The order shipped and nobody cried.', 'Yeterince kişi geldi. Banda baklava getirdin. Sipariş yola çıktı, kimse ağlamadı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'order',
        label: L('Order everyone in', 'Herkese mesai yaz'),
        resolve: (c) => {
          c.h.stat('happiness', -5);
          return c.t('The order shipped. Three people resigned after the holiday, and one wrote a poem about you. Not a kind one.', 'Sipariş gitti. Tatilden sonra üç kişi istifa etti; biri senin hakkında şiir yazdı. Övgü değildi.');
        },
        tone: 'bad',
      },
      {
        id: 'push',
        label: L('Push back on the client', 'Müşteriye direnç göster'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 5);
            return c.t('They gave you four extra days. The line went home cheering.', 'Dört gün ek süre verdiler. Bant işçileri sevinç çığlıklarıyla evlerine gitti.');
          }
          c.h.stat('happiness', -4);
          return c.t('They took the order elsewhere. The general manager wants to see you on Monday.', 'Siparişi başka yere verdiler. Genel müdür pazartesi seni görmek istiyor.');
        },
      },
    ],
  },

  // ================================================================ plumber
  {
    id: 'base.job_plumber_ring',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('plumber'),
    title: L('You fish a wedding ring out of a bathroom U-bend.', 'Banyo sifonundan bir alyans çıkardın.'),
    text: L('The customer is a man who said he lives alone. The ring is engraved with two names.', 'Müşteri yalnız yaşadığını söyleyen bir adam. Yüzüğün içinde iki isim kazılı.'),
    choices: [
      {
        id: 'give',
        label: L('Hand it to him without a word', 'Tek kelime etmeden ver'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('His late wife\'s. Lost eight years ago. He sat on the edge of the bath and held it a long time. He would not let you charge him.', 'Rahmetli eşininmiş. Sekiz yıl önce kaybolmuş. Küvetin kenarına oturup uzun süre elinde tuttu. Para almana izin vermedi.');
        },
        tone: 'good',
      },
      {
        id: 'joke',
        label: L('Make a joke about "living alone"', '"Yalnız yaşıyorum" diye bir espri yap'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('He went very quiet. It was his late wife\'s. You have never finished a job faster.', 'Adam kaskatı sustu. Rahmetli eşininmiş. Hiçbir işi bu kadar hızlı bitirmemiştin.');
        },
        tone: 'bad',
      },
      {
        id: 'bill',
        label: L('Put it on the sink and write the bill', 'Lavabonun kenarına koy, faturayı yaz'),
        resolve: (c) => {
          const amt = cash(c, 90);
          return c.t(`He paid ${amt} and only noticed the ring after you left. He left a five-star review that mentioned nothing about pipes.`, `${amt} ödedi; yüzüğü sen çıktıktan sonra fark etti. Borulardan hiç bahsetmeyen beş yıldızlı bir yorum bıraktı.`);
        },
      },
    ],
  },
  {
    id: 'base.job_plumber_cheap_pipes',
    category: 'work',
    minAge: 25,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('plumber')(c) && c.p.jobLevel >= 2,
    title: L('A developer wants cheaper pipes than the plans say, for a whole building.', 'Bir müteahhit bütün bina için projedekinden ucuz boru istiyor.'),
    text: L('"Nobody looks behind the tiles," he says, and slides a bigger envelope across the table.', '"Fayansın arkasına kimse bakmaz," diyor ve masanın üstünden daha kalın bir zarf itiyor.'),
    choices: [
      {
        id: 'refuse',
        label: L('Refuse and walk', 'Reddet, kalk git'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('You lost the job. Five years later, half that building flooded. The residents\' association found your number.', 'İşi kaybettin. Beş yıl sonra o binanın yarısını su bastı. Yönetim kurulu senin numaranı buldu.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'middle',
        label: L('Cheap where it is safe, proper where it matters', 'Güvenli yerde ucuz, önemli yerde düzgün'),
        resolve: (c) => {
          const amt = cash(c, 2000);
          return c.t(`A compromise you can live with, and ${amt}. You still list the risers in your head at night.`, `Vicdanının kaldırabileceği bir orta yol ve ${amt}. Gece kolon hatlarını hâlâ kafanda sayıyorsun.`);
        },
      },
      {
        id: 'take',
        label: L('Take the envelope', 'Zarfı al'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            const amt = cash(c, 5000);
            c.h.stat('happiness', -3);
            return c.t(`${amt}. Every time it rains hard, you check the news.`, `${amt}. Her sağanakta haberlere bakıyorsun.`);
          }
          fire(c);
          return c.t('A municipal inspector opened one wall. Your licence is suspended and your name is in the report.', 'Belediye denetçisi tek bir duvarı açtı. Ruhsatın askıya alındı, adın da raporda.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ carpenter
  {
    id: 'base.job_carpenter_cradle',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('carpenter'),
    title: L('A grandmother brings in a broken cradle that rocked three generations.', 'Bir nine, üç kuşağı sallamış kırık bir beşik getirdi.'),
    text: L('A new grandchild is due in a month. The joints are dry, a runner is cracked, and someone painted it green once.', 'Bir ay sonra yeni torun geliyor. Geçmeler kurumuş, bir ayağı çatlak, biri bir zaman yeşile boyamış.'),
    choices: [
      {
        id: 'restore',
        label: L('Restore it properly, old joints and all', 'Eski geçmelerle, aslına uygun onar'),
        resolve: (c) => {
          c.h.stat('happiness', 7);
          return c.t('Under the green there was walnut. She cried in your shop. The baby sleeps in it now, and your name is on a little brass plate underneath.', 'Yeşilin altından ceviz çıktı. Dükkânında ağladı. Bebek artık onda uyuyor; altında da küçük pirinç bir plakada senin adın var.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'quick',
        label: L('Glue and screws, quick and solid', 'Tutkal ve vida, çabuk ve sağlam'),
        resolve: (c) => {
          const amt = cash(c, 60);
          return c.t(`${amt}, done in an afternoon. It rocks. It also squeaks, a little, which the baby seems to like.`, `${amt}, bir öğleden sonrada bitti. Sallanıyor. Biraz da gıcırdıyor; bebeğin hoşuna gidiyor gibi.`);
        },
      },
      {
        id: 'new',
        label: L('Suggest she buy a new one', 'Yenisini almasını öner'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('She took it to another carpenter without a word. You thought about it more than you expected.', 'Tek kelime etmeden başka bir marangoza götürdü. Beklediğinden çok düşündün.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_carpenter_sixty_tables',
    category: 'work',
    minAge: 25,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('carpenter')(c) && c.p.jobLevel >= 2,
    title: L('A hotel orders sixty identical tables: your hands or a CNC machine?', 'Bir otel altmış tane birebir aynı masa sipariş etti: elinle mi, CNC makinesiyle mi?'),
    text: L('A machine would pay for itself with this order. Your father never owned one.', 'Bu siparişle makine kendini amorti eder. Baban hiç makine almamıştı.'),
    choices: [
      {
        id: 'machine',
        label: L('Buy the machine, finish by hand', 'Makineyi al, son işçiliği elle yap'),
        resolve: (c) => {
          const amt = cash(c, 2500);
          c.h.stat('smarts', 2);
          return c.t(`The machine cut, you finished. ${amt} profit, and the edges still feel like yours.`, `Makine kesti, sen bitirdin. ${amt} kâr; kenarlar yine de senin elinden çıkmış gibi.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'hand',
        label: L('Do all sixty by hand', 'Altmışını da elle yap'),
        resolve: (c) => {
          const amt = cash(c, 1500);
          c.h.stat('health', -3);
          return c.t(`Four months, two apprentices and ${amt}. Every table is very slightly different, and the hotel loves that.`, `Dört ay, iki çırak ve ${amt}. Her masa çok hafif farklı; otel de buna bayıldı.`);
        },
      },
      {
        id: 'decline',
        label: L('Turn it down. You make furniture, not stock', 'Reddet; sen mobilya yaparsın, stok değil'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('A factory got it. The tables wobbled in the first year. The hotel wrote to you, a little sheepishly.', 'Bir fabrika aldı işi. Masalar ilk yıl sallanmaya başladı. Otel sana biraz mahcup bir mektup yazdı.');
        },
      },
    ],
  },

  // ================================================================ welder
  {
    id: 'base.job_welder_mask',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('welder'),
    title: L('"Just one quick tack, no need for the mask," says the farmer with the gate.', '"Bir puntacık atıver, maskeye gerek yok," diyor kapısını getiren çiftçi.'),
    text: L('It is a rusty gate, two seconds of work. Your mask is in the van, all the way over there.', 'Paslı bir bahçe kapısı, iki saniyelik iş. Maske kamyonette, ta ötede.'),
    choices: [
      {
        id: 'mask',
        label: L('Walk to the van for the mask', 'Kamyonete kadar yürü, maskeyi al'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('Forty steps there, forty back. He laughed. Your eyes are your living; you laughed too.', 'Gidiş kırk adım, dönüş kırk adım. Güldü. Gözlerin ekmek kapın; sen de güldün.');
        },
        tone: 'good',
      },
      {
        id: 'squint',
        label: L('Squint and do it', 'Gözünü kıs, at gitsin'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.4)) {
            c.h.stat('happiness', 1);
            return c.t('Done. You saw purple spots for an hour and promised yourself never again.', 'Bitti. Bir saat mor benekler gördün ve kendine bir daha asla diye söz verdin.');
          }
          c.h.stat('health', -6);
          return c.t('Arc eye. That night it felt like sand in both eyes. Two days in a dark room, and a long lecture from the doctor.', 'Kaynak gözü. O gece iki gözüne kum dolmuş gibiydi. Karanlık bir odada iki gün ve doktordan uzun bir nutuk.');
        },
        tone: 'bad',
      },
      {
        id: 'bring',
        label: L('Tell him to bring the gate to the workshop', 'Kapıyı atölyeye getirmesini söyle'),
        resolve: (c) => {
          const amt = cash(c, 40);
          return c.t(`He grumbled, brought it, paid ${amt}, and stayed for çay. The weld is better than the gate.`, `Söylendi, getirdi, ${amt} ödedi ve çaya kaldı. Kaynak kapıdan daha sağlam.`);
        },
      },
    ],
  },
  {
    id: 'base.job_welder_bridge',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('welder')(c) && c.p.jobLevel >= 2,
    title: L('A bridge contractor wants your certified welders on a rushed night job.', 'Bir köprü müteahhidi sertifikalı kaynakçılarını acele bir gece işi için istiyor.'),
    text: L('Good money, a hard deadline and wind on the river. Every seam will be X-rayed.', 'Para iyi, teslim tarihi sert, nehirde rüzgâr var. Her dikiş röntgenden geçecek.'),
    choices: [
      {
        id: 'best',
        label: L('Send your best two and go yourself', 'En iyi iki kişini gönder, sen de git'),
        resolve: (c) => {
          const amt = cash(c, 3000);
          c.h.stat('health', -2);
          return c.t(`Every seam passed the X-ray first time. ${amt}, and the contractor has you on speed dial now.`, `Bütün dikişler röntgenden tek seferde geçti. ${amt}; müteahhit artık seni hızlı aramada tutuyor.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'time',
        label: L('Agree only with a safe schedule', 'Sadece güvenli bir takvimle kabul et'),
        resolve: (c) => {
          const amt = cash(c, 1200);
          return c.t(`They gave you a smaller section and ${amt}. Slower, calmer, nobody hanging over a river at three in the morning.`, `Sana daha küçük bir kısım ve ${amt} verdiler. Daha yavaş, daha sakin; gece üçte nehrin üstünde sallanan yok.`);
        },
      },
      {
        id: 'everyone',
        label: L('Send everyone, even the new ones', 'Herkesi gönder, yenileri bile'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.4)) {
            const amt = cash(c, 3500);
            return c.t(`It worked out. ${amt}. You will not do it again.`, `İş çıktı. ${amt}. Bir daha yapmayacaksın.`);
          }
          c.h.stat('happiness', -6);
          return c.t('Four seams failed the X-ray. Your shop\'s name is now on a list nobody wants to be on.', 'Dört dikiş röntgenden kaldı. Atölyenin adı artık kimsenin olmak istemediği bir listede.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ jeweler
  {
    id: 'base.job_jeweler_ring',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('jeweler'),
    title: L('A nervous young man wants to sell a ring that does not seem to be his.', 'Tedirgin bir genç, kendisine ait gibi durmayan bir yüzüğü satmak istiyor.'),
    text: L('A woman\'s ring, old, engraved inside. His hands shake. He wants cash, now.', 'Bir kadın yüzüğü, eski, içi yazılı. Elleri titriyor. Nakit istiyor, hemen.'),
    choices: [
      {
        id: 'ask',
        label: L('Ask him gently whose it is', 'Kimin olduğunu yumuşakça sor'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('His grandmother\'s. He needs money for rent. You lent him a little and kept the ring safe until he came back for it. He did.', 'Babaannesininmiş. Kira için paraya ihtiyacı varmış. Ona biraz borç verdin, yüzüğü de dönene kadar sakladın. Döndü.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'refuse',
        label: L('Refuse without his ID', 'Kimliği olmadan alma'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('He left fast. You will never know. That is the job, sometimes.', 'Hızla çıktı. Hiçbir zaman bilemeyeceksin. Bu meslek bazen böyle.');
        },
      },
      {
        id: 'buy',
        label: L('Buy it cheap, no questions', 'Soru sormadan ucuza al'),
        resolve: (c) => {
          const amt = cash(c, 300);
          c.h.stat('happiness', -4);
          return c.t(`You made ${amt} on the melt. A week later a woman came in asking about her mother's ring. You said nothing.`, `Eritince ${amt} kazandın. Bir hafta sonra bir kadın gelip annesinin yüzüğünü sordu. Sesini çıkarmadın.`);
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_jeweler_gold_rush',
    category: 'work',
    minAge: 25,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('jeweler')(c) && c.p.jobLevel >= 2,
    title: L('Gold jumps overnight and the shop fills up with people selling.', 'Altın bir gecede fırladı, dükkân satmaya gelenlerle doldu.'),
    text: (c) =>
      inTr(c)
        ? c.t('Wedding gold, christening gold, bangles from mothers-in-law. Everyone wants to sell before it drops.', 'Düğün takıları, diş buğdayı altınları, kaynanadan kalma bilezikler. Herkes düşmeden satmak istiyor.')
        : c.t('Wedding gifts, christening chains, bangles from mothers-in-law. Everyone wants to sell before it drops.', 'Düğün hediyeleri, vaftiz zincirleri, kaynanadan kalma bilezikler. Herkes düşmeden satmak istiyor.'),
    choices: [
      {
        id: 'fair',
        label: L('Buy at a fair margin and say so', 'Makul kârla al ve bunu açıkça söyle'),
        resolve: (c) => {
          const amt = cash(c, 2500);
          c.h.stat('happiness', 4);
          return c.t(`A long week and ${amt}. People told each other which jeweller was honest. It was you.`, `Uzun bir hafta ve ${amt}. İnsanlar birbirine hangi kuyumcunun dürüst olduğunu söyledi. Sendin.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'advise',
        label: L('Tell some of them to keep it', 'Bazılarına saklamalarını söyle'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('An old woman kept her wedding bangle on your advice. She comes in just to say hello now, wearing it.', 'Yaşlı bir kadın senin sözünle düğün bileziğini satmadı. Artık sırf selam vermek için geliyor, bileziği kolunda.');
        },
      },
      {
        id: 'squeeze',
        label: L('Squeeze the margins while the panic lasts', 'Panik sürerken kârı sonuna kadar zorla'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            const amt = cash(c, 5000);
            c.h.stat('happiness', -2);
            return c.t(`${amt} in a week. The street calls you a few things behind your back.`, `Bir haftada ${amt}. Sokakta arkandan sana birkaç isim takıyorlar.`);
          }
          const amt = cash(c, -2000);
          c.h.stat('happiness', -5);
          return c.t(`Gold dropped before you could sell. You lost ${amt}, and your reputation went with it.`, `Satamadan altın düştü. ${amt} kaybettin; itibarın da gitti.`);
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ sailor
  {
    id: 'base.job_sailor_shore_leave',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('sailor'),
    title: L('Six hours of shore leave in a port you will never see again.', 'Bir daha asla görmeyeceğin bir limanda altı saatlik izin.'),
    text: L('The crew splits: some want a bar, some want a call home on proper signal, one wants to see a cathedral.', 'Tayfa bölündü: kimi bar istiyor, kimi düzgün çeken telefonla evi aramak, biri de bir katedral görmek.'),
    choices: [
      {
        id: 'walk',
        label: L('Walk the old town with the cathedral one', 'Katedralci arkadaşla eski şehri gez'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          c.h.stat('smarts', 1);
          return c.t('Bells, a fish soup, a market that sold nothing you needed. You were back at the gangway with ten minutes to spare.', 'Çanlar, bir balık çorbası, işine yarayan hiçbir şey satmayan bir pazar. İskeleye on dakika kala döndün.');
        },
        tone: 'good',
      },
      {
        id: 'call',
        label: L('Find a café with wifi and call home', 'Wi-fi olan bir kafe bul, evi ara'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Two hours of faces on a cracked screen. Nobody at home understood why you kept laughing.', 'Çatlak bir ekranda iki saat boyunca sevdiğin yüzler. Evde kimse neden durmadan güldüğünü anlamadı.');
        },
      },
      {
        id: 'bar',
        label: L('Go with the bar crowd', 'Barcılarla git'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 3);
            return c.t('Loud, cheap, fun. You sang in two languages you do not speak.', 'Gürültülü, ucuz, eğlenceli. Bilmediğin iki dilde şarkı söyledin.');
          }
          c.h.stat('happiness', -4);
          return c.t('You were last up the gangway and the boatswain logged it. Your head logged it too.', 'İskeleden en son sen çıktın, lostromo da deftere yazdı. Kafan da yazdı.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_sailor_unlit_boat',
    category: 'work',
    minAge: 23,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('sailor')(c) && c.p.jobLevel >= 2,
    title: L('On your night watch, an unlit fishing boat appears dead ahead.', 'Gece vardiyanda tam pruvada ışıksız bir balıkçı teknesi belirdi.'),
    text: L('It is small, close, and not answering the radio. The captain is asleep.', 'Küçük, yakın ve telsize cevap vermiyor. Kaptan uyuyor.'),
    choices: [
      {
        id: 'turn',
        label: L('Turn hard to starboard and sound the horn', 'Sancağa sert dön, düdüğü çal'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('The ship heeled, coffee cups flew, the little boat passed thirty metres off. The captain read your log entry twice and nodded.', 'Gemi yattı, kahve fincanları uçtu, küçük tekne otuz metre öteden geçti. Kaptan seyir defterindeki notunu iki kere okudu ve başını salladı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'wake',
        label: L('Wake the captain first', 'Önce kaptanı uyandır'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('By the time he reached the bridge you had turned anyway. He said, "Next time, just turn." You will.', 'O köprüüstüne gelene kadar zaten dönmüştün. "Bir dahakine direkt dön," dedi. Döneceksin.');
        },
      },
      {
        id: 'hold',
        label: L('Hold course and hail them again', 'Rotayı koru, tekrar çağır'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 1);
            return c.t('They switched their lights on at the last moment and moved. Your hands shook until breakfast.', 'Son anda ışıklarını yakıp kenara çekildiler. Kahvaltıya kadar ellerin titredi.');
          }
          c.h.stat('happiness', -6);
          return c.t('You missed it by a few metres. The inquiry asked why you held course. You did not have a good answer.', 'Birkaç metreyle sıyırdınız. Soruşturmada neden rotayı koruduğunu sordular. İyi bir cevabın yoktu.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ police
  {
    id: 'base.job_police_weekly_caller',
    category: 'work',
    minAge: 20,
    weight: 14,
    maxPerLife: 1,
    when: onAny('police'),
    title: L('An old lady calls the station every week about the same "suspicious" neighbour.', 'Yaşlı bir teyze her hafta aynı "şüpheli" komşuyu ihbar etmek için karakolu arıyor.'),
    text: L('This week he is "carrying boxes at night". Everyone at the desk looks at you, the new one.', 'Bu hafta adam "gece koli taşıyormuş". Masadaki herkes sana, yeni gelene bakıyor.'),
    choices: [
      {
        id: 'visit',
        label: L('Go and visit her', 'Gidip teyzeyi ziyaret et'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('She lives alone and the calls are the only conversation she has. You drank three çays. The neighbour was moving house.', 'Yalnız yaşıyor; bu telefonlar ettiği tek sohbet. Üç çay içtin. Komşu da taşınıyormuş.');
        },
        tone: 'good',
      },
      {
        id: 'social',
        label: L('Connect her with social services', 'Onu sosyal hizmetlerle buluştur'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t(`A volunteer visits her twice a week now. The calls stopped. One day a tray of ${c.p.countryId === 'tr' ? 'börek' : 'pastries'} arrived at the station with your name on it.`, `Artık haftada iki gün bir gönüllü uğruyor. Telefonlar kesildi. Bir gün karakola üstünde senin adın yazan bir tepsi ${c.p.countryId === 'tr' ? 'börek' : 'kurabiye'} geldi.`) + promo(c);
        },
      },
      {
        id: 'log',
        label: L('Log it and move on', 'Kayda geç, geç'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('She called again next week. And the week after. The log is getting long.', 'Bir sonraki hafta yine aradı. Ondan sonraki hafta da. Kayıt defteri kalınlaşıyor.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_police_old_teacher',
    category: 'work',
    minAge: 22,
    weight: 14,
    maxPerLife: 1,
    when: onAny('police'),
    title: L('A routine traffic stop, and the driver is your old school teacher.', 'Sıradan bir trafik çevirmesi ve sürücü eski öğretmenin.'),
    text: L('Doing seventy in a fifty zone. She recognises you and says your full name, exactly as she used to.', 'Elliyle sınırlı yolda yetmişle gidiyor. Seni tanıyor ve tam adını eskiden söylediği gibi söylüyor.'),
    choices: [
      {
        id: 'ticket',
        label: L('Write the ticket, politely', 'Kibarca cezayı yaz'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('She signed it and said, "Good. I taught you that." You stood a little straighter for the rest of the shift.', 'İmzaladı ve "Aferin. Bunu sana ben öğrettim," dedi. Vardiyanın geri kalanında biraz daha dik durdun.');
        },
        tone: 'good',
      },
      {
        id: 'warning',
        label: L('Let her off with a warning', 'Uyarıyla bırak'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('She thanked you and drove off at exactly fifty. You felt about eleven years old.', 'Teşekkür etti ve tam elliyle uzaklaştı. Kendini on bir yaşında gibi hissettin.');
        },
      },
      {
        id: 'grudge',
        label: L('Remind her of the C she gave you', 'Sana verdiği kırık notu hatırlat'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('She said you deserved it, then and now. Your partner laughed for a week.', 'O zaman da şimdi de hak ettiğini söyledi. Ekip arkadaşın bir hafta güldü.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_police_press',
    category: 'work',
    minAge: 30,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('police')(c) && c.p.jobLevel >= 3,
    title: L('Reporters are waiting outside about a case you cannot talk about yet.', 'Henüz konuşamayacağın bir dosya için kapıda muhabirler bekliyor.'),
    text: L('A missing-money case at the district office. Someone has already leaked half of it, wrongly.', 'İlçedeki bir kurumda para kaybolması dosyası. Biri yarısını çoktan sızdırmış, hem de yanlış.'),
    choices: [
      {
        id: 'brief',
        label: L('Give a short, careful statement', 'Kısa ve ölçülü bir açıklama yap'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          c.h.stat('smarts', 1);
          return c.t('Three sentences, no names, no guesses. The evening news used them word for word. The prosecutor called to say thank you.', 'Üç cümle; ne isim ne tahmin. Akşam haberleri kelimesi kelimesine kullandı. Savcı teşekkür etmek için aradı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'back',
        label: L('Go out the back door', 'Arka kapıdan çık'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('"Police refuse to comment" ran all day. At least you did not say anything wrong.', '"Emniyet açıklama yapmadı" bütün gün döndü. En azından yanlış bir şey söylemedin.');
        },
      },
      {
        id: 'correct',
        label: L('Correct the leak, in detail', 'Sızan bilgiyi ayrıntılarıyla düzelt'),
        resolve: (c) => {
          c.h.stat('happiness', -5);
          return c.t('You were right on every point. The suspect\'s lawyer thanked you for the free preview. Your chief did not.', 'Her noktada haklıydın. Şüphelinin avukatı bu bedava ön gösterim için teşekkür etti. Amirin etmedi.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ firefighter
  {
    id: 'base.job_firefighter_school_drill',
    category: 'work',
    minAge: 19,
    weight: 14,
    maxPerLife: 1,
    when: onAny('firefighter'),
    title: L('A fire drill at a primary school: thirty children want to hold the hose.', 'Bir ilkokulda yangın tatbikatı: otuz çocuk hortumu tutmak istiyor.'),
    text: L('The teacher looks at you with hope. The children look at you like you are a superhero.', 'Öğretmen sana umutla bakıyor. Çocuklar da süper kahramanmışsın gibi.'),
    choices: [
      {
        id: 'turns',
        label: L('Everyone gets a turn, in pairs', 'İkişer ikişer, herkes sırayla tutsun'),
        resolve: (c) => {
          c.h.stat('happiness', 7);
          return c.t('An hour, thirty soaked children and one soaked teacher. The thank-you drawings are on the station wall.', 'Bir saat, otuz sırılsıklam çocuk ve bir sırılsıklam öğretmen. Teşekkür resimleri istasyonun duvarında.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'talk',
        label: L('Do the safety talk, no hose', 'Hortumsuz, sadece güvenlik konuşması yap'),
        resolve: (c) => {
          c.h.stat('smarts', 1);
          return c.t('They learnt to crawl under smoke. One boy went home and drilled his whole family that evening.', 'Dumanın altından sürünmeyi öğrendiler. Bir oğlan eve gidip o akşam bütün ailesine tatbikat yaptırdı.');
        },
      },
      {
        id: 'siren',
        label: L('Let them all try the siren instead', 'Onun yerine sireni denesinler'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('The whole neighbourhood came out. Three people called the station. The children were thrilled.', 'Bütün mahalle sokağa döküldü. Üç kişi itfaiyeyi aradı. Çocuklar havalara uçtu.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_firefighter_budget',
    category: 'work',
    minAge: 28,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('firefighter')(c) && c.p.jobLevel >= 2,
    title: L('The budget cuts want to take your station\'s second engine.', 'Bütçe kesintisi istasyonunun ikinci aracını almak istiyor.'),
    text: L('On paper, the numbers work. On a bad night, they do not.', 'Kâğıt üzerinde rakamlar tutuyor. Kötü bir gecede tutmuyor.'),
    choices: [
      {
        id: 'data',
        label: L('Bring response-time maps to the council', 'Meclise müdahale süresi haritalarıyla git'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          c.h.stat('smarts', 2);
          return c.t('Red zones, minutes, two old fires. The council kept the engine. One member asked for a copy of your maps.', 'Kırmızı bölgeler, dakikalar, iki eski yangın. Meclis aracı bıraktı. Bir üye haritalarının bir kopyasını istedi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'public',
        label: L('Let the neighbourhood know', 'Mahalleye duyur'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 4);
            return c.t('Two hundred people with banners outside the council. The cut was quietly dropped.', 'Belediyenin önünde pankartlı iki yüz kişi. Kesinti sessizce geri çekildi.');
          }
          c.h.stat('happiness', -4);
          return c.t('The engine stayed, but you were told, very formally, that you are not a politician.', 'Araç kaldı ama sana, çok resmî bir dille, politikacı olmadığın hatırlatıldı.');
        },
      },
      {
        id: 'accept',
        label: L('Accept it and rework the rota', 'Kabul et, nöbet çizelgesini yeniden yap'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('You made it work, mostly. On the bad nights you stand by the window with the phone in your hand.', 'Bir şekilde idare ettin, çoğunlukla. Kötü gecelerde telefon elinde pencerenin önünde duruyorsun.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ soldier
  {
    id: 'base.job_soldier_no_letters',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('soldier'),
    title: L('A young private in your unit never gets a letter, a parcel or a call.', 'Birliğindeki genç bir er ne mektup ne koli ne telefon alıyor.'),
    text: L('He watches the mail call from the back, every time, and walks off before it ends.', 'Her seferinde posta dağıtımını arkadan izliyor ve bitmeden uzaklaşıyor.'),
    choices: [
      {
        id: 'share',
        label: L('Share your parcel from home with him', 'Evden gelen koliyi onunla paylaş'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('Your mother\'s cookies, split two ways. When your mother heard, the next parcel came addressed to both of you.', 'Annenin kurabiyelerini ikiye böldünüz. Annen duyunca bir sonraki koli ikinizin adına geldi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'cards',
        label: L('Invite him to the evening card game', 'Akşam oyununa çağır'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('He was terrible at cards and very funny. By the end of the month he was the one telling stories.', 'Kâğıtta berbattı ama çok komikti. Ay sonunda hikâyeleri o anlatıyordu.');
        },
      },
      {
        id: 'leave',
        label: L('Leave him be. Not your business', 'Kendi hâline bırak; seni ilgilendirmez'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('He finished his service quietly. You remember his face better than the names of men you spoke to every day.', 'Askerliğini sessizce bitirdi. Yüzünü, her gün konuştuğun adamların isimlerinden daha iyi hatırlıyorsun.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_soldier_new_year_guard',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('soldier'),
    title: L('You drew guard duty on New Year\'s Eve.', 'Yılbaşı gecesi nöbet sana çıktı.'),
    text: L('Fireworks over the town in the distance. Minus eight, and a thermos that was warm an hour ago.', 'Uzakta kasabanın üstünde havai fişekler. Eksi sekiz derece ve bir saat önce sıcak olan bir termos.'),
    choices: [
      {
        id: 'stand',
        label: L('Stand it properly and watch the sky', 'Nöbetini dimdik tut, gökyüzünü izle'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('At midnight the duty officer came round with hot çay for every post. You still think of that as one of your better New Years.', 'Gece yarısı nöbetçi subay her kulübeye sıcak çay getirdi. Hâlâ en güzel yılbaşılarından biri sayıyorsun.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'call',
        label: L('Sneak a quick call home at midnight', 'Gece yarısı gizlice evi ara'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 5);
            return c.t('Thirty seconds of your family shouting "Happy New Year!" into the phone. Nobody saw. Worth it.', 'Ailenin telefona "Mutlu yıllar!" diye bağırdığı otuz saniye. Kimse görmedi. Değdi.');
          }
          c.h.stat('happiness', -4);
          return c.t('The sergeant saw the screen glow from fifty metres. Three extra guard shifts, all of them freezing.', 'Çavuş ekranın ışığını elli metreden gördü. Üç ek nöbet, hepsi buz gibi.');
        },
      },
      {
        id: 'sulk',
        label: L('Count the minutes and sulk', 'Dakikaları say, surat as'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('The longest four hours of the year, at both ends of it.', 'Yılın, hem bitenin hem başlayanın, en uzun dört saati.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_soldier_march',
    category: 'work',
    minAge: 23,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('soldier')(c) && c.p.jobLevel >= 2,
    title: L('Thirty kilometres in full kit, and one of your men cannot go on.', 'Tam teçhizatla otuz kilometre ve adamlarından biri devam edemiyor.'),
    text: L('Blisters, pale face, a stubborn chin. The unit has to reach the checkpoint by dark.', 'Su toplamış ayaklar, bembeyaz bir yüz, inatçı bir çene. Birlik hava kararmadan kontrol noktasına varmalı.'),
    choices: [
      {
        id: 'carry',
        label: L('Split his kit across the squad and keep together', 'Teçhizatını timde paylaştır, birlikte devam edin'),
        resolve: (c) => {
          c.h.stat('health', -2);
          c.h.stat('happiness', 5);
          return c.t('You arrived ten minutes late and all together. The commander logged the delay and, below it, "good team".', 'On dakika geç ama hep birlikte vardınız. Komutan gecikmeyi deftere yazdı; altına da "iyi tim" ekledi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'medic',
        label: L('Radio for the medic vehicle', 'Sıhhiye aracını telsizle çağır'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('He rode the last ten kilometres, ashamed. His feet needed it. You told him so, privately.', 'Son on kilometreyi araçta, utanarak gitti. Ayaklarının buna ihtiyacı vardı. Ona bunu baş başa söyledin.');
        },
      },
      {
        id: 'push',
        label: L('Tell him to toughen up', 'Ona "erkek ol" de'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('He made it and spent a week in the infirmary. The others stopped coming to you with problems.', 'Vardı ve bir haftayı revirde geçirdi. Ötekiler sana dertlerini anlatmayı bıraktı.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ officer
  {
    id: 'base.job_officer_mother_calls',
    category: 'work',
    minAge: 22,
    weight: 14,
    maxPerLife: 1,
    when: onAny('officer'),
    title: L('A private\'s mother calls you directly, in tears.', 'Bir erin annesi seni doğrudan arıyor, ağlıyor.'),
    text: L('Her son has not called home in three weeks. She got your number from someone\'s cousin.', 'Oğlu üç haftadır evi aramamış. Numaranı birinin kuzeninden bulmuş.'),
    choices: [
      {
        id: 'fetch',
        label: L('Find him and put him on the phone', 'Çocuğu bul, telefonu ver'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('His phone was broken and he was too proud to say. Ten minutes of crying on both ends. He has called every Sunday since.', 'Telefonu bozukmuş, söylemeye de utanmış. İki ucunda on dakika ağlama. O günden beri her pazar arıyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'reassure',
        label: L('Reassure her and pass it to his sergeant', 'Kadını rahatlat, işi çavuşuna ilet'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('The sergeant sorted it out. The mother sent a box of homemade pastries addressed to "the kind commander".', 'Çavuş işi halletti. Anne "o iyi kalpli komutana" diye ev yapımı bir kutu poğaça yolladı.');
        },
      },
      {
        id: 'channels',
        label: L('Tell her to use official channels', 'Resmî kanalları kullanmasını söyle'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('Correct, and cold. She called back twice. You picked up the second time.', 'Doğru ama soğuk. İki kez daha aradı. İkincisinde açtın.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_officer_hard_posting',
    category: 'work',
    minAge: 30,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('officer')(c) && c.p.jobLevel >= 3,
    title: L('Command asks you to choose which company goes to the hard posting.', 'Komutanlık zorlu görev yerine hangi bölüğün gideceğini seçmeni istiyor.'),
    text: L('Six months on a cold, remote border. One captain is newly married. The other asked for it, twice.', 'Soğuk, ıssız bir sınırda altı ay. Yüzbaşılardan biri yeni evli. Öteki iki kere bu görevi istedi.'),
    choices: [
      {
        id: 'volunteer',
        label: L('Send the one who asked', 'Görevi isteyeni gönder'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('He came back with a sharper company and a commendation. The newly-wed named his daughter after his wife\'s grandmother, not you, which is fine.', 'Daha keskin bir bölük ve bir takdirnameyle döndü. Yeni evli olan kızına senin değil, eşinin babaannesinin adını koydu; o da olur.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'lots',
        label: L('Draw lots in front of both', 'İkisinin önünde kura çek'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('The newly-wed drew it. Nobody could call it unfair. Nobody felt good about it either.', 'Kura yeni evliye çıktı. Kimse haksızlık diyemedi. Kimse de iyi hissetmedi.');
        },
      },
      {
        id: 'rank',
        label: L('Go by the book: seniority', 'Kitaba göre git: kıdem sırası'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('Seniority said the newly-wed. He went without a word. His wife wrote you a letter you did not open for a week.', 'Kıdem yeni evliyi gösterdi. Tek kelime etmeden gitti. Eşi sana bir mektup yazdı; bir hafta açamadın.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ security
  {
    id: 'base.job_security_cctv',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('security'),
    title: L('On the night camera, something moves in the empty shopping centre.', 'Gece kamerasında, boş alışveriş merkezinde bir şey kıpırdıyor.'),
    text: L('Third floor, near the toy shop. Low to the ground. It is three in the morning.', 'Üçüncü kat, oyuncakçının yanı. Yere yakın. Saat sabahın üçü.'),
    choices: [
      {
        id: 'check',
        label: L('Go up with a torch', 'Fenerle yukarı çık'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('A fox. It had come in through the loading dock and was sleeping on a pile of teddy bears. You named it, against regulations.', 'Bir tilki. Yükleme rampasından girmiş, bir yığın ayıcığın üstünde uyuyordu. Yönetmeliğe aykırı olarak ona bir isim koydun.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'police',
        label: L('Call the police and wait at the desk', 'Polisi ara, masanda bekle'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Two officers, a fox and a lot of jokes at your expense on the radio.', 'İki polis, bir tilki ve telsizde senin hakkında bolca şaka.');
        },
      },
      {
        id: 'ignore',
        label: L('Decide it was a bag blowing about', 'Rüzgârda uçuşan bir poşet olduğuna karar ver'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('In the morning the toy shop found a chewed giraffe and muddy paw prints. Your manager rewound the tape.', 'Sabah oyuncakçı kemirilmiş bir zürafa ve çamurlu pati izleri buldu. Müdürün kaydı geri sardı.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_security_cut_patrols',
    category: 'work',
    minAge: 25,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('security')(c) && c.p.jobLevel >= 2,
    title: L('Management wants to cut the night patrols to one guard.', 'Yönetim gece devriyelerini tek görevliye indirmek istiyor.'),
    text: L('"There are cameras," they say. You know which cameras do not work.', '"Kameralar var," diyorlar. Hangi kameraların çalışmadığını sen biliyorsun.'),
    choices: [
      {
        id: 'audit',
        label: L('Show them the dead cameras, one by one', 'Çalışmayan kameraları tek tek göster'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          c.h.stat('smarts', 1);
          return c.t('A long walk with the finance manager at night. The patrols stayed and the cameras got fixed.', 'Mali işler müdürüyle gece uzun bir yürüyüş. Devriyeler kaldı, kameralar da tamir edildi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'rota',
        label: L('Redesign the rota to cover it', 'Açığı kapatacak bir çizelge hazırla'),
        resolve: (c) => {
          c.h.stat('health', -2);
          return c.t('It works, if nobody is ever ill. Everyone is ill sometimes. You cover those nights yourself.', 'Kimse hastalanmazsa işliyor. Herkes bazen hastalanır. O geceleri sen kapatıyorsun.');
        },
      },
      {
        id: 'accept',
        label: L('Accept it in silence', 'Sesini çıkarmadan kabul et'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('Two months later there was a break-in on the blind side. The meeting about it was about you.', 'İki ay sonra kör noktadan hırsız girdi. Bununla ilgili toplantının konusu sendin.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ ranger
  {
    id: 'base.job_ranger_traps',
    category: 'work',
    minAge: 20,
    weight: 14,
    maxPerLife: 1,
    when: onAny('ranger'),
    title: L('You find poachers\' snares all along a deer path.', 'Bir geyik patikası boyunca kaçak avcı tuzakları buldun.'),
    text: L('Fresh wire, set this morning. Whoever set them will be back at dusk.', 'Taze tel, bu sabah kurulmuş. Kuran kimse akşamüstü geri gelecek.'),
    choices: [
      {
        id: 'wait',
        label: L('Remove them and wait in the trees', 'Tuzakları sök, ağaçların arasında bekle'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 6);
            return c.t('Two men with a sack walked straight into you. They were fined, and the snares went into the evidence room.', 'Çuvallı iki adam doğruca kucağına yürüdü. Ceza yediler; tuzaklar da delil odasına gitti.') + promo(c);
          }
          c.h.stat('health', -3);
          return c.t('They saw you first and ran. You twisted an ankle chasing them through brambles.', 'Seni önce onlar gördü ve kaçtı. Peşlerinden böğürtlenlerin arasında koşarken bileğini burktun.');
        },
        tone: 'good',
      },
      {
        id: 'remove',
        label: L('Remove them and report', 'Sök ve rapor yaz'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('Fourteen snares in your bag. That night a deer crossed the path, untroubled.', 'Çantanda on dört tuzak. O gece patikadan bir geyik geçti, hiç tasasız.');
        },
      },
      {
        id: 'camera',
        label: L('Leave them and set a camera', 'Tuzakları bırak, kamera kur'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('The camera caught the faces. It also caught a young deer in the wire, before they arrived.', 'Kamera yüzleri çekti. Onlar gelmeden telde kalan genç bir geyiği de.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_ranger_road',
    category: 'work',
    minAge: 28,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('ranger')(c) && c.p.jobLevel >= 2,
    title: L('A company wants a road through the old forest, and the permit lands on your desk.', 'Bir şirket eski ormanın içinden yol geçirmek istiyor; izin dosyası masana geldi.'),
    text: L('Your signature is one of six. The route cuts through the oldest oaks in the district.', 'Altı imzadan biri senin. Güzergâh ilçenin en yaşlı meşelerinin içinden geçiyor.'),
    choices: [
      {
        id: 'reroute',
        label: L('Propose a route around the old trees', 'Yaşlı ağaçların çevresinden dolaşan bir güzergâh öner'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          c.h.stat('smarts', 2);
          return c.t('Two kilometres longer, every oak still standing. The company grumbled and accepted. Your map is in the file.', 'İki kilometre daha uzun ama bütün meşeler ayakta. Şirket söylendi ve kabul etti. Haritan dosyada.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'refuse',
        label: L('Refuse to sign', 'İmzalamayı reddet'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('Your refusal slowed it by a year. Some days that feels like a win, some days like a delay.', 'Reddin işi bir yıl yavaşlattı. Bazı günler zafer gibi geliyor, bazı günler sadece erteleme.');
        },
      },
      {
        id: 'sign',
        label: L('Sign. It is above your pay grade', 'İmzala; senin işin değil'),
        resolve: (c) => {
          c.h.stat('happiness', -5);
          return c.t('The chainsaws came in spring. You took the long way home that whole season.', 'Motorlu testereler baharda geldi. O mevsim boyunca eve hep uzun yoldan döndün.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ prison officer
  {
    id: 'base.job_prison_letter',
    category: 'work',
    minAge: 20,
    weight: 14,
    maxPerLife: 1,
    when: onAny('prison_officer'),
    title: L('An inmate asks you to post a letter to his daughter, unread.', 'Bir mahkûm kızına yazdığı mektubu okunmadan postalamanı istiyor.'),
    text: L('All mail is checked. He knows. He asks anyway, and his hand is shaking.', 'Bütün mektuplar okunuyor. O da biliyor. Yine de istiyor; eli titriyor.'),
    choices: [
      {
        id: 'rules',
        label: L('Send it through the proper check, and say so kindly', 'Usulüne göre kontrolden geçir, bunu ona nazikçe söyle'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('The letter passed. A month later his daughter visited, after years of silence. He nodded to you across the hall.', 'Mektup kontrolden geçti. Bir ay sonra kızı yıllar sonra ziyarete geldi. Koridorun öbür ucundan sana başıyla selam verdi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'post',
        label: L('Post it yourself, unread', 'Okumadan kendin postala'),
        badge: 'Risky',
        resolve: (c) => {
          if (c.rng.chance(0.7)) {
            c.h.stat('happiness', 2);
            return c.t('Nobody ever knew. It was, you are fairly sure, just a letter.', 'Kimse bilmedi. Büyük ihtimalle sadece bir mektuptu.');
          }
          c.h.stat('happiness', -6);
          return c.t('It came out in an audit. A formal warning on your file, and a long talk with the governor.', 'Bir denetimde ortaya çıktı. Siciline resmî uyarı, müdürle de uzun bir konuşma.');
        },
      },
      {
        id: 'refuse',
        label: L('Refuse flatly', 'Kestirip at'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('He did not ask again. He did not send the letter either.', 'Bir daha istemedi. Mektubu da göndermedi.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_prison_tournament',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('prison_officer')(c) && c.p.jobLevel >= 2,
    title: L('Your wing wants a football tournament. The governor wants calm.', 'Koğuşun futbol turnuvası istiyor. Müdür sükûnet istiyor.'),
    text: L('Rival groups, one yard, a lot of energy. Or nothing, and the energy goes elsewhere.', 'Birbirine düşman gruplar, tek avlu, bolca enerji. Ya da hiçbir şey; o zaman enerji başka yere akar.'),
    choices: [
      {
        id: 'mixed',
        label: L('Run it with mixed teams and you as referee', 'Karışık takımlarla düzenle, hakem sen ol'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('Two weeks, eleven matches, one disputed penalty and zero fights. The governor asked you to write up how.', 'İki hafta, on bir maç, tartışmalı bir penaltı ve sıfır kavga. Müdür nasıl yaptığını yazmanı istedi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'small',
        label: L('Allow a single friendly match', 'Tek bir dostluk maçına izin ver'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('A good afternoon. They ask about the tournament every week now.', 'Güzel bir öğleden sonra. Artık her hafta turnuvayı soruyorlar.');
        },
      },
      {
        id: 'no',
        label: L('Say no. Calm first', 'Hayır de; önce sükûnet'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('The wing was quiet, for a while. Then it was not.', 'Koğuş bir süre sessiz kaldı. Sonra kalmadı.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ bekçi (Türkiye only)
  {
    id: 'base.job_bekci_davulcu',
    category: 'work',
    minAge: 20,
    weight: 14,
    maxPerLife: 1,
    when: (c) => inTr(c) && onAny('bekci')(c),
    title: L('Ramadan, two in the morning: the drummer has not turned up for sahur.', 'Ramazan, gece iki: davulcu sahura gelmedi.'),
    text: L('The street is dark and asleep. Half of it relies on that drum to wake up and eat.', 'Sokak karanlık ve uykuda. Yarısı kalkıp sahura oturmak için o davula güveniyor.'),
    choices: [
      {
        id: 'whistle',
        label: L('Walk the street with your whistle, calling "sahur!"', 'Düdükle sokağı dolaş, "sahuuur!" diye seslen'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('Lights came on one by one. In the morning the grocer gave you a pide and the whole street called you "our drummer".', 'Işıklar bir bir yandı. Sabah bakkal sana bir pide verdi; bütün sokak sana "davulcumuz" demeye başladı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'find',
        label: L('Go and wake the drummer', 'Gidip davulcuyu uyandır'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('He had overslept, of course. He drummed twice as loud to make up for it. Nobody slept through.', 'Uyuyakalmış tabii. Telafi etmek için iki kat sert vurdu. Uyuyakalan olmadı.');
        },
      },
      {
        id: 'nothing',
        label: L('Not your job', 'Senin işin değil'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('Half the street fasted on nothing the next day. Somehow, they all knew you had been on duty.', 'Ertesi gün sokağın yarısı aç karnına oruç tuttu. Nöbette senin olduğunu nasılsa hepsi biliyordu.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_bekci_new_site',
    category: 'work',
    minAge: 28,
    weight: 14,
    maxPerLife: 1,
    when: (c) => inTr(c) && onAny('bekci')(c) && c.p.jobLevel >= 2,
    title: L('The new gated complex wants its own private guards, not your patrols.', 'Mahallenin yeni sitesi bekçi değil, kendi özel güvenliğini istiyor.'),
    text: L('Their manager says your night watchmen "make the residents nervous". The old street below loves your men.', 'Site yöneticisi bekçilerin "sakinleri tedirgin ettiğini" söylüyor. Aşağıdaki eski sokak ise senin adamlarını seviyor.'),
    choices: [
      {
        id: 'meet',
        label: L('Hold a tea meeting with both sides', 'İki tarafla bir çay toplantısı yap'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('By the second glass, the manager admitted their own guards sleep at the gate. Your patrol now passes both, and waves.', 'İkinci bardakta yönetici kendi güvenliklerinin kapıda uyuduğunu itiraf etti. Devriyen artık ikisinin de önünden geçip el sallıyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'avoid',
        label: L('Redraw the route around the complex', 'Güzergâhı sitenin etrafından dolaştır'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Fine by everyone. When their car park was broken into, they called you first anyway.', 'Herkes memnun. Otoparklarına hırsız girdiğinde yine de ilk seni aradılar.');
        },
      },
      {
        id: 'insist',
        label: L('Insist: the street is the street', 'Diretmekte kararlı ol: sokak sokaktır'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('They filed a complaint. Your superior asked you, gently, to pick your battles.', 'Şikâyet dilekçesi verdiler. Amirin, yumuşak bir dille, savaşlarını seçmeni söyledi.');
        },
        tone: 'bad',
      },
    ],
  },
];
