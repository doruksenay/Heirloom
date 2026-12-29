import { KEYS } from './config';
import { isNative, platform } from './native';
import { appUserIdOf } from './recovery';

/**
 * Store products and the purchase provider.
 * DevPurchaseProvider unlocks instantly so the whole game can be tested.
 * For release, implement PurchaseProvider with RevenueCat (or StoreKit / Play Billing via Capacitor)
 * and keep the same product ids in App Store Connect and Google Play Console.
 */

export type ProductKind = 'bundle' | 'expansion' | 'theme' | 'premium';

export interface Product {
  id: string; // = entitlement id (RevenueCat entitlement and store product id)
  kind: ProductKind;
  title: string;
  description: string;
  titleTr?: string;
  descriptionTr?: string;
  price: string; // display price; the real one comes from the store at runtime
  mature?: boolean;
  comingSoon?: boolean;
  /** Shown on the store card but never sold: it is part of the free game (the Türkiye pack). */
  free?: boolean;
  /** "What you get" bullets, English and Turkish (same length). */
  includes?: string[];
  includesTr?: string[];
  /** Entitlements this product unlocks besides its own id (the bundle). */
  grants?: string[];
}

export const PACK_IDS = [
  'pack.crime_world',
  'pack.fame',
  'pack.boss',
  'pack.campus',
  'pack.lineage',
  'pack.property',
  'pack.care',
  'pack.homestead',
  'pack.abroad',
  'pack.eras',
] as const;
export const BUNDLE_ID = 'bundle.all';
export const PLUS_ID = 'premium.no_ads';

