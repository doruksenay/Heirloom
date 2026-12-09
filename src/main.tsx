import { render } from 'preact';
import { App, RootBoundary } from './ui/App';
import { applyTheme, getTheme } from './themes/registry';
import { applyA11y } from './ui/a11y';
import { initStorage, loadProfile } from './platform/storage';
import { configureAnalytics, installGlobalHandlers, track } from './platform/analytics';
import './ui/fonts/easy.css'; // the optional easy-read font (fetched only when used)
import './ui/fonts/bloom.css'; // brand fonts: Fredoka + Nunito (also used by the Bloom theme)
import './ui/styles.css';

initStorage().finally(() => {
  const profile = loadProfile();
  applyTheme(getTheme(profile.settings.themeId)); // paint the right colors on the very first frame
  applyA11y(profile.settings);
  configureAnalytics({ consent: profile.settings.analytics, lang: profile.settings.language ?? 'en' });
  installGlobalHandlers();
  track('app_open', { has_save: !!localStorage.getItem('heirloom.save.v1') });
  render(
    <RootBoundary>
      <App />
    </RootBoundary>,
    document.getElementById('app')!,
  );
});
