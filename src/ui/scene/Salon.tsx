import { sceneUrl } from './assets';
import { sceneWidth } from './physical';
/**
 * The living room (Golden Scene "Salon V4", approved 9.5/10): a hand-composed scene, ported from itemlab/sahne5.tsx.
 * Anchors: sofa centre, side table + vase left of it, console + TV + wall art left, floor lamp right of the sofa,
 * shelf in the right corner, fig in the front-left corner, cactus on the window sill, cat bed front right,
 * coffee table + tea set in front. Do not re-compose: Doruk approved this layout.
 */
export const PX = 1.95;          // kanepe derinliğinde 1 cm = 1.95 px (yakın kamera)
export const Y_SOFA = 468;       // orta plan taban çizgisi
export const dz = (y: number) => 1 + (y - Y_SOFA) * 0.0024;   // önde duran büyür
/** Sahne ölçüleri (cm, genişlik). Küçük eşyalarınki fiziksel kayıttan (physical.ts) türetilir: envanter ikonundan bağımsız. */
export const F: Record<string, { f: string; ar: number; cm: number; top?: number }> = {
  sofa_basic: { f: 'sofa_basic', ar: 893 / 463, cm: 185 }, sofa_sedir: { f: 'sofa_sedir', ar: 898 / 431, cm: 205 },
  sofa_linen: { f: 'sofa_linen', ar: 865 / 386, cm: 210 }, sofa_velvet: { f: 'sofa_velvet-on', ar: 894 / 438, cm: 205 },
  console: { f: 'console_wood', ar: 687 / 202, cm: 118, top: 0.08 }, tv: { f: 'tv_tube', ar: 788 / 844, cm: 62 }, pillow: { f: 'pillow_teal', ar: 217 / 189, cm: 44 },
  side: { f: 'table_side', ar: 576 / 390, cm: 62, top: 0.07 }, coffee: { f: 'table_coffee', ar: 853 / 336, cm: 112, top: 0.2 },
  tulips: { f: 'plant_tulips', ar: 514 / 847, cm: sceneWidth('tulips', 514 / 847) }, teaset: { f: 'h_teaset_scene', ar: 946 / 537, cm: 58 },
  lamp: { f: 'lamp_brass', ar: 272 / 905, cm: 46 }, art: { f: 'art_botanical', ar: 581 / 759, cm: 45 },
  rug: { f: 'rug_kilim', ar: 1007 / 194, cm: 330 }, rug_wool: { f: 'rug_wool', ar: 1007 / 195, cm: 330 }, rug_shag: { f: 'rug_shag', ar: 975 / 204, cm: 320 },
  lamp_paper: { f: 'lamp_paper', ar: 222 / 582, cm: 52 }, lava: { f: 'lamp_lava', ar: 217 / 620, cm: sceneWidth('lava', 217 / 620) },
  shelf_books: { f: 'shelf_books', ar: 283 / 497, cm: 92 }, shelf_walnut: { f: 'shelf_walnut', ar: 345 / 527, cm: 112 }, shelf_ladder: { f: 'shelf_ladder', ar: 322 / 590, cm: 80 },
  cactus: { f: 'plant_cactus', ar: 261 / 380, cm: 15 }, fig: { f: 'plant_fig', ar: 409 / 639, cm: 92 }, catbed: { f: 'bed_cat', ar: 776 / 460, cm: 58 },
  art_calligraphy: { f: 'art_calligraphy', ar: 855 / 551, cm: 84 }, art_sunburst: { f: 'art_sunburst', ar: 873 / 874, cm: 62 }, lantern: { f: 'lamp_mosaic', ar: 463 / 952, cm: 34 },
  tv_flat: { f: 'tv_flat', ar: 687 / 558, cm: 118 },
  dog: { f: 'pet_dog', ar: 232 / 173, cm: 76 }, cat: { f: 'pet_cat', ar: 115 / 183, cm: 23.75 }, rabbit: { f: 'pet_rabbit', ar: 120 / 142, cm: 22 },
  turtle: { f: 'pet_turtle', ar: 147 / 113, cm: 28 }, bird: { f: 'pet_bird', ar: 139 / 217, cm: 32 }, fish: { f: 'pet_fish', ar: 138 / 134, cm: sceneWidth('fish', 138 / 134) },
  clock: { f: 'h_clock', ar: 605 / 829, cm: sceneWidth('clock', 605 / 829) }, gramophone: { f: 'h_gramophone', ar: 565 / 833, cm: sceneWidth('gramophone', 565 / 833) }, baglama: { f: 'h_baglama', ar: 290 / 889, cm: sceneWidth('baglama', 290 / 889) },
  hamster: { f: 'pet_hamster', ar: 827 / 703, cm: sceneWidth('hamster', 827 / 703) }, trophy: { f: 'h_trophy', ar: 650 / 812, cm: sceneWidth('trophy', 650 / 812) }, art_print: { f: 'art_print', ar: 517 / 677, cm: 50 },
};
export type B = { x: number; y: number; w: number; h: number; k: string };
const box = (k: string, x: number, y: number, s = dz(y)): B => { const w = F[k].cm * PX * s; return { k, x, y, w, h: w / F[k].ar }; };

/** her kanepe için dekorasyon profili: oturma minderinin üst yüzeyi, ön yüzü, ayak noktaları, uyumlu yastık yerleşimi */
/** catU: minderde yastıksız boş yer (kanepe eninin oranı); seat: minderin üst düzleminin arka ve ön kenarı (görsel yüksekliğinin oranı,
    o sütunda ölçüldü). Kedinin patileri bu düzlemin arkadan %40'ına basar: ön kenara ve ön yüze değmez. */
type Prof = { seatTop: number; front: number; feet: number[]; catU: number; seat: [number, number]; pillow?: { u: number; rot: number; cm: number } };
export const DECOR: Record<string, Prof> = {
  sofa_velvet: { seatTop: 0.49, front: 0.555, feet: [0.13, 0.87], catU: 0.3, seat: [0.48, 0.57], pillow: { u: 0.745, rot: 7, cm: 46 } },
  sofa_basic: { seatTop: 0.50, front: 0.585, feet: [0.06, 0.94], catU: 0.7, seat: [0.47, 0.59], pillow: { u: 0.215, rot: -10, cm: 46 } },
  sofa_linen: { seatTop: 0.55, front: 0.62, feet: [0.08, 0.92], catU: 0.72, seat: [0.49, 0.585] },   // kendi turuncu yastığı var: ek yastık yok
  sofa_sedir: { seatTop: 0.62, front: 0.68, feet: [0.12, 0.88], catU: 0.27, seat: [0.47, 0.54] },   // yastıkları kendi üstünde: ek yastık yok
};
export type Spot = { id: string; L: number; R: number; y: number; s: number };
/** destek yüzeyi güvenli alanı: kenardan EDGE, komşu eşyadan GAP (3 cm / 3 cm) */
export const EDGE = 3 * PX, GAP = 3 * PX;
export const at = (b: B, f: number) => b.y - b.h + b.h * f;                 // görselin içindeki bir yüksekliğe karşılık gelen sahne y'si
const Foot = ({ x, y, r = 10, o = 0.6 }: { x: number; y: number; r?: number; o?: number }) =>
  <ellipse cx={x + 2} cy={y - 1} rx={r} ry={r * 0.32} fill="#12060f" opacity={o} filter="url(#tiny)" />;
