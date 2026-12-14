import { render } from 'preact';
const S = '/itemlab/scene/';
const CM = 1.76;
const AR: Record<string, number> = { sofa_basic: 893/463, sofa_sedir: 898/431, sofa_linen: 865/386, 'sofa_velvet-on': 894/438, tv_flat: 687/558, tv_tube: 788/844, art_print: 517/677, art_calligraphy: 855/551, art_botanical: 581/759, art_sunburst: 873/874, lamp_brass: 272/905, plant_tulips: 514/847, rug_kilim: 1007/194 };
const Floor = ({ id, x, y = 484, wcm, shadow = 0.5 }: { id: string; x: number; y?: number; wcm: number; shadow?: number }) => {
  const w = wcm * CM, h = w / AR[id];
  return <g>
    <ellipse cx={x} cy={y - 3} rx={w * 0.47} ry={Math.max(6, w * 0.035)} fill="#1a0b1e" opacity={shadow} filter="url(#soft)" />
    <image href={S + id + '-master.png'} x={x - w / 2} y={y - h} width={w} height={h} />
  </g>;
};
/** wall piece: centre anchor, soft drop shadow down-right (light from upper left) */
const Wall = ({ id, x, y, wcm }: { id: string; x: number; y: number; wcm: number }) => {
  const w = wcm * CM, h = w / AR[id];
  return <g>
    <image href={S + id + '-master.png'} x={x - w / 2 + 4} y={y - h / 2 + 5} width={w} height={h} filter="url(#drop)" opacity={0.5} />
    <image href={S + id + '-master.png'} x={x - w / 2} y={y - h / 2} width={w} height={h} />
  </g>;
};
type V = { title: string; sofa: string; sofaW: number; tv?: string; tvW?: number; art: string; artW: number; lamp?: boolean };
const Scene = ({ v }: { v: V }) => (
  <svg viewBox="0 0 1024 572" width={680} style="display:block">
    <defs><filter id="soft" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="6" /></filter>
      <filter id="drop"><feColorMatrix type="matrix" values="0 0 0 0 0.1  0 0 0 0 0.04  0 0 0 0 0.12  0 0 0 1 0" /><feGaussianBlur stdDeviation="4" /></filter>
      <radialGradient id="glow"><stop offset="0" stop-color="#FFB347" stop-opacity="0.5" /><stop offset="0.5" stop-color="#FF6B8B" stop-opacity="0.16" /><stop offset="1" stop-color="#FF6B8B" stop-opacity="0" /></radialGradient>
      <radialGradient id="lglow"><stop offset="0" stop-color="#FFB347" stop-opacity="0.42" /><stop offset="1" stop-color="#FFB347" stop-opacity="0" /></radialGradient></defs>
    <image href={S + 'salon-bos.webp'} x="0" y="0" width="1024" height="572" />
    <ellipse cx={250} cy={112} rx={150} ry={130} fill="url(#glow)" style="mix-blend-mode:screen" />
    <Wall id={v.art} x={150} y={250} wcm={v.artW} />
    <Floor id="rug_kilim" x={512} y={562} wcm={300} shadow={0.22} />
    {v.tv && <Floor id={v.tv} x={175} wcm={v.tvW!} />}
    <ellipse cx={512} cy={490} rx={v.sofaW * CM * 0.52} ry={16} fill="#1a0b1e" opacity={0.45} filter="url(#soft)" />
    <Floor id={v.sofa} x={512} wcm={v.sofaW} />
    {v.lamp && <><ellipse cx={738} cy={300} rx={90} ry={80} fill="url(#lglow)" style="mix-blend-mode:screen" /><Floor id="lamp_brass" x={738} wcm={46} /></>}
    <Floor id="plant_tulips" x={835} wcm={36} />
    <path d="M250 0v8" stroke="#8a6a3a" stroke-width="3" />
    <image href={S + 'lamp_mosaic-master.png'} x={250 - 34} y={6} width={68} height={68 * 952 / 463} />
  </svg>
);
const VS: V[] = [
  { title: 'A · sofa_basic + tv_flat + art_print + lamp_brass', sofa: 'sofa_basic', sofaW: 180, tv: 'tv_flat', tvW: 120, art: 'art_print', artW: 50, lamp: true },
  { title: 'B · sofa_sedir + tv_tube + art_calligraphy', sofa: 'sofa_sedir', sofaW: 200, tv: 'tv_tube', tvW: 62, art: 'art_calligraphy', artW: 90 },
  { title: 'C · sofa_linen + art_botanical + lamp_brass', sofa: 'sofa_linen', sofaW: 210, art: 'art_botanical', artW: 48, lamp: true },
  { title: 'D · sofa_velvet (golden) + art_sunburst', sofa: 'sofa_velvet-on', sofaW: 210, art: 'art_sunburst', artW: 70 },
];
render(<div class="grid">{VS.map(v => <div><p>{v.title}</p><div class="box"><Scene v={v} /></div></div>)}</div>, document.getElementById('lab')!);
