import type { ActivityDef, Ctx, EventDef } from '../types';
import { wage, inYears } from './util';
import { rotate, rotateWith, type Pair } from './lines';
import { minigameActivities, minigameEvents } from './minigames';
import { because, locks, when } from '../locks';

// Adoption as a real way to start a family (playtest 3 §2.11: the only option was to read about it, and one life in
// seven ended the dynasty). An adopted child is a child in every way: an heir, a "parent" goal, a family-tree entry.

/** Oldest age at which the agency still places a child with you. */
export const ADOPT_MAX_AGE = 55;

const adoptedCount = (c: Ctx) => Object.keys(c.p.flags).filter((f) => f.startsWith('adopted:')).length;

/**
 * V2.1 task 8 (Doruk 2026-12-17 §8: heirless dynasties of the long-term jobless rose from 12% to 29%). Adoption asked for
 * the fee in cash, so a household in debt could never adopt: in the V2.1 base sim 16% of jobless lives adopted against
 * ~40% of working ones. An older child is placed through the state: the agency charges what the household can pay, up
 * to the fee, never into debt; a baby (a private agency) still needs the whole fee in the bank.
 */
export const ADOPT_FEE_BABY = 6000;
export const ADOPT_FEE_OLDER = 2500;
/** A household in debt: the agency's yes is this much less likely (0.85 → 0.70). */
export const ADOPT_DEBT_ODDS = 0.15;
export function adoptFee(c: Ctx, older: boolean): number {
  return older ? Math.min(wage(c, ADOPT_FEE_OLDER), Math.max(0, c.p.money)) : wage(c, ADOPT_FEE_BABY);
}
/** The adoption question's choice: a baby with the fee in the bank, otherwise an older child (always open to canAdopt). */
export const adoptsOlder = (c: Ctx) => c.p.money < wage(c, ADOPT_FEE_BABY);

/** Whether the agency would see the player now: an adult, free, without a crowd of small children already. */
export function canAdopt(c: Ctx): boolean {
  if (c.age < 25 || c.age > ADOPT_MAX_AGE || c.p.jailYears > 0) return false;
  if (adoptedCount(c) >= 2) return false;
  const last = c.p.flags.adopt_try;
  if (last !== undefined && c.s.year - last < 2) return false;
  return c.h.relatives('child').filter((k) => c.h.ageOf(k.person) < 18).length < 3;
}

/**
 * Brings an adopted child home: a baby (age 0) or an older child (5–11). One `chance` call for the agency's
 * answer, then newPerson and one `int` for an older child's age; the same calls in both languages.
 * Returns the log line.
 */
export function adoptChild(c: Ctx, older: boolean): string {
  const fee = adoptFee(c, older);
  c.h.flag('adopt_try');
  // V2.1 task 8: a household in debt is looked at harder in the home study (ADOPT_DEBT_ODDS), never turned away for it
  const odds = (c.p.criminalRecord > 0 ? 0.35 : 0.85) + (c.h.partner() ? 0.05 : 0) - (c.p.money < 0 ? ADOPT_DEBT_ODDS : 0);
  if (!c.rng.chance(odds)) {
    const kept = Math.round(fee / 4);
    c.h.money(-kept);
    // playtest round 6 (#43): the part of the fee that is not returned was taken without a word
    const cost = kept > 0 ? c.t(` The application cost you ${c.h.fmt(kept)}.`, ` Başvuru masrafı olarak ${c.h.fmt(kept)} ödedin.`) : '';
    c.h.stat('happiness', -5);
    const no = c.p.criminalRecord > 0
      ? c.t('The agency read your file twice, the criminal record part three times. Then it said no.', 'Kurum dosyanı iki kez okudu, sabıka kaydını üç kez. Sonra hayır dedi.')
      : c.t(
          'After eight months of interviews and home visits, the agency said no. The letter was very polite, which made it worse.',
          'Sekiz ay süren görüşmelerin ve ev ziyaretlerinin ardından kurum hayır dedi. Mektup çok kibardı; bu da işi daha da zorlaştırdı.',
        );
    return no + cost;
  }
  const age = older ? c.rng.int(5, 11) : 0;
  const kid = c.h.newPerson({ age, lastName: c.p.lastName });
  const partner = c.h.partner();
  if (partner) kid.coParentId = partner.person.id;
  c.h.addRelation(kid, 'child', older ? 70 : 90);
  c.h.flag(`adopted:${kid.id}`);
  c.h.money(-fee);
  c.h.stat('happiness', 12);
  c.h.achieve('parent');
  const n = kid.firstName;
  const f = kid.gender === 'female';
  const he = f ? 'She' : 'He';
  if (older) return rotateWith(c, 'adopt.older', ADOPT_OLDER, { n, age, he }, c.s.year);
  // the last line has the family at the door: only for a player who has one (no rng call either way)
  const family = c.h.relatives(['mother', 'father', 'sibling', 'spouse', 'partner', 'grandparent', 'aunt', 'child']).some((r) => r.person.id !== kid.id);
  return rotateWith(c, 'adopt.baby', family ? ADOPT_BABY : ADOPT_BABY.slice(0, -1), { n }, c.s.year);
}

