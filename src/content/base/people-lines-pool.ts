import { abl, acc, dat, gen, wth } from '../../i18n/tr-grammar';
import type { L } from './people-lines';
import type { Young } from './people-lines-more';

// Repetition batch 2 (Doruk, 2026-12-10: same-line repeats in one life toward 2%). The round-4 interactions had two or
// three lines per relationship; these are mixed into every pool (engine/interactions.ts). Grown lines fit anyone grown
// up (a parent, a grandparent, a sibling, a partner, a grown child, a friend), young lines fit a child of that age
// whoever they are to you. Same rules as people-lines-more.ts: he/she in English, no line names a relative who may not
// exist, and nothing says "the first time".

export type PoolId = 'call' | 'hug' | 'joke' | 'cook' | 'help' | 'gossip' | 'sorry' | 'holiday' | 'insult' | 'game' | 'compliment';

/** For anyone grown up. */
export const GROWN_MORE: Record<PoolId, L[]> = {
  call: [
    ({ N, He }) => [`You called ${N} and got the answering machine message, which you have known by heart for years. ${He} called back within the hour.`, `${acc(N)} aradın, yıllardır ezbere bildiğin telesekreter mesajı çıktı. Bir saat içinde geri aradı.`],
    ({ N, he }) => [`You called ${N} about nothing in particular. Somehow it took an hour and ${he} sounded lighter at the end.`, `${acc(N)} öylesine aradın. Nasılsa bir saat sürdü ve sonunda sesi daha hafif geliyordu.`],
    ({ N, He }) => [`${N} was on a bus and could only whisper. ${He} whispered a whole story anyway.`, `${N} otobüsteydi ve ancak fısıldayabiliyordu. Yine de koca bir hikâyeyi fısıldayarak anlattı.`],
    ({ N, He }) => [`You called ${N} during a football match. ${He} gave you the score every two minutes, whether you asked or not.`, `${acc(N)} bir maç sırasında aradın. Sorsan da sormasan da iki dakikada bir skoru verdi.`],
    ({ N, his }) => [`You called ${N} and could hear ${his} kettle boiling. You made tea too, and it felt like sitting together.`, `${acc(N)} aradın; çaydanlığının kaynadığını duyabiliyordun. Sen de çay demledin; yan yana oturmak gibiydi.`],
    ({ N, He }) => [`You called ${N} to ask how to fix something. ${He} explained it three times and then said "just bring it here".`, `Bir şeyi nasıl tamir edeceğini sormak için ${acc(N)} aradın. Üç kez anlattı, sonra "getir buraya" dedi.`],
    ({ N, He }) => [`A short call with ${N}: two minutes, a joke and "talk soon". ${He} meant it, and so did you.`, `${wth(N)} kısa bir telefon: iki dakika, bir espri ve "yakında konuşuruz". O da ciddiydi, sen de.`],
    ({ N, he }) => [`You rang ${N} while waiting in a queue. By the time you reached the front ${he} had told you three pieces of news.`, `Bir kuyrukta beklerken ${acc(N)} aradın. Sıra sana gelene kadar üç haber vermişti bile.`],
    ({ N, He, him }) => [`You called ${N} just to say you had seen something that reminded you of ${him}. ${He} was very pleased.`, `Sırf ona onu hatırlatan bir şey gördüğünü söylemek için ${acc(N)} aradın. Çok sevindi.`],
    ({ N, he }) => [`You called ${N} and ${he} put you on speaker so you could join dinner. You heard the forks and felt at home.`, `${acc(N)} aradın ve akşam yemeğine katılabilesin diye seni hoparlöre aldı. Çatal seslerini duydun ve kendini evde hissettin.`],
    ({ N }) => [`A long call with ${N} about nothing and everything. You were both surprised by the time when you hung up.`, `${wth(N)} hiçbir şey ve her şey hakkında uzun bir telefon. Kapattığınızda saate ikiniz de şaşırdınız.`],
    ({ N, He }) => [`You called ${N} with good news. ${He} was happier about it than you were.`, `İyi bir haberle ${acc(N)} aradın. Senden daha çok sevindi.`],
    ({ N, He }) => [`You called ${N} by accident from your pocket. ${He} listened to your whole shopping trip and told you later.`, `Cebinden yanlışlıkla ${acc(N)} aradın. Bütün alışverişini dinledi ve sonra sana anlattı.`],
  ],
  hug: [
    ({ N, He }) => [`You hugged ${N} goodbye at the station. ${He} waved until the train was out of sight.`, `İstasyonda ${dat(N)} sarılıp vedalaştın. Tren gözden kaybolana kadar el salladı.`],
    ({ N, He }) => [`${N} looked tired, so you hugged ${N} without saying why. ${He} held on a little longer than usual.`, `${N} yorgun görünüyordu; nedenini söylemeden sarıldın. Her zamankinden biraz daha uzun tuttu.`],
    ({ N }) => [`You hugged ${N} in the rain, both of you laughing because neither had an umbrella.`, `Yağmurun altında ${dat(N)} sarıldın; ikinizin de şemsiyesi olmadığı için gülüyordunuz.`],
    ({ N, He }) => [`A quick hug with ${N} in the hallway, coats still on. ${He} smelled of cold air and coffee.`, `Koridorda, montlar hâlâ üstünüzde, ${wth(N)} kısa bir sarılma. Soğuk hava ve kahve kokuyordu.`],
    ({ N, He }) => [`You hugged ${N} after good news. ${He} lifted you off your feet, which neither of you expected.`, `İyi bir haberden sonra ${dat(N)} sarıldın. Seni yerden kaldırdı; ikiniz de beklemiyordunuz.`],
    ({ N, He }) => [`You hugged ${N} after a long week. ${He} patted your back three times, the way ${N} always does.`, `Uzun bir haftanın sonunda ${dat(N)} sarıldın. Hep yaptığı gibi sırtına üç kez vurdu.`],
    ({ N }) => [`You and ${N} hugged in the kitchen while the pasta boiled over. Worth it.`, `Makarna taşarken ${N} ile mutfakta sarıldınız. Değdi.`],
    ({ N, He }) => [`You hugged ${N} at the door and forgot what you came to say. ${He} remembered for you.`, `Kapıda ${dat(N)} sarıldın ve ne söylemeye geldiğini unuttun. O senin yerine hatırladı.`],
    ({ N, He }) => [`You hugged ${N} at the door for no reason. ${He} asked what was wrong. Nothing was, which was the point.`, `Kapıda hiç sebepsiz ${dat(N)} sarıldın. Ne olduğunu sordu. Hiçbir şey yoktu; mesele de buydu.`],
    ({ N, He, his }) => [`You hugged ${N} after a long day. ${He} patted your back twice, which in ${his} language means a great deal.`, `Uzun bir günün sonunda ${dat(N)} sarıldın. Sırtına iki kez hafifçe vurdu; onun dilinde bu çok şey demek.`],
    ({ N }) => [`A long hug with ${N} in the kitchen while the pasta boiled over. Neither of you let go first.`, `Makarna taşarken mutfakta ${wth(N)} uzun uzun sarıldınız. İkiniz de önce bırakmadınız.`],
    ({ N, He }) => [`You hugged ${N} at the airport arrivals gate. ${He} pretended not to be emotional and failed completely.`, `Havalimanında gelenler kapısında ${dat(N)} sarıldın. Duygulanmamış gibi yapmaya çalıştı ve tamamen başarısız oldu.`],
    ({ N, he, He, his }) => [`You hugged ${N} on ${his} birthday and whispered something only ${he} heard. ${He} smiled all evening.`, `Doğum gününde ${dat(N)} sarıldın ve yalnızca onun duyduğu bir şey fısıldadın. Bütün akşam gülümsedi.`],
    ({ N, he, He }) => [`You gave ${N} a sideways hug on the sofa during a sad film. ${He} said ${he} was not crying. ${He} was.`, `Hüzünlü bir film sırasında kanepede ${dat(N)} yandan sarıldın. Ağlamadığını söyledi. Ağlıyordu.`],
  ],
  joke: [
    ({ N, He }) => [`You told ${N} a pun so bad that ${N} walked out of the room. ${He} came back to tell you a worse one.`, `${dat(N)} öyle kötü bir kelime oyunu yaptın ki odadan çıktı. Daha kötüsünü söylemek için geri geldi.`],
    ({ N, He }) => [`You did an impression of someone you both know. ${N} laughed so hard ${He.toLowerCase()} had to sit on the floor.`, `İkinizin de tanıdığı birinin taklidini yaptın. ${N} gülmekten yere oturmak zorunda kaldı.`],
    ({ N, He }) => [`You told ${N} a joke in the middle of a serious conversation. ${He} tried not to laugh and failed completely.`, `Ciddi bir konuşmanın ortasında ${dat(N)} bir espri yaptın. Gülmemeye çalıştı ve tamamen başarısız oldu.`],
    ({ N, He }) => [`You sent ${N} a joke by message. ${He} replied with a voice note of just laughing.`, `${dat(N)} mesajla bir fıkra yolladın. Sadece gülmekten oluşan bir sesli mesajla cevap verdi.`],
    ({ N, He }) => [`You told ${N} the joke ${He.toLowerCase()} told you years ago, as if it were new. ${He} noticed, and laughed anyway.`, `${dat(N)} yıllar önce onun sana anlattığı fıkrayı yeniymiş gibi anlattın. Fark etti, yine de güldü.`],
    ({ N }) => [`You and ${N} kept a joke going all afternoon. Nobody else understood it, which was the point.`, `${N} ile bir şakayı bütün öğleden sonra sürdürdünüz. Kimse anlamadı; zaten mesele de buydu.`],
    ({ N, He }) => [`You told ${N} a joke with a long setup. ${He} guessed the ending, then pretended not to, to be kind.`, `${dat(N)} uzun girişli bir fıkra anlattın. Sonunu tahmin etti, sonra nezaketen bilmiyormuş gibi yaptı.`],
    ({ N, He }) => [`You made ${N} laugh while ${He.toLowerCase()} was drinking water. You are still apologising for the shirt.`, `${N} su içerken onu güldürdün. Gömlek için hâlâ özür diliyorsun.`],
    ({ N, He }) => [`You told ${N} a joke you had heard at work. ${He} had heard it too, from you, last year.`, `${dat(N)} işte duyduğun bir fıkrayı anlattın. O da duymuştu; geçen yıl senden.`],
    ({ N, He }) => [`You did an impression of a famous person for ${N}. ${He} could not guess who, but laughed anyway.`, `${dat(N)} ünlü birinin taklidini yaptın. Kim olduğunu bilemedi ama yine de güldü.`],
    ({ N, he }) => [`You told ${N} a joke so bad ${he} groaned. Then ${he} told it to someone else the same evening.`, `${dat(N)} öyle kötü bir fıkra anlattın ki inledi. Sonra aynı akşam başka birine anlattı.`],
    ({ N }) => [`You and ${N} remembered a family story and laughed until neither of you could breathe.`, `${N} ile bir aile hikâyesini hatırladınız ve ikiniz de nefes alamayana kadar güldünüz.`],
    ({ N, He }) => [`You told ${N} a pun. ${He} left the room. ${He} came back laughing.`, `${dat(N)} bir kelime oyunu yaptın. Odadan çıktı. Gülerek geri geldi.`],
  ],
  cook: [
    ({ N, He }) => [`You made soup for ${N}, simple and hot. ${He} had two bowls and fell asleep on the sofa.`, `${N} için basit, sıcacık bir çorba yaptın. İki kâse içti ve kanepede uyuyakaldı.`],
    ({ N, He }) => [`You tried a recipe from a video for ${N}. It looked nothing like the video. ${He} said it tasted better than it looked, which was true.`, `${N} için bir videodaki tarifi denedin. Videoya hiç benzemedi. Göründüğünden lezzetli olduğunu söyledi; doğruydu.`],
    ({ N }) => [`You cooked a big pot of something for ${N} and sent half of it home in a container. The container never came back.`, `${N} için koca bir tencere yemek yaptın ve yarısını bir kapla eve yolladın. Kap bir daha geri gelmedi.`],
    ({ N, He }) => [`You made breakfast for ${N} on a slow Sunday: eggs, bread, cheese and tea. ${He} stayed until lunch.`, `Ağır akan bir pazar günü ${N} için kahvaltı hazırladın: yumurta, ekmek, peynir ve çay. Öğlene kadar kaldı.`],
    ({ N, He }) => [`You baked a cake for ${N}. It sank in the middle. ${He} filled the hole with fruit and called it a design choice.`, `${N} için bir kek yaptın. Ortası çöktü. Çukuru meyveyle doldurdu ve buna tasarım tercihi dedi.`],
    ({ N }) => [`You and ${N} made dumplings together, badly and slowly, and ate every one.`, `${N} ile birlikte yavaş yavaş ve beceriksizce mantı yaptınız; hepsini yediniz.`],
    ({ N, He }) => [`You cooked ${N}'s favourite dish from memory. You got one thing wrong. ${He} loved it anyway.`, `${gen(N)} en sevdiği yemeği ezberden yaptın. Bir şeyi yanlış yaptın. Yine de bayıldı.`],
    ({ N, He }) => [`You barbecued for ${N} in the garden. The smoke followed ${N} wherever ${He.toLowerCase()} stood.`, `Bahçede ${N} için mangal yaptın. Duman nerede durursa onu takip etti.`],
    ({ N, He }) => [`You made ${N} breakfast in the afternoon. ${He} said it was the best kind of breakfast.`, `${N} için öğleden sonra kahvaltı hazırladın. Kahvaltının en güzel türü olduğunu söyledi.`],
    ({ N, he }) => [`You baked bread for ${N}. It was heavy enough to use as a doorstop, and ${he} ate it warm with butter anyway.`, `${N} için ekmek pişirdin. Kapı takozu olacak kadar ağırdı ama yine de sıcak sıcak tereyağıyla yedi.`],
    ({ N, He }) => [`You cooked ${N} a dish from your childhood. ${He} asked for the recipe, and you had to admit there was none.`, `${N} için çocukluğundan bir yemek pişirdin. Tarifini istedi; tarifi olmadığını itiraf etmek zorunda kaldın.`],
    ({ N, He }) => [`You made ${N} a huge salad. ${He} ate it politely and then made toast.`, `${N} için kocaman bir salata yaptın. Kibarca yedi, sonra kendine tost yaptı.`],
    ({ N, He }) => [`You cooked a curry for ${N}, much too hot. ${He} ate every bite with tears running down, out of pride.`, `${N} için fazlasıyla acı bir köri pişirdin. Gururundan gözyaşları içinde her lokmasını yedi.`],
  ],
  help: [
    ({ N, He }) => [`You asked ${N} to help you move a wardrobe. ${He} brought snacks and a strong opinion about which way to turn it.`, `Bir dolabı taşımak için ${abl(N)} yardım istedin. Atıştırmalık ve dolabın hangi yöne çevrileceğine dair güçlü bir fikirle geldi.`],
    ({ N, He }) => [`${N} helped you write a difficult email. ${He} crossed out half of it, and the half that was left was perfect.`, `${N} zor bir e-postayı yazmana yardım etti. Yarısını sildi; kalan yarısı kusursuzdu.`],
    ({ N }) => [`You asked ${N} for help with your taxes. Two hours, one calculator and a lot of sighing later, it was done.`, `Vergi işleri için ${abl(N)} yardım istedin. İki saat, bir hesap makinesi ve bolca iç çekmenin ardından iş bitti.`],
    ({ N, He }) => [`${N} came over to help you paint a room. ${He} painted the corners perfectly and talked the whole time.`, `${N} bir odayı boyamana yardıma geldi. Köşeleri kusursuz boyadı ve bütün gün konuştu.`],
    ({ N, He }) => [`You asked ${N} what to do about a problem. ${He} asked you three questions, and by the third you knew the answer.`, `Bir sorunla ilgili ${dat(N)} ne yapman gerektiğini sordun. Üç soru sordu; üçüncüsünde cevabı biliyordun.`],
    ({ N, He }) => [`${N} drove you to an appointment and waited outside. ${He} had bought you a pastry by the time you came out.`, `${N} seni bir randevuya götürdü ve dışarıda bekledi. Sen çıkana kadar sana bir poğaça almıştı.`],
    ({ N }) => [`You and ${N} fixed the leaking tap together. It still drips, but more politely.`, `${N} ile birlikte damlayan musluğu tamir ettiniz. Hâlâ damlıyor ama daha kibarca.`],
    ({ N, He }) => [`You asked ${N} to look after things while you were away. ${He} watered everything, including a plastic plant.`, `Sen yokken evle ilgilenmesi için ${abl(N)} rica ettin. Her şeyi suladı, plastik bir bitki de dahil.`],
    ({ N, He }) => [`You asked ${N} to help with your taxes. ${He} sighed, sharpened a pencil and sorted it in an hour.`, `Vergi işlerin için ${abl(N)} yardım istedin. İç çekti, bir kalem açtı ve bir saatte halletti.`],
    ({ N, He }) => [`${N} helped you paint a room. ${He} did the edges; you did the middle and most of your clothes.`, `${N} bir odayı boyamana yardım etti. Kenarları o yaptı; ortayı ve kıyafetlerinin çoğunu sen.`],
    ({ N, He }) => [`You asked ${N} for advice about a hard decision. ${He} asked you two questions and you knew the answer.`, `Zor bir karar için ${abl(N)} akıl istedin. Sana iki soru sordu ve cevabı bildin.`],
    ({ N, He }) => [`${N} helped you carry a sofa up four floors. ${He} has mentioned it at every family gathering since.`, `${N} bir kanepeyi dört kat yukarı taşımana yardım etti. O günden beri her aile toplantısında bundan bahsediyor.`],
    ({ N, He }) => [`You asked ${N} to look after your plants for a week. ${He} sent you daily photos of each one.`, `Bir haftalığına bitkilerine bakması için ${abl(N)} yardım istedin. Her birinin fotoğrafını her gün yolladı.`],
  ],
  gossip: [
    ({ N, He }) => [`${N} told you who has been seen with whom. ${He} made you swear not to tell anyone, then told you who else knew.`, `${N} kimin kimle görüldüğünü anlattı. Kimseye söylememen için yemin ettirdi, sonra başka kimlerin bildiğini anlattı.`],
    ({ N }) => [`You and ${N} analysed a wedding you both went to, table by table.`, `${N} ile ikinizin de gittiği bir düğünü masa masa incelediniz.`],
    ({ N, He }) => [`You shared a rumour with ${N}. ${He} had heard a different version, and you spent an hour working out which was true.`, `${dat(N)} bir söylenti anlattın. O başka bir versiyonunu duymuştu; hangisinin doğru olduğunu bulmak için bir saat uğraştınız.`],
    ({ N }) => [`You and ${N} discussed the new people on the street at length, as if you were writing a report.`, `${N} ile sokağa yeni taşınanları rapor yazıyormuş gibi uzun uzun konuştunuz.`],
    ({ N, He }) => [`${N} started a sentence with "I shouldn't say this, but..." ${He} said it. You were glad.`, `${N} "Bunu söylememem lazım ama..." diye başladı. Söyledi. Memnun oldun.`],
    ({ N }) => [`A cup of tea with ${N} that turned into an hour of news about people you have not seen in years.`, `${wth(N)} içilen bir çay, yıllardır görmediğin insanlar hakkında bir saatlik habere döndü.`],
    ({ N, He }) => [`You told ${N} something surprising. ${He} gasped so loudly that the people at the next table looked over.`, `${dat(N)} şaşırtıcı bir şey anlattın. Öyle yüksek sesle hayret etti ki yan masadakiler döndü baktı.`],
    ({ N }) => [`You and ${N} gossiped about a cousin's new car and agreed, out of kindness, that it was "brave".`, `${N} ile bir kuzenin yeni arabası hakkında dedikodu yaptınız ve nezaketen "cesur bir seçim" olduğunda anlaştınız.`],
    ({ N, He }) => [`You and ${N} talked about the new neighbours for an hour. ${He} already knew everything about the new family.`, `${N} ile yeni komşular hakkında bir saat konuştunuz. Bütün hikâyelerini çoktan öğrenmişti.`],
    ({ N, him }) => [`${N} told you a piece of news and then said "but you did not hear it from me". You heard it from ${him}.`, `${N} sana bir haber verdi ve "ama benden duymadın" dedi. Ondan duydun.`],
    ({ N, He }) => [`You and ${N} guessed who would get married next. ${He} has a list, with odds.`, `${N} ile sıradaki düğünün kimin olacağını tahmin ettiniz. Onun bir listesi var; oranlarıyla birlikte.`],
    ({ N }) => [`You and ${N} gossiped about a famous person you will never meet. It was very satisfying.`, `${N} ile asla tanışmayacağınız ünlü biri hakkında dedikodu yaptınız. Çok tatmin ediciydi.`],
    ({ N, his }) => [`${N} lowered ${his} voice so much that you had to lean in. The secret turned out to be about a cake.`, `${N} sesini o kadar alçalttı ki eğilmek zorunda kaldın. Sır bir pastayla ilgili çıktı.`],
  ],
  sorry: [
    ({ N, He }) => [`You said sorry to ${N} and meant it. ${He} said "I know" and put the kettle on.`, `${abl(N)} özür diledin ve içtendin. "Biliyorum" dedi ve çaydanlığı ocağa koydu.`],
    ({ N, He }) => [`You apologised to ${N} with a small gift and a long explanation. ${He} accepted the gift and stopped the explanation halfway.`, `${abl(N)} küçük bir hediye ve uzun bir açıklamayla özür diledin. Hediyeyi kabul etti, açıklamayı yarıda kesti.`],
    ({ N, He }) => [`You said sorry to ${N} on a walk, side by side, which made it easier. ${He} bumped your shoulder. That meant yes.`, `Bir yürüyüşte, yan yana yürürken ${abl(N)} özür diledin; böylesi daha kolaydı. Omzunu omzuna vurdu. Bu, evet demekti.`],
    ({ N, He }) => [`You apologised to ${N}. ${He} apologised too, for something you had forgotten. You both laughed.`, `${abl(N)} özür diledin. O da senin çoktan unuttuğun bir şey için özür diledi. İkiniz de güldünüz.`],
    ({ N, He }) => [`You told ${N} you were sorry and that ${He.toLowerCase()} had been right. ${He} asked you to say the second part again, slowly.`, `${dat(N)} özür dilediğini ve onun haklı olduğunu söyledin. İkinci kısmı yavaşça bir daha söylemeni istedi.`],
    ({ N }) => [`You and ${N} made peace over dinner. Nobody mentioned the argument, and the food was very good.`, `${N} ile bir akşam yemeğinde barıştınız. Kimse kavgadan bahsetmedi; yemek de çok güzeldi.`],
    ({ N, He }) => [`You said sorry to ${N} with flowers. ${He} said flowers were too much, and put the flowers in the best vase.`, `Çiçeklerle ${abl(N)} özür diledin. Çiçeklerin fazla olduğunu söyledi ve onları en güzel vazoya koydu.`],
    ({ N, He }) => [`You wrote ${N} a short apology on a napkin and left it by the coffee machine. ${He} kept the napkin.`, `${dat(N)} bir peçeteye kısa bir özür yazıp kahve makinesinin yanına bıraktın. Peçeteyi sakladı.`],
    ({ N, he, He }) => [`You said sorry to ${N} before ${he} could bring it up. ${He} looked almost disappointed to lose the argument.`, `${N} konuyu açamadan özür diledin. Tartışmayı kaybettiği için neredeyse hayal kırıklığına uğramış gibiydi.`],
    ({ N, He }) => [`You apologised to ${N} by fixing the thing you had broken. ${He} said that counted double.`, `Kırdığın şeyi tamir ederek ${abl(N)} özür diledin. Bunun iki kat sayıldığını söyledi.`],
    ({ N, He }) => [`You called ${N} late at night to say sorry. ${He} had been awake thinking about it too.`, `Gece geç saatte ${acc(N)} arayıp özür diledin. O da bunu düşünerek uyanık kalmıştı.`],
    ({ N, He }) => [`You said sorry to ${N} in front of everyone. ${He} said you did not have to. You both knew you did.`, `Herkesin önünde ${abl(N)} özür diledin. Gerek olmadığını söyledi. İkiniz de gerek olduğunu biliyordunuz.`],
    ({ N, He, his }) => [`You apologised to ${N} with ${his} favourite cake. ${He} forgave you with ${his} mouth full.`, `En sevdiği pastayla ${abl(N)} özür diledin. Ağzı doluyken affetti.`],
  ],
  holiday: [
    ({ N, He }) => [`You and ${N} went to the mountains for a few days. ${He} wanted to walk everywhere; you wanted to sit everywhere. You compromised on benches.`, `${N} ile birkaç günlüğüne dağlara gittiniz. O her yere yürümek, sen her yerde oturmak istedin. Banklarda uzlaştınız.`],
    ({ N, He }) => [`A week by the sea with ${N}. ${He} read four books; you read one page four times.`, `${wth(N)} deniz kenarında bir hafta. O dört kitap okudu; sen aynı sayfayı dört kez.`],
    ({ N, He }) => [`You and ${N} took a road trip with no plan. ${He} chose the music and you chose the snacks. Both of you regret nothing.`, `${N} ile plansız bir yolculuğa çıktınız. Müziği o, atıştırmalıkları sen seçtin. İkiniz de hiçbir şeyden pişman değilsiniz.`],
    ({ N }) => [`You and ${N} spent three days in an old town with crooked streets and too many churches. You got lost on purpose.`, `${N} ile eğri büğrü sokakları ve fazlasıyla kilisesi olan eski bir kasabada üç gün geçirdiniz. Bilerek kayboldunuz.`],
    ({ N, He }) => [`A spa weekend with ${N}. ${He} fell asleep during a massage and snored. The therapist pretended not to notice.`, `${wth(N)} bir kaplıca hafta sonu. Masaj sırasında uyuyakaldı ve horladı. Masöz duymamış gibi yaptı.`],
    ({ N, He }) => [`You and ${N} went to an island. The ferry was late both ways. ${He} said the waiting was part of the holiday.`, `${N} ile bir adaya gittiniz. Vapur iki yönde de gecikti. Beklemenin de tatile dahil olduğunu söyledi.`],
    ({ N }) => [`You and ${N} rented a cabin by a lake. It rained the whole time. You played cards and told old stories by the stove.`, `${N} ile göl kenarında bir kulübe kiraladınız. Hep yağmur yağdı. Sobanın başında kâğıt oynayıp eski hikâyeler anlattınız.`],
    ({ N, He }) => [`A long weekend in a big city with ${N}. ${He} wanted museums, you wanted markets. You did both and needed a holiday afterwards.`, `${wth(N)} büyük bir şehirde uzun bir hafta sonu. O müze, sen pazar istedin. İkisini de yaptınız ve sonra tatile ihtiyacınız oldu.`],
    ({ N, He }) => [`You and ${N} went somewhere neither of you could pronounce. ${He} learned "thank you" and said it to everyone, constantly.`, `${N} ile ikinizin de adını söyleyemediği bir yere gittiniz. "Teşekkürler" demeyi öğrendi ve herkese durmadan söyledi.`],
    ({ N, He }) => [`You and ${N} rented a little house in a village. ${He} made friends with the baker on the second morning.`, `${N} ile bir köyde küçük bir ev kiraladınız. İkinci sabah fırıncıyla arkadaş oldu.`],
    ({ N, He }) => [`A long weekend with ${N} in a city neither of you knew. ${He} navigated; you got lost on purpose.`, `${wth(N)} ikinizin de bilmediği bir şehirde uzun bir hafta sonu. Yolu o buldu; sen bilerek kayboldun.`],
    ({ N }) => [`You took ${N} to the seaside out of season. Empty beaches, cold wind and the best fish of the year.`, `${acc(N)} mevsim dışında deniz kenarına götürdün. Boş plajlar, soğuk rüzgâr ve yılın en güzel balığı.`],
    ({ N, He }) => [`You and ${N} took a train across the country. ${He} looked out of the window for six hours and called it perfect.`, `${N} ile ülkeyi trenle boydan boya geçtiniz. Altı saat pencereden dışarı baktı ve buna kusursuz dedi.`],
    ({ N, He }) => [`A few days in the countryside with ${N}. ${He} woke up at dawn to watch the mist; you woke up for lunch.`, `${wth(N)} kırsalda birkaç gün. Sisi izlemek için şafakta kalktı; sen öğle yemeğine kalktın.`],
  ],
  insult: [
    ({ N, He }) => [`You told ${N} ${He.toLowerCase()} has no taste in music. ${He} made you listen to a whole album to prove you wrong. You were not wrong.`, `${dat(N)} müzik zevkinin olmadığını söyledin. Haksız olduğunu kanıtlamak için sana koca bir albüm dinletti. Haksız değildin.`],
    ({ N, He }) => [`You made fun of ${N}'s driving. ${He} drove you home in total silence, very carefully.`, `${gen(N)} araba kullanmasıyla dalga geçtin. Seni eve tam bir sessizlik içinde, çok dikkatli sürerek götürdü.`],
    ({ N, He }) => [`You said ${N}'s new haircut was "a choice". ${He} heard every word you did not say.`, `${gen(N)} yeni saçının "bir tercih" olduğunu söyledin. Söylemediğin her kelimeyi duydu.`],
    ({ N, He }) => [`You told ${N} ${He.toLowerCase()} always has to be right. ${He} said that was not true, and then explained why for ten minutes.`, `${dat(N)} hep haklı çıkmak zorunda olduğunu söyledin. Bunun doğru olmadığını söyledi, sonra nedenini on dakika anlattı.`],
    ({ N, He }) => [`You laughed at ${N}'s dancing at a wedding. ${He} danced closer to you, on purpose, for the rest of the night.`, `Bir düğünde ${gen(N)} dansına güldün. Gecenin geri kalanında inadına sana daha yakın dans etti.`],
    ({ N, He }) => [`You said something sharp to ${N} about money. ${He} went quiet, and the quiet lasted all evening.`, `${dat(N)} parayla ilgili iğneleyici bir şey söyledin. Sustu; o sessizlik bütün akşam sürdü.`],
    ({ N, He }) => [`You told ${N} ${He.toLowerCase()} never listens. ${He} said "what?" You are still not sure if it was a joke.`, `${dat(N)} hiç dinlemediğini söyledin. "Ne?" dedi. Şaka olup olmadığından hâlâ emin değilsin.`],
    ({ N, He }) => [`You criticised ${N}'s choice of film. ${He} fell asleep during yours, out of revenge.`, `${gen(N)} film seçimini eleştirdin. O da intikam olarak seninkinde uyuyakaldı.`],
    ({ N, He, his }) => [`You told ${N} ${his} new haircut looked like a mistake. ${He} said the same about your whole life. Fair.`, `${dat(N)} yeni saç kesiminin bir hata gibi durduğunu söyledin. O da aynısını senin bütün hayatın için söyledi. Adil.`],
    ({ N, He }) => [`You laughed at ${N}'s singing. ${He} sang louder, on purpose, for the rest of the day.`, `${gen(N)} şarkı söylemesine güldün. Günün geri kalanında inadına daha yüksek sesle söyledi.`],
    ({ N, He }) => [`You called ${N} stubborn. ${He} refused to accept it, which rather proved your point.`, `${dat(N)} inatçı dedin. Bunu kabul etmeyi reddetti; bu da söylediğini kanıtladı.`],
    ({ N, he, He }) => [`You said ${N} always arrives late. ${He} arrived late to say ${he} did not.`, `${dat(N)} hep geç kaldığını söyledin. Kalmadığını söylemek için de geç geldi.`],
    ({ N, He }) => [`You made fun of ${N}'s shoes. ${He} wore the same shoes every time you met for a month.`, `${gen(N)} ayakkabılarıyla dalga geçtin. Bir ay boyunca her buluşmanıza onları giyerek geldi.`],
  ],
  game: [
    ({ N, He }) => [`You and ${N} played a word game. ${He} invented a word and defended it for ten minutes. It is now allowed in your family.`, `${wth(N)} kelime oyunu oynadınız. Bir kelime uydurdu ve on dakika savundu. Artık ailenizde geçerli.`],
    ({ N, He }) => [`You and ${N} played a quiz on the TV, shouting answers at the screen. ${He} was right more often and louder.`, `${N} ile televizyondaki bilgi yarışmasını ekrana cevap bağırarak oynadınız. O daha sık ve daha yüksek sesle haklıydı.`],
    ({ N }) => [`You and ${N} played table tennis in the park. Nobody kept score, and you both say you won.`, `${N} ile parkta masa tenisi oynadınız. Kimse skoru tutmadı ve ikiniz de kazandığınızı söylüyorsunuz.`],
    ({ N, He }) => [`You and ${N} played a long board game that ended at midnight. ${He} wants a rematch. You need a week.`, `${N} ile gece yarısı biten uzun bir kutu oyunu oynadınız. Rövanş istiyor. Senin bir haftaya ihtiyacın var.`],
    ({ N, He }) => [`You and ${N} did the crossword together. ${He} knew all the old film stars; you knew all the rivers.`, `${N} ile birlikte bulmaca çözdünüz. O bütün eski film yıldızlarını, sen bütün nehirleri bildin.`],
    ({ N, He }) => [`You and ${N} played darts at a bar. ${He} hit the board every time; you hit the wall twice.`, `${N} ile bir barda dart oynadınız. O her seferinde tahtayı tutturdu; sen iki kez duvarı.`],
    ({ N }) => [`You and ${N} played cards for small coins. At the end of the evening the same coins went back and forth, and nobody was richer.`, `${N} ile bozuk parasına kâğıt oynadınız. Akşamın sonunda aynı paralar gidip geldi; kimse zenginleşmedi.`],
    ({ N, He }) => [`You and ${N} played a game on your phones, side by side on the sofa, in silence. ${He} won. It was lovely.`, `${N} ile kanepede yan yana, sessizce telefonlarınızda oyun oynadınız. O kazandı. Çok güzeldi.`],
    ({ N, He }) => [`You and ${N} played backgammon on the balcony until the light went. ${He} rolled double six three times in a row.`, `${N} ile ışık gidene kadar balkonda tavla oynadınız. Üst üste üç kez düşeş attı.`],
    ({ N, He, his }) => [`You and ${N} did a jigsaw puzzle all afternoon. The last piece was missing. ${He} found it in ${his} sleeve.`, `${N} ile bütün öğleden sonra yapboz yaptınız. Son parça kayıptı. Onu kendi kolunun içinde buldu.`],
    ({ N, He }) => [`You and ${N} played cards for matchsticks. ${He} won every match in the box and refused to give any back.`, `${N} ile kibrit çöpüne kâğıt oynadınız. Kutudaki bütün çöpleri kazandı ve hiçbirini geri vermedi.`],
    ({ N }) => [`You and ${N} played a board game that nobody had played in years. Half the rules were made up. Nobody minded.`, `${N} ile yıllardır kimsenin oynamadığı bir kutu oyunu oynadınız. Kuralların yarısı uydurmaydı. Kimse aldırmadı.`],
    ({ N, He }) => [`You and ${N} played darts at a bar. ${He} hit the board once in ten throws and celebrated like a champion.`, `${N} ile bir barda dart oynadınız. On atışta bir kez tahtayı tutturdu ve şampiyon gibi kutladı.`],
    ({ N, He }) => [`You and ${N} played a crossword together over breakfast. ${He} knew all the old film stars; you knew the rest.`, `${N} ile kahvaltıda birlikte bulmaca çözdünüz. Eski film yıldızlarının hepsini o bildi; gerisini sen.`],
  ],
  compliment: [
    ({ N, He }) => [`You told ${N} ${He.toLowerCase()} has a good laugh. ${He} laughed, a little embarrassed, which proved your point.`, `${dat(N)} gülüşünün çok güzel olduğunu söyledin. Biraz utanarak güldü; bu da seni haklı çıkardı.`],
    ({ N, He }) => [`You told ${N} you admire how ${He.toLowerCase()} handles difficult people. ${He} said ${He.toLowerCase()} learned it from dealing with you.`, `${dat(N)} zor insanlarla başa çıkışına hayran olduğunu söyledin. Bunu seninle uğraşarak öğrendiğini söyledi.`],
    ({ N, He }) => [`You told ${N} that ${He.toLowerCase()} gives the best advice. ${He} gave you some on the spot, unasked.`, `${dat(N)} en iyi tavsiyeleri onun verdiğini söyledin. Hemen orada, sen sormadan bir tane verdi.`],
    ({ N, He }) => [`You told ${N} that ${He.toLowerCase()} looks well. ${He} said it was the new glasses. It was not the glasses.`, `${dat(N)} çok iyi göründüğünü söyledin. Yeni gözlükler sayesinde olduğunu söyledi. Gözlüklerle ilgisi yoktu.`],
    ({ N, He }) => [`You thanked ${N} for something ${He.toLowerCase()} did years ago. ${He} did not remember it. You do.`, `${dat(N)} yıllar önce yaptığı bir şey için teşekkür ettin. O hatırlamıyordu. Sen hatırlıyorsun.`],
    ({ N, He }) => [`You told ${N} ${He.toLowerCase()} is the most patient person you know. ${He} said "tell that to the bus company".`, `${dat(N)} tanıdığın en sabırlı insan olduğunu söyledin. "Bunu otobüs şirketine söyle" dedi.`],
    ({ N, He }) => [`You told ${N} that you are proud of ${N}. ${He} changed the subject very fast and smiled for the rest of the day.`, `${dat(N)} onunla gurur duyduğunu söyledin. Konuyu çok hızlı değiştirdi ve günün geri kalanında gülümsedi.`],
    ({ N, He }) => [`You complimented ${N}'s cooking, specifically the sauce. ${He} has made it every time you have visited since.`, `${gen(N)} yemeğini, özellikle de sosunu övdün. O günden beri her gelişinde aynı sosu yapıyor.`],
    ({ N, he }) => [`You told ${N} ${he} always knows the right thing to say. For once, ${he} did not know what to say.`, `${dat(N)} her zaman söylenecek doğru şeyi bildiğini söyledin. Bu sefer ne diyeceğini bilemedi.`],
    ({ N, He, his }) => [`You told ${N} that ${his} cooking is the best you know. ${He} said that is because you have not eaten anywhere else.`, `${dat(N)} bildiğin en güzel yemekleri onun yaptığını söyledin. Başka hiçbir yerde yemek yemediğin için böyle düşündüğünü söyledi.`],
    ({ N, he, He }) => [`You told ${N} ${he} was brave. ${He} said ${he} was just stubborn. You said that was the same thing.`, `${dat(N)} cesur olduğunu söyledin. Sadece inatçı olduğunu söyledi. Sen de bunun aynı şey olduğunu söyledin.`],
    ({ N, he, He }) => [`You told ${N} that ${he} looked well. ${He} stood up straighter for the rest of the day.`, `${dat(N)} iyi göründüğünü söyledin. Günün geri kalanında daha dik durdu.`],
    ({ N, He, him }) => [`You told ${N} you were proud of ${him}. ${He} changed the subject very quickly, and smiled.`, `${dat(N)} onunla gurur duyduğunu söyledin. Konuyu çok çabuk değiştirdi ve gülümsedi.`],
  ],
};

