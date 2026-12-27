// Browser story TUT-Y (VID-4e): the lesson "Make and share a gig flyer", on two phones.
// Pat's Harbor Street Band is new: no logo, no photos. Pat: Calendar → the gig's date → Make flyer → the flyer is filled
// from the gig (band, date, show time, venue) → ⋮ → Change the look → Venue marquee → Done → Save → Share → Band chat → Send.
// (FLYER-B, Dec 22: the poster-first screen. The recorded lesson video still shows the old screen until it is re-filmed.)
// Sam: Chat → band chat → the flyer, marked Current flyer → tap → full size with Share and Download.
//
// It also proves CONFIRM-ICON (Send flyer? showed a bin, as every confirmation did) and FLY-DIMS: the share sheet's size line said "Full-screen story · 9:16 (1080×1920) · 1080×1920".
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/gig-flyer/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation link is handed from Pat's phone to Sam's by the test (a person would text it), off camera;
//   - the gig is added off camera through Calendar (the lesson "Book or change a gig" shows that);
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - if the gig's date falls in next month, Calendar's month is changed with a drag (a swipe on a phone);
//   - footage only: tap rings, the gold outline and the name labels (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys, flyerPreviewReady } from './journeys.mjs';
import { RECORD, lesson, recorder, bandArt, FOOTAGE, cut, flat } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('gig-flyer');
// FLYER-B (Dec 22): the flyer screen changed (poster first, tools in ⋮). This lesson's script still names the old
// controls (Use a photo, Style, Save flyer, the size buttons), so it isn't filmed again until it is re-scripted.
if (RECORD && !process.env.OOT_FLYER_B_RESCRIPTED) throw new Error('Re-script the flyer lines for the new flyer screen (FLYER-B) before filming this lesson');
const BAND = 'Harbor Street Band';
const GIG = 'Pier Street Social';
const VENUE = 'Pier Street Hall';
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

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

