import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('__APP_VERSION__', '0.0.0-test');
vi.stubGlobal('window', globalThis);
const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}'));
vi.stubGlobal('fetch', fetchMock);

const { KEYS } = await import('../src/platform/config');
const { SURVEY_AFTER_MS, SURVEY_AGAIN_MS, buildSurvey, resendPending, sendSurvey, shouldAsk } = await import('../src/platform/survey');
import type { Profile } from '../src/engine/types';

const profile = (survey?: Profile['survey']) => ({ entitlements: [], settings: {}, survey }) as unknown as Profile;

describe('playtest survey', () => {
  it('asks only with a key, after the first life or 25 minutes, at most twice, never after sending', () => {
    KEYS.posthog.key = '';
    expect(shouldAsk(profile(), { livesOver: 3, playedMs: 0, busy: false })).toBe(false);
    KEYS.posthog.key = 'phc_test';
    expect(shouldAsk(profile(), { livesOver: 0, playedMs: 60_000, busy: false })).toBe(false);
    expect(shouldAsk(profile(), { livesOver: 1, playedMs: 60_000, busy: false })).toBe(true);
    expect(shouldAsk(profile(), { livesOver: 0, playedMs: SURVEY_AFTER_MS, busy: false })).toBe(true);
    expect(shouldAsk(profile(), { livesOver: 1, playedMs: 0, busy: true })).toBe(false);
    expect(shouldAsk(profile({ asks: 1 }), { livesOver: 1, playedMs: 1000, dismissedAt: 0, busy: false })).toBe(false);
    expect(shouldAsk(profile({ asks: 1 }), { livesOver: 1, playedMs: SURVEY_AGAIN_MS, dismissedAt: 0, busy: false })).toBe(true);
    expect(shouldAsk(profile({ asks: 2 }), { livesOver: 1, playedMs: 0, busy: false })).toBe(false);
    expect(shouldAsk(profile({ asks: 0, sent: true }), { livesOver: 1, playedMs: 0, busy: false })).toBe(false);
  });

  it('sends only what was answered, trimmed, without the install id', async () => {
    expect(buildSurvey({ ratings: {}, liked: '  ', disliked: '', idea: '' })).toBeNull();
    const props = buildSurvey({ ratings: { visuals: 4, gameplay: 9 }, sound: 'yes', liked: ' the  heirlooms ', disliked: '', idea: 'x'.repeat(400) })!;
    expect(props).toMatchObject({ rating_visuals: 4, sound_wish: 'yes', liked: 'the heirlooms' });
    expect(props.rating_gameplay).toBeUndefined();
    expect(String(props.idea)).toHaveLength(280);
    KEYS.posthog.key = 'phc_test';
    await sendSurvey(props, { lang: 'tr', gens: 2, playedMin: 31, trigger: 'life_over' });
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.event).toBe('playtest_survey');
    expect(body.properties).toMatchObject({ rating_visuals: 4, trigger: 'life_over', $process_person_profile: false, $geoip_disable: true });
    expect(body.distinct_id).toMatch(/^[0-9a-f-]{36}$/); // a fresh random id per message, not the install id
  });

  it('keeps undelivered answers and wishes and sends them again on a later launch', async () => {
    KEYS.posthog.key = 'phc_test';
    const p = {
      entitlements: [],
      settings: {},
      survey: { asks: 1, pending: { rating_gameplay: 5, liked: 'aile' } },
      feedback: [
        { at: '2026-12-10T10:00:00Z', cats: ['bug'], text: 'takıldı', sent: false },
        { at: '2026-12-10T09:00:00Z', cats: ['events'], text: '', sent: true },
      ],
    } as unknown as Profile;
    fetchMock.mockClear();
    fetchMock.mockImplementationOnce(async () => { throw new Error('blocked'); });
    fetchMock.mockImplementationOnce(async () => { throw new Error('blocked'); });
    expect(await resendPending(p, 'tr')).toBeNull(); // still blocked: nothing changes
    fetchMock.mockClear();
    const fix = await resendPending(p, 'tr');
    expect(fix).not.toBeNull();
    const events = fetchMock.mock.calls.map((c) => JSON.parse(String(c[1]?.body)).event);
    expect(events).toEqual(['playtest_survey', 'feature_request']);
    const next = fix!(p);
    expect(next.survey).toMatchObject({ sent: true, asks: 1 });
    expect(next.survey?.pending).toBeUndefined();
    expect(next.feedback?.every((e) => e.sent)).toBe(true);
  });
});
