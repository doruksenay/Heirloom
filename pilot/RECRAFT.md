# Recraft promptları (V4.1 Vector) · yön: yumuşak vektör, Sims sıcaklığı

Doruk'un seçimi (8 Aralık 2026): Sims'in sıcak, samimi hissi ama **vektör** ve hafif. 3D yok. "Editorial" ifadesi kullanılmıyor, çünkü gerçekçi ve sert gölgeli poster yüzleri üretti. Sims'ten yalnızca genel his alınıyor: karakterleri, plumbob'u ve arayüzü kopyalanmıyor.

**Her çizimde aynı ayarlar**
- Model **Recraft V4.1 Vector**. Çıktı SVG, yalnızca oran seçilir.
- Renk paletine sadece verilen 3–4 HEX'i gir. Diğerleri prompt metninde.
- Obje ve karakterlerde üretimden sonra **Remove background** uygula, sahnelerde uygulama.
- İsteğe bağlı referans: `/mnt/project-files/pilot/recraft-referans/` içindeki mevcut avatar PNG'leri, model **Recraft V4.1** (birleşik), mod **Flexible**. Onaylanan ilk asset'leri (avatar, cep saati, sofra) sonraki üretimlerde referans olarak ekle.
- Ortak dil: yuvarlak oranlar, yumuşak cel shading (malzeme başına 2 ton), önden-üstten sıcak ışık, yüzde sert gölge yok, az ve sade path.

## 1 · Yetişkin avatarı → `adult-avatar.svg` (5. tur)
4. turun sol sonucu temel alındı (yüz tutarlı, temiz). Eksikler: hacim zayıf, gölge tek düz blok, kulak gölgesi tuhaf, göz ve dudak sert.
Model **Recraft V4.1** (birleşik, referanslı) · Oran **1:1** · Background color `#A9CFCB` · Palet `#E2B08C` `#3B2418` `#C77F75` · **Referans: 4. turun sol sonucu, Flexible.**
Not: hacim için yüz ve saçta çok hafif yumuşak gradyana izin verildi; sanat belgesinin "gradyan yok" kuralından bilinçli sapma. Dosya boyutu etkisi küçük.
Onaylanırsa: Recraft'ta bu sonuçtan **custom style** oluştur (1 görsel yeterli), diğer 7 referansı ve tüm avatarları o stille üret.

```text
Semi-realistic stylized vector character portrait for a life-simulation game about families and generations, adult proportions, warm and full of personality. A 28-year-old woman with a knowing half smile, eyes glancing slightly to the side, straight dark brown shoulder-length bob swept to one side, defined but soft eyebrows, a slim nose with a soft rounded tip, plain muted coral crew-neck top. Head slightly turned in a three-quarter view with a small natural tilt. Soft rounded volume like a gently lit stylized game character: the face is shaded with two close skin tones joined by a very subtle smooth gradient, the shadow side of the cheek and jaw rolls off softly instead of a hard-edged block, a soft light tone on the forehead, nose bridge and cheekbone. Eyes: soft dark brown irises with one small highlight, gentle upper lash line, no heavy black outline. Lips: soft rosy-coral with a slightly lighter lower lip, no hard line. Ears: a simple ear with one soft inner shade. Hair: two or three tones with soft smooth transitions and one gentle highlight band. Skin #E2B08C, hair #3B2418, top #C77F75, light from the front left. Cropped like a portrait photo, shoulders cut off by the bottom edge, fits inside a circle. Plain flat soft blue-green background. Clean vector shapes with few paths, no outline, no blush, no texture, no posterized skin patches, no 3D render, no plastic shine, no text.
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

## Avatar raster testi (6. tur) · yumuşak boyalı, yarı 3D, WebP

Doruk: 4–5. tur vektörler "Sims görselleri gibi değil". Düz vektör o yumuşak 3D hacmi veremiyor. Öneri: **avatarlar raster** (küçük WebP), diğer 7 referans vektörde kalır.
**Bilinçli sapma:** sanat belgesinin "glossy 3D yok" ve "SVG tercih" kuralları avatarlar için esnetiliyor. Promptta oyun adı geçmez, Sims görselleri referans verilmez.
**Ayarlar:** Model **Recraft V4.1** (Vector değil) · Oran **1:1** · Background color `#A9CFCB` · Referans görsel yok. İndirince PNG; pilot `pilot/assets/adult-avatar.*.png` ve `.webp` kabul ediyor.
**Onaylanırsa:** avatar oyunda koddan üretilmiyor, görsel kütüphanesinden seçiliyor olur. Hafif kalması için 152×152 WebP (~6–12 KB) ve sınırlı bir set (ör. 2 cinsiyet × 6 yaş × 6 ten × birkaç yüz) planlanmalı; saç rengi ve kıyafet varyasyonu raster'da ayrı görsel demek.

