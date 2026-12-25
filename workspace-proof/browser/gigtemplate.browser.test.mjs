// GIG-TEMPLATE (approved plan, Dec 21): a new gig can start from the last gig at a venue the band has played.
// Real taps on two phones: Pat (bandleader) and Jo (musician) start from nothing. Shortcuts a customer can't take:
// none beyond the emulators; the theme switch for the light-mode check is a picture/contrast step only.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { startPushSender } from './push-sender.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'The Night Owls';
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_THREE_SHOTS || '';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

async function newGigOn(page, day) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, 1);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first().click();
  await page.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 }).catch(() => {});
  if (!(await page.locator('#evm.on').count())) { await page.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await page.waitForSelector('#evm.on'); }
  await page.locator('#evm button', { hasText: 'Show, performance' }).click();
  await page.waitForSelector('#gd-name');
}
const val = (page, id) => page.inputValue('#' + id);
function lum(c) { const m = c.match(/[\d.]+/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); }

test('GT1 Pat starts a new gig from a venue the band has played; the details fill in; Jo sees the saved gig', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('GT-pat', [], null, PHONE); const p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat.gt@example.test', BAND);
  const link = await J.inviteLink(p);
  const jo = await J.phone('GT-jo', [], null, PHONE); const jp = jo.page;
  await J.join(jo, link, 'Jo Park', 'jo.gt@example.test', BAND);

  // The band's first gig: nothing to start from yet, so no picker.
  await newGigOn(p, 7);
  assert.equal(await p.locator('#gd-pastvenue').count(), 0, 'no picker before any gig has a venue');
  await J.closeOverlays(p);

  await J.addGig(p, { months: 1, day: 7, name: 'Friday at the Pier', venue: 'Pier 9 Stage', street: '9 Harbor Way', city: 'Bayport', loadin: '5:30 PM', sc: '6:30 PM', settime: '8:00 PM', contact: 'Lee at the bar, 555-0142' });
  await J.addGig(p, { months: 1, day: 10, name: 'Oak Room night', venue: 'The Oak Room', city: 'Millbrook', settime: '9:00 PM' });
  await J.addGig(p, { months: 1, day: 12, name: 'Pier again', venue: 'pier 9  stage', street: '9 Harbor Way', city: 'Bayport', loadin: '6:00 PM', sc: '7:00 PM', settime: '8:30 PM', contact: 'Lee at the bar, 555-0142' });

  // A new gig: one entry per venue, the latest gig there; picking fills the form and says so.
  await newGigOn(p, 21);
  const opts = await p.locator('#gd-pastvenue option').allInnerTexts();
  assert.equal(opts.length, 3, 'placeholder + 2 venues: ' + opts.join(' | '));
  assert.equal(opts[0], 'Start from a past gig (optional)');
  assert.match(opts[1], /^pier 9 {2}stage · \w{3}, \w{3} 12$/, 'the latest Pier gig first: ' + opts[1]);
  assert.match(opts[2], /^The Oak Room · \w{3}, \w{3} 10$/);
  await p.selectOption('#gd-pastvenue', '0');
  assert.equal(await val(p, 'gd-venue'), 'pier 9  stage');
  assert.equal(await val(p, 'gd-street'), '9 Harbor Way');
  assert.equal(await val(p, 'gd-city'), 'Bayport');
  assert.equal(await val(p, 'gd-loadin'), '6:00 PM');
  assert.equal(await val(p, 'gd-sc'), '7:00 PM');
  assert.equal(await val(p, 'gd-settime'), '8:30 PM');
  assert.equal(await val(p, 'gd-contact'), 'Lee at the bar, 555-0142');
  assert.equal(await val(p, 'gd-name'), 'Pier again', 'an empty name takes the last one');
  const note = (await p.locator('.oot-pastvenue-note').innerText()).trim();
  assert.match(note, /^Filled in from \w{3}, \w{3} 12 at pier 9 +stage\. Check the date and times before saving\.$/);
  // A typed name is kept when another venue is picked.
  await p.fill('#gd-name', 'New Year warm-up');
  await p.selectOption('#gd-pastvenue', '1');
  assert.equal(await val(p, 'gd-name'), 'New Year warm-up');
  assert.equal(await val(p, 'gd-venue'), 'The Oak Room');
  assert.equal(await val(p, 'gd-street'), '', 'Oak Room had no street: the Pier street is cleared');
  assert.equal(await val(p, 'gd-loadin'), '');
  assert.equal(await val(p, 'gd-settime'), '9:00 PM');
  // Readable in dark and light; no sideways scroll at 390 px.
  for (const theme of ['dark', 'light']) {
    await p.evaluate((t) => document.body.classList.toggle('light', t === 'light'), theme);   // contrast/picture step only
    const c = await p.evaluate(() => { const n = document.querySelector('.oot-pastvenue-note'); let bg = 'rgb(0,0,0)', e = n; while (e) { const b = getComputedStyle(e).backgroundColor; if (b && !/rgba\(0, 0, 0, 0\)|transparent/.test(b)) { bg = b; break; } e = e.parentElement; } return { fg: getComputedStyle(n).color, bg }; });
    const [a, b] = [lum(c.fg), lum(c.bg)]; const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    assert.ok(ratio >= 4.5, theme + ' note contrast ' + ratio.toFixed(2) + ' ' + JSON.stringify(c));
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), theme + ' no sideways scroll');
    if (SHOTS) await p.locator('#gd-body').evaluate((b) => { b.scrollTop = 0; let e = b; while (e) { if (e.scrollTop) e.scrollTop = 0; e = e.parentElement; } });   // pictures only
    if (SHOTS) await p.locator('#gig-detail-modal').screenshot({ path: path.join(SHOTS, 'gig-template-' + theme + '.png') });
  }
  await p.evaluate(() => document.body.classList.remove('light'));
  // Back to the Pier and save; the saved gig is a normal gig.
  await p.selectOption('#gd-pastvenue', '0');
  await p.fill('#gd-settime', '9:00 PM'); await p.locator('#gd-settime').blur();
  await p.click('#gig-detail-modal #gd-body button.sb');
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });

  // Jo's phone: the new gig with the filled-in details.
  let body = '';
  for (let i = 0; i < 10 && !/9 Harbor Way/.test(body); i++) {
    await J.openGig(jp, { months: 1, day: 21 });
    body = await jp.locator('#gig-detail-modal.on').innerText();
    if (!/9 Harbor Way/.test(body)) { await J.closeOverlays(jp); await jp.waitForTimeout(700); }
  }
  assert.match(body, /New Year warm-up/);
  assert.match(body, /9 Harbor Way/);
  assert.match(body, /6:00 PM/);
  assert.match(body, /9:00 PM/);
  assert.equal(await jp.locator('#gd-pastvenue').count(), 0, 'the picker is only on a new gig');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});

