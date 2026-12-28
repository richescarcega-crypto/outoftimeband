// Browser tests HOME-PHOTO-FLASH and HOME-GIG-FLASH (Dec 13): a musician who joins a band that has a band photo, a logo,
// a gig and a rehearsal never sees "Your band photo will appear here once the bandleader adds one.", a bare logo-less
// Home, "NO GIG YET" or "NO REHEARSAL" while the band's data is still loading; a band with none of them still says so
// once it has loaded.
// Local emulators, fictional bands; everything through the screens unless named.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation link is handed between phones by the test (a person texts it);
//   - the logo and band photo are handed to the app's pickers (setInputFiles), off camera; the gig and rehearsal are
//     made by the leader through Calendar, off camera;
//   - an init script watches the page (a MutationObserver) for the false message and the empty states, and the
//     test reads what it saw with page.evaluate. Nothing in the app is changed by it.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';
import { bandArt, HARBOR_ART } from './tutorial-paced.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band';
const FALSE_NOTE = 'once the bandleader adds one';

// Records every moment the Home photo slot or logo slot shows an "empty" state, and the false note's text.
// SAVE-SHOWS-FIRST: what Home shows at the moment "Band logo saved" / "Band photo saved" comes up.
const SAVEWATCH = `(() => {
  window.__saves = [];
  new MutationObserver(() => {
    const t = document.getElementById('app-toast'), m = t && /Band (logo|photo) saved/.exec(t.textContent || '');
    if (!m || window.__saves.some((x) => x.t === m[1])) return;
    const el = document.getElementById(m[1] === 'logo' ? 'oot-home-logo' : 'oot-home-photo');
    window.__saves.push({ t: m[1], state: el && el.getAttribute('data-state') });
  }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
})();`;

const WATCH = `(() => {
  window.__homeSeen = { note: 0, photoEmpty: 0, logoEmpty: 0, noGig: 0, noReh: 0, states: [] };
  const look = () => {
    const ph = document.getElementById('oot-home-photo'), lg = document.getElementById('oot-home-logo');
    const ps = ph && ph.getAttribute('data-state'), ls = lg && lg.getAttribute('data-state');
    const pill = (t) => { const b = document.querySelector('#oot-twin .oot-pill-' + t); return b ? (b.getAttribute('data-state') || '?') : '-'; };
    const key = (ps || '-') + '/' + (ls || '-') + '/gig:' + pill('gig') + '/reh:' + pill('reh');
    const st = window.__homeSeen.states; if (st[st.length - 1] !== key) st.push(key);
    if (ph && ph.textContent.includes(${JSON.stringify(FALSE_NOTE)})) window.__homeSeen.note++;
    if (ps === 'empty') window.__homeSeen.photoEmpty++;
    const tw = document.getElementById('oot-twin');
    if (tw && /NO GIG (YET|BOOKED)/.test(tw.textContent)) window.__homeSeen.noGig++;
    if (tw && /NO REHEARSAL/.test(tw.textContent)) window.__homeSeen.noReh++;
    if (ls === 'empty' || (lg && ls === 'none' && document.querySelector('#sc-home .hero:not(.oot-logo-loading):not(.oot-has-logo)'))) window.__homeSeen.logoEmpty++;
  };
  // JOIN-OPENS-READY: every drawn frame where Home is in view (no join screen over it) but its pictures or tiles are loading.
  window.__bare = { home: [], opening: 0 };
  (function frame() {
    const ov = document.getElementById('oot-onboard'), up = ov && ov.style.display !== 'none' && getComputedStyle(ov).display !== 'none';
    const lg = document.getElementById('oot-home-logo'), ph = document.getElementById('oot-home-photo');
    if (up && ov.getAttribute('data-onb') === 'opening') window.__bare.opening++;
    if (lg && document.body.classList.contains('oot-band-mode') && !up && !document.getElementById('oot-splash')) {
      const w = [lg.getAttribute('data-state'), ph && ph.getAttribute('data-state'), document.querySelector('#sc-home .oot-pill-loading') ? 'loading' : 'ok'];
      if (w.includes('loading')) window.__bare.home.push(w.join('/'));
    }
    requestAnimationFrame(frame);
  })();
  new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
})();`;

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

