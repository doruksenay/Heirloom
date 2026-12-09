import type { Gender } from '../../engine/types';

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
    traits: { hair: 'dark-brown wavy', eyes: 'almond', face: 'oval, strong straight brows', marks: [{ type: 'mole', location: 'beside the mouth corner', side: 'left' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'kofi-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 5,
    traits: { hair: 'black coily, flat-top', eyes: 'round', face: 'high cheekbones, broad nose, full lips', marks: [{ type: 'scar', location: 'outer end of the eyebrow', side: 'left', from: 'adult' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'elin-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 0,
    traits: { hair: 'strawberry-blonde, silver later', eyes: 'pale blue-grey', face: 'soft oval', marks: [{ type: 'freckles', location: 'nose and cheeks' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'mei-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 1,
    traits: { hair: 'straight black, blunt bangs', eyes: 'small monolid', face: 'wide round face, low flat nose, round glasses from adulthood', marks: [{ type: 'birthmark', location: 'cheek', side: 'right' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'lucia-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 2,
    traits: { hair: 'dark brown curly', eyes: 'brown', face: 'strong jaw, large nose with a bump, thick dark brows', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'ana-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 4,
    traits: { hair: 'brown curly, cropped grey later', eyes: 'heavy-lidded brown', face: 'full round face, wide nose, fuller figure', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'amara-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 5,
    traits: { hair: 'short natural coily', eyes: 'brown', face: 'thin bony face, very high cheekbones, long neck, uneven brows', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'jonas-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 0,
    traits: { hair: 'thin light-blond, receding, bald later', eyes: 'grey-blue', face: 'long bony face, large long nose, ears that stick out', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'can-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 1,
    traits: { hair: 'short dark brown, bald crown later', eyes: 'small deep-set brown', face: 'square wide face, heavy near-joined brows, mustache, stocky neck', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'mateo-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 4,
    traits: { hair: 'short tight black curls, grey and receding later', eyes: 'small dark', face: 'big round face, double chin, wide nose, goatee', marks: [{ type: 'scar', location: 'faint acne scars on the cheeks', from: 'adult' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'emre-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 2,
    traits: { hair: 'wavy dark brown, thinning early, bald later', eyes: 'brown', face: 'narrow face, crooked once-broken nose, uneven brows, stubble', marks: [{ type: 'birthmark', location: 'temple', side: 'left' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'thiago-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 3,
    traits: { hair: 'shaved / buzz cut', eyes: 'brown', face: 'long lean face, broad flat nose, long neck, patchy beard, wire glasses later', marks: [{ type: 'birthmark', location: 'vitiligo around the mouth and chin', from: 'adult' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'murat-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 2,
    traits: { hair: 'short curly brown, salt-and-pepper later', eyes: 'brown', face: 'tall and bony, long chin, long thin nose, rectangular glasses from his teens', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'zeynep-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 2,
    traits: { hair: 'thick wavy chestnut, white and headscarf when old', eyes: 'brown', face: 'wide square face, low hairline, small nose, thin lips, heavy-set', marks: [{ type: 'mole', location: 'chin' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'giulia-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'female',
    skin: 1,
    traits: { hair: 'short dark pixie cut, gray later', eyes: 'hazel', face: 'long face, strong prominent nose, slim', marks: [{ type: 'freckles', location: 'nose and cheeks' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'burak-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 1,
    traits: { hair: 'curly dark, balding when old', eyes: 'dark brown', face: 'round soft face, weak chin, small eyes, full beard as adult', marks: [] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'arjun-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 3,
    traits: { hair: 'thick black swept-up, gray then balding', eyes: 'dark brown', face: 'oval face, thick brows, prominent nose, slim long neck', marks: [{ type: 'freckles', location: 'cheeks (childhood and teens)' }] },
    stages: ALL,
    status: 'approved',
  },
  {
    id: 'hasan-001',
    styleVersion: 'heirloom-portrait-v1',
    gender: 'male',
    skin: 2,
    traits: { hair: 'short dark, receding early, bald when older', eyes: 'brown', face: 'stocky, broad square face, big hooked nose, thick mustache, round glasses when old', marks: [] },
    stages: ALL,
    status: 'approved',
  },
];

export const IDENTITY_BY_ID: Record<string, PortraitIdentity> = Object.fromEntries(PORTRAIT_IDENTITIES.map((i) => [i.id, i]));