/** For a child or a teenager (or a baby where it says so), whoever they are to you. */
export const YOUNG_MORE: Partial<Record<PoolId, Partial<Record<Young, L[]>>>> = {
  hug: {
    baby: [
      ({ N, He }) => [`You held ${N} close. ${He} grabbed your nose and would not let go.`, `${acc(N)} kucağına aldın. Burnunu yakaladı ve bırakmadı.`],
      ({ N, He }) => [`You cuddled ${N} until ${He.toLowerCase()} fell asleep on your shoulder, warm and heavy.`, `${acc(N)} omzunda sıcacık ve ağır bir hâlde uyuyana kadar kucakladın.`],
    ],
    kid: [
      ({ N, He }) => [`You hugged ${N} after school. ${He} told you the whole day in one breath.`, `Okuldan sonra ${dat(N)} sarıldın. Bütün gününü tek nefeste anlattı.`],
      ({ N, He }) => [`${N} ran at you for a hug and nearly knocked you over. ${He} thought that was the best part.`, `${N} sarılmak için sana koşarak geldi ve neredeyse seni devirdi. En güzel kısmının bu olduğunu düşündü.`],
      ({ N, He }) => [`You gave ${N} a bedtime hug. ${He} asked for "one more" four times.`, `${dat(N)} yatmadan önce sarıldın. Dört kez "bir tane daha" istedi.`],
      ({ N, He }) => [`You hugged ${N} before school. ${He} ran off and then came back for a second one.`, `Okuldan önce ${dat(N)} sarıldın. Koşarak gitti, sonra bir tane daha için geri geldi.`],
      ({ N, he, him }) => [`${N} fell over and you hugged ${him} until the crying stopped. Then ${he} showed you the graze, proudly.`, `${N} düştü ve ağlaması geçene kadar sarıldın. Sonra sıyrığını gururla gösterdi.`],
      ({ N, He }) => [`You gave ${N} a bear hug. ${He} growled, because that is what bears do.`, `${dat(N)} ayı gibi sarıldın. O da hırladı; çünkü ayılar öyle yapar.`],
    ],
    teen: [
      ({ N, He }) => [`You hugged ${N} in public. ${He} said "not here" and hugged you back anyway, briefly.`, `${dat(N)} herkesin önünde sarıldın. "Burada olmaz" dedi, yine de kısaca sarıldı.`],
      ({ N, He, him }) => [`${N} came home upset and let you hug ${him} without saying anything. ${He} stayed there a long time.`, `${N} eve üzgün geldi ve hiçbir şey demeden sarılmana izin verdi. Uzun süre öyle kaldı.`],
      ({ N, He, his }) => [`You hugged ${N} goodnight. ${He} rolled ${his} eyes and smiled into your shoulder.`, `${dat(N)} iyi geceler diyerek sarıldın. Gözlerini devirdi ve omzuna gülümsedi.`],
      ({ N, He }) => [`You hugged ${N} after a bad exam result. ${He} did not say anything, and did not pull away.`, `Kötü bir sınav sonucundan sonra ${dat(N)} sarıldın. Hiçbir şey söylemedi ve geri çekilmedi.`],
      ({ N }) => [`${N} hugged you first, out of nowhere, and then walked off as if nothing had happened.`, `${N} birden sana önce sarıldı, sonra hiçbir şey olmamış gibi yürüyüp gitti.`],
      ({ N, He }) => [`You hugged ${N} at the school gate. ${He} checked that nobody was looking, then hugged you back properly.`, `Okul kapısında ${dat(N)} sarıldın. Kimsenin bakmadığından emin oldu, sonra sana doğru dürüst sarıldı.`],
    ],
  },
  joke: {
    baby: [
      ({ N, He }) => [`You played peekaboo with ${N}. ${He} laughed every single time as if it were brand new.`, `${N} ile ce-ee oynadın. Her seferinde yepyeni bir şeymiş gibi güldü.`],
      ({ N, He }) => [`You made a silly noise for ${N}. ${He} made it back at you, louder.`, `${N} için komik bir ses çıkardın. O da sana daha yüksek sesle geri çıkardı.`],
    ],
    kid: [
      ({ N, He }) => [`You told ${N} a knock-knock joke. ${He} told you eleven back, most with no ending at all.`, `${dat(N)} bir tak tak şakası yaptın. O da sana on bir tane yaptı; çoğunun sonu yoktu.`],
      ({ N }) => [`You pretended the floor was lava. ${N} took it very seriously for an hour.`, `Yerin lav olduğunu söyledin. ${N} bunu bir saat boyunca çok ciddiye aldı.`],
      ({ N, He }) => [`You told ${N} a joke about a talking banana. ${He} has asked for it every day since.`, `${dat(N)} konuşan bir muz hakkında bir şaka yaptın. O günden beri her gün aynısını istiyor.`],
    ],
    teen: [
      ({ N, He }) => [`You made a joke ${N} actually found funny. ${He} tried to hide it, and failed.`, `${gen(N)} gerçekten komik bulduğu bir espri yaptın. Saklamaya çalıştı, beceremedi.`],
      ({ N, He }) => [`You used a word ${N}'s friends use. ${He} begged you never to do that again, laughing.`, `${gen(N)} arkadaşlarının kullandığı bir kelimeyi kullandın. Gülerek bir daha asla yapmaman için yalvardı.`],
      ({ N }) => [`You sent ${N} a meme. ${N} replied "old", then sent it to three friends.`, `${dat(N)} bir caps yolladın. "Eski" diye cevap verdi, sonra üç arkadaşına yolladı.`],
    ],
  },
  sorry: {
    baby: [({ N, He }) => [`You said sorry to ${N} for the cold hands. ${He} forgave you with a gummy smile.`, `Ellerin soğuk olduğu için ${abl(N)} özür diledin. Dişsiz bir gülümsemeyle affetti.`]],
    kid: [
      ({ N, He }) => [`You said sorry to ${N} for snapping. ${He} said "it's okay" and gave you a sticker.`, `Sesini yükselttiğin için ${abl(N)} özür diledin. "Tamam" dedi ve sana bir çıkartma verdi.`],
      ({ N, He }) => [`You apologised to ${N} properly, crouched down to eye level. ${He} nodded very seriously.`, `Göz hizasına eğilip ${abl(N)} düzgünce özür diledin. Çok ciddi bir şekilde başını salladı.`],
      ({ N, He, him }) => [`You said sorry to ${N} for being late to pick ${him} up. ${He} said you owe ${him} an ice cream. You do.`, `${acc(N)} almaya geç kaldığın için özür diledin. Ona bir dondurma borçlu olduğunu söyledi. Öylesin.`],
      ({ N, He }) => [`You apologised to ${N} for forgetting the promise. ${He} made you pinky-swear never to forget again.`, `Sözünü unuttuğun için ${abl(N)} özür diledin. Bir daha asla unutmayacağına dair serçe parmakla söz verdirdi.`],
      ({ N, he }) => [`You said sorry to ${N} and ${he} drew you a picture to say it was fine. You have it on the fridge.`, `${abl(N)} özür diledin; o da sorun olmadığını anlatmak için sana bir resim çizdi. Buzdolabında asılı.`],
    ],
    teen: [
      ({ N, He }) => [`You told ${N} you were wrong. ${He} looked at you as if you had grown a second head, then said thanks.`, `${dat(N)} hatalı olduğunu söyledin. İkinci bir kafa çıkarmışsın gibi baktı, sonra teşekkür etti.`],
      ({ N, He }) => [`You said sorry to ${N} by message, because it was easier. ${He} answered in person, which meant more.`, `Daha kolay olduğu için ${abl(N)} mesajla özür diledin. O yüz yüze cevap verdi; bu daha anlamlıydı.`],
      ({ N, He, his }) => [`You apologised to ${N} for reading ${his} messages. ${He} accepted, and changed ${his} password the same day.`, `Mesajlarını okuduğun için ${abl(N)} özür diledin. Kabul etti ve aynı gün şifresini değiştirdi.`],
      ({ N, He, him }) => [`You said sorry to ${N} for embarrassing ${him} in front of friends. ${He} said "just don't do it again" and almost smiled.`, `Arkadaşlarının önünde onu utandırdığın için ${abl(N)} özür diledin. "Bir daha yapma yeter" dedi ve neredeyse gülümsedi.`],
      ({ N, He }) => [`You knocked on ${N}'s door to say sorry. ${He} let you in, which is rare.`, `Özür dilemek için ${gen(N)} kapısını çaldın. İçeri girmene izin verdi; bu nadir bir şeydir.`],
    ],
  },
  gossip: {
    kid: [
      ({ N, He }) => [`${N} told you who sits next to whom at school and why it matters. ${He} drew you a map.`, `${N} okulda kimin kimin yanında oturduğunu ve bunun neden önemli olduğunu anlattı. Sana bir de harita çizdi.`],
      ({ N, He }) => [`${N} whispered a secret about a classmate. ${He} forgot halfway through what the secret was.`, `${N} bir sınıf arkadaşıyla ilgili bir sır fısıldadı. Yarısında sırrın ne olduğunu unuttu.`],
    ],
    teen: [
      ({ N, his }) => [`${N} told you the drama in ${his} friend group in great detail. You picked a side. It was the wrong one.`, `${N} arkadaş grubundaki dramı en ince ayrıntısına kadar anlattı. Bir taraf seçtin. Yanlış taraftı.`],
      ({ N }) => [`${N} filled you in on a teacher's love life. You are not sure it is true. You hope it is.`, `${N} bir öğretmenin aşk hayatını anlattı. Doğru olduğundan emin değilsin. Umarsın doğrudur.`],
    ],
  },
  insult: {
    kid: [
      ({ N, He }) => [`You told ${N} ${He.toLowerCase()} runs like a duck. ${He} ran away from you like a duck, laughing.`, `${dat(N)} ördek gibi koştuğunu söyledin. Gülerek, ördek gibi koşarak senden kaçtı.`],
      ({ N, He }) => [`You said ${N}'s room was a disaster. ${He} said it was "organised chaos" and closed the door.`, `${gen(N)} odasının felaket olduğunu söyledin. "Düzenli kaos" dedi ve kapıyı kapattı.`],
    ],
    teen: [
      ({ N, He }) => [`You said ${N} spends too much time on the phone. ${He} replied by message, from the next room.`, `${dat(N)} telefonda çok vakit geçirdiğini söyledin. Yan odadan mesajla cevap verdi.`],
      ({ N, He }) => [`You laughed at ${N}'s new style. ${He} said you would not understand, and you did not.`, `${gen(N)} yeni tarzına güldün. Anlamayacağını söyledi; anlamadın da.`],
    ],
  },
  game: {
    kid: [
      ({ N }) => [`You and ${N} built a fort out of cushions and defended it from imaginary pirates.`, `${N} ile minderlerden bir kale yapıp hayali korsanlara karşı savundunuz.`],
      ({ N, He }) => [`You and ${N} played shops. ${He} charged you a fortune for a plastic carrot.`, `${N} ile bakkalcılık oynadınız. Plastik bir havuç için senden bir servet istedi.`],
      ({ N, He }) => [`You and ${N} played football in the garden. ${He} made up the rules and won 14-2.`, `${N} ile bahçede top oynadınız. Kuralları o koydu ve 14-2 kazandı.`],
      ({ N, He }) => [`You and ${N} played a memory card game. ${He} remembered everything. You remembered nothing.`, `${N} ile hafıza kartı oynadınız. O her şeyi hatırladı. Sen hiçbir şeyi.`],
      ({ N, He, him }) => [`You and ${N} played hide-and-seek. ${He} hid in the same place every time and was delighted every time you found ${him}.`, `${N} ile saklambaç oynadınız. Her seferinde aynı yere saklandı ve her bulduğunda çok sevindi.`],
      ({ N, He }) => [`You and ${N} played a board game. ${He} cheated so openly that it became part of the rules.`, `${N} ile bir kutu oyunu oynadınız. O kadar açık hile yaptı ki bu kuralların bir parçası oldu.`],
      ({ N, He }) => [`You and ${N} played restaurants. ${He} was the chef and served you an invisible soup. It was delicious.`, `${N} ile lokantacılık oynadınız. O aşçıydı ve sana görünmez bir çorba ikram etti. Çok lezzetliydi.`],
    ],
    teen: [
      ({ N, He }) => [`You and ${N} played a racing game. ${He} lapped you twice and then let you win the last race, out of pity.`, `${N} ile araba yarışı oyunu oynadınız. Seni iki tur geçti, sonra acıyıp son yarışı sana bıraktı.`],
      ({ N, He }) => [`You and ${N} played basketball. ${He} is taller than you now, and enjoyed pointing it out.`, `${N} ile basketbol oynadınız. Artık senden uzun ve bunu söylemekten keyif aldı.`],
      ({ N, He }) => [`You and ${N} played a card game ${He.toLowerCase()} learned from friends. The rules changed whenever you were winning.`, `${N} ile onun arkadaşlarından öğrendiği bir kâğıt oyununu oynadınız. Sen kazanırken kurallar hep değişti.`],
      ({ N }) => [`You and ${N} played chess. You won the first game and lost the next five, and you are not allowed to mention the first.`, `${N} ile satranç oynadınız. Bir oyunu kazandın, sonraki beşini kaybettin; o kazandığından bahsetmen yasak.`],
      ({ N, He }) => [`You and ${N} played table tennis in the park. ${He} won and was very gracious about it, which was worse.`, `${N} ile parkta masa tenisi oynadınız. O kazandı ve buna çok kibar davrandı; bu daha da kötüydü.`],
      ({ N, He, his }) => [`You and ${N} played an online game together. ${He} introduced you to ${his} friends as "my old one".`, `${N} ile çevrimiçi bir oyun oynadınız. Seni arkadaşlarına "benim yaşlı" diye tanıttı.`],
      ({ N, He }) => [`You and ${N} played cards late into the night. ${He} taught you a game and then beat you at it twelve times.`, `${N} ile gece geç saatlere kadar kâğıt oynadınız. Sana bir oyun öğretti, sonra seni on iki kez yendi.`],
    ],
  },
};

