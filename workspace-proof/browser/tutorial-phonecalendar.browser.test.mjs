// Browser story TUT-CAL (TUT-RECUT lesson 17, re-made Dec 13 for Rich; header brought up to date Dec 23): "Your band's
// calendar", live in template 2, paced by tutorial-paced.mjs. The id stays phone-calendar so Help links survive. Sam (a
// musician) tours the band app's Calendar: the key (Gig, Rehearsal, Blackout, Custom, Personal, Bandmate busy, Holiday, Birthday, in
// on-screen order); the gig on Dec 19 found from its date (its setlist, venue, address and load-in); Sam's own personal
// event (Cousin's birthday dinner, Fri Dec 18, 6–9 PM), opened, its "Let bandmates see you're busy" with Harbor Street
// Band already checked (BUSY-MARK, Dec 24: new personal events start shared as busy; the lesson band's busy time at rest
// is this one), closed with its X; then the
// Calendar's ⋮ → Share band schedule (who to send it to, the calendar files, the one-time-copy note), closed, and
// "Next: Find a rehearsal date everyone can make." It starts from the lesson band (lesson-band.mjs): Harbor Street Band
// with its history, Pier Street Social on Sat Dec 19 and its setlist, and the Run-through for Pier Street on Dec 15.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, rehearsals, setlists, pay, chat, contacts; not Sam's busy time,
//     which Sam adds off camera here) is written straight to the emulator database with admin access (lesson-band.mjs
//     seedHistory, without busy-sam-dec18); join stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
//   - off camera through the app's own screens: Pat adds a personal entry on Dec 22, shared as busy (as the overview has
//     it; request 480, F2); Sam adds a personal
//     event (Cousin's birthday dinner) through the day's Personal sheet, left as it starts (shared as busy with Harbor
//     Street Band); times are typed with fill();
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - what bandmates see of it (a silver busy badge on Dec 18, "Sam Okafor (bass)" with a Busy chip in their Agenda) is
//     neither said nor shown: only Sam's phone is filmed, and the lines say only what Sam's sheet shows;
//   - footage only: the gold ring and dim, tap ripples (page.evaluate), badges in the cut; a toast is waited out, never
//     hidden.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, CTX2, returnedMenu, toastsGone } from './tutorial-kit.mjs';
import { lessonBand, BUSY, PIER, D } from './lesson-band.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { keepCut, toastTap } from './tutorial-recut.mjs';
import { glide } from './tutorial-holddim.mjs';
/** Footage only: five plain ILLUSTRATIONS of what an Android phone shows after Download calendar file (CAL-ICS-P1, as
 *  proven on the bandleader's Galaxy with Google Calendar, Dec 28), with the lesson band's fictional dates and the file
 *  the app really names (Harbor-Street-Band-schedule.ics). Drawn in GigLine's own simple style, not another app's look;
 *  each says "Your phone may look different". Steps: 'dl' (File downloaded, Open), 'open' (Open with: Google Calendar,
 *  Just once), 'list' (Google Calendar lists the file's events, Add all), 'which' (which calendar), 'added'. */
