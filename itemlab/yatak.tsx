import { render } from 'preact';
/* Yatak odası: salonla aynı oda kabuğu (pencere, ışık, ölçek), duvar ve zemin kodla değişir. Dev sayfası. */
const S = '/itemlab/scene/';
const PX = 1.95, Y0 = 468;
const dz = (y: number) => 1 + (y - Y0) * 0.0024;
const F: Record<string, { f: string; ar: number; cm: number; top?: number }> = {
  bed_platform: { f: 'bed_platform', ar: 933 / 407, cm: 215 }, bed_mattress: { f: 'bed_mattress', ar: 944 / 319, cm: 200 },
  bed_water: { f: 'bed_water', ar: 929 / 410, cm: 220 },
  desk_oak: { f: 'desk_oak', ar: 532 / 433, cm: 112 }, desk_fold: { f: 'desk_fold', ar: 540 / 423, cm: 105 }, desk_inlay: { f: 'desk_inlay', ar: 532 / 486, cm: 112 },
  petbed_basket: { f: 'petbed_basket', ar: 775 / 462, cm: 62 }, bed_cat: { f: 'bed_cat', ar: 776 / 460, cm: 58 },
  side: { f: 'table_side', ar: 576 / 390, cm: 50, top: 0.07 },
  lava: { f: 'lamp_lava', ar: 217 / 620, cm: 14 }, cactus: { f: 'plant_cactus', ar: 261 / 380, cm: 15 }, tulips: { f: 'plant_tulips', ar: 514 / 847, cm: 30 },
  lamp_paper: { f: 'lamp_paper', ar: 222 / 582, cm: 52 }, lamp_brass: { f: 'lamp_brass', ar: 272 / 905, cm: 46 },
  rug_kilim: { f: 'rug_kilim', ar: 1007 / 194, cm: 280 }, rug_wool: { f: 'rug_wool', ar: 1007 / 195, cm: 280 }, rug_shag: { f: 'rug_shag', ar: 975 / 204, cm: 270 },
  art_print: { f: 'art_print', ar: 517 / 677, cm: 46 }, art_botanical: { f: 'art_botanical', ar: 581 / 759, cm: 44 },
  art_sunburst: { f: 'art_sunburst', ar: 873 / 874, cm: 58 }, art_calligraphy: { f: 'art_calligraphy', ar: 855 / 551, cm: 80 },
  lantern: { f: 'lamp_mosaic', ar: 463 / 952, cm: 34 }, shelf_walnut: { f: 'shelf_walnut', ar: 345 / 527, cm: 105 },
};
const WALLS: Record<string, string> = {"cream": "0.437 0.623 0.116 0 0.510  0.290 0.691 0.106 0 0.440  0.251 0.493 0.212 0 0.326  0 0 0 1 0", "sage": "0.397 0.545 0.102 0 0.290  0.304 0.717 0.111 0 0.370  0.264 0.519 0.217 0 0.290  0 0 0 1 0", "dustyblue": "0.384 0.519 0.097 0 0.211  0.290 0.691 0.106 0 0.282  0.317 0.623 0.236 0 0.396  0 0 0 1 0", "dusk": "0.545 0.384 0.072 0 0.143  0.195 0.734 0.072 0 0.117  0.205 0.403 0.425 0 0.156  0 0 0 1 0"};
const FLOORS: Record<string, string> = {"oak": "0.510 0.413 0.077 0 0.329  0.189 0.672 0.069 0 0.231  0.157 0.310 0.358 0 0.105  0 0 0 1 0"};

