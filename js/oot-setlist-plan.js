/**
 * OOT_SETLIST_PLAN — how the Setlists screen orders a private band's setlists, and what each card's strip says
 * (Rich, Dec 8: Setlists option 3, cards like the Agenda).
 *
 *   next gig    the setlist of the soonest gig from today: gold strip, "🎟️ <date> · <venue>", "Next gig"
 *   later gigs  soonest first: blue strip, how far away ("Next week", "In 3 days", or nothing)
 *   drafts      no linked gig (or the gig is gone): grey strip, "✏️ Draft · no gig yet", in the band's own order
 *   past gigs   newest first, listed only when "Show past setlists" is on, or when one of them is open
 *
 * Pure: plan(list, opts) with opts { gig(id) -> { date, venue, title } | null, today 'YYYY-MM-DD', rel(iso) -> text,
 *   showPast, openId }. -> { order: [setlist], strip: { [id]: { kind, left, right } }, pastCount }
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_SETLIST_PLAN = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var TICKET = '🎟️', PENCIL = '✏️';

  function dayLabel(iso) {
    var p = String(iso || '').split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d) ? '' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function plan(list, opts) {
    opts = opts || {};
    var today = opts.today || '', rel = opts.rel || function () { return ''; };
    var up = [], drafts = [], past = [], strip = {};
    (list || []).forEach(function (s, i) {
      if (!s) return;
      var g = s.linkedGigId && opts.gig ? opts.gig(s.linkedGigId) : null;
      var x = { s: s, i: i, g: g, date: g && g.date ? String(g.date) : '' };
      if (x.date && x.date >= today) up.push(x); else if (x.date) past.push(x); else drafts.push(x);
    });
    up.sort(function (a, b) { return a.date.localeCompare(b.date) || a.i - b.i; });
    past.sort(function (a, b) { return b.date.localeCompare(a.date) || a.i - b.i; });
    var where = function (x) { return [dayLabel(x.date), x.g && (x.g.venue || x.g.title)].filter(Boolean).join(' · '); };
    up.forEach(function (x, k) { strip[x.s.id] = { kind: k === 0 ? 'next' : 'later', left: TICKET + ' ' + where(x), right: k === 0 ? 'Next gig' : (rel(x.date) || '') }; });
    drafts.forEach(function (x) { strip[x.s.id] = { kind: 'draft', left: PENCIL + ' Draft · no gig yet', right: '' }; });
    past.forEach(function (x) { strip[x.s.id] = { kind: 'past', left: where(x), right: 'Past' }; });
    var open = String(opts.openId || '');
    var shownPast = past.filter(function (x) { return opts.showPast || String(x.s.id) === open; });
    return { order: up.concat(drafts, shownPast).map(function (x) { return x.s; }), strip: strip, pastCount: past.length };
  }

  return { plan: plan, dayLabel: dayLabel };
});
