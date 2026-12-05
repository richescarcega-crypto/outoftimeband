// Unit tests: the switch-over tools' guards and generated files. Nothing here connects to anything.
//   live-db.mjs (which project, and refusals), live-copy.mjs (arguments), production/build-rules.mjs (open/locked
//   rules), production/build-live.mjs (the page to publish).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { liveRefusals, insideRepo } from '../migration/live-db.mjs';
import { argRefusals } from '../migration/live-copy.mjs';
import { buildRules, RULE_FILES, R968_LIVE_COLLECTIONS } from '../../production/build-rules.mjs';
import { transformLive, LIVE_PROJECT } from '../../production/build-live.mjs';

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
  for (const m of ['open', 'locked']) assert.equal(fs.readFileSync(path.join(REPO, 'production', RULE_FILES[m]), 'utf8'), buildRules(m), RULE_FILES[m] + ' is up to date (node production/build-rules.mjs)');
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
  assert.ok(html.includes('OneSignalSDK.page.js') && html.includes('oot-push.rich-escarcega.workers.dev'));
  // Only these changes: removing them gives back index.html.
  const undo = html.replace(/\?v=abc1234/g, '').replace('<meta name="oot-build" content="abc1234">\n', '').replace('\n<script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js"></script>', '')
    .replace('\n// PUBLISHED BUILD abc1234 — accounts on (production/build-live.mjs).\nwindow.OOT_ACCOUNTS = true;', '');
  assert.equal(undo, src);
  assert.doesNotMatch(html, /window\.OOT_YT_SEARCH_KEY =/, 'no YouTube search key unless production/youtube.json gives one');
  assert.match(transformLive(src, { version: 'abc1234', ytKey: 'AIzaTESTtestTEST1234567890abcdefghijk' }).html, /window\.OOT_YT_SEARCH_KEY = "AIzaTESTtestTEST1234567890abcdefghijk";/);
  assert.doesNotMatch(html, /window\.OOT_R968_BAND_IDS = \[/, 'no band designated as Out of Time unless production/oot-band.json names it');
  assert.match(transformLive(src, { version: 'abc1234', ootBandIds: ['liveBand123'] }).html, /window\.OOT_R968_BAND_IDS = \["liveBand123"\]; \/\/ production\/oot-band\.json/, 'Out of Time\'s live band, by ID: its logo, tagline and poster art');
  assert.throws(() => transformLive(src, { version: 'main' }), /commit/);
  assert.throws(() => transformLive(src.replace(LIVE_PROJECT, 'oot-staging'), { version: 'abc1234' }), /live project/);
  assert.throws(() => transformLive(src, { version: 'abc1234', emulators: { projectId: 'outoftimeband-27c19', firestorePort: 1, authPort: 2 } }), /demo-/);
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
