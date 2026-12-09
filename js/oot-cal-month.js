/**
 * The Calendar's Month view look, "1 · Gold Leaf" (Rich picked it, Dec 9; docs/audit/2026-11-29-app-audit/
 * calendar-looks-2/). One place for the month heading, the weekday row and the day grid: it replaced about 150 stacked
 * rules in index.html (r75 … r340 and the Dec 4 readability fixes) that fought each other with !important.
 *
 * Today's layout is kept: the same electric-blue panel, navy day tiles and weekday chips, the fixed six-week height
 * (r308: rCal() always writes 42 slots; the panel's height comes from --oot-cal-grid-wrap-h, set by the calendar stack
 * lock in index.html). What it adds:
 *   - the month name in raised gold lettering on a deep-blue band (a gold gradient, a bevel and a soft cast shadow),
 *     one size in every month (30 px; "SEPTEMBER 2026" fits at 360 px);
 *   - day numbers with an order: past days dimmed, weekends a cooler blue, gig days gold, rehearsal days blue,
 *     unavailable days red; a short coloured bar under gig and rehearsal days; today a gold disc in a gold ring;
 *   - light tiles in light mode with the app's light event colours (js/oot-event-types.js), which fixes
 *     CAL-LIGHT-MARKS (the rehearsal mark measured 2.74:1 and the unavailable red date 3.99:1 on the old dark tiles).
 * Gold is used for three things only: the month name, gig days and today. Nothing animates (the month-change flip,
 * .mlbl.flip, stays in index.html).
 *
 * rCal() asks dayClasses() for each date's classes (has-gig, has-rehearsal, past, wkend), next to the td and
 * has-blackout classes it already wrote. Pure, so the unit tests read it directly (test/cal-month.unit.test.mjs).
 */
