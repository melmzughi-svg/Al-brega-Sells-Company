/* Periodic reports tab: daily / weekly / monthly / annual built from recorded work, sample figures equal to a manual
   count of the seeded records, every figure opens its records, roll-up from the units below, preparation → review by
   the unit head → approval, the approved report is locked against later data, text-only notes, archive with search,
   Excel (+ Power BI) and the official Arabic PDF, sales figures by mapped region, explicit “no work recorded”,
   scope, English + dark. Ends with PERIODIC OK. */
const { open } = require('./harness');
const fs = require('fs');
const SHOTS = process.env.SHOTS || '';
const roles = { 'tr@test.ly': { role: 'editor', name: 'مشرف طرابلس', unit: 'gm-fo-tr' }, 'head@test.ly': { role: 'editor', name: 'مسؤول الوحدة', unit: 'gm-fo-tr' }, 'trv@test.ly': { role: 'viewer', name: 'TRV', unit: 'gm-fo-tr' },
  'fo@test.ly': { role: 'editor', name: 'رئيس المكتب', unit: 'gm-fo' }, 'br@test.ly': { role: 'editor', name: 'BR', unit: 'gm-fo-br' }, 'w@test.ly': { role: 'editor', name: 'W', unit: 'w' }, 'gm@test.ly': { role: 'editor', name: 'GM', unit: 'gm' }, 'ad@test.ly': { role: 'admin', name: 'AD' } };
