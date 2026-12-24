#!/usr/bin/env node
// PHOTOS-PRIVATE (Dec 24): copy the original app's pictures of the band (20 Home photos, 15 group images, the band chat
// picture, the musicians' portraits and its 33 pieces of poster art) into the band's own PRIVATE images (bands/{b}/media + mediaData), which only
// the band's active members can read. Afterwards the files can leave the public repository: the band still has every
// picture (Home ⋮ → Change band photo → Choose from band images; each musician's portrait on Mates and in Chat).
//
// LOCAL ONLY. This tool refuses to run unless it is pointed at a local Firestore emulator and an offline demo- project.
// It never reaches production or live band data. The live step needs the bandleader's yes and happens with the next
// publish (docs/audit/2026-11-29-app-audit/PHOTOS-PRIVATE.md).
//
// The pictures are read from a private folder outside the repository (--images-dir, OOT_BAND_IMAGES_DIR or
// ~/oot-private/band-images). Tests use fictional stand-ins (band-images.mjs standInImagesDir), never the real ones.
//
//   dry-run  --project demo-… --band <band id> [--images-dir <folder>]
//            Lists what would be added (pictures the band doesn't have yet, portraits to link) and a PLAN FINGERPRINT.
//            Writes nothing.
//   apply    --project demo-… --band <band id> --plan <fingerprint> --undo <file.json> [--images-dir <folder>]
//            Refuses if the band or the pictures changed since the dry run. Saves an undo file first, then writes, one
//            picture at a time, with the app's own encoder (js/oot-media.js). Running it again adds nothing.
//   rollback --project demo-… --band <band id> --undo <file.json>
//            Removes every picture the apply added and puts the musicians' profiles back as they were.
//
// Picture ids are fixed (r968-home-NN, r968-group-NN, r968-chat, r968-portrait-N; poster art r968-poster-05-story|square,
// the flyer editor's Flyer 05, and r968-flyer-square|story-NN, r968-flyer-disco-square, kept as kind 'poster' so the photo
// choosers don't list them), the same ids the r968 copy uses for
// Home photo 9 and the portraits, so a band that already has those keeps them and gets only the rest.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { isMain } from './is-main.mjs';
import { openLocalDb } from './pay-private.mjs';
import { privateArtFiles, privateImagesDir } from './band-images.mjs';

const KIND = 'oot-band-images-private-undo-1';
const sha = (v) => crypto.createHash('sha256').update(typeof v === 'string' || Buffer.isBuffer(v) ? v : JSON.stringify(v === undefined ? null : v)).digest('hex').slice(0, 16);
const pad = (n) => String(n).padStart(2, '0');
const CREDIT = 'From the original app';

/** The band picture id for one original picture. */
export function assetIdFor(img) {
  if (img.kind === 'home') return 'r968-home-' + pad(img.n);
  if (img.kind === 'group') return 'r968-group-' + pad(img.n);
  if (img.kind === 'chat') return 'r968-chat';
  if (img.kind === 'poster') return img.assetId;
  return 'r968-portrait-' + img.n;
}

/** The pictures in the private folder: [{ file, kind, n, path, hash }], and the ones it lacks. */
export function sourcesIn(dir) {
  const d = privateImagesDir(dir), found = [], missing = [];
  for (const img of privateArtFiles()) {
    const p = path.join(d, img.file);
    if (fs.existsSync(p)) found.push({ ...img, path: p, hash: sha(fs.readFileSync(p)) }); else missing.push(img.file);
  }
  return { dir: d, found, missing };
}

export async function readBand(db, band) {
  const B = 'bands/' + band, snap = await db.doc(B).get();
  if (!snap.exists) throw Object.assign(new Error(`No band "${band}" here.`), { code: 'no-band' });
  const media = new Set(), members = {};
  (await db.collection(B + '/media').select().get()).forEach((d) => media.add(d.id));
  (await db.collection(B + '/members').get()).forEach((d) => { members[d.id] = d.data(); });
  const ownerUid = String(snap.data().ownerUid || '');
  // The pictures are recorded as uploaded by the band's owner, by their member id (as the app records an upload).
  const ms = ownerUid ? await db.doc(B + '/memberships/' + ownerUid).get() : null;
  const ownerMemberId = String((ms && ms.exists && ms.data().memberId) || ownerUid);
  return { ownerUid, ownerMemberId, name: String(snap.data().name || ''), media, members };
}

