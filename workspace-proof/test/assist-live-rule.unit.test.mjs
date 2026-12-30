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
const SLOT = '(?:the |our )?(?:load[ -]?in|sound ?check|set|start|show|gig)(?: time)?', WHICH = "(?:(?:,? (?:for |on |at )?(?:the |our )?)(?:jan(?:uary)? \\d+|friday|elks lodge|blue moon saloon)(?:'s)?(?: gig| show)?| (?:for|on|at) (?:the |our )?(?:gig|show)){0,3}", VERB = '(?:mov(?:ed?|es)|chang(?:ed?|es)|push(?:ed)?|bump(?:ed)?|shift(?:ed)?|switch(?:ed)?|went)(?: up| back)?';
const LEAD = "^(?:hey guys, )?(?:the )?(?:(?:jan \\d+|friday|saturday)(?:'s)? )?";
const NOW = new RegExp(`${LEAD}${SLOT}${WHICH}(?:'s| is)?(?: got| was)?(?: now(?: at)?| (?:now )?at| ${VERB} to| is) ${T}(?: now)?${WHICH}$`, 'i');
// One time and one time, or two and two; never a range and then a single time.
const WASNOW = new RegExp(`${LEAD}(?:${SLOT}${WHICH} )?was (?:at |from )?(?:${T},? (?:but )?(?:it's |is )?now (?:at |from )?${T}|${T} to ${T},? (?:but )?(?:it's |is )?now (?:at |from )?${T} to (?:${T}|midnight))${WHICH}$`, 'i');
/** The new time, worked out here from the words alone: the last "to", or what follows "now". A bare 12 to 4 after an evening time is after midnight when that is nearer. */
function newTime(said) {
  const s = said.toLowerCase().replace(/\b(?:jan|january) \d+(?:st|nd|rd|th)?\b|\bthe \d+(?:st|nd|rd|th)\b|\bfeb \d+/g, ' DAY ').replace(/noon/g, '12 pm').replace(/midnight/g, '12 am'), all = [...s.matchAll(new RegExp(T, 'g'))].map((m) => m[0]);
  const at = (t, from) => { const m = MIN(t); if (/am/.test(t)) return m; if (/pm/.test(t)) return m + 720; const late = m, day = m + 720; if (from == null || from < 1020 || m >= 300) return day; const gap = (x) => Math.min(Math.abs(x - from), 1440 - Math.abs(x - from)); return gap(late) < gap(day) ? late : day; };
  const i = all.length === 4 ? 2 : all.length - 1, first = /\bnow\b|\bfrom\b/.test(s) && all.length > 1 ? at(all[0]) : null, v = at(all[i], first); return String(Math.floor(v / 60)).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0');
}
const MOVER = "(?:^|[,.;:] |\\b(?:and|but|so) )(?:(?:the )?(?:jan \\d+|saturday's) )?(?:(?:" + SLOT + WHICH + " |it |we )?(?:was |got |has been )?|(?:(?:they|we|the [a-z]+) |(?:can we|they want to|please) )?)";
const MOVE = new RegExp(`${MOVER}${VERB} (?:(?:the |our )?(?:jan \\d+ )?${SLOT} (?:(?:for|on) (?:the )?\\w+ ?\\d* )?)?from (${T}|noon) to (${T}|noon)(?: to ${T} to (?:${T}|midnight))?(?![\\d:])`, 'ig');
/** Does the sentence hold a plain shape? */
function plain(said) {
  const s = said.toLowerCase().replace(/[.!]+$/, '');
  if (NOW.test(s) || WASNOW.test(s)) return true;
  return [...s.matchAll(MOVE)].some((m) => { if (/to .* to .* to /.test(m[0].slice(m[0].indexOf('from')))) return true; const g = Math.abs(MIN(m[1].replace('noon', '12')) - MIN(m[2].replace('noon', '12'))); return Math.min(g, 720 - g) <= 60; });
}

