/* E-mail as a meeting platform: third brand card, composes the invitation to the invited departments, saves without a link, e-mail channel first */
const { open } = require('./harness');
const plus = n => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
const SHOTS = process.env.SHOTS || '';
const roles = { 'gm@test.ly': { role: 'editor', name: 'GM', unit: 'gm' } };
const config = { main: { t1: 90, t2: 60, t3: 30 }, meetings: { whatsapp: { w: '218911111111' }, emails: { w: 'w@test.ly, w2@test.ly', e: 'e@test.ly', gm: 'gm@test.ly' } } };
const data = { roles, config, meetings: {} };
const out = {};
(async () => {
  const { browser, page, errors } = await open({ user: { email: 'gm@test.ly', displayName: 'GM' }, data });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { try { dlg.close(); } catch (e) {} go('meetings'); }); await page.waitForTimeout(700);
  out.heroCard = await page.evaluate(() => !!document.querySelector('.mt-cta.email[data-p="email"]'));
  if (SHOTS) await page.screenshot({ path: SHOTS + '/meetings-hero.png' });
  await page.evaluate(() => document.querySelector('.mt-cta.email').click()); await page.waitForTimeout(400);
  out.picked = await page.evaluate(() => document.getElementById('mt-plat').value === 'email' && document.querySelector('#mt-brands .mt-brand.email').getAttribute('aria-pressed') === 'true');
  out.midHidden = await page.evaluate(() => document.getElementById('mt-mid').closest('.field').hidden);
  await page.fill('#mt-title', 'Budget review'); await page.fill('#mt-date', plus(5)); await page.fill('#mt-time', '12:00');
  await page.check('input[name=mt-inv][value=w]'); await page.check('input[name=mt-inv][value=e]');
  out.hint = await page.evaluate(() => /3 عناوين/.test(document.getElementById('mt-plat-hint').textContent));
  if (SHOTS) { await page.evaluate(() => document.querySelector('#mt-brands').scrollIntoView({ block: 'center' })); await page.waitForTimeout(200); await page.screenshot({ path: SHOTS + '/meeting-form-email.png' }); }
  // the start button composes the invitation (navigation to mailto is captured, not followed)
  const grab = () => page.evaluate(() => { let h = ''; const f = e => { const a = e.target.closest && e.target.closest('a'); if (a) { h = a.href; e.preventDefault(); } }; document.addEventListener('click', f, true); document.getElementById('mt-start').click(); document.removeEventListener('click', f, true); return h; });
  const mail = await grab();
  out.startMail = ((mail.match(/bcc=([^&]*)/) || [])[1] || '').split(',').sort().join(',') === 'e%40test.ly,w%40test.ly,w2%40test.ly' && /Budget%20review/.test(mail);
  // calendar file and copy from the form, before saving
  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.querySelector('[data-mt="form-ics"]').click())]);
  const ics = require('fs').readFileSync(await dl.path(), 'utf8'); out.formIcs = /SUMMARY:Budget review/.test(ics) && /TRIGGER:-PT30M/.test(ics);
  // SMS: third option, numbers of the invited departments (w has one), body holds the subject
  await page.evaluate(() => document.querySelector('#mt-brands [data-p="sms"]').click());
  out.smsHint = await page.evaluate(() => /1 رقم/.test(document.getElementById('mt-plat-hint').textContent));
  if (SHOTS) { await page.evaluate(() => document.querySelector('#mt-brands').scrollIntoView({ block: 'center' })); await page.waitForTimeout(200); await page.screenshot({ path: SHOTS + '/meeting-form-sms.png' }); }
  const sms = await grab();
  out.startSms = /^sms:\+218911111111\?&body=/.test(sms) && /Budget%20review/.test(sms);
  // other platforms still behave as before
  await page.evaluate(() => document.querySelector('[data-mt="pick"][data-p="zoom"]').click()); out.zoomMid = await page.evaluate(() => !document.getElementById('mt-mid').closest('.field').hidden);
  await page.evaluate(() => document.querySelector('[data-mt="pick"][data-p="email"]').click());
  await page.click('[data-mt="save"]'); await page.waitForTimeout(700);
  const doc = await page.evaluate(() => { const l = window.__FBLOG.filter(x => x[1] === 'meetings' && x[3] && x[3].title === 'Budget review').pop(); return l && l[3]; });
  out.saved = !!doc && doc.platform === 'email' && !doc.link && doc.meetingId === '';
  out.mailFirst = await page.evaluate(() => { const ch = [...dlg.querySelectorAll('.mt-ch')]; return ch.length === 3 && /البريد الإلكتروني/.test(ch[0].textContent); });
  if (SHOTS) await page.screenshot({ path: SHOTS + '/meeting-notify-email.png' });
  // a saved meeting with an unknown https link and no platform is not labelled e-mail
  out.smsChannel = await page.evaluate(() => [...dlg.querySelectorAll('a[href^="sms:+218911111111"]')].length === 1);
  out.errors = errors.filter(e => !/404|sw\.js|manifest|service worker/i.test(e));
  await browser.close();
  console.log(JSON.stringify(out, null, 1));
  const bad = Object.entries(out).filter(([k, v]) => k === 'errors' ? v.length : v !== true);
  if (bad.length) { console.error('FAIL', bad); process.exit(1); } else console.log('meetemail: all checks passed');
})().catch(e => { console.error(e); process.exit(1); });
