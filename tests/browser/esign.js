/* Electronic signature & company stamp: writing and uploading a document, signers, sending, the signing ceremony with identity
   confirmation, completion, decline, the company stamp (administrator + keepers), signature places, the signed PDF with its
   certificate, integrity check and tamper detection, verification by code and by file, the bell, permissions, XSS, English + dark.
   Ends with ESIGN OK. Set SHOTS=<folder> to save screenshots. */
const { open } = require('./harness');
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const SHOTS = process.env.SHOTS || '';
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const roles = { 'admin@test.ly': { role: 'admin', name: 'مدير النظام' }, 'gm@test.ly': { role: 'editor', name: 'المدير العام', unit: 'gm' },
  'w@test.ly': { role: 'editor', name: 'سالم الورفلي', unit: 'w' }, 'e@test.ly': { role: 'editor', name: 'خالد المصراتي', unit: 'e' }, 'v@test.ly': { role: 'viewer', name: 'قارئ', unit: 'e' } };
const config = { main: { t1: 90, t2: 60, t3: 30 } };
const H = 'ab'.repeat(32);
const doc = o => Object.assign({ no: 'ES-20261221-AB12', code: 'QWERTYUPAS', title: 'عقد توريد ديزل', cat: 'contracts', kind: 'text', body: 'نص العقد', hash: H, expires: '', status: 'pending', by: 'سالم الورفلي', createdBy: 'w@test.ly',
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), sentAt: new Date().toISOString(),
  signers: [{ email: 'w@test.ly', name: 'سالم الورفلي', title: 'مدير إدارة' }, { email: 'e@test.ly', name: 'خالد المصراتي', title: 'مدير إدارة' }], signerEmails: ['w@test.ly', 'e@test.ly'], signedBy: [], sigs: {}, log: [{ t: new Date().toISOString(), by: 'w@test.ly', name: 'سالم', a: 'create', n: '' }] }, o || {});
const out = {};
const wait = (page, ms) => page.waitForTimeout(ms);
const ready = async page => { await wait(page, 1200); await page.evaluate(() => { try { dlg.close(); } catch (e) {} go('esign'); }); await wait(page, 600); };
const reauth = async page => { await page.waitForSelector('#reauth[open]', { timeout: 5000 }); await page.fill('#ra-p', 'secret'); await page.click('#reauth button[type=submit]'); await wait(page, 700); };
const draw = async (page, sel) => { const b = await page.locator(sel).boundingBox(); await page.mouse.move(b.x + 40, b.y + 90); await page.mouse.down();
  for (let i = 1; i <= 24; i++) await page.mouse.move(b.x + 40 + i * 12, b.y + 90 + Math.sin(i / 2) * 45); await page.mouse.up(); };
const png = page => page.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 300, 300); x.strokeStyle = '#1d4ed8'; x.lineWidth = 10; x.beginPath(); x.arc(150, 150, 120, 0, 7); x.stroke(); x.fillStyle = '#1d4ed8'; x.font = '700 40px sans-serif'; x.textAlign = 'center'; x.fillText('BREGA', 150, 165); return c.toDataURL('image/png').split(',')[1]; });
const clean = errors => errors.filter(e => !/404|sw\.js|manifest|service worker/i.test(e));

