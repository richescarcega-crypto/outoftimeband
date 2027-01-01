// Browser story TUT-H (VID-4f; recut TUT-RECUT 23): the lesson "Band chat and direct messages", on two phones, in
// template 2. It starts from the lesson band (lesson-band.mjs): Harbor Street Band's five people with their photos, six
// weeks of band chat and DMs, and Pier Street Social on Sat Dec 19 as it was booked (load-in 6:00 PM); Pat is also an
// Admin in The Low Tide Trio. Announcements left this lesson for their own ("Post an announcement").
// Pat: Chat → Band Chat and a person's row ringed → the band's chat → a message → send → Update gig → Save and notify 4
// (the gig's load-in becomes 5:30 PM, as the message says; the change posts a "📌 Gig updated" card). Sam: the change
// notice and the gig's new load-in on Home → the red dot on Chat → Chat → Band Chat's red 2 → the band chat → tap the
// message → 👍. Pat: the eye under the message turns green → tap → Seen by Sam.
// Sam: Chat → Pat's name → a direct message. Pat: Chat, Sam's red 1 → open → reply. Sam: the red dot on Chat → Pat's red 1
// → the reply (requests 160–162).
// The last line names the next lesson (finding an old text is its own lesson).
//
// It also proves READ-BY: the Read by dialog had a bin and a red DELETE button; now it has one OK button.
//
// OOT_RECORD_TUTORIAL=1 records it. With OOT_TUTORIAL_OUT=<dir> the cut goes to <dir>/chat/ (a trial: tutorials/chat.mp4
// is left alone); without it, to docs/.../samples/tutorials/chat/ and, with narration, tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, setlists, pay, 20 band-chat messages, DMs, contacts) is written
//     straight to the emulator database with admin access (lesson-band.mjs seedHistory), with Pier Street Social's
//     load-in as booked (6:00 PM); the members' join stamps and colours are rewritten in join order (joinOrder);
//   - the invitation links are handed between phones by the test (a person would text them), off camera; Eli, Jo, Dana
//     and Maya join on phones that are closed straight after;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - phone alerts go through the test's alert sender (push-sender.mjs: the real worker code, OneSignal stood in), pointed
//     at by an injected window.OOT_BAND_PUSH as a live build sets it, so the "Change saved" note reads as on a band's
//     phone (as in change-gig);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), and the badges and
//     zoom added in the cut (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat } from './tutorial-kit.mjs';
import { lessonBand, CLOCK, PIER } from './lesson-band.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { walkMenu } from './tutorial-calfind.mjs';
import { glide } from './tutorial-holddim.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { startPushSender } from './push-sender.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser, sender;
const J = journeys(() => server);
const L = lesson('chat', { v2: true });
// One story (Dec 14): the gig and the announcement say Saturday. Content audit (Dec 24): on Thursday Dec 10 "next
// Saturday" reads as Dec 12; the gig is Saturday Dec 19, so the messages say "the 19th" (as the band chat already does).
const GIG_DAY = PIER.day;   // 19 (Pier Street Social, Sat Dec 19)
// The band has two gigs ahead (Pier Street Social and New Year's Eve), so the message names the gig: Update gig then opens
// it straight away (a message that names neither asks "Which gig?").
const MSG = `Pier Street load-in is 5:30 on the ${GIG_DAY}th. Bring long cables!`;
const DM = `Can I borrow your tuner on the ${GIG_DAY}th?`;
const REPLY = 'Sure, it\'s in my gig bag.';
// CHAT-LESSON-LOADIN-TRUTH (the bandleader, Dec 24): the message's time is the gig's load-in once Pat taps Update gig.
const MSG_LOADIN = MSG.match(/\b(\d{1,2}:\d\d)\b/)[1] + ' PM';   // "5:30 PM" (the app reads a bare evening hour as PM)
/** The load-in on Home's next-gig card ("Load-in 5:30 PM" → "5:30 PM"), or null. */
const homeLoadin = (page) => page.evaluate(() => { const m = /Load-in\s+(\d{1,2}:\d\d\s*[AP]M)/.exec((document.querySelector('#oot-twin .oot-pill-gig') || {}).innerText || ''); return m ? m[1] : null; });
/** Kit guard: the Home card a viewer sees agrees with the time in Pat's message (it said 6:00 PM all through, Dec 24). */
async function homeAgrees(page, who) {
  await page.waitForFunction((t) => new RegExp('Load-in\\s+' + t).test((document.querySelector('#oot-twin .oot-pill-gig') || {}).innerText || ''), MSG_LOADIN, { timeout: 15000 }).catch(() => {});
  assert.equal(await homeLoadin(page), MSG_LOADIN, `LOADIN-TRUTH: ${who}'s Home card shows the load-in Pat's message gives`);
}

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (sender) await sender.close?.();   // a failed take must still end (an open sender keeps node --test alive)
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

const bubble = (page, text) => page.locator('#cmsgs [id^="msg-"]', { hasText: text }).last();
/** Waits until the words before `before` in line `id` are said, plus `pad` s. */
async function untilWordAt(R, id, before, pad = 0) {
  const i = L.LINE[id].text.indexOf(before); assert.ok(i > 0, `"${id}" says "${before}"`);
  const t = L.wordEnd ? L.wordEnd(id, i) : null;
  await R.until(Math.max(0, (t != null ? t : L.dur(id) * i / L.LINE[id].text.length) + pad) / L.dur(id), 0);
}
/** Chat take 22 (aborted at filming: the band message was still being typed 1.46 s after its line; a key took
 *  ~50 ms more than its delay under the recorder, and that varies with load). Keys are paced to the line as they go:
 *  after each key the typing waits only until that key's share of the time to `lead` s before the line's measured last
 *  word, so a slow key is made up by the next ones. Recording only; it fails the take (as typeInLine does) if the
 *  typing ends less than 0.2 s before the words do. */
