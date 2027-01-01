// The bandleader's seven yeses (Dec 28), walked as a new band would meet them. No seeded users, roles or records.
// SY1 STARTHERE-AUTOTICK: Pat starts a band and opens Help: "0 of 5 done". Pat adds a profile photo, marks a date they
//     can't make, saves how to be paid, then adds a song, a gig and an invitation, never opening a lesson. Help counts
//     each step as it's really done: 4 of 5. Sam joins and sees their own steps, not Pat's: 0 of 4.
// SY2 REMOVE-WHILE-OWED + TOAST-SPOT: Pat logs a gig's pay and goes to remove Sam: the question says what the band still
//     owes. Once Sam is paid, the line is gone. The note after a save sits above the tab bar, on every tab.
// Shortcuts a customer can't take (named, per CLAUDE.md): on the tabs the walk doesn't save anything on, one note is shown
// with the app's own toast() through page.evaluate. Not proven here: "Get the app on your phone" (needs a real phone with
// the app installed and alerts on).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const months = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };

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


const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'media');
const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const SHOTS = process.env.SEVEN_SHOTS || '';
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };
async function start(p) {
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await p.waitForSelector('#oot-help .hlp-list');
  if (await p.getAttribute('#hlp-t-start', 'aria-expanded') !== 'true') await p.click('#hlp-t-start');
}
/** Help's Your first steps: the count, and the steps marked Done. */
async function steps(p, want, n) {
  await start(p);
  await p.waitForFunction((w) => document.querySelector('#hlp-t-start .hlp-tsub').textContent.includes(w), want, { timeout: 10000 }).catch(() => {});
  assert.equal(await p.innerText('#hlp-t-start .hlp-tsub'), 'Get set up · ' + want);
  const done = await p.$$eval('#hlp-p-start .hlp-item', (rs) => rs.filter((r) => /✓ Done/.test(r.innerText)).map((r) => r.querySelector('b').textContent));
  if (n) await shot(p, n);
  await p.click('#oot-help .hlp-close');
  return done;
}
/** Where the showing note sits against the tab bar. */
const spot = async (p) => {
  await p.waitForFunction(() => { const t = document.getElementById('app-toast'); return t.style.display !== 'none' && +getComputedStyle(t).opacity > 0.98; });
  await p.waitForTimeout(300);
  return p.evaluate(() => { const a = document.getElementById('app-toast').getBoundingClientRect(), b = document.getElementById('tabs').getBoundingClientRect(); return { gap: Math.round(b.top - a.bottom), top: Math.round(a.top) }; });
};
async function band(name) {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone(name + '-pat', [], null, PHONE);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  return pat;
}

test('SY1 Your first steps ticks each step when it is really done, on that person\'s phone', { timeout: 300000 }, async () => {
  const pat = await band('SY1'), p = pat.page;
  assert.deepEqual(await steps(p, '0 of 5 done'), []);

  // My profile photo.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.locator('#ml .mc', { hasText: 'Pat Rivera' }).first().locator('.band-member-photo-tap').click();
  await p.click('#oot-portrait-view .pv-change:has-text("Add my profile photo")');
  await p.setInputFiles('#oot-media .med-file', path.join(FIX, 'portrait-avery.jpg'));
  await p.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await p.click('#oot-media .med-save');
  await p.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });
  assert.deepEqual(await steps(p, '1 of 5 done'), ['Add your profile photo']);

  // A date I can't make.
  await J.openTab(p, 'cal', '#sc-cal .dc');
  await J.toMonth(p, 1);
  await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: /^12$/ }) }).first().click();
  await p.click('#evm.on button[data-type="blackout"]');
  await p.click('#gd-body[data-av-editor] .av-save');
  await waitForToast(p, (t) => /marked unavailable/.test(t.text));
  await steps(p, '2 of 5 done');

  // How to pay me.
  await J.openTab(p, 'pay', '#pay-menu-btn');
  await p.click('#pay-menu-btn');
  await p.click('.pay-menu-handles');
  await p.fill('#oot-pay-handles .hp-venmo', '@pat-fictional');
  await p.click('#oot-pay-handles .hp-save');
  await p.waitForSelector('#oot-pay-handles', { state: 'detached' });
  await steps(p, '3 of 5 done');

  // The band: a song and a gig are not enough; the invitation makes it done.
  await J.openTab(p, 'songs', '#library-list');
  await p.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await p.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await p.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await p.fill('#si-title-edit', 'Lantern Song');
  await p.click('#si-save-btn');
  await p.waitForFunction(() => /Lantern Song/.test(document.getElementById('library-list').innerText));
  await J.addGig(p, { months: 1, day: 20, name: 'Pier Street Social', venue: 'Pier Street Hall', settime: '8:00 PM' });
  await J.closeOverlays(p);
  await steps(p, '3 of 5 done');
  const link = await J.inviteLink(p);
  const done = await steps(p, '4 of 5 done', 'start-here-4');
  assert.deepEqual(done, ['Set up your band: songs, a gig, invites', 'Add your profile photo', 'Mark the dates you can\'t make', 'Tell the band how to pay you']);
  // The app opened again: still done (it comes from the band's records, not this visit).
  await p.goto(J.appUrl()); await J.homeShows(p, 'Harbor Street Band');
  await steps(p, '4 of 5 done');

  // Sam's own phone, own steps.
  const sam = await J.phone('SY1-sam', [], null, PHONE);
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', 'Harbor Street Band');
  assert.deepEqual(await steps(sam.page, '0 of 4 done'), []);
  assert.deepEqual(pageErrors, []);
  await pat.ctx.close(); await sam.ctx.close();
});

