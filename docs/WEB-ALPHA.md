# Web alfa: play.beyond9.studio (Cloudflare Pages)

Public web alfa, ücretli paket içeriği olmayan ayrı bir build'dir: `npm run build:web`
(= `tsc` + `vite build --mode web` + `web-guard` + `release-guard`). Çıktı `dist/`.
Build ücretli paket kimliklerinden biri ya da test mağazası sızarsa **kırılır**, yani sızan bir sürüm yayına çıkamaz.

## Dallar
| Dal | Nereye gider |
|---|---|
| `web/alpha` | **Canlı**: play.beyond9.studio (Cloudflare "production branch") |
| `content/market-prep` | Önizleme: `content-market-prep.<proje>.pages.dev` (iç test, alpha.beyond9.studio'ya da bağlanabilir) |

Yayına almak = `web/alpha`'yı test edilmiş bir commit'e ilerletmek (Doruk onayıyla). market-prep'e her merge
otomatik olarak public'e gitmez.

## Bir kerelik kurulum (Doruk)
1. **Cloudflare hesabı:** dash.cloudflare.com → ücretsiz hesap aç (Gmail'inle).
2. **Alan adını Cloudflare'e taşı (önerilen):** Dashboard → *Add a domain* → `beyond9.studio` → *Free* plan.
   Cloudflare iki nameserver verir; alan adını aldığın firmanın panelinde nameserver'ları bu ikisiyle değiştir.
   Etkinleşmesi birkaç dakika ile birkaç saat sürer (Cloudflare e-posta atar).
   (Taşımak istemezsen 6. adımdaki CNAME'i kendi DNS panelinde elle eklersin; alt alan adı için bu da çalışır.
   Ama e-posta yönlendirme için alan adının Cloudflare'de olması gerekir.)
3. **E-posta (gizlilik sayfası için):** beyond9.studio → *Email* → *Email Routing* → `hello@beyond9.studio`
   adresini kendi Gmail'ine yönlendir. Gizlilik sayfası bu adresi yazıyor.
4. **Pages projesi:** *Workers & Pages* → *Create* → *Pages* → *Connect to Git* → GitHub'ı bağla →
   `doruksenay/Heirloom` reposunu seç.
   - Project name: `heirloom`
   - Production branch: `web/alpha`
   - Framework preset: *None*
   - Build command: `npm run build:web`
   - Build output directory: `dist`
   - Environment variables (Production ve Preview):
     - `NODE_VERSION` = `22`
     - `VITE_POSTHOG_KEY` = PostHog proje anahtarı (EU, proje 393431; analitik thread'inden)
     - `VITE_FEEDBACK_URL` = (isteğe bağlı) Tally/Google Forms linki. Boşsa yalnız oyun içi geri bildirim.
   - *Save and Deploy*.
5. **Önizlemeleri daralt:** Proje → *Settings* → *Builds* → *Branch control* → Preview: *Custom branches*,
   include: `content/market-prep`. (Yoksa her dal ayda 500 build kotasından yer.)
6. **Alan adı:** Proje → *Custom domains* → *Set up a custom domain* → `play.beyond9.studio` → onayla.
   Alan adı Cloudflare'deyse CNAME kaydını kendisi ekler. Değilse DNS panelinde
   `play  CNAME  heirloom.pages.dev` ekle (önce bu ekranda alan adını ekle, yoksa 522 hatası olur).
7. İstersen aynı ekrandan `alpha.beyond9.studio` → önizleme dalına bağla (iç test linki).

## Güncelleme
- Normal iş: PR → `content/market-prep` (CI yeşil) → önizleme linkinde kontrol.
- Yayına alma: `web/alpha` dalını o commit'e ilerlet (GitHub'da `content/market-prep` → `web/alpha` PR'ı ya da
  `git push origin <commit>:web/alpha`). Cloudflare build alır, 1–2 dakikada canlıda.

## Geri alma (rollback)
- **En hızlı:** Cloudflare → *heirloom* → *Deployments* → önceki sağlam deploy → *⋯* → *Rollback to this deployment*.
  Build beklemez, anında döner.
- Kalıcı: `web/alpha`'yı önceki commit'e geri al (`git revert` ya da önceki commit'e reset + push).
- Oyuncu kayıtları tarayıcıdadır; geri alma kayıtlara dokunmaz. Kayıt şeması bir sürümde yükselip geri alınırsa
  eski sürüm yeni kaydı açamaz ve **Kurtarma ekranı** gösterir (kayıt silinmez, ileri sürüme dönünce açılır).

## Kontrol listesi (her yayından önce)
- [ ] CI yeşil (typecheck, build, release-guard, web-guard, testler)
- [ ] Önizleme linkinde: yeni hayat, 20+ yıl, ev, albüm, Paketler sekmesi, aile dosyası kaydet/yükle
- [ ] İki sekme: eski sekme "başka bir sekmede açık" kartını gösteriyor
- [ ] 342 / 390 px, tablet, masaüstü görünüm
