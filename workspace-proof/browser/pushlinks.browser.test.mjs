// Browser story PL1: a phone alert for a new song suggestion and for a confirmed rehearsal opens the right place.
// Sam suggests a song → Pat's alert "Sam suggested a song" → its link opens Song suggestions with that song
// highlighted. Pat proposes a rehearsal, Sam votes, Pat confirms → Sam's alert "rehearsal confirmed" → its link
// opens that rehearsal's details on the Calendar.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; two phones emulated with Playwright;
//   - the phone-alert sender is the real staging/push-worker code on localhost (push-sender.mjs), reading the local
//     emulator as the sender; OneSignal is stood in (the test reads the alerts it would send), and the app is pointed
//     at it by an injected window.OOT_BAND_PUSH (a staging build with staging/push.json sets the same);
//     "tapping the alert" is opening the exact link the alert carries;
//   - YouTube is not reached: the pasted link's oEmbed answer is a fixture.
//   - the gold-fade check reads the card's computed outline colour through page.evaluate (a measurement, not an action).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, openProposalsMenu } from './journeys.mjs';
import { startPushSender } from './push-sender.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };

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

const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
/** Open the alert's own link on this phone. */
async function tapAlert(page, alert) {
  const link = new URL(alert.url); const u = new URL(J.appUrl());
  for (const [k, v] of link.searchParams) u.searchParams.set(k, v);
  await page.goto(u.href);
}
async function waitAlert(sender, re) {
  const t0 = Date.now();
  while (Date.now() - t0 < 15000) { const a = sender.alerts.find((x) => re.test(x.title)); if (a) return a; await new Promise((r) => setTimeout(r, 200)); }
  throw new Error('no alert ' + re + ' — got: ' + sender.alerts.map((a) => a.title).join(' | ') + ' / requests: ' + JSON.stringify(sender.got.map((g) => [g.body.kind, g.reply])));
}

