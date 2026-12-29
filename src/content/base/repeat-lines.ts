import type { Pair } from './lines';
import { dat } from '../../i18n/tr-grammar';

/**
 * Round 4 (dynasty repetition): the lines every generation of a family reads, written once and read five times.
 * Each list is rotated per family without an RNG call (lines.ts rotateWith), so a family reads every variant before
 * the first one comes back. The first entry of each list is the line the game had before.
 */

/** A wedding anniversary. N: the spouse; y: years married (1 or more). */
export const ANNIVERSARY: ((a: { N: string; y: number }) => Pair)[] = [
  ({ N, y }) => [`You and ${N} celebrated ${y === 1 ? 'your first year' : `${y} years`} of marriage with dinner at your favorite place.`, `${N} ve sen ${y}. evlilik yıl dönümünüzü en sevdiğiniz mekânda yemekle kutladınız.`],
  ({ N, y }) => [`${y === 1 ? 'One year' : `${y} years`} married. You and ${N} went back to the place of your first date. It has changed hands twice; the view has not.`, `${y} yıllık evlilik. ${N} ile ilk buluştuğunuz yere gittiniz. Mekân iki kez el değiştirmiş; manzara hiç değişmemiş.`],
  ({ N, y }) => [`${N} remembered the anniversary before you did, again. ${y === 1 ? 'One year' : `${y} years`}, and you are still losing that race.`, `${N} yıl dönümünü yine senden önce hatırladı. ${y} yıl oldu; o yarışı hâlâ kaybediyorsun.`],
  ({ N, y }) => [`You and ${N} marked ${y === 1 ? 'your first year' : `${y} years`} with a quiet evening at home: old photos, the good plates and a cake nobody needed.`, `${N} ile ${y}. yılınızı evde, sessiz bir akşamla kutladınız: eski fotoğraflar, misafir tabakları ve kimsenin ihtiyacı olmayan bir pasta.`],
  ({ N, y }) => [`${y === 1 ? 'One year' : `${y} years`} of marriage. ${N} gave you a card with one line on it. You have read it more times than you will admit.`, `${y} yıllık evlilik. ${N} sana tek satırlık bir kart verdi. Kabul edeceğinden çok daha fazla okudun.`],
  ({ N, y }) => [`A day out for your anniversary: you, ${N}, a road you had never taken and ${y === 1 ? 'a year' : `${y} years`} of stories for the drive.`, `Yıl dönümünüz için günübirlik bir kaçamak: ${N}, sen, hiç gitmediğiniz bir yol ve yol boyu anlatacak ${y} yıllık hikâye.`],
  ({ N, y }) => [`You and ${N} danced in the kitchen to the song from your wedding. ${y === 1 ? 'One year' : `${y} years`}, and you still step on the same toe.`, `${N} ile mutfakta düğün şarkınızla dans ettiniz. ${y} yıl geçti; hâlâ aynı ayağa basıyorsun.`],
  ({ N, y }) => [`${y === 1 ? 'One year' : `${y} years`}. You and ${N} raised your cups to everyone who said it would not last.`, `${y} yıl. ${N} ile, "uzun sürmez" diyen herkesin şerefine bardaklarınızı tokuşturdunuz.`],
  ({ N, y }) => [`${N} made breakfast in bed for your anniversary and then ate most of it. ${y === 1 ? 'One year' : `${y} years`} of that.`, `${N} yıl dönümünüz için yatağa kahvaltı getirdi, sonra çoğunu kendisi yedi. ${y} yıldır böyle.`],
  ({ N, y }) => [`For ${y === 1 ? 'your first anniversary' : `${y} years of marriage`}, you and ${N} planted a tree. It is not doing well. You are.`, `${y}. yıl dönümünüzde ${N} ile bir ağaç diktiniz. Ağaç pek iyi değil. Siz iyisiniz.`],
  ({ N }) => [`You forgot the anniversary until noon, then took ${N} out for dinner so good that it was forgiven by dessert.`, `Yıl dönümünü öğlene kadar unuttun; sonra ${N} için öyle güzel bir akşam yemeği ayarladın ki tatlıya gelmeden affedildin.`],
  ({ N, y }) => [`You and ${N} looked through the wedding photos. ${y === 1 ? 'A year' : `${y} years`} on, the hairstyles are funnier than ever.`, `${N} ile düğün fotoğraflarına baktınız. ${y} yıl sonra saç modelleri her zamankinden komik.`],
  ({ N, y }) => [`A picnic in the park where you used to meet. ${N} brought the same sandwiches as back then. ${y === 1 ? 'One year' : `${y} years`}, same sandwiches.`, `Eskiden buluştuğunuz parkta bir piknik. ${N} o zamanki sandviçlerin aynısını getirdi. ${y} yıl geçti, sandviçler aynı.`],
  ({ N, y }) => [`${y === 1 ? 'One year' : `${y} years`} together. You and ${N} each wrote down one thing you still want to do together, and swapped.`, `${y} yıl birlikte. ${N} ile hâlâ birlikte yapmak istediğiniz bir şeyi birer kâğıda yazıp değiştirdiniz.`],
  ({ N }) => [`The anniversary fell on a busy week. You and ${N} celebrated with takeaway on the floor of the living room. It was perfect.`, `Yıl dönümü yoğun bir haftaya denk geldi. ${N} ile salonun yerinde paket yemekle kutladınız. Kusursuzdu.`],
  ({ N }) => [`You surprised ${N} with tickets to a show. ${N} surprised you with the same tickets. You sold one pair and went to dinner.`, `${N} için bir gösteriye bilet aldın. ${N} de sana aynı biletleri almış. Bir çiftini satıp yemeğe gittiniz.`],
  ({ N, y }) => [`${y === 1 ? 'One year' : `${y} years`} of marriage, marked by a long walk with ${N} and a conversation about everything and nothing.`, `${y} yıllık evlilik; ${N} ile uzun bir yürüyüş ve her şey ile hiçbir şey hakkında bir sohbetle kutlandı.`],
  ({ N, y }) => [`The family threw you and ${N} a small party for ${y === 1 ? 'your first year' : `${y} years`}. Someone made a speech. Nobody asked them to.`, `Aile ${N} ile sana ${y}. yılınız için küçük bir parti verdi. Biri konuşma yaptı. Kimse istememişti.`],
];