### A · Deniz, 28 · bilmiş yarım gülümseme
Palet `#E2B08C` `#3B2418` `#C77F75`
```text
Stylized semi-realistic digital character portrait for a life-simulation game about families and generations, the look of a friendly modern character-creator game. Soft painted rendering with gentle three-dimensional volume: smooth softly lit skin with subtle warm subsurface glow, soft shadows under the jaw and nose, gently rounded features, slightly enlarged expressive eyes with a clear catchlight, natural soft hair with smooth clumps rather than single strands. Adult proportions, warm and full of personality, every face clearly individual. A 28-year-old woman with a knowing half smile, eyes glancing slightly to the side, straight dark brown shoulder-length bob swept to one side, soft defined eyebrows, a slim nose with a soft rounded tip, plain muted coral crew-neck top. Warm light olive skin #E2B08C, hair #3B2418, top #C77F75. Head and shoulders, head turned in a three-quarter view with a small natural tilt, cropped like a portrait photo with the shoulders cut off by the bottom edge, head and shoulders fitting inside a circle. Soft diffused light from the front left. Plain flat pastel blue-green background. Matte satin skin, not glossy, not plastic, not photorealistic, no blush, no text.
```

### B · Emre, 35 · kahkaha
Palet `#8A5A3C` `#1F1F1F` `#8DA994`
```text
Stylized semi-realistic digital character portrait for a life-simulation game about families and generations, the look of a friendly modern character-creator game. Soft painted rendering with gentle three-dimensional volume: smooth softly lit skin with subtle warm subsurface glow, soft shadows under the jaw and nose, gently rounded features, slightly enlarged expressive eyes with a clear catchlight, natural soft hair with smooth clumps rather than single strands. Adult proportions, warm and full of personality, every face clearly individual. A 35-year-old man with a broad delighted grin showing teeth, head tilted slightly up as if laughing at a joke, short black hair cut close on the sides, short neat beard, strong rounded jaw, wide nose, sage green henley shirt. Deep brown skin #8A5A3C, hair and beard #1F1F1F, shirt #8DA994. Head and shoulders, head turned in a three-quarter view with a small natural tilt, cropped like a portrait photo with the shoulders cut off by the bottom edge, head and shoulders fitting inside a circle. Soft diffused light from the front left. Plain flat pastel blue-green background. Matte satin skin, not glossy, not plastic, not photorealistic, no blush, no text.
```

### C · Ayla, 52 · şüpheci
Palet `#F3CDB0` `#A0652E` `#514464`
```text
Stylized semi-realistic digital character portrait for a life-simulation game about families and generations, the look of a friendly modern character-creator game. Soft painted rendering with gentle three-dimensional volume: smooth softly lit skin with subtle warm subsurface glow, soft shadows under the jaw and nose, gently rounded features, slightly enlarged expressive eyes with a clear catchlight, natural soft hair with smooth clumps rather than single strands. Adult proportions, warm and full of personality, every face clearly individual. A 52-year-old woman with a skeptical expression, one eyebrow raised and lips pressed into a doubtful smirk, auburn hair in a loose low bun with a few soft strands, thin rectangular glasses, faint smile lines, a long straight nose, dusty plum cardigan. Fair skin #F3CDB0, hair #A0652E, cardigan #514464. Head and shoulders, head turned in a three-quarter view with a small natural tilt, cropped like a portrait photo with the shoulders cut off by the bottom edge, head and shoulders fitting inside a circle. Soft diffused light from the front left. Plain flat pastel blue-green background. Matte satin skin, not glossy, not plastic, not photorealistic, no blush, no text.
```

## Heirloom portre stili (7. tur) · raster, Sims referansı yok

