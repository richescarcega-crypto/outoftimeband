// Browser tests: Share to social (prepare, copy, download, mark as posted — the app never
// posts), and each musician's notification choices (local emulators, fictional people).
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build;
//   - Calendar months change with a mouse drag (a swipe on phones);
//   - downloads are saved by Playwright; the clipboard is granted to the page so "Copy caption"
//     can be read back;
//   - no real social account is involved: nothing is posted anywhere.
//
// Samples: OOT_WRITE_SOCIAL_SAMPLES=1 writes the images to docs/audit/2026-11-29-app-audit/samples/social/.
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, isSuccess, shot, gigMenu } from './app-page.mjs';
import { journeys, flyerFill, flyerShare } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const OUT = process.env.OOT_WRITE_SOCIAL_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'social') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-social-'));

function friday() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  d.setDate(d.getDate() + 7);
  return { months: 1, day: d.getDate() };
}
async function bandId(name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', name).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}
async function dl(page, selector, name) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  const p = path.join(OUT, name || d.suggestedFilename()); await d.saveAs(p); return { p, name: d.suggestedFilename() };
}
function jpgSize(file) { const b = fs.readFileSync(file); for (let i = 2; i < b.length;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m === 0xc0 || m === 0xc2) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) }; i += 2 + b.readUInt16BE(i + 2); } return null; }
const log = (page) => page.innerText('#oot-social .soc-log');
async function changeGig(page, F, field, value) {
  await J.openGig(page, F);
  await gigMenu(page, 'Send a gig change');
  await page.fill(`#oot-gc .gc-f[data-k="${field}"]`, value);
  await page.locator(`#oot-gc .gc-f[data-k="${field}"]`).blur();
  await page.click('#oot-gc .gc-save');
  await page.waitForSelector('#oot-gc', { state: 'detached' });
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

test('SS1 share to social: feed and story images with a caption, truthful statuses, marked as posted; a show-time change and a cancellation prepare replacements', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  const avery = await J.phone('SS1-avery');
  await J.startBand(avery, 'Avery Alpha', 'avery@alpha.example.test', 'ALPHA Crew');
  await J.addGig(avery.page, { months: F.months, day: F.day, name: 'Harbor Night', venue: 'Harbor Lights Supper Club', street: '200 Pier Road', city: 'Port Fiction', loadin: '5:30', settime: '8' });
  const A = await bandId('ALPHA Crew');
  await J.openGig(avery.page, F);
  await avery.page.click('#r366-gig-flyer');
  await avery.page.waitForSelector('#oot-flyer .fly-canvas');
  await flyerFill(avery.page, 'message', 'Doors at 6');
  await avery.page.click('#oot-flyer .fly-save');
  await waitForToast(avery.page, (t) => t.text === 'Flyer saved');
  await flyerShare(avery.page); await avery.page.click('#oot-flyer-share .fly-social');
  await avery.page.waitForSelector('#oot-social .soc-canvas');
  const cap1 = await avery.page.inputValue('#oot-social .soc-caption');
  assert.match(cap1, /^ALPHA Crew — Harbor Lights Supper Club\nFriday, .*· 8:00 PM\n200 Pier Road, Port Fiction\nDoors at 6$/);
  await avery.page.click('#oot-social .soc-copy');
  await avery.page.waitForFunction(() => /Caption copied/.test(document.querySelector('#oot-social .soc-log').innerText), null, { timeout: 5000 });
  assert.equal(await avery.page.evaluate(() => navigator.clipboard.readText()), cap1);
  const feed = await dl(avery.page, '#oot-social .soc-dl', 'social-feed-v1.jpg');
  assert.match(feed.name, /^ALPHA-Crew-Harbor-Lights-Supper-Club-.*-v1-feed\.jpg$/);
  assert.deepEqual(jpgSize(feed.p), { w: 1080, h: 1350 });
  // Either the phone's share sheet is offered, or the fallback says what to do. Never "Published".
  const shareOffered = await avery.page.locator('#oot-social .soc-share').count();
  if (!shareOffered) assert.match(await avery.page.innerText('#oot-social .soc-fallback'), /Download it, open Instagram or Facebook, choose the image from your photos, and paste the caption\./);
  await avery.page.selectOption('#oot-social .soc-platform', 'Instagram');
  await avery.page.click('#oot-social .soc-mark');
  await avery.page.waitForFunction(() => /Marked as posted by Avery Alpha on Instagram \(version 1\)/.test(document.querySelector('#oot-social .soc-log').innerText), null, { timeout: 10000 });
  const statuses = await log(avery.page);
  assert.ok(!/Published|Posted to Instagram/i.test(statuses.replace(/Marked as posted/g, '')), 'no claim the app published anything: ' + statuses);
  await shot(avery.page, 'ss1-share-sheet');
  await avery.page.click('#oot-social .soc-close');
  await avery.page.click('#oot-flyer .fly-close');
  let flyer = Object.values(await listDocs(testEnv, `bands/${A}/flyers`))[0];
  assert.deepEqual(flyer.posts.map((p) => [p.version, p.platform, p.byName]), [[1, 'Instagram', 'Avery Alpha']]);

  // Show time 8:00 → 8:30: the flyer says why it needs review and that version 1 is out there.
  await changeGig(avery.page, F, 'settime', '8:30');
  await avery.page.click('#oot-gc-box .gc-flyer-open');
  await avery.page.waitForSelector('#oot-flyer .fly-review');
  const review = await avery.page.innerText('#oot-flyer .fly-review');
  assert.match(review, /Show time: 8:00 PM → 8:30 PM/);
  assert.match(review, /Version 1 was marked as posted on Instagram\. A shared image won't update itself — post the revised one\./);
  await avery.page.click('#oot-flyer .fly-revise');
  await avery.page.click('#oot-flyer .fly-save');
  await waitForToast(avery.page, (t) => /^Revised flyer saved — version 2 \(version 1 is kept\)/.test(t.text));
  await flyerShare(avery.page); await avery.page.click('#oot-flyer-share .fly-social');
  await avery.page.waitForSelector('#oot-social .soc-canvas');
  assert.match(await avery.page.innerText('#oot-social .soc-posted'), /Last marked as posted: version 1 on Instagram by Avery Alpha .* post this one as a replacement\./);
  assert.match(await avery.page.inputValue('#oot-social .soc-caption'), /^UPDATED: Show time changed from 8:00 PM to 8:30 PM\.\nALPHA Crew — Harbor Lights Supper Club\n.*· 8:30 PM/);
  await avery.page.click('#oot-social .soc-fmt[data-v="story"]');
  await avery.page.waitForTimeout(500);
  const story = await dl(avery.page, '#oot-social .soc-dl', 'social-story-v2-updated.jpg');
  assert.deepEqual(jpgSize(story.p), { w: 1080, h: 1920 });
  await avery.page.click('#oot-social .soc-close'); await avery.page.click('#oot-flyer .fly-close');

  // Canceled: a replacement graphic and caption.
  await J.openGig(avery.page, F);
  await gigMenu(avery.page, 'Cancel gig');
  await avery.page.fill('#oot-gc .gc-note', 'Venue closed for repairs');
  await avery.page.click('#oot-gc .gc-save');
  await avery.page.waitForSelector('#oot-gc', { state: 'detached' });
  await avery.page.waitForSelector('#oot-gc-box .gc-flyer', { timeout: 15000 });
  assert.match(await avery.page.innerText('#oot-gc-box .gc-flyer'), /The gig was canceled/);
  await avery.page.click('#oot-gc-box .gc-flyer-open');
  await avery.page.waitForSelector('#oot-flyer .fly-revise');
  await avery.page.click('#oot-flyer .fly-revise');
  await avery.page.click('#oot-flyer .fly-save');
  await waitForToast(avery.page, (t) => /^Revised flyer saved — version 3 \(version 2 is kept\)/.test(t.text));
  await flyerShare(avery.page); await avery.page.click('#oot-flyer-share .fly-social');
  await avery.page.waitForSelector('#oot-social .soc-canvas');
  assert.match(await avery.page.inputValue('#oot-social .soc-caption'), /^CANCELED: ALPHA Crew · Harbor Lights Supper Club · Friday, .* — Venue closed for repairs\. Sorry, and thank you!$/);
  await avery.page.waitForTimeout(500);
  await dl(avery.page, '#oot-social .soc-dl', 'social-feed-v3-canceled.jpg');
  flyer = (await listDocs(testEnv, `bands/${A}/flyers`));
  assert.deepEqual(Object.keys(flyer).sort().map((k) => k.replace(/^gig-[^_]+/, 'gig')), ['gig', 'gig__v1', 'gig__v2'], 'every approved version kept');
  await avery.ctx.close();
});

test('NP1 a musician mutes routine chat and goes on stage in one band: chatter stays quiet, a gig change is still recorded; Test my alerts says what this phone does; settings are hers alone', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  const avery = await J.phone('NP1-avery');
  await J.startBand(avery, 'Avery Alpha', 'avery@alpha.example.test', 'ALPHA Crew');
  const dana = await J.phone('NP1-dana');
  await J.join(dana, await J.inviteLink(avery.page), 'Dana Both', 'dana@example.test', 'ALPHA Crew');
  await J.addGig(avery.page, { months: F.months, day: F.day, name: 'Harbor Night', venue: 'Harbor Lights Supper Club', loadin: '5:30', settime: '8' });
  const A = await bandId('ALPHA Crew');
  // Dana: Home ⋮ → My notifications → Band chat: Mute; On stage for 3 hours.
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await dana.page.click('#home-menu-btn');
  await dana.page.locator('button', { hasText: 'My notifications' }).click();
  await dana.page.waitForSelector('#oot-prefs .np-row');
  assert.match(await dana.page.innerText('#oot-prefs'), /Notifications · ALPHA Crew\s+Just for you, in ALPHA Crew\. Your other bands keep their own settings\./);
  await dana.page.locator('#oot-prefs .np-row[data-cat="chatter"] .np-opt[data-v="mute"]').click();
  await dana.page.click('#oot-prefs .np-stage-on');
  await waitForToast(dana.page, (t) => t.text === 'On stage: routine alerts are silent for 3 hours');
  await dana.page.waitForSelector('#oot-prefs .np-stage-off');
  await dana.page.click('#oot-prefs .np-test');
  const testOut = await dana.page.innerText('#oot-prefs .np-test-out');
  assert.match(testOut, /in-app alerts only — a closed app gets nothing and no sound plays/);
  assert.match(testOut, /Schedule change: would pop up/);
  assert.match(testOut, /Band chat: kept quietly in Chat/);
  await shot(dana.page, 'np1-settings');
  // On stage saved everything chosen so far (Mute too), so Save is dimmed: nothing is left to save (SAVE-WHEN-CHANGED).
  assert.ok(await dana.page.locator('#oot-prefs .np-save').isDisabled(), 'Save dimmed after On stage saved the choices');
  await dana.page.click('#oot-prefs .np-close');
  await dana.page.waitForSelector('#oot-prefs', { state: 'detached' });
  const danaId = Object.entries(await listDocs(testEnv, `bands/${A}/members`)).find(([, m]) => m.name === 'Dana Both')[0];
  const saved = (await listDocs(testEnv, `bands/${A}/members/${danaId}/settings`)).notifications;
  assert.equal(saved.chatter, 'mute'); assert.ok(saved.onStageUntil > Date.now());

  // Avery chats: no banner for Dana (muted, on stage), but the message is in Chat.
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  const bannersBefore = await dana.page.evaluate(() => (window.__banners || []).length);
  await dana.page.evaluate(() => { window.__banners = []; const el = document.getElementById('app-banner'); new MutationObserver(() => { if (getComputedStyle(el).display !== 'none' && el.innerText.trim()) window.__banners.push(el.innerText); }).observe(el, { attributes: true, childList: true, subtree: true }); });
  await J.openBandChat(avery.page);
  await avery.page.fill('#cin', 'routine: who is bringing the extension cords?');
  await avery.page.click('#send-btn');
  await dana.page.waitForTimeout(2500);
  assert.deepEqual(await dana.page.evaluate(() => window.__banners.filter((b) => /extension cords/.test(b))), [], 'muted chat does not interrupt');
  // A gig change is still recorded (and shown) on stage.
  await J.closeOverlays(avery.page);
  await changeGig(avery.page, F, 'loadin', '5:00');
  await dana.page.waitForFunction(() => /Load-in changed: 5:30 PM → 5:00 PM/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 15000 });
  await J.openBandChat(dana.page);
  await dana.page.waitForFunction(() => /extension cords/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  // Off stage and chat back on: the next message interrupts again.
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await dana.page.click('#home-menu-btn');
  await dana.page.locator('button', { hasText: 'My notifications' }).click();
  await dana.page.click('#oot-prefs .np-stage-off');
  await dana.page.waitForSelector('#oot-prefs .np-stage-on');
  await dana.page.locator('#oot-prefs .np-row[data-cat="chatter"] .np-opt[data-v="alert"]').click();
  await dana.page.click('#oot-prefs .np-save');
  await waitForToast(dana.page, (t) => t.text === 'Notification settings saved for ALPHA Crew' && t.at > Date.now() - 5000);
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await J.closeOverlays(avery.page);
  await J.openBandChat(avery.page);
  await avery.page.fill('#cin', 'soundcheck moved up, see the gig');
  await avery.page.click('#send-btn');
  await dana.page.waitForFunction(() => window.__banners.some((b) => /soundcheck moved up/.test(b)), null, { timeout: 15000 });
  // NOTIF-QUIETLY: Quietly keeps a message in Chat with no pop-up, as the words say (it used to pop up like Alert me).
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await dana.page.click('#home-menu-btn');
  await dana.page.locator('button', { hasText: 'My notifications' }).click();
  // CHAT-QUIETLY-MUTE: Band chat offers Alert me and Mute. Shortcut a customer can't take: Dana's earlier Quietly is written
  // straight to her own settings, because the sheet no longer offers it. It shows as Mute, and still keeps chat from popping up.
  assert.deepEqual(await dana.page.locator('#oot-prefs .np-row[data-cat="chatter"] .np-opt').allInnerTexts(), ['Alert me', 'Mute']);
  await dana.page.click('#oot-prefs .np-close');
  await dana.page.evaluate(() => _ootPrefsRef().update({ chatter: 'quiet' }).then(() => { _ootPrefs = { bandId: '', v: null }; }));
  await dana.page.click('#home-menu-btn');
  await dana.page.locator('button', { hasText: 'My notifications' }).click();
  assert.equal(await dana.page.locator('#oot-prefs .np-row[data-cat="chatter"] .np-opt[aria-pressed="true"]').innerText(), 'Mute', 'an earlier Quietly shows as Mute');
  await dana.page.locator('#oot-prefs .np-row[data-cat="direct"] .np-opt[data-v="quiet"]').click();
  await dana.page.click('#oot-prefs .np-test');
  const quietOut = await dana.page.innerText('#oot-prefs .np-test-out');
  assert.match(quietOut, /Direct message: kept quietly in Chat/); assert.match(quietOut, /Band chat: kept quietly in Chat/);
  assert.match(quietOut, /Schedule change: would pop up/);
  await dana.page.click('#oot-prefs .np-save');
  await dana.page.waitForSelector('#oot-prefs', { state: 'detached' });
  await avery.page.fill('#cin', 'spare strings are in the van');
  await avery.page.click('#send-btn');
  await dana.page.waitForTimeout(2500);
  assert.deepEqual(await dana.page.evaluate(() => window.__banners.filter((b) => /spare strings/.test(b))), [], 'Quietly does not pop up');
  // The same for a real direct message: no pop-up, and it's in Dana's own conversation with Avery.
  await J.closeOverlays(avery.page);
  await J.openDm(avery.page, 'Dana Both');
  await avery.page.fill('#cin', 'just you: the van key is with me');
  await avery.page.click('#send-btn');
  await dana.page.waitForTimeout(2500);
  assert.deepEqual(await dana.page.evaluate(() => window.__banners.filter((b) => /van key/.test(b))), [], 'Quietly does not pop up a direct message');
  await J.openBandChat(dana.page);
  await dana.page.waitForFunction(() => /spare strings/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  await J.closeOverlays(dana.page);
  await J.openDm(dana.page, 'Avery Alpha');
  await dana.page.waitForFunction(() => /van key/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  for (const s of [avery, dana]) await s.ctx.close();
});
