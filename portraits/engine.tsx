/**
 * Portrait engine lab (dev only): each painted identity with the engine's layers (hair colour, outfit, glasses,
 * facial hair) at the sizes the app uses, and a real dynasty's faces over three generations.
 * `npm run dev` → http://localhost:5173/portraits/engine.html . Not part of the app build.
 */
import { render } from 'preact';
import { THEMES } from '../src/themes/registry';
import { Avatar } from '../src/ui/Avatar';
import { PORTRAIT_IDENTITIES, type PortraitStage } from '../src/content/portraits/identities';
import { hasBeardLayer } from '../src/ui/portraits/compose';
import '../src/content/registry';
import { ageUp, choose, newGame } from '../src/engine/game';
import { portraitProps, type PortraitDress } from '../src/engine/looks';
import { ageOf } from '../src/engine/context';
import { skinTone } from '../src/engine/skin';
import type { GameState, Profile } from '../src/engine/types';
import '../src/ui/fonts/bloom.css';
import '../src/ui/styles.css';

const CSS = `
html, body, #lab { height: auto; min-height: 100%; overflow: auto; }
body { margin: 0; font-family: 'Nunito', system-ui, sans-serif; }
.e-wrap { padding: 16px; display: flex; flex-direction: column; gap: 10px; background: var(--bg); color: var(--text); }
.e-row { display: flex; gap: 18px; align-items: center; flex-wrap: wrap; }
.e-cell { display: flex; gap: 6px; align-items: flex-end; }
.e-name { width: 90px; font-size: 11px; color: var(--muted); }
h2 { font-family: 'Fredoka', sans-serif; font-size: 18px; margin: 12px 0 4px; }
`;
const STAGE_AGE: Record<PortraitStage, number> = { baby: 1, child: 8, teen: 15, adult: 30, middle: 54, old: 78 };
const q = new URLSearchParams(location.search);
const stage = (q.get('stage') as PortraitStage) || 'adult';
const only = q.get('ids')?.split(',');

/** Five looks per identity: as painted, then four dressed variants spread over the options. */
function looks(i: number, idn: (typeof PORTRAIT_IDENTITIES)[0]): (PortraitDress | undefined)[] {
  const hairs = (['black', 'brown', 'blond', 'red'] as const).filter((h) => h !== idn.look.hairColor && (idn.skin < 4 || h === 'brown' || h === 'black'));
  const beard = idn.gender === 'male' && hasBeardLayer(idn.id, stage);
  // as in the game (engine/looks.ts portraitDress): middle age keeps half the grey, old age all of it
  const amt = stage === 'old' ? 0 : stage === 'middle' ? 0.5 : 1;
  const out = [
    undefined,
    { outfit: (i * 3) % 10 },
    { outfit: (i * 3 + 4) % 10, hair: hairs[0], glasses: { shape: 'rect', frame: 'black' }, beard },
    { outfit: (i * 3 + 7) % 10, hair: hairs[1] ?? hairs[0], glasses: { shape: 'round', frame: i % 2 ? 'tortoise' : 'gold' } },
    { outfit: (i * 3 + 1) % 10, hair: hairs[2] ?? hairs[0], beard },
  ] as (PortraitDress | undefined)[];
  return out.map((d) => (d?.hair ? (amt ? { ...d, hairAmount: amt } : { ...d, hair: undefined }) : d));
}

const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'tr' } };
function dynasty(seed: number, years: number): GameState {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'female', countryId: 'us', city: 'Denver', seed }, profile);
  for (let y = 0; y < years && !s.dead; y++) {
    ageUp(s);
    for (let g = 0; s.pending && g < 8; g++) choose(s, (s.pending.choices.find((c) => !c.disabled) ?? s.pending.choices[0]).id);
  }
  return s;
}

function App() {
  const theme = THEMES.find((t) => t.id === 'evening') ?? THEMES[0];
  const ids = PORTRAIT_IDENTITIES.filter((i) => !only || only.includes(i.id.replace(/-\d+$/, '')));
  const s = q.has('family') ? dynasty(Number(q.get('family')) || 3, 45) : undefined;
  return (
    <div class="e-wrap" style={theme.tokens as never}>
      <style>{CSS}</style>
      {!s &&
        ids.map((idn, i) => (
          <div class="e-row">
            <div class="e-name">{idn.id} · {stage}</div>
            {looks(i, idn).map((d) => (
              <div class="e-cell">
                {[152, 64, 44].map((size) => (
                  <Avatar id={idn.id} gender={idn.gender} age={STAGE_AGE[stage]} size={size} label="" tone={idn.skin} portrait={idn.id} dress={d} />
                ))}
              </div>
            ))}
          </div>
        ))}
      {s && (
        <>
          <h2>Aile: {s.player.firstName} ({ageOf(s, s.player)})</h2>
          <div class="e-row">
            {[s.player, ...s.player.relations.map((r) => s.people[r.personId])].filter(Boolean).map((p) => (
              <div class="e-cell" style={{ flexDirection: 'column', alignItems: 'center', fontSize: 10 }}>
                <Avatar id={p.id} gender={p.gender} age={ageOf(s, p)} size={64} label="" tone={skinTone(s, p)} {...portraitProps(s, p)} frame="family" />
                <span>{s.player.relations.find((r) => r.personId === p.id)?.kind ?? 'oyuncu'} {ageOf(s, p)}</span>
                <span>{p.look?.hairColor}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
render(<App />, document.getElementById('lab')!);
