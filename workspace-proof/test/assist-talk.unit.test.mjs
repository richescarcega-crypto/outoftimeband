// RIFFLEY-TALK (request 546): follow-up questions (js/oot-assist-talk.js), scored on the conversation sets written before
// the code, against the pass marks set then (tools/assist-eval/talk-cases.mjs PASS).
//
// Shortcuts a customer can't take (named, per CLAUDE.md): no phone, no screen and no AI here. The band is a fictional
// one held in a file (tools/assist-eval/talk-band.mjs); where the phone's rules can't read a line, the set's own answer
// stands in for the AI's pick, so these scores say nothing about how well a real model picks. The screens are walked in
// browser/assist-talk.browser.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { view, NEVER_SENT, NEVER_SAID } from '../../tools/assist-eval/talk-band.mjs';
import { CASES, PASS } from '../../tools/assist-eval/talk-cases.mjs';
import { UNSEEN } from '../../tools/assist-eval/talk-unseen.mjs';
import { score } from '../../tools/assist-eval/talk-run.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const T = require(path.join(ROOT, 'js/oot-assist-talk.js'));
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
/** Says each line in turn; → the last reply. */
function walk(lines, d) { let st = T.fresh(), r; for (const l of lines) { r = T.turn(st, l, d); st = r.st; } return Object.assign({ st }, r.reply); }

test('TALK1 the conversation sets meet the marks set before the code: every permission case, 95% of the 37 seen, 80% of the 10 kept back, nothing private said or sent, the AI needed in at most 15% of turns', () => {
  const seen = score(CASES), unseen = score(UNSEEN);
  assert.ok(seen.total >= 30 && unseen.total === 10);
  for (const s of [seen, unseen]) { assert.deepEqual(s.leaks, []); assert.equal(s.permOk, s.perm, s.wrong.join('\n')); assert.ok(s.perm >= 2); }
  assert.ok(seen.ok / seen.total >= PASS.seen, seen.wrong.join('\n'));
  assert.ok(unseen.ok / unseen.total >= PASS.unseen, unseen.wrong.join('\n'));
  assert.ok((seen.ai + unseen.ai) / (seen.turns + unseen.turns) <= PASS.aiTurns);
});

test('TALK2 what the AI gets: the one line, with names, venues, amounts, phone numbers, emails and reasons taken out', () => {
  const d = view('owner');
  const sent = T.aiText('does Eli Park know whereabouts Maple Hall is, sam said $450 and 555-201-3344 or sam@example.com for Tin Roof Trio because his mum is ill', d);
  assert.doesNotMatch(sent, NEVER_SENT);
  for (const x of [/Eli|Park|Sam/i, /Maple/i, /450/, /555/, /@/, /Tin Roof/i, /mum|ill\b/]) assert.doesNotMatch(sent, x, sent);
  assert.match(sent, /a bandmate/); assert.match(sent, /the venue/);
  assert.ok(T.aiText('x '.repeat(3000), d).length <= 300, 'never more than a line');
});

test('TALK3 nobody hears a pay amount, a lyric, a phone number or a reason, whatever the role and however it is asked', () => {
  const asks = ['how much is the Maple Hall gig?', 'what is the fee', 'what does Eli make', 'what are the lyrics to Valerie', 'what is Sam\'s phone number', 'why is Eli out on the 15th', 'tell me about the Maple Hall gig', 'what is Sam doing on the 30th', 'what did Maya write in chat', 'what are the notes', 'who hasn\'t answered', 'what\'s happening on the 15th', 'who\'s the contact at Maple Hall'];
  for (const who of ['owner', 'member', 'guest']) for (const a of asks) {
    const d = view(who), first = T.turn(T.fresh(), a, d), r = first.reply.ai ? T.fromAi(first.st, a, 'gigDetails', d).reply : first.reply;
    assert.doesNotMatch(JSON.stringify(r), NEVER_SAID, who + ': ' + a);
  }
  const sub = view('guest');
  assert.doesNotMatch(walk(['who hasn\'t answered about rehearsal?'], sub).text, /Sam|Maya|January rehearsal/, 'a sub never hears about proposals, even if they reach his phone');
});

