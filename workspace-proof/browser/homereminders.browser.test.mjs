// Browser tests: Home's event reminders in every state, for a private band, against Out of Time's
// original (r968) Home at the same Galaxy size. Local emulators, fictional band; every event is
// booked, added and canceled through the Calendar and gig screens, with Home open between steps.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; r968 is this repo's legacy page, served the same way;
//   - phones are emulated with Playwright at the Galaxy's 412 CSS px width; real phones are Rich's;
//   - the r968 page reads the shared demo events, which are written straight to the emulator
//     (seeding), because r968 has no account sign-up to book them through.
//
// Screenshots: OOT_WRITE_REMINDER_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/homereminders/.
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, gigMenu } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const VP = { width: 412, height: 860 };
const OUT = process.env.OOT_WRITE_REMINDER_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'homereminders') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-reminders-'));
const GALAXY_CTX = { viewport: VP, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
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

/** What Home shows right now: the gig slot, the reminder pills, the photo panel, the tabs. */
const homeState = (page) => page.evaluate(() => {
  const box = (el) => { if (!el) return null; const s = getComputedStyle(el); const b = el.getBoundingClientRect(); return (s.display === 'none' || s.visibility === 'hidden' || b.height === 0) ? null : { top: Math.round(b.top), h: Math.round(b.height), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) }; };
  const txt = (el) => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  const gig = document.getElementById('next-gig-countdown'), none = document.getElementById('no-gigs-card');
  const pills = Array.from(document.querySelectorAll('#home-alerts-row .home-alert-pill')).filter((p) => box(p)).map((p) => ({ cls: p.className, text: txt(p), box: box(p) }));
  return {
    gig: box(gig) ? txt(document.getElementById('ngc-title')) + ' | ' + txt(document.getElementById('ngc-detail')) : null,
    gigBox: box(gig),
    noGig: box(none) ? txt(none) : null,
    noGigBox: box(none),
    pills,
    alertsRow: box(document.getElementById('home-alerts-row')),
    photo: box(document.getElementById('home-social-row')),
    hero: box(document.querySelector('#sc-home .hero')),
    tabs: box(document.getElementById('tabs')),
  };
});

const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const seedLegacy = (docs) => testEnv.withSecurityRulesDisabled(async (ctx) => {
  const col = ctx.firestore().collection('events');
  const have = await col.get();
  for (const d of have.docs) await d.ref.delete();
  for (const [id, data] of Object.entries(docs)) await col.doc(id).set(data);
});

