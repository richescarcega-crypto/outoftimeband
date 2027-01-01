// TONIGHT-GIG-MODE (a proposal, Dec 31): the Tonight page opens tonight's setlist in Gig mode in one tap. From a new band:
// Kit books a gig, looks at the page with no setlist, then sends one; Rue, a musician, and Sol, a sub, play
// it from their phones, before and after it's sent.
// Shortcuts a customer can't take, named: `?accounts=1` and the emulator test build; phones and the tablet are Chromium
// windows; Back is Playwright's history Back; light mode is set by the test; the long
// names, larger letters and other fonts are put in on the page; OOT_TONIGHT_BEFORE=<commit> serves that
// commit's app first, for the "before" pictures.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors, gigMenu } from './app-page.mjs';
import { journeys, openInvite, PW } from './journeys.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const SHOTS = process.env.OOT_TONIGHT_SHOTS || '';
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true, appFonts: !!SHOTS };
const TABLET = { viewport: { width: 1194, height: 834 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: false, appFonts: !!SHOTS };

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

function friday() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  return { months: 1, day: d.getDate() + 7 };
}
const inDays = (n) => { const a = new Date(), d = new Date(a.getFullYear(), a.getMonth(), a.getDate() + n); return { months: (d.getFullYear() - a.getFullYear()) * 12 + d.getMonth() - a.getMonth(), day: d.getDate() }; };
const shot = async (page, name, sel) => {
  if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true });
  for (const light of [false, true]) {
    await page.evaluate((l) => { document.body.classList.toggle('light', l); const t = document.getElementById('app-toast'); if (t) t.style.visibility = 'hidden'; }, light);
    if (sel) await page.locator(sel).evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(450); await page.screenshot({ path: path.join(SHOTS, `${name}-${light ? 'light' : 'dark'}.png`) });
  }
  await page.evaluate(() => { document.body.classList.remove('light'); const t = document.getElementById('app-toast'); if (t) t.style.visibility = ''; });
};
/** Kit's fictional songs, a two-set list for the gig, published: every tap is one a bandleader makes. */
async function realSetlist(k, gig, beforeSent) {
  const songs = [['Harbor Lights', 'G'], ['Northbound Train', 'A'], ['Salt and Rain', 'Em'], ['Copper Moon', 'D'], ['Two Dollar Radio', 'E'], ['Porchlight', 'C'], ['Last Ferry Home', 'G'], ['Paper Lanterns', 'Bm'], ['Slow Dance on Main', 'F'], ['Long Way Down', 'A']];
  await J.openTab(k, 'songs', '#library-list');
  for (const [title, key] of songs) {
    await k.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
    await k.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click(); await k.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
    await k.fill('#si-title-edit', title); await k.fill('#si-artist-edit', 'Copper Lane'); await k.fill('#si-key', key); await k.click('#si-save-btn');
    await k.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
  }
  await J.openTab(k, 'sets', '#setlists-menu-btn'); await k.click('#setlists-menu-btn'); await k.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await k.fill('#r636-setlist-name', 'Dockside Set');
  const opt = await k.$$eval('#r636-setlist-gig option', (os, n) => os.filter((o) => o.textContent.includes(n)).map((o) => o.value)[0], gig);
  await k.selectOption('#r636-setlist-gig', opt); await k.click('#r636-create-save'); await waitForToast(k, (t) => t.text === 'Linked setlist created');
  await k.click('#r639-empty-add-songs'); await k.waitForSelector('#song-picker', { state: 'visible' });
  for (const [title] of songs) await k.locator('#picker-list > div', { hasText: title }).first().click();
  await k.click('#song-picker button[onclick="addPickedSongs()"]'); await k.waitForFunction((n) => document.querySelectorAll('#ssl .sr').length === n, songs.length, { timeout: 15000 });
  await k.click('.setlist-edit-x-r886');
  const menu = async (label) => {
    await J.openTab(k, 'sets', '#sll .slc'); const card = k.locator('#sll .slc', { hasText: 'Dockside Set' }).first();
    if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
    await k.locator('.setlist-expanded-kebab').first().click(); await k.locator('button.songs-sheet-btn', { hasText: label }).first().click();
  };
  await menu('Add set break'); await k.locator('#oot-breakpick .bp-song', { hasText: 'After Two Dollar Radio' }).first().click(); await waitForToast(k, (t) => /^Set 2 starts after/.test(t.text));
  await beforeSent();
  await menu('Publish for the gig'); await k.click('#oot-pub .pub-save'); await waitForToast(k, (t) => /^Published revision 1/.test(t.text)); await J.closeOverlays(k);
}


