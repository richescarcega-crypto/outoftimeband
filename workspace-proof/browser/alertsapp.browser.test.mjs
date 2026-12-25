// Browser story AL1 (alerts plan step 1, Dec 16): what the app itself does about phone alerts.
//   - a band never shows the original app's "Turn on notifications?" banner (PUSH-OLD-PROMPT);
//   - Turn on alerts signs this phone in by account and stores every band's choices in ONE tag, removing the older
//     per-band and member tags (PUSH-TAG-LIMIT); changing My notifications updates that tag;
//   - My notifications names what "Messages and requests to me" covers (NOTIF-PREFS-MISMATCH);
//   - while the app is open in this band, its alerts aren't also shown on the phone; another band's still are (PUSH-DUPES);
//   - Got it clears that gig's alert from the phone's list (PUSH-DUPES);
//   - Sign out takes this phone off the account's alerts before signing out (PUSH-SIGNOUT).
// AL4: a phone whose alerts were on and got lost (the app removed and added again) is told and offered them back
//   (ALERTS-LOST-ON-REINSTALL). SIMULATED: a reload with the stand-in, which keeps no sign-up between loads, plays the
//   reinstalled app (this browser's storage kept, the alert sign-up gone); a real Galaxy reinstall is still to do.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; one phone emulated with Playwright;
//   - OneSignal is a stand-in injected before the page loads (window.OneSignal / OneSignalDeferred; the real SDK is
//     blocked in tests), and so is the browser's notification permission and the phone's notification list
//     (navigator.serviceWorker.getRegistrations); the app is pointed at a sender by an injected window.OOT_BAND_PUSH;
//   - OneSignal's "an alert arrived while the app is open" event and the Got it clearing call are fired with
//     page.evaluate (no real alert can arrive in a test browser).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, openHomeMenu } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };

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

/** The OneSignal stand-in: records calls in window.__os (and sessionStorage, so a sign-out reload keeps them). */
function oneSignalStandIn() {
  try { localStorage.removeItem('oot_push_prompted'); } catch (e) {}
  const keep = () => { try { sessionStorage.setItem('__os_calls', JSON.stringify(log.calls)); } catch (e) {} };
  const log = window.__os = { calls: JSON.parse(sessionStorage.getItem('__os_calls') || '[]'), tags: { member_id: '7', member_name: 'Old Name', oot_oldband: 's:a,l:a,d:a,c:a' }, externalId: null, perm: 'default', listeners: {}, shown: [] };
  try { Object.defineProperty(Notification, 'permission', { get: () => log.perm, configurable: true }); } catch (e) {}
  const sub = { optedIn: false, async optIn() { sub.optedIn = true; log.calls.push('optIn'); keep(); } };
  const OS = {
    async init() {},
    User: {
      get externalId() { return log.externalId; },
      PushSubscription: sub,
      async getTags() { return Object.assign({}, log.tags); },
      async addTags(o) { Object.assign(log.tags, o); log.calls.push('addTags'); keep(); },
      async addTag(k, v) { log.tags[k] = v; log.calls.push('addTag:' + k); keep(); },
      async removeTags(ks) { ks.forEach((k) => delete log.tags[k]); log.calls.push('removeTags:' + ks.slice().sort().join(',')); keep(); }
    },
    async login(uid) { log.externalId = uid; log.calls.push('login'); keep(); },
    async logout() { log.externalId = null; log.tags = {}; log.calls.push('logout'); keep(); },
    Notifications: { get permission() { return log.perm === 'granted'; }, async requestPermission() { log.perm = 'granted'; log.calls.push('requestPermission'); keep(); }, addEventListener(n, f) { log.listeners[n] = f; } }
  };
  window.OneSignal = OS;
  window.OneSignalDeferred = { push(fn) { setTimeout(() => { try { const r = fn(OS); if (r && r.catch) r.catch(() => {}); } catch (e) {} }, 0); } };
  window.OOT_BAND_PUSH = { url: 'http://127.0.0.1:9/push', appId: '00000000-0000-4000-8000-000000000000' };
  // The phone's notification list (what Got it clears).
  const reg = { async getNotifications() { return log.shown.filter((n) => !n.closed).map((n) => Object.assign({}, n, { close() { n.closed = true; } })); } };
  try { navigator.serviceWorker.getRegistrations = async () => [reg]; } catch (e) {}
}

