#!/usr/bin/env node
// AFTER THE SWITCH: a private backup of the band, and restoring ONE record from it (CHECKLIST LIVE-3).
// Run by Rich only, on his PC (production/RESTORE-ONE-RECORD.md). Claude never runs this against production.
//
//   backup   --project <id> --band <band id> --out <file.json outside the repo>
//            Reads the whole band (read-only key) into a private file. Take one right after the copy, then whenever you like.
//   backup-all --project <id> --dir <folder outside the repo>
//            BACKUP-ALL (beta, Dec 21): every band in the project, one private file per band in <dir>/<date>/, plus a
//            summary line per band. Read-only. Restore from any of those files exactly as from a single backup.
//   list     --from <backup.json> --collection <pay|setlists|events|…>
//            Offline: the records of one kind in the backup, with a short label so you can find the one you need.
//   restore  --project <id> --band <band id> --from <backup.json> --doc <collection/id>
//            DRY RUN: compares that one record in the backup with the band now and prints what would change and a
//            PLAN FINGERPRINT. Writes nothing.
//   restore  … the same arguments … --apply --plan <fingerprint> --confirm "<project>/<band>/<collection/id>"
//            Writes exactly that record back (write key). Refuses if the backup or the record changed since the dry run.
//            Nothing else in the band is touched.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { openLiveDb, liveRefusals, insideRepo, expand } from './live-db.mjs';
import { exportTree, toPlain, fromPlain } from './store.mjs';
import { isMain } from './is-main.mjs';

const KIND = 'oot-band-backup-1';
const sha = (v) => crypto.createHash('sha256').update(JSON.stringify(v === undefined ? null : v)).digest('hex').slice(0, 16);

export function readBackup(file) {
  const b = JSON.parse(fs.readFileSync(expand(file), 'utf8'));
  if (!b || b.kind !== KIND || !b.docs) throw Object.assign(new Error('That file is not a band backup made by band-backup.mjs.'), { code: 'refused' });
  return b;
}

export async function backupBand(db, { project, band, out, target }) {
  const B = 'bands/' + band;
  const snap = await db.doc(B).get();
  if (!snap.exists) throw Object.assign(new Error(`No band "${band}" in ${target}.`), { code: 'no-band' });
  const docs = await exportTree(db, B);
  const backup = { kind: KIND, project, band, bandName: String(snap.data().name || ''), at: new Date().toISOString(), docs };
  fs.mkdirSync(path.dirname(expand(out)), { recursive: true, mode: 0o700 });
  fs.writeFileSync(expand(out), JSON.stringify(backup), { mode: 0o600 });
  return { backup, counts: countsOf(docs, B) };
}

/** BACKUP-ALL: every band, one owner-only file each in <dir>/<YYYY-MM-DD>/<band>.json. Reads only. */
export async function backupAllBands(db, { project, dir, target, day }) {
  const when = day || new Date().toISOString().slice(0, 10);
  const folder = path.join(expand(dir), when);
  const qs = await db.collection('bands').get();
  const bands = [];
  for (const doc of qs.docs) {
    const out = path.join(folder, doc.id + '.json');
    const { backup, counts } = await backupBand(db, { project, band: doc.id, out, target });
    bands.push({ band: doc.id, name: backup.bandName, out, records: Object.values(counts).reduce((a, b) => a + b, 0) });
  }
  // BACKUP-USERS: everything outside the bands (each person's Only-me entries, band-start approvals, the beta records),
  // in one more owner-only file. Kept as a record to read from; restoring from it is a separate, later tool.
  const outside = {};
  for (const col of await db.listCollections()) {
    if (col.id === 'bands') continue;
    for (const ref of await col.listDocuments()) Object.assign(outside, await exportTree(db, ref.path));
  }
  const outsideFile = path.join(folder, '_outside-bands.json');
  fs.writeFileSync(outsideFile, JSON.stringify({ kind: 'oot-outside-bands-backup-1', project, at: new Date().toISOString(), docs: outside }), { mode: 0o600 });
  return { folder, bands, outsideFile, outsideRecords: Object.keys(outside).length };
}

