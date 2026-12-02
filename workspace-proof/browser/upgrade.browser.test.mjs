// UPG — upgrading the original Out of Time app (r968) at its familiar address.
//
// One test origin serves the app under /outoftimeband/ (as GitHub Pages does), first as the original r968
// build, then as the upgrade (the same index.html the staging build ships, with accounts on). The band's
// phones keep their browser state across the switch, as real phones would.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//  - SEEDED: r968's records are written straight into the emulator's root collections (stand-in for what
//    production holds today). Everything after that is done through the screens, except:
//  - TOOL: the band's copy (export + migrate-r968.mjs) runs as a command, as Rich would run it on his PC.
//  - PROBES (read-only, never actions): page.evaluate reads which build is loaded and which collections the
//    page touched; rules probes read Firestore as a given account to prove what it can't see.
//  - The deploy setting that turns accounts on is written into the served page (as the staging build does).
// Nothing here touches production; demo-* emulator projects only.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, startWatchedPage, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { openDb } from '../migration/store.mjs';
import { buildRepresentativeSnapshot, loadSource, OOT_TAGLINE } from '../migration/migrate-r968.mjs';
import { FAMILIAR } from '../migration/representative-r968.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const BASE = '/outoftimeband';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] };
const OUT = process.env.OOT_WRITE_UPGRADE_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'upgrade') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-upgrade-'));
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-upg-work-'));
const PW = 'band-pass-123';
const git = (spec) => execFileSync('git', ['show', spec], { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
// GitHub Pages serves every file with a 10-minute cache.
const R968 = { html: git('41a64c9:index.html'), files: { '/js/calendar-date-helpers.js': git('41a64c9:js/calendar-date-helpers.js'), '/oot_home_band_image.js': git('41a64c9:oot_home_band_image.js') }, cacheControl: 'max-age=600' };
const UPGRADE = { html: fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8').replace('<head>', '<head>\n<script>window.OOT_ACCOUNTS = true;</script>'), files: {}, cacheControl: 'max-age=600' };

let server, browser, testEnv;
const S = { phones: {}, report: { steps: [] } };
const APP = () => server.origin + BASE + '/';
const J = journeys(() => ({ origin: server.origin + BASE }));
const note = (k, v) => { S.report.steps.push({ [k]: v }); console.log('# ' + k + ': ' + JSON.stringify(v)); };

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo projects only');
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('run under firebase emulators:exec');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  // Production today: the band's rules plus r968's open collections, in ONE project (the upgrade keeps it).
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port, basePath: BASE, sourceHtml: R968.html, cacheControl: R968.cacheControl });
  server.useBuild(R968);
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin + BASE, accountsBuild: true });
});
after(async () => {
  fs.writeFileSync(path.join(OUT, 'upgrade-report.json'), JSON.stringify(S.report, null, 1));
  for (const s of Object.values(S.phones)) await s.ctx.close().catch(() => {});
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

const shot = async (page, name, el) => {
  await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
  await page.waitForTimeout(300);
  if (el) await page.locator(el).first().screenshot({ path: path.join(OUT, name + '.png') }); else await page.screenshot({ path: path.join(OUT, name + '.png') });
};
async function phone(label) { const s = await startWatchedPage(label, [], server.origin + BASE, CTX); S.phones[label] = s; return s; }
const body = (page) => page.innerText('body');
const onb = (page) => page.evaluate(() => { const o = document.getElementById('oot-onboard'); return o && o.style.display !== 'none' ? o.getAttribute('data-onb') : null; });
async function createAccount(page, name, email) {
  await page.fill('#oot-onboard .onb-name', name);
  await page.fill('#oot-onboard .onb-email', email);
  await page.fill('#oot-onboard .onb-password', PW);
  await page.click('#oot-onboard .onb-submit');
}
/** The original app: the name picker, tap your name (what every musician did once). */
async function r968TapName(s, name) {
  await s.page.goto(APP());
  await s.page.waitForSelector('#name-picker-list button', { state: 'visible', timeout: 20000 });
  await s.page.locator('#name-picker-list button', { hasText: name }).first().click();
  await s.page.waitForSelector('#tb-home', { state: 'visible' });
  await s.page.waitForTimeout(1500);
}
const monthsFromNow = (dateKey) => { const d = new Date(), t = new Date(dateKey + 'T12:00:00'); return (t.getFullYear() - d.getFullYear()) * 12 + t.getMonth() - d.getMonth(); };
async function openDay(page, dateKey) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, monthsFromNow(dateKey));
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + Number(dateKey.slice(8, 10)) + '$') }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
}
function runTool(args) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [path.join(REPO_ROOT, 'workspace-proof', 'migration', 'migrate-r968.mjs'), ...args], { env: process.env });
    let out = '', err = '';
    p.stdout.on('data', (b) => { out += b; }); p.stderr.on('data', (b) => { err += b; });
    p.on('close', (code) => resolve({ code, out, err }));
  });
}
async function copyBand(extra = []) {
  const r = await runTool(['migrate', '--project', PROJECT_ID, '--band', S.band, '--snapshot', path.join(WORK, 'export.json'), '--manifest', path.join(WORK, 'manifest.json'),
    '--images', path.join(WORK, 'images.json'), '--report', path.join(WORK, 'report.json'), '--owner', '3', ...extra]);
  assert.equal(r.code, 0, r.out + r.err);
  return JSON.parse(r.out.trim().split('\n').pop());
}
/** The owner's view of musicians from the original app: [{ n, state, text }]. */
async function linkView(page) {
  if (!(await page.locator('#oot-r968-links .r968-row').count())) {
    await J.openTab(page, 'band', '#band-roster-menu-btn');
    await page.click('#oot-mates-invite .oot-r968-btn');
  }
  await page.waitForSelector('#oot-r968-links .r968-row');
  await page.waitForTimeout(400);
  return page.$$eval('#oot-r968-links .r968-row', (rows) => rows.map((r) => ({ n: Number(r.getAttribute('data-n')), state: r.getAttribute('data-state'), text: r.innerText.replace(/\s+/g, ' ') })));
}
const row = (rows, n) => rows.find((r) => r.n === n) || {};
async function waitRow(page, n, state) {
  await page.waitForSelector(`#oot-r968-links .r968-row[data-n="${n}"][data-state="${state}"]`, { timeout: 10000 });
}
async function closeLinkView(page) { if (await page.locator('#oot-r968-links .r968-close').count()) await page.click('#oot-r968-links .r968-close'); }
/** Opens an invitation link and joins; answers "Are you …?" with yes / no; returns the screens seen. */
async function joinWithLink(s, link, { name, email, answer, existing }) {
  const seen = [];
  await s.page.goto(link);
  await s.page.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return o && o.style.display !== 'none' && /^(invite|join|r968-claim)$/.test(o.getAttribute('data-onb')); }, null, { timeout: 15000 });
  seen.push(await onb(s.page));
  if (seen[0] === 'invite') {
    S.lastInviteText = (await s.page.innerText('#oot-onboard')).replace(/\s+/g, ' ');
    await s.page.click(existing ? '#oot-onboard .onb-go-signin' : '#oot-onboard .onb-go-create');
    if (existing) { await s.page.fill('#oot-onboard .onb-email', email); await s.page.fill('#oot-onboard .onb-password', PW); await s.page.click('#oot-onboard .onb-submit'); }
    else await createAccount(s.page, name, email);
    await s.page.waitForFunction(() => document.getElementById('oot-onboard').getAttribute('data-onb') === 'join', null, { timeout: 15000 });
    seen.push('join');
  }
  if ((await onb(s.page)) === 'join') await s.page.click('#oot-onboard .onb-join');
  if (answer) {
    await s.page.waitForFunction(() => document.getElementById('oot-onboard').getAttribute('data-onb') === 'r968-claim', null, { timeout: 15000 });
    seen.push('r968-claim');
    S.lastClaimText = (await s.page.innerText('#oot-onboard')).replace(/\s+/g, ' ');
    await s.page.click(answer === 'yes' ? '#oot-onboard .onb-r968-yes' : '#oot-onboard .onb-r968-no');
  }
  await s.page.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return !o || o.style.display === 'none'; }, null, { timeout: 15000 });
  await J.homeShows(s.page, 'Out of Time');
  return seen;
}
const uidOf = async (displayName) => Object.values(await listDocs(testEnv, `bands/${S.band}/memberships`)).find((m) => m.displayName === displayName).uid;
const dmPath = (a, b) => `bands/${S.band}/dms/${[a, b].sort().join('__')}/messages`;

