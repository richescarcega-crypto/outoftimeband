// Browser story TUT-CON: the lesson "Band contacts", on two phones (split from "Gig pay and band contacts", Dec 12).
// Pat: Mates → Contact list → + Add contact → name, role, venue, phone, email, prefers a text → Add contact.
// Sam: Mates → Contact list → the contact, with its call / text / email buttons (the preferred one first).
//
// It also proves CONTACT-SELF: the person who added a contact isn't told about it (bandmates are).
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/contacts/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation link is handed from Pat's phone to Sam's by the test (a person would text it), off camera;
//   - the band's logo and Home photo are set off camera through the app's own pickers (bandArt);
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - "Prefers" is picked with selectOption (a phone shows its own list for the menu);
//   - footage only: tap rings, the gold outline and the name labels (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, bandArt, FOOTAGE, cut, flat, setInstruments } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('contacts');
const BAND = 'Harbor Street Band';
const VENUE = 'Pier Street Hall';
const CONTACT = 'Dana Reyes (fictional)';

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

test('TUT-CON Band contacts: Pat adds the sound engineer with phone, email and "prefers a text"; Sam has her, with call, text and email', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  // Off camera: Pat's band and Sam's invitation, through the app's own screens.
  const pat = await J.phone('TUTCON-pat', [], RECORD ? FOOTAGE : null, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await bandArt(J, p);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const sam = await J.phone('TUTCON-sam', [], RECORD ? FOOTAGE : null, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam@example.test', BAND);
  await setInstruments(J, p, ['Pat Rivera', 'Sam Okafor']);   // off camera: Mates ⋮ → Edit name & instrument
  await J.openTab(sp, 'home', '#home-menu-btn');
  await J.closeOverlays(p);
  await J.openTab(p, 'home', '#home-menu-btn');
  if (RECORD) await p.waitForTimeout(6500);   // off camera: the welcome toast from starting the band has finished

  // ── Pat adds a contact. ──
  let g = R.seg.start(pat, 'pat');
  R.say(pat, 'mates');
  await R.quick(pat, p.locator('#tb-band'));
  await p.waitForSelector('#contacts-pill', { state: 'visible' });
  await R.settle();
  R.say(pat, 'list');
  assert.equal(flat(await p.innerText('#contacts-pill .oot-expand-pill-title')), 'Contact list');
  await R.quick(pat, p.locator('#contacts-pill'));
  await p.waitForSelector('#contacts-add-btn button', { state: 'visible' });
  await R.settle();
  R.say(pat, 'add');
  await R.tap(pat, '#contacts-add-btn button', 'Add contact');
  await p.waitForSelector('#contact-modal.on #ct-name');
  await R.settle();
  R.say(pat, 'fill');
  await R.type(pat, '#ct-name', CONTACT);
  await R.type(pat, '#ct-role', 'Sound engineer');
  await R.type(pat, '#ct-org', VENUE);
  await R.type(pat, '#ct-ph', '555-0142');
  await p.locator('#ct-em').click();
  await R.type(pat, '#ct-em', 'dana@example.test');
  await R.settle();
  R.say(pat, 'pref');
  await R.show(pat, p.locator('#ct-pref'), 0.5);
  await p.selectOption('#ct-pref', 'text');
  await R.settle();
  R.say(pat, 'save');
  await R.tap(pat, '#contact-save-btn', 'Add contact');
  await p.waitForFunction((n) => document.getElementById('contacts-list').innerText.includes(n), CONTACT, { timeout: 15000 });
  await R.settle();
  // CONTACT-SELF: Pat isn't told about the contact Pat just added (Sam is).
  assert.equal(await p.locator('#app-banner:visible', { hasText: 'New contact added' }).count(), 0);
  R.seg.end(g, pat);

  // ── Sam has it. ──
  g = R.seg.start(sam, 'sam');
  R.say(sam, 'sam');
  await R.quick(sam, sp.locator('#tb-band'));
  await sp.waitForSelector('#contacts-pill', { state: 'visible' });
  await R.settle();
  if (!(await sp.locator('#contacts-add-btn button').isVisible())) {
    R.say(sam, 'sam2');
    await R.quick(sam, sp.locator('#contacts-pill'));
    await R.settle();
  }
  const row = sp.locator('#contacts-list [data-contact-id]', { hasText: CONTACT }).first();
  await row.waitFor({ state: 'visible', timeout: 15000 });
  R.say(sam, 'open');
  await R.quick(sam, row.locator('[data-cid2] .ct-id'));
  await sp.waitForFunction(() => /Prefers: a text/.test(document.getElementById('contacts-list').innerText), null, { timeout: 10000 });
  const card = flat(await row.innerText());
  assert.match(card, new RegExp('Sound engineer · ' + VENUE));
  assert.match(card, /555-0142/);
  assert.match(card, /dana@example\.test/);
  // Call, text and email, the preferred way (a text) first.
  assert.deepEqual(await row.locator('.ct-act').evaluateAll((a) => a.map((x) => x.className.replace(/\s+/g, ' ').trim())), ['ct-act ct-act-text is-pref', 'ct-act ct-act-call', 'ct-act ct-act-email']);
  await R.settle();
  R.say(sam, 'reach');
  await R.show(sam, row.locator('.ct-acts'));
  await R.settle();
  await R.closing(sam, 'more', row);
  R.seg.end(g, sam);
  R.allQuotedChecked();

  assert.deepEqual(Object.values(await listDocs(testEnv, `bands/${B}/contacts`)).map((c) => [c.name, c.role, c.org, c.ph, c.em, c.pref]), [[CONTACT, 'Sound engineer', VENUE, '555-0142', 'dana@example.test', 'text']]);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) cut(L, { pat: vp, sam: vs }, R.cues, R.segs);
});