export function countsOf(docs, B) {
  const c = {};
  for (const p of Object.keys(docs)) { if (p === B) continue; const k = p.slice(B.length + 1).split('/').filter((x, i) => i % 2 === 0).join('/'); c[k] = (c[k] || 0) + 1; }
  return c;
}

/** A short label for one record: what a bandleader recognizes it by. */
export function labelOf(d) {
  const bits = [d.date, d.title || d.name || d.venue || d.t || d.text, d.venue && (d.title || d.name) ? d.venue : ''].filter((x) => typeof x === 'string' && x);
  return bits.join(' · ').slice(0, 80) || '(no title)';
}
export function listBackup(backup, collection) {
  const B = 'bands/' + backup.band, pre = `${B}/${collection}/`;
  return Object.entries(backup.docs).filter(([p]) => p.startsWith(pre) && !p.slice(pre.length).includes('/'))
    .map(([p, d]) => ({ doc: p.slice(B.length + 1), label: labelOf(d) })).sort((a, b) => a.label.localeCompare(b.label));
}

const fieldDiff = (a, b) => [...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].filter((k) => JSON.stringify((a || {})[k]) !== JSON.stringify((b || {})[k])).sort();

/** Dry run: the plan for one record. Reads only. */
export async function planRestore(db, { band, from, doc }) {
  const backup = readBackup(from);
  if (backup.band !== band) throw Object.assign(new Error(`The backup is of band "${backup.band}", not "${band}".`), { code: 'refused' });
  const rel = String(doc || '').replace(/^\/+|\/+$/g, '');
  if (!/^[^/]+\/[^/]+(\/[^/]+\/[^/]+)*$/.test(rel)) throw Object.assign(new Error('Give --doc as <collection>/<id>, for example pay/1733400000000 (from the list command).'), { code: 'refused' });
  const p = `bands/${band}/${rel}`;
  if (!(p in backup.docs)) throw Object.assign(new Error(`The backup has no record ${rel}. Use the list command to find it.`), { code: 'refused' });
  const want = backup.docs[p];
  const snap = await db.doc(p).get();
  const now = snap.exists ? toPlain(snap.data()) : null;
  const changed = now ? fieldDiff(now, want) : Object.keys(want).sort();
  const action = !now ? 'bring back (missing in the band now)' : changed.length ? 'put back the backup\'s version' : 'nothing to do (already the same)';
  return { path: p, doc: rel, label: labelOf(want), backupAt: backup.at, action, changedFields: changed, now, want, fingerprint: sha({ p, want, now }) };
}

export async function applyRestore(db, opts) {
  const plan = await planRestore(db, opts);
  if (plan.fingerprint !== opts.plan) throw Object.assign(new Error('The record or the backup changed since the dry run. Run the dry run again and check it.'), { code: 'plan-changed' });
  if (!plan.changedFields.length && plan.now) return { plan, written: false };
  await db.doc(plan.path).set(fromPlain(plan.want));   // exactly the backup's version of this one record
  return { plan, written: true };
}

