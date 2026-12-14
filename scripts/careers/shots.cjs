// Career art pilot: real app screenshots at 342 px wide (job board, one job card, Life screen with the current job).
// usage: node scripts/careers/shots.cjs <outdir> <stateDir> job1 job2 ...   (dev server on :5173; states from shot-state.ts)
const { chromium } = require('/opt/node-tools/node_modules/playwright-core');
const fs = require('fs');
const path = require('path');
const [, , outdir, stateDir, ...jobs] = process.argv;
fs.mkdirSync(outdir, { recursive: true });
const TITLES = { doctor: 'Asistan Hekim', engineer: 'Mühendis Adayı', boxer: 'Amatör Boksör', chef: 'Aşçı' };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  for (const job of jobs) {
    const st = JSON.parse(fs.readFileSync(path.join(stateDir, `${job}.json`), 'utf8'));
    const ctx = await b.newContext({ viewport: { width: 342, height: 740 }, deviceScaleFactor: 3, locale: 'tr-TR' });
    await ctx.addInitScript((st) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.clear();
      localStorage.setItem('heirloom.profile.v1', JSON.stringify(st.profile));
      localStorage.setItem('heirloom.save.v1', JSON.stringify(st.game));
      localStorage.setItem('heirloom.mode.v1', JSON.stringify('life'));
    }, st);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.error('pageerror', job, e.message));
    await p.goto('http://localhost:5173/');
    await p.waitForSelector('.life', { timeout: 20000 });
    await p.waitForTimeout(800);
    // dismiss any one-time notice that sits over the screen
    for (const re of [/Anladım|Got it/, /Tamam|OK/]) {
      const l = p.locator('button').filter({ hasText: re }).first();
      if (await l.count() && await l.isVisible()) { await l.click(); await p.waitForTimeout(200); }
    }
    await p.screenshot({ path: path.join(outdir, `${job}-hayat.png`) });
    await p.locator('.life-id').screenshot({ path: path.join(outdir, `${job}-profil.png`) });
    await ctx.close();
    if (!fs.existsSync(path.join(stateDir, `${job}-board.json`))) continue;
    const bst = JSON.parse(fs.readFileSync(path.join(stateDir, `${job}-board.json`), 'utf8'));
    const ctx2 = await b.newContext({ viewport: { width: 342, height: 740 }, deviceScaleFactor: 3, locale: 'tr-TR' });
    await ctx2.addInitScript((st) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.clear();
      localStorage.setItem('heirloom.profile.v1', JSON.stringify(st.profile));
      localStorage.setItem('heirloom.save.v1', JSON.stringify(st.game));
    }, bst);
    const p2 = await ctx2.newPage();
    await p2.goto('http://localhost:5173/');
    await p2.waitForSelector('.life', { timeout: 20000 });
    await p2.waitForTimeout(600);
    await board(p2, job);
    await ctx2.close();
  }
  await b.close();
})();

async function board(p, job) {
  {
    // Activities -> Career -> Look for a job
    await p.locator('nav.nav button').filter({ hasText: /Faaliyet|Aktivite/ }).first().click();
    await p.waitForTimeout(300);
    await p.locator('button.chip-tab').filter({ hasText: /Kariyer/ }).first().click();
    await p.waitForTimeout(200);
    await p.locator('button.item').filter({ hasText: /İş ara/ }).first().click();
    await p.waitForSelector('.sheet.jobs', { timeout: 10000 });
    await p.waitForTimeout(600);
    await p.screenshot({ path: path.join(outdir, `${job}-ilanlar.png`) });
    const m = await p.evaluate(() => { const rows = [...document.querySelectorAll('.job-list .job')]; return { rows: rows.length, height: Math.round(rows.reduce((a, r) => a + r.getBoundingClientRect().height, 0)) }; });
    fs.writeFileSync(path.join(outdir, `${job}-liste-olcu.json`), JSON.stringify(m));
    // the pilot jobs' cards (locked ones too: the board lists them under "jobs you can't get yet")
    const toggle = p.locator('.job-list > button.btn');
    if (await toggle.count()) { await toggle.click(); await p.waitForTimeout(300); }
    for (const [id, title] of Object.entries(TITLES)) {
      const row = p.locator('.job').filter({ has: p.locator('.job-title', { hasText: new RegExp(`^${title}$`) }) }).first();
      if (await row.count()) await row.screenshot({ path: path.join(outdir, `kart-${id}.png`) });
    }
    // the board filtered to the player's own field: the career choice screen as a player browsing one field sees it
    const own = p.locator('.job').filter({ has: p.locator('.job-title', { hasText: new RegExp(`^${TITLES[job]}$`) }) }).first();
    if (!(await own.count())) return; // event-only jobs (athletes, fighters) are never on the board
    const field = (await own.locator('.job-sub').innerText()).split(' · ')[0].trim();
    await p.locator('.sheet.jobs').evaluate((el) => el.scrollTo(0, 0));
    await p.locator('button.chip-tab').filter({ hasText: field }).first().click();
    await p.waitForTimeout(300);
    const t2 = p.locator('.job-list > button.btn');
    if (await t2.count() && /alamay|can't/i.test(await t2.innerText())) { await t2.click(); await p.waitForTimeout(300); }
    await own.scrollIntoViewIfNeeded();
    await p.screenshot({ path: path.join(outdir, `${job}-ilanlar-alan.png`) });
  }
}