6. turda Sims ekran görüntüleri Recraft'a stil referansı verilince sonuç neredeyse oyunun kendi karakter ekranı gibi çıktı ("çok yaklaştık ama biraz eblek"). O yol kopyaya çok yakın, kullanılmaz. Bu tur yumuşak boyalı hacmi korur ama Heirloom'a özgü bir imza tanımlar:
- **Boyalı doku:** guaj/storybook hissi, hafif görünür fırça dokusu (3D render değil).
- **Seçici çizgi:** yalnızca göz kapağı, dudak, burun deliği ve çene kenarında ince sıcak kahve çizgi.
- **Dusk ışığı:** bir yandan sıcak amber-mercan kenar ışığı, gölge tarafında soğuk plum dolgu.
- **Zemin:** düz pastel mavi-yeşil yerine kenarlarda Dusty Plum, başın arkasında hafif mercan parıltısı olan fırçalı akşam zemini.
- **"Eblek"in çözümü:** gözler büyütülmez, belirgin üst göz kapağı ve kıvrımı, hafif düşük kapak, belirli bir yere bakış, asimetrik ifade, kaşlar ve dudak köşeleri hareketli.
**Ayarlar:** Recraft **V4.1** (raster) · 1:1 · **Referans görsel yok** (Sims görsellerini kaldır) · Background color boş bırak (zemin promptta).
**Sonra:** Bu stilde beğendiğin ilk sonucu Recraft'ta **custom style** yap. O görsel senin üretimin, Heirloom'un kendi referansı olur.

### A · Deniz, 28 · bir şeyi hatırlayıp gülümsüyor
Palet `#E2B08C` `#3B2418` `#C77F75` `#514464`
```text
Heirloom portrait style: a hand-painted digital character portrait for a life-simulation game about families and generations, like a warm gouache illustration in a family storybook. Soft painted volume with gentle, visible brush texture on skin, hair and clothes; selective thin warm-brown linework only on the eyelids, lips, nostrils and jaw edge, as if lightly inked before painting. Signature dusk lighting: a warm amber and coral rim light from behind on one side, a cool dusty plum fill on the shadow side, soft and matte, not glossy. Background: a softly brushed dusk backdrop going from deep dusty plum #514464 at the edges to a faint warm coral glow behind the head, no objects. Adult, natural proportions, eyes not enlarged; the face has a clear inner life: defined upper eyelids with a visible crease, lids slightly lowered, eyes focused on something specific, an asymmetric expression with active brows and mouth corners, never a blank stare or a frozen smile. Every face clearly individual. A 28-year-old woman remembering something funny, one corner of her mouth lifting into a private smile, eyes looking down and to the side, straight dark brown shoulder-length hair tucked behind one ear, soft strong eyebrows, a slim nose with a soft tip, a small mole near her jaw, muted coral crew-neck top. Warm olive skin #E2B08C, hair #3B2418, top #C77F75. Head and shoulders, three-quarter view with a small natural head tilt, cropped like a portrait photo, shoulders cut off by the bottom edge, fits inside a circle. No 3D render look, no plastic or glossy skin, no photorealism, no blush, no text.
```

### B · Emre, 35 · arkadaşının şakasına kahkaha
Palet `#8A5A3C` `#1F1F1F` `#8DA994` `#514464`
```text
Heirloom portrait style: a hand-painted digital character portrait for a life-simulation game about families and generations, like a warm gouache illustration in a family storybook. Soft painted volume with gentle, visible brush texture on skin, hair and clothes; selective thin warm-brown linework only on the eyelids, lips, nostrils and jaw edge, as if lightly inked before painting. Signature dusk lighting: a warm amber and coral rim light from behind on one side, a cool dusty plum fill on the shadow side, soft and matte, not glossy. Background: a softly brushed dusk backdrop going from deep dusty plum #514464 at the edges to a faint warm coral glow behind the head, no objects. Adult, natural proportions, eyes not enlarged; the face has a clear inner life: defined upper eyelids with a visible crease, lids slightly lowered, eyes focused on something specific, an asymmetric expression with active brows and mouth corners, never a blank stare or a frozen smile. Every face clearly individual. A 35-year-old man laughing at a friend's joke, eyes creased almost shut, head tilted back slightly, broad open grin, short black hair close on the sides, short neat beard, strong rounded jaw, wide nose, sage green henley shirt. Deep brown skin #8A5A3C, hair and beard #1F1F1F, shirt #8DA994. Head and shoulders, three-quarter view with a small natural head tilt, cropped like a portrait photo, shoulders cut off by the bottom edge, fits inside a circle. No 3D render look, no plastic or glossy skin, no photorealism, no blush, no text.
```

