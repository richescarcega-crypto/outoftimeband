'use strict';
// Private-band reminder scheduler: stays off unless explicitly allowed; uses scheduleTime as "now".
const assert = require('assert');
const { runBandReminderSchedulerTick, emulatorAllowed } = require('../src/bandReminderScheduler');

(async function () {
  let r = await runBandReminderSchedulerTick({ env: {} });
  assert.deepStrictEqual([r.ran, r.reason], [false, 'firestore-disabled']);
  // Emulator mode needs a local host AND a demo- project.
  assert.strictEqual(emulatorAllowed({ OOT_BAND_REMINDER_EMULATOR: '1', FIRESTORE_EMULATOR_HOST: '127.0.0.1:8085', GCLOUD_PROJECT: 'demo-x' }), true);
  assert.strictEqual(emulatorAllowed({ OOT_BAND_REMINDER_EMULATOR: '1', FIRESTORE_EMULATOR_HOST: 'firestore.googleapis.com:443', GCLOUD_PROJECT: 'demo-x' }), false);
  assert.strictEqual(emulatorAllowed({ OOT_BAND_REMINDER_EMULATOR: '1', FIRESTORE_EMULATOR_HOST: '127.0.0.1:8085', GCLOUD_PROJECT: 'real-project' }), false);
  r = await runBandReminderSchedulerTick({ env: { OOT_BAND_REMINDER_EMULATOR: '1', FIRESTORE_EMULATOR_HOST: '127.0.0.1:8085', GCLOUD_PROJECT: 'prod' } });
  assert.strictEqual(r.ran, false);
  // scheduleTime is "now"; an injected empty database scans nothing; push stays off.
  const emptyDb = { collectionGroup: () => ({ where: () => ({ get: async () => ({ forEach() {} }) }) }) };
  r = await runBandReminderSchedulerTick({ env: {}, db: emptyDb, scheduleTime: '2026-12-01T10:00:00.000Z' });
  assert.deepStrictEqual([r.ran, r.via, r.nowMs, r.push, r.scanned, r.sent.length], [true, 'injected', Date.parse('2026-12-01T10:00:00.000Z'), 'disabled', 0, 0]);
  console.log('PASS: band reminder scheduler tests (7 cases)');
})().catch((e) => { console.error(e); process.exit(1); });