const inDays = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); const now = new Date(); return { d, day: d.getDate(), months: (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth() }; };
const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { await page.bringToFront(); await hideToast(page); await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
/** The reminders never cover each other, the gig card's label, or the tabs; nothing spills sideways. */
function assertClean(S, label) {
  const slot = S.gigBox || S.noGigBox;
  assert.ok(slot, label + ': the gig slot shows (Next gig or No Gig)');
  for (const p of S.pills) {
    assert.ok(p.box.bottom <= slot.top, label + ': the reminder pill stops above the gig card (' + p.box.bottom + ' > ' + slot.top + ')');
    assert.ok(p.box.top >= S.hero.top, label + ': the pill stays inside the logo panel');
    assert.ok(p.box.left >= 0 && p.box.right <= 412, label + ': the pill fits the width');
  }
  assert.ok(slot.bottom <= S.photo.top, label + ': the gig card stops above the photo');
  assert.ok(S.photo.bottom <= S.tabs.bottom, label + ': the photo ends at the tabs');
}

let REF = null;
test('HR1 r968 reference: no gig, gig only, rehearsal only, both; its No Gig message is fixed (no rotation) under a controlled clock', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const { newMusicianPage, openApp } = await import('./app-page.mjs');
  const r = await newMusicianPage('HR1-r968', server.origin, GALAXY_CTX);
  await r.page.clock.install();
  await openApp(r.page, '', server.origin);
  const g = inDays(5);
  const gig = { date: ymd(g.d), type: 'gig', title: 'Harbor Night', note: 'Harbor Lights Supper Club' };
  const reh = { date: ymd(g.d), type: 'rehearsal', title: 'Run-through', note: 'Garage', startTime: '2:00 PM', endTime: '4:00 PM' };
  REF = {};
  for (const [name, docs] of [['empty', {}], ['gig', { g1: gig }], ['rehearsal', { r1: reh }], ['both', { g1: gig, r1: reh }]]) {
    await seedLegacy(docs);
    // Firestore delivery uses real network time while Home reconciliation can use the
    // simulated browser clock. Advance both, and require the exact snapshot and UI.
    // r968: the rehearsal is one pill; the gig is the Next gig card (never a pill).
    const expected = { ids: Object.keys(docs).sort().join(','), gig: !!docs.g1, rehearsal: !!docs.r1, pills: docs.r1 ? 1 : 0 };
    let actual, st;
    const deadline = Date.now() + 20000;
    do {
      await r.page.clock.runFor(500);
      actual = await r.page.evaluate(() => {
        const visible = el => {
          if (!el) return false;
          const style = getComputedStyle(el);
          return style.display !== 'none' && style.visibility !== 'hidden' && el.getBoundingClientRect().height > 0;
        };
        return { initialized: !!_eventsHasInit, ids: events.map(e => e.id).sort().join(','),
          gig: visible(document.getElementById('next-gig-countdown')),
          rehearsal: visible(document.querySelector('#home-alerts-row .home-alert-rehearsal')) };
      });
      // What Home shows, read in the same moment as the snapshot check (the row can redraw a moment after the
      // rehearsal first shows): the reference is the state that passed, not one read a step later.
      st = await homeState(r.page);
      actual.pills = st.pills.length;
      if (actual.initialized && actual.ids === expected.ids && actual.gig === expected.gig && actual.rehearsal === expected.rehearsal && actual.pills === expected.pills) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    } while (Date.now() < deadline);
    assert.deepEqual(actual, { initialized: true, ...expected }, 'Home snapshot and rendered reminders for ' + name);
    REF[name] = st;
    await shot(r.page, 'r968-' + name);
    if (name === 'empty') {
      // Controlled clock: an hour of app time passes; the message is the same words (r778 made it fixed).
      const before = REF.empty.noGig;
      for (let i = 0; i < 6; i++) await r.page.clock.runFor(10 * 60 * 1000);
      assert.equal((await homeState(r.page)).noGig, before, 'r968 does not rotate its No Gig message');
      assert.match(before, /NO GIG SCHEDULED.*THE STAGE AWAITS.*\+ BOOK.*A GIG/);
    }
  }
  assert.equal(REF.both.pills.length, 1, 'r968: the rehearsal is one pill; the gig is the Next gig card');
  assert.ok(REF.both.gigBox, 'r968: both show');
  await r.ctx.close();
});

/** Calendar day → the named event's card → gig details. */
async function openNamedGig(page, when, title) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, when.months);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + when.day + '$') }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: title }).first().click();
  await page.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
}
async function cancelGig(page, when, title) {
  await openNamedGig(page, when, title);
  await gigMenu(page, 'Cancel gig');
  await page.click('#oot-gc .gc-save');
  await page.waitForTimeout(1500);
  await J.closeOverlays(page);
}
const drawerTitles = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#cal-drawer .cal-event-detail-card .cal-event-title')).map((e) => e.textContent.replace(/\s+/g, ' ').trim()));

