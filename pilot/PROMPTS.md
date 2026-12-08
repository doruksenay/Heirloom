# Matte Dusk pilotu · altın referans seti için prompt paketi

Kaynak: "Heirloom Dusk 2.0 — Matte Editorial" art direction belgesi (§5 palet, §6 Matte Dusk preset, §11 referans seti, §12 prompt, §13 yasaklar).
Ölçüler ve anchor'lar uygulamadaki gerçek koddan alındı (`src/ui/Avatar.tsx`, `src/ui/art/HeirloomArt.tsx`, `src/ui/screens/Home.tsx` Room, `src/ui/art/RibbonIcon.tsx`, `src/ui/scenes/SceneArt.tsx`).

## Nasıl kullanılır

Recraft kullanıyorsan yapıştırmaya hazır promptlar `RECRAFT.md` içinde.

1. Aşağıdaki **ortak blok**u kopyala, altına tek bir referansın **ASSET** bloğunu ekle, dış araçta üret.
2. Çıktıyı `pilot/assets/<kimlik>.svg` olarak kaydet (birden çok aday: `<kimlik>.a.svg`, `<kimlik>.b.png`).
3. `npm run dev` → `http://localhost:5173/pilot/`. Aday, bugünkü Dusk çiziminin yanında beş temada, gerçek boyut ve yerinde görünür.
4. Önce **yetişkin avatarı, cep saati ve aile sofrası**nı üret: biri karakter, biri obje, biri sahne. Bu üçü aynı dili konuşuyorsa kalan beşini onlara referans vererek üret ("Approved reference assets" satırına dosyaları ekle).

Raster çıktı gelirse viewBox oranında ve en az 3 katı çözünürlükte iste (ör. avatar 228×228, sahne 1080×450). Onaylanan aday sonra SVG olarak elle yeniden çizilir; pilot bunu karar vermek için kullanır, uygulamaya dosya girmez.

## Pilotun gösterdiği palet riski (üretmeden önce bil)

Pilotun "Palet çakışması" bölümü her token'ın tema yüzeyine kontrastını ölçüyor:

- **Midnight `#141238` ve Matte Dusk gölgesi `#29233E`** üç koyu temada (Heirloom Dusk, Evening Album, Coal & Gold) yüzeye karşı 1,04–1,15 kontrasta düşüyor: dış kenarda kullanılırsa obje zemine karışır. Dusty Plum da 1,8 civarında sınırda.
- **Parchment `#F0DDC0`** iki açık temada (Daylight, Bloom) 1,33'e düşüyor; **Antique Gold** 2,1. Cep saati ve madalya açık temada solabilir.
- Bu yüzden ortak bloğa "dış silüet orta değerli bir token'la kapansın" kuralı eklendi. Belgedeki "Edge Harmonizer"ın prompt karşılığı bu.
- Stat barları ve "Yaşlan" butonu canlı kalıyor (`#00E5D1`, `#FF6B8B`, `#7B61FF`, `#FFB347`). Mat asset'in bunların yanında soluk mu yoksa sakin mi durduğunu pilotun avatar bölümündeki Hayat ekranı başlığında gör.

## Ortak blok

```text
Create an original asset for Heirloom: Life Simulator, a premium,
portrait-oriented, text-first mobile dynasty life simulator about one
family's lives across generations, and the heirlooms they pass down.

ART DIRECTION:
Heirloom Dusk 2.0 — Matte Editorial / Warm Memories.
Modern flat editorial vector illustration with nostalgic family-album warmth.
Mature, restrained, subtly organic shapes. Clean readable silhouette.
Think a well-designed printed book illustration, not a mobile game icon.

PALETTE (use only these, plus the protected skin/hair tokens when a person is drawn):
Midnight #141238 · Dusty Plum #514464 · Muted Coral #C77F75 · Antique Gold #D5AD75
Sage #8DA994 · Rosewood #925D63 · Walnut #74544A · Parchment #F0DDC0
Matte Dusk preset: shadow #29233E · mid #8275AB · main #C77F75 · light #D5AD75
Protected skin tokens: #F3CDB0 #E2B08C #D9A27E #B57A55 #8A5A3C #5E3B27
Protected hair tokens: #2B1B12 #3B2418 #6B4423 #A0652E #D8B56A #1F1F1F, greys #C9C4CC #EDEAEE

LIGHT AND SHAPE:
- One light source, top-left. Shadows fall bottom-right in the Dusty Plum / #29233E family.
- At most 3 tones per material (base, shadow, optional highlight). Flat fills, no soft airbrush.
- The outer silhouette must close with a mid-value tone (Rosewood, Walnut, Dusty Plum or Muted Coral),
  never with Midnight/#29233E alone (vanishes on dark backgrounds) and never with Parchment alone
  (vanishes on cream backgrounds). The asset is shown on both dark navy and warm cream.
- No outline, or a single consistent outline in Walnut #74544A; pick one and keep it for the whole set.
- Rounded but not bubbly corners; slightly organic, hand-cut edges rather than perfect geometry.

RULES:
- No text, letters, numbers, labels, watermarks or UI.
- Transparent background for isolated objects.
- Readable at the smallest listed display size.
- Avoid: glow around objects, glossy 3D, plastic highlights, a different gradient on every surface,
  sparkles, stars, particles, emoji styling, photorealism, children's-game cuteness, random perspective.
- Do not recolor skin or hair to match the palette.
- Provide an SVG with a viewBox exactly as specified, few paths, no embedded raster, no filters or masks.
```

