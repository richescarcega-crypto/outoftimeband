// Browser story BETA1: an outside band's first day. A brand-new leader, with nothing set up, creates a band,
// invites their first musician, books a gig and sends the first flyer; the musician, on their own phone,
// joins from the link and sees the gig and the flyer.
//
// Shortcuts (named, per CLAUDE.md): `?accounts=1` and the emulator test build stand in for the staging build
// (accounts on); phones are emulated with Playwright; the invitation link is handed from one phone to the
// other by the test (a person would text it); footage only — a ring where each tap lands and a one-line
// caption are drawn on the page by an init script and page.evaluate (they change nothing in the app).
//
// OOT_WRITE_BETA_SAMPLES=1 writes screenshots to docs/audit/2026-11-29-app-audit/samples/beta/;
// OOT_RECORD_BETA_VIDEO=1 also cuts the one-minute tutorial "Start your band and invite your first musician".
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, startWatchedPage, waitForToast, pageErrors } from './app-page.mjs';
import { journeys, flyerSendToChat, PW } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band';
const RECORD = process.env.OOT_RECORD_BETA_VIDEO === '1';
const WRITE = RECORD || process.env.OOT_WRITE_BETA_SAMPLES === '1';
const OUT = WRITE ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'beta') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-beta-'));
const VID = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-betavid-'));
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const VCTX = RECORD ? Object.assign({}, CTX, { recordVideo: { dir: VID, size: { width: 824, height: 1540 } } }) : CTX;
const FOOTAGE = `addEventListener('pointerdown', function (e) {
  var d = document.createElement('div');
  d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;left:' + (e.clientX - 24) + 'px;top:' + (e.clientY - 24) + 'px;width:48px;height:48px;border-radius:50%;background:rgba(255,255,255,.30);border:3px solid rgba(255,215,94,.95);transition:transform .5s ease-out,opacity .5s ease-out;';
  (document.body || document.documentElement).appendChild(d);
  setTimeout(function () { d.style.transform = 'scale(1.6)'; d.style.opacity = '0'; }, 120);
  setTimeout(function () { d.remove(); }, 800);
}, true);
// Footage only: an invisible, always-moving pixel so an idle phone still records frames and its video keeps time.
document.addEventListener('DOMContentLoaded', function () { var k = document.createElement('div'); k.style.cssText = 'position:fixed;right:0;bottom:0;width:2px;height:2px;opacity:.02;z-index:2147483647;pointer-events:none;animation:__tick 1s steps(10) infinite'; var st = document.createElement('style'); st.textContent = '@keyframes __tick{from{transform:translateX(0)}to{transform:translateX(-2px)}}'; document.head.appendChild(st); document.body.appendChild(k); });
window.__caption = function (t) {
  var c = document.getElementById('__cap'); if (!c) { c = document.createElement('div'); c.id = '__cap'; c.style.cssText = 'position:fixed;left:10px;right:10px;top:46%;z-index:2147483646;pointer-events:none;background:rgba(10,16,32,.86);color:#ffd75e;font:700 17px/1.3 sans-serif;padding:10px 12px;border-radius:10px;text-align:center;box-shadow:0 4px 18px rgba(0,0,0,.5);transition:opacity .3s'; (document.body || document.documentElement).appendChild(c); }
  c.textContent = t; c.style.opacity = t ? '1' : '0';
};`;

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

const shot = async (page, name) => { await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const cap = (page, t) => page.evaluate((x) => window.__caption && window.__caption(x), t);   // footage only
async function phone(label, video) {
  const s = await startWatchedPage(label, ['Out of Time', 'Jim Loughrie', 'Lantern Room'], server.origin, Object.assign({ permissions: ['clipboard-read', 'clipboard-write'] }, video ? VCTX : CTX));
  await s.page.addInitScript(FOOTAGE);
  s.t0 = Date.now();
  return s;
}
const slowType = (page, sel, text) => page.locator(sel).pressSequentially(text, { delay: RECORD ? 120 : 0 });
const beat = (page, ms = 900) => (RECORD ? page.waitForTimeout(ms) : null);   // footage only: time to see each tap
const dayKey = (months, day) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + months); d.setDate(day); return d; };

