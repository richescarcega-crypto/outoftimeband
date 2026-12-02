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
import { journeys, editFromCard } from './journeys.mjs';
import { openDb, exportTree, restoreTree, diffTrees, toPlain } from '../migration/store.mjs';
import { buildRepresentativeSnapshot, loadSource, migrate, OOT_TAGLINE } from '../migration/migrate-r968.mjs';
import { encodeR968Images, r968HomePreset, r968HomeCrop } from '../migration/images-r968.mjs';
import { R968_MEMBERS, FAMILIAR } from '../migration/representative-r968.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SOURCE = 'demo-oot-r968';
const BAND = 'Out of Time';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_MIGRATION_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'migration') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-migration-'));
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-mig-work-'));
let testEnv, server, r968Server, browser;
const J = journeys(() => server);
const S = {};   // shared across the story's steps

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
  const homeCrop = { x: x0, y: y0, w: x1 - x0, h: y1 - y0, aspect: ((x1 - x0) * S.r968Home.nw) / ((y1 - y0) * S.r968Home.nh) };
  S.homeCrop = homeCrop;
  console.log('# r968 Home', JSON.stringify(S.r968Home), 'crop', JSON.stringify(homeCrop), 'preset formula', JSON.stringify(r968HomeCrop(r968HomePreset(9), f.w, f.h, S.r968Home.nw, S.r968Home.nh)));
  const images = await encodeR968Images({ members: R968_MEMBERS, homeIndex: 9, homeFrame: { w: f.w, h: f.h }, homeCrop, ownerId: 'OWNER', at: 1 });
  fs.writeFileSync(path.join(WORK, 'images.json'), JSON.stringify(images));
  S.images = images;

  const args = ['migrate', '--project', PROJECT_ID, '--band', B, '--snapshot', path.join(WORK, 'snapshot.json'), '--identity', path.join(WORK, 'identity.json'),
    '--manifest', path.join(WORK, 'manifest.json'), '--images', path.join(WORK, 'images.json'), '--batch', '10', '--report', path.join(WORK, 'report.json')];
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
  assert.equal(ids('flyers').length, 1);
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
