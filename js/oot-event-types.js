/**
 * Event types (private bands; Rich, Dec 9, EVT-TYPES-NAMES / EVT-TYPES-ICONS): ONE name, ONE colour and ONE icon per
 * type, used by the calendar key, + Event's "What kind of event?", Agenda (day strips and type chips), the Agenda
 * filter, Month's markers and the day cards. Change a name or an icon here and every one of those follows.
 *
 *   Gig             a ticket with a music note on its stub          gold
 *   Rehearsal       a stage microphone                              blue
 *   Unavailable     a "no entry" circle                             red
 *   Important date  a star with a spark                             teal
 *   Personal        a padlock whose keyhole is a person (only you)  lavender
 *
 * The icons are one inline SVG sprite (<symbol id="oot-evt-…">) appended to <body>; every place draws
 * <svg><use href="#oot-evt-gig"/></svg>, so the key, the picker, Agenda and the filter show literally the same
 * drawing. 24 × 24 grid, 2 px round strokes in currentColor, legible from 12 px (Month) to 24 px (the picker).
 * Colours have a darker twin for light mode. The original app (r968) keeps its own emoji.
 *
 * Names: the singular is the type's name everywhere (key, picker, chips, filter rows); the plural is only used in
 * sentences about several ("Showing Gigs + Rehearsals only").
 */