/** Home's twin pills (private bands): each pill's state, text and box; the logo panel and photo; whether any old card shows. */
const twin = (page) => page.evaluate(() => {
  const one = (sel) => { const b = document.querySelector(sel); if (!b) return null; const r = b.getBoundingClientRect(); const m = b.querySelector('.op-m'); return { state: b.getAttribute('data-state'), text: b.innerText.replace(/\s+/g, ' ').trim(), line: m ? m.textContent : '', box: { top: Math.round(r.top), left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom), h: Math.round(r.height) } }; };
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) }; };
  return { reh: one('#oot-twin .oot-pill-reh'), gig: one('#oot-twin .oot-pill-gig'), hero: box(document.querySelector('#sc-home .hero')), photo: box(document.getElementById('home-social-row')), tabs: box(document.getElementById('tabs')),
    oldShown: ['next-gig-countdown', 'no-gigs-card', 'home-rehearsal-cue'].filter((id) => { const e = document.getElementById(id); return e && getComputedStyle(e).display !== 'none'; }) };
});
function assertTwinClean(T, label) {
  assert.ok(T.reh && T.gig, label + ': both pills');
  assert.deepEqual(T.oldShown, [], label + ': no old card or reminder');
  for (const p of [T.reh, T.gig]) {
    assert.ok(p.box.top >= T.hero.bottom - 1, label + ': under the logo panel');
    assert.ok(p.box.bottom <= T.photo.top + 1, label + ': above the photo');
    assert.ok(p.box.left >= 0 && p.box.right <= 412, label + ': inside the width');
  }
  assert.ok(T.reh.box.left < T.gig.box.left, label + ': blue on the left, gold on the right');
  assert.ok(T.photo.bottom <= T.tabs.bottom, label + ': the photo ends at the tabs');
}

