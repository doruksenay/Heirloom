import { useState } from 'preact/hooks';
import { furniture } from '../../engine/home';
import { T } from '../../i18n/ui';
import { Scene } from './Scene';
import { Salon, salonFrom } from './Salon';
import type { Owned, RoomSpec } from './types';
import bedroom from './rooms/yatak-iskandinav.json';
import kitchen from './rooms/mutfak-iskandinav.json';
import bath from './rooms/banyo.json';
import yard from './rooms/bahce.json';

/**
 * The home as painted rooms (scene kit): one tab per room, only the open room is drawn, so only its pictures load.
 * Every room is one fixed camera; owned furniture fills its slot, an empty slot shows nothing, fixed props stay.
 * Pets and the clock, piano, trophy and tea set heirlooms live in the living room; the horse in the garden.
 */
type RoomTab = 'salon' | 'bed' | 'kitchen' | 'bath' | 'garden';
const ROOMS: Record<Exclude<RoomTab, 'salon'>, RoomSpec> = {
  bed: bedroom as unknown as RoomSpec, kitchen: kitchen as unknown as RoomSpec, bath: bath as unknown as RoomSpec, garden: yard as unknown as RoomSpec,
};
const LABEL: Record<RoomTab, string> = { salon: 'Living room', bed: 'Bedroom', kitchen: 'Kitchen', bath: 'Bathroom', garden: 'Garden' };

export function House({ items, heirlooms, pets = [], garden }: { items: string[]; heirlooms: string[]; pets?: string[]; garden: boolean }) {
  const [tab, setTab] = useState<RoomTab>('salon');
  const owned: Owned = {};
  for (const id of items) {
    const f = furniture(id);
    if (f) owned[f.slot] = id;
  }
  if (pets.includes('horse')) owned.pet_horse = 'horse';   // the horse looks over the garden fence
  const tabs: RoomTab[] = garden ? ['salon', 'bed', 'kitchen', 'bath', 'garden'] : ['salon', 'bed', 'kitchen', 'bath'];
  const open = tab === 'garden' && !garden ? 'salon' : tab;
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div class="seg room-tabs" role="tablist" aria-label={T('Rooms')}>
        {tabs.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={open === t} aria-pressed={open === t} onClick={() => setTab(t)}>
            {T(LABEL[t])}
          </button>
        ))}
      </div>
      <div class="room" role="tabpanel">
        {open === 'salon' ? (
          <Salon {...salonFrom(owned as Record<string, string>, heirlooms, pets)} tag="home" label={T('Your living room')} />
        ) : (
          <Scene room={ROOMS[open]} owned={owned} tag={'home' + open} />
        )}
      </div>
    </section>
  );
}
