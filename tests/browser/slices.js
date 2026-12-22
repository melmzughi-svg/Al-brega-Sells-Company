/* Region slices of the sales analysis and automatic duty links in the panels that do not save through write():
   an import by the commercial department cuts one slice per mapped unit; an area unit (refused on the full file) loads
   only its slice; a change of the mapping or a deleted file rebuilds / removes the slices; saving in the fuel panel and
   in e-signature while the screen was opened from a duty card is logged on that duty. Ends with SLICES OK. */
const { open } = require('./harness');
const roles = { 'ca@test.ly': { role: 'editor', name: 'CA', unit: 'ca' }, 'gm@test.ly': { role: 'editor', name: 'GM', unit: 'gm' }, 'fo@test.ly': { role: 'editor', name: 'FO', unit: 'gm-fo' },
  'tr@test.ly': { role: 'editor', name: 'TR', unit: 'gm-fo-tr' }, 'ms@test.ly': { role: 'editor', name: 'MS', unit: 'gm-fo-ms' }, 'sb@test.ly': { role: 'editor', name: 'SB', unit: 'gm-fo-sb' }, 'ad@test.ly': { role: 'admin', name: 'AD' } };
const regions = { 'gm-fo-tr': { rgn: ['طرابلس'], wn: [] }, 'gm-fo-ms': { rgn: [], wn: ['مستودع مصراتة'] }, w: { rgn: ['طرابلس', 'الزاوية'], wn: [] }, 'gm-fo-sb': { rgn: [], wn: [] } };
const base = () => ({ roles, config: { main: { t1: 90, t2: 60, t3: 30 }, dutywork: { heads: {}, regions } }, sales_report: {}, sales_slice: {}, duty_work: {}, reports: {}, assignments: {}, records: {}, duties: {}, esign: {}, fuel_needs: {} });
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const login = (email, data, o) => open(Object.assign({ user: { email, displayName: roles[email].name }, data }, o || {}));
const dump = p => p.evaluate(() => { const o = {}; for (const c of ['sales_report', 'sales_slice']) o[c] = Object.fromEntries(window.__FAKEDB[c] || []); return o; });
const DENY = { sales_report: { code: 'permission-denied', n: 999, col: true } };
const ROWS = `(()=>{const R=[];const add=(rgn,wn,c,q)=>R.push({rg:'1',rgn,mo:'2026-11-01',w:'1',wn,c,cn:'زبون '+c,th:'2',p:'33500',pn:'بنزين',k:'1',u:'لتر',q,d:'2026-11-01'});
  add('طرابلس','مستودع طرابلس','1',100);add('طرابلس','مستودع طرابلس','2',50);add('الزاوية','مستودع الزاوية','3',70);add('مصراتة','مستودع مصراتة','4',30);add('سبها','مستودع سبها','5',20);return R})()`;
