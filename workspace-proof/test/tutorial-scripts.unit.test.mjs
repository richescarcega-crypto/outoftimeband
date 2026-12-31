// Unit tests TUT-RECUT (the bandleader, Dec 12: "there's duplication… at the end of every video it should lead to the
// next video"). Reads every recorded lesson's narration script (docs/.../samples/tutorials/<file>/script.json) in the
// order Help plays them and checks:
//   TS1 each video ends by naming the lesson Help plays next ("Next: <title>."), and the last ones (second-band, and the
//       Assistant where it's offered) end on what the viewer can now do (request 480);
//       the overview stands alone and ends by pointing to Help & tutorials;
//   TS2 no two videos teach the same run of taps (three or more tapped labels in a row, in the same order).
// Until the recut lands, OOT_TUT_RECUT_STRICT is unset and both report what's wrong as a todo instead of failing;
// the recut sets `strict: true` below.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const H = require('../../js/oot-help.js');
import { MENU_LINE_PENDING } from '../browser/tutorial-kit.mjs';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const SAMPLES = path.join(ROOT, 'docs/audit/2026-11-29-app-audit/samples/tutorials');
const strict = process.env.OOT_TUT_RECUT_STRICT === '1';
const opts = strict ? {} : { todo: 'TUT-RECUT: the videos are being recut' };

