// Browser story TUT-ANN (Dec 12; recut TUT-RECUT 24): the lesson "Post an announcement", for bandleaders, on two phones,
// in template 2, paced by tutorial-paced.mjs; the last line names the next lesson ("Split the gig pay"). It starts from the lesson band (lesson-band.mjs): Harbor Street Band with its history (an
// earlier announcement, for Harbor Fest, long ended), and Pier Street Social on Saturday Dec 19 with its 5:30 PM load-in.
// Pat (owner): Home ⋮ → Announcements → ＋ New announcement → the message → Post to the band → × → the banner across the
// top of Home. Sam (musician): the same banner on Sam's Home; × closes it there only and it stays closed (request 525, Dec 29);
// 📣 on the band bar brings it back. Pat's is still up: the message → More actions → Take down for everyone → Take down.
// Sam: it's gone from Home, and 📣 with it.
//
// It also proves who can post: Sam's Announcements sheet has no New announcement and no Take down (firestore.rules:
// announcements create = owner/admin), and the announcement is stored taken down (active: false).
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, setlists, pay, chat, contacts, the ended Harbor Fest announcement)
//     is written straight to the emulator database with admin access (lesson-band.mjs seedHistory); join stamps and
//     colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
//   - Sam's Announcements sheet is opened and closed off camera to check what a musician is offered;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut;
//     the dim held from the Announcements tap through its sheet's opening until New announcement is ringed; the sheet
//     glided to its top before its X; the Message box is blurred (page code, invisible) once its text has been ringed, so
//     its focus border and caret don't read as a second ring (take-1 review). (tutorial-holddim.mjs; the plain run proves it
//     with the kit's ring put up by the test).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, FOOTAGE2, cleanScreen } from './tutorial-kit.mjs';
import { lessonBand, PIER } from './lesson-band.mjs';
import { frameWatch, frameStop, holdDim, holdDimPrep, holdDimProof, xStill } from './tutorial-holddim.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { tapToast, typeInLine } from './tutorial-calfind.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('announcement', { v2: true });
const MSG = 'December 19 load-in moved to 5:30 PM. Bring the long cables!';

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