test('PL1 alert links: a new song suggestion opens Song suggestions on that song; a confirmed rehearsal opens that rehearsal', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const sender = await startPushSender({ origin: server.origin });
  try {
    const pat = await J.phone('PL1-pat', [], null, CTX), sam = await J.phone('PL1-sam', [], null, CTX);
    for (const p of [pat, sam]) {
      await p.ctx.addInitScript((url) => { window.OOT_BAND_PUSH = { url }; }, sender.url);
      await p.page.route('https://www.youtube.com/oembed**', (route) => route.fulfill({ json: { title: 'Harbor Lights (Official Audio)', author_name: 'The Fictionals', thumbnail_url: 'https://i.ytimg.com/vi/HarbLite001/hqdefault.jpg', type: 'video' } }));
      await p.page.route('https://i.ytimg.com/**', (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#333"/></svg>' }));
    }
    await J.startBand(pat, 'Pat', 'pat@example.test', 'Fictional Fridays');
    await J.join(sam, await J.inviteLink(pat.page), 'Sam', 'sam@example.test', 'Fictional Fridays');
    const pp = pat.page, sp = sam.page;

    // 1. Sam suggests a song (pastes a link) → Pat's alert → its link opens that suggestion.
    await J.openTab(sp, 'songs', '#songs-menu-btn');
    await sp.click('#songs-menu-btn');
    await sp.locator('.ss-sugg').click();
    await sp.waitForSelector('#oot-sugg .sg-card');
    if (await sp.locator('#oot-sugg .sg-new').count()) await sp.click('#oot-sugg .sg-new');
    await sp.fill('#oot-sugg .sg-find', 'https://youtu.be/HarbLite001');
    await sp.click('#oot-sugg .sg-find-go');
    await sp.waitForSelector('#oot-sugg .sg-preview');
    await sp.waitForFunction(() => (document.querySelector('#oot-sugg .sg-title') || {}).value, null, { timeout: 10000 });
    if (!(await sp.inputValue('#oot-sugg .sg-artist'))) await sp.fill('#oot-sugg .sg-artist', 'The Fictionals');
    await sp.click('#oot-sugg .sg-save');
    await sp.locator('#oot-sugg .sg-row', { hasText: 'Harbor Lights' }).waitFor();
    const sa = await waitAlert(sender, /suggested a song$/);
    assert.equal(sa.title, 'Fictional Fridays: Sam suggested a song');
    assert.match(sa.message, /^“Harbor Lights” by The Fictionals\nTap to listen and vote\.$/);
    assert.equal(sa.to.length, 1, 'Pat only: never Sam');
    assert.match(sa.url, /open=suggestion/);
    await tapAlert(pp, sa);
    await pp.waitForSelector('#oot-sugg .sg-row.sg-focus', { timeout: 30000 });
    assert.match(flat(await pp.innerText('#oot-sugg .sg-row.sg-focus')), /Harbor Lights/);
    assert.ok(!/open=suggestion/.test(pp.url()), 'the alert\'s link is cleared after it opens');
    // REMINDER-HIGHLIGHT-STAYS: the gold outline marks the card for 2.5 s, then fades out over 1 s.
    const goldA = () => pp.evaluate(() => { const r = document.querySelector('#oot-sugg .sg-row.sg-focus'); if(!r) return 0; const m = getComputedStyle(r).outlineColor.match(/rgba?\(([^)]+)\)/); const v = m ? m[1].split(',').map(Number) : []; return v.length === 4 ? v[3] : (v.length ? 1 : 0); });
    assert.ok(await goldA() > 0.9, 'the opened suggestion starts outlined in gold');
    await pp.waitForTimeout(4000);
    assert.ok(await goldA() < 0.05, 'the gold outline is gone about 4 s after opening');

    // 2. Pat proposes one date; Sam votes yes; Pat confirms → Sam's alert opens that rehearsal.
    await pp.goto(J.appUrl()); await J.homeShows(pp, 'Fictional Fridays');
    const day = new Date(); day.setHours(12, 0, 0, 0); day.setDate(day.getDate() + 5);
    await J.openTab(pp, 'cal', '#calendar-hero');
    await pp.click('#cal-viewbar .cal-more');
    await pp.click('#cal-more-menu [data-k="proposals"]'); await pp.click('#proposals-list .r828-proposal-add-btn');   // CAL-MENU-ONE-ROW: + New proposal tops the list
    await pp.fill('#reh-sheet .reh-field-title', 'Horn sectional');
    const row = pp.locator('#reh-sheet .reh-date-row').first();
    await row.locator('.reh-date').fill(ymd(day));
    await row.locator('.reh-startTime').fill('19:00');
    await row.locator('.reh-endTime').fill('21:00');
    await pp.click('#reh-sheet .reh-save-proposal');
    await waitForToast(pp, (t) => t.text.includes('Proposal posted'));
    const pa = await waitAlert(sender, /proposed a rehearsal$/);
    // Sam opens the proposal from his alert and votes yes.
    await tapAlert(sp, pa);
    await sp.waitForSelector('#reh-sheet[data-status-sheet="1"] [data-reh-action="vote"]', { timeout: 30000 });
    await sp.locator('#reh-sheet .reh-card [data-reh-action="vote"]').click();
    await sp.waitForSelector('#reh-sheet .reh-vote-row');
    await sp.locator('#reh-sheet .reh-vote-row').first().locator('.reh-answer[data-answer="yes"]').click();
    await sp.click('#reh-sheet .reh-save-vote');
    await sp.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card');
    await sp.click('#reh-sheet button[aria-label="Close"]');
    // Pat: Ready to confirm → confirm the date.
    if (await pp.locator('#proposals-list .r828-proposal-close-btn').isVisible().catch(() => false)) await pp.click('#proposals-list .r828-proposal-close-btn');
    await pp.reload(); await J.homeShows(pp, 'Fictional Fridays');
    await J.openTab(pp, 'cal', '#calendar-hero');
    await openProposalsMenu(pp);   // Calendar ⋮ (marked "ready to confirm") → Rehearsal proposals
    await pp.locator('#proposals-list .reh-open-status', { hasText: 'Horn sectional' }).click();
    await pp.waitForSelector('#reh-sheet[data-status-sheet="1"] [data-reh-action="confirm"]');
    await pp.locator('#reh-sheet .reh-card [data-reh-action="confirm"]').click();
    await pp.waitForSelector('#reh-sheet .reh-confirm-option');
    await pp.locator('#reh-sheet .reh-confirm-option').first().click();
    if (await pp.locator('#reh-sheet .reh-confirm-go, #app-confirm-ok').first().isVisible().catch(() => false)) await pp.locator('#reh-sheet .reh-confirm-go, #app-confirm-ok').first().click();
    await waitForToast(pp, (x) => /confirmed|Calendar/i.test(x.text), 15000);
    const ca = await waitAlert(sender, /rehearsal confirmed$/);
    assert.equal(ca.title, 'Fictional Fridays: rehearsal confirmed');
    assert.match(ca.message, /^Horn sectional · .*7:00 PM[\s\S]*It's on the Calendar\.$/);
    assert.match(ca.url, /open=event&band=[^&]+&event=./);
    await tapAlert(sp, ca);
    await sp.waitForFunction(() => { const m = document.getElementById('gig-detail-modal'); return !!m && m.classList.contains('on') && /Horn sectional/.test(m.innerText); }, null, { timeout: 30000 });
    assert.ok(!/open=event/.test(sp.url()), 'the alert\'s link is cleared after it opens');
    for (const p of [pat, sam]) await p.ctx.close();
  } finally { await sender.close(); }
});
