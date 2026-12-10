import { useState } from 'preact/hooks';
import type { AppApi } from '../app-state';
import { Avatar } from '../Avatar';
import { Icon } from '../icons';
import { Scene, Wordmark } from '../brand/Brand';
import { T } from '../../i18n/ui';
import { configureAnalytics, track } from '../../platform/analytics';
import type { Lang } from '../../engine/types';
import { DataNotice, PlaytestLead } from '../PlayData';
import { ALWAYS_COLLECT } from '../../platform/playtest-data';

/** First-launch pages: what makes Heirloom different, in three swipes, then the data question. */
export function Intro({ app }: { app: AppApi }) {
  const [page, setPage] = useState(0);
  const finish = (consent: boolean) => {
    app.updateProfile((p) => ({ ...p, introSeen: true, settings: { ...p.settings, analytics: consent } }));
    configureAnalytics({ consent, lang: app.lang });
    track('intro_done'); // only sent when the player said yes
  };
  // friends' test build: no question, the data is always collected; the player only reads the notice
  const gotIt = () => {
    app.updateProfile((p) => ({ ...p, introSeen: true, playtestNoticeSeen: true }));
    track('intro_done');
  };

  // round 5 (P2): the painted portraits of the game, not the old drawn avatars (falls back to them if portraits are off)
  const pages = [
    {
      title: T('Live a whole life'),
      body: T('Be born, grow up, fall in love, chase a career. Every tap of Age up is one year, and your choices write the story.'),
      art: (
        <div class="row" style={{ gap: '18px', justifyContent: 'center', alignItems: 'flex-end' }}>
          <Avatar id="introA" gender="female" age={2} size={56} label="" portrait="ayla-001" frame="player" />
          <Avatar id="introA" gender="female" age={30} size={76} label="" portrait="ayla-001" frame="player" />
          <Avatar id="introA" gender="female" age={80} size={64} label="" portrait="ayla-001" frame="player" />
        </div>
      ),
    },
    {
      title: T('Then carry on as your child'),
      body: T('When you die, the story does not end. Pick one of your children and keep the family going: generation after generation.'),
      art: (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
          <Avatar id="introP" gender="male" age={55} size={60} label="" portrait="emre-001" frame="family" />
          <div style={{ width: '2px', height: '22px', background: 'var(--accent)' }} />
          <div class="row" style={{ gap: '28px' }}>
            <Avatar id="introK1" gender="female" age={20} size={52} label="" portrait="elin-001" frame="player" />
            <Avatar id="introK2" gender="male" age={17} size={52} label="" portrait="can-001" frame="family" />
          </div>
        </div>
      ),
    },
    {
      title: T('Heirlooms carry the story'),
      body: T('A mantel clock, a ring, a gramophone. Heirlooms pass down with your home and your money, and each one has a power.'),
      art: (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
          <div class="icon-box" style={{ width: '88px', height: '88px', borderRadius: '28px' }}>
            <Icon name="clock" size={48} />
          </div>
          {/* round 7 (review 6 §3.15): the rewind is the mantel clock's power, not a rule for every life */}
          <span class="chip accent">{T('Mantel clock: rewind one moment in each life')}</span>
        </div>
      ),
    },
  ];

  const last = page === pages.length;
  const cur = pages[page];

  return (
    <div class="screen intro">
      <div class="row between">
        <Wordmark size={24} />
        <div class="row" style={{ gap: '4px' }}>
          <LangSwitch app={app} />
          {!last && (
            <button type="button" class="btn small ghost" style={{ border: 'none' }} onClick={() => setPage(pages.length)}>
              {T('Skip')}
            </button>
          )}
        </div>
      </div>

      {!last ? (
        <>
          <Scene height={typeof window !== 'undefined' && window.innerHeight < 700 ? 170 : 250} id={`in${page}`}>
            {cur.art}
          </Scene>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h1 class="title-xl">{cur.title}</h1>
            <p class="muted" style={{ margin: 0, lineHeight: 1.55, fontSize: 'calc(17px * var(--fs, 1))' }}>
              {cur.body}
            </p>
          </div>
          <div class="grow" />
          <div class="row" style={{ justifyContent: 'center', gap: '8px' }} aria-hidden="true">
            {pages.map((_, i) => (
              <span key={i} class={`dot-step ${i === page ? 'on' : ''}`} />
            ))}
          </div>
          <div class="intro-actions">
            <button type="button" class="btn primary" onClick={() => setPage(page + 1)}>
              {T('Next')}
            </button>
          </div>
        </>
      ) : (
        <>
          <div class="intro-art">
            <div class="icon-box" style={{ width: '88px', height: '88px', borderRadius: '28px' }}>
              <Icon name="gear" size={44} />
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {ALWAYS_COLLECT ? (
              <>
                <h1 class="title-xl">{T('About this test version')}</h1>
                <PlaytestLead />
              </>
            ) : (
              <>
                <h1 class="title-xl">{T('One question before you start')}</h1>
                <p class="muted" style={{ margin: 0, lineHeight: 1.55, fontSize: 'calc(17px * var(--fs, 1))' }}>
                  {T('Can we collect anonymous play data to improve the game?')}
                </p>
              </>
            )}
            <DataNotice />
          </div>
          <div class="grow" />
          {/* hotfix 2026-12-10: on a short phone screen (iPhone Safari with toolbars) the notice pushed these off-screen
              and the page could not scroll; now the page scrolls and the two answers stay pinned at the bottom */}
          {ALWAYS_COLLECT ? (
            <div class="intro-actions">
              <button type="button" class="btn primary" onClick={gotIt}>
                {T('Got it')}
              </button>
            </div>
          ) : (
            <div class="intro-actions">
              <button type="button" class="btn primary" onClick={() => finish(true)}>
                {T('Yes, share anonymous data')}
              </button>
              <button type="button" class="btn ghost" onClick={() => finish(false)}>
                {T('No thanks')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** EN | TR on the very first screens, so nobody has to find Settings to read the game in their language. */
export function LangSwitch({ app }: { app: AppApi }) {
  const pick = (l: Lang) => {
    if (l === app.lang) return;
    app.updateProfile((p) => ({ ...p, settings: { ...p.settings, language: l } }));
    track('language', { lang: l });
  };
  return (
    <div class="lang-switch" role="group" aria-label={T('Language')}>
      {(['en', 'tr'] as const).map((l) => (
        <button type="button" key={l} lang={l} aria-pressed={app.lang === l} onClick={() => pick(l)}>
          {l === 'en' ? 'EN' : 'TR'}
        </button>
      ))}
    </div>
  );
}