/** For the young pools that are one list (any young age). */
export const YOUNG_ANY_MORE: Partial<Record<'cook' | 'help' | 'holiday' | 'call', L[]>> = {
  cook: [
    ({ N, He }) => [`You made pancakes with ${N}. ${He} flipped one onto the ceiling. It is still a family story.`, `${N} ile krep yaptınız. Birini tavana fırlattı. Hâlâ ailenin anlattığı bir hikâye.`],
    ({ N, He }) => [`You let ${N} decorate the biscuits. ${He} used all of the sprinkles on one biscuit.`, `Kurabiyeleri ${N} süsledi. Bütün renkli şekerleri tek bir kurabiyeye döktü.`],
    ({ N }) => [`You and ${N} made pizza faces. ${N}'s looked like you. You are choosing to take that well.`, `${N} ile surat şeklinde pizza yaptınız. Onunki sana benziyordu. Bunu iyi karşılamaya karar verdin.`],
  ],
  help: [
    ({ N, He }) => [`You asked ${N} to help with the shopping. ${He} came back with everything on the list and one thing that was not.`, `Alışveriş için ${abl(N)} yardım istedin. Listedeki her şeyle ve listede olmayan bir şeyle geri geldi.`],
    ({ N, He }) => [`${N} showed you how to fix your phone settings. ${He} was patient, for about four minutes.`, `${N} telefon ayarlarını nasıl düzelteceğini gösterdi. Yaklaşık dört dakika sabırlı davrandı.`],
  ],
  holiday: [
    ({ N, He }) => [`You took ${N} to the zoo. ${He} spent an hour watching one sleeping bear and called it the best day ever.`, `${acc(N)} hayvanat bahçesine götürdün. Uyuyan tek bir ayıyı bir saat izledi ve bunun hayatının en güzel günü olduğunu söyledi.`],
    ({ N, He }) => [`You took ${N} to the countryside. ${He} chased chickens, lost a shoe and slept the whole way home.`, `${acc(N)} köye götürdün. Tavukları kovaladı, bir ayakkabısını kaybetti ve eve kadar uyudu.`],
    ({ N, He }) => [`You and ${N} went to a water park. ${He} went down the biggest slide; you held the towels and cheered.`, `${N} ile su parkına gittiniz. En büyük kaydıraktan o kaydı; sen havluları tutup tezahürat yaptın.`],
  ],
  call: [
    ({ N, He }) => [`You called ${N}. ${He} put you on speaker and carried you around the house to show you a new toy.`, `${acc(N)} aradın. Hoparlörü açtı ve yeni bir oyuncak göstermek için seni bütün evde dolaştırdı.`],
    ({ N, He }) => [`You video-called ${N}. ${He} showed you the ceiling for most of it, then a drawing, very close up.`, `${wth(N)} görüntülü konuştun. Çoğu zaman sana tavanı gösterdi, sonra çok yakından bir resim.`],
  ],
};

