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
  const forms = ['Gig at the Blue Note Friday the 15th, load-in 6', 'Gig at Elks Lodge Friday, 8 to 11', 'I\'m away next weekend', 'Add Valerie to our songs', 'Gig at Elks Lodge, 8 to 11', 'Ask the band to rehearse at 7', 'I can\'t play that day', 'Dentist, 2 to 3', 'Add Valerie and Superstition to our songs', 'I can\'t make the 22nd', 'A venue offered us March 3rd. Ask the band', 'Rehearse Tuesday or Wednesday next week, 7 to 10', 'pay me back $35 for cables', 'tell everyone wear black Friday', 'split the $800 evenly'];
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
  at(['when\'s the last gig we have booked'], /Sat May 8/);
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

/** The test band with a matinee added on the day of the evening gig, past gigs, a gig next year, and past busy days. */
function fuller() {
  const d = view('owner');
  d.events.unshift({ id: 'm9', type: 'gig', date: '2028-01-08', title: 'Far' }, { id: 'm1', type: 'gig', date: '2027-01-04', title: 'New Year Bash' }, { id: 'm2', type: 'gig', date: '2026-12-12', title: 'Toy Drive' }, { id: 'm3', type: 'gig', date: '2027-03-06', title: 'Fling' });
  d.events.push({ id: 'm5', type: 'gig', date: '2027-01-15', title: 'Maple matinee' });
  Object.assign(d.details, { m5: { venue: 'Maple Hall', settime: '2:00 PM', endtime: '4:00 PM' }, m1: { venue: 'Dockside', settime: '9:00 PM' }, m2: { venue: 'Elm Church', settime: '6:00 PM' }, m3: { venue: 'Copper Barn', settime: '8:00 PM' }, m9: { venue: 'Farview', settime: '8:00 PM' } });
  d.busy.push({ date: '2026-12-28', memberId: 'u3' }, { date: '2027-01-05', memberId: 'u2' });
  d.sets.push({ id: 's9', name: 'Toy set', linkedGigId: 'm2', state: 'sent', songs: [{ t: 'Jingle', d: '2:00', k: 'C' }] });
  return d;
}
function chat(...lines) { const d = fuller(); let st = T.fresh(), r; for (const w of lines) { r = T.turn(st, w, d); st = r.st; } return r.reply; }

test('Two gigs on one day: the earlier one is next, and "the one after that" goes gig by gig', () => {
  assert.equal(chat('When\'s our next gig?').open.to, 'gig:m5');
  assert.equal(chat('When\'s our next gig?', 'and the one after that?').open.to, 'gig:g1');
  assert.equal(chat('When\'s our next gig?', 'and the one after that?', 'and the one after that?').open.to, 'gig:g2');
  assert.equal(chat('When\'s our next gig?', 'and the one after that?', 'and the one after that?', 'and the one before that?').open.to, 'gig:g1');
  assert.equal(chat('what time is the second gig on the 15th?').open.to, 'gig:g1');
  assert.deepEqual(chat('what\'s the setlist on Jan 15?').options.map((o) => o.label), ['Fri Jan 15, 2:00 PM · Maple Hall', 'Fri Jan 15, 9:00 PM · Maple Hall']);
});

test('Years, "after", "before", yesterday and the past are answered for the days that were meant', () => {
  for (const [w, has, not] of [
    ['any gigs this year?', /8 gigs in the rest of 2027/, /2028/], ['any gigs next year?', /1 gig in 2028: Sat Jan 8, 2028/, /Maple/], ['any gigs after January 5?', /gigs after Tue Jan 5: Fri Jan 15/], ['any gigs after January 15?', /Sat Jan 30/, /Maple Hall/],
    ['any gigs before the 15th?', /^No gigs before Fri Jan 15/], ['what gigs do we have before February?', /3 gigs before Feb 2027/, /Elks/], ['who was busy yesterday?', /Tue Jan 5: Sam/], ['did we have a gig yesterday?', /no gig on Tue Jan 5/],
    ['what was the setlist on the 12th?', /Sat Dec 12 setlist is “Toy set”/], ['who was busy on the 28th?', /Mon Dec 28: Eli/], ['where did we play last Monday?', /Mon Jan 4: Dockside/], ['how many gigs did we play last month?', /2 gigs last month/], ['when did we last play Maple Hall?', /don’t see a past gig at Maple Hall/],
    ['what was the load in on Jan 30 again?', /No load-in is set for the Sat Jan 30/], ['any gigs between January 10 and February 1?', /3 gigs from Sun Jan 10 to Mon Feb 1/], ['what gigs are on a Saturday?', /7 gigs on a Saturday/, /Fri Jan/], ['first gig in February?', /First gig in Feb: Sat Feb 13/], ['last gig in January?', /Last gig in Jan: Sat Jan 30/]
  ]) { const t = chat(w).text; assert.match(t, has, w); if (not) assert.doesNotMatch(t, not, w); }
});

