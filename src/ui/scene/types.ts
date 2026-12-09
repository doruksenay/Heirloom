import type { CameraProfile } from './camera';
/** Asset sözleşmesi. px/anchor kes aracı (scripts/scene/oda.py kes) tarafından manifest.json'a yazılır. */
export type AssetSpec = {
  id: string;
  img: string;                 // scene/ altındaki dosya
  view: 'room-front' | 'wall' | 'floor-texture';
  px: [number, number];        // görsel boyutu
  anchor: [number, number];    // temas noktası, normalize (u,v); varsayılan alt-orta
  cmW: number;                 // görsel kutusunun temas derinliğindeki gerçek eni (cm)
  footprint?: [number, number];// zemindeki en × derinlik (cm): gölge ve çakışma testi
  edges?: Record<string, number>; // adlı dikey kenarlar (u): ör. yatak başlığının sağ kenarı
  glow?: { u: number; v: number; r: number }; // ışık kaynağı (lamba) yerel konumu, yarıçap cm
  shadow?: { o?: number; feet?: number };
};
/** Yerleşim: zemin koordinatı ya da başka eşyaya göre ilişki */
export type Placement = {
  id: string; asset: string;
  x?: number; z?: number;      // zemin temas noktası (cm)
  h?: number;                  // duvar eşyası: alt kenarın yerden yüksekliği
  beside?: { ref: string; edge: string; gap?: number; side?: 'right' | 'left' }; // ref'in adlı kenarına yaslan (yoksa x'e düşer)
  ties?: [number, number, number][]; // asılı eşyanın bağlandığı yerde ip sargısı: tuval x, y, gövde eni
  clipY?: number; // arka duvarın/çitin ardında: tuvalde bu y'nin altı gizlenir (ör. çitin üstünden bakan at)
  showIf?: { slot: string; not?: string }; // koşullu oda sabiti: slot boşsa ya da 'not' değilse görünür
  slot?: string;               // oyundaki eşya slotu; yoksa oda sabiti (her zaman görünür)
  alts?: Record<string, string | { asset: string; x?: number; z?: number }>; // oyun eşyası id -> sahne asset'i
};
/** Oyuncunun sahip olduğu eşyalar: slot -> eşya id (null/eksik = slot boş). Verilmezse odanın varsayılanı. */
export type Owned = Record<string, string | null>;
export type FloorLayer = { img: string; rect: [number, number, number, number]; opacity?: number; slot?: string; src?: string }; // x0 x1 z0 z1 (cm)
export type Light = { kind: 'window'; points: string } | { kind: 'key' };
export type RoomSpec = {
  id: string; title: string; camera: CameraProfile;
  shell: string;               // boş oda kabuğu (aynı kameradan)
  reference?: string;          // kamera referansı (tek görüntüde boyanmış dolu oda)
  floor: FloorLayer[];
  items: Placement[];
  window?: string;             // pencere ışığı poligonu (soft-light)
};
