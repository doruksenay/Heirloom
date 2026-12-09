import { sceneUrl } from './assets';
/**
 * The living room (Golden Scene "Salon V4", approved 9.5/10): a hand-composed scene, ported from itemlab/sahne5.tsx.
 * Anchors: sofa centre, side table + vase left of it, console + TV + wall art left, floor lamp right of the sofa,
 * shelf in the right corner, fig in the front-left corner, cactus on the window sill, cat bed front right,
 * coffee table + tea set in front. Do not re-compose: Doruk approved this layout.
 */
const PX = 1.95;          // kanepe derinliğinde 1 cm = 1.95 px (yakın kamera)
const Y_SOFA = 468;       // orta plan taban çizgisi
const dz = (y: number) => 1 + (y - Y_SOFA) * 0.0024;   // önde duran büyür
const F: Record<string, { f: string; ar: number; cm: number; top?: number }> = {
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
  dog: { f: 'pet_dog', ar: 232 / 173, cm: 76 }, cat: { f: 'pet_cat', ar: 115 / 183, cm: 30 }, rabbit: { f: 'pet_rabbit', ar: 120 / 142, cm: 30 },
  turtle: { f: 'pet_turtle', ar: 147 / 113, cm: 32 }, bird: { f: 'pet_bird', ar: 139 / 217, cm: 38 }, fish: { f: 'pet_fish', ar: 138 / 134, cm: 24 },
  clock: { f: 'h_clock', ar: 605 / 829, cm: 38 }, piano: { f: 'h_piano', ar: 713 / 781, cm: 150 }, trophy: { f: 'h_trophy', ar: 650 / 812, cm: 19 }, art_print: { f: 'art_print', ar: 517 / 677, cm: 50 },
};
type B = { x: number; y: number; w: number; h: number; k: string };
const box = (k: string, x: number, y: number, s = dz(y)): B => { const w = F[k].cm * PX * s; return { k, x, y, w, h: w / F[k].ar }; };

/** her kanepe için dekorasyon profili: oturma minderinin üst yüzeyi, ön yüzü, ayak noktaları, uyumlu yastık yerleşimi */
type Prof = { seatTop: number; front: number; feet: number[]; pillow?: { u: number; rot: number; cm: number } };
const DECOR: Record<string, Prof> = {
  sofa_velvet: { seatTop: 0.49, front: 0.555, feet: [0.13, 0.87], pillow: { u: 0.745, rot: 7, cm: 46 } },
  sofa_basic: { seatTop: 0.50, front: 0.585, feet: [0.06, 0.94], pillow: { u: 0.215, rot: -10, cm: 46 } },
  sofa_linen: { seatTop: 0.55, front: 0.62, feet: [0.08, 0.92] },   // kendi turuncu yastığı var: ek yastık yok
  sofa_sedir: { seatTop: 0.62, front: 0.68, feet: [0.12, 0.88] },   // yastıkları kendi üstünde: ek yastık yok
};
const at = (b: B, f: number) => b.y - b.h + b.h * f;                 // görselin içindeki bir yüksekliğe karşılık gelen sahne y'si
const Foot = ({ x, y, r = 10, o = 0.6 }: { x: number; y: number; r?: number; o?: number }) =>
  <ellipse cx={x + 2} cy={y - 1} rx={r} ry={r * 0.32} fill="#12060f" opacity={o} filter="url(#tiny)" />;
const feet = (b: B, us: number[], r?: number, o?: number) => us.map(u => <Foot x={b.x - b.w / 2 + u * b.w} y={b.y - 1} r={r} o={o} />);
const href = (k: string) => sceneUrl(F[k].f);
const WALLS: Record<string, string> = {"cream": "0.437 0.623 0.116 0 0.510  0.290 0.691 0.106 0 0.440  0.251 0.493 0.212 0 0.326  0 0 0 1 0", "sage": "0.430 0.552 0.103 0 0.170  0.306 0.752 0.112 0 0.238  0.268 0.527 0.248 0 0.187  0 0 0 1 0", "dustyblue": "0.405 0.501 0.093 0 0.136  0.281 0.702 0.103 0 0.170  0.319 0.627 0.267 0 0.255  0 0 0 1 0"};
const FLOORS: Record<string, string> = {"oak": "0.510 0.413 0.077 0 0.329  0.189 0.672 0.069 0 0.231  0.157 0.310 0.358 0 0.105  0 0 0 1 0"};
/** null = that slot is empty (nothing drawn); the console, side and coffee tables are fixed room props */
export type SalonCfg = { wall?: string; floor?: string; sofa?: string | null; tv?: 'tv_tube' | 'tv_flat' | null; w?: number; rugK?: string | null; lampK?: string | null; artK?: string | null;
  shelf?: string; fig?: boolean; lava?: boolean; cat?: boolean; cactus?: boolean; lantern?: boolean; tulips?: boolean; teaset?: boolean; clock?: boolean; piano?: boolean; trophy?: boolean;
  /** living pets by kind (at most 2 of a kind are drawn); the horse lives in the garden */
  pets?: Partial<Record<'dog' | 'cat' | 'rabbit' | 'turtle' | 'bird' | 'fish', number>>; tag?: string; label?: string };
