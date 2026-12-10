/// <reference types="vitest" />
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// "preview" mode builds one self-contained HTML file (for sharing a playable test build).
// The normal build is what Capacitor wraps into the iOS / Android apps.
// "web" mode is the public web alpha (play.beyond9.studio): the paid packs are swapped out of the bundle
// (src/content/paid-packs.web.ts), the store is off and no ads show. scripts/web-guard.mjs checks the result.
export default defineConfig(({ mode }) => ({
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __CHANNEL__: JSON.stringify(mode === 'web' ? 'web' : 'app'),
    // friends' test link only (vite build --mode staging): anonymous play data is always on, with a notice instead of a
    // yes/no question (src/platform/playtest-data.ts). Every other build keeps the opt-in. scripts/data-guard.mjs checks it.
    __ALWAYS_COLLECT__: JSON.stringify(mode === 'staging'),
  },
  resolve: {
    alias:
      mode === 'web'
        ? [{ find: /^\.\/paid-packs$/, replacement: fileURLToPath(new URL('./src/content/paid-packs.web.ts', import.meta.url)) }]
        : [],
  },
  plugins: mode === 'preview' ? [preact(), viteSingleFile()] : mode === 'web' ? [preact(), webExtras()] : [preact()],
  build: {
    outDir: mode === 'preview' ? 'dist-preview' : 'dist',
    target: 'es2020',
  },
  test: {
    environment: 'node',
    // long simulation suites block a worker thread; separate processes keep vitest's RPC from timing out
    pool: 'forks',
    setupFiles: ['tests/_setup.ts'],
    testTimeout: 120_000,
  },
}));

/**
 * Web alpha only: copies web/ (Cloudflare _headers, the PWA manifest and icons) into the build and links the
 * manifest and touch icon from index.html, so "Add to Home Screen" works (and Safari keeps the saves of a Home
 * Screen web app). The phone apps never get these files.
 */
function webExtras(): Plugin {
  const dir = new URL('./web/', import.meta.url);
  return {
    name: 'heirloom-web-extras',
    generateBundle() {
      for (const fileName of readdirSync(dir)) this.emitFile({ type: 'asset', fileName, source: readFileSync(new URL(fileName, dir)) });
    },
    transformIndexHtml(html) {
      return html.replace(
        '</head>',
        `    <meta name="description" content="Live a life, raise a family and pass your heirlooms down the generations. Free web alpha, no sign-up." />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="apple-touch-icon" href="/icon-180.png" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="Heirloom" />
  </head>`,
      );
    },
  };
}
