#!/usr/bin/env node
// r968 → private band migration (REHEARSAL TOOL — local emulators only).
//
//   node migrate-r968.mjs snapshot     --out snap.json                      representative r968 records (labelled)
//   node migrate-r968.mjs load-source  --project demo-x --snapshot snap.json  put them in an emulator "r968" (stands in for production)
//   node migrate-r968.mjs export       --project demo-x --out snap.json       read r968's root collections (read-only)
//   node migrate-r968.mjs baseline     --project demo-y --band b --out base.json
//   node migrate-r968.mjs migrate      --project demo-y --band b --snapshot snap.json --identity id.json --manifest man.json
//                                      [--batch 25] [--images cache.json] [--home-frame 388x277] [--force]
//                                      [--roster-since YYYY-MM-DD] [--roster-history history.json]   (pay splits, MIGRATION §5)
//   node migrate-r968.mjs restore      --project demo-y --band b --baseline base.json
//
// Every Firestore handle comes from store.openDb, which refuses anything but a loopback emulator and a
// demo- project. Nothing here sends invitations, chat messages, e-mails or alerts: it writes documents
// only, and none of the band's notification paths (Cloud Functions, push) run against the emulator.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { openDb, exportTree, exportRootCollections, restoreTree, commitOps, toPlain, diffTrees, diffTreesIgnoringAppUse } from './store.mjs';
import { mapR968, MOVED, ARCHIVED } from './map-r968.mjs';
import { representativeR968, R968_MEMBERS, FAMILIAR } from './representative-r968.mjs';
import { encodeR968Images, makeR968Flyer } from './images-r968.mjs';
import { isMain } from './is-main.mjs';

export const OOT_TAGLINE = 'Where Rock & Roll Meets the Dance Floor';
/** Out of Time's Facebook and Instagram, as r968's Home buttons opened them (tracking parameters dropped). */
export const OOT_LINKS = { facebook: 'https://www.facebook.com/profile.php?id=61565057075702', instagram: 'https://www.instagram.com/outoftimecoverband/' };
/** The band links to carry in: each one only where the band's field is empty (or already this value). -> {…} | null */
export function pickLinks(current, wanted) {
  let out = null;
  for (const k of ['facebook', 'instagram']) {
    const want = String((wanted || {})[k] || '').trim(), have = String((current || {})[k] || '').trim();
    if (want && (!have || have === want)) (out = out || {})[k] = want;
  }
  return out;
}
export const R968_COLLECTIONS = [...MOVED, ...ARCHIVED];
export const hash = (v) => crypto.createHash('sha256').update(JSON.stringify(toPlain(v))).digest('hex').slice(0, 16);
// Read receipts change whenever someone reads a message: that is not the band editing it. They are left out
// when deciding whether a message changed, and kept (merged) when a rerun rewrites it.
export const isMsg = (p) => /\/messages\/[^/]+$/.test(p);
// Likewise a rehearsal proposal's reminder bookkeeping: the app's automatic reminders write it (e.g. to a musician
// who just joined), which is not the band changing the proposal.
const isProposal = (p) => /\/proposals\/[^/]+$/.test(p);
export const forCompare = (p, d) => {
  if (!d) return d;
  if (isMsg(p)) { const { seenBy, ...rest } = d; return rest; }
  if (isProposal(p)) { const { reminderState, ...rest } = d; return rest; }
  return d;
};
export const pick = (o, keys) => { const r = {}; for (const k of keys) if (o && o[k] !== undefined) r[k] = o[k]; return r; };
// Images are encoded once with the placeholder uploader 'OWNER'; the band's owner is recorded as uploader.
const ownedBy = (d, uid) => { const r = { ...d }; for (const k of ['uploadedBy', 'createdBy', 'updatedBy']) if (r[k] === 'OWNER') r[k] = uid; return r; };
const readJson = (f, d) => (f && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d);
const writeJson = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 1));

export async function buildRepresentativeSnapshot(today = new Date()) {
  const probe = representativeR968({ today });
  const g = probe.collections.events[probe.meta.familiarGigId];
  const d = new Date(g.date + 'T12:00:00');
  const flyerData = await makeR968Flyer({ venue: FAMILIAR.venue, date: d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), time: '8:00 PM' });
  return representativeR968({ today, flyerData });
}

/** Stand-in for production r968: the snapshot's records in an emulator's root collections. */
export async function loadSource(db, snap) {
  const ops = [];
  for (const [col, docs] of Object.entries(snap.collections)) for (const [id, data] of Object.entries(docs)) ops.push({ set: col + '/' + id, data });
  await commitOps(db, ops);
  return ops.length;
}