export const ILL_FILE = 'Harbor-Street-Band-schedule.ics';
// The drawn list (Dec 29): the events as the downloaded file gives them to a phone (title, day, start to end, place),
// not typed in by hand. A gig's calendar entry starts at the time a person arrives, its load-in (js/oot-ics.js timing),
// and ends at the app's estimate; the drawing shows exactly that. ICS_FALLBACK only serves stills drawn without a run.
const ICS_FALLBACK = [['Tue, Dec 15', 'Run-through for Pier Street', '7:00 – 9:00 PM · The Garage'], ['Sat, Dec 19', 'Pier Street Social', '5:30 – 10:00 PM · Pier Street Hall'], ['Thu, Dec 31', "New Year's Eve at The Anchor", '7:00 – 11:00 PM · The Anchor Taproom']];
export function icsRows(text) {
  const un = String(text).replace(/\r?\n[ \t]/g, '');
  const t12 = (h, m) => ((h % 12) || 12) + ':' + String(m).padStart(2, '0') + ' ' + (h < 12 ? 'AM' : 'PM');
  return [...un.matchAll(/BEGIN:VEVENT([\s\S]*?)END:VEVENT/g)].map((m) => {
    const get = (k) => { const x = m[1].match(new RegExp('^' + k + '(?:;[^:\\n]*)?:(.*)$', 'm')); return x ? x[1].trim().replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ') : ''; };
    const ds = get('DTSTART'), de = get('DTEND'), d = ds.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d))?/), e = de.match(/T(\d\d)(\d\d)/);
    const day = new Date(Date.UTC(+d[1], +d[2] - 1, +d[3])).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
    const sh = d[4] != null ? +d[4] : null, sm = d[5] != null ? +d[5] : 0, eh = e ? +e[1] : null, em = e ? +e[2] : 0;
    let when = sh == null ? 'All day' : t12(sh, sm);
    if (sh != null && eh != null) when = ((sh < 12) === (eh < 12) ? t12(sh, sm).replace(/ [AP]M$/, '') : t12(sh, sm)) + ' – ' + t12(eh, em);
    const place = get('LOCATION').split(',')[0].trim();
    return [day, get('SUMMARY'), when + (place ? ' · ' + place : '')];
  });
}
async function illustration(pg, step, rows) {
  await pg.evaluate(({ st, file, ev }) => {
    // Take 4 (A and H on "Always", film 159.6-160.0 s; frames at raw 234.9-235.3 s): the ring round the last drawing's
    // Open button stayed up for 0.4 s over the next drawing, where Always sits. Takes 1-3 failed the same way. The
    // ring goes in the same frame the drawing changes.
    if (window.__spot) window.__spot(null, true);
    let c = document.getElementById('pc-ill');
    if (!c) { c = document.createElement('div'); c.id = 'pc-ill'; document.body.appendChild(c); }
    c.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#eef1f6;font:16px/1.35 system-ui,sans-serif;color:#1d2433;display:flex;flex-direction:column';
    const row = (e, i) => '<div style="display:flex;gap:12px;padding:12px 4px' + (i ? ';border-top:1px solid #d5dae3' : '') + '"><div style="width:100px;flex:none;white-space:nowrap;font-weight:600">' + e[0] + '</div><div><div style="font-weight:600">' + e[1] + '</div><div style="color:#5b6475;font-size:14px">' + e[2] + '</div></div></div>';
    const note = '<div class="pi-note" style="text-align:center;font-size:13px;color:#5b6475;padding:10px 0 0">Your phone may look different</div>';
    const gcal = '<div style="width:40px;height:40px;border-radius:10px;background:#3b6fd8;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;flex:none">31</div>';
    const head = (title, right) => '<div style="display:flex;align-items:center;gap:10px;padding:14px 18px 10px;background:#fff;box-shadow:0 1px 0 #d5dae3"><div style="flex:1"><div style="font-size:13px;color:#5b6475">Google Calendar</div><div style="font-size:20px;font-weight:600">' + title + '</div></div>' + (right || '') + '</div>';
    const list = (mark) => '<div class="pi-list" style="margin:14px;background:#fff;border-radius:14px;padding:4px 12px' + (mark ? ';box-shadow:inset 4px 0 0 #3b6fd8' : '') + '">' + ev.map(row).join('') + '</div>';
    if (st === 'dl') {
      c.innerHTML = note + '<div style="flex:1"></div><div class="pi-dl" style="margin:0 12px 24px;background:#2b3140;color:#fff;border-radius:14px;padding:14px 16px;display:flex;align-items:center;gap:12px"><div style="flex:1;min-width:0"><div style="font-weight:600">File downloaded</div><div style="font-size:14px;color:#c9ced8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + file + '</div></div><span class="pi-open" style="font-weight:700;color:#8fb3ff;padding:8px 6px">Open</span></div>';
    } else if (st === 'open') {
      c.innerHTML = note + '<div style="flex:1;background:rgba(0,0,0,.35);margin-top:10px"></div><div class="pi-sheet" style="background:#fff;border-radius:22px 22px 0 0;padding:22px 20px 28px"><div style="font-size:20px;font-weight:600;margin-bottom:14px">Open with</div>' +
        '<div style="padding:8px 0"><div class="pi-app" style="display:flex;align-items:center;gap:12px;padding:4px 6px">' + gcal + 'Google Calendar</div></div>' +
        '<div style="padding:12px 6px"><div style="display:flex;align-items:center;gap:12px;color:#5b6475"><div style="width:40px;height:40px;border-radius:10px;background:#c9ced8"></div>Another app</div></div>' +
        '<div style="display:flex;justify-content:flex-end;gap:10px;margin-top:14px"><span style="padding:6px 10px;font-weight:600;color:#3b6fd8;display:inline-block"><span class="pi-once" style="display:inline-block;padding:4px 6px">Just once</span></span><span style="padding:10px 16px;font-weight:600;color:#3b6fd8">Always</span></div></div>';
    } else if (st === 'list') {
      c.innerHTML = head('Harbor Street Band schedule', '<span class="pi-addall" style="font-weight:700;color:#3b6fd8;padding:8px 6px">Add all</span>') + list(false) + note;
    } else if (st === 'which') {
      c.innerHTML = head('Harbor Street Band schedule') + list(false) + note + '<div style="position:absolute;inset:0;background:rgba(0,0,0,.35);display:flex;align-items:flex-start;justify-content:center;padding-top:400px"><div class="pi-which" style="background:#fff;border-radius:18px;padding:20px;width:78%">' +
        '<div style="font-size:18px;font-weight:600;margin-bottom:10px">Add to which calendar?</div>' +
        '<div style="padding:8px 0"><div class="pi-cal" style="display:flex;align-items:center;gap:10px;padding:2px 4px"><span style="width:18px;height:18px;border-radius:50%;border:5px solid #3b6fd8;box-sizing:border-box"></span>Sam Okafor</div></div>' +
        '<div style="padding:10px 4px"><div style="display:flex;align-items:center;gap:10px;color:#5b6475"><span style="width:18px;height:18px;border-radius:50%;border:2px solid #9aa2b1;box-sizing:border-box"></span>Family</div></div>' +
        '</div></div>';   // no OK button: the real Galaxy's notes show only the "which calendar" box (script review, Dec 29)
    } else {
      c.innerHTML = head('Harbor Street Band schedule', '<span class="pi-addall" style="font-weight:700;color:#1f8a4c;padding:8px 6px">✓ Added</span>') + list(true) + note;
    }
  }, { st: step, file: ILL_FILE, ev: rows || ICS_FALLBACK });
}
const inViewNow = (l) => l.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });   // read-only
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('phone-calendar', { v2: true });
// Timing review of 1290c3be (Dec 29): the Up next card cut through "Taproom" in the drawing's last row; it sits in the
// empty space under the list.
L.upNextAt = 0.52;
const GIG = PIER.name;
// Sam's own plan, the night before the gig (lesson-band.mjs BUSY): made off camera; new personal events start shared.
const MINE = BUSY.find((b) => b.rid === 'busy-sam-dec18'), MINE_DAY = D(MINE.n).day;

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


