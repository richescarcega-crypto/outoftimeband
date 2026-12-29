// Browser story TUT-G (VID-4a, recut TUT-RECUT 18): the lesson "Book a gig", on two phones, in template 2.
// It starts from the lesson band (lesson-band.mjs) minus what this lesson makes: Harbor Street Band with its history and
// New Year's Eve booked, but not yet Pier Street Social (nor its setlist or its Dec 15 run-through). The band chat already
// says "Pier Street Hall wants us Saturday the 19th. Booking it this week." Pat is also an Admin in The Low Tide Trio.
// Pat: Home (next gig: New Year's Eve) → Calendar (Sam's silver busy mark on Fri Dec 18) → Saturday Dec 19 → Gig → name,
// venue, street address, city, load-in, sound check, set time → Add gig.
// Sam: Home's next gig is now Pier Street Social (it comes before New Year's Eve), with its load-in. The video ends on Help's next lesson, "Change or cancel a gig" (TS1).
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/book-gig/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, past gigs, New Year's Eve, setlists, pay, chat, contacts) is written
//     straight to the emulator database with admin access (lesson-band.mjs seedHistory), without Pier Street Social,
//     its setlist and the Dec 15 run-through; Sam's Dec 18 busy time too (lesson-band.mjs BUSY: a person would add it
//     on Sam's phone, Calendar → the date → Personal); join stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test (a person would text them), off camera; Eli, Jo, Dana
//     and Maya join on phones that are closed straight after;
//   - the band's logo and photo, and the profile photos, are given to the app's pickers with setInputFiles, off camera;
//   - the phones' clock is set to Thursday Dec 10, 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - each New gig box lets go of focus with blur() from the test before the ring moves on (no tap on screen; a
//     person would tap away or close the keyboard);
//   - footage only: the New gig sheet is glided to the time boxes, Add gig (tutorial-holddim.mjs glide(): its scroll
//     position eased each frame, the ring moving with it; a person would swipe);
//   - footage only: at the ends of the more-gigs and button lines the ring and its dim are taken away together by a
//     page.evaluate (ringOff below; the kit's unspot keeps the dim ~0.26 s after the outline);
//   - footage only: the gold ring and dim, tap ripples (they go once the tap opens or closes a screen: the kit's
//     RING-STAYS-PUT, plus page.evaluate clears after the date tap and Add gig), a plain dim held from the Gig tap
//     until the New gig sheet is open (tutorial-holddim.mjs), badges in the cut.
// Dec 14 re-take: purpose-first opener, and "On this sheet, tap Gig." without reading out the event types.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, clearTapRing, FOOTAGE2, saveCut } from './tutorial-kit.mjs';
import { lessonBand, PIER, GIGS } from './lesson-band.mjs';
import { typeInLine } from './tutorial-calfind.mjs';   // request 88: typing ends inside its line
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { glide, glideStep, inView, frameWatch, frameStop, holdDim, holdDimPrep, holdDimProof } from './tutorial-holddim.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('book-gig', { v2: true });
const GIG = PIER.name, DAY = PIER.day;   // Pier Street Social, Sat Dec 19
// Take-3 frame review (Dec 24): the ring went ~0.25 s before its dim at two line ends (the kit's unspot keeps the dim a
// moment so a following ring doesn't flash bright). Where nothing follows, both go in the same frame (footage only).
const ringOff = async (s) => { if (RECORD) await s.page.evaluate(() => { clearTimeout(window.__spotOff); const x = document.getElementById('__spot'); if (x) x.remove(); }); };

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

