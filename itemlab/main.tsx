import { render } from 'preact';
import { HeirloomArt, HEIRLOOM_ART_IDS } from '../src/ui/art/HeirloomArt';
import { FurnitureArt } from '../src/ui/FurnitureArt';
import { FURNITURE } from '../src/engine/home';
const FILES = import.meta.glob('../src/ui/portraits/img/*-adult.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const P = Object.values(FILES).slice(0, 6);
render(<div>
  <h2>Portreler (referans)</h2><div class="g">{P.map((u) => <div class="c"><img src={u} /></div>)}</div>
  <h2>Yadigarlar 96px</h2><div class="g">{HEIRLOOM_ART_IDS.map((id) => <div class="c"><HeirloomArt id={id} size={96} />{id}</div>)}<div class="c"><HeirloomArt id="zz" size={96} />fallback</div></div>
  <h2>Mobilya 52px</h2><div class="g">{FURNITURE.map((f) => <div class="c" style="width:80px"><FurnitureArt f={f} size={52} /><br />{f.id}</div>)}</div>
</div>, document.getElementById('lab')!);
