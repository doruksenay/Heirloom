import { render } from 'preact';
import { HeirloomArt } from '../src/ui/art/HeirloomArt';
import { FurnitureArt } from '../src/ui/FurnitureArt';
import { furniture } from '../src/engine/home';
const FILES = import.meta.glob('../src/ui/portraits/img/*-adult.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const P = Object.values(FILES).filter((_, i) => i % 5 === 0).slice(0, 6);
const items = ['clock', 'teaset', 'sofa', 'lamp'];
const now: Record<string, (s: number) => any> = {
  clock: (s) => <HeirloomArt id="clock" size={s} />, teaset: (s) => <HeirloomArt id="teaset" size={s} />,
  sofa: (s) => <FurnitureArt f={furniture('sofa_velvet')!} size={s} />, lamp: (s) => <FurnitureArt f={furniture('lamp_mosaic')!} size={s} />,
};
const img = (d: string, it: string) => `/itemlab/img/${d}-${it}.${d === 'C' ? 'webp' : 'png'}`;
const Row = ({ d, title, sub }: { d: string; title: string; sub: string }) => (
  <div class={`row ${d}`}><div class="lab">{title}<small>{sub}</small></div>
    {items.map((it) => <div class="cell">{d === 'now' ? <>{now[it](96)}{now[it](52)}</> : <><img src={img(d, it)} width={96} height={96} /><img src={img(d, it)} width={52} height={52} /></>}</div>)}
  </div>);
render(<div>
  <h1>Eşya sanatı · 3 yön (her hücrede 96px ve 52px, oyun içi boyutlar)</h1>
  <p class="s">Saat ve çay takımı = yadigar · kadife kanepe ve mozaik avize = mobilya. Üst satır şimdiki SVG'ler.</p>
  <div class="port">{P.map((u) => <img src={u} />)}</div>
  <div class="row"><div /><div class="hd">Saat (yadigar)</div><div class="hd">Çay takımı (yadigar)</div><div class="hd">Kadife kanepe (mobilya)</div><div class="hd">Mozaik avize (mobilya)</div></div>
  <Row d="now" title="Şimdiki" sub="düz vektör, mobilyada slot başına tek şekil" />
  <Row d="A" title="A · Portre ikizi" sub="portrelerle aynı yarı gerçekçi render, gerçek malzeme renkleri" />
  <Row d="B" title="B · Sevimli tok" sub="aynı ışık ve render, tombul sade formlar, küçükte okunur" />
  <Row d="C" title="C · Akşam vitrini" sub="her şey Dusk ışığında, portre gibi daire içinde, en ucuz" />
</div>, document.getElementById('lab')!);
