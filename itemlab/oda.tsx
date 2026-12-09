import { render } from 'preact';
import { Scene } from '../src/ui/scene/Scene';
import type { RoomSpec } from '../src/ui/scene/types';
/* Tek sayfa, her oda: /itemlab/oda.html?oda=<id>. Oda eklemek = kit/rooms/<id>.json yazmak. */
const rooms = import.meta.glob('../src/ui/scene/rooms/*.json', { eager: true, import: 'default' }) as Record<string, RoomSpec>;
const q = new URLSearchParams(location.search); const rid = q.get('oda') ?? 'yatak-iskandinav';
const room = Object.values(rooms).find(r => r.id === rid)!;
document.title = room.title;
render(<div>
  <h1>{room.title}</h1>
  <h2>1024 px kaynak</h2><div class="box big"><Scene room={room} w={1024} /></div>
  <div class="row" style="margin-top:18px;align-items:flex-start">
    <div><h2>342 px telefon</h2><div class="box sm"><Scene room={room} w={342} tag="m" /></div></div>
    <div><h2>Debug: zemin ızgarası, footprint, temas, çizim sırası</h2><div class="box" style="width:640px"><Scene room={room} w={640} debug tag="d" /></div></div>
  </div>
  {room.reference && <div style="margin-top:18px"><h2>Kamera referansı</h2><img src={'/itemlab/scene/' + room.reference} width={480} style="border-radius:10px" /></div>}
</div>, document.getElementById('lab')!);
