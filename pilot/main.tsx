/**
 * Matte Dusk pilot (dev only): the eight Golden Reference assets, today's Heirloom Dusk drawing next to the
 * Matte candidates dropped in pilot/assets, on all five themes, at the sizes and in the places the app uses.
 * Open with `npm run dev` → http://localhost:5173/pilot/ . Not part of the app build (vite only bundles index.html).
 */
import { render, type ComponentChildren, type JSX } from 'preact';
import { useState } from 'preact/hooks';
import { THEMES, type ThemeDef } from '../src/themes/registry';
import { Avatar } from '../src/ui/Avatar';
import { HeirloomArt } from '../src/ui/art/HeirloomArt';
import { RibbonIcon } from '../src/ui/art/RibbonIcon';
import { FurnitureArt } from '../src/ui/FurnitureArt';
import { SceneArt } from '../src/ui/scenes/SceneArt';
import { PetShape, Room } from '../src/ui/screens/Home';
import { skinParts } from '../src/ui/skins';
import { Icon } from '../src/ui/icons';
import { furniture } from '../src/engine/home';
import { setUiLang } from '../src/i18n/ui';
import type { Pet } from '../src/engine/pets';
import { REFS, MATTE_TOKENS, MATTE_DUSK_PRESET, candidatesFor, contrast, type Candidate, type RefSpec } from './refs';
import '../src/ui/fonts/bloom.css';
import '../src/ui/styles.css';

const CSS = `
html, body, #pilot { height: auto; min-height: 100%; overflow: auto; }
body { background: #0E0D14; color: #EDE9F2; font-family: 'Nunito', system-ui, sans-serif; margin: 0; }
.p-wrap { padding: 20px 20px 80px; display: flex; flex-direction: column; gap: 28px; }
.p-head h1 { font-family: 'Fredoka', sans-serif; font-size: 26px; margin: 0 0 6px; }
.p-head p { margin: 4px 0; color: #B8B2C6; max-width: 900px; line-height: 1.45; }
.p-toggles { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.p-toggles button { border: 1px solid #3A3650; background: #1A1825; border-radius: 999px; padding: 6px 12px; font-size: 13px; }
.p-toggles button[aria-pressed='true'] { background: #EDE9F2; color: #141238; border-color: #EDE9F2; }
.p-sec > h2 { font-family: 'Fredoka', sans-serif; font-size: 20px; margin: 0 0 4px; color: #EDE9F2; }
.p-spec { color: #B8B2C6; font-size: 13px; margin: 2px 0 10px; line-height: 1.45; max-width: 980px; }
.p-spec code { color: #F0DDC0; }
.p-cols { display: flex; gap: 14px; overflow-x: auto; padding-bottom: 8px; }
.p-col { flex: none; width: 380px; border-radius: 18px; padding: 14px; display: flex; flex-direction: column; gap: 12px;
  background: var(--bg); color: var(--text); font-family: var(--font-body); }
.p-col-title { font-family: var(--font-display); font-weight: 700; font-size: 14px; display: flex; justify-content: space-between; }
.p-label { font-size: 11px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); margin: 4px 0 2px; }
.p-sizes { display: flex; align-items: flex-end; gap: 14px; flex-wrap: wrap; }
.p-size { display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 10px; color: var(--muted); }
.p-drop { border: 1.5px dashed var(--line); border-radius: 8px; display: flex; align-items: center; justify-content: center;
  font-size: 10px; color: var(--muted); text-align: center; box-sizing: border-box; padding: 2px; line-height: 1.2; }
.p-ctx { border-radius: 14px; outline: 1px solid var(--line); padding: 12px; display: flex; flex-direction: column; gap: 10px; }
.p-ctx .sheet { animation: none; max-height: none; border-radius: 22px; padding: 18px 16px; }
.p-sheet { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; align-items: end; justify-items: center; }
.p-sheet .wide { grid-column: 1 / -1; justify-self: stretch; }
.p-sw { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.p-sw div { border-radius: 8px; padding: 6px; font-size: 10px; line-height: 1.25; min-height: 44px; display: flex; flex-direction: column; justify-content: flex-end; }
.p-sw .warn { outline: 2px dashed var(--bad); outline-offset: -2px; }
.p-note { font-size: 12px; color: var(--text-soft); line-height: 1.4; }
.p-room { position: relative; }
.p-room img { position: absolute; display: block; }
`;

