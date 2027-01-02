// Browser story MIG: an established band moves from original r968 into a private band and keeps using its history.
//
// Source: REPRESENTATIVE r968-format records (workspace-proof/migration/representative-r968.mjs) — no authorized
// production snapshot exists here. They sit in the root collections of a separate emulator project
// (`demo-oot-r968`, standing in for production r968) and are read there by the ORIGINAL r968 app (git 41a64c9).
// Destination: the band app on `demo-oot-workspace`. The copy runs with workspace-proof/migration (emulator-only).
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//  - the r968 records are written straight into the stand-in r968 emulator (they are what production would hold);
//  - r968's "tap your name" is set in storage (oot_me / oot_me_id) instead of tapped;
//  - the identity map (r968 member number → account) is read from the band's memberships with rules disabled —
//    in the real switch Rich confirms it (MIGRATION-R968.md, "Linking musicians to accounts");
//  - the copy itself is a tool run by the operator, not a screen in the app;
//  - test inspection reads documents with rules disabled; `?accounts=1` and the emulator test build.
// Everything a musician does here (create the band, invite, join, open gigs, setlists, songs, flyers, chat, pay,
// move a gig, revise a flyer) is done through the app's screens.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs, readDoc, LEGACY_COLLECTIONS } from './emulator-helpers.mjs';
import { configureHarness, startWatchedPage, waitForToast, pageErrors } from './app-page.mjs';
import { journeys, editFromCard, openProposalsMenu, editorReady } from './journeys.mjs';
import { openDb, exportTree, restoreTree, diffTrees, diffTreesIgnoringAppUse, toPlain } from '../migration/store.mjs';
import { buildRepresentativeSnapshot, loadSource, migrate, OOT_TAGLINE } from '../migration/migrate-r968.mjs';
import { encodeR968Images, r968HomePreset, r968HomeCrop } from '../migration/images-r968.mjs';
import { standInImagesDir } from '../migration/band-images.mjs';
// PHOTOS-PRIVATE: the band's pictures are fictional stand-ins (same names and sizes); the real ones are not in the repository.
process.env.OOT_BAND_IMAGES_DIR = standInImagesDir();
import { R968_MEMBERS, FAMILIAR } from '../migration/representative-r968.mjs';
import { rehearse } from '../migration/rehearse-offline.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SOURCE = 'demo-oot-r968';
const BAND = 'Out of Time';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_MIGRATION_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'migration') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-migration-'));
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-mig-work-'));
let testEnv, server, r968Server, browser;
const J = journeys(() => server);
const S = { done: {} };   // shared across the story's steps; done: which steps finished
// Rich's answer (stand-in): today's six have been the band for a year; earlier payouts' splits aren't on record.
const ROSTER_SINCE = (() => { const d = new Date(); d.setDate(d.getDate() - 365); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();

before(async () => {
  if (!PROJECT_ID.startsWith('demo-') || !SOURCE.startsWith('demo-')) throw new Error('demo projects only');
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('run under firebase emulators:exec');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  const r968Html = execFileSync('git', ['show', '41a64c9:index.html'], { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  r968Server = await startTestAppServer({ projectId: SOURCE, firestorePort: FIRESTORE.port, authPort: AUTH.port, sourceHtml: r968Html });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (r968Server) await r968Server.close();
  if (testEnv) await testEnv.cleanup();
});

const shot = async (page, name, el) => {
  await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
  await page.waitForTimeout(400);
  if (el) await page.locator(el).first().screenshot({ path: path.join(OUT, name + '.png') }); else await page.screenshot({ path: path.join(OUT, name + '.png') });
};
async function phone(label, origin, init) {
  const s = await startWatchedPage(label, [], origin || server.origin, Object.assign({ permissions: ['clipboard-read', 'clipboard-write'] }, CTX));
  if (init) await s.page.addInitScript(init);
  return s;
}
/** The original r968 app on the stand-in production data, as a member who tapped their name. */
async function r968Phone(label, name, id) {
  const s = await phone(label, r968Server.origin);
  await s.ctx.addInitScript(([n, i]) => { try { localStorage.setItem('oot_me', n); localStorage.setItem('oot_me_id', String(i)); } catch (e) {} }, [name, id]);
  return s;
}
async function loadSourceRules() {
  const list = LEGACY_COLLECTIONS.map((c) => `'${c}'`).join(', ');
  const rules = `rules_version = '2';\nservice cloud.firestore { match /databases/{database}/documents {\n  // TEST ONLY — stands in for r968's open production rules.\n  match /{c}/{d} { allow read, write: if c in [${list}]; }\n} }`;
  const res = await fetch(`http://${FIRESTORE.host}:${FIRESTORE.port}/emulator/v1/projects/${SOURCE}:securityRules`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: rules }] } }) });
  if (!res.ok) throw new Error('source rules: ' + res.status);
  await fetch(`http://${FIRESTORE.host}:${FIRESTORE.port}/emulator/v1/projects/${SOURCE}/databases/(default)/documents`, { method: 'DELETE' });
}
const monthsFromNow = (dateKey) => { const d = new Date(), t = new Date(dateKey + 'T12:00:00'); return (t.getFullYear() - d.getFullYear()) * 12 + t.getMonth() - d.getMonth(); };
const dayOf = (dateKey) => Number(dateKey.slice(8, 10));
async function openDay(page, dateKey) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, monthsFromNow(dateKey));
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + dayOf(dateKey) + '$') }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
}
/** Run the copy tool as its own process (so it can be killed mid-copy like a dropped laptop). */
function runTool(args, { killAfterLine } = {}) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [path.join(REPO_ROOT, 'workspace-proof', 'migration', 'migrate-r968.mjs'), ...args], { env: process.env });
    let out = '', err = '', killed = false;
    p.stdout.on('data', (b) => { out += b; if (killAfterLine && !killed && killAfterLine.test(out)) { killed = true; p.kill('SIGKILL'); } });
    p.stderr.on('data', (b) => { err += b; });
    p.on('close', (code, signal) => resolve({ code, signal, out, err, killed }));
  });
}
async function countBand(B) {
  const t = await exportTree(openDb(PROJECT_ID), 'bands/' + B);
  const c = {};
  for (const p of Object.keys(t)) { const parts = p.split('/'); const col = parts.length > 4 ? parts[2] + '/' + parts[parts.length - 2] : parts[2]; if (parts.length > 2) c[col] = (c[col] || 0) + 1; }
  return { tree: t, counts: c };
}

/** The MIG tests share one band and build on each other. When an earlier one stops part-way, say so plainly here
 *  instead of failing later on missing state that looks like a data bug (Dec 8: MIG3 stopped early and MIG5/MIG5b
 *  reported a lost gig move and a wrong phone number, which were never app defects). Still a failure, never a skip. */
function needs(prev, what) {
  const step = prev === 'snapshot2' ? 'MIG5\'s second r968 export' : prev;
  assert.ok(S.done[prev], step + ' did not finish, and this test builds on it (' + what + '). Fix that first; this failure follows from it.');
}

