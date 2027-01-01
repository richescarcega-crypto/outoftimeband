// Browser stories CK1 and CK2: answering the app's question box with a keyboard (CONFIRM-ENTER-ON-CANCEL, Jan 1).
//   CK1 Nudge on a song suggestion: Enter sends one nudge, and pressing it again sends no second one; a held Enter answers
//       nothing; after Cancel, Enter does nothing; two questions at once: the first gets No, and only the second is left (a Yes
//       already given stays Yes); Space doesn't press Nudge behind a question; back to Home with a question up, Enter does nothing.
//   CK2 a gig moved to a day someone can't play: Enter is the safe answer (not saved); Tab to Save anyway and Enter saves it.
//
// Shortcuts a customer can't take (named, per CLAUDE.md): `?accounts=1` and the emulator test build; the invitation link is
// handed from phone to phone by the test; YouTube is blocked, so the song comes from a pasted link; the saved nudges
// and gigs are counted in the emulator; in CK1 the keyboard is put on Nudge, and once on the box's main button, by code; the
// two questions at once, the question over Nudge and going back to Home are made through page.evaluate. Chromium only: Firefox's
// Space (pressed on the way up) is not run.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Fridays Practice';
const CTX = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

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
const fresh = async () => { await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers(); pageErrors.length = 0; };
const inBand = async (kind) => { const id = Object.keys(await listDocs(testEnv, 'bands'))[0]; return Object.values(await listDocs(testEnv, `bands/${id}/${kind}`)); };
const box = (p) => p.locator('#app-confirm');
const shut = (p) => box(p).waitFor({ state: 'hidden' });
const focused = (p) => p.evaluate(() => document.activeElement.id || document.activeElement.className);

test('CK1 Nudge with a keyboard: Enter, Enter is one nudge; a held Enter answers nothing; two questions at once: the first gets No', { timeout: 300000 }, async () => {
  await fresh();
  const rich = await J.phone('CK1-rich', [], null, CTX), dana = await J.phone('CK1-dana', [], null, CTX), p = rich.page;
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  await J.join(dana, await J.inviteLink(p), 'Dana', 'dana@example.test', BAND);
  await J.closeOverlays(p); await J.openTab(p, 'songs', '#songs-menu-btn'); await p.click('#songs-menu-btn'); await p.locator('.ss-sugg').click();
  await p.waitForSelector('#oot-sugg .sg-card'); if (await p.locator('#oot-sugg .sg-new').count()) await p.click('#oot-sugg .sg-new');
  await p.fill('#oot-sugg .sg-find', 'https://youtu.be/HarborSt001'); await p.click('#oot-sugg .sg-find-go'); await p.waitForSelector('#oot-sugg .sg-preview');
  await p.fill('#oot-sugg .sg-title', 'Harbor Lights'); await p.fill('#oot-sugg .sg-artist', 'The Fictional Four'); await p.click('#oot-sugg .sg-save');
  const nudge = p.locator('#oot-sugg .sg-row', { hasText: 'Harbor Lights' }).locator('.sg-nudge'); await nudge.waitFor();
  const sent = async () => (await inBand('reminders')).filter((r) => r.mode === 'manual').length;
  const hold = async (n) => { for (let i = 0; i < n; i++) { await p.keyboard.down('Enter'); await p.waitForTimeout(40); } };
  const before = await sent();

  // Held: it opens the question and answers nothing, on Nudge or on the box's own button.
  await nudge.focus(); await hold(20); await box(p).waitFor();
  await p.focus('#app-confirm-ok'); await hold(10); await p.keyboard.up('Enter'); await p.waitForTimeout(400);
  assert.equal(await box(p).isVisible(), true, 'the question still waits'); assert.equal(await sent(), before, 'nothing sent');
  await p.click('#app-confirm-cancel'); await shut(p);
  await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
  assert.equal(await sent(), before, 'Cancel, then Enter: nothing sent'); assert.equal(await box(p).isVisible(), false, 'no second question');

  // Two questions at once (SHORTCUT: asked by code).
  assert.deepEqual(await p.evaluate(async () => { window.__second = null; const a = appConfirm({ title: 'First?' }); appConfirm({ title: 'Second?' }).then((x) => { window.__second = x; }); return [await a, document.getElementById('app-confirm-title').textContent]; }), [false, 'Second?']);
  await p.waitForTimeout(400); assert.equal(await box(p).isVisible(), true, 'the second one stays'); await p.keyboard.press('Enter'); await shut(p);
  assert.equal(await p.evaluate(() => window.__second), true);
  assert.deepEqual(await p.evaluate(async () => { appConfirm({ title: 'Keep what you typed?', stay: true }); return [await appConfirm({ title: 'Another?' }), document.getElementById('app-confirm-title').textContent]; }), [false, 'Keep what you typed?'], 'typed words hang on the first: it stays');
  await p.click('#app-confirm-cancel'); await shut(p);

  // Yes, and another question at once: the first still gets its Yes.
  assert.deepEqual(await p.evaluate(async () => { const a = appConfirm({ title: 'First?' }); document.getElementById('app-confirm-ok').click(); appConfirm({ title: 'Second?' }); return [await a, document.getElementById('app-confirm-title').textContent]; }), [true, 'Second?']);
  // Space with the keyboard still on Nudge, behind the question.
  await nudge.focus(); assert.match(await focused(p), /sg-nudge/); await p.keyboard.press('Space'); await p.waitForTimeout(400);
  assert.equal(await box(p).isVisible(), true); assert.equal(await p.innerText('#app-confirm-title'), 'Second?', 'Nudge was not pressed'); await p.click('#app-confirm-cancel'); await shut(p);

  // Tap Nudge, Enter, Enter: one nudge.
  await nudge.click(); await box(p).waitFor(); assert.match(await p.innerText('#app-confirm-title'), /^Nudge 1 bandmate\?$/);
  await p.keyboard.press('Enter'); await p.waitForTimeout(300); await p.keyboard.press('Enter');
  await waitForToast(p, (t) => /^Nudged 1 bandmate\.$/.test(t.text)); await p.waitForTimeout(1500);
  assert.equal(await sent(), before + 1, 'one nudge'); assert.equal(await box(p).isVisible(), false);

  // Back to Home with a question up: Enter answers nothing, and the box no longer holds the key.
  await p.evaluate(() => { window.__third = 'waiting'; appConfirm({ title: 'Third?' }).then((x) => { window.__third = x; }); _resetTransientUIForHomeDefault('test'); document.activeElement.blur(); window.addEventListener('keydown', (e) => { window.__held = e.defaultPrevented; }); });
  assert.equal(await box(p).isVisible(), false); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  assert.deepEqual(await p.evaluate(() => [window.__third, window.__held]), ['waiting', false]);
  assert.deepEqual(pageErrors, []);
  await rich.ctx.close(); await dana.ctx.close();
});

