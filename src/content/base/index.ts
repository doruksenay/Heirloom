import { fitnessActivities, fitnessEvents, fitnessOnYear, fitnessPanel } from './fitness';
import { estateNetWorth, estateOnInherit, estateTiles } from './estate';
import { sideLosingDue } from './side-business';
import type { ContentPack, EventDef } from '../types';
import { youngEvents } from './events-young';
import { adultEvents } from './events-adult';
import { scheduledEvents } from './events-scheduled';
import { householdAfterInherit, householdAsk, householdHeir, householdSchedule } from './households';
import { householdClaims, householdsOnInherit } from '../../engine/households';
import { householdMeet } from './family-meet';
import { bridgeSchedule, familyShopTerms } from './family-shop-bridge';
import { partnershipCall, partnershipOffer, partnershipOut, partnershipSchedule } from './partnership';
import { partnershipDebts, partnershipWorth, partnershipsOnInherit } from '../../engine/partnership';
import { householdMemory, memorySchedule } from './family-memory';
import { legalSchedule } from './street-legal';
import { moreEvents } from './events-more';
import { baseActivities } from './activities';
import { midlifeEvents } from './events-midlife';
import { elderEvents } from './events-elder';
import { elderActivities } from './activities-elder';
import { childEvents } from './events-child';
import { teenEvents } from './events-teen';
import { careerEvents } from './events-careers';
import { careerActivities, careerOnYear } from './activities-careers';
import { careerProfileActivities, careerShopWorth } from './career-profiles';
import { shopForkActivity, shopOwnerActivities, shopOwnerEvents, shopSchedule } from './shop-owner';
import { petEvents } from './events-pets';
import { heirloomEvents } from './events-heirloom';
import { heirloomMomentEvents } from './events-heirloom-moments';
import { morePetEvents } from './events-pets-more';
import { homeActivities, homeOnInherit, homeOnYear, homeTiles } from './activities-home';
import { griefEvents } from './events-grief';
import { adoptionActivities, adoptionEvents } from './adoption';
import { youngMoreActivities, youngMoreEvents, youngMoreOnYear } from './events-young-more';
import { adultMoreActivities, adultMoreEvents, adultMoreOnYear } from './events-adult-more';
import { streetActivities, streetEvents, streetNetWorth, streetOnYear, streetTiles } from './street';
import { abroadActivities, abroadEvents, abroadOnYear } from './abroad';
import { kidMilestoneEvents, kidMilestonesOnYear } from './kid-milestones';
import { earlyR8Events } from './events-early-r8';
import { ancestorEvents } from './events-ancestors';
import { legendEvents } from './events-legend';
import { kidWaveEvents } from './events-w-kid';
import { serviceWaveEvents } from './events-w-service';
import { moralWaveEvents } from './events-w-moral';
import { bodyWaveEvents } from './events-w-body';
import { loveWaveEvents } from './events-w-love';
import { echoWaveEvents } from './events-w-echo';
import { progressBeatEvents } from './progress-beats';
import { echoEvents } from './events-echoes';
import { fixedWeight } from './quick-event';
import { expansionEvents } from './events-expansion';
import { growingEvents } from './events-growing';
import { softwareDecisions, softwareReviewDue } from './software-decisions';
import { softwareActivities, softwareAfterInherit, softwareEvents, softwareLate, softwareOnInherit, softwareOnYear, softwarePanel, softwareSchedule, startupPanel, swDebts, swInKind, swNetWorthOf } from './software';
import { jobEvents } from './events-jobs';
import { lifeEvents } from './events-life';
import { lifestageEvents } from './events-lifestage';
import { loveNightActivities, loveNightEvents } from './love-nightlife';
import { fightOnInherit, fightPanel, fightRibbons, fightSchedule } from './fight';
import { carOnInherit, carSchedule } from './street-cars';
import { garagePanel, garageSchedule } from './garage';
import { generationEvents } from './gen-exclusive';
import { homeLivingEvents } from './home-living';
import { siblingBusinessOnYear, siblingBusinessRequest, siblingBusinessSchedule, siblingRepayment } from './sibling-business';
import { familyLoanAfterInherit, familyLoanAsk, familyLoanClaims, familyLoanHeir, familyLoanOnInherit, familyLoanOnYear } from './family-loan';

