// Econ v2 (inheritance): real app screenshots of the settlement table at the heir pick (dev server on :5173).
// usage: node scripts/econ-v2/estate-shots.cjs <outdir> <state-tr.json> <state-en.json>
const { chromium } = require('/opt/node-tools/node_modules/playwright-core');
const fs = require('fs');
const path = require('path');
const [, , outdir, trState, enState] = process.argv;
fs.mkdirSync(outdir, { recursive: true });

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  for (const [lang, file] of [['tr', trState], ['en', enState]]) {
    const st = JSON.parse(fs.readFileSync(file, 'utf8'));
    const ctx = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, locale: lang === 'en' ? 'en-US' : 'tr-TR' });
    await ctx.addInitScript((st) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.clear();
      localStorage.setItem('heirloom.profile.v1', JSON.stringify(st.profile));
      localStorage.setItem('heirloom.save.v1', JSON.stringify(st.game));
      localStorage.setItem('heirloom.mode.v1', JSON.stringify('life'));
    }, st);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.error('pageerror', lang, e.message));
    await p.goto('http://localhost:5173/');
    await p.waitForSelector('.heir-list', { timeout: 30000 });
    await p.waitForTimeout(600);
    await p.locator('button.heir').filter({ hasText: 'Elif' }).first().click();
    await p.waitForTimeout(400);
    const table = p.locator('[aria-label="' + (lang === 'tr' ? 'Miras nasıl paylaşıldı' : 'How the estate was settled') + '"]');
    await table.scrollIntoViewIfNeeded();
    await table.screenshot({ path: path.join(outdir, `${lang}-devir-dokumu.png`) });
    await p.locator('button.heir').filter({ hasText: 'Elif' }).first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await p.waitForTimeout(200);
    await p.screenshot({ path: path.join(outdir, `${lang}-varis-secimi.png`) });
    // continue, and the first lines of the new life
    await p.locator('button.btn.primary').filter({ hasText: lang === 'tr' ? /olarak devam et/ : /Continue as/ }).last().click();
    await p.waitForTimeout(1200);
    for (const re of [/Anladım|Got it/, /^Tamam$|^OK$/]) {
      const l = p.locator('button').filter({ hasText: re }).first();
      if ((await l.count()) && (await l.isVisible())) { await l.click(); await p.waitForTimeout(200); }
    }
    await p.screenshot({ path: path.join(outdir, `${lang}-yeni-hayat-ilk-satirlar.png`), fullPage: false });
    await ctx.close();
  }
  await b.close();
})();