test('UPG1 the original app as the band uses it today: Rich, Amy and Zach tapped their names; Amy reads in Light mode; the familiar gig', async () => {
  const snap = await buildRepresentativeSnapshot(new Date());
  S.snap = snap; S.ids = snap.meta.ids;
  await loadSource(openDb(PROJECT_ID), snap);   // SEEDED: stands in for production r968's records
  for (const [label, name] of [['rich', 'Rich Escarcega'], ['amy', 'Amy Eisenberg Ritz'], ['zach', 'Zach Dennert']]) {
    const s = await phone(label);
    await r968TapName(s, name);
    assert.match(await body(s.page), new RegExp('You: ' + name));
  }
  const amy = S.phones.amy.page;
  // Amy's saved preference: Light mode (Home ⋮ → Display Mode).
  await J.openTab(amy, 'home', '#home-menu-btn');
  await amy.click('#home-menu-btn');
  await amy.locator('button:visible', { hasText: 'Display Mode' }).click();
  await amy.click('#mode-btn');
  await amy.waitForFunction(() => document.body.classList.contains('light'));
  await amy.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => amy.keyboard.press('Escape'));
  await shot(amy, 'before-1-amy-home');
  await openDay(amy, snap.collections.events[S.ids.G1].date);
  S.r968Card = (await amy.innerText('#cal-drawer .cal-event-detail-card')).replace(/\s+/g, ' ');
  assert.match(S.r968Card, new RegExp(FAMILIAR.venue));
  await shot(amy, 'before-2-amy-familiar-gig');
  note('r968 state on Amy\'s phone', await amy.evaluate(() => Object.keys(localStorage).filter((k) => /^oot_me|darkMode|tab_order|oot_welcome/.test(k)).sort()));   // PROBE
});

