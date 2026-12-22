/* Ready-made authorization slots: 20 slots created in Firestore on first open, prepared rows grant nothing,
   bulk activation with one re-auth writes roles/{email} + log, validation (bad/duplicate e-mail, self-demotion), clear, English */
const { open } = require('./harness');
const roles = { 'admin@test.ly': { role: 'admin', name: 'Admin' }, 'old@test.ly': { role: 'viewer', name: 'Old' } };
const out = {};
const slot = n => `#slots-box tr[data-slot="slot-${String(n).padStart(2, '0')}"]`;
(async () => {
  const { browser, page, errors } = await open({ user: { email: 'admin@test.ly', displayName: 'A', metadata: { lastSignInTime: new Date(Date.now() - 3600e3).toISOString() } }, data: { roles } });
  await page.evaluate(() => go('settings')); await page.waitForTimeout(1000);
  out.twentyRows = await page.evaluate(() => document.querySelectorAll('#slots-box tr[data-slot]').length === 20);
  out.created = await page.evaluate(() => window.__FAKEDB.role_slots && window.__FAKEDB.role_slots.size === 20 && window.__FAKEDB.role_slots.get('slot-07').role === 'editor');
  out.allWaiting = await page.evaluate(() => [...document.querySelectorAll('#slots-box tr[data-slot] .pill')].every(p => /بانتظار البريد/.test(p.textContent)));
  // prepare names only, save: no role granted
  await page.fill(slot(1) + ' [data-sf="name"]', 'زميل أول'); await page.selectOption(slot(1) + ' [data-sf="unit"]', 'w');
  await page.fill(slot(2) + ' [data-sf="name"]', 'زميل ثان'); await page.selectOption(slot(2) + ' [data-sf="role"]', 'viewer');
  await page.click('[data-act="slots-save"]'); await page.waitForTimeout(500);
  out.draftSaved = await page.evaluate(() => window.__FAKEDB.role_slots.get('slot-01').name === 'زميل أول' && window.__FAKEDB.role_slots.get('slot-01').unit === 'w');
  out.draftGrantsNothing = await page.evaluate(() => window.__FAKEDB.roles.size === 2);
  out.noReauthForDraft = await page.evaluate(() => !window.__FBLOG.some(l => l[0] === 'reauth'));
  // validation
  await page.fill(slot(1) + ' [data-sf="email"]', 'not-an-email'); await page.click('[data-act="slots-activate"]'); await page.waitForTimeout(200);
  out.badEmail = await page.evaluate(() => /البريد غير صحيح/.test(document.getElementById('slots-msg').textContent));
  await page.fill(slot(1) + ' [data-sf="email"]', 'One@Test.ly'); await page.fill(slot(2) + ' [data-sf="email"]', 'one@test.ly');
  await page.click('[data-act="slots-activate"]'); await page.waitForTimeout(200);
  out.duplicate = await page.evaluate(() => /مكرر/.test(document.getElementById('slots-msg').textContent));
  await page.fill(slot(2) + ' [data-sf="email"]', 'admin@test.ly'); await page.click('[data-act="slots-activate"]'); await page.waitForTimeout(200);
  out.selfDemotion = await page.evaluate(() => /تخفيض صلاحيتك/.test(document.getElementById('slots-msg').textContent));
  // activate two rows (one changes an existing user) with one re-auth
  await page.fill(slot(2) + ' [data-sf="email"]', 'two@test.ly');
  await page.fill(slot(3) + ' [data-sf="email"]', 'old@test.ly'); await page.fill(slot(3) + ' [data-sf="name"]', 'Old'); await page.selectOption(slot(3) + ' [data-sf="role"]', 'editor');
  await page.click('[data-act="slots-activate"]'); await page.waitForTimeout(400);
  out.reauthAsked = await page.evaluate(() => { const d = document.getElementById('reauth'); return !!(d && d.open); });
  await page.fill('#ra-p', 'secret'); await page.click('#reauth button[type=submit]'); await page.waitForTimeout(900);
  out.oneReauth = await page.evaluate(() => window.__FBLOG.filter(l => l[0] === 'reauth').length === 1);
  out.rolesWritten = await page.evaluate(() => { const r = window.__FAKEDB.roles; return JSON.stringify(r.get('one@test.ly')) === JSON.stringify({ unit: 'w', name: 'زميل أول', role: 'editor' }) && r.get('two@test.ly').role === 'viewer' && r.get('old@test.ly').role === 'editor'; });
  out.logged = await page.evaluate(() => window.__FBLOG.filter(l => l[0] === 'set' && l[1] === 'log' && l[3].action === 'منح صلاحية' && l[3].col === 'roles').length === 3);
  out.slotKeepsEmail = await page.evaluate(() => window.__FAKEDB.role_slots.get('slot-01').email === 'one@test.ly');
  out.statusActive = await page.evaluate(n => /مفعّلة/.test(document.querySelector(n + ' .pill').textContent), slot(1));
  out.usersTable = await page.evaluate(() => /one@test\.ly/.test(document.getElementById('users-box').textContent));
  // nothing left to activate
  await page.click('[data-act="slots-activate"]'); await page.waitForTimeout(300);
  out.nothingLeft = await page.evaluate(() => /مفعّلة مسبقًا/.test(document.getElementById('slots-msg').textContent) && window.__FBLOG.filter(l => l[0] === 'reauth').length === 1);
  // edit in slot then pending status after save
  await page.selectOption(slot(2) + ' [data-sf="role"]', 'editor'); await page.click('[data-act="slots-save"]'); await page.waitForTimeout(400);
  out.pendingChange = await page.evaluate(n => /لم يُطبَّق/.test(document.querySelector(n + ' .pill').textContent), slot(2));
  // clear a slot: role stays
  await page.click(slot(2) + ' [data-act="slot-clear"]'); await page.click('[data-act="slots-save"]'); await page.waitForTimeout(400);
  out.cleared = await page.evaluate(() => window.__FAKEDB.role_slots.get('slot-02').email === '' && window.__FAKEDB.roles.has('two@test.ly'));
  // XSS: name with markup stays text
  await page.fill(slot(4) + ' [data-sf="name"]', '<img src=x onerror=window.__xss=1>'); await page.click('[data-act="slots-save"]'); await page.waitForTimeout(400);
  out.xss = await page.evaluate(() => !window.__xss && !document.querySelector('#slots-box img'));
  out.errors = errors.filter(e => !/favicon|net::ERR/.test(e));
  await browser.close();
  // English
  { const { browser, page } = await open({ user: { email: 'admin@test.ly', displayName: 'A' }, data: { roles }, lang: 'en', theme: 'dark' });
    await page.evaluate(() => go('settings')); await page.waitForTimeout(1200);
    out.english = await page.evaluate(() => /Ready-made authorizations/.test(document.getElementById('slots-panel').textContent) && !/[؀-ۿ]/.test(document.querySelector('#slots-panel legend').textContent));
    await page.locator('#slots-panel').screenshot({ path: process.env.SHOT_EN || '/tmp/slots-en.png' }).catch(() => {});
    await browser.close(); }
  // non-admin never sees nor loads slots
  { const { browser, page } = await open({ user: { email: 'w@test.ly', displayName: 'W' }, data: { roles: Object.assign({ 'w@test.ly': { role: 'editor', unit: 'w' } }, roles) } });
    await page.evaluate(() => go('settings')); await page.waitForTimeout(800);
    out.hiddenForEditor = await page.evaluate(() => !document.getElementById('slots-panel') && !window.__FAKEDB.role_slots);
    await browser.close(); }
  console.log(JSON.stringify(out, null, 1));
  const ok = Object.entries(out).every(([k, v]) => k === 'errors' ? !v.length : v === true);
  console.log(ok ? 'SLOTS OK' : 'SLOTS FAIL'); process.exit(ok ? 0 : 1);
})();