/**
 * What the band needs (pure): { adds: [{assetId, kind, file, hash}], links: [{memberId, assetId}], summary, fingerprint }.
 * opts.links === false (the live tool): never touches a profile; the links it would make are only counted.
 */
export function planFor(state, sources, opts = {}) {
  const adds = [], links = [];
  const will = new Set(state.media);
  for (const s of sources.found) {
    const assetId = assetIdFor(s);
    if (!state.media.has(assetId)) { adds.push({ assetId, kind: s.kind, file: s.file, hash: s.hash }); will.add(assetId); }
  }
  // A musician from the original app (r968Id) without a profile photo gets their original portrait.
  for (const [id, m] of Object.entries(state.members).sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (!m || typeof m.r968Id !== 'number' || m.portraitAssetId) continue;
    if (m.status && m.status !== 'active') continue;
    const assetId = 'r968-portrait-' + m.r968Id;
    if (will.has(assetId)) links.push({ memberId: id, assetId });
  }
  const count = (k) => adds.filter((a) => a.kind === k).length;
  const summary = { home: count('home'), group: count('group'), chat: count('chat'), portraits: count('portrait'), posters: count('poster'), links: links.length,
    already: sources.found.length - adds.length, missing: sources.missing.length };
  if (opts.links === false) { summary.linksSkipped = links.length; summary.links = 0; links.length = 0; }
  const fingerprint = sha({ adds, links, basis: sha([[...state.media].sort(), state.members, state.ownerUid, state.ownerMemberId]) });
  return { adds, links, summary, fingerprint };
}

export async function dryRun(db, band, { imagesDir } = {}) {
  const sources = sourcesIn(imagesDir);
  return Object.assign(planFor(await readBand(db, band), sources), { imagesDir: sources.dir, missingFiles: sources.missing });
}

/** Saves the undo file, then adds each picture (encoded by the app's own code) and links the portraits. */
export async function apply(db, band, { plan: fp, undo, imagesDir, at = Date.now() }) {
  if (!undo || undo === true) throw Object.assign(new Error('Give --undo <file.json> (where to save what it changes, for rollback).'), { code: 'refused' });
  const sources = sourcesIn(imagesDir), state = await readBand(db, band), plan = planFor(state, sources);
  if (plan.fingerprint !== fp) throw Object.assign(new Error(`The band or the pictures changed since the dry run (plan ${plan.fingerprint}, not ${fp}). Run the dry run again.`), { code: 'stale' });
  if (!state.ownerUid) throw Object.assign(new Error('The band has no owner on record; nothing written.'), { code: 'refused' });
  const B = 'bands/' + band, by = state.ownerMemberId;
  // Every path the apply may create is listed up front (as "did not exist"), so a rollback after a stop part-way
  // removes whatever was written. The profile changes keep their before-state.
  const created = plan.adds.map((a) => a.assetId), profiles = {};
  for (const l of plan.links) profiles['members/' + l.memberId] = state.members[l.memberId];
  fs.mkdirSync(path.dirname(path.resolve(undo)), { recursive: true });
  fs.writeFileSync(undo, JSON.stringify({ kind: KIND, band, at: new Date().toISOString(), fingerprint: plan.fingerprint, created, profiles }, null, 2), { mode: 0o600 });
  await addPictures(db, band, plan.adds, sources, { by, at });
  if (plan.links.length) {
    const b = db.batch();
    for (const l of plan.links) b.update(db.doc(B + '/members/' + l.memberId), { portraitAssetId: l.assetId });
    await b.commit();
  }
  return plan;
}

/**
 * Adds each planned picture, encoded by the app's own code (js/oot-media.js), one picture per batch. Only ADDS: every
 * document is written with create(), which fails rather than overwrite anything already there. onAdded(assetId) after each.
 */
