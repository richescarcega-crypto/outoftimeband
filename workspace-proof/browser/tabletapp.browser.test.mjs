// THE TABLET LAYOUT (TABLET-APP; the bandleader's "Build it", request 539): the size rule on a real page, the shared frame,
// and Setlists and Chat with a list beside what is open in it.
//
//   TA1 The frame at seven tablet sizes, dark and light, for a bandleader and a musician: tabs down the left sideways and
//       along the bottom upright, all on screen and 44 px or more; no sideways scroll; the 96 px header; notes and the
//       "Back to" chip clear of the tabs; menus and the song picker inside the screen; every button of the two new pages
//       44 px or more to tap, and none covered by another.
//   TA2 Turning, the keyboard and split screen: the open setlist, the song at the top, the open conversation and the words
//       typed in it all stay; the keyboard never turns the layout; a narrow window gets the phone's layout and back.
//   TA3 Setlists: the next gig's is open without a tap; another opens with one; adding a song and an unsaved order from the
//       page beside the list (leaving asks first); the order saved is the order a bandmate's phone shows; unpublished changes say so.
//   TA4 Chat: opening the tab shows the band's conversation; another opens beside the list; each keeps its own unsent words;
//       an alert opens its own conversation and marks only that one read.
//   TA5 The device's Back, and links from other tabs and chat that open a setlist, land in the two columns.
//   TA6 A brand-new band started on a tablet: nothing in it, then its first setlist; and one, forty and very long names.
//   TA7 No signal: both tabs still open and move between setlists and conversations.
//   TA9 Calendar at every size, dark and light, for a bandleader and a musician: the month, the next day with something on open
//       beside it without a tap, nothing cut, covered or too small to tap; crowded days, long names and a six-week month.
//   TA10 Calendar, a leader's day: an empty day offers what to add and adds it to that day; Edit gig comes back to its day, moved
//       to its new date; Back; the other month and back to this one; Agenda opens its days beside the list.
//   TA11 A gig change: the bandmate's screen says so beside the month, counts as opened only once looked at, Got it there, and the
//       leader sees each step; "Open the gig" in Needs my attention opens its day, not a window over it.
//   TA13 Help's "Show me" walkthroughs on a tablet: Band chat, Book a gig (an empty day, then one with something on it) and Gig in
//       your phone's calendar, each to its end, though the day and the conversation are already open. Find anything's gig menu too.
//   TA12 Calendar turned into a phone's window and back; no signal; a new band's, and its first gig as a sub sees it.
//   TA14 Home at every size, dark and light: the logo whole, then a gig offer to answer, then the next rehearsal and gig, all on
//       screen beside the photo (above it, upright); a photo framed very wide shows whole; Next gig opens; a new band's Home, with
//       "New here?" in the column on a tablet and on the photo in a phone's window; and an announcement over it all.
//   TA15 Rehearsal proposals dims the whole screen, the tabs too; a tap outside closes it and stays on the Calendar.
//   TA16-TA17 Songs: a song open beside the list; unsaved changes asked about or kept; the same page over a setlist; add, delete.
//   TA18 Mates: Contacts, or the bandmate tapped, beside the roster at every size; a contact opens in it, is found, added and seen
//       by a bandmate; a narrow window and back; a sub, who has no Contacts, has the first bandmate open (in TA12).
//   TA19 Pay: the Pay log on the page and a payout open beside it at every size, for a bandleader and a musician; a payout split,
//       paid and removed there, as the bandmate's own screen sees it; a report; a narrow window and back; Find anything.
//   TA31-TA32 Words typed before a turn or a wider window are kept; no words under a button (faults() looks for it everywhere now).
//       (Shortcuts: letters made larger on two buttons only; go() called once in TA29, as a link to another tab does.)
//   TA30 Pay: the log is closed until its heading is tapped, again after another tab; one just logged, a report from Home and Find
//       anything open it at the payout; what is owed shows above it. (Shortcut: rPay() is called once to have it drawn again.)
//   TA20 Windows over a tab: a song from a setlist, a new song, New gig, Edit gig and a contact, whole at every size and with the
//       keyboard up; a gig booked that way reaches a bandmate.
//   TA21 Help: the lessons beside the topics, one playing with the topic's others, search, Back, a narrow window, another tab.
//   TA22 The screens before a band is open: welcome, sign in, a new account, Create my band.
//   TA23 News arriving while another tab or a window is in front: a song, a gig, a setlist, a contact and a message never draw over
//       it, take the keyboard or lose what was typed; each tab shows the news on coming back. (Pay's is in TA19.)
//   TA8 A second band: unsent words stay with their conversation; nothing of the other band is left open.
//
// SIMULATED, NOT REAL TABLETS: Chromium in tablet-sized windows. Safari on a real iPad and a real Android tablet still need a look.
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - TA1-TA5, TA7 and TA8 use a seeded band history (fictional people); accounts are made in the emulator; the clock is set.
//     TA6's band is started and filled through the screens, except its forty-song and long-name setlists, put on that page only
//     (page.evaluate; never saved);
//   - turning is a resize; the keyboard and split screen are the browser's window made smaller than the device's screen
//     (Emulation.setDeviceMetricsOverride), which is what a tablet does; no real keyboard is drawn;
//   - no signal is the browser context set offline; the alert is the app's own banner for a message a bandmate sent;
//   - TA23 asks for the open song's page again directly, as a lyrics import does when it finishes, and waits by reading page data;
//   - boxes and what is under a point are measured with read-only page.evaluate; light is the app's own body class.
// Pictures: OOT_TABLETAPP_OUT=<dir>.
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, openInvite, editorReady } from './journeys.mjs';
import { lessonBand, CLOCK } from './lesson-band.mjs';
import { clockScript } from './tutorial-kit.mjs';
import { openShowMe, guideSteps, guideEnded } from './guide-walk.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = process.env.OOT_TABLETAPP_OUT || '';
const SIZES = [[1194, 834], [834, 1194], [1024, 768], [1194, 700], [1280, 800], [800, 1280], [1366, 1024]];
const TABS = ['home', 'cal', 'songs', 'sets', 'chat', 'band', 'pay'];
let testEnv, server, browser, pat, jo;
const joSaid = [];   // the bandmate's console, for a failure to say what happened
const J = journeys(() => server);
const opts = (w, h) => ({ viewport: { width: w, height: h }, hasTouch: true, isMobile: false, timezoneId: 'America/Chicago', locale: 'en-US' });
const INIT = clockScript(CLOCK);

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const a = await J.phone('pat', [], INIT, opts(1194, 834)), b = await J.phone('jo', [], INIT, opts(1194, 834));
  await lessonBand(J, testEnv, { pat: a, jo: b }, { trio: false });
  pat = a.page; jo = b.page;
  jo.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') joSaid.push(m.text().slice(0, 300)); }); jo.on('pageerror', (e) => joSaid.push('page error: ' + String(e).slice(0, 300)));
});
// Each test starts from a clean screen, so one that stopped half way can't hide the rest: a window it left open goes with a fresh start of the app.
const ready = (p) => p.waitForFunction(() => window.events && events.length && window.library && library.length && !document.getElementById('oot-splash') && document.getElementById('tb-cal').getClientRects().length, null, { timeout: 30000 });
beforeEach(async () => {
  for (const p of [pat, jo]) {
    const left = await p.evaluate(() => [...document.querySelectorAll('.ov.on, .oot-sheet-ov, .oot-action-backdrop, #app-confirm, #oot-help, #oot-find, #oot-stage')].filter((e) => !e.closest('#song-pane, #pay-pane') && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map((e) => e.id || e.className));
    if (left.length) { console.log('# left open by the test before, started afresh: ' + left.join(', ')); await p.reload(); await ready(p); await pause(p, 1500); await J.closeOverlays(p).catch(() => {}); pageErrors.splice(0); }
    if (p.__cdp || await p.evaluate(() => innerWidth !== 1194 || innerHeight !== 834)) await size(p, 1194, 834);
    await light(p, false);
  }
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

const pause = (p, ms = 350) => p.waitForTimeout(ms);
/** The window at w x h, and really so: windowOn's own override would otherwise stay and every later size be the same one. */
const size = async (p, w, h) => {
  if (p.__cdp) { await p.__cdp.send('Emulation.clearDeviceMetricsOverride'); await p.__cdp.detach(); p.__cdp = null; await p.setViewportSize({ width: w, height: h - 2 }); }
  await p.setViewportSize({ width: w, height: h }); await pause(p);
  assert.deepEqual(await p.evaluate(() => [innerWidth, innerHeight, screen.width, screen.height]), [w, h, w, h], 'the window is the size the test says');
};
const tab = async (p, t) => { await p.click('#tb-' + t); await pause(p, 250); };
const light = async (p, on) => { await p.evaluate((l) => document.body.classList.toggle('light', l), on); await pause(p, 120); };
const classes = (p) => p.evaluate(() => { const c = document.documentElement.classList; return { on: c.contains('oot-tablet'), side: c.contains('oot-side') }; });
const text = (p, sel) => p.locator(sel).first().innerText();
const openName = (p) => text(p, '#sl-pane .sl-name');
/** Playwright's own screenshot puts the window back to its full size, so with windowOn's window the picture is asked for directly. */
const shot = async (p, name) => {
  if (!OUT) return;
  if (p.__cdp) fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from((await p.__cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  else await p.screenshot({ path: path.join(OUT, name + '.png') });
};
/** The window smaller than the device's screen, as with a keyboard or split screen. */
async function windowOn(p, w, h, sw, sh) {
  const c = p.__cdp || (p.__cdp = await p.context().newCDPSession(p));
  await c.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, screenWidth: sw, screenHeight: sh, deviceScaleFactor: 1, mobile: false });
  await pause(p, 450);
}
/** What is in the way of a finger (read-only): small targets, targets covered by something else, anything past the screen's edge. */
const faults = (p, scope, skip = '') => p.evaluate(([q, sk]) => {
  const bad = [], vw = innerWidth, vh = innerHeight;
  if (Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) > vw + 1) bad.push('the page scrolls sideways');
  for (const root of document.querySelectorAll(q)) for (const e of root.querySelectorAll('button, textarea, input, .slc, .chat-thread-row, .setlist-expanded-song')) {
    if (sk && e.matches(sk)) continue;
    const c = getComputedStyle(e), r = e.getBoundingClientRect(); if (!r.width || c.visibility === 'hidden' || c.pointerEvents === 'none') continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2, name = (e.id || e.className || e.tagName) + ' "' + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 24) + '"';
    if (r.left < -1 || r.right > vw + 1) { bad.push(name + ' runs off the side'); continue; }
    if (y < 0 || y > vh) continue;
    let top = document.elementFromPoint(x, y), s = e.parentElement, cut = false;   // scrolled out of its own list: not on screen
    for (; s && s !== document.body; s = s.parentElement) { const b = s.getBoundingClientRect(); if (getComputedStyle(s).overflowY !== 'visible' && (y < b.top || y > b.bottom)) cut = true; }
    if (cut) continue;
    if (c.position === 'static') for (const z of ['::before', '::after']) { const a = getComputedStyle(e, z); if (a.content !== 'none' && a.position === 'absolute' && a.pointerEvents !== 'none' && (parseFloat(a.width) > r.width + 12 || parseFloat(a.height) > r.height + 12)) bad.push(name + ' takes taps meant for what is beside it: ' + a.width + ' x ' + a.height); }
    if (Math.min(r.width, r.height) < 43.5) { const a = getComputedStyle(e, '::after'), b = getComputedStyle(e, '::before'); if (![a, b].some((z) => z.content !== 'none' && z.position === 'absolute' && parseFloat(z.height) >= 43.5 && parseFloat(z.width) >= 43.5)) bad.push(name + ' is ' + Math.round(r.width) + ' x ' + Math.round(r.height)); }
    const under = (q) => q && q !== e && !e.contains(q) && !q.contains(e);
    if (under(top) && top.closest('.oot-save-changes, .oot-editor-actions')) {   // behind the Save bar at the foot while the form scrolls: a fault only if scrolling doesn't bring it clear
      let f = e.parentElement; while (f && f !== document.body && !(f.scrollHeight > f.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(f).overflowY))) f = f.parentElement;
      if (f && f !== document.body && f.contains(top)) { const was = f.scrollTop; e.scrollIntoView({ block: 'center' }); const n = e.getBoundingClientRect(); top = document.elementFromPoint(n.left + n.width / 2, n.top + n.height / 2); f.scrollTop = was; }
      if (under(top)) bad.push(name + ' is under ' + (top.id || top.className || top.tagName) + ' of ' + ((top.closest('[id]') || {}).id || 'the page'));
    }
  }
  // Words with a button painted over them: take the button away and the words are what shows there. A panel or a bar in front of a list isn't
  // that (its own ground shows there), nor is the empty part of a tap area, nor words that scrolling brings clear.
  const paints = (z, x, y) => { const c = getComputedStyle(z), a = /rgba\([^)]*, ([\d.]+)\)/.exec(c.backgroundColor); if (c.visibility === 'hidden') return false;
    if (/^(IMG|svg|VIDEO|CANVAS|INPUT|TEXTAREA|SELECT)$/.test(z.tagName) || z.ownerSVGElement || c.backgroundImage !== 'none' || (c.backgroundColor !== 'transparent' && (!a || +a[1] > 0.02))) return true;
    return [...z.childNodes].some((n) => { if (n.nodeType !== 3 || !n.data.trim()) return false; const g = document.createRange(); g.selectNodeContents(n); return [...g.getClientRects()].some((b) => x > b.left && x < b.right && y > b.top && y < b.bottom); }); };
  const over = (n, e) => { const g = document.createRange(); g.selectNodeContents(n);
    for (const r of g.getClientRects()) for (const x of [r.left + 2, r.left + r.width / 2, r.right - 2]) {
      const y = r.top + r.height / 2; if (r.width < 4 || r.height < 4 || x < 0 || x > vw || y < 0 || y > vh) continue;
      let cut = false; for (let s = e; s && s !== document.body; s = s.parentElement) { const b = s.getBoundingClientRect(), c = getComputedStyle(s); if ((c.overflowY !== 'visible' && (y < b.top || y > b.bottom)) || (c.overflowX !== 'visible' && (x < b.left || x > b.right))) cut = true; }
      if (cut) continue; const all = document.elementsFromPoint(x, y), t = all.find((z) => z === e || paints(z, x, y)), k = t && t.closest('button, [role="button"], a'); if (!k || k.contains(e) || e.contains(k)) continue;
      const next = all.find((z) => !k.contains(z) && (z === e || paints(z, x, y))); if (next && next.contains(e)) return k; }
    return null; };
  for (const root of document.querySelectorAll(q)) { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) {
    const e = n.parentElement; if (!n.data.trim() || !e || /^(SCRIPT|STYLE|OPTION)$/.test(e.tagName) || getComputedStyle(e).visibility === 'hidden' || !e.checkVisibility()) continue;   // folded away in a closed fold-out: not on screen
    let k = over(n, e); if (!k) continue;
    let f = e.parentElement; while (f && f !== document.body && !(f.scrollHeight > f.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(f).overflowY))) f = f.parentElement;
    if (f && f !== document.body) { const was = f.scrollTop; e.scrollIntoView({ block: 'center' }); k = over(n, e); f.scrollTop = was; }
    if (k) bad.push('"' + n.data.trim().slice(0, 30) + '" is under the button "' + (k.getAttribute('aria-label') || k.textContent).trim().slice(0, 24) + '"');
  } }
  return bad;
}, [scope, skip]);

/** Header lines cut off or pushed out of the 96 px header (read-only), as drawn and with letters a fifth larger (put on the page, then taken off). */
const headerCuts = (p, t) => p.evaluate((t) => {
  const lines = Array.from(document.querySelectorAll('#sc-' + t + ' :is(.oot-hero-title,.oot-hero-sub,.oot-hero-count,#songs-hero-title,#songs-hero-sub,#songs-hero-count)')).filter((e) => e.getClientRects().length), bad = [];
  for (const k of [1, 1.2]) {
    if (k > 1) lines.forEach((e) => e.style.setProperty('font-size', parseFloat(getComputedStyle(e).fontSize) * k + 'px', 'important'));
    for (const e of lines) {
      const r = e.getBoundingClientRect(), h = e.closest('.oot-hero-tab, #songs-hero').getBoundingClientRect();
      if (e.scrollHeight > e.clientHeight || r.top < h.top || r.bottom > h.bottom) bad.push('"' + e.textContent.trim() + '" at ' + k + ': ' + e.scrollHeight + ' px of letters in ' + e.clientHeight);
    }
    if (k > 1) lines.forEach((e) => e.style.removeProperty('font-size'));
  }
  return bad;
}, t);
/** The chat list's small print against its row's colour, at its worst (read-only): the lowest contrast there is. */
const faint = (p) => p.evaluate(() => {
  const nums = (s) => (s.match(/[\d.]+/g) || []).map(Number), lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  let least = 99;
  for (const row of document.querySelectorAll('#chat-threads .chat-thread-row')) {
    const c = getComputedStyle(row), plain = nums(c.backgroundColor), grounds = plain[3] === 0 ? c.backgroundImage.match(/rgba?\([^)]+\)/g).map(nums) : [plain];
    for (const e of row.querySelectorAll('.chat-thread-time, .chat-thread-open > div:last-child')) for (const g of grounds) { const a = lum(nums(getComputedStyle(e).color)), b = lum(g); least = Math.min(least, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)); }
  }
  return Math.round(least * 100) / 100;
});
const atNewest = (p) => p.evaluate(() => { const m = document.getElementById('cmsgs'); return Math.round(m.scrollHeight - m.scrollTop - m.clientHeight); });

test('TA1 the frame and both pages at every tablet size, dark and light, for a bandleader and a musician', { timeout: 600000 }, async () => {
  for (const [who, p] of [['bandleader', pat], ['musician', jo]]) {
    for (const [w, h] of SIZES) {
      await size(p, w, h);
      const at = who + ' ' + w + ' x ' + h, side = w > h;
      assert.deepEqual(await classes(p), { on: true, side }, at);
      for (const l of [false, true]) {
        await light(p, l);
        const where = at + (l ? ' light' : ' dark');
        for (const t of TABS) {
          if (l && t !== 'sets' && t !== 'chat') continue;
          await tab(p, t);
          const f = await p.evaluate((t) => {
            const r = (e) => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
            const vis = (e) => e && e.getClientRects().length;
            const hero = Array.from(document.querySelectorAll('#sc-' + t + ' .oot-hero-tab, #songs-hero')).find((e) => vis(e) && e.closest('.sc.on'));
            return { bar: r(document.getElementById('tabs')), tabs: Array.from(document.querySelectorAll('#tabs .tb')).filter(vis).map(r), page: r(document.getElementById('cnt')), hero: hero ? r(hero) : null,
              wide: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) };
          }, t);
          assert.ok(f.wide <= w + 1, where + ' ' + t + ': no sideways scroll');
          if (side) assert.deepEqual([f.bar.l, f.bar.w, f.bar.b, f.page.l, f.page.r], [0, 88, h, 88, w], where + ' ' + t + ': tabs down the left, the page beside them');
          else assert.deepEqual([f.bar.l, f.bar.h, f.bar.b, f.page.b, f.page.r], [0, 64, h, h - 64, w], where + ' ' + t + ': tabs along the bottom, the page above them');
          for (const b of f.tabs) assert.ok(b.h >= 44 && b.w >= 44 && b.b <= h + 1 && b.r <= w + 1, where + ': every tab is on screen and big enough ' + JSON.stringify(b));
          if (t !== 'home') { assert.equal(f.hero && f.hero.h, 96, where + ' ' + t + ': the short header'); assert.deepEqual(await headerCuts(p, t), [], where + ' ' + t + ': every line of the header is whole, also in larger text'); }
        }
        for (const t of ['sets', 'chat']) {
          await tab(p, t); await pause(p, 300);
          assert.deepEqual(await faults(p, '#sc-' + t), [], where + ' ' + t);
          const two = await p.evaluate((t) => {
            const a = document.getElementById(t === 'sets' ? 'si' : 'chat-list-screen').getBoundingClientRect(), b = document.getElementById(t === 'sets' ? 'sl-pane' : 'chat-thread-screen').getBoundingClientRect();
            return { gap: Math.round(b.left - a.right), open: document.querySelectorAll(t === 'sets' ? '#sll .sl-sel' : '#chat-threads .is-open').length, words: Math.round(b.width) };
          }, t);
          assert.equal(two.gap, 10, where + ' ' + t + ': the list, a gap, the page'); assert.equal(two.open, 1, where + ' ' + t + ': one is marked open in the list'); assert.ok(two.words > (t === 'chat' && h > w ? 340 : two.gap + 400), where + ' ' + t + ' ' + two.words);
          await shot(p, who + '-' + t + '-' + w + 'x' + h + (l ? '-light' : ''));
        }
      }
      for (const l of [false, true]) { await light(p, l); await tab(p, 'chat'); const c = await faint(p); assert.ok(c >= 4.5, at + (l ? ' light' : ' dark') + ': the chat list can be read, contrast ' + c); }
      await light(p, false);
      // The note over the page, clear of the tabs.
      await tab(p, 'sets'); await p.evaluate(() => toast('Saved to the setlist', { tone: 'success' })); await pause(p, 300);
      const n = await p.evaluate(() => { const a = document.getElementById('app-toast').getBoundingClientRect(), b = document.getElementById('cnt').getBoundingClientRect(); return { mid: Math.abs((a.left + a.right) / 2 - (b.left + b.right) / 2), under: Math.round(b.bottom - a.bottom) }; });
      assert.ok(n.mid < 2 && n.under >= 0 && n.under < 40, at + ': the note is in the middle of the page, above any tabs ' + JSON.stringify(n));
      // Over an open window it is a line at the top, never stretched down the screen.
      await tab(p, 'chat'); await p.click('#chat-menu-btn'); await pause(p, 300); await p.evaluate(() => toast('Saved to the setlist', { tone: 'success' })); await pause(p, 400);
      const o = await p.evaluate(() => { const a = document.getElementById('app-toast').getBoundingClientRect(); return { h: Math.round(a.height), top: Math.round(a.top), mid: Math.abs((a.left + a.right) / 2 - innerWidth / 2) }; });
      assert.ok(o.h < 90 && o.top < 60 && o.mid < 2, at + ': the note over a window ' + JSON.stringify(o)); await p.click('.songs-sheet-x'); await pause(p, 300);
      await p.evaluate(() => { document.getElementById('app-toast').style.display = 'none'; });
    }
  }
  await size(pat, 1194, 834); await size(jo, 1194, 834);
});

test('TA2 turning, the keyboard and split screen keep what is open, where it is and what is typed', { timeout: 180000 }, async () => {
  const p = pat;
  await size(p, 1194, 700); await tab(p, 'sets');
  await p.click('#sll .slc:has-text("NYE Countdown Set")'); await pause(p);
  // Scrolled to the end, turned and turned back; then a narrow split-screen window (the phone's layout) and back.
  const song = () => p.evaluate(() => { const box = document.querySelector('.setlist-expanded-panel'), t = box.getBoundingClientRect().top; const r = Array.from(box.querySelectorAll('[data-keep]')).find((x) => x.getBoundingClientRect().bottom > t + 1); return r && r.getAttribute('data-title'); });
  await p.evaluate(() => { document.querySelector('.setlist-expanded-panel').scrollTop = 150; }); await pause(p);
  const first = await song();
  await windowOn(p, 507, 700, 1194, 834);
  assert.deepEqual(await classes(p), { on: false, side: false }, 'split screen, narrow: the phone layout');
  assert.match(await text(p, '#sll .sl-open .sl-name'), /NYE Countdown Set/, 'the same setlist, as a phone shows it');
  assert.equal(await p.locator('#sl-pane').count(), 0);
  const phoneSong = await song();
  assert.ok(phoneSong, 'and its songs');
  await windowOn(p, 1194, 700, 1194, 834);
  assert.deepEqual(await classes(p), { on: true, side: true });
  assert.match(await openName(p), /NYE Countdown Set/);
  assert.ok(first && phoneSong === first, 'the song at the top stayed: ' + first + ' / ' + phoneSong);
  await size(p, 834, 1194); assert.match(await openName(p), /NYE Countdown Set/, 'turned upright');
  await size(p, 1194, 834);

  // The keyboard comes up in the band's chat: its newest message is still in view.
  await tab(p, 'chat'); await p.click('#chat-threads .chat-band-row .chat-thread-open'); await pause(p); await p.click('#cin');
  await windowOn(p, 1194, 400, 1194, 834);
  assert.ok(await p.evaluate(() => { const m = document.getElementById('cmsgs').getBoundingClientRect(), l = Array.from(document.querySelectorAll('#cmsgs .chat-line')).pop().getBoundingClientRect(); return l.bottom <= m.bottom + 1 && l.bottom > m.top; }), 'the newest message is in view over the keyboard');
  await windowOn(p, 1194, 834, 1194, 834); await p.evaluate(() => document.activeElement.blur());
  // A conversation with words typed and not sent.
  await tab(p, 'chat'); await p.click('#chat-threads .chat-member-row:has-text("Dana Reyes") .chat-thread-open'); await pause(p);
  await p.click('#cin'); await p.keyboard.type('Can you bring the');
  for (const [w, h, sw, sh, side, what] of [[1194, 360, 1194, 834, true, 'the keyboard, sideways'], [834, 640, 834, 1194, false, 'the keyboard, upright'], [1194, 360, 834, 1194, true, 'an iPad reports its screen upright']]) {
    await windowOn(p, w, h, sw, sh);
    assert.deepEqual(await classes(p), { on: true, side }, what);
    const k = await p.evaluate(() => { const c = document.getElementById('cin'), r = c.getBoundingClientRect(), m = document.getElementById('cmsgs'); return { focus: document.activeElement === c, inside: r.bottom <= innerHeight && r.top >= 0, words: c.value, talk: m.clientHeight, sheet: document.getElementById('oot-css-sideways').media, kb: document.body.classList.contains('oot-kb'), tabs: Math.round(document.getElementById('tabs').getBoundingClientRect().width), page: Math.round(document.getElementById('cnt').getBoundingClientRect().left) }; });
    assert.deepEqual([k.focus, k.inside, k.words], [true, true, 'Can you bring the'], what + ': still typing, and the box is on screen');
    assert.deepEqual([k.kb, k.tabs, k.page], side ? [true, 88, 88] : [true, 0, 0], what + ': the tabs stay down the side; along the bottom they step aside, as on a phone');
    assert.ok(k.talk >= 60, what + ': some of the conversation is still in view (' + k.talk + ')'); assert.equal(k.sheet, 'not all', 'the styles for a phone held sideways stay out of it');
    await shot(p, 'keyboard-' + w + 'x' + h);
  }
  await windowOn(p, 507, 834, 1194, 834);
  assert.deepEqual(await classes(p), { on: false, side: false });
  assert.equal(await p.locator('#chat-list-screen').isVisible(), false, 'narrow: the conversation, as a phone shows it');
  assert.equal(await text(p, '#thread-name'), 'Dana Reyes'); assert.equal(await p.inputValue('#cin'), 'Can you bring the');
  await windowOn(p, 1194, 834, 1194, 834);
  assert.equal(await p.locator('#chat-list-screen').isVisible(), true); assert.equal(await p.inputValue('#cin'), 'Can you bring the');
  await p.fill('#cin', ''); await p.evaluate(() => document.activeElement.blur());
  // Nothing opened by hand: a window made narrow shows the list, as a phone's Chat tab does.
  await tab(p, 'home'); await tab(p, 'chat'); await pause(p, 1200);
  await windowOn(p, 507, 834, 1194, 834);
  assert.equal(await p.locator('#chat-list-screen').isVisible(), true); assert.equal(await p.locator('#chat-thread-screen').isVisible(), false);
  await windowOn(p, 1194, 834, 1194, 834);
  assert.equal(await p.locator('#chat-thread-screen').isVisible(), true);
});