test('TALK4 a record that isn\'t there is said to be missing, never guessed; someone or somewhere the band doesn\'t have isn\'t swapped for one it does', () => {
  const d = view('owner');
  assert.match(walk(['what time is load-in on the 30th?'], d).text, /^No load-in is set/);
  assert.match(walk(['is Bob free Friday?'], d).text, /don’t know anyone called Bob/);
  assert.match(walk(['when do we play the Blue Note?'], d).text, /don’t see a gig at Blue Note/);
  assert.match(walk(['when\'s our next gig?'], view('owner', 'loading')).text, /still loading/, 'records not here yet are never "none"');
  assert.match(T.fromAi(T.fresh(), 'does the band own a van', '', d).reply.text, /^I don’t know\./);
  assert.match(T.fromAi(T.fresh(), 'x', 'somethingElse', d).reply.text, /^I don’t know\./, 'an AI pick that isn\'t a known lookup answers nothing');
});

test('TALK5 the words that fill forms today still do: they are left to the forms, before and during a conversation', () => {
  const forms = ['Gig at the Blue Note Friday the 15th, load-in 6', 'Add Valerie and Superstition to our songs', 'I can\'t make the 22nd', 'A venue offered us March 3rd. Ask the band', 'Rehearse Tuesday or Wednesday next week, 7 to 10', 'pay me back $35 for cables', 'tell everyone wear black Friday', 'split the $800 evenly'];
  for (const f of forms) for (const lead of [[], ['When\'s our next gig?']]) assert.equal(walk(lead.concat(f), view('owner')).form, true, f);
});

test('TALK8 answers a wider set of questions got wrong while building (they were not in either set): the weekend after, the gig after a named one, the next song, a bare day', () => {
  const d = view('owner'), at = (lines, re) => { const r = walk(lines, d); assert.match(r.text || '', re, lines.join(' / ')); };
  at(['who\'s busy next weekend', 'and the weekend after'], /Fri Jan 22 to Sun Jan 24/);
  at(['who\'s busy next weekend', 'the one after that'], /Fri Jan 22 to Sun Jan 24/);
  at(['any gigs in March?', 'the one after that'], /Apr/);
  at(['when\'s the gig after Maple Hall'], /Sat Jan 30 at Blue Moon/);
  at(['when\'s rehearsal before the Maple Hall gig'], /Sun Jan 10/);
  at(['what\'s on the 15th'], /Maple Hall.*Busy on Fri Jan 15: Eli/);
  at(['what\'s the setlist?', 'what\'s the next song after Valerie'], /After “Valerie”: “Proud Mary”/);
  at(['what key is Valerie in at Maple Hall?', 'what about September'], /“September” is in A/);
  at(['next gig', 'who\'s busy', '30th'], /^Busy on Sat Jan 30: Sam/);
  at(['next gig', 'can Maya make it?'], /^Maya hasn’t marked anything on Fri Jan 15/);
  at(['has the Maple Hall setlist been sent?'], /published to the band/);
  at(['when\'s the last gig we have booked'], /Sat Feb 13/);
});

test('TALK6 the switch: written into staging builds, never into the live build, and off without it', async () => {
  assert.match(read('staging/build-staging.mjs'), /'window\.OOT_RIFFLEY_TALK = true;'/);
  const { transformLive } = await import('../../production/build-live.mjs');
  const live = transformLive(read('index.html'), { version: 'abc1234', assistUrl: 'https://oot-assist-live.example-test.workers.dev' }).html;
  assert.doesNotMatch(live, /OOT_RIFFLEY_TALK/);
  assert.doesNotMatch(read('production/build-live.mjs'), /OOT_RIFFLEY_TALK/);
  assert.match(read('js/oot-assist-ui.js'), /function talkOn\(\) \{ return W\.OOT_RIFFLEY_TALK === true && /);
  assert.ok(live.indexOf('src="js/oot-assist-parse.js') < live.indexOf('src="js/oot-assist-talk.js') && live.indexOf('src="js/oot-assist-talk.js') < live.indexOf('src="js/oot-assist-ui.js'), 'loaded in order');
});

test('TALK7 the conversation is never written anywhere: no storage and no database call in the talk code', () => {
  const ui = read('js/oot-assist-ui.js'), part = ui.slice(ui.indexOf('// ── RIFFLEY-TALK: the conversation, in memory only'), ui.indexOf('function cased('));
  assert.ok(part.length > 1000);
  for (const src of [read('js/oot-assist-talk.js'), part]) assert.doesNotMatch(src, /localStorage|sessionStorage|indexedDB|firebase|firestore|\bfetch\(/i);
});

test('A question goes to the AI only when every word left in it is the band\'s own', () => {
  for (const w of ['whereabouts has a bandmate got the band performing after the venue', 'whereabouts is the band performing in summer']) assert.ok(T.bandOnly(w), w);
  for (const w of ['is my chemo on the same day as the gig?', 'does my zebra thing clash with rehearsal', 'when am I meeting Dr Bell', 'is the hernia thing before the show']) assert.ok(!T.bandOnly(w), w);
});
