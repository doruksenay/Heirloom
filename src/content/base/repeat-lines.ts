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
  ({ N, y }) => [`${y === 1 ? 'One year' : `${y} years`}. You and ${N} raised your cups to everyone who said it would not last.`, `${y} yıl. ${N} ile, "uzun sürmez" diyen herkesin şerefine çay bardaklarınızı tokuşturdunuz.`],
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
];

/** Not going home yet (base.ab_go_home). */
export const NOT_HOME_YET: (() => Pair)[] = [
  () => ['You stayed. Home will wait. It is good at that.', 'Kaldın. Memleket bekler; bu konuda çok iyidir.'],
  () => ['Not this year. You called home instead and talked for two hours.', 'Bu sene değil. Onun yerine memleketi aradın ve iki saat konuştun.'],
  () => ['You stayed, and cooked the dish from home that never tastes quite right here.', 'Kaldın ve burada bir türlü aynı tadı vermeyen memleket yemeğini pişirdin.'],
  () => ['The life you built here asked you to stay. You listened.', 'Burada kurduğun hayat kalmanı istedi. Dinledin.'],
];

/** Ignoring a chronic condition, which gets worse (hl.* treatment). */
export const IGNORED_GREW: (() => Pair)[] = [
  () => ['Ignored, it grew. Some things do.', 'Görmezden gelince büyüdü. Bazı şeyler böyledir.'],
  () => ['You looked away. It did not.', 'Sen başını çevirdin. O çevirmedi.'],
  () => ['You hoped it would sort itself out. It sorted itself into something worse.', 'Kendi kendine düzelir diye umdun. Kendi kendine kötüleşti.'],
  () => ['A year of "I will see someone next month". It noticed.', '"Önümüzdeki ay bir doktora görünürüm" diye geçen bir yıl. O da bunu fark etti.'],
];

/** Home remedies for a chronic condition (no effect). C: the condition's name, capitalised. */
export const REMEDY_NOTHING: ((a: { C: [string, string] }) => Pair)[] = [
  ({ C }) => [`Ginger, honey and hope. ${C[0]} did not notice.`, `Zencefil, bal ve umut. ${C[1]} hiç oralı olmadı.`],
  ({ C }) => [`A herbal tea from the market and a lot of optimism. ${C[0]} stayed exactly where it was.`, `Pazardan bir bitki çayı ve bolca iyimserlik. ${C[1]} olduğu yerde kaldı.`],
  ({ C }) => [`Your aunt's recipe smelled wonderful and changed nothing. ${C[0]} is still here.`, `Teyzenin tarifi mis gibi koktu ama hiçbir şey değiştirmedi. ${C[1]} hâlâ burada.`],
];
