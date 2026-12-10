import { sceneUrl } from './assets';
/**
 * The living room (Golden Scene "Salon V4", approved 9.5/10): a hand-composed scene, ported from itemlab/sahne5.tsx.
 * Anchors: sofa centre, side table + vase left of it, console + TV + wall art left, floor lamp right of the sofa,
 * shelf in the right corner, fig in the front-left corner, cactus on the window sill, cat bed front right,
 * coffee table + tea set in front. Do not re-compose: Doruk approved this layout.
 */
export const PX = 1.95;          // kanepe derinliğinde 1 cm = 1.95 px (yakın kamera)
export const Y_SOFA = 468;       // orta plan taban çizgisi
export const dz = (y: number) => 1 + (y - Y_SOFA) * 0.0024;   // önde duran büyür
export const F: Record<string, { f: string; ar: number; cm: number; top?: number }> = {
  sofa_basic: { f: 'sofa_basic', ar: 893 / 463, cm: 185 }, sofa_sedir: { f: 'sofa_sedir', ar: 898 / 431, cm: 205 },
  sofa_linen: { f: 'sofa_linen', ar: 865 / 386, cm: 210 }, sofa_velvet: { f: 'sofa_velvet-on', ar: 894 / 438, cm: 205 },
  console: { f: 'console_wood', ar: 687 / 202, cm: 118, top: 0.08 }, tv: { f: 'tv_tube', ar: 788 / 844, cm: 62 }, pillow: { f: 'pillow_teal', ar: 217 / 189, cm: 44 },
  side: { f: 'table_side', ar: 576 / 390, cm: 62, top: 0.07 }, coffee: { f: 'table_coffee', ar: 853 / 336, cm: 112, top: 0.2 },
  tulips: { f: 'plant_tulips', ar: 514 / 847, cm: 36 }, teaset: { f: 'h_teaset_scene', ar: 946 / 537, cm: 58 },
  lamp: { f: 'lamp_brass', ar: 272 / 905, cm: 46 }, art: { f: 'art_botanical', ar: 581 / 759, cm: 45 },
  rug: { f: 'rug_kilim', ar: 1007 / 194, cm: 330 }, rug_wool: { f: 'rug_wool', ar: 1007 / 195, cm: 330 }, rug_shag: { f: 'rug_shag', ar: 975 / 204, cm: 320 },
  lamp_paper: { f: 'lamp_paper', ar: 222 / 582, cm: 52 }, lava: { f: 'lamp_lava', ar: 217 / 620, cm: 14 },
  shelf_books: { f: 'shelf_books', ar: 283 / 497, cm: 92 }, shelf_walnut: { f: 'shelf_walnut', ar: 345 / 527, cm: 112 }, shelf_ladder: { f: 'shelf_ladder', ar: 322 / 590, cm: 80 },
  cactus: { f: 'plant_cactus', ar: 261 / 380, cm: 15 }, fig: { f: 'plant_fig', ar: 409 / 639, cm: 92 }, catbed: { f: 'bed_cat', ar: 776 / 460, cm: 58 },
  art_calligraphy: { f: 'art_calligraphy', ar: 855 / 551, cm: 84 }, art_sunburst: { f: 'art_sunburst', ar: 873 / 874, cm: 62 }, lantern: { f: 'lamp_mosaic', ar: 463 / 952, cm: 34 },
  tv_flat: { f: 'tv_flat', ar: 687 / 558, cm: 118 },
  dog: { f: 'pet_dog', ar: 232 / 173, cm: 76 }, cat: { f: 'pet_cat', ar: 115 / 183, cm: 23.75 }, rabbit: { f: 'pet_rabbit', ar: 120 / 142, cm: 22 },
  turtle: { f: 'pet_turtle', ar: 147 / 113, cm: 28 }, bird: { f: 'pet_bird', ar: 139 / 217, cm: 32 }, fish: { f: 'pet_fish', ar: 138 / 134, cm: 24 },
  clock: { f: 'h_clock', ar: 605 / 829, cm: 38 }, trophy: { f: 'h_trophy', ar: 650 / 812, cm: 16 }, art_print: { f: 'art_print', ar: 517 / 677, cm: 50 },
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
  shelf?: string; fig?: boolean; lava?: boolean; cat?: boolean; cactus?: boolean; lantern?: boolean; tulips?: boolean; teaset?: boolean; clock?: boolean; trophy?: boolean; debug?: boolean;
  /** living pets' kinds, in the player's list order: at most one of a kind and three in all are drawn (the rest stay in the list) */
  pets?: string[]; tag?: string; label?: string };