const lessons = H.order(H.TUTORIALS, {});
const scriptOf = (l) => {
  const f = path.join(SAMPLES, l.file.replace(/^tutorials\//, ''), 'script.json');
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
};
/** A last line that talks about lessons instead of the result: "Next: …", "That's the last lesson", "Help & tutorials". */
const endsOnLessons = (said) => !said || /^Next:/.test(said) || /\blessons?\b|Help & tutorials/i.test(said);
const lastLine = (s) => (s && s.lines.length ? s.lines[s.lines.length - 1].text.trim() : '');

test('TS0 every recorded lesson has its narration script', () => {
  const missing = lessons.filter((l) => !scriptOf(l)).map((l) => l.id);
  // share-rehearsal is rendered from stills (tools/tutorials/render-share-rehearsal.py) and goes in the recut.
  assert.deepEqual(missing.filter((id) => id !== 'share-rehearsal'), []);
});

// Request 247 (Dec 15): every Next line matched Help. Request 307 (Dec 17, the approved tutorial proposal) reorders
// Help into eleven headings, so the Next lines are re-said in its Phase 3 pass (TUT-NEXT): a todo until then.
// TUT-NEXT (Dec 17): every ending re-said for the 11-topic Help order (tools/tutorials/resay-next.mjs), so it's strict again.
test('TS1 each video ends by saying which lesson comes next in Help', () => {
  const bad = [];
  lessons.forEach((l, i) => {
    const s = scriptOf(l); if (!s) return;
    const nx = lessons[i + 1], said = lastLine(s);
    // The overview stands alone (the bandleader, Dec 14): it ends on Help & tutorials, not on the next lesson.
    // It opens Help & tutorials near its end and stays in it: the list ("Here they are, sorted by task."), then (Dec 15
    // notes) Start here opened and closed again, so Help & tutorials is in its last four lines.
    // Request 277 (Dec 15): after Help & tutorials it closes on the GigLine logo with how to send feedback, so the check
    // is that the overview still opens Help & tutorials, then shows Send feedback, and never ends on a Next line.
    const texts = s.lines.map((x) => x.text).join(' ');
    const hlp = texts.indexOf('Help & tutorials'), fb = texts.lastIndexOf('Send feedback');
    if (l.id === 'overview') { if (/^Next:/.test(said) || hlp < 0 || fb < hlp) bad.push(`overview: ends "${said}" — should show Help & tutorials, then Send feedback, with no Next`); return; }
    // The last lesson ends on what the viewer can now do (Rich, Dec 27, request 480: "Fix the endings as proposed"):
    // no Next, and no talk about lessons or Help & tutorials (rule 15).
    if (!nx) { if (endsOnLessons(said)) bad.push(`${l.id}: ends "${said}" — the last lesson should end on what the viewer can now do`); return; }
    const want = 'Next: ' + nx.title + (/[?!.]$/.test(nx.title) ? '' : '.');
    if (said !== want) bad.push(`${l.id}: ends "${said}" — should end "${want}"`);
  });
  // The Assistant lesson is listed only where the Assistant is offered (its `when`), and then it's the last one in Help:
  // it ends the same way.
  const asst = H.byId(H.TUTORIALS, 'assistant'), as = asst && scriptOf(asst);
  if (as && endsOnLessons(lastLine(as))) bad.push(`assistant: ends "${lastLine(as)}" — the last lesson should end on what the viewer can now do`);
  assert.deepEqual(bad, []);
});

test('TS2 no two videos teach the same run of three taps', opts, () => {
  const runs = new Map(), bad = [];
  for (const l of lessons) {
    const s = scriptOf(l); if (!s) continue;
    const taps = s.lines.flatMap((x) => x.taps || []).map((t) => t.toLowerCase());
    const seen = new Set();
    for (let i = 0; i + 3 <= taps.length; i++) {
      const k = taps.slice(i, i + 3).join(' › ');
      if (seen.has(k)) continue; seen.add(k);
      if (runs.has(k) && runs.get(k) !== l.id) bad.push(`${l.id} repeats ${runs.get(k)}: ${k}`); else runs.set(k, l.id);
    }
  }
  assert.deepEqual(bad, []);
});

test('TS3 the close button is "the X at the top right", never "the cross" (videos and Show me)', () => {
  const vm = require('node:vm');
  const ctx = { window: {}, document: undefined, module: undefined };
  ctx.self = ctx.window; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/oot-guide.js'), 'utf8'), ctx);
  const gdir = path.join(ROOT, 'js/guides');
  if (fs.existsSync(gdir)) for (const f of fs.readdirSync(gdir).filter((x) => x.endsWith('.js'))) vm.runInContext(fs.readFileSync(path.join(gdir, f), 'utf8'), ctx);
  const G = ctx.window.OOT_GUIDE;
  const said = [];
  for (const d of fs.readdirSync(SAMPLES)) {
    const f = path.join(SAMPLES, d, 'script.json');
    if (fs.existsSync(f)) for (const l of JSON.parse(fs.readFileSync(f, 'utf8')).lines) said.push([d + ':' + l.id, l.text]);
  }
  if (G) for (const [id, g] of Object.entries(G.GUIDES)) g.steps.forEach((s, i) => { said.push([id + ':' + (i + 1), s.text]); if (s.say) said.push([id + ':' + (i + 1) + ' voice', s.say]); });
  assert.ok(G && said.some(([k]) => k.startsWith('propose-song:')), 'the Show me guides were read');
  assert.deepEqual(said.filter(([, t]) => /\bcross\b/i.test(t)).map(([k, t]) => k + ' — ' + t), []);
});

// TS3 (Dec 23, flyer review r4): a line with no speaker ("who") was skipped by the kit: no voice, no caption, while its
// rings still played in silence. Every line of every lesson in Help names who says it.
test('TS3 every line of every lesson in Help names its speaker', () => {
  const bad = [];
  for (const l of lessons) { const s = scriptOf(l); if (!s) continue; for (const x of s.lines || []) if (!x.who) bad.push(l.file + ': ' + x.id); }
  assert.deepEqual(bad, []);
});

// Chat lesson review (Dec 24): the video's script and its Show me guide said "Text the band" while Help listed the
// lesson as "Band chat and direct messages". The lesson, its script and its guide go by Help's title.
test('TS4 the chat lesson\'s script and Show me guide have its Help title', () => {
  const vm = require('node:vm');
  const ctx = { window: {}, document: undefined, module: undefined };
  ctx.self = ctx.window; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/oot-guide.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/guides/chat.js'), 'utf8'), ctx);
  const help = lessons.find((l) => l.id === 'chat');
  assert.equal(help.title, 'Band chat and direct messages');
  assert.deepEqual([scriptOf(help).title, ctx.window.OOT_GUIDE.GUIDES.chat.title], [help.title, help.title]);
});

// TS-LOGO (the bandleader, Dec 25: "the new logo is not on the overview video. make sure the old logo's been replaced
// throughout."): no earlier logo file is anywhere a video or the kit reads it from, and every lesson whose footage shows
// the GigLine logo was filmed with today's logo pack (the kit stamps it into tutorials/<id>.json).
// Strict since Dec 25: every lesson in LOGO_LESSONS is re-filmed with today's logo pack (LESSONS-STATUS.md).
const logoOpts = {};
test('TS-LOGO every video uses the current logo', logoOpts, async () => {
  const L = await import('../browser/tutorial-logo.mjs');
  const bad = [];
  for (const f of L.BRAND_FILES) if (L.OLD_LOGO_SHA1.includes(L.sha1(fs.readFileSync(path.join(ROOT, f))))) bad.push(f + ' is an old logo');
  const walk = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : []);
  const dirs = ['brand', 'tools/tutorials', 'workspace-proof/browser/fixtures', 'docs/audit/2026-11-29-app-audit/samples/tutorials/overview/art', 'icon-192.png'];
  for (const f of dirs.flatMap((d) => (d.endsWith('.png') ? [path.join(ROOT, d)] : walk(path.join(ROOT, d)))).filter((f) => /\.(png|jpe?g|webp|svg)$/i.test(f))) {
    if (L.OLD_LOGO_SHA1.includes(L.sha1(fs.readFileSync(f)))) bad.push(path.relative(ROOT, f) + ' is an old logo file');
  }
  // The kit's own logo pictures come from brand/ (the files the app uses), never a copy.
  for (const f of walk(path.join(ROOT, 'workspace-proof/browser')).filter((f) => /tutorial-.*\.mjs$/.test(f) && !f.endsWith('tutorial-logo.mjs'))) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/["'(]([^"'()]*GigLine[^"'()]*\.(?:png|jpe?g|svg|webp))/gi)) if (!m[1].startsWith('brand/')) bad.push(path.basename(f) + ' reads ' + m[1]);
  }
  const stamp = L.brandStamp(ROOT);
  for (const id of L.LOGO_LESSONS) {
    const j = path.join(ROOT, 'tutorials', id + '.json');
    const s = fs.existsSync(j) ? JSON.parse(fs.readFileSync(j, 'utf8')) : null;
    if (!s || s.logo !== stamp) bad.push(`${id}: filmed with logo pack ${s && s.logo} (today's is ${stamp}): re-film it`);
  }
  assert.deepEqual(bad, []);
});

