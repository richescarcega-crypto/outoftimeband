#!/usr/bin/env node
// PHOTOS-PRIVATE, LIVE STEP: put the band's original pictures (Home photos, group pictures, the band chat picture,
// portraits) and its poster art (Flyer 05 and the original flyer templates) into the LIVE band's private images, from
// the private folder on the bandleader's PC. Run by Rich only, on his PC, at the publish that removes the public files,
// with his yes (docs/audit/2026-11-29-app-audit/PHOTOS-PRIVATE.md §5). Claude never runs this against production.
//
// It ONLY ADDS pictures the band doesn't have. It never changes or deletes anything already in the band (each document
// is created, which fails rather than overwrite) and never touches a profile, the band's Home photo, logo or flyers.
// The same safety steps as live-copy.mjs:
//
// DRY RUN BY DEFAULT (read-only key is enough): reads the band and the pictures folder, writes nothing.
//   node workspace-proof/migration/band-images-live.mjs --project <id> --band <band id>
//        --images-dir <folder with the pictures> --out <folder outside the repo>
//   It prints the Firebase project, the band and its owner, what it would add and a PLAN FINGERPRINT, and writes an
//   audit report (.json + .md) to --out.
//
// APPLY (write key): exactly what the dry run showed.
//   … the same arguments … --apply --plan <fingerprint> --confirm "<project id>/<band id>" --undo <file outside the repo>
//   Refuses if anything changed since the dry run. Saves the undo file before the first write. A second run adds nothing.
//
// ROLLBACK (write key): removes only what that apply added, and only pictures the band isn't using.
//   node … band-images-live.mjs rollback --project <id> --band <band id> --undo <file> --out <folder>
//        [--apply --confirm "<project id>/<band id>"]
//   Without --apply it lists what it would remove and keep, and writes nothing. A picture the band now uses (its Home
//   photo or logo, a profile photo, a flyer's photo, or Flyer 05 on a saved flyer) or that was changed since is kept.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { openLiveDb, insideRepo, expand } from './live-db.mjs';
import { isMain } from './is-main.mjs';
import { sourcesIn, readBand, planFor, addPictures, CREDIT } from './band-images-private.mjs';
import { privateImagesDir } from './band-images.mjs';

const KIND = 'oot-band-images-live-undo-1';
const sha = (v) => crypto.createHash('sha256').update(JSON.stringify(v === undefined ? null : v)).digest('hex').slice(0, 16);

/** Pure: refusals for the arguments, before connecting. */
export function argRefusals(a) {
  const out = [], cmd = a._[0] || 'copy';
  if (!['copy', 'rollback'].includes(cmd)) out.push('Unknown command "' + cmd + '": leave it out to copy, or say rollback.');
  if (!a.band || a.band === true) out.push('Give --band <the band id> (the part of an invitation link after join= and before the dot).');
  if (!a.out || a.out === true) out.push('Give --out <folder outside this repository> for the audit reports.');
  else if (insideRepo(a.out)) out.push('--out is inside the Git checkout: keep it outside, e.g. ~/oot-private/band-images-live');
  if (cmd === 'copy') {
    const dir = privateImagesDir(a['images-dir'] && a['images-dir'] !== true ? expand(a['images-dir']) : undefined);
    if (!fs.existsSync(dir)) out.push(`The pictures folder ${dir} doesn't exist: copy the pictures there first (band-images.mjs copy-out), or give --images-dir.`);
    else if (insideRepo(dir)) out.push('--images-dir is inside the Git checkout: the pictures are kept outside it, e.g. ~/oot-private/band-images');
  }
  if (a.apply || cmd === 'rollback') {
    if (!a.undo || a.undo === true) out.push(cmd === 'rollback' ? 'Give --undo <the undo file the apply saved>.' : '--apply needs --undo <file outside this repository> (saved before the first write, for rollback).');
    else if (insideRepo(a.undo)) out.push('--undo is inside the Git checkout: keep it outside, e.g. ~/oot-private/band-images-live/undo.json');
  }
  if (a.apply) {
    if (cmd === 'copy' && (!a.plan || a.plan === true)) out.push('--apply needs --plan <the fingerprint the dry run printed>.');
    if (a.confirm !== `${a.project}/${a.band}`) out.push(`--apply needs --confirm "${a.project}/${a.band}" (the project and band, typed out).`);
  }
  return out;
}

