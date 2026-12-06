// Browser story TUT-H (VID-4f): the lesson "Band chat and direct messages", on two phones.
// Pat: Chat → the band's chat → a message → send. Sam: the band chat → tap the message → 👍. Pat: the eye under the
// message turns green → tap → Seen by Sam. Sam: Chat → Pat's name → a direct message. Pat: Chat shows it → open → reply.
//
// It also proves READ-BY: the Read by dialog had a bin and a red DELETE button; now it has one OK button.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/chat/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation link is handed from Pat's phone to Sam's by the test (a person would text it), off camera;
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - footage only: tap rings, the gold outline and the name labels (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, FOOTAGE, cut, flat } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('chat');
const BAND = 'Harbor Street Band';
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

test('TUT-H Band chat and direct messages: Pat posts to the band, Sam reacts, Pat sees who read it; Sam sends Pat a direct message and Pat replies', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  // Off camera: Pat's band and Sam's invitation, through the app's own screens.
  const pat = await J.phone('TUTH-pat', [], RECORD ? FOOTAGE : null, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const link = await J.inviteLink(p);
  const sam = await J.phone('TUTH-sam', [], RECORD ? FOOTAGE : null, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', BAND);
  await J.openTab(sp, 'chat', '#chat-threads .chat-band-row');
  await J.openTab(p, 'home', '#home-menu-btn');
  // Off camera: the 6-second welcome toast from starting the band has finished.
  if (RECORD) await p.waitForTimeout(6500);

  // ── Pat posts to the band. ──
  let g = R.seg.start(pat, 'pat');
  R.say(pat, 'band');
  await R.quick(pat, p.locator('#tb-chat'));
  await p.waitForSelector('#chat-threads .chat-band-row');
  const bandRow = p.locator('#chat-threads .chat-band-row');
  assert.equal(flat(await bandRow.innerText()), 'Band Chat Group · all members');
  await R.quick(pat, bandRow.locator('.chat-thread-open'));
  await p.waitForSelector('#chat-thread-screen', { state: 'visible' });
  assert.match(flat(await p.innerText('#chat-thread-screen')), /Everyone in the band · 2 members/);
  await R.spot(pat, p.locator('#cin'));
  await R.type(pat, '#cin', MSG);
  await R.unspot(pat);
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
  for (let i = 0; i < 4; i++) {
    await R.quick(sam, bubble(sp, MSG).locator('div[style*="backdrop-filter"]').first());
    const thumb = sp.locator('[id^="emoji-picker-"] button', { hasText: '👍' }).first();
    try { await thumb.waitFor({ state: 'visible', timeout: 1500 }); await R.quick(sam, thumb); break; } catch (e) { await sp.waitForTimeout(400); }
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
  await R.show(pat, bubble(p, MSG), 0.4);
  await R.quick(pat, eye);
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm')), /Seen by: Sam Okafor/);
  await R.show(pat, p.locator('#app-confirm-card'), 0.95);
  // READ-BY: something to read, not a decision: one OK button, no bin, no Cancel (it had a red DELETE button and a bin).
  assert.deepEqual([await p.innerText('#app-confirm-ok'), await p.isVisible('#app-confirm-cancel'), await p.isVisible('#app-confirm-icon')], ['OK', false, false]);
  await p.click('#app-confirm-ok');
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam sends Pat a direct message. ──
  g = R.seg.start(sam, 'sam');
  R.say(sam, 'dm');
  await R.quick(sam, sp.locator('#chat-thread-screen .chat-back-btn').first());
  await sp.waitForSelector('#chat-threads .chat-member-row');
  const patRow = sp.locator('#chat-threads .chat-member-row', { hasText: 'Pat Rivera' });
  await R.quick(sam, patRow.locator('.chat-thread-open'));
  await sp.waitForSelector('#chat-thread-screen', { state: 'visible' });
  assert.match(flat(await sp.innerText('#chat-thread-screen')), /Pat Rivera/);
  await R.type(sam, '#cin', DM);
  await R.quick(sam, sp.locator('#send-btn'));
  await has(sp, DM);
  await R.settle();
  R.seg.end(g, sam);

  // ── Pat replies. ──
  g = R.seg.start(pat, 'pat');
  R.say(pat, 'reply');
  await R.quick(pat, p.locator('#chat-thread-screen .chat-back-btn').first());
  const samRow = p.locator('#chat-threads .chat-member-row', { hasText: 'Sam Okafor' });
  await p.waitForFunction(() => /Can I borrow your tuner/.test((document.getElementById('chat-threads') || {}).innerText || ''), null, { timeout: 15000 });
  assert.match(flat(await p.innerText('#chat-threads')), /SO 1 Sam Okafor \d\d:\d\d [AP]M Can I borrow your tuner on Friday\?$/, 'one unread, from Sam, with its first words');
  await R.show(pat, samRow, 0.35);
  await R.quick(pat, samRow.locator('.chat-thread-open'));
  await has(p, DM);
  await R.type(pat, '#cin', REPLY);
  await R.quick(pat, p.locator('#send-btn'));
  await has(p, REPLY);
  await has(sp, REPLY);
  await R.settle();
  R.seg.end(g, pat);
  R.allQuotedChecked();

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) cut(L, { pat: vp, sam: vs }, R.cues, [...R.segs, { card: 'more' }]);
});
