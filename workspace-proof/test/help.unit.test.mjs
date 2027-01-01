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

test('HELP-U1 the menu (TUTORIALS-REORG, Dec 25): Videos to get started, Your first steps and ten headings; every topic is for every band (none about the original app)', () => {
  assert.deepEqual(T.topics.map((t) => t.title), ['Videos to get started', 'Your first steps', 'Gig mode & scrolling lyrics', 'Your band & members', 'Calendar & rehearsals', 'Gigs', 'Songs', 'Setlists', 'Gig night', 'Chat & announcements', 'Getting paid', 'Your bands & account']);
  assert.equal(all.some((l) => /original app/i.test(l.title)), false, 'no lesson title mentions the original app');
  // START-HERE (the bandleader, Dec 25: "Go with your recommendation"): the phone, the photo, the dates, how to pay you.
  assert.deepEqual(T.topics[0].lessons.map((l) => l.id), ['find-your-way', 'musicians', 'stage-mode'], 'FIRST-VIDEOS: the films to watch first');
  assert.deepEqual(T.topics[1].lessons.map((l) => l.id), ['phone-setup', 'profile-photo', 'unavailable', 'pay-me']);
  assert.deepEqual(T.topics[1].lessons.map((l) => l.title), ['Get GigLine on your phone or tablet', 'Add your profile photo', 'Mark the dates you can\'t make', 'Tell the band how to pay you']);
  assert.equal(T.topics.find((t) => t.id === 'account').lessons[0].id, 'notifications', 'Read reminders and choose your alerts is under Your bands & account');
  for (const gone of ['install', 'alerts', 'find-anything']) assert.ok(!all.some((l) => l.id === gone), gone + ' is not a row (merged, or Help\'s search box)');
  // ASSIST-LESSON-HELP-ROW (Dec 27): the Assistant lesson is last under Your bands & account, listed only where the
  // Assistant is offered (no window here: not offered, so not listed).
  const asl = T.topics.find((t) => t.id === 'account').lessons.find((l) => l.id === 'assistant');
  assert.ok(asl && asl.file === 'tutorials/assistant' && typeof asl.when === 'function', 'the Assistant lesson, with its switch');
  assert.equal(H.lessonShown ? H.lessonShown(asl, {}) : false, false, 'not listed where the Assistant is off');
  assert.deepEqual(T.topics.find((t) => t.id === 'band').lessons.filter((l) => l.file).map((l) => l.title), ['Add your band\'s logo and photo', 'Invite your musicians', 'Make someone an admin', 'Remove someone from the band', 'Cancel an invitation', 'Call, text or email from band contacts']);
  const ids = all.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  for (const l of all) assert.ok(['leader', 'everyone'].includes(l.aud), l.id + ' says who it is for');
  assert.equal(T.overview.title, 'Watch the overview');
  assert.equal(T.overview.sub, 'An app for the whole band: plan it once, everyone knows what\'s next.');
  assert.equal(all.some((l) => /start-your-band/.test(l.file || '')), false, 'the orphan is gone');
  // The agreed action-led titles wait in newTitle until the lesson (and the one before it) is re-filmed: HARD RULE 2.
  for (const l of all) if (l.newTitle) { assert.ok(l.file, l.id + ': only a filmed lesson keeps its old title for now'); assert.notEqual(l.newTitle, l.title); assert.ok(l.newTitle.split(' ').length <= 8, l.id + ' newTitle is short'); }
  for (const l of all) if (!l.file) assert.equal(l.newTitle, undefined, l.id + ': a lesson not filmed yet takes its new title now');
  // Every lesson for the new features is in the catalogue, in its heading (hidden until it has a video or a Show me).
  const where = Object.fromEntries(T.topics.flatMap((t) => t.lessons.map((l) => [l.id, t.id])));
  for (const [id, t] of Object.entries({ 'phone-setup': 'start', unavailable: 'start', 'pay-me': 'start', 'invite-again': 'band', 'band-pictures': 'band', 'personal-event': 'cal', 'gig-offer': 'gigs', 'answer-offer': 'gigs', 'lyrics-import': 'stage', 'lyrics-timing': 'stage', 'vote-song': 'songs', 'find-your-way': 'first', musicians: 'first', 'stage-mode': 'first', 'play-along': 'stage', 'offline-show': 'night', 'pay-open': 'pay', 'leave-band': 'account' })) assert.equal(where[id], t, id + ' is under ' + t);
});

