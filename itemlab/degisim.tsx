import { render } from 'preact';
import { Scene } from '../src/ui/scene/Scene';
import type { Owned, RoomSpec } from '../src/ui/scene/types';
/* Mobilya değişim testi: her oda için boş, kısmi, dolu ve slot değişimleri aynı kamerayla. */
const rooms = import.meta.glob('../src/ui/scene/rooms/*.json', { eager: true, import: 'default' }) as Record<string, RoomSpec>;
const R = (id: string) => Object.values(rooms).find(r => r.id === id)!;
const cases: [string, string, Owned][] = [
  ['yatak-iskandinav', 'Dolu (varsayılan)', { bed: 'bed_platform', desk: 'desk_oak', petbed: 'petbed_basket', art: 'art_botanical', rug: 'rug_wool' }],
  ['yatak-iskandinav', 'Yatak değişimi: yerde şilte', { bed: 'bed_mattress', desk: 'desk_oak', petbed: 'petbed_basket', art: 'art_botanical', rug: 'rug_wool' }],
  ['yatak-iskandinav', 'Kısmi: masa, halı, tablo yok', { bed: 'bed_platform', petbed: 'petbed_basket' }],
  ['yatak-iskandinav', 'Boş ev (yalnız oda sabitleri)', {}],
  ['yatak-iskandinav', 'Su yatağı + katlanır masa', { bed: 'bed_water', desk: 'desk_fold', petbed: 'petbed_basket' }],
  ['yatak-iskandinav', 'Platform + sedef kakmalı masa', { bed: 'bed_platform', desk: 'desk_inlay' }],
  ['mutfak-iskandinav', 'Mutfak: beyaz meşe', { kitchen: 'kitchen_oak' }],
  ['mutfak-iskandinav', 'Mutfak değişimi: fıstık yeşili', { kitchen: 'kitchen_avocado' }],
  ['mutfak-iskandinav', 'Mutfak: bakır tencereler ve semaver', { kitchen: 'kitchen_copper' }],
  ['mutfak-iskandinav', 'Mutfak: ocak ve su ısıtıcısı', { kitchen: 'kitchen_hotplate' }],
  ['mutfak-iskandinav', 'Mutfak yok (yalnız buzdolabı ve masa)', {}],
  ['banyo', 'Banyo: pembe küvet', { bath: 'bath_pink' }],
  ['banyo', 'Banyo: yeni duş', { bath: 'bath_shower' }],
  ['banyo', 'Banyo: mermer kurna', { bath: 'bath_hamam' }],
];
render(<div class="grid">{cases.map(([rid, t, o], i) => <div>
  <h2>{t}</h2><div class="box"><Scene room={R(rid)} owned={o} w={680} tag={'c' + i} /></div>
  <p>{rid} · {JSON.stringify(o)}</p></div>)}</div>, document.getElementById('lab')!);