test('HR2 a private band through every state while a bandmate keeps Home open: empty → gig → rehearsal on the same day → a second gig → cancel → rehearsal only; each pill opens its own event; light theme; band switch', async () => {
  const rich = await J.phone('HR2-rich', [], null, GALAXY_CTX);
  const dana = await J.phone('HR2-dana', [], null, GALAXY_CTX);
  const sam = await J.phone('HR2-sam', [], null, GALAXY_CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays');
  await J.startBand(sam, 'Sam', 'sam@example.test', 'Second Set');
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana@example.test', 'Fictional Fridays');
  await J.join(dana, await J.inviteLink(sam.page), 'Dana', 'dana@example.test', 'Second Set');
  await J.switchBand(dana.page, 'Fictional Fridays');
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await J.openTab(rich.page, 'home', '#oot-home-logo');
  const state = async (want, label) => {
    await dana.page.waitForFunction(want, null, { timeout: 15000 }).catch(async (e) => { console.log(label, JSON.stringify(await twin(dana.page))); throw e; });
    await dana.page.waitForTimeout(600);
    return twin(dana.page);
  };
  const pillIs = (type, st) => `(() => { const b = document.querySelector('#oot-twin .oot-pill-${type === 'rehearsal' ? 'reh' : type}'); return !!b && b.getAttribute('data-state') === '${st}'; })()`;

  // 1) Nothing booked: both pills say so; the gold one carries the rotating encouragement. BOOK-PILL-ROLE (Dec 23):
  // only owners and admins can book a gig (firestore.rules), so Dana, a musician, is pointed at the Calendar instead
  // of offered + Book a gig; Rich, who leads the band, is offered it.
  let T = await state(`${pillIs('gig', 'none')} && ${pillIs('rehearsal', 'none')}`, 'empty');
  assert.match(T.gig.text, /^NO GIG YET .+ See the Calendar$/);
  assert.match((await twin(rich.page)).gig.text, /^NO GIG YET .+ \+ Book a gig$/);
  assert.equal(T.reh.text, 'NO REHEARSAL Nothing booked + Plan a rehearsal');
  assertTwinClean(T, 'empty');
  await shot(dana.page, 'band-1-empty');
  await rich.page.click('#oot-twin .oot-pill-gig');
  await rich.page.waitForSelector('#sc-cal.on .dc');
  await rich.page.locator('#sc-cal .dc', { has: rich.page.locator('.dn', { hasText: /^\d+$/ }) }).nth(20).click();
  assert.ok(await rich.page.isVisible('#evm button:has-text("Show, performance")'), '+ Book a gig → Calendar → a day offers GIG');
  await rich.page.locator('#evm.on [onclick="clM(\'evm\')"]').first().click();

  // 2) Rich books a gig: Dana's open Home turns the gold pill into the gig.
  const A = inDays(5), B = inDays(12);
  const aWhen = A.d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  await J.addGig(rich.page, { months: A.months, day: A.day, name: 'Harbor Night', venue: 'Harbor Lights Supper Club', loadin: '5:30', settime: '8' });
  T = await state(pillIs('gig', 'one'), 'gig');
  assert.equal(T.gig.text, 'NEXT GIG Harbor Night ' + aWhen + ' · Load-in 5:30 PM');
  assert.equal(T.reh.state, 'none');
  assertTwinClean(T, 'gig');
  await shot(dana.page, 'band-2-gig-only');

  // 3) A rehearsal on the same day: both pills, side by side; each opens its own event.
  await J.addRehearsal(rich.page, { months: A.months, day: A.day, title: 'Run-through', loc: 'Garage', start: '2', end: '4' });
  T = await state(pillIs('rehearsal', 'one'), 'both');
  assert.equal(T.reh.text, 'NEXT REHEARSAL Run-through ' + aWhen + ' · 2:00 PM', 'another day: when to arrive (the full time is in its details)');
  assert.match(T.gig.text, /Harbor Night/);
  assert.equal(T.reh.box.top, T.gig.box.top, 'one row');
  assertTwinClean(T, 'both');
  await shot(dana.page, 'band-3-gig-and-rehearsal');
  await dana.page.click('#oot-twin .oot-pill-reh');
  await dana.page.waitForSelector('#gig-detail-modal.on .r382-rh-hero');
  assert.equal(await dana.page.innerText('#gig-detail-modal .r366-gig-title'), 'Run-through', 'the blue pill opens the rehearsal');
  await J.openTab(dana.page, 'home', '#oot-twin .oot-pill-gig');
  await dana.page.click('#oot-twin .oot-pill-gig');
  await dana.page.waitForSelector('#oot-show .sv-title');
  assert.equal(await dana.page.innerText('#oot-show .sv-title'), 'Harbor Night', 'the gold pill opens the gig');
  await J.openTab(dana.page, 'home', '#home-menu-btn');

  // 4) A second gig a week later with a long name: Home still shows the nearest one.
  await J.addGig(rich.page, { months: B.months, day: B.day, name: 'The Grand Reopening of the Harbor Lights Supper Club Ballroom', venue: 'The Harbor Lights Supper Club Grand Ballroom and Terrace, Upstairs', loadin: '6', settime: '9' });
  await dana.page.waitForTimeout(2500);
  T = await twin(dana.page);
  assert.match(T.gig.text, /^NEXT GIG Harbor Night/, 'multiple gigs: the nearest one shows');

  // 5) Rich cancels the nearest gig: the next one takes its place, the rehearsal stays; the long name stays inside its pill.
  await cancelGig(rich.page, A, 'Harbor Night');
  T = await state(`/Grand Reopening/.test((document.querySelector('#oot-twin .oot-pill-gig') || {}).innerText || '')`, 'after-cancel');
  assert.equal(T.reh.state, 'one', 'after cancel: the rehearsal remains');
  assert.ok(await dana.page.evaluate(() => { const b = document.querySelector('#oot-twin .oot-pill-gig'); return b.scrollWidth <= b.clientWidth + 1; }), 'a long gig name is shortened, not spilled');
  assertTwinClean(T, 'after-cancel');
  await shot(dana.page, 'band-4-cancel-next-gig-long-name');

  // Light theme on Dana's phone, same state.
  await dana.page.click('#home-menu-btn');
  await dana.page.locator('button:visible', { hasText: 'Display mode' }).click();
  await dana.page.click('#mode-btn');
  await dana.page.waitForFunction(() => document.body.classList.contains('light'));
  await dana.page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => dana.page.keyboard.press('Escape'));
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  assertTwinClean(await twin(dana.page), 'light');
  await shot(dana.page, 'band-5-light-theme');

  // 6) Rich cancels the other gig: rehearsal only; the gold pill says the gig is canceled (until its date), never
  //    "No gig yet" right after a cancel (Rich, Dec 9).
  await cancelGig(rich.page, B, 'Grand Reopening');
  T = await state(pillIs('gig', 'canceled'), 'rehearsal-only');
  assert.match(T.gig.text, /^CANCELED Harbor Night .* · 1 more canceled$/, 'both gigs canceled: the nearest shows, the other is counted');
  assert.equal(T.reh.state, 'one');
  assertTwinClean(T, 'rehearsal-only');
  await shot(dana.page, 'band-6a-rehearsal-only-with-cancel-notices');
  for (let i = 0; i < 3 && await dana.page.isVisible('#oot-home-notices'); i++) {
    await dana.page.click('#oot-home-notices');
    await dana.page.click('#oot-notice-sheet .ns-open');
    await dana.page.waitForSelector('#gig-detail-modal.on #oot-gc-box .gc-ack', { timeout: 20000 });
    await dana.page.click('#oot-gc-box .gc-ack');
    await dana.page.waitForSelector('#oot-gc-box .gc-acked');
    await J.openTab(dana.page, 'home', '#home-menu-btn');
    await dana.page.waitForTimeout(1200);
  }
  assert.equal(await dana.page.isVisible('#oot-home-notices'), false, 'every notice acknowledged');
  assertTwinClean(await twin(dana.page), 'rehearsal-only');
  await shot(dana.page, 'band-6-rehearsal-only');

  // 7) Band switch: Second Set has nothing booked; switching back brings Fictional Fridays' rehearsal back.
  await J.switchBand(dana.page, 'Second Set');
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  T = await state(`${pillIs('rehearsal', 'none')} && ${pillIs('gig', 'none')}`, 'second-band');
  await J.switchBand(dana.page, 'Fictional Fridays');
  T = await state(pillIs('rehearsal', 'one'), 'back');
  assert.match(T.reh.text, /Run-through/, 'back in Fictional Fridays: the rehearsal returns');
  for (const s of [rich, dana, sam]) await s.ctx.close();
});