/** The app of another commit, for the "before" pictures (as phonesame does). */
function earlier(at) {
  const show = (f) => String(execFileSync('git', ['show', at + ':' + f], { cwd: REPO_ROOT, maxBuffer: 1 << 28 })), files = {};
  for (const f of String(execFileSync('git', ['diff', '--name-only', at, '--', 'js', 'css'], { cwd: REPO_ROOT })).split('\n').filter(Boolean)) files['/' + f] = show(f);
  return { html: show('index.html'), files };
}
const modes = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#oot-show button')).filter((b) => /gig mode/i.test(b.innerText + (b.getAttribute('aria-label') || ''))).length);
const says = (page, t) => page.waitForFunction((x) => document.querySelector('#oot-show').innerText.includes(x), t, { timeout: 15000 });
const tonight = async (page, F) => { await J.openGig(page, F); await gigMenu(page, 'Open show view'); await page.waitForSelector('#oot-show .sv-title'); };

test('TN1 Tonight: Gig mode in one tap for a sent setlist, back to the same page, and nothing to tap when there is nothing to play', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = inDays(0), NAME = 'Dockside ' + new Date().toLocaleDateString('en-US', { weekday: 'long' });
  const kit = await J.phone('TN1-kit', [], null, PHONE), k = kit.page;
  await J.startBand(kit, 'Kit Lane', 'kit@copperlane.example.test', 'Copper Lane');
  const rue = await J.phone('TN1-rue', [], null, PHONE), r = rue.page;
  await J.join(rue, await J.inviteLink(k), 'Rue Park', 'rue@copperlane.example.test', 'Copper Lane');
  await J.openTab(k, 'band', '#band-roster-menu-btn'); await openInvite(k);
  await k.click('#oot-invite .inv-role[data-v="guest"]'); await k.click('#oot-invite .inv-create');
  await k.waitForSelector('#oot-invite .inv-link'); const subLink = await k.inputValue('#oot-invite .inv-link'); await k.click('#oot-invite .inv-close');
  const sol = await J.phone('TN1-sol', [], null, PHONE), s = sol.page;
  await J.join(sol, subLink, 'Sol Hart', 'sol@copperlane.example.test', 'Copper Lane');
  await J.addGig(k, { ...F, name: NAME, venue: 'The Copper Kettle', street: '12 Wharf Road', city: 'Bayport', loadin: '6', settime: '8' });
  // No setlist: the page says so, and offers no button that does nothing.
  await tonight(k, F); assert.match(await k.innerText('#oot-show'), /No setlist is linked to this gig yet/); assert.equal(await modes(k), 0);
  await shot(k, 'phone-no-setlist'); await J.closeOverlays(k);
  // Made, not sent yet: whoever sees the songs here can play them, and Gig mode says it's a draft.
  const plays = async (page, draft) => {
    await page.waitForSelector('#oot-show .sv-gigmode'); assert.equal(await modes(page), 1, 'one, not two');
    await page.click('#oot-show .sv-gigmode'); await page.waitForSelector('#oot-stagemode .sm-body'); const t = await page.innerText('#oot-stagemode');
    assert.match(t, /Harbor Lights/); assert.equal(/not published yet/i.test(t), draft, t);
    await page.click('#oot-stagemode .sm-x'); await page.waitForSelector('#oot-stagemode', { state: 'detached' }); assert.ok(await page.isVisible('#oot-show .sv-gigmode'), 'back on Tonight');
  };
  await realSetlist(k, NAME, async () => {
    for (const p of [k, r, s]) { await J.closeOverlays(p); await tonight(p, F); await says(p, 'not published yet'); await plays(p, true); }
    await shot(r, 'phone-draft'); for (const p of [k, r, s]) await J.closeOverlays(p);
  });

  if (process.env.OOT_TONIGHT_BEFORE && SHOTS) {
    server.useBuild(earlier(process.env.OOT_TONIGHT_BEFORE));
    await r.reload(); await J.homeShows(r, 'Copper Lane'); await tonight(r, F); await r.waitForSelector('#oot-show .sv-songs li'); assert.equal(await modes(r), 0, 'before: no way into Gig mode here'); await shot(r, 'phone-before'); await J.closeOverlays(r);
    server.useBuild(null); await r.reload(); await J.homeShows(r, 'Copper Lane');
  }
  // Rue: one button, on the setlist; one tap plays the first song; closing is the Tonight page again.
  await tonight(r, F); await r.waitForSelector('#oot-show .sv-gigmode'); assert.equal(await modes(r), 1, 'one, not two');
  const b = await r.locator('#oot-show .sv-gigmode').boundingBox(); assert.ok(b.height >= 48 && b.width >= 48 && b.x + b.width <= 390, JSON.stringify(b));
  assert.ok(await r.evaluate(() => document.querySelector('#oot-show').scrollWidth <= innerWidth), 'nothing off the side');
  await shot(r, 'phone-after');
  await r.click('#oot-show .sv-gigmode'); await r.waitForSelector('#oot-stagemode .sm-body'); assert.match(await r.innerText('#oot-stagemode'), /Harbor Lights/);
  await r.click('#oot-stagemode .sm-x'); await r.waitForSelector('#oot-stagemode', { state: 'detached' }); assert.ok(await r.isVisible('#oot-show .sv-gigmode'), 'back on Tonight');
  await r.click('#oot-show .sv-gigmode'); await r.waitForSelector('#oot-stagemode .sm-body'); await r.goBack(); await r.waitForSelector('#oot-stagemode', { state: 'detached' }); assert.ok(await r.isVisible('#oot-show .sv-gigmode'), 'the phone\'s Back too');
  // Sol, the sub, the same.
  await tonight(s, F); await says(s, 'Published revision 1'); await plays(s, false);
  // Whatever the setlist is called, in whatever letters: no words of the card under the button, nothing off the side.
  const bad = [];
  for (const width of [320, 360, 390]) {
    await r.setViewportSize({ width, height: 740 }); await r.waitForTimeout(300);
    bad.push(...await r.evaluate((w) => {
      const btn = document.querySelector('#oot-show .sv-gigmode'), C = btn.parentElement, was = C.innerHTML, out = [];
      for (const how of ['', 'large', 'DejaVu Sans', 'serif']) for (const name of ['Dockside Set', 'The Grand Riverside Amphitheater New Year’s Eve Second Night Setlist', 'Saturdaynightspectacularextravaganza2026', 'Sat']) {
        C.innerHTML = was; C.removeAttribute('style'); C.querySelector('b').textContent = name;
        const all = [C, ...C.querySelectorAll('*')].filter((e) => !e.ownerSVGElement);
        if (how === 'large') all.map((e) => [e, parseFloat(getComputedStyle(e).fontSize)]).forEach(([e, z]) => e.style.setProperty('font-size', z * 1.3 + 'px', 'important'));
        else if (how) all.forEach((e) => e.style.setProperty('font-family', "'" + how + "'", 'important'));
        const b = C.querySelector('.sv-gigmode').getBoundingClientRect(), box = C.getBoundingClientRect(), say = (t, why) => out.push([w, how, name, t, why].join(' | '));
        if (b.left < box.left || b.right > box.right || b.height < 48) say('Gig mode', 'its own place');
        const tw = document.createTreeWalker(C, NodeFilter.SHOW_TEXT);
        for (let t; (t = tw.nextNode());) { if (!t.data.trim()) continue; const own = t.parentElement.closest('.sv-gigmode'), q0 = document.createRange(); q0.selectNodeContents(t);
          for (const q of q0.getClientRects()) { if (q.width < 3) continue; if (q.right > box.right + 1 || (own && (q.right > b.right || q.left < b.left))) say(t.data, 'off the side'); else if (!own && q.right > b.left && q.left < b.right && q.bottom > b.top + 2 && q.top < b.bottom - 2) say(t.data, 'under Gig mode'); } }
      }
      C.innerHTML = was; C.removeAttribute('style'); return out;
    }, width));
    if (SHOTS && width === 360) { await r.evaluate(() => { const C = document.querySelector('#oot-show .sv-gigmode').parentElement; C.querySelector('b').textContent = 'The Grand Riverside Amphitheater New Year’s Eve Second Night Setlist'; }); await shot(r, 'phone-360-long-name'); }
  }
  await r.setViewportSize(PHONE.viewport); await J.closeOverlays(r); await tonight(r, F); await r.waitForSelector('#oot-show .sv-gigmode');
  // No signal: it still opens.
  await rue.ctx.setOffline(true); await r.click('#oot-show .sv-gigmode'); await r.waitForSelector('#oot-stagemode .sm-body', { timeout: 15000 }); assert.match(await r.innerText('#oot-stagemode'), /Harbor Lights/); await r.click('#oot-stagemode .sm-x'); await rue.ctx.setOffline(false);

  // Kit's tablet, sideways.
  const pad = await J.phone('TN1-pad', [], null, TABLET), t = pad.page;
  await t.goto(J.appUrl()); await J.waitOnb(t, 'welcome'); await t.click('#oot-onboard .onb-go-signin'); await t.waitForSelector('#oot-onboard .onb-email');
  await t.fill('#oot-onboard .onb-email', 'kit@copperlane.example.test'); await t.fill('#oot-onboard .onb-password', PW); await t.click('#oot-onboard .onb-submit'); await J.homeShows(t, 'Copper Lane');
  const open = async () => { await J.openTab(t, 'home', '#home-menu-btn'); await t.locator('#oot-twin .oot-pill-gig').first().click(); await t.waitForSelector('#oot-show .sv-songs li'); await t.waitForTimeout(800); };
  if (process.env.OOT_TONIGHT_BEFORE && SHOTS) {
    server.useBuild(earlier(process.env.OOT_TONIGHT_BEFORE)); await t.reload(); await J.homeShows(t, 'Copper Lane'); await open(); assert.equal(await modes(t), 0); await shot(t, 'tablet-before'); server.useBuild(null); await t.reload(); await J.homeShows(t, 'Copper Lane');
  }
  await open(); assert.equal(await modes(t), 1); await shot(t, 'tablet-after');
  await t.click('#oot-show .sv-gigmode'); await t.waitForSelector('#oot-stagemode .sm-body'); await t.click('#oot-stagemode .sm-x');
  // Kit changes the setlist after sending it, then starts from Tonight: asked first; the send sheet opens over Tonight, and sending goes on into Gig mode.
  await J.closeOverlays(k); await J.openTab(k, 'sets', '#sll .slc'); const card = k.locator('#sll .slc', { hasText: 'Dockside Set' }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await k.locator('.setlist-expanded-kebab').first().click(); await k.locator('button.songs-sheet-btn', { hasText: 'Add set break' }).first().click(); await k.locator('#oot-breakpick .bp-song', { hasText: 'After Last Ferry Home' }).first().click(); await waitForToast(k, (t) => /^Set 3 starts after/.test(t.text));
  await tonight(k, F); await k.click('#oot-show .sv-gigmode'); await k.waitForSelector('#app-confirm-ok', { state: 'visible' }); await k.click('#app-confirm-ok');
  await k.click('#oot-pub .pub-save', { timeout: 15000 }); await k.waitForSelector('#oot-stagemode .sm-body'); assert.match(await k.innerText('#oot-stagemode'), /Harbor Lights/);
  await k.click('#oot-stagemode .sm-x'); await k.waitForSelector('#oot-stagemode', { state: 'detached' }); await says(k, 'Published revision 2'); await says(r, 'Published revision 2');
  assert.deepEqual(bad, [], 'width | letters | setlist | words | what');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_INTERNET/i.test(e)), [], 'no page errors');
  for (const x of [kit, rue, sol, pad]) await x.ctx.close();
});