/**
 * Copy a snapshot into a band. Safe to interrupt and rerun:
 *  - every document has a fixed path, so a rerun rewrites the same documents (no duplicates);
 *  - the manifest records what the last run wrote (path → hash). On the next run, a document the band has
 *    changed since then (its hash differs) is a conflict: it is left alone and reported, unless --force;
 *  - a document the last run wrote that the new snapshot no longer has (deleted in r968, or a stand-in
 *    replaced by the musician's account) is removed — unless the band changed it.
 */
export async function migrate(db, o) {
  const B = 'bands/' + o.bandId;
  const band = await db.doc(B).get();
  if (!band.exists) throw new Error(`band ${o.bandId} doesn't exist: the band's owner creates it in the app first`);
  const bandName = o.bandName || band.data().name;
  const ownerUid = band.data().ownerUid;
  const identity = { ...(o.identity || {}) };
  if (o.ownerR968Id != null && !identity[o.ownerR968Id]) identity[o.ownerR968Id] = ownerUid;   // the owner is always linked
  const joinedRoster = {};
  const joinedContacts = {};
  for (const uid of Object.values(identity)) {
    const s = await db.doc(`${B}/members/${uid}`).get(); if (s.exists) joinedRoster[uid] = s.data(); else throw new Error(`identity maps to ${uid}, who isn't in the band yet`);
    const c = await db.doc(`${B}/memberContacts/${uid}`).get(); if (c.exists) joinedContacts[uid] = c.data();
  }
  const images = o.images || { images: {}, mediaDocs: [] };
  // Band links: each one only where the band's field is empty (or already this value) — a link the owner entered is kept.
  let links = null;
  if (o.links) {
    const cur = ((await db.doc(`${B}/branding/current`).get()).data() || {}).links || {};
    links = pickLinks(cur, o.links);
  }
  // Copied records carry the snapshot's time (not the clock), so a rerun of the same snapshot writes identical documents.
  const at = o.at || Number(o.snapshot.meta && o.snapshot.meta.at) || 0;
  const { ops, report } = mapR968(o.snapshot, { bandId: o.bandId, bandName, ownerR968Id: o.ownerR968Id, identity, joinedRoster, joinedContacts,
    images: images.images, mediaDocs: images.mediaDocs.map((m) => ({ ...m, data: ownedBy(m.data, identity[o.ownerR968Id]) })),
    tagline: o.tagline, links, at, rosterSince: o.rosterSince, rosterHistory: o.rosterHistory });

  const prev = o.manifest || { runs: [], written: {} };
  const want = {}; for (const op of ops) want[op.set] = op;
  const conflicts = [], deletes = [];
  // What the band changed since the last copy (compared field by field with what that copy wrote).
  const prevPaths = Object.keys(prev.written);
  for (let i = 0; i < prevPaths.length; i += 200) {
    const refs = prevPaths.slice(i, i + 200).map((p) => db.doc(p));
    const snaps = refs.length ? await db.getAll(...refs) : [];
    snaps.forEach((s, j) => {
      const p = prevPaths[i + j], w = prev.written[p];
      // Planned by an interrupted run but never confirmed written: not the band's change; write it now.
      if (w.pending) { if (!want[p] && s.exists && hash(forCompare(p, w.fields ? pick(s.data(), w.fields) : s.data())) === w.hash) deletes.push({ del: p }); return; }
      const now = s.exists ? forCompare(p, w.fields ? pick(s.data(), w.fields) : s.data()) : null;
      const changed = !s.exists || hash(now) !== w.hash;
      if (changed && !o.force) { conflicts.push({ path: p, reason: s.exists ? 'changed in the app since the last copy' : 'deleted in the app since the last copy' }); delete want[p]; return; }
      if (!want[p] && s.exists) deletes.push({ del: p });
      if (want[p] && s.exists && isProposal(p) && s.data().reminderState) {
        // Keep the reminders already sent (under each musician's id now); the copy's own entries fill the rest.
        const link = (id) => { const m = /^r968-(\d+)$/.exec(id); return m && identity[m[1]] ? identity[m[1]] : id; };
        const sent = {}; for (const [k, v] of Object.entries(s.data().reminderState)) sent[link(k)] = v;
        want[p] = { ...want[p], data: { ...want[p].data, reminderState: { ...(want[p].data.reminderState || {}), ...sent } } };
      }
      if (want[p] && s.exists && isMsg(p) && Array.isArray(s.data().seenBy)) {
        const link = (id) => { const m = /^r968-(\d+)$/.exec(id); return m && identity[m[1]] ? identity[m[1]] : id; };
        want[p] = { ...want[p], data: { ...want[p].data, seenBy: [...new Set([...(want[p].data.seenBy || []), ...s.data().seenBy].map(link))] } };
      }
    });
  }
  // Leave out what is already exactly so: a repeat run writes nothing, and the audit shows what really changes.
  const unchanged = [], unchangedOps = [], willCreate = new Set();
  const wantPaths = Object.keys(want);
  for (let i = 0; i < wantPaths.length; i += 200) {
    const chunk = wantPaths.slice(i, i + 200);
    const snaps = await db.getAll(...chunk.map((p) => db.doc(p)));
    snaps.forEach((s, j) => {
      const p = chunk[j], op = want[p];
      if (!s.exists) { willCreate.add(p); return; }
      const cur = op.merge ? pick(s.data(), Object.keys(op.data)) : s.data();
      if (hash(cur) === hash(op.data)) { unchanged.push(p); unchangedOps.push(op); delete want[p]; }
    });
  }
  const writes = Object.values(want);
  // The plan's fingerprint: what this run would write, delete and leave as a conflict. The live tool's --apply
  // refuses unless it matches the dry run the person reviewed (nothing changed in between).
  const fingerprint = crypto.createHash('sha256').update(JSON.stringify({
    w: writes.map((op) => [op.set, op.merge ? 'm' : 's', hash(op.data)]).sort((x, y) => (x[0] < y[0] ? -1 : 1)),
    d: deletes.map((d) => d.del).sort(), c: conflicts.map((c) => c.path).sort() })).digest('hex').slice(0, 16);
  const plan = { fingerprint, creates: writes.filter((op) => willCreate.has(op.set)).map((op) => op.set), updates: writes.filter((op) => !willCreate.has(op.set)).map((op) => op.set),
    deletes: deletes.map((d) => d.del), conflicts, unchanged: unchanged.length };
  if (o.dryRun) return { dryRun: true, report, plan, conflicts, deletes: deletes.length, writes: writes.length, unchanged: unchanged.length, fingerprint };
  if (o.expectFingerprint && o.expectFingerprint !== fingerprint) {
    const e = new Error(`the plan changed since the dry run (expected ${o.expectFingerprint}, now ${fingerprint}): nothing was written — dry-run again and review`);
    e.code = 'plan-changed'; throw e;
  }
  const manifest = { runs: prev.runs.concat([{ at, startedAt: Date.now(), planned: writes.length, deletes: deletes.length, conflicts: conflicts.length, finished: false }]),
    written: { ...prev.written } };
  for (const d of deletes) delete manifest.written[d.del];
  // Record what this run will write before writing it, so an interrupted run's next attempt knows the paths.
  for (const op of writes) manifest.written[op.set] = op.merge ? { hash: hash(op.data), fields: Object.keys(op.data), pending: true } : { hash: hash(forCompare(op.set, op.data)), pending: true };
  // Already exactly so: recorded as written (the copy's own), nothing to do.
  for (const op of unchangedOps) manifest.written[op.set] = op.merge ? { hash: hash(op.data), fields: Object.keys(op.data) } : { hash: hash(forCompare(op.set, op.data)) };
  if (o.manifestFile) writeJson(o.manifestFile, manifest);
  let batches = 0;
  const all = [...deletes, ...writes];
  await commitOps(db, all, async (n, done) => {
    batches = n;
    for (const op of all.slice(0, done)) if (op.set && manifest.written[op.set]) delete manifest.written[op.set].pending;
    if (o.manifestFile) writeJson(o.manifestFile, manifest);
    if (o.log) o.log(`committed batch ${n} (${done}/${deletes.length + writes.length})`);
    if (o.stopAfterBatches && n >= o.stopAfterBatches) { const e = new Error('stopped on purpose after batch ' + n); e.stopped = true; throw e; }
  }, o.batch || 400);
  manifest.runs[manifest.runs.length - 1].finished = true;
  manifest.runs[manifest.runs.length - 1].finishedAt = Date.now();
  if (o.manifestFile) writeJson(o.manifestFile, manifest);
  return { report, conflicts, deletes: deletes.length, writes: writes.length, unchanged: unchanged.length, plan, fingerprint, batches, manifest };
}