/**
 * A relative's death in the yearly tick. L/l: the relation in Turkish with and without a capital ("Annen", "annen"),
 * label: the English word ("mother"), N: first name, a: age at death, He: "He"/"She".
 */
export const RELATIVE_DIED: ((a: { L: string; l: string; label: string; N: string; a: number; He: string }) => Pair)[] = [
  ({ L, label, N, a }) => [`Your ${label} ${N} passed away at ${a}.`, `${L} ${N}, ${a} yaşında hayata gözlerini yumdu.`],
  ({ L, label, N, a }) => [`Your ${label} ${N} died at ${a}.`, `${L} ${N} ${a} yaşında bu dünyadan göçtü.`],
  ({ l, label, N, a, He }) => [`This year you said goodbye to your ${label} ${N}. ${He} was ${a}.`, `Bu yıl ${l} ${dat(N)} veda ettin. ${a} yaşındaydı.`],
  ({ L, label, N, a }) => [`Your ${label} ${N} slipped away quietly one morning, at ${a}.`, `${L} ${N} bir sabah sessizce gitti. ${a} yaşındaydı.`],
  ({ l, label, N, a }) => [`The phone rang at night: your ${label} ${N} had died, at ${a}.`, `Telefon gece çaldı: ${l} ${N}, ${a} yaşında vefat etmiş.`],
  ({ L, label, N, a, He }) => [`Your ${label} ${N} is gone. ${He} was ${a}.`, `${L} ${N} artık yok. ${a} yaşındaydı.`],
];

/** The parents pay a small overdraft (engine/game.ts parentsCover), up to a few years in a row. a: the amount. */
export const PARENTS_COVER: ((a: { a: string }) => Pair)[] = [
  ({ a }) => [`Your parents quietly covered your ${a} overdraft. Nobody mentioned it at dinner.`, `Ailen ${a} tutarındaki eksi bakiyeni sessizce kapattı. Akşam yemeğinde kimse lafını etmedi.`],
  ({ a }) => [`Your family noticed you were ${a} short and paid it in without a word.`, `Ailen ${a} açığını fark etti ve tek kelime etmeden kapattı.`],
  ({ a }) => [`Your ${a} overdraft was gone one morning. At home everyone suddenly wanted to talk about the weather.`, `${a} eksi bakiyen bir sabah sıfırlanmıştı. Evde herkes birden havadan sudan konuşmaya başladı.`],
  ({ a }) => [`Your family paid off the ${a} you owed the bank. All they asked was that you come to dinner on time.`, `Ailen bankaya olan ${a} borcunu ödedi. Karşılığında tek istediği, akşam yemeğine vaktinde gelmendi.`],
];

