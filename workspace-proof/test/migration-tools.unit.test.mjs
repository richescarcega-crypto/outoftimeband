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