test('TUT-G Book a gig: Pat adds a gig from Calendar, Sam\'s Home shows it with its load-in', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUTG-pat', [], L.INIT, L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const sam = await J.phone('TUTG-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);   // its clock starts at its first frame (tutorial-roll.mjs)
  const sp = sam.page;
  // Off camera: the lesson band, without the gig this lesson books (and what hangs off it).
  // ALL-BANDS-CAL: also without Pat's other band's Dec 19 gig (Winter Market). The calendar shows it now, so a tap on the
  // 19th would open that day (with + Add event) instead of "What kind of event?", which is what a free day opens.
  const { bands } = await lessonBand(J, testEnv, { pat, sam }, { without: ['pier', 'set-pier', 'reh-dec15', 'market', 'set-market'] });
  await J.openTab(sp, 'home', '#home-menu-btn');
  await J.openTab(p, 'home', '#home-menu-btn');
  // Rule 7: every Home on camera has the band's logo and photo.
  await artShows(p); await artShows(sp);
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Pat books the gig. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await R.settle();
  // REQUEST 228 (Rich, Dec 14): Book a gig is on Home only while no gig is booked; after that the button is the next
  // gig, and more gigs are booked from Calendar. The lesson band has New Year's Eve booked, so Pat books from Calendar.
  const patNext = flat(await p.innerText('#oot-twin .oot-pill-gig'));
  assert.ok(patNext.includes("New Year's Eve at The Anchor") && !patNext.includes(GIG), 'TRUTH: before the lesson, Home\'s next gig is New Year\'s Eve, not Pier Street Social: ' + patNext);
  R.say(pat, 'empty');
  // Take-1 frame review (Dec 24): 2.8 s of still, unringed Calendar came after this tap (the tap's 2 s hold, then a
  // settle); the next line now starts 1.2 s after the Calendar is up.
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#sc-cal.on .dc'); await p.waitForTimeout(1200); });
  await R.quick(pat, p.locator('#tb-cal'));
  await p.waitForSelector('#sc-cal.on .dc');
  // TRUTH: Dec 19 is free before Pat books it (the date the line names has no gig on it yet).
  const day19 = p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + DAY + '$') }) }).first();
  assert.equal(await day19.locator('[data-evt="gig"], .cal-evt-gig').count(), 0, 'TRUTH: no gig on Dec 19 yet');
  // Take-4 truth review (Dec 24): bandmates' busy time is on for everyone, and the lesson band's Sam is busy Fri Dec 18,
  // 6–9 PM, so a silver mark sits beside the date being booked. It is named while it's ringed, before the 19th is tapped.
  const day18 = p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: /^18$/ }) }).first();
  const busyPip = day18.locator('.cal-pip-busy');
  await busyPip.waitFor({ state: 'attached', timeout: 15000 });
  assert.equal(await busyPip.getAttribute('aria-label'), 'Sam (bass) busy', 'TRUTH: the 18th\'s silver mark is a bandmate\'s busy time');
  assert.equal(await p.locator('#sc-cal .dc.has-busy').count(), 1, 'TRUTH: the 18th is the only day with a busy mark');
  assert.equal(await day19.locator('.cal-pip-busy').count(), 0, 'TRUTH: nobody is busy on the 19th');
  assert.equal(await day19.locator('.oab-pip').count(), 0, 'TRUTH: Pat\'s other band has nothing on the 19th');
  R.say(pat, 'busy');
  assert.ok(L.LINE.busy.text.includes('18th'), 'the busy line names the 18th');
  if (RECORD) await R.spot(pat, day18);
  // The ring stays on the 18th until the next line's tap moves it to the 19th (the dim never lifts between them).
  await R.until(1, 0); await P.hold(pat, 400);
  R.say(pat, 'book');
  // No dead air (Rich, Dec 13): "Tap Gig…" starts about 1.9 s after the "What kind of event?" sheet is up.
  // The ripple of the date tap would sit over the sheet's Personal row (Dec 14 review): cleared as the sheet opens.
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#evm.on'); await clearTapRing(p); await p.waitForTimeout(1900); });
  await R.quick(pat, p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + DAY + '$') }) }).first());
  await p.waitForSelector('#evm.on');
  // The five kinds are on the sheet (not read out: Dec 14 review, no option read-outs); the line says "On this sheet, tap Gig."
  const kindNames = (await p.locator('#evm.on button').evaluateAll((bs) => bs.filter((b) => b.offsetParent).map((b) => b.innerText.split('\n')[0].trim()))).filter((t) => /^(Gig|Rehearsal|Blackout|Custom|Personal)$/.test(t));
  assert.deepEqual(kindNames, ['Gig', 'Rehearsal', 'Blackout', 'Custom', 'Personal'], 'the kinds the line names, in order');
  R.say(pat, 'book2');
  const gigBtn = p.locator('#evm button', { hasText: 'Show, performance' }).first();
  assert.match(flat(await gigBtn.innerText()), /^gig show, performance, paid event$/i, 'the option reads Gig');
  // Silence gate (Dec 14 take: 3.6 s after "On this sheet, tap Gig."): the New gig sheet holds 1.2 s, then the next line.
  // Language pass (Dec 24, the stage-setlist take-21 pattern): the dim is held from the Gig tap, through the New gig
  // sheet's opening, until the next line rings the name box as it starts (no bright frame of the Calendar between the
  // two sheets, and no ring before its line); that line starts 0.3 s after the sheet has stopped.
  if (!RECORD) { await p.addScriptTag({ content: FOOTAGE2 }); await holdDimPrep(p, gigBtn); }
  await holdDim(p, '#gd-name', '#gig-detail-modal');
  // Take-1 frame review: Gig was ringed 0.58 s before its line (the kit's lead for a short line) and tapped ~0.2 s
  // before "Gig" ended. Ringed as the line starts, the kit's tap then lands on the word's end (the ring is up ~1.3 s).
  if (RECORD) await R.spot(pat, gigBtn);
  if (RECORD) R.afterNextTap(async () => { await p.waitForFunction(() => window.__holdLog && window.__holdLog.sheetUp, null, { timeout: 15000 }); await p.waitForTimeout(300); });
  if (RECORD) R.earlyNextTap(0.16);   // timing review: this short line's tap ran +0.10 to +0.22 s late
  await R.quick(pat, gigBtn);
  if (!RECORD) await holdDimProof(p, '#gd-name', 'Gig', 'TUT-G');
  await p.waitForSelector('#gd-name');
  // GIG-TIME-HINT: every empty box's hint reads in full (its drawn width fits inside the box; measured with
  // page.evaluate, a check only), and the shorthand is the one line under the time boxes. Only boxes on screen count
  // (the payment terms' amount boxes stay hidden until a kind of pay is chosen).
  const cut = await p.evaluate(() => [...document.querySelectorAll('#gig-detail-modal.on input[placeholder]')].filter((el) => el.placeholder && !el.value && el.offsetParent && el.clientWidth > 0).map((el) => {
    const cs = getComputedStyle(el), ph = getComputedStyle(el, '::placeholder'), c = document.createElement('canvas').getContext('2d');
    c.font = [ph.fontStyle, ph.fontWeight, ph.fontSize, ph.fontFamily].join(' ');
    return { id: el.id, ph: el.placeholder, w: Math.ceil(c.measureText(el.placeholder).width), room: Math.floor(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) };
  }).filter((h) => h.w > h.room));
  assert.deepEqual(cut, [], 'no hint in the New gig sheet is cut off');
  assert.deepEqual(await p.evaluate(() => ['gd-loadin', 'gd-sc', 'gd-settime'].map((id) => document.getElementById(id).placeholder)), ['e.g. 5:30 PM', 'e.g. 6:30 PM', 'e.g. 8:00 PM']);
  assert.equal(flat(await p.innerText('#gig-detail-modal.on .oot-time-tip')), 'Tip: type 530 for 5:30 PM, 530a for AM.');
  await R.settle();
  // Language pass (Dec 24, say it = show it): each box is ringed while it's typed in, inside its line. Rich, Dec 13: what
  // was typed, held and ringed. Take-3 frame review: the finished name was ringed only ~0.53 s before the ring moved to
  // the venue at "then"; the venue's ring and typing now start at "the venue" (its word), and the name is typed at the
  // kit's fastest (share 0.12: 12 ms a key), so the finished name holds ~1 s ringed while "name, then" is said.
  // Take-3 wording: "Enter the gig's name", the box's own label (Gig name), not "the show's name".
  // Take-1 frame review: the app's gold focus border read as a second, unexplained ring (the venue kept it after its ring
  // went, and two gold boxes showed as the ring moved). Each box lets go of focus before the ring moves on, with no tap
  // on screen (SHORTCUT: blur() from the test; a tap on empty space showed an unnarrated tap mark, add-song and
  // propose-song reviews); the ring then stays up from box to box, and across the line breaks to Add gig, so the dim
  // never drops between them. A box's time is tidied ("6:00" → "6:00 PM") on blur, as when a person taps away.
  const letGo = async (id) => {
    if (RECORD) await p.waitForTimeout(150);
    await p.locator('#' + id).evaluate((el) => el.blur());
    assert.notEqual(await p.evaluate(() => document.activeElement && document.activeElement.id), id, `the ${id} box is let go before the ring moves`);
  };
  R.say(pat, 'details');
  assert.match(flat(await p.innerText('#gig-detail-modal.on')), /\bGig name\b/i, 'the line\'s "gig\'s name" is the box\'s own label');
  // Book-gig review (Dec 27): the name was typed in 0.3 s. Each box is ringed 0.5 s before its first key and typed at
  // a reading pace (typeInLine), so the name and the venue now have a line each.
  if (RECORD) await R.spot(pat, p.locator('#gd-name'));
  await typeInLine(R, L, pat, '#gd-name', GIG);
  await letGo('gd-name');
  await R.until(1, 0);
  R.say(pat, 'venue');
  if (RECORD) await R.spot(pat, p.locator('#gd-venue'));
  await typeInLine(R, L, pat, '#gd-venue', 'Pier Street Hall');
  await letGo('gd-venue');
  await R.until(1, 0); await P.hold(pat, 300);   // the venue stays ringed into the next line
  // Take-4 truth review (Dec 24): the street address and city are typed too, so this booking is the Pier Street Social
  // of every later lesson (200 Pier Road, Harbor City) and Open in Maps, which the line names, has an address to find.
  const venueBox = p.locator('#gd-venue'), street = p.locator('#gd-street'), city = p.locator('#gd-city');
  const maps = p.locator('#gig-detail-modal.on button', { hasText: 'Open in Maps' }).first();
  assert.equal(flat(await maps.innerText()), 'Open in Maps', 'the line\'s "Open in Maps" is the button\'s own words');
  console.log('[TUT-G address glide px]', await glide(p, maps, { ring: venueBox, margin: 24, ms: RECORD ? 600 : 100 }));
  await glideStep(p, RECORD, 'TUT-G', 'address');
  for (const [x, what] of [[street, 'street address'], [city, 'city'], [maps, 'Open in Maps']]) assert.ok(await inView(x), `the ${what} is in view before its ring`);
  await frameWatch(maps);
  R.say(pat, 'address');
  if (RECORD) await R.spot(pat, street);
  await typeInLine(R, L, pat, '#gd-street', PIER.street, 0.5);   // timing review: typed at a reading pace
  await letGo('gd-street');
  await RR.untilWord(pat, 'address', ' city');
  if (RECORD) await R.spot(pat, city);
  await typeInLine(R, L, pat, '#gd-city', PIER.city);
  await letGo('gd-city');
  await RR.untilWord(pat, 'address', ' Open in Maps');
  if (RECORD) await R.spot(pat, maps);
  await R.until(1, 0); await P.hold(pat, 300);
  await frameStop(p, 'TUT-G', 'the address boxes');
  assert.deepEqual([await p.inputValue('#gd-street'), await p.inputValue('#gd-city')], [PIER.street, PIER.city]);
  // Take-4 frame review (Dec 24): at ~21.5 s the sheet snapped ~370 px in one frame as Load-in was ringed (the kit's
  // scrollIntoViewIfNeeded). It is glided first (footage only, a person would swipe), under the ring on Open in Maps,
  // until all three time boxes are in view, so no ring and no focus scrolls it; they're watched for any one-frame move
  // over 40 px while they're ringed and typed in. The sound check (6:30 PM, as in every later lesson) is typed too.
  const loadin = p.locator('#gd-loadin'), scBox = p.locator('#gd-sc'), settime = p.locator('#gd-settime');
  console.log('[TUT-G times glide px]', await glide(p, settime, { ring: maps, margin: 64, ms: RECORD ? 600 : 100 }));
  await glideStep(p, RECORD, 'TUT-G', 'times');
  for (const [x, what] of [[loadin, 'load-in'], [scBox, 'sound check'], [settime, 'set time']]) assert.ok(await inView(x), `the ${what} box is in view before its ring`);
  await frameWatch(settime);
  R.say(pat, 'times');
  if (RECORD) await R.spot(pat, loadin);
  await typeInLine(R, L, pat, '#gd-loadin', '6:00');
  await letGo('gd-loadin');
  await R.until(1, 0);
  R.say(pat, 'times2');
  if (RECORD) await R.spot(pat, scBox);
  await typeInLine(R, L, pat, '#gd-sc', '6:30', 0.5);
  await letGo('gd-sc');
  await RR.untilWord(pat, 'times2', ' set time');
  if (RECORD) await R.spot(pat, settime);
  await typeInLine(R, L, pat, '#gd-settime', '8:00');
  await letGo('gd-settime');
  await frameStop(p, 'TUT-G', 'the time boxes');
  assert.deepEqual([await p.inputValue('#gd-loadin'), await p.inputValue('#gd-sc'), await p.inputValue('#gd-settime')], [PIER.bookedLoadin, PIER.sc, PIER.settime]);
  // Book-gig review (Dec 27): the ring stayed on Set time 0.9 s past its words, through the glide. It goes as the words
  // end; the sheet then glides to Add gig with nothing ringed, and the next line rings Add gig as it starts.
  await R.untilWords(0.1); await R.unspot(pat);
  // Take-1 frame review: the sheet jumped ~40 px to Add gig as it was ringed. It's glided there first, under the ring on
  // the set-time box, so the kit's ring and tap find it in view. Take-2 review: ~570 px in 0.6 s stepped 76–92 px a
  // frame; the glide now takes ~1.45 s (≤40 px a frame on film, glideStep), and Add gig is then watched each frame,
  // like the set-time box, through its ring and tap.
  const addGig = p.locator('#gig-detail-modal #gd-body button.sb');
  console.log('[TUT-G Add gig glide px]', await glide(p, addGig, { ms: RECORD ? 1450 : 100, maxMs: 1500 }));
  await glideStep(p, RECORD, 'TUT-G', 'Add gig');
  assert.ok(await inView(addGig), 'Add gig is in view before its ring');
  await frameWatch(addGig);
  // The watch ends as the sheet starts closing (its slide-out is the tap's result, not a jump).
  await p.evaluate(() => { const m = document.getElementById('gig-detail-modal'); const o = new MutationObserver(() => { if (!m.classList.contains('on')) { window.__fw.on = false; o.disconnect(); } }); o.observe(m, { attributes: true, attributeFilter: ['class'] }); });
  await R.settle();
  R.say(pat, 'add');
  // No dead air (Dec 13 review: 3.2 s of still Calendar before the ticket line): the next line starts ~1.2 s after the sheet closes.
  // Add gig's ripple would stay as an empty ring over the Calendar once the sheet is gone (Dec 14 review): cleared as it closes.
  // Book-gig review (Dec 27): for a frame after the sheet closed, the Calendar still showed the 19th empty and "Next gig
  // Dec 31". The film now cuts from the tap to the Calendar with the new gig on it (saveCut; the check fails a take
  // with any stale frame left).
  const hg = { g };
  saveCut(R, pat, hg, (day) => {
    if (document.getElementById('gig-detail-modal').classList.contains('on')) return false;
    const w = document.getElementById('cal-next-gig-widget'); if (!w || !/^Next gig: Pier Street Social\b/.test(w.title || '')) return false;
    const d = [...document.querySelectorAll('#sc-cal .dc')].find((c) => { const n = c.querySelector('.dn'); return n && n.textContent.trim() === String(day); });
    return !!(d && d.querySelector('[data-evt="gig"], .cal-evt-gig'));
  }, DAY, () => clearTapRing(p));;
  await R.tap(pat, '#gig-detail-modal #gd-body button.sb', 'Add gig');   // no toast: the new gig opens on its date (checked below)
  g = hg.g;
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  await frameStop(p, 'TUT-G', 'Add gig');
  // The Calendar key's gig mark, on the new gig's date (Rich, Dec 13: the key is explained in the next lesson).
  const day = p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + DAY + '$') }) }).first();
  await day.locator('[data-evt="gig"], .cal-evt-gig, svg').first().waitFor({ state: 'attached', timeout: 10000 });
  // TRUTH (take-4 review): the Calendar's Next gig chip, on camera through the next two lines, now reads Dec 19.
  await p.waitForFunction(() => /^Next gig: Pier Street Social\b/.test((document.getElementById('cal-next-gig-widget') || {}).title || ''), null, { timeout: 10000 });
  assert.equal(flat(await p.innerText('#cal-next-gig-widget')), 'Next gig Dec 19', 'TRUTH: the Calendar\'s Next gig chip moved to the new gig');
  // Take-1 frame review: the more-gigs line was said over Sam's Home (Sam can't book). It's said here, on Pat's
  // Calendar: the Calendar tab, then a date, ringed on their words; the ring on the new gig stays up into it.
  R.say(pat, 'mark');
  if (RECORD) { await R.spot(pat, day); await Promise.all([R.until(1, 0), p.waitForTimeout(1800)]); }
  await R.settle();
  // Timing review of the test take (Dec 27): the phone-alert line named something not on screen; it's cut.
  const other = p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: /^26$/ }) }).first();   // Saturday Dec 26, open
  // Take-3 frame review: the ring stayed on Dec 19 while "To book more gigs, use the…" was said (along rings the first
  // thing at its word). The Calendar tab is ringed as the line starts (the voice starts with it), the date from "the
  // date", and the ring and dim go together at the end.
  R.say(pat, 'more');
  assert.ok(L.LINE.more.text.includes('Calendar tab'), 'the more-gigs line names the Calendar tab');
  await other.waitFor({ state: 'visible', timeout: 15000 });
  if (RECORD) await R.spot(pat, p.locator('#tb-cal'));
  await RR.untilWord(pat, 'more', ' the date');
  if (RECORD) await R.spot(pat, other);
  await R.until(1, 0); await P.hold(pat, 400); await ringOff(pat);
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam's Home. ──
  const next = sp.locator('#oot-twin .oot-pill-gig', { hasText: GIG }).first();   // the whole Next gig card: name, date and load-in, ringed together
  await next.waitFor({ timeout: 15000 });
  await sp.waitForFunction(() => /Load-in 6:00 PM/.test(document.getElementById('sc-home').innerText), null, { timeout: 15000 });
  assert.match(flat(await sp.innerText('#sc-home')), new RegExp('NEXT GIG ' + GIG + ' Sat, Dec ' + DAY + ' · Load-in 6:00 PM'));
  await artShows(sp);
  if (RECORD) await sp.waitForTimeout(800);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  // Take-3 frame review: "Here it is on Sam's phone" pointed at the gig with nothing ringed until the next line. The Next
  // gig card is ringed at "Here it is", and that one ring stays on it through "Its date and load-in time are right there
  // on Home" and "…so it's now the next gig" (all three name the card), then goes with its dim as the line ends.
  // Take-4 truth review (Dec 24): "gets the new gig" suggested a notice, and none shows: "sees". The button line said
  // a booked gig always becomes the next gig, untrue with New Year's Eve already booked; it now says why it is.
  const nye = GIGS.find((x) => x.rid === 'nye'), pier = GIGS.find((x) => x.rid === 'pier');
  assert.ok(pier.n < nye.n, 'TRUTH: Pier Street Social comes before New Year\'s Eve');
  // Book-gig review (Dec 27, hard rule 5): New Year's Eve was named while it isn't on Sam's screen; the line no longer
  // names it. Sam's card is ringed as the line about it starts (it had no ring for its first 2.4 s).
  assert.ok(!L.LINE.pillnow.text.includes("New Year's Eve"), 'the line names nothing off screen');
  R.say(sam, 'sees');   // request 96: every bandmate sees it, then Sam's phone
  if (RECORD) await R.spot(sam, next);
  await R.until(1, 0.3);
  R.say(sam, 'sees2'); R.commit();   // the card is still ringed: the voice starts now
  await Promise.all([R.until(1, 0), RECORD ? sp.waitForTimeout(1500) : null]);
  await R.settle();
  R.say(sam, 'pillnow'); R.commit();   // the card is still ringed: the voice starts now
  await R.until(1, 0); await P.hold(sam, 400); await ringOff(sam);
  // Take-4 review (Dec 24): the UP NEXT card, faded in with the closing line, covers the Next gig card (as every lesson's
  // card covers the middle of its last screen). The gig's last ring and line end before it, and the gig is then held
  // a moment, plain and readable, so the card never hides the lesson's result while it's being talked about.
  await R.settle(); await P.hold(sam, 700);
  assert.match(flat(await next.innerText()), new RegExp(GIG + ' Sat, Dec ' + DAY + ' · Load-in ' + PIER.bookedLoadin), 'TRUTH: the card still shows the new gig as the lesson ends');
  await R.closing(sam, 'next');   // language pass (Dec 24): no ring on the band photo, which the line doesn't name
  R.seg.end(g, sam);
  R.allQuotedChecked();

  // What it left behind: one gig on Dec 19 with its times.
  const gd = Object.values(await listDocs(testEnv, `bands/${bands.harbor}/gigdetails`)).filter((x) => x.venue === 'Pier Street Hall');
  assert.deepEqual(gd.map((x) => x.loadin), [PIER.bookedLoadin], 'one Pier Street Hall gig, booked with its 6:00 PM load-in');
  // Take-4 truth review (Dec 24): the booking is the gig every later lesson starts from (lesson-band.mjs PIER, as booked:
  // its 6:00 PM load-in, which the chat lesson moves to 5:30). Its notes and booking contact are added after this lesson.
  const F = ['venue', 'street', 'city', 'address', 'loadin', 'sc', 'settime'], pick = (o) => Object.fromEntries(F.map((k) => [k, o[k]]));
  assert.deepEqual(pick(gd[0]), { venue: PIER.venue, street: PIER.street, city: PIER.city, address: PIER.street + ', ' + PIER.city, loadin: PIER.bookedLoadin, sc: PIER.sc, settime: PIER.settime }, 'the booking matches the lesson band\'s Pier Street Social');
  console.log('[TUT-G booked fields]', JSON.stringify(Object.keys(gd[0]).sort()));
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt); checkRoll(sam, vs, closedAt);
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-G cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