test('TA3 Setlists: open, change, leave with an unsaved order, save, and what a bandmate sees', { timeout: 240000 }, async () => {
  const p = pat;
  await p.reload(); await p.waitForFunction(() => !document.getElementById('oot-splash') && typeof sets !== 'undefined' && sets.length > 0, null, { timeout: 30000 }); await pause(p, 600);
  await tab(p, 'sets');
  assert.match(await openName(p), /Pier Street Set/, 'the next gig\'s setlist is open without a tap');
  assert.equal(await p.evaluate(() => window._expandedSetlistId || ''), '', 'and isn\'t taken for one the person opened');
  assert.equal(await p.locator('#sll .slc').first().getAttribute('aria-current'), 'true');
  await p.click('#sll .slc:has-text("NYE Countdown Set")'); await pause(p);
  assert.match(await openName(p), /NYE Countdown Set/);
  await p.click('#sll .slc:has-text("NYE Countdown Set")'); await pause(p);
  assert.match(await openName(p), /NYE Countdown Set/, 'a second tap on it doesn\'t close it');

  // Add a song from the last row, where the songs run out.
  await p.click('#sl-pane .sl-add-song'); await p.waitForSelector('#song-picker', { state: 'visible' });
  await p.fill('#picker-search', 'Harbor Lights'); await p.click('#picker-list > div:has-text("Harbor Lights")');
  await p.click('#song-picker > button.sb'); await p.waitForSelector('#song-picker', { state: 'hidden' });
  await p.waitForFunction(() => /11 songs/.test((document.querySelector('#sl-pane .sl-time') || {}).textContent || ''), null, { timeout: 10000 });
  assert.match(await text(p, '#sll .sl-sel'), /11 songs/, 'the card beside it says so too');
  assert.match(await text(p, '#sl-pane .setlist-expanded-song >> nth=10'), /Harbor Lights/);

  // Reorder: the editor takes the page's place, the list stays; leaving with an unsaved order asks.
  await p.click('#sl-pane .setlist-expanded-kebab'); await p.click('.songs-sheet-btn:has-text("Reorder songs")'); await p.waitForSelector('#ssl .sr'); await pause(p, 500);
  assert.equal(await p.locator('#sll .slc').first().isVisible(), true, 'the list is still beside it');
  assert.deepEqual(await faults(p, '#sc-sets'), [], 'the editor');
  await shot(p, 'editor');
  const titles = () => p.evaluate(() => Array.from(document.querySelectorAll('#ssl .sr[data-song-id]:not(.sr-break)')).map((r) => r.querySelector('.song-art-tap').getAttribute('data-art-title')));
  const before2 = await titles();
  const grip = await p.locator('#ssl .sr .grip').first().boundingBox(), third = await p.locator('#ssl .sr').nth(2).boundingBox();
  await p.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2); await p.mouse.down(); await pause(p, 450);
  for (let i = 1; i <= 8; i++) { await p.mouse.move(grip.x + grip.width / 2, grip.y + (third.y + third.height - 4 - grip.y) * i / 8); await pause(p, 40); }
  await p.mouse.up(); await pause(p, 500);
  const dragged = await titles();
  // Turned in the middle of it, and a narrow split-screen window: the unsaved order stays, and is still unsaved.
  for (const [w, h] of [[834, 1194], [507, 834], [1194, 834]]) { await size(p, w, h); assert.deepEqual(await titles(), dragged, 'the new order after ' + w + ' x ' + h); assert.equal(await p.locator('#sl-save-order-icon').isVisible(), true); }
  assert.notDeepEqual(dragged, before2, 'the song moved'); assert.equal(dragged.length, 11);
  await p.click('#sll .slc:has-text("Pier Street Set")'); await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await text(p, '#app-confirm'), /Discard the new order/);
  await p.click('#app-confirm-cancel'); await pause(p);
  assert.deepEqual(await titles(), dragged, 'kept: still in the editor, the new order still there');
  await p.goBack(); await p.waitForSelector('#app-confirm', { state: 'visible' }); await p.click('#app-confirm-cancel'); await pause(p);
  assert.deepEqual(await titles(), dragged, 'the device\'s Back asks too, and keeps it');
  await p.click('#sl-save-order-icon'); await p.waitForSelector('#sl-pane .setlist-expanded-song', { timeout: 15000 }); await pause(p, 600);
  assert.match(await openName(p), /NYE Countdown Set/, 'back on the same setlist');
  const now = await p.evaluate(() => Array.from(document.querySelectorAll('#sl-pane .setlist-expanded-song')).map((r) => r.getAttribute('data-title')));
  assert.deepEqual(now, dragged);

  // The bandmate, on a tablet, then with the window a phone's size: the same songs in the same order.
  await tab(jo, 'sets'); await jo.click('#sll .slc:has-text("NYE Countdown Set")');
  await jo.waitForFunction((want) => Array.from(document.querySelectorAll('#sl-pane .setlist-expanded-song')).map((r) => r.getAttribute('data-title')).join('|') === want, dragged.join('|'), { timeout: 15000 });
  assert.equal(await jo.locator('#sl-pane .sl-add-song').count(), 0, 'a musician who can\'t change setlists isn\'t offered it');
  await size(jo, 390, 844);
  assert.deepEqual(await jo.evaluate(() => Array.from(document.querySelectorAll('#sll .setlist-expanded-song')).map((r) => r.getAttribute('data-title'))), dragged);
  await size(jo, 1194, 834);

  // A sent setlist, changed: the musicians keep the one they were sent until it is published again, and it says so.
  // At rest the draft is what was sent, so no line says otherwise (it did here until Dec 31: the test band's rows had other ids
  // in the draft than in the sent version, which no real band has).
  await tab(jo, 'sets'); await jo.click('#sll .slc:has-text("Pier Street Set")'); await pause(jo);
  assert.match(await openName(jo), /Pier Street Set/); assert.equal(await jo.locator('#sl-pane .sl-sent').count(), 0, 'nothing has changed since it was sent');
  const sent = await jo.locator('#sl-pane .setlist-expanded-song').count();
  await p.click('#sll .slc:has-text("Pier Street Set")'); await pause(p);
  await p.click('#sl-pane .sl-add-song'); await p.waitForSelector('#picker-list .pk-t'); await p.locator('#picker-list > div:not(:has(.pk-in))').first().click(); await p.click('#song-picker > button.sb');
  await p.waitForFunction((n) => document.querySelectorAll('#sl-pane .setlist-expanded-song').length === n, sent + 1, { timeout: 10000 });
  // A failure says which setlist is open, what the app knows of it and what the page logged.
  await jo.waitForFunction(() => document.querySelector('#sl-pane .sl-sent'), null, { timeout: 15000 }).catch(async (e) => { throw new Error('no line about the change: ' + JSON.stringify(await jo.evaluate(() => ({ open: (document.querySelector('#sl-pane .sl-name') || {}).textContent, sent: _ootPubsLive.state, setlists: sets.map((s) => [s.name, _ootSetlistView(s).state]) }))) + ' console: ' + JSON.stringify(joSaid.slice(-12)) + ' ' + String(e).slice(0, 80)); });
  assert.match(await text(jo, '#sl-pane .sl-sent'), /^Pat is editing — you're seeing revision 2 until the changes are sent\.$/);
  assert.equal(await jo.locator('#sl-pane .setlist-expanded-song').count(), sent, 'not published yet: the musician still sees what was sent');
  // Stage mode opens from here, and leaves back to here.
  await p.click('#sl-pane .sl-stage-go'); await p.getByText("The band doesn't have the latest changes").waitFor({ timeout: 10000 });   // and it says so before Stage mode
  await p.getByRole('button', { name: 'Play the sent version' }).click(); await p.waitForFunction(() => window.OOT_STAGE_MODE && OOT_STAGE_MODE.isOpen(), null, { timeout: 15000 });
  await p.goBack(); await p.waitForFunction(() => !OOT_STAGE_MODE.isOpen(), null, { timeout: 10000 });
  assert.match(await openName(p), /Pier Street Set/);
});

test('TA4 Chat: each conversation keeps its own unsent words, and an alert opens and reads only its own', { timeout: 180000 }, async () => {
  const p = pat;
  await tab(p, 'home');
  // Jo writes to the band and then to Pat, from her own screen, while Pat is on Home.
  await tab(jo, 'chat'); assert.match(await text(jo, '#thread-name'), /Harbor Street Band chat/, 'the band\'s conversation is open without a tap');
  await jo.fill('#cin', 'Van is loaded.'); await jo.click('#send-btn'); await pause(jo, 500);
  await jo.click('#chat-threads .chat-member-row:has-text("Pat Rivera") .chat-thread-open'); await pause(jo);
  await jo.fill('#cin', 'Do you have the spare DI box?'); await jo.click('#send-btn');
  await p.waitForFunction(() => /spare DI box/.test((document.getElementById('app-banner') || {}).textContent || ''), null, { timeout: 15000 });
  await p.click('#app-banner'); await p.waitForFunction(() => /Jo Marsh/.test(document.getElementById('thread-name').textContent), null, { timeout: 8000 }); await pause(p, 1500);
  const st = await p.evaluate(() => ({ dm: !!document.querySelector('#chat-threads .chat-member-row.is-open'), rows: Array.from(document.querySelectorAll('#chat-threads .has-unread')).map((r) => r.textContent) }));
  assert.equal(st.dm, true, 'the alert\'s conversation is the open one');
  assert.equal(st.rows.length, 1, 'the band\'s chat, only passed on the way, is still unread: ' + JSON.stringify(st.rows)); assert.match(st.rows[0], /Band Chat/);
  await shot(p, 'alert');
  // Where a conversation stands: at its newest message when it opens, when another is opened, when the tablet turns and when
  // a message arrives; but someone reading older ones stays where they are.
  await p.click('#chat-threads .chat-band-row .chat-thread-open'); await pause(p); assert.ok(await atNewest(p) < 3, 'opened at the newest');
  await tab(p, 'home'); await tab(p, 'chat'); assert.ok(await atNewest(p) < 3, 'the tab opened again');
  await p.click('#chat-threads .chat-member-row:has-text("Sam Okafor") .chat-thread-open'); await p.click('#chat-threads .chat-band-row .chat-thread-open'); await pause(p); assert.ok(await atNewest(p) < 3, 'another one and back');
  for (const [w, h] of [[834, 1194], [1024, 768], [1280, 800], [1194, 834]]) { await size(p, w, h); assert.ok(await atNewest(p) < 3, 'turned to ' + w + ' x ' + h); }
  const jump = async (t) => { await jo.click('#chat-threads .chat-band-row .chat-thread-open'); await pause(jo); await jo.fill('#cin', t); await jo.click('#send-btn'); await p.waitForFunction((t) => document.getElementById('cmsgs').textContent.includes(t), t, { timeout: 10000 }); await pause(p, 500); };
  await windowOn(p, 1194, 500, 1194, 834);   // short, so the talk is longer than the window
  await jump('Load-in door is open.'); assert.ok(await atNewest(p) < 3, 'a new message while at the newest: it is in view');
  await p.mouse.move(850, 250); await p.mouse.wheel(0, -260); await pause(p);
  const reading = () => p.evaluate(() => { const m = document.getElementById('cmsgs'), t = m.getBoundingClientRect().top, l = Array.from(m.querySelectorAll('.chat-line')).find((x) => x.getBoundingClientRect().bottom > t + 1); return [l.id, Math.round(l.getBoundingClientRect().top - t)]; });
  const place = await reading(); assert.ok(await atNewest(p) > 100, 'reading older messages');
  await jump('Bring the long XLR.'); assert.deepEqual(await reading(), place, 'a new message while reading older ones: nothing moves');
  await windowOn(p, 1194, 834, 1194, 834); await p.click('#chat-threads .chat-member-row:has-text("Jo Marsh") .chat-thread-open'); await pause(p);
  // Reading older ones, the tablet turned each way: the same message is at the top.
  await p.click('#chat-threads .chat-band-row .chat-thread-open'); await pause(p); await p.evaluate(() => { document.getElementById('cmsgs').scrollTop = 900; }); await pause(p);
  const older = await reading(); assert.ok(await atNewest(p) > 100, 'reading older messages again');
  for (const [w, h] of [[834, 1194], [1194, 834]]) { await size(p, w, h); assert.deepEqual(await reading(), older, 'reading older messages, turned to ' + w + ' x ' + h); }
  await p.click('#chat-threads .chat-member-row:has-text("Jo Marsh") .chat-thread-open'); await pause(p);
  // Unsent words stay with their conversation.
  await p.fill('#cin', 'In the blue case'); await p.click('#chat-threads .chat-band-row .chat-thread-open'); await pause(p);
  assert.equal(await p.inputValue('#cin'), ''); await p.fill('#cin', 'Great, see you all');
  await p.click('#chat-threads .chat-member-row:has-text("Jo Marsh") .chat-thread-open'); await pause(p);
  assert.equal(await p.inputValue('#cin'), 'In the blue case');
  await tab(p, 'home'); await tab(p, 'chat');
  assert.match(await text(p, '#thread-name'), /Jo Marsh/, 'coming back to Chat: the conversation that was open'); assert.equal(await p.inputValue('#cin'), 'In the blue case');
  await jo.click('#chat-threads .chat-member-row:has-text("Pat Rivera") .chat-thread-open');
  await p.click('#send-btn');
  await jo.waitForFunction(() => /In the blue case/.test(document.getElementById('cmsgs').textContent), null, { timeout: 10000 });
  await p.click('#chat-threads .chat-band-row .chat-thread-open'); await pause(p); assert.equal(await p.inputValue('#cin'), 'Great, see you all'); await p.fill('#cin', '');
  assert.equal(await p.locator('#chat-threads .has-unread').count(), 0, 'opened by hand: read');
  // One ⋮ on the screen, and in a conversation it has View member too.
  await p.click('#chat-threads .chat-member-row:has-text("Jo Marsh") .chat-thread-open'); await pause(p);
  assert.equal(await p.locator('#sc-chat [aria-label="Chat options"]:visible').count(), 1);
  await p.click('#chat-menu-btn'); await p.waitForSelector('#chat-action-sheet .ct-member'); await p.click('#chat-action-sheet .songs-sheet-x'); await pause(p);
});

test('TA5 Back, and links that open a setlist, land in the two columns', { timeout: 180000 }, async () => {
  const p = pat;
  await tab(p, 'home'); await tab(p, 'chat'); await p.click('#chat-threads .chat-member-row:has-text("Sam Okafor") .chat-thread-open'); await pause(p);
  await p.goBack(); await pause(p, 500);
  assert.equal(await p.evaluate(() => document.querySelector('.sc.on').id), 'sc-home', 'one Back from a conversation beside its list: Home (the list was never left)');
  await tab(p, 'sets'); await p.click('#sl-pane .setlist-expanded-kebab'); await pause(p); await p.goBack(); await pause(p, 400);
  assert.equal(await p.locator('.oot-action-backdrop').count(), 0, 'Back closes the menu first'); assert.equal(await p.evaluate(() => document.querySelector('.sc.on').id), 'sc-sets');
  await p.click('#sl-pane .setlist-expanded-kebab'); await p.click('.songs-sheet-btn:has-text("Reorder songs")'); await p.waitForSelector('#ssl .sr'); await pause(p, 400);
  await p.goBack(); await pause(p, 500);
  assert.equal(await p.locator('#sl-pane .setlist-expanded-song').first().isVisible(), true, 'Back from the editor: the setlist, beside the list');
  await p.goBack(); await pause(p, 500); assert.equal(await p.evaluate(() => document.querySelector('.sc.on').id), 'sc-home');
  // From a gig on the Calendar to its setlist, and Back to the gig.
  await p.evaluate(() => { window._expandedSetlistId = null; });
  await tab(p, 'cal'); await p.click('#sc-cal .dc:has-text("31")'); await pause(p, 600);
  const link = p.locator('button:visible, a:visible').filter({ hasText: /NYE Countdown Set|View setlist|Open setlist/ }).first();
  await link.click(); await pause(p, 900);
  if (await p.evaluate(() => document.querySelector('.sc.on').id) !== 'sc-sets') { await p.locator('button:visible').filter({ hasText: /Open setlist|View setlist/ }).first().click(); await pause(p, 900); }
  assert.match(await openName(p), /NYE Countdown Set/, 'the gig\'s setlist is open in the page');
  assert.match(await text(p, '#sll .sl-sel'), /NYE Countdown Set/, 'and marked in the list');
  await shot(p, 'from-gig');
  // Find anything: "Stage mode" for the next gig runs from the open setlist's own button.
  await tab(p, 'home');
});

test('TA6 a brand-new band on a tablet: nothing yet, a first setlist, then one song, forty songs and very long names', { timeout: 300000 }, async () => {
  const s = await J.phone('lee', [], INIT, opts(1194, 834)), p = s.page;
  await J.startBand(s, 'Lee Park', 'lee-tab@example.com', 'The Lanterns');
  await pause(p, 800);
  for (const [w, h] of [[1194, 834], [834, 1194]]) {
    await size(p, w, h);
    await tab(p, 'sets'); assert.match(await text(p, '#sl-pane'), /No setlists yet/); assert.equal(await p.locator('#sll .oot-first').count(), 0, 'said once'); assert.deepEqual(await faults(p, '#sc-sets'), []); await shot(p, 'new-sets-' + w);
    await tab(p, 'chat'); assert.match(await text(p, '#cmsgs'), /No band messages yet/); assert.deepEqual(await faults(p, '#sc-chat'), []); await shot(p, 'new-chat-' + w);
  }
  await size(p, 1194, 834);
  await tab(p, 'sets'); await p.click('#sl-pane .oot-first-setlist'); await p.waitForSelector('#r636-setlist-create-backdrop'); await pause(p, 300);
  await p.locator('#r636-setlist-create-backdrop input:visible').first().fill('First Friday Set');
  await p.locator('#r636-setlist-create-backdrop button:visible').filter({ hasText: /Create|Save/ }).last().click();
  await p.waitForFunction(() => /First Friday Set/.test((document.getElementById('eh') || {}).textContent || '') && document.getElementById('se').getClientRects().length, null, { timeout: 15000 }); await pause(p, 500);
  assert.match(await text(p, '#sll .sl-sel'), /First Friday Set/, 'the new setlist is in the list beside its editor');
  assert.deepEqual(await faults(p, '#sc-sets'), [], 'the empty setlist\'s editor'); await shot(p, 'new-first-setlist');
  await p.locator('#eh .setlist-edit-x-r886').click(); await pause(p, 400);
  assert.match(await openName(p), /First Friday Set/); await shot(p, 'new-open-empty');
  // Shown on this page only, never saved: long names, and one and forty songs.
  const LONG = 'The Extraordinarily Long Named Harbor City Summer Festival Closing Night Setlist, Second Version', SONG = 'A Very Long Song Title That Nobody Could Ever Remember in One Go (Live at the Pier, 2019 Remaster)';
  for (const n of [1, 40]) for (const [w, h] of [[1194, 834], [834, 1194], [744, 1133], [1024, 768]]) {
    await size(p, w, h);
    await p.evaluate(([n, LONG, SONG]) => {
      library = Array.from({ length: n }, (_, i) => ({ id: 9000 + i, title: i % 7 ? 'Song ' + (i + 1) : SONG, artist: i % 5 ? 'The Tidewaters' : 'The Extraordinarily Long Named Orchestra of Harbor City', key: 'F#m', bpm: 128, dur: i % 6 ? '4:05' : '' }));
      sets[0].name = LONG; sets[0].songs = library.map((l, i) => ({ id: 100 + i, t: l.title, libId: l.id })); rSets();
    }, [n, LONG, SONG]);
    await pause(p, 300);
    const at = n + ' songs at ' + w + ' x ' + h, m = await p.evaluate(() => {
      const box = document.querySelector('#sl-pane .setlist-expanded-panel'), rows = Array.from(box.querySelectorAll('.setlist-expanded-song'));
      const hits = rows.map((r) => { const q = r.getBoundingClientRect(), i = r.querySelector('.setlist-expanded-info').getBoundingClientRect(); return { h: q.height, spill: i.height > q.height + 1 || Array.from(r.children).some((c) => { const b = c.getBoundingClientRect(); return b.width && (b.right > q.right + 1 || b.bottom > q.bottom + 1); }) }; });
      return { n: rows.length, min: Math.min(...hits.map((x) => x.h)), spill: hits.filter((x) => x.spill).length, scrolls: box.scrollHeight > box.clientHeight + 1, bottom: document.getElementById('sl-pane').getBoundingClientRect().bottom, page: document.getElementById('sc-sets').getBoundingClientRect().bottom };
    });
    assert.equal(m.n, n, at); assert.ok(m.min >= 44, at + ': rows ' + m.min); assert.equal(m.spill, 0, at + ': nothing spills out of its row'); assert.equal(m.scrolls, n === 40, at); assert.ok(m.bottom <= m.page - 9, at);
    assert.deepEqual(await faults(p, '#sc-sets'), [], at); await shot(p, 'names-' + n + '-' + w);
  }
  await s.ctx.close();
});

/** The day that is open, '' when none is. */
const calDay = (p) => p.evaluate(() => { const t = document.querySelector('#cal-drawer .cal-drawer-title'); return t && t.getClientRects().length ? t.innerText.replace(/\s+/g, ' ').trim() : ''; });
/** The Calendar back on this month, by its own button (shown in any other month). */
const thisMonth = async (p) => { const b = p.locator('#calendar-hero-today:visible'); if (await b.count()) { await b.click(); await pause(p, 400); } assert.ok(await p.evaluate(() => document.getElementById('sc-cal').classList.contains('cal-current-month')), 'on this month'); };
const tapDay = async (p, d) => { await p.locator('#cgrid .dc').filter({ has: p.locator('.dn', { hasText: new RegExp('^' + d + '$') }) }).first().click(); await pause(p, 350); };
/** Words in the month that are cut off by their day, or a day's words under its marks (read-only). */
const cutNames = (p) => p.evaluate(() => Array.from(document.querySelectorAll('#cgrid .dc')).flatMap((c) => {
  const r = c.getBoundingClientRect(), n = c.querySelector('.dn').getBoundingClientRect(), bad = [];
  for (const e of c.querySelectorAll('.cn')) { const q = e.getBoundingClientRect(); if (q.width && (q.bottom > r.bottom + 1 || q.right > r.right + 1 || q.top < n.bottom - 4)) bad.push(e.textContent + ' ' + Math.round(q.bottom - r.bottom)); }
  for (const e of c.querySelectorAll('.pips > *')) { const q = e.getBoundingClientRect(); if (q.width && (q.top > n.bottom - 4 || q.right > r.right + 1)) bad.push('a mark of ' + c.textContent); }
  return bad;
}));