test('HELP-U2 every recorded lesson: its length, a rev that changes with the video, a small poster, captions flag', () => {
  for (const l of all.filter((x) => x.file)) {
    const mp4 = path.join(ROOT, l.file + '.mp4');
    assert.ok(fs.existsSync(mp4) && fs.existsSync(path.join(ROOT, l.file + '.vtt')), l.file + ' .mp4 and .vtt ship');
    const d = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4], { encoding: 'utf8' }).trim());
    assert.equal(l.len, H.fmtLen(d), l.id + ' length');
    // LEN-FLOOR: the lesson's own record (tutorials/<id>.json, written by the kit from the same file) agrees.
    const meta = path.join(ROOT, l.file + '.json');
    if (fs.existsSync(meta)) assert.equal(JSON.parse(fs.readFileSync(meta, 'utf8')).len, H.fmtLen(d), l.id + '.json len is the file\'s length, rounded down');
    assert.equal(l.rev, crypto.createHash('sha1').update(fs.readFileSync(mp4)).digest('hex').slice(0, 8), l.id + ' rev is its video\'s (run tools/tutorials/posters.mjs after re-recording)');
    const poster = path.join(ROOT, H.posterOf(l));
    assert.ok(fs.existsSync(poster) && fs.statSync(poster).size <= 60 * 1024, H.posterOf(l) + ' exists, at most 60 KB');
    assert.equal(typeof l.burned, 'boolean', l.id + ' says whether its captions are burned in');
  }
  // Lessons in template 2 (and the overview) have no captions in the picture; the rest still do until re-recorded.
  assert.deepEqual(all.filter((l) => l.file && !l.burned).map((l) => l.id).sort(), ['overview', 'notifications', 'profile-photo', 'invite', 'gig-day', 'book-gig', 'change-gig', 'propose-rehearsal', 'phone-calendar', 'bandmate-busy', 'share-rehearsal', 'gig-offer', 'propose-song', 'add-song', 'import-songs', 'fill-details', 'build-setlist', 'publish-setlist', 'republish-setlist', 'stage-setlist', 'chat', 'flyer', 'announcement', 'band-look', 'change-role', 'remove-member', 'cancel-invite', 'sub-gig', 'pay', 'pay-me', 'settle-up', 'contacts', 'second-band', 'assistant'].sort());
});

test('HELP-U3 Next follows the listed order (TUTORIALS-REORG keeps the filmed lessons\' order, so every video\'s Next line stays true); planned ones never play', () => {
  const plain = H.order(T, {}).map((l) => l.id);
  // START-HERE (Dec 25): pay-me follows the profile photo; Read reminders and choose your alerts opens Your bands & account.
  assert.deepEqual(plain, ['overview',  'profile-photo',  'pay-me',  'band-look',  'invite',  'change-role',  'remove-member',  'cancel-invite',  'contacts',  'phone-calendar',  'bandmate-busy',  'propose-rehearsal',  'share-rehearsal',  'gig-offer',  'book-gig',  'change-gig',  'sub-gig',  'flyer',  'import-songs',  'add-song',  'fill-details',  'propose-song',  'build-setlist',  'publish-setlist',  'republish-setlist',  'gig-day',  'stage-setlist',  'chat',  'announcement',  'pay',  'settle-up',  'notifications',  'second-band']);
  assert.deepEqual(H.order(T, { planned: true }).map((l) => l.id), plain, 'the planned-lessons preview lists them but Next never lands on one');
  assert.deepEqual(H.order(T, { planned: true, role: 'owner' }).map((l) => l.id), plain, 'a bandleader\'s Help plays the same order');
  assert.equal(H.nextOf(T, 'overview', {}).id, 'profile-photo');
  assert.equal(H.nextOf(T, 'book-gig', {}).id, 'change-gig', 'request 307: the change-and-cancel lesson follows booking');
  assert.equal(H.nextOf(T, 'change-gig', {}).id, 'sub-gig');
  assert.equal(H.nextOf(T, 'import-songs', {}).id, 'add-song', 'Songs starts with the fastest way in');
  assert.equal(H.nextOf(T, 'republish-setlist', {}).id, 'gig-day', 'Gig night follows Setlists');
  assert.equal(H.nextOf(T, 'gig-day', {}).id, 'stage-setlist');
  assert.equal(H.nextOf(T, 'stage-setlist', {}).id, 'chat');
  assert.equal(H.nextOf(T, 'second-band', {}), null, 'where the Assistant is off, second-band is the last video');
  for (const [old, now] of [['photos', 'band-look'], ['photos-images', 'band-look'], ['mates', 'invite'], ['members-roles', 'invite'], ['roles', 'change-role'], ['share-setlist', 'publish-setlist'], ['find-recording', 'add-song'], ['install', 'phone-setup'], ['alerts', 'phone-setup']]) assert.equal(H.byId(T, old).id, now, 'the retired ' + old + ' id opens ' + now);
  assert.ok(!all.some((l) => l.id === 'photos' || l.id === 'mates'), 'photos and mates are no longer listed');
  // The old by-tab list is still there behind env.layout 'tabs'.
  assert.deepEqual(H.order(T, { layout: 'tabs' }).map((l) => l.id).slice(0, 4), ['overview', 'profile-photo', 'invite', 'notifications']);
});

