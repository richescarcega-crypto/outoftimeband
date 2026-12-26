// FIND-RETURN (the bandleader, Dec 26, on his phone): "When I go into the Home menu and tap in the search bar and put in
// 'flyer', it brings up a screen that says like 'take me here', 'show me this', and then there's a lesson at the bottom.
// I'm tapping on the top items like 'take me there' and it started a video, but when I close that video it took me back
// to the Home screen instead of back to what I was looking at (the flyer info options) ... When I close that box it
// should take me back to where I started, the previous screen, so that I can look at the next item and explore."
//
// The rule: anything opened from a Find anything result (a lesson video, a ☝ walkthrough, the sheet or tab Take me
// there opened) comes back to the SAME results when the person closes it with ×, Cancel, the phone's Back or Escape:
// the words still typed, the list where it was, the keyboard down. Finishing a job there (a Save) does not bounce them
// back. Find was reached through Home ⋮, so closing Find brings Home ⋮ back.
//
// Kit leads Copper Lane (a fictional band) and adds next month's gig and a rehearsal through the Calendar; Rue plays
// bass and joins with Kit's invite link on her own phone. Both phones are 390 × 844 with touch.
//   FR1 Kit, "flyer": the lesson at the bottom (scrolled to), Show me how (closed with Back), Take me there to the gig
//       (then its Flyer, closed, then the gig closed), Take me there to Shared items, a video closed with Escape; each
//       time Find is back with "flyer", once only, nothing else left on screen. Find's × then brings Home ⋮ back.
//   FR2 Kit, "gig offer", "setlist", "pay", "rehearsal": every result type in turn, closing each one: a sheet
//       (×, Cancel, Back), a tab with only a hint (Back), a ☝ walkthrough (✕ Exit), a video. Results are never listed
//       twice. "band name" → Save: the job is done, so Find stays closed.
//   FR3 Rue (a musician), the same five words: what she can open comes back to Find the same way.
// Shortcuts a musician can't take (named, per CLAUDE.md): emulator accounts and the test build (`?accounts=1`); the
// phone is Playwright's 390 × 844 touch emulation; the phone's Back is page.goBack() (the history step Android's Back
// takes); Escape is a keyboard press. Read-only page.evaluate calls read the Find list's scroll position, whether a video
// is playing and where focus is. Nothing is seeded: the band, the gig, the rehearsal and Rue's join go through the app.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, openHomeMenu, menuCameBack } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_FINDRETURN_SHOTS || '';   // pictures for the bandleader (optional)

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

async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}

/** Home ⋮ → Find anything, as a person taps it, then the words typed. */
async function openFind(page, q) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await openHomeMenu(page);
  await page.click('#home-action-sheet .oot-find-entry');
  await page.waitForSelector('#oot-find #fnd-input');
  await page.fill('#oot-find #fnd-input', q);
  await page.waitForTimeout(120);
}
/** Type new words into the Find that is showing (the person carries on searching from the results). */
async function search(page, q) {
  await page.fill('#oot-find #fnd-input', q);
  await page.waitForTimeout(120);
}
const card = (page, name) => page.locator('#oot-find .fnd-res:not(.fnd-lo)', { has: page.locator('.fnd-name', { hasText: new RegExp('^' + name.replace(/[()?+.]/g, '\\$&') + '$') }) });
/** Show every result (the person taps "Show N more"). */
async function showAll(page) {
  for (let i = 0; i < 4 && await page.locator('#oot-find .fnd-more').count(); i++) await page.locator('#oot-find .fnd-more').first().click();
}
/** Scroll the list (a finger swipe) until the element is in view. */
async function swipeTo(page, loc) {
  for (let i = 0; i < 30; i++) {
    const box = await loc.boundingBox();
    if (box && box.y > 140 && box.y + box.height < 800) return;
    await page.mouse.move(195, 500);
    await page.mouse.wheel(0, box && box.y < 140 ? -250 : 250);
    await page.waitForTimeout(120);
  }
}
const findScroll = (page) => page.$eval('#oot-find .fnd-card', (c) => c.scrollTop);

