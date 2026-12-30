// Browser stories GD-WHO-* (Help's "Show me" offered only to people who can finish it; request of Dec 30):
//   GD-WHO-SUB      Rosa, a sub, has no Find missing details and no Rehearsal proposals: Help doesn't list those two
//                   lessons for her (as it already doesn't list Add your profile photo), search doesn't find them, and
//                   the video's Next skips them. Pat, the owner, still has both with Show me.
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
//   - page.evaluate otherwise only reads what is on screen.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { CTX, guideSteps, openShowMe, onStep } from './guide-walk.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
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
/** The lessons Help lists (every row, video or Show me), by id. */
const listed = (p) => p.$$eval('#oot-help .hlp-panel [data-l], #oot-help .hlp-panel [data-g], #oot-help .hlp-panel [data-id]',
  (es) => [...new Set(es.map((e) => e.getAttribute('data-l') || e.getAttribute('data-g') || e.getAttribute('data-id')))]);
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

test('GD-WHO-SUB Help: a sub isn\'t offered Find missing details or Rehearsal proposals (list, search, Next); the owner still is', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const { p, op: rp } = await bandWith('S', { first: 'Rosa', last: 'Diaz' });
  // Pat makes Rosa a sub: Mates → Rosa's ⋮ → Change role → Guest.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.locator('#ml [data-mid]', { hasText: 'Rosa Diaz' }).first().locator('.oot-pop-kebab').click();
  await p.locator('.cal-ev-menu .mbr-role-item').click();
  await p.locator('#oot-roles .roles-row', { hasText: 'Rosa Diaz' }).locator('.roles-set[data-role="guest"]').click();
  await rp.waitForSelector('#tabs #tb-pay', { state: 'hidden', timeout: 20000 });
  await rp.waitForFunction(() => document.body.getAttribute('data-band-role') === 'guest', null, { timeout: 20000 });

  await openHelp(rp);
  const ids = await listed(rp);
  for (const id of ['fill-details', 'propose-rehearsal', 'profile-photo']) assert.ok(!ids.includes(id), `a sub's Help doesn't list ${id}: ${ids.join(' ')}`);
  for (const id of ['add-song', 'bandmate-busy', 'pay-me']) assert.ok(ids.includes(id), `a sub's Help still lists ${id}`);
  for (const [w, id] of [['tempo', 'fill-details'], ['missing details', 'fill-details'], ['rehearsal vote', 'propose-rehearsal']]) {
    const hits = await search(rp, w);
    assert.ok(!hits.includes(id), `searching "${w}" doesn't find ${id} for a sub: ${hits.join(' ')}`);
  }
  // The video's Next skips what isn't listed (Help's order for a sub, from js/oot-help.js).
  for (const id of ['add-song', 'bandmate-busy']) {
    const want = H.nextOf(H.TUTORIALS, id, { role: 'guest' });
    const nx = await nextAfter(rp, id);
    assert.ok(nx.startsWith('▶ Next: ' + want.title), `after ${id}, Next is ${want.id} for a sub: "${nx}"`);
    assert.ok(!/Fill in missing song details|Find a rehearsal date/.test(nx), `Next skips the hidden lessons: "${nx}"`);
  }
  await closeHelp(rp);

  // Nothing changes for the owner: both lessons, each with Show me.
  await openHelp(p);
  const pids = await listed(p);
  for (const id of ['fill-details', 'propose-rehearsal', 'profile-photo']) assert.ok(pids.includes(id), `the owner's Help lists ${id}`);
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
