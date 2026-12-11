import { describe, it, vi } from 'vitest';

// a channel that ships no paid pack (the web build); the same holds for any pack a channel leaves out
vi.mock('../../src/content/paid-packs', () => ({ PAID_EARLY: [], PAID_LATE: [] }));

import { FIXTURES, openAndPlay } from './_save-compat';

describe('pack lab: all-pack saves open where the paid packs are not shipped', () => {
  for (const f of FIXTURES) it(f, { timeout: 120_000 }, () => openAndPlay(f));
});