export function Salon({ wall, floor, sofa = 'sofa_velvet', tv: tvK = 'tv_tube', w = 1024, rugK = 'rug', lampK = 'lamp', artK = 'art', shelf, fig, lava, cat, cactus, lantern = true, tulips = true, teaset = true, clock, piano, trophy, pets = {}, tag = '', label }: SalonCfg) {
  const id = (sofa ?? 'none') + w + tag;   // filtre/mask id'leri sayfada çakışmasın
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
  // PİYANO: sağ köşe (aynalanmış, klavye odaya bakar), çerçeve kırpar; raf varsa sol köşeye geçer, lambader önünde kalır
  const pia = piano ? box('piano', 1024 - 150 * PX * dz(452) / 2 + 70, 452) : null;
  if (sh && pia) sh.x = sh.w / 2 - 70;
  else if (sh) { lamp.x = so.x + so.w / 2 + lamp.w / 2 - 30; sh.x = lamp.x + lamp.w / 2 - 12 + sh.w / 2; }
  // İNCİR: sol köşe, konsolun önünde (derinlik)
  const fg = fig ? box('fig', 52, 478) : null;
  // LAV LAMBASI: konsolun üst yüzeyinde TV'nin sağında
  const lv = lava ? box('lava', con.x + con.w * 0.36, at(con, 0.1), dz(458)) : null;
  // KAKTÜS: pencere denizliğinde (sill y=276), kanepe arkalığı alt kenarını örtebilir
  const ca = cactus ? box('cactus', 748, 276, 1) : null;
  // KEDİ YATAĞI: ön plan sağ, lambader ışığının altında
  const cb = cat ? box('catbed', 890, 552) : null;
  // DUVAR SAATİ: pencereyle tablo arasındaki boş duvar; KUŞ KAFESİ: sağ üst köşede tavandan asılı
  const clk = clock ? box('clock', 478, 205, 1) : null;
  const brd = (pets.bird ?? 0) > 0 ? box('bird', 950, 150, 1) : null;
  // KONSOL ÜSTÜ: TV ortada; uçlara lav lambası, akvaryum, kupa (sığmayan kupa piyanonun ya da yan sehpanın üstüne)
  const eu = tvK === 'tv_flat' ? 0.43 : 0.36;   // düz TV konsolu neredeyse kaplar: uçlara daha yakın
  const ends = [con.x + con.w * eu, con.x - con.w * eu].filter((_, i) => !(i === 0 && lava));
  const onTop: B[] = [];
  const put = (k: string) => { const x = ends.shift(); if (x != null) onTop.push(box(k, x, at(con, 0.1), dz(458))); return x != null; };
  if ((pets.fish ?? 0) > 0) put('fish');
  if (trophy && !put('trophy')) {
    if (pia) onTop.push(box('trophy', pia.x - pia.w * 0.12, at(pia, 0.04), dz(452)));
    else if (!tulips) onTop.push(box('trophy', sideT.x, at(sideT, 0.11), dz(460)));
  }
  // YERDEKİ HAYVANLAR: köpek sol önde, kedi yan sehpanın önünde (kedi yatağı varsa ilk kedi yatağında), tavşan lambader dibinde, kaplumbağa önde
  const two = (n?: number) => Math.min(2, n ?? 0);
  const pf: { b: B; flip?: boolean }[] = [];
  const dogs = two(pets.dog), cats = two(pets.cat);
  if (dogs > 0) pf.push({ b: box('dog', 150, 548) });
  if (dogs > 1) pf.push({ b: box('dog', 335, 566), flip: true });
  for (let i = 0; i < cats; i++) pf.push(i === 0 && cb ? { b: box('cat', cb.x + 4, cb.y - 14) } : { b: box('cat', i === 0 ? 425 : 300, i === 0 ? 506 : 518), flip: i === 1 });
  if ((pets.rabbit ?? 0) > 0) pf.push({ b: box('rabbit', 790, 498) });
  if ((pets.turtle ?? 0) > 0) pf.push({ b: box('turtle', 765, 562) });
  pf.sort((a, c) => a.b.y - c.b.y);
  const petImg = ({ b: p, flip }: { b: B; flip?: boolean }) => <g>
    <ellipse cx={p.x + 4} cy={p.y - 2} rx={p.w * 0.42} ry={Math.max(3, p.w * 0.05)} fill="#12060f" opacity={0.5} filter="url(#tiny)" />
    {flip ? <g transform={`translate(${2 * p.x} 0) scale(-1 1)`}>{img(p)}</g> : img(p)}</g>;
  // ÖN PLAN
  const rug = box(rugK ?? 'rug', so.x - 25, 563, 1.08);
  const cof = box('coffee', so.x - 28, 548);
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
    {pia && <><rect x={pia.x - pia.w * 0.45 + 8} y={pia.y - pia.h + 8} width={pia.w * 0.9} height={pia.h * 0.9} rx={14} fill="#1a0b1e" opacity={0.3} filter="url(#wall)" />
      <ellipse cx={pia.x + 6} cy={pia.y - 3} rx={pia.w * 0.5} ry={8} fill="#1a0b1e" opacity={0.5} filter="url(#soft)" /><g transform={`translate(${2 * pia.x} 0) scale(-1 1)`}>{img(pia)}</g></>}
    {clk && <>{dark(clk, 5, 7, 0.5)}{img(clk)}</>}
    {sofa && <rect x={so.x - so.w * 0.44 + 10} y={so.y - so.h * 0.92 + 8} width={so.w * 0.9} height={so.h * 0.7} rx={30} fill="#1a0b1e" opacity={0.28} filter="url(#wall)" />}
    {tvK && <rect x={con.x - con.w * 0.45 + 8} y={tv.y - tv.h + 6} width={con.w * 0.9} height={tv.h + con.h * 0.6} rx={20} fill="#1a0b1e" opacity={0.22} filter="url(#wall)" />}
    {/* 3 ORTA PLAN */}
    <ellipse cx={con.x + 6} cy={con.y - 3} rx={con.w * 0.5} ry={8} fill="#1a0b1e" opacity={0.45} filter="url(#soft)" />{feet(con, [0.11, 0.89], 9)}{tvK === 'tv_flat' ? img(tvf) : img(con)}
    {tvK === 'tv_tube' && <><ellipse cx={tv.x + 5} cy={tv.y - 1} rx={tv.w * 0.42} ry={3.5} fill="#12060f" opacity={0.55} filter="url(#tiny)" />{img(tv)}</>}
    {lv && <><ellipse cx={lv.x} cy={lv.y - lv.h * 0.5} rx={70} ry={78} fill="url(#lava)" style="mix-blend-mode:screen" /><ellipse cx={lv.x - 6} cy={lv.y + 2} rx={44} ry={7} fill="#FF8FC0" opacity={0.3} filter="url(#tiny)" style="mix-blend-mode:screen" /><ellipse cx={lv.x + 3} cy={lv.y - 1} rx={lv.w * 0.5} ry={2.5} fill="#12060f" opacity={0.6} filter="url(#tiny)" />{img(lv)}</>}
    {onTop.map(t => <><ellipse cx={t.x + 3} cy={t.y - 1} rx={t.w * 0.45} ry={2.5} fill="#12060f" opacity={0.6} filter="url(#tiny)" />{img(t)}</>)}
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
    {cb && <><ellipse cx={cb.x + 6} cy={cb.y - 6} rx={cb.w * 0.47} ry={9} fill="#12060f" opacity={0.5} filter="url(#soft)" />{img(cb)}</>}
    {pf.filter(p => p.b.y < cof.y).map(petImg)}
    <ellipse cx={cof.x + 8} cy={cof.y - 4} rx={cof.w * 0.5} ry={12} fill="#1a0b1e" opacity={0.45} filter="url(#soft)" />{feet(cof, [0.07, 0.93], 9)}{img(cof)}
    {teaset && <><ellipse cx={tea.x + 6} cy={tea.y - 4} rx={tea.w * 0.47} ry={5} fill="#12060f" opacity={0.55} filter="url(#tiny)" />{img(tea)}</>}
    {pf.filter(p => p.b.y >= cof.y).map(petImg)}
    {/* 5 TAVAN */}
    {brd && <><path d={`M${brd.x} 0V${brd.y - brd.h + 4}`} stroke="#8a6a3a" stroke-width="2.5" />{img(brd)}</>}
    {lantern && <><path d={`M${lan.x} 0v10`} stroke="#8a6a3a" stroke-width="3" />
    <image href={href('lantern')} x={lan.x - lan.w / 2} y={8} width={lan.w} height={lanH} /></>}
    {/* 6 ORTAK IŞIK: aynı ışık, vinyet ve gren bütün katmanların üstünde, sahneyi tek resim gibi bağlar */}
    {lampK && <ellipse cx={lamp.x} cy={shadeY + 60} rx={170} ry={200} fill="url(#lglow)" opacity={0.35} style="mix-blend-mode:soft-light" />}
    <rect width="1024" height="572" fill="url(#key)" style="mix-blend-mode:soft-light" />
    <rect width="1024" height="572" fill="url(#vig)" style="mix-blend-mode:multiply" />
    <rect width="1024" height="572" filter={`url(#grain${id})`} opacity={0.07} style="mix-blend-mode:overlay" />
  </svg>;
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
    clock: heirlooms.includes('clock'), piano: heirlooms.includes('piano'), trophy: heirlooms.includes('trophy'),
    pets: Object.fromEntries((['dog', 'cat', 'rabbit', 'turtle', 'bird', 'fish'] as const).map((k) => [k, petKinds.filter((x) => x === k).length])),
    wall: scandi ? 'cream' : undefined, floor: scandi ? 'oak' : undefined,
  };
}
