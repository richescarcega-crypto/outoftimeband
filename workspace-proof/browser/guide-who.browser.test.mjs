// Browser stories GD-WHO-* (Help's "Show me" offered only to people who can finish it; request of Dec 30):
//   GD-WHO-SUB      Rosa, a sub: first her own screen shows she can't add songs, suggest a song or vote on one. Help
//                   then lists no lesson whose permission her role lacks (js/oot-help.js NEEDS: profile photo,
//                   contacts, adding/importing songs and lyrics, details, song and rehearsal suggestions, gig offers);
//                   search doesn't find them and a video's Next skips them. Pat, the owner, still has them all. The special
//                   features play every film for her too (request 596); the headings follow once the lesson plan is approved.
//   GD-WHO-SETLIST  Sam, a musician in a band where only owners and admins make setlists, has no Add setlist: Help
//                   keeps the Build a setlist video for him but offers no Show me. Once Pat lets everyone change
//                   setlists, Sam is offered Show me and its first steps reach Add setlist.
//   GD-WHO-NOGIG    With no gig coming up, Home has no next gig to tap: Help keeps the gig-day video but offers no
//                   Show me. Once Pat books a gig, Sam is offered Show me and its first step lands on the gig.
// Before the fix (proved first, Dec 30) GD-WHO-SETLIST and GD-WHO-NOGIG walked into the step that can't be done and
// failed there, naming it.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - accounts and the band are made through the app's own sign-up in the emulator; the invitation link is handed from
//     Pat's phone to the others' by the test (a person would text it);
//   - the end of a video is reached by seeking (page.evaluate sets the video's time, help.browser.test.mjs's way);
//   - the expected Next lesson is worked out from js/oot-help.js in Node, as the app orders Help;
//   - GD-WHO-SUB seeds one open song suggestion by Pat straight into the emulator (a person would suggest it in the
//     app; js/oot-app.js's Suggest a song needs the YouTube search, which these tests don't stand in for);
//   - page.evaluate otherwise only reads what is on screen.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { CTX, guideSteps, openShowMe, onStep } from './guide-walk.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
globalThis.window = globalThis.window || globalThis;
globalThis.window.addEventListener = globalThis.window.addEventListener || (() => {});   // js/oot-help.js listens for the page's load; Node has none
globalThis.window.OOT_BAND_ACCESS = require('../../js/oot-band-access.js');   // Help's permission table, as the app loads it
const H = require('../../js/oot-help.js');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band';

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

/** Home ⋮ → Help & tutorials, with every group open. */
async function openHelp(p) {
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await p.waitForSelector('#oot-help .hlp-overview');
}
async function closeHelp(p) { await p.click('#oot-help .hlp-close'); await p.waitForSelector('#oot-help', { state: 'detached' }); }
/** The lessons Help lists under its headings (every row, video or Show me), by id; `feat`: the special features' films. */
const listed = (p, feat) => p.$$eval('#oot-help .hlp-panel [data-l], #oot-help .hlp-panel [data-g], #oot-help .hlp-panel [data-id]',
  (es, f) => [...new Set(es.filter((e) => !!e.closest('#hlp-p-special') === f).map((e) => e.getAttribute('data-l') || e.getAttribute('data-g') || e.getAttribute('data-id')))], !!feat);
