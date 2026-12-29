import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ALWAYS_COLLECT, analyticsAllowed } from '../src/platform/playtest-data';

// Friends' test link (vite --mode staging) always collects anonymous play data, after a notice. Every other build keeps
// the opt-in question. scripts/data-guard.mjs checks the built bundles; these check the rule and the build switch.
describe('play data: opt-in everywhere but the friends test build', () => {
  it('opt-in builds send only after a yes', () => {
    expect(analyticsAllowed(undefined, false)).toBe(false);
    expect(analyticsAllowed(false, false)).toBe(false);
    expect(analyticsAllowed(true, false)).toBe(true);
  });

  it('the friends test build sends even after an old "no"', () => {
    expect(analyticsAllowed(undefined, true)).toBe(true);
    expect(analyticsAllowed(false, true)).toBe(true);
  });

  it('is off outside staging (this test run is not a staging build)', () => {
    expect(ALWAYS_COLLECT).toBe(false);
  });

  it('only --mode staging turns it on, and check verifies all three builds', () => {
    const cfg = readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8');
    expect(cfg).toContain("__ALWAYS_COLLECT__: JSON.stringify(mode === 'staging')");
    const check: string = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts.check;
    expect(check).toContain('data-guard.mjs dist &&');
    expect(check).toContain('data-guard.mjs dist-web &&');
    expect(check).toContain('data-guard.mjs dist-staging --expect');
  });
});
