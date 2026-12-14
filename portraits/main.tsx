/**
 * Portrait lab (dev only): the painted portrait pool on all five themes, at the sizes the app uses, with every
 * frame kind, next to today's drawn avatar, and a real game's family as the Family screen lists it.
 * Open with `npm run dev` → http://localhost:5173/portraits/ . Not part of the app build (vite only bundles index.html).
 */
import { render, type ComponentChildren, type JSX } from 'preact';
import { useState } from 'preact/hooks';
import { THEMES, type ThemeDef } from '../src/themes/registry';
import { Avatar, type PortraitFrame } from '../src/ui/Avatar';
import { setPortraitsEnabled, portraitsEnabled } from '../src/ui/portraits';
import { PORTRAIT_IDENTITIES, PORTRAIT_STAGES } from '../src/content/portraits/identities';
import '../src/content/registry';
import { ageUp, choose, newGame } from '../src/engine/game';
import { portraitOf } from '../src/engine/portraits';
import { skinTone } from '../src/engine/skin';
import { ageOf } from '../src/engine/context';
import type { GameState, Profile } from '../src/engine/types';
import '../src/ui/fonts/bloom.css';
import '../src/ui/styles.css';

const CSS = `
html, body, #lab { height: auto; min-height: 100%; overflow: auto; }
body { background: #0E0D14; color: #EDE9F2; font-family: 'Nunito', system-ui, sans-serif; margin: 0; }
.l-wrap { padding: 20px 20px 80px; display: flex; flex-direction: column; gap: 22px; }
.l-head h1 { font-family: 'Fredoka', sans-serif; font-size: 26px; margin: 0 0 6px; }
.l-head p { margin: 4px 0; color: #B8B2C6; max-width: 900px; line-height: 1.45; }
.l-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.l-bar button { border: 1px solid #3A3650; background: #1A1825; color: #EDE9F2; border-radius: 999px; padding: 6px 12px; font-size: 13px; }
.l-bar button[aria-pressed='true'] { background: #EDE9F2; color: #141238; }
.l-cols { display: flex; gap: 14px; overflow-x: auto; padding-bottom: 8px; }
.l-col { flex: none; width: 400px; border-radius: 18px; padding: 14px; display: flex; flex-direction: column; gap: 12px; background: var(--bg); color: var(--text); font-family: var(--font-body); }
.l-title { font-family: var(--font-display); font-weight: 700; font-size: 14px; }
.l-label { font-size: 11px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); margin: 4px 0 2px; }
.l-grid { display: grid; grid-template-columns: 54px repeat(6, 1fr); gap: 6px 4px; align-items: center; font-size: 10px; color: var(--muted); }
.l-row { display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-end; }
.l-cap { display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 10px; color: var(--muted); }
`;

const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'tr' } };

/** A real family: a life played forward with the first enabled answer, so relatives exist at many ages. */
function family(seed: number, years: number): GameState {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'İzmir', seed }, profile);
  for (let y = 0; y < years && !s.dead; y++) {
    ageUp(s);
    for (let g = 0; s.pending && g < 8; g++) choose(s, (s.pending.choices.find((c) => !c.disabled) ?? s.pending.choices[0]).id);
  }
  return s;
}

const FRAMES: PortraitFrame[] = ['npc', 'friend', 'family', 'player', 'founder', 'deceased', 'selected'];
const FRAME_TR: Record<PortraitFrame, string> = { npc: 'NPC', friend: 'arkadaş', family: 'aile', player: 'oyuncu', founder: 'kurucu', deceased: 'vefat', selected: 'seçili' };
const STAGE_AGE: Record<string, number> = { baby: 1, child: 8, teen: 15, adult: 30, middle: 54, old: 78 };

function Col({ theme, children }: { theme: ThemeDef; children: ComponentChildren }) {
  return (
    <div class="l-col" style={theme.tokens as unknown as JSX.CSSProperties}>
      <div class="l-title">{theme.name}</div>
      {children}
    </div>
  );
}

function App() {
  const [on, setOn] = useState(portraitsEnabled());
  const [seed, setSeed] = useState(7);
  const [size, setSize] = useState(44);
  const s = family(seed, 42);
  const rels = s.player.relations.map((r) => ({ r, p: s.people[r.personId] })).filter((x) => x.p);
  const flip = () => { setPortraitsEnabled(!on); setOn(!on); };
  return (
    <div class="l-wrap">
      <style>{CSS}</style>
      <div class="l-head">
        <h1>Portre laboratuvarı</h1>
        <p>{PORTRAIT_IDENTITIES.length} kimlik × 6 evre, beş temada. Çerçeve bir bilgi katmanı: NPC ince tema, arkadaş ince nötr, aile ince sıcak, oyuncu altın, kurucu dekoratif altın, vefat soluk mat, seçili belirgin.</p>
        <div class="l-bar">
          <button aria-pressed={on} onClick={flip}>{on ? 'Portreler açık' : 'Çizim avatar'}</button>
          {[36, 44, 54, 64, 84].map((n) => <button aria-pressed={size === n} onClick={() => setSize(n)}>{n}px</button>)}
          <button onClick={() => setSeed(seed + 1)}>Başka aile (tohum {seed})</button>
        </div>
      </div>
      <div class="l-cols">
        {THEMES.map((t) => (
          <Col theme={t} key={`${t.id}-${on}-${size}-${seed}`}>
            <div class="l-label">Çerçeveler</div>
            <div class="l-row">
              {FRAMES.map((f, i) => {
                const id = PORTRAIT_IDENTITIES[i % PORTRAIT_IDENTITIES.length];
                return (
                  <div class="l-cap">
                    <Avatar id={id.id} gender={id.gender} age={40} size={size} label={id.id} tone={id.skin} portrait={id.id} frame={f} />
                    {FRAME_TR[f]}
                  </div>
                );
              })}
            </div>
            <div class="l-label">Havuz ({size}px)</div>
            <div class="l-grid">
              {PORTRAIT_IDENTITIES.map((id) => [
                <span>{id.id.replace('-001', '')}</span>,
                ...PORTRAIT_STAGES.map((st) => <Avatar id={id.id} gender={id.gender} age={STAGE_AGE[st]} size={size} label={`${id.id} ${st}`} tone={id.skin} portrait={id.id} />),
              ])}
            </div>
            <div class="l-label">Aile listesi (gerçek oyun, {ageOf(s, s.player)} yaş)</div>
            <div class="list">
              <div class="item">
                <Avatar id={s.player.id + s.player.firstName} gender={s.player.gender} age={ageOf(s, s.player)} size={58} label="" tone={skinTone(s, s.player)} portrait={portraitOf(s, s.player)} frame="founder" />
                <div class="item-title">{s.player.firstName} {s.player.lastName}</div>
              </div>
              {rels.slice(0, 8).map(({ r, p }) => (
                <div class="item" key={p.id}>
                  <Avatar id={p.id + p.firstName} gender={p.gender} age={ageOf(s, p)} size={44} label="" tone={skinTone(s, p)} portrait={portraitOf(s, p)} frame={r.kind === 'friend' ? 'friend' : r.kind === 'ex' ? 'npc' : 'family'} />
                  <div class="grow row between">
                    <div class="item-title">{p.firstName}</div>
                    <span class="item-sub">{r.kind} · {ageOf(s, p)} · ten {skinTone(s, p)}</span>
                  </div>
                </div>
              ))}
            </div>
          </Col>
        ))}
      </div>
    </div>
  );
}

render(<App />, document.getElementById('lab')!);