/** Find came back: the same words, once, on top of nothing else, the list where it was and the keyboard down. */
async function backOnFind(page, q, why, scroll) {
  await page.waitForSelector('#oot-find[data-oot-returned] #fnd-input', { timeout: 5000 }).catch(() => {});
  const st = await page.evaluate(() => ({
    finds: document.querySelectorAll('#oot-find').length,
    returned: !!document.querySelector('#oot-find[data-oot-returned]'),
    q: (document.querySelector('#oot-find #fnd-input') || {}).value,
    help: !!document.getElementById('oot-help'),
    guide: !!document.getElementById('oot-guide'),
    menus: Array.from(document.querySelectorAll('.oot-action-backdrop')).filter((b) => b.getClientRects().length && getComputedStyle(b).opacity !== '0').length,
    typing: !!(document.activeElement && document.activeElement.id === 'fnd-input'),
    results: document.querySelectorAll('#oot-find .fnd-body button').length,
    scroll: (document.querySelector('#oot-find .fnd-card') || {}).scrollTop
  }));
  assert.ok(st.returned, why + ': Find anything came back');
  assert.equal(st.finds, 1, why + ': one Find, not two');
  assert.equal(st.q, q, why + ': the words are still typed');
  assert.ok(st.results > 0, why + ': the results are listed');
  assert.ok(!st.help && !st.guide && st.menus === 0, why + ': nothing left over it or under it: ' + JSON.stringify(st));
  assert.ok(!st.typing, why + ': the keyboard stays down (the person is reading the results)');
  if (scroll != null) assert.ok(Math.abs(st.scroll - scroll) <= 12, why + ': the list is where it was (' + st.scroll + ' vs ' + scroll + ')');
}
/** The same feature or lesson is never listed twice. */
async function noDuplicates(page, q) {
  const r = await page.evaluate(() => ({
    f: Array.from(document.querySelectorAll('#oot-find .fnd-res .fnd-name')).map((e) => e.textContent),
    l: Array.from(document.querySelectorAll('#oot-find .fnd-lesson b')).map((e) => e.textContent)
  }));
  for (const list of [r.f, r.l]) assert.equal(new Set(list).size, list.length, '"' + q + '" lists something twice: ' + list.join(' | '));
}

/** A video lesson playing in Help (opened from Find). */
async function videoPlaying(page) {
  await page.waitForSelector('#oot-help .hlp-player:not([hidden]) video', { timeout: 8000 });
  assert.equal(await page.getAttribute('#oot-help .hlp-close', 'aria-label'), 'Close video', 'the × says it closes the video');
}
/** Close a Help video with its ×. */
async function closeVideo(page) {
  await page.click('#oot-help .hlp-close');
  await page.waitForSelector('#oot-help', { state: 'detached', timeout: 5000 });
}

let kit, rue;
const F = { months: 1, gig: 12, reh: 5 };   // next month: the 12th a gig, the 5th a rehearsal

