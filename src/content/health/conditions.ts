import type { Pair } from '../base/lines';
import type { StatKey } from '../../engine/types';

// Body & Mind: the conditions a life can pick up and carry. Plain data, no rng: state.ts rolls, events.ts tells.
//
// kind: 'acute' passes (by itself or with treatment), 'chronic' stays and can only be managed, 'mind' can go into
// remission. Numbers are per year: `drain` health per level, `mood` happiness per level. `heal` is the chance an
// acute condition passes on its own in a year, `cure` the chance a doctor clears it (acute) or gets it under control
// (chronic, mind). Names are written for a life story, not a textbook; nothing graphic.

export type CondKind = 'acute' | 'chronic' | 'mind';

export interface LiveOption {
  id: string;
  label: Pair;
  stats?: Partial<Record<StatKey, number>>;
  /** US dollars before the country's wage factor; negative costs money (the option needs the money). */
  usd?: number;
  /** Moves the condition: -1 better (cleared at 0), +1 worse (at most 3), 0 or unset leaves it. */
  level?: -1 | 1;
  result: Pair;
}

export interface CondDef {
  id: string;
  kind: CondKind;
  ages: [number, number];
  /** Relative chance among the conditions open at this age. */
  w: number;
  name: Pair;
  /** The year it starts: logged before anyone has a name for it. */
  onset: Pair;
  drain: number;
  mood?: number;
  heal?: number;
  cure: number;
  /** A moment from living with it: one event per condition. */
  live: { title: Pair; text: Pair; options: LiveOption[] };
}