const feet = (b: B, us: number[], r?: number, o?: number) => us.map(u => <Foot x={b.x - b.w / 2 + u * b.w} y={b.y - 1} r={r} o={o} />);
const href = (k: string) => sceneUrl(F[k].f);
const WALLS: Record<string, string> = {"cream": "0.437 0.623 0.116 0 0.510  0.290 0.691 0.106 0 0.440  0.251 0.493 0.212 0 0.326  0 0 0 1 0", "sage": "0.430 0.552 0.103 0 0.170  0.306 0.752 0.112 0 0.238  0.268 0.527 0.248 0 0.187  0 0 0 1 0", "dustyblue": "0.405 0.501 0.093 0 0.136  0.281 0.702 0.103 0 0.170  0.319 0.627 0.267 0 0.255  0 0 0 1 0"};
const FLOORS: Record<string, string> = {"oak": "0.510 0.413 0.077 0 0.329  0.189 0.672 0.069 0 0.231  0.157 0.310 0.358 0 0.105  0 0 0 1 0"};
/** null = that slot is empty (nothing drawn); the console, side and coffee tables are fixed room props */
export type SalonCfg = { wall?: string; floor?: string; sofa?: string | null; tv?: 'tv_tube' | 'tv_flat' | null; w?: number; rugK?: string | null; lampK?: string | null; artK?: string | null;
  shelf?: string; fig?: boolean; lava?: boolean; cat?: boolean; cactus?: boolean; lantern?: boolean; tulips?: boolean; teaset?: boolean; clock?: boolean; trophy?: boolean; gramophone?: boolean; baglama?: boolean; debug?: boolean;
  /** living pets' kinds, in the player's list order: at most one of a kind and three in all are drawn (the rest stay in the list) */
  pets?: string[]; tag?: string; label?: string };
/** Destek yüzeyine konan eşyalar: birincil ve alternatif yüzeyler (Doruk'un tablosu, 2026-12-10), ağırlık (yadigâr/hayvan > dekor).
 *  'kitaplık' rafın boş bölmeleri demektir. Bir eşya ancak bütün uygun yüzeyler dolu ya da dar olduğunda gizlenir. */
export const SURFACE_PREFS: Record<string, { on: string[]; weight: number }> = {
  clock: { on: ['konsol', 'yan-sehpa', 'kitaplık'], weight: 3 },
  trophy: { on: ['konsol', 'kitaplık', 'yan-sehpa'], weight: 3 },
  gramophone: { on: ['konsol', 'yan-sehpa', 'orta-sehpa'], weight: 3 },
  fish: { on: ['konsol', 'yan-sehpa', 'orta-sehpa'], weight: 3 },
  hamster: { on: ['konsol', 'yan-sehpa', 'orta-sehpa'], weight: 3 },
  tulips: { on: ['yan-sehpa', 'orta-sehpa', 'konsol'], weight: 2 },
  lava: { on: ['konsol', 'yan-sehpa', 'kitaplık'], weight: 2 },
};
/** yüzey başına en çok kaç eşya (TV ve çay tepsisi hariç): odayı doldurmamak için */
export const SURFACE_CAP: Record<string, number> = { 'konsol': 2, 'yan-sehpa': 2, 'orta-sehpa': 1, 'kitaplık': 1 };
/** rafların boş bölmeleri: görselin içindeki raf tahtası yüksekliği (v) ve boş aralık (u0..u1), görsel ölçülerek */
const SHELF_SLOTS: Record<string, { v: number; u0: number; u1: number }[]> = {
  shelf_books: [{ v: 0.77, u0: 0.42, u1: 0.67 }, { v: 0.40, u0: 0.40, u1: 0.62 }],
  shelf_ladder: [{ v: 0.405, u0: 0.47, u1: 0.85 }],
  shelf_walnut: [],   // camlı vitrin: içine eşya konmaz
};
const lexGt = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };
/** avoid: önünü kapatmaması gereken alan (minderdeki kedi); forbid: bu yüzeye konmayacak eşyalar (çay tepsisinin yanına fanus) */
export type Rect = { L: number; R: number; T: number; B: number };
export type Surface = { id: string; L: number; R: number; y: number; s: number; tv?: { w: number; x0: number }; fixed?: { L: number; R: number }[]; avoid?: Rect; forbid?: string[] };
/** TV ile yanındaki eşya arasında daha geniş nefes payı (TV'nin yanında sıkışmış görünmesin) */
export const TV_GAP = 8 * 1.95;
export type Put = B & { on: string };