export async function addPictures(db, band, adds, sources, { by, at, onAdded = () => {} }) {
  if (!adds.length) return 0;
  const B = 'bands/' + band;
  const { openImageEncoder, mediaDocsFor } = await import('./images-r968.mjs');
  const enc = await openImageEncoder();
  try {
    for (const a of adds) {
      const src = sources.found.find((s) => s.file === a.file);
      // Poster art keeps only its original (the flyer editor draws it whole); photos get a Home version, portraits theirs.
      const r = await enc.encode(src.path, a.kind === 'poster' ? {} : { [a.kind === 'portrait' ? 'portrait' : 'home']: 'default' });
      const docs = mediaDocsFor(a.assetId, a.kind === 'portrait' ? 'portrait' : a.kind === 'poster' ? 'poster' : 'photo', r, { by, at, credit: CREDIT });
      for (const d of docs) if (String(d.data.data || '').length > 1000000) throw new Error(`${a.assetId}: a part is over the 1 MB limit`);
      const b = db.batch();
      // media/{id} last in the list: written in the same batch as its data, so the library never lists a half picture.
      for (const d of docs) b.create(db.doc(B + '/' + d.path), d.data);
      await b.commit();
      onAdded(a.assetId);
    }
  } finally { await enc.close(); }
  return adds.length;
}
export { CREDIT };

/** Removes every picture the apply added and puts the profiles back exactly as the undo file holds them. */
export async function rollback(db, band, { undo }) {
  const u = JSON.parse(fs.readFileSync(undo, 'utf8'));
  if (!u || u.kind !== KIND || u.band !== band) throw Object.assign(new Error('That file is not an undo file for this band from band-images-private.mjs.'), { code: 'refused' });
  const B = 'bands/' + band;
  let removed = 0;
  for (const assetId of u.created) {
    const data = await db.collection(B + '/mediaData').where('assetId', '==', assetId).get();
    const b = db.batch();
    data.forEach((d) => { b.delete(d.ref); removed++; });
    b.delete(db.doc(B + '/media/' + assetId)); removed++;
    await b.commit();
  }
  const entries = Object.entries(u.profiles || {});
  if (entries.length) {
    const b = db.batch();
    for (const [p, d] of entries) { const ref = db.doc(B + '/' + p); if (d == null) b.delete(ref); else b.set(ref, d); }
    await b.commit();
  }
  return { pictures: u.created.length, documents: removed, profiles: entries.length };
}

function args(argv) { const a = { _: [] }; for (let i = 0; i < argv.length; i++) { const x = argv[i]; if (x.startsWith('--')) { const k = x.slice(2), v = argv[i + 1]; if (v == null || v.startsWith('--')) a[k] = true; else { a[k] = v; i++; } } else a._.push(x); } return a; }
export function describe(plan) {
  const s = plan.summary;
  return [`Pictures to add to the band's private images: ${s.home} Home photos, ${s.group} group images, ${s.chat} band chat picture, ${s.portraits} portraits, ${s.posters} poster art. Already in the band: ${s.already}.`,
    `Musicians' profiles to link to their portrait: ${s.links}.`,
    s.missing ? `Not in the pictures folder (skipped): ${s.missing}.` : 'Every picture was found in the pictures folder.',
    plan.adds.length + plan.links.length ? `PLAN FINGERPRINT ${plan.fingerprint}` : 'Nothing to change.'].join('\n');
}

if (isMain(import.meta.url)) {
  const a = args(process.argv.slice(2)), cmd = a._[0];
  (async () => {
    if (!['dry-run', 'apply', 'rollback'].includes(cmd)) throw Object.assign(new Error('Usage: band-images-private.mjs dry-run|apply|rollback --project demo-… --band <id> [--images-dir <folder>] [--plan <fp> --undo <file>]'), { code: 'usage' });
    if (!a.band || a.band === true) throw Object.assign(new Error('Give --band <band id>.'), { code: 'usage' });
    const db = await openLocalDb(a.project);
    const imagesDir = a['images-dir'] && a['images-dir'] !== true ? a['images-dir'] : undefined;
    console.log(`LOCAL EMULATOR ${process.env.FIRESTORE_EMULATOR_HOST} · ${a.project} · band ${a.band}`);
    if (cmd === 'dry-run') { const p = await dryRun(db, a.band, { imagesDir }); console.log(`Pictures folder: ${p.imagesDir}\n` + describe(p) + '\nDRY RUN: nothing written.'); }
    else if (cmd === 'apply') console.log(describe(await apply(db, a.band, { plan: a.plan, undo: a.undo, imagesDir })) + `\nAPPLIED. Undo file: ${a.undo}`);
    else { const r = await rollback(db, a.band, { undo: a.undo }); console.log(`ROLLED BACK: ${r.pictures} pictures (${r.documents} documents) removed, ${r.profiles} profiles put back.`); }
    process.exit(0);
  })().catch((e) => { console.error(e.message); process.exit(e.code === 'refused' || e.code === 'usage' || e.code === 'stale' ? 2 : 1); });
}
