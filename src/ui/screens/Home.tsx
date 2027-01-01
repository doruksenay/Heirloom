import { SalonTrial } from '../SalonTrial';
import { useState } from 'preact/hooks';
import type { AppApi } from '../app-state';
import { activityUsesLeft, buyFurniture, doActivity, furniturePrice, placeFurniture, sellStoredFurniture, storedSalePrice } from '../../engine/game';
import { FURNITURE, SLOTS, STYLE_SETS, currentTier, furniture, furnitureEffect, homeTier, setProgress, type FurnitureDef } from '../../engine/home';
import { alivePets, displayName, kindLabel, petAge, petsOf, type Pet, type PetKind } from '../../engine/pets';
import { homeTitle } from '../../content/base/activities-home';
import { homeStoryView, renovateBlock } from '../../content/base/home-living';
import { liveStory } from '../../engine/home-story';
import { makeCtx } from '../../engine/context';
import { HeirloomArt } from '../art/HeirloomArt';
import { heirloomDef } from '../../engine/heirlooms';
import { fmtMoney } from '../../engine/context';
import { mortgagePayoff } from '../../engine/economy';
import { Icon } from '../icons';
import { FurnitureArt } from '../FurnitureArt';
import { House, ROOM_SLOTS, type RoomTab } from '../scene/House';
import { itemPicture } from '../art/itemRaster';
import { T, Tn, inDialect } from '../../i18n/ui';
import { capsName } from '../caps';
import { cityName } from '../../engine/places';

// ---------------------------------------------------------------- pets, drawn around their feet at (0, 0)