/** Bir yüzeye verilen eşyaları kenar ve komşu payıyla yerleştirir; sığmazsa null. Tüplü TV konsolda kayabilir (ortaya en yakın). */
export function pack(S: Surface, ks: string[]): { items: Put[]; tvX?: number } | null {
  if (S.forbid && ks.some((k) => S.forbid!.includes(k))) return null;
  const W = (k: string) => F[k].cm * PX * S.s;
  const row = (list: string[]) => list.reduce((a, k) => a + W(k), 0) + Math.max(0, list.length - 1) * GAP;
  const covers = (b: B) => !!S.avoid && b.x - b.w / 2 < S.avoid.R && S.avoid.L < b.x + b.w / 2 && b.y - b.h < S.avoid.B && S.avoid.T < b.y;
  /** grubu aralığa diz: önce ortada, önündeki kediyi kapatıyorsa sola ya da sağa yaslı; hiçbiri olmazsa null */
  const lay = (list: string[], L: number, R: number): Put[] | null => {
    if (!list.length) return [];
    const need = row(list); if (need > R - L + 0.01) return null;
    for (const x0 of [(L + R) / 2 - need / 2, L, R - need]) {
      let x = x0; const out = list.map((k) => { const w = W(k); const b = { ...box(k, x + w / 2, S.y, S.s), on: S.id }; x += w + GAP; return b; });
      if (!out.some(covers)) return out;
    }
    return null;
  };
  if (S.tv) {   // eşyaları TV'nin iki yanına böl; TV ortaya en yakın kalan bölüşüm seçilir; TV'nin yanında TV_GAP payı
    let best: { items: Put[]; tvX: number; off: number } | null = null;
    for (let m = 0; m < 1 << ks.length; m++) {
      const left = ks.filter((_, i) => m & (1 << i)), right = ks.filter((_, i) => !(m & (1 << i)));
      const lw = left.length ? row(left) + TV_GAP : 0, rw = right.length ? row(right) + TV_GAP : 0;
      const lo = S.L + lw + S.tv.w / 2, hi = S.R - rw - S.tv.w / 2;
      if (lo > hi + 0.01) continue;
      const tvX = Math.min(Math.max(S.tv.x0, lo), hi);
      const a = lay(left, S.L, tvX - S.tv.w / 2 - TV_GAP), b = lay(right, tvX + S.tv.w / 2 + TV_GAP, S.R);
      if (!a || !b) continue;
      const off = Math.abs(tvX - S.tv.x0) + m * 1e-6;   // eşitlikte sabit sıra
      if (!best || off < best.off) best = { items: [...a, ...b], tvX, off };
    }
    return best && { items: best.items, tvX: best.tvX };
  }
  // sabit engeller (çay tepsisi) arasındaki en geniş boşluk
  const gaps: [number, number][] = []; let cur = S.L;
  for (const f of [...(S.fixed ?? [])].sort((a, c) => a.L - c.L)) { gaps.push([cur, f.L - GAP]); cur = f.R + GAP; }
  gaps.push([cur, S.R]); gaps.sort((a, c) => (c[1] - c[0]) - (a[1] - a[0]));
  for (const [L, R] of gaps) { const r = lay(ks, L, R); if (r) return { items: r }; }
  return null;
}