/** Salonun tüm yerleşim kararları (ekran koordinatı, ölçek, montaj yüzeyi). Çizim ve kural kapısı testi aynı sonucu kullanır. */
export function salonLayout({ sofa = 'sofa_velvet', tv: tvK = 'tv_tube', lampK = 'lamp', artK = 'art', shelf, fig, lava, cat, cactus, lantern = true, tulips = true, clock, trophy, pets = [] }: SalonCfg) {
  const pr = DECOR[sofa ?? 'sofa_basic'];
  // ORTA PLAN
  const so = box(sofa ?? 'sofa_basic', 615, Y_SOFA);   // kanepe yoksa yerleşim yine onun ölçüsüne göre
  const sideT = box('side', 0, 460); sideT.x = so.x - so.w / 2 - sideT.w / 2 + 16;
  const vase = box('tulips', sideT.x - 4, at(sideT, 0.11), dz(460));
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
  // LAV LAMBASI: konsolun üst yüzeyinde TV'nin sağında
  const lv = lava ? box('lava', con.x + con.w * 0.36, at(con, 0.1), dz(458)) : null;
  // KAKTÜS: pencere denizliğinde (sill y=276), kanepe arkalığı alt kenarını örtebilir
  const ca = cactus ? box('cactus', 748, 276, 1) : null;
  // KEDİ YATAĞI: ön plan sağ, lambader ışığının altında
  const cb = cat ? box('catbed', 890, 552) : null;
  // KUŞ KAFESİ: pencerenin sol yanında tavan kancasından asılı (kuşlar ışığı sever), kanepe arkalığının üstünde kalır
  const petOrder = [...new Set(pets)];
  /* DESTEK YÜZEYLERİ: her küçük eşya yalnız sığdığı bir yüzeye, kenarlardan pay bırakılarak konur; sığmayan çizilmez.
     Konsol: TV'nin iki yanındaki boş uçlar (TV yoksa orta da boş). Yan sehpa: lale yoksa. Duvara asma yok. */
  const cL = con.x - con.w * 0.48, cR = con.x + con.w * 0.48;
  // GÜVENLİ ALAN: yüzey kenarından EDGE, TV/çay tepsisi gibi komşudan GAP kadar içeride (3 cm / 3 cm)
  const conTop = at(con, 0.1), tvW = tvK === 'tv_tube' ? tv.w : tvK === 'tv_flat' ? con.w * 0.8 : 0;
  /* KUŞ KAFESİ: tavan kancasından asılı, duvarın önünde. Sırayla denenen kanca yerleri; pencere, tablo, avize, lambader başlığı,
     raf ve incirle kesişen yer atlanır. Hiçbiri uymazsa kafes yalnız listede kalır. */
  const lanBox = { x: 356, w: F.lantern.cm * PX, h: F.lantern.cm * PX / F.lantern.ar, y: 8 + F.lantern.cm * PX / F.lantern.ar };
  const WINDOW = { L: 540, R: 786, T: 0, B: 282 };
  const rect = (q: { x: number; y: number; w: number; h: number }, pad = 10) => ({ L: q.x - q.w / 2 - pad, R: q.x + q.w / 2 + pad, T: q.y - q.h - pad, B: q.y + pad });
  const cage = () => {
    const blocks = [WINDOW, ...[artK && art, lantern && lanBox, lampK && { ...lamp, h: lamp.h * 0.3, y: lamp.y - lamp.h * 0.7 }, sh, fg].filter(Boolean).map((q) => rect(q as B))];
    for (const x of [462, 118, 840]) {
      const q = box('bird', x, 214, 1), r = rect(q, 0);
      if (!blocks.some((o) => o.L < r.R && r.L < o.R && o.T < r.B && r.T < o.B)) return q;
    }
    return null;
  };
  const run = (tvX: number) => {
  const spots: Spot[] = [];
  const tvHalf = tvW / 2;
  // sol uç TV'nin solunda kalan boşluk (TV sola yaslanınca yok olur)
  if (!lava) spots.push({ id: 'konsol-sağ', L: tvX + tvHalf + GAP, R: cR - EDGE, y: conTop, s: dz(458) });
  if (tvX - tvHalf - GAP - (cL + EDGE) > 0) spots.push({ id: 'konsol-sol', L: cL + EDGE, R: tvX - tvHalf - GAP, y: conTop, s: dz(458) });
  if (!tvK) spots.push({ id: 'konsol-orta', L: con.x - con.w * 0.22, R: con.x + con.w * 0.22, y: conTop, s: dz(458) });
  if (!tulips) spots.push({ id: 'yan-sehpa', L: sideT.x - sideT.w * 0.42 + EDGE, R: sideT.x + sideT.w * 0.42 - EDGE, y: at(sideT, 0.11), s: dz(460) });
  const onTop: (B & { on: string })[] = [];
  const place = (k: string, prefer: string[]) => {
    for (const sid of prefer) {
      const i = spots.findIndex((q) => q.id === sid); if (i < 0) continue;
      const q = spots[i], w = F[k].cm * PX * q.s;
      if (w > q.R - q.L) continue;   // güvenli alan zaten kenar ve komşu payını içeriyor
      spots.splice(i, 1); onTop.push({ ...box(k, (q.L + q.R) / 2, q.y, q.s), on: q.id }); return true;
    }
    return false;
  };
  // yadigârlar önce (saat geniş yüzey ister, kupa küçük); fanus hayvan sırası gelince kalan yüzeylerden birine
  if (clock) place('clock', ['konsol-orta', 'yan-sehpa', 'konsol-sol', 'konsol-sağ']);
  if (trophy) place('trophy', ['konsol-sol', 'konsol-sağ', 'yan-sehpa', 'konsol-orta']);
  /* YERDEKİ HAYVANLAR: tür başına bir tane (aynı modelin kopyası klon gibi durur), sahnede en çok 3 hayvan; gerisi listede.
     Her türün sırayla denenen doğal yerleri var; yer dolu ya da başka bir şeyin footprint'iyle çakışıyorsa sıradakine geçer. */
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
  // listedeki sırayla ilk 3 tür; kuş pencere yanındaki kafeste, balık bir destek yüzeyindeki fanusta, kedi önce yatağında, sonra kanepede
  let shown = 0, brd: B | null = null;
  for (const k of petOrder) {
    if (shown >= 3) break;
    if (k === 'bird') { brd = cage(); if (brd) shown++; continue; }
    if (k === 'fish') { if (place('fish', ['konsol-sağ', 'konsol-sol', 'konsol-orta', 'yan-sehpa'])) shown++; continue; }   // orta sehpada tek başına süs gibi duruyordu: oraya konmaz
    if (k === 'cat' && cb) { pf.push({ ...box('cat', cb.x - 2, cb.y - cb.h * 0.2, dz(cb.y)), k, inBed: true }); shown++; continue; }
    if (k === 'cat' && sofa) {   // minderin üstünde, yastığın olmadığı tarafta
      pf.push({ ...box('cat', so.x - so.w / 2 + pr.catU * so.w, at(so, pr.seat[0] + 0.4 * (pr.seat[1] - pr.seat[0])), dz(Y_SOFA)), k, onSeat: true }); shown++; continue;
    }
    for (const [x, y] of SPOTS[k] ?? []) { const q = box(k, x, y); if (clash(q)) continue; taken.push(foot(q)); pf.push({ ...q, k }); shown++; break; }
  }
  pf.sort((a, c) => a.y - c.y);
  const want = (clock ? 1 : 0) + (trophy ? 1 : 0) + (petOrder.slice(0, 3).includes('fish') ? 1 : 0);
  const got = onTop.length;
  return { spots, onTop, pf, brd, missing: want - got };
  };
  /* TV KAYDIRMA: tüplü TV konsolun ortasındayken iki uç da dar kalır (saat, fanus sığmaz). Yüzeye sığmayan bir yadigâr ya da fanus
     varsa TV konsolun sol ucuna yaslanır (kenar payıyla) ve sağ uç tek geniş yüzey olur. Daha çok eşya yerleşirse bu düzen seçilir;
     eşitlikte V4'ün ortalı düzeni kalır. */
  let lay = run(con.x), tvShift = false;
  if (lay.missing > 0 && tvK === 'tv_tube' && !lava) {
    const alt = run(cL + EDGE + tv.w / 2);
    if (alt.missing < lay.missing) { lay = alt; tvShift = true; }
  }
  if (tvShift) tv.x = cL + EDGE + tv.w / 2;
  const { spots, onTop, pf, brd } = lay;
  return { pr, so, sideT, vase, lamp, con, tv, tvf, art, sh, cof, fg, lv, ca, cb, spots, onTop, pf, brd, tvShift, EDGE, GAP, cL, cR, conTop, WINDOW, lanBox, petOrder };
}

