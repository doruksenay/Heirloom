/// <reference types="vitest" />
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// "preview" mode builds one self-contained HTML file (for sharing a playable test build).
// The normal build is what Capacitor wraps into the iOS / Android apps.
// "web" mode is the public web alpha (play.beyond9.studio): the paid packs are swapped out of the bundle
// (src/content/paid-packs.web.ts), the store is off and no ads show. scripts/web-guard.mjs checks the result.
export default defineConfig(({ mode }) => ({
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __CHANNEL__: JSON.stringify(mode === 'web' ? 'web' : 'app') },
  resolve: {
    alias:
      mode === 'web'
        ? [{ find: /^\.\/paid-packs$/, replacement: fileURLToPath(new URL('./src/content/paid-packs.web.ts', import.meta.url)) }]
        : [],
  },
  plugins: mode === 'preview' ? [preact(), viteSingleFile()] : [preact()],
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
