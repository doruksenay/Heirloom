/// <reference types="vitest" />
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODE_CHANNEL, paidPacksModule } from './src/content/pack-status';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// "preview" mode builds one self-contained HTML file (for sharing a playable test build).
// The normal build is what Capacitor wraps into the iOS / Android apps.
// "web" mode is the public web alpha (play.beyond9.studio): no paid pack is in the bundle, the store is off and no ads
// show. scripts/web-guard.mjs checks the result.
// Pack lab (src/content/pack-status.ts): each build channel (production = app, web, staging, lab) ships only the paid
// packs its status list allows; packChannel() below generates that list and records the module graph for
// scripts/pack-graph.mjs.
export default defineConfig(({ mode }) => ({
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __CHANNEL__: JSON.stringify(mode === 'web' ? 'web' : 'app'),
    // friends' test link only (vite build --mode staging): anonymous play data is always on, with a notice instead of a
    // yes/no question (src/platform/playtest-data.ts). Every other build keeps the opt-in. scripts/data-guard.mjs checks it.
    __ALWAYS_COLLECT__: JSON.stringify(mode === 'staging'),
  },
  plugins: [
    ...packChannel(mode),
    ...(mode === 'preview' ? [preact(), viteSingleFile()] : mode === 'web' ? [preact(), webExtras()] : mode === 'staging' ? [preact(), stagingPrivacyNote()] : [preact()]),
  ],
  build: {
    outDir: mode === 'preview' ? 'dist-preview' : mode === 'lab' ? 'dist-lab' : 'dist',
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

/**
 * Friends' test build only (--mode staging): the privacy page says, above everything else, that this test version always
 * collects anonymous play data (src/platform/playtest-data.ts), so it does not contradict the in-game notice. The store
 * and web alpha builds copy public/privacy.html unchanged.
 */
function stagingPrivacyNote(): Plugin {
  let outDir = 'dist';
  const note = `
  <div data-notice="heirloom-playtest-always-collects" style="border:2px solid currentColor;border-radius:10px;padding:12px 16px;margin:0 0 20px">
    <p><strong>Friends' test version:</strong> this test link always collects anonymous play data (the events described under "The web version" below), from the first launch, with no off switch. Everything else on this page still holds: no name, no email, no IP address, no location, no save file, no person profiles. The store apps and the public web alpha ask first.</p>
    <p lang="tr"><strong>Arkadaş test sürümü:</strong> bu test linki, ilk açılıştan itibaren her zaman anonim oyun verisi toplar (aşağıda "Web sürümü" bölümünde anlatılan olaylar); kapatma seçeneği yoktur. Bu sayfadaki diğer her şey geçerlidir: isim, e-posta, IP adresi, konum, kayıt dosyası ve kişi profili yok. Mağaza uygulamaları ve herkese açık web alfa önce izin ister.</p>
  </div>`;
  return {
    name: 'heirloom-staging-privacy-note',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    closeBundle() {
      const file = join(outDir, 'privacy.html');
      if (!existsSync(file)) return;
      const html = readFileSync(file, 'utf8');
      if (!html.includes('<main>')) throw new Error('staging privacy note: <main> not found in privacy.html');
      writeFileSync(file, html.replace('<main>', `<main>${note}`));
    },
  };
}

/**
 * Pack lab: in a channel build (app, web, staging, lab) `./paid-packs` (imported by registry.ts) is served as a module
 * generated from src/content/pack-status.ts that imports only the packs this channel ships. Packs left out never enter
 * the module graph. After the build, every module id in the graph is written to .pack-graph/<mode>.json, and
 * scripts/pack-graph.mjs checks it against the manifest (a dependency check, not just a text search of the output).
 * Other modes (dev server, vitest, preview) keep paid-packs.ts as written: every pack.
 */
function packChannel(mode: string): Plugin[] {
  const channel = MODE_CHANNEL[mode];
  if (!channel) return [];
  const VIRTUAL = '\0heirloom-paid-packs';
  const contentDir = fileURLToPath(new URL('./src/content', import.meta.url)).replace(/\\/g, '/');
  const root = fileURLToPath(new URL('.', import.meta.url));
  return [
    {
      name: 'heirloom-pack-channel',
      enforce: 'pre',
      resolveId(source, importer) {
        if (source === './paid-packs' && importer?.replace(/\\/g, '/').endsWith('/src/content/registry.ts')) return VIRTUAL;
        return null;
      },
      load(id) {
        return id === VIRTUAL ? paidPacksModule(channel, contentDir) : null;
      },
      buildEnd() {
        const rel = (id: string) => (id.startsWith('\0') ? id : id.replace(/\\/g, '/').replace(root.replace(/\\/g, '/'), ''));
        const ids = [...this.getModuleIds()].map(rel).sort();
        mkdirSync(join(root, '.pack-graph'), { recursive: true });
        writeFileSync(join(root, '.pack-graph', `${mode}.json`), JSON.stringify({ mode, channel, modules: ids }, null, 1));
      },
    },
  ];
}
