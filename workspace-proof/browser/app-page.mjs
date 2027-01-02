// Shared Playwright helpers for driving the real Out of Time screens in the local
// test build. Every request to a host other than 127.0.0.1 is blocked and recorded.

import assert from 'node:assert/strict';
import { after, afterEach } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fontAnswer, realFonts } from './appfonts.mjs';
import { provesItself } from './db-crash-rule.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOT_DIR = process.env.OOT_SCREENSHOT_DIR || '';
const WHATS_NEW_VERSION = (fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8')
  .match(/var WHATS_NEW_VERSION\s*=\s*'([^']+)'/) || [])[1];

// Hosts the real page tries to reach that have no local emulator. They are blocked.
// itunes.apple.com is the app's song-artwork lookup.
export const EXPECTED_BLOCKED = new Set(['cdn.onesignal.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'img.youtube.com', 'i.ytimg.com', 'itunes.apple.com']);
// Hosts that would mean production Firebase, Google auth, or the push worker. Never allowed.
const FORBIDDEN_HOST = /^(firestore|identitytoolkit|securetoken|firebaseinstallations|fcmregistrations|firebase)\.googleapis\.com|firebaseio\.com|firebaseapp\.com|firebasestorage|www\.gstatic\.com\/firebasejs|workers\.dev|api\.onesignal\.com|onesignal\.com\/api/;

const FONTS = process.env.OOT_FONTS ? fs.readFileSync(process.env.OOT_FONTS, 'utf8') : '';
export const blockedHosts = new Set();
export const forbiddenRequests = [];
export const pageErrors = [];
/**
 * DB-CRASH: the database library's own death ("INTERNAL ASSERTION FAILED") only shows in the page's console. It is said on
 * the spot, whatever happens next, and the test it happened in fails with it, unless that page proves that it came back by
 * itself with nothing lost (the rule: db-crash-rule.mjs). Each one is counted for the run (scripts/db-crash-count.mjs).
 * The same errors on the page are judged here and nowhere else: only these exact ones stay out of pageErrors, which every
 * "no page errors" check reads. A test that causes a crash on purpose, and checks what follows itself, names its page:
 * expectDbCrash('label'); there all stays as it is.
 */
const CRASH = /INTERNAL ASSERTION FAILED|INTERNAL UNHANDLED ERROR/, CRASH_ERROR = /^FIRESTORE \([\d.]+\) INTERNAL ASSERTION FAILED: Unexpected state$/;
const TESTING = !!process.env.NODE_TEST_CONTEXT;   // the film tools use this file too, without a test runner
let dbCrashes = [], filesEnd = false; const dbCrashExpected = new Set();
export function expectDbCrash(label) { dbCrashExpected.add(label); }
const count = (c, test) => { if (process.env.OOT_DB_CRASH_LOG && !c.counted) fs.appendFileSync(process.env.OOT_DB_CRASH_LOG, JSON.stringify({ test, page: c.page, ok: c.ok, ms: c.ms, why: c.why }) + '\n'); c.counted = true; };
function watchDbCrash(label, page) {
  let now = null;   // the crash this page hasn't come back from; what a dead page goes on saying belongs to it
  /** part: 'line' (the library's first words: only "Unexpected state", and some 70 places say that), 'place' (its next line has the stack) or 'error' (the page's own error: the only one with a place when the library stops quietly). Each is said once. */
  const saw = (part, text) => {
    if (!now) {
      const c = now = { page: label, said: [], had: {} }; dbCrashes.push(c);
      c.proof = TESTING ? provesItself(page, Date.now()).then((r) => { Object.assign(c, r); if (r.ok) now = null; console.error(`# [${label}] ` + (r.ok ? `came back by itself ${(r.ms / 1000).toFixed(1)} s after the crash, nothing lost` : 'did not prove that it came back: ' + r.why)); if (filesEnd) count(c, 'as the file ended'); }) : Promise.resolve();   // no test left to fail: said and counted
    }
    if (now.had[part]) return;
    now.had[part] = true;
    const line = `[${label}] the database library crashed: ${text.slice(0, part === 'line' ? 900 : 2500)}`;
    now.said.push(line); console.error('# ' + line);
  };
  page.on('console', (m) => { const t = m.text(); if (CRASH.test(t) && !dbCrashExpected.has(label)) saw(/INTERNAL UNHANDLED ERROR/.test(t) ? 'place' : 'line', t); });
  page.on('pageerror', (e) => {
    const its = CRASH_ERROR.test(e.message) && !dbCrashExpected.has(label);
    if (its) saw('error', String(e.stack || e.message));
    if (!its || !TESTING) pageErrors.push(`[${label}] ${e.message}`);
  });
  page.on('load', () => { if (now && now.ok === false) now = null; });   // loaded again after all (by the test): a new start
  return { settled: async () => { if (now) await now.proof; } };   // any proof under way is over
}
async function judgeCrashes(t) {
  const mine = dbCrashes; dbCrashes = [];
  await Promise.all(mine.map((c) => c.proof));
  mine.forEach((c) => count(c, t.name));
  const red = mine.filter((c) => !c.ok);
  if (red.length) assert.fail('the database library crashed\n' + red.map((c) => `[${c.page}] not proven that it came back: ${c.why}\n` + c.said.join('\n')).join('\n'));
}
if (TESTING) { afterEach(judgeCrashes); after(() => { filesEnd = true; return judgeCrashes({ name: 'after the last test' }); }); }   // the second: one that came as the last test ended

let harness = { browser: null };
export function configureHarness(opts) { harness = opts; }

/** New isolated browser profile (own storage) with the app's first-run prompts already seen. */
export async function newMusicianPage(label, origin, options) {
  const { appFonts = false, ...contextOptions } = options || {};
  // serviceWorkers 'block': the app's service worker (SHOW-1: its own files kept for opening with no signal) is left out
  // so every test sees the network as before; the offline-show test turns it on (serviceWorkers: 'allow').
  const ctx = await harness.browser.newContext(Object.assign({ viewport: { width: 430, height: 900 }, serviceWorkers: 'block' }, contextOptions || {}));
  await ctx.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return route.continue();
    const font = appFonts && fontAnswer(url.href); if (font) return route.fulfill(font);   // REAL-FONTS: lessons show the app's own lettering
    // OOT_FONTS=<a css file with the app's own letters in it>: the page has them, as a customer's does (they come from Google, blocked here).
    if (FONTS && url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: FONTS });
    blockedHosts.add(url.hostname);
    if (FORBIDDEN_HOST.test(url.hostname + url.pathname)) forbiddenRequests.push('[' + label + '] ' + url.href);
    return route.abort();
  });
  await ctx.addInitScript(({ version, accountsBuild, verifyOn }) => {
    try { window.__dbKept = sessionStorage.getItem('oot_db_resume'); } catch (e) {}   // DB-CRASH: what the app kept as it reconnected (read by db-crash-rule.mjs)
    try {
      // The original app's "tap your name" (r968 tests only). In accounts mode a fresh phone has none:
      // a stored name there means a returning r968 musician (the upgrade story sets it on purpose).
      if (!accountsBuild && !/[?&]accounts=1/.test(location.search)) {
        localStorage.setItem('oot_me', 'Test Musician');
        localStorage.setItem('oot_me_id', '2');
      }
      localStorage.setItem('oot_repick_version', 'v2-rollout-2026-04');
      localStorage.setItem('oot_welcome_seen', '1');
      localStorage.setItem('oot_tut_welcome', '999');   // the tutorials card, every version (its own test, TW1, clears this)
      localStorage.setItem('oot_push_prompted', '1');
      localStorage.setItem('oot_ios_install_done', '1');   // the iPhone Add to Home Screen notice (its own test, IOSI1, clears this)
      if (version) localStorage.setItem('oot_whats_new_seen', version);
    } catch (e) {}
    // EMAIL-VERIFY: fresh test accounts aren't asked to confirm their email (shortcut: config injected); its own test, EV1, removes this.
    if (!verifyOn) window.OOT_VERIFY_FROM = Date.parse('2100-01-01T00:00:00Z');   // OOT_VERIFY_ON=1 runs any test with it on
    // Record every toast the app shows: { text, color }.
    window.__toasts = [];
    document.addEventListener('DOMContentLoaded', () => {
      const el = document.getElementById('app-toast');
      if (!el) return;
      new MutationObserver(() => {
        window.__toasts.push({ text: el.textContent, color: el.style.color, at: Date.now() });
      }).observe(el, { childList: true, characterData: true, subtree: true });
    });
  }, { version: WHATS_NEW_VERSION, accountsBuild: !!harness.accountsBuild, verifyOn: !!process.env.OOT_VERIFY_ON });
  const page = await ctx.newPage();
  const crash = watchDbCrash(label, page);   // every page error, and the library's crash
  // CI (Dec 25): now and then a test's reload or goto comes back "net::ERR_ABORTED" because the app's own navigation
  // (a band switch, a link it is following) was under way. A person's reload then is that load: wait for it; a goto
  // is tried once more. Any other error fails as before.
  const aborted = (e) => /ERR_ABORTED|frame was detached/.test(String(e && e.message || e));
  const reload = page.reload.bind(page), goto = page.goto.bind(page);
  // DB-CRASH: a page that has just crashed isn't loaded again or closed by the test before it had its chance to come back.
  for (const o of [page, ctx]) { const close = o.close.bind(o); o.close = async (...a) => { await crash.settled(); return close(...a); }; }
  // RELOAD-RACE-3 (Dec 28): a test reloads within a millisecond of closing a screen; if the app's own Back step is on its
  // way right then, Chrome drops the reload and Playwright waits 30 s (js/oot-back.js, read-only probe, as UPDS does).
  // A person refreshes later than that; the case a person can meet (close a card, refresh at once) is UPDS8.
  const settled = () => page.waitForFunction(() => { const s = window.OOT_BACK && OOT_BACK._stats && OOT_BACK._stats(); return !s || (s.ignore === 0 && s.depth <= s.levels + 1); }, null, { timeout: 2000 }).catch(() => {});
  page.reload = async (...a) => { await crash.settled(); await settled(); try { return await reload(...a); } catch (e) { if (!aborted(e)) throw e; await page.waitForLoadState('load').catch(() => {}); return null; } };
  page.goto = async (...a) => { await crash.settled(); try { return await goto(...a); } catch (e) { if (!aborted(e)) throw e; await page.waitForTimeout(500); return goto(...a); } };
  // REAL-FONTS: every face is loaded, and the page laid out in it, before a lesson measures or films anything.
  if (appFonts) for (const k of ['goto', 'reload']) { const go = page[k]; page[k] = async (...a) => { const r = await go(...a); await realFonts(page, `${label} ${k}`); return r; }; }
  return { ctx, page, origin: origin || harness.origin };
}