function writeAudit(a, name, audit) {
  fs.mkdirSync(expand(a.out), { recursive: true, mode: 0o700 });
  const base = path.join(expand(a.out), `band-images-${name}-${audit.startedAt.replace(/[:.]/g, '-')}`);
  fs.writeFileSync(base + '.json', JSON.stringify(audit, null, 1));
  const L = [`# Band pictures — ${audit.mode}`, '', `- **Firebase:** ${audit.target}`, `- **Band:** ${audit.band.name} (\`${audit.band.id}\`)`, ''];
  for (const line of audit.lines) L.push('- ' + line);
  fs.writeFileSync(base + '.md', L.join('\n') + '\n');
  return [base + '.json', base + '.md'];
}

/** Dry run, or apply with the dry run's fingerprint. Only adds missing pictures. */
export async function liveCopy(a, { at = Date.now() } = {}) {
  const { db, target, projectId } = openLiveDb(a.project);
  const imagesDir = a['images-dir'] && a['images-dir'] !== true ? expand(a['images-dir']) : undefined;
  const sources = sourcesIn(imagesDir), state = await readBand(db, a.band), plan = planFor(state, sources, { links: false });
  const startedAt = new Date().toISOString(), s = plan.summary;
  const lines = [`Pictures to add: ${s.home} Home photos, ${s.group} group images, ${s.chat} band chat picture, ${s.portraits} portraits, ${s.posters} poster art (${plan.adds.length} in all). Already in the band, left as they are: ${s.already}.`,
    s.missing ? `Not in the pictures folder (skipped): ${s.missing}.` : 'Every picture was found in the pictures folder.',
    `Profiles, the Home photo, the logo and flyers: not touched.${s.linksSkipped ? ` (${s.linksSkipped} musicians from the original app have no profile photo: set it on Mates if wanted.)` : ''}`,
    plan.adds.length ? `PLAN FINGERPRINT ${plan.fingerprint}` : 'Nothing to add.'];
  const audit = { mode: a.apply ? 'APPLIED' : 'DRY RUN (nothing written)', target, project: projectId, startedAt, band: { id: a.band, name: state.name, ownerMemberId: state.ownerMemberId },
    imagesDir: sources.dir, fingerprint: plan.fingerprint, adds: plan.adds.map((x) => x.assetId), missingFiles: sources.missing, lines, added: [] };
  if (a.apply && plan.adds.length) {
    if (plan.fingerprint !== a.plan) throw Object.assign(new Error(`The band or the pictures changed since the dry run (plan ${plan.fingerprint}, not ${a.plan}). Run the dry run again.`), { code: 'stale' });
    if (!state.ownerMemberId) throw Object.assign(new Error('The band has no owner on record; nothing written.'), { code: 'refused' });
    const undo = expand(a.undo);
    if (fs.existsSync(undo)) throw Object.assign(new Error(`${undo} already exists: give a new file name (keep the old one; it undoes an earlier run).`), { code: 'refused' });
    fs.mkdirSync(path.dirname(path.resolve(undo)), { recursive: true, mode: 0o700 });
    // Every picture it may add is listed before the first write, so a rollback after a stop part-way removes what was written.
    fs.writeFileSync(undo, JSON.stringify({ kind: KIND, project: projectId, band: a.band, at: startedAt, fingerprint: plan.fingerprint, by: state.ownerMemberId, created: plan.adds.map((x) => x.assetId) }, null, 2), { mode: 0o600 });
    await addPictures(db, a.band, plan.adds, sources, { by: state.ownerMemberId, at, onAdded: (id) => audit.added.push(id) });
    lines.push(`APPLIED: ${audit.added.length} pictures added. Undo file: ${undo}`);
  } else if (a.apply) lines.push('APPLIED: nothing to add, nothing written.');
  else lines.push('DRY RUN: nothing written.');
  return { plan, audit, files: writeAudit(a, a.apply ? 'applied' : 'dryrun', audit) };
}