const iso = d => d.toISOString().slice(0, 10), addD = (s, n) => { const x = new Date(s + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
const now = new Date(), TD = iso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
const M = TD.slice(0, 7), M1 = M + '-01', PM = addD(M1, -1).slice(0, 7), YR = TD.slice(0, 4);
const inMonth = d => d.slice(0, 7) === M;
const wk = d => addD(d, -new Date(d + 'T00:00:00Z').getUTCDay());
const P = ['gm-fo', 'gm-fo-tr'];
const E = (id, duty, date, o) => [id, Object.assign({ unit: 'gm-fo-tr', path: P, duty, tool: 'log', title: 'بند ' + id, date, status: 'done', by: 'tr@test.ly', byName: 'مشرف طرابلس', ts: date + 'T09:00:00Z', log: [] }, o || {})];
function seed() {
  const dw = Object.fromEntries([E('a1', 1, TD), E('a2', 1, M1), E('a3', 1, M1), E('a4', 3, TD, { note: 'معوق: نقص البيانات' }), E('a5', 4, M1),
    E('p1', 1, PM + '-10'), E('p2', 2, PM + '-11'),
    E('i1', 3, M1, { tool: 'iss', title: 'توصية لم تُنفَّذ', cat: 'توصية', status: 'open', due: M1 }),
    E('t1', 5, M1, { tool: 'tgt', title: 'مبيعات البنزين', period: M, target: 200, actual: 150, uom: 'م³', reason: 'نقص الإمداد' }),
    ['f1', { unit: 'gm-fo', path: ['gm-fo'], duty: 5, tool: 'log', title: 'عمل المكتب', date: TD, status: 'done', by: 'fo@test.ly', byName: 'رئيس المكتب', ts: TD + 'T09:00:00Z', log: [] }],
    ['x1', { unit: 'w', path: ['w'], duty: 1, tool: 'log', title: 'سر الغربية', date: TD, status: 'done', by: 'w@test.ly', byName: 'W', ts: TD + 'T09:00:00Z', log: [] }]]);
  const assignments = { A1: { no: 'T-1', title: 'تكليف منجز', fromUnit: 'gm-fo', toUnit: 'gm-fo', subUnit: 'gm-fo-tr', dutyUnit: 'gm-fo-tr', duty: '3', status: 'done', progress: 100, start: M1, due: addD(M1, 9), createdAt: M1 + 'T08:00:00Z', doneAt: addD(M1, 5) + 'T08:00:00Z', createdBy: 'fo@test.ly',
    log: [{ ts: M1 + 'T08:00:00Z', by: 'fo@test.ly', act: 'create' }, { ts: addD(M1, 4) + 'T08:00:00Z', by: 'tr@test.ly', act: 'submit' }, { ts: addD(M1, 5) + 'T08:00:00Z', by: 'fo@test.ly', act: 'approve' }] } };
  return { roles, config: { main: { t1: 90, t2: 60, t3: 30 }, dutywork: { heads: { 'gm-fo-tr': 'head@test.ly' }, regions: { 'gm-fo-tr': { rgn: ['طرابلس'], wn: [] } } } }, contracts: {}, needs: {}, batches: {}, extensions: {}, letters: {}, companies: {}, tickets: {}, notices: {}, records: {}, assignments, duties: {}, duty_work: dw, reports: {} };
}
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const login = (email, data, o) => open(Object.assign({ user: { email, displayName: roles[email].name }, data }, o || {}));
const openRep = async (page, u, k, ref) => { await page.evaluate(([u, k, ref]) => window.__periodic.open(u, k, ref), [u, k, ref || TD]); await page.waitForTimeout(350); };
const model = page => page.evaluate(() => { const m = S.pr.cur.m; return { c: m.c, pc: m.pc, cov: m.cov, tot: m.tot, late: m.late, empty: m.empty, d: m.duties.map(d => d.c), asg: m.asg, subs: m.subs.map(s => [s.u, s.c]), roll: m.roll, months: (m.months || []).map(x => x.c), targets: m.targets, refs: m.R.all.length }; });
(async () => {
  const data = seed();
  // the manual count of the seed for this month: 5 log + 1 issue + 1 target = 7 work entries, + 3 assignment moves = 10
  const monthWork = Object.values(data.duty_work).filter(e => e.unit === 'gm-fo-tr' && inMonth(e.date)).length;
  const todayWork = Object.values(data.duty_work).filter(e => e.unit === 'gm-fo-tr' && e.date === TD).length + data.assignments.A1.log.filter(l => l.ts.slice(0, 10) === TD).length;
  const weekWork = Object.values(data.duty_work).filter(e => e.unit === 'gm-fo-tr' && wk(e.date) === wk(TD)).length + data.assignments.A1.log.filter(l => wk(l.ts.slice(0, 10)) === wk(TD)).length;
  let s = await login('tr@test.ly', data), p = s.page;
  await openRep(p, 'gm-fo-tr', 'm');
  let m = await model(p);
  ok(m.c === monthWork + 3 && m.c === 10, `monthly figure equals the manual count (${m.c} = ${monthWork} entries + 3 assignment moves)`);
  ok(m.d.join() === '3,0,5,1,1', 'per-duty figures match the records: ' + m.d.join());
  ok(m.pc === 2, 'previous month = 2');
  ok(m.cov === 4 && m.tot === 5, `coverage in the period 4/5 (${m.cov}/${m.tot})`);
  ok(m.asg.done === 1 && m.asg.onTime === 100 && m.asg.cycle === 5, 'assignment done on time, 5 days from issue to approval');
  ok(m.late === 1, 'one overdue item (the open recommendation)');
  ok(m.targets.length === 1 && m.targets[0].pct === 75, 'target indicator 150 / 200 = 75 %');
  ok(m.refs === m.c, 'every counted item has a source record behind it');
  await p.locator('.pr-ks .pr-k').first().locator('.pr-num').click(); await p.waitForTimeout(250);
  ok(await p.locator('#dlg tr[data-pr-ref]').count() === 10, 'the figure opens its 10 records');
  await p.locator('#dlg tr[data-pr-ref]').first().click(); await p.waitForTimeout(400);
  ok(await p.evaluate(() => !!S.dt.ui.tool || document.querySelector('.drawer[data-dt]') != null || dlg.open), 'a record in the list opens its source');
  await p.evaluate(() => { if (dlg.open) dlg.close(); closeDrawer(); });
  await openRep(p, 'gm-fo-tr', 'm');
  ok((await p.locator('.pr-sheet').innerText()).includes('مهام لم يُسجَّل عليها عمل في الفترة'), 'monthly lists duties without recorded work');
  ok(await p.locator('.pr-bars .pr-bar').count() === 6, 'trend chart of six months');
  // sales figures need the region mapping
  await p.evaluate(([M1]) => { const st = window.__cx.ST.sales; st.loaded = true; st.err = ''; st.rows = [{ d: M1, mo: M1, rgn: 'طرابلس', wn: 'مستودع طرابلس', p: 'بنزين', pn: 'بنزين', u: 'م³', q: 120, c: '1', cn: 'ز' }, { d: M1, mo: M1, rgn: 'بنغازي', wn: 'مستودع بنغازي', p: 'بنزين', pn: 'بنزين', u: 'م³', q: 900, c: '2', cn: 'ز2' }]; render(); }, [M1]); await p.waitForTimeout(250);
  const opsTxt = await p.locator('.pr-op').first().innerText();
  ok(opsTxt.includes('بنزين') && opsTxt.includes('120') && !opsTxt.includes('900') && !opsTxt.includes('1,020'), 'sales of the mapped region only (120, not the other region)');
  // daily, weekly, annual
  await openRep(p, 'gm-fo-tr', 'd'); m = await model(p);
  ok(m.c === todayWork, `daily figure equals today’s records (${m.c})`);
  ok((await p.locator('.pr-sheet').innerText()).includes('ملاحظات ومعوقات مسجّلة في الفترة') && (await p.locator('.pr-sheet').innerText()).includes('نقص البيانات'), 'daily shows the obstacles recorded today');
  await openRep(p, 'gm-fo-tr', 'w'); m = await model(p);
  ok(m.c === weekWork, `weekly figure equals this week’s records (${m.c})`);
  await openRep(p, 'gm-fo-tr', 'y'); m = await model(p);
  const yearWork = Object.values(data.duty_work).filter(e => e.unit === 'gm-fo-tr' && e.date.slice(0, 4) === YR).length + 3;
  ok(m.c === yearWork && m.months.reduce((a, b) => a + b, 0) === yearWork && m.months.length === 12, `annual: 12 months adding up to the year total (${m.c})`);
  const yt = await p.locator('.pr-sheet').innerText();
  ok(yt.includes('المستهدفات المحققة') && yt.includes('أبرز الإنجازات') && yt.includes('التحديات') && yt.includes('مستهدف مقترح للسنة القادمة'), 'annual sections: targets achieved, achievements, challenges, proposed targets');
  await openRep(p, 'gm-fo-tr', 'm', '2024-02-10');
  ok((await p.locator('.pr-none').innerText()).includes('لا يوجد عمل مسجّل في هذه الفترة') && await p.locator('.pr-ks').count() === 0, 'a period without data says so and shows no zeros');
  // ---- workflow: prepare → review → approve → locked
  await openRep(p, 'gm-fo-tr', 'm');
  ok(await p.locator('[data-pr="approve"],[data-pr="review"]').count() === 0, 'preparer has no review or approve button');
  await p.fill('#pr-notes', 'ملاحظة المُعِدّ <b>نص</b>'); await p.fill('#pr-recs', 'توصية'); await p.click('[data-pr="save"]'); await p.waitForTimeout(400);
  let r = await p.evaluate(() => window.__FAKEDB.reports.get('gm-fo-tr_m_' + TODAY_ISO.slice(0, 7)));
  ok(r && r.status === 'draft' && r.by === 'tr@test.ly' && r.path.join() === 'gm-fo,gm-fo-tr' && r.notes.includes('ملاحظة'), 'draft saved with the preparer and the text notes');
  await p.click('[data-pr="submit"]'); await p.waitForTimeout(500);
  r = await p.evaluate(() => window.__FAKEDB.reports.get('gm-fo-tr_m_' + TODAY_ISO.slice(0, 7)));
  ok(r.status === 'review' && JSON.parse(r.snap).c === 10, 'submitted: a fixed copy with the figures is stored');
  ok(await p.locator('#pr-notes').evaluate(e => e.readOnly), 'notes are read-only after submitting');
  ok(await p.locator('[data-pr="save"],[data-pr="submit"],[data-pr="review"],[data-pr="approve"]').count() === 0, 'preparer cannot act on a submitted report');
  const dbAfter = await p.evaluate(() => ({ reports: Object.fromEntries(window.__FAKEDB.reports), dw: Object.fromEntries(window.__FAKEDB.duty_work) }));
  await s.browser.close();
  const d2 = seed(); d2.reports = dbAfter.reports; d2.duty_work = dbAfter.dw;
  s = await login('head@test.ly', d2); p = s.page; await p.evaluate(() => { S.dt.ui.unit = 'gm-fo-tr'; S.dt.ui.tab = 'guide'; go('duties'); }); await p.waitForTimeout(400);
  ok((await p.locator('#dw-board .dw-bc.wait').innerText()).includes('التقرير الشهري'), 'the report awaiting review shows on the workspace board');
  await p.locator('#dw-board .dw-bc.wait [data-pr-open]').first().click(); await p.waitForTimeout(400);
  ok(await p.locator('[data-pr="review"]').count() === 1 && await p.locator('[data-pr="approve"]').count() === 0, 'unit head can review, not approve');
  await p.click('[data-pr="review"]'); await p.waitForTimeout(400);
  const db3 = await p.evaluate(() => Object.fromEntries(window.__FAKEDB.reports)); await s.browser.close();
  ok(db3['gm-fo-tr_m_' + M].status === 'reviewed' && db3['gm-fo-tr_m_' + M].reviewedBy === 'head@test.ly', 'review recorded in the head’s name');
  const d3 = seed(); d3.reports = db3; d3.duty_work = dbAfter.dw;
  let pdfPage = null;
  s = await login('fo@test.ly', d3, { onPopup: pg => { pdfPage = pg; } }); p = s.page; await openRep(p, 'gm-fo-tr', 'm');
  ok(await p.locator('[data-pr="approve"]').count() === 1, 'the unit above can approve');
  await p.click('[data-pr="approve"]'); await p.waitForTimeout(400);
  ok((await p.locator('.pr-st').innerText()).includes('معتمد ومقفل'), 'approved and locked');
  ok(await p.locator('[data-pr="save"],[data-pr="submit"],[data-pr="unlock"]').count() === 0, 'no edit action on a locked report (unlock is for the administrator)');
  // later data does not change the approved report, but does change the live view of the unit
  await p.evaluate(([TD]) => window.__fs().collection('duty_work').doc('late1').set({ unit: 'gm-fo-tr', path: ['gm-fo', 'gm-fo-tr'], duty: 2, tool: 'log', title: 'بند لاحق', date: TD, status: 'done', by: 'tr@test.ly', byName: 'x', ts: TD + 'T10:00:00Z', log: [] }), [TD]); await p.waitForTimeout(500);
  m = await model(p);
  ok(m.c === 10 && m.d.join() === '3,0,5,1,1', 'approved report keeps its figures after later data (' + m.c + ')');
  ok(await p.evaluate(() => window.__periodic.build('gm-fo-tr', 'm', TODAY_ISO).c) === 11, 'a live rebuild would have counted the later entry (11)');
  await p.locator('.pr-ks .pr-k').first().locator('.pr-num').click(); await p.waitForTimeout(250);
  ok(await p.locator('#dlg tr[data-pr-ref]').count() === 10, 'figures of the locked report still open their records');
  await p.evaluate(() => dlg.close());
  // roll-up: the office report contains the unit below
  await openRep(p, 'gm-fo', 'm'); m = await model(p);
  ok(m.subs.some(x => x[0] === 'gm-fo-tr' && x[1] === 11) && m.roll.c === m.c + 11, 'office report rolls up the area unit (11) into its total');
  ok((await p.locator('.pr-sheet').innerText()).includes('معتمد ومقفل'), 'roll-up shows the status of the unit’s report');
  // archive with search
  await p.click('[data-pr="archive"]'); await p.waitForTimeout(250);
  ok(await p.locator('tr[data-pr-open]').count() === 1, 'archive lists the saved report');
  await p.fill('#pr-aq', 'لا يطابق شيئًا'); await p.waitForTimeout(500); ok(await p.locator('tr[data-pr-open]').count() === 0, 'archive search filters out');
  await p.fill('#pr-aq', M); await p.waitForTimeout(500); ok(await p.locator('tr[data-pr-open]').count() === 1, 'archive search by period finds it');
  await p.locator('tr[data-pr-open]').click(); await p.waitForTimeout(350);
  ok((await p.locator('.pr-hd h2').innerText()).includes('طرابلس'), 'opening from the archive shows the report');
  // Excel (+ Power BI + other formats) through the existing export mechanism
  ok(await p.locator('.pr-acts .bi-grp [data-pr="xlsx"]').count() === 1 && await p.locator('.pr-acts .bi-grp .bi-btn').count() >= 1, 'Excel button carries the Power BI / other formats group');
  const sheets = await p.evaluate(() => { let cap = null; const o = saveXlsx; saveXlsx = (sh, fn) => { cap = { names: sh.map(x => x[0]), rows: sh.map(x => x[1].length), fn }; }; document.querySelector('[data-pr="xlsx"]').click(); saveXlsx = o; return cap; });
  ok(sheets && sheets.names.includes('الملخص') && sheets.names.includes('السجلات') && sheets.rows[sheets.names.indexOf('السجلات')] === 10, 'Excel workbook: summary, duties and the 10 source records');
  // official PDF: Arabic, right-to-left, header, approval box
  await p.evaluate(() => { window.print = () => {}; }); await p.click('[data-pr="pdf"]'); await p.waitForTimeout(900);
  ok(!!pdfPage, 'PDF window opened');
  if (pdfPage) { const info = await pdfPage.evaluate(() => ({ dir: document.documentElement.dir, lang: document.documentElement.lang, t: document.body.innerText, w: document.querySelector('.sig') ? document.querySelectorAll('.sig > div').length : 0 }));
    ok(info.dir === 'rtl' && info.lang === 'ar', 'PDF document is Arabic, right-to-left');
    ok(info.t.includes('التقرير الشهري') && info.t.includes('وحدة') && info.t.includes('تاريخ الإصدار') && info.t.includes('الفترة'), 'official header: unit, period, issue date');
    ok(info.w === 3 && info.t.includes('مشرف طرابلس') && info.t.includes('مسؤول الوحدة') && info.t.includes('رئيس المكتب'), 'approval box names the preparer, the reviewer and the approver');
    ok(info.t.includes('<b>نص</b>'), 'notes are printed as text, markup is not interpreted');
    await pdfPage.emulateMedia({ media: 'print' }); const buf = await pdfPage.pdf({ format: 'A4', printBackground: true }); ok(buf.length > 20000, 'PDF renders (' + buf.length + ' bytes)');
    if (SHOTS) { fs.writeFileSync(SHOTS + '/report.pdf', buf); await pdfPage.emulateMedia({ media: 'screen' }); await pdfPage.setViewportSize({ width: 900, height: 1270 }); await pdfPage.screenshot({ path: SHOTS + '/report-pdf.png', fullPage: true }); } }
  if (SHOTS) await p.screenshot({ path: SHOTS + '/monthly.png', fullPage: true });
  ok(s.errors.length === 0, 'no console errors (approver) ' + s.errors.slice(0, 3).join(' | '));
  const db4 = await p.evaluate(() => Object.fromEntries(window.__FAKEDB.reports)); await s.browser.close();
  // ---- administrator can revoke with a reason; scope of other users
  const d4 = seed(); d4.reports = db4;
  s = await login('ad@test.ly', d4); p = s.page; await openRep(p, 'gm-fo-tr', 'm');
  await p.click('[data-pr="unlock"]'); await p.click('[data-pr="do-return"]'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => window.__FAKEDB.reports.get('gm-fo-tr_m_' + TODAY_ISO.slice(0, 7)).status) === 'approved', 'revoking needs a written reason');
  await p.fill('#pr-why', 'خطأ في الفترة'); await p.click('[data-pr="do-return"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => window.__FAKEDB.reports.get('gm-fo-tr_m_' + TODAY_ISO.slice(0, 7)).status) === 'draft', 'administrator revoked the approval');
  await openRep(p, 'gm', 'm'); m = await model(p);
  ok(m.subs.some(x => x[0] === 'gm-fo-tr') && m.subs.some(x => x[0] === 'w') && m.subs.some(x => x[0] === 'gm-fo'), 'general administration report rolls up every unit');
  ok(s.errors.length === 0, 'no console errors (administrator) ' + s.errors.slice(0, 3).join(' | '));
  await s.browser.close();
  s = await login('br@test.ly', d4); p = s.page; await openRep(p, 'gm-fo-br', 'm');
  ok(await p.evaluate(() => [...S.pr.list.values()].length === 0 && ![...S.dw.list.values()].some(x => x.unit !== 'gm-fo-br')), 'a sibling unit loads none of the other unit’s reports or work');
  ok(await p.locator('#pr-unit option').count() === 1, 'unit picker offers only the user’s scope');
  await p.evaluate(() => { const st = window.__cx.ST.sales; st.loaded = true; st.err = ''; st.rows = [{ d: TODAY_ISO.slice(0, 7) + '-01', rgn: 'طرابلس', wn: 'م', p: 'بنزين', pn: 'بنزين', u: 'م³', q: 5 }]; render(); }); await p.waitForTimeout(250);
  ok((await p.locator('.pr-sheet').innerText()).includes('لم تُربط المنطقة بعد'), 'an unmapped unit says “region not mapped yet” instead of figures');
  await s.browser.close();
  s = await login('trv@test.ly', d4); p = s.page; await openRep(p, 'gm-fo-tr', 'm');
  ok(await p.locator('.pr-btns button').count() === 0 && await p.locator('#pr-notes').evaluate(e => e.readOnly), 'viewer reads the report and cannot prepare it');
  await s.browser.close();
  // ---- follow-up board of the six main departments (general manager / board member)
  const d5 = seed(); d5.roles['bd@test.ly'] = { role: 'viewer', name: 'عضو المجلس', unit: 'board' }; roles['bd@test.ly'] = d5.roles['bd@test.ly'];
  d5.reports = Object.assign({}, d5.reports, { ['w_d_' + TD]: { unit: 'w', path: ['w'], kind: 'd', period: TD, from: TD, to: TD, status: 'review', by: 'w@test.ly', byName: 'W', createdAt: TD + 'T10:00:00Z', submittedAt: TD + 'T10:00:00Z', updatedAt: TD + 'T10:00:00Z', snap: '', log: [] } });
  s = await login('bd@test.ly', d5); p = s.page; await openRep(p, 'gm', 'd');
  await p.click('[data-pr="board"]'); await p.waitForTimeout(300);
  ok(await p.locator('.pr-bd tbody tr').count() === 6, 'board lists the six main departments');
  const br = await p.evaluate(td => window.__periodic.boardRows(td).map(r => [r.u, r.cells.map(c => c.st + ':' + c.c).join()]), TD);
  const bw = br.find(r => r[0] === 'w')[1].split(','), bf = br.find(r => r[0] === 'gm-fo')[1].split(','), be = br.find(r => r[0] === 'e')[1].split(',');
  ok(bw[0] === 'review:1', 'department w: daily report sent, one work item today (' + bw[0] + ')');
  ok(bf[0] === 'none:' + (todayWork + 1), 'follow-up office: not sent, counts its own work and its units’ (' + bf[0] + ')');
  ok(be.every(x => x === 'none:0'), 'department with no work and no report shows so');
  ok((await p.locator('.pr-ks .pr-k').first().innerText()).replace(/\s+/g, '').includes('1/6'), 'summary: 1 of 6 sent the daily report');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/board.png', fullPage: true });
  await p.locator('[data-pr-cell="w|d"]').click(); await p.waitForTimeout(350);
  ok(await p.evaluate(() => S.pr.ui.view === 'build' && S.pr.cur.m.unit === 'w' && S.pr.cur.m.kind === 'd'), 'a cell opens that department’s report');
  ok(s.errors.length === 0, 'no console errors (board) ' + s.errors.slice(0, 3).join(' | '));
  ok(await p.locator('.pr-q').count() === 0, 'a read-only member sees the board without the entry form');
  await s.browser.close();
  // the department's assignee records today's work and opens the daily report from the same screen
  s = await login('w@test.ly', d5); p = s.page; await openRep(p, 'w', 'd');
  await p.click('[data-pr="board"]'); await p.waitForTimeout(300);
  ok(await p.locator('.pr-bd tbody tr').count() === 1 && await p.locator('#pr-qu').count() === 0, 'the assignee sees only his own department');
  await p.click('[data-pr="qsave"]'); await p.waitForTimeout(150);
  ok((await p.locator('#pr-qerr').innerText()).length > 0, 'an empty item is refused');
  await p.selectOption('#pr-qd', '3'); await p.selectOption('#pr-qa', 'w-fol'); await p.fill('#pr-qt', 'متابعة توزيع اليوم'); await p.fill('#pr-qn', 'دون معوقات');
  await p.click('[data-pr="qsave"]'); await p.waitForTimeout(500);
  const nw = await p.evaluate(() => [...window.__FAKEDB.duty_work.values()].filter(e => e.title === 'متابعة توزيع اليوم'));
  ok(nw.length === 1 && nw[0].unit === 'w' && nw[0].duty === 3 && nw[0].tool === 'log' && nw[0].about === 'w-fol' && nw[0].path.join() === 'w' && nw[0].by === 'w@test.ly' && nw[0].date === TD, 'the item is saved on the chosen duty of the department');
  ok((await p.evaluate(td => window.__periodic.boardRows(td)[0].cells[0].c, TD)) === 2, 'the daily count rises to 2');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/assignee.png', fullPage: true });
  await p.locator('.pr-q [data-pr-cell="w|d"]').click(); await p.waitForTimeout(350);
  ok(await p.evaluate(() => S.pr.cur.m.unit === 'w' && S.pr.cur.m.kind === 'd' && S.pr.cur.m.duties[2].c === 1), 'the daily report shows the new item under its duty');
  ok(s.errors.length === 0, 'no console errors (assignee) ' + s.errors.slice(0, 3).join(' | '));
  await s.browser.close();
  s = await login('tr@test.ly', d5); p = s.page; await openRep(p, 'gm-fo-tr', 'd');
  ok(await p.locator('[data-pr="board"]').count() === 0, 'a unit account does not see the follow-up board');
  await s.browser.close();
  // ---- English + dark
  s = await login('fo@test.ly', d3, { lang: 'en', theme: 'dark' }); p = s.page; await openRep(p, 'gm-fo-tr', 'm');
  const en = await p.locator('#dt-body').innerText();
  ok(en.includes('Monthly report') && en.includes('Work items recorded') && en.includes('Preparer’s notes'), 'English report');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/monthly-en-dark.png', fullPage: true });
  ok(s.errors.length === 0, 'no console errors (English, dark) ' + s.errors.slice(0, 3).join(' | '));
  await s.browser.close();
  console.log(fails ? `PERIODIC FAILED (${fails})` : 'PERIODIC OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
