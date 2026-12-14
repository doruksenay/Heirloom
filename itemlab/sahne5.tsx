import { render } from 'preact';
/* Salon V3: tek sahne, yakın kamera, grup kompozisyonu. Dev sayfası, build'e girmez. */
import { Salon, type SalonCfg as Cfg } from '../src/ui/scene/Salon';
const V: { t: string; n: string; c: Cfg }[] = [
  { t: 'Retro aile', n: 'Kadife kanepe, tüylü turuncu halı, kitaplık sağ köşede, lav lambası TV\'nin yanında, güneş ayna, kedi yatağı lambader ışığında, kaktüs denizlikte.',
    c: { sofa: 'sofa_velvet', rugK: 'rug_shag', artK: 'art_sunburst', shelf: 'shelf_books', lava: true, cat: true, cactus: true, tag: 'r' } },
  { t: 'İskandinav aile', n: 'Keten kanepe, çizgili yün halı, merdiven raf, kâğıt lambader, botanik baskı, incir sol köşede konsolun önünde, kaktüs denizlikte. Tavan feneri yok. Duvar krem, zemin açık meşe (kodla, yeni görsel yok).',
    c: { wall: 'cream', floor: 'oak', sofa: 'sofa_linen', rugK: 'rug_wool', lampK: 'lamp_paper', shelf: 'shelf_ladder', fig: true, cactus: true, lantern: false, tag: 's' } },
  { t: 'Geleneksel aile', n: 'Sedir, kilim, ceviz vitrin sağ köşede, hat levhası, fener, pirinç lambader.',
    c: { sofa: 'sofa_sedir', artK: 'art_calligraphy', shelf: 'shelf_walnut', tag: 'o' } },
];
render(<div>
  <div class="row"><div><h2>V4 (onaylı, değişmedi)</h2><div class="box"><Salon w={680} tag="v4" /></div></div>
    <div><h2>{V[0].t}</h2><div class="box"><Salon {...V[0].c} w={680} /></div><p>{V[0].n}</p></div></div>
  <div class="row" style="margin-top:18px">{V.slice(1).map(v => <div><h2>{v.t}</h2><div class="box"><Salon {...v.c} w={680} /></div><p>{v.n}</p></div>)}</div>
  <h2 style="margin-top:20px">342 px telefon</h2>
  <div class="row">{V.map(v => <div class="box sm"><Salon {...v.c} w={342} tag={v.c.tag + 'm'} /></div>)}</div>
</div>, document.getElementById('lab')!);