test('TA9 Calendar at every size: the month and the day that was tapped, dark and light, for a bandleader and a musician', { timeout: 600000 }, async () => {
  for (const [who, p] of [['bandleader', pat], ['musician', jo]]) {
    await size(p, 1194, 834); await p.reload(); await p.waitForFunction(() => window.events && events.length && !document.getElementById('oot-splash') && document.getElementById('tb-cal').getClientRects().length, null, { timeout: 30000 }); await pause(p, 1500);
    await tab(p, 'cal'); await pause(p, 500);
    assert.equal(await calDay(p), '', who + ': no day is open until one is tapped');
    for (const [w, h] of SIZES) for (const l of [false, true]) {
      await size(p, w, h); await light(p, l); const at = who + ' ' + w + ' x ' + h + (l ? ' light' : ' dark');
      for (const d of [15, 19, 23]) {
        await tapDay(p, d); assert.match(await calDay(p), new RegExp('December ' + d + '$'), at);
        assert.deepEqual(await faults(p, '#sc-cal'), [], at + ', the ' + d);
        const f = await p.evaluate(() => { const g = document.getElementById('cgrid-wrap').getBoundingClientRect(), d = document.getElementById('cal-drawer').getBoundingClientRect(), b = document.querySelector('#cal-drawer .cal-body'), c = document.getElementById('cnt').getBoundingClientRect();
          return { side: Math.round(d.left - g.right), below: Math.round(d.top - g.bottom), end: Math.round(c.bottom - d.bottom), wide: b.scrollWidth - b.clientWidth, sel: Array.from(document.querySelectorAll('#cgrid .dc.sel .dn')).map((x) => x.textContent), more: document.querySelectorAll('#sc-cal .cal-drawer-back').length }; });
        assert.equal(w > h ? f.side : f.below, 10, at + ': the month, a gap, the day'); assert.equal(f.end, 10, at); assert.ok(f.wide <= 0, at + ': the day doesn\'t scroll sideways');
        assert.deepEqual(f.sel, [String(d)], at + ': the open day is marked'); assert.equal(f.more, 1, at + ': one ✕');
      }
      assert.deepEqual(await cutNames(p), [], at);
      await tapDay(p, 19); await shot(p, who + '-cal-' + w + 'x' + h + (l ? '-light' : ''));
    }
    await light(p, false);
  }
  // Shown on this page only, never saved: a crowded day, long names, a month of six weeks.
  const p = pat;
  await p.evaluate(() => { window.__events = events.slice(); const add = (id, date, type, title, m) => events.push({ id, date, type, title, memberId: m });
    add('t1', '2026-12-19', 'rehearsal', 'A Very Long Rehearsal Name for the Holiday Warm-Up at the Old Mill'); add('t2', '2026-12-19', 'blackout', members[1].name + ' unavailable', members[1].id); add('t3', '2026-12-19', 'blackout', members[2].name + ' unavailable', members[2].id);
    add('t4', '2026-12-22', 'gig', 'The Extraordinarily Long Named Harbor City Summer Festival Closing Night'); add('t5', '2026-12-22', 'rehearsal', 'Quick run'); add('t6', '2027-01-16', 'gig', 'The Extraordinarily Long Named Harbor City Winter Festival'); add('t7', '2027-01-16', 'rehearsal', 'Quick run'); add('t8', '2027-01-16', 'blackout', 'Away', ME); rCal(); });
  for (const [w, h] of SIZES) {
    await size(p, w, h); await tapDay(p, 22); assert.deepEqual(await cutNames(p), [], w + ' x ' + h); assert.deepEqual(await faults(p, '#sc-cal'), [], w + ' x ' + h + ': two events, a long name');
    assert.equal(await p.locator('#cal-drawer .cal-gd').count(), 2); await tapDay(p, 19); assert.match(await p.locator('#cgrid .dc.sel').innerText(), /\+\d more/, w + ' x ' + h + ': a crowded day says there is more'); assert.equal(((await text(p, '#cal-drawer')).match(/\w+ unavailable/g) || []).length, 2, 'who is away is named'); await shot(p, 'cal-crowded-' + w);
    await p.click('#cnav-right-slot .calendar-hero-arrow'); await pause(p, 1100); assert.match(await text(p, '#mlbl'), /JANUARY 2027/i); assert.equal(await p.locator('#cgrid .dc').count(), 31);
    assert.deepEqual(await cutNames(p), [], w + ' x ' + h + ': six weeks'); assert.deepEqual(await faults(p, '#sc-cal'), [], w + ' x ' + h + ': six weeks'); await shot(p, 'cal-six-' + w);
    await p.click('#calendar-hero-today'); await pause(p, 1100); assert.match(await text(p, '#mlbl'), /DECEMBER 2026/i, 'back to this month');
  }
  await p.evaluate(() => { events = window.__events; rCal(); }); await size(p, 1194, 834);
});

test('TA10 Calendar: an empty day, a new event on it, editing and moving a gig, Back, other months, Agenda', { timeout: 240000 }, async () => {
  const p = pat;
  await tab(p, 'home'); await tab(p, 'cal'); await tapDay(p, 28);
  assert.equal(await p.locator('#cal-drawer .cal-drawer-add-head').count(), 0, 'an empty day has its choices, and no second way to add');
  await p.locator('#cal-drawer .cal-kinds button', { hasText: 'Rehearsal' }).first().click(); await p.waitForFunction(() => document.querySelector('.ov.on'), null, { timeout: 8000 }); await pause(p, 400); await shot(p, 'cal-new-rehearsal');
  assert.match(await p.evaluate(() => Array.from(document.querySelectorAll('.ov.on input')).map((i) => i.value).join('|')), /2026-12-28/, 'on the day that was open');
  await p.goBack(); await pause(p, 600); assert.equal(await p.locator('.ov.on').count(), 0); assert.match(await calDay(p), /December 28$/, 'Back: that day again');
  // Its gig, edited to another day.
  await tapDay(p, 31); await p.click('#cal-drawer .r366-gig-hero .oot-detail-kebab'); await p.click('#detail-action-sheet >> text=Edit gig'); await p.waitForSelector('#gig-detail-modal.on #gd-date'); await editorReady(p); await pause(p, 500);
  await p.fill('#gd-date', '2026-12-30'); await p.locator('#gig-detail-modal button:visible', { hasText: /Save/ }).last().click(); await pause(p, 1500);
  const review = p.locator('#oot-edit-review button:visible, #oot-gc button:visible').filter({ hasText: /without|Just save|Save only|Not now/i }).first(); if (await review.count()) { await review.click(); await pause(p, 900); }
  await p.waitForFunction(() => /December 30/.test(document.querySelector('#cal-drawer .cal-drawer-title').textContent) && !document.querySelector('.ov.on, .oot-sheet-ov'), null, { timeout: 10000 });
  assert.match(await text(p, '#cal-drawer .r366-gig-title'), /New Year's Eve/, 'saved: the gig is open on its new day'); await shot(p, 'cal-moved');
  await jo.waitForFunction(() => events.some((e) => /New Year/.test(e.title) && e.date === '2026-12-30'), null, { timeout: 15000 });
  await tab(jo, 'cal'); await tapDay(jo, 30); assert.match(await text(jo, '#cal-drawer .r366-gig-title'), /New Year's Eve/, 'and a bandmate sees it there');
  assert.equal(await jo.locator('#cal-drawer .oot-pt-card').count(), 0, 'the band\'s fee is not for them'); await jo.click('#cal-drawer .r366-gig-hero .oot-detail-kebab'); await pause(jo); assert.equal(await jo.locator('#detail-action-sheet >> text=Edit gig').count(), 0, 'nor editing'); await jo.goBack(); await pause(jo);
  // Back: the menu, then the day, then the tab. Back later, no day is open, as on a phone.
  await p.click('#cal-drawer .r366-gig-hero .oot-detail-kebab'); await pause(p); await p.goBack(); await pause(p, 500); assert.equal(await p.locator('.oot-action-backdrop').count(), 0); assert.match(await calDay(p), /December 30$/);
  await p.goBack(); await pause(p, 500); assert.deepEqual([await calDay(p), await p.evaluate(() => document.querySelector('.sc.on').id), await p.locator('#cgrid .dc.sel').count()], ['', 'sc-cal', 0], 'Back closes the day');
  await tapDay(p, 30); await p.click('#cal-drawer .cal-drawer-back'); await pause(p); assert.equal(await calDay(p), '', 'and so does its ✕');
  await p.goBack(); await pause(p, 500); assert.equal(await p.evaluate(() => document.querySelector('.sc.on').id), 'sc-home');
  await tab(p, 'cal'); assert.equal(await calDay(p), ''); await tapDay(p, 30); assert.match(await calDay(p), /December 30$/);
  // Agenda.
  await p.click('#cal-viewseg [data-v=agenda]'); await pause(p, 500); assert.match(await calDay(p), /December 30$/); assert.deepEqual(await faults(p, '#sc-cal'), [], 'Agenda');
  await p.locator('#cal-agenda .ag-row', { hasText: 'Pier Street Social' }).click(); await pause(p, 500);
  assert.match(await calDay(p), /December 19$/); assert.equal(await p.locator('.ov.on, .oot-sheet-ov').count(), 0, 'beside the list, not over it'); assert.match(await text(p, '#cal-agenda .ag-day.sel'), /Pier Street Social/);
  assert.equal(await p.locator('#sc-cal button:visible').filter({ hasText: /^\+ (Add )?[Ee]vent$/ }).count(), 1, 'one way to add'); await shot(p, 'cal-agenda');
  await p.click('#cal-viewseg [data-v=month]'); await pause(p, 400); assert.match(await calDay(p), /December 19$/, 'and the same day back in the month');
  await p.click('#calendar-hero-menu-btn'); await pause(p, 400); assert.match(await p.locator('body').innerText(), /Calendar key/); await p.goBack(); await pause(p, 400); assert.equal(await p.evaluate(() => document.querySelector('.sc.on').id), 'sc-cal');
});

test('TA15 Rehearsal proposals dims the whole screen, tabs too, with the day still behind it; a tap outside closes it', { timeout: 120000 }, async () => {
  for (const [w, h] of [[1194, 834], [834, 1194]]) {
    await size(pat, w, h); await tab(pat, 'cal'); await tapDay(pat, 19);
    await pat.click('#cal-viewbar .cal-more'); await pat.click('#cal-more-menu [data-k="proposals"]'); await pat.waitForSelector('#proposals-list .r828-proposal-add-btn'); await pause(pat, 500);
    const s = await pat.evaluate(() => {
      const at = (e) => { const b = e.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !t ? 'nothing' : t.closest('#proposals-list') ? 'sc-cal' : t.id || t.tagName + '.' + t.getAttribute('class'); }, d = document.getElementById('cal-drawer'), l = document.getElementById('proposals-list').getBoundingClientRect(), c = getComputedStyle(d);
      return { over: Array.from(document.querySelectorAll('#tabs .tb')).filter((e) => e.getClientRects().length).map(at).concat(at(document.querySelector('.bb-switch')), at(document.querySelector('#cal-viewseg button')), at(document.getElementById('calendar-hero-menu-btn')), at(document.querySelector('#cal-drawer .cal-drawer-add-btn'))), day: c.visibility + ' ' + c.opacity, mid: Math.round((l.left + l.right) / 2 - innerWidth / 2) };
    });
    assert.deepEqual([[...new Set(s.over)], s.day, s.mid], [['sc-cal'], 'visible 1', 0], w + ' x ' + h + ': the dimming is over the tabs, the bar and the Calendar ' + JSON.stringify(s)); await shot(pat, 'proposals-' + w);
    const [tx, ty] = w > h ? [44, 300] : [300, h - 20];   // a tap where a tab is: it closes the window and stays on the Calendar
    await pat.mouse.click(tx, ty); await pause(pat, 400); assert.equal(await pat.evaluate(() => document.getElementById('proposals-list').style.display + ' ' + document.querySelector('.sc.on').id), 'none sc-cal'); assert.match(await text(pat, '#cal-drawer .cal-drawer-title'), /December 19/);
  }
  await size(pat, 1194, 834);
});

test('TA11 a gig change: said beside the month, opened only once looked at, Got it, and what the leader sees', { timeout: 240000 }, async () => {
  const p = pat; await size(p, 1194, 834); await size(jo, 1194, 834);
  await tab(jo, 'cal'); await tapDay(jo, 19); await tab(jo, 'home');
  await tab(p, 'cal'); await tapDay(p, 19);
  await p.click('#cal-drawer .r366-gig-hero .oot-detail-kebab'); await p.click('#detail-action-sheet >> text=Send a gig change'); await p.waitForSelector('#oot-gc .gc-f[data-k="loadin"]');
  await p.fill('#oot-gc .gc-f[data-k="loadin"]', '5:00 PM'); await p.locator('#oot-gc .gc-f[data-k="loadin"]').blur(); await p.fill('#oot-gc .gc-note', 'Use the side door.'); await p.click('#oot-gc .gc-save');
  await p.waitForFunction(() => /→ 5:00 PM/.test((document.querySelector('#cal-drawer .gc-status') || {}).innerText || ''), null, { timeout: 15000 });
  assert.match(await text(p, '#cal-drawer [data-f="loadin"]'), /5:00 PM/, 'the new time, beside the month'); await pause(p, 500);
  const group = (n) => p.evaluate((n) => { const g = Array.from(document.querySelectorAll('#cal-drawer .gc-group')).find((x) => x.textContent.indexOf(n) === 0); return g ? g.innerText.replace(/\s+/g, ' ') : ''; }, n);
  await pause(jo, 2500); assert.match(await group('Not opened'), /Jo Marsh/, 'her Calendar has that day, but Home is in front: not opened');
  await tab(jo, 'cal'); await tapDay(jo, 15); await tab(jo, 'home');
  await jo.click('.bb-bell'); await jo.locator('.oot-sheet-ov button:visible', { hasText: 'Open the gig' }).first().click(); await pause(jo, 700);
  await jo.waitForSelector('#cal-drawer .gc-mine .gc-ack', { timeout: 10000 }); assert.match(await calDay(jo), /December 19$/); assert.equal(await jo.locator('.ov.on, .oot-sheet-ov').count(), 0, 'beside the month, not over it');
  assert.match(await text(jo, '#cal-drawer .gc-mine'), /GIG CHANGED · FROM PAT RIVERA[\s\S]*5:30 PM → 5:00 PM[\s\S]*Use the side door/); await shot(jo, 'cal-change');
  await p.waitForFunction(() => Array.from(document.querySelectorAll('#cal-drawer .gc-group')).some((x) => /^Opened/.test(x.textContent) && /Jo Marsh/.test(x.textContent)), null, { timeout: 10000 });
  await jo.click('#cal-drawer .gc-ack'); await jo.waitForSelector('#cal-drawer .gc-acked');
  await p.waitForFunction(() => Array.from(document.querySelectorAll('#cal-drawer .gc-group')).some((x) => /^Acknowledged/.test(x.textContent) && /Jo Marsh/.test(x.textContent)), null, { timeout: 10000 }); await shot(p, 'cal-status');
});

test('TA12 Calendar: a phone\'s window and back, no signal, a new band and its sub', { timeout: 240000 }, async () => {
  const p = pat; await tab(p, 'cal'); await tapDay(p, 19);
  await size(p, 834, 1194); assert.match(await calDay(p), /December 19$/, 'turned'); await windowOn(p, 500, 834, 1194, 834); assert.equal((await classes(p)).on, false);
  assert.equal(await p.locator('#cal-drawer:visible').count(), 1, 'the day that was chosen is the phone\'s open day'); assert.equal(await p.locator('#calendar-hero #calendar-hero-menu-btn').count(), 1, 'the key is in the header'); assert.equal(await p.locator('#cal-drawer .cal-event-detail-card').count() > 0, true, 'in the phone\'s own cards');
  await p.goBack(); await pause(p, 500); assert.equal(await p.locator('#cal-drawer:visible').count(), 0, 'where Back closes it');
  await windowOn(p, 1194, 834, 1194, 834); assert.equal(await p.locator('#cal-drawer:visible').count(), 0); assert.equal(await p.locator('#calendar-hero #calendar-hero-menu-btn:visible').count(), 1, 'and on a tablet too');
  await p.context().setOffline(true); await pause(p, 400);
  await tapDay(p, 15); assert.match(await text(p, '#cal-drawer .r366-gig-title'), /Run-through/); await tapDay(p, 19); assert.match(await text(p, '#cal-drawer'), /Pier Street Hall/); await tapDay(p, 24); assert.match(await text(p, '#cal-drawer'), /What kind of event/);
  await p.context().setOffline(false); await pause(p, 600);
  const s = await J.phone('kit', [], INIT, opts(1194, 834)), n = s.page;
  await J.startBand(s, 'Kit Lane', 'kit-tab@example.com', 'The Pilots'); await pause(n, 800);
  for (const [w, h] of [[1194, 834], [834, 1194], [1024, 768]]) { await size(n, w, h); await tab(n, 'home'); await tab(n, 'cal'); assert.equal(await calDay(n), '', 'nothing is open'); assert.deepEqual(await faults(n, '#sc-cal'), [], 'a new band, no day open, at ' + w + ' x ' + h); await tapDay(n, 10); assert.match(await calDay(n), /Thursday,?\s*December 10$/); assert.match(await text(n, '#cal-drawer'), /What kind of event/); assert.deepEqual(await faults(n, '#sc-cal'), [], 'a new band at ' + w + ' x ' + h); await shot(n, 'new-cal-' + w); }
  // Its first gig, and a sub (Guest) who joins on a tablet of her own: the gig is open beside the month, without the leader's parts.
  await size(n, 1194, 834); await tapDay(n, 18); await n.click('#cal-drawer button[data-type="gig"]'); await n.waitForSelector('#gd-name'); await n.fill('#gd-name', 'Boat Shed Friday'); await n.fill('#gd-venue', 'The Boat Shed'); await n.fill('#gd-loadin', '6:00 PM');
  await n.click('#gig-detail-modal.on #gd-body button.sb'); await n.waitForFunction(() => /Boat Shed Friday/.test((document.querySelector('#cal-drawer .r366-gig-title') || {}).textContent || ''), null, { timeout: 10000 }); await pause(n, 800);
  await J.openTab(n, 'band', '#band-roster-menu-btn'); await openInvite(n); await n.click('#oot-invite .inv-role[data-v="guest"]'); await n.click('#oot-invite .inv-create'); await n.waitForSelector('#oot-invite .inv-link');
  const link = await n.inputValue('#oot-invite .inv-link'), g = await J.phone('rosa', [], INIT, opts(1194, 834)), r = g.page;
  await J.join(g, link, 'Rosa Diaz', 'rosa-tab@example.com', 'The Pilots'); assert.equal(await r.evaluate(() => document.body.getAttribute('data-band-role')), 'guest'); await pause(r, 800);
  await tab(r, 'cal'); await r.waitForFunction(() => events.some((e) => /Boat Shed/.test(e.title)), null, { timeout: 10000 }); await pause(r, 500); await tapDay(r, 18); await r.waitForFunction(() => /December 18/.test((document.querySelector('#cal-drawer .cal-drawer-title') || {}).textContent || ''), null, { timeout: 10000 });
  assert.match(await text(r, '#cal-drawer'), /Boat Shed Friday[\s\S]*6:00 PM[\s\S]*The Boat Shed/); assert.doesNotMatch(await text(r, '#cal-drawer'), /leaders only|Payment|Make flyer/); assert.deepEqual(await faults(r, '#sc-cal'), [], 'a sub'); await shot(r, 'sub-cal');
  await tapDay(r, 22); assert.equal(await r.locator('#cal-drawer button[data-type="gig"], #cal-drawer button[data-type="rehearsal"]').count(), 0, 'a sub books nothing');
  // The band's first song: open beside the list for both; the sub reads it, and a change of hers is refused.
  if (await n.locator('#oot-invite').count()) await n.click('#oot-invite .inv-close');
  await tab(n, 'songs'); await n.click('#library-list .oot-first-song'); await n.waitForSelector('#song-info-modal.on #si-title-edit'); await n.fill('#si-title-edit', 'Runway Lights'); await n.fill('#si-key', 'G'); await n.click('#si-save-btn'); await pause(n, 800); assert.equal(await openSong(n), 'Runway Lights');
  await tab(r, 'songs'); await r.waitForSelector('#library-list .song-lib-card'); await pause(r, 700); assert.equal(await openSong(r), 'Runway Lights'); await shot(r, 'songs-sub');
  assert.equal(await r.locator('#si-adds').isVisible(), false, 'a sub adds it to nothing');
  await r.fill('#si-key', 'A'); await r.click('#si-save-btn'); await r.waitForFunction(() => /Not saved/.test((document.getElementById('app-toast') || {}).textContent || ''));
  await r.waitForFunction(() => document.getElementById('si-key').value === 'G', null, { timeout: 8000 }); assert.equal(await n.inputValue('#si-key'), 'G', 'refused, said so, and the page is back to what the band has');
  await tab(r, 'band'); await pause(r, 400); assert.equal(await r.locator('#contacts-pane').isVisible(), false, 'a sub has no Contacts'); assert.equal(await r.locator('#contacts-pill').isVisible(), false); assert.deepEqual([await openMate(r), await r.locator('#ml .sel .mbr-name, #ml .sel').first().isVisible()], [await r.evaluate(() => _ootMatesRows()[0].name), true], 'so the first bandmate is open beside the roster'); await shot(r, 'mates-sub');
  await g.ctx.close(); await s.ctx.close();
});

test('TA13 Show me on a tablet: chat, booking a gig and the phone\'s calendar, to their ends; Find opens the gig\'s menu', { timeout: 300000 }, async () => {
  const p = pat; await size(p, 1194, 834); await tab(p, 'home');
  const at = async (id, n, want) => {
    await p.waitForFunction((k) => { const g = document.getElementById('oot-guide'); return g && g.getAttribute('data-step') === String(k) && !g.classList.contains('gd-wait'); }, n, { timeout: 15000 }); await pause(p, 500);
    const f = await p.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); }; return { text: document.querySelector('#oot-guide .gd-text').textContent.trim(), ring: r('#oot-guide .gd-ring'), card: r('#oot-guide .gd-card') }; });
    assert.equal(f.text, want || guideSteps(id).steps[n - 1].text, id + ' step ' + n); assert.ok(f.ring[2] - f.ring[0] > 20, id + ' step ' + n + ': something is ringed'); assert.ok(f.card[0] >= 0 && f.card[1] >= 0 && f.card[2] <= 1194 && f.card[3] <= 834, id + ' step ' + n + ': the card is on screen ' + f.card);
    await shot(p, 'guide-' + id + '-' + n); return f;
  };
  await tab(p, 'chat'); await p.click('#chat-threads .chat-member-row:has-text("Jo Marsh") .chat-thread-open'); await pause(p); await tab(p, 'home');
  assert.ok(await openShowMe(J, p, 'talk', 'chat')); await at('chat', 1); await p.click('#tb-chat');
  await at('chat', 2); await p.click('#chat-threads .chat-band-row .chat-thread-open');   // Jo's conversation is open: it asks for the band's
  await at('chat', 3); await p.fill('#cin', 'See you at the pier'); await p.click('#send-btn'); await at('chat', 4); await p.click('#oot-guide .gd-go'); await guideEnded(p);
  // Book a gig: the open day doesn't answer for the person; tapping one does.
  await tab(p, 'cal'); await tapDay(p, 19); await tab(p, 'home');
  assert.ok(await openShowMe(J, p, 'gigs', 'book-gig')); await at('book-gig', 1); await pause(p, 1200); await at('book-gig', 1);
  await tapDay(p, 19); await at('book-gig', 1, 'That date already has something on it. To add a gig there too, tap + Add event. Or pick an empty date.');
  await tapDay(p, 12); await at('book-gig', 2); await p.click('#cal-drawer button[data-type="gig"]'); await at('book-gig', 3);
  await p.fill('#gd-name', 'Dockside Early Show'); await at('book-gig', 4); await p.fill('#gd-venue', 'Dockside'); await at('book-gig', 5); await p.click('#oot-guide .gd-go'); await at('book-gig', 6);
  await p.click('#gig-detail-modal.on #gd-body button.sb'); await at('book-gig', 7); await p.click('#oot-guide .gd-go'); await guideEnded(p);
  await tab(p, 'cal'); await tapDay(p, 12); assert.match(await calDay(p), /December 12$/); assert.match(await text(p, '#cal-drawer .r366-gig-title'), /Dockside Early Show/, 'and the gig is open beside the month');
  await tab(p, 'home'); assert.ok(await openShowMe(J, p, 'cal', 'phone-calendar')); await at('phone-calendar', 1);
  await tapDay(p, 12); await at('phone-calendar', 3); await p.click('#cal-drawer .cal-gd-gig .oot-detail-kebab'); await at('phone-calendar', 4);
  await Promise.all([p.waitForEvent('download'), p.click('#detail-action-sheet .dt-ics')]); await at('phone-calendar', 5); await p.click('#oot-guide .gd-go'); await guideEnded(p);
  // Find anything, "Take me there" on something in a gig's ⋮ menu: it goes through the gig beside the month.
  await tab(p, 'home'); await p.click('#home-menu-btn'); await p.click('#home-menu-popup .oot-find-entry'); await pause(p, 600);
  await p.locator('input[type=search]:visible, .fnd-in:visible, #oot-find input:visible').first().fill('send a gig change'); await pause(p, 900); await shot(p, 'find');
  await p.locator('button:visible', { hasText: /Take me there/ }).first().click(); await p.waitForSelector('#detail-action-sheet .oot-find-spot', { timeout: 8000 }); assert.equal(await p.locator('.ov.on').count(), 0, 'from the gig beside the month, no window under it'); await p.goBack();
  await p.waitForSelector('#oot-find[data-oot-returned] #fnd-input', { state: 'visible', timeout: 8000 }); await p.click('#oot-find .fnd-close'); await pause(p, 600); assert.equal(await p.locator('#oot-find').count(), 0, 'Find came back with its answers, as on a phone, and closed'); await J.closeOverlays(p);   // the Home menu Find was opened from comes back too
});

