import { useEffect, useState } from 'preact/hooks';
import type { AppApi } from './app-state';
import { T } from '../i18n/ui';
import { configureAnalytics, playedMs, track } from '../platform/analytics';
import { ALWAYS_COLLECT, ALWAYS_COLLECT_MARK } from '../platform/playtest-data';
import { SOUND_WISH, SURVEY_RATINGS, SURVEY_TEXT_MAX, buildSurvey, sendSurvey, shouldAsk, type SurveyAnswers, type SurveyRating } from '../platform/survey';

/**
 * Anonymous play data, in the player's words: what is collected, why, and what never is. Shown on the consent page of
 * the intro, in the one-time question for players who started before it existed, and kept in Settings.
 */
export function DataNotice({ compact = false }: { compact?: boolean }) {
  const rows = [
    [T('What we collect'), T('Choices you make, how lives end, how long you play, which screens and packs you use, and crash reports.')],
    [T('Why'), T('To see what is fun, where players get stuck or quit, and what breaks, so we can make the game better.')],
    [T('Never'), T('No name, no email, no IP address, no location, no contacts, no save file. Only a random number made on this device.')],
  ];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? '6px' : '10px' }}>
      {rows.map(([k, v]) => (
        <div key={k} style={{ lineHeight: 1.45, fontSize: compact ? 'calc(13px * var(--fs, 1))' : 'calc(15px * var(--fs, 1))' }}>
          <strong>{k}: </strong>
          <span class="muted">{v}</span>
        </div>
      ))}
      <div class="muted" style={{ fontSize: 'calc(12px * var(--fs, 1))' }}>
        {ALWAYS_COLLECT ? T('Fully anonymous. This test version always collects it and it cannot be turned off.') : T('Fully anonymous. You can turn it off any time in Settings.')}
      </div>
    </div>
  );
}

/** Friends' test build only: what the notice says above the what/why/never rows (intro page and the one-time sheet). */
export function PlaytestLead() {
  return (
    <p class="muted" data-notice={ALWAYS_COLLECT_MARK} style={{ margin: 0, lineHeight: 1.55, fontSize: 'calc(17px * var(--fs, 1))' }}>
      {T('This is a test version for friends. It always collects anonymous play data, so we can see what works and fix what does not.')}
    </p>
  );
}

/**
 * Friends' test build only: shown once to a player who got past the intro before this build (some said no to the old
 * question). It tells them that this version collects anonymous data; there is nothing to choose, so one button.
 */
export function PlaytestNotice({ app }: { app: AppApi }) {
  const ok = () => {
    app.updateProfile((p) => ({ ...p, playtestNoticeSeen: true }));
    track('playtest_notice_seen');
  };
  return (
    <div class="sheet-backdrop">
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="playtest-title">
        <h2 id="playtest-title" class="title-l" style={{ fontSize: 'calc(22px * var(--fs, 1))' }}>{T('About this test version')}</h2>
        <PlaytestLead />
        <DataNotice />
        <button type="button" class="btn primary" onClick={ok}>
          {T('Got it')}
        </button>
      </div>
    </div>
  );
}

/** The one-time question for a player who got past the intro before it asked (settings.analytics never set). */
export function LateConsent({ app }: { app: AppApi }) {
  const answer = (consent: boolean) => {
    app.updateProfile((p) => ({ ...p, settings: { ...p.settings, analytics: consent } }));
    configureAnalytics({ consent, lang: app.lang });
    track('consent_late'); // only sent on a yes
  };
  return (
    <div class="sheet-backdrop">
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="consent-title">
        <h2 id="consent-title" class="title-l" style={{ fontSize: 'calc(22px * var(--fs, 1))' }}>{T('Help us improve Heirloom')}</h2>
        <DataNotice />
        <button type="button" class="btn primary" onClick={() => answer(true)}>
          {T('Yes, share anonymous data')}
        </button>
        <button type="button" class="btn ghost" onClick={() => answer(false)}>
          {T('No thanks')}
        </button>
      </div>
    </div>
  );
}

/** Decides when the playtest survey opens (platform/survey.ts) and shows it. */
export function SurveyGate({ app }: { app: AppApi }) {
  const [, tick] = useState(0);
  const [dismissedAt, setDismissedAt] = useState<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(t);
  }, []);
  const g = app.family;
  const livesOver = g ? g.dynasty.lives.length : 0;
  const busy = !!app.ad || !!app.rescue || !!app.game?.pending || app.mode === 'daily' || app.tab === 'store';
  const played = playedMs();
  if (!open && shouldAsk(app.profile, { livesOver, playedMs: played, dismissedAt, busy })) {
    // open on the next render, so the reason it opened is fixed now
    window.setTimeout(() => setOpen(true), 0);
  }
  if (!open) return null;
  return (
    <SurveySheet
      app={app}
      trigger={livesOver >= 1 ? 'life_over' : 'play_time'}
      onClose={(sent) => {
        setOpen(false);
        if (!sent) setDismissedAt(playedMs());
        app.updateProfile((p) => ({ ...p, survey: { sent: sent || p.survey?.sent, asks: (p.survey?.asks ?? 0) + 1 } }));
      }}
    />
  );
}

