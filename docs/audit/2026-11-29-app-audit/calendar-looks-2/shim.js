// Mockup shim (injected with page.addScriptTag; nothing here is in the app). It writes onto the Month view what a
// real rCal() would write in a line or two each, so the concept CSS needs no :has() and no guessing:
//   classes on each day   has-gig, has-rehearsal (rCal() already computes eventTypes), past (before today),
//                         wkend (Sat/Sun), wk-now (in today's week row)
//   <span class="mock-ini">PS</span>   the first gig's venue initials (gigDetails[id].venue), inside a gig day
//   <span class="mock-wd">Tue</span>   the weekday, inside each day
//   <span class="mock-yr">2026</span>  the year, split from the month name in #mlbl
//   <span class="mock-sum">            "2 gigs · 2 rehearsals" for the month, after the month name
// All four spans are hidden unless a concept shows them. It re-runs when the grid or the month label re-renders.
(function () {
  var st = document.createElement('style');
  st.textContent = '.mock-ini,.mock-wd,.mock-sum{display:none}';
  document.head.appendChild(st);
  function initials(s) {
    s = String(s || '').replace(/\(.*?\)/g, '').replace(/^the\s+/i, '').trim();
    var w = s.split(/\s+/).filter(function (x) { return /^[A-Za-z0-9]/.test(x); });
    return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || '').slice(0, 2)).toUpperCase();
  }
  var busy = false;
  function mark() {
    if (busy) return; busy = true;
    try {
      var g = document.getElementById('cgrid'); if (!g) return;
      var y = window.CY, m = window.CM, now = new Date();
      var cur = y === now.getFullYear() && m === now.getMonth();
      var slots = [].slice.call(g.children).filter(function (e) { return !e.classList.contains('dhdr'); });
      var todayRow = -1, gigs = 0, reh = 0;
      slots.forEach(function (el, i) { if (el.classList.contains('td')) todayRow = Math.floor(i / 7); });
      slots.forEach(function (el, i) {
        if (!el.classList.contains('dc')) return;
        var dn = el.querySelector('.dn'); var d = dn ? parseInt(dn.textContent, 10) : 0;
        var ds = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
        var evs = (window.events || []).filter(function (e) { return e.date === ds; });
        var gig = evs.filter(function (e) { return e.type === 'gig'; })[0];
        var r = evs.some(function (e) { return e.type === 'rehearsal'; });
        if (gig) gigs++; if (r) reh++;
        el.classList.toggle('has-gig', !!gig);
        el.classList.toggle('has-rehearsal', r);
        el.classList.toggle('past', cur && d < now.getDate());
        el.classList.toggle('wkend', i % 7 === 0 || i % 7 === 6);
        el.classList.toggle('wk-now', todayRow >= 0 && Math.floor(i / 7) === todayRow);
        if (!el.querySelector('.mock-wd')) { var w = document.createElement('span'); w.className = 'mock-wd'; w.textContent = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i % 7]; el.insertBefore(w, el.firstChild); }
        var ini = el.querySelector('.mock-ini');
        if (gig) { if (!ini) { ini = document.createElement('span'); ini.className = 'mock-ini'; el.appendChild(ini); } var det = (window.gigDetails || {})[String(gig.id)] || {}; ini.textContent = initials(det.venue || gig.title); }
        else if (ini) ini.remove();
      });
      var lbl = document.getElementById('mlbl');
      if (lbl && !lbl.querySelector('.mock-yr')) {
        var t = lbl.textContent.trim(), k = t.lastIndexOf(' ');
        if (k > 0) lbl.innerHTML = t.slice(0, k) + ' <span class="mock-yr">' + t.slice(k + 1) + '</span>';
      }
      var nav = document.getElementById('calendar-hero-date-nav');
      if (nav) {
        var s = nav.querySelector('.mock-sum');
        if (!s) { s = document.createElement('span'); s.className = 'mock-sum'; nav.querySelector('.calendar-hero-month-stack').appendChild(s); }
        s.textContent = gigs + (gigs === 1 ? ' gig' : ' gigs') + ' · ' + reh + (reh === 1 ? ' rehearsal' : ' rehearsals');
      }
      g.classList.add('shimmed');
    } finally { busy = false; }
  }
  mark();
  var g = document.getElementById('cgrid');
  if (g) new MutationObserver(function (l) { if (l.some(function (r) { return r.target === g; })) mark(); }).observe(g, { childList: true });
  var lb = document.getElementById('mlbl');
  if (lb) new MutationObserver(function () { if (!lb.querySelector('.mock-yr')) mark(); }).observe(lb, { childList: true, characterData: true, subtree: true });
})();