/** Home's panels (read-only). */
const homeBoxes = (p) => p.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) }; };
  const home = document.getElementById('sc-home'), logo = document.getElementById('oot-band-logo');
  return { hero: r('#sc-home .hero'), logo: r('#oot-band-logo'), whole: !logo || getComputedStyle(logo).objectFit === 'contain', offer: r('#home-gigoffer'), reh: r('.oot-pill-reh'), gig: r('.oot-pill-gig'), photo: r('#home-social-row'),
    news: r('#announce-card'), page: r('#cnt'), over: home.scrollHeight - home.clientHeight, side: home.scrollWidth - home.clientWidth,
    // The dots of a gig offer's title that show at the start of a line (they go where the line breaks).
    dots: Array.from(document.querySelectorAll('#home-gigoffer .gof-part')).filter((e, i, all) => { const o = document.querySelector('#home-gigoffer .gof-parts').getBoundingClientRect(), d = e.querySelector('i'); return d && all[i - 1].getBoundingClientRect().top < e.getBoundingClientRect().top - 2 && d.getBoundingClientRect().right > o.left + 1; }).length,
    cut: Array.from(document.querySelectorAll('#sc-home :is(.op-k,.op-m,.op-s,.gof-k,.gof-what,.gof-sub)')).filter((e) => e.getClientRects().length && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) && getComputedStyle(e).overflowY !== 'visible').map((e) => e.textContent) };
});
function homeFits(h, w, side, at) {
  assert.deepEqual([h.over, h.side, h.cut, h.dots], [0, 0, [], 0], at + ': all of it on screen, nothing cut');
  assert.ok(h.whole && (!h.logo || (h.logo.t >= h.hero.t && h.logo.b <= h.hero.b && h.logo.l >= h.hero.l && h.logo.r <= h.hero.r)), at + ': the whole logo');
  const col = [h.offer, h.reh, h.gig].filter(Boolean);
  for (let i = 1; i < col.length; i++) assert.equal(col[i].t - col[i - 1].b, 10, at + ': one under the other');
  if (side) { assert.equal(col[0].t - h.hero.b, 10, at); assert.equal(h.photo.l - h.hero.r, 10, at + ': the photo beside them'); assert.deepEqual([h.photo.t, h.photo.b, h.gig.b], [h.hero.t, h.page.b - 10, h.page.b - 10], at + ': both columns end together'); } else {
    assert.equal(col[0].l - h.hero.r, 10, at + ': the logo beside them'); assert.ok(Math.abs(h.hero.b - h.gig.b) <= 1 && col[0].t === h.hero.t, at + ': level, top and bottom'); assert.deepEqual([h.photo.t - h.hero.b, h.photo.b, h.photo.l, h.photo.r], [10, h.page.b - 10, 10, w - 10], at + ': the photo under both');
  }
}
test('TA14 Home at every size: logo, offer, next dates and photo; a new band; an announcement', { timeout: 600000 }, async () => {
  await size(pat, 1194, 834); await size(jo, 1194, 834);
  for (const round of ['quiet', 'offer']) {
    if (round === 'offer') {   // the leader sends a gig offer from the day beside the month
      await tab(pat, 'cal'); await tapDay(pat, 19); await pat.click('#cal-drawer .cal-drawer-add-btn'); await pat.locator('#evm button[data-type="gigoffer"]').click(); await pat.waitForSelector('#reh-sheet .gof-form');
      await pat.fill('#reh-sheet .gof-date', '2027-01-15'); await pat.fill('#reh-sheet .gof-f-venue', 'Elks Lodge'); await pat.fill('#reh-sheet .gof-f-settime', '20:00'); await pat.click('#reh-sheet .gof-send'); await pat.waitForSelector('#reh-sheet .gof-status .gof-card'); await pat.click('#reh-sheet .oot-close'); await pause(pat, 300);
      await tab(jo, 'home'); await jo.waitForSelector('#home-gigoffer[data-mode="answer"]:not([hidden])', { timeout: 15000 });
    }
    for (const [who, p] of [['bandleader', pat], ['musician', jo]]) {
      await tab(p, 'home'); if (round === 'offer') await p.waitForSelector('#home-gigoffer:not([hidden])', { timeout: 15000 });
      for (const [w, h] of SIZES) {
        await size(p, w, h);
        for (const l of [false, true]) {
          await light(p, l); const at = who + ' ' + round + ' ' + w + ' x ' + h + (l ? ' light' : '');
          homeFits(await homeBoxes(p), w, w > h, at); assert.deepEqual(await faults(p, '#sc-home'), [], at); await shot(p, 'home-' + round + '-' + who + '-' + w + 'x' + h + (l ? '-light' : ''));
        }
        await light(p, false);
      }
      await size(p, 1194, 834);
    }
  }
  // Jo answers there; the leader sees it. Next gig opens, and Back comes home.
  await jo.click('#home-gigoffer .gof-ans[data-answer="in"]'); await pat.waitForFunction(() => /2 of 5 answered/.test((document.getElementById('home-gigoffer') || {}).innerText || ''), null, { timeout: 15000 });
  await jo.click('.oot-pill-gig'); await jo.waitForSelector('#oot-show'); await pause(jo, 500); await jo.goBack(); await jo.waitForFunction(() => !document.querySelector('#oot-show')); assert.equal(await jo.evaluate(() => document.querySelector('.sc.on').id), 'sc-home');
  // A photo framed very wide (put on this page only) shows whole over a soft copy of itself; the band's own fills its panel.
  assert.equal(await jo.getAttribute('#oot-home-photo', 'data-room'), null, 'the band photo fills its panel');
  const own = await jo.evaluate(() => { const i = document.querySelector('.oot-home-photo-img'), c = document.createElement('canvas'), s = i.src; c.width = 900; c.height = 300; c.getContext('2d').fillRect(0, 0, 900, 300); i.src = c.toDataURL(); return s; });
  await jo.waitForFunction(() => document.getElementById('oot-home-photo').getAttribute('data-room') === 'whole'); await jo.evaluate((s) => { document.querySelector('.oot-home-photo-img').src = s; }, own); await jo.waitForFunction(() => !document.getElementById('oot-home-photo').hasAttribute('data-room'));
  // An announcement goes across the top, whole; the rest is under it.
  await pat.click('#home-menu-btn'); await pat.locator('#home-menu-popup .songs-sheet-btn', { hasText: 'Announcements' }).first().click(); await pat.click('#oot-ann .ann-composer summary'); await pat.fill('#oot-ann .ann-new', 'Black shirts for Saturday. Load in by the side door, and please bring your own mic stand.'); await pat.click('#oot-ann .ann-post'); await pause(pat, 800); await pat.click('#oot-ann .ann-close'); await J.closeOverlays(pat);   // Home's menu comes back, as on a phone
  await jo.waitForSelector('#announce-card .ann-b-card', { timeout: 15000 }); await pause(jo, 1500);
  for (const [w, h] of [[1194, 834], [834, 1194]]) {
    await size(jo, w, h); const x = await homeBoxes(jo), at = 'an announcement, ' + w + ' x ' + h;
    assert.ok(x.news.r - x.news.l > w - 130 && x.news.b - x.news.t > 40 && x.hero.t - x.news.b === 10 && x.gig.b <= x.page.b - 10, at + ' ' + JSON.stringify(x)); assert.deepEqual(await faults(jo, '#sc-home'), [], at); await shot(jo, 'home-news-' + w);
  }
  await jo.click('#announce-card .ann-b-x'); await jo.waitForFunction(() => !document.querySelector('#announce-card .ann-b-card, .ann-space, .ann-ghost'), null, { timeout: 15000 }); await size(jo, 1194, 834); await pause(jo, 600); homeFits(await homeBoxes(jo), 1194, true, 'the announcement put away');
  // A new band: what to add is where it will be, and "New here?" is in the column, not over the photo's place.
  const s = await J.phone('newhome', [], INIT, opts(1194, 834)), n = s.page; await J.startBand(s, 'Kit Wren', 'kit-home@example.com', 'The Pilots'); await n.waitForSelector('#oot-newhere', { timeout: 15000 });
  for (const [w, h] of [[1194, 834], [1024, 768], [834, 1194]]) {
    await size(n, w, h); await pause(n, 500); const x = await homeBoxes(n), at = 'a new band, ' + w + ' x ' + h, nh = await n.evaluate(() => { const e = document.getElementById('oot-newhere'), b = e.getBoundingClientRect(); return { in: e.parentNode.id, t: Math.round(b.top), b: Math.round(b.bottom), r: Math.round(b.right) }; });
    assert.deepEqual([x.over, x.side, x.cut, nh.in], [0, 0, [], 'sc-home'], at); assert.ok(x.reh.t - nh.b === 10 && (w > h ? nh.r < x.photo.l : nh.b < x.photo.t), at + ': in the column ' + JSON.stringify(nh)); assert.deepEqual(await faults(n, '#sc-home'), [], at); await shot(n, 'home-new-' + w);
  }
  await windowOn(n, 420, 834, 1194, 834); await pause(n, 600); assert.equal(await n.evaluate(() => document.getElementById('oot-newhere').parentNode.id), 'home-social-row', 'in a phone\'s window: on the photo\'s place, as on a phone');
  await windowOn(n, 1194, 834, 1194, 834); await pause(n, 600); assert.equal(await n.evaluate(() => document.getElementById('oot-newhere').parentNode.id), 'sc-home');
  await n.click('.oot-home-photo-add'); await pause(n, 700); assert.ok(await n.locator('#oot-media:visible, .oot-sheet-ov:visible').count(), 'Add a band photo opens'); await shot(n, 'home-new-photo');
  await s.ctx.close(); assert.deepEqual(pageErrors, []);
});

const openSong = (p) => p.evaluate(() => { const m = document.querySelector('#song-pane > #song-info-modal.on'); return m ? m.querySelector('#si-title').textContent : ''; });
const tapSong = async (p, t) => { await p.locator('#library-list .song-lib-card', { hasText: t }).first().locator('.song-card-main').click(); await pause(p, 400); };
const asked = (p) => p.evaluate(() => { const c = document.getElementById('app-confirm'); return c && c.style.display === 'flex' ? document.getElementById('app-confirm-title').textContent : ''; });

test('TA16 Songs: held sideways a song is open beside the list, at every size, dark and light', { timeout: 180000 }, async () => {
  const p = pat;
  await size(p, 1194, 834); await tab(p, 'songs'); await pause(p, 500);
  const first = await p.locator('#library-list .song-card-title').first().innerText();
  assert.equal(await openSong(p), first, 'the first song is open without a tap');
  assert.equal(await p.evaluate(() => document.querySelectorAll('#library-list .song-lib-card.sel').length), 1);
  await tapSong(p, 'Harbor Lights'); assert.equal(await openSong(p), 'Harbor Lights'); assert.equal(await text(p, '#library-list .sel .song-card-title'), 'Harbor Lights');
  for (const [w, h] of SIZES) for (const l of [false, true]) {
    await size(p, w, h); await light(p, l); await pause(p, 250); const side = w > h;
    const s = await p.evaluate(() => {
      const b = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
      const list = b('#library-list'), page = b('#song-info-modal .mo'), cnt = b('#cnt'), body = document.getElementById('song-info-scroll-body');
      const small = Array.from(document.querySelectorAll('#sc-songs :is(button, input, select, textarea)')).filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return [e.id || e.className, Math.round(r.width), Math.round(r.height)]; }).filter((x) => x[0] !== 'song-search' && !/song-youtube/.test(x[0]) && (x[1] < 44 || x[2] < 42));
      const cut = Array.from(document.querySelectorAll('#song-info-modal :is(.si-flabel, button:not(#si-more, .oot-close), select, #si-notes-hint, .si-hint)')).filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1 && e.clientWidth).map((e) => e.id || e.className);
      const boxes = Array.from(document.querySelectorAll('#song-info-scroll-body :is(input, select, textarea, button)')).filter((e) => e.getClientRects().length && e.id !== 'si-bpm' && e.id !== 'si-tap-tempo').map((e) => [e.id || e.className, e.getBoundingClientRect()]);
      const over = []; boxes.forEach((x, i) => boxes.slice(i + 1).forEach((y) => { if (x[1].left < y[1].right - 1 && y[1].left < x[1].right - 1 && x[1].top < y[1].bottom - 1 && y[1].top < x[1].bottom - 1) over.push(x[0] + '/' + y[0]); }));
      return { list, page, cnt, small, cut, over, wide: body.scrollWidth - body.clientWidth };
    });
    const at = w + ' x ' + h + (l ? ' light' : ' dark') + ' ' + JSON.stringify(s);
    if (side) assert.ok(s.list.r <= s.page.l + 1 && s.page.r <= s.cnt.r && s.page.b <= s.cnt.b && s.page.l - s.list.r < 30, 'beside each other: ' + at);
    else assert.ok(s.list.r - s.list.l > w - 30 && s.page.r - s.page.l > Math.min(w - 30, 870) && s.page.l >= 0 && s.page.r <= w && s.page.t >= 0 && s.page.b <= h, 'upright: the list has the page, and the song that was tapped takes it: ' + at);
    assert.deepEqual([s.small, s.cut, s.over, s.wide], [[], [], [], 0], at);
    await shot(p, 'songs-' + w + 'x' + h + (l ? '-light' : ''));
  }
  await light(p, false); await size(p, 1194, 834);
  // Searching keeps the open song; the phone's Back goes Home, not to a "closed" song.
  await p.fill('#song-search', 'zzz'); await pause(p); assert.match(await text(p, '#library-list'), /No songs match/); assert.equal(await openSong(p), 'Harbor Lights');
  await p.click('#song-search-cancel'); await pause(p); assert.equal(await text(p, '#library-list .sel .song-card-title'), 'Harbor Lights');
  await p.goBack(); await pause(p, 500); assert.equal(await p.evaluate(() => document.querySelector('.sc.on').id), 'sc-home', 'Back from Songs is Home');
  // A musician has the same page.
  await size(jo, 1194, 834); await tab(jo, 'songs'); await pause(jo, 500); assert.ok(await openSong(jo)); await shot(jo, 'songs-musician');
  assert.deepEqual(pageErrors.splice(0), [], 'no page errors');
});

test('TA17 Songs: changes that are not saved are asked about or kept, a save reaches the bandmates, and other screens still open the song over themselves', { timeout: 240000 }, async () => {
  const p = pat;
  await size(p, 1194, 834); await tab(p, 'songs'); await tapSong(p, 'Harbor Lights');
  const was = await p.inputValue('#si-key'), other = was === 'D' ? 'E' : 'D';
  assert.equal(await p.locator('#si-save-btn').isDisabled(), true, 'nothing changed: Save is dimmed');
  await p.fill('#si-key', other); await pause(p); assert.equal(await p.locator('#si-save-btn').isDisabled(), false);
  // Another song asks first; Keep editing keeps it all.
  await tapSong(p, 'Last Call'); assert.equal(await asked(p), 'Discard changes?'); await p.click('#app-confirm-cancel'); await pause(p);
  assert.deepEqual([await openSong(p), await p.inputValue('#si-key')], ['Harbor Lights', other]);
  // Away and back: still there.
  await tab(p, 'chat'); await tab(p, 'songs'); await pause(p); assert.deepEqual([await openSong(p), await p.inputValue('#si-key'), await p.locator('#si-save-btn').isDisabled()], ['Harbor Lights', other, false]);
  // Another screen needs the same page (Add new song): the change waits for it to close.
  await p.click('#songs-menu-btn'); await p.locator('.oot-action-sheet .ss-add').click(); await p.waitForSelector('body > #song-info-modal.on #si-title-edit'); await pause(p); await shot(p, 'songs-add');
  assert.equal(await p.inputValue('#si-key'), '', 'Add new song starts empty');
  await p.click('#song-info-modal .oot-close'); await pause(p, 600); await p.click('.oot-action-sheet .songs-sheet-x'); await pause(p);   // the menu it came from is back, as on a phone
  assert.deepEqual([await openSong(p), await p.inputValue('#si-key'), await p.locator('#si-save-btn').isDisabled()], ['Harbor Lights', other, false], 'the change is back');
  // A narrow window (a phone's layout): the song is the window it is on a phone, with the change; wide again, beside the list.
  await windowOn(p, 507, 700, 1194, 834); await pause(p); assert.equal(await p.locator('body > #song-info-modal.on').count(), 1); assert.equal(await p.inputValue('#si-key'), other);
  await windowOn(p, 1194, 834, 1194, 834); await pause(p); assert.deepEqual([await openSong(p), await p.inputValue('#si-key')], ['Harbor Lights', other]);
  // Save: it stays open, says so, and the bandmate looking at the same song sees it.
  await tab(jo, 'songs'); await tapSong(jo, 'Harbor Lights');
  await p.click('#si-save-btn'); await p.waitForFunction(() => /Song saved/.test((document.getElementById('app-toast') || {}).textContent || '')); await pause(p);
  assert.deepEqual([await openSong(p), await p.locator('#si-save-btn').isDisabled()], ['Harbor Lights', true]);
  await jo.waitForFunction((k) => document.getElementById('si-key').value === k, other, { timeout: 10000 }); assert.equal(await openSong(jo), 'Harbor Lights');
  // From a setlist it opens over the setlist, as before; closing it goes back there.
  await tab(p, 'sets'); await p.click('#sll .slc:has-text("Pier Street Set")'); await pause(p); await p.locator('#sl-pane .setlist-expanded-song .setlist-expanded-info').first().click();
  await p.waitForSelector('body > #song-info-modal.on'); await pause(p); await shot(p, 'songs-from-setlist'); await p.goBack(); await pause(p, 500);
  assert.deepEqual(await p.evaluate(() => [document.querySelector('.sc.on').id, document.querySelectorAll('.ov.on').length]), ['sc-sets', 0]);
  await tab(p, 'songs'); await pause(p); assert.equal(await openSong(p), 'Harbor Lights');
  // A new song is the one that is open; deleted, another takes its place.
  await p.click('#songs-menu-btn'); await p.locator('.oot-action-sheet .ss-add').click(); await p.waitForSelector('body > #song-info-modal.on #si-title-edit'); await p.fill('#si-title-edit', 'Quayside Morning'); await p.click('#si-save-btn'); await pause(p, 900);
  assert.equal(await openSong(p), 'Quayside Morning'); assert.equal(await text(p, '#library-list .sel .song-card-title'), 'Quayside Morning');
  await p.click('#si-more'); await p.locator('.si-delete-item').click(); await p.click('#app-confirm-ok'); await pause(p, 900);
  assert.ok(await openSong(p)); assert.notEqual(await openSong(p), 'Quayside Morning'); assert.equal(await p.locator('#library-list .song-lib-card', { hasText: 'Quayside Morning' }).count(), 0);
  // Put back.
  await tapSong(p, 'Harbor Lights'); await p.fill('#si-key', was); await p.click('#si-save-btn'); await pause(p, 500);
  assert.deepEqual(pageErrors.splice(0), [], 'no page errors');
});

test('TA18 Mates: Contacts is open beside the roster, at every size, dark and light', { timeout: 240000 }, async () => {
  const p = pat, rows = '#contacts-list [data-contact-id]', open = (q) => q.evaluate(() => Array.from(document.querySelectorAll('#contacts-list .ct-ph-line')).filter((e) => e.getClientRects().length).length);
  await size(p, 1194, 834); await tab(p, 'band'); await pause(p, 500);
  assert.equal(await p.locator(rows).count(), 7, 'open without a tap'); assert.equal(await p.locator('#sc-band button:visible', { hasText: /Add contact|^\+ Add$/ }).count(), 1, 'one way to add');
  assert.deepEqual([await p.getAttribute('#contacts-pill', 'aria-current'), await openMate(p)], ['true', ''], 'the Contacts card is the one marked');
  await p.locator(rows + ' [data-cid2]').nth(1).click(); await pause(p);
  for (const [w, h] of SIZES) for (const l of [false, true]) {
    await size(p, w, h); await p.evaluate((on) => { document.body.classList.toggle('light', on); rBand(); }, l); await pause(p, 250);
    const s = await p.evaluate(() => {
      const b = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
      const vis = (q) => Array.from(document.querySelectorAll(q)).filter((e) => e.getClientRects().length);
      return { roster: b('#band-body'), pane: b('#contacts-pane'), cnt: b('#cnt'), wide: document.getElementById('contacts-list').scrollWidth - document.getElementById('contacts-list').clientWidth,
        small: vis('#sc-band :is(button, a.ct-act)').map((e) => { const r = e.getBoundingClientRect(); return [e.getAttribute('aria-label') || e.textContent, Math.round(r.width), Math.round(r.height)]; }).filter((x) => x[1] < 44 || x[2] < 44),
        cut: vis('#ml [data-mid] > div:nth-child(2), #contacts-list .ct-id > span').filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent) };
    });
    const at = w + ' x ' + h + (l ? ' light' : ' dark') + ' ' + JSON.stringify(s);
    if (w > h) assert.ok(s.roster.r <= s.pane.l + 1 && s.pane.r <= s.cnt.r && s.pane.b <= s.cnt.b && s.pane.l - s.roster.r < 30, 'beside each other: ' + at); else assert.ok(s.pane.l >= 0 && s.pane.r <= w && s.pane.r - s.pane.l > Math.min(w - 30, 870) && s.pane.b <= h && s.roster.r - s.roster.l > w - 30, 'upright: over the roster: ' + at);
    assert.deepEqual([s.small, s.cut, s.wide], [[], [], 0], at); await shot(p, 'mates-' + w + 'x' + h + (l ? '-light' : ''));
  }
  await p.evaluate(() => { document.body.classList.remove('light'); rBand(); }); await size(p, 1194, 834);
  // A bandmate opens beside the roster at every size; the contact that was open is still open when Contacts comes back.
  const row = (q, n) => q.locator('#ml [data-mid]', { hasText: n }).first().click({ position: { x: 200, y: 20 } });
  await row(p, 'Sam Okafor'); await pause(p); assert.deepEqual([await openMate(p), await p.locator('#ml .sel').count(), await p.locator('#contacts-pane').isVisible(), await p.getAttribute('#contacts-pill', 'aria-current')], ['Sam Okafor', 1, false, null]);
  assert.match(await text(p, '#mate-pane'), /Phone[\s\S]*Email/); assert.doesNotMatch(await text(p, '#ml'), /\bPhone\b/i, 'not in the roster too');
  for (const [w, h] of SIZES) for (const l of [false, true]) {
    await size(p, w, h); await p.evaluate((on) => { document.body.classList.toggle('light', on); rBand(); }, l); await pause(p, 250);
    const s = await p.evaluate(() => { const b = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return { l: r.left, r: r.right, b: r.bottom }; }, body = document.querySelector('.mp-body');
      return { roster: b('#band-body'), pane: b('#mate-pane'), cnt: b('#cnt'), wide: body.scrollWidth - body.clientWidth, cut: Array.from(document.querySelectorAll('#mate-pane :is(h2, p, span, a)')).filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).overflowX !== 'visible').map((e) => e.textContent) }; });
    const at = 'Sam, ' + w + ' x ' + h + (l ? ' light ' : ' dark ') + JSON.stringify(s);
    assert.ok(w > h ? s.roster.r <= s.pane.l + 1 && s.pane.r <= s.cnt.r && s.pane.b <= s.cnt.b : s.pane.l >= 0 && s.pane.r <= w && s.pane.r - s.pane.l > Math.min(w - 30, 870) && s.pane.b <= h && s.roster.r - s.roster.l > w - 30, at); assert.deepEqual([s.cut, s.wide], [[], 0], at); assert.deepEqual(await faults(p, '#sc-band'), [], at); await shot(p, 'mate-' + w + 'x' + h + (l ? '-light' : ''));
  }
  await p.evaluate(() => { document.body.classList.remove('light'); rBand(); }); await size(p, 1194, 834);
  // A narrow window (a phone's layout) has that bandmate's card open, and one of everything; wide again, beside the roster.
  await windowOn(p, 507, 700, 1194, 834); await pause(p); assert.match(await text(p, '#ml'), /Phone:/i); assert.deepEqual(await p.evaluate(() => [!!document.getElementById('contacts-pane'), !!document.getElementById('mate-pane'), Array.from(document.getElementById('band-body').children).map((e) => e.id).filter((x) => x !== 'contacts-add-btn').join(), document.querySelectorAll('#band-body #contacts-add-btn').length]), [false, false, 'ml,mates-contacts-heading,contacts-pill,contacts-list', 1]);   // + Add contact is under the list or in it, as on a phone
  await windowOn(p, 1194, 834, 1194, 834); await pause(p); assert.equal(await openMate(p), 'Sam Okafor');
  await p.click('#contacts-pill'); await pause(p); assert.deepEqual([await openMate(p), await p.locator('#contacts-pane [data-contact-id]:visible').count()], ['', 7], 'Contacts comes back'); await p.click('#contacts-pill'); await pause(p); assert.equal(await p.locator('#contacts-list').isVisible(), true, 'a second tap leaves it open');
  // Eight contacts: a search box. Added on this tablet; a bandmate's screen has it too.
  await p.click('#contacts-add-btn button'); await p.fill('#ct-name', 'Vera Lindqvist'); await p.fill('#ct-role', 'Sound engineer'); await p.fill('#ct-ph', '5555550188'); await p.click('#contact-save-btn'); await p.waitForFunction(() => document.querySelectorAll('#contacts-list [data-contact-id]').length === 8, null, { timeout: 10000 }); await pause(p);
  await p.fill('#ct-search-input', 'sound'); await pause(p); assert.deepEqual(await p.locator(rows + ':not([hidden]) .ct-name').allInnerTexts(), ['Marco Ruiz', 'Vera Lindqvist']); await shot(p, 'mates-search');
  assert.equal(await p.locator('#sc-band button:visible', { hasText: /Add contact|^\+ Add$/ }).count(), 1, 'still one way to add'); await p.click('.ct-search-x');
  await size(jo, 1194, 834); await tab(jo, 'band'); await jo.click('#contacts-pill'); await jo.waitForFunction(() => /Vera Lindqvist/.test(document.getElementById('contacts-list').innerText), null, { timeout: 10000 }); await shot(jo, 'mates-musician');
  await tab(p, 'home'); await tab(p, 'band'); await pause(p, 500); assert.equal(await open(p), 0, 'back later: the roster and the whole list'); assert.equal(await p.locator('#contacts-list').isVisible(), true);
  // Put back.
  await p.locator(rows, { hasText: 'Vera Lindqvist' }).locator('[data-cid2]').click(); await pause(p, 700); await p.locator(rows, { hasText: 'Vera Lindqvist' }).locator('.oot-contact-actions button').click(); await p.locator('.oot-contact-delete').click(); await p.click('#app-confirm-ok');
  await p.waitForFunction(() => document.querySelectorAll('#contacts-list [data-contact-id]').length === 7, null, { timeout: 10000 });
  // Back leaves the tab: Contacts isn't something to close.
  await p.goBack(); await pause(p, 500); assert.equal(await p.evaluate(() => document.querySelector('.sc.on').id), 'sc-home');
  assert.deepEqual(pageErrors.splice(0), [], 'no page errors');
});

