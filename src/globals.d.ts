/** App version from package.json, injected by Vite (see vite.config.ts). */
declare const __APP_VERSION__: string;
/** Release channel: 'web' for the public web alpha (vite build --mode web), else 'app'. Read it via platform/channel.ts. */
declare const __CHANNEL__: 'app' | 'web';
/** True only in the friends' test build (vite --mode staging): play data always on. Read it via platform/playtest-data.ts. */
declare const __ALWAYS_COLLECT__: boolean;
