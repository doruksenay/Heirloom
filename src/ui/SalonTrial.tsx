import type { AppApi } from './app-state';
import { T } from '../i18n/ui';
import { ALWAYS_COLLECT } from '../platform/playtest-data';

/**
 * Friends' test link only: the way in to the playable 3D living room (the Godot prototype, `salon/` beside the game on
 * gh-pages). It is its own page with its own small store; the game's saves are not read or written there. Nothing of it
 * loads before the link is opened. Store and web alpha builds never show this card (ALWAYS_COLLECT is false there).
 */
export function SalonTrial({ app }: { app: AppApi }) {
  if (!ALWAYS_COLLECT) return null;
  return (
    <section class="card tight" aria-labelledby="salon-trial" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div class="row between">
        <h2 class="title-l" id="salon-trial">{T('3D living room')}</h2>
        <span class="chip accent">{T('Trial')}</span>
      </div>
      <p class="muted small" style={{ margin: 0, lineHeight: 1.45 }}>
        {T('Walk around a family home in 1998. It is separate from your game and your save stays as it is. Downloads about 33 MB.')}
      </p>
      <a class="btn small" href={`./salon/?lang=${app.lang}`} style={{ textDecoration: 'none' }}>
        {T('Open the 3D living room')}
      </a>
    </section>
  );
}