test('FR1 the leader\'s "flyer" walk: video, Show me how, Take me there and Escape all come back to the same results', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  kit = await J.phone('FR-kit', [], null, PHONE);
  await J.startBand(kit, 'Kit Lane', 'kit@copperlane.example.test', 'Copper Lane');
  await J.addGig(kit.page, { months: F.months, day: F.gig, name: 'Dockside Friday', venue: 'The Copper Kettle', loadin: '6', settime: '8' });
  await J.addRehearsal(kit.page, { months: F.months, day: F.reh, title: 'Rehearsal', loc: 'Kit\'s garage' });
  const p = kit.page;

  await openFind(p, 'flyer');
  await noDuplicates(p, 'flyer');
  await shot(p, 'find-flyer');

  // The flyer lesson is offered once, as the card's Show me how (it used to be listed again under Lessons).
  assert.equal(await p.locator('#oot-find .fnd-lesson', { hasText: 'Make and share a gig flyer' }).count(), 0, 'the flyer lesson is not listed twice');
  // Show me how: the video, closed with × → the same results (it used to go to Help's list, then Home).
  await card(p, 'Make a gig flyer').locator('.fnd-how').click();
  await videoPlaying(p);
  await shot(p, 'flyer-video');
  await closeVideo(p);
  await backOnFind(p, 'flyer', 'lesson video ×', 0);
  await shot(p, 'flyer-video-closed');

  // Show me how on the feature card, closed with the phone's Back.
  await card(p, 'Make a gig flyer').locator('.fnd-how').click();
  await videoPlaying(p);
  await p.goBack({ waitUntil: 'commit' }).catch(() => {});
  await p.waitForSelector('#oot-help', { state: 'detached', timeout: 5000 });
  await backOnFind(p, 'flyer', 'Show me how, Back');

  // Take me there: the gig's details with "Tap Flyer on the gig". The flyer opened from there and closed leaves the gig
  // showing; closing the gig is the step back to Find (and the hint goes with it).
  await card(p, 'Make a gig flyer').locator('.fnd-go').click();
  await p.waitForSelector('#gig-detail-modal.on #r366-gig-flyer');
  await waitForToast(p, (t) => t.text === 'Tap Flyer on the gig.');
  await p.click('#r366-gig-flyer');
  await p.waitForSelector('#oot-flyer .fly-close');
  await p.click('#oot-flyer .fly-close');
  if (await p.locator('#app-confirm-ok', { hasText: 'DISCARD CHANGES' }).isVisible().catch(() => false)) await p.click('#app-confirm-ok');
  await p.waitForSelector('#oot-flyer', { state: 'detached' });
  assert.ok(await p.isVisible('#gig-detail-modal.on'), 'the gig is still open under the flyer');
  assert.equal(await p.locator('#oot-find').count(), 0, 'Find waits for the gig to close');
  await p.click('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]');
  await backOnFind(p, 'flyer', 'Take me there → gig → Flyer → ×, ×');
  await p.waitForFunction(() => { const t = document.getElementById('app-toast'); return !t || t.style.display === 'none' || t.style.opacity === '0' || t.textContent.trim() !== 'Tap Flyer on the gig.'; }, null, { timeout: 2000 })
    .catch(() => assert.fail('the gig\'s hint went with the gig'));

  // Take me there: Shared items in Chat (a ⋮ item Find taps for her). Its × → Find, on Home where Find was opened.
  await card(p, 'Shared items in chat').locator('.fnd-go').click();
  await p.waitForSelector('#oot-chat-shared .cs-close');
  await p.click('#oot-chat-shared .cs-close');
  await backOnFind(p, 'flyer', 'Take me there → Shared items ×');
  assert.ok(await p.locator('#sc-home.on').count(), 'on Home, where Find was opened');

  // A video closed with Escape (a keyboard).
  await card(p, 'Make a gig flyer').locator('.fnd-how').click();
  await videoPlaying(p);
  await p.keyboard.press('Escape');
  await p.waitForSelector('#oot-help', { state: 'detached', timeout: 5000 });
  await backOnFind(p, 'flyer', 'lesson video, Escape');

  // Find's own × → Home ⋮, where it was opened from.
  await p.click('#oot-find .fnd-close');
  await menuCameBack(p);
});