test('TUT-Y Make and share a gig flyer: Pat makes one from the gig, changes its style, saves and sends it to band chat; Sam opens it full size', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const d = new Date(Date.now() + 9 * 864e5), now = new Date();
  const months = (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth(), day = d.getDate();
  const longDate = DAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + day;
  // Off camera: Pat's band, Sam's invitation and the gig, through the app's own screens.
  const pat = await J.phone('TUTY-pat', [], RECORD ? FOOTAGE : null, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await bandArt(J, pat.page);   // off camera: the band's logo and Home photo, through the app's pickers
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const link = await J.inviteLink(p);
  const sam = await J.phone('TUTY-sam', [], RECORD ? FOOTAGE : null, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', BAND);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await J.addGig(p, { months, day, name: GIG, venue: VENUE, settime: '8:00 PM' });
  await J.closeOverlays(p);
  await J.openTab(p, 'cal', '#sc-cal .dc');
  await J.toMonth(p, months);
  // Off camera: the 6-second welcome toast from starting the band has finished.
  if (RECORD) await p.waitForTimeout(6500);

  // ── Pat makes the flyer. ──
  let g = R.seg.start(pat, 'pat');
  R.say(pat, 'open');
  await R.quick(pat, p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first());
  const make = p.locator('#cal-drawer .cal-event-detail-card .r633-flyer-pill').first();
  await make.waitFor({ state: 'visible', timeout: 10000 });
  // The button says "Flyer" until the app knows whether one is saved (MIG3-FLYER-FLAKE), then what a tap does.
  await p.waitForFunction(() => (document.querySelector('#cal-drawer .r633-flyer-pill') || { getAttribute() {} }).getAttribute('data-flyer-state') === 'make', null, { timeout: 15000 });
  await R.settle();
  R.say(pat, 'open2');
  await R.tap(pat, make, 'Make flyer', 0.95);
  await p.waitForSelector('#oot-flyer .fly-canvas');
  await R.settle();
  R.say(pat, 'start');
  // FLYER-B: the poster first; Size ▾ · Undo · ⋮ · × float on it; Photo · status · Save along the foot.
  assert.equal(flat(await p.innerText('#oot-flyer .fly-size')), 'Story');
  assert.equal(flat(await p.innerText('#oot-flyer .fly-edit-status')), 'Not saved yet');
  assert.equal(await p.getAttribute('#oot-flyer', 'data-start'), 'photo', 'a band with a band photo starts from its photo');
  await R.show(pat, p.locator('#oot-flyer .fly-top'), 0.55);
  await R.show(pat, p.locator('#oot-flyer .fly-canvas'), 0.98);
  await R.settle();
  R.say(pat, 'style');
  // FLYER-B: Style moved into ⋮ → Change the look. The line still says "Tap Style" and has no line of its own for the ⋮
  // tap, so the ⋮ tap is a plain click here (not a filmed tap) until the lesson is re-scripted (filming is blocked above).
  await p.click('#oot-flyer .fly-more');
  const style = p.locator('.cal-ev-menu[data-for="flyer-editor"] .fly-opt-look');
  await R.tap(pat, style, null, 0.3);
  await p.waitForSelector('#oot-flyer-panel[data-tab="style"]');
  const marquee = p.locator('#oot-flyer-panel .fly-style[data-design="venue-art"]');
  await R.settle();
  R.say(pat, 'style2');
  await R.tap(pat, marquee, 'Venue marquee', 0.7);
  await p.waitForFunction(() => document.querySelector('#oot-flyer .fly-canvas').getAttribute('data-design') === 'venue-art', null, { timeout: 15000 });
  await R.settle();
  R.say(pat, 'style3');
  await R.tap(pat, '#oot-flyer-panel .flp-done', 'Done', 0.95);
  await p.waitForSelector('#oot-flyer-panel', { state: 'detached' });
  await R.settle();
  R.say(pat, 'save');
  await R.show(pat, p.locator('#oot-flyer .fly-canvas'), 0.4);
  await R.tap(pat, '#oot-flyer .fly-save', 'Save', 0.8);
  await waitForToast(p, (t) => t.text.startsWith('Flyer saved'));
  await p.waitForSelector('#oot-flyer[data-view="saved"] .fly-share');
  // FLYER-ONE-SHARE (Dec 26): Share is the one way to send it; the saved notice points to it.
  assert.match(flat(await p.innerText('#oot-flyer')), /✓ Saved · by Pat Rivera Tap Share to send it to the band chat or other apps\. This is the image bandmates get\./);
  await R.show(pat, p.locator('#oot-flyer .fly-status'), 0.98);
  await R.settle();
  R.say(pat, 'share');
  await R.tap(pat, '#oot-flyer .fly-share', 'Share', 0.3);
  await p.waitForSelector('#oot-flyer-share .fsh-chat');
  // MADEFOR-FOLLOWS-SIZE (Dec 27): a new phone starts on the place for the flyer's size (a Full-screen story, 9:16).
  assert.equal(await flyerPreviewReady(p, 'phone', 'story'), '1080×1920');
  assert.equal(flat(await p.innerText('#oot-flyer-share .fsh-madefor')), 'Instagram or Facebook story');
  const chatBtn = p.locator('#oot-flyer-share .fsh-chat');
  assert.equal(flat(await chatBtn.innerText()), 'Band chat Everyone in ' + BAND + ' sees it');
  await R.settle();
  R.say(pat, 'share2');
  await R.tap(pat, chatBtn, null, 0.6);
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm')), new RegExp('^Send flyer to ' + BAND + '\\? This posts the saved flyer \\(' + VENUE + '\\) to ' + BAND + '\'s band chat\\.'));
  // CONFIRM-ICON: a send isn't a delete: the dialog shows a check, not the bin it used to show for every confirmation.
  assert.equal(await p.getAttribute('#app-confirm-icon svg path', 'd'), 'M9 16.2l-3.5-3.5L4 14.2l5 5 11-11-1.5-1.5z');
  await R.settle();
  R.say(pat, 'share3');
  await R.tap(pat, '#app-confirm-ok', 'Send', 0.95);
  await waitForToast(p, (t) => t.text === 'Flyer posted to band chat');
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam opens it. ──
  await J.closeOverlays(sp);   // off camera
  if (await sp.locator('#app-banner:visible').count()) await sp.click('#app-banner-close').catch(() => {});
  g = R.seg.start(sam, 'sam');
  R.say(sam, 'sam');
  await R.quick(sam, sp.locator('#tb-chat'));
  await sp.waitForSelector('#chat-threads .chat-band-row');
  await R.settle();
  R.say(sam, 'sam2');
  await R.quick(sam, sp.locator('#chat-threads .chat-band-row .chat-thread-open'));
  await sp.waitForSelector('#cmsgs img[alt="Flyer"]', { timeout: 20000 });
  const st = sp.locator('#cmsgs .chat-flyer-current').last();
  // The thread redraws once more as the flyer's "Current" state arrives: scroll to the line as it is drawn then.
  for (let i = 0; ; i++) { try { await st.scrollIntoViewIfNeeded({ timeout: 5000 }); break; } catch (e) { if (i >= 4 || !/not attached/.test(String(e))) throw e; await sp.waitForTimeout(300); } }
  assert.match(flat(await st.innerText()), new RegExp('^Current flyer · \\w{3}, \\w{3} ' + day + '$'));
  await R.settle();
  R.say(sam, 'sam2b');
  await R.show(sam, st, 0.4);
  await R.settle();
  R.say(sam, 'sam3');
  await R.quick(sam, sp.locator('#cmsgs img[alt="Flyer"]').last());
  await sp.waitForFunction(() => /SHARE\s+DOWNLOAD|Share\s+Download/i.test(document.body.innerText), null, { timeout: 10000 });
  assert.match(flat(await sp.innerText('body')), new RegExp('📢 ' + VENUE + ' — ' + longDate + ' · Show 8:00 PM SHARE DOWNLOAD'));
  await R.settle();
  await R.closing(sam, 'more', sp.getByRole('button', { name: /^share$/i }));
  R.seg.end(g, sam);
  R.allQuotedChecked();

  // What it left behind: one saved flyer for the gig, version 1, in the venue marquee style, with the gig's date.
  const fl = Object.values(await listDocs(testEnv, `bands/${B}/flyers`));
  assert.deepEqual(fl.map((x) => [x.version, x.design, x.text && x.text.date, x.text && x.text.venue]), [[1, 'venue-art', longDate, VENUE]]);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) cut(L, { pat: vp, sam: vs }, R.cues, R.segs);
});
