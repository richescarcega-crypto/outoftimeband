// Browser story TUT-BUSY (Dec 24, the coordinator's lesson list): "See when a bandmate is busy", live in template 2,
// paced by tutorial-paced.mjs. Pat (the bandleader) sees BUSY-MARK on the band app's Calendar: the silver mark on
// Fri Dec 18 (Sam's cousin's birthday dinner, 6–9 PM, shared only as busy), the day's sheet ("Sam Okafor (bass) · busy
// 6:00–9:00 PM" and "Only the time is shared. Line up a sub if you book this day."), Gig (owners and admins only, said
// so) and the note it raises ("Sam is busy that day", "Sam (bass) is busy 6–9 PM that day. Book anyway, or line up a
// sub."), Choose different date, the X, then Agenda's row for Sam with its silver Busy chip. Nothing is booked.
// Ends "Next: Find a rehearsal date everyone can make." It starts from the lesson band (lesson-band.mjs) without Sam's
// busy time, which Sam adds off camera through the app.
//
// Shortcuts a bandleader can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the band's history (songs, gigs, rehearsals, setlists, pay, chat, contacts) is written straight to
//     the emulator database with admin access (lesson-band.mjs seedHistory, without busy-sam-dec18); join stamps and
//     colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
//   - off camera through the app's own screens: Sam adds the personal event through the day's Personal sheet, left as
//     it starts (shared as busy with Harbor Street Band); times are typed with fill();
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, CTX2, trimNextTap, imagesReady } from './tutorial-kit.mjs';
import { lessonBand, BUSY, D } from './lesson-band.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { keepCut } from './tutorial-recut.mjs';
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('bandmate-busy', { v2: true });
// Sam's plan the night before the gig (lesson-band.mjs BUSY), made off camera: new personal events start shared as busy.
const MINE = BUSY.find((b) => b.rid === 'busy-sam-dec18'), MINE_DAY = D(MINE.n).day;
const SECRET = new RegExp(MINE.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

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

test('TUT-BUSY See when a bandmate is busy: the silver mark, the day\'s busy line, the note before booking a gig, and Agenda\'s Busy row', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUTBUSY-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTBUSY-sam', [], L.INIT, CTX2);   // Sam isn't filmed in this lesson
  const sp = sam.page;
  // Off camera: the lesson band, without Sam's busy time (Sam adds it below, through the app).
  const LB = await lessonBand(J, testEnv, { pat, sam }, { without: [MINE.rid] });
  await J.closeOverlays(sp);
  const cellOf = (page, n) => page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + n + '$') }) }).first();
  // Off camera: Sam's personal event on Dec 18, through the day's Personal sheet (sharing left as it starts).
  await J.openTab(sp, 'cal', '#sc-cal .dc');
  await cellOf(sp, MINE_DAY).click();
  await sp.waitForSelector('#evm.on');
  await sp.locator('#evm button[data-type="personal"]').click();   // its label reads Personal
  await sp.waitForSelector('#oot-personal .ps-title');
  await sp.fill('#oot-personal .ps-title', MINE.title);
  await sp.fill('#oot-personal .ps-start', MINE.start); await sp.locator('#oot-personal .ps-start').blur();
  await sp.fill('#oot-personal .ps-end', MINE.end); await sp.locator('#oot-personal .ps-end').blur();
  await sp.click('#oot-personal .ps-save');
  await waitForToast(sp, (t) => /^Saved — only you see it\. Harbor Street Band sees only that you're busy\.$/.test(t.text));
  await sam.ctx.close();
  // Pat's phone, at rest on Home. The busy time has reached it (checked on the Calendar, off camera, then back Home).
  await J.closeOverlays(p);
  await J.openTab(p, 'cal', '#sc-cal .dc');
  await cellOf(p, MINE_DAY).locator('.cal-pip-busy').waitFor({ state: 'attached', timeout: 20000 });
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 7: the filmed Home has its logo and photo
  if (RECORD) await p.waitForTimeout(8500);   // the toasts have gone

  const hold = { g: R.seg.start(pat, 'pat') };
  await P.hold(pat, 1200);
  R.say(pat, 'hook');   // the opening line: no ring
  await P.settle(pat);
  R.say(pat, 'cal');
  trimNextTap(R, pat, hold, async () => { await p.waitForSelector('#sc-cal.on .dc'); await imagesReady(p); await p.waitForTimeout(150); });
  await P.tap(pat, '#tb-cal', 'Calendar');
  await p.waitForSelector('#sc-cal .dc');
  if (await p.locator('#cal-drawer').isVisible()) await J.closeOverlays(p);
  const day = cellOf(p, MINE_DAY);
  // TRUTH: one silver mark, on the 18th only; its label names Sam and the part (read, not said: it isn't on screen).
  assert.equal(await p.locator('#sc-cal .cal-pip-busy').count(), 1, 'one busy mark this month');
  assert.equal(await day.locator('.cal-pip-busy').getAttribute('aria-label'), 'Sam (bass) busy');
  R.say(pat, 'mark');
  await RR.along(pat, 'mark', [[day, 'silver mark']]);
  R.say(pat, 'day');
  await P.quick(pat, day);
  await p.waitForSelector('#evm.on');
  const card = p.locator('#evm .cal-busy-card');
  await card.waitFor({ state: 'visible', timeout: 10000 });
  const row = card.locator('.cal-busy-row'), sub = card.locator('.cal-busy-sub');
  assert.equal(flat(await row.innerText()), 'Sam Okafor (bass) · busy 6:00–9:00 PM', 'the busy line the narration reads');
  assert.equal(flat(await sub.innerText()), 'Only the time is shared. Line up a sub if you book this day.');
  assert.doesNotMatch(await p.innerText('body'), SECRET, 'Pat never sees what Sam\'s plan is');
  // Take-1 review: a ring on the busy line alone (or on the line under it) covered half of the text next to it in the
  // small card; the whole card is ringed for both lines (it holds the name, the time and the note).
  R.say(pat, 'who');
  await RR.along(pat, 'who', [[card, 'Sam Okafor']]);
  R.say(pat, 'only');
  await RR.along(pat, 'only', [[card, 'Only the time']]);
  // Word check (Dec 28): where busy time comes from. The day's own Personal choice is ringed, not tapped.
  const personal = p.locator('#evm button[data-type="personal"]');
  await personal.waitFor({ state: 'visible' });
  R.say(pat, 'own');
  await RR.along(pat, 'own', [[personal, 'as a personal event']]);
  await P.settle(pat);
  const gigBtn = p.locator('#evm button', { hasText: 'Show, performance' }).first();
  assert.match(flat(await gigBtn.innerText()), /^gig show, performance, paid event$/i, 'the option reads Gig');
  R.say(pat, 'gig');
  // Timing review (request 480, 34.45 s): Gig is ringed from the line's start (who can book), and tapped on its last word.
  // Timing review polish (35.83 s): the near-black frames between the sheet and the warning are cut.
  const dlg0 = p.locator('#app-confirm-card');
  trimNextTap(R, pat, hold, async () => { await dlg0.waitFor({ state: 'visible', timeout: 10000 }); await p.waitForFunction(() => { const c = document.getElementById('app-confirm-card'); return c && c.getAnimations({ subtree: true }).every((a) => a.playState !== 'running'); }, null, { timeout: 5000 }).catch(() => {}); });
  await P.tap(pat, gigBtn, 'Gig', gigBtn.locator('xpath=.//*[normalize-space(text())="Gig"]').first());
  const dlg = p.locator('#app-confirm-card');
  await dlg.waitFor({ state: 'visible', timeout: 10000 });
  const title = p.locator('#app-confirm-title'), msg = p.locator('#app-confirm-message');
  assert.equal(flat(await title.innerText()), 'Sam is busy that day');
  assert.equal(flat(await msg.innerText()), 'Sam (bass) is busy 6–9 PM that day. Book anyway, or line up a sub.');
  assert.equal(flat(await p.innerText('#app-confirm-ok')), 'Book anyway');
  assert.equal(flat(await p.innerText('#app-confirm-cancel')), 'Choose different date');
  assert.doesNotMatch(await p.innerText('#app-confirm'), SECRET);
  R.say(pat, 'warn');
  await RR.along(pat, 'warn', [[title, 'a note says']]);
  R.say(pat, 'warn2');
  await RR.along(pat, 'warn2', [[p.locator('#app-confirm-ok'), 'Book anyway']]);
  await P.settle(pat);
  R.say(pat, 'choose');
  // Timing review (48.1 s): the screen went nearly black for 0.1 s after this tap; cut from the tap to the day's sheet.
  trimNextTap(R, pat, hold, async () => { await dlg.waitFor({ state: 'hidden', timeout: 10000 }); await p.waitForFunction(() => { const c = document.getElementById('app-confirm'); return (!c || !c.getClientRects().length || +getComputedStyle(c).opacity < 0.01) && !!document.querySelector('#evm.on'); }, null, { timeout: 10000 }); await p.waitForTimeout(300); });
  await P.tap(pat, p.locator('#app-confirm-cancel'), 'Choose different date');
  await dlg.waitFor({ state: 'hidden', timeout: 10000 });
  assert.equal(await p.locator('#evm.on').count(), 1, 'back on the day\'s sheet: nothing was booked');
  R.say(pat, 'close');
  await P.quick(pat, p.locator('#evm .moh button[onclick="clM(\'evm\')"]'));
  await p.waitForFunction(() => !document.querySelector('#evm.on'), null, { timeout: 10000 });
  // Agenda: Sam's row on Dec 18, who and when, with the silver Busy chip.
  const agendaBtn = p.locator('#cal-viewseg button[data-v="agenda"]');
  assert.equal(flat(await agendaBtn.innerText()), 'Agenda');
  R.say(pat, 'agenda');
  await P.tap(pat, agendaBtn, 'Agenda');
  const aday = p.locator(`#cal-agenda .ag-day[data-date="${D(MINE.n).ymd}"]`);
  await aday.waitFor({ state: 'visible', timeout: 10000 });
  const busyRow = aday.locator('.ag-row', { has: p.locator('.oot-busy-chip') }).first();
  await busyRow.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(flat(await busyRow.innerText()), '6:00 PM to 9:00 PM Sam Okafor (bass) Busy', 'the row the narration reads');
  // Take-1 review: the row's ring cut through its date bar ("Fri, Dec 18"); the day's whole block is ringed, date and row.
  R.say(pat, 'row');
  await RR.along(pat, 'row', [[aday, 'December 18']]);
  R.say(pat, 'chip');
  await RR.along(pat, 'chip', [[busyRow.locator('.oot-busy-chip'), 'silver Busy label']]);
  await P.settle(pat);
  await R.closing(pat, 'next');
  R.seg.end(hold.g, pat);
  R.allQuotedChecked();
  console.log('[TUT-BUSY taps]', JSON.stringify(P.taps()));
  // What it left behind: nothing booked on the 18th.
  const events = Object.values(await listDocs(testEnv, `bands/${LB.bands.harbor}/events`));
  assert.equal(events.length > 0, true, 'the band\'s events are read');
  assert.equal(events.filter((x) => x && x.date === D(MINE.n).ymd && x.type === 'gig').length, 0, 'no gig on the 18th');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phone closes
  const vp = RECORD ? await p.video().path() : null;
  await pat.ctx.close();
  if (RECORD) keepCut(L, { pat: vp }, R);
  if (RECORD) console.log('[TUT-BUSY cut]', JSON.stringify(cut2(L, { pat: vp }, R.cues, R.segs, R.zooms)));
});
