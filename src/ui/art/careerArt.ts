/**
 * Career art: one central map from a job id to its painted picture ("Soft Heritage", same pipeline as the heirlooms).
 *
 * Fallback order (Career Visual Expansion brief, 2026-12-10):
 *   1. the job's own picture        ui/art/careers/<jobId>.webp
 *   2. its sub-family's picture     ui/art/career-families/<subfamily>.webp (only a few jobs have one, e.g. combat sports)
 *   3. its family's picture         ui/art/career-families/<family>.webp
 *   4. the generic career picture   ui/art/career-families/generic.webp, else the SVG briefcase (CareerArt.tsx)
 * A job with no file simply falls through, so pictures can be added one batch at a time with no code change.
 * This file never touches job ids or career mechanics; it only reads ids.
 */
const OWN = import.meta.glob('./careers/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const FAM = import.meta.glob('./career-families/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const byName = (files: Record<string, string>, dir: string) => {
  const out: Record<string, string> = {};
  for (const [path, url] of Object.entries(files)) out[path.slice(dir.length, -'.webp'.length)] = url;
  return out;
};
const OWN_PIC = byName(OWN, './careers/');
const FAM_PIC = byName(FAM, './career-families/');

export type CareerFamily =
  | 'health' // Sağlık
  | 'public' // Kamu ve hukuk
  | 'education' // Eğitim
  | 'tech' // Teknoloji
  | 'build' // İnşaat ve sanayi
  | 'office' // Büro ve finans
  | 'safety' // Güvenlik ve üniforma
  | 'sport' // Spor
  | 'arts' // Sanat
  | 'media' // Medya ve yazı
  | 'food' // Gastronomi
  | 'craft' // Zanaat
  | 'land' // Tarım, doğa ve hayvan
  | 'transport' // Ulaşım
  | 'service'; // Hizmet ve ticaret

/** Every job id in the game (base + Campus) belongs to exactly one family. tests/career-art.test.ts keeps this complete. */
export const JOB_FAMILY: Record<string, CareerFamily> = {
  // Sağlık
  doctor: 'health', surgeon: 'health', dentist: 'health', vet: 'health', nurse: 'health', midwife: 'health',
  paramedic: 'health', pharmacist: 'health', lab_tech: 'health', physio: 'health', psychologist: 'health', caregiver: 'health',
  // Kamu ve hukuk
  lawyer: 'public', judge: 'public', civil_servant: 'public', politician: 'public', diplomat: 'public', muhtar: 'public',
  social_worker: 'public', imam: 'public',
  // Eğitim
  teacher: 'education', preschool: 'education', tutor: 'education', babysitter: 'education', academic: 'education', librarian: 'education',
  // Teknoloji
  engineer: 'tech', game_dev: 'tech', data_scientist: 'tech', it_support: 'tech', research: 'tech',
  // İnşaat ve sanayi
  architect: 'build', civil_engineer: 'build', construction: 'build', electrician: 'build', plumber: 'build', carpenter: 'build',
  welder: 'build', house_painter: 'build', miner: 'build', factory: 'build', warehouse: 'build',
  // Büro ve finans
  accountant: 'office', banker: 'office', bank_teller: 'office', secretary: 'office', hr: 'office', marketing: 'office',
  call_center: 'office', sales: 'office', realtor: 'office',
  // Güvenlik ve üniforma
  police: 'safety', soldier: 'safety', officer: 'safety', firefighter: 'safety', security: 'safety', prison_officer: 'safety',
  bekci: 'safety', lifeguard: 'safety',
  // Spor
  athlete: 'sport', coach: 'sport', boxer: 'sport', kickboxer: 'sport', mma_fighter: 'sport', fight_coach: 'sport', trainer: 'sport',
  // Sanat
  artist: 'arts', musician: 'arts', photographer: 'arts', designer: 'arts', curator: 'arts', cinema_usher: 'arts',
  // Medya ve yazı
  journalist: 'media', writer: 'media', translator: 'media', newspaper: 'media',
  // Gastronomi
  chef: 'food', baker: 'food', butcher: 'food', waiter: 'food', barista: 'food', cayci: 'food', simitci: 'food', doner: 'food',
  fast_food: 'food',
  // Zanaat
  tailor: 'craft', jeweler: 'craft', hairdresser: 'craft', mechanic: 'craft', florist: 'craft',
  // Tarım, doğa ve hayvan
  farmer: 'land', shepherd: 'land', beekeeper: 'land', gardener: 'land', fisher: 'land', ranger: 'land', zookeeper: 'land',
  dog_walker: 'land',
  // Ulaşım
  taxi: 'transport', dolmus: 'transport', bus_driver: 'transport', trucker: 'transport', courier: 'transport', pilot: 'transport',
  cabin_crew: 'transport', atc: 'transport', sailor: 'transport', driving_instructor: 'transport', postal: 'transport',
  car_wash: 'transport',
  // Hizmet ve ticaret
  retail: 'service', cashier: 'service', shop_helper: 'service', pazarci: 'service', cleaner: 'service', kapici: 'service',
  hotel: 'service', seasonal_hotel: 'service', tour_guide: 'service',
};

/**
 * A narrower group inside a family, for jobs that share a look the family picture would not give them
 * (Doruk 2026-12-10: boxing, kickboxing and MMA share a combat-sports picture before the sport family's).
 */
export const JOB_SUBFAMILY: Record<string, string> = {
  boxer: 'combat', kickboxer: 'combat', mma_fighter: 'combat', fight_coach: 'combat',
};

/**
 * Semantic re-mapping without new art (Doruk 2026-12-11): a job whose family picture says the wrong thing borrows the
 * picture that does say it: another job's own picture or another family's. Checked by name in tests/career-art.test.ts.
 */
export const JOB_PICTURE_ALIAS: Record<string, string> = {
  atc: 'pilot', // air traffic control: aviation cap, not the road wheel of the transport family
  cabin_crew: 'pilot',
  civil_engineer: 'architect', // blueprints over a hard hat
  officer: 'soldier', // army officer
  prison_officer: 'police', // badge and handcuffs, not the night watch cap
  zookeeper: 'vet', // animal care, not a vegetable basket
  dog_walker: 'vet',
  simitci: 'baker', // bread, not a chef's toque
  florist: 'land', // basket and watering can, not a toolbox
  pazarci: 'land', // market stall vegetables, not a paper bread bag
  imam: 'education', // books, not the scales of justice
  tour_guide: 'education', // the globe, not a hotel bell
  cleaner: 'generic', // a worker's lunch box, not a hotel bell
};

export type CareerPicture = { url: string; source: 'own' | 'alias' | 'subfamily' | 'family' | 'generic' };

/** The picture for a job: own -> alias -> sub-family -> family -> generic; undefined means "draw the SVG briefcase". */
export function careerPicture(jobId: string | null | undefined): CareerPicture | undefined {
  if (!jobId) return undefined;
  const own = OWN_PIC[jobId];
  if (own) return { url: own, source: 'own' };
  const alias = JOB_PICTURE_ALIAS[jobId];
  const aliased = alias && (OWN_PIC[alias] ?? FAM_PIC[alias]);
  if (aliased) return { url: aliased, source: 'alias' };
  const sub = JOB_SUBFAMILY[jobId];
  if (sub && FAM_PIC[sub]) return { url: FAM_PIC[sub], source: 'subfamily' };
  const fam = JOB_FAMILY[jobId];
  if (fam && FAM_PIC[fam]) return { url: FAM_PIC[fam], source: 'family' };
  if (FAM_PIC.generic) return { url: FAM_PIC.generic, source: 'generic' };
  return undefined;
}