export async function openSetlists(page, query, origin) {
  await page.goto((origin || harness.origin) + '/' + (query ? '?' + query : ''));
  await page.waitForSelector('#tb-sets', { state: 'visible' });
  await page.waitForTimeout(2500); // let initApp's Home default settle before switching tabs
  await page.click('#tb-sets');
  await page.waitForSelector('#sll .slc, #sll [data-setlists-state="empty"], #sll [data-setlists-state="error"]', { timeout: 15000 });
}

/** Full text of each setlist card on the list screen (title + gig line + counts). */
export async function cardTexts(page) {
  return page.$$eval('#sll .slc', (cards) => cards.map((c) => c.innerText.replace(/\s+/g, ' ').trim()));
}

/** Text of the "Upcoming gig needs a setlist" banner, or '' when it is not shown. */
export async function bannerText(page) {
  return page.evaluate(() => {
    const b = document.querySelector('#sll .r636-setlist-gig-prompt');
    return b ? b.innerText.replace(/\s+/g, ' ').trim() : '';
  });
}

export async function openEditor(page, setlistName) {
  await page.locator('#sll .slc', { hasText: setlistName }).first().click();
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn', { hasText: /Rename \/ Reorder|Reorder songs/ }).click();
  await page.waitForSelector('#ssl .sr .grip', { state: 'visible' });
}