// TS-PHOTO (Dec 25 audit: 20 lessons showed Harbor Street's pre-Dec 24 concert photo on Home, so the band's Home changed
// from one lesson to the next): no earlier band photo is where the kit reads it, and every lesson filmed on the lesson
// band shows today's photos. The kit stamps them into tutorials/<id>.json (`photo`). A take with no photo stamp but
// today's logo stamp was filmed after the logo pack of Dec 25, which came after the photos changed (Dec 24), so it counts.
// The audit's lessons (OLD_PHOTO_LESSONS) were all re-filmed by Dec 25, so TS-PHOTO-REFILM is strict; any other lesson fails at once.
test('TS-PHOTO every video shows the lesson band\'s current photo', async () => {
  const L = await import('../browser/tutorial-logo.mjs');
  const bad = [], todo = [];
  for (const f of L.PHOTO_FILES) if (L.OLD_PHOTO_SHA1.includes(L.sha1(fs.readFileSync(path.join(ROOT, f))))) bad.push(f + ' is an old band photo');
  const art = path.join(ROOT, 'docs/audit/2026-11-29-app-audit/samples/tutorials/overview/art');
  for (const f of fs.readdirSync(art).filter((f) => /\.(png|jpe?g|webp)$/i.test(f))) if (L.OLD_PHOTO_SHA1.includes(L.sha1(fs.readFileSync(path.join(art, f))))) bad.push(f + ' is an old band photo');
  const photo = L.photoStamp(ROOT), logo = L.brandStamp(ROOT);
  for (const l of lessons.filter((x) => x.file)) {
    const j = path.join(ROOT, 'tutorials', l.id + '.json');
    const s = fs.existsSync(j) ? JSON.parse(fs.readFileSync(j, 'utf8')) : null;
    const current = s && (s.photo ? s.photo === photo : s.logo === logo);
    if (s && s.photo && s.photo !== photo) bad.push(`${l.id}: filmed with band photos ${s.photo} (today's are ${photo}): re-film it`);
    else if (!current && L.OLD_PHOTO_LESSONS.includes(l.id)) todo.push(l.id);
  }
  assert.deepEqual(bad, []);
  photoTodo.push(...todo);
});
const photoTodo = [];
test('TS-PHOTO-REFILM the audit\'s lessons with the old band photo are re-filmed', {}, () => {   // strict since Dec 25: the audit's lessons are re-filmed
  assert.deepEqual(photoTodo, [], 'lessons still showing the old band photo');
});