/** What the band uses now (rollback keeps these). */
async function inUse(db, band) {
  const B = 'bands/' + band, used = new Set();
  const br = await db.doc(B + '/branding/current').get();
  if (br.exists) { const d = br.data(); for (const k of ['homePhoto', 'logo']) if (d[k] && d[k].assetId) used.add(d[k].assetId); }
  (await db.collection(B + '/members').get()).forEach((d) => { if (d.data().portraitAssetId) used.add(d.data().portraitAssetId); });
  (await db.collection(B + '/flyers').get()).forEach((d) => {
    const f = d.data();
    for (const k of ['backgroundAssetId', 'logoAssetId', 'venueArtAssetId']) if (f[k]) used.add(f[k]);
    if (f.posterArt === 'oot-05') { used.add('r968-poster-05-story'); used.add('r968-poster-05-square'); }
  });
  return used;
}

/** Removes what that apply added, except pictures the band uses or that changed since. Lists first; writes with --apply. */
export async function liveRollback(a) {
  const { db, target, projectId } = openLiveDb(a.project);
  const u = JSON.parse(fs.readFileSync(expand(a.undo), 'utf8'));
  if (!u || u.kind !== KIND || u.band !== a.band || u.project !== projectId) throw Object.assign(new Error('That file is not an undo file from band-images-live.mjs for this project and band.'), { code: 'refused' });
  const B = 'bands/' + a.band, used = await inUse(db, a.band), remove = [], keep = [];
  for (const id of u.created) {
    const m = await db.doc(B + '/media/' + id).get();
    if (!m.exists) continue;   // not written (a stop part-way), or already removed
    const d = m.data();
    if (used.has(id)) keep.push(id + ' (in use)');
    else if (d.credit !== CREDIT || d.uploadedBy !== u.by || (d.updatedAt && d.updatedAt !== d.createdAt)) keep.push(id + ' (changed since)');
    else remove.push(id);
  }
  const startedAt = new Date().toISOString();
  const lines = [`Pictures that run added, to remove: ${remove.length}.`, keep.length ? `Kept: ${keep.length}: ${keep.join(', ')}.` : 'Kept: none.'];
  let docs = 0;
  if (a.apply) {
    for (const id of remove) {
      const data = await db.collection(B + '/mediaData').where('assetId', '==', id).get();
      const b = db.batch();
      data.forEach((d) => { b.delete(d.ref); docs++; });
      b.delete(db.doc(B + '/media/' + id)); docs++;
      await b.commit();
    }
    lines.push(`ROLLED BACK: ${remove.length} pictures (${docs} documents) removed.`);
  } else lines.push('ROLLBACK DRY RUN: nothing removed. Add --apply --confirm "<project>/<band>" to remove them.');
  const audit = { mode: a.apply ? 'ROLLED BACK' : 'ROLLBACK DRY RUN (nothing removed)', target, project: projectId, startedAt, band: { id: a.band, name: '' }, remove, keep, lines };
  return { audit, files: writeAudit(a, a.apply ? 'rollback' : 'rollback-dryrun', audit) };
}

export function parseArgs(argv) { const a = { _: [] }; for (let i = 0; i < argv.length; i++) { const x = argv[i]; if (x.startsWith('--')) { const k = x.slice(2), v = argv[i + 1]; if (v == null || v.startsWith('--')) a[k] = true; else { a[k] = v; i++; } } else a._.push(x); } return a; }

if (isMain(import.meta.url)) {
  const a = parseArgs(process.argv.slice(2));
  (async () => {
    const no = argRefusals(a);
    if (no.length) throw Object.assign(new Error('Not running:\n - ' + no.join('\n - ')), { code: 'refused' });
    const r = a._[0] === 'rollback' ? await liveRollback(a) : await liveCopy(a);
    console.log(`${r.audit.target} · band ${a.band}${r.audit.band.name ? ' (' + r.audit.band.name + ')' : ''}`);
    console.log(r.audit.lines.join('\n'));
    console.log('Audit report: ' + r.files[1]);
    process.exit(0);
  })().catch((e) => { console.error(e.message); process.exit(e.code === 'refused' || e.code === 'stale' || e.code === 'no-band' ? 2 : 1); });
}
