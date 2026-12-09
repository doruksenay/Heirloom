import type { Appearance, Gender } from '../../engine/types';

/** The six portrait stages; they match Avatar's age stages (engine/portraits.ts ageStage). */
export type PortraitStage = 'baby' | 'child' | 'teen' | 'adult' | 'middle' | 'old';
export const PORTRAIT_STAGES: PortraitStage[] = ['baby', 'child', 'teen', 'adult', 'middle', 'old'];

/** A mark that sets a face apart; `side` is the person's own left or right (image right = their left). */
export interface DistinctiveMark {
  type: 'mole' | 'scar' | 'freckles' | 'dimple' | 'birthmark';
  location: string;
  side?: 'left' | 'right';
  /** The first stage that shows it (a scar from later life). */
  from?: PortraitStage;
}

/**
 * One painted person, drawn at every age (portrait review, 9 Dec 2026: the pool is made of identities, not
 * independent faces, so a character stays the same person from cradle to old age). The images are in
 * src/ui/portraits/img/<id>-<stage>.webp; `stages` lists the ones that exist. Production notes and prompts:
 * scripts/portraits/README.md.
 */
export interface PortraitIdentity {
  id: string;
  /** Bumped only if the whole look is redrawn; a save keeps pointing at the identity id. */
  styleVersion: 'heirloom-portrait-v1';
  gender: Gender;
  /** Index into Avatar's SKIN palette (0 fairest, 5 darkest), the same scale as Person.skin. */
  skin: number;
  /** Physical tags, for matching a stored Appearance and for later resolvers; the free-text traits stay the brief. */
  look: Appearance;
  traits: {
    hair: string;
    eyes: string;
    face: string;
    marks: DistinctiveMark[];
  };
  stages: PortraitStage[];
  status: 'pilot' | 'approved';
}

const ALL = PORTRAIT_STAGES;

