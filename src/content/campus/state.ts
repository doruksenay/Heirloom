import type { Ctx } from '../types';
import { when } from '../locks';
import { atUni, free } from '../shared/campus-state';
import { hasKids, livesWith } from '../base/events-flavour';
import { currentTier } from '../../engine/home';

// The Campus state lives in the shared layer (content/shared/campus-state.ts) because the free game reads the major
// (base/events-scheduled.ts). Re-exported here so the pack's own files keep their imports.
export * from '../shared/campus-state';

const DORM_LATEST = 27;
/** A young student on their own: no spouse, no partner at home, no children, no home they own. */
export const soloStudent = (c: Ctx) =>
  atUni(c) && free(c) && c.age <= DORM_LATEST && !c.p.home.owned && !hasKids(c) && !c.h.relatives('spouse').length && !c.h.relatives('partner').some((r) => livesWith(c, r.person.id));
/**
 * Could really live in a dorm: a student on their own who rents no place of their own. The game keeps a student's address
 * at the family home during term, so that counts too, unless they chose a flat or relatives (tr.yurt: uni_no_dorm).
 */
export const inDorm = (c: Ctx) => soloStudent(c) && (currentTier(c.p) === 'room' || currentTier(c.p) === 'parents') && !c.h.has('uni_no_dorm');

// why a campus activity is locked (content/locks.ts), and whether campus life is still ahead: past 30 or with a degree
// in hand the Campus tab was ten locked rows for the rest of the life (playtest round 5, #13). Enrolling brings it back.
const CAMPUS_LATEST = 30;
export const campusAhead = (c: Ctx) => atUni(c) || (c.p.education !== 'university' && c.age <= CAMPUS_LATEST);
export const needUni = when((c) => !atUni(c), 'You need to be at university', 'Üniversitede olman gerekir');
