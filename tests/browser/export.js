/* Export and import in every file type: the «صيغ أخرى» button beside every Excel / Power BI group builds the same
   export as xlsx, xls (BIFF8), ods, csv, Unicode text, PDF, Word, PowerPoint, HTML, JSON, XML and Markdown; each file
   starts with the right signature and (PDF apart) reads back through the import reader with the same rows; the plain
   Excel and Power BI buttons still behave as before; the reader also takes tables from Word, PowerPoint, OpenDocument
   text and slides, RTF, dBase, generic XML, Markdown, .zip and .gz; attachments accept any file type. */
const { open } = require('./harness');
const fs = require('fs'); const path = require('path');
const DIR = path.join(__dirname, '..', 'fixtures', 'formats');
const roles = { 'ca@test.ly': { role: 'admin', name: 'CA' } };
const data = { roles, config: { main: { t1: 90, t2: 60, t3: 30 } }, contracts: { c1: { no: '12/2026', company: 'شركة النهر', type: 'بيع وقود الديزل', startDate: '2026-01-01', endDate: '2026-12-31', value: 5000 }, c2: { no: '13/2026', company: 'شركة البحر', type: 'بيع البنزين', startDate: '2026-02-01', endDate: '2027-01-31', value: 7000 } } };
const out = {};
(async () => {
  const { browser, page, errors } = await open({ user: { email: 'ca@test.ly', displayName: 'CA' }, data });
  out.build = await page.evaluate(async () => {
    const rows = []; for (let i = 0; i < 60; i++) rows.push({ 'م': i + 1, 'رقم العقد': '0' + (1100 + i), 'الشركة المتعاقدة': 'شركة الاختبار رقم ' + (i + 1), 'القيمة': 1234.5 * i, 'تاريخ التوقيع': '2026-01-15', 'ملاحظات': i % 5 ? '' : '=SUM(A1) <b>x</b> "q"' });
    const sheets = [['العقود', rows], ['الدفعات', [{ 'الدفعة': 'الأولى', 'العدد': 12 }, { 'الدفعة': 'الثانية', 'العدد': 7.25 }]]];
    const SIG = { xlsx: [0x50, 0x4B], xls: [0xD0, 0xCF, 0x11, 0xE0], ods: [0x50, 0x4B], pdf: [0x25, 0x50, 0x44, 0x46], docx: [0x50, 0x4B], pptx: [0x50, 0x4B], txt: [0xFF, 0xFE], csv: [0xEF, 0xBB, 0xBF] };
    const res = {};
    for (const f of FileExport.FORMATS) {
      try {
        const one = await FileExport.build(f.k, [sheets[0]], 'عقود-2026-12-14.xlsx'); const u8 = new Uint8Array(await one.blob.arrayBuffer());
        const sig = !SIG[f.k] || SIG[f.k].every((x, i) => u8[i] === x); const ext = one.filename.endsWith('.' + f.k);
        let back = true;
        if (f.k !== 'pdf') { const g = await FileImport.readGrids(new File([one.blob], one.filename)); const s = g[0]; const h = s.grid[0].map(String);
          const ci = h.indexOf('القيمة'), ni = h.indexOf('رقم العقد'); back = s.grid.length === 61 && h.length === 6 && +s.grid[5][ci] === 4938 && String(s.grid[1][ni]) === '01100' && (f.k === 'pptx' || s.name === 'العقود' || s.name === 'عقود-2026-12-14'); }
        const all = await FileExport.build(f.k, sheets, 'عقود-2026-12-14.xlsx'); let two = true;
        if (f.k !== 'pdf') { const g = await FileImport.readGrids(new File([all.blob], all.filename)); two = g.length === 2 && g[1].grid.length === 3; }
        res[f.k] = sig && ext && back && two ? true : { sig, ext, back, two };
      } catch (e) { res[f.k] = String(e && e.message || e); }
    }
    return res;
  });
  out.pdfPages = await page.evaluate(async () => { const rows = Array.from({ length: 90 }, (_, i) => ({ 'م': i + 1, 'البيان': 'سطر ' + i })); const r = await FileExport.build('pdf', [['جدول', rows]], 'x.xlsx'); return r.pages >= 2 && r.blob.size > 20000; });
  // CSV injection guard in the text formats
  out.guard = await page.evaluate(async () => { const r = await FileExport.build('csv', [['t', [{ a: '=1+1', b: '-5', c: '+x' }]]], 'x.xlsx'); const t = await r.blob.text(); return t.includes("'=1+1") && t.includes(',-5,') && t.includes("'+x"); });
  // new import types
  const read = (name) => page.evaluate(async ({ name, b64 }) => { const bin = atob(b64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    try { const wb = await readWorkbook(new File([u8], name)); const r = wb.rows(wb.SheetNames[0]); return { sheets: wb.SheetNames.length, n: r.length, r5: r[5] }; } catch (e) { return { err: e.message }; } }, { name, b64: fs.readFileSync(path.join(DIR, name)).toString('base64') });
  const T = async (name, n, key, val) => { const r = await read(name); return r.err || (r.n === n && String(r.r5[key]) === String(val)) || r; };
  out.odt = await T('tables.odt', 60, 'رقم العقد', '01105');
  out.odp = await T('tables.odp', 60, 'رقم العقد', '01105');
  out.rtf = await T('tables.rtf', 63, 'القيمة', 6172.5);
  out.dbf = await T('sample.dbf', 60, 'COMPANY', 'شركة الاختبار رقم 6');
  out.dbfDate = (await read('sample.dbf')).r5.SIGNED === '2026-06-15';
  out.xml = await T('records.xml', 20, 'company', 'شركة 5');
  out.gz = await T('tables.md.gz', 60, 'رقم العقد', '01105');
  out.noTable = await page.evaluate(async () => { const r = await FileExport.build('docx', [['t', [{ a: 1 }]]], 'x.xlsx'); const z = await unzip(await r.blob.arrayBuffer()); const doc = (await z.text('word/document.xml')).replace(/<w:tbl>[\s\S]*<\/w:tbl>/, '');
    const files = []; for (const n of z.names) files.push([n, n === 'word/document.xml' ? doc : await z.text(n)]); try { await FileImport.readGrids(new File([zipStore(files)], 'a.docx')); return false; } catch (e) { return /لم أجد جدولًا/.test(e.message); } });
  // the buttons
  await page.evaluate(() => go('settings')); await page.waitForTimeout(700);
  await page.evaluate(() => { window.__saved = []; S.downloads.save = a => { window.__saved.push(a.filename); return Promise.resolve({ status: 'saved' }); }; });
  out.buttons = await page.evaluate(() => document.querySelectorAll('#view .bi-grp .fx-btn[data-fx="exp"]').length === 1 && document.querySelectorAll('#view .bi-grp .fx-btn[data-fx="imp"]').length === 1);
  await page.click('.fx-btn[data-fx="exp"]'); await page.waitForTimeout(300);
  out.dialog = await page.evaluate(() => !!document.querySelector('#fx-dlg[open]') && document.querySelectorAll('#fx-dlg .fx-card').length === FileExport.FORMATS.length && !window.__saved.length);
  await page.click('.fx-card[data-k="pdf"]'); await page.waitForFunction(() => !document.querySelector('#fx-dlg[open]'));
  out.pdfSaved = await page.evaluate(() => window.__saved.length === 1 && /\.pdf$/.test(window.__saved[0]));
  await page.click('[data-act="export-all"]'); await page.waitForTimeout(300);
  out.excelDirect = await page.evaluate(() => window.__saved.length === 2 && /\.xlsx$/.test(window.__saved[1]) && !document.querySelector('#fx-dlg[open]'));
  await page.click('.bi-btn[data-bi="exp"]'); await page.waitForTimeout(300);
  out.powerBi = await page.evaluate(() => { const ok = !!document.querySelector('#bi-dlg[open]') && !document.querySelector('#fx-dlg[open]'); document.querySelector('#bi-dlg').close(); return ok; });
  await page.click('.fx-btn[data-fx="imp"]'); await page.waitForTimeout(300);
  out.importList = await page.evaluate(() => { const d = document.querySelector('#fx-dlg[open]'); const ok = !!d && /docx/.test(d.textContent) && /dbf/.test(d.textContent) && !!d.querySelector('[data-fx="pick"]'); d && d.close(); return ok; });
  out.accept = await page.evaluate(() => { const a = document.querySelector('#imp-file').accept; return a === FileImport.ACCEPT && ['.docx', '.pptx', '.odt', '.rtf', '.dbf', '.zip', '.md'].every(x => a.split(',').includes(x)); });
  out.errors = errors;
  const bad = Object.entries(out).filter(([k, v]) => k === 'build' ? Object.values(v).some(x => x !== true) : k === 'errors' ? v.length : v !== true);
  console.log(JSON.stringify(out, null, 1)); console.log(bad.length ? 'EXPORT FAILED: ' + bad.map(b => b[0]).join(', ') : 'EXPORT OK');
  await browser.close(); process.exit(bad.length ? 1 : 0);
})();