const gotoUnit = async (page, u) => { await page.evaluate(u => { S.dt.ui.unit = u; S.dt.ui.tab = 'guide'; S.dt.ui.tool = null; go('duties'); }, u); await page.waitForTimeout(350); };
(async () => {
  // ---- 1. import by the commercial department cuts the slices
  let s = await login('ca@test.ly', base()); let p = s.page;
  await p.evaluate(() => go('sales')); await p.waitForTimeout(600);
  const bid = await p.evaluate(async rows => { const R = eval(rows); return await window.__cx.save('sales', { rows: R, from: '2026-11-01', to: '2026-11-30', file: 'Sales_Report.xlsx', sheet: 's' }, false); }, ROWS);
  await p.waitForTimeout(300);
  let db = await dump(p); let sl = db.sales_slice;
  ok(Object.keys(sl).sort().join() === [bid + '_gm-fo-ms', bid + '_gm-fo-ms_p0', bid + '_gm-fo-tr', bid + '_gm-fo-tr_p0'].sort().join(), 'one slice per mapped unit that does not read the full file (w and the unmapped unit get none): ' + Object.keys(sl).join(' '));
  ok(sl[bid + '_gm-fo-tr'].rows === 2 && sl[bid + '_gm-fo-ms'].rows === 1 && sl[bid + '_gm-fo-tr'].unit === 'gm-fo-tr' && sl[bid + '_gm-fo-tr'].createdBy === 'ca@test.ly', 'slice headers carry the unit, the importer and the row count (2 / 1)');
  ok(Object.keys(db.sales_report).length === 2 && !('unit' in db.sales_report[bid]), 'the full file is stored exactly as before');
  ok(await p.evaluate(async () => { await window.__cx.load('sales', true); return await window.__cx.slicesStale(); }) === false, 'slices are up to date after the import');
  ok(s.errors.length === 0, 'no console errors (import) ' + s.errors.slice(0, 3).join(' | '));
  await s.browser.close();

  // ---- 2. an area unit is refused on the full file and loads only its slice
  const withDb = () => Object.assign(base(), db);
  s = await login('tr@test.ly', withDb(), { fail: DENY }); p = s.page;
  await p.evaluate(() => go('sales')); await p.waitForTimeout(700);
  let st = await p.evaluate(() => { const x = window.__cx.ST.sales; return { n: x.rows.length, sliced: x.sliced, err: x.err, rg: [...new Set(x.rows.map(r => r.rgn))].join(), q: x.rows.reduce((a, r) => a + r.q, 0), imp: x.canImport, pill: !!document.querySelector('[data-cx-sliced]'), btn: !!document.querySelector('#view [data-cx="import"]') }; });
  ok(st.n === 2 && st.sliced && st.err === '' && st.rg === 'طرابلس' && st.q === 150, `Tripoli unit sees only its two Tripoli rows, total 150 (${st.n}/${st.rg}/${st.q})`);
  ok(st.pill && !st.imp && !st.btn, 'the dashboard says it shows the unit regions only, with no import button');
  ok(await p.evaluate(() => { const x = window.__dw.salesFor('gm-fo-tr', '2026-11-01', '2026-11-30'); return x.rows && x.rows.length; }) === 2, 'the unit periodic report takes its sales from the slice');
  ok(s.errors.length === 0, 'no console errors (area unit) ' + s.errors.slice(0, 3).join(' | '));
  await s.browser.close();
  s = await login('ms@test.ly', withDb(), { fail: DENY }); p = s.page; await p.evaluate(() => go('sales')); await p.waitForTimeout(700);
  st = await p.evaluate(() => { const x = window.__cx.ST.sales; return { n: x.rows.length, wn: [...new Set(x.rows.map(r => r.wn))].join() }; });
  ok(st.n === 1 && st.wn === 'مستودع مصراتة', 'Misrata unit, mapped by warehouse, sees only its one row');
  await s.browser.close();
  s = await login('sb@test.ly', withDb(), { fail: DENY }); p = s.page; await p.evaluate(() => go('sales')); await p.waitForTimeout(700);
  st = await p.evaluate(() => { const x = window.__cx.ST.sales; return { n: x.rows.length, err: x.err, sliced: x.sliced }; });
  ok(st.n === 0 && st.err === 'denied' && !st.sliced, 'a unit with no mapped region sees no sales at all');
  await s.browser.close();

  // ---- 3. the follow-up office still reads the whole file
  s = await login('fo@test.ly', withDb()); p = s.page; await p.evaluate(() => go('sales')); await p.waitForTimeout(700);
  st = await p.evaluate(() => { const x = window.__cx.ST.sales; return { n: x.rows.length, sliced: x.sliced, tr: window.__dw.salesFor('gm-fo-tr', '2026-11-01', '2026-11-30').rows.length, all: window.__dw.salesFor('gm-fo', '2026-11-01', '2026-11-30').rows.length }; });
  ok(st.n === 5 && !st.sliced && st.tr === 2 && st.all === 5, 'follow-up office reads all 5 rows and still filters a unit below it to its region');
  ok(Object.keys((await dump(p)).sales_slice).length === 4, 'a reader that cannot import does not touch the slices');
  await s.browser.close();

  // ---- 4. the administrator changes the mapping: slices are rebuilt
  s = await login('ad@test.ly', withDb()); p = s.page; await p.evaluate(() => go('sales')); await p.waitForTimeout(700);
  ok(Object.keys((await dump(p)).sales_slice).length === 4, 'opening the dashboard with up-to-date slices rewrites nothing');
  await p.evaluate(async () => { const fs = window.__fs(); const d = (await fs.collection('config').doc('dutywork').get()).data(); d.regions['gm-fo-sb'] = { rgn: ['سبها'], wn: [] }; d.regions['gm-fo-tr'] = { rgn: ['طرابلس', 'الزاوية'], wn: [] }; await fs.collection('config').doc('dutywork').set(d); });
  ok(await p.evaluate(() => window.__cx.slicesStale()) === true, 'a changed mapping is detected');
  const n = await p.evaluate(() => window.__cx.rebuildSlices()); db = await dump(p); sl = db.sales_slice;
  ok(n === 3 && sl[bid + '_gm-fo-sb'].rows === 1 && sl[bid + '_gm-fo-tr'].rows === 3 && sl[bid + '_gm-fo-ms'].rows === 1 && Object.keys(sl).length === 6, `rebuild: 3 units, Sabha 1 row, Tripoli 3 rows (${n}/${Object.keys(sl).length})`);
  ok(await p.evaluate(() => window.__cx.slicesStale()) === false, 'slices are up to date after the rebuild');
  // a slice written under an older mapping is repaired when an importer opens the dashboard
  const stale = JSON.parse(JSON.stringify(db)); stale.sales_slice[bid + '_gm-fo-sb'].sig = 'old';
  await s.browser.close();
  s = await login('ca@test.ly', Object.assign(base(), stale, { config: { main: { t1: 90, t2: 60, t3: 30 }, dutywork: { heads: {}, regions: Object.assign({}, regions, { 'gm-fo-sb': { rgn: ['سبها'], wn: [] }, 'gm-fo-tr': { rgn: ['طرابلس', 'الزاوية'], wn: [] } }) } } })); p = s.page;
  await p.evaluate(() => go('sales')); await p.waitForTimeout(1200);
  ok((await dump(p)).sales_slice[bid + '_gm-fo-sb'].sig !== 'old', 'an out-of-date slice is rebuilt when an importer opens the dashboard');
  // deleting the file removes its slices
  await p.click('#view [data-cx="files"]').catch(() => {}); await p.waitForTimeout(300);
  const del = p.locator('#dlg [data-cx="del"], #dlg [data-cx-del]').first();
  if (await del.count()) { await del.click(); await p.waitForTimeout(200); await del.click().catch(() => {}); await p.waitForTimeout(900); }
  db = await dump(p);
  ok(Object.keys(db.sales_report).length === 0 && Object.keys(db.sales_slice).length === 0, `deleting the imported file removes its slices too (${Object.keys(db.sales_report).length}/${Object.keys(db.sales_slice).length})`);
  ok(s.errors.length === 0, 'no console errors (rebuild) ' + s.errors.slice(0, 3).join(' | '));
  await s.browser.close();

  // ---- 5. panels that do not save through write(): saving in a duty context is logged on the duty
  s = await login('gm@test.ly', base()); p = s.page;
  await gotoUnit(p, 'gm'); await p.click('li.dt-du [data-dw-open="gm|3|fuel"]'); await p.waitForTimeout(300);
  await p.click('[data-dw="app"]'); await p.waitForTimeout(700);
  ok(await p.evaluate(() => S.view) === 'fuel' && /تلقائي/.test(await p.locator('.dw-ctx').innerText()), 'fuel panel opens with the duty bar saying saves are logged automatically');
  await p.click('#view .sm-acts [data-fu="new"], .sm-empty [data-fu="new"]'); await p.waitForTimeout(400);
  await p.fill('#dlg [data-fu-e="name"]', 'محطة كهرباء الخمس'); await p.fill('#dlg [data-fu-e="region"]', 'طرابلس'); await p.fill('#dlg [data-fu-e="request"]', '60000');
  await p.fill('#dlg [data-fu-l="n"][data-i="0"]', '40'); await p.fill('#dlg [data-fu-l="a"][data-i="0"]', '3000'); await p.fill('#dlg [data-fu-l="rate"][data-i="0"]', '15'); await p.waitForTimeout(200);
  await p.click('#dlg [data-fu="save"]'); await p.waitForTimeout(1300);
  let lk = await p.evaluate(() => [...(window.__FAKEDB.duty_work || new Map()).values()].filter(x => x.k === 'app'));
  ok(lk.length === 1 && lk[0].tool === 'fuel' && lk[0].unit === 'gm' && lk[0].duty === 3 && lk[0].link.col === 'fuel_needs' && lk[0].by === 'gm@test.ly', 'saving an entity in the fuel panel is logged on duty 3 ' + JSON.stringify(lk.map(x => [x.tool, x.duty, x.link])));
  ok(await p.evaluate(id => { const d = window.__FAKEDB.fuel_needs.get(id); return !!d && !('duty' in d); }, lk[0] && lk[0].link.id), 'the fuel record itself is not altered');
  // the contract of the hook: only the tool of the running context, only on its own screen
  ok(await p.evaluate(() => window.__dw.note('esign', 'esign', 'x', 't')) === false, 'a save in another panel is not attributed to this duty');
  await p.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); go('home'); }); await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.__dw.note('fuel', 'fuel_needs', 'x', 't')) === false, 'outside the opened screen nothing is linked');
  // e-signature
  await gotoUnit(p, 'gm'); await p.locator('[data-dw-open="gm|5|esign"]').first().click(); await p.waitForTimeout(300);
  await p.click('[data-dw="app"]'); await p.waitForTimeout(700);
  await p.click('[data-es="new-text"]'); await p.waitForTimeout(300);
  await p.fill('#es-title', 'اتفاقية توريد'); await p.fill('#es-body', 'نص الاتفاقية للتجربة.'); await p.click('[data-es="sg-me"]'); await p.waitForTimeout(150);
  await p.click('[data-es="save-doc"]:not([data-send="1"])'); await p.waitForTimeout(1500);
  lk = await p.evaluate(() => [...window.__FAKEDB.duty_work.values()].filter(x => x.k === 'app' && x.tool === 'esign'));
  ok(lk.length === 1 && lk[0].duty === 5 && lk[0].link.col === 'esign' && /اتفاقية توريد/.test(lk[0].title), 'saving a document in e-signature is logged on duty 5 ' + JSON.stringify(lk.map(x => x.title)));
  await p.evaluate(() => go('duties')); await p.waitForTimeout(400);
  ok(await p.evaluate(() => window.__dt.coverage('gm').hit >= 2), 'both duties now count as covered by work');
  ok(s.errors.length === 0, 'no console errors (panels) ' + s.errors.slice(0, 3).join(' | '));
  await s.browser.close();
  console.log(fails ? `SLICES FAILED (${fails})` : 'SLICES OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
