import type { ActivityDef, ContentPack, Ctx } from '../types';
import { rotate, say, type Pair } from '../base/lines';
import { wage } from '../base/util';
import { dietYear, healthEvents } from './events';
import { careUsd, conds, hasAny, hasKind, healthOf, healthSchedule, healthTiles, healthYear, shiftCond } from './state';
import { condDef } from './conditions';
import { because } from '../locks';

/**
 * Body & Mind (free, always on). Conditions that stay with a life until they are treated or outgrown: 10 that pass,
 * 12 that are managed for good, 4 of the mind. A new one is felt one year and named the next (the diagnosis, which all but wins that year's random draw), the
 * Treatment activity opens care for the worst one, and a severe one can end in the emergency room. Care costs a
 * co-payment in countries with public healthcare and the full bill in the US. See conditions.ts for the data.
 */

const MARTIAL: Pair[] = [
  ['You learned to fall properly. It is the most useful thing you have ever learned.', 'Düzgün düşmeyi öğrendin. Şimdiye kadar öğrendiğin en işe yarar şey bu.'],
  ['Your instructor said your stance was "promising". You will remember this forever.', 'Hocan duruşunun "umut verici" olduğunu söyledi. Bunu sonsuza dek hatırlayacaksın.'],
  ['You sparred with someone half your size and lost with dignity.', 'Senin yarı boyundaki biriyle antrenman maçı yaptın ve onurunla kaybettin.'],
  ['A new belt colour. You wore it home on the bus.', 'Yeni bir kuşak rengi. Otobüste eve onunla döndün.'],
  ['You kicked a pad so hard the whole class went quiet.', 'Bir mindere öyle bir tekme attın ki bütün sınıf sustu.'],
  ['Forty push-ups, a lot of shouting, and a strange kind of calm afterwards.', 'Kırk şınav, bolca bağırış ve ardından tuhaf bir sükûnet.'],
  ['You practised a kata in the kitchen and broke nothing. Growth.', 'Mutfakta kata çalıştın ve hiçbir şey kırmadın. Gelişme bu.'],
  ['Your instructor bowed to you first. You bowed back far too low.', 'Hocan önce sana selam verdi. Sen de fazlasıyla eğilerek karşılık verdin.'],
  ['You finally tied your belt the right way without looking. It took longer than any kick.', 'Sonunda kuşağını bakmadan doğru bağladın. Bu, herhangi bir tekmeden uzun sürdü.'],
  ['A child in the class corrected your stance, politely. They were right.', 'Sınıftaki bir çocuk duruşunu kibarca düzeltti. Haklıydı.'],
  ['You blocked a punch you did not see coming. Your arm saw it. Training works.', 'Geldiğini görmediğin bir yumruğu blokladın. Kolun gördü. Antrenman işe yarıyor.'],
  ['Cold mats, a quiet hall, and an hour where your head was empty of everything but breathing.', 'Soğuk minderler, sessiz bir salon ve kafanda nefesten başka hiçbir şeyin olmadığı bir saat.'],
  ['You practised the same throw forty times. On the forty-first, it felt like nothing at all. That was the point.', 'Aynı atışı kırk kez çalıştın. Kırk birincide hiçbir şey hissetmedin. Mesele de buydu.'],
  ['The instructor paired you with the strongest person in the room. You lasted longer than you expected, which was not long.', 'Hoca seni salondaki en güçlü kişiyle eşleştirdi. Beklediğinden uzun dayandın; yani pek uzun değil.'],
  ['You learned a throw and practised it on a very patient partner, forty times.', 'Bir fırlatma tekniği öğrendin ve onu çok sabırlı bir partner üzerinde kırk kez denedin.'],
  ['A grading day: you forgot the second form halfway through, then remembered it with your feet.', 'Kuşak sınavı günü: ikinci formu yarısında unuttun, sonra ayakların hatırladı.'],
  ['You held a horse stance until your legs shook. The instructor said "good" once, which is rare.', 'Bacakların titreyene kadar at duruşunda kaldın. Eğitmen bir kez "iyi" dedi; bu nadirdir.'],
  ['You helped teach the children\'s class. They were fearless, loud and much better at falling than you.', 'Çocuk sınıfının dersine yardım ettin. Korkusuz, gürültücü ve düşmekte senden çok daha iyiydiler.'],
  ['Sparring went well until you started thinking. Then it went less well.', 'Antrenman maçı sen düşünmeye başlayana kadar iyi gitti. Sonra o kadar iyi gitmedi.'],
  ['Your kicks got higher this year. So did your confidence, slightly faster.', 'Bu yıl tekmelerin yükseldi. Özgüvenin de, biraz daha hızlı.'],
];