/**
 * The r968 → account links the band's owner confirmed in the app (bands/{b}/r968Links, status 'confirmed').
 * Unconfirmed claims are never used. A link is skipped (and listed) when the account is no longer an active
 * member, or when two confirmed links name the same account. -> { identity: { n: uid }, skipped: [...] }
 */
export async function identityFromBand(db, bandId) {
  const qs = await db.collection(`bands/${bandId}/r968Links`).get();
  const identity = {}, skipped = [], byUid = {};
  const rows = []; qs.forEach((d) => rows.push(d.data()));
  for (const l of rows) if (l.status === 'confirmed') byUid[l.uid] = (byUid[l.uid] || 0) + 1;
  for (const l of rows) {
    if (l.status !== 'confirmed') { skipped.push({ r968: l.r968Id, reason: 'not confirmed' }); continue; }
    if (byUid[l.uid] > 1) { skipped.push({ r968: l.r968Id, reason: 'the same account is confirmed for more than one musician' }); continue; }
    const m = await db.doc(`bands/${bandId}/memberships/${l.uid}`).get();
    if (!m.exists || m.data().status !== 'active') { skipped.push({ r968: l.r968Id, reason: 'that account is not an active member' }); continue; }
    identity[String(l.r968Id)] = l.uid;
  }
  return { identity, skipped };
}

