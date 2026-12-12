// Browser story TUT-G (VID-4a): the lesson "Book or change a gig", on two phones.
// Pat leads Harbor Street Band; Sam plays in it. Pat: Calendar → a date → Gig → name, venue, load-in, set time → Add gig.
// Sam: Home shows the next gig with its load-in. Pat: the gig → ⋮ → Send a gig change… → load-in 6:00 → 5:30 PM →
// Save and notify 1. Sam: Home → NEEDS MY ATTENTION → Open the gig in Harbor Street Band → Got it. Pat: the gig shows
// Acknowledged (1) · Everyone acknowledged.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/book-gig/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation link is handed from Pat's phone to Sam's by the test (a person would text it), off camera;
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - if the gig's date falls in next month, Calendar's month is changed with a drag (a swipe on a phone);
//   - footage only: tap rings, the gold outline and the name labels (tutorial-kit.mjs); the "Change saved" toast, which
//     in the test build says phone alerts aren't set up, is hidden with page.evaluate.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, bandArt, FOOTAGE, cut, flat } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('book-gig');
const BAND = 'Harbor Street Band';
const GIG = 'Pier Street Social';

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

test('TUT-G Book or change a gig: Pat adds a gig, Sam\'s Home shows it; Pat sends a load-in change, Sam taps Got it, Pat sees everyone acknowledged', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  // Off camera: Pat's band and Sam's invitation, through the app's own screens.
  const pat = await J.phone('TUTG-pat', [], RECORD ? FOOTAGE : null, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page
  const p = pat.page;
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await bandArt(J, pat.page);   // off camera: the band's logo and Home photo, through the app's pickers
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const link = await J.inviteLink(p);
  const sam = await J.phone('TUTG-sam', [], RECORD ? FOOTAGE : null, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', BAND);
  await J.openTab(sp, 'home', '#home-menu-btn');
  const d = new Date(Date.now() + 9 * 864e5), now = new Date();
  const months = (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth(), day = d.getDate();
  await J.openTab(p, 'cal', '#sc-cal .dc');
  await J.toMonth(p, months);
  const dateCell = () => p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first();

  // ── Pat books the gig. ──
  // Off camera: the 6-second welcome toast from starting the band has finished (Sam joined faster than a real bandmate would).
  if (RECORD) await p.waitForTimeout(6500);
  let g = R.seg.start(pat, 'pat');
  R.say(pat, 'book');
  await R.tap(pat, dateCell(), null, 0.6);
  await p.waitForSelector('#evm.on');
  await R.settle();
  R.say(pat, 'book2');
  const gigBtn = p.locator('#evm button', { hasText: 'Show, performance' }).first();
  assert.match(flat(await gigBtn.innerText()), /^gig show, performance, paid event$/i, 'the option reads Gig');
  assert.equal(await gigBtn.locator('svg[data-evt="gig"] use').getAttribute('href'), '#oot-evt-gig', 'with the Gig ticket icon');
  await R.tap(pat, gigBtn, null, 0.95);
  await p.waitForSelector('#gd-name');
  await R.settle();
  R.say(pat, 'details');
  await R.type(pat, '#gd-name', GIG);
  await R.type(pat, '#gd-venue', 'Pier Street Hall');
  await R.type(pat, '#gd-loadin', '6:00'); await p.locator('#gd-loadin').blur();
  await R.type(pat, '#gd-settime', '8:00'); await p.locator('#gd-settime').blur();
  assert.deepEqual([await p.inputValue('#gd-loadin'), await p.inputValue('#gd-settime')], ['6:00 PM', '8:00 PM']);
  await R.tap(pat, '#gig-detail-modal #gd-body button.sb', 'Add gig', 0.95);
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam's Home. ──
  g = R.seg.start(sam, 'sam');
  R.say(sam, 'sees');
  const next = sp.locator('#sc-home').getByText(GIG).first();
  await next.waitFor({ timeout: 15000 });
  // The gig arrives first; its times follow a moment later ("Time TBD" until then).
  await sp.waitForFunction(() => /Load-in 6:00 PM/.test(document.getElementById('sc-home').innerText), null, { timeout: 15000 });
  assert.match(flat(await sp.innerText('#sc-home')), new RegExp('NEXT GIG ' + GIG + ' \\w{3}, \\w{3} ' + day + ' · Load-in 6:00 PM'));
  await R.show(sam, next, 0.95);
  await R.settle();
  R.seg.end(g, sam);

  // ── Pat sends a change. ──
  g = R.seg.start(pat, 'pat');
  R.say(pat, 'change');
  await R.quick(pat, dateCell());
  await p.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  await R.settle();
  R.say(pat, 'change2');
  await R.quick(pat, p.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first());
  await p.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
  await R.settle();
  R.say(pat, 'change3');
  await R.quick(pat, p.locator('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab'));
  const send = p.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Send a gig change' }).first();
  await send.waitFor({ state: 'visible', timeout: 10000 });
  await R.settle();
  R.say(pat, 'change4');
  assert.match(flat(await send.innerText()), /^⇄ Send a gig change… Tell the band what changed$/);
  await R.tap(pat, send, null, 0.95);
  await p.waitForSelector('#oot-gc .gc-save');
  await R.settle();
  R.say(pat, 'send');
  const lf = p.locator('#oot-gc .gc-f[data-k="loadin"]');
  await lf.fill('');
  await R.type(pat, lf, '5:30'); await lf.blur();
  assert.equal(flat(await p.innerText('#oot-gc .gc-preview')), BAND + ' Load-in changed: 6:00 PM → 5:30 PM Load-in: 6:00 PM → 5:30 PM Goes to 1: Sam Okafor');
  await R.show(pat, p.locator('#oot-gc .gc-preview'), 0.6);
  assert.equal(await p.innerText('#oot-gc .gc-save'), 'Save and notify 1', 'the button says how many get it');
  await R.tap(pat, '#oot-gc .gc-save', null, 0.95);
  await waitForToast(p, (t) => t.text.startsWith('Change saved — notice sent to 1'));
  // Footage only: the test build has no phone alerts, so this toast adds "(phone alerts aren't set up in this
  // version)", which a band on the real app doesn't see; it is hidden in the lesson (page.evaluate).
  if (RECORD) await p.evaluate(() => { const t = document.getElementById('app-toast'); if (t) { t.style.opacity = '0'; t.style.display = 'none'; } });
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam acknowledges. ──
  g = R.seg.start(sam, 'sam');
  R.say(sam, 'notice');
  await sp.waitForFunction(() => /Load-in changed/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 20000 });
  assert.match(flat(await sp.innerText('#oot-home-notices')), new RegExp('^NEEDS MY ATTENTION · 1 ' + BAND + ': Load-in changed: 6:00 PM → 5:30 PM ' + GIG));
  await R.tap(sam, '#oot-home-notices', null, 0.45);
  await sp.waitForSelector('#oot-notice-sheet .ns-open', { state: 'visible' });
  await R.settle();
  R.say(sam, 'notice2');
  await R.tap(sam, '#oot-notice-sheet .ns-open', 'Open the gig in Harbor Street Band', 0.95);
  await sp.waitForSelector('#oot-gc-box .gc-ack');
  await R.settle();
  R.say(sam, 'ack');
  assert.equal(flat(await sp.innerText('#oot-gc-box')), 'GIG CHANGED · FROM PAT RIVERA Load-in: 6:00 PM → 5:30 PM Got it');
  await R.show(sam, sp.locator('#oot-gc-box .gc-mine'), 0.5);
  await R.tap(sam, '#oot-gc-box .gc-ack', 'Got it', 0.9);
  await waitForToast(sp, (t) => /^Acknowledged/.test(t.text));
  await R.settle();
  R.seg.end(g, sam);

  // ── Pat sees it. ──
  g = R.seg.start(pat, 'pat');
  R.say(pat, 'acked');
  await p.waitForFunction(() => /Everyone acknowledged/.test((document.getElementById('oot-gc-box') || {}).innerText || ''), null, { timeout: 20000 });
  assert.match(flat(await p.innerText('#oot-gc-box')), /Load-in: 6:00 PM → 5:30 PM Acknowledged \(1\) Sam Okafor .*Everyone acknowledged\.$/);
  await R.show(pat, p.locator('#oot-gc-box'), 0.95);
  await R.settle();
  // The closing tip, over the gig's own menu: Cancel gig is in it.
  R.say(pat, 'cancel');
  await R.quick(pat, p.locator('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab'));
  await R.closing(pat, 'cancel2', p.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Cancel gig' }));
  R.seg.end(g, pat);
  R.allQuotedChecked();

  // What it left behind: one gig with the new load-in, one change, acknowledged by Sam.
  const gd = Object.values(await listDocs(testEnv, `bands/${B}/gigdetails`));
  assert.deepEqual(gd.map((x) => x.loadin), ['5:30 PM']);
  assert.equal((await listDocs(testEnv, `bands/${B}/gigChanges`)) && Object.keys(await listDocs(testEnv, `bands/${B}/gigChanges`)).length, 1);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) cut(L, { pat: vp, sam: vs }, R.cues, R.segs);
});