const YOGA: Pair[] = [
  ['You held a pose called "tree" and wobbled like one in a storm.', '"Ağaç" denen bir duruşu tuttun ve fırtınadaki bir ağaç gibi sallandın.'],
  ['The last ten minutes were lying down. Best ten minutes of the week.', 'Son on dakika yerde uzanmaktı. Haftanın en iyi on dakikası.'],
  ['You touched your toes and held it for a whole breath. Your old PE teacher would be proud.', 'Ayak parmaklarına dokundun ve bir nefes boyunca öyle kaldın. Okuldaki beden öğretmenin seninle gurur duyardı.'],
  ['Someone fell asleep in the final pose and snored gently. Nobody minded.', 'Biri son duruşta uyuyakaldı ve hafifçe horladı. Kimse aldırmadı.'],
  ['You breathed in, breathed out, and for an hour nothing was urgent.', 'Nefes aldın, nefes verdin ve bir saat boyunca hiçbir şey acil değildi.'],
  ['Your back said thank you, quietly, the next morning.', 'Ertesi sabah belin sessizce teşekkür etti.'],
  ['You did yoga in the park. A dog joined in and was better at it.', 'Parkta yoga yaptın. Bir köpek de katıldı ve senden iyiydi.'],
  ['The teacher said "listen to your body". Your body said "lunch".', 'Hoca "bedenini dinle" dedi. Bedenin "öğle yemeği" dedi.'],
  ['You fell out of a balance pose and took the person next to you with you. You both laughed through the rest of the class.', 'Bir denge duruşundan düştün ve yanındakini de götürdün. Dersin geri kalanında ikiniz de güldünüz.'],
  ['Sunrise yoga on a rooftop. You were half asleep for the first half and wide awake for the rest.', 'Bir çatıda gün doğumu yogası. İlk yarısında yarı uykuluydun, kalanında tamamen uyanık.'],
  ['Your mind wandered to your shopping list seven times. The teacher said that is normal. You still bought the milk.', 'Aklın yedi kez alışveriş listesine kaydı. Hoca bunun normal olduğunu söyledi. Sütü yine de aldın.'],
  ['You did a short session at home with a video. The cat lay on your mat for most of it.', 'Evde bir videoyla kısa bir seans yaptın. Kedi çoğu zaman matının üstünde yattı.'],
  ['For a whole hour your shoulders came down from your ears. You noticed only when they went back up.', 'Omuzların koca bir saat boyunca kulaklarından aşağıda durdu. Ancak geri çıkınca fark ettin.'],
  ['A slow class for stiff people. You were the stiffest. You were also the happiest leaving.', 'Tutuk insanlar için yavaş bir ders. En tutuk olan sendin. Çıkarken en mutlu olan da sendin.'],
  ['You balanced on one leg for a full minute. Then you looked at the clock and fell over.', 'Tam bir dakika tek ayak üstünde durdun. Sonra saate baktın ve devrildin.'],
  ['The teacher said to let go of your thoughts. You let go of most of them and kept the one about dinner.', 'Hoca düşüncelerini bırakmanı söyledi. Çoğunu bıraktın, akşam yemeğiyle ilgili olanı tuttun.'],
  ['An outdoor class in the park. A dog joined in for the stretches and was better at them than you.', 'Parkta açık havada bir ders. Bir köpek esneme hareketlerine katıldı ve senden iyiydi.'],
  ['You stopped comparing yourself to the person in front. Your back felt better at once.', 'Kendini öndeki kişiyle kıyaslamayı bıraktın. Sırtın hemen rahatladı.'],
  ['A slow class on a rainy evening. You left lighter than you came, and the rain had stopped.', 'Yağmurlu bir akşam yavaş bir ders. Geldiğinden daha hafif çıktın; yağmur da dinmişti.'],
  ['You finally managed the pose you had been failing at for months, and nobody saw. You did it again anyway.', 'Aylardır beceremediğin duruşu sonunda yaptın ve kimse görmedi. Yine de bir kez daha yaptın.'],
];