/** A promotion in the yearly tick. T: the new title, p: the raise in percent. */
export const PROMOTED: ((a: { T: string; p: number }) => Pair)[] = [
  ({ T, p }) => [`You were promoted to ${T}. Salary +${p}%.`, `${T} oldun. Maaşına %${p} zam!`],
  ({ T, p }) => [`Promotion: ${T}. Your salary went up ${p}%.`, `Terfi geldi: ${T}. Maaşın %${p} arttı.`],
  ({ T, p }) => [`Your new title is on the door: ${T}. Your pay went up ${p}% too.`, `Yeni unvanın kapıda yazıyor: ${T}. Maaşa da %${p} zam geldi.`],
  ({ T, p }) => [`Your boss called you in with the news: ${T}, and ${p}% more pay.`, `Patronun seni odasına çağırıp haberi verdi: ${T} oldun, maaşına %${p} zam.`],
  ({ T, p }) => [`The work paid off: you are now ${T}, with ${p}% more on the payslip.`, `Emeğinin karşılığını aldın: ${T} oldun. Bordroda %${p} fark var.`],
];

/** Choosing not to move abroad after all (base.ab_choose). */
export const STAY_PUT: (() => Pair)[] = [
  () => ['You closed the map. Maybe next year. Maybe never. The kettle is on.', 'Haritayı kapattın. Belki seneye. Belki hiç. Çaydanlık ocakta.'],
  () => ['You read about visas until midnight and then went to bed right where you are. Not this year.', 'Gece yarısına kadar vizeleri okudun, sonra olduğun yerde yatıp uyudun. Bu sene değil.'],
  () => ['You priced a move, then priced staying. Staying won, for now.', 'Taşınmanın hesabını yaptın, sonra kalmanın. Şimdilik kalmak kazandı.'],
  () => ['You kept the brochures. One day, maybe. Today the neighbours are coming for tea.', 'Broşürleri sakladın. Bir gün, belki. Bugün komşular çaya geliyor.'],
  () => [`You looked at flats abroad all evening and then noticed how much you like your own window.`, `Bütün akşam yurt dışındaki dairelere baktın, sonra kendi pencereni ne kadar sevdiğini fark ettin.`],
  () => [`You talked it over at dinner. Everyone had an opinion, and the opinion was: not yet.`, `Akşam yemeğinde konuştunuz. Herkesin bir fikri vardı; fikir de şuydu: henüz değil.`],
  () => [`You booked a holiday there instead. A week to see if you really like it.`, `Onun yerine oraya bir tatil ayarladın. Gerçekten sevip sevmediğini görmek için bir hafta.`],
  () => [`Your roots won this round. The world will still be there next year.`, `Bu turu köklerin kazandı. Dünya seneye de orada olacak.`],
  () => [`You started a language course instead of packing. A small step that felt like a big one.`, `Bavul hazırlamak yerine bir dil kursuna başladın. Büyük gibi hissettiren küçük bir adım.`],
  () => [`A friend who had moved away called and told you the truth about it. You stayed.`, `Taşınan bir arkadaşın aradı ve işin aslını anlattı. Kaldın.`],
];

