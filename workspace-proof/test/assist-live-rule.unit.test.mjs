// The rule for gig changes and blackouts: a reading that is new since the live app may be silent only for a few plain
// shapes, written here on their own (not taken from the code). Any other difference has to be a question about
// that very time. Checked on every slot, verb and way of saying a time (8,000 sentences), and every busy word with
// every free word and every open-ended time (13,000), against the live app's own reader (release 1030, 5fcb6a32), kept as
// fixtures/live-1030-parse.cjs and never changed. When a release goes live, that file is replaced by its reader.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), LIVE = require('./fixtures/live-1030-parse.cjs'), NEW = require('../../js/oot-assist-parse.js');
const read = (P, said, action) => { const r = P.combine(said, { today: '2026-12-30', venues: ['Elks Lodge'], members: ['Sam Lee'], action }, null); return { f: JSON.parse(JSON.stringify(r.fields)), ask: r.unsure || [] }; };
const same = (a, b) => { try { assert.deepEqual(a, b); return true; } catch { return false; } };

// ── The plain shapes ──
const T = '\\d{1,2}(?::\\d\\d)?(?: ?[ap]m)?', MIN = (t) => { const m = /(\d+)(?::(\d\d))?/.exec(t); return (+m[1] % 12) * 60 + (+m[2] || 0); };
const SLOT = '(?:the |our )?(?:load[ -]?in|sound ?check|set|start|show|gig)(?: time)?', WHICH = "(?: (?:for|on|at) [a-z0-9' ]+?)?", VERB = '(?:mov(?:ed?|es)|chang(?:ed?|es)|push(?:ed)?|bump(?:ed)?|shift(?:ed)?|switch(?:ed)?|went)(?: up| back)?';
const LEAD = "^(?:hey guys, )?(?:the )?(?:(?:jan \\d+|friday)(?:'s)? )?";
const NOW = new RegExp(`${LEAD}${SLOT}${WHICH}(?:'s| is)?(?: got| was)?(?: now(?: at)?| (?:now )?at| ${VERB} to| is) ${T}(?: now)?${WHICH}$`, 'i');
const WASNOW = new RegExp(`${LEAD}(?:${SLOT}${WHICH} )?was (?:at )?${T}(?: to ${T})?,? (?:but )?(?:it's )?now (?:at )?${T}(?: to ${T})?${WHICH}(?:, jan \\d+)?$`, 'i');
const MOVE = new RegExp(`\\b${VERB} (?:(?:the |our )?(?:jan \\d+ )?${SLOT} (?:(?:for|on) (?:the )?\\w+ ?\\d* )?)?from (${T}|noon) to (${T}|noon)(?: to ${T} to (?:${T}|midnight))?(?![\\d:])`, 'ig');
/** Does the sentence hold a plain shape? */
function plain(said) {
  const s = said.toLowerCase().replace(/[.!]+$/, '');
  if (NOW.test(s) || WASNOW.test(s)) return true;
  return [...s.matchAll(MOVE)].some((m) => { if (/to .* to .* to /.test(m[0].slice(m[0].indexOf('from')))) return true; const g = Math.abs(MIN(m[1].replace('noon', '12')) - MIN(m[2].replace('noon', '12'))); return Math.min(g, 720 - g) <= 60; });
}

// ── The sentences ──
const DAY='Jan 16', out={gigChange:new Set(),busy:new Set()};
const slots=['load-in','sound check','the set','the show','start time','the gig'], verbs=['moved','changed','pushed back','bumped','switched','is','is now','goes','went','stays','is still','is not','starts','runs','was moved','got moved'];
const times=['to 9','at 9','from 8 to 9','from 8 to 11','8 to 9','to 8 to 11','from 8 to 9 to 9 to 10','an hour later at 9','an hour later','the same at 6','30 minutes earlier, 5:30','until 9','by 6','after 7','before 6','back to 6','up to 7:30','not 8 but 9','9 instead of 8','9'];
const forms=[(s,v,t)=>`${s} for ${DAY} ${v} ${t}`,(s,v,t)=>`${DAY} ${s} ${v} ${t}`,(s,v,t)=>`${s} ${v} ${t} on ${DAY}`,(s,v,t)=>`${DAY} changed: ${s} ${v} ${t}`];
for(const s of slots)for(const v of verbs)for(const t of times)for(const f of forms)out.gigChange.add(f(s,v,t));
const two=['load-in stays the same','no sound check','load in is still 5','sound check is off','load-in at 5','and load in too','but sound check is at 6','load-in an hour later','cancel the sound check','same load-in','start still 8'];
for(const t of ['at 9 now','moved to 9','from 8 to 9','is now 9','pushed from 8 to 9'])for(const w of two){out.gigChange.add(`The ${DAY} show ${t}, ${w}`);out.gigChange.add(`${w}, the ${DAY} show ${t}`);}
for(const v of ['move','change','push','bump','shift','switch'])for(const s of ['load-in','sound check','the set','the show','it'])for(const t of ['from 8 to 9','from 8 to 11','to 9','from 5:30 to 5','back an hour to 9','to 8 to 11'])for(const p of ['','Can we ','They want to '])out.gigChange.add(`${p}${v} ${s} ${t} on ${DAY}`);
const busy=["I'm busy","can't do","can't make it","not available","I'm out","I'm working","I have class","block off","dentist","not free","unavailable",""], free=["I'm free","I can play","I'm around","works","is good","I'm available","I could do it","is doable","call me","text me","I'm home","I'm not working","not busy","no longer busy","I'm all yours","unblock","any time","I get off",""];
for(const b of busy)for(const w of ['after','before','until','from','to','past','up to','till','starting'])for(const n of ['6','8 pm','noon']){out.busy.add(`${b} Friday ${w} ${n}`.trim());out.busy.add(`${b} ${w} ${n} Friday`.trim());for(const f of free){out.busy.add(`${b} Friday, ${f} ${w} ${n}`.trim());out.busy.add(`${b} Friday but ${w} ${n} ${f}`.trim());}}
for(const f of free)for(const w of ['after','before','until','from','only after','not until','except after','2 to 5','only 2 to 5','except 2 to 5','from 2 to 5'])for(const n of ['6'])out.busy.add(`Friday ${f} ${w}${/2 to 5/.test(w)?'':' '+n}`);
const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/assist-live-readings.json', import.meta.url), 'utf8')).rows;

