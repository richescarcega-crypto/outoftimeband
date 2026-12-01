// Browser tests: Calendar's controls (Proposals beside Month | Agenda; one Share band schedule button) and what a
// bandmate actually receives when Rich shares the schedule — band chat, a direct message, text or email, a calendar file.
// Fictional band, fictional schedule with a long gig name, a rehearsal, a canceled gig, and Rich's private appointment
// (shared with the band only as busy time) on the same day as a gig. Galaxy width with Chrome's bar (412 × 770).
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright;
//   - the phone's share sheet is stood in for: an init script gives the page navigator.share/canShare that keep
//     what was shared (text and files), and can be told to "cancel" like a person backing out of the sheet;
//   - text/email and calendar-file recipient views are rendered from exactly what was shared (simulated recipients);
//     band chat and the direct message are the real recipient screens in the app (Dana's phone);
//   - "larger text" is Chrome's page zoom at 130%, emulated as a 317 × 592 CSS-px viewport;
//   - Firestore is read directly (rules off) only to check what was stored. Nothing is written that way.
//
// Screenshots and the shared files: OOT_WRITE_SHARE_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/sharesched/.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ICS = require(path.join(REPO_ROOT, 'js', 'oot-ics.js'));
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const BIG = { width: 317, height: 592 };
const OUT = process.env.OOT_WRITE_SHARE_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'sharesched') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-share-'));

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

// The phone's share sheet, stood in for. window.__shareCancel = true makes the next share behave like backing out.
const SHARE_SHEET = () => {
  window.__shared = []; window.__shareCancel = false;
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: (d) => !!(d && d.files && d.files.length) });
  Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => {
    if (window.__shareCancel) { window.__shareCancel = false; throw new DOMException('Share canceled', 'AbortError'); }
    const files = []; for (const f of (d && d.files) || []) files.push({ name: f.name, type: f.type, text: await f.text() });
    window.__shared.push({ title: d.title || '', text: d.text || '', files });
  } });
};
const lastShared = async (page) => { await page.waitForFunction(() => window.__shared && window.__shared.length > 0, null, { timeout: 10000 }); return page.evaluate(() => window.__shared.pop()); };
const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const dayCaps = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase();
const LONG = 'The Extremely Long Harbor Lights Supper Club New Year’s Warm-Up Night';
async function openDay(page, d) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, monthsFrom(d));
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d.getDate() + '$') }) }).first().click();
  await page.waitForTimeout(500);
}
async function agenda(page) {
  await J.openTab(page, 'cal', '#calendar-hero');
  if (await page.locator('#cal-viewseg button[data-v="agenda"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="agenda"]');
  await page.waitForSelector('#cal-agenda .ag-list');
}
/** A plain-text message as a phone's Messages or Gmail shows it: line breaks kept, web links underlined (simulated recipient). */
async function renderPlainMessage(page, title, text, file) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const body = esc(text).replace(/https?:\/\/[^\s<]+/g, (u) => '<a href="' + u + '">' + u + '</a>');
  await page.setContent('<meta name="viewport" content="width=device-width"><body style="margin:0;font-family:Roboto,Arial,sans-serif;background:#f2f2f7"><div style="background:#fff;padding:12px 14px;border-bottom:1px solid #ddd;font-weight:700">' + esc(title) + '</div><div style="margin:12px;background:#e9e9eb;border-radius:18px;padding:10px 14px;font-size:15px;line-height:1.4;white-space:pre-wrap;word-break:break-word">' + body + '</div></body>');
  await page.screenshot({ path: path.join(OUT, file + '.png') });
}

