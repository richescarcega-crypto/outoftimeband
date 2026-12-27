// DUPLICATES-REVIEW (the bandleader, Dec 25: "nothing should be duplicated unless it's meant to be, unless it makes
// sense ... I need you to make a judgment call, not just apply a blanket policy"). Two musicians walk the whole app on
// their own phones and every screen, ⋮ menu and sheet they open is read for repeats. Only two repeats are checked here,
// because they are never right: two search boxes on one screen, and two items with the same words in one menu. Every
// other repeat (a card action and its ⋮ menu, a Home reminder that opens the real screen, a feature reachable from two
// tabs) is judged by a person in docs/audit/2026-11-29-app-audit/DUPLICATES-REVIEW.md, not blocked by a test.
//
//   DUP1 Kit starts Copper Lane from nothing, invites Zeke (who never joins) and Rue (who does), adds two songs (one with
//        lyrics and a recording), next month's gig with a published setlist, and a gig offer, all through the app.
//   DUP2 Kit (the bandleader) walks every tab, its ⋮ menu and the new screens (Find anything, Help, My notifications,
//        Invite a musician, Song details, the setlist ⋮, Stage mode, the gig offer, the Assistant).
//   DUP3 Rue (a musician) walks the same.
//   DUP4 iPhone in Safari, first time in the band: only one alerts / Home Screen notice is on screen at a time.
//
// Shortcuts a musician can't take (named, per CLAUDE.md): emulator accounts and the test build (`?accounts=1`); the
// invitation to Zeke is sent with Playwright's clock set 4 days back (days passing); invitation links are handed between
// phones by the test; the screens are read with read-only page.evaluate calls (labels, visibility); DUP4 runs Chromium
// with an iPhone's screen and Safari's user agent (not a real iPhone) and a OneSignal stand-in injected before the page
// loads, with the app pointed at a stand-in alert sender (window.OOT_BAND_PUSH) so the alerts offer is switched on.
// The inventory (every screen's controls, headings and notices, repeats marked) and pictures are written to
// $OOT_DUP_OUT when set; a few pictures are also taken in the light theme, switched with toggleDarkMode (page.evaluate).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, openHomeMenu, openInvite } from './journeys.mjs';
import { songMenu } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const OUT = process.env.OOT_DUP_OUT || '';
const CTX = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const D = 24 * 3600 * 1000;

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

// ── Reading a screen ────────────────────────────────────────────────────────────────────────────────────────────────
/** Everything a person sees in `scope` (a CSS selector; the topmost layer when it names several): controls, search
 *  boxes, headings and notices, with the words compared the way a person reads them (case, emoji and arrows ignored). */