test('FR2 the leader tries every result for "gig offer", "setlist", "pay" and "rehearsal"; a Save stays put', { timeout: 420000 }, async () => {
  const p = kit.page;

  // "gig offer": two sheets (Gig offers, and its + New gig offer), the video.
  await openFind(p, 'gig offer');
  await noDuplicates(p, 'gig offer');
  for (const name of ['Ask the band about a gig offer', 'Gig offers: who\'s in, open offers and history']) {
    await card(p, name).locator('.fnd-go').click();
    await p.waitForSelector('#reh-sheet .oot-close', { state: 'visible' });
    await p.click('#reh-sheet .oot-close');
    await backOnFind(p, 'gig offer', name + ' ×');
  }
  await card(p, 'Ask the band about a gig offer').locator('.fnd-how').click();
  await videoPlaying(p);
  await closeVideo(p);
  await backOnFind(p, 'gig offer', 'gig offer video ×');

  // "setlist" (no setlist yet): Add a setlist → its sheet → Cancel; Publish → only a hint on Setlists → Back.
  await search(p, 'setlist');
  await noDuplicates(p, 'setlist');
  await card(p, 'Add a setlist').locator('.fnd-go').click();
  await p.waitForSelector('#r636-setlist-create-backdrop .oot-x', { state: 'visible' });
  await p.click('#r636-setlist-create-backdrop .oot-x');
  await backOnFind(p, 'setlist', 'Add a setlist ×');
  await card(p, 'Publish the setlist for the gig').locator('.fnd-go').click();
  await waitForToast(p, (t) => /^No setlists yet\. Add one first/.test(t.text));
  await p.waitForSelector('#sc-sets.on');
  assert.equal(await p.locator('#oot-find').count(), 0, 'Setlists, with the hint');
  await p.goBack({ waitUntil: 'commit' }).catch(() => {});
  await backOnFind(p, 'setlist', 'a hint on Setlists, Back');
  assert.ok(await p.locator('#sc-home.on').count(), 'back on Home, where Find was opened');
  // The lessons at the bottom of a long list: the list is where it was.
  await showAll(p);
  const sl = p.locator('#oot-find .fnd-lesson').last();
  await swipeTo(p, sl);
  const at = await findScroll(p);
  assert.ok(at > 200, 'scrolled down the list (' + at + ')');
  await sl.click();
  await videoPlaying(p);
  await closeVideo(p);
  await backOnFind(p, 'setlist', 'setlist lesson ×', at);

  // "pay": Pay log (a ⋮ item) ×; Who sees the band's money → ☝ walkthrough → ✕ Exit.
  await search(p, 'pay');
  await noDuplicates(p, 'pay');
  await card(p, 'Pay log: every payout').locator('.fnd-go').click();
  await p.waitForSelector('#oot-pay-log .ps-close', { state: 'visible' });
  await p.click('#oot-pay-log .ps-close');
  await backOnFind(p, 'pay', 'Pay log ×');
  await showAll(p);
  await swipeTo(p, card(p, 'Who sees the band\u2019s money'));
  await card(p, 'Who sees the band\u2019s money').locator('.fnd-how[data-guide]').click();
  await p.waitForSelector('#oot-guide .gd-x', { state: 'visible' });
  assert.equal(await p.locator('#oot-find').count(), 0, 'the walkthrough runs on the app itself');
  await p.click('#oot-guide .gd-x');
  await p.waitForSelector('#oot-guide', { state: 'detached' });
  // A walkthrough can leave its screen open: closing that is the step back to Find.
  for (let i = 0; i < 3 && !(await p.locator('#oot-find').count()); i++) {
    const x = p.locator('#oot-pay-log .ps-close:visible, #oot-pay-open .ps-close:visible, .oot-action-backdrop .songs-sheet-x:visible');
    if (await x.count()) await x.first().click(); else await p.waitForTimeout(400);
  }
  await backOnFind(p, 'pay', 'walkthrough ✕ Exit');

  // "rehearsal": Find a rehearsal date (Rehearsal proposals → + New proposal) ×; a rehearsal under In your band ×.
  await search(p, 'rehearsal');
  await noDuplicates(p, 'rehearsal');
  await card(p, 'Rehearsal proposals and votes').locator('.fnd-go').click();
  await p.waitForSelector('#proposals-list .r828-proposal-close-btn', { state: 'visible' });
  await p.click('#proposals-list .r828-proposal-close-btn');
  await backOnFind(p, 'rehearsal', 'Rehearsal proposals ×');
  await p.locator('#oot-find .fnd-event', { hasText: 'Rehearsal' }).first().click();
  await p.waitForFunction(() => { const L = OOT_BACK.layers(); return L.length && L[L.length - 1].id !== 'oot-find'; }, null, { timeout: 6000 });
  await p.goBack({ waitUntil: 'commit' }).catch(() => {});
  await backOnFind(p, 'rehearsal', 'a rehearsal from In your band, Back');

  // Cancel is a step back: Band name → Cancel → Find.
  await search(p, 'band name');
  await card(p, 'Change the band\u2019s name').locator('.fnd-go').click();
  await p.waitForSelector('#app-prompt-input', { state: 'visible' });
  await p.click('#app-prompt-cancel');
  await backOnFind(p, 'band name', 'Band name, Cancel');
  // A job finished is not a step back: Band name → OK saves it, and Find stays closed.
  await card(p, 'Change the band\u2019s name').locator('.fnd-go').click();
  await p.waitForSelector('#app-prompt-input', { state: 'visible' });
  await p.fill('#app-prompt-input', 'Copper Lane Band');
  await p.click('#app-prompt-ok');
  await waitForToast(p, (t) => /Copper Lane Band/.test(t.text));
  await p.waitForTimeout(1500);
  assert.equal(await p.locator('#oot-find').count(), 0, 'after a Save, Find does not come back');
});