test('SY2 Removing someone the band still owes says so, once paid it doesn\'t; notes sit above the tabs', { timeout: 300000 }, async () => {
  const pat = await band('SY2'), p = pat.page;
  const sam = await J.phone('SY2-sam', [], null, PHONE);
  await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam@example.test', 'Harbor Street Band');
  const ask = async () => {
    await J.openTab(p, 'band', '#band-roster-menu-btn');
    await p.locator('#ml [data-mid]', { hasText: 'Sam Okafor' }).first().locator('.oot-pop-kebab').tap();
    await p.click('.cal-ev-menu .mbr-remove');
    await p.waitForSelector('#app-confirm', { state: 'visible' });
    return flat(await p.innerText('#app-confirm'));
  };
  assert.doesNotMatch(await ask(), /still owes/, 'nothing owed: the question as it was');
  await p.locator('#app-confirm button', { hasText: 'Keep' }).click();

  const d = new Date(Date.now() - 3 * 864e5);
  await J.addGig(p, { months: months(d), day: d.getDate(), name: 'Saturday at the Pier', venue: 'Pier Street Hall', settime: '8:00 PM' });
  await J.closeOverlays(p);
  await J.openTab(p, 'pay', '#sc-pay button.ab');
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  await p.fill('#pg', '300'); await p.locator('#pg').blur();
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => /logged/.test(t.text));
  // The app opened fresh, straight to Mates: Pay hasn't been opened, and the question still knows.
  await p.goto(J.appUrl()); await J.homeShows(p, 'Harbor Street Band');
  assert.match(await ask(), /The band still owes Sam \$150\.00\. Once removed, they can’t see their pay here\./);
  await shot(p, 'remove-owed');
  await p.locator('#app-confirm button', { hasText: 'Keep' }).click();

  // TOAST-SPOT, on every tab, dark and light.
  for (const theme of ['dark', 'light']) for (const tab of ['home', 'cal', 'songs', 'sets', 'chat', 'band', 'pay']) {
    await p.evaluate((t) => document.body.classList.toggle('light', t === 'light'), theme);
    await p.click('#tb-' + tab); await p.waitForSelector('#sc-' + tab + '.on');
    await p.evaluate(() => toast('Pier Street Hall logged. Tap it to mark people paid.', { tone: 'success' }));
    const s = await spot(p);
    assert.ok(s.gap >= 6 && s.gap <= 16, `${theme} ${tab}: just above the tabs ` + JSON.stringify(s));
    if (tab === 'pay' || tab === 'chat') await shot(p, `toast-${theme}-${tab}`);
  }
  await p.evaluate(() => document.body.classList.remove('light'));
  // Coming and going, frame by frame: it fades in place, never sliding over the tabs (band-look film review, Dec 28).
  // SHORTCUT: page.evaluate shows a note and reads its box on every frame until it has gone.
  await p.waitForFunction(() => document.getElementById('app-toast').style.display === 'none', null, { timeout: 20000 });
  const low = await p.evaluate(() => new Promise((done) => {
    const el = document.getElementById('app-toast'), tabs = document.getElementById('tabs').getBoundingClientRect().top; let least = 999, n = 0;
    toast('Saved.', { tone: 'success' });
    const tick = () => { if (el.style.display === 'none') return done({ least, n }); least = Math.min(least, tabs - el.getBoundingClientRect().bottom); n++; requestAnimationFrame(tick); };
    tick();
  }));
  assert.ok(low.n > 20 && low.least >= 0, 'never over the tabs, in or out: ' + JSON.stringify(low));

  // Paid: the line is gone, and Remove works as before.
  await p.locator('#sc-pay .pb-owed .pb-toggle').first().click();
  await p.locator('#oot-pay-owed .po-row').first().click();
  await p.click('#oot-pay-person .pp-settle');
  await p.locator('#oot-pay-mark button.pm-go').click();
  await waitForToast(p, (t) => /paid/i.test(t.text));
  await J.closeOverlays(p);
  await p.goto(J.appUrl()); await J.homeShows(p, 'Harbor Street Band');
  assert.doesNotMatch(await ask(), /still owes/);
  await p.click('#app-confirm-ok');
  await waitForToast(p, (t) => t.text === 'Sam Okafor removed from Harbor Street Band');
  assert.deepEqual(pageErrors, []);
  await pat.ctx.close(); await sam.ctx.close();
});
