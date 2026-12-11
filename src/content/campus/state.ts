// The Campus state lives in the shared layer (content/shared/campus-state.ts) because the free game reads the major
// (base/events-scheduled.ts). Re-exported here so the pack's own files keep their imports.
export * from '../shared/campus-state';