test('gig changes: a new silent reading only for a plain shape; anything else reads as live does, or asks', () => {
  const said = new Set([...out.gigChange, ...fixture.filter((r) => r.form === 'gigChange').map((r) => r.said)]), bad = []; let silent = 0, asked = 0;
  for (const t of said) {
    const o = read(LIVE, t, 'gigChange'), n = read(NEW, t, 'gigChange');
    if (same(o.f, n.f)) { if (n.ask.length > o.ask.length) asked++; continue; }
    const k = ['loadin', 'sc', 'settime'].filter((x) => n.f[x] !== o.f[x] && n.f[x]); if (k.length && k.every((x) => n.ask.some((u) => u.key === x))) { asked++; continue; }
    silent++; if (!plain(t)) bad.push(t + '\n   live ' + JSON.stringify(o.f) + '\n   now  ' + JSON.stringify(n.f));
  }
  assert.ok(said.size > 8000 && silent > 400 && asked > 200, [said.size, silent, asked].join());
  assert.equal(bad.length, 0, bad.length + ':\n' + bad.slice(0, 12).join('\n'));
});

test('gig changes: a plain shape changes only the time it names, and a time said for load-in or sound check stays with it', () => {
  for (const t of out.gigChange) {
    const o = read(LIVE, t, 'gigChange'), n = read(NEW, t, 'gigChange'); if (same(o.f, n.f)) continue;
    const slots = [/load-?\s?in/i.test(t) && 'loadin', /sound check/i.test(t) && 'sc', /\b(?:set|show|start|gig|it)\b/i.test(t) && 'settime'].filter(Boolean);
    for (const k of ['loadin', 'sc', 'settime']) if (n.f[k] && !slots.includes(k)) assert.fail(t + ' put a time in ' + k + ': ' + JSON.stringify(n.f));
    if (slots.length === 1) assert.deepEqual(Object.keys(n.f).filter((k) => k !== 'gigDate'), slots, t);
  }
});

test('blackouts: part of a day is never filled in quietly from an open-ended time; the whole day stands, as live, and it asks', () => {
  const said = new Set([...out.busy, ...fixture.filter((r) => r.form === 'busy').map((r) => r.said)]); let asked = 0;
  for (const t of said) {
    const o = read(LIVE, t, 'busy'), n = read(NEW, t, 'busy');
    if (!same(o.f, n.f)) { assert.deepEqual([n.f.from, n.f.to], [o.f.from, o.f.to], t); assert.ok(n.f.until && n.f.until > (o.f.until || ''), t); }
    const q = n.ask.find((u) => u.key === 'hours' && /^Busy all day, or only (?:from|until) /.test(u.question)); if (!q) continue;
    asked++; assert.ok(!n.f.from && !n.f.to && !n.f.until, t); assert.deepEqual(q.options.map((x) => x.label.replace(/ .*/, '')), ['All', /from/.test(q.question) ? 'From' : 'Until'], t);
    // Each answer puts in just what it says.
    assert.deepEqual(NEW.setPath({ date: n.f.date, from: '09:00' }, 'hours', q.options[0].value), { date: n.f.date }, t);
    assert.deepEqual(Object.keys(NEW.setPath({ date: n.f.date }, 'hours', q.options[1].value)), ['date', /from/.test(q.question) ? 'from' : 'to'], t);
  }
  assert.ok(said.size > 13000 && asked > 10000, said.size + ' ' + asked);
});

test('no form puts Personal ahead of a gig live would pick; at most they tie, and the person picks', () => {
  const own = ['cancer', 'hospital', 'therapy', 'dentist', 'funeral', 'clinic', 'court', 'surgery', 'doctor', 'rehab', 'counseling'], when = ['Friday', 'Saturday at 8', 'Jan 9 8 to 11', 'Jan 9, $900', ''], what = ['gig', 'show', 'benefit show', 'benefit gig', 'concert', 'party gig', 'gala gig'];
  for (const a of own) for (const b of what) for (const c of when) for (const t of [`${a} ${b} ${c}`, `Booked a ${a} ${b} ${c}`, `${a} before the ${b} ${c}`, `We play the ${a} ${b} ${c}`]) {
    const P = NEW.rank(t, { today: '2026-12-30', venues: ['Elks Lodge'] }), L = LIVE.rank(t, { today: '2026-12-30' }), s = (x) => (P.find((y) => y.action === x) || { score: 0 }).score;
    if (/\b(?:gig|show|benefit)\b/.test(b) || (L[0] || {}).action === 'gig') { assert.ok(s('gig') >= s('personal'), t + ' ' + JSON.stringify(P)); assert.notEqual(P[0].action, 'personal', t); }
  }
});
