// DB-CRASH: the suite's own rule for a crash of the database library (db-crash-rule.mjs), shown passing and failing.
// Each case is a small test run of its own (this same file, with OOT_CRASH_CASE set), in which the real crash happens on a
// page whose test expects nothing; what that run reports is checked here.
//
// Shortcuts a person can't take: the crash is caused (real-crash.mjs); in the failing cases the app is served with its
// recovery broken on purpose; the accounts are the emulator's. Fictional people only.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { realCrash, quietCrash } from './real-crash.mjs';

const GUARD = fs.readFileSync(path.join(REPO_ROOT, 'js/oot-db-guard.js'), 'utf8');
const swap = (a, b) => { assert.equal(GUARD.split(a).length, 2, 'once in js/oot-db-guard.js: ' + a); return GUARD.replace(a, b); };
const SAY = "document.getElementById('cin').value = 'Soundcheck at five'; document.getElementById('send-btn').click();";
// at: 'sign-up' (Create my band is showing) or 'chat' (a message is being sent). guard: the recovery code served; none: the
// app's own. says: why the rule fails it; none: it passes. other: the test's own "no page errors" fails for another error.
const CASES = {
  'sign-up': { at: 'sign-up' },
  'sign-up, the quiet kind': { at: 'sign-up', how: quietCrash },
  'a message being sent': { at: 'chat' },
  'closed by the test at once': { at: 'chat', close: true },
  'another page error as well': { at: 'sign-up', other: /something of our own/ },
  'no recovery code': { at: 'sign-up', guard: () => '', says: /^this page has no recovery code$/ },
  'never loads again': { at: 'chat', guard: () => swap('    root.location.reload();\n    setTimeout(', '    return;\n    setTimeout('), says: /^it did not load again by itself, 20 s after the crash$/ },
  'waits for a tap': { at: 'chat', guard: () => swap('if (free()) leave();', 'if (wanted) leave();'), says: /^it waits for a tap on Reconnect, 20 s after the crash$/ },
  'loads again but stays cut off': { at: 'sign-up', guard: () => GUARD + "\nif (sessionStorage.getItem('oot_db_resume')) document.addEventListener('DOMContentLoaded', function () { firebase.firestore().disableNetwork(); });", says: /^the server does not answer a new listener there, 20 s after the crash$/ },
  'loses the save and says it is saved': { at: 'chat', guard: () => swap('return todo.again.reduce(', 'return [].reduce('), says: /^a save that was waiting is not on the server: bands\/[^/]+\/messages\/\S+, 20 s after the crash$/ },
  'asks for no reason': { at: 'chat', guard: () => swap('check: (left && left.check) || why()', "check: 'x'"), says: /^the musician was asked: Reconnected\. Please check/ }
};

const CASE = process.env.OOT_CRASH_CASE;
if (CASE) {
  const c = CASES[CASE], BAND = 'Harbor Street Band', require = createRequire(import.meta.url);
  let testEnv, server, browser; const J = journeys(() => server);
  const crash = (p, then) => Promise.all([p.waitForEvent('pageerror'), (c.how || realCrash)(p, then)]);   // until the library has stopped
  before(async () => {
    if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
    testEnv = await initTestEnv(); await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
    server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
    browser = await require('playwright').chromium.launch(); configureHarness({ browser, origin: server.origin });
    if (c.guard) server.useBuild({ files: { '/js/oot-db-guard.js': c.guard() } });
  });
  after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });
  test('the case', async () => {
    const s = await J.phone('crashed'), p = s.page;
    if (c.at === 'sign-up') {
      await p.goto(J.appUrl()); await J.waitOnb(p, 'welcome'); await p.click('#oot-onboard .onb-go-create');
      await J.waitOnb(p, 'create-account'); await J.createAccount(p, 'Pat Lane', 'pat@crashrule.example.test'); await J.waitOnb(p, 'create-band');
      await crash(p);
      if (!c.says) { await p.waitForFunction(() => !!window.__dbKept, null, { timeout: 15000 }); await J.waitOnb(p, 'create-band'); await p.fill('#oot-onboard .onb-band-name', BAND); await p.click('#oot-onboard .onb-create-band'); await J.waitOnb(p, 'none'); await J.homeShows(p, BAND); }
    } else {
      await J.startBand(s, 'Pat Lane', 'pat@crashrule.example.test', BAND); await J.openBandChat(p); await p.waitForTimeout(3200);   // nothing tapped is still being done
      await crash(p, SAY);
      if (c.close) await s.ctx.close();
      else if (!c.says) await p.waitForFunction(() => !!window.__dbKept && (document.getElementById('cmsgs') || { innerText: '' }).innerText.includes('Soundcheck at five'), null, { timeout: 15000 });
      const id = Object.keys(await listDocs(testEnv, 'bands'))[0];
      if (!c.says) assert.equal(Object.values(await listDocs(testEnv, `bands/${id}/messages`)).filter((m) => /Soundcheck/.test(JSON.stringify(m))).length, 1, 'sent once');
    }
    if (CASE === 'no recovery code') { await p.evaluate(() => { for (let i = 0; i < 5; i++) setTimeout(() => { db.doc('users/nobody').get(); }, i * 300); }); await p.waitForTimeout(2000); }   // a dead page goes on erring: still one crash
    if (c.other) { await p.evaluate(() => { setTimeout(() => { throw new Error('something of our own'); }, 0); }); await p.waitForTimeout(200); }
    assert.deepEqual(pageErrors, [], 'no page errors');
  });
} else {
  for (const [name, c] of Object.entries(CASES)) test(`CRASHRULE ${c.says || c.other ? 'fails' : 'passes, and is counted'}: ${name}`, async () => {
    const log = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'oot-rule-')), 'log'), env = Object.assign({}, process.env, { OOT_CRASH_CASE: name, OOT_DB_CRASH_LOG: log }); delete env.NODE_TEST_CONTEXT;
    const out = await new Promise((done) => { const k = spawn(process.execPath, ['--test', '--test-reporter=tap', fileURLToPath(import.meta.url)], { env }); let t = ''; k.stdout.on('data', (d) => { t += d; }); k.stderr.on('data', (d) => { t += d; }); k.on('close', (code) => done({ code, t })); });
    const counted = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [], all = '\n' + out.t.slice(-4000);
    assert.match(out.t, /\[crashed\] the database library crashed: [^\n]*Unexpected state/, 'the crash is always printed' + all);
    assert.match(out.t, /\[crashed\] the database library crashed: [^\n]*\n[^\n]*firebase-firestore-compat\.js:\d+:\d+/, 'with its place in the library' + all);
    assert.equal(counted.length, 1, 'and counted once' + all); assert.equal(counted[0].ok, !c.says, all); assert.equal(counted[0].test, 'the case');
    assert.equal(out.code, c.says || c.other ? 1 : 0, all);
    if (c.says) { assert.match(counted[0].why, c.says); assert.match(out.t, /failureType: 'hookFailed'/, 'the rule fails it, not the test\'s own checks' + all); }
    if (c.other) { assert.match(out.t, c.other); assert.match(out.t, /failureType: 'testCodeFailure'/); assert.doesNotMatch(out.t, /\+ +'\[crashed\] FIRESTORE/, 'the crash is not among them'); }
    console.error(`# ${name}: ${counted[0].ok ? 'came back' : 'red'} after ${(counted[0].ms / 1000).toFixed(1)} s ${counted[0].why}`);
  });
}