async function typePaced(R, s, sel, text, lead = 0.6) {
  const loc = typeof sel === 'string' ? s.page.locator(sel) : sel;
  if (!RECORD) return loc.pressSequentially(text);
  R.commit();
  const cue = R.cues[R.cues.length - 1];
  const now = () => (Date.now() - s.t0) / 1000;
  const end = cue.t + L.spoken(cue.id), t0 = now(), n = text.length, target = end - lead;
  await loc.focus();
  for (let i = 0; i < n; i++) {
    await s.page.keyboard.type(text[i]);
    const wait = t0 + (i + 1) * (target - t0) / n - now();
    if (wait > 0) await s.page.waitForTimeout(Math.round(wait * 1000));
  }
  const margin = end - now();
  console.log(`[TYPE-PACED] ${cue.id}: "${text.slice(0, 30)}" over ${(now() - t0).toFixed(2)} s, done ${margin.toFixed(2)} s before the words end`);
  assert.ok(margin >= 0.2, `request 88: "${text}" ended ${margin.toFixed(2)} s before line "${cue.id}"'s words (under 0.2 s)`);
}
/** Chat take-21 review: an in-app banner still sliding out (opacity 0 is set as it starts to leave) flashed by at the
 *  phone change. Recording only: wait until it is really gone (display none, set ~0.4 s later). */
/** Chat take-24 review: Sam's DM banner was still sliding away in the first 2 frames of Pat's segment (the check had
 *  passed before the banner came up). Recording only: wait for the banner to come (up to 2.5 s; it may have been and
 *  gone), then until it is display none with no transition running, then two animation frames. */
async function bannerSettled(page) {
  await page.waitForFunction(() => { const b = document.getElementById('app-banner'); return b && getComputedStyle(b).display !== 'none' && getComputedStyle(b).opacity !== '0'; }, null, { timeout: 2500 }).catch(() => {});
  await page.waitForFunction(() => { const b = document.getElementById('app-banner'); return !b || (getComputedStyle(b).display === 'none' && !b.getAnimations().some((a) => a.playState === 'running')); }, null, { timeout: 15000 });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  // Take-25 review: the kit starts each segment's footage 0.5 s before R.seg.start, so a banner gone only just before
  // it still showed in the segment's first 6–7 frames. Stay clear of that pre-roll.
  await page.waitForTimeout(700);
}
/** Footage only (page code): keep the kit's ring on `loc` every frame while it changes size (take-24 review: the
 *  message box grew to two lines and the ring blinked as it was put back). `follow(p, null)` stops it. */
async function follow(p, loc) {
  if (!loc) return p.evaluate(() => { if (window.__ootFollowStop) window.__ootFollowStop(); window.__ootFollowStop = null; });
  await loc.evaluate((el) => {
    if (window.__ootFollowStop) window.__ootFollowStop();
    let raf = 0, last = '';
    const tick = () => { const r = el.getBoundingClientRect(), k = [r.x, r.y, r.width, r.height].map(Math.round).join(); if (k !== last && el.isConnected && window.__spot && document.getElementById('__spot')) { window.__spot(r); last = k; } raf = requestAnimationFrame(tick); };
    tick();
    window.__ootFollowStop = () => cancelAnimationFrame(raf);
  });
}
const has = (page, text) => page.waitForFunction((t) => (document.getElementById('cmsgs') || {}).innerText.includes(t), text, { timeout: 15000 });