// MULTI-DATE-GIGS (approved plan, Dec 21): pick several dates, fill one form, get one gig per date.
test('GT2 Pat adds a three-week residency in one form; Jo sees all three gigs', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('GT2-pat', [], null, PHONE); const p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat.gt2@example.test', BAND);
  const link = await J.inviteLink(p);
  const jo = await J.phone('GT2-jo', [], null, PHONE); const jp = jo.page;
  await J.join(jo, link, 'Jo Park', 'jo.gt2@example.test', BAND);

  await newGigOn(p, 8);
  const main = await val(p, 'gd-date');
  const ym = main.slice(0, 8);
  const btn = p.locator('#gd-body .oot-add-gig-save');
  assert.equal((await btn.innerText()).trim(), 'Add gig');
  assert.equal(await p.locator('#gd-body .gd-moredate').count(), 0, 'one date until asked');
  await p.click('#gd-body .oot-moredates-add');
  assert.equal((await p.locator('.oot-moredates-note').innerText()).trim(), 'Pick the other date.');
  await p.fill('#gd-body .gd-moredate >> nth=0', ym + '15'); await p.locator('#gd-body .gd-moredate >> nth=0').dispatchEvent('change');
  await p.click('#gd-body .oot-moredates-add');
  await p.fill('#gd-body .gd-moredate >> nth=1', ym + '22'); await p.locator('#gd-body .gd-moredate >> nth=1').dispatchEvent('change');
  await p.click('#gd-body .oot-moredates-add');
  await p.fill('#gd-body .gd-moredate >> nth=2', ym + '29'); await p.locator('#gd-body .gd-moredate >> nth=2').dispatchEvent('change');
  assert.equal((await btn.innerText()).trim(), 'Add 4 gigs');
  assert.equal((await p.locator('.oot-moredates-note').innerText()).trim(), '4 dates: one gig each, same details.');
  // Changed their mind about the last week: ✕ takes it off.
  await p.click('#gd-body .oot-moredates-row >> nth=2 >> .oot-moredates-x');
  assert.equal((await btn.innerText()).trim(), 'Add 3 gigs');
  // The same date twice counts once.
  await p.click('#gd-body .oot-moredates-add');
  await p.fill('#gd-body .gd-moredate >> nth=2', ym + '15'); await p.locator('#gd-body .gd-moredate >> nth=2').dispatchEvent('change');
  assert.equal((await btn.innerText()).trim(), 'Add 3 gigs', 'a repeated date is one gig');
  // Tap targets and the gold button on one line; readable in dark and light.
  for (const theme of ['dark', 'light']) {
    await p.evaluate((t) => document.body.classList.toggle('light', t === 'light'), theme);   // contrast/picture step only
    const x = await p.locator('#gd-body .oot-moredates-x').first().boundingBox();
    assert.ok(x.width >= 44 && x.height >= 44, 'remove button is a 44 px target');
    assert.ok(parseFloat(await p.locator('#gd-body .oot-moredates-add').evaluate((e) => getComputedStyle(e).fontSize)) >= 15, 'Add another date reads at 15 px or more');
    const row = await p.locator('#gd-body .oot-moredates-row').first().evaluate((r) => { const a = r.querySelector('input').getBoundingClientRect(), b = r.querySelector('button').getBoundingClientRect(); return Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2); });
    assert.ok(row <= 2, 'the ✕ lines up with its date (' + row + ' px off)');
    const c = await p.evaluate(() => { const n = document.querySelector('.oot-moredates-add'); let bg = 'rgb(0,0,0)', e = n; while (e) { const b = getComputedStyle(e).backgroundColor; if (b && !/rgba\(0, 0, 0, 0\)|transparent/.test(b)) { bg = b; break; } e = e.parentElement; } return { fg: getComputedStyle(n).color, bg }; });
    const [a, b] = [lum(c.fg), lum(c.bg)]; const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    assert.ok(ratio >= 4.5, theme + ' link contrast ' + ratio.toFixed(2));
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), theme + ' no sideways scroll');
    if (SHOTS) {
      await p.locator('#gd-body').evaluate((b) => { let e = b; while (e) { if (e.scrollTop) e.scrollTop = 0; e = e.parentElement; } });   // pictures only
      await p.locator('#gig-detail-modal').screenshot({ path: path.join(SHOTS, 'multi-date-' + theme + '.png') });
    }
  }
  await p.evaluate(() => document.body.classList.remove('light'));

  await p.fill('#gd-name', 'Thursday residency');
  await p.fill('#gd-venue', 'The Copper Kettle');
  await p.fill('#gd-settime', '8:00 PM'); await p.locator('#gd-settime').blur();
  await btn.click();
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 15000 });
  await p.waitForFunction(() => (window.__toasts || []).some((t) => /Added 3 gigs/.test(t.text)), null, { timeout: 10000 });
  // OFFLINE-SHOW (Dec 24): the app keeps a copy on the phone, so each save lands there first and the calendar fills in
  // one gig at a time, well under a second apart. Wait for the third, then check there are exactly three.
  await p.waitForFunction(() => events.filter((e) => e.type === 'gig' && e.title === 'Thursday residency').length >= 3, null, { timeout: 10000 }).catch(() => {});   // read-only check
  assert.equal(await p.evaluate(() => events.filter((e) => e.type === 'gig' && e.title === 'Thursday residency').length), 3, 'Pat has 3 gigs');   // read-only check

  // Jo's phone: three separate gigs, each with the details.
  for (const day of [8, 15, 22]) {
    let body = '';
    for (let i = 0; i < 10 && !/Copper Kettle/.test(body); i++) {
      await J.openGig(jp, { months: 1, day });
      body = await jp.locator('#gig-detail-modal.on').innerText();
      if (!/Copper Kettle/.test(body)) { await J.closeOverlays(jp); await jp.waitForTimeout(700); }
    }
    assert.match(body, /Thursday residency/, 'Jo sees the gig on day ' + day);
    assert.match(body, /8:00 PM/);
    await J.closeOverlays(jp);
  }
  await J.openGig(jp, { months: 1, day: 29 }).catch(() => {});
  assert.equal(await jp.locator('#gig-detail-modal.on', { hasText: 'Thursday residency' }).count(), 0, 'no gig on the removed date');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});

