/**
 * Long simulation tests run synchronously for a minute or more. vitest's worker answers its own RPC heartbeat only
 * between tasks, so a block that long ends in "[vitest-worker]: Timeout calling onTaskUpdate" (an unhandled error that
 * fails the run although every test passed). Awaiting this now and then inside the loop lets the worker breathe.
 */
export const breathe = (): Promise<void> => new Promise((r) => setImmediate(r));
