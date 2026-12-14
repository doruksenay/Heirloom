import { render } from 'preact';
import { Salon, salonFrom } from '../src/ui/scene/Salon';
import { Scene } from '../src/ui/scene/Scene';
import type { RoomSpec } from '../src/ui/scene/types';
import yard from '../src/ui/scene/rooms/bahce.json';
/* Doruk'un "son rötuşlar" görsel regresyon matrisi: her senaryo 1024 kaynak (680'de), 342 telefon, debug. ?k=1.2 kedi ölçeği denemesi */
const BASE = 'sofa_velvet,rug_kilim,lamp_brass,art_botanical,tv_tube,plant_tulips';
type Case = { n: string; t: string; f: string; h?: string; p: string; garden?: boolean };
const CASES: Case[] = [
  { n: '1', t: 'Tek köpek', f: BASE, p: 'dog' },
  { n: '2', t: 'Yetişkin kedi, kadife kanepe', f: BASE, p: 'cat' },
  { n: '3a', t: 'Kedi + basic kanepe', f: BASE.replace('sofa_velvet', 'sofa_basic'), p: 'cat' },
  { n: '3b', t: 'Kedi + keten kanepe', f: BASE.replace('sofa_velvet', 'sofa_linen'), p: 'cat' },
  { n: '3c', t: 'Kedi + sedir', f: BASE.replace('sofa_velvet', 'sofa_sedir'), p: 'cat' },
  { n: '4a', t: 'Kedi yatağı var', f: BASE + ',bed_cat', p: 'cat' },
  { n: '4b', t: 'Kedi yatağı ve kanepe yok', f: 'rug_kilim,lamp_brass,tv_tube', p: 'cat' },
  { n: '5', t: '2 köpek + 3 kedi', f: BASE, p: 'dog,dog,cat,cat,cat' },
  { n: '6', t: '6 farklı tür', f: BASE + ',shelf_books', p: 'dog,cat,rabbit,turtle,bird,fish' },
  { n: '7a', t: 'Kuş + avize (fener)', f: BASE.replace('lamp_brass', 'lamp_mosaic'), p: 'bird' },
  { n: '7b', t: 'Kuş, avizesiz', f: BASE, p: 'bird' },
  { n: '8', t: 'TV + kupa + lale + lav lambası', f: BASE + ',lamp_lava', h: 'trophy', p: '' },
  { n: '9', t: 'TV yok, saat var', f: BASE.replace(',tv_tube', ''), h: 'clock,trophy', p: '' },
  { n: '10', t: 'Fanus + çay tepsisi', f: BASE, h: 'teaset', p: 'fish' },
  { n: '11', t: 'Mobilya slotları boş (konsol ve iki sehpa odanın sabit kabuğu: kaldırılamaz)', f: '', h: 'clock,trophy,teaset', p: 'fish,cat,bird' },
  { n: '12', t: 'Mobilya varyantı değişti (keten, düz TV, incir, merdiven raf)', f: 'sofa_linen,rug_wool,lamp_paper,art_print,tv_flat,plant_fig,shelf_ladder', h: 'clock,trophy', p: 'cat,fish,dog' },
  { n: '14a', t: 'Tüplü TV + lale + saat (TV sola kayar)', f: BASE, h: 'clock', p: '' },
  { n: '14b', t: 'Tüplü TV + lale + saat + kupa + fanus', f: BASE, h: 'clock,trophy', p: 'fish' },
  { n: '14c', t: 'Tüplü TV + lav + saat (kayma yok: sağ uç lavda)', f: BASE + ',lamp_lava', h: 'clock', p: '' },
  { n: '15a', t: 'Gramofon + saat + kupa (yadigâr yarışı)', f: BASE, h: 'gramophone,clock,trophy', p: '' },
  { n: '15b', t: 'Bağlama duvarda + kitaplık + saat', f: BASE + ',shelf_books', h: 'baglama,clock', p: '' },
  { n: '15c', t: 'Hamster + kedi + köpek', f: BASE, p: 'hamster,cat,dog' },
  { n: '15d', t: 'Kitaplık alternatifi: lav + saat + kupa + gramofon + fanus', f: BASE + ',shelf_books,lamp_lava', h: 'clock,trophy,gramophone', p: 'fish' },
  { n: '15e', t: '14b + çay tepsisi (orta sehpa dolu)', f: BASE, h: 'clock,trophy,teaset', p: 'fish' },
  { n: '15f', t: 'Dolu salon: düz TV, merdiven raf, tüm yeni yadigârlar, hamster + kuş', f: 'sofa_linen,rug_wool,lamp_paper,art_print,tv_flat,plant_fig,shelf_ladder', h: 'gramophone,baglama,clock,trophy,teaset', p: 'hamster,bird' },
];
const cfg = (c: Case) => {
  const o: Record<string, string> = {};
  for (const id of c.f.split(',').filter(Boolean)) o[id === 'bed_cat' ? 'petbed' : id.split('_')[0]] = id;
  return salonFrom(o, (c.h ?? '').split(','), c.p.split(',').filter(Boolean));
};
const only = new URLSearchParams(location.search).get('only');
render(<div>{CASES.filter(c => !only || only.split(',').includes(c.n)).map(c => <section style="margin-bottom:22px">
  <h1>{c.n}. {c.t}</h1><p style="margin:0 0 8px">eşya: {c.f || '(yok)'} · yadigâr: {c.h ?? '-'} · hayvan: {c.p || '-'}</p>
  <div class="row" style="align-items:flex-start">
    {c.garden ? <>
      <div class="box"><Scene room={yard as unknown as RoomSpec} owned={{ garden: 'garden_fountain' }} w={680} tag={'g' + c.n} /></div>
      <div class="box sm"><Scene room={yard as unknown as RoomSpec} owned={{ garden: 'garden_fountain' }} w={342} tag={'gm' + c.n} /></div>
    </> : <>
      <div class="box"><Salon {...cfg(c)} w={680} tag={'k' + c.n} /></div>
      <div class="box sm"><Salon {...cfg(c)} w={342} tag={'m' + c.n} /></div>
      <div class="box" style="width:640px"><Salon {...cfg(c)} w={640} tag={'d' + c.n} debug /></div></>}
  </div></section>)}</div>, document.getElementById('lab')!);
