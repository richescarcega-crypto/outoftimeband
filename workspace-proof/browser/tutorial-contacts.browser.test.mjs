// Browser story TUT-CON: the lesson "Band contacts", on two phones, in template 2, paced by tutorial-paced.mjs
// (TUT-RECUT lesson 7, Dec 12; split from "Gig pay and band contacts" on Dec 12). It starts from the lesson band
// (lesson-band.mjs): Harbor Street Band with its history and six contacts (Pier Street Hall's booker, the venues, a
// photographer, a sub keys player, a wedding planner); Marco, Pier Street Hall's sound engineer, is the one added here.
// Pat: Home (the question) → Mates → Contacts → Add contact → name, role, venue, phone, email, prefers a text → Add contact.
// Sam: Home → Mates → Contacts → the contact, with its call / text / email buttons (the preferred one first).
// Sam copies Marco's email address (the green note), then Edit contact from the ⋮: a note is added and saved, and it
// shows on Marco's card. Ends "Next: Put band dates in your phone's calendar."
//
// It also proves CONTACT-SELF: the person who added a contact isn't told about it (bandmates are).
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, setlists, pay, chat, and every contact but Marco) is written straight
//     to the emulator database with admin access (lesson-band.mjs seedHistory, without ct-marco); join stamps and
//     colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - "Prefers" is picked with selectOption (a phone shows its own list for the menu);
//   - every phone's context is given clipboard permission up front (journeys.mjs), as a phone's browser grants it on a tap;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, toastsGone, trimNextTap, saveCut, imagesReady, cleanScreen } from './tutorial-kit.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { paced } from './tutorial-paced.mjs';
import { glide, glideStep } from './tutorial-holddim.mjs';
import { homeHasArt, keepCut, toastTap, toastLine } from './tutorial-recut.mjs';
import { lessonBand, CONTACTS, BANDS, CAST } from './lesson-band.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('contacts', { v2: true });
const BAND = BANDS.harbor.name;
const CT = CONTACTS.find((c) => c.rid === 'ct-marco');   // Marco Ruiz, Pier Street Hall's sound engineer
const VENUE = CT.org, CONTACT = CT.name;
const NOTE = 'Side door on Pier Road';   // the gig's own notes say the same (lesson-band.mjs, Pier Street Social)
const HARBOR_CONTACTS = CONTACTS.filter((c) => c.band === 'harbor');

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
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUTCON-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTCON-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  const { bands } = await lessonBand(J, testEnv, { pat, sam }, { without: ['ct-marco'] });
  const B = bands.harbor;
  void BAND;
  // TRUTH: the band already keeps its other contacts, and Marco isn't one of them yet.
  { const cs = Object.values(await listDocs(testEnv, `bands/${B}/contacts`));
    assert.equal(cs.length, HARBOR_CONTACTS.length - 1);
    assert.ok(!cs.some((c) => c.name === CONTACT)); }
  // Off camera: Sam's Mates photos are loaded once, so Sam's first Mates on camera shows faces, not initials (review Dec 14).
  await J.openTab(sp, 'band', '#band-roster-menu-btn');
  for (const n of ['pat', 'dana', 'eli', 'jo'].map((k) => CAST[k].name)) await sp.locator('#ml [data-mid]', { hasText: n }).first().locator('.band-member-photo-tap img').waitFor({ state: 'visible', timeout: 20000 });
  await J.openTab(sp, 'home', '#home-menu-btn');
  // Request 480 (R2, 0:10.7): Pat's Mates drew initials, then the photos; they're loaded once off camera, as Sam's are.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  for (const n of ['sam', 'dana', 'eli', 'jo'].map((k) => CAST[k].name)) await p.locator('#ml [data-mid]', { hasText: n }).first().locator('.band-member-photo-tap img').waitFor({ state: 'visible', timeout: 20000 });
  await J.openTab(p, 'home', '#home-menu-btn');
  await homeHasArt(p); await homeHasArt(sp);
  if (RECORD) await p.waitForTimeout(6500);   // off camera: the toasts from setting up have finished

  // ── Pat adds a contact. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'hook');   // review Dec 14: the purpose first, then the tab
  await P.settle(pat);
  R.say(pat, 'hook2');
  { const h = { g }; trimNextTap(R, pat, h, async () => { await p.waitForSelector('#contacts-pill', { state: 'visible' }); await imagesReady(p); await p.waitForTimeout(150); });
    await P.tap(pat, '#tb-band', 'Mates'); g = h.g; }
  await p.waitForSelector('#contacts-pill', { state: 'visible' });
  R.say(pat, 'list');
  assert.equal(flat(await p.textContent('#contacts-pill .oot-expand-pill-title')), 'Contacts');   // request 272: the card is CONTACTS (capitals by CSS)
  await P.quick(pat, p.locator('#contacts-pill'));
  await p.waitForSelector('#contacts-add-btn button', { state: 'visible' });
  R.say(pat, 'add');
  R.noSaveCut('this Add contact opens the empty form; nothing is saved');   // TAKE-QA S
  await P.tap(pat, '#contacts-add-btn button', 'Add contact');
  await p.waitForSelector('#contact-modal.on #ct-name');
  // Rich (request 88): the typing keeps up with the words. Each line names the fields it fills, in on-screen order,
  // typed quickly (30 ms a key) and each ringed briefly once done, so every field is filled as its words end.
  // Contacts take-1 review (Dec 23): the name is typed as it's said and the role is the form's own chip, tapped as
  // "sound engineer" is said (typing it flashed Other); each ringed until the next is named.
  R.say(pat, 'fill');
  // The name box is ringed from the line's start and typed as the name is said; the role's chip is ringed as "For their
  // role" starts, well over a second before its tap.
  if (RECORD) await R.spot(pat, p.locator('#ct-name'));
  await RR.untilWord(pat, 'fill', ' Marco');
  await R.type(pat, '#ct-name', CONTACT, 45);
  // Take-2 review: the chip's tap landed 1.4 s after "engineer" (the kit rings a tap 1.8 s first) and the name box's
  // own focus outline read as a second ring. The chip's ring now starts as the name is typed, and the box lets go.
  await p.locator('#ct-name').blur();
  await R.until(1, 0.2);
  R.say(pat, 'role');
  await P.quick(pat, p.locator('#contact-modal .ct-chip[data-role="Sound engineer"]'));
  assert.equal(await p.inputValue('#ct-role'), 'Sound engineer');
  await R.until(1, 0.2);   // take-4 review: no ring put back on the chip after its tap (it showed as a leftover)   // take-3 review: no unspot here, so the dim doesn't lift and fall between lines
  R.say(pat, 'fill2');
  // Take-2 review: the dim lifted and fell between fields; the ring now moves from field to field without letting go.
  // Take-3 review: each field is ringed before it's typed in (the ring moves, the dim stays on), and lets go of the
  // focus once typed, so the app's own focus outline never reads as a second ring.
  const fillOne = async (sel, text) => {
    if (RECORD) await R.spot(pat, p.locator(sel));
    await p.locator(sel).focus();   // review: a click left a ripple no line names
    await R.type(pat, sel, text, 25);
    await p.locator(sel).blur();
    if (RECORD) await p.waitForTimeout(350);
  };
  await fillOne('#ct-org', VENUE);
  await R.until(1, 0.2);
  R.say(pat, 'fill3');   // its own line: one line for three fields left 4.9 s of typing without words
  await fillOne('#ct-ph', CT.ph);   // PHONE-FORMAT-FLIP fixed: "555-0142" never shows as "(555) 014-2"
  if (RECORD) await RR.untilWord(pat, 'fill3', ' their email');   // Email's ring comes as it's named
  await fillOne('#ct-em', CT.em);
  if (RECORD) await R.unspot(pat);
  await P.settle(pat);
  // REQUEST 203 (Rich, Dec 14): their preferred way if you know it, any way until you find out; then the pick.
  R.say(pat, 'pref');
  await P.show(pat, p.locator('#ct-pref'));
  await P.settle(pat);
  // Review r1 (Dec 17): the phone's own option list can't be filmed (SHORTCUT: selectOption), so the line says
  // "choose Text here" and the ring stays on the box as it changes to Text, until the line ends. The box takes the
  // focus first, as a finger's tap would, so Email's focus outline doesn't look like a second ring.
  // Timing review (request 480, 40.7 s): the box flipped to Text with no tap and no list. Now the box is tapped (its own
  // line), the band app's options show as a list, and Text is picked as "Text" is said. SHORTCUT (footage only): the
  // phone's own option picker can't be filmed, so the select shows its real options as an open list in the page
  // (size = the number of options) while the choice is made; selectOption picks it.
  R.say(pat, 'pref2');
  const prefSel = p.locator('#ct-pref');
  assert.equal(flat(await prefSel.locator('option:checked').innerText()), 'No preference');
  const opts = await prefSel.locator('option').allInnerTexts();
  assert.ok(opts.map(flat).includes('Text'), 'Text is one of the options: ' + opts.join(' | '));
  await prefSel.evaluate((el) => el.addEventListener('mousedown', (e) => e.preventDefault(), { once: true }));
  R.afterNextTap(async () => { if (RECORD) { await p.addStyleTag({ content: '#ct-pref[size]:not([size="0"]){height:auto !important;padding:6px !important}#ct-pref option{padding:7px 8px;border-radius:6px}#ct-pref option:checked{background:#f5c518 linear-gradient(0deg,#f5c518 0,#f5c518 100%);color:#061018 !important;-webkit-text-fill-color:#061018 !important}' }); await prefSel.evaluate((el) => { el.size = el.options.length; }); await p.waitForTimeout(400); } });
  await P.quick(pat, prefSel);
  R.say(pat, 'pref3');
  if (RECORD) await R.spot(pat, prefSel);
  await RR.untilWord(pat, 'pref3', ' Text');
  await prefSel.selectOption('text');   // SHORTCUT: selectOption
  assert.equal(flat(await prefSel.locator('option:checked').innerText()), 'Text');
  await R.until(1, 0.5);
  // The list closes on Text and the ring closes with it (it was left round the open list's place for half a second).
  if (RECORD) { await prefSel.evaluate((el) => { el.size = 0; el.blur(); }); await R.spot(pat, prefSel); await p.waitForTimeout(700); } else await prefSel.blur();
  await R.unspot(pat);
  // FILM-PAGE-JUMPS (0:49.7, 456 px in a frame under the old ring): the form glides down to Add contact with no ring up,
  // before the line that names it (footage only; a person would swipe).
  if (RECORD) { await p.evaluate(() => window.__spot(null, true)); await glide(p, p.locator('#contact-save-btn'), { margin: 16, ms: 600 }); await glideStep(p, RECORD, 'TUT-CON', 'save'); }
  R.say(pat, 'save');   // Rich: before saving, ring what's about to be added and hold it
  // Review: the 1.8 s hold pushed the tap 0.8 s past the line; the ring now gives way in time for the tap.
  // Take-2 review: still 1.6 s late. The kit rings a tap at least 1.8 s, so the sheet's ring gives way once "To save
  // Marco" is said and the button's ring carries the rest of the line.
  // Timing review (42.0 s): the whole form was ringed, then the ring jumped to Add contact; only the button is ringed now.
  // The green note ("Marco added to band contacts.") is said while it's up, ringed (TOAST-HELD).
  // TAKE-QA S (Dec 27): the save is cut from the tap to the list with Marco on it and the green note up (no frame of the
  // form closing over the list without Marco).
  { const h = { g };
    saveCut(R, pat, h, ([name, src]) => {
      if (document.querySelector('#contact-modal.on')) return false;
      const l = document.getElementById('contacts-list'); if (!l || !l.innerText.includes(name)) return false;
      const t = document.getElementById('app-toast');
      return !!t && t.getClientRects().length > 0 && new RegExp(src).test(t.textContent.trim());
    }, [CONTACT, '^Marco added to band contacts\\.$']);
    await P.tap(pat, '#contact-save-btn', 'Add contact');
    g = h.g;
    await toastLine(R, P, pat, 'added', /^Marco added to band contacts\.$/, null, { within: true }); }
  await p.waitForFunction((n) => document.getElementById('contacts-list').innerText.includes(n), CONTACT, { timeout: 15000 });
  // Review Dec 14: the toast covered Marco's new card; it fades on its own (never hidden), then the card is seen.
  await toastsGone(p);
  // CONTACT-SELF: Pat isn't told about the contact Pat just added (Sam is).
  assert.equal(await p.locator('#app-banner:visible', { hasText: 'New contact added' }).count(), 0);
  // Take-2 review: "Everyone in the band sees Marco" played over Sam's Home, where no Marco is. It's said here, over
  // Marco's new row on Pat's list, and the phone changes on "On Sam's phone".
  R.say(pat, 'everyone');
  const patRow = p.locator('#contacts-list [data-contact-id]', { hasText: CONTACT }).first();
  if (RECORD) { await R.spot(pat, patRow); await R.until(1, 0.2); await R.unspot(pat); }
  R.seg.end(g, pat);

  // ── Sam has it. ──
  await cleanScreen(sp);
  if (RECORD) await sp.waitForTimeout(1500);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 800);   // silence gate (Dec 14 take: 4.1 s at the phone change)
  R.say(sam, 'sam');
  { const h = { g }; trimNextTap(R, sam, h, async () => { await sp.waitForSelector('#contacts-pill', { state: 'visible' }); await imagesReady(sp); await sp.waitForTimeout(150); });
    await P.quick(sam, sp.locator('#tb-band')); g = h.g; }
  await sp.waitForSelector('#contacts-pill', { state: 'visible' });
  R.say(sam, 'sam2');
  await P.quick(sam, sp.locator('#contacts-pill'));
  const row = sp.locator('#contacts-list [data-contact-id]', { hasText: CONTACT }).first();
  await row.waitFor({ state: 'visible', timeout: 15000 });
  // Rich (request 92): say what Sam sees before what Sam taps: Marco's row, ringed.
  R.say(sam, 'sees');
  await P.show(sam, row);
  await P.settle(sam);
  R.say(sam, 'open');
  // Request 480 (R2, 1:09): the ring round the name alone cut through the line under it; it takes in the name and
  // its subtitle (the tap still lands on the name).
  // Timing review (71.4 s): the list jumped (Dana Reyes' row flashed in) and back as the card opened; the footage is cut
  // from the tap to the settled card.
  { const hold = { g }; trimNextTap(R, sam, hold, async () => {
      await sp.waitForFunction(() => /Prefers: a text/.test(document.getElementById('contacts-list').innerText), null, { timeout: 10000 });
      await row.evaluate((r) => new Promise((done) => { let last = '', still = 0; const f = () => { const b = r.getBoundingClientRect(), k = Math.round(b.top) + ',' + Math.round(b.height); still = k === last ? still + 1 : 0; last = k; if (still >= 6) done(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
    });
    await P.quick(sam, row.locator('[data-cid2] .ct-id').first());
    g = hold.g; }
  await sp.waitForFunction(() => /Prefers: a text/.test(document.getElementById('contacts-list').innerText), null, { timeout: 10000 });
  const card = flat(await row.innerText());
  assert.match(card, new RegExp('Sound engineer · ' + VENUE));
  assert.ok(card.includes(CT.ph), 'the number');
  assert.ok(card.includes(CT.em), 'the email');
  // Call, text and email, the preferred way (a text) first.
  assert.deepEqual(await row.locator('.ct-act').evaluateAll((a) => a.map((x) => x.className.replace(/\s+/g, ' ').trim())), ['ct-act ct-act-text is-pref', 'ct-act ct-act-call', 'ct-act ct-act-email']);
  R.say(sam, 'reach');
  // The row in screen order: Marco prefers text, so Text comes first, then Call and Email (Rich, Dec 13).
  const acts = row.locator('.ct-act');
  const order = await acts.evaluateAll((as) => as.filter((a) => a.offsetParent).map((a) => [a.className, a.getBoundingClientRect().x]));
  assert.deepEqual(order.map(([c]) => ['text', 'call', 'email'].find((k) => c.includes('ct-act-' + k))), ['text', 'call', 'email'], 'Text, Call, Email on screen');
  assert.ok(order.every(([, x], i) => i === 0 || x > order[i - 1][1]), 'left to right');
  assert.match(order[0][0], /is-pref/, 'Text is the preferred one');
  // Review r1 (Dec 17): one ring round all three buttons while "Text, call or email" is said (footage only).
  const actsRing = async () => {
    // Request 480 (R2, 1:14): the ring cut through the "Preferred" tag under Text; the tag is inside the ring now.
    const bs = await Promise.all([...['text', 'call', 'email'].map((k) => row.locator('.ct-act-' + k)), row.locator('.ct-pref-tag')].map((l) => l.boundingBox()));
    const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y));
    await sp.evaluate((r) => window.__spot(r), { x, y, width: Math.max(...bs.map((b) => b.x + b.width)) - x, height: Math.max(...bs.map((b) => b.y + b.height)) - y });
    R.commit(true);
  };
  if (RECORD) { await actsRing(); await sp.waitForTimeout(1500); await R.until(1, 0.2); await R.unspot(sam); }
  // No settle here (review Dec 14: 5.8 s of quiet); showEach already holds past the line's end.
  // Rich (requests 93, 95): the preferred one is highlighted (a gold border) and labelled Preferred: Text ringed as it's said.
  const pref = row.locator('.ct-act-text');
  const [pb, ob] = await Promise.all([pref, row.locator('.ct-act-call')].map((l) => l.evaluate((a) => getComputedStyle(a).borderTopColor + ' ' + getComputedStyle(a).borderTopWidth)));
  assert.notEqual(pb, ob, 'Text is highlighted, not only listed first: ' + pb + ' vs ' + ob);
  // Rich (request 95): it carries a "Preferred" label; the ring takes in the button with its label (the tag is inside it).
  assert.equal(flat(await pref.locator('.ct-pref-tag').innerText()), 'Preferred');
  assert.equal(await row.locator('.ct-pref-tag').count(), 1, 'only the preferred button is labelled');
  R.say(sam, 'reachpref');
  // The "Preferred" tag fills the gap beside the next button, so a ring round Text alone cut its last letter: the row of
  // three is ringed, as "listed first" needs.
  if (RECORD) { await actsRing(); await R.until(1, 0.2); await R.unspot(sam); }
  await P.settle(sam);
  // Rich (request 94): the open card, top to bottom, each part ringed briefly as it's named.
  const phLine = row.locator('.ct-ph-line'), emLine = row.locator('.ct-em-line'), orgLine = row.locator('.ct-org-line'), prefLine = row.locator('.ct-pref-line');
  // All five read in one frame: read one at a time, a scroll settling between reads moved some and not others (Dec 16).
  const ys = await row.evaluate((r) => ['.ct-ph-line', '.ct-em-line', '.ct-org-line', '.ct-pref-line', '.oot-contact-actions .oot-pop-kebab'].map((q) => r.querySelector(q).getBoundingClientRect().top));
  assert.deepEqual([...ys].sort((a, b) => a - b), ys, 'phone, email, venue, Prefers, ⋮: the order they are named');
  assert.ok(flat(await phLine.innerText()).includes(CT.ph));
  assert.match(await phLine.locator('a').getAttribute('href'), /^tel:/, 'the number calls');
  // REQUEST 203: the number and the Call button both call; both are ringed as they're named.
  const callBtn = row.locator('.ct-act-call');
  assert.match(String(await callBtn.getAttribute('href') || await callBtn.evaluate((e) => (e.closest('a') || e).getAttribute('href') || e.getAttribute('onclick') || '')), /tel:|call/i, 'the Call button calls');
  R.say(sam, 'cardph');
  // The ring round the phone button keeps its foot clear of the circle (it was pulled up over it by the tag beside it).
  if (RECORD) { const b = await callBtn.boundingBox(); console.log('[TUT-CON call box]', JSON.stringify(b)); await sp.evaluate((y) => { window.__ringSetFor = [{ bottom: y, b: 5 }]; }, b.y + b.height); }
  await RR.along(sam, 'cardph', [[phLine, 'the number'], [callBtn, 'the phone button']]);
  await P.settle(sam);
  assert.equal(flat(await emLine.locator('.ct-copy-em').innerText()), 'Copy');
  // Review: Copy is tapped and its green note quoted, not just described.
  R.say(sam, 'cardem');
  // Take-2 review: Copy landed 0.8 s late; its ring now carries the whole line (Copy sits beside the address).
  // Reviews (Dec 29): the whole email row is ringed as the address is named, then Copy for its tap.
  if (RECORD) { await R.spot(sam, emLine); await RR.untilWord(sam, 'cardem', ' address'); }   // Copy's own ring needs 1.5 s before its tap
  R.noSaveCut('the app answers Copy with its note over the same card: nothing else changes');
  await toastTap(R, P, sam, '#contacts-list .ct-copy-em', 'Copy', 'copied', /^Email address copied$/);
  assert.equal(await sp.evaluate(() => navigator.clipboard.readText()), CT.em, 'the address is on the clipboard (page.evaluate: a check only)');
  assert.equal(flat(await orgLine.innerText()).replace(/^\S+\s*/, ''), VENUE);
  R.say(sam, 'cardorg');
  await P.show(sam, orgLine);
  await P.settle(sam);
  assert.equal(flat(await prefLine.innerText()), 'Prefers: a text');   // shown on the card; said once, by reachpref (review Dec 14)
  // The ⋮'s items are only shown inside it, so Sam opens it: a musician sees Edit contact only (no Delete).
  R.say(sam, 'carddots');
  await P.quick(sam, row.locator('.oot-contact-actions .oot-pop-kebab'));
  const cmenu = sp.locator('.cal-ev-menu');
  await cmenu.waitFor({ state: 'visible' });
  const citems = [];
  for (const b of await cmenu.locator('.songs-sheet-btn').all()) if (await b.isVisible()) citems.push(b);
  const clabels = [];
  for (const b of citems) clabels.push(flat(await b.locator('.songs-sheet-btn-label').innerText()));
  assert.deepEqual(clabels, ['Edit contact'], 'a musician\'s contact ⋮: Edit contact only');
  R.say(sam, 'cardedit');
  await P.show(sam, citems[0]);
  // Review: the purpose ("to change Marco's details") is carried through: Edit contact opens the filled-in form.
  R.say(sam, 'cardopen');
  await P.quick(sam, citems[0]);
  await sp.waitForSelector('#contact-modal.on #ct-name');
  assert.equal(flat(await sp.textContent('#contact-modal-title')), 'Edit contact');
  assert.equal(await sp.inputValue('#contact-modal #ct-name'), CONTACT);
  R.say(sam, 'cardform');
  // Take-2 review: ringing only Name dimmed the other filled-in details the line is about; the whole form is ringed.
  if (RECORD) { await R.spot(sam, sp.locator('#contact-modal #ct-name').locator('xpath=ancestor::*[.//*[@id="ct-em"]][1]')); await R.until(1, 0.2); await R.unspot(sam); }
  // Reviews (Dec 29): the edit is made and saved, not closed unchanged.
  const saveBtn = sp.locator('#contact-save-btn'), noteBox = sp.locator('#ct-note');
  assert.ok(await saveBtn.isDisabled(), 'Save changes is dimmed until something changes');
  if (RECORD) { await sp.evaluate(() => window.__spot(null, true)); await glide(sp, saveBtn, { margin: 16, ms: 600 }); await glideStep(sp, RECORD, 'TUT-CON', 'note'); }
  R.say(sam, 'cardnote');
  if (RECORD) await R.spot(sam, noteBox);
  await RR.untilWord(sam, 'cardnote', ' Side');
  await noteBox.focus();
  await R.type(sam, '#ct-note', NOTE, 45);
  await noteBox.blur();
  await R.until(1, 0.3);
  R.say(sam, 'cardsave');
  { const h = { g };
    saveCut(R, sam, h, ([note, src]) => {
      if (document.querySelector('#contact-modal.on')) return false;
      const l = document.getElementById('contacts-list'); if (!l || !l.innerText.includes(note)) return false;
      const t = document.getElementById('app-toast');
      return !!t && t.getClientRects().length > 0 && +getComputedStyle(t).opacity > 0.99 && new RegExp(src).test(t.textContent.trim());
    }, [NOTE, '^Marco\u2019s contact updated\\.$']);
    await P.tap(sam, '#contact-save-btn', 'Save changes');
    g = h.g;
    await toastLine(R, P, sam, 'updated', /^Marco\u2019s contact updated\.$/, null, { within: true }); }
  assert.equal(await sp.locator('[data-oot-returned]:visible').count(), 0, 'a saved edit goes back to the card, not to the menu');
  // No wait for the note to fade (3.5 s of quiet): it sits below the card's words, well clear of them.
  const noteLine = row.locator('.ct-note-line');
  assert.equal(flat(await noteLine.innerText()), NOTE);
  if (RECORD) { await glide(sp, noteLine, { margin: 130, ms: 600 }); await glideStep(sp, RECORD, 'TUT-CON', 'card'); }   // the note's words clear of the tab bar before their ring
  R.say(sam, 'cardseen');
  await R.show(sam, noteLine);
  R.say(sam, 'next');
  // Request 480 (R2): the closing screen was held only 0.2 s after the words; now about 1.2 s (rule 14 still holds).
  // Timing review (TAKE-QA E): 1.26 s after the last word was too short; held 2 s (1.5–3 s on the audio).
  await R.until(1, 0); if (RECORD) await sp.waitForTimeout(2000);
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-CON taps]', JSON.stringify(P.taps()));

  const cs1 = Object.values(await listDocs(testEnv, `bands/${B}/contacts`));
  assert.equal(cs1.length, HARBOR_CONTACTS.length, 'the band now keeps all seven');
  assert.deepEqual(cs1.filter((c) => c.name === CONTACT).map((c) => [c.name, c.role, c.org, c.ph, c.em, c.pref, c.note]), [[CONTACT, 'Sound engineer', VENUE, CT.ph, CT.em, 'text', NOTE]]);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-CON cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs)));
});
