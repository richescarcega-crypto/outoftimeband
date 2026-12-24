#!/usr/bin/env node
// SWITCH-OVER DAY: copy the final r968 export into the band in the LIVE Firebase project. Run by Rich only, after the
// old app is locked and the export is verified (production/SWITCHOVER.md). Claude never runs this against production.
//
// DRY RUN BY DEFAULT — reads the band and works out every write, writes nothing:
//   node workspace-proof/migration/live-copy.mjs --project <id> --band <band id> --snapshot <final export.json>
//        --manifest <…/live-manifest.json> --out <folder outside the repo> [--owner 3] [--roster-since YYYY-MM-DD]
//        [--identity-from-band]
// It prints the Firebase project, the band and its owner, the plan's counts, conflicts and a PLAN FINGERPRINT, and
// writes an audit report (JSON + a readable .md) to --out.
//
// THEN, to write exactly what was reviewed:
//   … the same arguments … --apply --plan <fingerprint> --confirm "<project id>/<band id>"
// It refuses if the fingerprint no longer matches (anything changed since the dry run), and records an audit report of
// what it wrote. Repeat-safe: a second run writes only what differs (normally nothing), never duplicates, and leaves
// alone anything the band changed in the app since the last copy (listed as a conflict).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { openLiveDb, liveRefusals, insideRepo, expand } from './live-db.mjs';
import { migrate, identityFromBand, OOT_TAGLINE, OOT_LINKS } from './migrate-r968.mjs';
import { isMain } from './is-main.mjs';

const readJson = (f, dflt) => (f && fs.existsSync(expand(f)) ? JSON.parse(fs.readFileSync(expand(f), 'utf8')) : dflt);
const byCollection = (paths, B) => { const c = {}; for (const p of paths) { const k = p.slice(B.length + 1).split('/').filter((x, i) => i % 2 === 0).join('/'); c[k] = (c[k] || 0) + 1; } return c; };

/** Pure: refusals for the arguments, before connecting. */
export function argRefusals(a) {
  const out = [];
  if (!a.band || a.band === true) out.push('Give --band <the band id> (the part of an invitation link after join= and before the dot).');
  if (!a.snapshot || !fs.existsSync(expand(a.snapshot))) out.push('Give --snapshot <the final, verified export .json>.');
  else { let ok = false; try { const s = JSON.parse(fs.readFileSync(expand(a.snapshot), 'utf8')); ok = !!(s && s.collections && s.collections.members); } catch (e) {} if (!ok) out.push('--snapshot is not an r968 export (no members): give the final export, checked with verify-export.mjs.'); }
  if (!a.manifest || a.manifest === true) out.push('Give --manifest <file outside this repository> (kept between runs; it is how reruns stay safe).');
  else if (insideRepo(a.manifest)) out.push('--manifest is inside the Git checkout: keep it outside, e.g. ~/oot-private/live-manifest.json');
  if (!a.out || a.out === true) out.push('Give --out <folder outside this repository> for the audit reports.');
  else if (insideRepo(a.out)) out.push('--out is inside the Git checkout: keep it outside, e.g. ~/oot-private/switchover');
  if (a.apply) {
    if (!a.plan || a.plan === true) out.push('--apply needs --plan <the fingerprint the dry run printed>.');
    if (a.confirm !== `${a.project}/${a.band}`) out.push(`--apply needs --confirm "${a.project}/${a.band}" (the project and band, typed out).`);
  }
  return out;
}

