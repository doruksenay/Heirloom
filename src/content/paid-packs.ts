import type { ContentPack } from './types';
import { famePack } from './fame';
import { bossPack } from './boss';
import { campusPack } from './campus';
import { lineagePack } from './lineage';
import { propertyPack } from './property';
import { carePack } from './care';
import { erasPack } from './eras';
import { homesteadPack } from './homestead';
import { abroadPack } from './abroad';
import { crimePack } from './crime';

/**
 * The ten paid packs, in their place in PACKS (registry.ts): EARLY right after base, LATE after the free culture
 * packs (order matters: packs earlier in the list get first pick of scheduled life-stage slots).
 * Tests and the dev server use this list as written. Channel builds (app, web, staging, lab) are served a generated list
 * of the packs that channel ships instead (src/content/pack-status.ts, vite.config.ts packChannel); keep both in the same order.
 */
export const PAID_EARLY: ContentPack[] = [famePack, bossPack, campusPack];
export const PAID_LATE: ContentPack[] = [lineagePack, propertyPack, carePack, homesteadPack, abroadPack, erasPack, crimePack];
