import { WEB_PUBLIC } from '../platform/channel';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { GameState, Profile } from '../engine/types';
import { refreshPacks } from '../engine/game';
import { dropKept, loadDaily, loadFamily, loadMode, loadProfile, restoreBackup, saveDaily, saveGame, saveMode, saveProfile, setBrokenAside, type KeptFamily } from '../platform/storage';
import { newDailyGame, todayKey, trackDaily } from '../engine/daily';
import { applyTheme, getTheme, isThemeOwned, type ThemeDef } from '../themes/registry';
import { applyA11y } from './a11y';
import { AdMobProvider, type AdPlacement } from '../platform/ads';
import { expandEntitlements } from '../platform/purchases';
import { isNative, syncStatusBar } from '../platform/native';
import { setUiCountry, setUiLang } from '../i18n/ui';
import { configureAnalytics, setAnalyticsContext, track } from '../platform/analytics';
import { playContext } from './playlog';
import { resendPending } from '../platform/survey';
import { bindCloudHost, cloudTick, startCloudSync, type CloudHost } from '../platform/cloud';
import { purchases, setStoreUser, syncStoreEntitlements, STAGING_GRANTS, STAGING_OWNS_ALL, PACK_IDS } from '../platform/purchases';
import { PACKS } from '../content/registry';
import { newRecoveryCode } from '../platform/recovery';
import type { Lang } from '../engine/types';
import { afterAct, applyAudioSettings, beforeAct, installAudio, pauseAudio, playCue, playMusic, resumeAudio } from '../audio';
import { musicFor } from '../audio/cues';

/** Entitlements of packs in this build that the store does not sell yet (beta/lab packs in staging and lab builds). */
export const unsoldPackEntitlements = (): string[] =>
  PACKS.flatMap((pk) => (pk.entitlement && !(PACK_IDS as readonly string[]).includes(pk.entitlement) ? [pk.entitlement] : []));

export type Tab = 'life' | 'activities' | 'home' | 'family' | 'store' | 'settings' | 'daily';

export interface AppApi {
  /** The save on screen: the family saga, or today's Daily Challenge life. */
  game: GameState | null;
  /** The family saga, even while a Daily Challenge is on screen. */
  family: GameState | null;
  /** The Daily Challenge life in progress or finished (any date), if any. */
  daily: GameState | null;
  mode: 'family' | 'daily';
  /** Starts today's challenge, or resumes it if it is already under way. */
  playDaily(): void;
  /** Leaves the challenge screen for the family (the challenge stays saved). */
  backToFamily(): void;
  profile: Profile;
  theme: ThemeDef;
  /** Interface language; T() from i18n/ui reads the same value. */
  lang: Lang;
  tab: Tab;
  go(tab: Tab): void;
  /** Mutate the game through an engine function, then save and re-render. */
  act(fn: (s: GameState) => void): void;
  start(g: GameState): void;
  endGame(): void;
  updateProfile(fn: (p: Profile) => Profile): void;
  toast(msg: string): void;
  toastMsg: string | null;
  /** Set when the family save could not be opened (platform/save-guard.ts): the rescue screen shows instead. */
  rescue: { problems: string[]; backup: GameState | null } | null;
  /** Rescue: put the last good backup back and play on from it. */
  restoreBackup(): void;
  /** Rescue: keep the broken save aside and start a new family. */
  abandonBrokenSave(): void;
  /** Loads a family from a file (platform/family-file.ts) in place of the current one, after the player confirmed. */
  importFamily(g: GameState): void;
  /** Goes back to a family kept from the rescue screen (platform/storage.ts), after the player confirmed. */
  restoreKept(k: KeptFamily): void;
  /**
   * Recovery code: moves this install to the store customer of that code and syncs the packs. 'ok' with the number
   * of active purchases, or why it did not work.
   */
  recoverPurchases(code: string): Promise<{ ok: true; count: number } | { ok: false; reason: 'offline' | 'no-store' }>;
  /** Shows a rewarded ad (placeholder overlay in the test build). */
  watchAd(placement: AdPlacement): Promise<boolean>;
  ad: { placement: AdPlacement; finish: (ok: boolean) => void } | null;
}

/** Turkish phones start in Turkish; everyone else in English, until the player picks. */
export function deviceLang(): Lang {
  try {
    return (navigator.languages?.[0] ?? navigator.language ?? '').toLowerCase().startsWith('tr') ? 'tr' : 'en';
  } catch {
    return 'en';
  }
}

