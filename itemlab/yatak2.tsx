import { render } from 'preact';
/* Yatak odası: salonla aynı oda kabuğu (pencere, ışık, ölçek), duvar ve zemin kodla değişir. Dev sayfası. */
const S = '/itemlab/scene/';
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
  bedF: { f: 'bed_platform-sahne', ar: 876 / 456, cm: 168 }, wardrobe: { f: 'wardrobe_oak', ar: 308 / 520, cm: 84 }, lampB: { f: 'lamp_bedside', ar: 314 / 554, cm: 26 },
  fig: { f: 'plant_fig', ar: 409 / 639, cm: 80 },
  lantern: { f: 'lamp_mosaic', ar: 463 / 952, cm: 34 }, shelf_walnut: { f: 'shelf_walnut', ar: 345 / 527, cm: 105 },
};
const WALLS: Record<string, string> = {"cream": "0.437 0.623 0.116 0 0.510  0.290 0.691 0.106 0 0.440  0.251 0.493 0.212 0 0.326  0 0 0 1 0", "sage": "0.397 0.545 0.102 0 0.290  0.304 0.717 0.111 0 0.370  0.264 0.519 0.217 0 0.290  0 0 0 1 0", "dustyblue": "0.384 0.519 0.097 0 0.211  0.290 0.691 0.106 0 0.282  0.317 0.623 0.236 0 0.396  0 0 0 1 0", "dusk": "0.545 0.384 0.072 0 0.143  0.195 0.734 0.072 0 0.117  0.205 0.403 0.425 0 0.156  0 0 0 1 0"};
const FLOORS: Record<string, string> = {"oak": "0.510 0.413 0.077 0 0.329  0.189 0.672 0.069 0 0.231  0.157 0.310 0.358 0 0.105  0 0 0 1 0"};