export const PRODUCTS: Product[] = [
  {
    id: BUNDLE_ID,
    kind: 'bundle',
    title: 'All packs',
    titleTr: 'Tüm paketler',
    description: 'Every expansion in one purchase: Crime World, Fame, Boss, Campus, Lineage, Property, Care, Homestead, Abroad and Eras.',
    descriptionTr: 'Bütün genişlemeler tek seferde: Suç Dünyası, Şöhret, Patron, Kampüs, Soy, Mülk ve Yatırım, Bakım ve Yaşlanma, Köy ve Toprak, Gurbet ve Çağlar.',
    price: '$9.99',
    grants: [...PACK_IDS],
    includes: ['All ten expansions, now and forever', 'Packs you already own still count', 'One purchase, no subscription'],
    includesTr: ['On genişlemenin hepsi, kalıcı olarak', 'Önceden aldığın paketler de geçerli', 'Tek ödeme, abonelik yok'],
  },
  {
    id: 'free.culture_tr', // not a store product: the pack has no entitlement (src/content/culture-tr)
    kind: 'expansion',
    title: 'Türkiye',
    titleTr: 'Türkiye',
    description: 'Exams, military service, bayram visits, weddings with henna nights and life in the neighbourhood. Part of the free game.',
    descriptionTr: 'YKS, askerlik, bayram ziyaretleri, kınalı düğünler ve mahalle hayatı. Ücretsiz oyunun bir parçası.',
    price: '',
    free: true,
    includes: ['University entrance exam and the preference list', 'Military service, bayram, weddings', 'Tea, neighbours and the apartment manager'],
    includesTr: ['YKS ve tercih listesi', 'Askerlik, bayram, düğün', 'Çay, komşular ve apartman yöneticisi'],
  },
  {
    id: 'pack.crime_world',
    kind: 'expansion',
    title: 'Crime World',
    description: 'Shoplifting and pickpocketing are already in the free game. This pack goes further: gangs, heists, big trials and years inside. Every choice has a cost, and your family remembers.',
    titleTr: 'Suç Dünyası',
    descriptionTr: 'Market hırsızlığı ve yankesicilik zaten ücretsiz oyunda var. Bu paket daha ileri gider: çeteler, soygunlar, büyük davalar ve içeride geçen yıllar. Her seçimin bir bedeli var ve ailen unutmuyor.',
    price: '$4.99',
    mature: true,
    includes: ['Gangs, ranks and the underworld', 'Planned heists with a crew', 'Big trials, appeals and long sentences', 'Deep prison life: cellmates, yard politics, parole'],
    includesTr: ['Çeteler, rütbeler ve yeraltı dünyası', 'Ekiple planlanan soygunlar', 'Büyük davalar, temyiz ve uzun cezalar', 'Cezaevinin derinleri: koğuş arkadaşları, havalandırma kuralları, şartlı tahliye'],
  },
  {
    id: 'pack.fame',
    kind: 'expansion',
    title: 'Fame',
    description: 'Busking, videos and a local band are free. This pack takes the following you built further: record deals, tours, acting, awards and scandals.',
    titleTr: 'Şöhret',
    descriptionTr: 'Sokakta çalmak, video çekmek ve mahalle grubu ücretsiz. Bu paket topladığın takipçileri ileri taşır: plak anlaşmaları, turneler, oyunculuk, ödüller ve skandallar.',
    price: '$4.99',
    includes: ['Record deals, albums and world tours', 'Film and TV roles, award nights', 'Scandals, comebacks and famous children'],
    includesTr: ['Plak anlaşmaları, albümler ve dünya turneleri', 'Film ve dizi rolleri, ödül geceleri', 'Skandallar, geri dönüşler ve ünlü çocuklar'],
  },
  {
    id: 'pack.boss',
    kind: 'expansion',
    title: 'Boss',
    description: 'Start a café, a tea brand, a fashion label, a food delivery app, a tech startup or a game studio. Hire, raise money, sell it or take it public, and pass the family business down.',
    titleTr: 'Patron',
    descriptionTr: 'Kafe, çay markası, moda markası, yemek siparişi, teknoloji girişimi ya da oyun stüdyosu kur. Çalışan al, yatırım topla, sat ya da halka aç; aile şirketini çocuğuna bırak.',
    price: '$4.99',
    includes: ['Six kinds of company to build', 'Staff, investors, rivals and a stock listing', 'A family business your heirs inherit'],
    includesTr: ['Kurabileceğin altı tür şirket', 'Çalışanlar, yatırımcılar, rakipler ve borsa', 'Varislerine kalan bir aile şirketi'],
  },
  {
    id: 'pack.campus',
    kind: 'expansion',
    title: 'Campus',
    description: 'University life: pick a major, chase a 4.0, join clubs, land internships, study abroad and go all the way to a PhD.',
    titleTr: 'Kampüs',
    descriptionTr: 'Üniversite hayatı: bölümünü seç, 4,00 ortalamanın peşine düş, kulüplere katıl, staj bul, Erasmus\'a git ve doktoraya kadar uzan.',
    price: '$2.99',
    includes: ['Majors, grades and a GPA to chase', 'Clubs, internships and a year abroad', 'Master\'s and PhD paths'],
    includesTr: ['Bölümler, notlar ve peşine düşülecek bir ortalama', 'Kulüpler, stajlar ve yurt dışında bir yıl', 'Yüksek lisans ve doktora yolları'],
  },
  { id: 'pack.lineage', kind: 'expansion', title: 'Lineage', description: 'The family name as something you keep: a crest, a family seat, a rule for who comes next, an old feud and a letter to those who follow.', titleTr: 'Soy', descriptionTr: 'Aile adını yaşatmak: bir arma, bir aile köşkü, sıradakinin nasıl seçileceğine dair bir kural, eski bir husumet ve ardından gelenlere bir mektup.', price: '$3.99',
    includes: ['A crest, a motto and an old family house to keep up', 'A rule for who comes next, and an old feud to end or keep', 'A family chronicle and a letter to those who follow'],
    includesTr: ['Bir arma, bir aile sloganı ve bakım isteyen eski bir aile evi', 'Sıradakini belirleyen bir kural; bitireceğin ya da sürdüreceğin eski bir husumet', 'Aile günlüğü ve ardından gelenlere bir mektup'] },
  { id: 'pack.property', kind: 'expansion', title: 'Property', description: 'A flat to let, a few shares, a plot of land and the decisions around money that sits still. Rent arrives every year.', titleTr: 'Mülk ve Yatırım', descriptionTr: 'Kiraya verilecek bir daire, birkaç hisse, bir parça arsa ve duran paranın etrafındaki kararlar. Kira her yıl gelir.', price: '$3.99',
    includes: ['Flats and a shop to buy and let, in cash or with a loan', 'Fund shares that can crash, and land that may be rezoned', 'Good tenants, late rent, and an income every year'],
    includesTr: ['Peşin ya da krediyle alıp kiraya vereceğin daireler ve bir dükkân', 'Çakılabilen fon hisseleri ve imara açılabilen bir arsa', 'İyi kiracılar, geciken kiralar ve her yıl gelen bir gelir'] },
  { id: 'pack.care', kind: 'expansion', title: 'Care', description: 'Looking after the people who looked after you, and the slower years of your own body: doctors, routines, good days and quiet ones.', titleTr: 'Bakım ve Yaşlanma', descriptionTr: 'Sana bakanlara bakmak ve kendi bedeninin yavaşlayan yılları: doktorlar, rutinler, iyi günler ve sessiz günler.', price: '$2.99',
    includes: ['An ageing parent: your home, help at theirs or a care home', 'A lasting condition, its medicines and a support group', 'Later years: a walking club, help at home and your own wishes'],
    includesTr: ['Yaşlanan ebeveynin: yanına almak, evde yardım ya da bakımevi', 'Kalıcı bir rahatsızlık, ilaçları ve bir destek grubu', 'İleri yaşlar: yürüyüş grubu, evde yardım ve kendi isteklerin'] },
  { id: 'pack.homestead', kind: 'expansion', title: 'Homestead', description: 'A plot of earth, the seasons, hens, bees and an orchard, and a village that notices everything. The garden pays a harvest every year.', titleTr: 'Köy ve Toprak', descriptionTr: 'Bir parça toprak, mevsimler, tavuklar, arılar, bir meyve bahçesi ve her şeyi fark eden bir köy. Bahçe her yıl hasat verir.', price: '$2.99',
    includes: ['A vegetable plot, hens, a cow, beehives and an orchard', 'Frost, drought and storms, then the harvest and a market stall', 'Village life, and land your heirs can take over'],
    includesTr: ['Sebze bahçesi, tavuklar, bir inek, arı kovanları ve meyve bahçesi', 'Don, kuraklık ve fırtına; ardından hasat ve pazar tezgâhı', 'Köy hayatı ve varislerine kalabilecek bir toprak'] },
  { id: 'pack.abroad', kind: 'expansion', title: 'Abroad', description: 'Family far away, a contract in another country, a language that splits in two and the long way home.', titleTr: 'Gurbet', descriptionTr: 'Uzaktaki aile, başka bir ülkede bir sözleşme, ikiye bölünen bir dil ve eve dönen uzun yol.', price: '$3.99',
    includes: ['A two-year contract abroad, then a choice: stay or go home', 'Family far away: video calls, parcels and summers back home', 'A new language, an accent and citizenship papers'],
    includesTr: ['Yurt dışında iki yıllık bir sözleşme, sonra bir seçim: kal ya da dön', 'Uzaktaki aile: görüntülü aramalar, koliler ve memlekette yazlar', 'Yeni bir dil, bir aksan ve vatandaşlık evrakı'] },
  { id: 'pack.eras', kind: 'expansion', title: 'Eras', description: 'The calendar moves on: the quiet screens, the warm decades, the long mend and the far shore. Each generation meets a different world.', titleTr: 'Çağlar', descriptionTr: 'Takvim ilerler: sessiz ekranlar, sıcak on yıllar, uzun onarım ve uzak kıyı. Her kuşak farklı bir dünyayla karşılaşır.', price: '$2.99',
    includes: ['Four eras, from 2026 to beyond 2090, each with its own events', 'Driverless taxis, a four-day week and the last petrol car', 'A time capsule, the family archive and the founder’s photo'],
    includesTr: ['2026’dan 2090 sonrasına dört çağ, her birinin kendi olayları', 'Sürücüsüz taksiler, dört günlük çalışma haftası ve son benzinli araba', 'Zaman kapsülü, aile arşivi ve kurucunun fotoğrafı'] },
  { id: 'theme.coal', kind: 'theme', title: 'Coal & Gold', description: 'Mine-shaft black with gold seams and ring gauges.', titleTr: 'Kömür & Altın', descriptionTr: 'Maden karası üstüne altın damarlar ve halka göstergeler.', price: '$1.99' },
  { id: 'theme.bloom', kind: 'theme', title: 'Bloom', description: 'Soft pastels and bubbly shapes.', titleTr: 'Çiçek', descriptionTr: 'Yumuşak pastel renkler ve tombul şekiller.', price: '$1.99' },
  {
    id: PLUS_ID,
    kind: 'premium',
    title: 'Heirloom+',
    description: 'More to do every year and more ways to play it. One purchase, forever.',
    titleTr: 'Heirloom+',
    descriptionTr: 'Her yıl daha çok şey yap, daha çok şekilde oyna. Bir kere al, sonsuza kadar senin.',
    price: '$3.99',
    includes: ['3 extra activities every year', 'Both paid themes: Coal & Gold and Bloom', 'A second rewind in every life', 'No ads, ever'],
    includesTr: ['Her yıl 3 ekstra aktivite', 'İki ücretli tema: Kömür & Altın ve Çiçek', 'Her hayatta ikinci bir geri alma', 'Hiç reklam yok'],
  },
];