const showMe = (p, id) => p.locator(`#oot-help button[data-g="${id}"]`).count();
/** Type in Help's search box; the lesson rows left showing. */
async function search(p, words) {
  await p.fill('#hlp-find-input', words);
  const ids = await p.$$eval('#oot-help .hlp-panel .hlp-item', (es) => es.filter((e) => !e.hidden && !e.closest('[hidden]'))
    .map((e) => e.getAttribute('data-l') || e.getAttribute('data-g') || e.getAttribute('data-id')));
  await p.fill('#hlp-find-input', '');
  return ids;
}
/** Play a lesson from its row, jump to its end, and read the Next button; back to the list. */
async function nextAfter(p, id) {
  const row = p.locator(`#oot-help .hlp-panel [data-l="${id}"]`).first();
  const t = await row.evaluate((e) => e.closest('.hlp-topic').getAttribute('data-t'));
  if ((await p.getAttribute('#hlp-t-' + t, 'aria-expanded')) !== 'true') await p.click('#hlp-t-' + t);
  if (t === 'special') await row.evaluate((e) => e.closest('.ft-row').querySelector('.ft-b').id).then((b) => p.click('#' + b));
  await row.click();
  await p.waitForFunction(() => { const v = document.querySelector('#oot-help video'); return v && v.currentSrc; }, null, { timeout: 15000 });
  await p.evaluate(async () => {   // SHORTCUT (named above): seek to the end, as help.browser.test.mjs does
    const v = document.querySelector('#oot-help video');
    const clip = URL.createObjectURL(await (await fetch(v.currentSrc)).blob());
    await new Promise((resolve, reject) => { v.addEventListener('loadedmetadata', resolve, { once: true }); v.addEventListener('error', () => reject(v.error), { once: true }); v.src = clip; });
    v.muted = true; v.currentTime = v.duration - 0.35; await v.play();
  });
  await p.waitForSelector('#oot-help .hlp-end:not([hidden])', { timeout: 15000 });
  const nx = (await p.locator('#oot-help .hlp-end-next').count()) ? (await p.innerText('#oot-help .hlp-end-next')).replace(/\s+/g, ' ').trim() : '';
  await p.click('#oot-help .hlp-end-list');
  await p.waitForSelector('#oot-help .hlp-list:not([hidden])');
  return nx;
}
/** Is the control a walkthrough step rings really there to tap? */
const there = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }, sel);
async function exitGuide(p) { await p.click('#oot-guide .gd-x'); await p.waitForSelector('#oot-guide', { state: 'detached' }); }

async function bandWith(name, who) {
  const pat = await J.phone('GDW' + name + '-pat', [], null, CTX), p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const o = await J.phone('GDW' + name + '-' + who.first.toLowerCase(), [], null, CTX);
  await J.join(o, await J.inviteLink(p), who.first + ' ' + who.last, who.first.toLowerCase() + '@example.test', BAND);
  return { p, op: o.page };
}

const NEEDS = { 'profile-photo': 'portrait.own', 'contacts': 'contacts.read', 'add-song': 'library.create', 'import-songs': 'library.create',
  'fill-details': 'library.create', 'lyrics-import': 'library.create', 'lyrics-timing': 'library.create', 'propose-song': 'suggestion.create',
  'vote-song': 'suggestion.vote', 'propose-rehearsal': 'proposal.read', 'gig-offer': 'gigOffer.create', 'answer-offer': 'gigOffer.read' };

