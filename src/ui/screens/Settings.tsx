import { useState } from 'preact/hooks';
import type { AppApi } from '../app-state';
import { ConfirmEnd, familyLoss } from '../ConfirmEnd';
import { THEMES, isThemeOwned } from '../../themes/registry';
import { Icon } from '../icons';
import { isNative } from '../../platform/native';
import { T } from '../../i18n/ui';
import { track } from '../../platform/analytics';
import { ALWAYS_COLLECT } from '../../platform/playtest-data';
import type { Lang } from '../../engine/types';
import { DATING_PREFS, datingPref, datingPrefLabel, setDatingPref } from '../../content/base/dating';
import { CloudSettings } from './CloudSettings';
import { FamilyBackup, PurchaseRecovery } from './Backup';
import { WEB_PUBLIC } from '../../platform/channel';
import { AlphaSettingsCard } from '../WebAlpha';
import { textSizeOf, type TextSize } from '../a11y';
import { openStoreOn } from './Store';
import { playCue } from '../../audio';
import { DEFAULT_MUSIC_VOLUME, DEFAULT_SFX_VOLUME } from '../../audio/catalog';
import { DataNotice } from '../PlayData';

const TEXT_SIZES: { id: TextSize; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'large', label: 'Large' },
  { id: 'xlarge', label: 'Extra large' },
];

const LANGS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'tr', label: 'Türkçe' },
];

