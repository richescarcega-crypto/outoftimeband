// Browser story test: rehearsal coordination from proposing dates through sharing the confirmed rehearsal.
// Fictional band "Fictional Fridays": Rich (owner, proposes), Dana (votes yes), Sam (can't make any date),
// Lee (hasn't answered) and Kim (votes while Rich's nudge preview is open). Galaxy width with Chrome's bar (412 × 770).
//
// What each person does is what they would tap on their own phone: Calendar ⋮ → Rehearsal proposals → + New proposal; the open-proposals
// calendar-circle; Vote; the status's Nudge button with a note; the proposal's ⋮ → Edit / Cancel; Confirm; the
// rehearsal on the Calendar → Share rehearsal → text message / Download calendar file (.ics).
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright, each its own browser context;
//   - the phone's share menu is stood in for (navigator.share/canShare keep what was shared); the text message a
//     bandmate would receive is checked from exactly what was shared (a simulated recipient), not a real SMS;
//   - the downloaded .ics is Playwright's download, read back from disk and parsed; Google Calendar itself is not run;
//   - "larger text" is Chrome's page zoom at 130%, emulated as a 317 × 592 CSS-px viewport; the phone's Back is
//     page.goBack() (the same history step Android's Back takes);
//   - colours and contrast are read with getComputedStyle (read-only page.evaluate);
//   - Firestore is read directly (rules off) only to check what was stored (reminder outbox). Nothing is written that way.
//   - Automatic reminders are not run here (they need 24 h): RS4/RS9 and the functions tests cover them.
//
// Screenshots: OOT_WRITE_REHFLOW_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/rehflow/.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, openProposalsMenu, shareFromCard, editFromDetails } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ICS = require(path.join(REPO_ROOT, 'js', 'oot-ics.js'));
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const BIG = { width: 317, height: 592 };
const OUT = process.env.OOT_WRITE_REHFLOW_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'rehflow') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-rehflow-'));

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

