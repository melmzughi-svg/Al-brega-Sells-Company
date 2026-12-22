/* Fuel needs analysis (Data & Quantities Analysis Unit): the worked example of the committee's technical annex
   (40 vehicles × 3,000 km × 15 L/100 km + 2 × 100 kW × 6 h × 30 d × 0.27 L/kWh = 27,720 L; +10 % = 30,492; a 60,000 L
   request deviates 116 % → referred for audit, provisional quota 30,492), the classification thresholds, the heat-rate
   method with IPCC calorific values, station variance (F8/F9), the field-survey template round trip through the import
   reader, save/replace in Firestore, supply balance (F1, F4, F5, F18–F20), Excel export with the Power BI button,
   entity and company reports, permissions (viewer, other department), XSS, English + dark. */
const { open } = require('./harness');
const path = require('path');
const SHOTS = process.env.SHOTS || '';
const roles = { 'an@test.ly': { role: 'editor', name: 'AN', unit: 'gm-rep-a' }, 'v@test.ly': { role: 'viewer', name: 'V', unit: 'gm-rep-a' }, 'w@test.ly': { role: 'editor', name: 'W', unit: 'w' }, 'gm@test.ly': { role: 'editor', name: 'GM', unit: 'gm' } };
const near = (a, b, tol) => Math.abs(a - b) <= (tol == null ? Math.max(0.5, Math.abs(b) * 1e-6) : tol);
const out = {};
const EX = { name: 'جهة عامة تجريبية', sector: 'gov', region: 'طرابلس', product: 'diesel', period: '2026-11', request: 60000, docs: true,
  lines: [{ k: 'veh', cat: 'car', label: 'سيارات الخدمة', n: 40, a: 3000, rate: 15 }, { k: 'gen', label: 'مولدا المبنى', n: 2, kw: 100, h: 6, d: 30, lf: 1, rate: 0.27 }] };