test('GD-WHO-SUB Help: a sub isn\'t offered lessons her role can\'t do (list, search, Next); the owner still is', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const { p, op: rp } = await bandWith('S', { first: 'Rosa', last: 'Diaz' });
  // Pat makes Rosa a sub: Mates → Rosa's ⋮ → Change role → Guest.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.locator('#ml [data-mid]', { hasText: 'Rosa Diaz' }).first().locator('.oot-pop-kebab').click();
  await p.locator('.cal-ev-menu .mbr-role-item').click();
  await p.locator('#oot-roles .roles-row', { hasText: 'Rosa Diaz' }).locator('.roles-set[data-role="guest"]').click();
  await rp.waitForSelector('#tabs #tb-pay', { state: 'hidden', timeout: 20000 });
  await rp.waitForFunction(() => document.body.getAttribute('data-band-role') === 'guest', null, { timeout: 20000 });

  // First, on Rosa's own screen: no way to add songs, suggest a song or vote on one.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const mates = await listDocs(testEnv, `bands/${B}/members`);
  const patId = Object.keys(mates).find((k) => /Pat Rivera/.test(JSON.stringify(mates[k])));
  assert.ok(patId, 'Pat\'s member id');
  await testEnv.withSecurityRulesDisabled((c) => c.firestore().doc(`bands/${B}/suggestions/gdw1`).set({   // SHORTCUT (named above)
    title: 'Harbor Moon', artist: 'Juno Vale', note: '', ref: '', by: patId, byName: 'Pat Rivera', createdAt: Date.now(), yes: [patId], no: [], status: 'open' }));
  await J.openTab(rp, 'songs', '#songs-menu-btn');
  await rp.click('#songs-menu-btn');
  const items = (await rp.locator('.songs-sheet-btn-label').allInnerTexts()).map((t) => t.trim());
  console.log('[GD-WHO Rosa\'s Songs ⋮]', items.join(' | '));
  for (const t of ['Add new song', 'Import or paste songs', 'Suggest a song', 'Import lyrics files']) assert.ok(!items.some((x) => x.startsWith(t)), `a sub's Songs ⋮ has no ${t}`);
  await rp.locator('.ss-sugg').click();
  const row = rp.locator('#oot-sugg .sg-row[data-id="gdw1"]');
  await row.waitFor({ timeout: 15000 });
  assert.equal(await row.locator('.sg-yes, .sg-no').count(), 0, 'a sub sees the suggestion but has no vote buttons');
  console.log('[GD-WHO Rosa\'s suggestion row]', (await row.innerText()).replace(/\s+/g, ' ').trim());
  await rp.click('#oot-sugg .sg-close');

  await openHelp(rp);
  const ids = await listed(rp);
  for (const id of Object.keys(NEEDS)) assert.ok(!ids.includes(id), `a sub's Help doesn't list ${id} (needs ${NEEDS[id]}): ${ids.join(' ')}`);
  for (const id of ['bandmate-busy', 'share-rehearsal', 'pay-me', 'gig-day']) assert.ok(ids.includes(id), `a sub's Help still lists ${id}`);
  assert.deepEqual((await listed(rp, true)).sort(), ['change-gig', 'flyer', 'gig-offer', 'import-songs', 'pay', 'publish-setlist'], 'every special feature plays its film for a sub');   // no assistant in this build
  for (const [w, id] of [['tempo', 'fill-details'], ['rehearsal vote', 'propose-rehearsal'], ['suggest', 'propose-song'], ['vote', 'vote-song'], ['import', 'import-songs'], ['offer', 'gig-offer']]) {
    const hits = await search(rp, w);
    assert.ok(!hits.includes(id), `searching "${w}" doesn't find ${id} for a sub: ${hits.join(' ')}`);
  }
  // A video's Next skips what isn't listed (Help's order for a sub, from js/oot-help.js with the same table).
  for (const id of ['bandmate-busy', 'share-rehearsal', 'flyer']) {
    const want = H.nextOf(H.TUTORIALS, id, { role: 'guest' }), was = H.nextOf(H.TUTORIALS, id, { role: 'member' });
    assert.notEqual(want.id, was.id, `${id}: a musician's Next (${was.id}) is one a sub can't do`);
    const nx = await nextAfter(rp, id);
    assert.ok(nx.startsWith('▶ Next: ' + want.title), `after ${id}, Next is ${want.id} for a sub, not ${was.id}: "${nx}"`);
  }
  await closeHelp(rp);

  // Nothing changes for the owner: every one of them listed; Show me where it has one.
  await openHelp(p);
  const pids = await listed(p);
  for (const id of ['profile-photo', 'contacts', 'add-song', 'import-songs', 'fill-details', 'propose-song', 'propose-rehearsal', 'gig-offer']) assert.ok(pids.includes(id), `the owner's Help lists ${id}`);
  assert.equal(await showMe(p, 'fill-details'), 1, 'the owner has Show me for Fill in missing song details');
  assert.equal(await showMe(p, 'propose-rehearsal'), 1, 'the owner has Show me for Find a rehearsal date');
  await closeHelp(p);
});

