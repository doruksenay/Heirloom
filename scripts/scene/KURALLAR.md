# Soft Heritage: golden reference set ve üretim kuralları (P0, 2026-12-09)
Brief: Doruk'un "Eşya Sanat Yönü ve Üretim Brief'i" (B silüeti + A malzemesi; C yalnızca UI'da halo).
Golden: clock, teaset (yadigar, hafif 3/4 üstten) · sofa_velvet-on (mobilya, düz önden) · lamp_mosaic (asılı, önden).
Alternatif: sofa_velvet-envanter (3/4) — Doruk seçerse envanterde kullanılır; şu an oyunda önden olan kullanılıyor.

## Üretim hattı (adet başı ~8 kredi)
1. nano_banana_2p1 image_edit, 3 görüntü: [1] aynı kategoriden onaylı golden asset (silüet/oran), [2] gerekirse malzeme referansı, [3] stil ref emre-32 (portre ışığı). 7 kr.
   Prompt şablonu: brief bölüm 7 + "plain flat light grey background, no floor, no cast shadow, no halo, no text".
   Mobilya: "STRAIGHT FRONT VIEW ... flat frontal elevation, camera centered and level" (tek seferde tutmazsa ikinci çağrı: "Rotate ... DIRECTLY IN FRONT").
2. Recraft remove_background (1 kr). Yerel gri anahtarlama gölge bırakıyor, kullanma.
3. scripts: export.py → <id>.webp (192 kare, nesne %84, ortalı) + <id>-oda.webp (kırpılmış, max 288).
4. URL'leri items/pilot/kaynak/URLS.md'ye yaz (sandbox yükleme yapamıyor, URL yoksa yeniden düzenleme yok).

## Anchor
- Yer mobilyası: alt-orta, odanın zemin çizgisi y=176 (Home.tsx Room, viewBox 440x260). Kanepe genişliği 114.
- Asılı: üst-orta, tavandan SVG zincir, resim y=12'den başlar.
- Oda düz önden çizilmiş SVG; boyalı mobilya bu odada kolaj gibi durmuyor ama oda yeniden boyanmadı (kapsam dışı).

## Ölçülen boyutlar (WebP q82)
Envanter 192px: 8.5–12 KB. Oda: 12–16 KB. 16 yadigar + 50 mobilya tahmini ≈ 1.3 MB.

## GOLDEN SCENE (2026-12-09, Doruk onayı: "stil arayışı kapandı")
Referans: GOLDEN-SCENE-salon.png · kod: itemlab/scene.html (dal feat/item-art-p0) · kaynaklar: items/sahne/.
Bundan sonra her mobilya, mekân ve evcil hayvan bu sahneye uymak zorunda.
- Kamera: düz önden (frontal elevation), zemin çok hafif üstten; duvarlarda kaçış noktası yok.
- Ölçek: 1 cm = 1,76 px (1024 genişlikte). Kanepe 210 cm, vazo ~60 cm boy, avize ~80 cm, halı 300 cm.
- Zemin çizgisi y=458; duvara dayalı eşyalar alt-orta anchor ile y≈484; halı y≈562.
- Işık: sol üstten amber-mercan kenar ışığı, mürdüm-kahve gölge. Avize duvara hafif amber/mercan ışık (kodla radial).
- Temas gölgeleri kodla (bulanık koyu mürdüm elips, opaklık 0,45–0,55); asset içinde gölge yok.
- Üretim girdisi: [1] salon-bos arka plan (kamera), [2] aynı kategoriden golden obje, [3] emre-32 (ışık).

## Üretim kuralı: Envanter asset'i ≠ Sahne asset'i (Doruk, 2026-12-09)
- Aynı eşya envanterde koleksiyonluk bir nesnedir (tek başına, okunaklı poz). Ev sahnesinde ise fiziksel dünyanın parçasıdır.
- Sahnenin kamerasına, perspektifine ve destek yüzeyine uyan asset doğrudan kullanılır. Uymayana ayrı bir sahne varyantı üretilir (<id>-sahne). Envanter görseli değişmez.
- Örnek: yadigâr çay takımı. Envanterde yakın ve üstten görünür. Sahnede tepsili, asimetrik dizilmiş, sehpanın ince üst yüzeyine uygun alçak kamerayla çizilir (items/heirlooms/sahne/teaset_scene).
- Kalan mobilyalar ve masa üstü eşyalarda bu kontrol, üretimden önce sahne prototipinde yapılır.
- Masa üstü eşyalar destek yüzeyinin üst şeridine oturur. Her birinin temas gölgesi, sol üst ışığa göre sağ alta kısa ve basık düşer.
- Kanepe başına dekor profili tutulur: minder üstü ve ön yüz oranı, ayak noktaları, uyumlu yastık. Uymayan dekor zorla eklenmez.