test('HR3 the No Gig encouragement rotates every 10 s on the gold pill while Home stays open (controlled clock); the pills and photo hold still; rehearsal only, booking a gig, canceling the last gig (then the pill says canceled)', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('HR3-rich', [], null, GALAXY_CTX);
  const dana = await J.phone('HR3-dana', [], null, GALAXY_CTX);
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays');
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana@example.test', 'Fictional Fridays');
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await dana.page.clock.install();
  await dana.page.clock.pauseAt(Math.ceil((Date.now() + 2000) / 10000) * 10000 + 2000);
  const fits = () => dana.page.evaluate(() => { const m = document.querySelector('#oot-twin .oot-pill-gig .op-m'); const b = m.parentElement.getBoundingClientRect(), r = m.getBoundingClientRect(); return m.scrollWidth <= m.clientWidth + 1 && r.bottom <= b.bottom && r.right <= b.right; });
  const step = async () => { await dana.page.clock.fastForward(10000); await dana.page.waitForTimeout(1300); return twin(dana.page); };
  await dana.page.waitForTimeout(1300);
  let P = await twin(dana.page);
  assert.equal(P.gig.state, 'none');
  // NOGIG-TRUE (content audit, Dec 24): seven lines, each shown only when it's true for the band. Dana's new band has
  // no setlist with songs, so "YOUR SETLIST IS READY" sits out: six lines in a turn.
  const TURN = 6;
  const seen = [P.gig.line];
  for (let i = 0; i < TURN; i++) {
    const Q = await step();
    assert.notEqual(Q.gig.line, seen[seen.length - 1], 'the line changes after 10 s (' + Q.gig.line + ')');
    assert.ok(await fits(), 'the whole line shows inside the pill: ' + Q.gig.line);
    assert.match(Q.gig.text, /^NO GIG YET .+ See the Calendar$/, 'the kicker and See the Calendar stay (Dana is a musician: BOOK-PILL-ROLE)');
    assert.deepEqual([Q.gig.box, Q.reh.box, Q.photo], [P.gig.box, P.reh.box, P.photo], 'the pills and photo hold their places');
    seen.push(Q.gig.line);
    if (i === 0) await shot(dana.page, 'rotate-1');
    if (i === 1) await shot(dana.page, 'rotate-2');
  }
  assert.equal(new Set(seen).size, TURN, 'six different lines in a turn');
  assert.ok(!seen.includes('YOUR SETLIST IS READY'), 'no setlist line without a setlist');
  assert.equal(seen[TURN], seen[0], 'then it starts over');
  await dana.page.clock.resume();
  // Rehearsal only: the blue pill fills in; the gold line keeps rotating.
  const R = inDays(3);
  await J.addRehearsal(rich.page, { months: R.months, day: R.day, title: 'Run-through', loc: 'Garage', start: '7', end: '9' });
  await dana.page.waitForFunction(() => (document.querySelector('#oot-twin .oot-pill-reh') || {}).getAttribute && document.querySelector('#oot-twin .oot-pill-reh').getAttribute('data-state') === 'one', null, { timeout: 15000 });
  await dana.page.waitForTimeout(800);
  P = await twin(dana.page);
  let Q = await step();
  assert.notEqual(Q.gig.line, P.gig.line, 'rehearsal only: still rotating');
  assert.deepEqual([Q.gig.box, Q.reh.box, Q.photo], [P.gig.box, P.reh.box, P.photo], 'rehearsal only: nothing moves');
  await shot(dana.page, 'rotate-rehearsal-only');
  // Rich books a gig while Dana's Home is open: the gold pill becomes the gig, in the same place.
  const A = inDays(6);
  await J.addGig(rich.page, { months: A.months, day: A.day, name: 'Harbor Night', venue: 'Harbor Lights Supper Club', loadin: '5:30', settime: '8' });
  await dana.page.waitForFunction(() => document.querySelector('#oot-twin .oot-pill-gig').getAttribute('data-state') === 'one', null, { timeout: 15000 });
  const withGig = await twin(dana.page);
  assert.deepEqual([withGig.gig.box.top, withGig.gig.box.left], [P.gig.box.top, P.gig.box.left], 'the gig sits exactly where No gig yet was');
  assert.equal(withGig.photo.top, P.photo.top, 'the photo stays put');
  // Rich cancels the last gig: the pill says it's canceled, in the same place, and holds still (no rotation, no
  // "No gig yet" right after a cancel); a tap opens the canceled gig.
  await J.openTab(rich.page, 'cal', '#sc-cal .dc'); await J.toMonth(rich.page, A.months);
  await rich.page.locator('#sc-cal .dc', { has: rich.page.locator('.dn', { hasText: new RegExp('^' + A.day + '$') }) }).first().click();
  await rich.page.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: 'Harbor Night' }).first().click();
  await rich.page.waitForSelector('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  await gigMenu(rich.page, 'Cancel gig'); await rich.page.click('#oot-gc .gc-save');
  await dana.page.waitForFunction(() => document.querySelector('#oot-twin .oot-pill-gig').getAttribute('data-state') === 'canceled', null, { timeout: 15000 });
  await dana.page.waitForTimeout(800);
  P = await twin(dana.page);
  assert.match(P.gig.text, /^CANCELED Harbor Night /);
  assert.deepEqual([P.gig.box.top, P.gig.box.left], [withGig.gig.box.top, withGig.gig.box.left], 'the canceled pill sits where the gig was');
  Q = await step();
  assert.equal(Q.gig.line, P.gig.line, 'a canceled gig holds still');
  await dana.page.clock.resume();
  await dana.page.click('#oot-twin .oot-pill-gig');
  await dana.page.waitForSelector('#oot-show .sv-status[data-status="canceled"]');
  for (const s2 of [rich, dana]) await s2.ctx.close();
});