/** Everything a set of owned ids unlocks: the bundle expands into every pack. Order kept, no duplicates. */
export function expandEntitlements(ids: string[]): string[] {
  const out = new Set(ids);
  for (const id of ids) for (const g of PRODUCTS.find((p) => p.id === id)?.grants ?? []) out.add(g);
  return [...out];
}

/** A price ready to show: the formatted text plus the amount and currency, so sums stay in one currency. */
export interface ShownPrice {
  text: string;
  amount: number;
  currency: string;
  /** True when the store reported it; false for the test build's approximation. */
  fromStore: boolean;
}

/**
 * Test-build prices for Turkish players: the Turkish App Store / Play price points next to each US tier, so a
 * Turkish screenshot does not show dollars. The real stores report their own localized price at runtime.
 */
const TRY_TIERS: Record<string, number> = { '0.99': 39.99, '1.99': 79.99, '2.99': 119.99, '3.99': 159.99, '4.99': 199.99, '9.99': 399.99 };

const usdOf = (price: string) => Number(price.replace(/[^0-9.]/g, '')) || 0;

/** The display price of a product when the store has not reported one (dev provider, offline, not loaded yet). */
export function fallbackPrice(prod: Product, lang: 'en' | 'tr'): ShownPrice | null {
  const usd = usdOf(prod.price);
  if (!usd) return null;
  const tl = lang === 'tr' ? TRY_TIERS[usd.toFixed(2)] : undefined;
  if (tl !== undefined) return { text: formatPrice(tl, 'TRY', 'tr'), amount: tl, currency: 'TRY', fromStore: false };
  return { text: formatPrice(usd, 'USD', lang), amount: usd, currency: 'USD', fromStore: false };
}