export async function liveCopy(a, { images, log = () => {} } = {}) {
  const { db, target, projectId } = openLiveDb(a.project);
  const B = 'bands/' + a.band;
  const band = await db.doc(B).get();
  if (!band.exists) { const e = new Error(`No band "${a.band}" in ${target}. Create it in the app first (SWITCHOVER.md, "Before the day").`); e.code = 'no-band'; throw e; }
  const owner = await db.doc(`${B}/memberships/${band.data().ownerUid}`).get();
  const snapRaw = fs.readFileSync(expand(a.snapshot));
  const snapshot = JSON.parse(snapRaw.toString('utf8'));
  const identity = {}, idNotes = { fromBand: {}, skipped: [] };
  if (a['identity-from-band']) { const r = await identityFromBand(db, a.band); Object.assign(identity, r.identity); idNotes.fromBand = r.identity; idNotes.skipped = r.skipped; }
  const startedAt = new Date().toISOString();
  const res = await migrate(db, { bandId: a.band, snapshot, identity, ownerR968Id: Number(a.owner || 3), images, tagline: OOT_TAGLINE, links: OOT_LINKS,
    manifest: readJson(a.manifest, null), manifestFile: a.apply ? expand(a.manifest) : undefined, rosterSince: a['roster-since'] || '', rosterHistory: readJson(a['roster-history'], []),
    dryRun: !a.apply, expectFingerprint: a.apply ? a.plan : undefined, log });
  const plan = res.plan;
  const audit = {
    mode: a.apply ? 'APPLIED' : 'DRY RUN (nothing written)', target, project: projectId, startedAt, finishedAt: new Date().toISOString(),
    band: { id: a.band, name: band.data().name, ownerUid: band.data().ownerUid, ownerName: owner.exists ? owner.data().displayName : '(not found)' },
    snapshot: { file: path.basename(expand(a.snapshot)), sha256: crypto.createHash('sha256').update(snapRaw).digest('hex').slice(0, 16), exportedAt: snapshot.meta && snapshot.meta.at ? new Date(snapshot.meta.at).toISOString() : '(not recorded)',
      documents: Object.fromEntries(Object.entries(snapshot.collections || {}).map(([k, v]) => [k, Object.keys(v).length])) },
    plan: { fingerprint: plan.fingerprint, creates: plan.creates.length, updates: plan.updates.length, deletes: plan.deletes.length, conflicts: plan.conflicts.length, unchanged: plan.unchanged,
      createsByCollection: byCollection(plan.creates, B), updatesByCollection: byCollection(plan.updates, B), deletesByCollection: byCollection(plan.deletes, B), conflictList: plan.conflicts },
    identity: { owner: Number(a.owner || 3), confirmedLinks: idNotes.fromBand, skipped: idNotes.skipped },
    problems: res.report.problems, changes: res.report.changed, payoutsNotOnRecord: (res.report.payouts || []).filter((p) => /^not on record/.test(p.split)),
    written: a.apply ? { writes: res.writes, deletes: res.deletes, batches: res.batches, manifest: path.basename(expand(a.manifest)) } : null
  };
  fs.mkdirSync(expand(a.out), { recursive: true, mode: 0o700 });
  const stamp = audit.startedAt.replace(/[:.]/g, '-');
  const base = path.join(expand(a.out), `live-copy-${a.apply ? 'applied' : 'dryrun'}-${stamp}`);
  fs.writeFileSync(base + '.json', JSON.stringify(audit, null, 1));
  fs.writeFileSync(base + '.md', auditMarkdown(audit, a));
  return { audit, files: [base + '.json', base + '.md'] };
}

