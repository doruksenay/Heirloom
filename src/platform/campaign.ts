import { addBaseProps, analyticsActive, track, whenAnalyticsOn } from './analytics';

/**
 * Where a player came from when they opened the game through a shared card (family story card, 2026-12-14).
 *
 * The card's share text carries `?utm_source=family_card&utm_medium=share&utm_campaign=family_loan_pilot&utm_content=<ending>`;
 * the picture itself shows a short `?c=aile` / `?c=family` that a person can type. Both mean the same source.
 *
 * Nothing is sent on arrival: the source is kept on the device, and the visit is counted once analytics are on (the
 * player's consent, or the friends' build rule), with the existing analytics. The arriving player's first decision is
 * counted the same way, once.
 */
export const CARD_SOURCE = 'family_card';
export const CARD_CAMPAIGN = 'family_loan_pilot';
const KEY = 'heirloom.campaign.v1';

export interface Arrival {
  source: string;
  campaign: string;
  content?: string;
  medium?: string;
  /** Set once the visit and the first decision have been sent. */
  visitSent?: boolean;
  decisionSent?: boolean;
}

/** The campaign in an address's query string, or null when it is not one of ours. */
export function readArrival(search: string): Arrival | null {
  let q: URLSearchParams;
  try {
    q = new URLSearchParams(search);
  } catch {
    return null;
  }
  const src = q.get('utm_source');
  const short = q.get('c');
  if (src === CARD_SOURCE)
    return { source: CARD_SOURCE, campaign: q.get('utm_campaign') || CARD_CAMPAIGN, ...(q.get('utm_content') ? { content: q.get('utm_content')! } : {}), medium: q.get('utm_medium') || 'share' };
  if (short === 'aile' || short === 'family') return { source: CARD_SOURCE, campaign: CARD_CAMPAIGN, medium: 'card_text', content: short };
  return null;
}

/** The link a card carries (share text) for one ending of the story. */
export function cardLink(base: string, outcome: string): string {
  return `${base}/?utm_source=${CARD_SOURCE}&utm_medium=share&utm_campaign=${CARD_CAMPAIGN}&utm_content=${encodeURIComponent(outcome)}`;
}

/** The short form printed on the picture (typed by hand). */
export function cardShortLink(base: string, lang: 'en' | 'tr'): string {
  return `${base.replace(/^https?:\/\//, '')}/?c=${lang === 'tr' ? 'aile' : 'family'}`;
}

function load(): Arrival | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Arrival) : null;
  } catch {
    return null;
  }
}
function save(a: Arrival) {
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* private mode: counted in this session only */
  }
}
let current: Arrival | null = null;

/** On start: keeps a card arrival (the first one wins) and sends the visit when analytics are on. */
export function captureArrival(search = typeof location !== 'undefined' ? location.search : ''): void {
  current = load();
  const fresh = readArrival(search);
  if (fresh && !current) {
    current = fresh;
    save(current);
  }
  if (!current) return;
  addBaseProps({ via: current.source, via_campaign: current.campaign });
  whenAnalyticsOn(() => {
    if (!current || current.visitSent) return;
    track('pilot_family_loan', { step: 'card_visit', via: current.source, campaign: current.campaign, content: current.content ?? '', medium: current.medium ?? '' });
    current.visitSent = true;
    save(current);
  });
}

/** The arriving player's first decision (any event choice), once. */
export function arrivalDecision(eventId: string, choiceId: string): void {
  if (!current || current.decisionSent || !analyticsActive()) return;
  track('pilot_family_loan', { step: 'visitor_first_decision', via: current.source, campaign: current.campaign, event_id: eventId, choice: choiceId, pilot: eventId === 'base.fl_ask' });
  current.decisionSent = true;
  save(current);
}

/** For tests. */
export function resetArrival(): void {
  current = null;
}
