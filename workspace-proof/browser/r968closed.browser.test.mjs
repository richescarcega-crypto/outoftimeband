// CLOSE1 — what the band sees in the original app (r968) at the moment Rich deploys the closed rules
// (production/firestore.r968-closed.rules): a phone that already has the app open, and a phone that opens it again.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//  - SEEDED: the fictional r968 band (buildRepresentativeSnapshot) is written straight into the emulator's root
//    collections, standing in for production's records.
//  - The rules change is loaded into the emulator directly (on the day, Rich deploys the file from his PC).
//  - PROBES (read-only): page.evaluate reads which r968 screen is up; the admin path counts records.
// demo-* emulator project only; nothing touches production.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, startWatchedPage } from './app-page.mjs';
import { openDb, exportRootCollections } from '../migration/store.mjs';
import { buildRepresentativeSnapshot, loadSource } from '../migration/migrate-r968.mjs';
import { standInImagesDir } from '../migration/band-images.mjs';
// PHOTOS-PRIVATE: the band's pictures are fictional stand-ins (same names and sizes); the real ones are not in the
// repository (on the bandleader's PC they are in ~/oot-private/band-images, which a test machine doesn't have).
process.env.OOT_BAND_IMAGES_DIR = standInImagesDir();
import { FAMILIAR } from '../migration/representative-r968.mjs';
import { buildRules, R968_LIVE_COLLECTIONS } from '../../production/build-rules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = '/outoftimeband';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
// Screenshots stay outside the repository: the original page shows the real band's names and portraits.
const OUT = process.env.OOT_CLOSE_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-r968-closed-'));
const git = (spec) => execFileSync('git', ['show', spec], { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const R968 = { html: git('41a64c9:index.html'), files: { '/js/calendar-date-helpers.js': git('41a64c9:js/calendar-date-helpers.js'), '/oot_home_band_image.js': git('41a64c9:oot_home_band_image.js') }, cacheControl: 'max-age=600' };
let server, browser, testEnv; const phones = [];
const note = (k, v) => console.log('# ' + k + ': ' + JSON.stringify(v));
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo projects only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port, basePath: BASE, sourceHtml: R968.html, cacheControl: R968.cacheControl });
  server.useBuild(R968);
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin + BASE, accountsBuild: true });   // no pre-set name: each phone taps its own
});
after(async () => {
  for (const s of phones) await s.ctx.close().catch(() => {});
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
  await loadRules(composeBrowserRules()).catch(() => {});
});

const APP = () => server.origin + BASE + '/';
async function phone(label) { const s = await startWatchedPage(label, [], server.origin + BASE, CTX); phones.push(s); return s; }
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png') });

test('CLOSE1 closing the original app\'s database: an open phone keeps only what is already on screen and can\'t save; reopening shows no band data; every record is kept', async () => {
  const snap = await buildRepresentativeSnapshot(new Date());
  const admin = openDb(PROJECT_ID);
  await loadSource(admin, snap);   // SEEDED

  // Amy uses the original app as today: taps her name, sees the band.
  const amy = (await phone('amy')).page;
  await amy.goto(APP());
  await amy.waitForSelector('#name-picker-list button', { state: 'visible', timeout: 20000 });
  const names = await amy.locator('#name-picker-list button').count();
  assert.ok(names > 1, 'the name picker lists the band');
  await amy.locator('#name-picker-list button', { hasText: 'Amy' }).first().click();
  await amy.waitForSelector('#tb-home', { state: 'visible' });
  await amy.waitForTimeout(2000);
  await shot(amy, 'close-1-before-home');
  const homeBefore = flat(await amy.innerText('body'));

  // Rich deploys the closed rules. The count is taken the moment they're in: opening r968 itself saves notiflog records
  // (its push-log writes land whenever the push call answers), so a count taken just before the deploy could miss one
  // that lands in between. From here on the rules refuse every write, so any later change is a real leak.
  await loadRules(buildRules('closed'));
  const before = await exportRootCollections(admin, R968_LIVE_COLLECTIONS);
  await amy.waitForTimeout(4000);
  await shot(amy, 'close-2-open-phone-after');
  const homeAfter = flat(await amy.innerText('body'));
  note('the open phone, a few seconds after closing: same screen text as before', homeAfter === homeBefore);

  // Amy tries to send a chat message from the phone that was already open.
  const chatTab = amy.locator('#tb-chat');
  let chatTried = false;
  if (await chatTab.count()) {
    await chatTab.click(); await amy.waitForTimeout(1000);
    const box = amy.locator('#chat-input, textarea:visible').first();
    if (await box.count()) {
      await box.fill('Can anyone see this?');
      const send = amy.locator('#chat-send, button:visible', { hasText: /send/i }).first();
      if (await send.count()) { await send.click().catch(() => {}); chatTried = true; }
      else { await box.press('Enter').catch(() => {}); chatTried = true; }
      await amy.waitForTimeout(2500);
      await shot(amy, 'close-3-open-phone-chat-send');
    }
  }
  note('chat send attempted on the open phone', chatTried);

  // Amy (and anyone) opens the app again.
  await amy.reload(); await amy.waitForTimeout(5000);
  await shot(amy, 'close-4-reopened');
  const reopened = flat(await amy.innerText('body'));
  note('reopened: name picker buttons', await amy.locator('#name-picker-list button').count());
  note('reopened: screen text (first 300 chars)', reopened.slice(0, 300));
  assert.doesNotMatch(reopened, new RegExp(FAMILIAR.venue), 'the familiar gig is not shown after reopening');
  // Every tab, after reopening: no gig, setlist, song, chat or pay record from the band.
  const recordMarks = [FAMILIAR.venue, FAMILIAR.title, FAMILIAR.setlist, ...Object.values(snap.collections.messages || {}).slice(0, 5).map((m) => String(m.txt || m.text || '')).filter((t) => t.length > 6)];
  for (const tab of ['Calendar', 'Songs', 'Setlists', 'Chat', 'Mates', 'Pay']) {
    await amy.locator('button:visible, [onclick]:visible', { hasText: new RegExp('^\\W*' + tab + '$') }).last().click().catch(() => {});
    await amy.waitForTimeout(1200);
    await shot(amy, 'close-4-reopened-' + tab.toLowerCase());
    const t = flat(await amy.innerText('body'));
    for (const mark of recordMarks) assert.ok(!t.includes(mark), tab + ' shows a band record: ' + mark.slice(0, 20));
  }

  // A musician on a fresh phone (never opened before).
  const zach = (await phone('zach')).page;
  await zach.goto(APP()); await zach.waitForTimeout(5000);
  await shot(zach, 'close-5-new-phone');
  note('new phone: name picker buttons', await zach.locator('#name-picker-list button').count());
  note('new phone: screen text (first 300 chars)', flat(await zach.innerText('body')).slice(0, 300));
  assert.doesNotMatch(flat(await zach.innerText('body')), new RegExp(FAMILIAR.venue));

  // Every record is kept, and nothing Amy tried after closing was saved.
  const after = await exportRootCollections(admin, R968_LIVE_COLLECTIONS);
  for (const c of R968_LIVE_COLLECTIONS) assert.equal(Object.keys(after[c] || {}).length, Object.keys(before[c] || {}).length, 'records kept: ' + c);
  assert.ok(!Object.values(after.messages || {}).some((m) => /Can anyone see this/.test(JSON.stringify(m))), 'the message sent after closing was not saved');
});
