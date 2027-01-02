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
//    Admin reads (listDocs) check who holds a membership or a claim after a refusal (UPG3); "signed out" rules
//    probes stand for Rachel, who never gets an account in the band.
//  - INVITE-ONCE (Rich, Dec 14): every link joins one person, original-app links included. UPG3 shows the
//    refusals through the app's own used-link screen and the leader's "Not them" + new link, not by writing records.
//  - The rules run as written for starting a band: any signed-in account, up to 3 bands each, no approval.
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
import { journeys, editFromCard, editorReady } from './journeys.mjs';
import { openDb } from '../migration/store.mjs';
import { buildRepresentativeSnapshot, loadSource, OOT_TAGLINE } from '../migration/migrate-r968.mjs';
import { standInImagesDir } from '../migration/band-images.mjs';
// PHOTOS-PRIVATE: the band's pictures are fictional stand-ins (same names and sizes); the real ones are not in the
// repository (on the bandleader's PC they are in ~/oot-private/band-images, which a test machine doesn't have).
process.env.OOT_BAND_IMAGES_DIR = standInImagesDir();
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
  await page.check('#oot-onboard .onb-terms');   // TERMS-AT-SIGNUP: the one agreement box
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
    await page.click('#band-roster-menu-btn');   // Mates ⋮ → Musicians from the original app
    await page.locator('#band-roster-action-sheet .rm-r968').click();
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
  // Amy's saved preference: Light mode (Home ⋮ → Display mode).
  await J.openTab(amy, 'home', '#home-menu-btn');
  await amy.click('#home-menu-btn');
  await amy.locator('button:visible', { hasText: 'Display mode' }).click();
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