export function Settings({ app }: { app: AppApi }) {
  const [ageCheck, setAgeCheck] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const st = app.profile.settings;
  const set = (patch: Partial<typeof st>) => app.updateProfile((p) => ({ ...p, settings: { ...p.settings, ...patch } }));

  const toggleAdult = () => {
    if (st.adultContent) return set({ adultContent: false });
    if (!ageCheck) return setAgeCheck(true);
    set({ adultContent: true });
    setAgeCheck(false);
  };

  return (
    <div class="screen">
      <div class="row between">
        <h1 class="title-xl">{T('Settings')}</h1>
        <button type="button" class="btn small" onClick={() => app.go('life')}>
          {T('Done')}
        </button>
      </div>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <h2 class="title-l">{T('Language')}</h2>
        <div class="seg" role="group" aria-label={T('Language')}>
          {LANGS.map((l) => (
            <button type="button" key={l.id} lang={l.id} aria-pressed={app.lang === l.id} onClick={() => {
                set({ language: l.id });
                track('language', { lang: l.id });
              }}>
              {l.label}
            </button>
          ))}
        </div>
        {app.game && <div class="item-sub">{T('Stories already written stay in the language they were written in.')}</div>}
      </section>

      <section class="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <h2 class="title-l">{T('Reading and comfort')}</h2>
        <div class="item-title">{T('Text size')}</div>
        <div class="seg" role="group" aria-label={T('Text size')}>
          {TEXT_SIZES.map((x) => (
            <button type="button" key={x.id} aria-pressed={textSizeOf(st) === x.id} onClick={() => set({ textSize: x.id })}>
              {T(x.label)}
            </button>
          ))}
        </div>
        {([
          ['easyFont', 'Easy-read font', 'A clear, evenly spaced font for long reading.', st.easyFont === true],
          ['reduceMotion', 'Reduce motion', 'Turns off animations and transitions.', st.reduceMotion === true],
          ['highContrast', 'High contrast', 'Stronger text and outlines.', st.highContrast === true],
        ] as const).map(([key, title, sub, on]) => (
          <div class="toggle-row" key={key}>
            <div>
              <div class="item-title">{T(title)}</div>
              <div class="item-sub">{T(sub)}</div>
            </div>
            <button type="button" class="switch" role="switch" aria-checked={on} aria-label={T(title)} onClick={() => set({ [key]: !on })} />
          </div>
        ))}
        <div class="toggle-row">
          <div>
            <div class="item-title">{T('Card view for hard choices')}</div>
            <div class="item-sub">{T('Moral dilemmas appear as a card you can swipe or tap.')}</div>
          </div>
          <button type="button" class="switch" role="switch" aria-checked={st.cardEvents !== false} aria-label={T('Card view for hard choices')} onClick={() => set({ cardEvents: st.cardEvents === false })} />
        </div>
      </section>

      <section class="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <h2 class="title-l">{T('Sound')}</h2>
        {([
          ['sound', 'Sound effects', st.sound !== false, 'sfxVolume', st.sfxVolume ?? DEFAULT_SFX_VOLUME],
          ['music', 'Music', st.music !== false, 'musicVolume', st.musicVolume ?? DEFAULT_MUSIC_VOLUME],
        ] as const).map(([key, title, on, volKey, vol]) => (
          <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div class="toggle-row">
              <div class="item-title">{T(title)}</div>
              <button type="button" class="switch" role="switch" aria-checked={on} aria-label={T(title)} onClick={() => set({ [key]: !on })} />
            </div>
            {on && (
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(vol * 100)}
                aria-label={T('{what} volume', { what: T(title) })}
                style={{ width: '100%', accentColor: 'var(--accent)' }}
                onChange={(e) => {
                  set({ [volKey]: Number((e.target as HTMLInputElement).value) / 100 });
                  if (key === 'sound') window.setTimeout(() => playCue('ui_tap'), 60); // at the new level
                }}
              />
            )}
          </div>
        ))}
        {isNative() && (
          <div class="toggle-row">
            <div>
              <div class="item-title">{T('Vibration')}</div>
              <div class="item-sub">{T('A light touch for the big moments.')}</div>
            </div>
            <button type="button" class="switch" role="switch" aria-checked={st.haptics !== false} aria-label={T('Vibration')} onClick={() => set({ haptics: st.haptics === false })} />
          </div>
        )}
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <h2 class="title-l">{T('Theme')}</h2>
        <div class="list">
          {THEMES.map((t) => {
            const ownedT = isThemeOwned(t, app.profile.entitlements);
            const active = app.theme.id === t.id;
            return (
              <button
                type="button"
                class="item"
                key={t.id}
                aria-pressed={active}
                style={active ? { border: '1px solid var(--accent)' } : undefined}
                onClick={() => {
                  if (!ownedT) {
                    playCue('ui_locked');
                    openStoreOn('theme');
                    return app.go('store');
                  }
                  set({ themeId: t.id });
                  track('theme', { id: t.id });
                }}
              >
                <div class="swatches" aria-hidden="true">
                  {['--bg', '--surface', '--accent', '--stat-health'].map((k) => (
                    <span key={k} style={{ background: t.tokens[k] }} />
                  ))}
                </div>
                <div class="grow">
                  <div class="item-title">{app.lang === 'tr' && t.nameTr ? t.nameTr : t.name}</div>
                  <div class="item-sub">{app.lang === 'tr' && t.descriptionTr ? t.descriptionTr : t.description}</div>
                </div>
                {active ? (
                  <span class="chip accent">{T('In use')}</span>
                ) : ownedT ? (
                  <span class="chip">{T('Use')}</span>
                ) : (
                  <span class="chip row" style={{ gap: '4px' }}>
                    <Icon name="lock" size={14} /> {T('Store')}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {app.game && !app.game.dead && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <h2 class="title-l">{T('Dating preference')}</h2>
          <div class="seg" role="group" aria-label={T('Dating preference')}>
            {DATING_PREFS.map((v) => {
              const label = datingPrefLabel(app.game!.player, v);
              return (
                <button type="button" key={v} aria-pressed={datingPref(app.game!.player) === v} onClick={() => app.act((g) => setDatingPref(g, v))}>
                  {app.lang === 'tr' ? label[1] : label[0]}
                </button>
              );
            })}
          </div>
          <div class="item-sub">{T('For {name} in this life. Each heir finds their own way.', { name: app.game.player.firstName })}</div>
        </section>
      )}

      {/* only the paid Crime World pack is 18+, and the web alpha has no paid packs */}
      {!WEB_PUBLIC && (
        <section class="card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div class="toggle-row">
            <div>
              <div class="item-title">{T('Adult content')}</div>
              <div class="item-sub">{T('Turns on 18+ expansions you own, like Crime World.')}</div>
            </div>
            <button type="button" class="switch" role="switch" aria-checked={st.adultContent} aria-label={T('Adult content')} onClick={toggleAdult} />
          </div>
          {ageCheck && (
            <div class="banner" style={{ color: 'var(--text)' }}>
              {T('Adult expansions include crime, violence and mature themes. Tap the switch again to confirm you are 18 or older.')}
            </div>
          )}
        </section>
      )}

      <section class="card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {ALWAYS_COLLECT ? (
          <div class="item-title">{T('Anonymous play data')}</div>
        ) : (
          <div class="toggle-row">
            <div>
              <div class="item-title">{T('Share anonymous usage data')}</div>
            </div>
            <button
              type="button"
              class="switch"
              role="switch"
              aria-checked={st.analytics === true}
              aria-label={T('Share anonymous usage data')}
              onClick={() => set({ analytics: st.analytics !== true })}
            />
          </div>
        )}
        <DataNotice compact />
      </section>

      {WEB_PUBLIC && <AlphaSettingsCard app={app} />}

      <CloudSettings app={app} />

      <PurchaseRecovery app={app} />

      <FamilyBackup app={app} />

      <section class="card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div class="item-title">{T('Start over')}</div>
        <div class="item-sub">{WEB_PUBLIC ? T('Ends the current family. Your settings and theme stay.') : T('Ends the current family. Purchases and themes stay.')}</div>
        {confirmNew ? (
          <ConfirmEnd
            title={app.mode === 'daily' ? T('Give up this challenge life?') : T('Start a new family?')}
            body={app.mode === 'daily' ? T('This challenge life ends. Your family is not touched.') : familyLoss(app.game)}
            yes={app.mode === 'daily' ? T('Yes, give it up') : T('Yes, delete this family')}
            onYes={() => { app.endGame(); setConfirmNew(false); }}
            onNo={() => setConfirmNew(false)}
          />
        ) : (
          <button type="button" class="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => setConfirmNew(true)}>
            {T('New family')}
          </button>
        )}
      </section>
      {(isNative() || WEB_PUBLIC) && (
        <a class="btn small ghost" href="./privacy.html" target={WEB_PUBLIC ? '_blank' : undefined} rel="noopener" style={{ alignSelf: 'center', textDecoration: 'none' }}>
          {T('Privacy policy')}
        </a>
      )}
      <div class="muted" style={{ fontSize: 'calc(12px * var(--fs, 1))', textAlign: 'center' }}>
        {WEB_PUBLIC ? T('Heirloom: Life Simulator · {v} web alpha', { v: `v${__APP_VERSION__}` }) : T('Heirloom: Life Simulator · {v} test build', { v: `v${__APP_VERSION__}` })}
      </div>
    </div>
  );
}