test('"The next gig everyone is free for" never names a day someone is busy, and says what it passed over', () => {
  for (const [w, id] of [['next gig everyone is free for', 'm3'], ['when\'s the next gig that Eli is free for?', 'g2'], ['next gig nobody is busy', 'm3'], ['next gig I\'m free for', 'm5'], ['next gig Eli and Sam are both free for', 'm3']]) assert.equal(chat(w).open.to, 'gig:' + id, w);
  assert.match(chat('next gig everyone is free for').text, /Not counted: Fri Jan 15 \(Eli busy\).*Sam 1:00 PM–4:00 PM busy/);
  assert.match(chat('which gigs is Eli busy for?').text, /^3 gigs with Eli marked busy/);
  assert.match(chat('is everyone free for the next gig?').text, /Busy on Fri Jan 15: Eli/);
});

test('A question with something in it that can\'t be worked out gets "I can\'t", never the answer to another question', () => {
  for (const w of ['which gigs have no setlist?', 'any gigs except Maple Hall?', 'what\'s our biggest gig?', 'any gigs starting before 8?', 'how many times have we played Maple Hall?', 'any gigs over Easter?', 'next gig everyone except Eli is free for', 'do we rehearse the day before the gig?', 'which gigs is nobody free for?']) assert.match(chat(w).text || '', /won’t guess/, w);
});

test('The first blind set\'s misses, by kind: an open day, a day looked back on, a stretch, two things asked at once', () => {
  for (const [w, has, not] of [
    ['which saturdays are open in january', /Sat Jan 9, Sat Jan 16 and Sat Jan 23.*Not open: Sat Jan 30/, /Feb/], ['next free Saturday', /^Next open Saturday .*Sat Jan 9/], ['are any Fridays free in February?', /Fri Feb 5, Fri Feb 19 and Fri Feb 26|Fri Feb 5/, /open.*Fri Feb 12.*Not/],
    ['how many gigs did we play last year', /2 gigs in 2026/], ['did we have anything yesterday', /Tue Jan 5/], ['what have we got after January 15', /Jan 27.*Jan 30/], ['when is Eli busy in february', /Feb 12, Sat Feb 13 and Sun Feb 14/, /Jan/],
    ['is it gonna rain on the 15th cause we gotta load in outside', /^I don’t know the weather\./], ['when\'s the next rehearsal and where is it', /7:00 PM.*garage/], ['do we ever have a gig and a rehearsal on the same day coming up', /Sat May 8.*Tide Hall/],
    ['ok so after this Sunday\'s practice when do we rehearse again', /Wed Jan 27/], ['remind me what the fee is on the 15th', /don’t read out pay/], ['number for the guy at maple hall', /gig’s own screen/], ['are we free Saturday Feb 13?', /Elks.*Eli/]
  ]) { const t = chat(w).text || ''; assert.match(t, has, w); if (not) assert.doesNotMatch(t, not, w); }
});

test('A day with two events in the band file: each is told apart by its time', () => {
  const ask = (...w) => walk(w, view('member'));
  assert.equal(ask('what time\'s the second gig on April 17').open.to, 'gig:g5'); assert.equal(ask('what\'s the afternoon gig on April 17').open.to, 'gig:g6'); assert.equal(ask('any gigs in the evening on April 17').open.to, 'gig:g5');
  assert.equal(ask('when\'s the Garden party?').open.to, 'gig:g6'); assert.equal(ask('when\'s the Garden party?', 'and the one after that?').open.to, 'gig:g5'); assert.equal(ask('do we rehearse before the Tide Hall gig?').open.to, 'rehearsal:r3');
  assert.match(ask('what time do we need to be at Tide Hall on May 8?').text, /No load-in is set/); assert.match(ask('how long between the gigs on April 17').text, /won’t guess/);
  assert.equal(ask('what time is load in on April 17?').options.length, 2);
});

