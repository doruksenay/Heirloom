import type { EventDef } from '../../types';
import { gen2Events } from './g2';
import { gen3Events } from './g3';
import { gen4Events } from './g4';
import { gen6Events } from './g6';

export { GX_MIN_GEN } from './kit';

/**
 * Generation-exclusive decisions, pilot batch (Doruk, 2026-12-11): 12 decisions that a first generation can never see,
 * each built on what the family's history really holds. Batches 2–5 (38, 50, 100, 100) follow after review.
 */
export const generationEvents: EventDef[] = [...gen2Events, ...gen3Events, ...gen4Events, ...gen6Events];

/**
 * Decision family of each pilot decision (for the experience-repeat measure, not game state): two events that ask
 * the same kind of question (money to a relative, whatever the relative) share a family, so a new id is not counted as
 * a new experience by itself.
 */
export const GX_DECISION_FAMILY: Record<string, string> = {
  'base.gx_trade_call': 'ancestral_career_switch',
  'base.gx_shared_debt': 'inherited_debt_with_kin',
  'base.gx_young_dream': 'finish_unfinished_dream',
  'base.gx_elder_table': 'living_elder_authority',
  'base.gx_heirloom_crack': 'heirloom_damage_by_child',
  'base.gx_centenary': 'ancestor_commemoration',
  'base.gx_family_archive': 'family_archive_custody',
  'base.gx_archive_find': 'archive_revelation',
  'base.gx_fame_question': 'family_story_to_child',
  'base.gx_debt_returns': 'past_choice_consequence',
  'base.gx_museum_offer': 'heirloom_sell_or_lend',
  'base.gx_historian': 'public_record_of_ancestor',
  'base.gx_tenth_words': 'dynasty_identity',
};
