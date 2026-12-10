import { beforeEach } from 'vitest';
import { breathe } from './_breathe';

// Back-to-back synchronous tests form one long block for vitest's worker (awaiting between tests is only microtasks),
// so a file of many slow tests can starve its RPC heartbeat even when no single test is long. One macrotask per test.
beforeEach(async () => {
  await breathe();
});
