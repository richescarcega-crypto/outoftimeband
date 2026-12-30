// Browser story TUT-OVERVIEW (Dec 29, first films): "Watch the overview", in template 2, on Pat's phone (the bandleader)
// and Sam's: one gig, Pier Street Social, from its offer to its pay. Tue Dec 8: Pat's offer → Sam taps In, Eli answers
// Out → Pat books it. Thu Dec 10: Sam practices Harbor Lights; Pat sends the setlist; Sam taps Got it. Sat Dec 19:
// Tonight (times, directions, Saved for tonight) → Stage mode's count-in and gold line on Pat's phone, the same song on
// Sam's. Mon Dec 21: the payout, who's paid, Sam's note and Sam's own pay. Then Help & tutorials, Send feedback, and the
// app's logo with the welcome close (HARD RULE 2's exception).
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the band's history, and what it did from Tuesday to Thursday (laterHistory: a rehearsal, chat, the
//     setlist Pat built), are written straight to the emulator database with admin access; join stamps, colours rewritten;
//   - THE CLOCK: the phones' clock is set by an init script and moved on between the four evenings, off camera (setClock);
//   - THE RECORDING: Harbor Lights is a fictional song; its recording is a plain stand-in player (addInitScript), and the
//     test moves the stand-in's clock to a second before the first line;
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Rosa join on phones closed
//     when they're done; the art and profile photos go to the app's pickers with setInputFiles;
//   - off camera, through the app's own screens: the offer and the New gig form are filled in (fill()), Harbor Lights gets
//     its recording, lyrics and scroll times, Jo, Dana and Eli answer, Pat opens the Publish sheet, splits the pay and
//     marks Sam paid; both phones close Stage mode's first-time lesson notice and step to Harbor Lights;
//   - THE KEY: a stand-in YouTube key and the test's own answer for the recording's length, 4:12 (recLength), as a
//     build with its key has;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, the closing logo card (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, toastsGone, imagesReady } from './tutorial-kit.mjs';
import { lessonBand, PIER, BANDS } from './lesson-band.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { glide } from './tutorial-holddim.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { REC, CFG, SONG, recLength, songReady, byWord, EVE, movingClock, setClock, day, sheetGone, openOfferForm, answerOffer, nameGig, addGigBtn, pierId, publishPier, laterHistory, rosaJoins, splitPier, addPayout, openMarkPaid } from './tutorial-firsts.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('overview', { v2: true });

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

/** The app's logo card (a filming device laid over the phone: page.evaluate): the stacked gold logo on its own gold. */
async function logoCard(pg) {
  await pg.evaluate(() => {
    const c = document.createElement('div'); c.id = 'ov-logo-card';
    const L = 'brand/GigLine-stacked-gold.png';
    c.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#f5c619;display:flex;flex-direction:column;';
    c.innerHTML = '<div style="flex:1;background:url(' + L + ') top/100% 4000% no-repeat"></div>' +
      '<img src="' + L + '" alt="GigLine" style="width:100%;display:block">' +
      '<div style="flex:1;background:url(' + L + ') bottom/100% 4000% no-repeat"></div>';
    document.body.appendChild(c);
  });
  await pg.waitForFunction(() => { const i = document.querySelector('#ov-logo-card img'); return i && i.complete && i.naturalWidth > 0; });
}
const SM = '#oot-stagemode';