type B = { k: string; x: number; y: number; w: number; h: number };
const box = (k: string, x: number, y: number, s = dz(y)): B => { const w = F[k].cm * PX * s; return { k, x, y, w, h: w / F[k].ar }; };
const at = (b: B, f: number) => b.y - b.h + b.h * f;
const href = (k: string) => S + F[k].f + '-master.png';
type Cfg = { tag: string; wall?: string; floor?: string; bed: string; desk: string; art: string; rug?: string; pet: string; night?: string; lamp?: string; lantern?: boolean; shelf?: boolean };
function Yatak({ c, w = 1024 }: { c: Cfg; w?: number }) {
  const id = c.tag + w;
  const bed = box(c.bed, 650, 482);
  const ns = box('side', bed.x - bed.w / 2 - box('side', 0, 470).w / 2 + 12, 470);        // komodin başucunda, karyolanın arkasına hafif girer
  const nt = c.night ? box(c.night, ns.x - 2, at(ns, 0.09), dz(470)) : null;
  const dk = box(c.desk, 165, 472);
  const art = box(c.art, dk.x + 6, 0, 1); art.y = dk.y - dk.h - art.h / 2 - 22;
  const rug = c.rug ? box(c.rug, 600, 564, 1.06) : null;
  const pet = box(c.pet, 905, 552);
  const lmp = c.lamp ? box(c.lamp, 0, 474) : null; if (lmp) lmp.x = Math.min(bed.x + bed.w / 2 + lmp.w / 2 + 6, 1024 - lmp.w / 2 - 6);
  const sh = c.shelf ? box('shelf_walnut', 0, 462) : null; if (sh) { sh.x = 1024 - sh.w * 0.4; }
  const lanW = F.lantern.cm * PX, lanH = lanW / F.lantern.ar, lanX = 380;
  const img = (b: B) => <image href={href(b.k)} x={b.x - b.w / 2} y={b.y - b.h} width={b.w} height={b.h} />;
  const sh0 = (b: B, o = 0.5, r = 0.035) => <ellipse cx={b.x + 6} cy={b.y - 3} rx={b.w * 0.49} ry={Math.max(4, b.w * r)} fill="#1a0b1e" opacity={o} filter="url(#soft)" />;
  const foot = (b: B, us: number[], r = 8) => us.map(u => <ellipse cx={b.x - b.w / 2 + u * b.w + 2} cy={b.y - 1} rx={r} ry={r * 0.32} fill="#12060f" opacity={0.6} filter="url(#tiny)" />);
  return <svg viewBox="0 0 1024 572" width={w} style="display:block">
    <defs>
      <filter id="soft" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="6" /></filter>
      <filter id="tiny" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="2" /></filter>
      <filter id="wall" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14" /></filter>
      <filter id={`blur5${id}`} x="-30%" y="-30%" width="160%" height="160%"><feColorMatrix type="matrix" values="0 0 0 0 0.07  0 0 0 0 0.02  0 0 0 0 0.08  0 0 0 1 0" /><feGaussianBlur stdDeviation={5} /></filter>
      {c.wall && <><mask id={`wc${id}`} maskUnits="userSpaceOnUse"><image href={S + 'wallmask.png'} width="1024" height="572" /></mask><filter id={`w${id}`}><feColorMatrix type="matrix" values={WALLS[c.wall]} /></filter></>}
      {c.floor && <><clipPath id={`fc${id}`}><rect y="398" width="1024" height="174" /></clipPath><filter id={`f${id}`}><feColorMatrix type="matrix" values={FLOORS[c.floor]} /></filter></>}
      <filter id={`grain${id}`}><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4" /><feColorMatrix type="saturate" values="0" /></filter>
      <radialGradient id="glow"><stop offset="0" stop-color="#FFB347" stop-opacity="0.45" /><stop offset="0.5" stop-color="#FF6B8B" stop-opacity="0.14" /><stop offset="1" stop-color="#FF6B8B" stop-opacity="0" /></radialGradient>
      <radialGradient id="lglow"><stop offset="0" stop-color="#FFC56E" stop-opacity="0.5" /><stop offset="1" stop-color="#FFB347" stop-opacity="0" /></radialGradient>
      <radialGradient id="lava"><stop offset="0" stop-color="#FF8FC0" stop-opacity="0.75" /><stop offset="0.45" stop-color="#FF6B8B" stop-opacity="0.22" /><stop offset="1" stop-color="#FF7AB0" stop-opacity="0" /></radialGradient>
      <radialGradient id="vig" cx="0.48" cy="0.45" r="0.75"><stop offset="0.55" stop-color="#1a0b1e" stop-opacity="0" /><stop offset="1" stop-color="#1a0b1e" stop-opacity="0.55" /></radialGradient>
      <linearGradient id="key" x1="0" y1="0" x2="1" y2="0.6"><stop offset="0" stop-color="#FFB27A" stop-opacity="0.22" /><stop offset="0.6" stop-color="#FFB27A" stop-opacity="0" /></linearGradient>
    </defs>
    <image href={S + 'salon-v3b.webp'} width="1024" height="572" />
    {c.wall && <image href={S + 'salon-v3b.webp'} width="1024" height="572" filter={`url(#w${id})`} mask={`url(#wc${id})`} />}
    {c.floor && <image href={S + 'salon-v3b.webp'} width="1024" height="572" filter={`url(#f${id})`} clip-path={`url(#fc${id})`} />}
    {c.lantern && <ellipse cx={lanX} cy={lanH * 0.75} rx={190} ry={170} fill="url(#glow)" style="mix-blend-mode:screen" />}
    {lmp && <ellipse cx={lmp.x} cy={lmp.y - lmp.h * 0.8} rx={150} ry={170} fill="url(#lglow)" style="mix-blend-mode:screen" />}
    {/* duvar */}
    <image href={href(art.k)} x={art.x - art.w / 2 + 5} y={art.y - art.h / 2 + 7} width={art.w} height={art.h} filter={`url(#blur5${id})`} opacity={0.5} />
    <image href={href(art.k)} x={art.x - art.w / 2} y={art.y - art.h / 2} width={art.w} height={art.h} />
    <rect x={bed.x - bed.w * 0.46 + 10} y={bed.y - bed.h * 0.95 + 8} width={bed.w * 0.92} height={bed.h * 0.8} rx={26} fill="#1a0b1e" opacity={0.26} filter="url(#wall)" />
    <rect x={dk.x - dk.w * 0.44 + 8} y={dk.y - dk.h + 10} width={dk.w * 0.88} height={dk.h * 0.7} rx={18} fill="#1a0b1e" opacity={0.2} filter="url(#wall)" />
    {/* orta plan, arkadan öne */}
    {sh && <>{sh0(sh)}{foot(sh, [0.1, 0.9])}{img(sh)}</>}
    {sh0(ns, 0.45)}{foot(ns, [0.1, 0.9], 7)}{img(ns)}
    {nt && <>{c.night === 'lava' && <ellipse cx={nt.x} cy={nt.y - nt.h * 0.5} rx={70} ry={78} fill="url(#lava)" style="mix-blend-mode:screen" />}<ellipse cx={nt.x + 4} cy={nt.y - 1.5} rx={nt.w * 0.42} ry={2.8} fill="#12060f" opacity={0.6} filter="url(#tiny)" />{img(nt)}</>}
    {sh0(dk, 0.45)}{foot(dk, [0.08, 0.92, 0.33, 0.67], 7)}{img(dk)}
    {rug && <>{sh0(rug, 0.2)}{c.rug === 'rug_shag' ? <g transform={`translate(0 ${rug.y}) scale(1 0.8) translate(0 ${-rug.y})`}>{img(rug)}</g> : img(rug)}</>}
    {lmp && <><ellipse cx={lmp.x + 4} cy={lmp.y - 3} rx={lmp.w * 0.42} ry={6} fill="#12060f" opacity={0.55} filter="url(#tiny)" />{img(lmp)}</>}
    {sh0(bed, 0.55, 0.03)}<ellipse cx={bed.x + 6} cy={bed.y - 2} rx={bed.w * 0.47} ry={4} fill="#12060f" opacity={0.55} filter="url(#tiny)" />{img(bed)}
    {/* ön plan */}
    {sh0(pet, 0.5, 0.06)}{img(pet)}
    {c.lantern && <><path d={`M${lanX} 0v10`} stroke="#8a6a3a" stroke-width="3" /><image href={href('lantern')} x={lanX - lanW / 2} y={8} width={lanW} height={lanH} /></>}
    {/* ortak ışık */}
    {lmp && <ellipse cx={lmp.x} cy={lmp.y - lmp.h * 0.7} rx={170} ry={200} fill="url(#lglow)" opacity={0.35} style="mix-blend-mode:soft-light" />}
    <rect width="1024" height="572" fill="url(#key)" style="mix-blend-mode:soft-light" />
    <rect width="1024" height="572" fill="url(#vig)" style="mix-blend-mode:multiply" />
    <rect width="1024" height="572" filter={`url(#grain${id})`} opacity={0.07} style="mix-blend-mode:overlay" />
  </svg>;
}
const V: { t: string; n: string; c: Cfg }[] = [
  { t: 'Mütevazı oda', n: 'Yerde şilte, katlanır masa ve sandalye, tek poster, kedi yatağı. Halı yok, sadece pencere ışığı. Duvar soluk gri-mor.',
    c: { tag: 'm', wall: 'dusk', bed: 'bed_mattress', desk: 'desk_fold', art: 'art_print', pet: 'bed_cat', night: 'cactus' } },
  { t: 'İskandinav oda', n: 'Meşe karyola, meşe masa, botanik baskı, çizgili yün halı, kâğıt lambader, hasır sepet. Duvar adaçayı yeşili, zemin açık meşe.',
    c: { tag: 's', wall: 'sage', floor: 'oak', bed: 'bed_platform', desk: 'desk_oak', art: 'art_botanical', rug: 'rug_wool', pet: 'petbed_basket', night: 'cactus', lamp: 'lamp_paper' } },
  { t: 'Retro oda', n: 'Su yatağı, meşe masa, güneş ayna, tüylü halı, komodinde lav lambası, kedi yatağı, pirinç lambader. Duvar toz mavisi.',
    c: { tag: 'r', wall: 'dustyblue', bed: 'bed_water', desk: 'desk_oak', art: 'art_sunburst', rug: 'rug_shag', pet: 'bed_cat', night: 'lava', lamp: 'lamp_brass' } },
  { t: 'Geleneksel oda', n: 'Sedef kakmalı yazı masası, hat levhası, kilim, mozaik fener, ceviz vitrin, komodinde laleler. Bordo duvar (Golden Scene).',
    c: { tag: 'o', bed: 'bed_platform', desk: 'desk_inlay', art: 'art_calligraphy', rug: 'rug_kilim', pet: 'petbed_basket', night: 'tulips', lantern: true, shelf: true } },
];
render(<div>
  <div class="grid">{V.map(v => <div><h2>{v.t}</h2><div class="box"><Yatak c={v.c} w={680} /></div><p>{v.n}</p></div>)}</div>
  <h2 style="margin-top:20px">342 px telefon</h2>
  <div class="row">{V.map(v => <div class="box sm"><Yatak c={v.c} w={342} /></div>)}</div>
</div>, document.getElementById('lab')!);