test('SH1 Proposals beside Month | Agenda (Vote needed opens the right place); one Share band schedule button with a preview of exactly what goes; the filtered view or the full schedule; private time never included; what Dana receives by chat, direct message, text or email and calendar file; backing out keeps Agenda as it was', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('SH1-rich', [], null, CTX);
  const dana = await J.phone('SH1-dana', [], null, { ...CTX, timezoneId: 'America/Los_Angeles' });
  await rich.ctx.addInitScript(SHARE_SHEET);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays');
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana@example.test', 'Fictional Fridays');
  const page = rich.page;
  const D = plus(new Date(new Date().setHours(12, 0, 0, 0)), 3); while (D.getDay() !== 6) D.setDate(D.getDate() + 1);
  const R = plus(D, 3), C = plus(D, 5), X = plus(D, 9);
  // The fictional schedule.
  await J.addGig(page, { months: monthsFrom(D), day: D.getDate(), name: LONG, venue: 'Harbor Lights Supper Club', street: '200 Pier Road', city: 'Port Fiction', loadin: '5:30 PM', sc: '6:45 PM', settime: '7:30 PM' });
  await J.addRehearsal(page, { months: monthsFrom(R), day: R.getDate(), title: 'Run-through', loc: 'Garage', start: '7:00 PM', end: '9:00 PM' });
  await J.addGig(page, { months: monthsFrom(C), day: C.getDate(), name: 'Late Set', venue: 'Fictional Lounge', loadin: '9:00 PM', settime: '10:30 PM' });
  await J.addGig(page, { months: monthsFrom(X), day: X.getDate(), name: 'Winter Fair', venue: 'Town Square', settime: '2:00 PM' });
  // Late Set is canceled (its own ⋮ → Cancel gig…, telling nobody).
  await openDay(page, C);
  await page.locator('#cal-drawer .cal-event-detail-card').first().locator('.cal-ev-kebab').click();
  await page.click('.cal-ev-menu .cal-ev-cancelgig');
  await page.waitForSelector('#oot-gc .gc-save');
  await page.locator('#oot-gc .gc-r').evaluateAll((c) => c.forEach((x) => { if (x.checked) x.click(); }));
  await page.click('#oot-gc .gc-save');
  await waitForToast(page, (t) => /^Gig canceled/.test(t.text));
  // Rich's private appointment the same Saturday, shown to the band only as busy time.
  await openDay(page, D);
  await page.locator('#cal-drawer .cal-drawer-add-btn').first().click();
  await page.locator('#evm button', { hasText: 'PERSONAL · ONLY ME' }).click();
  await page.fill('#oot-personal .ps-title', 'Dentist (fictional)');
  await page.fill('#oot-personal .ps-start', '1'); await page.fill('#oot-personal .ps-end', '2');
  await page.locator('#oot-personal .ps-band').first().check();
  await page.click('#oot-personal .ps-save');
  await waitForToast(page, (t) => /^Saved — only you see it/.test(t.text));
  await J.closeOverlays(page);
  await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });

  // 1. Proposals beside Month | Agenda. Rich proposes; Dana owes one vote → "Vote needed · 1" opens that proposal.
  await J.openTab(page, 'cal', '#calendar-hero');
  assert.equal(await page.innerText('#cal-viewbar .cal-propbtn'), 'Proposals');
  assert.equal(await page.isVisible('#sc-cal .proposals-head'), false, 'the pinned Rehearsal Proposals bar is gone');
  await page.click('#cal-viewbar .cal-propbtn');
  await page.waitForSelector('#proposals-list .r828-proposal-add-btn');
  await page.click('#proposals-list .r828-proposal-add-btn');
  await page.fill('#reh-sheet .reh-field-title', 'Harmony Session');
  await page.fill('#reh-sheet .reh-date-row >> nth=0 >> .reh-date', ymd(plus(D, 1)));
  await page.click('#reh-sheet .reh-save-proposal');
  await waitForToast(page, (t) => t.text.includes('Proposal posted'));
  await page.click('#proposals-list .r828-proposal-close-btn');
  const dp = dana.page;
  await dp.reload(); await J.homeShows(dp, 'Fictional Fridays');
  await J.openTab(dp, 'cal', '#calendar-hero');
  await dp.waitForFunction(() => /Vote needed · 1/.test((document.querySelector('#cal-viewbar .cal-propbtn') || {}).innerText || ''), null, { timeout: 15000 });
  await shot(dp, 'sh1-a-dana-vote-needed');
  await dp.click('#cal-viewbar .cal-propbtn');
  await dp.waitForSelector('#proposals-list .reh-card[data-due] [data-reh-action="vote"]');
  assert.match(await dp.innerText('#proposals-list .reh-card[data-due]'), /Harmony Session/, 'the one that needs her vote, marked');
  await shot(dp, 'sh1-b-dana-proposal-opened');
  await dp.locator('#proposals-list .reh-card[data-due] [data-reh-action="vote"]').click();
  await dp.waitForSelector('#reh-sheet .reh-vote-row');
  await dp.locator('#reh-sheet .reh-vote-row').first().locator('.reh-answer[data-answer="yes"]').click();
  await dp.click('#reh-sheet .reh-save-vote');
  await dp.waitForSelector('#reh-sheet', { state: 'detached' });
  await dp.click('#proposals-list .r828-proposal-close-btn');
  await dp.waitForFunction(() => (document.querySelector('#cal-viewbar .cal-propbtn') || {}).innerText === 'Proposals', null, { timeout: 15000 });
  await dp.click('#cal-viewbar .cal-propbtn');
  await dp.waitForSelector('#proposals-list .reh-card');
  assert.match(await dp.innerText('#proposals-list'), /Harmony Session/, 'still reachable after voting');
  await dp.click('#proposals-list .r828-proposal-close-btn');

  // 2. Agenda: one Share button, no ⋮; the last event fully visible and tappable without the old bars.
  await agenda(page);
  assert.equal(await page.locator('#cal-agenda .ag-menu').count(), 0, 'no ⋮ (its Filter Events duplicated the chips)');
  assert.equal(await page.innerText('#cal-agenda .ag-share'), '⇧ Share band schedule');
  const lastOk = () => page.evaluate(() => { const l = document.querySelector('#cal-agenda .ag-list'); const rows = l.querySelectorAll('.ag-row'); const r = rows[rows.length - 1].getBoundingClientRect(); const L = l.getBoundingClientRect(); const t = document.getElementById('tabs').getBoundingClientRect().top; const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.bottom <= L.bottom + 1 && r.bottom <= t + 1 && rows[rows.length - 1].contains(hit); });
  await page.locator('#cal-agenda .ag-list').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  assert.ok(await lastOk(), 'the last event is fully visible and tappable');
  await shot(page, 'sh1-c-agenda-controls');

  // 3. Filter to rehearsals → Share band schedule: the preview says exactly what goes, and can switch to the full schedule.
  await page.locator('#cal-agenda .ag-list').evaluate((el) => { el.scrollTop = 0; });
  for (const k of ['gig', 'custom', 'personal']) await page.click('#cal-agenda .ag-f[data-k="' + k + '"]');
  const before = await page.evaluate(() => ({ rows: Array.from(document.querySelectorAll('#cal-agenda .ag-row')).map((r) => r.innerText.replace(/\s+/g, ' ').trim()), filters: Array.from(document.querySelectorAll('#cal-agenda .ag-f')).map((f) => f.getAttribute('data-k') + ':' + f.getAttribute('aria-pressed')) }));
  assert.deepEqual(before.rows, ['7:00 PM–9:00 PM Run-through Garage']);
  await page.click('#cal-agenda .ag-share');
  await page.waitForSelector('#oot-schedshare .ss-row');
  const prev = async () => page.evaluate(() => ({ band: document.querySelector('#oot-schedshare .ss-band').innerText, sum: document.querySelector('#oot-schedshare .ss-sum').innerText.replace(/\s+/g, ' '), rows: Array.from(document.querySelectorAll('#oot-schedshare .ss-row')).map((r) => r.innerText.replace(/\s+/g, ' ').trim()), not: document.querySelector('#oot-schedshare .ss-not').innerText }));
  let P = await prev();
  assert.equal(P.band, 'Fictional Fridays');
  assert.equal(P.sum, 'Rehearsals · Upcoming ' + R.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' · 1 event');
  assert.deepEqual(P.rows, [R.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ' Run-through 7:00 PM–9:00 PM · Garage']);
  assert.equal(P.not, 'Not included: Only me appointments, anyone’s busy time, and unavailable dates.');
  await shot(page, 'sh1-d-preview-rehearsals');
  await page.click('#oot-schedshare .ss-scope button[data-v="full"]');
  P = await prev();
  assert.match(P.sum, /^Full band schedule · Upcoming .* · 4 events$/);
  assert.equal(P.rows.length, 4);
  assert.ok(P.rows.some((r) => /Late Set CANCELED/.test(r)), 'the canceled gig is marked');
  assert.ok(!P.rows.some((r) => /Dentist|Busy/.test(r)), 'no private time');
  await shot(page, 'sh1-e-preview-full');
  // Back out: × → Agenda exactly as it was (filters, list).
  await page.click('#oot-schedshare .ss-close');
  const after1 = await page.evaluate(() => ({ rows: Array.from(document.querySelectorAll('#cal-agenda .ag-row')).map((r) => r.innerText.replace(/\s+/g, ' ').trim()), filters: Array.from(document.querySelectorAll('#cal-agenda .ag-f')).map((f) => f.getAttribute('data-k') + ':' + f.getAttribute('aria-pressed')) }));
  assert.deepEqual(after1, before, 'closing the preview: same list, same filters');
  // Back out of the phone's share sheet: still the same, with a calm note.
  for (const k of ['gig', 'custom', 'personal']) await page.click('#cal-agenda .ag-f[data-k="' + k + '"]');
  await page.locator('#cal-agenda .ag-list').evaluate((el) => { el.scrollTop = 120; });
  const pos = await page.locator('#cal-agenda .ag-list').evaluate((el) => el.scrollTop);
  await page.click('#cal-agenda .ag-share');
  await page.evaluate(() => { window.__shareCancel = true; });
  await page.click('#oot-schedshare .ss-text');
  await waitForToast(page, (t) => t.text === 'Not sent — your schedule and filters are as you left them.');
  await page.click('#oot-schedshare .ss-close');
  assert.equal(await page.locator('#cal-agenda .ag-list').evaluate((el) => el.scrollTop), pos, 'same Agenda position after backing out of sharing');

  // 4. Each way of sending, and what arrives.
  // a) Band chat → Dana's chat (the real recipient screen).
  await page.click('#cal-agenda .ag-share');
  await page.click('#oot-schedshare .ss-chat');
  await waitForToast(page, (t) => t.text === 'Schedule sent to Fictional Fridays chat');
  await J.openBandChat(dp);
  await dp.waitForFunction(() => /band schedule/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  const chatMsg = await dp.evaluate(() => { const b = Array.from(document.querySelectorAll('#cmsgs div')).filter((d) => /band schedule/.test(d.textContent) && d.children.length <= 12).pop(); const t = b.innerText; return { text: t, links: Array.from(b.querySelectorAll('a.chat-link')).map((a) => a.href) }; });
  const want = [dayCaps(D), 'Gig: ' + LONG, 'Load-in 5:30 PM · Sound check 6:45 PM · Show 7:30 PM', 'Harbor Lights Supper Club, 200 Pier Road, Port Fiction', dayCaps(R), 'Rehearsal: Run-through', '7:00 PM–9:00 PM', 'Garage', 'CANCELED — Gig: Late Set'];
  for (const w of want) assert.ok(chatMsg.text.includes(w), 'chat has "' + w + '"');
  assert.ok(!/Dentist|Busy|Only me/.test(chatMsg.text), 'no private time in chat');
  assert.ok(chatMsg.links.some((h) => h.startsWith('https://maps.google.com/?q=Harbor+Lights+Supper+Club,+200+Pier+Road')), 'the map link is a tappable link: ' + chatMsg.links);
  await shot(dp, 'sh1-f-dana-band-chat');
  // b) A bandmate → Dana's direct message.
  await page.click('#cal-agenda .ag-share');
  await page.click('#oot-schedshare .ss-member');
  await page.locator('#oot-schedshare .ss-m', { hasText: 'Dana' }).click();
  await waitForToast(page, (t) => t.text === 'Schedule sent to Dana');
  await J.openDm(dp, 'Rich');
  await dp.waitForFunction(() => /band schedule/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  await shot(dp, 'sh1-g-dana-direct-message');
  // c) Text or email → the phone's share sheet gets the same plain text.
  await page.click('#cal-agenda .ag-share');
  await page.click('#oot-schedshare .ss-text');
  const sent = await lastShared(page);
  assert.equal(sent.title, 'Fictional Fridays — band schedule');
  for (const w of want) assert.ok(sent.text.includes(w), 'text has "' + w + '"');
  assert.ok(!/Dentist|Busy/.test(sent.text));
  assert.match(sent.text, /\nSent from Out of Time: http:\/\/127\.0\.0\.1:\d+\/\n?$/);
  fs.writeFileSync(path.join(OUT, 'sh1-shared-text.txt'), sent.text);
  // d) Calendar file → what a calendar app imports.
  await page.click('#cal-agenda .ag-share');
  await page.click('#oot-schedshare .ss-ics');
  const icsShare = await lastShared(page);
  const file = icsShare.files[0];
  assert.deepEqual([file.name, file.type], ['Fictional-Fridays-schedule.ics', 'text/calendar']);
  fs.writeFileSync(path.join(OUT, 'sh1-shared-schedule.ics'), file.text);
  const evs = ICS.parse(file.text);
  const by = Object.fromEntries(evs.map((e) => [e.SUMMARY, e]));
  assert.deepEqual(Object.keys(by).sort(), ['CANCELED: Late Set', LONG, 'Run-through', 'Winter Fair'].sort());
  assert.equal(by[LONG].DTSTART, ymd(D).replace(/-/g, '') + 'T173000');
  assert.equal(by['CANCELED: Late Set'].STATUS, 'CANCELLED');
  assert.ok(!/Dentist|Busy/.test(file.text), 'no private time in the file');
  // Simulated recipients for text and email, rendered at phone size from exactly what was shared.
  const view = await dana.ctx.newPage();
  await view.setViewportSize(CTX.viewport);
  await renderPlainMessage(view, 'Messages · Rich', sent.text, 'sh1-h-recipient-text-simulated');
  // Larger text: the controls stay readable.
  await page.setViewportSize(BIG); await page.waitForTimeout(800);
  await agenda(page);
  await shot(page, 'sh1-i-controls-larger-text');
  await page.click('#cal-agenda .ag-share');
  await shot(page, 'sh1-j-preview-larger-text');
  await page.click('#oot-schedshare .ss-close');
  await page.setViewportSize(CTX.viewport);
  for (const s of [rich, dana]) await s.ctx.close();
});
