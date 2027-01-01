// THE TABLET LAYOUT, OPENED UP (TABLET-APP): a section photographed closed proves nothing. Every part of the tablet screens that starts
// closed, or appears only after an answer, is opened here and looked at sideways, upright and on a small tablet: no row lies over another, nothing
// runs past an edge, no words are squeezed into a strip (tablet-lies.mjs). A window with boxes is looked at with the keyboard up too.
//   TB1 The gig form: more dates, a past gig chosen, each kind of fee, on hold, everyone's own pay, very long names; then that gig's own page and Edit gig.
//   TB2 The Calendar's other forms, and what they say when something is missing; a rehearsal vote with three dates.
//   TB3 Songs, setlists and chat: a second recording, nothing found, a song's row opened, changing a setlist, a very long message.
//   TB4 Mates and Pay: a contact with no name, very long names, nobody found, a split's costs and shares, a payment marked.
//   TB7 Every long form and window opened a second time starts at its top; Stage mode, the setlist editor and Help take taps only where their buttons are.
//   TB5 Before a band is open: what each screen says when it can't go on.
// Shortcuts a customer can't take: the seeded band and its history, made-up accounts in the emulator, a set clock; turning is a resize and the keyboard a shorter window.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, openInvite, PW } from './journeys.mjs';
import { lessonBand, CLOCK, reopened } from './lesson-band.mjs';
import { clockScript } from './tutorial-kit.mjs';
import { lies } from './tablet-lies.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = process.env.OOT_TABLETAPP_OUT || '', INIT = clockScript(CLOCK), J = journeys(() => server);
const opts = { viewport: { width: 1194, height: 834 }, hasTouch: true, isMobile: false, timezoneId: 'America/Chicago', locale: 'en-US' };
const LONG = 'The Harbor Street Summer Block Party and Fundraiser at the Old Lighthouse, second night', PLACE = 'The Old Lighthouse Assembly Rooms and Garden Terrace';
let testEnv, server, browser, pat, jo;

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch(); configureHarness({ browser, origin: server.origin });
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const a = await J.phone('pat', [], INIT, opts), b = await J.phone('jo', [], INIT, opts);
  await lessonBand(J, testEnv, { pat: a, jo: b }, { trio: false }); pat = a.page; jo = b.page;
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