test('MIG1 the r968 side: representative records in the original app — the familiar gig, its setlist, chat and pay; Home framing measured', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  await loadSourceRules();
  const snap = await buildRepresentativeSnapshot(new Date());
  fs.writeFileSync(path.join(WORK, 'snapshot.json'), JSON.stringify(snap));
  S.snap = snap; S.ids = snap.meta.ids;
  assert.ok(snap.collections.gigdetails[S.ids.G1].flyerData.startsWith('data:image/jpeg'), 'the familiar gig has a saved r968 flyer');
  const n = await loadSource(openDb(SOURCE), snap);   // SHORTCUT: stands in for what production r968 holds
  assert.ok(n > 60);

  const r = await r968Phone('MIG1-r968-rich', 'Rich Escarcega', 3);
  await r.page.goto(r968Server.origin + '/');
  await r.page.waitForSelector('#tb-home', { state: 'visible' });
  await r.page.waitForTimeout(3000);
  // r968's Home frame and photo (for the band's Home photo framing).
  S.r968Home = await r.page.evaluate(() => {
    const row = document.querySelector('#home-social-row'), bg = row && row.querySelector('.home-band-backdrop');
    const a = row.getBoundingClientRect(), b = bg.getBoundingClientRect();
    return { frame: { x: a.left, y: a.top, w: a.width, h: a.height }, img: { x: b.left, y: b.top, w: b.width, h: b.height }, src: bg.getAttribute('src'), nw: bg.naturalWidth, nh: bg.naturalHeight };
  });
  assert.match(S.r968Home.src, /band_image_09/);
  await shot(r.page, 'r968-home');
  await shot(r.page, 'r968-home-photo', '#home-social-row');
  assert.match(await r.page.innerText('body'), /You: Rich Escarcega/);
  // The familiar gig: Calendar day card, then its details.
  await openDay(r.page, S.snap.collections.events[S.ids.G1].date);
  await shot(r.page, 'r968-a-familiar-gig-daycard');
  S.r968Card = (await r.page.innerText('#cal-drawer .cal-event-detail-card')).replace(/\s+/g, ' ');
  // Pay: the Harbor Days payout as r968 shows it to Rich.
  await J.openTab(r.page, 'pay', '#pl');
  S.r968Pay = await r.page.evaluate(() => ({ total: document.getElementById('bt').textContent, mine: document.getElementById('mc2').textContent, rows: [...document.querySelectorAll('#pl .pay-log-row')].map((x) => x.innerText.replace(/\s+/g, ' ')) }));
  await shot(r.page, 'r968-b-pay');
  // The familiar setlist and the band chat, for the side-by-side.
  await J.openTab(r.page, 'sets', '#setlists-menu-btn');
  const rsl = r.page.locator('#sll .slc', { hasText: FAMILIAR.setlist }).first();
  if (!(await rsl.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await rsl.click();
  await r.page.waitForSelector('.setlist-expanded-panel');
  await shot(r.page, 'r968-c-familiar-setlist');
  await J.openBandChat(r.page);
  await r.page.waitForFunction(() => /Best crowd of the summer/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  await shot(r.page, 'r968-d-chat');
  await r.ctx.close();
});

test('MIG2 the copy: Rich makes the band and invites Amy in the app; the copy is killed mid-run and rerun — every gig, song, message and payout once, links intact; a third run changes nothing', async () => {
  const rich = await phone('MIG2-rich');
  await J.startBand(rich, 'Rich Escarcega', 'rich@example.test', BAND);
  const link = await J.inviteLink(rich.page);
  const amy = await phone('MIG2-amy');
  await J.join(amy, link, 'Amy Eisenberg Ritz', 'amy@example.test', BAND);
  await amy.ctx.close();
  S.rich = rich;
  const B = S.band = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const ms = await listDocs(testEnv, `bands/${B}/memberships`);
  // SHORTCUT: the identity map Rich would confirm (r968 number → account), read from the memberships.
  const uidOf = (name) => Object.values(ms).find((m) => m.displayName === name).uid;
  S.uid = { rich: uidOf('Rich Escarcega'), amy: uidOf('Amy Eisenberg Ritz') };
  fs.writeFileSync(path.join(WORK, 'identity.json'), JSON.stringify({ 3: S.uid.rich, 2: S.uid.amy }));
  // The isolated destination's starting state.
  S.baseline = await exportTree(openDb(PROJECT_ID), 'bands/' + B);
  fs.writeFileSync(path.join(WORK, 'baseline.json'), JSON.stringify(S.baseline));

  // r968's pictures, framed as r968 frames its Home photo on this phone.
  // The part of the photo r968 shows: its Home frame over the photo, measured on r968's screen.
  const f = S.r968Home.frame, im = S.r968Home.img;
  const x0 = Math.max(0, (f.x - im.x) / im.w), y0 = Math.max(0, (f.y - im.y) / im.h), x1 = Math.min(1, (f.x + f.w - im.x) / im.w), y1 = Math.min(1, (f.y + f.h - im.y) / im.h);
  S.r968Crop = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  // The band's Home panel on the same phone is a different shape (taller): keep r968's left-to-right framing
  // exactly and show more above and below, centred on what r968 shows.
  const nf = await rich.page.evaluate(() => { const r = document.getElementById('home-social-row').getBoundingClientRect(); return { w: r.width, h: r.height }; });
  const aspect = nf.w / nf.h, iw = S.r968Home.nw, ih = S.r968Home.nh;
  let w = x1 - x0, h = w * iw / (aspect * ih), x = x0;
  if (h > 1) { h = 1; const w2 = aspect * ih / iw; x = Math.max(0, Math.min(1 - w2, x0 + (w - w2) / 2)); w = w2; }
  const y = Math.max(0, Math.min(1 - h, (y0 + y1) / 2 - h / 2));
  const homeCrop = { x, y, w, h, aspect };
  S.newFrame = nf;
  S.homeCrop = homeCrop;
  console.log('# r968 Home', JSON.stringify(S.r968Home), 'crop', JSON.stringify(homeCrop), 'preset formula', JSON.stringify(r968HomeCrop(r968HomePreset(9), f.w, f.h, S.r968Home.nw, S.r968Home.nh)));
  const images = await encodeR968Images({ members: R968_MEMBERS, homeIndex: 9, homeFrame: { w: f.w, h: f.h }, homeCrop, ownerId: 'OWNER', at: 1 });
  fs.writeFileSync(path.join(WORK, 'images.json'), JSON.stringify(images));
  S.images = images;

  const args = ['migrate', '--project', PROJECT_ID, '--band', B, '--snapshot', path.join(WORK, 'snapshot.json'), '--identity', path.join(WORK, 'identity.json'),
    '--manifest', path.join(WORK, 'manifest.json'), '--images', path.join(WORK, 'images.json'), '--batch', '10', '--report', path.join(WORK, 'report.json'), '--roster-since', ROSTER_SINCE];
  // 1. Interrupted: killed (SIGKILL) as soon as its second batch is committed.
  const cut = await runTool(args, { killAfterLine: /committed batch 2 / });
  assert.equal(cut.killed, true, cut.out + cut.err);
  const partial = await countBand(B);
  S.partialCounts = partial.counts;
  // 2. Rerun to the end.
  const full = await runTool(args);
  assert.equal(full.code, 0, full.out + full.err);
  const done = JSON.parse(full.out.trim().split('\n').pop());
  assert.deepEqual(done.conflicts, [], 'nothing the band changed between the two runs');
  const after = await countBand(B);
  S.counts = after.counts;
  const src = S.snap.collections;
  const ids = (col) => Object.keys(after.tree).filter((p) => p.startsWith(`bands/${B}/${col}/`) && p.split('/').length === 4).map((p) => p.split('/')[3]).sort();
  for (const col of ['events', 'setlists', 'library', 'songdetails', 'pay', 'contacts', 'agendas', 'gigdebriefs', 'gigdetails']) assert.deepEqual(ids(col), Object.keys(src[col]).sort(), col + ': each r968 record exactly once, same id');
  const msgIds = Object.keys(after.tree).filter((p) => /\/messages\/[^/]+$/.test(p) && p.startsWith(`bands/${B}/`)).map((p) => p.split('/').pop()).sort();
  assert.deepEqual(msgIds, Object.keys(src.messages).sort(), 'every message once (band chat and direct)');
  assert.equal(ids('flyers').length, 2, 'the familiar gig\'s flyer and an older one on a past gig');
  // Links: the familiar setlist still points at the familiar gig; Amy's DM reply is Amy's.
  const t = after.tree;
  assert.equal(t[`bands/${B}/setlists/${S.ids.S1}`].linkedGigId, S.ids.G1);
  assert.equal(t[`bands/${B}/setlists/${S.ids.S2}`].linkedGigId, S.ids.G2);
  const pair = [S.uid.rich, S.uid.amy].sort().join('__');
  assert.equal(t[`bands/${B}/dms/${pair}/messages/d02`].who, S.uid.amy);
  assert.equal(t[`bands/${B}/messages/m02`].who, 'r968-5', 'Rachel (not joined yet) keeps her message');
  // 3. A third run: same documents, nothing to write differently.
  const before3 = await exportTree(openDb(PROJECT_ID), 'bands/' + B);
  const again = await runTool(args);
  assert.equal(again.code, 0, again.err);
  assert.equal(JSON.parse(again.out.trim().split('\n').pop()).deletes, 0);
  const d3 = diffTrees(before3, await exportTree(openDb(PROJECT_ID), 'bands/' + B));
  assert.ok(d3.same, 'third run changed nothing: ' + JSON.stringify(d3).slice(0, 400));
  fs.writeFileSync(path.join(OUT, 'copy-report.json'), JSON.stringify({ partialAfterKill: S.partialCounts, afterRerun: S.counts, report: JSON.parse(fs.readFileSync(path.join(WORK, 'report.json'), 'utf8')) }, null, 1));
});

/** Mean per-channel difference (0–255) between two screenshots, both shrunk to 48×36 (framing check). `partA`, when
 *  given, compares only that part of A ({ top, bottom, left, right } as fractions of A): the part B shows. */
async function imageDiff(fileA, fileB, partA = { top: 0, bottom: 1, left: 0, right: 1 }) {
  const page = await browser.newPage();
  try {
    const url = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
    return await page.evaluate(async ([a, b, p]) => {
      const load = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = s; });
      const px = (img, q) => { const c = document.createElement('canvas'); c.width = 48; c.height = 36; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
        const W = img.naturalWidth, H = img.naturalHeight; x.drawImage(img, q.left * W, q.top * H, (q.right - q.left) * W, (q.bottom - q.top) * H, 0, 0, 48, 36); return x.getImageData(0, 0, 48, 36).data; };
      const A = px(await load(a), p), B = px(await load(b), { top: 0, bottom: 1, left: 0, right: 1 }); let s = 0, n = 0;
      // The bottom-right corner is left out: both apps draw their Facebook / Instagram buttons there, over the photo,
      // and the new app's are bigger (Dec 15: on a day a Home card makes the panel shorter they filled more of it).
      for (let i = 0; i < A.length; i += 4) { const px_ = (i / 4) % 48, py_ = Math.floor(i / 4 / 48); if (px_ >= 30 && py_ >= 22) continue; for (let k = 0; k < 3; k++) s += Math.abs(A[i + k] - B[i + k]); n += 3; }
      return s / n;
    }, [url(fileA), url(fileB), partA]);
  } finally { await page.close(); }
}

