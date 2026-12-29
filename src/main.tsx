import { render } from 'preact';
import { App, RootBoundary } from './ui/App';
import { claimTab } from './platform/tab-lock';
import { isNative } from './platform/native';
import { applyTheme, getTheme } from './themes/registry';
import { applyA11y } from './ui/a11y';
import { initStorage, loadProfile } from './platform/storage';
import { WEB_PUBLIC } from './platform/channel';
import { askPersistentStorage } from './platform/web-alpha';
import { configureAnalytics, installGlobalHandlers, track } from './platform/analytics';
import { captureArrival } from './platform/campaign';
import './ui/fonts/easy.css'; // the optional easy-read font (fetched only when used)
import './ui/fonts/bloom.css'; // brand fonts: Fredoka + Nunito (also used by the Bloom theme)
import './ui/styles.css';

// web alpha: ask the browser to keep our storage when space runs low (Safari decides by itself)
if (WEB_PUBLIC) void askPersistentStorage();

initStorage().finally(() => {
  const profile = loadProfile();
  applyTheme(getTheme(profile.settings.themeId)); // paint the right colors on the very first frame
  applyA11y(profile.settings);
  // a visit from a shared card is kept before analytics start, so it is counted once they are on (platform/campaign.ts)
  captureArrival();
  configureAnalytics({ consent: profile.settings.analytics, lang: profile.settings.language ?? 'en' });
  installGlobalHandlers();
  // web: the newest tab owns the saves; older tabs stop writing (platform/tab-lock.ts)
  if (!isNative()) claimTab();
  track('app_open', { has_save: !!localStorage.getItem('heirloom.save.v1') });
  render(
    <RootBoundary>
      <App />
    </RootBoundary>,
    document.getElementById('app')!,
  );
});
