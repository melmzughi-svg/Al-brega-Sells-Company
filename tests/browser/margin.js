/* Profit margin dashboard: Sales_Report import from the margin page (saved with the sales-analysis data), quantities in m³,
   prices edited on the board with an effective date (history, log), two price lists (local LYD / foreign currency × rate),
   profit and margin match a hand calculation, price list import, simulator and calculator, foreign customer toggle,
   permissions (another department cannot read; a viewer cannot edit), English + dark. */
const { open } = require('./harness');
const path = require('path');
const SHOTS = process.env.SHOTS || '';
const roles = { 'ca@test.ly': { role: 'editor', name: 'CA', unit: 'ca' }, 'v@test.ly': { role: 'viewer', name: 'V', unit: 'ca' }, 'w@test.ly': { role: 'editor', name: 'W', unit: 'w' } };
const MAKE = `(function(){
  const P=[['16291','غاز البترول المسال','اسطوانة'],['33500','بنزين ممتاز 95','لتر'],['44347','وقود الديزل','لتر']];
  const C=[];for(let i=0;i<20;i++)C.push([String(120000+i*37),'محطة وقود '+(i+1)]);
  let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
  window.__pmBook=(months,seed)=>{s=seed||7;const rows=[];months.forEach(([y,m])=>{const mm=String(m).padStart(2,'0');
    C.forEach((c,ci)=>P.forEach((p,pi)=>{if(rnd()<.3)return;rows.push({'المنطقة رقم':1,'المنطقة':'المنطقة الغربية','الشهر':y+'-'+mm,'رقم المستودع':String(11+ci%2),'المستودع':ci%2?'مستودع طرابلس':'مستودع الزاوية','رقم الحساب':c[0],'اسم الزبون':c[1],'TRNSFR_THRU':2,'رمز المنتج':p[0],'اسم المنتج':p[1],'PACK_CD':1,'الوحدة':p[2],'إجمالي الكمية':Math.round(pi?5000+rnd()*90000:20+rnd()*500)})}))});return rows};
  window.__pmXlsx=async(name,sheet,rows)=>{const b=buildXlsx([[sheet,rows]]);const u8=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<u8.length;i+=8192)s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));return btoa(s)};
})()`;
async function put(page, name, b64) { await page.setInputFiles('#pm-file', { name, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(b64, 'base64') }); await page.waitForTimeout(900); }
const out = {};
/* these checks cover the quick mode (prices and the sales report); the full Brega model is tests/browser/margin-econ.js */
const quick = page => page.evaluate(() => { const b = document.querySelector('[data-pm-tab="prices"]'); if (b) b.click(); });
const near = (a, b) => Math.abs(a - b) <= Math.max(0.02, Math.abs(b) * 1e-6);
(async () => {
  const data = { roles, config: { main: { t1: 90, t2: 60, t3: 30 } } };
  { const { browser, page, errors } = await open({ user: { email: 'ca@test.ly', displayName: 'CA' }, data, theme: process.env.THEME || 'light' });
    await page.evaluate(MAKE);
    out.inApps = await page.evaluate(() => !!window.__appIcon && VIEWS.some(v => v.id === 'margin') && ORG_TASKS.ca.includes('margin'));
    // the company's product types: densities per type, kerosene kept, marine fuel added, service types never converted
    out.productTypes = await page.evaluate(() => { const F = window.FuelUnits, t = (n, u) => F.toM3(10, u || 'طن', '', n);
      const ok = (n, d) => { const x = t(n); return !!x && x.d === d; };
      return ok('بيع البنزين', 740) && ok('بيع وقود الديزل', 835) && ok('بيع منتج غاز مسال', 540) && ok('بيع منتج الزيت الثقيل', 970) && ok('بيع وقود السفن', 890) && ok('كيروسين', 800)
        && ['تقديم خدمات', 'صيانة', 'نقل وتشغيل', 'توريد منتجات نفطية'].every(n => t(n, 'لتر') === null) && t('وقود الديزل', 'لتر').q === 0.01; });
    await page.evaluate(() => go('margin')); await page.waitForTimeout(700); await quick(page);
    out.emptyState = await page.evaluate(() => !!document.querySelector('.sm-empty [data-pm="import"]'));
    out.powerBiImport = await page.evaluate(() => !!document.querySelector('#view [data-pm="import"] + .bi-btn[data-bi="imp"]'));
    // Sales_Report through the margin page
    const f = await page.evaluate(async () => { const rows = __pmBook([[2026, 8], [2026, 9]], 11); return { b64: await __pmXlsx('Sales_Report', 'Sales_Report', rows), n: rows.length }; });
    await put(page, 'Sales_Report_20261105.xlsx', f.b64);
    out.salesReview = await page.evaluate(() => /مراجعة ملف تحليل المبيعات/.test(document.getElementById('dlg').textContent));
    await page.click('#dlg [data-pm="save-sales"]'); await page.waitForTimeout(1500);
    out.savedToSales = await page.evaluate(n => window.__cx.ST.sales.rows.length === n && window.__FBLOG.some(l => l[0] === 'set' && l[1] === 'sales_report' && l[3].kind === 'batch'), f.n);
    out.unpricedBanner = await page.evaluate(() => /بلا تكلفة أو سعر/.test(document.querySelector('#view .banner.warn').textContent));
    out.m3Units = await page.evaluate(() => /م³/.test(document.querySelector('.pm-units').textContent) && /اسطوانة/.test(document.querySelector('.pm-units').textContent));
    // edit prices on the board (diesel + gasoline per m³, LPG per cylinder), effective from Aug 1st
    await page.click('#view [data-pm="edit"]'); await page.waitForTimeout(400);
    const set = async (p, k, v) => page.fill(`[data-pm-in="${p}"][data-k="${k}"]`, String(v));
    await set('44347', 'cost', 120); await set('44347', 'loc', 150); await set('44347', 'fx', 40);
    await set('33500', 'cost', 130); await set('33500', 'loc', 150); await set('33500', 'fx', 45);
    await set('16291', 'cost', 8); await set('16291', 'loc', 10); await set('16291', 'fx', 3);
    await page.fill('#pm-eff', '2026-08-01'); await page.fill('#pm-rate', '4.8'); await page.fill('#pm-target', '15'); await page.fill('#pm-min', '5'); await page.fill('#pm-why', 'قرار رقم 12');
    await page.click('#view [data-pm="save-prices"]'); await page.waitForTimeout(900);
    out.savedPrices = await page.evaluate(() => { const l = window.__FBLOG.filter(x => x[0] === 'set' && x[1] === 'margin' && x[2] === 'prices').pop(); return !!l && l[3].products.length === 3 && l[3].rates[0].rate === 4.8 && l[3].updatedBy === 'ca@test.ly' && l[3].products.every(p => p.h[0].from === '2026-08-01' && p.h[0].why === 'قرار رقم 12'); });
    out.priceLog = await page.evaluate(() => window.__FBLOG.some(l => l[0] === 'set' && l[1] === 'log' && l[3].col === 'margin' && /وقود الديزل/.test(l[3].summary) && /150/.test(l[3].summary)));
    out.noBanner = await page.evaluate(() => !document.querySelector('#view .banner.warn'));
    // hand calculation, all local: diesel/gasoline litres → m³
    const calc = await page.evaluate(() => { const P = { '44347': [120, 150], '33500': [130, 150], '16291': [8, 10] }; let rev = 0, cogs = 0;
      window.__cx.ST.sales.rows.forEach(r => { const q = r.u === 'لتر' ? r.q / 1000 : r.q; rev += q * P[r.p][1]; cogs += q * P[r.p][0]; }); return { rev, cogs, gp: rev - cogs }; });
    const A = await page.evaluate(() => { const a = window.__pm.agg(window.__pm.rowsAll()); return { rev: a.rev, cogs: a.cogs, gp: a.gp, m: a.m }; });
    out.profitMatches = near(A.gp, calc.gp) && near(A.rev, calc.rev);
    out.marginMatches = near(A.m, calc.gp * 100 / calc.rev);
    out.kpis = await page.evaluate(() => document.querySelectorAll('#view .an-kpis .kpi').length === 10);
    out.reading = await page.evaluate(() => document.querySelectorAll('#view .sm-ins li').length >= 4);
    out.chart = await page.evaluate(() => document.querySelectorAll('#view .sm-col').length === 2);
    out.powerBiExport = await page.evaluate(() => !!document.querySelector('#view [data-pm="export"] + .bi-btn[data-bi="exp"]'));
    // foreign customer: priced at fx × rate
    const c0 = await page.evaluate(() => document.querySelector('#view [data-pm-fx]').dataset.pmFx);
    await page.click(`#view [data-pm-fx="${c0}"]`); await page.waitForTimeout(800);
    out.foreignSaved = await page.evaluate(c => { const l = window.__FBLOG.filter(x => x[0] === 'set' && x[1] === 'margin').pop(); return l[3].foreign.includes(c); }, c0);
    const calc2 = await page.evaluate(c => { const P = { '44347': [120, 150, 40], '33500': [130, 150, 45], '16291': [8, 10, 3] }; let gp = 0, fx = 0;
      window.__cx.ST.sales.rows.forEach(r => { const q = r.u === 'لتر' ? r.q / 1000 : r.q; const f = r.c === c; const pr = f ? P[r.p][2] * 4.8 : P[r.p][1]; gp += q * (pr - P[r.p][0]); if (f) fx += q * P[r.p][2]; }); return { gp, fx }; }, c0);
    const A2 = await page.evaluate(() => { const a = window.__pm.agg(window.__pm.rowsAll()); return { gp: a.gp, fx: a.fxRev }; });
    out.foreignMath = near(A2.gp, calc2.gp) && near(A2.fx, calc2.fx) && calc2.fx > 0;
    // a later price (Sep 1st) applies to September only
    await page.click('#view [data-pm="edit"]'); await page.waitForTimeout(300);
    await set('44347', 'loc', 180); await page.fill('#pm-eff', '2026-09-01'); await page.click('#view [data-pm="save-prices"]'); await page.waitForTimeout(800);
    out.effective = await page.evaluate(() => { const r = window.__pm.rowsAll(); const a = r.find(x => x.p === '44347' && x.d.startsWith('2026-08')), b = r.find(x => x.p === '44347' && x.d.startsWith('2026-09')); return +window.__pm.priceAt('44347', a.d).loc === 150 && +window.__pm.priceAt('44347', b.d).loc === 180; });
    await page.click('#view [data-pm-hist="44347"]'); await page.waitForTimeout(300);
    out.history = await page.evaluate(() => document.querySelectorAll('#dlg tbody tr').length === 2); await page.click('#dlg [data-act="close-dlg"]');
    // simulator + calculator
    await page.fill('#pm-sim-chg', '10'); await page.waitForTimeout(200);
    out.simulator = await page.evaluate(() => document.querySelectorAll('#pm-sim-out > div').length === 8 && /\+/.test(document.getElementById('pm-sim-out').textContent));
    await page.fill('#pm-c-cost', '100'); await page.fill('#pm-c-m', '20'); await page.fill('#pm-c-price', '125'); await page.waitForTimeout(200);
    out.calculator = await page.evaluate(() => { const t = document.getElementById('pm-calc-out').textContent; return /125/.test(t) && /25%/.test(t) && /20%/.test(t); });
    // Brega / River / Corporation shares as in the fuel report (Aug 2026): every customer here is a fuel station (own-retail channel),
    // so the Corporation keeps its distribution-company share (gasoline 0, diesel −0.005/L) and Brega the rest; the foreign customer: 0.0689/L, no River
    const br = await page.evaluate(c => { const P = window.__pm; let b = 0, rv = 0, n = 0, amt = 0;
      P.rowsAll().forEach(r => { const x = P.line(r); if (!x.ok || r.u !== 'م³') return; const L = r.q * 1000, d = /ديزل/.test(r.pn);
        const riv = x.fx ? 0 : L * (d ? 0.025 : 0.02), bb = x.fx ? L * 0.0689 : x.rev - riv - L * (d ? -0.005 : 0); b += bb; rv += riv; n += x.rev - bb - riv; amt += x.rev; });
      const a = P.agg(P.rowsAll()); return { b, rv, n, amt, ab: a.br.b, ar: a.br.riv, an: a.br.noc, aamt: a.br.amt, miss: a.br.miss.size }; }, c0);
    out.bregaShareMath = near(br.ab, br.b) && near(br.ar, br.rv) && near(br.an, br.n) && near(br.aamt, br.amt) && br.b > 0 && br.miss === 1;
    out.bregaKpis = await page.evaluate(() => /حصة شركة البريقة/.test(document.querySelector('#view .an-kpis').textContent) && /حصة المؤسسة الوطنية للنفط/.test(document.querySelector('#view .an-kpis').textContent) && /النهر/.test(document.querySelector('#view .an-kpis').textContent));
    // the report's own lines, reproduced exactly
    out.bregaReportLines = await page.evaluate(() => { const S = window.BregaShare, eq = (a, b) => Math.abs(a - b) < 0.01;
      const t = (x, B, R, N) => { const s = S.split(x); return s.ok && eq(s.brega, B) && eq(s.river, R) && eq(s.noc, N); };
      return t({ pn: 'بنزين', q: 6928000, u: 'لتر', amount: 1039200, ch: 'باقي الزبائن' }, 477339.2, 138560, 423300.8)
        && t({ pn: 'بنزين', q: 84360000, u: 'لتر', amount: 11810400, ch: 'محطات خاصة' }, 10123200, 1687200, 0)
        && t({ pn: 'بنزين', q: 582293000, u: 'لتر', amount: 51765847.7, ch: 'شركات التوزيع' }, 40119987.7, 11645860, 0)
        && t({ pn: 'الديزل', q: 27147000, u: 'لتر', amount: 4072050, ch: 'وزارة الدفاع' }, 1870428.3, 678675, 1522946.7)
        && t({ pn: 'الديزل', q: 9294500, u: 'لتر', amount: 1394175, ch: 'مبيعات مباشرة' }, 1208285, 232362.5, -46472.5)
        && t({ pn: 'كيروسين الطيران', q: 1445533, u: 'لتر', amount: 8226075.093, fx: true }, 99597.2237, 0, 8126477.8693)
        && t({ pn: 'كيروسين منزلي', q: 3210000, u: 'لتر', amount: 3466800 }, 221169, 64200, 3181431)
        && t({ pn: 'الزيت الثقيل', q: 80643906, u: 'لتر', amount: 2903180.616 }, 5556365.1234, 0, -2653184.5074)
        && t({ pn: 'أسطوانات 11', q: 16310, u: 'اسطوانة', amount: 6440.819, ch: 'شركات التوزيع' }, 38946.649, 4077.5, -36583.33)
        && t({ pn: 'أسطوانات 11', q: 812070, u: 'اسطوانة', amount: 1015087.5, ch: 'موزعي الغاز' }, 2633543.01, 203017.5, -1821473.01)
        && t({ pn: 'أسطوانات 15', q: 302024, u: 'اسطوانة', amount: 604048, ch: 'مبيعات مباشرة' }, 1054969.832, 75506, -526427.832)
        && t({ pn: 'الغاز المسال', q: 1510.3, u: 'طن', amount: 100434.95 }, 285748.76, 0, -185313.81)
        && !S.split({ pn: 'مياة النضائد', q: 20, u: 'لتر', amount: 46.742 }).ok; });
    // the General Accounts price structure (finance letter of 2026-12-20), per unit, markets 0 to 7: storage margin + distribution margin = Brega
    out.bregaPriceStructure = await page.evaluate(() => { const S = window.BregaShare, eq = (a, b) => Math.abs(a - b) < 0.00015;
      const t = (pn, u, price, ch, B, R, N) => { const s = S.split({ pn, q: 1, u, amount: price, ch }); return s.ok && eq(s.brega, B) && eq(s.river, R) && eq(s.noc, N); };
      return t('بنزين ممتاز', 'لتر', 0.14, 'own', 0.0689 + 0.0511, 0.02, 0) && t('وقود الديزل', 'لتر', 0.14, 'own', 0.0689 + 0.0511, 0.025, -0.005) && t('كيروسين منزلي', 'لتر', 0.08, 'own', 0.0689 + 0.0385, 0.02, -0.0474)
        && t('أسطوانة 11', 'اسطوانة', 1.25, 'own', 2.3879 + 0.8551, 0.25, -2.243) && t('أسطوانة 15', 'اسطوانة', 1.75, 'own', 2.3879 + 0.8551, 0.25, -1.743)
        && t('بنزين ممتاز', 'لتر', 0.15, 'std', 0.0689, 0.02, 0.0611) && t('وقود الديزل', 'لتر', 0.15, 'std', 0.0689, 0.025, 0.0561) && t('كيروسين منزلي', 'لتر', 0.09, 'std', 0.0689, 0.02, 0.0011)
        && t('أسطوانة 11', 'اسطوانة', 1.5, 'std', 2.3879, 0.25, -1.1379) && t('أسطوانة 15', 'اسطوانة', 2, 'std', 2.3879, 0.25, -0.6379) && t('الغاز المسال', 'كغ', 0.0665, 'std', 0.1892, 0, -0.1227)
        && t('بنزين ممتاز', 'لتر', 0.15, 'مبيعات مباشرة', 0.0689 + 0.0611, 0.02, 0) && t('كيروسين منزلي', 'لتر', 0.09, 'بيع مباشر', 0.0689 + 0.0484, 0.02, -0.0473) && t('أسطوانة 11', 'اسطوانة', 1.5, 'بيع مباشر', 2.3879 + 1.1051, 0.25, -2.243)
        && t('بنزين ممتاز', 'لتر', 0.0889, 'شركات التوزيع', 0.0689, 0.02, 0) && t('كيروسين منزلي', 'لتر', 0.0416, 'شركات التوزيع', 0.0689, 0.02, -0.0473) && t('أسطوانة 11', 'اسطوانة', 0.3949, 'شركات التوزيع', 2.3879, 0.25, -2.243)
        && t('الزيت الثقيل', 'لتر', 0.036, 'std', 0.0689, 0, -0.0329) && t('كيروسين منزلي', 'لتر', 1.08, 'std', 0.0689, 0.02, 0.9911) && t('وقود الديزل', 'م³', 150, 'الشركة العامة للكهرباء', 68.9, 25, 56.1)
        && t('بنزين ممتاز', 'لتر', 0.0611, 'self', 0, 0, 0.0611) && t('وقود الديزل', 'لتر', 0.0561, 'self', 0, 0, 0.0561); });
    // the invoice calculator
    await page.click('#view [data-brega="calc"]'); await page.waitForTimeout(300);
    // an empty calculator shows a hint, not «no rule for this product»; a typed product without a rule still says so
    const emptyTxt = await page.evaluate(() => document.getElementById('bs-out').textContent);
    await page.fill('#dlg [data-bs-k="pn"]', 'زيت محركات'); await page.waitForTimeout(150); const noRuleTxt = await page.evaluate(() => document.getElementById('bs-out').textContent);
    out.bregaCalcEmpty = !/لا توجد قاعدة/.test(emptyTxt) && !/خارج الحساب/.test(emptyTxt) && /اكتب المنتج/.test(emptyTxt) && /لا توجد قاعدة/.test(noRuleTxt) && /خارج الحساب/.test(noRuleTxt);
    await page.fill('#dlg [data-bs-k="pn"]', 'بنزين ممتاز'); await page.fill('#dlg [data-bs-k="q"]', '20000'); await page.fill('#dlg [data-bs-k="price"]', '0.15'); await page.waitForTimeout(200);
    out.bregaCalc = await page.evaluate(() => { const t = document.getElementById('bs-out').textContent.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^0-9]/g, ' '); const z = t.replace(/\s+/g, ''); return /137800/.test(z) && /40000/.test(z) && /122200/.test(z); });
    // choosing market 1 (contracted stations) moves the Corporation's part to Brega as the distribution margin: 3,000 − 400 − 0 = 2,600
    await page.selectOption('#bs-mk', '1s'); await page.waitForTimeout(200);
    out.bregaCalcMarket = await page.evaluate(() => { const z = document.getElementById('bs-out').textContent.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^0-9]/g, ''); return /260000/.test(z) && /40000/.test(z) && !/122200/.test(z); });
    await page.selectOption('#bs-mk', '6o'); await page.waitForTimeout(150);
    // a new rule (percent) applies from its date only; earlier months keep 0.0689 per litre
    await page.click('#dlg [data-brega="rule"]'); await page.waitForTimeout(300);
    await page.selectOption('#bs-mode', 'pct'); await page.fill('#bs-v', '6.89'); await page.fill('#bs-from', '2027-01-01'); await page.fill('#bs-why', 'اختبار');
    await page.click('#dlg [data-brega="save-rule"]'); await page.waitForTimeout(800);
    out.bregaRuleSaved = await page.evaluate(() => { const l = window.__FBLOG.filter(x => x[0] === 'set' && x[1] === 'margin' && x[2] === 'prices').pop(); const S = window.BregaShare;
      return !!l && l[3].brega.length === 1 && l[3].brega[0].mode === 'pct' && l[3].brega[0].v === 6.89 && S.ruleAt('2026-09-15').mode === 'L' && S.ruleAt('2026-09-15').v === 0.0689 && S.ruleAt('2027-02-01').mode === 'pct'
        && Math.abs(S.split({ pn: 'ديزل', q: 1000, u: 'لتر', amount: 150, date: '2027-02-01' }).brega - 10.335) < 1e-9 && window.__FBLOG.some(x => x[0] === 'set' && x[1] === 'log' && x[3].action === 'brega-share'); });
    // the reference price structure: every row adds up to its sale price, the calculator reproduces it, and the screen lists all markets
    out.bregaRefSums = await page.evaluate(() => { const S = window.BregaShare, R = S.REF, U = { L: 'لتر', cyl: 'اسطوانة', kg: 'كغ', m3: 'م³' }; let n = 0, bad = [];
      for (const m of S.structAt(R.date).markets) for (const r of m.rows) { n++; const sum = (r[4] || 0) + (r[5] || 0) + (r[6] || 0) + r[7]; if (Math.abs(sum - r[8]) > 0.00015) bad.push(m.k + ':' + r[1] + ':sum');
        const f = S.FAM.find(x => x.k === r[1]); const s = S.split({ pn: f.ar, q: 1, u: U[r[3]], amount: r[8], ch: m.ch, date: R.date });
        if (!s.ok || Math.abs(s.brega - ((r[4] || 0) + (r[5] || 0))) > 0.00015 || Math.abs(s.river - (r[6] || 0)) > 0.00015 || Math.abs(s.noc - r[7]) > 0.00015) bad.push(m.k + ':' + r[1] + ':split'); }
      const B = R.bulletin; for (const r of B.rows) if (Math.abs(r[2] * B.rate / r[3] - r[4]) > 0.0006) bad.push('bulletin:' + r[0]);
      const p1 = S.refPrice('بنزين ممتاز', '1s'), p2 = S.refPrice('أسطوانة 15', '6d'), p3 = S.refPrice('زيت محركات', '2');
      return bad.length ? bad.join(',') : n === 58 && p1.v === 0.14 && p1.u === 'لتر' && p2.v === 0.8949 && p2.u === 'اسطوانة' && p3 === null; });
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); }); await page.click('#view [data-brega="ref"]'); await page.waitForTimeout(300);
    out.bregaRefDlg = await page.evaluate(() => { const d = document.querySelector('#dlg .bs-ref'); if (!d) return false; const t = d.textContent; return d.querySelectorAll('table').length === 15 && /سوق 0/.test(t) && /سوق 7/.test(t) && /6\.5503/.test(t) && /969\.25/.test(t) && /190950/.test(t) && /0\.67/.test(t); });
    // markets 5 and 9: priced from the bulletin, 0.0689 to Brega, no River share in dollars or dinars
    out.bregaIntlMarkets = await page.evaluate(() => { const S = window.BregaShare, eq = (a, b) => Math.abs(a - b) < 1e-6, M = S.structAt('2026-12-22').markets, m5 = M.find(m => m.k === '5'), m9 = M.find(m => m.k === '9');
      const a = S.split({ pn: 'وقود الديزل', q: 1000, u: 'لتر', amount: 5264.4, ch: 'intl', date: '2026-12-22' }), b = S.split({ pn: 'وقود الديزل', q: 1000, u: 'لتر', amount: 5264.4, ch: 'std', date: '2026-12-22' }), j = S.refPrice('وقود الطائرات', '5', '2026-12-22');
      return m5.rows.length === 5 && m5.rows[0][8] === 4.8991 && eq(m5.rows[0][7], 4.8302) && m5.rows[1][8] === 1.023 && eq(m5.rows[4][8], 4.3887) && m9.rows.length === 3 && m9.rows[0][8] === 5.2644 && eq(m9.rows[2][7], 2.8829)
        && eq(a.brega, 68.9) && a.river === 0 && eq(a.noc, 5195.5) && eq(b.river, 25) && j.v === 4.8991 && /سوق 9/.test(document.querySelector('#dlg .bs-ref').textContent); });
    // the product filter and the indicator cards
    const kAll = await page.evaluate(() => document.querySelector('#dlg .rf-kpis').textContent);
    await page.selectOption('#rf-fam', 'diesel'); await page.waitForTimeout(250);
    out.bregaRefFilter = await page.evaluate((kAll) => { const d = document.querySelector('#dlg .bs-ref'), k = d.querySelector('.rf-kpis').textContent, T = [...d.querySelectorAll('table')];
      const mk = T.filter(x => /هامش التخزين/.test(x.textContent)); const rows = mk.reduce((n, x) => n + x.querySelectorAll('tbody tr').length, 0);
      return /6\.5503/.test(kAll) && /0\.0889 – 0\.1500/.test(kAll) && /4\.8991/.test(kAll) && document.querySelectorAll('#dlg .rf-kpis > div').length === 6
        && mk.length === 9 && rows === 11 && !/أسطوانة غاز 11/.test(mk.map(x => x.textContent).join('')) && /0\.0889 – 0\.1500/.test(k) && /0\.0511 – 0\.0611/.test(k) && /0\.0250/.test(k) && document.getElementById('rf-fam').value === 'diesel'; }, kAll);
    await page.screenshot({ path: '/tmp/f1.png' });
    await page.selectOption('#rf-fam', ''); await page.waitForTimeout(250);
    // editing the structure: a row that does not add up is refused; a valid change is saved with its effective date and leaves earlier days alone
    const lastCfg = () => page.evaluate(() => { const l = window.__FBLOG.filter(x => x[0] === 'set' && x[1] === 'margin' && x[2] === 'prices').pop(); return l ? { ref: (l[3].ref || []).length, bul: (l[3].bul || []).length } : null; });
    await page.click('#dlg [data-brega="ref-edit-s"]'); await page.waitForTimeout(250);
    await page.fill('#dlg [data-rf="from"]', '2027-03-01'); await page.fill('#dlg [data-rf="why"]', 'مراسلة اختبار 1/2027'); await page.fill('#dlg [data-rf="s|2|3|4"]', '0.20');
    await page.click('#dlg [data-brega="ref-save"]'); await page.waitForTimeout(400);
    const refused = await page.evaluate(() => (document.getElementById('rf-err') || {}).textContent || ''); const rc0 = await lastCfg();
    await page.fill('#dlg [data-rf="s|2|3|3"]', '0.1111'); await page.click('#dlg [data-brega="ref-save"]'); await page.waitForTimeout(800); const rc1 = await lastCfg();
    out.bregaRefEdit = await page.evaluate(([refused, rc0, rc1]) => { const S = window.BregaShare, eq = (a, b) => Math.abs(a - b) < 1e-6;
      const a = S.split({ pn: 'بنزين ممتاز', q: 1, u: 'لتر', amount: 0.2, ch: 'std', date: '2027-03-05' }), b = S.split({ pn: 'بنزين ممتاز', q: 1, u: 'لتر', amount: 0.15, ch: 'std', date: '2026-12-20' });
      return /القطاع العام/.test(refused) && rc0.ref === 0 && rc1.ref === 1 && S.refPrice('بنزين ممتاز', '2', '2027-03-05').v === 0.2 && S.refPrice('بنزين ممتاز', '2', '2027-02-28').v === 0.15 && S.refPrice('بنزين ممتاز', '3', '2027-03-05').v === 0.15
        && S.structAt('2027-03-05').from === '2027-03-01' && S.structAt('2026-12-28').base === true && eq(b.noc, 0.0611) && eq(a.brega, 0.0689) && eq(a.river, 0.02) && eq(a.noc, 0.1111)
        && window.__FBLOG.some(x => x[0] === 'set' && x[1] === 'log' && x[3].action === 'price-structure') && !document.querySelector('#dlg [data-rf]'); }, [refused, rc0, rc1]);
    // receiving a bulletin file: the daily lines, averages, rate, period and airport prices fill the form; nothing is saved by it
    await page.click('#dlg [data-brega="ref-edit-b"]'); await page.waitForTimeout(250);
    const csv = ['التاريخ,رقم النشرة,الديزل الخفيف,الديزل الثقيل,الزيت الثقيل,كيروسين جيت,سعر الصرف', '2026/12/21,247,1000.00,600.00,500.00,950.00,6.5000', '22/12/2026,248,1010.00,610.00,510.00,960.00,6.7000', 'الاجمالي,,2010,1210,1010,1910,13.2',
      'متوسط سعر وقود الديزل الخفيف / رمز المنتج 44347,1005.00,دولار للطن', 'متوسط سعر الصرف خلال الفترة,6.6000,دينار', 'سعر وقود الكيروسين (Jet),4.9851,دينار / لتر', 'يطبق السعر على الفترة من 2026/12/28م الى 2027/01/03م.', 'السعر,1.050,1.250,4.400,0.68'].join('\n');
    await page.setInputFiles('#rf-file', { name: 'نشرة.csv', mimeType: 'text/csv', buffer: Buffer.from('\ufeff' + csv, 'utf8') }); await page.waitForTimeout(1200);
    const nBefore = await page.evaluate(() => window.__FBLOG.filter(x => x[0] === 'set' && x[1] === 'margin').length);
    out.bregaBulletinFile = await page.evaluate((nBefore) => { const g = k => (document.querySelector(`#dlg [data-rf="${k}"]`) || {}).value, msg = document.getElementById('rf-imp').textContent, S = window.BregaShare;
      const scan = S.parseBulletin([{ ocr: true, grid: [['6.5389 921.00 475 593.25 93425 3 2026/12/15 ل'], ['6.5673 979.00 $07.25 657.25 1,003.25 246 2026/12/18']] }]);
      return g('d|0|0') === '2026-12-21' && g('d|0|1') === '247' && g('d|1|0') === '2026-12-22' && g('d|1|2') === '1010.00' && g('d|1|6') === '6.7000' && g('d|2|0') === '' && g('b|rate') === '6.6000' && g('b|0|0') === '1005.00' && g('b|1|0') === '605.00'
        && g('b|0|2') === '5.5000' && g('b|3|2') === '4.9851' && g('from') === '2026-12-28' && g('to') === '2027-01-03' && g('a|0') === '1.05' && g('a|3') === '0.68' && /اليومية: 2/.test(msg) && /راجع الأرقام/.test(msg)
        && window.__FBLOG.filter(x => x[0] === 'set' && x[1] === 'margin').length === nBefore && S.parseBulletin([{ grid: [['لا شيء', 5]] }]).found === 0
        && scan.daily.length === 2 && scan.daily[0][2] === null && scan.daily[0][4] === null && scan.daily[0][3] === 593.25 && scan.daily[1][2] === 1003.25 && scan.avg[0] === null && scan.partial === true; }, nBefore);
    await page.screenshot({ path: '/tmp/i1.png' });
    await page.click('#dlg [data-brega="ref-cancel"]'); await page.waitForTimeout(200);
    // a new weekly bulletin: the dinar price per litre follows the dollar rate; older days still show the older bulletin
    await page.click('#dlg [data-brega="ref-edit-b"]'); await page.waitForTimeout(250);
    // two daily bulletins typed in: their average fills the weekly light-diesel price and the rate
    await page.fill('#dlg [data-rf="d|0|0"]', '2026-12-21'); await page.fill('#dlg [data-rf="d|0|1"]', '247'); for (const [c, v] of [[2, '1000'], [3, '600'], [4, '500'], [5, '950'], [6, '6.5']]) await page.fill(`#dlg [data-rf="d|0|${c}"]`, v);
    await page.fill('#dlg [data-rf="d|1|0"]', '2026-12-22'); for (const [c, v] of [[2, '1010'], [3, '610'], [4, '510'], [5, '960'], [6, '6.7']]) await page.fill(`#dlg [data-rf="d|1|${c}"]`, v);
    await page.waitForTimeout(100); const dAvg = [await page.inputValue('#dlg [data-rf="b|0|0"]'), await page.inputValue('#dlg [data-rf="b|rate"]')];
    await page.fill('#dlg [data-rf="from"]', '2026-12-28'); await page.fill('#dlg [data-rf="to"]', '2027-01-03'); await page.fill('#dlg [data-rf="b|rate"]', '6.6'); await page.waitForTimeout(100);
    const auto = await page.inputValue('#dlg [data-rf="b|0|2"]');
    await page.click('#dlg [data-brega="ref-save"]'); await page.waitForTimeout(800); const rc2 = await lastCfg();
    await page.fill('#rf-date', '2026-12-22'); await page.dispatchEvent('#rf-date', 'change'); await page.waitForTimeout(300);
    await page.screenshot({ path: '/tmp/d1.png' });
    out.bregaBulletinEdit = await page.evaluate(([auto, rc2, dAvg]) => { const S = window.BregaShare, t = document.querySelector('#dlg .bs-ref').textContent;
      const D0 = S.REF.bulletin.daily, Dn = S.bulAt('2026-12-30').daily, tb = document.querySelector('#dlg .rf-daily');
      if (!(dAvg[0] === '1005.00' && dAvg[1] === '6.6000' && D0.length === 5 && Math.abs(D0.reduce((a, r) => a + r[2], 0) / 5 - 969.25) < 1e-9 && Math.abs(D0.reduce((a, r) => a + r[6], 0) / 5 - 6.5503) < 1e-9 && Dn.length === 2 && Dn[1][2] === 1010 && Dn[0][1] === '247' && tb && /943\.50/.test(tb.textContent) && /969\.25/.test(tb.textContent) && /6\.5503/.test(tb.textContent))) return false;
      return auto === '5.5000' && rc2.bul === 1 && rc2.ref === 1 && S.bulAt('2026-12-30').rate === 6.6 && S.bulAt('2026-12-30').to === '2027-01-03' && S.bulAt('2026-12-27').rate === 6.5503 && S.refHistory().length === 4
        && /6\.5503/.test(t) && !/5\.5000/.test(t) && document.getElementById('rf-date').value === '2026-12-22'; }, [auto, rc2, dAvg]);
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); });
    // price list import
    const pl = await page.evaluate(async () => __pmXlsx('prices', 'قائمة الأسعار', [{ 'رمز المنتج': '16291', 'اسم المنتج': 'غاز البترول المسال', 'تكلفة الوحدة': 8.5, 'السعر المحلي': 11, 'سعر الأجانب': 3.2, 'تاريخ السريان': '2026-10-01' }]));
    await put(page, 'prices.xlsx', pl);
    out.priceReview = await page.evaluate(() => /مراجعة قائمة الأسعار/.test(document.getElementById('dlg').textContent));
    await page.click('#dlg [data-pm="save-pl"]'); await page.waitForTimeout(800);
    out.priceImported = await page.evaluate(() => { const l = window.__FBLOG.filter(x => x[0] === 'set' && x[1] === 'margin').pop(); const p = l[3].products.find(x => x.p === '16291'); return p.h.length === 2 && p.h[1].from === '2026-10-01' && p.h[1].loc === 11; });
    // export
    const dl = page.waitForEvent('download').then(d => d.suggestedFilename());
    await page.click('#view [data-pm="export"]'); out.exportFile = /^Profit-margin-.*\.xlsx$/.test(await dl);
    out.orgCard = await page.evaluate(() => /هامش الربح/.test(recPanel('ca')));
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'margin-dashboard-' + (process.env.THEME || 'light') + '.png'), fullPage: true });
    // the sales-analysis dashboard shows each quantity with its value at the same selling prices
    await page.evaluate(() => go('sales')); await page.waitForTimeout(700);
    out.salesValue = await page.evaluate(() => { const v = document.getElementById('view'); const kp = [...v.querySelectorAll('.an-kpis > *')].find(k => /قيمة الكمية بأسعار البيع/.test(k.textContent));
      const th = [...v.querySelectorAll('table.sm-tbl thead th')].map(x => x.textContent); const row = v.querySelector('tr[data-cx-ent]');
      return !!kp && /د\.ل/.test(kp.textContent) && th.includes('القيمة (د.ل)') && !!row && /\d/.test(row.children[th.indexOf('القيمة (د.ل)')].textContent) && /بأسعار البيع السارية في شهرها/.test(v.textContent); });
    // litres on screen: the quantity × 1000, the value in dinars unchanged, the rows other modules read still in m³
    const kpv = () => page.evaluate(() => { const v = document.getElementById('view'); const kp = [...v.querySelectorAll('.an-kpis > *')].find(k => /قيمة الكمية بأسعار البيع/.test(k.textContent)); return { kp: kp.textContent, unit: document.querySelector('.sm-hero-v span').textContent, n: window.__cx.data('sales').filter(r => r.u === 'م³').length }; });
    const a0 = await kpv(); await page.click('#view [data-fu-du="l"]'); await page.waitForTimeout(400); const a1 = await kpv();
    out.salesLitres = /م³/.test(a0.unit) && /لتر/.test(a1.unit) && !/م³/.test(a1.unit) && a0.kp.split('·')[0] === a1.kp.split('·')[0] && /159\.02 للوحدة \(م³\)/.test(a0.kp) && /0\.159 للوحدة \(لتر\)/.test(a1.kp) && a0.n > 0 && a1.n === a0.n && await page.evaluate(() => /معروضة باللتر القياسي/.test(document.getElementById('view').textContent));
    await page.click('#view [data-fu-du="m3"]'); await page.waitForTimeout(300);
    out.salesBackToM3 = (await kpv()).unit === a0.unit;
    out.errors = errors.filter(e => !/favicon|manifest|fonts/.test(e));
    await browser.close(); }
  // a viewer of the department reads but cannot edit; another department cannot read
  const saved = { products: [{ p: '44347', pn: 'وقود الديزل', u: 'م³', h: [{ from: '2026-01-01', cost: 120, loc: 150, fx: 40 }] }], rates: [{ from: '2026-01-01', rate: 4.8 }], cur: 'USD', target: 15, min: 5, foreign: [] };
  { const { browser, page } = await open({ user: { email: 'v@test.ly', displayName: 'V' }, data: Object.assign({}, data, { margin: { prices: saved } }) });
    await page.evaluate(() => go('margin')); await page.waitForTimeout(700); await quick(page);
    out.viewerNoEdit = await page.evaluate(() => !document.querySelector('#view [data-pm="edit"]') && /150/.test(document.getElementById('pm-board').textContent));
    await browser.close(); }
  { const { browser, page } = await open({ user: { email: 'w@test.ly', displayName: 'W' }, data, fail: { margin: { n: 5, code: 'permission-denied' } } });
    await page.evaluate(() => go('margin')); await page.waitForTimeout(700); await quick(page);
    out.otherDenied = await page.evaluate(() => /هذه اللوحة لإدارة الشؤون التجارية/.test(document.getElementById('view').textContent));
    // no read permission: a profit file can still be imported and analysed on this device, without a save button
    out.deniedLocal = await page.evaluate(async () => {
      const wb = [['الاستلامات والتكلفة', [{ 'تاريخ الاستلام': '2026-08-05', 'المنتج': 'ديزل', 'المستودع': 'مستودع طرابلس', 'الكمية المستلمة': 2000000, 'قيمة الشراء': 1000000 }]],
        ['حركة الكميات', [{ 'الشهر': '2026-08', 'المنتج': 'ديزل', 'المستودع': 'مستودع طرابلس', 'رصيد أول المدة': 0, 'الوارد': 2000000, 'المبيعات': 1800000, 'الرصيد الفعلي (الجرد)': 199000 }]],
        ['المبيعات', [{ 'الشهر': '2026-08', 'المنتج': 'ديزل', 'المستودع': 'مستودع طرابلس', 'فئة الزبون': 'محطات وقود', 'الكمية المباعة': 1800000 }]]];
      const hasImport = !!document.querySelector('#view [data-pm="import"]');
      const f = new File([buildXlsx(wb)], 'Brega_Profit.xlsx'); await window.__pmx.tryImport(await FileImport.readGrids(f), f);
      const noSave = !document.querySelector('#dlg [data-px="save"]'); document.querySelector('#dlg [data-px="view-local"]').click();
      await new Promise(r => setTimeout(r, 700)); const v = document.getElementById('view').innerText;
      return hasImport && noSave && /بانتظار أسعار المنتجات/.test(v) && /عرض مؤقت/.test(v); });
    await browser.close(); }
  // administrator refused because «admin via Google» is on and the session used a password: the page says so
  { const { browser, page } = await open({ user: { email: 'a@test.ly', displayName: 'A' }, data: Object.assign({}, data, { roles: Object.assign({}, data.roles, { 'a@test.ly': { role: 'admin', name: 'A' } }), config: { security: { adminGoogle: true } } }), fail: { margin: { n: 5, code: 'permission-denied' } } });
    await page.evaluate(() => go('margin')); await page.waitForTimeout(900);
    out.adminPasswordReason = await page.evaluate(() => /دخلت بكلمة المرور/.test((document.querySelector('.px-why') || {}).textContent || ''));
    await browser.close(); }
  // stored XSS: payloads in the saved prices and in the imported names render as text
  { const X = t => `"'><img src=x data-p="${t}" onerror="window.__xss=(window.__xss||0)+1">`;
    const bad = { products: [{ p: '44347', pn: X('pn'), u: X('u'), h: [{ from: '2026-01-01', cost: 120, loc: 150, fx: 40, by: X('by'), why: X('why') }] }], rates: [{ from: '2026-01-01', rate: 4.8 }], cur: X('cur'), target: 15, min: 5, foreign: [] };
    const { browser, page } = await open({ user: { email: 'ca@test.ly', displayName: 'CA' }, data: Object.assign({}, data, { margin: { prices: bad } }) });
    await page.evaluate(MAKE); await page.evaluate(() => go('margin')); await page.waitForTimeout(600); await quick(page);
    const f = await page.evaluate(async x => { const rows = __pmBook([[2026, 9]], 3).map((r, i) => Object.assign(r, { 'اسم الزبون': x + i, 'المستودع': x, 'اسم المنتج': i % 2 ? x : r['اسم المنتج'] })); return __pmXlsx('Sales_Report', 'Sales_Report', rows); }, X('row'));
    await put(page, 'Sales_Report.xlsx', f); await page.click('#dlg [data-pm="view-local"]'); await page.waitForTimeout(600);
    await page.click('#view [data-pm-hist="44347"]').catch(() => {}); await page.waitForTimeout(300); await page.click('#dlg [data-act="close-dlg"]').catch(() => {});
    await page.click('#view tr[data-pm-cust]').catch(() => {}); await page.waitForTimeout(300);
    out.noXss = await page.evaluate(() => !window.__xss && !document.querySelector('img[src="x"]'));
    await browser.close(); }
  // English + dark
  { const { browser, page } = await open({ user: { email: 'ca@test.ly', displayName: 'CA' }, data: Object.assign({}, data, { margin: { prices: saved } }), lang: 'en', theme: 'dark' });
    await page.evaluate(MAKE); await page.evaluate(() => go('margin')); await page.waitForTimeout(700); await quick(page);
    const f = await page.evaluate(async () => __pmXlsx('Sales_Report', 'Sales_Report', __pmBook([[2026, 9]], 5)));
    await put(page, 'Sales_Report.xlsx', f); await page.click('#dlg [data-pm="save-sales"]'); await page.waitForTimeout(1200);
    out.english = await page.evaluate(() => { const t = document.getElementById('view').textContent; return /Profit margin dashboard/.test(t) && /Gross margin/.test(t) && /Pricing calculator/.test(t); });
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'margin-dashboard-en-dark.png'), fullPage: true });
    await browser.close(); }
  console.log(JSON.stringify(out, null, 1));
  const ok = Object.entries(out).every(([k, v]) => Array.isArray(v) ? v.length === 0 : v === true);
  console.log(ok ? 'MARGIN OK' : 'MARGIN FAILED'); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