test('MIG3 the band uses what moved (Rich): the familiar gig → its setlist (order, the break) → a song\'s links; the saved r968 flyer, the gig moved, the flyer revised with the original kept; logo, catchphrase, Home photo framing; portraits on Mates and beside a message; a payout against r968', async () => {
  const page = S.rich.page, B = S.band, src = S.snap.collections, G1 = S.ids.G1;
  await page.reload(); await J.homeShows(page, BAND);
  // r968's announcement came across and sits at the top of Home (as in r968), which shortens the photo panel.
  // Rich hides it (×, for him only) before the photo framing is compared like for like.
  await page.waitForSelector('#announce-card .ann-b-card', { timeout: 15000 });
  await page.click('#announce-card .ann-b-x');
  await page.waitForFunction(() => !document.querySelector('#announce-card .ann-b-card'));
  // ANN-TUCK (request 257): the card flies up into 📣 on the band bar; wait until it has landed (0.5 s).
  await page.waitForFunction(() => !document.querySelector('.ann-ghost'));
  // Rich's membership in the new app is minutes old, so Home offers "New here?" along the top of the photo (870be97).
  // He has used the app for years: he taps Not now (✕), as he would, before the framing is compared.
  // (Recorded as NEW-HERE-MIGRATED: a band moved from r968 sees it for 14 days.)
  if (await page.waitForSelector('#oot-newhere .nh-x', { timeout: 5000 }).catch(() => null)) {
    await page.click('#oot-newhere .nh-x');
    await page.waitForSelector('#oot-newhere', { state: 'detached' });
  }
  // Images: r968's logo, catchphrase and Home photo.
  await page.waitForSelector('#oot-band-logo[src^="data:image"]', { timeout: 20000 });
  await page.waitForSelector('#oot-home-photo .oot-home-photo-img[src^="data:image"]', { timeout: 20000 });
  assert.equal((await page.innerText('#oot-home-tagline')).trim(), OOT_TAGLINE, 'the catchphrase');
  await page.waitForFunction(() => {
    const img = document.querySelector('#oot-home-photo .oot-home-photo-img');
    return img && img.complete && img.naturalWidth > 0;
  });
  await shot(page, 'new-home');
  await shot(page, 'new-home-photo', '#home-social-row');
  // Compare the strip of the new panel that shows r968's view of the photo with r968's own panel.
  const c = S.homeCrop, r = S.r968Crop;
  const band = { top: (r.y - c.y) / c.h, bottom: (r.y + r.h - c.y) / c.h, left: (r.x - c.x) / c.w, right: (r.x + r.w - c.x) / c.w };
  // The rendition is rendered with object-fit: cover, not stretched to the
  // panel dimensions. Map the source strip through the actual drawn image.
  const geometry = await page.locator('#oot-home-photo .oot-home-photo-img').evaluate(img => {
    const r = img.getBoundingClientRect();
    const scale = Math.max(r.width / img.naturalWidth, r.height / img.naturalHeight);
    const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
    return { x: r.x + (r.width - w) / 2, y: r.y + (r.height - h) / 2, w, h,
      frame: { x: r.x, y: r.y, w: r.width, h: r.height } };
  });
  const clip = { x: geometry.x + band.left * geometry.w, y: geometry.y + band.top * geometry.h,
    width: (band.right - band.left) * geometry.w, height: (band.bottom - band.top) * geometry.h };
  const frame = geometry.frame;
  // The panel's height depends on what else Home shows. After the copy, r968's pending song suggestions add the
  // "to review" notice above it (65385f5), so the panel can be shorter than r968's own (here 255 px against r968's
  // 263) and object-fit: cover trims the rendition top and bottom. What r968 showed must still fill the panel at
  // r968's scale: its full width, the panel's full height, any trim equal top and bottom (centred as on r968).
  const vis = { x: Math.max(clip.x, frame.x), y: Math.max(clip.y, frame.y) };
  vis.width = Math.min(clip.x + clip.width, frame.x + frame.w) - vis.x;
  vis.height = Math.min(clip.y + clip.height, frame.y + frame.h) - vis.y;
  const why = JSON.stringify({ clip, frame, crop: c });
  assert.ok(vis.width >= clip.width - 2, 'r968\'s full width is shown: ' + why);
  const cutTop = vis.y - clip.y, cutBottom = clip.y + clip.height - (vis.y + vis.height);
  if (cutTop > 2 || cutBottom > 2) {
    assert.ok(vis.height >= frame.h - 2, 'r968\'s view fills the panel\'s height: ' + why);
    assert.ok(Math.abs(cutTop - cutBottom) <= 2, 'trimmed evenly top and bottom (' + cutTop.toFixed(1) + ' / ' + cutBottom.toFixed(1) + ' px): ' + why);
  }
  await page.screenshot({ path: path.join(OUT, 'new-home-photo-r968-strip.png'), clip: vis });
  // The same part of r968's own panel, at the same pixel limit.
  S.photoDiff = await imageDiff(path.join(OUT, 'r968-home-photo.png'), path.join(OUT, 'new-home-photo-r968-strip.png'),
    { top: cutTop / clip.height, bottom: 1 - cutBottom / clip.height, left: (vis.x - clip.x) / clip.width, right: (vis.x + vis.width - clip.x) / clip.width });
  assert.ok(S.photoDiff < 14, 'Home photo framed as on r968 (mean difference ' + S.photoDiff.toFixed(1) + ')');

  // The familiar gig: day card, then Gig details.
  const gigDate = src.events[G1].date;
  await openDay(page, gigDate);
  const card = (await page.innerText('#cal-drawer .cal-event-detail-card')).replace(/\s+/g, ' ');
  assert.match(card, new RegExp(FAMILIAR.title));
  await page.waitForFunction(() => /^(View|Make|Update) flyer$/.test((document.querySelector('#cal-drawer .r633-flyer-pill') || {}).textContent || ''), null, { timeout: 15000 });
  if ((await page.innerText('#cal-drawer .r633-flyer-pill')).trim() !== 'View flyer') {
    const fdoc = await readDoc(testEnv, `bands/${B}/flyers/gig-${G1}`);
    console.log('# DEBUG flyer doc exists', !!fdoc, 'cache', await page.evaluate((g) => JSON.stringify((window._ootFlyerCache || {})[g] === undefined ? 'undef' : (_ootFlyerCache[g] ? Object.keys(_ootFlyerCache[g]) : _ootFlyerCache[g])), String(G1)), 'band', await page.evaluate(() => _ootBandIdNow()), B);
  }
  assert.equal((await page.innerText('#cal-drawer .r633-flyer-pill')).trim(), 'View flyer', 'the r968 flyer is this gig\'s saved flyer');
  await shot(page, 'new-a-familiar-gig-daycard');
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click();
  await page.waitForSelector('#gig-detail-modal.on #r366-gig-flyer');
  const det = (await page.innerText('#gig-detail-modal.on #gd-body')).replace(/\s+/g, ' ');
  for (const t of ['The Lantern Room', '120 Harbor Ave', 'Fairview', '8:00 PM']) assert.ok(det.includes(t), 'Gig details shows ' + t + ': ' + det.slice(0, 300));
  await shot(page, 'new-b-familiar-gig-details');
  // View the poster: exactly r968's saved image, with Share.
  await page.click('#r366-gig-flyer');
  await page.waitForSelector('#oot-flyer[data-view="saved"] .fly-saved-img');
  assert.equal(await page.getAttribute('#oot-flyer .fly-saved-img', 'src'), src.gigdetails[G1].flyerData, 'the r968 poster, unchanged');
  assert.ok(await page.isVisible('#oot-flyer .fly-share'), 'Share offered');
  await shot(page, 'new-c-r968-flyer-saved');
  await page.click('#oot-flyer .fly-close');
  await page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();

  // Its setlist: linked to this gig, songs in r968's order, the typed break now a real break.
  await J.openTab(page, 'sets', '#setlists-menu-btn');
  const sl = page.locator('#sll .slc', { hasText: FAMILIAR.setlist }).first();
  assert.match((await sl.innerText()).replace(/\s+/g, ' '), new RegExp(FAMILIAR.title), 'the setlist card names its gig');
  if (!(await sl.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await sl.click();
  await page.waitForSelector('.setlist-expanded-panel');
  const rows = await page.evaluate(() => Array.from(document.querySelectorAll('.setlist-expanded-panel .setlist-expanded-song, .setlist-expanded-panel .setlist-expanded-break'))
    .map((r) => r.classList.contains('setlist-expanded-break') ? '|' + r.textContent.trim() : r.getAttribute('data-title')));
  const want = src.setlists[S.ids.S1].songs.map((r) => (r.libId ? r.t : '|SET 2'));
  assert.deepEqual(rows, want, 'song order and the break');
  await shot(page, 'new-d-familiar-setlist');
  // A song's links (from the Songs tab): its YouTube and lyrics, as saved in r968.
  await J.openTab(page, 'songs', '#song-search');
  await page.fill('#song-search', 'Neon Highway'); await page.waitForTimeout(600);
  const song = page.locator('#library-list .song-lib-card', { hasText: 'Neon Highway' }).first();
  // YouTube: the card's YouTube button (or its album art). Lyrics: tap the card → its links → Lyrics.
  // The test blocks outside sites, so what counts is the address the app asked for.
  const opened = [];
  const ask = async (click) => {
    let url = '';
    const onReq = (r) => { if (!url && !/127\.0\.0\.1|localhost/.test(r.url()) && /youtube\.com|example\.test|genius/.test(r.url())) url = r.url(); };
    S.rich.ctx.on('request', onReq);
    const [ext] = await Promise.all([S.rich.ctx.waitForEvent('page', { timeout: 5000 }), click()]);
    await page.waitForTimeout(800); S.rich.ctx.off('request', onReq); await ext.close();
    opened.push(url);
  };
  const ytBtn = (await song.locator('.song-youtube-btn').count()) && (await song.locator('.song-youtube-btn').first().isVisible()) ? song.locator('.song-youtube-btn').first() : song.locator('.song-cover-box, .song-badge-box').first();
  await ask(() => ytBtn.click());
  await song.locator('.song-card-title').click();   // the title opens Song details
  await page.waitForSelector('#song-info-modal.on .sd-lyrics');
  await ask(() => page.click('#song-info-modal .sd-lyrics'));
  assert.deepEqual(opened, [src.songdetails['1'].yt, src.songdetails['1'].lyrics], 'the song\'s r968 YouTube and lyrics links open');
  await page.waitForTimeout(1500);   // back from the links: the app reopens the song's links, as it does after YouTube
  if (await page.locator('#song-resources-modal.on').count()) await page.locator('#song-resources-modal.on .song-resources-x').first().click();
  if (await page.locator('#song-info-modal.on').count()) await page.locator('#song-info-modal.on [aria-label="Close song details"]').first().click();   // the song screen came back: its ×

  // Move the gig a week later: the flyer now says Update; revise it, the r968 poster stays as version 1.
  await openDay(page, gigDate);
  await editFromCard(page);
  await page.waitForSelector('#gig-detail-modal.on #gd-date'); await editorReady(page);
  const moved = new Date(gigDate + 'T12:00:00'); moved.setDate(moved.getDate() + 7);
  const movedKey = moved.getFullYear() + '-' + String(moved.getMonth() + 1).padStart(2, '0') + '-' + String(moved.getDate()).padStart(2, '0');
  await page.fill('#gd-date', movedKey);
  await page.click('#gig-detail-modal #r366-gig-save');
  await page.waitForSelector('#oot-edit-review .er-quiet', { timeout: 15000 });
  await page.click('#oot-edit-review .er-quiet');   // no chat notice: the rehearsal sends nothing to anyone
  await page.waitForTimeout(1000);
  await openDay(page, movedKey);
  await page.waitForFunction(() => (document.querySelector('#cal-drawer .r633-flyer-pill') || {}).textContent === 'Update flyer', null, { timeout: 15000 });
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click();
  await page.waitForSelector('#gig-detail-modal.on #r366-gig-flyer');
  await page.click('#r366-gig-flyer');
  // The original artwork stays on screen with what changed; replacing it is an explicit choice.
  await page.waitForSelector('#oot-flyer[data-view="saved"] .fly-orig-changed');
  assert.equal(await page.getAttribute('#oot-flyer .fly-saved-img', 'src'), src.gigdetails[G1].flyerData, 'Update flyer opens the r968 poster, not the editor');
  await shot(page, 'new-e-flyer-needs-update');
  await page.click('#oot-flyer .fly-orig-replace');
  await page.click('#app-confirm-ok');
  await page.waitForSelector('#oot-flyer[data-view="edit"]');
  await page.click('#oot-flyer .fly-save');
  await page.waitForSelector('#oot-flyer[data-view="saved"]', { timeout: 20000 });
  await shot(page, 'new-f-flyer-revised');
  await page.click('#oot-flyer .fly-close');
  const flyers = await listDocs(testEnv, `bands/${B}/flyers`);
  const v1 = Object.entries(flyers).find(([id]) => id === `gig-${G1}__v1`);
  assert.ok(v1, 'the r968 flyer is kept as version 1: ' + Object.keys(flyers));
  assert.equal(v1[1].export, src.gigdetails[G1].flyerData, 'version 1 is the r968 image');
  assert.equal(flyers['gig-' + G1].version, 2);
  assert.notEqual(flyers['gig-' + G1].export, src.gigdetails[G1].flyerData);
  await page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click().catch(() => {});

  // Portraits: Amy (joined) and Rachel (not joined yet) on Mates, and beside Rachel's message in chat.
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.waitForSelector('#ml .mc:has-text("Rachel Cervantes") .band-member-photo-tap img[src^="data:image"]', { timeout: 20000 });
  const rachelSrc = await page.getAttribute('#ml .mc:has-text("Rachel Cervantes") .band-member-photo-tap img', 'src');
  assert.match(await page.innerText('#ml .mc:has-text("Rachel Cervantes")'), /Not joined yet/);
  assert.match(await page.getAttribute('#ml .mc:has-text("Amy Eisenberg Ritz") .band-member-photo-tap img', 'src'), /^data:image/);
  await shot(page, 'new-g-mates');
  await J.openBandChat(page);
  await page.waitForFunction(() => /Best crowd of the summer/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  const rm = page.locator('#cmsgs [id^="msg-"]', { hasText: 'Best crowd of the summer' }).last();
  assert.match(await rm.innerText(), /Rachel/, 'the message is Rachel\'s');
  assert.equal(await rm.locator('img').first().getAttribute('src'), rachelSrc, 'her portrait beside it');
  const order = await page.evaluate(() => Array.from(document.querySelectorAll('#cmsgs [id^="msg-"]')).map((m) => m.innerText));
  const wantOrder = Object.entries(src.messages).filter(([, m]) => m.to === 'band').sort((a, b) => a[1].ts.__ts - b[1].ts.__ts).map(([, m]) => m.txt.slice(0, 18));
  const seen = wantOrder.map((t) => order.findIndex((o) => o.includes(t)));
  assert.ok(seen.every((i, k) => i >= 0 && (k === 0 || i > seen[k - 1])), 'band chat in r968\'s order: ' + JSON.stringify(seen));
  await shot(page, 'new-h-chat');
  // The direct message thread with Amy, not Jim's private one with Zach.
  await J.openDm(page, 'Amy Eisenberg Ritz');
  await page.waitForFunction(() => /spare DI box/.test(document.getElementById('cmsgs').innerText) && /already in the car/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  assert.ok(!(await page.innerText('body')).includes('new amp'), 'Jim and Zach\'s private message is not Rich\'s to read');

  // Pay: the same payout, total and Rich's share as r968 showed him.
  await J.openPayLog(page);
  await page.waitForFunction(() => document.querySelectorAll('#pl .pay-log-row').length >= 2, null, { timeout: 15000 });
  const pay = await page.evaluate(() => ({ total: document.getElementById('bt').textContent, mine: document.getElementById('mc2').textContent, rows: [...document.querySelectorAll('#pl .pay-log-row')].map((x) => x.innerText.replace(/\s+/g, ' ')) }));
  await shot(page, 'new-i-pay');
  // Same amounts as r968 showed Rich (r968 drops trailing zeros: "$812.5"; the app writes cents: "$812.50").
  const cents = (t) => String(t).replace(/\$([\d,]+(?:\.\d+)?)/g, (m, n) => '¢' + Math.round(Number(n.replace(/,/g, '')) * 100));
  S.newPay = pay;
  // Payouts whose split is established: the same net and Rich's cut as r968. The other two show their net and
  // "split not on record" (r968 showed a cut for them, split across today's six, which the records can't support).
  const unknown = /Spring Fling|Benefit Night/;
  // r968 printed the stored date (2026-11-16); the app reads it as a date (Mon, Nov 16; the year only when it isn't this year).
  const r968Rows = S.r968Pay.rows.map((r) => r.replace(/(\d{4})-(\d{2})-(\d{2})/, (m, y, mo, d) => new Date(+y, mo - 1, +d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(+y === new Date().getFullYear() ? {} : { year: 'numeric' }) })));
  const strip = (r) => cents(r.replace(/You: \$[\d.,]+|⚠ split not on record/, ''));
  assert.deepEqual(pay.rows.filter((r) => !unknown.test(r)).map(cents), r968Rows.filter((r) => !unknown.test(r)).map(cents), 'established payouts: same net and cut as r968');
  assert.deepEqual(pay.rows.filter((r) => unknown.test(r)).map(strip), r968Rows.filter((r) => unknown.test(r)).map(strip), 'the others: same net');
  assert.ok(pay.rows.filter((r) => unknown.test(r)).every((r) => /⚠ split not on record/.test(r)), JSON.stringify(pay.rows));
  // PAY-REWORK (Dec 26): the card shows "Band this year" and "Your pay this year"; r968 showed every year. So the band
  // total is r968's nets for this year's payouts (r968 printed "Venue 2026-11-12 $812.5 You: $135.42"), and the
  // year that is not this one (Spring Fling, last year) is still in the Pay log above.
  const yr = String(new Date().getFullYear());
  const thisYear = (r) => (r.match(/\b(\d{4})-\d{2}-\d{2}\b/) || [])[1] === yr;
  const netOf = (r) => Math.round(Number(r.match(/\d{4}-\d{2}-\d{2}\s+\$([\d,]+(?:\.\d+)?)/)[1].replace(/,/g, '')) * 100);
  assert.ok(S.r968Pay.rows.some((r) => !thisYear(r)), 'the stand-in r968 has a payout from another year: ' + JSON.stringify(S.r968Pay.rows));
  assert.equal(cents(pay.total), '¢' + S.r968Pay.rows.filter(thisYear).reduce((t, r) => t + netOf(r), 0), 'the band total this year is r968\'s nets for this year');
  // "Your pay this year": the sum of Rich's established cuts this year, to the cent (r968 shows whole dollars over all payouts).
  const cutSum = S.r968Pay.rows.filter((r) => !unknown.test(r) && thisYear(r)).reduce((t, r) => t + Math.round(Number(r.match(/You: \$([\d.,]+)/)[1].replace(/,/g, '')) * 100), 0);
  assert.equal(cents(pay.mine), '¢' + cutSum, 'Rich\'s share is the sum of his established cuts');
  // Tap Spring Fling: why there is no split.
  await page.locator('#pl .pay-log-row', { hasText: 'Spring Fling' }).click();
  await page.waitForSelector('#oot-pay-split .ps-basis[data-basis="unestablished"]');
  assert.match(await page.innerText('#oot-pay-split'), /isn't on record/);
  await shot(page, 'new-i2-pay-not-on-record');
  await page.click('#oot-pay-split .ps-close');
  const M = require(path.join(REPO_ROOT, 'js', 'oot-money.js'));
  const roster = R968_MEMBERS.map((m) => ({ id: m.id }));
  const harbor = Object.values(src.pay).find((p) => p.venue === 'Harbor Days Festival');
  const po = M.payout([harbor], roster);
  assert.equal(po.netTotal, 81250, 'Harbor Days: $875.00 − $62.50');
  assert.deepEqual(po.entries[0].shares, [13542, 13542, 13542, 13542, 13541, 13541], 'split six ways in r968\'s order; the 4 leftover cents to the first four');
  assert.ok(pay.rows.some((r) => r.includes('Harbor Days Festival') && r.includes('$812.50') && r.includes('You: $135.42')), JSON.stringify(pay.rows));

  // What an existing band reaches for after the move:
  // · the open rehearsal vote, with Rich's and Amy's yes already counted;
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await openProposalsMenu(page);
  const prop = page.locator('#proposals-list .reh-card', { hasText: 'Extra rehearsal' });
  await prop.waitFor({ timeout: 15000 });
  assert.equal(await prop.getAttribute('data-status'), 'open');
  await shot(page, 'new-n-open-proposal');
  assert.equal(await page.locator('#proposals-list .reh-card', { hasText: 'Canceled jam' }).count(), 0, 'a closed r968 proposal stays in the archive');
  await J.closeOverlays(page);
  await page.keyboard.press('Escape').catch(() => {});
  // · a former member's message, under their name;
  await J.openBandChat(page);
  await page.waitForFunction(() => /last show with you all/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  assert.match(await page.locator('#cmsgs [id^="msg-"]', { hasText: 'last show with you all' }).last().innerText(), /Lee/, 'their name, not an id');
  // · an older flyer on a past gig.
  await openDay(page, src.events[S.ids.G3].date);
  await page.waitForFunction(() => /View flyer/.test((document.querySelector('#cal-drawer .r633-flyer-pill') || {}).textContent || ''), null, { timeout: 15000 });
  await shot(page, 'new-o-past-gig-flyer');
  S.done.MIG3 = true;
});

test('MIG4 a second band sees none of it: its owner\'s screens show no Out of Time gig, song, message or payout, and a direct read of the band is refused', async () => {
  const { assertFails } = require('@firebase/rules-unit-testing');
  const markers = ['Lantern Room', 'Neon Highway', 'Best crowd of the summer', 'Harbor Days', 'Dana Booker', 'Rachel Cervantes'];
  const bravo = await startWatchedPage('MIG4-bravo', markers, server.origin, Object.assign({ permissions: ['clipboard-read', 'clipboard-write'] }, CTX));
  await J.startBand(bravo, 'Bea Bravo', 'bea@example.test', 'Bravo Test Band');
  for (const [tab, ready] of [['cal', '#sc-cal .dc'], ['songs', '#song-search'], ['sets', '#setlists-menu-btn'], ['chat', '#chat-threads .chat-band-row'], ['band', '#band-roster-menu-btn'], ['pay', '#pay-menu-btn']]) {
    await J.openTab(bravo.page, tab, ready); await bravo.page.waitForTimeout(800);
  }
  // The month of Out of Time's familiar gig, on the second band's calendar: nothing there.
  const ev = S.snap.collections.events[S.ids.G1];
  await J.openTab(bravo.page, 'cal', '#sc-cal .dc');
  await J.toMonth(bravo.page, monthsFromNow(ev.date));
  assert.equal(await bravo.page.locator('#sc-cal .dc .ev-dot, #sc-cal .dc .cal-ev').count(), 0, 'no events on the second band\'s calendar');
  assert.deepEqual(await bravo.page.evaluate(() => window.__forbiddenSeen.slice()), [], 'nothing of Out of Time on the second band\'s screens');
  const ms = await listDocs(testEnv, 'bands');
  const bravoId = Object.keys(ms).find((k) => ms[k].name === 'Bravo Test Band');
  const beaUid = ms[bravoId].ownerUid;
  const db = testEnv.authenticatedContext(beaUid).firestore();
  for (const p of [`bands/${S.band}/events/${S.ids.G1}`, `bands/${S.band}/setlists/${S.ids.S1}`, `bands/${S.band}/messages/m02`, `bands/${S.band}/pay/${Object.keys(S.snap.collections.pay)[0]}`, `bands/${S.band}/flyers/gig-${S.ids.G1}`, `bands/${S.band}/media/r968-logo`]) await assertFails(db.doc(p).get());
  await assertFails(db.collection(`bands/${S.band}/messages`).get());
  await bravo.ctx.close();
});

test('MIG5 changes made in r968 after the rehearsal come across on the next run; Jim joins and his history becomes his; what the band changed in the new app is kept, not overwritten', async () => {
  needs('MIG3', 'it moves the familiar gig and revises its flyer: the changes this run must keep');
  const B = S.band;
  // In r968 (the original app, stand-in production): Ed posts in the band chat.
  const ed = await r968Phone('MIG5-r968-ed', 'Ed Escarcega', 4);
  await ed.page.goto(r968Server.origin + '/');
  await ed.page.waitForSelector('#tb-home', { state: 'visible' });
  await ed.page.waitForTimeout(2500);
  await J.openBandChat(ed.page);
  await ed.page.fill('#cin', 'Posted in r968 after the rehearsal copy');
  await ed.page.click('#send-btn');
  await ed.page.waitForTimeout(1500);
  await ed.ctx.close();
  // Jim joins the new band with his own account.
  const link = await J.inviteLink(S.rich.page);
  const jim = await phone('MIG5-jim');
  await J.join(jim, link, 'Jim Loughrie', 'jim@example.test', BAND);
  const ms = await listDocs(testEnv, `bands/${B}/memberships`);
  S.uid.jim = Object.values(ms).find((m) => m.displayName === 'Jim Loughrie').uid;
  // SHORTCUT: Rich's confirmation that this account is r968's Jim (member 1).
  fs.writeFileSync(path.join(WORK, 'identity.json'), JSON.stringify({ 3: S.uid.rich, 2: S.uid.amy, 1: S.uid.jim }));
  // A fresh read-only export of r968, then the same copy again.
  const ex = await runTool(['export', '--project', SOURCE, '--out', path.join(WORK, 'snapshot2.json')]);
  assert.equal(ex.code, 0, ex.err);
  const snap2 = JSON.parse(fs.readFileSync(path.join(WORK, 'snapshot2.json'), 'utf8'));
  S.done.snapshot2 = true;   // MIG8 rehearses on this export
  const newMsg = Object.entries(snap2.collections.messages).find(([, m]) => /after the rehearsal copy/.test(m.txt));
  assert.ok(newMsg, 'the r968 export has Ed\'s new message');
  assert.equal(newMsg[1].who, 4);
  const run = await runTool(['migrate', '--project', PROJECT_ID, '--band', B, '--snapshot', path.join(WORK, 'snapshot2.json'), '--identity', path.join(WORK, 'identity.json'),
    '--manifest', path.join(WORK, 'manifest.json'), '--images', path.join(WORK, 'images.json'), '--report', path.join(WORK, 'report2.json'), '--roster-since', ROSTER_SINCE]);
  assert.equal(run.code, 0, run.out + run.err);
  const res = JSON.parse(run.out.trim().split('\n').pop());
  S.deltaRun = res;
  const conflictPaths = res.conflicts.map((c) => c.path.replace(`bands/${B}/`, ''));
  // The gig Rich moved and the flyer he revised in the new app are not put back to r968's version.
  assert.ok(conflictPaths.includes(`events/${S.ids.G1}`), JSON.stringify(conflictPaths));
  assert.ok(conflictPaths.includes(`flyers/gig-${S.ids.G1}`), JSON.stringify(conflictPaths));
  const t = (await countBand(B)).tree;
  const moved = t[`bands/${B}/events/${S.ids.G1}`];
  assert.notEqual(moved.date, S.snap.collections.events[S.ids.G1].date, 'the moved date stays');
  assert.equal(t[`bands/${B}/flyers/gig-${S.ids.G1}`].version, 2, 'the revised flyer stays');
  // Ed's new message arrived once; Jim's history is now his account's; his stand-in is gone; no duplicates.
  assert.equal(t[`bands/${B}/messages/${newMsg[0]}`].who, 'r968-4');
  assert.equal(t[`bands/${B}/messages/m03`].who, S.uid.jim, 'Jim\'s r968 message is his');
  assert.ok(!t[`bands/${B}/members/r968-1`], 'the stand-in is replaced by his account');
  assert.equal(t[`bands/${B}/members/${S.uid.jim}`].portraitAssetId, 'r968-portrait-1', 'his r968 photo is his portrait');
  assert.equal(t[`bands/${B}/members/${S.uid.jim}`].order, 1, 'first in pay order, as in r968');
  const jz = [S.uid.jim, 'r968-6'].sort().join('__');
  assert.equal(t[`bands/${B}/dms/${jz}/messages/d03`].who, S.uid.jim, 'his DM to Zach moved to his thread');
  assert.ok(!t[`bands/${B}/dms/r968-1__r968-6/messages/d03`], 'not left behind in the old thread');
  const msgIds = Object.keys(t).filter((p) => /\/messages\/[^/]+$/.test(p)).map((p) => p.split('/').pop());
  assert.equal(msgIds.length, new Set(msgIds).size, 'no message twice');
  assert.equal(msgIds.length, Object.keys(snap2.collections.messages).length + 0, 'every r968 message once');
  assert.equal(Object.keys(t).filter((p) => p.startsWith(`bands/${B}/pay/`)).length, Object.keys(snap2.collections.pay).length, 'payouts once');
  // Jim, on his phone: his portrait on Mates, and his r968 message shown as his own.
  await J.openTab(jim.page, 'band', '#band-roster-menu-btn');
  await jim.page.waitForSelector('#ml .mc:has-text("Jim Loughrie") .band-member-photo-tap img[src^="data:image"]', { timeout: 20000 });
  assert.doesNotMatch(await jim.page.innerText('#ml .mc:has-text("Jim Loughrie")'), /not joined/);
  await J.openBandChat(jim.page);
  await jim.page.waitForFunction(() => /Silver Mile slower/.test(document.getElementById('cmsgs').innerText) && /after the rehearsal copy/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  await shot(jim.page, 'new-j-jim-chat-after-linking');
  // Contact details moved from r968: Rachel's phone and email on her Mates card; Jim's own, ready to edit.
  await J.openTab(jim.page, 'band', '#band-roster-menu-btn');
  // Tap Rachel's card (her name) to open it.
  await jim.page.locator('#ml [data-mid]', { hasText: 'Rachel Cervantes' }).first().getByText('Rachel Cervantes', { exact: true }).first().click();
  await jim.page.waitForFunction(() => /555-0135/.test(document.getElementById('ml').innerText) && /rachel@example\.test/.test(document.getElementById('ml').innerText), null, { timeout: 15000 })
    .catch(async (e) => { await shot(jim.page, 'debug-mates'); console.log('# ML', (await jim.page.innerText('#ml')).slice(0, 900).replace(/\n/g, ' | ')); throw e; });
  await shot(jim.page, 'new-l-mates-contact-details');
  await jim.page.locator('#ml [data-mid]', { hasText: 'Jim Loughrie' }).first().locator('.oot-pop-kebab').tap();
  await jim.page.click('.cal-ev-menu .mbr-contact');
  assert.equal(await jim.page.inputValue('#oot-mbr-contact .mc-ph'), '555-0107', 'his r968 phone');
  await jim.page.fill('#oot-mbr-contact .mc-ph', '555-0777');
  await jim.page.click('#oot-mbr-contact .mc-save');
  await waitForToast(jim.page, (t) => t.text === 'Phone & email saved');
  // A future important date from r968, on the Calendar day it falls on.
  const shoot = S.snap.collections.importantDates.i02;
  await J.openTab(jim.page, 'cal', '#sc-cal .dc');
  await J.toMonth(jim.page, monthsFromNow(shoot.date));
  await jim.page.locator('#sc-cal .dc', { has: jim.page.locator('.dn', { hasText: new RegExp('^' + dayOf(shoot.date) + '$') }) }).first().click();
  await jim.page.waitForFunction(() => /Band photo shoot/.test((document.getElementById('cal-drawer') || {}).innerText || ''), null, { timeout: 15000 });
  await shot(jim.page, 'new-m-important-date');
  await jim.ctx.close();
  // A rerun keeps the number Jim entered himself.
  S.jimPhoneKept = true;
  fs.writeFileSync(path.join(OUT, 'delta-run.json'), JSON.stringify({ writes: res.writes, deletes: res.deletes, conflicts: res.conflicts.map((c) => ({ ...c, path: c.path.replace(`bands/${B}/`, '') })) }, null, 1));
  S.done.MIG5 = true;
});

test('MIG5b old payouts keep their reconciled split after the roster changes: Amy is removed and Jim renamed; a new payout splits across today\'s roster', async () => {
  needs('MIG5', 'Jim joins, saves his own number and the roster changes there');
  const page = S.rich.page, B = S.band;
  const pay = S.snap.collections.pay;
  const harborId = Object.keys(pay).find((k) => pay[k].venue === 'Harbor Days Festival');
  const before = (await readDoc(testEnv, `bands/${B}/pay/${harborId}`)).split;
  // Another copy run (as at cutover) keeps what Jim typed himself.
  const again = await runTool(['migrate', '--project', PROJECT_ID, '--band', B, '--snapshot', path.join(WORK, 'snapshot2.json'), '--identity', path.join(WORK, 'identity.json'),
    '--manifest', path.join(WORK, 'manifest.json'), '--images', path.join(WORK, 'images.json'), '--roster-since', ROSTER_SINCE]);
  assert.equal(again.code, 0, again.err);
  assert.equal((await readDoc(testEnv, `bands/${B}/memberContacts/${S.uid.jim}`)).ph, '555-0777', 'Jim\'s own number is kept');
  // Rich renames Jim (leader ⋮ → Edit name & instrument) and removes Amy (⋮ → Remove from band).
  await page.reload(); await J.homeShows(page, BAND);
  // The app reopens the song's links he left for YouTube from (by design); he closes them.
  await page.waitForTimeout(1500);
  if (await page.locator('#song-resources-modal.on').count()) await page.locator('#song-resources-modal.on .song-resources-x').first().click();
  if (await page.locator('#song-info-modal.on').count()) await page.locator('#song-info-modal.on [aria-label="Close song details"]').first().click();   // the song screen came back: its ×
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.locator('#ml [data-mid]', { hasText: 'Jim Loughrie' }).first().locator('.oot-pop-kebab').tap();
  await page.click('.cal-ev-menu .mbr-edit');
  await page.fill('#oot-mbr-edit .me-name', 'Jimmy Loughrie');
  await page.click('#oot-mbr-edit .me-save');
  await waitForToast(page, (t) => /^Saved — Jimmy Loughrie/.test(t.text));
  await page.locator('#ml [data-mid]', { hasText: 'Amy Eisenberg Ritz' }).first().locator('.oot-pop-kebab').tap();
  await page.click('.cal-ev-menu .mbr-remove');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  await page.click('#app-confirm-ok');
  await page.waitForFunction(() => !/Amy Eisenberg Ritz/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });
  // Pay: Harbor Days unchanged; Amy's cut still shown, as a former member; Jim under his new name.
  await J.openPayLog(page);
  // PAY-REWORK: the card no longer says "/ N members"; wait for the log instead (the split below shows the roster).
  await page.waitForFunction(() => /Harbor Days Festival/.test(document.getElementById('pl').innerText), null, { timeout: 15000 });
  const row = page.locator('#pl .pay-log-row', { hasText: 'Harbor Days Festival' });
  assert.match(await row.innerText(), /\$812\.50[\s\S]*You: \$135\.42/);
  await row.click();
  await page.waitForSelector('#oot-pay-split .ps-basis[data-basis="kept"]');
  const lines = await page.$$eval('#oot-pay-split .ps-row', (els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
  assert.deepEqual(lines, ['Jimmy Loughrie $135.42', 'Rich Escarcega (you) $135.42', 'Ed Escarcega $135.42', 'Rachel Cervantes $135.41', 'Zach Dennert $135.41', 'Amy Eisenberg Ritz (no longer in the band) $135.42']);
  assert.match(await page.innerText('#oot-pay-split .ps-basis'), /Split as r968 showed it when the band moved \(6 ways\)/);
  await shot(page, 'new-k-payout-after-roster-change');
  await page.click('#oot-pay-split .ps-close');
  assert.deepEqual((await readDoc(testEnv, `bands/${B}/pay/${harborId}`)).split, before, 'the stored split is untouched');
  await J.closePayLog(page);
  // A new payout after the move splits across today's five, and is saved as logged (PAY-FROZEN: who played and each amount).
  await page.click('#sc-pay button.ab'); await page.click('#pay-more .pay-new-split');
  await page.selectOption('#pgig', '');   // not a gig on the calendar: dated today
  await page.fill('#pv', 'First Gig After The Move');
  await page.fill('#pg', '500');
  await page.fill('#pe', '0');
  await page.click('#pf button.sb');
  await page.waitForFunction(() => /First Gig After The Move/.test(document.getElementById('pl').innerText), null, { timeout: 15000 });
  await J.openPayLog(page);
  await page.locator('#pl .pay-log-row', { hasText: 'First Gig After The Move' }).click();
  await page.waitForSelector('#oot-pay-split .ps-basis[data-basis="lineup"]');
  assert.deepEqual(await page.$$eval('#oot-pay-split .ps-row b', (els) => els.map((e) => e.textContent)), ['$100.00', '$100.00', '$100.00', '$100.00', '$100.00']);
  await page.click('#oot-pay-split .ps-close');
});

test('MIG6 restore: the destination goes back exactly to its starting state (the band as Rich made it, before any copy), checked against the baseline', async () => {
  const B = S.band;
  // RESTORE-SEEN-MARK: Rich has Pay open during the restore (a bandmate using the app). Pay marks new payouts "seen",
  // writing members/{uid}/settings/seen after the baseline; the restore must still report a match (CI on eb34f46 failed here).
  await J.openTab(S.rich.page, 'pay', '#tb-pay'); await S.rich.page.waitForTimeout(1500);
  const r = await runTool(['restore', '--project', PROJECT_ID, '--band', B, '--baseline', path.join(WORK, 'baseline.json')]);
  assert.equal(r.code, 0, r.err);
  const out = JSON.parse(r.out.trim().split('\n').pop());
  assert.equal(out.matchesBaseline, true);
  const d = diffTreesIgnoringAppUse(await exportTree(openDb(PROJECT_ID), 'bands/' + B), S.baseline);
  assert.ok(d.same, JSON.stringify(d).slice(0, 500));
  assert.ok(d.appUse.every((p) => /\/settings\/seen$/.test(p)), 'only the Pay seen marker is set aside: ' + d.appUse);
  fs.writeFileSync(path.join(OUT, 'restore.json'), JSON.stringify(out, null, 1));
  // Rich's phone: an empty band again (no songs), as it started.
  await S.rich.page.reload(); await J.homeShows(S.rich.page, BAND);
  await J.openTab(S.rich.page, 'songs', '#song-search');
  await S.rich.page.waitForFunction(() => /\b0 songs\b/.test(document.getElementById('sc-songs').innerText), null, { timeout: 15000 });   // (the earlier search is remembered)
  await S.rich.ctx.close();
});

test('MIG8 the offline rehearsal script Rich runs on his export: every check passes on a snapshot taken from the stand-in r968, and its report lists the payouts whose split is not on record', async () => {
  // The same JSON the read-only production export writes: here, exported from the stand-in r968 (MIG5's snapshot2).
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-rehearsal-'));
  needs('snapshot2', 'it rehearses on the r968 export MIG5 takes first');
  const { report } = await rehearse({ snapshot: path.join(WORK, 'snapshot2.json'), out, owner: 3, ownerEmail: 'rich-rehearsal@example.test', rosterSince: ROSTER_SINCE });
  assert.deepEqual(report.checks.filter((c) => !c.ok), [], JSON.stringify(report.checks, null, 1));
  assert.ok(report.checks.length >= 14);
  const notOnRecord = report.payouts.filter((p) => /^not on record/.test(p.split)).map((p) => p.venue).sort();
  assert.deepEqual(notOnRecord, ['Benefit Night', 'Spring Fling']);
  assert.ok(fs.existsSync(path.join(out, 'report.json')) && fs.existsSync(path.join(out, 'baseline.json')));
  // Every saved r968 flyer: the band's copy is the same image, its button says View (nothing changed), it is on both calendars,
  // and the private side-by-side page shows both images. The report itself holds ids and dates only, not the images.
  assert.ok(report.flyers.length >= 1);
  for (const f of report.flyers) assert.deepEqual([f.identical, f.original, f.button, f.onOldCalendar, f.onNewCalendar], [true, true, 'VIEW FLYER', true, true], JSON.stringify(f));
  assert.ok(!JSON.stringify(report.flyers).includes('data:image'), 'no images in report.json');
  assert.equal((fs.readFileSync(path.join(out, 'flyers.html'), 'utf8').match(/<img /g) || []).length, report.flyers.length * 2);
  assert.deepEqual(report.calendar, { notOnOriginalCalendar: [], detailsWithoutEvent: [], detailsWithoutEventButAttached: [], notOnNewCalendar: [] });
  fs.writeFileSync(path.join(OUT, 'offline-rehearsal-report.json'), JSON.stringify({ ...report, password: '(local emulator only)' }, null, 1));
});

test('MIG7 side by side: the same records in r968 and in the new app (sample images only)', { skip: process.env.OOT_WRITE_MIGRATION_SAMPLES !== '1' }, async () => {
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  const pairs = [['home', 'r968-home', 'new-home'], ['familiar-gig', 'r968-a-familiar-gig-daycard', 'new-a-familiar-gig-daycard'], ['setlist', 'r968-c-familiar-setlist', 'new-d-familiar-setlist'], ['chat', 'r968-d-chat', 'new-h-chat'], ['pay', 'r968-b-pay', 'new-i-pay']];
  for (const [name, a, b] of pairs) {
    const src = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(OUT, f + '.png')).toString('base64');
    await page.setContent(`<body style="margin:0;background:#0b1020;font:600 22px sans-serif;color:#fff;display:flex;gap:16px;padding:16px">
      <figure style="margin:0;width:420px"><figcaption style="margin-bottom:8px">r968 (original app)</figcaption><img src="${src(a)}" style="width:420px"></figure>
      <figure style="margin:0;width:420px"><figcaption style="margin-bottom:8px">New app (migrated band)</figcaption><img src="${src(b)}" style="width:420px"></figure></body>`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, 'compare-' + name + '.png'), fullPage: true });
  }
  await page.close();
});