const RATING_LABEL: Record<SurveyRating, () => string> = {
  visuals: () => T('Visuals'),
  gameplay: () => T('Gameplay'),
  stories: () => T('Stories and events'),
};
const SOUND_LABEL: Record<(typeof SOUND_WISH)[number], () => string> = {
  yes: () => T('Yes'),
  no_matter: () => T('Does not matter'),
  no: () => T('No'),
};

function SurveySheet({ app, trigger, onClose }: { app: AppApi; trigger: string; onClose: (sent: boolean) => void }) {
  const [a, setA] = useState<SurveyAnswers>({ ratings: {}, liked: '', disliked: '', idea: '' });
  const [busy, setBusy] = useState(false);
  const props = buildSurvey(a);
  const send = async () => {
    if (!props || busy) return;
    setBusy(true);
    const extra = { gens: app.family?.dynasty.generation ?? 0, played_min: Math.round(playedMs() / 60000), trigger };
    const ok = await sendSurvey(props, { lang: app.lang, gens: extra.gens, playedMin: extra.played_min, trigger });
    // not delivered (offline, or an ad blocker): kept on the phone and sent again on a later launch
    if (!ok) app.updateProfile((p) => ({ ...p, survey: { asks: p.survey?.asks ?? 0, ...p.survey, pending: { ...props, ...extra } } }));
    app.toast(ok ? T('Thank you! We read every one.') : T('Thanks! Saved on this device; we will send it when we can.'));
    onClose(true);
  };
  const text = (k: 'liked' | 'disliked' | 'idea', label: string) => (
    <div class="field">
      <label for={`sv-${k}`}>{label}</label>
      <textarea id={`sv-${k}`} rows={2} maxLength={SURVEY_TEXT_MAX} value={a[k]} onInput={(e) => setA({ ...a, [k]: e.currentTarget.value })} />
    </div>
  );
  return (
    <div class="sheet-backdrop">
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sv-title">
        <div class="row between">
          <h2 id="sv-title" class="title-l" style={{ fontSize: 'calc(22px * var(--fs, 1))' }}>{T('How is it going?')}</h2>
          <button type="button" class="btn small ghost" onClick={() => onClose(false)} aria-label={T('Close')}>✕</button>
        </div>
        <p class="muted" style={{ margin: 0 }}>{T('A one-minute survey. Answer only what you like.')}</p>
        {SURVEY_RATINGS.map((k) => (
          <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div class="item-title">{RATING_LABEL[k]()}</div>
            <div class="row" role="radiogroup" aria-label={RATING_LABEL[k]()} style={{ gap: '6px' }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={a.ratings[k] === n}
                  class={`chip ${a.ratings[k] === n ? 'accent' : ''}`}
                  style={{ minWidth: '44px', minHeight: '40px', fontSize: 'calc(15px * var(--fs, 1))' }}
                  onClick={() => setA({ ...a, ratings: { ...a.ratings, [k]: n } })}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div class="muted" style={{ fontSize: 'calc(12px * var(--fs, 1))', marginTop: '-8px' }}>{T('1 = bad, 5 = great')}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div class="item-title">{T('Should the game have sound and music?')}</div>
          <div class="row" style={{ gap: '6px', flexWrap: 'wrap' }}>
            {SOUND_WISH.map((w) => (
              <button key={w} type="button" aria-pressed={a.sound === w} class={`chip ${a.sound === w ? 'accent' : ''}`} style={{ minHeight: '40px', padding: '8px 14px' }} onClick={() => setA({ ...a, sound: w })}>
                {SOUND_LABEL[w]()}
              </button>
            ))}
          </div>
        </div>
        {text('liked', T('What did you like?'))}
        {text('disliked', T('What did you not like?'))}
        {text('idea', T('Any ideas or wishes?'))}
        <p class="muted" style={{ margin: 0, fontSize: 'calc(12px * var(--fs, 1))', lineHeight: 1.4 }}>
          {T('Sent anonymously. Please do not write your name or contact details.')}
        </p>
        <button type="button" class="btn primary" disabled={!props || busy} onClick={send}>
          {T('Send')}
        </button>
        <button type="button" class="btn ghost" onClick={() => onClose(false)}>
          {T('Not now')}
        </button>
      </div>
    </div>
  );
}