(function (root) {
  'use strict';
  var TYPES = [
    { key: 'gig', name: 'Gig', plural: 'Gigs', color: '#f5c518', light: '#8a6200', ink: '#ffe08a', lightInk: '#6b4c00' },
    { key: 'rehearsal', name: 'Rehearsal', plural: 'Rehearsals', color: '#4a9eff', light: '#1a56b0', ink: '#a9d0ff', lightInk: '#14468f' },
    { key: 'blackout', name: 'Unavailable', plural: 'Unavailable', color: '#ff4757', light: '#c8102e', ink: '#ffb0b8', lightInk: '#a00d25' },
    { key: 'custom', name: 'Important date', plural: 'Important dates', color: '#06d6a0', light: '#03795a', ink: '#8ff0d4', lightInk: '#03634a' },
    { key: 'personal', name: 'Personal', plural: 'Personal', color: '#b9a3ff', light: '#6a4fd6', ink: '#d8ccff', lightInk: '#553bb8' }
  ];
  var BY = {}; TYPES.forEach(function (t) { BY[t.key] = t; });

  // One drawing per type. Strokes use currentColor, so each icon takes the colour of where it sits.
  var S = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  var SYMBOLS = {
    // A ticket, tipped a little, notched on both sides, with a perforated stub and a music note on its face.
    gig: '<g transform="rotate(-12 12 12)"><path ' + S + ' d="M3.5 7.5A1.5 1.5 0 0 1 5 6h14a1.5 1.5 0 0 1 1.5 1.5v2.2a2.3 2.3 0 0 0 0 4.6v2.2A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5v-2.2a2.3 2.3 0 0 0 0-4.6z"/>' +
      '<path ' + S + ' stroke-dasharray="1.4 2.1" d="M15.6 7.4v9.4"/><path ' + S + ' d="M11 14.4V9.2l2.4-.7"/><circle cx="9.4" cy="14.5" r="1.7" fill="currentColor"/></g>',
    // A stage microphone: grille capsule, the cradle, the stand.
    rehearsal: '<rect ' + S + ' x="8.6" y="2.8" width="6.8" height="11.4" rx="3.4"/><path ' + S + ' d="M8.6 7.4h2.4M13 7.4h2.4M8.6 10.2h2.4M13 10.2h2.4"/>' +
      '<path ' + S + ' d="M5.6 11.2a6.4 6.4 0 0 0 12.8 0M12 17.6v3.6M8.8 21.2h6.4"/>',
    // "Not this time": a circle with a bar through it.
    blackout: '<circle ' + S + ' cx="12" cy="12" r="8.6"/><path ' + S + ' d="M5.9 5.9l12.2 12.2"/>',
    // A star to remember, with a spark at its shoulder.
    custom: '<path ' + S + ' fill="currentColor" fill-opacity=".22" d="M11 4.2l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L3.8 9.5l5-.7z"/>' +
      '<path ' + S + ' d="M19.2 2.8v3.4M17.5 4.5h3.4"/>',
    // A padlock whose keyhole is a person: locked to you.
    personal: '<path ' + S + ' d="M8 10.4V7.6a4 4 0 0 1 8 0v2.8"/><rect ' + S + ' x="4.6" y="10.4" width="14.8" height="10.8" rx="2.6"/>' +
      '<circle cx="12" cy="14" r="1.75" fill="currentColor"/><path fill="currentColor" d="M9.2 19.2c.35-1.7 1.45-2.6 2.8-2.6s2.45.9 2.8 2.6z"/>'
  };

  var CSS = [
    '.oot-evt-ico{display:inline-block;flex:0 0 auto;vertical-align:-.2em;overflow:visible}',
    TYPES.map(function (t) { return '.oot-evt-' + t.key + '{color:' + t.color + '}body.light .oot-evt-' + t.key + '{color:' + t.light + '}'; }).join(''),
    '.oot-evt-ico.oot-evt-inherit{color:inherit !important}',
    // The type chip: icon + name, tinted with the type's colour (Agenda rows, day cards).
    '.oot-evt-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 8px 2px 5px;border-radius:999px;border:1px solid var(--evt-c);background:color-mix(in srgb,var(--evt-c) 16%,transparent);color:var(--evt-ink);font-weight:700;line-height:1.25;white-space:nowrap;letter-spacing:.1px}',
    TYPES.map(function (t) { return '.oot-evt-chip[data-evt="' + t.key + '"]{--evt-c:' + t.color + ';--evt-ink:' + t.ink + '}body.light .oot-evt-chip[data-evt="' + t.key + '"]{--evt-c:' + t.light + ';--evt-ink:' + t.lightInk + '}'; }).join(''),
    // Agenda: the chip sits in the type column; a busy-shared personal entry says so beside its title.
    '#cal-agenda .ag-type.oot-evt-chip{font-size:12px}body.oot-band-mode #cal-agenda .ag-type.oot-evt-chip{font-size:12px;font-weight:700;letter-spacing:0}',
    'body.oot-band-mode #cal-agenda .ag-dhead b .oot-evt-ico{width:17px;height:17px}',
    'body.oot-band-mode #cal-agenda .ag-dhead.ag-custom{background:#06d6a0;color:#03261d}body.light.oot-band-mode #cal-agenda .ag-dhead.ag-custom{background:#03795a;color:#fff}',
    '#cal-agenda .ag-k-custom .ag-t{color:#8ff0d4}body.light #cal-agenda .ag-k-custom .ag-t{color:#03634a}',
    '#cal-agenda .ag-busy{flex:0 0 auto;font-size:10.5px;letter-spacing:.3px;border:1px dashed #b9a3ff;color:#d8ccff;border-radius:8px;padding:1px 6px}body.light #cal-agenda .ag-busy{border-color:#6a4fd6;color:#553bb8}',
    // The filter panel and the calendar key show the same icons.
    '#ag-filter-sheet .agf-ico .oot-evt-ico{width:22px;height:22px}',
    '#cal-legend-panel .cal-legend-ico .oot-evt-ico{width:20px;height:20px}',
    // Day cards: the icon leads the title; the Personal chip replaces the old "Only me" tag.
    '#cal-drawer .cal-event-title .oot-evt-ico{margin-right:5px;vertical-align:-3px}',
    '.cal-only-me.oot-evt-chip{font-size:10.5px;margin-left:6px;vertical-align:1px;padding:1px 7px 1px 4px}',
    '.cal-only-me.oot-evt-chip .oot-evt-ico{width:12px;height:12px}',
    // + Event: the label is the type's name, set in the picker's capitals.
    '#evm .evt-pick-l{text-transform:uppercase}',
    // Light mode: the filter panel stays a dark card, so its icons keep the bright colours; the picker's buttons
    // become a light tint of the type's colour (they faded into navy) with the darker label.
    TYPES.map(function (t) { return 'body.light #ag-filter-sheet .oot-evt-' + t.key + '{color:' + t.color + '}'; }).join(''),
    TYPES.map(function (t) {
      var sel = 'body.light #evm button[data-type="' + t.key + '"]' + (t.key === 'rehearsal' ? ',body.light #evm button[data-type="propose"]' : '');
      return sel.split(',').map(function (s) { return s + '{background:linear-gradient(135deg,color-mix(in srgb,' + t.color + ' 16%,#fff),#fff 70%) !important;color:#1a2a4a !important}'; }).join('') +
        sel.split(',').map(function (s) { return s + ' .evt-pick-l{color:' + t.light + ' !important}'; }).join('');
    }).join('')
  ].join('\n');

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function install(doc) {
    doc = doc || (typeof document !== 'undefined' ? document : null);
    if (!doc || !doc.body || doc.getElementById('oot-evt-sprite')) return;
    var st = doc.createElement('style'); st.id = 'oot-evt-css'; st.textContent = CSS; doc.head.appendChild(st);
    var box = doc.createElement('div');
    box.innerHTML = '<svg id="oot-evt-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden">' +
      TYPES.map(function (t) { return '<symbol id="oot-evt-' + t.key + '" viewBox="0 0 24 24">' + SYMBOLS[t.key] + '</symbol>'; }).join('') + '</svg>';
    doc.body.appendChild(box.firstChild);
  }

  /** The type's icon: <svg class="oot-evt-ico oot-evt-gig" data-evt="gig"><use href="#oot-evt-gig"/></svg>.
   *  size: px number or CSS length ('1em'); cls: extra classes; label: when the icon stands alone, its name for
   *  screen readers (otherwise it is decorative and the visible name says it). */
  function icon(key, size, cls, label) {
    if (!BY[key]) return '';
    var sz = size == null ? 16 : size;
    var a = label ? ' role="img" aria-label="' + esc(label === true ? BY[key].name : label) + '"' : ' aria-hidden="true"';
    return '<svg class="oot-evt-ico oot-evt-' + key + (cls ? ' ' + cls : '') + '" data-evt="' + key + '" width="' + sz + '" height="' + sz + '" viewBox="0 0 24 24" focusable="false"' + a + '>' +
      (label ? '<title>' + esc(label === true ? BY[key].name : label) + '</title>' : '') + '<use href="#oot-evt-' + key + '"></use></svg>';
  }
  /** Icon + name in the type's colours. */
  function chip(key, cls, iconSize) {
    var t = BY[key]; if (!t) return '<span class="' + (cls || '') + '">Event</span>';
    return '<span class="oot-evt-chip' + (cls ? ' ' + cls : '') + '" data-evt="' + key + '">' + icon(key, iconSize || 14) + '<span class="oot-evt-name">' + esc(t.name) + '</span></span>';
  }
  function name(key) { return BY[key] ? BY[key].name : 'Event'; }
  function plural(key) { return BY[key] ? BY[key].plural : 'Events'; }
  function color(key) { return BY[key] ? BY[key].color : '#8aa8d6'; }

  var api = { TYPES: TYPES, get: function (k) { return BY[k] || null; }, name: name, plural: plural, color: color, icon: icon, chip: chip, install: install, SYMBOLS: SYMBOLS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.OOT_EVT = api;
    if (typeof document !== 'undefined') {
      if (document.body) install(document);
      else document.addEventListener('DOMContentLoaded', function () { install(document); });
    }
  }
})(typeof self !== 'undefined' ? self : this);
