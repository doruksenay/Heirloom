import { render } from 'preact';
import { Salon, salonFrom } from '../src/ui/scene/Salon';
/* Hayvan + yadigâr entegrasyonu kabul testleri (Doruk'un 8 maddesi): her vaka 1024 kaynak (680'de), 342 telefon, debug. */
const BASE = 'sofa_velvet,rug_kilim,lamp_brass,art_botanical,tv_tube,plant_tulips';
type Case = { n: string; t: string; f: string; h?: string; p: string };
const CASES: Case[] = [
  { n: '1', t: 'Tek hayvan: köpek', f: BASE, p: 'dog' },
  { n: '2', t: 'Aynı türden çok: 2 köpek + 3 kedi (tür başına bir tane çizilir)', f: BASE, p: 'dog,dog,cat,cat,cat' },
  { n: '3', t: 'Kalabalık: 6 tür (en çok 3 hayvan, liste sırasıyla)', f: BASE + ',shelf_books', p: 'dog,cat,rabbit,turtle,bird,fish' },
  { n: '4a', t: 'Kedi yatağı var: kedi yatağın içinde', f: BASE + ',bed_cat', p: 'cat,rabbit' },
  { n: '4b', t: 'Kedi yatağı yok: kedi halıda', f: BASE, p: 'cat,rabbit' },
  { n: '5a', t: 'Mobilya değişti: keten kanepe, düz TV, incir, merdiven raf', f: 'sofa_linen,rug_wool,lamp_paper,art_print,tv_flat,plant_fig,shelf_ladder', p: 'dog,fish,turtle' },
  { n: '5b', t: 'Mobilya kaldırıldı: boş salon', f: '', p: 'dog,cat,fish' },
  { n: '6a', t: 'Yadigâr: TV yok, saat konsolun ortasında, kupa ucunda', f: 'sofa_sedir,rug_kilim,lamp_mosaic,art_calligraphy,plant_tulips', h: 'clock,trophy,teaset', p: 'cat' },
  { n: '6b', t: 'Yadigâr: lale yok, saat yan sehpada, kupa konsolda, fanus orta sehpada', f: 'sofa_basic,rug_wool,lamp_brass,art_sunburst,tv_tube', h: 'clock,trophy', p: 'fish,bird' },
  { n: '6c', t: 'Yadigâr: yüzey dolu (TV + lale + lav), saat çizilmez, kupa sol uçta', f: BASE + ',lamp_lava', h: 'clock,trophy', p: 'dog' },
];
const cfg = (c: Case) => {
  const o: Record<string, string> = {};
  for (const id of c.f.split(',').filter(Boolean)) o[id === 'bed_cat' ? 'petbed' : id.split('_')[0]] = id;
  return salonFrom(o, (c.h ?? '').split(','), c.p.split(','));
};
render(<div>{CASES.map(c => <section style="margin-bottom:22px">
  <h1>{c.n}. {c.t}</h1><p style="margin:0 0 8px">eşya: {c.f || '(yok)'} · yadigâr: {c.h ?? '-'} · hayvan: {c.p}</p>
  <div class="row" style="align-items:flex-start">
    <div class="box"><Salon {...cfg(c)} w={680} tag={'k' + c.n} /></div>
    <div class="box sm"><Salon {...cfg(c)} w={342} tag={'m' + c.n} /></div>
    <div class="box" style="width:640px"><Salon {...cfg(c)} w={640} tag={'d' + c.n} debug /></div>
  </div></section>)}</div>, document.getElementById('lab')!);