test('HOME-PHOTO-FLASH-1 a musician joining a band with a photo, logo, gig and rehearsal never sees "will appear here", NO GIG YET, NO REHEARSAL or an empty Home', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('HPF-pat', [], SAVEWATCH);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await bandArt(J, pat.page);
  const saves = await pat.page.evaluate(() => window.__saves);   // SHORTCUT: reads what the watcher saw
  assert.deepEqual(saves.map((x) => x.t), ['logo', 'photo'], 'both saved notes were seen: ' + JSON.stringify(saves));
  for (const x of saves) assert.equal(x.state, x.t, 'SAVE-SHOWS-FIRST: the new ' + x.t + ' is on Home when its saved note comes up: ' + JSON.stringify(saves));
  await J.addGig(pat.page, { months: 1, day: 15, name: 'Pier Street Social', venue: 'Pier Street Hall', settime: '8:00 PM' });
  await J.closeOverlays(pat.page);
  await J.addRehearsal(pat.page, { months: 1, day: 12, start: '7:00 PM', end: '9:00 PM' });
  await J.closeOverlays(pat.page);
  const link = await J.inviteLink(pat.page);
  const sam = await J.phone('HPF-sam', [], WATCH);
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', BAND);
  const sp = sam.page;
  await sp.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 20000 });
  await sp.waitForSelector('#oot-band-logo', { timeout: 20000 });
  await sp.waitForSelector('#oot-twin .oot-pill-gig[data-state="one"]', { timeout: 20000 });
  await sp.waitForSelector('#oot-twin .oot-pill-reh[data-state="one"]', { timeout: 20000 });
  const seen = await sp.evaluate(() => window.__homeSeen);   // SHORTCUT: reads what the watcher saw
  assert.equal(seen.note, 0, 'the "will appear here once the bandleader adds one" note never shows: ' + JSON.stringify(seen.states));
  assert.equal(seen.photoEmpty, 0, 'the photo slot is never empty while the photo loads: ' + JSON.stringify(seen.states));
  assert.equal(seen.logoEmpty, 0, 'Home never shows a bare, logo-less hero while the logo loads: ' + JSON.stringify(seen.states));
  assert.equal(seen.noGig, 0, 'HOME-GIG-FLASH: "NO GIG YET" never shows for a band with a gig: ' + JSON.stringify(seen.states));
  assert.equal(seen.noReh, 0, 'HOME-GIG-FLASH: "NO REHEARSAL" never shows for a band with a rehearsal: ' + JSON.stringify(seen.states));
  const bare = await sp.evaluate(() => window.__bare);
  assert.equal(bare.opening > 0, true, 'JOIN-OPENS-READY: "Opening Harbor Street Band…" covers Home while it loads: ' + JSON.stringify(bare));
  assert.deepEqual(bare.home, [], 'JOIN-OPENS-READY: a new musician never sees a Home that is still loading');
  assert.match(await sp.innerText('#oot-twin .oot-pill-gig'), /NEXT GIG\s+Pier Street Social/);
  assert.equal(await sp.getAttribute('#oot-home-photo', 'data-state'), 'photo');
  assert.equal(await sp.getAttribute('#oot-home-logo', 'data-state'), 'logo');
  await sam.ctx.close(); await pat.ctx.close();
});