test('HELP-U5 HELP-JOBS (TUTORIALS-REORG, Dec 25): twelve headings; every lesson listed once (none left for More); each has its tab chip', () => {
  assert.deepEqual(H.JOB_GROUPS.map((g) => g.title), ['Videos to get started', 'Your first steps', 'Gig mode & scrolling lyrics', 'Your band & members', 'Calendar & rehearsals', 'Gigs', 'Songs', 'Setlists', 'Gig night', 'Chat & announcements', 'Getting paid', 'Your bands & account']);
  const shown = H.groups(T, { planned: true });
  assert.equal(shown.some((g) => g.id === 'more'), false, 'every lesson, recorded or planned, is in a group: ' + JSON.stringify((shown.find((g) => g.id === 'more') || { lessons: [] }).lessons.map((l) => l.id)));
  assert.equal(shown.flatMap((g) => g.lessons).length, all.length - 2, 'each lesson is listed once (no role: no Set up in Your first steps; no Assistant here: it is off without a page)');
  const ids = H.JOB_GROUPS.flatMap((g) => g.ids);
  // The one repeat on purpose: Set up your band leads Your first steps for owners and admins, and stays under Your band.
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), ['quick-start'], 'no lesson id is listed under two headings, but Set up your band');
  assert.deepEqual(H.JOB_GROUPS[1].lead, ['quick-start']);
  // START-HERE: Your first steps as each person sees it (walkthrough rows show once their Show me loads, so `planned` here).
  const start = (role) => H.groups(T, { planned: true, role }).find((g) => g.id === 'start').lessons.map((l) => l.id);
  assert.deepEqual(start('member'), ['phone-setup', 'profile-photo', 'unavailable', 'pay-me'], 'a musician: four rows, no Set up');
  assert.deepEqual(start(''), start('member'), 'no role known: no Set up');
  for (const r of ['owner', 'admin']) assert.deepEqual(start(r), ['quick-start', 'phone-setup', 'profile-photo', 'unavailable', 'pay-me'], r + ': Set up first, five rows');
  for (const r of ['member', 'owner']) {
    const listed = H.groups(T, { planned: true, role: r }).flatMap((g) => g.lessons.map((l) => l.id));
    assert.deepEqual(listed.filter((id, i) => listed.indexOf(id) !== i), r === 'owner' ? ['quick-start'] : [], r + ': no lesson listed twice (but Set up for a leader)');
  }
  assert.ok(H.JOB_GROUPS.every((g) => !/^#(e|f)[0-4]/i.test(g.c)), 'no red groups: red is only for delete');
  assert.deepEqual(H.groups(T, {}).map((g) => g.id), ['start', 'band', 'cal', 'gigs', 'songs', 'sets', 'night', 'talk', 'pay', 'account'], 'every heading holds a recorded lesson today');
  for (const l of all.filter((x) => x.id !== 'overview')) assert.ok(H.tabOf(l.id), l.id + ' names its tab');
  assert.equal(H.tabOf('book-gig'), 'Calendar'); assert.equal(H.tabOf('change-gig'), 'Calendar'); assert.equal(H.tabOf('change-role'), 'Mates'); assert.equal(H.tabOf('invite'), 'Mates');
  assert.equal(H.byId(T, 'stage-setlist').aud, 'everyone', 'everyone can print or share a setlist');
  assert.equal(H.byId(T, 'stage-setlist').title, 'Print or share a setlist', 'retitled (all three designers)');
  // Lessons for this tab (each tab's ⋮) opens headings that exist.
  for (const [tab, gs] of Object.entries(H.TAB_GROUPS)) for (const g of gs) assert.ok(H.JOB_GROUPS.some((x) => x.id === g), tab + ' → ' + g);
});

