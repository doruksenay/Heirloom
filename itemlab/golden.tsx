import { render } from 'preact';
import { Scene } from '../src/ui/scene/Scene';
import type { Owned, RoomSpec } from '../src/ui/scene/types';
/* Golden Scene incelemesi: her oda varsayılan donanımıyla 1024 + 342, altında slot değişimleri. */
const rooms = import.meta.glob('../src/ui/scene/rooms/*.json', { eager: true, import: 'default' }) as Record<string, RoomSpec>;
const R = (id: string) => Object.values(rooms).find(r => r.id === id)!;
const SETS: { id: string; name: string; main: Owned; alts: [string, Owned][] }[] = [
  { id: 'yatak-iskandinav', name: 'Yatak odası · İskandinav', main: { bed: 'bed_platform', desk: 'desk_oak', petbed: 'petbed_basket', art: 'art_botanical', rug: 'rug_wool' },
    alts: [['Yerde şilte', { bed: 'bed_mattress', desk: 'desk_oak', petbed: 'petbed_basket', art: 'art_botanical', rug: 'rug_wool' }]] },
  { id: 'mutfak-iskandinav', name: 'Mutfak', main: { kitchen: 'kitchen_oak' },
    alts: [['Fıstık yeşili', { kitchen: 'kitchen_avocado' }], ['Bakır ve semaver', { kitchen: 'kitchen_copper' }], ['Ocak ve su ısıtıcısı', { kitchen: 'kitchen_hotplate' }]] },
  { id: 'banyo', name: 'Banyo', main: { bath: 'bath_pink' }, alts: [['Yeni duş', { bath: 'bath_shower' }], ['Mermer kurna', { bath: 'bath_hamam' }]] },
  { id: 'bahce', name: 'Bahçe', main: { garden: 'garden_fountain' }, alts: [['Mangal', { garden: 'garden_mangal' }], ['Hamak', { garden: 'garden_hammock' }]] },
];
render(<div>{SETS.map((s, si) => <section style="margin-bottom:28px">
  <h1>{s.name}</h1>
  <div class="row" style="align-items:flex-start">
    <div class="box big"><Scene room={R(s.id)} owned={s.main} w={1024} tag={'g' + si} /></div>
    <div><h2>342 px</h2><div class="box sm"><Scene room={R(s.id)} owned={s.main} w={342} tag={'p' + si} /></div></div>
  </div>
  <div class="row" style="margin-top:10px">{s.alts.map(([t, o], ai) => <div><h2>{t}</h2><div class="box" style="width:330px"><Scene room={R(s.id)} owned={o} w={330} tag={`a${si}_${ai}`} /></div></div>)}</div>
</section>)}</div>, document.getElementById('lab')!);