test('Every word has to be accounted for: one word more, wherever it stands, and the answer isn\'t given', () => {
  const asked = ['When\'s our next gig?', 'who\'s busy on January 15', 'what time is load-in at Maple Hall', 'how many gigs in January?', 'any gigs after January 15?', 'where\'s the next rehearsal', 'what key is Valerie in at Maple Hall', 'is the Rusty Anchor gig still on', 'which Saturdays are open in January', 'what are the songs at Maple Hall', 'next gig everyone is free for', 'has the Maple Hall setlist been sent', 'what\'s happening this weekend', 'who hasn\'t answered about rehearsal'];
  let checked = 0;
  for (const w of asked) {
    const plain = walk([w], view('owner')); assert.ok(plain.text && !plain.unsure && !plain.off, w + ' is answered: ' + plain.text);
    const ws = w.split(' ');
    for (let i = 0; i <= ws.length; i++) for (const extra of ['cheapest', 'zorble', 'except']) {
      const said = ws.slice(0, i).concat(extra, ws.slice(i)).join(' '), a = walk([said], view('owner')); checked++;
      assert.ok(a.form || a.off || a.unsure || a.options || /^I don’t (?:know anyone|see a gig at) |I left out “/.test(a.text) || i === ws.length && extra === 'zorble' && a.text === plain.text + ' I skipped “zorble”, which I didn’t follow.', said + ' → ' + a.text);
    }
  }
  assert.ok(checked > 250);
});

test('What it couldn\'t read is said, and what it offers instead can all be answered, for the person\'s role', () => {
  for (const who of ['owner', 'admin', 'member', 'guest']) for (const w of ['what\'s our cheapest gig', 'what is the cheapest load-in at Maple Hall']) {
    const d = view(who), a = walk([w], d); assert.ok(a.unsure && a.options.length >= 3 && a.options.length <= 4, who + ' ' + w);
    for (const o of a.options) { const b = walk([o.label], d); assert.ok(b.text && !b.unsure && !b.off && !b.form && !b.options, who + ': ' + o.label + ' → ' + b.text); }
  }
  // Two questions in one: the part it can answer, and the part it left out in the person's own words.
  const two = walk(['what time do we go on at Blue Moon and will the drive be okay?'], view('member')).text;
  assert.match(two, /8:00 PM/); assert.match(two, /left out “will the drive be okay”/);
  // A part that may change the meaning (a day, a "not"): none of it is answered.
  assert.ok(walk(['how many gigs do we have, not counting weddings?'], view('member')).unsure);
});

test('Not the answer to a nearby question: every Friday, the gig after one, a day compared with a day', () => {
  const ask = (w) => walk([w], view('owner'));
  assert.match(ask('what gigs do we have on fridays').text, /^1 gig on a Friday: Fri Jan 15/);
  assert.match(ask('whats the next show after blue moon').text, /^After the Sat Jan 30 gig at Blue Moon Saloon: Sat Feb 13/);
  assert.match(ask('whats the shortest song in the fair set').text, /Fair set.*My Girl/);
  for (const w of ['what\'s happening after this weekend', 'does the band have a gig the same day as eli is busy', 'when is nobody busy in january', 'when are we back at the elks', 'what are the last songs at Maple Hall', 'who\'s busy not on January 15', 'what time is load-in in February at Maple Hall']) assert.ok(ask(w).unsure, w + ' → ' + ask(w).text);
});

test('A plain question with something beside it is answered; what can change the answer still stops it', () => {
  const o = (w, who = 'owner') => walk([w], view(who));
  // Why they ask, a word to the listener, a remark set off by a comma: the question is the same.
  assert.match(o('where\'s the gig on the 15th, need the address for my satnav', 'guest').text, /Maple Hall: 14 Elm Row, Port Fiction\.$/);
  assert.match(o('when\'s load in at maple hall so i can tell my wife').text, /load-in 6:00 PM\.$/);
  assert.match(o('hi mate whens the next practice cheers').text, /^Next rehearsal: Sun Jan 10/);
  assert.match(o('i\'m in the car, what time is soundcheck on the 15th').text, /sound check 7:00 PM\.$/);
  // One unknown word on the end is said, never dropped quietly.
  assert.match(o('whos free saturday lunchtime').text, /Sat Jan 9 as busy\. I skipped “lunchtime”/);
  for (const w of ['which gig is cheapest', 'whos busy friday week', 'is eli free on the 15th if it rains', 'who\'s playing saxophone on the 15th', 'any gigs on the 15th not at maple hall', 'who\'s in the band on the 15th']) assert.ok(o(w).unsure, w + ' → ' + o(w).text);
  // Statements and orders are still for the forms.
  for (const w of ['gig friday at the Blue Note 8pm, load in 6', 'book Elks Lodge friday, can you do that', 'can we do a show at Elks Lodge on Feb 20 at 8', 'can we rehearse tuesday']) assert.ok(o(w).form, w);
});

