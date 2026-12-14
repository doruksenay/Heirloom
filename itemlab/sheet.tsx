import { render } from 'preact';
import { HeirloomArt, HEIRLOOM_ART_IDS } from '../src/ui/art/HeirloomArt';
import { THEMES } from '../src/themes/registry';
const FILES = import.meta.glob('../src/ui/portraits/img/*-adult.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const P = Object.values(FILES).filter((_, i) => i % 4 === 0).slice(0, 8);
render(<div>
  <h1>16 yadigar · Soft Heritage · her kartta 96 ve 56 px</h1>
  {[THEMES[0], THEMES[2]].map((t) => <>
    <div class="g">{HEIRLOOM_ART_IDS.map((id) => <div class="c" style={{ background: t.tokens['--surface'], color: t.tokens['--text'] }}><HeirloomArt id={id} size={96} /><div class="row"><HeirloomArt id={id} size={56} /></div>{id}</div>)}</div>
  </>)}
  <div class="g">{P.map((u) => <div class="c" style={{ background: THEMES[0].tokens['--surface'] }}><img src={u} width="72" height="72" style="border-radius:50%;background:linear-gradient(#5b2a5e,#e27a6b)" /></div>)}</div>
</div>, document.getElementById('lab')!);