test('FR3 a musician\'s walk: what she opens from Find comes back to the same results', { timeout: 420000 }, async () => {
  rue = await J.phone('FR-rue', [], null, PHONE);
  await J.join(rue, await J.inviteLink(kit.page), 'Rue Park', 'rue@copperlane.example.test', 'Copper Lane Band');
  const p = rue.page;
  await p.waitForFunction(() => (window.events || []).some((e) => e.title === 'Dockside Friday'), null, { timeout: 15000 });

  await openFind(p, 'flyer');
  await noDuplicates(p, 'flyer');
  await card(p, 'Make a gig flyer').locator('.fnd-how').click();
  await videoPlaying(p);
  await closeVideo(p);
  await backOnFind(p, 'flyer', 'musician: flyer video ×');
  await card(p, 'Make a gig flyer').locator('.fnd-go').click();
  await p.waitForSelector('#gig-detail-modal.on');
  await p.goBack({ waitUntil: 'commit' }).catch(() => {});
  await backOnFind(p, 'flyer', 'musician: the gig, Back');

  await search(p, 'gig offer');
  await noDuplicates(p, 'gig offer');
  await card(p, 'Gig offers: who\'s in, open offers and history').locator('.fnd-go').click();
  await p.waitForSelector('#reh-sheet .oot-close', { state: 'visible' });
  await p.click('#reh-sheet .oot-close');
  await backOnFind(p, 'gig offer', 'musician: Gig offers ×');

  await search(p, 'setlist');
  await noDuplicates(p, 'setlist');
  // No setlist yet: Stage mode lands on Setlists with a plain note (not "Which setlist?"); Back → Find.
  await card(p, 'Stage mode').locator('.fnd-go').click();
  await waitForToast(p, (t) => t.text === 'No setlists yet. They show here once the band adds one.');
  await p.waitForSelector('#sc-sets.on');
  await p.goBack({ waitUntil: 'commit' }).catch(() => {});
  await backOnFind(p, 'setlist', 'musician: Stage mode with no setlist, Back');

  await search(p, 'pay');
  await noDuplicates(p, 'pay');
  await card(p, 'How to pay me (Venmo, Zelle…)').locator('.fnd-go').click();
  await p.waitForFunction(() => { const L = OOT_BACK.layers(); return L.length && L[L.length - 1].id !== 'oot-find'; }, null, { timeout: 6000 });
  await p.goBack({ waitUntil: 'commit' }).catch(() => {});
  await backOnFind(p, 'pay', 'musician: How to pay me, Back');

  await search(p, 'rehearsal');
  await noDuplicates(p, 'rehearsal');
  await p.locator('#oot-find .fnd-lesson:not([data-guide]), #oot-find .fnd-how:not([data-guide])').first().click();
  await videoPlaying(p);
  await p.keyboard.press('Escape');
  await backOnFind(p, 'rehearsal', 'musician: rehearsal video, Escape');
  await p.click('#oot-find .fnd-close');
  await menuCameBack(p);
});