export const PORTRAIT_IDENTITIES: PortraitIdentity[] = [
  {
    id: 'ayla-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 3,
    look: { face: 'oval', build: 'average', hairColor: 'brown', hairType: 'wavy', eyeColor: 'brown', freckles: false, mole: true },
    traits: { hair: 'dark-brown wavy', eyes: 'almond', face: 'oval, strong straight brows', marks: [{ type: 'mole', location: 'beside the mouth corner', side: 'left' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'kofi-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 5,
    look: { face: 'oval', build: 'average', hairColor: 'black', hairType: 'coily', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'black coily, flat-top', eyes: 'round', face: 'high cheekbones, broad nose, full lips', marks: [{ type: 'scar', location: 'outer end of the eyebrow', side: 'left', from: 'adult' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'elin-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 0,
    look: { face: 'oval', build: 'average', hairColor: 'red', hairType: 'wavy', eyeColor: 'blue', freckles: true, mole: false },
    traits: { hair: 'strawberry-blonde, silver later', eyes: 'pale blue-grey', face: 'soft oval', marks: [{ type: 'freckles', location: 'nose and cheeks' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'mei-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 1,
    look: { face: 'round', build: 'average', hairColor: 'black', hairType: 'straight', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'straight black, blunt bangs', eyes: 'small monolid', face: 'wide round face, low flat nose, round glasses from adulthood', marks: [{ type: 'birthmark', location: 'cheek', side: 'right' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'lucia-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 2,
    look: { face: 'square', build: 'average', hairColor: 'brown', hairType: 'curly', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'dark brown curly', eyes: 'brown', face: 'strong jaw, large nose with a bump, thick dark brows', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'ana-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 4,
    look: { face: 'round', build: 'heavy', hairColor: 'brown', hairType: 'curly', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'brown curly, cropped grey later', eyes: 'heavy-lidded brown', face: 'full round face, wide nose, fuller figure', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'amara-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 5,
    look: { face: 'long', build: 'slim', hairColor: 'black', hairType: 'coily', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'short natural coily', eyes: 'brown', face: 'thin bony face, very high cheekbones, long neck, uneven brows', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'jonas-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 0,
    look: { face: 'long', build: 'slim', hairColor: 'blond', hairType: 'straight', eyeColor: 'grey', freckles: false, mole: false },
    traits: { hair: 'thin light-blond, receding, bald later', eyes: 'grey-blue', face: 'long bony face, large long nose, ears that stick out', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'can-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 1,
    look: { face: 'square', build: 'heavy', hairColor: 'brown', hairType: 'straight', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'short dark brown, bald crown later', eyes: 'small deep-set brown', face: 'square wide face, heavy near-joined brows, mustache, stocky neck', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'mateo-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 4,
    look: { face: 'round', build: 'heavy', hairColor: 'black', hairType: 'curly', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'short tight black curls, grey and receding later', eyes: 'small dark', face: 'big round face, double chin, wide nose, goatee', marks: [{ type: 'scar', location: 'faint acne scars on the cheeks', from: 'adult' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'emre-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 2,
    look: { face: 'long', build: 'slim', hairColor: 'brown', hairType: 'wavy', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'wavy dark brown, thinning early, bald later', eyes: 'brown', face: 'narrow face, crooked once-broken nose, uneven brows, stubble', marks: [{ type: 'birthmark', location: 'temple', side: 'left' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'thiago-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 3,
    look: { face: 'long', build: 'slim', hairColor: 'black', hairType: 'curly', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'shaved / buzz cut', eyes: 'brown', face: 'long lean face, broad flat nose, long neck, patchy beard, wire glasses later', marks: [{ type: 'birthmark', location: 'vitiligo around the mouth and chin', from: 'adult' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'murat-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 2,
    look: { face: 'long', build: 'slim', hairColor: 'brown', hairType: 'curly', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'short curly brown, salt-and-pepper later', eyes: 'brown', face: 'tall and bony, long chin, long thin nose, rectangular glasses from his teens', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'zeynep-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 2,
    look: { face: 'square', build: 'heavy', hairColor: 'brown', hairType: 'wavy', eyeColor: 'brown', freckles: false, mole: true },
    traits: { hair: 'thick wavy chestnut, white and headscarf when old', eyes: 'brown', face: 'wide square face, low hairline, small nose, thin lips, heavy-set', marks: [{ type: 'mole', location: 'chin' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'giulia-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 1,
    look: { face: 'long', build: 'slim', hairColor: 'brown', hairType: 'straight', eyeColor: 'hazel', freckles: true, mole: false },
    traits: { hair: 'short dark pixie cut, gray later', eyes: 'hazel', face: 'long face, strong prominent nose, slim', marks: [{ type: 'freckles', location: 'nose and cheeks' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'burak-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 1,
    look: { face: 'round', build: 'heavy', hairColor: 'black', hairType: 'curly', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'curly dark, balding when old', eyes: 'dark brown', face: 'round soft face, weak chin, small eyes, full beard as adult', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'arjun-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 3,
    look: { face: 'oval', build: 'slim', hairColor: 'black', hairType: 'straight', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'thick black swept-up, gray then balding', eyes: 'dark brown', face: 'oval face, thick brows, prominent nose, slim long neck', marks: [{ type: 'freckles', location: 'cheeks (childhood and teens)' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'hasan-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 2,
    look: { face: 'square', build: 'heavy', hairColor: 'black', hairType: 'straight', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'short dark, receding early, bald when older', eyes: 'brown', face: 'stocky, broad square face, big hooked nose, thick mustache, round glasses when old', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'leyla-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 2,
    look: { face: 'long', build: 'average', hairColor: 'black', hairType: 'curly', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'big curly black, gray-streaked then short white curls', eyes: 'dark brown, heavy-lidded', face: 'long face, thick eyebrows, strong nose', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'hana-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 1,
    look: { face: 'square', build: 'heavy', hairColor: 'black', hairType: 'straight', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'black blunt bob with bangs, gray then white perm', eyes: 'small, dark', face: 'plump, square jaw, thick-rimmed glasses from adulthood', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'kenji-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 1,
    look: { face: 'long', build: 'slim', hairColor: 'black', hairType: 'straight', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'short black side part, gray then thin white', eyes: 'narrow, dark', face: 'long thin face, ears that stick out, thin build, round wire glasses from middle age', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'omar-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 3,
    look: { face: 'square', build: 'heavy', hairColor: 'black', hairType: 'curly', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'short curly black, gray then white', eyes: 'brown', face: 'big broad build, heavy brow, wide nose, full beard as adult, round glasses when old', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'priya-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 3,
    look: { face: 'round', build: 'average', hairColor: 'black', hairType: 'straight', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'long black single braid, gray then white', eyes: 'dark brown', face: 'round full face, thick joined brows, nose stud as adult', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'carmen-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 3,
    look: { face: 'square', build: 'heavy', hairColor: 'brown', hairType: 'curly', eyeColor: 'brown', freckles: false, mole: true },
    traits: { hair: 'short tight dark curls, gray then white', eyes: 'brown', face: 'wide face, strong jaw, heavy-set', marks: [{ type: 'mole', location: 'cheek', side: 'left' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'ingrid-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 0,
    look: { face: 'long', build: 'slim', hairColor: 'blond', hairType: 'straight', eyeColor: 'blue', freckles: true, mole: false },
    traits: { hair: 'straight white-blonde, ash then white short', eyes: 'pale blue', face: 'tall bony long face, long straight nose, thin lips', marks: [{ type: 'freckles', location: 'forehead, nose and cheeks (childhood and teens)' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'maeve-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 0,
    look: { face: 'round', build: 'heavy', hairColor: 'red', hairType: 'curly', eyeColor: 'hazel', freckles: true, mole: false },
    traits: { hair: 'curly copper-red, faded then white curls', eyes: 'green', face: 'round chubby face, small upturned nose, heavy-set', marks: [{ type: 'freckles', location: 'nose and cheeks' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'oskar-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 0,
    look: { face: 'round', build: 'heavy', hairColor: 'red', hairType: 'straight', eyeColor: 'blue', freckles: true, mole: false },
    traits: { hair: 'short ginger, receding then bald with white fringe', eyes: 'blue-grey', face: 'big round face, ginger beard as adult, round tortoiseshell glasses from adulthood, heavy-set', marks: [{ type: 'freckles', location: 'nose and cheeks (childhood and teens)' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'pavel-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 0,
    look: { face: 'long', build: 'slim', hairColor: 'brown', hairType: 'straight', eyeColor: 'grey', freckles: false, mole: false },
    traits: { hair: 'light brown buzz cut, gray then white stubble', eyes: 'grey', face: 'narrow bony face, big ears, long nose, thin', marks: [{ type: 'scar', location: 'upper lip', side: 'right', from: 'adult' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'aisha-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 4,
    look: { face: 'long', build: 'slim', hairColor: 'black', hairType: 'coily', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'covered by a headscarf as teen and adult; black puffs as a child', eyes: 'dark brown', face: 'long oval face, high forehead, narrow nose, slim', marks: [{ type: 'freckles', location: 'cheeks (childhood and teens)' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'nadia-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 4,
    look: { face: 'round', build: 'average', hairColor: 'black', hairType: 'wavy', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'short wavy black bob, gray-streaked then white', eyes: 'dark brown', face: 'round face, small gap between front teeth, rectangular glasses from her teens', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'ravi-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 4,
    look: { face: 'long', build: 'slim', hairColor: 'black', hairType: 'wavy', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'wavy black, receding early, bald with white fringe', eyes: 'dark brown', face: 'thin long face, thick mustache as adult, large square glasses from his teens, slim', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'luis-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 4,
    look: { face: 'round', build: 'heavy', hairColor: 'black', hairType: 'coily', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'shoulder-length locs, later tied back', eyes: 'warm brown', face: 'round full face, solid build, short trimmed beard', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'nia-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 5,
    look: { face: 'round', build: 'heavy', hairColor: 'black', hairType: 'coily', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'short natural afro (puffs as a child)', eyes: 'dark brown', face: 'round full face, wide nose, heavy-set', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'grace-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 5,
    look: { face: 'long', build: 'slim', hairColor: 'black', hairType: 'coily', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'long thin braids, later a low bun', eyes: 'dark brown', face: 'long narrow face, high cheekbones, slim', marks: [{ type: 'scar', location: 'eyebrow', side: 'left' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'tunde-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 5,
    look: { face: 'round', build: 'heavy', hairColor: 'black', hairType: 'coily', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'shaved bald (buzzed as a boy)', eyes: 'dark brown', face: 'big round face, heavy-set, thick neck, broad nose', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'samuel-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 5,
    look: { face: 'long', build: 'slim', hairColor: 'black', hairType: 'coily', eyeColor: 'brown', freckles: false, mole: false },
    traits: { hair: 'short cropped, receding later', eyes: 'dark brown', face: 'long narrow face, slim, prominent jaw, short beard, rectangular glasses (teen on)', marks: [] },
    stages: ALL,
    status: 'approved',
  },
];

export const IDENTITY_BY_ID: Record<string, PortraitIdentity> = Object.fromEntries(PORTRAIT_IDENTITIES.map((i) => [i.id, i]));
