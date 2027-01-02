// Browser tests: one gig from booking to show night (private band, Galaxy width with Chrome's bar, 412 × 770).
// The acceptance story: the venue moves Saturday's gig to Sunday and changes load-in. The leader makes the change
// once, sees what else needs attention, and a bandmate opens the app and knows when and where to show up.
// Local emulators, a fictional band, fictional events; everything through the screens.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright;
//   - show day is reached with Playwright's clock on the phones (set to Sunday morning);
//   - the phone's Back button is Playwright's page.goBack();
//   - Firestore is read directly (rules off) only to check what was stored. Nothing is written that way.
//
// Screenshots: OOT_WRITE_GIGFLOW_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/gigflow/.
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, editFromCard, editFromDetails, closeEditorDiscarding, flyerText, mediaMenu, editorReady } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_GIGFLOW_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'gigflow') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-gigflow-'));

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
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

const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const phoneBack = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(700); };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
async function openDay(page, d) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, monthsFrom(d));
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d.getDate() + '$') }) }).first().click();
  await page.waitForTimeout(500);
}
const drawerTitles = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#cal-drawer .cal-event-detail-card .cal-event-title')).map((e) => e.innerText.trim()));

test('GF1 Saturday → Sunday: book, setlist, flyer; the venue moves the show and load-in; the leader changes it once and sees what needs attention (the flyer); Dana is told, confirms, and on Sunday knows when and where; Edit gig from every door', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('GF1-rich', [], null, CTX);
  const dana = await J.phone('GF1-dana', [], null, CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays');
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana@example.test', 'Fictional Fridays');
  const page = rich.page;
  const bandId = await page.evaluate(() => _ootBandIdNow());
  // The next Saturday at least two days out, and the Sunday after it.
  const sat = new Date(); sat.setHours(12, 0, 0, 0); sat.setDate(sat.getDate() + 2); while (sat.getDay() !== 6) sat.setDate(sat.getDate() + 1);
  const sun = new Date(sat); sun.setDate(sat.getDate() + 1);

  // 1. Book it, with the venue and times; attach a setlist; make a flyer.
  await J.addGig(page, { months: monthsFrom(sat), day: sat.getDate(), name: 'Harbor Night', venue: 'Harbor Lights Supper Club', street: '200 Pier Road', city: 'Port Fiction', loadin: '5:30', sc: '6:45', settime: '7:30', contact: 'Mo (bar manager) 555-0142' });
  await openDay(page, sat);
  await page.click('#cal-drawer .r633-setlist-pill');
  await page.waitForSelector('#app-prompt-ok', { state: 'visible' });
  // The name offered is the gig's title alone (SETLIST-PILL-NAME); Rich types the older "<title> · <date>" style, as
  // setlists made before Dec 10 are named, so the rename-with-the-date below is still proven for them.
  assert.equal(await page.inputValue('#app-prompt-input'), 'Harbor Night');
  await page.fill('#app-prompt-input', 'Harbor Night · ' + sat.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }));
  await page.click('#app-prompt-ok');
  await page.waitForSelector('#sc-sets.on', { timeout: 15000 });
  await openDay(page, sat);
  await page.click('#cal-drawer .r633-flyer-pill');
  await page.waitForSelector('#oot-flyer .fly-canvas');
  await page.click('#oot-flyer .fly-save');
  await waitForToast(page, (t) => t.text === 'Flyer saved');
  await page.click('#oot-flyer .fly-close');
  const gigId = Object.entries(await listDocs(testEnv, `bands/${bandId}/events`)).find(([, e]) => e.title === 'Harbor Night')[0];
  // GCH-2 (checked straight in the database, not through a phone): the booking contact Rich typed is stored where only
  // owners and admins can read it, and the band-wide gig record every musician and sub reads holds none.
  assert.equal((await listDocs(testEnv, `bands/${bandId}/gigdetails`))[gigId].contact || '', '', 'no booking contact on the band-wide record (GCH-2)');
  assert.match(String(((await listDocs(testEnv, `bands/${bandId}/gigPrivate`))[gigId] || {}).contact), /555-0142/, 'it is in gigPrivate, leaders only (GCH-2)');

  // 2. The venue moves it to Sunday and load-in to 5:00. Rich: Home's gold pill → the gig → ⋮ has ✎ Edit gig;
  //    he makes the change from the Calendar card (so the Calendar follows it to Sunday).
  await J.openTab(page, 'home', '#oot-twin .oot-pill-gig');
  await page.click('#oot-twin .oot-pill-gig');
  await page.click('#oot-show .sv-kebab');
  await page.waitForSelector('.cal-ev-menu .sv-m-edit');
  await page.click('.cal-ev-menu .songs-sheet-x');   // the ⋮ sheet's × (POP-MENUS-NAVY)
  await page.click('#oot-show .sv-close');
  await openDay(page, sat);
  await editFromCard(page);
  await page.waitForSelector('#gig-detail-modal.on #gd-date'); await editorReady(page);
  await page.fill('#gd-date', ymd(sun));
  await page.fill('#gd-loadin', '5:00'); await page.locator('#gd-loadin').blur();
  await page.click('#r366-gig-save');
  // One review: what changed, who's told, what else needs attention.
  await page.waitForSelector('#oot-edit-review .er-save');
  await page.waitForFunction(() => !/Checking the flyer/.test(document.querySelector('#oot-edit-review .er-attn-list').innerText), null, { timeout: 10000 });
  const review = (await page.innerText('#oot-edit-review')).replace(/\s+/g, ' ');
  const satP = sat.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const sunP = sun.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  assert.ok(review.includes('Date: ' + satP + ' → ' + sunP), 'the date change: ' + review);
  assert.ok(review.includes('Load-in: 5:30 PM → 5:00 PM'), 'the load-in change');
  assert.match(review, /Flyer still shows the old date/, 'the flyer needs updating');
  assert.match(review, /Flyer still shows the old date\. After saving/, 'plain wording, no garbled reason text');
  const satT = sat.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  assert.ok(review.includes('stays linked to this gig and is renamed “Harbor Night · ' + sunP + '”'), 'the setlist name follows the date: ' + review);
  assert.equal(await page.innerText('#oot-edit-review .er-save'), 'Save and tell 1 bandmate');
  await shot(page, 'gf1-review-save-and-tell');
  await page.fill('#oot-edit-review .er-note', 'The venue moved us to Sunday');
  await page.click('#oot-edit-review .er-save');
  await waitForToast(page, (t) => t.text.startsWith('Saved — 1 bandmate told'));
  await page.waitForTimeout(1200);
  // The Calendar follows it; the old date is empty; its card says the flyer needs updating.
  assert.deepEqual(await drawerTitles(page), ['Harbor Night'], 'Sunday shows it');
  const ev = (await listDocs(testEnv, `bands/${bandId}/events`))[gigId];
  assert.equal(ev.date, ymd(sun), 'the same event, on Sunday');
  assert.equal((await listDocs(testEnv, `bands/${bandId}/gigdetails`))[gigId].loadin, '5:00 PM');
  await page.waitForSelector('#cal-drawer .cal-ev-attn', { timeout: 10000 });
  assert.match(await page.innerText('#cal-drawer .cal-ev-attn'), /^⚠ Flyer still shows the old date — Update flyer$/);
  assert.match(await page.innerText('#cal-drawer .r633-setlist-pill'), /View setlist/, 'the setlist is still with the gig');
  assert.match(await page.getAttribute('#cal-drawer .r633-setlist-pill', 'aria-label'), /^View setlist: .*Harbor Night/i);
  await shot(page, 'gf1-moved-flyer-needs-update');
  // Update the flyer from that line: the flyer shows what changed; a revised copy picks up Sunday.
  await page.click('#cal-drawer .cal-ev-attn');
  await page.waitForSelector('#oot-flyer .fly-review');
  await page.click('#oot-flyer .fly-revise');
  assert.match((await flyerText(page)).date, new RegExp(sun.toLocaleDateString('en-US', { weekday: 'long' }).slice(0, 3), 'i'));
  await page.click('#oot-flyer .fly-save');
  await waitForToast(page, (t) => /Revised flyer saved/.test(t.text));
  await page.click('#oot-flyer .fly-close');
  _flyerDone: {
    await openDay(page, sat);
    assert.ok(!(await drawerTitles(page)).includes('Harbor Night'), 'gone from Saturday');
    await page.locator('#evm.on [onclick="clM(\'evm\')"]').first().click().catch(() => {});
    await openDay(page, sun);
    await page.waitForTimeout(1500);
    assert.equal(await page.locator('#cal-drawer .cal-ev-attn').count(), 0, 'the flyer is up to date');
  }

  // 3. Dana opens the app: a notice to confirm, the new day and load-in, the band chat line.
  await J.openTab(dana.page, 'home', '#oot-home-notices');
  const notice = (await dana.page.innerText('#oot-home-notices')).replace(/\s+/g, ' ');
  assert.match(notice, /NEEDS MY ATTENTION 1 Fictional Fridays: 2 changes: date, load-in/);
  await shot(dana.page, 'gf1-dana-home-notice');
  await dana.page.click('#oot-home-notices');
  await dana.page.click('#oot-notice-sheet .ns-open');
  await dana.page.waitForSelector('#gig-detail-modal.on #oot-gc-box .gc-mine', { timeout: 20000 });
  const mine = (await dana.page.innerText('#oot-gc-box .gc-mine')).replace(/\s+/g, ' ');
  assert.ok(mine.includes('Date: ' + satP + ' → ' + sunP) && mine.includes('Load-in: 5:30 PM → 5:00 PM') && mine.includes('The venue moved us to Sunday'), mine);
  assert.equal(await dana.page.locator('#gig-detail-modal .oot-edit-inline').count(), 0, 'no Edit for a musician');
  await dana.page.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  assert.deepEqual(await dana.page.$$eval('#detail-action-sheet .songs-sheet-btn-label', (els) => els.map((e) => e.textContent)), ['Share gig', 'Open show view', 'Print gig sheet', 'Note for next time here', 'Download calendar file'], 'a musician\'s ⋮: no Edit; Share and the gig\'s occasional actions');
  await dana.page.click('#detail-action-sheet .songs-sheet-x');
  await dana.page.click('#oot-gc-box .gc-ack');
  await dana.page.waitForSelector('#oot-gc-box .gc-acked');
  await shot(dana.page, 'gf1-dana-got-it');
  await dana.page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  await J.openTab(dana.page, 'home', '#oot-twin .oot-pill-gig');
  assert.equal((await dana.page.innerText('#oot-twin .oot-pill-gig')).replace(/\s+/g, ' ').trim(), 'NEXT GIG Harbor Night ' + sunP + ' · Load-in 5:00 PM');
  await J.openBandChat(dana.page);
  await dana.page.waitForFunction(() => /Gig updated — Harbor Night/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });

  // 4. Rich sees it acknowledged; every door to the gig has ✎ Edit gig for him.
  await openDay(page, sun);
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: 'Harbor Night' }).click();
  await page.waitForSelector('#gig-detail-modal.on #oot-gc-box .gc-status');
  // The leader's list is live: it fills in as the notices load.
  await page.waitForFunction(() => /Acknowledged \(1\)\s+Dana/.test((document.querySelector('#oot-gc-box [data-group="acknowledged"]') || {}).innerText || ''), null, { timeout: 15000 });
  // Details view: ⋮ → Edit gig → × keeps the values and goes back to the details.
  await editFromDetails(page);
  await page.waitForSelector('#gig-detail-modal.on #gd-name');
  await page.fill('#gd-name', 'Not saved');
  assert.equal(await closeEditorDiscarding(page), true, 'an unsaved edit asks first: Discard changes');
  await page.waitForTimeout(600);
  assert.equal((await listDocs(testEnv, `bands/${bandId}/events`))[gigId].title, 'Harbor Night', 'Cancel keeps the original');
  assert.equal(await page.innerText('#gd-title'), 'Gig details', '× → back to the details it was opened from');
  await page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  // Calendar header pill → the gig → ✎ Edit gig is there.
  await J.openTab(page, 'cal', '#cal-next-gig-widget');
  await page.click('#cal-next-gig-widget');
  await page.waitForSelector('#cal-drawer .cal-ev-kebab');

  // 5. Sunday: both phones on show day. Dana: Tonight with the new times; Open show: when and where.
  const sunMorning = new Date(sun); sunMorning.setHours(9, 0, 0, 0);
  for (const p of [dana.page, page]) { await p.clock.install({ time: sunMorning }); await p.reload(); }
  await J.homeShows(dana.page, 'Fictional Fridays').catch(() => {});
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await dana.page.waitForFunction(() => /^TONIGHT/.test((document.querySelector('#oot-twin .oot-pill-gig .op-k') || {}).innerText || ''), null, { timeout: 20000 });
  assert.equal((await dana.page.innerText('#oot-twin .oot-pill-gig')).replace(/\s+/g, ' ').trim(), 'TONIGHT Harbor Night Load-in 5:00 PM', 'gig day: load-in first');
  await shot(dana.page, 'gf1-dana-sunday-tonight');
  await dana.page.click('#oot-twin .oot-pill-gig');
  await dana.page.waitForSelector('#oot-show .sv-title');
  const sv = (await dana.page.innerText('#oot-show')).replace(/\s+/g, ' ');
  assert.match(sv, /Harbor Night/); assert.match(sv, /TONIGHT/);
  assert.match(sv, /Load-in 5:00 PM Sound check 6:45 PM Show 7:30 PM/i, 'the show view in playing order (its section titles are gold capitals since COLOUR-E)');
  assert.match(sv, /Harbor Lights Supper Club 200 Pier Road, Port Fiction/);
  assert.ok(sv.toLowerCase().includes(('Setlist Harbor Night · ' + sunP).toLowerCase()), 'one date everywhere: the setlist follows the gig to Sunday: ' + sv);
  assert.ok(!sv.includes('Setlist Harbor Night · ' + satP), 'no Saturday left in the show view');
  assert.ok(!sv.includes('555-0142') && !/Booking contact/.test(sv), 'the booking contact is private: Dana never sees it (SHOW-CONTACT)');
  await shot(dana.page, 'gf1-dana-open-show');
  // Rich on show night: ✎ Edit gig in the show view opens above it; × returns to the show.
  await J.homeShows(page, 'Fictional Fridays').catch(() => {});
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.waitForFunction(() => /^TONIGHT/.test((document.querySelector('#oot-twin .oot-pill-gig .op-k') || {}).innerText || ''), null, { timeout: 20000 });
  await page.click('#oot-twin .oot-pill-gig');
  await page.waitForSelector('#oot-show .sv-title');
  assert.match((await page.innerText('#oot-show .sv-booking')).replace(/\s+/g, ' '), /Booking contact \(leaders only\) Mo \(bar manager\) 555-0142/i, 'the leader sees the booking contact on show night, as in Calendar (SHOW-CONTACT)');
  await page.click('#oot-show .sv-kebab');
  await page.click('.cal-ev-menu .sv-m-edit');
  await page.waitForSelector('#gig-detail-modal.on #gd-name');
  const onTop = await page.evaluate(() => { const b = document.getElementById('gd-name').getBoundingClientRect(); const t = document.elementFromPoint(b.left + 5, b.top + 5); return t && t.id; });
  assert.equal(onTop, 'gd-name', 'the editor opens above the show view');
  await shot(page, 'gf1-rich-edit-from-show');
  await phoneBack(page);
  assert.ok(await page.isVisible('#oot-show .sv-title'), 'Back from the editor: the show view');
  await phoneBack(page);
  assert.equal(await page.evaluate(() => document.querySelector('.sc.on').id), 'sc-home', 'Back again: Home');
  for (const s of [rich, dana]) await s.ctx.close();
});

