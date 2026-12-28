// Browser story TUT0: the lesson "Watch the overview", the first video a new band sees, on two phones, in template 2.
// Dec 17 (request 291): it sets the stage first (two phones, whose phone, the band's name, the role pill, the bell and
// Bands), keeps announcements to one line, and follows the tabs in order (Chat after Setlists).
// Re-made Dec 15 from the bandleader's line-by-line notes: each Home shortcut ringed while its own words are said;
// Chat shown as a tab with its red mark (messaging has its own lesson); Calendar's key, Dec 19's gold ticket and
// shared events, then Sam's phone with the same gig; the gig's details (load-in, then show time) and what the flyer
// maker does, without its options; Songs (two ways to fill it); Setlists (the tab, the setlist lessons go deeper);
// Mates (profiles, the Contact list, Marco held two seconds); Pay through the Pay log; Help & tutorials with every group
// closed, then Start here opened, held two seconds and closed; then Send feedback. It ends on the GigLine logo with a
// welcome, where the videos are and where to start (the bandleader, Dec 17): the overview stands alone (no Next).
// Dec 24 (lesson-band step 2): it starts from the shared lesson band (lesson-band.mjs), so the tour shows a working
// band: 44 songs, the Pier Street Set (12 songs), seven contacts, the band's pay history, and Pat's second band, The Low
// Tide Trio (its own art; Dana leads it, Maya sings). Pat's Dec 22 Personal entry starts shared as busy (BUSY-MARK), so
// Sam's month shows a silver busy badge there, never what it is. No YouTube: the album art lines are gone (review rule 4).
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/overview/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, rehearsals, setlists, chat, contacts, pay) is written straight to
//     the emulator database by lessonBand's seedHistory (admin access); Harbor Fest's payout is logged but not yet paid
//     out (without 'pay-harborfest:paid'), so Who's owed has people in it. joinOrder rewrites the join stamps;
//   - the invitation links are handed between phones by the test (a person would text them), off camera; Eli, Jo, Dana
//     and Maya join on phones that are closed straight after;
//   - the bands' logos and photos, and the profile photos, are given to the app's pickers with setInputFiles, off camera;
//   - off camera, through the app's own screens: the announcement (Home ⋮ → Announcements), Sam's message in Band Chat
//     (the red mark on Pat's Chat tab), Sam's phone, email, address and birthday (Mates ⋮ → phone & email), Pat's
//     Personal entry on Dec 22 (Calendar → the date → Personal), and Help & tutorials opened once with Start here closed;
//   - the phones' clock is set to Thursday Dec 10, 6:20 PM by an init script (template 2), in the plain run too, and
//     Home's "New here?" banner starts dismissed (localStorage, as its ✕ leaves it);
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - the GigLine title card at the end is laid over the phone with page.evaluate (a filming device, not the app);
//   - footage only: the gold ring and dim, tap ripples (cleared with page.evaluate once the screen under them is gone),
//     badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys, menuCameBack, homeMenuItem } from './journeys.mjs';
import { startAssistSender } from './assist-sender.mjs';
import { toastTap } from './tutorial-recut.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { RECORD, lesson, recorder, cut2, flat, clearTapRing } from './tutorial-kit.mjs';
import { lessonBand, CAST, BANDS, PIER, HARBOR_SONGS, setTitles, catalogue } from './lesson-band.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { artShows, paced, FIX } from './tutorial-paced.mjs';
import { glide } from './tutorial-holddim.mjs';
import path from 'node:path';

// OVSHOTS=<dir> (plain runs only): screenshots of the setlist, profile and Contacts beats, dark and light.
// SHORTCUT a customer can't take: the theme is flipped with page.evaluate (body.light) for the light picture.
/** Request 277: the GigLine title card, a filming device laid over the phone (page.evaluate; not part of the app and
 *  not something a musician sees): the stacked gold logo, as large as the screen allows, on its own gold. */
async function logoCard(pg, on) {
  await pg.evaluate((show) => {
    let c = document.getElementById('ov-logo-card');
    if (!show) { if (c) c.remove(); return; }
    if (c) return;
    c = document.createElement('div'); c.id = 'ov-logo-card';
    // Logo review (Dec 25, take 55): the new pack's square has its own gold gradient (#f8cf29 at the top to #f0ba0c at the
    // bottom), so on a flat gold card it showed as a pasted box. The square now fills the width, and the card above and
    // below it carries on its own top and bottom rows (the same picture, stretched), so no edge shows.
    const L = 'brand/GigLine-stacked-gold.png';
    c.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#f5c619;display:flex;flex-direction:column;';
    c.innerHTML = '<div style="flex:1;background:url(' + L + ') top/100% 4000% no-repeat"></div>' +
      '<img src="' + L + '" alt="GigLine" style="width:100%;display:block">' +
      '<div style="flex:1;background:url(' + L + ') bottom/100% 4000% no-repeat"></div>';
    document.body.appendChild(c);
  }, on);
  if (on) await pg.waitForFunction(() => { const i = document.querySelector('#ov-logo-card img'); return i && i.complete && i.naturalWidth > 0; });
}
async function ovShot(pg, name) {
  const dir = process.env.OVSHOTS; if (!dir || RECORD) return;
  const fs = await import('node:fs'); fs.mkdirSync(dir, { recursive: true });
  for (const light of [false, true]) {
    await pg.evaluate((l) => document.body.classList.toggle('light', l), light); await pg.waitForTimeout(250);
    await pg.screenshot({ path: dir + '/' + name + (light ? '-light' : '-dark') + '.png' });
  }
  await pg.evaluate(() => document.body.classList.remove('light'));
}
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser, worker;
const J = journeys(() => server);
const L = lesson('overview', { v2: true });
// OVERVIEW-ASSISTANT (Dec 26): the live app's Assistant settings, as production/build-live.mjs writes them when the
// live assistant worker is set (named shortcut: injected by an init script). The worker's address is answered by the
// REAL worker code in stub mode on this machine (assist-sender.mjs), through a Playwright route.
const LIVE_ASSIST = 'https://oot-assist-live.lessons.workers.dev';
const ASSIST_CFG = `window.OOT_ASSIST_LIVE = true; window.OOT_ASSIST_URL = ${JSON.stringify(LIVE_ASSIST)}; window.OOT_ASSIST_CONFIRM = true;`;
const ASSIST_WORDS = 'Juniper Lodge offered us Saturday, January 9. Load-in 6, set at 8, 600 dollars';
async function assistRoute(ctx) {
  await ctx.route(LIVE_ASSIST + '/**', async (r) => {
    const resp = await r.fetch({ url: r.request().url().replace(LIVE_ASSIST, worker.url) });
    await r.fulfill({ response: resp });
  });
}
// FLYER-B (Dec 22): the flyer screen changed (poster first, tools in ⋮). This lesson's script still names the old
// controls (Use a photo, Style, Save flyer, the size buttons), so it isn't filmed again until it is re-scripted.
const GIG = PIER.name, DAY = PIER.day, SET = 'Pier Street Set', SIDE = BANDS.trio.name, SALLY = catalogue().mustang.title;
const NSET = setTitles('set-pier').length;   // 12
const EARLY = 'Can we run ' + SALLY + " first at Tuesday's rehearsal?";   // off camera: the red mark on Pat's Chat tab
const ANN = 'Pier Street Social is confirmed for Saturday the 19th. Load-in at 5:30, side door on Pier Road.';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
  worker = await startAssistSender({ origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (worker) await worker.close();
  if (testEnv) await testEnv.cleanup();
});

const PDAY = 22;   // Pat's Personal event (request 296): an empty date in December 2026
const dateCell = (pg, d) => pg.locator('#sc-cal .dc', { has: pg.locator('.dn', { hasText: new RegExp('^' + d + '$') }) }).first();
/** A person's swipe (mouse wheel over the sheet) until `el`'s bottom clears `cover`'s top (a sticky footer), if needed. */
async function swipeIntoView(pg, el, cover) {
  for (let i = 0; i < 6; i++) {
    const a = await el.boundingBox(), c = await cover.boundingBox().catch(() => null);
    if (!a || !c || a.y + a.height + 8 <= c.y) return;
    await pg.mouse.move(206, Math.max(100, a.y - 40));
    await pg.mouse.wheel(0, Math.ceil(a.y + a.height + 16 - c.y));
    await pg.waitForTimeout(350);
  }
}
// Dec 24: no offsetParent test (the note is position: fixed, so offsetParent is always null and the wait passed at once).
const toastsOff = (pg) => pg.waitForFunction(() => { const t = document.getElementById('app-toast'); return !t || t.style.display === 'none' || getComputedStyle(t).opacity === '0'; }, null, { timeout: 20000 }).catch(() => {});

