# Heirloom Character System V2: teknik mimari (ilk teslim)

Tarih: 17 Aralık 2026 · Dal: `feat/character-system-v2` (main `80c86b5` üzerinden) · Merge yok · Recraft kredisi: 0

Bu belge teknik mimariyi, önerilen JSON şemalarını, asset ihtiyaçlarını, çakışabilecek dosyaları ve uyumluluk planını
bir arada verir. Sanat yönü, asset üretimi, yaşlanma görselleri ve bağımsız kalite kontrolü GPT'nin sorumluluğundadır.
Bu dalda gösterilen hiçbir V2 görseli oyuna girmez. Bütün V2 parçaları `placeholder` durumundaki mühendislik
taslaklarıdır ve bilerek düz gri geometri olarak çizilmiştir.

---

## 1. Durum özeti

| İş | Sonuç |
|---|---|
| Hata 1: 0→1 yaşta yüz değişimi | Yeniden üretildi: 3.000 TR başlangıcında 2.081 (GPT 2.055). Düzeltildi: **0**. |
| Hata 2 (yeni bulundu): varis kartı / torun yüzü | 12 hanedanda 7 kişi devirde yüz değiştiriyordu, bir varis de dahil. Düzeltildi: **0**. |
| Hata 3 (yeni bulundu): biten hayatın albüm görünüşü | `closeLife` portre, görünüş ve katmanları atıyordu. Artık taşıyor. |
| 1. Kalıcı DNA ve ebeveyn kalıtımı | `src/engine/character/`, 16/16 test |
| 2. Modüler portre oluşturucu ve laboratuvar | `src/ui/character/`, `charlab/`, 14/14 test |
| 3. Godot ortak karakter verisi ve iskelet | `godot/character/`, Godot 4.8 headless 382/382, vitest 7/7 |
| 4. Regresyon testleri ve asset doğrulama | V1 koruma 25/25, V2 regresyon 17/17, doğrulayıcı 14/14 |
| Rastgelelik akışı | Değişmedi. Yüz alanları dışında kayıtlar bayt bayt aynı (kanıt §10). |
| Mevcut 60 kimlik / 360 portre | Hiçbiri silinmedi ya da değişmedi. V1 hâlâ canlı görünüş. |

## 2. Bulunan ve düzeltilen hatalar

**Hata 1.** `newGame` hiçbir yüzü kaydetmiyordu. İlk ekran yüzleri `portraitOf` ile o anda hesaplıyordu. İlk `ageUp`
ise önce büyükleri, sonra ebeveynlerin görünüşünü miras alan oyuncuyu kaydediyordu ve maliyet farklı çıkınca başka bir
yüz seçiliyordu. Düzeltme: `newGame`, `ageUp`, `doActivity` ve `interact` bitmeden `keepPortraits` çağırıyor. Sonuç
3.000 başlangıçta 0 değişim (`tests/portrait-first-year.test.ts`, `scripts/character/repro-first-year.ts`).

**Hata 2.** Yalnızca varis kartlarında, torch varisleri listesinde ya da torun ekranında görünen kişiler kayda
geçmiyordu. `continueAsChild` sonra onlara başka bir yüz verebiliyordu (seed 49: kartta `hasan-001`, oyuncu olunca
`murat-001`). Düzeltme: `keepPortraits` artık oyuncunun çocuklarının ve kardeşlerinin çocuklarını da kaydediyor.

**Hata 3.** `closeLife` biten hayatı `s.people`'a yazarken `portrait`, `look` ve `presentation` alanlarını
kopyalamıyordu. Albüm o kişiyi farklı giydirebiliyordu ve V2 kaydı varisin bakış açısından yeniden türetiliyordu.
Düzeltme: dört alan da (`character` dahil) taşınıyor.

## 3. Mimari

