'use strict';

/**
 * Scheduler entry point for private-band rehearsal reminders.
 *
 * index.js wires this to onSchedule only when OOT_BAND_REMINDER_SCHEDULE=1 at deploy
 * time (not set anywhere), so nothing is scheduled in production. Firestore access:
 *   - production: only when liveConfig's gates allow Admin SDK use (all off by default);
 *   - local test: OOT_BAND_REMINDER_EMULATOR=1 with FIRESTORE_EMULATOR_HOST on 127.0.0.1 /
 *     localhost and a demo-* project id (the Firebase emulator convention).
 * Push is sent only when liveConfig allows it and a sender is supplied (never here).
 *
 * "now" is the scheduler's scheduleTime when given, so a test can advance the clock
 * exactly as Cloud Scheduler would.
 */

const { runBandProposalReminderSweep } = require('./bandProposalReminderSweep');
const { evaluateLiveEnablement } = require('./liveConfig');

function emulatorAllowed(env) {
  const host = String(env.FIRESTORE_EMULATOR_HOST || '');
  const project = String(env.OOT_EMULATOR_PROJECT || env.GCLOUD_PROJECT || '');
  return env.OOT_BAND_REMINDER_EMULATOR === '1'
    && /^(127\.0\.0\.1|localhost):\d+$/.test(host)
    && /^demo-/.test(project);
}

function resolveDb(env, options) {
  if (options.db) return { db: options.db, via: 'injected' };
  const cfg = evaluateLiveEnablement(env);
  const emulator = emulatorAllowed(env);
  if (!cfg.canUseAdmin && !emulator) return { db: null, via: 'disabled', config: cfg };
  const admin = require('firebase-admin');
  const name = emulator ? 'oot-band-reminders-emulator' : 'oot-band-reminders';
  let app = admin.apps.find((a) => a && a.name === name);
  if (!app) app = admin.initializeApp(emulator ? { projectId: env.OOT_EMULATOR_PROJECT || env.GCLOUD_PROJECT } : {}, name);
  return { db: app.firestore(), via: emulator ? 'emulator' : 'admin', config: cfg };
}

/**
 * One scheduler tick. options: { env, scheduleTime?, nowMs?, db?, sendPush? }
 * Returns { ran, via, nowMs, ...sweep result } or { ran:false, reason }.
 */
async function runBandReminderSchedulerTick(options) {
  options = options || {};
  const env = options.env || process.env;
  const nowMs = options.nowMs != null ? Number(options.nowMs)
    : (options.scheduleTime ? Date.parse(options.scheduleTime) : Date.now());
  const { db, via } = resolveDb(env, options);
  if (!db) return { ran: false, via, reason: 'firestore-disabled', nowMs };
  const result = await runBandProposalReminderSweep({ db, nowMs, env, sendPush: options.sendPush });
  return Object.assign({ ran: true, via, nowMs }, result);
}

module.exports = { runBandReminderSchedulerTick, emulatorAllowed };
