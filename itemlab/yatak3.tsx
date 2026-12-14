import { render } from 'preact';
/* Yatak odası Golden Scene P0 rev2: TEK SANAL KAMERA. Her eşya zemin koordinatıyla (X cm yanal, Z cm arka duvardan derinlik)
   yerleşir; ekran konumu ve ölçek aynı projeksiyondan gelir. Eşya sahne varyantları aynı kamera referansından (kamera-incil) üretildi. */
const S = '/itemlab/scene/';

/** ORTAK KAMERA: tek kaçış noktası, yatak odası kabuğundan ölçüldü (yatak-bos.webp). */
export const CAM = {
  horizon: 269,  // ufuk (kaçış noktası y)
  vpX: 520,      // kaçış noktası x
  backY: 388,    // arka duvar-zemin birleşimi
  s0: 1.1,       // arka duvarda 1 cm = px
  D: 492,        // kameranın arka duvara uzaklığı (cm); çerçeve altı ≈ Z 300
};
const k = (Z: number) => 1 / (1 - Z / CAM.D);
/** zemin noktası -> ekran + o derinlikteki ölçek */
const proj = (X: number, Z: number) => ({ x: CAM.vpX + X * CAM.s0 * k(Z), y: CAM.horizon + (CAM.backY - CAM.horizon) * k(Z), s: CAM.s0 * k(Z) });
/** zemin derinliği boyunca 1 cm'nin ekrandaki dikey karşılığı / yatay karşılığı (gölge elipsi oranı) */
const squash = (Z: number) => (CAM.backY - CAM.horizon) * k(Z) / (CAM.D * CAM.s0);

/** Sahne eşyası: görselin alt-orta noktası zemindeki temas noktasıdır; cm = görsel kutusunun o derinlikteki gerçek eni. */
type A = { f: string; ar: number; cm: number; depth: number };
const AS: Record<string, A> = {
  bed: { f: 'bed_platform-sahne', ar: 876 / 456, cm: 180, depth: 210 },
  night: { f: 'nightstand_lamp-sahne', ar: 471 / 697, cm: 78, depth: 40 },
  wardrobe: { f: 'wardrobe_oak-sahne', ar: 473 / 876, cm: 100, depth: 60 },
  desk: { f: 'desk_oak-sahne', ar: 620 / 525, cm: 125, depth: 70 },
  basket: { f: 'petbed_basket', ar: 775 / 462, cm: 66, depth: 50 },
  art1: { f: 'art_botanical', ar: 581 / 759, cm: 58, depth: 0 },
  art2: { f: 'art_print', ar: 517 / 677, cm: 42, depth: 0 },
};
type Placed = { key: string; x: number; y: number; w: number; h: number; Z: number };
/** X/Z = eşyanın ön-orta temas noktası */
const place = (key: string, X: number, Z: number): Placed => { const p = proj(X, Z); const w = AS[key].cm * p.s; return { key, x: p.x, y: p.y, w, h: w / AS[key].ar, Z }; };
/** duvar eşyası: X yanal, H yerden yükseklik (alt kenar) */
const wall = (key: string, X: number, H: number): Placed => { const w = AS[key].cm * CAM.s0; return { key, x: CAM.vpX + X * CAM.s0, y: CAM.backY - H * CAM.s0, w, h: w / AS[key].ar, Z: 0 }; };

/** YATAK ODASI KOMPOZİSYON PROFİLİ (cm, zemin koordinatı). Kurallar: yatak odak ve merkezin hafif solunda,
    komodin başlığın hemen yanında, gardırop sol duvarda, çalışma köşesi sağda pencereyle, halı yatağın altından çıkar,
    sepet yatakla gardırop arasındaki korunaklı köşede. */
const BEDROOM = {
  bed: { X: -25, Z: 215 },
  night: { gap: 2 },            // başlık kenarından boşluk
  wardrobe: { X: -196, Z: 205 },
  desk: { X: 182, Z: 196 },
  basket: { X: -158, Z: 118 },
  art: { H: 112 },              // tablo alt kenarı yerden
};