export function auditMarkdown(x, a) {
  const L = [];
  L.push(`# Live copy — ${x.mode}`, '', `- **Firebase:** ${x.target}`, `- **Band:** ${x.band.name} (\`${x.band.id}\`) · owner ${x.band.ownerName}`,
    `- **Export:** ${x.snapshot.file} · fingerprint ${x.snapshot.sha256} · exported ${x.snapshot.exportedAt}`, `- **When:** ${x.startedAt} → ${x.finishedAt}`, '');
  L.push('## The plan', `- **Plan fingerprint:** \`${x.plan.fingerprint}\``, `- New documents: ${x.plan.creates} · updated: ${x.plan.updates} · removed: ${x.plan.deletes} · already exactly so: ${x.plan.unchanged}`,
    `- **Conflicts (left alone — the band changed them in the app):** ${x.plan.conflicts}`, '');
  const tab = (t, o) => { L.push(`### ${t}`); const k = Object.keys(o); if (!k.length) L.push('- none'); for (const c of k.sort()) L.push(`- ${c}: ${o[c]}`); L.push(''); };
  tab('New, by collection', x.plan.createsByCollection); tab('Updated, by collection', x.plan.updatesByCollection); tab('Removed, by collection', x.plan.deletesByCollection);
  L.push('### Conflicts'); if (!x.plan.conflictList.length) L.push('- none'); for (const c of x.plan.conflictList) L.push(`- ${c.path}: ${c.reason}`); L.push('');
  L.push('## Musicians', `- Owner: r968 member ${x.identity.owner}`, `- Confirmed links used: ${Object.keys(x.identity.confirmedLinks).length ? Object.entries(x.identity.confirmedLinks).map(([n, u]) => n + ' → ' + u).join(', ') : 'none'}`);
  for (const s of x.identity.skipped) L.push(`- Not used: r968 member ${s.r968} — ${s.reason}`);
  L.push('', '## Problems to review'); if (!x.problems.length) L.push('- none'); for (const p of x.problems) L.push(`- ${p}`);
  L.push('', '## Payouts whose split is not on record'); if (!x.payoutsNotOnRecord.length) L.push('- none'); for (const p of x.payoutsNotOnRecord) L.push(`- ${p.date} ${p.venue}: ${p.split}`);
  if (x.written) L.push('', '## Written', `- ${x.written.writes} document(s) written, ${x.written.deletes} removed, in ${x.written.batches} batch(es). Manifest: ${x.written.manifest}.`);
  else L.push('', '## To write exactly this', '```', `node workspace-proof/migration/live-copy.mjs … the same arguments … --apply --plan ${x.plan.fingerprint} --confirm "${a.project}/${a.band}"`, '```');
  return L.join('\n') + '\n';
}

async function main(argv) {
  const a = {}; for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); a[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; }
  const no = [...argRefusals(a), ...liveRefusals(a.project)];   // every refusal before connecting or doing any work
  if (no.length) { console.error('Not copying:\n - ' + no.join('\n - ')); process.exit(2); }
  let images = readJson(a.images, null);
  if (!images) {
    // The same pictures as the offline rehearsal: r968's logo, Home photo (9, its Home frame) and the musicians' portraits.
    const { encodeR968Images } = await import('./images-r968.mjs');
    const { R968_MEMBERS } = await import('./representative-r968.mjs');
    const snap = JSON.parse(fs.readFileSync(expand(a.snapshot), 'utf8'));
    const roster = Object.values(snap.collections.members || {}).filter((m) => m && m.id != null).map((m) => ({ id: m.id, photo: (R968_MEMBERS.find((r) => r.name === m.name) || {}).photo }));
    images = await encodeR968Images({ members: roster, homeIndex: 9, homeFrame: { w: 388, h: 277 }, ownerId: 'OWNER', at: 1, imagesDir: a['images-dir'] ? expand(a['images-dir']) : undefined });
  }
  try {
    const { audit, files } = await liveCopy(a, { images, log: (s) => console.log('  ' + s) });
    console.log(`${audit.mode}\nFirebase: ${audit.target}\nBand: ${audit.band.name} (${audit.band.id}) · owner ${audit.band.ownerName}\nExport: ${audit.snapshot.file} (${audit.snapshot.exportedAt})`);
    console.log(`New ${audit.plan.creates} · updated ${audit.plan.updates} · removed ${audit.plan.deletes} · unchanged ${audit.plan.unchanged} · conflicts ${audit.plan.conflicts} · problems ${audit.problems.length}`);
    console.log(`Plan fingerprint: ${audit.plan.fingerprint}`);
    console.log('Audit report: ' + files[1]);
    if (!a.apply) console.log(`\nNothing was written. To write exactly this plan, add:\n  --apply --plan ${audit.plan.fingerprint} --confirm "${a.project}/${a.band}"`);
    else console.log('\nWritten. Run the dry run again: it should show 0 new, 0 updated, 0 removed.');
    process.exit(0);
  } catch (e) {
    console.error((e.code === 'plan-changed' || e.code === 'refused' || e.code === 'no-band' ? '' : 'Failed: ') + e.message);
    process.exit(e.code === 'refused' ? 2 : 1);
  }
}
if (isMain(import.meta.url)) main(process.argv.slice(2));
