// Unit tests: the switch-over tools' guards and generated files. Nothing here connects to anything.
//   live-db.mjs (which project, and refusals), live-copy.mjs (arguments), production/build-rules.mjs (open/locked
//   rules), production/build-live.mjs (the page to publish).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { liveRefusals, insideRepo } from '../migration/live-db.mjs';
import { argRefusals } from '../migration/live-copy.mjs';
import { buildRules, RULE_FILES, R968_LIVE_COLLECTIONS } from '../../production/build-rules.mjs';
import { transformLive, LIVE_PROJECT, LIVE_ONESIGNAL_APP } from '../../production/build-live.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'oot-sw-'));
const key = path.join(tmp(), 'key.json'); fs.writeFileSync(key, '{}');

test('SW-U1 the live tools refuse to connect unless every guard holds, and say which project they mean', () => {
  assert.deepEqual(liveRefusals('outoftimeband-27c19', { GOOGLE_APPLICATION_CREDENTIALS: key }), []);
  const no = (p, env) => liveRefusals(p, env).join(' | ');
  assert.match(no(undefined, { GOOGLE_APPLICATION_CREDENTIALS: key }), /--project/);
  assert.match(no('outoftimeband-27c19', {}), /GOOGLE_APPLICATION_CREDENTIALS/, 'no key, no connection');
  assert.match(no('outoftimeband-27c19', { GOOGLE_APPLICATION_CREDENTIALS: '/nope/key.json' }), /doesn't exist/);
  assert.match(no('outoftimeband-27c19', { GOOGLE_APPLICATION_CREDENTIALS: key, FIRESTORE_EMULATOR_HOST: '127.0.0.1:8085' }), /FIRESTORE_EMULATOR_HOST/, 'never half-pointed at an emulator');
  assert.match(no('demo-x', { GOOGLE_APPLICATION_CREDENTIALS: key }), /offline demo project/);
  // The tools' own tests: a local emulator only.
  assert.deepEqual(liveRefusals('demo-oot-workspace', { OOT_LIVE_TOOL_TEST: '1', FIRESTORE_EMULATOR_HOST: '127.0.0.1:8085' }), []);
  assert.match(no('outoftimeband-27c19', { OOT_LIVE_TOOL_TEST: '1' }), /no local emulator/);
  assert.match(no('outoftimeband-27c19', { OOT_LIVE_TOOL_TEST: '1', FIRESTORE_EMULATOR_HOST: 'firestore.googleapis.com:443' }), /no local emulator/);
});

test('SW-U2 the live copy: dry run unless --apply, and --apply needs the reviewed fingerprint and the typed project/band', () => {
  const snap = path.join(tmp(), 'final.json'); fs.writeFileSync(snap, JSON.stringify({ collections: { members: { 1: { id: 1 } } } }));
  const out = tmp();
  const ok = { project: 'outoftimeband-27c19', band: 'b1', snapshot: snap, manifest: path.join(out, 'm.json'), out };
  assert.deepEqual(argRefusals(ok), [], 'a dry run needs only the inputs');
  const no = (a) => argRefusals(a).join(' | ');
  assert.match(no({ ...ok, band: undefined }), /--band/);
  assert.match(no({ ...ok, snapshot: '/nope.json' }), /--snapshot/);
  const notExport = path.join(tmp(), 'x.json'); fs.writeFileSync(notExport, '{"hello":1}');
  assert.match(no({ ...ok, snapshot: notExport }), /not an r968 export/);
  assert.match(no({ ...ok, manifest: path.join(REPO, 'm.json') }), /--manifest is inside the Git checkout/);
  assert.match(no({ ...ok, out: path.join(REPO, 'docs') }), /--out is inside the Git checkout/);
  assert.match(no({ ...ok, apply: true }), /--plan/);
  assert.match(no({ ...ok, apply: true, plan: 'abc' }), /--confirm "outoftimeband-27c19\/b1"/);
  assert.match(no({ ...ok, apply: true, plan: 'abc', confirm: 'outoftimeband-27c19' }), /--confirm/, 'half a confirmation is not one');
  assert.match(no({ ...ok, apply: true, plan: 'abc', confirm: 'other-project/b1' }), /--confirm/);
  assert.deepEqual(argRefusals({ ...ok, apply: true, plan: 'abc', confirm: 'outoftimeband-27c19/b1' }), []);
  assert.equal(insideRepo(path.join(REPO, 'x', '..', 'y')), true);
  assert.equal(insideRepo(out), false);
});

test('SW-U3 production rules: open keeps r968 as today; locked makes r968 read-only; the band rules are the tested ones, unchanged', () => {
  const band = fs.readFileSync(path.join(REPO, 'workspace-proof', 'firestore.rules'), 'utf8');
  const open = buildRules('open'), locked = buildRules('locked');
  for (const [name, r] of [['open', open], ['locked', locked]]) {
    for (const c of R968_LIVE_COLLECTIONS) assert.ok(r.includes(`'${c}'`), name + ' lists ' + c);
    const bandPart = band.slice(0, band.lastIndexOf('}', band.lastIndexOf('}') - 1));
    assert.ok(r.includes(bandPart), name + ': the band rules, word for word');
  }
  assert.equal(R968_LIVE_COLLECTIONS.length, 21);
  assert.match(locked, /allow write: if false;/);
  assert.doesNotMatch(locked, /allow write: if legacyCollection/);
  assert.match(open, /allow write: if legacyCollection in \[/);
  // The files Rich deploys are the generated ones, up to date.
  // The closed file is the one deployed, and it is up to date. The open and locked ones exist only in memory for tests:
  // no file or deploy config for them is left in the repo, so they can't be deployed by mistake.
  assert.equal(fs.readFileSync(path.join(REPO, 'production', RULE_FILES.closed), 'utf8'), buildRules('closed'), 'closed rules up to date (node production/build-rules.mjs)');
  for (const m of ['open', 'locked']) assert.equal(fs.existsSync(path.join(REPO, 'production', RULE_FILES[m])), false, RULE_FILES[m] + ' must not be in the repo');
  for (const f of ['firebase.open.json', 'firebase.locked.json']) assert.equal(fs.existsSync(path.join(REPO, 'production', f)), false, f + ' must not be in the repo');
});

test('APP-VERSION the published page carries a number that goes up with every publish, and its date; the update check can read it', async () => {
  const { appVersion, versionLine, LAST_ORIGINAL } = await import('../../production/app-version.mjs');
  const v = appVersion(REPO, new Date('2026-12-27T21:00:00Z'));
  assert.ok(Number.isInteger(v.n) && v.n > LAST_ORIGINAL, 'carries on from r968: ' + v.n);
  const { html } = transformLive(fs.readFileSync(path.join(REPO, 'index.html'), 'utf8'), { version: 'abc1234', appVer: v });
  assert.ok(html.includes(versionLine(v)));
  // The same pattern js/oot-app.js uses on the page it fetches.
  assert.match(fs.readFileSync(path.join(REPO, 'js', 'oot-app.js'), 'utf8'), /html\.match\(\/window\\\.OOT_APP_VERSION = /);
  assert.deepEqual(JSON.parse(html.match(/window\.OOT_APP_VERSION = (\{[^\n]*?\});/)[1]), v);
});

test('SW-U4 the page to publish: live config kept, sign-in library, accounts on, every local script and style versioned; nothing else touched', () => {
  const src = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  const { html, stamped } = transformLive(src, { version: 'abc1234' });
  assert.ok(html.includes(`projectId: "${LIVE_PROJECT}"`), 'the live project');
  assert.ok(html.includes('firebase-auth-compat.js'));
  assert.match(html, /window\.OOT_ACCOUNTS = true;/);
  assert.doesNotMatch(html, /useEmulator/);
  assert.ok(html.includes('<meta name="oot-build" content="abc1234">'));
  const local = [...html.matchAll(/<(?:script[^>]*\ssrc|link[^>]*\shref)="((?!https?:|\/\/|data:)[^"#]+\.(?:js|css)(?:\?[^"]*)?)"/g)].map((m) => m[1]);
  assert.ok(local.length >= 30 && local.length === stamped, local.length + ' local links');
  for (const l of local) assert.match(l, /\?v=abc1234$/, l);
  assert.ok(html.includes('js/oot-band-setup.js?v=abc1234') && html.includes('oot_home_layout_engine.css?v=abc1234'));
  // Push stays as r968 has it.
  const appCode = fs.readFileSync(path.join(REPO, 'js', 'oot-app.js'), 'utf8');   // the app code index.html loads (ARCH-INDEX-SPLIT)
  assert.ok((html + appCode).includes('OneSignalSDK.page.js') && appCode.includes('oot-push.rich-escarcega.workers.dev'));
  // Only these changes: removing them gives back index.html.
  // UPD-1: the update marker carries the commit, so phones on an older build are told this one is ready.
  const marker = src.match(/var WHATS_NEW_VERSION = '([^']+)';/)[1];
  assert.ok(html.includes(`var WHATS_NEW_VERSION = '${marker}-babc1234';`), 'the update marker names the build');
  assert.notEqual(transformLive(src, { version: 'def5678' }).html.match(/var WHATS_NEW_VERSION = '([^']+)';/)[1], marker + '-babc1234', 'a different build gets a different marker');
  const undo = html.replace(`-babc1234';`, `';`).replace('<html class="oot-accounts-on">', '<html>').replace(/\?v=abc1234/g, '').replace('<meta name="oot-build" content="abc1234">\n', '').replace('\n<script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js"></script>', '')
    .replace('\n// PUBLISHED BUILD abc1234 — accounts on (production/build-live.mjs).\nwindow.OOT_ACCOUNTS = true;', '');
  assert.equal(undo, src);
  assert.doesNotMatch(html, /window\.OOT_YT_SEARCH_KEY =/, 'no YouTube search key unless production/youtube.json gives one');
  assert.match(transformLive(src, { version: 'abc1234', ytKey: 'AIzaTESTtestTEST1234567890abcdefghijk' }).html, /window\.OOT_YT_SEARCH_KEY = "AIzaTESTtestTEST1234567890abcdefghijk";/);
  assert.doesNotMatch(html, /window\.OOT_R968_BAND_IDS = \[/, 'no band designated as Out of Time unless production/oot-band.json names it');
  assert.match(transformLive(src, { version: 'abc1234', ootBandIds: ['liveBand123'] }).html, /window\.OOT_R968_BAND_IDS = \["liveBand123"\]; \/\/ production\/oot-band\.json/, 'Out of Time\'s live band, by ID: its logo, tagline and poster art');
  assert.match(transformLive(src, { version: 'abc1234', lyricsUrl: 'https://oot-lyrics.example-test.workers.dev' }).html, /window\.OOT_LYRICS_URL = "https:\/\/oot-lyrics\.example-test\.workers\.dev"; \/\/ Lyrics helper/, 'the lyrics helper (production/lyrics.json)');
  assert.doesNotMatch(transformLive(src, { version: 'abc1234' }).html, /OOT_LYRICS_URL =/, 'no helper file: no helper');
  assert.throws(() => transformLive(src, { version: 'main' }), /commit/);
  assert.throws(() => transformLive(src.replace(LIVE_PROJECT, 'oot-staging'), { version: 'abc1234' }), /live project/);
  assert.throws(() => transformLive(src, { version: 'abc1234', emulators: { projectId: 'outoftimeband-27c19', firestorePort: 1, authPort: 2 } }), /demo-/);
});

test('SW-U4b phone alerts on the live page (ALERTS-PLAN step 4): off without production/push.json; with it, the live OneSignal app and the live relay only', () => {
  const src = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  const off = transformLive(src, { version: 'abc1234' }).html;
  assert.doesNotMatch(off, /OOT_BAND_PUSH/, 'no relay file: alerts stay off, as today');
  assert.ok(off.includes('appId: "' + LIVE_ONESIGNAL_APP + '"'), 'the page keeps the live OneSignal app r968 set up');
  const url = 'https://oot-push-live.example-test.workers.dev';
  const on = transformLive(src, { version: 'abc1234', pushUrl: url + '/' }).html;
  assert.ok(on.includes('window.OOT_BAND_PUSH = ' + JSON.stringify({ url, appId: LIVE_ONESIGNAL_APP }) + ';'), 'the switch names the relay and the live app');
  assert.equal((on.match(/OneSignalSDK\.page\.js/g) || []).length, 1, 'one OneSignal library');
  assert.equal((on.match(/OneSignal\.init\(/g) || []).length, 1, 'one OneSignal start-up');
  assert.match(on, /OneSignal\.login\(u\.uid\)/, 'a phone that already allowed alerts is signed in by its account (the relay addresses uids)');
  const block = on.slice(on.indexOf('OneSignalSDK.page.js'), on.indexOf('</script>', on.indexOf('OneSignal.init(')));
  assert.doesNotMatch(block, /staging/i, 'nothing from staging in the alert set-up');
  for (const bad of ['https://oot-staging-push.x.workers.dev', 'https://oot-push.rich-escarcega.workers.dev', 'http://oot-push-live.x.workers.dev', 'https://evil.example.com'])
    assert.throws(() => transformLive(src, { version: 'abc1234', pushUrl: bad }), /oot-push-live/, bad + ' refused');
  assert.throws(() => transformLive(src.replace(LIVE_ONESIGNAL_APP, '00000000-0000-4000-8000-000000000000'), { version: 'abc1234', pushUrl: url }), /not the live one/);
});

test('ASSIST-P4 the band assistant on the live page: off without production/assist.json; with it, the live assistant worker only', () => {
  const src = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  const off = transformLive(src, { version: 'abc1234' }).html;
  assert.doesNotMatch(off, /OOT_ASSIST_LIVE|OOT_ASSIST_URL =|OOT_ASSIST_CONFIRM/, 'no worker address: no Assistant in the live app');
  const url = 'https://oot-assist-live.example-test.workers.dev';
  const on = transformLive(src, { version: 'abc1234', assistUrl: url + '/' }).html;
  assert.ok(on.includes('window.OOT_ASSIST_LIVE = true; window.OOT_ASSIST_URL = ' + JSON.stringify(url) + ';'), 'the switch names the live assistant worker');
  // ASSIST-LIVE-SOAK: the blind-test gate wasn't met (set D 16/20), so the live Assistant always shows the confirm card.
  assert.ok(on.includes('window.OOT_ASSIST_CONFIRM = true;'), 'the live build with the Assistant turns the confirm card on');
  for (const bad of ['https://oot-staging-assist.rich-escarcega.workers.dev', 'http://oot-assist-live.x.workers.dev', 'https://oot-assist-live.x.workers.dev.evil.example', 'https://evil.example.com'])
    assert.throws(() => transformLive(src, { version: 'abc1234', assistUrl: bad }), /oot-assist-live/, bad + ' refused');
});

test('ASSIST-LIVE-SOAK the live assistant worker: gpt-oss-120b at low reasoning by default (LIVE_ASSIST_MODEL overrides), and the daily limits', () => {
  const yml = fs.readFileSync(path.join(REPO, '.github/workflows/publish-live.yml'), 'utf8');
  const deploy = yml.slice(yml.indexOf('--name oot-assist-live'), yml.indexOf('deploy.log', yml.indexOf('--name oot-assist-live')));
  assert.ok(deploy.includes('--var "MODEL:${LIVE_ASSIST_MODEL:-@cf/openai/gpt-oss-120b}"'), 'the default model is gpt-oss-120b, overridable');
  assert.match(deploy, /--var REASONING:low\b/, 'gpt-oss is asked to reason at low effort');
  for (const v of ['PER_PERSON_DAY:25', 'PER_BAND_DAY:60', 'WORKER_DAY:250', 'NEURONS_DAY:6000', 'ASSIST_MODE:ai', 'ALLOW_LIVE:outoftimeband-27c19'])
    assert.ok(deploy.includes('--var ' + v), v);
  assert.doesNotMatch(deploy, /llama/i);
});

test('PUB-TOOLS the publishing job installs the build tools before it writes the secrets and builds (Dec 29: it had none, so a tested version could not be published)', () => {
  const yml = fs.readFileSync(path.join(REPO, '.github/workflows/publish-live.yml'), 'utf8');
  const job = yml.slice(yml.indexOf('name: Publish the app to the band'));
  const install = job.indexOf('run: npm ci --ignore-scripts'), secrets = job.indexOf('Write the private build inputs'), build = job.indexOf('name: Publish (production/publish-live.mjs)');
  assert.ok(install > 0 && install < secrets && secrets < build, 'install, then secrets, then build');
});

test('no two tracked files differ only in capital letters (a Windows checkout would always look modified and the preview build would refuse)', async () => {
  const { caseCollisions } = await import('../../production/build-live.mjs');
  assert.deepEqual(caseCollisions(), []);
  // And it catches one: a throwaway repository with Band.png and band.png.
  const { execFileSync } = await import('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-case-'));
  const g = (...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8' });
  g('init', '-q'); fs.writeFileSync(path.join(dir, 'Band.png'), 'a'); fs.writeFileSync(path.join(dir, 'band.png'), 'b'); g('add', '.');
  assert.deepEqual(caseCollisions(dir), ['Band.png / band.png']);
});

// The phone home-screen icon (the GigLine logo, the files of the brand pack: docs/audit/2026-11-29-app-audit/GigLine-logos/
// app-icons; LOGO-SWEEP checks they match). Every release
// is built from the repository root, so these files and links are what the published app's manifest points at.
function pngInfo(file) {
  const b = fs.readFileSync(file);
  assert.equal(b.toString('latin1', 1, 4), 'PNG', file + ' is a PNG');
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), colorType = b[25];
  const idat = [];
  for (let o = 8; o < b.length;) { const len = b.readUInt32BE(o), type = b.toString('latin1', o + 4, o + 8); if (type === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + len)); o += 12 + len; }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  // The top-left pixel decodes to its raw bytes under every PNG filter (no left or upper neighbour).
  const corner = [...raw.subarray(1, 1 + (colorType === 6 ? 4 : 3))];
  return { w, h, colorType, corner };
}
test('SW-U5 the home-screen icon: the GigLine logo (BR-3, Dec 15) with see-through corners, an Android shape-safe version and an iPhone one', () => {
  const m = JSON.parse(fs.readFileSync(path.join(REPO, 'manifest.json'), 'utf8'));
  const any = m.icons.filter((i) => i.purpose === 'any'), mask = m.icons.filter((i) => i.purpose === 'maskable');
  assert.deepEqual(any.map((i) => i.sizes), ['192x192', '512x512']);
  assert.deepEqual(mask.map((i) => i.sizes), ['512x512']);
  assert.ok(!m.icons.some((i) => i.src === 'icon.png'), 'the band photo is no longer the home-screen icon');
  for (const i of any) {
    const p = pngInfo(path.join(REPO, i.src)); const [w] = i.sizes.split('x').map(Number);
    assert.deepEqual([p.w, p.h, p.colorType], [w, w, 6], i.src + ' size and transparency');
    assert.equal(p.corner[3], 0, i.src + ': the corner is see-through (no white corners)');
  }
  const mp = pngInfo(path.join(REPO, mask[0].src));
  assert.deepEqual([mp.w, mp.h, mp.colorType], [512, 512, 2], 'maskable icon is solid (the phone crops it to its own shape)');
  const [r, g, b] = mp.corner;
  assert.ok(r > 200 && g > 140 && b < 90, 'maskable corners are the icon\'s gold (BR-3, Dec 15: gold with black figures): not white, not a dark ring (' + mp.corner + ')');
  const html = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  assert.ok(html.includes('<link rel="apple-touch-icon" href="apple-touch-icon.png">'), 'iPhone icon link (staging/build-staging.mjs swaps this exact line)');
  assert.ok(html.includes('<link rel="icon" type="image/png" href="icon-192.png">'), 'browser tab icon');
  const ap = pngInfo(path.join(REPO, 'apple-touch-icon.png'));
  assert.deepEqual([ap.w, ap.h, ap.colorType], [180, 180, 2], 'iPhone icon: 180x180 without transparency');
  // The artwork inside the app is unchanged.
  assert.equal(execFileSync('git', ['-C', REPO, 'diff', '--name-only', '41a64c9', 'HEAD', '--', 'Logo.png', 'logo.jpg'], { encoding: 'utf8' }).trim(), '');
});
