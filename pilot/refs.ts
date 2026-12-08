/**
 * The Golden Reference Set (art direction doc §11): eight assets that must agree on one style before
 * anything is produced in bulk. Each entry says where the asset lives in the app today, at which sizes it is
 * shown, and the canvas a candidate must use so the pilot can place it exactly where the real one sits.
 */

export type RefId = 'adult-avatar' | 'elder-avatar' | 'pocket-watch' | 'sofa' | 'cat' | 'medal' | 'family-dinner' | 'hospital';

export interface RefSpec {
  id: RefId;
  name: string;
  level: 'L2' | 'L3';
  /** Canvas the candidate file must use (its viewBox, or its pixel ratio for a raster). */
  viewBox: [number, number];
  /** Pixel sizes the asset is shown at in the app today. */
  sizes: number[];
  anchor: string;
  /** What the app draws today, and where. */
  current: string;
}

export const REFS: RefSpec[] = [
  {
    id: 'adult-avatar',
    name: 'Yetişkin avatarı',
    level: 'L2',
    viewBox: [76, 76],
    sizes: [44, 58, 76],
    anchor: 'Daire içinde portre (r=38). Baş merkezi (38, 34), çene ≈ y 50, omuzlar alt kenarda kesilir. Zemin şeffaf: daireyi uygulama boyar.',
    current: 'src/ui/Avatar.tsx, prosedürel; Hayat ekranı başlığında 58 px.',
  },
  {
    id: 'elder-avatar',
    name: 'Yaşlı avatarı',
    level: 'L2',
    viewBox: [76, 76],
    sizes: [44, 58, 76],
    anchor: 'Yetişkinle aynı kafes. Baş merkezi (38, 35); yaşlılık çizgisi, gri saç, isteğe bağlı gözlük.',
    current: 'src/ui/Avatar.tsx, "old" evresi (65+).',
  },
  {
    id: 'pocket-watch',
    name: 'Cep saati (yadigâr)',
    level: 'L2',
    viewBox: [96, 96],
    sizes: [56, 64, 96],
    anchor: 'Obje ortada, kenarlarda 10 birim boşluk; zemin gölgesi y ≈ 84. Hafif 3/4 açı.',
    current: 'src/ui/art/HeirloomArt.tsx "clock": bugün çizim bir şömine saati, kodda adı "cep saati". Ev ekranında 56 px.',
  },
  {
    id: 'sofa',
    name: 'Kanepe',
    level: 'L2',
    viewBox: [120, 64],
    sizes: [44],
    anchor: 'Odada önden görünüş. Ayaklar alt kenarda, alt-orta (60, 64) odadaki (222, 176) noktasına oturur; oda 440×260.',
    current: 'Odada Home.tsx Room içinde kodla (4 çeşit), listede FurnitureArt 48×48 ızgarada 44 px.',
  },
  {
    id: 'cat',
    name: 'Kedi',
    level: 'L2',
    viewBox: [40, 32],
    sizes: [34],
    anchor: 'Yandan, yüzü sağa. Patiler alt kenarda, alt-orta (20, 32) odadaki (288, 244) noktasına oturur.',
    current: 'Home.tsx PetShape "cat": ad üzerinden kürk rengi, odada ve 34 px liste ikonunda.',
  },
  {
    id: 'medal',
    name: 'Başarı madalyası',
    level: 'L2',
    viewBox: [48, 48],
    sizes: [40, 44, 56],
    anchor: 'Madalya merkezi (24, 20), çap ≈ 38; iki kurdele kuyruğu y 47\'ye iner. Ortada 20×20 sembol alanı boş kalır (sembol kodla çizilir).',
    current: 'src/ui/art/RibbonIcon.tsx; Aile ekranı rozet ızgarasında 44 px, 6 renk ailesi.',
  },
  {
    id: 'family-dinner',
    name: 'Aile sofrası sahnesi',
    level: 'L3',
    viewBox: [360, 150],
    sizes: [342],
    anchor: 'Kart genişliğinde bant, köşe 14 px, "slice" ile kırpılır. Önemli içerik ortadaki 300×120 güvenli alanda.',
    current: 'Yok. En yakını "family_portrait" kilometre taşı sahnesi.',
  },
  {
    id: 'hospital',
    name: 'Hastane sahnesi',
    level: 'L3',
    viewBox: [360, 150],
    sizes: [342],
    anchor: 'Aile sofrasıyla aynı bant ve güvenli alan.',
    current: 'Yok: 116 sağlık olayının hiçbirinde sahne yok, kart yalnızca ikonla açılıyor.',
  },
];

/** Warm Memories asset palette and the Matte Dusk preset (doc §5–6). */
export const MATTE_TOKENS: [string, string][] = [
  ['Midnight', '#141238'],
  ['Dusty Plum', '#514464'],
  ['Muted Coral', '#C77F75'],
  ['Antique Gold', '#D5AD75'],
  ['Sage', '#8DA994'],
  ['Rosewood', '#925D63'],
  ['Walnut', '#74544A'],
  ['Parchment', '#F0DDC0'],
];
export const MATTE_DUSK_PRESET: [string, string][] = [
  ['gölge', '#29233E'],
  ['ara ton', '#8275AB'],
  ['ana', '#C77F75'],
  ['ışık', '#D5AD75'],
];

/** Candidate files dropped in pilot/assets, grouped by reference id ("sofa.svg", "sofa.b.png" → sofa). */
const files = import.meta.glob('./assets/*.{svg,png,webp}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export interface Candidate {
  file: string;
  url: string;
}

export function candidatesFor(id: RefId): Candidate[] {
  return Object.entries(files)
    .map(([path, url]) => ({ file: path.replace('./assets/', ''), url }))
    .filter((c) => c.file === id || c.file.startsWith(`${id}.`))
    .sort((a, b) => a.file.localeCompare(b.file));
}

/** WCAG relative luminance contrast, used to flag palette tokens that vanish on a theme's background. */
export function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