/** An older child comes home (rotated per family, no RNG call). */
const ADOPT_OLDER: ((a: { n: string; age: number; he: string }) => Pair)[] = [
  ({ n, age, he }) => [`${n} (${age}) arrived with a backpack and a list of rules for you. ${he} let you read one bedtime story. Then another.`, `${n} (${age}) sırtında bir çanta ve senin için yazılmış bir kurallar listesiyle geldi. Yatmadan önce bir masal okumana izin verdi. Sonra bir tane daha.`],
  ({ n, age, he }) => [`${n} (${age}) walked through every room without a word, then asked which one was ${he === 'She' ? 'hers' : 'his'}. You said "this one". ${he} closed the door and came out an hour later, smiling.`, `${n} (${age}) tek kelime etmeden bütün odaları dolaştı, sonra hangisinin kendisinin olduğunu sordu. "Bu" dedin. Kapıyı kapattı ve bir saat sonra gülümseyerek çıktı.`],
  ({ n, age }) => [`${n} (${age}) came home with a shoebox of treasures and would not let anyone see inside. On the third night you were shown one marble.`, `${n} (${age}) eve bir ayakkabı kutusu dolusu hazineyle geldi ve kimseye içini göstermedi. Üçüncü gece sana bir bilye gösterildi.`],
  ({ n, age, he }) => [`${n} (${age}) ate two plates of dinner in silence and then asked if there would be dinner tomorrow too. You said yes, every day. ${he} nodded, very seriously.`, `${n} (${age}) iki tabak yemeği sessizce yedi, sonra yarın da yemek olacak mı diye sordu. Evet, her gün dedin. Çok ciddi bir şekilde başını salladı.`],
  ({ n, age }) => [`${n} (${age}) called you by your first name for a month. Then one morning, half asleep, the word changed. Neither of you mentioned it.`, `${n} (${age}) bir ay boyunca sana adınla seslendi. Sonra bir sabah, yarı uykulu, kelime değişti. İkiniz de bundan söz etmediniz.`],
];

/** A baby comes home. The last line needs a family (adoptChild). */
const ADOPT_BABY: ((a: { n: string }) => Pair)[] = [
  ({ n }) => [`After eight months of paperwork, the phone finally rang. ${n} came home wrapped in a yellow blanket, and the family grew by one.`, `Sekiz ay süren evrak işinin ardından telefon sonunda çaldı. ${n} sarı bir battaniyeye sarılı hâlde eve geldi; aile bir kişi büyüdü.`],
  ({ n }) => [`The call came on an ordinary Tuesday. By Friday ${n} was asleep in the cot you had built twice, and the house was a different house.`, `Telefon sıradan bir salı günü geldi. Cuma günü ${n}, iki kez kurduğun beşikte uyuyordu ve ev artık başka bir evdi.`],
  ({ n }) => [`${n} grabbed your finger at the agency and would not let go. The social worker said that settled it.`, `${n} kurumda parmağını yakaladı ve bırakmadı. Sosyal hizmet uzmanı, meselenin böylece çözüldüğünü söyledi.`],
  ({ n }) => [`A long drive home with ${n} in the back seat, and you checked the mirror every ten seconds. The whole family was waiting at the door.`, `${n} arka koltukta, eve uzun bir yolculuk; her on saniyede bir aynaya baktın. Bütün aile kapıda bekliyordu.`],
];