test('GD-WHO-SETLIST Help: a musician who can\'t add setlists keeps the video, not Show me; once everyone may, Show me reaches Add setlist', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const { p, op: sp } = await bandWith('L', { first: 'Sam', last: 'Rivers' });
  const S = guideSteps('build-setlist').steps.map((x) => x.text);
  await J.openTab(sp, 'sets', '#setlists-menu-btn');

  await openHelp(sp);
  const row = sp.locator('#oot-help .hlp-panel [data-l="build-setlist"]').first();
  assert.equal(await row.count(), 1, 'the musician\'s Help keeps the Build a setlist video');
  const meta = (await sp.locator('#oot-help .hlp-panel .hlp-item', { has: sp.locator('[data-l="build-setlist"]') }).first().innerText().catch(() => '')) || (await row.innerText());
  console.log('[GD-WHO build-setlist row for a musician]', meta.replace(/\s+/g, ' ').trim());
  if (await showMe(sp, 'build-setlist')) {
    // Before the fix: walk in and name the step that can't be done.
    await closeHelp(sp);
    assert.ok(await openShowMe(J, sp, 'sets', 'build-setlist'));
    await onStep(sp, 'build-setlist', 1, S[0]);
    await sp.click('#setlists-menu-btn');
    await onStep(sp, 'build-setlist', 2, S[1]);
    const rung = (await sp.innerText('#setlists-action-sheet .songs-sheet-btn >> nth=0')).replace(/\s+/g, ' ').trim();
    const add = await sp.locator('#setlists-action-sheet .songs-sheet-btn', { hasText: 'Add setlist' }).count();
    assert.fail('Show me is offered to a musician who can\'t add setlists; step 2 "' + S[1] + '" rings "' + rung + '"' + (add ? '' : ': the menu has no Add setlist'));
  }
  await closeHelp(sp);

  // Pat lets everyone change setlists: now Sam can, and Show me is offered and reaches Add setlist.
  await J.setlistEdit(p, 'everyone');
  await sp.waitForFunction(() => window._ootCan && window._ootCan('setlist.create'), null, { timeout: 20000 });
  assert.ok(await openShowMe(J, sp, 'sets', 'build-setlist'), 'Show me is offered once everyone may add setlists');
  await onStep(sp, 'build-setlist', 1, S[0]);
  await sp.click('#setlists-menu-btn');
  await onStep(sp, 'build-setlist', 2, S[1]);
  assert.ok(await there(sp, '#setlists-action-sheet .songs-sheet-btn'), 'the ringed control is there to tap');
  assert.match(await sp.innerText('#setlists-action-sheet .songs-sheet-btn >> nth=0'), /Add setlist/, 'and it is Add setlist');
  await exitGuide(sp);

  // The owner always had it.
  await openHelp(p);
  assert.equal(await showMe(p, 'build-setlist'), 1, 'the owner has Show me for Build a setlist');
  await closeHelp(p);
});

test('GD-WHO-NOGIG Help: with no gig coming up the gig-day video stays and Show me isn\'t offered; once a gig is booked it is', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const { p, op: sp } = await bandWith('G', { first: 'Sam', last: 'Rivers' });
  const S = guideSteps('gig-day').steps.map((x) => x.text);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForSelector('#oot-twin .oot-pill-gig:not(.oot-pill-loading)', { timeout: 20000 });

  await openHelp(sp);
  assert.equal(await sp.locator('#oot-help .hlp-panel [data-l="gig-day"]').count(), 1, 'Help keeps the gig-day video');
  if (await showMe(sp, 'gig-day')) {
    await closeHelp(sp);
    assert.ok(await openShowMe(J, sp, 'night', 'gig-day'));
    await onStep(sp, 'gig-day', 1, S[0]).catch(() => {});
    const pill = (await sp.innerText('#oot-twin .oot-pill-gig')).replace(/\s+/g, ' ').trim();
    const empty = await sp.locator('#oot-twin .oot-pill-gig.oot-pill-empty').count();
    assert.fail('Show me is offered with no gig coming up; step 1 "' + S[0] + '" rings ' + (empty ? 'the empty gig pill ("' + pill + '"), which opens no gig' : '"' + pill + '"'));
  }
  await closeHelp(sp);

  // Pat books a gig next month: Show me is offered and its first step opens it.
  await J.addGig(p, { months: 1, day: 15, name: 'Pier Street Social', venue: 'Pier Street Hall', loadin: '5:30', settime: '8' });
  await J.closeOverlays(p);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForSelector('#oot-twin .oot-pill-gig:not(.oot-pill-empty):not(.oot-pill-loading)', { timeout: 20000 });
  assert.ok(await openShowMe(J, sp, 'night', 'gig-day'), 'Show me is offered once a gig is coming up');
  await onStep(sp, 'gig-day', 1, S[0]);
  await sp.click('#oot-twin .oot-pill-gig');
  await onStep(sp, 'gig-day', 2, S[1], { light: true });
  await exitGuide(sp);
});
