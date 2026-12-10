# Heirloom: çalışma kuralları

- Doruk ile Türkçe konuş; Recraft kredi kullanımını her raporda yaz. Onaysız merge yok.
- Sahne/eşya görselleri için tüm kurallar: `scripts/scene/KURALLAR.md`.

## Sahne kural kapısı (kesin kural)
Ev sahnelerine ait hiçbir görsel, elle hazırlanmış taslak olarak gösterilmez. Her görsel gerçek sahne kodunun
(`src/ui/scene/Salon.tsx` `salonLayout`, `src/ui/scene/Scene.tsx`) çıktısıdır ve gösterimden önce
`npx vitest run tests/scene-rules.test.ts` geçmek zorundadır; sonucu görselle birlikte bildir.
Kapı ölçek, destek yüzeyi (göz hizasının altında, kenar/komşu payı), montaj tipi (masa saati duvarda değil),
temas gölgesi, çakışma ve hayvan sınırlarını denetler. Yeni bir yerleşim türü eklerken önce kuralı teste ekle.
Regresyon görselleri: `itemlab/matris.html` (1024 / 342 / debug).
