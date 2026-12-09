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
  shadow?: { o?: number };
};
/** Yerleşim: zemin koordinatı ya da başka eşyaya göre ilişki */
export type Placement = {
  id: string; asset: string;
  x?: number; z?: number;      // zemin temas noktası (cm)
  h?: number;                  // duvar eşyası: alt kenarın yerden yüksekliği
  beside?: { ref: string; edge: string; gap?: number; side?: 'right' | 'left' }; // ref'in adlı kenarına yaslan
};
export type FloorLayer = { img: string; rect: [number, number, number, number]; opacity?: number }; // x0 x1 z0 z1 (cm)
export type Light = { kind: 'window'; points: string } | { kind: 'key' };
export type RoomSpec = {
  id: string; title: string; camera: CameraProfile;
  shell: string;               // boş oda kabuğu (aynı kameradan)
  reference?: string;          // kamera referansı (tek görüntüde boyanmış dolu oda)
  floor: FloorLayer[];
  items: Placement[];
  window?: string;             // pencere ışığı poligonu (soft-light)
};
