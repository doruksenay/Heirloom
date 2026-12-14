/**
 * Web alpha (two-tab save clobbering): only the newest tab may write the saves.
 *
 * In a browser the player can open Heirloom in two tabs. Each keeps its own copy of the family in memory and writes
 * it back on every move, so the tab that saves last silently overwrites what the other one played (a whole lifetime
 * can vanish). Now the tab opened last claims TAB_KEY. Every other tab becomes "stale" the moment it notices (the
 * browser's storage event, or a check right before each write): it stops writing and shows a card that offers to
 * continue there, which reloads it from storage and claims it back. The phone apps have one WebView and skip this.
 */
const TAB_KEY = 'heirloom.tab.v1';

let me = '';
let stale = false;
const listeners = new Set<() => void>();

function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }
}

function owner(): string | null {
  try {
    return localStorage.getItem(TAB_KEY);
  } catch {
    return null; // storage blocked: nothing is shared between tabs either
  }
}

function markStale() {
  if (stale) return;
  stale = true;
  for (const fn of listeners) fn();
}

/** Called once at start (main.tsx), before the game reads its saves. Returns this tab's id. */
export function claimTab(win: Pick<Window, 'addEventListener'> | null = typeof window === 'undefined' ? null : window): string {
  me = newId();
  stale = false;
  try {
    localStorage.setItem(TAB_KEY, me);
  } catch {
    /* private mode: no shared storage, nothing to guard */
  }
  win?.addEventListener('storage', (e: StorageEvent) => {
    if (e.key === TAB_KEY && e.newValue && e.newValue !== me) markStale();
  });
  win?.addEventListener('pageshow', () => void tabIsCurrent()); // back from the back-forward cache
  return me;
}

/**
 * True while this tab may write the saves. A tab that never claimed (tests, phones) always may. Checks storage each
 * time, so a missed storage event (a frozen background tab) still stops the write.
 */
export function tabIsCurrent(): boolean {
  if (!me) return true;
  if (stale) return false;
  const o = owner();
  if (o !== null && o !== me) markStale();
  return !stale;
}

export const isTabStale = () => stale;

/** Called when this tab stops being the one that saves. Returns an unsubscribe. */
export function onTabStale(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** For tests: forget the claim. */
export function resetTabLock() {
  me = '';
  stale = false;
  listeners.clear();
}