/** "₺399,99", "$9.99". */
export function formatPrice(amount: number, currency: string, lang: 'en' | 'tr'): string {
  try {
    return new Intl.NumberFormat(lang === 'tr' ? 'tr-TR' : 'en-US', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/** How a purchase ended. Only 'ok' unlocks anything. */
export type PurchaseResult = 'ok' | 'cancelled' | 'pending' | 'failed' | 'unavailable';

export interface PurchaseProvider {
  /**
   * 'store': real purchases (RevenueCat). 'test': everything unlocks for free; only in dev and test builds, never in a
   * production build. 'off': no store (a production build without keys, or the public web build): nothing is sold.
   */
  readonly kind: 'store' | 'test' | 'off';
  /** Kept for the banner: true only for the free test store. */
  readonly isDev: boolean;
  readonly mark?: string;
  /** `active`: every store entitlement the account owns after the purchase, when the store reported it. */
  purchase(productId: string): Promise<{ result: PurchaseResult; active?: string[] }>;
  /** Asks the store to restore. Every active entitlement, or null when the store could not be reached. */
  restore(): Promise<string[] | null>;
  /** The entitlements the store knows of now, without a sign-in prompt (null when it cannot tell). */
  current(): Promise<string[] | null>;
  /** Calls back whenever the store's view changes (a refund, a revoke, a purchase finished elsewhere). */
  watch(cb: (active: string[]) => void): void;
  /** Localized prices from the store, by product id (empty when unknown). */
  prices(): Promise<Record<string, ShownPrice>>;
  /**
   * Recovery code: signs in as the store customer that code belongs to (RevenueCat logIn) and returns its active
   * entitlements; null when the store could not be reached or there is no store.
   */
  recover(code: string): Promise<string[] | null>;
}

/**
 * Launch P0: the free test store exists only outside production builds. Vite replaces import.meta.env.MODE at build
 * time, so in `vite build` (mode "production") this is the constant false and the test store is dropped from the
 * bundle altogether: a production build cannot unlock anything for free, whatever its keys. scripts/release-guard.mjs
 * checks the built files for TEST_STORE_MARK.
 */
// The public web alpha (mode "web") counts as a release: no test store there either.
export const TEST_STORE_ALLOWED: boolean = import.meta.env.MODE !== 'production' && import.meta.env.MODE !== 'web';
/**
 * Friends' test link (vite build --mode staging, Doruk 2026-12-10): every pack and theme is owned from the first launch,
 * so testers play the whole game without visiting the Store. The internal lab build (--mode lab, pack lab) does the same.
 * A constant false in production and web builds.
 */
export const STAGING_OWNS_ALL: boolean = import.meta.env.MODE === 'staging' || import.meta.env.MODE === 'lab';
/** The entitlements a staging install starts with: the bundle (all packs) and both themes. */
export const STAGING_GRANTS = ['bundle.all', 'theme.coal', 'theme.bloom'];

export const TEST_STORE_MARK = 'heirloom-test-store-unlocks-everything';

const TestPurchaseProvider: PurchaseProvider | null = TEST_STORE_ALLOWED
  ? {
      kind: 'test',
      isDev: true,
      mark: TEST_STORE_MARK, // found by scripts/release-guard.mjs if this ever reaches a production build
      async purchase() {
        return { result: 'ok' }; // test build: everything unlocks for free
      },
      async restore() {
        return null; // nothing to restore from; local unlocks stay as they are
      },
      async current() {
        return null;
      },
      watch() {},
      async prices() {
        return {}; // no store: the screen shows fallbackPrice
      },
      async recover() {
        return null;
      },
    }
  : null;

/** No store at all: nothing can be bought, and nothing that was bought is taken away. */
export const NoStoreProvider: PurchaseProvider = {
  kind: 'off',
  isDev: false,
  async purchase() {
    return { result: 'unavailable' };
  },
  async restore() {
    return null;
  },
  async current() {
    return null;
  },
  watch() {},
  async prices() {
    return {};
  },
  async recover() {
    return null;
  },
};

let configured = false;
let storeUser: string | undefined;
/** The recovery code this install's store customer is known by. Set by the app before the store is first used. */
export function setStoreUser(code: string | undefined): void {
  storeUser = code;
}
async function revenueCat() {
  const { Purchases } = await import('@revenuecat/purchases-capacitor');
  if (!configured) {
    await Purchases.configure({
      apiKey: platform() === 'ios' ? KEYS.revenuecat.ios : KEYS.revenuecat.android,
      appUserID: storeUser ? appUserIdOf(storeUser) : undefined,
    });
    configured = true;
  }
  return Purchases;
}

type CustomerInfoLike = { entitlements: { active: Record<string, unknown> } };
const activeOf = (info: CustomerInfoLike): string[] => Object.keys(info.entitlements.active);

/** Reads a RevenueCat / StoreKit / Play error into a result. Exported for tests. */
export function resultOfError(err: unknown): PurchaseResult {
  const e = (err ?? {}) as { code?: string | number; userCancelled?: boolean; message?: string };
  const code = String(e.code ?? '');
  if (e.userCancelled || code === '1' || /cancel/i.test(code)) return 'cancelled';
  // RevenueCat PURCHASE_NOT_ALLOWED etc. are failures; PAYMENT_PENDING (20) is "Ask to Buy" or a slow card
  if (code === '20' || /pending/i.test(code) || /pending/i.test(e.message ?? '')) return 'pending';
  return 'failed';
}

/** Real store purchases through RevenueCat. Each product id must also exist as a RevenueCat entitlement. */
export const RevenueCatProvider: PurchaseProvider = {
  kind: 'store',
  isDev: false,
  async purchase(productId) {
    try {
      const Purchases = await revenueCat();
      const offerings = await Purchases.getOfferings();
      const pkg = Object.values(offerings.all)
        .flatMap((o) => o.availablePackages)
        .find((p) => p.product.identifier === productId);
      if (!pkg) return { result: 'unavailable' };
      const { customerInfo } = await Purchases.purchasePackage({ aPackage: pkg });
      const active = activeOf(customerInfo);
      // paid, but the store has not granted it yet (a deferred payment): not unlocked, not lost either
      return { result: active.includes(productId) ? 'ok' : 'pending', active };
    } catch (err) {
      return { result: resultOfError(err) };
    }
  },
  async restore() {
    try {
      const Purchases = await revenueCat();
      const { customerInfo } = await Purchases.restorePurchases();
      return activeOf(customerInfo);
    } catch {
      return null; // offline or the store is down: change nothing
    }
  },
  async current() {
    try {
      const Purchases = await revenueCat();
      const { customerInfo } = await Purchases.getCustomerInfo();
      return activeOf(customerInfo);
    } catch {
      return null;
    }
  },
  watch(cb) {
    void revenueCat()
      .then((Purchases) => Purchases.addCustomerInfoUpdateListener((info) => cb(activeOf(info))))
      .catch(() => {
        /* no store on this device: nothing to watch */
      });
  },
  async recover(code) {
    try {
      const Purchases = await revenueCat();
      const { customerInfo } = await Purchases.logIn({ appUserID: appUserIdOf(code) });
      return activeOf(customerInfo);
    } catch {
      return null;
    }
  },
  async prices() {
    try {
      const Purchases = await revenueCat();
      const ids = PRODUCTS.filter((p) => !p.free).map((p) => p.id);
      const { products } = await Purchases.getProducts({ productIdentifiers: ids, type: 'NON_SUBSCRIPTION' as never });
      const out: Record<string, ShownPrice> = {};
      for (const p of products) out[p.identifier] = { text: p.priceString, amount: p.price, currency: p.currencyCode, fromStore: true };
      return out;
    } catch {
      return {};
    }
  },
};

/**
 * Which store a build uses. A phone with a RevenueCat key sells for real. Without a key (or in the browser) only a
 * dev or test build gets the free test store; a production build gets no store. Before, a keyless phone build
 * unlocked every purchase for free (gap doc T1). Pure, for tests.
 */
export function pickStore(o: { native: boolean; hasKey: boolean; testAllowed: boolean }): PurchaseProvider['kind'] {
  if (o.native && o.hasKey) return 'store';
  return o.testAllowed ? 'test' : 'off';
}

const hasStoreKey = () => (platform() === 'ios' ? !!KEYS.revenuecat.ios : !!KEYS.revenuecat.android);
const kind = pickStore({ native: isNative(), hasKey: hasStoreKey(), testAllowed: TEST_STORE_ALLOWED });
export const purchases: PurchaseProvider = kind === 'store' ? RevenueCatProvider : kind === 'test' && TestPurchaseProvider ? TestPurchaseProvider : NoStoreProvider;

/** Every entitlement the store can grant or take back: the products on sale and what the bundle unlocks. */
export const STORE_ENTITLEMENTS: ReadonlySet<string> = new Set(PRODUCTS.filter((p) => !p.free).flatMap((p) => [p.id, ...(p.grants ?? [])]));

/**
 * Makes the profile's store entitlements match what the store says is active now: a refunded or revoked purchase is
 * taken away (before, "restore" only ever added). Entitlements the store does not sell (a cloud gift code, kept in
 * cloud.added) stay. `active` must be the store's complete list; never call this with a partial or failed answer.
 */
export function syncStoreEntitlements(owned: string[], active: string[], keep: string[] = []): string[] {
  const kept = owned.filter((e) => !STORE_ENTITLEMENTS.has(e) || keep.includes(e));
  return expandEntitlements([...kept, ...active.filter((e) => STORE_ENTITLEMENTS.has(e))]);
}