// TS-QUIET (HARD RULE 14, the bandleader's decision on the overview, Dec 25: "you and your design team review the long
// pause parts and determine what is best"): no lesson, the overview included, goes more than 3.5 s without a word, a
// requested hold included (the settle after a line counts toward it), and the closing hold after the last line is at
// most 3.5 s. Measured on the captions (each cue is the voice), from tutorials/<id>.vtt and the cut's length.
const QUIET_PENDING = [];   // empty since the Dec 25 re-films (announcement, change-role, propose-song); new lessons meet the rule as filmed
test('TS-QUIET no lesson is quiet for more than 3.5 s', () => {
  const ts = (t) => { const p = t.split(':').map(Number); while (p.length < 3) p.unshift(0); return p[0] * 3600 + p[1] * 60 + p[2]; };
  const bad = [], todo = [];
  for (const l of lessons) {
    const f = path.join(ROOT, l.file + '.vtt'); if (!fs.existsSync(f)) continue;
    const cues = [...fs.readFileSync(f, 'utf8').matchAll(/([\d:.]+) --> ([\d:.]+)/g)].map((m) => [ts(m[1]), ts(m[2])]);
    const j = path.join(ROOT, l.file + '.json'), secs = fs.existsSync(j) ? JSON.parse(fs.readFileSync(j, 'utf8')).seconds : null;
    const gaps = cues.slice(1).map((c, i) => ({ at: cues[i][1], len: c[0] - cues[i][1] }));
    if (secs) gaps.push({ at: cues[cues.length - 1][1], len: secs - cues[cues.length - 1][1] });
    const over = gaps.filter((g) => g.len > 3.5).map((g) => `${g.len.toFixed(1)} s at ${g.at.toFixed(1)}`);
    if (over.length) (QUIET_PENDING.includes(l.id) ? todo : bad).push(`${l.id}: ${over.join(', ')}`);
  }
  if (todo.length) console.log('# TS-QUIET pending re-film:', todo.join(' | '));
  assert.deepEqual(bad, []);
});

// TS-QUIET-AUDIO (request 480, Dec 27: TS-QUIET read the caption times and passed 4.1 s of real silence in gig-offer):
// the same 3.5 s limit, measured in each video's own sound (ffmpeg silencedetect at -40 dB, the level the kit's silence
// check uses), the closing hold included. Needs ffmpeg (CI installs it); without it the test fails rather than pass
// unmeasured.
// Videos measured over the limit and already queued for a re-film in request 480, each at the exact rev measured.
// The list only shrinks: a lesson leaves it when its new take passes; nothing is added without a re-film queued.
const AUDIO_PENDING = { 'overview': '5edb8405', 'build-setlist': 'eaf0c78d', 'second-band': 'fad5d126',
  // Measured Dec 28 on the films in the app; each has a new cut waiting for its two fresh reviews.
 };