const openMate = (p) => p.evaluate(() => { const h = document.querySelector('#mate-pane .mp-head h2'); return h && h.getClientRects().length ? h.textContent : ''; });
const rect = (p, s) => p.evaluate((q) => { const e = Array.from(document.querySelectorAll(q)).find((x) => x.getClientRects().length); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }, s);
/** A new band's Pay at every size: how it works in the open place, its one button at the foot, all of it on screen. */
async function newPay(p) {
  for (const [w, h] of SIZES) for (const l of [false, true]) {
    await size(p, w, h); await light(p, l); await pause(p, 200); const at = 'new Pay ' + w + ' x ' + h + (l ? ' light' : ''), head = await rect(p, '#pay-hero'), pane = await rect(p, '#pay-actions'), btn = await rect(p, '#pay-actions > button.ab'), page = await rect(p, '#cnt');
    assert.ok(w > h ? pane.l - head.r === 10 && pane.t === head.t : pane.t - head.b === 10 && Math.abs(pane.r - head.r) < 1, at + ' beside or under the heading ' + JSON.stringify([head, pane])); assert.ok(pane.b <= page.b - 8 && btn.b < pane.b, at);
    assert.deepEqual([await p.locator('#sc-pay .pay-steps > li').count(), await p.evaluate(() => { const e = document.querySelector('.pay-first-t'); return e.scrollHeight - e.clientHeight; }), await faults(p, '#sc-pay')], [3, 0, []], at);
  }
  await light(p, false); await size(p, 1194, 834);
}
const openPay = (p) => p.evaluate(() => { const o = document.querySelector('#pay-pane > #oot-pay-split.oot-docked'); return o ? o.querySelector('.pp-head .onb-brand').textContent : ''; });
/** The Pay log is closed until its heading is tapped (PAY-LOG-SHUT). */
const logOpen = (p) => p.evaluate(() => { const b = document.getElementById('pay-log-btn'), l = document.getElementById('pl').getClientRects().length > 0; return b ? [b.getAttribute('aria-expanded') === 'true', l] : ['no heading', l]; });
const openLog = async (p) => { await p.waitForSelector('#pay-log-btn', { timeout: 10000 }); if (!(await logOpen(p))[0]) await p.click('#pay-log-btn'); await p.waitForSelector('#pl .pay-log-row', { timeout: 10000 }); await pause(p); };
const payRow = (p) => p.evaluate(() => { const r = document.querySelectorAll('#pl .pay-log-row.sel'); return r.length === 1 ? r[0].children[1].firstElementChild.textContent : r.length + ' rows'; });

test('TA19 Pay: a payout that is tapped opens beside the Pay log, at every size, for a bandleader and a musician', { timeout: 300000 }, async () => {
  const p = pat;
  await size(p, 1194, 834); await tab(p, 'pay'); await pause(p, 600); await size(jo, 1194, 834); await tab(jo, 'pay'); await openLog(p); await openLog(jo);
  assert.equal(await p.locator('#pl .pay-log-row').count(), 4); assert.deepEqual([await openPay(p), await payRow(p), await openPay(jo)], ['', '0 rows', ''], 'nothing is open until a row is tapped');
  await p.locator('#pl .pay-log-row').first().click(); await jo.locator('#pl .pay-log-row').first().click(); await jo.waitForSelector('#pay-pane .ps-row'); await pause(p); assert.equal(await openPay(p), await p.locator('#pl .pay-log-row').first().evaluate((e) => e.children[1].firstElementChild.textContent), 'the one that was tapped'); assert.equal(await payRow(p), await openPay(p));
  assert.equal(await p.locator('#pay-pane .ps-row').count(), 5); assert.equal(await p.locator('#pay-pane .pp-face img').count(), 5, 'their photos');
  assert.equal(await jo.locator('#pay-pane .ps-row').count(), 1, 'a musician: their own pay only'); assert.equal(await jo.locator('#pay-pane :is(.ps-edit, .ps-mark, .oot-trash, .pp-sums)').count(), 0);
  // News about pay while another tab is showing (a bandmate reports a payout, then takes it back) is not drawn over that tab.
  await tab(p, 'cal'); assert.equal(await p.locator('#oot-pay-split').count(), 0, 'leaving Pay closes it');
  await jo.click('#pay-pane .pe-report-open'); await jo.fill('#oot-pay-problem textarea', 'I brought the PA'); await jo.click('#oot-pay-problem .pe-rep-send');
  await jo.waitForSelector('#pay-pane .pe-report-withdraw', { timeout: 15000 }); const told = (n) => p.waitForFunction((n) => OOT_PAY_EDIT.attention('').filter((x) => /payout is wrong/.test(x.title)).length === n, n, { timeout: 15000 }), overCal = () => p.evaluate(() => [document.querySelector('.sc.on').id, ...Array.from(document.querySelectorAll('#oot-pay-split, .ov.on:not(.oot-docked), .oot-sheet-ov')).filter((e) => e.getClientRects().length).map((e) => e.id || e.className)]);
  await told(1); await pause(p, 600); assert.deepEqual(await overCal(), ['sc-cal'], 'the report has come, and nothing is over the Calendar');
  // The leader reads it where it is said, in Needs my attention; Review it goes to Pay, with the payout beside the log under it.
  await tab(jo, 'home'); await p.click('.bb-bell'); await p.waitForSelector('#oot-notice-sheet'); assert.match(await text(p, '#oot-notice-sheet'), /Jo Marsh says the .* payout is wrong[\s\S]*I brought the PA/);
  await p.locator('#oot-notice-sheet button', { hasText: 'Review it' }).first().click(); await p.waitForSelector('#oot-pay-corr'); assert.match(await text(p, '#oot-pay-corr .pe-quote'), /I brought the PA/); assert.equal(await p.locator('#sc-pay.on #oot-pay-split.oot-docked .ps-row').count(), 5);
  await p.goBack(); await p.waitForSelector('#oot-pay-corr', { state: 'detached' }); await tab(p, 'cal');
  await tab(jo, 'pay'); await openLog(jo); await jo.locator('#pl .pay-log-row').first().click(); await jo.click('#pay-pane .pe-report-withdraw'); await jo.click('#app-confirm-ok'); await told(0); await pause(p, 600); assert.deepEqual(await overCal(), ['sc-cal'], 'nor when it is taken back');
  await tab(p, 'pay'); await openLog(p); await p.locator('#pl .pay-log-row').first().click(); await p.waitForSelector('#pay-pane .ps-row', { timeout: 10000 }); assert.equal(await p.locator('#pay-pane .ps-row').count(), 5);
  // A photo that comes late takes the place of the initials by itself. (Shortcut: the photos are forgotten, and made slow, from here.)
  await p.evaluate(() => { const M = window.OOT_MEDIA, was = window.__slowPics = M.loadRendition; _ootBrand.portraits = {}; _ootBrand.loading = {}; M.loadRendition = (...x) => new Promise((r) => setTimeout(r, 1500)).then(() => was(...x)); rPay(); });
  assert.equal(await p.locator('#pay-pane .pp-face img').count(), 0, 'initials while the photos are on their way');
  await p.waitForFunction(() => document.querySelectorAll('#pay-pane .pp-face img').length === 5, null, { timeout: 15000 }); await p.evaluate(() => { window.OOT_MEDIA.loadRendition = window.__slowPics; });
  await p.locator('#pl .pay-log-row').nth(1).click(); await pause(p); assert.equal(await payRow(p), await openPay(p)); assert.equal(await p.locator('.oot-sheet-ov, .oot-action-backdrop').count(), 0, 'beside the log, not over it');
  for (const [who, q] of [['', p], ['musician-', jo]]) {
    for (const [w, h] of SIZES) for (const l of [false, true]) {
      await size(q, w, h); await light(q, l); await pause(q, 200);
      const s = await q.evaluate(() => {
        const b = (z) => { const r = document.querySelector(z).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
        const vis = (z) => Array.from(document.querySelectorAll(z)).filter((e) => e.getClientRects().length), body = document.querySelector('#pay-pane .pp-body');
        return { log: b('#pay-body'), pane: b('#oot-pay-split .oot-sheet-card'), cnt: b('#cnt'), wide: body.scrollWidth - body.clientWidth,
          small: vis('#sc-pay button').map((e) => { const r = e.getBoundingClientRect(); return [e.getAttribute('aria-label') || e.textContent, Math.round(r.width), Math.round(r.height)]; }).filter((x) => x[1] < 44 || x[2] < 44),
          cut: vis('#pay-pane :is(button:not(.oot-trash, .oot-close), b, .ps-who, .ps-st, .onb-muted), #pl .pay-log-row > div > div').filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).map((e) => e.textContent || e.className) };
      });
      const at = who + w + ' x ' + h + (l ? ' light' : ' dark') + ' ' + JSON.stringify(s);
      if (w > h) assert.ok(s.log.r <= s.pane.l + 1 && s.pane.r <= s.cnt.r && s.pane.b <= s.cnt.b && s.pane.l - s.log.r < 30, 'beside each other: ' + at);
      else assert.ok(s.log.r - s.log.l > w - 30 && s.pane.l > 0 && s.pane.r < w && s.pane.t >= 0 && s.pane.b <= h, 'upright: the log has the page, the payout is over it: ' + at);
      assert.deepEqual([s.small, s.cut, s.wide], [[], [], 0], at); const ink = await q.evaluate(() => Math.max(...getComputedStyle(document.querySelector('#pl [data-pay-net]')).color.match(/\d+/g).slice(0, 3).map(Number))); assert.ok(l ? ink < 100 : ink > 200, 'the log\'s amounts can be read ' + ink + ' ' + at); await shot(q, 'pay-' + who + w + 'x' + h + (l ? '-light' : ''));
    }
    await light(q, false); await size(q, 1194, 834);
  }
  await jo.locator('#pl .pay-log-row').nth(1).click(); await pause(jo);   // she is reading an older one
  // Split a gig's pay: it is the payout that is open. Mark one paid, then the rest; the bandmate's own screen follows.
  await p.click('#pay-actions .ab'); await p.click('#oot-pay-kind .pay-new-split'); await p.waitForSelector('#oot-pay-new #pgig', { state: 'visible' }); await p.selectOption('#pgig', ''); await p.fill('#pv', 'Quayside Winter Garden'); await p.fill('#pg', '500'); await p.fill('#pe', '50'); await shot(p, 'pay-new');
  await p.click('#pf .ps-actions .onb-primary'); await p.waitForFunction(() => document.querySelectorAll('#pl .pay-log-row').length === 5, null, { timeout: 10000 }); await pause(p, 500);
  assert.deepEqual([await openPay(p), await payRow(p)], ['Quayside Winter Garden', 'Quayside Winter Garden']); assert.deepEqual(await p.locator('#pay-pane .pp-sums b').allInnerTexts(), ['$500.00', '\u2212 $50.00', '$450.00']);
  assert.match(await text(p, '#pay-pane .pp-line'), / · 4 to pay$/); assert.equal(await p.locator('#pay-pane .ps-mark').count(), 4, 'everyone but the one paying'); await shot(p, 'pay-owed');
  await jo.waitForFunction(() => /Quayside/.test(document.querySelector('#pay-pane .pp-head').textContent) === false && document.querySelectorAll('#pl .pay-log-row').length === 5, null, { timeout: 10000 });
  assert.notEqual(await openPay(jo), 'Quayside Winter Garden', 'the payout she tapped into stays open'); await jo.locator('#pl .pay-log-row', { hasText: 'Quayside' }).click(); await pause(jo); assert.match(await text(jo, '#pay-pane'), /\$90\.00[\s\S]*Owed \$90\.00/); await shot(jo, 'pay-musician-owed');
  await p.locator('#pay-pane .ps-row', { hasText: 'Jo Marsh' }).locator('.ps-mark').click(); await p.click('#oot-pay-mark .pm-go'); await p.waitForFunction(() => document.querySelectorAll('#pay-pane .ps-mark').length === 3, null, { timeout: 10000 }); assert.match(await text(p, '#pl .pay-log-row.sel'), /3 to pay/);
  await jo.waitForFunction(() => /Paid/.test(document.querySelector('#pay-pane .ps-right').textContent), null, { timeout: 10000 });
  await p.click('#pay-pane .ps-markall'); await p.locator('#oot-pay-mark .pm-go, #oot-pay-mark .pm-yes').first().click(); await p.waitForFunction(() => !document.querySelector('#pay-pane .ps-mark'), null, { timeout: 10000 }); await pause(p, 500); assert.match(await text(p, '#pl .pay-log-row.sel'), /All paid/);
  // A musician says something is wrong; the leader edits the payout, from the page, and it stays open.
  await jo.click('#pay-pane .pe-report-open'); await jo.fill('#pe-rep-note', 'We agreed on parking money'); await jo.click('#oot-pay-problem .pe-rep-send'); await jo.waitForFunction(() => /You reported/.test(document.querySelector('#pay-pane').textContent), null, { timeout: 10000 }); await shot(jo, 'pay-reported');
  await p.click('#pay-pane .ps-edit'); await p.waitForSelector('#oot-pay-new #pg', { state: 'visible' }); await pause(p); assert.equal(await openPay(p), 'Quayside Winter Garden', 'still there, under the form'); await p.click('#oot-pay-new .ps-close'); await pause(p, 500); assert.equal(await p.locator('#oot-pay-new').count(), 0); assert.equal(await openPay(p), 'Quayside Winter Garden');
  // A phone's window: the payout is the sheet it is on a phone; closing it is Pay as a phone has it; wide again, beside the log.
  await windowOn(p, 507, 700, 1194, 834); await pause(p); assert.equal(await p.locator('body > #oot-pay-split.oot-sheet-ov').count(), 1); await p.goBack(); await pause(p, 500);
  assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('#oot-pay-split, #pay-pane, #pay-log-head').length, document.getElementById('pl').getClientRects().length, document.querySelector('.sc.on').id]), [0, 0, 'sc-pay']);
  await windowOn(p, 1194, 834, 1194, 834); await pause(p); assert.equal(await openPay(p), '', 'closed there, closed here'); assert.deepEqual(await logOpen(p), [false, false]);
  // The menu doesn't offer the log that is on the page; Find anything goes to it.
  await p.click('#pay-menu-btn'); await pause(p); assert.equal(await p.locator('.pay-menu-log').count(), 0); await p.goBack(); await pause(p, 500);
  await tab(p, 'home'); await p.click('#home-menu-btn'); await p.click('#home-menu-popup .oot-find-entry'); await pause(p, 600); await p.locator('#oot-find input:visible').first().fill('pay log'); await pause(p, 700); assert.match(await text(p, '#oot-find'), /Pay → Pay log/); await p.locator('#oot-find .fnd-res[data-f="pay-log"] .fnd-go').click(); await p.waitForSelector('#pl .oot-find-spot', { timeout: 8000 });
  // Take it back out: nothing is open in its place, and it leaves the bandmate's screen.
  await p.locator('#pl .pay-log-row', { hasText: 'Quayside' }).click(); await pause(p); await p.click('#pay-pane .oot-trash'); await p.waitForSelector('#app-confirm .ps-undo-pm-box'); await p.check('#app-confirm .ps-undo-pm-box'); await p.click('#app-confirm-ok');
  await p.waitForFunction(() => document.querySelectorAll('#pl .pay-log-row').length === 4, null, { timeout: 10000 }); await pause(p); assert.deepEqual([await openPay(p), await payRow(p)], ['', '0 rows']);
  await p.locator('#pl .pay-log-row').first().click(); await pause(p, 500); await p.click('#pay-pane .ps-close'); await pause(p); assert.equal(await openPay(p), '', 'its ✕'); await p.locator('#pl .pay-log-row').first().click(); await pause(p, 500); assert.ok(await openPay(p)); await p.goBack(); await pause(p, 500); assert.deepEqual([await openPay(p), await p.evaluate(() => document.querySelector('.sc.on').id)], ['', 'sc-pay'], 'and Back close it');
  await jo.waitForFunction(() => document.querySelectorAll('#pl .pay-log-row').length === 4 && !/Quayside/.test(document.getElementById('sc-pay').textContent), null, { timeout: 10000 });
  await p.goBack(); await pause(p, 500); assert.equal(await p.evaluate(() => document.querySelector('.sc.on').id), 'sc-home', 'then Back leaves Pay');
  assert.deepEqual(pageErrors.splice(0), [], 'no page errors');
});

/** A window over the page: whole, inside the screen, nothing cut sideways, its Save in sight without scrolling. */
async function windowFits(p, card, save, at) {
  const c = await rect(p, card), s = await rect(p, save), v = await p.evaluate(() => ({ width: innerWidth, height: innerHeight })); assert.ok(c.l >= 0 && c.r <= v.width && c.t >= 0 && c.b <= v.height + 1, at + ' the window ' + JSON.stringify(c)); assert.ok(s && s.t >= c.t && s.b <= c.b + 1, at + ' its Save ' + JSON.stringify(s));
  assert.deepEqual(await p.evaluate((q) => { const e = document.querySelector(q), edge = e.getBoundingClientRect().left + e.clientLeft + e.clientWidth; return e.scrollWidth <= e.clientWidth ? [] : [e.scrollWidth - e.clientWidth, ...Array.from(e.querySelectorAll('*')).filter((x) => x.getBoundingClientRect().right > edge + 0.5).map((x) => x.id || x.className || x.tagName)]; }, card), [], at + ' nothing wider than the window'); const f = await faults(p, card); if (f.length) await shot(p, 'FAULT-' + at.replace(/ /g, '')); assert.deepEqual(f, [], at);
}
test('TA20 windows on a tablet: a song from a setlist, a new song, a new gig, Edit gig and a contact, whole at every size, and with the keyboard up', { timeout: 600000 }, async () => {
  const p = pat, all = async (name, card, save, box) => {
    for (const [w, h] of [...SIZES, [1194, 480]]) for (const l of [false, true]) { await (h === 480 ? windowOn(p, w, h, 1194, 834) : size(p, w, h)); await light(p, l); if (h === 480) await p.locator(box).first().focus(); await pause(p, 200); await windowFits(p, card, save, name + ' ' + w + ' x ' + h + (l ? ' light' : '')); await shot(p, 'win-' + name + '-' + w + 'x' + h + (l ? '-light' : '')); }
    await light(p, false); await size(p, 1194, 834);
  };
  await size(p, 1194, 834); await tab(p, 'sets'); await p.click('#sll .slc:has-text("Pier Street Set")'); await pause(p); await p.locator('#sl-pane .setlist-expanded-song .setlist-expanded-info').first().click(); await p.waitForSelector('body > #song-info-modal.on'); await pause(p, 400); await all('song', '#song-info-modal .mo', '#si-save-btn', '#si-key'); await p.goBack(); await pause(p, 500);
  await tab(p, 'songs'); await p.click('#songs-menu-btn'); await p.locator('.oot-action-sheet .ss-add').click(); await p.waitForSelector('#song-info-modal.on #si-title-edit'); await pause(p, 400); await all('song-new', '#song-info-modal .mo', '#si-save-btn', '#si-title-edit'); await p.goBack(); await pause(p, 600); await p.click('.oot-action-sheet .songs-sheet-x'); await pause(p);   // the menu it came from is back, as on a phone
 
  // A form left scrolled down opens at its top the next time, and stays put while it is drawn again.
  const card = p.locator('#gig-detail-modal .mo'), down = () => card.evaluate((e) => { e.scrollTop = 9999; return e.scrollTop; }), at = () => card.evaluate((e) => e.scrollTop);
  await tab(p, 'cal'); await size(p, 1194, 700);
  for (const [type, first, next] of [['gig', '#gd-name', 'gig'], ['gig', '#gd-name', 'rehearsal'], ['rehearsal', '#rh-date', 'gig']]) {
    const open = async (k) => { await tapDay(p, 22); await p.click('#cal-drawer button[data-type="' + k + '"]'); await p.waitForSelector('#gig-detail-modal.on ' + (k === 'gig' ? '#gd-name' : '#rh-date')); await pause(p, 400); };
    await open(type); if (await down() === 0) assert.notEqual(type, 'gig', 'the gig form is longer than its window here');
    const y = await at(); await p.evaluate(() => opM('gig-detail-modal')); assert.equal(await at(), y, 'drawn again while open: it stays where it was');
    await p.goBack(); await pause(p, 500); await open(next); assert.equal(await at(), 0, next + ' opens at its top after ' + type + ' was left at ' + y); await p.goBack(); await pause(p, 500);
  }
  await size(p, 1194, 834); await tapDay(p, 22); await p.click('#cal-drawer button[data-type="gig"]'); await p.waitForSelector('#gig-detail-modal.on #gd-name'); await pause(p, 400); await all('gig-new', '#gig-detail-modal .mo', '#gd-body button.sb', '#gd-name');
  // Payment terms opened, each way of being paid: nothing in it lies over anything else, and its words have room.
  await p.click('#gd-body .oot-pt .pt-add'); await pause(p);
  for (const [w, h] of [[1194, 834], [834, 1194], [1024, 768]]) for (const fee of ['Flat', 'Each', 'Door %', 'No fee']) {
    await size(p, w, h); await p.locator('#gd-body .pt-fee button', { hasText: fee }).click(); if (fee === 'No fee') assert.equal(await p.locator('#gd-body .pt-bal').isVisible(), false, 'no fee: nothing to be paid, so no balance to choose'); else await p.locator('#gd-body .pt-bal button', { hasText: 'Net' }).click(); await pause(p, 150);
    const bad = await p.evaluate(() => {
      const seen = Array.from(document.querySelectorAll('#gd-body .oot-pt :is(.pt-lbl, .pt-hint, .pt-seg button, .r366-gig-edit-field, .pt-ownrow, .pt-remove)')).filter((e) => e.getClientRects().length).map((e) => ({ n: (e.className + ' ' + e.textContent).slice(0, 60), e, b: e.getBoundingClientRect() })), out = [];
      seen.forEach((x, i) => seen.slice(i + 1).forEach((y) => { if (!x.e.contains(y.e) && !y.e.contains(x.e) && x.b.left < y.b.right - 1 && y.b.left < x.b.right - 1 && x.b.top < y.b.bottom - 1 && y.b.top < x.b.bottom - 1) out.push(x.n + ' | ' + y.n); }));
      const own = document.querySelector('#gd-body .pt-ownrow span').getBoundingClientRect(); if (own.width && own.width < 300) out.push('Show each player their own pay has ' + Math.round(own.width) + ' px');
      return out;
    });
    assert.deepEqual(bad, [], 'payment terms, ' + fee + ', ' + w + ' x ' + h);
  }
  await size(p, 1194, 834); await p.locator('#gd-body .pt-fee button', { hasText: 'Flat' }).click(); await p.locator('#gd-body .pt-bal').scrollIntoViewIfNeeded(); await shot(p, 'win-gig-terms');
  // Booked with the keyboard up, from the button in the heading; it is the gig that is open beside the month.
  await windowOn(p, 1194, 480, 1194, 834); await p.fill('#gd-name', 'Breakwater Night'); await p.fill('#gd-venue', 'The Breakwater'); await p.click('#gd-body button.sb'); await p.waitForFunction(() => !document.querySelector('#gig-detail-modal.on')); await size(p, 1194, 834); await pause(p, 500); assert.match(await text(p, '#cal-drawer'), /Breakwater Night/);
  await jo.waitForFunction(() => events.some((e) => e.title === 'Breakwater Night'), null, { timeout: 10000 });
  await p.click('#cal-drawer .r366-gig-hero .oot-detail-kebab'); await p.click('#detail-action-sheet >> text=Edit gig'); await p.waitForSelector('#gig-detail-modal.on #gd-name'); await pause(p, 500); await all('gig-edit', '#gig-detail-modal .mo', '#r366-gig-save', '#gd-name');
  // The heading: its words are not a button, and ⋮ and × are each their own.
  assert.deepEqual(await p.evaluate(() => { const hit = (q) => { const r = document.querySelector(q).getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('button'); return x ? (x.classList.contains('oot-detail-kebab') ? 'menu' : x.classList.contains('oot-close') ? 'close' : x.className) : ''; }, m = '#gig-detail-modal .moh '; return [hit(m + '.mot'), hit(m + '.oot-detail-kebab'), hit(m + '.oot-close')]; }), ['', 'menu', 'close']);
  await p.goBack(); await pause(p, 600); await J.closeOverlays(p); assert.equal(await p.locator('#gig-detail-modal.on').count(), 0);   // the menu Edit gig came from is back, as on a phone
  await tab(p, 'band'); await p.click('#contacts-pill'); await p.click('#contacts-add-btn button'); await p.waitForSelector('#contact-modal.on #ct-name'); await pause(p, 400); await all('contact', '#contact-modal .ct-card', '#contact-save-btn', '#ct-name'); await p.goBack(); await pause(p, 400);
  assert.deepEqual(pageErrors.splice(0), [], 'no page errors');
});

