import type { Ctx, EventDef } from '../types';
import { inTr, trHome } from './events-flavour';
import { L, cash, fire, onAny, promo } from './career-helpers';

// Job-specific events, group C: office, public service, tech, law and the campus jobs.
// Two per job (three for engineer and lawyer): one for anyone in the job, one for the upper half of the ladder.
// Each fires at most once per life: repetition was the top complaint.

/** The player works in this job and has climbed to at least this rung (0 = the first). */
const upper =
  (id: string, level = 2) =>
  (c: Ctx) =>
    onAny(id)(c) && c.p.jobLevel >= level;

/** The shared shape of a job event: work, adult, weight 14, once per life. */
const job = (id: string, when: (c: Ctx) => boolean, title: EventDef['title'], text: EventDef['text'], choices: EventDef['choices']): EventDef => ({
  id,
  category: 'work',
  minAge: 18,
  weight: 14,
  maxPerLife: 1,
  when,
  title,
  text,
  choices,
});

export const jobEventsC: EventDef[] = [
  // ================================================================ designer
  job(
    'base.job_designer_handoff',
    onAny('designer'),
    L('The developers built your design. It looks nothing like your design.', 'Yazılımcılar tasarımını hayata geçirdi. Tasarımına hiç benzemiyor.'),
    L('The buttons are a different blue, the spacing is a rumour, and the font is "close enough".', 'Butonlar başka bir mavi, boşluklar kulaktan dolma, yazı tipi de "aşağı yukarı aynı".'),
    [
      {
        id: 'sit',
        label: L('Sit with them and fix it pixel by pixel', 'Yanlarına otur, piksel piksel düzeltin'),
        resolve: (c) => {
          c.h.stat('smarts', 2);
          c.h.stat('happiness', 3);
          return c.t('Two afternoons, a lot of tea, and now the developers ask for your opinion before they build anything.', 'İki öğleden sonra, bolca çay; artık yazılımcılar bir şey yapmadan önce senin fikrini soruyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'tickets',
        label: L('File thirty-seven tickets', 'Otuz yedi kayıt aç'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Nine got fixed. The rest sit in a column called "Later", which everyone knows means never.', 'Dokuzu düzeldi. Gerisi "Sonra" diye bir sütunda bekliyor; herkes biliyor ki o sütunun adı aslında "Hiçbir zaman".');
        },
      },
      {
        id: 'let',
        label: L('Let it go. It works.', 'Boş ver, çalışıyor ya'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('It ships. Every time you open the app, the wrong blue looks at you.', 'Yayına çıktı. Uygulamayı her açtığında o yanlış mavi sana bakıyor.');
        },
      },
    ],
  ),
  job(
    'base.job_designer_rebrand',
    upper('designer'),
    L('You are pitching the rebrand to the board. The CEO\'s nephew made his own version.', 'Kurumsal kimliği yönetim kuruluna sunuyorsun. Genel müdürün yeğeni de kendi versiyonunu yapmış.'),
    L('His logo is a lion wearing sunglasses. It is on the second slide, right after yours.', 'Onun logosu güneş gözlüklü bir aslan. Senin sunumundan hemen sonra, ikinci slaytta.'),
    [
      {
        id: 'story',
        label: L('Tell the story behind every choice', 'Her tercihin arkasındaki hikâyeyi anlat'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('By the end, even the nephew was nodding. The lion is now on the office mugs, which is a fair peace.', 'Sonunda yeğen bile başını sallıyordu. Aslan şimdi ofis kupalarında; adil bir barış.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'merge',
        label: L('Offer to "blend" the two ideas', 'İki fikri "harmanlamayı" öner'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('The new logo has your typeface and a very small lion. Nobody hates it. Nobody loves it either.', 'Yeni logoda senin yazı tipin ve çok küçük bir aslan var. Kimse nefret etmiyor. Kimse bayılmıyor da.');
        },
      },
      {
        id: 'mock',
        label: L('Make a joke about the lion', 'Aslanla dalga geç'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('The board laughed. The CEO did not. Your next three projects were "small internal things".', 'Yönetim kurulu güldü. Genel müdür gülmedi. Sonraki üç projen "küçük şirket içi işler" oldu.');
        },
      },
    ],
  ),

  // ================================================================ engineer
  job(
    'base.job_engineer_legacy',
    onAny('engineer'),
    L('The code you inherited has a comment: "Do not touch. Nobody knows why this works."', 'Devraldığın kodda bir yorum var: "Dokunma. Neden çalıştığını kimse bilmiyor."'),
    L('You have been asked to add a feature right in the middle of it.', 'Senden tam da onun ortasına yeni bir özellik eklemen isteniyor.'),
    [
      {
        id: 'tests',
        label: L('Write tests around it before you touch anything', 'Dokunmadan önce etrafına test yaz'),
        resolve: (c) => {
          c.h.stat('smarts', 3);
          return c.t('A slow week, then you finally understood it. You added a new comment: "Now we know."', 'Yavaş bir hafta, ama sonunda anladın. Altına yeni bir yorum ekledin: "Artık biliyoruz."') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'rewrite',
        label: L('Rewrite it from scratch', 'Sıfırdan yeniden yaz'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 5);
            return c.t('Cleaner, faster, and it still works. You walked around the office like a person who has tamed a dragon.', 'Daha temiz, daha hızlı ve hâlâ çalışıyor. Ofiste ejderha evcilleştirmiş biri gibi dolaştın.');
          }
          c.h.stat('happiness', -5);
          return c.t('It turned out the weird part handled leap years. Every customer born on 29 February got a very strange email.', 'Meğer o tuhaf kısım artık yılları hallediyormuş. 29 Şubat doğumlu bütün müşterilere çok garip bir e-posta gitti.');
        },
      },
      {
        id: 'wrap',
        label: L('Bolt the feature on the side', 'Özelliği yanına iliştir'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('It works. You added your own comment above it: "Do not touch."', 'Çalışıyor. Üstüne kendi yorumunu ekledin: "Dokunma."');
        },
      },
    ],
  ),
  job(
    'base.job_engineer_friday',
    onAny('engineer'),
    L('Product needs the feature "by Friday". It is Thursday afternoon.', 'Ürün ekibi özelliği "cumaya kadar" istiyor. Bugün perşembe, saat öğleden sonra.'),
    L('The estimate you gave was three weeks. Someone rounded it to "soon".', 'Senin tahminin üç haftaydı. Biri onu "yakında" diye yuvarlamış.'),
    [
      {
        id: 'cut',
        label: L('Ship a smaller version that actually works', 'Gerçekten çalışan küçük bir sürüm çıkar'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('Half the feature, zero bugs. Product grumbled, then quietly told the client it was "phase one".', 'Özelliğin yarısı, sıfır hata. Ürün ekibi söylendi, sonra müşteriye sessizce "birinci aşama" dedi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'night',
        label: L('Pull an all-nighter', 'Sabaha kadar otur'),
        resolve: (c) => {
          c.h.stat('health', -3);
          c.h.stat('happiness', -1);
          return c.t('It shipped at 9:58 on Friday. On Monday you found out the client will not look at it until next month.', 'Cuma 9.58\'de yayına çıktı. Pazartesi öğrendin ki müşteri ona ancak gelecek ay bakacakmış.');
        },
      },
      {
        id: 'no',
        label: L('Say no, with a date you can keep', 'Hayır de, tutabileceğin bir tarih ver'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('An awkward meeting, then a new date in the calendar. Your manager wrote "realistic" in your review. You are still deciding if that is a compliment.', 'Gergin bir toplantı, ardından takvime yeni bir tarih. Müdürün değerlendirmene "gerçekçi" yazdı. İltifat mı, hâlâ karar veremedin.');
        },
      },
    ],
  ),
  job(
    'base.job_engineer_rewrite_call',
    upper('engineer'),
    L('You must decide: rewrite the whole platform, or keep patching it for another year.', 'Karar senin: bütün altyapıyı baştan mı yazacaksınız, yoksa bir yıl daha yama mı yapacaksınız?'),
    L('The team wants a fresh start. Finance wants nothing to change. Both are looking at you.', 'Ekip temiz bir sayfa istiyor. Finans hiçbir şeyin değişmemesini. İkisi de sana bakıyor.'),
    [
      {
        id: 'slow',
        label: L('Replace it piece by piece', 'Parça parça değiştir'),
        resolve: (c) => {
          c.h.stat('smarts', 2);
          c.h.stat('happiness', 3);
          return c.t('No big launch, no big disaster. A year later the old system was simply gone, and nobody noticed when.', 'Büyük bir lansman yok, büyük bir felaket de yok. Bir yıl sonra eski sistem sessizce yok olmuştu; kimse ne zaman olduğunu fark etmedi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'big',
        label: L('Go for the big rewrite', 'Büyük yeniden yazıma gir'),
        resolve: (c) => {
          if (c.rng.chance(0.4)) {
            c.h.stat('happiness', 7);
            return c.t('Eight hard months, and it is beautiful. People who joined later will never know how bad it was.', 'Sekiz zor ay, ama ortaya güzel bir şey çıktı. Sonradan gelenler eskiden ne kadar kötü olduğunu hiç bilmeyecek.');
          }
          c.h.stat('happiness', -6);
          c.h.stat('health', -2);
          return c.t('Eighteen months in, you are running two systems and both are on fire.', 'On sekizinci aydasınız; iki sistemi birden yürütüyorsunuz ve ikisi de alev alev.');
        },
      },
      {
        id: 'patch',
        label: L('Patch it one more year', 'Bir yıl daha yamayla idare et'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('Finance is happy. Two of your best engineers left for places with newer problems.', 'Finans mutlu. En iyi iki mühendisin daha yeni sorunları olan yerlere gitti.');
        },
      },
    ],
  ),

  // ================================================================ accountant
  job(
    'base.job_accountant_penny',
    onAny('accountant'),
    L('The books are out by exactly one cent.', 'Hesaplar tam bir kuruş tutmuyor.'),
    L('Thousands of lines, millions in turnover, and one stubborn cent that refuses to be found.', 'Binlerce satır, milyonlarca ciro ve bulunmamakta direnen inatçı bir kuruş.'),
    [
      {
        id: 'hunt',
        label: L('Hunt it down, however long it takes', 'Ne kadar sürerse sürsün bul'),
        resolve: (c) => {
          c.h.stat('smarts', 2);
          c.h.stat('happiness', 3);
          return c.t('At 11 p.m. you found it: a rounding error that, once fixed, uncovered a much bigger one. Your manager called you "the bloodhound".', 'Gece on birde buldun: düzeltince arkasından çok daha büyüğü çıkan bir yuvarlama hatası. Müdürün sana "tazı" demeye başladı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'book',
        label: L('Book it to "rounding differences"', '"Kuruş farkı" hesabına at'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Perfectly legal and done in a minute. The cent still visits you some nights.', 'Tamamen kurallara uygun ve bir dakikada bitti. O kuruş bazı geceler hâlâ rüyana giriyor.');
        },
      },
      {
        id: 'own',
        label: L('Pay the cent yourself', 'Kuruşu cebinden koy'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('The auditor found the coin taped inside the file and asked to have a word with you.', 'Denetçi dosyanın içine bantlanmış bozuk parayı buldu ve seninle "bir konuşmak" istedi.');
        },
      },
    ],
  ),
  job(
    'base.job_accountant_happier_numbers',
    upper('accountant'),
    L('The CEO wants this year\'s numbers to "look a bit happier" before the bank meeting.', 'Genel müdür, banka toplantısından önce bu yılın rakamlarının "biraz daha güler yüzlü" görünmesini istiyor.'),
    L('He says "creative" twice and "between us" three times.', 'İki kez "yaratıcı", üç kez de "aramızda kalsın" diyor.'),
    [
      {
        id: 'honest',
        label: L('Present the real numbers, but tell a good story', 'Gerçek rakamları sun, ama iyi anlat'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          c.h.stat('smarts', 1);
          return c.t('You led with the cash flow and a clear plan. The bank liked the honesty more than the CEO expected.', 'Nakit akışıyla ve net bir planla açtın. Banka bu dürüstlüğü genel müdürün beklediğinden çok sevdi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'refuse',
        label: L('Refuse, in writing', 'Yazılı olarak reddet'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('He dropped the idea and stopped inviting you to lunch. Your signature is still worth something, which is the point.', 'Fikirden vazgeçti, seni öğle yemeklerine çağırmayı da bıraktı. İmzan hâlâ bir şey ifade ediyor; asıl mesele de bu.');
        },
      },
      {
        id: 'cook',
        label: L('Make the numbers smile', 'Rakamları güldür'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', -3);
            return c.t('The loan came through. Every audit since makes your stomach turn.', 'Kredi çıktı. O günden beri her denetimde miden kasılıyor.');
          }
          fire(c);
          return c.t('The bank\'s analyst found it in an afternoon. The CEO told everyone it was your idea.', 'Bankanın analisti bir öğleden sonrada buldu. Genel müdür herkese bunun senin fikrin olduğunu söyledi.');
        },
        tone: 'bad',
      },
    ],
  ),

  // ================================================================ lawyer
  job(
    'base.job_lawyer_document_dump',
    onAny('lawyer'),
    L('Two days before the deadline, the other side sends you four thousand pages.', 'Süre dolmadan iki gün önce karşı taraf sana dört bin sayfa belge gönderdi.'),
    L('Somewhere in there is the one page they hope you will not find.', 'Bir yerlerde, bulmamanı umdukları o tek sayfa var.'),
    [
      {
        id: 'read',
        label: L('Read every page yourself', 'Her sayfayı kendin oku'),
        resolve: (c) => {
          c.h.stat('health', -2);
          c.h.stat('smarts', 2);
          return c.t('Page 3,412, a footnote. You read it out in court, slowly. The judge raised an eyebrow at the other side.', 'Üç bin dört yüz on ikinci sayfa, bir dipnot. Duruşmada yavaş yavaş okudun. Hâkim karşı tarafa kaşını kaldırdı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'team',
        label: L('Split it across the interns', 'Stajyerlere paylaştır'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('They found most of what mattered and a pizza receipt that did not. A decent result.', 'Önemli olanın çoğunu buldular, bir de hiçbir işe yaramayan bir pizza fişini. Fena sonuç değil.');
        },
      },
      {
        id: 'extend',
        label: L('Ask the court for more time', 'Mahkemeden ek süre iste'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Granted, grudgingly. Your client asked why justice needed another month. You did not have a short answer.', 'İsteksizce verildi. Müvekkilin adaletin neden bir ay daha beklediğini sordu. Kısa bir cevabın yoktu.');
        },
      },
    ],
  ),
  job(
    'base.job_lawyer_olive_oil',
    onAny('lawyer'),
    L('A client wants to pay your fee in twelve tins of olive oil.', 'Bir müvekkil ücretini on iki teneke zeytinyağıyla ödemek istiyor.'),
    L('He swears it is the best oil in the region and that cash is "complicated" this year.', 'Yemin ediyor, bölgenin en iyi yağıymış; bu yıl nakit işleri de "biraz karışıkmış".'),
    [
      {
        id: 'oil',
        label: L('Take the oil', 'Yağı al'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('It really is the best oil you have ever tasted. Your whole family is supplied until spring.', 'Gerçekten de hayatında tattığın en iyi zeytinyağı. Bütün aile bahara kadar yağ derdi çekmeyecek.');
        },
        tone: 'good',
      },
      {
        id: 'half',
        label: L('Half oil, half money', 'Yarısı yağ, yarısı para'),
        resolve: (c) => {
          const amt = cash(c, 600);
          c.h.stat('happiness', 2);
          return c.t(`Six tins and ${amt}, paid in instalments. Fair, and very fragrant.`, `Altı teneke ve taksit taksit ${amt}. Adil ve çok güzel kokulu.`);
        },
      },
      {
        id: 'money',
        label: L('Insist on money', 'Para diye ısrar et'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('He paid, eventually, and told the whole village you are a hard person to deal with.', 'Sonunda ödedi, ama bütün köye seninle iş yapmanın zor olduğunu anlattı.');
        },
      },
    ],
  ),
  job(
    'base.job_lawyer_partner_friend',
    upper('lawyer'),
    L('The firm\'s biggest client wants you to sue an old friend of yours.', 'Büronun en büyük müvekkili, eski bir arkadaşına dava açmanı istiyor.'),
    L('The case is solid. The friend lent you their car for your wedding.', 'Dava sağlam. O arkadaş da düğününde sana arabasını vermişti.'),
    [
      {
        id: 'recuse',
        label: L('Hand the case to another partner', 'Davayı başka bir ortağa devret'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('The client grumbled, then accepted. Your friend never knew how close it came.', 'Müvekkil söylendi, sonra kabul etti. Arkadaşın işin ne kadar yaklaştığını hiç bilmedi.');
        },
        tone: 'good',
      },
      {
        id: 'take',
        label: L('Take it and do it properly', 'Davayı al ve hakkını ver'),
        resolve: (c) => {
          const amt = cash(c, 4000);
          c.h.stat('happiness', -4);
          return c.t(`You won, and the firm paid you a ${amt} bonus. Your friend crossed the street when they saw you.`, `Kazandın, büro sana ${amt} prim verdi. Arkadaşın seni görünce karşı kaldırıma geçti.`) + promo(c);
        },
      },
      {
        id: 'settle',
        label: L('Push both sides to settle', 'İki tarafı uzlaşmaya zorla'),
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 4);
            return c.t('A deal over tea in a neutral office. Nobody loved it, and everybody signed.', 'Tarafsız bir ofiste çay eşliğinde bir anlaşma. Kimse bayılmadı, ama herkes imzaladı.');
          }
          c.h.stat('happiness', -3);
          return c.t('Both sides decided you were working for the other one.', 'İki taraf da senin öbür taraf için çalıştığına karar verdi.');
        },
      },
    ],
  ),

  // ================================================================ journalist
  job(
    'base.job_journalist_cut',
    onAny('journalist'),
    L('Your editor cut your two-thousand-word piece to three hundred and added a cat photo.', 'Editörün iki bin kelimelik haberini üç yüze indirdi ve yanına bir kedi fotoğrafı koydu.'),
    L('Three months of interviews. The cat is not even from the story.', 'Üç aylık röportaj. Kedi haberle ilgili bile değil.'),
    [
      {
        id: 'long',
        label: L('Publish the full version on your own', 'Tam halini kendin yayımla'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('The long version found its readers, slowly. A bigger outlet emailed to ask what else you are working on.', 'Uzun versiyon okurunu yavaş yavaş buldu. Daha büyük bir yayın organı başka neler üzerinde çalıştığını sormak için e-posta attı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'fight',
        label: L('Argue for every paragraph', 'Her paragraf için kavga et'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('You won back six hundred words. The cat stayed.', 'Altı yüz kelimeyi geri aldın. Kedi kaldı.');
        },
      },
      {
        id: 'shrug',
        label: L('Let it run', 'Bırak öyle çıksın'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('It was your most-read story of the year. Everyone commented on the cat.', 'Yılın en çok okunan haberin oldu. Herkes kediye yorum yaptı.');
        },
      },
    ],
  ),
  job(
    'base.job_journalist_advertiser',
    upper('journalist'),
    L('Your biggest advertiser calls: pull the story, or they pull their ads.', 'En büyük reklamveren aradı: ya haberi çekersin ya da onlar reklamlarını çeker.'),
    L('The story is true. The ads pay a fifth of the salaries.', 'Haber doğru. Reklamlar da maaşların beşte birini karşılıyor.'),
    [
      {
        id: 'run',
        label: L('Run it', 'Haberi yayımla'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 6);
            return c.t('The ads went. Subscriptions came, more than you dared hope. The newsroom bought you a cake.', 'Reklamlar gitti. Abonelikler geldi, umduğundan da fazla. Haber merkezi sana pasta aldı.');
          }
          c.h.stat('happiness', -3);
          return c.t('The ads went, and the budget shrank. You did not regret it, but you did have to cut the travel budget.', 'Reklamlar gitti, bütçe küçüldü. Pişman değilsin, ama yol masraflarını kesmek zorunda kaldın.');
        },
        tone: 'good',
      },
      {
        id: 'hold',
        label: L('Hold it while you check every line again', 'Her satırı yeniden kontrol ederken beklet'),
        resolve: (c) => {
          c.h.stat('smarts', 1);
          return c.t('Two weeks later it ran, bulletproof. The advertiser grumbled but stayed; they had no case left.', 'İki hafta sonra çıktı, kurşun geçirmez haliyle. Reklamveren söylendi ama kaldı; ellerinde koz kalmamıştı.');
        },
      },
      {
        id: 'pull',
        label: L('Pull it', 'Haberi çek'),
        resolve: (c) => {
          c.h.stat('happiness', -6);
          return c.t('The money stayed. The reporter who wrote it resigned, and said why on the way out.', 'Para kaldı. Haberi yazan muhabir istifa etti ve giderken nedenini de söyledi.');
        },
      },
    ],
  ),

  // ================================================================ realtor
  job(
    'base.job_realtor_hovering_sellers',
    onAny('realtor'),
    L('The sellers insist on being home for every viewing, and they follow the buyers around.', 'Satıcılar her gösterimde evde olmakta ısrar ediyor ve alıcıların peşinden dolaşıyor.'),
    L('The husband explains the boiler. The wife explains the husband.', 'Kocası kombiyi anlatıyor. Karısı da kocasını.'),
    [
      {
        id: 'coffee',
        label: L('Take the sellers out for coffee during viewings', 'Gösterim sırasında satıcıları kahveye çıkar'),
        resolve: (c) => {
          const amt = cash(c, 900);
          c.h.stat('happiness', 3);
          return c.t(`Three coffees later the flat sold. Your commission was ${amt}, minus the pastries.`, `Üç kahve sonra daire satıldı. Komisyonun ${amt}, poğaçalar hariç.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'rules',
        label: L('Ask them politely to stay in the kitchen', 'Kibarca mutfakta beklemelerini rica et'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('They stayed in the kitchen and talked very loudly about how much they love the house.', 'Mutfakta kaldılar ve evi ne kadar sevdiklerini çok yüksek sesle konuştular.');
        },
      },
      {
        id: 'drop',
        label: L('Drop the listing', 'İlanı bırak'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Another agent took it and sold it in a week. You heard they locked the sellers out.', 'Başka bir emlakçı aldı, bir haftada sattı. Duyduğuna göre satıcıları kapının dışında bırakmış.');
        },
      },
    ],
  ),
  job(
    'base.job_realtor_star_leaves',
    upper('realtor'),
    L('Your star agent wants to leave and take her listings with her.', 'Yıldız danışmanın ayrılmak ve portföyünü de yanında götürmek istiyor.'),
    L('She brought in a third of last year\'s sales. She also says the office coffee is a disgrace.', 'Geçen yılki satışların üçte birini o getirdi. Ofisteki kahvenin de rezalet olduğunu söylüyor.'),
    [
      {
        id: 'partner',
        label: L('Offer her a share of the office', 'Ofise ortak et'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('She stayed, and her first act as partner was a proper coffee machine. Sales went up. So did morale.', 'Kaldı; ortak olarak ilk icraatı düzgün bir kahve makinesi oldu. Satışlar arttı, moraller de.');
        },
        tone: 'good',
      },
      {
        id: 'bless',
        label: L('Let her go with your blessing', 'Gönül rızasıyla uğurla'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('She opened a rival office two streets away and still sends you the buyers she cannot handle.', 'İki sokak öteye rakip bir ofis açtı, ama yetişemediği alıcıları hâlâ sana yolluyor.');
        },
      },
      {
        id: 'contract',
        label: L('Wave her contract at her', 'Sözleşmesini yüzüne tut'),
        resolve: (c) => {
          const amt = cash(c, -1500);
          c.h.stat('happiness', -4);
          return c.t(`The lawyers cost you ${amt}. She left anyway, and so did two others.`, `Avukat masrafı ${amt} tuttu. O yine gitti, iki kişi de onunla birlikte.`);
        },
      },
    ],
  ),

  // ================================================================ architect
  job(
    'base.job_architect_mirrored_stairs',
    onAny('architect'),
    L('The builder built your staircase the wrong way round.', 'Müteahhit merdiveni ters yönde yapmış.'),
    L('It now arrives upstairs facing a wall. The builder says it "has character".', 'Şimdi yukarı kata çıkınca bir duvarla burun buruna geliyorsun. Müteahhit "karakterli oldu" diyor.'),
    [
      {
        id: 'redo',
        label: L('Make them tear it out and rebuild', 'Söktür, yeniden yaptır'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('Three weeks lost, one staircase saved. The client noticed only that it was right, which is the job.', 'Üç hafta kayıp, bir merdiven kurtuldu. Müşteri sadece doğru olduğunu fark etti; işin özü de bu zaten.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'adapt',
        label: L('Redesign the landing around it', 'Sahanlığı ona göre yeniden çiz'),
        resolve: (c) => {
          c.h.stat('smarts', 2);
          return c.t('You put a window where the wall was. Visitors now stop on the stairs to look at the view. It does have character.', 'Duvarın olduğu yere pencere koydun. Misafirler artık merdivende durup manzaraya bakıyor. Gerçekten karakterli oldu.');
        },
      },
      {
        id: 'blame',
        label: L('Send an angry letter and move on', 'Sert bir mektup yaz, geç'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('The staircase stayed. The family hangs coats on the wall at the top of it.', 'Merdiven öyle kaldı. Aile, en üstteki o duvara mont asıyor.');
        },
      },
    ],
  ),
  job(
    'base.job_architect_extra_floors',
    upper('architect'),
    L('Your tower is going up. The developer wants to swap the garden for two more floors.', 'Kulen yükseliyor. Yatırımcı bahçeyi kaldırıp iki kat daha eklemek istiyor.'),
    L('The garden is the reason the project won. The two floors are worth a great deal of money.', 'Proje o bahçe sayesinde kazandı. İki kat ise çok para demek.'),
    [
      {
        id: 'roof',
        label: L('Move the garden to the roof', 'Bahçeyi çatıya taşı'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          c.h.stat('smarts', 1);
          return c.t('More floors and a roof garden with a view of the whole city. The architecture magazines loved it.', 'Hem fazladan katlar hem de bütün şehri gören bir çatı bahçesi. Mimarlık dergileri bayıldı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'hold',
        label: L('Refuse. The garden stays.', 'Reddet. Bahçe kalıyor.'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('The developer sulked for a month. Ten years later, the garden is the only thing anyone remembers about the building.', 'Yatırımcı bir ay surat astı. On yıl sonra binada herkesin hatırladığı tek şey o bahçe.');
        },
      },
      {
        id: 'yield',
        label: L('Give them the floors', 'Katları ver'),
        resolve: (c) => {
          const amt = cash(c, 2500);
          c.h.stat('happiness', -4);
          return c.t(`A ${amt} bonus and a tower that looks like every other tower. Your name is still on it.`, `${amt} prim ve diğer bütün kulelere benzeyen bir kule. Adın hâlâ üstünde.`);
        },
      },
    ],
  ),

  // ================================================================ call centre
  job(
    'base.job_call_center_aunt',
    onAny('call_center'),
    L('The next caller is your own aunt, furious about her internet.', 'Sıradaki arayan kendi teyzen; internetine çok kızgın.'),
    L('She has not recognised your voice yet. She is on minute four of the story.', 'Sesini henüz tanımadı. Hikâyenin dördüncü dakikasındayız.'),
    [
      {
        id: 'fix',
        label: L('Fix it quietly, by the book', 'Sesini çıkarmadan, kurala göre çöz'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('Problem solved, five stars. At the next family dinner she praised "that lovely young person on the phone".', 'Sorun çözüldü, beş yıldız. Bir sonraki aile yemeğinde "telefondaki o tatlı genci" methetti.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'reveal',
        label: L('Tell her it is you', 'Ben olduğumu söyle'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('She asked about your health, your love life and your salary. The call was recorded for quality purposes.', 'Sağlığını, özel hayatını ve maaşını sordu. Görüşme kalite amaçlı kaydedildi.');
        },
      },
      {
        id: 'transfer',
        label: L('Transfer her to a colleague', 'Bir arkadaşına aktar'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return trHome(c)
            ? c.t('Your colleague put her on hold for twenty minutes. You will hear about this at bayram.', 'Arkadaşın onu yirmi dakika beklemeye aldı. Bayramda bunun lafı çok edilecek.')
            : c.t('Your colleague put her on hold for twenty minutes. You will hear about this at the next family dinner.', 'Arkadaşın onu yirmi dakika beklemeye aldı. İlk aile yemeğinde bunun lafı çok edilecek.');
        },
      },
    ],
  ),
  job(
    'base.job_call_center_three_minutes',
    upper('call_center'),
    L('Management wants every call under three minutes.', 'Yönetim her çağrının üç dakikanın altında bitmesini istiyor.'),
    L('Your team says some problems take ten. Some callers just need to be listened to.', 'Ekibin bazı sorunların on dakika sürdüğünü söylüyor. Bazı arayanların da sadece dinlenmeye ihtiyacı var.'),
    [
      {
        id: 'data',
        label: L('Show them repeat calls go up when calls get shorter', 'Kısa çağrıların geri dönüşü artırdığını göster'),
        resolve: (c) => {
          c.h.stat('smarts', 2);
          c.h.stat('happiness', 3);
          return c.t('One chart did it. The target became "first call resolution", and your team stopped hanging up on grandmothers.', 'Tek bir grafik yetti. Hedef "ilk aramada çözüm" oldu, ekibin de teyzelerin yüzüne telefon kapatmayı bıraktı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'enforce',
        label: L('Enforce it', 'Uygula'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('The numbers looked great for one month. Then the complaints arrived, at length.', 'Rakamlar bir ay harika göründü. Sonra şikâyetler geldi; uzun uzun.');
        },
      },
      {
        id: 'quiet',
        label: L('Report the target and quietly ignore it', 'Hedefi raporla, sessizce görmezden gel'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Your team loves you. Your spreadsheet has a column you hope nobody opens.', 'Ekibin sana bayılıyor. Tablonda kimsenin açmamasını umduğun bir sütun var.');
        },
      },
    ],
  ),

  // ================================================================ secretary
  job(
    'base.job_secretary_double_booked',
    onAny('secretary'),
    L('Two directors booked the big meeting room for the same hour, and both say you confirmed.', 'İki müdür büyük toplantı odasını aynı saate ayırtmış ve ikisi de onayı senin verdiğini söylüyor.'),
    L('Both have guests arriving in ten minutes. Both are walking towards your desk.', 'İkisinin de misafirleri on dakikaya geliyor. İkisi de masana doğru yürüyor.'),
    [
      {
        id: 'swap',
        label: L('Turn the boss\'s office into a meeting room', 'Patronun odasını toplantı odası yap'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('The boss was out, the guests were impressed, and both directors think you did them a personal favour.', 'Patron dışarıdaydı, misafirler etkilendi, iki müdür de onlara özel bir iyilik yaptığını düşünüyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'calendar',
        label: L('Show them the calendar', 'Takvimi göster'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('The calendar said the second director booked over the first. He apologised, not very convincingly.', 'Takvime göre ikinci müdür, birincinin üstüne yazmış. Pek inandırıcı olmasa da özür diledi.');
        },
      },
      {
        id: 'flee',
        label: L('Suddenly need the photocopier', 'Birden fotokopiye ihtiyacın olsun'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('They sorted it out by shouting. Both decided it was your fault.', 'Bağıra çağıra hallettiler. İkisi de suçun senin olduğuna karar verdi.');
        },
      },
    ],
  ),
  job(
    'base.job_secretary_year_end_dinner',
    upper('secretary'),
    L('You are organising the year-end dinner on half of last year\'s budget.', 'Yılsonu yemeğini geçen yılın yarı bütçesiyle düzenliyorsun.'),
    L('Two hundred guests, and everyone remembers last year\'s band.', 'İki yüz davetli var ve herkes geçen yılki orkestrayı hatırlıyor.'),
    [
      {
        id: 'talent',
        label: L('Hold a staff talent show instead of a band', 'Orkestra yerine çalışanlardan yetenek gösterisi'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('The quiet man from accounting plays the saz. People still talk about it.', 'Muhasebedeki o sessiz adam meğer bağlama çalıyormuş. Hâlâ konuşuluyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'cheap',
        label: L('Same venue, smaller menu', 'Aynı mekân, daha küçük menü'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('It was fine. Everybody noticed there was no dessert, and they all said so.', 'Fena değildi. Tatlı olmadığını herkes fark etti ve herkes de söyledi.');
        },
      },
      {
        id: 'more',
        label: L('Go back and fight for the full budget', 'Geri dön, tam bütçe için savaş'),
        resolve: (c) => {
          if (c.rng.chance(0.4)) {
            c.h.stat('happiness', 4);
            return c.t('Finance gave in. The band came back, and so did the dessert.', 'Finans pes etti. Orkestra geri geldi, tatlı da.');
          }
          c.h.stat('happiness', -3);
          return c.t('Finance cut another ten percent "to make a point".', 'Finans "mesaj versin diye" yüzde on daha kesti.');
        },
      },
    ],
  ),

  // ================================================================ bank teller
  job(
    'base.job_bank_teller_nephew_scam',
    onAny('bank_teller'),
    L('An elderly woman wants all her savings in cash, for a "nephew" who called from abroad.', 'Yaşlı bir kadın bütün birikimini nakit çekmek istiyor; yurt dışından arayan bir "yeğen" için.'),
    L('The nephew needs it today. The nephew said not to tell anyone at the bank.', 'Yeğenin paraya bugün ihtiyacı varmış. Yeğen, bankada kimseye söylememesini de tembihlemiş.'),
    [
      {
        id: 'talk',
        label: L('Sit her down with a çay and ask about the nephew', 'Oturt, bir çay söyle ve yeğeni sor'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('She does not have a nephew. She cried, then hugged you, then brought you a tray of baklava the next day.', 'Meğer yeğeni yokmuş. Ağladı, sana sarıldı, ertesi gün de bir tepsi baklava getirdi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'manager',
        label: L('Call the manager and the police', 'Müdürü ve polisi çağır'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('The money stayed safe. She was embarrassed and has not come back to your window.', 'Para güvende kaldı. Kadın utandı ve bir daha senin gişene gelmedi.');
        },
      },
      {
        id: 'pay',
        label: L('It is her money. Pay it out.', 'Onun parası. Öde.'),
        resolve: (c) => {
          c.h.stat('happiness', -6);
          return c.t('A week later her daughter came in, shouting. You keep thinking about the question you did not ask.', 'Bir hafta sonra kızı bağırarak geldi. Sormadığın o soruyu düşünüp duruyorsun.');
        },
        tone: 'bad',
      },
    ],
  ),
  job(
    'base.job_bank_teller_card_quota',
    upper('bank_teller'),
    L('Head office wants your branch to sell forty credit cards this month.', 'Genel müdürlük şubenden bu ay kırk kredi kartı satmanı istiyor.'),
    L('Your staff look at you. Your regulars are mostly pensioners.', 'Çalışanların sana bakıyor. Müdavimlerin çoğu emekli.'),
    [
      {
        id: 'fit',
        label: L('Offer cards only to people who need one', 'Kartı sadece ihtiyacı olana teklif edin'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('Twenty-six cards, zero complaints. The regional manager wrote "under target" and, below it, "lowest complaint rate".', 'Yirmi altı kart, sıfır şikâyet. Bölge müdürü "hedefin altında" yazdı, altına da "en düşük şikâyet oranı".') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'push',
        label: L('Push everyone', 'Herkese bas bas sat'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('Forty-three cards. Uncle Hasan now has three and does not know why.', 'Kırk üç kart. Hasan Amca\'nın artık üç kartı var ve neden olduğunu bilmiyor.');
        },
      },
      {
        id: 'push_back',
        label: L('Tell head office the number is wrong for this branch', 'Genel müdürlüğe bu rakamın bu şubeye uymadığını söyle'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('They listened politely and kept the target. At least now it is on record.', 'Kibarca dinlediler ve hedefi değiştirmediler. En azından artık kayıtta.');
        },
      },
    ],
  ),

  // ================================================================ sales
  job(
    'base.job_sales_demo_crash',
    onAny('sales'),
    L('Your product demo crashes in front of the client.', 'Müşterinin önünde ürün sunumun çöktü.'),
    L('A spinning wheel, a frozen screen and five people waiting for you to say something.', 'Dönen bir çark, donmuş bir ekran ve bir şey söylemeni bekleyen beş kişi.'),
    [
      {
        id: 'joke',
        label: L('Make a joke and talk them through it on the whiteboard', 'Espriyle geç, tahtada anlat'),
        resolve: (c) => {
          const amt = cash(c, 800);
          c.h.stat('happiness', 4);
          return c.t(`They said the whiteboard version was clearer than the software. Deal signed, ${amt} commission.`, `Tahtadaki halinin yazılımdan daha anlaşılır olduğunu söylediler. Anlaşma imzalandı, ${amt} prim.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'restart',
        label: L('Restart and try again', 'Yeniden başlat, bir daha dene'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('It worked the second time. They said they would "be in touch". They were, eventually.', 'İkincisinde çalıştı. "Haberleşiriz" dediler. Sonunda haberleştiler de.');
        },
      },
      {
        id: 'blame',
        label: L('Blame the client\'s Wi-Fi', 'Müşterinin internetini suçla'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('Their IT manager was in the room. He did not buy it, or anything else.', 'Bilgi işlem müdürleri de odadaydı. Ne bunu satın aldı ne de başka bir şeyi.');
        },
      },
    ],
  ),
  job(
    'base.job_sales_overpromise',
    upper('sales'),
    L('Your best salesperson hits every target by promising features that do not exist.', 'En iyi satışçın her hedefi, var olmayan özellikleri vaat ederek tutturuyor.'),
    L('The engineers have started to recognise his name in their nightmares.', 'Mühendisler onun adını kâbuslarından tanır oldu.'),
    [
      {
        id: 'coach',
        label: L('Pair him with an engineer on every big deal', 'Her büyük satışta yanına bir mühendis ver'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('His numbers dipped a little and his deals stopped falling apart. The engineers sent you a thank-you cake.', 'Rakamları biraz düştü, satışları dağılmaz oldu. Mühendisler sana teşekkür pastası yolladı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'warn',
        label: L('Give him a formal warning', 'Resmî uyarı ver'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('He promised to stop, and went to a competitor three months later. His clients called you for a year.', 'Bırakacağına söz verdi, üç ay sonra rakibe geçti. Müşterileri bir yıl boyunca seni aradı.');
        },
      },
      {
        id: 'ignore',
        label: L('Targets are targets', 'Hedef hedeftir'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('A big client read the contract and asked for the flying feature. There is no flying feature.', 'Büyük bir müşteri sözleşmeyi okuyup uçma özelliğini sordu. Uçma özelliği diye bir şey yok.');
        },
      },
    ],
  ),

  // ================================================================ civil servant
  job(
    'base.job_civil_servant_system_down',
    onAny('civil_servant'),
    L('"The system is down." Forty people have been queuing since dawn.', '"Sistem yok." Kırk kişi sabahın köründen beri sırada.'),
    L('The IT department says twenty minutes. The IT department always says twenty minutes.', 'Bilgi işlem yirmi dakika diyor. Bilgi işlem hep yirmi dakika der.'),
    [
      {
        id: 'paper',
        label: L('Take applications on paper and enter them later', 'Başvuruları kâğıda al, sonra sisteme gir'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          c.h.stat('health', -1);
          return c.t('You stayed until eight typing them in. A man from the queue came back with a box of ' + (inTr(c) ? 'lokum' : 'chocolates') + '.', `Akşam sekize kadar kalıp hepsini girdin. Sıradaki bir adam bir kutu ${inTr(c) ? 'lokumla' : 'çikolatayla'} geri geldi.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'numbers',
        label: L('Hand out numbers and send people home', 'Sıra numarası dağıt, herkesi eve gönder'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Fair and orderly. Tomorrow\'s queue started at five in the morning.', 'Adil ve düzenli. Yarınki kuyruk sabah beşte başladı.');
        },
      },
      {
        id: 'wait',
        label: L('Wait for the system', 'Sistemi bekle'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('It came back at 4:55. The queue had a few things to say about public service.', 'Sistem 16.55\'te geldi. Kuyruğun kamu hizmeti hakkında söyleyecek epey şeyi vardı.');
        },
      },
    ],
  ),
  job(
    'base.job_civil_servant_minister_visit',
    upper('civil_servant'),
    L('The minister is visiting tomorrow. The building must look perfect by morning.', 'Yarın bakan ziyarete geliyor. Bina sabaha pırıl pırıl olmalı.'),
    L('There is a leak on the third floor, a broken lift and a corridor painted in two different beiges.', 'Üçüncü katta su sızıntısı, bozuk bir asansör ve iki ayrı bej tonuna boyanmış bir koridor var.'),
    [
      {
        id: 'real',
        label: L('Show the minister the real problems, with a plan', 'Bakana gerçek sorunları, planıyla birlikte göster'),
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 5);
            return c.t('The minister liked the plan, and the money for the lift arrived within the year. Miracles happen.', 'Bakan planı beğendi, asansörün parası da yıl içinde geldi. Mucizeler oluyor.') + promo(c);
          }
          c.h.stat('happiness', -2);
          return c.t('The minister nodded, and your director did not speak to you for a week.', 'Bakan başını salladı; müdürün de bir hafta seninle konuşmadı.');
        },
        tone: 'good',
      },
      {
        id: 'polish',
        label: L('Plants over the leak, a sign on the lift', 'Sızıntıya saksı, asansöre tabela'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('The visit lasted eleven minutes. The plants were taken back the same afternoon.', 'Ziyaret on bir dakika sürdü. Saksılar aynı öğleden sonra geri götürüldü.');
        },
      },
      {
        id: 'all_night',
        label: L('Stay all night and paint the corridor yourself', 'Bütün gece kalıp koridoru kendin boya'),
        resolve: (c) => {
          c.h.stat('health', -2);
          c.h.stat('happiness', 2);
          return c.t('One beige now. The minister used the other staircase.', 'Artık tek bir bej var. Bakan öbür merdivenden çıktı.');
        },
      },
    ],
  ),

  // ================================================================ IT support
  job(
    'base.job_it_support_unplugged',
    onAny('it_support'),
    L('The general manager\'s "completely dead" computer is unplugged.', 'Genel müdürün "tamamen ölmüş" bilgisayarının fişi takılı değil.'),
    L('He is standing behind you, explaining that he has already tried everything.', 'Arkanda dikilmiş, her şeyi denediğini anlatıyor.'),
    [
      {
        id: 'discreet',
        label: L('Plug it in while "checking the cables"', '"Kabloları kontrol ederken" fişi tak'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('"Fixed, it was a loose connection." He now asks for you by name, which is a mixed blessing.', '"Hallettim, bir temassızlık varmış." Artık seni ismen istiyor; bu hem iyi hem kötü.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'truth',
        label: L('Show him the plug', 'Fişi göster'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('He laughed, which you did not expect. He also told the story at the managers\' meeting, which you also did not expect.', 'Güldü; bunu beklemiyordun. Hikâyeyi müdürler toplantısında da anlattı; onu hiç beklemiyordun.');
        },
      },
      {
        id: 'drama',
        label: L('Take it to the workshop for a "full check"', '"Genel bakım" için atölyeye götür'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('He went three days without email and spent them visiting your department.', 'Üç gün e-postasız kaldı ve o üç günü sizin departmanı ziyaret ederek geçirdi.');
        },
      },
    ],
  ),
  job(
    'base.job_it_support_phishing_test',
    upper('it_support'),
    L('Your fake phishing email fooled most of the staff. Including the CEO.', 'Gönderdiğin sahte oltalama e-postasına personelin çoğu kandı. Genel müdür de dahil.'),
    L('It promised a free tea set. Sixty-three percent clicked. Four people entered their password twice.', 'Bedava çay takımı vaat ediyordu. Yüzde altmış üçü tıkladı. Dört kişi şifresini iki kez girdi.'),
    [
      {
        id: 'training',
        label: L('Run a short, funny training for everyone', 'Herkese kısa ve eğlenceli bir eğitim ver'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Next quarter, only nine percent clicked. The CEO asked for the tea set anyway.', 'Bir sonraki çeyrekte sadece yüzde dokuz tıkladı. Genel müdür yine de çay takımını sordu.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'names',
        label: L('Publish a list of who clicked', 'Tıklayanların listesini yayımla'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('It worked, in the sense that nobody opens any of your emails now. Including the real ones.', 'İşe yaradı; artık kimse senin e-postalarını açmıyor. Gerçek olanları da.');
        },
      },
      {
        id: 'quiet',
        label: L('Report the numbers to the board and leave it there', 'Rakamları yönetime raporla, orada bırak'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('The board approved a bigger security budget and asked you, specifically, never to test them again.', 'Yönetim güvenlik bütçesini artırdı ve senden özellikle onları bir daha test etmemeni istedi.');
        },
      },
    ],
  ),

  // ================================================================ politician
  job(
    'base.job_politician_market_selfie',
    onAny('politician'),
    L('At the market, a man asks for a selfie, then talks about potholes for twenty minutes.', 'Pazarda bir adam selfie istedi, sonra yirmi dakika boyunca yoldaki çukurları anlattı.'),
    L('He has photographs of every pothole. Some have names.', 'Her çukurun fotoğrafı var. Bazılarına isim bile koymuş.'),
    [
      {
        id: 'walk',
        label: L('Ask him to walk you round the potholes', 'Çukurları birlikte gezmeyi teklif et'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('You walked the street together and filled three of them by spring. He now campaigns for you, loudly.', 'Sokağı birlikte yürüdünüz; bahara kadar üçü kapandı. Adam artık senin için yüksek sesle kampanya yapıyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'note',
        label: L('Have an aide take his number', 'Bir yardımcına numarasını aldır'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Your aide called him back. He talked for forty minutes. The selfie got lots of likes.', 'Yardımcın onu geri aradı. Adam kırk dakika konuştu. Selfie çok beğeni aldı.');
        },
      },
      {
        id: 'escape',
        label: L('Smile, nod and slip away', 'Gülümse, başını salla ve sıvış'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('He posted the selfie with a long caption about potholes and promises. It was shared a lot.', 'Selfieyi çukurlar ve vaatler hakkında uzun bir yazıyla paylaştı. Çok paylaşıldı.');
        },
      },
    ],
  ),
  job(
    'base.job_politician_live_debate',
    upper('politician'),
    L('Live on TV, the host asks the one question you did not prepare for.', 'Canlı yayında sunucu, hazırlanmadığın o tek soruyu soruyor.'),
    L('The red light is on. Your advisor, off camera, has gone pale.', 'Kırmızı ışık yanıyor. Kamera arkasındaki danışmanının beti benzi attı.'),
    [
      {
        id: 'honest',
        label: L('Say "I don\'t know, and here is how I\'ll find out"', '"Bilmiyorum, nasıl öğreneceğimi anlatayım" de'),
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 6);
            return c.t('The clip went round all week. People said it was the most honest thing they had heard on that channel.', 'O kesit bütün hafta dolaştı. İnsanlar o kanalda duydukları en dürüst cümle olduğunu söyledi.') + promo(c);
          }
          c.h.stat('happiness', -3);
          return c.t('Your rivals cut it to just "I don\'t know" and ran it as an advert.', 'Rakiplerin sadece "Bilmiyorum" kısmını kesip reklam yaptı.');
        },
        tone: 'good',
      },
      {
        id: 'pivot',
        label: L('Answer a different question, confidently', 'Kendinden emin şekilde başka bir soruyu cevapla'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Smooth. The host asked again. You answered yet another question. Your supporters thought you won.', 'Akıcıydı. Sunucu tekrar sordu. Sen bu kez başka bir soruyu cevapladın. Taraftarların kazandığını düşündü.');
        },
      },
      {
        id: 'attack',
        label: L('Attack the host for bias', 'Sunucuyu taraflılıkla suçla'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('It was the headline the next morning, and not in the way you wanted.', 'Ertesi sabah manşet oldu; ama istediğin şekilde değil.');
        },
      },
    ],
  ),

  // ================================================================ social worker
  job(
    'base.job_social_worker_caseload',
    onAny('social_worker'),
    L('Your caseload has reached sixty families. The guideline says thirty.', 'Takip ettiğin aile sayısı altmışa çıktı. Yönergeye göre otuz olmalı.'),
    L('Every file is urgent. Some of them are more urgent than urgent.', 'Her dosya acil. Bazıları acilden de acil.'),
    [
      {
        id: 'triage',
        label: L('Rank them honestly and tell your manager which ones you cannot cover', 'Dürüstçe sırala, hangilerine yetişemeyeceğini müdürüne söyle'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          c.h.stat('smarts', 1);
          return c.t('Your memo went up the chain, and two new colleagues were hired. Writing it down made it real.', 'Raporun yukarıya kadar çıktı ve iki yeni meslektaş alındı. Yazıya dökmek onu gerçek yaptı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'all',
        label: L('Try to see all sixty', 'Altmışına da yetişmeye çalış'),
        resolve: (c) => {
          c.h.stat('health', -4);
          c.h.stat('happiness', -2);
          return c.t('You saw all sixty, briefly. You have not seen your own family properly in a month.', 'Altmışını da gördün, kısa kısa. Kendi aileni bir aydır doğru dürüst görmedin.');
        },
      },
      {
        id: 'volunteers',
        label: L('Recruit neighbourhood volunteers for the easier cases', 'Kolay dosyalar için mahalleden gönüllü bul'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('Retired teachers and a pharmacist took on home visits. The families got more tea and attention than ever.', 'Emekli öğretmenler ve bir eczacı ev ziyaretlerini üstlendi. Aileler hiç olmadığı kadar ilgi ve çay gördü.');
        },
      },
    ],
  ),
  job(
    'base.job_social_worker_two_centres',
    upper('social_worker'),
    L('The budget cut means closing one of your two community centres. You choose which.', 'Bütçe kesintisi yüzünden iki toplum merkezinden birini kapatmak zorundasın. Hangisi olacağına sen karar vereceksin.'),
    L('One runs the elderly lunch club. The other keeps teenagers off the street after school.', 'Birinde yaşlılar için öğle yemeği kulübü var. Diğeri okul çıkışı gençleri sokaktan uzak tutuyor.'),
    [
      {
        id: 'merge',
        label: L('Merge both into one building', 'İkisini tek binada birleştir'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('The teenagers now serve the lunch and the pensioners help with homework. Nobody planned it. It works.', 'Artık öğle yemeğini gençler servis ediyor, emekliler de ödevlere yardım ediyor. Kimse planlamadı. Ama işliyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'fight',
        label: L('Take the fight to the council', 'Meseleyi meclise taşı'),
        resolve: (c) => {
          if (c.rng.chance(0.4)) {
            c.h.stat('happiness', 4);
            return c.t('Pensioners and teenagers filled the council chamber together. Both centres stayed open for another year.', 'Emekliler ve gençler meclis salonunu birlikte doldurdu. İki merkez de bir yıl daha açık kaldı.');
          }
          c.h.stat('happiness', -3);
          return c.t('The council listened and closed the bigger one anyway.', 'Meclis dinledi ve yine de büyük olanı kapattı.');
        },
      },
      {
        id: 'choose',
        label: L('Close the teen centre', 'Gençlik merkezini kapat'),
        resolve: (c) => {
          c.h.stat('happiness', -5);
          return c.t('The lunch club goes on. You still see some of those teenagers on the corner when you drive past.', 'Yemek kulübü devam ediyor. Arabayla geçerken o gençlerin bazılarını hâlâ köşede görüyorsun.');
        },
      },
    ],
  ),

  // ================================================================ librarian
  job(
    'base.job_librarian_hiding_teen',
    onAny('librarian'),
    L('A teenage boy hides in the back shelves every afternoon until closing. He is not reading.', 'Bir oğlan her öğleden sonra kapanışa kadar arka raflarda saklanıyor. Kitap okumuyor.'),
    L('He just sits on the floor by the atlases, in the warm.', 'Sadece atlasların yanında, sıcakta yere oturuyor.'),
    [
      {
        id: 'job',
        label: L('Ask if he would like to help shelve books', 'Kitap dizmeye yardım etmek ister mi diye sor'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('He shelved, then he read, then he asked for more. Years later he came back with a library card for his daughter.', 'Önce kitap dizdi, sonra okudu, sonra daha fazlasını istedi. Yıllar sonra kızına kütüphane kartı çıkarmaya geldi.');
        },
        tone: 'good',
      },
      {
        id: 'tell',
        label: L('Quietly tell the school counsellor', 'Sessizce okulun rehber öğretmenine haber ver'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('There was trouble at home. Things got a little better. He still waves to you.', 'Evde sorunlar varmış. İşler biraz düzeldi. Seni görünce hâlâ el sallıyor.');
        },
      },
      {
        id: 'leave',
        label: L('Leave him be', 'Kendi haline bırak'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('He came every day until spring, then stopped. You never found out why.', 'Bahara kadar her gün geldi, sonra kesildi. Nedenini hiç öğrenemedin.');
        },
      },
    ],
  ),
  job(
    'base.job_librarian_cafe_plan',
    upper('librarian'),
    L('The council wants to turn the quiet reading room into a café.', 'Belediye sessiz okuma salonunu kafeye çevirmek istiyor.'),
    L('They have already ordered the espresso machine. You found out from the delivery note.', 'Espresso makinesini çoktan sipariş etmişler. Sen irsaliyeden öğrendin.'),
    [
      {
        id: 'split',
        label: L('Offer a café corner and keep the quiet room', 'Kafe köşesi teklif et, sessiz salonu koru'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Coffee by the entrance, silence upstairs. Visitor numbers went up, and so did your budget.', 'Kahve girişte, sessizlik üst katta. Ziyaretçi sayısı arttı, bütçen de.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'petition',
        label: L('Start a petition among the readers', 'Okurlarla imza kampanyası başlat'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('Two thousand signatures, many from pensioners with very firm handwriting. The machine went to the town hall instead.', 'İki bin imza, çoğu el yazısı çok kararlı emeklilerden. Makine onun yerine belediye binasına gitti.');
        },
      },
      {
        id: 'accept',
        label: L('Accept it', 'Kabul et'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('The room smells of coffee now. The old readers moved to the stairwell.', 'Salon artık kahve kokuyor. Eski okurlar merdiven boşluğuna taşındı.');
        },
      },
    ],
  ),

  // ================================================================ diplomat
  job(
    'base.job_diplomat_lost_passport',
    onAny('diplomat'),
    L('A citizen has lost their passport, and their flight leaves in five hours.', 'Bir vatandaş pasaportunu kaybetmiş ve uçağı beş saat sonra kalkıyor.'),
    L('They are holding a crying toddler and a photocopy of a photocopy.', 'Kucağında ağlayan bir çocuk, elinde de fotokopinin fotokopisi var.'),
    [
      {
        id: 'rush',
        label: L('Push an emergency travel document through', 'Acil seyahat belgesini hızla çıkar'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('They made the flight with twenty minutes to spare. The toddler waved from the gate.', 'Uçağa yirmi dakika kala yetiştiler. Çocuk kapıdan el salladı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'rules',
        label: L('Follow the normal procedure', 'Normal prosedürü uygula'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('The document came the next morning. You helped them rebook, which is something.', 'Belge ertesi sabah çıktı. Bileti değiştirmelerine yardım ettin; o da bir şey.');
        },
      },
      {
        id: 'search',
        label: L('Call the airport\'s lost property first', 'Önce havalimanının kayıp eşya bürosunu ara'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 4);
            return c.t('It was there, in a café, under a croissant. Problem solved with one phone call.', 'Oradaymış, bir kafede, bir kruvasanın altında. Tek telefonla iş bitti.');
          }
          c.h.stat('happiness', -2);
          return c.t('Not there, and you lost an hour. They missed the flight.', 'Orada değildi ve bir saat kaybettin. Uçağı kaçırdılar.');
        },
      },
    ],
  ),
  job(
    'base.job_diplomat_embassy_protest',
    upper('diplomat'),
    L('There is a protest outside your embassy, and the cameras want a statement.', 'Büyükelçiliğin önünde bir protesto var ve kameralar açıklama bekliyor.'),
    L('The capital has not sent instructions yet. The crowd is getting louder.', 'Başkentten henüz talimat gelmedi. Kalabalığın sesi yükseliyor.'),
    [
      {
        id: 'meet',
        label: L('Invite three of the organisers in for tea', 'Organizatörlerden üçünü çaya davet et'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('An hour of hard talk and a promise to pass their letter on. The crowd went home before dark.', 'Bir saatlik zor bir konuşma ve mektuplarını iletme sözü. Kalabalık hava kararmadan dağıldı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'wait',
        label: L('Say nothing until the capital calls', 'Başkent arayana kadar hiçbir şey söyleme'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('The evening news ran footage of your closed gate. The instructions arrived at midnight.', 'Akşam haberleri kapalı kapınızın görüntüsünü verdi. Talimat gece yarısı geldi.');
        },
      },
      {
        id: 'statement',
        label: L('Read a careful statement on the steps', 'Merdivenlerde dikkatli bir açıklama oku'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 3);
            return c.t('Calm, short, no promises. The capital called it "adequate", which from them is warm praise.', 'Sakin, kısa, vaatsiz. Başkent "yeterli" dedi; onların ağzından bu sıcak bir övgü.');
          }
          c.h.stat('happiness', -4);
          return c.t('One sentence was taken out of context and shown in two countries at once.', 'Tek bir cümle bağlamından koparıldı ve iki ülkede aynı anda gösterildi.');
        },
      },
    ],
  ),

  // ================================================================ judge
  job(
    'base.job_judge_ringing_phone',
    onAny('judge'),
    L('A lawyer\'s phone rings in your courtroom for the third time.', 'Bir avukatın telefonu duruşma salonunda üçüncü kez çalıyor.'),
    L('The ringtone is a wedding march. Everyone is looking at the bench.', 'Zil sesi düğün marşı. Herkes kürsüye bakıyor.'),
    [
      {
        id: 'dry',
        label: L('Ask, dryly, whether congratulations are in order', 'Kuru bir sesle tebrik mi etmemiz gerektiğini sor'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('The courtroom laughed and the phone was switched off for good. The court reporters retell it to every new intern.', 'Salon güldü ve telefon kesin olarak kapandı. Zabıt kâtipleri her yeni stajyere bunu anlatıyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'fine',
        label: L('Fine the lawyer for contempt', 'Avukata disiplin cezası ver'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Order restored. The lawyer argued the rest of the case in a slightly wounded voice.', 'Düzen sağlandı. Avukat davanın geri kalanını hafif kırgın bir sesle savundu.');
        },
      },
      {
        id: 'ignore',
        label: L('Pretend you did not hear it', 'Duymamış gibi yap'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('It rang a fourth time. Your courtroom has a reputation now.', 'Dördüncü kez çaldı. Artık salonunun bir şöhreti var.');
        },
      },
    ],
  ),
  job(
    'base.job_judge_headline_case',
    upper('judge'),
    L('The case on your docket is all over the news. The country has already reached a verdict.', 'Önündeki dava her yerde konuşuluyor. Ülke kararını çoktan vermiş.'),
    L('The evidence does not say what the country thinks it says.', 'Deliller ise ülkenin sandığı şeyi söylemiyor.'),
    [
      {
        id: 'evidence',
        label: L('Rule on the evidence and explain it plainly', 'Delillere göre karar ver ve açık dille gerekçelendir'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          c.h.stat('smarts', 2);
          return c.t('The headlines were furious for a week. Law professors teach your written reasoning now.', 'Manşetler bir hafta öfke kustu. Şimdi hukuk hocaları gerekçeni derste okutuyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'delay',
        label: L('Order more expert reports to let things cool down', 'Ortalık yatışsın diye yeni bilirkişi raporu iste'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Eight months later, the cameras had gone. The parties were eight months older.', 'Sekiz ay sonra kameralar gitmişti. Taraflar da sekiz ay yaşlanmıştı.');
        },
      },
      {
        id: 'crowd',
        label: L('Give the country what it wants', 'Ülkeye istediğini ver'),
        resolve: (c) => {
          c.h.stat('happiness', -5);
          return c.t('Applause outside. A higher court reversed you within the year and quoted your ruling as a warning.', 'Dışarıda alkış. Üst mahkeme bir yıl içinde kararı bozdu ve gerekçeni ibret diye alıntıladı.');
        },
        tone: 'bad',
      },
    ],
  ),

  // ================================================================ investment banker
  job(
    'base.job_banker_font_change',
    onAny('banker'),
    L('2 a.m. The pitch book needs a 47th version because the MD changed one font.', 'Gece saat iki. Direktör tek bir yazı tipini değiştirdi diye sunum dosyasının 47. versiyonu lazım.'),
    L('The meeting is at eight. The font change broke every chart.', 'Toplantı sabah sekizde. Yazı tipi değişikliği bütün grafikleri bozdu.'),
    [
      {
        id: 'macro',
        label: L('Write a macro that fixes every chart at once', 'Bütün grafikleri tek seferde düzelten bir makro yaz'),
        resolve: (c) => {
          c.h.stat('smarts', 2);
          c.h.stat('happiness', 3);
          return c.t('Done by 3:30. The macro spread through the floor and you became quietly famous.', 'Üç buçukta bitti. Makro bütün kata yayıldı ve sen sessiz sedasız ünlü oldun.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'hand',
        label: L('Fix them by hand', 'Elle düzelt'),
        resolve: (c) => {
          c.h.stat('health', -3);
          return c.t('Finished at 7:40. The MD changed the font back at 7:50.', 'Yedi kırkta bitti. Direktör yedi ellide yazı tipini eski haline döndürdü.');
        },
      },
      {
        id: 'ask',
        label: L('Email the MD to ask if it really matters', 'Direktöre gerçekten önemli mi diye e-posta at'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('The reply, at 2:04, was one word: "Yes."', 'Cevap gece 2.04\'te geldi, tek kelime: "Evet."');
        },
      },
    ],
  ),
  job(
    'base.job_banker_bonus_pool',
    upper('banker'),
    L('Bonus season. You decide how the team\'s pool is split.', 'Prim dönemi. Ekibin prim havuzunu nasıl bölüştüreceğine sen karar veriyorsun.'),
    L('One analyst carried the year. Another is the chairman\'s godson.', 'Bir analist yılın yükünü tek başına çekti. Bir diğeri yönetim kurulu başkanının vaftiz oğlu.'),
    [
      {
        id: 'merit',
        label: L('Pay on merit, and say so', 'Emeğe göre öde ve bunu açıkça söyle'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Your best analyst stayed, and two good people from rival banks asked to join your team.', 'En iyi analistin kaldı, rakip bankalardan iki iyi isim de ekibine katılmak istedi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'equal',
        label: L('Split it nearly evenly', 'Hemen hemen eşit böl'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Nobody was angry. Your best analyst updated their CV that evening.', 'Kimse kızmadı. En iyi analistin o akşam özgeçmişini güncelledi.');
        },
      },
      {
        id: 'politics',
        label: L('Look after the godson', 'Vaftiz oğlunu kolla'),
        resolve: (c) => {
          const amt = cash(c, 3000);
          c.h.stat('happiness', -3);
          return c.t(`Your own bonus came in ${amt} higher than expected. Your best analyst left in March.`, `Kendi primin beklenenden ${amt} fazla çıktı. En iyi analistin martta gitti.`);
        },
      },
    ],
  ),

  // ================================================================ marketing
  job(
    'base.job_marketing_focus_group',
    onAny('marketing'),
    L('The focus group hated the new campaign. The CEO loves it.', 'Odak grubu yeni kampanyadan nefret etti. Genel müdür ise bayılıyor.'),
    L('One participant said it made her want to move to another country.', 'Katılımcılardan biri kampanyanın ona başka bir ülkeye taşınma isteği verdiğini söyledi.'),
    [
      {
        id: 'test',
        label: L('Propose a small test run in one city', 'Tek bir şehirde küçük bir deneme öner'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          c.h.stat('smarts', 1);
          return c.t('The test flopped quietly and cheaply. The CEO decided the second idea was his all along.', 'Deneme sessizce ve ucuza battı. Genel müdür ikinci fikrin baştan beri kendi fikri olduğuna karar verdi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'show',
        label: L('Play him the focus group video', 'Odak grubu videosunu izlet'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 3);
            return c.t('He watched the whole thing in silence, then said "Right." The campaign was dropped.', 'Hepsini sessizce izledi, sonra "Peki." dedi. Kampanya rafa kalktı.');
          }
          c.h.stat('happiness', -3);
          return c.t('He said the focus group "did not understand the vision" and asked who had chosen them. That was you.', 'Odak grubunun "vizyonu anlamadığını" söyledi ve onları kimin seçtiğini sordu. Sendin.');
        },
      },
      {
        id: 'launch',
        label: L('Launch it as is', 'Olduğu gibi yayına al'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('The public agreed with the focus group, at length, online.', 'Halk odak grubuna katıldı; uzun uzun ve internette.');
        },
      },
    ],
  ),
  job(
    'base.job_marketing_influencer_fee',
    upper('marketing'),
    L('A famous influencer wants a fortune for one post about your product.', 'Ünlü bir fenomen ürününüz hakkında tek bir paylaşım için servet istiyor.'),
    L('The same money would fund the whole year of small local ads.', 'Aynı parayla bütün yılın küçük yerel reklamlarını döndürebilirsin.'),
    [
      {
        id: 'micro',
        label: L('Spread it across fifty small creators instead', 'Bunun yerine elli küçük içerik üreticisine dağıt'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Less glamour, more sales. A grandmother who reviews kitchenware became your best-performing channel.', 'Daha az şatafat, daha çok satış. Mutfak eşyası inceleyen bir teyze en verimli kanalınız oldu.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'pay',
        label: L('Pay the influencer', 'Fenomene öde'),
        resolve: (c) => {
          if (c.rng.chance(0.4)) {
            c.h.stat('happiness', 5);
            return c.t('Sold out in two days. You were invited to speak at a conference about it.', 'İki günde tükendi. Bunu anlatman için bir konferansa davet edildin.');
          }
          c.h.stat('happiness', -4);
          return c.t('The post was nice. It sold forty units. The finance team framed the invoice.', 'Paylaşım güzeldi. Kırk adet sattı. Finans ekibi faturayı çerçeveletti.');
        },
      },
      {
        id: 'no',
        label: L('Keep the money for local ads', 'Parayı yerel reklamlara sakla'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Steady, boring, profitable. Nobody will make a documentary about it.', 'İstikrarlı, sıkıcı, kârlı. Kimse bunun belgeselini çekmeyecek.');
        },
      },
    ],
  ),

  // ================================================================ HR
  job(
    'base.job_hr_thermostat_war',
    onAny('hr'),
    L('Two employees have filed formal complaints against each other over the thermostat.', 'İki çalışan termostat yüzünden birbirinden resmî olarak şikâyetçi oldu.'),
    L('One works in a coat. The other has brought a fan from home.', 'Biri montla çalışıyor. Diğeri evden vantilatör getirmiş.'),
    [
      {
        id: 'move',
        label: L('Swap their desks: one by the window, one by the radiator', 'Masalarını değiştir: biri pencere kenarına, biri kaloriferin yanına'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Both complaints withdrawn within a day. They now have lunch together and complain about you.', 'İki şikâyet de bir gün içinde geri çekildi. Artık birlikte öğle yemeği yiyip senden şikâyet ediyorlar.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'mediate',
        label: L('Hold a formal mediation', 'Resmî arabuluculuk yap'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Ninety minutes, two sets of notes, one agreed temperature: 22.5. It lasted a week.', 'Doksan dakika, iki ayrı tutanak, üzerinde uzlaşılan bir sıcaklık: 22,5. Bir hafta dayandı.');
        },
      },
      {
        id: 'lock',
        label: L('Lock the thermostat', 'Termostatı kilitle'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Peace, of a kind. Someone has taped a sad face to the lock.', 'Bir çeşit barış. Biri kilidin üstüne üzgün bir surat yapıştırmış.');
        },
      },
    ],
  ),
  job(
    'base.job_hr_back_to_office',
    upper('hr'),
    L('Management wants everyone back in the office five days a week. You make the announcement.', 'Yönetim herkesin haftada beş gün ofise dönmesini istiyor. Duyuruyu sen yapacaksın.'),
    L('Half the staff moved further out of town when they were working from home.', 'Personelin yarısı evden çalışırken şehrin dışına taşındı.'),
    [
      {
        id: 'hybrid',
        label: L('Negotiate three days before you announce anything', 'Bir şey duyurmadan önce üç gün için pazarlık et'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Three days in the office, two at home. Management thinks it won. So does everyone else.', 'Üç gün ofis, iki gün ev. Yönetim kazandığını düşünüyor. Herkes de öyle düşünüyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'announce',
        label: L('Announce it as instructed', 'Talimat neyse onu duyur'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('Eleven resignations in a month. Management asked you why retention was down.', 'Bir ayda on bir istifa. Yönetim sana çalışan bağlılığının neden düştüğünü sordu.');
        },
      },
      {
        id: 'survey',
        label: L('Run a staff survey first', 'Önce çalışanlara anket yap'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('The results were very clear. Management read them, then asked you to run another survey.', 'Sonuçlar gayet netti. Yönetim okudu, sonra senden bir anket daha yapmanı istedi.');
        },
      },
    ],
  ),

  // ================================================================ data scientist
  job(
    'base.job_data_scientist_wrong_dashboard',
    onAny('data_scientist'),
    L('The dashboard everyone loves has been wrong for a year. You just noticed.', 'Herkesin bayıldığı gösterge paneli bir yıldır yanlışmış. Daha yeni fark ettin.'),
    L('A filter counts every customer twice. Three strategy decisions were based on it.', 'Bir filtre her müşteriyi iki kez sayıyor. Üç stratejik karar bu panele bakılarak alındı.'),
    [
      {
        id: 'tell',
        label: L('Tell your boss today, with the corrected numbers', 'Bugün, düzeltilmiş rakamlarla patronuna söyle'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          c.h.stat('smarts', 1);
          return c.t('A very uncomfortable meeting, then real respect. You now review every dashboard before it goes live.', 'Çok rahatsız edici bir toplantı, ardından gerçek bir saygı. Artık her panel yayına girmeden önce senin elinden geçiyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'silent_fix',
        label: L('Fix it quietly and hope nobody compares', 'Sessizce düzelt, kimse karşılaştırmasın diye dua et'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 1);
            return c.t('Nobody compared. You still flinch every time someone says "year on year".', 'Kimse karşılaştırmadı. Biri "geçen yıla göre" dediğinde hâlâ irkiliyorsun.');
          }
          c.h.stat('happiness', -5);
          return c.t('Finance noticed customers halved overnight and called an emergency meeting. With you in it.', 'Finans müşterilerin bir gecede yarıya indiğini fark etti ve acil toplantı yaptı. Senin de katıldığın.');
        },
      },
      {
        id: 'blame',
        label: L('Point out who built it', 'Paneli kimin yaptığını hatırlat'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('It was built by someone who left two years ago. Somehow, it still became your problem.', 'Paneli iki yıl önce ayrılan biri yapmış. Ama nasılsa yine senin derdin oldu.');
        },
      },
    ],
  ),
  job(
    'base.job_data_scientist_quit_model',
    upper('data_scientist'),
    L('Leadership wants a model that predicts which employees are about to quit.', 'Yönetim hangi çalışanların istifa etmek üzere olduğunu tahmin eden bir model istiyor.'),
    L('They have asked for names. They have not said what they will do with the names.', 'İsim istiyorlar. İsimlerle ne yapacaklarını söylemiyorlar.'),
    [
      {
        id: 'teams',
        label: L('Build it at team level only, no names', 'Sadece ekip düzeyinde yap, isim yok'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('It showed which managers were driving people out. That was not the answer they expected, but they used it.', 'Model hangi müdürlerin insanları kaçırdığını gösterdi. Bekledikleri cevap bu değildi, ama kullandılar.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'build',
        label: L('Build exactly what they asked for', 'Tam olarak isteneni yap'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('The list leaked within a week. Several people on it quit the following month.', 'Liste bir hafta içinde sızdı. Listedeki birkaç kişi ertesi ay gerçekten istifa etti.');
        },
      },
      {
        id: 'refuse',
        label: L('Decline and write down why', 'Reddet ve gerekçeni yazıya dök'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('They hired a consultant to build it. The consultant\'s model was terrible, which felt like justice.', 'Modeli yapması için bir danışman tuttular. Danışmanın modeli berbattı; bir tür adalet gibiydi.');
        },
      },
    ],
  ),

  // ================================================================ game developer
  job(
    'base.job_game_dev_flying_bug',
    onAny('game_dev'),
    L('Players found a bug that lets them fly. They love it.', 'Oyuncular uçmalarını sağlayan bir hata buldu. Bayılıyorlar.'),
    L('It breaks every level you designed. The videos have millions of views.', 'Tasarladığın bütün bölümleri bozuyor. Videoları milyonlarca kez izlendi.'),
    [
      {
        id: 'feature',
        label: L('Turn it into an official game mode', 'Resmî bir oyun moduna çevir'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('"Sky Mode" became the most played part of the game. The patch notes said "working as intended".', '"Gökyüzü Modu" oyunun en çok oynanan kısmı oldu. Yama notlarında "bilerek böyle yapıldı" yazıyordu.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'fix',
        label: L('Fix it in the next patch', 'Bir sonraki yamada düzelt'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('The reviews dropped for a week. A petition to "bring back flying" got forty thousand signatures.', 'İncelemeler bir hafta düştü. "Uçmayı geri getirin" kampanyası kırk bin imza topladı.');
        },
      },
      {
        id: 'leave',
        label: L('Leave it alone and say nothing', 'Dokunma, bir şey de söyleme'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('Speedrunners built a whole community around it. You pretend to be surprised every time.', 'Hızlı oyun meraklıları bunun etrafında koca bir topluluk kurdu. Sen her seferinde şaşırmış gibi yapıyorsun.');
        },
      },
    ],
  ),
  job(
    'base.job_game_dev_loot_boxes',
    upper('game_dev'),
    L('The publisher wants paid loot boxes added before launch.', 'Yayıncı firma, oyun çıkmadan önce ücretli sürpriz kutular eklenmesini istiyor.'),
    L('The game was designed to be fair. The publisher\'s spreadsheet was designed to be profitable.', 'Oyun adil olsun diye tasarlandı. Yayıncının tablosu ise kârlı olsun diye.'),
    [
      {
        id: 'cosmetic',
        label: L('Offer cosmetics only, with prices shown upfront', 'Sadece görünüm eşyaları, fiyatlar baştan belli'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Players called it "the fair one". It earned less than the spreadsheet said, and more than anyone expected.', 'Oyuncular "dürüst olan" dedi. Tablonun dediğinden az, herkesin beklediğinden çok kazandı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'add',
        label: L('Add the loot boxes', 'Sürpriz kutuları ekle'),
        resolve: (c) => {
          const amt = cash(c, 2000);
          c.h.stat('happiness', -4);
          return c.t(`The launch made money, and you got a ${amt} bonus. The reviews mention the boxes before the game.`, `Çıkış para kazandırdı, sana da ${amt} prim düştü. İncelemeler oyundan önce kutulardan bahsediyor.`);
        },
      },
      {
        id: 'fight',
        label: L('Threaten to walk away with your lead team', 'Baş ekibinle birlikte gitmekle tehdit et'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 5);
            return c.t('The publisher blinked. The game shipped as designed, and your team will follow you anywhere now.', 'Yayıncı geri adım attı. Oyun tasarlandığı gibi çıktı; ekibin artık senin peşinden her yere gelir.');
          }
          c.h.stat('happiness', -4);
          return c.t('The publisher called your bluff. You stayed, and everyone knows you stayed.', 'Yayıncı blöfünü gördü. Kaldın, ve herkes kaldığını biliyor.');
        },
      },
    ],
  ),

  // ================================================================ civil engineer
  job(
    'base.job_civil_engineer_ruins',
    onAny('civil_engineer'),
    L('Digging the foundations, the crew hits an old wall that is definitely not on the plans.', 'Temel kazısında ekip, planlarda kesinlikle olmayan eski bir duvara denk geldi.'),
    L('There are pottery shards. The foreman is already suggesting more concrete.', 'Çanak çömlek parçaları var. Ustabaşı şimdiden "üstüne beton dökelim" diyor.'),
    [
      {
        id: 'report',
        label: L('Stop work and report it', 'İşi durdur, ihbar et'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Four months of delay and a very excited team of archaeologists. The building now has a glass floor over the ruins.', 'Dört ay gecikme ve çok heyecanlı bir arkeolog ekibi. Bina artık kalıntıların üstünde cam bir zemine sahip.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'around',
        label: L('Redesign the foundations around it and report it', 'Temeli etrafından dolaştır ve yine bildir'),
        resolve: (c) => {
          c.h.stat('smarts', 2);
          c.h.stat('happiness', 1);
          return c.t('A clever fix and only six weeks lost. The archaeologists were grudgingly impressed.', 'Akıllıca bir çözüm, sadece altı hafta kayıp. Arkeologlar istemeye istemeye de olsa etkilendi.');
        },
      },
      {
        id: 'pour',
        label: L('Pour the concrete', 'Betonu dök'),
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', -3);
            return c.t('On schedule. A worker kept a shard as a souvenir, and you think about it more than you would like.', 'Takvime uyuldu. Bir işçi hatıra diye bir parça aldı; sen de bunu istediğinden çok düşünüyorsun.');
          }
          fire(c);
          return c.t('A neighbour had filmed the whole thing. The site was shut down and the company needed a name to blame.', 'Bir komşu her şeyi videoya çekmiş. Şantiye mühürlendi ve şirketin suçu atacak bir isme ihtiyacı vardı.');
        },
        tone: 'bad',
      },
    ],
  ),
  job(
    'base.job_civil_engineer_weak_concrete',
    upper('civil_engineer'),
    L('The concrete test results are back: below strength. The pour was yesterday.', 'Beton test sonuçları geldi: dayanım düşük. Döküm dün yapıldı.'),
    L('The supplier says the samples were handled badly. The client says the schedule is sacred.', 'Tedarikçi numunelerin kötü saklandığını söylüyor. Müşteri ise takvimin kutsal olduğunu.'),
    [
      {
        id: 'core',
        label: L('Drill core samples from the slab before anything else', 'Her şeyden önce döşemeden karot al'),
        resolve: (c) => {
          c.h.stat('smarts', 2);
          c.h.stat('happiness', 3);
          return c.t('The cores confirmed the problem in one corner. You broke it out and re-poured. Nobody will ever know how close it came, which is the job.', 'Karotlar bir köşede sorunu doğruladı. Kırdırıp yeniden döktürdün. Kimse işin ne kadar yaklaştığını bilmeyecek; meslek de bu zaten.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'demolish',
        label: L('Order the whole slab demolished', 'Bütün döşemeyi kırdır'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Safe, expensive, slow. The client\'s lawyer and the supplier\'s lawyer are now friends.', 'Güvenli, pahalı, yavaş. Müşterinin avukatıyla tedarikçinin avukatı artık arkadaş.');
        },
      },
      {
        id: 'continue',
        label: L('Trust the supplier and carry on', 'Tedarikçiye güven, devam et'),
        resolve: (c) => {
          c.h.stat('happiness', -5);
          return c.t('The building stands. You lie awake every time there is an earthquake on the news.', 'Bina ayakta. Haberlerde her deprem çıktığında uykun kaçıyor.');
        },
        tone: 'bad',
      },
    ],
  ),

  // ================================================================ air traffic control
  job(
    'base.job_atc_lost_student',
    onAny('atc'),
    L('A student pilot on your frequency is lost, low on fuel and starting to panic.', 'Frekansındaki öğrenci pilot kaybolmuş, yakıtı az ve paniğe kapılmaya başlıyor.'),
    L('His voice is shaking. Every other aircraft has gone quiet to listen.', 'Sesi titriyor. Diğer bütün uçaklar dinlemek için sustu.'),
    [
      {
        id: 'calm',
        label: L('Talk him down slowly, one instruction at a time', 'Yavaşça, tek tek talimat vererek indir'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('He landed with a bounce and said "thank you" eleven times. His instructor sent a box of chocolates to the tower.', 'Biraz zıplayarak indi ve on bir kez "teşekkürler" dedi. Hocası kuleye bir kutu çikolata yolladı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'handoff',
        label: L('Hand him to the approach controller with the best radar', 'En iyi radarı olan yaklaşma kontrolörüne devret'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('By the book, and it worked. You listened to the rest on the other frequency, holding your breath.', 'Kitabına uygun ve işe yaradı. Gerisini öbür frekanstan nefesini tutarak dinledin.');
        },
      },
      {
        id: 'firm',
        label: L('Be very firm and very fast', 'Çok sert ve çok hızlı ol'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('He landed, but your tone made him freeze twice. You replayed the tape that night.', 'İndi, ama ses tonun onu iki kez dondurdu. O gece kaydı tekrar tekrar dinledin.');
        },
      },
    ],
  ),
  job(
    'base.job_atc_double_shift',
    upper('atc'),
    L('Two controllers are off sick. You need someone for a double shift, and you are the only one free.', 'İki kontrolör hasta. Çift vardiya için birine ihtiyacın var ve boşta olan tek kişi sensin.'),
    L('The rules on fatigue are strict for a reason. The schedule is full of aircraft.', 'Yorgunluk kurallarının sıkı olmasının bir sebebi var. Program da uçakla dolu.'),
    [
      {
        id: 'reduce',
        label: L('Cut the traffic rate and work with fewer people', 'Trafik kapasitesini düşür, daha az kişiyle çalış'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('Some flights were delayed and everyone was safe. The airlines complained. The regulator praised you.', 'Bazı uçuşlar rötar yaptı ve herkes güvendeydi. Havayolları şikâyet etti. Denetleme kurumu seni övdü.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'double',
        label: L('Work the double yourself', 'Çift vardiyayı kendin çalış'),
        resolve: (c) => {
          c.h.stat('health', -4);
          return c.t('Nothing went wrong. Around hour fourteen you caught yourself reading the same callsign three times.', 'Hiçbir şey ters gitmedi. On dördüncü saat civarında aynı çağrı adını üç kez okuduğunu fark ettin.');
        },
      },
      {
        id: 'call_back',
        label: L('Call back someone on leave', 'İzindeki birini geri çağır'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('She came, in her holiday shirt, and has mentioned it at every meeting since.', 'Tatil gömleğiyle geldi ve o günden beri her toplantıda bundan bahsediyor.');
        },
      },
    ],
  ),

  // ================================================================ muhtar (Türkiye only)
  job(
    'base.job_muhtar_walnut_tree',
    (c) => inTr(c) && onAny('muhtar')(c),
    L('Two neighbours are fighting over a walnut tree on the boundary.', 'İki komşu sınırdaki ceviz ağacı yüzünden kavgalı.'),
    L('The trunk is on one side, the branches on the other, and the walnuts fall wherever they like.', 'Gövde bir tarafta, dallar öbür tarafta; cevizler de nereye isterse oraya düşüyor.'),
    [
      {
        id: 'split',
        label: L('Propose they harvest together and split the walnuts', 'Birlikte toplayıp cevizi paylaşmalarını öner'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('They grumbled, then harvested together. By autumn they were making cevizli sucuk side by side.', 'Söylendiler, sonra birlikte topladılar. Sonbaharda yan yana cevizli sucuk yapıyorlardı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'deed',
        label: L('Dig out the land registry papers', 'Tapu kayıtlarını çıkart'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('The papers say the tree belongs to a third neighbour who died in 1987. Everyone is now upset with the state.', 'Kayıtlara göre ağaç 1987\'de ölen üçüncü bir komşuya aitmiş. Artık herkes devlete kızgın.');
        },
      },
      {
        id: 'avoid',
        label: L('Tell them to sort it out themselves', 'Kendi aralarında çözsünler de'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('One of them pruned the branches at night. The other came to the muhtarlık every morning for a month.', 'Biri dalları gece budadı. Öbürü bir ay boyunca her sabah muhtarlığa geldi.');
        },
      },
    ],
  ),
  job(
    'base.job_muhtar_clerk_rival',
    (c) => inTr(c) && onAny('muhtar')(c) && c.p.jobLevel >= 2,
    L('Election season, and your own clerk is running against you.', 'Seçim zamanı ve kendi kâtibin sana rakip olarak aday oldu.'),
    L('He knows where every file is, and every neighbour\'s birthday. He learned both from you.', 'Her dosyanın yerini, her komşunun doğum gününü biliyor. İkisini de senden öğrendi.'),
    [
      {
        id: 'door',
        label: L('Go door to door with a glass of tea in every house', 'Kapı kapı dolaş, her evde bir çay iç'),
        resolve: (c) => {
          c.h.stat('health', -1);
          c.h.stat('happiness', 5);
          return c.t('Two hundred and six glasses of tea later, you won comfortably. The clerk asked if he could keep his job. You said yes.', 'İki yüz altı bardak çaydan sonra rahat kazandın. Kâtip işinde kalıp kalamayacağını sordu. "Kal" dedin.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'debate',
        label: L('Challenge him to a debate at the coffeehouse', 'Kahvehanede açık oturuma çağır'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 4);
            return c.t('Your stories were better. The coffeehouse voted with you, and its regulars brought their wives.', 'Senin hikâyelerin daha iyiydi. Kahvehane sana oy verdi, müdavimler hanımlarını da getirdi.');
          }
          c.h.stat('happiness', -4);
          return c.t('He had the numbers, you had anecdotes. It was close, too close.', 'Onda rakamlar vardı, sende anekdotlar. Yakın bir yarış oldu, fazla yakın.');
        },
      },
      {
        id: 'sulk',
        label: L('Refuse to talk to him until the vote', 'Seçime kadar onunla konuşma'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('The whole mahalle noticed. You won by eleven votes, and the office has been very quiet since.', 'Bütün mahalle fark etti. On bir oyla kazandın; o günden beri muhtarlık çok sessiz.');
        },
      },
    ],
  ),

  // ================================================================ academic (Campus)
  job(
    'base.job_academic_reviewer_two',
    onAny('academic'),
    L('Reviewer 2 wants you to turn your paper into a completely different paper.', 'İkinci hakem makaleni bambaşka bir makaleye çevirmeni istiyor.'),
    L('He also suggests you cite four articles. All four were written by the same person.', 'Bir de dört makaleye atıf yapmanı öneriyor. Dördünün de yazarı aynı kişi.'),
    [
      {
        id: 'answer',
        label: L('Answer every point, politely and with evidence', 'Her maddeye kibarca ve kanıtla cevap ver'),
        resolve: (c) => {
          c.h.stat('smarts', 2);
          c.h.stat('happiness', 3);
          return c.t('Eleven pages of reply. The editor overruled Reviewer 2 and the paper was accepted.', 'On bir sayfalık cevap. Editör ikinci hakemi dinlemedi ve makale kabul edildi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'cite',
        label: L('Cite the four articles and move on', 'Dört makaleye atıf yap, geç'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Accepted within the month. You know exactly how, and you do not like it.', 'Bir ay içinde kabul edildi. Nasıl olduğunu çok iyi biliyorsun ve hoşuna gitmiyor.');
        },
      },
      {
        id: 'withdraw',
        label: L('Withdraw it and send it somewhere else', 'Geri çek, başka dergiye gönder'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 3);
            return c.t('The second journal took it with two small comments. Reviewers, it turns out, vary.', 'İkinci dergi iki küçük düzeltmeyle kabul etti. Meğer hakemler de değişiyormuş.');
          }
          c.h.stat('happiness', -3);
          return c.t('The second journal sent it to the same reviewer. You recognised the four articles.', 'İkinci dergi de aynı hakeme göndermiş. O dört makaleyi tanıdın.');
        },
      },
    ],
  ),
  job(
    'base.job_academic_thesis_jury',
    upper('academic'),
    L('You sit on a doctoral jury. The thesis is not ready, and the supervisor is your old friend.', 'Bir doktora jürisindesin. Tez hazır değil ve danışman eski dostun.'),
    L('The candidate has a job offer that depends on passing. The second chapter contradicts the fourth.', 'Adayın, geçmesine bağlı bir iş teklifi var. İkinci bölüm dördüncüyle çelişiyor.'),
    [
      {
        id: 'revise',
        label: L('Vote for a revision with clear, kind notes', 'Net ve nazik notlarla düzeltme kararı ver'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('Three months later the thesis was good, and the candidate thanked you. Your friend took a week to forgive you.', 'Üç ay sonra tez gerçekten iyiydi ve aday sana teşekkür etti. Dostunun seni affetmesi bir hafta sürdü.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'pass',
        label: L('Pass it. The job is waiting.', 'Geçir. İş bekliyor.'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('Everybody smiled at the ceremony. The thesis is online now, chapter two and chapter four arguing for ever.', 'Törende herkes gülümsedi. Tez artık internette; ikinci ve dördüncü bölüm sonsuza dek tartışıyor.');
        },
      },
      {
        id: 'fail',
        label: L('Vote to fail it', 'Ret oyu ver'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('The jury split and the thesis passed anyway. Your friend has not called since.', 'Jüri bölündü ve tez yine de geçti. Dostun o günden beri aramadı.');
        },
      },
    ],
  ),

  // ================================================================ research (Campus)
  job(
    'base.job_research_cannot_reproduce',
    onAny('research'),
    L('The experiment worked beautifully. You cannot make it work again.', 'Deney harika sonuç verdi. Ama bir daha tekrarlayamıyorsun.'),
    L('Same materials, same steps, same lab. Nothing. The group meeting is on Monday.', 'Aynı malzemeler, aynı adımlar, aynı laboratuvar. Hiçbir şey. Grup toplantısı pazartesi.'),
    [
      {
        id: 'dig',
        label: L('Go through everything that changed, however small', 'Ne kadar küçük olursa olsun değişen her şeyi incele'),
        resolve: (c) => {
          c.h.stat('smarts', 3);
          return c.t('The difference was the room temperature on the day it worked. That turned out to be the real discovery.', 'Fark, deneyin tuttuğu günkü oda sıcaklığıymış. Asıl keşif bu çıktı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'report',
        label: L('Report it honestly at the meeting', 'Toplantıda olduğu gibi anlat'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Your supervisor sighed, then told a story about something similar from her own PhD. You felt less alone.', 'Danışmanın iç çekti, sonra kendi doktorasından benzer bir hikâye anlattı. Daha az yalnız hissettin.');
        },
      },
      {
        id: 'present',
        label: L('Present the one good run and hope', 'O tek başarılı denemeyi sun ve umut et'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('Everyone was excited. Now three colleagues are trying to repeat it, and asking you for tips.', 'Herkes heyecanlandı. Şimdi üç meslektaşın tekrarlamaya çalışıyor ve senden ipucu istiyor.');
        },
        tone: 'bad',
      },
    ],
  ),
  job(
    'base.job_research_grant_ending',
    upper('research'),
    L('Your project\'s funding ends in three months. The results are promising, but not quite there.', 'Projenin desteği üç ay sonra bitiyor. Sonuçlar umut verici ama henüz yeterli değil.'),
    L('Five people on your team have rent to pay.', 'Ekibindeki beş kişinin ödeyecek kirası var.'),
    [
      {
        id: 'honest',
        label: L('Apply for renewal with the honest picture', 'Dürüst bir tabloyla uzatma başvurusu yap'),
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 6);
            return c.t('The panel liked that you named your own weak points. Two more years, fully funded.', 'Kurul zayıf noktalarını kendin söylemeni sevdi. İki yıl daha, tam destekle.') + promo(c);
          }
          c.h.stat('happiness', -3);
          return c.t('Rejected, with kind comments. You found the team temporary places in other projects.', 'Nazik yorumlarla reddedildi. Ekibe diğer projelerde geçici yer buldun.');
        },
        tone: 'good',
      },
      {
        id: 'pivot',
        label: L('Reframe the project around this year\'s fashionable topic', 'Projeyi bu yılın moda konusuna göre yeniden çerçevele'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Funded. Now you spend half your time on the fashionable bit and the other half on the real work, in secret.', 'Destek çıktı. Artık zamanının yarısını moda kısma, diğer yarısını da gizlice asıl işe harcıyorsun.');
        },
      },
      {
        id: 'industry',
        label: L('Ask a company to co-fund it', 'Bir şirketten ortak finansman iste'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('They paid, and asked for a report every two weeks. The research survived. Your weekends did not.', 'Ödediler ve iki haftada bir rapor istediler. Araştırma hayatta kaldı. Hafta sonların kalmadı.');
        },
      },
    ],
  ),
];
