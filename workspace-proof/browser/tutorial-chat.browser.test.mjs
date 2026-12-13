// Browser story TUT-H (VID-4f; recut TUT-RECUT 23): the lesson "Text the band, or one bandmate", on two phones, in
// template 2. Harbor Street Band has its five people, its logo and band photo, and Pat's, Sam's and Ed's profile photos
// (their faces show in Chat). Announcements left this lesson for their own ("Post an announcement").
// Pat: Chat → the band's chat → a message → send. Sam: the band chat → tap the message → 👍. Pat: the eye under the
// message turns green → tap → Seen by Sam. Sam: Chat → Pat's name → a direct message. Pat: Chat shows it → open → reply.
// Looking for an old text: Chat ⋮ → Search chats → a word → a result. The last line names the next lesson.
//
// It also proves READ-BY: the Read by dialog had a bin and a red DELETE button; now it has one OK button.
//
// OOT_RECORD_TUTORIAL=1 records it. With OOT_TUTORIAL_OUT=<dir> the cut goes to <dir>/chat/ (a trial: tutorials/chat.mp4
// is left alone); without it, to docs/.../samples/tutorials/chat/ and, with narration, tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed from Pat's phone to Sam's, Ed's, Jo's and Dana's by the test (a person would text
//     them), off camera; Ed, Jo and Dana join on phones that are closed straight after;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), and the badges and
//     zoom added in the cut (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK } from './tutorial-kit.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { walkMenu } from './tutorial-calfind.mjs';
import { artShows } from './tutorial-paced.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('chat', { v2: true });
const MSG = 'Load-in is 5:30 on Friday. Bring the long cables!';
const DM = 'Can I borrow your tuner on Friday?';
const REPLY = 'Sure, it\'s in my gig bag.';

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

const bubble = (page, text) => page.locator('#cmsgs [id^="msg-"]', { hasText: text }).last();
const has = (page, text) => page.waitForFunction((t) => (document.getElementById('cmsgs') || {}).innerText.includes(t), text, { timeout: 15000 });

