// Browser story AUDIT-FIX (content audit of the tutorial videos, Dec 24): what a paying bandleader saw in the real app,
// not only in the videos. Pat Rivera starts "Harbor Street Band" on a 412-px Android phone; Sam Okafor joins it, then
// starts a second band of his own, "The Low Tide Trio". Each step checks one fix:
//   NOGIG-TRUE        the no-gig pill's rotating line is true for the band and fits on one line
//   HERO-COUNT-DASH   Mates says "1 member" (no stray "— ")
//   BAND-ID-SUPPORT   the band's ID is closed under "Support details" in the logo sheet
//   GIG-DATE-WORDS    the New setlist gig picker says "Sat, Dec 19", not 2026-12-19
//   ANN-UNTIL-GIG     an announcement with a gig in the next two weeks shows through that gig's day by default
//   SHARE-ONE-NAMED   one rehearsal shared to chat is named, not "Schedule · … · 1 event"
//   CHAT-TIME-ZERO    chat times read "6:21 PM", never "06:21 PM"
//   CAL-KEY-LABEL     the Calendar key says what it is
//   ONB-BRANDED       a canceled invitation and Choose a band carry the app's logo; the button says where it goes;
//                     Choose a band shows each band's logo
//   PROFILE-ONE-FACE  Sam's profile photo follows him into his second band; his instrument is offered, not copied
//   CHAT-LOGO-CROP    the band's wide logo shows whole in the chat header (contain, as on the tab headers)
//   BAND-MARK-THE     "The Low Tide Trio" is marked LT, not TL
//   BAND-TIMEZONE     a new band keeps its creator's zone (Sam's phone is in Los Angeles); an older band gets its
//                     owner's zone the next time they open the app
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1`, the emulator test build and Playwright's emulated phones;
//   - files are handed to the photo pickers with setInputFiles;
//   - NOGIG-TRUE reads the app's line list and measures each line in the pill with page.evaluate (a person would wait
//     10 s per line); light mode is switched with page.evaluate for the pictures;
//   - the Calendar key's label is read with getAttribute (a screen reader would say it);
//   - BAND-TIMEZONE: Sam's phone is put in Los Angeles with Playwright's timezoneId; the band records are read straight
//     from the emulator, and Harbor Street's zone is removed by hand (as for a band made before the change);
//   - CHAT-LOGO-CROP: how the logos are fitted is read with getComputedStyle (the pictures show it).
//
// Pictures: AUDITFIX_SHOTS=<dir> writes them (dark and light, 412 px) as <scene>-<tag>-<theme>.png, AUDITFIX_TAG=before
// runs the same walk on an older build without failing on what it doesn't have yet.

import { test, before, after } from 'node:test';
import nodeAssert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, homeMenuItem, openHomeMenu, openInvite, mediaMenu, mediaPick } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const TAG = process.env.AUDITFIX_TAG || 'after';
const STRICT = TAG !== 'before';
const SHOTS = process.env.AUDITFIX_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-auditfix-'));
const PHONE = { viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const BAND = 'Harbor Street Band', BAND2 = 'The Low Tide Trio';
let testEnv, server, browser;
const J = journeys(() => server);
// On an older build (AUDITFIX_TAG=before) the checks are reported, not enforced, so the walk can take its pictures.
const assert = STRICT ? nodeAssert : new Proxy({}, { get: (_, k) => (...a) => { try { (nodeAssert[k] || nodeAssert.ok)(...a); } catch (e) { console.log('[before] ' + String(e.message).split('\n')[0]); } } });
const soft = async (fn) => { if (STRICT) return fn(); try { return await fn(); } catch (e) { console.log('[before] step skipped: ' + String(e.message).split('\n')[0]); return null; } };

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(SHOTS, { recursive: true });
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

const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const words = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
/** Dark and light pictures of what's on screen now (toasts hidden). */
async function shots(page, scene) {
  // The launch splash (a fresh page) is gone first.
  await page.waitForFunction(() => { const sp = document.getElementById('oot-splash'); return !sp || !sp.isConnected || getComputedStyle(sp).display === 'none' || getComputedStyle(sp).visibility === 'hidden' || Number(getComputedStyle(sp).opacity) === 0; }, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
  await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
  for (const light of [false, true]) {
    await page.evaluate((l) => document.body.classList.toggle('light', l), light);   // SHORTCUT: the picture's theme
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, scene + '-' + TAG + '-' + (light ? 'light' : 'dark') + '.png') });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
}
async function bandChatLast(page) {
  await J.openBandChat(page);
  await page.waitForSelector('#cmsgs .chat-bubble, #cmsgs [id^="msg-"]');
}

test('AUDIT-FIX the screens a paying bandleader sees are true and finished', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('AF-pat', [], null, PHONE);
  const p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);

  // ── NOGIG-TRUE: nothing booked, no setlist. The line is one the band can believe, on one line. ──
  await J.openTab(p, 'home', '#home-menu-btn');
  const pill = p.locator('#oot-twin .oot-pill-gig .op-m');
  await pill.waitFor();
  const lines = await soft(() => p.evaluate(() => ({ all: OOT_NO_GIG_LINES.slice(), now: _ootNoGigLinesNow() })));   // SHORTCUT: reads the app's line list
  if (lines) {
    assert.ok(!lines.now.includes('YOUR SETLIST IS READY'), 'no setlist yet: no "Your setlist is ready" (' + lines.now.join(' | ') + ')');
    assert.ok(lines.now.includes('THE CALENDAR IS OPEN'), 'nothing booked: the calendar is open');
    assert.ok(!lines.all.some((l) => /DRUM KIT/.test(l)), 'no drum-kit line (wrapped, and a trio may have no drummer)');
  }
  // Every line fits the pill on one line at 412 px and on a 360-px phone. SHORTCUT: each line is put in the pill to measure it.
  for (const width of [412, 360]) {
    await p.setViewportSize({ width, height: 860 });
    await p.waitForTimeout(300);
    const fit = await p.evaluate(() => {
      const m = document.querySelector('#oot-twin .oot-pill-gig .op-m');
      const was = m.textContent, lh = parseFloat(getComputedStyle(m).lineHeight) || 13.2;
      const all = (typeof OOT_NO_GIG_LINES !== 'undefined' ? OOT_NO_GIG_LINES : [was]);
      const out = all.map((l) => { m.textContent = l; const r = document.createRange(); r.selectNodeContents(m); const tops = new Set(Array.from(r.getClientRects()).map((x) => Math.round(x.top))); return [l, tops.size, Math.round(lh)]; });
      m.textContent = was;
      return out;
    });
    for (const [l, n] of fit) assert.equal(n, 1, `"${l}" fits on one line at ${width} px`);
  }
  await p.setViewportSize(PHONE.viewport);
  await p.waitForTimeout(300);
  await shots(p, '01-home-nogig');

  // ── HERO-COUNT-DASH: Mates counts without a stray dash. ──
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.waitForSelector('#ml .mc');
  assert.equal(flat(await p.innerText('#ml-count')), '1 member', 'no "— " before the count');
  await shots(p, '02-mates-count');

  // ── BAND-ID-SUPPORT: the band's ID is a support detail, closed (Home ⋮ → App version & updates → Support details,
  // since MEDIA-SHEET-SIMPLE). Pat adds the band's logo too. ──
  await J.openTab(p, 'home', '#oot-home-logo');
  await p.click('#oot-home-logo .oot-logo-add');
  await p.waitForSelector('#oot-media[data-slot="logo"]');
  assert.doesNotMatch(flat(await p.innerText('#oot-media')), /Band ID|Support details/, 'the logo sheet is about the logo only');
  // The Android steps on a phone (Linux with touch counts as Android: PICKER-PLATFORM).
  await mediaMenu(p);
  assert.match(flat(await p.innerText('#oot-media .pc-pick-choose')), /Tap Files, then ☰ at the top left, then Gallery/);
  await shots(p, '03-logo-sheet-bottom');
  await mediaPick(p, path.join(FIX, 'alpha-logo-transparent.png'));   // SHORTCUT: setInputFiles
  await p.click('#oot-media .med-save');
  await waitForToast(p, (t) => t.text === 'Band logo saved', 20000);
  await soft(async () => {
    await openHomeMenu(p);
    await (await homeMenuItem(p, 'App version & updates')).click();
    assert.equal(await p.isVisible('#version-modal .ver-band-id'), false, 'the ID is not shown until asked for');
    assert.equal(flat(await p.innerText('#version-modal .ver-support > summary')), 'Support details');
    await p.click('#version-modal .ver-support > summary');
    assert.match(flat(await p.innerText('#version-modal .ver-band-id')), /^Band ID, if support asks for it: harbor-street-band-/);
    await p.click('#version-modal .moh button');
    await p.waitForTimeout(250);
    const back = p.locator('.oot-action-backdrop[data-oot-returned] .songs-sheet-x');
    if (await back.count()) await back.last().click();
  });

  // ── A gig in 5 days and a rehearsal in 3 (the real Calendar forms). ──
  const gigDay = plus(5), rehDay = plus(3);
  await J.addGig(p, { months: monthsFrom(gigDay), day: gigDay.getDate(), name: 'Pier Street Social', venue: 'Pier Street Hall' });
  await J.addRehearsal(p, { months: monthsFrom(rehDay), day: rehDay.getDate(), title: 'Rehearsal', loc: 'The Garage', start: '19:00', end: '21:00' });

  // ── CAL-KEY-LABEL ──
  await J.openTab(p, 'cal', '#sc-cal .dc');
  assert.equal(await p.getAttribute('#calendar-hero-menu-btn', 'aria-label'), 'Calendar key: what the icons mean');   // SHORTCUT: what a screen reader says

  // ── GIG-DATE-WORDS: Setlists ⋮ → Add setlist: the gig picker names the date in words. ──
  await J.openTab(p, 'sets', '#setlists-menu-btn');
  await p.click('#setlists-menu-btn');
  await p.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await p.waitForSelector('#r636-setlist-gig');
  const gigOpt = (await p.$$eval('#r636-setlist-gig option', (os) => os.map((o) => o.textContent))).find((t) => /Pier Street Social/.test(t));
  // LINKED-GIG-FIT (Dec 27): the gig's name then its short date, so the closed box fits a phone.
  assert.equal(gigOpt, 'Pier Street Social · ' + gigDay.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), 'the date in words: ' + gigOpt);
  assert.doesNotMatch(gigOpt, /\d{4}-\d{2}-\d{2}/);
  await p.selectOption('#r636-setlist-gig', { label: gigOpt });
  await shots(p, '04-new-setlist-picker');
  await p.click('#r636-create-x');

  // ── ANN-UNTIL-GIG: Home ⋮ → Announcements → New: the gig is 5 days away, so it shows through that day. ──
  await J.openTab(p, 'home', '#home-menu-btn');
  await openHomeMenu(p);
  await (await homeMenuItem(p, 'Announcements')).first().click();
  await p.waitForSelector('#oot-ann');
  await p.click('#oot-ann .ann-composer summary');
  const picked = flat(await p.locator('#oot-ann .ann-until option:checked').textContent());
  assert.equal(picked, 'Pier Street Social, ' + gigDay.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), 'the default ends with the gig');   // ANN-UNTIL-FIT (Dec 27)
  await shots(p, '05-announcement-until');
  await p.click('#oot-ann .ann-close');

  // ── SHARE-ONE-NAMED: the rehearsal's ⋮ → Share rehearsal → band chat. ──
  await J.openTab(p, 'cal', '#sc-cal .dc');
  await J.toMonth(p, monthsFrom(rehDay));
  await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + rehDay.getDate() + '$') }) }).first().click();
  const rcard = p.locator('#cal-drawer .cal-event-detail-card', { hasText: 'Rehearsal' }).first();
  await rcard.locator('.cal-ev-kebab').click();
  await p.locator('.cal-ev-menu .cal-ev-share').click();
  await p.waitForSelector('#oot-schedshare .ss-chat');
  await p.click('#oot-schedshare .ss-chat');
  await waitForToast(p, (t) => /sent to Harbor Street Band chat/.test(t.text), 15000);
  await bandChatLast(p);
  await p.waitForFunction(() => /The Garage/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  const shared = await p.innerText('#cmsgs');
  assert.doesNotMatch(shared, /Schedule · .* · 1 event/, 'one rehearsal is not a "schedule"');
  assert.match(flat(shared), new RegExp('Rehearsal ' + words(rehDay) + ' · 7:00–9:00 PM The Garage'), 'named: what, when, where');

  // ── CHAT-TIME-ZERO: Pat's own message, then every time on the thread reads without a leading zero. ──
  await p.fill('#cin', 'Load-in is 5:30 next Saturday. Bring the long cables!');
  await p.click('#send-btn');
  await p.waitForFunction(() => /long cables/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  await p.waitForTimeout(600);
  const times = (await p.innerText('#cmsgs')).match(/\b\d{1,2}:\d{2} [AP]M\b/g) || [];
  assert.ok(times.length >= 2, 'the messages show their times: ' + times.join(', '));
  for (const t of times) assert.doesNotMatch(t, /^0\d:/, 'no leading zero: ' + t);
  // CHAT-LOGO-CROP: the band's logo in the conversation header is shown whole, the same way as on the tab headers.
  const fit = await p.evaluate(() => {   // PROBE (read-only): how the two logos are fitted
    const th = document.querySelector('#thread-av img'), tab = document.querySelector('#sc-chat .oot-hero-logo');
    return { thread: th && getComputedStyle(th).objectFit, tab: tab && getComputedStyle(tab).objectFit, logo: !!(th && th.classList.contains('oot-thread-logo')) };
  });
  assert.deepEqual(fit, { thread: 'contain', tab: 'contain', logo: true }, 'the wide ALPHA logo is not cropped in the chat header');
  await shots(p, '06-chat-share-and-time');

  // ── ONB-BRANDED: a canceled invitation, opened on a new phone. ──
  const canceled = await J.inviteLink(p);
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await openInvite(p);
  await p.click('#oot-invite .inv-row[data-state="active"] .inv-revoke');
  await p.click('#app-confirm-ok');
  await waitForToast(p, (t) => t.text === 'Invitation canceled');
  await p.click('#oot-invite .inv-close');
  const lee = await J.phone('AF-lee', [], null, PHONE);
  await lee.page.goto(canceled);
  await J.waitOnb(lee.page, 'invite-revoked');
  await soft(async () => {
    assert.equal(await lee.page.getAttribute('#oot-onboard .onb-logo', 'alt'), await lee.page.evaluate(() => OOT_BRAND.name), 'the app\'s own logo, named from OOT_BRAND');
  });
  assert.equal(flat(await lee.page.innerText('#oot-onboard .onb-mine')), 'Sign in or create an account', 'the button says where it goes');
  await shots(lee.page, '07-invite-canceled');
  await lee.ctx.close();

  // ── PROFILE-ONE-FACE: Sam joins, adds his photo and instrument, then starts his own trio. ──
  const link = await J.inviteLink(p);
  // BAND-TIMEZONE: Sam's phone is in Los Angeles (whatever this machine's zone is); the band he starts keeps its clock.
  const sam = await J.phone('AF-sam', [], null, Object.assign({ timezoneId: 'America/Los_Angeles' }, PHONE));
  const s = sam.page;
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', BAND);
  await J.openTab(s, 'band', '#band-roster-menu-btn');
  await s.waitForSelector('#ml #oot-pphoto-prompt');
  await s.click('#ml #oot-pphoto-prompt .oot-pphoto-add');
  await s.setInputFiles('#oot-media .med-file', path.join(FIX, 'portrait-avery.jpg'));   // SHORTCUT: setInputFiles
  await s.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await s.click('#oot-media .med-save');
  await waitForToast(s, (t) => t.text === 'Profile photo saved', 20000);
  const samCard = (pg) => pg.locator('#ml .mc', { hasText: 'Sam Okafor' }).first();
  await samCard(s).locator('.mbr-inst-add').click();
  await s.fill('#oot-mbr-edit .me-inst', 'Bass');
  await s.click('#oot-mbr-edit .me-save');
  await waitForToast(s, (t) => /^Saved — Sam Okafor · Bass$/.test(t.text));
  await J.openTab(s, 'home', '#home-menu-btn');
  await s.click('#home-menu-btn');
  await s.locator('button:visible', { hasText: 'Create another band' }).click();
  await J.waitOnb(s, 'create-band');
  await s.fill('#oot-onboard .onb-band-name', BAND2);
  await s.click('#oot-onboard .onb-create-band');
  await J.homeShows(s, BAND2);
  await J.openTab(s, 'band', '#band-roster-menu-btn');
  // His face came with him (no "Add a profile photo" card), and his instrument is offered, not assumed.
  await soft(async () => {
    await s.waitForSelector('#ml .mc:has-text("Sam Okafor") .band-member-photo-tap img[src^="data:image"]', { timeout: 25000 });
    assert.equal(await s.locator('#ml #oot-pphoto-prompt').count(), 0, 'no "Add a profile photo": his photo is here');
    await samCard(s).locator('.mbr-inst-reuse').waitFor({ timeout: 10000 });
    assert.equal(flat(await samCard(s).locator('.mbr-inst-reuse').innerText()), '+ Use Bass from Harbor Street Band?');
  });
  await shots(s, '08-second-band-mates');
  await soft(async () => {
    await samCard(s).locator('.mbr-inst-reuse').click();
    await waitForToast(s, (t) => /^Instrument set to Bass\./.test(t.text));
    await samCard(s).locator('.mbr-inst', { hasText: /^Bass$/ }).waitFor({ timeout: 10000 });
  });

  // ── ONB-BRANDED: Choose a band: the app's logo, and each band's mark (Harbor Street's logo once it loads). ──
  await J.openTab(s, 'home', '#home-menu-btn');
  await s.click('#oot-band-bar .bb-switch');
  await J.waitOnb(s, 'choose-band');
  await soft(async () => {
    assert.equal(await s.locator('#oot-onboard .onb-logo').count(), 1, 'the app\'s logo on Choose a band');
    const hs = s.locator('#oot-onboard .onb-band', { hasText: BAND });
    await hs.locator('.onb-band-mark img').waitFor({ timeout: 15000 });
    assert.equal(flat(await s.locator('#oot-onboard .onb-band', { hasText: BAND2 }).locator('.onb-band-mark').innerText()), 'LT', 'no logo yet: its initials, without the leading "The" (BAND-MARK-THE; as on the band bar)');
  });
  await shots(s, '09-choose-band');

  // ── BAND-TIMEZONE: a new band takes its creator's zone; a band made before that gets its owner's zone on the next open. ──
  const bandDoc = async (id) => { let d = null; await testEnv.withSecurityRulesDisabled(async (ctx) => { const x = await ctx.firestore().doc('bands/' + id).get(); d = x.exists ? x.data() : null; }); return d; };
  const trioId = await s.evaluate(() => (OOT_ONB.bands || []).find((b) => b.name === 'The Low Tide Trio').bandId);   // PROBE (read-only): the trio's id
  assert.equal((await bandDoc(trioId)).timeZone, 'America/Los_Angeles', 'Sam\'s trio keeps Los Angeles time');
  const harborId = await p.evaluate(() => _ootBandIdNow());   // PROBE (read-only)
  const patZone = await p.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  assert.equal((await bandDoc(harborId)).timeZone, patZone, 'Harbor Street Band has Pat\'s zone from the start');
  // SHORTCUT: the zone is removed by hand, as for a band made before this change; Pat opens the app again.
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const ref = ctx.firestore().doc('bands/' + harborId); const d = (await ref.get()).data(); delete d.timeZone; await ref.set(d); });
  await p.reload(); await J.homeShows(p, BAND);
  let filled;
  for (let i = 0; i < 40 && !(filled = (await bandDoc(harborId)).timeZone); i++) await p.waitForTimeout(500);
  assert.equal(filled, patZone, 'the owner\'s open filled it in');
  await p.waitForFunction((z) => OOT_ASKS.getBandZone() === z, patZone, { timeout: 15000 });
  assert.equal(await p.evaluate(() => OOT_ASKS.getBandZone()), patZone, 'and the reminders use it');   // PROBE (read-only)
  await sam.ctx.close();
  await pat.ctx.close();
});