/**
 * The five content waves (love, body, moral, service/travel, first twelve years) were tuned on their own; together they
 * add ~260 events to a pool that draws about one event a year, so they are scaled down to leave room for the older
 * and pack events (the packs' "every event fires" tests are the canary). Weight functions keep their shape.
 */
const WAVE_SCALE = 0.6;
const scaled = (evs: EventDef[]): EventDef[] =>
  evs.map((e) => {
    const w = e.weight;
    if (w === undefined) return e;
    return { ...e, weight: typeof w === 'number' ? w * WAVE_SCALE : (c) => w(c) * WAVE_SCALE };
  });

/**
 * Optional choices that spend real money show it (review 5 §3.7: a gap year at 18 quietly started adult life in
 * debt). Applied once here so the event files keep their shape. Choices that already carry a badge keep it.
 */
const COSTLY: Record<string, string[]> = {
  'base.ad_dream_trip': ['go'],
  'base.ad_trip': ['near', 'far'],
  'base.ad_birthday_40': ['party'],
  'base.ad_birthday_50': ['trip'],
  'base.ad_motorbike': ['rent'],
  'base.ad_instrument': ['lessons'],
  'base.ad_old_last_trip': ['go'],
  'base.ad_old_gk_car': ['buy', 'half'],
  'base.ad_old_care_home': ['home'],
  'base.ad_inherit_house': ['buyout'],
  'base.ad_disaster_volunteer': ['donate'],
  'base.ad_pension_plan': ['start'],
  'base.ad_scan_wait': ['private'],
  'base.ad_second_opinion': ['second'],
  'base.ad_gym_injury': ['massage'],
  'base.car_road_trip': ['coast', 'mountains'],
  'base.hlf_camera': ['buy'],
  'base.hlf_kilim': ['buy'],
  'base.hlf_antique': ['buy'],
};
export function markCostly(events: EventDef[], costly: Record<string, string[]>): void {
  for (const e of events) for (const ch of e.choices ?? []) if (costly[e.id]?.includes(ch.id) && !ch.badge) ch.badge = 'Costs more';
}