test('HELP-U4 the caption strip reads the .vtt: the cue playing now, nothing between cues', () => {
  const cues = H.parseVtt('WEBVTT\n\n00:00:00.600 --> 00:00:04.358\nWhere\'s the setlist? Who can make\nrehearsal?\n\n00:00:05.000 --> 00:01:02.500\nNext line.\n');
  assert.deepEqual(cues, [{ start: 0.6, end: 4.358, text: 'Where\'s the setlist? Who can make\nrehearsal?' }, { start: 5, end: 62.5, text: 'Next line.' }]);
  assert.equal(H.cueAt(cues, 0.5), '');
  assert.match(H.cueAt(cues, 1), /^Where/);
  assert.equal(H.cueAt(cues, 4.6), '');
  assert.equal(H.cueAt(cues, 62), 'Next line.');
  assert.equal(H.fmtLen(41.7), '0:41', 'rounded down, as a player shows it (LEN-FLOOR)');
  assert.equal(H.fmtLen(550.27), '9:10', 'the overview: 9:10, never 9:11');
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

test('HELP-U-PATHS TUTORIALS-REORG: no role paths; no showcase shelf; New dates name real lessons; Bandleader tag', () => {
  const ids = all.map((l) => l.id);
  assert.equal(H.PATHS, undefined, 'the I play / I run paths are gone (the bandleader, Dec 25)');
  assert.equal(H.AUD.leader, 'Bandleader');
  assert.equal(H.SHOWCASE, undefined, 'the "does best" shelf is gone (HELP-SHELF-REVIEW, the bandleader, Dec 26)');
  assert.equal(H.isNew('change-gig', Date.parse('2026-12-22T12:00:00')), true);
  assert.equal(H.isNew('change-gig', Date.parse('2027-02-01T12:00:00')), false, 'New wears off after 30 days');
  for (const id of ids) assert.ok(H.DESC[id], 'a one-line description for ' + id);
});

// START-HERE (Dec 25): Get GigLine on your phone is one walkthrough for the Home Screen and phone alerts. Which steps a
// phone gets: the Home Screen card unless the app already runs from there; the alerts steps only where this build has
// phone alerts and not in an iPhone browser tab; each phone's own ending. Listed unless there is nothing to show.
test('HELP-U-PHONE Get GigLine on your phone: the steps each phone gets, and when it is listed', () => {
  const vm = require('node:vm');
  const run = ({ standalone = false, apple = false, push = false }) => {
    const win = { navigator: { standalone }, matchMedia: () => ({ matches: false }), _ootIosInstall: { isApple: () => apple }, OOT_BRAND: { name: 'GigLine' } };
    if (push) win.OOT_BAND_PUSH = { url: 'x', appId: 'y' };
    const ctx = { window: win, document: undefined, module: undefined }; ctx.self = win; vm.createContext(ctx);
    for (const f of ['js/oot-guide.js', 'js/guides/phone-setup.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx);
    const G = win.OOT_GUIDE;
    return JSON.parse(JSON.stringify({ has: G.has('phone-setup'), steps: G.stepsFor('phone-setup').filter((s) => !s.pre).map((s) => s._n), title: G.GUIDES['phone-setup'].title, all: G.stepsFor('phone-setup', true).filter((s) => !s.pre).length }));   // out of the vm's realm
  };
  assert.deepEqual(run({}), { has: true, steps: [1, 8], title: 'Get GigLine on your phone or tablet', all: 8 }, 'Android, no phone alerts: Home Screen, then "open it from its icon"');
  assert.deepEqual(run({ push: true }).steps, [1, 2, 3, 4, 5, 6], 'Android with alerts: Home Screen, then My notifications to Test my alerts');
  assert.deepEqual(run({ push: true, apple: true }).steps, [1, 7], 'iPhone in Safari: Home Screen, then open the new icon for alerts');
  assert.deepEqual(run({ push: true, apple: true, standalone: true }).steps, [2, 3, 4, 5, 6], 'from the Home Screen: no Home Screen step');
  assert.equal(run({ standalone: true }).has, false, 'from the Home Screen in a build without alerts: nothing to show, not listed');
  assert.equal(H.byId(T, 'install').title, 'Get GigLine on your phone or tablet');
});

// REV1 (request 480, the review gate): a film ships only when both independent reviews passed that exact film. A new
// film has a new rev, so it fails here until its verdicts are recorded. `earlier` is the films that were already live
// before the gate, each held to the rev it had then. `bandleader` is a film put in on the bandleader's word before its
// two film reviews: only at that exact rev, with the day and the reason; any other film still needs both reviews.
test('REV1 every film in Help passed both reviews at its exact rev, was live before the gate, or is in on the bandleader\'s word at that exact rev', () => {
  const R = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/audit/2026-11-29-app-audit/samples/tutorials/reviews.json'), 'utf8'));
  const day = /^2026-\d\d-\d\d$|^20(2[7-9]|[3-9]\d)-\d\d-\d\d$/, bad = [], word = R.bandleader || {};
  for (const l of all.filter((x) => x.file)) {
    const ok = R.passed[l.id];
    if (ok) { if (ok.rev !== l.rev || !day.test(ok.timing) || !day.test(ok.truth)) bad.push(`${l.id} ${l.rev}: the reviews passed ${ok.rev}`); }
    else if (word[l.id]) { const w = word[l.id]; if (w.rev !== l.rev || !day.test(w.day) || !w.why) bad.push(`${l.id} ${l.rev}: the bandleader's word was for ${w.rev}`); }
    else if (R.earlier[l.id] !== l.rev) bad.push(`${l.id} ${l.rev}: not reviewed`);
  }
  assert.deepEqual(bad, []);
});