/** Opens Setlist actions → Link to Gig, which shows the editor's LINKED GIG picker. */
export async function openLinkGig(page, setlistName) {
  const card = page.locator('#sll .slc', { hasText: setlistName }).first();
  // Tapping a card toggles it open/closed; only tap when it is not already open.
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn[data-action="link-gig"]').click();
  await page.waitForSelector('#sl-linked-gig', { state: 'visible' });
}

/** Options in the LINKED GIG picker: [{ value, text, selected }]. */
export async function pickerOptions(page, selector = '#sl-linked-gig') {
  return page.$$eval(selector + ' option', (opts) => opts.map((o) => ({ value: o.value, text: o.textContent, selected: o.selected })));
}

export async function closeEditor(page) {
  await page.click('.setlist-edit-x-r886');
  await page.waitForSelector('#si', { state: 'visible' });
}

export async function editorSongIds(page) {
  return page.$$eval('#ssl .sr', (rows) => rows.map((r) => r.getAttribute('data-song-id')));
}

export async function dragSong(page, fromIndex, toIndex) {
  const before = await editorSongIds(page);
  const moved = (t) => page.waitForFunction((b) => {
    const now = Array.from(document.querySelectorAll('#ssl .sr')).map((r) => r.getAttribute('data-song-id'));
    return now.join('|') !== b.join('|');
  }, before, { timeout: t }).then(() => true, () => false);
  await page.locator('#ssl .sr .grip').nth(fromIndex).dragTo(page.locator('#ssl .sr').nth(toIndex));
  if (!(await moved(5000))) {
    // Under a loaded machine Playwright's one-step drag can drop before the row has picked up: drag again,
    // slowly, the way a finger moves. The order must still change, or the test fails.
    const g = await page.locator('#ssl .sr .grip').nth(fromIndex).boundingBox();
    const t = await page.locator('#ssl .sr').nth(toIndex).boundingBox();
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(150);
    await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 20 });
    await page.waitForTimeout(150);
    await page.mouse.up();
    if (!(await moved(5000))) throw new Error('dragSong: the order did not change after two drags');
  }
  return editorSongIds(page);
}

