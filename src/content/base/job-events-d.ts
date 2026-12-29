import type { EventDef } from '../types';
import { inTr } from './events-flavour';
import { L, cash, fire, onAny, promo } from './career-helpers';

// Job events, group D: health, care and teaching, the arts, the imam, football and the fight gym.
// Two events per job (three for nurse, teacher and doctor): one for anyone in the job, one for the upper half of the ladder.
// Athlete and fight_coach events change only mood, a little health and money: the season (athleteYear) and the fight
// career (fight.ts) own their ladders and state, so no promo() there.

export const jobEventsD: EventDef[] = [
  // ================================================================ nurse
  {
    id: 'base.job_nurse_needle',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('nurse'),
    title: L('A four-year-old will not let anyone near her arm with a needle.', 'Dört yaşında bir kız, iğneyle kimseyi koluna yaklaştırmıyor.'),
    text: L('Two doctors have tried. She has bitten one of them. The blood test still has to happen.', 'İki doktor denedi. Birini ısırdı bile. Kan tahlili yine de yapılacak.'),
    choices: [
      {
        id: 'glove',
        label: L('Blow up a glove into a chicken and distract her', 'Eldiveni şişirip tavuk yap, dikkatini dağıt'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('She named the chicken Bülbül and never noticed the needle. The doctors asked you to teach them the chicken.', 'Tavuğa Bülbül adını verdi, iğneyi fark etmedi bile. Doktorlar tavuğu nasıl yaptığını öğretmeni istedi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'mum',
        label: L('Ask her mother to hold her on her lap', 'Annesinden kucağına almasını iste'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('There were tears, mostly the mother\'s. It took ten seconds and a sticker.', 'Gözyaşı döküldü, çoğu annenin. On saniye ve bir çıkartma sürdü.');
        },
      },
      {
        id: 'quick',
        label: L('Just be quick about it', 'Hızlıca hallet geç'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 2);
            return c.t('Done before she knew it. She is still angry, but in a general way.', 'O daha ne olduğunu anlamadan bitti. Hâlâ kızgın ama genel olarak, kimseye değil.');
          }
          c.h.stat('happiness', -3);
          return c.t('She moved at the worst moment. Second try, second bite. You have a small crescent on your wrist now.', 'En kötü anda kıpırdadı. İkinci deneme, ikinci ısırık. Bileğinde artık küçük bir hilal var.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_nurse_holiday_shift',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('nurse'),
    title: (c) => c.t('A colleague begs you to take her holiday shift on the ward.', inTr(c) ? 'Bir meslektaşın bayram nöbetini senin tutmanı rica ediyor.' : 'Bir meslektaşın resmî tatildeki nöbetini senin tutmanı rica ediyor.'),
    text: L('Her parents live six hours away and she has not seen them in a year. You had plans too.', 'Annesiyle babası altı saat uzakta oturuyor ve onları bir yıldır görmemiş. Senin de planların vardı.'),
    choices: [
      {
        id: 'cover',
        label: L('Take the shift', 'Nöbeti sen tut'),
        resolve: (c) => {
          const amt = cash(c, 250);
          c.h.stat('happiness', 3);
          return c.t(`The ward was quiet and somebody brought baklava. Overtime: ${amt}. She sent you a photo of her mother crying with joy.`, `Servis sakindi, biri baklava getirmişti. Ek mesai: ${amt}. Arkadaşın, annesinin sevinçten ağladığı bir fotoğraf gönderdi.`);
        },
        tone: 'good',
      },
      {
        id: 'swap',
        label: L('Swap: you take this one, she takes New Year\'s Eve', 'Takas: bunu sen tut, yılbaşını o tutsun'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('A fair deal, sealed with a handshake in the medicine room. You will be dancing on New Year\'s Eve.', 'İlaç odasında tokalaşılarak bağlanan adil bir anlaşma. Yılbaşı gecesi sen dans ediyor olacaksın.');
        },
      },
      {
        id: 'no',
        label: L('Say no, kindly', 'Nazikçe hayır de'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('She understood. She said she understood three times, which is how you know she did not.', 'Anladığını söyledi. Üç kere söyledi; anlamadığı oradan belli.');
        },
      },
    ],
  },
  {
    id: 'base.job_nurse_staffing',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('nurse')(c) && c.p.jobLevel >= 2,
    title: L('Six nurses for a ward that needs ten, and the rota is due on Monday.', 'On hemşire isteyen servise altı hemşire var ve çizelge pazartesi teslim.'),
    text: L('Management says the hiring freeze is "temporary". It has been temporary for two years.', 'Yönetim kadro dondurmanın "geçici" olduğunu söylüyor. İki yıldır geçici.'),
    choices: [
      {
        id: 'fight',
        label: L('Take the numbers to the director', 'Rakamları alıp müdürün kapısına dayan'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 6);
            return c.t('You laid out every near-miss of the last year on his desk. Three new nurses start next month.', 'Son bir yılda kıl payı atlatılan her olayı masasına serdin. Üç yeni hemşire gelecek ay başlıyor.') + promo(c);
          }
          c.h.stat('happiness', -3);
          return c.t('He nodded, thanked you for your passion and promised a working group. The working group has not met.', 'Başını salladı, özverin için teşekkür etti ve bir çalışma grubu sözü verdi. Çalışma grubu hiç toplanmadı.');
        },
      },
      {
        id: 'self',
        label: L('Fill the gaps with your own shifts', 'Boşlukları kendi nöbetlerinle kapat'),
        resolve: (c) => {
          c.h.stat('health', -3);
          c.h.stat('happiness', -1);
          return c.t('The rota works on paper. On paper, you also sleep.', 'Çizelge kâğıt üstünde işliyor. Kâğıt üstünde sen de uyuyorsun.');
        },
      },
      {
        id: 'beds',
        label: L('Close four beds until staff arrive', 'Kadro gelene kadar dört yatağı kapat'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('The phone rang off the hook for a week. The ward was finally safe, and the staff knew who had done it.', 'Bir hafta telefon susmadı. Servis nihayet güvenliydi ve ekip bunu kimin yaptığını biliyordu.');
        },
        tone: 'good',
      },
    ],
  },
  // ================================================================ teacher
  {
    id: 'base.job_teacher_trip_headcount',
    category: 'work',
    minAge: 21,
    weight: 14,
    maxPerLife: 1,
    when: onAny('teacher'),
    title: L('Class trip, last headcount before the bus leaves: one pupil short.', 'Okul gezisi, otobüs kalkmadan son sayım: bir öğrenci eksik.'),
    text: L('Thirty-one faces, thirty-two names on the list. The driver is drumming on the wheel.', 'Otuz bir surat, listede otuz iki isim. Şoför direksiyonda parmaklarıyla ritim tutuyor.'),
    choices: [
      {
        id: 'search',
        label: L('Search the place yourself', 'Kendin ara'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('He was in the gift shop, trying to choose between two identical keyrings. You helped him choose. He talks about it every week.', 'Hediyelik eşya dükkânında iki aynı anahtarlık arasında seçim yapmaya çalışıyormuş. Seçmesine yardım ettin. Her hafta bundan bahsediyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'count',
        label: L('Count again, slowly', 'Bir daha say, yavaşça'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Thirty-two. One of them had been asleep under a coat on the back seat the whole time.', 'Otuz iki. Biri baştan beri arka koltukta bir montun altında uyuyormuş.');
        },
      },
      {
        id: 'panic',
        label: L('Call the school and the parents at once', 'Hemen okulu ve veliyi ara'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('He was in the toilet. His mother had already left work in a taxi. The principal has a word for days like this.', 'Tuvaletteymiş. Annesi çoktan işten çıkıp taksiye binmiş bile. Müdürün böyle günler için bir lafı var.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_teacher_same_mistake',
    category: 'work',
    minAge: 21,
    weight: 14,
    maxPerLife: 1,
    when: onAny('teacher'),
    title: L('Two exam papers share the same wrong answer, spelling mistake included.', 'İki sınav kâğıdında aynı yanlış cevap var, yazım hatası dahil.'),
    text: L('They sat next to each other. Both swear they studied together. Both look at the ceiling.', 'Yan yana oturuyorlardı. İkisi de birlikte çalıştıklarına yemin ediyor. İkisi de tavana bakıyor.'),
    choices: [
      {
        id: 'talk',
        label: L('Talk to them one at a time', 'İkisiyle ayrı ayrı konuş'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          c.h.stat('smarts', 1);
          return c.t('One confessed in four minutes. The other thanked you later for not making it a scene. They both retook it and passed.', 'Biri dört dakikada itiraf etti. Öbürü olay çıkarmadığın için sonra teşekkür etti. İkisi de sınava yeniden girip geçti.');
        },
        tone: 'good',
      },
      {
        id: 'zero',
        label: L('Give both a zero', 'İkisine de sıfır ver'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('Two sets of parents came in. One of them brought a lawyer cousin. The zero stood, and so did the bad feeling.', 'İki veli de geldi. Biri avukat kuzenini getirdi. Sıfır yerinde kaldı; kırgınlık da.');
        },
        tone: 'bad',
      },
      {
        id: 'retake',
        label: L('Quietly set a new exam for the whole class', 'Sessizce bütün sınıfa yeni bir sınav yap'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Thirty pupils hate you for a week. The two in question hate you a little less than the rest, which is telling.', 'Otuz öğrenci bir hafta senden nefret etti. O ikisi diğerlerinden biraz daha az nefret etti; bu da bir şey anlatıyor.');
        },
      },
    ],
  },
  {
    id: 'base.job_teacher_roof_or_lab',
    category: 'work',
    minAge: 30,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('teacher')(c) && c.p.jobLevel >= 2,
    title: L('This year\'s school budget covers the leaking roof or the science lab, not both.', 'Bu yılın okul bütçesi ya akan çatıya ya fen laboratuvarına yetiyor, ikisine değil.'),
    text: L('The roof drips into a bucket in the corridor. The lab\'s microscopes are older than the teachers.', 'Çatı koridordaki bir kovaya damlıyor. Laboratuvarın mikroskopları öğretmenlerden yaşlı.'),
    choices: [
      {
        id: 'roof',
        label: L('Fix the roof', 'Çatıyı yaptır'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Nobody thanks you for a dry corridor. The science teacher sulks until summer.', 'Kuru bir koridor için kimse teşekkür etmez. Fen öğretmeni yaz gelene kadar surat astı.');
        },
      },
      {
        id: 'lab',
        label: L('Build the lab and pray for a dry winter', 'Laboratuvarı kur, kurak bir kış için dua et'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 6);
            return c.t('A dry winter. The pupils grew crystals and one of them won the regional science fair.', 'Kış kurak geçti. Öğrenciler kristal yetiştirdi, biri il bilim fuarını kazandı.') + promo(c);
          }
          c.h.stat('happiness', -5);
          return c.t('It rained in November. Directly onto the new lab, through a ceiling nobody had checked.', 'Kasımda yağmur yağdı. Kimsenin bakmadığı bir tavandan doğruca yeni laboratuvara.');
        },
      },
      {
        id: 'fair',
        label: L('Hold a school fair to raise the rest', 'Kalanı için bir kermes düzenle'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          c.h.stat('health', -1);
          return c.t('Three weekends, four hundred pastries and one raffle later, the roof is fixed and the lab has two new microscopes.', 'Üç hafta sonu, dört yüz poğaça ve bir piyango sonra çatı tamir edildi, laboratuvara da iki yeni mikroskop geldi.');
        },
        tone: 'good',
      },
    ],
  },
  // ================================================================ doctor
  {
    id: 'base.job_doctor_printout',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: onAny('doctor'),
    title: L('A patient arrives with a printout diagnosing himself with three rare diseases.', 'Bir hasta, kendine üç nadir hastalık teşhisi koyduğu çıktılarla geldi.'),
    text: L('He has highlighted the scariest parts. You have twelve minutes and a waiting room.', 'En korkutucu kısımların altını çizmiş. Senin on iki dakikan ve dolu bir bekleme salonun var.'),
    choices: [
      {
        id: 'read',
        label: L('Go through it with him, line by line', 'Onunla satır satır üzerinden geç'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('By page four he was laughing at himself. It was a pulled muscle. He left you a five-star review that mentions your patience twice.', 'Dördüncü sayfada kendi kendine gülmeye başlamıştı. Kas çekilmesiymiş. Sabrından iki kez söz eden beş yıldızlı bir yorum bıraktı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'tests',
        label: L('Order the tests to put his mind at rest', 'İçi rahat etsin diye tahlilleri iste'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('All clear. He was relieved for a week, then came back with a new printout.', 'Hepsi temiz çıktı. Bir hafta rahatladı, sonra yeni bir çıktıyla geri geldi.');
        },
      },
      {
        id: 'dismiss',
        label: L('Tell him to stop reading the internet', 'İnternette okumayı bırakmasını söyle'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('He went to another doctor, who told him the same thing more slowly, and got the credit.', 'Başka bir doktora gitti; o da aynı şeyi daha yavaş söyledi ve bütün övgüyü topladı.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_doctor_family_rash',
    category: 'work',
    minAge: 24,
    weight: 14,
    maxPerLife: 1,
    when: onAny('doctor'),
    title: L('At a family dinner, your aunt lifts her sleeve: "Just a quick look?"', 'Aile yemeğinde halan kolunu sıvıyor: "Şuna bir bakıver?"'),
    text: L('Behind her, an uncle is already loosening his collar. A cousin has a knee.', 'Arkasında bir amca şimdiden yakasını açıyor. Bir kuzenin de dizi var.'),
    choices: [
      {
        id: 'clinic',
        label: L('Hold a small clinic between courses', 'Yemekler arasında küçük bir muayene saati aç'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          c.h.stat('health', -1);
          return c.t('Seven patients, one cold dinner. Your aunt told everyone you are the best doctor in the country.', 'Yedi hasta, bir soğuk yemek. Halan herkese ülkenin en iyi doktorunun sen olduğunu anlattı.');
        },
        tone: 'good',
      },
      {
        id: 'appt',
        label: L('Tell her to book a proper appointment', 'Düzgünce randevu almasını söyle'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('She said you have changed since you got rich. You are not rich. You did eat your dinner warm.', 'Zengin olunca değiştiğini söyledi. Zengin değilsin. Ama yemeğini sıcak yedin.');
        },
      },
      {
        id: 'joke',
        label: L('Prescribe dessert for everyone', 'Herkese tatlı reçete et'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Laughter, baklava, and nobody asked again all evening. The rash was nothing. You checked it at the door anyway.', 'Kahkaha, baklava ve akşam boyu kimse bir şey sormadı. Kızarıklık bir şey değildi. Yine de kapıda baktın.');
        },
      },
    ],
  },
  {
    id: 'base.job_doctor_seaside_congress',
    category: 'work',
    minAge: 30,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('doctor')(c) && c.p.jobLevel >= 2,
    title: L('A drug rep invites you to a "congress" at a seaside hotel, all expenses paid.', 'Bir ilaç mümessili seni deniz kenarında bir otelde, her şey dahil bir "kongreye" çağırıyor.'),
    text: L('There is one talk on the programme. It is about the rep\'s new drug.', 'Programda tek bir konuşma var. Mümessilin yeni ilacı hakkında.'),
    choices: [
      {
        id: 'decline',
        label: L('Decline politely', 'Kibarca reddet'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('You spent the weekend at home. Your prescriptions remain yours alone.', 'Hafta sonunu evde geçirdin. Reçetelerin yalnızca sana ait.');
        },
      },
      {
        id: 'real',
        label: L('Go to a real congress instead, on your own money', 'Onun yerine kendi paranla gerçek bir kongreye git'),
        resolve: (c) => {
          const amt = cash(c, -600);
          c.h.stat('smarts', 3);
          c.h.stat('happiness', 2);
          return c.t(`It cost you ${amt}. You came back with three new ideas and a colleague who now sends you his hardest cases.`, `Sana ${amt} patladı. Üç yeni fikir ve sana en zor vakalarını gönderen bir meslektaşla döndün.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'beach',
        label: L('Go. Sit through the talk. Enjoy the beach.', 'Git. Konuşmayı dinle. Plajın tadını çıkar.'),
        resolve: (c) => {
          if (c.rng.chance(0.7)) {
            c.h.stat('happiness', 5);
            c.h.stat('health', 2);
            return c.t('Sun, sea and one very long slide show. You came back tanned and slightly guilty.', 'Güneş, deniz ve çok uzun bir slayt gösterisi. Bronzlaşmış ve hafifçe vicdan azabıyla döndün.');
          }
          c.h.stat('happiness', -5);
          return c.t('A newspaper ran photos of the "congress" pool. You are in the background, holding a drink with an umbrella in it.', 'Bir gazete "kongre" havuzunun fotoğraflarını bastı. Arka plandasın, elinde şemsiyeli bir içkiyle.');
        },
      },
    ],
  },
  // ================================================================ vet
  {
    id: 'base.job_vet_sock',
    category: 'work',
    minAge: 22,
    weight: 14,
    maxPerLife: 1,
    when: onAny('vet'),
    title: L('A labrador has eaten a sock. Possibly two. The owner is not sure.', 'Bir labrador çorap yemiş. Belki iki tane. Sahibi emin değil.'),
    text: L('The dog wags its tail with total confidence. The owner is in tears.', 'Köpek kendinden son derece emin, kuyruk sallıyor. Sahibi gözyaşları içinde.'),
    choices: [
      {
        id: 'xray',
        label: L('X-ray first, then decide', 'Önce röntgen, sonra karar'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('Two socks and a hair tie, removed cleanly. The owner framed the X-ray. The dog has already eaten the frame\'s string.', 'İki çorap ve bir toka, temizce çıkarıldı. Sahibi röntgeni çerçeveletti. Köpek çerçevenin ipini çoktan yedi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'wait',
        label: L('Wait and watch for a day', 'Bir gün bekleyip izle'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('Nature took its course in the back garden at seven the next morning. The owner sent you a photo. You did not need the photo.', 'Doğa ertesi sabah yedide arka bahçede işini gördü. Sahibi sana fotoğraf yolladı. Fotoğrafa gerek yoktu.');
        },
      },
      {
        id: 'vomit',
        label: L('Make him bring it up now', 'Hemen kusturalım'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('One sock came out, on your shoes. The second is still a mystery. The dog is delighted with the day.', 'Bir çorap çıktı, ayakkabılarının üstüne. İkincisi hâlâ muamma. Köpek günden çok memnun.');
        },
      },
    ],
  },
  {
    id: 'base.job_vet_old_cat_bill',
    category: 'work',
    minAge: 28,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('vet')(c) && c.p.jobLevel >= 2,
    title: L('A pensioner cannot pay for his old cat\'s operation. The cat is his only company.', 'Bir emekli, yaşlı kedisinin ameliyat parasını ödeyemiyor. Kedi onun tek arkadaşı.'),
    text: L('You decide the clinic\'s discounts now. The accountant has asked you to stop deciding them so often.', 'Kliniğin indirimlerine artık sen karar veriyorsun. Muhasebeci bu kadar sık karar vermemeni rica etti.'),
    choices: [
      {
        id: 'free',
        label: L('Do it for free', 'Ücretsiz yap'),
        resolve: (c) => {
          const amt = cash(c, -300);
          c.h.stat('happiness', 7);
          return c.t(
            `The clinic ate ${amt} of it and so did your bonus. The cat lived four more years. ${inTr(c) ? 'Every bayram he brings you lokum.' : 'Every New Year he brings you a box of chocolates.'}`,
            `${amt} kadarını klinik, o kadarını da senin primin karşıladı. Kedi dört yıl daha yaşadı. ${inTr(c) ? 'Adam her bayram sana lokum getiriyor.' : 'Adam her yılbaşı sana bir kutu çikolata getiriyor.'}`,
          );
        },
        tone: 'good',
      },
      {
        id: 'plan',
        label: L('Offer a payment plan', 'Taksit seçeneği sun'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('Twelve months, paid on the dot, always in an envelope with a drawing of the cat.', 'On iki taksit, hepsi gününde; hep içinde kedinin resmi olan bir zarfla.');
        },
      },
      {
        id: 'refuse',
        label: L('The clinic cannot do charity', 'Klinik hayır kurumu değil'),
        resolve: (c) => {
          c.h.stat('happiness', -5);
          return c.t('He thanked you and carried the box out slowly. You thought about it every night that week.', 'Teşekkür etti ve kutuyu yavaş yavaş dışarı taşıdı. O hafta her gece aklına geldi.');
        },
        tone: 'bad',
      },
    ],
  },
  // ================================================================ pilot
  {
    id: 'base.job_pilot_fog',
    category: 'work',
    minAge: 21,
    weight: 14,
    maxPerLife: 1,
    when: onAny('pilot'),
    title: L('Thick fog at the destination, and fuel for one try plus a diversion.', 'Varış noktasında yoğun sis var; yakıt bir deneme ve bir yedek meydana yetiyor.'),
    text: L('The tower reports visibility right at the limit. Behind the door, a hundred and sixty people want to get home.', 'Kule görüşün tam sınırda olduğunu bildiriyor. Kapının arkasında eve dönmek isteyen yüz altmış kişi var.'),
    choices: [
      {
        id: 'try',
        label: L('Fly the approach and see', 'Yaklaşmayı yap, bakalım'),
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 6);
            return c.t('The runway lights appeared at exactly the right height. A smooth landing. Somebody in row 9 started the applause.', 'Pist ışıkları tam olması gereken yükseklikte belirdi. Yumuşak bir iniş. Dokuzuncu sıradan biri alkışı başlattı.') + promo(c);
          }
          c.h.stat('happiness', -3);
          return c.t('Nothing at the minimum. Go-around, then the diversion after all, with less fuel and more sweat.', 'Karar irtifasında hiçbir şey yok. Pas geçiş, ardından yine yedek meydan; daha az yakıt, daha çok terle.');
        },
      },
      {
        id: 'divert',
        label: L('Divert now', 'Hemen yedek meydana dön'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Three hours on a bus for the passengers and a lot of looks. The safety report called it textbook.', 'Yolculara üç saat otobüs ve bolca bakış. Emniyet raporu ders kitabı gibi bir karar dedi.');
        },
        tone: 'good',
      },
      {
        id: 'hold',
        label: L('Hold for twenty minutes and hope it lifts', 'Yirmi dakika bekleme paterninde kal, belki açılır'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('It lifted in eighteen. You landed with fuel to spare and a captain who said "nice" once, which is a lot.', 'On sekiz dakikada açıldı. Yakıt payıyla indin; kaptan bir kere "güzel" dedi, ki bu çok demek.');
        },
      },
    ],
  },
  {
    id: 'base.job_pilot_fo_landing',
    category: 'work',
    minAge: 28,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('pilot')(c) && c.p.jobLevel >= 2,
    title: L('Your young first officer asks to fly the landing in a gusty crosswind.', 'Genç ikinci pilotun, sert yan rüzgârda inişi kendisinin yapmasını istiyor.'),
    text: L('You remember asking the same thing once. You remember the answer, too.', 'Bir zamanlar aynı şeyi senin de sorduğunu hatırlıyorsun. Aldığın cevabı da.'),
    choices: [
      {
        id: 'let',
        label: L('Let her, hands near the controls', 'Bırak yapsın, ellerin kumandaya yakın'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('Firm, straight, on the centre line. She grinned all the way to the gate. You said nothing, which she understood as praise.', 'Sert ama dümdüz, tam orta çizgide. Kapıya kadar sırıttı. Sen hiçbir şey demedin; o bunu övgü olarak anladı.');
        },
        tone: 'good',
      },
      {
        id: 'self',
        label: L('Take it yourself; next time is hers', 'Bu sefer sen in, gelecek sefer onun'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('A tidy landing. She watched every move. Next week, in calm air, she nailed it.', 'Temiz bir iniş. Her hareketini izledi. Ertesi hafta, sakin havada, kusursuz indirdi.');
        },
      },
      {
        id: 'brief',
        label: L('Let her, after a ten-minute crosswind briefing', 'On dakikalık bir yan rüzgâr brifinginden sonra bırak'),
        resolve: (c) => {
          if (c.rng.chance(0.7)) {
            c.h.stat('happiness', 4);
            return c.t('She landed it exactly as you described. Your briefing is now quoted in the crew room.', 'Tam anlattığın gibi indirdi. Brifingin artık ekip odasında alıntılanıyor.');
          }
          c.h.stat('happiness', -2);
          return c.t('A bounce the passengers will remember and the airline will not. You talked it through over a long tea.', 'Yolcuların hatırlayacağı, şirketin unutacağı bir sekme. Uzun bir çay eşliğinde üzerine konuştunuz.');
        },
      },
    ],
  },
  // ================================================================ dentist
  {
    id: 'base.job_dentist_fridge_white',
    category: 'work',
    minAge: 23,
    weight: 14,
    maxPerLife: 1,
    when: onAny('dentist'),
    title: L('A patient wants his teeth whitened to the shade of a new fridge.', 'Bir hasta dişlerinin yeni buzdolabı beyazlığında olmasını istiyor.'),
    text: L('He has brought a paint sample. It says "Arctic". He will pay whatever it costs.', 'Yanında bir boya kartelası getirmiş. Üstünde "Kutup Beyazı" yazıyor. Ne tutarsa ödeyecek.'),
    choices: [
      {
        id: 'natural',
        label: L('Talk him down to a natural white', 'Onu doğal bir beyaza ikna et'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('He left two shades lighter and looking like himself. His wife sent you flowers.', 'İki ton açılmış ve yine kendisine benzeyerek çıktı. Karısı sana çiçek gönderdi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'arctic',
        label: L('Arctic it is', 'Kutup Beyazı olsun'),
        resolve: (c) => {
          const amt = cash(c, 500);
          c.h.stat('happiness', -1);
          return c.t(`You earned ${amt}. In photos his smile now arrives slightly before he does.`, `${amt} kazandın. Fotoğraflarda artık önce gülüşü, sonra kendisi geliyor.`);
        },
      },
      {
        id: 'no',
        label: L('Refuse', 'Reddet'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('He went to the clinic down the road. You see his teeth from across the street sometimes. They glow.', 'Yolun aşağısındaki kliniğe gitti. Bazen karşı kaldırımdan dişlerini görüyorsun. Parlıyorlar.');
        },
      },
    ],
  },
  {
    id: 'base.job_dentist_chain_offer',
    category: 'work',
    minAge: 35,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('dentist')(c) && c.p.jobLevel >= 3,
    title: L('A dental chain wants to buy your practice and keep you on as a "partner".', 'Bir diş kliniği zinciri muayenehaneni satın alıp seni "ortak" olarak tutmak istiyor.'),
    text: L('The cheque is large. The contract mentions targets, and the word "upselling" four times.', 'Çek büyük. Sözleşmede hedeflerden ve dört kez "ek satış" kelimesinden bahsediliyor.'),
    choices: [
      {
        id: 'sell',
        label: L('Sell', 'Sat'),
        resolve: (c) => {
          const amt = cash(c, 40000);
          c.h.stat('happiness', -2);
          return c.t(`${amt} in your account. Your chair now has a logo on it, and a monthly crown quota.`, `Hesabına ${amt} yattı. Koltuğunda artık bir logo var, bir de aylık kaplama kotası.`);
        },
      },
      {
        id: 'keep',
        label: L('Keep your name on the door', 'Kapıdaki adın kalsın'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('Your patients stayed, some for thirty years. The chain opened a branch across the street. Your waiting room is still full.', 'Hastaların kaldı, bazıları otuz yıldır gelir. Zincir karşı kaldırıma şube açtı. Bekleme salonun hâlâ dolu.');
        },
        tone: 'good',
      },
      {
        id: 'haggle',
        label: L('Negotiate: no targets, or no deal', 'Pazarlık et: hedef yoksa olur'),
        resolve: (c) => {
          if (c.rng.chance(0.4)) {
            const amt = cash(c, 30000);
            c.h.stat('happiness', 4);
            return c.t(`They agreed, to your surprise. ${amt}, and you treat people the way you always did.`, `Şaşırtıcı biçimde kabul ettiler. ${amt}, üstelik hastalara hep baktığın gibi bakmaya devam ediyorsun.`);
          }
          c.h.stat('happiness', 1);
          return c.t('They walked. You felt oddly relieved, and you bought a new chair for the practice.', 'Masadan kalktılar. Garip bir rahatlama hissettin ve muayenehaneye yeni bir koltuk aldın.');
        },
      },
    ],
  },
  // ================================================================ lab_tech
  {
    id: 'base.job_lab_tech_centrifuge',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('lab_tech'),
    title: L('At three in the morning the centrifuge starts walking across the bench.', 'Gece üçte santrifüj tezgâhın üstünde yürümeye başladı.'),
    text: L('It is thumping like a washing machine on spin. Twenty-four patients\' samples are inside.', 'Sıkma programındaki çamaşır makinesi gibi gümlüyor. İçinde yirmi dört hastanın numunesi var.'),
    choices: [
      {
        id: 'stop',
        label: L('Stop it and rebalance the tubes', 'Durdur, tüpleri yeniden dengele'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('One tube had no partner opposite. Fixed in a minute, every sample saved. The day shift found a note: "balance your tubes" underlined twice.', 'Bir tüpün karşısı boş kalmış. Bir dakikada düzeldi, bütün numuneler kurtuldu. Gündüz ekibi iki kez altı çizilmiş bir not buldu: "tüplerinizi dengeleyin".') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'hold',
        label: L('Hold it down until the cycle ends', 'Program bitene kadar bastır'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 1);
            return c.t('It finished. Your arms will hum until Thursday.', 'Bitti. Kolların perşembeye kadar titreyecek.');
          }
          c.h.stat('health', -2);
          return c.t('A tube cracked. You spent the rest of the night calling wards for new samples and nursing a bruised wrist.', 'Bir tüp çatladı. Gecenin geri kalanını servisleri arayıp yeni numune isteyerek ve morarmış bileğine bakarak geçirdin.');
        },
      },
      {
        id: 'run',
        label: L('Unplug it and use the old one', 'Fişini çek, eskisini kullan'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('The old one is slow and squeaks, but it has never once walked anywhere.', 'Eskisi yavaş ve gıcırdıyor, ama hayatında bir kere bile bir yere yürümedi.');
        },
      },
    ],
  },
  {
    id: 'base.job_lab_tech_audit_gap',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('lab_tech')(c) && c.p.jobLevel >= 2,
    title: L('Accreditation inspectors come on Monday. The fridge temperature log has a gap in March.', 'Akreditasyon denetçileri pazartesi geliyor. Buzdolabı sıcaklık çizelgesinde mart ayında boşluk var.'),
    text: L('Eleven days, blank. Someone was on leave and someone else thought someone else was doing it.', 'On bir gün, bomboş. Biri izindeydi, başka biri de bunu başka birinin yaptığını sanmış.'),
    choices: [
      {
        id: 'truth',
        label: L('Show the gap and the fix you put in place', 'Boşluğu ve aldığın önlemi göster'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('The inspector liked the new alarm more than she disliked the gap. Passed, with a note praising "a culture of honesty".', 'Denetçi yeni alarmı, boşluğu sevmediğinden daha çok sevdi. Geçtiniz; raporda bir de "dürüstlük kültürü" övgüsü var.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'fill',
        label: L('Fill in the numbers. They were probably fine.', 'Rakamları doldur. Muhtemelen normaldi.'),
        resolve: (c) => {
          if (c.rng.chance(0.3)) {
            fire(c);
            return c.t('The fridge has its own digital record. The inspector compared them. You were asked to clear your desk.', 'Buzdolabının kendi dijital kaydı varmış. Denetçi karşılaştırdı. Masanı toplaman istendi.');
          }
          c.h.stat('happiness', -3);
          return c.t('Nobody noticed. You still think about it every time you sign the log.', 'Kimse fark etmedi. Çizelgeyi her imzaladığında yine de aklına geliyor.');
        },
        tone: 'bad',
      },
      {
        id: 'weekend',
        label: L('Spend the weekend checking everything else', 'Hafta sonunu geri kalan her şeyi kontrol ederek geçir'),
        resolve: (c) => {
          c.h.stat('health', -2);
          c.h.stat('smarts', 1);
          return c.t('You found two more small problems and fixed them. Monday went fine. Sunday did not exist.', 'İki küçük sorun daha bulup düzelttin. Pazartesi iyi geçti. Pazar diye bir gün olmadı.');
        },
      },
    ],
  },
  // ================================================================ paramedic
  {
    id: 'base.job_paramedic_sixth_floor',
    category: 'work',
    minAge: 19,
    weight: 14,
    maxPerLife: 1,
    when: onAny('paramedic'),
    title: L('Sixth floor, no lift, and the patient weighs a hundred and forty kilos.', 'Altıncı kat, asansör yok ve hasta yüz kırk kilo.'),
    text: L('He is stable, apologetic and offering everyone tea. The stairs are narrow and turn twice.', 'Durumu stabil; çok mahcup ve herkese çay ikram ediyor. Merdivenler dar ve iki kere dönüyor.'),
    choices: [
      {
        id: 'carry',
        label: L('Carry him down in the stair chair', 'Merdiven sandalyesiyle indir'),
        resolve: (c) => {
          c.h.stat('health', -2);
          c.h.stat('happiness', 4);
          return c.t('Six floors, two neighbours helping on the turns, zero bumps. He sent a cake to the station.', 'Altı kat, dönemeçlerde yardım eden iki komşu, sıfır çarpma. İstasyona pasta yolladı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'fire',
        label: L('Call the fire brigade for a lift', 'İtfaiyeden destek iste'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('They came, they lifted, they made jokes. It took an hour longer and nobody\'s back paid for it.', 'Geldiler, kaldırdılar, espri yaptılar. Bir saat uzun sürdü ama kimsenin beli bedel ödemedi.');
        },
      },
      {
        id: 'walk',
        label: L('Let him walk down slowly between you', 'İkinizin arasında yavaşça yürüyerek insin'),
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 2);
            return c.t('Slow and steady. He told you his whole life story by the second floor.', 'Ağır ağır, sağlam sağlam. İkinci kata gelmeden bütün hayat hikâyesini anlattı.');
          }
          c.h.stat('happiness', -3);
          return c.t('He got dizzy on the fourth floor and sat down on you. Everyone is fine. Your knee is less fine.', 'Dördüncü katta başı döndü ve senin üstüne oturdu. Herkes iyi. Dizin o kadar iyi değil.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_paramedic_rally_driver',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('paramedic')(c) && c.p.jobLevel >= 2,
    title: L('Your new ambulance driver takes corners like a rally champion.', 'Yeni ambulans şoförün virajları ralli şampiyonu gibi alıyor.'),
    text: L('Arrival times are excellent. In the back, the crew are holding on to the ceiling.', 'Varış süreleri harika. Arkada ekip tavana tutunuyor.'),
    choices: [
      {
        id: 'talk',
        label: L('Ride in the back with him driving, then talk', 'Arkada bir tur yap, sonra konuş'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Ten minutes in the back with a dummy patient changed his driving forever. "Smooth is fast," he says now, to everyone.', 'Bir mankenle arkada geçen on dakika şoförlüğünü kökten değiştirdi. Artık herkese "Yumuşak olan hızlıdır," diyor.');
        },
        tone: 'good',
      },
      {
        id: 'report',
        label: L('Write him up', 'Tutanak tut'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('He slowed down and stopped saying good morning. The crew are safer and slightly colder.', 'Yavaşladı ve günaydın demeyi bıraktı. Ekip daha güvende, biraz da daha soğuk.');
        },
      },
      {
        id: 'leave',
        label: L('Leave it; times are what count', 'Boş ver, önemli olan süre'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 1);
            return c.t('Nothing happened. The station\'s numbers were the best in the district.', 'Hiçbir şey olmadı. İstasyonun rakamları ilçenin en iyisiydi.');
          }
          c.h.stat('happiness', -5);
          return c.t('He clipped a parked car on the way to a call. The report has your name on it as team lead.', 'Bir vakaya giderken park etmiş bir arabayı sıyırdı. Raporda ekip sorumlusu olarak senin adın yazıyor.');
        },
        tone: 'bad',
      },
    ],
  },
  // ================================================================ pharmacist
  {
    id: 'base.job_pharmacist_handwriting',
    category: 'work',
    minAge: 22,
    weight: 14,
    maxPerLife: 1,
    when: onAny('pharmacist'),
    title: L('A prescription in handwriting that looks like a heart monitor.', 'Kalp monitörü çizgisine benzeyen bir el yazısıyla yazılmış bir reçete.'),
    text: L('It could be two very different drugs. The patient is in a hurry and has a taxi waiting.', 'İki çok farklı ilaç olabilir. Hasta acele ediyor, kapıda taksi bekliyor.'),
    choices: [
      {
        id: 'call',
        label: L('Call the doctor', 'Doktoru ara'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('It was the second one. The first would have been a disaster. The doctor said "sorry" and you heard him mean it.', 'İkincisiymiş. Birincisi felaket olurdu. Doktor "kusura bakmayın" dedi ve gerçekten öyle demek istediğini duydun.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'guess',
        label: L('Guess from the dose and the patient', 'Dozdan ve hastadan tahmin et'),
        resolve: (c) => {
          if (c.rng.chance(0.7)) {
            c.h.stat('happiness', 1);
            return c.t('You guessed right. You also checked again that evening, twice.', 'Doğru tahmin ettin. Akşam bir daha kontrol ettin yine de; iki kere.');
          }
          c.h.stat('happiness', -5);
          return c.t('Wrong guess. You caught it when the patient phoned with a question. Nobody was hurt; you aged a year.', 'Yanlış tahmin. Hasta bir soru sormak için arayınca fark ettin. Kimseye bir şey olmadı; sen bir yaş yaşlandın.');
        },
        tone: 'bad',
      },
      {
        id: 'back',
        label: L('Send her back for a readable one', 'Okunaklı bir reçete için geri gönder'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('The taxi meter ran. She muttered about you all the way back to the clinic, and was right not to be poisoned.', 'Taksimetre işledi. Kliniğe dönene kadar sana söylendi; ama zehirlenmemekte haklıydı.');
        },
      },
    ],
  },
  {
    id: 'base.job_pharmacist_new_year_duty',
    category: 'work',
    minAge: 28,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('pharmacist')(c) && c.p.jobLevel >= 2,
    title: L('Your pharmacy is on night duty on New Year\'s Eve.', 'Eczanen yılbaşı gecesi nöbetçi.'),
    text: L('Last time it was hangover remedies, one broken wrist and a man who wanted plasters for his feelings.', 'Geçen sefer akşamdan kalmalık ilaçları, bir kırık bilek ve duyguları için yara bandı isteyen bir adam vardı.'),
    choices: [
      {
        id: 'self',
        label: L('Work the night yourself', 'Geceyi kendin tut'),
        resolve: (c) => {
          const amt = cash(c, 400);
          c.h.stat('happiness', 2);
          return c.t(`${amt} through the hatch by morning. At midnight a family on their way to a party brought you a slice of cake.`, `Sabaha kadar nöbet penceresinden ${amt} geçti. Gece yarısı partiye giden bir aile sana bir dilim pasta uzattı.`);
        },
        tone: 'good',
      },
      {
        id: 'hire',
        label: L('Pay a young pharmacist to cover it', 'Genç bir eczacıya parasını verip tutsun'),
        resolve: (c) => {
          const amt = cash(c, -200);
          c.h.stat('happiness', 4);
          return c.t(`It cost you ${amt}. You counted down with your family. She called twice with questions, both good ones.`, `Sana ${amt} patladı. Geri sayımı ailenle yaptın. O iki kere soru sormak için aradı; ikisi de yerinde sorulardı.`);
        },
      },
      {
        id: 'party',
        label: L('Bring the party to the pharmacy', 'Partiyi eczaneye getir'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('Your family brought food and a speaker, kept low. A customer at 2 a.m. said it was the nicest pharmacy he had ever been in.', 'Ailen yemek ve kısık sesli bir hoparlör getirdi. Gece ikide gelen bir müşteri girdiği en güzel eczane olduğunu söyledi.');
        },
      },
    ],
  },
  // ================================================================ psychologist
  {
    id: 'base.job_psychologist_dinner_party',
    category: 'work',
    minAge: 23,
    weight: 14,
    maxPerLife: 1,
    when: onAny('psychologist'),
    title: L('At a dinner party, everyone wants you to "analyse" the host.', 'Bir akşam yemeğinde herkes ev sahibini "analiz etmeni" istiyor.'),
    text: L('The host is laughing along. The host is also clearing plates a bit too hard.', 'Ev sahibi de gülüyor. Ama tabakları biraz fazla sert topluyor.'),
    choices: [
      {
        id: 'decline',
        label: L('"I only work with an appointment"', '"Ben randevusuz çalışmam"'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('A laugh, a change of subject. The host gave you the biggest slice of dessert.', 'Bir kahkaha, bir konu değişikliği. Ev sahibi tatlının en büyük dilimini sana verdi.');
        },
        tone: 'good',
      },
      {
        id: 'play',
        label: L('Play along with a harmless joke', 'Zararsız bir şakayla oyuna katıl'),
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 3);
            return c.t('"He clearly loves cutlery." Big laugh. Everybody moved on.', '"Belli ki çatal bıçağa düşkün." Büyük kahkaha. Herkes konuyu geçti.');
          }
          c.h.stat('happiness', -3);
          return c.t('The joke landed somewhere real. The host went quiet in the kitchen and the evening ended early.', 'Şaka gerçek bir yere değdi. Ev sahibi mutfakta sustu ve akşam erken bitti.');
        },
      },
      {
        id: 'kitchen',
        label: L('Help the host in the kitchen instead', 'Onun yerine mutfakta ev sahibine yardım et'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Over the washing-up he told you he had a hard year. You just listened. No charge.', 'Bulaşık yıkarken zor bir yıl geçirdiğini anlattı. Sadece dinledin. Ücretsiz.');
        },
      },
    ],
  },
  {
    id: 'base.job_psychologist_burnout',
    category: 'work',
    minAge: 30,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('psychologist')(c) && c.p.jobLevel >= 2,
    title: L('Your best therapist is burning out and still says yes to every case.', 'En iyi terapistin tükeniyor ve hâlâ her vakaya evet diyor.'),
    text: L('She tells clients to set boundaries. Her own calendar has none.', 'Danışanlarına sınır koymayı öğütlüyor. Kendi takviminde hiç sınır yok.'),
    choices: [
      {
        id: 'leave',
        label: L('Send her on two weeks\' leave', 'İki haftalık izne gönder'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          c.h.stat('health', -1);
          return c.t('You covered four of her cases yourself. She came back sleeping again and thanked you without words.', 'Dört vakasını sen üstlendin. Yeniden uyuyabilir hâlde döndü ve sana tek kelime etmeden teşekkür etti.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'cap',
        label: L('Cap her caseload quietly', 'Vaka sayısına sessizce sınır koy'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('She noticed within a day and was furious, then relieved, in that order.', 'Bir gün içinde fark etti; önce öfkelendi, sonra rahatladı; bu sırayla.');
        },
      },
      {
        id: 'trust',
        label: L('Trust her judgement', 'Onun kararına güven'),
        resolve: (c) => {
          c.h.stat('happiness', -4);
          return c.t('She handed in her notice in March. The note said she loved the clinic. She had nothing left to love it with.', 'Martta istifasını verdi. Notunda kliniği sevdiğini yazmıştı. Sevecek gücü kalmamıştı.');
        },
        tone: 'bad',
      },
    ],
  },
  // ================================================================ physio
  {
    id: 'base.job_physio_homework',
    category: 'work',
    minAge: 21,
    weight: 14,
    maxPerLife: 1,
    when: onAny('physio'),
    title: L('Your patient swears he did his exercises. His knee says otherwise.', 'Hastan egzersizlerini yaptığına yemin ediyor. Dizi başka şey söylüyor.'),
    text: L('He also cannot name a single one of them.', 'Üstelik bir tanesinin bile adını sayamıyor.'),
    choices: [
      {
        id: 'video',
        label: L('Film the routine on his phone', 'Hareketleri telefonuna videoyla çek'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('He did them every night with you on his screen. His grandchildren learned them too. The knee is grateful.', 'Her gece ekrandaki seninle birlikte yaptı. Torunları da öğrendi. Diz minnettar.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'again',
        label: L('Go through them again, slowly', 'Hepsini bir daha, yavaşça göster'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Third time explaining. Fourth session was better. Progress is progress.', 'Üçüncü kez anlattın. Dördüncü seans daha iyiydi. İlerleme ilerlemedir.');
        },
      },
      {
        id: 'stern',
        label: L('Tell him straight: no exercises, no knee', 'Açıkça söyle: egzersiz yoksa diz de yok'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 2);
            return c.t('It worked. He was scared into a routine.', 'İşe yaradı. Korkup düzene girdi.');
          }
          c.h.stat('happiness', -2);
          return c.t('He was offended and moved to another clinic, where he also does not do his exercises.', 'Alındı ve başka bir kliniğe geçti; orada da egzersiz yapmıyor.');
        },
      },
    ],
  },
  {
    id: 'base.job_physio_pool_or_staff',
    category: 'work',
    minAge: 30,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('physio')(c) && c.p.jobLevel >= 2,
    title: L('The centre can fund a hydrotherapy pool or two more therapists.', 'Merkezin bütçesi ya bir hidroterapi havuzuna ya da iki terapiste daha yetiyor.'),
    text: L('The waiting list is three months long. The pool would be the only one in the district.', 'Bekleme listesi üç ay. Havuz ilçedeki tek havuz olur.'),
    choices: [
      {
        id: 'staff',
        label: L('Hire the therapists', 'Terapistleri al'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('The waiting list fell to three weeks. Nobody writes about short waiting lists, but people stopped crying at reception.', 'Bekleme listesi üç haftaya indi. Kısa bekleme listeleri haber olmaz ama resepsiyonda ağlayanlar azaldı.');
        },
        tone: 'good',
      },
      {
        id: 'pool',
        label: L('Build the pool', 'Havuzu yaptır'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 5);
            return c.t('The local paper came. Patients from three towns over now ask for you. The district gave you funding for one more therapist.', 'Yerel gazete geldi. Üç kasaba öteden hastalar artık seni soruyor. İl de bir terapist daha için kaynak verdi.') + promo(c);
          }
          c.h.stat('happiness', -3);
          return c.t('A lovely pool, and the same three-month list. The staff swim in it on Fridays, guiltily.', 'Harika bir havuz ve aynı üç aylık liste. Ekip cuma günleri vicdan azabıyla içinde yüzüyor.');
        },
      },
    ],
  },
  // ================================================================ midwife
  {
    id: 'base.job_midwife_father_faints',
    category: 'work',
    minAge: 20,
    weight: 14,
    maxPerLife: 1,
    when: onAny('midwife'),
    title: L('The father is filming, narrating, and about to faint.', 'Baba hem video çekiyor hem anlatıyor hem de bayılmak üzere.'),
    text: L('He has gone the colour of the wall. The mother has noticed and is not pleased.', 'Duvarla aynı renge döndü. Anne fark etti ve hiç memnun değil.'),
    choices: [
      {
        id: 'job',
        label: L('Give him a job: count her breaths with her', 'Ona bir görev ver: annenin nefeslerini onunla say'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('He counted, she breathed, the baby arrived. He cried more than the baby. The video is just of the ceiling.', 'O saydı, anne nefes aldı, bebek geldi. Baba bebekten çok ağladı. Videoda yalnızca tavan var.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'chair',
        label: L('Sit him down in the corner with water', 'Köşede bir sandalyeye oturt, su ver'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('He missed the moment by ten seconds and has asked you to describe it twice since.', 'Anı on saniyeyle kaçırdı ve o günden beri sana iki kere anlattırdı.');
        },
      },
      {
        id: 'ignore',
        label: L('Focus on the mother; he is an adult', 'Anneye odaklan; adam yetişkin'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 2);
            return c.t('He held on. Barely. The mother says she will be bringing her sister next time.', 'Dayandı. Zar zor. Anne bir dahakine kız kardeşini getireceğini söylüyor.');
          }
          c.h.stat('happiness', -2);
          return c.t('He went down like a tree. Two patients for a minute. The baby, luckily, waited for nobody.', 'Ağaç gibi devrildi. Bir dakikalığına iki hastan oldu. Bebek, neyse ki kimseyi beklemedi.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_midwife_student_froze',
    category: 'work',
    minAge: 28,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('midwife')(c) && c.p.jobLevel >= 2,
    title: L('A student midwife froze during a hard delivery and wants to quit.', 'Stajyer bir ebe zor bir doğumda dondu kaldı ve bırakmak istiyor.'),
    text: L('Mother and baby are fine, because you stepped in. She is sitting in the locker room, still in her gloves.', 'Anne de bebek de iyi, çünkü sen devreye girdin. O hâlâ eldivenleriyle soyunma odasında oturuyor.'),
    choices: [
      {
        id: 'story',
        label: L('Tell her about the night you froze', 'Ona senin donup kaldığın geceyi anlat'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('She stayed. Years later she told a frozen student the same story, with your name in it.', 'Kaldı. Yıllar sonra donup kalan bir stajyere aynı hikâyeyi anlattı; içinde senin adınla.');
        },
        tone: 'good',
      },
      {
        id: 'shadow',
        label: L('Put her on easier births for a month', 'Bir ay daha kolay doğumlara ver'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('Confidence comes back slowly, one easy baby at a time.', 'Özgüven yavaş yavaş geri geliyor; her seferinde bir kolay bebekle.');
        },
      },
      {
        id: 'let',
        label: L('Let her go; not everyone is cut out for it', 'Bırak gitsin; bu iş herkese göre değil'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('She left for an office job. She sends a card every year on the anniversary of that night.', 'Bir ofis işine geçti. Her yıl o gecenin yıl dönümünde bir kart gönderiyor.');
        },
      },
    ],
  },
  // ================================================================ surgeon
  {
    id: 'base.job_surgeon_playlist',
    category: 'work',
    minAge: 25,
    weight: 14,
    maxPerLife: 1,
    when: onAny('surgeon'),
    title: L('Theatre playlist war: the anaesthetist wants silence, the nurses want pop.', 'Ameliyathanede müzik savaşı: anestezist sessizlik, hemşireler pop istiyor.'),
    text: L('It is a six-hour operation. Everyone is looking at you, the one holding the knife.', 'Altı saatlik bir ameliyat. Herkes neşteri tutana, sana bakıyor.'),
    choices: [
      {
        id: 'classical',
        label: L('Classical, quietly', 'Klasik müzik, kısık sesle'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Six hours, no complaints, a clean result. The anaesthetist hummed along by hour four.', 'Altı saat, hiç şikâyet yok, temiz bir sonuç. Dördüncü saatte anestezist de mırıldanıyordu.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'pop',
        label: L('Let the nurses choose', 'Hemşireler seçsin'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('The scrub nurse sang the chorus of every song. Morale was high. The anaesthetist wore earplugs.', 'Ameliyat hemşiresi her şarkının nakaratını söyledi. Moral yüksekti. Anestezist kulak tıkacı taktı.');
        },
      },
      {
        id: 'silence',
        label: L('Silence; it is surgery, not a party', 'Sessizlik; burası ameliyathane, düğün salonu değil'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Six hours of beeps and breathing. Flawless work, and a team that went home tired in a gloomy way.', 'Altı saat boyunca bip sesleri ve nefesler. Kusursuz iş; ama ekip eve kasvetli bir yorgunlukla gitti.');
        },
      },
    ],
  },
  {
    id: 'base.job_surgeon_robot',
    category: 'work',
    minAge: 32,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('surgeon')(c) && c.p.jobLevel >= 2,
    title: L('The hospital has bought a surgical robot and wants you to lead it.', 'Hastane bir cerrahi robot aldı ve başına senin geçmeni istiyor.'),
    text: L('It costs more than the building. The manual is in a box the size of a fridge.', 'Binadan pahalı. Kullanım kılavuzu buzdolabı büyüklüğünde bir kutuda.'),
    choices: [
      {
        id: 'learn',
        label: L('Train on it, nights and weekends', 'Geceleri, hafta sonları eğitimine gir'),
        resolve: (c) => {
          c.h.stat('smarts', 4);
          c.h.stat('health', -2);
          return c.t('Three months of practice on chicken breasts and sponges. Your robot programme is now the reason patients pick this hospital.', 'Üç ay tavuk göğsü ve süngerler üzerinde pratik. Robot programın artık hastaların bu hastaneyi seçme sebebi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'junior',
        label: L('Give it to a keen junior and supervise', 'Hevesli bir genç cerraha ver, sen denetle'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('She is brilliant with it. Your name is on the programme; hers is on the papers. Everyone is happy.', 'Robotta harikalar yaratıyor. Programda senin adın, makalelerde onunki var. Herkes memnun.');
        },
      },
      {
        id: 'refuse',
        label: L('Refuse; your hands are good enough', 'Reddet; ellerin yeterince iyi'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('A colleague took it on. Two years later, half the operations you used to do go to him.', 'Bir meslektaşın üstlendi. İki yıl sonra eskiden senin yaptığın ameliyatların yarısı ona gidiyor.');
        },
        tone: 'bad',
      },
    ],
  },
  // ================================================================ caregiver
  {
    id: 'base.job_caregiver_albums',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('caregiver'),
    title: L('The old lady you look after wants to go through forty years of photo albums with you.', 'Baktığın yaşlı kadın kırk yıllık fotoğraf albümlerini seninle birlikte karıştırmak istiyor.'),
    text: L('There are eleven albums. Your shift is four hours, and the laundry is waiting.', 'On bir albüm var. Mesain dört saat ve çamaşırlar bekliyor.'),
    choices: [
      {
        id: 'listen',
        label: L('Sit down and listen', 'Otur ve dinle'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('A wedding in a snowstorm, a husband who sang badly, a son who never calls. You did the laundry the next day.', 'Kar fırtınasında bir düğün, kötü şarkı söyleyen bir koca, hiç aramayan bir oğul. Çamaşırları ertesi gün yıkadın.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'scan',
        label: L('Offer to scan them for her family', 'Ailesi için taramayı teklif et'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('Her son finally called, to say thank you, and stayed on the phone with her for an hour.', 'Oğlu nihayet aradı; teşekkür etmek için. Sonra annesiyle bir saat telefonda kaldı.');
        },
      },
      {
        id: 'later',
        label: L('Promise "next time"', '"Bir dahaki sefere" de'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('The laundry is done. She asked again the next time, and the time after that.', 'Çamaşırlar bitti. Bir dahaki sefer yine sordu, ondan sonraki sefer de.');
        },
      },
    ],
  },
  {
    id: 'base.job_caregiver_freezer',
    category: 'work',
    minAge: 28,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('caregiver')(c) && c.p.jobLevel >= 2,
    title: L('Inspection tomorrow, and tonight the care home\'s kitchen freezer died.', 'Yarın denetim var ve bu gece bakımevinin mutfağındaki derin dondurucu bozuldu.'),
    text: L('Forty residents\' meals for the week, thawing. The repairman can come on Thursday.', 'Kırk sakinin bir haftalık yemeği çözülüyor. Tamirci perşembe gelebiliyor.'),
    choices: [
      {
        id: 'buy',
        label: L('Buy a new one tonight, sort the budget later', 'Bu gece yenisini al, bütçeyi sonra düşün'),
        resolve: (c) => {
          const amt = cash(c, -500);
          c.h.stat('happiness', 4);
          return c.t(`You fronted ${amt} until the board pays you back. The inspector noted "an exceptionally well-run kitchen".`, `Yönetim geri ödeyene kadar ${amt} cebinden çıktı. Denetçi rapora "son derece iyi yönetilen bir mutfak" yazdı.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'cook',
        label: L('Cook everything tonight with the staff', 'Ekiple bu gece her şeyi pişir'),
        resolve: (c) => {
          c.h.stat('health', -2);
          c.h.stat('happiness', 3);
          return c.t('A midnight cook-off. The residents had a feast for breakfast and talked about it for months.', 'Gece yarısı pişirme seferberliği. Sakinler kahvaltıda ziyafet çekti ve aylarca bundan bahsetti.');
        },
      },
      {
        id: 'truth',
        label: L('Tell the inspector exactly what happened', 'Denetçiye olanı aynen anlat'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('A minor note in the report, and a lot of thawed meat thrown away. Fair, but painful.', 'Raporda ufak bir not ve çöpe giden bolca çözülmüş et. Adil ama acı verici.');
        },
      },
    ],
  },
  // ================================================================ preschool
  {
    id: 'base.job_preschool_why',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('preschool'),
    title: L('A four-year-old has asked "why?" forty-one times since breakfast.', 'Dört yaşında bir çocuk kahvaltıdan beri kırk bir kez "neden?" diye sordu.'),
    text: L('You are now explaining why the sky does not fall down. He is waiting, with total trust.', 'Şimdi gökyüzünün neden düşmediğini anlatıyorsun. Sonsuz bir güvenle bekliyor.'),
    choices: [
      {
        id: 'answer',
        label: L('Answer every one, properly', 'Her birine düzgünce cevap ver'),
        resolve: (c) => {
          c.h.stat('smarts', 2);
          c.h.stat('happiness', 3);
          return c.t('By lunch you had covered gravity, clouds and why worms come out in the rain. You learned two things yourself.', 'Öğle yemeğine kadar yer çekimini, bulutları ve yağmurda solucanların neden çıktığını anlatmıştın. İki şeyi sen de öğrendin.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'back',
        label: L('Ask him back: "Why do you think?"', 'Ona geri sor: "Sence neden?"'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('His theory involved a giant holding the sky up with one finger. You have never heard a better one.', 'Teorisinde gökyüzünü tek parmağıyla tutan bir dev vardı. Daha iyisini hiç duymadın.');
        },
      },
      {
        id: 'song',
        label: L('Distract him with a song', 'Bir şarkıyla dikkatini dağıt'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('He sang along, then asked why the song is about a duck. Fair question.', 'Eşlik etti, sonra şarkının neden bir ördek hakkında olduğunu sordu. Haklı bir soru.');
        },
      },
    ],
  },
  {
    id: 'base.job_preschool_pickup_list',
    category: 'work',
    minAge: 25,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('preschool')(c) && c.p.jobLevel >= 2,
    title: L('A man comes to collect a child, but he is not on the pick-up list.', 'Bir adam çocuğu almaya geldi ama teslim listesinde adı yok.'),
    text: L('He says he is the uncle. The child is delighted to see him. The mother is not answering her phone.', 'Dayısı olduğunu söylüyor. Çocuk onu görünce çok sevindi. Anne telefonu açmıyor.'),
    choices: [
      {
        id: 'wait',
        label: L('Keep the child until you reach the mother', 'Anneye ulaşana kadar çocuğu bırakma'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('He was the uncle. He waited forty minutes, grumbling. The mother thanked you, and added him to the list.', 'Gerçekten dayısıymış. Söylene söylene kırk dakika bekledi. Anne teşekkür etti ve onu listeye ekletti.');
        },
        tone: 'good',
      },
      {
        id: 'id',
        label: L('Check his ID against the family file', 'Kimliğini aile dosyasıyla karşılaştır'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          c.h.stat('smarts', 1);
          return c.t('Same surname, same address as the grandmother on file. You still waited for the mother\'s text before letting them go.', 'Dosyadaki anneanneyle aynı soyadı, aynı adres. Yine de bırakmadan önce annenin mesajını bekledin.');
        },
      },
      {
        id: 'let',
        label: L('The child knows him; let them go', 'Çocuk onu tanıyor; bırak gitsinler'),
        resolve: (c) => {
          c.h.stat('happiness', -5);
          return c.t('It was the uncle, and it was fine. The mother was still livid, and the parents\' group chat was worse.', 'Dayısıymış, bir şey olmadı. Ama anne yine de küplere bindi; veli grubu daha da beterdi.');
        },
        tone: 'bad',
      },
    ],
  },
  // ================================================================ driving_instructor
  {
    id: 'base.job_driving_instructor_parallel',
    category: 'work',
    minAge: 21,
    weight: 14,
    maxPerLife: 1,
    when: onAny('driving_instructor'),
    title: L('Your student has been parallel parking for forty minutes. A crowd has gathered.', 'Öğrencin kırk dakikadır paralel park yapmaya çalışıyor. Etrafta kalabalık toplandı.'),
    text: L('A man with a newspaper is giving directions. The shopkeeper brought out a chair.', 'Elinde gazeteyle bir adam tarif veriyor. Esnaf dışarı sandalye çıkardı.'),
    choices: [
      {
        id: 'calm',
        label: L('Talk her through it, one turn at a time', 'Her direksiyon çevirişinde tek tek anlat'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('In. Straight. Twenty centimetres from the kerb. The crowd applauded and the shopkeeper offered tea.', 'Girdi. Düz. Kaldırıma yirmi santim. Kalabalık alkışladı, esnaf çay ısmarladı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'take',
        label: L('Park it yourself and try again elsewhere', 'Arabayı sen park et, başka yerde tekrar dene'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('A quieter street, a smaller audience, a better attempt. Not perfect. Better.', 'Daha sakin bir sokak, daha az seyirci, daha iyi bir deneme. Kusursuz değil. Daha iyi.');
        },
      },
      {
        id: 'crowd',
        label: L('Let the crowd guide her', 'Kalabalık yönlendirsin'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Six people, six different directions. She is now facing the other way. You both laughed until you cried.', 'Altı kişi, altı farklı tarif. Araba şimdi öbür yöne bakıyor. Gözünüzden yaş gelene kadar güldünüz.');
        },
      },
    ],
  },
  {
    id: 'base.job_driving_instructor_pass_money',
    category: 'work',
    minAge: 30,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('driving_instructor')(c) && c.p.jobLevel >= 2,
    title: L('A father offers you extra money to "make sure" his son passes.', 'Bir baba, oğlunun sınavı "kesin" geçmesi için sana fazladan para teklif ediyor.'),
    text: L('The son drives like the road is a suggestion. The father has the envelope in his hand already.', 'Oğlan yolu bir öneri sanarak sürüyor. Babanın elinde zarf çoktan hazır.'),
    choices: [
      {
        id: 'lessons',
        label: L('Offer ten more lessons instead', 'Onun yerine on ders daha öner'),
        resolve: (c) => {
          const amt = cash(c, 300);
          c.h.stat('happiness', 4);
          return c.t(`${amt} for honest lessons. The son passed on his second try and now drives like he means it.`, `Dürüst dersler için ${amt}. Oğlan ikinci denemede geçti ve artık ciddi ciddi kullanıyor.`);
        },
        tone: 'good',
      },
      {
        id: 'no',
        label: L('Refuse flatly', 'Kesinlikle reddet'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('He took his son to another school. You read about a scraped bus in the local news and did not look for the name.', 'Oğlunu başka bir kursa götürdü. Yerel haberlerde sıyrılmış bir otobüs okudun ve adına bakmadın.');
        },
      },
      {
        id: 'take',
        label: L('Take the envelope', 'Zarfı al'),
        resolve: (c) => {
          if (c.rng.chance(0.4)) {
            fire(c);
            c.h.stat('happiness', -4);
            return c.t('The examiner was not in on it, and told the ministry. Your licence to teach was suspended.', 'Sınav görevlisi işin içinde değildi ve durumu bakanlığa bildirdi. Eğitmenlik belgen askıya alındı.');
          }
          const amt = cash(c, 500);
          c.h.stat('happiness', -3);
          return c.t(`${amt}, and he failed anyway. The envelope sits badly with you.`, `${amt} aldın ve çocuk yine de kaldı. O zarf içine hiç sinmedi.`);
        },
        tone: 'bad',
      },
    ],
  },
  // ================================================================ artist
  {
    id: 'base.job_artist_cafe_wall',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('artist'),
    title: L('A café owner offers you free coffee for a year to paint his wall.', 'Bir kafe sahibi, duvarını boyaman karşılığında sana bir yıl bedava kahve teklif ediyor.'),
    text: L('It is a big wall, facing the street. He would like "something with a cat".', 'Sokağa bakan büyük bir duvar. "İçinde kedi olan bir şey" istiyor.'),
    choices: [
      {
        id: 'cat',
        label: L('Paint the best cat of your life', 'Hayatının en iyi kedisini çiz'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('Tourists photograph it. Two people asked for your number. The coffee, it turns out, is excellent.', 'Turistler fotoğrafını çekiyor. İki kişi numaranı istedi. Kahvenin de harika olduğu ortaya çıktı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'cash',
        label: L('Ask for money instead', 'Onun yerine para iste'),
        resolve: (c) => {
          const amt = cash(c, 400);
          c.h.stat('happiness', 2);
          return c.t(`He paid ${amt}, sighing. Rent is rent. The cat looks slightly irritated, as you did.`, `İç geçirerek ${amt} ödedi. Kira kiradır. Kedi biraz sinirli görünüyor; tıpkı senin o günkü hâlin gibi.`);
        },
      },
      {
        id: 'art',
        label: L('Paint what you want; the cat can be small', 'Ne istersen onu çiz; kedi küçük olabilir'),
        resolve: (c) => {
          if (c.rng.chance(0.4)) {
            c.h.stat('happiness', 6);
            return c.t('A gallery owner stopped for an espresso, looked at the wall for ten minutes and asked to see your studio.', 'Bir galerici espresso için durdu, duvara on dakika baktı ve atölyeni görmek istedi.');
          }
          c.h.stat('happiness', -2);
          return c.t('He painted over it in a week, and added a big cat himself. It has three legs.', 'Bir hafta sonra üstünü boyadı ve kocaman bir kediyi kendisi çizdi. Kedinin üç bacağı var.');
        },
      },
    ],
  },
  {
    id: 'base.job_artist_old_sketch_auction',
    category: 'work',
    minAge: 30,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('artist')(c) && c.p.jobLevel >= 2,
    title: L('A sketch you made as a hungry student is up for auction, at a price you never dreamed of.', 'Aç bir öğrenciyken yaptığın bir eskiz, hayal bile etmediğin bir fiyatla açık artırmada.'),
    text: L('You sold it back then for a plate of food. The seller is the man who fed you.', 'O zaman bir tabak yemek için satmıştın. Satıcı, sana o yemeği yediren adam.'),
    choices: [
      {
        id: 'call',
        label: L('Call him and say thank you', 'Onu arayıp teşekkür et'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('He cried on the phone. The money is for his granddaughter\'s university. You went to dinner at his place, and paid this time.', 'Telefonda ağladı. Para torununun üniversitesi içinmiş. Akşam yemeğine gittin; bu sefer hesabı sen ödedin.');
        },
        tone: 'good',
      },
      {
        id: 'buy',
        label: L('Bid on it yourself', 'Kendin teklif ver'),
        resolve: (c) => {
          const amt = cash(c, -3000);
          c.h.stat('happiness', 2);
          return c.t(`You paid ${amt} for a drawing you made in an afternoon. It hangs in your hall now, smug.`, `Bir öğleden sonrada çizdiğin bir resim için ${amt} ödedin. Şimdi koridorunda kendini beğenmiş bir hâlde asılı.`);
        },
      },
      {
        id: 'sign',
        label: L('Offer to sign it, to raise the price', 'Fiyatı artsın diye imzalamayı teklif et'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('It went for twice the estimate. He sent you a crate of oranges and a letter in very careful handwriting.', 'Tahminin iki katına gitti. Sana bir kasa portakal ve çok özenli bir el yazısıyla bir mektup gönderdi.');
        },
      },
    ],
  },
  // ================================================================ musician
  {
    id: 'base.job_musician_string_snaps',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('musician'),
    title: L('A string snaps in the middle of your solo, in front of three hundred guests.', 'Üç yüz davetlinin önünde, solonun tam ortasında bir tel koptu.'),
    text: L('The couple is dancing. The bride\'s grandmother is filming you specifically.', 'Çift dans ediyor. Gelinin babaannesi özellikle seni çekiyor.'),
    choices: [
      {
        id: 'play',
        label: L('Play on with the strings you have', 'Kalan tellerle devam et'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('You rearranged the solo on the fly. Nobody noticed except the drummer, who has bowed to you ever since.', 'Soloyu o an yeniden düzenledin. Davulcudan başka kimse fark etmedi; o da o günden beri sana selam duruyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'swap',
        label: L('Hand the solo to the keyboard player', 'Soloyu klavyeciye pasla'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('He played it a bit too long, but well. You restrung behind the speaker like a pit crew.', 'Biraz fazla uzattı ama iyi çaldı. Sen de hoparlörün arkasında yarış ekibi gibi tel taktın.');
        },
      },
      {
        id: 'stop',
        label: L('Stop and make a joke of it', 'Dur ve şakaya vur'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('The groom\'s uncle laughed. The bride did not. The grandmother\'s video is doing very well online.', 'Damadın amcası güldü. Gelin gülmedi. Babaannenin videosu internette epey iyi gidiyor.');
        },
      },
    ],
  },
  {
    id: 'base.job_musician_soloist_stuck',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('musician')(c) && c.p.jobLevel >= 2,
    title: L('The guest soloist is stuck in traffic. The hall is full and the lights are going down.', 'Konuk solist trafikte kaldı. Salon dolu ve ışıklar kararıyor.'),
    text: L('You know the concerto. You have not played it in public, and you have not practised it in years.', 'Konçertoyu biliyorsun. Hiç sahnede çalmadın ve yıllardır çalışmadın.'),
    choices: [
      {
        id: 'step',
        label: L('Step in and play it', 'Öne çık ve çal'),
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 8);
            return c.t('Shaky first page, glorious last one. The soloist arrived for the applause and joined in it.', 'İlk sayfa titrek, son sayfa muhteşemdi. Solist alkışa yetişti ve o da alkışladı.') + promo(c);
          }
          c.h.stat('happiness', -4);
          return c.t('You lost your way in the second movement and the orchestra found you again. A kind review called it "brave".', 'İkinci bölümde yolunu kaybettin, orkestra seni yeniden buldu. Nazik bir eleştiri buna "cesur" dedi.');
        },
      },
      {
        id: 'swap',
        label: L('Swap the programme: the symphony first', 'Programı değiştir: önce senfoni'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('The soloist ran in during the last movement, still in his coat. The concerto after the interval was the best of the season.', 'Solist son bölümde, paltosu üstünde koşarak geldi. Aradan sonraki konçerto sezonun en iyisiydi.');
        },
        tone: 'good',
      },
      {
        id: 'wait',
        label: L('Make the audience wait', 'Seyirciyi beklet'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Forty minutes of coughing and phones. The concert was fine. The mood never recovered.', 'Kırk dakika öksürük ve telefon ışığı. Konser iyiydi. Hava bir türlü toparlanmadı.');
        },
      },
    ],
  },
  // ================================================================ photographer
  {
    id: 'base.job_photographer_guest_camera',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('photographer'),
    title: L('A wedding guest with a bigger camera than yours keeps stepping into your shot.', 'Seninkinden büyük fotoğraf makinesi olan bir davetli sürekli kadrajına giriyor.'),
    text: L('He is the bride\'s uncle and he "does a bit of photography". He has opinions about your lens.', 'Gelinin amcası; "biraz fotoğrafla uğraşıyor". Objektifin hakkında da fikirleri var.'),
    choices: [
      {
        id: 'assist',
        label: L('Make him your assistant for the day', 'Onu günlüğüne asistanın yap'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('He held reflectors with enormous pride and got the guests in line. Best group shot you ever took.', 'Reflektörleri büyük bir gururla tuttu, davetlileri hizaya soktu. Çektiğin en iyi toplu fotoğraf oldu.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'move',
        label: L('Politely ask him to move', 'Nazikçe kenara çekilmesini iste'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('He moved, and then moved back. You found new angles. Some are good.', 'Çekildi, sonra geri geldi. Yeni açılar buldun. Bazıları iyi.');
        },
      },
      {
        id: 'ignore',
        label: L('Ignore him and shoot around him', 'Aldırma, etrafından çek'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('He is in the background of the kiss, the cake and the first dance. The couple noticed.', 'Öpücükte, pastada ve ilk dansta arka planda o var. Çift fark etti.');
        },
        tone: 'bad',
      },
    ],
  },
  {
    id: 'base.job_photographer_assistant_rival',
    category: 'work',
    minAge: 28,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('photographer')(c) && c.p.jobLevel >= 2,
    title: L('Your old assistant opened a studio across the street, with your price list.', 'Eski asistanın karşı kaldırımda stüdyo açtı; senin fiyat listenle.'),
    text: L('Same packages, ten percent cheaper. He even copied the typo.', 'Aynı paketler, yüzde on ucuz. Yazım hatasını bile kopyalamış.'),
    choices: [
      {
        id: 'flowers',
        label: L('Send him flowers and a congratulations card', 'Ona çiçek ve tebrik kartı gönder'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('He came over embarrassed, and now sends you the weddings he cannot take. Rivals, but friendly.', 'Mahcup bir şekilde geldi; artık yetişemediği düğünleri sana yönlendiriyor. Rakip ama dost.');
        },
        tone: 'good',
      },
      {
        id: 'cut',
        label: L('Cut your prices', 'Fiyatları indir'),
        resolve: (c) => {
          const amt = cash(c, -800);
          c.h.stat('happiness', -2);
          return c.t(`A price war cost you ${amt} this year. The couples were delighted. Neither of you was.`, `Fiyat savaşı bu yıl sana ${amt} kaybettirdi. Çiftler çok memnundu. Siz ikiniz değil.`);
        },
        tone: 'bad',
      },
      {
        id: 'better',
        label: L('Ignore it and raise your game', 'Boş ver, işini daha da iyi yap'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          c.h.stat('smarts', 1);
          return c.t('You learned a new lighting style and raised your prices. Your bookings went up. Funny how that works.', 'Yeni bir ışık tekniği öğrendin ve fiyatlarını artırdın. Rezervasyonlar arttı. Hayat garip.');
        },
      },
    ],
  },
  // ================================================================ writer
  {
    id: 'base.job_writer_keyword',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('writer'),
    title: L('A client wants a blog post on vacuum cleaners with "best vacuum" forty-seven times.', 'Bir müşteri, içinde kırk yedi kez "en iyi süpürge" geçen bir blog yazısı istiyor.'),
    text: L('Six hundred words. The client says it is "for the algorithm". The algorithm has not said thank you.', 'Altı yüz kelime. Müşteri "algoritma için" diyor. Algoritma henüz teşekkür etmedi.'),
    choices: [
      {
        id: 'do',
        label: L('Do it, and make it readable somehow', 'Yap ve bir şekilde okunur kıl'),
        resolve: (c) => {
          const amt = cash(c, 150);
          c.h.stat('smarts', 1);
          return c.t(`${amt}, and a small masterpiece of hidden repetition. The client wants you for the fridge series too.`, `${amt} ve gizli tekrarın küçük bir başyapıtı. Müşteri seni buzdolabı serisi için de istiyor.`) + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'push',
        label: L('Talk him down to fifteen', 'On beşe indirmeye ikna et'),
        resolve: (c) => {
          const amt = cash(c, 120);
          c.h.stat('happiness', 2);
          return c.t(`He agreed, grudgingly. ${amt}. The post did better than the keyword-stuffed ones, which he will never admit.`, `İsteksizce kabul etti. ${amt}. Yazı, anahtar kelimeye boğulmuş olanlardan daha iyi iş çıkardı; bunu asla kabul etmeyecek.`);
        },
      },
      {
        id: 'poem',
        label: L('Hide a poem in it', 'İçine bir şiir sakla'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('The first letters of each paragraph spell something about your landlord. Nobody has noticed. You check every week.', 'Paragrafların baş harfleri ev sahibin hakkında bir şey yazıyor. Kimse fark etmedi. Her hafta kontrol ediyorsun.');
        },
      },
    ],
  },
  {
    id: 'base.job_writer_empty_signing',
    category: 'work',
    minAge: 25,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('writer')(c) && c.p.jobLevel >= 2,
    title: L('Book signing: three people came, and one was looking for the toilet.', 'İmza günü: üç kişi geldi, biri de tuvaleti arıyordu.'),
    text: L('A stack of forty books stands next to you like a small tower of judgement.', 'Yanında kırk kitaplık bir yığın, küçük bir yargı kulesi gibi duruyor.'),
    choices: [
      {
        id: 'talk',
        label: L('Spend an hour with the two real readers', 'Gerçek iki okurla bir saat geçir'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('One was a teenager who wants to write. Years later she dedicated her own book to you.', 'Biri yazmak isteyen bir lise öğrencisiydi. Yıllar sonra kendi kitabını sana ithaf etti.');
        },
        tone: 'good',
      },
      {
        id: 'read',
        label: L('Read aloud to the empty chairs anyway', 'Yine de boş sandalyelere sesli oku'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('People drifted in from the shelves. By the end there were eleven. You signed fourteen books; some people bought two.', 'Raf aralarından insanlar süzüldü. Sonunda on bir kişi olmuştu. On dört kitap imzaladın; bazıları iki tane aldı.');
        },
      },
      {
        id: 'leave',
        label: L('Sign the stack and leave early', 'Yığını imzala, erken çık'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('Forty signed copies, marked "signed by the author" in red. They sold in a week. You were not there to see.', 'Kırk imzalı kitap, kırmızıyla "yazarı tarafından imzalanmıştır" etiketli. Bir haftada satıldı. Görmek için orada değildin.');
        },
      },
    ],
  },
  // ================================================================ translator
  {
    id: 'base.job_translator_love_letter',
    category: 'work',
    minAge: 18,
    weight: 14,
    maxPerLife: 1,
    when: onAny('translator'),
    title: L('A client wants a love letter translated. It is clumsy, sincere and four pages long.', 'Bir müşteri bir aşk mektubunun çevrilmesini istiyor. Beceriksiz, içten ve dört sayfa.'),
    text: L('He mixes up two words that change "I miss you" into something about soup.', 'İki kelimeyi karıştırdığı için "seni özledim" çorbayla ilgili bir şeye dönüşmüş.'),
    choices: [
      {
        id: 'faithful',
        label: L('Translate what he means, not what he wrote', 'Yazdığını değil, demek istediğini çevir'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('She said yes. You got a wedding invitation, in two languages, translated by you.', 'Kız evet dedi. Sana iki dilde, senin çevirdiğin bir düğün davetiyesi geldi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'literal',
        label: L('Translate it word for word, soup and all', 'Kelimesi kelimesine çevir, çorbasıyla birlikte'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('She wrote back asking about the soup. They have been married ten years. Soup is now their word.', 'Kız cevabında çorbayı sordu. On yıldır evliler. Çorba artık onların kelimesi.');
        },
      },
      {
        id: 'ask',
        label: L('Call him and ask about the soup', 'Arayıp çorbayı sor'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('He was mortified, then grateful. He sent you the soup recipe. It was very good soup.', 'Önce yerin dibine girdi, sonra minnettar oldu. Sana çorbanın tarifini yolladı. Gerçekten çok güzel bir çorbaydı.');
        },
      },
    ],
  },
  {
    id: 'base.job_translator_untranslatable_joke',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('translator')(c) && c.p.jobLevel >= 2,
    title: L('In the booth, the keynote speaker leaves his script and starts telling a pun-based joke.', 'Kabindesin; açılış konuşmacısı metnini bırakıp kelime oyununa dayalı bir fıkra anlatmaya başladı.'),
    text: L('Six hundred people with headsets. The pun only works in his language.', 'Kulaklıklı altı yüz kişi. Kelime oyunu sadece onun dilinde işliyor.'),
    choices: [
      {
        id: 'laugh',
        label: L('"The speaker has told a joke. Please laugh now."', '"Konuşmacı bir fıkra anlattı. Lütfen şimdi gülün."'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('Six hundred people laughed on cue. The speaker was thrilled. He asked for you by name at the next event.', 'Altı yüz kişi tam zamanında güldü. Konuşmacı çok memnun kaldı. Bir sonraki etkinlikte seni adınla istedi.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'own',
        label: L('Swap in a joke that works in your language', 'Kendi dilinde işleyen bir fıkrayla değiştir'),
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 4);
            return c.t('Big laugh, perfectly timed. Nobody will ever know it was a different joke.', 'Büyük kahkaha, tam zamanında. Başka bir fıkra olduğunu kimse asla bilmeyecek.');
          }
          c.h.stat('happiness', -3);
          return c.t('Your joke landed before his punchline did. He paused, confused, while the room was already laughing.', 'Senin fıkran onunkinin esprisinden önce patladı. Salon çoktan gülerken o şaşkın şaşkın durakladı.');
        },
      },
      {
        id: 'explain',
        label: L('Explain the pun briefly', 'Kelime oyununu kısaca açıkla'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('Accurate, polite, and nobody laughed. A colleague in the next booth gave you a sympathetic thumbs-up.', 'Doğru, kibar ve kimse gülmedi. Yan kabindeki meslektaşın anlayışla başparmağını kaldırdı.');
        },
      },
    ],
  },
  // ================================================================ curator
  {
    id: 'base.job_curator_vase_wobble',
    category: 'work',
    minAge: 21,
    weight: 14,
    maxPerLife: 1,
    when: onAny('curator'),
    title: L('A child touched the two-thousand-year-old vase. It wobbled.', 'Bir çocuk iki bin yıllık vazoya dokundu. Vazo sallandı.'),
    text: L('It stopped wobbling. The whole room is holding its breath. The child is not.', 'Sallanması durdu. Bütün salon nefesini tutuyor. Çocuk hariç.'),
    choices: [
      {
        id: 'case',
        label: L('Push for a glass case for it, today', 'Bugün ona bir cam fanus koydurmak için bastır'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('The case arrived in a week. You also added a low stool for small visitors, so they can look without touching.', 'Fanus bir haftada geldi. Ayrıca küçük ziyaretçiler dokunmadan bakabilsin diye alçak bir tabure koydun.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'parents',
        label: L('Have a word with the parents', 'Anne babasıyla konuş'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('They apologised. The child asked who made the vase, and listened to the answer for ten whole minutes.', 'Özür dilediler. Çocuk vazoyu kimin yaptığını sordu ve cevabı tam on dakika dinledi.');
        },
      },
      {
        id: 'sign',
        label: L('Put up a stern sign', 'Sert bir uyarı levhası as'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('The sign was touched forty times on the first weekend. The vase was not. Small mercies.', 'Levhaya ilk hafta sonu kırk kere dokunuldu. Vazoya hiç. Buna da şükür.');
        },
      },
    ],
  },
  {
    id: 'base.job_curator_loan_request',
    category: 'work',
    minAge: 30,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('curator')(c) && c.p.jobLevel >= 2,
    title: L('A big museum abroad wants to borrow your star piece for a year.', 'Yurt dışındaki büyük bir müze, yıldız eserinizi bir yıllığına ödünç istiyor.'),
    text: L('They offer a generous fee and a world tour for it. Half your visitors come for that piece.', 'Cömert bir ücret ve eser için bir dünya turu öneriyorlar. Ziyaretçilerinizin yarısı o eser için geliyor.'),
    choices: [
      {
        id: 'loan',
        label: L('Lend it, with strict conditions', 'Sıkı şartlarla ödünç ver'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('It came back with a crate of press clippings and a tour\'s worth of fame. Visitor numbers doubled the year after.', 'Bir kasa basın kupürü ve bir turun getirdiği şöhretle geri döndü. Ertesi yıl ziyaretçi sayısı ikiye katlandı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'swap',
        label: L('Ask for one of theirs in exchange', 'Karşılığında onlardan bir eser iste'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          c.h.stat('smarts', 1);
          return c.t('A swap. For a year your museum had a piece people travelled to see. You built a whole exhibition around it.', 'Takas oldu. Bir yıl boyunca müzende insanların görmek için yol teptiği bir eser vardı. Etrafına koca bir sergi kurdun.');
        },
      },
      {
        id: 'no',
        label: L('Refuse; it stays home', 'Reddet; eser evinde kalır'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('The locals were proud of you. The board, looking at the budget, was less proud.', 'Yerel halk seninle gurur duydu. Bütçeye bakan yönetim kurulu o kadar değil.');
        },
      },
    ],
  },
  // ================================================================ coach (football)
  {
    id: 'base.job_coach_sideline_father',
    category: 'work',
    minAge: 22,
    weight: 14,
    maxPerLife: 1,
    when: onAny('coach'),
    title: L('A father on the sideline shouts orders at his son louder than you do.', 'Kenardaki bir baba oğluna senden yüksek sesle talimat yağdırıyor.'),
    text: L('The boy keeps looking at his father, then at you, then at the ball, which is gone.', 'Çocuk önce babasına, sonra sana, sonra çoktan gitmiş olan topa bakıyor.'),
    choices: [
      {
        id: 'job',
        label: L('Give the father a job: kit and water bottles', 'Babaya bir görev ver: forma ve su şişeleri'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('He took the water bottles more seriously than any job he has ever had. His son scored twice that month.', 'Su şişelerini hayatında yaptığı her işten daha ciddiye aldı. Oğlu o ay iki gol attı.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'talk',
        label: L('Have a quiet word after the game', 'Maçtan sonra sakince konuş'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('He went quiet for two matches, then forgot. Two matches is something.', 'İki maç sustu, sonra unuttu. İki maç da bir şeydir.');
        },
      },
      {
        id: 'ban',
        label: L('Ban parents from the touchline', 'Velileri saha kenarından yasakla'),
        resolve: (c) => {
          c.h.stat('happiness', -2);
          return c.t('Peace on the pitch, war in the parents\' group chat. The kids played their best football in months.', 'Sahada huzur, veli grubunda savaş. Çocuklar aylardır oynadıkları en iyi futbolu oynadı.');
        },
      },
    ],
  },
  {
    id: 'base.job_coach_press_conference',
    category: 'work',
    minAge: 30,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('coach')(c) && c.p.jobLevel >= 2,
    title: L('The press conference after a four-nil home defeat.', 'Evinizde dört sıfırlık yenilgiden sonra basın toplantısı.'),
    text: L('Twenty microphones, one question in all of them: "Will you resign?"', 'Yirmi mikrofon, hepsinde tek soru: "İstifa edecek misiniz?"'),
    choices: [
      {
        id: 'own',
        label: L('Take full responsibility', 'Bütün sorumluluğu üstlen'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('No excuses, two sentences, out. The fans respected it. The players ran harder the next week.', 'Bahane yok, iki cümle, çıkış. Taraftar saygı duydu. Oyuncular ertesi hafta daha çok koştu.');
        },
        tone: 'good',
      },
      {
        id: 'ref',
        label: L('Blame the referee', 'Hakemi suçla'),
        resolve: (c) => {
          c.h.stat('happiness', -3);
          return c.t('The replays showed four clean goals. The clip of you blaming the referee is now a meme.', 'Tekrarlar dört temiz golü gösterdi. Hakemi suçladığın görüntü artık bir capse dönüştü.');
        },
        tone: 'bad',
      },
      {
        id: 'joke',
        label: L('Answer with a dry joke', 'Kuru bir esprili cevap ver'),
        resolve: (c) => {
          if (c.rng.chance(0.5)) {
            c.h.stat('happiness', 4);
            return c.t('"At least we were consistent." The room laughed, the pressure broke, and the board gave you another month.', '"En azından istikrarlıydık." Salon güldü, gerginlik dağıldı, yönetim sana bir ay daha verdi.');
          }
          c.h.stat('happiness', -3);
          return c.t('Nobody laughed. The headlines called you "arrogant". The board called you twice.', 'Kimse gülmedi. Manşetler sana "kibirli" dedi. Yönetim iki kez aradı.');
        },
      },
    ],
  },
  // ================================================================ imam (Türkiye)
  {
    id: 'base.job_imam_summer_course',
    category: 'work',
    minAge: 20,
    weight: 14,
    maxPerLife: 1,
    when: (c) => inTr(c) && onAny('imam')(c),
    title: L('Summer course at the mosque: twenty children, one hot room and a football that keeps appearing.', 'Camide yaz Kur\'an kursu: yirmi çocuk, sıcak bir oda ve bir türlü ortadan kaybolmayan bir top.'),
    text: L('You confiscate the ball. Ten minutes later there is another ball.', 'Topa el koyuyorsun. On dakika sonra başka bir top beliriyor.'),
    choices: [
      {
        id: 'match',
        label: L('Promise a match in the courtyard after lessons', 'Dersten sonra avluda maç sözü ver'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          c.h.stat('health', 1);
          return c.t('Lessons went twice as fast. You played in goal, in your cübbe. The neighbourhood still talks about your save.', 'Dersler iki kat hızlı geçti. Cübbenle kaleye geçtin. Mahalle hâlâ o kurtarışını konuşuyor.') + promo(c);
        },
        tone: 'good',
      },
      {
        id: 'strict',
        label: L('Keep it strict; no balls inside', 'Disiplin; içeride top yok'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('Order was kept. By August you had a drawer of eleven footballs and fewer pupils.', 'Düzen sağlandı. Ağustosa kadar bir çekmece dolusu on bir top biriktirdin ve öğrenci sayın azaldı.');
        },
      },
      {
        id: 'park',
        label: L('Take the lesson to the shade of the plane tree', 'Dersi çınarın gölgesine taşı'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('Cooler, calmer, and the old men on the bench started listening too. One of them corrected your pronunciation.', 'Daha serin, daha sakin; banktaki yaşlılar da dinlemeye başladı. Biri telaffuzunu düzeltti.');
        },
      },
    ],
  },
  {
    id: 'base.job_imam_radio_talk',
    category: 'work',
    minAge: 30,
    weight: 14,
    maxPerLife: 1,
    when: (c) => inTr(c) && onAny('imam')(c) && c.p.jobLevel >= 2,
    title: L('Local radio asks you for a weekly talk on neighbourly rights.', 'Yerel radyo senden komşuluk hakkı üzerine haftalık bir sohbet istiyor.'),
    text: L('Live, half an hour, with calls from listeners. The producer warns that the callers "say anything".', 'Canlı yayın, yarım saat, dinleyici bağlantılı. Yapımcı arayanların "her şeyi söylediği" konusunda uyarıyor.'),
    choices: [
      {
        id: 'calls',
        label: L('Do it live, with the calls', 'Canlı yap, bağlantılarla'),
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 6);
            return c.t('A caller asked if it is a sin to hate the neighbour\'s rooster. Your answer was repeated in every coffeehouse in town.', 'Bir dinleyici komşunun horozundan nefret etmenin günah olup olmadığını sordu. Cevabın şehrin bütün kahvehanelerinde tekrarlandı.') + promo(c);
          }
          c.h.stat('happiness', -3);
          return c.t('A caller used the half-hour to complain about his brother-in-law, by name. The producer cut to music. Twice.', 'Bir dinleyici yarım saati eniştesini adıyla şikâyet etmek için kullandı. Yapımcı araya müzik koydu. İki kere.');
        },
      },
      {
        id: 'recorded',
        label: L('Record it in advance, no calls', 'Önceden kaydet, bağlantı olmasın'),
        resolve: (c) => {
          c.h.stat('happiness', 3);
          return c.t('Calm, prepared, well received. The grocer plays it in the shop every Thursday.', 'Sakin, hazırlıklı ve beğenildi. Bakkal her perşembe dükkânda açıyor.');
        },
        tone: 'good',
      },
      {
        id: 'decline',
        label: L('Decline; the mosque is your pulpit', 'Reddet; senin kürsün cami'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('A younger colleague took it. You listen sometimes, and call in to correct him, anonymously.', 'Daha genç bir meslektaşın üstlendi. Bazen dinliyorsun, adını vermeden arayıp düzeltiyorsun.');
        },
      },
    ],
  },
  // ================================================================ athlete (no ladder or career state: athleteYear owns both)
  {
    id: 'base.job_athlete_autographs',
    category: 'work',
    minAge: 17,
    weight: 14,
    maxPerLife: 1,
    when: onAny('athlete'),
    title: L('Fans crowd you at the training-ground gate, and the team bus leaves in five minutes.', 'Antrenman tesisinin kapısında taraftarlar etrafını sardı; takım otobüsü beş dakikaya kalkıyor.'),
    text: L('Shirts, notebooks, one plaster cast. The kit man is waving at you from the bus.', 'Formalar, defterler, bir de alçılı kol. Malzemeci otobüsten el sallıyor.'),
    choices: [
      {
        id: 'kids',
        label: L('Sign for the children first, then run', 'Önce çocuklara imza ver, sonra koş'),
        resolve: (c) => {
          c.h.stat('happiness', 5);
          return c.t('You made the bus with seconds to spare. A boy with a cast now has your name on his arm and will not let them take it off.', 'Otobüse son saniyede yetiştin. Alçılı kollu bir çocuğun kolunda artık senin adın var ve alçıyı çıkarmalarına izin vermiyor.');
        },
        tone: 'good',
      },
      {
        id: 'all',
        label: L('Stay and sign everything', 'Kal ve her şeyi imzala'),
        resolve: (c) => {
          const amt = cash(c, -150);
          c.h.stat('happiness', 4);
          return c.t(`The bus left without you. The club fined you ${amt}. The fans made a banner with your name.`, `Otobüs sensiz gitti. Kulüp sana ${amt} ceza kesti. Taraftarlar adına pankart açtı.`);
        },
      },
      {
        id: 'wave',
        label: L('Wave and get on the bus', 'El salla ve otobüse bin'),
        resolve: (c) => {
          c.h.stat('happiness', -1);
          return c.t('On time, and a little ashamed. Someone posted the photo of you walking past with the caption "too big now".', 'Zamanında yetiştin ama biraz utandın. Biri yanlarından geçip gittiğin fotoğrafı "Artık büyüdü" yazısıyla paylaştı.');
        },
      },
    ],
  },
  {
    id: 'base.job_athlete_crisps_advert',
    category: 'work',
    minAge: 19,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('athlete')(c) && c.p.jobLevel >= 2,
    title: L('A snack company wants you in an advert, biting into their crisps.', 'Bir atıştırmalık firması seni cipslerini ısırırken reklam filminde görmek istiyor.'),
    text: L('The money is good. The club nutritionist has gone very quiet.', 'Para iyi. Kulübün diyetisyeni derin bir sessizliğe gömüldü.'),
    choices: [
      {
        id: 'take',
        label: L('Take the money', 'Parayı al'),
        resolve: (c) => {
          const amt = cash(c, 15000);
          c.h.stat('happiness', 3);
          return c.t(`${amt} for one afternoon and forty takes of chewing. Rival fans now throw crisps when you take a corner.`, `Bir öğleden sonra ve kırk çekim çiğneme için ${amt}. Rakip taraftarlar artık korner atarken sana cips atıyor.`);
        },
      },
      {
        id: 'water',
        label: L('Counter-offer: you advertise their water instead', 'Karşı teklif: onların suyunun reklamını yap'),
        resolve: (c) => {
          const amt = cash(c, 8000);
          c.h.stat('happiness', 4);
          return c.t(`Less money, ${amt}, and a happy nutritionist. Children copy the way you drink water now. It is a strange kind of fame.`, `Daha az para, ${amt}, ve mutlu bir diyetisyen. Çocuklar artık su içişini taklit ediyor. Tuhaf bir şöhret bu.`);
        },
        tone: 'good',
      },
      {
        id: 'no',
        label: L('Say no; you are an athlete', 'Hayır de; sen sporcusun'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('A teammate took it. You laugh every time the advert comes on, a little enviously.', 'Bir takım arkadaşın kabul etti. Reklam her çıktığında gülüyorsun; biraz da imrenerek.');
        },
      },
    ],
  },
  // ================================================================ fight_coach (no ladder or fight state: fight.ts owns both)
  {
    id: 'base.job_fight_coach_skinny_kid',
    category: 'work',
    minAge: 22,
    weight: 14,
    maxPerLife: 1,
    when: onAny('fight_coach'),
    title: L('A skinny teenager walks into the gym and says he wants to learn to fight back.', 'Sıska bir genç salona girip karşılık vermeyi öğrenmek istediğini söylüyor.'),
    text: L('He has a split lip and no money. He keeps looking at the door as if someone might follow him in.', 'Dudağı patlamış, parası yok. Biri peşinden gelecekmiş gibi gözü sürekli kapıda.'),
    choices: [
      {
        id: 'free',
        label: L('Take him on for free', 'Onu ücretsiz al'),
        resolve: (c) => {
          c.h.stat('happiness', 6);
          return c.t('A year later he stands straight, sweeps the mats without being asked, and has never once had to throw a punch outside.', 'Bir yıl sonra dimdik duruyor, kimse söylemeden minderleri süpürüyor ve dışarıda bir kere bile yumruk atmak zorunda kalmadı.');
        },
        tone: 'good',
      },
      {
        id: 'work',
        label: L('Let him pay by cleaning the gym', 'Salonu temizleyerek ödesin'),
        resolve: (c) => {
          c.h.stat('happiness', 4);
          return c.t('He cleans like he trains: badly at first, then obsessively. The gym has never smelled this good.', 'Antrenman yaptığı gibi temizliyor: önce kötü, sonra takıntılı derecede iyi. Salon hiç bu kadar güzel kokmamıştı.');
        },
      },
      {
        id: 'school',
        label: L('Walk him to his school and talk to the teachers', 'Onu okuluna götürüp öğretmenlerle konuş'),
        resolve: (c) => {
          if (c.rng.chance(0.6)) {
            c.h.stat('happiness', 3);
            return c.t('A big trainer in the corridor changed the mood at that school quickly. The bullies found other hobbies.', 'Koridorda dikilen iri bir antrenör o okulun havasını çabucak değiştirdi. Zorbalar kendilerine başka hobi buldu.');
          }
          c.h.stat('happiness', -2);
          return c.t('The headmaster thanked you and did nothing. The boy came to the gym anyway, the next week.', 'Müdür teşekkür etti ve hiçbir şey yapmadı. Çocuk ertesi hafta yine de salona geldi.');
        },
      },
    ],
  },
  {
    id: 'base.job_fight_coach_short_notice',
    category: 'work',
    minAge: 26,
    weight: 14,
    maxPerLife: 1,
    when: (c) => onAny('fight_coach')(c) && c.p.jobLevel >= 2,
    title: L('A promoter wants one of your fighters on six days\' notice, against a much heavier man.', 'Bir organizatör, dövüşçülerinden birini altı gün kala, çok daha ağır bir rakibe karşı istiyor.'),
    text: L('The purse is three times what the kid usually makes. The kid is already saying yes.', 'Ödül, çocuğun normal kazancının üç katı. Çocuk şimdiden evet diyor.'),
    choices: [
      {
        id: 'no',
        label: L('Say no; he is not ready', 'Hayır de; hazır değil'),
        resolve: (c) => {
          c.h.stat('happiness', 2);
          return c.t('He sulked for a week. Six months later he won a fair fight on a full camp and thanked you in the ring.', 'Bir hafta surat astı. Altı ay sonra tam bir kamp dönemiyle adil bir maç kazandı ve ringde sana teşekkür etti.');
        },
        tone: 'good',
      },
      {
        id: 'yes',
        label: L('Take it and build a game plan', 'Kabul et, bir maç planı kur'),
        resolve: (c) => {
          if (c.rng.chance(0.4)) {
            const amt = cash(c, 2000);
            c.h.stat('happiness', 6);
            return c.t(`He moved, moved, moved, and won on points. The gym's cut was ${amt}. The promoter has your number now.`, `Durmadan hareket etti ve puanla kazandı. Salonun payı ${amt}. Organizatör artık numaranı biliyor.`);
          }
          c.h.stat('happiness', -5);
          return c.t('Stopped in the second round. He is fine. You threw the towel and have not stopped thinking about it.', 'İkinci rauntta durduruldu. Sağlığı yerinde. Havluyu sen attın ve hâlâ aklından çıkmıyor.');
        },
      },
      {
        id: 'terms',
        label: L('Ask for a catchweight and a bigger purse', 'Ara sıklet ve daha büyük bir ödül iste'),
        resolve: (c) => {
          c.h.stat('happiness', 1);
          return c.t('The promoter laughed and found another fighter. You have a reputation as difficult now, which in this business is a kind of respect.', 'Organizatör güldü ve başka bir dövüşçü buldu. Artık zor biri olarak biliniyorsun; bu işte bu da bir tür saygı.');
        },
      },
    ],
  },
];