// ── The sentences ──
const DAY='Jan 16', out={gigChange:new Set(),busy:new Set()};
// Other times a gig has, each one said where the slot's name could swallow it.
const other=['doors','curfew','finish time','end time','the opener','the soundman','dinner','the last song','van departure','the headliner','meet time','the crew'];
for(const w of other)for(const v of ['moved to','is now','are now','now','now at'])for(const h of ['11','7','12'])for(const f of [`The show on ${DAY} ${w} ${v} ${h}`,`The gig at Elks Lodge ${w} ${v} ${h}`,`Show for ${DAY} ${w} ${v} ${h}`,`Set on ${DAY} for ${w} ${v} ${h}`,`Load-in for ${DAY} ${w} ${v} ${h}`])out.gigChange.add(f);
for(const w of other)for(const f of [`${w} moved from 7 to 8 ${DAY}`,`The show on ${DAY} ${w} pushed from 11 to 12`,`${DAY} show ${w} changed from 8 to 9`])out.gigChange.add(f);
for(const a of ['8','9','10:30','11','8 pm','9 to 1','8 to 11'])for(const b of ['9','10:30','11','12','12:30','1','9 to 12','11 to 2'])for(const s of ['Start','The set','Load-in',`${DAY} show`,'Sound check'])for(const j of [', now ',', now at ',' but now '])out.gigChange.add(`${s} was at ${a}${j}${b}, ${DAY}`);
for(const n of ["hasn't been","hasn't","isn't","was never","won't be","wasn't"])for(const s of ['The show','Load-in','The set'])out.gigChange.add(`${s} ${n} moved from 8 to 9 ${DAY}`);
for(const n of ["Don't","We can't","They didn't","We won't","Nobody","Never","If they"])for(const v of ['move','push','change'])out.gigChange.add(`${n} ${v} the set from 8 to 9 ${DAY}`);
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
    silent++; const got = ['loadin', 'sc', 'settime'].filter((x) => n.f[x] && n.f[x] !== o.f[x]).map((x) => n.f[x]), right = newTime(t);
    if (!plain(t) || got.length !== 1 || !/ and |, (?!(?:but )?(?:it's )?(?:now|jan|on jan)\b)[a-z]/i.test(t) && got[0] !== right) bad.push(t + '\n   live ' + JSON.stringify(o.f) + '\n   now  ' + JSON.stringify(n.f));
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

test('gig changes: the third review\'s sentences, by the time itself, with and without an AI answer', () => {
  const G = '2027-01-16', L = 'live';   // L: as live, silent or asked; q: it asks
  for (const [said, want, q] of [['Start was at 11, now 12, Jan 16', { settime: '00:00' }], ['The set was at 9, now at 12:30 Jan 16', { settime: '00:30' }], ['Start was at 10:30, now at 12 Jan 16', { settime: '00:00' }], ['Show was 10 to 1, now 11 to 2 Jan 16', { settime: '23:00' }],
    ['Jan 16 show was 9 to 1, now 12', L, true], ['The set was 8 to 11, now 10:30 Jan 16', L, true], ['Jan 16 was 8 to 11, now 10', L, true], ['Load-in was at 5, now 12, Jan 16', L, true],
    ['The show on Jan 16 doors moved to 7', L], ['The gig at Elks Lodge doors now 7', L], ['The show at Elks Lodge curfew is now 11', L], ['Show for Jan 16 finish time is now 11', L], ['Set on Jan 16 for the opener is now 7', L], ['Show for Jan 16 sound guy moved to 5', L], ['The show on Jan 16 load in is now 5', L], ['Gig on Jan 16, doors moved to 7', L],
    ["Don't move the show from 8 to 9 Jan 16", L], ["Can't move Jan 16 set from 8 to 9", L], ["The show hasn't moved from 8 to 9 Jan 16", L], ["Load in can't be moved from 5 to 6 Jan 16", L], ['Doors moved from 7 to 8 Jan 16', L], ['Curfew pushed from 11 to 12 Jan 16', L], ['Jan 16 the band before us went from 7 to 8', L], ['Change our set from 8 to 9 songs Jan 16', L], ['Jan 16 crew went from 5 to 6 people', L], ['Move Jan 16 from 8 to 9 or 10', L],
    ['Sound check at Elks Lodge on Jan 16 is now 5', { sc: '17:00' }], ['Start moved from 11 to 12 Jan 16', { settime: '00:00' }], ['Set moved from 9 to 12 to 12 to 3 Jan 16', { settime: '00:00' }], ['Set moved from 10 to 2 to 9 to 1 Jan 16', { settime: '21:00' }], ['The venue moved the Jan 16 show from 8 to 9', { settime: '21:00' }]]) {
    const o = read(LIVE, said, 'gigChange'), n = read(NEW, said, 'gigChange');
    if (want === L) assert.deepEqual(n.f, o.f, said); else { const f = { ...n.f }; delete f.gigDate; delete f.venue; assert.deepEqual(f, want, said); }
    assert.equal(n.ask.some((u) => u.key !== 'gigDate'), !!q, said + ' ' + JSON.stringify(n.ask));
    // An AI that says noon for "12", or the range's end for the start, never replaces it quietly.
    for (const t of ['12:00', '22:30', '19:00']) {
      const r = NEW.combine(said, { today: '2026-12-30', venues: ['Elks Lodge'], action: 'gigChange' }, { ok: true, action: 'gigChange', fields: { gigDate: G, settime: t }, unsure: [] });
      if (n.f.settime) { assert.equal(r.fields.settime, n.f.settime, said + ' with the AI at ' + t); assert.ok(r.unsure.length || t === n.f.settime, said + ' with the AI at ' + t); }
    }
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
