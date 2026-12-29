import { acc, dat, gen } from '../../i18n/tr-grammar';
import type { L } from './people-lines';

// Repetition batch 6 (Doruk, 2026-12-11: same-line repeats in one life toward 2%). The biggest single repeat was a
// small child hugging a grown-up (three lines). Same rules as people-lines-pool.ts: he/she in English, no line names
// a relative who may not exist, and nothing says "the first time".

/** The player is a small child (up to 12) hugging someone bigger; mixed into HUG_SMALL. */
export const HUG_SMALL_MORE: L[] = [
  ({ N, He, him }) => [`You climbed onto ${N}'s lap and hugged ${him} around the neck. ${He} said you were strangling ${him}, happily.`, `${gen(N)} kucağına tırmanıp boynuna sarıldın. Onu boğduğunu söyledi; mutlulukla.`],
  ({ N }) => [`You hugged ${N} goodnight three times, because the first two did not count.`, `${dat(N)} iyi geceler diye üç kez sarıldın; çünkü ilk ikisi sayılmazdı.`],
  ({ N, He }) => [`You hugged ${N}'s leg and refused to walk. ${He} walked anyway, slowly, with you on board.`, `${gen(N)} bacağına sarıldın ve yürümeyi reddettin. O yine de yürüdü; yavaşça, seni de taşıyarak.`],
  ({ N, He }) => [`You ran across the playground and jumped into ${N}'s arms. ${He} caught you, just.`, `Oyun alanını koşarak geçtin ve ${gen(N)} kollarına atladın. Seni son anda yakaladı.`],
  ({ N, He, his, he }) => [`You hugged ${N} with paint on your hands. ${He} has two blue handprints on ${his} shirt now, and ${he} will not wash the shirt.`, `Ellerin boyalıyken ${dat(N)} sarıldın. Gömleğinde artık iki mavi el izi var; çıkarmadı.`],
  ({ N, He }) => [`You gave ${N} a hug and a drawing at the same time. ${He} did not know which to hold first.`, `${dat(N)} aynı anda hem sarıldın hem bir resim verdin. Hangisini önce tutacağını bilemedi.`],
  ({ N }) => [`You hugged ${N} after a bad dream and stayed there until the dark stopped being scary.`, `Kötü bir rüyadan sonra ${dat(N)} sarıldın ve karanlık korkutucu olmaktan çıkana kadar öyle kaldın.`],
  ({ N, He }) => [`You squeezed ${N} as hard as you could. ${He} made a squeaking noise, which you thought was hilarious.`, `${dat(N)} bütün gücünle sıktın. Gıcırtı gibi bir ses çıkardı; sen buna bayıldın.`],
  ({ N, he, He }) => [`You hugged ${N} from behind while ${he} was cooking. ${He} gave you a taste from the spoon.`, `${N} yemek yaparken arkadan sarıldın. Sana kaşıktan tattırdı.`],
  ({ N, He }) => [`You hugged ${N} at the school gate and then ran off without looking back. ${He} watched you all the way in.`, `Okul kapısında ${dat(N)} sarıldın, sonra arkana bakmadan koştun. İçeri girene kadar seni izledi.`],
  ({ N, He }) => [`You gave ${N} a hug with your coat still on and your hat over your eyes. ${He} hugged the coat back.`, `Montun hâlâ üstünde, bereni gözüne kadar indirmiş hâlde ${dat(N)} sarıldın. O da montuna sarıldı.`],
  ({ N }) => [`You hugged ${N} and said "I love you this much", with your arms open as wide as possible.`, `${dat(N)} sarıldın ve kollarını sonuna kadar açıp "Seni bu kadar seviyorum" dedin.`],
  ({ N, He }) => [`You hugged ${N} on the sofa and fell asleep halfway through a story. ${He} finished it anyway, quietly.`, `Kanepede ${dat(N)} sarıldın ve bir hikâyenin ortasında uyuyakaldın. O yine de hikâyeyi sessizce bitirdi.`],
  ({ N, him }) => [`You hugged ${N} with a mouthful of biscuit. There are crumbs on ${him} still.`, `Ağzın bisküvi doluyken ${dat(N)} sarıldın. Üstünde hâlâ kırıntılar var.`],
  ({ N, He }) => [`You crept up and hugged ${N} by surprise. ${He} jumped, then laughed, then hugged you back twice as hard.`, `Sessizce yaklaşıp ${dat(N)} sürpriz bir şekilde sarıldın. Önce irkildi, sonra güldü, sonra sana iki kat sıkı sarıldı.`],
];