/** The lines for when it goes wrong, mixed into the existing ones. */
export const FAIL_MORE: Record<'joke:flop' | 'insult:shrug' | 'cook:fail' | 'help:no' | 'gossip:backfire', L[]> = {
  'joke:flop': [
    ({ N, He }) => [`You told ${N} a joke. ${He} waited politely for the funny part. It had already happened.`, `${dat(N)} bir fıkra anlattın. Komik kısmı kibarca bekledi. O kısım çoktan geçmişti.`],
    ({ N }) => [`Your joke landed in total silence. ${N} coughed, kindly.`, `Esprin tam bir sessizliğe düştü. ${N} nezaketen öksürdü.`],
    ({ N, He }) => [`You told ${N} a joke and forgot the ending. ${He} made one up. It was better.`, `${dat(N)} bir fıkra anlattın ve sonunu unuttun. O bir son uydurdu. Daha iyiydi.`],
  ],
  'insult:shrug': [
    ({ N, He }) => [`You tried to tease ${N}. ${He} agreed with everything you said, which took all the fun out of it.`, `${N} ile dalga geçmeye çalıştın. Söylediğin her şeye katıldı; tüm tadı kaçtı.`],
    ({ N, He, his }) => [`You made a dig at ${N}. ${He} did not even look up from ${his} plate.`, `${dat(N)} laf soktun. Tabağından başını bile kaldırmadı.`],
    ({ N, He }) => [`You insulted ${N}. ${He} said "you sound tired" and made you a cup of tea.`, `${dat(N)} laf soktun. "Yorgun görünüyorsun" dedi ve sana bir çay koydu.`],
  ],
  'cook:fail': [
    ({ N, He }) => [`You cooked for ${N} and forgot the rice on the stove. ${He} ate the burnt bits to be kind.`, `${N} için yemek yaptın ve pilavı ocakta unuttun. Nezaketen yanık kısımları yedi.`],
    ({ N }) => [`You tried something ambitious for ${N}. It ended in toast. Very good toast.`, `${N} için iddialı bir şey denedin. Kızarmış ekmekle bitti. Çok güzel kızarmış ekmek.`],
    ({ N, He }) => [`You used salt instead of sugar in ${N}'s dessert. ${He} took one brave bite.`, `${gen(N)} tatlısına şeker yerine tuz koydun. Cesurca bir lokma aldı.`],
  ],
  'help:no': [
    ({ N, He, his }) => [`You asked ${N} for help, but ${He.toLowerCase()} had problems of ${his} own this week. You listened instead.`, `${abl(N)} yardım istedin ama bu hafta onun da kendi dertleri vardı. Sen de onu dinledin.`],
    ({ N, He }) => [`${N} said ${He.toLowerCase()} would help and then forgot. ${He} apologised twice and brought biscuits.`, `${N} yardım edeceğini söyledi, sonra unuttu. İki kez özür diledi ve kurabiye getirdi.`],
  ],
  'gossip:backfire': [
    ({ N }) => [`You gossiped with ${N} in a café, and the person you were talking about was at the next table.`, `${N} ile bir kafede dedikodu yaptınız; hakkında konuştuğunuz kişi yan masadaydı.`],
    ({ N, He, his }) => [`You told ${N} a secret about someone. ${He} told you it was about ${his} best friend. Silence.`, `${dat(N)} biri hakkında bir sır anlattın. O kişinin en yakın arkadaşı olduğunu söyledi. Sessizlik.`],
  ],
};