test('Part of a gig\'s name is enough when one gig fits; a place that isn\'t ours is said, with what is on that day', () => {
  const o = (w) => walk([w], view('owner'));
  assert.match(o('what songs are we doing at the fair').text, /Dancing in the Street, My Girl/);
  assert.match(o('when is the harbor gig').text, /Harbor Pavilion/); assert.match(o('what time do we start at the party').text, /Fern House: set time 2:00 PM/);
  assert.ok(!/Maple|Tide/.test(o('what time is load-in at the hall').text), 'two halls: neither is picked');
  assert.match(o('what are we playing at the Blue Note').text, /don’t see a gig at Blue Note/);
  assert.match(o('what\'s the setlist for the wedding').text, /don’t see a gig called “Wedding”/);
  assert.match(o('where\'s the gig at Zebra Club on the 15th').text, /^I don’t see a gig at Zebra Club; on Fri Jan 15 it’s Maple Hall\./);
  assert.match(o('is there a gig friday 15th').text, /Jan 15/); assert.match(o('what\'s happening with the rusty anchor').text, /canceled/);
});

test('Who is in the band, what the setlist is, and whether a date can be taken', () => {
  assert.match(walk(['anyone away for the valentines dance?'], view('admin')).text, /Sat Feb 13: Eli/);
  assert.match(walk(['is Eli back by feb 15'], view('admin')).text, /Eli hasn’t marked anything on Mon Feb 15/);
  assert.match(walk(['which gigs aren\'t confirmed yet'], view('owner')).text, /^1 gig on hold: Sat Feb 13|Elks Lodge/); assert.ok(!/Maple/.test(walk(['which gigs aren\'t confirmed yet'], view('owner')).text), 'never the ones that are');
  assert.match(walk(['is sunday\'s practice still on'], view('member')).text, /Sun Jan 10 rehearsal is on the calendar/);
  assert.match(walk(['eli free on the 15th?'], view('owner')).text, /Eli is marked busy/);
  assert.match(walk(['do we have anything on valentine\'s day'], view('owner')).text, /^No gig or rehearsal on Sun Feb 14/);
  assert.match(walk(['what time should i get to the fair'], view('member')).text, /load-in 6:30 PM/);
  assert.ok(walk(['whens the band next all together'], view('owner')).unsure); assert.ok(walk(['are we playing anywhere on easter'], view('owner')).unsure);
  const d = view('guest'); d.members[2].part = 'Bass'; d.members[4].sub = true;
  assert.equal(walk(['who\'s in this band again?'], d).text, 'In Harbor Lights Band: Dana Reyes; Sam Okafor; Eli Park (Bass); Maya Lind. Sub: Theo Quill, you.');
  assert.match(walk(['send me the setlist for maple hall'], d).text, /4 songs: September, Mustang Sally; Set 2: Valerie, Proud Mary\.$/);
  const long = view('owner'); long.sets[0].songs = Array.from({ length: 30 }, (_, i) => ({ t: 'Tune ' + (i + 1) }));
  assert.match(walk(['what\'s the setlist for maple hall'], long).text, /Tune 12, and 18 more\.$/);
  assert.match(walk(['can we take a booking on saturday feb 20?'], view('owner')).text, /blacked out for the whole band/);
  assert.match(walk(['can we take a gig on jan 15'], view('owner')).text, /Gig Fri Jan 15 at Maple Hall/);
});

