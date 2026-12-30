import { TR_FAMILY_LOAN } from './ui-family-loan';
import { TR_ESTATE } from './ui-estate';
import { TR_MONEY } from './ui-money';
import { TR_V21 } from './ui-v21';
import { TR_HOUSEHOLDS } from './ui-households';
import type { Lang } from '../engine/types';
import { localizeEn } from './dialect';
import { TR_DAILY } from './ui-daily';
import { TR_UI4 } from '../ui/tr-strings';
import { TR_WEB } from '../ui/tr-web';
import { TR_CLOUD } from '../ui/tr-cloud';
import { TR_CHALLENGE } from './ui-challenge';
import { TR_PLAYDATA } from './ui-playdata';

/**
 * Interface strings. Keys are the English text, so screens stay readable:
 *   T('Age up')                      → "Yaşlan" in Turkish
 *   T('Age {n}', { n: 12 })          → "12 yaş"
 * A test (tests/i18n.test.ts) scans src/ui for T('...') calls and fails if one has no Turkish entry.
 * To add a language: add it to Lang, add a dictionary like TR below, and register it in DICTS.
 */

let current: Lang = 'en';
export const setUiLang = (l: Lang | undefined) => {
  current = l ?? 'en';
  if (typeof document !== 'undefined') document.documentElement.lang = current;
};
/** The country of the life on screen: English labels are worded as its log is (dialect.ts). None: as written. */
let country: string | undefined;
export const setUiCountry = (id: string | undefined) => {
  if (id !== country) worded.clear();
  country = id;
};
const worded = new Map<string, string>();
/** An English label in the life's dialect; {placeholders} are left alone. */
function wordEn(en: string): string {
  if (!country) return en;
  let out = worded.get(en);
  if (out === undefined) {
    const id = country;
    out = en.split(/(\{\w+\})/).map((part) => (part.startsWith('{') ? part : localizeEn(part, id))).join('');
    worded.set(en, out);
  }
  return out;
}
/** The same for an English name or line kept in the data (furniture, ribbons) instead of a T() key. */
export const inDialect = (text: string) => (current === 'en' ? wordEn(text) : text);
export const uiLang = (): Lang => current;