(async () => {
  // 1) sender: empty screen, writes a document, adds signers, sends; then signs it himself after confirming his identity
  { const { browser, page, errors } = await open({ user: { email: 'w@test.ly', displayName: 'سالم الورفلي' }, data: { roles, config } });
    await ready(page);
    out.navItem = await page.evaluate(() => !!document.querySelector('#nav [data-v="esign"]'));
    out.emptyState = await page.evaluate(() => /لا مستندات بعد/.test(document.getElementById('view').textContent) && !!document.querySelector('[data-es="new-file"]') && !!document.querySelector('[data-es="new-text"]') && !!document.querySelector('[data-es="stamp-cfg"]') && !!document.querySelector('[data-es="print"]'));
    out.filters = await page.evaluate(() => ['draft', 'pending', 'signed', 'rejected', 'cancelled', 'expired'].every(k => document.querySelector('[data-es-f="st"][value="' + k + '"]')) && !!document.querySelector('[data-es-f="cat"][value="contracts"]') && !!document.querySelector('[data-es-f="mine"]'));
    await shot(page, '01-empty');
    await page.click('[data-es="new-text"]'); await wait(page, 300);
    await page.click('[data-es="save-doc"][data-send="1"]'); await wait(page, 200);
    out.needsTitle = await page.evaluate(() => /عنوان/.test(document.getElementById('es-msg').textContent));
    await page.fill('#es-title', 'محضر اعتماد أسعار <img src=x onerror="window.__xss=1">'); await page.selectOption('#es-cat', 'commercial');
    await page.fill('#es-body', 'اجتمعت اللجنة واعتمدت قائمة الأسعار المرفقة للعمل بها من أول الشهر القادم.\n\nSecond paragraph in English to test mixed direction.');
    await page.click('[data-es="save-doc"][data-send="1"]'); await wait(page, 200);
    out.needsSigner = await page.evaluate(() => /موقّعًا واحدًا/.test(document.getElementById('es-msg').textContent));
    await page.click('[data-es="sg-me"]'); await wait(page, 150);
    await page.click('[data-es="sg-add"]'); await wait(page, 150);
    await page.fill('[data-es-sg="email"][data-i="1"]', 'E@test.ly'); await page.fill('[data-es-sg="name"][data-i="1"]', 'خالد المصراتي'); await page.fill('[data-es-sg="title"][data-i="1"]', 'مدير إدارة المبيعات');
    await page.click('[data-es="sg-add"]'); await page.fill('[data-es-sg="email"][data-i="2"]', 'e@test.ly'); await page.click('[data-es="save-doc"][data-send="1"]'); await wait(page, 200);
    out.duplicateRefused = await page.evaluate(() => /مكرر/.test(document.getElementById('es-msg').textContent));
    await page.click('[data-es="sg-rm"][data-i="2"]'); await wait(page, 150);
    await shot(page, '02-new-document');
    await page.click('[data-es="save-doc"][data-send="1"]'); await wait(page, 1500);
    const saved = await page.evaluate(() => { const e = [...window.__FAKEDB.esign.entries()][0]; return e ? Object.assign({ id: e[0] }, e[1]) : null; });
    const expect = crypto.createHash('sha256').update(JSON.stringify([saved.title, saved.body])).digest('hex');
    out.sent = !!saved && saved.status === 'pending' && saved.createdBy === 'w@test.ly' && saved.signerEmails.join() === 'w@test.ly,e@test.ly' && saved.cat === 'commercial' && /^ES-\d{8}-/.test(saved.no) && saved.code.length === 10;
    out.digest = saved.hash === expect && saved.signedBy.length === 0 && Object.keys(saved.sigs).length === 0;
    out.drawerOpen = await page.evaluate(id => !!document.querySelector('.drawer[data-es-doc="' + id + '"]'), saved.id);
    await page.waitForSelector('#es-prev canvas', { timeout: 8000 });
    out.preview = await page.evaluate(() => document.querySelectorAll('#es-prev canvas').length >= 1);
    out.noXss = await page.evaluate(() => !window.__xss && !document.querySelector('.drawer img[src="x"]'));
    await page.click('[data-es="sign"]'); await wait(page, 300);
    await page.click('[data-es="do-sign"]'); await wait(page, 200);
    out.needsDrawing = await page.evaluate(() => /ارسم توقيعك/.test(document.getElementById('es-msg').textContent));
    await draw(page, '#es-pad-sign');
    await page.click('[data-es="do-sign"]'); await wait(page, 200);
    out.needsConsent = await page.evaluate(() => /الإقرار/.test(document.getElementById('es-msg').textContent));
    await page.check('#es-agree'); await shot(page, '03-sign');
    await page.click('[data-es="do-sign"]'); await reauth(page);
    const s1 = await page.evaluate(id => window.__FAKEDB.esign.get(id), saved.id);
    out.reauthBeforeSign = await page.evaluate(() => window.__FBLOG.some(l => l[0] === 'reauth'));
    out.firstSignature = s1.status === 'pending' && s1.signedBy.join() === 'w@test.ly' && s1.sigs['0'].email === 'w@test.ly' && s1.sigs['0'].hash === expect && /^data:image\/png/.test(s1.sigs['0'].img) && s1.sigs['0'].img.length <= 48000 && !!s1.sigs['0'].at && s1.log.slice(-1)[0].a === 'sign';
    out.signatureKept = await page.evaluate(() => { const g = window.__FAKEDB.esign_sig && window.__FAKEDB.esign_sig.get('w@test.ly'); return !!g && /^data:image\/png/.test(g.img); });
    out.noSignTwice = await page.evaluate(() => !document.querySelector('.drawer [data-es="sign"]'));
    out.w1Errors = clean(errors); await browser.close(); }

  // 2) second signer: bell notice, saved signature reused, completes the document; integrity check; tampering is detected
  { const body = 'نص العقد', title = 'عقد توريد ديزل'; const h = crypto.createHash('sha256').update(JSON.stringify([title, body])).digest('hex');
    const data = { roles, config, esign: { d1: doc({ hash: h, signedBy: ['w@test.ly'], sigs: { 0: { email: 'w@test.ly', name: 'سالم الورفلي', title: 'مدير إدارة', at: new Date().toISOString(), ts: new Date().toISOString(), hash: h, img: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', method: 'password' } } }),
      other: doc({ title: 'مستند لا يخصني', createdBy: 'gm@test.ly', signers: [{ email: 'gm@test.ly', name: 'GM' }], signerEmails: ['gm@test.ly'] }) },
      esign_sig: { 'e@test.ly': { img: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', name: 'خالد', title: 'مدير', updatedAt: new Date().toISOString() } } };
    const { browser, page, errors } = await open({ user: { email: 'e@test.ly', displayName: 'خالد المصراتي' }, data });
    await wait(page, 1300); await page.evaluate(() => { try { dlg.close(); } catch (e) {} });
    await page.click('#nt-btn'); await wait(page, 300);
    out.bell = await page.evaluate(() => [...document.querySelectorAll('#nt-panel .nt-it')].some(b => /بانتظار توقيعك/.test(b.textContent) && /عقد توريد ديزل/.test(b.textContent)));
    await page.evaluate(() => [...document.querySelectorAll('#nt-panel .nt-it')].find(b => /بانتظار توقيعك/.test(b.textContent)).click()); await wait(page, 800);
    out.bellOpens = await page.evaluate(() => S.view === 'esign' && !!document.querySelector('.drawer[data-es-doc="d1"]'));
    out.onlyMine = await page.evaluate(() => document.querySelectorAll('.es-card').length === 1 && !/لا يخصني/.test(document.getElementById('view').textContent));
    out.navBadge = await page.evaluate(() => (document.querySelector('#nav [data-v="esign"] .cnt') || {}).textContent === '1');
    await page.click('.drawer [data-es="sign"]'); await wait(page, 300);
    out.savedOffered = await page.evaluate(() => !!document.querySelector('#es-use-saved img') && document.getElementById('es-sign-pad').hidden);
    await page.check('#es-agree'); await page.click('[data-es="do-sign"]'); await reauth(page);
    const d1 = await page.evaluate(() => window.__FAKEDB.esign.get('d1'));
    out.completed = d1.status === 'signed' && d1.signedBy.join() === 'w@test.ly,e@test.ly' && d1.sigs['1'].email === 'e@test.ly' && d1.sigs['1'].hash === h && d1.sigs['0'].email === 'w@test.ly';
    await wait(page, 500); await page.waitForSelector('#es-prev canvas', { timeout: 8000 }); await shot(page, '04-signed-drawer');
    await page.click('.drawer [data-es="check"]'); await wait(page, 600);
    out.integrityOk = await page.evaluate(() => !!document.querySelector('#dlg .es-verify.ok'));
    await page.evaluate(() => dlg.close());
    await page.evaluate(() => { const m = window.__FAKEDB.esign; m.set('d1', Object.assign({}, m.get('d1'), { body: 'نص مختلف بعد التوقيع' })); S.esign.list.get('d1').body = 'نص مختلف بعد التوقيع'; });
    await page.click('.drawer [data-es="check"]'); await wait(page, 600);
    out.tamperDetected = await page.evaluate(() => !!document.querySelector('#dlg .es-verify.bad') && /تغيّر بعد التوقيع/.test(document.querySelector('#dlg').textContent));
    await page.evaluate(() => dlg.close());
    await page.evaluate(() => { closeDrawer(); document.querySelector('[data-es="verify"]').click(); }); await wait(page, 300);
    await page.fill('#es-v-code', 'qwertyupas'); await page.click('[data-es="do-verify"]'); await wait(page, 300);
    out.verifyByCode = await page.evaluate(() => !!document.querySelector('#es-v-out .es-verify') && /عقد توريد ديزل/.test(document.getElementById('es-v-out').textContent));
    await page.fill('#es-v-code', 'NOSUCHCODE'); await page.click('[data-es="do-verify"]'); await wait(page, 300);
    out.verifyUnknown = await page.evaluate(() => !!document.querySelector('#es-v-out .es-verify.bad'));
    out.eErrors = clean(errors); await browser.close(); }

  // 3) decline stops the document; a viewer who is a signer can sign but cannot create; an outsider sees nothing
  { const data = { roles, config, esign: { r1: doc({ signers: [{ email: 'v@test.ly', name: 'قارئ' }, { email: 'e@test.ly', name: 'خالد' }], signerEmails: ['v@test.ly', 'e@test.ly'] }) } };
    const { browser, page, errors } = await open({ user: { email: 'v@test.ly', displayName: 'قارئ' }, data });
    await ready(page);
    out.viewerNoCreate = await page.evaluate(() => !document.querySelector('[data-es="new-file"]') && !document.querySelector('[data-es="new-text"]') && !!document.querySelector('[data-es="my-sig"]'));
    await page.click('[data-es-open="r1"]'); await wait(page, 500);
    out.viewerCanSign = await page.evaluate(() => !!document.querySelector('.drawer [data-es="sign"]') && !!document.querySelector('.drawer [data-es="reject"]') && !document.querySelector('.drawer [data-es="cancel"]') && !document.querySelector('.drawer [data-es="del"]'));
    await page.click('.drawer [data-es="reject"]'); await wait(page, 300); await page.click('[data-es="do-reject"]'); await wait(page, 200);
    out.rejectNeedsReason = await page.evaluate(() => /سبب/.test(document.getElementById('es-msg').textContent));
    await page.fill('#es-reason', 'البند الثالث يحتاج تعديلًا'); await page.click('[data-es="do-reject"]'); await wait(page, 700);
    const r1 = await page.evaluate(() => window.__FAKEDB.esign.get('r1'));
    out.rejected = r1.status === 'rejected' && r1.reject.by === 'v@test.ly' && /البند الثالث/.test(r1.reject.reason) && r1.signedBy.length === 0;
    out.rejectedShown = await page.evaluate(() => /رفض التوقيع/.test(document.querySelector('.drawer').textContent) && !document.querySelector('.drawer [data-es="sign"]'));
    out.vErrors = clean(errors); await browser.close(); }
  { const { browser, page, errors } = await open({ user: { email: 'gm@test.ly', displayName: 'GM' }, data: { roles, config, esign: { x1: doc() } } });
    await ready(page);
    out.outsiderSeesNothing = await page.evaluate(() => document.querySelectorAll('.es-card').length === 0);
    out.gmErrors = clean(errors); await browser.close(); }

  // 4) administrator: company stamp + keepers, uploaded PDF, signature places, stamp on a fully signed document, signed PDF + certificate
  { const sig = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    const body = 'نص العقد', title = 'عقد توريد ديزل'; const h = crypto.createHash('sha256').update(JSON.stringify([title, body])).digest('hex');
    const full = doc({ hash: h, status: 'signed', signedBy: ['w@test.ly', 'e@test.ly'], sigs: { 0: { email: 'w@test.ly', name: 'سالم', title: 'مدير', at: new Date().toISOString(), hash: h, img: sig, method: 'password' }, 1: { email: 'e@test.ly', name: 'خالد', title: 'مدير', at: new Date().toISOString(), hash: h, img: sig, method: 'password' } } });
    const { browser, page, errors } = await open({ user: { email: 'admin@test.ly', displayName: 'مدير النظام' }, data: { roles, config, esign: { full } } });
    await ready(page);
    out.adminSeesAll = await page.evaluate(() => document.querySelectorAll('.es-card').length === 1);
    await page.click('[data-es="stamp-cfg"]'); await wait(page, 300);
    const stampPng = Buffer.from(await png(page), 'base64');
    await page.setInputFiles('#es-st-file', { name: 'stamp.png', mimeType: 'image/png', buffer: stampPng });
    await page.fill('#es-st-keep', 'gm@test.ly\nnot-an-email@'); await page.click('[data-es="save-stamp"]'); await wait(page, 300);
    out.keeperValidated = await page.evaluate(() => /بريد غير صحيح/.test(document.getElementById('es-msg').textContent));
    await page.fill('#es-st-keep', 'GM@test.ly\nsaleh'); await page.click('[data-es="save-stamp"]'); await reauth(page);
    const st = await page.evaluate(() => window.__FAKEDB.esign_cfg && window.__FAKEDB.esign_cfg.get('stamp'));
    out.stampSaved = !!st && /^data:image\/png/.test(st.img) && st.img.length <= 200000 && st.keepers.join() === 'gm@test.ly,saleh@u.brega-sales.web.app' && st.by === 'admin@test.ly';
    out.stampLogged = await page.evaluate(() => [...window.__FAKEDB.log.values()].some(l => l.action === 'تحديث ختم الشركة'));
    out.stampBackgroundRemoved = await page.evaluate(async src => { const i = new Image(); await new Promise(r => { i.onload = r; i.src = src; }); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(Math.floor(i.width / 2), 8, 1, 1).data[3] > 200 && x.getImageData(Math.floor(i.width / 2), Math.floor(i.height / 4), 1, 1).data[3] === 0; }, st.img);
    await page.click('[data-es-open="full"]'); await wait(page, 600);
    await page.click('.drawer [data-es="stamp"]'); await reauth(page);
    const stamped = await page.evaluate(() => window.__FAKEDB.esign.get('full'));
    out.stamped = !!stamped.stamp && stamped.stamp.by === 'admin@test.ly' && stamped.stamp.hash === h && stamped.stamp.img === st.img && stamped.status === 'signed' && stamped.log.slice(-1)[0].a === 'stamp';
    out.noSecondStamp = await page.evaluate(() => !document.querySelector('.drawer [data-es="stamp"]'));
    await page.waitForSelector('#es-prev canvas', { timeout: 8000 }); await wait(page, 400); await shot(page, '05-stamped');
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('.drawer [data-es="pdf"]')]);
    const pdfPath = await dl.path(); const pdf = fs.readFileSync(pdfPath);
    out.signedPdf = pdf.slice(0, 5).toString() === '%PDF-' && /-signed\.pdf$/.test(dl.suggestedFilename()) && (pdf.toString('latin1').match(/\/Type \/Page\b/g) || []).length === 2;
    if (SHOTS) fs.copyFileSync(pdfPath, path.join(SHOTS, 'signed-sample.pdf'));
    // an uploaded two-page PDF as a draft, then the places dialog
    const twoPages = Buffer.from(await page.evaluate(async () => { const mkp = async t => { const c = document.createElement('canvas'); c.width = 620; c.height = 877; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 620, 877); x.fillStyle = '#111'; x.font = '28px sans-serif'; x.fillText(t, 60, 120); const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .8)); return { w: 620, h: 877, u8: new Uint8Array(await b.arrayBuffer()) }; };
      const blob = ATT.io.makePDF([await mkp('Supply contract page 1'), await mkp('Signature page 2')], 'contract'); const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; u.forEach(b => s += String.fromCharCode(b)); return btoa(s); }), 'base64');
    await page.evaluate(() => closeDrawer()); await page.click('[data-es="new-file"]'); await wait(page, 300);
    await page.fill('#es-title', 'عقد نقل وتشغيل'); await page.setInputFiles('#es-file', { name: 'contract.pdf', mimeType: 'application/pdf', buffer: twoPages });
    await page.fill('[data-es-sg="email"][data-i="0"]', 'w@test.ly'); await page.click('#es-title'); await wait(page, 150);
    out.nameFilledFromAccounts = await page.inputValue('[data-es-sg="name"][data-i="0"]') === 'سالم الورفلي';
    await page.click('[data-es="save-doc"]:not([data-send])'); await wait(page, 2500);
    const fileDoc = await page.evaluate(() => { const e = [...window.__FAKEDB.esign.entries()].find(x => x[1].kind === 'file'); return e ? Object.assign({ id: e[0] }, e[1]) : null; });
    out.fileDraft = !!fileDoc && fileDoc.status === 'draft' && fileDoc.hash === crypto.createHash('sha256').update(twoPages).digest('hex') && fileDoc.file.name === 'contract.pdf';
    out.fileScoped = await page.evaluate(d => { const m = window.__FAKEDB.files.get(d.file.id); return !!m && m.scope.k === 'esign' && m.scope.id === d.id && m.byEmail === 'admin@test.ly'; }, fileDoc);
    await page.waitForSelector('#es-prev canvas', { timeout: 15000 });
    out.pdfPreviewPages = await page.evaluate(() => document.querySelectorAll('#es-prev canvas').length === 2);
    await page.click('.drawer [data-es="place"]'); await page.waitForSelector('#es-stage canvas', { timeout: 15000 }); await wait(page, 300);
    const bx = await page.locator('#es-stage').boundingBox();
    await page.mouse.click(bx.x + bx.width * 0.3, bx.y + bx.height * 0.5); await wait(page, 200);   // signer 1 → then the stamp becomes selected
    await page.click('[data-es="pl-prev"]'); await wait(page, 200);
    await page.mouse.click(bx.x + bx.width * 0.6, bx.y + bx.height * 0.2); await wait(page, 200);
    await shot(page, '06-places');
    await page.click('[data-es="pl-save"]'); await wait(page, 700);
    const placed = await page.evaluate(id => window.__FAKEDB.esign.get(id), fileDoc.id);
    out.placesSaved = placed.signers[0].p === 1 && Math.abs(placed.signers[0].x - 0.175) < 0.03 && Math.abs(placed.signers[0].y - 0.469) < 0.03 && placed.stampPos.p === 0 && Math.abs(placed.stampPos.x - 0.505) < 0.03;
    await page.click('.drawer [data-es="send"]'); await wait(page, 600);
    out.draftSent = await page.evaluate(id => window.__FAKEDB.esign.get(id).status === 'pending', fileDoc.id);
    // verification by choosing the original file
    await page.evaluate(() => { closeDrawer(); document.querySelector('[data-es="verify"]').click(); }); await wait(page, 300);
    await page.setInputFiles('#es-v-file', { name: 'any-name.pdf', mimeType: 'application/pdf', buffer: twoPages }); await page.click('[data-es="do-verify"]'); await wait(page, 500);
    out.verifyByFile = await page.evaluate(() => !!document.querySelector('#es-v-out .es-verify.ok') && /عقد نقل وتشغيل/.test(document.getElementById('es-v-out').textContent));
    const other = Buffer.concat([twoPages, Buffer.from('\n%tampered')]);
    await page.setInputFiles('#es-v-file', { name: 'contract.pdf', mimeType: 'application/pdf', buffer: other }); await page.click('[data-es="do-verify"]'); await wait(page, 500);
    out.verifyChangedFile = await page.evaluate(() => !!document.querySelector('#es-v-out .es-verify.bad'));
    await page.evaluate(() => dlg.close()); await wait(page, 300); await shot(page, '07-list');
    out.adminErrors = clean(errors); await browser.close(); }

  // 5) stamp keeper (not a party): sees fully signed documents only, applies the stamp
  { const sig = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    const full = doc({ status: 'signed', signedBy: ['w@test.ly', 'e@test.ly'], sigs: { 0: { email: 'w@test.ly', hash: H, img: sig }, 1: { email: 'e@test.ly', hash: H, img: sig } } });
    const { browser, page, errors } = await open({ user: { email: 'gm@test.ly', displayName: 'GM' }, data: { roles, config, esign: { full, pend: doc({ title: 'ما زال بانتظار التوقيع' }) }, esign_cfg: { stamp: { img: sig, keepers: ['gm@test.ly'], by: 'admin@test.ly', at: new Date().toISOString() } } } });
    await ready(page);
    out.keeperSeesSignedOnly = await page.evaluate(() => document.querySelectorAll('.es-card').length === 1 && !!document.querySelector('[data-es-open="full"]'));
    await page.click('[data-es-open="full"]'); await wait(page, 500); await page.click('.drawer [data-es="stamp"]'); await reauth(page);
    out.keeperStamped = await page.evaluate(() => { const d = window.__FAKEDB.esign.get('full'); return !!d.stamp && d.stamp.by === 'gm@test.ly'; });
    out.keeperErrors = clean(errors); await browser.close(); }

  // 6) English + dark
  { const { browser, page, errors } = await open({ user: { email: 'w@test.ly', displayName: 'Salem' }, lang: 'en', theme: 'dark', data: { roles, config, esign: { a: doc(), b: doc({ title: 'Price list approval', status: 'draft', cat: 'finance' }), c: doc({ title: 'Transport contract', expires: '2020-01-01' }) } } });
    await ready(page);
    out.english = await page.evaluate(() => /Electronic signature/.test(document.querySelector('.page-head h2').textContent) && /Awaiting my signature/.test(document.getElementById('view').textContent) && /Upload a document to sign/.test(document.getElementById('view').textContent) && document.documentElement.dir === 'ltr');
    out.expiredShown = await page.evaluate(() => [...document.querySelectorAll('.es-card')].some(c => /Transport contract/.test(c.textContent) && /Expired/.test(c.textContent)));
    await page.check('[data-es-f="st"][value="draft"]'); await wait(page, 300);
    out.filterWorks = await page.evaluate(() => document.querySelectorAll('.es-card').length === 1 && /Price list approval/.test(document.querySelector('.es-card').textContent));
    await page.uncheck('[data-es-f="st"][value="draft"]'); await page.check('[data-es-f="mine"]'); await wait(page, 300);
    out.mineFilter = await page.evaluate(() => document.querySelectorAll('.es-card').length === 1);
    await page.uncheck('[data-es-f="mine"]'); await page.fill('#es-q', 'price'); await wait(page, 500);
    out.search = await page.evaluate(() => document.querySelectorAll('.es-card').length === 1 && document.activeElement.id === 'es-q');
    await page.fill('#es-q', ''); await wait(page, 500); await page.click('[data-es="mode"][data-m="rows"]'); await wait(page, 300);
    out.listMode = await page.evaluate(() => !!document.querySelector('.es-list') && localStorage.getItem('es_mode') === 'rows');
    await shot(page, '08-english-dark');
    out.enErrors = clean(errors); await browser.close(); }

  console.log(JSON.stringify(out, null, 1));
  const bad = Object.entries(out).filter(([k, v]) => /Errors$/.test(k) ? v.length : v !== true).map(([k]) => k);
  if (bad.length) { console.log('FAILED:', bad.join(', ')); process.exit(1); }
  console.log('ESIGN OK');
})();