test('TA21 Help on a tablet: a topic\'s lessons beside the topics, one playing there with the topic\'s others, search, Back, and another tab', { timeout: 300000 }, async () => {
  const p = jo, playing = () => p.evaluate(() => { const e = document.querySelector('#oot-help .hlp-player'); return e && !e.hidden ? e.querySelector('.hlp-ptitle').textContent : ''; }), openT = () => p.evaluate(() => Array.from(document.querySelectorAll('#oot-help .hlp-tbtn[aria-expanded="true"]')).map((e) => e.id).join());
  const fits = async (at) => { const left = await rect(p, '#oot-help .hlp-top'), pane = await rect(p, '#oot-help .hlp-player:not([hidden]), #oot-help .hlp-panel:not([hidden])'), page = await rect(p, '#cnt'); assert.ok(left.r < pane.l && pane.r <= page.r && pane.t >= page.t && pane.b <= page.b, at + ' ' + JSON.stringify([left, pane, page])); assert.deepEqual(await faults(p, '#oot-help'), [], at); };
  await size(p, 1194, 834); await tab(p, 'songs'); await tab(p, 'home'); await p.click('#home-menu-btn'); await p.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click(); await p.waitForSelector('#oot-help.hlp-in'); await pause(p, 400);
  assert.match(await openT(), /^hlp-t-\w+$/, 'one topic is open without a tap'); await p.click('#hlp-t-gigs'); assert.equal(await openT(), 'hlp-t-gigs'); await p.click('#hlp-t-gigs'); assert.equal(await openT(), 'hlp-t-gigs', 'a second tap leaves it open');
  const first = await p.locator('#hlp-p-gigs .hlp-item b').first().innerText();
  for (const mode of ['list', 'playing']) {
    if (mode === 'playing') { await p.locator('#hlp-p-gigs .hlp-vtile').first().click(); await pause(p, 600); assert.equal(await playing(), first); assert.ok(await p.locator('#oot-help .hlp-mrow').count() >= 1); assert.equal(await p.locator('#oot-help .hlp-mrow', { hasText: first }).count(), 0, 'the others, not itself'); }
    for (const [w, h] of SIZES) for (const l of [false, true]) { await size(p, w, h); await light(p, l); await pause(p, 200); const at = 'Help ' + mode + ' ' + w + ' x ' + h + (l ? ' light' : ''); await fits(at); await shot(p, 'help-' + mode + '-' + w + 'x' + h + (l ? '-light' : ''));
      if (mode === 'playing') { const v = await rect(p, '#oot-help .hlp-video'), a = (v.r - v.l) / (v.b - v.t); assert.ok(Math.abs(a - 824 / 1780) < 0.02 && v.b - v.t > (w > h ? 0.75 : 0.6) * h * 0.8, at + ' the whole video, large ' + JSON.stringify(v)); } }
    await light(p, false); await size(p, 1194, 834);
  }
  // The next one from beside it; Back is the list, then Help closes; a phone's window has the phone's player.
  const more = await p.locator('#oot-help .hlp-mrow b').first().innerText(); await p.locator('#oot-help .hlp-mrow').first().click(); await pause(p, 400); assert.equal(await playing(), more); assert.equal(await openT(), 'hlp-t-gigs');
  await windowOn(p, 480, 834, 1194, 834); await pause(p); assert.equal(await playing(), more); assert.deepEqual([await p.locator('#oot-help .hlp-back').isVisible(), await p.locator('#oot-help :is(.hlp-about, .hlp-phead)').count(), await p.locator('#oot-help.hlp-in').count()], [true, 0, 0]); await windowOn(p, 1194, 834, 1194, 834); await pause(p); assert.ok(await p.locator('#oot-help .hlp-about').isVisible());
  await p.goBack(); await pause(p, 400); assert.equal(await playing(), ''); assert.equal(await p.locator('#hlp-p-gigs').isVisible(), true);
  // Found lessons are beside the topics too; nothing found says so.
  await p.locator('#hlp-p-gigs .hlp-vtile').first().click(); await pause(p, 300); await p.fill('#hlp-find-input', 'venmo'); await pause(p, 500); assert.equal(await playing(), ''); await fits('Help searched'); await shot(p, 'help-found');
  await p.fill('#hlp-find-input', 'app version'); await pause(p, 400); assert.ok(await p.locator('#oot-help .hlp-ff:visible').count() >= 1, 'no lesson, but a place in the app'); assert.equal(await p.locator('#oot-help .hlp-nofind').isVisible(), false); await shot(p, 'help-found-app'); await p.fill('#hlp-find-input', 'zzqq'); await pause(p, 400); assert.equal(await p.locator('#oot-help .hlp-panel:visible').count(), 0); assert.equal(await p.locator('#oot-help .hlp-nofind').isVisible(), true); await shot(p, 'help-none'); await p.fill('#hlp-find-input', ''); await pause(p, 300); await fits('Help again');
  await p.click('#tb-songs'); await pause(p, 600); assert.deepEqual([await p.locator('#oot-help').count(), await p.evaluate(() => document.querySelector('.sc.on').id)], [0, 'sc-songs'], 'another tab: Help goes');
  await tab(p, 'home'); await p.click('#home-menu-btn'); await p.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click(); await p.locator('#oot-help .hlp-panel:visible .hlp-vtile').first().click(); await pause(p, 300); await p.click('#oot-help .hlp-close'); await pause(p, 700); assert.equal(await p.locator('#oot-help').count(), 0, '× leaves Help, from a lesson too'); await J.closeOverlays(p);
  assert.deepEqual(pageErrors.splice(0), [], 'no page errors');
});

test('TA22 the screens before a band is open, whole at every size and with the keyboard up: welcome, sign in, a new account, Create my band', { timeout: 300000 }, async () => {
  const s = await J.phone('door', [], INIT, opts(1194, 834)), p = s.page, card = '#oot-onboard .onb-card';
  const at = async (state, up) => { await J.waitOnb(p, state); await pause(p, 400);
    for (const [w, h] of [...SIZES, ...(up ? [[1194, 480]] : [])]) for (const l of [false, true]) { await (h === 480 ? windowOn(p, w, h, 1194, 834) : size(p, w, h)); await light(p, l); await pause(p, 120); const n = state + ' ' + w + ' x ' + h + (l ? ' light' : ''), c = await rect(p, card), b = await rect(p, '#oot-onboard .onb-primary');
      assert.ok(Math.abs((c.l + c.r) / 2 - w / 2) < 8 && c.r - c.l <= (h === 480 ? 641 : state === 'create-account' && h <= 800 ? 581 : 481), n + ' centred ' + JSON.stringify(c)); assert.ok(b.t >= 0 && b.b <= h, n + ' its button is in sight ' + JSON.stringify(b)); if (h !== 480) assert.ok(c.t >= 0 && (c.b <= h || h <= 768), n + ' whole ' + JSON.stringify(c)); await shot(p, 'door-' + state + '-' + w + 'x' + h + (l ? '-light' : '')); assert.deepEqual(await faults(p, card, '[type=checkbox]'), [], n); }
    await light(p, false); await size(p, 1194, 834); };
  await p.goto(J.appUrl()); await at('welcome'); await p.click('.onb-go-signin'); await at('sign-in', true); await p.click('.onb-switch'); await at('create-account', true);
  await windowOn(p, 1194, 480, 1194, 834); await J.createAccount(p, 'Jamie Cole', 'jamie-door@example.com'); await size(p, 1194, 834); await at('create-band', true); await windowOn(p, 1194, 480, 1194, 834); await p.fill('.onb-band-name', 'Copper Lane'); await p.click('.onb-create-band'); await J.homeShows(p, 'Copper Lane'); await size(p, 1194, 834);
  await s.ctx.close(); assert.deepEqual(pageErrors.splice(0), [], 'no page errors');
});

/** What is in front: the tab, any window over it, and where the keyboard is (read-only). */
const still = (p) => p.evaluate(() => {
  const a = document.activeElement, seen = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  return { tab: document.querySelector('.sc.on').id, over: Array.from(document.querySelectorAll('.ov.on:not(.oot-docked), .oot-sheet-ov, .oot-action-backdrop, #oot-help, #app-confirm')).filter(seen).map((e) => e.id || e.className), focus: a && a !== document.body ? a.id || a.className : '', text: a && 'value' in a ? a.value : '' };
});
test('TA23 news while something else is in front: no pane draws itself over it, takes the keyboard or loses what was typed', { timeout: 420000 }, async () => {
  const p = pat; await size(p, 1194, 834); await size(jo, 1194, 834);
  const say = async (from, to, words) => { await tab(from, 'chat'); await from.click('#chat-threads .chat-band-row .chat-thread-open'); await from.fill('#cin', words); await from.click('#send-btn'); await to.waitForFunction((w) => msgs.some((m) => m.txt === w), words, { timeout: 15000 }); };
  const setSong = async (from, to, title, box, val) => { await tab(from, 'songs'); await tapSong(from, title); await from.fill(box, val); await from.click('#si-save-btn'); await to.waitForFunction(([n, f, v]) => { const s = library.find((x) => x.title === n); return s && String((songDetails[String(s.id)] || {})[f] || s[f] || '') === v; }, [title, box.slice(4), val], { timeout: 15000 }); };

  // The gig TA20 books, when this test runs on its own.
  if (!(await p.evaluate(() => events.some((e) => e.title === 'Breakwater Night')))) { await tab(p, 'cal'); await tapDay(p, 22); await p.click('#cal-drawer button[data-type="gig"]'); await p.waitForSelector('#gig-detail-modal.on #gd-name'); await pause(p, 400); await p.fill('#gd-name', 'Breakwater Night'); await p.fill('#gd-venue', 'The Breakwater'); await p.click('#gd-body button.sb'); await jo.waitForFunction(() => events.some((e) => e.title === 'Breakwater Night'), null, { timeout: 15000 }); await pause(p, 500); }
  // The musician: a page left open in every tab, a song half changed, and a message half written in front.
  await tab(jo, 'songs'); await tapSong(jo, 'Harbor Lights'); await jo.fill('#si-bpm', '133');
  await tab(jo, 'cal'); await tapDay(jo, 22); assert.match(await text(jo, '#cal-drawer'), /Breakwater Night/);
  await tab(jo, 'sets'); await jo.click('#sll .slc:has-text("NYE Countdown Set")'); await pause(jo); const songsWere = await jo.locator('#sl-pane .setlist-expanded-song').count();
  await tab(jo, 'band'); await jo.locator('#ml [data-mid]', { hasText: 'Sam Okafor' }).first().click({ position: { x: 200, y: 20 } }); await pause(jo); assert.equal(await openMate(jo), 'Sam Okafor');
  await tab(jo, 'pay'); await openLog(jo); await jo.locator('#pl .pay-log-row').first().click(); await jo.waitForSelector('#pay-pane .ps-row');
  await tab(jo, 'chat'); await jo.click('#chat-threads .chat-band-row .chat-thread-open'); await jo.fill('#cin', 'Half a thought'); const was = await still(jo); assert.equal(was.focus, 'cin');
  // The leader changes something for every tab.
  await setSong(p, jo, 'Harbor Lights', '#si-key', 'F'); assert.deepEqual(await still(jo), was, 'a song');
  await tab(p, 'cal'); await tapDay(p, 22); await p.click('#cal-drawer .r366-gig-hero .oot-detail-kebab'); await p.click('#detail-action-sheet >> text=Edit gig'); await p.waitForSelector('#gig-detail-modal.on #gd-name'); await p.fill('#gd-street', '9 Slip Road'); await p.click('#r366-gig-save'); await p.click('#oot-edit-review .er-save'); await p.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'));
  await jo.waitForFunction(() => JSON.stringify(gigDetails).includes('9 Slip Road'), null, { timeout: 15000 }); await pause(jo, 400); assert.deepEqual(await still(jo), was, 'a gig');
  await tab(p, 'sets'); await p.click('#sll .slc:has-text("NYE Countdown Set")'); await pause(p); await p.click('#sl-pane .sl-add-song'); await p.waitForSelector('#picker-list .pk-t'); await p.locator('#picker-list > div:not(:has(.pk-in))').first().click(); await p.click('#song-picker > button.sb');
  await jo.waitForFunction((n) => sets.find((s) => s.name === 'NYE Countdown Set').songs.filter((x) => !_ootIsBreak(x)).length > n, songsWere, { timeout: 15000 }); await pause(jo, 400); assert.deepEqual(await still(jo), was, 'a setlist');
  await tab(p, 'band'); await p.click('#contacts-pill'); await p.click('#contacts-add-btn button'); await p.fill('#ct-name', 'Nell Faro'); await p.click('#contact-save-btn'); await jo.waitForFunction(() => contacts.some((c) => c.name === 'Nell Faro'), null, { timeout: 15000 }); assert.deepEqual(await still(jo), was, 'a contact');
  await say(p, jo, 'Soundcheck moved'); await pause(jo, 500); assert.deepEqual(await still(jo), was, 'a message in the conversation being written in');
  // Lyrics brought in from Stage mode or a setlist ask for that song's page again. (Shortcut: asked for here directly.)
  await tab(jo, 'home'); const home = await still(jo); await jo.evaluate(() => showSongInfo(editingSongId)); await pause(jo); assert.deepEqual(await still(jo), home, 'the song beside the list stays in Songs');
  // A tap on that same song in a setlist still opens it there; a key saved there isn't undone by, and doesn't undo, the tempo half typed in Songs.
  await tab(p, 'songs'); await tapSong(p, 'Last Call'); const oldBpm = await p.inputValue('#si-bpm'), oldKey = await p.inputValue('#si-key'); await p.fill('#si-bpm', '141'); await p.fill('#si-key', 'Abm'); await tab(p, 'sets'); await p.click('#sll .slc:has-text("Pier Street Set")'); await pause(p);
  await p.locator('#sl-pane .setlist-expanded-song', { hasText: 'Last Call' }).locator('.setlist-expanded-info').click(); await p.waitForSelector('body > #song-info-modal.on'); await pause(p); assert.equal(await p.inputValue('#si-bpm'), oldBpm, 'as saved'); await p.fill('#si-key', 'Eb'); await p.click('#si-save-btn'); await p.waitForSelector('#song-info-modal.on', { state: 'hidden' });
  await tab(p, 'songs'); await pause(p); assert.deepEqual([await openSong(p), await p.inputValue('#si-bpm'), await p.inputValue('#si-key')], ['Last Call', '141', 'Eb'], 'the tempo still waits, the key is the one saved');
  await p.fill('#si-bpm', oldBpm); await p.fill('#si-key', oldKey); if (await p.locator('#si-save-btn').isEnabled()) await p.click('#si-save-btn'); await pause(p, 500);
  // Back in each tab: the news, and what was half done.
  await tab(jo, 'chat'); assert.equal(await jo.inputValue('#cin'), 'Half a thought'); assert.match(await text(jo, '#cmsgs'), /Soundcheck moved/); await jo.fill('#cin', '');
  await tab(jo, 'cal'); await tapDay(jo, 22); assert.match(await text(jo, '#cal-drawer'), /Breakwater Night[\s\S]*9 Slip Road/, 'the new address');
  await tab(jo, 'sets'); await pause(jo); assert.match(await openName(jo), /NYE Countdown Set/); assert.equal(await jo.locator('#sl-pane .setlist-expanded-song').count(), songsWere + 1);
  await tab(jo, 'band'); assert.equal(await openMate(jo), 'Sam Okafor'); await jo.click('#contacts-pill'); await pause(jo); assert.match(await text(jo, '#contacts-list'), /Nell Faro/);
  await tab(jo, 'songs'); await pause(jo); assert.deepEqual([await openSong(jo), await jo.inputValue('#si-bpm')], ['Harbor Lights', '133'], 'the tempo she was typing');
  await tapSong(jo, 'Last Call'); assert.equal(await asked(jo), 'Discard changes?'); await jo.click('#app-confirm-ok'); await pause(jo, 500); await tapSong(jo, 'Harbor Lights'); assert.equal(await jo.inputValue('#si-key'), 'F', 'the leader\'s key');

  // The leader: a window half filled in, or a new order not saved, while news comes in.
  let n = 90; const news = async () => { n++; await setSong(jo, p, 'Last Call', '#si-bpm', String(n)); await say(jo, p, 'News ' + n); await pause(p, 500); };
  const typing = async (name, box, words) => { await p.fill(box, words); const w = await still(p); assert.equal(w.text, words, name); await news(); assert.deepEqual(await still(p), w, name + ': as it was, the keyboard still there'); };
  await tab(p, 'cal'); await tapDay(p, 23); await p.click('#cal-drawer button[data-type="gig"]'); await p.waitForSelector('#gig-detail-modal.on #gd-name'); await typing('New gig', '#gd-name', 'Half a gig'); await p.goBack(); await pause(p); if (await asked(p)) await p.click('#app-confirm-ok'); await pause(p, 500);
  await tab(p, 'sets'); await p.click('#sll .slc:has-text("Pier Street Set")'); await pause(p); await p.locator('#sl-pane .setlist-expanded-song', { hasText: 'Last Call' }).locator('.setlist-expanded-info').click(); await p.waitForSelector('body > #song-info-modal.on'); await pause(p, 400);
  await typing('a song from a setlist, that same song changed', '#si-key', 'Bb'); await p.goBack(); await pause(p); if (await asked(p)) await p.click('#app-confirm-ok'); await pause(p, 500);
  await tab(p, 'band'); await p.click('#contacts-pill'); await p.click('#contacts-add-btn button'); await p.waitForSelector('#contact-modal.on #ct-name'); await typing('Add contact', '#ct-name', 'Half a name'); await p.goBack(); await pause(p); if (await asked(p)) await p.click('#app-confirm-ok'); await pause(p, 500);
  await tab(p, 'home'); await p.click('#home-menu-btn'); await p.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click(); await p.waitForSelector('#oot-help.hlp-in'); await pause(p, 400); await typing('Help', '#hlp-find-input', 'pay'); await p.click('#oot-help .hlp-close'); await pause(p, 400); await J.closeOverlays(p);   // Home's menu, where Help was opened, is back
  await tab(p, 'sets'); await p.click('#sll .slc:has-text("NYE Countdown Set")'); await pause(p); await p.click('#sl-pane .setlist-expanded-kebab'); await p.click('.songs-sheet-btn:has-text("Reorder songs")'); await p.waitForSelector('#ssl .sr'); await pause(p, 500);
  const order = () => p.evaluate(() => Array.from(document.querySelectorAll('#ssl .sr[data-song-id]')).map((r) => r.getAttribute('data-song-id')).join()), first = await order();
  const grip = await p.locator('#ssl .sr .grip').first().boundingBox(), third = await p.locator('#ssl .sr').nth(2).boundingBox(); await p.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2); await p.mouse.down(); await pause(p, 450);
  for (let i = 1; i <= 8; i++) { await p.mouse.move(grip.x + grip.width / 2, grip.y + (third.y + third.height - 4 - grip.y) * i / 8); await pause(p, 40); } await p.mouse.up(); await pause(p, 500);
  const moved = await order(); assert.notEqual(moved, first); await news(); assert.equal(await order(), moved, 'the new order while it is in front');
  await tab(p, 'home'); const h2 = await still(p); await news(); assert.deepEqual(await still(p), h2); await tab(p, 'sets'); await pause(p); assert.equal(await order(), moved, 'and after another tab'); assert.equal(await p.locator('#sl-save-order-icon').isVisible(), true, 'still not saved');
  await p.goBack(); await p.waitForSelector('#app-confirm', { state: 'visible' }); await p.click('#app-confirm-ok'); await pause(p, 500);
  assert.deepEqual(pageErrors.splice(0), [], 'no page errors');
});
// SET-TAP-REDRAW: the list of setlists is drawn anew whenever a bandmate's change arrives. A card pressed just before lost its
// click, so the setlist before it stayed open. Shortcuts: rSets() is called for some of the
// redraws (one is a bandmate's real save), touches are sent through the browser's own test channel, and the wait between
// press and release is the test's; deleting the pressed setlist, another band, a window over the list, other orders and a slow draw are put on that
// page only. What iPad's browser does with a finger is not proven here: this is Chromium.
test('TA24 Setlists: a card pressed while the list draws itself again opens, once, by mouse and by finger, tablet and phone', { timeout: 600000 }, async () => {
  const wrong = [], opens = {}, FEST = 'Harbor Fest Set', PIER = 'Pier Street Set', NYE = 'NYE Countdown Set', card = (n) => '#sll .slc:has-text("' + n + '")';
  const cdp = await jo.context().newCDPSession(jo);
  const down = async (how, x, y) => { if (how === 'mouse') { await jo.mouse.move(x, y); await jo.mouse.down(); } else await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); };
  const up = async (how) => { if (how === 'mouse') await jo.mouse.up(); else await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const open = (phone) => jo.evaluate((ph) => { const e = document.querySelector(ph ? '#sll .sl-open .sl-name' : '#sl-pane .sl-name'); return e ? e.innerText.trim() : ''; }, phone);
  await size(jo, 1194, 834); await tab(jo, 'sets');
  await jo.evaluate(() => { window.__draws = 0; const w = window.rSets; window.__rSets = w; window.rSets = function () { window.__draws++; for (const t = performance.now(); performance.now() - t < (window.__slow || 0);); return w.apply(this, arguments); }; });
  // The bandleader has a change ready to save: the real thing, once with a mouse and once with a finger.
  const ready = async () => { await tab(pat, 'sets'); await pat.click(card(NYE)); await pause(pat); await pat.click('#sl-pane .sl-add-song'); await pat.waitForSelector('#picker-list .pk-t'); await pat.locator('#picker-list > div:not(:has(.pk-in))').first().click(); };
  const redraws = { none: async () => {}, once: () => jo.evaluate(() => rSets()), twice: () => jo.evaluate(() => { rSets(); rSets(); }), 'a bandmate saves': async () => { await jo.evaluate(() => { window.__was = document.querySelector('#sll .slc'); }); await pat.click('#song-picker > button.sb'); await jo.waitForFunction(() => !window.__was.isConnected, null, { timeout: 15000 }); },
    'the window changes': async () => { await jo.evaluate(() => { window.__was = document.querySelector('#sll .slc'); }); await jo.setViewportSize({ width: 390, height: 844 });
      // Narrow first, seen by the page: on a busy machine the two changes reached it as one (1 time in 200), nothing had changed, and nothing was drawn again, rightly.
      await jo.waitForFunction(() => !document.documentElement.classList.contains('oot-tablet'), null, { timeout: 15000 }); await jo.setViewportSize({ width: 1194, height: 834 });
      // Both changes drawn, not the first alone: for a moment the window is wide and the page still laid out for a phone, and the pointer is over nothing (so nothing opens, rightly).
      await jo.waitForFunction(() => !window.__was.isConnected && document.documentElement.classList.contains('oot-tablet') && document.querySelector('#sl-pane .sl-name'), null, { timeout: 5000 }); } };
  // The New Year's gig, moved to another day as its bandleader does it: the form is filled in and Save tapped; the last tap is the answer to what Save asks.
  const moves = [], first = (n) => jo.waitForFunction((n) => { const c = document.querySelector('#sll .slc'); return c && c.innerText.includes(n); }, n, { timeout: 15000 });
  const gigForm = async (date) => {
    const was = await pat.evaluate(() => events.find((e) => /New Year/.test(e.title)).date); await tab(pat, 'home'); await tab(pat, 'cal'); await tapDay(pat, +was.slice(8));
    await pat.click('#cal-drawer .r366-gig-hero .oot-detail-kebab'); await pat.click('#detail-action-sheet >> text=Edit gig'); await pat.waitForSelector('#gig-detail-modal.on #gd-date'); await editorReady(pat); await pause(pat, 500); await pat.fill('#gd-date', date);
    await pat.locator('#gig-detail-modal button:visible', { hasText: /Save/ }).last().click(); await answer().waitFor({ timeout: 10000 }); await pause(pat, 400);
  };
  // Save asks how to tell the band first; the gig is saved with that answer.
  const answer = () => pat.locator('#oot-edit-review button:visible, #oot-gc button:visible').filter({ hasText: /without|Just save|Save only|Not now/i }).first();
  const gigTo = async (date) => { if (await pat.evaluate(() => events.find((e) => /New Year/.test(e.title)).date) !== date) { await gigForm(date); await answer().click(); await pause(pat, 900); } await jo.waitForFunction((d) => events.find((e) => /New Year/.test(e.title)).date === d, date, { timeout: 15000 }); };
  // The list as it is before a press: on a tablet a third setlist is open, so opening the wrong one of the two shows; on a phone none.
  const before = async (phone, name = FEST) => { await jo.evaluate(([ph, n]) => { window._ootShowPastSetlists = false; window._expandedSetlistId = ph ? null : String(sets.find((s) => s.name === n).id); rSets(); }, [phone, name]); await pause(jo, 700); };
  await jo.evaluate(() => { const P = window.OOT_SETLIST_PLAN, w = P.plan; window.__plan = w; P.plan = function () { const r = w.apply(this, arguments); if (window.__flip) r.order = [r.order[1], r.order[0]].concat(r.order.slice(2)); if (window.__drop) r.order = r.order.concat(r.order, r.order); return r; }; });
  for (const phone of [false, true]) {
    await size(jo, ...(phone ? [390, 844] : [1194, 834]));
    for (const how of ['mouse', 'finger']) for (const why of Object.keys(redraws)) {
      if (phone && why === 'the window changes') continue;
      if (why === 'a bandmate saves') await ready();
      await jo.evaluate(([ph, n]) => { window._expandedSetlistId = ph ? null : String(sets.find((s) => s.name === n).id); rSets(); }, [phone, NYE]); await pause(jo, 700);
      const b = await jo.locator(card(PIER)).first().boundingBox(), x = b.x + b.width * 0.6, y = b.y + b.height / 2, at = [phone ? 'phone' : 'tablet', how, why].join(', ');
      await down(how, x, y); await redraws[why](); const drawn = await jo.evaluate(() => window.__draws); await up(how); await pause(jo, 700);
      if (await open(phone) !== PIER) wrong.push(at + ': open is "' + (await open(phone)) + '"');
      // Opened once: the list is drawn after the release as often as for a plain tap (a bandmate's save can bring more of its own).
      const after = (await jo.evaluate(() => window.__draws)) - drawn, plain = opens[phone + how] || (opens[phone + how] = after);
      if (/once|twice/.test(why) && after !== plain) wrong.push(at + ': drawn ' + after + ' times after the release, a plain tap ' + plain);
      // The next tap is its own: on a phone it closes what the first one opened.
      if (phone && why === 'once') { const h = await jo.locator('#sll .expanded-setlist-header').boundingBox().catch(() => null); if (h) { await down(how, h.x + h.width / 2, h.y + 6); await up(how); await pause(jo, 500); if (await open(true) !== '') wrong.push(at + ': the next tap was swallowed'); } }
    }
    // Pressed, then slid away or held to scroll: not a tap, redraw or no redraw.
    await jo.evaluate(([ph, n]) => { window._expandedSetlistId = ph ? null : String(sets.find((s) => s.name === n).id); rSets(); }, [phone, NYE]); await pause(jo, 700);
    const b = await jo.locator(card(PIER)).first().boundingBox(); await down('mouse', b.x + 80, b.y + 20); await jo.evaluate(() => rSets()); await jo.mouse.move(b.x + 80, b.y + 60, { steps: 4 }); await up('mouse'); await pause(jo, 500);
    if (await open(phone) === PIER) wrong.push((phone ? 'phone' : 'tablet') + ': slid away, and it opened');
    // The bandleader moves a gig to an earlier day while the card is pressed, so the setlists change places: what was pressed
    // opens, not the one that lies there now. A finger that waits too (over half a second): the pressed one or none, never the other.
    for (const how of ['mouse', 'finger', 'finger, held']) {
      await gigTo('2026-12-31'); await before(phone);
      await gigForm('2026-12-17'); await first(PIER); const h = how.split(',')[0], at = (phone ? 'phone' : 'tablet') + ', ' + how + ', a gig moved';
      const c = await jo.locator(card(PIER)).first().boundingBox(), x = c.x + c.width * 0.6, y = c.y + c.height / 2, t0 = Date.now(); await down(h, x, y); await answer().click(); await first(NYE);
      if (how === 'finger, held') await pause(jo, 700); const held = Date.now() - t0;
      const under = await jo.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y).closest('.slc'); return e ? e.innerText.split('\n')[0] : ''; }, [x, y]);
      await up(h); await pause(jo, 700); const now = await open(phone); moves.push(at + ': held ' + held + ' ms, under it then "' + under + '", open "' + now + '"');
      if (!/NYE/.test(under)) wrong.push(at + ': the setlists did not change places, under it is "' + under + '"');
      if (now !== PIER && !(h === 'finger' && held > 500 && now === (phone ? '' : FEST))) wrong.push(at + ': open is "' + now + '"');
    }
    // What the list no longer has, or no longer shows, opens nothing; and a click never lands on what came to lie there instead.
    const none = phone ? '' : FEST; await gigTo('2026-12-31'); await first(PIER);   // the gig back on its day, so the other setlist lies under the pressed one
    for (const how of ['mouse', 'finger']) for (const [why, act, want, dx] of [
      ['the pressed setlist is deleted', () => { sets = sets.filter((s) => s.name !== 'Pier Street Set'); rSets(); }, [none]],   // the gig's "Needs setlist" row takes its place, or the next setlist when another gig's row is already there
      ['another band is opened', () => { window.__band = _ootBandIdNow; _ootBandIdNow = () => 'another'; window.__flip = true; rSets(); }, [none]],
      ['another tab is opened', () => { rSets(); go('chat', document.getElementById('tb-chat')); }, [none]],
      ['a window opens over it', () => { rSets(); const d = document.createElement('div'); d.id = 'zz-over'; d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#000c'; document.body.appendChild(d); }, [none]],
      ['drifted 12 px, others changed places', () => { window.__flip = true; rSets(); }, how === 'mouse' ? [none] : [none, PIER], 12],
      ['drawn between the release and the click', () => { document.addEventListener(window.__how === 'mouse' ? 'mouseup' : 'touchend', () => { window.__flip = true; rSets(); }, { once: true }); }, how === 'mouse' ? null : [PIER]],
    ]) {
      if (!want) continue;   // a mouse's click comes with its release: nothing fits between them
      const at = [phone ? 'phone' : 'tablet', how, why].join(', '); await tab(jo, 'sets'); await jo.evaluate((h) => { window.__how = h; window.__sets = sets; }, how); await before(phone);
      const c = await jo.locator(card(PIER)).first().boundingBox(), x = c.x + c.width * 0.6, y = c.y + c.height / 2; await down(how, x, y); await jo.evaluate(act);
      if (dx) { if (how === 'mouse') await jo.mouse.move(x + dx, y); else await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y }] }); }
      const under = await jo.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y), q = e && e.closest('.slc'); return q ? q.innerText.split('\n')[0] : e && e.closest('.oot-needsl') ? 'needs a setlist' : ''; }, [x, y]);
      if (/deleted/.test(why) && under !== 'needs a setlist' && !under.includes(NYE)) wrong.push(at + ': its gig\'s row or the other setlist should be under it, it is "' + under + '"');
      if (/another band|drifted/.test(why) && !under.includes(NYE)) wrong.push(at + ': the other setlist should be under it, it is "' + under + '"');
      await up(how); await pause(jo, 700);
      await jo.evaluate(() => { document.getElementById('zz-over')?.remove(); if (window.__band) { _ootBandIdNow = window.__band; window.__band = null; } window.__flip = false; sets = window.__sets; if (document.querySelector('.sc.on').id !== 'sc-sets') go('sets', document.getElementById('tb-sets')); rSets(); });
      const now = await open(phone); moves.push(at + ': open "' + now + '"'); if (!want.includes(now)) wrong.push(at + ': open is "' + now + '"');
    }
    // A slow phone: drawing the setlist takes over a second, so the browser's own click comes late. It still counts once.
    for (const how of ['mouse', 'finger']) {
      const at = [phone ? 'phone' : 'tablet', how, 'a slow draw'].join(', '); await before(phone); const c = await jo.locator(card(PIER)).first().boundingBox(), x = c.x + c.width * 0.6, y = c.y + c.height / 2;
      await down(how, x, y); await jo.evaluate(() => { rSets(); window.__slow = 1200; }); await up(how); await pause(jo, 2500); await jo.evaluate(() => { window.__slow = 0; });
      const now = await open(phone); moves.push(at + ': open "' + now + '"'); if (now !== PIER) wrong.push(at + ': open is "' + now + '"');
    }
    // A press that never ended here (let go outside the window), then a button used from the keyboard: the button's own, and no setlist opens.
    {
      const at = (phone ? 'phone' : 'tablet') + ', a leftover press, then the keyboard'; await before(phone); const c = await jo.locator(card(PIER)).first().boundingBox();
      await down('mouse', c.x + c.width * 0.6, c.y + c.height / 2); await jo.evaluate(() => rSets()); await jo.focus('#sll .sl-past-toggle'); await jo.keyboard.press('Enter'); await pause(jo, 500);
      const now = await open(phone), past = await jo.evaluate(() => !!window._ootShowPastSetlists); moves.push(at + ': open "' + now + '", past shown ' + past); if (now !== (phone ? '' : FEST) || !past) wrong.push(at + ': open is "' + now + '", past shown ' + past);
      await jo.mouse.move(5, 5); await up('mouse'); await jo.evaluate(() => { window._ootShowPastSetlists = false; rSets(); });
    }
    // A button in the list: pressed and drawn again where it was, it works; with a setlist in its place, that setlist doesn't open.
    for (const how of ['mouse', 'finger']) for (const moved of [false, true]) {
      if (how === 'mouse' && !moved) continue;   // a mouse sends no click for a button that is drawn anew, before and after this fix
      const at = [phone ? 'phone' : 'tablet', how, 'Show past setlists' + (moved ? ', a setlist in its place' : '')].join(', '); await before(phone, PIER); await jo.evaluate(() => { window._ootShowPastSetlists = false; rSets(); }); await pause(jo, 400);
      const c = await jo.locator('#sll .sl-past-toggle').boundingBox(), x = c.x + c.width / 2, y = c.y + c.height / 2; await down(how, x, y);
      await jo.evaluate((m) => { if (m) window.__drop = true; rSets(); }, moved); const under = await jo.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y).closest('.slc, .sl-past-toggle'); return e ? e.className : ''; }, [x, y]);
      if (/slc/.test(under) !== moved) wrong.push(at + ': under it is ' + under);
      await up(how); await pause(jo, 500); const now = await open(phone), past = await jo.evaluate(() => !!window._ootShowPastSetlists); moves.push(at + ': open "' + now + '", past shown ' + past);
      if (now !== (phone ? '' : PIER) || past !== !moved) wrong.push(at + ': open is "' + now + '", past shown ' + past);
      await jo.evaluate(() => { window.__drop = false; window._ootShowPastSetlists = false; rSets(); });
    }
  }
  await jo.evaluate(() => { window.OOT_SETLIST_PLAN.plan = window.__plan; window.rSets = window.__rSets; window._expandedSetlistId = null; }); await size(jo, 1194, 834); await gigTo('2026-12-31'); await size(pat, 1194, 834);
  console.log(moves.map((m) => '#   ' + m).join('\n')); assert.deepEqual(wrong, []); assert.deepEqual(pageErrors.splice(0), []);
});

