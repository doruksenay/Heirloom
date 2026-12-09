import { render } from 'preact';
/* Salon V3: tek sahne, yakın kamera, grup kompozisyonu. Dev sayfası, build'e girmez. */
const S = '/itemlab/scene/';
const PX = 1.95;          // kanepe derinliğinde 1 cm = 1.95 px (yakın kamera)
const Y_SOFA = 468;       // orta plan taban çizgisi
const dz = (y: number) => 1 + (y - Y_SOFA) * 0.0024;   // önde duran büyür
const F: Record<string, { f: string; ar: number; cm: number; top?: number }> = {
  sofa_basic: { f: 'sofa_basic', ar: 893 / 463, cm: 185 }, sofa_sedir: { f: 'sofa_sedir', ar: 898 / 431, cm: 205 },
  sofa_linen: { f: 'sofa_linen', ar: 865 / 386, cm: 210 }, sofa_velvet: { f: 'sofa_velvet-on', ar: 894 / 438, cm: 205 },
  console: { f: 'console_wood', ar: 687 / 202, cm: 118, top: 0.08 }, tv: { f: 'tv_tube', ar: 788 / 844, cm: 62 }, pillow: { f: 'pillow_teal', ar: 217 / 189, cm: 44 },
  side: { f: 'table_side', ar: 576 / 390, cm: 62, top: 0.07 }, coffee: { f: 'table_coffee', ar: 853 / 336, cm: 112, top: 0.2 },
  tulips: { f: 'plant_tulips', ar: 514 / 847, cm: 36 }, teaset: { f: 'h_teaset', ar: 885 / 731, cm: 34 },
  lamp: { f: 'lamp_brass', ar: 272 / 905, cm: 46 }, art: { f: 'art_botanical', ar: 581 / 759, cm: 45 },
  rug: { f: 'rug_kilim', ar: 1007 / 194, cm: 330 }, lantern: { f: 'lamp_mosaic', ar: 463 / 952, cm: 34 },
};
type B = { x: number; y: number; w: number; h: number; k: string };
const box = (k: string, x: number, y: number, s = dz(y)): B => { const w = F[k].cm * PX * s; return { k, x, y, w, h: w / F[k].ar }; };
const topOf = (b: B) => b.y - b.h + b.h * (F[b.k].top ?? 0);
const Img = ({ b }: { b: B }) => <image href={S + F[b.k].f + '-master.png'} x={b.x - b.w / 2} y={b.y - b.h} width={b.w} height={b.h} />;
const Shadow = ({ b, o = 0.5, r = 0.035 }: { b: B; o?: number; r?: number }) =>
  <ellipse cx={b.x} cy={b.y - 2} rx={b.w * 0.48} ry={Math.max(4, b.w * r)} fill="#1a0b1e" opacity={o} filter="url(#soft)" />;