/** A theme's tokens applied to one column only, so all five can sit side by side. */
function ThemeCol({ theme, children }: { theme: ThemeDef; children: ComponentChildren }) {
  return (
    <div class="p-col" style={theme.tokens as unknown as JSX.CSSProperties} data-theme={theme.id}>
      <div class="p-col-title">
        <span>{theme.name}</span>
        <span style={{ color: 'var(--muted)', fontWeight: 600 }}>{theme.dark ? 'koyu' : 'açık'}</span>
      </div>
      {children}
    </div>
  );
}

function Drop({ w, h, round, text = 'aday yok' }: { w: number | string; h: number | string; round?: boolean; text?: string }) {
  return (
    <div class="p-drop" style={{ width: w, height: h, borderRadius: round ? '50%' : undefined }}>
      {text}
    </div>
  );
}

/** A candidate file at a box size. Avatars sit in the same filled circle the app paints. */
function Cand({ c, w, h, round, cover }: { c: Candidate; w: number | string; h: number | string; round?: boolean; cover?: boolean }) {
  const img = <img src={c.url} alt={c.file} style={{ width: '100%', height: '100%', objectFit: cover ? 'cover' : 'contain', display: 'block' }} />;
  if (round) return <div style={{ width: w, height: h, borderRadius: '50%', overflow: 'hidden', background: 'var(--surface-2)', flex: 'none' }}>{img}</div>;
  return <div style={{ width: w, height: h, flex: 'none', borderRadius: cover ? '14px' : undefined, overflow: 'hidden' }}>{img}</div>;
}

// ---------------------------------------------------------------- sample people, pets and rooms

const ADULT = { id: 'pilot-deniz', gender: 'female' as const, age: 28 };
const ELDER = { id: 'pilot-hasan-dede', gender: 'male' as const, age: 79 };
const CAT: Pet = { id: 'pilot-cat', kind: 'cat', name: 'Tarçın', num: 1, birthYear: 2050, lifespan: 16, closeness: 80, alive: true };
const STATS = { happiness: 86, health: 94, smarts: 78, looks: 65 };
const SOFA_IDS = ['sofa_basic', 'sofa_sedir', 'sofa_linen', 'sofa_velvet'];

/** Room-space box (in the 440×260 room) where a candidate is placed, from its bottom-centre anchor. */
const ROOM_BOX = { sofa: { x: 162, y: 112, w: 120, h: 64 }, cat: { x: 268, y: 212, w: 40, h: 32 } };
const pct = (v: number, of: number) => `${(v / of) * 100}%`;

function RoomWith({ sofa, cat }: { sofa: 'current' | Candidate | null; cat: 'current' | Candidate | null }) {
  const items = sofa === 'current' ? ['sofa_basic'] : [];
  const pets = cat === 'current' ? [CAT] : [];
  const over = (c: Candidate | null | 'current', box: { x: number; y: number; w: number; h: number }) =>
    c && c !== 'current' ? (
      <img src={c.url} alt={c.file} style={{ left: pct(box.x, 440), top: pct(box.y, 260), width: pct(box.w, 440), height: pct(box.h, 260), objectFit: 'contain', objectPosition: 'bottom' }} />
    ) : null;
  return (
    <div class="p-room">
      <Room items={items} heirlooms={[]} pets={pets} garden={false} noSeat={sofa !== 'current'} />
      {over(sofa, ROOM_BOX.sofa)}
      {over(cat, ROOM_BOX.cat)}
    </div>
  );
}

const CatIcon = ({ size = 34 }: { size?: number }) => (
  <svg viewBox="-18 -28 38 32" width={size} height={size} aria-hidden="true">
    <PetShape pet={CAT} />
  </svg>
);