const read = (page, scope) => page.evaluate((scope) => {
  const vis = (e) => {
    if (!e.getClientRects().length) return false;
    for (let a = e; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.05 || a.hidden) return false;
      if (a.tagName === 'DETAILS' && !a.open && a !== e && !e.closest('summary')) return false;
    }
    const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1;
  };
  const roots = Array.from(document.querySelectorAll(scope)).filter(vis);
  const root = roots[roots.length - 1];
  if (!root) return null;
  const first = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean)[0] || '';
  const norm = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
  const labelOf = (e) => {
    const l = e.querySelector('.songs-sheet-btn-label');
    return first(l ? l.textContent : (e.innerText || e.value || e.getAttribute('aria-label') || e.title));
  };
  const controls = Array.from(root.querySelectorAll('button, a[href], [role="button"], [role="menuitem"], summary, input[type="button"], input[type="submit"]'))
    .filter(vis).map((e) => ({ label: labelOf(e), aria: e.getAttribute('aria-label') || '' }))
    .filter((c) => c.label || c.aria);
  const searches = Array.from(root.querySelectorAll('input, textarea')).filter(vis)
    .filter((e) => e.type === 'search' || /search|find|look for/i.test((e.placeholder || '') + ' ' + (e.getAttribute('aria-label') || '')))
    .map((e) => ({ id: e.id, cls: e.className, placeholder: e.placeholder || e.getAttribute('aria-label') || '' }));
  const headings = Array.from(root.querySelectorAll('h1, h2, h3, h4, .songs-sheet-title, .onb-brand, .sh-title, [class*="-title"]:not(button):not(input)'))
    .filter(vis).map((e) => first(e.innerText)).filter((t) => t && t.length < 80);
  const menus = Array.from(document.querySelectorAll('.oot-action-backdrop .oot-action-sheet, #home-action-sheet')).filter(vis).map((s) => ({
    title: first((s.querySelector('.songs-sheet-title') || {}).textContent),
    items: Array.from(s.querySelectorAll('.songs-sheet-btn')).filter(vis).map(labelOf)
  }));
  // Layers on screen at once (sheets, notices, prompts): anything fixed in place that covers part of the screen.
  const layers = Array.from(document.body.children).filter(vis).filter((e) => {
    const cs = getComputedStyle(e); if (cs.position !== 'fixed') return false;
    const r = e.getBoundingClientRect(); return r.width * r.height > 0.08 * innerWidth * innerHeight && !/^(tb|toast)/.test(e.id);
  }).map((e) => (e.id || String(e.className).split(' ')[0]) + ': ' + first(e.innerText).slice(0, 70));
  const dupes = (arr) => { const m = {}; arr.forEach((x) => { const k = norm(x); if (k) (m[k] = m[k] || []).push(x); }); return Object.values(m).filter((v) => v.length > 1).map((v) => v[0] + ' ×' + v.length); };
  return {
    controls: controls.map((c) => c.label || c.aria),
    controlDupes: dupes(controls.map((c) => c.label || c.aria)),
    searches, headings, headingDupes: dupes(headings),
    menus: menus.map((m) => Object.assign(m, { dupes: dupes(m.items) })),
    layers
  };
}, scope);

const inventory = { };
// Screens whose picture goes in the review in both themes (the theme is switched with toggleDarkMode, page.evaluate).
const BOTH = /song-details|kim-iphone|stagemode|setlists$|help$|find-stage/;
async function shot(page, name) {
  if (!OUT) return;
  fs.mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: path.join(OUT, name + '.png') });
  if (!BOTH.test(name)) return;
  await page.evaluate(() => { if (!document.body.classList.contains('light') && typeof window.toggleDarkMode === 'function') window.toggleDarkMode(); });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(OUT, name + '-light.png') });
  await page.evaluate(() => { if (document.body.classList.contains('light') && typeof window.toggleDarkMode === 'function') window.toggleDarkMode(); });
}
/** Reads a screen, records it, and checks the two things that are never right. */
async function look(page, who, name, scope) {
  await page.waitForTimeout(450);
  const r = await read(page, scope);
  assert.ok(r, who + ' / ' + name + ': nothing on screen for ' + scope);
  (inventory[who] = inventory[who] || {})[name] = r;
  await shot(page, who + '-' + name);
  assert.ok(r.searches.length <= 1, who + ' / ' + name + ': one search box per screen, found ' + JSON.stringify(r.searches));
  for (const m of r.menus) assert.deepEqual(m.dupes, [], who + ' / ' + name + ': menu "' + m.title + '" lists the same item twice: ' + m.items.join(' | '));
  return r;
}
function writeInventory() {
  if (!OUT) return;
  fs.writeFileSync(path.join(OUT, 'inventory.json'), JSON.stringify(inventory, null, 1));
}
async function closeTop(page) {
  const x = page.locator('.oot-action-backdrop .songs-sheet-x:visible');
  if (await x.count()) { await x.last().click(); await page.waitForTimeout(250); return; }
  await page.keyboard.press('Escape').catch(() => {});
}
/** A closed screen can hand back to the ⋮ menu it came from (CLOSE-BACK): close that too, as a person would. */
async function settle(page) {
  for (let i = 0; i < 3 && await page.locator('.oot-action-backdrop .songs-sheet-x:visible').count(); i++) await closeTop(page);
}
async function menu(page, btnSel) {
  await page.locator(btnSel).first().click();
  await page.waitForSelector('.oot-action-backdrop .oot-action-sheet, #home-action-sheet', { timeout: 6000 });
}

