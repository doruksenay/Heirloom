import type { Profile } from '../engine/types';
import { KEYS } from './config';
import { sendExplicit } from './analytics';

/**
 * Playtest mini survey: shown once to a player who has played a while (the first life is over, or 25 minutes of play
 * in one sitting), skippable, asked at most twice. Answers are sent only when the player presses Send (that is the
 * consent for that one message), without the install id, like the feedback sheet.
 */
export const SURVEY_AFTER_MS = 25 * 60 * 1000;
/** After "Not now", ask again only after this much more play. */
export const SURVEY_AGAIN_MS = 20 * 60 * 1000;
export const SURVEY_MAX_ASKS = 2;
export const SURVEY_TEXT_MAX = 280;

export const SURVEY_RATINGS = ['visuals', 'gameplay', 'stories'] as const;
export type SurveyRating = (typeof SURVEY_RATINGS)[number];
export const SOUND_WISH = ['yes', 'no_matter', 'no'] as const;

export interface SurveyAnswers {
  ratings: Partial<Record<SurveyRating, number>>;
  sound?: (typeof SOUND_WISH)[number];
  liked: string;
  disliked: string;
  idea: string;
}

export function surveyOn(): boolean {
  return !!KEYS.posthog.key; // no key = the answers would go nowhere: never ask
}

/** Whether to show the survey now. `dismissedAt` is the played time when the player last said "not now" (this sitting). */
export function shouldAsk(p: Profile, o: { livesOver: number; playedMs: number; dismissedAt?: number; busy: boolean }): boolean {
  if (!surveyOn() || o.busy) return false;
  const s = p.survey;
  if (s?.sent || (s?.asks ?? 0) >= SURVEY_MAX_ASKS) return false;
  if (o.dismissedAt !== undefined) return o.playedMs - o.dismissedAt >= SURVEY_AGAIN_MS;
  return o.livesOver >= 1 || o.playedMs >= SURVEY_AFTER_MS;
}

const clean = (t: string) => t.replace(/\s+/g, ' ').trim().slice(0, SURVEY_TEXT_MAX);

/** Null when nothing was answered. */
export function buildSurvey(a: SurveyAnswers): Record<string, string | number> | null {
  const props: Record<string, string | number> = {};
  for (const k of SURVEY_RATINGS) {
    const v = a.ratings[k];
    if (v && v >= 1 && v <= 5) props[`rating_${k}`] = Math.round(v);
  }
  if (a.sound) props.sound_wish = a.sound;
  for (const k of ['liked', 'disliked', 'idea'] as const) {
    const t = clean(a[k]);
    if (t) props[k] = t;
  }
  return Object.keys(props).length ? props : null;
}

/**
 * Answers and wishes that could not be sent (offline, or an ad blocker stopped the request) stay on the phone and are
 * tried again here, once per launch. Returns the profile changes to apply (null = nothing changed).
 */
export async function resendPending(p: Profile, lang: string): Promise<((q: Profile) => Profile) | null> {
  if (!surveyOn()) return null;
  const pending = p.survey?.pending;
  const surveyOk = pending ? await sendExplicit('playtest_survey', { ...pending, lang, resent: true }) : false;
  const unsent = (p.feedback ?? []).filter((e) => !e.sent);
  const delivered = new Set<string>();
  for (const e of unsent) {
    const ok = await sendExplicit('feature_request', { cats: e.cats.join(',') || 'freetext', text: e.text, text_len: e.text.length, lang, resent: true });
    if (!ok) break; // still blocked: try the rest next time
    delivered.add(e.at);
  }
  if (!surveyOk && !delivered.size) return null;
  return (q) => ({
    ...q,
    survey: surveyOk && q.survey ? { ...q.survey, sent: true, pending: undefined } : q.survey,
    feedback: (q.feedback ?? []).map((e) => (delivered.has(e.at) ? { ...e, sent: true } : e)),
  });
}

export function sendSurvey(props: Record<string, string | number>, ctx: { lang: string; gens: number; playedMin: number; trigger: string }): Promise<boolean> {
  return sendExplicit('playtest_survey', { ...props, lang: ctx.lang, gens: ctx.gens, played_min: ctx.playedMin, trigger: ctx.trigger });
}