/** Salonun tüm yerleşim kararları (ekran koordinatı, ölçek, montaj yüzeyi). Çizim ve kural kapısı testi aynı sonucu kullanır. */
export function salonLayout({ sofa = 'sofa_velvet', tv: tvK = 'tv_tube', lampK = 'lamp', artK = 'art', shelf, fig, lava, cat, cactus, lantern = true, tulips = true, teaset = true, clock, trophy, gramophone, baglama, pets = [] }: SalonCfg) {
  const pr = DECOR[sofa ?? 'sofa_basic'];
  // ORTA PLAN
  const so = box(sofa ?? 'sofa_basic', 615, Y_SOFA);   // kanepe yoksa yerleşim yine onun ölçüsüne göre
  const sideT = box('side', 0, 460); sideT.x = so.x - so.w / 2 - sideT.w / 2 + 16;
  const lamp = box(lampK ?? 'lamp', 0, 466); lamp.x = Math.min(so.x + so.w / 2 + lamp.w / 2 + 14, 1024 - lamp.w / 2 - 8);
  const con = box('console', 205, 458);
  const tv = box('tv', con.x - 2, at(con, 0.1), dz(458));
  const tvf = { ...con, k: 'tv_flat', h: con.w / F.tv_flat.ar };   // düz TV kendi konsoluyla tek görsel: konsol bu görselin alt kırpımı
  const art = box(artK ?? 'art', 222, 0, 1); art.y = Math.min(180, tv.y - tv.h - art.h / 2 - 18);
  // RAF: sağ duvar köşesi, çerçeve kenarında hafif kırpılır; lambader önünde durur
  const sh = shelf ? box(shelf, 0, 455) : null;
  // raf varsa lambader kanepe koluna yaslanır, raf lambaderin hemen sağından başlar (önünü kapatmaz)
  const cof = box('coffee', so.x - 28, 548);
  if (sh) { lamp.x = so.x + so.w / 2 + lamp.w / 2 - 30; sh.x = lamp.x + lamp.w / 2 - 12 + sh.w / 2; }
  // İNCİR: sol köşe, konsolun önünde (derinlik)
  const fg = fig ? box('fig', 52, 478) : null;
  // KAKTÜS: pencere denizliğinde (sill y=276), kanepe arkalığı alt kenarını örtebilir
  const ca = cactus ? box('cactus', 748, 276, 1) : null;
  // KEDİ YATAĞI: ön plan sağ, lambader ışığının altında
  const cb = cat ? box('catbed', 890, 552) : null;
  const tea = box('teaset', cof.x - 22, at(cof, 0.215), dz(548));   // sahne varyantı: tepsili, sehpa perspektifinde (V4: yeri sabit)
  const petOrder = [...new Set(pets)].filter((k) => k !== 'horse');
  const cL = con.x - con.w * 0.48, cR = con.x + con.w * 0.48;
  const conTop = at(con, 0.1);

  /* DESTEK YÜZEYLERİ (güvenli alan: kenardan EDGE, komşudan GAP). Düz TV konsolu kaplar. Orta sehpada çay tepsisi sabit engeldir. */
  const surfaces: Surface[] = [];
  if (tvK !== 'tv_flat') surfaces.push({ id: 'konsol', L: cL + EDGE, R: cR - EDGE, y: conTop, s: dz(458), tv: tvK === 'tv_tube' ? { w: tv.w, x0: con.x - 2 } : undefined });
  surfaces.push({ id: 'yan-sehpa', L: sideT.x - sideT.w * 0.42 + EDGE, R: sideT.x + sideT.w * 0.42 - EDGE, y: at(sideT, 0.11), s: dz(460) });
  /* orta sehpa kanepenin önünde: minderdeki kedinin önünü kapatmaz (avoid); çay tepsisinin yanına fanus konmaz (iki "su" yan yana yapay) */
  const catSeat = sofa && !cb && pets.includes('cat') ? box('cat', so.x - so.w / 2 + pr.catU * so.w, at(so, pr.seat[0] + 0.4 * (pr.seat[1] - pr.seat[0])), dz(Y_SOFA)) : null;
  surfaces.push({ id: 'orta-sehpa', L: cof.x - cof.w * 0.44 + EDGE, R: cof.x + cof.w * 0.44 - EDGE, y: at(cof, 0.215), s: dz(548),
    fixed: teaset ? [{ L: tea.x - tea.w / 2, R: tea.x + tea.w / 2 }] : [],
    avoid: catSeat ? { L: catSeat.x - catSeat.w / 2 - 6, R: catSeat.x + catSeat.w / 2 + 6, T: catSeat.y - catSeat.h, B: catSeat.y } : undefined,
    forbid: teaset ? ['fish'] : undefined });
  if (sh) (SHELF_SLOTS[shelf!] ?? []).forEach((q, i) => {
    const L = sh.x - sh.w / 2 + q.u0 * sh.w + EDGE, R = Math.min(sh.x - sh.w / 2 + q.u1 * sh.w - EDGE, 1024 - EDGE);
    if (R > L) surfaces.push({ id: `kitaplık-${i + 1}`, L, R, y: at(sh, q.v), s: dz(455) });
  });

  /* KUŞ KAFESİ: tavan kancasından asılı, duvarın önünde. Sırayla denenen kanca yerleri; pencere, tablo, avize, lambader başlığı,
     raf ve incirle kesişen yer atlanır. Hiçbiri uymazsa kafes yalnız listede kalır. */
  const lanBox = { x: 356, w: F.lantern.cm * PX, h: F.lantern.cm * PX / F.lantern.ar, y: 8 + F.lantern.cm * PX / F.lantern.ar };
  const WINDOW = { L: 540, R: 786, T: 0, B: 282 };
  const rect = (q: { x: number; y: number; w: number; h: number }, pad = 10) => ({ L: q.x - q.w / 2 - pad, R: q.x + q.w / 2 + pad, T: q.y - q.h - pad, B: q.y + pad });
  const hit = (a: { L: number; R: number; T: number; B: number }, b: { L: number; R: number; T: number; B: number }) => a.L < b.R && b.L < a.R && a.T < b.B && b.T < a.B;
  const wallBlocks = [WINDOW, ...[artK && art, lantern && lanBox, lampK && { ...lamp, h: lamp.h * 0.3, y: lamp.y - lamp.h * 0.7 }, sh, fg].filter(Boolean).map((q) => rect(q as B))];
  /* BAĞLAMA: duvarda çivide asılı (gerçek montajı bu); sap yukarıda. Alt ucu altındaki en yüksek şeyin 16 px üstünde (asılı okunsun,
     hiçbir şeyin arkasına girmez) ama 230'un altında: çivi gerçekçi göz hizasında, tavana tırmanmaz. Önce kanepenin üstü (yadigâr
     kafesten önce gelir); kafes ve tablo ile arasında WALL_GAP nefes payı. */
  const WALL_GAP = 24, WIN_GAP = 60;   // pencere çerçevesiyle arasında geniş açık duvar (telefonda yapışık okunmasın)
  const bagSpot = (xs: number[], under: (B | null | undefined | false)[], blocks: { L: number; R: number; T: number; B: number }[]) => {
    const us = under.filter(Boolean).map((q) => rect(q as B, 0));
    for (const x of xs) {
      const q0 = box('baglama', x, 0, 1), L0 = x - q0.w / 2, R0 = x + q0.w / 2;
      const y = Math.min(372, ...us.filter((u) => u.L < R0 && L0 < u.R).map((u) => u.T - 16));
      const q = box('baglama', x, y, 1); const r = rect(q, 0);
      if (y >= 230 && r.L >= 4 && r.R <= 1020 && r.T >= 14 && !blocks.some((o) => hit(o, r))) return q;
    }
    return null;
  };
  let bag: B | null = null;
  if (baglama && sofa) {
    bag = bagSpot([440, 410, 470], [so, lamp, sh], [{ L: WINDOW.L - WIN_GAP, R: WINDOW.R + WIN_GAP, T: WINDOW.T, B: WINDOW.B }, ...[artK && art, lantern && lanBox, lampK && { ...lamp, h: lamp.h * 0.3, y: lamp.y - lamp.h * 0.7 }, sh, fg].filter(Boolean).map((q) => rect(q as B, WALL_GAP))]);
    if (bag) wallBlocks.push(rect(bag, WALL_GAP));
  }
  const cage = () => {
    for (const x of [462, 380, 330, 118, 840]) { const q = box('bird', x, 214, 1); if (!wallBlocks.some((o) => hit(o, rect(q, 0)))) return q; }
    return null;
  };

  /* HAYVANLAR: tür başına bir tane, sahnede en çok 3; listedeki sırayla. Fanus ve hamster kafesi destek yüzeyine konar (aşağıdaki
     yüzey dağıtımına girer); yüzey bulamazlarsa sıradaki hayvana geçilir. */
  const pf: (B & { k: string; inBed?: boolean; onSeat?: boolean })[] = [];
  const taken: { L: number; R: number; y: number }[] = [];
  const foot = (q: B) => ({ L: q.x - q.w * 0.48, R: q.x + q.w * 0.48, y: q.y });
  const clash = (q: B) => { const f = foot(q); return taken.some((t) => Math.abs(t.y - f.y) < 34 && t.L - 24 < f.R && f.L < t.R + 24); };   // aralarında nefes payı
  [fg, cb, cof].forEach((q) => q && taken.push(foot(q)));
  const SPOTS: Record<string, [number, number][]> = {
    dog: [[205, 552], [800, 566]],     // halının sol ucu / açık zemin, ya da kanepenin sağında halıda
    cat: [[330, 524], [445, 512]],     // halıda yan sehpanın önü, sonra orta sehpanın solu
    rabbit: [[318, 532], [800, 512]],  // mobilyalar arasında korunaklı köşe
    turtle: [[742, 512], [330, 538]],  // halının arka kenarı, kadraj kenarından uzak
  };
  const SURF_PETS = ['fish', 'hamster'];
  const decor = [...(lava ? ['lava'] : []), ...(tulips ? ['tulips'] : [])];
  const heir = [...(clock ? ['clock'] : []), ...(trophy ? ['trophy'] : []), ...(gramophone ? ['gramophone'] : [])];

  /* YÜZEY DAĞITIMI: tüm istekler (yadigâr, yüzey hayvanı, dekor) birlikte değerlendirilir. Her eşya birincil yüzeyinden başlayarak
     alternatiflerini dener; en iyi düzen = önce en çok yadigâr/hayvan görünen, sonra en çok (ağırlıklı) eşya görünen, sonra en çok birincil yüzey kullanan, sonra TV'yi
     ortaya en yakın tutan, sonra eşyaları yüzeylere en dengeli dağıtan. Hepsi deterministik. */
  const allocate = (want: string[]) => {
    const groups = (id: string) => surfaces.filter((q) => q.id === id || q.id.startsWith(id + '-'));
    let best: { score: number[]; put: Put[]; tvX?: number; hidden: string[] } | null = null;
    const assign: (string | null)[] = [];
    const evalAssign = () => {
      const by: Record<string, string[]> = {};
      want.forEach((k, i) => { const s = assign[i]; if (s) (by[s] ??= []).push(k); });
      const put: Put[] = []; let tvX: number | undefined;
      for (const [sid, ks] of Object.entries(by)) {
        const S = surfaces.find((q) => q.id === sid)!;
        if (ks.length > SURFACE_CAP[sid.split('-')[0] === 'kitaplık' ? 'kitaplık' : sid]) return;
        const r = pack(S, ks); if (!r) return;
        put.push(...r.items); if (r.tvX !== undefined) tvX = r.tvX;
      }
      if (tvX === undefined && tvK === 'tv_tube') tvX = con.x - 2;
      const w = want.reduce((a, k, i) => a + (assign[i] ? SURFACE_PREFS[k].weight : 0), 0);
      const prim = want.reduce((a, k, i) => a - (assign[i] ? SURFACE_PREFS[k].on.indexOf(assign[i]!.replace(/-\d+$/, '')) : 0), 0);
      const off = tvX !== undefined ? -Math.abs(tvX - (con.x - 2)) : 0;
      const spread = -Math.max(0, ...Object.values(by).map((v) => v.length));
      const heavy = want.reduce((a, k, i) => a + (assign[i] && SURFACE_PREFS[k].weight >= 3 ? 1 : 0), 0);   // iki dekor bir yadigârı/hayvanı geçemez
      const score = [heavy, w, prim, Math.round(off * 100) / 100, spread];
      const better = !best || lexGt(score, best.score);
      if (better) best = { score, put, tvX, hidden: want.filter((_, i) => !assign[i]) };
    };
    const rec = (i: number) => {
      if (i === want.length) { evalAssign(); return; }
      for (const g of SURFACE_PREFS[want[i]].on) for (const S of groups(g)) { assign[i] = S.id; rec(i + 1); }
      assign[i] = null; rec(i + 1);
    };
    rec(0);
    return best!;
  };

  let shown = 0, brd: B | null = null;
  const surfPets: string[] = [];
  let alloc = allocate([...heir, ...decor]);
  for (const k of petOrder) {
    if (shown >= 3) break;
    if (k === 'bird') { brd = cage(); if (brd) shown++; continue; }
    if (SURF_PETS.includes(k)) {   // yüzeyde yer varsa göster: dağıtımı bu hayvanla yeniden çöz, hiçbir şeyi düşürmüyorsa kabul
      const next = allocate([...heir, ...surfPets, k, ...decor]);
      // hayvan (ağırlık 3) dekoru (2) yerinden edebilir ama hiçbir yadigârı düşürmez
      const heavy = (h: string[]) => h.filter((x) => SURFACE_PREFS[x].weight >= 3).length;
      if (!next.hidden.includes(k) && heavy(next.hidden) <= heavy(alloc.hidden)) { surfPets.push(k); alloc = next; shown++; }
      continue;
    }
    if (k === 'cat' && cb) { pf.push({ ...box('cat', cb.x - 2, cb.y - cb.h * 0.2, dz(cb.y)), k, inBed: true }); shown++; continue; }
    if (k === 'cat' && sofa) {   // minderin üstünde, yastığın olmadığı tarafta, patiler minderin üst düzleminde
      pf.push({ ...box('cat', so.x - so.w / 2 + pr.catU * so.w, at(so, pr.seat[0] + 0.4 * (pr.seat[1] - pr.seat[0])), dz(Y_SOFA)), k, onSeat: true }); shown++; continue;
    }
    for (const [x, y] of SPOTS[k] ?? []) { const q = box(k, x, y); if (clash(q)) continue; taken.push(foot(q)); pf.push({ ...q, k }); shown++; break; }
  }
  pf.sort((a, c) => a.y - c.y);
  if (alloc.tvX !== undefined) tv.x = alloc.tvX;
  const tvShift = Math.abs(tv.x - (con.x - 2)) > 0.5;
  const onTop = alloc.put.filter((t) => t.k !== 'tulips' && t.k !== 'lava');
  const vase = alloc.put.find((t) => t.k === 'tulips') ?? null;
  const lv = alloc.put.find((t) => t.k === 'lava') ?? null;

  /* BAĞLAMA (2. aşama): kanepenin üstünde yer yoksa, eşyalar yerleştikten sonra diğer duvar yerleri; kafesten de nefes payı */
  if (baglama && !bag) {
    const blocks = [...wallBlocks, { L: WINDOW.L - WIN_GAP, R: WINDOW.R + WIN_GAP, T: WINDOW.T, B: WINDOW.B }, ...[vase, tvK === 'tv_tube' ? tv : null, ...onTop].filter(Boolean).map((q) => rect(q as B, 8)), ...(brd ? [rect(brd, WALL_GAP)] : []), ...(artK ? [rect(art, WALL_GAP)] : [])];
    bag = bagSpot([430, 390, 350, 112, 984], [so, sideT, lamp, con, tvK === 'tv_tube' ? tv : null, sh, vase, lv, ...onTop], blocks);
  }
  return { pr, so, sideT, vase, lamp, con, tv, tvf, art, sh, cof, fg, lv, ca, cb, tea, surfaces, onTop, put: alloc.put, hidden: alloc.hidden, pf, brd, bag, tvShift, EDGE, GAP, cL, cR, conTop, WINDOW, lanBox, petOrder, surfPets };
}