(function (root) {
  'use strict';

  /**
   * The look classes for one date. o: { year, month (0-11), day, col (0 = Sunday … 6 = Saturday), today (Date),
   * types (the event types on that date: 'gig', 'rehearsal', 'blackout', …) }. Past means an earlier day of the
   * current month only (Rich, Dec 9, CAL-PAST-MONTHS): earlier months show at full brightness, because bandmates look
   * back at past gigs there.
   */
  function dayClasses(o) {
    var out = [];
    var types = o.types || [];
    if (types.indexOf('gig') >= 0) out.push('has-gig');
    if (types.indexOf('rehearsal') >= 0) out.push('has-rehearsal');
    var t = o.today;
    if (t && o.year === t.getFullYear() && o.month === t.getMonth() && o.day < t.getDate()) out.push('past');
    if (o.col === 0 || o.col === 6) out.push('wkend');
    return out;
  }

  // Three IDs on every selector: the few layout rules left in index.html can't outrank them, and nothing here needs
  // !important except where an inline style or an old !important rule sets the same property.
  var H = '#sc-cal #calendar-hero-date-row #calendar-hero-date-nav';
  var G = '#sc-cal #cgrid-wrap #cgrid';
  var L = 'body.light ';
  var CSS = [
    /* ---------- Month heading: one row, 52 px, joined to the top of the panel ---------- */
    '#sc-cal #calendar-hero-date-row#calendar-hero-date-row{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0;margin:0 !important;padding:0 !important;min-height:52px;overflow:hidden;' +
      'border-radius:14px 14px 0 0;border:1px solid rgba(74,158,255,.55);border-bottom:0;' +
      'background:radial-gradient(ellipse 60% 140% at 50% 0%,rgba(90,150,255,.35),rgba(90,150,255,0) 70%),linear-gradient(180deg,#0f3a8f 0%,#0a2766 100%) !important;' +
      'box-shadow:inset 0 -1px 0 rgba(245,197,24,.55),inset 0 1px 0 rgba(160,200,255,.35),0 0 24px rgba(74,158,255,.18) !important}',
    H + '{position:relative;z-index:1;flex:1 1 100%;width:100%;min-width:0;min-height:52px;margin:0;padding:0 10px;display:flex;align-items:center;justify-content:center;background:transparent;border:0;box-shadow:none;border-radius:0}',
    H + ' .calendar-hero-month-stack{flex:0 1 auto;width:100%;min-width:0;display:flex;align-items:center;justify-content:center;gap:0;padding:0;transform:none !important}',
    H + ' #mlbl{display:block;position:relative;width:100%;max-width:100%;min-width:0;text-align:center;white-space:nowrap;overflow:visible;' +
      'font-family:"Russo One",sans-serif;font-weight:400;font-size:30px !important;letter-spacing:2px;line-height:1.15;' +
      'background:linear-gradient(180deg,#fff7d6 0%,#ffe680 34%,#f5c518 52%,#e8b10d 74%,#ffd95a 100%);-webkit-background-clip:text;background-clip:text;' +
      'color:transparent !important;-webkit-text-fill-color:transparent !important;-webkit-text-stroke:0;text-shadow:none;' +
      // the bevel: a light lip above, two steps of dark gold below, then a soft shadow on the band
      'filter:drop-shadow(0 -0.6px 0 rgba(255,250,225,.7)) drop-shadow(0 1px 0 #9a6a00) drop-shadow(0 1px 0 #5c3f00) drop-shadow(0 4px 5px rgba(0,8,30,.55))}',
    H + ' #mlbl:before,' + H + ' #mlbl:after{content:none;display:none}',

    /* ---------- The panel: the same electric blue, a navy band behind the weekday row ---------- */
    '#sc-cal #cgrid-wrap.cgrid-wrap{position:relative;overflow:hidden;margin:0 !important;border-radius:0 0 14px 14px;' +
      'height:var(--oot-cal-grid-wrap-h,calc(58vh + 8px));max-height:var(--oot-cal-grid-wrap-h,calc(58vh + 8px));min-height:328px}',
    '@media (max-width:420px){#sc-cal #cgrid-wrap.cgrid-wrap{min-height:308px}}',
    G + '{position:relative;display:grid;grid-template-columns:repeat(7,1fr);grid-template-rows:minmax(58px,auto) repeat(6,minmax(0,1fr));align-content:stretch;gap:4px;' +
      'height:100%;min-height:0;box-sizing:border-box;padding:0 6px 10px;will-change:transform;' +
      'border:1px solid rgba(74,158,255,.26);border-top:0;border-radius:0 0 14px 14px;box-shadow:0 0 24px rgba(0,0,0,.30),0 0 16px rgba(27,90,210,.18),inset 0 1px 0 rgba(255,255,255,.05);' +
      'background:linear-gradient(to bottom,rgba(14,42,104,.95) 0,rgba(12,34,88,.96) 52px,rgba(12,34,88,0) 52px),' +
      'radial-gradient(circle at 45% 28%,rgba(0,150,255,.72) 0%,rgba(0,92,220,.88) 42%,rgba(6,45,125,.96) 72%,rgba(7,18,45,.98) 100%),' +
      'linear-gradient(180deg,#006cff 0%,#0054d6 46%,#06388f 100%)}',

    /* ---------- Weekday chips: the same chips, quieter ---------- */
    G + ' .dhdr{display:flex;align-items:center;justify-content:center;align-self:center;box-sizing:border-box;height:34px;min-height:34px;padding:0;margin:0;transform:translateY(-3px);' +
      'border:1px solid rgba(120,170,255,.45);border-radius:8px;background:linear-gradient(180deg,#123a86,#0b2560);box-shadow:inset 0 1px 0 rgba(170,205,255,.25);' +
      'font-family:"Russo One",sans-serif;font-size:11px;font-weight:700;letter-spacing:.7px;line-height:1;text-align:center;text-shadow:none;color:#e9f0ff;-webkit-text-fill-color:#e9f0ff}',
    G + ' .dhdr:nth-child(1),' + G + ' .dhdr:nth-child(7){color:#b8d4ff;-webkit-text-fill-color:#b8d4ff}',

    /* ---------- Day tiles (and r308's invisible trailing slots) ---------- */
    G + ' .cal-pad{min-height:0;height:100%;visibility:hidden;pointer-events:none}',
    G + ' .dc{display:flex;flex-direction:column;align-items:center;box-sizing:border-box;min-height:0;height:100%;padding:3px 2px;border-radius:6px;overflow:hidden;' +
      'touch-action:manipulation;cursor:pointer;transition:transform .15s,border-color .15s;' +
      'background:linear-gradient(180deg,#0b1a3a 0%,#050d20 100%);border:1px solid rgba(90,140,230,.22);box-shadow:inset 0 1px 0 rgba(150,190,255,.10)}',
    G + ' .dc:hover{transform:scale(1.05);border-color:rgba(245,197,24,.45)}',
    G + ' .dc .dn{font-family:"Exo 2",sans-serif;font-weight:700;font-size:18px;line-height:1.2;letter-spacing:.3px;color:#eef3ff;-webkit-text-fill-color:#eef3ff;text-shadow:none}',
    G + ' .dc.wkend{background:linear-gradient(180deg,#0e2350 0%,#071430 100%)}',
    G + ' .dc.wkend .dn{color:#bcd6ff;-webkit-text-fill-color:#bcd6ff}',
    G + ' .dc.past{background:#071127}',
    G + ' .dc.past .dn{color:#8796b6;-webkit-text-fill-color:#8796b6;font-weight:600}',
    // gig: a gold number, a gold bar under the tile and a faint gold wash
    G + ' .dc.has-gig{background:linear-gradient(180deg,rgba(245,197,24,.16) 0%,rgba(245,197,24,.03) 60%),#071433;border-color:rgba(245,197,24,.55);box-shadow:inset 0 -3px 0 #f5c518}',
    G + ' .dc.has-gig .dn{color:#ffd84a;-webkit-text-fill-color:#ffd84a}',
    // rehearsal: a blue number and a blue bar
    G + ' .dc.has-rehearsal:not(.has-gig){border-color:rgba(74,158,255,.5);box-shadow:inset 0 -3px 0 #4a9eff}',
    G + ' .dc.has-rehearsal:not(.has-gig) .dn{color:#a9d0ff;-webkit-text-fill-color:#a9d0ff}',
    // unavailable: a red number and a red hairline
    G + ' .dc.has-blackout{border-color:rgba(255,120,135,.55)}',
    G + ' .dc.has-blackout .dn{color:#ffb0b8;-webkit-text-fill-color:#ffb0b8}',
    G + ' .cal-marker{filter:none}',
    G + ' .cal-marker svg.oot-evt-blackout{width:11px;height:11px}',
    // today: a gold disc in a gold ring (a gig or rehearsal today keeps its bar)
    G + ' .dc.td{border:2px solid #f5c518;background:linear-gradient(180deg,#13306c,#0a1c44);animation:none;box-shadow:0 0 0 2px rgba(245,197,24,.18),0 0 14px rgba(245,197,24,.35)}',
    G + ' .dc.td.has-gig{box-shadow:inset 0 -3px 0 #f5c518,0 0 0 2px rgba(245,197,24,.18),0 0 14px rgba(245,197,24,.35)}',
    G + ' .dc.td.has-rehearsal:not(.has-gig){box-shadow:inset 0 -3px 0 #4a9eff,0 0 0 2px rgba(245,197,24,.18),0 0 14px rgba(245,197,24,.35)}',
    G + ' .dc.td .dn{width:28px;height:28px;flex:0 0 28px;border-radius:50%;margin:0 auto;padding:0;display:flex;align-items:center;justify-content:center;font-size:16px;line-height:1;' +
      'background:linear-gradient(180deg,#ffe680,#f5c518 55%,#d9a40a);box-shadow:0 1px 0 #7a5200;color:#0a1a3f;-webkit-text-fill-color:#0a1a3f}',
    // the day whose details are open
    G + ' .dc.sel{border:2px solid #4a9eff;box-shadow:0 0 0 2px rgba(74,158,255,.25),0 0 14px rgba(74,158,255,.45)}',
    G + ' .dc.td.sel{border-color:#f5c518}',

    /* ================= Light mode: light tiles, the app's light event colours ================= */
    L + '#sc-cal #calendar-hero-date-row#calendar-hero-date-row{border-color:#d4a017;background:radial-gradient(ellipse 60% 140% at 50% 0%,#ffffff,rgba(255,255,255,0) 70%),linear-gradient(180deg,#eaf1ff,#dbe6fb) !important;box-shadow:inset 0 -1px 0 rgba(176,125,0,.6) !important}',
    L + H + ' #mlbl{background:linear-gradient(180deg,#946a00 0%,#7d5800 40%,#5a3f00 56%,#846000 78%,#4d3500 100%);-webkit-background-clip:text;background-clip:text;' +
      'filter:drop-shadow(0 -0.6px 0 rgba(255,236,170,.9)) drop-shadow(0 1px 0 #ffffff) drop-shadow(0 3px 4px rgba(40,60,110,.25))}',
    L + G + '{background:linear-gradient(180deg,#d6e4fb,#c4d6f5);border-color:#c8d4e8}',
    L + G + ' .dhdr{background:linear-gradient(180deg,#ffffff,#eaf1ff);border-color:rgba(26,86,176,.35);box-shadow:inset 0 1px 0 rgba(255,255,255,.65);color:#14336e;-webkit-text-fill-color:#14336e}',
    L + G + ' .dhdr:nth-child(1),' + L + G + ' .dhdr:nth-child(7){color:#1a56b0;-webkit-text-fill-color:#1a56b0}',
    L + G + ' .dc{background:#ffffff;border-color:rgba(26,86,176,.22);box-shadow:0 1px 2px rgba(20,40,90,.12)}',
    L + G + ' .dc .dn{color:#0f1f45;-webkit-text-fill-color:#0f1f45}',
    L + G + ' .dc.wkend{background:#eef4ff}',
    L + G + ' .dc.wkend .dn{color:#1a3f86;-webkit-text-fill-color:#1a3f86}',
    L + G + ' .dc.past{background:#f1f4fa}',
    L + G + ' .dc.past .dn{color:#46516a;-webkit-text-fill-color:#46516a}',
    L + G + ' .dc.has-gig{background:linear-gradient(180deg,#fff3c4,#fffaf0);border-color:rgba(176,125,0,.6);box-shadow:inset 0 -3px 0 #c99700}',
    L + G + ' .dc.has-gig .dn{color:#6b4c00;-webkit-text-fill-color:#6b4c00}',
    L + G + ' .dc.has-rehearsal:not(.has-gig){border-color:rgba(26,86,176,.5);box-shadow:inset 0 -3px 0 #1a56b0}',
    L + G + ' .dc.has-rehearsal:not(.has-gig) .dn{color:#14468f;-webkit-text-fill-color:#14468f}',
    L + G + ' .dc.has-blackout{border-color:rgba(200,16,46,.5)}',
    L + G + ' .dc.has-blackout .dn{color:#a00d25;-webkit-text-fill-color:#a00d25}',
    L + G + ' .dc.td{background:#fffbea;border-color:#c99700;box-shadow:0 0 0 2px rgba(201,151,0,.2)}',
    L + G + ' .dc.td.has-gig{box-shadow:inset 0 -3px 0 #c99700,0 0 0 2px rgba(201,151,0,.2)}',
    L + G + ' .dc.td.has-rehearsal:not(.has-gig){box-shadow:inset 0 -3px 0 #1a56b0,0 0 0 2px rgba(201,151,0,.2)}',
    L + G + ' .dc.td .dn{color:#0a1a3f;-webkit-text-fill-color:#0a1a3f;box-shadow:0 1px 0 #8a6200}',
    L + G + ' .dc.sel{border-color:#1a56b0;box-shadow:0 0 0 2px rgba(26,86,176,.25)}',
    L + G + ' .dc.td.sel{border-color:#c99700}',
    // The marks carry an inline dark-mode colour (EC in rCal()); on light tiles they take the app's light colours.
    L + G + ' .cal-marker:has(.oot-evt-gig),' + L + G + ' .cal-marker svg.oot-evt-gig{color:#8a6200 !important}',
    L + G + ' .cal-marker:has(.oot-evt-rehearsal),' + L + G + ' .cal-marker svg.oot-evt-rehearsal{color:#1a56b0 !important}',
    L + G + ' .cal-marker:has(.oot-evt-blackout),' + L + G + ' .cal-marker svg.oot-evt-blackout{color:#c8102e !important}',
    L + G + ' .cal-pip-personal svg{color:#6a4fd6 !important}'
  ].join('\n');

  function install(doc) {
    doc = doc || (typeof document !== 'undefined' ? document : null);
    if (!doc || doc.getElementById('oot-cal-month-css')) return;
    var st = doc.createElement('style'); st.id = 'oot-cal-month-css'; st.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(st);
  }

  var api = { dayClasses: dayClasses, CSS: CSS, install: install };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) {
    root.OOT_CAL_MONTH = api;
    if (root.document) install(root.document);
  }
})(typeof window !== 'undefined' ? window : null);
