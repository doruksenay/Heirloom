# Sahne hattı prompt şablonları (nano_banana_2p1, image_edit)

`{...}` alanlarını doldur. Her çağrı 7 kredi. Çağrıları TEK TEK yap; paralel çağrılar zaman aşımına düşer ve yine ücretlendirilir. Her URL'yi `items/mobilya/kaynak/URLS.md`'ye yaz.

## 1. Kamera referansı (dolu oda, tek görüntü) — 16:9
Girdiler:
1. Odaya girecek mevcut eşyaların envanter veya sahne görselleri (en çok 8)
2. Bir stil referansı: onaylı boş oda (salon-bos) ya da önceki kamera referansı

```
Paint one cozy {stil} {oda} interior seen through ONE single camera: eye height about 150 cm, looking slightly down (about 20 degrees), one-point perspective with the vanishing point near the centre of the back wall. The floor is {zemin} that recedes toward that vanishing point; the back wall is {duvar}; a short slice of the left and right side walls is visible. Keep the exact painting style, brushwork and warm dusk lighting of image {stil_ref}. {pencere_cümlesi}
Furniture, all on the same floor, same camera, same scale (real-world sizes):
- {odak eşya, hangi görselden, nereye; tasarımı ve renkleri aynen korunur}
- {yan gruplar: fiziksel ilişkiyle (başucunda, pencerenin altında, duvara dayalı...)}
- {zemin eşyası: "lying flat in floor perspective"}
Every object rests on the floor with soft contact shadows. Clean painted game background, no people, no text, no extra objects.
```

## 2. Boş kabuk (kamera referansından) — 16:9
```
Remove ALL furniture and objects from this room: {liste}. Keep exactly the same camera, perspective, walls, corners, skirting boards, floor, window, painting style and warm dusk lighting. Fill the removed areas with clean continuous wall and floor. Empty room, nothing else.
```

## 3. Sahne varyantı (kamera referansından, eşya eşya) — oranı eşyaya göre seç
```
Show only the {eşya, ayırt edici tarif} from this image, isolated and complete, at exactly the same viewing angle and perspective as in the room ({açı tarifi: seen from the front slightly from above / turned along the left wall}), same painting style and lighting. All legs complete. Plain flat light grey background, no floor, no wall, no shadow, nothing else.
```
Ardından: `remove_background` (1 kr). Düz gri zemin yerel olarak da anahtarlanabilir; `oda.py kes` alfa yoksa bunu kendisi yapar.

## 4. Zemin dokusu (halı, kilim): üstten düz
```
Show only the {halı} from this image, seen perfectly straight from directly above (top-down orthographic view, no perspective), a flat rectangle with {desen yönü}. Same colours, weave texture and painting style. Rug fills most of the frame, centred, on a plain flat light grey background, no shadow, nothing else.
```
