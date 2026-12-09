import { render } from 'preact';
import { Scene } from '../src/ui/scene/Scene';
import type { RoomSpec } from '../src/ui/scene/types';
/* Tek kit odası 1024: ?oda=bahce&o=garden:garden_fountain,pet_horse:horse */
const rooms = import.meta.glob('../src/ui/scene/rooms/*.json', { eager: true, import: 'default' }) as Record<string, RoomSpec>;
const q = new URLSearchParams(location.search);
const room = Object.values(rooms).find(r => r.id === q.get('oda'))!;
const owned: Record<string, string> = {};
for (const kv of (q.get('o') ?? '').split(',').filter(Boolean)) { const [k, v] = kv.split(':'); owned[k] = v; }
render(<div id="scene" style="width:1024px"><Scene room={room} owned={owned} tag="t" debug={q.has('debug')} /></div>, document.getElementById('lab')!);