## 1 · Yetişkin avatarı → `adult-avatar.svg`

```text
ASSET:
- Subject: head-and-shoulders portrait of a 28-year-old woman, calm, slight smile,
  dark brown shoulder-length hair, plain crew-neck top in Muted Coral. Facing the viewer.
- Category / detail level: L2 Collection (character).
- Canvas / viewBox: 0 0 76 76, shown cropped to a circle of radius 38 centered at (38, 38).
- Perspective and anchor: head center at (38, 34), chin near y 50, shoulders run off the bottom edge.
  Keep hair and ears inside the circle. Transparent background (the app paints the circle).
- Display sizes: 44, 58 and 76 px. Eyes, brows and mouth must still read at 44 px.
- Emotional preset: Matte Dusk.
- Skin: #E2B08C. Hair: #3B2418.
- Note: this is a style target. The game builds faces from parts (6 skin, 6 hair, 6 age stages),
  so keep features simple shapes that could later become layers: face, ears, hair back, hair front,
  brows, eyes, mouth, top.
```

## 2 · Yaşlı avatarı → `elder-avatar.svg`

```text
ASSET:
- Subject: head-and-shoulders portrait of a 79-year-old man, kind tired eyes, light forehead lines,
  receding grey hair, short grey beard, round thin glasses, cardigan in Rosewood over a Parchment collar.
- Category / detail level: L2 Collection (character).
- Canvas / viewBox: 0 0 76 76, circle crop radius 38. Head center at (38, 35).
- Same face proportions, line logic and shading as the approved adult avatar (attach it).
- Display sizes: 44, 58 and 76 px.
- Emotional preset: Matte Dusk.
- Skin: #D9A27E. Hair and beard: #C9C4CC.
```

## 3 · Cep saati (yadigâr) → `pocket-watch.svg`

```text
ASSET:
- Subject: an old family pocket watch, open hinged lid, cream dial with simple tick marks (no numerals),
  short chain curling to the side. Worn antique metal, one small dent of character.
- Category / detail level: L2 Collection (heirloom).
- Canvas / viewBox: 0 0 96 96. Object centered with ~10 units margin, slight 3/4 view,
  soft contact shadow ellipse at y ≈ 84.
- Display sizes: 56, 64 and 96 px.
- Materials: antique metal = Antique Gold #D5AD75 base, Walnut #74544A shadow, Parchment highlight.
  Dial = Parchment. Hands = Midnight.
- Emotional preset: Antique Archive allowed for the dial wear; base stays Matte Dusk.
```

> Not: oyundaki "clock" yadigârı bugün bir **şömine saati** olarak çizilmiş, ama kod ve metinler ona "cep saati" diyor (Hayat ekranındaki geri alma butonu). Pilot ikisini yan yana koyuyor; cep saatine geçilecekse bu karar diğer 15 yadigârın çizimini etkilemez.

## 4 · Kanepe → `sofa.svg`