export function Salon({ wall, floor, sofa = 'sofa_velvet', tv: tvK = 'tv_tube', w = 1024, rugK = 'rug', lampK = 'lamp', artK = 'art', shelf, fig, lava, cat, cactus, lantern = true, tulips = true, teaset = true, clock, trophy, pets = [], tag = '', label, debug }: SalonCfg) {
  const id = (sofa ?? 'none') + w + tag;   // filtre/mask id'leri sayfada çakışmasın
  const L = salonLayout({ sofa, tv: tvK, lampK, artK, shelf, fig, lava, cat, cactus, lantern, tulips, clock, trophy, pets });
  const { pr, so, sideT, vase, lamp, con, tv, tvf, art, sh, cof, fg, lv, ca, cb, spots, onTop, pf, brd } = L;
  const shade = (q: B) => <image href={sceneUrl(F[q.k].f + '-golge')} x={q.x - q.w * 0.6} y={q.y - q.h} width={q.w * 1.2} height={q.h * 1.2} />;
  // minderdeki kedinin gölgesi minderin üst yüzeyinde kalır: ön yüze ya da zemine taşmaz
  const seatClip = <clipPath id={`seat${id}`}><rect x={so.x - so.w / 2} y={at(so, pr.seat[0] - 0.06)} width={so.w} height={at(so, pr.seat[1]) - at(so, pr.seat[0] - 0.06)} /></clipPath>;
  const petImg = (q: B & { inBed?: boolean; onSeat?: boolean }) => q.inBed ? img(q)
    : q.onSeat ? <g>{seatClip}<g clip-path={`url(#seat${id})`}>{shade(q)}</g>{img(q)}</g> : <g>{shade(q)}{img(q)}</g>;
  // ÖN PLAN
  const rug = box(rugK ?? 'rug', so.x - 25, 563, 1.08);
  const tea = box('teaset', cof.x - 22, at(cof, 0.215), dz(548));   // sahne varyantı: tepsili, sehpa perspektifinde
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
    {ca && <><ellipse cx={ca.x + 4} cy={ca.y - 1} rx={ca.w * 0.42} ry={2.2} fill="#12060f" opacity={0.6} filter="url(#tiny)" />{img(ca)}</>}
    {sh && <><rect x={sh.x - sh.w * 0.45 + 8} y={sh.y - sh.h + 8} width={sh.w * 0.9} height={sh.h * 0.95} rx={14} fill="#1a0b1e" opacity={0.3} filter="url(#wall)" />
      <ellipse cx={sh.x + 6} cy={sh.y - 3} rx={sh.w * 0.5} ry={7} fill="#1a0b1e" opacity={0.5} filter="url(#soft)" />{feet(sh, [0.08, 0.92], 8)}{img(sh)}</>}
    {sofa && <rect x={so.x - so.w * 0.44 + 10} y={so.y - so.h * 0.92 + 8} width={so.w * 0.9} height={so.h * 0.7} rx={30} fill="#1a0b1e" opacity={0.28} filter="url(#wall)" />}
    {tvK && <rect x={con.x - con.w * 0.45 + 8} y={tv.y - tv.h + 6} width={con.w * 0.9} height={tv.h + con.h * 0.6} rx={20} fill="#1a0b1e" opacity={0.22} filter="url(#wall)" />}
    {/* 3 ORTA PLAN */}
    <ellipse cx={con.x + 6} cy={con.y - 3} rx={con.w * 0.5} ry={8} fill="#1a0b1e" opacity={0.45} filter="url(#soft)" />{feet(con, [0.11, 0.89], 9)}{tvK === 'tv_flat' ? img(tvf) : img(con)}
    {tvK === 'tv_tube' && <><ellipse cx={tv.x + 5} cy={tv.y - 1} rx={tv.w * 0.42} ry={3.5} fill="#12060f" opacity={0.55} filter="url(#tiny)" />{img(tv)}</>}
    {lv && <><ellipse cx={lv.x} cy={lv.y - lv.h * 0.5} rx={70} ry={78} fill="url(#lava)" style="mix-blend-mode:screen" /><ellipse cx={lv.x - 6} cy={lv.y + 2} rx={44} ry={7} fill="#FF8FC0" opacity={0.3} filter="url(#tiny)" style="mix-blend-mode:screen" /><ellipse cx={lv.x + 3} cy={lv.y - 1} rx={lv.w * 0.5} ry={2.5} fill="#12060f" opacity={0.6} filter="url(#tiny)" />{img(lv)}</>}
    {onTop.map(t => <g>{shade(t)}{img(t)}</g>)}
    <ellipse cx={sideT.x + 6} cy={sideT.y - 3} rx={sideT.w * 0.5} ry={7} fill="#1a0b1e" opacity={0.45} filter="url(#soft)" />{feet(sideT, [0.1, 0.9], 7)}{img(sideT)}
    {/* vaz: üst yüzeyde ağırlık, gölge sağ alta (ışık sol üstten) */}
    {tulips && <><ellipse cx={vase.x + 5} cy={vase.y - 1.5} rx={vase.w * 0.36} ry={3.2} fill="#12060f" opacity={0.6} filter="url(#tiny)" />{img(vase)}</>}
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
    {pf.filter(p => p.y >= cof.y && !p.inBed).map(petImg)}
    {/* 5 TAVAN */}
    {/* tavan kancası + zincir kafesin halkasına kadar iner (kopukluk yok); gölge duvara düşer, zemine değil */}
    {brd && <><path d={`M${brd.x - 8} 2h16`} stroke="#5a4123" stroke-width="5" stroke-linecap="round" /><path d={`M${brd.x} 2V${brd.y - brd.h + 3}`} stroke="#8a6a3a" stroke-width="2.4" stroke-dasharray="3 1.2" />
      {dark(brd, 6, 9, 0.35)}{img(brd)}</>}
    {debug && <Debug items={[...onTop.map(t => ({ ...t, kind: 'yüzeyde · ' + t.on })), ...pf.map(p => ({ ...p, kind: p.inBed ? 'yatakta' : 'zemin' })), ...[so, sideT, con, cof, lamp, sh, fg, cb].filter(Boolean).map(q => ({ ...q!, kind: 'mobilya' }))]} spots={spots} />}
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
export function salonFrom(owned: Record<string, string | undefined>, heirlooms: string[], petKinds: string[] = []): SalonCfg {
  const lamp = owned.lamp, plant = owned.plant, sofa = owned.sofa ?? null;
  const scandi = sofa === 'sofa_linen';   // approved İskandinav variant: cream wall + light oak floor (code tint)
  return {
    sofa, tv: (owned.tv as 'tv_tube' | 'tv_flat' | undefined) ?? null,
    artK: (owned.art && ART[owned.art]) || null, rugK: (owned.rug && RUG[owned.rug]) || null,
    lampK: lamp === 'lamp_brass' ? 'lamp' : lamp === 'lamp_paper' ? 'lamp_paper' : null,
    lava: lamp === 'lamp_lava', lantern: lamp === 'lamp_mosaic',
    shelf: owned.shelf, tulips: plant === 'plant_tulips', cactus: plant === 'plant_cactus', fig: plant === 'plant_fig',
    cat: owned.petbed === 'bed_cat', teaset: heirlooms.includes('teaset'),
    clock: heirlooms.includes('clock'), trophy: heirlooms.includes('trophy'), pets: petKinds.filter((k) => k !== 'horse'),
    wall: scandi ? 'cream' : undefined, floor: scandi ? 'oak' : undefined,
  };
}