test('TUT0 Watch the overview: Pat sets the stage (two phones, role, bell), then tours Home, Calendar, Songs, Setlists, Chat, Mates and Pay in tab order; Sam\'s phone has the same plan', { timeout: 900000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  // richRules' wording check skips "twophones", the bandleader's own opening (request 291), which names each phone's
  // role on purpose: it sets the stage before any phone switch.
  const R = recorder(L), P = paced(R), RR = richRules(R, Object.assign({}, L, { SCRIPT: { lines: L.SCRIPT.lines.filter((l) => l.id !== 'twophones') } }));
  const pat = await J.phone('TUT0-pat', [], L.INIT + '\n' + ASSIST_CFG, L.VCTX);
  await assistRoute(pat.ctx);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const sam = await J.phone('TUT0-sam', [], L.INIT + '\n' + ASSIST_CFG, L.VCTX);
  await assistRoute(sam.ctx);
  await rollCamera(sam);
  const sp = sam.page;
  // SEEDED DATA (lessonBand): both bands and their history. Harbor Fest's payout is logged, not yet paid out.
  await lessonBand(J, testEnv, { pat, sam }, { without: ['pay-harborfest:paid'] });

  // ── Off camera, through the app's own screens. ──
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup .songs-sheet-btn', { hasText: 'Announcements' }).first().click();
  await p.waitForSelector('#oot-ann .ann-composer');
  await p.click('#oot-ann .ann-composer summary');
  await p.fill('#oot-ann .ann-new', ANN);
  await p.click('#oot-ann .ann-post');
  await waitForToast(p, (t) => /^Posted to the band/.test(t.text));
  await p.click('#oot-ann .ann-close');
  await J.openBandChat(sp);
  await sp.fill('#cin', EARLY);   // Sam's earlier message (off camera); the one Pat reads on camera, Sam sends on camera
  await sp.click('#send-btn');
  await sp.locator('#cmsgs', { hasText: EARLY }).waitFor();
  // Request 270: Sam's own phone, email, address and birthday (Mates → Sam's ⋮ → phone & email), off camera, through
  // the app's own screens on Sam's phone, so Sam's profile has something to show when Pat opens it.
  await J.openTab(sp, 'band', '#band-roster-menu-btn');
  await sp.locator('#ml [data-mid]', { hasText: 'Sam Okafor' }).first().locator('.oot-pop-kebab').click();
  await sp.click('.cal-ev-menu .mbr-contact');
  await sp.waitForSelector('#oot-mbr-contact .mc-bday');
  await sp.fill('#oot-mbr-contact .mc-ph', '555-0187');
  await sp.fill('#oot-mbr-contact .mc-em', CAST.sam.email);
  await sp.fill('#oot-mbr-contact .mc-addr', 'Harbor City');
  await sp.fill('#oot-mbr-contact .mc-bday', '04-12');
  await sp.click('#oot-mbr-contact .mc-save');
  await waitForToast(sp, (t) => /Phone & email saved/.test(t.text));
  await J.openTab(sp, 'home', '#home-menu-btn');
  // Request 296: Pat's own Personal event (purple) on December 22, made off camera through Pat's own screens (Calendar →
  // the date → Personal). BUSY-MARK (Dec 24): a new entry starts shared as busy, so Sam's month shows a silver busy badge
  // on Dec 22, never the title.
  await J.openTab(p, 'cal', '#sc-cal.on .dc');
  await dateCell(p, PDAY).click();
  await p.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 });
  if (!(await p.locator('#evm.on').count())) { await p.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await p.waitForSelector('#evm.on'); }
  await p.click('#evm button[data-type="personal"]');
  await p.waitForSelector('#oot-personal .ps-save');
  await p.fill('#oot-personal .ps-title', 'Dentist');
  await p.fill('#oot-personal .ps-start', '10:00 AM'); await p.fill('#oot-personal .ps-end', '11:00 AM');
  await p.click('#oot-personal .ps-save');
  await p.waitForSelector('#oot-personal', { state: 'detached' });
  await waitForToast(p, (t) => /only you see it/.test(t.text) && /Harbor Street Band/.test(t.text) && /only that you/.test(t.text));
  // The setlist card starts closed, as Setlists opens.
  await J.openTab(p, 'sets', '#sll .slc');
  const card = p.locator('#sll .slc', { hasText: SET }).first();
  if (await card.evaluate((el) => el.classList.contains('expanded-setlist-header'))) await card.click();
  await J.openTab(p, 'home', '#home-menu-btn');
  // Off camera, through the app's own screens: Pat has opened Help & tutorials once before and closed Start here, so on
  // camera every group shows closed (Dec 15 review: the groups below Start here were off the bottom of the video).
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup .hm-help').click();
  await p.waitForSelector('#oot-help .hlp-overview', { state: 'visible' });
  if (await p.getAttribute('#oot-help #hlp-t-start', 'aria-expanded') === 'true') await p.click('#oot-help #hlp-t-start');
  await p.click('#oot-help .hlp-close');
  await p.waitForSelector('#oot-help .hlp-overview', { state: 'hidden' });
  await menuCameBack(p);   // CLOSE-BACK-ALL: closing Help brings back the Home ⋮ it was opened from; its × closes it
  await artShows(p); await artShows(sp);   // rule 7: every Home on camera has the band's logo and photo
  const chatDot = p.locator('#tb-chat .tact-dot');
  await chatDot.waitFor({ state: 'visible', timeout: 20000 });   // Sam's message: a red mark on Pat's Chat tab
  await toastsOff(p); await toastsOff(sp);
  // Sam got the band's plan: the gig and the announcement on Home (checked here, off camera), then Calendar, where Sam's
  // phone is filmed. The gig's ticket is on Dec 19 and the rehearsal's mark on Dec 15, as on Pat's.
  assert.match(flat(await sp.locator('#oot-twin .oot-pill-gig').first().innerText()), new RegExp('^NEXT GIG ' + GIG + ' Sat, Dec ' + DAY + ' · Load-in ' + PIER.loadin + '$'));
  assert.equal(flat(await sp.locator('#announce-card .ann-b-card .ann-b-text').innerText()), ANN);
  if (RECORD) await p.waitForTimeout(1500);

  // ── Pat: Home. ──
  await logoCard(p, true);   // request 278: the video opens on the GigLine logo
  let g = R.seg.start(pat, 'pat');
  R.seg.badge(g, pat, '');   // the GigLine logo isn't anyone's phone: no badge over it
  await P.hold(pat, 1000);
  R.say(pat, 'welcome');
  await R.settle();
  if (RECORD) await p.waitForTimeout(900);
  await logoCard(p, false);
  R.seg.badge(g, pat, CAST.pat.badge);
  await P.hold(pat, 1000);   // Home is up before its line is said
  R.say(pat, 'intro');
  await R.show(pat, p.locator('#oot-home-logo'));   // the band's own logo: "your band"
  await R.settle();
  // Request 291 (Dec 17): set the stage before Home. Two phones; the whose-phone label (laid on in the cut, above the
  // app, so it isn't ringed); the band's name; the role pill (Owner here, Musician on Sam's phone: it shows the role,
  // not the name); the bell and Bands.
  const bar = p.locator('#oot-band-bar');
  assert.equal(flat(await bar.locator('.bb-name').innerText()), 'Harbor Street Band');
  assert.equal(flat(await bar.locator('.bb-role').innerText()), 'Owner');
  assert.equal(flat(await sp.locator('#oot-band-bar .bb-role').innerText()), 'Musician');
  assert.equal(flat(await bar.locator('.bb-switch').innerText()), 'Bands', 'the band bar button reads Bands');
  R.say(pat, 'twophones');
  await R.settle();
  R.say(pat, 'badge');
  await R.settle();
  R.say(pat, 'bandname');
  await R.show(pat, bar.locator('.bb-name'));
  await R.settle();
  R.say(pat, 'role');
  await R.show(pat, bar.locator('.bb-role'));   // review r2-B: Owner only (Sam's Musician pill isn't on screen)
  await R.settle();
  R.say(pat, 'bell');
  await R.show(pat, bar.locator('.bb-bell'));
  await R.settle();
  // Request 292: Pat's second band (made off camera) shows on Switch's "Choose a band". Review r2-B: the screen's own
  // words, and the way back shown on camera (Pat taps Harbor Street Band, ringed), with no silent wait on the list.
  R.say(pat, 'projects');
  await R.settle();
  R.say(pat, 'switch');
  if (RECORD) R.afterNextTap(async () => { await J.waitOnb(p, 'choose-band'); await clearTapRing(p); await p.waitForTimeout(600); });
  await P.tap(pat, '#oot-band-bar .bb-switch', 'Bands');
  await J.waitOnb(p, 'choose-band');
  assert.deepEqual((await p.locator('#oot-onboard .onb-band b').allInnerTexts()).sort(), [SIDE, 'Harbor Street Band'].sort(), 'Pat is in both bands');
  const harbor = p.locator('#oot-onboard .onb-band', { hasText: 'Harbor Street Band' }).first();
  R.say(pat, 'switchback');
  if (RECORD) R.afterNextTap(async () => { await J.waitOnb(p, 'none'); await clearTapRing(p); });   // take 56: 3.6 s with 300 ms more
  await P.tap(pat, harbor, 'Harbor Street Band', harbor.locator('b').first());
  await J.waitOnb(p, 'none');
  await J.homeShows(p, 'Harbor Street Band');   // OV-QUIET take 55: 5.8 s here; "Home is where you start" follows at once
  const reh = p.locator('#oot-twin .oot-pill-reh').first(), gigPill = p.locator('#oot-twin .oot-pill-gig').first();
  assert.match(flat(await reh.innerText()), /^NEXT REHEARSAL Run-through for Pier Street Tue, Dec 15 · 7:00 PM$/);
  assert.match(flat(await gigPill.innerText()), new RegExp('^NEXT GIG ' + GIG + ' Sat, Dec ' + DAY + ' · Load-in ' + PIER.loadin + '$'));
  R.say(pat, 'home');
  await R.settle();
  // Dec 15 review: each shortcut is ringed while its own words are said (the ring stayed on the rehearsal too briefly).
  R.say(pat, 'home2');
  await R.show(pat, reh);
  await R.settle();
  R.say(pat, 'home3');
  await R.show(pat, gigPill);
  await R.settle();
  const banner = p.locator('#announce-card .ann-b-card');
  assert.equal(flat(await banner.locator('.ann-b-text').innerText()), ANN);
  R.say(pat, 'ann');
  await R.show(pat, banner);
  await R.settle();

  // ── OVERVIEW-ASSISTANT (the bandleader, Dec 26: "you need to add the Assistant and it needs to be a highlight"): a venue's
  // offer said in Pat's own words, the Gig offer form filled from them, posted; Sam answers on Home. The words are typed
  // (a phone's speech recognition can't be filmed here). ──
  R.say(pat, 'as2');
  const asItem = await homeMenuItem(p, 'Assistant');
  if (RECORD) R.afterNextTap(async () => { await asItem.waitFor({ state: 'visible' }); await clearTapRing(p); await p.waitForTimeout(300); });
  await P.quick(pat, p.locator('#home-menu-btn'));
  await asItem.waitFor({ state: 'visible' });
  // MENU LINE DROPPED (the bandleader, Dec 27): no menu line; the open menu is seen during the tap's own hold, then the
  // item is tapped (no extra wait: rule 14, no silence over 3.5 s).
  R.say(pat, 'as4');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-assist .as-step-find:not([hidden]) .as-find'); await clearTapRing(p); await p.waitForTimeout(500); });
  await P.tap(pat, asItem, 'Assistant', asItem.getByText('Assistant', { exact: true }).first());
  await p.waitForSelector('#oot-assist .as-step-find:not([hidden]) .as-find');
  const asBar = p.locator('#oot-assist .as-find'), asMic = p.locator('#oot-assist .as-mic');
  assert.equal(await asBar.getAttribute('placeholder'), 'What do you want to do?');
  assert.equal(flat(await p.innerText('#oot-assist .as-mic-hint')), 'Tap the mic and say it, or type it.');
  // Request 480 (S10): what the Assistant is, said over its own sheet, ringed (it was said over a plain Home).
  R.say(pat, 'as1');
  await R.show(pat, p.locator('#oot-assist .as-card'));
  await R.settle();
  R.say(pat, 'as5');   // the screen's own words: the mic, then the bar, each ringed as it's named
  await RR.along(pat, 'as5', [[asMic, 'mic'], [asBar, 'type it']]);
  // Take-2 frame review: a ring set on the bar before typing stayed where the bar was when the sheet shrank (the Try
  // saying list goes as typing starts), an empty gold box above the sheet. The words are typed with no ring.
  R.say(pat, 'as6');
  await R.type(pat, asBar, ASSIST_WORDS, 28);
  await p.waitForSelector('#oot-assist .as-results .as-best', { timeout: 10000 });
  await R.untilWords(0.2);
  const best = p.locator('#oot-assist .as-best');
  assert.match(flat(await best.innerText()), /Gig offer · Juniper Lodge · Sat Jan 9 Ask the band In, Maybe or Out first\./);
  assert.match(flat(await best.innerText()), /Load-in 6:00 PM/);
  R.say(pat, 'as7');
  await R.show(pat, best);
  await R.settle();
  R.say(pat, 'as8');
  const conf = p.locator('#oot-assist .as-confirm');
  if (RECORD) R.afterNextTap(async () => { await conf.waitFor({ state: 'visible', timeout: 15000 }); await clearTapRing(p); await p.waitForTimeout(400); });
  await P.tap(pat, p.locator('#oot-assist .as-open'), 'Open Gig offer');
  await conf.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(flat(await conf.innerText()), /^Here’s what I understood Gig offer Sat Jan 9, 2027 Juniper Lodge Load-in 6:00 PM Start 8:00 PM \$600 \(flat\)/);
  R.say(pat, 'as9');
  if (RECORD) await R.spot(pat, conf.locator('.as-card-items'));   // what it understood, ringed until "Check it"
  await RR.untilWord(pat, 'as9', ' then tap');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#reh-sheet .gof-form .oot-af-note', { timeout: 15000 }); await clearTapRing(p); await p.waitForTimeout(400); });
  await P.tap(pat, conf.locator('.as-open-form'), 'Open the form');
  const afNote = p.locator('#reh-sheet .oot-af-note');
  await afNote.waitFor({ state: 'visible', timeout: 15000 });
  assert.equal(flat(await afNote.innerText()), 'Tap any field to edit.');
  assert.equal(await p.inputValue('#reh-sheet .gof-f-venue'), 'Juniper Lodge');
  assert.equal(await p.inputValue('#reh-sheet .gof-date'), '2027-01-09');
  R.say(pat, 'as10');
  await R.show(pat, afNote);
  await R.settle();
  const street = p.locator('#reh-sheet .gof-f-street');
  assert.equal(await street.getAttribute('placeholder'), '+ Add street address');
  R.say(pat, 'as11');
  await R.show(pat, street);
  await R.settle();
  const post = p.locator('#reh-sheet .gof-send');
  await glide(p, post, { margin: 16, ms: RECORD ? 700 : 1 });
  R.say(pat, 'as12');
  await toastTap(R, P, pat, post, 'Post to the band', 'as13', /^Gig offer sent to 4 bandmates\./);
  await p.waitForSelector('#reh-sheet .gof-status .gof-card');
  R.seg.end(g, pat);
  // Take-3 TS-QUIET (4.8 s between as13 and sam1): the offer's own sheet closes off camera, after the cut to Sam.
  await p.locator('#reh-sheet button[aria-label="Close"]').first().click();
  await p.waitForFunction(() => { const o = document.getElementById('reh-sheet'); return !o || !o.offsetParent; }, null, { timeout: 10000 });

  // Off camera, through Pat's own screens (Calendar ⋮ → Rehearsal proposals → + New proposal): one date to vote on.
  await J.openTab(p, 'cal', '#calendar-hero');
  await p.click('#cal-viewbar .cal-more');
  await p.click('#cal-more-menu [data-k="proposals"]');
  await p.click('#proposals-list .r828-proposal-add-btn');
  await p.waitForSelector('#reh-sheet .reh-field-title');
  await p.fill('#reh-sheet .reh-field-title', 'Rehearsal');
  await p.fill('#reh-sheet .reh-field-location', 'The Garage, 12 Elm Street');
  const rrow = p.locator('#reh-sheet .reh-date-row').first();
  await rrow.locator('.reh-date').fill('2027-01-05');
  await rrow.locator('.reh-startTime').fill('19:00');
  await rrow.locator('.reh-endTime').fill('21:00');
  await p.click('#reh-sheet .reh-save-proposal');
  await waitForToast(p, (t) => t.text.includes('Proposal posted'));
  if (await p.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await p.click('#proposals-list .r828-proposal-close-btn');
  await J.closeOverlays(p);
  await J.openTab(p, 'home', '#home-menu-btn');

  // ── Sam's phone: the offer on Home, answered In; then the rehearsal vote card, answered Yes. ──
  await J.openTab(sp, 'home', '#home-menu-btn');
  const offerCard = sp.locator('#home-gigoffer[data-mode="answer"]:not([hidden])');
  const rvc = sp.locator('#home-rehvote[data-mode="owe"]');
  await offerCard.waitFor({ state: 'visible', timeout: 20000 });
  await rvc.waitFor({ state: 'visible', timeout: 20000 });
  assert.match(flat(await offerCard.innerText()), /^Gig offer — are you in\? Juniper Lodge · Sat, Jan 9/);
  assert.ok(!/\$|600/.test(flat(await offerCard.innerText())), 'Sam never sees the fee');
  await sp.waitForFunction(() => { const s = document.getElementById('oot-home-photo'); const i = s && s.querySelector('.oot-home-photo-img'); return !!s && s.getAttribute('data-state') !== 'loading' && (!i || (i.complete && i.naturalWidth > 0)); }, null, { timeout: 15000 });
  await toastsOff(sp);
  // Request 480 (S10, 1:49): the app's "Pat proposed a rehearsal" banner dropped over Sam's Home mid-line. It is let come
  // and closed with its X, off camera, so Sam's Home is clear when it is shown (the vote card is the line's subject).
  await sp.locator('#app-banner').waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
  if (await sp.locator('#app-banner').isVisible()) await sp.click('#app-banner-close');
  await sp.waitForFunction(() => { const b = document.getElementById('app-banner'); return !b || getComputedStyle(b).display === 'none' || !b.offsetParent; }, null, { timeout: 10000 });
  if (RECORD) await sp.waitForTimeout(800);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1050);   // take-3 TS-QUIET wanted it short (the Home is already up); take 4: 0.75 s came too soon after the segment marker (VIDEO-DRIFT)
  R.say(sam, 'sam1');
  await R.show(sam, offerCard);
  await R.settle();
  const ans = (k) => offerCard.locator('.gof-ans[data-answer="' + k + '"]');
  R.say(sam, 'sam2');   // the row, named in its order, each ringed as it's said (request 65)
  await RR.along(sam, 'sam2', [[ans('in'), 'In'], [ans('maybe'), 'Maybe'], [ans('out'), 'Out']]);
  R.say(sam, 'sam3');
  await toastTap(R, P, sam, ans('in'), 'In', 'sam4', /^Answer sent: In\. It isn’t booked until Pat books it\.$/);
  const vote = (k) => rvc.locator('.rvc-ans[data-answer="' + k + '"]');
  await rvc.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(flat(await rvc.innerText()), /^Rehearsal vote — can you make it\?/);
  R.say(sam, 'sam5');
  await R.show(sam, rvc);
  await R.settle();
  R.say(sam, 'sam6');
  await RR.along(sam, 'sam6', [[vote('yes'), 'Yes'], [vote('maybe'), 'Maybe'], [vote('no'), 'Can']]);
  R.say(sam, 'sam7');
  const voted = sp.locator('#home-rehvote[data-mode="voted"]');
  if (RECORD) R.afterNextTap(async () => { await voted.waitFor({ state: 'visible', timeout: 15000 }); await clearTapRing(sp); await sp.waitForTimeout(300); });
  await P.tap(sam, vote('yes'), 'Yes');
  await voted.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(flat(await voted.innerText()), /You said Yes/);
  R.say(sam, 'sam8');
  await R.show(sam, voted);
  await R.settle();
  R.seg.end(g, sam);
  // Off camera: Sam's phone goes to the Calendar tab, where it's filmed next.
  await toastsOff(sp);
  await J.openTab(sp, 'cal', '#sc-cal.on .dc');
  await dateCell(sp, DAY).locator('[data-evt="gig"], .cal-evt-gig, svg').first().waitFor({ state: 'attached', timeout: 10000 });
  await toastsOff(p); await clearTapRing(p);
  await p.mouse.move(400, 700);
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // Pat's Home is up before its line is said

  // ── Calendar. ──
  R.say(pat, 'cal');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#sc-cal.on .dc'); await p.waitForTimeout(900); });
  await P.tap(pat, '#tb-cal', 'Calendar', p.locator('#tb-cal'));
  await p.waitForSelector('#sc-cal.on .dc');
  const keyBtn = p.locator('#calendar-hero-menu-btn'), keyRow = p.locator('#cal-key-sheet #cal-legend-panel');   // the key opens as a sheet (oot-menu-consistency.js)
  R.say(pat, 'key');
  if (RECORD) { await R.spot(pat, keyBtn); await p.waitForTimeout(1400); await R.unspot(pat); }
  if (RECORD) R.afterNextTap(async () => { await keyRow.waitFor({ state: 'visible' }); await clearTapRing(p); await p.waitForTimeout(300); });
  await P.quick(pat, keyBtn);
  await keyRow.waitFor({ state: 'visible' });
  assert.equal(await keyRow.locator('.cal-legend-item').count() >= 5, true);
  await R.show(pat, keyRow);   // every kind of event, on screen, unnamed
  await R.settle();
  const keyGig = keyRow.locator('.cal-legend-item[data-evt="gig"]').first();
  assert.equal(await keyGig.locator('use[href="#oot-evt-gig"], svg').count() > 0, true);   // the ticket
  R.say(pat, 'keygig');
  await R.show(pat, keyGig);
  await R.settle();
  // Request 322: the key closes without a line of its own.
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#cal-key-backdrop', { state: 'detached' }); await clearTapRing(p); await p.waitForTimeout(500); });
  await R.closeTap(pat, p.locator('#cal-key-sheet .songs-sheet-x'));
  await p.waitForSelector('#cal-key-backdrop', { state: 'detached' });
  // Dec 15 review: December 19's gold ticket, which the key named a gig; no rehearsal ring.
  R.say(pat, 'cal2');
  await R.show(pat, dateCell(p, DAY));
  await R.settle();
  R.say(pat, 'cal3');
  await R.show(pat, dateCell(p, DAY));
  await R.settle();
  R.say(pat, 'shared');
  await R.settle();
  // Request 296: Pat's purple Personal mark, then (on Sam's phone) the same date without it.
  R.say(pat, 'perspat');
  await ovShot(p, 'cal-personal');
  await R.show(pat, dateCell(p, PDAY));
  await R.settle();
  // Request 480 (S1): no pointer to another lesson here.
  R.say(pat, 'samlook');
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam's phone: the same month, the gig ringed. ──
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'samcal');
  await R.show(sam, dateCell(sp, DAY));
  await R.settle();
  R.say(sam, 'perssam');
  await ovShot(sp, 'sam-cal-no-personal');
  assert.ok(!/Dentist/.test(await sp.innerText('body')), "Pat's Personal event's title is nowhere on Sam's phone");
  // BUSY-MARK (Dec 24): Sam's Dec 22 has the silver busy badge for Pat (who, never what); the line says so.
  const samBusy = dateCell(sp, PDAY).locator('.cal-pip-busy');
  await samBusy.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(await samBusy.getAttribute('aria-label'), /^Pat \(guitar & vocals\) busy$/);
  assert.equal(await dateCell(sp, PDAY).locator('.pips > *').count(), 1, "the busy badge is the only mark on Sam's Dec 22");
  assert.match(L.LINE.perssam.text, /busy badge on December 22/);
  await R.show(sam, dateCell(sp, PDAY));
  await R.settle();
  R.seg.end(g, sam);

  // ── Pat: the gig's details, and the flyer maker. ──
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'day');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' }); await p.waitForTimeout(250); await clearTapRing(p); await p.waitForTimeout(900); });
  await P.quick(pat, dateCell(p, DAY));
  const dcard = p.locator('#cal-drawer .cal-event-detail-card').first();
  await dcard.waitFor({ state: 'visible' });
  assert.match(flat(await dcard.innerText()), new RegExp('Load-in ' + PIER.loadin + ' · Sound check ' + PIER.sc + ' · Show ' + PIER.settime));
  R.say(pat, 'detail');
  await R.show(pat, dcard);
  await R.settle();
  const parts = dcard.locator('.cal-ev-part');
  assert.deepEqual((await parts.allInnerTexts()).map(flat), ['Load-in ' + PIER.loadin, 'Sound check ' + PIER.sc, 'Show ' + PIER.settime]);
  assert.match(L.LINE.times.text, /^Load-in, sound check and show times/);
  R.say(pat, 'times');
  await R.show(pat, parts.nth(0).locator('..'));   // review r2-B: the whole line, load-in, sound check and show
  await R.settle();
  // Request 322: the day's card is a summary; tapping it opens the full gig page (edit, share and more), and the flyer
  // is made from there.
  R.say(pat, 'detailtap');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#gig-detail-modal.on #r366-gig-flyer', { state: 'visible' }); await clearTapRing(p); await p.waitForTimeout(900); });
  await P.quick(pat, dcard.locator('.cal-event-title').first());
  await p.waitForSelector('#gig-detail-modal.on #r366-gig-flyer', { state: 'visible' });
  R.say(pat, 'detailfull');
  await R.show(pat, p.locator('#gig-detail-modal.on .moh'));   // the page's own title, Gig details
  await R.settle();
  const make = p.locator('#gig-detail-modal.on #r366-gig-flyer');
  await p.waitForFunction(() => { const b = document.querySelector('#r366-gig-flyer .oot-flyer-label'); return b && /make flyer/i.test(b.textContent); }, null, { timeout: 15000 });
  R.say(pat, 'flyer');
  await R.settle();
  R.say(pat, 'flyertap');
  await P.tap(pat, make, 'Make flyer', make.locator('.oot-flyer-label'));
  await p.waitForSelector('#oot-flyer .fly-canvas', { state: 'visible', timeout: 15000 });
  const canvas = p.locator('#oot-flyer .fly-canvas');
  await canvas.waitFor({ state: 'visible' });
  // Request 322: Use a photo is shown working (tapped, a picture chosen, Use this image), not explained (the Flyer
  // lesson does that). The app starts a new flyer from the band photo; the picture chosen here replaces it.
  const usePhoto = p.locator('#oot-flyer .fly-photo');   // FLYER-B: the Photo button at the foot
  R.say(pat, 'flyer2');   // request 322: it fills itself in from the band photo; then the photo is changed
  await R.show(pat, canvas);
  await R.settle();
  R.say(pat, 'flyerphoto');
  if (RECORD) R.afterNextTap(async () => { await p.locator('#oot-flyer-import[data-kind="photo"] .pc-pick-choose').waitFor({ state: 'visible', timeout: 10000 }); await p.waitForTimeout(400); });
  await P.tap(pat, usePhoto, null);   // FLYER-B: an icon button (aria-label Change photo); the line calls it the photo button
  await p.waitForSelector('#oot-flyer-import[data-kind="photo"]');
  R.say(pat, 'flyerpick');
  const choose = p.locator('#oot-flyer-import .pc-pick-choose');
  // The phone's own picker can't be filmed: Playwright takes the file chooser the tap opens (SHORTCUT: fileChooser.setFiles).
  const chooser = p.waitForEvent('filechooser');
  // OV-QUIET (design review, Dec 25): the photo arrives at once, so no 2 s hold after this tap (it was 4.6 s of quiet).
  if (RECORD) R.afterNextTap(async () => { await p.waitForTimeout(300); });
  await P.tap(pat, choose, 'Choose a photo', choose.locator('.med-pick-t'));
  await (await chooser).setFiles(path.join(FIX, 'flyer-waterfront-mic.jpg'));
  await p.locator('#oot-flyer-import .fim-stage').waitFor({ state: 'visible' });
  await R.settle();
  R.say(pat, 'flyeruse');
  // OV-QUIET: the green note was up for 4 s with nothing said about it (style: a note is spoken while it's up). The
  // next line starts as the photo lands and names the note, ringed, then the flyer.
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-flyer-import', { state: 'detached' }); await p.waitForTimeout(200); });
  await P.tap(pat, p.locator('#oot-flyer-import .fim-use'), 'Use this image');
  await p.waitForSelector('#oot-flyer-import', { state: 'detached' });
  assert.equal(await canvas.getAttribute('data-design'), 'band-photo');
  R.say(pat, 'flyerlook');
  const addedNote = p.locator('#app-toast', { hasText: 'Photo added to this flyer' });
  // Take 51: the ring was asked for while the note and the flyer were still sliding in (never "stable"); they settle first.
  if (RECORD) {
    await addedNote.waitFor({ state: 'visible', timeout: 5000 });
    await p.waitForTimeout(350);
    // The note sits over the flyer's top bar while the flyer sheet is open and is never "still" to Playwright (takes 51
    // and 53 timed out on it), so its ring is drawn on its box as it stands (footage only, like every ring).
    const nb = await addedNote.boundingBox();
    if (nb) await p.evaluate((x) => window.__spot(x), nb);
    await p.waitForTimeout(1400);
    // Takes 51 and 53: the flyer was still gliding into place after the photo landed, so the ring never found it
    // still. It's ringed once its box has stopped moving.
    let last = null;
    for (let k = 0; k < 25; k++) { const b = await canvas.boundingBox(); if (last && b && Math.abs(b.y - last.y) < 1 && Math.abs(b.height - last.height) < 1) break; last = b; await p.waitForTimeout(200); }
    await R.spot(pat, canvas); await p.waitForTimeout(1300); await R.unspot(pat);
  }
  await R.settle();
  await toastsOff(p);
  // Review r1-B: each size ringed as it's named (Post and Story, then Print). FLYER-B: they're in Size ▾.
  if (RECORD) R.afterNextTap(async () => { await p.locator('.cal-ev-menu[data-for="flyer-size"] .fly-format[data-format="print"]').waitFor({ state: 'visible' }); await p.waitForTimeout(200); });
  await P.tap(pat, p.locator('#oot-flyer .fly-size'), null);
  const fmt = (k) => p.locator('.cal-ev-menu[data-for="flyer-size"] .fly-format[data-format="' + k + '"]');
  await fmt('print').waitFor({ state: 'visible' });
  await ovShot(p, 'flyer-formats');
  R.say(pat, 'flyer3');
  await R.showEach(pat, [fmt('feed'), fmt('phone')], 2000);
  await R.settle();
  R.say(pat, 'flyer4');
  await R.showEach(pat, [fmt('print')], 1500);
  await R.settle();
  await p.click('.cal-ev-menu[data-for="flyer-size"] .songs-sheet-x');
  // Request 322: no "Tap the X" lines. The unsaved flyer would ask "Close without saving?", so the flyer and the gig
  // page close between cuts (off camera) and the tour picks up on the Calendar.
  R.seg.end(g, pat);
  await p.click('#oot-flyer .fly-close');
  if (await p.locator('#app-confirm-ok').isVisible().catch(() => false)) await p.click('#app-confirm-ok');
  await p.waitForFunction(() => !document.querySelector('#oot-flyer .fly-canvas') || !document.querySelector('#oot-flyer .fly-canvas').offsetParent, null, { timeout: 10000 });
  await p.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  await p.waitForSelector('#gig-detail-modal.on', { state: 'detached', timeout: 10000 }).catch(() => {});
  if (await p.locator('#cal-drawer .cal-drawer-head button.oot-close').isVisible().catch(() => false)) await p.click('#cal-drawer .cal-drawer-head button.oot-close');
  // The finger lifts off the screen (a test's mouse stays put, and the app holds a note while the pointer rests on it).
  await p.mouse.move(400, 700);
  await toastsOff(p); await clearTapRing(p);
  if (RECORD) await p.waitForTimeout(1200);
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 600);   // OV-QUIET: the Calendar is up before Songs is named

  // ── Songs. ──
  R.say(pat, 'songs');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#sc-songs.on #library-list .song-lib-card'); await p.waitForTimeout(900); });
  await P.tap(pat, '#tb-songs', 'Songs');
  await p.waitForSelector('#sc-songs.on #library-list .song-lib-card');
  await p.waitForFunction((n) => document.querySelectorAll('#library-list .song-lib-card').length === n, HARBOR_SONGS.length, { timeout: 15000 });
  R.say(pat, 'songs2');
  await R.show(pat, p.locator('#library-list'));
  await R.settle();
  // Review r2-B (HARD MENU RULE): the tour doesn't open the Songs ⋮ (opening it only to close it broke the rule); the ⋮
  // is ringed while the line says songs are added from it. The Add a song lesson walks through it.
  R.say(pat, 'songs3');
  await R.show(pat, p.locator('#songs-menu-btn'));
  await R.settle();
  // Request 480 (S7): "Add songs in bulk… or one at a time" named what the closed ⋮ didn't show; cut.
  // Request 298: the rehearsal moment. Dec 24 (review rule 4): no YouTube claims; the song itself opens its details,
  // then a pointer to the song lessons.
  const sally = p.locator('#library-list .song-lib-card', { hasText: SALLY }).first();
  await sally.waitFor({ state: 'attached' });
  R.say(pat, 'songs5');
  await R.settle();
  R.say(pat, 'songs5b');
  await R.settle();
  R.say(pat, 'songs5c');
  await R.show(pat, p.locator('#library-list'));
  await R.settle();
  R.say(pat, 'songs7');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#song-info-modal.on'); await clearTapRing(p); await p.waitForTimeout(300); });
  const sallyTitle = sally.locator('.song-card-title').first();
  await sally.scrollIntoViewIfNeeded();   // SHORTCUT (a finger scroll)
  assert.ok(L.LINE.songs7.text.includes(SALLY));
  await P.tap(pat, sallyTitle, SALLY);
  await p.waitForSelector('#song-info-modal.on');
  await ovShot(p, 'song-details');
  // Request 480 (S1): no pointer to the song lessons; the details are seen for a beat, then closed.
  if (RECORD) await p.waitForTimeout(1200);
  // Request 322: the song closes without a line of its own.
  if (RECORD) R.afterNextTap(async () => { await p.waitForFunction(() => !document.querySelector('#song-info-modal.on'), null, { timeout: 8000 }); await clearTapRing(p); await p.waitForTimeout(400); });
  await R.closeTap(pat, p.locator('#song-info-modal button[aria-label="Close song details"]'));
  await p.waitForFunction(() => !document.querySelector('#song-info-modal.on'), null, { timeout: 8000 });

  // ── Setlists (request 322): the gig it's for, its size and playing time, open, a song's art, and its ⋮ shown. ──
  R.say(pat, 'sets');
  await R.show(pat, p.locator('#tb-sets'));
  await R.settle();
  R.say(pat, 'sets2');
  await R.settle();
  R.say(pat, 'sets3');
  if (RECORD) R.afterNextTap(async () => { await card.waitFor({ state: 'visible' }); await p.waitForTimeout(900); });
  await P.tap(pat, '#tb-sets', 'Setlists');
  await card.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(await card.getAttribute('data-strip') || '', new RegExp('Dec ' + DAY + ' · ' + PIER.venue), 'the card strip names the gig');
  assert.match(flat(await card.innerText()), new RegExp(NSET + ' songs · 45:32 playing time'));
  assert.ok(L.LINE.sets3c.text.includes(NSET + ' songs') && /about 45 minutes/.test(L.LINE.sets3c.text));
  // The gig's name is the strip across the top of the card (drawn by CSS), so the ring is the strip's own band.
  const strip = await card.boundingBox();
  R.say(pat, 'sets3b');
  if (RECORD) { await R.spot(pat, card); await p.evaluate((b) => window.__spot({ x: b.x, y: b.y, width: b.width, height: 30 }), strip); }
  await R.settle();
  if (RECORD) await R.unspot(pat);
  R.say(pat, 'sets3c');
  await R.show(pat, card.locator('.sl-time').first());
  await R.settle();
  R.say(pat, 'sets4');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#sll .slc.expanded-setlist-header'); await p.waitForTimeout(700); });
  await P.quick(pat, card.getByText(SET, { exact: true }).first());
  await p.waitForSelector('#sll .slc.expanded-setlist-header');
  assert.ok((await p.locator('.setlist-expanded-song:visible').count()) >= 3, 'the open setlist shows its songs');
  await ovShot(p, 'setlist-open');
  // Dec 24 (review rule 4): no YouTube claim; the songs in their order, ringed.
  R.say(pat, 'sets5');
  await R.show(pat, p.locator('.setlist-expanded-song:visible').first().locator('..'));
  await R.settle();
  // Request 322 (an overview-only exception to the menu rule, asked for by the bandleader): the setlist ⋮ is opened
  // and what it holds is said over it.
  const slKebab = p.locator('.setlist-expanded-kebab').first();
  R.say(pat, 'sets6');
  if (RECORD) R.afterNextTap(async () => { await p.locator('button.songs-sheet-btn').first().waitFor({ state: 'visible' }); await clearTapRing(p); await p.waitForTimeout(500); });
  await P.quick(pat, slKebab);
  await p.locator('button.songs-sheet-btn').first().waitFor({ state: 'visible' });
  const slItems = (await p.$$eval('button.songs-sheet-btn .songs-sheet-btn-label', (els) => els.filter((e) => e.offsetParent).map((e) => e.textContent.trim()))).join(' | ');
  for (const w of [/Add song/i, /Rename setlist/i, /Reorder songs/i, /Share setlist/i, /Remove song/i]) assert.match(slItems, w, 'the setlist menu has ' + w + ': ' + slItems);
  await ovShot(p, 'setlist-menu');
  R.say(pat, 'sets7');   // each item ringed as it's named: add, remove, rename, reorder, share
  const slItem = (t) => p.locator('button.songs-sheet-btn:visible', { hasText: t }).first();
  await R.showEach(pat, [slItem('Add song to setlist'), slItem('Remove song from setlist'), slItem('Rename setlist'), slItem('Reorder songs'), slItem('Share setlist')], 950);
  await R.settle();
  // Request 480 (S1): no pointer to the setlist lessons.
  if (RECORD) R.afterNextTap(async () => { await p.waitForFunction(() => ![...document.querySelectorAll('button.songs-sheet-btn')].some((b) => b.offsetParent), null, { timeout: 8000 }); await clearTapRing(p); await p.waitForTimeout(300); });
  await R.closeTap(pat, p.locator('.songs-sheet-x:visible').first());
  await p.waitForFunction(() => ![...document.querySelectorAll('button.songs-sheet-btn')].some((b) => b.offsetParent), null, { timeout: 8000 });

  // ── Chat: the tab, its red mark and Sam's message in Band Chat (Dec 15: messaging is its own lesson); after Setlists, in tab order (request 291). ──
  R.say(pat, 'chat');
  await R.show(pat, p.locator('#tb-chat'));
  await R.settle();
  R.say(pat, 'chatdot');
  await R.show(pat, chatDot);
  await R.settle();
  R.say(pat, 'chatdot2');
  await R.settle();
  R.say(pat, 'chattap');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#chat-threads .chat-band-row', { state: 'visible' }); await p.waitForTimeout(1200); });
  await P.tap(pat, '#tb-chat', 'Chat');
  await p.waitForSelector('#chat-threads .chat-band-row', { state: 'visible' });
  // Request 294: open Band Chat to show Sam's message, let it linger, then a break before the next tab.
  R.say(pat, 'chatband');
  const samMsg = p.locator('#cmsgs', { hasText: EARLY });
  if (RECORD) R.afterNextTap(async () => { await samMsg.waitFor({ state: 'visible' }); await p.waitForTimeout(300); });
  const bandRow = p.locator('#chat-threads .chat-band-row .chat-thread-open');
  await P.tap(pat, bandRow, 'Band Chat', bandRow.getByText('Band Chat', { exact: true }).first());
  await p.waitForSelector('#chat-thread-screen', { state: 'visible' });
  await samMsg.waitFor({ state: 'visible', timeout: 15000 });
  await R.settle();
  // Request 294: the message lingers on screen. OV-QUIET (design review): ringed while it lingers, so the eye is on it.
  if (RECORD) { await R.spot(pat, p.locator('#cmsgs').getByText(EARLY).last()); await p.waitForTimeout(900); await R.unspot(pat); }   // take 56: 3.6 s with a 1.5 s ring
  // Request 480 (S1): no pointer to the chat lessons.
  // OV-QUIET take 55 (5.1 s): Back is ringed as the line ends, not after a settle.
  // Request 322: the chat closes (Back) and the tour returns to Home, with no line of its own.
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#chat-threads .chat-band-row', { state: 'visible' }); await clearTapRing(p); await p.waitForTimeout(300); });
  await R.closeTap(pat, p.locator('#chat-thread-screen .chat-back-btn'));
  await p.waitForSelector('#chat-threads .chat-band-row', { state: 'visible' });
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#sc-home.on #home-menu-btn'); await clearTapRing(p); await p.waitForTimeout(400); });
  await R.closeTap(pat, p.locator('#tb-home'));
  await p.waitForSelector('#sc-home.on #home-menu-btn');

  // ── Mates: profiles, then the Contact list. ──
  R.say(pat, 'mates');   // request 322: said over Home; Mates is tapped on its own line
  await R.show(pat, p.locator('#tb-band'));
  await R.settle();
  R.say(pat, 'matestap');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#sc-band.on #ml [data-mid]'); await p.waitForTimeout(900); });
  await P.tap(pat, '#tb-band', 'Mates');
  await p.waitForSelector('#sc-band.on #ml [data-mid]');
  const mates = p.locator('#sc-band.on #ml [data-mid]:has(.oot-pop-kebab)');   // each person's whole row (the photo has a data-mid too)
  const roster = flat(await p.innerText('#sc-band.on #ml'));
  for (const n of BANDS.harbor.members.map((k) => CAST[k].name)) assert.ok(roster.includes(n), n + ' is on Mates');
  assert.match(flat(await mates.first().innerText()), /Pat Rivera .*Guitar & vocals/);
  R.say(pat, 'mates2');
  await R.show(pat, p.locator('#sc-band.on #ml'));   // review r2-B: "like these": every row and photo
  await R.settle();
  // Request 270: Sam's profile opens on camera, with the phone, email, address and birthday Sam filled in.
  const samRow = mates.filter({ hasText: 'Sam Okafor' }).first();
  R.say(pat, 'mates3');
  await P.tap(pat, samRow, 'Sam Okafor', samRow.locator('span', { hasText: /^Sam Okafor$/ }).first());
  const samCard = p.locator('#ml', { hasText: CAST.sam.email });
  await samCard.waitFor({ state: 'visible', timeout: 15000 });
  assert.equal(flat(await p.locator('#ml .mbr-bday').first().innerText()), 'April 12', 'BDAY-FORMAT: the birthday reads April 12');
  await ovShot(p, 'sam-profile');
  R.say(pat, 'mates4');
  if (RECORD) { await p.waitForTimeout(300); }
  await R.settle();
  if (RECORD) await p.waitForTimeout(2000);
  await ovShot(p, 'mates-contacts-closed');
  R.say(pat, 'contacts');
  await R.show(pat, p.locator('#contacts-pill'));
  await R.settle();
  R.say(pat, 'contacts2');
  await R.settle();
  R.say(pat, 'contacts3');
  await R.settle();
  R.say(pat, 'contacts4');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#contacts-list [data-contact-id]', { state: 'visible' }); await p.waitForTimeout(700); });
  await P.tap(pat, p.locator('#contacts-pill'), 'Contacts', p.locator('#contacts-pill .oot-expand-pill-title'));
  const marco = p.locator('#contacts-list [data-contact-id]', { hasText: 'Marco Ruiz' }).first();
  await marco.waitFor({ state: 'visible' });
  assert.match(flat(await marco.innerText()), /Sound engineer/);
  // Request 270: Marco is named as he shows, and stays on screen a few seconds.
  // Marco is the seventh contact, under the fold: the list glides up to him (rule 5) before he's named.
  await glide(p, marco, { ms: RECORD ? 700 : 1 });
  const mb = await marco.boundingBox(), vh = p.viewportSize().height;
  assert.ok(mb && mb.y >= 0 && mb.y + mb.height <= vh - 60, 'Marco is whole on screen, above the tab bar');
  await ovShot(p, 'contacts-open');
  R.say(pat, 'contacts5');
  if (RECORD) { await R.spot(pat, marco); }
  await R.settle();
  if (RECORD) { await p.waitForTimeout(2000); await R.unspot(pat); }
  // Request 322: the phone and text icons ringed as each is named (pointed out, not tapped: they leave the app).
  R.say(pat, 'contacts6');   // the row's three buttons, in their order (request 65)
  await RR.along(pat, 'contacts6', [[marco.locator('.ct-act-call'), 'phone icon'], [marco.locator('.ct-act-text'), 'text icon'], [marco.locator('.ct-act-email'), 'envelope']]);

  // ── Pay: through the Pay log, and no further (Dec 15). ──
  // Request 271 (Dec 15): the bandleader's opening for Pay; each top card named and ringed on its own; Who's owed
  // opened and held; New pay entry's two choices shown (Request reimbursement seen, not talked about).
  R.say(pat, 'payhook');   // review r1-B: nothing ringed yet; Pay is ringed when "Tap Pay" is said
  await R.settle();
  R.say(pat, 'pay');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#sc-pay.on #pay-balances .pb-owed'); await p.waitForTimeout(900); });
  await P.tap(pat, '#tb-pay', 'Pay');
  await p.waitForSelector('#sc-pay.on #pay-balances .pb-owed');
  // PAY-REWORK (Dec 26): one owed notice, not counting Pat himself (PAY-OWED-SELF); the band's figure is this year's.
  assert.match(flat(await p.innerText('#pay-balances .pb-owed')), /^💵 4 bandmates to pay \$[\d,]+\.\d\d ›$/);
  assert.match(flat(await p.locator('#bt').locator('..').innerText()), /^Band this year \$[\d,]+\.\d\d /);
  await ovShot(p, 'pay-top');
  R.say(pat, 'paytop');
  await R.show(pat, p.locator('#bt').locator('..'));   // the whole card, so the ring clears its small print
  await R.settle();
  R.say(pat, 'paycut');
  await R.show(pat, p.locator('#mc2').locator('..'));
  await R.settle();
  const owedPill = p.locator('#pay-balances .pb-owed .pb-toggle');
  R.say(pat, 'payowed');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-pay-owed .po-row'); await p.waitForTimeout(400); });
  await P.quick(pat, owedPill);   // review r1-B: "Tap it" (no curly-apostrophe label in the captions)
  await p.waitForSelector('#oot-pay-owed .po-row');
  assert.equal(await p.locator('#oot-pay-owed .po-row').count(), 4, 'Who’s owed lists the four bandmates (not Pat)');
  if (RECORD) await p.waitForTimeout(700);   // the list is seen before the line (OV-QUIET)
  await ovShot(p, 'pay-owed');
  // PAY-NOT-IN-APP (the bandleader, Dec 27): GigLine tracks pay; the money moves in Venmo, Cash App or cash.
  R.say(pat, 'paymoney');
  await R.settle();
  // Request 276: while the list is open, point to the Pay lessons for recording a payment and clearing what's owed.
  R.say(pat, 'payowedtip');
  await R.settle();
  // Request 276: the list lingers another second after the line (the settle, this and the X's ring: about 2.2 s).
  // OV-QUIET take 55: 6.0 s here; the next line starts as the list closes.
  // Take 56: still 4.9 s (the close's ring and its 2 s after-wait); the next line now starts as the sheet goes.
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-pay-owed', { state: 'detached' }); });
  await R.closeTap(pat, p.locator('#oot-pay-owed .ps-close'));   // request 322: no "Tap the X" line
  await p.waitForSelector('#oot-pay-owed', { state: 'detached' });
  const newEntry = p.locator('#sc-pay button.ab').first();
  // Review r1-B + MENU-RULE: New pay entry is ringed and named, not opened (its choices are the Getting paid lessons).
  // Request 322 (an overview-only exception to the menu rule, asked for by the bandleader): New pay entry opens and
  // its two choices are ringed as each is named; tapping the pill again folds it away.
  R.say(pat, 'paynew');
  if (RECORD) R.afterNextTap(async () => { await p.locator('#pay-more .pay-new-split').waitFor({ state: 'visible' }); await clearTapRing(p); await p.waitForTimeout(500); });
  await P.quick(pat, newEntry);
  await p.locator('#pay-more .pay-new-split').waitFor({ state: 'visible' });
  await ovShot(p, 'pay-new');
  // PAY-REWORK: "What kind of transaction?", its three kinds, each ringed as it's named (the overview's menu tour).
  assert.deepEqual((await p.locator('#oot-pay-kind .pk-row b').allInnerTexts()).map(flat), ['Split gig pay', 'Reimbursement', 'Other income']);
  const kind = (t) => p.locator('#oot-pay-kind .pk-row', { has: p.locator('b', { hasText: t }) }).first();
  R.say(pat, 'paynew2');
  await R.show(pat, kind('Split gig pay'));
  await R.settle();
  R.say(pat, 'paynew3');
  await R.show(pat, kind('Reimbursement'));
  await R.settle();
  R.say(pat, 'paynew4');
  await R.show(pat, kind('Other income'));   // OV-QUIET take 55: no settle; the close's ring follows
  // PAY-REWORK: the kinds are a sheet; its × closes it, with no line of its own (request 322).
  if (RECORD) R.afterNextTap(async () => { await p.locator('#oot-pay-kind').waitFor({ state: 'detached' }); await clearTapRing(p); await p.waitForTimeout(200); });
  await R.closeTap(pat, p.locator('#oot-pay-kind .ps-close'));
  await p.locator('#oot-pay-kind').waitFor({ state: 'detached' });
  // Request 271: the Pay log is named, opened and held. PAY-REWORK: it's in Pay ⋮ (the menu line was said at Home ⋮).
  R.say(pat, 'paylog');
  const payLogItem = p.locator('#pay-action-sheet .pay-menu-log');
  if (RECORD) R.afterNextTap(async () => { await payLogItem.waitFor({ state: 'visible' }); await clearTapRing(p); await p.waitForTimeout(300); });
  await P.quick(pat, p.locator('#pay-menu-btn'));
  await payLogItem.waitFor({ state: 'visible' });
  R.say(pat, 'paylogtap');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-pay-log .ps-close', { state: 'visible' }); await p.waitForTimeout(400); });
  await P.tap(pat, payLogItem, 'Pay log', payLogItem.locator('.songs-sheet-btn-label'));
  await p.waitForFunction(() => /Harbor Park/.test(document.body.innerText) && !!document.querySelector('.oot-sheet-ov .ps-close, [id^="oot-pay"] .ps-close'), null, { timeout: 15000 });
  await ovShot(p, 'pay-log');
  // Review r2-B: what the Pay log holds, then closed and back to Home on camera.
  R.say(pat, 'paylog2');
  await R.show(pat, p.locator('#oot-pay-log #pl'));   // OV-QUIET take 55 (3.9 s): the X is ringed as the line ends
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-pay-log', { state: 'detached', timeout: 10000 }).catch(() => {}); await clearTapRing(p); await p.waitForTimeout(300); });
  await R.closeTap(pat, p.locator('#oot-pay-log .ps-close'));   // request 322: no line of its own
  await p.waitForSelector('#oot-pay-log', { state: 'detached', timeout: 10000 });
  if (await p.locator('#pay-action-sheet .songs-sheet-x').count()) await p.click('#pay-action-sheet .songs-sheet-x');   // Pay ⋮ came back (CLOSE-BACK)
  R.say(pat, 'payhome');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#sc-home.on #home-menu-btn'); await clearTapRing(p); await p.waitForTimeout(400); });
  await P.tap(pat, p.locator('#tb-home'), 'Home', p.locator('#tb-home span').nth(1));
  await p.waitForSelector('#sc-home.on #home-menu-btn');
  await R.settle();

  // ── The end: Help & tutorials, its groups closed so every one shows; then Start here opened and closed (Dec 15). ──
  R.say(pat, 'end1');
  await R.settle();
  R.say(pat, 'end2');
  const helpItem = p.locator('#home-menu-popup .hm-help');
  if (RECORD) R.afterNextTap(async () => { await helpItem.waitFor({ state: 'visible' }); await clearTapRing(p); await p.waitForTimeout(600); });
  await P.quick(pat, p.locator('#home-menu-btn'));
  await helpItem.waitFor({ state: 'visible' });
  // Request 345: the menu line was said the first time a menu opened (Home ⋮, for the Assistant); the menu is seen, then
  // the next line taps the item.
  R.say(pat, 'end3');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-help .hlp-overview', { state: 'visible' }); await p.waitForTimeout(400); });
  await P.tap(pat, helpItem, 'Help & tutorials', helpItem.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#oot-help .hlp-overview', { state: 'visible' });
  const startBtn = p.locator('#oot-help #hlp-t-start');
  assert.equal(await startBtn.getAttribute('aria-expanded'), 'false');   // every group closed, so all of them show
  // TUTORIALS-REORG (ec38fc0): Help opens on the overview's gold Watch first card, then Start here and All lessons.
  // The card, then the headings, each ringed as it's named.
  await p.locator('#oot-help .hlp-hero .hlp-first').waitFor({ state: 'visible' });
  R.say(pat, 'end4');
  await R.showEach(pat, [p.locator('#oot-help .hlp-hero'), p.locator('#oot-help .hlp-topics')], 1500);
  await R.settle();
  R.say(pat, 'end5');
  if (RECORD) R.afterNextTap(async () => { await p.locator('#oot-help #hlp-p-start').waitFor({ state: 'visible' }); await clearTapRing(p); await p.waitForTimeout(400); });
  await P.tap(pat, startBtn, 'Start here', startBtn.locator('.hlp-ttl'));
  await p.locator('#oot-help #hlp-p-start').waitFor({ state: 'visible' });
  assert.equal(await startBtn.getAttribute('aria-expanded'), 'true');
  await R.settle();
  if (RECORD) await p.waitForTimeout(800);   // Dec 15: the first lessons stay on screen two seconds (from the tap: 0.4 + 0.8 + 0.8)
  R.say(pat, 'end6');
  if (RECORD) R.afterNextTap(async () => { await p.waitForFunction(() => document.querySelector('#oot-help #hlp-t-start').getAttribute('aria-expanded') === 'false'); await clearTapRing(p); await p.waitForTimeout(400); });
  await P.quick(pat, startBtn);
  await p.waitForFunction(() => document.querySelector('#oot-help #hlp-t-start').getAttribute('aria-expanded') === 'false');

  // ── Request 277: a GigLine welcome on the logo, how to send comments, and the logo again to close. ──
  // The bandleader (Dec 17): feedback comes before the closing, so the video ends on the welcome and the logo.
  // OV-QUIET take 55 (6.6 s between "close it" and this line): Help closes under the line's first words.
  R.say(pat, 'logo3');
  await R.closeTap(pat, p.locator('#oot-help .hlp-close'));   // request 322: no "Tap the X" line
  await p.waitForSelector('#oot-help', { state: 'detached' });
  await R.settle();
  // CLOSE-BACK-ALL (99ed079): Help, opened from Home ⋮, closes back onto the menu, so fb1 says so (it said "From Home,
  // tap the three dots" when the X went to Home) and the menu's Send feedback is tapped from there.
  R.say(pat, 'fb1');
  const fbItem = p.locator('#home-menu-popup .oot-fb-entry');
  await fbItem.waitFor({ state: 'visible' });
  if (RECORD) await R.spot(pat, p.locator('#home-menu-popup #home-action-sheet'));
  await R.settle();   // OV-QUIET take 55 (4.6 s): the menu is seen during the settle; no extra wait
  if (RECORD) await R.unspot(pat);
  R.say(pat, 'fb2');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-fb .fb-card'); await p.waitForTimeout(500); });
  await P.tap(pat, fbItem, 'Send feedback', fbItem.getByText('Send feedback', { exact: true }).first());
  await p.waitForSelector('#oot-fb .fb-card');
  const idea = p.locator('#oot-fb .fb-cat[data-cat="idea"]');
  R.say(pat, 'fb3');
  await P.tap(pat, idea, 'I have an idea', idea);
  assert.equal(await idea.getAttribute('aria-checked'), 'true');
  R.say(pat, 'fb4');
  await R.type(pat, p.locator('#oot-fb .fb-text'), 'Love the Pay tab! Could it remind us when someone is still owed?', 30);
  const send = p.locator('#oot-fb .fb-send');
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#oot-fb .fb-done', { timeout: 30000 }); await p.waitForTimeout(300); });
  await P.tap(pat, send, 'Send', send);
  await p.waitForSelector('#oot-fb .fb-done', { timeout: 30000 });
  assert.match(flat(await p.innerText('#oot-fb .fb-done')), /Sent\. Thank you!.*The GigLine team will see it/);
  await ovShot(p, 'feedback-sent');
  R.say(pat, 'fb5');
  await R.settle();
  R.say(pat, 'fb6');
  const done = p.locator('#oot-fb button', { hasText: /^Done$/ }).first();
  await P.tap(pat, done, 'Done', done);
  await p.waitForSelector('#oot-fb', { state: 'detached' });
  await R.settle();
  // The bandleader's closing (Dec 17, overrides r1-B's Next line): the GigLine logo full screen, a welcome, where the
  // other videos are and where to start; the logo is the last frame. The overview has no Next line.
  await logoCard(p, true);
  R.seg.badge(g, pat, '');   // no "Pat's phone" badge over the closing logo
  await ovShot(p, 'logo-card');
  if (RECORD) await p.waitForTimeout(400);
  for (const id of ['close1', 'close2', 'close3']) { R.say(pat, id); await R.settle(); }
  if (RECORD) await p.waitForTimeout(2200);   // the GigLine logo holds as the video ends (OV-QUIET: with the settle, 3 s)
  R.seg.end(g, pat);
  R.allQuotedChecked();

  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  assert.ok(B);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt, { marked: true }); checkRoll(sam, vs, closedAt, { marked: true });
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT0 cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