const SHARE_SHEET = () => {
  window.__shared = []; window.__shareCancel = false; window.__shareFail = '';
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: (d) => !!(d && d.files && d.files.length) });
  Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => {
    if (window.__shareCancel) { window.__shareCancel = false; throw new DOMException('Share canceled', 'AbortError'); }
    if (window.__shareFail) { const n = window.__shareFail; window.__shareFail = ''; throw new DOMException('Permission denied', n); }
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
const dayShort = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const phoneBack = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(700); };
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/** What the status (the card) says, as the person reads it. */
async function status(page, root) {
  return page.evaluate((r) => {
    const c = document.querySelector(r + ' .reh-card');
    const t = (sel) => { const e = c && c.querySelector(sel); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
    return {
      count: t('.reh-count'), owed: t('.reh-owed'), cant: t('.reh-cant-all'), nudge: t('.reh-nudge-slot'), mine: t('.reh-mine'),
      received: t('.reh-received'), nudges: t('.reh-nudges'), edited: t('.reh-edited'), needsVote: !!(c && c.hasAttribute('data-needs-vote')),
      hasMenu: !!(c && c.querySelector('.reh-more')), reminders: t('.reh-reminders'),
      options: c ? Array.from(c.querySelectorAll('.reh-opt')).map((o) => ({ label: o.querySelector('.reh-opt-label').innerText.trim(), flag: o.querySelector('.reh-new') ? o.querySelector('.reh-new').innerText.trim() : '',
        groups: Object.fromEntries(Array.from(o.querySelectorAll('.reh-opt-group')).map((g) => [g.getAttribute('data-answer'), Array.from(g.querySelectorAll('.reh-person')).map((p) => p.innerText.trim())])) })) : []
    };
  }, root);
}
/** The one open proposal's status: the action button when I have something to do ("Vote needed" / "Ready to
 *  confirm"), otherwise Calendar ⋮ → Rehearsal proposals → its title. */
async function openStatus(page) {
  if (await page.locator('#reh-sheet[data-status-sheet="1"] .reh-card').count()) return;   // already there (returned from Vote, Edit or Nudge)
  if (await page.locator('#reh-sheet').count()) await page.click('#reh-sheet button[aria-label="Close"]');
  if (await page.locator('#proposals-list .reh-open-status').first().isVisible().catch(() => false)) { await page.locator('#proposals-list .reh-open-status').first().click(); }
  else {
    await J.openTab(page, 'cal', '#calendar-hero');
    await page.waitForSelector('#cal-viewbar .cal-action', { timeout: 3000 }).catch(() => {});
    if (await page.locator('#cal-viewbar .cal-action').count()) await page.click('#cal-viewbar .cal-action');
    else { await page.click('#cal-viewbar .cal-more'); await page.click('#cal-more-menu [data-k="proposals"]'); await page.locator('#proposals-list .reh-open-status').first().click(); }
  }
  await page.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
}
async function vote(page, answers) {
  await page.locator('#reh-sheet .reh-card [data-reh-action="vote"]').click();
  await page.waitForSelector('#reh-sheet .reh-vote-row');
  if (answers === 'cant') await page.click('#reh-sheet .reh-cant');
  else {
    const rows = page.locator('#reh-sheet .reh-vote-row');
    for (let i = 0; i < answers.length; i++) await rows.nth(i).locator(`.reh-answer[data-answer="${answers[i]}"]`).click();
    await page.click('#reh-sheet .reh-save-vote');
  }
  await page.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');   // Vote returns to the same status
}
/** WCAG contrast of an element's text against its own background. */
const contrast = (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s); const cs = getComputedStyle(el);
  const rgb = (v) => (v.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const lum = (c) => { const [r, g, b] = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const fg = rgb(cs.webkitTextFillColor && cs.webkitTextFillColor !== 'rgba(0, 0, 0, 0)' ? cs.webkitTextFillColor : cs.color), bg = rgb(cs.backgroundColor);
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
  return { ratio: Math.round(((a + 0.05) / (b + 0.05)) * 10) / 10, fg: cs.color, bg: cs.backgroundColor, text: el.innerText.trim() };
}, sel);
async function setLight(page, on) {
  if (await page.evaluate(() => document.body.classList.contains('light')) === on) return;
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('button:visible', { hasText: 'Display mode' }).click();
  await page.click('#mode-btn');
  await page.waitForFunction((v) => document.body.classList.contains('light') === v, on);
  await page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => page.keyboard.press('Escape'));
}