export const CONDITIONS: CondDef[] = [
  // ------------------------------------------------------------------ acute
  {
    id: 'flu', kind: 'acute', ages: [3, 95], w: 10, drain: 2, heal: 0.8, cure: 0.9,
    name: ['a nasty flu', 'ağır bir grip'],
    onset: ['A fever arrived on a Tuesday and unpacked for a week.', 'Bir salı ateşin çıktı ve bir hafta boyunca yerleşip kaldı.'],
    live: {
      title: ['The flu has you on the sofa.', 'Grip seni kanepeye mıhladı.'],
      text: ['Everything aches, including opinions. The world is a blanket and a box of tissues.', 'Her yerin ağrıyor, fikirlerin bile. Dünya bir battaniye ve bir kutu peçeteden ibaret.'],
      options: [
        { id: 'rest', label: ['Rest properly', 'Düzgünce dinlen'], stats: { health: 3 }, level: -1, result: ['You slept for two days and woke up a person again.', 'İki gün uyudun ve yeniden insana döndün.'] },
        { id: 'soup', label: ['Get someone to make soup', 'Birine çorba yaptır'], stats: { happiness: 3, health: 1 }, result: ['The soup was too salty and exactly what you needed.', 'Çorba fazla tuzluydu ve tam da ihtiyacın olan şeydi.'] },
        { id: 'push', label: ['Push through it', 'Direnip devam et'], stats: { health: -3 }, level: 1, result: ['You went out anyway. The flu took it personally.', 'Yine de dışarı çıktın. Grip bunu kişisel algıladı.'] },
      ],
    },
  },
  {
    id: 'bronchitis', kind: 'acute', ages: [5, 95], w: 5, drain: 3, heal: 0.6, cure: 0.85,
    name: ['bronchitis', 'bronşit'],
    onset: ['A cough moved into your chest and started making itself at home.', 'Bir öksürük göğsüne taşındı ve kendini evinde hissetmeye başladı.'],
    live: {
      title: ['That cough will not leave.', 'Şu öksürük bir türlü geçmiyor.'],
      text: ['People in queues have started stepping away from you, politely.', 'Kuyrukta insanlar senden kibarca uzaklaşmaya başladı.'],
      options: [
        { id: 'doctor', label: ['See the doctor', 'Doktora git'], usd: -80, stats: { health: 4 }, level: -1, result: ['Syrup, steam and a stern talk. It worked.', 'Şurup, buhar ve sert bir konuşma. İşe yaradı.'] },
        { id: 'honey', label: ['Honey and lemon', 'Bal ve limon'], stats: { health: 1, happiness: 1 }, result: ['Delicious. Medically, a draw.', 'Çok lezzetliydi. Tıbbi açıdan berabere.'] },
        { id: 'ignore', label: ['Ignore it', 'Boş ver'], stats: { health: -2 }, level: 1, result: ['The cough ignored you back, louder.', 'Öksürük de seni boş verdi, daha yüksek sesle.'] },
      ],
    },
  },
  {
    id: 'broken_arm', kind: 'acute', ages: [5, 80], w: 5, drain: 2, heal: 0.5, cure: 0.95,
    name: ['a broken arm', 'kırık bir kol'],
    onset: ['You fell in a way that sounded expensive.', 'Kulağa pahalı gelen bir şekilde düştün.'],
    live: {
      title: ['Life with one good arm.', 'Tek sağlam kolla hayat.'],
      text: ['Your cast is itchy, and everybody wants to sign it.', 'Alçın kaşınıyor ve herkes üstüne bir şey yazmak istiyor.'],
      options: [
        { id: 'sign', label: ['Let everyone sign it', 'Herkes imzalasın'], stats: { happiness: 4 }, result: ['By the end of the month the cast was a group chat.', 'Ay sonunda alçı bir grup sohbetine dönmüştü.'] },
        { id: 'physio', label: ['Do the exercises', 'Egzersizleri yap'], stats: { health: 3 }, level: -1, result: ['Boring, repetitive, and the arm came back strong.', 'Sıkıcı ve tekrarlıydı ama kol güçlü döndü.'] },
        { id: 'early', label: ['Take the cast off early', 'Alçıyı erken çıkar'], stats: { health: -3 }, level: 1, result: ['The arm had not finished. It let you know.', 'Kol daha işini bitirmemişti. Bunu sana belli etti.'] },
      ],
    },
  },
  {
    id: 'sprained_ankle', kind: 'acute', ages: [10, 70], w: 5, drain: 1, heal: 0.7, cure: 0.9,
    name: ['a sprained ankle', 'burkulmuş bir ayak bileği'],
    onset: ['One kerb, one wrong step, one ankle the size of a lemon.', 'Bir kaldırım, bir yanlış adım ve limon büyüklüğünde bir ayak bileği.'],
    live: {
      title: ['Your ankle is still sulking.', 'Ayak bileğin hâlâ küs.'],
      text: ['Stairs have become a negotiation.', 'Merdivenler artık bir pazarlık konusu.'],
      options: [
        { id: 'ice', label: ['Ice and patience', 'Buz ve sabır'], stats: { health: 2 }, level: -1, result: ['Frozen peas did what frozen peas do.', 'Dondurulmuş bezelye yapması gerekeni yaptı.'] },
        { id: 'dance', label: ['Go dancing anyway', 'Yine de dansa git'], stats: { happiness: 4, health: -2 }, level: 1, result: ['A wonderful night and a very long morning after.', 'Harika bir gece ve ardından çok uzun bir sabah.'] },
      ],
    },
  },
  {
    id: 'food_poisoning', kind: 'acute', ages: [8, 90], w: 4, drain: 2, heal: 0.95, cure: 0.95,
    name: ['food poisoning', 'gıda zehirlenmesi'],
    onset: ['The seafood looked fine. The seafood was lying.', 'Deniz ürünleri iyi görünüyordu. Deniz ürünleri yalan söylüyordu.'],
    live: {
      title: ['Your stomach has filed a complaint.', 'Miden resmi bir şikâyette bulundu.'],
      text: ['You have learned the bathroom tiles by heart.', 'Banyo fayanslarını ezbere biliyorsun artık.'],
      options: [
        { id: 'water', label: ['Water, rice, rest', 'Su, pirinç, dinlenme'], stats: { health: 2 }, level: -1, result: ['Two plain days later you were yourself again.', 'İki sade günün sonunda eski hâline döndün.'] },
        { id: 'review', label: ['Write a furious review', 'Öfkeli bir yorum yaz'], stats: { happiness: 3 }, result: ['Four hundred people found your review helpful.', 'Dört yüz kişi yorumunu faydalı buldu.'] },
      ],
    },
  },
  {
    id: 'kidney_stone', kind: 'acute', ages: [25, 80], w: 3, drain: 3, heal: 0.4, cure: 0.85,
    name: ['a kidney stone', 'böbrek taşı'],
    onset: ['A pain in your side introduced itself very firmly.', 'Böğründeki bir ağrı kendini çok net bir şekilde tanıttı.'],
    live: {
      title: ['The kidney stone is still in there.', 'Böbrek taşı hâlâ orada.'],
      text: ['The doctor says drink water. Lots. More than that.', 'Doktor su iç diyor. Çok. Ondan da fazla.'],
      options: [
        { id: 'water', label: ['Drink three litres a day', 'Günde üç litre su iç'], stats: { health: 3 }, level: -1, result: ['You and the stone parted ways. Nobody cried. Well, you did.', 'Taşla yollarınızı ayırdınız. Kimse ağlamadı. Yani sen ağladın.'] },
        { id: 'procedure', label: ['Have it broken up', 'Kırdır'], usd: -900, stats: { health: 5 }, level: -1, result: ['A machine did something clever with sound waves. Gone.', 'Bir makine ses dalgalarıyla akıllıca bir şey yaptı. Gitti.'] },
        { id: 'tea', label: ['Your aunt\'s herbal tea', 'Teyzenin bitki çayı'], stats: { happiness: 1 }, result: ['It tasted like a meadow. The stone did not notice.', 'Tadı çayır gibiydi. Taşın haberi bile olmadı.'] },
      ],
    },
  },
  {
    id: 'shingles', kind: 'acute', ages: [45, 95], w: 3, drain: 2, heal: 0.6, cure: 0.8,
    name: ['shingles', 'zona'],
    onset: ['A rash on one side of you, and a pain that seemed out of proportion.', 'Bir tarafında bir döküntü ve abartılı gelen bir ağrı.'],
    live: {
      title: ['Shingles, of all things.', 'Bir de zona çıktı.'],
      text: ['The doctor says it is the chickenpox from when you were six, back for a visit.', 'Doktor bunun altı yaşındayken geçirdiğin su çiçeği olduğunu, ziyarete geldiğini söylüyor.'],
      options: [
        { id: 'meds', label: ['Take the medicine on time', 'İlaçları zamanında iç'], usd: -60, stats: { health: 3 }, level: -1, result: ['On time, every time. It faded.', 'Her seferinde tam vaktinde. Soldu gitti.'] },
        { id: 'stoic', label: ['Grit your teeth', 'Dişini sık'], stats: { happiness: -3 }, result: ['You were very brave and very grumpy.', 'Çok cesurdun ve çok huysuzdun.'] },
      ],
    },
  },
  {
    id: 'pneumonia', kind: 'acute', ages: [55, 100], w: 3, drain: 5, heal: 0.4, cure: 0.8,
    name: ['pneumonia', 'zatürre'],
    onset: ['A cold went down to your chest and did not come back up.', 'Bir soğuk algınlığı göğsüne indi ve bir daha çıkmadı.'],
    live: {
      title: ['Your lungs are working hard.', 'Ciğerlerin çok çalışıyor.'],
      text: ['Every breath is a small project.', 'Her nefes küçük bir proje.'],
      options: [
        { id: 'hospital', label: ['Go to hospital', 'Hastaneye git'], usd: -600, stats: { health: 6 }, level: -1, result: ['A few days of good care, and the air came back.', 'Birkaç günlük iyi bakım ve hava geri geldi.'] },
        { id: 'home', label: ['Rest at home', 'Evde dinlen'], stats: { health: 1 }, result: ['Slowly, carefully, with a lot of tea.', 'Yavaş yavaş, dikkatle, bolca çayla.'] },
      ],
    },
  },
  {
    id: 'concussion', kind: 'acute', ages: [8, 60], w: 2, drain: 3, heal: 0.6, cure: 0.85,
    name: ['a concussion', 'beyin sarsıntısı'],
    onset: ['You met a doorframe at speed. The doorframe won.', 'Bir kapı kasasıyla hızla karşılaştın. Kasa kazandı.'],
    live: {
      title: ['Your head is still foggy.', 'Kafan hâlâ bulanık.'],
      text: ['Screens are too bright and words keep wandering off.', 'Ekranlar fazla parlak, kelimeler sürekli kaçıp gidiyor.'],
      options: [
        { id: 'dark', label: ['A dark room and no screens', 'Karanlık oda, ekran yok'], stats: { health: 3, smarts: 1 }, level: -1, result: ['A week of nothing. The fog lifted.', 'Bir hafta hiçbir şey. Sis dağıldı.'] },
        { id: 'work', label: ['Back to work at once', 'Hemen işe dön'], stats: { health: -3, smarts: -1 }, level: 1, result: ['You read the same email eleven times.', 'Aynı e-postayı on bir kez okudun.'] },
      ],
    },
  },
  {
    id: 'tonsillitis', kind: 'acute', ages: [4, 25], w: 5, drain: 2, heal: 0.7, cure: 0.9,
    name: ['tonsillitis', 'bademcik iltihabı'],
    onset: ['Swallowing became a decision you had to think about.', 'Yutkunmak üzerine düşünmen gereken bir karar oldu.'],
    live: {
      title: ['Your throat is on fire again.', 'Boğazın yine yanıyor.'],
      text: ['The doctor is talking about taking your tonsils out.', 'Doktor bademciklerini aldırmaktan bahsediyor.'],
      options: [
        { id: 'remove', label: ['Have them out', 'Aldır'], usd: -700, stats: { health: 4 }, level: -1, result: ['A week of ice cream, and no more burning throats.', 'Bir hafta dondurma, sonra bir daha boğaz yanması yok.'] },
        { id: 'wait', label: ['Wait and see', 'Bekleyip gör'], stats: { health: -1 }, result: ['It calmed down. For now.', 'Yatıştı. Şimdilik.'] },
      ],
    },
  },

  // ------------------------------------------------------------------ chronic
  {
    id: 'asthma', kind: 'chronic', ages: [3, 90], w: 4, drain: 2, cure: 0.85,
    name: ['asthma', 'astım'],
    onset: ['Running for the bus left you wheezing far longer than it should have.', 'Otobüse yetişmek için koşunca olması gerekenden çok daha uzun süre hırıldadın.'],
    live: {
      title: ['Your inhaler is your best friend.', 'En yakın arkadaşın inhalerin.'],
      text: ['Pollen season has arrived and so has the tight chest.', 'Polen mevsimi geldi, göğüs sıkışması da.'],
      options: [
        { id: 'plan', label: ['Stick to the plan', 'Plana sadık kal'], stats: { health: 3 }, level: -1, result: ['Inhaler morning and night. The season passed without drama.', 'Sabah akşam inhaler. Mevsim olaysız geçti.'] },
        { id: 'swim', label: ['Take up swimming', 'Yüzmeye başla'], usd: -150, stats: { health: 4, happiness: 2 }, result: ['Your lungs liked the pool more than you expected.', 'Ciğerlerin havuzu beklediğinden çok sevdi.'] },
        { id: 'forget', label: ['Leave the inhaler at home', 'İnhaleri evde unut'], stats: { health: -4 }, level: 1, result: ['A long, frightening afternoon. You never forgot it again.', 'Uzun ve korkutucu bir öğleden sonra. Bir daha hiç unutmadın.'] },
      ],
    },
  },
  {
    id: 'migraine', kind: 'chronic', ages: [14, 70], w: 5, drain: 1, mood: 1, cure: 0.8,
    name: ['migraines', 'migren'],
    onset: ['A headache came with its own light show.', 'Bir baş ağrısı kendi ışık gösterisiyle geldi.'],
    live: {
      title: ['A migraine on the worst possible day.', 'En olmadık günde migren.'],
      text: ['Today of all days. The light is knives and the sound is worse.', 'Bir bugün eksikti. Işık bıçak gibi, ses daha da beter.'],
      options: [
        { id: 'cancel', label: ['Cancel everything', 'Her şeyi iptal et'], stats: { health: 2, happiness: -2 }, result: ['You lay in the dark and the day went on without you.', 'Karanlıkta yattın ve gün sensiz devam etti.'] },
        { id: 'neuro', label: ['See a neurologist', 'Nöroloğa git'], usd: -400, stats: { health: 2 }, level: -1, result: ['A diary, a trigger list and a pill that works. Fewer bad days.', 'Bir günlük, tetikleyici listesi ve işe yarayan bir hap. Kötü günler azaldı.'] },
        { id: 'coffee', label: ['Coffee and painkillers', 'Kahve ve ağrı kesici'], stats: { happiness: 1, health: -2 }, level: 1, result: ['You got through the day. The next one charged interest.', 'Günü atlattın. Ertesi gün faiziyle geri aldı.'] },
      ],
    },
  },
  {
    id: 'diabetes', kind: 'chronic', ages: [35, 95], w: 4, drain: 3, cure: 0.8,
    name: ['type 2 diabetes', 'tip 2 diyabet'],
    onset: ['Thirsty all the time, tired all the time. The blood test had a word for it.', 'Sürekli susuz, sürekli yorgun. Kan tahlilinin bunun için bir kelimesi vardı.'],
    live: {
      title: ['Dessert is now a maths problem.', 'Tatlı artık bir matematik problemi.'],
      text: ['Your nurse wants your numbers down. Your family wants you at the baklava table.', 'Hemşiren değerlerinin düşmesini istiyor. Ailen ise seni baklava sofrasında görmek istiyor.'],
      options: [
        { id: 'walk', label: ['Walk every evening', 'Her akşam yürü'], stats: { health: 4 }, level: -1, result: ['Thirty minutes a day. The numbers came down.', 'Günde otuz dakika. Değerler düştü.'] },
        { id: 'one', label: ['One small slice', 'Küçük bir dilim'], stats: { happiness: 3 }, result: ['A very small slice, eaten very slowly.', 'Çok küçük bir dilim, çok yavaş yenmiş.'] },
        { id: 'all', label: ['Who is counting?', 'Kim sayıyor ki?'], stats: { happiness: 4, health: -4 }, level: 1, result: ['Your nurse was counting.', 'Hemşiren sayıyordu.'] },
      ],
    },
  },
  {
    id: 'hypertension', kind: 'chronic', ages: [35, 95], w: 6, drain: 2, cure: 0.85,
    name: ['high blood pressure', 'yüksek tansiyon'],
    onset: ['The pharmacy machine beeped at you and printed a frown.', 'Eczanedeki tansiyon aleti sana öttü ve kaşlarını çatan bir sonuç bastı.'],
    live: {
      title: ['Your blood pressure wants a word.', 'Tansiyonun seninle konuşmak istiyor.'],
      text: ['Less salt, less stress, more walking. Pick at least one.', 'Daha az tuz, daha az stres, daha çok yürüyüş. En az birini seç.'],
      options: [
        { id: 'salt', label: ['Cut the salt', 'Tuzu azalt'], stats: { health: 3, happiness: -1 }, level: -1, result: ['Food tasted of food. You got used to it.', 'Yemekler yemek tadında oldu. Alıştın.'] },
        { id: 'pills', label: ['Take the pills, every day', 'İlaçları her gün iç'], usd: -50, stats: { health: 3 }, level: -1, result: ['A tiny pill and a calmer number.', 'Minicik bir hap ve daha sakin bir sayı.'] },
        { id: 'news', label: ['Watch the news instead', 'Onun yerine haberleri izle'], stats: { health: -3 }, level: 1, result: ['The news did not help.', 'Haberler yardımcı olmadı.'] },
      ],
    },
  },
  {
    id: 'back_pain', kind: 'chronic', ages: [28, 90], w: 6, drain: 1, mood: 1, cure: 0.75,
    name: ['a slipped disc', 'bel fıtığı'],
    onset: ['You bent down to pick up a sock and your back filed for divorce.', 'Bir çorabı almak için eğildin ve belin boşanma davası açtı.'],
    live: {
      title: ['Your back has opinions about chairs.', 'Belinin sandalyeler hakkında fikirleri var.'],
      text: ['Sitting hurts, standing hurts, lying down is fine but frowned upon in meetings and queues.', 'Oturmak acıtıyor, ayakta durmak acıtıyor; yatmak iyi geliyor ama toplantıda da kuyrukta da pek hoş karşılanmıyor.'],
      options: [
        { id: 'physio', label: ['Physiotherapy', 'Fizik tedavi'], usd: -300, stats: { health: 3 }, level: -1, result: ['Twelve sessions and a lot of planks. You stand up straighter.', 'On iki seans ve bolca plank. Artık daha dik duruyorsun.'] },
        { id: 'chair', label: ['Buy a fancy chair', 'Pahalı bir sandalye al'], usd: -400, stats: { happiness: 3 }, result: ['The chair is magnificent. Your back is cautiously optimistic.', 'Sandalye muhteşem. Belin temkinli bir şekilde iyimser.'] },
        { id: 'lift', label: ['Help a friend move house', 'Arkadaşının taşınmasına yardım et'], stats: { happiness: 2, health: -3 }, level: 1, result: ['The sofa won.', 'Kanepe kazandı.'] },
      ],
    },
  },
  {
    id: 'arthritis', kind: 'chronic', ages: [50, 100], w: 6, drain: 2, cure: 0.7,
    name: ['arthritis', 'eklem kireçlenmesi'],
    onset: ['Your knees started forecasting the weather.', 'Dizlerin hava durumu tahmini yapmaya başladı.'],
    live: {
      title: ['Your joints are creaking.', 'Eklemlerin gıcırdıyor.'],
      text: ['Jar lids have become your enemies.', 'Kavanoz kapakları artık düşmanın.'],
      options: [
        { id: 'water', label: ['Water aerobics', 'Su jimnastiği'], usd: -120, stats: { health: 3, happiness: 2 }, level: -1, result: ['The pool takes the weight off. You made three friends.', 'Havuz yükünü alıyor. Üç yeni arkadaş edindin.'] },
        { id: 'gadget', label: ['Buy a jar opener', 'Kavanoz açacağı al'], usd: -15, stats: { happiness: 2 }, result: ['Victory over every pickle jar in the house.', 'Evdeki bütün turşu kavanozlarına karşı zafer.'] },
        { id: 'still', label: ['Stay in the armchair', 'Koltuktan kalkma'], stats: { health: -2 }, level: 1, result: ['The less you moved, the less you could.', 'Ne kadar az kıpırdadıysan o kadar az kıpırdayabildin.'] },
      ],
    },
  },
  {
    id: 'allergies', kind: 'chronic', ages: [4, 80], w: 5, drain: 1, cure: 0.85,
    name: ['hay fever', 'polen alerjisi'],
    onset: ['Spring arrived, and so did a sneeze that would not stop.', 'Bahar geldi, onunla birlikte de durmak bilmeyen bir hapşırık.'],
    live: {
      title: ['Hay fever season.', 'Polen mevsimi.'],
      text: ['Your eyes are streaming. Strangers keep asking if you are all right.', 'Gözlerin akıyor. Yabancılar iyi olup olmadığını sorup duruyor.'],
      options: [
        { id: 'pills', label: ['Antihistamines', 'Alerji hapı'], usd: -20, stats: { health: 2 }, level: -1, result: ['One pill and you rejoined the human race.', 'Tek hap ve insanlığa geri döndün.'] },
        { id: 'indoors', label: ['Stay indoors till June', 'Hazirana kadar evde kal'], stats: { happiness: -3 }, result: ['Safe, dry-eyed and very bored.', 'Güvende, gözlerin kuru ve çok sıkılmış.'] },
        { id: 'picnic', label: ['Go to the picnic', 'Pikniğe git'], stats: { happiness: 3, health: -2 }, result: ['Great picnic. You sneezed in every photo.', 'Harika bir piknik. Her fotoğrafta hapşırıyordun.'] },
      ],
    },
  },
  {
    id: 'reflux', kind: 'chronic', ages: [25, 90], w: 4, drain: 1, cure: 0.85,
    name: ['acid reflux', 'reflü'],
    onset: ['A late dinner came back up as a burning argument.', 'Geç yenen bir akşam yemeği yanan bir tartışma olarak geri geldi.'],
    live: {
      title: ['Heartburn after dinner again.', 'Yemekten sonra yine mide yanması.'],
      text: ['The spicy food was worth it at the time.', 'Acılı yemek o an için buna değmişti.'],
      options: [
        { id: 'early', label: ['Eat earlier, lighter', 'Daha erken ve hafif ye'], stats: { health: 2 }, level: -1, result: ['No food after eight. Nights became peaceful.', 'Akşam sekizden sonra yemek yok. Geceler huzurlu hâle geldi.'] },
        { id: 'pillow', label: ['Sleep on three pillows', 'Üç yastıkla uyu'], stats: { happiness: 1 }, result: ['You sleep sitting up like a Victorian ghost. It helps.', 'Eski bir hayalet gibi oturarak uyuyorsun. İşe yarıyor.'] },
        { id: 'chili', label: ['Extra chilli, actually', 'Aslında biraz daha acı'], stats: { happiness: 2, health: -2 }, level: 1, result: ['Bold. Regrettable. Bold.', 'Cesurca. Pişmanlık verici. Cesurca.'] },
      ],
    },
  },
  {
    id: 'cholesterol', kind: 'chronic', ages: [35, 95], w: 5, drain: 1, cure: 0.85,
    name: ['high cholesterol', 'yüksek kolesterol'],
    onset: ['A routine blood test came back with a number in bold.', 'Rutin bir kan tahlili kalın harflerle yazılmış bir sayıyla geri geldi.'],
    live: {
      title: ['The cholesterol number is still bold.', 'Kolesterol hâlâ kalın harflerle yazıyor.'],
      text: ['Your doctor has printed you a leaflet with a sad-looking sausage on it.', 'Doktorun sana üstünde üzgün bir sucuk resmi olan bir broşür bastı.'],
      options: [
        { id: 'oats', label: ['Oats for breakfast', 'Kahvaltıda yulaf'], stats: { health: 3 }, level: -1, result: ['Oats every morning. The number was no longer bold.', 'Her sabah yulaf. Sayı artık kalın harfli değil.'] },
        { id: 'statin', label: ['Take the tablets', 'İlacı kullan'], usd: -40, stats: { health: 2 }, level: -1, result: ['One small tablet. One normal number.', 'Bir küçük tablet. Bir normal sayı.'] },
        { id: 'fry', label: ['Fry-up Sunday', 'Pazar kahvaltısı, kızartmalı'], stats: { happiness: 3, health: -2 }, level: 1, result: ['Glorious. The leaflet watched from the fridge.', 'Muhteşemdi. Broşür buzdolabından izledi.'] },
      ],
    },
  },
  {
    id: 'hearing_loss', kind: 'chronic', ages: [60, 100], w: 4, drain: 0, mood: 1, cure: 0.9,
    name: ['hearing loss', 'işitme kaybı'],
    onset: ['The television has crept up to volume forty.', 'Televizyonun sesi sinsice kırka çıktı.'],
    live: {
      title: ['Pardon?', 'Efendim?'],
      text: ['You have started nodding at conversations you only half heard.', 'Yarısını duyduğun konuşmalara başını sallamaya başladın.'],
      options: [
        { id: 'aid', label: ['Get a hearing aid', 'İşitme cihazı al'], usd: -1500, stats: { happiness: 5 }, level: -1, result: ['Birds. You had forgotten about birds.', 'Kuşlar. Kuşları unutmuşsun.'] },
        { id: 'loud', label: ['Ask everyone to speak up', 'Herkesten yüksek sesle konuşmasını iste'], stats: { happiness: 1 }, result: ['Dinners became louder and somehow more fun.', 'Yemekler daha gürültülü ve nedense daha eğlenceli oldu.'] },
        { id: 'nod', label: ['Keep nodding', 'Başını sallamaya devam et'], stats: { happiness: -3 }, result: ['You agreed to a cruise you know nothing about.', 'Hakkında hiçbir şey bilmediğin bir gemi turuna evet dedin.'] },
      ],
    },
  },
  {
    id: 'eczema', kind: 'chronic', ages: [2, 60], w: 3, drain: 1, mood: 1, cure: 0.8,
    name: ['eczema', 'egzama'],
    onset: ['A dry, itchy patch appeared and refused to be ignored.', 'Kuru, kaşıntılı bir leke çıktı ve görmezden gelinmeyi reddetti.'],
    live: {
      title: ['The itch is back.', 'Kaşıntı geri geldi.'],
      text: ['Winter, wool and stress: the itch loves all three.', 'Kış, yün ve stres: kaşıntı üçünü de çok seviyor.'],
      options: [
        { id: 'cream', label: ['The proper cream, twice a day', 'Doğru krem, günde iki kez'], usd: -30, stats: { health: 2, looks: 1 }, level: -1, result: ['Calm skin, at last.', 'Sonunda sakin bir cilt.'] },
        { id: 'cotton', label: ['Swap wool for cotton', 'Yünü pamuğa çevir'], stats: { happiness: 1 }, result: ['Your jumpers are gone. So is half the itch.', 'Kazaklarının hepsi gitti. Kaşıntının yarısı da.'] },
        { id: 'scratch', label: ['Scratch it', 'Kaşı'], stats: { happiness: 2, looks: -2 }, level: 1, result: ['Bliss, for four seconds.', 'Dört saniyeliğine cennet.'] },
      ],
    },
  },
  {
    id: 'thyroid', kind: 'chronic', ages: [25, 80], w: 3, drain: 1, mood: 1, cure: 0.9,
    name: ['an underactive thyroid', 'tiroid tembelliği'],
    onset: ['Tired, cold and slow for no reason you could name.', 'Adını koyamadığın bir nedenle yorgun, üşümüş ve yavaşsın.'],
    live: {
      title: ['Your thyroid is dragging its feet.', 'Tiroidin ayak sürüyor.'],
      text: ['The doctor wants to adjust your dose.', 'Doktor dozunu ayarlamak istiyor.'],
      options: [
        { id: 'dose', label: ['Get the dose right', 'Dozu ayarlat'], usd: -60, stats: { health: 3, happiness: 2 }, level: -1, result: ['Two blood tests later you had your energy back.', 'İki kan tahlili sonra enerjin geri geldi.'] },
        { id: 'skip', label: ['Skip the follow-up', 'Kontrole gitme'], stats: { happiness: -2 }, level: 1, result: ['Tired became your personality.', 'Yorgunluk kişiliğin oldu.'] },
      ],
    },
  },

  // ------------------------------------------------------------------ mind
  {
    id: 'anxiety', kind: 'mind', ages: [14, 90], w: 5, drain: 0, mood: 2, heal: 0.12, cure: 0.75,
    name: ['anxiety', 'kaygı bozukluğu'],
    onset: ['Your heart started racing at ordinary things: an email, a doorbell, a Sunday evening.', 'Kalbin sıradan şeylerde hızlanmaya başladı: bir e-posta, bir kapı zili, bir pazar akşamı.'],
    live: {
      title: ['The worry has been loud lately.', 'Son zamanlarda endişe çok gürültülü.'],
      text: ['Your mind is running ten tabs and all of them are playing music.', 'Zihninde on sekme açık ve hepsinden müzik çalıyor.'],
      options: [
        { id: 'therapy', label: ['Talk to a therapist', 'Bir terapistle konuş'], usd: -300, stats: { happiness: 5 }, level: -1, result: ['You learned the names of the tabs, and how to close some.', 'Sekmelerin adlarını ve bazılarını nasıl kapatacağını öğrendin.'] },
        { id: 'breathe', label: ['Breathing exercises', 'Nefes egzersizleri'], stats: { happiness: 2, health: 1 }, result: ['In for four, hold, out for six. It helps more than it should.', 'Dört say al, tut, altı say ver. Olması gerekenden çok işe yarıyor.'] },
        { id: 'friend', label: ['Tell a friend', 'Bir arkadaşına anlat'], stats: { happiness: 4 }, result: ['They said "me too". The room got bigger.', '"Ben de" dedi. Oda biraz genişledi.'] },
      ],
    },
  },
  {
    id: 'depression', kind: 'mind', ages: [14, 90], w: 4, drain: 1, mood: 3, heal: 0.1, cure: 0.7,
    name: ['depression', 'depresyon'],
    onset: ['The colour went out of things, slowly, and you did not notice when.', 'Her şeyin rengi yavaş yavaş soldu ve ne zaman olduğunu fark etmedin.'],
    live: {
      title: ['A grey stretch.', 'Gri bir dönem.'],
      text: ['Getting up has become the hardest part of the day. You do not have to carry this alone.', 'Kalkmak günün en zor kısmı oldu. Bunu tek başına taşımak zorunda değilsin.'],
      options: [
        { id: 'help', label: ['Ask for professional help', 'Profesyonel destek iste'], usd: -200, stats: { happiness: 6 }, level: -1, result: ['It took a few tries to find the right person. Then, slowly, colour.', 'Doğru kişiyi bulmak birkaç deneme sürdü. Sonra yavaş yavaş renk geldi.'] },
        { id: 'family', label: ['Tell your family', 'Ailene anlat'], stats: { happiness: 4 }, result: ['They did not have answers, but they came over with food and stayed.', 'Cevapları yoktu ama yemekle geldiler ve kaldılar.'] },
        { id: 'walk', label: ['A small walk every day', 'Her gün küçük bir yürüyüş'], stats: { happiness: 2, health: 2 }, result: ['Around the block. Some days that was the whole victory.', 'Mahallenin etrafında bir tur. Bazı günler zafer bundan ibaretti.'] },
      ],
    },
  },
  {
    id: 'burnout', kind: 'mind', ages: [22, 67], w: 4, drain: 1, mood: 2, heal: 0.2, cure: 0.8,
    name: ['burnout', 'tükenmişlik'],
    onset: ['You sat in the car outside work for twenty minutes before you could go in.', 'İçeri girebilmek için iş yerinin önünde arabada yirmi dakika oturdun.'],
    live: {
      title: ['Running on empty.', 'Boş depoyla gidiyorsun.'],
      text: ['You have answered emails in your sleep. Literally, once.', 'Uykunda e-posta cevapladın. Gerçekten, bir kere.'],
      options: [
        { id: 'leave', label: ['Take proper time off', 'Gerçek bir izin al'], stats: { happiness: 5, health: 2 }, level: -1, result: ['Three weeks, phone off. You remembered who you were.', 'Üç hafta, telefon kapalı. Kim olduğunu hatırladın.'] },
        { id: 'boundary', label: ['Say no to extra work', 'Fazla işe hayır de'], stats: { happiness: 3 }, level: -1, result: ['The world did not end. Your boss adjusted.', 'Dünya yıkılmadı. Patronun alıştı.'] },
        { id: 'grind', label: ['Push harder', 'Daha çok yüklen'], stats: { happiness: -4, health: -3 }, level: 1, result: ['More hours, less of you.', 'Daha çok mesai, senden daha az.'] },
      ],
    },
  },
  {
    id: 'insomnia', kind: 'mind', ages: [18, 95], w: 5, drain: 1, mood: 1, heal: 0.2, cure: 0.75,
    name: ['insomnia', 'uykusuzluk'],
    onset: ['Three in the morning became a time you knew well.', 'Sabahın üçü iyi tanıdığın bir saat oldu.'],
    live: {
      title: ['Another night of ceiling-watching.', 'Bir gece daha tavana bakarak.'],
      text: ['You have counted sheep, cars and regrets.', 'Koyunları, arabaları ve pişmanlıkları saydın.'],
      options: [
        { id: 'routine', label: ['Same bedtime, no phone', 'Aynı saatte yat, telefon yok'], stats: { health: 2, happiness: 2 }, level: -1, result: ['Boring nights, rested mornings.', 'Sıkıcı geceler, dinlenmiş sabahlar.'] },
        { id: 'clinic', label: ['Go to a sleep clinic', 'Uyku kliniğine git'], usd: -500, stats: { health: 3 }, level: -1, result: ['They put wires on your head and solved it with a schedule.', 'Kafana kablolar bağladılar ve bir programla çözdüler.'] },
        { id: 'tea', label: ['Midnight tea and a book', 'Gece yarısı çay ve kitap'], stats: { smarts: 2 }, result: ['You read a whole novel in a week of nights.', 'Bir haftanın gecelerinde koca bir roman okudun.'] },
      ],
    },
  },
];

