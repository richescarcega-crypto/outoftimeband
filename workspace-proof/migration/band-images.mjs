// PHOTOS-PRIVATE (Dec 24): the original app's pictures of the band's real members (Home photos, group images, the band
// chat image and the musicians' portraits) are no longer files in this public repository. They live privately:
//   - in the band itself (bands/{b}/media + mediaData, readable only by the band's active members), and
//   - on the bandleader's PC, outside the repository (default ~/oot-private/band-images), as the source the
//     migration tools copy from.
// Tests never use the real pictures: they use fictional stand-ins (workspace-proof/browser/fixtures/stand-ins) under
// the same file names, with the same sizes.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { R968_MEMBERS } from './representative-r968.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const STAND_IN_DIR = path.resolve(__dirname, '..', 'browser', 'fixtures', 'stand-ins');

const pad = (n) => String(n).padStart(2, '0');
/** Every picture of the band's members the original app bundled: { file, kind: 'home'|'group'|'chat'|'portrait', n }. */
export function privateBandImages() {
  const out = [];
  for (let n = 1; n <= 20; n++) out.push({ file: 'band_image_' + pad(n) + '.png', kind: 'home', n });
  for (let n = 1; n <= 15; n++) out.push({ file: 'band' + n + '.png', kind: 'group', n });
  out.push({ file: 'band_group_chat.png', kind: 'chat', n: 1 });
  for (const m of R968_MEMBERS) if (m.photo) out.push({ file: m.photo, kind: 'portrait', n: m.id });
  return out;
}
/**
 * The band's poster art from the original app (PHOTOS-PRIVATE, flyer art): its members painted in with its logo and
 * tagline and an empty panel for the gig's details. 15 square and 15 story flyer templates, the disco square, and Flyer
 * 05 (the pair the flyer editor offers the band). { file (name in the private folder), repoPath (where the public
 * repository had it), kind: 'poster', format: 'square'|'story', assetId (in the band's private images) }.
 */
const POSTER_REV = { square: { 1: 'r512' }, story: { 1: 'r513', 13: 'r504', 14: 'r507', 15: 'r507' } };
export function privatePosterArt() {
  const out = [];
  for (const format of ['square', 'story']) {
    for (let n = 1; n <= 15; n++) {
      const rev = POSTER_REV[format][n] || (format === 'square' ? 'r473' : 'r464');
      const file = 'oot_flyer_' + format + '_' + pad(n) + '_' + rev + '.png';
      out.push({ file, repoPath: file, kind: 'poster', format, n, assetId: 'r968-flyer-' + format + '-' + pad(n) });
    }
  }
  out.push({ file: 'flyer_disco_square_r463.png', repoPath: 'flyer_disco_square_r463.png', kind: 'poster', format: 'square', n: 0, assetId: 'r968-flyer-disco-square' });
  for (const format of ['story', 'square']) out.push({ file: 'flyer-05-' + format + '.jpg', repoPath: 'oot-art/flyer-05-' + format + '.jpg', kind: 'poster', format, n: 5, assetId: 'r968-poster-05-' + format });
  return out;
}
/** Every private picture: the band's photos and portraits (privateBandImages) and its poster art (privatePosterArt). */
export function privateArtFiles() {
  return [...privateBandImages().map((i) => ({ ...i, repoPath: i.file })), ...privatePosterArt()];
}
/** True for a file name that is one of those pictures (used by the test server and the leak checks). */
export function isPrivateBandImage(name) {
  const base = path.basename(String(name || '')).split('?')[0];
  return privateArtFiles().some((i) => i.file === base);
}
/** The fictional stand-in for a private picture's name (same size as the original), or null. */
export function standInFor(name) {
  const base = path.basename(String(name || '')).split('?')[0];
  const hit = privateArtFiles().find((i) => i.file === base);
  return hit ? path.join(STAND_IN_DIR, (hit.kind === 'poster' ? 'poster-' + hit.format : hit.kind) + '.png') : null;
}
/** Where the real pictures are kept on the bandleader's PC (never in the repository). */
export function privateImagesDir(dir, env = process.env) {
  return path.resolve(dir || env.OOT_BAND_IMAGES_DIR || path.join(os.homedir(), 'oot-private', 'band-images'));
}
/** A folder holding a fictional stand-in under every private picture's name (tests and rehearsals). */
export function standInImagesDir(into) {
  const dir = into || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-stand-ins-'));
  fs.mkdirSync(dir, { recursive: true });
  for (const i of privateArtFiles()) {
    const to = path.join(dir, i.file);
    if (!fs.existsSync(to)) fs.copyFileSync(standInFor(i.file), to);
  }
  return dir;
}
/** The path of one private picture, with a clear message when the private folder doesn't have it. */
export function privateImagePath(file, dir) {
  const d = privateImagesDir(dir), p = path.join(d, file);
  if (!fs.existsSync(p)) {
    throw Object.assign(new Error(`The band's original picture "${file}" isn't in ${d}. These pictures are kept outside the repository: copy them there first (docs/audit/2026-11-29-app-audit/PHOTOS-PRIVATE.md), or give --images-dir.`), { code: 'no-image' });
  }
  return p;
}

/**
 * copy-out (the bandleader's PC, BEFORE pulling the change that removes the files): copies every private picture still
 * in this checkout (or, with --from-commit, from Git history) into the private folder outside the repository.
 *   node workspace-proof/migration/band-images.mjs copy-out [--to <folder>] [--from-commit <commit>]
 */
export async function copyOut({ to, fromCommit } = {}) {
  const repo = path.resolve(__dirname, '..', '..'), dest = privateImagesDir(to);
  const rel = path.relative(repo, dest);
  if (!rel.startsWith('..') && !path.isAbsolute(rel)) throw new Error('The folder is inside the repository; use one outside it, e.g. ~/oot-private/band-images');
  fs.mkdirSync(dest, { recursive: true });
  const { execFileSync } = await import('node:child_process');
  let copied = 0; const missing = [];
  for (const i of privateArtFiles()) {
    const out = path.join(dest, i.file);
    if (fromCommit) {
      try { fs.writeFileSync(out, execFileSync('git', ['-C', repo, 'show', fromCommit + ':' + i.repoPath], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })); copied++; } catch (e) { missing.push(i.file); }
    } else if (fs.existsSync(path.join(repo, i.repoPath))) { fs.copyFileSync(path.join(repo, i.repoPath), out); copied++; } else missing.push(i.file);
  }
  return { dest, copied, missing };
}

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMainModule && process.argv[2] === 'copy-out') {
  const a = process.argv.slice(3), opt = (n) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : undefined; };
  copyOut({ to: opt('--to'), fromCommit: opt('--from-commit') }).then((r) => {
    console.log(`Copied ${r.copied} of ${privateArtFiles().length} pictures to ${r.dest}`);
    if (r.missing.length) { console.log(`Not found (${r.missing.length}). If this checkout no longer has them, add --from-commit 241957f`); process.exit(1); }
  }, (e) => { console.error(e.message); process.exit(2); });
}