// TABLET-568: what a bandleader found on a real Android tablet. The sizes are Chromium windows with Android's bars taken off, not a tablet.
const TABS568 = [[1280, 752, 1280, 800], [1180, 772, 1180, 820], [1024, 720, 1024, 768]];
const listAt = (p) => p.evaluate(() => Math.round(document.getElementById('library-list').scrollTop));
test('TA31 words typed in a song are kept when the tablet turned or its window grew after they were typed', { timeout: 240000 }, async () => {
  const p = pat, card = () => p.locator('#library-list .song-lib-card', { hasText: 'Harbor Lights' }).first().locator('.song-card-main'), notes = () => p.inputValue('#si-notes');
  for (const [n, w, h, sw, sh] of [['held upright', 800, 1232, 800, 1280], ['a narrow window', 507, 752, 1280, 800]]) {
    await windowOn(p, w, h, sw, sh); await tab(p, 'songs'); await pause(p, 400); await card().click(); await p.waitForSelector('#song-info-modal.on #si-notes'); await pause(p, 400); assert.equal(await notes(), '', n);
    await p.click('#si-notes'); await p.keyboard.type('Big unsaved words'); await windowOn(p, 1280, 752, 1280, 800); await pause(p, 400); assert.deepEqual([await openSong(p), await notes()], ['Harbor Lights', 'Big unsaved words'], n + ', then sideways');
    await tab(p, 'sets'); if (!(await p.locator('#sl-pane .setlist-expanded-song').count())) await p.click('#sll .slc:has-text("Pier Street Set")'); await pause(p); await p.locator('#sl-pane .setlist-expanded-song .setlist-expanded-info').first().click(); await p.waitForSelector('body > #song-info-modal.on'); await pause(p, 400); await p.goBack(); await pause(p, 500);
    await tab(p, 'songs'); await pause(p, 500); assert.deepEqual([await openSong(p), await notes()], ['Harbor Lights', 'Big unsaved words'], n + ': still there after a song from the setlist');
    // Upright again, closing it asks; discarded, it is as it was.
    await windowOn(p, 800, 1232, 800, 1280); await pause(p, 400); await p.goBack(); await pause(p, 400); assert.equal(await asked(p), 'Discard changes?'); await p.click('#app-confirm-ok'); await pause(p, 500); await card().click(); await pause(p, 500); assert.equal(await notes(), '', n + ': discarded'); await p.goBack(); await pause(p, 400);
  }
  await size(p, 1194, 834); assert.deepEqual(pageErrors.splice(0), []);
});
test('TA32 no words under a button: an open setlist at every width, a payout, Song details in twice the letters, the Calendar\'s heading', { timeout: 300000 }, async () => {
  const p = pat;
  for (const [w, h, sw, sh] of [[800, 1232, 800, 1280], [744, 1085, 744, 1133], [700, 1052, 700, 1100], [834, 1146, 834, 1194], [1280, 752, 1280, 800], [960, 552, 960, 600]]) for (const q of [p, jo]) {
    await windowOn(q, w, h, sw, sh); await tab(q, 'sets'); if (!(await q.locator('#sl-pane .setlist-expanded-song').count())) await q.click('#sll .slc:has-text("Pier Street Set")'); await pause(q, 500);
    assert.deepEqual(await faults(q, '#sl-pane'), [], 'the open setlist ' + w); if (q === p) await shot(q, 'set-head-' + w);
  }
  // Whatever the heading says, in whatever letters: a long gig and city, "3 songs not set to scroll yet", letters a third larger, a wider font.
  // No words touch Gig mode, the ⋮ or the room round them that takes their taps, and nothing runs off the side. (Shortcut: the words and
  // letters are put in on this page only.)
  const heads = [], GIGS = ['Pier Street Social · Pier Street Hall · Harbor City · Thu, Dec 31', 'The Grand Riverside Amphitheater and Event Center · Saint Bartholomew-by-the-Sea Township · Wed, Sep 30', 'Elks · Ada · Sat, May 1'];
  for (const [w, h, sw, sh] of [[700, 1052, 700, 1100], [744, 1085, 744, 1133], [768, 976, 768, 1024], [799, 1232, 799, 1280], [800, 1232, 800, 1280], [834, 1146, 834, 1194], [960, 552, 960, 600], [1280, 752, 1280, 800]]) {
    await windowOn(p, w, h, sw, sh); await tab(p, 'sets'); if (!(await p.locator('#sl-pane .setlist-expanded-song').count())) await p.click('#sll .slc:has-text("Pier Street Set")'); await p.waitForSelector('#sl-pane .sl-stage-go'); await pause(p, 300);
    heads.push(...await p.evaluate(([gigs, w]) => {
      const H = document.querySelector('#sl-pane>.sl-open'), was = H.cloneNode(true), bad = [], say = document.createElement('button');
      say.type = 'button'; say.className = 'sl-stage-say sl-stage-need'; say.textContent = '3 songs not set to scroll yet';
      const reach = (b) => { const r = b.getBoundingClientRect(), c = getComputedStyle(b), all = [r]; for (const z of ['::before', '::after']) { const q = getComputedStyle(b, z); if (q.content === 'none' || q.position !== 'absolute') continue; const n = [q.top, q.right, q.bottom, q.left].map(parseFloat), e = ['Top', 'Right', 'Bottom', 'Left'].map((x) => parseFloat(c['border' + x + 'Width'])); all.push({ left: r.left + e[3] + n[3], right: r.right - e[1] - n[1], top: r.top + e[0] + n[0], bottom: r.bottom - e[2] - n[2] }); } return all; };
      for (const how of ['', 'large', 'DejaVu Sans', 'serif']) for (const [i, g] of gigs.entries()) for (const need of [false, true]) {
        H.innerHTML = was.innerHTML; H.querySelector('.sl-gig-line').innerHTML = _ootGigLineHtml(g); H.querySelectorAll('.sl-stage-say').forEach((e) => e.remove()); if (need) H.querySelector('.sl-left').append(say);
        const all = [...H.querySelectorAll('*')].filter((e) => !e.ownerSVGElement);
        if (how === 'large') all.map((e) => [e, parseFloat(getComputedStyle(e).fontSize)]).forEach(([e, z]) => { e.style.setProperty('font-size', z * 1.3 + 'px', 'important'); e.style.setProperty('line-height', '1.35', 'important'); });
        else if (how) all.forEach((e) => e.style.setProperty('font-family', "'" + how + "'", 'important'));
        const box = H.getBoundingClientRect(), tw = document.createTreeWalker(H, NodeFilter.SHOW_TEXT);
        for (let t; (t = tw.nextNode());) { const own = t.parentElement.closest('button'); if (!t.data.trim() || (own && own !== say)) continue; const r = document.createRange(); r.selectNodeContents(t);
          for (const q of r.getClientRects()) { if (q.width < 3) continue; if (q.right > box.right + 1) bad.push([w, how, i, need, t.data, 'off the side'].join(' | ')); const y = (q.top + q.bottom) / 2;
            for (const b of H.querySelectorAll('.sl-stage-go, .setlist-expanded-kebab')) reach(b).forEach((k, n) => { if (q.right > k.left + 1 && q.left < k.right - 1 && (n ? y > k.top - 1 && y < k.bottom + 1 : q.bottom > k.top + 2 && q.top < k.bottom - 2)) bad.push([w, how, i, need, t.data, (n ? 'in reach of ' : 'under ') + b.className].join(' | ')); }); } }
        say.removeAttribute('style');
      }
      window._expandedSetlistId = null; rSets(); return [...new Set(bad)];
    }, [GIGS, w]));
  }
  assert.deepEqual(heads, [], 'width | letters | gig | with the note | words');
  // A payout's close button is the last thing in its heading, in the corner, whatever else is there.
  for (const q of [p, jo]) for (const [w, h, sw, sh] of [[800, 1232, 800, 1280], [1280, 752, 1280, 800]]) {
    await windowOn(q, w, h, sw, sh); await tab(q, 'home'); await tab(q, 'pay'); await pause(q, 400); const b = q.locator('#pay-log-btn[aria-expanded="false"]'); if (await b.count()) await b.click(); await q.locator('#pl .pay-log-row').first().click(); await q.waitForSelector('#pay-pane .ps-row'); await pause(q);
    const x = await rect(q, '#pay-pane .ps-close'), c = await rect(q, '#pay-pane .oot-sheet-card'), t = await rect(q, '#pay-pane .pp-t'); assert.ok(c.r - x.r <= 18 && x.t - c.t <= 32 && x.l > t.l, w + ': in the corner ' + JSON.stringify([x, c])); assert.deepEqual(await faults(q, '#pay-pane'), []); await shot(q, 'pay-x-' + (q === p ? 'leader' : 'musician') + '-' + w); await q.goBack(); await pause(q, 300);
  }
  // Letters twice the size (Android's own setting): Add to's two buttons go under each other rather than off the page.
  await windowOn(p, 800, 1232, 800, 1280); await tab(p, 'songs'); await p.locator('#library-list .song-lib-card .song-card-main').first().click(); await pause(p, 500);
  const adds = () => p.evaluate(() => { const c = document.querySelector('#song-info-modal .mo').getBoundingClientRect(); return [...document.querySelectorAll('#si-adds button')].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.top), r.right <= c.right && b.scrollWidth <= b.clientWidth + 1]; }); });
  let a = await adds(); assert.ok(a[0][0] === a[1][0] && a[0][1] && a[1][1], 'side by side ' + JSON.stringify(a)); await p.evaluate(() => document.querySelectorAll('#si-adds button').forEach((b) => b.style.setProperty('font-size', '32px', 'important'))); a = await adds(); assert.ok(a.every((x) => x[1]) && a[1][0] >= a[0][0] + 48, 'under each other ' + JSON.stringify(a)); await p.evaluate(() => document.querySelectorAll('#si-adds button').forEach((b) => b.style.removeProperty('font-size'))); await p.goBack(); await pause(p, 400);
  // The Calendar's heading with a day open: the name clear of the key and of the way back to this month.
  const wrong = []; for (const w of [960, 1024, 1133, 1194, 1280]) for (const other of [false, true]) {
    await windowOn(p, w, 552, w, 600); await tab(p, 'home'); await tab(p, 'cal'); await pause(p, 300); await thisMonth(p); if (other) { await p.locator('#cnav-right-slot .calendar-hero-arrow').click(); await pause(p, 400); } await tapDay(p, 19); await pause(p, 300);
    const s = await p.evaluate(() => { const g = document.createRange(); g.selectNodeContents(document.querySelector('#sc-cal .oot-hero-title')); const t = g.getBoundingClientRect(), k = ['#calendar-hero-menu-btn', '#calendar-hero-today'].map((q) => document.querySelector(q)).filter((e) => e && e.getClientRects().length).map((e) => e.getBoundingClientRect().left); return [Math.round(t.right), Math.round(Math.min(...k)), Math.round(t.height)]; });
    if (s[0] > s[1] || s[2] > 60) wrong.push([w, other, ...s].join(' ')); await shot(p, 'cal-head-' + w + (other ? '-other' : ''));
  }
  await thisMonth(p); assert.deepEqual(wrong, [], 'width, another month, where the name ends, where the first button starts'); await size(p, 1194, 834); await size(jo, 1194, 834); assert.deepEqual(pageErrors.splice(0), []);
});
test('TA30 the Pay log is closed until its heading is tapped, and opens by itself for someone sent to a payout', { timeout: 240000 }, async () => {
  const p = pat, shut = [false, false], open = [true, true];
  for (const [q, w, h, sw, sh] of [[p, 1280, 752, 1280, 800], [p, 800, 1232, 800, 1280], [jo, 1280, 752, 1280, 800], [jo, 800, 1232, 800, 1280]]) {
    const at = (q === p ? 'the leader ' : 'a musician ') + w; await windowOn(q, w, h, sw, sh); await tab(q, 'home'); await tab(q, 'pay'); await q.waitForSelector('#pay-log-btn', { timeout: 10000 }); await pause(q, 500);
    assert.deepEqual(await logOpen(q), shut, at + ': closed'); assert.equal(await openPay(q), '');
    const b = await rect(q, '#pay-log-btn'), body = await rect(q, '#pay-body'); assert.ok(b.b - b.t >= 44 && b.r - b.l >= body.r - body.l - 12, at + ': the whole line is the button ' + JSON.stringify(b)); assert.deepEqual(await faults(q, '#sc-pay'), [], at);
    assert.equal(await q.getByRole('button', { name: /^Pay log$/ }).count(), 1, 'one control for it, and it says what it is'); assert.ok(await q.locator('#pay-sum .fcs:visible', { hasText: /payout/ }).count(), 'how many is said above it');
    await q.mouse.click(b.l + 12, (b.t + b.b) / 2); await pause(q); assert.deepEqual(await logOpen(q), open, at + ': a tap at the end of the line'); assert.deepEqual(await faults(q, '#sc-pay'), [], at + ' open');
    await q.evaluate(() => rPay()); assert.deepEqual(await logOpen(q), open, 'drawn again: still open');
    await q.locator('#pl .pay-log-row').nth(1).click(); await q.waitForSelector('#pay-pane .ps-row'); await windowOn(q, h, w, sh, sw); await pause(q, 500); assert.ok(await openPay(q)); await windowOn(q, w, h, sw, sh); await pause(q, 400); await q.goBack(); await pause(q, 400);
    assert.deepEqual([await openPay(q), await logOpen(q)], ['', open], at + ': Back closes the payout, the log stays open, turned or not');
    await tab(q, 'songs'); await tab(q, 'pay'); await pause(q, 400); assert.deepEqual(await logOpen(q), shut, at + ': closed again on coming back to Pay');
    await q.focus('#pay-log-btn'); await q.keyboard.press('Enter'); await pause(q); assert.deepEqual(await logOpen(q), open, 'by keyboard'); await q.keyboard.press('Enter'); await pause(q); assert.deepEqual(await logOpen(q), shut);
  }
  // Sideways, closing the log closes the payout beside it.
  await windowOn(p, 1280, 752, 1280, 800); await openLog(p); await p.locator('#pl .pay-log-row').first().click(); await p.waitForSelector('#pay-pane .ps-row'); await p.click('#pay-log-btn'); await pause(p); assert.deepEqual([await openPay(p), await logOpen(p)], ['', shut]);
  // One just logged: the log opens with that payout. The bandmate it owes is told above her closed log, and hers stays closed.
  await p.click('#pay-actions .ab'); await p.click('#oot-pay-kind .pay-new-split'); await p.waitForSelector('#oot-pay-new #pgig', { state: 'visible' }); await p.selectOption('#pgig', ''); await p.fill('#pv', 'Cannery Row'); await p.fill('#pg', '400'); await p.click('#pf .ps-actions .onb-primary');
  await p.waitForFunction(() => /Cannery Row/.test(document.getElementById('pay-pane').textContent), null, { timeout: 10000 }); await pause(p, 500); assert.deepEqual([await payRow(p), await logOpen(p)], ['Cannery Row', open]);
  await jo.waitForFunction(() => /Cannery Row/.test(document.getElementById('pl').textContent), null, { timeout: 10000 }); await pause(jo, 500); assert.deepEqual(await logOpen(jo), shut, 'news doesn\'t open it');
  assert.match(await text(jo, '#pay-owe'), /Band owes you/i); assert.ok(await jo.locator('#pay-owe').isVisible(), 'what she is owed shows above the closed log');
  await tab(p, 'home'); await tab(p, 'pay'); await pause(p, 400); assert.deepEqual(await logOpen(p), shut); assert.match(await text(p, '#pay-balances .pb-notice'), /to pay/); assert.ok(await p.locator('#pay-balances .pb-notice').isVisible(), 'who is still to be paid shows above it');
  // A report about a payout, from Home: the log is open at that payout, under the question.
  await openLog(jo); await jo.locator('#pl .pay-log-row', { hasText: 'Cannery Row' }).click(); await jo.click('#pay-pane .pe-report-open'); await jo.fill('#pe-rep-note', 'I drove the van'); await jo.click('#oot-pay-problem .pe-rep-send'); await jo.waitForFunction(() => /You reported/.test(document.querySelector('#pay-pane').textContent), null, { timeout: 10000 });
  await tab(p, 'home'); await p.waitForFunction(() => OOT_PAY_EDIT.attention('').some((x) => /Cannery Row payout is wrong/.test(x.title)), null, { timeout: 15000 }); await p.click('.bb-bell'); await p.locator('#oot-notice-sheet .ns-item', { hasText: 'Cannery Row' }).locator('button', { hasText: 'Review it' }).click(); await p.waitForSelector('#oot-pay-corr'); await pause(p, 400);
  assert.deepEqual([await openPay(p), await payRow(p), await logOpen(p)], ['Cannery Row', 'Cannery Row', open]); await p.goBack(); await p.waitForSelector('#oot-pay-corr', { state: 'detached' });
  // Find anything, from another tab. (Its own row is in TA19.) Then the payout is taken back out.
  await tab(p, 'home'); await p.click('#home-menu-btn'); await p.click('#home-menu-popup .oot-find-entry'); await pause(p, 600); await p.locator('#oot-find input:visible').first().fill('pay log'); await pause(p, 700); await p.locator('#oot-find .fnd-res[data-f="pay-log"] .fnd-go').click(); await p.waitForSelector('#pl .oot-find-spot', { timeout: 8000 }); assert.deepEqual(await logOpen(p), open);
  await p.locator('#pl .pay-log-row', { hasText: 'Cannery Row' }).click(); await p.click('#pay-pane .oot-trash'); await p.waitForSelector('#app-confirm-ok:visible'); await p.click('#app-confirm-ok'); await p.waitForFunction(() => !/Cannery Row/.test(document.getElementById('pl').textContent), null, { timeout: 10000 }); await pause(p); assert.deepEqual([await openPay(p), await logOpen(p)], ['', open], 'the log stays open');
  await size(p, 1194, 834); await size(jo, 1194, 834); assert.deepEqual(pageErrors.splice(0), []);
});
test('TA25 held sideways the list is the wider side, nothing is open on Pay and the Calendar until it is tapped, and the key is in the heading', { timeout: 240000 }, async () => {
  const p = pat; await size(p, 1194, 834); await p.reload(); await p.waitForFunction(() => window.events && events.length && window.library && library.length && !document.getElementById('oot-splash') && document.getElementById('tb-cal').getClientRects().length, null, { timeout: 30000 }); await pause(p, 1500); await J.closeOverlays(p).catch(() => {});
  const share = (a, b) => p.evaluate(([a, b]) => { const w = (q) => document.querySelector(q).getBoundingClientRect().width; return Math.round(100 * w(b) / (w(a) + w(b))); }, [a, b]);
  for (const [w, h, sw, sh] of TABS568) {
    await windowOn(p, w, h, sw, sh); const at = w + ' x ' + h;
    await tab(p, 'songs'); await pause(p, 400); assert.ok(await openSong(p), at + ': a song is open'); const s = await share('#songs-hero', '#song-pane'); assert.ok(s >= 38 && s <= 44, at + ': Song details takes about 40%, not ' + s);
    await tab(p, 'band'); await pause(p, 300); const m = await share('#band-hero', '#contacts-pane'); assert.ok(m >= 37 && m <= 44, at + ': Contacts about 40%, not ' + m);
    await tab(p, 'pay'); await pause(p, 400); const wide = () => p.evaluate(() => Math.round(document.getElementById('pay-hero').getBoundingClientRect().width));
    assert.deepEqual([await openPay(p), await p.locator('#pay-pane:visible').count(), await wide()], ['', 0, w - 88 - 20], at + ': the log has the page');
    await openLog(p); const y = () => p.evaluate(() => Math.round(document.querySelectorAll('#pl .pay-log-row')[1].getBoundingClientRect().top)), y0 = await y(); await p.locator('#pl .pay-log-row').nth(1).click(); await pause(p, 500);
    assert.ok(await openPay(p)); assert.equal(await y(), y0, at + ': the row stays under the finger'); const o = await share('#pay-hero', '#pay-pane'); assert.ok(o >= 38 && o <= 46, at + ': the payout about 40%, not ' + o); await p.goBack(); await pause(p, 400); assert.deepEqual([await openPay(p), await wide()], ['', w - 88 - 20]);
    await tab(p, 'cal'); await pause(p, 500); const month = () => p.evaluate(() => Math.round(document.getElementById('cgrid-wrap').getBoundingClientRect().width));
    assert.deepEqual([await calDay(p), await month(), await p.locator('#cal-drawer:visible, #sc-cal .cal-kinds:visible').count()], ['', w - 88 - 20, 0], at + ': the month has the page');
    await tapDay(p, 23); assert.match(await text(p, '#cal-drawer'), /What kind of event/, 'an empty date asks what kind'); assert.ok(await month() < w * .6);
    const key = await p.evaluate(() => { const k = document.getElementById('calendar-hero-menu-btn'), r = k.getBoundingClientRect(), t = document.querySelector('#sc-cal .oot-hero-title'), g = document.createRange(); g.selectNodeContents(t); return { home: !!k.closest('#calendar-hero'), size: [r.width, r.height], clear: r.left >= g.getBoundingClientRect().right && [...document.querySelectorAll('#cal-next-gig-widget, #cal-next-rehearsal')].every((e) => !e.getClientRects().length || e.getBoundingClientRect().left >= r.right - 1) }; });
    assert.deepEqual(key, { home: true, size: [44, 44], clear: true }, at + ': the key is in the heading, clear of the title and the next dates'); assert.deepEqual(await faults(p, '#sc-cal'), [], at); await p.goBack(); await pause(p, 300);
  }
  assert.deepEqual(pageErrors.splice(0), []);
});
test('TA28 Chat: the members have half the width held upright, nearly half sideways, their names and roles whole; the conversation still reads well', { timeout: 120000 }, async () => {
  const p = pat; const seen = [];
  for (const [w, h, sw, sh] of [...TABS568, [744, 1085, 744, 1133], [800, 1232, 800, 1280], [768, 976, 768, 1024], [900, 1350, 900, 1440]]) for (const l of [false, true]) {
    await windowOn(p, w, h, sw, sh); await light(p, l); await tab(p, 'chat'); await pause(p, 300); const at = w + ' x ' + h + (l ? ' light' : ' dark');
    const s = await p.evaluate(() => { const b = (q) => document.querySelector(q).getBoundingClientRect().width, c = document.getElementById('cmsgs'); return { share: Math.round(100 * b('#chat-list-screen') / (b('#chat-list-screen') + b('#chat-thread-screen'))), talk: Math.round(b('#cmsgs')), wide: c.scrollWidth - c.clientWidth, cut: [...document.querySelectorAll('#chat-threads .chat-thread-open > div:first-child, #chat-threads .chat-thread-open > div:first-child *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').map((e) => e.textContent.trim()) }; });
    seen.push(at + ' ' + s.share + '% ' + s.talk); assert.ok(w > h ? s.share >= 43 && s.share <= 47 : s.share === 50, at + ': members ' + s.share + '%'); assert.ok(s.talk >= 330, at + ': the conversation ' + s.talk); assert.deepEqual([s.cut, s.wide], [[], 0], at); assert.deepEqual(await faults(p, '#sc-chat'), [], at);
  }
  await light(p, false); await size(p, 1194, 834); assert.deepEqual(pageErrors.splice(0), []);
});
test('TA26 held upright the songs have the page: a tapped song takes it, closing it goes back to the same place, and turning keeps everything', { timeout: 240000 }, async () => {
  const p = pat;
  for (const [w, h, sw, sh] of [[800, 1232, 800, 1280], [768, 976, 768, 1024], [900, 1350, 900, 1440]]) {
    await windowOn(p, sh, sw - 48, sh, sw); await tab(p, 'home'); await windowOn(p, w, h, sw, sh); await tab(p, 'songs'); await pause(p, 400); const at = w + ' x ' + h;
    assert.deepEqual([await openSong(p), await p.locator('#song-info-modal.on').count(), await p.evaluate(() => Math.round(document.getElementById('library-list').getBoundingClientRect().width))], ['', 0, w - 12], at + ': the list only, across the page');
    await p.evaluate(() => { document.getElementById('library-list').scrollTop = 900; }); const row = p.locator('#library-list .song-lib-card').nth(24); await row.scrollIntoViewIfNeeded(); await pause(p); const top = await listAt(p), name = await row.locator('.song-card-title').innerText();
    await row.locator('.song-card-main').click(); await pause(p, 500); assert.equal(await text(p, '#song-info-modal.on #si-title'), name);
    const box = await p.evaluate(() => { const r = document.querySelector('#song-info-modal .mo').getBoundingClientRect(), b = document.getElementById('song-info-scroll-body'); const last = [...b.querySelectorAll('button, a, input, p, span')].filter((e) => e.getClientRects().length).reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), 0); return { w: Math.round(r.width), over: b.scrollHeight - b.clientHeight, wide: b.scrollWidth - b.clientWidth, spare: Math.round(r.bottom - last) < 40, notes: document.getElementById('si-notes').offsetHeight }; }); assert.deepEqual(box, { w: Math.min(w - 20, 880), over: 0, wide: 0, spare: true, notes: 180 }, at + ': every field in view, and no empty space under them');
    await p.goBack(); await p.waitForFunction(() => !document.querySelector('#song-info-modal.on')); assert.equal(await p.locator('#library-list .was-open .song-card-title').innerText(), name, 'marked for a moment'); assert.equal(await listAt(p), top, at + ': the same place in the list'); await pause(p, 1900); assert.equal(await p.locator('#library-list .was-open').count(), 0);
    await row.locator('.song-card-main').click(); await pause(p, 400); await p.click('#song-info-modal [aria-label="Close song details"]'); await pause(p, 400); assert.equal(await listAt(p), top, 'its ✕ too');
  }
  // Half typed, turned and turned back.
  await windowOn(p, 800, 1232, 800, 1280); await p.locator('#library-list .song-lib-card', { hasText: 'Harbor Lights' }).first().locator('.song-card-main').click(); await pause(p, 400); await p.click('#si-key'); await p.fill('#si-key', 'C#m');
  await p.fill('#si-notes', Array.from({ length: 12 }, (x, i) => 'Line ' + i).join('\n')); const grown = await p.evaluate(() => document.getElementById('si-notes').offsetHeight); assert.ok(grown > 260, 'Notes grows with what is typed: ' + grown);
  await windowOn(p, 1280, 752, 1280, 800); assert.deepEqual([await openSong(p), await p.inputValue('#si-key')], ['Harbor Lights', 'C#m'], 'turned sideways: beside the list, as it was'); assert.deepEqual(await faults(p, '#sc-songs'), []);
  await windowOn(p, 800, 1232, 800, 1280); assert.deepEqual([await p.locator('body > #song-info-modal.on').count(), await p.inputValue('#si-key')], [1, 'C#m'], 'and upright again'); await p.goBack(); await pause(p, 400); assert.equal(await asked(p), 'Discard changes?'); await p.click('#app-confirm-ok'); await pause(p, 500); assert.equal(await p.locator('#song-info-modal.on').count(), 0);
  // Turned and turned back with a window over it: the song is still beside the list, under the window.
  await windowOn(p, 1280, 752, 1280, 800); await pause(p, 400); for (const [n, own, go] of [['Song suggestions, from Songs \u22ee', 0, async () => { await p.click('#songs-menu-btn'); await p.locator('.oot-action-sheet .ss-sugg').click(); await p.waitForSelector('#oot-sugg'); }], ['+ Setlist', 1, () => p.locator('#song-pane #si-adds button').first().click()], ['+ Rehearsal', 1, () => p.locator('#song-pane #si-adds button').nth(1).click()]]) {
    const now = await openSong(p), was = own ? now : 'Africa'; assert.ok(now); await go();   // one that was only on show closes upright: turned back, the first is on show
    await pause(p, 500); const up = () => p.evaluate(() => [...document.querySelectorAll('.oot-sheet-ov, .oot-action-backdrop, .ov.on:not(#song-info-modal)')].filter((e) => e.getClientRects().length).length); assert.equal(await up(), 1, n + ' opened');
    await windowOn(p, 800, 1232, 800, 1280); assert.equal(await p.locator('body > #song-info-modal.on').count(), own, n + ' upright'); await windowOn(p, 1280, 752, 1280, 800); await pause(p, 400); assert.deepEqual([await openSong(p), await up()], [was, 1], n + ' turned back');
    await p.goBack(); await pause(p, 500); await J.closeOverlays(p); await pause(p, 300); assert.deepEqual([await openSong(p), await up(), await p.locator('#song-pane #si-adds button:visible').count()], [was, 0, 2], n + ' closed'); assert.deepEqual(await faults(p, '#sc-songs'), [], n);
  }
  // One that was only on show sideways isn't in the way upright. (The one + Setlist was used in is closed first, upright, by Back.)
  await windowOn(p, 800, 1232, 800, 1280); assert.equal(await p.locator('body > #song-info-modal.on').count(), 1, 'one that was used stays'); await p.goBack(); await pause(p, 500); assert.equal(await p.locator('#song-info-modal.on').count(), 0);
  await tab(p, 'home'); await windowOn(p, 1280, 752, 1280, 800); await tab(p, 'songs'); await pause(p, 400); await windowOn(p, 800, 1232, 800, 1280); assert.equal(await p.locator('#song-info-modal.on').count(), 0, 'only on show: the list');
  // A payout: beside the log sideways, over it upright, the same one, both ways.
  await tab(p, 'pay'); await pause(p, 400); assert.equal(await p.locator('#oot-pay-split').count(), 0); await openLog(p); await p.locator('#pl .pay-log-row').nth(2).click(); await p.waitForSelector('#pay-pane > #oot-pay-split'); const pid = await p.getAttribute('#oot-pay-split', 'data-pay-id');
  await windowOn(p, 1280, 752, 1280, 800); assert.deepEqual([await p.locator('#oot-pay-split').count(), await p.getAttribute('#pay-pane > #oot-pay-split', 'data-pay-id'), await p.locator('.oot-sheet-ov').count()], [1, pid, 0]);
  await windowOn(p, 800, 1232, 800, 1280); assert.deepEqual([await p.locator('#oot-pay-split').count(), await p.getAttribute('#pay-pane > #oot-pay-split', 'data-pay-id')], [1, pid]); await p.goBack(); await pause(p, 400); assert.equal(await p.locator('#oot-pay-split').count(), 0); await windowOn(p, 1280, 752, 1280, 800); assert.equal(await openPay(p), '', 'closed upright: closed sideways');
  // The day that is open.
  await tab(p, 'cal'); await tapDay(p, 19); await windowOn(p, 800, 1232, 800, 1280); assert.match(await calDay(p), /December 19$/); await windowOn(p, 1280, 752, 1280, 800); assert.match(await calDay(p), /December 19$/);
  await size(p, 1194, 834); assert.deepEqual(pageErrors.splice(0), []);
});
test('TA29 Mates held upright: the roster has the page; Contacts or a bandmate opens over it, and its close button, Back or a tap beside it closes it', { timeout: 120000 }, async () => {
  const p = pat; await windowOn(p, 1280, 752, 1280, 800); await tab(p, 'band'); await tab(p, 'home'); await windowOn(p, 800, 1232, 800, 1280); await tab(p, 'band'); await pause(p, 400);
  const st = () => p.evaluate(() => { const v = (q) => [...document.querySelectorAll(q)].some((e) => e.getClientRects().length); return [v('#contacts-pane'), v('#mate-pane'), v('#mates-scrim'), document.getElementById('contacts-pill').classList.contains('sel'), document.querySelectorAll('#ml .sel').length, Math.round(document.getElementById('band-hero').getBoundingClientRect().width)]; });
  const shut = [false, false, false, false, 0, 780]; assert.deepEqual(await st(), shut, 'only the roster, nothing marked');
  const ways = { x: () => p.locator('#sc-band .mates-x:visible').click(), back: () => p.goBack(), beside: () => p.mouse.click(400, 1225) };
  for (const [n, close] of Object.entries(ways)) {
    await p.click('#contacts-pill'); await pause(p, 500); assert.deepEqual(await st(), [true, false, true, true, 0, 780], n); assert.deepEqual(await faults(p, '#contacts-pane'), []);
    const f = await p.evaluate(() => { const r = document.getElementById('contacts-pane').getBoundingClientRect(), l = [...document.querySelectorAll('#contacts-list [data-contact-id]')].pop().getBoundingClientRect(), top = document.elementFromPoint(400, 20); return { spare: Math.round(r.bottom - l.bottom), over: !!top.closest('#mates-scrim'), lines: [...document.querySelectorAll('#contacts-list .ct-id > span:last-child')].filter((e) => e.getBoundingClientRect().height > 30).length }; }); assert.ok(f.spare < 30 && f.over && !f.lines, 'as tall as its list, over the header, each on one line: ' + JSON.stringify(f));
    await close(); await pause(p, 500); assert.deepEqual([await st(), await p.evaluate(() => document.querySelector('.sc.on').id)], [shut, 'sc-band'], n + ' closes it');
    await p.locator('#ml [data-mid]', { hasText: 'Sam Okafor' }).first().click({ position: { x: 300, y: 20 } }); await pause(p, 500); assert.deepEqual([await openMate(p), (await st()).slice(0, 3)], ['Sam Okafor', [false, true, true]]); assert.deepEqual(await faults(p, '#mate-pane'), []); await close(); await pause(p, 500); assert.deepEqual(await st(), shut, n + ' closes a bandmate');
  }
  // Turned while something is typed in Contacts' search or a bandmate is open: still there, both ways.
  await p.click('#contacts-pill'); await pause(p, 500); await p.locator('#contacts-list [data-contact-id] [data-cid2]').nth(1).click(); await pause(p); const lines = () => p.evaluate(() => [...document.querySelectorAll('#contacts-list .ct-ph-line')].filter((e) => e.getClientRects().length).length); assert.equal(await lines(), 1);
  await windowOn(p, 1280, 752, 1280, 800); assert.equal(await lines(), 1); await windowOn(p, 800, 1232, 800, 1280); assert.deepEqual([await lines(), (await st())[2]], [1, true]); await p.goBack(); await pause(p, 400);
  await windowOn(p, 1280, 752, 1280, 800); await p.locator('#ml [data-mid]', { hasText: 'Dana Reyes' }).first().click({ position: { x: 300, y: 20 } }); await pause(p, 400); await windowOn(p, 800, 1232, 800, 1280); assert.deepEqual([await openMate(p), (await st())[2]], ['Dana Reyes', true]); await windowOn(p, 1280, 752, 1280, 800); assert.deepEqual([await openMate(p), await p.locator('.mates-x:visible').count()], ['Dana Reyes', 0]);
  await p.click('#contacts-pill'); await tab(p, 'home'); await size(p, 1194, 834); assert.deepEqual(pageErrors.splice(0), []);
  // Another tab and back: the roster has the page.
  await windowOn(p, 800, 1232, 800, 1280); await tab(p, 'band'); await p.click('#contacts-pill'); await pause(p); assert.equal(await p.locator('#sc-band.mates-over').count(), 1); await p.evaluate(() => go('chat', document.getElementById('tb-chat'))); await tab(p, 'band'); await pause(p); assert.equal(await p.locator('#sc-band.mates-over').count(), 0, 'closed on coming back'); await size(p, 1194, 834); assert.deepEqual(pageErrors.splice(0), []);
});
test('TA27 held upright every week of the month is whole: four, five and six weeks, with a day open or not, the key open, and after a turn', { timeout: 300000 }, async () => {
  const p = pat; await tab(p, 'cal'); await pause(p, 400);
  const weeks = () => p.evaluate(() => { const by = {}; for (const c of document.querySelectorAll('#cgrid .dc')) { const r = c.getBoundingClientRect(); by[Math.round(r.top)] = Math.round(r.height); } const w = document.getElementById('cgrid-wrap').getBoundingClientRect(), f = document.querySelector('#cgrid .dc').getBoundingClientRect(), l = [...document.querySelectorAll('#cgrid .dc')].pop().getBoundingClientRect(), hit = document.elementFromPoint(f.left + f.width / 2, f.top + 3), d = document.getElementById('cal-drawer').getBoundingClientRect(); return { rows: Object.values(by), first: !!hit && !!hit.closest('.dc'), inside: l.bottom <= w.bottom + 1 && f.top >= w.top, day: Math.round(d.height) }; });
  for (const [w, h, sw, sh] of [[800, 1232, 800, 1280], [800, 1180, 800, 1280], [768, 1024, 768, 1024], [768, 976, 768, 1024], [834, 1112, 834, 1194], [900, 1350, 900, 1440]]) {
    await windowOn(p, sh, sw - 48, sh, sw); await windowOn(p, w, h, sw, sh);
    for (const [y, m, n] of [[2026, 1, 4], [2026, 11, 5], [2027, 0, 6]]) {
      await p.evaluate(([y, m]) => { CY = y; CM = m; rCal(); }, [y, m]); await pause(p, 300);
      for (const open of [false, true]) {
        if (open) await tapDay(p, 12); const s = await weeks(), at = w + ' x ' + h + ', ' + n + ' weeks' + (open ? ', a day open' : '') + ' ' + JSON.stringify(s);
        assert.equal(s.rows.length, n, at); assert.ok(Math.min(...s.rows) >= (open ? 60 : 84) && Math.max(...s.rows) - Math.min(...s.rows) <= 1, 'every week is whole: ' + at); assert.ok(s.first && s.inside, 'nothing over the first week: ' + at); if (open) assert.ok(s.day >= 230, at); assert.deepEqual(await cutNames(p), [], at);
      }
      await p.click('#cal-drawer .cal-drawer-back'); await pause(p, 200);
    }
    await p.evaluate(() => { CY = 2026; CM = 11; rCal(); }); await p.click('#calendar-hero-menu-btn'); await pause(p, 400); const s = await weeks(); assert.ok(Math.min(...s.rows) >= 60, w + ' x ' + h + ', the key open ' + JSON.stringify(s)); await p.locator('#cal-key-backdrop').click({ position: { x: 5, y: h - 100 } }); await pause(p, 300); assert.equal(await p.locator('#cal-key-backdrop:visible').count(), 0, 'a tap beside the key closes it');
  }
  await size(p, 1194, 834); assert.deepEqual(pageErrors.splice(0), []);
});

