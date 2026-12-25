/* Incoming & outgoing mail register: clerks set by the administrator, serial numbers per direction and year written with
   their counter and index documents, the scanned letter is required, referral and visibility by unit, confidential letters
   seen only by the people named, status and automatic closing by a registered reply, cancellation with a reason (the number
   stays), moving the old «الوارد والصادر» entries without counting them twice, the unit workspace board and periodic report
   reading from the register, a work item linked to a letter with its own supporting document, the signed copy on an approved
   report, search inside the scanned text, reply-due and retention alerts, viewer read-only, XSS, English + dark.
   Ends with MAIL OK. */
const { open } = require('./harness');
const SHOTS = process.env.SHOTS || '';
const roles = { 'ad@test.ly': { role: 'admin', name: 'AD' }, 'clerk@test.ly': { role: 'editor', name: 'موظف البريد', unit: 'gm-rep' }, 'sec@test.ly': { role: 'editor', name: 'SEC', unit: 'gm' },
  'w@test.ly': { role: 'editor', name: 'محرر الغربية', unit: 'w' }, 'e@test.ly': { role: 'editor', name: 'E', unit: 'e' }, 'wv@test.ly': { role: 'viewer', name: 'WV', unit: 'w' }, 'boss@test.ly': { role: 'editor', name: 'BOSS', unit: 'ca' },
  'gmh@test.ly': { role: 'editor', name: 'المدير العام', unit: 'gm' }, 'mem@test.ly': { role: 'editor', name: 'العضو', unit: 'board' }, 'dg@test.ly': { role: 'editor', name: 'مكلَّف المدير العام', unit: 'gm' }, 'dm@test.ly': { role: 'editor', name: 'مكلَّف العضو', unit: 'board' } };
const base = () => ({ roles, config: { main: { t1: 90, t2: 60, t3: 30 }, mail: { clerks: ['clerk@test.ly'], secret: ['sec@test.ly'], all: ['gmh@test.ly', 'mem@test.ly'], deleg: ['dg@test.ly', 'dm@test.ly'] } }, contracts: {}, needs: {}, batches: {}, extensions: {}, letters: {}, companies: {}, tickets: {}, notices: {},
  records: {}, assignments: {}, duties: {}, duty_work: {}, reports: {}, mail: {}, mail_seq: {}, mail_no: {}, mail_text: {}, files: {} });
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const login = (email, data, o) => open(Object.assign({ user: { email, displayName: roles[email].name }, data, tz: 'Africa/Tripoli' }, o || {}));
const db = (p, c) => p.evaluate(c => Object.fromEntries(window.__FAKEDB[c] || []), c);
const Y = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 4), TODAY = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
const addD = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
async function attach(p, key) { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(`[data-att-act="pick"][data-key="${key}"]`)]); await fc.setFiles({ name: 'letter.png', mimeType: 'image/png', buffer: PNG }); await p.waitForTimeout(500); }
async function fillEntry(p, o) { await p.fill('#ml-ref', o.ref); await p.fill('#ml-party', o.party); await p.fill('#ml-title', o.title);
  if (o.conf) await p.selectOption('#ml-conf', o.conf);
  for (const u of o.units || []) await p.check(`#ml-units input[value="${u}"]`);
  if (o.people) await p.fill('#ml-people', o.people);
  if (o.status) await p.selectOption('#ml-status', o.status); if (o.due) await p.fill('#ml-due', o.due); if (o.keep) await p.fill('#ml-keep', String(o.keep)); if (o.reply) await p.fill('#ml-reply', o.reply); }
const save = async p => { await p.click('[data-ml="save"]'); await p.waitForTimeout(500); };
const goMail = async p => { await p.evaluate(() => go('mail')); await p.waitForTimeout(350); };

