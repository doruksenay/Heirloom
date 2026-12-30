import type { Ctx, EventDef } from '../types';
import type { StatKey } from '../../engine/types';
import { petAge, type PetKind } from '../../engine/pets';
import { inMourning } from '../../engine/context';
import { hasGarden } from '../../engine/home';
import { cap, wage, earnOrPay } from './util';
import type { Pet } from '../../engine/pets';
import { petById, petCloser, petsAlive, pickPet } from './activities-home';
import { say } from './events-pets';
import { kidsAged } from './adult-kit';

// More pet moments (content plan batch 3: pets 18 → 40). Each picks one living pet of the right kinds in setup
// (one rng call in both languages) and fills its name through say(): {n} the name, and for Turkish {acc} {dat}
// {gen} {wth} {da} with the suffix. Options change stats, money and the pet's closeness; nothing else draws.

type Pair = [string, string];

interface PetOption {
  id: string;
  label: Pair;
  stats?: Partial<Record<StatKey, number>>;
  usd?: number;
  /** Change to the pet's closeness. */
  close?: number;
  tone?: 'good' | 'bad';
  result: Pair;
}

interface PetMoment {
  id: string;
  kinds?: PetKind[];
  ages: [number, number];
  cooldown?: number;
  once?: boolean;
  /** Which of the player's pets the text fits (for example: an old one); the pick keeps to it. */
  petOk?: (c: Ctx, pet: Pet) => boolean;
  /** Extra test on the life (for example: a partner, a garden). */
  pool?: (c: Ctx) => boolean;
  title: Pair;
  text: Pair;
  options: PetOption[];
}

const W = 90; // above a plain pet event (WEIGHT_FLOOR 40): the free pool keeps growing

/** say() with sentence-start forms too: {Acc} {Dat} {Gen} are the Turkish suffixed name, capitalised. */
function sayC(c: Ctx, pet: Pet | undefined, en: string, tr: string): string {
  const up = (s: string) => s.replace(/\{(Acc|Dat|Gen)\}/g, (_, k: string) => cap(say(c, pet, `{${k.toLowerCase()}}`, `{${k.toLowerCase()}}`)));
  return say(c, pet, up(en), up(tr));
}

function petMoment(m: PetMoment): EventDef {
  const ok = (c: Ctx) => (pet: Pet) => !m.petOk || m.petOk(c, pet);
  return {
    id: `base.petm_${m.id}`,
    category: 'pets',
    minAge: m.ages[0],
    maxAge: m.ages[1],
    cooldown: m.cooldown ?? 8,
    once: m.once,
    weight: (c) => (petsAlive(c, m.kinds).some(ok(c)) && (!m.pool || m.pool(c)) ? W : 0),
    setup: (c) => void pickPet(c, m.kinds, 'pet', ok(c)),
    title: (c) => sayC(c, petById(c), ...m.title),
    text: (c) => sayC(c, petById(c), ...m.text),
    choices: m.options.map((o) => ({
      id: o.id,
      label: (c: Ctx) => sayC(c, petById(c), ...o.label),
      tone: o.tone,
      requires: (o.usd ?? 0) < 0 ? (c: Ctx) => c.p.money >= wage(c, -(o.usd ?? 0)) : undefined,
      requiresLabel: (o.usd ?? 0) < 0 ? 'Not enough money' : undefined,
      resolve: (c: Ctx) => {
        for (const [k, d] of Object.entries(o.stats ?? {}) as [StatKey, number][]) c.h.stat(k, d);
        if (o.usd) c.h.money(earnOrPay(c, o.usd));
        if (o.close) petCloser(petById(c), o.close);
        return sayC(c, petById(c), ...o.result);
      },
    })),
  };
}

