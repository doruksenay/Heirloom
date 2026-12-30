import type { ActivityDef, ContentPack, Ctx, EventDef, ForSale, InheritCash, PackPanel } from './types';
import type { GameState, Profile } from '../engine/types';
import type { RibbonDef } from '../engine/ribbons';
import { BASE_JOBS, type JobDef } from '../engine/careers';
import { basePack } from './base';
import { cultureTrPack } from './culture-tr';
import { cultureEnPack } from './culture-en';
import { cultureWorldPack } from './culture-world';
import { PAID_EARLY, PAID_LATE } from './paid-packs';
import { healthPack } from './health';

/**
 * Every content pack shipped in the app. Paid packs are bundled but stay
 * switched off until the matching entitlement is owned (the public web build leaves them out altogether). Mature packs also
 * require the player to opt in to adult content (with an 18+ confirmation).
 * New expansions: create a folder next to base/ and crime/, export a ContentPack, add it here.
 */
// The paid packs come from ./paid-packs. Channel builds swap that module for a generated list of the packs the channel
// ships (src/content/pack-status.ts): the public web build gets none, so their events, jobs and texts are not in the
// files a browser downloads (scripts/web-guard.mjs, scripts/pack-graph.mjs).
export const PACKS: ContentPack[] = [basePack, ...PAID_EARLY, cultureTrPack, cultureEnPack, cultureWorldPack, ...PAID_LATE, healthPack]; // health last: its schedule() only takes a slot nobody else wanted

export function getPack(id: string): ContentPack | undefined {
  return PACKS.find((p) => p.id === id);
}

export function isPackUnlocked(pack: ContentPack, profile: Profile): boolean {
  return pack.entitlement === null || profile.entitlements.includes(pack.entitlement);
}

export function resolveEnabledPacks(profile: Profile): string[] {
  return PACKS.filter(
    (p) => isPackUnlocked(p, profile) && (p.rating !== 'mature' || profile.settings.adultContent),
  ).map((p) => p.id);
}

function enabled(ids: string[]): ContentPack[] {
  return PACKS.filter((p) => ids.includes(p.id));
}

export function eventsFor(ids: string[]): EventDef[] {
  return enabled(ids).flatMap((p) => p.events);
}

export function findEvent(id: string): { def: EventDef; pack: ContentPack } | undefined {
  for (const pack of PACKS) {
    const def = pack.events.find((e) => e.id === id);
    if (def) return { def, pack };
  }
  return undefined;
}

export function activitiesFor(ids: string[]): ActivityDef[] {
  return enabled(ids).flatMap((p) => p.activities ?? []);
}

export function findActivity(ids: string[], id: string): ActivityDef | undefined {
  return activitiesFor(ids).find((a) => a.id === id);
}

export function allJobs(ids: string[]): JobDef[] {
  return [...BASE_JOBS, ...enabled(ids).flatMap((p) => p.jobs ?? [])];
}

export function enabledPacks(ids: string[]): ContentPack[] {
  return enabled(ids);
}

export function packRibbons(ids?: string[]): RibbonDef[] {
  return (ids ? enabled(ids) : PACKS).flatMap((p) => p.ribbons ?? []);
}

/** The paid pack a ribbon comes from (undefined for the free game's ribbons). */
export function ribbonPack(id: string): ContentPack | undefined {
  return PACKS.find((p) => p.entitlement !== null && (p.ribbons ?? []).some((r) => r.id === id));
}

export function packNetWorth(s: GameState): number {
  return enabled(s.enabledPacks).reduce((sum, p) => sum + (p.netWorth ? p.netWorth(s) : 0), 0);
}

/** What the packs hand to the heir in kind (ContentPack.inKind). */
export function packInKind(s: GameState): number {
  return enabled(s.enabledPacks).reduce((sum, p) => sum + (p.inKind ? p.inKind(s) : 0), 0);
}

/** The inheritance tax the packs' onInherit hooks will take from the holdings they hand over (ContentPack.inheritTax). */
export function packInheritTax(s: GameState): number {
  return enabled(s.enabledPacks).reduce((sum, p) => sum + Math.max(0, p.inheritTax ? p.inheritTax(s) : 0), 0);
}

/** What the packs' onInherit hooks will do to the heir's cash, in the order they run (ContentPack.inheritCash). */
export function packInheritCash(s: GameState, cash: number): InheritCash {
  const sum: InheritCash = { cash: 0, tax: 0, sold: 0, saleCost: 0 };
  for (const p of enabled(s.enabledPacks)) {
    const x = p.inheritCash?.(s, cash + sum.cash);
    if (x) for (const k of ['cash', 'tax', 'sold', 'saleCost'] as const) sum[k] += x[k];
  }
  return sum;
}

/** Business and partnership debts that go to the heir with the business (ContentPack.inheritDebts). */
export function packInheritDebts(s: GameState): number {
  return enabled(s.enabledPacks).reduce((sum, p) => sum + Math.max(0, p.inheritDebts ? p.inheritDebts(s) : 0), 0);
}

/** How much more or less the holdings count for the heir than for the parent (ContentPack.inheritShift). */
export const packInheritShift = (s: GameState, handover: boolean): number => enabled(s.enabledPacks).reduce((sum, p) => sum + (p.inheritShift?.(s, handover) ?? 0), 0);

/** What goes to the heir on top of their share (ContentPack.inheritExtra). */
export const packInheritExtra = (s: GameState): number => enabled(s.enabledPacks).reduce((sum, p) => sum + (p.inheritExtra?.(s) ?? 0), 0);

/** What the packs hold that could be sold to pay a debt (ContentPack.forSale). */
export function packForSale(c: Ctx): { list: ForSale[]; total: number } {
  const all = enabled(c.s.enabledPacks).flatMap((p) => (p.forSale ? [p.forSale(c)] : []));
  return { list: all.flatMap((x) => x.list), total: all.reduce((sum, x) => sum + x.total, 0) };
}

export function packPanels(s: GameState): PackPanel[] {
  return enabled(s.enabledPacks).flatMap((p) => (p.panel ? [p.panel(s)].flat().filter((x): x is PackPanel => !!x) : []));
}

export function packTiles(s: GameState): { label: string; value: string }[] {
  return enabled(s.enabledPacks).flatMap((p) => (p.lifeTiles ? p.lifeTiles(s) : []));
}
