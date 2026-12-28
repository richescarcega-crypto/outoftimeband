// Browser test: the Galaxy review of staging 7a11a48, as a one-member band and then with a second member.
// Rich (owner, alone at first): Import or paste songs with a song already in Songs, a song pasted twice and a row he corrects
// ("Add 4 songs"); Add Song → Find with a pasted YouTube link (the exact link kept, the uploader not taken for the
// artist, length filled, his own typing kept) and the duplicate warning; two gigs → Setlists' one compact
// "Needs setlist" row (nearest first, the other on request) → Add setlist with the gig preselected → it clears;
// partial lengths on the collapsed card and Find missing times (Type time) updating the total; the gig details' labeled Flyer and
// Setlist actions with the occasional actions under ⋮; Calendar ⋮ → Rehearsal proposals → + New proposal and, alone in the band,
// "Ready to confirm"; Month's quiet Next gig shortcut (not in Agenda); a song suggestion in its own view, back to
// Pending at the new suggestion, the auto-yes explained, Accept into Songs, then History. Then Dana joins:
// "Vote needed" for her, nothing for Rich until she votes, then "Ready to confirm" for Rich.
//
// Shortcuts a customer can't take: accounts are made in the emulator; YouTube (oEmbed, search, video length) is
// answered by the test (page.route), and the search key is injected (addInitScript) as a deploy would configure it.
// Light mode for the paste-preview screenshots and contrast check is switched with the app's own toggleDarkMode
// through page.evaluate.
// Everything else is done by tapping and typing on a 412 px phone.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, gigMenu } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { measure, ratios } from './contrast.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Harbor Five';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_GR_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-gr-'));

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

const shot = async (page, name) => { await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } }); await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();