// ---------------------------------------------------------------- today's drawing per reference

function current(ref: RefSpec, size: number): ComponentChildren {
  switch (ref.id) {
    case 'adult-avatar':
      return <Avatar {...ADULT} size={size} label="Deniz" tone={1} />;
    case 'elder-avatar':
      return <Avatar {...ELDER} size={size} label="Hasan" tone={2} />;
    case 'pocket-watch':
      return <HeirloomArt id="clock" size={size} />;
    case 'sofa':
      return <FurnitureArt f={furniture('sofa_basic')!} size={size} />;
    case 'cat':
      return <CatIcon size={size} />;
    case 'medal':
      return <RibbonIcon id="three_generations" size={size} />;
    case 'family-dinner':
      return <SceneArt id="family_portrait" />;
    case 'hospital':
      return null;
  }
}

/** A candidate (or the drop placeholder) at one of the app's sizes. */
function candAt(ref: RefSpec, c: Candidate | undefined, size: number): ComponentChildren {
  const [vw, vh] = ref.viewBox;
  if (ref.level === 'L3') return c ? <Cand c={c} w="100%" h="auto" cover /> : <Drop w="100%" h={142} text={`${ref.id}.svg buraya`} />;
  const round = ref.id.endsWith('avatar');
  // wide canvases (sofa, cat) fit inside the square list icon the app uses
  const w = vw >= vh ? size : (size * vw) / vh;
  const h = vw >= vh ? (size * vh) / vw : size;
  const box = round ? { w: size, h: size } : { w, h };
  return c ? <Cand c={c} w={box.w} h={box.h} round={round} /> : <Drop w={box.w} h={box.h} round={round} />;
}

// ---------------------------------------------------------------- the real places each asset appears

function LifeHeader({ art, elder, theme }: { art: ComponentChildren; elder?: boolean; theme: ThemeDef }) {
  const { Stats, AgeButton } = skinParts(theme.skin);
  return (
    <div class="life" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div class="row life-id">
        {art}
        <div class="grow" style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <h1 class="life-name">{elder ? 'Hasan Yılmaz' : 'Deniz Yılmaz'}</h1>
          <div class="muted life-meta">
            <b>{elder ? 79 : 28}</b> · {elder ? 'Emekli öğretmen' : 'Mühendis'}
          </div>
          <div class="muted life-meta">İstanbul, Türkiye</div>
        </div>
      </div>
      <div class="ledger" role="list" data-n="4">
        {[['Banka', '₺485B'], ['Maaş / yıl', '₺960B'], ['Yadigârlar', '3'], ['Nesil', '2']].map(([k, v], i) => (
          <div class="ledger-item" key={k}>
            <span class="k">{k}</span>
            <span class={`v num${i === 2 ? ' accent' : ''}`}>{v}</span>
          </div>
        ))}
      </div>
      <Stats stats={STATS} compact={false} onToggle={() => {}} />
      <AgeButton onClick={() => {}} />
    </div>
  );
}

function HeirloomRow({ art }: { art: ComponentChildren }) {
  return (
    <div class="list">
      <div class="item">
        {art}
        <div class="grow">
          <div class="item-title">Dedemin cep saati</div>
          <div class="item-sub">2031'den beri · 3 nesil</div>
          <div class="item-sub" style={{ marginTop: '4px' }}>Babam düğün gününde yeleğine taktı.</div>
        </div>
        <span class="chip accent" style={{ whiteSpace: 'normal', textAlign: 'right', maxWidth: '96px' }}>
          Her hayatta bir olayı geri alır
        </span>
      </div>
    </div>
  );
}

