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
    <defs><filter id="soft" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="6" /></filter></defs>
    <image href={S + 'salon-bos.webp'} x="0" y="0" width="1024" height="572" />
    {/* rug lies on the floor in front, slightly lighter shadow */}
    <Floor src="rug_kilim-master.png" x={512} y={556} wcm={300} ar={1007 / 194} shadow={0.22} />
    <Floor src="sofa_velvet-on-master.png" x={512} y={486} wcm={210} ar={894 / 438} />
    <Floor src="plant_tulips-master.png" x={790} y={484} wcm={36} ar={514 / 847} />
    {/* hanging lantern: top-centre anchor under a ceiling chain */}
    <path d="M250 0v8" stroke="#8a6a3a" stroke-width="3" />
    <image href={S + 'lamp_mosaic-master.png'} x={250 - 34} y={6} width={68} height={68 * 952 / 463} />
  </svg>
);
render(<div>
  <div class="box"><Scene w={1024} /></div>
  <div class="phone"><div class="box"><Scene w={342} /></div><p style="max-width:600px">Telefonda gerçek boyut (oda kartı ~342 px genişlik).</p></div>
</div>, document.getElementById('lab')!);