/** ODA PROFİLİ: her oda tipinin kendi kamerası ve kompozisyon kuralları. Salon V4'ün kendi profili var, burada yatak odasınınki. */
const BEDROOM = {
  wallY: 434,          // arka duvara dayalı eşyaların taban çizgisi
  px: 1.95,            // duvar hizasında 1 cm
  depth: 0.0026,       // öne gelen eşyanın büyüme katsayısı
  bed: { x: 400, frontY: 556, w: 410 },   // yatak odak: başlık arka duvarda, ayak ucu kameraya
};
type B = { k: string; x: number; y: number; w: number; h: number };
const P = BEDROOM;
const dz = (y: number) => 1 + (y - P.wallY) * P.depth;
const box = (k: string, x: number, y: number, s = dz(y)): B => { const w = F[k].cm * P.px * s; return { k, x, y, w, h: w / F[k].ar }; };
const at = (b: B, f: number) => b.y - b.h + b.h * f;
const href = (k: string) => S + F[k].f + '-master.png';
function Bedroom({ w = 1024, tag = 'b' }: { w?: number; tag?: string }) {
  const id = tag + w;
  // YATAK (odak): ölçek, başlığın duvar hizasına oturmasından çözülür
  const bw = F.bedF.cm * P.px; const bh = bw / F.bedF.ar;
  const s = P.bed.w / bw;   // yatak odak: genişlik profilden, başlık arka duvarda kalır
  const bed: B = { k: 'bedF', x: P.bed.x, y: P.bed.frontY, w: bw * s, h: bh * s };
  // BAŞUCU GRUBU: komodin başlığın sağında duvarda, yatak platformu önünü hafif örter; lamba komodinde
  const ns = box('side', 0, P.wallY + 4); ns.x = bed.x + bed.w * 0.27 + ns.w / 2;
  const lb = box('lampB', ns.x + 4, at(ns, 0.09), dz(P.wallY + 4));
  // DUVAR: tablo başlığın üstünde ortalı
  const art = box('art_botanical', bed.x, 0, 1.2); art.y = bed.y - bed.h - art.h / 2 - 26;
  // GARDIROP: sol köşe, çerçevede kırpılır
  const wd = box('wardrobe', 0, P.wallY); wd.x = wd.w * 0.30;
  // ÇALIŞMA KÖŞESİ: pencerenin altında, yataktan ayrı bir alan; incir köşede
  const dk = box('desk_oak', 826, P.wallY + 14);
  const fg = box('fig', 1000, P.wallY + 20);
  // ÖN PLAN: yatağa özel halı (yatağın alt yarısı halının üstünde), sepet yatağın ayak ucunda
  const rug = box('rug_wool', bed.x + 12, 566, 0.62 * dz(566) / dz(566));
  rug.w = bed.w * 1.5; rug.h = rug.w / F.rug_wool.ar;
  const pet = box('petbed_basket', bed.x + bed.w * 0.6, 568, 0.92);
  const img = (b: B) => <image href={href(b.k)} x={b.x - b.w / 2} y={b.y - b.h} width={b.w} height={b.h} />;
  const sh0 = (b: B, o = 0.5, r = 0.035) => <ellipse cx={b.x + 6} cy={b.y - 3} rx={b.w * 0.49} ry={Math.max(4, b.w * r)} fill="#1a0b1e" opacity={o} filter="url(#soft)" />;
  const foot = (b: B, us: number[], r = 7) => us.map(u => <ellipse cx={b.x - b.w / 2 + u * b.w + 2} cy={b.y - 1} rx={r} ry={r * 0.32} fill="#12060f" opacity={0.6} filter="url(#tiny)" />);
  const wallSh = (b: B, o = 0.24) => <rect x={b.x - b.w * 0.44 + 9} y={b.y - b.h + 8} width={b.w * 0.88} height={b.h * 0.8} rx={18} fill="#1a0b1e" opacity={o} filter="url(#wall)" />;
  return <svg viewBox="0 0 1024 572" width={w} style="display:block">
    <defs>
      <filter id="soft" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="6" /></filter>
      <filter id="tiny" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="2" /></filter>
      <filter id="wall" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14" /></filter>
      <filter id={`blur5${id}`} x="-30%" y="-30%" width="160%" height="160%"><feColorMatrix type="matrix" values="0 0 0 0 0.07  0 0 0 0 0.02  0 0 0 0 0.08  0 0 0 1 0" /><feGaussianBlur stdDeviation={5} /></filter>
      <mask id={`wc${id}`} maskUnits="userSpaceOnUse"><image href={S + 'wallmask.png'} width="1024" height="572" /></mask><filter id={`w${id}`}><feColorMatrix type="matrix" values={WALLS.cream} /></filter>
      <clipPath id={`fc${id}`}><rect y="398" width="1024" height="174" /></clipPath><filter id={`f${id}`}><feColorMatrix type="matrix" values={FLOORS.oak} /></filter>
      <filter id={`grain${id}`}><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4" /><feColorMatrix type="saturate" values="0" /></filter>
      <radialGradient id="lglow"><stop offset="0" stop-color="#FFC56E" stop-opacity="0.55" /><stop offset="1" stop-color="#FFB347" stop-opacity="0" /></radialGradient>
      <radialGradient id="vig" cx="0.48" cy="0.45" r="0.75"><stop offset="0.55" stop-color="#1a0b1e" stop-opacity="0" /><stop offset="1" stop-color="#1a0b1e" stop-opacity="0.5" /></radialGradient>
      <linearGradient id="key" x1="0" y1="0" x2="1" y2="0.6"><stop offset="0" stop-color="#FFB27A" stop-opacity="0.22" /><stop offset="0.6" stop-color="#FFB27A" stop-opacity="0" /></linearGradient>
    </defs>
    <image href={S + 'salon-v3b.webp'} width="1024" height="572" />
    <image href={S + 'salon-v3b.webp'} width="1024" height="572" filter={`url(#w${id})`} mask={`url(#wc${id})`} />
    <image href={S + 'salon-v3b.webp'} width="1024" height="572" filter={`url(#f${id})`} clip-path={`url(#fc${id})`} />
    <ellipse cx={lb.x} cy={lb.y - lb.h * 0.7} rx={130} ry={120} fill="url(#lglow)" style="mix-blend-mode:screen" />
    {/* 2 duvar dekoru */}
    <image href={href(art.k)} x={art.x - art.w / 2 + 5} y={art.y - art.h / 2 + 7} width={art.w} height={art.h} filter={`url(#blur5${id})`} opacity={0.5} />
    <image href={href(art.k)} x={art.x - art.w / 2} y={art.y - art.h / 2} width={art.w} height={art.h} />
    {/* 3 arka plan eşyaları: duvara dayalı */}
    {wallSh(wd)}{sh0(wd)}{foot(wd, [0.1, 0.9])}{img(wd)}
    {wallSh(dk, 0.18)}{sh0(dk, 0.45)}{foot(dk, [0.08, 0.92, 0.33, 0.67], 6)}{img(dk)}
    {sh0(fg, 0.5, 0.05)}{img(fg)}
    {wallSh(ns, 0.2)}{sh0(ns, 0.45)}{foot(ns, [0.1, 0.9], 6)}{img(ns)}
    <ellipse cx={lb.x + 4} cy={lb.y - 1.5} rx={lb.w * 0.4} ry={3} fill="#12060f" opacity={0.6} filter="url(#tiny)" />{img(lb)}
    {/* 4 orta plan: halı yatağın altına girer, yatak odak */}
    {sh0(rug, 0.18)}{img(rug)}
    <rect x={bed.x - bed.w * 0.28} y={bed.y - bed.h + 10} width={bed.w * 0.56} height={bed.h * 0.4} rx={20} fill="#1a0b1e" opacity={0.25} filter="url(#wall)" />
    <ellipse cx={bed.x + 8} cy={bed.y - 4} rx={bed.w * 0.5} ry={14} fill="#1a0b1e" opacity={0.55} filter="url(#soft)" />{img(bed)}
    {/* 5 ön plan */}
    {sh0(pet, 0.5, 0.06)}{img(pet)}
    {/* 6 ortak ışık */}
    <ellipse cx={lb.x} cy={lb.y - lb.h} rx={190} ry={170} fill="url(#lglow)" opacity={0.35} style="mix-blend-mode:soft-light" />
    <rect width="1024" height="572" fill="url(#key)" style="mix-blend-mode:soft-light" />
    <rect width="1024" height="572" fill="url(#vig)" style="mix-blend-mode:multiply" />
    <rect width="1024" height="572" filter={`url(#grain${id})`} opacity={0.07} style="mix-blend-mode:overlay" />
  </svg>;
}
render(<div>
  <h2>1024 px kaynak</h2><div class="box big"><Bedroom w={1024} /></div>
  <h2 style="margin-top:18px">342 px telefon</h2><div class="box sm"><Bedroom w={342} tag="m" /></div>
</div>, document.getElementById('lab')!);