test('TA8 a second band: words typed stay with their own conversation, and the open conversation is always this band\'s', { timeout: 120000 }, async () => {
  const p = jo;
  await size(p, 1194, 834);
  await tab(p, 'chat'); await p.click('#chat-threads .chat-member-row:has-text("Sam Okafor") .chat-thread-open'); await pause(p); await p.fill('#cin', 'For Sam only');
  await tab(p, 'home'); await p.click('#home-menu-btn'); await p.locator('.oot-action-sheet button', { hasText: 'Create another band' }).click();
  await p.waitForSelector('#oot-onboard .onb-band-name', { state: 'visible' }); await p.fill('#oot-onboard .onb-band-name', 'The Night Owls'); await p.click('#oot-onboard .onb-create-band');
  await J.homeShows(p, 'The Night Owls');
  await tab(p, 'chat'); await pause(p, 500);
  assert.deepEqual([await text(p, '#thread-name'), await p.inputValue('#cin'), await p.locator('#chat-threads .chat-thread-row').count()], ['The Night Owls chat', '', 1]);
  await tab(p, 'sets'); assert.match(await text(p, '#sl-pane'), /No setlists yet/, 'not the other band\'s setlist');
  await tab(p, 'pay'); await pause(p); assert.deepEqual([await openPay(p), await p.locator('#pl').isVisible()], ['', false], 'no payouts yet'); assert.match(await text(p, '#pay-actions'), /No pay yet/); await newPay(p); await shot(p, 'pay-new-band');
  await tab(p, 'songs'); await pause(p); assert.equal(await openSong(p), '', 'no songs yet: none open'); assert.match(await text(p, '#library-list'), /No songs yet/); await shot(p, 'songs-new-band');
  await J.switchBand(p, 'Harbor Street Band'); await tab(p, 'chat');
  await p.waitForFunction(() => { const a = document.querySelector('#thread-av img'), b = document.querySelector('#chat-threads .chat-band-row img'); return a && b && a.src === b.src && /^data:image\/(?!svg)/.test(a.src); }, null, { timeout: 10000 });
  assert.ok(await atNewest(p) < 3, 'switched band: at the newest message');
  assert.equal(await text(p, '#thread-name'), 'Harbor Street Band chat', 'the band\'s logo is in the list and on the open conversation');
  await p.click('#chat-threads .chat-member-row:has-text("Sam Okafor") .chat-thread-open'); await pause(p);
  assert.equal(await p.inputValue('#cin'), 'For Sam only'); await p.fill('#cin', '');
  await tab(p, 'sets'); assert.match(await openName(p), /Pier Street Set/);
  await tab(p, 'pay'); await openLog(p); assert.equal(await p.locator('#pl .pay-log-row').count(), 4, 'this band\'s pay');
});

test('TA7 no signal: both tabs still open, and move between setlists and conversations', { timeout: 120000 }, async () => {
  const p = pat;
  await p.context().setOffline(true); await pause(p, 600);
  await tab(p, 'sets'); await p.click('#sll .slc:has-text("NYE Countdown Set")'); await pause(p); assert.match(await openName(p), /NYE Countdown Set/);
  assert.ok(await p.locator('#sl-pane .setlist-expanded-song').count() >= 10);
  await p.click('#sll .slc:has-text("Pier Street Set")'); await pause(p); assert.match(await openName(p), /Pier Street Set/);
  await tab(p, 'chat'); await p.click('#chat-threads .chat-member-row:has-text("Eli Brooks") .chat-thread-open'); await pause(p); assert.match(await text(p, '#thread-name'), /Eli Brooks/);
  const n = await p.evaluate(() => { const e = document.getElementById('oot-offline-note'); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, b: r.bottom }; });
  const box = await p.locator('#cin').boundingBox();
  assert.ok(n && n.l >= 88 && n.r <= box.x && n.b <= 834, 'the no-signal line is under the list, not over the tabs or the message box: ' + JSON.stringify(n));
  await shot(p, 'offline');
  await p.context().setOffline(false); await pause(p, 500);
  assert.deepEqual(pageErrors.splice(0), [], 'no page errors');
});
