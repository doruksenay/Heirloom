import { KEYS } from './config';
import { platform } from './native';
import { analyticsAllowed } from './playtest-data';

/**
 * Anonymous usage analytics (PostHog) and crash reports (Sentry), sent over plain HTTPS.
 *
 * - Nothing is sent until the player says yes (Settings.analytics === true) AND a key is set in config.ts.
 *   Exception: the friends' test build (vite --mode staging) always sends, after telling the player (playtest-data.ts).
 * - No names, no save contents, no device ids: a random install id is the only identifier.
 * - Events are queued and sent in small batches; failures are dropped silently (offline is fine).
 * - In development the events are printed to the console instead.
 */

type Props = Record<string, string | number | boolean | undefined>;

const ANON_KEY = 'heirloom.anon.v1';
const MAX_QUEUE = 200;

let enabled = false;
let installId = '';
let base: Props = {};
/** Live game context (age, generation, screen...) added to every event, so drop-off points can be read off any event. */
let context: () => Props = () => ({});

// ------------------------------------------------------------------ sessions
// A session is one stretch of play; a gap of 30 minutes or more in the background starts a new one. The session id is a
// UUIDv7 (time-ordered), the format PostHog's own session duration needs. It is random and lives only in memory.
const SESSION_GAP_MS = 30 * 60 * 1000;
let sessionId = '';
let sessionStart = 0;
let visibleSince = 0;
let hiddenAt = 0;
let activeMs = 0;
let counters: Record<string, number> = {};
let queue: { event: string; properties: Props; timestamp: string }[] = [];
let timer: number | undefined;
const recentErrors = new Set<string>();

function uuid(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
      const r = (Math.random() * 16) | 0;
      return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }
}

/** RFC 9562 UUIDv7: 48-bit millisecond time + random bits. */
export function uuidv7(now = Date.now()): string {
  const b = new Uint8Array(16);
  try {
    crypto.getRandomValues(b);
  } catch {
    for (let i = 0; i < 16; i++) b[i] = (Math.random() * 256) | 0;
  }
  let t = now;
  for (let i = 5; i >= 0; i--) {
    b[i] = t % 256;
    t = Math.floor(t / 256);
  }
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function newSession(now: number) {
  sessionId = uuidv7(now);
  sessionStart = now;
  visibleSince = now;
  activeMs = 0;
  counters = {};
}

/** Milliseconds played in this session so far (visible time only). */
export function playedMs(now = Date.now()): number {
  return activeMs + (visibleSince ? Math.max(0, now - visibleSince) : 0);
}

/** Counts something in the current session (years played, choices made); sent with session_end. */
export function bump(name: string, by = 1) {
  counters[name] = (counters[name] ?? 0) + by;
}

/** The app hands in a function that reads the live game (age, generation, screen); it is called once per event. */
export function setAnalyticsContext(fn: () => Props) {
  context = fn;
}

function getInstallId(): string {
  if (installId) return installId;
  try {
    installId = localStorage.getItem(ANON_KEY) ?? '';
    if (!installId) {
      installId = uuid();
      localStorage.setItem(ANON_KEY, installId);
    }
  } catch {
    installId = uuid(); // storage blocked: a per-session id is fine
  }
  return installId;
}

const isDev = () => {
  try {
    return import.meta.env?.DEV === true;
  } catch {
    return false;
  }
};

let extraBase: Props = {};
const onEnabled: (() => void)[] = [];

/** Adds properties to every later event (the campaign a player arrived from: platform/campaign.ts). */
export function addBaseProps(p: Props) {
  extraBase = { ...extraBase, ...p };
  base = { ...base, ...p };
}

/** Runs `fn` whenever analytics are (re)configured as on, so something kept back until consent can be sent then. */
export function whenAnalyticsOn(fn: () => void) {
  onEnabled.push(fn);
  if (analyticsActive()) fn();
}

/** True when an event passed to track() would really be sent (consent or the staging rule, and a key). */
export function analyticsActive(): boolean {
  return enabled && !!KEYS.posthog.key;
}

/** Called on start and whenever settings change. */
export function configureAnalytics(opts: { consent: boolean | undefined; lang: string }) {
  enabled = analyticsAllowed(opts.consent);
  base = { platform: platform(), app_version: __APP_VERSION__, lang: opts.lang, build: import.meta.env?.MODE ?? '', ...extraBase };
  if (!sessionId) newSession(Date.now());
  if (!enabled) queue = [];
  if (analyticsActive()) for (const fn of onEnabled) fn();
}

/** Records one product event, e.g. track('purchase_done', { id: 'pack.fame' }). */
export function track(event: string, props: Props = {}) {
  if (isDev()) console.debug('[analytics]', event, props);
  if (!enabled || !KEYS.posthog.key) return;
  if (queue.length >= MAX_QUEUE) queue.shift();
  let live: Props = {};
  try {
    live = context();
  } catch {
    /* a half-built game: send the event without context */
  }
  if (!sessionId) newSession(Date.now());
  queue.push({ event, properties: { ...base, ...live, ...props, $session_id: sessionId }, timestamp: new Date().toISOString() });
  if (queue.length >= 20) void flush();
  else if (timer === undefined) timer = window.setTimeout(() => void flush(), 15000);
}

/**
 * Sends ONE event the player asked to send (their own feedback message), even if usage analytics are off: pressing Send
 * is the consent for that message. Nothing else rides along but the app version, platform and language, and the random
 * install id is not attached. Returns false when there is no key (the message then stays on the phone only).
 */
export async function sendExplicit(event: string, props: Props): Promise<boolean> {
  if (isDev()) console.debug('[feedback]', event, props);
  if (!KEYS.posthog.key) return false;
  try {
    const res = await fetch(`${KEYS.posthog.host}/capture/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: KEYS.posthog.key,
        event,
        distinct_id: uuid(),
        properties: { platform: platform(), app_version: __APP_VERSION__, ...props, $process_person_profile: false, $geoip_disable: true, $ip: null },
      }),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function flush() {
  window.clearTimeout(timer);
  timer = undefined;
  if (!enabled || !KEYS.posthog.key || queue.length === 0) return;
  const batch = queue.map((e) => ({ ...e, distinct_id: getInstallId(), properties: { ...e.properties, $process_person_profile: false, $geoip_disable: true, $ip: null } }));
  queue = [];
  try {
    await fetch(`${KEYS.posthog.host}/batch/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: KEYS.posthog.key, batch }),
      keepalive: true,
    });
  } catch {
    /* offline: drop the batch */
  }
}

