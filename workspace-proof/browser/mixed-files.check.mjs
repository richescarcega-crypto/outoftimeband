// FILES-MIXED: just after an update, a phone can hold some files from before it and some from after. This takes two commits,
// finds the app files that differ, and opens the app with each one swapped, both ways: everything new with one file still
// the old one, and everything old with one file already new. For each, as a person would meet it:
//   signed in (the band opens, and every tab) · signed out (Welcome, then signing in) · a new account and its first band ·
//   joining from an invitation link · an account that hasn't agreed to the Terms yet.
// Anything that gets stuck, and any uncaught error on the page, fails.
//
// Run it with scripts/mix-check.mjs (usage there). It needs two commits, so it isn't in the everyday list.
// SHORTCUTS a customer can't take: the test server hands out the mixed files; the Terms account is made straight in the
// Auth emulator (an account from before the sign-up box). Made-up people, local emulators. The database rules are this folder's.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT, TEST_PASSWORD } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, createUser, readDoc, uidForEmail } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const git = (...a) => execFileSync('git', ['-C', REPO_ROOT, ...a], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
const commit = (r) => git('rev-parse', '--verify', r + '^{commit}').trim();
const NEW = commit(process.env.OOT_MIX_NEW || 'HEAD');
const OLD = commit(process.env.OOT_MIX_OLD || JSON.parse(git('show', NEW + ':production/publish-request.json')).sha);   // what was live when NEW was made
const APP = ['index.html', 'js', 'css'];
const differ = (...revs) => git('diff', '--name-only', '--no-renames', ...revs, '--', ...APP).split('\n').filter((f) => /\.(html|js|css)$/.test(f));
const all = differ(OLD, NEW), only = (process.env.OOT_MIX_ONLY || '').split(',').filter(Boolean);
for (const f of only) if (!all.includes(f)) throw new Error(f + ' is the same in both commits. Changed: ' + all.join(', '));
const files = only.length ? only : all;
const cache = new Map();
const at = (rev, f) => { const k = rev + ':' + f; if (!cache.has(k)) { let t = null; try { t = git('show', k); } catch { /* not in that commit */ } cache.set(k, t); } return cache.get(k); };
// The files on disk that aren't the new commit's are served from it too, so the two commits are all that is tested.
const disk = differ(NEW);
/** The app as `base`, with `swapped` (or nothing) from the other commit. */
function build(base, swapped) {
  const from = (f) => at(f === swapped ? (base === NEW ? OLD : NEW) : all.includes(f) ? base : NEW, f), out = {};
  for (const f of new Set([...all, ...disk])) if (f !== 'index.html') out['/' + f] = from(f);
  return { html: from('index.html'), files: out };
}

const BAND = 'Mixed Files Band', PAT = 'pat@mix.example.test';
let testEnv, server, browser, pat, n = 0;
const J = journeys(() => server);
before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  console.error(`# MIX ${OLD.slice(0, 8)} -> ${NEW.slice(0, 8)}: ${files.join(', ') || 'no app file differs'}`);
  testEnv = await initTestEnv(); await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch(); configureHarness({ browser, origin: server.origin, accountsBuild: true });
  server.useBuild(build(OLD)); pat = await J.phone('mix-pat'); await J.startBand(pat, 'Pat Lane', PAT, BAND);   // a leader who was here before the update
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