const CHECKUP_CLEAR: Pair[] = [
  ['A full check-up: blood, heart, eyes, the lot. All clear.', 'Kapsamlı bir check-up: kan, kalp, göz, hepsi. Her şey temiz.'],
  ['The doctor said "very good" four times. You counted.', 'Doktor dört kez "çok iyi" dedi. Saydın.'],
  ['You ran on a treadmill with wires on your chest. Your heart is boringly healthy.', 'Göğsünde kablolarla koşu bandında koştun. Kalbin sıkıcı derecede sağlıklı.'],
  ['Everything normal, except your vitamin D. Go outside, the doctor said.', 'Her şey normal, D vitamini hariç. Biraz dışarı çık, dedi doktor.'],
  ['The nurse found your vein on the first go and said you have \'excellent veins\'. You will take any compliment.', 'Hemşire damarını tek seferde buldu ve \'harika damarların var\' dedi. Her iltifatı kabul ediyorsun.'],
  ['Your cholesterol is fine, your blood pressure is fine, and the doctor told you to keep doing whatever you are doing. You are not sure what that is.', 'Kolesterolün iyi, tansiyonun iyi; doktor ne yapıyorsan yapmaya devam et dedi. Ne yaptığından emin değilsin.'],
  ['An hour in a paper gown and three waiting rooms. All clear. You celebrated with a pastry, which felt like cheating.', 'Kâğıt bir önlükle bir saat ve üç bekleme salonu. Her şey temiz. Bir poğaçayla kutladın; kopya çekmek gibi geldi.'],
  ['The eye test showed your glasses need updating. Everything else is in good order.', 'Göz testi gözlüklerinin yenilenmesi gerektiğini gösterdi. Gerisi yolunda.'],
  ['The doctor asked about your sleep, your stress and your family history. You answered honestly. All clear, and a lot to think about.', 'Doktor uykunu, stresini ve aile geçmişini sordu. Dürüstçe cevapladın. Her şey temiz; düşünecek de çok şey var.'],
  ['The results came back so normal that the doctor seemed slightly disappointed. You were not.', 'Sonuçlar o kadar normal çıktı ki doktor biraz hayal kırıklığına uğramış gibiydi. Sen uğramadın.'],
  ['You were nervous all week for nothing. Clean results, a firm handshake and a reminder to drink more water.', 'Bütün hafta boşuna gerildin. Temiz sonuçlar, sıkı bir el sıkışma ve daha çok su içmen gerektiğini hatırlatan bir not.'],
  ['They weighed you, measured you and listened to your chest for a long time. \'Nothing to worry about,\' said the doctor. You finally breathed out.', 'Tarttılar, ölçtüler, göğsünü uzun uzun dinlediler. \'Endişelenecek bir şey yok\' dedi doktor. O gün nihayet rahat bir nefes aldın.'],
  ['A new doctor, younger than your shoes, read your results twice and said: "Honestly, enviable."', 'Ayakkabılarından genç yeni bir doktor sonuçlarını iki kere okudu ve "Açıkçası, imrenilecek," dedi.'],
  ['Your blood pressure was perfect, except for the first reading, which was nerves. All clear.', 'Tansiyonun kusursuzdu; ilk ölçüm hariç, o da heyecandandı. Her şey temiz.'],
  ['All clear, and a leaflet about stretching that you actually read on the bus home.', 'Her şey temiz; bir de eve dönerken otobüste gerçekten okuduğun esneme hareketleri broşürü.'],
  ['The hearing test made you feel like a spy, pressing a button for tiny beeps. Perfect hearing. All clear.', 'İşitme testi sana kendini casus gibi hissettirdi; minik bip seslerine düğmeye bastın. Kulakların kusursuz. Her şey temiz.'],
  ['The doctor said your results were "a textbook". You decided to take that as praise.', 'Doktor sonuçlarının "ders kitabı gibi" olduğunu söyledi. Bunu övgü olarak almaya karar verdin.'],
  ['A long morning of tests and a short, happy phone call a week later. All fine.', 'Uzun bir sabah tahliller ve bir hafta sonra kısa, sevindirici bir telefon. Her şey yolunda.'],
  ['You fasted for the blood test and thought about breakfast the whole time. All clear, and breakfast was wonderful.', 'Kan tahlili için aç kaldın ve bütün süre kahvaltıyı düşündün. Her şey temiz; kahvaltı da harikaydı.'],
  ['Your heart, lungs and bones are all doing their jobs quietly. The doctor wished more patients were like you.', 'Kalbin, akciğerlerin ve kemiklerin işlerini sessizce yapıyor. Doktor keşke bütün hastalar senin gibi olsa dedi.'],
];

