// Unit tests: the production export's guards (workspace-proof/migration/export-production.mjs). Nothing here connects.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { refusals, MINIMUM, OPTIONAL } from '../migration/export-production.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const key = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'oot-key-')), 'key.json'); fs.writeFileSync(key, '{}');
const OK_ENV = { OOT_R968_EXPORT: 'read-only', GOOGLE_APPLICATION_CREDENTIALS: key };
const outside = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'oot-private-')), 'r968-export.json');

test('EXP-U1 the export refuses before connecting unless every guard holds', () => {
  assert.deepEqual(refusals(OK_ENV, { project: 'real-project', out: outside() }), []);
  const no = (env, args) => refusals(env, args).join(' | ');
  assert.match(no({ ...OK_ENV, OOT_R968_EXPORT: '' }, { project: 'p', out: outside() }), /OOT_R968_EXPORT=read-only/);
  assert.match(no({ OOT_R968_EXPORT: 'read-only' }, { project: 'p', out: outside() }), /GOOGLE_APPLICATION_CREDENTIALS/);
  assert.match(no({ ...OK_ENV, FIRESTORE_EMULATOR_HOST: '127.0.0.1:8085' }, { project: 'p', out: outside() }), /emulator/);
  assert.match(no(OK_ENV, { project: 'demo-x', out: outside() }), /--project/);
  assert.match(no(OK_ENV, { project: 'p', out: path.join(REPO, 'r968-export.json') }), /inside the Git checkout/, 'never inside the repository');
  assert.match(no(OK_ENV, { project: 'p', out: path.join(REPO, 'docs', 'x.json') }), /inside the Git checkout/);
  assert.match(no(OK_ENV, { project: 'p', out: key }), /already exists/, 'never overwrites');
});

test('EXP-U2 the minimum export is what the copy reads; logs and usage counters are optional', () => {
  for (const c of ['members', 'events', 'gigdetails', 'setlists', 'library', 'songdetails', 'messages', 'reactions', 'pay', 'contacts', 'importantDates', 'proposals']) assert.ok(MINIMUM.includes(c), c);
  assert.deepEqual(OPTIONAL, ['notifprefs', 'notiflog', 'activity']);
});

test('EXP-U3 verify-export summarizes an export without its contents: counts, ranges and PASS/FAIL checks', async () => {
  const { summarize } = await import('../migration/verify-export.mjs');
  const { representativeR968 } = await import('../migration/representative-r968.mjs');
  const snap = representativeR968({ today: new Date(2026, 11, 2), flyerData: 'data:image/jpeg;base64,AAAA' });
  const s = summarize(snap);
  assert.deepEqual(s.checks.filter((c) => !c.ok), [], JSON.stringify(s.checks));
  assert.equal(s.counts.members, 7, 'six on the roster and one former member');
  const text = JSON.stringify(s);
  for (const secret of ['555-01', '@example.test', 'Best crowd', 'DI box']) assert.ok(!text.includes(secret), 'no contents: ' + secret);
  delete snap.collections.messages.m01.who; snap.collections.messages.m02.who = 9; delete snap.collections.pay;
  const bad = summarize(snap);
  assert.ok(bad.checks.some((c) => !c.ok && /collection/.test(c.name)));
  assert.ok(bad.checks.some((c) => !c.ok && /sender/.test(c.name)));
});

// The commands exactly as EXPORT-R968.md gives them, run from a checkout whose path has spaces (as on a Windows
// desktop: "C:\Users\Rich\My Projects\outoftimeband"). Before the fix, each one exited 0 having done nothing.
import { spawnSync } from 'node:child_process';
const SPACED = (() => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'oot checkout ')); const link = path.join(d, 'My Projects', 'outoftimeband'); fs.mkdirSync(path.dirname(link), { recursive: true }); fs.symlinkSync(REPO, link, 'dir'); return link; })();
const run = (script, args, env = {}) => {
  const clean = { ...process.env }; delete clean.FIRESTORE_EMULATOR_HOST; delete clean.FIREBASE_AUTH_EMULATOR_HOST; delete clean.GOOGLE_APPLICATION_CREDENTIALS; delete clean.OOT_R968_EXPORT;
  return spawnSync(process.execPath, [path.join(SPACED, 'workspace-proof', 'migration', script), ...args], { encoding: 'utf8', env: { ...clean, ...env }, cwd: SPACED });
};

