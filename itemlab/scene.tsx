import { render } from 'preact';
const S = '/itemlab/scene/';
const CM = 1.76;
/** a floor piece: bottom-centre anchor at (x, y), width in cm, aspect from the file */
const Floor = ({ src, x, y, wcm, ar, shadow = 0.36 }: { src: string; x: number; y: number; wcm: number; ar: number; shadow?: number }) => {
  const w = wcm * CM, h = w / ar;
  return <g>
    <ellipse cx={x} cy={y - 3} rx={w * 0.47} ry={Math.max(6, w * 0.035)} fill="#1a0b1e" opacity={shadow} filter="url(#soft)" />
    <image href={S + src} x={x - w / 2} y={y - h} width={w} height={h} />
  </g>;
};
const Scene = ({ w }: { w: number }) => (
  <svg viewBox="0 0 1024 572" width={w} style="display:block">
    <defs><filter id="soft" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="6" /></filter><radialGradient id="glow"><stop offset="0" stop-color="#FFB347" stop-opacity="0.5" /><stop offset="0.5" stop-color="#FF6B8B" stop-opacity="0.16" /><stop offset="1" stop-color="#FF6B8B" stop-opacity="0" /></radialGradient></defs>
    <image href={S + 'salon-bos.webp'} x="0" y="0" width="1024" height="572" />
    <ellipse cx={250} cy={112} rx={150} ry={130} fill="url(#glow)" style="mix-blend-mode:screen" />
    {/* rug lies on the floor in front, slightly lighter shadow */}
    <Floor src="rug_kilim-master.png" x={512} y={562} wcm={300} ar={1007 / 194} shadow={0.22} />
    <ellipse cx={512} cy={490} rx={190} ry={16} fill="#1a0b1e" opacity={0.45} filter="url(#soft)" />
    <Floor src="sofa_velvet-on-master.png" x={512} y={484} wcm={210} ar={894 / 438} shadow={0.5} />
    <ellipse cx={790} cy={481} rx={30} ry={6} fill="#1a0b1e" opacity={0.55} filter="url(#soft)" />
    <Floor src="plant_tulips-master.png" x={790} y={484} wcm={36} ar={514 / 847} shadow={0.5} />
    {/* hanging lantern: top-centre anchor under a ceiling chain */}
    <path d="M250 0v8" stroke="#8a6a3a" stroke-width="3" />
    <image href={S + 'lamp_mosaic-master.png'} x={250 - 34} y={6} width={68} height={68 * 952 / 463} />
  </svg>
);
render(<div>
  <div class="box"><Scene w={1024} /></div>
  <div class="phone"><div class="box"><Scene w={342} /></div><p style="max-width:600px">Telefonda gerçek boyut (oda kartı ~342 px genişlik).</p></div>
</div>, document.getElementById('lab')!);
