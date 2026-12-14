import { describe, it } from 'vitest';
import { FIXTURES, openAndPlay } from './_save-compat';

describe('pack lab: all-pack saves open with every pack registered', () => {
  for (const f of FIXTURES) it(f, { timeout: 120_000 }, () => openAndPlay(f));
});