async function fakeYouTube(page) {
  await page.route('https://www.youtube.com/oembed**', (route) => route.fulfill({ json: { title: 'Valerie (Live at the Pier) | Night Owls cover', author_name: 'festivalfan88', thumbnail_url: 'https://i.ytimg.com/vi/LiveCov3r01/hqdefault.jpg' } }));
  await page.route('https://www.googleapis.com/youtube/v3/videos**', (route) => route.fulfill({ json: { items: [{ id: 'LiveCov3r01', contentDetails: { duration: 'PT3M45S' } }] } }));
  await page.route('https://i.ytimg.com/**', (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#333"/></svg>' }));
}
/** The paste preview in dark then light (light via toggleDarkMode through page.evaluate: shortcut, screenshots and
 *  contrast only): screenshots, then every status line, the summary and the typed rows measured. OOT_PASTE_TAG names
 *  the screenshots (before/after); OOT_PASTE_REPORT_ONLY=1 logs low contrast instead of failing (the "before" run). */
async function pastePreviewCheck(s, page) {
  const dec = await s.ctx.newPage(); await dec.goto('about:blank'); await page.bringToFront();
  const low = [], tag = process.env.OOT_PASTE_TAG || 'after', SHOTS = process.env.OOT_THREE_SHOTS || '';
  for (const mode of ['dark', 'light']) {
    await page.evaluate((m) => { if (document.body.classList.contains('light') !== (m === 'light')) window.toggleDarkMode(); for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } }, mode);
    await page.locator('#import-songs-preview-list .ip-row').last().scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `paste-preview-${mode}-${tag}.png`) }); }
    const list = await page.locator('#import-songs-preview-list').boundingBox();
    const sum = await page.locator('#import-songs-preview-summary').boundingBox();
    const inside = (it, r) => it.box.y >= r.y - 1 && it.box.y + it.box.h <= r.y + r.height + 1 && it.box.x >= r.x - 1 && it.box.x + it.box.w <= r.x + r.width + 1;
    const items = (await ratios(dec, await measure(page), CTX.deviceScaleFactor)).filter((it) => inside(it, list) || inside(it, sum));
    const st = items.filter((it) => /ip-st/.test(it.sel)).map((it) => it.text);
    assert.ok(st.some((t) => t === 'Ready') && st.some((t) => /^No artist/.test(t)), `${mode}: every kind of status measured: ${st.join(' | ')}`);
    // IMPORT-DUP-CHOICE: the duplicate's status is now a dropdown (keep / add it too), whose text the pixel measure
    // can't read; its own text and solid fill are measured here instead (WCAG AA, 4.5:1).
    const dd = await page.locator('#import-songs-preview-list .ip-dupchoice').first().evaluate((el) => { const c = getComputedStyle(el); return { fg: c.color, bg: c.backgroundColor, text: el.selectedOptions[0].textContent }; });
    const lum = (rgb) => { const v = rgb.match(/[\d.]+/g).slice(0, 3).map((x) => { x = Number(x) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const ddRatio = (Math.max(lum(dd.fg), lum(dd.bg)) + 0.05) / (Math.min(lum(dd.fg), lum(dd.bg)) + 0.05);
    assert.equal(dd.text, 'Pasted twice · leave out');
    if (ddRatio < 4.5) low.push(`${mode} "${dd.text}" ${ddRatio.toFixed(2)}:1 (${dd.fg} on ${dd.bg})`);
    assert.ok(items.some((it) => it.sel.includes('#import-songs-preview-summary')), `${mode}: the summary measured`);
    for (const it of items) if (it.ratio < it.need) low.push(`${mode} "${it.text}" ${it.ratio}:1 (${it.fg} on ${it.bg})`);
    if (mode === 'light') {
      const look = await page.evaluate(() => ({ panel: getComputedStyle(document.getElementById('import-songs-preview-list')).backgroundColor, ready: getComputedStyle(document.querySelector('#import-songs-preview-list .ip-ok')).color }));
      if (process.env.OOT_PASTE_REPORT_ONLY !== '1') {
        assert.equal(look.ready, 'rgb(11, 107, 51)', 'Ready in the readable success green (#0b6b33)');
        assert.equal(look.panel, 'rgb(255, 255, 255)', 'a light surface, like the sheet');
      } else console.log('[paste-preview before] light panel', look.panel, 'Ready', look.ready);
    }
  }
  await page.evaluate(() => { if (document.body.classList.contains('light')) window.toggleDarkMode(); });
  await dec.close();
  if (process.env.OOT_PASTE_REPORT_ONLY === '1') console.log('[paste-preview before] below AA:\n' + (low.join('\n') || '(none)'));
  else assert.deepEqual(low, [], 'every paste-preview label reads at WCAG AA in dark and light');
}
async function songsMenu(page, label) {
  await J.openTab(page, 'songs', '#songs-menu-btn');
  await page.click('#songs-menu-btn');
  await page.locator('.songs-sheet-btn', { hasText: label }).first().click();
}
async function findSong(page, title) {
  await J.openTab(page, 'songs', '#song-search');
  await page.fill('#song-search', title); await page.waitForTimeout(500);
  return page.locator('#library-list .song-lib-card', { hasText: title }).first();
}

test('GR1 Galaxy review: Import or paste songs preview, Add Song → Find, needs-setlist row, playing time, gig card actions, proposal action button, Next gig shortcut, suggestions views; then a second member', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('GR-rich', [], null, CTX);
  await rich.ctx.addInitScript(() => { window.OOT_YT_SEARCH_KEY = 'test-key'; });
  const page = rich.page;
  await fakeYouTube(page);
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  page.on('dialog', (d) => d.dismiss().catch(() => {}));

  // ── 1. Import or paste songs: a preview to correct or skip rows; duplicates in the paste; "Add 4 songs". ──
  await songsMenu(page, 'Import or paste songs');
  await page.waitForSelector('#import-songs-textarea', { state: 'visible' });
  assert.match(await page.innerText('#import-songs-help'), /You check every song before anything is added\.$/, 'paste; the file button sits under the box (CSV-FILE)');
  assert.equal(await page.innerText('#import-songs-file-btn'), 'Choose a file (.csv)');
  await page.fill('#import-songs-textarea', ['Harbor Lights - Mira Holt', 'Northbound Train - Mira Holt', 'harbor lights - mira holt', 'Night Owl Blues, The Fictionals', 'Paper Moon Waltz'].join('\n'));
  await page.click('#import-songs-preview-btn');
  await page.waitForSelector('#import-songs-preview-list .ip-row');
  const sts = await page.$$eval('#import-songs-preview-list .ip-st', (e) => e.map((x) => { const sel = x.querySelector('select'); return sel ? sel.selectedOptions[0].textContent : x.textContent; }));
  assert.deepEqual(sts, ['Ready', 'Ready', 'Pasted twice · leave out', 'Ready', 'No artist (add one, or leave it blank)']);
  // PASTE-LIGHT (Dec 13): every status line and the summary read at WCAG AA in dark and light, measured against
  // the pixels behind them; the light panel is a light surface, not grey. Screenshots: OOT_THREE_SHOTS=<dir>.
  await pastePreviewCheck(rich, page);
  assert.equal(await page.innerText('#import-songs-commit-btn'), 'Add 4 songs');
  await page.locator('#import-songs-preview-list .ip-row').nth(4).locator('.ip-artist').fill('The Fictionals');
  await page.locator('#import-songs-preview-list .ip-row').nth(4).locator('.ip-artist').press('Tab');
  assert.equal(await page.locator('#import-songs-preview-list .ip-st').nth(4).innerText(), 'Ready', 'the corrected row is ready');
  await page.locator('#import-songs-preview-list .ip-row').nth(3).locator('.import-song-check').uncheck();
  assert.equal(await page.innerText('#import-songs-commit-btn'), 'Add 3 songs', 'a skipped row leaves the count');
  await page.locator('#import-songs-preview-list .ip-row').nth(3).locator('.import-song-check').check();
  assert.match(await page.innerText('#import-songs-preview-summary'), /^5 lines · 4 to add · 1 pasted twice$/);
  await shot(page, 'gr1-a-paste-preview');
  await page.click('#import-songs-commit-btn');
  await waitForToast(page, (t) => t.text.startsWith('Added 4 songs · 1 left out'));   // with a lookup, the same note also reports it
  // The same song again: already in Songs, left out; nothing to add.
  await songsMenu(page, 'Import or paste songs');
  await page.fill('#import-songs-textarea', 'Northbound Train - Mira Holt');
  await page.click('#import-songs-preview-btn');
  assert.equal(await page.locator('#import-songs-preview-list .ip-dupchoice').first().evaluate((s) => s.selectedOptions[0].textContent), 'Already in Songs · keep yours');
  assert.deepEqual(await page.locator('#import-songs-preview-list .ip-dupchoice option').allTextContents(), ['Already in Songs · keep yours', 'Already in Songs · keep both'], 'nothing to change, so no "use this one"');
  assert.equal(await page.innerText('#import-songs-commit-btn'), 'Choose songs to add');
  assert.ok(await page.isDisabled('#import-songs-commit-btn'));
  await page.click('#import-songs-modal .cb:has-text("Cancel")');
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const lib = Object.values(await listDocs(testEnv, `bands/${B}/library`));
  assert.deepEqual(lib.map((s) => s.title + ' · ' + s.artist).sort(), ['Harbor Lights · Mira Holt', 'Night Owl Blues · The Fictionals', 'Northbound Train · Mira Holt', 'Paper Moon Waltz · The Fictionals']);

  // ── 2. Add Song → Find: a pasted link is kept exactly; the fan's channel isn't the artist; length filled. ──
  await songsMenu(page, 'Add new song');
  await page.waitForSelector('#si-find .af-q');
  await page.fill('#si-notes', 'Rich typed this first');
  await page.fill('#si-find .af-q', 'https://youtu.be/LiveCov3r01?t=42');
  await page.click('#si-find .af-go');
  await page.waitForFunction(() => /Valerie \(Live at the Pier\)[\s\S]*Uploaded by festivalfan88/.test((document.querySelector('#si-find .af-preview') || {}).innerText || ''));
  await page.waitForFunction(() => document.getElementById('si-dur').value === '3:45', null, { timeout: 5000 });
  assert.match(flat(await page.innerText('#si-dur-note')), /^3:45 · from video · edit it for an intro, an outro or your own arrangement/);
  assert.equal(await page.innerText('#si-find .af-change'), 'Change recording', 'the chosen recording, with a compact Change');
  assert.equal(await page.inputValue('#si-title-edit'), 'Valerie');
  assert.equal(await page.inputValue('#si-artist-edit'), '', 'the uploader is not the artist');
  assert.match(await page.getAttribute('#si-artist-edit', 'placeholder'), /Who recorded it\? \(uploaded by festivalfan88\)/);
  assert.equal(await page.inputValue('#si-yt'), 'https://youtu.be/LiveCov3r01?t=42', 'the exact link, as pasted');
  assert.equal(await page.inputValue('#si-notes'), 'Rich typed this first', 'his own typing kept');
  assert.equal(await page.inputValue('#si-key'), ''); assert.equal(await page.inputValue('#si-bpm'), '', 'key and BPM left blank');
  await page.fill('#si-artist-edit', 'Amy Winehouse');
  await shot(page, 'gr1-b-add-song-find');
  await page.click('#si-save-btn');
  await page.waitForFunction(() => !document.querySelector('#song-info-modal.on'), null, { timeout: 8000 });
  // A song already in Songs: flagged as you type.
  await songsMenu(page, 'Add new song');
  await page.waitForSelector('#si-find .af-q');
  await page.fill('#si-title-edit', 'Harbor Lights'); await page.fill('#si-artist-edit', 'Mira Holt');
  await page.waitForSelector('#si-find .af-dup:not([hidden])');
  assert.match(flat(await page.innerText('#si-find .af-dup')), /^Already in Songs: Harbor Lights · Mira Holt\. Open it$/);
  await page.click('#song-info-modal button[aria-label="Close song details"]');

  // ── 3. Two gigs → Setlists: one compact row for the nearest; the other on request; Add setlist with it preselected. ──
  const g1 = plus(4), g2 = plus(11);
  await J.addGig(page, { months: monthsFrom(g1), day: g1.getDate(), name: 'November Party', venue: 'The Test Venue', settime: '8:00' });
  await J.addGig(page, { months: monthsFrom(g2), day: g2.getDate(), name: 'Holiday Bash', venue: 'Harbor Lights Supper Club', settime: '9:00' });
  await J.openTab(page, 'sets', '#sll');
  await page.waitForSelector('#sll .oot-needsl .nsl-row');
  const short = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  assert.equal(flat(await page.innerText('#sll .oot-needsl')), `${short(g1)} · November Party · Needs setlist Add setlist 1 more gig needs a setlist`, 'nearest first; the rest on request');
  await page.click('#sll .oot-needsl .nsl-more');
  assert.match(flat(await page.innerText('#sll .oot-needsl .nsl-rest')), new RegExp(`${short(g2)} · Holiday Bash · Needs setlist Add setlist`));
  await shot(page, 'gr1-c-needs-setlist');
  await page.locator('#sll .oot-needsl .nsl-row', { hasText: 'November Party' }).locator('.nsl-add').click();
  await page.waitForSelector('#r636-setlist-gig');
  assert.equal(await page.$eval('#r636-setlist-gig', (s) => s.options[s.selectedIndex].textContent), `November Party · ${g1.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`, 'the gig is preselected (GIG-DATE-WORDS: the date in words)');
  await page.fill('#r636-setlist-name', 'November Party set');
  await page.click('#r636-create-save');
  await waitForToast(page, (t) => t.text === 'Linked setlist created');
  // The new setlist opens in its editor (as for any new setlist); its × returns to the list.
  await page.waitForSelector('.setlist-edit-x-r886', { state: 'visible', timeout: 10000 });
  await page.click('.setlist-edit-x-r886');
  await J.openTab(page, 'sets', '#sll');
  await page.waitForFunction(() => !/November Party · Needs setlist/.test((document.querySelector('#sll .oot-needsl') || {}).innerText || ''), null, { timeout: 8000 });
  assert.match(flat(await page.innerText('#sll .oot-needsl')), /Holiday Bash · Needs setlist/, 'linked: it clears; the next gig moves up');

  // ── 4. Playing time: songs added from Song details; partial lengths, then Find missing times → Type time. ──
  for (const t of ['Valerie', 'Harbor Lights', 'Paper Moon Waltz']) {
    const c = await findSong(page, t);
    await c.locator('.song-card-title').click();
    await page.waitForSelector('#song-info-modal.on #si-facts');
    await page.click('#song-info-modal .sd-add-setlist');
    await page.locator('#oot-song-pick .sp-row', { hasText: 'November Party set' }).click();
    await page.click('#oot-song-pick .sp-add');   // ADD-DRAWER: nothing is written until Add
    await waitForToast(page, (x) => x.text === 'Added to November Party set');
    await page.click('#song-info-modal button[aria-label="Close song details"]');
  }
  await J.openTab(page, 'sets', '#sll');
  const card = page.locator('#sll .slc', { hasText: 'November Party set' }).first();
  await page.waitForFunction(() => /3 songs · 3:45 playing time · 2 need a length/.test(document.getElementById('sll').innerText.replace(/\s+/g, ' ')), null, { timeout: 8000 });
  await card.click();
  // Open, its header doesn't repeat what the card below it says (request 494).
  await page.waitForFunction(() => { const e = document.querySelector('#sll .expanded-setlist-header .sl-time'); return e && e.textContent.replace(/\s+/g, ' ') === '3 songs · at least 3:45 playing time'; }, null, { timeout: 8000 });
  // One "Find missing times" for the setlist (no per-song + Length): neither song has a recording linked, so it
  // reports both as still needing a time and offers Type time.
  await page.waitForSelector('.setlist-expanded-panel .sl-findtimes');
  assert.equal(await page.locator('.setlist-expanded-panel .sl-addlen').count(), 0, 'no + Length on each row');
  assert.equal(await page.locator('.setlist-expanded-panel .sl-notime').count(), 2, 'the untimed songs say "no length"');
  assert.match(flat(await page.innerText('.setlist-expanded-panel .sl-findtimes-bar')), /^2 songs need a length/);
  // The light theme needs its own legible colors on the banner, action and untimed badges.
  const hadLightTheme = await page.evaluate(() => document.body.classList.contains('light'));
  await page.evaluate(() => document.body.classList.add('light'));
  const timingColors = await page.locator('#sc-sets .sl-findtimes-bar, #sc-sets .sl-findtimes, #sc-sets .sl-notime, #sc-sets .expanded-setlist-header .sl-time').evaluateAll(nodes =>
    nodes.map(node => {
      const style = getComputedStyle(node);
      // The open header's own words sit on its light card (request 494): its darkest corner is #eef4ff.
      return { label: node.textContent, text: style.color, background: node.closest('.sl-open') ? 'rgb(238, 244, 255)' : style.backgroundColor };
    }));
  function luminance(rgb) {
    const [r, g, b] = rgb.match(/[0-9.]+/g).map(Number).map(value => {
      const v = value / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  for (const { label, text, background } of timingColors) {
    assert.match(background, /^rgb\(/, label + ' has an opaque surface');
    const [lo, hi] = [luminance(text), luminance(background)].sort((a, b) => a - b);
    assert.ok((hi + 0.05) / (lo + 0.05) >= 4.5, label + ' should be legible in light mode');
  }
  await shot(page, 'gr1-setlist-timing-light');
  await page.evaluate(on => document.body.classList.toggle('light', on), hadLightTheme);
  await page.click('.setlist-expanded-panel .sl-findtimes');
  await page.waitForSelector('#oot-findtimes .ft-left');
  assert.match(flat(await page.innerText('#oot-findtimes .ft-sum')), /^Found 0 of 2 from the songs' recordings\. 2 still need a length\.$/);
  // FT-LIGHT: in light mode the sheet's words are legible on its light card (they were the dark theme's pale greys).
  await page.evaluate(() => document.body.classList.add('light'));
  const ftColors = await page.evaluate(() => {
    const card = getComputedStyle(document.querySelector('#oot-findtimes .ft-card')).backgroundColor;
    return Array.from(document.querySelectorAll('#oot-findtimes .ft-sum, #oot-findtimes .ft-h, #oot-findtimes .ft-row > span:first-child, #oot-findtimes .ft-row small, #oot-findtimes .ft-note'))
      .map((node) => ({ label: node.textContent.slice(0, 40), text: getComputedStyle(node).color, background: card }));
  });
  assert.ok(ftColors.length >= 5, 'the sheet has its summary, headings, rows and note');
  for (const { label, text, background } of ftColors) {
    assert.match(background, /^rgb\(/, 'the sheet has an opaque card');
    const [lo, hi] = [luminance(text), luminance(background)].sort((a, b) => a - b);
    assert.ok((hi + 0.05) / (lo + 0.05) >= 4.5, '"' + label + '" should be legible in light mode: ' + text + ' on ' + background);
  }
  await page.evaluate(on => document.body.classList.toggle('light', on), hadLightTheme);
  await page.locator('#oot-findtimes .ft-left', { hasText: 'Harbor Lights' }).locator('.ft-type').click();
  await page.fill('#app-prompt-input', '4:10');
  await page.click('#app-prompt-ok');
  await waitForToast(page, (t) => t.text === 'Harbor Lights: 4:10');
  await page.waitForFunction(() => /3 songs · at least 7:55 playing time/.test(document.getElementById('sll').innerText.replace(/\s+/g, ' ')), null, { timeout: 8000 });
  await shot(page, 'gr1-d-setlist-time');

  // ── 5. Gig details: labeled Flyer and Setlist; the occasional actions under ⋮. ──
  await J.openGig(page, { months: monthsFrom(g2), day: g2.getDate() });
  await page.waitForSelector('#gig-detail-modal.on .gd-quick');
  // The button says Flyer while the band's flyers load, then Make flyer.
  await page.waitForFunction(() => /make flyer/i.test(document.querySelector('#gig-detail-modal .gd-quick').textContent), null, { timeout: 15000 });
  // Case aside: the Stage Blue sheets draw the app's MAKE FLYER in sentence case.
  assert.equal(flat(await page.innerText('#gig-detail-modal .gd-quick')).toUpperCase(), '▣ FLYER MAKE FLYER ♫ SETLIST ADD SETLIST');
  assert.equal(await page.locator('#gig-detail-modal .gc-change, #gig-detail-modal .gc-cancel, #gig-detail-modal .gc-show-open, #gig-detail-modal .oot-cal-add').count(), 0, 'no management buttons on the card');
  await page.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  const items = await page.$$eval('#detail-action-sheet .songs-sheet-btn-label', (e) => e.map((x) => x.textContent.trim()));
  for (const want of ['Edit gig', 'Share gig', 'Open show view', 'Note for next time here', 'Download calendar file', 'Send a gig change…', 'Cancel gig…']) assert.ok(items.includes(want), want + ' in ⋮: ' + JSON.stringify(items));
  await shot(page, 'gr1-e-gig-menu');
  await page.click('#detail-action-sheet .songs-sheet-x');
  await J.closeOverlays(page);

  // ── 6. Month: a compact "Next gig · <date>" action (NEXTGIG-PILL), not in Agenda. ──
  await J.openTab(page, 'cal', '#calendar-hero');
  if (await page.locator('#cal-viewseg button[data-v="month"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="month"]');
  assert.match(flat(await page.innerText('#cal-next-gig-widget')), /^Next gig\s+[A-Z][a-z]{2} \d{1,2}$/);   // NEXTGIG-PILL
  await page.click('#cal-viewseg button[data-v="agenda"]');
  await page.waitForSelector('#cal-agenda .ag-list');
  assert.ok(!(await page.isVisible('#cal-next-gig-widget')), 'not repeated in Agenda');
  // Agenda: one header per date; short rows: time · name · type.
  assert.match(flat(await page.innerText(`#cal-agenda .ag-day[data-date="${ymd(g1)}"]`)), /^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d+ In 4 days 8:00 PM Show November Party Gig$/);

  // ── 7. One member: Calendar ⋮ → Rehearsal proposals → + New proposal → "Ready to confirm" (his yes is automatic). ──
  await page.click('#cal-viewbar .cal-more');
  assert.deepEqual(await page.$$eval('#cal-more-menu button[data-k]', (bs) => bs.map((b) => b.getAttribute('data-k'))), ['proposals', 'gigoffers', 'share'], 'GIG-OFFER: a leader\'s Calendar ⋮ has Gig offer');
  await page.click('#cal-more-menu [data-k="proposals"]'); await page.click('#proposals-list .r828-proposal-add-btn');   // CAL-MENU-ONE-ROW: + New proposal tops the list
  await page.waitForSelector('#reh-sheet .reh-field-title');
  await page.fill('#reh-sheet .reh-field-title', 'Solo Run-through');
  await page.locator('#reh-sheet .reh-date-row').first().locator('.reh-date').fill(ymd(plus(6)));
  await page.click('#reh-sheet .reh-save-proposal');
  await waitForToast(page, (t) => t.text.includes('Proposal posted'));
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await page.click('#proposals-list .r828-proposal-close-btn');
  if (await page.locator('#reh-sheet').count()) await page.click('#reh-sheet button[aria-label="Close"]');
  // Ready to confirm lives on the proposal itself (beside its dates and answers); ⋮ carries a dot and says so.
  await page.waitForSelector('#cal-viewbar .cal-more[data-due="1"]', { timeout: 10000 });
  assert.equal(await page.locator('#cal-viewbar .cal-action').count(), 0, 'no separate Ready to confirm button in the bar');
  await page.click('#cal-viewbar .cal-more');
  assert.match(flat(await page.innerText('#cal-more-menu [data-k="proposals"]')), /1 ready to confirm/);
  // ATTN-RED (Rich, Dec 12): the ⋮ dot and the menu's waiting number are red, the same red as Chat's unread badge.
  assert.equal(await page.$eval('#cal-viewbar .cal-more', (e) => getComputedStyle(e, '::after').backgroundColor), 'rgb(255, 71, 87)');
  assert.equal(flat(await page.innerText('#cal-more-menu [data-k="proposals"] .oot-count')), '1');
  assert.equal(await page.$eval('#cal-more-menu [data-k="proposals"] .oot-count', (e) => getComputedStyle(e).backgroundColor), 'rgb(217, 38, 56)');
  await shot(page, 'gr1-f-calendar-menu-count');
  await page.click('#cal-more-menu [data-k="proposals"]');
  const ready = page.locator('#proposals-list .reh-card[data-ready="1"]');
  await ready.locator('.reh-ready').waitFor();
  assert.match(flat(await ready.locator('.reh-ready').innerText()), /^✓ Ready to confirm Everyone has answered/);
  assert.equal(await ready.locator('[data-reh-action="confirm"]').count(), 1, 'Confirm rehearsal on the same proposal');
  await shot(page, 'gr1-f-ready-to-confirm');
  await ready.locator('.reh-open-status').first().click();
  await page.waitForSelector('#reh-sheet[data-status-sheet="1"] [data-reh-action="confirm"]');
  assert.match(await page.innerText('#reh-sheet .reh-mine-state'), /^Not confirmed yet · everyone has answered: ready to confirm\.$/, '"you voted" is not "confirmed"');
  await page.click('#reh-sheet button[aria-label="Close"]');
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible().catch(() => false)) await page.click('#proposals-list .r828-proposal-close-btn');

  // ── 8. Suggestions: the pending list first; the form on its own; back at the new suggestion; History. ──
  await songsMenu(page, 'Song suggestions');
  await page.waitForSelector('#oot-sugg .sg-card[data-view="pending"]');
  assert.match(flat(await page.innerText('#oot-sugg .sg-tabs')), /^Pending \(0\) History \(0\)$/);
  await page.click('#oot-sugg .sg-new');
  await page.waitForSelector('#oot-sugg .sg-card[data-view="form"] .sg-find');
  assert.equal(await page.locator('#oot-sugg .sg-tabs').count(), 0, 'the form is its own view');
  await page.fill('#oot-sugg .sg-title', 'Paper Moon Waltz (slow)');
  await page.fill('#oot-sugg .sg-artist', 'The Fictionals');
  await page.click('#oot-sugg .sg-save');
  // SUGG-POST-GOLD (propose-song take-25 review): the new card isn't outlined in gold while the Suggested note is
  // up (it read as a second box round the note); the gold comes once the note has gone.
  await page.waitForSelector('#oot-sugg .sg-card[data-view="pending"] .sg-row');
  await page.waitForFunction(() => /Suggested/.test((document.getElementById('app-toast') || {}).textContent || ''));
  assert.equal(await page.locator('#oot-sugg .sg-row.sg-focus').count(), 0, 'no gold outline under the Suggested note');
  await page.waitForSelector('#oot-sugg .sg-card[data-view="pending"] .sg-row.sg-focus', { timeout: 20000 });
  assert.equal(await page.evaluate(() => document.getElementById('app-toast').style.opacity), '0', 'the gold comes once the note has started to go');
  assert.match(await page.innerText('#oot-sugg .sg-row.sg-focus .sg-auto'), /Your 👍 is counted\. You're the only member, so nobody else votes: tap Accept into Songs when you want it in Songs\./);
  await shot(page, 'gr1-g-suggestion-solo');
  await page.click('#oot-sugg .sg-close');
  await J.openTab(page, 'home', '#home-menu-btn');
  const review = page.getByRole('button', { name: '1 song suggestion to decide', exact: true });   // request 149: everyone (the solo leader) has voted, so it's the leader's call
  await review.waitFor();
  await review.click();
  await page.click('#oot-sugg .sg-row .sg-accept');
  await waitForToast(page, (t) => t.text === 'Paper Moon Waltz (slow) was added to the song list.');
  await page.waitForFunction(() => document.getElementById('home-suggestion-notice').hidden);
  await page.waitForFunction(() => document.querySelector('#song-info-modal.on'), null, { timeout: 8000 });
  await page.click('#song-info-modal button[aria-label="Close song details"]');
  await songsMenu(page, 'Song suggestions');
  await page.click('#oot-sugg .sg-tabs button[data-v="history"]');
  await page.waitForSelector('#oot-sugg .sg-row[data-status="accepted"]');
  assert.match(flat(await page.innerText('#oot-sugg .sg-tabs')), /^Pending \(0\) History \(1\)$/);
  await page.click('#oot-sugg .sg-close');

  // ── 9. Dana joins: "Vote needed" for her; Rich has nothing until she votes; then "Ready to confirm". ──
  const dana = await J.phone('GR-dana', [], null, CTX);
  await J.join(dana, await J.inviteLink(page), 'Dana', 'dana@example.test', BAND);
  const dp = dana.page;
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.click('#cal-viewbar .cal-more'); await page.click('#cal-more-menu [data-k="proposals"]'); await page.click('#proposals-list .r828-proposal-add-btn');   // CAL-MENU-ONE-ROW: + New proposal tops the list
  await page.waitForSelector('#reh-sheet .reh-field-title');
  await page.fill('#reh-sheet .reh-field-title', 'Duo Rehearsal');
  await page.locator('#reh-sheet .reh-date-row').first().locator('.reh-date').fill(ymd(plus(8)));
  await page.click('#reh-sheet .reh-save-proposal');
  await waitForToast(page, (t) => t.text.includes('Proposal posted'));
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await page.click('#proposals-list .r828-proposal-close-btn');
  // The proposal sheet closes itself after posting; close it only if it's still up.
  await page.waitForTimeout(800);
  if (await page.locator('#reh-sheet button[aria-label="Close"]').isVisible().catch(() => false)) await page.click('#reh-sheet button[aria-label="Close"]', { timeout: 5000 }).catch(() => {});
  // Dana joined after the first proposal: it now waits for her answer too, so Rich has nothing to confirm yet.
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.waitForFunction(() => !document.querySelector('#cal-viewbar .cal-action'), null, { timeout: 15000 });
  await J.openTab(dp, 'cal', '#calendar-hero');
  await dp.waitForSelector('#cal-viewbar .cal-action[data-kind="vote"][data-n="2"]', { timeout: 15000 });
  assert.equal(flat(await dp.innerText('#cal-viewbar .cal-action')), '2 votes needed');
  await shot(dp, 'gr1-h-dana-vote-needed');
  for (const title of ['Duo Rehearsal', 'Solo Run-through']) {
    // Two waiting: the button opens the list (pick one); one waiting: it opens that proposal's status.
    await dp.click('#cal-viewbar .cal-action');
    await dp.waitForSelector('#reh-sheet[data-status-sheet="1"] [data-reh-action="vote"], #proposals-list .reh-open-status >> visible=true');
    if (!(await dp.locator('#reh-sheet[data-status-sheet="1"]').count())) await dp.locator('#proposals-list .reh-card', { hasText: title }).locator('.reh-open-status').click();
    await dp.waitForSelector('#reh-sheet[data-status-sheet="1"] [data-reh-action="vote"]');
    await dp.click('#reh-sheet [data-reh-action="vote"]');
    await dp.locator('#reh-sheet .reh-vote-row').first().locator('.reh-answer[data-answer="yes"]').click();
    await dp.click('#reh-sheet .reh-save-vote');
    await dp.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-mine-state');
    assert.match(await dp.innerText('#reh-sheet .reh-mine-state'), /^Not confirmed yet · it goes on the Calendar when Rich or an admin confirms a date\.$/);
    await dp.click('#reh-sheet button[aria-label="Close"]');
    if (await dp.locator('#proposals-list .r828-proposal-close-btn').isVisible().catch(() => false)) await dp.click('#proposals-list .r828-proposal-close-btn');
  }
  await dp.waitForFunction(() => !document.querySelector('#cal-viewbar .cal-action'), null, { timeout: 15000 });
  await page.waitForSelector('#cal-viewbar .cal-more[data-due="2"]', { timeout: 15000 });
  assert.equal(await page.locator('#cal-viewbar .cal-action').count(), 0, 'confirming is on the proposals, not a bar button');
  for (const s of [rich, dana]) await s.ctx.close();
});