export const condDef = (id: string): CondDef | undefined => CONDITIONS.find((d) => d.id === id);

/**
 * More ways the common short illnesses can start (friend feedback, 2026-12-10: the same flu line every few years).
 * The first line is each condition's `onset`; these follow it, rotated per family without an RNG call (state.ts).
 */
export const ONSET_MORE: Record<string, Pair[]> = {
  flu: [
    // play test V2.1 (item 9): "half the office" reached a baker and the jobless; the onset is for everyone
    ['Everyone around you was coughing. Then you were too. A week under a blanket followed.', 'Etrafındaki herkes öksürüyordu. Sonra sen de başladın. Ardından battaniye altında bir hafta.'],
    ['You woke up shivering in a warm room. The thermometer agreed with your bones: flu.', 'Sıcak bir odada titreyerek uyandın. Termometre kemiklerinle aynı fikirdeydi: grip.'],
    ['A sore throat on Sunday, a fever on Monday, and by Wednesday you could not lift a cup of tea.', 'Pazar boğaz ağrısı, pazartesi ateş; çarşambaya kadar bir bardak çayı bile kaldıramaz oldun.'],
    ['Someone sneezed on the bus. Three days later you knew exactly who to blame.', 'Otobüste biri hapşırdı. Üç gün sonra kimi suçlayacağını çok iyi biliyordun.'],
  ],
  bronchitis: [
    ['A cold that would not leave settled lower and turned into a deep, rattling cough.', 'Bir türlü gitmeyen bir soğuk algınlığı aşağı indi ve derin, hırıltılı bir öksürüğe dönüştü.'],
    ['You coughed so hard at night that the neighbours asked if you were all right.', 'Geceleri öyle öksürdün ki komşular iyi olup olmadığını sordu.'],
  ],
  food_poisoning: [
    ['A seafood dinner that smelled fine and was not. You spent the night on the bathroom floor.', 'Kokusu iyi olan ama kendisi iyi olmayan bir deniz ürünleri yemeği. Geceyi banyonun zemininde geçirdin.'],
    ['Something from a street stall disagreed with you. Loudly. For two days.', 'Bir sokak tezgâhından yediğin bir şey sana uymadı. Gürültülü bir şekilde. İki gün boyunca.'],
  ],
  sprained_ankle: [
    ['You missed the last step on the stairs. Your ankle went one way and you went the other.', 'Merdivenin son basamağını kaçırdın. Ayak bileğin bir yana, sen öbür yana gittin.'],
    ['A pothole you did not see, a twist, and an ankle the size of an orange by evening.', 'Görmediğin bir çukur, bir burkulma ve akşama portakal büyüklüğünde bir ayak bileği.'],
  ],
  tonsillitis: [
    ['Swallowing felt like eating gravel. The doctor looked down your throat and winced.', 'Yutkunmak çakıl yemek gibiydi. Doktor boğazına bakınca yüzünü buruşturdu.'],
    ['Your throat closed to a whisper and your voice left for a holiday.', 'Boğazın daraldı, sesin fısıltıya döndü ve tatile çıktı.'],
  ],
  broken_arm: [
    ['You fell off a ladder that you knew was wobbly. The arm made a sound you will not forget.', 'Sallandığını bildiğin bir merdivenden düştün. Kolun unutamayacağın bir ses çıkardı.'],
    ['A slip on ice, a hand out to stop it, and a cast from wrist to elbow.', 'Buzda bir kayma, düşmemek için uzanan bir el ve bilekten dirseğe bir alçı.'],
  ],
};