/** A check-up for someone living with a long-term condition (no RNG call: rotated per family). */
const CHECKUP_MANAGED: Pair[] = [
  ['The check-up was thorough. Your doctor fine-tuned your treatment.', 'Check-up çok kapsamlıydı. Doktorun tedavine ince ayar yaptı.'],
  ['The numbers were better than last time. The doctor changed one dose and told you to keep walking.', 'Değerler geçen seferkinden iyiydi. Doktor bir dozu değiştirdi ve yürümeye devam etmeni söyledi.'],
  ['A long appointment with a doctor who actually listened. You left with a new plan and fewer pills.', 'Gerçekten dinleyen bir doktorla uzun bir randevu. Yeni bir planla ve daha az ilaçla çıktın.'],
  ['Blood tests, a scan and a long chat. Nothing new, which is the best news there is with this.', 'Kan tahlili, bir tarama ve uzun bir sohbet. Yeni bir şey yok; bu durumda alınabilecek en iyi haber bu.'],
  ['The specialist and your doctor finally talked to each other. Your treatment makes more sense now.', 'Uzman ile doktorun sonunda birbiriyle konuştu. Tedavin artık daha mantıklı.'],
  ['Your doctor compared this year with last year and nodded slowly. Steady is good. Steady is the goal.', 'Doktorun bu yılı geçen yılla karşılaştırdı ve yavaşça başını salladı. İstikrarlı olmak iyi. Amaç da bu.'],
  ['A new medicine with fewer side effects. You feel more like yourself on it already.', 'Daha az yan etkisi olan yeni bir ilaç. Şimdiden kendin gibi hissediyorsun.'],
  ['The nurse who has seen you for years asked about your family by name. The numbers were fine too.', 'Yıllardır seni gören hemşire ailenin adını tek tek sorarak hâlini hatırını sordu. Değerler de iyiydi.'],
  ['Your doctor said you know your condition better than most of the books do. The plan stays as it is.', 'Doktorun durumunu çoğu kitaptan iyi bildiğini söyledi. Plan olduğu gibi kalıyor.'],
  ['Some numbers up, some down, and a small change to your routine. Under control, the doctor said.', 'Bazı değerler yukarıda, bazıları aşağıda ve düzeninde küçük bir değişiklik. Doktor kontrol altında dedi.'],
  ['A quick check-up between other errands. Everything where it should be, more or less.', 'Başka işlerin arasında hızlı bir kontrol. Her şey olması gereken yerde, aşağı yukarı.'],
  ['The doctor drew a little graph of your last few years. The line was flatter than you feared.', 'Doktor son birkaç yılının küçük bir grafiğini çizdi. Çizgi korktuğundan daha düzdü.'],
  ['You brought a list of questions and the doctor answered every one. You crossed them off in the corridor.', 'Bir soru listesi getirdin ve doktor hepsini cevapladı. Koridorda tek tek üstlerini çizdin.'],
  ['The check-up took ten minutes and the waiting room took two hours. The result was good, at least.', 'Kontrol on dakika, bekleme salonu iki saat sürdü. En azından sonuç iyiydi.'],
];