// ── CLI ──
async function main(argv) {
  const [cmd, ...rest] = argv;
  const a = {}; for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) { const k = rest[i].slice(2); a[k] = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : true; }
  const log = (s) => console.log(s);
  if (cmd === 'snapshot') { writeJson(a.out, await buildRepresentativeSnapshot()); return log('wrote ' + a.out); }
  if (cmd === 'load-source') return log('loaded ' + await loadSource(openDb(a.project), readJson(a.snapshot)) + ' r968 documents');
  if (cmd === 'export') { const snap = { meta: { kind: 'export of ' + a.project, at: Date.now() }, collections: await exportRootCollections(openDb(a.project), R968_COLLECTIONS) }; writeJson(a.out, snap); return log('wrote ' + a.out); }
  if (cmd === 'baseline') { writeJson(a.out, await exportTree(openDb(a.project), 'bands/' + a.band)); return log('wrote ' + a.out); }
  if (cmd === 'restore') { const r = await restoreTree(openDb(a.project), 'bands/' + a.band, readJson(a.baseline)); const d = diffTreesIgnoringAppUse(await exportTree(openDb(a.project), 'bands/' + a.band), readJson(a.baseline)); return log(JSON.stringify({ ...r, matchesBaseline: d.same, ...(d.appUse.length ? { openedPayDuringRestore: d.appUse.length } : {}), ...(d.same ? {} : { differs: [...d.onlyA, ...d.onlyB, ...d.changed].slice(0, 20) }) })); }
  if (cmd === 'migrate') {
    const db = openDb(a.project);
    let images = readJson(a.images, null);
    if (!images) {
      const [w, h] = String(a['home-frame'] || '388x277').split('x').map(Number);
      images = await encodeR968Images({ members: R968_MEMBERS, homeIndex: 9, homeFrame: { w, h }, ownerId: 'OWNER', at: 1, imagesDir: a['images-dir'] });
      if (a.images) writeJson(a.images, images);
    }
    // --identity-from-band: add the links the owner CONFIRMED in the app (Mates → Musicians from the original app).
    const identity = readJson(a.identity, {});
    if (a['identity-from-band']) { const fromBand = await identityFromBand(db, a.band); for (const [k, v] of Object.entries(fromBand.identity)) if (!identity[k]) identity[k] = v; if (fromBand.skipped.length) log('# not linked: ' + JSON.stringify(fromBand.skipped)); }
    const r = await migrate(db, { bandId: a.band, snapshot: readJson(a.snapshot), identity, ownerR968Id: Number(a.owner || 3),
      manifest: readJson(a.manifest, null), manifestFile: a.manifest, images, tagline: OOT_TAGLINE, links: OOT_LINKS, batch: Number(a.batch) || 400,
      rosterSince: a['roster-since'] || '', rosterHistory: readJson(a['roster-history'], []),
      stopAfterBatches: Number(a['stop-after']) || 0, force: !!a.force, log, at: Number(a.at) || undefined });
    if (a.report) writeJson(a.report, r.report);
    return log(JSON.stringify({ writes: r.writes, deletes: r.deletes, conflicts: r.conflicts, batches: r.batches }));
  }
  throw new Error('unknown command ' + cmd);
}
if (isMain(import.meta.url)) main(process.argv.slice(2)).then(() => process.exit(0), (e) => { console.error(e.message); process.exit(e.stopped ? 3 : 1); });
