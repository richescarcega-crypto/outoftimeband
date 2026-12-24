// PAY-PRIVATE migration (workspace-proof/migration/pay-private.mjs), end to end on a local Firestore emulator with a
// fictional band: refuses anything but a local emulator and a demo- project; the dry run writes nothing; apply needs
// the dry run's fingerprint, saves an undo file, writes each person's part and moves the debrief payment notes; a
// second run changes nothing; rollback puts the band back exactly as it was.
// The tool runs as a person would run it (node … on the command line).
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//  - SEEDED: the fictional band Harbor Lights Trio, its roster, pay log and debriefs are written straight into the
//    emulator with the Admin SDK (on a real band they were made in the app over months).
// Run with: npm run test:switchover
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { localRefusals, openLocalDb, appRoster, planFor } from '../migration/pay-private.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const L = require('../../js/oot-pay-ledger.js');
const TOOL = path.join(__dirname, '..', 'migration', 'pay-private.mjs');
const PROJECT = 'demo-oot-workspace';
const BAND = 'harbor-lights-pp';
const B = 'bands/' + BAND;
if (!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) throw new Error('run under firebase emulators:exec (npm run test:switchover)');
const PRIV = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-pay-private-'));
const ENV = { ...process.env }; delete ENV.GOOGLE_APPLICATION_CREDENTIALS;
const run = (args, env = ENV) => { const r = spawnSync(process.execPath, [TOOL, ...args], { env, encoding: 'utf8', timeout: 120000 }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const fpOf = (out) => (/PLAN FINGERPRINT ([0-9a-f]{16})/.exec(out) || [])[1];
let db;

const ROSTER = { lee: { name: 'Lee Park', order: 0, status: 'active' }, sam: { name: 'Sam Okafor', order: 1, status: 'active' }, eli: { name: 'Eli Moss', order: 2, status: 'active' }, gone: { name: 'Old Drummer', order: 3, status: 'removed' } };
const PAY = {
  g1: { date: '2026-12-11', venue: 'Elks Lodge', gross: 600, exp: 100, v: 2, createdBy: 'lee', createdAt: 1765400000000,
    lineup: [{ id: 'lee', name: 'Lee Park', shares: 1, cents: 14286 }, { id: 'sam', name: 'Sam Okafor', shares: 1.5, note: 'Ran sound', cents: 21428 }, { id: 'eli', name: 'Eli Moss', shares: 1, cents: 14286 }],
    costs: [{ label: 'Bar tab', cents: 6000, paidBy: '' }, { label: 'Gas', cents: 4000, paidBy: 'eli', paidByName: 'Eli Moss' }] },
  old1: { date: '2026-10-02', venue: 'Harvest Fair', gross: 300, exp: 0 },
  pm1: { kind: 'payment', to: 'sam', toName: 'Sam Okafor', cents: 21428, method: 'venmo', forPay: 'g1', date: '2026-12-12', venue: 'Payment to Sam Okafor', gross: 0, exp: 0 }
};
const DEBRIEFS = { e1: { vibe: 'fire', well: 'Packed floor', payment: '$600 cash from Joe, $100 to the sound guy', lastEditedBy: 'lee', lastEditedAt: 1765400000000 }, e2: { vibe: 'good', payment: '' } };

async function readAll(p) { const o = {}; (await db.collection(p).get()).forEach((d) => { o[d.id] = d.data(); }); return o; }
async function snapshot() { return { pay: await readAll(B + '/pay'), payShares: await readAll(B + '/payShares'), gigdebriefs: await readAll(B + '/gigdebriefs'), debriefPay: await readAll(B + '/debriefPay') }; }

before(async () => {
  db = await openLocalDb(PROJECT);
  const b = db.batch();
  b.set(db.doc(B), { bandId: BAND, name: 'Harbor Lights Trio' });
  for (const [id, d] of Object.entries(ROSTER)) b.set(db.doc(B + '/members/' + id), d);
  for (const [id, d] of Object.entries(PAY)) b.set(db.doc(B + '/pay/' + id), { id, ...d });
  for (const [id, d] of Object.entries(DEBRIEFS)) b.set(db.doc(B + '/gigdebriefs/' + id), d);
  b.set(db.doc(B + '/payShares/zz_stale'), { payId: 'zz', to: 'stale', pay: 1 });   // a part with no payout: removed
  await b.commit();
});
after(() => { fs.rmSync(PRIV, { recursive: true, force: true }); });

test('PPM1 local only: refuses a live project, a missing emulator and a service-account key', () => {
  assert.match(localRefusals('oot-live-project', { FIRESTORE_EMULATOR_HOST: '127.0.0.1:8085' }).join(' '), /offline demo- project/);
  assert.match(localRefusals('demo-oot-workspace', {}).join(' '), /local Firestore emulator/);
  assert.match(localRefusals('demo-oot-workspace', { FIRESTORE_EMULATOR_HOST: 'firestore.googleapis.com:443' }).join(' '), /local Firestore emulator/);
  assert.match(localRefusals('demo-oot-workspace', { FIRESTORE_EMULATOR_HOST: '127.0.0.1:8085', GOOGLE_APPLICATION_CREDENTIALS: '/k.json' }).join(' '), /never uses one/);
  assert.deepEqual(localRefusals('demo-oot-workspace', { FIRESTORE_EMULATOR_HOST: '127.0.0.1:8085' }), []);
  const live = run(['dry-run', '--project', 'oot-live-project', '--band', BAND]);
  assert.equal(live.code, 2); assert.match(live.out, /Not connecting[\s\S]*never runs against production/);
  const noEmu = { ...ENV }; delete noEmu.FIRESTORE_EMULATOR_HOST;
  assert.equal(run(['dry-run', '--project', PROJECT, '--band', BAND], noEmu).code, 2);
});

test('PPM2 the roster in the app\'s order; a removed musician and a claimed stand-in are left out', () => {
  assert.deepEqual(appRoster(ROSTER).map((m) => m.id), ['lee', 'sam', 'eli']);
  assert.deepEqual(appRoster({ a: { name: 'Zed', order: 1 }, b: { name: 'Amy', order: 1 }, s: { name: 'Jim (r968)', order: 0, r968Id: 1 }, j: { name: 'Jim', order: 5, mergedR968: 1 } }).map((m) => m.id), ['b', 'a', 'j']);
});

test('PPM3 dry run → apply (fingerprint, undo file) → each person\'s part, notes moved → rerun changes nothing → rollback restores the band exactly', async () => {
  const start = await snapshot();
  // Dry run: the plan, nothing written.
  const dry = run(['dry-run', '--project', PROJECT, '--band', BAND]);
  assert.equal(dry.code, 0, dry.out);
  assert.match(dry.out, /^LOCAL EMULATOR 127\.0\.0\.1:\d+ · demo-oot-workspace · band harbor-lights-pp$/m);
  assert.match(dry.out, /Payouts: 2\. Parts: 6 \(6 to add, 0 to change, 1 to remove\)\./);
  assert.match(dry.out, /Debrief payment notes to move to the leaders' record: 1\./);
  assert.match(dry.out, /DRY RUN: nothing written\./);
  assert.deepEqual(await snapshot(), start, 'the dry run wrote nothing');
  const fp = fpOf(dry.out);
  assert.ok(fp, dry.out);
  // Apply needs the dry run's fingerprint and an undo file.
  const undo = path.join(PRIV, 'undo.json');
  assert.equal(run(['apply', '--project', PROJECT, '--band', BAND, '--plan', 'ffffffffffffffff', '--undo', undo]).code, 2, 'a different plan is refused');
  assert.ok(!fs.existsSync(undo));
  const ap = run(['apply', '--project', PROJECT, '--band', BAND, '--plan', fp, '--undo', undo]);
  assert.equal(ap.code, 0, ap.out);
  assert.match(ap.out, /APPLIED\. Undo file: /);
  assert.equal(JSON.parse(fs.readFileSync(undo, 'utf8')).kind, 'oot-pay-private-undo-1');
  // Each person's own part, as the app works it out; the payout itself untouched.
  const now = await snapshot();
  assert.deepEqual(now.pay, start.pay, 'the pay log is untouched');
  const want = L.shareDocs(Object.entries(PAY).map(([id, d]) => ({ id, ...d })), [{ id: 'lee', name: 'Lee Park' }, { id: 'sam', name: 'Sam Okafor' }, { id: 'eli', name: 'Eli Moss' }]);
  assert.deepEqual(Object.keys(now.payShares).sort(), Object.keys(want).sort());
  for (const [id, d] of Object.entries(want)) assert.ok(L.sameShare(d, now.payShares[id]), id);
  assert.deepEqual([now.payShares.g1_sam.pay, now.payShares.g1_sam.shares, now.payShares.g1_sam.note], [21429, '1.5 shares', 'Ran sound']);
  assert.deepEqual(now.payShares.g1_eli.reimb, [{ label: 'Gas · Elks Lodge', cents: 4000 }]);
  assert.deepEqual(['lee', 'sam', 'eli'].map((m) => [now.payShares['old1_' + m].pay, now.payShares['old1_' + m].tracked]), [[10000, false], [10000, false], [10000, false]]);
  assert.ok(!JSON.stringify(now.payShares).match(/"gross"|"exp"|Bar tab|"lineup"/), 'no payout totals in any part');
  // The debrief's payment notes: the leaders' record has them; the band-wide debrief keeps none.
  assert.equal(now.debriefPay.e1.payment, '$600 cash from Joe, $100 to the sound guy');
  assert.equal(now.gigdebriefs.e1.payment, '');
  assert.equal(now.gigdebriefs.e1.well, 'Packed floor', 'the rest of the debrief is untouched');
  assert.equal(now.debriefPay.e2, undefined);
  // Idempotent: the dry run shows nothing to do; applying it changes nothing.
  const again = run(['dry-run', '--project', PROJECT, '--band', BAND]);
  assert.match(again.out, /Parts: 6 \(0 to add, 0 to change, 0 to remove\)\.[\s\S]*notes to move to the leaders' record: 0\.[\s\S]*Nothing to change\./);
  assert.deepEqual(planFor({ pay: now.pay, members: ROSTER, shares: now.payShares, debriefs: now.gigdebriefs, debriefPay: now.debriefPay }).writes, []);
  // Rollback: the band exactly as it was before the apply.
  const rb = run(['rollback', '--project', PROJECT, '--band', BAND, '--undo', undo]);
  assert.equal(rb.code, 0, rb.out);
  assert.match(rb.out, /ROLLED BACK: 9 records put back\./);
  assert.deepEqual(await snapshot(), start, 'rollback restores every record the apply touched');
  assert.equal(run(['rollback', '--project', PROJECT, '--band', 'another-band', '--undo', undo]).code, 2, 'an undo file is for its own band only');
});

// PAY-OPEN-SETTING (request 433, Dec 24): the original band shares its money (--pay-open); payment terms saved beside
// the booking contact move to their own record (gigTerms), the contact stays leaders-only in gigPrivate.
test('PPM4 --pay-open turns on "Bandmates see the band\'s money", moves gig terms off the contact record; rerun changes nothing; rollback restores both', async () => {
  const OB = 'bands/harbor-lights-open';
  const terms = { v: 1, fee: 'flat', cents: 90000, bal: 'night', how: 'cash', notes: 'Meal included' };
  const b = db.batch();
  b.set(db.doc(OB), { bandId: 'harbor-lights-open', name: 'Harbor Lights Open' });
  b.set(db.doc(OB + '/members/lee'), { name: 'Lee Park', order: 0, status: 'active' });
  b.set(db.doc(OB + '/gigPrivate/gx'), { contact: 'Dee 555-0199', terms });
  b.set(db.doc(OB + '/gigPrivate/gy'), { contact: 'Joe 555-0100' });
  await b.commit();
  const look = async () => ({ band: (await db.doc(OB).get()).data(), gigPrivate: await readAll(OB + '/gigPrivate'), gigTerms: await readAll(OB + '/gigTerms') });
  const start = await look();
  const dry = run(['dry-run', '--project', PROJECT, '--band', 'harbor-lights-open', '--pay-open']);
  assert.equal(dry.code, 0, dry.out);
  assert.match(dry.out, /Gig payment terms to move to their own record: 1\. Bandmates see the band's money: turn on\./);
  assert.deepEqual(await look(), start, 'the dry run wrote nothing');
  const plain = run(['dry-run', '--project', PROJECT, '--band', 'harbor-lights-open']);
  assert.match(plain.out, /Bandmates see the band's money: unchanged\./, 'without --pay-open the setting is left alone');
  assert.notEqual(fpOf(plain.out), fpOf(dry.out), 'the two plans differ');
  const undo = path.join(PRIV, 'undo-open.json');
  const ap = run(['apply', '--project', PROJECT, '--band', 'harbor-lights-open', '--pay-open', '--plan', fpOf(dry.out), '--undo', undo]);
  assert.equal(ap.code, 0, ap.out);
  const now = await look();
  assert.equal(now.band.payOpen, true);
  assert.equal(now.band.name, 'Harbor Lights Open', 'the rest of the band record is untouched');
  assert.deepEqual(now.gigTerms.gx, { terms });
  assert.deepEqual(now.gigPrivate.gx, { contact: 'Dee 555-0199' }, 'the contact stays, without the terms');
  assert.deepEqual(now.gigPrivate.gy, { contact: 'Joe 555-0100' });
  const again = run(['dry-run', '--project', PROJECT, '--band', 'harbor-lights-open', '--pay-open']);
  assert.match(again.out, /terms to move to their own record: 0\. Bandmates see the band's money: on already\.[\s\S]*Nothing to change\./);
  const rb = run(['rollback', '--project', PROJECT, '--band', 'harbor-lights-open', '--undo', undo]);
  assert.equal(rb.code, 0, rb.out);
  assert.deepEqual(await look(), start, 'rollback puts the band record and the gig records back exactly');
});
