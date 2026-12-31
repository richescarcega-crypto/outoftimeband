// Browser story TUT-FINDWAY (Dec 29, first films): "Find your way around", in template 2, all on Sam's phone (a bass
// player): Home, the tabs, one look at each tab, a red mark and the bell (Pat's setlist, answered Got it), the three
// dots, then Home's Help & tutorials: search Venmo, Take me there and Show me.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the band's history is written straight to the emulator database with admin access (lesson-band.mjs
//     seedHistory); join stamps and colours rewritten;
//   - THE RECORDING: Harbor Lights is a fictional song; its recording is a plain stand-in player (addInitScript);
//   - THE KEY: a stand-in YouTube key and the test's own answer for the recording's length, 4:12 (recLength), as a
//     build with its key has;
//   - the invitation links are handed between phones by the test, off camera; the art and profile photos go to the app's
//     pickers with setInputFiles;
//   - off camera, through the app's own screens: Pat gives Harbor Lights its recording, lyrics and scroll times, sends
//     the setlist and a Band Chat message; Jo fills in a phone number and email; Sam mutes Band Chat's pop-ups (so the
//     message shows as a red mark) and has opened each tab once; Sam closes the gig before the three dots scene;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2);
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
import { lessonBand } from './lesson-band.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { glide } from './tutorial-holddim.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { typeInLine } from './tutorial-calfind.mjs';
import { REC, CFG, SONG, recLength, songReady, byWord } from './tutorial-firsts.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('find-your-way', { v2: true });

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

