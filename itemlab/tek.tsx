import { render } from 'preact';
import { Salon, salonFrom } from '../src/ui/scene/Salon';
/* Tek salon, 1024 px, yalnız sahne (referans çıktısı için). ?f=id,id&h=teaset */
const q = new URLSearchParams(location.search);
const ids = (q.get('f') ?? '').split(',').filter(Boolean);
const owned: Record<string, string> = {};
for (const id of ids) owned[id.startsWith('bed_cat') ? 'petbed' : id.split('_')[0]] = id;
render(<div id="scene" style="width:1024px"><Salon {...salonFrom(owned, (q.get('h') ?? '').split(','), (q.get('p') ?? '').split(',').filter(Boolean))} tag="t" debug={q.has('debug')} /></div>, document.getElementById('lab')!);