export function argRefusals(cmd, a) {
  const out = [];
  if (!['backup', 'backup-all', 'list', 'restore'].includes(cmd)) out.push('Say what to do: backup, backup-all, list or restore.');
  if (cmd === 'backup-all') { if (!a.dir || a.dir === true) out.push('Give --dir <a folder outside this repository>, e.g. ~/oot-private/backups'); else if (insideRepo(a.dir)) out.push('--dir is inside the Git checkout: keep backups in ~/oot-private'); }
  if (cmd !== 'list' && cmd !== 'backup-all' && (!a.band || a.band === true)) out.push('Give --band <the band id>.');
  if (cmd === 'backup') { if (!a.out || a.out === true) out.push('Give --out <a .json file outside this repository>, e.g. ~/oot-private/band-backup-2026-12-06.json'); else if (insideRepo(a.out)) out.push('--out is inside the Git checkout: keep the backup in ~/oot-private'); }
  if (cmd === 'list' || cmd === 'restore') { if (!a.from || a.from === true || !fs.existsSync(expand(a.from))) out.push('Give --from <the band backup .json>.'); }
  if (cmd === 'list' && (!a.collection || a.collection === true)) out.push('Give --collection <pay, setlists, events, gigdetails, library, contacts, …>.');
  if (cmd === 'restore') {
    if (!a.doc || a.doc === true) out.push('Give --doc <collection/id> (from the list command).');
    if (a.apply) {
      if (!a.plan || a.plan === true) out.push('--apply needs --plan <the fingerprint the dry run printed>.');
      if (a.confirm !== `${a.project}/${a.band}/${a.doc}`) out.push(`--apply needs --confirm "${a.project}/${a.band}/${a.doc}" (project, band and record, typed out).`);
    }
  }
  return out;
}

async function main(argv) {
  const cmd = argv[0], a = {};
  for (let i = 1; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); a[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; }
  const no = [...argRefusals(cmd, a), ...(cmd === 'list' ? [] : liveRefusals(a.project))];
  if (no.length) { console.error('Not doing it:\n - ' + no.join('\n - ')); process.exit(2); }
  try {
    if (cmd === 'list') {
      const b = readBackup(a.from);
      console.log(`Backup of ${b.bandName} taken ${b.at}:`);
      for (const r of listBackup(b, a.collection)) console.log(`  ${r.doc}   ${r.label}`);
      process.exit(0);
    }
    const { db, target } = openLiveDb(a.project);
    if (cmd === 'backup-all') {
      console.log(`Reading every band from ${target} (read-only). This can take a few minutes...`);
      const { folder, bands, outsideRecords } = await backupAllBands(db, { project: a.project, dir: a.dir, target });
      console.log(`Backed up ${bands.length} band${bands.length === 1 ? '' : 's'} from ${target}\nInto ${folder} (owner-only files)`);
      for (const b of bands) console.log(`  ${b.name || '(no name)'} (${b.band}): ${b.records} records`);
      console.log(`  Outside the bands (people's own records, beta records): ${outsideRecords} records in _outside-bands.json`);
      process.exit(0);
    }
    if (cmd === 'backup') {
      const { backup, counts } = await backupBand(db, { project: a.project, band: a.band, out: a.out, target });
      console.log(`Backed up ${backup.bandName} (${a.band}) from ${target}\nWrote ${expand(a.out)} (owner-only)`);
      for (const k of Object.keys(counts).sort()) console.log(`  ${k}: ${counts[k]}`);
      process.exit(0);
    }
    const opts = { band: a.band, from: a.from, doc: a.doc, plan: a.plan };
    if (!a.apply) {
      const p = await planRestore(db, opts);
      console.log(`DRY RUN (nothing written)\nFirebase: ${target}\nRecord: ${p.doc}  ${p.label}\nBackup taken: ${p.backupAt}\nWould: ${p.action}`);
      if (p.now && p.changedFields.length) console.log('Fields that differ: ' + p.changedFields.join(', '));
      console.log(`Plan fingerprint: ${p.fingerprint}`);
      if (p.changedFields.length || !p.now) console.log(`\nTo write exactly this record, add:\n  --apply --plan ${p.fingerprint} --confirm "${a.project}/${a.band}/${p.doc}"`);
      process.exit(0);
    }
    const r = await applyRestore(db, opts);
    console.log(r.written ? `Restored ${r.plan.doc} (${r.plan.label}). Nothing else was changed.` : 'Nothing to do: the record is already the same as the backup.');
    process.exit(0);
  } catch (e) {
    console.error((e.code ? '' : 'Failed: ') + e.message);
    process.exit(e.code === 'refused' ? 2 : 1);
  }
}
if (isMain(import.meta.url)) main(process.argv.slice(2));