function RibbonGrid({ c }: { c: Candidate | 'current' | undefined }) {
  const ids = ['three_generations', 'soulmates', 'big_family', 'heartbreaker'];
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
      {ids.map((id, i) => (
        <div key={id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', padding: '8px 4px 6px', borderRadius: '12px', background: 'var(--surface)', opacity: i === 3 ? 0.7 : 1 }}>
          {c === 'current' ? <RibbonIcon id={id} size={44} locked={i === 3} /> : c ? <Cand c={c} w={44} h={44} /> : <Drop w={44} h={44} />}
          <span class="muted" style={{ fontSize: '11px', fontWeight: 700, lineHeight: 1.2 }}>{i === 3 ? '???' : ['Üç kuşak', 'Ruh eşi', 'Kalabalık aile'][i]}</span>
        </div>
      ))}
    </div>
  );
}

const EVENT_TEXT = {
  'family-dinner': { icon: 'family', eyebrow: 'Yaş 34 · aile', title: 'Bayram sofrası', body: 'Bütün aile babaannenin evinde toplandı. Masada tabak koyacak yer kalmadı.', choices: ['Bulaşığı sen üstlen', 'Dedeyle tavla oyna'] },
  hospital: { icon: 'bolt', eyebrow: 'Yaş 61 · sağlık', title: 'Kontrol sonuçları', body: 'Doktor sonuçlara bakarken bir süre sessiz kaldı.', choices: ['Ayrıntıları sor', 'İkinci bir görüş al'] },
} as const;