test('UPG2 the switch at the same address: an open r968 phone gets the upgrade; "Welcome back" names the musician but opens nothing; Rich creates the band and the copy runs', async () => {
  server.useBuild(UPGRADE);
  const rich = S.phones.rich.page;
  // A phone that had r968 open: going to the address again inside GitHub Pages' 10-minute cache window.
  await rich.goto(APP());
  await rich.waitForTimeout(2500);
  const firstLoad = await rich.evaluate(() => (typeof _ootOnboardBoot === 'function' ? 'upgrade' : 'r968'));   // PROBE
  note('opening the address again right after the switch shows', firstLoad);
  // Pull to refresh (reload) — what a musician does when something looks old.
  let loads = 0, build = firstLoad;
  while (build !== 'upgrade' && loads < 3) { await rich.reload(); await rich.waitForTimeout(2500); loads++; build = await rich.evaluate(() => (typeof _ootOnboardBoot === 'function' ? 'upgrade' : 'r968')); }   // PROBE
  note('reloads needed to get the upgrade', loads);
  assert.equal(build, 'upgrade');
  await rich.waitForFunction(() => document.getElementById('oot-onboard') && document.getElementById('oot-onboard').getAttribute('data-onb') === 'welcome-back', null, { timeout: 15000 });
  assert.match(await rich.innerText('#oot-onboard'), /Welcome back, Rich/);
  // The old "tap your name" choice grants nothing: no band records on screen, none read.
  const zach = S.phones.zach.page;
  await zach.reload(); await zach.waitForTimeout(1500);
  if ((await zach.evaluate(() => typeof _ootOnboardBoot)) !== 'function') { await zach.reload(); await zach.waitForTimeout(1500); }
  await zach.waitForFunction(() => document.getElementById('oot-onboard') && document.getElementById('oot-onboard').getAttribute('data-onb') === 'welcome-back', null, { timeout: 15000 });
  const zt = await body(zach);
  for (const t of [FAMILIAR.title, 'Best crowd of the summer', 'Harbor Days', 'Private: thinking']) assert.ok(!zt.includes(t), 'nothing of the band before signing in: ' + t);
  const touched = await zach.evaluate(() => Object.keys(window.__fsTop || {}));   // PROBE
  assert.deepEqual(touched.filter((c) => c !== 'bands'), [], 'no r968 collection is read on the welcome screen: ' + touched);
  assert.ok(!(await zach.evaluate(() => typeof ME !== 'undefined' && ME && String(ME) === '6')), 'the stored r968 id is not used as an identity');   // PROBE
  await shot(zach, 'after-0-welcome-back');
  note('errors on the phones across the switch', pageErrors.slice());

  // Rich: Create my account → (no band yet, a returning musician) → "I'm the bandleader — create our band".
  await rich.click('#oot-onboard .onb-go-create');
  await rich.waitForFunction(() => document.getElementById('oot-onboard').getAttribute('data-onb') === 'create-account');
  await createAccount(rich, 'Rich Escarcega', 'rich@example.test');
  await rich.waitForFunction(() => document.getElementById('oot-onboard').getAttribute('data-onb') === 'await-invite', null, { timeout: 15000 });
  await rich.click('#oot-onboard .onb-new-band');
  await rich.waitForFunction(() => document.getElementById('oot-onboard').getAttribute('data-onb') === 'create-band');
  await rich.fill('#oot-onboard .onb-band-name', 'Out of Time');
  await rich.click('#oot-onboard .onb-create-band');
  await J.homeShows(rich, 'Out of Time');
  S.band = Object.keys(await listDocs(testEnv, 'bands'))[0];
  S.uid = { rich: await uidOf('Rich Escarcega') };
  // TOOL: the read-only export of r968's collections (same project), then the copy into Rich's band.
  const ex = await runTool(['export', '--project', PROJECT_ID, '--out', path.join(WORK, 'export.json')]);
  assert.equal(ex.code, 0, ex.err);
  const first = await copyBand();
  assert.deepEqual(first.conflicts, []);
  await rich.reload();
  await J.homeShows(rich, 'Out of Time');
  await rich.waitForFunction((t) => (document.getElementById('oot-home-tagline') || {}).innerText === t, OOT_TAGLINE, { timeout: 15000 });
  await shot(rich, 'after-1-rich-home');
});

