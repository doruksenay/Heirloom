# Recraft promptları (V4.1 Vector) · yön: yumuşak vektör, Sims sıcaklığı

Doruk'un seçimi (8 Aralık 2026): Sims'in sıcak, samimi hissi ama **vektör** ve hafif. 3D yok. "Editorial" ifadesi kullanılmıyor, çünkü gerçekçi ve sert gölgeli poster yüzleri üretti. Sims'ten yalnızca genel his alınıyor: karakterleri, plumbob'u ve arayüzü kopyalanmıyor.

**Her çizimde aynı ayarlar**
- Model **Recraft V4.1 Vector**. Çıktı SVG, yalnızca oran seçilir.
- Renk paletine sadece verilen 3–4 HEX'i gir. Diğerleri prompt metninde.
- Obje ve karakterlerde üretimden sonra **Remove background** uygula, sahnelerde uygulama.
- İsteğe bağlı referans: `/mnt/project-files/pilot/recraft-referans/` içindeki mevcut avatar PNG'leri, model **Recraft V4.1** (birleşik), mod **Flexible**. Onaylanan ilk asset'leri (avatar, cep saati, sofra) sonraki üretimlerde referans olarak ekle.
- Ortak dil: yuvarlak oranlar, yumuşak cel shading (malzeme başına 2 ton), önden-üstten sıcak ışık, yüzde sert gölge yok, az ve sade path.

