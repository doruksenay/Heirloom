# Paket laboratuvarı (Faz 0)

Base oyun public alpha'da olgunlaşırken ücretli paketler paralel ve izole geliştirilir (Doruk, 2026-12-11).
Tek entegrasyon dalı `content/market-prep` kalır; izolasyonu dal değil, derleme kanalı, klasör sınırı ve testler sağlar.

## Paket durumu

`src/content/pack-status.ts` her ücretli pakete bir durum verir:

| Durum | Anlamı |
|---|---|
| `lab` | Yalnızca dahili geliştirme (lab derlemesi) |
| `beta` | Dahili + davetli test (staging, lab) |
| `live` | Mağazada satılır (app, staging, lab) |

Bir paketin durumunu değiştirmek ürün kararıdır (Doruk): yalnızca kalite kapısını geçen paketler satılır.
Bir paket `live` dışına çıkarsa `bundle.all`, Store metinleri ve RevenueCat ürünleri de güncellenir
(`tests/packs/manifest.test.ts` bunu zorlar).

## Derleme kanalları

| Kanal | Komut | Paketler |
|---|---|---|
| web (public alpha) | `npm run build:web` | Yok, yalnızca base |
| app (mağaza) | `npm run build` | `live` |
| staging (arkadaş linki) | `vite build --mode staging` | `live` + `beta` |
| lab (dahili) | `npm run build:lab` | Hepsi, `lab/` kodu dahil; bütün paketler sahipli açılır |

`vite.config.ts` (`packChannel`) her kanal derlemesinde `./paid-packs` yerine yalnızca o kanalın paketlerini içe alan,
manifestten üretilmiş bir modül verir. Gönderilmeyen paket modül grafiğine hiç girmez. Testler ve geliştirme sunucusu
`src/content/paid-packs.ts` dosyasını olduğu gibi kullanır (bütün paketler). Yeni mekanik kodu
`src/content/<paket>/lab/` altında durur; lab dışındaki kanallarda bulunursa denetim düşer.

## Sınır kuralları

- Engine, base, ui, platform ve ücretsiz paketler hiçbir ücretli paket klasöründen import edemez
  (tek istisna `src/content/paid-packs.ts`).
- Ücretli paketler birbirinden import edemez. Ücretsiz kodun ya da iki paketin ihtiyaç duyduğu durum
  `src/content/shared/` (ya da `base/`, örn. `fame-state.ts`) altında durur. Faz 0'da taşınanlar: Patron şirket durumu
  (`shared/boss-state.ts`), Kampüs bölüm durumu (`shared/campus-state.ts`), aile yayın yardımcıları
  (`shared/family-on-air.ts`). Eski yollar re-export olarak kaldı.
- Başka bir pakete bağlı içerik `enabledPacks` kontrolüyle yazılır ve ek değerdir; tek paket alan oyuncu eksik kalmaz.

## Denetimler (hepsi yerelde; GitHub Actions'ta test yok)

| Denetim | Nerede |
|---|---|
| Kaynak import sınırı | `tests/packs/boundary.test.ts` |
| Derlemenin modül grafiği (yalnızca metin araması değil) | `scripts/pack-graph.ts` (`.pack-graph/<mode>.json`) |
| Paket kapalıyken base birebir aynı | `tests/packs/base-equality*.test.ts` + `base-baseline.json` |
| Tek paketle eksiksiz oynanış (uzman bot, kayıt + yeniden yükleme) | `tests/packs/single-pack.test.ts` |
| Bütün paketler birlikte, üç nesil | `tests/packs/all-packs.test.ts` |
| Kayıt uyumu (bütün paketli gerçek kayıtlar her kanalda açılır) | `tests/packs/save-compat*.test.ts` |
| Manifest, paket listesi ve mağaza kataloğu uyumu | `tests/packs/manifest.test.ts` |

- `npm run check`: her PR'ın kapısı (app, web, staging derlemeleri + grafik denetimleri + bütün testler).
- `npm run check:pack <paket>`: paket işi için ek tur (tsc, pack lab testleri yalnızca o paket için, paketin kendi
  testleri, lab derlemesi + grafik).

## Base eşitlik testi

Yalnızca paket içeriğini değiştiren bir PR `tests/packs/base-baseline.json` dosyasını değiştiremez. Onaylı bir base
değişikliği dosyayı yeniden üretir (`UPDATE_BASELINE=1 npx vitest run tests/packs/base-equality.test.ts`) ve beklenen
farkları PR açıklamasında yazar.

## Kayıt uyumu

Kapalı alfada aktif oyuncular var. Kayıt biçimini değiştiren her iş `src/platform/save-guard.ts` içinde göç ekler ve
`tests/packs/fixtures/` altındaki gerçek kayıtlar açılmaya devam eder. Bu kayıtlar bir testi geçirmek için yeniden
üretilmez.