test('TS-QUIET-AUDIO no lesson\'s sound is silent for more than 3.5 s', () => {
  const ff = spawnSync('ffmpeg', ['-version']);
  assert.equal(ff.status, 0, 'ffmpeg is needed to measure the videos\' sound');
  const bad = [], pending = [];
  for (const l of lessons.concat([H.byId(H.TUTORIALS, 'assistant')]).filter((x, i, a) => x && x.file && a.findIndex((y) => y && y.id === x.id) === i)) {
    const f = path.join(ROOT, l.file + '.mp4'); if (!fs.existsSync(f)) continue;
    const r = spawnSync('ffmpeg', ['-v', 'info', '-i', f, '-af', 'silencedetect=noise=-40dB:d=3.5', '-vn', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 64 << 20 });
    const quiet = [...(r.stderr || '').matchAll(/silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g)].map((m) => `${Number(m[2]).toFixed(1)} s ending at ${Number(m[1]).toFixed(1)}`);
    if (!quiet.length) continue;
    const line = `${l.id}: ${quiet.join(', ')}`;
    // A known failure waiting for its re-film counts only at the exact rev it was found in (a new take is measured).
    if (AUDIO_PENDING[l.id] === l.rev) pending.push(line); else bad.push(line);
  }
  if (pending.length) console.log('# TS-QUIET-AUDIO pending re-film (request 480):', pending.join(' | '));
  assert.deepEqual(bad, [], 'silence over 3.5 s in the videos\' own sound');
});

// TS-LABELS (request 480, LABEL-DRIFT): a video stamps the app's fixed words it showed (tutorials/<id>.json `labels`,
// read on screen at every line while filming). When the app renames one ("Switch" became "Bands"), the stamped word is
// no longer in the app and the lesson fails here until it is re-filmed. Videos filmed before the stamp existed are
// listed, not failed: they are covered from their next take.
// Stage mode became Gig mode while lessons are on hold (GIG-MODE-LESSONS in CHECKLIST.md): these two films still show the
// button's old word. Allowed for exactly this word in exactly this take; the re-filmed lesson leaves the list.
const LABELS_PENDING = { 'publish-setlist': { rev: 'c19b4db0', labels: ['Stage'] }, 'republish-setlist': { rev: 'c8079cec', labels: ['Stage'] } };
test('TS-LABELS every app label a video shows is still the app\'s', async () => {
  const { isAppLabel } = await import('../browser/tutorial-labels.mjs');
  const bad = [], unstamped = [];
  for (const l of lessons.concat([H.byId(H.TUTORIALS, 'assistant')]).filter((x, i, a) => x && x.file && a.findIndex((y) => y && y.id === x.id) === i)) {
    const j = path.join(ROOT, l.file + '.json'); if (!fs.existsSync(j)) continue;
    const s = JSON.parse(fs.readFileSync(j, 'utf8'));
    if (!Array.isArray(s.labels)) { unstamped.push(l.id); continue; }
    const old = LABELS_PENDING[l.id], wait = old && old.rev === l.rev ? old.labels : [];
    const gone = s.labels.filter((t) => !isAppLabel(t) && !wait.includes(t));
    if (gone.length) bad.push(`${l.id}: ${gone.map((t) => JSON.stringify(t)).join(', ')} no longer in the app: re-film`);
  }
  if (unstamped.length) console.log('# TS-LABELS not covered yet (filmed before the label stamp):', unstamped.join(' '));
  assert.deepEqual(bad, []);
});

