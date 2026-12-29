// Fitness pilot: real app screenshots at 360x640 (dev server on :5173; states from fitness-shot-state.ts).
// usage: node scripts/fitness-shots.cjs <outdir> <stateDir>
const { chromium } = require('/opt/node-tools/node_modules/playwright-core');
const fs = require('fs');
const path = require('path');
const [, , outdir, stateDir] = process.argv;
fs.mkdirSync(outdir, { recursive: true });

async function open(b, name, lang) {
  const st = JSON.parse(fs.readFileSync(path.join(stateDir, `${name}.json`), 'utf8'));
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
  p.on('pageerror', (e) => console.error('pageerror', name, e.message));
  await p.goto('http://localhost:5173/');
  await p.waitForSelector('.life', { timeout: 20000 });
  await p.waitForTimeout(800);
  for (const re of [/Anladım|Got it/, /^Tamam$|^OK$/]) {
    const l = p.locator('button').filter({ hasText: re }).first();
    if ((await l.count()) && (await l.isVisible())) { await l.click(); await p.waitForTimeout(200); }
  }
  return { ctx, p };
}

async function mindBody(p) {
  await p.locator('nav.nav button').filter({ hasText: /Faaliyet|Aktivite|Activit/ }).first().click();
  await p.waitForTimeout(300);
  const tip = p.locator('button').filter({ hasText: /Anladım|Got it/ }).first();
  if ((await tip.count()) && (await tip.isVisible())) { await tip.click(); await p.waitForTimeout(200); }
  await p.locator('button.chip-tab').filter({ hasText: /Zihin ve Beden|Mind & Body/ }).first().click();
  await p.waitForTimeout(300);
  await p.getByText(/^Kondisyon$|^Conditioning$/).first().scrollIntoViewIfNeeded();
  await p.evaluate(() => window.scrollBy(0, 120));
  await p.waitForTimeout(200);
}

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const shot = (p, n) => p.screenshot({ path: path.join(outdir, n) });
  // 1-2: the Mind & Body tab with the conditioning card, top and the activity list
  for (const lang of ['tr', 'en']) {
    const { ctx, p } = await open(b, `card-${lang}`, lang);
    await mindBody(p);
    await shot(p, `${lang === 'tr' ? '01-tr' : '07-en'}-zihin-beden-kondisyon-karti.png`);
    if (lang === 'tr') {
      await p.locator('button.item').filter({ hasText: /Spor salonuna git/ }).first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await p.waitForTimeout(200);
      await shot(p, '02-tr-aktiviteler-ev-salon-yogun-dinlen-kosu.png');
      // one gym visit: membership charged on the first, then the statement
      await p.locator('button.item').filter({ hasText: /Spor salonuna git/ }).first().click();
      await p.waitForTimeout(500);
      const close = p.locator('.sheet .choice').first();
      if (await close.count()) { await close.click(); await p.waitForTimeout(300); }
      await p.locator('button.item').filter({ hasText: /Spor salonuna git/ }).first().click();
      await p.waitForTimeout(500);
      if (await p.locator('.sheet .choice').count()) { await p.locator('.sheet .choice').first().click(); await p.waitForTimeout(300); }
      await p.locator('nav.nav button').filter({ hasText: /Hayat/ }).first().click();
      await p.waitForTimeout(400);
      await shot(p, '03-tr-iki-salon-ziyareti-tek-uyelik.png');
      await p.locator('button.ledger-bank').click();
      await p.waitForTimeout(500);
      await shot(p, '04-tr-ekstre-etkinlikler-tek-satir.png');
    }
    await ctx.close();
  }
  // 5: the hard-session card when tired
  {
    const { ctx, p } = await open(b, 'hard-tr', 'tr');
    await p.waitForSelector('.event-title', { timeout: 10000 });
    await shot(p, '05-tr-yogun-antrenman-karti-yorgun.png');
    await ctx.close();
  }
  // 6: race morning, then the result
  {
    const { ctx, p } = await open(b, 'race-tr', 'tr');
    await p.waitForSelector('.event-title', { timeout: 10000 });
    await shot(p, '06a-tr-kosu-sabahi.png');
    await p.locator('.sheet .choice').filter({ hasText: /Temponu koru/ }).first().click();
    await p.waitForTimeout(600);
    await shot(p, '06b-tr-kosu-sonucu-neden.png');
    await ctx.close();
  }
  // 8: an older save without any fitness record
  {
    const { ctx, p } = await open(b, 'old-tr', 'tr');
    await mindBody(p);
    await shot(p, '08-tr-eski-kayit-taban-kondisyon.png');
    await ctx.close();
  }
  await b.close();
})();
