import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.stubGlobal('__APP_VERSION__', '0.0.0-test');
vi.stubGlobal('window', globalThis);

const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}'));
vi.stubGlobal('fetch', fetchMock);

const { KEYS } = await import('../src/platform/config');
const { bump, configureAnalytics, endSegment, flush, reportError, resumeSession, setAnalyticsContext, track, uuidv7 } = await import('../src/platform/analytics');
const { wealthBucket } = await import('../src/ui/playlog');

describe('analytics consent', () => {
  beforeEach(() => {
    fetchMock.mockClear();
    KEYS.posthog.key = 'phc_test';
    KEYS.sentryDsn = 'https://abc@o1.ingest.sentry.io/42';
  });

  it('sends nothing without consent', async () => {
    configureAnalytics({ consent: undefined, lang: 'tr' });
    track('life_start', { country: 'tr' });
    reportError(new Error('boom-1'));
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();

    configureAnalytics({ consent: false, lang: 'tr' });
    track('life_start');
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('batches events after consent, with no personal data', async () => {
    configureAnalytics({ consent: true, lang: 'tr' });
    track('life_start', { country: 'tr' });
    track('purchase_done', { id: 'pack.fame' });
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/batch/');
    const body = JSON.parse(String(init?.body));
    expect(body.api_key).toBe('phc_test');
    expect(body.batch.map((e: { event: string }) => e.event)).toEqual(['life_start', 'purchase_done']);
    expect(body.batch[0].properties).toMatchObject({ lang: 'tr', app_version: '0.0.0-test', country: 'tr' });
    expect(body.batch[0].distinct_id).toMatch(/[0-9a-f-]{36}/);
  });

  it('reports a crash once per message', () => {
    configureAnalytics({ consent: true, lang: 'en' });
    reportError(new Error('boom-2'));
    reportError(new Error('boom-2'));
    const sentry = fetchMock.mock.calls.filter(([u]) => String(u).includes('/api/42/envelope/'));
    expect(sentry).toHaveLength(1);
  });

  it('stays off when no key is configured', async () => {
    KEYS.posthog.key = '';
    configureAnalytics({ consent: true, lang: 'en' });
    track('app_open');
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('tags every event with the game context, a session id and no IP or location', async () => {
    configureAnalytics({ consent: true, lang: 'en' });
    setAnalyticsContext(() => ({ tab: 'life', age: 34, gen: 2 }));
    track('choice', { event_id: 'adult.job_offer', choice_id: 'take' });
    await flush();
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    const props = body.batch[0].properties;
    expect(props).toMatchObject({ tab: 'life', age: 34, gen: 2, event_id: 'adult.job_offer', $process_person_profile: false, $geoip_disable: true, $ip: null });
    expect(props.$session_id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    setAnalyticsContext(() => ({}));
  });

  it('records play time and counters when the player leaves, and a new session after 30 minutes away', async () => {
    configureAnalytics({ consent: true, lang: 'en' });
    const t0 = Date.now();
    resumeSession(t0); // already visible: no-op
    bump('years', 3);
    endSegment(t0 + 90_000);
    await flush();
    const first = JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).batch.find((e: { event: string }) => e.event === 'session_end');
    expect(first.properties.years).toBe(3);
    expect(first.properties.active_s).toBeGreaterThanOrEqual(90);
    const sid = first.properties.$session_id;
    fetchMock.mockClear();
    resumeSession(t0 + 90_000 + 31 * 60_000);
    await flush();
    const next = JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).batch[0];
    expect(next.event).toBe('session_start');
    expect(next.properties.$session_id).not.toBe(sid);
  });

  it('makes time-ordered v7 ids and coarse wealth buckets', () => {
    expect(uuidv7(1_700_000_000_000) < uuidv7(1_800_000_000_000)).toBe(true);
    expect(wealthBucket(-5)).toBe('debt');
    expect(wealthBucket(250_000)).toBe('100k-1M');
  });
});
