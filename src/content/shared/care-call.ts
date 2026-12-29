import type { Ctx } from '../types';
import type { Pair } from '../base/lines';

// The Care pack's part of "Call your parents" (playtest round 6, #47: the Family tab listed the same call twice).

/** The pack's youngest caller, as its own activity had it. */
const CARE_CALL_AGE = 16;
/** What the pack adds to the call: its own activity's numbers, on top of the base game's. */
export const CARE_CALL_GAIN = { happiness: 2, closeness: 2 };

/** The Care pack is on and the player is old enough for its calls. */
export const careCall = (c: Ctx): boolean => c.age >= CARE_CALL_AGE && c.s.enabledPacks.includes('care') && packLines.length > 0;

/** The pack's own lines, handed in by content/care when it is in the build: the public web build must not carry paid text. */
let packLines: Pair[] = [];
export const setCareCallLines = (lines: Pair[]): void => void (packLines = lines);
export const careCallLines = (): Pair[] => packLines;