const showing = (page) => page.evaluate(() => { const o = document.getElementById('oot-onboard'), on = o && o.style.display !== 'none'; return (on ? o.getAttribute('data-onb') + ': ' + o.innerText : 'the app: ' + document.body.innerText).replace(/\s+/g, ' ').slice(0, 400); }).catch((e) => 'nothing: ' + e.message);
const SITUATIONS = {
  'signed in': async (who, link, phone) => {
    const p = pat.page; await p.goto(J.appUrl()); await J.homeShows(p, BAND); await p.locator('#oot-splash').waitFor({ state: 'hidden', timeout: 15000 });
    const tabs = await p.$$eval('[id^="tb-"]', (b) => b.filter((x) => x.offsetParent).map((x) => x.id.slice(3))); assert.ok(tabs.length > 4, tabs.join());
    for (const t of tabs) { await p.click('#tb-' + t); await p.waitForSelector('#sc-' + t + '.on', { timeout: 8000 }); }
    return p;
  },
  'signed out': async (who, link, phone) => {
    const p = (await phone()).page; await p.goto(J.appUrl()); await J.waitOnb(p, 'welcome'); await p.click('#oot-onboard .onb-go-signin'); await J.waitOnb(p, 'sign-in');
    await p.fill('#oot-onboard .onb-email', PAT); await p.fill('#oot-onboard .onb-password', PW); await p.click('#oot-onboard .onb-submit'); await J.homeShows(p, BAND);
  },
  'new account': async (who, link, phone) => {
    const s = await phone(); await J.startBand(s, 'Nell Ash', who, 'Band ' + n);
    assert.ok((await readDoc(testEnv, 'users/' + await uidForEmail(who, PW))).termsV, 'the agreement is stored');
  },
  'invitation link': async (who, link, phone) => { await J.join(await phone(), link, 'Sam Reed', who, BAND); },
  'Terms not agreed yet': async (who, link, phone) => {
    await createUser(who); const p = (await phone()).page; await p.goto(J.appUrl()); await J.waitOnb(p, 'welcome'); await p.click('#oot-onboard .onb-go-signin'); await J.waitOnb(p, 'sign-in');
    await p.fill('#oot-onboard .onb-email', who); await p.fill('#oot-onboard .onb-password', TEST_PASSWORD); await p.click('#oot-onboard .onb-submit'); await J.waitOnb(p, 'terms');
    assert.match(await p.innerText('#oot-onboard'), /Please read and agree/, 'its ordinary words'); await p.click('#oot-onboard .onb-terms-agree'); await J.waitOnb(p, 'create-band');
    assert.ok((await readDoc(testEnv, 'users/' + await uidForEmail(who))).termsV, 'the agreement is stored');
  }
};

async function opens(name, b) {
  n++; server.useBuild(build(OLD)); await pat.page.goto(J.appUrl()); await J.homeShows(pat.page, BAND); const link = await J.inviteLink(pat.page);
  const wrong = []; server.useBuild(b); pageErrors.length = 0;
  for (const [what, go] of Object.entries(SITUATIONS)) {
    const label = 'mix' + n + '-' + Object.keys(SITUATIONS).indexOf(what), mine = []; let page = what === 'signed in' ? pat.page : null;
    try { await go(label + '@mix.example.test', link, async () => { const s = await J.phone(label); mine.push(s); page = s.page; return s; }); await page.waitForTimeout(400); }
    catch (e) { wrong.push(what + ': ' + String(e.message).split('\n')[0] + '\n      on screen: ' + (page ? await showing(page) : 'no page')); }
    for (const e of new Set(pageErrors.splice(0))) wrong.push(what + ': page error ' + e);
    for (const s of mine) await s.ctx.close();
  }
  assert.deepEqual(wrong, [], name + '\n    ' + wrong.join('\n    '));
}

const LIMIT = { timeout: 300000 };
// First each version by itself: a fault there isn't the mixture's.
test('MIX all files from ' + OLD.slice(0, 8), LIMIT, () => opens('all old', build(OLD)));
test('MIX all files from ' + NEW.slice(0, 8), LIMIT, () => opens('all new', build(NEW)));
for (const f of files) {
  test('MIX all new, but ' + f + (at(OLD, f) === null ? ' did not come' : ' is the old one'), LIMIT, () => opens(f, build(NEW, f)));
  // A file the old page never asks for can't meet it.
  if (at(OLD, f) !== null) test('MIX all old, but ' + f + (at(NEW, f) === null ? ' is gone' : ' is the new one'), LIMIT, () => opens(f, build(OLD, f)));
}