async function put(page, name, b64) { await page.setInputFiles('#fu-file', { name, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(b64, 'base64') }); await page.waitForTimeout(900); }
(async () => {
  const data = { roles, config: { main: { t1: 90, t2: 60, t3: 30 } } };
  { const { browser, page, errors } = await open({ user: { email: 'an@test.ly', displayName: 'AN' }, data, theme: process.env.THEME || 'light' });
    out.inApps = await page.evaluate(() => !!window.__appIcon && VIEWS.some(v => v.id === 'fuel') && ORG_TASKS['gm-rep-a'].includes('fuel') && /fuel/.test(document.getElementById('view').innerHTML));
    // --- the engine: the annex worked example
    const R = await page.evaluate(ex => { const r = window.__fuel.calc(ex); return { need: r.need, needM: r.needM, dev: r.dev, cls: r.cls, approved: r.approved, excess: r.excess, lines: r.lines.map(l => [l.f, Math.round(l.q)]), t: r.tonnes }; }, EX);
    out.example = near(R.need, 27720) && near(R.needM, 30492) && Math.round(R.dev) === 116 && R.cls === 'audit' && near(R.approved, 30492) && near(R.excess, 60000 - 30492)
      && R.lines[0][0] === 'F7' && R.lines[0][1] === 18000 && R.lines[1][0] === 'F10' && R.lines[1][1] === 9720 && near(R.t, 27720 * 0.84 / 1000, 0.01);
    // thresholds: matching < 5 %, adjustable 5–15 %, audit > 15 % or without documents; capped quota for military
    out.classes = await page.evaluate(ex => { const F = window.__fuel; const w = r => F.calc(Object.assign({}, ex, { request: r })).cls;
      const nd = F.calc(Object.assign({}, ex, { request: 28000, docs: false })); const low = F.calc(Object.assign({}, ex, { request: 20000 }));
      const cap = F.calc({ name: 'x', sector: 'mil', product: 'diesel', period: '2026-11', request: 999, lines: [{ k: 'fixed', a: 5000 }] });
      return w(28000) === 'match' && w(30000) === 'adjust' && w(32000) === 'audit' && nd.cls === 'audit' && low.cls === 'match' && low.approved === 20000 && cap.cls === 'cap' && cap.approved === 5000; }, EX);
    // default rates are the midpoints of the annex ranges; a line without a rate uses them
    out.defaultRates = await page.evaluate(() => { const F = window.__fuel; const q = l => F.lineQty(l, 'diesel').q;
      return near1(q({ k: 'veh', cat: 'car', n: 10, a: 1000 }), 10 * 1000 * 10 / 100) && near1(q({ k: 'veh', cat: 'truck', n: 1, a: 1000 }), 350) && near1(q({ k: 'gen', n: 1, kw: 100, h: 10, d: 1 }), 100 * 10 * 0.75 * 0.275) && near1(q({ k: 'crop', a: 100 }), 9000) && near1(q({ k: 'mar', n: 2, kw: 50, h: 10 }), 2 * 50 * 10 * 0.275);
      function near1(a, b) { return Math.abs(a - b) < 1e-6; } });
    // heat-rate method (F6) with the IPCC 2006 NCV: 100 MWh × 11,300 kJ/kWh ÷ 43,000 kJ/kg ÷ 1000 = 26.28 t → litres at 0.84
    out.heatRate = await page.evaluate(() => { const F = window.__fuel; const q = F.lineQty({ k: 'pw', cat: 'turbD', a: 100, hr: 11300 }, 'diesel').q; const t = 100000 * 11300 / 43000 / 1000; return Math.abs(q - t * 1000 / 0.84) < 1 && Math.abs(F.lineQty({ k: 'pw', cat: 'steam', a: 10, rate: 0.275 }, 'hfo').q - 2750) < 1e-6; });
    // station: sales = closing − opening meter (F8); variance = (received + opening − closing stock) − sales (F9) → audit when above 0.5 %
    out.station = await page.evaluate(() => { const F = window.__fuel; const r = F.calc({ name: 's', sector: 'station', product: 'gasoline', period: '2026-11', request: 100000, lines: [{ k: 'st', m0: 1000000, m1: 1100000, rcv: 101000, s0: 20000, s1: 19000 }] });
      const ok = F.calc({ name: 's', sector: 'station', product: 'gasoline', period: '2026-11', request: 100000, lines: [{ k: 'st', m0: 1000000, m1: 1100000, rcv: 100200, s0: 20000, s1: 20000 }] });
      return r.need === 100000 && r.st.v === 2000 && Math.abs(r.st.vp - 2) < 1e-9 && r.cls === 'audit' && ok.st.ok && ok.cls === 'match'; });
    // international flights are separated from the domestic need (F13)
    out.aviation = await page.evaluate(() => { const r = window.__fuel.calc({ name: 'a', sector: 'avi', product: 'jet', period: '2026-11', request: 50000, lines: [{ k: 'avi', n: 10, rate: 3000 }, { k: 'avi', n: 5, rate: 4000, intl: true }] }); return r.need === 30000 && r.intl === 20000; });
    // --- the page: empty state, then the form
    await page.evaluate(() => go('fuel')); await page.waitForTimeout(700);
    out.emptyState = await page.evaluate(() => !!document.querySelector('.sm-empty [data-fu="new"]'));
    out.powerBiImport = await page.evaluate(() => !!document.querySelector('#view [data-fu="import"] + .bi-btn[data-bi="imp"]'));
    await page.click('#view .sm-acts [data-fu="new"]'); await page.waitForTimeout(400);
    await page.fill('#dlg [data-fu-e="name"]', EX.name); await page.fill('#dlg [data-fu-e="region"]', 'طرابلس'); await page.fill('#dlg [data-fu-e="request"]', '60000');
    const setL = async (i, k, v) => page.fill(`#dlg [data-fu-l="${k}"][data-i="${i}"]`, String(v));
    await setL(0, 'n', 40); await setL(0, 'a', 3000); await setL(0, 'rate', 15); await setL(1, 'n', 2); await setL(1, 'kw', 100); await setL(1, 'h', 6); await setL(1, 'd', 30); await setL(1, 'lf', 1); await setL(1, 'rate', 0.27);
    await page.waitForTimeout(200);
    out.liveCalc = await page.evaluate(() => /27,720|27٬720|27.720/.test(document.querySelector('#dlg .fu-live').textContent.replace(/‏/g, '')) && /محالة للتدقيق/.test(document.querySelector('#dlg .fu-live').textContent));
    await page.click('#dlg [data-fu="save"]'); await page.waitForTimeout(1200);
    out.saved = await page.evaluate(() => { const l = window.__FBLOG.filter(x => x[0] === 'set' && x[1] === 'fuel_needs').pop(); return !!l && /^e_/.test(l[2]) && l[3].kind === 'entity' && l[3].request === 60000 && l[3].lines.length === 2 && l[3].updatedBy === 'an@test.ly' && l[3].createdBy === 'an@test.ly' && typeof l[3].lines[0].n === 'number'; });
    out.logged = await page.evaluate(() => window.__FBLOG.some(l => l[0] === 'set' && l[1] === 'log' && l[3].col === 'fuel_needs' && /جهة عامة تجريبية/.test(l[3].summary)));
    out.detailOpened = await page.evaluate(() => { const t = document.getElementById('dlg').textContent; return document.getElementById('dlg').open && /F17/.test(t) && /116/.test(t) && /30,492|30٬492/.test(t.replace(/‏/g, '')); });
    // entity report opens a print window
    let popup = null; page.context().on('page', p => { popup = p; });
    await page.click('#dlg [data-fu="print-ent"]'); await page.waitForTimeout(900);
    out.entityReport = !!popup && /تقرير احتياج الوقود/.test(await popup.title()) && /F16/.test(await popup.content()) && /30,492|30٬492/.test((await popup.content()).replace(/‏/g, ''));
    if (popup) { if (SHOTS) await popup.screenshot({ path: path.join(SHOTS, 'fuel-entity-report-ar.png'), fullPage: true }); await popup.close(); popup = null; }
    await page.click('#dlg [data-act="close-dlg"]'); await page.waitForTimeout(400);
    out.kpis = await page.evaluate(() => document.querySelectorAll('#view .fu-kpi').length === 8 && /محالة للتدقيق/.test(document.getElementById('view').textContent));
    out.reading = await page.evaluate(() => document.querySelectorAll('#view .sm-ins li').length >= 3);
    out.orgCard = await page.evaluate(() => /تحليل احتياج الوقود/.test(recPanel('gm-rep-a')) && /تحليل احتياج الوقود/.test(recPanel('gm-rep')));
    // --- template round trip: download the template, fill it with three entities in three sectors, import, save
    const dl = page.waitForEvent('download').then(d => d.suggestedFilename());
    await page.click('#view [data-fu="template"]'); out.templateFile = /^Fuel-needs-survey-template\.xlsx$/.test(await dl);
    const b64 = await page.evaluate(async () => {
      const m = '2026-11'; const rows = [
        { 'الجهة': 'مستشفى المدينة', 'القطاع': 'المستشفيات والمياه والاتصالات', 'المنطقة': 'بنغازي', 'المنتج': 'ديزل', 'الشهر': m, 'الطلب المقدم': 20000, 'المستندات': 'نعم', 'نوع النشاط': 'مولدات', 'الوصف': 'مولدات الطوارئ', 'العدد': 3, 'القدرة ك.و': 250, 'الساعات': 4, 'الأيام': 30, 'معامل الحمل': 0.75, 'المعدل': 0.28 },
        { 'الجهة': '', 'الشهر': m, 'نوع النشاط': 'مركبات', 'الوصف': 'سيارات إسعاف', 'الفئة': 'حافلة', 'العدد': 6, 'المقدار': 2500, 'المعدل': 20 },
        { 'الجهة': 'شركة الكهرباء — محطة الزاوية', 'القطاع': 'الشركة العامة للكهرباء', 'المنطقة': 'الزاوية', 'المنتج': 'وقود ثقيل', 'الشهر': m, 'الطلب المقدم': 3000000, 'المستندات': 'لا', 'نوع النشاط': 'وحدة توليد', 'الفئة': 'محطة بخارية', 'المقدار': 9000, 'المعدل': 0.275 },
        { 'الجهة': 'مزارع الجفارة', 'القطاع': 'وزارة الزراعة', 'المنطقة': 'الجفارة', 'المنتج': 'ديزل', 'الشهر': m, 'الطلب المقدم': 50000, 'المستندات': 'نعم', 'نوع النشاط': 'محاصيل', 'المقدار': 400, 'المعدل': 90, 'الأيام': 1 },
        { 'الجهة': 'مزارع الجفارة', 'الشهر': m, 'نوع النشاط': 'مضخات ري', 'العدد': 10, 'القدرة ك.و': 30, 'الساعات': 5, 'الأيام': 30, 'المعدل': 0.27 }];
      const b = buildXlsx([['المسح الميداني', rows]]); const u8 = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); });
    await put(page, 'المسح-الميداني.xlsx', b64);
    out.review = await page.evaluate(() => { const t = document.getElementById('dlg').textContent; return /مراجعة ملف المسح الميداني/.test(t) && document.querySelectorAll('#dlg tbody tr').length === 3; });
    const P = await page.evaluate(() => { const P = window.__fuel.FU.pending; const by = n => P.ents.find(e => e.name.includes(n)); const h = by('مستشفى'), k = by('الكهرباء'), z = by('الجفارة');
      const F = window.__fuel; return { h: { sector: h.sector, lines: h.lines.length, cat: h.lines[1].cat, need: F.calc(h).need }, k: { sector: k.sector, product: k.product, docs: k.docs, cls: F.calc(k).cls, need: F.calc(k).need }, z: { sector: z.sector, need: F.calc(z).need, cls: F.calc(z).cls } }; });
    out.parsed = P.h.sector === 'health' && P.h.lines === 2 && P.h.cat === 'bus' && near(P.h.need, 3 * 250 * 4 * 30 * 0.75 * 0.28 + 6 * 2500 * 20 / 100)
      && P.k.sector === 'power' && P.k.product === 'hfo' && P.k.docs === false && P.k.cls === 'audit' && near(P.k.need, 9000 * 1000 * 0.275)
      && P.z.sector === 'agri' && near(P.z.need, 400 * 90 + 10 * 30 * 5 * 30 * 0.27) && P.z.cls === 'match';
    await page.click('#dlg [data-fu="save-import"]'); await page.waitForTimeout(1800);
    out.importSaved = await page.evaluate(() => window.__fuel.FU.ents.length === 4 && window.__FBLOG.filter(x => x[0] === 'set' && x[1] === 'fuel_needs' && x[3].kind === 'entity').length === 4);
    // importing the same entity again for the same month and product replaces it (no duplicates)
    await put(page, 'المسح-الميداني.xlsx', b64); out.replaceWarn = await page.evaluate(() => /3 جهة موجودة/.test(document.getElementById('dlg').textContent));
    await page.click('#dlg [data-fu="save-import"]'); await page.waitForTimeout(1500);
    out.noDuplicates = await page.evaluate(() => window.__fuel.FU.ents.length === 4);
    // filters and the list tab
    await page.selectOption('#view [data-fu-f="cls"]', 'audit'); await page.waitForTimeout(500);
    out.filterAudit = await page.evaluate(() => { const A = window.__fuel.agg(window.__fuel.filtered()); return A.n === 2 && A.cls.audit === 2; });
    await page.click('#view [data-fu="clear"]'); await page.waitForTimeout(400);
    await page.click('#view [data-fu-tab="list"]'); await page.waitForTimeout(400);
    out.listTab = await page.evaluate(() => document.querySelectorAll('#view tbody tr[data-fu-open]').length === 4 && /الإجمالي/.test(document.querySelector('#view tfoot').textContent));
    await page.click('#view th[data-fu-sort="name"]'); await page.waitForTimeout(300);
    out.sorted = await page.evaluate(() => document.querySelector('#view th[data-fu-sort="name"]').getAttribute('aria-sort') === 'ascending');
    // --- methodology: thresholds, rates and prices saved as one settings document
    await page.click('#view [data-fu-tab="method"]'); await page.waitForTimeout(400);
    out.methodTab = await page.evaluate(() => { const t = document.getElementById('view').textContent; return /IRES/.test(t) && /JODI/.test(t) && /IPCC 2006/.test(t) && /OIML R117/.test(t) && document.querySelectorAll('#view .fu-formulas li').length === 21 && document.querySelectorAll('#view [data-fu-rate]').length === window.__fuel.REF_RATES.length; });
    await page.fill('#view [data-fu-set="margin"]', '12'); await page.fill('#view [data-fu-price="diesel"]', '800'); await page.fill('#view [data-fu-rate="car"]', '11');
    await page.click('#view [data-fu="save-cfg"]'); await page.waitForTimeout(800);
    out.cfgSaved = await page.evaluate(() => { const l = window.__FBLOG.filter(x => x[0] === 'set' && x[1] === 'fuel_needs' && x[2] === 'settings').pop(); return !!l && l[3].margin === 12 && l[3].price.diesel === 800 && l[3].rates.car === 11 && l[3].rates.truck === 35 && l[3].updatedBy === 'an@test.ly'; });
    out.marginApplied = await page.evaluate(ex => { const r = window.__fuel.calc(ex); return Math.abs(r.needM - 27720 * 1.12) < 0.01 && Math.abs(r.approved - 27720 * 1.12) < 0.01; }, EX);
    // --- supply balance (tonnes): F1, F4, F5, F18, F19, F20
    await page.click('#view [data-fu-tab="supply"]'); await page.waitForTimeout(400);
    await page.click('#view [data-fu="sup-new"]'); await page.waitForTimeout(300);
    await page.fill('#dlg [data-fu-s="m"]', '2026-11'); await page.selectOption('#dlg [data-fu-s="product"]', 'diesel');
    const sv = { refinery: 100000, imports: 400000, exports: 0, bunkers: 5000, stock0: 50000, stock1: 60000, price: 800 };
    for (const k in sv) await page.fill(`#dlg [data-fu-s="${k}"]`, String(sv[k]));
    await page.click('#dlg [data-fu="save-sup"]'); await page.waitForTimeout(1000);
    out.supplySaved = await page.evaluate(() => { const l = window.__FBLOG.filter(x => x[0] === 'set' && x[1] === 'fuel_needs' && x[2] === 'supply_2026-11_diesel').pop(); return !!l && l[3].kind === 'supply' && l[3].imports === 400000 && l[3].m === '2026-11' && l[3].product === 'diesel'; });
    const SC = await page.evaluate(() => { const F = window.__fuel; const s = F.FU.supply.find(x => x.id === 'supply_2026-11_diesel'); const X = F.supplyCalc(s, F.results()); const c = F.cfg();
      const Rs = F.results().filter(R => R.prod === 'diesel' && R.e.period === '2026-11'); const needT = Rs.reduce((a, R) => a + R.tonnes, 0), apprT = Rs.reduce((a, R) => a + R.approvedT, 0);
      return { X, needT, apprT, loss: c.lossPct, days: c.daysCover }; });
    const apparent = 100000 + 400000 - 0 - 5000 - (60000 - 50000), loss = SC.needT * SC.loss / 100, total = SC.needT + loss, target = total / 30 * SC.days, importReq = SC.apprT + loss + target - 60000 - 100000;
    out.supplyMath = near(SC.X.apparent, apparent) && near(SC.X.leak, apparent - total, 0.01) && near(SC.X.leakPct, (apparent - total) * 100 / apparent, 0.001) && near(SC.X.target, target, 0.01) && near(SC.X.importReq, importReq, 0.01) && near(SC.X.saving, (400000 - Math.max(0, importReq)) * 800, 1);
    out.supplyTable = await page.evaluate(() => /F1/.test(document.querySelector('#view thead').textContent) && document.querySelectorAll('#view tbody tr').length === 1);
    // --- export (Excel + Power BI button) and the company report
    await page.click('#view [data-fu-tab="dash"]'); await page.waitForTimeout(500);
    out.powerBiExport = await page.evaluate(() => !!document.querySelector('#view [data-fu="export"] + .bi-btn[data-bi="exp"]'));
    const dl2 = page.waitForEvent('download').then(d => d.suggestedFilename());
    await page.click('#view [data-fu="export"]'); out.exportFile = /^Fuel-needs-.*\.xlsx$/.test(await dl2);
    const sheets = await page.evaluate(() => { const S0 = saveXlsx; let got = null; saveXlsx = async (sheets) => { got = sheets.map(([n, r]) => [n, r.length, Object.keys(r[0] || {})]); }; window.__fuel.exportXlsx(); saveXlsx = S0; return got; });
    out.exportSheets = sheets.length === 7 && sheets[1][1] === 4 && sheets[1][2].includes('الحصة المعتمدة') && sheets[2][2].includes('المعادلة') && sheets[6][1] === 1;
    await page.click('#view [data-fu="report"]'); await page.waitForTimeout(1000);
    out.companyReport = !!popup && /تقرير الاحتياج الفعلي/.test(await popup.title()) && /الملخص التنفيذي/.test(await popup.content()) && /ميزان التوريد/.test(await popup.content()) && /المحالة للتدقيق/.test(await popup.content());
    if (popup) { if (SHOTS) await popup.screenshot({ path: path.join(SHOTS, 'fuel-company-report-ar.png'), fullPage: true }); await popup.close(); }
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'fuel-dashboard-' + (process.env.THEME || 'light') + '.png'), fullPage: true });
    out.errors = errors.filter(e => !/favicon|manifest|fonts/.test(e));
    await browser.close(); }
  // a viewer of the unit reads but cannot add; another department cannot read saved data yet can analyse a file on the device
  const saved = { 'e_1': Object.assign({ kind: 'entity', createdBy: 'an@test.ly', updatedBy: 'an@test.ly', by: 'AN', at: '2026-11-09T10:00:00Z', status: 'draft', notes: '', ref: '', contact: '' }, EX) };
  { const { browser, page } = await open({ user: { email: 'v@test.ly', displayName: 'V' }, data: Object.assign({}, data, { fuel_needs: saved }) });
    await page.evaluate(() => go('fuel')); await page.waitForTimeout(800);
    out.viewerReads = await page.evaluate(() => /جهة عامة تجريبية/.test(document.getElementById('view').textContent) && !document.querySelector('#view [data-fu="new"]') && !document.querySelector('#view [data-fu="edit"]'));
    await page.click('#view tr[data-fu-open]'); await page.waitForTimeout(300);
    out.viewerNoEdit = await page.evaluate(() => document.getElementById('dlg').open && !document.querySelector('#dlg [data-fu="edit"]') && !!document.querySelector('#dlg [data-fu="print-ent"]'));
    await browser.close(); }
  { const { browser, page } = await open({ user: { email: 'w@test.ly', displayName: 'W' }, data, fail: { fuel_needs: { n: 5, code: 'permission-denied', col: true } } });
    await page.evaluate(() => go('fuel')); await page.waitForTimeout(800);
    out.otherDenied = await page.evaluate(() => /لا تملك صلاحية قراءة/.test(document.getElementById('view').textContent) && !document.querySelector('#view [data-fu="new"]') && !!document.querySelector('#view [data-fu="import"]'));
    const b64 = await page.evaluate(async () => { const b = buildXlsx([['المسح الميداني', [{ 'الجهة': 'جهة', 'القطاع': 'الوزارات والجهات العامة', 'المنتج': 'ديزل', 'الشهر': '2026-11', 'الطلب المقدم': 1000, 'المستندات': 'نعم', 'نوع النشاط': 'مركبات', 'العدد': 5, 'المقدار': 1000, 'المعدل': 10 }]]]); const u8 = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); });
    await put(page, 'x.xlsx', b64);
    out.deniedLocal = await page.evaluate(async () => { const noSave = !document.querySelector('#dlg [data-fu="save-import"]'); document.querySelector('#dlg [data-fu="view-local"]').click(); await new Promise(r => setTimeout(r, 600)); return noSave && /عرض مؤقت/.test(document.getElementById('view').textContent) && document.querySelectorAll('#view .fu-kpi').length === 8; });
    await browser.close(); }
  // a gm editor may write (the section's parent); stored XSS payloads render as text
  { const X = t => `"'><img src=x data-p="${t}" onerror="window.__xss=(window.__xss||0)+1">`;
    const bad = { 'e_x': Object.assign({}, saved.e_1, { name: X('n'), region: X('r'), notes: X('no'), ref: X('ref'), contact: X('c'), by: X('by'), lines: [{ k: 'veh', cat: 'car', label: X('l'), n: 1, a: 1, rate: 1 }] }) };
    const { browser, page } = await open({ user: { email: 'gm@test.ly', displayName: 'GM' }, data: Object.assign({}, data, { fuel_needs: bad }) });
    await page.evaluate(() => go('fuel')); await page.waitForTimeout(800);
    out.gmCanEdit = await page.evaluate(() => !!document.querySelector('#view [data-fu="new"]'));
    await page.click('#view tr[data-fu-open]'); await page.waitForTimeout(300); await page.click('#dlg [data-fu="edit"]'); await page.waitForTimeout(300); await page.click('#dlg [data-act="close-dlg"]'); await page.waitForTimeout(200);
    await page.click('#view [data-fu-tab="list"]'); await page.waitForTimeout(300);
    out.noXss = await page.evaluate(() => !window.__xss && !document.querySelector('img[src="x"]'));
    await browser.close(); }
  // English + dark
  { const { browser, page } = await open({ user: { email: 'an@test.ly', displayName: 'AN' }, data: Object.assign({}, data, { fuel_needs: saved }), lang: 'en', theme: 'dark' });
    await page.evaluate(() => go('fuel')); await page.waitForTimeout(800);
    out.english = await page.evaluate(() => { const t = document.getElementById('view').textContent; return /Fuel needs analysis of consuming entities/.test(t) && /Referred for audit/.test(t) && /Approved quotas/.test(t); });
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'fuel-dashboard-en-dark.png'), fullPage: true });
    await page.click('#view [data-fu-tab="method"]'); await page.waitForTimeout(300);
    out.englishMethod = await page.evaluate(() => /International standards applied/.test(document.getElementById('view').textContent));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'fuel-method-en-dark.png'), fullPage: true });
    await browser.close(); }
  console.log(JSON.stringify(out, null, 1));
  const bad = Object.entries(out).filter(([k, v]) => k === 'errors' ? v.length : v !== true);
  if (bad.length) { console.log('FAILED', bad.map(b => b[0]).join(', ')); process.exit(1); }
  console.log('FUEL OK');
})().catch(e => { console.error(e); process.exit(1); });
