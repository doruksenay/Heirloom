/**
 * Release channel, set at build time (vite.config.ts):
 *  - 'app': the phone apps and every other build (dev, staging, preview, tests). All packs are in the bundle.
 *  - 'web': the public web alpha (`npm run build:web`, play.beyond9.studio). Paid pack content is left out of the
 *    bundle, nothing is sold, no ads; the Store shows the packs as "coming with the mobile version".
 */
export const CHANNEL: 'app' | 'web' = __CHANNEL__;
export const WEB_PUBLIC = CHANNEL === 'web';
