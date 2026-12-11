# Meslek görselleri (Career Visual Expansion)

Sanat yönü kilitli: onaylı yadigâr/mobilya assetleriyle aynı "Soft Heritage" işleme. Yeni stil aranmaz.

## Teknik standart (mevcut yadigâr hattına uyarlandı)
| | Brief önerisi | Uygulanan |
|---|---|---|
| Kaynak | 512×512, kayıpsız | `<id>-master.png` 512×512 RGBA (proje dosyaları `items/meslekler/.../master/`) |
| Runtime | WebP | `src/ui/art/careers/<jobId>.webp` ve `src/ui/art/career-families/<aile>.webp`, 192×192, q82, ≤16 KB |
| Kenar boşluğu | %8–12 | %8 (yadigârlarla aynı); ince/yayvan silüet %40 görsel ağırlığa kadar büyütülür, en az %6 boşluk |
| Gösterim | 32/48/64/96 | Oyunda 40 px (iş ilanı) ve 52 px (Hayat ekranı); 192 px 3x ekranda 64 px'e kadar keskin |

Neden 192 runtime: oyundaki en büyük kullanım 52 px × 3x = 156 px. 512'yi runtime'a koymak listeyi ~3 kat ağırlaştırır.

## Hat
1. `nano_banana_2p1` image_edit, referans: onaylı masa saati + alet çantası (Recraft URL'leri `items/meslekler/pilot/kaynak/URLS.md`), prompt şablonu brief §4 + "plain flat light grey background, no floor, no cast shadow". 7 kr.
2. Recraft `remove_background` (1 kr).
3. `python3 scripts/careers/export.py in.webp master/ out/ <ad>` → master + runtime.
4. `python3 scripts/careers/check.py out/*.webp` → otomatik kontrol tablosu (boyut, köşe şeffaflığı, kenar payı, görsel ağırlık, gri saçak, kalıntı, tema kontrastı, 32 px silüet). Kalan varsa görsel gösterilmez.
5. `python3 scripts/careers/sheets.py` → Golden Sheet + okunabilirlik sayfası.
6. Gerçek ekran: `npx vite-node scripts/careers/shot-state.ts <jobId> tr [board] > state.json`, sonra `node scripts/careers/shots.cjs <out> <stateDir> <jobId...>` (dev sunucusu :5173, 342 px, 3x).

## Eşleme
`src/ui/art/careerArt.ts`: tek merkezi eşleme. Sıra: mesleğin kendi görseli → aile görseli → `generic.webp` → SVG çanta.
Meslek ID'leri değişmez; `tests/career-art.test.ts` 119 mesleğin her birinin tek bir ailede olduğunu ve dosyaların standarda uyduğunu denetler.
Üretim matrisi: `scripts/careers/matrix.csv`.

## Semantik eşleme (2026-12-11)
Yeni görsel üretmeden, aile görseli yanlış şey söyleyen meslekler `JOB_PICTURE_ALIAS` (src/ui/art/careerArt.ts) ile
başka bir mesleğin ya da ailenin görselini kullanır (ör. hava trafik kontrolörü → pilot). Sıra: kendi → alias →
alt aile → aile → genel → SVG. Test: alias yalnız gerçek, kendi görseli olmayan mesleklere ve var olan görsele gider.
İş ilanı kartında görsel 48 px, 40 px'lik sabit sütunda -4 px taşarak durur; kart yüksekliği değişmez (liste 9.977 px).
