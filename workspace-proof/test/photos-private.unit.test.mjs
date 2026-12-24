// PHOTOS-PRIVATE (Dec 24): the original app's pictures of the band's real members are out of the public repository,
// and nothing in the app still loads them. Their fictional stand-ins (tests only) match the originals' sizes, root
// pictures of real people are ignored by Git, and the publish check refuses a built copy that carries one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { privateBandImages, privatePosterArt, privateArtFiles, isPrivateBandImage, standInFor, privateImagesDir, privateImagePath } from '../migration/band-images.mjs';
import { leakCheck } from '../../production/publish-live.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const git = (...a) => execFileSync('git', ['-C', ROOT, ...a], { encoding: 'utf8' });
const FILES = privateArtFiles().map((i) => i.repoPath);
const NAMES = [...new Set(privateArtFiles().flatMap((i) => [i.file, i.repoPath]))];

test('PP1 none of the band members\' pictures is in the repository (75 files: 20 Home, 15 group, the band chat, 6 portraits, 33 poster art)', () => {
  assert.equal(privateBandImages().length, 42);
  assert.equal(privatePosterArt().length, 33);
  assert.equal(FILES.length, 75);
  const tracked = new Set(git('ls-files').split('\n'));
  for (const f of FILES) {
    assert.ok(!tracked.has(f), f + ' is tracked');
    assert.ok(!fs.existsSync(path.join(ROOT, f)), f + ' is in the working tree');
    assert.ok(!fs.existsSync(path.join(ROOT, 'staging', 'dist', f)), f + ' is in the staging copy');
    assert.ok(!fs.existsSync(path.join(ROOT, 'production', 'dist', f)), f + ' is in a production copy');
  }
});

/** The app's code with comments and the original app's release-note texts taken out (they name files; they load nothing). */
function appCode(file) {
  let t = fs.readFileSync(file, 'utf8');
  if (file.endsWith('.html')) t = t.replace(/<!--[\s\S]*?-->/g, '');
  t = t.replace(/\/\*[\s\S]*?\*\//g, '');
  return t.split('\n').filter((l) => !/^\s*\{ ?version:\s*'/.test(l)).map((l) => l.replace(/(^|[^:'"])\/\/.*$/, '$1')).join('\n');
}
test('PP2 no page, script or style loads one of them', () => {
  const files = [path.join(ROOT, 'index.html'),
    ...fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js')).map((f) => path.join(ROOT, 'js', f)),
    ...fs.readdirSync(path.join(ROOT, 'css')).filter((f) => f.endsWith('.css')).map((f) => path.join(ROOT, 'css', f)),
    ...fs.readdirSync(ROOT).filter((f) => /\.(js|webmanifest|json)$/.test(f)).map((f) => path.join(ROOT, f))];
  const names = new RegExp('(^|[^A-Za-z0-9_])(' + NAMES.map((f) => f.replace(/[./]/g, '\\$&')).join('|') + ')(?![A-Za-z0-9_])');
  for (const f of files) {
    const code = appCode(f);
    // The hide-rule in css/oot-accounts.css matches a src fragment ("band_image_"), not a file: it loads nothing.
    const hit = code.split('\n').find((l) => names.test(l));
    assert.equal(hit, undefined, path.relative(ROOT, f) + ' still names ' + (hit || '').trim().slice(0, 140));
  }
  const app = fs.readFileSync(path.join(ROOT, 'js', 'oot-app.js'), 'utf8');
  assert.match(app, /var BAND_GROUP_IMAGES = \[\];/);
  assert.match(app, /var HOME_BAND_IMAGES = \[\];/);
  assert.match(app, /var CHAT_BAND_GROUP_IMAGE = 'logo\.jpg';/);
  assert.match(app, /if\(_ootIsBandMode\(\)\)\{ var old = row\.querySelector\('\.home-band-backdrop'\); if\(old\) old\.remove\(\); return; \}/, 'a band never loads a bundled Home picture');
  // The flyer art: Out of Time's poster art comes from the band's private images; the old templates are retired.
  assert.match(app, /story: \{ asset: 'r968-poster-05-story'/);
  assert.doesNotMatch(app, /oot-art\//);
  const manifest = fs.readFileSync(path.join(ROOT, 'js', 'flyer-template-manifest.js'), 'utf8');
  assert.doesNotMatch(manifest, /backgroundSrc: '[^']/, 'no template artwork');
  assert.doesNotMatch(manifest, /active: true/, 'no template offered');
});

function pngSize(file) { const b = fs.readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)]; }
test('PP3 tests use fictional stand-ins of the same sizes; tools read the real ones only from the private folder', () => {
  const size = { home: [2048, 1706], group: [1341, 1173], chat: [2048, 1373], portrait: [1080, 1080], 'poster-square': [1080, 1080], 'poster-story': [1080, 1920] };
  for (const i of privateArtFiles()) assert.deepEqual(pngSize(standInFor(i.file)), size[i.kind === 'poster' ? 'poster-' + i.format : i.kind], i.file);
  assert.ok(isPrivateBandImage('oot-art/flyer-05-story.jpg') && isPrivateBandImage('oot_flyer_square_02_r473.png'));
  assert.ok(isPrivateBandImage('band_image_09.png?v=r609'));
  assert.ok(!isPrivateBandImage('logo.jpg') && !isPrivateBandImage('band.png'));
  assert.equal(privateImagesDir(undefined, { }), path.join(os.homedir(), 'oot-private', 'band-images'));
  assert.equal(privateImagesDir(undefined, { OOT_BAND_IMAGES_DIR: '/x/pics' }), path.resolve('/x/pics'));
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-noimg-'));
  assert.throws(() => privateImagePath('band_image_09.png', empty), /isn't in .*copy them there first/);
});

test('PP4 root pictures of real people can\'t be added to Git by accident', () => {
  for (const f of ['busy-details.jpg', 'busy-marker-options.jpg', 'lesson-band-1.jpg', 'lesson-band-2.jpg', 'cast-reference.jpg', 'trio-reference.png', 'band_image_01.png', 'band7.png', 'band_group_chat.png', 'Newmember.png', 'oot_flyer_square_01_r512.png', 'flyer_disco_square_r463.png', 'oot-art/flyer-05-story.jpg']) {
    assert.match(git('check-ignore', '-v', '--no-index', f), /\.gitignore/, f);
  }
});

test('PP5 the publish check refuses a built copy that carries one of them', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-leak-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html>');
  fs.writeFileSync(path.join(dir, 'logo.jpg'), 'x');
  assert.deepEqual(leakCheck(dir), []);
  fs.writeFileSync(path.join(dir, FILES[0]), 'x');
  assert.match(leakCheck(dir).join('\n'), /picture of the band's members/);
});
