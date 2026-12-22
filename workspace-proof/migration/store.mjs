// Firestore access for the r968 → private-band migration rehearsal.
//
// LOCAL EMULATOR ONLY. `openDb` refuses unless FIRESTORE_EMULATOR_HOST points at a
// loopback emulator and the project id starts with `demo-` (demo projects never reach
// Google). Nothing here can read or write production Firestore.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// firebase-admin is the Functions package's dependency; reuse it rather than add a second copy.
const require = createRequire(path.join(__dirname, '..', '..', 'functions', 'package.json'));
const admin = require('firebase-admin');

const apps = new Map();
export function assertEmulatorOnly(projectId) {
  const host = process.env.FIRESTORE_EMULATOR_HOST || '';
  if (!/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(host)) throw new Error(`refusing: FIRESTORE_EMULATOR_HOST must be a local emulator (got "${host}")`);
  if (!String(projectId).startsWith('demo-')) throw new Error(`refusing: project "${projectId}" is not a demo- (offline) project`);
}
export function openDb(projectId) {
  assertEmulatorOnly(projectId);
  if (!apps.has(projectId)) apps.set(projectId, admin.initializeApp({ projectId }, 'mig-' + projectId));
  return apps.get(projectId).firestore();
}
export const FieldValue = admin.firestore.FieldValue;
export const Timestamp = admin.firestore.Timestamp;

// ── Plain JSON for comparing and saving trees (Timestamps → {__ts: millis}) ──
export function toPlain(v) {
  if (v instanceof admin.firestore.Timestamp) return { __ts: v.toMillis() };
  if (Array.isArray(v)) return v.map(toPlain);
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v).sort()) o[k] = toPlain(v[k]); return o; }
  return v;
}
export function fromPlain(v) {
  if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 1 && typeof v.__ts === 'number') return admin.firestore.Timestamp.fromMillis(v.__ts);
  if (Array.isArray(v)) return v.map(fromPlain);
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = fromPlain(v[k]); return o; }
  return v;
}

/** Every document under a document (and the document itself): { 'bands/x/events/1': {...} }. */
export async function exportTree(db, docPath) {
  const out = {};
  async function walkDoc(ref) {
    const snap = await ref.get();
    if (snap.exists) out[ref.path] = toPlain(snap.data());
    for (const col of await ref.listCollections()) await walkCol(col);
  }
  async function walkCol(col) {
    for (const ref of await col.listDocuments()) await walkDoc(ref);
  }
  await walkDoc(db.doc(docPath));
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}
/** Root collections as r968 keeps them: { collection: { docId: data } }. */
export async function exportRootCollections(db, names) {
  const out = {};
  for (const name of names) {
    const qs = await db.collection(name).get();
    out[name] = {};
    qs.forEach((d) => { out[name][d.id] = toPlain(d.data()); });
  }
  return out;
}

/** Make the tree under docPath exactly `baseline` (a previous exportTree): delete extras, rewrite the rest. */
export async function restoreTree(db, docPath, baseline) {
  const now = await exportTree(db, docPath);
  const ops = [];
  for (const p of Object.keys(now)) if (!(p in baseline)) ops.push({ del: p });
  for (const [p, data] of Object.entries(baseline)) if (JSON.stringify(now[p]) !== JSON.stringify(data)) ops.push({ set: p, data });
  await commitOps(db, ops);
  return { deleted: ops.filter((o) => o.del).length, rewritten: ops.filter((o) => o.set).length };
}

/** Batched writes: at most `size` documents and ~4 MB per batch. `onBatch(n, done)` runs after each commit. */
export async function commitOps(db, ops, onBatch, size = 400) {
  let i = 0, n = 0;
  while (i < ops.length) {
    const batch = db.batch(); let bytes = 0, k = 0;
    while (i < ops.length && k < size) {
      const op = ops[i], b = op.data ? JSON.stringify(op.data).length : 100;
      if (k > 0 && bytes + b > 4e6) break;
      if (op.del) batch.delete(db.doc(op.del));
      else batch.set(db.doc(op.set), fromPlain(op.data), op.merge ? { merge: true } : undefined);
      bytes += b; k++; i++;
    }
    await batch.commit();
    n++;
    if (onBatch) await onBatch(n, i);
  }
}

/** Compare two trees: { same, onlyA, onlyB, changed } (paths). */
/** A musician's "last opened Pay" marker (members/{uid}/settings/seen): the app writes it whenever Pay is on screen,
 *  so a restore done while a bandmate has Pay open can differ there without anything being wrong (RESTORE-SEEN-MARK). */
export const APP_USE_PATH = /\/members\/[^/]+\/settings\/seen$/;
/** diffTrees, with app-use markers set aside: { same, appUse: [paths that differ only in those markers], ...diff }. */
export function diffTreesIgnoringAppUse(a, b) {
  const d = diffTrees(a, b), keep = (p) => !APP_USE_PATH.test(p);
  const appUse = [...d.onlyA, ...d.onlyB, ...d.changed].filter((p) => !keep(p));
  const r = { onlyA: d.onlyA.filter(keep), onlyB: d.onlyB.filter(keep), changed: d.changed.filter(keep) };
  return { same: !r.onlyA.length && !r.onlyB.length && !r.changed.length, appUse, ...r };
}
export function diffTrees(a, b) {
  const onlyA = [], onlyB = [], changed = [];
  for (const p of Object.keys(a)) { if (!(p in b)) onlyA.push(p); else if (JSON.stringify(a[p]) !== JSON.stringify(b[p])) changed.push(p); }
  for (const p of Object.keys(b)) if (!(p in a)) onlyB.push(p);
  return { same: !onlyA.length && !onlyB.length && !changed.length, onlyA, onlyB, changed };
}
