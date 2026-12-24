// Phone audit PA1 (Rich, 2026-12-05): "One of our iPhone users switched to light mode because he had trouble seeing
// parts of the app." A musician joins a filled practice band from an invite and does what a member does — reads Home,
// the Calendar (Month, Agenda, ⋮, a gig's details), Songs (a song's details), Setlists (one opened, its ⋮), Chat (the list,
// band chat, typing and sending a message), Mates and Pay — on an iPhone-size screen (390×844), a small iPhone (375×667)
// and a Galaxy (412×915), in dark and in light mode. On every screen each visible label and each empty field's hint is
// measured against the pixels actually behind it (contrast.mjs), and the buttons a member can use are listed so the
// three screens can be compared: the same information and actions on each.
//
// SIMULATED, NOT REAL PHONES: Chromium with an iPhone's screen size, pixel density, touch and Safari user agent (the
// app's own iPhone checks see an iPhone). Safari's own rendering (WebKit) is not tested here; that needs a real iPhone.
//
// Shortcuts a customer can't take: accounts are made in the emulator; the leader fills the band with the app's
// practice-band samples; light mode before joining (the invite screens) is set as the app's own saved preference
// (localStorage darkMode=0, as DA1) — after joining it is switched with the real control (Home ⋮ → Display mode);
// the measurement runs in the page (page.evaluate). OOT_PHONE_AUDIT=<dir> keeps the screenshots and the ranked list.
import { test, before, after } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { homeMenuItem, journeys } from './journeys.mjs';
import { measure, ratios } from './contrast.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const OUT = process.env.OOT_PHONE_AUDIT || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-pa1-'));
const IOS_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
// In the suite: the iPhone and Galaxy sizes. OOT_PA_DEVICES=iphone,iphone-se,galaxy adds the small iPhone (run 2026-12-05).
const DEVICES = (process.env.OOT_PA_DEVICES || 'iphone,galaxy').split(',');
const PHONES = {
  iphone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: IOS_UA },
  'iphone-se': { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: IOS_UA },
  galaxy: { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true },
};
const BAND = 'Harbor Street Practice';
const LEAD = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
// Reviewed exceptions, each with its reason. Same form as DA1's KNOWN.
const KNOWN = [
  // Home ⋮ open: the menu dims Home behind it on purpose (the twin pills' small labels); read once the menu closes.
  { screen: 'home-menu', sel: /^span\.op-k/, text: /^(NEXT GIG|NEXT REHEARSAL|NO GIG YET|NO GIG BOOKED|NO REHEARSAL)$/ },
];
const known = (s, it) => KNOWN.some((k) => (!k.mode || k.mode === s.mode) && k.screen === s.screen && k.sel.test(it.sel) && k.text.test(it.text));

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

/** The controls a member can use on screen now: visible, enabled buttons and links by their words. */
const actions = (page) => page.evaluate(() => {
  const vis = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && parseFloat(s.opacity) > 0.05 && r.width > 2 && r.height > 2; };
  const words = (e) => (e.getAttribute('aria-label') || e.innerText || e.title || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const out = new Set();
  for (const e of document.querySelectorAll('button, a[href], [role="button"], select, input:not([type="hidden"]), textarea')) {
    if (!vis(e) || e.disabled) continue;
    if (e.closest('#app-banner')) continue;   // a passing notification that closes itself on a timer, not part of the screen
    let hidden = false; for (let a = e; a; a = a.parentElement) { const s = getComputedStyle(a); if (s.display === 'none' || s.visibility === 'hidden') { hidden = true; break; } }
    if (hidden) continue;
    const w = words(e); if (w) out.add(w);
  }
  return [...out].sort();
});

async function setLight(page) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('button:visible', { hasText: 'Display mode' }).click();
  await page.click('#mode-btn');
  await page.waitForFunction(() => document.body.classList.contains('light'));
  await page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => {});
}

