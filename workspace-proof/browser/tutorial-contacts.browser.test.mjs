// Browser story TUT-CON: the lesson "Band contacts", on two phones, in template 2, paced by tutorial-paced.mjs
// (TUT-RECUT lesson 7, Dec 12; split from "Gig pay and band contacts" on Dec 12). Harbor Street Band has its five
// people, its logo and band photo (off camera).
// Pat: Home (the question) → Mates → Contact list → Add contact → name, role, venue, phone, email, prefers a text → Add contact.
// Sam: Home → Mates → Contact list → the contact, with its call / text / email buttons (the preferred one first).
// Ends "Next: Start or join a second band, and switch between them."
//
// It also proves CONTACT-SELF: the person who added a contact isn't told about it (bandmates are).
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after; the band's logo and Home photo are handed to the app's pickers (setInputFiles), off camera;
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - "Prefers" is picked with selectOption (a phone shows its own list for the menu);
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat } from './tutorial-kit.mjs';
import { paced } from './tutorial-paced.mjs';
import { band as harbor, homeHasArt, keepCut, held, toastTap } from './tutorial-recut.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('contacts', { v2: true });
const BAND = 'Harbor Street Band';
const VENUE = 'Pier Street Hall';
const CONTACT = 'Marco Ruiz';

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

test('TUT-CON Band contacts: Pat adds the sound engineer with phone, email and "prefers a text"; Sam has him, with call, text and email', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const pat = await J.phone('TUTCON-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTCON-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await harbor(J, pat, ['sam', 'ed', 'jo', 'dana'], { sam });
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await J.openTab(sp, 'home', '#home-menu-btn');
  await J.openTab(p, 'home', '#home-menu-btn');
  await homeHasArt(p); await homeHasArt(sp);
  if (RECORD) await p.waitForTimeout(6500);   // off camera: the toasts from setting up have finished

  // ── Pat adds a contact. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'hook');   // rules 10 and 18: on Home, the question names the button, ringed before the tap
  await P.tap(pat, '#tb-band', 'Mates');
  await p.waitForSelector('#contacts-pill', { state: 'visible' });
  R.say(pat, 'list');
  assert.equal(flat(await p.innerText('#contacts-pill .oot-expand-pill-title')), 'Contact list');
  await P.quick(pat, p.locator('#contacts-pill'));
  await p.waitForSelector('#contacts-add-btn button', { state: 'visible' });
  R.say(pat, 'add');
  await P.tap(pat, '#contacts-add-btn button', 'Add contact');
  await p.waitForSelector('#contact-modal.on #ct-name');
  R.say(pat, 'fill');
  await R.type(pat, '#ct-name', CONTACT);
  await held(R, pat, '#ct-name');   // the finished entry, ringed
  await R.type(pat, '#ct-role', 'Sound engineer');
  await held(R, pat, '#ct-role');   // the finished entry, ringed
  await R.type(pat, '#ct-org', VENUE);
  await held(R, pat, '#ct-org');   // the finished entry, ringed
  await R.type(pat, '#ct-ph', '555-0142');
  await held(R, pat, '#ct-ph');   // the finished entry, ringed
  await p.locator('#ct-em').click();
  await R.type(pat, '#ct-em', 'marco@example.test');
  await held(R, pat, '#ct-em');   // the finished entry, ringed
  await P.settle(pat);
  R.say(pat, 'pref');
  await P.pick(pat, p.locator('#ct-pref'), 'text');
  await held(R, pat, p.locator('#ct-pref'));
  R.say(pat, 'save');   // Rich: before saving, ring what's about to be added and hold it
  await held(R, pat, p.locator('#contact-save-btn').locator('xpath=ancestor::*[.//*[@id="ct-em"]][1]'));
  // The green note ("Marco added to band contacts.") is said while it's up, ringed (TOAST-HELD).
  await toastTap(R, P, pat, '#contact-save-btn', 'Add contact', 'added', /^Marco added to band contacts\.$/);
  await p.waitForFunction((n) => document.getElementById('contacts-list').innerText.includes(n), CONTACT, { timeout: 15000 });
  // CONTACT-SELF: Pat isn't told about the contact Pat just added (Sam is).
  assert.equal(await p.locator('#app-banner:visible', { hasText: 'New contact added' }).count(), 0);
  R.seg.end(g, pat);

  // ── Sam has it. ──
  if (RECORD) await sp.waitForTimeout(800);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'sam');
  await P.quick(sam, sp.locator('#tb-band'));
  await sp.waitForSelector('#contacts-pill', { state: 'visible' });
  R.say(sam, 'sam2');
  await P.quick(sam, sp.locator('#contacts-pill'));
  const row = sp.locator('#contacts-list [data-contact-id]', { hasText: CONTACT }).first();
  await row.waitFor({ state: 'visible', timeout: 15000 });
  R.say(sam, 'open');
  await P.quick(sam, row.locator('[data-cid2] .ct-id'));
  await sp.waitForFunction(() => /Prefers: a text/.test(document.getElementById('contacts-list').innerText), null, { timeout: 10000 });
  const card = flat(await row.innerText());
  assert.match(card, new RegExp('Sound engineer · ' + VENUE));
  assert.match(card, /555-0142/);
  assert.match(card, /marco@example\.test/);
  // Call, text and email, the preferred way (a text) first.
  assert.deepEqual(await row.locator('.ct-act').evaluateAll((a) => a.map((x) => x.className.replace(/\s+/g, ' ').trim())), ['ct-act ct-act-text is-pref', 'ct-act ct-act-call', 'ct-act ct-act-email']);
  R.say(sam, 'reach');
  // The row in screen order: Marco prefers text, so Text comes first, then Call and Email (Rich, Dec 13).
  const acts = row.locator('.ct-act');
  const order = await acts.evaluateAll((as) => as.filter((a) => a.offsetParent).map((a) => [a.className, a.getBoundingClientRect().x]));
  assert.deepEqual(order.map(([c]) => ['text', 'call', 'email'].find((k) => c.includes('ct-act-' + k))), ['text', 'call', 'email'], 'Text, Call, Email on screen');
  assert.ok(order.every(([, x], i) => i === 0 || x > order[i - 1][1]), 'left to right');
  assert.match(order[0][0], /is-pref/, 'Text is the preferred one');
  await R.showEach(sam, [row.locator('.ct-act-text'), row.locator('.ct-act-call'), row.locator('.ct-act-email')]);   // rule 16: call, text, email, then the preferred one
  await P.settle(sam);
  R.say(sam, 'more');
  await P.show(sam, row);
  await P.settle(sam);
  R.say(sam, 'next');
  await P.settle(sam);
  await P.hold(sam, 1500);
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-CON taps]', JSON.stringify(P.taps()));

  assert.deepEqual(Object.values(await listDocs(testEnv, `bands/${B}/contacts`)).map((c) => [c.name, c.role, c.org, c.ph, c.em, c.pref]), [[CONTACT, 'Sound engineer', VENUE, '555-0142', 'marco@example.test', 'text']]);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-CON cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs)));
});