export const basePack: ContentPack = {
  id: 'base',
  title: 'Heirloom',
  description: 'The base game.',
  rating: 'all',
  entitlement: null,
  events: [
    ...youngEvents,
    ...childEvents,
    ...teenEvents,
    ...adultEvents,
    siblingBusinessRequest, siblingRepayment,
    // family-loan pilot (scheduled only: the optional start and the heir's summary)
    familyLoanAsk, familyLoanHeir,
    // living NPC households (scheduled only: a household's request for help and the heir's old matter)
    householdAsk, householdHeir, householdMemory, householdMeet,
    // a shop shared with an old family friend's child (scheduled only: the offer, a capital call, the friend leaving)
    partnershipOffer, partnershipCall, partnershipOut,
    // the written terms of a memory meeting as the shop's real offer (lab, off by default)
    familyShopTerms,
    ...moreEvents,
    ...midlifeEvents,
    ...elderEvents,
    ...careerEvents,
    ...petEvents,
    ...morePetEvents,
    ...heirloomEvents,
    ...heirloomMomentEvents,
    ...scheduledEvents,
    ...griefEvents,
    ...adoptionEvents,
    ...youngMoreEvents,
    ...adultMoreEvents,
    ...streetEvents,
    ...abroadEvents,
    ...kidMilestoneEvents,
    ...earlyR8Events,
    ...ancestorEvents,
    ...legendEvents,
    ...scaled(kidWaveEvents),
    ...scaled(serviceWaveEvents),
    ...scaled(moralWaveEvents),
    ...scaled(bodyWaveEvents),
    ...scaled(loveWaveEvents),
    ...echoWaveEvents,
    ...progressBeatEvents,
    ...fitnessEvents,
    // round 12: the base events written on feat/heirloom-catalog that never reached this branch
    ...echoEvents,
    ...fixedWeight(expansionEvents, 20),
    ...fixedWeight(growingEvents, 20),
    ...jobEvents,
    ...softwareDecisions,
    // software engineer pilot: interview, offer, the big project, the small business, the heir (software.ts)
    ...softwareEvents,
    ...fixedWeight(lifeEvents, 20),
    ...fixedWeight(lifestageEvents, 20),
    ...loveNightEvents,
    // generation-exclusive decisions (gen 2+ only, from the family's real history)
    ...generationEvents,
    // living homes pilot: the renovation decision (opened by the activity only)
    ...homeLivingEvents,
    // shopkeeping round 2: the career fork, the gap in the till, running the shop, the old shop (shop-owner.ts)
    ...shopOwnerEvents,
  ],
  // the fitness activities sit right after the gym (Mind & Body list order)
  activities: [...baseActivities.flatMap((a) => (a.id === 'gym' ? [a, ...fitnessActivities] : [a])), ...elderActivities, ...careerActivities, ...careerProfileActivities, shopForkActivity, ...shopOwnerActivities, ...homeActivities, ...adoptionActivities, ...youngMoreActivities, ...adultMoreActivities, ...streetActivities, ...abroadActivities, ...loveNightActivities, ...softwareActivities],
  // shopkeeping round 2: the business's books run here, before the household budget (shop-owner.ts shopSchedule)
  schedule: (c, current) => shopSchedule(c, partnershipSchedule(c, bridgeSchedule(c, softwareSchedule(c, memorySchedule(c, householdSchedule(c, garageSchedule(c, carSchedule(c, fightSchedule(c, legalSchedule(c, current)))))))))),
  lateSchedule: (c) => softwareReviewDue(c) ?? softwareLate(c) ?? siblingBusinessSchedule(c, null) ?? sideLosingDue(c),
  panel: (s) => [fightPanel(s), fitnessPanel(s), garagePanel(s), softwarePanel(s), startupPanel(s)],
  ribbons: fightRibbons,
  onYear: (c) => {
    careerOnYear(c);
    homeOnYear(c);
    youngMoreOnYear(c);
    adultMoreOnYear(c);
    // the fitness year turns before the street systems: fightOnYear (in streetOnYear) books this year's training
    fitnessOnYear(c);
    streetOnYear(c);
    abroadOnYear(c);
    kidMilestonesOnYear(c);
    siblingBusinessOnYear(c);
    familyLoanOnYear(c);
    softwareOnYear(c);
  },
  onInherit: (prev, next, s) => {
    const lines = [homeOnInherit(prev, next, s), carOnInherit(prev, next, s), estateOnInherit(prev, next, s), fightOnInherit(prev, next, s), familyLoanOnInherit(prev, next, s), householdsOnInherit(prev, next, s), softwareOnInherit(prev, next, s), partnershipsOnInherit(prev, next, s)].filter((l): l is string => typeof l === 'string' && l.length > 0);
    return lines.length ? lines.join(' ') : undefined;
  },
  lifeTiles: (s) => [...homeTiles(s), ...streetTiles(s), ...estateTiles(s)],
  netWorth: (s) => streetNetWorth(s) + estateNetWorth(s) + familyLoanClaims(s) + householdClaims(s) + swNetWorthOf(s) + partnershipWorth(s) + careerShopWorth(s),
  // a family loan still owed to the player goes to the heir in kind, like the home (family-loan.ts, households.ts)
  // so does the family's share of a shop shared with another family, and a buyout still owed either way (partnership.ts)
  inKind: (s) => familyLoanClaims(s) + householdClaims(s) + swInKind(s) + Math.max(0, partnershipWorth(s)) + careerShopWorth(s),
  // econ v2 (engine/estate.ts): the software business's loans and a buy-out owed to a partner family go with the business
  inheritDebts: (s) => swDebts(s) + partnershipDebts(s),
  afterInherit: (s) => familyLoanAfterInherit(s) ?? householdAfterInherit(s) ?? softwareAfterInherit(s),
};

markCostly(basePack.events, COSTLY);