test('TUT-ANN Post an announcement: Pat posts from Home ⋮ → Announcements, it tops every Home, Sam sees it, Pat takes it down', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  // A toast that ends a phone's part (silence gate, 3.5 s; 4.9 s here before): its line, the 0.3 s check, then 0.8 s on
  // screen instead of the usual 2 s, before the next phone's 1.2 s opening hold.
  const Pend = Object.assign({}, P, { settle: async (s) => { await R.until(1, 0); if (RECORD) await s.page.waitForTimeout(800); } });
  const pat = await J.phone('TUTAN-pat', [], L.INIT, L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTAN-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);   // its clock starts at its first frame (tutorial-roll.mjs)
  const sp = sam.page;
  // The lesson band: Pier Street Social on Saturday, so Saturday's load-in has a gig on Home (review, Dec 14: both phones
  // said "No gig yet" under an announcement about Saturday's load-in).
  const { bands } = await lessonBand(J, testEnv, { pat, sam });
  await J.closeOverlays(p);
  // TRUTH: the message's load-in is the gig's.
  assert.ok(MSG.includes(PIER.loadin), 'the announcement says the gig\'s load-in');
  // TRUTH: nothing is up on Home before Pat posts (the Harbor Fest one ended Dec 5).
  assert.equal(await sp.locator('#announce-card:visible').count(), 0);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await sp.waitForFunction((n) => document.body.innerText.includes(n), PIER.name, { timeout: 20000 });   // Sam's Home: Next gig
  // Off camera: a musician is offered no New announcement.
  await sp.click('#home-menu-btn');
  await sp.locator('#home-menu-popup .songs-sheet-btn', { hasText: 'Announcements' }).first().click();
  await sp.waitForSelector('#oot-ann .ann-sheet');
  assert.equal(await sp.locator('#oot-ann .ann-composer, #oot-ann .ann-down').count(), 0, 'a musician can\'t post or take down');
  await sp.click('#oot-ann .ann-close');
  // Request 480 (S4/T2): closing Announcements puts Home's menu back (CLOSE-BACK-ALL); it is closed too, off camera, so
  // Sam's phone shows Home with the banner, not the open menu.
  const samMenu = sp.locator('#home-menu-popup[data-oot-returned]');
  await samMenu.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  if (await samMenu.isVisible()) await sp.click('#home-menu-popup .songs-sheet-x');
  await sp.locator('#home-menu-popup').waitFor({ state: 'detached', timeout: 10000 });
  await J.openTab(p, 'home', '#home-menu-btn');
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Pat posts. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await R.until(1, 0.3);
  R.say(pat, 'hook2');   // section 7: the purpose, then the tap on its own cue
  await P.quick(pat, p.locator('#home-menu-btn'));
  const item = p.locator('#home-menu-popup .songs-sheet-btn', { hasText: 'Announcements' }).first();
  await item.waitFor({ state: 'visible' });
  // MENU RULE (bandleader, Dec 17): the menu stays open and is seen; no option is listed or rung.
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  R.say(pat, 'menu');
  // Frame review pattern (stage-setlist, take 21): the dim is held from the tap, through the Announcements sheet's
  // opening, until the next line rings New announcement as it starts (no bright frame of Home, no ring before its line).
  if (!RECORD) { await p.addScriptTag({ content: FOOTAGE2 }); await holdDimPrep(p, item); }
  await holdDim(p, '#oot-ann .ann-composer summary', '#oot-ann');
  await P.tap(pat, item, 'Announcements', item.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#oot-ann .ann-composer');
  if (!RECORD) await holdDimProof(p, '#oot-ann .ann-composer summary', 'Announcements', 'TUT-ANN');
  R.say(pat, 'new');
  // Take-1 review: "Only owners and admins can post" rings Pat's Owner pill in the band bar, when the sheet leaves it
  // in sight, then New announcement.
  const ownerPill = p.locator('#oot-band-bar .bb-role');
  const pillSeen = (await ownerPill.count()) > 0 && flat(await ownerPill.innerText()) === 'Owner' && await ownerPill.evaluate((el) => { const r = el.getBoundingClientRect(); if (!r.width) return false; const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!h && (h === el || el.contains(h)); });
  console.log('[TUT-ANN Owner pill in sight under the sheet]', pillSeen);
  if (pillSeen) { if (RECORD) await R.spot(pat, ownerPill); await RR.untilWord(pat, 'new', ' Tap New'); }
  await P.tap(pat, '#oot-ann .ann-composer summary', 'New announcement');
  R.say(pat, 'type');
  // Dec 24 wording pass (say it = show it): the message is quoted in the line, and typed as its words are said.
  assert.ok(L.LINE.type.text.endsWith(': ' + MSG), 'the line quotes the message typed');
  if (RECORD) await R.spot(pat, p.locator('#oot-ann .ann-new'));   // the box is ringed from the line's start (trial of Dec 29: 4.6 s with nothing ringed)
  await RR.untilWord(pat, 'type', ' December');
  await typeInLine(R, L, pat, '#oot-ann .ann-new', MSG);
  await R.showEach(pat, [p.locator('#oot-ann .ann-new')], 900);   // Rich, Dec 13: what was typed, held and ringed, before Post
  // Take-1 review: the box kept its gold focus border and caret under the next rings, like a second ring. Footage-side
  // blur (page code; a person would tap elsewhere), done while the box's own ring is still fading.
  await p.locator('#oot-ann .ann-new').evaluate((el) => el.blur());
  assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.classList.contains('ann-new')), false, 'the Message box is no longer focused');
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  // ANN-END (REQUEST 241, Rich Dec 15): it's about Saturday's gig, so it ends by itself after Saturday.
  R.say(pat, 'until');
  // ANN-UNTIL-GIG: with a gig in the next two weeks the app has already chosen its day, so nothing is picked (the old line,
  // "choose Pier Street Social", asked for a choice already made).
  const untilBox = p.locator('#oot-ann label.onb-label', { has: p.locator('.ann-until') });
  assert.match(flat(await untilBox.innerText()), /^Show until/);
  const gigOpt = await p.locator('#oot-ann .ann-until option').evaluateAll((os) => os.map((o) => o.textContent));
  const want = PIER.name + ', Dec 19';   // ANN-UNTIL-FIT (Dec 27)
  assert.ok(gigOpt.includes(want), 'the gig is offered: ' + gigOpt.join(' | '));
  assert.match(gigOpt[0], /^A week, through/);
  assert.deepEqual(gigOpt.slice(-2), ['A date I pick', 'Until I take it down']);
  assert.equal(await p.locator('#oot-ann .ann-until option:checked').textContent(), want, "Saturday's gig is already chosen");
  await RR.along(pat, 'until', [[untilBox, 'Show until']], 0, true);   // the ring stays for the next line, which starts on the same box
  // Review r2-C (Dec 18): a phone's own option list can't be filmed, and the select cuts the chosen option short ("…Sat,
  // Dec": an app issue, listed). So the line claims only what shows: "that day" with the chosen value ringed, then the
  // note's "comes down by itself the day after", ringed as it is said.
  R.say(pat, 'until2');
  await RR.along(pat, 'until2', [[untilBox, 'It shows through that day'], [p.locator('#oot-ann .ann-until-note'), 'then comes down by itself']]);
  await R.settle();
  // Script read (Dec 29): a posted announcement can't be edited (firestore.rules), only taken down. The whole draft is ringed.
  R.say(pat, 'check');
  await RR.along(pat, 'check', [[[p.locator('#oot-ann .ann-new'), untilBox], 'Check it first']]);
  await R.settle();
  R.say(pat, 'post');
  R.noSaveCut("its result is the app's note, up over the same sheet as soon as it's sent");
  await tapToast(R, pat, '#oot-ann .ann-post', 'Post to the band', 'posted', /^Posted to the band\.$/, P);   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end
  await p.waitForSelector('#oot-ann .ann-row');
  R.say(pat, 'close');
  // Take-21 pattern: the sheet is at its top before the X is ringed, and doesn't move while it's ringed and tapped.
  const annX = p.locator('#oot-ann .ann-close');
  await xStill(p, annX, () => P.quick(pat, annX), { record: RECORD, tag: 'TUT-ANN' });
  R.say(pat, 'banner');
  const banner = (pg) => pg.locator('#announce-card .ann-b-card');
  assert.equal(flat(await banner(p).locator('.ann-b-text').innerText()), MSG);
  assert.match(flat(await banner(p).locator('.ann-b-meta').innerText()), /· Until Sat, Dec 19$/);
  // Dec 24 wording pass: the line names the last day the banner shows; each ringed on its words.
  // Take-40 review (Dec 25): the kit rings 5 px outside a box, so the meta line's ring ran through the top of the message
  // under it. Its box is inset 5 px at the bottom, so the ring sits in the gap between the two lines.
  const meta = banner(p).locator('.ann-b-meta');
  const metaRing = async () => { if (!RECORD) return; const x = await meta.boundingBox(); await p.evaluate((q) => window.__spot(q), { x: x.x, y: x.y, width: x.width, height: x.height - 5 }); R.commit(true); };
  await RR.along(pat, 'banner', [[banner(p), 'across the top'], [metaRing, 'until Saturday, December 19']]);
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  R.seg.end(g, pat);

  // ── Sam sees it. ──
  await banner(sp).waitFor({ timeout: 15000 });
  assert.equal(await sp.locator('#home-menu-popup').count(), 0, 'S4: no menu over Sam\'s Home');
  assert.match(flat(await banner(sp).innerText()), new RegExp('^📣 Pat Rivera · Dec 10 · Until Sat, Dec 19 ' + MSG.replace(/[.!]/g, '\\$&')));
  if (RECORD) await sp.waitForTimeout(800);
  g = R.seg.start(sam, 'sam');
  // Take-2 review: Sam's phone held 0.72 s before his line (its first segment starts once the VIDEO-DRIFT start marker
  // is gone, ~0.5 s in), where the kit wants ~1.2 s.
  await P.hold(sam, 1700);
  R.say(sam, 'sam');
  await P.show(sam, banner(sp), 2000);
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  // Request 525 (Dec 29): × closes it on this phone and it stays closed; 📣 at the top brings it back.
  const mega = (pg) => pg.locator('#oot-band-bar .bb-ann');
  const tucked = sp.locator('#announce-card .ann-tucked');
  const still = (pg) => pg.waitForFunction(() => !document.querySelector('.ann-ghost') && !document.querySelector('#sc-home > .ann-space') && !_ootAnnGliding());
  const closedNote = sp.locator('#app-toast').filter({ hasText: /^Closed\. Tap 📣 at the top to see it again until Sat, Dec 19\.$/ });
  R.say(sam, 'samx');
  R.noSaveCut('the card is seen flying up into the megaphone, which is what the lesson shows');
  // The tap returns once the card has landed and the app's note is up; its line starts at once, while the note shows.
  R.afterNextTap(async () => { await mega(sp).waitFor({ timeout: 15000 }); await still(sp); await closedNote.waitFor({ state: 'visible', timeout: 10000 }); });
  await P.quick(sam, banner(sp).locator('.ann-b-x'));
  await mega(sp).waitFor({ timeout: 15000 }); await still(sp);
  await closedNote.waitFor({ state: 'visible', timeout: 10000 });
  await closedNote.evaluate((el) => new Promise((ok) => { let y = null, n = 0; const f = () => { const r = el.getBoundingClientRect(); n = r.top === y ? n + 1 : 0; y = r.top; if (n > 4) ok(); else requestAnimationFrame(f); }; f(); }));
  assert.equal(await banner(sp).count(), 0, 'closed: not on Sam\'s Home');
  assert.equal(await banner(p).count(), 1, 'closing it on Sam\'s phone leaves Pat\'s up');
  R.say(sam, 'samnote');
  // The note, once it has stopped sliding in; over the tab bar it isn't ringed (TAKE-QA T), so the megaphone is, from the start.
  const overTabs = await closedNote.evaluate((el) => { const tb = document.getElementById('tabs'); return !!tb && tb.getClientRects().length > 0 && el.getBoundingClientRect().bottom + 6 > tb.getBoundingClientRect().top; });
  console.log('[TUT-ANN Sam\'s note is over the tab bar]', overTabs);
  await RR.along(sam, 'samnote', overTabs ? [[mega(sp), 'It stays closed']] : [[closedNote, 'It stays closed'], [mega(sp), 'megaphone at the top']]);   // on "megaphone": the note's own ring is up 0.7 s or more
  await R.settle();
  R.say(sam, 'sammega');
  R.afterNextTap(async () => { await tucked.waitFor({ timeout: 15000 }); await still(sp); });
  await P.quick(sam, mega(sp));
  await tucked.waitFor(); await still(sp);
  assert.equal(flat(await tucked.locator('.ann-b-text').innerText()), MSG);
  assert.ok(await tucked.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), 'the announcement is wholly in view');
  R.say(sam, 'samback');
  await RR.along(sam, 'samback', [[tucked, "It's back on Home"], [mega(sp), 'Another tap on the megaphone']]);
  await R.settle();
  R.seg.end(g, sam);

  // ── Pat takes it down. ──
  await cleanScreen(p);
  if (RECORD) await p.waitForTimeout(1500);
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  assert.equal(await mega(p).count(), 0, 'Pat never closed it: no megaphone on Pat\'s phone');
  R.say(pat, 'still');
  await P.show(pat, banner(p), 2000);
  await R.settle();
  R.say(pat, 'early');
  // Take-40 review (Dec 25): the tap's ring (5 px outside the message button) ran through the Pat Rivera · Dec 10 line above
  // it. The same button is tapped; only its ring is drawn from a box inset 5 px at the top, so it sits in the gap.
  const openBtn = banner(p).locator('.ann-b-open');
  const openRing = new Proxy(openBtn, { get: (t, k) => {
    if (k === 'evaluate') return (fn, arg) => (String(fn).includes('__spot')
      ? t.evaluate((el) => { const r = el.getBoundingClientRect(); window.__spot({ x: r.x, y: r.y + 5, width: r.width, height: r.height - 5 }); })
      : t.evaluate(fn, arg));
    if (k === 'boundingBox') return async (o) => { const b = await t.boundingBox(o); return b && { x: b.x, y: b.y + 5, width: b.width, height: b.height - 5 }; };
    const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } });
  await P.quick(pat, openRing);
  const row = p.locator('#oot-ann .ann-row[data-state="showing"]').first();
  await row.waitFor();
  assert.equal(await p.locator('#oot-ann .ann-hidden').count(), 0, 'nothing is hidden for Pat');
  R.say(pat, 'more');
  await frameWatch(row.locator('.ann-manage summary'));   // take-22 pattern: no one-frame jump through the tap
  await P.tap(pat, row.locator('.ann-manage summary'), 'More actions');
  await frameStop(p, 'TUT-ANN', 'More actions');
  R.say(pat, 'down');
  await P.tap(pat, row.locator('.ann-down'), 'Take down for everyone');
  await p.waitForSelector('#app-confirm-ok', { state: 'visible' });
  assert.equal(flat(await p.innerText('#app-confirm-message')), 'It will disappear for everyone in this band, not just you.');
  R.say(pat, 'confirm');   // review (Dec 14): "Tap Take down for everyone." then "To confirm, tap Take down.": two sentences, one tap each
  R.noSaveCut("its result is the app's note, up as soon as it's sent");
  await tapToast(R, pat, '#app-confirm-ok', 'Take down', 'downed', /^Taken down for everyone$/, Pend);   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end
  R.seg.end(g, pat);

  // ── Sam: gone. ──
  await banner(sp).waitFor({ state: 'detached', timeout: 15000 });
  await mega(sp).waitFor({ state: 'detached', timeout: 15000 });   // and nothing waits in the megaphone
  await still(sp);
  await cleanScreen(sp);
  if (RECORD) await sp.waitForTimeout(1500);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'gone');
  // Take-2 review: a ring where the banner was now enclosed the ⋮ and "You: Sam Okafor" (Home had moved up), and read
  // as "tap the dots". No ring and no dim: the clean top of Sam's Home says it's gone.
  if (RECORD) { R.commit(); await Promise.all([R.until(1, 0), sp.waitForTimeout(2000)]); await sp.waitForTimeout(400); }
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-ANN taps]', JSON.stringify(P.taps()));

  // What it left behind: one announcement by Pat, taken down.
  const B = bands.harbor;
  const ann = Object.values(await listDocs(testEnv, `bands/${B}/announcements`)).filter((a) => a.text === MSG);
  assert.deepEqual(ann.map((a) => [a.text, a.byName, a.active, a.endsOn, a.forEvent && a.forEvent.title]), [[MSG, 'Pat Rivera', false, '2026-12-19', PIER.name]]);
  // ANN-END, the day after (off camera). SHORTCUT a customer can't take: the phones' clocks can't move to Sunday mid-test,
  // so an announcement whose last day was yesterday (Wed, Dec 9) is written straight to the emulator. Both phones show it
  // ended by itself: not on Home, and in Pat's Taken down as "Ended Wed, Dec 9".
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().collection(`bands/${B}/announcements`).doc('ann-ended').set({ text: 'Bring extra pillows Wednesday', by: 'x', byName: 'Pat Rivera', createdAt: Date.now() - 86400000 * 3, dismissedBy: [], active: true, endsOn: '2026-12-09' });
  });
  await p.waitForTimeout(1500);
  for (const pg of [p, sp]) assert.equal(await pg.locator('#announce-card', { hasText: 'extra pillows' }).count(), 0, 'an ended announcement is off Home');
  if (await p.locator('#oot-ann .ann-close').isVisible()) await p.click('#oot-ann .ann-close');   // the sheet Pat took it down in
  await p.locator('#oot-ann').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup .songs-sheet-btn', { hasText: 'Announcements' }).first().click();
  await p.click('#oot-ann .ann-archive summary');
  assert.match(flat(await p.locator('#oot-ann .ann-archive .ann-row', { hasText: 'extra pillows' }).innerText()), /· Ended Wed, Dec 9 /);
  await p.click('#oot-ann .ann-close');
  // A rules check (SHORTCUT: page.evaluate writes as Pat, as the app does): the same write with a real date is
  // accepted, and with an end that isn't a date it's refused.
  const annWrite = (endsOn) => p.evaluate(([b, e]) => _ootBandScopedCollection('announcements').add({ text: 'rules check', by: String(ME), byName: 'Pat', createdAt: Date.now(), dismissedBy: [], active: true, endsOn: e }).then((r) => r.id), [B, endsOn]);
  const okId = await annWrite('2026-12-31');
  assert.ok(okId, 'a real end date is accepted');
  await assert.rejects(annWrite('soon'), 'an end that is not a date is refused');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt, { marked: true }); checkRoll(sam, vs, closedAt, { marked: true });   // the drift markers decide (an idle phone can lose its tail)
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-ANN cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