function EventSheet({ id, art }: { id: 'family-dinner' | 'hospital'; art: ComponentChildren }) {
  const e = EVENT_TEXT[id];
  return (
    <div class="sheet">
      <div class="row" style={{ gap: '10px' }}>
        <div class="icon-box" style={{ width: '40px', height: '40px' }}>
          <Icon name={e.icon} />
        </div>
        <div class="eyebrow">{e.eyebrow}</div>
      </div>
      {art}
      <h2 style={{ fontSize: '25px', fontWeight: 800, lineHeight: 1.15 }}>{e.title}</h2>
      <p style={{ margin: 0, lineHeight: 1.5, color: 'var(--text-soft)', fontSize: '16px' }}>{e.body}</p>
      <div class="list" style={{ gap: '10px' }}>
        {e.choices.map((ch) => (
          <button type="button" class="choice" key={ch}>
            <span>{ch}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Context({ spec: ref, theme, c }: { spec: RefSpec; theme: ThemeDef; c: Candidate | 'current' | undefined }) {
  const isCur = c === 'current';
  const cand = isCur ? undefined : c;
  switch (ref.id) {
    case 'adult-avatar':
    case 'elder-avatar':
      return <LifeHeader theme={theme} elder={ref.id === 'elder-avatar'} art={isCur ? current(ref, 58) : candAt(ref, cand, 58)} />;
    case 'pocket-watch':
      return <HeirloomRow art={isCur ? current(ref, 56) : candAt(ref, cand, 56)} />;
    case 'sofa':
      return <RoomWith sofa={isCur ? 'current' : (cand ?? null)} cat={null} />;
    case 'cat':
      return <RoomWith sofa="current" cat={isCur ? 'current' : (cand ?? null)} />;
    case 'medal':
      return <RibbonGrid c={c} />;
    case 'family-dinner':
    case 'hospital':
      return <EventSheet id={ref.id} art={isCur ? current(ref, 342) : candAt(ref, cand, 342)} />;
  }
}

// ---------------------------------------------------------------- page sections

function RefSection({ spec: ref, themes }: { spec: RefSpec; themes: ThemeDef[] }) {
  const cands = candidatesFor(ref.id);
  const shown: (Candidate | undefined)[] = cands.length ? cands : [undefined];
  return (
    <section class="p-sec" id={ref.id}>
      <h2>
        {ref.name} <span style={{ color: '#8C86A0', fontSize: '14px' }}>· {ref.level}</span>
      </h2>
      <div class="p-spec">
        Canvas <code>0 0 {ref.viewBox[0]} {ref.viewBox[1]}</code> · uygulamadaki boyutlar {ref.sizes.join(', ')} px · {ref.anchor}
        <br />
        Bugün: {ref.current} · Adaylar: {cands.length ? cands.map((c) => c.file).join(', ') : <i>yok, pilot/assets/{ref.id}.svg</i>}
      </div>
      <div class="p-cols">
        {themes.map((t) => (
          <ThemeCol theme={t} key={t.id}>
            <div class="p-label">Hedef boyutlarda</div>
            {ref.level === 'L2' ? (
              <>
                <div class="p-sizes">
                  {ref.sizes.map((s) => (
                    <div class="p-size" key={s}>
                      {ref.id === 'sofa' ? <div style={{ display: 'flex', gap: '6px' }}>{SOFA_IDS.map((id) => <FurnitureArt key={id} f={furniture(id)!} size={s} />)}</div> : current(ref, s)}
                      şimdiki · {s}
                    </div>
                  ))}
                </div>
                {shown.map((c, i) => (
                  <div key={c?.file ?? i} style={{ display: 'contents' }}>
                  {c && <div class="p-note">{c.file}</div>}
                  <div class="p-sizes">
                    {ref.sizes.map((s) => (
                      <div class="p-size" key={s}>
                        {candAt(ref, c, s)}
                        matte · {s}
                      </div>
                    ))}
                    {(ref.id === 'sofa' || ref.id === 'cat') && (
                      <div class="p-size">
                        {candAt(ref, c, ref.viewBox[0] * 1.5)}
                        oda ölçeği
                      </div>
                    )}
                  </div>
                  </div>
                ))}
              </>
            ) : (
              <div class="p-note">Sahneler kart genişliğinde gösterilir, bağlamda görün.</div>
            )}
            <div class="p-label">Gerçek ekranda · şimdiki Dusk</div>
            <div class="p-ctx">{ref.id === 'hospital' ? <EventSheet id="hospital" art={null} /> : <Context spec={ref} theme={t} c="current" />}</div>
            {shown.map((c, i) => (
              <div key={c?.file ?? i} style={{ display: 'contents' }}>
                <div class="p-label">Gerçek ekranda · {c ? c.file : 'Matte aday (boş)'}</div>
                <div class="p-ctx">
                  <Context spec={ref} theme={t} c={c} />
                </div>
              </div>
            ))}
          </ThemeCol>
        ))}
      </div>
    </section>
  );
}

/** Doc §11: all eight on one contact sheet, today's set above the candidate set, per theme. */
function ContactSheet({ themes }: { themes: ThemeDef[] }) {
  const sheet = (which: 'current' | 'matte') => (
    <div class="p-sheet">
      {REFS.map((ref) => {
        const c = candidatesFor(ref.id)[0];
        const size = ref.id === 'sofa' || ref.id === 'cat' ? 72 : ref.sizes[ref.sizes.length - 1] === 96 ? 64 : 58;
        if (ref.level === 'L3')
          return (
            <div class="wide" key={ref.id}>
              {which === 'current' ? current(ref, 342) ?? <Drop w="100%" h={142} text="bugün sahne yok" /> : candAt(ref, c, 342)}
            </div>
          );
        return <div key={ref.id}>{which === 'current' ? (ref.id === 'sofa' ? current(ref, 64) : current(ref, size)) : candAt(ref, c, size)}</div>;
      })}
    </div>
  );
  return (
    <section class="p-sec" id="contact">
      <h2>Kontak sayfası</h2>
      <div class="p-spec">Sekiz referans tek sayfada: üstte bugünkü Heirloom Dusk, altta Matte adaylar (her referansın ilk adayı). Toplu üretimden önce bu ikisi beş temada yan yana okunmalı.</div>
      <div class="p-cols">
        {themes.map((t) => (
          <ThemeCol theme={t} key={t.id}>
            <div class="p-label">Şimdiki Dusk</div>
            {sheet('current')}
            <div class="p-label">Matte Dusk adayları</div>
            {sheet('matte')}
          </ThemeCol>
        ))}
      </div>
    </section>
  );
}

/** The doc's warning: matte illustration colours next to the vivid UI colours. Dashed = barely visible on this background. */
function PaletteClash({ themes }: { themes: ThemeDef[] }) {
  const ui = ['--accent', '--accent-2', '--stat-happiness', '--stat-health', '--stat-smarts', '--stat-looks'];
  return (
    <section class="p-sec" id="palette">
      <h2>Palet çakışması</h2>
      <div class="p-spec">
        Üstte temanın canlı UI renkleri, altta önerilen mat asset paleti. Kesik çerçeveli kutular temanın yüzeyine göre kontrastı 1,6'nın altında kalan renkler: o temada
        silüet kenarı olarak kaybolur, kontur ya da yüzey ayrımı gerekir.
      </div>
      <div class="p-cols">
        {themes.map((t) => {
          const surf = t.tokens['--surface'];
          const sw = (name: string, hex: string, key: string) => {
            const low = hex.startsWith('#') && contrast(hex, surf) < 1.6;
            return (
              <div key={key} class={low ? 'warn' : undefined} style={{ background: hex, color: contrast(hex, '#000000') > 7 ? '#1A1625' : '#FFF4EC' }}>
                {name}
                <br />
                {hex}
              </div>
            );
          };
          return (
            <ThemeCol theme={t} key={t.id}>
              <div class="p-label">UI (stat ve buton)</div>
              <div class="p-sw">{ui.filter((k) => t.tokens[k]).map((k) => sw(k.replace('--', ''), t.tokens[k], k))}</div>
              <div class="p-label">Warm Memories</div>
              <div class="p-sw" style={{ background: 'var(--surface)', padding: '6px', borderRadius: '10px' }}>{MATTE_TOKENS.map(([n, h]) => sw(n, h, n))}</div>
              <div class="p-label">Matte Dusk preset</div>
              <div class="p-sw" style={{ background: 'var(--surface)', padding: '6px', borderRadius: '10px' }}>{MATTE_DUSK_PRESET.map(([n, h]) => sw(n, h, n))}</div>
            </ThemeCol>
          );
        })}
      </div>
    </section>
  );
}

function Pilot() {
  const [on, setOn] = useState<string[]>(THEMES.map((t) => t.id));
  const themes = THEMES.filter((t) => on.includes(t.id));
  const filled = REFS.filter((r) => candidatesFor(r.id).length).length;
  return (
    <div class="p-wrap">
      <header class="p-head">
        <h1>Matte Dusk pilotu · altın referans seti</h1>
        <p>
          Bugünkü Heirloom Dusk çizimleri ile <b>pilot/assets</b> klasörüne bırakılan Matte adaylar, beş temada, uygulamadaki gerçek boyut ve yerlerinde. Prompt'lar ve ölçüler:{' '}
          <code>pilot/PROMPTS.md</code>. Aday: {filled}/8.
        </p>
        <p>Yalnızca geliştirme için: uygulama build'ine girmez, mevcut asset'lerin hiçbiri değişmez.</p>
        <div class="p-toggles">
          {THEMES.map((t) => (
            <button type="button" key={t.id} aria-pressed={on.includes(t.id)} onClick={() => setOn(on.includes(t.id) ? on.filter((x) => x !== t.id) : [...on, t.id])}>
              {t.name}
            </button>
          ))}
          <span style={{ width: '12px' }} />
          {['contact', 'palette', ...REFS.map((r) => r.id)].map((id) => (
            <a key={id} href={`#${id}`} style={{ color: '#B8B2C6', fontSize: '13px', alignSelf: 'center' }}>
              {id === 'contact' ? 'kontak' : id === 'palette' ? 'palet' : REFS.find((r) => r.id === id)!.name}
            </a>
          ))}
        </div>
      </header>
      <ContactSheet themes={themes} />
      <PaletteClash themes={themes} />
      {REFS.map((r) => (
        <RefSection spec={r} themes={themes} key={r.id} />
      ))}
    </div>
  );
}

setUiLang('tr');
for (const t of THEMES) void t.loadFonts?.();
const style = document.createElement('style');
style.textContent = CSS;
document.head.appendChild(style);
render(<Pilot />, document.getElementById('pilot')!);
