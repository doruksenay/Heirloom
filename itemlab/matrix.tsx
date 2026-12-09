import { render } from 'preact';
import { THEMES } from '../src/themes/registry';
import { HeirloomArt } from '../src/ui/art/HeirloomArt';
import { FurnitureArt } from '../src/ui/FurnitureArt';
import { furniture } from '../src/engine/home';
import { roomPicture } from '../src/ui/art/itemRaster';
const sofa = furniture('sofa_velvet')!, lamp = furniture('lamp_mosaic')!;
render(<div>
  <h1>Soft Heritage P0 · 5 tema · yadigar 96/64/56 px, mobilya 52/44 px, oda</h1>
  <div class="grid">{THEMES.map((t) => {
    const v = (k: string) => t.tokens[k];
    return <div class="th" style={{ background: v('--bg'), color: v('--text') ?? (t.dark ? '#fff' : '#222') }}>
      <h2>{t.nameTr} · {t.name}</h2>
      <div class="card" style={{ background: v('--surface') }}><HeirloomArt id="clock" size={96} /><HeirloomArt id="clock" size={64} /><HeirloomArt id="clock" size={56} /></div>
      <div class="card" style={{ background: v('--surface') }}><HeirloomArt id="teaset" size={96} /><HeirloomArt id="teaset" size={64} /><HeirloomArt id="teaset" size={56} /></div>
      <div class="furn" style={{ background: v('--room-wall') }}><FurnitureArt f={sofa} size={52} /><FurnitureArt f={sofa} size={44} /></div>
      <div class="furn" style={{ background: v('--room-wall') }}><FurnitureArt f={lamp} size={52} /><FurnitureArt f={lamp} size={44} /></div>
      <div class="furn" style={{ background: v('--room-wall') }}><img src="/itemlab/p0/sofa_velvet-envanter.webp" width="60" height="60" style="object-fit:contain" /><span class="lbl">3/4 envanter alternatifi</span></div>
      <svg class="room" viewBox="120 0 180 180" width="100%">
        <rect x="0" width="440" height="176" fill={v('--room-wall')} /><rect y="176" width="440" height="84" fill={v('--room-floor')} />
        <path d="M160 0v14" stroke="#B8893E" stroke-width="1.5" /><image href={roomPicture('lamp_mosaic')} x={144.5} y="12" width="31" height="64" />
        <image href={roomPicture('sofa_velvet')} x={165} y={120} width="114" height="56" />
      </svg>
    </div>;
  })}</div>
</div>, document.getElementById('lab')!);