test('PA1 phone audit: a member on iPhone, small iPhone and Galaxy screens, dark and light — readable labels and hints, same actions', { timeout: 3600000 }, async () => {
  const report = [];
  const finish = () => {
    fs.writeFileSync(path.join(OUT, 'phone-audit.json'), JSON.stringify(report, null, 1));
    const low = [];
    for (const s of report) for (const it of s.items || []) if (it.ratio < it.need) low.push(`${it.ratio.toFixed(2)} (need ${it.need})  ${s.device}/${s.mode}/${s.screen}  "${it.text}"  ${it.sel} in ${it.ctx}  ${it.fg} on ${it.bg}  ${it.size}px`);
    low.sort((a, b) => parseFloat(a) - parseFloat(b));
    for (const s of report) if (s.error) low.unshift('ERROR ' + s.device + '/' + s.mode + '/' + s.screen + ': ' + s.error);
    fs.writeFileSync(path.join(OUT, 'phone-audit-low.txt'), low.join('\n') + '\n');
  };
  for (const device of DEVICES) for (const mode of ['dark', 'light']) {
    await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
    const pat = await J.phone(`PA-pat-${device}-${mode}`, [], null, LEAD);
    const sam = await J.phone(`PA-sam-${device}-${mode}`, [], null, PHONES[device]);
    // Light before joining: a phone whose app was already set to light (the saved preference; see header).
    if (mode === 'light') await sam.ctx.addInitScript(() => { try { if (!sessionStorage.getItem('pa-set')) { localStorage.setItem('darkMode', '0'); sessionStorage.setItem('pa-set', '1'); } } catch (e) {} });
    const dec = await pat.ctx.newPage(); await dec.goto('about:blank');
    const page = pat.page, sp = sam.page, dpr = PHONES[device].deviceScaleFactor;
    await J.startBand(pat, 'Pat Rivera', `pat-${device}-${mode}@example.test`, BAND);
    await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
    await J.openTab(page, 'home', '#home-menu-btn');
    await page.click('#home-menu-btn');
    await (await homeMenuItem(page, 'Fill practice band')).click();
    await page.click('#app-confirm-ok');
    await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
    const gig = plus(6);
    await J.addGig(page, { months: monthsFrom(gig), day: gig.getDate(), name: 'Marigold Hall', venue: 'Marigold Hall', city: 'Port Fiction', loadin: '6:00', sc: '7:00', settime: '8:00' });
    const link = await J.inviteLink(page);

    const snap = async (name) => {
      await sp.waitForTimeout(700);
      // A passing toast (navy, drawn over everything for a few seconds) would be read as the background of the
      // labels it covers — on CI it crossed "Privacy & Data" in the Home ⋮ menu. Wait for it to go on its own.
      await sp.waitForFunction(() => { const t = document.getElementById('app-toast'); if (!t) return true; const c = getComputedStyle(t); return c.display === 'none' || +c.opacity === 0; }, null, { timeout: 10000 }).catch(() => {});
      const m = await measure(sp);
      const file = `${device}-${mode}-${name}.png`;
      fs.writeFileSync(path.join(OUT, file), m.shotA);
      const items = await ratios(dec, m, dpr);
      report.push({ device, mode, screen: name, file, items, actions: await actions(sp) }); finish();
    };
    // A sheet slides up and fades in: measure it only once it has stopped moving (CI machines are slower).
    const still = async (sel) => sp.waitForFunction((q) => {
      const el = document.querySelector(q); if (!el) return false;
      let op = 1; for (let a = el; a; a = a.parentElement) op *= parseFloat(getComputedStyle(a).opacity || '1');
      const r = el.getBoundingClientRect(), key = r.top.toFixed(1) + ',' + op;
      const ok = el.__pa1 === key && op === 1; el.__pa1 = key; return ok;
    }, sel, { polling: 150, timeout: 8000 }).catch(() => {});
    const close = async () => {
      for (const b of await sp.locator('.oot-action-backdrop').all()) await b.click({ position: { x: 5, y: 5 } }).catch(() => {});
      await sp.keyboard.press('Escape').catch(() => {});
      await J.closeOverlays(sp);
    };
    const step = async (name, fn) => {
      try { await fn(); } catch (e) {
        report.push({ device, mode, screen: name, error: String(e.message || e).split('\n')[0] }); finish();
        try { await close(); const x = sp.locator('.modal.on [onclick^="clM"]'); if (await x.count()) await x.first().click(); } catch (e2) {}
      }
    };

    // Joining from the invite, as the musician does: the invite, making an account, joining.
    await step('invite', async () => {
      await sp.goto(link);
      await sp.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return o && o.style.display !== 'none' && /^(invite|join)$/.test(o.getAttribute('data-onb')); }, null, { timeout: 20000 });
      await snap('invite');
      await sp.click('#oot-onboard .onb-go-create');
      await J.waitOnb(sp, 'create-account');
      await snap('create-account');
      await sp.fill('#oot-onboard .onb-name', 'Sam Okafor');
      await sp.fill('#oot-onboard .onb-email', `sam-${device}-${mode}@example.test`);
      await sp.fill('#oot-onboard .onb-password', 'fictional-pass-123');
      await snap('create-account-filled');
      await sp.check('#oot-onboard .onb-terms');   // TERMS-AT-SIGNUP: the one agreement box
      await sp.click('#oot-onboard .onb-submit');
      await J.waitOnb(sp, 'join');
      await snap('join');
      await sp.click('#oot-onboard .onb-join');
      await J.waitOnb(sp, 'none');
      await J.homeShows(sp, BAND);
    });
    // Pat greets the band so the chat has a bandmate's name and message to read.
    await J.openBandChat(page); await page.fill('#cin', 'Load-in is at six, see you there'); await page.click('#send-btn'); await page.waitForTimeout(800); await J.closeOverlays(page);
    // In light mode the member keeps the light setting with the real control too (it is already light from before).
    if (mode === 'light') await step('light-check', async () => { if (!(await sp.evaluate(() => document.body.classList.contains('light')))) await setLight(sp); });

    await step('home', async () => { await J.openTab(sp, 'home', '#home-menu-btn'); await snap('home'); });
    await step('home-menu', async () => { await sp.click('#home-menu-btn'); await still('#home-action-sheet'); await snap('home-menu'); await close(); });
    await step('calendar-month', async () => { await J.openTab(sp, 'cal', '#sc-cal .dc'); await snap('calendar-month'); });
    await step('calendar-menu', async () => { await sp.click('#cal-viewbar .cal-more'); await snap('calendar-menu'); await close(); });
    await step('calendar-agenda', async () => { await sp.click('#cal-viewseg button[data-v="agenda"]'); await snap('calendar-agenda'); await sp.click('#cal-viewseg button[data-v="month"]'); });
    await step('gig-details', async () => { await J.openGig(sp, { months: monthsFrom(gig), day: gig.getDate() }); await snap('gig-details'); await close(); });
    await step('songs', async () => { await J.openTab(sp, 'songs', '#songs-menu-btn'); await snap('songs'); });
    await step('songs-menu', async () => { await sp.click('#songs-menu-btn'); await snap('songs-menu'); await close(); });
    await step('song-details', async () => { await sp.locator('.song-card-title').first().click(); await sp.waitForSelector('#song-info-modal.on'); await snap('song-details'); await sp.locator('#song-info-modal.on [aria-label="Close song details"]').first().click(); });
    await step('setlists', async () => { await J.openTab(sp, 'sets', '#sll'); await snap('setlists'); });
    await step('setlist-open', async () => { await sp.locator('#sll .slc').first().click(); await snap('setlist-open'); });
    await step('setlist-menu', async () => { await sp.locator('.setlist-expanded-kebab').first().click(); await snap('setlist-menu'); await close(); });
    await step('chat', async () => { await J.openTab(sp, 'chat', '#chat-threads .chat-thread-row'); await snap('chat'); });
    await step('band-chat', async () => { await J.openBandChat(sp); await snap('band-chat'); });
    await step('chat-typing', async () => { await sp.fill('#cin', 'On my way with the spare cables'); await snap('chat-typing'); });
    await step('chat-sent', async () => {
      await sp.click('#send-btn');
      await sp.waitForFunction(() => /spare cables/.test((document.getElementById('cmsgs') || {}).innerText || ''), null, { timeout: 10000 });
      await snap('chat-sent'); await close();
    });
    await step('mates', async () => { await J.openTab(sp, 'band', '#ml'); await snap('mates'); });
    await step('pay', async () => { await J.openTab(sp, 'pay', '#tb-pay'); await snap('pay'); });
    await pat.ctx.close(); await sam.ctx.close();
  }
  finish();

  assert.deepEqual(report.filter((s) => s.error).map((s) => `${s.device}/${s.mode}/${s.screen}: ${s.error}`), [], 'every screen was reached');
  const low = [];
  for (const s of report) for (const it of s.items || []) if (it.ratio < it.need && !known(s, it)) low.push(`${s.device}/${s.mode}/${s.screen} "${it.text}" ${it.ratio}:1 (${it.fg} on ${it.bg})`);
  assert.deepEqual(low, [], 'labels and hints below WCAG AA');
  // The same actions on each phone: what one screen offers, the others offer too (same screen, same theme).
  const diffs = [];
  for (const mode of ['dark', 'light']) for (const screen of new Set(report.map((r) => r.screen))) {
    const per = DEVICES.map((d) => report.find((r) => r.device === d && r.mode === mode && r.screen === screen)).filter((r) => r && r.actions);
    if (per.length < 2) continue;
    const all = new Set(per.flatMap((r) => r.actions));
    for (const r of per) { const miss = [...all].filter((a) => !r.actions.includes(a)); if (miss.length) diffs.push(`${mode}/${screen}: ${r.device} lacks ${JSON.stringify(miss)}`); }
  }
  fs.writeFileSync(path.join(OUT, 'phone-audit-actions.txt'), diffs.join('\n') + '\n');
  assert.deepEqual(diffs, [], 'the same actions on every phone');
  assert.ok(report.filter((s) => s.items).length >= DEVICES.length * 2 * 20, 'all screens measured');
});
