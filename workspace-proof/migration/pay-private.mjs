#!/usr/bin/env node
// PAY-PRIVATE (Rich, Dec 24: "Members should only see their own pay"): turn a band's existing pay log into
// leader-only payouts plus each person's own part (bands/{b}/payShares/{payId}_{personId}), and move the debrief
// payment notes (which can name the fee) off the band-wide debrief into bands/{b}/debriefPay (leaders only).
//
// LOCAL ONLY. This tool refuses to run unless it is pointed at a local Firestore emulator and an offline demo- project.
// It never reaches production or live band data. The live run needs Rich's yes and a separate, reviewed change
// (docs/audit/2026-11-29-app-audit/PAY-PRIVATE.md). Once the new rules are live, a leader's app keeps the parts in step
// by itself (js/oot-pay.js syncShares) and moves old payment notes (js/oot-app.js _ootDebriefPayMove); this tool does
// the same for a band in one go, so musicians see their pay before a leader next opens the app.
//
//   dry-run  --project demo-… --band <band id>
//            Reads the band and prints what would change (parts to add, change or remove; notes to move) and a PLAN
//            FINGERPRINT. Writes nothing.
//   apply    --project demo-… --band <band id> --plan <fingerprint> --undo <file.json>
//            Re-reads the band; refuses if anything changed since the dry run (the fingerprint differs). Saves every
//            record it will touch, as it is now, to the undo file first, then writes. Running it again changes nothing
//            (the dry run then shows an empty plan).
//   rollback --project demo-… --band <band id> --undo <file.json>
//            Puts every record the apply touched back exactly as the undo file has it (removes what the apply added).
//   --pay-open (dry-run and apply, PAY-OPEN-SETTING, request 433): also turn on "Bandmates see the band's money"
//            (bands/{b}.payOpen = true), so every musician sees the band's pay as before PAY-PRIVATE. For a band that
//            shares everything; Rich's own band (Out of Time) gets it. Rollback puts the band record back as it was.
//
// PAY-OPEN-SETTING also moves any payment terms saved in gigPrivate (beside the booking contact) to their own record,
// gigTerms/{gigId}, which musicians may read when the band's money is open; the contact stays in gigPrivate.
//
// The parts are worked out by js/oot-pay-ledger.js shareDocs, the same function the app uses, from the band's pay log
// and its roster in the app's order (active profiles by `order`, then name; a stand-in an account has claimed is left
// out, as the app leaves it out). Payouts logged with who played don't depend on the roster at all.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { isMain } from './is-main.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const L = require(path.join(__dirname, '..', '..', 'js', 'oot-pay-ledger.js'));
const KIND = 'oot-pay-private-undo-1';
const sha = (v) => crypto.createHash('sha256').update(JSON.stringify(v === undefined ? null : v)).digest('hex').slice(0, 16);

/** Why the tool must not connect, or [] when it may (local emulator and demo- project only). */
export function localRefusals(projectId, env = process.env) {
  const out = [];
  if (!projectId || projectId === true) out.push('Give --project demo-<name> (an offline emulator project).');
  else if (!String(projectId).startsWith('demo-')) out.push('Local only: the project must be an offline demo- project. This tool never runs against production.');
  if (!/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(env.FIRESTORE_EMULATOR_HOST || '')) out.push('Local only: set FIRESTORE_EMULATOR_HOST to a local Firestore emulator (127.0.0.1:<port>).');
  if (env.GOOGLE_APPLICATION_CREDENTIALS) out.push('A service-account key is set (GOOGLE_APPLICATION_CREDENTIALS): unset it. This tool never uses one.');
  return out;
}
export async function openLocalDb(projectId, env = process.env) {
  const no = localRefusals(projectId, env);
  if (no.length) throw Object.assign(new Error('Not connecting:\n - ' + no.join('\n - ')), { code: 'refused' });
  const admin = createRequire(path.join(__dirname, '..', '..', 'functions', 'package.json'))('firebase-admin');
  const name = 'pay-private-' + projectId;
  const app = admin.apps.find((a) => a && a.name === name) || admin.initializeApp({ projectId }, name);
  return app.firestore();
}

/** The roster in the app's order (js/oot-chat-store.js + _ootRosterShown). */
export function appRoster(profiles) {
  const list = Object.entries(profiles || {}).filter(([, d]) => !d.status || d.status === 'active')
    .map(([id, d]) => ({ id: String(id), name: String(d.name || d.displayName || id), order: typeof d.order === 'number' ? d.order : 1e9, r968Id: typeof d.r968Id === 'number' ? d.r968Id : null, mergedR968: typeof d.mergedR968 === 'number' ? d.mergedR968 : null }));
  const claimed = new Set(list.filter((m) => m.mergedR968 != null).map((m) => m.mergedR968));
  return list.filter((m) => !(m.r968Id != null && m.mergedR968 == null && claimed.has(m.r968Id)))
    .sort((a, b) => (a.order - b.order) || a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1))
    .map((m) => ({ id: m.id, name: m.name }));
}

