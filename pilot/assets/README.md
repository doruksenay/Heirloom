# Matte Dusk aday asset'leri

Dış araçta ürettiğin aday dosyaları buraya bırak. Dosya adı referansın kimliğiyle başlamalı:

| Referans | Dosya adı örnekleri |
|---|---|
| Yetişkin avatarı | `adult-avatar.svg`, `adult-avatar.v2.png` |
| Yaşlı avatarı | `elder-avatar.svg` |
| Cep saati | `pocket-watch.svg` |
| Kanepe | `sofa.svg` |
| Kedi | `cat.svg` |
| Başarı madalyası | `medal.svg` |
| Aile sofrası sahnesi | `family-dinner.svg` |
| Hastane sahnesi | `hospital.svg` |

- Uzantı: `.svg` (tercih), `.png` veya `.webp`.
- Aynı referansa birden çok aday koyabilirsin: kimlikten sonra nokta ve etiket (`sofa.a.svg`, `sofa.b.svg`). Pilot hepsini yan yana gösterir.
- Ölçü, viewBox ve anchor kuralları `pilot/PROMPTS.md` içinde.
- Bu klasör uygulamaya girmez: `npm run build` yalnızca `index.html`'i paketler.