/** The saved profile, with bundle purchases expanded into the packs they unlock. */
function loadOwned(): Profile {
  let p = loadProfile();
  // every install gets its purchase recovery code once, before the store is first used (platform/recovery.ts)
  if (!p.purchaseCode) {
    p = { ...p, purchaseCode: newRecoveryCode() };
    saveProfile(p);
  }
  setStoreUser(p.purchaseCode);
  // the friends' test link (staging) owns everything from the start; saved once so it also survives a reload
  // pack lab: a pack in beta or lab is shipped to staging/lab builds but is not in bundle.all yet, so it is granted by name
  const grants = [...STAGING_GRANTS, ...unsoldPackEntitlements()];
  if (STAGING_OWNS_ALL && grants.some((id) => !p.entitlements.includes(id))) {
    p = { ...p, entitlements: [...new Set([...p.entitlements, ...grants])] };
    saveProfile(p);
  }
  return { ...p, entitlements: expandEntitlements(p.entitlements) };
}

export function useApp(): AppApi {
  const [profile, setProfile] = useState<Profile>(loadOwned);
  // playtest round 4 (P0): a save that does not open shows the rescue screen, never a blank page
  const [first] = useState(() => {
    const load = loadFamily();
    if (load.game) {
      try {
        refreshPacks(load.game, loadOwned());
      } catch (err) {
        return { game: null, broken: { problems: [`packs: ${String(err)}`], backup: null } };
      }
    }
    return load;
  });
  const [rescue, setRescue] = useState<AppApi['rescue']>(first.broken ?? null);
  const [family, setFamily] = useState<GameState | null>(first.game);
  const [daily, setDaily] = useState<GameState | null>(() => {
    const g = loadDaily();
    try {
      if (g) refreshPacks(g, loadOwned());
    } catch {
      return null; // a broken challenge life is simply not resumed
    }
    return g;
  });
  const [mode, setModeState] = useState<'family' | 'daily'>(() => (loadMode() === 'daily' && loadDaily() ? 'daily' : 'family'));
  const setMode = (m: 'family' | 'daily') => {
    saveMode(m);
    setModeState(m);
  };
  const game = mode === 'daily' ? daily : family;
  const persist = (g: GameState | null) => (g?.daily || (g === null && mode === 'daily') ? saveDaily(g) : saveGame(g));
  const [, setVersion] = useState(0);
  const [tab, setTab] = useState<Tab>('life');
  const [toastMsg, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const [ad, setAd] = useState<AppApi['ad']>(null);

  const lang: Lang = profile.settings.language ?? deviceLang();
  setUiLang(lang); // before any screen renders this frame
  setUiCountry(game?.player.countryId);
  useEffect(() => configureAnalytics({ consent: profile.settings.analytics, lang }), [profile.settings.analytics, lang]);
  // survey answers and wishes that could not be sent last time (offline, blocked): one more try per launch
  useEffect(() => {
    void resendPending(profile, lang).then((fix) => fix && cloudHost.current?.updateProfile(fix));
  }, []);
  // opt-in cloud save (platform/cloud.ts): reads the newest render through this ref; inert while CLOUD_URL is empty
  const cloudHost = useRef<CloudHost | null>(null);
  bindCloudHost(() => cloudHost.current);
  useEffect(() => startCloudSync(() => cloudHost.current), []);
  // Launch P0: on a phone with a real store, owned packs follow the store's own record: on every launch and whenever
  // it changes (a refund or a revoke takes the pack away; a purchase finished elsewhere arrives). Never on a failed read.
  useEffect(() => {
    if (purchases.kind !== 'store') return;
    const apply = (active: string[]) =>
      cloudHost.current?.updateProfile((p) => ({ ...p, entitlements: syncStoreEntitlements(p.entitlements, active, p.cloud?.added ?? []) }));
    void purchases.current().then((active) => active && apply(active));
    purchases.watch(apply);
  }, []);
  useEffect(() => cloudTick());
  // sound (audio/): wired once for the page; follows the settings and what is on screen. Tab changes keep the music.
  useEffect(() => installAudio(), []);
  const st = profile.settings;
  useEffect(() => applyAudioSettings(st), [st.sound, st.music, st.haptics, st.sfxVolume, st.musicVolume]);

  const theme = (() => {
    const t = getTheme(profile.settings.themeId);
    return isThemeOwned(t, profile.entitlements) ? t : getTheme('evening');
  })();

  const a11yKey = [profile.settings.textSize, profile.settings.easyFont, profile.settings.reduceMotion, profile.settings.highContrast].join('|');
  useEffect(() => applyA11y(profile.settings), [a11yKey]);
  // the page language, for hyphenation and screen readers (playtest round 3: "GENERATION / S")
  useEffect(() => {
    if (typeof document !== 'undefined') document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    applyTheme(theme);
    void syncStatusBar(theme.dark, theme.tokens['--bg']);
  }, [theme.id]);

  const act = useCallback(
    (fn: (s: GameState) => void) => {
      if (!game) return;
      const who = game.player.id;
      const dead = !!game.dead;
      const before = beforeAct(game);
      fn(game);
      afterAct(before, game);
      // playtest round 2 (#26): a toast from the old life stayed on the heir's first screen and on the summary
      if (game.player.id !== who || !!game.dead !== dead) {
        window.clearTimeout(toastTimer.current);
        setToast(null);
      }
      if (game.daily) trackDaily(game);
      persist(game);
      setVersion((v) => v + 1);
    },
    [game, mode],
  );

  setAnalyticsContext(() => playContext(game, tab, mode)); // every event says where in the game it happened

  const api: AppApi = {
    game,
    family,
    daily,
    mode,
    playDaily() {
      if (WEB_PUBLIC && !family && !profile.alphaNoticeSeen) {
        api.updateProfile((p) => ({ ...p, alphaNoticeSeen: true }));
      }
      const today = todayKey();
      if (daily && daily.daily?.date === today) {
        setMode('daily');
        setTab('life');
        return;
      }
      const g = newDailyGame(today, profile);
      track('daily_start', { date: today, country: g.player.countryId, featured: g.daily?.featuredPack ?? 'none' });
      saveDaily(g);
      setDaily(g);
      setMode('daily');
      setTab('life');
    },
    backToFamily() {
      setMode('family');
      setTab('life');
    },
    profile,
    theme,
    lang,
    tab,
    go(next) {
      if (next !== tab) track('screen', { name: next });
      setTab(next);
    },
    act,
    start(g) {
      playCue('life_new_family');
      if (WEB_PUBLIC && !family && !profile.alphaNoticeSeen) {
        api.updateProfile((p) => ({ ...p, alphaNoticeSeen: true }));
      }
      track('life_start', { country: g.player.countryId, packs: g.enabledPacks.length, pack_ids: g.enabledPacks.join(','), first_family: !(profile.tips ?? []).length });
      saveGame(g);
      setFamily(g);
      setMode('family');
      setTab('life');
    },
    endGame() {
      if (mode === 'daily') {
        // giving up on a challenge life: drop it and return to the family
        saveDaily(null);
        setDaily(null);
        setMode('family');
        setTab('life');
        return;
      }
      track('new_family', { gen: game?.dynasty.generation ?? 0, dead: !!game?.dead });
      saveGame(null);
      setFamily(null);
      setTab('life');
    },
    updateProfile(fn) {
      const changed = fn(profile);
      const next = { ...changed, entitlements: expandEntitlements(changed.entitlements) };
      saveProfile(next);
      setProfile(next);
      for (const g of [family, daily]) if (g) refreshPacks(g, next);
      if (family) saveGame(family);
      if (daily) saveDaily(daily);
      setVersion((v) => v + 1);
    },
    toast(msg) {
      setToast(msg);
      window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), 2600);
    },
    toastMsg,
    rescue,
    restoreBackup() {
      const b = restoreBackup();
      if (b) {
        try {
          refreshPacks(b, profile);
        } catch {
          /* the backup passed the checks; packs are refreshed again on the next change */
        }
      }
      setFamily(b);
      setRescue(null);
      setMode('family');
      setTab('life');
    },
    importFamily(g) {
      try {
        refreshPacks(g, profile);
      } catch {
        /* the file passed the checks; packs are refreshed again on the next change */
      }
      if (rescue) setBrokenAside(); // the family that did not open keeps its backup, as with a new family
      track('family_import', { gen: g.dynasty.generation });
      saveGame(g);
      setFamily(g);
      setRescue(null);
      setMode('family');
      setTab('life');
    },
    restoreKept(k) {
      api.importFamily(k.game);
      dropKept(k);
    },
    async recoverPurchases(code) {
      if (purchases.kind !== 'store') return { ok: false, reason: 'no-store' };
      const active = await purchases.recover(code);
      if (active === null) return { ok: false, reason: 'offline' };
      setStoreUser(code);
      cloudHost.current?.updateProfile((p) => ({ ...p, purchaseCode: code, purchaseCodeShown: true, entitlements: syncStoreEntitlements(p.entitlements, active, p.cloud?.added ?? []) }));
      track('purchase_recover', { count: active.length });
      return { ok: true, count: active.length };
    },
    abandonBrokenSave() {
      setBrokenAside();
      setFamily(null);
      setRescue(null);
      setMode('family');
      setTab('life');
    },
    ad,
    async watchAd(placement) {
      track('ad_start', { placement });
      pauseAudio('ad');
      let ok = false;
      try {
        ok = isNative()
          ? await AdMobProvider.showRewarded(placement)
          : await new Promise<boolean>((resolve) => {
              setAd({
                placement,
                finish: (done) => {
                  setAd(null);
                  resolve(done);
                },
              });
            });
      } finally {
        resumeAudio('ad');
      }
      track('ad_done', { placement, rewarded: ok });
      return ok;
    },
  };
  const music = musicFor(game, !!rescue);
  useEffect(() => playMusic(music), [music]);
  cloudHost.current = { family, daily, profile, updateProfile: api.updateProfile };
  return api;
}