/** Spend time: more lines by pool (the first two parts of the pool name, e.g. time:kid-grown). */
export const TIME_MORE: Record<string, L[]> = {
  'time:kid-grown': [
    ({ N }) => [`${N} took you to the library and let you choose eight books. You read the pictures of all eight on the bus home.`, `${N} seni kütüphaneye götürdü ve sekiz kitap seçmene izin verdi. Eve dönerken otobüste sekizinin de resimlerine baktın.`],
    ({ N }) => [`You and ${N} planted seeds in yoghurt pots. You checked the pots every hour for a week.`, `${N} ile yoğurt kaplarına tohum ektiniz. Bir hafta boyunca her saat kontrol ettin.`],
    ({ N }) => [`${N} showed you how to skip stones. Yours sank; the one ${N} threw bounced six times. You practised all afternoon.`, `${N} sana suya taş sektirmeyi gösterdi. Seninki battı, onunki altı kez sekti. Bütün öğleden sonra çalıştın.`],
    ({ N }) => [`You and ${N} went to the zoo. You liked the penguins best and the gift shop even more.`, `${N} ile hayvanat bahçesine gittiniz. En çok penguenleri, ondan da çok hediyelik eşya dükkânını sevdin.`],
    ({ N }) => [`${N} taught you to tie your shoelaces with a rhyme about rabbits. You still say it in your head.`, `${N} sana tavşanlı bir tekerlemeyle ayakkabı bağlamayı öğretti. Hâlâ içinden söylüyorsun.`],
    ({ N, he }) => [`You and ${N} made a cake for nobody's birthday. You licked the bowl; ${he} licked the spoon.`, `${N} ile kimsenin doğum günü olmayan bir gün için pasta yaptınız. Kaseyi sen, kaşığı o yaladı.`],
    ({ N }) => [`${N} took you to the market and let you pay. You counted the coins very slowly and very proudly.`, `${N} seni pazara götürdü ve parayı senin ödemene izin verdi. Bozuklukları çok yavaş ve çok gururla saydın.`],
    ({ N }) => [`You and ${N} flew a kite on the hill. It crashed four times and flew once, beautifully.`, `${N} ile tepede uçurtma uçurdunuz. Dört kez düştü, bir kez de çok güzel uçtu.`],
  ],
  'time:kid-kid': [
    ({ N }) => [`You and ${N} dug a hole in the garden to reach the other side of the world. You reached a worm.`, `${N} ile dünyanın öbür ucuna ulaşmak için bahçede çukur kazdınız. Bir solucana ulaştınız.`],
    ({ N }) => [`You and ${N} put on a show for the family. Nobody understood the story, and everybody clapped.`, `${N} ile aileye bir gösteri yaptınız. Kimse hikâyeyi anlamadı, herkes alkışladı.`],
    ({ N }) => [`You and ${N} collected snails and gave every one a name. Then you let every snail go.`, `${N} ile salyangoz toplayıp her birine isim verdiniz. Sonra hepsini serbest bıraktınız.`],
    ({ N }) => [`You and ${N} built a den in the bushes and made rules for it. Rule one: no grown-ups.`, `${N} ile çalıların arasında bir sığınak yapıp kurallar koydunuz. Birinci kural: büyükler giremez.`],
    ({ N }) => [`You and ${N} had a race to the corner twenty times. You both won, by your own count.`, `${N} ile köşeye kadar yirmi kez yarıştınız. Kendi hesabınıza göre ikiniz de kazandınız.`],
    ({ N }) => [`You and ${N} drew a treasure map and hid a sweet at the end. Then you ate the treasure.`, `${N} ile bir hazine haritası çizip sonuna bir şeker sakladınız. Sonra hazineyi yediniz.`],
  ],
  'time:kid-baby': [
    ({ N, He }) => [`You sang ${N} a song you made up. ${He} clapped at the wrong moments, which you allowed.`, `${dat(N)} kendi uydurduğun bir şarkıyı söyledin. Yanlış yerlerde alkışladı; buna izin verdin.`],
    ({ N, He }) => [`You built a tower of blocks for ${N} to knock down. ${He} knocked it down eleven times. Neither of you got bored.`, `${N} yıksın diye küplerden kule yaptın. On bir kez yıktı. İkiniz de sıkılmadınız.`],
    ({ N, He }) => [`You let ${N} hold your finger. ${He} would not let go, so you stayed.`, `${dat(N)} parmağını tutturdun. Bırakmadı, sen de kaldın.`],
  ],
  'time:baby-grown': [
    ({ N }) => [`${N} carried you round the garden and named every flower. You tried to eat a daisy.`, `${N} seni kucağında bahçede gezdirip her çiçeğin adını söyledi. Sen bir papatyayı yemeye çalıştın.`],
    ({ N }) => [`${N} blew bubbles for you. You laughed so hard you got hiccups.`, `${N} senin için sabun köpüğü üfledi. O kadar güldün ki hıçkırık tuttu.`],
    ({ N }) => [`${N} danced with you in the kitchen to the radio. You bounced, mostly in time.`, `${N} mutfakta radyodaki müzikle seninle dans etti. Sen de çoğunlukla ritme uyarak zıpladın.`],
    ({ N }) => [`${N} took you for a walk in the pram and you fell asleep before the end of the street.`, `${N} seni pusetle yürüyüşe çıkardı; sokağın sonuna varmadan uyudun.`],
  ],
  'time:teen-grown': [
    ({ N, he }) => [`You and ${N} drove to the coast for a day. You chose the music; ${he} chose the café.`, `${N} ile bir günlüğüne sahile gittiniz. Müziği sen, kafeyi o seçti.`],
    ({ N }) => [`${N} taught you to change a tyre. You were bad at it and secretly proud.`, `${N} sana lastik değiştirmeyi öğretti. Beceriksizdin ama gizliden gurur duydun.`],
    ({ N, he, He }) => [`You and ${N} stayed up late talking about the future. ${He} listened more than ${he} talked.`, `${N} ile geç saatlere kadar gelecek hakkında konuştunuz. Konuştuğundan çok dinledi.`],
    ({ N }) => [`You and ${N} went to a match together. You shouted at the referee in perfect agreement.`, `${N} ile birlikte maça gittiniz. Hakeme tam bir uyum içinde bağırdınız.`],
    ({ N }) => [`${N} took you shopping for clothes and only made two comments. A personal record.`, `${N} seni kıyafet almaya götürdü ve yalnızca iki yorum yaptı. Kişisel rekor.`],
  ],
  'time:grown-kid': [
    ({ N, He }) => [`You took ${N} to the museum. ${He} liked the dinosaurs, the lift and the toilets, in that order.`, `${acc(N)} müzeye götürdün. Sırasıyla dinozorları, asansörü ve tuvaletleri sevdi.`],
    ({ N, He }) => [`You and ${N} made pancakes in funny shapes. Most were circles. ${He} called every one an animal.`, `${N} ile komik şekilli krepler yaptınız. Çoğu daireydi. Hepsine hayvan dedi.`],
    ({ N, He }) => [`You read ${N} a long story and did the voices. ${He} corrected two of the voices.`, `${dat(N)} uzun bir hikâye okudun ve sesleri yaptın. İkisini düzeltti.`],
    ({ N }) => [`You and ${N} built a bird feeder. No birds came for a week, then every bird in town did.`, `${N} ile bir kuş yemliği yaptınız. Bir hafta hiç kuş gelmedi, sonra hepsi geldi.`],
    ({ N, He }) => [`You took ${N} to the swimming pool. ${He} jumped in a hundred times and you counted every one.`, `${acc(N)} havuza götürdün. Yüz kez suya atladı ve sen her birini saydın.`],
  ],
  'time:grown-teen': [
    ({ N }) => [`You taught ${N} to drive in an empty car park. You both survived and both laughed a lot.`, `${dat(N)} boş bir otoparkta araba kullanmayı öğrettin. İkiniz de hayatta kaldınız ve çok güldünüz.`],
    ({ N, his }) => [`You and ${N} went to a concert of ${his} choice. You did not understand it and enjoyed it anyway.`, `${N} ile onun seçtiği bir konsere gittiniz. Anlamadın ama yine de keyif aldın.`],
    ({ N, He }) => [`${N} showed you a video game. You were terrible. ${He} was very patient, for once.`, `${N} sana bir video oyunu gösterdi. Berbattın. O da bu sefer çok sabırlıydı.`],
    ({ N, he }) => [`You and ${N} went for a late-night drive and ${he} told you something important. You listened and did not lecture.`, `${N} ile gece geç saatte arabayla gezdiniz ve sana önemli bir şey anlattı. Dinledin ve nasihat etmedin.`],
    ({ N, he }) => [`You and ${N} cooked a meal from a recipe ${he} found online. It worked, and ${he} took a photo of it.`, `${N} ile onun internette bulduğu bir tarifi pişirdiniz. Oldu, o da fotoğrafını çekti.`],
  ],
  'time:grown-grown': [
    ({ N }) => [`You and ${N} visited a garden centre and argued about plants for an hour. You both bought the same one.`, `${N} ile bir fidanlığa gidip bir saat bitkiler hakkında tartıştınız. İkiniz de aynısını aldınız.`],
    ({ N }) => [`You and ${N} sat in a café and watched people go by, making up a story for each passer-by.`, `${N} ile bir kafede oturup gelip geçenleri izlediniz ve her biri için bir hikâye uydurdunuz.`],
    ({ N }) => [`You and ${N} cleared out a cupboard together and found things from twenty years ago. It took all day.`, `${N} ile birlikte bir dolabı boşalttınız ve yirmi yıl öncesinden kalma şeyler buldunuz. Bütün gün sürdü.`],
    ({ N }) => [`You and ${N} went to see a film neither of you had heard of. It was wonderful.`, `${N} ile ikinizin de adını duymadığı bir filme gittiniz. Harikaydı.`],
    ({ N }) => [`You and ${N} took the long way home on foot and talked about nothing important. It was important.`, `${N} ile eve uzun yoldan yürüyerek döndünüz ve önemli hiçbir şey konuşmadınız. Önemliydi.`],
    ({ N }) => [`You and ${N} fixed a wobbly table together with a book of matches and a lot of advice.`, `${N} ile sallanan bir masayı bir kibrit kutusu ve bolca akıl vererek birlikte düzelttiniz.`],
    ({ N }) => [`You and ${N} spent an afternoon in a nearby town, eating ice cream in the wind.`, `${N} ile yakındaki bir kasabada rüzgârda dondurma yiyerek bir öğleden sonra geçirdiniz.`],
    ({ N }) => [`You and ${N} went to an evening class together and were the worst two students in it, happily.`, `${N} ile birlikte bir akşam kursuna gittiniz ve oradaki en kötü iki öğrenci oldunuz; mutlu mutlu.`],
    ({ N }) => [`You and ${N} went to a flea market and came home with a lamp neither of you needed.`, `${N} ile bit pazarına gidip ikinizin de ihtiyacı olmayan bir lambayla eve döndünüz.`],
    ({ N }) => [`You and ${N} spent a rainy afternoon watching old films and talking over every single scene.`, `${N} ile yağmurlu bir öğleden sonra eski filmler izleyip her birinin üstüne konuştunuz.`],
    ({ N }) => [`You and ${N} walked along the water until the lights came on across the bay.`, `${N} ile koyun karşısında ışıklar yanana kadar su kenarında yürüdünüz.`],
    ({ N }) => [`You and ${N} went to a concert in a park and sat on the grass at the very back.`, `${N} ile parktaki bir konsere gidip en arkada çimenlere oturdunuz.`],
    ({ N }) => [`You and ${N} spent a morning at a market tasting cheese you could not afford.`, `${N} ile bir sabahı pazarda alamayacağınız peynirleri tadarak geçirdiniz.`],
    ({ N }) => [`You and ${N} went for a long drive with no destination and stopped for tea at a roadside stall.`, `${N} ile hiçbir yere gitmeyen uzun bir araba gezisine çıktınız ve yol kenarında bir tezgâhta çay molası verdiniz.`],
    ({ N }) => [`You and ${N} looked through an old photo album and laughed at everybody's haircuts.`, `${N} ile eski bir fotoğraf albümüne bakıp herkesin saç modeline güldünüz.`],
    ({ N }) => [`You and ${N} painted a room together. The room looks fine; the two of you look like abstract art.`, `${N} ile birlikte bir odayı boyadınız. Oda iyi görünüyor; siz ikiniz soyut sanat gibi görünüyorsunuz.`],
    ({ N }) => [`You and ${N} fed the ducks at a pond and named each one. The big one is called the Admiral.`, `${N} ile bir göletteki ördekleri besleyip her birine isim verdiniz. Büyüğünün adı Amiral.`],
    ({ N }) => [`You and ${N} sat on a balcony until late, saying very little, which was plenty.`, `${N} ile geç saate kadar bir balkonda oturup çok az konuştunuz; o da yetti.`],
  ],
};