test('TUT-H Band chat and direct messages: Pat posts to the band, Sam reacts, Pat sees who read it; Sam sends Pat a direct message and Pat replies', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  // Off camera: Harbor Street Band and its four musicians, through the app's own screens.
  const pat = await J.phone('TUTH-pat', [], L.INIT, L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTH-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);   // its clock starts at its first frame (tutorial-roll.mjs)
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init: clockScript(CLOCK) });
  // The clock reads Thursday evening (template 2).
  assert.match(await p.evaluate(() => new Date().toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' })), /^Thursday 6:2\d PM$/);
  await J.openTab(sp, 'chat', '#chat-threads .chat-band-row');
  await J.openTab(p, 'home', '#home-menu-btn');
  // Footage: Home has painted before the clip starts (it opened on Mates for a moment otherwise).
  await p.waitForSelector('#oot-twin', { state: 'visible' });
  await artShows(p);   // rule 7: the band's logo and photo on every filmed Home
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Pat posts to the band. ──
  let g = R.seg.start(pat, 'pat');
  R.say(pat, 'hook');
  await R.quick(pat, p.locator('#tb-chat'));
  await p.waitForSelector('#chat-threads .chat-band-row');
  const bandRow = p.locator('#chat-threads .chat-band-row');
  assert.equal(flat(await bandRow.innerText()), 'Band Chat Group · all members');
  await R.settle();
  R.say(pat, 'open');
  await R.quick(pat, bandRow.locator('.chat-thread-open'));
  await p.waitForSelector('#chat-thread-screen', { state: 'visible' });
  assert.match(flat(await p.innerText('#chat-thread-screen')), /Everyone in the band · 5 members/);
  await R.settle();
  R.say(pat, 'send');
  await R.spot(pat, p.locator('#cin'));
  await R.type(pat, '#cin', MSG);
  await R.unspot(pat);
  await R.showEach(pat, [p.locator('#cin')]);   // Rich, Dec 13: what was typed, held and ringed, before Send
  await R.quick(pat, p.locator('#send-btn'));
  await has(p, MSG);
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam reacts. ──
  g = R.seg.start(sam, 'sam');
  R.say(sam, 'react');
  await R.quick(sam, sp.locator('#chat-threads .chat-band-row .chat-thread-open'));
  await has(sp, MSG);
  // The thread redraws once as Sam's read receipt saves; a person's tap a moment later lands on the settled message.
  await sp.waitForTimeout(1200);
  await R.settle();
  R.say(sam, 'press');
  let reacted = false, said = false;
  for (let i = 0; i < 4 && !reacted; i++) {
    await R.quick(sam, bubble(sp, MSG).locator('div[style*="backdrop-filter"]').first());
    const thumb = sp.locator('[id^="emoji-picker-"] button', { hasText: '👍' }).first();
    try {
      await thumb.waitFor({ state: 'visible', timeout: 1500 });
      if (!said) { await R.settle(); R.say(sam, 'thumb'); said = true; }
      await R.quick(sam, thumb); reacted = true;
    } catch (e) { await sp.waitForTimeout(400); }
  }
  await sp.waitForFunction(() => /👍\s*1/.test(document.getElementById('cmsgs').innerText), null, { timeout: 10000 });
  await R.settle();
  R.seg.end(g, sam);

  // ── Pat sees who read it. ──
  g = R.seg.start(pat, 'pat');
  R.say(pat, 'seen');
  await p.waitForFunction(() => { const e = Array.from(document.querySelectorAll('#cmsgs .seen-eye')).pop(); return e && /#06d6a0/.test(e.innerHTML); }, null, { timeout: 15000 });
  await p.waitForFunction(() => /👍\s*1/.test(document.getElementById('cmsgs').innerText), null, { timeout: 10000 });
  const eye = bubble(p, MSG).locator('.seen-eye');
  await R.show(pat, eye);
  await R.settle();
  R.say(pat, 'who');
  await R.quick(pat, eye);
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm')), /Seen by: Sam Okafor/);
  await R.show(pat, p.locator('#app-confirm-card'), 0.95);
  // READ-BY: something to read, not a decision: one OK button, no bin, no Cancel (it had a red DELETE button and a bin).
  assert.deepEqual([await p.innerText('#app-confirm-ok'), await p.isVisible('#app-confirm-cancel'), await p.isVisible('#app-confirm-icon')], ['OK', false, false]);
  await R.settle();
  R.say(pat, 'ok');
  await R.quick(pat, p.locator('#app-confirm-ok'));
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam sends Pat a direct message. ──
  g = R.seg.start(sam, 'sam');
  R.say(sam, 'dm');
  await R.quick(sam, sp.locator('#chat-thread-screen .chat-back-btn').first());
  await sp.waitForSelector('#chat-threads .chat-member-row');
  assert.equal(await sp.locator('#chat-threads .chat-member-row').count(), 4, 'Sam sees his four bandmates');
  const patRow = sp.locator('#chat-threads .chat-member-row', { hasText: 'Pat Rivera' });
  await R.settle();
  R.say(sam, 'dmname');
  await R.quick(sam, patRow.locator('.chat-thread-open'));
  await sp.waitForSelector('#chat-thread-screen', { state: 'visible' });
  assert.match(flat(await sp.innerText('#chat-thread-screen')), /Pat Rivera/);
  await R.settle();
  R.say(sam, 'dmsend');
  await R.type(sam, '#cin', DM);
  await R.showEach(sam, [sp.locator('#cin')]);
  await R.quick(sam, sp.locator('#send-btn'));
  await has(sp, DM);
  await R.settle();
  R.seg.end(g, sam);

  // ── Pat replies; the tip over the live screen. ──
  g = R.seg.start(pat, 'pat');
  R.say(pat, 'reply');
  await R.quick(pat, p.locator('#chat-thread-screen .chat-back-btn').first());
  const samRow = p.locator('#chat-threads .chat-member-row', { hasText: 'Sam Okafor' });
  await p.waitForFunction(() => /Can I borrow your tuner/.test((document.getElementById('chat-threads') || {}).innerText || ''), null, { timeout: 15000 });
  assert.match(flat(await samRow.innerText()), /^(SO )?1 Sam Okafor \d\d:\d\d [AP]M Can I borrow your tuner on Friday\?$/, 'one unread, from Sam, with its first words');
  await R.settle();
  R.say(pat, 'replyopen');
  await R.quick(pat, samRow.locator('.chat-thread-open'));
  await has(p, DM);
  await R.settle();
  R.say(pat, 'replysend');
  await R.type(pat, '#cin', REPLY);
  await R.showEach(pat, [p.locator('#cin')]);
  await R.quick(pat, p.locator('#send-btn'));
  await has(p, REPLY);
  await has(sp, REPLY);
  await R.settle();
  // Search: Chat ⋮ → Search chats → a word → a result → the message in its chat.
  R.say(pat, 'tip');
  await R.quick(pat, p.locator('#thread-more'));
  const srch = p.locator('#chat-action-sheet .ct-search');
  await srch.waitFor({ state: 'visible', timeout: 10000 });
  const items = p.locator('#chat-action-sheet .songs-sheet-btn');
  const labels = await items.evaluateAll((els) => els.map((e) => e.querySelector('.songs-sheet-btn-label').innerText.trim()));
  assert.deepEqual(labels.filter((x) => !/^Send feedback/.test(x)), ['Search chats', 'Shared items', 'View member']);
  await R.settle();
  await walkMenu(R, pat, items, 'menu');   // Rich, Dec 13: every option ringed, top to bottom
  R.say(pat, 'search');
  await R.tap(pat, srch, 'Search chats', 0.9, srch.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#oot-chat-search .cs-q', { state: 'visible' });
  await R.settle();
  R.say(pat, 'type');
  await R.type(pat, '#oot-chat-search .cs-q', 'load-in');
  await R.showEach(pat, [p.locator('#oot-chat-search .cs-q')]);
  const hit = p.locator('#oot-chat-search .cs-hit').first();
  await hit.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(flat(await hit.innerText()), /Pat Rivera · .*Load-in is 5:30 on Friday/);
  await R.show(pat, hit, 0.95);
  await R.settle();
  R.say(pat, 'jump');
  await R.quick(pat, hit);
  await p.waitForSelector('#oot-chat-search', { state: 'detached', timeout: 10000 });
  await has(p, MSG);
  await R.settle();
  R.say(pat, 'found');
  await R.show(pat, bubble(p, MSG), 0.95);
  await R.settle();
  // The closing line names the next lesson (announcements have their own: TUT-RECUT 24).
  await R.closing(pat, 'next', bubble(p, MSG));
  R.seg.end(g, pat);
  R.allQuotedChecked();

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt); checkRoll(sam, vs, closedAt);
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-H cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