// TS-NOMETA (HARD RULE 15: no talk about the walkthrough or the app's lessons; every line teaches a step or a result. the bandleader, Dec 27, on the Show me opening card "It moves on by itself. Tap Pause any
// time.": "some of the worst use of the English language I've ever seen… just play the thing"): no Show me card and no
// lesson line talks about the walkthrough itself (that it moves on, that you can pause it). Every opening card is
// checked as the member sees it (stepsFor), tours and hands-on ones alike.
test('TS-NOMETA no Show me card or lesson line talks about the walkthrough itself', () => {
  const vm = require('node:vm');
  const ctx = { window: {}, document: undefined, module: undefined };
  ctx.self = ctx.window; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/oot-guide.js'), 'utf8'), ctx);
  const gdir = path.join(ROOT, 'js/guides');
  for (const f of fs.readdirSync(gdir).filter((x) => x.endsWith('.js'))) vm.runInContext(fs.readFileSync(path.join(gdir, f), 'utf8'), ctx);
  const G = ctx.window.OOT_GUIDE, said = [];
  for (const id of Object.keys(G.GUIDES)) for (const s of G.stepsFor(id, true)) { said.push([id + ':' + (s.pre || s._n), s.text]); if (s.say) said.push([id + ':' + s._n + ' voice', s.say]); }
  for (const d of fs.readdirSync(SAMPLES)) {
    const f = path.join(SAMPLES, d, 'script.json');
    if (fs.existsSync(f)) for (const l of JSON.parse(fs.readFileSync(f, 'utf8')).lines) said.push([d + ':' + l.id, l.text]);
  }
  assert.ok(said.some(([k]) => k === 'quick-start:intro'), 'the tour\'s opening card was read');
  const META = /\bmoves on by itself\b|\btap pause\b|\bpause any time\b|\bthis one[’']s hands-on\b|\bexplore the other options\b/i;
  // The retired menu line stays only in the lessons still to be re-filmed (MENU_LINE_PENDING, request 477).
  const pending = (k) => MENU_LINE_PENDING.has(k.split(':')[0]);
  assert.deepEqual(said.filter(([k, t]) => META.test(t) && !(pending(k) && /explore the other options/i.test(t))).map(([k, t]) => k + ' — ' + t), []);
});

// TS-NAME2 (HARD RULE 20, the bandleader, Dec 28): "Say it the way a person would. Don't repeat a name in one sentence to
// avoid a pronoun ('Rosa will see Rosa's own pay')." A cast name said twice in one line fails. Lines filmed before
// Dec 28 are listed here by lesson:line until each is reworded (without a pronoun where possible) and re-filmed; a
// listed line that's reworded drops off. Kept on purpose: roles:oops names two different people (Lee Chen, Lee Park).
const CAST = ['Pat', 'Sam', 'Eli', 'Jo', 'Dana', 'Rosa', 'Lee', 'Maya', 'Ed', 'Marco', 'Tess'];
const NAME2_KEEP = new Set(['roles:oops']);
const NAME2_PENDING = new Map([
  ["sub-gig:open", "On Rosa's phone, Rosa has opened the link and made an account."],
  ["sub-gig:pay", "Rosa doesn't see Pay. To add Rosa's fee, watch Split the gig pay."],
  ["chat:dmname", "To message Pat alone, Sam taps Pat Rivera."],
  ["chat:replyopen", "Sam's chat has a red 1: a new message from Sam."],
  ["chat:replyopen2", "To read Sam's message, tap Sam Okafor."],
  ["create-band:list", "Underneath, Dana's invitation shows Pending until Dana joins."],
  ["flyer:sam1", "Now on Sam's phone. To see the flyer, Sam taps Chat."],
  ["join-band:open", "Pat texted Ed an invitation link. On Ed's phone, Ed taps it."],
  ["join-band:invite", "Ed is new, so Ed taps Create an account and join."],
  ["overview:sam3", "Sam's free that night, so Sam taps In."],
  ["overview:sam7", "Sam can make it, so Sam taps Yes."],
  ["overview:mates3", "Tap Sam Okafor to open Sam's profile."],
  ["pay-me:pat", "On Pat's phone, in Pay, Pat taps 4 bandmates to pay."],
  ["pay-me:patsam", "To pay Sam, Pat taps Sam Okafor."],
  ["pay:ed", "Eli didn't play this gig, so clear Eli's check mark."],
  ["pay:plus", "Sam brought the PA and gear, so Sam gets more. Tap plus."],
  ["propose-rehearsal:vote", "Everyone is asked to vote. On Sam's phone, Sam taps Choose dates."],
  ["propose-rehearsal:cant2", "Sam isn't free Monday, so Sam taps Can't."],
  ["propose-song:see", "On Pat's phone, a banner on Home asks for a vote. Pat taps the banner."],
  ["roles:dots", "Let's make Ed an admin. Tap the three dots next to Ed's name."],
  ["roles:removedots", "To remove Jo, tap the three dots next to Jo's name."],
  ["second-band:mayalink", "Maya is new to the app. Make and text Maya's link the same way."],
  ["second-band:jophone", "On Pat's phone, Pat opens the link."],
  ["second-band:maya", "On Maya's phone, Maya opens the link and sees the invitation."],
  ["second-band:mayasteps", "Maya is new, so Maya creates an account here, then joins."],
  ["second-band:padmin3", "For Pat, pick Admin, so Pat can help run the trio."],
  ["settle-up:name", "To settle up with your bandmate Sam, tap Sam's name."],
  ["share-setlist:gotit", "On your bandmate Sam's phone, Sam taps Home."],
  ["share-setlist:gotit4", "Sam taps Got it, so you know Sam has it."],
  ["share-setlist:rev2", "On Sam's phone, Sam taps Home."],
  ["start-your-band:bands", "Here's Pat's phone. Pat's already in one band, and wants to start another. Up at the top, tap Bands."],
  ["start-your-band:account", "Sam's new to the app, so Sam taps Create an account and join."],
]);
test('TS-NAME2 no lesson line says the same name twice (HARD RULE 20)', () => {
  const bad = [];
  for (const dir of fs.readdirSync(SAMPLES)) {
    const f = path.join(SAMPLES, dir, 'script.json');
    if (!fs.existsSync(f)) continue;
    for (const l of JSON.parse(fs.readFileSync(f, 'utf8')).lines || []) {
      const key = `${dir}:${l.id}`;
      if (NAME2_KEEP.has(key)) continue;
      const twice = CAST.filter((n) => (String(l.text).match(new RegExp(`\\b${n}\\b`, 'g')) || []).length >= 2);
      if (!twice.length) continue;
      if (NAME2_PENDING.get(key) === l.text) continue;   // filmed before the rule, listed until re-filmed
      bad.push(`${key} says ${twice.join(', ')} twice: "${l.text}"`);
    }
  }
  assert.deepEqual(bad, [], 'HARD RULE 20: say it the way a person would; reword without repeating the name');
});

// TS-WORDING (Dec 29): the bandleader's wording rules (checkWording in tutorial-richrules.mjs) were checked only when a
// lesson's recorder ran, so a script could reach a take with a line the recorder then refused. Every script is checked
// here. Lines of films already live that fail are listed by lesson:line with their exact text until each is reworded
// and re-filmed; a listed line that's reworded drops off (the rule itself isn't weakened).
const WORDING_PENDING = new Map([
  ['gig-flyer:open', 'Got a gig? Make a flyer. On Calendar, tap the gig\'s date.'],   // live as tutorials/flyer
  ['overview-tour:cal', 'Calendar has every gig and rehearsal, and who can make it.'],   // live as tutorials/overview
]);
test('TS-WORDING every lesson script follows the bandleader\'s wording rules (checkWording)', async () => {
  const { checkWording } = await import('../browser/tutorial-richrules.mjs');
  const bad = [];
  for (const dir of fs.readdirSync(SAMPLES).sort()) {
    const f = path.join(SAMPLES, dir, 'script.json');
    if (!fs.existsSync(f)) continue;
    const lines = JSON.parse(fs.readFileSync(f, 'utf8')).lines.filter((l) => WORDING_PENDING.get(`${dir}:${l.id}`) !== l.text);
    try { checkWording(lines); } catch (e) { bad.push(`${dir}: ${JSON.stringify(e.actual)}`); }
  }
  assert.deepEqual(bad, [], 'reword the line (or, for a film already live, list it in WORDING_PENDING until it is re-filmed)');
});
test('TS-WORDING-PENDING each waiting line is still in its script as listed', () => {
  for (const [key, text] of WORDING_PENDING) {
    const [dir, id] = key.split(':');
    const l = JSON.parse(fs.readFileSync(path.join(SAMPLES, dir, 'script.json'), 'utf8')).lines.find((x) => x.id === id);
    assert.ok(l && l.text === text, `${key} was reworded: take it off WORDING_PENDING`);
  }
});
