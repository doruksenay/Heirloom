import type { Ctx } from '../types';
import { when } from '../locks';
import { atUni } from '../shared/campus-state';

// The Campus state lives in the shared layer (content/shared/campus-state.ts) because the free game reads the major
// (base/events-scheduled.ts). Re-exported here so the pack's own files keep their imports.
export * from '../shared/campus-state';

// why a campus activity is locked (content/locks.ts), and whether campus life is still ahead: past 30 or with a degree
// in hand the Campus tab was ten locked rows for the rest of the life (playtest round 5, #13). Enrolling brings it back.
const CAMPUS_LATEST = 30;
export const campusAhead = (c: Ctx) => atUni(c) || (c.p.education !== 'university' && c.age <= CAMPUS_LATEST);
export const needUni = when((c) => !atUni(c), 'You need to be at university', 'Üniversitede olman gerekir');