const pause = (p, ms = 350) => p.waitForTimeout(ms);
const size = async (p, w, h) => { await p.setViewportSize({ width: w, height: h }); await pause(p, 250); };
const tab = async (p, t) => { await p.click('#tb-' + t); await pause(p); };
const day = async (p, d) => { await p.locator('#cgrid .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + d + '$') }) }).first().click(); await pause(p); };
// Playwright's own screenshot puts the window back to its full size, so with the keyboard up the picture is asked for directly.
const shot = async (p, name) => { if (!OUT) return; const f = path.join(OUT, 'st-' + name + '.png'); if (p.__cdp) fs.writeFileSync(f, Buffer.from((await p.__cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); else await p.screenshot({ path: f }); };
/** With the keyboard up: the window is 480 high on a screen that is 834 high. */
const keyboard = async (p, fn) => { const c = p.__cdp = await p.context().newCDPSession(p); await c.send('Emulation.setDeviceMetricsOverride', { width: 1194, height: 480, screenWidth: 1194, screenHeight: 834, deviceScaleFactor: 1, mobile: false }); await pause(p, 400); await fn(); await c.send('Emulation.clearDeviceMetricsOverride'); await c.detach(); p.__cdp = null; await size(p, 1194, 832); await size(p, 1194, 834); };
/** Each test starts from the app as it opens, so one that stops early doesn't stop the next. */
const fresh = async (p) => { for (const q of [p, jo]) { await size(q, 1194, 834); await q.reload(); await reopened(J, q, 'Harbor Street Band'); await q.waitForFunction(() => !document.getElementById('oot-splash'), null, { timeout: 15000 }); await pause(q, 900); await J.closeOverlays(q); } };
let bad = [];
/** Look at what is in front, at the three sizes, from its top to its foot. */
const look = async (p, name, kb) => {
  const one = async (at) => { for (const end of [false, true]) { await p.evaluate((e) => document.querySelectorAll('.ov.on .mo, .ov.on .ct-card, .oot-sheet-card, .reh-sheet-box, .onb-card, #cal-drawer, #cal-drawer .cal-body, #pay-pane .pp-body, #song-pane #song-info-scroll-body').forEach((x) => { x.scrollTop = e ? x.scrollHeight : 0; }), end); await pause(p, 80); for (const l of await p.evaluate(lies)) if (!bad.some((b) => b.endsWith(l))) bad.push(at + ': ' + l); if (!end) await shot(p, at.replace(/[^a-z0-9]+/gi, '-')); } };
  for (const [w, h] of [[834, 1194], [1024, 768], [1194, 834]]) { await size(p, w, h); await one(name + ' ' + w); }
  if (kb) await keyboard(p, () => one(name + ' keyboard'));
};
const clean = (t) => { const b = bad; bad = []; assert.deepEqual(b, [], t); assert.deepEqual(pageErrors.splice(0), [], 'no page errors'); };
const back = async (p) => { await p.goBack(); await pause(p, 500); if (await p.locator('#app-confirm').isVisible()) { await p.click('#app-confirm-ok'); await pause(p, 500); } await J.closeOverlays(p); };   // the ⋮ menu it was opened from comes back, as on a phone

test('TB1 the gig form with everything in it opened, then that gig\'s page and Edit gig', { timeout: 420000 }, async () => {
  const p = pat; await fresh(p); await tab(p, 'cal'); await day(p, 22); await p.click('#cal-drawer button[data-type="gig"]'); await p.waitForSelector('#gig-detail-modal.on #gd-name'); await pause(p);
  await p.click('.oot-moredates-add'); await pause(p); await p.click('.oot-moredates-add'); await pause(p); await look(p, 'more dates', true);
  while (await p.locator('.oot-moredates-x').count()) { await p.locator('.oot-moredates-x').first().click(); await pause(p, 150); }
  const past = p.locator('.oot-pastvenue select'); await past.selectOption({ index: 1 }); await pause(p); await look(p, 'a past gig chosen');
  await p.fill('#gd-name', LONG); await p.fill('#gd-venue', PLACE); await p.fill('#gd-street', '1200 Old Lighthouse Causeway Road, behind the boathouse'); await p.fill('#gd-city', 'Saint Bartholomew-by-the-Sea'); await p.fill('#gd-contact', 'Alexandria Montgomery-Whitfield, events manager, 555-0147');
  await p.locator('.ob-seg button', { hasText: 'On hold' }).first().click(); await p.click('#gd-body .pt-add'); await pause(p);
  for (const fee of ['Each', 'Door %', 'No fee', 'TBD', 'Flat']) { await p.locator('#gd-body .pt-fee button', { hasText: fee }).click(); await look(p, 'fee ' + fee); }
  await p.fill('#pt-cents', '1250'); await p.fill('#pt-dep', '300'); await p.locator('#gd-body .pt-bal button', { hasText: 'Net' }).click(); await p.locator('#gd-body .pt-how button', { hasText: 'Invoice' }).click(); await p.fill('#pt-notes', 'Meals and two hotel rooms are included. The balance comes by invoice within fifteen days of the show.');
  await p.check('#pt-showown'); await pause(p); await look(p, 'payment terms filled, own pay', true);
  await p.click('#gd-body button.sb'); await p.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'), null, { timeout: 15000 }); await pause(p, 700); await look(p, 'that gig beside the month');
  await jo.waitForFunction((n) => events.some((e) => e.title === n), LONG, { timeout: 15000 }); await size(jo, 1194, 834); await tab(jo, 'cal'); await day(jo, 22); await look(jo, 'that gig, a musician');
  await p.click('#cal-drawer .r366-gig-hero .oot-detail-kebab'); await pause(p); await look(p, 'the gig menu'); await p.click('#detail-action-sheet >> text=Edit gig'); await p.waitForSelector('#gig-detail-modal.on #gd-name'); await pause(p, 500); await look(p, 'Edit gig with terms', true); await back(p);
  await p.click('#cal-viewseg button[data-v="agenda"]'); await pause(p); await look(p, 'Agenda with a long name'); await p.click('#cal-agenda .ag-filter'); await pause(p); await look(p, 'Agenda filters');
  await p.locator('#ag-filter-sheet .agf-cb').first().click(); await p.click('#ag-filter-sheet .agf-apply'); await pause(p); await look(p, 'Agenda filtered'); await p.locator('#cal-agenda .ag-filter-clear').first().click(); await p.click('#cal-viewseg button[data-v="month"]'); await pause(p);
  await tab(p, 'home'); await look(p, 'Home'); await tab(jo, 'home'); await look(jo, 'Home, a musician'); clean('the gig form and that gig');
});

test('TB2 the Calendar\'s other forms, filled and with something missing, and a rehearsal vote', { timeout: 420000 }, async () => {
  const p = pat, open = async (t) => { await tab(p, 'cal'); await day(p, 23); await p.click('#cal-drawer button[data-type="' + t + '"]'); await pause(p, 600); };
  await fresh(p);
  await open('rehearsal'); await p.fill('#rh-loc', PLACE); await p.fill('#rh-focus', 'Tight endings, the new opener, and who sings the high part in the second chorus'); await look(p, 'New rehearsal', true); await back(p);
  await open('blackout'); await look(p, 'New blackout'); await p.selectOption('.av-who', 'band'); await pause(p); await look(p, 'New blackout, the whole band', true); await back(p);
  await open('custom'); await p.fill('#idate-name', LONG); await p.click('#idate-all-day-toggle'); await p.click('#idate-rec-toggle'); await pause(p); await look(p, 'New custom date, all day, every year', true); await back(p);
  await open('personal'); await look(p, 'Personal', true); await back(p);
  await open('gigoffer'); await p.fill('.gof-f-venue', PLACE); await p.click('.gof-add-date'); await p.click('.gof-add-date'); await pause(p); await look(p, 'Gig offer, three dates', true);
  await p.locator('.gof-date').nth(1).fill('2026-12-29'); await p.locator('.gof-date').nth(2).fill('2026-12-30'); await p.click('.gof-send'); await pause(p, 1600); await look(p, 'the offer, sent'); await back(p); await J.closeOverlays(p); await tab(p, 'home'); await look(p, 'Home with an offer'); await tab(jo, 'home'); await look(jo, 'Home with an offer to answer');
  await tab(p, 'cal'); await p.click('#cal-viewbar .cal-more'); await p.locator('#cal-more-menu [data-k="proposals"]').click(); await pause(p); await p.locator('#proposals-list .r828-proposal-add-btn').click(); await pause(p); await p.click('.reh-add-date'); await p.click('.reh-add-date'); await pause(p); await look(p, 'Propose rehearsal, three dates', true);
  await p.locator('.reh-date').nth(1).fill('2026-12-28'); await p.locator('.reh-date').nth(2).fill('2026-12-31'); await p.fill('.reh-field-location', PLACE); await p.click('.reh-save-proposal'); await pause(p, 1600); await look(p, 'the vote, posted'); await J.closeOverlays(p); await tab(p, 'home'); await look(p, 'Home with a vote'); await tab(jo, 'home'); await look(jo, 'Home with a vote to answer');
  await p.click('.bb-bell'); await pause(p, 500); await look(p, 'Needs my attention'); await back(p); clean('the other forms and the vote');
});

test('TB3 songs, setlists and chat opened up', { timeout: 420000 }, async () => {
  const p = pat; await fresh(p); await tab(p, 'songs'); await look(p, 'Songs, one open', true);
  for (const b of await p.locator('#song-pane #si-adds button:visible').all()) { const n = (await b.textContent()).trim(); await b.click(); await pause(p, 500); await look(p, 'song, ' + n); await back(p); }
  await p.fill('#song-search', 'zzqq'); await pause(p, 500); await look(p, 'no song found', true); await p.fill('#song-search', ''); await pause(p);
  await tab(p, 'sets'); await p.click('#sll .slc:has-text("Pier Street Set")'); await pause(p); await p.locator('#sl-pane .setlist-expanded-kebab').first().click(); await pause(p); await look(p, 'a song\'s menu in a setlist'); await back(p);
  for (const t of await p.locator('#sll .sl-past-toggle:visible').all()) { await t.click(); await pause(p); } await look(p, 'past setlists shown');
  await tab(p, 'chat'); await p.fill('#cin', (LONG + '. ').repeat(5) + 'https://example.com/a-very-long-address/that-has-no-place-to-break/and-goes-on-and-on-and-on-and-on'); await pause(p); await look(p, 'a long message, not sent', true); await p.click('#send-btn'); await pause(p, 900); await look(p, 'a long message'); await tab(jo, 'chat'); await pause(jo, 600); await look(jo, 'a long message, a bandmate'); clean('songs, setlists, chat');
});

test('TB4 Mates and Pay opened up', { timeout: 420000 }, async () => {
  const p = pat; await fresh(p); await tab(p, 'band'); await p.click('#contacts-pill'); await pause(p); await p.click('#contacts-add-btn button'); await p.waitForSelector('#contact-modal.on #ct-name'); await p.click('#contact-save-btn'); await pause(p); await look(p, 'a contact with no name', true);
  await p.fill('#ct-name', 'Alexandria Montgomery-Whitfield of the Lighthouse Trust'); await p.fill('#ct-org', PLACE); await p.fill('#ct-em', 'alexandria.montgomery-whitfield@lighthouse-assembly-rooms.example.com'); await p.fill('#ct-ph', '555-0147'); await look(p, 'a contact with long names'); await p.click('#contact-save-btn'); await pause(p, 900); await look(p, 'that contact, beside the roster');
  await p.fill('#ct-search-input', 'zzqq'); await pause(p); await look(p, 'no contact found', true);
  const payout = async (q) => { const b = q.locator('#pay-log-btn[aria-expanded="false"]'); if (await b.count()) await b.click(); await q.locator('#pl .pay-log-row').first().click(); await q.waitForSelector('#pay-pane .ps-row'); await pause(q); };   // a payout is open once it is tapped
  await tab(p, 'pay'); await payout(p); await look(p, 'a payout');
  await p.click('#pay-actions .ab'); await pause(p); await look(p, 'what kind of pay'); await p.click('#oot-pay-kind .pay-new-split'); await p.waitForSelector('#oot-pay-new #pgig', { state: 'visible' }); await p.selectOption('#pgig', ''); await p.fill('#pv', LONG); await p.fill('#pg', '1250'); await p.fill('#pe', '150'); await pause(p); await look(p, 'a new split', true);
  for (const b of await p.locator('#oot-pay-new .psx-change:visible').all()) { await b.click(); await pause(p); } await look(p, 'a new split, shares opened', true);
  await p.click('#pf .ps-actions .onb-primary'); await p.waitForFunction((n) => document.getElementById('pl').textContent.includes(n.slice(0, 20)), LONG, { timeout: 15000 }); await pause(p, 600); await look(p, 'that payout'); await p.locator('#pay-pane .ps-mark').first().click(); await pause(p); await look(p, 'mark paid', true); await back(p);
  await tab(jo, 'pay'); await pause(jo, 600); await payout(jo); await look(jo, 'that payout, a musician'); await jo.locator('#pay-pane .pe-report-open').first().click(); await pause(jo); await look(jo, 'something is wrong', true); await back(jo); clean('Mates and Pay');
});

test('TB6 the rarer windows: money back and tips, an invite, the band logo, the gig-day page, and a canceled gig', { timeout: 420000 }, async () => {
  const p = pat; await fresh(p); await tab(p, 'pay');
  await p.click('#pay-actions .ab'); await pause(p); await p.click('#oot-pay-kind .pm-ask-btn'); await p.waitForSelector('#oot-pay-ask .rq-label'); await p.fill('#oot-pay-ask .rq-label', LONG); await p.fill('#oot-pay-ask .rq-amt', '35'); await look(p, 'Reimbursement', true); await p.click('#oot-pay-ask .rq-go'); await p.waitForSelector('#oot-pay-ask', { state: 'detached' }); await pause(p, 600); await look(p, 'Pay with money back');
  await p.click('#pay-actions .ab'); await pause(p); await p.click('#oot-pay-kind .pay-new-income'); await p.waitForSelector('#oot-pay-new #pf .pay-income-note'); await p.fill('#pv', LONG); await p.fill('#pg', '60'); await look(p, 'Other income', true); await back(p);
  await tab(p, 'band'); await openInvite(p); await p.click('#oot-invite .inv-create'); await p.waitForSelector('#oot-invite .inv-link'); await look(p, 'an invite', true); await p.click('#oot-invite .inv-close'); await pause(p, 500); await J.closeOverlays(p); await look(p, 'Mates with an invite waiting');
  await p.click('#band-roster-menu-btn'); await pause(p); await look(p, 'the Mates menu'); await p.locator('#band-roster-action-sheet button', { hasText: 'Band logo' }).first().click(); await pause(p, 900); await look(p, 'Band logo'); await back(p);
  await jo.click('#tb-home'); await jo.click('.oot-pill-gig'); await jo.waitForSelector('#oot-show .sv-title'); await pause(jo, 500); for (const s of await jo.locator('#oot-show summary').all()) await s.click(); await look(jo, 'the gig-day page, a musician'); await back(jo);
  // Jo has this gig open before it is canceled: beside the month on her tablet, and in Gig details on her phone.
  const label = (q, box) => q.evaluate((box) => { const e = document.querySelector(box + ' .r366-gig-booking'); return e && e.getClientRects().length ? e.innerText.trim() : 'nothing'; }, box);
  const phone = (await J.phone('jo-phone', [], INIT, { ...opts, viewport: { width: 390, height: 844 } })).page; await phone.goto(J.appUrl()); await phone.waitForSelector('#oot-onboard[data-onb="welcome"]', { timeout: 15000 });
  await phone.click('#oot-onboard .onb-go-signin'); await phone.fill('#oot-onboard .onb-email', 'jo@example.com'); await phone.fill('#oot-onboard .onb-password', PW); await phone.click('#oot-onboard .onb-submit'); await reopened(J, phone, 'Harbor Street Band'); await phone.waitForFunction(() => !document.getElementById('oot-splash'), null, { timeout: 15000 }); await pause(phone, 900);
  await tab(phone, 'cal'); await day(phone, 31); await phone.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click(); await phone.waitForSelector('#gig-detail-modal.on .r366-gig-hero');
  await tab(jo, 'cal'); await day(jo, 31); await pause(jo, 700); const open = [[jo, '#cal-drawer'], [phone, '#gig-detail-modal']];
  assert.deepEqual([await label(...open[0]), await label(...open[1])], ['Confirmed', 'Confirmed'], 'before it is canceled');
  await tab(p, 'cal'); await p.locator('#cal-viewseg button[data-v="month"]').click(); await day(p, 31); await p.locator('#cal-drawer .r366-gig-hero .oot-detail-kebab').first().click(); await pause(p); await p.locator('.songs-sheet-btn:visible, .cal-ev-menu button:visible', { hasText: 'Cancel gig' }).first().click(); await p.waitForSelector('#oot-gc .gc-save'); await p.fill('#oot-gc .gc-note', LONG + '. The venue has no power until the new year.'); await look(p, 'Cancel gig', true);
  await p.click('#oot-gc .gc-save'); await pause(p, 700); if (await p.locator('#app-confirm').isVisible()) { await look(p, 'Cancel gig, are you sure'); await p.click('#app-confirm-ok'); } await p.waitForSelector('#oot-gc', { state: 'detached', timeout: 15000 });
  for (const [q, box] of open) await q.waitForFunction((b) => /^\s*Canceled\s*$/.test((document.querySelector(b + ' .r366-gig-booking') || {}).innerText || ''), box, { timeout: 15000 });   // nobody touched either screen
  await shot(jo, 'canceled-while-open-tablet'); await shot(phone, 'canceled-while-open-phone'); await phone.context().close(); await pause(p, 900); await J.closeOverlays(p); await look(p, 'a canceled gig');
  await jo.waitForTimeout(800); await tab(jo, 'home'); await look(jo, 'Home, a gig was canceled'); await tab(jo, 'cal'); await day(jo, 31); await look(jo, 'a canceled gig, a musician'); clean('the rarer windows');
  // Beside its name it says Canceled, never Confirmed: on a tablet for both of them, and on a phone.
  const said = [await label(p, '#cal-drawer'), await label(jo, '#cal-drawer')];
  await size(jo, 390, 844); await jo.reload(); await reopened(J, jo, 'Harbor Street Band'); await jo.waitForFunction(() => !document.getElementById('oot-splash'), null, { timeout: 15000 }); await pause(jo, 800);
  await tab(jo, 'cal'); await day(jo, 31); await jo.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click(); await jo.waitForSelector('#gig-detail-modal.on .r366-gig-hero'); await pause(jo, 700);
  for (const l of [false, true]) { await jo.evaluate((l) => document.body.classList.toggle('light', l), l); await pause(jo, 200); await shot(jo, 'canceled-phone' + (l ? '-light' : '')); } await jo.evaluate(() => document.body.classList.remove('light'));
  said.push(await label(jo, '#gig-detail-modal')); await J.closeOverlays(jo); await size(jo, 1194, 834); assert.deepEqual(said, ['Canceled', 'Canceled', 'Canceled'], 'the leader\'s tablet, a musician\'s tablet, a phone');
});

test('TB5 before a band is open: what each screen says when it can\'t go on', { timeout: 300000 }, async () => {
  const s = await J.phone('states', [], INIT, opts), p = s.page; await p.goto(J.appUrl()); await J.waitOnb(p, 'welcome'); await p.click('.onb-go-signin'); await J.waitOnb(p, 'sign-in');
  await p.fill('.onb-email', 'nobody-here@example.com'); await p.fill('.onb-password', 'wrong-one'); await p.click('.onb-submit'); await pause(p, 1200); await look(p, 'sign in, refused', true);
  await p.click('.onb-forgot'); await pause(p, 900); await look(p, 'forgot password', true); if (!await p.locator('.onb-switch').count()) await back(p);
  await p.click('.onb-switch'); await J.waitOnb(p, 'create-account'); await p.fill('.onb-name', 'Jamie Cole'); await p.fill('.onb-email', 'pat@example.com'); await p.fill('.onb-password', '123'); await p.locator('.onb-card input[type="checkbox"]').first().check().catch(() => {}); await p.click('.onb-submit');
  // That address has an account already, so Sign in opens with the address in it and says so; New here? goes back to Create your account.
  await J.waitOnb(p, 'sign-in'); assert.equal(await p.inputValue('.onb-email'), 'pat@example.com'); assert.match(await p.innerText('.onb-error'), /^You already have an account with this email/);
  await pause(p, 600); await look(p, 'that address has an account', true); await p.click('.onb-switch'); await J.waitOnb(p, 'create-account');
  assert.equal(await p.inputValue('.onb-name'), 'Jamie Cole', 'the name is still there'); await p.fill('.onb-email', 'jamie-states@example.com'); await p.fill('.onb-password', '123'); await p.locator('.onb-card input[type="checkbox"]').first().check(); await p.click('.onb-submit'); await pause(p, 1200);
  assert.match(await p.innerText('.onb-error'), /at least 6 characters/); await look(p, 'create account, refused', true);
  await J.createAccount(p, 'Jamie Cole', 'jamie-states@example.com'); await pause(p, 600); await look(p, 'no band yet'); await s.ctx.close(); clean('before a band is open');
});

test('TB7 opened a second time, every window starts at its top; Gig mode, the setlist editor and Help', { timeout: 420000 }, async () => {
  const p = pat; await fresh(p); const wrong = [], tried = [], short = [];
  // Every part of the window in front that scrolls: sent to its foot, or the ones not at their top.
  const rolls = (down) => p.evaluate((down) => {
    const hit = document.elementFromPoint(innerWidth / 2, innerHeight / 2), win = hit && hit.closest('.ov.on:not(.oot-docked), .oot-sheet-ov, .oot-action-backdrop, #reh-sheet, #evm'); if (!win) return ['no window is open'];
    return [win, ...win.querySelectorAll('*')].filter((e) => !e.matches('textarea') && e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY)).map((e) => { if (down) e.scrollTop = 99999; return (e.id || e.className) + ' ' + e.scrollTop; }).filter((x) => !/ 0$/.test(x));
  }, down);
  const twice = async (name, open) => { await size(p, 1024, 768); await keyboardless(); await open(); await pause(p, 500); const was = await rolls(true); (was.length ? tried : short).push(name); if (/no window/.test(was.join())) wrong.push(name + ': ' + was); await back(p); await J.closeOverlays(p); await pause(p, 300); await open(); await pause(p, 500); const now = await rolls(false); if (now.length) wrong.push(name + ' opens at ' + now.join(', ')); await back(p); await J.closeOverlays(p); await pause(p, 300); };
  const keyboardless = () => p.evaluate(() => document.activeElement && document.activeElement.blur());
  const add = (k) => async () => { await tab(p, 'cal'); await day(p, 23); await p.click('#cal-drawer button[data-type="' + k + '"]'); };
  for (const k of ['gig', 'rehearsal', 'blackout', 'custom', 'personal', 'gigoffer']) await twice(k, add(k));
  await twice('Propose rehearsal', async () => { await tab(p, 'cal'); await p.click('#cal-viewbar .cal-more'); await p.locator('#cal-more-menu [data-k="proposals"]').click(); await pause(p); await p.locator('#proposals-list .r828-proposal-add-btn').click(); await pause(p); await p.click('.reh-add-date'); await p.click('.reh-add-date'); });
  await twice('Edit gig', async () => { await tab(p, 'cal'); await day(p, 19); await p.click('#cal-drawer .r366-gig-hero .oot-detail-kebab'); await p.click('#detail-action-sheet >> text=Edit gig'); await p.waitForSelector('#gig-detail-modal.on #gd-name'); });
  await twice('Add contact', async () => { await tab(p, 'band'); await p.click('#contacts-pill'); await p.click('#contacts-add-btn button'); await p.waitForSelector('#contact-modal.on #ct-name'); });
  await twice('Add song', async () => { await tab(p, 'songs'); await p.click('#songs-menu-btn'); await p.locator('.oot-action-sheet .ss-add').click(); await p.waitForSelector('#song-info-modal.on #si-title-edit'); });
  await twice('a new payout', async () => { await tab(p, 'pay'); await p.click('#pay-actions .ab'); await pause(p); await p.click('#oot-pay-kind .pay-new-split'); await p.waitForSelector('#oot-pay-new #pgig', { state: 'visible' }); for (const b of await p.locator('#oot-pay-new .psx-change:visible').all()) { await b.click(); await pause(p); } });
  console.log('# opened twice and long enough to scroll: ' + tried.join(', ') + '; whole without scrolling: ' + short.join(', '));
  assert.deepEqual(wrong, [], 'every window opens at its top'); assert.ok(tried.includes('gig') && tried.includes('Edit gig'), 'the gig forms scroll here');
  await tab(p, 'sets'); await p.click('#sll .slc:has-text("Pier Street Set")'); await pause(p);
  await p.locator('#sl-pane .sl-stage-go:visible').first().click(); await pause(p, 700); if (await p.locator('#app-confirm').isVisible()) await p.click('#app-confirm-cancel'); await p.waitForSelector('#oot-stagemode'); await pause(p, 900);
  for (const [w, h] of [[834, 1194], [1024, 768], [1194, 834]]) { await size(p, w, h); for (const f of await p.evaluate(lies, '#oot-stagemode')) if (/^grab/.test(f)) bad.push('Gig mode ' + w + ' ' + f); await shot(p, 'Stage-mode-' + w); }
  await p.click('#oot-stagemode .sm-x'); await pause(p, 500); await J.closeOverlays(p);
  await p.click('#sl-pane .setlist-expanded-kebab >> nth=0'); await p.click('.songs-sheet-btn:has-text("Reorder songs")'); await p.waitForSelector('#ssl .sr'); await look(p, 'the setlist editor'); await back(p);
  await tab(p, 'home'); await p.click('#home-menu-btn'); await p.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click(); await p.waitForSelector('#oot-help.hlp-in'); await look(p, 'Help'); await J.closeOverlays(p); clean('Gig mode, the setlist editor and Help');
});

test('TB8 a rehearsal vote waiting for an answer: the month, the list and the day beside them keep their places', { timeout: 300000 }, async () => {
  const p = pat; await fresh(p); await tab(p, 'cal'); await p.click('#cal-viewbar .cal-more'); await p.locator('#cal-more-menu [data-k="proposals"]').click(); await pause(p);
  await p.locator('#proposals-list .r828-proposal-add-btn').click(); await pause(p); await p.locator('.reh-date').first().fill('2026-12-28'); await p.fill('.reh-field-location', PLACE); await p.click('.reh-save-proposal'); await pause(p, 1600); await J.closeOverlays(p);
  await tab(jo, 'cal'); await jo.waitForSelector('#cal-proposal-micro-cue', { state: 'visible', timeout: 15000 }); await day(jo, 19); await pause(jo, 500); const wrong = [];
  const places = () => jo.evaluate(() => {
    const at = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, h: r.height }; }, out = [];
    const side = document.documentElement.classList.contains('oot-side'), agenda = document.getElementById('sc-cal').classList.contains('cal-agenda-on'), foot = side ? innerHeight : at('#tb-cal').t;
    const hero = at('#calendar-hero'), cue = at('#cal-proposal-micro-cue'), bar = at('#cal-viewbar'), list = at(agenda ? '#cal-agenda' : '#cgrid-wrap'), over = agenda ? bar : at('#calendar-hero-date-row'), pane = at('#cal-drawer');
    const near = (n, a, b, by) => { if (Math.abs(a - b) > by) out.push(n + ' ' + Math.round(a) + ', not ' + Math.round(b)); };
    if (cue.h < 44) out.push('the line is only ' + Math.round(cue.h) + ' high'); near('the line starts at', cue.t, hero.b, 14); near('the buttons start at', bar.t, cue.b, 14); near('the month or the list starts at', list.t, over.b, 14); if (list.h < 300) out.push('it is only ' + Math.round(list.h) + ' high');
    near('the day ends at', pane.b, foot, 16); near('the day starts at', pane.t, side ? hero.t : agenda ? bar.b : list.b, 24); if (pane.h < 230) out.push('the day is only ' + Math.round(pane.h) + ' high'); if ((side || agenda) && pane.l < list.r - 1) out.push('the day is over it');
    return out;
  });
  for (const [w, h] of [[834, 1194], [1194, 834], [1024, 768], [800, 1280]]) for (const v of [1, 2]) {
    await size(jo, w, h); await jo.click('#cal-viewseg button:nth-child(' + v + ')'); await pause(jo, 500); await shot(jo, 'vote-' + v + '-' + w); for (const x of await places()) wrong.push(w + (v === 1 ? ' month: ' : ' agenda: ') + x);
  }
  await size(jo, 1194, 834); await jo.click('#cal-viewseg button:nth-child(1)'); assert.deepEqual(wrong, []);
  await jo.click('#cal-proposal-micro-cue'); await jo.waitForSelector('#proposals-list:visible, #reh-sheet:visible'); /* one vote: its own window; several: the list */ await J.closeOverlays(jo); assert.deepEqual(pageErrors.splice(0), []);
});

// Shortcut a customer can't take: the owner's "Got it" is taken off this device, as it is on a tablet they have just bought.
test('TB9 Home on an owner\'s new tablet: the note about the band\'s money has its place, and so has everything else', { timeout: 200000 }, async () => {
  const p = pat; await p.evaluate(() => Object.keys(localStorage).filter((k) => /^oot_payopen_told_/.test(k)).forEach((k) => localStorage.removeItem(k)));
  await fresh(p); await tab(p, 'home'); await p.waitForSelector('#home-payopen-notice', { state: 'visible', timeout: 20000 }); const wrong = [];
  for (const [w, h] of [[834, 1194], [1194, 834], [1024, 768]]) {
    await size(p, w, h); await pause(p, 600); await shot(p, 'home-note-' + w); for (const l of await p.evaluate(lies)) wrong.push(w + ': ' + l);
    const m = await p.evaluate(() => { const y = (q) => document.querySelector(q).getBoundingClientRect(), a = y('#sc-home>.hero'), n = y('#home-payopen-notice'), s = y('#home-social-row'), t = y('#sc-home'); return { side: document.documentElement.classList.contains('oot-side'), logo: a.top - t.top, photo: s.top - t.top, note: n.top - (document.documentElement.classList.contains('oot-side') ? a.bottom : a.top) }; });
    if (m.logo > 14) wrong.push(w + ': the logo starts ' + Math.round(m.logo) + ' down'); if (m.side && m.photo > 14) wrong.push(w + ': the photo starts ' + Math.round(m.photo) + ' down'); if (m.note < -2) wrong.push(w + ': the note is above the logo');
  }
  // Every part Home can show has a row of its own in the tablet's layout: one without lands above the logo.
  const loose = await p.evaluate(() => [...document.querySelectorAll('#sc-home>*')].filter((e) => e.id && getComputedStyle(e).display !== 'none' && getComputedStyle(e).position !== 'fixed' && getComputedStyle(e).gridRowStart === 'auto').map((e) => e.id));
  assert.deepEqual([wrong, loose], [[], []]); await p.click('#home-payopen-notice .hpo-ok'); await p.waitForSelector('#home-payopen-notice', { state: 'detached' }); assert.deepEqual(pageErrors.splice(0), []);
});