/** Taking the leaflets home without deciding. */
const ADOPT_LATER: Pair[] = [
  ['You took the leaflets home. They are on the fridge, under a magnet.', 'Broşürleri eve götürdün. Buzdolabının kapağında, bir magnetin altında duruyorlar.'],
  ['You said you needed to think. You thought about it all the way home, and for weeks after.', 'Düşünmen gerektiğini söyledin. Eve kadar düşündün; haftalarca da düşünmeye devam ettin.'],
  ['Not yet. The social worker said the door stays open. You believed her.', 'Daha değil. Sosyal hizmet uzmanı kapının açık kaldığını söyledi. Ona inandın.'],
  ['You filed the forms in a drawer marked "someday". It is not a drawer you forget.', 'Formları "bir gün" yazan bir çekmeceye koydun. Unutulacak bir çekmece değil.'],
];

/** 'big' when a child came home this year, 'bad' when the agency said no. */
export const adoptTone = (c: Ctx) => (Object.keys(c.p.flags).some((f) => f.startsWith('adopted:') && c.p.flags[f] === c.s.year) ? ('big' as const) : ('bad' as const));

export const adoptionEvents: EventDef[] = [
  {
    id: 'base.adopt',
    category: 'family',
    scheduled: true,
    title: (c) => c.t('The adoption agency calls you in', 'Evlat edinme kurumu seni görüşmeye çağırdı'),
    text: (c) =>
      c.t(
        'A social worker with a thick folder and kind eyes asks what you can offer a child.',
        'Kalın bir dosyası ve sıcak bakışları olan bir sosyal hizmet uzmanı, bir çocuğa neler verebileceğini soruyor.',
      ),
    choices: [
      {
        id: 'baby',
        label: (c) => c.t('Adopt a baby', 'Bir bebek evlat edin'),
        badge: 'Costs more',
        requires: (c) => c.p.money >= wage(c, ADOPT_FEE_BABY),
        requiresLabel: 'Not enough money',
        resolve: (c) => adoptChild(c, false),
        tone: adoptTone,
      },
      {
        id: 'older',
        label: (c) => c.t('Adopt an older child', 'Daha büyük bir çocuğu evlat edin'),
        // V2.1 task 8: through the state, the fee as far as the savings go (adoptFee)
        resolve: (c) => adoptChild(c, true),
        tone: adoptTone,
      },
      {
        id: 'later',
        label: (c) => c.t('Not yet', 'Şimdilik değil'),
        resolve: (c) => {
          c.h.flag('adopt_try');
          return rotate(c, 'adopt.later', ADOPT_LATER, c.s.year);
        },
      },
    ],
  },
];

export const adoptionActivities: ActivityDef[] = [
  {
    id: 'adopt',
    label: (c) => c.t('Adopt a child', 'Evlat edin'),
    description: (c) => c.t('Give a child a home, and the family a future.', 'Bir çocuğa yuva, aileye bir gelecek ver.'),
    group: 'Family',
    minAge: 25,
    maxAge: ADOPT_MAX_AGE,
    available: canAdopt,
    lockReason: locks(
      when((c) => adoptedCount(c) >= 2, 'You have adopted two children', 'Zaten iki çocuk evlat edindin'),
      (c) => c.p.flags.adopt_try !== undefined && c.s.year - c.p.flags.adopt_try < 2 && inYears(c, 2 - (c.s.year - c.p.flags.adopt_try)),
      because('Three children at home already', 'Evde zaten üç çocuk var'),
    ),
    run: () => ({ event: 'base.adopt' }),
  },
];

// mini-games (quick quiz, haggling) ride along here so no shared hub has to change
adoptionEvents.push(...minigameEvents);
adoptionActivities.push(...minigameActivities);
