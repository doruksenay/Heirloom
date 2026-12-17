// Econ v2 (interface): real app screenshots of the Bank sheet (vite preview of a production build).
// usage: node scripts/econ-v2/ui-shots.cjs <url> <outdir> <stateDir> [scenario ...]
// The saves come from scripts/econ-v2/ui-shot-state.ts (<stateDir>/<scenario>-<lang>.json).
const { chromium } = require('/opt/node-tools/node_modules/playwright-core');
const fs = require('fs');
const path = require('path');
const [, , url, outdir, stateDir, ...only] = process.argv;
const scenarios = only.length ? only : ['mortgage', 'familyloan', 'business', 'heir', 'debt'];
fs.mkdirSync(outdir, { recursive: true });

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  for (const sc of scenarios)
    for (const lang of ['tr', 'en']) {
      const st = JSON.parse(fs.readFileSync(path.join(stateDir, `${sc}-${lang}.json`), 'utf8'));
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: lang === 'en' ? 'en-US' : 'tr-TR' });
      await ctx.addInitScript((st) => {
        if (sessionStorage.getItem('seeded')) return;
        sessionStorage.setItem('seeded', '1');
        localStorage.clear();
        localStorage.setItem('heirloom.profile.v1', JSON.stringify(st.profile));
        localStorage.setItem('heirloom.save.v1', JSON.stringify(st.game));
        localStorage.setItem('heirloom.mode.v1', JSON.stringify('life'));
      }, st);
      const p = await ctx.newPage();
      p.on('pageerror', (e) => console.error('pageerror', sc, lang, e.message));
      await p.goto(url, { timeout: 240000 });
      await p.waitForSelector('.ledger-bank', { timeout: 120000 });
      await p.waitForTimeout(500);
      await p.screenshot({ path: path.join(outdir, `${lang}-${sc}-hayat.png`) });
      await p.locator('.ledger-bank').first().click();
      await p.waitForSelector('.sheet', { timeout: 20000 });
      await p.waitForTimeout(300);
      // the whole sheet in one picture: let it grow to its content
      await p.evaluate(() => {
        const sh = document.querySelector('.sheet');
        sh.style.maxHeight = 'none';
        sh.style.overflow = 'visible';
        const bd = document.querySelector('.sheet-backdrop');
        bd.style.position = 'absolute';
        bd.style.overflow = 'visible';
        bd.style.alignItems = 'flex-start';
      });
      const h = await p.evaluate(() => document.querySelector('.sheet').getBoundingClientRect().height);
      await p.setViewportSize({ width: 390, height: Math.ceil(h) + 40 });
      await p.waitForTimeout(300);
      // the heir's first year: open the hand-over table
      const show = p.locator('button').filter({ hasText: lang === 'tr' ? 'Devraldıklarını göster' : 'Show what you inherited' });
      if (await show.count()) {
        await show.first().click();
        await p.waitForTimeout(300);
        const h2 = await p.evaluate(() => document.querySelector('.sheet').getBoundingClientRect().height);
        await p.setViewportSize({ width: 390, height: Math.ceil(h2) + 40 });
        await p.waitForTimeout(200);
      }
      await p.locator('.sheet').first().screenshot({ path: path.join(outdir, `${lang}-${sc}-banka.png`) });
      await ctx.close();
    }
  await b.close();
})();
