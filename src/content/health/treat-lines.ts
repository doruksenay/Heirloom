import type { Pair } from '../base/lines';

/** Treatment outcomes (hl.treat / hl.diagnosis), turned through per life without an rng draw. */

export const GP_NOT_YET: ((a: { n: string; T: string }) => Pair)[] = [
  ({ n, T }) => [`The doctor tried something for ${n}. Not yet.`, `${T} için doktor bir şey denedi. Henüz olmadı.`],
  ({ n, T }) => [`New tablets for ${n} and a check-up in a month. No change yet.`, `${T} için yeni haplar ve bir ay sonrasına kontrol. Henüz değişiklik yok.`],
  () => [`The doctor listened, nodded and wrote a prescription. Your body is not convinced yet.`, `Doktor dinledi, başını salladı ve reçete yazdı. Vücudun henüz ikna olmadı.`],
  () => [`Blood tests, a long wait and "come back if it does not settle". It has not settled.`, `Kan tahlilleri, uzun bir bekleyiş ve "geçmezse yine gel". Geçmedi.`],
  ({ n, T }) => [`The first treatment for ${n} did nothing. The doctor has a second idea.`, `${T} için ilk tedavi işe yaramadı. Doktorun ikinci bir fikri var.`],
  () => [`You took every pill on time. "Give it a season," the doctor said.`, `Her hapı vaktinde aldın. Doktor "Bir mevsim ver," dedi.`],
];
export const GP_CLEARED: ((a: { n: string; T: string }) => Pair)[] = [
  ({ n, T }) => [`The treatment worked. No more ${n}.`, `Tedavi işe yaradı. ${T} geride kaldı.`],
  () => [`The right medicine, a week of rest, and it was gone.`, `Doğru ilaç, bir hafta dinlenme ve geçti gitti.`],
  () => [`The doctor said you could stop coming. You did not argue.`, `Doktor artık gelmene gerek olmadığını söyledi. İtiraz etmedin.`],
  () => [`It cleared up so quietly that you only noticed a month later.`, `O kadar sessizce geçti ki ancak bir ay sonra fark ettin.`],
  () => [`Back to normal. You celebrated with a long walk.`, `Her şey normale döndü. Uzun bir yürüyüşle kutladın.`],
];
export const GP_CHRONIC: ((a: { n: string; T: string }) => Pair)[] = [
  ({ T }) => [`It is chronic and will not go away, but it is under control now: it costs you half as much each year.`, `${T} kronik, tamamen geçmez; ama artık kontrol altında ve her yıl eskisinin yarısı kadar yıpratıyor.`],
  ({ T }) => [`It will stay with you, but the new treatment keeps it quiet: half the yearly toll from now on.`, `${T} seninle kalacak ama yeni tedavi onu sessiz tutuyor: bundan sonra yıllık yükü yarı yarıya.`],
  ({ T }) => [`Daily tablets and a check-up every six months. It is under control and takes half as much out of you each year.`, `Her gün ilaç ve altı ayda bir kontrol. ${T} kontrol altında; her yıl senden eskisinin yarısı kadarını alıyor.`],
  ({ T }) => [`The doctor found a routine that works. It is still there, but it costs you half as much a year.`, `Doktor işe yarayan bir düzen buldu. ${T} hâlâ orada ama yılda eskisinin yarısı kadar yıpratıyor.`],
];
export const SPEC_FAIL: Pair[] = [
  ['An expensive appointment and a careful "let us watch it".', 'Pahalı bir randevu ve dikkatli bir "takip edelim".'],
  ['A scan, a second opinion and a bill. "Come back in six months," the specialist said.', 'Bir tarama, ikinci bir görüş ve bir fatura. Uzman "Altı ay sonra yine gelin," dedi.'],
  ['The specialist was brilliant and very expensive and, for now, no help at all.', 'Uzman çok iyiydi, çok pahalıydı ve şimdilik hiçbir işe yaramadı.'],
  ['Forty minutes of questions and a new plan. Nothing has changed yet.', 'Kırk dakikalık sorular ve yeni bir plan. Henüz hiçbir şey değişmedi.'],
];
export const SPEC_CLEARED: Pair[] = [
  ['The specialist knew exactly what to do. You are better.', 'Uzman tam olarak ne yapacağını biliyordu. İyileştin.'],
  ['One look and the specialist knew. A short course of treatment, and it was over.', 'Uzman bir bakışta anladı. Kısa bir tedavi ve bitti.'],
  ['Expensive, quick and completely right. You walked out feeling years younger.', 'Pahalı, hızlı ve tamamen doğru. Yıllarca gençleşmiş gibi çıktın.'],
  ['The specialist fixed in a month what had bothered you for a year.', 'Uzman bir yıldır seni rahatsız eden şeyi bir ayda düzeltti.'],
];
export const SPEC_CHRONIC: ((a: { n: string; T: string }) => Pair)[] = [
  ({ T }) => [`The specialist found the right treatment. It is chronic and stays, but it is well under control now.`, `Uzman doğru tedaviyi buldu. ${T} kronik, geçmez; ama artık iyice kontrol altında.`],
  ({ T }) => [`A new plan from someone who has seen a thousand cases like yours. It stays, but it barely troubles you now.`, `Senin gibi bin vaka görmüş birinden yeni bir plan. ${T} kalıcı ama artık seni pek rahatsız etmiyor.`],
  ({ T }) => [`The specialist changed everything your doctor had tried. It is not gone, but it is the quietest it has been in years.`, `Uzman doktorunun denediği her şeyi değiştirdi. ${T} geçmedi ama yıllardır bu kadar sakin olmamıştı.`],
];
export const HOME_OK: Pair[] = [
  ['Rest, tea and a hot-water bottle. It passed.', 'Dinlenme, çay ve sıcak su torbası. Geçti.'],
  ['Soup, sleep and a day under a blanket. It passed on its own.', 'Çorba, uyku ve battaniyenin altında bir gün. Kendiliğinden geçti.'],
  ['Lemon, honey and an early night, three nights running. It worked.', 'Limon, bal ve üst üste üç gece erken yatmak. İşe yaradı.'],
  ['You did nothing heroic, just rested properly. It went.', 'Kahramanca bir şey yapmadın, sadece doğru dürüst dinlendin. Geçti.'],
];
export const HOME_NO: Pair[] = [
  ['Your grandmother\'s methods were comforting and nothing else.', 'Büyükannenin yöntemleri iç ısıttı ama o kadar.'],
  ['Herbal tea, a warm scarf and a lot of hope. Only the scarf helped, and only a little.', 'Bitki çayı, sıcak bir atkı ve bolca umut. Yalnızca atkı işe yaradı, o da biraz.'],
  ['A neighbour swore by an onion on the chest. The neighbour was wrong.', 'Bir komşu göğse soğan koymaya yemin etti. Komşu yanılıyordu.'],
  ['You rested, sort of, between everything else. It did not take the hint.', 'Her şeyin arasında, bir nevi dinlendin. O pek anlamadı.'],
];
export const IGNORE_ACUTE: Pair[] = [
  ['Out of sight, out of mind. Mostly out of mind.', 'Gözden ırak, gönülden ırak. Daha çok gönülden.'],
  ['You decided it would sort itself out. You are still waiting to see.', 'Kendiliğinden düzeleceğine karar verdin. Hâlâ görmeyi bekliyorsun.'],
  ['You had no time to be ill, so you were not, officially.', 'Hasta olmaya vaktin yoktu, o yüzden resmî olarak değildin.'],
  ['You told everyone it was nothing, often enough that you started to believe it.', 'Herkese bir şey olmadığını söyledin; o kadar çok söyledin ki inanmaya başladın.'],
];
export const THERAPY_SLOW: Pair[] = [
  ['The first sessions were hard work. You are going back.', 'İlk seanslar zorlu geçti. Gitmeye devam ediyorsun.'],
  ['You spent most of a session talking about the weather. The therapist let you, and said that was fine.', 'Bir seansın çoğunu hava durumundan konuşarak geçirdin. Terapist izin verdi ve sorun olmadığını söyledi.'],
  ['Some weeks you left lighter, some weeks heavier. You keep going.', 'Bazı haftalar daha hafif, bazı haftalar daha ağır çıktın. Gitmeye devam ediyorsun.'],
  ['It is slower than you hoped. The therapist says slow is normal.', 'Umduğundan yavaş. Terapist yavaşın normal olduğunu söylüyor.'],
];
export const THERAPY_CLEARED: Pair[] = [
  ['Week by week the weight lifted. You feel like yourself again.', 'Hafta hafta yük hafifledi. Yeniden kendin gibi hissediyorsun.'],
  ['One day you noticed you had not thought about it for a week. Then a month.', 'Bir gün bir haftadır onu düşünmediğini fark ettin. Sonra bir aydır.'],
  ['The therapist said you might not need to come back. You both smiled.', 'Terapist artık gelmene gerek kalmayabileceğini söyledi. İkiniz de gülümsediniz.'],
];
export const THERAPY_PART: Pair[] = [
  ['You have tools now, and someone in your corner.', 'Artık elinde araçlar ve yanında biri var.'],
  ['It has not gone, but you know what to do when it comes back.', 'Geçmedi ama geri geldiğinde ne yapacağını biliyorsun.'],
  ['You have learned to see it coming. That alone has changed a lot.', 'Geldiğini görmeyi öğrendin. Yalnızca bu bile çok şeyi değiştirdi.'],
];
export const MEDS_FAIL: Pair[] = [
  ['This prescription did not suit you. The doctor wants to try another.', 'Bu reçete sana uymadı. Doktor başka bir şey denemek istiyor.'],
  ['The tablets made you sleepy and changed nothing else. Back to the doctor.', 'Haplar seni uyuşturdu, başka hiçbir şeyi değiştirmedi. Yine doktora.'],
  ['A few weeks of side effects and no real change. The doctor is adjusting the dose.', 'Birkaç hafta yan etki, gerçek bir değişiklik yok. Doktor dozu ayarlıyor.'],
];
export const MEDS_OK: Pair[] = [
  ['It took a few weeks to work, and then the floor was solid again.', 'Etki etmesi birkaç hafta sürdü, sonra ayağının altındaki zemin yeniden sağlamlaştı.'],
  ['Slowly, the colour came back into things. You noticed it first in the mornings.', 'Yavaş yavaş her şeyin rengi geri geldi. Önce sabahları fark ettin.'],
  ['A small tablet, a big difference. You can laugh again without trying.', 'Küçük bir hap, büyük bir fark. Artık zorlamadan gülebiliyorsun.'],
];
export const TALK_OK: Pair[] = [
  ['Saying it out loud made it smaller. Much smaller.', 'Yüksek sesle söylemek onu küçülttü. Hem de çok.'],
  ['A long walk, an honest talk, and the knot loosened at last.', 'Uzun bir yürüyüş, dürüst bir konuşma ve düğüm sonunda çözüldü.'],
  ['You cried, then laughed, then ate a whole cake together. It helped more than anything.', 'Ağladın, sonra güldün, sonra birlikte koca bir pasta yediniz. Her şeyden çok işe yaradı.'],
];
export const TALK_SOFT: Pair[] = [
  ['They listened. It did not fix it, but you were less alone with it.', 'Dinledi. Bir şeyi çözmedi ama onunla daha az yalnızdın.'],
  ['A late phone call and a lot of patience on the other end. It is still there, but lighter.', 'Gece geç bir telefon ve hattın öbür ucunda bolca sabır. Hâlâ orada ama daha hafif.'],
  ['Tea at the kitchen table, and nobody tried to fix you. That was the gift.', 'Mutfak masasında çay ve kimse seni düzeltmeye çalışmadı. Asıl hediye buydu.'],
  ['You said more than you meant to. Nothing changed, except that someone knows now.', 'Niyet ettiğinden fazlasını söyledin. Hiçbir şey değişmedi; yalnızca artık biri biliyor.'],
];
export const PUSH_ON: Pair[] = [
  ['You carried on. It came with you.', 'Devam ettin. O da seninle geldi.'],
  ['You filled every hour so there was no room to feel it. It found room anyway.', 'Hissetmeye yer kalmasın diye her saati doldurdun. O yine de yer buldu.'],
  ['"Fine," you said, to everyone, all year. Nobody believed you, least of all you.', 'Bütün yıl herkese "İyiyim," dedin. Kimse inanmadı, en çok da sen.'],
  ['You put it in a box and sat on the lid. The box got heavier.', 'Onu bir kutuya koyup kapağına oturdun. Kutu ağırlaştı.'],
];
