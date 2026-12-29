// Browser story NL: a brand-new bandleader follows Home's "Set up your band" line (NL-NEXT-STEP, Dec 29): songs, a gig,
// a setlist, an invitation. Each step ticks from the band's own records; the line goes when all four are done, and Sam,
// who joins through the invitation, never sees it. Songs offers Import or paste songs on its empty page, and Pay says
// what to tap. SHORTCUT: Sam opens the invitation link directly. NL_OUT saves pictures.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, homeMenuImage } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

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

const OUT = process.env.NL_OUT;
const snap = async (p, name) => { if (!OUT) return; for (const th of ['dark', 'light']) { await p.evaluate((l) => document.body.classList.toggle('light', l), th === 'light'); await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, name + '-' + th + '.png') }); } await p.evaluate(() => document.body.classList.remove('light')); };
const line = (p) => p.locator('#oot-setup');
async function says(p, done, next) {
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForFunction(([a, b]) => { const e = document.getElementById('oot-setup'); return e && e.style.visibility !== 'hidden' && e.querySelector('.su-n').textContent === a && e.querySelector('.su-next').textContent === b; },
    ['Set up your band · ' + done + ' of 4 done', 'Next: ' + next], { timeout: 15000 });
  await clear(p);
}
/** The line covers no other control on Home, stays inside its panel, and is a full-size tap. */
async function clear(p) {
  const r = await p.evaluate(() => {
    const el = document.getElementById('oot-setup'), a = el.getBoundingClientRect(), row = document.getElementById('home-social-row').getBoundingClientRect();
    const hits = [...document.querySelectorAll('#sc-home button, #sc-home a, #sc-home [role="button"]')].filter((c) => {
      if (c === el || el.contains(c) || !c.getClientRects().length || getComputedStyle(c).visibility === 'hidden') return false;
      const b = c.getBoundingClientRect(); return b.width && !c.contains(el) && b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top; }).map((c) => c.className || c.id);
    const box = document.querySelector('.oot-home-photo-add'), bb = box && box.getBoundingClientRect();
    return { hits, h: a.height, inside: a.top >= row.top && a.bottom <= row.bottom, box: !bb || bb.bottom <= row.bottom };
  });
  assert.deepEqual(r.hits, [], 'covers nothing'); assert.ok(r.h >= 44 && r.inside && r.box, JSON.stringify(r));
}
for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['small', { width: 360, height: 640 }]]) {
  test('NL1 ' + name + ': a new bandleader sets up the band from the line on Home; the bandmate never sees it', { timeout: 300000 }, async () => {
    await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
    const ctx = { ...PHONE, viewport }, pat = await J.phone('NL-pat', [], null, ctx), p = pat.page;
    await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
    // 1. Songs: the empty page offers the whole list in one go.
    await says(p, 0, 'add your songs'); await snap(p, name + '-1-home');
    await line(p).click();
    await p.locator('.oot-first-import').waitFor({ state: 'visible' }); await snap(p, name + '-2-songs');
    assert.equal(await p.innerText('.oot-first-import'), 'Import or paste songs');
    await p.click('.oot-first-import');
    await p.waitForSelector('#import-songs-textarea', { state: 'visible' });
    await p.fill('#import-songs-textarea', 'Harbor Lights - The Fictionals\nLantern Song - Mira Holt\nSalt and Copper');
    await p.click('#import-songs-preview-btn'); await p.click('#import-songs-commit-btn');
    await p.waitForFunction(() => /Salt and Copper/.test(document.getElementById('library-list').innerText));
    // Pay's first card says what to tap, and that is what it opens.
    await J.openTab(p, 'pay', '#pay-menu-btn');
    assert.match(await p.innerText('#pay-actions'), /After a gig, tap \+ New transaction, then Split gig pay\./); await snap(p, name + '-3-pay');
    await p.locator('#pay-actions button.ab').click(); await p.locator('.oot-sheet-ov button', { hasText: 'Split gig pay' }).first().waitFor({ state: 'visible' });
    await p.reload(); await J.homeShows(p, 'Harbor Street Band');
    // 2. The gig: the Calendar, with what to do next.
    await says(p, 1, 'book a gig'); await line(p).click();
    await waitForToast(p, (t) => t.text === 'Tap the day of the gig to book it.');
    await J.addGig(p, { months: 1, day: 20, name: 'Pier Street Social', venue: 'Pier Street Hall', settime: '8:00 PM' });
    // 3. The setlist.
    await says(p, 2, 'make a setlist'); await line(p).click();
    await p.locator('#sll .oot-needsl .nsl-row .nsl-add').first().click(); await p.waitForSelector('.nsl-new, #r636-setlist-name');
    if (await p.locator('.nsl-new').count()) await p.locator('.nsl-new').first().click();
    await p.fill('#r636-setlist-name', 'Pier Street Set'); await p.click('#r636-create-save'); await p.waitForSelector('#r639-empty-add-songs');
    await p.click('.setlist-edit-x-r886');
    // 4. The invitation: the line opens it; once it's made, setup is done.
    await says(p, 3, 'invite your band'); await snap(p, name + '-4-last'); await line(p).click();
    await p.click('#oot-invite .inv-create'); await p.waitForSelector('#oot-invite .inv-link');
    const link = await p.inputValue('#oot-invite .inv-link'); await p.click('#oot-invite .inv-close');
    await line(p).waitFor({ state: 'detached', timeout: 8000 });
    await p.reload(); await J.homeShows(p, 'Harbor Street Band'); await p.waitForTimeout(4000);
    assert.equal(await line(p).count(), 0, 'stays gone after reopening');
    const sam = await J.phone('NL-sam', [], null, ctx);
    await J.join(sam, link, 'Sam Okafor', 'sam@example.test', 'Harbor Street Band'); await sam.page.waitForTimeout(4000);
    assert.equal(await line(sam.page).count(), 0, 'a musician is not asked to set up the band');
    await pat.ctx.close(); await sam.ctx.close();
  });
}