test('RF1 rehearsal coordination: propose two dates → yes / can\'t any / no answer → status for each person → nudge with a note while someone votes → edit one date → confirm → open from Calendar → share and export; a second proposal canceled clears the circle and stops reminders; Back, larger text, both themes, last Agenda row', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('RF1-rich', [], null, CTX);
  await rich.ctx.addInitScript(SHARE_SHEET);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays');
  const people = {};
  for (const [n, e] of [['Dana', 'dana'], ['Sam', 'sam'], ['Lee', 'lee'], ['Kim', 'kim']]) {
    people[n] = await J.phone('RF1-' + e, [], null, CTX);
    await J.join(people[n], await J.inviteLink(rich.page), n, e + '@example.test', 'Fictional Fridays');
  }
  const { Dana: dana, Sam: sam, Lee: lee, Kim: kim } = people;
  const page = rich.page;
  const A = plus(new Date(new Date().setHours(12, 0, 0, 0)), 6), B = plus(A, 2), B2 = plus(A, 3);

  // 1. Rich: Calendar ⋮ → Rehearsal proposals → + New proposal. Two dates, 7–9 PM, at the Garage.
  await J.openTab(page, 'cal', '#calendar-hero');
  assert.equal(await page.locator('#cal-viewbar .cal-action').count(), 0, 'no action button before anything is proposed');
  await page.click('#cal-viewbar .cal-more');
  assert.deepEqual(await page.$$eval('#cal-more-menu button[data-k]', (bs) => bs.map((b) => b.getAttribute('data-k'))), ['proposals', 'gigoffers', 'share'], 'GIG-OFFER (Dec 24): a leader\'s Calendar ⋮ also has Gig offer');
  await shot(page, 'rf1-a-calendar-menu');
  await page.click('#cal-more-menu [data-k="proposals"]'); await page.click('#proposals-list .r828-proposal-add-btn');   // CAL-MENU-ONE-ROW: + New proposal tops the list   // Calendar ⋮ → Rehearsal proposals → + New proposal
  await page.waitForSelector('#reh-sheet .reh-field-title');
  await page.fill('#reh-sheet .reh-field-title', 'Spring Set Run-through');
  await page.fill('#reh-sheet .reh-field-location', 'The Garage, 12 Elm Street, Port Fiction');
  await page.click('#reh-sheet .reh-add-date');
  const rows = page.locator('#reh-sheet .reh-date-row');
  for (const [i, d] of [[0, A], [1, B]]) {
    await rows.nth(i).locator('.reh-date').fill(ymd(d));
    await rows.nth(i).locator('.reh-startTime').fill('19:00');
    await rows.nth(i).locator('.reh-endTime').fill('21:00');
  }
  // Phone width (appfix-g): each date has its own line and its two times share the line under it, wide enough for
  // "12/17/2026" and "07:00 PM" (three to a line they were cut to "12/17/202" and "07:0").
  const boxes = await page.$$eval('#reh-sheet .reh-date-row', (rs) => rs.map((r) => ['.reh-date', '.reh-startTime', '.reh-endTime'].map((s) => { const b = r.querySelector(s).getBoundingClientRect(); return { w: Math.round(b.width), top: Math.round(b.top) }; })));
  for (const [d, s, e] of boxes) {
    assert.ok(d.w >= 240 && s.w >= 140 && e.w >= 140, 'inputs wide enough: ' + JSON.stringify(boxes));
    assert.ok(s.top > d.top && s.top === e.top, 'times on the line under the date: ' + JSON.stringify(boxes));
  }
  await page.click('#reh-sheet .reh-save-proposal');
  await waitForToast(page, (t) => t.text.includes('Proposal posted'));
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await page.click('#proposals-list .r828-proposal-close-btn');
  await page.waitForTimeout(800);
  assert.equal(await page.locator('#cal-viewbar .cal-action').count(), 0, 'Rich proposed it and four still owe a vote: nothing for him to do yet');
  await page.click('#cal-viewbar .cal-more');
  assert.match(await page.innerText('#cal-more-menu [data-k="proposals"]'), /1 open · history/);
  await page.mouse.click(6, 120); await page.waitForSelector('#cal-more-menu', { state: 'detached' });   // Calendar ⋮ is a bottom sheet (Dec 10): a tap above it closes it
  await shot(page, 'rf1-b-rich-no-action-yet');

  // 2. Dana: the circle (1 needs her vote) → status → Yes to both.
  await dana.page.reload(); await J.homeShows(dana.page, 'Fictional Fridays');
  await J.openTab(dana.page, 'cal', '#calendar-hero');
  await dana.page.waitForSelector('#cal-viewbar .cal-action[data-kind="vote"]', { timeout: 15000 });
  assert.equal((await dana.page.innerText('#cal-viewbar .cal-action')).trim(), 'Vote needed');
  await openStatus(dana.page);
  let d = await status(dana.page, '#reh-sheet');
  assert.ok(d.needsVote && !d.hasMenu, 'Dana: needs her vote; no Edit/Cancel for a member who didn\'t propose');
  assert.equal(d.count, '1 of 5 responded');
  await shot(dana.page, 'rf1-c-dana-status-before-vote');
  await vote(dana.page, ['yes', 'yes']);
  await dana.page.waitForSelector('#cal-viewbar .cal-action', { state: 'detached', timeout: 15000 });
  assert.match(await dana.page.innerText('#reh-sheet .reh-mine-state'), /^Not confirmed yet · it goes on the Calendar when Rich or an admin confirms a date\.$/, 'voted is not confirmed');
  // Sam: can't make any date.
  await sam.page.reload(); await J.homeShows(sam.page, 'Fictional Fridays');
  await openStatus(sam.page);
  await vote(sam.page, 'cant');

  // 3. What each person sees. Rich (proposer): 3 of 5, Lee and Kim outstanding, Nudge 2 members beside them.
  await openStatus(page);
  let r = await status(page, '#reh-sheet');
  assert.equal(r.count, '3 of 5 responded');
  assert.equal(r.owed, 'Still to respond: Kim, Lee');
  assert.equal(r.cant, 'Can\'t make any date: Sam');
  assert.equal(r.nudge, '🔔 Nudge 2 members');
  assert.deepEqual(r.options.map((o) => o.groups), [{ yes: ['Rich', 'Dana'], no: ['Sam'], none: ['Lee', 'Kim'] }, { yes: ['Rich', 'Dana'], no: ['Sam'], none: ['Lee', 'Kim'] }]);
  assert.ok(r.hasMenu, 'Rich: the proposal\'s ⋮ (Edit / Cancel)');
  await shot(page, 'rf1-d-rich-status');
  // Sam sees the same status, his own answer, no management.
  await openStatus(sam.page);
  const s = await status(sam.page, '#reh-sheet');
  assert.equal(s.count, '3 of 5 responded'); assert.equal(s.mine, 'Your response: you can\'t make any of these dates.'); assert.ok(!s.hasMenu && !s.nudge);
  await shot(sam.page, 'rf1-e-sam-status');
  // Lee (hasn't answered): needs his vote.
  await lee.page.reload(); await J.homeShows(lee.page, 'Fictional Fridays');
  await openStatus(lee.page);
  const l = await status(lee.page, '#reh-sheet');
  assert.ok(l.needsVote); assert.equal(l.mine, 'You haven\'t responded yet.');
  await shot(lee.page, 'rf1-f-lee-status-owes');
  await lee.page.click('#reh-sheet button[aria-label="Close"]');

  // 4. Rich: Nudge 2 members → preview with recipients and a note. Kim votes while the preview is open.
  await page.locator('#reh-sheet .reh-nudge').click();
  await page.waitForSelector('#reh-sheet .reh-remind-preview');
  assert.equal(await page.innerText('#reh-sheet .reh-sheet-title'), 'Nudge 2 members');
  assert.equal(await page.innerText('#reh-sheet .reh-remind-names'), 'Kim, Lee');
  await page.fill('#reh-sheet .reh-remind-note', 'Need your answer by Thursday so I can book the room');
  await shot(page, 'rf1-g-nudge-preview');
  await kim.page.reload(); await J.homeShows(kim.page, 'Fictional Fridays');
  await openStatus(kim.page);
  await vote(kim.page, ['maybe', 'yes']);
  await page.waitForFunction(() => /Kim just responded/.test((document.querySelector('#reh-sheet .reh-remind-live') || {}).textContent || ''), null, { timeout: 15000 });
  await shot(page, 'rf1-h-nudge-preview-kim-just-voted');
  // A double tap sends once.
  await page.locator('#reh-sheet .reh-send-reminders').dblclick();
  const t = await waitForToast(page, (x) => x.text.startsWith('Nudge sent'));
  assert.equal(t.text, 'Nudge sent to Lee · Skipped Kim (already responded) (in the app; phone alerts aren\'t set up in this version)');
  let outbox = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { outbox = (await ctx.firestore().collectionGroup('reminders').get()).docs.map((x) => x.data()); });
  assert.deepEqual(outbox.map((x) => [x.mode, x.note]), [['manual', 'Need your answer by Thursday so I can book the room']], 'one nudge, to Lee, with the note');
  // History on the status: who sent, when, who received, the note.
  await openStatus(page);
  r = await status(page, '#reh-sheet');
  assert.match(r.nudges, /^🔔 Rich nudged Lee · .+ — “Need your answer by Thursday so I can book the room”$/);
  assert.equal(r.count, '4 of 5 responded'); assert.equal(r.nudge, '🔔 Nudge 1 member');
  // Lee receives it: the banner while the app is open, and the note on the status.
  await lee.page.waitForFunction(() => /Need your answer by Thursday/.test((document.getElementById('app-banner') || {}).innerText || ''), null, { timeout: 15000 });
  await lee.page.screenshot({ path: path.join(OUT, 'rf1-i-lee-banner-with-note.png') });
  await openStatus(lee.page);
  const l2 = await status(lee.page, '#reh-sheet');
  assert.match(l2.received, /^🔔 Reminder received .+ — “Need your answer by Thursday so I can book the room” \(Rich\)$/);
  await shot(lee.page, 'rf1-j-lee-status-with-note');
  await lee.page.click('#reh-sheet button[aria-label="Close"]');

  // 5. Rich edits one date (⋮ → Edit proposal): the second date moves a day later; votes on the first are kept.
  await page.click('#reh-sheet .reh-more');
  await shot(page, 'rf1-k-proposal-menu');
  await page.click('body > .oot-action-backdrop .reh-more-menu [data-reh-action="edit"]');
  await page.waitForSelector('#reh-sheet .reh-save-proposal');
  await page.locator('#reh-sheet .reh-date-row').nth(1).locator('.reh-date').fill(ymd(B2));
  // Rich answers the date he just changed, in the same edit (Yes / Maybe / Can't / Answer later; later by default).
  await page.waitForSelector('#reh-sheet .reh-my-answer');
  assert.deepEqual(await page.$$eval('#reh-sheet .reh-my-answer .reh-my-chip', (cs) => cs.map((c) => c.textContent + (c.getAttribute('aria-pressed') === 'true' ? '*' : ''))), ['Yes', 'Maybe', 'Can\'t', 'Answer later*']);
  assert.equal(await page.locator('#reh-sheet .reh-my-answer').count(), 1, 'only under the changed date');
  await page.click('#reh-sheet .reh-my-answer .reh-my-chip[data-answer="yes"]');
  await page.click('#reh-sheet .reh-save-proposal');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  await shot(page, 'rf1-k2-save-changes-confirm');
  await page.click('#app-confirm-ok');
  const ut = await waitForToast(page, (x) => x.text.startsWith('Proposal updated'));
  assert.equal(ut.text, 'Proposal updated — 3 need to respond again', 'Dana, Sam, Kim — Rich answered in the edit (RF-G1 fixed)');
  await openStatus(page);
  r = await status(page, '#reh-sheet');
  assert.deepEqual(r.options.map((o) => o.flag), ['', 'CHANGED']);
  assert.deepEqual(r.options[0].groups, { yes: ['Rich', 'Dana'], maybe: ['Kim'], no: ['Sam'], none: ['Lee'] }, 'answers kept for the unchanged date');
  assert.match(r.edited, /Needs a new response from: Dana, Kim, Sam/);
  assert.deepEqual(r.options[1].groups.yes, ['Rich'], 'his Yes on the changed date');
  await shot(page, 'rf1-l-after-edit');
  await openStatus(dana.page);
  d = await status(dana.page, '#reh-sheet');
  assert.equal(d.mine, 'You need to answer the changed or new date(s).');
  assert.ok(d.needsVote, 'Dana is asked again for the changed date');
  await shot(dana.page, 'rf1-m-dana-changed-date');
  await dana.page.click('#reh-sheet button[aria-label="Close"]');

  // 6. Rich confirms the first date → it's on the Calendar; the circle disappears (nothing open).
  await page.locator('#reh-sheet .reh-card [data-reh-action="confirm"]').click();
  await page.waitForSelector('#reh-sheet .reh-confirm-option');
  // Nothing is chosen before a tap: no ✓ on any date, even dates with Can'ts (appfix-g). A tap shows only that date
  // chosen while "Confirm rehearsal?" asks; backing out leaves none chosen.
  const picked = () => page.$$eval('#reh-sheet .reh-confirm-option', (els) => els.map((e) => [e.getAttribute('aria-pressed'), e.innerText.includes('✓')]));
  assert.deepEqual(await picked(), [['false', false], ['false', false]], 'no date looks chosen before a tap');
  await page.locator('#reh-sheet .reh-confirm-option').nth(1).click();
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.deepEqual(await picked(), [['false', false], ['true', true]], 'only the tapped date is chosen');
  await page.click('#app-confirm-cancel');
  await page.waitForSelector('#app-confirm', { state: 'hidden' });
  assert.deepEqual(await picked(), [['false', false], ['false', false]], 'backing out leaves none chosen');
  await page.locator('#reh-sheet .reh-confirm-option').first().click();
  if (await page.locator('#reh-sheet .reh-confirm-go, #app-confirm-ok').first().isVisible().catch(() => false)) await page.locator('#reh-sheet .reh-confirm-go, #app-confirm-ok').first().click();
  await waitForToast(page, (x) => /confirmed|Calendar/i.test(x.text), 15000);
  await page.waitForSelector('#cal-viewbar .cal-action', { state: 'detached', timeout: 15000 });
  if (await page.locator('#reh-sheet').count()) await page.click('#reh-sheet button[aria-label="Close"]');
  // History stays in ⋮ → Rehearsal proposals.
  await openProposalsMenu(page);
  await page.waitForSelector('#proposals-list .reh-card[data-status="confirmed"]');
  await page.click('#proposals-list .r828-proposal-close-btn');

  // 7. Dana opens the rehearsal from the Calendar (Month → the day → the rehearsal) and shares it.
  await dana.ctx.addInitScript(SHARE_SHEET);
  await dana.page.reload(); await J.homeShows(dana.page, 'Fictional Fridays');
  await J.openTab(dana.page, 'cal', '#sc-cal .dc');
  await J.toMonth(dana.page, monthsFrom(A));
  await dana.page.locator('#sc-cal .dc', { has: dana.page.locator('.dn', { hasText: new RegExp('^' + A.getDate() + '$') }) }).first().click();
  await dana.page.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: 'Spring Set Run-through' }).first().click();
  await dana.page.waitForSelector('#gig-detail-modal.on .r382-rh-hero');
  await shot(dana.page, 'rf1-n-dana-rehearsal-details');
  // Share rehearsal lives in the day card's ⋮ (one place): back to the day, ⋮ → Share rehearsal.
  await dana.page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  const danaCard = dana.page.locator('#cal-drawer .cal-event-detail-card', { hasText: 'Spring Set Run-through' }).first();
  await shareFromCard(dana.page, danaCard);
  await dana.page.waitForSelector('#oot-schedshare .ss-one');
  assert.equal(await dana.page.innerText('#oot-schedshare .onb-brand'), 'Share rehearsal');
  await shot(dana.page, 'rf1-o-share-rehearsal-preview');
  await dana.page.click('#oot-schedshare .ss-text');
  const sms = await lastShared(dana.page);
  fs.writeFileSync(path.join(OUT, 'rf1-text-message.txt'), sms.text);
  const smsLines = sms.text.split('\n');
  assert.equal(smsLines[0], 'Fictional Fridays — rehearsal');
  assert.ok(smsLines.includes(dayShort(A) + ' · Rehearsal · Spring Set Run-through'), sms.text);
  assert.ok(smsLines.includes('7:00–9:00 PM'), sms.text);
  assert.ok(smsLines.includes('📍 The Garage, 12 Elm Street, Port Fiction'), sms.text);
  assert.ok(!/Rehearsal: Rehearsal|https:\/\/maps/.test(sms.text));
  // Download calendar file: dates, times, location.
  await shareFromCard(dana.page, danaCard);
  await dana.page.waitForSelector('#oot-schedshare .ss-one');
  const [dl] = await Promise.all([dana.page.waitForEvent('download'), dana.page.click('#oot-schedshare .ss-icsdl')]);
  const icsText = fs.readFileSync(await dl.path(), 'utf8');
  fs.writeFileSync(path.join(OUT, 'rf1-rehearsal.ics'), icsText);
  const [ev] = ICS.parse(icsText);
  assert.equal(ev.SUMMARY, 'Spring Set Run-through');
  assert.equal(ev.DTSTART, ymd(A).replace(/-/g, '') + 'T190000');
  assert.equal(ev.DTEND, ymd(A).replace(/-/g, '') + 'T210000');
  assert.match(ev.LOCATION || '', /The Garage, 12 Elm Street, Port Fiction/);
  // The Edit rehearsal button reads clearly (Rich, owner) — dark, then light.
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, monthsFrom(A));
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + A.getDate() + '$') }) }).first().click();
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: 'Spring Set Run-through' }).first().click();
  await page.waitForSelector('#gig-detail-modal.on .r382-rh-hero');
  await shot(page, 'rf1-p-rehearsal-details-dark');
  // Details ⋮ → Edit rehearsal: its Save changes reads clearly (the old yellow Edit pill is gone).
  await editFromDetails(page);
  await page.waitForSelector('#gig-detail-modal.on .oot-save-changes');
  // SAVE-WHEN-CHANGED: dimmed and disabled until something changes; a change makes it the gold Save, which must read clearly.
  assert.ok(await page.locator('#gig-detail-modal .oot-save-changes').isDisabled(), 'Save changes is dimmed before a change (dark)');
  const locdark = await page.inputValue('#rh-loc');
  await page.fill('#rh-loc', locdark + ' (side door)');
  await page.waitForFunction(() => !document.querySelector('#gig-detail-modal .oot-save-changes').disabled);
  const cDark = await contrast(page, '#gig-detail-modal .oot-save-changes');
  await page.fill('#rh-loc', locdark);   // back as it was: Back leaves without asking
  await page.waitForFunction(() => document.querySelector('#gig-detail-modal .oot-save-changes').disabled);
  assert.ok(cDark.ratio >= 4.5, 'Save changes, dark theme: ' + JSON.stringify(cDark));
  await phoneBack(page);   // editor → Details
  assert.equal(await page.innerText('#gd-title'), 'Rehearsal details');
  // Back closes details in one press.
  await phoneBack(page);
  assert.equal(await page.locator('#gig-detail-modal.on').count(), 0, 'Back: details closed');
  await setLight(page, true);
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + A.getDate() + '$') }) }).first().click();
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: 'Spring Set Run-through' }).first().click();
  await page.waitForSelector('#gig-detail-modal.on .r382-rh-hero');
  await shot(page, 'rf1-q-rehearsal-details-light');
  await editFromDetails(page);
  await page.waitForSelector('#gig-detail-modal.on .oot-save-changes');
  // SAVE-WHEN-CHANGED: dimmed and disabled until something changes; a change makes it the gold Save, which must read clearly.
  assert.ok(await page.locator('#gig-detail-modal .oot-save-changes').isDisabled(), 'Save changes is dimmed before a change (light)');
  const loclight = await page.inputValue('#rh-loc');
  await page.fill('#rh-loc', loclight + ' (side door)');
  await page.waitForFunction(() => !document.querySelector('#gig-detail-modal .oot-save-changes').disabled);
  const cLight = await contrast(page, '#gig-detail-modal .oot-save-changes');
  await page.fill('#rh-loc', loclight);   // back as it was: Back leaves without asking
  await page.waitForFunction(() => document.querySelector('#gig-detail-modal .oot-save-changes').disabled);
  assert.ok(cLight.ratio >= 4.5, 'Save changes, light theme: ' + JSON.stringify(cLight));
  await phoneBack(page); await phoneBack(page);

  // 8. A second proposal; Rich cancels it from its ⋮ → nothing left to act on, reminders stop.
  await J.openTab(page, 'cal', '#calendar-hero');
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await page.click('#proposals-list .r828-proposal-close-btn');
  await page.click('#cal-viewbar .cal-more');
  await page.click('#cal-more-menu [data-k="proposals"]');
  await page.click('#proposals-list .r828-proposal-add-btn');   // Rehearsal proposals → + New proposal
  await page.fill('#reh-sheet .reh-field-title', 'Backup Session');
  await page.locator('#reh-sheet .reh-date-row').first().locator('.reh-date').fill(ymd(plus(A, 7)));
  await page.click('#reh-sheet .reh-save-proposal');
  await waitForToast(page, (x) => x.text.includes('Proposal posted'));
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await page.click('#proposals-list .r828-proposal-close-btn');
  await shot(page, 'rf1-r-second-proposal-light');
  await dana.page.waitForSelector('#cal-viewbar .cal-action[data-kind="vote"]', { timeout: 15000 });
  await openStatus(page);
  await page.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-more');
  // Back closes the status sheet.
  await phoneBack(page);
  assert.equal(await page.locator('#reh-sheet').count(), 0, 'Back: status closed');
  await openStatus(page);
  await page.click('#reh-sheet .reh-more');
  await page.click('body > .oot-action-backdrop .reh-more-menu [data-reh-action="cancel"]');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await page.innerText('#app-confirm'), /"Backup Session" will show as Canceled\. Voting closes and reminders stop\./);
  await shot(page, 'rf1-s-cancel-names-proposal');
  await page.click('#app-confirm-ok');
  const ct = await waitForToast(page, (x) => x.text.startsWith('Canceled'));
  assert.equal(ct.text, 'Canceled "Backup Session" · voting closed, reminders stopped');
  await page.waitForSelector('#cal-viewbar .cal-action', { state: 'detached', timeout: 15000 });
  await dana.page.waitForSelector('#cal-viewbar .cal-action', { state: 'detached', timeout: 15000 });
  if (await page.locator('#reh-sheet').count()) await page.click('#reh-sheet button[aria-label="Close"]');
  await openProposalsMenu(page);
  const cx = page.locator('#proposals-list .reh-card[data-status="canceled"]', { hasText: 'Backup Session' });
  await cx.waitFor();
  assert.match(flat(await cx.locator('.reh-reminders').innerText()), /^Reminders stopped — proposal canceled\.$/);
  assert.equal(await cx.locator('.reh-nudge, .reh-more').count(), 0, 'no nudge or edit on a canceled proposal');
  await page.click('#proposals-list .r828-proposal-close-btn');
  // A nudge can't be written for it any more (rules): checked in R10.5. Nothing new in the outbox.
  await testEnv.withSecurityRulesDisabled(async (ctx) => { outbox = (await ctx.firestore().collectionGroup('reminders').get()).docs.map((x) => x.data()); });
  assert.equal(outbox.length, 1, 'still only the one nudge to Lee');

  // 9. Larger text: the circle-free header, ⋮ and the last Agenda row stay reachable (light theme).
  await page.setViewportSize(BIG); await page.waitForTimeout(800);
  await J.openTab(page, 'cal', '#calendar-hero');
  if (await page.locator('#cal-viewseg button[data-v="agenda"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="agenda"]');
  await page.waitForSelector('#cal-agenda .ag-list');
  const lastOk = await page.evaluate(() => { const l = document.querySelector('#cal-agenda .ag-list'); l.scrollTop = l.scrollHeight; return new Promise((res) => setTimeout(() => { const rows = l.querySelectorAll('.ag-row'); const r = rows[rows.length - 1].getBoundingClientRect(); const t = document.getElementById('tabs').getBoundingClientRect().top; const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); res(r.bottom <= t + 1 && rows[rows.length - 1].contains(hit)); }, 300)); });
  assert.ok(lastOk, 'the last Agenda row is fully visible and tappable at larger text');
  await page.click('#cal-viewbar .cal-more');
  for (const k of ['proposals', 'share']) assert.ok(await page.isVisible('#cal-more-menu [data-k="' + k + '"]'), k + ' reachable at larger text');
  await shot(page, 'rf1-t-larger-text-menu-light');
  await phoneBack(page);
  assert.equal(await page.locator('#cal-more-menu').count(), 0, 'Back closes the ⋮ menu');
  await setLight(page, false);
  await page.setViewportSize(CTX.viewport);
  for (const p of [rich, dana, sam, lee, kim]) await p.ctx.close();
});