test('AL1 phone alerts in the app: no old banner, one tag for every band, wording, quiet while open, Got it clears, sign-out', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const sam = await J.phone('AL1-sam', [], oneSignalStandIn, CTX);
  const sp = sam.page;
  await J.startBand(sam, 'Sam', 'sam@example.test', 'Fictional Fridays');
  const bandId = await sp.evaluate(() => _ootBandIdNow());

  // 1. The band's own offer comes (once), never the original app's banner.
  await sp.waitForSelector('#oot-alert-offer', { timeout: 15000 });
  assert.equal(await sp.locator('#push-soft-prompt').count(), 0, 'no "Turn on notifications?" banner in a band');
  await sp.click('#oot-alert-offer .aof-on');
  await waitForToast(sp, (t) => /Band alerts are on for this phone/.test(t.text));
  await sp.waitForFunction(() => window.__os.tags.oot, null, { timeout: 10000 });
  let os = await sp.evaluate(() => ({ tags: window.__os.tags, ext: window.__os.externalId, uid: firebase.auth().currentUser.uid }));
  assert.equal(os.ext, os.uid, 'signed in to alerts by account');
  assert.deepEqual(Object.keys(os.tags).sort(), ['oot'], 'one tag; the member and per-band tags are gone: ' + JSON.stringify(os.tags));
  assert.match(os.tags.oot, new RegExp('^' + bandId + '\\|aaaa\\|\\|-?\\d+\\|0$'), 'this band with the default choices');

  // 2. My notifications: the wording, and a change reaches the tag.
  await openHomeMenu(sp);
  await sp.click('#home-menu-popup .hm-notif');
  await sp.waitForSelector('#oot-prefs .np-row[data-cat="direct"]');
  assert.match(await sp.locator('#oot-prefs .np-row[data-cat="direct"]').innerText(), /Messages and requests to me[\s\S]*Direct messages, announcements, rehearsal votes and nudges, song votes, and pay marked for you\./);
  assert.match(await sp.locator('#oot-prefs .np-phone-state').innerText(), /On for this phone/);
  await sp.click('#oot-prefs .np-row[data-cat="direct"] .np-opt[data-v="quiet"]');
  await sp.click('#oot-prefs .np-save');
  await waitForToast(sp, (t) => /Notification settings saved/.test(t.text));
  await sp.waitForFunction((b) => new RegExp('^' + b + '\\|aaqa\\|').test(window.__os.tags.oot || ''), bandId, { timeout: 10000 });

  // 3. An alert arriving while the app is open in this band shows in the app only; another band's still shows.
  const kept = await sp.evaluate((b) => {
    const f = window.__os.listeners.foregroundWillDisplay; if (!f) return 'no listener';
    const ev = (band) => { const e = { notification: { additionalData: { bandId: band } }, prevented: false, preventDefault() { e.prevented = true; } }; f(e); return e.prevented; };
    return [ev(b), ev('another-band')];
  }, bandId);
  assert.deepEqual(kept, [true, false], 'held while open in this band; another band\'s alert shows');

  // 4. Got it clears that gig's alert (and only that gig's).
  const left = await sp.evaluate(async (b) => {
    window.__os.shown.push({ tag: 'gig-' + b + '-g1', data: { gigId: 'g1' } }, { tag: 'gig-' + b + '-g2', data: { gigId: 'g2' } });
    await _ootClearGigAlert(b, 'g1');
    return window.__os.shown.filter((n) => !n.closed).map((n) => n.tag);
  }, bandId);
  assert.deepEqual(left, ['gig-' + bandId + '-g2']);
  if (await sp.locator('#oot-prefs .np-close').count()) await sp.click('#oot-prefs .np-close');

  // 5. Sign out: this phone leaves the account's alerts first.
  await openHomeMenu(sp);
  await sp.click('#home-menu-popup .hm-signout');
  await sp.click('#app-confirm-ok');
  await J.waitOnb(sp, 'welcome');
  const calls = await sp.evaluate(() => JSON.parse(sessionStorage.getItem('__os_calls') || '[]'));
  assert.ok(calls.indexOf('logout') > calls.lastIndexOf('addTags'), 'logout after the last tag change: ' + calls.join(' '));
});