test('UPG3 invite and confirm (INVITE-ONCE): Amy says "that\'s me"; Rachel opening Amy\'s used link is refused; Ed opens Zach\'s link by mistake and says yes; Zach finds his link used; Rich says "Not them", sends Zach a new link, Zach joins and Rich confirms; the former member is listed, not claimable', async () => {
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

  // Rachel gets Amy's link forwarded. INVITE-ONCE (Rich, Dec 13/14, security first, original-app links included):
  // Amy has joined with it, so Rachel is refused at once, before making an account, with the plain used-link screen.
  const USED_TITLE = 'This invitation has already been used';
  const USED_BODY = 'It was for Out of Time, and someone has joined with it. Ask your bandleader for a new link.';
  const flat = (t) => String(t).replace(/\s+/g, ' ').trim();
  const refusedUsed = async (s, link, label) => {
    await s.page.goto(link);
    await J.waitOnb(s.page, 'invite-used');
    assert.equal(flat(await s.page.locator('#oot-onboard .onb-title').innerText()), USED_TITLE, label);
    assert.equal(flat(await s.page.locator('#oot-onboard p.onb-muted').first().innerText()), USED_BODY, label);
    assert.equal(await s.page.locator('#oot-onboard .onb-go-create, #oot-onboard .onb-join, #oot-onboard .onb-r968-yes').count(), 0, label + ': no way in through a used link');
  };
  const membersBefore = Object.keys(await listDocs(testEnv, `bands/${S.band}/memberships`)).length;
  const rachel = await phone('rachel');
  await refusedUsed(rachel, S.link.amy, 'Rachel on Amy\'s link');
  await shot(rachel.page, 'link-1b-rachel-used-link');
  await rachel.page.click('#oot-onboard .onb-mine');   // Continue: back to the start, not into the band
  await rachel.page.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return o && o.style.display !== 'none' && !/^invite/.test(o.getAttribute('data-onb')); }, null, { timeout: 15000 });
  assert.ok(!(await body(rachel.page)).includes('spare DI box'), 'Rachel sees nothing of Amy\'s');
  assert.ok(!Object.values(await listDocs(testEnv, `bands/${S.band}/memberships`)).some((m) => /Rachel/.test(m.displayName || '')), 'Rachel is not in the band');
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${S.band}/memberships`)).length, membersBefore, 'nobody joined through a used link');
  assert.equal((await listDocs(testEnv, `bands/${S.band}/r968Links`))['2'].uid, S.uid.amy, 'Amy\'s claim is still Amy\'s');
  // Ed is sent Zach's link by mistake (similar task, wrong link) and says yes.
  const ed = await phone('ed');
  await joinWithLink(ed, S.link.zach, { name: 'Ed Escarcega', email: 'ed@example.test', answer: 'yes' });
  S.uid.ed = await uidOf('Ed Escarcega');
  // A mistaken claim exposes nothing: not Jim and Zach's private thread, not on screen, not to a direct read.
  await J.openTab(ed.page, 'chat', '#chat-threads .chat-band-row');
  await ed.page.waitForTimeout(1200);
  assert.ok(!(await body(ed.page)).includes('Private: thinking'), 'Ed sees nothing of Zach\'s DMs');
  await assertFails(testEnv.authenticatedContext(S.uid.ed).firestore().collection(dmPath('r968-1', 'r968-6')).get());   // PROBE (rules)
  // Zach (r968 phone) opens his own link: Ed has used it, so it's refused the same way. He asks Rich for a new one.
  const zach = S.phones.zach;
  await refusedUsed(zach, S.link.zach, 'Zach on his own link, used by Ed');
  await shot(zach.page, 'link-1c-zach-link-used');

  // Rich's view: what needs him.
  await rich.reload(); await J.homeShows(rich, 'Out of Time');
  rows = await linkView(rich);
  note('owner view after joins', rows.map((r) => r.n + ':' + r.state + ' ' + r.text));
  assert.equal(row(rows, 2).state, 'claimed');
  assert.match(row(rows, 2).text, /Amy Eisenberg Ritz says this is them/);
  assert.doesNotMatch(row(rows, 2).text, /used by 2 accounts|Rachel/, 'one link, one account');
  assert.equal(row(rows, 6).state, 'claimed');
  assert.match(row(rows, 6).text, /Ed Escarcega says this is them/);
  assert.match(row(rows, 6).text, /Names differ: Ed Escarcega \/ Zach Dennert/);
  await shot(rich, 'link-2-owner-needs-you');
  // Confirm Amy; "Not them" for Ed-as-Zach.
  await rich.click('#oot-r968-links .r968-row[data-n="2"] .r968-confirm');
  await rich.click('#app-confirm-ok');
  await waitRow(rich, 2, 'confirmed');
  await rich.click('#oot-r968-links .r968-row[data-n="6"] .r968-reject');
  // Zach's link is used up, so the row asks for a new one (not "Copy their link", which would copy the used link).
  await waitRow(rich, 6, 'not-invited');
  await rich.waitForFunction(() => (window.__toasts || []).some((t) => /Removed\. Ed Escarcega stays in the band as themselves\./.test(t.text)), null, { timeout: 8000 });
  const z = flat(await rich.innerText('#oot-r968-links .r968-row[data-n="6"]'));
  assert.match(z, /Their link was used by Ed Escarcega · send a new one/);
  assert.equal(await rich.locator('#oot-r968-links .r968-row[data-n="6"] .r968-copy').count(), 0, 'no copying the used link');
  await shot(rich, 'link-2b-owner-not-them');
  // Ed stays in the band as himself; nothing of Zach's is his.
  assert.equal(Object.values(await listDocs(testEnv, `bands/${S.band}/memberships`)).filter((m) => m.displayName === 'Ed Escarcega' && (m.status || 'active') === 'active').length, 1, 'Ed is still in the band');
  assert.equal((await listDocs(testEnv, `bands/${S.band}/r968Links`))['6'], undefined, 'Ed\'s claim is gone');
  // Rich sends Zach a new link from the same row; Zach joins with it and says "that's me".
  S.link.zach2 = await invite(6);
  assert.notEqual(S.link.zach2, S.link.zach, 'a new link, not the used one');
  await closeLinkView(rich);
  const zSeen = await joinWithLink(zach, S.link.zach2, { name: 'Zach Dennert', email: 'zach@example.test', answer: 'yes' });
  assert.deepEqual(zSeen, ['invite', 'join', 'r968-claim']);
  assert.match(S.lastInviteText, /as Zach Dennert/);
  assert.match(S.lastClaimText, /Are you Zach Dennert\?/);
  S.uid.zach = await uidOf('Zach Dennert');
  await refusedUsed(rachel, S.link.zach2, 'the new link, once Zach has used it');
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
  // Rich, Dec 8 ("two Eds"): once confirmed, each musician shows as one person at once, before the copy reruns:
  // one card on Mates (for Rich and for a bandmate), one row in Chat, and Rich's old messages with Amy in her conversation.
  const once = (pg, sel, re) => pg.waitForFunction(([s, r]) => Array.from(document.querySelectorAll(s)).filter((c) => new RegExp(r).test(c.innerText)).length === 1, [sel, re], { timeout: 15000 })
    .catch(async (e) => { throw new Error(re + ' once in ' + sel + ': ' + JSON.stringify(await pg.locator(sel).allInnerTexts())); });
  for (const pg of [rich, S.phones.ed.page]) {
    await J.openTab(pg, 'band', '#ml .mc');
    await once(pg, '#ml .mc', 'Amy'); await once(pg, '#ml .mc', 'Zach');
  }
  assert.equal(await rich.innerText('#ml-count'), (await rich.locator('#ml .mc').count()) + ' members', 'the count matches the cards shown (no stray dash: HERO-COUNT-DASH)');
  await shot(rich, 'link-3b-mates-once');
  await J.openTab(rich, 'chat', '#chat-threads .chat-band-row');
  await once(rich, '#chat-threads .chat-member-row', 'Amy');
  await J.openDm(rich, 'Amy');
  await rich.waitForFunction(() => /spare DI box/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  await shot(rich, 'link-3c-dm-with-amy-history');
  await J.closeOverlays(rich);
});

test('UPG4 the copy reruns with Rich\'s confirmed links: Amy and Zach find their direct messages; Ed (in the band) and Rachel (refused, signed out) still see none of them; Mates shows each musician once', async () => {
  const r = await copyBand(['--identity-from-band']);
  assert.deepEqual(r.conflicts, [], 'nothing the band changed is overwritten');
  const dmDocs = []; for (const d of await openDb(PROJECT_ID).collectionGroup('messages').get().then((q) => q.docs)) if (d.ref.path.includes('/dms/')) dmDocs.push(d.ref.path);
  note('direct-message threads after the copy', dmDocs.map((p) => p.split('/').slice(3, 4)[0] + '/' + p.split('/').pop()));
  const amy = S.phones.amy.page, zach = S.phones.zach.page, ed = S.phones.ed.page, rachel = S.phones.rachel.page;
  for (const p of [amy, zach, ed]) { await p.reload(); await J.homeShows(p, 'Out of Time'); }
  await rachel.reload();   // Rachel has no account in the band: her phone is on the start screen
  await J.openDm(amy, 'Rich Escarcega');
  await amy.waitForFunction(() => /spare DI box/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  await shot(amy, 'after-2-amy-dm-with-rich');
  await J.openDm(zach, 'Jim Loughrie');
  await zach.waitForFunction(() => /Private: thinking/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  await assertSucceeds(testEnv.authenticatedContext(S.uid.zach).firestore().collection(dmPath('r968-1', S.uid.zach)).get());   // PROBE (rules)
  for (const [who, ctx] of [['ed', testEnv.authenticatedContext(S.uid.ed)], ['rachel (signed out)', testEnv.unauthenticatedContext()]]) {
    await assertFails(ctx.firestore().collection(dmPath('r968-1', S.uid.zach)).get(), who);   // PROBE (rules)
    await assertFails(ctx.firestore().collection(dmPath(S.uid.amy, S.uid.rich)).get(), who);
  }
  await J.openTab(ed, 'chat', '#chat-threads .chat-band-row'); await rachel.waitForTimeout(1000);
  for (const p of [ed, rachel]) { await p.waitForTimeout(1000); const t = await body(p); assert.ok(!t.includes('Private: thinking') && !t.includes('spare DI box'), 'no one else\'s DMs'); }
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

test('UPG6 a brand-new outside band at the same address: starts its band with no approval, up to 3 bands, and sees nothing of Out of Time', async () => {
  const nova = await phone('nova');
  await nova.page.goto(APP());
  await nova.page.waitForFunction(() => document.getElementById('oot-onboard') && document.getElementById('oot-onboard').getAttribute('data-onb') === 'welcome', null, { timeout: 15000 });
  await nova.page.click('#oot-onboard .onb-go-create');
  await createAccount(nova.page, 'Nova Park', 'nova@example.test');
  await nova.page.waitForFunction(() => document.getElementById('oot-onboard').getAttribute('data-onb') === 'create-band', null, { timeout: 15000 });
  // Nobody approves anything: Nova's first tap on Create my band makes her band.
  const bandsBefore = Object.keys(await listDocs(testEnv, 'bands')).length;
  await nova.page.fill('#oot-onboard .onb-band-name', 'The Night Owls');
  await nova.page.click('#oot-onboard .onb-create-band');
  await J.homeShows(nova.page, 'The Night Owls');
  assert.equal(Object.keys(await listDocs(testEnv, 'bands')).length, bandsBefore + 1, 'one band was made');
  // Two more bands from Home ⋮ → Create another band; a fourth gets the plain cap message and nothing is made.
  const another = async () => {
    await J.openTab(nova.page, 'home', '#home-menu-btn');
    await nova.page.click('#home-menu-btn');
    await nova.page.locator('button:visible', { hasText: 'Create another band' }).click();
    await J.waitOnb(nova.page, 'create-band');
  };
  for (const name of ['Owl Hours Duo', 'Owl Hours Trio']) {
    await another();
    await nova.page.fill('#oot-onboard .onb-band-name', name);
    await nova.page.click('#oot-onboard .onb-create-band');
    await J.homeShows(nova.page, name);
  }
  await another();
  await nova.page.fill('#oot-onboard .onb-band-name', 'One Too Many');
  await nova.page.click('#oot-onboard .onb-create-band');
  await J.waitOnb(nova.page, 'band-cap');
  const cap = await nova.page.innerText('#oot-onboard');
  assert.match(cap, /You've started 3 bands/);
  assert.match(cap, /Each account can start up to 3 bands for now/);
  assert.doesNotMatch(cap, /invitation for now|private rollout|approve/i);
  assert.equal(Object.keys(await listDocs(testEnv, 'bands')).length, bandsBefore + 3, 'no fourth band');
  await shot(nova.page, 'after-6-band-cap');
  await nova.page.click('#oot-onboard .onb-x');
  await J.switchBand(nova.page, 'The Night Owls');
  assert.ok(!(await body(nova.page)).includes(FAMILIAR.title), 'nothing of Out of Time');
  for (const tab of [['cal', '#sc-cal .dc'], ['chat', '#chat-threads .chat-band-row'], ['band', '#band-roster-menu-btn']]) {
    await J.openTab(nova.page, tab[0], tab[1]); await nova.page.waitForTimeout(800);
    const t = await body(nova.page);
    for (const x of [FAMILIAR.title, 'Best crowd', 'Amy Eisenberg', 'Zach Dennert']) assert.ok(!t.includes(x), tab[0] + ': ' + x);
  }
  await nova.page.click('#band-roster-menu-btn');
  assert.equal(await nova.page.locator('#band-roster-action-sheet .rm-r968').count(), 0, 'no "Musicians from the original app" in a band that never had them');
  assert.equal(await nova.page.locator('#oot-mates-invite .oot-invite-btn').count(), 1, 'a brand-new band gets the first-bandmate panel');
  await nova.page.click('#band-roster-action-sheet .songs-sheet-x');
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
  await J.openPayLog(amy);
  await amy.waitForFunction(() => /Harbor Days/.test(document.getElementById('pl').innerText), null, { timeout: 15000 });
  await J.closePayLog(amy);
  // Back: from Pay, the phone's Back stays inside the app (it lands on Home; recorded below).
  await amy.goBack();
  await amy.waitForTimeout(800);
  assert.ok(amy.url().startsWith(server.origin + BASE + '/'), 'Back stays in the app: ' + amy.url());
  note('Back from Pay lands on', await amy.evaluate(() => (document.querySelector('.sc.on') || {}).id));   // PROBE
  note('page errors during the story', pageErrors.slice());
});

test('UPG8 song suggestions on the upgraded band: Rachel\'s r968 suggestion with its votes; Amy suggests one with a recording; Amy and Zach vote at the same moment; Rich accepts it from two devices at once — one song; into the rehearsal with a cue; Amy sees it', async () => {
  const amy = S.phones.amy.page, zach = S.phones.zach.page, rich = S.phones.rich.page;
  const openSugg = async (page) => {
    if (await page.locator('#oot-sugg .sg-card').count()) return;
    await J.openTab(page, 'songs', '#songs-menu-btn');
    await page.click('#songs-menu-btn');
    await page.locator('.ss-sugg').click();
    await page.waitForSelector('#oot-sugg .sg-card');
  };
  const rowOf = (page, title) => page.locator('#oot-sugg .sg-row', { has: page.locator('.sg-t', { hasText: title }) });
  for (const p of [amy, zach, rich]) { await p.reload(); await J.homeShows(p, 'Out of Time'); }
  await openSugg(amy);
  const moon = rowOf(amy, 'Harbor Moon');
  await moon.waitFor();
  assert.match(await moon.innerText(), /Suggested by Rachel Cervantes — “Good closer\?”/);
  assert.match(await moon.locator('.sg-yes').innerText(), /👍 3/, 'r968\'s three votes came across');
  await shot(amy, 'sugg-1-amy-list');
  // Amy suggests a song with a reference recording.
  await amy.click('#oot-sugg .sg-new');
  await amy.fill('#oot-sugg .sg-title', 'Northbound Train');
  await amy.fill('#oot-sugg .sg-artist', 'Mira Holt');
  await amy.fill('#oot-sugg .sg-find', 'https://www.youtube.com/watch?v=northDemo1');
  await amy.fill('#oot-sugg .sg-note', 'Opener?');
  await amy.click('#oot-sugg .sg-save');
  await rowOf(amy, 'Northbound Train').waitFor();
  assert.match(await rowOf(amy, 'Northbound Train').locator('.sg-yes').innerText(), /👍 1/, 'her own yes');
  // Amy and Zach vote on Harbor Moon at the same moment: both count.
  await openSugg(zach);
  await rowOf(zach, 'Harbor Moon').waitFor();
  await Promise.all([rowOf(amy, 'Harbor Moon').locator('.sg-yes').click(), rowOf(zach, 'Harbor Moon').locator('.sg-yes').click()]);
  await amy.waitForFunction(() => [...document.querySelectorAll('#oot-sugg .sg-row')].some((r) => /Harbor Moon/.test(r.innerText) && /👍 5/.test(r.querySelector('.sg-yes').innerText)), null, { timeout: 10000 });
  // Zach votes no on Northbound Train, then changes his mind (only his own vote moves).
  await rowOf(zach, 'Northbound Train').locator('.sg-no').click();
  await zach.waitForFunction(() => [...document.querySelectorAll('#oot-sugg .sg-row')].some((r) => /Northbound Train/.test(r.innerText) && /👎 1/.test(r.querySelector('.sg-no').innerText)));
  await rowOf(zach, 'Northbound Train').locator('.sg-yes').click();
  await zach.waitForFunction(() => [...document.querySelectorAll('#oot-sugg .sg-row')].some((r) => /Northbound Train/.test(r.innerText) && /👍 2/.test(r.querySelector('.sg-yes').innerText) && /👎 0/.test(r.querySelector('.sg-no').innerText)));
  assert.equal(await rowOf(zach, 'Northbound Train').locator('.sg-accept').count(), 0, 'musicians don\'t accept');
  // Rich, on his phone and his laptop, taps Accept on both at the same moment.
  const laptop = await phone('rich-laptop');
  await laptop.page.goto(APP());
  await laptop.page.waitForFunction(() => document.getElementById('oot-onboard') && document.getElementById('oot-onboard').getAttribute('data-onb') === 'welcome', null, { timeout: 15000 });
  await laptop.page.click('#oot-onboard .onb-go-signin');
  await laptop.page.fill('#oot-onboard .onb-email', 'rich@example.test');
  await laptop.page.fill('#oot-onboard .onb-password', PW);
  await laptop.page.click('#oot-onboard .onb-submit');
  await J.homeShows(laptop.page, 'Out of Time');
  await openSugg(rich); await openSugg(laptop.page);
  await rowOf(rich, 'Northbound Train').waitFor(); await rowOf(laptop.page, 'Northbound Train').waitFor();
  await Promise.all([rowOf(rich, 'Northbound Train').locator('.sg-accept').click(), rowOf(laptop.page, 'Northbound Train').locator('.sg-accept').click()]);
  for (const p of [rich, laptop.page]) await p.waitForSelector('#song-info-modal.on #si-facts', { timeout: 15000 }).catch(async (e) => { throw new Error('no Song details: ' + JSON.stringify(await p.evaluate(() => window.__toasts.map((t) => t.text).slice(-4))) + ' ' + JSON.stringify(pageErrors.slice(-3))); });
  const lib = Object.values(await listDocs(testEnv, `bands/${S.band}/library`)).filter((x) => x.title === 'Northbound Train');
  assert.equal(lib.length, 1, 'one song, not two');
  assert.equal(lib[0].yt, 'https://www.youtube.com/watch?v=northDemo1', 'the reference recording came along');
  const toasts = (await rich.evaluate(() => window.__toasts.map((t) => t.text))).concat(await laptop.page.evaluate(() => window.__toasts.map((t) => t.text)));
  note('accept toasts on the two devices', toasts.filter((t) => /Songs/.test(t)));
  // Into the rehearsal with a cue (Song details → Add to rehearsal…).
  await rich.click('#song-info-modal .sd-add-reh');
  await rich.waitForSelector('#oot-song-pick .sp-row');
  await rich.fill('#oot-song-pick .sp-cue', 'Work out the harmonies');
  await rich.locator('#oot-song-pick .sp-row').first().click();
  await rich.click('#oot-song-pick .sp-add');   // ADD-DRAWER: nothing is written until Add
  await rich.waitForFunction(() => (window.__toasts || []).some((t) => /^Added to .*Work out the harmonies/.test(t.text)), null, { timeout: 10000 });
  // Amy: the rehearsal shows Northbound Train with Rich's cue.
  await rich.locator('#song-info-modal.on [aria-label="Close song details"]').first().click();
  const reh = Object.values(S.snap.collections.events).find((e) => e.type === 'rehearsal');
  if (await amy.locator('#oot-sugg .sg-close').count()) await amy.click('#oot-sugg .sg-close');
  await openDay(amy, reh.date);
  await amy.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click();
  await amy.waitForFunction(() => /Northbound Train[\s\S]*Work out the harmonies/.test((document.querySelector('#gig-detail-modal.on') || {}).innerText || ''), null, { timeout: 15000 });
  await shot(amy, 'sugg-2-amy-rehearsal-cue');
  // The suggestion list shows it accepted, for everyone.
  await J.closeOverlays(amy);
  await openSugg(zach);
  // Accepted songs leave Pending for History.
  await zach.click('#oot-sugg .sg-tabs button[data-v="history"]');
  await zach.waitForFunction(() => [...document.querySelectorAll('#oot-sugg .sg-row')].some((r) => /Northbound Train/.test(r.innerText) && r.getAttribute('data-status') === 'accepted'));
  await zach.click('#oot-sugg .sg-close');
  await laptop.ctx.close(); delete S.phones['rich-laptop'];
});

test('UPG9 announcements: r968\'s active one is on Zach\'s Home with its author, already dismissed for Amy; Zach hides it and finds it again; Rich posts a new one; Home vs Chat compared at Galaxy width', async () => {
  const amy = S.phones.amy.page, zach = S.phones.zach.page, rich = S.phones.rich.page;
  for (const p of [amy, zach]) { await p.reload(); await J.homeShows(p, 'Out of Time'); }
  await zach.waitForSelector('#announce-card .ann-b-card', { timeout: 15000 });
  assert.match(await zach.innerText('#announce-card'), /Rich Escarcega ·[\s\S]*New merch shirts arrive next week/);
  await shot(zach, 'ann-1-home-zach');
  assert.equal(await amy.locator('#announce-card .ann-b-card').count(), 0, 'Amy dismissed it in r968: not back as new');
  // Zach hides it; finds it in Home ⋮ → Announcements; puts it back.
  await zach.click('#announce-card .ann-b-x');
  await zach.waitForFunction(() => !document.querySelector('#announce-card .ann-b-card'));
  await J.openTab(zach, 'home', '#home-menu-btn');
  await zach.click('#home-menu-btn');
  await zach.locator('button:visible, div[role="menuitem"]:visible', { hasText: 'Announcements' }).first().click();
  await zach.click('#oot-ann .ann-hidden > summary');
  await zach.waitForSelector('#oot-ann .ann-row[data-state="dismissed"]');
  await zach.click('#oot-ann .ann-row[data-state="dismissed"] .ann-show');
  await zach.waitForSelector('#oot-ann .ann-row[data-state="showing"]');
  await zach.click('#oot-ann .ann-close');
  await zach.waitForSelector('#announce-card .ann-b-card');
  assert.equal(await zach.locator('#oot-ann .ann-new').count(), 0, 'musicians don\'t post');
  // Rich posts a new one: on everyone's Home with his name.
  await J.openTab(rich, 'home', '#home-menu-btn');
  await rich.click('#home-menu-btn');
  await rich.locator('button:visible, div[role="menuitem"]:visible', { hasText: 'Announcements' }).first().click();
  await rich.click('#oot-ann .ann-composer > summary');
  await rich.fill('#oot-ann .ann-new', 'Load-in moves to 5:30 on Saturday');
  await rich.click('#oot-ann .ann-post');
  await rich.locator('#oot-ann .ann-row', { hasText: 'Load-in moves to 5:30 on Saturday' }).waitFor();
  await rich.click('#oot-ann .ann-close');
  for (const p of [amy, zach]) await p.waitForFunction(() => /Rich Escarcega[\s\S]*Load-in moves to 5:30 on Saturday/.test((document.getElementById('announce-card') || {}).innerText || ''), null, { timeout: 15000 });
  assert.match(await amy.innerText('#announce-card'), /\+1 more|Load-in/);
  await shot(amy, 'ann-2-home-amy-new');
  // The same announcement pinned in band chat (the compared option; a page setting, not the default).
  await zach.goto(APP() + '?annPlace=chat');
  await J.homeShows(zach, 'Out of Time');
  assert.equal(await zach.locator('#announce-card .ann-b-card').count(), 0, 'chat option: not on Home');
  await J.openBandChat(zach);
  await zach.waitForSelector('#oot-ann-pin .ann-b-card', { timeout: 15000 });
  await shot(zach, 'ann-3-chat-pinned-zach');
  await zach.goto(APP());
  await J.homeShows(zach, 'Out of Time');
});

test('UPG11 one story on the upgraded band (Amy, then Zach): the familiar gig → its saved r968 flyer (View, not Update) → its setlist → a song\'s details and practice recording → into the rehearsal with a cue → Zach sees it → the Harbor Days payout and who got what; Back returns at each step', async () => {
  const amy = S.phones.amy.page, zach = S.phones.zach.page;
  const back = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(700); };
  for (const p of [amy, zach]) { await p.reload(); await J.homeShows(p, 'Out of Time'); }
  const G1 = S.ids.G1, gigDate = S.snap.collections.events[G1].date;
  await openDay(amy, gigDate);
  // The saved r968 flyer: a musician views it (the gig hasn't changed since it was made: View, not Update).
  await amy.waitForSelector('#cal-drawer .r633-flyer-member:visible', { timeout: 15000 });
  assert.match(await amy.innerText('#cal-drawer .r633-flyer-member'), /VIEW FLYER/i);
  await amy.click('#cal-drawer .r633-flyer-member');
  await amy.waitForSelector('#oot-flyer[data-view="saved"] .fly-saved-img');
  // Request 277: every band has Send feedback, so a musician's saved flyer has a ⋮ holding only that, never Edit.
  await amy.getByRole('button', { name: 'Flyer options' }).click();
  const amyFly = amy.locator('.cal-ev-menu[data-for="saved-flyer"]');
  await amyFly.locator('.oot-fb-entry').waitFor({ state: 'visible' });
  assert.equal(await amyFly.locator('.fly-edit').count(), 0, 'no edit menu for a musician');
  await amy.mouse.click(6, 6);   // a tap outside the menu closes it
  await amyFly.waitFor({ state: 'hidden', timeout: 5000 });
  await shot(amy, 'story-1-amy-saved-flyer');
  await amy.click('#oot-flyer .fly-close');
  // Its setlist → a song → Song details (key, BPM, practice recording); Back returns to the setlist.
  await amy.click('#cal-drawer .r633-setlist-pill');
  await amy.waitForSelector('#sll .setlist-expanded-song', { timeout: 15000 });
  const first = amy.locator('#sll .setlist-expanded-song').first();
  const title = (await first.getAttribute('data-title')) || '';
  await first.locator('.setlist-expanded-info').click();
  await amy.waitForSelector('#song-info-modal.on #si-facts');
  const practice = await amy.isVisible('#song-info-modal .sd-practice') ? 'available' : 'none on record';
  note('the setlist song and its practice recording', { title, practice });
  await shot(amy, 'story-2-amy-song-details');
  // Into the rehearsal with a cue, from Song details.
  await amy.click('#song-info-modal .sd-add-reh');
  await amy.waitForSelector('#oot-song-pick .sp-row');
  await amy.fill('#oot-song-pick .sp-cue', 'Count it in slower');
  await amy.locator('#oot-song-pick .sp-row').first().click();
  await amy.click('#oot-song-pick .sp-add');   // ADD-DRAWER: nothing is written until Add
  await amy.waitForFunction(() => (window.__toasts || []).some((t) => /Count it in slower/.test(t.text)), null, { timeout: 10000 });
  await back(amy);
  await amy.waitForFunction(() => !document.querySelector('#song-info-modal.on') && !!document.querySelector('#sll .setlist-expanded-song'), null, { timeout: 5000 });
  // Zach: the rehearsal shows the song and Amy's cue.
  const reh = Object.values(S.snap.collections.events).find((e) => e.type === 'rehearsal');
  await openDay(zach, reh.date);
  await zach.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click();
  await zach.waitForFunction((t) => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\\s\\S]*Count it in slower').test((document.querySelector('#gig-detail-modal.on') || {}).innerText || ''), title, { timeout: 15000 });
  await shot(zach, 'story-3-zach-rehearsal-cue');
  await J.closeOverlays(zach);
  // The historical payout: Harbor Days, the split r968 showed, who got what.
  await J.openPayLog(amy);
  await amy.locator('#pl .pay-log-row', { hasText: 'Harbor Days' }).first().click();
  await amy.waitForSelector('#oot-pay-split');
  const split = (await amy.innerText('#oot-pay-split')).replace(/\s+/g, ' ');
  note('Harbor Days split', split.slice(0, 300));
  assert.match(split, /Amy Eisenberg Ritz/, 'Amy is in the split under her own account');
  await shot(amy, 'story-4-amy-payout');
  await amy.click('#oot-pay-split .ps-close');
});

test('UPG10 rollback after new work: Zach posts in chat, Rich moves the familiar gig and renames its setlist; a stale r968 page edits the same gig; the recovery report shows what goes back, the conflict Rich must decide and what would be lost; the back-port; r968 reopened shows the band\'s work', async () => {
  const amy = S.phones.amy.page, zach = S.phones.zach.page, rich = S.phones.rich.page;
  for (const p of [amy, zach, rich]) { await p.reload(); await J.homeShows(p, 'Out of Time'); }
  // 1. Zach posts in band chat.
  await J.openBandChat(zach);
  await zach.fill('#cin', 'See you at load-in, all');
  await zach.click('#send-btn');
  await zach.waitForFunction(() => /See you at load-in, all/.test(document.getElementById('cmsgs').innerText));
  // 2. Rich moves the familiar gig a week later.
  const G1 = S.ids.G1, gigDate = S.snap.collections.events[G1].date;
  await openDay(rich, gigDate);
  await editFromCard(rich);
  await rich.waitForSelector('#gig-detail-modal.on #gd-date'); await editorReady(rich);
  const moved = new Date(gigDate + 'T12:00:00'); moved.setDate(moved.getDate() + 7);
  const movedKey = moved.getFullYear() + '-' + String(moved.getMonth() + 1).padStart(2, '0') + '-' + String(moved.getDate()).padStart(2, '0');
  await rich.fill('#gd-date', movedKey);
  await rich.click('#gig-detail-modal #r366-gig-save');
  await rich.waitForSelector('#oot-edit-review .er-quiet', { timeout: 15000 });
  await rich.click('#oot-edit-review .er-quiet');
  await rich.waitForTimeout(1000);
  // 3. Rich renames the gig's setlist (Out of Time keeps setlists to owners and admins: SETLIST-MEMBER-EDIT).
  await J.openTab(rich, 'sets', '#setlists-menu-btn');
  const card = rich.locator('#sll .slc', { hasText: FAMILIAR.setlist }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await rich.locator('.setlist-expanded-kebab').first().click();
  await rich.locator('button.songs-sheet-btn', { hasText: 'Rename setlist' }).click();
  await rich.waitForSelector('#app-prompt', { state: 'visible' });
  await rich.fill('#app-prompt-input', FAMILIAR.setlist + ' (final)');
  await rich.click('#app-prompt-ok');
  await rich.waitForSelector(`#sll .slc:has-text("${FAMILIAR.setlist} (final)")`);
  // 4. SEEDED (stands in for a phone still running the r968 page after the final copy): r968 changes the same gig's
  //    set time, and Jim posts in r968's chat.
  const db = openDb(PROJECT_ID);
  await db.doc('events/' + G1).set({ ...S.snap.collections.events[G1], settime: '9:00 PM' });
  const { Timestamp } = await import('../migration/store.mjs');
  await db.doc('messages/m99').set({ who: 1, to: 'band', txt: 'Can someone grab the banner?', ts: Timestamp.now(), time: '6:00 PM', day: 'Today' });
  // 5. The recovery report (reads only), then the back-port (isolated copy).
  const out = path.join(WORK, 'recovery');
  const tool = (cmd) => new Promise((resolve) => { const p = spawn(process.execPath, [path.join(REPO_ROOT, 'workspace-proof', 'migration', 'recover-r968.mjs'), cmd, '--project', PROJECT_ID, '--band', S.band, '--manifest', path.join(WORK, 'manifest.json'), '--final', path.join(WORK, 'export.json'), '--out', out], { env: process.env }); let o = '', e = ''; p.stdout.on('data', (b) => { o += b; }); p.stderr.on('data', (b) => { e += b; }); p.on('close', (code) => resolve({ code, o, e })); });
  const rep = await tool('report');
  assert.equal(rep.code, 0, rep.e);
  const plan = JSON.parse(fs.readFileSync(path.join(out, 'recovery.json'), 'utf8'));
  note('recovery counts', plan.counts);
  assert.ok(plan.conflicts.some((c) => c.r968 === 'events/' + G1), 'the moved gig is a conflict: r968 changed it too');
  assert.ok(plan.backport.some((b) => b.path.startsWith('messages/') && b.data.txt === 'See you at load-in, all' && b.data.who === 6), 'Zach\'s message goes back as r968 member 6');
  assert.ok(plan.backport.some((b) => b.path === 'setlists/' + S.ids.S1 && b.data.name === FAMILIAR.setlist + ' (final)'), 'the renamed setlist goes back');
  assert.ok(plan.lateR968.some((l) => l.path === 'messages/m99'), 'Jim\'s late r968 message is listed (not in the band)');
  assert.ok(plan.lost.some((l) => /suggestion/.test(l.why)), 'song suggestions accepted in the new app are listed as lost');
  assert.ok(plan.lost.some((l) => /announcement/.test(l.why)), 'announcements are listed as lost');
  assert.ok(plan.payouts.length >= 1);
  const md = fs.readFileSync(path.join(out, 'recovery.md'), 'utf8');
  fs.writeFileSync(path.join(OUT, 'recovery-report.md'), md);
  assert.match(md, /Rich must decide \(conflicts\):\*\* 1/);
  const ap = await tool('apply');
  assert.equal(ap.code, 0, ap.e);
  assert.equal((await db.doc('events/' + G1).get()).data().settime, '9:00 PM', 'the conflict is not written: r968\'s late edit stays until Rich decides');
  assert.equal((await db.doc('setlists/' + S.ids.S1).get()).data().name, FAMILIAR.setlist + ' (final)');
  // 6. The original app reopened at the same address: Zach sees the band's chat message and the renamed setlist.
  server.useBuild(R968);
  const old = await phone('zach-r968-again');
  await r968TapName(old, 'Zach Dennert');
  await J.openBandChat(old.page);
  await old.page.waitForFunction(() => /See you at load-in, all/.test(document.getElementById('cmsgs').innerText) && /Can someone grab the banner/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  await J.openTab(old.page, 'sets', '#setlists-menu-btn');
  assert.match(await old.page.innerText('#sll'), new RegExp(FAMILIAR.setlist.replace(/[()]/g, '.') + ' \\(final\\)'));
  await shot(old.page, 'recovery-r968-reopened-sets');
  server.useBuild(UPGRADE);
});
