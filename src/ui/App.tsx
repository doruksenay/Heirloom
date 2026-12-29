import { useApp, type Tab } from './app-state';
import { ConfirmEnd } from './ConfirmEnd';
import { Icon } from './icons';
import { NewLife } from './screens/NewLife';
import { Life } from './screens/Life';
import { Activities } from './screens/Activities';
import { Home } from './screens/Home';
import { Family } from './screens/Family';
import { Summary } from './screens/Summary';
import { Store } from './screens/Store';
import { Settings } from './screens/Settings';
import { AdOverlay } from './AdOverlay';
import { T } from '../i18n/ui';
import { Intro } from './screens/Intro';
import { Daily, DailyEnd } from './screens/Daily';
import { Component, type ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { isTabStale, onTabStale } from '../platform/tab-lock';
import { reportError } from '../platform/analytics';
import { Rescue } from './screens/Rescue';
import { LateConsent, PlaytestNotice, SurveyGate } from './PlayData';
import { ALWAYS_COLLECT } from '../platform/playtest-data';
import { surveyOn } from '../platform/survey';
import { loadBackup, setBrokenAside, restoreBackup } from '../platform/storage';
import { WEB_PUBLIC } from '../platform/channel';
import { AlphaWelcome } from './WebAlpha';

interface BoundaryProps {
  children: ComponentChildren;
  onReset: () => void;
  /** Put the last good backup back (shown once going back has failed). */
  onRestore?: () => void;
  /** Keep the save aside and start a new family (after a confirm). */
  onNewFamily: () => void;
}

/**
 * Shows a recovery card instead of a blank screen if a screen throws; the save is untouched. Playtest round 4 (P0):
 * when "Back to my life" lands on the same error, the card also offers the backup and a new family, so a save that
 * keeps failing never leaves the player stuck.
 */
class Boundary extends Component<BoundaryProps, { failed: boolean; tries: number; confirm: boolean }> {
  state = { failed: false, tries: 0, confirm: false };
  componentDidCatch(err: unknown) {
    reportError(err, { source: 'render' });
    this.setState((st) => ({ failed: true, tries: st.tries + 1, confirm: false }));
  }
  render() {
    const { failed, tries, confirm } = this.state;
    if (!failed) return this.props.children;
    const again = tries >= 2;
    const clear = () => this.setState({ failed: false, tries: 0, confirm: false });
    return (
      <div class="screen" style={{ justifyContent: 'center' }}>
        <div class="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h1 class="title-l">{T('Something went wrong')}</h1>
          <p class="muted" style={{ margin: 0 }}>
            {again ? T('It happened again. Your save is kept on this device; you can go back to the last backup or start a new family.') : T('Your family is safe. Tap below to go back to your life.')}
          </p>
          <button
            type="button"
            class="btn primary"
            onClick={() => {
              this.setState({ failed: false, confirm: false });
              this.props.onReset();
            }}
          >
            {T('Back to my life')}
          </button>
          {again && this.props.onRestore && (
            <button type="button" class="btn" onClick={() => { clear(); this.props.onRestore!(); }}>
              {T('Restore the last backup')}
            </button>
          )}
          {again &&
            (confirm ? (
              <ConfirmEnd
                title={T('Start a new family?')}
                body={T('The damaged save stays kept aside on this device, but you will not be able to play it.')}
                yes={T('Yes, start a new family')}
                onYes={() => { clear(); this.props.onNewFamily(); }}
                onNo={() => this.setState({ confirm: false })}
              />
            ) : (
              <button type="button" class="btn ghost" onClick={() => this.setState({ confirm: true })}>
                {T('Start a new family')}
              </button>
            ))}
        </div>
      </div>
    );
  }
}

const NAV: { tab: Tab; label: string; icon: string }[] = [
  { tab: 'life', label: 'Life', icon: 'life' },
  { tab: 'home', label: 'Home', icon: 'home' },
  { tab: 'family', label: 'Album', icon: 'family' },
  { tab: 'activities', label: 'Activities', icon: 'bolt' },
  // the public web alpha sells nothing: its Store tab is the packs that come with the mobile version
  { tab: 'store', label: WEB_PUBLIC ? 'Packs' : 'Store', icon: 'bag' },
];

export function App() {
  const app = useApp();
  const g = app.game;

  let body;
  if (app.rescue) body = <Rescue app={app} />;
  else if (app.tab === 'daily') body = <Daily app={app} />;
  else if (!WEB_PUBLIC && !g && !app.profile.introSeen && app.tab !== 'settings' && app.tab !== 'store') body = <Intro app={app} />;
  else if (!g) body = app.tab === 'store' ? <Store app={app} /> : app.tab === 'settings' ? <Settings app={app} /> : <NewLife app={app} />;
  else if (g.dead && g.daily && app.tab !== 'store' && app.tab !== 'settings') body = <DailyEnd app={app} />;
  else if (g.dead && app.tab !== 'store' && app.tab !== 'settings') body = <Summary app={app} />;
  else {
    const screens: Record<Tab, () => preact.JSX.Element> = {
      life: () => <Life app={app} />,
      activities: () => <Activities app={app} />,
      home: () => <Home app={app} />,
      family: () => <Family app={app} />,
      store: () => <Store app={app} />,
      settings: () => <Settings app={app} />,
      daily: () => <Daily app={app} />,
    };
    body = screens[app.tab]();
  }
  const showNav = !!g && !g.dead && app.tab !== 'daily' && !app.rescue;

  return (
    <div class="shell">
      <Boundary onReset={() => app.go('life')} onRestore={loadBackup() ? app.restoreBackup : undefined} onNewFamily={app.abandonBrokenSave}>
        {body}
      </Boundary>
      {/* two-tab guard: covers everything, the newest tab owns the saves */}
      <StaleTab />
      {showNav && (
        <nav class="nav" aria-label={T('Main')}>
          {NAV.map((n) => (
            <button type="button" key={n.tab} aria-current={app.tab === n.tab ? 'page' : undefined} onClick={() => app.go(n.tab)}>
              <Icon name={n.icon} />
              {T(n.label)}
            </button>
          ))}
        </nav>
      )}
      {!showNav && (app.tab === 'store' || app.tab === 'settings') && (
        <nav class="nav" aria-label={T('Main')}>
          <button type="button" onClick={() => app.go('life')}>
            <Icon name="life" />
            {T('Back')}
          </button>
        </nav>
      )}
      {app.ad && <AdOverlay app={app} />}
      {/* anonymous play data: players who got past the intro before it asked are asked once; the playtest survey */}
      {!ALWAYS_COLLECT && surveyOn() && (WEB_PUBLIC || app.profile.introSeen) && app.profile.settings.analytics === undefined && !app.rescue && !app.ad && <LateConsent app={app} />}
      {/* friends' test build: no question, one notice that this version always collects anonymous data */}
      {ALWAYS_COLLECT && app.profile.introSeen && !app.profile.playtestNoticeSeen && !app.rescue && !app.ad && <PlaytestNotice app={app} />}
      {(WEB_PUBLIC || app.profile.introSeen) && !app.rescue && <SurveyGate app={app} />}
      {/* New players see the storage note on NewLife. Existing saves can still get the one-time welcome. */}
      {WEB_PUBLIC && !!g && !app.rescue && !(surveyOn() && app.profile.settings.analytics === undefined) && <AlphaWelcome app={app} />}
      {app.toastMsg && (
        <div class="toast" role="status">
          {app.toastMsg}
        </div>
      )}
    </div>
  );
}

/**
 * Two-tab guard (platform/tab-lock.ts): once Heirloom is opened in another tab, this one stops saving and covers the
 * screen, so the two can never overwrite each other's progress. "Continue here" reloads from storage and takes over.
 */
function StaleTab() {
  const [stale, setStale] = useState(isTabStale());
  useEffect(() => onTabStale(() => setStale(true)), []);
  if (!stale) return null;
  return (
    <div class="sheet-backdrop" style={{ alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.8)', zIndex: 1000 }}>
      <div class="card" role="alertdialog" aria-modal="true" aria-labelledby="stale-tab-title" style={{ width: 'min(90%, 380px)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <h2 id="stale-tab-title" class="title-l">{T('Heirloom is open in another tab')}</h2>
        <p class="muted" style={{ margin: 0 }}>{T('To keep your family safe, only one tab saves at a time. This tab has paused.')}</p>
        <button type="button" class="btn primary" onClick={() => window.location.reload()}>
          {T('Continue in this tab')}
        </button>
      </div>
    </div>
  );
}

/**
 * The outermost net (playtest round 4, P0): if the app itself cannot start (a damaged profile or save that slips past
 * the checks), this plain card replaces the blank page. Its buttons work on storage directly and reload.
 */
export class RootBoundary extends Component<{ children: ComponentChildren }, { failed: boolean; confirm: boolean }> {
  state = { failed: false, confirm: false };
  componentDidCatch(err: unknown) {
    reportError(err, { source: 'root' });
    this.setState({ failed: true });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    const reload = () => window.location.reload();
    const hasBackup = !!loadBackup();
    return (
      <div class="shell">
        <div class="screen" style={{ justifyContent: 'center' }}>
          <div class="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <h1 class="title-l">{T('Something went wrong')}</h1>
            <p class="muted" style={{ margin: 0 }}>{T('Heirloom could not start. Your save is kept on this device.')}</p>
            <button type="button" class="btn primary" onClick={reload}>
              {T('Try again')}
            </button>
            {hasBackup && (
              <button type="button" class="btn" onClick={() => { restoreBackup(); reload(); }}>
                {T('Restore the last backup')}
              </button>
            )}
            {this.state.confirm ? (
              <ConfirmEnd
                title={T('Start a new family?')}
                body={T('The damaged save stays kept aside on this device, but you will not be able to play it.')}
                yes={T('Yes, start a new family')}
                onYes={() => { setBrokenAside(); reload(); }}
                onNo={() => this.setState({ confirm: false })}
              />
            ) : (
              <button type="button" class="btn ghost" onClick={() => this.setState({ confirm: true })}>
                {T('Start a new family')}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
