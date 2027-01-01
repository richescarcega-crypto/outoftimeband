// Browser story TUT-MUSICIANS (Dec 29, first films): "What musicians do in GigLine", in template 2, all on Sam's phone (a
// bass player in Pat's band): one gig, Pier Street Social, from its offer to Sam's pay. Tue Dec 8: the offer on Home →
// Maybe (an answer doesn't book the gig) → changed to In from the Calendar → the booked gig on Home → a day marked Blackout. Thu
// Dec 10: Pat's setlist, its banner, Got it → a song and Practice. Sat Dec 19: Tonight, then the setlist's Gig mode. Mon
// Dec 21: Pay, who sees it, How to pay me, and the note that Pat marked Sam paid.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the band's history, and what it did from Tuesday to Thursday (laterHistory: a rehearsal, chat, the
//     setlist Pat built), are written straight to the emulator database with admin access; join stamps, colours rewritten;
//   - THE CLOCK: the phones' clock is set by an init script and moved on between the four evenings, off camera (setClock);
//   - THE RECORDING: Harbor Lights is a fictional song; its recording is a plain stand-in player (addInitScript);
//   - THE KEY: a stand-in YouTube key and the test's own answer for the recording's length, 4:12 (recLength), as a
//     build with its key has;
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Rosa join on phones closed
//     when they're done; the art and profile photos go to the app's pickers with setInputFiles;
//   - off camera, through the app's own screens: Pat gives Harbor Lights its recording, lyrics and scroll times, sends and
//     books the offer, sends the setlist, splits the pay and marks Sam paid; Jo, Dana and Eli answer the offer;
//     Pier Street Set is closed, Gig mode's first-time lesson notice is closed; the
//     offer's and the gig's fields are typed with fill();
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, toastsGone, imagesReady } from './tutorial-kit.mjs';
import { lessonBand, BANDS } from './lesson-band.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { glide } from './tutorial-holddim.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { REC, CFG, SONG, recLength, songReady, byWord, EVE, movingClock, setClock, day, sheetGone, sendOffer, answerOffer, openBooking, nameGig, addGigBtn, pierId, publishPier, laterHistory, rosaJoins, splitPier, addPayout, openMarkPaid } from './tutorial-firsts.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('musicians', { v2: true });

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

