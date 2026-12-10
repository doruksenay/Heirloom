/**
 * SAHNE EŞYALARININ FİZİKSEL ÖLÇÜLERİ (Doruk, 2026-12-10: "tek tek eşya değil, ortak kural").
 *
 * Envanter ikonu ile sahne ölçeği birbirinden tamamen bağımsızdır: envanterde her yadigâr aynı kutuya sığar
 * (src/ui/art/items/<id>.webp), sahnede ise burada yazan gerçek dünya ölçüsüyle ve kameranın derinlik ölçeğiyle (dz) çizilir.
 *
 * h: gerçek yükseklik (cm; tabandan en üst noktaya). Genişlik asset'in en/boy oranından türetilir (sceneWidth), böylece görsel
 *    hiçbir zaman esnemez. d: derinlik (cm; yüzeyin önünden arkasına yer kaplaması). mount: gerçek montaj tipi.
 * edge: yüzey kenarına en az mesafe (cm). shadow: temas gölgesi türü ('golge' = siluet gölgesi asset'i, 'elips' = kodla taban
 *    elipsi, 'duvar' = duvara düşen gölge). Hepsine ek olarak taban teması için kodla küçük bir elips çizilir.
 */
export type Mount = 'tabla' | 'duvar-civi' | 'tavan-kanca' | 'zemin' | 'minder';
export interface Phys { h: number; d: number; mount: Mount; edge: number; shadow: 'golge' | 'elips' | 'duvar' }

export const PHYS: Record<string, Phys> = {
  // masa üstü yadigârlar: gerçek boylar (şömine saati ~40 cm, kupa ~30 cm, kornalı gramofon ~50 cm)
  clock: { h: 40, d: 16, mount: 'tabla', edge: 3, shadow: 'golge' },
  trophy: { h: 30, d: 14, mount: 'tabla', edge: 3, shadow: 'golge' },
  gramophone: { h: 50, d: 34, mount: 'tabla', edge: 3, shadow: 'golge' },
  // masa üstü hayvanlar ve dekor
  fish: { h: 23, d: 24, mount: 'tabla', edge: 3, shadow: 'golge' },
  hamster: { h: 36, d: 30, mount: 'tabla', edge: 3, shadow: 'golge' },
  tulips: { h: 50, d: 18, mount: 'tabla', edge: 3, shadow: 'elips' },
  lava: { h: 40, d: 12, mount: 'tabla', edge: 3, shadow: 'elips' },
  // duvar
  baglama: { h: 101, d: 22, mount: 'duvar-civi', edge: 0, shadow: 'duvar' },
};

/** Asset'in en/boy oranından sahne genişliği (cm). */
export const sceneWidth = (id: string, ar: number) => PHYS[id].h * ar;