// ── The band, from nothing ──────────────────────────────────────────────────────────────────────────────────────────
function friday() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  return { months: 1, day: d.getDate() + 7 };
}
async function addSong(page, title, artist, yt) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-artist-edit', artist);
  if (yt) await page.fill('#si-yt', yt);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
async function openSong(page, title) {
  await J.openTab(page, 'songs', '#library-list');
  await page.locator('#library-list .song-lib-card', { hasText: title }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-body');
}
const closeSong = (page) => page.locator('#song-info-modal.on [aria-label="Close song details"]').first().click();
async function setlistMenu(page, name) {
  await J.openTab(page, 'sets', '#sll .slc');
  const card = page.locator('#sll .slc', { hasText: name }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.waitForSelector('.oot-action-backdrop .oot-action-sheet');
}
async function makeLink(page, forName) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await openInvite(page);
  await page.waitForSelector('#oot-invite .inv-create');
  if (forName) await page.fill('#oot-invite .inv-for', forName);
  await page.click('#oot-invite .inv-create');
  await page.waitForSelector('#oot-invite .inv-link');
  const link = await page.inputValue('#oot-invite .inv-link');
  await page.click('#oot-invite .inv-close');
  return link;
}

let kit, rue, F;
test('DUP1 Kit starts a band from nothing: invites, songs with lyrics, a gig with a published setlist, a gig offer', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  F = friday();
  kit = await J.phone('DUP-kit', [], null, CTX);
  const k = kit.page;
  await J.startBand(kit, 'Kit Lane', 'kit@copperlane.example.test', 'Copper Lane');
  // Days pass: Zeke's invitation waits 4 days unanswered (Home reminds the leader after 3).
  // The app sends a just-opened band to Home for its first second (initApp's start-up timers). Moving Playwright's clock
  // back while those are pending left them running under the fake clock, and they pulled the Mates tap back to Home
  // (CI, Dec 26: DUP1's Invite a musician "not visible"). The leader looks at Home a moment first, as a person would.
  await k.waitForTimeout(1500);
  const realNow = Date.now();
  await k.clock.install({ time: new Date(realNow - 4 * D) });
  await makeLink(k, 'Zeke (keys)');
  await k.clock.setSystemTime(new Date());
  rue = await J.phone('DUP-rue', [], null, CTX);
  await J.join(rue, await makeLink(k, 'Rue (bass)'), 'Rue Park', 'rue@copperlane.example.test', 'Copper Lane');

  await J.openTab(k, 'songs', '#library-list');
  await addSong(k, 'Harbor Lights', 'Mira Holt', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await addSong(k, 'Salt and Rain', 'The Fictionals');
  await openSong(k, 'Harbor Lights');
  await songMenu(k, '.sd-lyr-add');
  await k.fill('#oot-lyred .lyr-text', '[Verse 1]\nThe harbor lights are low tonight\nThe boats are coming in\n[Chorus]\nSing it out, sing it out\nUntil the tide comes in');
  await k.click('#oot-lyred .lyr-save');
  await waitForToast(k, (t) => /Lyrics saved/.test(t.text));
  await closeSong(k);

  await J.addGig(k, { months: F.months, day: F.day, name: 'Dockside Friday', venue: 'The Copper Kettle', loadin: '6', settime: '8' });
  await J.openTab(k, 'sets', '#setlists-menu-btn');
  await k.click('#setlists-menu-btn');
  await k.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await k.fill('#r636-setlist-name', 'Dockside Set');
  const opt = await k.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Dockside Friday/.test(x[1])));
  await k.selectOption('#r636-setlist-gig', opt[0]);
  await k.click('#r636-create-save');
  await waitForToast(k, (t) => t.text === 'Linked setlist created');
  await k.click('#r639-empty-add-songs');
  await k.waitForSelector('#song-picker', { state: 'visible' });
  for (const t of ['Harbor Lights', 'Salt and Rain']) await k.locator('#picker-list > div', { hasText: t }).first().click();
  await k.click('#song-picker button[onclick="addPickedSongs()"]');
  await k.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 2, null, { timeout: 15000 });
  await k.click('.setlist-edit-x-r886');
  await setlistMenu(k, 'Dockside Set');
  await k.locator('button.songs-sheet-btn', { hasText: 'Publish for the gig' }).first().click();
  await k.click('#oot-pub .pub-save');
  await waitForToast(k, (t) => /^Published revision 1/.test(t.text));

  // A gig offer for the Saturday after the gig: Calendar → the day → Gig offer → Post to the band.
  await J.openTab(k, 'cal', '#sc-cal .dc');
  await J.toMonth(k, F.months);
  await k.locator('#sc-cal .dc', { has: k.locator('.dn', { hasText: new RegExp('^' + (F.day + 1) + '$') }) }).first().click();
  await k.waitForSelector('#evm.on');
  await k.locator('#evm button[data-type="gigoffer"]').click();
  await k.waitForSelector('#reh-sheet .gof-form');
  await k.fill('#reh-sheet .gof-f-venue', 'Elks Lodge');
  await k.fill('#reh-sheet .gof-f-settime', '20:00');
  await k.click('#reh-sheet .gof-send');
  await waitForToast(k, (t) => /Gig offer sent/.test(t.text));
  await k.waitForSelector('#reh-sheet .gof-status .gof-card');
  await look(k, 'kit', 'gigoffer-sent', '#reh-sheet');
  await k.click('#reh-sheet [aria-label="Close"]');
  await k.waitForSelector('#reh-sheet', { state: 'detached' });
});