// MULTI-DATE-ALERTS: a run of dates buzzes each bandmate once, not once per date. Shortcut named: the phone-alert sender
// is the real push-worker code on localhost with OneSignal stood in, and the app is pointed at it by an injected
// window.OOT_BAND_PUSH (as in alertkinds AL2).
test('GT3 three dates in one form send Jo one new-gig alert', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const sender = await startPushSender({ origin: server.origin });
  try {
    const pat = await J.phone('GT3-pat', [], null, PHONE), jo = await J.phone('GT3-jo', [], null, PHONE);
    for (const x of [pat, jo]) await x.ctx.addInitScript((url) => { window.OOT_BAND_PUSH = { url }; }, sender.url);
    await J.startBand(pat, 'Pat Rivera', 'pat.gt3@example.test', BAND);
    await J.join(jo, await J.inviteLink(pat.page), 'Jo Park', 'jo.gt3@example.test', BAND);
    const p = pat.page;
    await newGigOn(p, 9);
    const ym = (await val(p, 'gd-date')).slice(0, 8);
    for (const d of ['16', '23']) {
      await p.click('#gd-body .oot-moredates-add');
      const box = p.locator('#gd-body .gd-moredate').last();
      await box.fill(ym + d); await box.dispatchEvent('change');
    }
    await p.fill('#gd-name', 'Sunday brunch run');
    await p.fill('#gd-venue', 'Maple Street Cafe');
    await p.locator('#gd-body .oot-add-gig-save').click();
    await p.waitForFunction(() => (window.__toasts || []).some((t) => /Added 3 gigs/.test(t.text)), null, { timeout: 15000 });
    const t0 = Date.now();
    while (Date.now() - t0 < 8000 && !sender.alerts.some((a) => /new gig/.test(a.title))) await new Promise((r) => setTimeout(r, 200));
    await new Promise((r) => setTimeout(r, 4000));   // room for any extra alerts to arrive
    const gigAlerts = sender.alerts.filter((a) => /new gig/.test(a.title));
    assert.equal(gigAlerts.length, 1, 'one alert for the run: ' + gigAlerts.map((a) => a.title).join(' | '));
    assert.match(gigAlerts[0].title, /new gig · Sunday brunch run$/);
  } finally {
    await sender.close();
  }
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});