test('EXP-U4 verify-export from a path with spaces: no file → says what to give (exit 2); a representative export → "The export looks complete" (exit 0); a broken one → FAIL lines (exit 1)', async () => {
  const none = run('verify-export.mjs', []);
  assert.equal(none.status, 2); assert.match(none.stderr, /Give the export file/);
  const { representativeR968 } = await import('../migration/representative-r968.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oot private '));
  const good = path.join(dir, 'r968-export-2026-12-03.json');
  fs.writeFileSync(good, JSON.stringify(representativeR968({ today: new Date(2026, 11, 3), flyerData: 'data:image/jpeg;base64,AAAA' })));
  const ok = run('verify-export.mjs', [good]);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /The export looks complete/);
  assert.match(ok.stdout, /PASS {2}every collection the copy needs is in the file/);
  const snap = JSON.parse(fs.readFileSync(good, 'utf8')); delete snap.collections.pay;
  const bad = path.join(dir, 'broken.json'); fs.writeFileSync(bad, JSON.stringify(snap));
  const no = run('verify-export.mjs', [bad]);
  assert.equal(no.status, 1); assert.match(no.stdout, /FAIL {2}every collection/);
});

test('EXP-U5 export-production from a path with spaces refuses before connecting: no confirmation, no key, a missing key file, the emulator, an --out inside the repo (exit 2, never 0)', () => {
  const r1 = run('export-production.mjs', ['--project', 'real-project', '--out', path.join(os.tmpdir(), 'x-' + Date.now() + '.json')]);
  assert.equal(r1.status, 2); assert.match(r1.stderr, /Not exporting[\s\S]*OOT_R968_EXPORT=read-only[\s\S]*GOOGLE_APPLICATION_CREDENTIALS/);
  const r2 = run('export-production.mjs', ['--project', 'real-project', '--out', path.join(os.tmpdir(), 'y-' + Date.now() + '.json')], { OOT_R968_EXPORT: 'read-only', GOOGLE_APPLICATION_CREDENTIALS: path.join(os.tmpdir(), 'no-such-key.json') });
  assert.equal(r2.status, 2); assert.match(r2.stderr, /key file named in GOOGLE_APPLICATION_CREDENTIALS doesn't exist/);
  const r3 = run('export-production.mjs', ['--project', 'real-project', '--out', path.join(SPACED, 'r968-export.json')], { OOT_R968_EXPORT: 'read-only', GOOGLE_APPLICATION_CREDENTIALS: key });
  assert.equal(r3.status, 2); assert.match(r3.stderr, /inside the Git checkout/);
  const r4 = run('export-production.mjs', [], { OOT_R968_EXPORT: 'read-only', GOOGLE_APPLICATION_CREDENTIALS: key, FIRESTORE_EMULATOR_HOST: '127.0.0.1:8085' });
  assert.equal(r4.status, 2); assert.match(r4.stderr, /emulator/);
});

test('EXP-U6 rehearse-offline from a path with spaces: missing arguments or a missing export say what to give (exit 1, never 0)', () => {
  const r1 = run('rehearse-offline.mjs', []);
  assert.equal(r1.status, 1); assert.match(r1.stderr, /Give --snapshot/);
  const r2 = run('rehearse-offline.mjs', ['--snapshot', path.join(os.tmpdir(), 'nope.json'), '--out', path.join(os.tmpdir(), 'oot rehearsal out')]);
  assert.equal(r2.status, 1); assert.match(r2.stderr, /No export at/);
});

test('EXP-U7 isMain: the same script on Windows-style, spaced and symlinked paths', async () => {
  const { isMain } = await import('../migration/is-main.mjs');
  const real = path.join(REPO, 'workspace-proof', 'migration', 'verify-export.mjs');
  const url = (await import('node:url')).pathToFileURL(real).href;
  assert.equal(isMain(url, real), true);
  assert.equal(isMain(url, path.join(SPACED, 'workspace-proof', 'migration', 'verify-export.mjs')), true, 'through a symlinked path with spaces');
  assert.equal(isMain(url, path.join(SPACED, 'workspace-proof', 'migration', 'verify-export')), true, 'without the extension');
  assert.equal(isMain(url, path.join(REPO, 'workspace-proof', 'migration', 'migrate-r968.mjs')), false);
  assert.equal(isMain(url, undefined), false);
});

test('EXP-U8 the copy tells a band\'s edit from the app\'s own bookkeeping: read receipts and proposal reminders don\'t count as changes', async () => {
  const { forCompare, hash } = await import('../migration/migrate-r968.mjs');
  const prop = { title: 'Rehearsal', votes: { 'r968-2': { o1: 'yes' } }, reminderState: { 'r968-5': { count: 0, lastSentAt: 1 } } };
  const reminded = { ...prop, reminderState: { 'r968-5': { count: 0, lastSentAt: 1 }, uNew: { count: 1, lastSentAt: 99 } } };
  assert.equal(hash(forCompare('bands/b/proposals/p1', reminded)), hash(forCompare('bands/b/proposals/p1', prop)), 'a reminder sent to a new musician is not a band edit');
  const voted = { ...prop, votes: { ...prop.votes, uNew: { o1: 'no' } } };
  assert.notEqual(hash(forCompare('bands/b/proposals/p1', voted)), hash(forCompare('bands/b/proposals/p1', prop)), 'a vote is');
  const msg = { txt: 'hi', seenBy: ['a'] };
  assert.equal(hash(forCompare('bands/b/messages/m1', { ...msg, seenBy: ['a', 'b'] })), hash(forCompare('bands/b/messages/m1', msg)));
  assert.deepEqual(forCompare('bands/b/events/e1', prop), prop, 'other records compare whole');
});

// A fictional band shaped like Rich's real export (2026-12-03): numbered musicians plus one document named after a
// musician whose only field is bandImagePref (r968's saveBandImagePref → saveMember(myName, …)).
const FICTIONAL = ['Avery Stone', 'Blake Rivers', 'Casey Moon', 'Dakota Reyes', 'Emery Vale', 'Jordan Sub', 'Former Fiddler'];
async function fictionalExport(extraMembers) {
  const { representativeR968 } = await import('../migration/representative-r968.mjs');
  const snap = representativeR968({ today: new Date(2026, 11, 3), flyerData: 'data:image/jpeg;base64,AAAA' });
  for (const [k, m] of Object.entries(snap.collections.members)) m.name = FICTIONAL[Number(m.id) - 1] || m.name;
  Object.assign(snap.collections.members, extraMembers || {});
  return snap;
}
test('EXP-U9 verify-export: a bandImagePref document named after a musician is kept as a preference, not a 7th musician; an unclear owner is kept for review; a genuinely malformed member record still fails — and no name is printed', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oot private '));
  const write = async (name, extra) => { const f = path.join(dir, name); fs.writeFileSync(f, JSON.stringify(await fictionalExport(extra))); return f; };
  const ok = run('verify-export.mjs', [await write('pref.json', { 'Casey Moon': { bandImagePref: '9' } })]);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /PASS {2}members: each has its r968 number {2}\(7 members, numbers 1,2,3,4,5,6,7\)/);
  assert.match(ok.stdout, /PASS {2}member preferences \(bandImagePref\): kept, not counted as musicians {2}\(belongs to musician 3\)/);
  assert.match(ok.stdout, /The export looks complete/);
  assert.ok(!/Casey Moon/.test(ok.stdout), 'no names in the output Rich pastes');
  const unclear = run('verify-export.mjs', [await write('unclear.json', { 'Casey M.': { bandImagePref: '4' } })]);
  assert.equal(unclear.status, 0, unclear.stdout);
  assert.match(unclear.stdout, /owner unclear \(no musician on the roster has this name\) — kept for review/);
  const bad = run('verify-export.mjs', [await write('bad.json', { 'Ghost Player': { inst: 'Bass', color: '#fff' } })]);
  assert.equal(bad.status, 1, bad.stdout);
  assert.match(bad.stdout, /FAIL {2}members: each has its r968 number {2}\(7 members, numbers 1,2,3,4,5,6,7; 1 document\(s\) with no number that are not a known r968 preference\)/);
  const empty = run('verify-export.mjs', [await write('empty.json', { 'Nobody': {} })]);
  assert.equal(empty.status, 1, 'an empty member document is not a preference');
});