/** One phone's walk: every tab, its ⋮ menus, and the newer screens. */
async function walk(s, who, leader) {
  const p = s.page;
  await p.waitForFunction(() => (window.sets || []).some((x) => x.name === 'Dockside Set') && (window.library || []).length === 2, null, { timeout: 20000 });
  // Home and its ⋮
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForTimeout(1500);
  await look(p, who, 'home', '#sc-home');
  await openHomeMenu(p);
  // Open every collapsed group so nothing in the menu is missed.
  for (const sm of await p.locator('#home-menu-popup details:not([open]) > summary').all()) await sm.click().catch(() => {});
  await look(p, who, 'home-menu', '#home-action-sheet');
  await settle(p);
  // Find anything
  await openHomeMenu(p); await p.click('#home-action-sheet .oot-find-entry'); await p.waitForSelector('#oot-find #fnd-input');
  await look(p, who, 'find', '#oot-find');
  await p.fill('#oot-find #fnd-input', 'stage'); await look(p, who, 'find-stage', '#oot-find');
  await p.fill('#oot-find #fnd-input', 'alerts'); await look(p, who, 'find-alerts', '#oot-find');
  await p.fill('#oot-find #fnd-input', 'invite'); await look(p, who, 'find-invite', '#oot-find');
  await p.goBack({ waitUntil: 'commit' }).catch(() => {});
  await p.waitForSelector('#oot-find', { state: 'detached', timeout: 5000 }).catch(async () => { await p.locator('#oot-find [aria-label^="Close"]').first().click(); });
  await settle(p);
  // Help
  await J.openTab(p, 'home', '#home-menu-btn');
  await openHomeMenu(p); await p.click('#home-action-sheet .hm-help'); await p.waitForSelector('#oot-help #hlp-find-input');
  await look(p, who, 'help', '#oot-help');
  await p.fill('#oot-help #hlp-find-input', 'stage'); await look(p, who, 'help-stage', '#oot-help');
  await p.fill('#oot-help #hlp-find-input', 'alerts'); await look(p, who, 'help-alerts', '#oot-help');
  if (OUT) {
    // Every lesson title on Help, for the duplicate-lessons check (read, not asserted).
    inventory[who]['help-lessons'] = await p.evaluate(() => { const i = document.getElementById('hlp-find-input'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true }));
      return Array.from(document.querySelectorAll('#oot-help .hlp-item b')).map((e) => e.textContent.trim()); });
  }
  await p.locator('#oot-help [aria-label^="Close"], #oot-help .hlp-x, #oot-help .oot-close').first().click();
  await p.waitForSelector('#oot-help', { state: 'detached', timeout: 5000 }).catch(() => {});
  await settle(p);
  // My notifications
  await J.openTab(p, 'home', '#home-menu-btn');
  await openHomeMenu(p); await p.click('#home-menu-popup .hm-notif'); await p.waitForSelector('#oot-prefs .np-row');
  await look(p, who, 'notifications', '#oot-prefs');
  await p.click('#oot-prefs .np-close');
  await settle(p);

  // Calendar
  await J.openTab(p, 'cal', '#sc-cal .dc');
  await look(p, who, 'calendar', '#sc-cal');
  for (const b of ['#calendar-hero-menu-btn', '#cal-events-menu-btn']) {
    if (!(await p.locator(b + ':visible').count())) continue;
    await menu(p, b + ':visible'); await look(p, who, 'calendar-menu' + b.replace(/[#-]/g, '_'), '.oot-action-backdrop'); await closeTop(p);
  }
  // The gig's details (Calendar → the day)
  await J.openGig(p, { months: F.months, day: F.day }).catch(() => {});
  if (await p.locator('#gig-detail-modal.on').count()) { await look(p, who, 'gig-details', '#gig-detail-modal.on'); await J.closeOverlays(p); }
  // The gig offer from Home
  await J.openTab(p, 'home', '#home-menu-btn');
  if (await p.locator('#home-gigoffer:not([hidden]) .gof-what').count()) {
    await p.click('#home-gigoffer .gof-what'); await p.waitForSelector('#reh-sheet');   // GOF-CARD-TAP: the card opens the offer
    await look(p, who, 'gigoffer', '#reh-sheet');
    await p.click('#reh-sheet [aria-label="Close"]'); await p.waitForSelector('#reh-sheet', { state: 'detached' });
  }
  // Songs, its ⋮, Song details
  await J.openTab(p, 'songs', '#library-list');
  await look(p, who, 'songs', '#sc-songs');
  await menu(p, '#songs-menu-btn:visible, #song-search-filter-btn:visible'); await look(p, who, 'songs-menu', '.oot-action-backdrop'); await closeTop(p);
  await openSong(p, 'Harbor Lights'); await p.waitForSelector('#si-facts');
  await look(p, who, 'song-details', '#song-info-modal.on');
  await songMenu(p); await look(p, who, 'song-menu', '.oot-action-backdrop'); await closeTop(p);
  await closeSong(p);
  // Setlists, its ⋮, the setlist ⋮, Stage mode
  await J.openTab(p, 'sets', '#sll .slc');
  await look(p, who, 'setlists', '#sc-sets');
  if (await p.locator('#setlists-menu-btn:visible').count()) { await menu(p, '#setlists-menu-btn'); await look(p, who, 'setlists-menu', '.oot-action-backdrop'); await closeTop(p); }
  await setlistMenu(p, 'Dockside Set'); await look(p, who, 'setlist-kebab', '.oot-action-backdrop');
  await p.locator('button.songs-sheet-btn', { hasText: 'Stage mode' }).first().click();
  await p.waitForSelector('#oot-stagemode');
  await look(p, who, 'stagemode', '#oot-stagemode');
  await p.click('#oot-stagemode .sm-x'); await p.waitForSelector('#oot-stagemode', { state: 'detached' }); await settle(p);
  // Chat
  await J.openTab(p, 'chat', '#chat-menu-btn');
  await look(p, who, 'chat', '#sc-chat');
  await menu(p, '#chat-menu-btn'); await look(p, who, 'chat-menu', '.oot-action-backdrop'); await closeTop(p);
  // Mates, its ⋮, Invite
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await look(p, who, 'mates', '#sc-band');
  await menu(p, '#band-roster-menu-btn'); await look(p, who, 'mates-menu', '.oot-action-backdrop'); await closeTop(p);
  if (leader) { await openInvite(p); await p.waitForSelector('#oot-invite .inv-create'); await look(p, who, 'invite', '#oot-invite'); await p.click('#oot-invite .inv-close'); await settle(p); }
  // Pay
  await J.openTab(p, 'pay', '#pay-menu-btn').catch(() => {});
  if (await p.locator('#sc-pay.on').count()) {
    await look(p, who, 'pay', '#sc-pay');
    await menu(p, '#pay-menu-btn'); await look(p, who, 'pay-menu', '.oot-action-backdrop'); await closeTop(p);
  }
  // The Assistant (staging builds), from Home ⋮
  await J.openTab(p, 'home', '#home-menu-btn');
  await openHomeMenu(p);
  const as = p.locator('#home-menu-popup button', { hasText: /Assistant/ });
  if (await as.count()) { await as.first().click(); await p.waitForTimeout(800); await look(p, who, 'assistant', '.oot-sheet-ov, [role="dialog"]'); await p.keyboard.press('Escape').catch(() => {}); await closeTop(p); }
  else await settle(p);
  // A ⋮ menu left in the page, unseen, after the screen it opened has closed (read, not asserted: CLOSE-BACK's area).
  (inventory[who] = inventory[who] || {}).leftoverMenus = await p.$$eval('.oot-action-backdrop', (els) => els.map((e) => (e.id || '') + ' ' + ((e.querySelector('.songs-sheet-x') || {}).getAttribute ? e.querySelector('.songs-sheet-x').getAttribute('aria-label') : '') + (e.getClientRects().length ? ' (on screen)' : ' (not on screen)')));
  writeInventory();
}

test('DUP2 the bandleader walks every tab, menu and new screen: one search box per screen, no menu item twice', { timeout: 420000 }, async () => {
  await walk(kit, 'kit', true);
});
test('DUP3 a musician walks the same: one search box per screen, no menu item twice', { timeout: 420000 }, async () => {
  await walk(rue, 'rue', false);
});

// ── DUP4: the alerts prompts on an iPhone ───────────────────────────────────────────────────────────────────────────
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
function oneSignalStandIn() {
  // A first time on this phone: the test harness presets the Home Screen notice and the tutorials card off for other
  // tests (app-page.mjs); a new musician has neither, so they come back here (once, so a choice made later sticks).
  try { if (sessionStorage.getItem('dup-fresh') !== '1') { localStorage.removeItem('oot_ios_install_done'); localStorage.removeItem('oot_tut_welcome'); sessionStorage.setItem('dup-fresh', '1'); } } catch (e) {}
  const sub = { optedIn: false, async optIn() { sub.optedIn = true; } };
  const OS = { async init() {}, User: { externalId: null, PushSubscription: sub, async getTags() { return {}; }, async addTags() {}, async removeTags() {} },
    async login() {}, async logout() {}, Notifications: { permission: false, permissionNative: 'default', async requestPermission() {}, addEventListener() {} }, Slidedown: { async promptPush() {} } };
  window.OneSignal = OS;
  window.OneSignalDeferred = { push(fn) { try { fn(OS); } catch (e) {} } };
  window.OOT_BAND_PUSH = { url: 'http://127.0.0.1:9/push', appId: '00000000-0000-4000-8000-000000000000' };
}
test('DUP4 iPhone in Safari, first time in the band: one first-run notice at a time, and the Home Screen steps aren\'t repeated right after Not now', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const kim = await J.phone('DUP-kim', [], oneSignalStandIn, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: SAFARI });
  const kp = kim.page;
  await J.startBand(kim, 'Kim Ash', 'kim@example.test', 'Fictional Fridays');
  // The first minute on Home, as a new musician answers each notice in turn: Not now / Got it.
  const NOTICES = { 'oot-tutwelcome': 'tutorials welcome', 'oot-alert-offer': 'alerts offer', 'oot-ios-install': 'Home Screen steps' };
  const order = [];
  let both = 0, lastNotNow = '';
  for (let i = 0; i < 120; i++) {
    const on = await kp.evaluate((ids) => ids.filter((id) => { const e = document.getElementById(id); return e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'; }), Object.keys(NOTICES));
    if (on.length > 1) { both++; if (both === 1) await shot(kp, 'kim-iphone-two-at-once'); }
    const top = on[on.length - 1];
    if (top && order[order.length - 1] !== NOTICES[top]) { order.push(NOTICES[top]); await shot(kp, 'kim-iphone-' + order.length + '-' + top.replace('oot-', '')); }
    if (top === 'oot-tutwelcome') {
      const b = kp.locator('#oot-tutwelcome .tw-later:visible, #oot-tutwelcome .tw-ok:visible');
      if (await b.count()) await b.first().click().catch(() => {});
    } else if (top === 'oot-alert-offer') { await kp.click('#oot-alert-offer .aof-later'); lastNotNow = 'alerts offer'; }
    else if (top === 'oot-ios-install') break;
    await kp.waitForTimeout(500);
  }
  (inventory.kim = inventory.kim || {}).firstRun = { order, twoAtOnce: both };
  writeInventory();
  assert.equal(both, 0, 'one first-run notice at a time: ' + order.join(' → '));
  assert.ok(order.includes('alerts offer') || order.includes('Home Screen steps'), 'an iPhone in Safari is told how to get alerts: ' + order.join(' → '));
  // Not now on the alerts offer (which already says alerts need the app on the Home Screen) isn't followed by the
  // Home Screen steps a moment later: that would be the same ask twice in a row.
  if (lastNotNow) assert.ok(!order.slice(order.indexOf('alerts offer') + 1).includes('Home Screen steps'), 'asked twice in a row: ' + order.join(' → '));

  // Not now on the Home Screen steps ("We'll remind you in a few days"), then Kim opens the app again: the alerts offer
  // mustn't ask the same thing (alerts need the app on the Home Screen) the next time she opens it.
  if (order[order.length - 1] === 'Home Screen steps') {
    await kp.click('#oot-ios-install .ii-later');
    await kp.reload();
    await J.homeShows(kp, 'Fictional Fridays');
    const again = [];
    for (let i = 0; i < 24; i++) {
      const on = await kp.evaluate((ids) => ids.filter((id) => { const e = document.getElementById(id); return e && e.getClientRects().length; }), Object.keys(NOTICES));
      on.forEach((x) => { if (!again.includes(NOTICES[x])) again.push(NOTICES[x]); });
      if (on.length) await shot(kp, 'kim-iphone-reopened-' + on[0].replace('oot-', ''));
      await kp.waitForTimeout(500);
    }
    inventory.kim.reopenedAfterNotNow = again;
    writeInventory();
    assert.deepEqual(again, [], 'reopened after Not now on the Home Screen steps: asked again by ' + again.join(', '));
  }
  // Belt and braces for a slow phone, where the steps can appear before the offer's timer: with the steps on screen
  // the offer waits (SHORTCUT: the offer is called with page.evaluate while the steps are open, as its timer would).
  await kp.evaluate(() => { localStorage.removeItem('oot_ios_install_later'); localStorage.removeItem('oot_ios_install_done'); window._ootIosInstall.show(); });
  await kp.waitForSelector('#oot-ios-install');
  await kp.evaluate(() => { Object.keys(localStorage).filter((k) => k.indexOf('oot_alert_offer_') === 0).forEach((k) => localStorage.removeItem(k)); _ootMaybeOfferPhoneAlerts(true); });
  await kp.waitForTimeout(600);
  assert.equal(await kp.locator('#oot-alert-offer').count(), 0, 'no alerts offer on top of the Home Screen steps');
});