```
                 GameState (save)                                   Görsel taraf (oyun RNG'sine dokunmaz)
 ┌──────────────────────────────────────────┐
 │ Person.portrait / look / presentation /  │  V1: canlı görünüş, değişmez
 │ skin                                      │──► rasterPoolResolver ──► Avatar.tsx (60 kimlik, 360 webp)
 │ Person.character  (V2, isteğe bağlı)      │
 │   dna · lineage · aging · body · marks ·  │
 │   preferences · wardrobe · parts(pins)    │──► lookAt(character, age) ──► CharacterAt (tek üretici)
 └──────────────────────────────────────────┘                                │
        ▲ keepPortrait → keepCharacter (CHARACTER_V2_DATA.on)               ├─► src/ui/character  resolveParts/pinParts → renderPlan → canvas
        │ (ilk kez görüldüğünde bir kez yazılır, sonra asla)                 └─► godot-export.ts → heirloom.chargodot/1.0 → godot/character (iskelet, blend shape, materyal)
```

- **Tek kapı:** Görsel taraf DNA'yı hiç okumaz, yalnızca `lookAt(c, age)` sonucunu (`CharacterAt`) okur. 2D ve 3D aynı
  veriden beslenir.
- **Kayıt anı:** Kayıt `keepPortrait` içinde, V1 yüzü kaydedildiği anda bir kez yazılır (`keepCharacter`). Kayıtlı
  bir kayıt hiçbir koşulda yeniden hesaplanmaz.
- **Anahtar:** `CHARACTER_V2_DATA.on` şu an **kapalı**. Oyunda V2 verisi yazılmıyor. Testler ve laboratuvar açıyor.
  Görsel standart kesinleşince önce yalnızca veri açılacak (§9).

### Dosyalar

