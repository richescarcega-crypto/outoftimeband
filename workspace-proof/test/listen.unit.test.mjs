// RIFFLEY-LISTEN (request 561): one listening, from the tap to the person's own Done, over a stand-in speech service and a
// stand-in clock. What a real phone's service does can only be proven on a real phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const L = createRequire(import.meta.url)('../../js/oot-listen.js');

function rig(o = {}) {
  let t = 1, n = 0; const jobs = new Map(), made = [], log = []; let text = '';
  const set = (f, ms) => { jobs.set(++n, { f, at: t + ms }); return n; }, clear = (i) => jobs.delete(i);
  const pass = (ms) => { const end = t + ms; for (;;) { const next = [...jobs].filter(([, j]) => j.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; t = next[1].at; jobs.delete(next[0]); next[1].f(); } t = end; };
  class SR {
    constructor() { made.push(this); }
    start() { this.started = true; if (o.refuseStart && made.length > 1) throw new Error('InvalidStateError'); if (!o.slow) this.onstart(); }
    stop() { this.stopped = true; } abort() { this.aborted = true; }
    hear(...parts) { this.onresult({ results: parts.map((p) => { const a = [{ transcript: p.t ?? p, confidence: p.c ?? 0.9 }]; a.isFinal = p.f ?? true; return a; }) }); }
    end(error) { if (error) this.onerror({ error }); this.onend(); }
  }
  const doc = { hidden: false, on: null, addEventListener(k, f) { this.on = f; }, removeEventListener() { this.on = null; } };
  const l = L.create({ SR: o.none ? null : SR, phrase: o.phrase !== false, doc, now: () => t, setTimeout: set, clearTimeout: clear, onText: (x) => { text = x; }, onState: (s, why) => log.push(why ? s + ':' + why : s) });
  return { l, pass, made, log, doc, cur: () => made[made.length - 1], text: () => text, jobs };
}

test('a pause ends the phone\'s session, not the listening: it starts again and the pieces join, nothing lost or doubled', () => {
  const r = rig(); r.l.start(); r.pass(2000);
  r.cur().hear({ t: 'Elks Lodge', f: false }); r.pass(1500); r.cur().hear('Elks Lodge Friday the 16th'); r.pass(1500); r.cur().end(); r.pass(100);
  assert.equal(r.made.length, 2); assert.equal(r.l.state(), 'listening', 'the person sees no change');
  r.pass(5000); r.cur().end('no-speech'); r.pass(100);   // thinking
  assert.equal(r.made.length, 3);
  r.pass(2000); r.cur().hear('load-in at 6'); r.l.finish();
  assert.equal(r.cur().stopped, true); r.cur().hear('load-in at 6 playing at 8'); r.cur().end();
  assert.equal(r.text(), 'Elks Lodge Friday the 16th load-in at 6 playing at 8');
  assert.deepEqual(r.log, ['starting', 'listening', 'quiet', 'listening', 'finishing', 'off:done']);
  r.pass(200000); assert.equal(r.made.length, 3, 'Done is done');
});
test('words never finished by the service are kept when it ends early', () => {
  const r = rig(); r.l.start(); r.pass(900); r.cur().hear({ t: 'we need the', f: false }); r.cur().end(); r.pass(100); r.pass(500); r.cur().hear({ t: 'big trailer', f: false }); r.cur().end('network');
  assert.equal(r.text(), 'we need the big trailer'); assert.equal(r.log.at(-1), 'off:offline');
});
test('on a phone each session is one phrase and its newest wording replaces the ones before; a computer\'s results are pieces', () => {
  const s = (parts, phrase = true) => L.sessionText(parts.map((t) => { const a = [{ transcript: t, confidence: 0 }]; a.isFinal = true; return a; }), phrase);
  assert.equal(s(['I', 'I can\'t', 'I can\'t play Friday']), 'I can\'t play Friday');
  for (const [was, now] of [['else lodge', 'Elks Lodge offered us'], ['six hundred', '$600'], ['eight thirty', '8:30'], ['set at eight', 'set at 8:30']]) assert.equal(s([was, now]), now, 'worded afresh, said once');
  assert.equal(s(['Friday at 8', '']), 'Friday at 8', 'an empty last result loses nothing');
  assert.equal(s(['555', ' 555 0142'], false), '555 555 0142');
  const r = rig(); r.l.start(); assert.equal(r.cur().continuous, false, 'one phrase a session'); r.cur().hear('no'); r.cur().hear('no'); assert.equal(r.text(), 'no', 'the same event twice');
  r.cur().hear('else lodge'); r.cur().hear('else lodge', 'Elks Lodge offered us'); r.cur().end(); r.pass(100); r.cur().hear('six hundred'); r.cur().hear('six hundred', '$600'); r.cur().end(); r.pass(100); r.cur().hear('$600');
  assert.equal(r.text(), 'Elks Lodge offered us $600 $600', 'only what separate sessions heard is joined, even the same words');
  const e = rig(); e.l.start(); e.cur().hear('Elks Lodge'); e.cur().hear(''); assert.equal(e.text(), 'Elks Lodge', 'an empty result by itself takes nothing away'); e.cur().hear(); e.cur().end(); e.pass(100); e.cur().hear('Friday'); assert.equal(e.text(), 'Elks Lodge Friday');
  const c = rig({ phrase: false }); c.l.start(); assert.equal(c.cur().continuous, true);
});
test('ten phrases, ten quick restarts: each starts in the moment the last one ends; the words stay in order, none lost, none doubled', () => {
  const r = rig(), said = ['Elks Lodge', 'offered us a gig', 'February 12', 'at 8 pm', '$600', 'load-in at 6', 'load-in at 6', 'bring the PA', 'no no', 'that\'s it']; r.l.start();
  said.forEach((w, i) => {
    r.pass(700); assert.equal(r.made.length, i + 1); const mine = r.cur(); mine.hear(w.slice(0, 3)); mine.hear(w.slice(0, 3), w); mine.end();
    if (i < 9) { assert.equal(r.made.length, i + 2, 'no wait'); assert.equal(r.cur().started, true); }
    mine.hear(w); mine.end(); assert.equal(r.made.length, i + 2, 'a late word from the one that ended counts for nothing, and starts nothing');
  });
  assert.equal(r.text(), said.join(' ')); r.l.finish(); r.cur().end(); assert.equal(r.text(), said.join(' ')); assert.equal(r.log.at(-1), 'off:done');
  // A phone that refuses the quick start is asked again a little later, and nothing said is lost.
  const q = rig(); q.l.start(); q.pass(500); q.cur().hear('one'); const start = q.cur().constructor.prototype.start; let no = 2;
  q.cur().constructor.prototype.start = function () { if (no-- > 0) throw new Error('InvalidStateError'); start.call(this); };
  q.cur().end(); q.pass(200); assert.equal(q.made.length, 2); q.pass(60); assert.equal(q.made.length, 3); q.pass(500); assert.equal(q.made.length, 4); q.cur().hear('two'); assert.equal(q.text(), 'one two'); assert.equal(q.log.at(-1), 'listening');
});
test('which speech service this is: a phone or tablet, or a computer', () => {
  const P = (userAgent, maxTouchPoints = 0) => L.isPhone({ userAgent, maxTouchPoints });
  assert.ok(P('Mozilla/5.0 (Linux; Android 10; K) Chrome/140 Mobile', 5)); assert.ok(P('Mozilla/5.0 (X11; Linux x86_64) Chrome/140', 5), 'Android asking for the desktop site');
  assert.ok(P('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0)', 5)); assert.ok(P('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/19 Safari', 5), 'an iPad');
  assert.ok(!P('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')); assert.ok(!P('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10)); assert.ok(!P('Mozilla/5.0 (X11; CrOS x86_64 14541.0.0)', 10));
});
test('words that never stop coming (a TV): five minutes from the tap, then off with every word kept; a new tap gets its own five', () => {
  const r = rig(); r.l.start(); for (let i = 0; i < 40 && r.l.on(); i++) { r.pass(10000); if (r.l.on()) { r.cur().hear('w' + i); r.cur().end(); r.pass(60); } }
  assert.equal(r.log.at(-1), 'off:long'); assert.equal(r.text().split(' ').length, 29);
  r.l.start(); r.cur().hear('more'); r.pass(50000); assert.equal(r.l.on(), true);
});
test('a minute with nothing heard turns the mic off and keeps the words; words start the minute again', () => {
  const r = rig(); r.l.start(); r.cur().hear('one'); r.pass(50000); assert.equal(r.log.at(-1), 'quiet', 'and says it is still listening');
  r.cur().hear('one two'); assert.equal(r.log.at(-1), 'listening'); r.pass(59000); assert.equal(r.l.on(), true); r.pass(1100);
  assert.equal(r.log.at(-1), 'off:quiet'); assert.equal(r.cur().aborted, true); assert.equal(r.text(), 'one two');
  // The service ending every few seconds doesn't start the minute again.
  const q = rig(); q.l.start(); for (let i = 0; i < 30 && q.l.on(); i++) { q.pass(5000); if (q.l.on()) q.cur().end('no-speech'); }
  assert.equal(q.log.at(-1), 'off:quiet'); assert.ok(q.made.length <= 13, String(q.made.length));
});
test('another app, a call or a locked phone: the mic goes off at once and doesn\'t come back by itself', () => {
  const r = rig(); r.l.start(); r.cur().hear('half a'); const s = r.cur(); r.doc.hidden = true; r.doc.on(); assert.equal(s.aborted, true);
  s.hear('half a sentence'); s.end();   // late: over
  r.doc.hidden = false; r.pass(100000); assert.equal(r.made.length, 1); assert.equal(r.text(), 'half a'); assert.equal(r.log.at(-1), 'off:away');
  const t = rig(); t.l.start(); t.pass(3000); t.cur().hear('kept'); for (let i = 0; i < 9 && t.l.on(); i++) { t.cur().end("aborted"); t.pass(250 * 2 ** i + 10); }
  assert.equal(t.log.at(-1), 'off:lost', 'something else has the mic'); assert.ok(t.made.length <= 6); assert.equal(t.text(), 'kept');
});
test('refused, no mic, no signal, no service; and a refusal part way through is only a stop', () => {
  for (const [e, why] of [['not-allowed', 'blocked'], ['service-not-allowed', 'blocked'], ['audio-capture', 'nomic'], ['network', 'offline']]) {
    const r = rig({ slow: true }); r.l.start(); assert.equal(r.l.state(), 'starting'); r.pass(30000); assert.equal(r.l.state(), 'starting', 'the question may be on the screen'); r.cur().end(e); assert.equal(r.log.at(-1), 'off:' + why); r.pass(9999); assert.equal(r.made.length, 1);
  }
  const r = rig(); r.l.start(); r.pass(2000); r.cur().hear('a'); r.cur().end(); r.pass(100); r.cur().end('not-allowed'); assert.equal(r.log.at(-1), 'off:lost');
  const n = rig({ none: true }); n.l.start(); assert.deepEqual(n.log, ['off:none']);
  const x = rig({ refuseStart: true }); x.l.start(); x.pass(2000); x.cur().hear('b'); x.cur().end(); x.pass(20000); assert.equal(x.log.at(-1), 'off:lost'); assert.equal(x.text(), 'b');
});
test('Done waits for the last words, a moment at most; typing or closing stops it there and then', () => {
  const r = rig(); let went = 0; r.l.start(); r.cur().hear('a'); r.l.finish(() => went++); r.l.finish(() => went++); r.pass(1400); assert.equal(went, 0); r.pass(200); assert.equal(went, 1); assert.equal(r.log.at(-1), 'off:done');
  r.l.finish(() => went++); assert.equal(went, 2, 'nothing to wait for');
  const t = rig(); t.l.start(); const s = t.cur(); s.hear('a'); t.l.halt('typed'); s.hear('a b'); assert.equal(t.text(), 'a');
  const c = rig(); c.l.start(); c.l.drop(); assert.deepEqual(c.log, ['starting', 'listening']); assert.equal(c.jobs.size, 0); assert.equal(c.cur().aborted, true);
  const again = rig(); again.l.start(); again.cur().hear('x'); again.l.halt('quiet'); again.l.start(); again.cur().hear('y'); assert.equal(again.text(), 'y', 'each listening gives its own words');
});