export function Salon({ wall, floor, sofa = 'sofa_velvet', tv: tvK = 'tv_tube', w = 1024, rugK = 'rug', lampK = 'lamp', artK = 'art', shelf, fig, lava, cat, cactus, lantern = true, tulips = true, teaset = true, clock, trophy, gramophone, baglama, pets = [], tag = '', label, debug }: SalonCfg) {
  const id = (sofa ?? 'none') + w + tag;   // filtre/mask id'leri sayfada çakışmasın
  const L = salonLayout({ sofa, tv: tvK, lampK, artK, shelf, fig, lava, cat, cactus, lantern, tulips, teaset, clock, trophy, gramophone, baglama, pets });
  const { pr, so, sideT, lamp, con, tv, tvf, art, sh, cof, fg, ca, cb, tea, surfaces, put, pf, brd, bag } = L;
  const shade = (q: B) => <image href={sceneUrl(F[q.k].f + '-golge')} x={q.x - q.w * 0.6} y={q.y - q.h} width={q.w * 1.2} height={q.h * 1.2} />;
  /** bir yüzeyin (ve rafın bölmelerinin) üstündeki eşyalar; lav lambası kendi ışığıyla, vazo basık gölgesiyle */
  const surf = (sid: string) => put.filter((t) => t.on === sid || t.on.startsWith(sid + '-')).map((t) =>
    t.k === 'lava' ? <><ellipse cx={t.x} cy={t.y - t.h * 0.5} rx={70} ry={78} fill="url(#lava)" style="mix-blend-mode:screen" /><ellipse cx={t.x - 6} cy={t.y + 2} rx={44} ry={7} fill="#FF8FC0" opacity={0.3} filter="url(#tiny)" style="mix-blend-mode:screen" /><ellipse cx={t.x + 3} cy={t.y - 1} rx={t.w * 0.5} ry={2.5} fill="#12060f" opacity={0.6} filter="url(#tiny)" />{img(t)}</>
    : t.k === 'tulips' ? <><ellipse cx={t.x + 5} cy={t.y - 1.5} rx={t.w * 0.36} ry={3.2} fill="#12060f" opacity={0.6} filter="url(#tiny)" />{img(t)}</>
    : <g>{shade(t)}<ellipse cx={t.x + 2} cy={t.y - 1} rx={t.w * 0.42} ry={2.4} fill="#12060f" opacity={0.5} filter="url(#tiny)" />{img(t)}</g>);   // taban teması: siluet gölgesinin üstüne dar bir temas elipsi
  // minderdeki kedinin gölgesi minderin üst yüzeyinde kalır: ön yüze ya da zemine taşmaz
  const seatClip = <clipPath id={`seat${id}`}><rect x={so.x - so.w / 2} y={at(so, pr.seat[0] - 0.06)} width={so.w} height={at(so, pr.seat[1]) - at(so, pr.seat[0] - 0.06)} /></clipPath>;
  const petImg = (q: B & { inBed?: boolean; onSeat?: boolean }) => q.inBed ? img(q)
    : q.onSeat ? <g>{seatClip}<g clip-path={`url(#seat${id})`}>{shade(q)}</g>{img(q)}</g> : <g>{shade(q)}{img(q)}</g>;
  // ÖN PLAN
  const rug = box(rugK ?? 'rug', so.x - 25, 563, 1.08);
  // YASTIK: minderin üst yüzeyine oturur, alt kenarı minderin içine gömülür, sırtı kanepe arkalığına yaslanır
  const pp = pr.pillow;
  const pil = pp && sofa ? box('pillow', so.x - so.w / 2 + pp.u * so.w, 0, 1) : null;
  if (pil && pp) { const wcm = pp.cm * PX; pil.w = wcm; pil.h = wcm / F.pillow.ar; pil.y = at(so, pr.front) + pil.h * 0.07; }
  const lan = { x: 356, w: F.lantern.cm * PX }; const lanH = lan.w / F.lantern.ar;
  const shadeY = lamp.y - lamp.h * (lampK === 'lamp_paper' ? 0.82 : 0.86);
  const img = (b: B, extra: any = {}) => <image href={href(b.k)} x={b.x - b.w / 2} y={b.y - b.h} width={b.w} height={b.h} {...extra} />;
  const dark = (b: B, dx: number, dy: number, o: number, f = 'blur5') =>
    <image href={href(b.k)} x={b.x - b.w / 2 + dx} y={b.y - b.h + dy} width={b.w} height={b.h} filter={`url(#${f}${id})`} opacity={o} />;
  return <svg viewBox="0 0 1024 572" width={w} style="display:block;width:100%;height:auto" role="img" aria-label={label}>
    <defs>
      <filter id="soft" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="6" /></filter>
      <filter id="tiny" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="2" /></filter>
      <filter id="wall" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14" /></filter>
      {[['blur5', 5], ['blur2', 2], ['flat', 0]].map(([n, sd]) => <filter id={`${n}${id}`} x="-30%" y="-30%" width="160%" height="160%">
        <feColorMatrix type="matrix" values="0 0 0 0 0.07  0 0 0 0 0.02  0 0 0 0 0.08  0 0 0 1 0" />{+sd > 0 && <feGaussianBlur stdDeviation={sd} />}</filter>)}
      <linearGradient id={`shade${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0.35" stop-color="#fff" stop-opacity="0" /><stop offset="1" stop-color="#fff" stop-opacity="0.55" /></linearGradient>
      {pil && <mask id={`pm${id}`} maskUnits="userSpaceOnUse"><rect x={pil.x - pil.w / 2} y={pil.y - pil.h} width={pil.w} height={pil.h} fill={`url(#shade${id})`} /></mask>}
      <clipPath id={`front${id}`}><rect x={so.x - so.w / 2} y={at(so, pr.front)} width={so.w} height={so.h} /></clipPath>
      <filter id={`grain${id}`}><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4" /><feColorMatrix type="saturate" values="0" /></filter>
      <radialGradient id="glow"><stop offset="0" stop-color="#FFB347" stop-opacity="0.45" /><stop offset="0.5" stop-color="#FF6B8B" stop-opacity="0.14" /><stop offset="1" stop-color="#FF6B8B" stop-opacity="0" /></radialGradient>
      {wall && <><mask id={`wc${id}`} maskUnits="userSpaceOnUse"><image href={sceneUrl('wallmask')} width="1024" height="572" /></mask>
        <filter id={`w${id}`}><feColorMatrix type="matrix" values={WALLS[wall]} /></filter></>}
      {floor && <><clipPath id={`fc${id}`}><rect y="398" width="1024" height="174" /></clipPath>
        <filter id={`f${id}`}><feColorMatrix type="matrix" values={FLOORS[floor]} /></filter></>}
      <radialGradient id="lava"><stop offset="0" stop-color="#FF8FC0" stop-opacity="0.75" /><stop offset="0.45" stop-color="#FF6B8B" stop-opacity="0.22" /><stop offset="1" stop-color="#FF7AB0" stop-opacity="0" /></radialGradient>
      <radialGradient id="lglow"><stop offset="0" stop-color="#FFC56E" stop-opacity="0.5" /><stop offset="1" stop-color="#FFB347" stop-opacity="0" /></radialGradient>
      <radialGradient id="vig" cx="0.48" cy="0.45" r="0.75"><stop offset="0.55" stop-color="#1a0b1e" stop-opacity="0" /><stop offset="1" stop-color="#1a0b1e" stop-opacity="0.55" /></radialGradient>
      <linearGradient id="key" x1="0" y1="0" x2="1" y2="0.6"><stop offset="0" stop-color="#FFB27A" stop-opacity="0.22" /><stop offset="0.6" stop-color="#FFB27A" stop-opacity="0" /></linearGradient>
    </defs>
    {/* 1 ARKA PLAN */}
    <image href={sceneUrl('salon-v3b')} x="0" y="0" width="1024" height="572" />
    {wall && <image href={sceneUrl('salon-v3b')} x="0" y="0" width="1024" height="572" filter={`url(#w${id})`} mask={`url(#wc${id})`} />}
    {floor && <image href={sceneUrl('salon-v3b')} x="0" y="0" width="1024" height="572" filter={`url(#f${id})`} clip-path={`url(#fc${id})`} />}
    {lantern && <ellipse cx={lan.x} cy={lanH * 0.75} rx={190} ry={170} fill="url(#glow)" style="mix-blend-mode:screen" />}
    {lampK && <ellipse cx={lamp.x} cy={shadeY + 30} rx={150} ry={170} fill="url(#lglow)" style="mix-blend-mode:screen" />}
    {/* 2 DUVAR DEKORU */}
    {artK && <>{dark(art, 5, 7, 0.5)}{img(art)}</>}
    {/* bağlama duvarda çivide: kısa ip sapın boynundan çiviye, gölge duvara sağ alta */}
    {bag && (() => {   // çivi + burgu kutusuna bağlı askı ipi (gölgesiyle) + duvara düşen gövde gölgesi
      const nx = bag.x, ny = bag.y - bag.h - 16, ty = bag.y - bag.h * 0.9, cord = `M${nx - 7} ${ty}L${nx} ${ny}L${nx + 7} ${ty}`;
      return <>{dark(bag, 10, 9, 0.55)}<path d={cord} transform="translate(3 3)" stroke="#12060f" stroke-width="2.4" fill="none" opacity={0.35} filter="url(#tiny)" />
        <path d={cord} stroke="#4a3220" stroke-width="2.2" fill="none" stroke-linejoin="round" />
        <circle cx={nx + 2} cy={ny + 2} r={3.2} fill="#12060f" opacity={0.35} /><circle cx={nx} cy={ny} r={3} fill="#2a1d12" /><circle cx={nx - 0.8} cy={ny - 0.8} r={1} fill="#8a6a45" />
        {img(bag)}</>;
    })()}
    {ca && <><ellipse cx={ca.x + 4} cy={ca.y - 1} rx={ca.w * 0.42} ry={2.2} fill="#12060f" opacity={0.6} filter="url(#tiny)" />{img(ca)}</>}
    {sh && <><rect x={sh.x - sh.w * 0.45 + 8} y={sh.y - sh.h + 8} width={sh.w * 0.9} height={sh.h * 0.95} rx={14} fill="#1a0b1e" opacity={0.3} filter="url(#wall)" />
      <ellipse cx={sh.x + 6} cy={sh.y - 3} rx={sh.w * 0.5} ry={7} fill="#1a0b1e" opacity={0.5} filter="url(#soft)" />{feet(sh, [0.08, 0.92], 8)}{img(sh)}{surf('kitaplık')}</>}
    {sofa && <rect x={so.x - so.w * 0.44 + 10} y={so.y - so.h * 0.92 + 8} width={so.w * 0.9} height={so.h * 0.7} rx={30} fill="#1a0b1e" opacity={0.28} filter="url(#wall)" />}
    {tvK && <rect x={con.x - con.w * 0.45 + 8} y={tv.y - tv.h + 6} width={con.w * 0.9} height={tv.h + con.h * 0.6} rx={20} fill="#1a0b1e" opacity={0.22} filter="url(#wall)" />}
    {/* 3 ORTA PLAN */}
    <ellipse cx={con.x + 6} cy={con.y - 3} rx={con.w * 0.5} ry={8} fill="#1a0b1e" opacity={0.45} filter="url(#soft)" />{feet(con, [0.11, 0.89], 9)}{tvK === 'tv_flat' ? img(tvf) : img(con)}
    {tvK === 'tv_tube' && <><ellipse cx={tv.x + 5} cy={tv.y - 1} rx={tv.w * 0.42} ry={3.5} fill="#12060f" opacity={0.55} filter="url(#tiny)" />{img(tv)}</>}
    {surf('konsol')}
    <ellipse cx={sideT.x + 6} cy={sideT.y - 3} rx={sideT.w * 0.5} ry={7} fill="#1a0b1e" opacity={0.45} filter="url(#soft)" />{feet(sideT, [0.1, 0.9], 7)}{img(sideT)}
    {/* vaz: üst yüzeyde ağırlık, gölge sağ alta (ışık sol üstten) */}
    {surf('yan-sehpa')}
    {lampK && <><ellipse cx={lamp.x + 4} cy={lamp.y - 3} rx={lamp.w * 0.42} ry={6} fill="#12060f" opacity={0.55} filter="url(#tiny)" />{img(lamp)}</>}
    {/* halı kanepenin altına girer */}
    {rugK && <><ellipse cx={rug.x} cy={rug.y - 2} rx={rug.w * 0.47} ry={10} fill="#1a0b1e" opacity={0.2} filter="url(#soft)" />{rugK === 'rug_shag' ? <g transform={`translate(0 ${rug.y}) scale(1 0.8) translate(0 ${-rug.y})`}>{img(rug)}</g> : img(rug)}</>}
    {sofa && <><ellipse cx={so.x + 8} cy={so.y - 4} rx={so.w * 0.49} ry={13} fill="#1a0b1e" opacity={0.5} filter="url(#soft)" />{feet(so, pr.feet, 12, 0.7)}{img(so)}</>}
    {pil && pp && <g transform={`rotate(${pp.rot} ${pil.x} ${pil.y})`}>
      {dark(pil, pp.rot > 0 ? 9 : -2, 6, 0.55)}
      {img(pil)}
      <image href={href('pillow')} x={pil.x - pil.w / 2} y={pil.y - pil.h} width={pil.w} height={pil.h} filter={`url(#flat${id})`} mask={`url(#pm${id})`} />
    </g>}
    {/* minderin ön yüzü yastığın alt kenarını örter: yastık mindere gömülür */}
    {pil && <g clip-path={`url(#front${id})`}>{img(so)}</g>}
    {pil && <ellipse cx={pil.x + 3} cy={at(so, pr.front) + 1} rx={pil.w * 0.42} ry={3} fill="#12060f" opacity={0.45} filter="url(#tiny)" />}
    {/* 4 ÖN PLAN */}
    {fg && <><ellipse cx={fg.x + 6} cy={fg.y - 3} rx={fg.w * 0.3} ry={6} fill="#12060f" opacity={0.55} filter="url(#tiny)" />{img(fg)}</>}
    {cb && <><ellipse cx={cb.x + 6} cy={cb.y - 6} rx={cb.w * 0.47} ry={9} fill="#12060f" opacity={0.5} filter="url(#soft)" />{img(cb)}
      {/* kedi yatağın İÇİNDE: kedi minderin üstüne çizilir, sonra yatağın ön kenarı kedinin alt kısmını örter */}
      {pf.filter(p => p.inBed).map(p => <>{img(p)}<image href={sceneUrl('bed_cat-kenar')} x={cb.x - cb.w / 2} y={cb.y - cb.h} width={cb.w} height={cb.h} /></>)}</>}
    {pf.filter(p => p.y < cof.y && !p.inBed).map(petImg)}
    <ellipse cx={cof.x + 8} cy={cof.y - 4} rx={cof.w * 0.5} ry={12} fill="#1a0b1e" opacity={0.45} filter="url(#soft)" />{feet(cof, [0.07, 0.93], 9)}{img(cof)}
    {teaset && <><ellipse cx={tea.x + 6} cy={tea.y - 4} rx={tea.w * 0.47} ry={5} fill="#12060f" opacity={0.55} filter="url(#tiny)" />{img(tea)}</>}
    {surf('orta-sehpa')}
    {pf.filter(p => p.y >= cof.y && !p.inBed).map(petImg)}
    {/* 5 TAVAN */}
    {/* tavan kancası + zincir kafesin halkasına kadar iner (kopukluk yok); gölge duvara düşer, zemine değil */}
    {brd && <><path d={`M${brd.x - 8} 2h16`} stroke="#5a4123" stroke-width="5" stroke-linecap="round" /><path d={`M${brd.x} 2V${brd.y - brd.h + 3}`} stroke="#8a6a3a" stroke-width="2.4" stroke-dasharray="3 1.2" />
      {dark(brd, 6, 9, 0.35)}{img(brd)}</>}
    {debug && <Debug items={[...put.map(t => ({ ...t, kind: 'yüzeyde · ' + t.on })), ...pf.map(p => ({ ...p, kind: p.inBed ? 'yatakta' : 'zemin' })), ...[so, sideT, con, cof, lamp, sh, fg, cb].filter(Boolean).map(q => ({ ...q!, kind: 'mobilya' }))]} spots={surfaces.filter((q) => !put.some((t) => t.on === q.id))} />}
    {lantern && <><path d={`M${lan.x} 0v10`} stroke="#8a6a3a" stroke-width="3" />
    <image href={href('lantern')} x={lan.x - lan.w / 2} y={8} width={lan.w} height={lanH} /></>}
    {/* 6 ORTAK IŞIK: aynı ışık, vinyet ve gren bütün katmanların üstünde, sahneyi tek resim gibi bağlar */}
    {lampK && <ellipse cx={lamp.x} cy={shadeY + 60} rx={170} ry={200} fill="url(#lglow)" opacity={0.35} style="mix-blend-mode:soft-light" />}
    <rect width="1024" height="572" fill="url(#key)" style="mix-blend-mode:soft-light" />
    <rect width="1024" height="572" fill="url(#vig)" style="mix-blend-mode:multiply" />
    <rect width="1024" height="572" filter={`url(#grain${id})`} opacity={0.07} style="mix-blend-mode:overlay" />
  </svg>;
}

/** debug: temas çizgisi (kırmızı), footprint (sarı), boş destek yüzeyi (camgöbeği), çizim sırası (y'ye göre) */
function Debug({ items, spots }: { items: (B & { kind: string })[]; spots: { id: string; L: number; R: number; y: number }[] }) {
  const ord = [...items].sort((a, c) => a.y - c.y);
  return <g style="pointer-events:none" font-size="11" font-family="monospace">
    {spots.map(q => <><line x1={q.L} x2={q.R} y1={q.y} y2={q.y} stroke="#00E5D1" stroke-width="3" /><text x={q.L} y={q.y - 4} fill="#00E5D1">{q.id} (boş)</text></>)}
    {ord.map((q, i) => <>
      <ellipse cx={q.x} cy={q.y} rx={q.w * 0.48} ry={Math.max(4, q.w * 0.09)} fill="none" stroke="#FFD54A" stroke-width="1.5" stroke-dasharray="4 3" />
      <line x1={q.x - q.w / 2} x2={q.x + q.w / 2} y1={q.y} y2={q.y} stroke="#FF4D6D" stroke-width="2" />
      <text x={q.x - q.w / 2} y={q.y + 13} fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke">{i + 1}·{q.k}·{q.kind}</text></>)}
  </g>;
}
const RUG: Record<string, string> = { rug_kilim: 'rug', rug_wool: 'rug_wool', rug_shag: 'rug_shag' };
const ART: Record<string, string> = { art_botanical: 'art', art_print: 'art_print', art_calligraphy: 'art_calligraphy', art_sunburst: 'art_sunburst' };
/** the player's furniture (one id per slot) -> what the living room shows; an empty slot shows nothing */
/** finish: a renovation's wall paint (living homes pilot, engine/home-story.ts); it comes with the oak floor and wins over the
 *  İskandinav sofa's cream wall. Only the existing code tints of the locked art, no new pictures. */
export function salonFrom(owned: Record<string, string | undefined>, heirlooms: string[], petKinds: string[] = [], finish?: string): SalonCfg {
  const lamp = owned.lamp, plant = owned.plant, sofa = owned.sofa ?? null;
  const scandi = sofa === 'sofa_linen';   // approved İskandinav variant: cream wall + light oak floor (code tint)
  return {
    sofa, tv: (owned.tv as 'tv_tube' | 'tv_flat' | undefined) ?? null,
    artK: (owned.art && ART[owned.art]) || null, rugK: (owned.rug && RUG[owned.rug]) || null,
    lampK: lamp === 'lamp_brass' ? 'lamp' : lamp === 'lamp_paper' ? 'lamp_paper' : null,
    lava: lamp === 'lamp_lava', lantern: lamp === 'lamp_mosaic',
    shelf: owned.shelf, tulips: plant === 'plant_tulips', cactus: plant === 'plant_cactus', fig: plant === 'plant_fig',
    cat: owned.petbed === 'bed_cat', teaset: heirlooms.includes('teaset'),
    clock: heirlooms.includes('clock'), trophy: heirlooms.includes('trophy'), gramophone: heirlooms.includes('gramophone'),
    baglama: heirlooms.includes('baglama'), pets: petKinds,
    wall: finish && WALLS[finish] ? finish : scandi ? 'cream' : undefined, floor: (finish && WALLS[finish]) || scandi ? 'oak' : undefined,
  };
}
