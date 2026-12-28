// Browser tests: a first-time bandleader's first session on a phone-width screen, using only
// what's visible on each screen (no menu knowledge needed), in dark and light themes.
// Local emulators, fictional people and images.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build;
//   - image files are handed to the picker with setInputFiles;
//   - a phone is emulated with Playwright (412×915, touch, scale 3.5); the clipboard is granted.
//
// Screenshots for review: OOT_WRITE_FIRST_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/firstsession/.
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, isSuccess } from './app-page.mjs';
import { journeys, openInvite } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const GALAXY = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 3.5, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_FIRST_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'firstsession') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-first-'));
const snap = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png') });

/** Text contrast of an element against its effective background (WCAG ratio). */
const contrast = (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s); if (!el) return 0;
  const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  // Effective background: blend translucent layers from the element up to the page.
  let layers = []; let e = el;
  while (e) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c[3] === undefined || c[3] > 0)) layers.push(c); if (c.length >= 3 && (c[3] === undefined || c[3] >= 0.95)) break; e = e.parentElement; }
  let bg = layers.length && (layers[layers.length - 1][3] === undefined || layers[layers.length - 1][3] >= 0.95) ? layers.pop().slice(0, 3) : (document.body.classList.contains('light') ? [255, 255, 255] : [6, 14, 28]);   // the page: #060e1c (the live look; PAGES-BACK-TO-LIVE)
  while (layers.length) { const c = layers.pop(); const a = c[3] === undefined ? 1 : c[3]; bg = [0, 1, 2].map((i) => c[i] * a + bg[i] * (1 - a)); }
  const fg = rgb(getComputedStyle(el).color);
  const L1 = lum(fg), L2 = lum(bg);
  return Math.round(((Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)) * 100) / 100;
}, sel);
const inView = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.top < innerHeight && r.bottom > 0; }, sel);
async function bandId(name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', name).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}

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

test('FS1 a first-time bandleader finds every first action on screen: logo, invite, song, setlist, contact (dark and light); a musician and a second band see the right things', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('FS1-rich', [], null, GALAXY);
  await J.startBand(rich, 'Rich Rocker', 'rich@example.test', 'Out of Time Preview');
  const B = await bandId('Out of Time Preview');

  // Empty screens, both themes: each shows what it is and its first action, readable.
  for (const theme of ['dark', 'light']) {
    if (theme === 'light') {
      await J.openTab(rich.page, 'home', '#home-menu-btn');
      await rich.page.click('#home-menu-btn');
      await rich.page.locator('button:visible', { hasText: 'Display mode' }).click();
      await rich.page.click('#mode-btn');
      await rich.page.waitForFunction(() => document.body.classList.contains('light'));
      await rich.page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => rich.page.keyboard.press('Escape'));
    }
    await J.openTab(rich.page, 'home', '#oot-home-logo');
    assert.ok(await inView(rich.page, '#oot-home-logo .oot-logo-add'), theme + ': Add band logo on Home');
    const overlap = await rich.page.evaluate(() => { const a = document.querySelector('#oot-home-logo .oot-logo-add').getBoundingClientRect(), t = document.querySelector('#sc-home .hero-tagline').getBoundingClientRect(), h = document.getElementById('home-header-row').getBoundingClientRect(); return { tag: a.bottom > t.top + 4 && a.top < t.bottom, head: a.top < h.bottom }; });
    assert.deepEqual(overlap, { tag: false, head: false }, theme + ': Add band logo clear of the band name and the header');
    assert.equal(await rich.page.getAttribute('#oot-band-bar .bb-mark', 'aria-label'), 'Add band logo', 'the initials are the logo button');
    await snap(rich.page, `home-${theme}`);
    await J.openTab(rich.page, 'band', '#oot-mates-invite');
    assert.match(await rich.page.innerText('#oot-mates-invite'), /Invite your first bandmate.*It's just you so far\. Bandmates join with their own account .*Add contact.*Mates ⋮ → Invitations.*Invite a musician/s);
    assert.ok(await inView(rich.page, '#oot-mates-invite .oot-invite-btn'), theme + ': Invite a musician visible on Mates');
    assert.ok(await contrast(rich.page, '#oot-mates-invite') >= 4.5, theme + ': Mates card readable ' + await contrast(rich.page, '#oot-mates-invite'));
    await snap(rich.page, `mates-${theme}`);
    await J.openTab(rich.page, 'songs', '#library-list [data-library-state="empty"]');
    assert.ok(await inView(rich.page, '#library-list .oot-first-song'), theme + ': + Add new song visible');
    assert.equal(await rich.page.innerText('#songs-hero-sub'), 'YOUR BAND\'S SONGS', 'no Out of Time tagline in another band');
    assert.ok(await contrast(rich.page, '#library-list [data-library-state="empty"]') >= 4.5, theme + ': Songs empty text readable ' + await contrast(rich.page, '#library-list [data-library-state="empty"]'));
    await snap(rich.page, `songs-${theme}`);
    await J.openTab(rich.page, 'sets', '#sll [data-setlists-state="empty"]');
    assert.ok(await inView(rich.page, '#sll .oot-first-setlist'), theme + ': + Add setlist visible');
    assert.ok(await contrast(rich.page, '#sll [data-setlists-state="empty"]') >= 4.5, theme + ': Setlists empty text readable');
    await snap(rich.page, `setlists-${theme}`);
  }

  // Logo: from the initials in the band bar.
  await J.openTab(rich.page, 'home', '#oot-home-logo');
  await rich.page.click('#oot-band-bar .bb-mark');
  await rich.page.waitForSelector('#oot-media[data-slot="logo"]');
  await rich.page.click('#oot-media .med-close');               // cancel: nothing changes
  assert.equal(await rich.page.getAttribute('#oot-band-bar .bb-mark', 'aria-label'), 'Add band logo');
  await rich.page.click('#oot-home-logo .oot-logo-add');        // and from Home
  await rich.page.setInputFiles('#oot-media .med-file-any', path.join(FIX, 'alpha-logo-transparent.png'));
  await rich.page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await rich.page.click('#oot-media .med-save');
  await waitForToast(rich.page, (t) => t.text === 'Band logo saved');
  await rich.page.waitForSelector('#oot-band-bar .bb-mark img');
  assert.equal(await rich.page.getAttribute('#oot-band-bar .bb-mark', 'aria-label'), 'Change band logo');
  assert.equal(await rich.page.locator('#oot-home-logo .oot-logo-btn').count(), 0, 'no button over the logo: Change logo is in Home ⋮');
  await rich.page.click('#home-menu-btn');
  assert.equal(await rich.page.innerText('#home-menu-popup .hm-change-logo .songs-sheet-btn-label'), 'Change logo');
  await J.closeSheet(rich.page);
  assert.equal(await rich.page.locator('#oot-home-photo .oot-home-photo-add').count(), 1, 'the logo is separate from the Home photo');

  // Invite: from the visible button; copy; reopen shows the active invitation.
  await J.openTab(rich.page, 'band', '#oot-mates-invite');
  await openInvite(rich.page);
  await rich.page.click('#oot-invite .inv-create');
  await rich.page.waitForSelector('#oot-invite .inv-link');
  const link = await rich.page.inputValue('#oot-invite .inv-link');
  await rich.page.click('#oot-invite .inv-copy');
  await waitForToast(rich.page, (t) => t.text.startsWith('Link copied') && isSuccess(t));
  assert.equal(await rich.page.evaluate(() => navigator.clipboard.readText()), link);
  await rich.page.click('#oot-invite .inv-close');
  await openInvite(rich.page);
  await rich.page.waitForFunction(() => /Pending · works until/.test(document.getElementById('oot-invite').innerText), null, { timeout: 10000 });
  await rich.page.click('#oot-invite .inv-close');

  // Contact: empty card says what a contact is; + Add Contact; cancel, then save.
  // The Contacts panel (visible, labelled) opens to its empty state and + Add Contact.
  await rich.page.click('#contacts-pill');
  await rich.page.waitForSelector('#contacts-list [data-contacts-state="empty"]', { state: 'visible' });
  assert.match(await rich.page.innerText('#contacts-list'), /Contacts don't join the band; to add a bandmate, use Mates ⋮ → Invitations/);
  await rich.page.locator('#contacts-add-btn button').scrollIntoViewIfNeeded();
  assert.ok(await inView(rich.page, '#contacts-add-btn button'), '+ Add contact visible once Contacts is open');
  await rich.page.click('#contacts-add-btn button');
  await rich.page.waitForSelector('#contact-modal.on #ct-name');
  await rich.page.click('#contact-modal [onclick="clM(\'contact-modal\')"]');
  await rich.page.waitForFunction(() => !document.getElementById('contact-modal').classList.contains('on'), null, { timeout: 5000 });
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${B}/contacts`)).length, 0, 'cancel saves nothing');
  await rich.page.click('#contacts-add-btn button');
  await rich.page.fill('#ct-name', 'Fictional Sound Tech');
  await rich.page.fill('#ct-role', 'Sound');
  await rich.page.click('#contact-save-btn');
  await rich.page.waitForFunction(() => /Fictional Sound Tech/.test(document.getElementById('contacts-list').innerText), null, { timeout: 15000 });

  // Song: + Add new song; cancel keeps the empty state; save replaces it.
  await J.openTab(rich.page, 'songs', '#library-list');
  await rich.page.click('#library-list .oot-first-song');
  await rich.page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await rich.page.click('#song-info-modal [aria-label="Close song details"]');
  assert.ok(await inView(rich.page, '#library-list .oot-first-song'), 'still empty after cancel');
  await rich.page.click('#library-list .oot-first-song');
  await rich.page.fill('#si-title-edit', 'Midnight Ferry');
  await rich.page.fill('#si-key', 'E');
  await rich.page.click('#si-save-btn');
  await rich.page.waitForFunction(() => /Midnight Ferry/.test(document.getElementById('library-list').innerText) && !document.querySelector('#library-list [data-library-state="empty"]'), null, { timeout: 15000 });

  // Setlist: + Add setlist; cancel; create.
  await J.openTab(rich.page, 'sets', '#sll');
  await rich.page.click('#sll .oot-first-setlist');
  await rich.page.waitForSelector('#r636-setlist-name');
  await rich.page.click('#r636-create-x');
  assert.ok(await inView(rich.page, '#sll .oot-first-setlist'), 'still empty after cancel');
  await rich.page.click('#sll .oot-first-setlist');
  await rich.page.fill('#r636-setlist-name', 'First Set');
  await rich.page.click('#r636-create-save');
  // The new setlist opens straight away in its editor (CREATE-SETLIST-FLASH, 3a6637a); its × returns to the list.
  await rich.page.waitForSelector('.setlist-edit-x-r886', { state: 'visible', timeout: 15000 });
  await rich.page.click('.setlist-edit-x-r886');
  await rich.page.waitForSelector('#sll .slc', { timeout: 15000 });
  assert.equal(await rich.page.locator('#sll [data-setlists-state="empty"]').count(), 0);

  // Reopen: logo, contact, song and setlist are still there.
  await rich.page.reload();
  await J.homeShows(rich.page, 'Out of Time Preview');
  await rich.page.waitForSelector('#oot-band-bar .bb-mark img', { timeout: 15000 });
  await J.openTab(rich.page, 'songs', '#library-list .song-lib-card');
  await J.openTab(rich.page, 'sets', '#sll .slc');

  // A musician joins: no invite button, no logo controls; the band's logo shows.
  const sam = await J.phone('FS1-sam', [], null, GALAXY);
  await J.join(sam, link, 'Sam Member', 'sam@example.test', 'Out of Time Preview');
  await J.openTab(sam.page, 'band', '#band-roster-menu-btn');
  assert.equal(await sam.page.locator('#oot-mates-invite').count(), 0, 'a musician gets the roster first, no invite panel');
  await sam.page.click('#band-roster-menu-btn');
  assert.equal(await sam.page.locator('#band-roster-action-sheet .rm-invite').count(), 0, 'and no Invite in ⋮');
  await sam.page.click('#band-roster-action-sheet .songs-sheet-x');
  await J.openTab(sam.page, 'home', '#home-menu-btn');
  await sam.page.waitForSelector('#oot-band-bar .bb-mark img', { timeout: 15000 });
  assert.equal(await sam.page.locator('#oot-band-bar button.bb-mark').count(), 0, 'members can\'t change the logo');
  assert.equal(await sam.page.locator('#oot-home-logo .oot-logo-btn').count(), 0);
  await snap(sam.page, 'member-home');

  // Rich starts a second band: initials and Add band logo there; switching back shows the logo.
  await J.openTab(rich.page, 'home', '#home-menu-btn');
  await rich.page.click('#home-menu-btn');
  await rich.page.locator('button:visible', { hasText: 'Create another band' }).click();
  await J.waitOnb(rich.page, 'create-band');
  await rich.page.fill('#oot-onboard .onb-band-name', 'Second Test Band');
  // SWITCH-BAND-LATE (Dec 28; CI caught it by chance): on a slow signal the band list comes back late, and Home ⋮ had no Your
  // bands row until it did. Shortcut a customer can't take: the list's read is held up by script (6 s), to stand in for that signal.
  await rich.page.evaluate(() => { const S = window.OOT_BAND_SETUP, real = S.myBands; S.myBands = function (...a) { S.myBands = real; return new Promise((ok) => setTimeout(ok, 6000)).then(() => real.apply(S, a)); }; });
  await rich.page.click('#oot-onboard .onb-create-band');
  await J.homeShows(rich.page, 'Second Test Band');
  await rich.page.waitForFunction(() => document.querySelector('#oot-band-bar .bb-mark').getAttribute('aria-label') === 'Add band logo' && !document.querySelector('#oot-band-bar .bb-mark img'), null, { timeout: 15000 });
  await rich.page.click('#home-menu-btn');
  assert.equal(await rich.page.locator('.hm-switch-band').count(), 1, 'Home ⋮ offers Your bands as soon as the second band is open');
  await rich.page.keyboard.press('Escape'); await rich.page.waitForTimeout(300);
  if (await rich.page.locator('.hm-switch-band:visible').count()) await rich.page.locator('.songs-sheet-x:visible').first().click();
  await J.switchBand(rich.page, 'Out of Time Preview');
  await rich.page.waitForSelector('#oot-band-bar .bb-mark img', { timeout: 15000 });
  for (const s of [rich, sam]) await s.ctx.close();
});