(async () => {
  // ---- 1. administrator names the clerks
  const data = base(); delete data.config.mail;
  let s = await login('ad@test.ly', data), p = s.page;
  await goMail(p);
  ok(await p.locator('.page-head h2').innerText() === 'البريد الصادر والوارد', 'the section opens');
  ok(await p.locator('#nav [data-v="mail"]').count() === 1, 'the section is in the side menu');
  ok(await p.locator('#view .ml-cfwarn').count() === 1, 'the administrator is warned while nobody is named to see all confidential mail');
  await p.click('.toolbar [data-ml="cfg"]'); await p.waitForTimeout(300);
  ok(await p.locator('dialog textarea').count() === 0 && await p.locator('dialog .ml-cfwarn').count() === 1, 'the window has no typed address lists, and repeats the warning');
  const pick = async (k, q, n) => { await p.fill('#ml-cf-' + k, q); await p.waitForTimeout(80); if (n === undefined) await p.press('#ml-cf-' + k, 'Enter'); else await p.locator(`[data-ml-found="${k}"] [data-ml-pick]`).nth(n).click(); await p.waitForTimeout(80); };
  await p.fill('#ml-cf-clerks', 'موظف'); await p.waitForTimeout(80);
  ok(await p.locator('[data-ml-found="clerks"] [data-ml-pick]').count() === 1 && /موظف البريد/.test(await p.locator('[data-ml-found="clerks"]').innerText()), 'searching by name lists the matching account with its department');
  await p.press('#ml-cf-clerks', 'Enter'); await p.waitForTimeout(80);
  ok(/موظف البريد/.test(await p.locator('[data-ml-cfsec="clerks"] .ml-who').innerText()) && await p.locator('[data-ml-found="clerks"] [data-e="clerk@test.ly"]').count() === 0, 'the picked person shows as a card and leaves the suggestions');
  await p.fill('#ml-cf-clerks', 'nobody-like-this'); await p.waitForTimeout(80);
  ok(await p.locator('[data-ml-found="clerks"] [data-ml-pick]').count() === 0 && /لا حساب بهذا الاسم/.test(await p.locator('[data-ml-found="clerks"]').innerText()), 'a name with no account cannot be added');
  await pick('clerks', 'WV'); ok(/قارئ: لا يستطيع القيد/.test(await p.locator('[data-ml-cfsec="clerks"]').innerText()), 'a viewer named as a clerk is flagged');
  await p.click('[data-ml-rm="clerks"][data-e="wv@test.ly"]'); await p.waitForTimeout(80);
  ok(await p.locator('[data-ml-cfsec="clerks"] .ml-who').count() === 1, 'one click removes a person');
  await pick('secret', 'sec@test'); await pick('all', 'المدير العام', 0); await pick('all', 'mem'); await pick('deleg', 'مكلَّف المدير');
  ok(await p.locator('dialog .ml-cfwarn').count() === 0, 'the warning goes once somebody sees all confidential mail');
  await p.click('[data-ml="cfg-save"]'); await p.waitForTimeout(200);
  ok((await db(p, 'config')).mail === undefined && /يُضاف/.test(await p.locator('dialog .m-body').innerText()) && await p.locator('dialog .ml-rev').count() === 4, 'nothing is written before the summary of the change is confirmed');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/mail-clerks-review-ar.png' });
  await p.click('[data-ml="cfg-back"]'); await p.waitForTimeout(100);
  ok(await p.locator('[data-ml-cfsec="all"] .ml-who').count() === 2, 'going back keeps the choices');
  if (SHOTS) { await p.fill('#ml-cf-deleg', 'مكل'); await p.waitForTimeout(100); await p.screenshot({ path: SHOTS + '/mail-clerks-pick-ar.png' }); await p.fill('#ml-cf-deleg', ''); }
  await p.click('[data-ml="cfg-save"]'); await p.waitForTimeout(150); await p.click('[data-ml="cfg-ok"]'); await p.waitForTimeout(400);
  let cfg = (await db(p, 'config')).mail;
  ok(cfg.clerks.join() === 'clerk@test.ly' && cfg.secret.join() === 'sec@test.ly' && cfg.all.join() === 'gmh@test.ly,mem@test.ly' && cfg.deleg.join() === 'dg@test.ly', 'the four lists are saved with the account addresses');
  let lg = Object.values(await db(p, 'log')).filter(x => x.col === 'config' && x.id === 'mail');
  ok(lg.length === 1 && lg[0].user === 'ad@test.ly' && /\+المدير العام/.test(lg[0].summary) && lg[0].summary.length <= 500, 'the change is written to the activity log with who was added');
  ok(await p.locator('#view .ml-cfwarn').count() === 0, 'the page warning is gone');
  await p.click('.toolbar [data-ml="cfg"]'); await p.waitForTimeout(300); await p.click('[data-ml="cfg-save"]'); await p.waitForTimeout(200);
  ok(!(await p.evaluate(() => document.querySelector('dialog').open)) && Object.values(await db(p, 'log')).filter(x => x.id === 'mail').length === 1, 'saving with no change writes nothing');
  // the same permissions from the users page
  await p.evaluate(() => go('settings')); await p.waitForTimeout(600);
  const row = e => p.locator(`#users-box tr:has([data-act="mail-perm"][data-e="${e}"])`);
  ok(/مطّلع على السري/.test(await row('gmh@test.ly').innerText()) && /موظف بريد/.test(await row('clerk@test.ly').innerText()) && !/موظف بريد/.test(await row('w@test.ly').innerText()), 'the users table shows the mail permissions of each account');
  await p.click('[data-act="mail-perm"][data-e="dm@test.ly"]'); await p.waitForTimeout(300);
  ok(!(await p.isChecked('#ml-up-deleg')) && !(await p.isChecked('#ml-up-all')), 'the account window shows what it holds');
  await p.check('#ml-up-deleg'); await p.click('[data-ml="up-save"]'); await p.waitForTimeout(500);
  cfg = (await db(p, 'config')).mail; lg = Object.values(await db(p, 'log')).filter(x => x.id === 'mail');
  ok(cfg.deleg.join() === 'dg@test.ly,dm@test.ly' && cfg.all.length === 2 && lg.length === 2 && /مكلَّف بالخاص/.test(await row('dm@test.ly').innerText()), 'granting from the users page changes the same list, is logged, and the badge appears');
  await p.click('[data-act="mail-perm"][data-e="dm@test.ly"]'); await p.waitForTimeout(300); await p.uncheck('#ml-up-deleg'); await p.click('[data-ml="up-save"]'); await p.waitForTimeout(500);
  ok((await db(p, 'config')).mail.deleg.join() === 'dg@test.ly' && !/مكلَّف بالخاص/.test(await row('dm@test.ly').innerText()), 'and withdrawing it from there too');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/users-mail-badges-ar.png' });
  ok(s.errors.length === 0, 'no page errors (admin) ' + s.errors.join(' | ')); await s.browser.close();

  // ---- 2. the clerk registers incoming letters: scan required, serial numbers, referral
  const d2 = base();
  s = await login('clerk@test.ly', d2); p = s.page; await goMail(p);
  ok(await p.locator('[data-ml="new"][data-dir="in"]').count() === 1 && await p.locator('[data-ml="cfg"]').count() === 0, 'clerk registers incoming; clerk settings are for the administrator');
  await p.click('[data-ml="new"][data-dir="in"]'); await p.waitForTimeout(200);
  await fillEntry(p, { ref: 'د.م/455', party: 'ديوان المحاسبة <img src=x onerror=window.__xss++>', title: 'طلب بيانات المبيعات <img src=x onerror=window.__xss++>', units: ['w'], status: 'open' });
  await save(p);
  ok((await p.locator('#f-err').innerText()).includes('موعد الرد'), 'awaiting a reply needs a due date');
  await p.fill('#ml-due', addD(TODAY, -2)); await save(p);
  ok((await p.locator('#f-err').innerText()).includes('صورة المراسلة'), 'an entry is refused without the scanned letter');
  await attach(p, 'mail'); await p.fill('#ml-keep', '5'); await save(p);
  let mail = await db(p, 'mail'), ids = Object.keys(mail), m1 = mail[ids[0]];
  ok(ids.length === 1 && m1.no === `وارد/${Y}/0001` && m1.seq === 1 && m1.year === +Y, 'first incoming number ' + (m1 && m1.no));
  ok((await db(p, 'mail_seq'))['in-' + Y].n === 1 && (await db(p, 'mail_no'))[`in-${Y}-1`].mail === ids[0], 'counter and index document written with the entry');
  ok(m1.vis.includes('w') && m1.vis.includes('gm') && m1.people.length === 0 && m1.conf === 'normal' && m1.keep === 5, 'visible to the unit, the units above it and the general department');
  const f1 = (await db(p, 'files'))[m1.attachments[0].id];
  ok(f1 && f1.scope.k === 'mail' && f1.scope.id === ids[0], 'the scanned file inherits the access of its entry');
  await p.click('[data-ml="new"][data-dir="in"]'); await p.waitForTimeout(200);
  await fillEntry(p, { ref: 'ت/12', party: 'وزارة الاقتصاد', title: 'تعميم أسعار', units: ['w', 'e'], status: 'info' }); await attach(p, 'mail'); await save(p);
  await p.click('[data-ml="new"][data-dir="out"]'); await p.waitForTimeout(200);
  await fillEntry(p, { ref: 'ص/77', party: 'شركة الخليج', title: 'إخطار توريد', units: ['e'], status: 'info' }); await attach(p, 'mail'); await save(p);
  mail = await db(p, 'mail'); const nos = Object.values(mail).map(x => x.no).sort();
  ok(nos.join() === [`صادر/${Y}/0001`, `وارد/${Y}/0001`, `وارد/${Y}/0002`].join(), 'incoming and outgoing keep separate series: ' + nos.join(' '));
  ok(await p.locator('.ml-tw tbody tr').count() === 3, 'the clerk sees every ordinary letter');
  ok(await p.locator('.ml-k.crit b').innerText() === '1', 'one letter is past its reply date');
  await p.fill('#ml-q', 'ديوان'); await p.waitForTimeout(450); ok(await p.locator('.ml-tw tbody tr').count() === 1, 'search by party');
  await p.fill('#ml-q', ''); await p.waitForTimeout(450);
  if (SHOTS) await p.screenshot({ path: SHOTS + '/mail-register-ar.png', fullPage: true });
  await p.click('.ml-tw tbody tr >> nth=0'); await p.waitForTimeout(300);
  ok(await p.locator('.drawer[data-ml-doc]').count() === 1 && await p.locator('.drawer .att-item').count() >= 1, 'entry drawer with the scanned letter');
  await p.waitForTimeout(600);
  ok(await p.locator('.drawer.ml-wide [data-ml-prev] .ml-pvbody img').count() === 1, 'the scanned letter is shown beside the entry');
  ok(await p.locator('[data-ml-pvp]').isEnabled(), 'the preview can be printed');
  const [pop] = await Promise.all([p.waitForEvent('popup'), p.evaluate(() => { window.__printed = 0; const o = window.open; window.open = function () { const w = o.apply(window, arguments); if (w) w.print = () => { window.__printed++; }; return w; }; document.querySelector('[data-ml-pvp]').click(); })]);
  await p.waitForTimeout(500);
  ok(await pop.locator('img').count() === 1 && await p.evaluate(() => window.__printed) === 1, 'print opens a plain window holding only the pages and prints it'); await pop.close();
  await p.click('[data-ml-pvz]'); ok(await p.locator('.ml-pvbody.zoom').count() === 1, 'the page can be enlarged'); await p.click('[data-ml-pvz]');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/mail-entry-ar.png' });
  ok(await p.evaluate(() => window.__xss) === 0, 'no script ran from letter fields');
  ok(s.errors.length === 0, 'no page errors (clerk) ' + s.errors.join(' | '));
  const snap = { mail: await db(p, 'mail'), mail_seq: await db(p, 'mail_seq'), mail_no: await db(p, 'mail_no'), files: await db(p, 'files') };
  await s.browser.close();
  const seed = extra => Object.assign(base(), JSON.parse(JSON.stringify(snap)), extra || {});
  const idOf = no => Object.keys(snap.mail).find(k => snap.mail[k].no === no);

  // ---- 3. the unit it was referred to: sees it, the workspace board and the report read from the register, reply closes it
  s = await login('w@test.ly', seed()); p = s.page; await goMail(p);
  ok(await p.locator('.ml-tw tbody tr').count() === 2, 'unit w sees the two letters referred to it, not the third');
  ok(await p.locator('[data-ml="new"][data-dir="in"]').count() === 0 && await p.locator('[data-ml="new"][data-dir="out"]').count() === 1, 'a department editor registers outgoing only');
  const wk = await p.evaluate(() => window.__dw.entries().filter(e => window.__dw.isMailId(e.id)).map(e => e.unit + ':' + e.status + ':' + e.dir));
  ok(wk.filter(x => x.startsWith('w:')).length === 2 && wk.includes('w:open:in'), 'the unit register reads from the mail section: ' + wk.join(' '));
  await p.evaluate(() => { S.dt.ui.unit = 'w'; S.dt.ui.tab = 'guide'; S.dt.ui.tool = null; go('duties'); }); await p.waitForTimeout(400);
  ok((await p.locator('#dw-board .dw-bc.late').innerText()).includes('طلب بيانات المبيعات'), 'the late reply shows on the unit board');
  const rep = await p.evaluate(() => { const m = window.__periodic.build('w', 'm', TODAY_ISO); return m.mail; });
  ok(rep.in === 2 && rep.out === 0 && rep.late === 1, 'monthly report counts the unit mail: ' + JSON.stringify(rep));
  await goMail(p); await p.click(`tr[data-ml-open="${idOf(`وارد/${Y}/0001`)}"]`); await p.waitForTimeout(250);
  ok(await p.locator('.drawer [data-ml="edit"]').count() === 0 && await p.locator('.drawer [data-ml="status"]').count() === 1, 'the unit changes the status but does not edit the entry');
  await p.click('.drawer [data-ml="reply"]'); await p.waitForTimeout(250);
  ok(await p.inputValue('#ml-reply') === `وارد/${Y}/0001` && await p.isDisabled('#ml-units input[value="e"]') && await p.isChecked('#ml-units input[value="w"]'), 'the reply form carries the entry it answers and is locked to the unit');
  await p.fill('#ml-ref', 'غ/9'); await attach(p, 'mail'); await save(p); await p.waitForTimeout(400);
  mail = await db(p, 'mail');
  ok(mail[idOf(`وارد/${Y}/0001`)].status === 'replied' && Object.values(mail).some(x => x.no === `صادر/${Y}/0002` && x.replyTo === `وارد/${Y}/0001`), 'registering the reply closes the incoming letter and takes the next outgoing number');
  // a work item linked to the letter, with its own supporting document
  await p.evaluate(() => { closeDrawer(); window.__dw.openTool('w', 9, 'log'); }); await p.waitForTimeout(300);
  await p.click('[data-dw="add"]'); await p.fill('#dw-f-title', 'إعداد الرد على الديوان'); await p.fill('#dw-f-mailNo', 'وارد/9999/1'); await p.click('[data-dw="save"]'); await p.waitForTimeout(250);
  ok((await p.locator('#f-err').innerText()).includes('لا يوجد'), 'an unknown mail number is refused');
  await p.fill('#dw-f-mailNo', `وارد/${Y}/0001`); await attach(p, 'dw'); await p.click('[data-dw="save"]'); await p.waitForTimeout(400);
  const w1 = Object.values(await db(p, 'duty_work'))[0];
  ok(w1 && w1.mail === idOf(`وارد/${Y}/0001`) && w1.mailNo === `وارد/${Y}/0001` && w1.attachments.length === 1, 'work item linked to the letter and carrying its supporting document');
  const fw = (await db(p, 'files'))[w1.attachments[0].id]; ok(fw.scope.k === 'units' && fw.scope.u.includes('w'), 'the supporting document is scoped to the unit');
  ok(await p.locator('.dw-tw [data-dw-mail]').count() === 1, 'the linked letter shows in the work register');
  await p.click('.dw-tw [data-dw-mail]'); await p.waitForTimeout(300); ok(await p.locator('.drawer[data-ml-doc]').count() === 1, 'the link opens the letter');
  ok(s.errors.length === 0, 'no page errors (unit) ' + s.errors.join(' | ')); await s.browser.close();

  // ---- 4. another unit and a viewer
  s = await login('boss@test.ly', seed()); p = s.page; await goMail(p);
  ok(await p.locator('.ml-tw tbody tr').count() === 0, 'a unit the letters were not referred to sees none');
  await s.browser.close();
  s = await login('wv@test.ly', seed()); p = s.page; await goMail(p);
  ok(await p.locator('.ml-tw tbody tr').count() === 2 && await p.locator('[data-ml="new"]').count() === 0, 'a viewer reads the unit mail and registers nothing');
  await p.click('.ml-tw tbody tr >> nth=0'); await p.waitForTimeout(250); ok(await p.locator('.drawer [data-ml]').count() === 0, 'a viewer has no actions on an entry');
  await s.browser.close();

  // ---- 5. confidential mail
  s = await login('sec@test.ly', seed()); p = s.page; await goMail(p);
  await p.click('[data-ml="new"][data-dir="in"]'); await p.waitForTimeout(200);
  ok(await p.locator('#ml-conf option').count() === 1 && await p.inputValue('#ml-conf') === 'secret' && await p.isHidden('#ml-ubox'), 'confidential form: named people instead of departments');
  await fillEntry(p, { ref: 'س/1', party: 'النائب العام', title: 'مراسلة سرية', people: 'boss@test.ly' }); await attach(p, 'mail'); await save(p);
  mail = await db(p, 'mail'); const sc = Object.values(mail).find(x => x.conf === 'secret');
  ok(sc && sc.no === `وارد/${Y}/0003` && sc.vis.length === 0 && sc.units.length === 0 && sc.people.join() === 'boss@test.ly', 'confidential entry: next number in the same series, no unit visibility');
  ok(await p.evaluate(() => window.__mail.work().every(e => !e.title.includes('سرية'))), 'confidential letters never reach unit registers or reports');
  const snap2 = { mail: await db(p, 'mail'), mail_seq: await db(p, 'mail_seq'), mail_no: await db(p, 'mail_no'), files: await db(p, 'files') }; await s.browser.close();
  const seed2 = extra => Object.assign(base(), JSON.parse(JSON.stringify(snap2)), extra || {});
  s = await login('boss@test.ly', seed2()); p = s.page; await goMail(p);
  ok(await p.locator('.ml-tw tbody tr').count() === 1 && (await p.locator('.ml-tw tbody tr').innerText()).includes('سري'), 'the named person sees the confidential letter');
  await s.browser.close();
  s = await login('clerk@test.ly', seed2()); p = s.page; await goMail(p);
  ok(await p.locator('.ml-tw tbody tr').count() === 3, 'a mail clerk does not see confidential letters');

  await s.browser.close();
  // ---- 5b. who sees confidential mail, and the private letters between the board member and the general manager
  s = await login('ad@test.ly', seed2()); p = s.page; await goMail(p);
  ok(await p.locator('.ml-tw tbody tr').count() === 3, 'an administrator account does not see confidential mail as such');
  await s.browser.close();
  s = await login('gmh@test.ly', seed2()); p = s.page; await goMail(p);
  ok(await p.locator('.ml-tw tbody tr').count() === 4 && (await p.locator('.ml-tw').innerText()).includes('مراسلة سرية'), 'the general manager sees every letter, confidential ones included');
  await s.browser.close();
  s = await login('dg@test.ly', seed2()); p = s.page; await goMail(p);
  ok(await p.locator('.ml-tw tbody tr').filter({ hasText: 'مراسلة سرية' }).count() === 0, 'the entrusted person does not see other confidential mail');
  await p.click('[data-ml="new"][data-dir="out"]'); await p.waitForTimeout(200);
  ok((await p.locator('#ml-conf option').allInnerTexts()).some(t => t.includes('خاص')) && await p.locator('#ml-conf option[value="secret"]').count() === 0, 'the entrusted person registers private letters, not confidential ones');
  await p.selectOption('#ml-conf', 'private');
  await fillEntry(p, { ref: 'خ/1', party: 'عضو لجنة الإدارة', title: 'مراسلة خاصة بين العضو والمدير العام', people: 'gmh@test.ly, mem@test.ly' }); await attach(p, 'mail'); await save(p);
  mail = await db(p, 'mail'); const pv1 = Object.values(mail).find(x => x.conf === 'private');
  ok(pv1 && pv1.by === 'dg@test.ly' && pv1.vis.length === 0 && pv1.units.length === 0 && pv1.people.join() === 'gmh@test.ly,mem@test.ly', 'private letter registered by the entrusted person, naming the two only');
  ok((await p.locator('.ml-tw tbody tr').filter({ hasText: 'مراسلة خاصة' }).innerText()).includes('خاص'), 'it shows as private to the one who registered it');
  const snap3 = { mail: await db(p, 'mail'), mail_seq: await db(p, 'mail_seq'), mail_no: await db(p, 'mail_no'), files: await db(p, 'files') }; await s.browser.close();
  const seed3 = () => Object.assign(base(), JSON.parse(JSON.stringify(snap3)));
  s = await login('mem@test.ly', seed3()); p = s.page; await goMail(p);
  ok(await p.locator('.ml-tw tbody tr').filter({ hasText: 'مراسلة خاصة' }).count() === 1, 'the board member sees the private letter');
  await s.browser.close();
  s = await login('dm@test.ly', seed3()); p = s.page; await goMail(p);
  ok(await p.locator('.ml-tw tbody tr').filter({ hasText: 'مراسلة خاصة' }).count() === 0, 'the other entrusted person does not see it unless named');
  await s.browser.close();
  s = await login('clerk@test.ly', seed2()); p = s.page; await goMail(p);

  // ---- 6. cancellation keeps the number
  await p.click(`tr[data-ml-open="${idOf(`وارد/${Y}/0002`)}"]`); await p.waitForTimeout(250); await p.click('.drawer [data-ml="cancel"]'); await p.waitForTimeout(200);
  await p.click('[data-ml="cancel-save"]'); await p.waitForTimeout(200); ok((await p.locator('#f-err').innerText()).length > 0, 'cancelling needs a reason');
  await p.fill('#ml-c-note', 'قُيّدت مرتين'); await p.click('[data-ml="cancel-save"]'); await p.waitForTimeout(400);
  mail = await db(p, 'mail'); const cx = mail[idOf(`وارد/${Y}/0002`)];
  ok(cx.status === 'cancelled' && cx.cancelNote === 'قُيّدت مرتين' && cx.no === `وارد/${Y}/0002`, 'cancelled entry stays with its number and reason');
  ok(await p.locator('.ml-tw tr.ml-x').count() === 1, 'cancelled entry stays visible in the register');
  await p.evaluate(() => closeDrawer()); await p.click('[data-ml="new"][data-dir="in"]'); await p.waitForTimeout(200); await fillEntry(p, { ref: 'ت/13', party: 'وزارة الاقتصاد', title: 'تعميم ثانٍ', units: ['w'], status: 'info' }); await attach(p, 'mail'); await save(p);
  ok(Object.values(await db(p, 'mail')).some(x => x.no === `وارد/${Y}/0004`), 'the cancelled number is not reused');
  ok(s.errors.length === 0, 'no page errors (cancel) ' + s.errors.join(' | ')); await s.browser.close();

  // ---- 7. the old register entries move once and are not counted twice
  const d7 = seed2(); d7.duty_work.O1 = { unit: 'gm-fo', path: ['gm-fo'], duty: 10, tool: 'io', dir: 'in', party: 'ديوان المحاسبة', oversight: true, title: 'طلب قديم', ref: 'ق/1', date: '2025-11-03', due: '2025-11-20', status: 'open', by: 'fo@test.ly', byName: 'FO', ts: '2025-11-03T08:00:00Z', log: [] };
  d7.duty_work.O2 = { unit: 'gm-fo', path: ['gm-fo'], duty: 10, tool: 'io', dir: 'out', party: 'المراجعة الداخلية', title: 'رد قديم', date: '2025-12-01', status: 'replied', by: 'fo@test.ly', byName: 'FO', ts: '2025-12-01T08:00:00Z', log: [] };
  s = await login('ad@test.ly', d7); p = s.page; await goMail(p);
  const before = await p.evaluate(() => window.__dw.entries().filter(e => e.tool === 'io' && e.unit === 'gm-fo').length);
  ok((await p.locator('[data-ml="move"]').innerText()).includes('(2)'), 'the administrator is offered the two old entries');
  await p.click('[data-ml="move"]'); await p.waitForTimeout(200); await p.click('[data-ml="move-go"]'); await p.waitForTimeout(900);
  mail = await db(p, 'mail'); const mvd = Object.values(mail).filter(x => x.from);
  ok(mvd.length === 2 && mvd.some(x => x.no === 'وارد/2025/0001' && x.regDate === '2025-11-03' && x.status === 'open') && mvd.some(x => x.no === 'صادر/2025/0001'), 'moved with numbers in the year of each entry, dates kept');
  ok(Object.keys(await db(p, 'duty_work')).length === 2, 'the old entries themselves are untouched');
  const after = await p.evaluate(() => window.__dw.entries().filter(e => e.tool === 'io' && e.unit === 'gm-fo').length);
  ok(before === 2 && after === 2, `not counted twice after the move (${before} → ${after})`);
  ok(await p.locator('[data-ml="move"]').count() === 0, 'nothing left to move');
  // legal hold
  const hid = Object.keys(mail).find(k => mail[k].no === `وارد/${Y}/0001`);
  await p.click(`tr[data-ml-open="${hid}"]`); await p.waitForTimeout(250); await p.click('.drawer [data-ml="hold"]'); await p.waitForTimeout(500);
  ok((await db(p, 'mail'))[hid].hold && await p.locator('.drawer [data-ml="cancel"]').count() === 0, 'an entry under legal hold cannot be cancelled');
  ok(s.errors.length === 0, 'no page errors (move) ' + s.errors.join(' | ')); await s.browser.close();

  // ---- 7b. office scanner: the scan folder (browser) and the connected scanner (desktop app), both stood in for here
  const PNG64 = PNG.toString('base64');
  const fakeScan = `window.__scanCalls=[];window.bregaDesktop={scan:async o=>{window.__scanCalls.push(o);return o.source==='feeder'?{ok:false,error:'empty'}:{ok:true,pages:[{type:'image/png',data:'${PNG64}'}]}}};
    window.showDirectoryPicker=async()=>({name:'Scans',queryPermission:async()=>'granted',values:async function*(){const bin=atob('${PNG64}'),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      yield {kind:'file',name:'old.png',getFile:async()=>new File([u],'old.png',{type:'image/png',lastModified:Date.now()-864e5})};
      yield {kind:'file',name:'scan-0001.png',getFile:async()=>new File([u],'scan-0001.png',{type:'image/png',lastModified:Date.now()-6e4})};
      yield {kind:'file',name:'notes.txt',getFile:async()=>new File(['x'],'notes.txt')};yield {kind:'directory',name:'sub'}}});`;
  s = await login('clerk@test.ly', seed2(), { extraInit: fakeScan }); p = s.page; await goMail(p);
  await p.click('[data-ml="new"][data-dir="in"]'); await p.waitForTimeout(200);
  ok(await p.locator('[data-att-act="folder"][data-key="mail"]').count() === 1 && await p.locator('[data-att-act="device"][data-key="mail"]').count() === 1, 'scan folder and connected scanner buttons are offered');
  await p.click('[data-att-act="folder"][data-key="mail"]'); await p.waitForTimeout(400);
  ok(await p.locator('.att-dlg .att-fr').count() === 2 && await p.locator('.att-dlg .att-fr input:checked').count() === 1, 'the folder lists PDF and image files only, the fresh scan preselected');
  ok((await p.locator('.att-dlg .att-fr >> nth=0').innerText()).includes('scan-0001.png'), 'newest file first');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/scan-folder-ar.png' });
  await p.click('.att-dlg [data-ad="ok"]'); await p.waitForTimeout(600);
  ok(await p.locator('[data-att="mail"] .att-item:not(.pend)').count() === 1, 'the chosen scan is attached from the folder');
  await p.click('[data-att-act="device"][data-key="mail"]'); await p.waitForTimeout(300);
  ok(await p.isDisabled('.att-dlg [data-ad="ok"]'), 'nothing to attach before a page is scanned');
  await p.selectOption('.att-dlg [data-f="source"]', 'feeder'); await p.click('.att-dlg [data-ad="scan"]'); await p.waitForTimeout(400);
  ok((await p.locator('.att-dlg [data-msg]').innerText()).includes('الملقّم'), 'an empty feeder is reported in plain words');
  await p.selectOption('.att-dlg [data-f="source"]', 'flatbed'); await p.click('.att-dlg [data-ad="scan"]'); await p.waitForTimeout(500); await p.click('.att-dlg [data-ad="scan"]'); await p.waitForTimeout(500);
  ok(await p.locator('.att-dlg .att-pt').count() === 2, 'two pages scanned one after another');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/scan-device-ar.png' });
  await p.click('.att-dlg [data-ad="ok"]'); await p.waitForTimeout(800);
  const calls = await p.evaluate(() => window.__scanCalls);
  ok(calls.length === 3 && calls[1].source === 'flatbed' && calls[1].dpi === 300 && calls[1].color === 'gray', 'the scanner is asked with the chosen settings');
  const stl = await p.evaluate(() => ATT.val('mail'));
  ok(stl.length === 2 && /\.pdf$/.test(stl[1].name) && stl[1].pages === 2 && stl[1].scanned, 'the scanned pages are attached as one PDF: ' + JSON.stringify(stl[1] && { n: stl[1].name, p: stl[1].pages }));
  ok(s.errors.length === 0, 'no page errors (office scanner) ' + s.errors.join(' | ')); await s.browser.close();
  s = await login('clerk@test.ly', seed2(), { extraInit: 'delete window.showDirectoryPicker;try{Object.defineProperty(window,"showDirectoryPicker",{value:undefined})}catch(e){}' }); p = s.page; await goMail(p);
  await p.click('[data-ml="new"][data-dir="in"]'); await p.waitForTimeout(200);
  ok(await p.locator('[data-att-act="device"]').count() === 0 && await p.locator('[data-att-act="folder"]').count() === 0 && await p.locator('[data-att-act="scan"][data-key="mail"]').count() === 1, 'a browser without these abilities shows the camera scanner and file upload only');
  await s.browser.close();

  // ---- 7c. phase three: text of the scan and search inside it, reply reminders in the bell, retention
  const stubOcr = `window.__ocrRuns=0;Object.defineProperty(window,'OCRImport',{configurable:true,get(){return window.__ocrv},set(v){v._.worker=async()=>({recognize:async()=>{window.__ocrRuns++;return {data:{text:'محضر استلام شحنة الديزل رقم 7781\\nالمستودع الرئيسي'}}}});window.__ocrv=v}});`;
  const d9 = seed2(); const oldId = 'OLD1';
  d9.mail[oldId] = { dir: 'in', year: 2021, seq: 1, no: 'وارد/2021/0001', ref: 'ق/5', date: '2021-03-01', party: 'جهة قديمة', title: 'مراسلة قديمة', cat: '', conf: 'normal', units: ['w'], vis: ['w', 'gm'], people: [], status: 'info', due: '', repliedAt: '', replyTo: '', contractNo: '', note: '', keep: 2, attachments: [], from: 'X', by: 'ad@test.ly', byName: 'AD', ts: '2021-03-01T08:00:00Z', regDate: '2021-03-01', updatedAt: '2021-03-01T08:00:00Z', updatedBy: 'ad@test.ly', log: [] };
  s = await login('clerk@test.ly', d9, { extraInit: stubOcr }); p = s.page; await goMail(p);
  ok((await p.locator('.ml-exp').innerText()).includes('1'), 'the clerk is told that one entry passed its retention period');
  await p.selectOption('#ml-st', 'expired'); await p.waitForTimeout(200);
  ok(await p.locator('.ml-tw tbody tr').count() === 1 && (await p.locator('.ml-tw tbody tr').innerText()).includes('وارد/2021/0001'), 'retention filter lists it');
  await p.click('.ml-tw tbody tr'); await p.waitForTimeout(250);
  ok((await p.locator('.drawer .dl').innerText()).includes('انتهت مدة الحفظ') && (await db(p, 'mail'))[oldId], 'the entry shows the end of its retention and is not deleted');
  await p.evaluate(() => closeDrawer()); await p.selectOption('#ml-st', ''); await p.waitForTimeout(200);
  const BIG = Buffer.from((await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 640, 480); x.fillStyle = '#000'; x.font = '40px sans-serif'; x.fillText('7781', 60, 120); return c.toDataURL('image/png'); })).split(',')[1], 'base64');
  await p.click('[data-ml="new"][data-dir="in"]'); await p.waitForTimeout(200);
  await fillEntry(p, { ref: 'م/90', party: 'المستودع', title: 'إشعار استلام', units: ['w'], status: 'info' });
  { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-att-act="pick"][data-key="mail"]')]); await fc.setFiles({ name: 'page.png', mimeType: 'image/png', buffer: BIG }); await p.waitForTimeout(700); }
  await save(p); await p.waitForTimeout(3200);
  mail = await db(p, 'mail'); const tid = Object.keys(mail).find(k => mail[k].title === 'إشعار استلام'), mt = (await db(p, 'mail_text'))[tid];
  ok(mail[tid].ocr === 1 && mt && mt.t.includes('الديزل') && mt.by === 'clerk@test.ly' && await p.evaluate(() => window.__ocrRuns) === 1, 'the text of the scan is read after registration and kept beside the entry');
  await p.fill('#ml-q', 'الديزل'); await p.waitForTimeout(450);
  ok(await p.locator('.ml-tw tbody tr').count() === 0, 'the ordinary search does not look inside scans');
  await p.click('[data-ml="deep"]'); await p.waitForTimeout(500);
  ok(await p.locator('.ml-tw tbody tr').count() === 1 && (await p.locator('.ml-hit').innerText()).includes('الديزل'), 'search inside the scanned text finds the letter and shows where');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/mail-deep-search-ar.png', fullPage: true });
  await p.click('.ml-tw tbody tr'); await p.waitForTimeout(250); await p.click('.drawer [data-ml="text"]'); await p.waitForTimeout(250);
  ok((await p.locator('.drawer .ml-text').innerText()).includes('7781'), 'the read text can be shown in the entry');
  ok(s.errors.length === 0, 'no page errors (text and retention) ' + s.errors.join(' | ')); await s.browser.close();
  // reminders
  s = await login('w@test.ly', seed()); p = s.page; await p.waitForTimeout(700);
  const al = await p.evaluate(() => window.__mail.alerts().map(a => a.id.split('-').slice(0, 2).join('-') + ':' + a.prio));
  ok(al.length === 1 && al[0] === 'ml-late:3', 'the unit is reminded of the letter past its reply date: ' + al.join(' '));
  await p.click('#nt-btn'); await p.waitForTimeout(300);
  ok((await p.locator('#nt-panel').innerText()).includes('مراسلة تأخر الرد عليها'), 'the reminder shows in the notification bell');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/mail-bell-ar.png' });
  await p.locator('#nt-panel').getByText('مراسلة تأخر الرد عليها').first().click(); await p.waitForTimeout(500);
  ok(await p.locator('.drawer[data-ml-doc]').count() === 1, 'the reminder opens the letter');
  ok(s.errors.length === 0, 'no page errors (reminders) ' + s.errors.join(' | ')); await s.browser.close();
  s = await login('boss@test.ly', seed()); p = s.page; await p.waitForTimeout(600);
  ok((await p.evaluate(() => window.__mail.alerts().length)) === 0, 'no reminders for a unit the letter was not referred to'); await s.browser.close();

  // ---- 8. English + dark, and the home tile
  s = await login('clerk@test.ly', seed2(), { lang: 'en', theme: 'dark' }); p = s.page; await goMail(p);
  ok(await p.locator('.page-head h2').innerText() === 'Incoming & outgoing mail' && (await p.locator('[data-ml="new"][data-dir="in"]').innerText()).includes('Register incoming'), 'English interface');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/mail-register-en-dark.png', fullPage: true });
  ok(s.errors.length === 0, 'no page errors (EN dark) ' + s.errors.join(' | ')); await s.browser.close();

  console.log(fails ? `MAIL: ${fails} failed` : 'MAIL OK'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
