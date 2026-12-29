/**
 * BUSY-MARK (the bandleader, Dec 24; closes PRIV-1): when a bandmate has shared busy time with this band (a Personal ·
 * Only me entry with "Let bandmates see you're busy" ticked for it), the other members' calendars aren't blank. They see
 * WHO, and their part, and the time if one was given, so whoever books that day knows to line up a sub. They never see
 * the title, the note or the place: the band only ever holds
 * bands/{b}/busy/{uid}__{id} = { memberId, date, start, end } (the rules deny anything else, R-PERS.2).
 *
 * Month marker (the bandleader chose "a", Dec 24): a silver person in a soft round badge in the day's marker row, the
 * same size as the gig, rehearsal and Personal markers beside it; one badge per day with a count when 2+ bandmates.
 *
 * Silver/slate on purpose: not violet (your own Personal), red (Blackout), gold (Gig), blue (Rehearsal) or teal
 * (Custom). Dark: a #e6ebf2 figure on a faint silver disc with a silver rim on the navy tiles; light: a #3c4757 figure
 * on a pale slate disc with a #5a6678 rim on the white tiles.
 *
 * Pure helpers (no Firebase): the app passes the members list and the busy docs in, so the unit test reads them directly.
 */
(function (root) {
  'use strict';

  /** Whether a new Personal entry starts shared as busy with every band the member is in (they can untick any).
   *  ON: the bandleader's decision, Dec 24 ("make it default"). Saved entries keep what they were saved with. */
  var SHARE_BY_DEFAULT = true;
  /** The heading over the band ticks, and the plain line under them. */
  var SHARE_HEADING = 'Let bandmates see you\u2019re busy';
  var SHARE_LINE = 'Bandmates see only that you\u2019re busy and when, never what it is.';

  var SILVER = '#cfd6e0', SLATE = '#5a6678';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /** The part as a sentence reads it: "Bass" → "bass", "Lead Guitar" → "lead guitar"; "B3 organ", "DJ" stay. */
  function part(inst) {
    var t = String(inst || '').trim().replace(/\s+/g, ' ');
    if (!t) return '';
    return t.split(' ').map(function (w) { return /^[A-Z][a-z'’&-]*$/.test(w) ? w.toLowerCase() : w; }).join(' ');
  }
  function memberOf(members, id) { return (members || []).filter(function (m) { return m && String(m.id) === String(id); })[0] || null; }
  /** "Sam Okafor (bass)"; first: "Sam (bass)"; no instrument: "Sam Okafor". */
  function who(m, first) {
    var name = String((m && m.name) || 'A bandmate').trim();
    if (first && m && m.name) name = name.split(/\s+/)[0];
    var p = part(m && m.inst);
    return p ? name + ' (' + p + ')' : name;
  }

  // "2:00 PM" → { h: '2', m: '00', ap: 'PM' }
  function clock(t) {
    var x = /^\s*(\d{1,2})(?::(\d{2}))?\s*([AaPp])\.?[Mm]?\.?\s*$/.exec(String(t || ''));
    return x ? { h: String(+x[1]), m: x[2] || '00', ap: x[3].toUpperCase() + 'M' } : null;
  }
  function one(c, compact) { return c.h + (compact && c.m === '00' ? '' : ':' + c.m); }
  /** "2:00–5:00 PM" (compact: "2–5 PM"); across noon "11:00 AM–1:00 PM"; one end only: "from 2:00 PM" / "until 5:00 PM". '' = no time given. */
  function range(start, end, compact) {
    var a = clock(start), b = clock(end);
    if (!a && !b) return String(start || '').trim() ? String(start).trim() + (String(end || '').trim() ? '\u2013' + String(end).trim() : '') : '';
    if (a && !b) return 'from ' + one(a, compact) + ' ' + a.ap;
    if (!a && b) return 'until ' + one(b, compact) + ' ' + b.ap;
    return a.ap === b.ap ? one(a, compact) + '\u2013' + one(b, compact) + ' ' + b.ap : one(a, compact) + ' ' + a.ap + '\u2013' + one(b, compact) + ' ' + b.ap;
  }
  /** "busy 2:00–5:00 PM" or "busy all day". */
  function when(b, compact) { if (b && b.start === 'TBD') return 'busy, time TBD'; var r = range(b && b.start, b && b.end, compact); return r ? 'busy ' + r : 'busy all day'; }
  /** The day-view and Agenda line: "Sam Okafor (bass) · busy 2:00–5:00 PM". */
  function rowText(m, b) { return who(m) + ' \u00b7 ' + when(b); }
  /** The conflict line: "Sam (bass) is busy 2–5 PM that day." / "Sam (bass) is busy all day." */
  function conflictLine(m, b) {
    var r = range(b && b.start, b && b.end, true);
    if (b && b.start === 'TBD') return who(m, true) + ' is busy that day, time TBD.';
    if (b && b.start && !b.end) return who(m, true) + ' is busy ' + r + '.';   // "Sam (bass) is busy from 6 PM."
    return who(m, true) + ' is ' + (r ? 'busy ' + r + ' that day.' : 'busy all day.');
  }
  /** What to do about it, by what's being booked. */
  function advice(kind) {
    return kind === 'gig' ? 'Book anyway, or line up a sub.'
      : kind === 'propose' ? 'Propose anyway, or choose another day.'
      : 'Schedule anyway, or choose another day.';
  }
  /** The dialog's title and buttons when every conflict is shared busy time (null: keep the blackout wording). */
  function confirmText(kind, mode, conflicts) {
    var list = conflicts || [];
    if (!list.length || list.some(function (c) { return !c || !c.busy; })) return null;
    var names = []; list.forEach(function (c) { if (names.indexOf(c.first) < 0) names.push(c.first); });
    return {
      title: (names.length === 1 ? names[0] + ' is' : 'Bandmates are') + ' busy that day',
      ok: kind === 'gig' ? (mode === 'save' ? 'Save anyway' : 'Book anyway') : (kind === 'propose' ? 'Propose anyway' : (mode === 'save' ? 'Save anyway' : 'Continue anyway')),
      cancel: 'Choose different date'
    };
  }
  /** The busy part of a conflict message (blackout lines are written by calendar-date-helpers.js as before). */
  function conflictText(kind, conflicts) {
    var lines = (conflicts || []).filter(function (c) { return c && c.busy && c.line; }).map(function (c) { return c.line; });
    return lines.length ? lines.join('\n') + '\n\n' + advice(kind) : '';
  }
  /** One conflict entry for a busy doc (calendar conflicts list): name and time only. */
  function conflictOf(members, b) {
    var m = memberOf(members, b.memberId);
    return { person: (m && m.name) || 'A bandmate', first: m && m.name ? String(m.name).trim().split(/\s+/)[0] : 'A bandmate', title: 'Busy', busy: true, line: conflictLine(m, b),
      note: 'busy ' + (b.start ? b.start + (b.end ? '\u2013' + b.end : '') : 'all day'), memberId: b.memberId };
  }

  // ── Drawing ──
  var S = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
  /** A head and shoulders, outlined: "a bandmate" (day cards, the Agenda chip, the filter). */
  function glyph(size, cls) {
    var sz = size || 14;
    return '<svg class="oot-busy-ico' + (cls ? ' ' + cls : '') + '" width="' + sz + '" height="' + sz + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<circle ' + S + ' cx="12" cy="8.2" r="4.2"/><path ' + S + ' d="M4.2 20.6c.9-4.3 4-6.6 7.8-6.6s6.9 2.3 7.8 6.6"/></svg>';
  }
  /** The Month marker: a solid head and shoulders in a soft round badge, drawn as one SVG so it stays crisp at 14-17 px.
   *  The shoulders end on an arc inside the rim, like a portrait in a medallion. */
  function badge(size) {
    var sz = size || 16;
    return '<svg class="oot-busy-badge" width="' + sz + '" height="' + sz + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<circle class="bm-disc" cx="12" cy="12" r="10.9"/>' +
      '<g class="bm-fig"><circle cx="12" cy="8.9" r="3.6"/><path d="M6.3 19.6c.8-3.5 3.1-5.3 5.7-5.3s4.9 1.8 5.7 5.3a9.5 9.5 0 0 1-11.4 0z"/></g></svg>';
  }
  /** What a Month tile gets for n bandmates busy that day: { pip (in the marker row), cls (on the tile), label }.
   *  compact: other markers share the row (they shrink to 12-13 px there too). */
  function cell(n, names, compact) {
    if (!n) return { pip: '', cls: '', label: '' };
    var label = (names && names.length ? names.join(', ') : n + ' bandmate' + (n === 1 ? '' : 's')) + ' busy';
    var count = n > 1 ? '<span class="busy-pip-count">' + n + '</span>' : '';
    return { pip: '<div class="cal-pip-busy" role="img" title="' + esc(label) + '" aria-label="' + esc(label) + '">' + badge(compact ? 14 : 17) + count + '</div>', cls: ' has-busy', label: label };
  }
  /** A day-view card: "Sam Okafor (bass) · busy 2:00–5:00 PM", with the line under it saying what it means. */
  function dayCard(m, b) {
    return '<div class="cal-busy-card" data-member="' + esc(b.memberId) + '">' + glyph(18) +
      '<div class="cal-busy-txt"><div class="cal-busy-k">Bandmate busy</div><div class="cal-busy-row">' + esc(rowText(m, b)) + '</div>' +
      '<div class="cal-busy-sub">Only the time is shared. Line up a sub if you book this day.</div></div></div>';
  }
  /** The Agenda chip for a busy row (silver, not the red Blackout chip). */
  function chip(cls) { return '<span class="oot-busy-chip' + (cls ? ' ' + cls : '') + '">' + glyph(13) + '<span>Busy</span></span>'; }

  var L = 'body.light ', G = '#sc-cal #cgrid-wrap #cgrid';
  var CSS = [
    '.oot-busy-ico{display:inline-block;flex:0 0 auto;vertical-align:-.2em;color:' + SILVER + '}',
    L + '.oot-busy-ico{color:' + SLATE + '}',
    // The Month marker: a silver figure in a soft disc (dark), a slate figure in a pale disc (light).
    // 2+ bandmates: the count sits beside the badge, not over its corner (the marker row clips what overflows it, .pips).
    '.cal-pip-busy{position:relative;display:inline-flex;align-items:flex-end;justify-content:center;line-height:1;gap:1px}',
    '.oot-busy-badge{display:block;flex:0 0 auto;overflow:visible}',
    '.oot-busy-badge .bm-disc{fill:rgba(207,214,224,.20);stroke:rgba(226,232,240,.82);stroke-width:1.5}',
    '.oot-busy-badge .bm-fig{fill:#eef2f7}',
    G + ' .cal-pip-busy .oot-busy-badge{filter:drop-shadow(0 0 2.5px rgba(207,214,224,.35))}',
    L + '.oot-busy-badge .bm-disc{fill:#e4e9f0;stroke:' + SLATE + '}',
    L + '.oot-busy-badge .bm-fig{fill:#3c4757}',
    L + G + ' .cal-pip-busy .oot-busy-badge{filter:none}',
    '.busy-pip-count{font:800 9.5px/1 "Exo 2",system-ui,sans-serif;color:#eef2f7;margin-bottom:-1px;font-variant-numeric:tabular-nums}',
    L + '.busy-pip-count{color:#3c4757}',
    // the day view (drawer and + Event): one quiet card per bandmate
    '.cal-busy-card{display:flex;align-items:flex-start;gap:9px;padding:8px 12px;border-radius:8px;margin-bottom:6px;' +
      'background:linear-gradient(135deg,rgba(207,214,224,.16) 0%,rgba(207,214,224,.04) 55%,#0a1628 100%);border:1px solid rgba(207,214,224,.42)}',
    '.cal-busy-card>.oot-busy-ico{margin-top:2px}',
    '.cal-busy-txt{flex:1;min-width:0}',
    // BUSY-CARD-SMALL (busy lesson review, Dec 24): the app's floor is 13 px for reading text, 12 px for labels.
    '.cal-busy-k{font-family:"Russo One",sans-serif;font-size:12px;letter-spacing:1.5px;color:' + SILVER + ';text-transform:uppercase}',
    '.cal-busy-row{font-size:13px;color:#fff;font-weight:600;margin-top:1px}',
    '.cal-busy-sub{font-size:13px;color:#aab6c8;margin-top:2px;line-height:1.35}',
    L + '.cal-busy-card{background:linear-gradient(135deg,#eef1f5 0%,#f7f8fa 60%,#ffffff 100%);border-color:rgba(90,102,120,.45)}',
    L + '.cal-busy-k{color:' + SLATE + '}' + L + '.cal-busy-row{color:#1a2233}' + L + '.cal-busy-sub{color:#4a5566}',
    // Agenda: silver chip and a silver day header for a day with only bandmates' busy time
    '.oot-busy-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 8px 2px 5px;border-radius:999px;border:1px solid ' + SILVER + ';background:rgba(207,214,224,.14);color:#e6eaf0;font-weight:700;line-height:1.25;white-space:nowrap;font-size:12px}',
    L + '.oot-busy-chip{border-color:' + SLATE + ';background:rgba(90,102,120,.10);color:#2f3a4a}',
    'body.oot-band-mode #cal-agenda .ag-dhead.ag-busy{background:#aeb8c6;color:#0f1a2c}' + L + '.oot-band-mode #cal-agenda .ag-dhead.ag-busy{background:' + SLATE + ';color:#fff}',
    '#cal-agenda .ag-dhead .oot-busy-ico.oot-evt-inherit{color:inherit;width:17px;height:17px}',
    '#cal-agenda .ag-k-busy .ag-t{color:#dfe4ea}' + L + '#cal-agenda .ag-k-busy .ag-t{color:#3d4757}',
    // Agenda's filter panel (a dark card in both modes): the Busy row's icon, silver like the others' bright colours
    '#ag-filter-sheet .agf-ico .oot-busy-ico{width:22px;height:22px;color:' + SILVER + '}',
    // the member's side: the plain line under the band ticks
    '#oot-personal .ps-share-line{margin:10px 0 14px !important;font-size:12.5px;line-height:1.4}'
  ].join('\n');

  function install(doc) {
    doc = doc || (typeof document !== 'undefined' ? document : null);
    if (!doc || !doc.head || doc.getElementById('oot-busy-css')) return;
    var st = doc.createElement('style'); st.id = 'oot-busy-css'; st.textContent = CSS; doc.head.appendChild(st);
  }

  var api = { SHARE_BY_DEFAULT: SHARE_BY_DEFAULT, SHARE_HEADING: SHARE_HEADING, SHARE_LINE: SHARE_LINE, COLOR: SILVER, part: part, who: who, memberOf: memberOf,
    range: range, when: when, rowText: rowText, conflictLine: conflictLine, advice: advice, confirmText: confirmText, conflictText: conflictText,
    conflictOf: conflictOf, glyph: glyph, badge: badge, cell: cell, CSS: CSS, dayCard: dayCard, chip: chip, install: install };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.OOT_BUSY_MARK = api;
    if (typeof document !== 'undefined') {
      if (document.head) install(document);
      else document.addEventListener('DOMContentLoaded', function () { install(document); });
    }
  }
})(typeof window !== 'undefined' ? window : this);
