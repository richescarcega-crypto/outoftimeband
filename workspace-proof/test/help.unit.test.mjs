// HELP-U unit test: the Help lesson list (js/oot-help.js) — the plan's menu order, who each lesson is for, its length,
// cache rev and poster; Next order; no lesson about moving from the original app; the caption reader.
// No shortcuts: the module the app loads, and the video files the app ships (lengths read with ffprobe).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const H = require('../../js/oot-help.js');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const T = H.TUTORIALS;
const all = [T.overview, ...T.topics.flatMap((t) => t.lessons)];

test('HELP-U1 the menu: the plan\'s groups and order; every topic is for every band (none about the original app)', () => {
  assert.deepEqual(T.topics.map((t) => t.title), ['Start here', 'Gigs & rehearsals', 'Songs & setlists', 'Chat, flyers & sharing', 'Running the band']);
  assert.equal(all.some((l) => /original app/i.test(l.title)), false, 'no lesson title mentions the original app');
  assert.deepEqual(T.topics[4].lessons.filter((l) => l.file).map((l) => l.title), ['Make it your band: logo and band photo', 'Change someone\'s role', 'Remove someone from the band', 'Cancel a pending invitation', 'Bring in a sub for a gig', 'Split the gig pay', 'How to pay me', 'Mark people paid, or report a pay mistake', 'Band contacts: call, text, email from the app', 'Start or join a second band, and switch between them']);
  assert.deepEqual(T.topics[0].lessons.map((l) => l.title), ['Get alerts on your phone', 'Notifications and reminders', 'Bandleader quick start: songs, first gig, invites', 'Add your profile photo', 'Invite your musicians']);
  const ids = all.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  for (const l of all) assert.ok(['leader', 'everyone'].includes(l.aud), l.id + ' says who it is for');
  assert.equal(T.overview.title, 'Watch the overview');
  assert.equal(T.overview.sub, 'An app for the whole band: plan it once, everyone knows what\'s next.');
  assert.equal(all.some((l) => /start-your-band/.test(l.file || '')), false, 'the orphan is gone');
});

test('HELP-U2 every recorded lesson: its length, a rev that changes with the video, a small poster, captions flag', () => {
  for (const l of all.filter((x) => x.file)) {
    const mp4 = path.join(ROOT, l.file + '.mp4');
    assert.ok(fs.existsSync(mp4) && fs.existsSync(path.join(ROOT, l.file + '.vtt')), l.file + ' .mp4 and .vtt ship');
    const d = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4], { encoding: 'utf8' }).trim());
    assert.equal(l.len, H.fmtLen(d), l.id + ' length');
    assert.equal(l.rev, crypto.createHash('sha1').update(fs.readFileSync(mp4)).digest('hex').slice(0, 8), l.id + ' rev is its video\'s (run tools/tutorials/posters.mjs after re-recording)');
    const poster = path.join(ROOT, H.posterOf(l));
    assert.ok(fs.existsSync(poster) && fs.statSync(poster).size <= 60 * 1024, H.posterOf(l) + ' exists, at most 60 KB');
    assert.equal(typeof l.burned, 'boolean', l.id + ' says whether its captions are burned in');
  }
  // Lessons in template 2 (and the overview) have no captions in the picture; the rest still do until re-recorded.
  assert.deepEqual(all.filter((l) => l.file && !l.burned).map((l) => l.id), ['overview', 'notifications', 'profile-photo', 'invite', 'gig-day', 'book-gig', 'change-gig', 'propose-rehearsal', 'phone-calendar', 'bandmate-busy', 'share-rehearsal', 'propose-song', 'add-song', 'import-songs', 'fill-details', 'build-setlist', 'publish-setlist', 'republish-setlist', 'stage-setlist', 'chat', 'flyer', 'announcement', 'band-look', 'change-role', 'remove-member', 'cancel-invite', 'sub-gig', 'pay', 'pay-me', 'settle-up', 'contacts', 'second-band']);
});