test('HOME-PHOTO-FLASH-2 a band with no photo, gig or rehearsal still tells its musicians, once it has loaded', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('HPF2-pat');
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const link = await J.inviteLink(pat.page);
  const sam = await J.phone('HPF2-sam', [], WATCH);
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', BAND);
  const sp = sam.page;
  const slot = sp.locator('#oot-home-photo[data-state="empty"] .oot-home-photo-empty');
  await slot.waitFor({ state: 'visible', timeout: 20000 });
  assert.match(await slot.innerText(), /Your band photo will appear here once the bandleader adds one\./);
  assert.equal(await sp.getAttribute('#oot-home-logo', 'data-state'), 'none', 'no logo: the band name stays on Home');
  assert.equal(await sp.locator('#sc-home .hero.oot-logo-loading').count(), 0, 'the hero is no longer in its loading state');
  await sp.waitForSelector('#oot-twin .oot-pill-gig[data-state="none"]', { timeout: 20000 });
  assert.match(await sp.innerText('#oot-twin .oot-pill-gig'), /NO GIG YET/);
  assert.match(await sp.innerText('#oot-twin .oot-pill-reh'), /NO REHEARSAL\s+Nothing booked/);
  await sam.ctx.close(); await pat.ctx.close();
});

// HOME-PHOTO-SHIFT (Dec 28): the first time a phone opens a band, Home's tiles take their place before the band photo
// arrives and don't move when it does. Shortcuts: the photo's download is held back 7 s by an init script (a slow
// connection), and the test reads the tiles' position on every drawn frame with page.evaluate.
const SLOWPHOTO = `(() => {
  const iv = setInterval(() => {
    const M = window.OOT_MEDIA; if (!M || !M.loadRendition) return; clearInterval(iv);
    const real = M.loadRendition; M.loadRendition = function (db, band, id, slot) { const a = arguments; return slot === 'home' ? new Promise((r) => setTimeout(r, 7000)).then(() => real.apply(M, a)) : real.apply(M, a); };
  }, 5);
  window.__tiles = [];
  (function frame() {
    const t = document.getElementById('oot-twin'), ph = document.getElementById('oot-home-photo');
    if (t && t.offsetParent && document.body.classList.contains('oot-band-mode')) {
      const y = Math.round(t.getBoundingClientRect().top * 10) / 10, st = ph && ph.getAttribute('data-state'), a = window.__tiles, l = a[a.length - 1];
      const ov = document.getElementById('oot-onboard'), up = !!document.getElementById('oot-splash') || !!(ov && getComputedStyle(ov).display !== 'none');
      if (!l || l.y !== y || l.st !== st || l.up !== up) a.push({ y, st, up, shape: !!(ph && ph.getAttribute('data-shape')), ms: Math.round(performance.now()) });
    }
    requestAnimationFrame(frame);
  })();
})();`;

test('HOME-PHOTO-SHIFT Home\'s tiles hold still when the band photo arrives on a phone\'s first opening', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('HPS-pat');
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await bandArt(J, pat.page, Object.assign({}, HARBOR_ART, { fit: 'fill' }));   // zoomed to fill its panel: the case that moved
  const other = await J.phone('HPS-pat-new-phone', [], SLOWPHOTO);
  const p = other.page;
  await p.goto(server.origin + '/?accounts=1');
  await p.click('#oot-onboard .onb-go-signin', { timeout: 20000 });
  await p.fill('#oot-onboard .onb-email', 'pat@example.test');
  await p.fill('#oot-onboard .onb-password', PW);
  await p.click('#oot-onboard .onb-submit');
  await p.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 20000 });
  await p.waitForTimeout(1000);
  const tiles = await p.evaluate(() => window.__tiles), last = tiles[tiles.length - 1], why = JSON.stringify(tiles);
  const seen = tiles.filter((x) => !x.up);   // Home in view: the opening screen has lifted
  assert.equal(seen[0].st, 'loading', 'Home came into view before its photo: ' + why);
  assert.equal(last.st, 'photo', 'and the photo came after: ' + why);
  for (const x of seen) assert.ok(Math.abs(x.y - last.y) <= 0.5, 'the tiles never move once Home is in view: ' + why);
  await other.ctx.close(); await pat.ctx.close();
});