function Bedroom({ w = 1024, tag = 'b' }: { w?: number; tag?: string }) {
  const id = tag + w; const B = BEDROOM;
  const bed = place('bed', B.bed.X, B.bed.Z);
    const night = place('night', 0, 30); const hbR = bed.x + bed.w * (418 / 876) / 2; night.x = hbR + B.night.gap + night.w / 2;
  const wd = place('wardrobe', B.wardrobe.X, B.wardrobe.Z);
  const desk = place('desk', B.desk.X, B.desk.Z);
  const pet = place('basket', B.basket.X, B.basket.Z);
  const a1 = wall('art1', B.bed.X - 22, B.art.H); const a2 = wall('art2', B.bed.X + 34, B.art.H + 10);
  const lampP = { x: night.x + 2, y: night.y - night.h * 0.72 };
  const img = (p: Placed) => <image href={S + AS[p.key].f + '-master.png'} x={p.x - p.w / 2} y={p.y - p.h} width={p.w} height={p.h} />;
  /** zemin gölgesi: eşyanın taban izi, aynı perspektifte basık elips */
  const sh = (p: Placed, o = 0.5, wf = 0.5, back = 0.5) => {
    const d = AS[p.key].depth; const ry = Math.max(4, d * back * p.w / AS[p.key].cm * squash(p.Z));
    return <ellipse cx={p.x + 4} cy={p.y - ry * 0.7} rx={p.w * wf} ry={ry} fill="#1a0b1e" opacity={o} filter="url(#soft)" />;
  };
  const wallSh = (p: Placed, o = 0.22) => <rect x={p.x - p.w * 0.42 + 8} y={p.y - p.h + 8} width={p.w * 0.84} height={p.h * 0.8} rx={14} fill="#1a0b1e" opacity={o} filter="url(#wall)" />;
  const art = (p: Placed) => <g>
    <rect x={p.x - p.w / 2 + 4} y={p.y - p.h + 6} width={p.w} height={p.h} fill="#1a0b1e" opacity={0.28} filter="url(#tiny4)" />
    <image href={S + AS[p.key].f + '-master.png'} x={p.x - p.w / 2} y={p.y - p.h} width={p.w} height={p.h} /></g>;
  return <svg viewBox="26 22 986 550" width={w} style="display:block">
    <defs>
      <filter id="soft" x="-30%" y="-200%" width="160%" height="500%"><feGaussianBlur stdDeviation="6" /></filter>
      <filter id="tiny4" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4" /></filter>
      <filter id="wall" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14" /></filter>
      <filter id={`grain${id}`}><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4" /><feColorMatrix type="saturate" values="0" /></filter>
      <radialGradient id="lglow"><stop offset="0" stop-color="#FFC56E" stop-opacity="0.6" /><stop offset="1" stop-color="#FFB347" stop-opacity="0" /></radialGradient>
      <radialGradient id="vig" cx="0.48" cy="0.5" r="0.75"><stop offset="0.55" stop-color="#1a0b1e" stop-opacity="0" /><stop offset="1" stop-color="#1a0b1e" stop-opacity="0.45" /></radialGradient>
      <linearGradient id="win" x1="1" y1="0" x2="0" y2="0.4"><stop offset="0" stop-color="#FF9E6E" stop-opacity="0.35" /><stop offset="1" stop-color="#FF9E6E" stop-opacity="0" /></linearGradient>
    </defs>
    <image href={S + 'yatak-bos.webp'} width="1024" height="572" />
    {/* duvar: tablo çifti başlığın üstünde */}
    {art(a1)}{art(a2)}
    {/* zemin: halı tek kameranın perspektifinde */}
    <image href={S + 'rug_wool-zemin.png'} width="1024" height="572" opacity={0.93} />
    {/* derinlik sırası: Z küçükten büyüğe */}
    {wallSh(night)}{sh(night, 0.55, 0.42)}{img(night)}
    {sh(pet, 0.5, 0.46, 0.8)}{img(pet)}
    {wallSh(wd, 0.16)}{sh(wd, 0.55, 0.46, 0.9)}{img(wd)}
    {sh(desk, 0.4, 0.44, 0.9)}{img(desk)}
    <ellipse cx={bed.x + 4} cy={bed.y - 10} rx={bed.w * 0.5} ry={14} fill="#1a0b1e" opacity={0.55} filter="url(#soft)" />{img(bed)}
    {/* ışık: pencere sağdan, başucu lambası */}
    <polygon points="1024,60 1024,560 700,572 820,330" fill="url(#win)" style="mix-blend-mode:soft-light" />
    <ellipse cx={lampP.x} cy={lampP.y} rx={120} ry={110} fill="url(#lglow)" style="mix-blend-mode:screen" />
    <ellipse cx={lampP.x} cy={lampP.y + 40} rx={220} ry={180} fill="url(#lglow)" opacity={0.35} style="mix-blend-mode:soft-light" />
    <rect width="1024" height="572" fill="url(#vig)" style="mix-blend-mode:multiply" />
    <rect width="1024" height="572" filter={`url(#grain${id})`} opacity={0.06} style="mix-blend-mode:overlay" />
  </svg>;
}
render(<div>
  <h2>1024 px kaynak</h2><div class="box big"><Bedroom w={1024} /></div>
  <div class="row" style="margin-top:18px;align-items:flex-start">
    <div><h2>342 px telefon</h2><div class="box sm"><Bedroom w={342} tag="m" /></div></div>
    <div><h2>Kamera referansı (tek görüntü, yerleşim kaynağı)</h2><img src={S + 'yatak-kamera-incil.webp'} width={480} style="border-radius:10px" /></div>
  </div>
</div>, document.getElementById('lab')!);
