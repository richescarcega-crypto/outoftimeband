#!/usr/bin/env node
// BAND-CLOSE (Dec 24): deletes the records of bands their owner deleted in the app (Privacy & data → Delete band, or
// Delete account → Delete <band>). In the app, deleting stamps the band's closedAt and takes everyone out at once, so
// nobody can open it; this removes what is left, as the Privacy policy promises ("deleted within 30 days").
// Run by Rich only, on his PC, about once a week (production/PURGE-AND-ERRORS.md). Claude never runs it against production.
//
//   list  --project <id>
//         DRY RUN: every deleted band, when it was deleted, and how many records it still has. Writes nothing.
//   purge --project <id> --apply --confirm <how many bands>
//         Deletes every band deleted at least --days ago (default 7: a week to undo a mistake by hand), with all its
//         records, and its beta entry if it has one. Refuses unless --confirm matches the number the dry run printed.
import { openLiveDb } from './live-db.mjs';
import { isMain } from './is-main.mjs';

const DAY = 24 * 3600 * 1000;

async function countTree(ref) {
  let n = 1;
  for (const col of await ref.listCollections()) {
    const qs = await col.get();
    for (const d of qs.docs) n += await countTree(d.ref);
  }
  return n;
}

/** Deleted bands: [{ band, name, closedAt (ms), days, records, due }]. due: old enough to purge. */
export async function closedBands(db, { days = 7, now = Date.now() } = {}) {
  const qs = await db.collection('bands').where('closedAt', '!=', null).get();
  const out = [];
  for (const d of qs.docs) {
    const at = d.get('closedAt'), ms = at && typeof at.toMillis === 'function' ? at.toMillis() : Number(at) || 0;
    out.push({ band: d.id, name: String(d.get('name') || ''), closedAt: ms, days: Math.floor((now - ms) / DAY), records: await countTree(d.ref), due: now - ms >= days * DAY });
  }
  return out.sort((a, b) => a.closedAt - b.closedAt);
}

export async function purgeClosed(db, { days = 7, confirm, now = Date.now() } = {}) {
  const due = (await closedBands(db, { days, now })).filter((b) => b.due);
  if (String(confirm) !== String(due.length)) throw Object.assign(new Error(`Not doing it: --confirm ${due.length} is needed (the number of bands due), you gave ${confirm === undefined ? 'none' : confirm}. Run "list" first.`), { code: 'refused' });
  for (const b of due) {
    await db.recursiveDelete(db.doc('bands/' + b.band));
    await db.doc('betaBands/' + b.band).delete().catch(() => {});
  }
  return due;
}

async function main(argv) {
  const cmd = argv[0], a = {};
  for (let i = 1; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); a[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; }
  try {
    if (cmd !== 'list' && cmd !== 'purge') throw Object.assign(new Error('Use: list --project <id>   or   purge --project <id> --apply --confirm <n>'), { code: 'refused' });
    const days = a.days === undefined ? 7 : Number(a.days);
    if (!(days >= 0 && days <= 30)) throw Object.assign(new Error('--days is 0 to 30 (the policy promises deletion within 30 days).'), { code: 'refused' });
    const { db, target } = openLiveDb(a.project);
    const list = await closedBands(db, { days });
    if (cmd === 'list' || !a.apply) {
      const due = list.filter((b) => b.due);
      console.log(`DRY RUN (nothing written)\nFirebase: ${target}\nDeleted bands: ${list.length} · due to purge (deleted ${days}+ days ago): ${due.length}`);
      for (const b of list) console.log(`  ${b.due ? 'DUE ' : 'wait'}  ${b.name || '(no name)'} (${b.band}): deleted ${new Date(b.closedAt).toISOString().slice(0, 10)}, ${b.days} day${b.days === 1 ? '' : 's'} ago, ${b.records} records`);
      if (list.some((b) => b.days >= 30)) console.log('\nOVERDUE: a band was deleted 30 or more days ago. Purge it now: the Privacy policy promises 30 days.');
      if (due.length) console.log(`\nTo delete ${due.length === 1 ? 'it' : 'them'} for good, add:\n  --apply --confirm ${due.length}`);
      process.exit(0);
    }
    const done = await purgeClosed(db, { days, confirm: a.confirm });
    console.log(`Purged ${done.length} deleted band${done.length === 1 ? '' : 's'} from ${target}:`);
    for (const b of done) console.log(`  ${b.name || '(no name)'} (${b.band}): ${b.records} records`);
    process.exit(0);
  } catch (e) {
    console.error((e.code ? '' : 'Failed: ') + e.message);
    process.exit(e.code === 'refused' ? 2 : 1);
  }
}
if (isMain(import.meta.url)) main(process.argv.slice(2));
