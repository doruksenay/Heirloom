/**
 * Friends' test link (gh-pages, `vite build --mode staging`) only: anonymous play data is always collected, from the
 * first launch. The players are told so plainly (a notice with one "Got it" button, no yes/no question that would be
 * ignored), and Settings has no off switch. Store builds (`vite build`) and the public web alpha (`--mode web`) keep the
 * opt-in question: there this constant is false and the minifier drops every staging-only branch.
 * scripts/data-guard.mjs fails `npm run check` if the marker below shows up in a production or web build.
 */
export const ALWAYS_COLLECT: boolean = typeof __ALWAYS_COLLECT__ !== 'undefined' && __ALWAYS_COLLECT__;

/** Text marker that only the always-collect notice carries (checked by scripts/data-guard.mjs). */
export const ALWAYS_COLLECT_MARK = 'heirloom-playtest-always-collects';

/** Whether analytics may send: always in the friends' test build, otherwise only after the player said yes. */
export function analyticsAllowed(consent: boolean | undefined, always = ALWAYS_COLLECT): boolean {
  return always || consent === true;
}