test('TUT-MUSICIANS What musicians do: Sam answers an offer, gets the setlist, plays the gig and is paid', { timeout: 1200000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L), W = byWord(R, P, L);
  const init = L.INIT + '\n' + movingClock(EVE.offer), ph = {};
  for (const k of ['pat', 'sam', 'eli', 'jo', 'dana']) {
    ph[k] = await J.phone('TUTMU-' + k, [], init, L.VCTX);
    if (k === 'sam') await rollCamera(ph[k]); else ph[k].t0 = Date.now();
    await ph[k].ctx.addInitScript(REC, CFG); await recLength(ph[k].ctx);
  }
  const { pat, sam } = ph, p = pat.page, s = sam.page;
  let n = 0; const O = process.env.LOOK;
  const look = async (k) => { if (O && !RECORD) { await s.waitForTimeout(500); await s.screenshot({ path: `${O}/B${String(++n).padStart(2, '0')}-${k}.png` }); } };
  const fail = async (e) => { if (O) { await s.screenshot({ path: `${O}/B-failsam.png` }); await p.screenshot({ path: `${O}/B-failpat.png` }); } throw e; };
  const up = (sel) => () => s.waitForSelector(sel, { state: 'visible', timeout: 15000 }).catch(fail);
  for (const x of [p, s]) x.on('dialog', (d) => d.dismiss().catch(() => {}));
  const { bands, uid } = await lessonBand(J, testEnv, ph, { trio: false, at: EVE.offer });
  const B = bands.harbor;
  for (const x of [p, s]) { await x.reload(); await x.waitForSelector('#tabs #tb-songs', { state: 'visible', timeout: 30000 }); }
  await songReady(J, p);
  await sendOffer(J, p);
  for (const [k, a] of [['jo', 'in'], ['dana', 'in'], ['eli', 'out']]) { await answerOffer(J, ph[k].page, a); await ph[k].ctx.close(); }
  const tab = (k) => s.locator('#tb-' + k);
  const quiet = async () => { if (RECORD) { await s.waitForTimeout(6500); await toastsGone(s); await imagesReady(s); } };
  let g;
  // The recorder's end mark is off the screen, and nothing off camera is on film, before anything else happens.
  const end = async () => { R.seg.end(g, sam); if (RECORD) await s.waitForTimeout(1500); };
  const scene = async (ms = 700) => { g = R.seg.start(sam, 'sam'); await P.hold(sam, ms); };
  // Off camera, Sam has looked round the app: the tabs' pictures are loaded.
  await J.openTab(s, 'cal', '#sc-cal .dc'); if (await s.locator('#cal-drawer').isVisible()) await J.closeOverlays(s);
  await J.openTab(s, 'home', '#home-menu-btn'); await artShows(s);
  const card = s.locator('#home-gigoffer');
  await s.waitForSelector('#home-gigoffer[data-mode^="answer"]:not([hidden])', { timeout: 20000 });
  await quiet();

  // ── Tuesday, Dec 8: the offer. ──
  await scene(1200); await look('home');
  assert.match(flat(await card.innerText()), /Sat, Dec 19/);
  R.say(sam, 'hook');
  await R.until(1, 0); await P.hold(sam, 400);
  R.say(sam, 'offer');
  await RR.along(sam, 'offer', [[card, 'A new gig offer']]);
  R.say(sam, 'answer');
  const first = card.locator('.gof-ans[data-answer="maybe"]');
  await R.sameLabel(sam, first, 'Maybe');
  if (RECORD) await R.spot(sam, card.locator('.gof-what'));
  R.noSaveCut('Maybe answers with its note over the same Home');
  const ansd = s.locator('#app-toast').filter({ hasText: /^Answer sent: Maybe\./ });
  await W.tapAt(sam, 'answer', first, 'Maybe', () => ansd.waitFor({ state: 'visible', timeout: 10000 }).catch(fail)); await look('answered');
  R.say(sam, 'notbooked');
  await RR.along(sam, 'notbooked', [[ansd, "doesn't book"]], 100);
  R.say(sam, 'calopen');
  const pip = day(s, 19).locator('.gof-pip');
  await W.also(sam, 'calopen', tab('cal'), 'before Pat books', () => pip.waitFor({ state: 'visible' }), 300); await look('cal');
  await pip.evaluate((e) => e.setAttribute('data-tut-ring-pad', '7,9,7,9'));
  await W.tapAt(sam, 'calopen', pip, 'Calendar tab', up('#reh-sheet .gof-answer-btn'), 400); await look('sheet');
  R.say(sam, 'change');
  const chg = s.locator('#reh-sheet .gof-answer-btn');
  await R.sameLabel(sam, chg, 'Change my answer');
  await W.also(sam, 'change', chg, 'Change my answer', up('#reh-sheet .gof-vote-row'), 100); await look('change');
  const yes = s.locator('#reh-sheet .gof-pick[data-answer="in"]');
  await W.also(sam, 'change', yes, 'choose again', async () => assert.equal(await yes.getAttribute('aria-pressed'), 'true'), 100);
  const sentAgain = s.locator('#app-toast').filter({ hasText: /^Answer sent\. It isn’t booked until Pat books it\.$/ });
  R.noSaveCut('Send my answer closes the sheet, and its note says the answer was sent');
  if (RECORD) R.afterNextTap(async () => { await sentAgain.waitFor({ state: 'visible', timeout: 10000 }); await s.waitForTimeout(150); });
  await P.tap(sam, s.locator('#reh-sheet .gof-save-answer'), 'Send my answer');
  await sentAgain.waitFor({ state: 'visible', timeout: 10000 }).catch(fail); await look('sent');
  if (RECORD) { await R.spot(sam, sentAgain); await s.waitForTimeout(1200); await R.unspot(sam); }
  await end();
  // Off camera, Pat books the gig and names it.
  await sheetGone(s); await p.waitForTimeout(500);
  await openBooking(J, p); await nameGig(p); await addGigBtn(p).click();
  await p.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'), null, { timeout: 15000 }).catch(fail);
  await p.waitForTimeout(800);
  const GID = pierId(await listDocs(testEnv, `bands/${B}/events`));
  await J.openTab(s, 'home', '#home-menu-btn');
  const gig = s.locator('#oot-twin .oot-pill-gig');
  await s.waitForFunction(() => /Pier Street Social/.test((document.querySelector('#oot-twin .oot-pill-gig') || {}).innerText || ''), null, { timeout: 15000 }).catch(fail);
  await quiet();
  await scene(); await look('booked');
  assert.match(flat(await gig.innerText()), /^NEXT GIG Pier Street Social Sat, Dec 19 · Load-in 5:30 PM$/i);
  R.say(sam, 'booked');
  await RR.along(sam, 'booked', [[gig, 'on Home']]);
  await W.move(sam, tab('cal'), up('#sc-cal .dc')); await look('busy');
  R.say(sam, 'busy');
  const bo = s.locator('#evm button[data-type="blackout"]');
  await W.also(sam, 'busy', day(s, 23), "tap a day you can't play", up('#evm.on button[data-type="blackout"]'), 700); await look('day');
  await R.sameLabel(sam, bo.getByText('Blackout', { exact: true }).first(), 'Blackout');
  await W.also(sam, 'busy', bo, 'tap Blackout', up('#gd-body .av-save'), 300); await look('blackout');
  R.noSaveCut('Mark unavailable closes the form onto the Calendar, where the day has its mark');
  const mark = s.locator('#gd-body .av-save');
  await R.sameLabel(sam, mark, 'Mark unavailable');
  if (RECORD) R.afterNextTap(async () => { await s.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'), null, { timeout: 10000 }); await s.waitForTimeout(200); });
  await P.quick(sam, mark); await s.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'), null, { timeout: 10000 }); await look('marked');
  if (RECORD) { await R.spot(sam, day(s, 23)); await s.waitForTimeout(900); await R.unspot(sam); }
  await end();

  // ── Thursday: the setlist. ──
  await laterHistory(testEnv, { bands, uid }, GID);
  await setClock(J, p, EVE.set); await setClock(J, s, EVE.set, R, sam);
  await publishPier(J, p); await p.click('#oot-pub .pub-save');
  await waitForToast(p, (t) => /^Published revision 1/.test(t.text));
  await J.openTab(s, 'songs', '#library-list'); await s.locator('#library-list .song-lib-card', { hasText: SONG }).first().click();   // its length is known on this phone, as on any
  await s.waitForFunction(() => /4:12/.test((document.getElementById('si-dur-note') || {}).textContent || ''), null, { timeout: 10000 }).catch(fail);
  await s.locator('#song-info-modal.on [aria-label="Close song details"]').first().click();
  await J.openTab(s, 'home', '#home-menu-btn');
  const banner = s.locator('#oot-home-notices');
  await s.waitForFunction(() => /New setlist: Pier Street Set/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 15000 }).catch(fail);
  await quiet();
  await scene(); await look('banner');
  console.log('[TUT-MUSICIANS banner]', flat(await banner.innerText()));
  R.say(sam, 'banner');
  await RR.along(sam, 'banner', [[banner, 'a banner']]);
  R.say(sam, 'gotit');
  await W.also(sam, 'gotit', banner, 'the banner', up('#oot-notice-sheet .ns-open'), 300); await look('notice');
  await W.also(sam, 'gotit', s.locator('#oot-notice-sheet .ns-open').first(), 'open the gig', up('#oot-gc-box .gc-ack'), 300); await look('gig');
  R.noSaveCut('Got it answers on the same screen: the button gives way to its tick, and the note says Pat can see it');
  await R.sameLabel(sam, s.locator('#oot-gc-box .gc-ack'), 'Got it');
  await W.tapAt(sam, 'gotit', s.locator('#oot-gc-box .gc-ack'), 'Got it', up('#oot-gc-box .gc-acked'), 150); await look('gotit');
  await W.ring(sam, 'gotit', [[s.locator('#oot-gc-box .gc-acked'), 'Pat knows']], 700);
  await end();
  await J.openTab(s, 'sets', '#sll');
  const sc = s.locator('#sll .slc', { hasText: 'Pier Street Set' }).first(); await sc.waitFor();
  const isOpen = () => sc.evaluate((el) => el.classList.contains('expanded-setlist-header'));
  if (!(await isOpen())) await sc.click();
  const row = s.locator('.setlist-expanded-song', { hasText: SONG }).first();
  await row.waitFor({ state: 'visible' }); await row.scrollIntoViewIfNeeded(); await quiet();
  await scene(500); await look('set1');
  R.say(sam, 'view');
  const yt = s.locator('#song-info-modal.on #si-yt');
  await W.tapAt(sam, 'view', row, 'tap a song', async () => { await up('#song-info-modal.on #si-facts')(); if (RECORD) await glide(s, yt, { margin: 24, ms: 300 }); else await yt.scrollIntoViewIfNeeded(); }, 50); await look('song');
  await W.ring(sam, 'view', [[s.locator('#song-info-modal.on #si-key'), 'its key'], [yt, 'YouTube link']]);
  R.say(sam, 'practice');
  const pr = s.locator('.song-menu .sd-lyr-play');
  await W.also(sam, 'practice', s.locator('#song-info-modal.on #si-more'), 'three dots', () => pr.waitFor({ state: 'visible' }), 900); await look('songmenu');
  await R.sameLabel(sam, pr.getByText('Practice this song', { exact: true }).first(), 'Practice this song');
  await W.tapAt(sam, 'practice', pr, 'Practice this song', up('#oot-playalong .rec-stub'), 150); await look('practice');
  await W.practice(sam, 'practice', 'to hear it', 'the lyrics', 1500);
  await end();

  // ── Saturday night: Tonight. ──
  await setClock(J, s, EVE.gig, R, sam);
  await gig.click(); await up('#oot-show .sv-saved[data-saved="true"]')();   // opened once with a signal: the copy is kept
  assert.equal(await s.locator('#oot-show .sv-saved').innerText(), 'Saved for tonight · no signal needed');
  await s.click('#oot-show .sv-close');
  // Off camera, Sam leaves Pier Street Set closed, so the line can open it, and closes Gig mode's lesson notice.
  await J.openTab(s, 'sets', '#sll'); await sc.waitFor();
  if (!(await isOpen())) await sc.click();
  await s.locator('.sl-stage-go').first().click(); await up('#oot-stagemode')(); await s.waitForTimeout(800);
  if (await s.locator('#oot-stagemode .sm-tip-no').count()) await s.click('#oot-stagemode .sm-tip-no');
  await s.locator('#oot-stagemode .sm-x').first().click(); await s.waitForSelector('#oot-stagemode', { state: 'detached', timeout: 10000 }).catch(fail);
  if (await isOpen()) { await sc.click(); await s.waitForFunction(() => !document.querySelector('#sll .expanded-setlist-header'), null, { timeout: 10000 }); }
  await imagesReady(s);
  await J.openTab(s, 'home', '#home-menu-btn'); await quiet();
  await scene(); await look('tonight');
  console.log('[TUT-MUSICIANS card]', flat(await gig.innerText()), await gig.evaluate((e) => e.tagName + ' ' + (e.getAttribute('aria-label') || '')));
  R.say(sam, 'tonight');
  await W.tapAt(sam, 'tonight', gig, 'tap the gig', async () => { await up('#oot-show .sv-loadin')(); if (RECORD) { await s.waitForTimeout(300); await glide(s, s.locator('#oot-show .sv-maps'), { margin: 16, ms: 500 }); } else await s.locator('#oot-show .sv-maps').scrollIntoViewIfNeeded(); }, 200); await look('show');
  console.log('[TUT-MUSICIANS page]', flat(await s.locator('#oot-show .sv-grid').innerText()), '|', flat(await s.locator('#oot-show .sv-maps').innerText()), '|', flat(await s.locator('#oot-show .sv-saved').innerText()));
  R.say(sam, 'page');
  if (RECORD) {
    const at = (t) => R.until(t / L.dur('page'), 0);
    await at(W.start('page', 'the times')); await R.spot(sam, s.locator('#oot-show .sv-grid'));
    await at(W.start('page', 'directions')); await R.spot(sam, s.locator('#oot-show .sv-maps'));
    await at(W.end('page', 'directions') + 0.35); await W.off(sam);   // the page goes back to its top with nothing ringed
    await glide(s, s.locator('#oot-show .sv-saved'), { to: 0, ms: 400 });
    await at(W.start('page', 'Saved for tonight')); await R.spot(sam, s.locator('#oot-show .sv-saved'));
    await R.until(1, 0); await s.waitForTimeout(400); await W.off(sam);
  }
  await W.move(sam, s.locator('#oot-show .sv-close'), up('#oot-twin .oot-pill-gig'), 150);
  await W.move(sam, tab('sets'), () => sc.waitFor({ state: 'visible' }), 200); await look('sets');
  R.say(sam, 'stage');
  const go = s.locator('.sl-stage-go').first();
  await W.also(sam, 'stage', sc, 'open the setlist', () => go.waitFor({ state: 'visible' }), 500); await look('set');
  if (RECORD) R.afterNextTap(async () => { await up('#oot-stagemode')(); await s.waitForTimeout(1500); });
  await P.tap(sam, go, 'Gig mode');
  await up('#oot-stagemode')(); await look('stage');
  assert.equal(await s.locator('#oot-stagemode .sm-tip').count(), 0);
  await end();
  await s.locator('#oot-stagemode .sm-x').first().click();

  // ── Monday, Dec 21: payday. ──
  await setClock(J, p, EVE.pay); await setClock(J, s, EVE.pay, R, sam);
  await rosaJoins(J, p, L.INIT + '\n' + movingClock(EVE.pay), BANDS.harbor.name);
  await splitPier(J, p); await addPayout(p);
  await J.openTab(s, 'pay', '#pay-owe'); await s.waitForFunction(() => /\$300/.test((document.getElementById('pay-owe') || {}).innerText || ''), null, { timeout: 15000 }).catch(fail);
  await J.openTab(s, 'home', '#home-menu-btn'); await quiet();
  await scene(); await look('payday');
  R.say(sam, 'owed');
  await W.tapAt(sam, 'owed', tab('pay'), 'Pay', up('#pay-owe')); await look('pay');
  await W.ring(sam, 'owed', [[s.locator('#pay-owe'), 'what the band']]);
  const lock = s.locator('.pay-vis-t', { hasText: 'Only you and your bandleaders see your pay' }).first().locator('xpath=..');   // the row, its lock included
  console.log('[TUT-MUSICIANS pay]', flat(await s.locator('#pay-owe').innerText()), '|', flat(await lock.innerText()));
  R.say(sam, 'private');
  await RR.along(sam, 'private', [[lock, 'Only you']]);
  R.say(sam, 'payme');
  const hp = s.locator('#pay-action-sheet .songs-sheet-btn', { hasText: 'How to pay me' }).first();
  await W.also(sam, 'payme', s.locator('#pay-menu-btn'), 'three dots', () => hp.waitFor({ state: 'visible' }), 900); await look('paymenu');
  await R.sameLabel(sam, hp.getByText('How to pay me', { exact: true }).first(), 'How to pay me');
  const venmo = s.locator('#oot-pay-handles .hp-venmo');
  await W.tapAt(sam, 'payme', hp, 'How to pay me', up('#oot-pay-handles .hp-venmo')); await look('payme');
  if (RECORD) { await R.spot(sam, venmo); await s.waitForTimeout(500); }
  await R.type(sam, venmo, '@sam-okafor', 50);
  const savedV = s.locator('#app-toast').filter({ hasText: /^Saved: how to pay you$/ });
  R.noSaveCut('Save closes the box onto Pay, and its note says it is saved');
  await W.also(sam, 'payme', s.locator('#oot-pay-handles .hp-save'), 'save', () => savedV.waitFor({ state: 'visible', timeout: 10000 }), 150); await look('saved');
  if (RECORD) { await R.spot(sam, savedV); await s.waitForTimeout(900); await R.unspot(sam); }
  await end();

  // Off camera: Pat pays Sam and records it.
  await J.closeOverlays(s); await J.openTab(s, 'home', '#home-menu-btn');
  await openMarkPaid(p, 'venmo');   // the way Sam just gave
  await p.click('#oot-pay-mark .pm-go');
  await waitForToast(p, (t) => /^Paid: Sam Okafor \$300\.00/.test(t.text));
  await s.waitForFunction(() => /marked you paid \$300\.00/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 15000 }).catch(fail);
  await quiet();
  await scene(); await look('paid');
  R.say(sam, 'paid');
  await RR.along(sam, 'paid', [[banner, 'a note']]);
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-MUSICIANS taps]', JSON.stringify(P.taps()));

  const mine = Object.values(await listDocs(testEnv, `bands/${B}/gigNotices`)).filter((x) => x && x.ackAt);
  assert.equal(mine.length, 1, 'Pat can see Sam\'s Got it');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vs = RECORD ? await s.video().path() : null, closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);
  checkRoll(sam, vs, closedAt, { marked: true });
  if (RECORD) keepTake(L, { sam: vs }, R);
  if (RECORD) console.log('[TUT-MUSICIANS cut]', JSON.stringify(cut2(L, { sam: vs }, R.cues, R.segs, R.zooms)));
});
