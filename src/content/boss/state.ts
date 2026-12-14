// The Boss company state lives in the shared layer (content/shared/boss-state.ts) because free code reads it too
// (engine/goals.ts, the Crime pack). Re-exported here so the pack's own files keep their imports.
export * from '../shared/boss-state';
