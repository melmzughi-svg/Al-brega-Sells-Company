/* Unit workspaces: duty → tool map for the 89 documented duties, the six shared registers, work logged on a duty raises
   coverage and shows in the same day's daily report, existing applications opened in a duty context, the workspace board
   (required today / overdue / awaiting approval), scope (a department editor sees only its unit and the units below),
   viewer is read-only, XSS, English + dark. Ends with DUTYWORK OK. */
const { open } = require('./harness');
const SHOTS = process.env.SHOTS || '';
const roles = { 'w@test.ly': { role: 'editor', name: 'محرر الغربية', unit: 'w' }, 'wv@test.ly': { role: 'viewer', name: 'WV', unit: 'w' }, 'e@test.ly': { role: 'editor', name: 'E', unit: 'e' },
  'gm@test.ly': { role: 'editor', name: 'GM', unit: 'gm' }, 'fo@test.ly': { role: 'editor', name: 'FO', unit: 'gm-fo' }, 'tr@test.ly': { role: 'editor', name: 'TR', unit: 'gm-fo-tr' }, 'ad@test.ly': { role: 'admin', name: 'AD' } };
const base = () => ({ roles, config: { main: { t1: 90, t2: 60, t3: 30 } }, contracts: {}, needs: {}, batches: {}, extensions: {}, letters: {}, companies: {}, tickets: {}, notices: {}, records: {}, assignments: {}, duties: {}, duty_work: {}, reports: {} });
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const login = (email, data, o) => open(Object.assign({ user: { email, displayName: roles[email].name }, data }, o || {}));
const gotoUnit = async (page, u) => { await page.evaluate(u => { S.dt.ui.unit = u; S.dt.ui.tab = 'guide'; S.dt.ui.tool = null; go('duties'); }, u); await page.waitForTimeout(350); };
(async () => {
  // ---- 1. every documented duty has a tool
  let s = await login('ad@test.ly', base()); let p = s.page;
  const map = await p.evaluate(() => { const D = window.__dt, X = window.__dw; let n = 0, bad = [], units = 0; ORG_DUTY_ORDER.forEach(u => { const ds = D.dutiesOf(u); if (ds.length) units++; ds.forEach((d, i) => { n++; const t = X.toolsOf(u, i + 1); if (!t.length || t.some(k => !X.TOOLS[k])) bad.push(u + '#' + (i + 1)); if (X.plan(u, i + 1).auto) bad.push('auto ' + u + '#' + (i + 1)); }); }); return { n, bad, units }; });
  ok(map.n === 89 && map.units === 16, `89 duties in 16 units (${map.n}/${map.units})`);
  ok(map.bad.length === 0, 'every duty maps to known tools ' + map.bad.join(','));
  const auto = await p.evaluate(() => { const X = window.__dw; ORG_DUTIES['w-svc'] = { lead: '', items: [['تقارير', 'إعداد تقرير شهري عن الخدمات'], ['بيانات', 'تجميع بيانات المحطات'], ['عام', 'أي أعمال أخرى']] }; window.__dt.META['w-svc'] = { items: [{ tag: 'تقارير', txt: 'إعداد تقرير شهري عن الخدمات' }, { tag: 'بيانات', txt: 'تجميع بيانات المحطات' }, { tag: 'عام', txt: 'أي أعمال أخرى' }] }; return [1, 2, 3].map(n => X.plan('w-svc', n).tools[0]); });
  ok(auto.join() === 'rep,dat,log', 'a newly documented unit gets tools by category: ' + auto.join());
  await s.browser.close();

  // ---- 2. department editor: work on a duty raises coverage and shows in today's report
  const data = base();
  data.duty_work.E1 = { unit: 'e', path: ['e'], duty: 9, tool: 'log', title: 'سر الشرقية', date: '2026-01-01', status: 'done', by: 'e@test.ly', byName: 'E', ts: '2026-01-01T08:00:00Z', log: [] };
  data.duty_work.T1 = { unit: 'w-svc', path: ['w', 'w-svc'], duty: 1, tool: 'log', title: 'عمل قسم تابع', date: '2026-01-01', status: 'done', by: 'x@test.ly', byName: 'X', ts: '2026-01-01T08:00:00Z', log: [] };
  s = await login('w@test.ly', data); p = s.page;
  await gotoUnit(p, 'w');
  ok(await p.locator('#dw-board').count() === 1, 'workspace board on the unit page');
  ok((await p.locator('#dw-board .dw-bc.req li').count()) >= 5, 'required today lists duties with no recorded work');
  const cov0 = await p.evaluate(() => window.__dt.coverage('w').hit);
  ok(await p.locator('li.dt-du [data-dw-open="w|9|log"]').count() === 1, 'tool button on the duty card');
  await p.click('li.dt-du [data-dw-open="w|9|log"]'); await p.waitForTimeout(300);
  ok(await p.locator('.dw-th h2').innerText() === 'سجل العمل', 'tool page opens from the card');
  await p.click('[data-dw="add"]'); await p.fill('#dw-f-title', 'محضر اجتماع <img src=x onerror=window.__xss++>'); await p.fill('#dw-f-note', 'معوق: تأخر الشاحنات'); await p.click('[data-dw="save"]'); await p.waitForTimeout(500);
  const saved = await p.evaluate(() => [...window.__FAKEDB.duty_work.values()].find(x => x.unit === 'w' && x.duty === 9));
  ok(saved && saved.by === 'w@test.ly' && saved.tool === 'log' && saved.path.join() === 'w' && saved.ts && saved.at && saved.date, 'entry carries unit, duty number, tool, executor, date and time');
  ok(await p.locator('.dw-tw tbody tr').count() === 1, 'entry listed in the tool page');
  const cov1 = await p.evaluate(() => window.__dt.coverage('w').hit);
  ok(cov1 === cov0 + 1, `coverage rose from ${cov0} to ${cov1}`);
  // issues register with a late item
  await p.evaluate(() => window.__dw.openTool('w', 7, 'log')); await p.waitForTimeout(200);
  await gotoUnit(p, 'w'); await p.click('li.dt-du [data-dw-open="w|1|tgt"]'); await p.waitForTimeout(300);
  await p.click('[data-dw="add"]'); await p.fill('#dw-f-title', 'مبيعات البنزين'); await p.fill('#dw-f-target', '1000'); await p.fill('#dw-f-actual', '850'); await p.fill('#dw-f-reason', 'نقص الإمداد'); await p.click('[data-dw="save"]'); await p.waitForTimeout(400);
  ok((await p.locator('.dw-tw tbody tr').first().innerText()).includes('85%'), 'target vs actual shows 85 %');
  // scope: nothing from the eastern department is loaded, sub-unit entry is
  const scope = await p.evaluate(() => ({ e: [...S.dw.list.values()].some(x => x.unit === 'e'), sub: [...S.dw.list.values()].some(x => x.unit === 'w-svc') }));
  ok(!scope.e && scope.sub, 'editor of «w» loads its own unit and the units below, not «e»');
  await gotoUnit(p, 'e');
  ok(await p.locator('#dw-board').count() === 0 && await p.locator('li.dt-du [data-dw-open]').count() === 0, 'another department: no workspace, tools shown as labels only');
  // daily report of today contains the entry, and the figure opens its records
  await p.evaluate(() => window.__periodic.open('w', 'd')); await p.waitForTimeout(400);
  ok((await p.locator('.pr-hd h2').innerText()).length > 3, 'periodic reports tab opens');
  const cnt = await p.locator('.pr-ks .pr-k').first().locator('.pr-num').innerText();
  ok(cnt === '2', 'daily report counts today’s two entries: ' + cnt);
  await p.locator('.pr-ks .pr-k').first().locator('.pr-num').click(); await p.waitForTimeout(250);
  ok(await p.locator('#dlg tr[data-pr-ref]').count() === 2, 'the figure opens the records it came from');
  await p.evaluate(() => dlg.close());
  if (SHOTS) await p.screenshot({ path: SHOTS + '/daily.png', fullPage: true });
  // empty period: explicit message, no zeros
  await p.evaluate(() => { S.pr.ui.ref = '2025-03-10'; render(); }); await p.waitForTimeout(250);
  ok((await p.locator('.pr-none').innerText()).includes('لا يوجد عمل مسجّل في هذه الفترة'), 'empty period says so explicitly');
  ok(await p.locator('.pr-ks').count() === 0, 'no zero figures for an empty period');
  ok(await p.evaluate(() => window.__xss) === 0, 'no script ran from stored text');
  ok(s.errors.length === 0, 'no console errors (editor) ' + s.errors.slice(0, 3).join(' | '));
  await s.browser.close();

  // ---- 3. the other registers, the board, an existing application in a duty context (follow-up office)
  const d3 = base(); const Y = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10), TD = new Date().toISOString().slice(0, 10);
  d3.duty_work.I1 = { unit: 'gm-fo', path: ['gm-fo'], duty: 5, tool: 'iss', title: 'توصية متأخرة', cat: 'توصية', status: 'open', due: Y, date: Y, by: 'fo@test.ly', byName: 'FO', ts: Y + 'T08:00:00Z', log: [] };
  d3.duty_work.O1 = { unit: 'gm-fo', path: ['gm-fo'], duty: 10, tool: 'io', dir: 'in', party: 'ديوان المحاسبة', oversight: true, title: 'طلب بيانات', status: 'open', due: Y, date: Y, by: 'fo@test.ly', byName: 'FO', ts: Y + 'T08:00:00Z', log: [] };
  d3.duty_work.D1 = { unit: 'gm-fo', path: ['gm-fo'], duty: 1, tool: 'dat', k: 'item', title: 'كشف المبيعات اليومي', about: 'w', freq: 'd', date: Y, by: 'fo@test.ly', byName: 'FO', ts: Y + 'T08:00:00Z', log: [] };
  d3.assignments.A1 = { no: 'T-1', title: 'تكليف بانتظار الاعتماد', fromUnit: 'gm-fo', toUnit: 'gm-fo', dutyUnit: 'gm-fo', duty: '4', status: 'review', progress: 100, start: Y, due: TD, log: [{ ts: Y + 'T08:00:00Z', by: 'fo@test.ly', act: 'create' }], createdBy: 'fo@test.ly', createdAt: Y + 'T08:00:00Z' };
  d3.assignments.A2 = { no: 'T-2', title: 'تكليف من الإدارة العامة للغربية', fromUnit: 'gm', toUnit: 'w', dutyUnit: 'w', duty: '2', status: 'new', progress: 0, start: Y, due: Y, log: [{ ts: Y + 'T08:00:00Z', by: 'gm@test.ly', act: 'create' }], createdBy: 'gm@test.ly', createdAt: Y + 'T08:00:00Z' };
  d3.assignments.A3 = { no: 'T-3', title: 'تكليف لوحدة طرابلس', fromUnit: 'gm', toUnit: 'gm-fo', subUnit: 'gm-fo-tr', dutyUnit: 'gm-fo-tr', duty: '3', status: 'new', progress: 0, start: Y, due: TD, log: [{ ts: Y + 'T08:00:00Z', by: 'gm@test.ly', act: 'create' }], createdBy: 'gm@test.ly', createdAt: Y + 'T08:00:00Z' };
  s = await login('fo@test.ly', d3); p = s.page; await gotoUnit(p, 'gm-fo');
  const late = await p.locator('#dw-board .dw-bc.late li').allInnerTexts();
  ok(late.some(x => x.includes('توصية متأخرة')) && late.some(x => x.includes('طلب بيانات')), 'overdue column lists the late recommendation and the late reply');
  ok((await p.locator('#dw-board .dw-bc.wait li').allInnerTexts()).some(x => x.includes('تكليف بانتظار الاعتماد')), 'awaiting-approval column lists the assignment in review');
  ok(await p.evaluate(() => window.__assignments().some(a => a.id === 'A2')), 'follow-up office sees assignments issued by the general administration');
  await p.click('li.dt-du [data-dw-open="gm-fo|1|dat"]'); await p.waitForTimeout(300);
  ok((await p.locator('.dw-tw tbody tr').first().innerText()).includes('لم يحن موعده') || (await p.locator('.dw-tw tbody tr').first().innerText()).includes('متأخر'), 'required data item shows its state for the current period');
  await p.click('[data-dw-rcv="D1"]'); await p.fill('#dw-f-sender', 'إدارة المبيعات'); await p.click('[data-dw="save"]'); await p.waitForTimeout(400);
  ok((await p.locator('.dw-tw').first().innerText()).includes('ورد في موعده'), 'registering the receipt marks the item received on time');
  ok(await p.locator('.dw-tw').nth(1).locator('tbody tr').count() === 1, 'receipt appears in the receipt log');
  await gotoUnit(p, 'gm-fo'); await p.click('li.dt-du [data-dw-open="gm-fo|10|io"]'); await p.waitForTimeout(300);
  ok((await p.locator('.dw-tw tbody tr').first().innerText()).includes('متأخر'), 'oversight letter past its reply date is flagged late');
  await p.click('.dw-tw tbody tr'); await p.fill('#dw-f-repliedAt', TD); await p.click('[data-dw="save"]'); await p.waitForTimeout(400);
  ok((await p.locator('.dw-tw tbody tr').first().innerText()).includes('تم الرد'), 'recording the reply date closes the item');
  await gotoUnit(p, 'gm-fo'); await p.click('li.dt-du [data-dw-open="gm-fo|8|bud"]'); await p.waitForTimeout(300);
  for (const [c, q, v] of [['شركة أ', '100', '1500'], ['شركة ب', '50', '700']]) { await p.click('[data-dw="add"]'); await p.fill('#dw-f-title', c); await p.fill('#dw-f-period', '2027'); await p.fill('#dw-f-qty', q); await p.fill('#dw-f-value', v); await p.click('[data-dw="save"]'); await p.waitForTimeout(350); }
  ok((await p.locator('.dw-tot').innerText()).replace(/\s+/g, ' ').includes('150') && (await p.locator('.dw-tot').innerText()).includes('2,200'), 'budget lines add up (150 / 2,200)');
  // an existing application opened from the duty card: saving there is logged on the duty
  await gotoUnit(p, 'gm-fo'); await p.click('li.dt-du [data-dw-open="gm-fo|7|sales"]'); await p.waitForTimeout(300);
  await p.click('[data-dw="app"]'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => S.view) === 'sales' && await p.locator('.dw-ctx').count() === 1, 'application opens with the duty context bar');
  await p.click('[data-dw="ctx-follow"]'); await p.fill('#dw-f-note', 'روجعت مبيعات الأسبوع'); await p.click('[data-dw="save"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => [...window.__FAKEDB.duty_work.values()].some(x => x.k === 'follow' && x.tool === 'sales' && x.unit === 'gm-fo' && x.duty === 7)), 'follow-up is logged on duty 7');
  ok(s.errors.length === 0, 'no console errors (follow-up office) ' + s.errors.slice(0, 3).join(' | '));
  await s.browser.close();
  // customer service ticket saved in a duty context by the western department
  s = await login('w@test.ly', base()); p = s.page; await gotoUnit(p, 'w'); await p.click('li.dt-du [data-dw-open="w|7|cs"]'); await p.waitForTimeout(300);
  await p.click('[data-dw="app"]'); await p.waitForTimeout(400);
  await p.evaluate(() => write('tickets', 'tk1', { no: '2026/1', customer: 'زبون', subject: 'شكوى', date: TODAY_ISO, status: 'جديد' }, true)); await p.waitForTimeout(400);
  const lk = await p.evaluate(() => [...window.__FAKEDB.duty_work.values()].find(x => x.k === 'app'));
  ok(lk && lk.link.col === 'tickets' && lk.link.id === 'tk1' && lk.unit === 'w' && lk.duty === 7 && lk.tool === 'cs', 'a save inside the application is linked to the duty automatically');
  ok(await p.evaluate(() => !('duty' in window.__FAKEDB.tickets.get('tk1'))), 'the application record itself is not altered');
  await p.click('[data-dw="ctx-end"]'); await p.evaluate(() => write('tickets', 'tk2', { no: '2026/2', customer: 'x', subject: 'y', date: TODAY_ISO, status: 'جديد' }, true)); await p.waitForTimeout(300);
  ok(await p.evaluate(() => [...window.__FAKEDB.duty_work.values()].filter(x => x.k === 'app').length) === 1, 'after ending the context nothing more is linked');
  // command palette and global search
  await p.evaluate(() => window.__dw.openTool('w', 9, 'log')); await p.waitForTimeout(200);
  await p.click('[data-dw="add"]'); await p.fill('#dw-f-title', 'مذكرة الصيانة الفريدة'); await p.click('[data-dw="save"]'); await p.waitForTimeout(400);
  await p.evaluate(() => window.__palette('الصيانة الفريدة')); await p.waitForTimeout(250);
  ok((await p.locator('#cp-list').innerText()).includes('مذكرة الصيانة الفريدة'), 'command palette finds the work entry');
  await p.fill('#cp-q', 'التقرير الشهري'); await p.waitForTimeout(250);
  ok((await p.locator('#cp-list').innerText()).includes('التقرير الشهري لجهتي'), 'command palette offers the periodic reports');
  await p.keyboard.press('Escape'); await p.fill('#gq', 'الصيانة الفريدة'); await p.waitForTimeout(500);
  ok(await p.locator('#gres [data-dw-go]').count() === 1, 'global search finds the work entry');
  ok(s.errors.length === 0, 'no console errors (context) ' + s.errors.slice(0, 3).join(' | '));
  await s.browser.close();
  // sub-unit sees the assignment addressed to it
  s = await login('tr@test.ly', d3); p = s.page; await p.waitForTimeout(300);
  ok(await p.evaluate(() => { const L = window.__assignments().map(a => a.id); return L.includes('A3') && !L.includes('A2'); }), 'area unit sees the assignment addressed to it and nothing else');
  await s.browser.close();

  // ---- 4. viewer: read-only
  s = await login('wv@test.ly', data); p = s.page; await gotoUnit(p, 'w'); await p.click('li.dt-du [data-dw-open="w|9|log"]'); await p.waitForTimeout(300);
  ok(await p.locator('[data-dw="add"]').count() === 0, 'viewer has no add button');
  ok(s.errors.length === 0, 'no console errors (viewer) ' + s.errors.slice(0, 3).join(' | '));
  await s.browser.close();

  // ---- 5. English + dark
  s = await login('w@test.ly', data, { lang: 'en', theme: 'dark' }); p = s.page; await gotoUnit(p, 'w');
  ok((await p.locator('#dw-board').innerText()).includes('Required today'), 'English workspace');
  await p.click('li.dt-du [data-dw-open="w|1|tgt"]'); await p.waitForTimeout(300);
  ok((await p.locator('.dw-th h2').innerText()) === 'Targets & performance', 'English tool page');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/tool-en-dark.png', fullPage: true });
  ok(s.errors.length === 0, 'no console errors (English, dark) ' + s.errors.slice(0, 3).join(' | '));
  await s.browser.close();
  console.log(fails ? `DUTYWORK FAILED (${fails})` : 'DUTYWORK OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