const EXPLORE = !!process.env.OOT_CAL_EXPLORE;
const dump = async (page, sel, tag) => { if (EXPLORE) console.log('[EXPLORE ' + tag + ']', await page.evaluate((q) => { const el = document.querySelector(q); if (!el) return 'none'; return Array.from(el.querySelectorAll('*')).filter((e) => e.children.length === 0 && e.textContent.trim()).map((e) => (e.id ? '#' + e.id : '') + '.' + String(e.className).trim().replace(/\s+/g, '.') + ' = ' + e.textContent.trim().slice(0, 60)).join('\n'); }, sel)); };

test('TUT-CAL Your band\'s calendar: the key, a gig, a personal event shared as busy, and Share band schedule', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = L.INIT;   // every phone, filmed or not: the kit's clock and the New here? banner dismissed (kit 8a1f457)
  const pat = await J.phone('TUTCAL-pat', [], init, CTX2);   // Pat isn't filmed in this lesson
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTCAL-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  // Off camera: the lesson band, without Sam's busy time (Sam adds it off camera below).
  await lessonBand(J, testEnv, { pat, sam }, { without: [MINE.rid] });
  await J.closeOverlays(p);
  // Off camera: Pat's own Personal entry on Dec 22 (Calendar → the date → Personal), shared as busy as new entries start,
  // exactly as the overview makes it (request 480, F2: one world; it was a red blackout here and a busy badge there).
  await J.openTab(p, 'cal', '#sc-cal .dc');
  const cellOf = (page, n) => page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + n + '$') }) }).first();
  await cellOf(p, 22).click();
  await p.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 });
  if (!(await p.locator('#evm.on').count())) { await p.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await p.waitForSelector('#evm.on'); }
  await p.click('#evm button[data-type="personal"]');
  await p.waitForSelector('#oot-personal .ps-save');
  await p.fill('#oot-personal .ps-title', 'Dentist');
  await p.fill('#oot-personal .ps-start', '10:00 AM'); await p.fill('#oot-personal .ps-end', '11:00 AM');
  await p.click('#oot-personal .ps-save');
  await p.waitForSelector('#oot-personal', { state: 'detached' });
  await waitForToast(p, (t) => /only you see it/.test(t.text) && /only that you/.test(t.text));
  await J.closeOverlays(p);
  await pat.ctx.close();
  // Off camera: Sam's own personal event on Dec 18, through the day's Personal sheet (sharing left as it starts).
  await J.openTab(sp, 'cal', '#sc-cal .dc');
  const dayOf = (n) => cellOf(sp, n);
  await dayOf(MINE_DAY).click();
  await sp.waitForSelector('#evm.on');
  await sp.locator('#evm button[data-type="personal"]').click();   // its label reads Personal
  await sp.waitForSelector('#oot-personal .ps-title');
  await sp.fill('#oot-personal .ps-title', MINE.title);
  await sp.fill('#oot-personal .ps-start', MINE.start); await sp.locator('#oot-personal .ps-start').blur();
  await sp.fill('#oot-personal .ps-end', MINE.end); await sp.locator('#oot-personal .ps-end').blur();
  await sp.click('#oot-personal .ps-save');
  // TRUTH (BUSY-MARK default): a new personal event starts shared as busy with the band.
  await waitForToast(sp, (t) => /^Saved — only you see it\. Harbor Street Band sees only that you're busy\.$/.test(t.text));
  await J.closeOverlays(sp);
  await cellOf(sp, 22).locator('.cal-pip-busy').waitFor({ state: 'attached', timeout: 20000 });   // Pat's busy time has reached Sam's phone
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForFunction((g) => (document.getElementById('sc-home') || {}).innerText.includes(g), GIG, { timeout: 20000 });
  await artShows(sp);   // rule 7: the filmed Home has its logo and photo
  if (RECORD) await sp.waitForTimeout(8500);   // the toasts have gone
  // Take of Dec 28 (check R at the hook): on a busy machine the Saved note was still up as the film began; it's waited out.
  // The app holds its note while the pointer rests on it (the Save click left it there), so the pointer moves off first.
  await sp.mouse.move(2, 2);
  await toastsGone(sp); if (RECORD) await sp.waitForTimeout(1500);   // the short-videos lane (Dec 29): a scene starting under ~1 s after off-camera work can show its end; 1.5 s off camera

  let g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'hook');
  await P.show(sam, sp.locator('#tb-cal'));   // rule 18: the opening rings the tab the next line taps
  await P.settle(sam);
  R.say(sam, 'cal');
  await P.tap(sam, '#tb-cal', 'Calendar');
  await sp.waitForSelector('#sc-cal .dc');
  if (await sp.locator('#cal-drawer').isVisible()) await J.closeOverlays(sp);
  // The key first: every icon, ringed as it's named (NAMED-RINGS, calsongs review Dec 14: Holiday was named, not rung).
  R.say(sam, 'key');
  // Review Dec 28 (12.20–14.43): the ring round the key's larger tap area cut through "Band" in the logo beside it. The
  // key's own icon is ringed and tapped (a tap on it is the button's).
  // Review Dec 28 (second): the ring still touched the logo; the key is rotated 45°, so its box is wider than the key.
  // The ring is drawn 4 px inside that box (footage only: a data attribute the kit reads, RING-INSET).
  if (RECORD) await sp.locator('#calendar-hero-menu-btn img').first().evaluate((e) => e.setAttribute('data-tut-ring-inset', '4'));
  await P.quick(sam, sp.locator('#calendar-hero-menu-btn img').first());
  const item = (re) => sp.locator('#cal-legend-panel .cal-legend-item', { hasText: re }).first();
  await item(/^Gig$/).waitFor({ state: 'visible', timeout: 10000 });
  await dump(sp, '#cal-legend-panel', 'key');
  R.say(sam, 'kgig');
  await RR.along(sam, 'kgig', [[item(/^Gig$/), 'ticket'], [item(/^Rehearsal$/), 'microphone']]);
  R.say(sam, 'kblack');
  await RR.along(sam, 'kblack', [[item(/^Blackout$/), 'Blackout'], [item(/^Custom$/), 'Custom']]);
  R.say(sam, 'kpers');
  await RR.along(sam, 'kpers', [[item(/^Personal$/), 'Personal']]);
  // BUSY-MARK-6 (published 3710aed): the key lists the silver Bandmate busy mark after Personal; it is named and ringed.
  R.say(sam, 'kbusy');
  await RR.along(sam, 'kbusy', [[item(/^Bandmate busy$/), 'silver']]);
  R.say(sam, 'khol');
  await RR.along(sam, 'khol', [[item(/^Holiday$/), 'holidays'], [item(/^Birthday$/), 'birthdays']]);
  R.say(sam, 'keyclose');
  await P.quick(sam, sp.locator('#cal-key-sheet .songs-sheet-x'));
  await sp.waitForFunction(() => !document.getElementById('cal-legend-panel').classList.contains('cal-legend-open'), null, { timeout: 10000 });
  // Two ways to a gig (request 113): its date, and the Next gig shortcut, each rung as it's named; the date is taken.
  const nextGig = sp.locator('#cal-next-gig-widget');
  assert.match(flat(await nextGig.innerText()), /Dec 19/, 'the shortcut is the Dec 19 gig');
  R.say(sam, 'ways');
  await RR.along(sam, 'ways', [[dayOf(19), 'its date'], [nextGig, 'Next gig shortcut']]);
  R.say(sam, 'date');
  await P.quick(sam, dayOf(19));
  const gigTitle = sp.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: GIG }).first();
  await gigTitle.waitFor({ state: 'visible', timeout: 10000 });
  await dump(sp, '#cal-drawer', 'drawer19');
  R.say(sam, 'name');
  // Timing review (request 480, 47.6 s): the ring on the title covered half the GIG label above it; the whole card is
  // ringed and tapped (the card itself opens the gig: "Tap to edit").
  await P.quick(sam, gigTitle.locator('xpath=ancestor::*[contains(@class,"cal-event-detail-card")][1]'));
  await sp.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
  const modal = sp.locator('#gig-detail-modal.on');
  const field = (label) => modal.locator('.r366-gig-label', { hasText: new RegExp('^' + label + '$') }).first().locator('xpath=following-sibling::*[1]');
  // A filled gig (PIER): nothing reads "Not set". No field list read out (TUTORIAL-STYLE §1): four parts, each rung.
  // NO DEAD AIR (first take, Dec 14: 3.6 s here): the line and its rings first, what's on screen checked after.
  const part = (label) => modal.locator('#gd-body .r366-gig-label:visible', { hasText: new RegExp('^' + label + '$') }).first().locator('xpath=..');
  const setBox = modal.locator(':text-is("View setlist")').first().locator('xpath=ancestor::*[self::button or self::a][1]');
  R.say(sam, 'isgig');
  // Review Dec 28: venue and address were each ringed under 0.7 s; they're ringed together from "venue" to "load-in".
  // Take of Dec 29 (W RING-BRIEF 0.60 s: "venue" and "address" are said too close for a ring each): venue and address
  // are ringed together from "venue", then load-in on its word.
  await RR.along(sam, 'isgig', [[setBox, 'setlist'], [[part('Venue'), part('Street address'), part('City')], 'venue'], [part('Load-in'), 'load-in']]);
  const GIG_PARTS = ['Date', 'Venue', 'Street address', 'City', 'Load-in', 'Sound check', 'Set time', 'Notes'];
  assert.deepEqual((await modal.locator('#gd-body .r366-gig-label:visible').allTextContents()).map(flat), GIG_PARTS, 'the gig details shown, top to bottom');
  assert.doesNotMatch(flat(await modal.locator('#gd-body').innerText()), /Not set/, 'no "Not set" shows on the filmed gig');
  assert.deepEqual([flat(await field('Venue').innerText()), flat(await field('Street address').innerText()), flat(await field('Load-in').innerText())], ['Pier Street Hall', '200 Pier Road', '5:30 PM']);
  await P.settle(sam);
  R.say(sam, 'close');
  await P.quick(sam, sp.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first());
  await sp.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'), null, { timeout: 10000 });
  R.say(sam, 'dayclose');
  await P.quick(sam, sp.locator('#cal-drawer .cal-drawer-head button.oot-close'));
  await sp.waitForFunction(() => { const d = document.getElementById('cal-drawer'); return !d || getComputedStyle(d).display === 'none'; }, null, { timeout: 10000 });
  // A personal event (Sam's cousin's birthday dinner): opened, the band checked, Save lights up and is tapped (calsongs review:
  // "check your band here" was rung but never checked, and Save stayed grey).
  assert.ok(await dayOf(MINE_DAY).evaluate((el) => /personal/.test(el.className + el.innerHTML)), 'Dec 18 shows the personal event');
  // REQUEST 222 (Rich, Dec 14): say what the personal calendar is (inside the band calendar, both seen together) and
  // that its details are never shared, before the dinner is opened.
  // Take-1 review (Dec 23): the abstract "personal calendar" line (nothing to look at for 9 s) is cut; the two that
  // stay ring what they name.
  R.say(sam, 'persb');
  await RR.along(sam, 'persb', [[dayOf(19), "band's dates"], [dayOf(MINE_DAY), 'personal plans']], 400, true);   // the next line rings the same day
  R.say(sam, 'persc');
  await RR.along(sam, 'persc', [[dayOf(MINE_DAY), "you're busy"]], 400, true);
  R.say(sam, 'pers');
  await P.quick(sam, dayOf(MINE_DAY));
  const persTitle = sp.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: MINE.title }).first();
  await persTitle.waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'pers2');
  // Timing review (80.8 s): the ring sliced through "6:00 PM-9:00 PM"; the whole card is ringed and tapped.
  await P.quick(sam, persTitle.locator('xpath=ancestor::*[contains(@class,"cal-event-detail-card")][1]'));
  const ps = sp.locator('#oot-personal');
  await ps.locator('.ps-title').waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(await ps.locator('.ps-title').inputValue(), MINE.title);
  const bandBox = ps.locator('label.med-check', { hasText: 'Harbor Street Band' }).first();
  const save = ps.locator('.ps-save');
  await bandBox.scrollIntoViewIfNeeded();
  assert.equal(await bandBox.locator('input.ps-band').isChecked(), true, 'TRUTH: already shared with the band (the line says so)');
  assert.equal(await save.isDisabled(), true, 'nothing to save: Save stays dimmed');
  const shareHead = ps.locator('.ps-share-head'), shareLine = ps.locator('.ps-share-line');
  assert.equal(flat(await shareHead.innerText()), 'Let bandmates see you\u2019re busy', 'the heading the line names');
  assert.equal(flat(await shareLine.innerText()), 'Bandmates see only that you\u2019re busy and when, never what it is.');
  R.say(sam, 'pers3');
  await RR.along(sam, 'pers3', [[shareHead, "Let bandmates see you're busy"], [bandBox, 'Harbor Street Band']], 400, true);
  R.say(sam, 'psaved');
  // Timing review of the test take (Dec 27, for the next take): the Harbor Street Band box stays ringed through "start
  // that way", then the note under it.
  // Review Dec 28 (second, 1:34): unchecking does nothing until Save, so the line says so and Save is ringed.
  await RR.along(sam, 'psaved', [[bandBox, 'New personal'], [ps.locator('.ps-save'), 'tap Save']], 400, true);
  R.say(sam, 'psaved2');   // truth review (Dec 28): its own line, with the note it reads from ringed
  await RR.along(sam, 'psaved2', [[shareLine, 'Bandmates see']]);
  R.say(sam, 'psclose');
  await P.quick(sam, ps.locator('.ps-close'));
  await ps.waitFor({ state: 'detached', timeout: 10000 });
  R.say(sam, 'pdayclose');
  await P.quick(sam, sp.locator('#cal-drawer .cal-drawer-head button.oot-close'));
  await sp.waitForFunction(() => { const d = document.getElementById('cal-drawer'); return !d || getComputedStyle(d).display === 'none'; }, null, { timeout: 10000 });
  // The export (calsongs review, Dec 14): the Calendar ⋮ is opened and seen whole while one line says it once, nothing
  // listed or ringed (HARD RULE 1); Share band schedule tapped, its sheet shown, and the one-time-copy note rung while it's said.
  const more = sp.locator('#cal-viewbar .cal-more');
  await more.waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'native');
  await P.quick(sam, more);
  await sp.locator('#cal-action-sheet .songs-sheet-btn').first().waitFor({ state: 'visible', timeout: 10000 });
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  const share = sp.locator('#cal-action-sheet .songs-sheet-btn[data-k="share"]');
  R.say(sam, 'nshare');
  await P.tap(sam, share, 'Share band schedule', share.locator('.songs-sheet-btn-label'));
  const sheet = sp.locator('#oot-schedshare');
  await sheet.locator('.ss-chat').waitFor({ state: 'visible', timeout: 10000 });
  await dump(sp, '#oot-schedshare', 'schedshare');
  // Truth review of 7e430bd (request 480, must-fix 1): the lesson stopped before the result. Now: Full band schedule,
  // Download calendar file (the one for this phone), its green note, and what to do with the file.
  const full = sheet.locator('.ss-scope button[data-v="full"]');
  R.say(sam, 'full');
  await P.tap(sam, full, 'Full band schedule');
  await sp.waitForFunction(() => /Full band schedule/.test((document.getElementById('oot-schedshare') || {}).innerText || '') && document.querySelector('#oot-schedshare .ss-scope button[data-v="full"]').getAttribute('aria-pressed') === 'true', null, { timeout: 8000 });
  // Review Dec 28 (120.7 s): the result is shown and ringed: the list now holds every upcoming date (5 events became 3,
  // from Dec 15 on); then what it leaves out is ringed as it's said.
  if (RECORD) {
    const bs = await Promise.all([sheet.locator('.ss-sum'), sheet.locator('.ss-list')].map((x) => x.boundingBox()));
    const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y));
    await sp.evaluate((b) => window.__spot(b), { x: x0, y: y0, width: Math.max(...bs.map((b) => b.x + b.width)) - x0, height: Math.max(...bs.map((b) => b.y + b.height)) - y0 });
    R.commit(true);
    await sp.waitForTimeout(800);   // QUIET-PLAN, take 4: 3.25 s of quiet after "full" with 1 s here (limit 3.5, flag 3.2); take 5: 0.6 s left the ring up 0.58 s (W needs 0.7 s)
  }
  assert.match(flat(await sheet.locator('.ss-sum').innerText()), /^Full band schedule · Upcoming .* · 3 events$/);
  R.say(sam, 'fullnone');
  await RR.along(sam, 'fullnone', [[sheet.locator('.ss-not'), 'personal']]);
  const once = sheet.locator('.ss-ics-note');
  assert.equal(flat(await once.innerText()), 'Calendar files: one-time copy. Future changes won’t update automatically.');
  // Timing review polish (125.5 s): the one-time note is said while it's on the sheet, ringed from its line's start
  // (the sheet closes itself on Download).
  // Review Dec 28 (123.3 s): the glide half cut "Harbor Street Band" at the top; the note is already in view, so no glide.
  if (RECORD && !(await inViewNow(once))) await glide(sp, once, { margin: 24, ms: 700 });
  R.say(sam, 'onetime');
  await P.show(sam, once);
  await P.settle(sam);
  const dl = sheet.locator('.ss-icsdl');
  if (RECORD && !(await inViewNow(dl))) await glide(sp, dl, { margin: 24, ms: 700 });
  R.say(sam, 'dl');
  // The phone saves the file; the test browser takes it, and its name and events are checked against the drawings.
  const icsSeen = { name: null, events: null, rows: null };
  sp.on('download', async (d) => { icsSeen.name = d.suggestedFilename(); try { const f = await d.path(); const txt = require('node:fs').readFileSync(f, 'utf8'); icsSeen.events = (txt.match(/BEGIN:VEVENT/g) || []).length; icsSeen.rows = icsRows(txt); console.log('[TUT-CAL ics rows]', JSON.stringify(icsSeen.rows)); } catch (e) { icsSeen.events = -1; } });
  // The button's own words come before its small print ("Save it on this phone"); checked here, as the line says them.
  assert.equal(await dl.evaluate((b) => b.firstChild.textContent.trim()), 'Download calendar file');
  assert.ok(L.LINE.dl.text.includes('Download calendar file'));
  // Checks S and R (Dec 28): Download is a save the app answers with its note. It is filmed as it happens, not cut: the
  // sheet closes as the note comes up, so no old screen stays (a cut to the note left too little of it for its line,
  // TOAST-HELD). The note is the download's only result and sits over the tab bar (not ringed, check T); nothing else
  // on screen changes, so its line rings nothing. Both by stated exception.
  const dlRe = /^Calendar file downloaded\. Open it to add these \d+ events\.$/;
  R.noSaveCut('Download calendar file: filmed as it happens; the sheet closes as the note comes up, so no old screen stays');
  R.noResultRing('dlnote', 'the note is the download\'s only result, and it is over the tab bar (check T)');
  await toastTap(R, P, sam, dl, null, 'dlnote', dlRe);
  await sp.waitForFunction(() => !document.getElementById('oot-schedshare'), null, { timeout: 10000 });
  // The sheet closes itself on Download; nothing is left open over the Calendar.
  assert.equal(await sp.locator('[data-oot-returned]').count(), 0, 'no menu left open after Download');
  // Review Dec 28 (2:14): the film stopped at the download. What happens next on an Android phone, as proven on the
  // bandleader's Galaxy with Google Calendar (CAL-ICS-P1, Dec 28): an "Open with" sheet (Just once | Always), then
  // Google Calendar's list of the file's events with Add all. The test browser can't show another app, so these are
  // two plain ILLUSTRATIONS (labelled so on the badge), drawn over Sam's phone with the lesson band's own fictional
  // dates; no real phone's screenshot, no other app's look copied. Footage only (page.evaluate, named).
  const ill = sp.locator('#pc-ill');
  // Truth and timing reviews of 1290c3be (Dec 29, 2:24-2:34): nobody was told where the file is if it doesn't open by
  // itself, and "On an iPhone…" played over a plain month once the note had faded. Where to look (dlwhere) and the
  // iPhone line are said over the download's note, ringed until the words end; then straight to the Android drawing.
  // The note lasts about 5 s, less than the three lines: take 5 was re-cut with its ringed-note frame held (a still,
  // lf-keep4), and a new take needs the same hold in its cut. Here the note must still be up as each line starts.
  const dlNote = sp.locator('#app-toast');
  for (const id of ['dlwhere', 'andr6']) {
    R.say(sam, id);
    if (RECORD) { assert.ok(await dlNote.isVisible().catch(() => false), `${id}: the download's note is still up (else hold its ringed frame in the cut)`); await R.spot(sam, dlNote); }
    if (id === 'dlwhere') await R.until(1, 0);
  }
  await R.until(1, 0); if (RECORD) await R.unspot(sam);
  // Review Dec 28 (2:14) and the coordinator's correction (Dec 29: exactly five Android drawings, no iPhone drawing):
  // what an Android phone shows next can't be filmed in a test browser, so five plain ILLUSTRATIONS follow, labelled so
  // on the badge, drawn over Sam's phone. Footage only (page.evaluate, named).
  R.seg.badge(g, sam, 'ILLUSTRATION · an Android phone');
  // Each drawing change, on the footage's clock (the short trial and take 5 are stepped through frame by frame there).
  const illAt = async (step, rows) => { const t = R.at(sam); await illustration(sp, step, rows); console.log(`# [TUT-CAL drawing] ${step} raw ${t.toFixed(2)}-${R.at(sam).toFixed(2)} s`); };
  for (let i = 0; i < 50 && !icsSeen.rows; i++) await sp.waitForTimeout(100);
  assert.equal((icsSeen.rows || []).length, 3, 'the drawings list the downloaded file\'s own 3 events');
  await illAt('dl', icsSeen.rows);
  await P.hold(sam, 400);
  R.say(sam, 'andr2b');
  await RR.along(sam, 'andr2b', [[ill.locator('.pi-dl'), 'File downloaded'], [ill.locator('.pi-open'), 'Open']]);
  await illAt('open', icsSeen.rows);
  await P.hold(sam, 400);
  R.say(sam, 'andr1');
  // Take 3 (A and H again, 0.4 s, frames at raw 235.4-236.6 s): the ring around Just once's padded box (16 px each side)
  // reached into Always's padded box beside it. Just once's own words are ringed now; the layout is unchanged.
  // Takes 1-2 of Dec 29 (A and H on "Always", 0.3-0.4 s): the ring slid from the Google Calendar row to Just once and its
  // edge swept across Always beside it. The ring is cleared after the row and comes up fresh on Just once.
  const onceFresh = async () => { await R.unspot(sam); await sp.waitForTimeout(120); await R.spot(sam, ill.locator('.pi-once')); };
  await RR.along(sam, 'andr1', [[ill.locator('.pi-sheet'), 'Open with'], [ill.locator('.pi-app').first(), 'Google Calendar'], [onceFresh, 'Just once']]);
  // Short trial (coordinator, Dec 29): OOT_TUT_TRIAL_UNTIL=andr1 stops after the Open with drawing and keeps Sam's footage.
  if (process.env.OOT_TUT_TRIAL_UNTIL === 'andr1') {
    await R.until(1, 0); await sp.waitForTimeout(1500);
    const v = sp.video(); await sp.context().close(); const f = v ? await v.path() : null;
    const keep = process.env.OOT_TUT_TRIAL_KEEP;
    if (f && keep) { (await import('node:fs')).copyFileSync(f, keep); }
    console.log('# TRIAL stopped after "andr1": nothing is cut or installed; footage', keep || f); return;
  }
  await illAt('list', icsSeen.rows);
  await P.hold(sam, 400);
  R.say(sam, 'andr3');
  await RR.along(sam, 'andr3', [[ill.locator('.pi-list'), 'every gig'], [ill.locator('.pi-addall'), 'Add all']]);
  await illAt('which', icsSeen.rows);
  await P.hold(sam, 400);
  R.say(sam, 'andr4');
  await RR.along(sam, 'andr4', [[ill.locator('.pi-which'), 'where to put'], [ill.locator('.pi-cal'), 'pick a calendar']]);
  await illAt('added', icsSeen.rows);
  await P.hold(sam, 400);
  R.say(sam, 'andr5');
  await RR.along(sam, 'andr5', [[ill.locator('.pi-list'), "band's dates"]]);
  await P.settle(sam);
  assert.equal(icsSeen.name, ILL_FILE, 'the drawings name the file the app downloads');
  assert.equal(icsSeen.events, 3, 'the downloaded file holds the 3 events the drawings list');
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-CAL taps]', JSON.stringify(P.taps()));
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phone closes
  const vs = RECORD ? await sp.video().path() : null;
  await sam.ctx.close();
  if (RECORD) keepCut(L, { sam: vs }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-CAL cut]', JSON.stringify(cut2(L, { sam: vs }, R.cues, R.segs, R.zooms)));
});