test('EXP-U10 the copy keeps a bandImagePref document in the archive with its musician (or for review), never as a musician; a malformed member document is archived and reported', async () => {
  const { mapR968 } = await import('../migration/map-r968.mjs');
  const { classifyMembers } = await import('../migration/members-r968.mjs');
  const snap = await fictionalExport({ 'Casey Moon': { bandImagePref: '9' }, 'Casey M.': { bandImagePref: '4' }, 'Ghost Player': { inst: 'Bass' } });
  const r = mapR968(snap, { bandId: 'b', bandName: 'Fictional Band', ownerR968Id: 1, identity: { 1: 'uA' }, joinedRoster: { uA: {} }, images: {}, at: 7 });
  const sets = r.ops.map((o) => o.set);
  assert.equal(sets.filter((p) => /^bands\/b\/members\/[^/]+$/.test(p)).length, 7, 'seven musicians (six current, one former), as before — no preference became one');
  assert.ok(!sets.some((p) => /members\/(r968-undefined|r968-NaN|Casey)/.test(p)));
  const arch = (p) => { const hits = r.ops.filter((o) => o.set === 'bands/b/r968Archive/' + p); assert.equal(hits.length, 1, 'one document at ' + p); return hits[0].data; };
  assert.deepEqual([arch('memberPrefs__Casey Moon').kind, arch('memberPrefs__Casey Moon').ownerR968Id, arch('memberPrefs__Casey Moon').data], ['member-preference', 3, { bandImagePref: '9' }]);
  assert.ok(arch('members__Casey Moon').data.admin, 'the musician\'s own bookkeeping is still archived beside it, not overwritten');
  assert.deepEqual([arch('memberPrefs__Casey M.').ownerR968Id, arch('memberPrefs__Casey M.').review], [null, 'no musician on the roster has this name']);
  assert.equal(arch('memberUnrecognised__Ghost Player').kind, 'unrecognised');
  const paths = r.ops.map((o) => o.set); assert.equal(paths.length, new Set(paths).size, 'no two writes to one path');
  assert.ok(r.report.problems.some((p) => /Casey M\..*kept in the archive for review/.test(p)));
  assert.ok(r.report.problems.some((p) => /Ghost Player.*no r968 number/.test(p)));
  // Two musicians with the same name: the preference is not linked to either.
  const dup = classifyMembers({ 1: { id: 1, name: 'Sam' }, 2: { id: 2, name: 'Sam' }, Sam: { bandImagePref: '2' } });
  assert.deepEqual([dup.prefs[0].owner, dup.prefs[0].review], [null, 'more than one musician has this name']);
});

test('MT-L1 band links: carried in only where the band\'s field is empty; a link the owner entered is kept', async () => {
  const { pickLinks, OOT_LINKS } = await import('../migration/migrate-r968.mjs');
  assert.deepEqual(pickLinks({}, OOT_LINKS), OOT_LINKS, 'empty band: both links');
  assert.deepEqual(pickLinks({ facebook: '', instagram: '  ' }, OOT_LINKS), OOT_LINKS, 'blank fields count as empty');
  assert.deepEqual(pickLinks({ instagram: 'https://www.instagram.com/owner-chose-this/' }, OOT_LINKS), { facebook: OOT_LINKS.facebook }, 'the owner\'s Instagram stays');
  assert.deepEqual(pickLinks(OOT_LINKS, OOT_LINKS), OOT_LINKS, 'a rerun writes the same values (no change)');
  assert.equal(pickLinks({ facebook: 'https://facebook.com/x', instagram: 'https://instagram.com/y' }, OOT_LINKS), null, 'nothing to carry');
  assert.equal(pickLinks({}, null), null);
});
