import type { ContentPack } from './types';

/**
 * Public web alpha (vite build --mode web): no paid pack content in the bundle. Their store cards stay as
 * "coming with the mobile version" teasers (ui/screens/WebPacks.tsx); scripts/web-guard.mjs checks the built files.
 */
export const PAID_EARLY: ContentPack[] = [];
export const PAID_LATE: ContentPack[] = [];