export const TR: Record<string, string> = {
  // navigation
  Life: 'Hayat',
  Home: 'Ev',
  Family: 'Aile',
  Activities: 'Aktiviteler',
  Store: 'Mağaza',
  Back: 'Geri',
  Main: 'Ana menü',
  Settings: 'Ayarlar',

  // life screen
  '{name} family · Gen {n}': '{name} ailesi · {n}. kuşak',
  '{name}, age {n}': '{name}, {n} yaşında',
  'In prison · {n} yr left': 'Cezaevinde · {n} yıl kaldı',
  'Retired {job}': 'Emekli {job}',
  'University student': 'Üniversite öğrencisi',
  Student: 'Öğrenci',
  Unemployed: 'İşsiz',
  'University graduate · unemployed': 'Üniversite mezunu · işsiz',
  'Preparing for the YKS': "YKS'ye hazırlanıyor",
  Baby: 'Bebek',
  Child: 'Çocuk',
  Teen: 'Genç',
  Adult: 'Yetişkin',
  Elder: 'Yaşlı',
  Bank: 'Banka',
  'Salary / yr': 'Maaş / yıl',
  // play test 2026-12-15 (items 1 and 6): an owner draws no salary; the business pays the household
  'Business / yr': 'İşletme / yıl',
  'Own business · {biz}': 'Kendi işi · {biz}',
  'Paid home by the business': 'İşletmeden eve giren',
  Heirlooms: 'Yadigârlar',
  'Age {n}': '{n} yaş',
  'Age up': 'Yaşlan',
  'AGE UP': 'YAŞLAN',
  'Life story': 'Hayat hikâyesi',
  'What changed': 'Ne değişti',
  Happiness: 'Mutluluk',
  Health: 'Sağlık',
  Smarts: 'Zekâ',
  Looks: 'Görünüş',
  'Rewind with {item} ({n} left this life)': '{item} ile geri al (bu hayatta {n} hak)',
  "Your parents' home": 'Ailenin evi',

  // event categories
  childhood: 'çocukluk',
  school: 'okul',
  work: 'iş',
  love: 'aşk',
  family: 'aile',
  health: 'sağlık',
  money: 'para',
  crime: 'suç',
  random: 'rastgele',
  culture: 'kültür',
  fame: 'şöhret',
  business: 'iş dünyası',
  campus: 'kampüs',
  life: 'hayat',
  milestone: 'dönüm noktası',
  heirloom: 'yadigâr',
  pets: 'evcil hayvan',

  // choice badges (content gives these in English; they are translated here)
  Risky: 'Riskli',
  'Big change': 'Büyük değişiklik',
  'Costs more': 'Daha pahalı',
  'No opening': 'Açık yok',
  'Not enough money': 'Para yetmiyor',
  'No bank loans yet': 'Kredi yasağı sürüyor',
  'Not enough in the company': 'Şirketin parası yetmiyor',
  'Too young': 'Yaşın küçük',
  'No close friend in tech': 'Yakın arkadaşın yok',
  'Needs a job and the money': 'Bir iş ve yeterli para gerekir',
  'Saves more': 'Daha çok biriktirir',
  'Nobody to ask': 'İsteyecek kimse yok',
  'Not possible': 'Mümkün değil',
  'Nothing to sell': 'Satacak bir şey yok',
  'Not enough savings': 'Birikim yetmiyor',
  'Breaks the chain': 'Zinciri kırar',
  'No way back': 'Dönüşü yok',
  'Big money': 'Büyük para',
  'Needs Smarts {n}+': 'Zekâ {n}+ gerekir',
  'Needs Looks {n}+': 'Görünüş {n}+ gerekir',
  'Needs Health {n}+': 'Sağlık {n}+ gerekir',
  'Only for a first or second offence': 'Yalnızca ilk ya da ikinci suçta',
  Safe: 'Güvenli',
  'Business and things': 'İş ve eşyalar',
  '+{amount} in business and things': '+{amount} iş ve eşya',
  'Not in prison': 'Hapisteyken olmaz',
  'Not right now': 'Şu an olmaz',
  'Replaces {name}': 'Yerine geçer: {name}',
  '{name} goes into storage': '{name} depoya kaldırılır',
  'In storage · yours': 'Depoda · senin',
  'Put it back': 'Yerine koy',
  'Sell {m}': 'Sat {m}',
  'Try it': 'Dene',
  'Stop trying': 'Denemeyi bırak',
  'Buy {m}': 'Al {m}',
  'Trying: {name}. Nothing is spent until you buy it.': 'Deniyorsun: {name}. Satın almadıkça para gitmez.',
  '{pack} pack': '{pack} paketi',
  Pack: 'Paket',
  'Tap a ribbon to see how to earn it.': 'Nasıl kazanılacağını görmek için bir kurdeleye dokun.',
  Free: 'Ücretsiz',
  'Bank loan': 'Banka kredisi',
  'The bank will not lend': 'Banka kredi vermiyor',
  'Needs your own house': 'Kendi evin olmalı',
  Illegal: 'Yasa dışı',

  // activities
  '{n}/{max} this year': 'Bu yıl {n}/{max}',
  'Life goals': 'Hayat hedefleri',
  "This life's goals": 'Bu hayatın hedefleri',
  '2 extra activities unlocked for this year.': 'Bu yıl için 2 ekstra aktivite açıldı.',
  'Watch an ad': 'Reklam izle',
  'You are in prison. Most activities are off-limits.': 'Cezaevindesin. Aktivitelerin çoğu yasak.',
  'Done for this year': 'Bu yıl yapıldı',
  'Mind & Body': 'Zihin ve Beden',
  School: 'Okul',
  Love: 'Aşk',
  Campus: 'Kampüs',
  Career: 'Kariyer',
  Business: 'İş',
  Fame: 'Şöhret',
  Money: 'Para',
  Pets: 'Evcil Hayvanlar',
  Conditions: 'Rahatsızlıklar',
  'Own business': 'Kendi işin',
  Things: 'Eşyalar',
  'After dark': 'Gece hayatı',

  // ad overlay
  Ad: 'Reklam',
  'Ad placeholder · test build': 'Reklam yer tutucusu · test sürümü',
  'Reward: {r}': 'Ödül: {r}',
  'Reward in {n}s': '{n} sn sonra ödül',
  'Claim reward': 'Ödülü al',
  'Close without reward': 'Ödülsüz kapat',

  // home
  'Your living room': 'Oturma odan',
  Rooms: 'Odalar',
  'Living room': 'Salon',
  Bedroom: 'Yatak odası',
  Kitchen: 'Mutfak',
  Bathroom: 'Banyo',
  Garden: 'Bahçe',
  'An old crate': 'Eski bir kasa',
  'Heirloom clock': 'Yadigâr saat',
  Value: 'Değer',
  'Passed down, never sold': 'Kuşaktan kuşağa, asla satılmaz',
  'No heirlooms yet. Win a trophy, or keep something special long enough.': 'Henüz yadigâr yok. Bir ödül kazan ya da özel bir şeyi yeterince uzun sakla.',
  'Since {y} · {n} generation': '{y} yılından beri · {n} kuşak',
  'Since {y} · {n} generations': '{y} yılından beri · {n} kuşak',
  Decorate: 'Dekorasyon',
  'Bank {m}': 'Banka {m}',
  '+{n} Happiness': '+{n} Mutluluk',
  Placed: 'Yerleştirildi',
  'They stay with the house': 'Evle birlikte kalırlar',
  'No pets yet. Adopt one from Activities.': 'Henüz evcil hayvanın yok. Aktiviteler bölümünden sahiplenebilirsin.',
  'In memory: {names}': 'Anısına: {names}',
  '{n} trick': '{n} hüner',
  '{n} tricks': '{n} hüner',
  '{n} year old': '{n} yaşında',
  '{n} years old': '{n} yaşında',
  'Family pet': 'Aile yadigârı dost',
  'Needs a garden': 'Bahçe gerekir',
  Basics: 'Temel parçalar',
  Homeowner: 'Ev sahibi',
  Renting: 'Kiracı',
  'Group furniture': 'Eşyaları grupla',
  'By room': 'Odaya göre',
  'By style': 'Tarza göre',
  'Complete a style set for +1 Happiness every year.': 'Bir tarz setini tamamla, her yıl +1 Mutluluk kazan.',

  // family
  Dynasty: 'Hanedan',
  'The {name} family': '{name} ailesi',
  Generations: 'Kuşak',
  '{n} yrs': '{n} yıl',
  History: 'Tarih',
  Legacy: 'Miras puanı',
  'Gen {n}': '{n}. kuşak',
  'Gen {n} · You': '{n}. kuşak · Sen',
  '{career} · lived {age} ({from}–{to})': '{career} · {age} yıl yaşadı ({from}–{to})',
  'Left {item}': 'Bıraktığı: {item}',
  'Living family': 'Yaşayan aile',
  Grandmother: 'Büyükanne',
  Grandfather: 'Dede',
  Granddaughter: 'Kız torun',
  Grandson: 'Erkek torun',
  '{career} · handed over at {age}, still living (born {from})': '{career} · {age} yaşında bayrağı devretti, hâlâ hayatta ({from} doğumlu)',
  '{career} · handed over at {age}, lived {died} ({from}–{to})': '{career} · {age} yaşında bayrağı devretti, {died} yıl yaşadı ({from}–{to})',
  'Pass the torch': 'Bayrağı devret',
  'Retire from the story and continue as an adult child or grandchild. You stay in their life as family, and they inherit the rest when you are gone.':
    'Hikâyeden çekil, yetişkin çocuklarından ya da torunlarından biri olarak devam et. Sen ailede yaşamaya devam edersin; gittiğinde kalanı da ona kalır.',
  'Not from a prison cell.': 'Cezaevinden olmaz.',
  'You need an adult child or grandchild to take over.': 'Bayrağı devralacak yetişkin bir çocuğun ya da torunun olmalı.',
  'Choose your heir ({n} eligible)': 'Varisini seç ({n} kişi uygun)',
  'Who carries on?': 'Bayrağı kim devralacak?',
  'Your life as {me} ends here, at {age}. {name} gets the home, the heirlooms and half your savings; the rest stays with you until you die.':
    '{me} olarak hayatın burada, {age} yaşında bitiyor. Ev, yadigârlar ve birikiminin yarısı {name} adlı varisine geçer; kalanı sen ölene kadar sende kalır.',
  'Your life as {me} ends here, at {age}. {name} gets the heirlooms and half your savings; the rest stays with you until you die.':
    '{me} olarak hayatın burada, {age} yaşında bitiyor. Yadigârlar ve birikiminin yarısı {name} adlı varisine geçer; kalanı sen ölene kadar sende kalır.',
  "Your life as {me} ends here, at {age}. {name} gets the home and the heirlooms. Half your savings is shared between {n} heirs, and the home counts towards your heir's share. What is left after that stays with you until you die.":
    '{me} olarak hayatın burada, {age} yaşında bitiyor. Ev ve yadigârlar {name} adlı varisine geçer. Birikiminin yarısı {n} mirasçı arasında paylaşılır; ev de varisinin payına sayılır. Bundan sonra kalan, sen ölene kadar sende kalır.',
  'Your life as {me} ends here, at {age}. {name} gets the heirlooms, and half your savings is shared between {n} heirs. What is left after that stays with you until you die.':
    '{me} olarak hayatın burada, {age} yaşında bitiyor. Yadigârlar {name} adlı varisine geçer, birikiminin yarısı {n} mirasçı arasında paylaşılır. Bundan sonra kalan, sen ölene kadar sende kalır.',
  'You owe {debt}. The debt goes to {name} with the family.': '{debt} borcun var. Borç da aileyle birlikte {name} adlı varisine geçer.',
  'Hand over to {name}': 'Bayrağı {name} devralsın',
  'Pick someone first': 'Önce birini seç',
  'Open Family': 'Aile sekmesini aç',
  'Open the Album': 'Albümü aç',
  'See Crime World': 'Suç Dünyası\'na bak',
  'You are eighteen. The man at the corner of the park said to come and see him then. Where that road goes (gangs, heists, big trials, years inside) is the Crime World pack.':
    'On sekiz yaşındasın. Parkın köşesindeki adam o zaman uğramanı söylemişti. O yolun gittiği yer (çeteler, soygunlar, büyük davalar, içeride geçen yıllar) Suç Dünyası paketinde.',
  'You are eighteen, and the street knows your name. Where that road goes (gangs, heists, big trials, years inside) is the Crime World pack.':
    'On sekiz yaşındasın ve sokak adını biliyor. O yolun gittiği yer (çeteler, soygunlar, büyük davalar, içeride geçen yıllar) Suç Dünyası paketinde.',
  'Alone at the end': 'Sonunda yalnızdı',
  'Not possible for you two': 'İkiniz için mümkün değil',
  'No niece or nephew': 'Yeğenin yok',
  'No partner': 'Sevgilin yok',
  'Nothing within reach this year': 'Bu yıl elinin altında bir şey yok',
  'You can now pass the torch: hand the family to an adult child or grandchild and play on as them. You will stay in their life.':
    'Artık bayrağı devredebilirsin: aileyi yetişkin bir çocuğuna ya da torununa bırak ve onunla oyuna devam et. Sen de onun hayatında kalırsın.',
  'Nobody yet. Go out and meet people.': 'Henüz kimse yok. Dışarı çık, insanlarla tanış.',
  '{name}: open interactions': '{name}: etkileşimleri aç',
  'Closeness with {name}': '{name} ile yakınlık',
  Closeness: 'Yakınlık',
  Ribbons: 'Kurdeleler',
  '{n}/{max} collected': '{n}/{max} toplandı',
  Close: 'Kapat',
  '{n} interaction left with {name} this year': 'Bu yıl {name} ile {n} etkileşim hakkın kaldı',
  '{n} interactions left with {name} this year': 'Bu yıl {name} ile {n} etkileşim hakkın kaldı',
  'See {name} again next year': '{name} ile seneye tekrar görüş',
  Mother: 'Anne',
  Father: 'Baba',
  Sister: 'Kız kardeş',
  Brother: 'Erkek kardeş',
  Girlfriend: 'Sevgili',
  Boyfriend: 'Sevgili',
  Wife: 'Eş',
  Husband: 'Eş',
  Ex: 'Eski sevgili',
  'Ex-wife': 'Eski eş',
  'Ex-husband': 'Eski eş',
  Daughter: 'Kızın',
  Son: 'Oğlun',
  'Big sister': 'Abla',
  'Big brother': 'Ağabey',
  Friend: 'Arkadaş',
  Stepmother: 'Üvey anne',
  Stepfather: 'Üvey baba',

  // summary
  'New ribbon: {name}': 'Yeni kurdele: {name}',
  Cause: 'Ölüm nedeni',
  'Never settled down': 'Hiç yuva kurmadı',
  '{name}, {n} years': '{name}, {n} yıl',
  '{name}, {n} year': '{name}, {n} yıl',
  '{n} child': '{n} çocuk',
  '{n} children': '{n} çocuk',
  '{n} grandchild': '{n} torun',
  '{n} grandchildren': '{n} torun',
  'Left behind': 'Geride bıraktığı',
  'Final words': 'Son sözleri',
  '{name} ({from}–{to}) lived {age} years in {city}.': '{name} ({from}–{to}), {city} şehrinde {age} yıl yaşadı.',
  'Final words: "{w}"': 'Son sözleri: "{w}"',
  'Ribbon: {name}': 'Kurdele: {name}',
  'Story copied. Paste it anywhere.': 'Hikâye kopyalandı. İstediğin yere yapıştır.',
  'A life well lived': 'Dolu dolu bir hayat',
  'Gone too soon': 'Çok erken gitti',
  'years lived': 'yıl yaşadı',
  'legacy +{n}': 'miras +{n}',
  'Handed over at {n}': '{n} yaşında bayrağı devretti',
  'Passing the torch': 'Bayrak devri',
  'Born {year}': 'Doğum: {year}',
  Grandchildren: 'Torunlar',
  "{parent}'s child · {n}": 'Ebeveyni: {parent} · {n}',
  'No children': 'Çocuğu yok',
  'The family may end with them': 'Aile onunla bitebilir',
  'Born {year} · lives in {city}': 'Doğum: {year} · yaşadığı yer: {city}',
  'Handed on': 'Devrettiği',
  'Handed on {item}': 'Devrettiği: {item}',
  'Generation {n}. {name} handed the family over to you and is still around: find them in the Album.':
    '{n}. kuşak. {name} bayrağı sana devretti ve hâlâ hayatta: onu Albüm sekmesinde bulabilirsin.',
  'Parting words': 'Veda sözleri',
  '{name} (born {from}) passed the torch at {age} in {city}.': '{name} ({from} doğumlu), {city} şehrinde {age} yaşında bayrağı devretti.',
  'Continue as your grandchild {name}, {n}': 'Torunun {name} olarak devam et ({n})',
  'Life goals · {n}/{max}': 'Hayat hedefleri · {n}/{max}',
  'Continue as {name}, {n}': '{name} olarak devam et ({n})',
  'Continue as your niece {name}, {n}': 'Yeğenin {name} olarak devam et ({n})',
  'Continue as your nephew {name}, {n}': 'Yeğenin {name} olarak devam et ({n})',
  'No child of your own is left, so a niece or nephew can carry the family on: they inherit your home, your heirlooms and your money.': 'Geride kendi çocuğun kalmadı; aileyi bir yeğenin devam ettirebilir. Evin, yadigârların ve paran ona kalır.',
  'No children to carry on. The {name} story ends here, but a new family can begin.':
    '{name} ailesini sürdürecek çocuk yok. Hikâye burada bitiyor ama yeni bir aile başlayabilir.',
  // end of a dynasty (engine, round 2)
  'The {name} family story ends here': '{name} ailesinin hikâyesi burada bitiyor',
  'Share the family book': 'Aile defterini paylaş',
  'Share as a card': 'Kart olarak paylaş',
  'What should we add?': 'Oyuna ne eklemeliyiz?',
  'Thanks! Tell us more any time.': 'Teşekkürler! İstediğin zaman daha fazlasını yaz.',
  'Tell us what you want in the game.': 'Oyunda ne görmek istediğini bize söyle.',
  'More stories and events': 'Daha fazla hikâye ve olay',
  'More countries and cultures': 'Daha fazla ülke ve kültür',
  'Family and dynasty features': 'Aile ve hanedan özellikleri',
  'Careers and money': 'Meslekler ve para',
  'Better art and visuals': 'Daha iyi görseller',
  'Pick what you would like most. You can pick more than one.': 'En çok istediğini seç. Birden fazla seçebilirsin.',
  'Anything else? In your own words': 'Başka bir şey var mı? Kendi cümlelerinle yaz',
  'A feature, a country, a story…': 'Bir özellik, bir ülke, bir hikâye…',
  'Sent anonymously with the app version and language. No name, no save.': 'Uygulama sürümü ve dille birlikte anonim gönderilir. İsim yok, kayıt yok.',
  'Send': 'Gönder',
  'Thank you! We read every one.': 'Teşekkürler! Hepsini okuyoruz.',
  'Card saved. Share it anywhere.': 'Kart kaydedildi. İstediğin yerde paylaş.',
  'Family book': 'Aile defteri',
  'generations': 'kuşak',
  'Family book copied. Paste it anywhere.': 'Aile defteri kopyalandı. İstediğin yere yapıştır.',
  'One generation of the {name} family, {from}–{to}.': 'Tek kuşak: {name} ailesi, {from}–{to}.',
  '{n} generations of the {name} family, {from}–{to}.': '{n} kuşak: {name} ailesi, {from}–{to}.',
  'Gen {n} · {name} ({from}–{to}): {where}.': '{n}. kuşak · {name} ({from}–{to}): {where}.',
  'Gen {n} · {name} (born {from}), passed the torch at {age}: {where}.': '{n}. kuşak · {name} ({from} doğumlu), {age} yaşında bayrağı devretti: {where}.',
  'Gen {n} · You: {name}, now {age}.': '{n}. kuşak · Sen: {name}, şimdi {age} yaşında.',
  'One generation, {from}–{to}.': 'Tek kuşak, {from}–{to}.',
  '{n} generations, {from}–{to}.': '{n} kuşak, {from}–{to}.',
  '{item} went to the town museum, with a small card that tells the family story.':
    '{item}, aile hikâyesini anlatan küçük bir kartla şehir müzesine bağışlandı.',
  'There is no one left to carry the name, but every one of these lives was lived in full.':
    'Bu adı taşıyacak kimse kalmadı ama bu hayatların her biri dolu dolu yaşandı.',
  'What was left, {amount}, went to {name}.': 'Geride bıraktığın {amount}, {name} geçti.',
  'With no heir, what was left, {amount}, went to the state.': 'Mirasçın olmadığı için geride bıraktığın {amount} devlete geçti.',
  'Family legacy: {n}.': 'Aile mirası: {n} puan.',
  'A new family can begin whenever you are ready.': 'Hazır olduğunda yeni bir aile başlayabilir.',
  'Share her story': 'Hikâyesini paylaş',
  'Share his story': 'Hikâyesini paylaş',
  'Start a new family': 'Yeni bir aile kur',

  // new life
  'Begin a new family': 'Yeni bir aile kur',
  'Live one life, then continue as your child. Your home, your heirlooms and your choices carry on.':
    'Bir hayat yaşa, sonra çocuğun olarak devam et. Evin, yadigârların ve seçimlerin seninle gelir.',
  'Test life · Zonguldak, Türkiye · 2 family heirlooms': 'Deneme hayatı · Zonguldak, Türkiye · 2 aile yadigârı',
  Play: 'Oyna',
  'Custom life': 'Özel hayat',
  Randomize: 'Rastgele',
  Gender: 'Cinsiyet',
  Female: 'Kadın',
  Male: 'Erkek',
  'First name': 'Ad',
  'Family name': 'Soyadı',
  Country: 'Ülke',
  City: 'Şehir',
  'Be born': 'Doğ',

  // store
  'Purchase was cancelled.': 'Satın alma iptal edildi.',
  '{name} unlocked. Pick it in Settings.': '{name} açıldı. Ayarlar’dan seçebilirsin.',
  '{name} unlocked.': '{name} açıldı.',
  'Test build: every purchase is free.': 'Test sürümü: tüm satın almalar ücretsiz.',
  'Purchases are only available in the app.': 'Satın almalar yalnızca uygulamada yapılabilir.',
  'My Heirloom purchase code: {code}': 'Heirloom satın alma kodum: {code}',
  'Code copied.': 'Kod kopyalandı.',
  'Could not copy. Write the code down.': 'Kopyalanamadı. Kodu bir yere yaz.',
  Copy: 'Kopyala',
  Share: 'Paylaş',
  'That code has no purchases yet.': 'Bu koda bağlı bir satın alma yok.',
  'Your purchase code': 'Satın alma kodun',
  'Keep this code somewhere safe. On a new phone, try Restore purchases in the Store first. If that does not bring them back (another Apple ID, or a switch between iPhone and Android), enter this code.':
    'Bu kodu güvenli bir yerde sakla. Yeni telefonda önce Mağaza\'daki "Satın alımları geri yükle"yi dene. Satın alımların gelmezse (başka bir Apple kimliği ya da iPhone ile Android arasında geçiş), bu kodu gir.',
  'Code from your other phone': 'Diğer telefonundaki kod',
  'A code has 16 letters and digits.': 'Kod 16 harf ve rakamdan oluşur.',
  'Bring my purchases': 'Satın alımlarımı getir',
  'Enter a purchase code': 'Satın alma kodu gir',
  'Still missing something? Write to support with the receipt from the App Store or Google Play, and we will restore it by hand.':
    'Hâlâ eksik bir şey mi var? App Store ya da Google Play makbuzunla destek ekibine yaz, satın alımını elle geri yükleyelim.',
  'That file is not a Heirloom family.': 'Bu dosya bir Heirloom ailesi değil.',
  'That family file comes from a newer version of Heirloom. Update the game, then try again.': 'Bu aile dosyası Heirloom\'un daha yeni bir sürümünden geliyor. Oyunu güncelle, sonra tekrar dene.',
  'That family file is damaged and cannot be opened.': 'Bu aile dosyası bozuk, açılamıyor.',
  'The {name} family is back.': '{name} ailesi geri geldi.',
  '{name} family, generation {gen}: {player}, {year}.': '{name} ailesi, {gen}. kuşak: {player}, {year}.',
  'Load this family?': 'Bu aile yüklensin mi?',
  'It takes the place of the family on this phone.': 'Bu telefondaki ailenin yerini alır.',
  'It takes the place of the family in this browser.': 'Bu tarayıcıdaki ailenin yerini alır.',
  'Yes, load it': 'Evet, yükle',
  'Load a family from a file': 'Aileyi dosyadan yükle',
  'My Heirloom family': 'Heirloom ailem',
  'Family saved to a file.': 'Aile dosyaya kaydedildi.',
  'Could not save the file.': 'Dosya kaydedilemedi.',
  'Family file': 'Aile dosyası',
  'Save your family to a file (Files, Drive or mail) and load it back on any phone, even after deleting the app.':
    'Aileni bir dosyaya kaydet (Dosyalar, Drive ya da e-posta) ve uygulamayı silsen bile herhangi bir telefonda geri yükle.',
  'Save the family to a file': 'Aileyi dosyaya kaydet',
  'Keep your purchase code': 'Satın alma kodunu sakla',
  'If you change phones or Apple ID, this code brings your purchases back. You can find it later in Settings.':
    'Telefonunu ya da Apple kimliğini değiştirirsen satın alımların bu kodla geri gelir. Kodu sonra Ayarlar\'da da bulabilirsin.',
  'Payment is pending. The pack unlocks as soon as the store confirms it.': 'Ödeme onay bekliyor. Mağaza onaylar onaylamaz paket açılacak.',
  'The store is not available right now. Nothing was charged.': 'Mağazaya şu an ulaşılamıyor. Ücret alınmadı.',
  'The purchase did not go through. Nothing was charged.': 'Satın alma tamamlanamadı. Ücret alınmadı.',
  'Could not reach the store. Check your connection and try again.': 'Mağazaya ulaşılamadı. Bağlantını kontrol edip tekrar dene.',
  'Restored {n} purchase.': '{n} satın alma geri yüklendi.',
  'Restored {n} purchases.': '{n} satın alma geri yüklendi.',
  'No purchases to restore.': 'Geri yüklenecek satın alma yok.',
  'Restore purchases': 'Satın almaları geri yükle',
  'Store sections': 'Mağaza bölümleri',
  Expansions: 'Genişlemeler',
  Themes: 'Temalar',
  Premium: 'Premium',
  'Coming soon': 'Yakında',
  'This expansion contains crime, violence and adult themes. Tap again to confirm you are 18 or older.':
    'Bu genişleme suç, şiddet ve yetişkin temaları içerir. 18 yaşından büyük olduğunu onaylamak için tekrar dokun.',
  'Age check required': 'Yaş doğrulaması gerekir',
  'Colors, fonts and layout': 'Renkler, yazı tipleri ve düzen',
  Owned: 'Sende var',
  'I am 18+, buy': '18 yaşından büyüğüm, satın al',

  // settings
  Done: 'Tamam',
  Language: 'Dil',
  'Stories already written stay in the language they were written in.': 'Önceden yazılmış hikâyeler yazıldıkları dilde kalır.',
  Theme: 'Tema',
  'A hard choice': 'Zor bir seçim',
  'Swipe the card, or tap an answer': 'Kartı kaydır ya da bir cevaba dokun',
  'Family album': 'Aile albümü',
  'Keepsake box': 'Yadigâr kutusu',
  Album: 'Albüm',
  'Reading and comfort': 'Okuma ve rahatlık',
  'Text size': 'Yazı boyutu',
  Normal: 'Normal',
  Large: 'Büyük',
  'Extra large': 'Çok büyük',
  'Easy-read font': 'Kolay okunur yazı tipi',
  'A clear, evenly spaced font for long reading.': 'Uzun okumalar için net, düzgün aralıklı bir yazı tipi.',
  'Reduce motion': 'Hareketi azalt',
  'Turns off animations and transitions.': 'Animasyonları ve geçişleri kapatır.',
  'High contrast': 'Yüksek kontrast',
  'Stronger text and outlines.': 'Daha güçlü yazı ve çerçeveler.',
  'Card view for hard choices': 'Zor seçimler için kart görünümü',
  'Moral dilemmas appear as a card you can swipe or tap.': 'Ahlaki ikilemler, kaydırabileceğin ya da dokunabileceğin bir kart olarak gelir.',
  'In use': 'Kullanılıyor',
  Use: 'Kullan',
  'Adult content': 'Yetişkin içerik',
  'Turns on 18+ expansions you own, like Crime World.': 'Sahip olduğun 18+ genişlemeleri (Suç Dünyası gibi) açar.',
  'Adult expansions include crime, violence and mature themes. Tap the switch again to confirm you are 18 or older.':
    'Yetişkin genişlemeleri suç, şiddet ve olgun temalar içerir. 18 yaşından büyük olduğunu onaylamak için düğmeye tekrar dokun.',
  'Start over': 'Baştan başla',
  'Ends the current family. Your settings and theme stay.': 'Mevcut aileyi bitirir. Ayarların ve teman kalır.',
  'Ends the current family. Purchases and themes stay.': 'Mevcut aileyi bitirir. Satın almalar ve temalar kalır.',
  'Yes, end this family': 'Evet, bu aileyi bitir',
  Cancel: 'Vazgeç',
  'New family': 'Yeni aile',
  'Privacy policy': 'Gizlilik politikası',
  'Heirloom: Life Simulator · {v} test build': 'Heirloom: Life Simulator · {v} test sürümü',
  'Share anonymous usage data': 'Anonim kullanım verisi paylaş',
  'Nothing to do here right now.': 'Şu an burada yapılacak bir şey yok.',
  'Hide locked activities': 'Kapalı aktiviteleri gizle',
  '{n} locked for now': 'Şimdilik kapalı: {n}',
  'Which screens are used and crash reports. No names, no saves. Helps us fix bugs.':
    'Hangi ekranların kullanıldığı ve çökme raporları. İsim yok, kayıt yok. Hataları düzeltmemize yardım eder.',

  // errors
  'Something went wrong': 'Bir şeyler ters gitti',
  'Your family is safe. Tap below to go back to your life.': 'Ailen güvende. Hayatına dönmek için aşağıya dokun.',
  'Back to my life': 'Hayatıma dön',
  // playtest round 4 (P0): confirm before ending a family, and the rescue screen for a save that will not open
  'Start a new family?': 'Yeni bir aile kurulsun mu?',
  'This deletes the {name} family: the album, {h} and {g}. Your heirs above are lost too. This cannot be undone.':
    '{name} ailesi silinecek: albüm, {h} ve {g}. Yukarıdaki varislerin de gider. Bu geri alınamaz.',
  '{n} generation': '{n} kuşak',
  '{n} generations': '{n} kuşak',
  'This deletes the {name} family album and its {n} heirloom. This cannot be undone.': '{name} ailesinin albümü ve {n} yadigârı silinecek. Bu geri alınamaz.',
  'This deletes the {name} family album and its {n} heirlooms. This cannot be undone.': '{name} ailesinin albümü ve {n} yadigârı silinecek. Bu geri alınamaz.',
  'Yes, delete this family': 'Evet, bu aileyi sil',
  // round 5: one confirm for every way to end a family
  'This deletes the {name} family: the album, {h} and {g}. This cannot be undone.':
    '{name} ailesi silinecek: albüm, {h} ve {g}. Bu geri alınamaz.',
  'This cannot be undone.': 'Bu geri alınamaz.',
  'Give up this challenge life?': 'Bu meydan okuma hayatından vazgeçilsin mi?',
  'This challenge life ends. Your family is not touched.': 'Bu meydan okuma hayatı biter. Ailene dokunulmaz.',
  'Yes, give it up': 'Evet, vazgeç',
  'The family save is damaged. This game was not saved, so nothing on this device was overwritten.': 'Aile kaydı bozuk. Bu oyun kaydedilmedi; cihazdaki hiçbir şeyin üzerine yazılmadı.',
  'Your save could not be opened': 'Kaydın açılamadı',
  'Part of it is missing or damaged. Nothing has been deleted: a copy of it is kept on this device.': 'Bir kısmı eksik ya da bozuk. Hiçbir şey silinmedi: bir kopyası bu cihazda saklanıyor.',
  'Restore the backup: {name}, {year}': 'Yedeğe dön: {name}, {year}',
  'There is no backup of this family yet.': 'Bu ailenin henüz bir yedeği yok.',
  'The damaged save stays kept aside on this device, but you will not be able to play it.': 'Bozuk kayıt bu cihazda kenarda durur ama onunla oynayamazsın.',
  'Its last backup is kept too: you can go back to it in Settings → Family file.': 'Son yedeği de saklanır: Ayarlar → Aile dosyası bölümünden ona dönebilirsin.',
  'The backup of a family whose save could not be opened is kept here:': 'Kaydı açılamayan ailenin yedeği burada duruyor:',
  'Go back to the {name} family': '{name} ailesine dön',
  'Go back to this family?': 'Bu aileye dönülsün mü?',
  'To keep that one, save it to a file first.': 'Telefondaki aileyi de saklamak istiyorsan önce dosyaya kaydet.',
  'Yes, go back': 'Evet, dön',
  'Yes, start a new family': 'Evet, yeni bir aile kur',
  'It happened again. Your save is kept on this device; you can go back to the last backup or start a new family.': 'Yine oldu. Kaydın bu cihazda saklanıyor; son yedeğe dönebilir ya da yeni bir aile kurabilirsin.',
  'Restore the last backup': 'Son yedeğe dön',
  'Heirloom could not start. Your save is kept on this device.': 'Heirloom açılamadı. Kaydın bu cihazda saklanıyor.',
  'Try again': 'Tekrar dene',

  // brand
  'Live a life. Leave a legacy.': 'Bir hayat yaşa. Bir miras bırak.',
  'Start a random life': 'Rastgele bir hayata başla',

  // onboarding
  'Got it': 'Anladım',
  Skip: 'Geç',
  Next: 'İleri',
  'Show me': 'Göster',
  'Live a whole life': 'Koca bir hayat yaşa',
  'Be born, grow up, fall in love, chase a career. Every tap of Age up is one year, and your choices write the story.':
    'Doğ, büyü, âşık ol, kariyerinin peşine düş. "Yaşlan"a her dokunuş bir yıl; hikâyeyi senin seçimlerin yazar.',
  'Then carry on as your child': 'Sonra çocuğun olarak devam et',
  'When you die, the story does not end. Pick one of your children and keep the family going: generation after generation.':
    'Öldüğünde hikâye bitmez. Çocuklarından birini seç ve aileyi sürdür: kuşaktan kuşağa.',
  'Heirlooms carry the story': 'Yadigârlar hikâyeyi taşır',
  'A mantel clock, a ring, a gramophone. Heirlooms pass down with your home and your money, and each one has a power.':
    'Bir masa saati, bir yüzük, bir gramofon. Yadigârlar evin ve paranla birlikte sonraki kuşağa geçer ve her birinin bir gücü vardır.',
  'Once per life, rewind one event': 'Her hayatta bir olayı geri al',
  'Mantel clock: rewind one moment in each life': 'Masa saati: her hayatta bir anı geri sarar',
  'One question before you start': 'Başlamadan önce bir soru',
  'Can we collect anonymous usage data and crash reports? It shows us where players get stuck and what breaks. No names, no saves, nothing that identifies you. You can change this any time in Settings.':
    'Anonim kullanım verisi ve çökme raporu toplayabilir miyiz? Oyuncuların nerede takıldığını ve neyin bozulduğunu görmemizi sağlar. İsim yok, kayıt yok, seni tanıtan hiçbir şey yok. Bunu istediğin zaman Ayarlar’dan değiştirebilirsin.',
  'Yes, share anonymous data': 'Evet, anonim veri paylaş',
  'No thanks': 'Hayır, teşekkürler',
  'Each tap of Age up is one year. Things will happen, and some of them will ask you to choose.':
    '"Yaşlan"a her dokunuş bir yıl. Başına bir şeyler gelecek; bazıları senden seçim yapmanı isteyecek.',
  'Your family owns an heirloom: {item}. Heirlooms pass from parent to child, and each one has a power.':
    'Ailenin bir yadigârı var: {item}. Yadigârlar ebeveynden çocuğa geçer ve her birinin bir gücü vardır.',
  'Besides aging up, you can do a few things every year: study, exercise, meet people, look for work.':
    'Yaşlanmanın yanında her yıl birkaç şey yapabilirsin: ders çalış, spor yap, insanlarla tanış, iş ara.',
  'Open Activities': 'Aktiviteleri aç',
  'You get a few activities each year. Every life also has 3 goals; each one you finish adds legacy points to your family.':
    'Her yıl birkaç aktivite hakkın var. Her hayatın ayrıca 3 hedefi var; tamamladığın her hedef ailene miras puanı kazandırır.',
  'Tap someone to spend time together, give a gift or have it out. Close family helps you when you are old.':
    'Birine dokun: vakit geçir, hediye ver ya da hesaplaş. Yaşlandığında yakın olduğun aile seni yalnız bırakmaz.',
  'This is where Heirloom begins. Continue as one of your children: they inherit the family home, the heirlooms and their share of your money.':
    'Heirloom asıl şimdi başlıyor. Çocuklarından biri olarak devam et: aile evi, yadigârlar ve paradan payı ona kalır.',
  'See the family album': 'Aile albümünü gör',
  'Generation {n}. {Kin} life is now part of the family tree, and your part of what they left behind is yours now.':
    '{n}. kuşak. {Kin} hayatı artık soy ağacında; geride bıraktıklarından sana düşen pay artık senin.',
  "Generation {n}. Your parent's life is now part of the family tree, and everything they left behind is yours.":
    '{n}. kuşak. Annenin ya da babanın hayatı artık soy ağacında; geride bıraktığı her şey artık senin.',
  // systems (round 4): the free street activities group and the dating preference setting
  Street: 'Sokak',
  'Dating preference': 'İlgi duyduğun kişiler',
  'Men and women': 'Kadınlar ve erkekler',
  Women: 'Kadınlar',
  Men: 'Erkekler',
};