test('TUT-FINDWAY Find your way around: the tabs, the red marks, the bell, the three dots and Help, on Sam\'s phone', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L), W = byWord(R, P, L);
  const pat = await J.phone('TUTFW-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  await pat.ctx.addInitScript(REC, CFG); await recLength(pat.ctx);
  const sam = await J.phone('TUTFW-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);
  await sam.ctx.addInitScript(REC, CFG); await recLength(sam.ctx);
  const jo = await J.phone('TUTFW-jo', [], L.INIT, L.VCTX);
  jo.t0 = Date.now();
  const p = pat.page, s = sam.page, j = jo.page;
  let n = 0; const O = process.env.LOOK;
  const look = async (k) => { if (O && !RECORD) { await s.waitForTimeout(500); await s.screenshot({ path: `${O}/A${String(++n).padStart(2, '0')}-${k}.png` }); } };
  s.on('dialog', (x) => x.dismiss().catch(() => {}));
  const { bands } = await lessonBand(J, testEnv, { pat, sam, jo }, { trio: false, without: ['set-pier:pub', 'set-pier:pub2', 'pay-harborfest:paid'] });
  const B = bands.harbor;
  for (const x of [p, s]) { await x.reload(); await x.waitForSelector('#tabs #tb-songs', { state: 'visible', timeout: 30000 }); }
  await songReady(J, p);
  // Off camera, Pat sends the setlist, then says so in Band Chat.
  await J.openTab(p, 'sets', '#sll');
  const pc = p.locator('#sll .slc', { hasText: 'Pier Street Set' }).first(); await pc.waitFor();
  if (!(await pc.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await pc.click();
  await p.locator('.setlist-expanded-kebab').first().click();
  await p.locator('button.songs-sheet-btn', { hasText: 'Publish for the gig' }).first().click();
  await p.click('#oot-pub .pub-save');
  await waitForToast(p, (t) => /^Published revision 1/.test(t.text));
  await J.openTab(p, 'chat', '#sc-chat');
  await p.locator('#sc-chat').getByText('Band Chat', { exact: true }).first().click();
  const box = p.locator('#sc-chat textarea:visible, #sc-chat input[type="text"]:visible').first();
  await box.fill('The Pier Street setlist is out. Have a look when you can.');   // sent while Sam is on Pay
  // Off camera, Jo's phone: Mates → Jo's ⋮ → My phone & email, as any bandmate fills it in.
  await J.openTab(j, 'band', '#ml');
  await j.locator('#ml [data-mid]', { hasText: 'Jo Marsh' }).first().locator('.oot-pop-kebab').click();
  await j.click('.cal-ev-menu .mbr-contact');
  await j.fill('#oot-mbr-contact .mc-ph', '555-0151'); await j.fill('#oot-mbr-contact .mc-em', 'jo@example.com');
  await j.fill('#oot-mbr-contact .mc-addr', '41 Mill Lane, Harbor City'); await j.fill('#oot-mbr-contact .mc-bday', '04-17');
  await j.click('#oot-mbr-contact .mc-save');
  await waitForToast(j, (x) => /Phone & email saved/.test(x.text));
  await jo.ctx.close();
  // Off camera, Sam's phone: Home ⋮ → My notifications → Band chat: Mute, so a chat message shows as a red mark, no pop-up.
  await J.openTab(s, 'home', '#home-menu-btn');
  await s.click('#home-menu-btn');
  await s.locator('#home-menu-popup button', { hasText: 'My notifications' }).first().click();
  await s.click('#oot-prefs .np-row[data-cat="chatter"] .np-opt[data-v="mute"]');
  await s.click('#oot-prefs .np-save');
  await s.waitForSelector('#oot-prefs', { state: 'detached', timeout: 10000 }).catch(async () => { await s.click('#oot-prefs .np-close').catch(() => {}); });
  await s.waitForSelector('#oot-home-notices', { timeout: 20000 });
  // Off camera, Sam has been round the app before: the pictures are loaded, Pier Street Set and Jo's card are open.
  const kept = async () => {
    await J.openTab(s, 'songs', '#library-list'); await imagesReady(s);
    await s.locator('#library-list .song-lib-card', { hasText: SONG }).first().click();   // its length is known on this phone, as on any
    await s.waitForFunction(() => /4:12/.test((document.getElementById('si-dur-note') || {}).textContent || ''), null, { timeout: 10000 });
    await s.locator('#song-info-modal.on [aria-label="Close song details"]').first().click();
    await J.openTab(s, 'chat', '#sc-chat'); await imagesReady(s);
    await J.openTab(s, 'pay', '#pay-owe');
    await J.openTab(s, 'home', '#home-menu-btn'); await s.click('#home-menu-btn');
    await s.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).first().click(); await s.waitForSelector('#hlp-find-input'); await imagesReady(s);
    await s.fill('#hlp-find-input', 'Venmo'); await s.waitForTimeout(800); await imagesReady(s); await s.fill('#hlp-find-input', '');
    await J.closeOverlays(s); await s.waitForFunction(() => !document.querySelector('#hlp-find-input'), null, { timeout: 5000 }).catch(() => s.locator('#oot-help [aria-label*="lose"]').first().click());
    await J.openTab(s, 'band', '#ml'); await imagesReady(s);
    await s.locator('#ml [data-mid]', { hasText: 'Jo Marsh' }).first().click({ position: { x: 200, y: 20 } });
    await J.openTab(s, 'sets', '#sll');
    await s.locator('#sll .slc', { hasText: 'Pier Street Set' }).first().click();
    await s.locator('.sl-stage-go').first().waitFor({ state: 'visible' });
  };
  await kept();
  await J.openTab(s, 'home', '#home-menu-btn');
  await artShows(s);
  if (RECORD) { await s.waitForTimeout(6500); await toastsGone(s); }

  const tab = (k) => s.locator('#tb-' + k);
  const up = (sel) => () => s.waitForSelector(sel, { state: 'visible', timeout: 15000 }).catch(async (e) => { if (O) await s.screenshot({ path: `${O}/A-fail.png` }); throw e; });
  let g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  await look('home');
  R.say(sam, 'hook');
  await R.until(1, 0); await P.hold(sam, 500);

  R.say(sam, 'home');
  await RR.along(sam, 'home', [[tab('home'), 'Home'], [s.locator('#oot-twin .oot-pill-reh'), 'next rehearsal'], [s.locator('#oot-twin .oot-pill-gig'), 'next gig']]);
  R.say(sam, 'tabs');
  await RR.along(sam, 'tabs', [[s.locator('#tabs'), 'tabs']]);

  const day = (d) => s.locator('#sc-cal .dc', { has: s.locator('.dn', { hasText: new RegExp('^' + d + '$') }) }).first();
  R.say(sam, 'cal');
  await W.tapAt(sam, 'cal', tab('cal'), 'Calendar', up('#sc-cal .dc')); await look('cal');
  await W.ring(sam, 'cal', [[[day(15), day(19)], 'gigs']]);

  // Songs: the tab is tapped first, with no words, so the line can open a song: its key, lyrics and recording.
  await W.move(sam, tab('songs'), up('#library-list .song-lib-card')); await look('songs');
  const card = s.locator('#library-list .song-lib-card', { hasText: SONG }).first();
  R.say(sam, 'songs');
  const yt = s.locator('#song-info-modal.on #si-yt'), ly = s.locator('#song-info-modal.on #si-lyrics');
  await W.tapAt(sam, 'songs', card, 'band', async () => { await up('#song-info-modal.on #si-facts')(); if (RECORD) await glide(s, ly, { margin: 24, ms: 300 }); }, 50); await look('song');
  await W.ring(sam, 'songs', [[s.locator('#song-info-modal.on #si-key'), 'with keys'], [[yt, ly], 'recordings']]);
  R.seg.end(g, sam);
  await s.locator('#song-info-modal.on [aria-label="Close song details"]').first().click(); await up('#library-list .song-lib-card')(); await s.waitForTimeout(1400);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 400);

  await W.move(sam, tab('sets'), up('.sl-stage-go')); await look('sets');
  R.say(sam, 'sets');
  await W.ring(sam, 'sets', [[s.locator('.setlist-expanded-song').first(), 'Setlists'], [s.locator('.sl-stage-go').first(), 'Gig mode']]);

  await W.move(sam, tab('chat'), up('#sc-chat')); await look('chat');   // with no words, so both chats are ringed as they're said
  R.say(sam, 'chat');
  const row = (name) => s.locator('#sc-chat').getByText(name, { exact: true }).first();
  await W.ring(sam, 'chat', [[row('Band Chat'), 'In Chat'], [row('Jo Marsh'), 'just one']]);

  R.say(sam, 'mates');
  await W.tapAt(sam, 'mates', tab('band'), 'Mates', up('#ml [data-mid]')); await look('mates');
  await W.ring(sam, 'mates', [[s.locator('#ml [data-mid]').first(), "who's"], [[s.getByText('Phone:', { exact: true }).locator('xpath=..'), s.getByText('Email:', { exact: true }).locator('xpath=..')], 'how to reach']]);

  R.say(sam, 'pay');
  await W.tapAt(sam, 'pay', tab('pay'), 'Pay', up('#pay-owe')); await look('pay');
  await box.press('Enter');   // Pat's message, on Pat's phone
  await W.ring(sam, 'pay', [[s.locator('.pay-sum-mine'), 'what you earned'], [s.locator('#pay-owe'), 'still owes']]);

  R.say(sam, 'red');
  await tab('chat').locator('.tact-dot').waitFor({ state: 'visible', timeout: 10000 });
  await RR.along(sam, 'red', [[tab('chat'), 'red mark']]);
  const bell = s.locator('#oot-band-bar .bb-bell');
  R.say(sam, 'bell');
  assert.equal(flat(await bell.locator('b').innerText()), '1');
  await RR.along(sam, 'bell', [[bell, 'the bell']]);
  R.say(sam, 'tapbell');
  const item = s.locator('#oot-notice-sheet .ns-item').first();
  await W.tapAt(sam, 'tapbell', bell, 'the bell', up('#oot-notice-sheet .ns-item')); await look('bell');
  assert.match(flat(await item.innerText()), /New setlist: Pier Street Set/);
  await W.ring(sam, 'tapbell', [[item, 'list']]);
  const open = s.locator('#oot-notice-sheet .ns-open').first();
  R.say(sam, 'open');
  if (RECORD) R.afterNextTap(async () => { await s.waitForSelector('#oot-gc-box .gc-ack'); await s.waitForTimeout(500); });
  await P.tap(sam, open, 'Open the gig in Harbor Street Band');
  await s.waitForSelector('#oot-gc-box .gc-ack'); await look('gig');
  R.say(sam, 'gotit');
  const got = s.locator('#oot-gc-box .gc-ack');
  R.noSaveCut('Got it answers on the same screen: the button gives way to its tick, and the note says who can see it');
  await W.tapAt(sam, 'gotit', got, 'Got it', up('#oot-gc-box .gc-acked')); await look('gotit');
  await W.ring(sam, 'gotit', [[s.locator('#oot-gc-box .gc-acked'), 'your bandleader']]);
  // Off camera, Sam closes the gig: it was opened from Pay's bell, over the Calendar.
  R.seg.end(g, sam);
  await s.locator('#gig-detail-modal .oot-close, #gig-detail-modal [aria-label*="lose"]').first().click(); await up('#cal-viewbar .cal-more')(); await look('closed');
  if (RECORD) { await s.waitForTimeout(1400); await toastsGone(s); }
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 700);

  R.say(sam, 'dots');
  await RR.along(sam, 'dots', [[s.locator('#cal-viewbar .cal-more'), 'three dots']]);
  // Home is opened first, with no words, so its tab and its three dots are ringed as they're said, and the dots tapped.
  await W.move(sam, tab('home'), up('#home-menu-btn'));
  R.say(sam, 'help');
  if (RECORD) { await R.spot(sam, tab('home')); await R.until(W.end('help', 'go to') / L.dur('help'), 0); }
  if (RECORD) R.afterNextTap(async () => { await s.waitForSelector('#home-menu-popup button'); await s.waitForTimeout(1200); });
  await P.quick(sam, s.locator('#home-menu-btn'));
  const hb = s.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).first();
  await hb.waitFor({ state: 'visible' }); await look('menu');
  R.say(sam, 'menu');
  if (RECORD) R.afterNextTap(async () => { await s.waitForSelector('#hlp-find-input'); await s.evaluate(() => document.querySelectorAll('#oot-help img[loading=lazy]').forEach((i) => { i.loading = 'eager'; })); await imagesReady(s); await s.waitForTimeout(900); });
  await P.tap(sam, hb, 'Help & tutorials', hb.getByText('Help & tutorials', { exact: true }).first());
  await s.waitForSelector('#hlp-find-input'); await look('help');
  const find = s.locator('#hlp-find-input');
  R.say(sam, 'type');
  if (RECORD) { await R.spot(sam, find); await R.until(W.start('type', 'type Venmo') / L.dur('type'), 0); }
  await typeInLine(R, L, sam, find, 'Venmo');
  if (RECORD) { await R.until(1, 0); await R.unspot(sam); }
  const go = s.locator('#oot-help .hlp-ff .hlp-ff-go').first(), show = s.locator('#oot-help .hlp-gtile[data-g="pay-me"]').first();
  await go.waitFor({ state: 'visible' }); await look('venmo');
  R.say(sam, 'take');
  await RR.along(sam, 'take', [[go, 'Take me there']]);
  R.say(sam, 'show');
  await RR.along(sam, 'show', [[show, 'Show me']]);
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-FINDWAY taps]', JSON.stringify(P.taps()));

  const mine = Object.values(await listDocs(testEnv, `bands/${B}/gigNotices`)).filter((x) => x && x.ackAt);
  assert.equal(mine.length, 1, 'Pat can see Sam\'s Got it');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vs = RECORD ? await s.video().path() : null, closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);
  checkRoll(sam, vs, closedAt, { marked: true });
  if (RECORD) keepTake(L, { sam: vs }, R);
  if (RECORD) console.log('[TUT-FINDWAY cut]', JSON.stringify(cut2(L, { sam: vs }, R.cues, R.segs, R.zooms)));
});