const FURRY: PetKind[] = ['dog', 'cat', 'rabbit', 'hamster'];
const oldPet = (c: Ctx, p: Pet) => petAge(p, c.s.year) >= Math.max(8, Math.round(p.lifespan * 0.7));
const noMourn = (c: Ctx) => !inMourning(c.s);
/** A child at home, old enough to hold the lead. */
const hasWalker = (c: Ctx) => kidsAged(c, 5, 17).length > 0;

const MOMENTS: PetMoment[] = [
  {
    id: 'fat',
    kinds: ['dog', 'cat', 'rabbit'],
    ages: [14, 95],
    title: ['The vet says {n} is "a little round".', 'Veteriner {gen} "biraz tombul" olduğunu söylüyor.'],
    text: ['A diet sheet, a measuring cup, and a look from {n} that says "you would not dare".', 'Bir diyet listesi, bir ölçü kabı ve {gen} "Cesaret edemezsin" diyen bakışı.'],
    options: [
      { id: 'diet', label: ['Start the diet', 'Diyete başla'], close: -3, stats: { happiness: -1 }, result: ['Two months of betrayed looks. {n} is lighter, faster, and has not forgiven you.', 'İki ay boyunca ihanete uğramış bakışlar. {n} daha hafif, daha hızlı ve seni hâlâ affetmedi.'] },
      { id: 'walks', label: ['More play, same food', 'Daha çok oyun, aynı mama'], close: 6, stats: { health: 2 }, result: ['More walks, more games. You both lost weight. The vet was impressed and a little suspicious.', 'Daha çok yürüyüş, daha çok oyun. İkiniz de kilo verdiniz. Veteriner etkilendi, biraz da şüphelendi.'] },
      { id: 'treats', label: ['A little round is fine', 'Biraz tombul olsun, ne olacak'], close: 3, result: ['{n} is round and content. So, if you are honest, are you.', '{n} tombul ve mutlu. Dürüst olmak gerekirse, sen de öylesin.'] },
    ],
  },
  {
    id: 'chocolate',
    kinds: ['dog'],
    ages: [10, 95],
    cooldown: 12,
    title: ['{n} ate a whole bar of chocolate.', '{n} koca bir çikolatayı yemiş.'],
    text: ['The wrapper is on the floor, licked clean. Chocolate is poison for dogs.', 'Ambalajı yerde, yalanıp temizlenmiş. Çikolata köpekler için zehir.'],
    options: [
      { id: 'vet', label: ['Rush to the emergency vet', 'Hemen acil veterinere koş'], usd: -300, close: 4, tone: 'good', result: ['Two hours, one very unpleasant procedure, and {n} was fine. The bill was less fine.', 'İki saat, pek de hoş olmayan bir müdahale ve {n} iyiydi. Fatura o kadar iyi değildi.'] },
      { id: 'call', label: ['Call the vet hotline first', 'Önce veteriner hattını ara'], stats: { smarts: 1 }, close: 1, result: ['It was milk chocolate and {n} is big. "Watch, give water, call if anything changes." Nothing changed except your blood pressure.', 'Sütlü çikolataymış ve {n} iri bir köpek. "Gözünüzü ayırmayın, su verin, bir şey değişirse arayın." Tansiyonun dışında hiçbir şey değişmedi.'] },
    ],
  },
  {
    id: 'thunder',
    kinds: ['dog', 'cat'],
    ages: [5, 95],
    title: ['A thunderstorm, and {n} is shaking under the bed.', 'Gök gürültülü bir fırtına; {n} yatağın altında titriyor.'],
    text: ['Every rumble makes {n} smaller.', 'Her gürlemede {n} biraz daha küçülüyor.'],
    options: [
      { id: 'floor', label: ['Lie on the floor next to {acc}', '{Gen} yanına, yere uzan'], close: 8, stats: { happiness: 2 }, result: ['You spent the storm on the floor with a pillow. By the end {n} was asleep on your arm, which you can no longer feel.', 'Fırtınayı yerde, bir yastıkla geçirdin. Sonunda {n} kolunun üstünde uyuyakaldı; kolunu artık hissetmiyorsun.'] },
      { id: 'music', label: ['Put on music and carry on', 'Müzik aç ve işine devam et'], close: 1, result: ['Loud music, a closed curtain. {n} came out an hour after the thunder stopped, as if nothing had happened.', 'Yüksek sesle müzik, kapalı perdeler. {n} gök gürültüsü kesildikten bir saat sonra hiçbir şey olmamış gibi çıktı.'] },
    ],
  },
  {
    id: 'costume',
    kinds: ['dog', 'cat', 'rabbit'],
    ages: [8, 70],
    once: true,
    title: ['A costume party, and you have an idea for {n}.', 'Bir kostüm partisi var ve {n} için bir fikrin var.'],
    text: ['It involves a tiny hat. {n} does not know yet.', 'Minicik bir şapka içeriyor. {n} henüz bilmiyor.'],
    options: [
      { id: 'hat', label: ['The tiny hat', 'Minicik şapka'], close: -2, stats: { happiness: 4 }, result: ['The hat lasted four seconds. The photo will last forever.', 'Şapka dört saniye dayandı. Fotoğraf sonsuza kadar dayanacak.'] },
      { id: 'no', label: ['Spare {acc} the dignity', '{Gen} onurunu koru'], close: 2, result: ['{n} stayed home in a normal fur coat and approved of your decision.', '{n} evde, sıradan kürküyle kaldı ve kararını onayladı.'] },
    ],
  },
  {
    id: 'sitter',
    kinds: [...FURRY, 'bird'],
    ages: [18, 85],
    title: ['A trip away, and someone has to look after {n}.', 'Bir seyahat var ve birinin {dat} bakması lazım.'],
    text: ['The pet hotel has a waiting list and a webcam. Your neighbour has a spare key and a teenage son.', 'Hayvan otelinin bekleme listesi ve web kamerası var. Komşunun yedek anahtarı ve ergen bir oğlu var.'],
    options: [
      { id: 'hotel', label: ['Book the pet hotel', 'Hayvan otelinden yer ayırt'], usd: -180, close: -1, result: ['You watched the webcam every evening. {n} looked bored and well fed. You were the one who missed home.', 'Her akşam web kamerasını izledin. {n} sıkılmış ama tok görünüyordu. Eve özlem duyan sendin.'] },
      { id: 'neighbour', label: ["Trust the neighbour's son", 'Komşunun oğluna güven'], usd: -40, close: 2, result: ['He sent you a photo every day, each one with {n} in a slightly more absurd position. Best money you ever spent.', 'Her gün bir fotoğraf gönderdi; her birinde {n} biraz daha saçma bir pozdaydı. Harcadığın en iyi para.'] },
      { id: 'take', label: ['Take {acc} with you', '{Acc} yanında götür'], close: 5, stats: { happiness: 1 }, result: ['{n} came along. It was more work and much more fun.', '{n} de geldi. Daha zahmetliydi ve çok daha eğlenceliydi.'] },
    ],
  },
  {
    id: 'park_friend',
    kinds: ['dog'],
    ages: [16, 80],
    once: true,
    title: ['At the park, {n} has made a best friend.', 'Parkta {n} kendine bir can dostu buldu.'],
    text: ['Another dog, same size, same energy. The owner is standing next to you, smiling awkwardly.', 'Başka bir köpek; aynı boy, aynı enerji. Sahibi yanında durmuş, utangaç utangaç gülümsüyor.'],
    options: [
      { id: 'chat', label: ['Start talking', 'Sohbet et'], close: 4, stats: { happiness: 4 }, result: ['You now meet at the same bench every Saturday. The dogs think it is their idea.', 'Artık her cumartesi aynı bankta buluşuyorsunuz. Köpekler bunu kendi fikirleri sanıyor.'] },
      { id: 'nod', label: ['Smile and keep walking', 'Gülümse ve yürümeye devam et'], close: -1, result: ['{n} looked back at the other dog the whole way home, like a film ending.', '{n} eve kadar dönüp dönüp diğer köpeğe baktı; tıpkı bir film sonu gibi.'] },
    ],
  },
  {
    id: 'tree',
    kinds: ['cat'],
    ages: [6, 90],
    title: ['{n} is stuck up a tree.', '{n} bir ağaca çıkmış, inemiyor.'],
    text: ['Very high up. Very loud about it.', 'Hem de çok yükseğe. Hem de avazı çıktığı kadar bağırıyor.'],
    options: [
      { id: 'climb', label: ['Climb up yourself', 'Kendin tırman'], stats: { health: -2, happiness: 2 }, close: 6, result: ['You got halfway up. {n} walked past you down the trunk, and then waited for you at the bottom.', 'Yarı yola kadar çıktın. {n} gövdeden aşağı yanından geçip indi, sonra seni aşağıda bekledi.'] },
      { id: 'wait', label: ['Put food at the bottom and wait', 'Ağacın dibine mama koy ve bekle'], close: 1, result: ['Twenty minutes later {n} came down, ate, and acted as if the tree had never happened.', 'Yirmi dakika sonra {n} indi, yedi ve ağaç hiç yaşanmamış gibi davrandı.'] },
    ],
  },
  {
    id: 'escape_window',
    kinds: ['bird'],
    ages: [6, 90],
    cooldown: 12,
    title: ['{n} flew out of an open window.', '{n} açık bir pencereden uçup gitti.'],
    text: ['A flash of colour, and the cage is empty.', 'Bir renk çakması, sonra boş bir kafes.'],
    options: [
      { id: 'search', label: ['Search the street with the cage', 'Kafesle sokağı ara'], stats: { health: 1 }, close: 6, result: ['Two hours later {n} was sitting on a neighbour\'s washing line, shouting your name, or something like it. You walked home very proud.', 'İki saat sonra {n} bir komşunun çamaşır ipine konmuş, senin adını ya da ona benzer bir şeyi bağırıyordu. Eve çok gururlu yürüdün.'] },
      { id: 'window', label: ['Leave the window open and wait', 'Pencereyi açık bırak ve bekle'], close: 2, result: ['At dusk {n} came back in, landed on the cage and looked at you as if you had been the one missing.', 'Akşam karanlığında {n} geri geldi, kafesin üstüne kondu ve sanki kaybolan senmişsin gibi baktı.'] },
    ],
  },
  {
    id: 'tank',
    kinds: ['fish'],
    ages: [8, 90],
    title: ['{gen} tank has turned green.', '{Gen} akvaryumu yeşile dönmüş.'],
    text: ['You can barely see {n}. You can definitely see the algae.', '{Acc} zar zor görüyorsun. Yosunu ise gayet net görüyorsun.'],
    options: [
      { id: 'clean', label: ['Clean the whole tank', 'Bütün akvaryumu temizle'], close: 5, stats: { happiness: 1 }, result: ['A whole Saturday, a bucket and a lot of water on the floor. {n} swims around the clean tank like a new resident.', 'Koca bir cumartesi, bir kova ve yerde bolca su. {n} temiz akvaryumda yeni taşınmış biri gibi yüzüyor.'] },
      { id: 'snail', label: ['Buy a snail to do it', 'Bu işi yapacak bir salyangoz al'], usd: -10, close: 2, result: ['The snail is working hard. {n} is suspicious of it. You have a new pet, technically.', 'Salyangoz çok çalışıyor. {n} ondan şüpheleniyor. Teknik olarak yeni bir evcil hayvanın oldu.'] },
    ],
  },
  {
    id: 'hibernate',
    kinds: ['turtle'],
    ages: [8, 95],
    title: ['{n} has stopped eating. It is autumn.', '{n} yemeyi bıraktı. Mevsim sonbahar.'],
    text: ['Tortoises hibernate. Or they are ill. The internet says both.', 'Kaplumbağalar kış uykusuna yatar. Ya da hastadır. İnternet ikisini de söylüyor.'],
    options: [
      { id: 'vet', label: ['Have the vet check first', 'Önce veterinere kontrol ettir'], usd: -60, close: 3, stats: { smarts: 1 }, result: ['Healthy and sleepy. A box of shredded paper in a cool cupboard, and see you in spring.', 'Sağlıklı ve uykulu. Serin bir dolapta kırpık kâğıtla dolu bir kutu; baharda görüşürüz.'] },
      { id: 'box', label: ['Make a hibernation box', 'Kış uykusu kutusu hazırla'], close: 1, result: ['{n} slept until April and woke up as if it had been ten minutes. You envy this deeply.', '{n} nisana kadar uyudu ve sanki on dakika geçmiş gibi uyandı. Buna derinden imreniyorsun.'] },
    ],
  },
  {
    id: 'hamster_escape',
    kinds: ['hamster'],
    ages: [5, 90],
    title: ['The cage door is open and {n} is gone.', 'Kafesin kapısı açık ve {n} ortada yok.'],
    text: ['Somewhere in the house, something small is very busy.', 'Evin bir yerinde küçük bir şey çok meşgul.'],
    options: [
      { id: 'trap', label: ['Set a trail of seeds back to the cage', 'Kafese kadar çekirdek dizi'], close: 4, stats: { happiness: 2 }, result: ['At two in the morning {n} followed the seeds home, cheeks full, and went to sleep as if nothing had happened.', 'Gece saat ikide {n} çekirdekleri takip edip eve döndü, yanakları dolu, sanki hiçbir şey olmamış gibi uyudu.'] },
      { id: 'search', label: ['Take the sofa apart', 'Kanepeyi söküp ara'], stats: { health: -1 }, close: 2, result: ['{n} was inside the sofa, in a nest made of your missing sock. You left the sock.', '{n} kanepenin içindeydi, kayıp çorabından yaptığı bir yuvada. Çorabı orada bıraktın.'] },
    ],
  },
  {
    id: 'rabbit_garden',
    kinds: ['rabbit'],
    pool: (c) => hasGarden(c.p),
    ages: [6, 90],
    title: ['{n} has discovered the vegetable patch.', '{n} sebze bahçesini keşfetti.'],
    text: ['There used to be lettuces. There is now a very happy rabbit.', 'Eskiden marullar vardı. Şimdi çok mutlu bir tavşan var.'],
    options: [
      { id: 'fence', label: ['Build a little fence', 'Küçük bir çit yap'], usd: -40, stats: { happiness: 1 }, result: ['A fence, a gate, and a rabbit who now sits by the gate every morning like a commuter.', 'Bir çit, bir kapı ve artık her sabah kapının önünde işe gidecek biri gibi bekleyen bir tavşan.'] },
      { id: 'share', label: ['Plant extra for {acc}', '{Dat} de yetecek kadar ek'], close: 6, stats: { happiness: 2 }, result: ['Half the patch is now officially for {n}. The other half, unofficially, too.', 'Bahçenin yarısı artık resmen {gen}. Öbür yarısı da gayriresmî olarak.'] },
    ],
  },
  {
    id: 'new_partner',
    kinds: ['dog', 'cat', 'bird'],
    ages: [18, 80],
    once: true,
    pool: (c) => !!c.h.partner(),
    title: ['{n} does not approve of your partner.', '{n} partnerini onaylamıyor.'],
    text: ['Every visit: a growl, a hiss, or a pointed silence from the corner.', 'Her ziyarette köşeden bir hırlama, bir tıslama ya da manidar bir sessizlik.'],
    options: [
      { id: 'treats', label: ['Let your partner do the treats for a month', 'Bir ay ödülleri partnerin versin'], close: 2, stats: { happiness: 2 }, result: ['It took three weeks and a lot of cheese. {n} now prefers your partner to you, which is a whole new problem.', 'Üç hafta ve bolca peynir gerekti. {n} artık partnerini senden çok seviyor; bu da bambaşka bir sorun.'] },
      { id: 'trust', label: ['Trust {gen} judgement a little', "{Gen} sezgisine biraz güven"], stats: { smarts: 1 }, result: ['You started paying more attention. {n} may be on to something. Or {n} may just dislike shoes.', 'Daha dikkatli bakmaya başladın. {n} bir şey sezmiş olabilir. Ya da {n} sadece ayakkabılardan hoşlanmıyordur.'] },
    ],
  },
  {
    id: 'kid_walk',
    kinds: ['dog'],
    ages: [30, 70],
    pool: hasWalker,
    once: true,
    title: ['Your child promised to walk {n} every day.', 'Çocuğun {acc} her gün gezdireceğine söz vermişti.'],
    text: ['It has been three days. Guess who is holding the lead.', 'Üç gün oldu. Bil bakalım tasma kimin elinde.'],
    options: [
      { id: 'chart', label: ['Make a chart with stickers', 'Çıkartmalı bir çizelge yap'], close: 3, stats: { happiness: 1 }, result: ['The chart worked for two weeks, which is a family record. {n} was walked by a very proud child.', 'Çizelge iki hafta işe yaradı; bu bir aile rekoru. {n} çok gururlu bir çocuk tarafından gezdirildi.'] },
      { id: 'together', label: ['Walk together every evening', 'Her akşam birlikte yürüyün'], close: 5, stats: { health: 2, happiness: 2 }, result: ['The evening walk became the best part of the day: a dog, a child, and you, talking about nothing.', 'Akşam yürüyüşü günün en güzel kısmı oldu: bir köpek, bir çocuk ve sen; boş şeylerden konuşarak.'] },
    ],
  },
  {
    id: 'trick',
    kinds: ['dog', 'bird', 'rabbit'],
    ages: [8, 85],
    title: ['{n} might be able to learn a new trick.', '{n} yeni bir numara öğrenebilir gibi.'],
    text: ['You have treats, a video tutorial and an optimistic face.', 'Elinde ödül mamaları, bir eğitim videosu ve iyimser bir yüz ifadesi var.'],
    options: [
      { id: 'train', label: ['Train every day for a month', 'Bir ay boyunca her gün çalış'], close: 7, stats: { happiness: 3 }, result: ['{n} learned to "high five". {n} now does it to everyone, unprompted, including the postman.', '{n} "beşlik çakmayı" öğrendi. Artık herkese, istenmeden yapıyor; postacı dahil.'] },
      { id: 'quit', label: ['Give up after two days', 'İki gün sonra bırak'], close: 2, result: ['{n} learned that looking confused gets a treat. That is also a trick, really.', '{n} şaşkın bakınca ödül geldiğini öğrendi. Bu da bir numara sayılır aslında.'] },
    ],
  },
  {
    id: 'senior',
    kinds: ['dog', 'cat', 'rabbit'],
    ages: [10, 95],
    petOk: oldPet,
    cooldown: 10,
    title: ['{n} is getting old.', '{n} yaşlanıyor.'],
    text: ['Slower on the stairs, grey around the face, asleep in the sun most of the day.', 'Merdivenlerde daha yavaş, yüzünün etrafı kırlaşmış, günün çoğunu güneşte uyuyarak geçiriyor.'],
    options: [
      { id: 'comfort', label: ['A soft bed by the window and vet check-ups', 'Pencere kenarında yumuşak bir yatak ve veteriner kontrolleri'], usd: -120, close: 8, stats: { happiness: 2 }, result: ['A new bed in the sunniest spot, and a vet who says {n} is "a remarkable old thing". You agree.', 'En güneşli köşede yeni bir yatak ve {acc} "dikkate değer yaşlı bir dost" diye tarif eden bir veteriner. Katılıyorsun.'] },
      { id: 'time', label: ['Just spend more time together', 'Sadece birlikte daha çok vakit geçir'], close: 6, stats: { happiness: 3 }, result: ['Slow walks, long naps, nothing urgent. It is a good way to be old, and you are taking notes.', 'Ağır yürüyüşler, uzun şekerlemeler, acelesi olan hiçbir şey. Yaşlanmanın güzel bir yolu; sen de not alıyorsun.'] },
    ],
  },
  {
    id: 'blood_donor',
    kinds: ['dog', 'cat'],
    ages: [18, 80],
    once: true,
    title: ['The vet asks if {n} could be a blood donor.', 'Veteriner {gen} kan bağışçısı olup olamayacağını soruyor.'],
    text: ['Another animal needs surgery tomorrow. {n} is the right type and the right size.', 'Başka bir hayvanın yarın ameliyat olması gerekiyor. {n} doğru kan grubunda ve doğru boyutta.'],
    options: [
      { id: 'yes', label: ['Yes', 'Evet'], close: 2, stats: { happiness: 4 }, tone: 'good', result: ['{n} donated, got a bandana that says "Hero" and a bag of treats, and has worn the bandana ever since.', '{n} bağışını yaptı, üstünde "Kahraman" yazan bir bandana ve bir paket ödül maması aldı; o günden beri bandanayı çıkarmıyor.'] },
      { id: 'no', label: ['Not this time', 'Bu sefer olmaz'], result: ['You said no. You thought about the other animal all evening.', 'Hayır dedin. Bütün akşam o diğer hayvanı düşündün.'] },
    ],
  },
  {
    id: 'grooming',
    kinds: ['dog', 'cat'],
    ages: [12, 90],
    title: ['{n} came back from the groomer looking... different.', '{n} kuaförden... farklı görünerek döndü.'],
    text: ['A lot of fur is gone. What remains is in the shape of a lion, or possibly a lamp.', 'Tüylerin çoğu gitmiş. Kalanlar bir aslan ya da belki bir abajur şeklinde.'],
    options: [
      { id: 'laugh', label: ['Laugh, then apologise', 'Önce gül, sonra özür dile'], close: -2, stats: { happiness: 3 }, result: ['You laughed for a full minute. {n} turned to face the wall until dinner.', 'Tam bir dakika güldün. {n} akşam yemeğine kadar yüzünü duvara döndü.'] },
      { id: 'praise', label: ['Tell {acc} it looks wonderful', '{Dat} çok güzel olduğunu söyle'], close: 4, result: ['"Gorgeous," you said, with a straight face. {n} believed you and walked like a model all week.', '"Muhteşem," dedin, yüzün hiç kıpırdamadan. {n} sana inandı ve bütün hafta manken gibi yürüdü.'] },
    ],
  },
  {
    id: 'stolen_sandwich',
    kinds: ['dog'],
    ages: [10, 85],
    once: true,
    title: ['{n} stole a stranger\'s sandwich in the park.', '{n} parkta bir yabancının sandviçini çaldı.'],
    text: ['In one clean move. The stranger is holding an empty wrapper and looking at you.', 'Tek ve temiz bir hamlede. Yabancı elinde boş bir ambalajla sana bakıyor.'],
    options: [
      { id: 'buy', label: ['Buy them a new one', 'Ona yenisini al'], usd: -10, stats: { happiness: 2 }, result: ['You bought them lunch. They turned out to be lovely. {n} watched the second sandwich very closely.', 'Ona öğle yemeği ısmarladın. Çok hoş biri çıktı. {n} ikinci sandviçi çok dikkatle izledi.'] },
      { id: 'run', label: ['Pretend {n} is not yours', '{n} senin değilmiş gibi yap'], close: -4, result: ['"Whose dog is this?" you said, loudly. {n} came and sat on your foot.', '"Bu kimin köpeği?" dedin, yüksek sesle. {n} gelip ayağının üstüne oturdu.'] },
    ],
  },
  {
    id: 'neighbour_feud',
    kinds: ['dog', 'cat'],
    ages: [18, 90],
    once: true,
    title: ['The neighbour\'s cat and {n} have declared war.', 'Komşunun kedisiyle {n} savaş ilan etti.'],
    text: ['Every morning, through the window, at full volume.', 'Her sabah, pencerenin ardından, son ses.'],
    options: [
      { id: 'meet', label: ['Introduce them properly', 'Onları usulünce tanıştır'], close: 2, stats: { happiness: 2 }, result: ['A tense five minutes, a sniff, and now they sit at the same window ignoring each other, which counts as peace.', 'Gergin beş dakika, bir koklaşma ve artık aynı pencerede oturup birbirlerini görmezden geliyorlar; bu da barış sayılır.'] },
      { id: 'curtain', label: ['Close the curtain', 'Perdeyi kapat'], result: ['The war continues, but now with sound only, like radio drama.', 'Savaş sürüyor ama artık sadece sesli; bir radyo tiyatrosu gibi.'] },
    ],
  },
  {
    id: 'insurance',
    ages: [20, 80],
    once: true,
    pool: noMourn,
    title: ['An advert for pet insurance, with an animal that looks just like {n}.', 'Bir evcil hayvan sigortası reklamı; reklamdaki hayvan tıpkı {n} gibi görünüyor.'],
    text: ['Small monthly fee, "peace of mind". Your last vet bill is still on the fridge.', 'Küçük bir aylık ücret, "iç huzuru". Son veteriner faturası hâlâ buzdolabının üstünde.'],
    options: [
      { id: 'buy', label: ['Sign up', 'Kaydol'], usd: -150, stats: { happiness: 2 }, result: ['Insured. {n} has never been healthier, which is how insurance works.', 'Sigortalandı. {n} hiç bu kadar sağlıklı olmamıştı; sigorta zaten böyle çalışır.'] },
      { id: 'save', label: ['Put money aside yourself', 'Kendin para biriktir'], stats: { smarts: 1 }, result: ['A jar labelled "{n}, emergencies". So far it has paid for two toys and no emergencies.', '"{n}, acil durumlar" yazan bir kavanoz. Şimdiye kadar iki oyuncağın parasını ödedi, hiç acil durum çıkmadı.'] },
    ],
  },
  {
    id: 'birthday',
    kinds: FURRY,
    ages: [6, 90],
    once: true,
    title: ['It is {gen} birthday, more or less.', 'Bugün {gen} doğum günü, aşağı yukarı.'],
    text: ['Nobody knows the exact date. You picked one years ago and it stuck.', 'Kimse tam tarihi bilmiyor. Yıllar önce bir tarih seçtin ve öyle kaldı.'],
    options: [
      { id: 'party', label: ['Throw a small party', 'Küçük bir parti ver'], usd: -30, close: 6, stats: { happiness: 4 }, result: ['A pet-safe cake, a candle nobody let near the fur, and four friends who pretended this was normal.', 'Hayvanlar için güvenli bir pasta, tüylere yaklaştırılmayan bir mum ve bunun normal bir şeymiş gibi davranan dört arkadaş.'] },
      { id: 'treat', label: ['An extra treat and a long cuddle', 'Fazladan bir ödül ve uzun bir sarılma'], close: 4, stats: { happiness: 2 }, result: ['An extra treat, a long cuddle, and a nap together. Perfect birthday, by any species\' standards.', 'Fazladan bir ödül, uzun bir sarılma ve birlikte bir şekerleme. Hangi türün ölçüsüyle bakılsa kusursuz bir doğum günü.'] },
    ],
  },
];

export const morePetEvents: EventDef[] = MOMENTS.map(petMoment);
