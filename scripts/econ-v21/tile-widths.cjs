/**
 * Economy V2.1 · play-test fix 4: the folded Life-screen row (Bank, Salary/Business, Heirlooms, Details) never cuts an
 * amount, at every phone width up to the app's 480 px. Runs the real app (vite dev server at URL) with a save
 * ({ profile, game }, e.g. scripts/econ-v21/ui-saves.ts output or the play-test saves), writes the worst amounts the
 * play test saw into the tiles ("−₺402 bin", "−₺1,9 Mn", ...) and measures every element (scrollWidth > clientWidth).
 *
 * usage: [LANG_UI=en] URL=http://localhost:5199/ node scripts/econ-v21/tile-widths.cjs <save.json>
 * Exit code 1 when any width cuts a tile.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const URL = process.env.URL || 'http://localhost:5199/';
const save = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
// LANG=en plays the same save in English ("Salary next year" is the longest label)
const LANG = process.env.LANG_UI || 'tr';
save.profile.settings.language = LANG;
const WIDTHS = [320, 340, 360, 375, 384, 390, 393, 400, 412, 414, 428, 430, 440, 460, 480];
const CASES = [
  ['−₺402 bin', '₺684 bin', '3'],
  ['−₺1,9 Mn', '−₺900 bin', '12'],
  ['−₺103 bin', '₺1,1 Mn', '7'],
  ['₺800 bin', '₺12,4 Mn', '2'],
];
(async () => {
  const b = await chromium.launch({ args: ['--disable-gpu'] });
  let bad = 0;
  for (const w of WIDTHS) {
    const ctx = await b.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 1, locale: LANG === 'en' ? 'en-US' : 'tr-TR' });
    await ctx.addInitScript((st) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.clear();
      localStorage.setItem('heirloom.profile.v1', JSON.stringify(st.profile));
      localStorage.setItem('heirloom.save.v1', typeof st.game === 'string' ? st.game : JSON.stringify(st.game));
      localStorage.setItem('heirloom.mode.v1', JSON.stringify('life'));
    }, save);
    const p = await ctx.newPage();
    await p.goto(URL, { timeout: 240000 });
    await p.waitForSelector('.life .ledger', { timeout: 60000 });
    await p.evaluate(() => document.fonts && document.fonts.ready);
    for (const [bank, second, more] of CASES) {
      const r = await p.evaluate(([bank, second, more]) => {
        const items = [...document.querySelectorAll('.life .ledger .ledger-item')];
        const vs = items.map((e) => e.querySelector('.v'));
        if (vs[0]) vs[0].textContent = bank;
        if (vs[1] && !items[1].classList.contains('ledger-more')) vs[1].textContent = second;
        const m = document.querySelector('.life .ledger-more .v');
        if (m) m.textContent = `+${more}`;
        const cut = items.flatMap((e) => [e, ...e.querySelectorAll('*')]).filter((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflowX !== 'visible').map((x) => x.textContent.trim());
        const ell = items.map((e) => e.querySelector('.v')).filter((v) => v && v.scrollWidth > v.clientWidth + 1).map((v) => v.textContent);
        const rows = new Set(items.map((e) => Math.round(e.getBoundingClientRect().top))).size;
        return { n: document.querySelector('.life .ledger').dataset.n, cut, ell, rows, tiles: items.map((e) => e.innerText.replace(/\s+/g, ' ')) };
      }, [bank, second, more]);
      const ok = r.cut.length === 0 && r.ell.length === 0;
      if (!ok) bad++;
      console.log(`${ok ? 'PASS' : 'FAIL'} ${w}px n=${r.n} rows=${r.rows} ${JSON.stringify(r.tiles)}${ok ? '' : ' cut=' + JSON.stringify(r.cut)}`);
    }
    await ctx.close();
  }
  await b.close();
  process.exit(bad ? 1 : 0);
})();
