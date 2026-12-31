// FIND-ANYTHING (the bandleader, Dec 25: "we need a search function, so i could type in a word like Stage, and id get a
// list of tappable options, including take me there"): js/oot-find.js with no screens.
//  - FIND1 the index stays complete: every ⋮ menu item in the app (Home, each tab's ⋮, a setlist's ⋮, a gig's ⋮) has an
//    entry or a written reason it has none, and every Help lesson (video or Show me walkthrough) is a feature's Show me
//    how or listed as lessons-only. Adding a menu item or a lesson without an index entry fails here.
//  - FIND2 every entry's target still exists: its ⋮ label is in the app's code, its function is defined, its tab's ⋮
//    button is in the page, its lesson is in Help.
//  - FIND3-6 matching: synonyms and loose words, role-aware (leader-only shown as Bandleader only; a sub's hidden),
//    the band's own songs, setlists, gigs and mates, and the setlist a "which setlist?" feature opens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const require = createRequire(import.meta.url);
const F = require(path.join(ROOT, 'js', 'oot-find.js'));
const H = require(path.join(ROOT, 'js', 'oot-help.js'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const APP = read('js/oot-app.js');
const PAY = read('js/oot-pay.js');
const INDEX = read('index.html');
const ALLJS = fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js')).map((f) => read('js/' + f)).join('\n');

/** The body of a function in the app's code (from its declaration to the next top-level function). */
function body(src, name) {
  const i = src.indexOf('function ' + name + '(');
  assert.ok(i >= 0, 'function ' + name + ' is in the code');
  const j = src.indexOf('\nfunction ', i + 10);
  return src.slice(i, j < 0 ? undefined : j);
}
const all = (re, s) => [...s.matchAll(re)].map((m) => m[1]);

/** Every ⋮ item label the app builds, from the menus a musician opens. */
function menuLabels() {
  const out = new Set();
  const add = (xs, where) => xs.forEach((x) => out.add(x.trim() + '\u0000' + where));
  // Home ⋮ (mk), a setlist's ⋮ (_mk), the Songs, Setlists, Mates, Pay and All events ⋮ (btn).
  add(all(/\b(?:_mk|mk|btn)\('([^']+)'/g, APP), 'app');
  add(all(/songs-sheet-btn-label">([A-Z][^<'"]+)</g, APP), 'app');
  add(all(/_r379DetailOptionButton\('([^']+)'/g, APP), 'gig ⋮');
  add(all(/\bt:'([^']+)'/g, body(APP, '_ootOpenCalMore')), 'Calendar ⋮');
  add(all(/\['[^']+', '([^']+)', '/g, body(APP, 'toggleChatMenu')), 'Chat ⋮');
  const pm = PAY.slice(PAY.indexOf('function menuItems('), PAY.indexOf('var PREFER'));
  add(all(/label: '([^']+)'/g, pm), 'Pay ⋮');
  return [...out].map((x) => { const [label, where] = x.split('\u0000'); return { label, where }; });
}
const clean = (s) => s.replace(/…$/, '').trim();
function covered(label) {
  const l = clean(label);
  if (Object.prototype.hasOwnProperty.call(F.NOT_INDEXED, label) || Object.prototype.hasOwnProperty.call(F.NOT_INDEXED, l)) return 'not indexed';
  for (const f of F.FEATURES) {
    const it = f.go && f.go.item;
    if (it instanceof RegExp ? it.test(l) : (typeof it === 'string' && (l.indexOf(clean(it)) === 0 || clean(it).indexOf(l) === 0))) return f.id;
    if ((f.also || []).some((a) => clean(a) === l)) return f.id;
  }
  return null;
}

test('FIND1 every ⋮ menu item and every Help lesson has an index entry (or a written reason)', () => {
  const labels = menuLabels();
  assert.ok(labels.length > 50, 'found the menus: ' + labels.length);
  const missing = labels.filter((x) => !covered(x.label)).map((x) => x.label + ' (' + x.where + ')');
  assert.deepEqual(missing, [], 'add these to FEATURES in js/oot-find.js (or NOT_INDEXED with a reason)');
  for (const k of Object.keys(F.NOT_INDEXED)) assert.ok(F.NOT_INDEXED[k].length > 6, 'a reason for ' + k);

  // Lessons: recorded ones, and the Show me walkthroughs (js/guides/*.js).
  const guides = fs.readdirSync(path.join(ROOT, 'js', 'guides')).flatMap((f) => all(/\.add\('([^']+)'/g, read('js/guides/' + f)));
  const lessons = [H.TUTORIALS.overview, ...H.TUTORIALS.topics.flatMap((t) => t.lessons)].filter((l) => l.file || guides.includes(l.id)).map((l) => l.id);
  assert.ok(lessons.length > 25, 'found the lessons: ' + lessons.length);
  const used = new Set(F.FEATURES.map((f) => f.lesson).filter(Boolean).concat(F.LESSON_ONLY));
  assert.deepEqual(lessons.filter((id) => !used.has(id)), [], 'give these lessons a feature (lesson: …) or list them in LESSON_ONLY');
});

test('FIND2 every entry still points at something that exists: menu label, function, tab ⋮, lesson', () => {
  const ids = new Set();
  for (const f of F.FEATURES) {
    assert.ok(!ids.has(f.id), 'unique id ' + f.id); ids.add(f.id);
    assert.ok(f.name && f.where && f.words && f.go, f.id + ' has a name, where, words and go');
    assert.ok(F.TAB_NAMES[f.tab], f.id + ' names its tab');
    assert.ok(f.where.startsWith(F.TAB_NAMES[f.tab]) || f.where.startsWith('Home') || f.where.startsWith('Mates'), f.id + ' where starts at a tab: ' + f.where);
    const g = f.go;
    if (typeof g.item === 'string') assert.ok(ALLJS.includes("'" + g.item) || ALLJS.includes('>' + g.item) || ALLJS.includes('"' + g.item), f.id + ': the ⋮ label "' + g.item + '" is in the app');
    if (g.menu) assert.ok(F.MENUS[g.menu], f.id + ': a tab with a ⋮');
    if (g.call) {
      const base = g.call.split('.')[0], last = g.call.split('.').pop();
      if (base === last) assert.match(ALLJS, new RegExp('function ' + base + '\\('), f.id + ': ' + g.call + ' is defined');
      else { assert.match(ALLJS, new RegExp('root\\.' + base + ' =|window\\.' + base + ' =|' + base + ' ='), f.id + ': ' + base + ' exists'); assert.match(ALLJS, new RegExp('\\b' + last + '\\b'), f.id + ': ' + last); }
    }
    if (g.setlist === 'stage') assert.match(APP, /function _ootOpenStageMode\(/);
    if (g.setlist === 'print') assert.match(APP, /function _ootOpenStage\(/);
    if (g.focus) for (const sel of g.focus.split(',')) { const m = sel.match(/[#.]([\w-]+)\s*$/); assert.ok(m && ALLJS.includes(m[1]) || INDEX.includes(m[1]), f.id + ': ' + sel + ' is in the app'); }
    if (f.lesson) assert.ok(H.byId(H.TUTORIALS, f.lesson), f.id + ': lesson ' + f.lesson + ' is in Help');
  }
  for (const [tab, sel] of Object.entries(F.MENUS)) { const id = sel.match(/#([\w-]+)/)[1]; assert.ok(INDEX.includes('id="' + id + '"') || APP.includes(".id = '" + id + "'"), tab + ' ⋮ (' + id + ') is in the page'); }
  assert.ok(APP.includes("'cal-more"), 'the Calendar ⋮ button (.cal-more)');
  assert.match(INDEX, /<script src="js\/oot-find\.js"><\/script>/, 'the page loads js/oot-find.js');
});

const leader = { role: 'owner', can: () => true };
const member = { role: 'member', can: (a) => ['pay.read', 'library.create', 'proposal.read', 'proposal.create', 'contacts.read'].includes(a) };
const sub = { role: 'guest', can: () => false };
const ids = (r) => r.features.map((f) => f.id);

test('FIND3 "stage" lists Gig mode, Printable setlist and On stage, plus the lessons about them; loose words work', () => {
  const r = F.search('stage', Object.assign({ help: H, guided: () => false }, member));
  for (const id of ['stage-mode', 'stage-setlist', 'on-stage', 'stage-settings']) assert.ok(ids(r).includes(id), id + ' in ' + ids(r));
  assert.equal(ids(r)[0], 'stage-mode', 'Gig mode first');
  assert.ok(r.lessons.some((l) => l.id === 'stage-setlist'), 'the Print or share a setlist lesson');
  const first = (q, ctx = member) => ids(F.search(q, ctx))[0];
  assert.equal(first('lyrics'), 'song-lyrics');
  assert.ok(ids(F.search('teleprompter', member)).includes('stage-mode'));
  assert.equal(first('click'), 'stage-settings');
  assert.equal(first('count-in'), 'stage-settings');
  assert.equal(first('metronome'), 'stage-settings');
  assert.equal(first('alerts'), 'notifications');
  assert.equal(first('notifications'), 'notifications');
  // ONLY-LEADER-SPLITS (Dec 26): a musician's "money" finds their Pay log, not Split the gig pay (leaders only).
  assert.ok(ids(F.search('money', member)).includes('pay-log'));
  assert.ok(!ids(F.search('money', member)).includes('pay'));
  assert.ok(ids(F.search('venmo', member)).includes('pay-me'));
  assert.equal(first('flyer'), 'flyer');
  assert.equal(first('poster'), 'flyer');
  assert.equal(first('invite', leader), 'invite');
  assert.equal(first('how do i print the setlist'), 'stage-setlist', 'a question: the small words are dropped');
  assert.equal(first('stage setlist'), 'stage-setlist', 'its old name (Stage setlist, renamed Printable setlist Dec 25) still finds it');
  assert.equal(first('printable setlist'), 'stage-setlist');
  assert.equal(first('Stage Modes'), 'stage-mode', 'capitals and a plural');
  // GIG-MODE (Dec 31): renamed from Stage mode; both names find it, and Gig setup likewise.
  for (const q of ['gig mode', 'stage mode', 'stage']) assert.equal(first(q), 'stage-mode', q);
  for (const q of ['gig setup', 'stage settings']) assert.equal(first(q), 'stage-settings', q);
  assert.match(F.search('next gig', member).features[0].name, /gig on Home$/, 'not Gig mode');
  for (const f of F.FEATURES) for (const k of ['name', 'where', 'what']) assert.doesNotMatch(f[k] || '', /Stage (mode|settings)|→ Stage$/, f.id + ' shows the old name');
  assert.equal(first('notif'), 'notifications', 'the start of a word');
  assert.equal(F.search('zzqx', member).total, 0, 'nonsense: nothing');
  const km = F.search('karaoke machine', member);
  assert.equal(km.total, 0, 'no feature has both words');
  assert.equal(km.closest[0].id, 'song-lyrics', 'Closest matches: the one with "karaoke"');
  assert.equal(F.search('   ', member).toks.length, 0, 'empty: no words');
});

test('FIND-MOVE moving a gig to another day leads to Edit gig, where the date is; canceling still leads to Change or cancel', () => {
  const first = (q) => ids(F.search(q, leader))[0];
  for (const q of ['move a gig', 'reschedule gig', 'postpone gig', 'change gig date', 'postpone']) assert.equal(first(q), 'move-gig', q);
  for (const q of ['cancel gig', 'change gig time']) assert.equal(first(q), 'change-gig', q);
  assert.equal(F.FEATURES.find((f) => f.id === 'move-gig').go.item, 'Edit gig');
});

test('FIND4 role-aware: a musician sees leader-only actions as Bandleader only; a sub never sees pay or contacts', () => {
  const m = F.search('publish', member);
  assert.ok(!ids(m).includes('publish'));
  assert.ok(m.leaderOnly.some((f) => f.id === 'publish'), 'Publish is named under Bandleader only');
  const l = F.search('publish', leader);
  assert.ok(ids(l).includes('publish') && !l.leaderOnly.length);
  const inv = F.search('invite', member);
  assert.ok(inv.leaderOnly.some((f) => f.id === 'invite') && !ids(inv).includes('invite'));
  // "Who can change setlists" = everyone: a musician may add a setlist.
  const ev = F.search('add setlist', { role: 'member', can: (a) => a === 'setlist.create' });
  assert.ok(ids(ev).includes('add-setlist'));
  const s = F.search('pay', sub);
  assert.ok(!ids(s).includes('pay') && !s.leaderOnly.some((f) => f.id === 'pay'), 'no pay for a sub');
  assert.ok(!F.search('publish', sub).leaderOnly.length, 'a sub isn\'t shown the band\'s leader jobs');
  assert.ok(!ids(F.search('contacts', sub)).includes('contacts'));
});

test('FIND5 the band\'s own songs, setlists, upcoming gigs and mates, grouped apart from features', () => {
  const data = {
    songs: [{ id: 1, title: 'Harbor Lights', artist: 'Mira Holt' }, { id: 2, title: 'Salt and Rain', artist: 'The Fictionals' }],
    setlists: [{ id: 's1', name: 'Dockside Set', n: 4, gig: 'Dockside Friday' }],
    events: [{ id: 'g1', type: 'gig', title: 'Dockside Friday', venue: 'The Copper Kettle', when: 'Fri, Jan 8' }, { id: 'r1', type: 'rehearsal', title: 'Rehearsal', venue: 'Kit\'s garage', when: 'Tue, Jan 5' }],
    mates: [{ id: 'u1', name: 'Rue Park', instrument: 'Bass' }]
  };
  const ctx = Object.assign({ data }, member);
  const r = F.search('harbor', ctx);
  assert.deepEqual(r.band.songs.map((s) => s.title), ['Harbor Lights']);
  assert.equal(r.features.length, 0);
  assert.deepEqual(F.search('mira', ctx).band.songs.map((s) => s.id), [1], 'by artist');
  assert.deepEqual(F.search('dockside', ctx).band.setlists.map((s) => s.id), ['s1']);
  assert.deepEqual(F.search('dockside', ctx).band.events.map((e) => e.id), ['g1']);
  assert.deepEqual(F.search('kettle', ctx).band.events.map((e) => e.id), ['g1'], 'by venue');
  assert.deepEqual(F.search('rehearsal', ctx).band.events.map((e) => e.id), ['r1']);
  assert.deepEqual(F.search('bass', ctx).band.mates.map((m) => m.name), ['Rue Park']);
  assert.ok(F.search('rue', ctx).total >= 1);
});

test('FIND6 which setlist: the next gig\'s (with songs), else the only one with songs, else none (a hint)', () => {
  const today = '2027-01-01';
  const sets = [{ id: 'a', name: 'Old', songs: [{ libId: 1 }], linkedGigId: 'past' }, { id: 'b', name: 'Next', songs: [{ libId: 2 }], linkedGigId: 'g2' }, { id: 'c', name: 'Empty', songs: [{ divider: true }], linkedGigId: 'g1' }];
  const evs = [{ id: 'past', type: 'gig', date: '2026-12-01' }, { id: 'g1', type: 'gig', date: '2027-01-03' }, { id: 'g2', type: 'gig', date: '2027-01-09' }, { id: 'g0', type: 'gig', date: '2027-01-02', canceled: true }];
  assert.equal(F.pickSetlist(sets, evs, today).setlist.id, 'b', 'the first upcoming gig whose setlist has songs');
  assert.equal(F.pickSetlist([sets[0]], [], today).setlist.id, 'a', 'the only setlist with songs');
  assert.equal(F.pickSetlist([sets[0], { id: 'd', songs: [{ libId: 3 }] }], [], today), null, 'two and no gig: ask');
  assert.equal(F.nextGig(evs, today).id, 'g1', 'the next gig, not a canceled one');
});

test('FIND-MEANS the song words the bandleader asked about each find an answer that says what the thing is', () => {
  const top = (q) => F.search(q, member).features[0] || {};
  for (const [q, id] of [['practice recording', 'practice-recording'], ['play along', 'play-along'], ['practice this song', 'play-along'], ['fix the timing', 'lyrics-timing'],
    ['match lyrics', 'lyrics-timing'], ['youtube link', 'youtube-link'], ['stage mode lyrics', 'stage-mode']]) {
    assert.equal(top(q).id, id, q);
    assert.ok(top(q).what && top(q).what.length > 20, q + ': says what it means');
  }
  assert.ok(ids(F.search('our version', member)).includes('youtube-link'));
  // The path each one gives ends with the ⋮ item's own name (js/oot-song-page.js WORDS): rename one, rename both.
  const words = read('js/oot-song-page.js');
  for (const [id, key] of [['play-along', 'play'], ['lyrics-timing', 'time']]) {
    const name = new RegExp('\\n    ' + key + ': +\\[\'([^\']+)\'').exec(words)[1];
    assert.ok(F.FEATURES.find((f) => f.id === id).where.endsWith('⋮ → ' + name), id + ' ends with ' + name);
  }
});