test('TUT-H Band chat and direct messages: Pat posts to the band, Sam reacts, Pat sees who read it; Sam sends Pat a direct message and Pat replies', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const clockOff = Date.parse(CLOCK) - Date.now();   // the sender keeps the phones' clock, so the change isn't "old" to it
  sender = await startPushSender({ origin: server.origin, now: () => Date.now() + clockOff });
  // Off camera: the lesson band (Harbor Street Band, its history, and The Low Tide Trio), Pier booked at 6:00 PM.
  const pat = await J.phone('TUTH-pat', [], L.INIT, L.VCTX);
  await pat.ctx.addInitScript((url) => { window.OOT_BAND_PUSH = { url }; }, sender.url);   // shortcut (named above)
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTH-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);   // its clock starts at its first frame (tutorial-roll.mjs)
  const sp = sam.page;
  await lessonBand(J, testEnv, { pat, sam }, { gigs: { pier: { loadin: PIER.bookedLoadin } } });
  // The clock reads Thursday evening (template 2).
  assert.match(await p.evaluate(() => new Date().toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' })), /^Thursday 6:2\d PM$/);
  // Pier Street Social (Sat Dec 19) is in the fixture as booked, at 6:00 PM, so "Load-in is 5:30" is news and Update gig
  // has something to change (review r1-B, Dec 17: with the 5:30 at rest the message changed nothing).
  // Take-24 review: on Sam's first Chat screen, Dana, Jo and Ed showed initials for 4–5 frames while their photos
  // loaded (the app loads a portrait the first time a screen shows it). Off camera, Sam looks at Mates once first, as a
  // person would have, so the photos are loaded before Chat is filmed.
  await J.openTab(sp, 'band', '#band-roster-menu-btn');
  await sp.waitForFunction(() => { const im = [...document.querySelectorAll('#sc-band img')]; return im.length > 0 && im.every((i) => i.complete); }, null, { timeout: 15000 }).catch(() => {});
  await sp.waitForTimeout(1500);
  await J.openTab(sp, 'home', '#home-menu-btn');   // section 7 (show how you got there): Sam's part starts on Home
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForFunction(() => /Load-in 6:00 PM/.test((document.querySelector('#oot-twin .oot-pill-gig') || {}).innerText || ''), null, { timeout: 15000 });   // Home's next gig reads 6:00 before the message
  // TRUTH: the gig the message names ("the 19th") is the one on Home's card, on Saturday.
  assert.match(flat(await p.innerText('#oot-twin .oot-pill-gig')), new RegExp(`Pier Street Social[\\s\\S]*Sat[\\s\\S]*${GIG_DAY}|Sat[\\s\\S]*${GIG_DAY}[\\s\\S]*Pier Street Social`), 'TRUTH: Home\'s next gig is Pier Street Social, Saturday the 19th');
  // Footage: Home has painted before the clip starts (it opened on Mates for a moment otherwise).
  await p.waitForSelector('#oot-twin', { state: 'visible' });
  await artShows(p);   // rule 7: the band's logo and photo on every filmed Home
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Pat posts to the band. ──
  const settleShort = async () => { await R.until(1, 0); if (RECORD) await new Promise((r) => setTimeout(r, 800)); };
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await R.until(1, 0.3);
  R.say(pat, 'hook2');   // section 7: the tab introduced from Home, ringed, then tapped
  // DEAD-AIR (chat takes 3-4, Dec 13): a short tap line rings 1.8 s, then the kit holds 2 s after the tap; here the
  // new screen holds 0.7 s once it's up instead (also after react2, replyopen2 and sam5).
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#chat-threads .chat-band-row'); await p.waitForTimeout(700); });
  await R.quick(pat, p.locator('#tb-chat'));
  await p.waitForSelector('#chat-threads .chat-band-row');
  const bandRow = p.locator('#chat-threads .chat-band-row');
  // With the band's history, the row shows its latest message under "Band Chat": since request 480 (F3) that is Jo's
  // from this afternoon (lesson-band.mjs CHAT), so today's message shows its time.
  // CHAT-LIST-DAY (take-31 review): Eli's Tuesday "8:44 PM" read like a time still to come at 6:20 PM. Yesterday's
  // message says Yesterday, this week's its weekday, an older one its date.
  assert.match(flat(await bandRow.innerText()), /^Band Chat 2:40 PM Jo(?: Marsh)?: The spare keyboard stand is in the rehearsal room\.$/);
  const listWhen = (name) => p.locator('#chat-threads .chat-member-row', { hasText: name }).locator('.chat-thread-time').innerText();
  assert.deepEqual([await listWhen('Eli Brooks'), await listWhen('Dana Reyes'), await listWhen('Sam Okafor')], ['Tuesday', 'Dec 3', 'Dec 3'], 'CHAT-LIST-DAY: Eli two days ago, Dana and Sam a week ago');
  // They/them (fixture, take-31 review): Eli's last message names Rosa, never "she".
  assert.match(flat(await p.locator('#chat-threads .chat-member-row', { hasText: 'Eli Brooks' }).innerText()), /Yes, Rosa knows our book\. I'll send her my charts\.$/);
  // Request 160: Band Chat ringed, then the names below it, together (not tapped): "Each name below opens a chat".
  const memberRows = p.locator('#chat-threads .chat-member-row');
  assert.equal(await memberRows.count(), 4, 'Pat sees their four bandmates');
  R.say(pat, 'rows');
  await RR.along(pat, 'rows', [[bandRow, 'Band Chat'], [[0, 1, 2, 3].map((i) => memberRows.nth(i)), 'Each name below']]);
  R.say(pat, 'open');
  // Chat take-21 review: 2.8 s of still screen after this tap; the thread holds 0.6 s once it's up, then the settle.
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#chat-thread-screen', { state: 'visible' }); await p.waitForTimeout(600); });
  await R.quick(pat, bandRow.locator('.chat-thread-open'));
  await p.waitForSelector('#chat-thread-screen', { state: 'visible' });
  assert.match(flat(await p.innerText('#chat-thread-screen')), /Everyone in the band · 5 members/);
  await R.settle();
  R.say(pat, 'send');
  await R.spot(pat, p.locator('#cin'));
  if (RECORD) await follow(p, p.locator('#cin'));   // take-24 review: the ring grows with the box (no blink)
  await typePaced(R, pat, '#cin', MSG);   // take 22: paced key by key (it ran 1.46 s over at a fixed 43 ms)
  // Rich, Dec 13: what was typed, held and ringed, before Send (the same ring, kept up: no blink).
  if (RECORD) { await Promise.all([R.until(1, 0), p.waitForTimeout(1800)]); await p.waitForTimeout(400); await follow(p, null); }
  R.say(pat, 'send2');   // request 88: the line says what's typed; Send has its own cue
  // SILENCE (chat take, Dec 13: 4.0-5.4 s gaps): a tap before a phone switch, or before a result, waits for that result,
  // not the kit's fixed 2 s; the settle and the next phone's 1.2 s hold follow as before.
  if (RECORD) R.afterNextTap(() => has(p, MSG));
  await R.quick(pat, p.locator('#send-btn'));
  await has(p, MSG);
  // CHAT-LIST-DAY: the thread's date lines say days the same way as the Chats list (they read "Wed, Dec 9", "Thu, Dec 10").
  assert.deepEqual((await p.locator('#cmsgs .chat-day-sep').allInnerTexts()).slice(-4).map((t) => t.trim().toUpperCase()), ['SUNDAY', 'TUESDAY', 'YESTERDAY', 'TODAY']);
  await R.settle();
  // CHAT-LESSON-LOADIN-TRUTH (the bandleader, Dec 24): Update gig was ringed and never tapped, so Home said 6:00 PM on
  // both phones after a message about 5:30. Now Pat taps it, the sheet takes 5:30 PM from the message, and Pat saves.
  const upd = bubble(p, MSG).locator('.gc-chat-update');
  await upd.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(flat(await upd.innerText()), 'Update gig');
  R.say(pat, 'update');
  // "Your message" rings the message; the ring moves to Update gig as "To change" starts, and the tap lands on "gig".
  if (RECORD) await R.spot(pat, bubble(p, MSG));
  await untilWordAt(R, 'update', ' To change');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-gc .gc-save', { state: 'visible' }); await p.waitForTimeout(600); });
  await R.tap(pat, upd, 'Update gig');
  await p.waitForSelector('#oot-gc .gc-save', { state: 'visible' });
  const lf = p.locator('#oot-gc .gc-f[data-k="loadin"]'), save = p.locator('#oot-gc .gc-save');
  assert.equal(await lf.inputValue(), MSG_LOADIN, 'the sheet takes the new load-in from the message');
  // NOTICE-ONCE (take-31 review): the preview said the change twice ("Load-in changed: 6:00 PM → 5:30 PM", then
  // "Load-in: 6:00 PM → 5:30 PM"); now once.
  const preview = p.locator('#oot-gc .gc-preview');
  assert.match(flat(await preview.innerText()), /^Harbor Street Band Load-in changed: 6:00 PM → 5:30 PM “Bring long cables!” Goes to 4: /);
  assert.equal(await p.locator('#oot-gc .gc-preview .ns-line').count(), 0, 'NOTICE-ONCE: no second line repeating the headline');
  assert.equal(await p.locator('#oot-gc .gc-who-box input:checked').count(), 4, 'all four bandmates ticked');
  assert.equal(flat(await save.innerText()), 'Save and notify 4');
  await R.settle();
  R.say(pat, 'saveit');
  // "Load-in now reads 5:30 PM" rings the field; take-31 review: the preview is ringed and named before Save (it went by
  // unnamed). Then Save and notify 4 has its own line, ringed and tapped on "4".
  // Chat take-41 review: the ring on the preview jumped the sheet 272 px in a frame; the sheet glides there first, the
  // load-in's ring moving with it (footage only, page code; a person would swipe).
  // Take-42 review: the glide stopped at the preview, so Save and notify 4's ring jumped the sheet 40 px; it glides on to
  // Save (just below the preview), both in view. Take-43 review: the load-in's ring, carried up with its field, rode over
  // the sheet's title and off the top; the ring now rides in with the preview instead (it's the next thing ringed).
  await RR.along(pat, 'saveit', [[lf, 'Load-in'], [preview, 'The preview', () => glide(p, save, { ring: preview, margin: 16, ms: 600 })]]);
  R.say(pat, 'savego');
  const saved = p.locator('#app-toast').filter({ hasText: /^Change saved — notice sent to 4/ });
  if (RECORD) R.afterNextTap(() => saved.waitFor({ state: 'visible', timeout: 10000 }));   // a toast tap: its line starts as it's up
  await R.tap(pat, save, 'Save and notify 4');
  await saved.waitFor({ state: 'visible', timeout: 10000 });
  // The change posts its own card to Band Chat ("📌 Gig updated"): named in its own line, never left unexplained.
  const card = p.locator('#cmsgs [id^="msg-"]', { hasText: '📌 Gig updated' }).last();
  await card.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(flat(await card.innerText()), /📌 Gig updated — Pier Street Social \(Sat, Dec 19\): Load-in: 6:00 PM → 5:30 PM/);
  // TIME-NOWRAP (take-31 review: "→ 5:30 / PM" wrapped): each time on the card keeps its AM/PM.
  assert.match(await card.innerText(), /6:00\u00a0PM → 5:30\u00a0PM/);
  // UPDATE-GIG-DONE (take-31 review): the gig now reads what the message says, so Update gig has gone from it.
  await bubble(p, MSG).locator('.gc-chat-update').waitFor({ state: 'detached', timeout: 10000 });
  R.say(pat, 'saved');
  // The green note is ringed while it's named, and is up to the line's end.
  if (RECORD) await R.spot(pat, saved);
  await R.until(1, 0);
  if (RECORD) assert.ok(await saved.isVisible(), 'TOAST-HELD: the green note is up while it is named');
  // Take-31 review: the note covered the card while the card was named. Now the card's line waits for the note to go,
  // then the whole card is ringed, at least 1.5 s.
  await p.waitForFunction(() => { const t = document.getElementById('app-toast'); return !t || t.style.display === 'none' || getComputedStyle(t).opacity === '0'; }, null, { timeout: 15000 });
  if (RECORD) await p.waitForTimeout(350);   // its fade has ended
  R.say(pat, 'savedcard');
  const cardFree = await card.evaluate((el) => { const r = el.getBoundingClientRect(), t = document.getElementById('app-toast'); if (!t || getComputedStyle(t).display === 'none' || getComputedStyle(t).opacity === '0') return true; const q = t.getBoundingClientRect(); return q.bottom <= r.top || q.top >= r.bottom || q.right <= r.left || q.left >= r.right; });
  assert.ok(cardFree, 'TOAST-CLEAR: nothing covers the Gig updated card while it is named');
  if (RECORD) { await R.spot(pat, card); await Promise.all([R.until(1, 0), p.waitForTimeout(1500)]); await p.waitForTimeout(400); await R.unspot(pat); }
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam reacts. ──
  // CHAT-LESSON-LOADIN-TRUTH: Sam's Home has the change notice and the gig's new load-in before Sam's part starts.
  const samNotice = sp.locator('#oot-home-notices');
  await sp.waitForFunction(() => /Load-in changed/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 20000 });
  assert.match(flat(await samNotice.innerText()), /^NEEDS MY ATTENTION 1 Harbor Street Band: Load-in changed: 6:00 PM → 5:30 PM Pier Street Social/);
  await homeAgrees(sp, 'Sam');
  // The notice's and the message's in-app banners have gone before Sam's phone is shown (the notice they leave is named).
  if (RECORD) await bannerSettled(sp);
  // Sam's in-app note of the change ("Harbor Street Band: Load-in changed…") has gone too: never hidden, waited for.
  if (RECORD) await sp.waitForFunction(() => { const t = document.getElementById('app-toast'); return !t || t.style.display === 'none' || getComputedStyle(t).opacity === '0'; }, null, { timeout: 15000 });
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // VIDEO-DRIFT (take 23 abort): the kit's splice needs ~1.2 s after a segment's start, so this stays 1.2 s
  // Take-31 review: the Needs my attention item is "a banner … on Home", as change-gig and the setlist lessons say it.
  R.say(sam, 'react');   // Sam's phone, then the banner and the gig card's "Load-in 5:30 PM", each ringed on its words
  // Request 480 (R4) asked for the card's own title ("Needs my attention"); the bandleader's standing wording rule
  // (tutorial-richrules: "a banner shows up on Home", never the sheet's own title) wins, so the wording stays.
  assert.match(flat(await samNotice.innerText()), /NEEDS MY ATTENTION/i);
  await RR.along(sam, 'react', [[samNotice, 'a banner'], [sp.locator('#oot-twin .oot-pill-gig'), "The gig's load-in"]]);
  // Request 161: the red dot on Chat, ringed about 1.5 s.
  const samDot = sp.locator('#tb-chat .tact-dot');
  await samDot.waitFor({ state: 'visible', timeout: 15000 });
  R.say(sam, 'dot');
  // Take-24 review: the Chat tab's ring blinked off and on between this line and the next (which taps it); kept up.
  if (RECORD) { await R.spot(sam, sp.locator('#tb-chat')); await Promise.all([R.until(1, 0), sp.waitForTimeout(1500)]); await sp.waitForTimeout(400); }
  R.say(sam, 'react2');
  if (RECORD) R.afterNextTap(async () => { await sp.locator('#chat-threads .chat-band-row .chat-thread-art > div', { hasText: /^2$/ }).waitFor({ state: 'visible', timeout: 15000 }); await sp.waitForTimeout(600); });
  await R.quick(sam, sp.locator('#tb-chat'));
  await sp.waitForSelector('#chat-threads .chat-band-row', { state: 'visible' });
  // Take-24 review: the photos are there on the first frame of Chat (no initials that turn into photos later).
  { const noPhoto = () => sp.$$eval('#chat-threads .chat-member-row', (rs) => rs.filter((r) => !r.querySelector('.chat-thread-art img')).length);
    const first = await noPhoto(); await sp.waitForTimeout(RECORD ? 0 : 2500); const later = await noPhoto();
    console.log('[TUT-H chat rows without a photo, first and later]', first, later);
    assert.equal(first, later, 'TAKE-24: every photo Sam\'s Chat will show is there when it opens'); }
  // LOADIN-TRUTH: two new messages for Sam: Pat's and the change's own "📌 Gig updated" card.
  const samBandBadge = sp.locator('#chat-threads .chat-band-row .chat-thread-art > div', { hasText: /^2$/ });
  await samBandBadge.waitFor({ state: 'visible', timeout: 15000 });
  R.say(sam, 'bandnew');
  await R.showEach(sam, [samBandBadge], 1500);
  R.say(sam, 'react3');
  if (RECORD) R.afterNextTap(() => has(sp, MSG));
  await R.quick(sam, sp.locator('#chat-threads .chat-band-row .chat-thread-open'));
  await has(sp, MSG);
  R.say(sam, 'there');   // said once the message is on screen (it was said before the tap)
  // Chat take-21 review: nothing was ringed under "Here's Pat's message about load-in."; the message is ringed through
  // the line, and the ring moves straight to the tap on it.
  if (RECORD) await R.spot(sam, bubble(sp, MSG));
  // The thread redraws once as Sam's read receipt saves; a person's tap a moment later lands on the settled message.
  await sp.waitForTimeout(1200);
  if (RECORD) await R.spot(sam, bubble(sp, MSG));   // the same place, on the redrawn message
  await R.until(1, 0); await P.hold(sam, 400);
  R.say(sam, 'press');   // review (Dec 14): said as Sam's tap on Sam's phone, one line for each of the two taps
  let reacted = false, said = false;
  for (let i = 0; i < 4 && !reacted; i++) {
    const thumb = sp.locator('[id^="emoji-picker-"] button', { hasText: '👍' }).first();
    // Chat take-21 review: 3 s of still picker; it holds 0.4 s once it's up (not the kit's 2 s), then the line's end.
    if (RECORD) R.afterNextTap(() => thumb.waitFor({ state: 'visible', timeout: 1500 }).then(() => sp.waitForTimeout(400), () => {}));
    await R.quick(sam, bubble(sp, MSG).locator('div[style*="backdrop-filter"]').first());
    try {
      await thumb.waitFor({ state: 'visible', timeout: 1500 });
      if (!said) {
        said = true;
        await R.until(1, 0); await P.hold(sam, 300);
        // Rich's rule: the whole row, named and ringed in order: six reactions, then Hide and Select (no Delete on a bandmate's text).
        const row = sp.locator('[id^="emoji-picker-"] button');
        const names = await row.evaluateAll((bs) => bs.map((b) => b.innerText.replace(/\s+/g, ' ').trim()));
        assert.deepEqual(names.map((n) => n.replace(/^✓\s*/, '')), ['👍', '❤️', '😂', '🔥', '🎸', '👏', 'Hide', 'Select'], 'the reaction row: ' + names.join(' | '));
        R.say(sam, 'thumb');   // request 160: the row is not read out
      }
      if (RECORD) R.afterNextTap(() => sp.waitForFunction(() => /👍\s*1/.test(document.getElementById('cmsgs').innerText), null, { timeout: 10000 }));
      await R.quick(sam, thumb); reacted = true;
    } catch (e) { if (e.code === 'ERR_ASSERTION') throw e; await sp.waitForTimeout(400); }
  }
  await sp.waitForFunction(() => /👍\s*1/.test(document.getElementById('cmsgs').innerText), null, { timeout: 10000 });
  await R.settle();
  R.seg.end(g, sam);

  // ── Pat sees who read it. ──
  // Chat take-21 review: the eye was already green when Pat's phone appeared, and Sam's 👍 1 went unnamed. The line
  // says what's there ("Sam's thumbs up shows, and the eye is green"), each ringed on its words; the eye's ring stays up
  // into the next line (it dropped 0.7 s between them), and the tap on it lands on "eye" (it came 0.22 s after).
  await p.waitForFunction(() => { const e = Array.from(document.querySelectorAll('#cmsgs .seen-eye')).pop(); return e && /#06d6a0/.test(e.innerHTML); }, null, { timeout: 15000 });
  await p.waitForFunction(() => /👍\s*1/.test(document.getElementById('cmsgs').innerText), null, { timeout: 10000 });
  const eye = bubble(p, MSG).locator('.seen-eye');
  const thumbChip = bubble(p, MSG).locator('button', { hasText: /^👍 1$/ });
  await thumbChip.waitFor({ state: 'visible', timeout: 10000 });
  await eye.waitFor({ state: 'visible', timeout: 10000 });
  g = R.seg.start(pat, 'pat');
  // Take-31 review: the phone changed 1.7–2.0 s before its line. The 1.2 s splice hold is for a phone's first segment
  // (its start marker); a later one has only the kit's 0.5 s pre-roll, so this hold keeps the line within 1 s of it.
  await P.hold(pat, 350);
  R.say(pat, 'seen');
  await untilWordAt(R, 'seen', " Sam's thumbs", -0.05);
  if (RECORD) await R.spot(pat, thumbChip);
  await untilWordAt(R, 'seen', ' and the eye', 0.05);
  if (RECORD) await R.spot(pat, eye);
  await R.until(1, 0); await P.hold(pat, 400);
  R.say(pat, 'who');
  R.commit();   // the eye is still ringed: the voice starts now
  // As P.tap does (tutorial-action.mjs): the mark goes down on the eye 0.3 s before "eye" ends (__premark, footage
  // only), and the press follows 0.12 s later.
  // Take-27 review: the eye's tap was +0.14 s, at the limit; the mark now goes down 0.4 s before "eye" ends.
  if (RECORD) { await R.untilWords(-0.4); const b = await eye.boundingBox(); await p.evaluate(([x, y]) => window.__premark && window.__premark(x, y), [b.x + b.width / 2, b.y + b.height / 2]); await p.waitForTimeout(120); }
  await eye.click();
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  if (RECORD) await R.unspot(pat);
  assert.match(flat(await p.innerText('#app-confirm')), /^Read by Seen by: Sam Okafor Not yet: /, 'TRUTH: the box is "Read by", Sam has seen it, the others not yet');
  // READ-BY: something to read, not a decision: one OK button, no bin, no Cancel (it had a red DELETE button and a bin).
  assert.deepEqual([await p.innerText('#app-confirm-ok'), await p.isVisible('#app-confirm-cancel'), await p.isVisible('#app-confirm-icon')], ['OK', false, false]);
  R.say(pat, 'ok');   // "Read by: Sam Okafor has seen it; others, not yet. To close it, tap OK.", the box ringed while it's said
  // Chat take-21 review: the box was ringed 3 frames, then OK through "Seen by: Sam Okafor". The box stays ringed until
  // "Okafor." ends; then OK, tapped as "OK" ends.
  if (RECORD) await R.spot(pat, p.locator('#app-confirm-card'));
  await untilWordAt(R, 'ok', ' To close');
  if (RECORD) R.afterNextTap(() => p.waitForSelector('#app-confirm', { state: 'hidden' }));
  if (RECORD && R.earlyNextTap) R.earlyNextTap(0.08);   // take-28 review: OK landed +0.17 s; a little earlier
  await R.quick(pat, p.locator('#app-confirm-ok'));
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam sends Pat a direct message. ──
  g = R.seg.start(sam, 'sam');
  // Take-31 review: the phone changed 1.7–2.0 s before its line. The 1.2 s splice hold is for a phone's first segment
  // (its start marker); a later one has only the kit's 0.5 s pre-roll, so this hold keeps the line within 1 s of it.
  await P.hold(sam, 350);
  R.say(sam, 'go3'); await R.until(1, 0.3);   // Rich, request 84: the scene change's reason, on the new screen
  R.say(sam, 'dm');
  assert.match(flat(await sp.locator('#chat-thread-screen .chat-back-btn').first().innerText()), /^Chats$/);
  // Take-31 review: 3.5 s of still list after this tap; it holds 0.6 s once the list is up, then the settle.
  if (RECORD) R.afterNextTap(async () => { await sp.waitForSelector('#chat-threads .chat-member-row', { state: 'visible' }); await sp.waitForTimeout(600); });
  await R.quick(sam, sp.locator('#chat-thread-screen .chat-back-btn').first());
  await sp.waitForSelector('#chat-threads .chat-member-row');
  assert.equal(await sp.locator('#chat-threads .chat-member-row').count(), 4, 'Sam sees their four bandmates');
  const patRow = sp.locator('#chat-threads .chat-member-row', { hasText: 'Pat Rivera' });
  await R.settle();
  R.say(sam, 'dmname');
  // Chat take-21 review: 2.9 s of still thread after this tap; it holds 0.6 s once it's up, then the settle.
  if (RECORD) R.afterNextTap(async () => { await sp.waitForSelector('#chat-thread-screen', { state: 'visible' }); await sp.waitForTimeout(600); });
  await R.quick(sam, patRow.locator('.chat-thread-open'));
  await sp.waitForSelector('#chat-thread-screen', { state: 'visible' });
  assert.match(flat(await sp.innerText('#chat-thread-screen')), /Pat Rivera/);
  // DM-SUB-FIT (take-31 review: "Private conversation · Harbor Street B…" was cut off): the whole line shows.
  assert.equal(await sp.innerText('#thread-sub'), 'Private · Harbor Street Band');
  assert.ok(await sp.$eval('#thread-sub', (e) => e.scrollWidth <= e.clientWidth + 1), 'DM-SUB-FIT: the subtitle is not cut off');
  await R.settle();
  R.say(sam, 'dmsend');
  if (RECORD) await R.spot(sam, sp.locator('#cin'));   // take-21 review: the box is ringed while it's typed in and said
  await typePaced(R, sam, '#cin', DM);   // 0.8: on a busy machine the full line ran 0.01 s over (Dec 14)
  await R.showEach(sam, [sp.locator('#cin')]);
  R.say(sam, 'dmsend2');
  if (RECORD) R.afterNextTap(() => has(sp, DM));
  await R.quick(sam, sp.locator('#send-btn'));
  await has(sp, DM);
  await R.settle();
  R.seg.end(g, sam);
  // PARK (coordinator, Dec 13, option A): two takes ran Sam's file 8.4 and 8.7 s past its clock (checkRoll allows 8) while
  // Sam idled ~30 s on a live thread. After Sam's last scene, a still, opaque cover with animations paused; the app stays
  // live underneath, so Sam's copy of the reply is still checked on Sam's screen. Footage-only (page.evaluate), never cut in;
  // VIDEO-DRIFT still guards sync.
  // Off camera, Sam leaves Chat for Home (request 162: Pat's reply then lights the dot on Chat).
  await J.openTab(sp, 'home', '#home-menu-btn');
  if (RECORD) await sp.evaluate(() => {
    const st = document.createElement('style'); st.id = 'oot-park-style'; st.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}';
    const d = document.createElement('div'); d.id = 'oot-park'; d.style.cssText = 'position:fixed;inset:0;background:#0a1020;z-index:2147483647;pointer-events:none';
    document.head.appendChild(st); document.body.appendChild(d);
  });

  // ── Pat replies; the tip over the live screen. ──
  // Review (Dec 14): Sam's message banner sat over Pat's header unmentioned; off camera, it has gone first.
  await p.waitForFunction(() => /Can I borrow your tuner/.test((document.getElementById('chat-threads') || {}).innerText + ((document.getElementById('app-banner') || {}).innerText || '')), null, { timeout: 15000 }).catch(() => {});
  if (RECORD) await bannerSettled(p);
  g = R.seg.start(pat, 'pat');
  // Take-31 review: the phone changed 1.7–2.0 s before its line. The 1.2 s splice hold is for a phone's first segment
  // (its start marker); a later one has only the kit's 0.5 s pre-roll, so this hold keeps the line within 1 s of it.
  await P.hold(pat, 350);
  R.say(pat, 'reply');
  // Chat take-21 review: 2.8 s of still list after this tap; it holds 0.6 s once Sam's message shows, then the settle.
  if (RECORD) R.afterNextTap(async () => { await p.waitForFunction(() => /Can I borrow your tuner/.test((document.getElementById('chat-threads') || {}).innerText || ''), null, { timeout: 15000 }); await p.waitForTimeout(600); });
  assert.match(flat(await p.locator('#chat-thread-screen .chat-back-btn').first().innerText()), /^Chats$/);
  await R.quick(pat, p.locator('#chat-thread-screen .chat-back-btn').first());
  const samRow = p.locator('#chat-threads .chat-member-row', { hasText: 'Sam Okafor' });
  await p.waitForFunction(() => /Can I borrow your tuner/.test((document.getElementById('chat-threads') || {}).innerText || ''), null, { timeout: 15000 });
  assert.equal(flat(await samRow.innerText()).replace(/^(SO )?1 Sam Okafor \d{1,2}:\d\d [AP]M /, ''), DM, 'one unread, from Sam, with its first words');
  assert.match(flat(await samRow.innerText()), /^(SO )?1 Sam Okafor /);
  // CHAT-LIST-TIME (take-40 review): the list read "10:40 AM" (the emulator's own clock) beside bubbles that say 6:20 PM.
  // Today's rows say the time their message shows.
  assert.match(await listWhen('Sam Okafor'), /^6:2\d PM$/, 'CHAT-LIST-TIME: Sam\'s row says the DM\'s own time');
  assert.match(await bandRow.locator('.chat-thread-time').innerText(), /^6:2\d PM$/, 'CHAT-LIST-TIME: Band Chat says its message\'s time');
  // (Chats are listed in roster order, not by the newest message: the line says where the new one is by its red 1.)
  await R.settle();
  // Request 162: the red 1 on Sam's chat ringed, then tapped.
  R.say(pat, 'replyopen');
  await R.showEach(pat, [samRow.locator('.chat-thread-art > div', { hasText: /^1$/ })], 1500);
  R.say(pat, 'replyopen2');
  if (RECORD) R.afterNextTap(async () => { await has(p, DM); await p.waitForTimeout(600); });
  await R.quick(pat, samRow.locator('.chat-thread-open'));
  await has(p, DM);
  R.say(pat, 'replysend');
  if (RECORD) await R.spot(pat, p.locator('#cin'));   // take-21 review: the box is ringed while it's typed in and said
  // Filming blocker (Dec 23): at a fixed 60 ms a key the reply was still being typed 0.03 s after the line ended; it is
  // paced key by key now (typePaced), to end 0.6 s before the words do.
  await typePaced(R, pat, '#cin', REPLY);
  await R.showEach(pat, [p.locator('#cin')]);
  R.say(pat, 'replysend2');
  if (RECORD) R.afterNextTap(() => has(p, REPLY));
  await R.quick(pat, p.locator('#send-btn'));
  await has(p, REPLY);
  await settleShort();   // DEAD-AIR (chat take 3, Dec 13): a short tap line, then 0.8 s, not 2 s
  R.seg.end(g, pat);

  // ── Request 162: Sam's phone: the red dot on Chat means Pat replied. ──
  if (RECORD) await sp.evaluate(() => { for (const id of ['oot-park', 'oot-park-style']) { const e = document.getElementById(id); if (e) e.remove(); } });
  await sp.locator('#tb-chat .tact-dot').waitFor({ state: 'visible', timeout: 15000 }).catch(async (e) => {   // what Sam's phone held, in the failure itself
    throw new Error('no red dot on Sam\'s Chat: ' + JSON.stringify(await sp.evaluate(() => ({ tab: document.querySelector('.sc.on').id, marks: lastReadTs, unread: unreadCounts, last: msgs.slice(-4).map((m) => [m.txt, m.who === ME ? 'Sam' : 'bandmate', _ootMsgSecs(m), m.seenBy || []]) }))) + ' | ' + e.message.split('\n')[0]);
  });
  // NO-SPLASH (take 5, Dec 14): with the shorter holds, Pat's reply's 5 s in-app banner was still over Sam's phone at
  // the phone change. Off camera, it has gone before Sam's part starts (the red dot it leaves is the point).
  if (RECORD) await bannerSettled(sp);
  await homeAgrees(sp, 'Sam');   // LOADIN-TRUTH: back on Home, the card still reads the message's 5:30 PM
  g = R.seg.start(sam, 'sam');
  // Take-31 review: the phone changed 1.7–2.0 s before its line. The 1.2 s splice hold is for a phone's first segment
  // (its start marker); a later one has only the kit's 0.5 s pre-roll, so this hold keeps the line within 1 s of it.
  await P.hold(sam, 350);
  // Take-27 review: "…back on Home." rings the Home tab as it's said; the next line's Chat ring takes over from it.
  R.say(sam, 'sam3');
  // Request 480 (R4, 2:29): Home's ring stayed up into the line about Chat's dot; Home is no longer ringed.
  await R.until(1, 0.5);   // its caption is up at least 1.5 s (1.40 s at 0.3, Dec 13)
  R.say(sam, 'sam4');
  // Take-24 review: the Chat tab's ring blinked off and on between this line and the next (which taps it); kept up.
  if (RECORD) { await R.spot(sam, sp.locator('#tb-chat')); await Promise.all([R.until(1, 0), sp.waitForTimeout(1500)]); await sp.waitForTimeout(400); }
  R.say(sam, 'sam5');
  const patRow2 = sp.locator('#chat-threads .chat-member-row', { hasText: 'Pat Rivera' });
  const patBadge = patRow2.locator('.chat-thread-art > div', { hasText: /^1$/ });
  if (RECORD) R.afterNextTap(async () => { await patBadge.waitFor({ state: 'visible', timeout: 15000 }); await sp.waitForTimeout(300); });
  await R.quick(sam, sp.locator('#tb-chat'));
  await patBadge.waitFor({ state: 'visible', timeout: 15000 });
  // Language review: the red 1 is named once it's on screen (sam6), ringed while said, then tapped on the line's end.
  R.say(sam, 'sam6');
  // Chat take-21 review: the red 1 stayed ringed past its words, the row's ring came up in silence and the tap landed
  // 1.78 s after "it". The red 1 is ringed while "Your name, Pat Rivera, has a red 1" is said, the ring moves to the row
  // as "1." ends, and the tap lands as "it" ends: as P.tap does (tutorial-action.mjs), the mark goes down on the row
  // 0.3 s before the words end (__premark, footage only) and the press follows 0.12 s later.
  // Take-24 review: "Your name, Pat Rivera" was said with only the badge ringed. Now the row is ringed from the line's
  // start ("Your name, Pat Rivera"), the badge as "a" ends ("red 1"), and the row again as "1." ends, into the tap.
  // Take-25 review: the row was up only 0.77 s before the tap (0.13 s early). The mark now goes down 0.1 s before
  // the words end, so the press lands on "it" and the row is up about 1 s first.
  const patOpen = patRow2.locator('.chat-thread-open');
  // Take-27 review: the badge's ring came up only after "red 1" was said and flicked back 0.3 s later.
  if (RECORD) await R.spot(sam, patRow2);
  // Take-28 review: the tap landed +0.19 s late and the row led it by only 1.07 s, and a badge-only ring would be up
  // under 0.3 s (a flick). Now the row, which holds the red 1, stays ringed for the whole line (~2.8 s before the tap),
  // and the mark goes down 0.25 s before "it" ends.
  void patBadge;
  if (RECORD) { await R.untilWords(-0.25); const b = await patOpen.boundingBox(); await sp.evaluate(([x, y]) => window.__premark && window.__premark(x, y), [b.x + b.width / 2, b.y + b.height / 2]); await sp.waitForTimeout(120); }
  await patOpen.click();
  await has(sp, REPLY);
  if (RECORD) await R.unspot(sam);
  await R.settle();
  // CHAT-CUT (coordinator, Dec 13): no search section here (finding an old text is its own task: TUT-RECUT chat-search).
  // The closing line names the next lesson (announcements have their own: TUT-RECUT 24).
  // Wording review (Dec 23): Pat's reply is quoted as it reads, and ringed while it's said; Next rings nothing.
  R.say(sam, 'gotit');
  await R.show(sam, bubble(sp, REPLY));
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await sender.close?.(); sender = null;
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  // CHAT-ROLL (coordinator, Dec 13; this lesson only): three takes ran Sam's file 8.4-8.7 s past its clock at loads from
  // 2 to 6, parked or not, while Pat's ran 2.2 s. The kept take's VIDEO-DRIFT markers agreed (Sam's three within 0.02 s,
  // shifted 7.99 s), so Sam's scenes are in sync and the extra length is file, not drift. Sam's tail allowance is 12 s
  // here (checkRoll's is 8); the start check (no more than 1.5 s short) is unchanged, and VIDEO-DRIFT in the cut still
  // guards sync. The take is kept before the check, so a failure can still be read with recut-kept.mjs.
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  // Request 162 (Dec 13) ends the lesson on Sam's phone, so now Pat's phone idles to the end: two takes ran Pat's file
  // 8.1 and 8.2 s past its clock, and the second take's VIDEO-DRIFT markers agreed within 0.06 s on both phones (re-cut
  // of the kept take). The same 12 s tail allowance now applies to both phones; the start check is unchanged.
  if (RECORD) for (const [who, s, file] of [['Pat', pat, vp], ['Sam', sam, vs]]) {
    const got = Number(String(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file])).trim());
    const want = (closedAt - s.t0) / 1000;
    console.log(`ROLL video=${got.toFixed(1)}s clock=${want.toFixed(1)}s (${who}, 12 s tail allowed)`);
    assert.ok(got > want - 1.5 && got < want + 12, `${who}'s video (${got.toFixed(1)} s) starts with its clock (${want.toFixed(1)} s)`);
  }
  if (RECORD) console.log('[TUT-H cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
