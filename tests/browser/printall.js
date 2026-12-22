/* every main screen prints in full: no sidebar, no box clipped at the window height, light colours */
const { open } = require('./harness');
const seed = require('../fixtures/seed.sample.json');
const coll = a => Object.fromEntries((Array.isArray(a) ? a : Object.values(a || {})).map((d, i) => [d.id || 'x' + i, d]));
const roles = { 'admin@test.ly': { role: 'admin', name: 'Admin' } };
const data = { contracts: coll(seed.contracts), needs: coll(seed.needs), batches: coll(seed.batches), roles, config: { main: { t1: 90, t2: 60, t3: 30 } } };
(async () => {
  const { browser, page, errors } = await open({ user: { email: 'admin@test.ly', displayName: 'A' }, data, lang: process.env.LANG2 || 'ar', theme: process.env.THEME || 'dark' });
  const views = (process.env.VIEWS || 'home dash ana contracts needs batches dir org cs duties calendar meetings sms055 closures debts margin fuel').split(' ');
  const res = {};
  for (const v of views) {
    const ok = await page.evaluate(v => { try { go(v); return true } catch (e) { return String(e) } }, v); await page.waitForTimeout(500);
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint'))); await page.emulateMedia({ media: 'print' });
    res[v] = await page.evaluate(() => {
      const vis = e => e && getComputedStyle(e).display !== 'none';
      const clipped = [...document.querySelectorAll('#view *')].filter(e => { const s = getComputedStyle(e); return /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 2 && e.offsetParent; }).map(e => e.className).slice(0, 4);
      return { side: vis(document.querySelector('.side')), top: vis(document.querySelector('header.top')), clipped, light: getComputedStyle(document.body).backgroundColor, h: document.documentElement.scrollHeight };
    });
    const pdf = await page.pdf({ format: 'A4', printBackground: true }); res[v].pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length; res[v].go = ok;
    await page.emulateMedia({ media: 'screen' }); await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  }
  console.log(JSON.stringify(res, null, 0).replace(/},"/g, '},\n"'));
  console.log('theme restored', await page.evaluate(() => document.documentElement.dataset.theme));
  console.log('errors', errors.filter(e => !/favicon|ERR_|net::/.test(e)));
  await browser.close();
})();