const activities: ActivityDef[] = [
  {
    id: 'hl_treat',
    label: (c) => c.t('Treatment', 'Tedavi'),
    description: (c) => c.t('Get care for what ails you', 'Rahatsızlığın için tedavi ol'),
    group: 'Mind & Body',
    minAge: 4,
    jailOk: true,
    available: (c) => hasAny(c.p),
    lockReason: because('Nothing to treat', 'Tedavi gerektiren bir hastalığın yok'),
    run: () => ({ event: 'hl.treat' }),
  },
  {
    id: 'hl_checkup',
    jailOk: false,
    label: (c) => c.t('Full check-up', 'Kapsamlı check-up'),
    description: (c) => c.t('Catch things early', 'Erkenden yakala'),
    group: 'Mind & Body',
    minAge: 30,
    available: (c) => c.p.money >= wage(c, careUsd(c, 250)),
    run: (c) => {
      c.h.money(-wage(c, careUsd(c, 250)), 'health');
      const h = healthOf(c.p);
      h.checkup = c.s.year;
      const list = conds(c.p).filter((x) => condDef(x.id)?.kind === 'chronic');
      if (list.length) {
        for (const x of list) x.managed = true;
        return rotate(c, 'hl_checkup.chronic', CHECKUP_MANAGED, c.s.year);
      }
      c.h.stat('happiness', 2);
      return say(c, 'hl_checkup', CHECKUP_CLEAR);
    },
  },
  {
    id: 'hl_diet',
    jailOk: false,
    label: (c) => c.t('Diet', 'Diyet'),
    description: (c) => c.t('Change how you eat', 'Beslenmeni değiştir'),
    group: 'Mind & Body',
    minAge: 14,
    run: () => ({ event: 'hl.diet' }),
  },
  {
    id: 'hl_martial',
    jailOk: false,
    label: (c) => c.t('Martial arts', 'Dövüş sanatları'),
    description: (c) => c.t('Kicks, falls and discipline', 'Tekme, düşüş ve disiplin'),
    group: 'Mind & Body',
    minAge: 6,
    maxAge: 70,
    run: (c) => {
      // one draw: a rare twisted ankle, otherwise a good class
      if (c.rng.chance(0.06) && !conds(c.p).some((x) => x.id === 'sprained_ankle') && conds(c.p).length < 3) {
        healthOf(c.p).conds.push({ id: 'sprained_ankle', level: 1, since: c.s.year });
        return rotate(c, 'hl.martial.hurt', MARTIAL_HURT, c.s.year);
      }
      c.h.stat('health', 2);
      c.h.stat('looks', 1);
      c.h.stat('happiness', 1);
      return say(c, 'hl_martial', MARTIAL);
    },
  },
  {
    id: 'hl_yoga',
    label: (c) => c.t('Yoga', 'Yoga'),
    description: (c) => c.t('Stretch, breathe, slow down', 'Esne, nefes al, yavaşla'),
    group: 'Mind & Body',
    minAge: 12,
    jailOk: true,
    run: (c) => {
      c.h.stat('happiness', 2);
      c.h.stat('health', 1);
      // the mind sometimes eases a little (one draw, only when there is something to ease)
      if (hasKind(c.p, 'mind') && c.rng.chance(0.2)) {
        const x = conds(c.p).find((k) => condDef(k.id)?.kind === 'mind')!;
        shiftCond(c.p, x.id, -1, c.s.year);
        return c.t('Something unclenched during the last pose, and it stayed unclenched.', 'Son duruşta içinde bir şey gevşedi ve öyle kaldı.');
      }
      return say(c, 'hl_yoga', YOGA);
    },
  },
];

export const healthPack: ContentPack = {
  id: 'health',
  title: 'Body & Mind',
  description: 'Conditions that stay with you until they are treated, care by country, the emergency room, diets and classes.',
  rating: 'all',
  entitlement: null,
  events: healthEvents,
  activities,
  onYear: (c: Ctx) => {
    healthYear(c);
    dietYear(c);
  },
  schedule: healthSchedule,
  lifeTiles: healthTiles,
};

// repetition batch 6: one-line outcomes that came back most often in a life, now turned per life (no rng draw)
const MARTIAL_HURT: Pair[] = [
  ['You landed a jump badly. Your ankle swelled up like a lemon.', 'Bir sıçrayıştan kötü düştün. Ayak bileğin limon gibi şişti.'],
  ['You blocked a kick with your wrist instead of your arm. Two weeks with a bandage.', 'Bir tekmeyi kolunla değil bileğinle karşıladın. İki hafta sargıyla dolaştın.'],
  ['A partner\'s elbow found your nose. Nothing broken, but a fine black eye.', 'Bir partnerinin dirseği burnunu buldu. Kırık yok ama güzel bir morluk.'],
  ['You pulled a muscle in your back showing off. You walked like an old man for a week.', 'Hava atarken sırtını incittin. Bir hafta yaşlı biri gibi yürüdün.'],
  ['You twisted your knee on the mat. The instructor sent you home with ice and a lecture.', 'Minderde dizini burktun. Eğitmen seni buz ve bir nasihatle eve yolladı.'],
  ['A bad fall in sparring. Sore ribs and a new respect for the mat.', 'Antrenman maçında kötü bir düşüş. Ağrıyan kaburgalar ve mindere yeni bir saygı.'],
];
