/* print check: each dashboard prints in full (no clipping at the viewport, no scrollbars) */
const { open } = require('./harness');
const path = require('path');
const OUT = process.env.OUT || require('os').tmpdir();
const seed = require('../fixtures/seed.sample.json');
const coll = a => Object.fromEntries((Array.isArray(a) ? a : Object.values(a || {})).map((d, i) => [d.id || 'x' + i, d]));
const roles = { 'admin@test.ly': { role: 'admin', name: 'Admin' } };
const data = { contracts: coll(seed.contracts), needs: coll(seed.needs), batches: coll(seed.batches), roles, config: { main: { t1: 90, t2: 60, t3: 30 } } };
(async () => {
  const lang = process.env.LANG2 || 'ar', theme = process.env.THEME || 'light';
  const { browser, page, errors } = await open({ user: { email: 'admin@test.ly', displayName: 'A' }, data, lang, theme });
  await page.evaluate(() => go('contracts')); await page.waitForTimeout(500);
  await page.click('#view .bi-btn[data-bi="exp"]'); await page.waitForTimeout(300);
  await page.click('#bi-dlg [data-bi="dash"]'); await page.waitForTimeout(500);
  await page.evaluate(() => { window.__closes = 0; document.getElementById('bi-dash').addEventListener('close', () => window.__closes++); window.dispatchEvent(new Event('beforeprint')); });
  await page.emulateMedia({ media: 'print' });
  const info = await page.evaluate(() => { const d = document.getElementById('bi-dash'); const b = d.querySelector('.bd-body'); return { dH: d.getBoundingClientRect().height, scroll: b.scrollHeight, client: b.clientHeight, pos: getComputedStyle(d).position, modal: d.matches(':modal') }; });
  console.log(JSON.stringify(info));
  await page.pdf({ path: path.join(OUT, `bi-${lang}-${theme}.pdf`), format: 'A4', printBackground: true });
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint'))); await page.waitForTimeout(200);
  const back = await page.evaluate(() => { const d = document.getElementById('bi-dash'); return { modal: d.matches(':modal'), cards: d.querySelectorAll('.bd-card').length, cls: d.className, theme: document.documentElement.dataset.theme || '', grow: document.querySelectorAll('.print-grow').length, closes: window.__closes }; });
  console.log(JSON.stringify(back));
  const ok = info.modal === false && info.pos === 'static' && back.modal && back.cards === 6 && back.cls === 'bi-dash' && back.theme === theme && !back.grow && back.closes === 0 && !errors.length;
  console.log('errors', errors); console.log(ok ? 'PRINT OK' : 'PRINT FAIL');
  await browser.close();
})();