function Salon({ sofa = 'sofa_velvet', w = 1024 }: { sofa?: string; w?: number }) {
  // ORTA PLAN: oturma grubu kanepe merkezine göre kurulur
  const SX = 615;
  const so = box(sofa, SX, Y_SOFA);
  const sideT = box('side', 0, 460); sideT.x = so.x - so.w / 2 - sideT.w / 2 + 16;     // kolun arkasına hafif gir
  const vase = box('tulips', sideT.x - 2, topOf(sideT), dz(460));
  const lamp = box('lamp', 0, 466); lamp.x = Math.min(so.x + so.w / 2 + lamp.w / 2 + 14, 1024 - lamp.w / 2 - 8);
  // MEDYA GRUBU: TV oturma alanına dönük, solda
  const con = box('console', 205, 458);
  const tv = box('tv', con.x - 2, topOf(con), dz(458));
  const art = { ...box('art', 230, 0, 1) }; art.y = Math.min(180, tv.y - tv.h - art.h / 2 - 18);                  // TV'nin üstünde, hafif sağa
  // ÖN PLAN
  const rug = box('rug', so.x - 25, 563, 1.08);
  const cof = box('coffee', so.x - 28, 548);
  const tea = box('teaset', cof.x - 30, topOf(cof), dz(548));
  const pil = box('pillow', so.x + so.w * 0.24, so.y - so.h * 0.38, 1);
  const lan = { x: 356, w: F.lantern.cm * PX * 1.0 }; const lanH = lan.w / F.lantern.ar;
  const shadeY = lamp.y - lamp.h * 0.86;
  return <svg viewBox="0 0 1024 572" width={w} style="display:block">
    <defs><filter id="soft" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="6" /></filter>
      <filter id="wall" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="14" /></filter>
      <filter id="drop"><feColorMatrix type="matrix" values="0 0 0 0 0.1  0 0 0 0 0.04  0 0 0 0 0.12  0 0 0 1 0" /><feGaussianBlur stdDeviation="4" /></filter>
      <radialGradient id="glow"><stop offset="0" stop-color="#FFB347" stop-opacity="0.45" /><stop offset="0.5" stop-color="#FF6B8B" stop-opacity="0.14" /><stop offset="1" stop-color="#FF6B8B" stop-opacity="0" /></radialGradient>
      <radialGradient id="lglow"><stop offset="0" stop-color="#FFC56E" stop-opacity="0.5" /><stop offset="1" stop-color="#FFB347" stop-opacity="0" /></radialGradient></defs>
    {/* ARKA PLAN */}
    <image href={S + 'salon-v3b.webp'} x="0" y="0" width="1024" height="572" />
    <ellipse cx={lan.x} cy={lanH * 0.75} rx={190} ry={170} fill="url(#glow)" style="mix-blend-mode:screen" />
    <ellipse cx={lamp.x} cy={shadeY + 30} rx={150} ry={170} fill="url(#lglow)" style="mix-blend-mode:screen" />
    {/* DUVAR DEKORU */}
    <image href={S + F.art.f + '-master.png'} x={art.x - art.w / 2 + 4} y={art.y - art.h / 2 + 6} width={art.w} height={art.h} filter="url(#drop)" opacity={0.55} />
    <image href={S + F.art.f + '-master.png'} x={art.x - art.w / 2} y={art.y - art.h / 2} width={art.w} height={art.h} />
    {/* duvara düşen yumuşak gölgeler (eşyalar duvardan önde) */}
    <rect x={so.x - so.w * 0.44 + 10} y={so.y - so.h * 0.92 + 8} width={so.w * 0.9} height={so.h * 0.7} rx={30} fill="#1a0b1e" opacity={0.28} filter="url(#wall)" />
    <rect x={con.x - con.w * 0.45 + 8} y={tv.y - tv.h + 6} width={con.w * 0.9} height={tv.h + con.h * 0.6} rx={20} fill="#1a0b1e" opacity={0.22} filter="url(#wall)" />
    {/* ORTA PLAN (arkadan öne) */}
    <Shadow b={con} /><Img b={con} /><Shadow b={tv} o={0.35} r={0.05} /><Img b={tv} />
    <Shadow b={sideT} /><Img b={sideT} /><Shadow b={vase} o={0.35} r={0.06} /><Img b={vase} />
    <Shadow b={lamp} o={0.5} r={0.08} /><Img b={lamp} />
    {/* halı kanepenin önünü altına alır: kanepe ayakları halıya basar */}
    <Shadow b={rug} o={0.2} /><Img b={rug} />
    <Shadow b={so} o={0.5} /><Img b={so} />
    {sofa !== 'sofa_sedir' && <g transform={`rotate(-9 ${pil.x} ${pil.y})`}><Img b={pil} /></g>}
    {/* ÖN PLAN */}
    <ellipse cx={cof.x} cy={cof.y - 4} rx={cof.w * 0.5} ry={12} fill="#1a0b1e" opacity={0.45} filter="url(#soft)" /><Img b={cof} />
    <Shadow b={tea} o={0.35} r={0.05} /><Img b={tea} />
    {/* TAVAN */}
    <path d={`M${lan.x} 0v10`} stroke="#8a6a3a" stroke-width="3" />
    <image href={S + F.lantern.f + '-master.png'} x={lan.x - lan.w / 2} y={8} width={lan.w} height={lanH} />
  </svg>;
}
render(<div>
  <div class="row"><div><h2>Hedef (senin örneğin)</h2><div class="box"><img src="/itemlab/scene/ornek.png" width="680" style="display:block" /></div></div>
    <div><h2>Salon V3 (mevcut asset'lerle)</h2><div class="box"><Salon w={680} /></div></div></div>
  <h2 style="margin-top:20px">1024 px kaynak</h2><div class="box big"><Salon w={1024} /></div>
  <h2 style="margin-top:20px">342 px telefon + kanepe değişimi (kadife, basic, sedir, keten)</h2>
  <div class="row">{['sofa_velvet', 'sofa_basic', 'sofa_sedir', 'sofa_linen'].map(s => <div class="box sm"><Salon sofa={s} w={342} /></div>)}</div>
</div>, document.getElementById('lab')!);