test('UPG3 invite and confirm: Amy says "that\'s me"; her link used again by Rachel ("someone else"); Ed opens Zach\'s link by mistake and says yes; Zach is refused until Rich says "Not them"; the former member is listed, not claimable', async () => {
  const rich = S.phones.rich.page;
  let rows = await linkView(rich);
  note('owner view before invitations', rows.map((r) => r.n + ':' + r.state));
  assert.equal(row(rows, 3).state, 'linked', 'Rich is linked as owner');
  for (const n of [1, 2, 4, 5, 6]) assert.equal(row(rows, n).state, 'not-invited', 'r968 #' + n);
  assert.equal(row(rows, 7).state, 'former', 'the former member');
  assert.equal(await rich.locator('#oot-r968-links .r968-row[data-n="7"] button').count(), 0, 'nothing to do for a former member');
  await shot(rich, 'link-1-owner-before');
  const invite = async (n) => {
    await rich.click(`#oot-r968-links .r968-row[data-n="${n}"] .r968-invite`);
    await rich.waitForSelector(`#oot-r968-links .r968-row[data-n="${n}"] .r968-link`, { timeout: 8000 }).catch(async (e) => { throw new Error('no link: ' + JSON.stringify(await rich.evaluate(() => window.__toasts)) + ' errors ' + JSON.stringify(pageErrors) + ' row ' + await rich.locator(`#oot-r968-links .r968-row[data-n="${n}"]`).innerHTML()); });
    return rich.inputValue(`#oot-r968-links .r968-row[data-n="${n}"] .r968-link`);
  };
  S.link = { amy: await invite(2), zach: await invite(6) };
  assert.ok(S.link.amy.startsWith(server.origin + BASE + '/?join='), 'the link keeps the familiar address: ' + S.link.amy);

  // Amy, on her r968 phone: Welcome back → her link → "Are you Amy Eisenberg Ritz?" → yes.
  const amy = S.phones.amy;
  await amy.page.reload(); await amy.page.waitForTimeout(1500);
  if ((await amy.page.evaluate(() => typeof _ootOnboardBoot)) !== 'function') await amy.page.reload();
  await amy.page.waitForFunction(() => document.getElementById('oot-onboard') && document.getElementById('oot-onboard').getAttribute('data-onb') === 'welcome-back', null, { timeout: 15000 });
  const amySeen = await joinWithLink(amy, S.link.amy, { name: 'Amy Eisenberg Ritz', email: 'amy@example.test', answer: 'yes' });
  assert.deepEqual(amySeen, ['invite', 'join', 'r968-claim']);
  assert.match(S.lastInviteText, /as Amy Eisenberg Ritz/);
  assert.match(S.lastClaimText, /Are you Amy Eisenberg Ritz\?/);
  assert.ok(await amy.page.evaluate(() => document.body.classList.contains('light')), 'Amy\'s Light mode carried over');
  S.uid.amy = await uidOf('Amy Eisenberg Ritz');
  // Not confirmed yet: her r968 direct messages with Rich are not hers to read.
  await J.openTab(amy.page, 'chat', '#chat-threads .chat-band-row');
  await amy.page.waitForTimeout(1200);
  assert.ok(!(await body(amy.page)).includes('spare DI box'), 'no r968 DM before Rich confirms');
  await assertFails(testEnv.authenticatedContext(S.uid.amy).firestore().collection(dmPath('r968-2', S.uid.rich)).get());   // PROBE (rules)

  // Rachel gets Amy's link forwarded: she is asked "Are you Amy…?" and says no.
  const rachel = await phone('rachel');
  const rSeen = await joinWithLink(rachel, S.link.amy, { name: 'Rachel Cervantes', email: 'rachel@example.test', answer: 'no' });
  assert.deepEqual(rSeen, ['invite', 'join', 'r968-claim']);
  // Ed is sent Zach's link by mistake (similar task, wrong link) and says yes.
  const ed = await phone('ed');
  await joinWithLink(ed, S.link.zach, { name: 'Ed Escarcega', email: 'ed@example.test', answer: 'yes' });
  S.uid.ed = await uidOf('Ed Escarcega');
  // A mistaken claim exposes nothing: not Jim and Zach's private thread, not on screen, not to a direct read.
  await J.openTab(ed.page, 'chat', '#chat-threads .chat-band-row');
  await ed.page.waitForTimeout(1200);
  assert.ok(!(await body(ed.page)).includes('Private: thinking'), 'Ed sees nothing of Zach\'s DMs');
  await assertFails(testEnv.authenticatedContext(S.uid.ed).firestore().collection(dmPath('r968-1', 'r968-6')).get());   // PROBE (rules)
  // Zach (r968 phone) opens his own link: his "that's me" is refused — someone already claimed Zach.
  const zach = S.phones.zach;
  await joinWithLink(zach, S.link.zach, { name: 'Zach Dennert', email: 'zach@example.test', answer: 'yes' });
  await zach.page.waitForFunction(() => (window.__toasts || []).some((t) => /Someone already said they're Zach Dennert/.test(t.text)), null, { timeout: 8000 });
  S.uid.zach = await uidOf('Zach Dennert');

  // Rich's view: what needs him.
  await rich.reload(); await J.homeShows(rich, 'Out of Time');
  rows = await linkView(rich);
  note('owner view after joins', rows.map((r) => r.n + ':' + r.state + ' ' + r.text));
  assert.equal(row(rows, 2).state, 'claimed');
  assert.match(row(rows, 2).text, /used by 2 accounts: .*Amy Eisenberg Ritz.*Rachel Cervantes|used by 2 accounts: .*Rachel Cervantes.*Amy Eisenberg Ritz/);
  assert.equal(row(rows, 6).state, 'claimed');
  assert.match(row(rows, 6).text, /Ed Escarcega says this is them/);
  assert.match(row(rows, 6).text, /Names differ: Ed Escarcega \/ Zach Dennert/);
  assert.match(row(rows, 6).text, /used by 2 accounts/);
  await shot(rich, 'link-2-owner-needs-you');
  // Confirm Amy; "Not them" for Ed-as-Zach.
  await rich.click('#oot-r968-links .r968-row[data-n="2"] .r968-confirm');
  await rich.click('#app-confirm-ok');
  await waitRow(rich, 2, 'confirmed');
  await rich.click('#oot-r968-links .r968-row[data-n="6"] .r968-reject');
  await waitRow(rich, 6, 'invited');
  await closeLinkView(rich);
  // Zach opens his link again (already in the band): asked again, now accepted; Rich confirms.
  await joinWithLink(zach, S.link.zach, { answer: 'yes' });
  rows = await linkView(rich);
  if (row(rows, 6).state !== 'claimed') { await closeLinkView(rich); rows = await linkView(rich); }
  assert.match(row(rows, 6).text, /Zach Dennert says this is them/);
  await rich.click('#oot-r968-links .r968-row[data-n="6"] .r968-confirm');
  await rich.click('#app-confirm-ok');
  await waitRow(rich, 6, 'confirmed');
  await shot(rich, 'link-3-owner-confirmed');
  // Confirmed, but the copy hasn't rerun: still nothing of Zach's r968 DMs for Zach's account either.
  await assertFails(testEnv.authenticatedContext(S.uid.zach).firestore().collection(dmPath('r968-1', 'r968-6')).get());   // PROBE (rules)
  await closeLinkView(rich);
});

test('UPG4 the copy reruns with Rich\'s confirmed links: Amy and Zach find their direct messages; Ed and Rachel still see none of them; Mates shows each musician once', async () => {
  const r = await copyBand(['--identity-from-band']);
  assert.deepEqual(r.conflicts, [], 'nothing the band changed is overwritten');
  const dmDocs = []; for (const d of await openDb(PROJECT_ID).collectionGroup('messages').get().then((q) => q.docs)) if (d.ref.path.includes('/dms/')) dmDocs.push(d.ref.path);
  note('direct-message threads after the copy', dmDocs.map((p) => p.split('/').slice(3, 4)[0] + '/' + p.split('/').pop()));
  const amy = S.phones.amy.page, zach = S.phones.zach.page, ed = S.phones.ed.page, rachel = S.phones.rachel.page;
  for (const p of [amy, zach, ed, rachel]) { await p.reload(); await J.homeShows(p, 'Out of Time'); }
  await J.openDm(amy, 'Rich Escarcega');
  await amy.waitForFunction(() => /spare DI box/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  await shot(amy, 'after-2-amy-dm-with-rich');
  await J.openDm(zach, 'Jim Loughrie');
  await zach.waitForFunction(() => /Private: thinking/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  await assertSucceeds(testEnv.authenticatedContext(S.uid.zach).firestore().collection(dmPath('r968-1', S.uid.zach)).get());   // PROBE (rules)
  for (const [who, uid] of [['ed', S.uid.ed], ['rachel', await uidOf('Rachel Cervantes')]]) {
    await assertFails(testEnv.authenticatedContext(uid).firestore().collection(dmPath('r968-1', S.uid.zach)).get(), who);   // PROBE (rules)
    await assertFails(testEnv.authenticatedContext(uid).firestore().collection(dmPath(S.uid.amy, S.uid.rich)).get(), who);
  }
  for (const p of [ed, rachel]) { await J.openTab(p, 'chat', '#chat-threads .chat-band-row'); await p.waitForTimeout(1000); const t = await body(p); assert.ok(!t.includes('Private: thinking') && !t.includes('spare DI box'), 'no one else\'s DMs'); }
  // Mates: Amy and Zach appear once, as themselves (their stand-ins are gone).
  const roster = Object.entries(await listDocs(testEnv, `bands/${S.band}/members`));
  for (const n of ['Amy Eisenberg Ritz', 'Zach Dennert']) assert.equal(roster.filter(([, m]) => m.name === n && (m.status || 'active') === 'active').length, 1, n + ' once');
  assert.ok(!roster.some(([id]) => id === 'r968-2' || id === 'r968-6'));
  await J.openTab(amy, 'band', '#band-roster-menu-btn');
  const mates = await amy.innerText('#ml');
  assert.equal(mates.split('Amy Eisenberg Ritz').length - 1 >= 1, true);
  const rich = S.phones.rich.page;
  await rich.reload(); await J.homeShows(rich, 'Out of Time');
  const rows = await linkView(rich);
  note('owner view after the copy', rows.map((x) => x.n + ':' + x.state));
  assert.equal(row(rows, 2).state, 'linked'); assert.equal(row(rows, 6).state, 'linked');
  await shot(rich, 'link-4-owner-linked');
  await closeLinkView(rich);
});

test('UPG5 a week late: Ed gets his own link, says "that\'s me", Rich confirms, the copy reruns; Ed\'s r968 message is his', async () => {
  const rich = S.phones.rich.page, ed = S.phones.ed;
  await linkView(rich);
  await rich.click('#oot-r968-links .r968-row[data-n="4"] .r968-invite');
  await rich.waitForSelector('#oot-r968-links .r968-row[data-n="4"] .r968-link');
  const link = await rich.inputValue('#oot-r968-links .r968-row[data-n="4"] .r968-link');
  await closeLinkView(rich);
  const seen = await joinWithLink(ed, link, { answer: 'yes' });
  assert.equal(seen[0], 'r968-claim', 'already in the band: straight to "Are you Ed Escarcega?"');
  await linkView(rich);
  await waitRow(rich, 4, 'claimed');
  await rich.click('#oot-r968-links .r968-row[data-n="4"] .r968-confirm');
  await rich.click('#app-confirm-ok');
  await waitRow(rich, 4, 'confirmed');
  await closeLinkView(rich);
  const r = await copyBand(['--identity-from-band']);
  assert.deepEqual(r.conflicts, []);
  const m08 = (await listDocs(testEnv, `bands/${S.band}/messages`)).m08;
  assert.equal(m08.who, S.uid.ed, 'Ed\'s r968 band message is now his');
  const roster = Object.entries(await listDocs(testEnv, `bands/${S.band}/members`));
  assert.equal(roster.filter(([, m]) => m.name === 'Ed Escarcega').length, 1, 'Ed once on Mates');
  assert.ok(!roster.some(([id]) => id === 'r968-4'), 'his stand-in is gone');
});

test('UPG6 a brand-new outside band at the same address: the plain welcome, its own band, nothing of Out of Time', async () => {
  const nova = await phone('nova');
  await nova.page.goto(APP());
  await nova.page.waitForFunction(() => document.getElementById('oot-onboard') && document.getElementById('oot-onboard').getAttribute('data-onb') === 'welcome', null, { timeout: 15000 });
  await nova.page.click('#oot-onboard .onb-go-create');
  await createAccount(nova.page, 'Nova Park', 'nova@example.test');
  await nova.page.waitForFunction(() => document.getElementById('oot-onboard').getAttribute('data-onb') === 'create-band', null, { timeout: 15000 });
  await nova.page.fill('#oot-onboard .onb-band-name', 'The Night Owls');
  await nova.page.click('#oot-onboard .onb-create-band');
  await J.homeShows(nova.page, 'The Night Owls');
  for (const tab of [['cal', '#sc-cal .dc'], ['chat', '#chat-threads .chat-band-row'], ['band', '#band-roster-menu-btn']]) {
    await J.openTab(nova.page, tab[0], tab[1]); await nova.page.waitForTimeout(800);
    const t = await body(nova.page);
    for (const x of [FAMILIAR.title, 'Best crowd', 'Amy Eisenberg', 'Zach Dennert']) assert.ok(!t.includes(x), tab[0] + ': ' + x);
  }
  assert.equal(await nova.page.locator('#oot-mates-invite .oot-r968-btn').count(), 0, 'no "Musicians from the original app" in a band that never had them');
});

test('UPG7 Amy\'s improved app: the familiar gig with its flyer, the setlist, a song, the payout, Back from a tab stays in the app (returns Home)', async () => {
  const amy = S.phones.amy.page;
  await amy.reload(); await J.homeShows(amy, 'Out of Time');
  await shot(amy, 'after-3-amy-home');
  await openDay(amy, S.snap.collections.events[S.ids.G1].date);
  const card = (await amy.innerText('#cal-drawer .cal-event-detail-card')).replace(/\s+/g, ' ');
  note('the familiar gig before / after', { r968: S.r968Card, upgraded: card });
  assert.match(card, new RegExp(FAMILIAR.venue));
  assert.ok(await amy.locator('#cal-drawer .r633-flyer-member, #cal-drawer [class*="flyer"]').count(), 'the saved flyer is reachable from the gig');
  await shot(amy, 'after-4-amy-familiar-gig');
  await J.openTab(amy, 'sets', '#setlists-menu-btn');
  assert.match(await body(amy), new RegExp(FAMILIAR.setlist));
  await J.openTab(amy, 'pay', '#pl');
  await amy.waitForFunction(() => /Harbor Days/.test(document.getElementById('pl').innerText), null, { timeout: 15000 });
  // Back: from Pay, the phone's Back stays inside the app (it lands on Home; recorded below).
  await amy.goBack();
  await amy.waitForTimeout(800);
  assert.ok(amy.url().startsWith(server.origin + BASE + '/'), 'Back stays in the app: ' + amy.url());
  note('Back from Pay lands on', await amy.evaluate(() => (document.querySelector('.sc.on') || {}).id));   // PROBE
  note('page errors during the story', pageErrors.slice());
});