test('HELP-U3 Next follows the listed order (request 402: 12 headings in a band\'s order, with Gig night); planned ones never play', () => {
  const plain = H.order(T, {}).map((l) => l.id);
  assert.deepEqual(plain, ['overview',  'profile-photo',  'notifications',  'band-look',  'invite',  'change-role',  'remove-member',  'cancel-invite',  'contacts',  'phone-calendar',  'bandmate-busy',  'propose-rehearsal',  'share-rehearsal',  'book-gig',  'change-gig',  'sub-gig',  'flyer',  'import-songs',  'add-song',  'fill-details',  'propose-song',  'build-setlist',  'publish-setlist',  'republish-setlist',  'gig-day',  'stage-setlist',  'chat',  'announcement',  'pay',  'pay-me',  'settle-up',  'second-band']);
  assert.deepEqual(H.order(T, { planned: true }).map((l) => l.id), plain, 'the planned-lessons preview lists them but Next never lands on one');
  assert.equal(H.nextOf(T, 'overview', {}).id, 'profile-photo');
  assert.equal(H.nextOf(T, 'book-gig', {}).id, 'change-gig', 'request 307: the change-and-cancel lesson follows booking');
  assert.equal(H.nextOf(T, 'change-gig', {}).id, 'sub-gig');
  assert.equal(H.nextOf(T, 'import-songs', {}).id, 'add-song', 'Songs starts with the fastest way in');
  assert.equal(H.nextOf(T, 'republish-setlist', {}).id, 'gig-day', 'Gig night follows Setlists');
  assert.equal(H.nextOf(T, 'gig-day', {}).id, 'stage-setlist');
  assert.equal(H.nextOf(T, 'stage-setlist', {}).id, 'chat');
  assert.equal(H.nextOf(T, 'second-band', {}), null);
  for (const [old, now] of [['photos', 'band-look'], ['photos-images', 'band-look'], ['mates', 'invite'], ['members-roles', 'invite'], ['roles', 'change-role'], ['share-setlist', 'publish-setlist'], ['find-recording', 'add-song']]) assert.equal(H.byId(T, old).id, now, 'the retired ' + old + ' id opens ' + now);
  assert.ok(!all.some((l) => l.id === 'photos' || l.id === 'mates'), 'photos and mates are no longer listed');
  // The old by-tab list is still there behind env.layout 'tabs'.
  assert.deepEqual(H.order(T, { layout: 'tabs' }).map((l) => l.id).slice(0, 4), ['overview', 'profile-photo', 'invite', 'notifications']);
});