test('TUT-OVERVIEW Watch the overview: one gig on Pat\'s and Sam\'s phones, from the offer to payday', { timeout: 1200000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L), W = byWord(R, P, L);
  const init = L.INIT + '\n' + movingClock(EVE.offer), ph = {};
  for (const k of ['pat', 'sam', 'eli', 'jo', 'dana']) {
    ph[k] = await J.phone('TUTOV-' + k, [], init, L.VCTX);
    if (k === 'sam' || k === 'pat') await rollCamera(ph[k]); else ph[k].t0 = Date.now();
    await ph[k].ctx.addInitScript(REC, CFG); await recLength(ph[k].ctx);
  }
  const { pat, sam } = ph, p = pat.page, s = sam.page;
  let n = 0; const O = process.env.LOOK;
  const look = async (pg, k) => { if (O && !RECORD) { await pg.waitForTimeout(500); await pg.screenshot({ path: `${O}/C${String(++n).padStart(2, '0')}-${k}.png` }); } };
  const fail = async (e) => { if (O) { await s.screenshot({ path: `${O}/C-failsam.png` }); await p.screenshot({ path: `${O}/C-failpat.png` }); } throw e; };
  const up = (pg, sel) => () => pg.waitForSelector(sel, { state: 'visible', timeout: 15000 }).catch(fail);
  for (const x of [p, s]) x.on('dialog', (d) => d.dismiss().catch(() => {}));
  const { bands, uid } = await lessonBand(J, testEnv, ph, { trio: false, at: EVE.offer });
  const B = bands.harbor;
  for (const x of [p, s]) { await x.reload(); await x.waitForSelector('#tabs #tb-songs', { state: 'visible', timeout: 30000 }); }
  await songReady(J, p);
  const calUp = async (pg) => { await J.openTab(pg, 'cal', '#sc-cal .dc'); if (await pg.locator('#cal-drawer').isVisible()) await J.closeOverlays(pg); };
  const quiet = async (pg) => { if (RECORD) { await pg.waitForTimeout(6500); await toastsGone(pg); await imagesReady(pg); } };
  const tab = (pg, k) => pg.locator('#tb-' + k);
  const note = (pg, re) => pg.locator('#app-toast').filter({ hasText: re });
  const noteUp = (pg, re) => () => note(pg, re).waitFor({ state: 'visible', timeout: 10000 }).catch(fail);
  let g;
  // The recorder's end mark is off the screen, and nothing off camera is on film, before anything else happens.
  const end = async (ps) => { R.seg.end(g, ps); if (RECORD) await ps.page.waitForTimeout(1500); };
  const scene = async (ps, who, ms = 700) => { g = R.seg.start(ps, who); await P.hold(ps, ms); };
  await calUp(p);
  for (const x of [p, s]) { await J.openTab(x, 'home', '#home-menu-btn'); await artShows(x); }
  await quiet(p);

  // ── Tuesday, Dec 8: the offer. ──
  await scene(pat, 'pat', 1200); await look(p, 'home');
  R.say(pat, 'open');
  await R.until(1, 0); await P.hold(pat, 200);
  await W.move(pat, tab(p, 'cal'), up(p, '#sc-cal .dc')); await look(p, 'cal');
  R.say(pat, 'pat');
  await RR.along(pat, 'pat', [[[p.locator('#oot-band-bar .bb-mark'), p.locator('#oot-band-bar .bb-name')], 'Harbor Street Band'], [day(p, 19), 'Saturday, December 19']]);
  await end(pat);
  await openOfferForm(J, p);
  const send = p.locator('#reh-sheet .gof-send');
  await send.scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
  await scene(pat, 'pat'); await look(p, 'form');
  R.say(pat, 'offer');
  R.noSaveCut('Post to the band answers with its note over the same sheet, which now lists the answers');
  const sent = /^Gig offer sent to 4 bandmates\./;
  if (RECORD) R.afterNextTap(async () => { await noteUp(p, sent)(); await p.waitForTimeout(1300); });
  await P.quick(pat, send); await noteUp(p, sent)(); await look(p, 'sent');
  await end(pat);
  await p.locator('#reh-sheet button[aria-label="Close"]').first().click(); await sheetGone(p);

  const card = s.locator('#home-gigoffer');
  await s.waitForSelector('#home-gigoffer[data-mode="answer"]:not([hidden])', { timeout: 20000 });
  await quiet(s);
  await scene(sam, 'sam', 1200); await look(s, 'offer');
  assert.match(flat(await card.innerText()), /Sat, Dec 19.*Load-in 5:30 PM|Sat, Dec 19/);
  R.say(sam, 'samoffer');
  await RR.along(sam, 'samoffer', [[card, "Sam's phone"]]);
  R.say(sam, 'samin');
  R.noSaveCut('In answers with its note over the same Home');
  const ansd = /^Answer sent: In\. It isn’t booked until Pat books it\.$/;
  await W.tapAt(sam, 'samin', card.locator('.gof-ans[data-answer="in"]'), 'Sam taps In', noteUp(s, ansd)); await look(s, 'in');
  await W.ring(sam, 'samin', [[note(s, ansd), 'Pat can see']], 300);
  await end(sam);

  for (const [k, a] of [['jo', 'in'], ['dana', 'in'], ['eli', 'out']]) { await answerOffer(J, ph[k].page, a); await ph[k].ctx.close(); }
  await calUp(p);
  await day(p, 19).locator('.gof-pip').click();
  await up(p, '#reh-sheet .gof-book')();
  await p.waitForFunction(() => /4 in|Everyone has answered/.test((document.querySelector('#reh-sheet .gof-status') || {}).innerText || ''), null, { timeout: 15000 });
  await quiet(p);
  await scene(pat, 'pat'); await look(p, 'answers');
  R.say(pat, 'eliout');
  await RR.along(pat, 'eliout', [[p.locator('#reh-sheet .gof-group[data-answer="out"]'), 'Out']]);
  await end(pat);
  await p.click('#reh-sheet .gof-book'); await nameGig(p);
  const add = addGigBtn(p), named = p.locator('#gd-name');
  await named.fill('');
  await named.evaluate((e) => { let q = e.parentElement; while (q && !(q.scrollHeight > q.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(q).overflowY))) q = q.parentElement; if (q) q.scrollTop = 0; });   // the form's top, so the name's ring is clear of its header
  await quiet(p);
  // Pat names the gig on camera: it's the name Sam sees next.
  await scene(pat, 'pat', 300); if (RECORD) await R.spot(pat, named);
  await R.type(pat, named, PIER.name, 45); await look(p, 'newgig');
  if (RECORD) { await p.waitForTimeout(350); await W.off(pat); await glide(p, add, { margin: 16, ms: 500 }); } else await add.scrollIntoViewIfNeeded();
  R.say(pat, 'book');
  R.noSaveCut('Add gig closes the form onto the Calendar, where the booked day is ringed');
  await W.tapAt(pat, 'book', add, 'books the gig', async () => { await p.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'), null, { timeout: 10000 }); await up(p, '#sc-cal .dc')(); await p.waitForFunction(() => ![...document.querySelectorAll('#sc-cal .dc .gof-pip')].some((e) => e.getClientRects().length), null, { timeout: 10000 }).catch(fail); }); await look(p, 'booked');
  await W.ring(pat, 'book', [[day(p, 19), 'on the band']], 1000);
  await end(pat);
  const GID = pierId(await listDocs(testEnv, `bands/${B}/events`));
  const gig = s.locator('#oot-twin .oot-pill-gig');
  await s.waitForFunction(() => /Pier Street Social/.test((document.querySelector('#oot-twin .oot-pill-gig') || {}).innerText || ''), null, { timeout: 15000 });
  await quiet(s);
  await scene(sam, 'sam'); await look(s, 'nextgig');
  assert.match(flat(await gig.innerText()), /^NEXT GIG Pier Street Social Sat, Dec 19 · Load-in 5:30 PM$/i);
  R.say(sam, 'samgig');
  await RR.along(sam, 'samgig', [[gig, 'the gig']]);
  await end(sam);

  // ── Thursday, Dec 10: the song and the setlist. ──
  await laterHistory(testEnv, { bands, uid }, GID);
  await setClock(J, p, EVE.set, R, pat); await setClock(J, s, EVE.set, R, sam);
  await J.openTab(s, 'songs', '#library-list');
  const song = s.locator('#library-list .song-lib-card', { hasText: SONG }).first();
  await song.scrollIntoViewIfNeeded(); await s.locator('#library-list').evaluate(() => 0); await quiet(s);
  await scene(sam, 'sam'); await look(s, 'song');
  R.say(sam, 'brush');
  await RR.along(sam, 'brush', [[song, 'a song']]);
  await end(sam);
  await song.click(); await up(s, '#song-info-modal.on #si-more')(); await s.waitForTimeout(300);
  await s.click('#song-info-modal.on #si-more'); await s.click('.song-menu .sd-lyr-play');
  const play = s.locator('#oot-playalong .pa-play');
  await up(s, '#oot-playalong .rec-stub')();
  await s.waitForFunction(() => { const b = document.querySelector('#oot-playalong .pa-play'); return b && !b.disabled; }, null, { timeout: 15000 });
  await s.evaluate((t) => window.__recSet(t), CFG.sung[0] - 0.25); await s.waitForTimeout(400);
  await scene(sam, 'sam'); await look(s, 'practice');
  R.say(sam, 'practice');
  await W.tapAt(sam, 'practice', play, 'Sam plays', () => s.waitForFunction((w) => ((document.querySelector('#oot-playalong .cur') || {}).textContent || '').includes(w), CFG.words[0], { timeout: 10000 }), 0); await look(s, 'gold');
  await W.practice(sam, 'practice', 'the recording', 'the lyrics', 1400);
  await end(sam);
  await s.locator('#oot-playalong .pa-x').click(); await s.waitForTimeout(400);
  for (let i = 0; i < 3 && await s.locator('.song-menu').count(); i++) await s.locator('.song-menu .songs-sheet-x').first().click().catch(() => {});
  if (await s.locator('#song-info-modal.on').count()) await s.locator('#song-info-modal.on [aria-label="Close song details"]').first().click();
  await s.waitForFunction(() => !document.querySelector('#song-info-modal.on'), null, { timeout: 10000 });

  await publishPier(J, p); await quiet(p);
  await scene(pat, 'pat'); await look(p, 'publish');
  R.say(pat, 'setlist');
  R.noSaveCut('Publish answers with its note as the sheet closes');
  const pub = /^Published revision 1/;
  if (RECORD) R.afterNextTap(async () => { await noteUp(p, pub)(); await p.waitForTimeout(1300); });
  await P.quick(pat, p.locator('#oot-pub .pub-save')); await noteUp(p, pub)(); await look(p, 'published');
  await end(pat);

  await J.openTab(s, 'band', '#ml'); await J.openTab(s, 'home', '#home-menu-btn'); await up(s, '#oot-home-notices')();
  await s.click('#oot-home-notices'); await s.locator('#oot-notice-sheet .ns-open').first().click();
  await up(s, '#oot-gc-box .gc-ack')(); await quiet(s);
  await scene(sam, 'sam'); await look(s, 'gig');
  R.say(sam, 'gotit');
  R.noSaveCut('Got it answers on the same screen: the button gives way to its tick');
  await W.tapAt(sam, 'gotit', s.locator('#oot-gc-box .gc-ack'), 'Got it', up(s, '#oot-gc-box .gc-acked')); await look(s, 'gotit');
  await W.ring(sam, 'gotit', [[s.locator('#oot-gc-box .gc-acked'), 'so Pat knows']]);
  await end(sam);

  // ── Saturday, Dec 19: gig night. ──
  await setClock(J, p, EVE.gig, R, pat); await setClock(J, s, EVE.gig, R, sam);
  await s.waitForFunction(() => { const o = window.OOT_OFFLINE; return !!o; });
  await gig.click(); await up(s, '#oot-show .sv-saved[data-saved="true"]')();   // opened once with a signal: the copy is kept
  assert.equal(await s.locator('#oot-show .sv-saved').innerText(), 'Saved for tonight · no signal needed');
  await s.click('#oot-show .sv-close'); await quiet(s);
  await scene(sam, 'sam'); await look(s, 'tonight');
  R.say(sam, 'tonight');
  if (RECORD) R.afterNextTap(async () => { await up(s, '#oot-show .sv-loadin')(); await s.waitForTimeout(400); await glide(s, s.locator('#oot-show .sv-maps'), { margin: 16, ms: 500 }); await s.waitForTimeout(200); });   // the times and Directions both in view
  await P.quick(sam, gig);
  await up(s, '#oot-show .sv-loadin')(); await look(s, 'show');
  const maps = s.locator('#oot-show .sv-maps'), saved = s.locator('#oot-show .sv-saved');
  R.say(sam, 'times');
  await RR.along(sam, 'times', [[s.locator('#oot-show .sv-loadin').locator('xpath=..'), 'load-in time'], [s.locator('#oot-show .sv-settime').locator('xpath=..'), 'show time'], [async () => { await R.unspot(sam); await R.spot(sam, maps); }, 'directions']]);
  await W.off(sam);
  // Back to the top of the page: its pinned heading would cover the line.
  if (RECORD) await glide(s, saved, { to: 0, ms: 600 });
  else await saved.scrollIntoViewIfNeeded();
  await look(s, 'saved');
  R.say(sam, 'saved');
  await RR.along(sam, 'saved', [[saved, 'Saved for tonight']]);
  await end(sam);
  await s.click('#oot-show .sv-close');

  // Off camera, both phones: the setlist's Stage mode, its first-time lesson notice closed, on to Harbor Lights.
  const stage = async (pg) => {
    await J.openTab(pg, 'sets', '#sll');
    const c = pg.locator('#sll .slc', { hasText: 'Pier Street Set' }).first(); await c.waitFor();
    if (!(await c.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await c.click();
    await pg.locator('#sll .sl-stage-go').first().click();
    await up(pg, SM)(); await pg.waitForTimeout(800);
    if (await pg.locator(SM + ' .sm-tip-no').count()) await pg.click(SM + ' .sm-tip-no');
    await look(pg, 'stage0');
    await pg.click(SM + ' .sm-fwd');
    await up(pg, SM + ' .sl-start')();
    assert.equal(await pg.locator(SM + ' .sm-tip').count(), 0);
  };
  await stage(p); await quiet(p);
  await scene(pat, 'pat'); await look(p, 'stage');
  R.say(pat, 'start');
  await W.tapAt(pat, 'start', p.locator(SM + ' .sl-start'), 'taps Start', up(p, SM + ' .sl-get'), 0); await look(p, 'count');
  // The count-in's black panel is ringed, not its words (they change on every beat); the scene runs into the count.
  if (RECORD) { await R.until(W.start('start', 'Stage mode') / L.dur('start'), 0); await R.spot(pat, p.locator(SM + ' .sl-over')); await R.until(1, 0); }
  await p.waitForSelector(SM + ' .sl-count.cue.num', { state: 'visible', timeout: 15000 }).catch(fail); await look(p, 'countin');
  if (RECORD) { await p.waitForTimeout(450); await R.unspot(pat); }
  await end(pat);
  const gold = p.locator(SM + ' .sl-line.cur');
  await gold.waitFor({ state: 'visible', timeout: 40000 });
  await scene(pat, 'pat', 100); await look(p, 'gold');
  R.say(pat, 'gold');
  if (RECORD) { await R.spot(pat, gold); await R.until(W.end('gold', 'gold line') / L.dur('gold'), 0); await R.unspot(pat); await R.until(1, 0); await p.waitForTimeout(900); }
  await end(pat);
  await stage(s); await quiet(s);
  await scene(sam, 'sam'); await look(s, 'samstage');
  R.say(sam, 'samstage');
  await RR.along(sam, 'samstage', [[s.locator(SM + ' .sm-body'), 'the same song']]);
  await end(sam);
  for (const x of [p, s]) await x.locator(SM + ' .sm-x').first().click().catch(() => {});

  // ── Monday, Dec 21: payday. ──
  await setClock(J, p, EVE.pay, R, pat); await setClock(J, s, EVE.pay, R, sam);
  await rosaJoins(J, p, L.INIT + '\n' + movingClock(EVE.pay), BANDS.harbor.name);
  await splitPier(J, p); await addPayout(p);
  await openMarkPaid(p); await p.click('#oot-pay-mark .pm-go');
  await waitForToast(p, (t) => /^Paid: Sam Okafor \$300\.00/.test(t.text));
  await setClock(J, p, EVE.pay, R, pat); await J.openTab(p, 'pay', '#pay-menu-btn');   // Pat opens the app again: the sheets are closed
  await p.click('#pay-menu-btn'); await p.locator('#pay-action-sheet .songs-sheet-btn', { hasText: 'Pay log' }).first().click();
  await p.locator('#oot-pay-log #pl .pay-log-row', { hasText: 'Pier Street Hall' }).first().click();
  await p.waitForTimeout(800); await quiet(p);
  await scene(pat, 'pat'); await look(p, 'payout');
  R.say(pat, 'split');
  await RR.along(pat, 'split', [[p.locator('#oot-pay-split .ps-rows'), 'the gig pay'], [p.locator('#oot-pay-split .ps-row', { hasText: 'Sam Okafor' }), 'who has been']]);
  await end(pat);
  const banner = s.locator('#oot-home-notices');
  await s.waitForFunction(() => /marked you paid \$300\.00/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 15000 });
  await quiet(s);
  await scene(sam, 'sam', 1750); await look(s, 'note');
  R.say(sam, 'note');
  await RR.along(sam, 'note', [[banner, 'a note']]);
  await W.move(sam, tab(s, 'pay'), up(s, '#pay-owe')); await look(s, 'own');
  R.say(sam, 'own');
  await RR.along(sam, 'own', [[s.locator('.pay-sum-mine'), 'their own pay'], [s.locator('.pay-vis-t', { hasText: 'Only you and your bandleaders see your pay' }).first().locator('xpath=..'), 'unless']]);
  await end(sam);

  // ── Help, and the close. ──
  await J.closeOverlays(p).catch(() => {}); await J.openTab(p, 'home', '#home-menu-btn'); await quiet(p);
  await scene(pat, 'pat');
  R.say(pat, 'help');
  const hb = p.locator('#home-menu-popup button', { hasText: 'Send feedback' }).first();
  if (RECORD) R.afterNextTap(async () => { await hb.waitFor({ state: 'visible' }); await p.waitForTimeout(900); });
  if (RECORD) R.earlyNextTap(0.1);
  await P.quick(pat, p.locator('#home-menu-btn'));
  await hb.waitFor({ state: 'visible' }); await look(p, 'menu');
  if (RECORD) await glide(p, hb, { margin: 120, ms: 600 });
  R.say(pat, 'feedback');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-fb', { state: 'visible' }); await p.waitForTimeout(900); });
  if (RECORD) R.earlyNextTap(0.1);
  await P.tap(pat, hb, 'Send feedback', hb.getByText('Send feedback', { exact: true }).first());
  await up(p, '#oot-fb')(); await look(p, 'fb');
  await end(pat);
  await logoCard(p); await p.waitForTimeout(400);
  g = R.seg.start(pat, 'pat');
  R.seg.badge(g, pat, '');   // the app's logo isn't anyone's phone
  await P.hold(pat, 500); await look(p, 'logo');
  L.__noRing = { welcome: 'the app\'s own logo is the whole picture', begin: 'the app\'s own logo is the whole picture' };
  R.say(pat, 'welcome'); await R.until(1, 0); await P.hold(pat, 500);
  R.say(pat, 'begin'); await R.settle();
  if (RECORD) await p.waitForTimeout(1200);
  await end(pat);
  R.allQuotedChecked();
  console.log('[TUT-OVERVIEW taps]', JSON.stringify(P.taps()));
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await s.video().path() : null, closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);
  checkRoll(pat, vp, closedAt, { marked: true }); checkRoll(sam, vs, closedAt, { marked: true });
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-OVERVIEW cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