## Oda kompozisyonu ve perspektif kuralları (yatak odası P0 rev2'den, 2026-12-09)
"Yatağı düzeltmek yatak odasını düzeltmek değildir." Her oda TEK sanal kameradan görülen fiziksel bir mekândır.
1. **Önce kamera referansı:** Odanın tüm eşyaları önce tek bir görüntüde, tek kamerayla birlikte boyanır (kamera-incil, 7 cr). Yerleşim, oranlar ve bakış açısı buradan alınır.
2. **Oda kabuğu aynı kameradan:** Boş oda, kamera-incilinden eşyalar silinerek üretilir. Böylece ufuk, kaçış noktası ve zemin aynı olur. Salonun kabuğu başka odaya taşınmaz.
3. **Sahne varyantları aynı kameradan:** Odaya giren her eşya kamera-incilinden "aynı açıyla, tek başına" çıkarılır (`<id>-sahne`). Envanter görseli değişmez.
4. **Kodda tek projeksiyon:** `CAM {horizon, vpX, backY, s0, D}` ve `proj(X, Z)`. Eşya ekrana piksel olarak değil, zemin koordinatıyla (X cm yanal, Z cm arka duvardan) konur. Ekran konumu ve ölçek aynı formülden gelir; eşya başına elle ölçek yok.
5. **Zemin eşyaları gerçek perspektifte:** Halı üstten düz doku olarak üretilir, kod onu zemin düzlemine çarpıtır. Şeritler kaçış noktasına koşar.
6. **Temas:** Her eşyanın alt-orta noktası zemindeki temas noktasıdır. Gölge elipsi o derinliğin basıklığıyla (`squash(Z)`) çizilir. Çizim sırası Z'ye göredir.
7. **Gruplar fiziksel ilişkiyle:** Komodin başlığın kenarına değer ve üstü yatak yüksekliğindedir. Masa pencereye bağlıdır. Evcil hayvan yatağı korunaklı bir köşede durur, hiçbir zaman boşluğa düşürülmez.
8. **Her oda tipinin kendi profili:** kamera, eşya cm'leri ve kompozisyon kuralları ayrı tutulur. Salon V4 kendi kamerasıyla kalır.

## Sahne hattı (2026-12-09)
Yeni oda kuralları uygulayan araçlar repoda: `scripts/scene/YENI-ODA.md` (adımlar), `scripts/scene/PROMPTS.md` (Recraft şablonları), `scripts/scene/oda.py` (kes / zemin / kamera / yer / kontrol), `itemlab/kit/` (CameraProfile, AssetSpec, Placement, genel Scene renderer, debug overlay), oda dosyaları `itemlab/kit/rooms/<id>.json`, sayfa `/itemlab/oda.html?oda=<id>`.
Hızlandıran kural: eşyaları kamera referansından **yerinde** ayır (aynı tuval, aynı konum). `oda.py kes --oda` konumu ve gerçek ölçüyü otomatik çıkarır; bir çağrıda birden çok eşya ayrılabilir (`--bolge`).

## KURAL KAPISI: gösterimden önce kodla doğrulama (Doruk, 2026-12-10, kesin kural)
"Bir daha yaşanmasın." Elle hazırlanmış taslak (resimleri üst üste yapıştırma, gözle ölçek/konum) Doruk'a **asla** gösterilmez.
1. Her görsel gerçek sahne kodunun çıktısıdır (Salon.tsx `salonLayout`, kit odaları `Scene` + `project()`); konum ve ölçek kamera formülünden gelir, eşya başına elle piksel/ölçek yok.
2. Gösterimden önce `npx vitest run tests/scene-rules.test.ts` koşulur ve sonucu (geçti/kaldı, kombinasyon sayısı) görselle birlikte verilir. Kalan test varken görsel gösterilmez.
3. Kapının denetledikleri:
   - **Ölçek:** F tablosu onaylı gerçek cm'lerle aynı (`APPROVED_CM`); ekrandaki genişlik = cm × PX × derinlik ölçeği.
   - **Destek yüzeyi:** masa üstü eşya yalnız tanımlı bir yüzeyde, kenardan 3 cm, komşudan (TV, lav, vazo, başka eşya) 3 cm pay.
   - **Perspektif:** destek yüzeyi göz hizasının altında olmalı (üst düzlemi görünmeli). Dolap/buzdolabı üstü gibi göz hizası üstündeki yüzeylere yukarıdan çizilmiş eşya konmaz.
   - **Montaj tipi:** masa saati, kupa, fanus yalnız yüzeyde (duvarda asla); kuş yalnız tavan kancasında, pencerenin önünde değil; at salonda yok.
   - **Temas:** her eşyanın `-golge` temas gölgesi var; minderdeki kedinin patileri minderin üst düzleminde; kedi yatağında kenar katmanı.
   - **Çakışma ve kalabalık:** zemin footprint'leri çakışmaz; en çok 3 hayvan, tür başına 1; aynı girdi aynı yerleşimi verir.
4. Yeni bir yerleşim türü (yeni oda yüzeyi, yeni montaj) eklenirse önce bu teste kuralı eklenir, sonra görsel üretilir.
5. Kapının ölçemediği bir şey (ör. boyalı eşyanın kendi bakış açısı) varsa gösterirken açıkça söylenir; "kontrol ettim" denmez.