test('HELP-U5 HELP-JOBS (requests 307, 402): 12 headings; every lesson listed once (none left for More); each has its tab chip', () => {
  assert.deepEqual(H.JOB_GROUPS.map((g) => g.title), ['Start here', 'Set up your band', 'Members & contacts', 'Calendar', 'Rehearsals', 'Gigs', 'Songs', 'Setlists', 'Gig night', 'Chat & announcements', 'Getting paid', 'Your bands & account']);
  const shown = H.groups(T, { planned: true });
  assert.equal(shown.some((g) => g.id === 'more'), false, 'every lesson, recorded or planned, is in a group: ' + JSON.stringify((shown.find((g) => g.id === 'more') || { lessons: [] }).lessons.map((l) => l.id)));
  assert.equal(shown.flatMap((g) => g.lessons).length, all.length - 1, 'each lesson is listed once');
  const ids = H.JOB_GROUPS.flatMap((g) => g.ids);
  assert.equal(new Set(ids).size, ids.length, 'no lesson id is listed under two headings');
  assert.ok(H.JOB_GROUPS.every((g) => !/^#(e|f)[0-4]/i.test(g.c)), 'no red groups: red is only for delete');
  assert.deepEqual(H.groups(T, {}).map((g) => g.id), ['start', 'setup', 'members', 'cal', 'reh', 'gigs', 'songs', 'sets', 'night', 'talk', 'pay', 'account'], 'every heading holds a recorded lesson today');
  for (const l of all.filter((x) => x.file && x.id !== 'overview')) assert.ok(H.tabOf(l.id), l.id + ' names its tab');
  assert.equal(H.tabOf('book-gig'), 'Calendar'); assert.equal(H.tabOf('change-gig'), 'Calendar'); assert.equal(H.tabOf('change-role'), 'Mates'); assert.equal(H.tabOf('invite'), 'Mates');
  assert.equal(H.byId(T, 'stage-setlist').aud, 'everyone', 'everyone can print or share a setlist');
  assert.equal(H.byId(T, 'stage-setlist').title, 'Print or share a setlist', 'retitled (all three designers)');
});

test('HELP-U4 the caption strip reads the .vtt: the cue playing now, nothing between cues', () => {
  const cues = H.parseVtt('WEBVTT\n\n00:00:00.600 --> 00:00:04.358\nWhere\'s the setlist? Who can make\nrehearsal?\n\n00:00:05.000 --> 00:01:02.500\nNext line.\n');
  assert.deepEqual(cues, [{ start: 0.6, end: 4.358, text: 'Where\'s the setlist? Who can make\nrehearsal?' }, { start: 5, end: 62.5, text: 'Next line.' }]);
  assert.equal(H.cueAt(cues, 0.5), '');
  assert.match(H.cueAt(cues, 1), /^Where/);
  assert.equal(H.cueAt(cues, 4.6), '');
  assert.equal(H.cueAt(cues, 62), 'Next line.');
  assert.equal(H.fmtLen(41.7), '0:42');
  assert.equal(H.fmtLen(145), '2:25');
  // The overview's own captions (shown in the strip) fit: at most 2 lines of at most 42 characters.
  for (const c of H.parseVtt(fs.readFileSync(path.join(ROOT, 'tutorials/overview.vtt'), 'utf8'))) {
    const lines = c.text.split('\n');
    assert.ok(lines.length <= 2 && lines.every((x) => x.length <= 42), JSON.stringify(c.text));
  }
});

test('HELP-U6 SUGGEST-SONG-TITLE: the suggestion lesson\'s title is the Songs ⋮ menu\'s own label, "Suggest a song"', () => {
  // The menus moved from index.html into js/oot-app.js (index split, step 2).
  const html = ['index.html', 'js/oot-app.js'].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  assert.ok(html.includes("btn('Suggest a song',"), 'the Songs ⋮ menu item is labelled "Suggest a song"');
  assert.equal(all.find((l) => l.id === 'propose-song').title, 'Suggest a song');
});

test('HELP-U-KW every lesson has search words, and every set of search words belongs to a lesson', () => {
  const ids = all.map((l) => l.id);
  for (const id of ids) assert.ok(H.KEYWORDS[id], 'search words for ' + id);
  for (const id of Object.keys(H.KEYWORDS)) assert.ok(ids.includes(id), id + ' is a lesson');
});

test('HELP-U-PATHS both paths name only lessons that exist; the showcase and New dates name real lessons', () => {
  const ids = all.map((l) => l.id);
  for (const k of ['play', 'run']) for (const id of H.PATHS[k].ids) assert.ok(ids.includes(id), k + ': ' + id);
  for (const [id] of H.SHOWCASE) assert.ok(H.byId(T, id) && H.byId(T, id).file, 'showcase ' + id + ' has a video');
  assert.equal(H.isNew('change-gig', Date.parse('2026-12-22T12:00:00')), true);
  assert.equal(H.isNew('change-gig', Date.parse('2027-02-01T12:00:00')), false, 'New wears off after 30 days');
  for (const id of ids) if (H.byId(T, id).file) assert.ok(H.DESC[id], 'a one-line description for ' + id);
});