### C · Ayla, 52 · ikna olmamış
Palet `#F3CDB0` `#A0652E` `#514464` `#D5AD75`
```text
Heirloom portrait style: a hand-painted digital character portrait for a life-simulation game about families and generations, like a warm gouache illustration in a family storybook. Soft painted volume with gentle, visible brush texture on skin, hair and clothes; selective thin warm-brown linework only on the eyelids, lips, nostrils and jaw edge, as if lightly inked before painting. Signature dusk lighting: a warm amber and coral rim light from behind on one side, a cool dusty plum fill on the shadow side, soft and matte, not glossy. Background: a softly brushed dusk backdrop going from deep dusty plum #514464 at the edges to a faint warm coral glow behind the head, no objects. Adult, natural proportions, eyes not enlarged; the face has a clear inner life: defined upper eyelids with a visible crease, lids slightly lowered, eyes focused on something specific, an asymmetric expression with active brows and mouth corners, never a blank stare or a frozen smile. Every face clearly individual. A 52-year-old woman who is not convinced, one eyebrow raised, looking over thin rectangular glasses, lips pressed into a doubtful half smirk, auburn hair in a loose low bun with a few soft strands, smile lines and faint crow's feet, a long straight nose, small antique gold earrings, dusty plum cardigan. Fair skin #F3CDB0, hair #A0652E, cardigan #514464. Head and shoulders, three-quarter view with a small natural head tilt, cropped like a portrait photo, shoulders cut off by the bottom edge, fits inside a circle. No 3D render look, no plastic or glossy skin, no photorealism, no blush, no text.
```


## 8. tur · 6. turun yumuşak render'ına dönüş (guaj reddedildi)
Recraft **V4.1** (raster) · 1:1 · Referans görsel yok · Background color boş · Palet `#E2B08C` `#3B2418` `#C77F75` `#514464`
```text
Stylized semi-realistic digital character portrait for a life-simulation game, the look of a friendly modern character-creator game. Soft smooth rendering with gentle three-dimensional volume, matte satin skin, softly rounded features, natural soft hair. A 28-year-old woman with a lively knowing half smile, clearly defined upper eyelids with a visible crease, lids slightly lowered, eyes focused on something just off camera, one eyebrow a little raised. Straight dark brown shoulder-length bob swept to one side, muted coral crew-neck top. Skin #E2B08C, hair #3B2418, top #C77F75. Three-quarter view with a small head tilt, head and shoulders, fits inside a circle. Warm amber-coral rim light from behind on one side, soft dusty plum fill on the shadow side. Background: smooth soft gradient from dusty plum #514464 to a warm coral glow behind the head. No brush texture, no ink lines, no glossy or plastic skin, no photorealism, no blush, no text.
```

## 9. tur · onaylanan yön: 8. turun sağdaki sonucu (yarı gerçekçi, olgun)
Soldaki (kil/animasyon filmi hissi) elendi: iki stil karışırsa aile ağacında tutarlılık bozulur.
**Custom style:** Recraft'ta sağdaki görseli seç → Create style (Recraft V4.1, tek referans) → "Heirloom Portre" adıyla kaydet → bundan sonraki tüm portreleri bu stil seçiliyken üret.
Ayarlar: Recraft **V4.1** (raster) · 1:1 · stil: Heirloom Portre (yoksa referans görsel olarak sağdaki sonuç) · Background color boş.

### Emre, 35 · gülüyor · Palet `#8A5A3C` `#1F1F1F` `#8DA994` `#514464`
```text
Stylized semi-realistic digital character portrait, mature and natural, soft smooth rendering with gentle volume, matte satin skin, subtle skin detail, not cartoon, not clay. A 35-year-old man laughing at a friend's joke, eyes creased with laughter, clearly defined eyelids, broad warm grin, head tilted slightly back. Short black hair close on the sides, short neat beard, strong jaw, wide nose, sage green henley shirt. Skin #8A5A3C, hair and beard #1F1F1F, shirt #8DA994. Three-quarter view, head and shoulders, fits inside a circle. Warm amber-coral rim light from behind on one side, soft dusty plum fill on the shadow side. Background: smooth soft gradient from dusty plum #514464 to a warm coral glow behind the head. No brush texture, no ink lines, no glossy or plastic skin, no photorealism, no text.
```

### Ayla, 52 · ikna olmamış · Palet `#F3CDB0` `#A0652E` `#514464` `#D5AD75`
```text
Stylized semi-realistic digital character portrait, mature and natural, soft smooth rendering with gentle volume, matte satin skin, subtle skin detail, not cartoon, not clay. A 52-year-old woman who is not convinced, one eyebrow raised, looking over thin rectangular glasses with clearly defined lowered eyelids, lips pressed into a doubtful half smirk, smile lines and faint crow's feet. Auburn hair in a loose low bun with a few soft strands, small antique gold earrings, dusty plum cardigan. Skin #F3CDB0, hair #A0652E, cardigan #514464. Three-quarter view, head and shoulders, fits inside a circle. Warm amber-coral rim light from behind on one side, soft dusty plum fill on the shadow side. Background: smooth soft gradient from dusty plum #514464 to a warm coral glow behind the head. No brush texture, no ink lines, no glossy or plastic skin, no photorealism, no text.
```