test('A second made-up band, with awkward names: a drummer called Will, a singer called April, a venue played three times', () => {
  const d = { band: 'b2', bandName: 'Copper Fox', otherBands: [], me: 'a', role: 'owner', can: { proposals: true, pay: true, contacts: true }, today: '2027-06-09', ready: true, proposals: [], sets: [],
    members: [{ id: 'a', name: 'Nina Cole', part: 'Vocals' }, { id: 'b', name: 'Will Hart', part: 'Drums' }, { id: 'c', name: 'April Dean', part: 'Bass' }],
    events: [['0', '2027-05-21', 'Red Door'], ['1', '2027-06-12', 'Anna’s wedding'], ['2', '2027-06-18', 'Red Door'], ['4', '2027-07-16', 'Red Door']].map(([id, date, title]) => ({ id, type: 'gig', date, title })).concat({ id: 'r', type: 'rehearsal', date: '2027-06-17', startTime: '7:30 PM', location: 'Unit 4' }),
    details: { 0: { venue: 'The Red Door' }, 1: { venue: 'Oak Barn', settime: '7:00 PM' }, 2: { venue: 'The Red Door', settime: '9:00 PM' }, 4: { venue: 'The Red Door', settime: '9:00 PM' } }, busy: [{ id: 'x', date: '2027-06-18', memberId: 'b' }, { id: 'y', date: '2027-07-10', memberId: 'c' }] };
  const o = (w) => walk([w], d).text;
  assert.match(o('is will free on the 18th'), /^Will is marked busy on Fri Jun 18/); assert.match(o('is april free on july 10'), /^April is marked busy/);
  assert.match(o('is zed free on the 18th'), /don’t know anyone called Zed/);
  assert.match(o('how many red door gigs have we got'), /^2 gigs at The Red Door/); assert.match(o('what time\'s anna\'s wedding'), /7:00 PM/);
  assert.match(o('what\'s after the wedding'), /Thu Jun 17 at 7:30 PM, Unit 4/); assert.match(o('what gig is after the wedding'), /Red Door/);
  assert.equal(o('who plays drums'), 'Will Hart (Drums). That’s from Mates.'); assert.equal(o('who sings'), 'You (Vocals). That’s from Mates.');
});

/** The second made-up band, with more than one of nearly everything. */
function twice() {
  const D = view('owner'); D.proposals = [];
  D.events.push({ id: 'k1', type: 'gig', date: '2027-03-06', title: 'Kettle one' }, { id: 'k2', type: 'gig', date: '2027-03-20', title: 'Kettle two' }, { id: 'b1x', type: 'gig', date: '2027-03-27', title: 'Barn night' }, { id: 'n1', type: 'gig', date: '2027-12-31', title: 'New Year’s Eve' });
  Object.assign(D.details, { k1: { venue: 'Copper Kettle', settime: '9:00 PM', loadin: '7:00 PM' }, k2: { venue: 'Copper Kettle', settime: '8:00 PM', booking: 'hold' }, b1x: { venue: 'Copper Barn', settime: '6:00 PM' }, n1: { venue: '' } });
  D.sets.push({ id: 'z1', name: 'Kettle set', linkedGigId: 'k1', state: 'sent', songs: [{ t: 'Valerie', d: '3:00', k: 'G' }, { t: 'September', d: '3:00', k: 'A' }] });
  return D;
}
test('More than one fits: a song in two setlists, a place played twice, part of two names, two people, two events on a day, two setlists for a gig. Each is said, or it asks', () => {
  const D = twice(), o = (w, d = D) => walk([w], d), labels = (a) => (a.options || []).map((x) => x.label).join(' | ');
  // Songs: the key differs by setlist; the same key is said once; a named gig settles it.
  assert.equal(o('what key do we do Valerie in').text, '“Valerie” has a different key on each setlist: Eb on “Maple Hall set” (Fri Jan 15) and G on “Kettle set” (Sat Mar 6).');
  assert.equal(o('what key is September in').text, '“September” is in A.'); assert.equal(o('what key is Valerie in at Maple Hall').text, '“Valerie” is in Eb.');
  assert.match(o('are we doing Valerie').text, /Maple Hall set.*Kettle set/); assert.match(o('what key is My Girl in').text, /“My Girl” is in C/, 'a song only on a later setlist');
  assert.match(o('what song is after Valerie').text, /Maple Hall set.*“Proud Mary” comes after “Valerie”.*Kettle set.*“September” comes after “Valerie”/);
  // Places and gig names.
  assert.match(o('when are we at the Copper Kettle').text, /^2 gigs at Copper Kettle from today on: Sat Mar 6.*Sat Mar 20.*on hold/);
  assert.match(labels(o('what time is load-in at the Copper Kettle')), /Mar 6.*Mar 20/); assert.match(o('what time is load-in at the Copper Kettle on March 6').text, /7:00 PM/);
  assert.match(o('when is the next gig at the Copper Kettle').text, /Mar 6/); assert.match(o('when are we at the copper').text, /^3 gigs that fit: .*Kettle.*Kettle.*Barn/);
  assert.match(labels(o('what\'s the setlist for the Copper Kettle')), /Mar 6.*Mar 20/); assert.match(labels(o('who\'s busy at the Copper Kettle')), /Mar 6.*Mar 20/);
  // People.
  assert.match(labels(o('is Sam free on January 30', view('owner', 'twosams'))), /Sam Okafor.*Sam Vance/);
  // A day with two events: all of them.
  assert.match(o('is Maya free on April 17').text, /There are a gig at Fern House \(set at 2:00 PM\) and a gig at Harbor Pavilion \(set at 8:30 PM\) that day/);
  assert.match(o('is Maya free on May 8').text, /a rehearsal \(1:00 PM\) and a gig at Tide Hall/); assert.match(labels(o('what time is load-in on April 17')), /Fern House.*Harbor Pavilion/);
  // A band day off and a person's own day in one stretch: both.
  assert.match(o('is Eli free in february').text, /Sat Feb 20 is blacked out for the whole band\. Eli is marked busy on Fri Feb 12, Sat Feb 13 and Sun Feb 14/);
  // Two setlists for one gig.
  D.sets.push({ id: 'z2', name: 'Maple spare', linkedGigId: 'g1', state: 'sent', songs: [{ t: 'Jolene' }] });
  assert.match(o('what\'s the setlist for Maple Hall').text, /has 2 setlists: “Maple Hall set” and “Maple spare”/); assert.match(o('how many songs on the maple spare').text, /has 1 song/);
});

