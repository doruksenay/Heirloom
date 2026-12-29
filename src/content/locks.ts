import type { Ctx } from './types';

/**
 * Playtest round 5 (#13): why an activity is locked. Most locked rows said "Not right now". A reason is a check that
 * returns its sentence when it is what stands in the way; `locks` gives the first that does, in order. Money is left
 * out on purpose: the list works it out from `available` (ui/activity-rows.ts) and says "Not enough money" by itself.
 */
export type Lock = (c: Ctx) => string | false | undefined;
export const locks =
  (...list: Lock[]) =>
  (c: Ctx): string => {
    for (const lock of list) {
      const why = lock(c);
      if (why) return why;
    }
    return '';
  };

/** The reason left when nothing else is in the way. */
export const because =
  (en: string, tr: string) =>
  (c: Ctx): string =>
    c.t(en, tr);

/** A reason that only depends on one test. */
export const when =
  (stuck: (c: Ctx) => boolean, en: string, tr: string): Lock =>
  (c) =>
    stuck(c) && c.t(en, tr);

// ------------------------------------------------------------------ shared by several activities

export const needJob = when((c) => !c.p.jobId || c.p.retired, 'Needs a job', 'Bir iş gerekir');
export const needPartner = when((c) => !c.h.partner(), 'No partner', 'Sevgilin yok');
export const needSingle: Lock = (c) =>
  c.h.relatives('spouse').length > 0 ? c.t('You are married', 'Evlisin') : !!c.h.partner() && c.t('You are with someone', 'Zaten sevgilin var');
export const needFriend = when((c) => c.h.relatives('friend').length === 0, 'No friends', 'Arkadaşın yok');
export const needDegree = when((c) => c.p.education !== 'university', 'Needs a university degree', 'Üniversite diploması gerekir');
