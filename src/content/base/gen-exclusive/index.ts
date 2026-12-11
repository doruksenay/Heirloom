import type { EventDef } from '../../types';
import { gen2Events } from './g2';
import { gen3Events } from './g3';
import { gen4Events } from './g4';
import { gen6Events } from './g6';
import { batch2Gen2Events } from './b2-g2';
import { batch2Gen3Events } from './b2-g3';
import { batch2Gen4Events } from './b2-g4';
import { batch2Gen6Events } from './b2-g6';

export { GX_MIN_GEN } from './kit';

/**
 * Generation-exclusive decisions (Doruk, 2026-12-11): decisions that a first generation can never see, each built on
 * what the family's history really holds. Pilot of 12 (g2–g6), batch 2 of 38 (b2-*, Gameplay Depth brief 4.2.3:
 * 2+:15, 3+:11, 4–5+:7, 6–9+:4, 10+:1). Batches 3–5 follow after review and measurement.
 */
export const generationEvents: EventDef[] = [
  ...gen2Events,
  ...gen3Events,
  ...gen4Events,
  ...gen6Events,
  ...batch2Gen2Events,
  ...batch2Gen3Events,
  ...batch2Gen4Events,
  ...batch2Gen6Events,
];

/**
 * Decision family of each pilot decision (for the experience-repeat measure, not game state): two events that ask
 * the same kind of question (money to a relative, whatever the relative) share a family, so a new id is not counted as
 * a new experience by itself.
 */
export const GX_DECISION_FAMILY: Record<string, string> = {
  'base.gx_trade_call': 'ancestral_career_switch',
  'base.gx_shared_debt': 'inherited_debt_with_kin',
  'base.gx_young_dream': 'early_death_own_years',
  'base.gx_elder_table': 'living_elder_authority',
  'base.gx_heirloom_crack': 'heirloom_damage_by_child',
  'base.gx_centenary': 'ancestor_commemoration',
  'base.gx_family_archive': 'family_archive_custody',
  'base.gx_archive_find': 'archive_revelation',
  'base.gx_fame_question': 'family_story_to_child',
  'base.gx_debt_returns': 'past_choice_consequence',
  'base.gx_museum_offer': 'heirloom_public_display',
  'base.gx_historian': 'public_record_of_ancestor',
  'base.gx_tenth_words': 'dynasty_identity',
  // batch 2
  'base.gx_old_street': 'ancestral_home_demolition',
  'base.gx_kin_lodger': 'kin_lodger_request',
  'base.gx_foundation_ask': 'ancestor_wealth_charity_ask',
  'base.gx_heir_fairness': 'heir_fairness_with_sibling',
  'base.gx_scholar_pressure': 'inherited_education_pressure',
  'base.gx_parents_marriage': 'parents_marriage_as_model',
  'base.gx_lone_wolf': 'ancestor_solitude_mirror',
  'base.gx_holiday_host': 'holiday_host_role',
  'base.gx_heirloom_use': 'heirloom_daily_use',
  'base.gx_parent_pace': 'reaction_to_parent_life_pace',
  'base.gx_local_legend': 'ancestor_local_fame_media',
  'base.gx_cradle_heirloom': 'heirloom_newborn_ritual',
  'base.gx_accident_fear': 'inherited_fear_after_accident',
  'base.gx_handover_age': 'own_handover_timing',
  'base.gx_keeper_room': 'heirloom_collection_care',
  'base.gx_bereaved_elder': 'grieving_elder_support',
  'base.gx_school_poster': 'ancestor_on_school_poster',
  'base.gx_red_pattern': 'family_debt_pattern',
  'base.gx_heirloom_wedding': 'heirloom_loan_to_kin',
  'base.gx_roots_invite': 'homeland_invitation',
  'base.gx_same_offer': 'repeat_ancestor_temptation',
  'base.gx_genealogy_claim': 'genealogy_claim',
  'base.gx_fortune_trend': 'family_fortune_trend',
  'base.gx_oldest_alive': 'outliving_ancestors',
  'base.gx_skipped_gen': 'skipped_generation_parent',
  'base.gx_deed_honoured': 'ancestor_good_deed_honoured',
  'base.gx_trade_line': 'trade_continuity_next_child',
  'base.gx_town_bench': 'public_name_memorial',
  'base.gx_family_years': 'dynasty_anniversary',
  'base.gx_heirloom_story': 'heirloom_story_reconstruction',
  'base.gx_place_identity': 'family_place_identity',
  'base.gx_next_holder': 'heirloom_next_holder',
  'base.gx_reunion': 'extended_family_reunion',
  'base.gx_lost_branch': 'lost_family_branch',
  'base.gx_ancestor_gallery': 'ancestor_gallery',
  'base.gx_name_scholarship': 'family_name_scholarship',
  'base.gx_time_capsule': 'message_to_future_generation',
  'base.gx_founder_journey': 'founder_origin_journey',
};