## 1 · Yetişkin avatarı → `adult-avatar.svg` (4. tur: Sims portrelerinden alınan his, vektörde)
Doruk'un beğendiği yön: yarı gerçekçi yetişkin oranlar, her yüz farklı, 3/4 açı ve hafif baş eğimi, kişilik taşıyan ifade, yumuşak 2–3 ton gölge, düz pastel mavi-yeşil zemin, allık yok.
Sims ekran görüntüleri Recraft'a **referans verilmez**: sonuç EA'nın görünümüne fazla yaklaşır. Özellikler kelimeyle tarif edildi.
Model **Recraft V4.1 Vector** · Oran **1:1** · Arka plan rengi `#A9CFCB` (Recraft'ın background color ayarı; oyunda zemin kaldırılır) · Referans görsel yok.
Üç prompt aynı stilde, yüz ve ifade farklı: çeşitlilik testi.

### A · Deniz, 28
Palet `#E2B08C` `#3B2418` `#C77F75`
```text
Semi-realistic stylized vector character portrait for a life-simulation game about families and generations, adult proportions, warm and full of personality, every face clearly individual. A 28-year-old woman with a knowing half smile, eyes glancing slightly to the side, straight dark brown shoulder-length hair swept to one side, defined eyebrows, a slim nose with a soft tip, plain muted coral crew-neck top. Skin #E2B08C, hair #3B2418, top #C77F75. Soft shading with two or three smooth tones per material, warm light from the front left, no hard shadow lines across the face, no blush. Clean flat vector shapes with few simple paths, no outline. Head and shoulders, head slightly turned in a three-quarter view with a small natural tilt, cropped like a portrait photo with the shoulders cut off by the bottom edge, head and shoulders fitting inside a circle. Plain flat soft blue-green background. No 3D render, no plastic shine, no gradients, no texture, no text.
```

### B · Emre, 35
Palet `#8A5A3C` `#1F1F1F` `#8DA994`
```text
Semi-realistic stylized vector character portrait for a life-simulation game about families and generations, adult proportions, warm and full of personality, every face clearly individual. A 35-year-old man with a broad delighted grin showing teeth, head tilted slightly up as if laughing at a joke, short black hair cut close on the sides, short neat beard, strong rounded jaw, wide nose, sage green henley shirt. Skin #8A5A3C, hair and beard #1F1F1F, shirt #8DA994. Soft shading with two or three smooth tones per material, warm light from the front left, no hard shadow lines across the face, no blush. Clean flat vector shapes with few simple paths, no outline. Head and shoulders, head slightly turned in a three-quarter view with a small natural tilt, cropped like a portrait photo with the shoulders cut off by the bottom edge, head and shoulders fitting inside a circle. Plain flat soft blue-green background. No 3D render, no plastic shine, no gradients, no texture, no text.
```

### C · Ayla, 52
Palet `#F3CDB0` `#A0652E` `#514464`
```text
Semi-realistic stylized vector character portrait for a life-simulation game about families and generations, adult proportions, warm and full of personality, every face clearly individual. A 52-year-old woman with a skeptical expression, one eyebrow raised and lips pressed into a doubtful smirk, auburn hair in a loose low bun with a few soft strands, thin rectangular glasses, faint smile lines, a long straight nose, dusty plum cardigan. Skin #F3CDB0, hair #A0652E, cardigan #514464. Soft shading with two or three smooth tones per material, warm light from the front left, no hard shadow lines across the face, no blush. Clean flat vector shapes with few simple paths, no outline. Head and shoulders, head slightly turned in a three-quarter view with a small natural tilt, cropped like a portrait photo with the shoulders cut off by the bottom edge, head and shoulders fitting inside a circle. Plain flat soft blue-green background. No 3D render, no plastic shine, no gradients, no texture, no text.
```

## 2 · Cep saati → `pocket-watch.svg`
Oran **1:1** · Palet `#D5AD75` `#74544A` `#F0DDC0` `#141238`
```text
Soft stylized vector illustration of a cherished old family pocket watch for a cozy life-simulation game about families and generations, warm and inviting. Chunky rounded proportions, open hinged lid, cream dial with a few simple tick marks and no numerals, two dark hands, short rounded chain curling to one side, one small dent of character. Slight three-quarter view, centered with generous margin, small soft shadow underneath. Antique gold #D5AD75 metal with walnut #74544A shading, parchment #F0DDC0 dial and highlights, midnight #141238 hands. Gentle cel shading with two soft tones per material, warm light from the front top. Few simple shapes and clean paths, readable at 56 pixels. Plain empty background. No realism, no metallic shine streaks, no gradients, no glow, no outline, no texture, no text.
```

## 3 · Aile sofrası → `family-dinner.svg`
Oran **2:1** (uygulamada 2,4:1'e kırpılır, önemli her şey ortada kalsın) · Palet `#514464` `#D5AD75` `#C77F75` `#8DA994`
```text
Soft stylized vector scene for a cozy life-simulation game about families and generations, warm, lively and heartfelt. A multi-generation family around a long dinner table at a holiday evening meal, seen from a slight high angle: grandparents, parents and two children with rounded proportions, friendly simple faces and happy readable gestures, someone passing a big shared dish, a child reaching for bread, small tea glasses, a warm overhead lamp, an evening window behind. Clear foreground, middle and background, one focal point on the shared dish under the lamp, all people inside the central area with calm space at the top and bottom edges. Warm lamp light in antique gold #D5AD75 and muted coral #C77F75, room in dusty plum #514464 with sage #8DA994 accents, walnut #74544A table, parchment #F0DDC0 tablecloth. Gentle cel shading with two soft tones per material, no hard shadows on faces. Few simple shapes and clean paths. No realism, no gradients, no glow halos, no outline, no texture, no text.
```

## 4 · Yaşlı avatarı → `elder-avatar.svg`
Oran **1:1** · Palet `#925D63` `#D9A27E` `#C9C4CC` `#F0DDC0` · Onaylanan yetişkin avatarını referans ekle.
```text
Soft stylized vector character portrait for a cozy life-simulation game about families and generations, warm and approachable, same style as the matching adult portrait. Head and shoulders of a 79-year-old grandfather facing the viewer, kind twinkling eyes with a small highlight, warm gentle smile, a few soft smile lines, rounded nose, receding grey hair, short neat grey beard, thin round glasses, rosewood cardigan over a parchment collar. Gentle cel shading with two soft tones per material, warm light from the front top, no hard shadow lines across the face. Skin #D9A27E, hair and beard #C9C4CC, cardigan #925D63, collar #F0DDC0, small shadows #514464. Few simple shapes and clean paths, readable at 44 pixels. Centered, shoulders cut off by the bottom edge, fits inside a circle. Plain empty background. No realism, no harsh contrast, no gradients, no outline, no texture, no text.
```

## 5 · Kanepe → `sofa.svg`
Oran **2:1** · Palet `#C77F75` `#925D63` `#74544A`
```text
Soft stylized vector illustration of a comfy three-seat family sofa for a cozy life-simulation game, warm and inviting, the kind you sink into. Straight-on front view, plump rounded cushions and arms, a slightly lived-in look, short rounded wooden legs standing on an invisible floor line at the bottom of the image, sofa centered and filling most of the width. Muted coral #C77F75 fabric with rosewood #925D63 shading, walnut #74544A legs. Gentle cel shading with two soft tones per material, warm light from the front top. Few simple shapes and clean paths, readable at 44 pixels. Plain empty background. No floor, no room, no realism, no gradients, no outline, no texture, no text.
```

## 6 · Kedi → `cat.svg`
Oran **5:4** · Palet `#C77F75` `#925D63` `#D5AD75` `#141238`
```text
Soft stylized vector illustration of a ginger house cat for a cozy life-simulation game, warm and charming with a little personality, not a cartoon mascot. Lying in a round loaf pose, side view facing right, head turned slightly to the viewer with content half-closed eyes, tail curled along the body, paws resting on an invisible floor line at the bottom of the image. Fur in muted coral #C77F75 with rosewood #925D63 shading and an antique gold #D5AD75 belly, small midnight #141238 eyes. Gentle cel shading with two soft fur tones, warm light from the front top. Few simple shapes and clean paths, readable at 34 pixels. Plain empty background. No realism, no fur texture, no gradients, no outline, no text.
```

## 7 · Başarı madalyası → `medal.svg`
Oran **1:1** · Palet `#D5AD75` `#74544A` `#C77F75` `#925D63`
```text
Soft stylized vector illustration of an achievement rosette medal for a cozy life-simulation game, warm and rewarding. A chunky round medal with a soft scalloped edge in the upper part of the image and two short rounded ribbon tails hanging below. The center is a plain empty flat disc with no symbol, a symbol will be added later. Front view, centered. Antique gold #D5AD75 medal with walnut #74544A shading, ribbon tails in muted coral #C77F75 and rosewood #925D63. Gentle cel shading with two soft tones per material, warm light from the front top. Few simple shapes and clean paths, readable at 40 pixels. Plain empty background. No shine streaks, no glow, no sparkles, no stars, no gradients, no outline, no text or numbers.
```

## 8 · Hastane sahnesi → `hospital.svg`
Oran **2:1** (sofra gibi kırpılır) · Palet `#514464` `#8DA994` `#D5AD75` `#F0DDC0` · Onaylanan sofra sahnesini referans ekle.
```text
Soft stylized vector scene for a cozy life-simulation game about families and generations, quiet, tender and reassuring, same character style as the matching family dinner scene. A calm hospital room in the evening: a bed with a folded blanket, a window with soft warm evening light, a bedside table with a glass of water and a small plant, an IV stand. A patient resting in bed and one visitor sitting beside them holding their hand, rounded proportions and friendly simple faces. Not dramatic and not scary, it must suit both a routine check-up and a serious diagnosis. Clear foreground, middle and background, one focal point on the joined hands, everything important inside the central area. Room in dusty plum #514464 and sage #8DA994, antique gold #D5AD75 window light, parchment #F0DDC0 sheets. Gentle cel shading with two soft tones per material, no hard shadows on faces. Few simple shapes and clean paths. No red crosses, no medical symbols, no blood, no realism, no gradients, no outline, no texture, no text.
```