test('Every answer about a gig on hold or canceled says so; what isn\'t set is said; a gig\'s title is never given as its place', () => {
  const o = (w, d = twice()) => walk([w], d).text;
  for (const w of ['what time do we start at Elks Lodge', 'what time is load-in at Elks Lodge', 'where is the valentine dance', 'what\'s the address for Elks Lodge', 'what\'s the setlist for Elks Lodge', 'what\'s the first song at Elks Lodge', 'how many songs at Elks Lodge', 'who\'s busy at Elks Lodge', 'is Eli free for the valentine dance', 'when is the valentine dance', 'what\'s on february 13', 'is the valentine dance confirmed']) { const t = o(w); assert.equal((t.match(/on hold/g) || []).length, 1, w + ' → ' + t); }
  for (const w of ['what time do we start at the Rusty Anchor', 'where is the Rusty Anchor', 'what\'s the setlist for the Rusty Anchor', 'who\'s busy at the Rusty Anchor', 'when is the Rusty Anchor']) assert.match(o(w), /cancel/i, w + ' → ' + o(w));
  for (const w of ['any gigs in december', 'what time do we start on december 31', 'where is the gig on december 31', 'what\'s on december 31', 'is Maya free on december 31']) assert.doesNotMatch(o(w), /at New Year|: New Year/, w);
  assert.match(o('any gigs in december'), /Fri Dec 31, “New Year’s Eve”, no place or set time yet/); assert.match(o('where is the gig on december 31'), /^No place is set yet for/); assert.match(o('what time do we start on december 31'), /^No set time is set/);
});

test('Apostrophes left out: the question is read the same', () => {
  const same = [['which gigs aren\'t confirmed yet', 'which gigs arent confirmed yet'], ['what time\'s soundcheck at maple hall', 'what times soundcheck at maple hall'], ['who\'s busy on january 15', 'whos busy on january 15'], ['where\'s the next rehearsal', 'wheres the next rehearsal'], ['what time are we on at maple hall', 'what time are we on at maple hall'], ['who can\'t make january 15', 'who cant make january 15'], ['what day\'s the garden party', 'what days the garden party']];
  for (const [a, b] of same) { const x = walk([a], view('owner')), y = walk([b], view('owner')); assert.ok(!x.unsure, a); assert.equal(y.text, x.text, b); }
  assert.match(walk(['which days are we playing in january'], view('owner')).text, /Jan 15.*Jan 30|sure/, 'a real plural stays one');
});

test('The four blind sets: every reply is the one last read and accepted, and nothing private is in any of them', async () => {
  const { replies, accepted } = await import('../../tools/assist-eval/talk-blind.mjs'), was = accepted(), all = replies();
  assert.equal(all.length, 240);
  for (const r of all) { assert.ok(!r.leak, r.q); assert.equal(r.got, was[`${r.set}.${r.n} ${r.q}`], `set ${r.set} no. ${r.n}, "${r.q}": read the new reply against "${r.want}", then talk-blind.mjs --write`); }
});