export async function toasts(page) {
  return page.evaluate(() => window.__toasts.slice());
}

export async function waitForToast(page, predicate, timeout = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const list = await toasts(page);
    const hit = list.find(predicate);
    if (hit) return hit;
    await page.waitForTimeout(100);
  }
  throw new Error('toast not shown; saw: ' + JSON.stringify(await toasts(page)));
}

export const isSuccess = (t) => t.color === 'rgb(6, 214, 160)';
export const isError = (t) => t.color === 'rgb(255, 71, 87)';

export async function shot(page, name) {
  if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, name + '.png') });
}

/** Whole-run check: no production traffic, only expected blocked hosts, no page errors. */
/**
 * Whole-run check. `allowLegacyPush` lists page-label prefixes of legacy (r968) pages
 * whose blocked push-worker calls are r968 behaviour (never reached; blocked here).
 */
export function assertCleanRun({ allowLegacyPush = [] } = {}) {
  const unexpectedForbidden = forbiddenRequests.filter((r) => !allowLegacyPush.some((p) => r.startsWith('[' + p) && r.includes('workers.dev')));
  assert.deepEqual(unexpectedForbidden, [], 'page tried to reach production endpoints');
  // The push host is acceptable only when every request to it came from an allowed legacy page (checked above).
  const pushAllowed = allowLegacyPush.length > 0;
  const unexpected = [...blockedHosts].filter((h) => !EXPECTED_BLOCKED.has(h) && !(pushAllowed && /workers\.dev$/.test(h)));
  assert.deepEqual(unexpected, [], 'unexpected external hosts');
  assert.deepEqual(pageErrors, [], 'uncaught page errors');
}

/** Page that records any `forbidden` text visible on screen, every frame from first paint. */
export async function startWatchedPage(label, forbidden, origin, contextOptions) {
  const s = await newMusicianPage(label, origin, contextOptions);
  await s.page.addInitScript((markers) => {
    window.__forbiddenSeen = [];
    window.__forbiddenMarkers = markers;
    const tick = () => {
      try {
        const text = document.body && (window.__forbiddenMarkers || []).length ? document.body.innerText : '';   // nothing to look for: the page isn't read (each reading lays it out)
        (window.__forbiddenMarkers || []).forEach((m) => {
          if (text.includes(m) && !window.__forbiddenSeen.includes(m)) window.__forbiddenSeen.push(m);
        });
      } catch (e) {}
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, forbidden);
  return s;
}

export async function forbiddenSeen(page) {
  return page.evaluate(() => window.__forbiddenSeen.slice());
}

/** Loads the app (optionally in band mode) and lets initApp settle on Home. */
export async function openApp(page, query, origin) {
  await page.goto((origin || harness.origin) + '/' + (query ? '?' + query : ''));
  await page.waitForSelector('#tb-home', { state: 'visible' });
  await page.waitForTimeout(2500);
}

export async function visibleText(page, selector) {
  return page.evaluate((sel) => { const el = document.querySelector(sel); return el ? el.innerText.replace(/\s+/g, ' ').trim() : ''; }, selector);
}

/** Gig details ⋮ → an item by its label (Send a gig change…, Cancel gig…, Open show view, Note for next time here,
 *  Download calendar file): the occasional gig actions live in the details ⋮, not on the card. */
export async function gigMenu(page, label) {
  await page.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  await page.locator('#detail-action-sheet .songs-sheet-btn', { hasText: label }).first().click();
}