test('GF2 two gigs on one day (one with a long name), dark and light: each card keeps its own Edit and ⋮; canceling one leaves the other active on Home and the Calendar, and Dana is told which one', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('GF2-rich', [], null, CTX);
  const dana = await J.phone('GF2-dana', [], null, CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays');
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana@example.test', 'Fictional Fridays');
  const page = rich.page;
  const day = new Date(); day.setHours(12, 0, 0, 0); day.setDate(day.getDate() + 3);
  const LONG = 'The Extremely Long Harbor Lights Supper Club New Year’s Warm-Up Night';
  await J.addGig(page, { months: monthsFrom(day), day: day.getDate(), name: 'Brunch Set', venue: 'Fictional Diner', city: 'Port Fiction', loadin: '10:00 AM', settime: '11:30 AM' });
  await J.addGig(page, { months: monthsFrom(day), day: day.getDate(), name: LONG, venue: 'Harbor Lights Supper Club', city: 'Port Fiction', loadin: '5:30', sc: '6:45', settime: '7:30' });
  await openDay(page, day);
  assert.deepEqual(await drawerTitles(page), ['Brunch Set', LONG], 'both, in playing order');
  // Each card: its own ⋮ (Edit gig inside) beside a title that wraps; the ⋮ stays inside the card.
  const geo = await page.$$eval('#cal-drawer .cal-event-detail-card', (cards) => cards.map((c) => { const k = c.querySelector('.cal-ev-kebab'), cr = c.getBoundingClientRect(), kr = k.getBoundingClientRect(); return { pill: !!c.querySelector('.cal-ev-edit'), kebab: true, inside: kr.left >= cr.left && kr.right <= cr.right }; }));
  assert.deepEqual(geo, [{ pill: false, kebab: true, inside: true }, { pill: false, kebab: true, inside: true }]);
  await shot(page, 'gf2-two-gigs-dark');
  // Light theme: the same drawer.
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('button:visible', { hasText: 'Display mode' }).click();
  await page.click('#mode-btn');
  await page.waitForFunction(() => document.body.classList.contains('light'));
  await page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => page.keyboard.press('Escape'));
  await openDay(page, day);
  await shot(page, 'gf2-two-gigs-light');
  // Cancel the long one from its own ⋮: the named confirmation names that gig.
  const longCard = page.locator('#cal-drawer .cal-event-detail-card', { has: page.locator('.cal-event-title', { hasText: 'Extremely Long' }) });
  await longCard.locator('.cal-ev-kebab').click();
  await page.locator('.cal-ev-menu .cal-ev-cancelgig').click();
  await page.waitForSelector('#oot-gc .gc-save');
  assert.match(await page.innerText('#oot-gc .gc-gig'), /Extremely Long/);
  await page.click('#oot-gc .gc-save');
  await page.waitForTimeout(2500);
  // The Calendar keeps both: the long one marked CANCELED, Brunch Set unchanged and still editable.
  await openDay(page, day);
  const titles = await drawerTitles(page);
  assert.ok(/CANCELED/.test(titles[1]) && !/CANCELED/.test(titles[0]), 'only the long one is canceled: ' + titles);
  await page.locator('#cal-drawer .cal-event-detail-card').first().locator('.cal-ev-kebab').click();
  assert.equal(await page.locator('.cal-ev-menu .cal-ev-edit-item').count(), 1, 'Brunch Set still editable (⋮ → Edit gig)');
  await page.click('#cal-ev-sheet .songs-sheet-x');   // the ⋮ sheet's × closes it
  await shot(page, 'gf2-one-canceled-light');
  // Dana: told which one; Home's next gig is the one still on.
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await dana.page.waitForFunction(() => /The Extremely Long.* is canceled/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 15000 });
  await dana.page.waitForFunction(() => /Brunch Set/.test((document.querySelector('#oot-twin .oot-pill-gig .op-m') || {}).textContent || ''), null, { timeout: 15000 });
  await shot(dana.page, 'gf2-dana-home-after-cancel');
  // IMG-5: Home photo → the picture screen: two plain choices, no AI or permission boxes (light theme here).
  await J.openTab(page, 'home', '#home-menu-btn');
  await shot(page, 'gf2-home-add-photo');
  await page.click('#oot-home-photo .oot-home-photo-add');   // the button itself: a new band's setup line shares this panel
  await page.waitForSelector('#oot-media[data-slot="home"]');
  await mediaMenu(page);   // MEDIA-SHEET-SIMPLE: the ways to add a picture are under Change photo
  assert.equal(await page.locator('#oot-media input[type=checkbox]').count(), 0, 'no checkboxes');
  assert.deepEqual(await page.$$eval('#oot-media .med-pick-t', (e) => e.map((x) => x.innerText)), ['📷 Take a photo', '🖼️ Choose from phone', '⚡ Recent photos', '🗂️ Band images', '✎ Photo credit']);
  assert.equal(await page.getAttribute('#oot-media .med-file', 'accept'), 'image/*,application/pdf', 'Files, where Gallery and Dropbox are listed');
  await shot(page, 'img5-photo-screen-light');
  for (const s of [rich, dana]) await s.ctx.close();
});