async function readCol(db, p) { const out = {}; (await db.collection(p).get()).forEach((d) => { out[d.id] = d.data(); }); return out; }
async function readBand(db, band) {
  const B = 'bands/' + band;
  if (!(await db.doc(B).get()).exists) throw Object.assign(new Error(`No band "${band}" here.`), { code: 'no-band' });
  const [pay, members, shares, debriefs, debriefPay, gigPrivate, gigTerms, bandDoc] = await Promise.all([readCol(db, B + '/pay'), readCol(db, B + '/members'), readCol(db, B + '/payShares'), readCol(db, B + '/gigdebriefs'), readCol(db, B + '/debriefPay'), readCol(db, B + '/gigPrivate'), readCol(db, B + '/gigTerms'), db.doc(B).get().then((d) => d.data() || {})]);
  return { pay, members, shares, debriefs, debriefPay, gigPrivate, gigTerms, band: bandDoc };
}

/**
 * What the band needs (pure): { writes: [{path, data}], deletes: [path], blanks: [path] (debrief payment notes moved),
 * summary, fingerprint }. Paths are relative to the band.
 */
export function planFor(state, opts = {}) {
  const entries = Object.entries(state.pay).map(([id, d]) => Object.assign({ id }, d));
  const want = L.shareDocs(entries, appRoster(state.members));
  const writes = [], deletes = [], blanks = [];
  let added = 0, changed = 0;
  for (const [id, d] of Object.entries(want)) {
    if (L.sameShare(d, state.shares[id])) continue;
    writes.push({ path: 'payShares/' + id, data: d });
    if (state.shares[id]) changed++; else added++;
  }
  for (const id of Object.keys(state.shares)) if (!want[id]) deletes.push('payShares/' + id);
  for (const [id, d] of Object.entries(state.debriefs)) {
    const note = d && typeof d.payment === 'string' ? d.payment : '';
    if (!note) continue;
    const there = state.debriefPay[id];
    if (!(there && there.payment)) writes.push({ path: 'debriefPay/' + id, data: { payment: note.slice(0, 2000), lastEditedBy: String(d.lastEditedBy || ''), lastEditedAt: Number(d.lastEditedAt) || 0 } });
    blanks.push('gigdebriefs/' + id);
  }
  // PAY-OPEN-SETTING: payment terms beside the booking contact move to gigTerms (a newer copy there wins).
  let termsMoved = 0;
  for (const [id, d] of Object.entries(state.gigPrivate || {})) {
    if (!d || !d.terms || typeof d.terms !== 'object') continue;
    if (!(state.gigTerms && state.gigTerms[id] && state.gigTerms[id].terms)) writes.push({ path: 'gigTerms/' + id, data: { terms: d.terms } });
    const rest = Object.assign({}, d); delete rest.terms;
    writes.push({ path: 'gigPrivate/' + id, data: rest });
    termsMoved++;
  }
  // PAY-OPEN-SETTING: "Bandmates see the band's money", when asked for (--pay-open).
  const bandSets = opts.payOpen === true && (state.band || {}).payOpen !== true ? { payOpen: true } : null;
  const payouts = entries.filter((e) => !e.kind || e.kind === 'gig').length;
  const summary = { payouts, parts: Object.keys(want).length, partsAdded: added, partsChanged: changed, partsRemoved: deletes.length, notesMoved: blanks.length, termsMoved, payOpen: opts.payOpen === true ? ((state.band || {}).payOpen === true ? 'on already' : 'turn on') : 'unchanged' };
  // The fingerprint covers what the plan was made from and what it would write.
  const fingerprint = sha({ writes, deletes, blanks, bandSets, basis: sha([state.pay, state.members, state.shares, state.debriefs, state.debriefPay, state.gigPrivate || {}, state.gigTerms || {}, (state.band || {}).payOpen === true]) });
  return { writes, deletes, blanks, bandSets, summary, fingerprint };
}

export async function dryRun(db, band, opts = {}) {
  const plan = planFor(await readBand(db, band), opts);
  return plan;
}

