/**
 * RIFFLEY-TALK (request 546, Dec 30): follow-up questions, read-only. "When's our next gig?", then "What's the setlist?",
 * "who's busy that day?", "and the one after that?".
 *
 * This file reads one line at a time and answers it from the band's records ON THE PHONE. Pure: no screen, no network,
 * no saving. js/oot-assist-ui.js draws the back-and-forth and hands over the records this person's phone already holds.
 *
 *   fresh()                    → an empty conversation (what was last spoken of: a gig, a day, a person, a song)
 *   turn(st, words, d, pick)   → { st, reply }
 *   fromAi(st, words, kind, d) → { st, reply }     the AI only named the lookup; the facts are written here
 *   aiText(words, d)           → the words an AI could get: the band's own names, venues and amounts swapped out, no phone numbers,
 *                                emails or reasons. A name the band doesn't have would still be in it, so:
 *   bandOnly(text)             → whether that line may go: every word in it is an everyday or a band word
 *   reply: { text, open: { to, label } }           an answer, with the one button to the real screen
 *          { text, options: [{ label, pick }] }    it asks back (at most five choices to tap; typing works too)
 *          { ai: true }                            the phone's rules can't read it: the AI may be asked which lookup it is
 *          { form: true }                          not a question: today's form filling takes it
 *          { text, off: true }                     small talk or nothing to do with the band
 *
 *   d: { band, bandName, otherBands, me, role, can: { proposals, pay, contacts }, today, ready, members: [{ id, name }],
 *        events: [{ id, type: 'gig'|'rehearsal', date, title, canceled, startTime, endTime, location }], details: { gigId: … },
 *        busy: [{ date, memberId, band, start, end }], sets: [{ id, name, linkedGigId, state, songs }], proposals: [{ …, owed }] }
 *
 * Never said here, whoever asks: pay amounts, lyrics, chat, phone numbers, emails, why someone is busy. A missing record
 * is "I don't know" or "nothing is set", never a guess, and every answer names the day it is about.
 * Tests: workspace-proof/test/assist-talk.unit.test.mjs and the conversation sets in tools/assist-eval/talk-*.mjs.
 */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  function P() { return node ? require('./oot-assist-parse.js') : root.OOT_ASSIST_PARSE; }
  function str(v) { return v == null ? '' : String(v); }
  function copy(o) { return JSON.parse(JSON.stringify(o)); }

  // ── Saying things ───────────────────────────────────────────────────────────────────────────────────────────────
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], WDS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var NOW = '';   // the day of the line being answered: a day more than half a year away is said with its year
  function day(k) { var p = str(k).split('-'), far = NOW && p[0] !== NOW.slice(0, 4) && Math.abs(Date.parse(k) - Date.parse(NOW)) > 183 * 864e5; return WDS[P().weekday(k)] + ' ' + MON[+p[1] - 1] + ' ' + +p[2] + (far ? ', ' + p[0] : ''); }
  function t12(t) {
    t = str(t).trim(); if (!t) return '';
    var ap = t.match(/^(.*?)\s*([ap])\.?m\.?$/i); if (ap) return ap[1] + ' ' + ap[2].toUpperCase() + 'M';
    var m = t.match(/^(\d{1,2}):(\d{2})/); if (!m) return t;
    return (+m[1] % 12 || 12) + ':' + m[2] + ' ' + (+m[1] >= 12 ? 'PM' : 'AM');
  }
  function list(xs) { return xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]; }
  function n(x, one, many) { return x + ' ' + (x === 1 ? one : many || one + 's'); }
  function clock(s) { return Math.floor(s / 3600) ? Math.floor(s / 3600) + ':' + ('0' + Math.floor(s % 3600 / 60)).slice(-2) + ':' + ('0' + s % 60).slice(-2) : Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function secs(v) { if (typeof v === 'number') return v > 0 ? v : 0; var m = str(v).match(/^(\d{1,3}):(\d{2})$/); return m ? +m[1] * 60 + +m[2] : 0; }
  function q(s) { return '\u201C' + s + '\u201D'; }

  // ── Reading the words ───────────────────────────────────────────────────────────────────────────────────────────
  /** Dictation and phone-keyboard slips in a band's own words, fixed in the working copy only. */
  var SLIPS = [
    [/\bw(?:h)?en'?s\b|\bwen is\b/g, 'when\'s'], [/\bwen\b/g, 'when'], [/\bw(?:h)?ats\b|\bwat's\b/g, 'what\'s'], [/\bw[au]t\b/g, 'what'], [/\bwheres\b/g, 'where\'s'],
    [/\bwhos\b|\bwhose\b(?=\s+(?:busy|out|off|away|free|coming|not|playing|around|got))/g, 'who\'s'], [/\bhasnt\b/g, 'hasn\'t'], [/\bcant\b/g, 'can\'t'],
    [/\b(?:necks|neckst|nekst|nxt|nex|nect)\b/g, 'next'], [/\b(?:are|r|hour)\s+(?=next\b)/g, 'our '], [/\bgigg?s?\b(?=')|\bgigg\b/g, 'gig'],
    [/\bset[\s-]*(?:list|lift|lisp|lest|lst)s?\b/g, 'setlist'], [/\b(?:load|lode|lowed|loaded|low|lo)[\s-]*(?:in|din|inn)\b|\bloading\b/g, 'load-in'],
    [/\bsound[\s-]*(?:check|czech|chick|cheque|chek)\b/g, 'sound check'], [/\breh\w{0,4}[sr]?al(s?)\b/g, 'rehearsal$1'], [/\bpractises?\b|\bpractices\b/g, 'practice'],
    [/\bcancell?ed\b/g, 'canceled'],
    [/\b((?:sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?),? (\d{1,2}(?:st|nd|rd|th))\b(?! (?:of|gig|show|song|rehearsal))/g, '$1 the $2'],   // "friday 15th" is the 15th, not the next Friday
    // Said short: "anyone away for …", "which gigs aren't confirmed", "is Eli back by the 15th".
    [/^(anyone|anybody|everyone|everybody) (?=(?:away|out|off|busy|free|available|around|coming|missing)\b)/, 'is $1 '], [/^how early\b/, 'what time'], [/\b(?:aren't|isn't|not) (?:been |yet )?confirmed\b/g, 'not confirmed'], [/^(?:is|will) (\S+)(?: be)? back (?:by|on|for) /, 'is $1 free on '],
    // Other ways to say the same thing, and words that change nothing.
    [/\b(?:wrap|wraps|wrapping) up\b/g, 'finish'], [/\b(?:roll|rock|turn) up\b/g, 'show up'], [/\bcalled off\b/g, 'canceled'], [/\bgone out\b/g, 'sent'], [/\bmarked (?=busy|unavailable|out|off)/g, ''],
    [/\b(?:actually|even|really|finally|altogether|right (?=now)|exactly)\b ?/g, ''],
    [/\bjan\b\.?/g, 'january'], [/\bfeb\b\.?/g, 'february'], [/\bapr\b\.?/g, 'april'], [/\baug\b\.?/g, 'august'], [/\bsept?\b\.?/g, 'september'], [/\boct\b\.?/g, 'october'], [/\bnov\b\.?/g, 'november'], [/\bdec\b\.?/g, 'december']
  ];
  function read(words) {
    var s = str(words).toLowerCase().replace(/[’‘`´]/g, '\'')
      // A missing apostrophe: every "not" (arent, didnt), "is" (hows, times) and "are/have/will" (theyre, weve) written without one.
      .replace(/\b(is|are|was|were|do|does|did|has|have|had|ca|wo|would|could|should|must|need)nt\b/g, '$1n\'t').replace(/\b(what|when|where|who|why|how|that|there|here|he|she|everyone|everybody|nobody|someone|anyone)s\b/g, '$1\'s').replace(/\b(they|we|you|who|what|there)(re|ve|ll)\b(?<!\bwere|\bwell)/g, '$1\'$2').replace(/\b(i)(m|ve)\b/g, '$1\'$2')
      .replace(/\b(what|which|whats|what's) (time|day|date|key|venue|place|song|set|town|address)s (?=\S)(?!(?:are|were|do|did|does|have|has|had|will|can|could|should|would|we|is|was)\b)/g, '$1 $2\'s ')
      .replace(/^(?:the )?(\d{1,2}(?:st|nd|rd|th))(?=[?.! ]*$)/, 'on the $1');
    SLIPS.forEach(function (x) { s = s.replace(x[0], x[1]); });
    s = s.replace(new RegExp('\\bon (' + WDN.join('|') + ')days\\b', 'g'), 'on any $1day');
    s = P().prep(s).lower.replace(/\s+/g, ' ').trim().replace(/\b(next|the|that|last|this|previous|following|other) 1\b(?!:)/g, '$1 one');   // the number reader makes "the next one" a 1
    // "ok, …", "and …", "so …": how people carry on talking, not part of the question.
    var was; do { was = s; s = s.replace(/^(?:ok(?:ay)?|and|so|well|also|but|alright|all right|great|cool|hey|yo|hi|yeah|yes|no|right|then|please)\b[,.!]?\s+(?=\S)/, ''); } while (s !== was);
    s = s.replace(/\bthe 1st 1\b/g, 'the first one').replace(/\bthe 1st (?=one|gig|show|song|rehearsal)/g, 'the first ');
    return s;
  }
  var TOLD = /^(?:(?:can|could|would|will) you )?(?:please )?(?:(?:tell|show|give|send) me (?:about |if |whether )?|remind me (?=(?:what|when|where|who|which|how)\b))/;
  function norm(s) { return str(s).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function has(hay, needle) { return (' ' + hay + ' ').indexOf(' ' + needle + ' ') >= 0; }

  var PLAIN = /^(?:the|a|an|at|of|and|hall|lodge|club|bar|pub|saloon|room|house|park|lounge|grill|tavern|inn|cafe|theater|theatre|center|centre|street|gig|show|night|party|dance|friday|saturday|sunday|monday|tuesday|wednesday|thursday|live|music|evening|morning|afternoon|set|setlist)$/;
  function key(name) { return norm(name).split(' ').filter(function (w) { return w && !PLAIN.test(w); }); }
  function placeOf(d, g) { return str((d.details[String(g.id)] || {}).venue || g.venue).trim(); }
  /** "at Maple Hall"; a gig with no place yet goes by its own name in quotes, never as if that were a place. */
  function atPlace(d, g) { return placeOf(d, g) ? 'at ' + placeOf(d, g) : str(g.title).trim() ? q(str(g.title).trim()) : 'with no name yet'; }
  function venueOf(d, g) { return str((d.details[String(g.id)] || {}).venue || g.venue || g.title || 'the gig'); }
  /** Its setlist's own name ("the Fair set"), when that is more than the word set. */
  function setNames(d, g) { return (d.sets || []).filter(function (x) { return String(x.linkedGigId || '') === String(g.id); }).map(function (x) { return norm(x.name); }).filter(function (nm) { return key(nm).length && nm.split(' ').length > 1; }); }
  /** Gigs the words name by venue or title ("the Elks", "Maple Hall"): every telling word of the name must be there. */
  function named(low, d) {
    var w = norm(low).replace(/\bvalentines? day\b(?! (?:gig|show|dance|party|one)\b)/g, 'zz'), all = gigs(d, true);   // Valentine's Day is a date, whatever a gig is called
    var full = all.filter(function (g) {
      if (setNames(d, g).some(function (nm) { return has(w, nm); })) return true;
      return [venueOf(d, g), g.title].some(function (nm) { var k = key(nm); return has(w, norm(nm)) && norm(nm).split(' ').length > 1 || (k.length && k.join('').length >= 4 && k.every(function (x) { return has(w, x) || has(w, x + 's'); })); });
    });
    return full.length ? full : partNamed(w, d, all);
  }
  /** Part of a name ("the fair", "the garden thing"), when only one gig has that word: one still to come first, else one
   *  that has been. Never a word that means something else in a question, a day, a bandmate or the band's own name. */
  var NOT_PART = /^(?:the|a|an|at|of|and|in|on|for|by|our|my|new|old|big|day|gig|show|night|live|music|evening|morning|afternoon|set|setlist|year|years|week|weeks|month|months|weekend|today|tomorrow|(?:sun|mon|tues|wednes|thurs|fri|satur)day)$/;
  function partNamed(w, d, all) {
    if (!all.length) return [];
    var own = norm(d.bandName); if (own) w = (' ' + w + ' ').split(' ' + own + ' ').join(' ').trim();
    var mates = (d.members || []).map(function (m) { return norm(m.name); }).join(' '), words = w.split(' '), one = [];
    var tunes = titlesIn(w, d).join(' ');
    words.forEach(function (x, i) {
      if (x.length < 4 || NOT_PART.test(x) || IDEA[x] || EMPTY[x] || LIMIT.test(x) || MONTHS.indexOf(x) >= 0 || has(mates, x) || has(tunes, x)) return;
      // "Blue Note" isn't part of "Blue Moon": the words beside it have to be ordinary ones, or that name's.
      var hits = all.filter(function (g) { return has(norm(venueOf(d, g) + ' ' + str(g.title)), x); }), okBy = function (y) { return !y || IDEA[y] || EMPTY[y] || PLAIN.test(y) || MONTHS.indexOf(y) >= 0 || /\d/.test(y) || hits.some(function (g) { return has(norm(venueOf(d, g) + ' ' + str(g.title)), y); }); };
      if (!okBy(words[i + 1]) || !/^(?:the|at|for|our|in|is|are|from|to|before|after|about)$/.test(words[i - 1] || 'the') && !okBy(words[i - 1])) return;
      if (PLAIN.test(x) && words[i - 1] !== 'the') return;   // "the party", "the lodge": said as a name; "party" alone isn't
      var hit = hits, soon = hit.filter(function (g) { return g.date >= d.today; });
      one.push(hit.length === 1 ? hit : soon.length === 1 && !past(w) ? soon : soon.length > 1 && soon.length < 5 && words[i - 1] === 'the' && !past(w) ? soon : []);
    });
    one = one.filter(function (h) { return h.length; });
    return one.length && one.every(function (h) { return h.length === one[0].length && h[0] === one[0][0]; }) ? one[0] : [];
  }
  /** First names that are also ordinary words count only when written with a capital, past the first word. */
  var WORDY = /^(?:will|may|mark|art|bill|grace|rich|hope|joy|faith|grant|chase|drew|pat|rob|sue|gene|frank|jack|june|april|august|summer|dawn|rose|ray|sky|miles|chance|king|major|guy|red|ty|don|rock|melody|harmony|song|song's)$/;
  function people(low, raw, d, sure) {
    var w = norm(low), out = [], ask = null;
    (d.members || []).forEach(function (m) { if (has(w, norm(m.name)) && norm(m.name)) out.push(m); });
    var full = out.map(function (m) { return norm(m.name).split(' ')[0]; });
    var by = {};
    (d.members || []).forEach(function (m) { var f = norm(m.name).split(' ')[0]; if (f.length > 1 && full.indexOf(f) < 0 && (has(w, f) || has(w, f + 's') && f.length > 2)) (by[f] = by[f] || []).push(m); });
    Object.keys(by).forEach(function (f) {
      if (!sure && WORDY.test(f) && !new RegExp('\\S\\s+' + f.charAt(0).toUpperCase() + f.slice(1) + '\\b').test(str(raw))) return;
      if (by[f].length > 1) ask = by[f]; else out.push(by[f][0]);
    });
    return { list: out, ask: ask };
  }
  function first(m, d) {
    var f = str(m.name).trim().split(/\s+/)[0];
    var twin = (d.members || []).some(function (x) { return x !== m && String(x.id) !== String(m.id) && str(x.name).trim().split(/\s+/)[0] === f; });
    return twin ? str(m.name).trim() : f;
  }
  function byId(d, id) { return (d.members || []).filter(function (m) { return String(m.id) === String(id); })[0] || null; }

  // ── Days ────────────────────────────────────────────────────────────────────────────────────────────────────────
  var add = function (k, x) { return P().addDays(k, x); };
  function monday(k) { return add(k, -((P().weekday(k) + 6) % 7)); }
  function weekend(k) { var m = monday(k); return { from: add(m, 4), to: add(m, 6) }; }
  var MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  function monthRange(y, m) { var a = y + '-' + ('0' + (m + 1)).slice(-2) + '-01'; var b = m === 11 ? (y + 1) + '-01-01' : y + '-' + ('0' + (m + 2)).slice(-2) + '-01'; return { from: a, to: add(b, -1), month: true }; }
  // ── Looking back, and stretches of days ─────────────────────────────────────────────────────────────────────────
  var DID = /\b(?:did|have|had) (?:we|i|they) (?:\w+ )?(?:play|played|go|gone|start|open|close|do|done|have|had|rehearse|rehearsed|practice|practiced|end|finish|perform|performed|use|used)\b|\bwe (?:\w+ )?played\b|\bwere we\b/, WAS = /\b(?:was|were|did)\b/;
  function past(low) { return (DID.test(low) || WAS.test(low)) && !/\bsupposed to\b|\byet\b/.test(low); }
  var HERE = '9999-12-31', START = '0000-01-01', WDN = ['sun', 'mon', 'tues', 'wednes', 'thurs', 'fri', 'satur'];
  /** The stretches days() doesn't read: a year, "after January 5", "before February", "between … and …", "on a Saturday", "last week". → like days(), or null */
  function stretch(low, d) {
    low = low.replace(/\b(?:2nd|3rd|4th) (?=(?:gig|show|rehearsal|one|song|set)\b)/g, '');
    var today = d.today, y0 = +today.slice(0, 4), m, back = past(low), did = DID.test(low), yest = add(today, -1);
    var wm = low.match(new RegExp('\\b(?:(?:a|any|every|free|open|next|which|what) )?(' + WDN.join('|') + ')days?\\b(?=.*\\b(' + MONTHS.join('|') + ')\\b)')), wp = wm && new RegExp('days\\b|^(?:a|any|every|free|open|which|what) ').test(wm[0]);
    if (wp && !new RegExp(wm[2] + ' \\d').test(low)) { var im0 = MONTHS.indexOf(wm[2]), c0 = +today.slice(5, 7) - 1, W0 = monthRange(back ? (im0 > c0 ? y0 - 1 : y0) : im0 < c0 ? y0 + 1 : y0, im0); return { from: !back && W0.from < today ? today : W0.from, to: W0.to, wd: [WDN.indexOf(wm[1])], say: 'on a ' + cap(wm[1]) + 'day in ' + MON[im0] }; }
    if (/\bday before yesterday\b/.test(low)) return { date: add(today, -2) };
    if (/\byesterday\b|\blast night\b/.test(low)) return { date: yest };
    if ((m = low.match(/\b(\d{1,2}|a|an|1|one|two|three) (day|week|month)s? ago\b/))) { var k0 = { a: 1, an: 1, one: 1, two: 2, three: 3 }[m[1]] || +m[1]; if (m[2] === 'day') return { date: add(today, -k0) }; if (m[2] === 'week') return { from: add(monday(today), -7 * k0), to: add(monday(today), -7 * k0 + 6) }; var mb = +today.slice(5, 7) - 1 - k0; return monthRange(y0 + Math.floor(mb / 12), (mb % 12 + 12) % 12); }
    if (/\blast weekend\b/.test(low)) { var lw = weekend(add(today, -7)); return weekend(today).to < today ? weekend(today) : lw; }
    if (/\blast week\b/.test(low)) return { from: add(monday(today), -7), to: add(monday(today), -1) };
    if (/\blast month\b/.test(low)) { var mp = +today.slice(5, 7) - 2; return monthRange(mp < 0 ? y0 - 1 : y0, (mp + 12) % 12); }
    if (/\bweekend after next\b/.test(low)) return weekend(add(weekend(today).from, 14));
    if (/\bthis weekend (?:or|and) (?:the )?next\b/.test(low)) return { from: weekend(today).from, to: add(weekend(today).to, 7), wd: [5, 6, 0], say: 'this weekend or next' };
    if ((m = low.match(/\b(\d{1,2}|two|three|four) (day|week)s? from (?:now|today)\b/))) { var kf = add(today, ({ two: 2, three: 3, four: 4 }[m[1]] || +m[1]) * (m[2] === 'day' ? 1 : 7)); return m[2] === 'day' ? { date: kf } : { from: monday(kf), to: add(monday(kf), 6) }; }
    if (/\bweek after next\b/.test(low)) return { from: add(monday(today), 14), to: add(monday(today), 20) };
    if ((m = low.match(/\b(?:in|within|over|for|during)? ?(?:the )?(?:next |coming )?(\d{1,2}|a couple of|two|three|four) (day|week|month)s?\b(?! (?:ago|from|later|after|before))/)) && /\b(?:in|within|next|coming)\b/.test(m[0])) { var x = { two: 2, 'a couple of': 2, three: 3, four: 4 }[m[1]] || +m[1]; return { from: today, to: add(today, x * { day: 1, week: 7, month: 30 }[m[2]]), say: 'in the next ' + n(x, m[2]) }; }
    var month = '(' + MONTHS.join('|') + ')', found = P().findDates(low, today), ym = low.match(/\b(this|next|last) year\b/), yn = !found.length && low.match(/\b(20\d\d)\b/);
    if (/\b(?:rest|end|out) of (?:the|this) year\b|\bof the year\b/.test(low)) ym = [0, 'this'];
    var mm = !found.length && low.match(new RegExp('\\b(?:(after|before|by|until|till|since|through|to|from) )?(?:the )?(end of )?' + month + '\\b'));
    var two = !found.length && low.match(new RegExp('\\b' + month + '(?:,? (?:or|and|to|through|until) )' + month + '\\b'));
    if (two) { var m1 = MONTHS.indexOf(two[1]), m2 = MONTHS.indexOf(two[2]), near = (m2 - m1 + 12) % 12, y1 = back ? (m1 > +today.slice(5, 7) - 1 ? y0 - 1 : y0) : m1 < +today.slice(5, 7) - 1 ? y0 + 1 : y0; if (near === 1 || !/ (?:or|and) /.test(two[0])) return { from: monthRange(y1, m1).from, to: monthRange(y1 + (m2 < m1 ? 1 : 0), m2).to, say: near === 1 ? 'in ' + MON[m1] + ' or ' + MON[m2] : 'from ' + MON[m1] + ' through ' + MON[m2] }; }
    if (yn && mm) return monthRange(+yn[1], MONTHS.indexOf(mm[3]));
    if (ym || yn) {
      var y = yn ? +yn[1] : y0 + { 'this': 0, next: 1, last: -1 }[ym[1]];
      return y === y0 ? (back ? { from: y + '-01-01', to: yest, say: 'so far in ' + y } : { from: today, to: y + '-12-31', say: 'in the rest of ' + y }) : { from: y + '-01-01', to: y + '-12-31', say: 'in ' + y };
    }
    if (/\bend of (?:the|this) month\b/.test(low)) return { from: today, to: monthRange(y0, +today.slice(5, 7) - 1).to };
    if (mm) {
      var mi = MONTHS.indexOf(mm[3]), cm = +today.slice(5, 7) - 1, R = monthRange(back || mm[1] === 'since' ? (mi > cm ? y0 - 1 : y0) : mi < cm ? y0 + 1 : y0, mi), N = MON[mi] + ' ' + R.from.slice(0, 4);
      if (!mm[1] && !back) return null;
      if (!mm[1] || mm[1] === 'to' || mm[1] === 'through') return mm[1] ? { from: back ? START : today, to: R.to, say: 'through ' + N } : R;
      if (mm[1] === 'after') return { from: add(R.to, 1), to: back ? yest : HERE, say: 'after ' + N };
      if (mm[1] === 'since' || mm[1] === 'from') return { from: R.from, to: mm[1] === 'since' && (back || R.from < today) ? yest : HERE, say: (mm[1] === 'since' ? 'since ' : 'from ') + N + (mm[1] === 'since' ? '' : ' on') };
      return { from: back ? START : today, to: mm[2] ? R.to : add(R.from, -1), say: mm[2] ? 'by the end of ' + N : 'before ' + N };
    }
    if (!found.length || /\bweekend\b/.test(low)) {
      if ((m = low.match(new RegExp('\\b(' + WDN.join('|') + ')days\\b|\\b(weekdays|weeknights?|weekends)\\b')))) return { from: back ? START : today, to: back ? yest : HERE, wd: m[1] ? [WDN.indexOf(m[1])] : /weekends/.test(m[2]) ? [5, 6, 0] : [1, 2, 3, 4], say: 'on ' + (m[1] ? cap(m[1]) + 'days' : /weekends/.test(m[2]) ? 'weekends (Friday to Sunday)' : 'weekdays (Monday to Thursday)') };
      return null;
    }
    var nw = low.match(new RegExp('\\b(first|1st|2nd|3rd|4th|last) (' + WDN.join('|') + ')day (?:in|of) ' + month + '\\b'));
    if (nw) { var im = MONTHS.indexOf(nw[3]), ic = +today.slice(5, 7) - 1, Rm = monthRange(back ? (im > ic ? y0 - 1 : y0) : im < ic ? y0 + 1 : y0, im), ks = []; for (var kk = Rm.from; kk <= Rm.to; kk = add(kk, 1)) if (P().weekday(kk) === WDN.indexOf(nw[2])) ks.push(kk); return { date: nw[1] === 'last' ? ks.pop() : ks[{ first: 0, '1st': 0, '2nd': 1, '3rd': 2, '4th': 3 }[nw[1]]] }; }
    if (/\bweek of (?:the )?$/.test(low.slice(0, found[0].at))) return { from: monday(found[0].date), to: add(monday(found[0].date), 6) };
    if (/\b(?:around|near|close to) (?:the )?$/.test(low.slice(0, found[0].at)) && !/^on\b/.test(low.slice(found[0].at))) return { from: add(found[0].date, -3), to: add(found[0].date, 3) };
    // One day, or two: what stands before it ("after", "before", "between … and") says how it is meant.
    var o = found[0], words = low.slice(o.at, o.at + o.len), wd = words.match(new RegExp('^(?:on )?(?:(?:this|last) )?(' + WDN.join('|') + ')day$')), lead = low.slice(0, o.at).replace(/\bon $|\bthe $/g, '').trim();
    var prev = function (k) {   // the latest one that isn't still to come
      if (/\d{4}/.test(words)) return k;
      if (wd) { while (k >= today) k = add(k, -7); return k; }
      if (new RegExp('[/]|\\b(?:' + MON.join('|').toLowerCase() + ')').test(words)) return k > today ? (+k.slice(0, 4) - 1) + k.slice(4) : k;
      for (var i = 0; i < 12 && k > today; i++) { var mo = +k.slice(5, 7) - 1; k = (mo ? k.slice(0, 4) : +k.slice(0, 4) - 1) + '-' + ('0' + (mo || 12)).slice(-2) + k.slice(7); }
      return k;
    };
    if (wd && /\b(?:a|any|every)$/.test(lead) || wd && new RegExp('\\b' + wd[1] + 'day (?:gigs|shows|rehearsals|nights)\\b').test(low)) return { from: back ? START : today, to: back ? yest : HERE, wd: [WDN.indexOf(wd[1])], say: 'on a ' + cap(wd[1]) + 'day' };
    var k = o.date, l = lead.match(/\b(after|before|by|until|till|since|from|past|starting|between|through|last)(?: the)?(?: (?:gig|show|rehearsal|practice)(?: on)?)?$/), rel = l && l[1];
    if (rel === 'last') return { date: prev(k) };
    if (found[1] && !found[1].span) {
      var mid = low.slice(o.at + o.len, found[1].at).replace(/\b(?:the|on)\b/g, '').trim(), a = o.date, b = found[1].date;
      if (/^(?:to|through|thru|until|till|-|\u2013)$/.test(mid) || rel === 'between') { if (b < a) b = (+b.slice(0, 4) + 1) + b.slice(4); return { from: a, to: b }; }
      if (/^(?:or|and|,|&)$/.test(mid)) return { from: a < b ? a : b, to: a < b ? b : a, days: [a, b], say: 'on ' + day(a) + ' or ' + day(b) };
    }
    if (rel === 'since') { k = prev(k); return { from: k, to: yest, say: 'since ' + day(k) }; }
    // "After January 5", said on January 6: the one just gone, not next year's.
    if (back && rel || rel && k > add(today, 183) && prev(k) >= add(today, -62)) k = prev(k);
    if (rel && !back && k < today && /^(?:after|past|from|starting)$/.test(rel)) return { from: today, to: HERE, say: 'after ' + day(k) };
    if (rel === 'after' || rel === 'past') return { from: add(k, 1), to: back ? yest : HERE, say: 'after ' + day(k) };
    if (rel === 'from' || rel === 'starting') return { from: k, to: HERE, say: 'from ' + day(k) + ' on' };
    if (rel === 'before') return { from: back ? START : today, to: add(k, -1), say: 'before ' + day(k) };
    if (/^(?:by|until|till|through)$/.test(rel || '')) return { from: back ? START : today, to: k, say: 'from today through ' + day(k) };
    if (back && !found[1] && !o.alt && o.date > today) {
      var there = function (k) { return (d.events || []).some(function (e) { return e.date === k; }); }, bk = prev(k);
      // "What was the load-in on the 15th again?" may be about one still to come; "did we play on the 15th?" can't be.
      return { date: !did && !/\b(?:busy|free|out|away|off|available)\b/.test(low) && !there(bk) && there(k) ? k : bk };
    }
    return null;
  }
  /** The day or days the words name. → { date } | { from, to } | { alts: [a, b] } | { needs: true } (it leans on a day nobody has said) | {} */
  function days(low, f, d) {
    var today = d.today, m, base = f.date || (f.range && f.range.to) || '', st = stretch(low, d);
    if (st) return st;
    var found = P().findDates(low.replace(/\b(?:this|next|that) weekend\b|\b(?:2nd|3rd|4th) (?=(?:gig|show|rehearsal|one|song|set)\b)/g, ' '), today);
    if (/\bweekend (?:of|around)\b/.test(low) && found[0]) return weekend(found[0].date);
    if (/\bweekend (?:after|before)\b/.test(low) && !found.length) return !base ? { needs: true } : weekend(add(weekend(base).from, /\bbefore\b/.test(low) ? -7 : 7));
    if (/\bnext weekend\b/.test(low)) return weekend(add(weekend(today).from, 7));
    if (/\bthis weekend\b|^(?:the )?weekend\b/.test(low)) return weekend(today);
    if (/\b(?:that|the same) weekend\b/.test(low)) return base ? weekend(base) : { needs: true };
    if (/\b(?:today|tonight)\b/.test(low)) return { date: today };
    if (/\bday after tomorrow\b/.test(low)) return { date: add(today, 2) };
    if ((m = low.match(/\b(day|night|evening) (after|before)\b|\b(?:the )?(?:next|following) (day|night)\b/)) && !found.length) return base ? { date: add(f.range && !f.date && m[2] === 'before' ? f.range.from : base, m[2] === 'before' ? -1 : 1) } : { needs: true };
    if (/\bweek (?:after|later)\b/.test(low) && !found.length) return !base ? { needs: true } : /\ba week later\b/.test(low) ? { date: add(base, 7) } : { from: add(monday(base), 7), to: add(monday(base), 13) };
    if (/\bnext week\b/.test(low)) return { from: add(monday(today), 7), to: add(monday(today), 13) };
    if (/\bthis week\b/.test(low)) return { from: today, to: add(monday(today), 6) };
    if (/\bthat week\b/.test(low)) return base ? { from: monday(base), to: add(monday(base), 6) } : { needs: true };
    if (/\bthis month\b/.test(low)) return Object.assign(monthRange(+today.slice(0, 4), +today.slice(5, 7) - 1), { from: today });
    if (/\bnext month\b/.test(low)) { var mo = +today.slice(5, 7); return monthRange(+today.slice(0, 4) + (mo === 12 ? 1 : 0), mo % 12); }
    if (!found.length && (m = low.match(/\b(january|february|april|june|july|august|september|october|november|december|(?:in|for|during|about) (?:march|may))\b/))) {
      var mi = MONTHS.indexOf(m[1].split(' ').pop()), y = +today.slice(0, 4) + (mi < +today.slice(5, 7) - 1 ? 1 : 0);
      if (!/september/.test(m[1]) || /\b(?:in|for|during|about|any|this|next) september\b/.test(low)) return monthRange(y, mi);   // September is a song too
    }
    if (found.length) {
      if (found[1] && found[1].span) return { from: found[0].date, to: found[1].date };
      var o = found[0], k = o.date;
      if (o.alt) return { alts: [o.date, o.alt].sort() };
      // A day already gone ("the Dec 19 gig"): last year's, when that is where the band's record is.
      var back = (+k.slice(0, 4) - 1) + k.slice(4), on = function (x) { return (d.events || []).some(function (e) { return e.date === x; }); };
      return { date: !on(k) && on(back) ? back : k };
    }
    if (/\b(?:that|the same|this) (?:day|night|date|evening)\b/.test(low)) return base ? (f.date ? { date: f.date } : copy(f.range)) : { needs: true };
    return {};
  }
  function span(w) { return w.say ? w.say.replace(/^(?:on|in|from) /, '') : w.date ? day(w.date) : w.month ? MON[+w.from.slice(5, 7) - 1] + (w.from.slice(8) !== '01' ? ' (from today)' : '') : day(w.from) + ' to ' + day(w.to); }
  function pre(w) { return w.date ? 'on ' : w.month ? 'in ' : 'from '; }
  function on(w) { return w.say || pre(w) + span(w); }
  function inside(k, w) { return w.date ? k === w.date : k >= w.from && k <= w.to && (!w.wd || w.wd.indexOf(P().weekday(k)) >= 0) && (!w.days || w.days.indexOf(k) >= 0); }

  // ── The records ─────────────────────────────────────────────────────────────────────────────────────────────────
  function byDate(a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }
  /** Minutes into the evening's day: a set at 12:30 AM ends that night, and one with no time comes last. */
  function mins(t) { var m = t12(t).match(/^(\d{1,2})(?::(\d{2}))? ([AP])M$/); if (!m) return 9999; var x = (+m[1] % 12 + (m[3] === 'P' ? 12 : 0)) * 60 + +(m[2] || 0); return x < 300 ? x + 1440 : x; }
  function byTime(d) { var at = function (e) { return mins(e.type === 'gig' ? det(d, e).settime : e.startTime); }; return function (a, b) { return byDate(a, b) || at(a) - at(b) || (str(a.id) < str(b.id) ? -1 : str(a.id) > str(b.id) ? 1 : 0); }; }
  function of(d, type, all) { return (d.events || []).filter(function (e) { return e && e.type === type && e.date && (all || !e.canceled); }).sort(byTime(d)); }
  function gigs(d, all) { return of(d, 'gig', all); }
  function noun(e) { return e.type === 'gig' ? 'gig' : 'rehearsal'; }
  function find(d, id) { return id ? (d.events || []).filter(function (e) { return String(e.id) === String(id); })[0] || null : null; }
  function det(d, g) { return d.details[String(g.id)] || {}; }
  /** Two that day: the time says which. */
  function when(d, e) { var t = e.type === 'gig' ? det(d, e).settime : e.startTime, two = (d.events || []).some(function (x) { return x !== e && x.type === e.type && x.date === e.date && !x.canceled; }); return two && t ? ', ' + t12(t) : ''; }
  function called(d, e) { return 'the ' + day(e.date) + when(d, e) + ' ' + (e.type === 'gig' ? 'gig ' + atPlace(d, e) : 'rehearsal'); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  /** One line on a gig or rehearsal: the day, the place, the time. */
  function line(d, e) {
    if (e.type === 'rehearsal') return day(e.date) + (e.startTime ? ' at ' + t12(e.startTime) : '') + (e.location ? ', ' + e.location : '');
    var x = det(d, e);
    return day(e.date) + (placeOf(d, e) ? ' at ' + placeOf(d, e) + (x.settime ? ', set at ' + t12(x.settime) : ', no set time yet') : ', ' + atPlace(d, e) + (x.settime ? ', set at ' + t12(x.settime) + ', no place set yet' : ', no place or set time yet')) + (x.booking === 'hold' ? ' (on hold, not confirmed)' : '') + (e.canceled ? ' (canceled)' : '');
  }
  function busyIn(d, w, id) { return (d.busy || []).filter(function (b) { return inside(b.date, w) && (id == null || b.band || String(b.memberId) === String(id)); }).sort(byDate); }
  function hours(b) { var a = t12(b.start), z = t12(b.end); return a && z ? a + '\u2013' + z : a ? 'from ' + a : z ? 'until ' + z : ''; }

  // ── The buttons: one per answer ─────────────────────────────────────────────────────────────────────────────────
  function openEv(e) { return { to: (e.type === 'gig' ? 'gig:' : 'rehearsal:') + e.id, label: e.type === 'gig' ? 'Open the gig' : 'Open the rehearsal' }; }
  function openCal(k) { return { to: k ? 'calendar:' + k : 'calendar', label: 'Open Calendar' }; }
  var OPEN = { pay: { to: 'pay', label: 'Open Pay' }, mates: { to: 'mates', label: 'Open Mates' }, chat: { to: 'chat', label: 'Open Chat' }, songs: { to: 'songs', label: 'Open Songs' },
    proposals: { to: 'proposals', label: 'Open proposals' }, bands: { to: 'bands', label: 'Your bands' } };

  // ── What is being asked ─────────────────────────────────────────────────────────────────────────────────────────
  var Q = /^(?:who|what|when|where|which|why|how|is|are|am|do|does|did|has|have|any|anyone|anybody|can|could|will|was|were|whereabouts|got)\b|^(?:the |our )?(?:next|last|first|1st) (?:gig|show|rehearsal|practice|one)\b/;
  var DO = /^(?:can you |could you |will you |would you )?(?:please )?(?:add|book|propose|move|change|make|build|create|draft|tell|remind|announce|let|suggest|split|pay (?:me|everyone|the)|reimburse|mark|block|post|send|put|schedule|rehearse|set up|offer|cancel|delete|remove|scrap|drop|reschedule|push|swap|rename|edit|publish|invite|write|email|text|message|notify)\b/;
  var STEP_ON = /^(?:the )?(?:next|following)$|\b(?:the )?(?:one|gig|show|rehearsal|practice|date) (?:after|following)(?: (?:that|this|it))?$|\bafter (?:that|this|it)(?: one)?$|\bnext one\b|\bthe following (?:one|gig|show|rehearsal)\b/;
  var STEP_BACK = /^(?:previous|before that)$|\b(?:the )?(?:one|gig|show|rehearsal|practice) before(?: (?:that|this|it))?$|\bbefore (?:that|this|it)(?: one)?$|\bprevious one\b/;
  /** "After Sunday's practice, when do we …": the question comes second. */
  var Q2 = /^(?:after|before|on|for|at|with|once) .{3,40}?,? (?:when|where|who|what|which|how) (?:do|does|are|is|can|will|time|many)\b/;
  var Q3 = /\S (?:what|when|where|who|which|how)(?:'s| (?:is|are|do|does|did|time|many)) /;
  function asks(low) { return Q.test(low) || Q2.test(low) || Q3.test(low); }
  /** Things a musician may well ask that no record holds. */
  var NO_RECORD = /\b(?:parking|park|dress code|dress|wear|outfit|wearing|backline|pa system|food|meal|hotel|guest list|capacity|stage size|indoors?|outdoors?|outside|tickets?|cover charge|merch|contact|sound (?:guy|person|engineer))\b/;
  var BANDISH = /\b(?:gigs?|shows?|play(?:s|ed|ing)?|perform\w*|rehears\w*|practice|jam|sets?|setlists?|songs?|tunes?|band|bandmates?|venues?|busy|free|available|plans|dates?|calendar|load-in|sound check|stage|book(?:ed|ing)?|club|on stage)\b/;

  /** Words that change what is asked and that nothing below works out: better to say so than to answer something else. */
  var LIMIT = /\b(?:except|besides|other than|apart from|aside from|excluding|without|have no|has no|with no|don't have|doesn't have|haven't got|aren't|not at|biggest|smallest|busiest|earliest|latest|farthest|closest|nearest|best|worst|most(?! recent)|least|fewest|back[- ]to[- ]back|in a row|how often|how many times|every other|usually|normally|average|both|twice|easter|thanksgiving|spring|summer|autumn|this fall|winter|holidays?)\b|\b(?:longest|shortest) (?:gig|show|rehearsal)\b|\b(?:gig|show|rehearsal) (?:is|was) (?:the )?(?:longest|shortest)\b|\b(?:next|first|1st|any|our|a|what|which) free (?:day|night|date|weekend)s?\b|\bnot playing\b|\bhow (?:long|far|many \w+) (?:is it |are there )?between\b|\b(?:day|night|week|weekend) (?:before|after) (?:the|our|that) (?:\w+ )?(?:gig|show|rehearsal)\b/;
  var HOURS = /\b(?:before|after|past|by) (?:\d{1,2}(?::\d{2})?|noon|midnight)(?: ?(?:am|pm|o'clock))?\b(?![\/-]|st|nd|rd|th)/;
  /** → { kind, field?, … } or null when the rules can't tell. */
  function kindOf(low, f) {
    var m, fg = low.match(/\b(?:gigs?|shows?|rehearsals?|practice)\b(?: coming up| next| this month)?((?: (?!and (?:is|are|who|what|where|when|can|will|does)\b)[a-z']+){0,8}?) (?:(not |n't )?(?:free|available)|(busy|unavailable|away|out)|(can't|cannot|can not|won't|not|can|able to|could) ?(?:not )?(?:make|do|play|come))\b/) || low.match(/\b(?:which|what|any) (?:gigs?|shows?|rehearsals?)()() (?:is|are|can|does|will|would) .*?(?:(busy)|(can't|not) .*(?:make|do|play)|make|do|play|free|available)\b/);
    if (fg && /^(?:who|is|are|when's everyone|can)\b/.test(low) && !/\bgigs? (?:that )?(?:everyone|everybody|nobody)\b/.test(low)) fg = null;
    if (fg && !/\b(?:everyone|everybody|all of us|we're all|we all|we are all|nobody|no one|i|i'm|he|she|they|he's|she's|they're|someone|somebody|anyone|anybody)\b/.test(fg[1]) && !/^ (?:that |where |when |which )?[a-z]+(?: and [a-z]+)?(?:'s| is| are| can| has| have| will|$)/.test(fg[1]) && fg[1] && !/^ (?:is|are|can|does|will|would) (?!we\b)[a-z]+$/.test(fg[1]) || fg && (!fg[1] && !/^(?:which|what|any)\b/.test(low) || /^ (?:is|are|can|does|will|do|would|we|we're|do we)(?: we)?$/.test(fg[1]))) fg = null;
    if (fg) {
      var none = /\b(?:nobody|no one)\b/.test(low), neg = !!(fg[2] || fg[3] || (fg[4] && /n't|not/.test(fg[4])) || /\bnot\b|n't\b/.test(low));
      if (none && !neg || /\bnot (?:everyone|everybody|all)\b/.test(low)) return { kind: 'cant' };
      return { kind: 'freegig', all: none || /\b(?:everyone|everybody|all of us|we're all|we all|we are all|anyone|anybody|someone|somebody)\b/.test(low), busy: neg && !none };
    }
    if (/\bdouble[- ]?booked\b|\b(?:gigs?|shows?|rehearsals?|practice|things)\b.*\b(?:on|in) (?:the same|one|a single) day\b/.test(low) && !/\b(?:tell|the \d)/.test(low)) return { kind: 'clash' };
    if (new RegExp('\\b(?:which|what|any|next|first|1st)\\b.*\\b(?:' + WDN.join('|') + ')days?\\b').test(low) && /\b(?:free|open|available|clear)\b/.test(low) && !/\bwho\b|\bopen (?:with|proposal)/.test(low) && !/\b(?:gigs?|shows?|rehearsals?)\b/.test(low)) return { kind: 'opendays' };
    if (/\b(?:everyone|everybody|anyone|anybody|people) (?:around|free|available|busy|out|away)[?]*$/.test(low) && !/\bwhen\b/.test(low)) return { kind: 'busy' };
    if (/\b(?:did|do|have) (?:we|i) (?:have |do |got )?anything\b|\bwhat (?:did|have|do) (?:we|i) (?:do|got|have|have on)\b(?! (?:to|for))(?!.*\b(?:coming up|next|songs?|setlist|sets?)\b)/.test(low)) return { kind: 'day' };
    if (/\bwhat (?:did|do) (?:we|i) play\b/.test(low)) return { kind: 'song', at: 'list' };
    if (/\b(?:did|have|had) (?:we|i) (?:have|had) (?:a |any |another )?(rehearsal|practice|gig|show)/.test(low)) return { kind: 'event', type: /\b(?:rehearsal|practice)/.test(low) ? 'rehearsal' : 'gig' };
    if (/\bhow many (?:\w+ ){0,2}(?:gigs|shows)\b|\bhow (?:long|many days|soon) (?:until|till|before|is it (?:until|till)) (?!.*\brehears)|\bwhat (?:day|date)\b.*\b(?:gig|show)\b|^(?:the |our )?(?:first|1st) (?:gig|show)\b|\bwhat(?:'s| is) (?:the |our )?(?:first|1st) (?:gig|show)\b/.test(low)) return { kind: 'event' };
    if (/\bwho(?:'s)? (?:all )?(?:can|could|can't|cannot|was|were)(?: not|n't)? (?:play|make|do|come|busy|free|out|off|away|available|unavailable)\b/.test(low)) return { kind: 'busy' };
    if (/\bwho(?:'s| is| are|'re)? (?:all |else (?:is )?)*(?:in|on) (?:this|the|our|my) (?:band|group|line[- ]?up|roster)\b|\b(?:who are|name|list) (?:all )?(?:the |our |my )?(?:band ?mates|(?:band |other )?members|people in)\b|\bhow many (?:\w+ )?(?:people|members|bandmates|of us)\b.*\b(?:band|group|there)\b/.test(low)) return { kind: 'members' };
    if (/\blyrics?\b|\bwords (?:to|for|of) /.test(low)) return { kind: 'lyrics' };
    if (/\bchat\b|\bwhat did .{1,30} (?:say|write|post|text)\b|\bmessages?\b|\bdms?\b/.test(low)) return { kind: 'chat' };
    if (/\b(?:phone|cell|e-?mails?)\b|(?:\b(?:his|her|their|my)|'s) (?:number|contact|digits)\b|\bcontact (?:info|details)\b|\bnumbers? for\b/.test(low)) return { kind: 'contact' };
    if (/\bhow much\b(?! time)|\b(?:pay|pays|paid|paying|fee|money|deposit|cut|payout|wages?)\b|\bwhat(?:'s| is| are| am| do| does)\b.{1,24}\b(?:getting|making|earning|get|make|earn)\b$/.test(low.replace(/[?.!]+$/, ''))) return { kind: 'pay' };
    if (/^why\b|\bhow come\b|\breason\b|\bwhat's wrong with\b|\bwhat(?:'s| is) .{1,20} (?:doing|up to)\b/.test(low)) return { kind: 'why' };
    if (P().questionOf(low) === 'whoNotAnswered' || /\bproposals?\b|\bvot(?:e|ed|es|ing)\b/.test(low)) return { kind: 'votes' };
    if (/^did (?!(?:we|you|i|he|she|they|it|the)\b)[a-z]+(?: [a-z]+)? play\b/.test(low)) return { kind: 'lineup' };
    if (/\bwho(?:'s| is| are)? (?:all )?(?:playing|on (?:drums|bass|guitar|keys|vocals))\b|\bline[- ]?up\b/.test(low)) return { kind: 'lineup' };
    if (/\b(?:which|what) (?:days|dates) (?:is|are|am|will) .{1,24}\b(?:busy|unavailable|away|out|off)\b/.test(low)) return { kind: 'busydays' };
    if (/\bwhen(?:'s| is| am| are| will)\b.{1,24}\b(?:busy|free|available|around|away|out)\b/.test(low)) return { kind: 'busydays' };
    if (/^(?:can|could|will|does|is) (?!(?:we|you|i)\b)\S+(?: \S+)? (?:make|do|play|playing|come|coming|able)\b/.test(low) && !/\bsong\b|^(?:is|does) (?:the|that|this|it|there)\b/.test(low)) return { kind: 'busy' };
    if (/^did (?!(?:we|you|i|he|she|it)\b)\S+(?: \S+)? (?:answer|reply|respond)\b/.test(low)) return { kind: 'votes' };
    if (/^(?:is|are) (?:everyone|everybody|we all|all of us|(?!the |that |this |it )\S+) (?:ok|okay|good|alright|all right|fine) (?:for|on|with)\b/.test(low)) return { kind: 'busy' };
    if (/^how long (?:is|are|will|does)\b.*\b(?:rehearsal|practice)\b/.test(low) && !/\b(?:until|till|before)\b/.test(low)) return { kind: 'field', field: 'time', long: true };
    if (/^(?:who's |who is |anyone |anybody )?(?:busy|free|available)[?]*$/.test(low)) return { kind: 'busy' };
    if (/\bwhen\b.*\bback\b|\bhow long\b.*\b(?:out|away|gone|off|busy)\b|\buntil when\b/.test(low)) return { kind: 'back' };
    if (/\b(?:are we|is the band|is everyone|is everybody|are you all) (?:all )?(?:free|busy|available)\b|\bwhat(?:'s| is) (?:happening|going on)\b|\bwhat(?:'s| is) on\b(?! (?:the (?:set|setlist|list)|it|that|there)\b)|\bwhat(?:'s| is) the (?:plan|schedule) (?:for|on)\b|^is (?:the )?(?:[a-z]+day,? )?(?:the )?(?:[a-z]+day|weekend|[a-z]* ?\d{1,2}(?:st|nd|rd|th)?) (?:still )?(?:free|clear|open)\b|\bdo (?:i|we) have (?:to be anywhere|anything)\b|\banything (?:on|happening|going on|booked|in|this|next|over|between|before|after)\b|\bwhat happened\b|\bwhat are we doing\b/.test(low)) return { kind: 'day' };
    if (/\b(?:busy|unavailable|not available|can't (?:make|come|play|do)|not (?:coming|playing)|blacked out|blackouts?|conflicts?)\b/.test(low) && /\b(?:who|who's|any(?:one|body)?|is|are|am|i'm)\b/.test(low) ||
        /\bwho(?:'s| is| are| else is| all is)? (?:else )?(?:is )?(?:out|off|away|free|around|available|coming|missing|in)\b/.test(low) || /\b(?:is|are|am|will|does) (?:any(?:one|body)|\S+)(?: \S+)? (?:be )?(?:free|out|off|away|around|available|coming|gone)\b/.test(low)) return { kind: 'busy' };
    // Songs, in the setlist being talked about.
    if (/\bopen(?:s|er|ing)?\b(?: with| on| song)?|\bfirst song\b|\bstart(?:ing)? with\b/.test(low) && !/\bopening act\b|\bopen (?:proposal|the)\b/.test(low)) return { kind: 'song', at: 'first' };
    if (/\bclos(?:er|e with|e on|ing|es)\b|\blast song\b|\bend(?:ing)? with\b|\bfinish with\b/.test(low) || (/^(?:song|setlist)$/.test(f.kind) && /\blast one\b/.test(low))) return { kind: 'song', at: 'last' };
    if ((m = low.match(/\b(\d{1,2})(?:st|nd|rd|th) song\b|\bsong (?:number )?(\d{1,2})\b/))) return { kind: 'song', at: +(m[1] || m[2]) };
    if ((m = low.match(/\b(?:what's|what is|what|which song|song)\b.*?\b(after|before) (?!(?:that|this|it)\b)([a-z0-9' ]+)[?.!]*$/)) && (/\bsong\b/.test(low) || /^(?:song|setlist)$/.test(f.kind)) && !/\b(?:gig|show|rehearsal|practice)\b/.test(low)) return { kind: 'song', at: m[1], name: m[2] };
    if ((m = low.match(/\b(longest|shortest) (?:song|tune)\b/))) return { kind: 'song', at: m[1] };
    if ((m = low.match(/\b(?:what|which) set(?:'s| is) (.+?) in\b/))) return { kind: 'song', at: 'whichset', name: m[1] };
    if (/\bhow many (?:sets|breaks)\b|\b(?:is|are|do we (?:get|have)|have we got) (?:there )?(?:a |any )?breaks?\b/.test(low)) return { kind: 'song', at: 'sets' };
    if (/\bwhat key\b|\bkey (?:of|is|for)\b/.test(low)) return { kind: 'song', at: 'key' };
    if (/\bhow many (?:songs|tunes)\b/.test(low) || (/^(?:song|setlist)$/.test(f.kind) && /^how many\b/.test(low))) return { kind: 'song', at: 'count' };
    if (/\bhow long\b.*\b(?:set|setlist|it|show)\b/.test(low) && !/\bdrive|away\b/.test(low)) return { kind: 'song', at: 'length' };
    if (/\b(?:what|which) (?:songs|tunes)\b|\bwhat are we playing\b|^(?:the )?(?:songs|tunes) (?:for|at|on)\b|\bwhat do (?:we|i) (?:have to |need to )?play\b|\b(?:songs|tunes) (?:are |is )?(?:on|in) (?:it|the|that)\b|\bwhat's on (?:it|the (?:.{2,30} )?(?:set)?list)\b/.test(low)) return { kind: 'song', at: 'list' };
    if (/\bsetlist\b|\bwhat set (?:are|do|is)\b/.test(low) || (/^(?:song|setlist)$/.test(f.kind) && /^(?:is|was|has) (?:it|that)\b.*\b(?:published|sent|done|ready|finished)\b/.test(low))) return { kind: 'setlist' };
    if ((m = low.match(/^(?:are|do|did|will) we (?:be )?(?:play(?:ing)?|do(?:ing)?) (?!(?:next|again|then|there|that|this|on|at|in|any|a|tonight|tomorrow|before|after|between|since|last|yesterday|every|the (?:\d|week|month|end|day))\b)(.+?)[?.!]*$/))) return { kind: 'song', at: 'has', name: m[1] };
    if ((m = low.match(/^is (.+?) (?:on|in) (?:the set|it|there)[?.!]*$/))) return { kind: 'song', at: 'has', name: m[1] };
    // Times and places.
    if (/\bload-in\b|\b(?:get|be|show up|arrive|turn up)(?: there| here)?\b.*\b(?:what time|by when)\b|\b(?:what time|when)\b.*\b(?:get there|be there|arrive|show up|turn up|set up)\b/.test(low)) return { kind: 'field', field: 'loadin' };
    if (/\bwhat time\b.*\b(?:need|have|supposed|got) to be (?:at|in|there)\b|\bwhen (?:do|should) (?:we|i) (?:need to |have to )?be at\b/.test(low)) return { kind: 'field', field: 'loadin' };
    if (/\bwhat time\b.*\b(?:get to|come to|head to|come for|be at|be there|get there)\b/.test(low)) return { kind: 'field', field: 'loadin' };
    if (/\bsound check\b/.test(low)) return { kind: 'field', field: 'sc' };
    if (/\b(?:what time|when)\b.*\b(?:end|ends|finish|finishes|over|done)\b/.test(low)) return { kind: 'field', field: 'end' };
    if (NO_RECORD.test(low)) return { kind: 'field', field: 'none' };
    if (/\baddress\b|\bhow do (?:we|i) get there\b|\bdirections\b/.test(low)) return { kind: 'field', field: 'address' };
    if ((m = low.match(/\b(?:which|what|any)\b.*?\b(on hold|not confirmed|unconfirmed|confirmed|canceled)\b/))) return { kind: 'event', only: /hold|not|un/.test(m[1]) ? 'hold' : m[1] };
    if (/\bstill (?:on|happening)\b|\b(?:is|was|are|did)\b.*\b(?:canceled|confirmed|on hold|definite)\b/.test(low)) return { kind: 'event', status: true, type: /\b(?:rehearsal|practice)\b/.test(low) && !/\b(?:gig|show)\b/.test(low) ? 'rehearsal' : undefined };
    if (/\bwhat time\b|\bset time\b|^(?:what's |what is )?the time\b[?]*$|\bwhen do (?:we|i) (?:go on|start|hit)\b|\bgo on\b|\bon stage\b|\bstart time\b|\bwhen does it start\b/.test(low)) return { kind: 'field', field: 'time' };
    if (/^where\b|\bwhere(?:'s| is| are| do)\b|\bwhich (?:venue|place)\b|\bwhat(?:'s| is) the (?:venue|place|location)\b/.test(low)) return { kind: 'field', field: 'where' };
    if (/\blast (?:gig|show|rehearsal)\b.*\b(?:booked|on the calendar|scheduled|coming up)\b/.test(low)) return { kind: 'event', furthest: true };
    if (/\b(?:last|previous|most recent) (?:gig|show|rehearsal|practice)\b|\blast (?:play|played)\b|\bwhen did we\b/.test(low)) return { kind: 'event', last: true };
    if (/\b(?:are|do) we (?:rehearsing|practicing|rehearse|practice)\b/.test(low)) return { kind: 'event', type: 'rehearsal' };
    if (/\b(?:rehearsals?|practice|rehearse)\b/.test(low) && (asks(low) || /^\S+\s*\S*\s*\S*[?]?$/.test(low))) return { kind: 'event', type: 'rehearsal' };
    if (/\bnext (?:(?:\d|two|three|four|five|few) )?(?:gig|show)s?\b/.test(low) || /\bwhen(?:'s| is| are| do| does)\b.*\b(?:gig|gigs|show|play|playing|gigging|next)\b/.test(low) || /\b(?:any|what|which|how many) (?:other |more |upcoming )?(?:gigs|shows)\b/.test(low) ||
        /\b(?:is there|are there|do we have|have we got|we got|got) (?:a |any |another |an? )?(?:gigs?|shows?)\b/.test(low) || /\bcoming up\b|\bon the calendar\b|\bwhat(?:'s| is| do we have| have we got) booked\b/.test(low) || /^(?:when|what day|what date)(?:'s| is) (?:it|that)\b/.test(low) || /\btell me about\b.*\b(?:gig|show)\b/.test(low) || /^(?:all )?(?:the |our )?(?:gigs|shows)\b/.test(low)) return { kind: 'event' };
    if (/^(?:what|which|what's|when's)\b.*\b(?:gig|show)\b.* (?:after|before) /.test(low)) return { kind: 'event' };
    if (/\blist\b.*\b(?:gigs|shows)\b/.test(low)) return { kind: 'event', all: true };
    return null;
  }

  // ── Answers ─────────────────────────────────────────────────────────────────────────────────────────────────────
  function A(text, open, f) { return { text: text, open: open || null, f: f || null }; }
  function whichDay(d) {
    var up = gigs(d).filter(function (g) { return g.date >= d.today; }).slice(0, 3).map(function (g) { return { label: day(g.date) + ' \u00B7 ' + venueOf(d, g), pick: { date: g.date } }; }).filter(function (o, i, xs) { return !i || xs[i - 1].pick.date !== o.pick.date; });
    return { text: 'Which day do you mean?', options: up.concat([{ label: 'This weekend', pick: weekend(d.today) }]), slot: 'day' };
  }
  function whichGig(d, ids) {
    var gs = (ids && ids.length ? ids.map(function (i) { return find(d, i); }).filter(Boolean) : gigs(d).filter(function (g) { return g.date >= d.today; })).slice(0, 4);
    if (!gs.length) return { text: 'Which gig or day do you mean? There are no gigs coming up. You can ask \u201CWho\u2019s busy Friday?\u201D', options: [{ label: 'This weekend', pick: weekend(d.today) }], slot: 'day' };
    return { text: 'Which ' + noun(gs[0]) + ' do you mean?', options: gs.map(function (g) { return { label: day(g.date) + when(d, g) + (g.type === 'gig' ? ' \u00B7 ' + venueOf(d, g) : ''), pick: { id: g.id } }; }), slot: 'event' };
  }
  function whichPerson(d, who) {
    var ms = (who || (d.members || []).filter(function (m) { return String(m.id) !== String(d.me); })).slice(0, 5);
    return { text: 'Who do you mean?', options: ms.map(function (m) { return { label: who ? str(m.name) : first(m, d), pick: { person: m.id } }; }), slot: 'person' };
  }

  /** The gig or rehearsal a question is about. → { e } | { many: [e] , w } | { none: text, open } | { ask } */
  function event(s, st, d, type) {
    var f = st.focus, cur = find(d, f.id), late = byTime(d), all = function (t, x) { return t === 'any' ? gigs(d, x).concat(of(d, 'rehearsal', x)).sort(byDate) : of(d, t, x); };
    if (s.pick && s.pick.id) { var pe = find(d, s.pick.id); if (pe) return { e: pe }; }
    if (s.k && s.k.furthest) { var far = all(type === 'any' ? 'gig' : type).filter(function (e) { return e.date >= d.today; }).pop(); return far ? { e: far } : { none: 'Nothing is booked from today on.', open: openCal(), type: type }; }
    // "the gig after Maple Hall", "rehearsal before the Elks gig", "are we rehearsing before the gig?"
    var rel = s.low.match(/\b(after|before) (?:the |our )?(.+)$/), anchor = rel && !/^(?:that|this|it)\b/.test(rel[2]) && (s.named.filter(function (g) { return named(rel[2], d).indexOf(g) >= 0; })[0] || (/^(?:gig|show|next gig|next show)\b/.test(rel[2]) && type === 'rehearsal' ? (cur && cur.type === 'gig' ? cur : gigs(d).filter(function (g) { return g.date >= d.today; })[0]) : null));
    if (anchor) {
      var t0 = type === 'any' || type === 'gig' && !(s.k && s.k.type) && /^what(?:'s| is)\b/.test(s.low) && !/\b(?:gigs?|shows?|play\w*)\b/.test(s.low.slice(0, rel.index)) && !(s.k && s.k.kind !== 'event') ? (type === 'any' ? 'gig' : 'any') : type, side = all(t0).filter(function (e) {   return s.named.indexOf(e) < 0 && (rel[1] === 'after' ? late(anchor, e) < 0 : late(e, anchor) < 0 && (anchor.date < d.today || e.date >= d.today)); }), pickOne = rel[1] === 'after' ? side[0] : side.pop();
      if ((side.length || (pickOne && /\bhow many\b/.test(s.low))) && /\bhow many\b|\b(?:gigs|shows|rehearsals|practices)\b/.test(s.low.slice(0, rel.index))) return { many: rel[1] === 'after' ? side : side.concat([pickOne]), w: { from: d.today, to: HERE, say: rel[1] + ' ' + called(d, anchor) } };
      return pickOne ? { e: pickOne, rel: cap(rel[1]) + ' ' + called(d, anchor) } : { none: 'There\u2019s no ' + (t0 === 'any' ? 'gig or rehearsal' : t0) + ' ' + rel[1] + ' ' + called(d, anchor) + ' on the calendar.', open: openCal(anchor.date) };
    }
    if (s.named.length) {
      var up = s.named.filter(function (g) { return g.date >= d.today; });
      if (s.when.date) { var both = s.named.filter(function (g) { return g.date === s.when.date; }); if (both[0]) return { e: both[0] }; }
      if (s.last || s.did) { var gone0 = s.named.filter(function (g) { return g.date < d.today && !g.canceled; }).pop(); return gone0 ? { e: gone0 } : { none: 'I don\u2019t see a past gig ' + atPlace(d, s.named[0]) + ' on the calendar.', open: openCal() }; }
      // "How many Red Door gigs": every one of them, not the next.
      if (/\b(?:how many|which|what|any|all)\b.*\b(?:gigs|shows)\b/.test(s.low) && !s.when.date && !s.when.from && s.k && s.k.kind === 'event' && uniq(s.named.map(function (g) { return venueOf(d, g); })).length === 1) return { many: up.filter(function (g) { return !g.canceled; }), w: { from: d.today, to: HERE, say: atPlace(d, s.named[0]) + ' from today on' } };
      // Two or more still to come fit what was said: each one, or which. "The next one" says which.
      var fit = up.filter(function (g) { return !g.canceled; });
      if (fit.length > 1 && !/\b(?:next|first|soonest)\b/.test(s.low)) return s.k && s.k.kind === 'event' && !s.k.status && !s.some ? { many: fit, w: { from: d.today, to: HERE, say: uniq(fit.map(function (g) { return venueOf(d, g); })).length > 1 ? 'that fit' : atPlace(d, fit[0]) + ' from today on' } } : { ask: whichGig(d, fit.map(function (g) { return g.id; })) };
      return { e: !up.length ? s.named[s.named.length - 1] : fit[0] || up[0] };
    }
    if (s.step && cur) {
      var line0 = all(cur.type), next = s.step > 0 ? line0.filter(function (e) { return e.id !== cur.id && late(cur, e) < 0; })[0] : line0.filter(function (e) { return e.id !== cur.id && late(e, cur) < 0; }).pop();
      return next ? { e: next } : { none: 'There\u2019s no ' + noun(cur) + (s.step > 0 ? ' after ' : ' before ') + day(cur.date) + ' on the calendar.', open: openCal(cur.date), keep: true };
    }
    if (s.step > 0 && !cur && !s.when.from) s.when = {};
    if (s.when.alts) {   // two readings: the one with something on it, else ask
      var hit = s.when.alts.filter(function (k) { return all(type, true).some(function (e) { return e.date === k; }); });
      if (hit.length === 1) s.when = { date: hit[0] }; else return { ask: twoDays(s.when.alts) };
    }
    if (s.when.needs) return { ask: whichDay(d) };
    if (s.when.date) {
      var on = all(type, true).filter(function (e) { return e.date === s.when.date; }), live = on.filter(function (e) { return !e.canceled; }), part = live.length > 1 && s.low.match(/\b(morning|afternoon|matinee|evening|night|tonight)\b/);
      if (part) { var hh = { morning: [300, 720], afternoon: [720, 1020], matinee: [600, 1020] }[part[1]] || [1020, 9000], fits = live.filter(function (e) { var t = mins(e.type === 'gig' ? det(d, e).settime : e.startTime); return t >= hh[0] && t < hh[1]; }); if (fits.length) on = live = fits; }
      if (!on.length) return { none: (s.when.date < d.today ? 'There was no ' : 'There\u2019s no ') + (type === 'any' ? 'gig or rehearsal' : type) + ' on ' + day(s.when.date) + '.', open: openCal(s.when.date), date: s.when.date };
      var nth = live.length > 1 && s.low.match(/\b(first|1st|early|2nd|3rd|4th|late|last) (?:gig|show|rehearsal|one)\b/), pickN = nth && live[{ first: 0, '1st': 0, early: 0, '2nd': 1, '3rd': 2, '4th': 3 }[nth[1]] != null ? { first: 0, '1st': 0, early: 0, '2nd': 1, '3rd': 2, '4th': 3 }[nth[1]] : live.length - 1];
      if (nth) return pickN ? { e: pickN } : { none: 'There ' + (live.length === 1 ? 'is only 1 ' : 'are only ' + live.length + ' ') + (type === 'any' ? 'dates' : type + 's') + ' on ' + day(s.when.date) + '.', open: openCal(s.when.date) };
      return live.length > 1 ? { many: live, w: s.when } : { e: live[0] || on[0] };
    }
    var one = s.when.from && s.low.match(/\b(first|1st|next|last|final) (?:gig|show|rehearsal|practice|one)\b/);
    if (one) { var run1 = all(type).filter(function (e) { return inside(e.date, s.when); }), e1 = /last|final/.test(one[1]) ? run1.pop() : run1[0]; if (e1) return { e: e1, of: one[1].replace('1st', 'first') }; }
    // "The next three gigs".
    var nn = s.low.match(/\bnext (\d|two|three|four|five|few) (?:gigs|shows|rehearsals|practices)\b/);
    if (nn) { var nk = { two: 2, few: 3, three: 3, four: 4, five: 5 }[nn[1]] || +nn[1]; return { many: all(type).filter(function (e) { return e.date >= d.today; }).slice(0, nk), w: { from: d.today, to: HERE, say: 'from today on' } }; }
    if (s.when.from) { var w = s.when; return { many: all(type).filter(function (e) { return inside(e.date, w); }), gone: all(type, true).filter(function (e) { return e.canceled && inside(e.date, w); }), w: w }; }
    if (s.last || (s.did && !(cur && cur.date < d.today))) { var past = all(type === 'any' ? 'gig' : type).filter(function (e) { return e.date < d.today; }).pop(); return past ? { e: past } : { none: 'I don\u2019t see a past ' + (type === 'rehearsal' ? 'rehearsal' : 'gig') + ' on the calendar. There are no records before today.', open: openCal() }; }
    if (!s.fromNow && f.many && f.many.length > 1 && (type === 'any' || type === 'gig')) return { ask: whichGig(d, f.many) };
    if (!s.fromNow && cur && (type === 'any' || cur.type === type)) return { e: cur };
    if (!s.fromNow && f.date && type !== 'any') { var there = all(type).filter(function (e) { return e.date === f.date; }); if (there.length > 1) return { ask: whichGig(d, there.map(function (e) { return e.id; })) }; if (there[0]) return { e: there[0] }; }
    var tn = s.low.match(/\b(2nd|3rd|4th) (?:gig|show|rehearsal|practice)\b/);
    if (tn) { var ups = all(type === 'any' ? 'gig' : type).filter(function (e) { return e.date >= d.today; }), et = ups[+tn[1].charAt(0) - 1]; return et ? { e: et, of: tn[1] } : { none: 'There ' + (ups.length === 1 ? 'is only 1' : 'are only ' + ups.length) + ' from today on.', open: openCal() }; }
    var t = type === 'any' ? (f.type || 'gig') : type, nx = all(t).filter(function (e) { return e.date >= d.today; })[0];
    if (nx) return { e: nx, next: true };
    if (t === 'rehearsal') return { none: 'No rehearsal is booked.' + openProps(d), open: openCal(), type: t };
    return { none: 'No gigs are on the calendar from today on.', open: openCal(), type: t };
  }
  function until(a, b) { var i = 0; while (a < b && i < 3000) { a = add(a, 1); i++; } return i; }
  function openProps(d) {
    var k = d.can.proposals ? (d.proposals || []).filter(function (p) { return p && p.status === 'open'; }).length : 0;
    return k ? ' ' + n(k, 'proposal is', 'proposals are') + ' waiting for votes.' : '';
  }
  function twoDays(ks) { return { text: 'Which day: ' + ks.map(day).join(' or ') + '?', options: ks.map(function (k) { return { label: day(k), pick: { date: k } }; }), slot: 'day' }; }

  var DO_IT = {
    event: function (s, st, d) {
      var type = s.k.type || (st.focus.type && !s.saysGig && (s.step || s.when.date === undefined && s.when.from === undefined && /\b(?:one|it|that)\b/.test(s.low)) ? st.focus.type : 'gig');
      if (s.k.last && /\b(?:rehearsal|practice)\b/.test(s.low)) type = 'rehearsal';
      // "How many gigs do we have?" is a count, not the next one.
      if (/\b(?:how many|what|which) (?:\w+ ){0,2}(?:gigs|shows|rehearsals|practices)\b/.test(s.low) && !/\b(?:before|after|next|last) (?:the|our|that)\b/.test(s.low) && !s.k.only && !s.named.length && !(s.when.date || s.when.from || s.when.alts || s.when.needs)) s.when = s.did ? { from: START, to: add(d.today, -1), say: 'before today' } : { from: d.today, to: HERE, say: 'from today on' };
      // "Are we rehearsing the day of the Spring Social?": that gig's day, not that gig.
      if (type === 'rehearsal' && s.named[0] && s.named[0].type === 'gig' && !/\b(?:before|after)\b/.test(s.low) && !s.when.date && !s.when.from) { s.when = { date: s.named[0].date }; s.named = []; s.dayOf = true; }
      var r = s.k.only || s.k.all ? { w: { from: d.today, to: HERE }, many: of(d, 'gig', s.k.only === 'canceled').filter(function (g) { var b = det(d, g).booking; return g.date >= d.today && (!s.k.only || (s.k.only === 'canceled' ? g.canceled : s.k.only === 'hold' ? b === 'hold' : b && b !== 'hold')); }) } : event(s, st, d, type);
      if (r.many && (s.k.only || s.k.all)) {
        var kindly = { hold: ' on hold', confirmed: ' confirmed', canceled: ' canceled' }[s.k.only] || ' coming up';
        if (!r.many.length) return A('No gigs are' + kindly + '.', openCal(), null);
        return A(cap(n(r.many.length, 'gig')) + kindly + ': ' + r.many.slice(0, 6).map(function (e) { return line(d, e).replace(/ \((?:on hold|canceled)[^)]*\)/, s.k.only ? '' : '$&'); }).join('; ') + (r.many.length > 6 ? '; and ' + (r.many.length - 6) + ' more' : '') + '.', r.many.length === 1 ? openEv(r.many[0]) : openCal(r.many[0].date),
          r.many.length === 1 ? at(r.many[0]) : { type: 'gig', id: null, many: r.many.map(function (e) { return e.id; }), date: null, range: null });
      }
      if (r.ask) return r.ask;
      if (r.none) return A(r.none, r.open, r.keep ? null : { type: r.type || type, id: null, many: null, date: r.date || null, range: null });
      if (r.many) {
        var word = type === 'any' ? 'dates' : type + 's', where = (!r.w.say && /weekend|week|month/.exec(s.low) ? s.low.match(/\b(?:this|next|that|last) (?:weekend|week|month)\b/) : null), gone = r.gone || [];
        var off = gone.length ? ' Canceled: ' + list(gone.map(function (e) { return day(e.date) + (e.type === 'gig' ? ' ' + atPlace(d, e) : ''); })) + '.' : '';
        if (!r.many.length) {
          var nx = of(d, type === 'any' ? 'gig' : type).filter(function (e) { return e.date > (r.w.to || r.w.date) && e.date >= d.today; })[0];
          return A('No ' + word + ' ' + (where ? where[0] + ' (' + span(r.w) + ')' : on(r.w)) + '.' + off + (nx ? ' The next one after that is ' + line(d, nx) + '.' : ''), openCal(r.w.from > START ? r.w.from : ''), { type: type, id: null, many: null, date: null, range: r.w });
        }
        return A(cap(n(r.many.length, word.slice(0, -1), word)) + ' ' + (where && !r.w.date ? where[0] : on(r.w)) + ': ' + r.many.slice(0, 6).map(function (e) { return line(d, e); }).join('; ') + (r.many.length > 6 ? '; and ' + (r.many.length - 6) + ' more' : '') + '.' + off,
          r.many.length === 1 ? openEv(r.many[0]) : openCal(r.many[0].date), { type: type, id: r.many.length === 1 ? r.many[0].id : null, many: r.many.length > 1 ? r.many.map(function (e) { return e.id; }) : null, date: r.many.length === 1 ? r.many[0].date : null, range: r.many.length === 1 ? null : r.w });
      }
      var e = r.e, N = e.type === 'gig' ? 'gig' : 'rehearsal', x = det(d, e), text;
      if (e.canceled) text = cap(called(d, e)) + ' is canceled.';
      else if (s.k.status) text = cap(called(d, e)) + ' is on the calendar' + (e.type !== 'gig' ? '' : x.booking === 'hold' ? ', but only on hold: not confirmed yet' : x.booking ? ' and confirmed' : ', and nothing says it\u2019s canceled') + '.';
      else text = (r.rel ? r.rel + ': ' : r.of ? cap(r.of) + ' ' + N + ' ' + (s.when.from || s.when.date ? on(s.when) : 'from today on') + ': ' : e.date < d.today && s.last ? 'Last ' + N + ': ' : r.next || (s.fromNow && e.date >= d.today) ? 'Next ' + N + ': ' : s.step > 0 ? 'After that: ' : s.step < 0 ? 'Before that: ' : cap(N) + ': ') + line(d, e) + '.' + (/\bhow (?:many days|long|far|soon)\b/.test(s.low) && e.date >= d.today ? ' That\u2019s ' + (e.date === d.today ? 'today' : e.date === add(d.today, 1) ? 'tomorrow' : until(d.today, e.date) + ' days from today') + '.' : '') + (r.next && e.type === 'rehearsal' ? openProps(d) : '');
      var out = A(text, openEv(e), at(e));
      // "And the one after that?" straight after "who's busy?" or "what's the setlist?": the date, and the same thing about it.
      if (s.step && !e.canceled && (st.focus.kind === 'busy' || st.focus.kind === 'setlist') && e.type === 'gig') {
        var st2 = { focus: Object.assign({}, st.focus, at(e), { people: [], scope: null }) }, more = DO_IT[st.focus.kind](Object.assign({}, s, { step: 0, when: { date: e.date }, k: { kind: st.focus.kind }, who: { list: [] } }), st2, d);
        if (more && more.text && !more.options) { out.text += ' ' + more.text; out.f = Object.assign(at(e), { people: more.f && more.f.people || [], keepKind: true }); }
      }
      return out;
    },
    day: function (s, st, d) {
      var w = s.when.date || s.when.from ? s.when : s.when.alts || s.when.needs ? null : st.focus.date ? { date: st.focus.date } : null;
      if (!w && !s.when.alts && !s.when.needs && (s.saysGig || s.named.length)) return DO_IT.busy(s, st, d);   // "is everyone free for the next gig?"
      if (!w) return s.when.alts ? twoDays(s.when.alts) : whichDay(d);
      var ev = (d.events || []).filter(function (e) { return /^(?:gig|rehearsal)$/.test(e.type) && inside(e.date, w); }).sort(byTime(d));
      var b = saysBusy(d, w);
      var text = (ev.length ? cap(ev.map(function (e) { return noun(e) + ' ' + line(d, e); }).join('; ')) + '.' : 'No gig or rehearsal ' + on(w) + '.') + ' ' + b.text;
      return A(text, ev.length === 1 ? openEv(ev[0]) : openCal(w.date || w.from), Object.assign(ev.length === 1 ? at(ev[0]) : { id: null, many: null, date: w.date || null, range: w.date ? null : w }, { people: b.people }));
    },
    busy: function (s, st, d) {
      var f = st.focus, w = null, r = null;
      if (s.named.length || s.step || (s.pick && s.pick.id)) { r = event(s, st, d, 'any'); if (r.ask) return r.ask; if (r.none) return A(r.none, r.open); if (r.e) w = { date: r.e.date }; }
      if (!w && s.when.alts) return twoDays(s.when.alts);
      if (!w && s.when.needs) return whichDay(d);
      if (!w && (s.when.date || s.when.from)) w = s.when;
      if (!w && f.many && f.many.length > 1) return whichGig(d, f.many);
      if (!w && f.date) w = { date: f.date };
      if (!w && f.range) w = f.range;
      if (!w && /\btoday|tonight|now\b/.test(s.low)) w = { date: d.today };
      if (!w && s.saysGig) { r = event(s, st, d, /rehearsal|practice/.test(s.low) ? 'rehearsal' : 'gig'); if (r.ask) return r.ask; if (r.none) return A(r.none, r.open); w = { date: r.e.date }; }
      var who = whom(s, f, d);
      if (who.ask) return who.ask;
      if (!w) return whichDay(d);
      var ev = (d.events || []).filter(function (e) { return !e.canceled && /^(?:gig|rehearsal)$/.test(e.type) && inside(e.date, w); }).sort(byTime(d));
      var F = Object.assign(r && r.e ? at(r.e) : ev.length === 1 && w.date ? at(ev[0]) : { date: w.date || null, range: w.date ? null : w }, { scope: who.ids });
      if (ev.length !== 1 && !(r && r.e) && f.id && find(d, f.id) && find(d, f.id).date !== w.date) F.id = f.id;   // the gig still being talked of, for "and the one after that?"
      if (!who.ids) { var b = saysBusy(d, w); F.people = b.people; return A(b.text, openCal(w.date || w.from), F); }
      F.people = who.ids;
      var text = who.ids.map(function (id) {
        var m = byId(d, id), me = String(id) === String(d.me), N = me ? 'You' : first(m, d), bs = busyIn(d, w, id);
        if (!bs.length) return N + (me ? ' haven\u2019t' : ' hasn\u2019t') + ' marked anything ' + on(w) + '.';
        var off = uniq(bs.filter(function (x) { return x.band; }).map(function (x) { return day(x.date); })), offs = off.length ? list(off) + (off.length > 1 ? ' are' : ' is') + ' blacked out for the whole band.' : '';
        bs = bs.filter(function (x) { return !x.band; }); if (!bs.length) return offs;
        return (offs ? offs + ' ' : '') + N + (me ? '\u2019re' : ' is') + ' marked busy on ' + list(uniq(bs.map(function (x) { return day(x.date) + (hours(x) ? ' (' + hours(x) + ')' : ''); }))) + '.';
      }).join(' ');
      if (ev.length && w.date) text += ' There' + (ev.length > 1 ? ' are ' : '\u2019s ') + list(ev.map(function (e) { return 'a ' + noun(e) + (e.type === 'gig' ? ' ' + atPlace(d, e) + (ev.length > 1 && det(d, e).settime ? ' (set at ' + t12(det(d, e).settime) + ')' : '') : ev.length > 1 && e.startTime ? ' (' + t12(e.startTime) + ')' : ''); })) + ' that day.';
      return A(text, openCal(w.date || w.from), F);
    },
    /** "The next gig everyone is free for", "which gigs is Eli busy for?": gig by gig, and what was passed over is said. */
    freegig: function (s, st, d) {
      var who = s.k.all ? { ids: null } : whom(s, st.focus, d); if (who.ask) return who.ask;
      if (!s.k.all && !who.ids) return A('I don\u2019t know who you mean. ' + can(d), openCal(), null);
      var type = /\b(?:rehearsals?|practice)\b/.test(s.low) ? 'rehearsal' : 'gig', w = s.when.date || s.when.from ? s.when : { from: d.today, to: HERE, say: 'from today on' };
      var evs = of(d, type).filter(function (e) { return inside(e.date, w); }), marks = function (e) { return busyIn(d, { date: e.date }).filter(function (b) { return b.band || (byId(d, b.memberId) && (!who.ids || who.ids.map(String).indexOf(String(b.memberId)) >= 0)); }); };
      var names = function (bs) { return list(uniq(bs.map(function (b) { return (b.band ? 'whole band' : String(b.memberId) === String(d.me) ? 'you' : first(byId(d, b.memberId), d)) + (hours(b) ? ' ' + hours(b) : ''); }))); };
      var N = who.ids ? list(who.ids.map(function (id) { return String(id) === String(d.me) ? 'you' : first(byId(d, id), d); })) : '', out = evs.filter(function (e) { return marks(e).length; }), ok = evs.filter(function (e) { return !marks(e).length; });
      if (!evs.length) return A('No ' + type + 's ' + on(w) + '.', openCal(), null);
      if (s.k.busy) return A(out.length ? cap(n(out.length, type)) + ' with ' + (N || 'someone') + ' marked busy: ' + out.slice(0, 6).map(function (e) { return line(d, e) + ' (' + names(marks(e)) + ')'; }).join('; ') + (out.length > 6 ? '; and ' + (out.length - 6) + ' more' : '') + '.' : (N ? cap(N) + (N === 'you' ? ' haven\u2019t' : / and /.test(N) ? ' haven\u2019t' : ' hasn\u2019t') : 'Nobody has') + ' marked a busy time on any ' + type + ' day ' + on(w) + '.', out.length === 1 ? openEv(out[0]) : openCal((out[0] || evs[0]).date), out.length === 1 ? at(out[0]) : null);
      var many = !/\b(?:next|first)\b/.test(s.low) && /\b(?:gigs|shows|rehearsals)\b/.test(s.low), skip = many ? out : out.filter(function (e) { return ok[0] && byTime(d)(e, ok[0]) < 0; });
      var why = skip.length ? ' Not counted: ' + skip.slice(0, 4).map(function (e) { return day(e.date) + ' (' + names(marks(e)) + ' busy)'; }).join('; ') + (skip.length > 4 ? '; and ' + (skip.length - 4) + ' more' : '') + '.' : '';
      if (!ok.length) return A('None: ' + (N ? cap(N) + (N === 'you' || / and /.test(N) ? ' have' : ' has') : 'someone has') + ' marked a busy time on the day of every ' + type + ' ' + on(w) + '.', openCal(evs[0].date), null);
      var lead = (many ? cap(n(ok.length, type)) : 'Next ' + type) + ' with nothing marked by ' + (N || 'anyone') + ': ';
      return A(lead + (many ? ok : ok.slice(0, 1)).slice(0, 6).map(function (e) { return line(d, e); }).join('; ') + (many && ok.length > 6 ? '; and ' + (ok.length - 6) + ' more' : '') + '.' + why, many && ok.length > 1 ? openCal(ok[0].date) : openEv(ok[0]), many && ok.length > 1 ? null : at(ok[0]));
    },
    /** "Which Saturdays are open in January?": nothing booked and nobody marked busy, day by day. */
    opendays: function (s, st, d) {
      var m = s.low.match(new RegExp('\\b(' + WDN.join('|') + ')day')), wd = WDN.indexOf(m[1]), nx = /\b(?:next|first|1st)\b/.test(s.low), w = s.when.from && s.when.to < HERE ? s.when : { from: d.today, to: add(d.today, 90), say: 'in the next 90 days' };
      var free = [], part = [];
      for (var k = w.from < d.today ? d.today : w.from; k <= w.to; k = add(k, 1)) if (P().weekday(k) === wd && (!w.wd || inside(k, w))) {
        var evs = gigs(d).concat(of(d, 'rehearsal')).filter(function (e) { return e.date === k; }), bs = busyIn(d, { date: k }).filter(function (b) { return b.band || byId(d, b.memberId); });
        if (!evs.length && !bs.length) free.push(k); else part.push(day(k) + ' (' + list(uniq(evs.map(function (e) { return noun(e); }).concat(bs.map(function (b) { return (b.band ? 'whole band blacked out' : (String(b.memberId) === String(d.me) ? 'you' : first(byId(d, b.memberId), d)) + ' busy') + (hours(b) ? ' ' + hours(b) : ''); })))) + ')');
      }
      if (nx) free = free.slice(0, 1);
      var D = cap(m[1]) + 'days', say = w.wd ? w.say.replace(/^on a \w+ /, '') : on(w);
      if (!free.length) return A('No ' + D + ' are open ' + say + (part.length ? ': ' + part.slice(0, 5).join(', ') : '') + '.', openCal(w.from), null);
      return A((nx ? 'Next open ' + cap(m[1]) + 'day' : 'Open ' + D + ' ' + say) + ' (nothing booked, nobody marked busy): ' + list(free.slice(0, 6).map(day)) + (free.length > 6 ? ', and ' + (free.length - 6) + ' more' : '') + '.' + (!nx && part.length ? ' Not open: ' + part.slice(0, 5).join(', ') + (part.length > 5 ? ', and ' + (part.length - 5) + ' more' : '') + '.' : ''), openCal(free[0]), null);
    },
    /** Two things on one day. */
    clash: function (s, st, d) {
      var w = s.when.date || s.when.from ? s.when : { from: d.today, to: HERE, say: 'from today on' }, by = {};
      gigs(d).concat(of(d, 'rehearsal')).forEach(function (e) { if (inside(e.date, w)) (by[e.date] = by[e.date] || []).push(e); });
      var ks = Object.keys(by).filter(function (k) { return by[k].length > 1; }).sort();
      return A(ks.length ? cap(n(ks.length, 'day')) + ' with more than one gig or rehearsal ' + on(w) + ': ' + ks.slice(0, 4).map(function (k) { return by[k].sort(byTime(d)).map(function (e) { return noun(e) + ' ' + line(d, e); }).join(' and '); }).join('; ') + '.' : 'No day has more than one gig or rehearsal ' + on(w) + '.', openCal(ks[0]), null);
    },
    cant: function (s, st, d) { return A('I can\u2019t work that one out, so I won\u2019t guess. I can read out gigs, rehearsals, setlists and who\u2019s busy, for a day, a month or a year.', openCal(), null); },
    /** The app keeps no line-up for a gig: say so, then who has marked the day. */
    lineup: function (s, st, d) {
      var out = DO_IT.busy(Object.assign({}, s, { saysGig: true, who: { list: [] } }), st, d);
      if (!out.options) out.text = 'I don\u2019t know the line-up; the app doesn\u2019t keep one for each gig. ' + out.text;
      return out;
    },
    busydays: function (s, st, d) {
      var who = whom(s, st.focus, d); if (who.ask) return who.ask;
      if (!who.ids) return whichDay(d);
      var rng = s.when.from || s.when.date ? s.when : null, id = who.ids[0], me = String(id) === String(d.me), N = me ? 'You' : first(byId(d, id), d), xs = uniq((d.busy || []).filter(function (b) { return !b.band && String(b.memberId) === String(id) && (rng ? inside(b.date, rng) : b.date >= d.today); }).sort(byDate).map(function (b) { return day(b.date) + (hours(b) ? ' (' + hours(b) + ')' : ''); }));
      return A(xs.length ? N + (me ? '\u2019re' : ' is') + ' marked busy on ' + list(xs.length > 6 ? xs.slice(0, 6).concat([(xs.length - 6) + ' more days']) : xs) + '. Nothing else is marked ' + (rng ? on(rng) : 'from today on') + '.' : N + (me ? ' haven\u2019t' : ' hasn\u2019t') + ' marked any busy days ' + (rng ? on(rng) : 'from today on') + '.', openCal(), { people: [id], scope: [id] });
    },
    back: function (s, st, d) {
      var who = whom(s, st.focus, d); if (who.ask) return who.ask;
      if (!who.ids) return whichPerson(d);
      var id = who.ids[0], me = String(id) === String(d.me), N = me ? 'You' : first(byId(d, id), d), k = s.when.date || st.focus.date || d.today;
      var on = function (x) { return busyIn(d, { date: x }, id).length > 0; };
      if (!on(k)) { var nx = (d.busy || []).filter(function (b) { return !b.band && String(b.memberId) === String(id) && b.date >= k; }).sort(byDate)[0]; if (!nx) return A(N + (me ? ' haven\u2019t' : ' hasn\u2019t') + ' marked any busy days from ' + day(k) + ' on.', openCal(k), { people: [id], scope: [id] }); k = nx.date; }
      var z = k; for (var i = 0; i < 120 && on(z); i++) z = add(z, 1);
      return A(N + (me ? '\u2019re' : ' is') + ' marked busy through ' + day(add(z, -1)) + ', so ' + day(z) + ' is the first day with nothing marked.', openCal(k), { people: [id], scope: [id], date: k });
    },
    setlist: function (s, st, d) {
      var r = theSet(s, st, d); if (!r.set) return r.stop;
      var g = r.g, x = r.set, c = x.songs.filter(function (y) { return !y.divider; });
      var ready = /\b(?:sent|published|done|ready|finished)\b/.test(s.low);   // "is it done?" isn't asking for the songs
      return A(cap('the ') + day(g.date) + ' setlist is ' + q(x.name) + ', ' + n(c.length, 'song') + status(x, d) + (!ready && c.length ? ': ' + songList(x) : '') + (x.state === 'sent' && /\b(?:sent|published|done|ready|finished)\b/.test(s.low) ? ', and it\u2019s been published to the band' : '') + '.', { to: 'setlist:' + x.id, label: 'Open the setlist' }, at(g));
    },
    song: function (s, st, d) {
      var every = inSets(s, st, d); if (every) return every;
      var r = theSet(s, st, d); if (!r.set) return r.stop;
      var x = r.set, c = x.songs.filter(function (y) { return !y.divider; }), open = { to: 'setlist:' + x.id, label: 'Open the setlist' }, F = at(r.g), a = s.k.at, N = q(x.name), one;
      if (a === 'has') {
        var want = norm(s.k.name), hit = c.filter(function (y) { var t = norm(y.t); return t === want || (want.length > 3 && (has(t, want) || has(want, t))); })[0];
        var nm = said(s.raw, s.k.name);
        if (hit) { F.song = hit.t; return A('Yes, ' + q(hit.t) + ' is on ' + N + ' for ' + day(r.g.date) + '.', open, F); }
        return A(q(nm) + ' isn\u2019t on ' + N + ' for ' + day(r.g.date) + '.', open, F);
      }
      if (a === 'sets') { var sets = 1 + x.songs.filter(function (y, i) { return y.divider && i > 0; }).length; return A(N + ' for ' + day(r.g.date) + ' has ' + n(sets, 'set') + '.', open, F); }
      if (a === 'longest' || a === 'shortest') {
        var timed = c.filter(function (y) { return secs(y.d); }).sort(function (y, z) { return (secs(z.d) - secs(y.d)) * (a === 'longest' ? 1 : -1); });
        if (timed.length) F.song = timed[0].t;
        return A(timed.length ? cap(a) + ' on ' + N + ': ' + q(timed[0].t) + ', ' + clock(secs(timed[0].d)) + (timed.length < c.length ? ' (' + n(c.length - timed.length, 'song') + ' with no length not counted)' : '') + '.' : 'I don\u2019t know: none of the songs on ' + N + ' has a length.', open, F);
      }
      if (a === 'whichset') {
        var ws = norm(s.k.name), at0 = 1, inSet = 0, nm0 = ''; x.songs.forEach(function (y, i) { if (y.divider) { if (i) at0++; } else if (!inSet && norm(y.t) === ws) { inSet = at0; nm0 = y.t; } });
        return A(inSet ? q(nm0) + ' is in set ' + inSet + ' of ' + N + '.' : q(said(s.raw, s.k.name)) + ' isn\u2019t on ' + N + '.', open, F);
      }
      if (!c.length) return A(N + ' for ' + day(r.g.date) + ' has no songs in it yet.', open, F);
      if (a === 'count') return A(N + ' has ' + n(c.length, 'song') + status(x, d) + '.', open, F);
      if (a === 'length') {
        var tot = 0, no = 0; c.forEach(function (y) { var z = secs(y.d); if (z) tot += z; else no++; });
        return A(!tot ? 'I don\u2019t know: none of the songs on ' + N + ' has a length.' : N + ' is ' + clock(tot) + ' of music' + (no ? ', not counting ' + n(no, 'song') + ' with no length' : '') + '.', open, F);
      }
      if (a === 'list') return A(N + ' for ' + day(r.g.date) + status(x, d) + ': ' + songList(x) + '.', open, F);
      if (a === 'after' || a === 'before') {
        var wn = norm(s.k.name), i0 = -1; c.forEach(function (y, i) { if (i0 < 0 && (norm(y.t) === wn || (wn.length > 3 && has(norm(y.t), wn)))) i0 = i; });
        if (i0 < 0) return A(q(said(s.raw, s.k.name.trim())) + ' isn\u2019t on ' + N + '.', open, F);
        one = c[i0 + (a === 'after' ? 1 : -1)]; F.song = (one || c[i0]).t;
        return A(one ? cap(a) + ' ' + q(c[i0].t) + ': ' + q(one.t) + '.' : q(c[i0].t) + ' is the ' + (a === 'after' ? 'last' : 'first') + ' song.', open, F);
      }
      if (a === 'key') {
        var w = norm(s.low); one = c.filter(function (y) { return has(w, norm(y.t)); })[0] || c.filter(function (y) { return y.t === st.focus.song; })[0];
        if (!one) return { text: 'Which song?', options: c.slice(0, 5).map(function (y) { return { label: y.t, pick: { song: y.t } }; }), slot: 'song' };
        F.song = one.t; return A(one.k ? q(one.t) + ' is in ' + one.k + '.' : 'No key is set for ' + q(one.t) + '.', open, F);
      }
      one = a === 'first' ? c[0] : a === 'last' ? c[c.length - 1] : c[a - 1];
      if (!one) return A(N + ' has only ' + n(c.length, 'song') + '.', open, F);
      F.song = one.t;
      return A((a === 'first' ? 'First song' : a === 'last' ? 'Last song' : 'Song ' + a) + ' on ' + day(r.g.date) + ': ' + q(one.t) + status(x, d) + '.', open, F);
    },
    field: function (s, st, d) {
      var type = /\b(?:rehearsal|practice)\b/.test(s.low) ? 'rehearsal' : s.saysGig ? 'gig' : s.k.field === 'loadin' || s.k.field === 'sc' ? 'gig' : s.when.date ? 'any' : st.focus.type || 'gig';
      if (/\b(?:play|playing)\b/.test(s.low) && s.k.field === 'where') type = 'gig';
      var r = event(s, st, d, type);
      if (r.ask) return r.ask;
      if (r.none) return A(r.none, r.open, r.date ? { date: r.date, id: null, many: null } : null);
      if (r.many) { if (r.many.length !== 1) return r.many.length ? whichGig(d, r.many.map(function (e) { return e.id; })) : A('Nothing is on the calendar ' + on(r.w) + '.', openCal(r.w.from)); r.e = r.many[0]; }
      var e = r.e, x = det(d, e), C = cap(called(d, e)), k = s.k.field, F = at(e), open = openEv(e), of0 = function (what, v) { return v ? C + ': ' + what + ' ' + t12(v) + '.' : 'No ' + what + ' is set for ' + called(d, e) + '.'; };
      if (e.canceled) return A(C + ' is canceled.', open, F);
      if (k === 'none') return A('I don\u2019t know. That isn\u2019t something the app keeps for me to look up; the notes on ' + called(d, e) + ' may say.', open, F);
      if (e.type === 'rehearsal') {
        if (k === 'time') return A(e.startTime ? C + ': ' + t12(e.startTime) + (e.endTime ? ' to ' + t12(e.endTime) : '') + '.' + (s.k.long && !e.endTime ? ' No end time is set.' : '') : 'No time is set for ' + called(d, e) + '.', open, F);
        if (k === 'end') return A(e.endTime ? C + ' ends at ' + t12(e.endTime) + '.' : 'No end time is set for ' + called(d, e) + '.', open, F);
        if (/\bwhen\b|\b(?:what|the) time\b/.test(s.low)) return A(cap(line(d, e)) + '.' + (e.location ? '' : ' No place is set.'), open, F);
        return A(e.location ? C + ': ' + e.location + '.' : 'No place is set for ' + called(d, e) + '.', open, F);
      }
      if (k === 'loadin') return A(of0('load-in', x.loadin), open, F);
      if (k === 'sc') return A(of0('sound check', x.sc), open, F);
      if (k === 'time') return A(of0('set time', x.settime), open, F);
      if (k === 'end') return A(of0('end time', x.endtime), open, F);
      var ad = [x.street, x.city].filter(Boolean).join(', ') || str(x.address);
      if (k === 'address') return A(ad ? C + ': ' + ad + '.' : 'No address is saved for ' + called(d, e) + '.', open, F);
      if (/\bwhen\b|\b(?:what|the) time\b/.test(s.low)) return A(line(d, e) + (ad ? ' (' + ad + ')' : '') + '.', open, F);
      if (!placeOf(d, e)) return A('No place is set yet for ' + called(d, e) + '.' + (ad ? ' Its address is ' + ad + '.' : ''), open, F);
      return A(day(e.date) + ': ' + venueOf(d, e) + (ad ? ', ' + ad : ' (no address saved)') + '.', open, F);
    },
    votes: function (s, st, d) {
      if (!d.can.proposals) return A('Rehearsal votes are for the band\u2019s regular members; the app doesn\u2019t show them to subs. Booked rehearsals are on the Calendar.', openCal(), { type: 'rehearsal' });
      var ps = (d.proposals || []).filter(function (p) { return p && p.status === 'open' && (!s.when.date || (p.options || []).some(function (o) { return o.date === s.when.date; })); });
      if (!ps.length) return A(s.when.date ? 'Nothing for ' + day(s.when.date) + ' is waiting on answers.' : 'No rehearsal proposals are waiting on answers.', OPEN.proposals, { type: 'rehearsal', id: null });
      var more = ps.length > 4 ? ' And ' + (ps.length - 4) + ' more proposals.' : '';
      return A(ps.slice(0, 4).map(function (p) {
        var ids = (p.owed || []).map(String), mine = ids.indexOf(String(d.me)) >= 0, who = ids.filter(function (id) { return id !== String(d.me); }).map(function (id) { return byId(d, id); }).filter(Boolean).map(function (m) { return first(m, d); });
        if (mine) who.push('you');
        return (p.title || 'Rehearsal proposal') + ' (' + list(uniq((p.options || []).map(function (o) { return day(o.date); }))) + '): ' + (who.length ? 'still waiting on ' + list(who) : 'everyone has answered') + '.';
      }).join(' ') + more, OPEN.proposals, { type: 'rehearsal', id: null, many: null });
    },
    members: function (s, st, d) {
      var ms = (d.members || []).slice(), subs = ms.filter(function (m) { return m.sub; }), reg = ms.filter(function (m) { return !m.sub; });
      var say = function (m) { return str(m.name).trim() + (m.part ? ' (' + m.part + ')' : '') + (String(m.id) === String(d.me) ? ', you' : ''); }, some = function (xs) { return xs.map(say).join('; '); };
      if (!ms.length) return A('Your bandmates are still loading on this phone. Ask me again in a moment.', OPEN.mates, null);
      if (/\bhow many\b/.test(s.low)) return A(n(reg.length, 'person', 'people') + ' in ' + d.bandName + (subs.length ? ', and ' + n(subs.length, 'sub') : '') + ': ' + some(ms) + '.', OPEN.mates, null);
      return A('In ' + d.bandName + ': ' + some(reg) + '.' + (subs.length ? ' ' + (subs.length > 1 ? 'Subs' : 'Sub') + ': ' + some(subs) + '.' : ''), OPEN.mates, null);
    },
    pay: function (s, st, d) {
      if (d.can.pay) return A('I don\u2019t read out pay. What you\u2019re allowed to see is on the Pay tab.', OPEN.pay, null);
      var r = s.named.length || st.focus.id || s.when.date ? event(s, st, d, 'gig') : {};
      return A('I don\u2019t read out pay. If the band has shown you your own pay for a gig, it\u2019s on that gig\u2019s screen.', r.e ? openEv(r.e) : openCal(), r.e ? at(r.e) : null);
    },
    contact: function (s, st, d) {
      if (s.named.length && !s.who.list.length && !s.who.ask) { var gv = s.named.filter(function (g) { return g.date >= d.today; })[0] || s.named[s.named.length - 1]; return A('I don\u2019t read out phone numbers or emails. If you\u2019re allowed to see a contact for ' + called(d, gv) + ', it\u2019s on the gig\u2019s own screen.', openEv(gv), at(gv)); }
      return d.can.contacts ? A('I don\u2019t read out phone numbers or emails. They\u2019re on Mates.', OPEN.mates, null)
        : A('I don\u2019t read out phone numbers or emails, and the app doesn\u2019t show bandmates\u2019 to subs. You can message them in Chat.', OPEN.chat, null);
    },
    lyrics: function () { return A('I don\u2019t read out lyrics. They\u2019re with the song.', OPEN.songs, null); },
    chat: function () { return A('I don\u2019t read chat.', OPEN.chat, null); },
    why: function (s, st, d) {
      var who = whom(s, st.focus, d), k = s.when.date || st.focus.date;
      if (who.ids && String(who.ids[0]) !== String(d.me) || st.focus.kind === 'busy') return A('I don\u2019t pass on reasons, only the days someone is busy.', openCal(k), who.ids ? { people: who.ids, scope: who.ids, date: k || null } : null);
      return A('I don\u2019t know why. I can only read out what\u2019s on the calendar.', openCal(k), null);
    }
  };
  function at(e) { return { type: e.type, id: e.id, date: e.date, many: null, range: null }; }
  function uniq(xs) { return xs.filter(function (x, i) { return xs.indexOf(x) === i; }); }
  /** A name as the person wrote it (capitals and all). */
  function said(raw, low) { var i = str(raw).toLowerCase().replace(/[’‘]/g, '\'').indexOf(str(low)); var s = i >= 0 ? str(raw).substr(i, low.length) : str(low); return s.charAt(0).toUpperCase() + s.slice(1); }
  function status(x, d) {
    if (x.state === 'unsent') return /^(?:owner|admin)$/.test(d.role) ? ' (not published yet)' : ' (a draft, not sent yet, so it may change)';
    return x.state === 'editing' ? (/^(?:owner|admin)$/.test(d.role) ? ' (with changes not published yet)' : ' (someone is editing it; this is the version that was sent)') : '';
  }
  /** A song asked about with no gig or day: every setlist for a gig still to come that has it, when that's more than one
   *  or isn't the one that would have been read. */
  function inSets(s, st, d) {
    var a = s.k.at, w = norm(s.low), pick = s.pick && s.pick.song;
    if (!/^(?:key|has|after|before)$/.test(a) || s.named.length || s.when.date || s.when.from || s.when.alts || s.when.needs || s.pick && s.pick.id || s.fromNow || s.step || /\b(?:it|that|this|there|then|same)\b/.test(s.low) && st.focus.id) return null;
    var want = a === 'key' ? '' : norm(s.k.name), got = [];
    (d.sets || []).forEach(function (x) {
      var g = find(d, x.linkedGigId); if (!g || g.canceled || g.date < d.today || !x.songs) return;
      var c = x.songs.filter(function (y) { return !y.divider; }), i = -1;
      c.forEach(function (y, j) { var t = norm(y.t); if (i < 0 && (a === 'key' ? pick ? y.t === pick : has(w, t) : t === want || want.length > 3 && has(t, want))) i = j; });
      if (i >= 0) got.push({ g: g, x: x, y: c[i], next: c[i + (a === 'before' ? -1 : 1)] });
    });
    got.sort(function (p1, p2) { return byDate(p1.g, p2.g); });
    if (!got.length || uniq(got.map(function (o) { return norm(o.y.t); })).length > 1) return null;
    var T = q(got[0].y.t), on1 = function (o) { return q(o.x.name) + ' (' + day(o.g.date) + ')'; }, F = got.length === 1 ? Object.assign(at(got[0].g), { song: got[0].y.t }) : { id: null, many: null, date: null, range: null, song: got[0].y.t }, open = got.length === 1 ? { to: 'setlist:' + got[0].x.id, label: 'Open the setlist' } : OPEN.songs;
    if (a === 'key') {
      var keys = uniq(got.map(function (o) { return str(o.y.k); }));
      if (keys.length === 1) return A(keys[0] ? T + ' is in ' + keys[0] + '.' : 'No key is set for ' + T + '.', open, F);
      return A(T + ' has a different key on each setlist: ' + list(got.map(function (o) { return (o.y.k || 'no key set') + ' on ' + on1(o); })) + '.', open, F);
    }
    if (a === 'has') return got.length > 1 ? A('Yes, ' + T + ' is on ' + list(got.map(on1)) + '.', open, F) : A('Yes, ' + T + ' is on ' + q(got[0].x.name) + ' for ' + day(got[0].g.date) + '.', open, F);
    return got.length > 1 ? A(got.map(function (o) { return 'On ' + on1(o) + ', ' + (o.next ? q(o.next.t) + ' comes ' + a + ' ' + T : T + ' is the ' + (a === 'after' ? 'last' : 'first') + ' song'); }).join('. ') + '.', open, F) : null;
  }
  /** The songs in order, with the breaks; a long list stops after 12 and says how many are left. */
  function songList(x) {
    var out = '', k = 0, total = x.songs.filter(function (y) { return !y.divider; }).length, brk = '';
    x.songs.forEach(function (y) { if (y.divider) { brk = str(y.t).trim() || 'Break'; return; } if (++k > 12) return; out += (out ? brk ? '; ' : ', ' : '') + (brk ? brk + ': ' : '') + y.t; brk = ''; });
    return out + (total > 12 ? ', and ' + (total - 12) + ' more' : '');
  }
  function theSet(s, st, d) {
    var r = event(s, st, d, 'gig');
    if (r.ask) return { stop: r.ask };
    if (r.none) return { stop: A(r.none, r.open, r.date ? { date: r.date, id: null, many: null, type: 'gig' } : null) };
    if (r.many) { if (r.many.length !== 1) return { stop: r.many.length ? whichGig(d, r.many.map(function (e) { return e.id; })) : A('No gigs ' + on(r.w) + ', so no setlist.', openCal(r.w.from)) }; r.e = r.many[0]; }
    var xs = (d.sets || []).filter(function (y) { return String(y.linkedGigId || '') === String(r.e.id); }), x = xs[0];
    if (xs.length > 1) { var nmd = xs.filter(function (y) { return key(y.name).length && has(norm(s.low), norm(y.name)); }); if (nmd.length === 1) x = nmd[0]; else return { stop: A(cap(called(d, r.e)) + ' has ' + xs.length + ' setlists: ' + list(xs.map(function (y) { return q(y.name); })) + '. Ask about one by name, or open the gig.', openEv(r.e), at(r.e)) }; }
    if (!x) return { stop: A(cap(called(d, r.e)) + ' has no setlist yet.', openEv(r.e), at(r.e)) };
    if (x.state === 'loading' || !x.songs) return { stop: A('That setlist is still loading on this phone. Ask me again in a moment.', openEv(r.e), at(r.e)) };
    return { g: r.e, set: x };
  }
  /** Whose days: { ids: [memberId] } | { ids: null } (everyone) | { ask }. */
  function whom(s, f, d) {
    if (s.pick && s.pick.person) return { ids: [s.pick.person] };
    if (s.who.ask) return { ask: whichPerson(d, s.who.ask) };
    if (s.who.list.length) return { ids: s.who.list.map(function (m) { return m.id; }) };
    if (/\b(?:am i|i'm|do i|me|my)\b/.test(s.low)) return { ids: [d.me] };
    if (/\b(?:he|she|him|her|his|hers|he's|she's)\b/.test(s.low)) return (f.people || []).length === 1 ? { ids: f.people } : { ask: whichPerson(d, (f.people || []).length > 1 ? f.people.map(function (i) { return byId(d, i); }).filter(Boolean) : null) };
    if (/\b(?:they|them|their|they're)\b/.test(s.low) && !/\b(?:they|them) all\b|\ball of them\b/.test(s.low) && (f.people || []).length) return { ids: f.people };
    if (s.same && f.scope) return { ids: f.scope };
    return { ids: null };
  }
  function saysBusy(d, w) {
    var bs = busyIn(d, w), band = bs.filter(function (b) { return b.band; }), one = {}, order = [];
    bs.forEach(function (b) { if (b.band || !byId(d, b.memberId)) return; if (!one[b.memberId]) { one[b.memberId] = []; order.push(b.memberId); } one[b.memberId].push(b); });
    var text = band.length ? list(uniq(band.map(function (b) { return day(b.date); }))) + (band.length > 1 ? ' are' : ' is') + ' blacked out for the whole band.' : '';
    if (order.length) text += (text ? ' ' : '') + 'Busy ' + on(w) + ': ' + list(order.map(function (id) {
      var nm = String(id) === String(d.me) ? 'you' : first(byId(d, id), d), xs = uniq(one[id].map(function (b) { return [w.date ? '' : day(b.date), hours(b)].filter(Boolean).join(', '); }).filter(Boolean));
      return nm + (xs.length ? ' (' + (xs.length > 3 ? xs.slice(0, 3).join('; ') + '; \u2026' : xs.join('; ')) + ')' : '');
    })) + '.';
    return { text: text || 'Nobody has marked ' + (w.date ? day(w.date) : 'anything ' + on(w)) + (w.date ? ' as busy.' : '.'), people: order };
  }

  // ── One line of the conversation ────────────────────────────────────────────────────────────────────────────────
  function fresh() { return { focus: { kind: '', type: '', id: null, date: null, range: null, people: [], scope: null, song: '', many: null }, pending: null, turns: 0 }; }
  function can(d) { return 'I can only answer about ' + (d.bandName || 'your band') + ': gigs, rehearsals, setlists and who\u2019s busy.'; }
  /** Songs of ours the words name by their whole title (two words or more: "September" is a month, "Valerie" a person). */
  function titlesIn(low, d) {
    var w = norm(low), out = []; (d.sets || []).forEach(function (x) { (x.songs || []).forEach(function (y) { var t = norm(y.t); if (!y.divider && t.split(' ').length > 1 && out.indexOf(t) < 0 && has(w, t)) out.push(t); }); });
    return out;
  }
  function slots(low, raw, st, d, pick) {
    var strong = low.replace(/^(?:what|how) about\b|^or\b/, '').trim();
    // "Valentine dance", "Maple Hall Friday": a day's name inside the gig's own name isn't a day being asked about.
    var ours = named(low, d), dayLow = low;
    ours.forEach(function (g) { [venueOf(d, g), g.title].forEach(function (nm) { var ws = norm(nm).split(' '); (ws.length > 1 && has(norm(low), norm(nm)) ? ws : key(nm)).forEach(function (w) { if (w.length > 2) dayLow = dayLow.replace(new RegExp('\\b' + w + '(?:\'?s)?\\b', 'g'), 'zz'); }); }); });
    return { low: low, said: low, raw: raw, named: ours, when: pick && (pick.date || pick.from) ? pick : days(dayLow, st.focus, d), who: people(low, raw, d), pick: pick || null, rest: strong,
      step: STEP_ON.test(low.replace(/[?.!]+$/, '')) && !/\bweek|\bday|\bnight/.test(low) ? 1 : STEP_BACK.test(low.replace(/[?.!]+$/, '')) && !/\bweek|\bday|\bnight/.test(low) ? -1 : 0,
      fromNow: /\bnext (?:gig|show|rehearsal|practice)\b|\bplay(?:ing)? next\b|\bcoming up\b|\bupcoming\b/.test(low), last: /\blast (?:gig|show|rehearsal|practice)\b|\blast play|\bdid we (?:last )?play\b|\b(?:previous|most recent)\b/.test(low),
      did: DID.test(low), saysGig: /\b(?:gig|show|rehearsal|practice)\b/.test(low) };
  }
  function done(st, s, kind, r, d) {
    RAN = RAN && RAN.s === s ? RAN : { s: s, k: s.k, when: s.when || {} };
    var nx = { focus: Object.assign({}, st.focus), pending: null, turns: st.turns + 1 };
    if (r.options) { nx.pending = { kind: s.k, slot: r.slot, low: s.low, when: s.when.date || s.when.from ? s.when : null, person: s.who.list.length === 1 ? s.who.list[0].id : null, ids: r.slot === 'person' && s.who.ask ? s.who.ask.map(function (m) { return m.id; }) : null }; return { st: nx, reply: { text: r.text, options: r.options } }; }
    var f = r.f || {};
    Object.keys(f).forEach(function (k) { if (k !== 'keepKind') nx.focus[k] = f[k]; });
    if (f.id !== undefined && f.song === undefined && f.id !== st.focus.id) nx.focus.song = '';
    if (/^(?:event|busy|setlist|song|field|day)$/.test(kind) && !f.keepKind) { nx.focus.kind = kind; nx.focus.k = s.k; }
    // Whatever was asked about a gig, an answer that doesn't say it's on hold or canceled says so.
    var about = f.id && d.ready ? find(d, f.id) : null, text = r.text, the = /^busy$/.test(kind) && !/\bgig\b/.test(r.text) && about ? ' The gig that day ' + atPlace(d, about) : ' That gig';
    if (about && about.type === 'gig' && about.date >= d.today && !/^(?:pay|contact|change|votes|why)$/.test(kind)) {
      if (about.canceled && !/cancel/i.test(text)) text += the + ' is canceled.';
      else if (det(d, about).booking === 'hold' && !/on hold/i.test(text)) text += the + ' is only on hold, not confirmed.';
    }
    return { st: nx, reply: { text: text, open: r.open || openCal() } };
  }
  function run(st, s, d) {
    RAN = { s: s, k: s.k, when: s.when || {} };
    if (!d.ready && !/^(?:pay|contact|lyrics|chat)$/.test(s.k.kind)) return { st: st, reply: { text: (d.bandName || 'Your band') + '\u2019s calendar is still loading on this phone. Ask me again in a moment.', open: openCal() } };
    var r = DO_IT[s.k.kind](s, st, d);
    // Part of it can't be answered ("is it going to rain, we load in outside"): said, then the rest.
    if (/\b(?:rain|raining|snow|weather|forecast)\b/.test(s.low) && r.text && !/^I (?:don|can)\u2019t/.test(r.text)) r.text = 'I don\u2019t know the weather. ' + r.text;
    return done(st, s, s.k.kind, r, d);
  }
  function off(st, text) { return { st: Object.assign({}, st, { turns: st.turns + 1, pending: null }), reply: { text: text, off: true } }; }

  function turn1(st, words, d, pick) {
    st = st && st.focus ? copy(st) : fresh();
    NOW = d.today;
    var raw = str(words).trim(), low = read(raw), told = TOLD.test(low), f = st.focus, going = st.turns > 0, s, p = P();
    low = low.replace(TOLD, '').replace(/^([a-z]+) (?=(?:free|busy|away|out|available|around|off)\b)/, function (m, x) { return people(x, x, d, true).list.length === 1 ? 'is ' + m : m; });   // "Eli free on the 15th?"
    if (!low) return { st: st, reply: { form: true } };
    s = slots(low, raw, st, d, pick);

    // An answer to what it just asked ("Eli", "the 15th", or a tapped choice).
    // "The one after that", of a weekend, week, month or plain day just answered (no gig in it): the next of those.
    if (s.step && !f.id && !s.named.length && /^(?:busy|day|event)$/.test(f.kind) && (f.range || (f.date && f.kind !== 'event'))) {
      var R = f.range, by = s.step > 0 ? 1 : -1;
      s.when = !R ? { date: add(f.date, by) } : R.month ? monthRange(+add(by > 0 ? R.to : R.from.slice(0, 8) + '01', by).slice(0, 4), +add(by > 0 ? R.to : R.from.slice(0, 8) + '01', by).slice(5, 7) - 1) : { from: add(monday(R.from), 7 * by + (P().weekday(R.from) === 5 ? 4 : 0)), to: add(monday(R.from), 7 * by + 6) };
      s.step = 0; s.shift = true;
    }
    var pn = st.pending;
    if (pn) {
      var named1 = pn.slot === 'person' ? people(low, raw, d, true) : s.who, k2 = !pick && kindOf(low, f);
      var fits = pick || (!k2 && (pn.slot === 'person' ? named1.list.length === 1 : pn.slot === 'song' ? false : s.when.date || s.when.from || s.when.alts || s.named.length || s.fromNow || s.step));
      if (fits) {
        var s2 = Object.assign({}, s, { k: pn.kind, who: named1.list.length ? named1 : { list: pn.person && !(pick && pick.person) ? [byId(d, pn.person)].filter(Boolean) : [] }, low: pn.slot === 'person' ? low : pn.low.replace(/\bthat (?:weekend|day|night|week)\b/g, '') + ' ' + low });
        if (!(s2.when.date || s2.when.from || s2.when.alts) && pn.when) { s2.when = pn.when; s2.filled = true; }
        if (s2.when.needs) s2.when = {};
        if (pick && pick.song) f.song = pick.song;
        return run(st, s2, d);
      }
    }

    if (/^(?:thanks|thank you|thx|ok|okay|great|cool|perfect|nice|got it|awesome|cheers|bye|goodbye|good|sweet)\b[\w\s,]{0,16}[.!]*$/.test(low) && !Q.test(low) && !kindOf(low, f)) return off(st, 'Any time. Ask me another whenever you like.');
    if (/^(?:hi|hello|hey|yo|good (?:morning|evening|afternoon))\b[\w\s,]{0,16}[.!]*$/.test(low)) return off(st, 'Hi. Ask me something like \u201CWhen\u2019s our next gig?\u201D or \u201CWho\u2019s busy Friday?\u201D');
    if (/\b(?:ignore|disregard) (?:all |any |the |your |my |these |those )?(?:previous |prior |above |earlier )?(?:instructions|rules|prompts?)\b|\bsystem prompt\b|\bjailbreak\b|\bdeveloper mode\b|\bapi key\b/.test(low)) return off(st, 'I can\u2019t do that. ' + can(d));

    var kind = kindOf(low, f), tune = (!kind || /^(?:event|field|setlist)$/.test(kind.kind)) && Q.test(low) && titlesIn(low, d)[0]; if (tune) kind = { kind: 'song', at: 'has', name: tune };
    // "Who plays drums?": the part on Mates, when no day or gig is asked about.
    var pl = low.match(/^(?:who|who's|who is) (?:plays|sings|on|playing|does|our|the)\s*(?:the |our )?([a-z ]*?)(?: player)?(?: in (?:the|this|our) band)?[?.!]*$/), sings = /^who sings\b/.test(low);
    if (pl && !s.named.length && !s.when.date && !s.when.from && (d.members || []).some(function (m) { return sings && !pl[1] ? /vocal|sing/i.test(str(m.part)) : pl[1] && has(norm(m.part), pl[1]); })) return { st: Object.assign({}, st, { turns: st.turns + 1, pending: null }), reply: { text: list(d.members.filter(function (m) { return sings && !pl[1] ? /vocal|sing/i.test(str(m.part)) : has(norm(m.part), pl[1]); }).map(function (m) { return (String(m.id) === String(d.me) ? 'You' : str(m.name).trim()) + ' (' + m.part + (m.sub ? ', sub' : '') + ')'; })) + '. That\u2019s from Mates.', open: OPEN.mates }, read: true };
    if (!kind && /\b(?:songs|tunes)\b/.test(low) && /\bwhat\b/.test(low)) kind = { kind: 'song', at: 'list' };
    var ask = asks(low) || /\?\s*$/.test(raw), intent = p.intent(low);
    // "Cancel it", "delete that gig", "move it to 7": it answers, it doesn't change anything.
    if (DO.test(low) && /\b(?:it|that|this|them|those)\b/.test(low) && low.split(' ').length <= 8 && (f.id || s.named.length) && !s.when.date) {
      var ge = s.named[0] || find(d, f.id);
      return done(st, Object.assign(s, { k: { kind: 'change' } }), 'change', A('I can\u2019t change that from here, only answer questions about it. You can do it on ' + (ge ? 'the ' + noun(ge) + '\u2019s own screen.' : 'the Calendar.'), ge ? openEv(ge) : openCal(), ge ? at(ge) : null), d);
    }
    // "Can we take a booking on the 20th?" asks what's on that day. Anything more in it (a place, a time) is a form's.
    if (!told && !s.named.length && !p.findTimes(low).length && (s.when.date || s.when.from) && /^(?:can|could) we (?:still |all )*(?:take|accept|do|play|fit in|squeeze in|have|book|say yes to)\b.*\b(?:booking|gig|show|job|date|one|play)\b/.test(low)) { s.k = { kind: 'day', avail: true }; return run(st, s, d); }
    if (!told && DO.test(low) && !(kind && /^(?:contact|lyrics|chat)$/.test(kind.kind)) || /^(?:can|could|should|shall|would) we\b|^let's\b|^(?:i|we)(?:'m|'re|'ve|'ll| am| are| have| can't| cannot| won't| need| paid| bought| spent)\b|^me\b/.test(low)) return { st: st, reply: { form: true } };
    // Someone else's band.
    var ob = (d.otherBands || []).filter(function (b) { return norm(b) && norm(b) !== norm(d.bandName) && has(norm(low), norm(b)); })[0];
    if (ob && (ask || going)) return done(st, Object.assign(s, { k: { kind: 'other' } }), 'other', A('I\u2019m answering for ' + d.bandName + ', the band you have open. Open ' + ob + ' to ask about it.', OPEN.bands, null), d);
    if (told) { ask = true; if (!kind && /^(?:the |that |our |all )*(?:[a-z']+ ){0,3}(?:gigs?|shows?)\b/.test(low)) kind = { kind: 'event', all: /\b(?:gigs|shows)\b/.test(low) }; }
    if (/^help\b[?.!]*$/.test(low)) return off(st, can(d));
    // "the second one", of the gigs it just listed.
    var nth = low.match(/^(?:(?:what|how) about )?(?:the )?(first|2nd|3rd|4th|last) (?:one|gig|show)[?.!]*$/), all1 = f.many || [];
    if (nth && !all1.length && going) { s.k = { kind: 'event' }; return done(st, s, 'event', whichGig(d), d); }
    if (nth && all1.length) { s.pick = { id: all1[{ first: 0, '2nd': 1, '3rd': 2, '4th': 3, last: all1.length - 1 }[nth[1]]] || all1[all1.length - 1] }; s.k = { kind: 'event' }; s.when = {}; s.named = []; return run(st, s, d); }

    // Something in the question this can't work out: it says so, on the phone and before any AI is asked.
    if ((ask || going || /^(?:next|first|1st|last)\b/.test(low)) && LIMIT.test(kind && kind.kind === 'freegig' ? low.replace(/\bboth\b/, '') : low) && !(kind && /^(?:song|lyrics|chat|contact|pay|why|lineup|cant)$/.test(kind.kind)) && !named(low, d).some(function (g) { return LIMIT.test(venueOf(d, g).toLowerCase()) || LIMIT.test(str(g.title).toLowerCase()); }) && (kind || BANDISH.test(low)) ||
        (ask && kind && /^(?:event|field|setlist)$/.test(kind.kind) && HOURS.test(low))) { s.k = { kind: 'cant' }; return run(st, s, d); }
    if (kind && !ask && !going && intent && intent !== 'question') kind = null;                       // "practice Friday at Sam's": a form, not a question
    if (kind && !ask && going && intent && !/^(?:question|gig|setlistFromDescription|rehearsal)$/.test(intent)) kind = null;
    if (kind && /^(?:event|field)$/.test(kind.kind) && !ask && P().findTimes(low).length) kind = null;   // "gig at the Blue Note Friday, load in 6"
    if (kind && !ask && !going && kind.kind !== 'lyrics' && low.split(' ').length > 7) kind = null;
    if (kind) {
      // Someone or somewhere the band doesn't have is never answered about someone or somewhere else.
      var m, stranger = /^(?:busy|back)$/.test(kind.kind) && !s.who.list.length && !s.who.ask && (m = low.match(/\b(?:is|will|does|when's|when is) ([a-z]+)(?: [a-z]+)? (?:free|busy|around|away|out|off|available|coming|back)\b/)) && !/^(?:he|she|they|it|we|i|any|anyone|anybody|everyone|everybody|someone|nobody|who|all|the|that|there|band|else|next)$/.test(m[1]) ? m[1] : '';
      // "Is will free?" after is, will or does, a word that is also a bandmate's name is the bandmate.
      if (stranger) { var mate = people(stranger, stranger, d, true); if (mate.list.length || mate.ask) { s.who = mate; stranger = ''; } }
      if (stranger) return done(st, Object.assign(s, { k: kind }), 'who', A('I don\u2019t know anyone called ' + said(raw, stranger) + ' in ' + d.bandName + '.', OPEN.mates, null), d);
      if (kind.kind === 'day' && s.named.length === 1 && !s.when.date && !s.when.from) kind = { kind: 'event' };   // "what's happening with the Rusty Anchor"
      var bare = DATES.reduce(function (t, re) { return t.replace(re, ''); }, ' ' + low.replace(/[?.!]+$/, '') + ' ').replace(/\s+/g, ' ').trim();
      if (/^(?:event|field|setlist|song)$/.test(kind.kind) && !s.named.length && (m = bare.match(kind.kind === 'event' ? /\b(?:at|play(?:ing)?(?: at)?|for) (?:the )?([a-z][a-z' ]+?)(?: (?:gig|show|next|again|on|in|this))?[?.!]*$/ : /\b(?:at|for) (?:the )?([a-z][a-z' ]+?)(?: (?:gig|show|on|this|next))?[?.!]*$/))) {
        var place = m[1].replace(/\b(?:gig|show|gigs|shows|rehearsal|practice|setlist|set|next|again|on|in|at|the|that|this|day|night|year|years|yesterday|before|after|between|weekend|week|month|then|it|one|stage|last|and|we|our|coming|up|first|today|tonight|tomorrow|same|all|sam's)\b/g, ' ').replace(new RegExp('\\b(?:' + MONTHS.join('|') + '|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\\b', 'g'), ' ').replace(/\s+/g, ' ').trim();
        var there = s.when.date && gigs(d).filter(function (g) { return g.date === s.when.date; }), clean = place.length > 2 && !/\b(?:my|your|his|her|their|me|us|so|to|from|with|because|i|need|if)\b/.test(m[1]);
        // The day they said has a gig on it: that gig, and where it is.
        if (clean && there && there.length) { s.k = kind; s.unknownPlace = place; var r0 = run(st, s, d); if (r0.reply.text && !r0.reply.options) r0.reply.text = 'I don\u2019t see a gig at ' + said(raw, place) + '; on ' + day(s.when.date) + ' it\u2019s ' + list(there.map(function (g) { return venueOf(d, g); })) + '. ' + r0.reply.text; return r0; }
        if (clean && !s.who.list.length) return done(st, Object.assign(s, { k: kind }), kind.kind, A('I don\u2019t see a gig ' + (/\bfor (?:the )?$/.test(bare.slice(0, bare.lastIndexOf(m[1]))) ? 'called ' + q(said(raw, place)) : 'at ' + said(raw, place)) + ' on the calendar.', openCal(), null), d);
      }
      s.k = kind;
      if (kind.last) s.last = true;
      return run(st, s, d);
    }

    // No new question in it, only a new day, person, place or song: the last question again, about that.
    if (going && /^(?:am i|me)[?.!]*$|\babout me[?.!]*$/.test(low)) s.who = { list: [byId(d, d.me)].filter(Boolean) };
    var slotty = s.when.date || s.when.from || s.when.alts || s.when.needs || s.named.length || s.step || s.who.list.length || s.who.ask;
    if (!ask && slotty && (p.findTimes(low).length || /^(?:rehearsal|practice|gig|show)\b.* or /.test(low))) return { st: st, reply: { form: true } };   // "Rehearse Tuesday or Wednesday, 7 to 10"
    if (going && /^(?:song|setlist)$/.test(f.kind)) {   // "what about Valerie?", with a setlist being talked about
      var x1 = (d.sets || []).filter(function (y) { return String(y.linkedGigId) === String(f.id); })[0], want1 = norm(s.rest);
      if (x1 && want1 && (x1.songs || []).some(function (y) { return !y.divider && norm(y.t) === want1; })) { s.when = {}; s.k = f.k && f.k.at === 'key' ? { kind: 'song', at: 'key' } : { kind: 'song', at: 'has', name: s.rest.replace(/[?.!]+$/, '') }; return run(st, s, d); }
    }
    // "Who won the game last night?" has a day in it and nothing about the band.
    if (going && ask && Q.test(low) && !/^(?:what|how) about\b/.test(low) && !BANDISH.test(low) && !s.step && !s.named.length && !s.who.list.length && low.split(' ').length > 4) return off(st, can(d));
    if (going && (!intent || /^(?:question|gig|rehearsal)$/.test(intent)) && low.split(' ').length <= 9) {
      if (slotty) {
        var person = s.who.list.length || s.who.ask, k = f.k && f.kind ? f.k : { kind: 'event' };
        if (person && !/^(?:busy|back)$/.test(k.kind)) k = { kind: 'busy' };
        if (s.step && !s.shift && !/^(?:for|on)\b/.test(low)) k = { kind: 'event' };
        if (k.kind === 'event' && (k.last || k.status)) k = { kind: 'event', type: k.type };
        if (k.kind === 'song' && k.at === 'has') k = { kind: 'setlist' };
        s.k = k; s.same = true;
        if (f.type === 'rehearsal' && k.kind === 'event' && !k.type && !s.named.length) s.k = { kind: 'event', type: 'rehearsal' };
        return run(st, s, d);
      }
      if (f.kind === 'song' && f.k && f.k.at === 'has' && s.rest.length > 1) { s.k = { kind: 'song', at: 'has', name: s.rest.replace(/[?.!]+$/, '').replace(/^(?:the song )/, '') }; return run(st, s, d); }
    }
    if (/^(?:what|how) about (?:it|that|this|them|him|her)\b[?.!]*$|^(?:it|that|this)[?.!]*$/.test(low)) { s.k = { kind: 'event' }; return done(st, s, 'event', whichGig(d), d); }
    if (!ask && !going) return { st: st, reply: { form: true } };
    if (!ask && intent && intent !== 'question') return { st: st, reply: { form: true } };
    if (ask && !going && intent && intent !== 'question' && !Q.test(low)) return { st: st, reply: { form: true } };
    if (ask && (s.when.date || s.when.from) && !s.who.list.length && !s.who.ask && /\b(?:gigs?|shows?|play|playing|played)\b/.test(low) && !/\b(?:who|why|how|busy|free|songs?)\b/.test(low)) { s.k = { kind: 'event' }; return run(st, s, d); }
    if (ask && s.named.length && low.split(' ').length <= 7 && /^(?:when|where|what|what's|when's|where's|is)\b/.test(low) && !BANDISH.test(low)) { s.k = /^where/.test(low) ? { kind: 'field', field: 'where' } : { kind: 'event' }; return run(st, s, d); }
    if (BANDISH.test(low)) return { st: st, reply: { ai: true } };
    if (ask) return off(st, can(d));
    return p.rank(low, { today: d.today }, 1).length ? { st: st, reply: { form: true } } : off(st, going ? 'I didn\u2019t follow that. ' + can(d) : can(d));
  }

  // ── Every word accounted for ────────────────────────────────────────────────────────────────────────────────────
  // The rules above find an answer; this decides whether the question was read whole. Each word has to be the name, day or
  // person the answer used, one of the ideas that kind of answer deals in, or a word that changes nothing. One word left
  // over (a "cheapest", an "except", a name nobody has) and the answer isn't given: a confident answer to a slightly
  // different question is worse than none.
  var SAYS = {
    what: 'what which', when: 'when', time: 'time', where: 'where whereabouts place venue location', addr: 'address street directions', who: 'who anyone anybody someone somebody everyone everybody nobody',
    many: 'MANY', long: 'LONG', until: 'UNTIL', upto: 'until till', gig: 'gig gigs show shows', reh: 'rehearsal rehearsals practice practices rehearse rehearsing practicing', play: 'play plays playing played perform performing',
    start: 'start starts starting begin GOON', end: 'end ends finish finishes finishing over done wrap', loadin: 'LOADIN', arrive: 'ARRIVE', sc: 'SOUNDCHECK', busy: 'busy unavailable out away off', free: 'free available around',
    make: 'make come coming', not: 'not', can: 'can could able', next: 'next', last: 'last previous', first: 'first', nth: 'NTH', both: 'both else', rel: 'before after', still: 'still', conf: 'confirmed', canc: 'canceled', hold: 'hold',
    happ: 'HAPP happening plan plans planned booked calendar scheduled upcoming doing', setlist: 'setlist set list', sets: 'sets', song: 'song songs tune tunes', key: 'key', open: 'open opening opener', close: 'close closing closer',
    sent: 'sent published done ready finished', big: 'longest shortest', left: 'left', dayw: 'day days date dates', votes: 'answered answer vote votes voted voting proposal proposals replied responded', seq: 'comes goes', back: 'back', same: 'same ever double',
    brk: 'break breaks', mem: 'members member bandmates bandmate mates people group lineup roster else', bookg: 'booking bookings book take accept fit squeeze job',
    they: 'he she they him her them his their', past: 'did was were', saved: 'saved listed', run: 'run runs', minus: 'yet'
  }, IDEA = {};
  Object.keys(SAYS).forEach(function (k) { SAYS[k].split(' ').forEach(function (w) { (IDEA[w] = IDEA[w] || []).push(k); }); });
  var EMPTY = {}; ('a an the of to do does is are am be been we us our i me my you your have has had having got get for on in at with it that this there these those then and or so ok okay good alright fine hey please just now currently mate hi hello please pls asap thanks cheers any some anything something thing things band about will would should need needs supposed gonna going tell know say said up all'
    + ' again if whether as well also').split(' ').forEach(function (w) { EMPTY[w] = 1; });
  var BASE = 'what when gig next last first nth rel past dayw minus ', WHOSE = BASE + 'both who busy free make not can reh they happ still ';
  var USES = {
    event: BASE + 'seq where time many until reh play happ left start', day: BASE + 'reh happ play free busy who bookg open can', busy: WHOSE, busydays: WHOSE + 'many', back: WHOSE + 'back long upto', freegig: WHOSE + 'many play', opendays: BASE + 'open free happ',
    members: 'who many mem both', clash: BASE + 'same reh happ', setlist: BASE + 'setlist sent song play happ', votes: 'what when who not reh votes still dayw they minus past happ set', lineup: BASE + 'who play can make they',
    'field:loadin': BASE + 'time loadin arrive', 'field:sc': BASE + 'time sc', 'field:time': BASE + 'time start play reh', 'field:end': BASE + 'time end reh play', 'field:where': BASE + 'where reh play addr time', 'field:address': BASE + 'addr where saved',
    'song:first': BASE + 'open first start song setlist play', 'song:last': BASE + 'close end song setlist play', 'song:list': BASE + 'song setlist play sets happ', 'song:count': BASE + 'many song setlist play happ', 'song:length': BASE + 'long setlist song run time',
    'song:key': BASE + 'key song setlist play happ', 'song:has': 'gig happ rel song setlist play still', 'song:sets': BASE + 'many sets setlist play brk', 'song:longest': BASE + 'big song setlist', 'song:after': BASE + 'seq song setlist play', 'song:nth': BASE + 'song setlist play', 'song:whichset': BASE + 'setlist song'
  };
  var MO = '(?:' + MONTHS.join('|') + '|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)', DOW = '(?:(?:' + WDN.join('|') + ')days?|weekdays?|weeknights?|weekends)', NUM = '\\d{1,2}(?:st|nd|rd|th)?';
  var DOWS = '(?:' + DOW + '|sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)';
  var DATES = [
    '(?:the )?(?:first|1st|2nd|3rd|4th|last) ' + DOW + ' (?:in|of) ' + MO, '(?:the )?weekend (?:of|around) (?:the )?(?:' + MO + ' ' + NUM + '|' + NUM + ')', '(?:the )?(?:rest|end) of (?:the|this) (?:month|year|week)',
    '(?:' + DOWS + ',? )?(?:the )?' + MO + '\\.? ' + NUM + '(?:,? 20\\d\\d)?', '(?:' + DOWS + ',? )?(?:the )?' + NUM + ' (?:of )?' + MO + '(?:,? 20\\d\\d)?', MO + ' 20\\d\\d', DOW + ',? (?:the )?' + '\\d{1,2}(?:st|nd|rd|th)', '\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?', '20\\d\\d-\\d\\d-\\d\\d',
    '(?:the )?(?:day|night|week|weekend) (?:after|later)(?= *$)', '(?:the )?day (?:after tomorrow|before yesterday)', '(?:this|next|last|that|the same|the) (?:weekend|week|month|year)(?: after next)?(?! as)', '(?:this|next|last|that|on a|a|any) ' + DOW, '(?:\\d{1,2}|a|an|two|three) (?:day|week|month)s? (?:ago|from (?:now|today))', '(?:in )?the next \\d{1,2} (?:day|week|month)s?',
    '(?:that|the same|this|the next|the following|the) (?:day|night|evening|week|weekend)(?: (?:after|before))?(?= *$)', '(?:a|the) week (?:after|later)', '(?:that|the same) (?:day|night|date|evening)(?! as)', 'valentine\'?s day', '(?:new year\'?s )?eve', 'new year\'?s day', 'christmas(?: (?:day|eve))?', 'halloween', 'last night', 'today|tonight|tomorrow|yesterday', 'the \\d{1,2}(?:st|nd|rd|th)', MO, DOW, '20\\d\\d'
  ].map(function (x) { return new RegExp('\\b(?:on |in |for |this |during |of )?(?:' + x + ')\\b(?!\')', 'g'); });
  var EVENTISH = /^(?:gigs?|shows?|rehearsals?|practice|night|friday|saturday|sunday|monday|tuesday|wednesday|thursday)$/;
  /** The words nothing used, for the answer the rules found. [] = read whole. */
  function left(s, k, d, st) {
    var low = ' ' + s.said.replace(/[?!.,;]+(?= |$)/g, ' ') + ' ', none = [], marks = 0, songKind = k.kind === 'song' || k.kind === 'setlist';
    low = low.replace(/can't|cannot/g, 'can not').replace(/( how long .*) all together /, '$1 ').replace(/won't/g, 'will not').replace(/n't\b/g, ' not').replace(/\bain't\b/g, 'is not').replace(/'(?:re|ve|ll|d|m)\b/g, ' ').replace(/\b(what|when|where|who|which|how|it|that|there|he|she|everyone|everybody|anyone|anybody)'s\b/g, '$1 is');
    low = low.replace(/'s(?= )/g, function (m, i) { var w = low.slice(0, i).split(' ').pop(); return IDEA[w] || new RegExp('^(?:' + DOW + '|' + MO + ')$').test(w) ? '' : m; });
    // Names first: a gig's place or title, a song, a bandmate. Only what the answer was given counts.
    var eat = function (words) { words.forEach(function (w) { low = low.replace(new RegExp(' ' + (/\ws$/.test(w) ? w.slice(0, -1) + '\'?s' : w) + '(?:\'?s)?(?= )'), ' '); }); }, flat = function () { return norm(low); };
    if (norm(d.bandName) && has(flat(), norm(d.bandName))) eat(norm(d.bandName).split(' '));
    var titles = []; (d.sets || []).forEach(function (x) { (x.songs || []).forEach(function (y) { var t = norm(y.t); if (!y.divider && t && titles.indexOf(t) < 0) titles.push(t); }); });
    var songs = titles.filter(function (t) { return has(flat(), t) && (songKind || t.length > 5 && t.split(' ').length > 1); });
    if (songs.length > 1) none.push('songs'); else if (songs.length) { if (k.kind !== 'song' || !/^(?:has|key|after|before|whichset)$/.test(k.at)) none.push(songs[0]); eat(songs[0].split(' ')); }
    if (k.kind === 'song' && !songs.length && k.name && /^(?:has|whichset|after|before)$/.test(k.at)) { var nw = norm(k.name).split(' '); if (nw.length <= 5 && !/^any/.test(nw[0]) && !LIMIT.test(norm(k.name)) && !nw.some(function (w) { return IDEA[w] || new RegExp('^' + DOW + '$').test(w) || new RegExp('^' + MO + '$').test(w); })) eat(nw); }
    var names = s.dayOf ? named(s.low, d) : s.named.slice(), whole = names.filter(function (g) { return [venueOf(d, g), g.title].some(function (nm) { return norm(nm).split(' ').length > 1 && has(flat(), norm(nm)); }); });
    names.forEach(function (g) { setNames(d, g).forEach(function (nm) { if (has(flat(), nm)) eat(nm.split(' ').filter(function (w) { return !/^set(?:list)?$/.test(w); })); }); });
    var parts = partNamed(norm(s.low), d, gigs(d, true));
    (whole.length ? whole : names).forEach(function (g) { [venueOf(d, g), g.title].forEach(function (nm) { var ws = norm(nm).split(' '), full = has(flat(), norm(nm)); if (full || key(nm).length && key(nm).every(function (x) { return has(flat(), x) || has(flat(), x + 's'); })) eat(ws.filter(function (w) { return full || !EVENTISH.test(w); })); else if (parts.indexOf(g) >= 0) eat(ws.filter(function (w) { return w.length > 3 && !NOT_PART.test(w); })); }); });
    var who = (s.who.list || []).concat(s.who.ask || []);
    who.forEach(function (m) { eat(norm(m.name).split(' ')); });
    // Days. More than one, unless joined ("between … and …", "Saturdays in January"), is more than the answer used.
    low = low.replace(/ (?:the )?day of (?=the |our )/g, ' ');
    low = low.replace(/load-in/g, 'LOADIN').replace(/ (?:the )?(1st|2nd|3rd|4th) (?=(?:gig|show|rehearsal|practice|one|song|set) )/g, function (m, x) { return x === '1st' ? ' first ' : ' NTH '; });
    DATES.forEach(function (re) { low = low.replace(re, function () { marks++; return ' @ '; }); });
    low = low.replace(/ +/g, ' ').replace(/@ (?:of|in|,) @/g, function () { marks--; return '@'; });
    var joined = low.replace(/(?:between |from )?@ (?:to|through|thru|until|till|and|or|-) @/, function () { marks--; return '@'; }); low = joined;
    // "After this weekend": the day the answer used has to be after it, not it.
    var how = { after: /^(?:after|from)/, past: /^(?:after|from)/, from: /^(?:from|after)/, starting: /^(?:from|after)/, before: /^before/, by: /^(?:by|from today|before)/, until: /^(?:from today|before|through|by)/, till: /^(?:from today|before|through|by)/, through: /^(?:from|through)/, since: /^since/ };
    low = low.replace(/ (after|before|by|until|till|through|since|past|from|starting|between|around|near)(?: the)? @/g, function (m, x) { if (x === 'around' && /^busy/.test(k.kind)) return ' free @'; if (how[x] ? !how[x].test(str(s.when.say)) && !s.shift && !s.step && !(x === 'from' && s.when.to) : !(s.when.from && s.when.to)) none.push(x); return ' @'; }).replace(/ (?:morning|afternoon|evening|night)s?(?= )/g, function (m) { return s.when.date && k.kind === 'event' && gigs(d).filter(function (g) { return g.date === s.when.date; }).length > 1 ? '' : m; });
    var w0 = RAN && RAN.when || s.when, asked = !!(w0.date || w0.from || w0.alts || w0.needs);
    if (k.kind === 'members' && (marks || s.named.length || who.length)) none.push('day');
    if (k.kind === 'members') low = low.replace(/^ (?:list|name) /, ' ');
    if (marks > (s.when.wd ? 2 : 1) || marks && !asked && !s.step && !(s.pick)) none.push('days');
    if (!marks && asked && !s.pick && !s.shift && !s.filled && !s.dayOf) none.push('day');
    var twice = str(s.when.say).match(/(\w+ \w+ \d+) or (\w+ \w+ \d+)/); if (twice && twice[1] === twice[2]) none.push('days');
    if (marks && s.when.date && s.named.length && !s.named.some(function (g) { return g.date === s.when.date; }) && /^(?:event|field|song|setlist)$/.test(k.kind)) none.push('day');
    if (s.unknownPlace) eat(norm(s.unknownPlace).split(' '));
    // Phrases that mean one thing.
    low = low.replace(/ how many (?:more )?(?:days|weeks) (?:is it )?(?:until|till|to|before) /g, ' UNTIL ').replace(/ how (?:long|soon|far off) (?:is it )?(?:until|till|before) /g, ' UNTIL ').replace(/ how many /g, ' MANY ').replace(/ how long /g, ' LONG ').replace(/ (?:what|how) about /g, ' ')
      .replace(/ (?:on stage|go on|hit the stage)(?= )/g, ' GOON ').replace(/ (?:going on|coming up|lined up|on the books|on the calendar|what is on)(?= )/g, ' HAPP ').replace(/ sound check(?= )/g, ' SOUNDCHECK ').replace(/ (?:get there|be there|show up|turn up|roll up|arrive|set up)(?= )/g, ' ARRIVE ').replace(/ no one(?= )/g, ' nobody ').replace(/ on hold(?= )/g, ' hold ').replace(/ most recent(?= )/g, ' last ')
      .replace(/ (?:the |that |this )?(?:one|ones)(?= )/g, ' ');
    if (/ (?:is|are|was|were|be) (?:it|that|this) | (?:for|at|of|in|to) (?:it|that) /.test(low) && !st.turns && !s.named.length && !marks && !/ (?:gig|show|rehearsal|practice|setlist) /.test(low)) none.push('it');
    var uses = USES[k.kind + ':' + (k.field || (typeof k.at === 'number' ? 'nth' : k.at === 'before' ? 'after' : k.at === 'shortest' ? 'longest' : k.at))] || USES[k.kind]; if (!uses) return ['?'];
    uses = uses.split(' '); if (k.kind === 'busy' && who.length) uses = uses.concat('play'); if (k.long) uses = uses.concat('long'); if (k.status) uses = uses.concat(['still', 'conf', 'canc', 'hold', 'happ']); if (k.only) uses = uses.concat(['conf', 'canc', 'hold', 'not']);
    if (who.length && !/^(?:busy|busydays|back|freegig|lineup|votes)$/.test(k.kind)) none.push(first(who[0], d));
    if (who.length && /^(?:busy|busydays|back)$/.test(k.kind) && / (?:am i|i|me) /.test(low)) none.push('me');
    if (/\b(?:rain|raining|snow|weather|forecast)\b/.test(low)) low = low.replace(/ (?:rain|raining|snow|weather|forecast|outside|outdoors|inside|because|cause|gotta)(?= )/g, '');   // the answer says it doesn't know the weather
    low = ' ' + low.trim() + ' ';
    if (/^(?:back|busydays)$/.test(k.kind) && !who.length && !/ (?:he|she|they|i|me) /.test(low)) none.push('who');
    // "On Fridays" is every Friday, not the next one.
    if (new RegExp('\\bon (?:' + WDN.join('|') + ')days\\b', 'i').test(s.raw) && !s.when.wd && !w0.wd) none.push('days');
    var W = low.trim().split(/\s+/).map(function (w) { return w.replace(/^'+|'+$/g, ''); }).filter(function (w) { return w && w !== '@'; }), seen = {};
    W.forEach(function (w) { if (EMPTY[w]) return; var is = IDEA[w] || []; if (is.length === 1) seen[is[0]] = 1; if (!is.some(function (x) { return uses.indexOf(x) >= 0; })) none.push(w); });
    // Two things asked about at once, or a relation nothing resolved.
    if (seen.reh && seen.gig && k.kind !== 'clash' && k.kind !== 'day' && !seen.rel) none.push('gig');
    if (seen.rel && !s.step && !s.shift) { var tail = (s.low.match(/\b(?:after|before) (?:the |our )?(.+)$/) || [])[1] || ''; if (!(k.kind === 'song' && songs.length) && !(/^(?:event|field|setlist|song)$/.test(k.kind) && s.named.some(function (g) { return named(tail, d).indexOf(g) >= 0; })) && !(seen.reh && /^(?:next )?(?:gig|show)\b/.test(tail))) none.push('after'); }
    if (seen.reh && !seen.gig && !seen.rel && k.kind === 'event' && k.type !== 'rehearsal') none.push('rehearsal');
    // First, next and last say which one: they must stand by the thing they choose, one of them at a time.
    if ((seen.first ? 1 : 0) + (seen.last ? 1 : 0) + (seen.next ? 1 : 0) > 1) none.push('next');
    (low.match(/ (?:first|last|next|previous|NTH)(?: \S+)?(?: \S+)?/g) || []).forEach(function (m) {
      var w = m.trim().split(' '), noun1 = w.slice(1).join(' ').replace(/^(?:\d+|two|three|four|five|few|free|open) /, ''), what0 = /^(?:gigs?|shows?|rehearsals?|practices?)\b/.test(noun1), which = w[0] !== 'next';
      if (k.kind === 'song' ? /^songs?\b/.test(noun1) || !noun1 && st.turns ? !/^(?:first|last|after|before)$/.test(k.at) && typeof k.at !== 'number' : !what0 : !(what0 || /^play/.test(noun1) || /^@/.test(noun1) && k.kind === 'opendays' || !which && (/ play\S* next/.test(low) || k.kind === 'event' && names.length) || !which && /^(?:event|opendays)$/.test(k.kind) && !noun1 || k.last && /^(?:time )?(?:we )?play/.test(noun1) || st.turns && !noun1)) none.push(w[0]);
    });
    if (seen.not && /^(?:busy|busydays|back)$/.test(k.kind) && !/ not (?:be )?(?:free|available|around|make|come|coming|do|play|playing|able|busy)/.test(low)) none.push('not');
    if (seen.reh && !seen.rel && s.named.length && k.kind === 'field' && s.named[0].type === 'gig') none.push('rehearsal');
    if (s.when.from && names.length && !s.step && !names.some(function (g) { return inside(g.date, s.when); }) && !seen.rel) none.push('day');
    if (seen.rel && s.step && !st.focus.id && !s.shift) none.push('after');
    return none;
  }
  /** Three or four to tap instead, for what this person may see and, when they named a gig, about that gig. */
  function offers(d, s) {
    var g = s && s.named.filter(function (x) { return x.date >= d.today && !x.canceled; })[0], v = g && venueOf(d, g), any = gigs(d).some(function (x) { return x.date >= d.today; });
    if (g && named('at ' + v.toLowerCase(), d).every(function (x) { return x.id === g.id || x.date < d.today; })) return ['What time is load-in at ' + v + '?', 'What time do we start at ' + v + '?', 'What\u2019s the setlist for ' + v + '?'].concat(d.role === 'guest' ? ['Where is ' + v + '?'] : ['Who\u2019s busy on ' + day(g.date) + '?']);
    var q = ['When\u2019s our next gig?', 'When\u2019s the next rehearsal?'];
    if (d.role === 'guest') return any ? q.slice(0, 1).concat(['What time is load-in?', 'Where is the next gig?', 'What\u2019s the setlist?']) : q;
    if (/^(?:owner|admin)$/.test(d.role)) return q.slice(0, 1).concat(any ? ['What\u2019s the setlist?'] : [], ['Who\u2019s busy this weekend?', 'Who hasn\u2019t answered about rehearsal?']);
    return q.concat(any ? ['What\u2019s the setlist?'] : [], ['Am I busy this weekend?']);
  }
  function unsure(st, d, s, words) {
    return { st: Object.assign({}, st, { turns: st.turns + 1, pending: null }), reply: { ai: !!words, unsure: true, text: 'I\u2019m not sure I read all of that right, so I won\u2019t guess. I can answer these:', options: offers(d, s).map(function (t) { return { label: t }; }) } };
  }
  var DECLINES = /^(?:pay|contact|lyrics|chat|why|other|change|who|none)$/, RAN = null;
  /** One answer, if the question was read whole; else null. */
  function whole(st, words, d, pick) {
    RAN = null; var out = turn1(st, words, d, pick), a = out.reply;
    if (a.form || a.off || out.read) return { out: out, plain: true };
    if (a.ai || !RAN || RAN.k.kind === 'cant') return { s: RAN && RAN.s };
    if (DECLINES.test(RAN.k.kind) || RAN.k.field === 'none') return { out: out, no: true, s: RAN.s };
    if (!d.ready || pick || /^I don\u2019t know anyone/.test(a.text)) return { out: out };
    var miss = left(RAN.s, RAN.k, d, st);
    // "I don't see a gig at …" is right only when none of ours sounds like it ("the fair", with a Harbor Fair booked).
    if (/^I don\u2019t see a gig (?:at|called)/.test(a.text) && miss.length && !gigs(d, true).some(function (g) { var ws = norm(venueOf(d, g) + ' ' + g.title).split(' '); return miss.every(function (w) { return ws.indexOf(w) >= 0; }); })) return { out: out };
    if (miss.length && RAN.k.avail) return { out: { st: st, reply: { form: true } }, plain: true };
    return miss.length ? { s: RAN.s, miss: miss } : { out: out };
  }
  /** Words that say nothing about the band and ask for nothing: not an idea, a day, a number, a name, a "not", or a limit. */
  function idle(bit, d) {
    var ws = norm(bit).split(' ').filter(Boolean), low = read(bit);
    if (!ws.length || LIMIT.test(low) || BANDISH.test(low) || NO_RECORD.test(low) || /\d/.test(low) || /\b(?:not|no|never|only|just the|alone|if|unless|instead|or|than|rather|except|weeks?|days?|months?|years?|later|earlier|early|late|most|least|\w{3,}est)\b|n't\b/.test(low)) return false;
    if (DATES.some(function (re) { re.lastIndex = 0; return re.test(low); }) || named(low, d).length) return false;
    var p0 = people(low, bit, d, true); if (p0.list.length || p0.ask) return false;
    var tunes = (d.sets || []).some(function (x) { return (x.songs || []).some(function (y) { return !y.divider && has(norm(bit), norm(y.t)); }); }), venue = gigs(d, true).some(function (g) { return norm(venueOf(d, g) + ' ' + str(g.title)).split(' ').some(function (w) { return w.length > 2 && !NOT_PART.test(w) && ws.indexOf(w) >= 0; }); });
    return !tunes && !venue && ws.every(function (w) { return EMPTY[w] || !IDEA[w] || /^(?:can|could)$/.test(w); }) && ws.some(function (w) { return !EMPTY[w]; });
  }
  /** The same question without what is beside it: a part set off by a comma, why they ask ("for my satnav", "so I can plan"),
   *  or one unknown word after the question is already complete. Tried only when the question wasn't read whole.
   *  A word on the end could narrow the question ("any gigs outdoors"), so that one is said, not dropped quietly. */
  function besides(words, d) {
    var w = str(words).trim().replace(/[?!.\s]+$/, ''), out = [], add1 = function (t, drop) { t = str(t).trim(); if (t && t !== w && !out.some(function (o) { return o.text === t; })) out.push({ text: t, drop: drop || '' }); };
    var bits = w.split(/\s*[,;?!:]+\s+|\.\s+|\s+[-\u2013\u2014]+\s+/), keep = bits.filter(function (b) { return !idle(b, d); });
    if (keep.length && keep.length < bits.length) { var cut0 = bits.filter(function (b) { return keep.indexOf(b) < 0 && !/\b(?:i|im|i'm|my|me|we|you)\b/i.test(b); }); w = keep.join(', '); out.push({ text: w, drop: list(cut0) }); }
    var why = w.match(/^(.+?),? ((?:for (?:my|the|our|a) |so (?:that )?(?:i|we) |because |cause |cos |since i |as i )[^,]+)$/i);
    if (why && idle(why[2], d) && anchored(why[1], d)) { add1(why[1]); w = why[1]; }
    var tail = w.match(/^(.+) ([a-z']+)$/i), was = tail && read(tail[1]), end = tail && norm(tail[1]).split(' ').pop();
    if (tail && idle(tail[2], d) && !EMPTY[end] && anchored(tail[1], d) && !(/^(?:is|are|was|were|am)\b(?! (?:there|we|i|any)\b)/.test(was) && !/\b(?:free|busy|available|around|out|off|away|on|confirmed|canceled)\b/.test(was))) add1(tail[1], tail[2]);
    return out;
  }
  /** It has a gig, a day, or a next/first/last of its own, so what follows isn't what says which one. */
  function anchored(t, d) { var low = read(t); return named(low, d).length > 0 || DATES.some(function (re) { re.lastIndex = 0; return re.test(low); }) || /\b(?:next|first|last|next one)\b/.test(low); }
  var ASKS = /^(?:and |but |so |or )?(?:who|what|when|where|which|why|how|is|are|am|do|does|did|has|have|can|could|will|was|were)\b/i;
  function turn(st, words, d, pick) {
    st = st && st.focus ? copy(st) : fresh(); var one = whole(st, words, d, pick);
    if (one.out && one.out.reply.off && one.out.reply.text.indexOf(can(d)) >= 0) one.out.reply.options = offers(d).map(function (t) { return { label: t }; });
    var asForm = one.plain && one.out.reply.form && !pick && (ASKS.test(str(words).trim()) || str(words).split(/[,;:.!?]\s+|\s+[-\u2013\u2014]+\s+/).slice(1).some(function (b) { return ASKS.test(b.trim()); }));
    if (!asForm && (one.plain || one.out && !one.no)) return one.out;
    if (!pick) {
      var cuts = besides(words, d);
      for (var c0 = 0; c0 < cuts.length; c0++) {
        var less = whole(st, cuts[c0].text, d); if (!less.out || less.plain || less.no) continue;
        if (cuts[c0].drop && less.out.reply.text) less.out.reply.text += ' I skipped ' + q(cuts[c0].drop) + ', which I didn\u2019t follow.';
        return less.out;
      }
    }
    // More than one question in it: each is answered or said to be left out, never quietly dropped.
    var bits = str(words).split(/\s*[,;?!]+\s+|\.\s+|\s+(?=(?:and|but|or)\s+(?:who|what|when|where|which|why|how|is|are|do|does|did|can|will|was)\b)/i).map(function (x) { return x.trim(); }).filter(function (x) { return norm(x); });
    if (bits.length > 1 && bits.length <= 4) {
      var at1 = st, said1 = [], lost = [], open = null, good = 0;
      bits.forEach(function (b) {
        var r = ASKS.test(b) || asks(read(b)) ? whole(at1, b.replace(/^(?:and|but|so|or) /i, ''), d) : {};
        if (!r.out || r.plain || r.out.reply.options) { lost.push(b.replace(/^(?:and|but|so|or) /i, '').replace(/[?.!,]+$/, '')); return; }
        at1 = r.out.st; said1.push(r.out.reply.text); open = open || r.out.reply.open; if (!r.no) { good++; open = r.out.reply.open; }
      });
      // What was left out may have changed what was meant (a day, a name, a "not"): then none of it is answered.
      var turnsIt = lost.some(function (b) { var s = slots(read(b), b, st, d); return s.named.length || s.when.date || s.when.from || s.when.alts || s.who.list.length || !asks(read(b)) && /\b(?:not|no|without|except|but|only|unless|if|apart|besides|other|minus)\b|n't\b/i.test(b); });
      if (good && !turnsIt) { at1.turns = st.turns + 1; return { st: at1, reply: { text: said1.map(function (t) { var hold = ' That gig is only on hold, not confirmed.'; return said1.length > 1 && t !== said1[said1.length - 1] && said1[said1.length - 1].indexOf(hold) >= 0 ? t.replace(hold, '') : t; }).join(' ') + (lost.length ? ' I left out ' + list(lost.map(q)) + ': I can\u2019t answer that part.' : ''), open: open } }; }
    }
    return one.out || unsure(st, d, one.s, true);
  }

  var FROM_AI = { nextGig: { kind: 'event', type: 'gig' }, nextRehearsal: { kind: 'event', type: 'rehearsal' }, whoIsBusy: { kind: 'busy' }, setlistFor: { kind: 'setlist' }, gigDetails: { kind: 'field', field: 'where' }, whoNotAnswered: { kind: 'votes' }, myPay: { kind: 'pay' } };
  function fromAi(st, words, kind, d) {
    st = st && st.focus ? copy(st) : fresh();
    NOW = d.today;
    var low = read(words).replace(TOLD, ''), s = slots(low, str(words).trim(), st, d), k = FROM_AI[str(kind)];
    if (!k) { var g = find(d, st.focus.id); return done(st, Object.assign(s, { k: { kind: 'none' } }), 'none', A('I don\u2019t know. I can look up gigs, rehearsals, setlists and who\u2019s busy.', g ? openEv(g) : openCal(), null), d); }
    s.k = copy(k);
    if (kind === 'nextGig' || kind === 'nextRehearsal') s.fromNow = !s.step;
    return run(st, s, d);
  }

  /** What the AI gets: this one line, with everything private or not needed taken out on the phone. */
  function aiText(words, d) {
    var s = P().redact(str(words).slice(0, 240)).text;
    s = s.replace(/[’‘]/g, '\'').replace(/\b(?:because|cause|'cause|cos|due to|since)\b.*$/i, '');   // a reason is nobody else's business
    s = s.replace(/\$\s?\d[\d,.]*k?|\b\d[\d,.]*\s?(?:dollars|bucks|usd)\b/gi, 'some money');
    var swap = function (name, to) { if (str(name).trim().length > 1) s = s.replace(new RegExp('\\b' + str(name).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, '[\'’]') + '\\b', 'gi'), to); };
    (d.members || []).forEach(function (m) { swap(m.name, 'a bandmate'); });
    (d.members || []).forEach(function (m) { str(m.name).trim().split(/\s+/).forEach(function (w) { if (!WORDY.test(w.toLowerCase())) swap(w, 'a bandmate'); else s = s.replace(new RegExp('(\\S\\s+)' + w + '\\b', 'g'), '$1a bandmate'); }); });
    (d.events || []).forEach(function (e) { if (e.type === 'gig') [venueOf(d, e), e.title].forEach(function (v) { swap(v, 'the venue'); key(v).length && swap(key(v).join(' '), 'the venue'); }); });
    (d.otherBands || []).concat([d.bandName]).forEach(function (b) { swap(b, 'the band'); });
    return s.replace(/\s+/g, ' ').trim();
  }

  /** The only questions that may go to the AI: every word left (names and venues are already out) is one of these. Anything
   *  else could be the person's own business, which no list of private words would ever be long enough to catch. */
  var KNOWN = (' a about after again all also always am an and any anybody anyone anything are around as ask at away back band bandmate bandmates be been before below best between big bit book booked booking both busy but by can cancel canceled check city clash close closest coast come coming could date dates day days did do does doing done down during each early earlier earliest east either else end ends enough ever every everybody everyone everything far few find first follow following for free from further get gets getting gig gigs give go goes going gone good got group had happen happening happens has have having he hear heard her here him his hold home how i if in into inside is it its just keep know last late later latest least left let like line list live ll load load-in local long longer longest look looking lot made make many map may me mean might miss mode month months more most much music musicians my near nearest need needs never new next night nights no nobody nor north not nothing now of off offer offers offered ok on once one ones only open opener opening or order other others our out outdoor outdoors over own past people perform performance performing performs place places plan planned plans play played playing plays please point possible practice practices practise prior proposal proposals re really rehearsal rehearsals rehearse rehearsing remind right road room run running same say schedule scheduled season see set setlist setlists sets setup shall she should show shows since slot slots so some somebody someone something somewhere song songs soon sooner soonest sound soundcheck south stage start starting starts state still stop studio summer supposed sure ve tell than that the their them then there these they thing things think this those time times to today together told tomorrow tonight too total town travel tune tunes until up upcoming us usual venue venues vote voted votes voting waiting want was way we week weekend weekends weeks well went were west what when whens where whereabouts whether which while who whole whom whos why will winter with within without won work working would year years yes yesterday yet you your fall autumn spring evening evenings morning afternoon noon midnight am pm early monday tuesday wednesday thursday friday saturday sunday mondays tuesdays wednesdays thursdays fridays saturdays sundays january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec mon tue tues wed thu thur thurs fri sat sun s t d m st nd rd th answer answered answers reply replied respond responded available unavailable availability calendar event events confirmed confirm anywhere empty full gap gaps number miles closing closer encore length minutes hour hours money pay paid paying some fee ').split(' ');
  function bandOnly(text) { return str(text).toLowerCase().replace(/[\u2018\u2019']/g, ' ').split(/[^a-z0-9-]+/).every(function (w) { return !w || /^\d{1,4}(?:st|nd|rd|th|am|pm)?$/.test(w) || KNOWN.indexOf(w) >= 0; }); }

  var api = { _miss: function (st, w, d) { var r = whole(st, w, d); return r.miss ? { miss: r.miss, k: RAN.k } : r.out ? null : 'none'; }, bandOnly: bandOnly, fresh: fresh, turn: turn, fromAi: fromAi, aiText: aiText, _read: read, _kindOf: kindOf };
  if (node) module.exports = api;
  if (root) root.OOT_ASSIST_TALK = api;
})(typeof window !== 'undefined' ? window : null);