test('CK2 a gig moved to a day someone can’t play: Enter does not save; Tab to Save anyway and Enter saves it', { timeout: 300000 }, async () => {
  await fresh();
  const rich = await J.phone('CK2-rich', [], null, CTX), p = rich.page;
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  const day = async (n) => {
    await J.closeOverlays(p); await J.openTab(p, 'cal', '#sc-cal .dc'); await J.toMonth(p, 2);
    await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + n + '$') }) }).first().click(); await p.waitForSelector('#evm.on');
  };
  // Rich can't play the 12th; he starts a gig on the 13th and changes its date to the 12th.
  await day(12); await p.click('#evm button[data-type="blackout"]'); await p.locator('#gig-detail-modal button', { hasText: 'Mark unavailable' }).last().click();
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'));
  await day(13); await p.click('#evm button[data-type="gig"]'); await p.waitForSelector('#gd-name');
  await p.fill('#gd-name', 'Harbor Night'); await p.fill('#gd-venue', 'The Fictional Pier');
  const date = (await p.inputValue('#gd-date')).replace(/13$/, '12'); await p.fill('#gd-date', date);
  const gigs = async () => (await inBand('events')).filter((e) => e.title === 'Harbor Night' || e.name === 'Harbor Night');
  const save = async () => { await p.click('#gig-detail-modal #gd-body button.sb'); await box(p).waitFor(); assert.equal((await p.innerText('#app-confirm-ok')).trim(), 'Save anyway'); };

  await save(); await p.keyboard.press('Enter'); await waitForToast(p, (t) => t.text === 'Gig not saved'); assert.equal((await gigs()).length, 0, 'Enter is the safe answer');
  await p.waitForTimeout(400); assert.equal(await box(p).isVisible(), false, 'Save behind the box was not pressed again');

  await save(); await p.click('#app-confirm-message'); await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); assert.equal(await focused(p), 'app-confirm-ok');
  await p.keyboard.press('Enter'); await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  for (let i = 0; i < 20 && !(await gigs()).length; i++) await p.waitForTimeout(250);
  assert.deepEqual((await gigs()).map((g) => g.date), [date], 'saved on the 12th');
  assert.deepEqual(pageErrors, []);
  await rich.ctx.close();
});
