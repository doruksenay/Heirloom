# Yeni oda: adım adım (hedef ≤ 20 dk, ~45–55 kredi)

Her oda TEK sanal kameradır. Eşyalar piksel olarak değil, zemin koordinatıyla (x cm yanal, z cm arka duvardan) konur.
Kurallar: `items/golden/KURALLAR.md` "Oda kompozisyonu"; standart: Doruk'un "Oda kompozisyonu ve perspektif standardı" PDF'i.

| # | Adım | Araç | Kredi |
|---|------|------|-------|
| 1 | Kamera referansı: bütün eşyalar tek görüntüde | PROMPTS §1 | 7 |
| 2 | Boş kabuk | PROMPTS §2 | 7 |
| 3 | Kamerayı kalibre et | `oda.py kamera <kabuk> --back L,R --backY y --left x,y --right x,y --wall-cm W` | 0 |
| 4 | Her eşyanın sahne varyantı (genelde 3–4 eşya) | PROMPTS §3 + remove_background | 8 / eşya |
| 5 | Kes, temas noktasını ve ayakları bul, manifest'e yaz | `oda.py kes <girdi> <id> --cm W --footprint w,d [--flat]` | 0 |
| 6 | Zemin dokusu (varsa) ve çarpıtma | PROMPTS §4 + `oda.py zemin <doku> <oda> x0 x1 z0 z1 <cikti>` | 7 |
| 7 | Oda dosyası: `src/ui/scene/rooms/<id>.json` (kamera, kabuk, zemin, eşyalar x/z/h/beside) | elle, referanstaki yerleşimden | 0 |
| 8 | Geometri testi: çakışma, kadraj, eksik asset | `oda.py kontrol <id>` | 0 |
| 9 | Görsel kontrol: 1024 + 342 + debug overlay | `/itemlab/oda.html?oda=<id>` | 0 |

Ölçü ipuçları
- `--cm`: görsel kutusunun temas derinliğindeki gerçek eni. Referanstaki piksel enini o derinliğin ölçeğine böl.
- Konum: kamera referansındaki temas noktasının ekran (x, y) değerinden geri hesapla: `k = (y - horizon) / (backY - horizon)`, `z = D * (1 - 1/k)`, `x = (sx - vpX) / (s0 * k)`.
- Komodin gibi bir eşyaya yaslanan şey için `beside: {ref, edge}` kullan. Kenarlar (`edges`) manifest'te tanımlıdır.
- Envanter görseli hiçbir zaman değişmez. Sahne görseli `<id>-sahne` olarak ayrı tutulur.

## Oyuna alma (P6)
- Kit oyunun içinde: `src/ui/scene/` (Scene.tsx genel renderer, Salon.tsx onaylı salon, House.tsx ev ekranı sekmeleri, manifest.json, rooms/*.json).
- Masterlar kaynak olarak `itemlab/scene/`'de kalır. Oyun webp kullanır: master ya da oda dosyası değişince `python3 scripts/scene/export_game.py` çalıştır (her görsel sahnede görüldüğü en büyük boyuta küçültülür).
- Yeni oda: `House.tsx` içindeki ROOMS/LABEL'a ekle. `tests/house-scenes.test.ts` her mobilyanın envanter görseli ve bir odada görünmesini, her asset'in webp'sinin varlığını denetler.