test('BETA1 an outside band\'s first day: a new leader creates the band, invites a musician, books a gig and sends the first flyer; the musician joins from the link and sees both', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await phone('BETA-pat', RECORD), sam = await phone('BETA-sam', RECORD);
  const page = pat.page, sp = sam.page;
  const cuts = {};
  const at = (s) => (Date.now() - s.t0) / 1000;

  // 1. The staging link: welcome → Create an account → Create my band.
  await page.goto(J.appUrl());
  await J.waitOnb(page, 'welcome');
  cuts.patStart = at(pat);
  await cap(page, 'Start your band: open the link');
  await page.waitForTimeout(RECORD ? 2550 : 0);
  await shot(page, 'beta-a-welcome');
  await cap(page, '');
  await beat(page, 700); await page.click('#oot-onboard .onb-go-create'); await beat(page);
  await J.waitOnb(page, 'create-account');
  await cap(page, '1 · Create your account');
  await slowType(page, '#oot-onboard .onb-name', 'Pat Rivera');
  await slowType(page, '#oot-onboard .onb-email', 'pat@example.test');
  await slowType(page, '#oot-onboard .onb-password', PW);
  await cap(page, '');
  await page.check('#oot-onboard .onb-terms');   // TERMS-AT-SIGNUP: the one agreement box
  await beat(page, 700); await page.click('#oot-onboard .onb-submit'); await beat(page);
  await J.waitOnb(page, 'create-band');
  await cap(page, '2 · Name your band');
  await slowType(page, '#oot-onboard .onb-band-name', BAND);
  await cap(page, '');
  await beat(page, 700); await page.click('#oot-onboard .onb-create-band'); await beat(page);
  await J.waitOnb(page, 'none');
  await J.homeShows(page, BAND);
  assert.ok(await page.isVisible('#tb-band') && await page.isVisible('#tb-cal') && await page.isVisible('#tb-chat'), 'the tabs are there from the first screen');
  await cap(page, 'Your band is ready. The tabs are along the bottom.');
  await page.waitForTimeout(RECORD ? 3740 : 0);
  await shot(page, 'beta-b-home-first');
  await cap(page, '');

  // 2. Invite the first musician: Mates → Invite a musician → Create invitation link.
  await cap(page, '3 · Mates → Invite a musician');
  await page.waitForTimeout(RECORD ? 1530 : 0);
  await cap(page, '');
  await beat(page, 700); await page.click('#tb-band'); await beat(page);
  await page.waitForSelector('#oot-mates-invite .oot-invite-btn');
  await shot(page, 'beta-c-mates-empty');
  await beat(page, 700); await page.click('#oot-mates-invite .oot-invite-btn'); await beat(page);
  await beat(page, 700); await page.click('#oot-invite .inv-create'); await beat(page);
  await page.waitForSelector('#oot-invite .inv-link');
  await cap(page, 'Send the link by text — Share or Copy link');
  await page.waitForTimeout(RECORD ? 3740 : 0);
  await shot(page, 'beta-d-invite-link');
  const link = await page.inputValue('#oot-invite .inv-link');
  await cap(page, '');
  await page.click('#oot-invite .inv-close');
  cuts.patEnd = at(pat);

  // 3. Sam opens the link on their own phone, makes an account and joins.
  await sp.goto(link);
  await sp.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return o && o.getAttribute('data-onb') === 'invite'; }, null, { timeout: 15000 });
  cuts.samStart = at(sam);
  await cap(sp, 'Your bandmate taps the link');
  await sp.waitForTimeout(RECORD ? 3060 : 0);
  assert.match(await sp.innerText('#oot-onboard'), new RegExp(BAND));
  await shot(sp, 'beta-e-invited');
  await cap(sp, '');
  await beat(sp, 700); await sp.click('#oot-onboard .onb-go-create'); await beat(sp);
  await J.waitOnb(sp, 'create-account');
  await slowType(sp, '#oot-onboard .onb-name', 'Sam Okafor');
  await slowType(sp, '#oot-onboard .onb-email', 'sam@example.test');
  await slowType(sp, '#oot-onboard .onb-password', PW);
  await sp.check('#oot-onboard .onb-terms');   // TERMS-AT-SIGNUP: the one agreement box
  await beat(sp, 700); await sp.click('#oot-onboard .onb-submit'); await beat(sp);
  await J.waitOnb(sp, 'join');
  await beat(sp, 700); await sp.click('#oot-onboard .onb-join'); await beat(sp);
  await J.waitOnb(sp, 'none');
  await J.homeShows(sp, BAND);
  await cap(sp, 'Sam is in the band');
  await sp.waitForTimeout(RECORD ? 3060 : 0);
  await shot(sp, 'beta-f-sam-home');
  await cap(sp, '');
  cuts.samEnd = at(sam);

  // Pat sees Sam on Mates.
  cuts.pat2Start = at(pat);
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.waitForFunction(() => /Sam Okafor/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });
  await cap(page, 'Sam shows up on Mates. Invite the rest the same way.');
  await page.waitForTimeout(RECORD ? 4250 : 0);
  await shot(page, 'beta-g-mates-sam');
  await cap(page, '');
  cuts.pat2End = at(pat);

  // 4. Book the first gig (Calendar → a day → Gig), then the first flyer from its card, sent to the band chat.
  const t1 = Date.now();
  const d = dayKey(1, 14);
  await J.addGig(page, { months: 1, day: 14, name: 'Harbor Street Opener', venue: 'The Copper Kettle', street: '12 Dock St', city: 'Bayview', settime: '8' });
  // FLYER-SEEN-LATE: Sam looks at the new gig on the Calendar before it has a flyer; the button must still come once it does.
  await J.openTab(sp, 'cal', '#sc-cal .dc');
  await J.toMonth(sp, 1);
  await sp.locator('#sc-cal .dc', { has: sp.locator('.dn', { hasText: /^14$/ }) }).first().click();
  await sp.waitForFunction(() => /Harbor Street Opener/.test((document.getElementById('cal-drawer') || {}).innerText || ''), null, { timeout: 15000 });
  await sp.waitForFunction(() => (document.querySelector('#cal-drawer .r633-flyer-member') || { getAttribute() {} }).getAttribute('data-flyer-state') === 'make', null, { timeout: 15000 });
  assert.equal(await sp.isVisible('#cal-drawer .r633-flyer-member'), false, 'no flyer yet: a musician has no flyer button');
  await J.closeOverlays(sp);
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, 1);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: /^14$/ }) }).first().click();
  await page.waitForSelector('#cal-drawer .r633-flyer-pill');
  await page.waitForFunction(() => /Make flyer/.test(document.querySelector('#cal-drawer .r633-flyer-pill').textContent), null, { timeout: 15000 });
  await shot(page, 'beta-h-gig-booked');
  await page.click('#cal-drawer .r633-flyer-pill');
  await page.waitForSelector('#oot-flyer .fly-canvas[data-design]');
  await shot(page, 'beta-i-first-flyer');
  await page.click('#oot-flyer .fly-save');
  await waitForToast(page, (t) => t.text === 'Flyer saved');
  await flyerSendToChat(page);
  await waitForToast(page, (t) => /sent to/i.test(t.text) || /Band chat/i.test(t.text), 15000).catch(() => {});
  const firstFlyerSecs = Math.round((Date.now() - t1) / 1000);
  await page.click('#oot-flyer .fly-close').catch(() => {});
  await page.waitForFunction(() => /View flyer/.test((document.querySelector('#cal-drawer .r633-flyer-pill') || {}).textContent || ''), null, { timeout: 15000 });

  // 5. Sam sees the gig on the Calendar and the flyer in the band chat.
  await J.openBandChat(sp);
  await sp.waitForSelector('#cmsgs img[alt="Flyer"]', { timeout: 20000 });
  await shot(sp, 'beta-j-sam-sees-flyer');
  await J.openTab(sp, 'cal', '#sc-cal .dc');
  await J.toMonth(sp, 1);
  await sp.locator('#sc-cal .dc', { has: sp.locator('.dn', { hasText: /^14$/ }) }).first().click();
  await sp.waitForFunction(() => /Harbor Street Opener/.test((document.getElementById('cal-drawer') || {}).innerText || ''), null, { timeout: 15000 });
  // A musician: View flyer (never Make or Update) opens the saved poster, with Share and without Edit.
  await sp.waitForSelector('#cal-drawer .r633-flyer-member:visible', { timeout: 15000 });
  await shot(sp, 'beta-k-sam-calendar');
  await sp.click('#cal-drawer .r633-flyer-member');
  await sp.waitForSelector('#oot-flyer[data-view="saved"] .fly-saved-img');
  assert.ok(await sp.isVisible('#oot-flyer .fly-share'));
  // Request 277: every band has Send feedback, so a musician's saved flyer has a ⋮ holding only that, never Edit.
  await sp.getByRole('button', { name: 'Flyer options' }).click();
  const flyMenu = sp.locator('.cal-ev-menu[data-for="saved-flyer"]');
  await flyMenu.locator('.oot-fb-entry').waitFor({ state: 'visible' });
  assert.equal(await flyMenu.locator('.fly-edit').count(), 0, 'no edit for a musician');
  await sp.mouse.click(6, 6);   // a tap outside the menu closes it
  await flyMenu.waitFor({ state: 'hidden', timeout: 5000 });
  await shot(sp, 'beta-l-sam-views-flyer');
  await sp.click('#oot-flyer .fly-close');

  assert.deepEqual(await pat.page.evaluate(() => window.__forbiddenSeen.slice()), [], 'nothing of another band');
  assert.deepEqual(pageErrors, [], 'no page errors');
  fs.writeFileSync(path.join(OUT, 'beta-timings.json'), JSON.stringify({ gigBookedToFlyerInChatSeconds: firstFlyerSecs, note: 'test speed (no human reading time)', date: d.toDateString() }, null, 1));

  const vp = RECORD ? await page.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) {
    // "Start your band and invite your first musician": Pat (create, invite) → Sam (join) → Pat (Mates).
    const parts = [[vp, cuts.patStart, cuts.patEnd, 'a.mp4'], [vs, cuts.samStart, cuts.samEnd, 'b.mp4'], [vp, cuts.pat2Start, cuts.pat2End, 'c.mp4']];
    for (const [src, s, e, o] of parts) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(Math.max(0, s - 0.2)), '-to', String(e + 0.3), '-i', src, '-an', '-vf', 'scale=824:1540,fps=30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', path.join(VID, o)]);
    fs.writeFileSync(path.join(VID, 'list.txt'), "file 'a.mp4'\nfile 'b.mp4'\nfile 'c.mp4'\n");
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(VID, 'list.txt'), '-c', 'copy', path.join(OUT, 'start-your-band-tutorial.mp4')]);
    const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(OUT, 'start-your-band-tutorial.mp4')], { encoding: 'utf8' }).trim());
    fs.writeFileSync(path.join(OUT, 'start-your-band-tutorial.json'), JSON.stringify({ seconds: Math.round(dur), cuts }, null, 1));
  }
});
