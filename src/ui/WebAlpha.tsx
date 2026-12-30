import { useState } from 'preact/hooks';
import type { AppApi } from './app-state';
import { T } from '../i18n/ui';
import { Modal } from './Modal';
import { Icon } from './icons';
import { familyNudge } from '../platform/web-alpha';
import { saveFamilyFile } from './screens/Backup';
import { FeedbackCard } from './FeedbackSheet';
import { WEB_FEEDBACK_URL } from '../platform/channel';
import { track } from '../platform/analytics';

/**
 * The web alpha's own pieces (public web build only, platform/channel.ts): the one-time welcome card, the reminder to
 * save the family to a file, and the alpha card in Settings.
 */

/** Once, the first time the game opens after the intro: what an alpha is, where the family is kept, how to tell us. */
export function AlphaWelcome({ app }: { app: AppApi }) {
  if (app.profile.alphaNoticeSeen || !app.profile.introSeen) return null;
  const close = () => app.updateProfile((p) => ({ ...p, alphaNoticeSeen: true }));
  return (
    <Modal card labelledby="alpha-title" onClose={close} backdropStyle={{ background: 'rgba(0,0,0,0.7)', zIndex: 900 }} style={{ width: 'min(92%, 400px)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div class="eyebrow">{T('Web alpha')}</div>
      <h2 id="alpha-title" class="title-l">{T('Welcome to the Heirloom alpha')}</h2>
      <p class="muted" style={{ margin: 0, lineHeight: 1.5 }}>{T('The game is free and still being finished, so you may meet a bug or two. Tell us about them in Settings.')}</p>
      <p class="muted" style={{ margin: 0, lineHeight: 1.5 }}>{T('Your family is kept in this browser only. Save it to a file now and then (Settings → Family file) so it can never get lost.')}</p>
      <button type="button" class="btn primary" onClick={close}>
        {T('Got it')}
      </button>
      <a class="btn small ghost" href="./privacy.html" target="_blank" rel="noopener" style={{ alignSelf: 'center', textDecoration: 'none' }}>
        {T('Privacy policy')}
      </a>
    </Modal>
  );
}

/** A small card on the Life screen when the family should be saved to a file (rules in platform/web-alpha.ts). */
export function FamilyFileNudge({ app }: { app: AppApi }) {
  const [busy, setBusy] = useState(false);
  const reason = app.mode === 'family' ? familyNudge(app.profile, app.family) : null;
  if (!reason) return null;
  const text =
    reason === 'newgen'
      ? T('A new generation! Save the family to a file so this browser is not its only home.')
      : reason === 'week'
        ? T('Your family has moved on since the last file. Save a fresh copy?')
        : T('Your family lives only in this browser. Save it to a file so it can never get lost.');
  return (
    // built like a coaching tip (Tip.tsx): the short-screen rules for `.life .tip` keep the stats in view
    <div class="tip" role="status">
      <div class="icon-box" style={{ width: '36px', height: '36px', flex: 'none' }}>
        <Icon name="letters" size={20} />
      </div>
      <div class="grow" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ lineHeight: 1.45 }}>{text}</div>
        <div class="row" style={{ gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            class="btn small primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await saveFamilyFile(app, `nudge_${reason}`);
              setBusy(false);
            }}
          >
            {T('Save to a file')}
          </button>
          <button
            type="button"
            class="btn small ghost"
            onClick={() => {
              track('family_nudge_later', { reason });
              app.updateProfile((p) => ({ ...p, familyNudgeSnoozed: new Date().toISOString() }));
            }}
          >
            {T('Later')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Settings: what the alpha is, feedback (in-game sheet, plus an outside form when one is set) and the privacy page. */
export function AlphaSettingsCard({ app }: { app: AppApi }) {
  return (
    <section class="card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div class="item-title">{T('Web alpha')}</div>
      <div class="item-sub">{T('You are playing an early, free version in the browser. Packs and the phone version come later. Found a bug or have an idea? Tell us here.')}</div>
      <FeedbackCard app={app} />
      {WEB_FEEDBACK_URL && (
        <a class="btn small" href={WEB_FEEDBACK_URL} target="_blank" rel="noopener" style={{ alignSelf: 'flex-start', textDecoration: 'none' }} onClick={() => track('feedback_link', {})}>
          {T('Longer feedback form')}
        </a>
      )}
    </section>
  );
}