/** Not going home yet (base.ab_go_home). */
export const NOT_HOME_YET: (() => Pair)[] = [
  () => ['You stayed. Home will wait. It is good at that.', 'Kaldın. Memleket bekler; bu konuda çok iyidir.'],
  () => ['Not this year. You called home instead and talked for two hours.', 'Bu sene değil. Onun yerine memleketi aradın ve iki saat konuştun.'],
  () => ['You stayed, and cooked the dish from home that never tastes quite right here.', 'Kaldın ve burada bir türlü aynı tadı vermeyen memleket yemeğini pişirdin.'],
  () => ['The life you built here asked you to stay. You listened.', 'Burada kurduğun hayat kalmanı istedi. Dinledin.'],
  () => [`You looked at the flights, then at your calendar here, which is full of people. Not yet.`, `Uçuşlara baktın, sonra buradaki takvimine; insanlarla dolu. Henüz değil.`],
  () => [`You sent a parcel home instead: sweets, a scarf and a long letter.`, `Onun yerine memlekete bir koli yolladın: tatlılar, bir atkı ve uzun bir mektup.`],
  () => [`Home is a feeling you carry now. You stayed, and carried it.`, `Memleket artık taşıdığın bir duygu. Kaldın ve onu taşıdın.`],
  () => [`You promised the family back home next summer. Someone has already written it on the calendar in pen.`, `Memlekettekilere seneye yaz için söz verdin. Biri takvime tükenmez kalemle yazdı bile.`],
];

/** Ignoring a chronic condition, which gets worse (hl.* treatment). */
export const IGNORED_GREW: (() => Pair)[] = [
  () => ['Ignored, it grew. Some things do.', 'Görmezden gelince büyüdü. Bazı şeyler böyledir.'],
  () => ['You looked away. It did not.', 'Sen başını çevirdin. O çevirmedi.'],
  () => ['You hoped it would sort itself out. It sorted itself into something worse.', 'Kendi kendine düzelir diye umdun. Kendi kendine kötüleşti.'],
  () => ['A year of "I will see someone next month". It noticed.', '"Önümüzdeki ay bir doktora görünürüm" diye geçen bir yıl. O da bunu fark etti.'],
  () => [`You kept meaning to book an appointment. Meanwhile it kept making itself at home.`, `Hep randevu almayı düşündün. Bu arada o da kendini evinde hissetmeye devam etti.`],
  () => [`You treated it like a guest who would leave soon. It unpacked.`, `Ona yakında gidecek bir misafir gibi davrandın. Bavulunu açtı.`],
  () => [`Another busy year, another year it got worse. Your body sent several reminders.`, `Bir yoğun yıl daha, kötüleştiği bir yıl daha. Vücudun birkaç hatırlatma yolladı.`],
  () => [`You told everyone it was nothing. It heard you and took it personally.`, `Herkese bir şey olmadığını söyledin. O da duydu ve üstüne alındı.`],
];

/** Home remedies for a chronic condition (no effect). C: the condition's name, capitalised. */
export const REMEDY_NOTHING: ((a: { C: [string, string] }) => Pair)[] = [
  ({ C }) => [`Ginger, honey and hope. ${C[0]} did not notice.`, `Zencefil, bal ve umut. ${C[1]} hiç oralı olmadı.`],
  ({ C }) => [`A herbal tea from the market and a lot of optimism. ${C[0]} stayed exactly where it was.`, `Pazardan bir bitki çayı ve bolca iyimserlik. ${C[1]} olduğu yerde kaldı.`],
  ({ C }) => [`Your aunt's recipe smelled wonderful and changed nothing. ${C[0]} is still here.`, `Teyzenin tarifi mis gibi koktu ama hiçbir şey değiştirmedi. ${C[1]} hâlâ burada.`],
  ({ C }) => [`You read about a miracle cure online and tried it for a month. ${C[0]} did not read the same article.`, `İnternette mucize bir tedavi okudun ve bir ay denedin. ${C[1]} aynı yazıyı okumamıştı.`],
  ({ C }) => [`Your neighbour swore by a cream made of something unpronounceable. It smelled strong. ${C[0]} did not care.`, `Komşun adı okunmayan bir şeyden yapılmış bir kreme yemin etti. Kokusu ağırdı. ${C[1]} hiç umursamadı.`],
  ({ C }) => [`Hot baths, cold showers, and a very strict sleep routine. You felt virtuous. ${C[0]} felt the same as ever.`, `Sıcak banyolar, soğuk duşlar ve çok sıkı bir uyku düzeni. Kendini erdemli hissettin. ${C[1]} hep olduğu gibiydi.`],
  ({ C }) => [`A friend lent you a crystal said to help. It is pretty on the shelf. ${C[0]} is unchanged.`, `Bir arkadaşın iyi geldiği söylenen bir kristal verdi. Rafta güzel duruyor. ${C[1]} değişmedi.`],
];