// ------------------------------------------------------------------ crash reports

function parseDsn(dsn: string) {
  const m = dsn.match(/^https:\/\/([^@]+)@([^/]+)\/(\d+)$/);
  return m ? { key: m[1], host: m[2], project: m[3] } : null;
}

/** Sends one error to Sentry. Same message is sent at most once per session. */
export function reportError(err: unknown, context: Props = {}) {
  const e = err instanceof Error ? err : new Error(String(err));
  if (isDev()) console.error('[crash]', e, context);
  const dsn = parseDsn(KEYS.sentryDsn);
  if (!enabled || !dsn) return;
  const sig = `${e.name}:${e.message}`;
  if (recentErrors.has(sig) || recentErrors.size > 20) return;
  recentErrors.add(sig);
  const eventId = uuid().replace(/-/g, '');
  const event = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: 'javascript',
    level: 'error',
    release: `heirloom@${__APP_VERSION__}`,
    environment: isDev() ? 'development' : 'production',
    user: { id: getInstallId() },
    tags: { platform: String(base.platform ?? ''), lang: String(base.lang ?? '') },
    exception: { values: [{ type: e.name, value: e.message }] },
    extra: { stack: e.stack ?? '', ...context },
  };
  const envelope = [JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() }), JSON.stringify({ type: 'event' }), JSON.stringify(event)].join('\n');
  void fetch(`https://${dsn.host}/api/${dsn.project}/envelope/?sentry_key=${dsn.key}&sentry_version=7`, {
    method: 'POST',
    body: envelope,
    keepalive: true,
  }).catch(() => undefined);
}

/** Catches errors nobody handled and sends pending events when the app goes to the background. */
export function installGlobalHandlers() {
  window.addEventListener('error', (ev) => reportError(ev.error ?? ev.message, { source: 'window.error' }));
  window.addEventListener('unhandledrejection', (ev) => reportError(ev.reason, { source: 'unhandledrejection' }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      endSegment(Date.now());
      void flush();
    } else resumeSession(Date.now());
  });
  // a desktop tab closed while visible fires pagehide (and usually visibilitychange too; the segment is sent once)
  window.addEventListener('pagehide', () => {
    if (visibleSince) {
      endSegment(Date.now());
      void flush();
    }
  });
}

/**
 * The player left (tab hidden, app backgrounded, page closed): records how long this stretch was played and where the
 * player stopped. One session can have several of these (they come back within 30 minutes); play time = their sum.
 */
export function endSegment(now: number) {
  if (!sessionId) newSession(now);
  if (!visibleSince) return;
  const seg = Math.max(0, now - visibleSince);
  activeMs += seg;
  visibleSince = 0;
  hiddenAt = now;
  track('session_end', {
    active_s: Math.round(seg / 1000),
    session_active_s: Math.round(activeMs / 1000),
    session_s: Math.round((now - sessionStart) / 1000),
    ...counters,
  });
}

export function resumeSession(now: number) {
  if (visibleSince) return;
  if (!sessionId || now - hiddenAt >= SESSION_GAP_MS) {
    newSession(now);
    track('session_start', { returning: true });
  } else visibleSince = now;
}
