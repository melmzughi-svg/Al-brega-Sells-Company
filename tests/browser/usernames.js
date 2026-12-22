/* User-name accounts (no e-mail): the admin's form in Settings creates the account in a second app instance with one
   re-auth and writes roles/<name>@u.brega-sales.web.app {uid, mustChange} + log; validation; sign-in by user name; no
   e-mail verification gate; the temporary password must be changed first; no e-mail reset; editing keeps the uid. */
const { open } = require('./harness');
const D = '@u.brega-sales.web.app';
const out = {};
const msg = id => `document.getElementById('${id}').textContent`;
(async () => {
  // 1) admin creates an account
  {
    const roles = { 'admin@test.ly': { role: 'admin', name: 'Admin' }, ['taken1' + D]: { role: 'viewer', name: 'T', uid: 'u-t' } };
    const { browser, page, errors } = await open({ user: { email: 'admin@test.ly', displayName: 'A', uid: 'uid-admin', metadata: { lastSignInTime: new Date(Date.now() - 3600e3).toISOString() } }, data: { roles }, fail: null });
    await page.evaluate(() => { window.__FAKE.taken = ['squat' + '@u.brega-sales.web.app']; go('settings'); }); await page.waitForTimeout(1000);
    out.panelShown = await page.evaluate(() => /حساب باسم مستخدم وكلمة مرور \(بلا بريد\)/.test(document.getElementById('mk-panel').textContent));
    out.noAdminOption = await page.evaluate(() => [...document.querySelectorAll('#mk-role option')].map(o => o.value).join() === 'viewer,editor');
    out.unitDefaultNone = await page.evaluate(() => document.getElementById('mk-unit').value === '');
    const tryMk = async (login, name, pw, pw2) => { await page.fill('#mk-login', login); await page.fill('#mk-name', name); await page.fill('#mk-pw', pw); await page.fill('#mk-pw2', pw2); await page.click('[data-act="mk-user"]'); await page.waitForTimeout(250); return page.evaluate(msg('mk-msg')); };
    out.badLogin = /حروف إنجليزية صغيرة/.test(await tryMk('Ali-1', 'علي', 'temp1234', 'temp1234'));
    out.shortLogin = /حروف إنجليزية صغيرة/.test(await tryMk('al', 'علي', 'temp1234', 'temp1234'));
    out.needName = /اسم صاحب الحساب/.test(await tryMk('ali1', '', 'temp1234', 'temp1234'));
    out.shortPw = /8 أحرف/.test(await tryMk('ali1', 'علي', 'short', 'short'));
    out.mismatch = /غير متطابقتين/.test(await tryMk('ali1', 'علي', 'temp1234', 'temp12345'));
    out.existingRole = /مستخدم من قبل/.test(await tryMk('taken1', 'علي', 'temp1234', 'temp1234'));
    out.noReauthYet = await page.evaluate(() => !window.__FBLOG.some(l => l[0] === 'reauth'));
    // name already registered in Authentication (someone signed up with it): clear message, no role written
    await tryMk('squat', 'علي', 'temp1234', 'temp1234'); await page.waitForTimeout(200);
    out.reauthAsked = await page.evaluate(() => { const d = document.getElementById('reauth'); return !!(d && d.open); });
    await page.fill('#ra-p', 'secret'); await page.click('#reauth button[type=submit]'); await page.waitForTimeout(700);
    out.squatMsg = /محجوز/.test(await page.evaluate(msg('mk-msg')));
    out.squatNoRole = await page.evaluate(() => !window.__FAKEDB.roles.has('squat@u.brega-sales.web.app'));
    // the real one
    await page.selectOption('#mk-role', 'editor'); await page.selectOption('#mk-unit', 'w');
    await tryMk('ali1', 'علي محمد', 'temp1234', 'temp1234'); await page.waitForTimeout(800);
    const r = await page.evaluate(() => window.__FAKEDB.roles.get('ali1@u.brega-sales.web.app'));
    out.roleWritten = JSON.stringify(r) === JSON.stringify({ unit: 'w', name: 'علي محمد', role: 'editor', uid: 'uid-ali1', mustChange: true });
    out.createdInSecondApp = await page.evaluate(() => window.__FBLOG.some(l => l[0] === 'create2' && l[1] === 'ali1@u.brega-sales.web.app' && l[2] === 8) && !window.__FBLOG.some(l => l[0] === 'register'));
    out.memoryOnly = await page.evaluate(() => window.__FBLOG.some(l => l[0] === 'persist2' && l[1] === 'none'));
    out.secondAppDeleted = await page.evaluate(() => window.__FBLOG.filter(l => l[0] === 'app-delete').length === 2);
    out.adminStillSignedIn = await page.evaluate(() => !window.__FBLOG.some(l => l[0] === 'signOut') && window.__me().email === 'admin@test.ly');
    out.logged = await page.evaluate(() => window.__FBLOG.some(l => l[0] === 'set' && l[1] === 'log' && l[3].action === 'إنشاء حساب باسم مستخدم' && l[3].id === 'ali1@u.brega-sales.web.app' && l[3].user === 'admin@test.ly'));
    out.successMsg = /أُنشئ الحساب/.test(await page.evaluate(msg('mk-msg')));
    out.fieldsCleared = await page.evaluate(() => ['mk-login', 'mk-name', 'mk-pw', 'mk-pw2'].every(i => document.getElementById(i).value === ''));
    out.tableShowsName = await page.evaluate(() => { const t = document.getElementById('users-box').textContent; return /ali1/.test(t) && /اسم مستخدم/.test(t) && /لم يغيّر كلمة المرور المؤقتة/.test(t) && !/ali1@u\.brega/.test(t); });
    // edit through the grant form: user name accepted, uid and flag kept, admin refused
    await page.evaluate(() => document.querySelector('[data-act="edit-role"][data-e="ali1"]').click()); await page.waitForTimeout(150);
    out.editFillsName = await page.evaluate(() => document.getElementById('u-email').value === 'ali1');
    await page.selectOption('#u-role', 'admin'); await page.click('[data-act="save-role"]'); await page.waitForTimeout(250);
    out.editNoAdmin = /لا يكون مديرًا/.test(await page.evaluate(msg('u-msg')));
    await page.selectOption('#u-role', 'viewer'); await page.selectOption('#u-unit', 'e'); await page.click('[data-act="save-role"]'); await page.waitForTimeout(500);
    out.editKeepsUid = await page.evaluate(() => JSON.stringify(window.__FAKEDB.roles.get('ali1@u.brega-sales.web.app')) === JSON.stringify({ uid: 'uid-ali1', mustChange: true, unit: 'e', name: 'علي محمد', role: 'viewer' }));
    await page.fill('#u-email', 'nobody'); await page.click('[data-act="save-role"]'); await page.waitForTimeout(250);
    out.editUnknownName = /لا يوجد حساب بهذا الاسم/.test(await page.evaluate(msg('u-msg')));
    // a user-name address cannot go in an authorization slot
    await page.fill('#slots-box tr[data-slot="slot-01"] [data-sf="email"]', 'ali1@u.brega-sales.web.app'); await page.click('[data-act="slots-save"]'); await page.waitForTimeout(200);
    out.slotRefused = /حسابات اسم المستخدم/.test(await page.evaluate(msg('slots-msg')));
    out.errors = errors;
    await page.screenshot({ path: '/tmp/work/usernames-settings.png', fullPage: false, clip: await page.evaluate(() => { const r = document.getElementById('mk-panel').getBoundingClientRect(); window.scrollBy(0, r.top - 80); const q = document.getElementById('mk-panel').getBoundingClientRect(); return { x: 0, y: Math.max(0, q.top - 10), width: 1366, height: Math.min(880, q.height + 20) }; }) });
    await browser.close();
  }
  // 2) sign-in by user name; no reset by e-mail; register refuses a user name
  {
    const { browser, page, errors } = await open({ user: null, data: {} });
    out.loginLabel = await page.evaluate(() => /اسم المستخدم/.test(document.querySelector('label[for="lg-u"]').textContent) && document.getElementById('lg-u').type === 'text');
    await page.fill('#lg-u', 'Ali1'); await page.fill('#lg-p', 'temp1234'); await page.click('#login button[type=submit]'); await page.waitForTimeout(300);
    out.signInByName = await page.evaluate(() => window.__FBLOG.some(l => l[0] === 'signIn' && l[1] === 'ali1@u.brega-sales.web.app'));
    await page.fill('#lg-u', 'a b'); await page.click('#login button[type=submit]'); await page.waitForTimeout(200);
    out.badNameNoCall = await page.evaluate(() => window.__FBLOG.filter(l => l[0] === 'signIn').length === 1 && /اسم المستخدم حروف/.test(document.querySelector('#login .lg-msg').textContent));
    await page.fill('#lg-u', 'w@test.ly'); await page.click('#login button[type=submit]'); await page.waitForTimeout(200);
    out.signInByEmail = await page.evaluate(() => window.__FBLOG.some(l => l[0] === 'signIn' && l[1] === 'w@test.ly'));
    await page.fill('#lg-u', 'ali1'); await page.click('#lg-reset'); await page.waitForTimeout(200);
    out.noResetForName = await page.evaluate(() => !window.__FBLOG.some(l => l[0] === 'reset') && /لا تُستعاد/.test(document.querySelector('#login .lg-msg').textContent));
    await page.click('#lg-sw'); await page.waitForTimeout(150);
    await page.fill('#lg-n', 'X'); await page.fill('#lg-u', 'ali1' + D); await page.fill('#lg-p', 'temp12345'); await page.click('#login button[type=submit]'); await page.waitForTimeout(200);
    out.registerRefusesName = await page.evaluate(() => !window.__FBLOG.some(l => l[0] === 'register') && /مدير النظام/.test(document.querySelector('#login .lg-msg').textContent));
    out.errors2 = errors;
    await browser.close();
  }
  // 3) first sign-in: no e-mail verification screen, temporary password must be changed
  {
    const roles = { ['ali1' + D]: { role: 'editor', name: 'علي محمد', unit: 'w', uid: 'uid-ali1', mustChange: true } };
    const { browser, page, errors } = await open({ user: { email: 'ali1' + D, displayName: 'علي محمد', uid: 'uid-ali1', emailVerified: false }, data: { roles } });
    out.noVerifyScreen = await page.evaluate(() => !window.__FBLOG.some(l => l[0] === 'verify') && !/تأكيد البريد|رسالة تحقق/.test(document.getElementById('login').textContent));
    out.mustChangeScreen = await page.evaluate(() => !!document.getElementById('mc-p') && !document.getElementById('login').hidden && /أول دخول/.test(document.getElementById('login').textContent));
    out.appLocked = await page.evaluate(() => !window.__me());
    await page.fill('#mc-p', 'newpass99'); await page.fill('#mc-c', 'newpass9'); await page.click('#login button[type=submit]'); await page.waitForTimeout(200);
    out.mcMismatch = await page.evaluate(() => /غير متطابقتين/.test(document.querySelector('#login .lg-msg').textContent) && !window.__FBLOG.some(l => l[0] === 'updatePassword'));
    await page.fill('#mc-c', 'newpass99'); await page.click('#login button[type=submit]');
    await page.waitForFunction(() => window.__FBLOG.some(l => l[0] === 'update' && l[1] === 'roles'), null, { timeout: 3000 }).catch(() => {});
    out.passwordChanged = await page.evaluate(() => window.__FBLOG.some(l => l[0] === 'updatePassword' && l[1] === 9));
    out.flagCleared = await page.evaluate(() => window.__FBLOG.some(l => l[0] === 'update' && l[1] === 'roles' && l[2] === 'ali1@u.brega-sales.web.app' && JSON.stringify(l[3]) === '{"mustChange":false}'));
    out.errors3 = errors;
    await browser.close();
  }
  // 4) after the change: opens normally, settings show the user name and no e-mail reset link; wrong uid gets nothing
  {
    const roles = { ['sara' + D]: { role: 'viewer', name: 'سارة', unit: 'e', uid: 'uid-sara' } };
    let o = await open({ user: { email: 'sara' + D, displayName: 'سارة', uid: 'uid-sara', emailVerified: false }, data: { roles } });
    out.opens = await o.page.evaluate(() => !!window.__me() && window.__me().login === 'sara' && (!document.getElementById('login') || document.getElementById('login').hidden));
    await o.page.evaluate(() => go('settings')); await o.page.waitForTimeout(600);
    out.myAccountShowsName = await o.page.evaluate(() => { const h = document.querySelector('.panel .section-title small').textContent; return h === 'sara'; });
    out.noEmailResetLink = await o.page.evaluate(() => !document.querySelector('[data-act="pw-reset"]'));
    out.noUsersPanelForViewer = await o.page.evaluate(() => !document.getElementById('mk-panel'));
    out.errors4 = o.errors; await o.browser.close();
    o = await open({ user: { email: 'sara' + D, displayName: 'x', uid: 'uid-squatter', emailVerified: false }, data: { roles } });
    out.squatterNoRole = await o.page.evaluate(() => !window.__me() && /ليست له صلاحية/.test(document.getElementById('login').textContent));
    await o.browser.close();
  }
  const errs = [].concat(out.errors, out.errors2, out.errors3, out.errors4).filter(e => !/favicon|ERR_|net::/.test(e));
  delete out.errors; delete out.errors2; delete out.errors3; delete out.errors4;
  console.log(JSON.stringify(out, null, 1));
  const bad = Object.entries(out).filter(([k, v]) => v !== true).map(([k]) => k);
  if (errs.length) console.log('page errors:', errs);
  if (bad.length || errs.length) { console.log('FAILED:', bad.join(', ')); process.exit(1); }
  console.log('USERNAMES OK');
})().catch(e => { console.error(e); process.exit(1); });