// AL3 (ALERTS-PLAN step 1, the iPhone guide). SIMULATED, NOT A REAL IPHONE: Chromium with an iPhone's screen and Safari's
// user agent; Safari's own Add to Home Screen needs a real iPhone. The shared setup presets the automatic Home Screen
// notice off (oot_ios_install_done), which is also the case of someone who tapped "I've added it" but is still in Safari.
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
test('AL3 iPhone in Safari: the alerts offer and My notifications say the app must be on the Home Screen, and Show me how opens the steps', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const kim = await J.phone('AL3-kim', [], oneSignalStandIn, { viewport: { width: 390, height: 664 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: SAFARI });
  const kp = kim.page;
  await J.startBand(kim, 'Kim', 'kim@example.test', 'Fictional Fridays');
  await kp.waitForSelector('#oot-alert-offer', { timeout: 15000 });
  assert.match(await kp.innerText('#oot-alert-offer'), /alerts need GigLine on your Home Screen/);
  assert.equal(await kp.locator('#oot-alert-offer .aof-on').count(), 0, 'no Turn on alerts: an iPhone tab can\'t get them');
  await kp.click('#oot-alert-offer .aof-how');
  await kp.waitForSelector('#oot-ios-install', { state: 'visible' });
  assert.match(await kp.innerText('#oot-ios-install .ii-steps'), /Share[\s\S]*Add to Home Screen[\s\S]*Add/);
  await kp.waitForTimeout(2500);
  assert.equal(await kp.locator('#oot-ios-install').count(), 1, 'it stays open while they follow the steps');
  await kp.click('#oot-ios-install .ii-later');
  // My notifications: the same state and the same way to the steps.
  await openHomeMenu(kp);
  await kp.click('#home-menu-popup .hm-notif');
  await kp.waitForSelector('#oot-prefs .np-phone[data-state="ios-install"]');
  await kp.click('#oot-prefs .np-phone-on');
  await kp.waitForSelector('#oot-ios-install', { state: 'visible' });
  assert.equal(await kp.locator('#oot-prefs').count(), 0, 'the settings close so the steps are in view');
});

test('AL4 alerts lost after a reinstall: the phone says so and offers them back; Not now stops it (ALERTS-LOST-ON-REINSTALL)', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const sam = await J.phone('AL4-sam', [], oneSignalStandIn, CTX);
  const sp = sam.page;
  await J.startBand(sam, 'Sam', 'sam@example.test', 'Fictional Fridays');
  // 1. The first offer, as before; Sam turns alerts on.
  await sp.waitForSelector('#oot-alert-offer', { timeout: 15000 });
  assert.match(await sp.innerText('#oot-alert-offer'), /Get band alerts on this phone\?/);
  await sp.click('#oot-alert-offer .aof-on');
  await waitForToast(sp, (t) => /Band alerts are on for this phone/.test(t.text));
  // 2. The app is removed and added again: this phone isn't signed up any more. Opening it says so (it was offered before).
  await sp.reload();
  await J.homeShows(sp, 'Fictional Fridays');
  await sp.waitForSelector('#oot-alert-offer[data-lost="1"]', { timeout: 20000 });
  const text = await sp.innerText('#oot-alert-offer');
  assert.match(text, /Phone alerts stopped on this phone/);
  assert.match(text, /removed and added again/);
  assert.match(text, /Turn alerts back on/);
  await sp.click('#oot-alert-offer .aof-on');
  await waitForToast(sp, (t) => /Band alerts are on for this phone/.test(t.text));
  // 3. Lost again, and this time Not now: the phone stops asking.
  await sp.reload();
  await J.homeShows(sp, 'Fictional Fridays');
  await sp.waitForSelector('#oot-alert-offer[data-lost="1"]', { timeout: 20000 });
  await sp.click('#oot-alert-offer .aof-later');
  await waitForToast(sp, (t) => /turn them on any time in My notifications/.test(t.text));
  await sp.reload();
  await J.homeShows(sp, 'Fictional Fridays');
  await sp.waitForTimeout(8000);
  assert.equal(await sp.locator('#oot-alert-offer').count(), 0, 'no offer after Not now');
});