/** Saves the before-state of every record the plan touches, then writes the plan (batches of 400). */
export async function apply(db, band, { plan: fp, undo, payOpen }) {
  if (!undo) throw Object.assign(new Error('Give --undo <file.json> (where to save what it changes, for rollback).'), { code: 'refused' });
  const state = await readBand(db, band);
  const plan = planFor(state, { payOpen });
  if (plan.fingerprint !== fp) throw Object.assign(new Error(`The band changed since the dry run (plan ${plan.fingerprint}, not ${fp}). Run the dry run again.`), { code: 'stale' });
  const B = 'bands/' + band;
  const before = {};
  const was = (p) => { const [col, id] = p.split('/'); const src = { payShares: state.shares, debriefPay: state.debriefPay, gigdebriefs: state.debriefs, gigPrivate: state.gigPrivate, gigTerms: state.gigTerms }[col]; return src && src[id] !== undefined ? src[id] : null; };
  for (const w of plan.writes) before[w.path] = was(w.path);
  for (const p of plan.deletes) before[p] = was(p);
  for (const p of plan.blanks) before[p] = was(p);
  if (plan.bandSets) before['.'] = state.band;   // the band record, whole (PAY-OPEN-SETTING)
  fs.mkdirSync(path.dirname(path.resolve(undo)), { recursive: true });
  fs.writeFileSync(undo, JSON.stringify({ kind: KIND, band, at: new Date().toISOString(), fingerprint: plan.fingerprint, before }, null, 2), { mode: 0o600 });
  const ops = [...plan.writes.map((w) => ['set', w.path, w.data]), ...plan.deletes.map((p) => ['delete', p]), ...plan.blanks.map((p) => ['blank', p])];
  if (plan.bandSets) ops.push(['merge', '.', plan.bandSets]);
  for (let i = 0; i < ops.length; i += 400) {
    const b = db.batch();
    for (const [op, p, data] of ops.slice(i, i + 400)) {
      const ref = db.doc(p === '.' ? B : B + '/' + p);
      if (op === 'set') b.set(ref, data); else if (op === 'merge') b.set(ref, data, { merge: true }); else if (op === 'delete') b.delete(ref); else b.update(ref, { payment: '' });
    }
    await b.commit();
  }
  return plan;
}

/** Puts back every record the apply touched, exactly as the undo file holds it. */
export async function rollback(db, band, { undo }) {
  const u = JSON.parse(fs.readFileSync(undo, 'utf8'));
  if (!u || u.kind !== KIND || u.band !== band) throw Object.assign(new Error('That file is not an undo file for this band from pay-private.mjs.'), { code: 'refused' });
  const B = 'bands/' + band, entries = Object.entries(u.before);
  for (let i = 0; i < entries.length; i += 400) {
    const b = db.batch();
    for (const [p, d] of entries.slice(i, i + 400)) { const ref = db.doc(p === '.' ? B : B + '/' + p); if (d == null) b.delete(ref); else b.set(ref, d); }
    await b.commit();
  }
  return { restored: entries.length };
}

function args(argv) { const a = { _: [] }; for (let i = 0; i < argv.length; i++) { const x = argv[i]; if (x.startsWith('--')) { const k = x.slice(2), v = argv[i + 1]; if (v == null || v.startsWith('--')) a[k] = true; else { a[k] = v; i++; } } else a._.push(x); } return a; }
function say(plan) {
  const s = plan.summary;
  return [`Payouts: ${s.payouts}. Parts: ${s.parts} (${s.partsAdded} to add, ${s.partsChanged} to change, ${s.partsRemoved} to remove).`,
 `Debrief payment notes to move to the leaders' record: ${s.notesMoved}.`,
    `Gig payment terms to move to their own record: ${s.termsMoved}. Bandmates see the band's money: ${s.payOpen}.`,
    plan.writes.length + plan.deletes.length + plan.blanks.length + (plan.bandSets ? 1 : 0) ? `PLAN FINGERPRINT ${plan.fingerprint}` : 'Nothing to change.'].join('\n');
}

if (isMain(import.meta.url)) {
  const a = args(process.argv.slice(2)), cmd = a._[0];
  (async () => {
    if (!['dry-run', 'apply', 'rollback'].includes(cmd)) throw Object.assign(new Error('Usage: pay-private.mjs dry-run|apply|rollback --project demo-… --band <id> [--pay-open] [--plan <fp> --undo <file>]'), { code: 'usage' });
    if (!a.band || a.band === true) throw Object.assign(new Error('Give --band <band id>.'), { code: 'usage' });
    const db = await openLocalDb(a.project);
    console.log(`LOCAL EMULATOR ${process.env.FIRESTORE_EMULATOR_HOST} · ${a.project} · band ${a.band}`);
    const payOpen = a['pay-open'] === true;
    if (cmd === 'dry-run') console.log(say(await dryRun(db, a.band, { payOpen })) + '\nDRY RUN: nothing written.');
    else if (cmd === 'apply') console.log(say(await apply(db, a.band, { plan: a.plan, undo: a.undo, payOpen })) + `\nAPPLIED. Undo file: ${a.undo}`);
    else console.log(`ROLLED BACK: ${(await rollback(db, a.band, { undo: a.undo })).restored} records put back.`);
    process.exit(0);
  })().catch((e) => { console.error(e.message); process.exit(e.code === 'refused' || e.code === 'usage' || e.code === 'stale' ? 2 : 1); });
}