for (const [name, viewport] of [['phone', { width: 390, height: 844 }], ['small', { width: 360, height: 640 }]]) {
  test('NL2 ' + name + ': over the band\'s own photo the line stays along the bottom, and its ✕ closes it for good', { timeout: 240000 }, async () => {
    await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
    const pat = await J.phone('NL2-pat', [], null, { ...PHONE, viewport }), p = pat.page;
    await J.startBand(pat, 'Pat Rivera', 'pat2@example.test', 'Harbor Street Band');
    await says(p, 0, 'add your songs');
    assert.equal(await p.locator('#oot-setup .su-x').isVisible(), false, 'no photo yet: nothing to uncover');
    // SHORTCUT: setInputFiles stands in for the phone's photo picker.
    await homeMenuImage(p, 'home'); await p.click('#oot-media .med2-change'); await p.waitForSelector('#oot-media .med2-menu:not([hidden])');
    await p.setInputFiles('#oot-media .med-file-any', path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media', 'group-six-landscape.jpg'));
    await p.waitForSelector('#oot-media[data-ready]:not([data-loading])');
    await p.click('#oot-media .med-save'); await p.waitForSelector('#oot-media', { state: 'detached' });
    await p.waitForSelector('#oot-home-photo .oot-home-photo-img');
    await p.locator('#oot-setup .su-x').waitFor({ state: 'visible' }); await says(p, 0, 'add your songs');
    const at = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), a = r('#oot-setup'), b = r('#home-social-row'); return (a.top - b.top) / b.height; });
    assert.ok(at > 0.5, 'in the lower half of the photo: ' + at.toFixed(2));
    await snap(p, name + '-5-photo');
    // With social links on the photo, the line keeps clear of the buttons and of the rim a thumb needs around them.
    await p.click('#home-menu-btn'); await p.locator('button:visible', { hasText: 'Add social links' }).click();
    await p.fill('#oot-links .links-fb', 'facebook.com/harborstreetband'); await p.fill('#oot-links .links-ig', '@harborstreetband'); await p.click('#oot-links .links-save');
    await p.waitForSelector('#oot-home-photo .oot-home-links .oot-link-ig'); await p.click('#oot-newhere .nh-x'); await p.waitForTimeout(9000);
    const gap = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), a = r('#oot-setup'), b = r('#oot-home-photo .oot-home-links'); const row = r('#home-social-row'), mid = (a.top + a.bottom) / 2 - row.top; return { gap: b.top >= a.bottom ? b.top - a.bottom : a.top - b.bottom, edge: Math.min(mid, row.height - mid) / row.height }; });
    assert.ok(gap.gap >= 8 && gap.edge < 0.34, 'clear of the social buttons, and off the middle where the faces are: ' + JSON.stringify(gap)); await says(p, 0, 'add your songs'); await snap(p, name + '-6-links');
    await p.click('#oot-setup .su-x'); await line(p).waitFor({ state: 'detached' });
    await p.reload(); await J.homeShows(p, 'Harbor Street Band'); await p.waitForTimeout(4000);
    assert.equal(await line(p).count(), 0, 'stays closed after reopening');
    await pat.ctx.close();
  });
}
