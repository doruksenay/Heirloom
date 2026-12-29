import { T } from '../i18n/ui';
import type { GameState, Person } from '../engine/types';
import { familyStory, type FamilyStory } from '../content/base/family-loan';
import { portraitProps } from '../engine/looks';
import { ageStage } from '../engine/portraits';
import { portraitsEnabled } from './portraits';
import { dressedUrl } from './portraits/compose';
import { renderFamilyStoryCard, type FamilyStoryCardData, type StoryPortrait } from './familyStoryCard';
import { shareImage, type ShareResult } from '../platform/share';
import { WEB_ALPHA_URL } from '../platform/channel';
import { cardLink, cardShortLink } from '../platform/campaign';
import { capsName, capsText } from './caps';
import { trackFamilyLoan } from './playlog';

/**
 * The family story card (Doruk, 2026-12-14), from the game: familyStory() writes the two sentences from the save, this
 * file adds the family's painted portraits, the generations and the web alpha link, and hands the picture over
 * (share sheet, or a download where the device cannot share pictures).
 */

const initials = (name: string, lang: 'en' | 'tr') =>
  capsText(
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .slice(0, 2)
      .join(''),
    lang,
  );

const ageAt = (s: GameState, q: Person) => (q.deathYear ?? s.year) - q.birthYear;

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = url;
  });
}

/** The person's painted portrait as it shows in the game (age stage and dress), or null (initials are drawn). */
async function portraitImage(s: GameState, q: Person | undefined): Promise<HTMLImageElement | null> {
  if (!q || typeof Image === 'undefined' || !portraitsEnabled()) return null;
  const { portrait, dress } = portraitProps(s, q);
  if (!portrait) return null;
  const url = await dressedUrl(portrait, ageStage(Math.max(1, ageAt(s, q))), dress);
  return url ? loadImage(url) : null;
}

/** The card's words, without pictures (tests and the preview use the same). */
export function familyStoryCardData(s: GameState, story: FamilyStory, lang: 'en' | 'tr'): FamilyStoryCardData {
  const g = story.generation;
  const pic = (name: string, label: string, accent = false): StoryPortrait => ({ name, label, initials: initials(name, lang), accent });
  return {
    eyebrow: T('Family story'),
    title: T('The {name} family', { name: story.familyName }),
    sub: T('Gen {a} → Gen {b} · {from}–{to}', { a: g.first, b: g.heir, from: s.people[story.kinId]?.familyLoan?.year ?? story.year, to: story.year }),
    first: pic(story.names.decider, T('Gen {n}', { n: g.first })),
    kin: pic(story.names.kin, story.kinWord),
    heir: pic(story.names.heir, T('Gen {n}', { n: g.heir }), true),
    blocks: [
      { label: `${T('Gen {n}', { n: g.first })} · ${capsName(story.names.decider, lang)}`, text: story.first },
      { label: `${T('Gen {n}', { n: g.heir })} · ${capsName(story.names.heir, lang)}`, text: story.heir },
    ],
    tag: story.tag,
    facts: story.facts,
    cta: T('Play this story · free in your browser'),
    link: cardShortLink(WEB_ALPHA_URL, lang),
    footer: '#HeirloomLifeSim',
    locale: lang,
  };
}

/** The full card with portraits, as a PNG. Null when there is no story yet or no canvas. */
export async function familyStoryImage(s: GameState, lang: 'en' | 'tr'): Promise<{ blob: Blob; story: FamilyStory } | null> {
  const story = familyStory(s);
  if (!story) return null;
  const data = familyStoryCardData(s, story, lang);
  const [first, kin, heir] = await Promise.all([portraitImage(s, story.deciderId ? s.people[story.deciderId] : undefined), portraitImage(s, s.people[story.kinId]), portraitImage(s, s.player)]);
  data.first.image = first;
  data.kin.image = kin;
  data.heir.image = heir;
  const blob = await renderFamilyStoryCard(data);
  return blob ? { blob, story } : null;
}

/** Makes the card and offers it: the share sheet with the picture and the link, or a download. */
export async function shareFamilyStory(s: GameState, lang: 'en' | 'tr', surface: 'life' | 'family'): Promise<ShareResult> {
  const made = await familyStoryImage(s, lang);
  if (!made) return 'failed';
  const { blob, story } = made;
  const link = cardLink(WEB_ALPHA_URL, story.outcome);
  const text = `${T('The {name} family', { name: story.familyName })} · ${story.tag}\n${T('Play the family story free: {link}', { link })}\n#HeirloomLifeSim`;
  const res = await shareImage(blob, `heirloom-${story.familyName.toLocaleLowerCase('en').replace(/[^a-z0-9]+/g, '-')}-family-story.png`, text);
  trackFamilyLoan('card_generated', { outcome: story.outcome, result: res, surface, gen: story.generation.heir });
  return res;
}