| Katman | Dosya | Görev |
|---|---|---|
| Sözleşme | `src/engine/character/schema.ts` | Sürümlü tipler: `CharacterV2`, `CharacterAt`, `PartManifest`, `PART_SLOTS` |
| Genler | `genes.ts` | Gen seçenekleri, baskınlık sırası, karışım. Listelere yalnızca sona ekleme yapılabilir. |
| DNA | `dna.ts` | `founderDna`, `inheritDna`, `express`, `toAppearance`, `conditionDna` |
| Soy | `lineage.ts` | `birthParentsOf`, `raisedByOf`: biyolojik ve sosyal ebeveyn ayrımı |
| Yaşlanma | `aging.ts` | `agingOf`, `lookAt` (`CharacterAt`'in tek üreticisi), `preferenceAt` |
| Vücut | `body.ts` | `bodyOf`, `heightAt` (büyüme eğrisi, 70 sonrası hafif kısalma) |
| Kayıt | `keep.ts` | `visualSeed`, `characterOf` (saf), `keepCharacter` (bir kez yazar), `CHARACTER_V2_DATA` |
| Godot | `godot-export.ts` | `exportForGodot(s, ids?)` → `heirloom.chargodot/1.0` |
| 2D | `src/ui/character/{manifest,resolve,render}.ts` | Manifest doğrulama, parça sabitleme, çizim planı, canvas |
| Taslak | `src/ui/character/placeholder/` | Gri `PLACEHOLDER` parçalar (çalışma anında üretilir, dosya yok) |
| Lab | `charlab/` | Yalnızca geliştirme sayfası: aile ağacı, yaşlanma şeridi, katalog +1 testi |
| Godot | `godot/character/` | `character_data.gd`, `character_rig.gd`, örnekler, headless self-test |
| Araçlar | `scripts/character/` | Hata tekrarı, fixture üretimi, parça doğrulayıcı, Godot dışa aktarımı, `check.sh` |

## 4. Ayrı veri alanları

Kullanıcı kuralı: kalıtsal özellikler, yaşlanma, kişisel tercihler, vücut gelişimi ve kıyafetler ayrı alanlarda tutulur.

| Alan | Kim yazar | Ne zaman değişir | Örnek |
|---|---|---|---|
| `dna` | Yalnız kalıtım (`inheritDna` / `founderDna`) | Hiç | `eyeColor: [0,1]` (kahve × ela taşıyıcı) |
| `lineage` | `keepCharacter` (ilk kayıt) | Hiç | `birth: [known p1, known p2]`, `raisedBy`, `origin` |
| `aging` | DNA'dan (`agingOf`) | Hiç (yaşa bakış `lookAt` ile) | `greyFrom: 34, greyFull: 56, linesFrom: 40` |
| `body` | DNA'dan `adultHeightCm`/`frame`; oyun `fitness` | Yalnız `fitness` (oyun) | `adultHeightCm: 167, frame: 0.75` |
| `marks` | Kişinin kendi (ben V1'den, yara oyundan) | Sona ekleme | `{type:'scar', at:'browR', from:23}` |
| `preferences` | Kişi / oyun (berber, boya, gözlük) | Sona ekleme, `from` yaşıyla | `hairStyle: [{value:'hair.shoulder', from:13}]` |
| `wardrobe` | Oyun (dönem, meslek, servet) | Oyun | `{style:'casual', palette:9}` |
| `parts` | Çözümleyici (`pinParts`) | Bir anahtar bir kez yazılır | `{"eyes": {part:'eyes.almond.01', catalog:1}}` |

## 5. Determinizm ve rastgelelik

- Hiçbir V2 değeri oyunun RNG'sinden gelmez. Tek kaynak `visualSeed = portraitSalt + person.id`. Bu değer ilk kayıtta
  sabitlenir, sonra hep kayıttan okunur.
- `portraitSalt`, RNG durumundan RNG ilerletilmeden bir kez alınır. Uygulama bunu hep ilk ekranda alıyordu. Artık
  `newGame` sonunda alınıyor, yani aynı an.
- Kanıt (§10): V2 verisi açıkken her adımda bütün kişiler kaydedildiğinde de, kapalıyken de kayıt yüz alanları dışında
  bayt bayt aynı (`character-v1-guard`, `character-v2-regression`, `character-dna`).

## 6. Kalıtım ve aile durumları

**Kural (oyun kuralı, gerçek genetik değil):** Her gen için iki alel var. Çocuk her ebeveynden bir alel alır; hangisi
olduğunu `hash(seed + gen)` belirler. Bilinmeyen bir ebeveynin aleli ülkeye göre ağırlıklı kurucu havuzundan gelir
(Türkiye ten tonu 1–3, `skin.ts` RANGE ile aynı).

**Baskınlık** (en baskın önce): göz kahve > ela > gri > mavi · saç rengi siyah > kahve > sarı > kızıl · saç dokusu
kıvırcık-sık > kıvırcık > dalgalı > düz · yüz kare > yuvarlak > oval > uzun · çil baskın. Ten, boy, yapı ve üç yaşlanma
geni karışır; ten yarımda çifte yuvarlanır, yani ne açık ne koyu taraf kazanır.

**V1 görünüşün efendisidir:** Ekrandaki V1 ten ya da görünüş ile DNA'nın ifadesi çelişirse `conditionDna` en az aleli
değiştirerek DNA'yı ekrana uydurur. Bu yalnızca ten, yüz, yapı, saç rengi, saç dokusu, göz rengi ve çil için olur.
Böylece hiçbir V2 kaydı gösterilmiş bir yüzle çelişmez.

| Durum | `lineage.birth` | `raisedBy` | DNA kaynağı | Test |
|---|---|---|---|---|
| Biyolojik çocuk | oyuncu + `coParentId` | — | iki ebeveyn | dna, v2-regression |
| Kardeş | oyuncunun anne-babası | — | aynı iki ebeveyn (kardeşler benzer ama kopya değil) | dna (benzerlik ölçümü) |
| Torun / yeğen | `childIds` taşıyan ebeveyn (+ bilinmeyen) | — | bir bilinen + kurucu (`half-known`) | v2-regression |
| Evlat edinme | **bilinmeyen × 2** | evlat edinen(ler) `adoptive` | kurucu (evlat edinenlerden asla) | dna, v2-regression |
| Üvey ebeveyn | etkilemez | `step` | asla kaynak değil | dna |
| Bilinmeyen ebeveyn (kurucu, eş, arkadaş) | `unknown` | — | `founder` | dna |
| Varis devri | **değişmez** (ilk kayıtta sabit) | — | — | dna, godot, v2-regression (bayt bayt) |
| Eski kayıt | V1'den türetilir | — | `derived-v1` | v1-guard, v2-regression |

Önemli: V1 `skin.ts parentsOf` **o anki oyuncunun bakış açısına** göre çalışır. V2 soyu ilk kayıtta sabitlenir ve bir
daha türetilmez, bu yüzden varis devri kimsenin DNA'sını değiştiremez.

## 7. Sürümlü sözleşmeler

GPT'nin ortak asset standardı bu üç kimlikle karşılaştırılmalı. İsteğe bağlı alan eklemek MINOR artırır, anlam
değiştirmek MAJOR. Okuyucular bilinmeyen MAJOR'u reddeder, bilinmeyen alanları yok sayar.

| Kimlik | İçerik | Kaynak |
|---|---|---|
| `heirloom.character/1.0` | Kayıttaki karakter (`Person.character`) ve `CharacterAt` | `src/engine/character/schema.ts` |
| `heirloom.charparts/1.0` | 2D parça manifesti (GPT'nin assetleri buraya girer) | `schema.ts`, `src/ui/character/manifest.ts` |
| `heirloom.chargodot/1.0` | Godot'ya giden kişi ve aile verisi | `src/engine/character/godot-export.ts`, `godot/character/README.md` |

### 7.1 `heirloom.character/1.0`: önerilen JSON Schema

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "heirloom.character/1.0",
  "type": "object",
  "required": ["schema", "visualSeed", "gender", "dna", "lineage", "aging", "body", "marks", "preferences", "wardrobe", "parts"],
  "properties": {
    "schema": { "const": "heirloom.character/1.0" },
    "visualSeed": { "type": "string" },
    "gender": { "enum": ["female", "male"] },
    "dna": {
      "type": "object",
      "description": "Her gen iki alel: genes.ts GENES[gen].options içinde indeks. Listelere yalnız sona ekleme yapılır.",
      "required": ["skin","faceShape","jaw","eyeShape","eyeColor","brow","nose","mouth","ears","hairColor","hairTexture","height","frame","freckles","greyOnset","hairLoss","lines"],
      "additionalProperties": { "type": "array", "items": { "type": "integer", "minimum": 0 }, "minItems": 2, "maxItems": 2 }
    },
    "lineage": {
      "type": "object",
      "required": ["birth", "origin"],
      "properties": {
        "birth": { "type": "array", "minItems": 2, "maxItems": 2, "items": { "oneOf": [
          { "type": "object", "required": ["kind","personId"], "properties": { "kind": { "const": "known" }, "personId": { "type": "string" } } },
          { "type": "object", "required": ["kind"], "properties": { "kind": { "const": "unknown" } } } ] } },
        "raisedBy": { "type": "array", "items": { "type": "object", "required": ["personId","role"],
          "properties": { "personId": { "type": "string" }, "role": { "enum": ["adoptive","step","guardian","grandparent"] } } } },
        "origin": { "enum": ["inherited","half-known","founder","derived-v1"] }
      }
    },
    "aging": { "type": "object", "required": ["greyFrom","greyFull","linesFrom"],
      "properties": { "greyFrom": { "type": "number" }, "greyFull": { "type": "number" }, "hairLossFrom": { "type": "number" }, "linesFrom": { "type": "number" } } },
    "body": { "type": "object", "required": ["adultHeightCm","frame"],
      "properties": { "adultHeightCm": { "type": "number" }, "frame": { "type": "number", "minimum": 0, "maximum": 1 }, "fitness": { "type": "number", "minimum": 0, "maximum": 1 } } },
    "marks": { "type": "array", "items": { "type": "object", "required": ["type","at","from"],
      "properties": { "type": { "enum": ["mole","scar","birthmark","dimple"] }, "at": { "type": "string" }, "from": { "type": "number" } } } },
    "preferences": { "type": "object", "description": "Her alan [{value, from}] listesi; yaşa göre en son geçerli olan uygulanır.",
      "properties": {
        "hairStyle": { "$ref": "#/$defs/prefList" }, "hairDye": { "$ref": "#/$defs/prefList" }, "glasses": { "$ref": "#/$defs/prefList" },
        "facialHair": { "$ref": "#/$defs/prefList" }, "makeup": { "$ref": "#/$defs/prefList" }, "headwear": { "$ref": "#/$defs/prefList" } } },
    "wardrobe": { "type": "object", "required": ["style","palette"],
      "properties": { "style": { "enum": ["casual","smart","work","sport","traditional","baby"] }, "palette": { "type": "integer", "minimum": 0 } } },
    "parts": { "type": "object", "description": "Anahtar biçimi slot[@stage][#value]; bir kez yazılır.",
      "additionalProperties": { "type": "object", "required": ["part","catalog"],
        "properties": { "part": { "type": "string" }, "catalog": { "type": "integer", "minimum": 1 } } } }
  },
  "$defs": { "prefList": { "type": "array", "items": { "type": "object", "required": ["value","from"], "properties": { "from": { "type": "number" } } } } }
}
```

Gerçek oyundan örnek (TR, seed 4242, oyuncu 30 yaşında; V1 yüzü `nermin-001`, ten 3):

```json
{"schema":"heirloom.character/1.0","visualSeed":"fm0jlp:p0","gender":"female",
 "dna":{"skin":[3,3],"faceShape":[1,3],"jaw":[0,1],"eyeShape":[3,1],"eyeColor":[0,1],"brow":[1,3],"nose":[2,1],"mouth":[1,2],
        "ears":[0,0],"hairColor":[0,0],"hairTexture":[3,3],"height":[3,6],"frame":[3,3],"freckles":[1,1],"greyOnset":[1,2],"hairLoss":[4,1],"lines":[0,0]},
 "lineage":{"birth":[{"kind":"known","personId":"p1"},{"kind":"known","personId":"p2"}],"origin":"inherited"},
 "aging":{"greyFrom":34,"greyFull":56,"linesFrom":40},"body":{"adultHeightCm":167,"frame":0.75},"marks":[],
 "preferences":{"hairStyle":[{"value":"hair.baby","from":0},{"value":"hair.child.long","from":3},{"value":"hair.shoulder","from":13}],
   "hairDye":[{"value":"none","from":0}],"glasses":[{"value":null,"from":0}],"facialHair":[{"value":"none","from":0}],
   "makeup":[{"value":"none","from":0}],"headwear":[{"value":"none","from":0}]},
 "wardrobe":{"style":"baby","palette":9},"parts":{}}
```

Aynı kişi için `lookAt(c, 30)` (`CharacterAt`) şunu verir: `stage: adult`, ten 3, yuvarlak yüz, badem göz, kahve göz,
siyah düz saç `hair.shoulder`, kır 0, boy 167 cm, yapı 0.75, `wardrobe: casual/9`. Bu, V1'deki `look` ve `skin`
değerleriyle birebir aynıdır.

### 7.2 `heirloom.charparts/1.0`: parça manifesti

```json
{
  "schema": "heirloom.charparts/1.0",
  "catalog": 2,
  "canvas": { "width": 512, "height": 512, "anchors": ["eyeL","eyeR","browL","browR","nose","mouth","chin","earL","earR","crown","neck", "..."] },
  "parts": [
    { "id": "eyes.almond.01", "slot": "eyes", "catalog": 1,
      "fits": { "eyeShape": ["almond"], "gender": ["female","male"] },
      "stages": ["baby","child","teen","adult","middle","old"],
      "files": { "adult": "eyes/eyes.almond.01-adult.webp" },
      "tint": ["skin","iris"], "status": "review",
      "godot": { "blendShape": "eye_almond" } }
  ]
}
```

Kurallar (doğrulayıcı `scripts/character/validate-parts.ts` uygular):
- Kimlikler `<slot>.<ad>.<nn>` biçimindedir, tekildir ve **asla yeniden kullanılmaz ya da silinmez**. Bunu
  `src/ui/character/catalog.lock.json` izler; `--lock` yalnızca her şey geçtiyse yazar.
- Yeni parça yalnızca yeni bir katalog numarasıyla eklenir. Katalog numaraları sıralıdır ve manifestin `catalog`
  değeri en yükseğe eşittir.
- `fits` değerleri seçenek **adlarıdır** (`genes.ts`), indeks değildir. Yaşlanma genleri `fits` içinde kullanılamaz.
- Görsel boyutu `canvas` ile aynıdır, alfa kanalı vardır ve içerik dışı şeffaftır (köşeler temiz, en az %5 boş, en
  fazla %1 görünmez sis). Tint maskeleri `<dosya>.<kanal>.webp` adıyla ve aynı boyutta gelir.
- Boyut bütçesi: dosya başına 96 KB, toplam 12 MB (ayarlanabilir).
- Durum `placeholder | review | approved | retired`. `placeholder` oyunda hiç gösterilmez. `retired` yeni seçilmez ama
  eski sabitlemeler çözülmeye devam eder.

**Yeni asset mevcut yüzü değiştirmez.** Bunu iki mekanizma sağlar:
1. Sabitleme: bir slot için seçilen parça bir kez `c.parts` alanına yazılır ve bir daha seçilmez.
2. Katalog tavanı: bir karakter, ilk sabitlemesindeki katalog numarasından yeni parçaları hiç görmez. Bu, henüz
   sabitlenmemiş ileriki yaş slotları için de geçerlidir.

Seçim, `visualSeed|slot|partId` üzerinden rendezvous hash ile yapılır; parça listesinin sırası sonucu etkilemez.
Kanıt: katalog +1 eklenince 2.000 gerçek karakterde 0 sabitleme ve 0 plan değişti, ileriki yaşlar dahil (`character-parts`
1.000 karakter, `character-v2-regression` 2.000 karakter).

### 7.3 `heirloom.chargodot/1.0`: Godot dışa aktarımı

Kişi başına şunlar gider: `id`, `name`, `born`, `age`, `alive`, `stage`, `gender`, `heightCm`, `build`, `colors`
(Avatar'ın 6 SKIN tonu, gösterilen saç, kaş, iris, dudak), `hair` (`style`, `styleBasic`, `texture`, `dyed`, `grey`,
`loss`), `face` (gen seçenekleri, `lines`), `facialHair`, `glasses`, `makeup`, `headwear`, `wardrobe` (renkler salon
örneklerinin paletinden), `marks`, `skeleton` (`rootScale`, `hipsHeight`, `segments`, 17 kemik için yerel ölçek),
`blendShapes` (37 ad: `face_*`, `jaw_*`, `eye_*`, `brow_*`, `nose_*`, `mouth_*`, `ears_*`, `age_baby/lines/sag`,
`body_heavy/slim`, `hair_loss`), `slots` ve `family`. Ayrıntılı tablolar `godot/character/README.md` içinde.

Yaşa göre oranlar değişir: bebekte baş boyun 0.25'i ve bacak 0.36'sı, yetişkinde baş 0.14 ve bacak 0.51.
Rig, prototipin ifade şekillerine (`smile`, `down`, `blink`) hiç yazmaz.

## 8. Asset ihtiyaçları (GPT için)

### 2D (512×512 tam tuval katmanları, her evre için ayrı, evre başına çapalar)

| Slot | Varyant (genlerden) | Evre | Tint |
|---|---|---|---|
| head | yüz 4 × çene 3 = 12 | 6 | ten |
| eyes | göz şekli 5 | 6 | ten (kapak) + iris (maske) |
| brows | 4 | 6 | saç |
| nose | 5 | 6 | ten |
| mouth | 4 | 6 | — |
| ears | 3 | 6 | ten |
| hairBack / hairFront | doku 4 × stil ailesi (bebek, çocuk, 6 kadın, 5 erkek) | 6 | saç, `grey` ile kırlaşır |
| body | yapı 3 × cinsiyet 2 | 6 | ten |
| outfit | casual, smart, work, sport, traditional + bebek | bebek / çocuk–yaşlı | kumaş (10 palet) |
| neck | 1 | 6 | ten |
| facialHair | stubble, moustache, beard | genç–yaşlı | saç |
| glasses | round, rect | 6 | çerçeve (4) |
| headwear | headscarf, cap, wrap | 6 | kumaş |
| lines | 1 (opaklık = `lines`) | genç–yaşlı | — |
| marks | çil + ben, yara, doğum lekesi, gamze damgaları | 6 | — |
| back | 1 | 6 | — |

Kaba sayım: yüz parçaları yaklaşık 33 varyant × 6 evre ≈ 200 katman, saç yaklaşık 100+ katman, giyim ve aksesuar
yaklaşık 60 katman. Toplu üretim, görsel standart kesinleşmeden **başlamayacak**.

### 3D (Godot)
- Her yaş için tek bir yetişkin şablon gerekir. Şu anki `Can.glb` çocuk şablonu, çocuk oranlarını iki kez uygular.
- Yüzeyler rol adıyla adlandırılmalı (11 rol, README'de).
- Baş mesh'inde yüz ve yaş blend shape'leri, vücut mesh'inde `body_*` şekilleri olmalı.
- Saç, sakal, gözlük, başlık ve kıyafet ayrı varyant mesh'leri olmalı (`glasses_round`, `facial_hair_beard` gibi).
- `person.gd`: boy `heightCm`'den, kalça `hipsHeight` ile, IK uzunlukları segment çarpanlarıyla. Prototip
  değiştirilmedi; uyum yalnızca `/tmp` üzerindeki bir kopyada denendi: 17/17 kemik, 9 yüzey renklendi.

## 9. Uyumluluk ve geçiş planı

1. **Şimdi (bu dal):** V1 tek görünüştür. `Person.character` isteğe bağlıdır ve anahtar kapalıdır. Eski kayıtlar
   olduğu gibi yüklenir. Yeni alanlar yazılmaz ve kayıt boyutu değişmez.
2. **Veri açılışı (GPT standardı + Doruk onayı):** `CHARACTER_V2_DATA.on = true` olur. Yeni kişiler ilk kayıtta V2
   alır. Eski kayıttaki kişiler ilk kayıtta V1'den türetilir (`derived-v1`); ifade V1 ten ve görünüşe birebir eşittir.
   Görünüş hâlâ V1'dir.
3. **Görsel geçiş (ayrı onay):** `PortraitResolver` arayüzüne bir `modularResolver` takılır. Avatar aynı kapıdan
   geçer. Onaylı parça katalogu 1 ile başlar. Geri dönüş tek satırdır, çünkü V1 alanları hiç silinmez.
4. **Asla:** mevcut 60 kimlik ve 360 portre silinmez, kayıtlı bir V1 ya da V2 alanı yeniden hesaplanmaz, gen
   seçenek listesi yeniden sıralanmaz.

Bilinen sınırlar: Bir evlat edinenin hayatı bittikten sonra anahtar açılırsa o çocuk biyolojik okunur, çünkü
`adopted:` bayrağı biten oyuncuyla gider. Yarım kardeşler ayrıca tanınmaz. Soy ilk kayıtta sabit olduğu için sonradan
gelen üvey ebeveyn `raisedBy`'a eklenmez. Bunlar 1.1'de çözülebilir (§12).

## 10. Testler ve kanıtlar

| Takım | Sonuç | Kanıtladığı |
|---|---|---|
| `portrait-first-year` | 2/2 | 3.000 TR başlangıcı 0→1: 0 değişim; 40 hayat boyunca görülen yüz hiç değişmez |
| `character-v1-guard` | 25/25 | 60 kimlik / 360 görsel duruyor; 5 eski kayıt fixture'ı 5 yıl daha oynanınca V1 alanları değişmiyor; 6 ülke × 2 cinsiyet × 3 nesil yüz değişmezliği; Hata 2 artık geçiyor; RNG koruması |
| `character-v2-regression` | 17/17 | Katalog +1 ile 0 değişim (2.000); eski kayıttan V1 ile eşit türetim; V2 açık ya da kapalı kayıt bayt bayt aynı; devirde kayıtlar aynı; soy kuralları |
| `character-dna` | 16/16 | Belirlenimcilik, alel kaynağı, kardeş benzerliği, evlat edinme, üvey, varis devri, V1 eşitliği, yaşlanma, boy |
| `character-parts` | 14/14 | Sabitleme, katalog tavanı, retired, placeholder dışlama, çizim sırası, tam kapsam, oyun → lab import yasağı |
| `character-godot-export` | 7/7 | Şema, belirlenimcilik, devirde aynı değerler, her evre |
| `character-asset-validate` | 14/14 | Doğrulayıcı iyi ve kötü fixture'larda |
| Godot 4.8 headless self-test | 382/382 | Sürüm kapısı, kemik / blend shape / renk değerleri, boy ±2 cm, bebek baş oranı |
| Taban eşitliği (yüzsüz) | 16/16 aynı | main'de yalnız salt zamanlaması değiştirildiğinde yüz alanları dışındaki hash'ler bu dalla aynı (`scripts/character/baseline-faceless.ts`) |

Yeniden üretilen referanslar: `tests/packs/base-baseline.json` ve `tests/households.test.ts PRE_HOUSEHOLD_HASHES`.
Sebep yalnızca yüz alanları ve salt zamanlamasıdır; yüzsüz hash'ler aynı kalır. `tests/family-referral.test.ts`
fixture'ı, kurulumdan sonra salt'ı yeniden alır.

Hepsini çalıştırmak için: `bash scripts/character/check.sh`. Parça doğrulama için:
`bash scripts/character/check.sh parts <manifest.json> [--lock] [--strict]`.

## 11. Çakışabilecek dosyalar (diğer ajanlar / ekonomi işi)

| Dosya | Bu daldaki değişiklik | Risk |
|---|---|---|
| `src/engine/game.ts` | `newGame` sonu `keepPortraits`; `ageUp` → `ageUpYear` sarmalayıcı; `doActivity` → `doActivityOnce` sarmalayıcı; `closeLife` portre / görünüş / katman / karakter taşıyor; `continueAsChild` karakter kopyası | **Yüksek**: ekonomi ve pilot dalları bu fonksiyonlara dokunuyor. Sarmalayıcılar gövdeye dokunmadığı için rebase kolay. |
| `src/engine/interactions.ts` | `interact` → `interactOnce` sarmalayıcı + import | Orta |
| `src/engine/portraits.ts` | `keepPortraits` torun / yeğen döngüsü; `keepPortrait` sonu `keepCharacter` (anahtarlı) | Düşük (yalnız portre işi) |
| `src/engine/types.ts` | `Person.character?` (tek satır) | Düşük |
| `tests/packs/base-baseline.json`, `tests/households.test.ts` | Hash'ler yeniden üretildi | **Yüksek**: base'e dokunan her dal bunları yeniden üretmek zorunda kalır. Merge sırasında yeniden üretilmeli. |
| `tests/family-referral.test.ts` | Fixture'da `delete s.portraitSalt` | Düşük |
| Godot prototip dalları (`prototype/*`, yerel) | Dokunulmadı; eklenti `godot/character/` içinde ayrı | Yok. `person.gd` entegrasyonu ayrı bir iş. |

## 12. Açık kararlar ve önerilen 1.1 şema eklemeleri

Önerilenler (hepsi isteğe bağlı alan, yani MINOR):
- Evre başına çapa koordinatları (`canvas.anchorPoints[stage]`).
- `fits` için `glasses`, `wardrobe` ve `build` anahtarları.
- Açık maske yolları (`masks: {hair: '...'}`).
- `PartAsset.godot.material` ve `variant`.
- `CharacterV2.catalog`: kayıt anında katalog tavanını sabitler.
- `CharacterAt.fitness` ve `dyed`.
- Ben, yara ve makyaj damgaları için parça modeli.
- Örtülü saç kuralları: başörtüsü ve sarık iki saç katmanını, şapka ön saçı gizler.
- `lineage.raisedBy` için sona ekleme izni (sonradan gelen üvey ebeveyn).
- Evlat edinme bayrağını kişiye taşımak (`Person.adoptedBy`).

Doruk ve GPT'nin vereceği kararlar:
1. GPT'nin ortak asset standardı bu üç sözleşmeyle karşılaştırılacak ve 1.1 alanları birlikte kesinleşecek.
2. Doğrulayıcıdaki zorunlu slot listesi (şu an 17 slotun hepsi) onaylanacak.
3. Veri açılışı (§9 adım 2) ne zaman yapılacak.
