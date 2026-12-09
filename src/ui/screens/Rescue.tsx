import { useState } from 'preact/hooks';
import type { AppApi } from '../app-state';
import { T } from '../../i18n/ui';

/**
 * Playtest round 4 (P0): shown instead of a blank page when the family save cannot be opened. The save itself is
 * kept aside in storage; the player can go back to the last good backup or start a new family (after a confirm).
 */
export function Rescue({ app }: { app: AppApi }) {
  const r = app.rescue!;
  const [confirmNew, setConfirmNew] = useState(false);
  const b = r.backup;
  return (
    <div class="screen" style={{ justifyContent: 'center' }}>
      <div class="card" role="alertdialog" aria-labelledby="rescue-title" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <h1 class="title-l" id="rescue-title">{T('Your save could not be opened')}</h1>
        <p class="muted" style={{ margin: 0 }}>
          {T('Part of it is missing or damaged. Nothing has been deleted: a copy of it is kept on this device.')}
        </p>
        {b ? (
          <button type="button" class="btn primary" onClick={app.restoreBackup}>
            {T('Restore the backup: {name}, {year}', { name: `${b.player.firstName} ${b.player.lastName}`, year: String(b.year) })}
          </button>
        ) : (
          <p class="muted" style={{ margin: 0 }}>{T('There is no backup of this family yet.')}</p>
        )}
        {confirmNew ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <strong>{T('Start a new family?')}</strong>
            <span class="muted">{T('The damaged save stays kept aside on this device, but you will not be able to play it.')}</span>
            <div class="row">
              <button type="button" class="btn small" style={{ color: 'var(--bad)' }} onClick={app.abandonBrokenSave}>
                {T('Yes, start a new family')}
              </button>
              <button type="button" class="btn small ghost" onClick={() => setConfirmNew(false)}>
                {T('Cancel')}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" class={b ? 'btn ghost' : 'btn primary'} onClick={() => setConfirmNew(true)}>
            {T('Start a new family')}
          </button>
        )}
      </div>
    </div>
  );
}