Object.assign(TR, TR_DAILY, TR_UI4, TR_CLOUD, TR_CHALLENGE, TR_PLAYDATA, TR_WEB, TR_FAMILY_LOAN, TR_HOUSEHOLDS, TR_ESTATE, TR_MONEY, TR_V21);
const DICTS: Partial<Record<Lang, Record<string, string>>> = { tr: TR };

/** Translate an interface string into the current language, filling {placeholders}. */
export function T(en: string, vars?: Record<string, string | number>): string {
  let out = DICTS[current]?.[en] ?? (current === 'en' ? wordEn(en) : en);
  if (vars) for (const k in vars) out = out.split(`{${k}}`).join(String(vars[k]));
  return out;
}

/** Plural helper: picks the "one" or "many" English key, then translates. */
export const Tn = (n: number, one: string, many: string, vars: Record<string, string | number> = {}) =>
  T(n === 1 ? one : many, { n, ...vars });

/** Content badges are written in English; "Needs Smarts 60+" style badges carry a number. */
export function badgeText(badge: string): string {
  const m = badge.match(/^Needs (Smarts|Looks|Health) (\d+)\+$/);
  if (m) return T(`Needs ${m[1]} {n}+`, { n: m[2] });
  return T(badge);
}

/** Number formatting for counts and scores (dots in Turkish: 12.500). */
export const fmtInt = (n: number) => n.toLocaleString(current === 'tr' ? 'tr-TR' : 'en-US');
