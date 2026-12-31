// FEAT-U unit test: the special features (js/oot-features.js), one list drawn on the Welcome page and in Help.
// No shortcuts: the modules the app loads, in the page's order, in a window without a document.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const plain = (x) => JSON.parse(JSON.stringify(x));   // out of the vm's realm
function load(assistant, film) {
  const win = { localStorage: { getItem: () => null, setItem() {} }, addEventListener() {} };
  const ctx = { window: win, self: win }; vm.createContext(ctx);
  for (const f of ['oot-brand', 'oot-band-access', 'oot-features', 'oot-help']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8').replace(/^/, 'var OOT_BRAND=window.OOT_BRAND;'), ctx);
  win.OOT_ASSIST_UI = { offered: () => assistant };
  if (film) Object.assign(win.OOT_HELP.byId(win.OOT_HELP.TUTORIALS, film), { file: 'tutorials/' + film, len: '2:20', rev: 'x' });
  return { F: win.OOT_FEATURES, H: win.OOT_HELP, T: win.OOT_HELP.TUTORIALS };
}
const NINE = ['Gig mode, with lyrics that scroll', 'Riffley fills in the form', 'See who’s in before you book', 'Gig changes, and who’s seen them', 'Song details fill themselves in',
  'One setlist on every phone', 'Gig pay, split and tracked', 'All your bands on one calendar', 'A gig flyer in a few taps'];

test('FEAT-U1 nine features in the bandleader\'s order; the same nine for every role (request 596); the assistant only where this build has it', () => {
  const { F } = load(true);
  for (const r of ['owner', 'admin', 'member', 'guest']) assert.deepEqual(plain(F.forRole(r).map((f) => f.title)), NINE, r);
  const sub = Object.fromEntries(F.forRole('guest').map((f) => [f.id, f.text]));   // a sub's words say who does the job
  assert.match(sub.whosin, /Subs aren’t asked to vote: a leader brings you in/); assert.match(sub.songs, /Band members do this, not subs\./); assert.match(sub.pay, /you see your own pay, not the band’s/); assert.match(sub.riffley, /As a sub, ask it/);
  assert.deepEqual(plain(load(false).F.forRole('owner').map((f) => f.title)), NINE.filter((t) => !/Riffley/.test(t)));
  assert.equal(F.TITLE, 'GigLine Special Features');
  assert.match(F.forRole('owner')[1].text, /Pier Street Hall/); assert.match(F.forRole('member')[1].text, /can’t make February 12 to 15/);
  for (const r of ['owner', 'member', 'guest']) for (const f of F.forRole(r)) {
    assert.ok(f.text.length > 80 && f.text.length < 330, f.id + ' says enough, briefly');
    assert.doesNotMatch(f.text, /[!—]|busy days|only their own pay|without (a )?signal|undefined/, f.id + ': ' + f.text);
  }
});

test('FEAT-U2 a play mark and a length only from a real film; a new film appears by itself; every role gets the same films', () => {
  const { F, T } = load(true), rec = T.topics.flatMap((t) => plain(t.lessons));
  const films = Object.fromEntries(F.forRole('owner').map((f) => [f.id, f.lesson && f.lesson.id]));
  assert.deepEqual(films, { gigmode: null, riffley: 'assistant', whosin: 'gig-offer', seen: 'change-gig', songs: 'import-songs', setlist: 'publish-setlist', pay: 'pay', bands: null, flyer: 'flyer' });
  const html = F.html('owner', 'wg');
  for (const f of F.forRole('owner')) if (f.lesson) assert.ok(html.includes('See how · ' + rec.find((l) => l.id === f.lesson.id).len), f.id + ' states its own film\'s length');
  assert.equal(html.split('data-l=').length - 1, 7);
  assert.deepEqual(plain(F.forRole('guest').map((f) => f.lesson && f.lesson.id)), Object.values(films), 'a sub: the same films');
  const later = load(true, 'stage-mode').F;
  assert.equal(later.forRole('owner')[0].lesson.id, 'stage-mode', 'Gig mode\'s film shows the day it is in');
  assert.equal(later.forRole('guest')[0].lesson.id, 'stage-mode', 'and to a sub');
});

test('FEAT-U3 Help lists each lesson once: a lesson only about a feature lives there; nothing is lost; Next is unchanged', () => {
  for (const [assistant, film] of [[true], [false], [true, 'stage-mode'], [true, 'lyrics-timing']]) {
    const { F, H, T } = load(assistant, film);
    for (const role of ['owner', 'member', 'guest']) {
      const env = { role }, all = H.groups(T, env).flatMap((g) => g.lessons.map((l) => l.id)), listed = H.listed(T, env).flatMap((g) => g.lessons.map((l) => l.id)), home = Object.keys(F.homed(role));
      const html = F.html(role, 'hf');
      for (const id of new Set(all)) assert.ok(listed.includes(id) !== home.includes(id), role + ' ' + id + ' is in one place');
      for (const id of home) assert.ok(html.includes('data-l="' + id + '"'), role + ': ' + id + ' plays from its feature');
      assert.ok(H.listed(T, env).every((g) => g.lessons.length), 'no empty heading');
    }
    if (assistant && !film) { assert.deepEqual(Object.keys(F.homed('owner')).sort(), ['assistant', 'flyer']); assert.equal(H.nextOf(T, 'sub-gig', { role: 'owner' }).id, 'flyer', 'a film\'s last line stays true'); }
  }
});

test('FEAT-U4 every picture ships, at the size the page is told, and small', () => {
  const { F } = load(true), names = new Set();
  for (const r of ['owner', 'member']) for (const f of F.forRole(r)) if (f.pic) for (const k of ['dark', 'light']) if (f.pic[k]) {
    const b = fs.readFileSync(path.join(ROOT, 'brand/features', f.pic[k] + '.webp')); names.add(f.pic[k] + '.webp');
    assert.ok(b.length < 60 * 1024, f.pic[k] + ' is under 60 KB'); assert.ok(f.pic.alt.length > 20);
    assert.equal(b.toString('latin1', 12, 16), 'VP8 '); assert.deepEqual([b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff], [f.pic.w, f.pic.h], f.pic[k]);
  }
  assert.deepEqual(fs.readdirSync(path.join(ROOT, 'brand/features')).sort(), [...names].sort(), 'no picture left unused');
});
