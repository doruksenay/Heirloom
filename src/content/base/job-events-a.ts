import type { Ctx, EventDef } from '../types';
import { inTr } from './events-flavour';
import { L, cash, fire, onAny, promo } from './career-helpers';

// Job events, group A (content round, Dec 2026): service, hospitality, transport and Türkiye's esnaf.
// Two or three new moments per job, one of them only on the upper rungs, each at most once per life.

/** On the upper half of the ladder (or higher, for the long ladders). */
const rung = (n: number) => (c: Ctx) => c.p.jobLevel >= n;
const job = (id: string) => onAny(id);
const jobUp = (id: string, n = 2) => (c: Ctx) => onAny(id)(c) && rung(n)(c);
const trJob = (id: string) => (c: Ctx) => inTr(c) && onAny(id)(c);
const trJobUp = (id: string, n = 2) => (c: Ctx) => inTr(c) && onAny(id)(c) && rung(n)(c);

export const jobEventsA: EventDef[] = [
  // ================================================================ barista
  {
    id: 'base.job_barista_latte_art',
    category: 'work',
    minAge: 16,
    weight: 14,
    maxPerLife: 1,
    when: job('barista'),
    title: L('The café has signed you up for a latte art contest.', 'Kafe seni bir latte art yarışmasına yazdırmış.'),
    text: L('The others pour swans and tulips. Your best so far is a heart that looks like a potato.', 'Rakipler kuğu, lale döküyor. Senin en iyi eserin patatese benzeyen bir kalp.'),
    choices: [
      {
        id: 'practise',
        label: L('Practise every night for a month', 'Bir ay boyunca her akşam çalış'),
        resolve: (c) => {
          c.h.stat('smarts', 1);
          if (c.rng.chance(0.4)) {
            c.h.stat('happiness', 6);
            return c.t(`Your swan took second place and ${cash(c, 200)} in prize money. The photo is now framed above the till.`, `Kuğun ikinci oldu, ${cash(c, 200)} ödül aldın. Fotoğrafı şimdi kasanın üstünde çerçevede asılı.`) + promo(c);
          }
          c.h.stat('happiness', -1);
          return c.t('Your swan came out as a duck on the day. A nice duck, the judges said.', 'Yarışma günü kuğun ördek olarak çıktı. Hoş bir ördek, dedi jüri.');
        },
        tone: 'good',
      },
      {
        id: 'heart',
        label: L('Pour your potato heart with pride', 'Patates kalbini gururla dök'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('You came nowhere and had a great day. The other baristas taught you their wrist trick over beers.', 'Derece alamadın ama günün harika geçti. Akşam diğer baristalar bilek hareketinin sırrını öğretti.');
        },
      },
      {
        id: 'skip',
        label: L('Find an excuse not to go', 'Gitmemek için bir bahane bul'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('Your manager went in your place and won a mug. You have to look at that mug every day.', 'Senin yerine müdürün gitti ve bir kupa kazandı. O kupaya artık her gün bakmak zorundasın.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_barista_grinder',
    category: 'work',
    minAge: 16,
    weight: 14,
    maxPerLife: 1,
    when: job('barista'),
    title: L('The grinder died at 7:40, with a queue out the door.', 'Değirmen sabah 7.40\'ta öldü, kuyruk kapıdan taşıyor.'),
    text: L('Twenty people who have not had coffee yet are watching you shake a machine.', 'Henüz kahve içmemiş yirmi kişi bir makineyi sarsışını izliyor.'),
    choices: [
      {
        id: 'bakery',
        label: L('Run to the bakery next door for ground coffee', 'Yandaki fırına koş, öğütülmüş kahve iste'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('The baker saved your morning. You now owe him free flat whites until roughly the end of time.', 'Fırıncı sabahını kurtardı. Artık ona kıyamete kadar bedava kahve borçlusun.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'tea',
        label: L('Announce "tea morning" with a big smile', 'Kocaman gülümsemeyle "bugün çay günü" de'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Half the queue left. The other half drank tea and pretended it was their idea.', 'Kuyruğun yarısı gitti. Kalanlar çay içti ve bunu kendi fikirleriymiş gibi yaptı.');
        },
      },
      {
        id: 'fix',
        label: L('Open it up with a butter knife', 'Tereyağı bıçağıyla içini aç'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('smarts', 2);
            return c.t('A coffee bean was stuck in the wrong place. You fixed it in two minutes and walked like a surgeon all day.', 'Yanlış yere bir çekirdek sıkışmış. İki dakikada tamir ettin ve bütün gün cerrah gibi yürüdün.');
          }
          c.h.stat('happiness', -3);
          return c.t(`You found a spring that should not have come out. The repair cost ${cash(c, -80)} from your pay.`, `Çıkmaması gereken bir yay buldun. Tamir parası ${cash(c, -80)} maaşından kesildi.`);
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_barista_beans',
    category: 'work',
    minAge: 20,
    weight: 14,
    maxPerLife: 1,
    when: jobUp('barista'),
    title: L('You get to choose the café\'s coffee bean supplier.', 'Kafenin kahve çekirdeği tedarikçisini sen seçeceksin.'),
    text: L('A big wholesaler offers a fat discount. A tiny roaster across town makes the best coffee you have ever had.', 'Büyük bir toptancı ciddi indirim öneriyor. Şehrin öbür ucundaki küçük bir kavurucu ise hayatında içtiğin en iyi kahveyi yapıyor.'),
    choices: [
      {
        id: 'small',
        label: L('Go with the small roaster', 'Küçük kavurucuyla anlaş'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('Costs went up, and so did the queue. The regulars say the coffee "tastes like something now".', 'Maliyet arttı, kuyruk da uzadı. Müdavimler kahvenin "artık bir şeye benzediğini" söylüyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'big',
        label: L('Take the discount', 'İndirimi al'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t(`Head office sent a bonus of ${cash(c, 300)}. A regular asked, very gently, if something had changed.`, `Merkez ${cash(c, 300)} prim gönderdi. Bir müdavim çok kibarca bir şey mi değişti diye sordu.`);
        },
      },
      {
        id: 'both',
        label: L('Mix them half and half', 'Yarı yarıya harmanla'),
        resolve: (c) => {
          c.h.stat('smarts', 1);
          return c.t('Nobody could tell the difference, which is either a success or a quiet insult. You chose success.', 'Kimse farkı anlamadı. Bu ya bir başarı ya da sessiz bir hakaret. Sen başarı demeyi seçtin.');
        },
      },
    ],
  },

  // ================================================================ retail
  {
    id: 'base.job_retail_shoplifter',
    category: 'work',
    minAge: 16,
    weight: 14,
    maxPerLife: 1,
    when: job('retail'),
    title: L('A woman is quietly stuffing scarves into a pushchair.', 'Bir kadın sessizce bebek arabasına eşarp dolduruyor.'),
    text: L('There is no baby in the pushchair. There are, by now, nine scarves.', 'Bebek arabasında bebek yok. Bu arada eşarp sayısı dokuza çıktı.'),
    choices: [
      {
        id: 'polite',
        label: L('Ask if she would like a bag for those', 'Onlar için poşet isteyip istemediğini sor'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('She paid for two and put seven back, very slowly, holding eye contact. Your manager saw it all.', 'İkisini ödedi, yedisini gözünün içine baka baka, çok yavaşça yerine koydu. Müdürün her şeyi gördü.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'security',
        label: L('Call security', 'Güvenliği çağır'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Security took twenty minutes to arrive. She left by then, with the scarves and with the pushchair.', 'Güvenlik yirmi dakikada geldi. O sırada kadın eşarplarla da bebek arabasıyla da çoktan çıkmıştı.');
        },
      },
      {
        id: 'ignore',
        label: L('Pretend you did not see it', 'Görmemiş gibi yap'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('The stock count was off by nine scarves. Everyone was asked about it. You were very bad at looking surprised.', 'Sayımda dokuz eşarp eksik çıktı. Herkese soruldu. Şaşırmış gibi yapmakta berbattın.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_retail_stocktake',
    category: 'work',
    minAge: 16,
    weight: 14,
    maxPerLife: 1,
    when: job('retail'),
    title: L('Stocktake night: the count is forty pairs of socks short.', 'Sayım gecesi: kırk çift çorap eksik çıkıyor.'),
    text: L('It is midnight. Everyone wants to go home. The system insists the socks exist.', 'Gece yarısı. Herkes eve gitmek istiyor. Sistem çorapların var olduğunda ısrarlı.'),
    choices: [
      {
        id: 'hunt',
        label: L('Search the stockroom one more time', 'Depoyu bir kez daha ara'),
        resolve: (c) => {
          c.h.stat('health', -1);
          c.h.stat('happiness', 4);
          return c.t('They were in a box labelled "Christmas lights". You are now known as the one who finds things.', 'Üstünde "Yılbaşı ışıkları" yazan bir kolideymişler. Artık "her şeyi bulan" diye biliniyorsun.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'report',
        label: L('Write it down as a loss and go home', 'Kayıp olarak yaz ve eve git'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('You were in bed by one. The socks will turn up in March, as these things do.', 'Saat birde yataktaydın. Çoraplar mart ayında bir yerden çıkar, hep öyle olur.');
        },
      },
      {
        id: 'fudge',
        label: L('Quietly adjust the numbers', 'Rakamları sessizce düzelt'),
        resolve: (c) => {
          if (c.rng.chance(0.7)) return c.t('Nobody noticed. You did, at three in the morning, staring at the ceiling.', 'Kimse fark etmedi. Sen ettin, sabaha karşı üçte tavana bakarken.');
          c.h.stat('happiness', -6);
          fire(c);
          return c.t('The audit found the numbers before anyone found the socks. You were let go the same week.', 'Denetim çoraplardan önce rakamları buldu. Aynı hafta işten çıkarıldın.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_retail_cuts',
    category: 'work',
    minAge: 22,
    weight: 14,
    maxPerLife: 1,
    when: jobUp('retail'),
    title: (c) => c.t('Head office wants two fewer staff on your floor before the holidays.', `Merkez, ${inTr(c) ? 'bayram' : 'yılbaşı'} öncesi senin mağazandan iki kişinin eksiltilmesini istiyor.`),
    text: L('The busiest month of the year, with two fewer people, and you have to choose which two.', 'Yılın en yoğun ayı, iki kişi eksik ve o ikisini sen seçeceksin.'),
    choices: [
      {
        id: 'fight',
        label: L('Send head office your sales numbers and refuse', 'Satış rakamlarını merkeze gönderip itiraz et'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 6);
            return c.t('Your spreadsheet won. Everyone keeps their job, and the staff room bought you a cake with a graph on it.', 'Tablon kazandı. Kimse işini kaybetmedi; çalışanlar sana üstünde grafik olan bir pasta aldı.') + promo(c);
          }
          c.h.stat('happiness', -3);
          return c.t('Head office replied with one line: "Noted." Two people were cut anyway, and you were not asked again.', 'Merkez tek satırla cevap verdi: "Not edildi." İki kişi yine de çıkarıldı ve bu kez sana sorulmadı.');
        },
        tone: 'good',
      },
      {
        id: 'hours',
        label: L('Cut everyone\'s hours a little instead', 'Onun yerine herkesin saatini biraz kıs'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Nobody lost a job and everybody lost a bit of pay. The grumbling was shared too.', 'Kimse işini kaybetmedi, herkes biraz maaş kaybetti. Söylenmeler de paylaşıldı.');
        },
      },
      {
        id: 'pick',
        label: L('Pick the two newest', 'En yeni iki kişiyi seç'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('It was fair on paper. One of them cried in the stockroom and you heard it through the wall.', 'Kâğıt üstünde adildi. Biri depoda ağladı, sen de duvarın öbür tarafından duydun.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ chef
  {
    id: 'base.job_chef_inspector',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: job('chef'),
    title: L('The health inspector walked into the kitchen mid-rush.', 'Öğle telaşının ortasında sağlık denetçisi mutfağa girdi.'),
    text: L('She has a clipboard and a thermometer. You have a fridge door that does not quite close.', 'Elinde bir pano ve bir termometre var. Sende ise tam kapanmayan bir buzdolabı kapısı.'),
    choices: [
      {
        id: 'honest',
        label: L('Show her the fridge yourself', 'Buzdolabını ona kendin göster'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('She wrote it down, then wrote "cooperative" next to it. The owner fixed the door that same afternoon.', 'Not aldı, yanına da "işbirlikçi" yazdı. Patron kapıyı aynı öğleden sonra tamir ettirdi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'lean',
        label: L('Lean casually against the fridge', 'Buzdolabına rahat rahat yaslan'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) return c.t('You leaned for forty minutes. Your back hurt. The fridge passed.', 'Kırk dakika yaslandın. Belin ağrıdı. Buzdolabı denetimi geçti.');
          c.h.stat('happiness', -4);
          return c.t('"Could you step aside, please?" The kitchen got a warning and you got a very long look.', '"Biraz kenara çekilir misiniz?" Mutfak uyarı aldı, sen de çok uzun bir bakış.');
        },
        tone: 'bad',
      },
      {
        id: 'cook',
        label: L('Keep cooking and let the sous chef handle it', 'Pişirmeye devam et, şef yardımcısı ilgilensin'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('The tickets kept flowing and the sous chef did the talking. Nobody will remember your name, for better or worse.', 'Fişler akmaya devam etti, konuşmayı şef yardımcısı yaptı. Adın kimsenin aklında kalmadı; iyi mi kötü mü, bilinmez.');
        },
      },
    ],
  },
  {
    id: 'base.job_chef_whole_lamb',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: job('chef'),
    title: L('The supplier delivered a whole lamb instead of twenty chops.', 'Tedarikçi yirmi pirzola yerine bütün bir kuzu getirdi.'),
    text: L('It is lying on the prep table. The driver has already left.', 'Hazırlık tezgâhının üstünde yatıyor. Şoför çoktan gitti.'),
    choices: [
      {
        id: 'butcher',
        label: L('Break it down yourself and run a special', 'Kendin parçala, günün yemeği yap'),
        resolve: (c) => {
          c.h.stat('smarts', 2);
          c.h.stat('happiness', 4);
          return c.t('Chops tonight, stew tomorrow, stock for a week. The owner wants "lamb week" every month now.', 'Bu akşam pirzola, yarın güveç, bir hafta da et suyu. Patron artık her ay "kuzu haftası" istiyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'return',
        label: L('Call the supplier and send it back', 'Tedarikçiyi ara, geri gönder'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('The chops arrived at 7pm, ninety minutes late. Table six had chicken and opinions.', 'Pirzolalar akşam yedide, bir buçuk saat gecikmeyle geldi. Altı numara tavuk yedi ve fikirlerini paylaştı.');
        },
      },
      {
        id: 'staff',
        label: L('Cook it for the staff', 'Personele pişir'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          c.h.stat('health', 1);
          return c.t('The best staff meal in the history of the restaurant. The dishwasher made a speech.', 'Restoranın tarihindeki en güzel personel yemeği. Bulaşıkçı bir konuşma yaptı.');
        },
      },
    ],
  },
  {
    id: 'base.job_chef_own_menu',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: jobUp('chef'),
    title: L('The owner says the new menu is yours to write.', 'Patron, yeni menüyü senin yazacağını söylüyor.'),
    text: L('Twelve dishes, your name at the top, and a dining room that is used to the old ones.', 'On iki yemek, en üstte senin adın ve eskilerine alışmış bir salon.'),
    choices: [
      {
        id: 'bold',
        label: L('Cook what you have always wanted to cook', 'Hep pişirmek istediklerini koy'),
        resolve: (c) => {
          if (c.rng.chance(0.55)) {
            c.h.stat('happiness', 8);
            return c.t('The first month was full. A review called your smoked aubergine "a small act of courage".', 'İlk ay her akşam doluydu. Bir yazı közlenmiş patlıcanını "küçük bir cesaret gösterisi" diye anlattı.') + promo(c);
          }
          c.h.stat('happiness', -4);
          return c.t('The regulars asked where the old dishes went. Half of your menu was quietly reprinted by spring.', 'Müdavimler eski yemeklerin nereye gittiğini sordu. Bahara kadar menünün yarısı sessizce yeniden basıldı.');
        },
        tone: 'good',
      },
      {
        id: 'family',
        label: L('Build it around your grandmother\'s recipes', 'Büyükannenin tariflerinden kur'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('Simple, honest and full every Sunday. Your family came in and argued about whose version was right.', 'Sade, dürüst ve her pazar dolu. Ailen geldi ve kimin tarifinin doğru olduğunu tartıştı.');
        },
      },
      {
        id: 'safe',
        label: L('Keep the favourites and tweak the rest', 'Sevilenleri koru, kalanları biraz değiştir'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Nothing went wrong. Nothing was talked about either.', 'Hiçbir şey ters gitmedi. Hiçbir şey konuşulmadı da.');
        },
      },
    ],
  },

  // ================================================================ waiter
  {
    id: 'base.job_waiter_red_wine',
    category: 'work',
    minAge: 16,
    weight: 14,
    maxPerLife: 1,
    when: job('waiter'),
    title: L('You tipped a full glass of red wine onto a white shirt.', 'Bir kadeh kırmızı şarabı beyaz bir gömleğin üstüne döktün.'),
    text: L('The whole table has gone silent. The shirt is no longer white.', 'Bütün masa sustu. Gömlek artık beyaz değil.'),
    choices: [
      {
        id: 'own',
        label: L('Apologise and offer to pay the cleaning', 'Özür dile, kuru temizlemeyi üstlen'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t(`The cleaning cost you ${cash(c, -40)}. The man left a big tip and a note: "Good save."`, `Kuru temizleme sana ${cash(c, -40)} tuttu. Adam yüklü bir bahşiş ve bir not bıraktı: "İyi toparladın."`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'joke',
        label: L('Say it is now a limited-edition shirt', 'Gömleğin artık "sınırlı üretim" olduğunu söyle'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 4);
            return c.t('The table burst out laughing. So, after a terrible second, did the man.', 'Masa kahkahaya boğuldu. Korkunç bir saniyenin ardından adam da güldü.');
          }
          c.h.stat('happiness', -4);
          return c.t('He did not laugh. He asked for the manager, and then for the manager\'s manager.', 'Gülmedi. Müdürü istedi, sonra da müdürün müdürünü.');
        },
      },
      {
        id: 'flee',
        label: L('Fetch napkins and send someone else back', 'Peçete getir, masaya başkasını gönder'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('Your colleague got the table, the apology and the tip. You got table nine, which wanted ketchup.', 'Masa da, özür de, bahşiş de arkadaşına kaldı. Sana dokuz numara düştü, ketçap istedi.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_waiter_breakup',
    category: 'work',
    minAge: 16,
    weight: 14,
    maxPerLife: 1,
    when: job('waiter'),
    title: L('A couple is clearly breaking up at table four, and their mains are ready.', 'Dört numaradaki çift belli ki ayrılıyor ve ana yemekleri hazır.'),
    text: L('She is crying. He is studying the salt. Two plates of pasta are going cold on the pass.', 'Kadın ağlıyor. Adam tuzluğu inceliyor. Pastalar servis tezgâhında soğuyor.'),
    choices: [
      {
        id: 'wait',
        label: L('Hold the plates for two minutes', 'Tabakları iki dakika beklet'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('You timed it perfectly. She left you a tip with "thank you" written on the receipt.', 'Zamanlamayı tam tutturdun. Kadın fişin üstüne "teşekkürler" yazıp bahşiş bıraktı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'serve',
        label: L('Serve them, cheerfully', 'Neşeyle servis et'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('"Enjoy!" you said, into the worst moment of two people\'s year. The kitchen laughed about it for a week.', '"Afiyet olsun!" dedin, iki insanın yılının en kötü anına. Mutfak bir hafta buna güldü.');
        },
        tone: 'bad',
      },
      {
        id: 'dessert',
        label: L('Bring her a dessert on the house', 'Kadına ikram tatlı götür'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('The manager let it slide. She ate the whole thing. He paid for both meals without being asked.', 'Müdür göz yumdu. Kadın tatlının hepsini yedi. Adam istenmeden iki yemeği de ödedi.');
        },
      },
    ],
  },
  {
    id: 'base.job_waiter_double_booking',
    category: 'work',
    minAge: 20,
    weight: 14,
    maxPerLife: 1,
    when: jobUp('waiter'),
    title: L('Two parties have booked the whole terrace for Saturday night.', 'Cumartesi akşamı için bütün terası iki ayrı grup ayırtmış.'),
    text: L('An engagement dinner and a retirement party, forty guests each. The reservation book is in your handwriting.', 'Bir nişan yemeği ve bir emeklilik partisi, kırkar kişi. Rezervasyon defterindeki yazı senin.'),
    choices: [
      {
        id: 'merge',
        label: L('Split the terrace with flowers down the middle', 'Terası ortadan saksılarla ikiye böl'),
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 6);
            return c.t('By eleven the retirees were dancing at the engagement. Both families have already booked next year.', 'Saat on bire doğru emekliler nişanda oynuyordu. İki aile de seneye için yer ayırttı bile.') + promo(c);
          }
          c.h.stat('happiness', -3);
          return c.t('Two speeches at once, two microphones and one very confused uncle. Both parties asked for a discount.', 'Aynı anda iki konuşma, iki mikrofon ve kafası çok karışmış bir dayı. İki grup da indirim istedi.');
        },
        tone: 'good',
      },
      {
        id: 'inside',
        label: L('Move the second booking indoors, with free drinks', 'İkinci grubu içeri al, içecekler bizden'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t(`The free drinks came to ${cash(c, -120)} from the tip jar. The evening was saved, the margin was not.`, `İkramlar bahşiş kutusundan ${cash(c, -120)} götürdü. Akşam kurtuldu, kâr kurtulmadı.`);
        },
      },
      {
        id: 'cancel',
        label: L('Call one of them and cancel', 'Birini arayıp iptal et'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('The engagement family took it badly and wrote about it everywhere they could.', 'Nişan ailesi bunu hiç iyi karşılamadı ve yazabildikleri her yere yazdı.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ taxi
  {
    id: 'base.job_taxi_follow',
    category: 'work',
    minAge: 21,
    weight: 14,
    maxPerLife: 1,
    when: job('taxi'),
    title: L('A passenger jumps in and says: "Follow that car."', 'Bir yolcu atlayıp "Şu arabayı takip et" diyor.'),
    text: L('He looks like an ordinary man with an ordinary umbrella. The car in front is pulling away.', 'Sıradan şemsiyeli sıradan bir adama benziyor. Öndeki araba uzaklaşıyor.'),
    choices: [
      {
        id: 'follow',
        label: L('Follow it, carefully', 'Takip et, dikkatlice'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t(`It was his wife, who had left her phone at home. He paid ${cash(c, 60)} and you told the story for years.`, `Arabadaki karısıymış, telefonunu evde unutmuş. Adam ${cash(c, 60)} ödedi; sen de bunu yıllarca anlattın.`);
        },
        tone: 'good',
      },
      {
        id: 'ask',
        label: L('Ask him why first', 'Önce nedenini sor'),
        resolve: (c) => {
          c.h.stat('smarts', 1);
          return c.t('By the time he explained, the car was gone. He sighed and asked for the train station instead.', 'O anlatana kadar araba gitti. Adam iç çekti ve garı istedi.');
        },
      },
      {
        id: 'chase',
        label: L('Floor it like in the films', 'Filmlerdeki gibi gaza bas'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t(`You lost the car and got a speeding ticket for ${cash(c, -150)}. The passenger got out at the next light.`, `Arabayı kaçırdın, üstüne ${cash(c, -150)} hız cezası yedin. Yolcu bir sonraki ışıkta indi.`);
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_taxi_asleep',
    category: 'work',
    minAge: 21,
    weight: 14,
    maxPerLife: 1,
    when: job('taxi'),
    title: L('You have arrived, and your passenger is fast asleep in the back.', 'Vardınız, yolcun da arka koltukta mışıl mışıl uyuyor.'),
    text: L('He is snoring politely. The meter is still running.', 'Kibarca horluyor. Taksimetre hâlâ çalışıyor.'),
    choices: [
      {
        id: 'wake',
        label: L('Stop the meter and wake him gently', 'Taksimetreyi durdur, nazikçe uyandır'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('He was a night nurse after a double shift. He rounded up the fare and asked for your number for next time.', 'Çift nöbetten çıkmış bir gece hemşiresiymiş. Ücreti yukarı yuvarladı, bir dahaki sefer için numaranı aldı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'let',
        label: L('Let the meter run a little', 'Taksimetre biraz daha işlesin'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t(`He woke up, saw the meter, and paid ${cash(c, 25)} in total silence. You did not enjoy the money.`, `Uyandı, taksimetreyi gördü ve ${cash(c, 25)} parayı tek kelime etmeden ödedi. O paradan hiç keyif almadın.`);
        },
        tone: 'bad',
      },
      {
        id: 'horn',
        label: L('Tap the horn', 'Kornaya hafifçe dokun'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('He woke up shouting "I am awake!", paid, and walked straight into the wrong building.', '"Uyanığım!" diye bağırarak uyandı, ödedi ve doğruca yanlış apartmana girdi.');
        },
      },
    ],
  },
  {
    id: 'base.job_taxi_driver_quits',
    category: 'work',
    minAge: 25,
    weight: 14,
    maxPerLife: 1,
    when: jobUp('taxi'),
    title: L('Your best night driver wants to buy his own plate and leave.', 'En iyi gece şoförün kendi plakasını alıp ayrılmak istiyor.'),
    text: L('He has driven your car for six years without a scratch. He is a little short on the down payment.', 'Altı yıldır arabanı çizik bile almadan sürüyor. Peşinat için biraz parası eksik.'),
    choices: [
      {
        id: 'lend',
        label: L('Lend him the difference', 'Eksiğini sen ver'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t(`You lent him ${cash(c, -1500)}. He paid it back in a year and still sends you the airport fares he cannot take.`, `Ona ${cash(c, -1500)} borç verdin. Bir yılda ödedi; yetişemediği havalimanı yolcularını hâlâ sana yönlendiriyor.`);
        },
        tone: 'good',
      },
      {
        id: 'raise',
        label: L('Offer him a bigger share to stay', 'Kalması için payını artır'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 3);
            return c.t('He stayed. Two other drivers heard about it by Friday and knocked on your door.', 'Kaldı. Cumaya kadar iki şoför daha duydu ve kapını çaldı.') + promo(c);
          }
          c.h.stat('happiness', -2);
          return c.t('He thanked you and left anyway. Some people just want their own steering wheel.', 'Teşekkür etti ve yine de gitti. Bazı insanlar kendi direksiyonlarını ister.');
        },
      },
      {
        id: 'nothing',
        label: L('Wish him luck and find someone new', 'Ona bol şans dile, yerine birini bul'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('The new driver scraped the car in the first week. You missed the old one more than you said.', 'Yeni şoför ilk haftasında arabayı sürttü. Eskisini söylediğinden daha çok özledin.');
        },
      },
    ],
  },

  // ================================================================ cabin crew
  {
    id: 'base.job_cabin_toddler',
    category: 'work',
    minAge: 20,
    weight: 14,
    maxPerLife: 1,
    when: job('cabin_crew'),
    title: L('A toddler has screamed since take-off, and the cabin is turning on the parents.', 'Bir bebek kalkıştan beri ağlıyor ve kabin anne babaya düşman kesiliyor.'),
    text: L('Three hours to go. A man in 14C has said "unbelievable" four times.', 'Daha üç saat var. 14C\'deki adam dört kez "inanılmaz" dedi.'),
    choices: [
      {
        id: 'galley',
        label: L('Take the toddler for a walk to the galley', 'Bebeği mutfak bölümüne gezmeye götür'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('The galley lights and a paper cup did it. The parents slept for an hour. The mother wrote to the airline about you.', 'Mutfağın ışıkları ve bir karton bardak işi çözdü. Anne baba bir saat uyudu. Anne havayoluna seni anlatan bir mektup yazdı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'man',
        label: L('Have a quiet word with 14C', '14C ile sessizce konuş'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('You offered him earplugs and a free drink. He stopped saying "unbelievable" and started saying "fine".', 'Ona kulak tıkacı ve bir ikram içecek verdin. "İnanılmaz" demeyi bırakıp "peki" demeye başladı.');
        },
      },
      {
        id: 'hide',
        label: L('Stay busy at the back', 'Arka tarafta meşgul görün'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('Two passengers argued about it in the aisle. Your senior had to step in and asked where you were.', 'İki yolcu koridorda tartıştı. Kıdemli arkadaşın araya girmek zorunda kaldı ve senin nerede olduğunu sordu.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_cabin_diversion',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: jobUp('cabin_crew'),
    title: L('The captain announces a diversion, and 180 people turn to look at you.', 'Kaptan rotanın değiştiğini anons etti ve 180 kişi dönüp sana bakıyor.'),
    text: L('Fog at the destination. You are landing in a city nobody on board meant to visit.', 'Varış noktası sisli. Uçaktaki hiç kimsenin gitmek istemediği bir şehre iniyorsunuz.'),
    choices: [
      {
        id: 'brief',
        label: L('Take the microphone and explain everything', 'Mikrofonu al, her şeyi açıkça anlat'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          c.h.stat('smarts', 1);
          return c.t('Clear, calm and a little funny. The cabin applauded the landing and, for some reason, you.', 'Net, sakin ve biraz da esprili. Kabin inişi alkışladı, nedense seni de.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'snacks',
        label: L('Open every snack box on board', 'Uçaktaki bütün atıştırmalıkları aç'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('Nobody can be angry with a mouth full of crackers. The catering report will be interesting.', 'Ağzı krakerle dolu insan kızamıyor. İkram raporu ilginç olacak.');
        },
      },
      {
        id: 'script',
        label: L('Read the standard script and close the curtain', 'Standart metni oku, perdeyi çek'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('The cabin filled with rumours. Someone filmed a man shouting at the curtain. It was not a good look.', 'Kabin söylentiyle doldu. Biri perdeye bağıran bir adamı videoya çekti. Hiç iyi görünmedi.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ cleaner
  {
    id: 'base.job_cleaner_note_war',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: job('cleaner'),
    title: L('The office kitchen has a note war, and both sides want you as a witness.', 'Ofis mutfağında not savaşı var ve iki taraf da seni tanık istiyor.'),
    text: L('"WHOSE MUG IS THIS?" says one note. "NOT YOURS, KAREN" says another, although nobody is called Karen.', '"BU KUPA KİMİN?" diyor bir not. Altındaki not: "SENİN DEĞİL." Mutfağın havası gergin.'),
    choices: [
      {
        id: 'mugs',
        label: L('Wash every mug and put up a neutral sign', 'Bütün kupaları yıka, tarafsız bir not as'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('"Everyone\'s mugs are clean. Peace." Someone left you chocolate the next morning, with no note at all.', '"Herkesin kupası temiz. Barış." Ertesi sabah biri sana çikolata bırakmış, hiç not yazmadan.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'side',
        label: L('Tell them who really leaves the mess', 'Dağınıklığı aslında kimin yaptığını söyle'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('You were right, and now half the floor is cold to you. The guilty party is the head of sales.', 'Haklıydın ama artık katın yarısı sana soğuk. Suçlu, satış müdürü çıktı.');
        },
        tone: 'bad',
      },
      {
        id: 'out',
        label: L('Stay out of it', 'Hiç karışma'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('The war lasted three weeks and ended when someone bought a dishwasher. You cleaned around it.', 'Savaş üç hafta sürdü, biri bulaşık makinesi alınca bitti. Sen etrafını temizledin.');
        },
      },
    ],
  },
  {
    id: 'base.job_cleaner_robot',
    category: 'work',
    minAge: 22,
    weight: 14,
    maxPerLife: 1,
    when: jobUp('cleaner'),
    title: L('Management wants to replace half your crew with robot floor cleaners.', 'Yönetim ekibinin yarısının yerine robot süpürge almak istiyor.'),
    text: L('The salesman is very excited. The robot is called "Sparky" and gets stuck on doormats.', 'Satıcı çok heyecanlı. Robotun adı "Pırıl" ve paspaslara takılıp kalıyor.'),
    choices: [
      {
        id: 'trial',
        label: L('Ask for a one-month trial, side by side', 'Bir aylık yan yana deneme iste'),
        resolve: (c) => {
          c.h.stat('smarts', 1);
          c.h.stat('happiness', 4);
          return c.t('Sparky cleaned the lobby beautifully and nothing else. They bought one robot and kept the whole crew.', 'Pırıl lobiyi pırıl pırıl yaptı, başka hiçbir yeri değil. Tek robot alındı, ekip olduğu gibi kaldı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'accept',
        label: L('Go along with it', 'Kabul et'),
        resolve: (c) => {
          c.h.stat('happiness', -5);
          return c.t('Two people you hired lost their jobs. Sparky fell down the stairs in week three.', 'İşe senin aldığın iki kişi işini kaybetti. Pırıl üçüncü haftada merdivenden yuvarlandı.');
        },
        tone: 'bad',
      },
      {
        id: 'retrain',
        label: L('Put your people in charge of the robots', 'Robotların başına kendi ekibini koy'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('Your crew now has a robot each and a new title. They named them after old managers.', 'Ekibinde artık herkesin bir robotu ve yeni bir unvanı var. Robotlara eski müdürlerin adını koydular.');
        },
      },
    ],
  },

  // ================================================================ courier
  {
    id: 'base.job_courier_no_address',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: job('courier'),
    title: L('The address on the parcel does not exist.', 'Paketin üstündeki adres diye bir yer yok.'),
    text: L('Number 47. The street ends at 45. Beyond 45 is a field with a cow in it.', 'Numara 47. Sokak 45\'te bitiyor. 45\'in ötesi tarla, tarlada bir inek var.'),
    choices: [
      {
        id: 'ask',
        label: L('Knock on 45 and ask', '45\'in kapısını çal, sor'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Number 47 is the old lady\'s shed. She has been expecting her seeds for a week and gave you a jar of jam.', '47 numara, yaşlı teyzenin bahçedeki kulübesiymiş. Tohumlarını bir haftadır bekliyormuş, sana bir kavanoz reçel verdi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'back',
        label: L('Mark it "address not found"', '"Adres bulunamadı" diye işaretle'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Back to the depot it went. The customer left a one-star review about the cow.', 'Paket depoya geri döndü. Müşteri inek hakkında tek yıldızlı bir yorum yazdı.');
        },
      },
      {
        id: 'cow',
        label: L('Leave it by the cow', 'İneğin yanına bırak'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('The cow ate part of the box. Your supervisor has asked for a photo, and a word.', 'İnek kolinin bir kısmını yedi. Amirin bir fotoğraf ve iki çift laf istiyor.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_courier_bonus_rush',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: job('courier'),
    title: L('Twenty drops before noon and the app pays a bonus.', 'Öğlene kadar yirmi teslimat yaparsan uygulama prim veriyor.'),
    text: L('You are at fourteen. It is 11:20. The next six addresses are on six different hills.', 'On dördüncüdesin. Saat 11.20. Sonraki altı adres altı ayrı yokuşun başında.'),
    choices: [
      {
        id: 'run',
        label: L('Go for it', 'Bas git'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('health', -1);
            c.h.stat('happiness', 5);
            return c.t(`Twenty at 11:58. The bonus was ${cash(c, 80)} and your legs have filed a complaint.`, `Saat 11.58'de yirmi tamam. Prim ${cash(c, 80)}, bacakların ise şikâyetçi.`);
          }
          c.h.stat('health', -2);
          return c.t('Nineteen at 12:01. You sat on a kerb and looked at the sky for a while.', 'Saat 12.01\'de on dokuz. Bir kaldırıma oturup bir süre gökyüzüne baktın.');
        },
        tone: 'good',
      },
      {
        id: 'steady',
        label: L('Keep your normal pace', 'Normal temponla devam et'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('No bonus, no sweat. A customer offered you a glass of water and you actually had time to drink it.', 'Ne prim var ne ter. Bir müşteri su ikram etti, içmeye vaktin bile oldu.');
        },
      },
      {
        id: 'doors',
        label: L('Leave the parcels at doors without knocking', 'Kapı çalmadan paketleri bırak'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('You made the bonus, then lost it: two parcels went missing and the app took it back.', 'Primi aldın, sonra kaybettin: iki paket kayboldu ve uygulama primi geri aldı.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_courier_peak',
    category: 'work',
    minAge: 22,
    weight: 14,
    maxPerLife: 1,
    when: jobUp('courier'),
    title: L('Peak season, and half your couriers called in sick.', 'Yoğun sezon ve kuryelerinin yarısı hasta olduğunu bildirdi.'),
    text: L('Two thousand parcels on the depot floor. The phone will not stop ringing.', 'Depoda iki bin koli. Telefon susmuyor.'),
    choices: [
      {
        id: 'drive',
        label: L('Take a van out yourself', 'Bir minibüsü kendin al, çık'),
        resolve: (c) => {
          c.h.stat('health', -2);
          c.h.stat('happiness', 5);
          return c.t('You did a full route for the first time in years. The drivers saw it, and the sick list got shorter the next day.', 'Yıllardır yapmadığın bir dağıtım turunu baştan sona yaptın. Kuryeler bunu gördü, ertesi gün hasta listesi kısaldı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'prioritise',
        label: L('Send the urgent ones and delay the rest', 'Acilleri gönder, gerisini ertele'),
        resolve: (c) => {
          c.h.stat('smarts', 1);
          return c.t('The medicines and documents went out. Two hundred people waited an extra day for shoes and survived.', 'İlaçlar ve evraklar çıktı. İki yüz kişi ayakkabısını bir gün geç aldı ve hayatta kaldı.');
        },
      },
      {
        id: 'push',
        label: L('Double the routes of those still in', 'Kalanların güzergâhını ikiye katla'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('By Thursday, the ones who were not sick were sick. Head office asked what happened.', 'Perşembeye kadar hasta olmayanlar da hasta oldu. Merkez ne olduğunu sordu.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ hairdresser
  {
    id: 'base.job_hairdresser_too_short',
    category: 'work',
    minAge: 16,
    weight: 14,
    maxPerLife: 1,
    when: job('hairdresser'),
    title: L('"Just a little off the ends," she said. You have taken off six centimetres.', '"Sadece uçlarından," dedi. Sen altı santim aldın.'),
    text: L('She has not looked up from her phone yet. The mirror is waiting.', 'Henüz telefonundan başını kaldırmadı. Ayna bekliyor.'),
    choices: [
      {
        id: 'tell',
        label: L('Tell her before she sees it', 'O görmeden söyle'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('You offered the cut for free and styled it like you meant it. She said she had wanted a change anyway, maybe.', 'Kesimi ücretsiz yaptın ve bilerek yapmışsın gibi şekil verdin. Zaten bir değişiklik istiyordum, belki, dedi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'sell',
        label: L('Call it "the new look" with total confidence', 'Tam bir özgüvenle "yeni stil" de'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 4);
            return c.t('She loved it. She came back with two friends who wanted "the new look".', 'Bayıldı. İki arkadaşıyla geri geldi, onlar da "yeni stil" istiyor.');
          }
          c.h.stat('happiness', -4);
          return c.t('She looked at the mirror for a very long time, paid, and has not been back.', 'Aynaya çok uzun süre baktı, ödedi ve bir daha gelmedi.');
        },
      },
      {
        id: 'blame',
        label: L('Blame the new scissors', 'Suçu yeni makasa at'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('Nobody believed the scissors did it. The salon owner put a sign up: "Measure twice."', 'Makasın yaptığına kimse inanmadı. Salon sahibi duvara bir not astı: "İki kere ölç."');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_hairdresser_rival',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: jobUp('hairdresser'),
    title: L('Your best stylist wants to open her own salon across the street.', 'En iyi kuaförün karşı kaldırımda kendi salonunu açmak istiyor.'),
    text: L('You taught her everything, including how to talk to the clients who will now follow her.', 'Ona her şeyi sen öğrettin, artık onun peşinden gidecek müşterilerle nasıl konuşulacağını da.'),
    choices: [
      {
        id: 'partner',
        label: L('Offer her a share of your salon instead', 'Onun yerine salonundan pay öner'),
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 6);
            return c.t('She said yes. The salon has two names on the door now and twice the bookings.', 'Kabul etti. Kapıda artık iki isim var, randevular da iki katı.') + promo(c);
          }
          c.h.stat('happiness', -2);
          return c.t('She thanked you and opened across the street anyway. She still waves every morning.', 'Teşekkür etti ve yine de karşıda açtı. Her sabah hâlâ el sallıyor.');
        },
        tone: 'good',
      },
      {
        id: 'bless',
        label: L('Give her your blessing and a pair of scissors', 'Hayır duanı ve bir makas ver'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('You lost a few clients and gained a friend across the street who sends you every colour job.', 'Birkaç müşteri kaybettin, karşıda bütün boya işlerini sana yollayan bir dost kazandın.');
        },
      },
      {
        id: 'war',
        label: L('Start a price war', 'Fiyat savaşı başlat'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t(`Both salons lost money for a year. You lost ${cash(c, -600)} and a good night\'s sleep.`, `İki salon da bir yıl zarar etti. Sen ${cash(c, -600)} ve rahat uykunu kaybettin.`);
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ florist
  {
    id: 'base.job_florist_sorry',
    category: 'work',
    minAge: 16,
    weight: 14,
    maxPerLife: 1,
    when: job('florist'),
    title: L('A man wants the cheapest bouquet that says "I am very, very sorry".', 'Bir adam "Çok ama çok özür dilerim" diyen en ucuz buketi istiyor.'),
    text: L('He will not say what he did. His budget suggests it was not small.', 'Ne yaptığını söylemiyor. Bütçesine bakılırsa küçük bir şey değil.'),
    choices: [
      {
        id: 'craft',
        label: L('Make something lovely out of the leftovers', 'Artan çiçeklerden güzel bir şey yap'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('He came back a week later, forgiven, and ordered the biggest bouquet in the shop for no reason at all.', 'Bir hafta sonra affedilmiş olarak geri geldi ve hiçbir sebep yokken dükkânın en büyük buketini sipariş etti.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'upsell',
        label: L('Tell him "sorry" starts at roses', '"Özür" gülle başlar, de'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t(`He paid for roses, sighing. The shop made ${cash(c, 30)} extra. You will never know if it worked.`, `İç çekerek gül aldı. Dükkân ${cash(c, 30)} fazladan kazandı. İşe yarayıp yaramadığını hiç öğrenemeyeceksin.`);
        },
      },
      {
        id: 'card',
        label: L('Ask what he did, for the card', 'Kart için ne yaptığını sor'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('He told you. You wish he had not. The card said "Sorry about the boat".', 'Anlattı. Keşke anlatmasaydı. Kartta "Tekne için özür dilerim" yazıyordu.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_florist_hotel_contract',
    category: 'work',
    minAge: 22,
    weight: 14,
    maxPerLife: 1,
    when: jobUp('florist'),
    title: L('A hotel wants you to do its lobby flowers every week, all year.', 'Bir otel lobisinin çiçeklerini yıl boyunca her hafta senin yapmanı istiyor.'),
    text: L('Steady work and a big name on your list. Their price barely covers the stems.', 'Düzenli iş ve listende büyük bir isim. Ama verdikleri fiyat saplarını ancak karşılıyor.'),
    choices: [
      {
        id: 'haggle',
        label: L('Counter with a fair price', 'Hakkını veren bir fiyatla karşılık ver'),
        resolve: (c) => {
          if (c.rng.chance(0.55)) {
            c.h.stat('happiness', 6);
            return c.t(`They agreed. The contract is worth ${cash(c, 1200)} this year, and three wedding couples found you through the lobby.`, `Kabul ettiler. Sözleşme bu yıl ${cash(c, 1200)} getirdi; lobiyi görüp üç düğün çifti de seni buldu.`) + promo(c);
          }
          c.h.stat('happiness', -2);
          return c.t('They went with a cheaper shop. The lobby has plastic orchids now. You walk past it with dignity.', 'Daha ucuz bir dükkânla anlaştılar. Lobide artık plastik orkide var. Önünden onurla geçiyorsun.');
        },
        tone: 'good',
      },
      {
        id: 'take',
        label: L('Take it for the name', 'İsim için kabul et'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          c.h.stat('health', -1);
          return c.t('Every Monday at six, for almost nothing. The photos look wonderful on your wall.', 'Her pazartesi sabah altıda, neredeyse bedavaya. Duvardaki fotoğraflar ise harika görünüyor.');
        },
      },
      {
        id: 'decline',
        label: L('Politely decline', 'Kibarca reddet'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('Your Mondays stayed yours. The hotel called again in spring with a better offer.', 'Pazartesilerin sana kaldı. Otel baharda daha iyi bir teklifle yeniden aradı.');
        },
      },
    ],
  },

  // ================================================================ hotel
  {
    id: 'base.job_hotel_room_304',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: job('hotel'),
    title: L('The guest in room 304 has called the front desk eleven times tonight.', '304 numaralı odadaki misafir bu gece resepsiyonu on bir kez aradı.'),
    text: L('The pillow is too soft. Then too hard. Now the minibar is "humming at him".', 'Yastık çok yumuşak. Sonra çok sert. Şimdi de minibar "ona doğru vızıldıyormuş".'),
    choices: [
      {
        id: 'visit',
        label: L('Go up with tea and a spare pillow', 'Çay ve yedek yastıkla yukarı çık'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('He was alone and could not sleep before a big surgery. You talked for ten minutes. He did not call again.', 'Büyük bir ameliyattan önce yalnızmış ve uyuyamıyormuş. On dakika konuştunuz. Bir daha aramadı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'unplug',
        label: L('Send someone to unplug the minibar', 'Minibarın fişini çekmesi için birini gönder'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('The humming stopped. Call twelve was about the curtains.', 'Vızıltı kesildi. On ikinci arama perdelerle ilgiliydi.');
        },
      },
      {
        id: 'ignore',
        label: L('Let the phone ring', 'Telefon çalsın dursun'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('He came down in his dressing gown at 3am and gave a speech in the lobby. The night manager was not amused.', 'Gece üçte sabahlıkla aşağı inip lobide nutuk attı. Gece müdürü hiç hoş karşılamadı.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_hotel_parrot',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: job('hotel'),
    title: L('A guest checked out and left behind a parrot.', 'Bir misafir çıkış yaptı ve geride bir papağan bıraktı.'),
    text: L('The parrot says "room service" in a perfect imitation of your manager.', 'Papağan "oda servisi" diyor, hem de müdürünün sesini tıpatıp taklit ederek.'),
    choices: [
      {
        id: 'track',
        label: L('Track the guest down', 'Misafirin izini sür'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('He was at the airport, frantic. The hotel sent the parrot by taxi and he sent the staff a huge box of sweets.', 'Havalimanındaymış, perişan. Otel papağanı taksiyle gönderdi, adam da personele kocaman bir kutu tatlı yolladı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'keep',
        label: L('Keep him at the front desk for now', 'Şimdilik resepsiyonda tut'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('For three days the parrot greeted every guest. Reviews mentioned him by name. The owner collected him, sadly.', 'Üç gün boyunca papağan her misafiri karşıladı. Yorumlarda adı geçti. Sonunda sahibi geldi aldı, ne yazık ki.');
        },
      },
      {
        id: 'lost',
        label: L('Put him in lost property', 'Kayıp eşya odasına koy'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('He shouted "room service" all night through the wall. Nobody on the ground floor slept.', 'Bütün gece duvarın arkasından "oda servisi" diye bağırdı. Zemin katta kimse uyuyamadı.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_hotel_overbooked',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: jobUp('hotel'),
    title: L('The hotel is overbooked by twelve rooms on the busiest night of the year.', 'Yılın en yoğun gecesinde otel on iki oda fazla satılmış.'),
    text: L('Twelve tired families with suitcases are about to walk through the door.', 'Valizli, yorgun on iki aile kapıdan girmek üzere.'),
    choices: [
      {
        id: 'partner',
        label: L('Call the hotel down the road and pay for upgrades there', 'Yoldaki oteli ara, oradaki iyi odaları sen öde'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Every family got a better room than they booked, plus a taxi. The owner grumbled at the bill, then praised you at the meeting.', 'Her aile ayırttığından daha iyi bir oda ve bir taksi aldı. Patron faturaya söylendi, sonra toplantıda seni övdü.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'suites',
        label: L('Open the staff rooms and the conference suite', 'Personel odalarını ve toplantı salonunu aç'),
        resolve: (c) => {
          c.h.stat('health', -1);
          c.h.stat('smarts', 1);
          return c.t('Camp beds in the conference room and a lot of free breakfasts. Nobody was left outside.', 'Toplantı salonunda portatif yataklar ve bolca ikram kahvaltı. Kimse dışarıda kalmadı.');
        },
      },
      {
        id: 'firstcome',
        label: L('First come, first served', 'İlk gelen alır'),
        resolve: (c) => {
          c.h.stat('happiness', -5);
          return c.t('The last twelve families heard "sorry" at midnight. The reviews lasted much longer than the night.', 'Son gelen on iki aile gece yarısı "üzgünüz" duydu. Yorumlar o geceden çok daha uzun sürdü.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ zookeeper
  {
    id: 'base.job_zoo_tortoise',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: job('zookeeper'),
    title: L('The old tortoise has stopped eating.', 'Yaşlı kaplumbağa yemek yemeyi bıraktı.'),
    text: L('He is older than the zoo. Schoolchildren write him letters. He has not touched a leaf in four days.', 'Hayvanat bahçesinden yaşlı. Okul çocukları ona mektup yazıyor. Dört gündür bir yaprağa bile dokunmadı.'),
    choices: [
      {
        id: 'sit',
        label: L('Sit with him and hand-feed him', 'Yanına otur, elinle besle'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('On the sixth day he ate a strawberry from your hand. The vet says he just wanted company.', 'Altıncı gün elinden bir çilek yedi. Veteriner sadece arkadaşlık istediğini söylüyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'vet',
        label: L('Call the specialist vet', 'Uzman veterineri çağır'),
        resolve: (c) => {
          c.h.stat('smarts', 1);
          return c.t('A cold night had slowed him down. A heat lamp fixed it. The children wrote to thank the lamp.', 'Soğuk bir gece onu yavaşlatmış. Bir ısıtıcı lamba sorunu çözdü. Çocuklar lambaya teşekkür mektubu yazdı.');
        },
      },
      {
        id: 'wait',
        label: L('Give it a few more days', 'Birkaç gün daha bekle'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('He started eating again, but the head keeper asked why nobody had told him. You did not have a good answer.', 'Sonunda yemeye başladı ama baş bakıcı neden kimsenin haber vermediğini sordu. İyi bir cevabın yoktu.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_zoo_enclosure',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: jobUp('zookeeper', 3),
    title: L('The zoo can afford one new enclosure: lions, or a frog nobody has heard of.', 'Bahçenin tek bir yeni alana parası var: aslanlar ya da kimsenin duymadığı bir kurbağa.'),
    text: L('The lions would sell tickets. The frog is nearly extinct, and you could save it.', 'Aslanlar bilet sattırır. Kurbağa ise neredeyse tükenmek üzere ve onu sen kurtarabilirsin.'),
    choices: [
      {
        id: 'frog',
        label: L('The frog', 'Kurbağa'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('Three hundred tadpoles in the first spring. A newspaper called it "the zoo\'s quiet triumph". Ticket sales did not move.', 'İlk baharda üç yüz iribaş. Bir gazete buna "hayvanat bahçesinin sessiz zaferi" dedi. Bilet satışları kımıldamadı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'lions',
        label: L('The lions', 'Aslanlar'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('Queues at the gate all summer and a budget for next year. The frog file is still on your desk.', 'Bütün yaz kapıda kuyruk ve gelecek yıl için bütçe. Kurbağa dosyası hâlâ masanda duruyor.');
        },
      },
      {
        id: 'both',
        label: L('Try to do both on half the money', 'Yarı parayla ikisini birden dene'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('The lions got a smaller home than they deserved and the frogs got a fish tank. Nobody was happy, least of all you.', 'Aslanlar hak ettiğinden küçük bir alan aldı, kurbağalar da bir akvaryum. Kimse mutlu olmadı, en çok da sen.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ gym trainer
  {
    id: 'base.job_trainer_ego_lift',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: job('trainer'),
    title: L('A member is lifting far too heavy and waving away your help.', 'Bir üye çok fazla ağırlık kaldırıyor ve yardımını elinin tersiyle itiyor.'),
    text: L('His back makes a shape backs should not make. He is filming himself.', 'Sırtı, sırtların almaması gereken bir şekil alıyor. Kendini videoya çekiyor.'),
    choices: [
      {
        id: 'spot',
        label: L('Stand by and spot him anyway', 'Yine de yanında durup destek ol'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('You caught the bar on the fourth rep. He went quiet, then booked ten sessions with you.', 'Dördüncü tekrarda barı yakaladın. Adam sustu, sonra seninle on seans ayırttı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'talk',
        label: L('Explain, kindly, what a slipped disc feels like', 'Fıtığın nasıl bir şey olduğunu kibarca anlat'),
        resolve: (c) => {
          c.h.stat('smarts', 1);
          return c.t('He dropped the weight by a third. He still films himself, but now with good form.', 'Ağırlığı üçte bir azalttı. Hâlâ kendini çekiyor, ama artık doğru formla.');
        },
      },
      {
        id: 'leave',
        label: L('It is his back', 'Onun sırtı, onun bileceği iş'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('He was off for two months. The owner asked why the trainer on the floor did nothing.', 'İki ay spor yapamadı. Salon sahibi o sırada salondaki antrenörün neden hiçbir şey yapmadığını sordu.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_trainer_cheap_gym',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: jobUp('trainer'),
    title: L('A cheap chain gym opened across the road at half your price.', 'Karşı kaldırımda senin fiyatının yarısına bir zincir spor salonu açıldı.'),
    text: L('Shiny machines, loud music, no trainers. Your members are peeking in on their way home.', 'Parlak aletler, yüksek müzik, antrenör yok. Üyelerin eve dönerken içeri göz atıyor.'),
    choices: [
      {
        id: 'community',
        label: L('Lean into what they cannot do: people', 'Onların yapamadığına yüklen: insan'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('Saturday group runs, birthdays on the whiteboard, a trainer who knows your knee. Most members stayed.', 'Cumartesi grup koşuları, tahtada doğum günleri, dizini bilen bir antrenör. Üyelerin çoğu kaldı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'cut',
        label: L('Cut your prices to match', 'Fiyatlarını onlara eşitle'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t(`The members stayed and the margin left. You are ${cash(c, -500)} down this year.`, `Üyeler kaldı, kâr gitti. Bu yıl ${cash(c, -500)} zarardasın.`);
        },
      },
      {
        id: 'mock',
        label: L('Put up a sign mocking them', 'Onlarla dalga geçen bir afiş as'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('They put up a bigger, funnier sign. The whole street took their side.', 'Onlar daha büyük ve daha komik bir afiş astı. Bütün sokak onların tarafını tuttu.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ tour guide
  {
    id: 'base.job_tour_corrected',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: job('tour_guide'),
    title: L('A tourist corrects your history in front of the group, and he is right.', 'Bir turist grubun önünde tarih bilgini düzeltiyor ve haklı.'),
    text: L('You have told that story four hundred times. The date was wrong all four hundred.', 'O hikâyeyi dört yüz kez anlattın. Tarih dört yüzünde de yanlışmış.'),
    choices: [
      {
        id: 'thank',
        label: L('Thank him and ask him to tell the rest', 'Teşekkür et, gerisini ona anlattır'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          c.h.stat('smarts', 1);
          return c.t('He was a retired history teacher, thrilled. The group loved it. You fixed the date that night.', 'Emekli bir tarih öğretmeniymiş, çok sevindi. Grup bayıldı. O akşam tarihi düzelttin.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'joke',
        label: L('Say you were testing them', 'Onları sınadığını söyle'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Half the group laughed. The other half spent the rest of the tour checking everything you said.', 'Grubun yarısı güldü. Diğer yarısı turun geri kalanında söylediğin her şeyi kontrol etti.');
        },
      },
      {
        id: 'argue',
        label: L('Insist on your date', 'Kendi tarihinde ısrar et'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('He showed the group the plaque on the wall. The date was on it. Your tips were very small.', 'Gruba duvardaki tabelayı gösterdi. Tarih üstünde yazıyordu. Bahşişler çok küçüktü.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_tour_cruise',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: jobUp('tour_guide'),
    title: L('A cruise ship docks in an hour and wants six guided groups. You have four guides.', 'Bir saat sonra yanaşacak kruvaziyer altı rehberli grup istiyor. Senin dört rehberin var.'),
    text: L('It is the biggest booking of your season. Two guides short.', 'Sezonun en büyük işi. İki rehber eksik.'),
    choices: [
      {
        id: 'lead',
        label: L('Lead a group yourself and call in a retired guide', 'Bir grubu kendin al, emekli bir rehberi çağır'),
        resolve: (c) => {
          c.h.stat('health', -1);
          c.h.stat('happiness', 5);
          return c.t(`Six groups, one sore throat. The cruise line paid ${cash(c, 900)} and booked you for the whole season.`, `Altı grup, bir kısık boğaz. Kruvaziyer şirketi ${cash(c, 900)} ödedi ve bütün sezon için seninle anlaştı.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'four',
        label: L('Make four big groups', 'Dört büyük grup yap'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Fifty people per guide. The ones at the back heard nothing and enjoyed the ice cream.', 'Rehber başına elli kişi. Arkadakiler hiçbir şey duymadı ama dondurmanın tadını çıkardı.');
        },
      },
      {
        id: 'cousin',
        label: L('Send your cousin, who "knows the city"', '"Şehri iyi bilen" kuzenini gönder'),
        resolve: (c) => {
          if (c.rng.chance(0.4)) return c.t('Your cousin was a natural. You may have accidentally recruited a guide.', 'Kuzenin doğuştan rehbermiş. Farkında olmadan bir rehber kazanmış olabilirsin.');
          c.h.stat('happiness', -4);
          return c.t('Your cousin took forty tourists to his favourite kebab shop and called it history. The cruise line complained.', 'Kuzenin kırk turisti en sevdiği kebapçıya götürdü ve buna tarih dedi. Kruvaziyer şirketi şikâyet etti.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ çaycı (TR)
  {
    id: 'base.job_cayci_feud',
    category: 'work',
    minAge: 16,
    weight: 14,
    maxPerLife: 1,
    when: trJob('cayci'),
    title: L('Two people in accounts are not speaking, and both want their tea first.', 'Muhasebedeki iki kişi küs ve ikisi de çayını ötekinden önce istiyor.'),
    text: L('Their desks face each other. Your tray has two glasses on it.', 'Masaları karşı karşıya. Tepsinde iki bardak var.'),
    choices: [
      {
        id: 'same',
        label: L('Put both glasses down at the exact same moment', 'İki bardağı aynı anda bırak'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('They both noticed, and both nearly smiled. By Friday they were sharing a simit.', 'İkisi de fark etti, ikisi de neredeyse gülümsedi. Cumaya simit bölüşüyorlardı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'senior',
        label: L('Serve the senior one first, as is proper', 'Usule göre önce kıdemliye ver'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('The junior one now takes his tea from the machine downstairs, out of principle.', 'Küçük olan artık prensip gereği çayını alt kattaki makineden alıyor.');
        },
      },
      {
        id: 'gossip',
        label: L('Find out what the fight is about', 'Kavganın neden çıktığını öğren'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('It was about a parking space. Now both of them think you took the other\'s side.', 'Mesele bir park yeriymiş. Şimdi ikisi de seni ötekinin tarafında sanıyor.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_cayci_coffee_shop',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: trJobUp('cayci'),
    title: L('A shiny new coffee shop opened down the street, and the young crowd is drifting there.', 'Sokağın başına parlak bir kahve dükkânı açıldı ve gençler oraya kayıyor.'),
    text: L('They sell a cold coffee for the price of ten of your teas. Your old men are unimpressed. Your takings are down.', 'On çay parasına soğuk kahve satıyorlar. Senin amcalar hiç etkilenmedi ama kasa düştü.'),
    choices: [
      {
        id: 'wifi',
        label: L('Add Wi-Fi, a few plugs and a backgammon league', 'İnternet, priz ve tavla turnuvası ekle'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('Students now study at your tables between rounds of backgammon with the retirees. Tea sales doubled.', 'Öğrenciler artık emeklilerle tavla arasında senin masalarında ders çalışıyor. Çay satışı ikiye katlandı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'same',
        label: L('Change nothing: tea is tea', 'Hiçbir şeyi değiştirme: çay çaydır'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('The young ones went, the old ones stayed. It is quieter now, and the tea is still excellent.', 'Gençler gitti, yaşlılar kaldı. Ortalık daha sessiz, çay hâlâ mükemmel.');
        },
      },
      {
        id: 'copy',
        label: L('Start selling iced lattes', 'Buzlu latte satmaya başla'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t(`The machine cost ${cash(c, -700)}. Your regulars asked if you were feeling all right.`, `Makine ${cash(c, -700)} tuttu. Müdavimlerin iyi olup olmadığını sordu.`);
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ simitçi (TR)
  {
    id: 'base.job_simitci_tab',
    category: 'work',
    minAge: 16,
    weight: 14,
    maxPerLife: 1,
    when: trJob('simitci'),
    title: L('A regular has bought his simit on credit every morning for three months.', 'Bir müdavim üç aydır her sabah simidini veresiye alıyor.'),
    text: L('The notebook page has his name at the top and no blank lines left.', 'Defterde sayfanın başında onun adı var ve boş satır kalmadı.'),
    choices: [
      {
        id: 'forgive',
        label: L('Tear out the page', 'Sayfayı yırt'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('He had lost his job and was ashamed to say. Months later he came back in a suit and bought your whole tray.', 'İşini kaybetmiş, söylemeye utanıyormuş. Aylar sonra takım elbiseyle geldi ve tablanın hepsini aldı.');
        },
        tone: 'good',
      },
      {
        id: 'ask',
        label: L('Ask him gently, away from the others', 'Başkalarının yanında değil, usulca sor'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t(`He paid ${cash(c, 30)} on the spot and the rest in instalments. He still says good morning.`, `Hemen ${cash(c, 30)} ödedi, kalanı taksitle. Hâlâ günaydın diyor.`);
        },
      },
      {
        id: 'loud',
        label: L('Read the total out loud at the bus stop', 'Toplamı durakta yüksek sesle oku'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('He paid, red-faced, and never came back. The whole stop looked at you differently after that.', 'Kıpkırmızı olup ödedi ve bir daha gelmedi. Bütün durak o günden sonra sana başka gözle baktı.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_simitci_school_order',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: trJobUp('simitci', 3),
    title: L('The school canteen wants three hundred simits a day, at a discount.', 'Okul kantini günde üç yüz simit istiyor, ama indirimli.'),
    text: L('Steady money all year. It means a second shift at four in the morning.', 'Bütün yıl düzenli para. Bu da sabah dörtte ikinci bir vardiya demek.'),
    choices: [
      {
        id: 'take',
        label: L('Take it and hire an apprentice', 'Al ve bir çırak tut'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t(`The contract brought in ${cash(c, 1500)} this year. Half the neighbourhood's kids now grow up on your simit.`, `Sözleşme bu yıl ${cash(c, 1500)} getirdi. Mahallenin yarısının çocukları artık senin simidinle büyüyor.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'price',
        label: L('Ask for a better price', 'Daha iyi bir fiyat iste'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 3);
            return c.t('The principal agreed, on the condition that the sesame stays generous.', 'Müdür kabul etti, bir şartla: susam bol olacak.');
          }
          c.h.stat('happiness', -2);
          return c.t('The canteen went with the factory bakery. The children say their simit tastes "of cardboard".', 'Kantin fabrika fırınıyla anlaştı. Çocuklar simitlerin "karton tadında" olduğunu söylüyor.');
        },
      },
      {
        id: 'no',
        label: L('Turn it down and keep your mornings', 'Reddet, sabahların senin kalsın'),
        resolve: (c) => {
          c.h.stat('health', 1);
          return c.t('You kept your hours and your sleep. Every time you pass the school, you wonder.', 'Saatlerin de uykun da sana kaldı. Okulun önünden her geçtiğinde aklına geliyor.');
        },
      },
    ],
  },

  // ================================================================ kapıcı (TR)
  {
    id: 'base.job_kapici_meeting',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: trJob('kapici'),
    title: L('At the residents\' meeting, everyone wants you to say who leaves rubbish out at night.', 'Apartman toplantısında herkes geceleri kapıya çöp bırakanı senin söylemeni istiyor.'),
    text: L('You know exactly who it is. It is the meeting\'s chairman.', 'Kim olduğunu çok iyi biliyorsun. Toplantının başkanı.'),
    choices: [
      {
        id: 'general',
        label: L('Say "let us all be more careful" and look at nobody', '"Hepimiz biraz daha dikkat edelim" de, kimseye bakma'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('The chairman got the message. The rubbish stopped. At bayram he slipped you a larger envelope than usual.', 'Başkan mesajı aldı. Çöpler kesildi. Bayramda sana her zamankinden kalın bir zarf tutuşturdu.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'name',
        label: L('Name him', 'Adını söyle'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('The room went silent. Half the building thanks you on the stairs; the other half takes the lift.', 'Salon buz kesti. Apartmanın yarısı merdivende teşekkür ediyor, öbür yarısı asansöre biniyor.');
        },
        tone: 'bad',
      },
      {
        id: 'bin',
        label: L('Suggest a bigger bin by the door', 'Kapının yanına büyük bir çöp kovası öner'),
        resolve: (c) => {
          c.h.stat('smarts', 1);
          return c.t('The bin was approved after forty minutes of debate about its colour.', 'Kova, rengi üzerine kırk dakikalık bir tartışmanın ardından kabul edildi.');
        },
      },
    ],
  },
  {
    id: 'base.job_kapici_lift',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: trJobUp('kapici'),
    title: L('The building is split down the middle over replacing the lift.', 'Site, asansörün yenilenmesi yüzünden ikiye bölündü.'),
    text: L('The top floors want a new one. The ground floor says "we never use it". You are in charge of the money.', 'Üst katlar yenisini istiyor. Zemin kat "biz hiç binmiyoruz" diyor. Para senin elinde.'),
    choices: [
      {
        id: 'fair',
        label: L('Split the cost by floor', 'Masrafı kata göre paylaştır'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          c.h.stat('smarts', 1);
          return c.t('A neat table, a calm meeting, a new lift by spring. The old auntie on the eighth floor kissed your cheek.', 'Düzgün bir tablo, sakin bir toplantı, bahara yeni asansör. Sekizinci kattaki teyze yanağından öptü.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'repair',
        label: L('Just repair the old one again', 'Eskisini bir kez daha tamir ettir'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('It works. It makes a new noise now, somewhere between a cough and a song.', 'Çalışıyor. Artık öksürükle şarkı arası yeni bir ses çıkarıyor.');
        },
      },
      {
        id: 'vote',
        label: L('Let them vote, and stay out of it', 'Oylamaya bırak, sen karışma'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('The vote ended in a tie, a shouting match and a lawyer\'s letter. Everyone blames you somehow.', 'Oylama berabere, bağırış çağırış ve bir avukat mektubuyla bitti. Herkes bir şekilde seni suçluyor.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ pazarcı (TR)
  {
    id: 'base.job_pazarci_neighbour',
    category: 'work',
    minAge: 16,
    weight: 14,
    maxPerLife: 1,
    when: trJob('pazarci'),
    title: L('The stall next to yours is selling the same tomatoes for less, and shouting about it.', 'Yan tezgâh aynı domatesi daha ucuza satıyor ve bunu avaz avaz bağırıyor.'),
    text: L('"Bal gibi domates!" he yells, pointing at you with his eyes.', '"Bal gibi domates!" diye bağırıyor, gözüyle de seni işaret ediyor.'),
    choices: [
      {
        id: 'shout',
        label: L('Out-shout him, with poetry', 'Şiirle onu bastır'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('"Gel abla gel, domates değil gül!" The crowd laughed and came to your side. You sold out by noon.', '"Gel abla gel, domates değil gül!" Kalabalık güldü ve senin tarafa geçti. Öğlene tezgâh boşaldı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'cheaper',
        label: L('Drop your price below his', 'Fiyatı onunkinin altına çek'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('He dropped his too. By closing time you were both nearly giving tomatoes away, and both exhausted.', 'O da düşürdü. Kapanışta ikiniz de domatesi neredeyse bedava veriyordunuz ve ikiniz de bitmiştiniz.');
        },
        tone: 'bad',
      },
      {
        id: 'tea',
        label: L('Send him a tea and agree on a price', 'Ona bir çay yolla, fiyatta anlaşın'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('Over tea you agreed: same price, he does tomatoes, you do peppers. The market is calmer for it.', 'Çay üstüne anlaştınız: fiyat aynı, o domates, sen biber. Pazar biraz sakinleşti.');
        },
      },
    ],
  },
  {
    id: 'base.job_pazarci_market_moved',
    category: 'work',
    minAge: 30,
    weight: 14,
    maxPerLife: 1,
    when: trJobUp('pazarci'),
    title: L('The council wants to turn the market square into a car park.', 'Belediye pazar yerini otoparka çevirmek istiyor.'),
    text: L('Two hundred stallholders are looking at you to do something.', 'İki yüz pazarcı bir şey yapman için sana bakıyor.'),
    choices: [
      {
        id: 'petition',
        label: L('Gather the neighbourhood\'s signatures', 'Mahallenin imzasını topla'),
        resolve: (c) => {
          if (c.rng.chance(0.55)) {
            c.h.stat('happiness', 7);
            return c.t('Eleven thousand signatures, mostly from aunties. The council "postponed" the plan, which everyone knows means never.', 'On bir bin imza, çoğu teyzelerden. Belediye planı "erteledi"; herkes bunun bir daha açılmayacak demek olduğunu biliyor.');
          }
          c.h.stat('happiness', -3);
          return c.t('The car park went ahead. The market moved two streets over and lost a third of its customers.', 'Otopark yapıldı. Pazar iki sokak öteye taşındı ve müşterisinin üçte birini kaybetti.');
        },
        tone: 'good',
      },
      {
        id: 'deal',
        label: L('Negotiate a covered market somewhere else', 'Başka bir yerde kapalı pazar için pazarlık et'),
        resolve: (c) => {
          c.h.stat('smarts', 1);
          c.h.stat('happiness', 2);
          return c.t('The new spot has a roof and no mud. The old-timers complain it has no soul either.', 'Yeni yerin çatısı var, çamuru yok. Eskiler ruhunun da olmadığından yakınıyor.');
        },
      },
      {
        id: 'wait',
        label: L('Wait and see', 'Bekle, görelim'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('By the time you acted, the plans were signed. The stallholders have stopped saying hello.', 'Sen harekete geçene kadar planlar imzalanmıştı. Pazarcılar artık selam vermiyor.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ döner (TR)
  {
    id: 'base.job_doner_late_night',
    category: 'work',
    minAge: 16,
    weight: 14,
    maxPerLife: 1,
    when: trJob('doner'),
    title: L('Three in the morning: a noisy group wants "everything, extra" and is short of money.', 'Gece üç: gürültülü bir grup "her şeyden bol" istiyor ve paraları eksik.'),
    text: L('They are singing. One of them is trying to pay with a bus card.', 'Şarkı söylüyorlar. Biri ulaşım kartıyla ödemeye çalışıyor.'),
    choices: [
      {
        id: 'half',
        label: L('Make what their money covers, generously', 'Paraları kadar yap, ama eli bol tut'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('They came back sober the next day, paid the difference and brought their whole office for lunch.', 'Ertesi gün ayık kafayla geri gelip farkı ödediler ve öğlen bütün ofisi getirdiler.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'strict',
        label: L('No money, no döner', 'Para yoksa döner de yok'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('They went to the place across the street, still singing. The song was about you.', 'Karşıdaki yere gittiler, hâlâ şarkı söyleyerek. Şarkı senin hakkındaydı.');
        },
      },
      {
        id: 'free',
        label: L('Give them all they want', 'Ne istiyorlarsa ver'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t(`They ate ${cash(c, -40)} worth and promised to come back. You will not see them again.`, `${cash(c, -40)} tutarında yediler ve tekrar geleceklerine söz verdiler. Bir daha göremeyeceksin.`);
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_doner_rival',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: trJobUp('doner'),
    title: L('A second döner shop has opened on the opposite pavement.', 'Tam karşı kaldırıma ikinci bir dönerci açıldı.'),
    text: L('Neon sign, a "two for one" banner, and a spit almost as tall as yours.', 'Neon tabela, "bir alana bir bedava" afişi ve neredeyse seninki kadar uzun bir şiş.'),
    choices: [
      {
        id: 'quality',
        label: L('Better meat, same price', 'Daha iyi et, aynı fiyat'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('Six months later the neon sign went dark. The street still argues about whose döner was better, but at your counter.', 'Altı ay sonra neon tabela söndü. Sokak hâlâ kimin dönerinin daha iyi olduğunu tartışıyor, ama senin tezgâhında.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'visit',
        label: L('Go over and taste theirs', 'Karşıya geç, onlarınkinin tadına bak'),
        resolve: (c) => {
          c.h.stat('smarts', 1);
          return c.t('Not bad, honestly. You came back and changed your sauce. The owner across nodded at you the next day.', 'Fena değil, açıkçası. Döndün ve sosunu değiştirdin. Karşının sahibi ertesi gün sana başıyla selam verdi.');
        },
      },
      {
        id: 'two',
        label: L('Do "three for one"', '"Bir alana iki bedava" yap'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t(`The queue was huge and you lost ${cash(c, -400)} in a month. Both shops are tired now.`, `Kuyruk kocamandı ve bir ayda ${cash(c, -400)} zarar ettin. Artık iki dükkân da yorgun.`);
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ dolmuş (TR)
  {
    id: 'base.job_dolmus_musait',
    category: 'work',
    minAge: 21,
    weight: 14,
    maxPerLife: 1,
    when: trJob('dolmus'),
    title: L('"Anywhere convenient!" calls a passenger. There is nowhere convenient.', '"Müsait bir yerde!" diyor bir yolcu. Müsait yer yok.'),
    text: L('Buses on the left, a traffic warden on the right, and a horn concert behind you.', 'Solda otobüs, sağda trafik polisi, arkada korna konseri.'),
    choices: [
      {
        id: 'next',
        label: L('Drop her at the next corner', 'Bir sonraki köşede indir'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('She grumbled about the extra fifty metres and then left a sesame bun on your dashboard.', 'Fazladan elli metreye söylendi, sonra torpidonun üstüne bir poğaça bıraktı.');
        },
        tone: 'good',
      },
      {
        id: 'stop',
        label: L('Stop right here, just for a second', 'Tam burada, bir saniyeliğine dur'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) return c.t('A perfect two-second stop. The whole dolmuş applauded silently.', 'Kusursuz bir iki saniyelik duruş. Bütün dolmuş sessizce alkışladı.');
          c.h.stat('happiness', -3);
          return c.t(`The warden saw. The ticket was ${cash(c, -60)}. The passenger said "God bless" and walked away.`, `Polis gördü. Ceza ${cash(c, -60)}. Yolcu "Allah razı olsun" deyip yürüdü gitti.`);
        },
        tone: 'bad',
      },
      {
        id: 'loop',
        label: L('Go round the block', 'Bir tur at, öyle bırak'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('She got off at her door. The other twelve passengers were late and told you about it.', 'Kapısının önünde indi. Diğer on iki yolcu geç kaldı ve bunu sana anlattı.');
        },
      },
    ],
  },
  {
    id: 'base.job_dolmus_new_bus',
    category: 'work',
    minAge: 30,
    weight: 14,
    maxPerLife: 1,
    when: trJobUp('dolmus'),
    title: L('The council is putting a new bus line on your dolmuş route.', 'Belediye senin dolmuş hattına yeni bir otobüs seferi koyuyor.'),
    text: L('Cheaper, air-conditioned, every ten minutes. The drivers want you to fight it.', 'Daha ucuz, klimalı, on dakikada bir. Şoförler buna karşı durmanı istiyor.'),
    choices: [
      {
        id: 'night',
        label: L('Shift the dolmuşes to the night and the back streets', 'Dolmuşları geceye ve ara sokaklara kaydır'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          c.h.stat('smarts', 1);
          return c.t('The buses stop at eleven; you do not. The night shift became the best-paying shift on the route.', 'Otobüsler on birde bitiyor, sen bitmiyorsun. Gece seferi hattın en çok kazandıran vardiyası oldu.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'protest',
        label: L('Line the dolmuşes up outside the council', 'Dolmuşları belediyenin önüne diz'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('You made the evening news and lost a day\'s takings. The bus line opened anyway, a week late.', 'Akşam haberlerine çıktınız ve bir günlük kazancı kaybettiniz. Otobüs hattı yine de açıldı, bir hafta gecikmeyle.');
        },
        tone: 'bad',
      },
      {
        id: 'cheaper',
        label: L('Lower the fare a little', 'Ücreti biraz indir'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Passengers stayed, margins thinned. The drivers grumble, but the seats are full.', 'Yolcu kaldı, kazanç inceldi. Şoförler söyleniyor ama koltuklar dolu.');
        },
      },
    ],
  },

  // ================================================================ postal
  {
    id: 'base.job_postal_blue_door',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: job('postal'),
    title: L('A letter is addressed only to "Grandma, the house with the blue door".', 'Bir mektubun üstünde sadece "Babaanne, mavi kapılı ev" yazıyor.'),
    text: L('A child\'s handwriting and a stamp stuck on upside down. Your district has a lot of blue doors.', 'Çocuk el yazısı ve ters yapıştırılmış bir pul. Senin bölgende bir sürü mavi kapı var.'),
    choices: [
      {
        id: 'search',
        label: L('Knock on blue doors on your round', 'Dağıtım boyunca mavi kapıları çal'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('The seventh blue door. She cried, and so did you, a little. The local paper ran the story.', 'Yedinci mavi kapı. Kadın ağladı, sen de biraz. Yerel gazete haberini yaptı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'dead',
        label: L('Send it to the undeliverable office', 'Teslim edilemeyenler bölümüne gönder'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('It went into a sack with a thousand others. You thought about it on every round for a month.', 'Binlercesiyle birlikte bir çuvala girdi. Bir ay boyunca her turda aklına geldi.');
        },
        tone: 'bad',
      },
      {
        id: 'ask',
        label: L('Ask the shopkeepers on the street', 'Sokaktaki esnafa sor'),
        resolve: (c) => {
          c.h.stat('smarts', 1);
          return c.t('The grocer knew straight away: "Her grandson visits on Sundays." Delivered by lunch.', 'Bakkal hemen bildi: "Torunu pazarları gelir." Öğlene teslim edildi.');
        },
      },
    ],
  },
  {
    id: 'base.job_postal_parcel_mountain',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: jobUp('postal'),
    title: (c) => c.t('The week before the holidays, and the parcels have reached the ceiling.', inTr(c) ? 'Bayram öncesi haftası ve koliler tavana dayandı.' : 'Yılbaşından önceki hafta ve koliler tavana dayandı.'),
    text: L('The sorting room has run out of floor. Your staff are eating lunch standing on boxes.', 'Ayıklama odasında yer kalmadı. Çalışanların öğle yemeğini kolilerin üstünde ayakta yiyor.'),
    choices: [
      {
        id: 'sunday',
        label: L('Open on Sunday with paid overtime and food', 'Pazar günü aç; fazla mesai ödenir, yemek senden'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('Pizza, music and a cleared floor by midnight. Your staff still talk about "that Sunday".', 'Pizza, müzik ve gece yarısına tertemiz bir oda. Çalışanların hâlâ "o pazar"ı anlatıyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'request',
        label: L('Ask the region for extra hands', 'Bölgeden ek eleman iste'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Three temporary workers arrived on Thursday. One of them was excellent; the other two were enthusiastic.', 'Perşembe üç geçici eleman geldi. Biri mükemmeldi, diğer ikisi hevesliydi.');
        },
      },
      {
        id: 'later',
        label: L('Stamp them "delayed due to high volume"', '"Yoğunluk nedeniyle gecikmeli" damgası bas'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('Gifts arrived after the holiday. The complaints arrived before it.', inTr(c) ? 'Hediyeler bayramdan sonra geldi. Şikâyetler bayramdan önce.' : 'Hediyeler yılbaşından sonra geldi. Şikâyetler yılbaşından önce.');
        },
        tone: 'bad',
      },
    ],
  },

  // ================================================================ bus driver
  {
    id: 'base.job_bus_sofa',
    category: 'work',
    minAge: 21,
    weight: 14,
    maxPerLife: 1,
    when: job('bus_driver'),
    title: L('A student is trying to bring a full-size sofa onto your bus.', 'Bir öğrenci otobüsüne kocaman bir kanepe sokmaya çalışıyor.'),
    text: L('He has a friend on the other end and a very hopeful face.', 'Kanepenin öbür ucunda bir arkadaşı ve yüzünde çok umutlu bir ifade var.'),
    choices: [
      {
        id: 'no',
        label: L('Explain kindly that it will not fit', 'Sığmayacağını kibarca anlat'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('You told him about a van rental near the next stop. He waved the whole length of the street.', 'Bir sonraki durağın yanındaki kamyonet kiralayan yeri tarif ettin. Sokak boyunca el salladı.');
        },
        tone: 'good',
      },
      {
        id: 'try',
        label: L('Let them try, it is a quiet hour', 'Denesinler, sakin bir saat'),
        resolve: (c) => {
          if (c.rng.chance(0.4)) {
            c.h.stat('happiness', 5);
            return c.t('It fit, somehow. Two pensioners sat on it for the ride and declared it very comfortable.', 'Bir şekilde sığdı. İki emekli yol boyunca üstüne oturdu ve çok rahat olduğunu ilan etti.');
          }
          c.h.stat('happiness', -3);
          return c.t('The sofa got stuck in the door for twelve minutes. Your whole route ran late. Someone filmed it.', 'Kanepe on iki dakika kapıda sıkışıp kaldı. Bütün hat gecikti. Biri videoya çekti.');
        },
      },
      {
        id: 'drive',
        label: L('Close the doors and drive on', 'Kapıları kapat, yoluna devam et'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('In your mirror: two boys and a sofa, getting smaller. You felt a little bad all afternoon.', 'Aynada iki genç ve bir kanepe, giderek küçülüyor. Bütün öğleden sonra içinde bir burukluk kaldı.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_bus_chicken',
    category: 'work',
    minAge: 21,
    weight: 14,
    maxPerLife: 1,
    when: job('bus_driver'),
    title: L('Someone has left a live chicken in a box on the back seat.', 'Biri arka koltukta kutunun içinde canlı bir tavuk unutmuş.'),
    text: L('End of the line. The chicken is looking at you with great dignity.', 'Hattın son durağı. Tavuk sana büyük bir vakarla bakıyor.'),
    choices: [
      {
        id: 'office',
        label: L('Take it to lost property at the depot', 'Garajdaki kayıp eşyaya götür'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('A man came for it the next morning, very relieved. He brought you a dozen eggs, which felt complicated.', 'Ertesi sabah bir adam gelip büyük bir rahatlamayla aldı. Sana bir düzine yumurta getirdi; bu biraz karışık hissettirdi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'keep',
        label: L('Keep it on the dashboard until the owner rings', 'Sahibi arayana kadar ön tarafta tut'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('For two days the chicken rode your route. Passengers greeted it. The depot manager pretended not to see.', 'İki gün boyunca tavuk senin hattında yolculuk etti. Yolcular onu selamladı. Garaj müdürü görmezden geldi.');
        },
      },
      {
        id: 'release',
        label: L('Let it go in the park', 'Parka bırak'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('The owner called an hour later. You spent your break chasing a chicken around a fountain.', 'Sahibi bir saat sonra aradı. Molanı bir havuzun etrafında tavuk kovalayarak geçirdin.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_bus_timetable',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: jobUp('bus_driver'),
    title: L('The new timetable gives your drivers four minutes for a stretch that takes eleven.', 'Yeni sefer çizelgesi on bir dakikalık yol için şoförlere dört dakika veriyor.'),
    text: L('Somebody planned it on a map, at night, without traffic. Your drivers are already late on paper.', 'Biri bunu gece, haritada, trafiksiz planlamış. Şoförlerin kâğıt üstünde şimdiden gecikmiş.'),
    choices: [
      {
        id: 'ride',
        label: L('Invite the planner to ride the route with you', 'Planlamacıyı hattı seninle gezmeye davet et'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('Forty minutes in traffic did what forty emails could not. The timetable was fixed within the week.', 'Trafikteki kırk dakika, kırk e-postanın yapamadığını yaptı. Çizelge bir hafta içinde düzeltildi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'complain',
        label: L('Write a formal complaint', 'Resmî bir şikâyet yaz'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('The complaint was "taken into consideration". The drivers keep running late and you keep signing the reports.', 'Şikâyet "değerlendirmeye alındı". Şoförler gecikmeye, sen de raporları imzalamaya devam ediyorsun.');
        },
      },
      {
        id: 'push',
        label: L('Tell the drivers to make it work', 'Şoförlere "bir yolunu bulun" de'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('They skipped two stops to keep time. The passengers at those stops have written to the newspaper.', 'Saate yetişmek için iki durağı atladılar. O duraklardaki yolcular gazeteye yazdı.');
        },
        tone: 'bad',
      },
    ],
  },
];