```text
ASSET:
- Subject: a modest three-seat family sofa, slightly worn fabric, two cushions, short wooden legs.
  Front elevation (straight-on, flat), like a stage set, matching a flat side-on room drawing.
- Category / detail level: L2 Collection (furniture).
- Canvas / viewBox: 0 0 120 64. Legs touch the bottom edge; bottom-center (60, 64) is the anchor
  that sits on the room's floor line.
- Display sizes: inside a 440×260 room (about 108 units wide), and as a 44 px list icon.
- Materials: fabric = Muted Coral base, Rosewood shadow; legs and frame = Walnut.
- Emotional preset: Matte Dusk.
- The room has three furniture sets (Ottoman, Scandinavian, Retro); this is the neutral base shape
  the three sets will recolor and re-pattern later.
```

## 5 · Kedi → `cat.svg`

```text
ASSET:
- Subject: a ginger house cat lying down in a loaf pose, side view, head turned slightly to the viewer,
  tail curled along the body. Calm, a little smug. Not a cartoon mascot.
- Category / detail level: L2 Collection (pet).
- Canvas / viewBox: 0 0 40 32. Side view facing right. Paws on the bottom edge;
  bottom-center (20, 32) is the anchor on the room floor.
- Display sizes: about 36 units wide in the 440×260 room, and a 34 px list icon.
- Fur: ginger as Muted Coral base, Rosewood shadow, Antique Gold belly. Eyes: small Midnight shapes. The game recolors fur per pet name, so keep fur to 2 tones.
- Emotional preset: Matte Dusk.
```

## 6 · Başarı madalyası → `medal.svg`

```text
ASSET:
- Subject: an achievement rosette medal: scalloped round medal with two short ribbon tails below.
  Leave the center 20×20 area as a plain flat disc: a symbol is drawn there by the game.
- Category / detail level: L2 Collection (badge).
- Canvas / viewBox: 0 0 48 48. Medal center (24, 20), overall diameter ≈ 38 including scallops,
  tails reach y 47.
- Display sizes: 40, 44 and 56 px.
- Materials: medal = Antique Gold base, Walnut shadow; tails = Muted Coral and Rosewood.
- The game has 6 badge families (family, work, wealth, life, fame, shade) that will each get
  their own color pair; this reference sets shape, edge and shading only.
- Emotional preset: Matte Dusk.
```

## 7 · Aile sofrası sahnesi → `family-dinner.svg`

```text
ASSET:
- Subject: a multi-generation family around a long dinner table at a holiday meal, seen from a slight
  high angle across the table. Grandparents, parents, two children. Faceless or minimal faces,
  readable gestures (passing a dish, a child reaching). Tea glasses, a big shared dish, a lamp overhead.
  Evening outside the window.
- Category / detail level: L3 Story (event scene banner).
- Canvas / viewBox: 0 0 360 150. Shown at card width (~342 px) with rounded corners and "slice" cropping:
  keep the focal point and all faces inside the central 300×120 safe area.
- Foreground / midground / background separation; one focal point (the shared dish under the lamp);
  calm negative space at the top for breathing room.
- Light: the overhead lamp is the single warm light; the rest falls into Dusty Plum.
- Emotional preset: Matte Dusk (Golden Hour allowed for the lamp light only).
- Culturally neutral enough for 12 countries; a Turkish bayram reading should feel natural.
```

## 8 · Hastane sahnesi → `hospital.svg`

```text
ASSET:
- Subject: a quiet hospital room: a bed with folded blanket, a window with evening light, a bedside
  table with a glass of water and a small plant, an IV stand. One seated visitor seen from behind,
  holding the patient's hand. Not dramatic, not clinical-scary: it must fit both a check-up and
  a serious diagnosis.
- Category / detail level: L3 Story (event scene banner).
- Canvas / viewBox: 0 0 360 150, same safe area as the family dinner scene (central 300×120).
- Same figure style, light logic and depth layering as the approved family dinner scene (attach it).
- Light: window light top-left; cool Dusty Plum and Sage room, warm Antique Gold only in the window.
- Emotional preset: Matte Dusk, leaning to Moonlit Ink in the shadows.
- No red crosses, no medical symbols with text, no blood.
```

## Değerlendirme (her aday için)

- Kontak sayfasında sekizi aynı dili konuşuyor mu?
- 44/56 px'te silüet okunuyor mu, beş temada kaybolan kenar var mı?
- Canlı stat renkleri ve "Yaşlan" butonu yanında asset soluk mu, sakin mi?
- Path sayısı makul mü, gradyan/filter/mask yok mu?
- Yetişkin uygulamasına mı benziyor, çocuk oyununa mı, jenerik AI parlaklığına mı?
