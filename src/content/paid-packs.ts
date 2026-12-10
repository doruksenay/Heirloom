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
 * The public web build replaces this file with paid-packs.web.ts (vite.config.ts, mode 'web').
 */
export const PAID_EARLY: ContentPack[] = [famePack, bossPack, campusPack];
export const PAID_LATE: ContentPack[] = [lineagePack, propertyPack, carePack, homesteadPack, abroadPack, erasPack, crimePack];