const NAMED_COATS: Record<string, [string, string]> = {
  Karabaş: ['#E3D3B8', '#2B2422'], // "black head"
  Pamuk: ['#F1ECE4', '#F1ECE4'], // "cotton"
  Duman: ['#9A9AA2', '#86868F'], // "smoke"
  Tarçın: ['#C9773A', '#B5662E'], // "cinnamon"
  Fındık: ['#9A6A3E', '#87592F'], // "hazelnut"
  Zeytin: ['#2E2A27', '#2E2A27'], // "olive"
  Boncuk: ['#3A3433', '#3A3433'],
  Limon: ['#E8D35A', '#E8D35A'],
  Maviş: ['#6FA8DC', '#6FA8DC'],
};
const COATS: Record<PetKind, string[]> = {
  dog: ['#C8925A', '#3A302C', '#E8DCC8', '#8A5A3A'],
  cat: ['#E59A4C', '#F1ECE4', '#555058', '#B9A48C'],
  bird: ['#8CCB5E', '#6FA8DC', '#E8D35A'],
  fish: ['#F08A3C', '#E8B33C', '#E8573C'],
  rabbit: ['#EDE6DD', '#A88A70', '#6B6260'],
  turtle: ['#6C8C45'],
  hamster: ['#D9A066', '#F1E4D0', '#B07A48'],
};
function coat(pet: Pet): [string, string] {
  const named = NAMED_COATS[pet.name];
  if (named) return named;
  const list = COATS[pet.kind];
  let h = 0;
  for (const ch of pet.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const c = list[h % list.length];
  return [c, c];
}
const INK = '#1C1622';

function PetShape({ pet }: { pet: Pet }) {
  const [body, head] = coat(pet);
  switch (pet.kind) {
    case 'dog':
      return (
        <g>
          <path d="M13 -17q9 -5 8 -14" stroke={body} stroke-width="3.5" fill="none" stroke-linecap="round" />
          {[-10, -5, 5, 10].map((x) => (
            <rect key={x} x={x - 1.8} y="-11" width="3.6" height="11" rx="1.5" fill={body} />
          ))}
          <ellipse cx="0" cy="-16" rx="15" ry="8.5" fill={body} />
          <circle cx="-15" cy="-25" r="7.5" fill={head} />
          <ellipse cx="-21.5" cy="-22.5" rx="4.5" ry="3.2" fill={head} />
          <ellipse cx="-11" cy="-24" rx="3" ry="6" fill={head} style={{ filter: 'brightness(0.75)' }} />
          <circle cx="-25.5" cy="-23.5" r="1.4" fill={INK} />
          <circle cx="-17.5" cy="-27" r="1.1" fill={head === '#2B2422' || head === '#2E2A27' || head === '#3A302C' ? '#F5EEE6' : INK} />
        </g>
      );
    case 'cat':
      return (
        <g>
          <path d="M-13 -3q-8 -1 -6 -8" stroke={body} stroke-width="3" fill="none" stroke-linecap="round" />
          <ellipse cx="0" cy="-8" rx="14" ry="8" fill={body} />
          <circle cx="11" cy="-15" r="6.5" fill={head} />
          <path d="M6.5 -19l1 -6 4 4zM12 -21l4 -4 1 6z" fill={head} />
          <path d="M9.5 -15.5h2M14 -15.5h2" stroke={INK} stroke-width="1.1" stroke-linecap="round" />
        </g>
      );
    case 'rabbit':
      return (
        <g>
          <circle cx="9" cy="-7" r="3" fill="#FFFFFF" />
          <ellipse cx="0" cy="-7" rx="9.5" ry="7" fill={body} />
          <circle cx="-8" cy="-12" r="5" fill={body} />
          <ellipse cx="-9" cy="-21" rx="1.8" ry="6" fill={body} transform="rotate(-12 -9 -21)" />
          <ellipse cx="-5.5" cy="-21" rx="1.8" ry="6" fill={body} transform="rotate(10 -5.5 -21)" />
          <circle cx="-10" cy="-13" r="0.9" fill={INK} />
        </g>
      );
    case 'turtle':
      return (
        <g>
          <ellipse cx="-12" cy="-4" rx="4" ry="3" fill="#A5B86A" />
          <rect x="-8" y="-4" width="3.5" height="4" rx="1.5" fill="#A5B86A" />
          <rect x="4" y="-4" width="3.5" height="4" rx="1.5" fill="#A5B86A" />
          <path d="M-10 -3a10 9 0 0 1 20 0z" fill={body} />
          <path d="M-5 -4l2 -5h6l2 5M0 -9v5" stroke="#47602C" stroke-width="1" fill="none" />
          <circle cx="-13.5" cy="-5" r="0.8" fill={INK} />
        </g>
      );
    case 'bird':
      return (
        <g>
          <ellipse cx="0" cy="-6" rx="5" ry="6.5" fill={body} />
          <circle cx="0" cy="-13" r="3.6" fill={body} />
          <path d="M-3.3 -13l-2.6 1 2.4 1z" fill="#E7A23C" />
          <path d="M3 -3l4 6-5 -2z" fill={body} />
          <circle cx="-1.2" cy="-13.8" r="0.8" fill={INK} />
        </g>
      );
    case 'fish':
      return (
        <g>
          <circle cx="0" cy="-11" r="11" fill="#9FD3E6" opacity="0.45" stroke="#CFEAF3" stroke-width="1.2" />
          <ellipse cx="-1" cy="-9" rx="4.2" ry="2.8" fill={body} />
          <path d="M3 -9l4 -3v6z" fill={body} />
          <path d="M-7 -20h14" stroke="#CFEAF3" stroke-width="1.5" />
        </g>
      );
    case 'hamster':
      return (
        <g>
          <ellipse cx="0" cy="-7" rx="10" ry="7.5" fill={body} />
          <ellipse cx="0" cy="-4.5" rx="6" ry="4" fill="#F6EBDD" />
          <circle cx="-6" cy="-13" r="2.6" fill={body} />
          <circle cx="6" cy="-13" r="2.6" fill={body} />
          <circle cx="-3" cy="-8.5" r="0.9" fill={INK} />
          <circle cx="3" cy="-8.5" r="0.9" fill={INK} />
          <circle cx="0" cy="-6.6" r="0.8" fill="#D77A7A" />
        </g>
      );
  }
}

/** Small square icon of a pet for lists. */
function PetIcon({ pet }: { pet: Pet }) {
  const pic = itemPicture('pet_' + pet.kind);
  if (pic) return <img class="item-pic" src={pic} width="40" height="40" loading="lazy" decoding="async" alt="" aria-hidden="true" style={{ flex: 'none', display: 'block' }} />;
  const box: Record<PetKind, string> = {
    dog: '-30 -36 54 40',
    cat: '-18 -28 38 32',
    rabbit: '-18 -30 34 34',
    turtle: '-19 -16 32 20',
    bird: '-9 -19 18 22',
    fish: '-13 -24 26 26',
    hamster: '-13 -18 26 20',
  };
  return (
    <svg viewBox={box[pet.kind]} width="34" height="34" aria-hidden="true">
      <PetShape pet={pet} />
    </svg>
  );
}

// ---------------------------------------------------------------- screen

/** Which room tab shows a furniture slot (the preview opens it). */
const roomOf = (slot: string): RoomTab => (Object.keys(ROOM_SLOTS) as RoomTab[]).find((r) => ROOM_SLOTS[r].includes(slot)) ?? 'salon';

/** The placed furniture with `id` standing in its spot instead (the free preview; nothing is bought). */
export function withPreview(items: string[], id: string | null): string[] {
  const f = id ? furniture(id) : undefined;
  if (!f) return items;
  return [...items.filter((x) => furniture(x)?.slot !== f.slot), f.id];
}

/** Why nothing can be bought, sold or moved from a cell. */
const inPrison = (lang: string) => (lang === 'tr' ? 'Cezaevindesin' : 'You are in prison');

function FurnitureRow({ app, f, garden, showSet, previewing, onTry }: { app: AppApi; f: FurnitureDef; garden: boolean; showSet: boolean; previewing: boolean; onTry: (id: string | null) => void }) {
  const s = app.game!;
  const p = s.player;
  const placed = p.home.furniture.includes(f.id);
  const stored = !placed && !!p.home.stored?.includes(f.id);
  const owned = placed || stored;
  const price = furniturePrice(s, f.id);
  const needsGarden = f.slot === 'garden' && !garden;
  const set = STYLE_SETS.find((x) => x.id === f.set);
  const replaces = placed ? undefined : p.home.furniture.map((id) => furniture(id)).find((x) => x?.slot === f.slot);
  const busy = p.jailYears > 0;
  return (
    <div class={`furn${placed ? ' owned' : ''}${previewing ? ' trying' : ''}`}>
      <div class="furn-pic">
        <FurnitureArt f={f} owned={owned} size={52} />
        {placed && (
          <span class="furn-placed" aria-hidden="true">
            <Icon name="check" size={12} />
          </span>
        )}
      </div>
      <div class="furn-name">{app.lang === 'tr' ? f.nameTr : inDialect(f.name)}</div>
      <div class="furn-sub">
        {T('+{n} Happiness', { n: f.happiness })}
        {furnitureEffect(f, app.lang) && ` · ${furnitureEffect(f, app.lang)}`}
        {set && showSet && ` · ${app.lang === 'tr' ? set.nameTr : inDialect(set.name)}`}
      </div>
      {/* friend playtest (2026-12-11): the piece it replaces goes into storage, not away */}
      {!placed && replaces && <div class="furn-sub muted">{T('{name} goes into storage', { name: app.lang === 'tr' ? replaces.nameTr : inDialect(replaces.name) })}</div>}
      {stored && <div class="furn-sub">{T('In storage · yours')}</div>}
      {/* playtest round 7 (S4-12): grey prices with money in the bank, and no word why */}
      {busy && !placed && <div class="furn-sub">{inPrison(app.lang)}</div>}
      {placed ? (
        <button type="button" class="btn small furn-buy" disabled>
          {T('Placed')}
        </button>
      ) : stored ? (
        <div class="furn-acts">
          <button type="button" class="btn small furn-buy" disabled={needsGarden || busy} onClick={() => { onTry(null); app.act((g) => void placeFurniture(g, f.id)); }}>
            {needsGarden ? T('Needs a garden') : T('Put it back')}
          </button>
          <button type="button" class="btn small ghost furn-buy" disabled={busy} onClick={() => app.act((g) => void sellStoredFurniture(g, f.id))}>
            {T('Sell {m}', { m: fmtMoney(storedSalePrice(s, f.id), p.countryId, app.lang) })}
          </button>
        </div>
      ) : (
        <div class="furn-acts">
          {/* friend playtest (2026-12-11): "let me try it before I buy it": a free look in the room, nothing is spent */}
          {!needsGarden && (
            <button type="button" class="btn small ghost furn-buy" aria-pressed={previewing} onClick={() => onTry(previewing ? null : f.id)}>
              {previewing ? T('Stop trying') : T('Try it')}
            </button>
          )}
          <button type="button" class="btn small furn-buy" disabled={needsGarden || p.money < price || busy} onClick={() => { onTry(null); app.act((g) => void buyFurniture(g, f.id)); }}>
            {needsGarden ? T('Needs a garden') : fmtMoney(price, p.countryId, app.lang)}
          </button>
        </div>
      )}
    </div>
  );
}

function PetRow({ app, pet }: { app: AppApi; pet: Pet }) {
  const s = app.game!;
  const age = petAge(pet, s.year);
  const older = pet.birthYear < s.player.birthYear;
  return (
    <div class="item">
      <div class="icon-box">
        <PetIcon pet={pet} />
      </div>
      <div class="grow" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div class="row between" style={{ gap: '8px' }}>
          <div class="item-title">{displayName(pet, app.lang)}</div>
          {(pet.tricks ?? 0) > 0 && <span class="chip">{Tn(pet.tricks ?? 0, '{n} trick', '{n} tricks')}</span>}
        </div>
        <div class="item-sub">
          {kindLabel(pet.kind, app.lang)} · {Tn(age, '{n} year old', '{n} years old')}
          {older && ` · ${T('Family pet')}`}
        </div>
        <div class="bar" role="meter" aria-label={T('Closeness')} aria-valuenow={pet.closeness} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${pet.closeness}%`, background: pet.closeness < 25 ? 'var(--bad)' : 'var(--accent)' }} />
        </div>
      </div>
    </div>
  );
}

export function Home({ app }: { app: AppApi }) {
  const s = app.game!;
  const p = s.player;
  const [view, setView] = useState<'room' | 'style'>('room');
  const [room, setRoom] = useState<RoomTab>('salon');
  const [trying, setTrying] = useState<string | null>(null);
  const tryOn = (id: string | null) => {
    setTrying(id);
    const f = id ? furniture(id) : undefined;
    if (f) {
      setRoom(roomOf(f.slot));
      // the room is above the list: bring it into view so the piece is seen in place
      if (typeof document !== 'undefined') document.querySelector('.house-preview')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };
  const tried = trying && !p.home.furniture.includes(trying) ? furniture(trying) : undefined;
  const tierId = currentTier(p);
  const tier = homeTier(tierId);
  const garden = !!tier?.garden;
  const title = p.ext?.house ? homeTitle(tierId, p.city, app.lang, p.countryId) : T(p.home.name);
  const pets = alivePets(p);
  const remembered = petsOf(p).filter((x) => !x.alive && !x.gone);

  const groups =
    view === 'room'
      ? // friend playtest (2026-12-10): "I want to do up the bathroom, but the list starts at the bedroom". The open room's
        // furniture comes first; the other rooms follow in their usual order.
        [...SLOTS]
          .sort((a, b) => Number(ROOM_SLOTS[room].includes(b.id)) - Number(ROOM_SLOTS[room].includes(a.id)))
          .map((sl) => ({ key: sl.id, label: app.lang === 'tr' ? sl.nameTr : inDialect(sl.name), items: FURNITURE.filter((f) => f.slot === sl.id), note: '' }))
      : [
          ...STYLE_SETS.map((st) => {
            const prog = setProgress(p.home.furniture, st.id, garden);
            return { key: st.id, label: app.lang === 'tr' ? st.nameTr : inDialect(st.name), items: FURNITURE.filter((f) => f.set === st.id), note: `${prog.have}/${prog.total}` };
          }),
          { key: 'basics', label: T('Basics'), items: FURNITURE.filter((f) => !f.set), note: '' },
        ];

  return (
    <div class="screen">
      <div class="row between" style={{ alignItems: 'flex-end' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div class="eyebrow">
            {capsName(cityName(p.city, app.lang), app.lang)}
            {tierId !== 'parents' && ` · ${p.home.owned ? T('Homeowner') : T('Renting')}`}
          </div>
          <h1 class="title-xl">{title}</h1>
        </div>
        {p.home.owned && (
          <div style={{ textAlign: 'right' }}>
            <div class="eyebrow">{T('Value')}</div>
            <div class="num" style={{ fontFamily: 'var(--font-figures)', fontWeight: 800, fontSize: 'calc(18px * var(--fs, 1))' }}>
              {fmtMoney(p.home.value, p.countryId, app.lang)}
            </div>
          </div>
        )}
      </div>

      {p.home.owned && p.home.loan && <MortgageCard app={app} />}

      <HomeStoryCard app={app} />

      <div class="house-preview">
        {tried && (
          <div class="banner try-banner" role="status">
            <span class="grow">{T('Trying: {name}. Nothing is spent until you buy it.', { name: app.lang === 'tr' ? tried.nameTr : inDialect(tried.name) })}{p.jailYears > 0 ? ` ${inPrison(app.lang)}.` : ''}</span>
            <button type="button" class="btn small" disabled={p.money < furniturePrice(s, tried.id) || p.jailYears > 0} onClick={() => { setTrying(null); app.act((g) => void buyFurniture(g, tried.id)); }}>
              {T('Buy {m}', { m: fmtMoney(furniturePrice(s, tried.id), p.countryId, app.lang) })}
            </button>
            <button type="button" class="btn small ghost" onClick={() => setTrying(null)}>
              {T('Cancel')}
            </button>
          </div>
        )}
        <House items={withPreview(p.home.furniture, tried ? tried.id : null)} heirlooms={s.dynasty.heirlooms.map((h) => h.defId)} pets={pets.map((x) => x.kind)} garden={garden} finish={liveStory(p)?.finish} tab={room} onTab={setRoom} />
      </div>

      <SalonTrial app={app} />

      <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div class="section-head">
          <h2 class="title-l">{T('Pets')}</h2>
          <span class="muted" style={{ fontSize: 'calc(13px * var(--fs, 1))' }}>
            {T('They stay with the house')}
          </span>
        </div>
        {pets.length === 0 && <div class="card tight muted">{T('No pets yet. Adopt one from Activities.')}</div>}
        <div class="list">
          {pets.map((pet) => (
            <PetRow key={pet.id} app={app} pet={pet} />
          ))}
        </div>
        {remembered.length > 0 && (
          <div class="muted" style={{ fontSize: 'calc(13px * var(--fs, 1))' }}>
            {T('In memory: {names}', { names: remembered.map((x) => displayName(x, app.lang)).join(', ') })}
          </div>
        )}
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div class="section-head">
          <h2 class="title-l">{T('Heirlooms')}</h2>
          <span class="muted" style={{ fontSize: 'calc(13px * var(--fs, 1))' }}>
            {T('Passed down, never sold')}
          </span>
        </div>
        {s.dynasty.heirlooms.length === 0 && <div class="card tight muted">{T('No heirlooms yet. Win a trophy, or keep something special long enough.')}</div>}
        <div class="list">
          {s.dynasty.heirlooms.map((h) => {
            const def = heirloomDef(h.defId);
            return (
              <div class="item heirloom-row" key={h.uid}>
                <HeirloomArt id={h.defId} size={56} />
                <div class="grow">
                  <div class="item-title">{h.name}</div>
                  <div class="item-sub">
                    {Tn(h.generations, 'Since {y} · {n} generation', 'Since {y} · {n} generations', { y: h.sinceYear })}
                  </div>
                  <div class="item-sub" style={{ marginTop: '4px' }}>
                    {h.story[h.story.length - 1]}
                  </div>
                </div>
                <span class="chip accent heirloom-power">
                  {app.lang === 'tr' ? def.effectTr : inDialect(def.effect)}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div class="section-head">
          <h2 class="title-l">{T('Decorate')}</h2>
          <span class="muted num" style={{ fontSize: 'calc(13px * var(--fs, 1))' }}>
            {T('Bank {m}', { m: fmtMoney(p.money, p.countryId, app.lang) })}
          </span>
        </div>
        <div class="seg" role="group" aria-label={T('Group furniture')}>
          <button type="button" aria-pressed={view === 'room'} onClick={() => setView('room')}>
            {T('By room')}
          </button>
          <button type="button" aria-pressed={view === 'style'} onClick={() => setView('style')}>
            {T('By style')}
          </button>
        </div>
        {view === 'style' && <div class="muted" style={{ fontSize: 'calc(13px * var(--fs, 1))' }}>{T('Complete a style set for +1 Happiness every year.')}</div>}
        {groups.map((g) => (
          <div key={g.key} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div class="row between">
              <div class="eyebrow">{g.label}</div>
              {g.note && <span class="chip accent num">{g.note}</span>}
            </div>
            <div class="furn-grid">
              {g.items.map((f) => (
                <FurnitureRow key={f.id} app={app} f={f} garden={garden} showSet={view === 'room'} previewing={trying === f.id} onTry={tryOn} />
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

/**
 * Living homes pilot (2026-12-14): what kind of home this is (rented, the first family home, done up), who owned it
 * before, and which pieces came from earlier generations. Owners can open the renovation decision from here.
 */
function HomeStoryCard({ app }: { app: AppApi }) {
  const s = app.game!;
  const p = s.player;
  const v = homeStoryView(p, app.lang);
  if (v.look === 'parents' && !v.lines.length) return null;
  const c = makeCtx(s);
  const block = p.home.owned ? renovateBlock(c) : '';
  const canAct = activityUsesLeft(s) > 0;
  return (
    <section class="card tight home-story" aria-label={v.state} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <div class="row between">
        <div class="row" style={{ gap: '8px' }}>
          <Icon name="home" size={18} />
          <span class="item-title">{v.state}</span>
        </div>
        {p.home.owned && (
          <button
            type="button"
            class="btn small"
            disabled={!!block || !canAct}
            onClick={() => {
              let opened = false;
              app.act((g) => {
                doActivity(g, 'home_renovate');
                opened = !!g.pending;
              });
              if (opened) app.go('life');
            }}
          >
            {app.lang === 'tr' ? 'Tadilat' : 'Renovate'}
          </button>
        )}
      </div>
      {v.lines.map((l) => (
        <div class="item-sub">{l}</div>
      ))}
      {p.home.owned && block && <div class="muted" style={{ fontSize: 'calc(12px * var(--fs, 1))' }}>{block}</div>}
    </section>
  );
}

/** The home loan: what is left, the yearly instalment and the years to go (review 5 §3.7). */
function MortgageCard({ app }: { app: AppApi }) {
  const p = app.game!.player;
  const loan = p.home.loan!;
  const total = loan.payment * loan.term;
  const paid = Math.max(0, Math.min(100, Math.round(100 * (1 - loan.balance / Math.max(1, total)))));
  const money = (n: number) => fmtMoney(n, p.countryId, app.lang);
  return (
    <section class="card tight" aria-label={T('Mortgage')} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div class="row between">
        <div class="row" style={{ gap: '8px' }}>
          <Icon name="home" size={18} />
          <span class="item-title">{T('Mortgage')}</span>
        </div>
        <span class="muted num" style={{ fontSize: 'calc(13px * var(--fs, 1))' }}>
          {Tn(loan.yearsLeft, '{n} year to go', '{n} years to go')}
        </span>
      </div>
      <div class="bar" role="meter" aria-label={T('Paid off')} aria-valuenow={paid} aria-valuemin={0} aria-valuemax={100}>
        <div style={{ width: `${paid}%`, background: 'var(--accent)' }} />
      </div>
      <div class="row between" style={{ fontSize: 'calc(13px * var(--fs, 1))' }}>
        <span class="muted">
          {/* round 5 (P2): the sum of every future instalment (interest included) looked like the debt; selling the home
              pays off much less. Show what paying it off today would cost, as the sale does */}
          {T('To clear it today')} <b class="num">{money(mortgagePayoff(loan))}</b>
        </span>
        <span class="muted">
          {T('Yearly payment')} <b class="num">{money(loan.payment)}</b>
        </span>
      </div>
    </section>
  );
}
