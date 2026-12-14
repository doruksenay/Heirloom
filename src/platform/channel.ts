/**
 * Release channel, set at build time (vite.config.ts):
 *  - 'app': the phone apps and every other build (dev, staging, preview, tests). All packs are in the bundle.
 *  - 'web': the public web alpha (`npm run build:web`, play.beyond9.studio). Paid pack content is left out of the
 *    bundle, nothing is sold, no ads; the Store shows the packs as "coming with the mobile version".
 */
export const CHANNEL: 'app' | 'web' = __CHANNEL__;
export const WEB_PUBLIC = CHANNEL === 'web';

/**
 * Web alpha: an outside feedback form (Tally, Google Forms...) for longer reports, from VITE_FEEDBACK_URL at build
 * time (Cloudflare Pages → Settings → Environment variables). Empty: only the in-game feedback sheet.
 */
export const WEB_FEEDBACK_URL: string = (import.meta.env?.VITE_FEEDBACK_URL as string | undefined) ?? '';

/** The free web alpha, linked from shared cards (family story card: ui/familyStoryShare.ts). */
export const WEB_ALPHA_URL = 'https://play.beyond9.studio';
