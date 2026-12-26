/**
 * One-time tutorials welcome (Dec 12, the bandleader: "a one-time banner or splash screen on the homepage the next time
 * somebody opens the app after they join the beta… a message and link to the tutorials… a dismiss button… when they
 * dismiss it have another message pop up that says to view these tutorials just go to the Help menu… after the initial
 * dismissal the message doesn't come back").
 *
 * Who sees it: every musician, new or existing, the first time Home is on screen in band mode on this phone, once
 * nothing else is open (the beta terms, profile set-up, a sheet, a dialog). It waits for Home to be settled for two
 * checks in a row so it never flashes during sign-in.
 *   A lead line, then the highlights (WELCOME-HIGHLIGHTS, Dec 26, the bandleader: "make these five or six items and
 *   that when you tap it there's a larger narrative… if we try to cram the benefits of a feature into one sentence
 *   it's not going to do it justice"; then nine, in his order). Each is a one-line title; tapping it opens its
 *   paragraph in place (one open at a time). ▶ Watch the overview and Not now stay pinned at the bottom of the card;
 *   when the rows don't all fit (a 360×640 phone, or a paragraph open) the list scrolls between the heading and the
 *   buttons. The rows are HIGHLIGHTS below, one entry each, so adding one is a one-line change. A row with `when`
 *   shows only when that feature is in this build (the Assistant: staging, or a live build that names its worker).
 *   ▶ Watch the overview   → closes and opens Help & tutorials (the overview is first in the list).
 *   Not now               → a second card: "Open the ⋮ menu at the top of Home and tap Help & tutorials." → Got it.
 * Either way it is done for good on this phone (localStorage oot_tut_welcome = '1'), and the smaller "New here?" line
 * on the Home photo is switched off too, so the same message isn't shown twice.
 * The beta administrator can see it again any time: Home ⋮ → Admin → Preview tutorials welcome (nothing is saved).
 * Stored on the phone, not the account: saving it to the account would need a database-rules change (Rich approves
 * those). Someone who uses two phones sees it once on each.
 */
(function () {
  if (window._ootWelcomeTut) return;
  var KEY = 'oot_tut_welcome';
  // TUT-RENOTIFY (Dec 12, the bandleader: "any band member that already… seen the splash screen… sees it again and is told
  // hey I redid these"): the card carries the tutorials' version. Raise VERSION (and REDONE's words) when the tutorials
  // are redone: everyone who saw an older one gets the card once more, worded as an update; new members get the welcome.
  var VERSION = 1;
  var REDONE = { brand: 'THE TUTORIALS ARE NEW', title: 'We redid the tutorials', lead: 'They’re easier to follow now. Take a look.' };
  function seenVersion() { var v = Number(get(KEY)); return isFinite(v) ? v : 0; }
  var NEWHERE_OFF = 'oot_newhere_off';
  // A note on screen (#app-toast, e.g. "Welcome to … Start with your logo and band photo." after starting a band) waits
  // too: the note sits over the top of the card, so the card opens once it has gone (a few seconds).
  var BLOCKERS = ['oot-onboard', 'oot-help', 'app-confirm', 'name-picker-overlay', 'home-menu-popup', 'app-toast'];
  var steady = 0;
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function shown(el) {
    if (!el || !el.getClientRects().length) return false;
    var cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05;
  }
  function homeOn() { var h = document.getElementById('sc-home'); return !!h && shown(h) && h.getBoundingClientRect().width > 0; }
  function blocked() {
    if (BLOCKERS.some(function (id) { return shown(document.getElementById(id)); })) return true;
    if (Array.prototype.some.call(document.querySelectorAll('.oot-sheet-ov, .modal.on, [role="dialog"]'), function (el) { return el.id !== 'oot-tutwelcome' && shown(el); })) return true;
    return false;
  }
  /** Should the card open now? */
  function due() {
    if (seenVersion() >= VERSION) return false;
    if (typeof window._ootIsBandMode !== 'function' || !window._ootIsBandMode()) return false;
    return homeOn() && !blocked();
  }
  function brandUpper() { try { return (window.OOT_BRAND && window.OOT_BRAND.upper) || ''; } catch (e) { return ''; } }
  function bandName() { try { return typeof window._ootBandName === 'function' ? window._ootBandName() : ''; } catch (e) { return ''; } }
  function done() { set(KEY, String(VERSION)); set(NEWHERE_OFF, '1'); var nh = document.getElementById('oot-newhere'); if (nh) nh.remove(); }
  function close() { var ov = document.getElementById('oot-tutwelcome'); if (ov) ov.remove(); }
  function card(html) {
    var ov = document.getElementById('oot-tutwelcome');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'oot-tutwelcome'; ov.className = 'oot-sheet-ov';
      ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Tutorials');
      document.body.appendChild(ov);
    }
    ov.innerHTML = '<div class="onb-card tw-card">' + html + '</div>';
    return ov;
  }
  // WELCOME-HIGHLIGHTS: the bandleader's list, in his order. Every sentence is checked against the code (CHECKLIST
  // WELCOME-HIGHLIGHTS); change the words there and here together. `icon` is a 24×24 stroke path, drawn in gold.
  var HIGHLIGHTS = [
    { id: 'assistant', title: 'The Assistant types for you', icon: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
      when: function () { try { return !!(window.OOT_ASSIST_UI && window.OOT_ASSIST_UI.offered()); } catch (e) { return false; } },
      text: 'Skip most of the typing. Tell the Assistant what you need the way you’d text a bandmate (“Gig at the Blue Note, Friday the 15th, load-in 6”), and it opens the right form already filled in: a gig, a gig offer, a rehearsal, a day you’re busy, songs to add and more. You check it over, and nothing reaches the band until you tap the button yourself. It’s in the Home ⋮ menu.' },
    { id: 'propose', title: 'Propose gigs and rehearsals', icon: 'M4 12.5l5 5L20 6.5',
      text: 'Send the band a gig offer or a rehearsal proposal with a choice of dates. Everyone gets a notice and automatic reminders, votes on the dates, and you can see at a glance who’s in and who hasn’t answered yet. Confirm a rehearsal and it goes straight onto everyone’s calendar; book a gig offer and the gig form opens already filled in.' },
    { id: 'calendar', title: 'Band and personal calendar', icon: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
      text: 'Your band’s gigs and rehearsals and your own personal events sit together on one calendar. Personal events are yours alone: bandmates see only that you’re busy and when, never what it is or where. Whoever books the next gig knows to plan around you, and your private life stays private.' },
    { id: 'songs', title: 'Song details fill themselves in', icon: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
      text: 'Search for a song, pick the recording you play, and the app fills in what it finds: the artist, length, BPM, a lyrics page and the YouTube link, with album art on its own. Got a whole list? Paste it in, then Find missing details fills the blanks for every song at once. Anything you typed yourself is kept; when a source disagrees, it’s offered to you, never swapped in.' },
    { id: 'setlists', title: 'One setlist on every phone', icon: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
      text: 'Build the set from your song list, with set breaks and an encore, and the running time adds itself up as you go. When it’s ready, a leader publishes it, and that version is the one the whole band sees and plays from on their own phones. Change it later and publish again, and everyone gets the new version.' },
    { id: 'stage', title: 'Stage mode for the gig', icon: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
      text: 'Play the set from a phone or tablet on the mic stand: one song per screen in big type, with its lyrics when you’ve added them. Tap Start for a visual or audio click and a count-in, and turn pages by swiping or with a page-turner pedal. Once you’ve opened tonight’s setlist, it keeps working if the signal drops.' },
    { id: 'flyer', title: 'A gig flyer in a few taps', icon: 'M5 3h14v18H5zM8 7h8M8 11h8M8 15h5',
      text: 'Pick a gig and the app draws a flyer from its date, time and venue, with your band photo and logo. Choose a design, size it for a social post, a full-screen story or a print poster, and add a QR code that takes fans to your tickets. Every line stays editable, and only public details go on it: load-in, sound check and private notes never do.' },
    { id: 'pay', title: 'Gig pay, split and tracked', icon: 'M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
      text: 'Enter what the gig paid and the app does the math: an even split, or extra shares, a sub’s flat fee and expenses someone covered out of pocket. Leaders mark who’s been paid, by cash, Venmo, Zelle or another way, and see who’s still owed. Each musician sees only their own pay and what they’re owed.' },
    { id: 'bands', title: 'All your bands in one app', icon: 'M3 8l9-5 9 5-9 5zM3 13l9 5 9-5M3 18l9 5 9-5',
      text: 'Play in more than one band? Keep them all in one app, each with its own calendar, songs, members and chat. Tap Switch on the band bar to move between them. Your personal events come with you, and you choose which bands see that you’re busy.' }
  ];
  function highlights() { return HIGHLIGHTS.filter(function (h) { return !h.when || h.when(); }); }
  function rowsHtml() {
    return '<div class="tw-rows">' + highlights().map(function (h) {
      var id = esc(h.id);
      return '<div class="tw-row" data-hl="' + id + '">' +
        '<button type="button" class="tw-hl" id="tw-hl-' + id + '" aria-expanded="false" aria-controls="tw-nar-' + id + '">' +
        '<span class="tw-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="17" height="17"><path d="' + h.icon + '"/></svg></span>' +
        '<span class="tw-ht">' + esc(h.title) + '</span><span class="tw-chev" aria-hidden="true">›</span></button>' +
        '<div class="tw-nar" id="tw-nar-' + id + '" role="region" aria-labelledby="tw-hl-' + id + '" hidden><p>' + esc(h.text) + '</p></div></div>';
    }).join('') + '</div>';
  }
  /** One open at a time: tapping a row opens it and closes any other; tapping the open one closes it. */
  function wireRows(ov) {
    var list = ov.querySelector('.tw-rows'); if (!list) return;
    var btns = Array.prototype.slice.call(list.querySelectorAll('.tw-hl'));
    function edge() { list.classList.toggle('more', list.scrollHeight - list.scrollTop - list.clientHeight > 2); }
    list.addEventListener('scroll', edge, { passive: true });
    btns.forEach(function (b) {
      b.onclick = function () {
        var opening = b.getAttribute('aria-expanded') !== 'true';
        btns.forEach(function (o) {
          var on = opening && o === b;
          o.setAttribute('aria-expanded', on ? 'true' : 'false');
          o.parentNode.classList.toggle('open', on);
          var n = document.getElementById(o.getAttribute('aria-controls')); if (n) n.hidden = !on;
        });
        if (opening) {
          // Bring the opened paragraph into the list's view (the list scrolls; the card and its buttons stay put).
          var row = b.parentNode, top = row.offsetTop - list.offsetTop, bottom = top + row.offsetHeight;
          if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = Math.min(top, bottom - list.clientHeight);
          else if (top < list.scrollTop) list.scrollTop = top;
        }
        edge();
      };
    });
    setTimeout(edge, 0);
  }
  /** opts.preview (Home ⋮ → Admin → Preview tutorials welcome): the same cards, nothing saved. */
  function open(opts) {
    var preview = !!(opts && opts.preview);
    var bn = bandName();
    var redone = (opts && opts.redone != null) ? !!opts.redone : (seenVersion() > 0 && seenVersion() < VERSION);
    var ov = card(redone
      ? '<div class="tw-art" aria-hidden="true"><span class="tw-play">▶</span></div>' +
        '<div class="onb-brand">' + esc(REDONE.brand) + '</div><h1 class="onb-title">' + esc(REDONE.title) + '</h1><p class="onb-muted tw-lead">' + esc(REDONE.lead) + '</p>' +
        '<button type="button" class="onb-primary tw-go">▶ Watch the overview</button>' +
        '<button type="button" class="onb-secondary tw-later">Not now</button>'
      : '<div class="tw-head"><div class="onb-brand">WELCOME TO ' + esc(brandUpper()) + '</div>' +
        '<h1 class="onb-title">' + (bn ? 'Welcome to ' + esc(bn) + '’s app' : 'Welcome to the band’s app') + '</h1>' +
        '<p class="onb-muted tw-lead">Gigs, rehearsals, songs and pay for the whole band, on everyone’s phone. Tap any item to read more.</p></div>' +
        rowsHtml() +
        '<div class="tw-foot"><button type="button" class="onb-primary tw-go">▶ Watch the overview</button>' +
        '<button type="button" class="onb-secondary tw-later">Not now</button></div>');
    if (!redone) { ov.querySelector('.tw-card').classList.add('tw-welcome'); wireRows(ov); }
    ov.querySelector('.tw-go').onclick = function () { if (!preview) done(); close(); try { window._ootOpenHelp(); } catch (e) {} };
    ov.querySelector('.tw-later').onclick = function () { if (!preview) done(); later(); };
  }
  function later() {
    var ov = card(
      '<div class="onb-brand">ANY TIME YOU LIKE</div>' +
      '<h1 class="onb-title">The tutorials are in Help</h1>' +
      '<p class="onb-muted tw-lead">Tap <span class="tw-dots" aria-label="the menu button">⋮</span> at the top of Home, then <b>Help &amp; tutorials</b>.</p>' +
      '<button type="button" class="onb-primary tw-ok">Got it</button>');
    ov.querySelector('.tw-ok').onclick = close;
  }
  function tick() {
    if (document.getElementById('oot-tutwelcome')) return;
    if (!due()) { steady = 0; return; }
    if (++steady < 2) return;
    open();
  }
  var css = document.createElement('style');
  css.id = 'oot-tutwelcome-css';
  css.textContent =
    '#oot-tutwelcome{align-items:center;z-index:9995;}' +
    '#oot-tutwelcome .tw-card{text-align:center;padding:24px 20px 20px;}' +
    '#oot-tutwelcome .tw-art{width:64px;height:64px;margin:0 auto 14px;border-radius:50%;background:#f5c518;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 6px rgba(245,197,24,.18);}' +
    '#oot-tutwelcome .tw-play{color:#0d2050;font-size:24px;margin-left:4px;}' +
    '#oot-tutwelcome .onb-brand{color:#f5c518;}' +
    '#oot-tutwelcome .tw-lead{font-size:15px;line-height:1.45;color:#cfe0ff;margin:0;}' +
    // The highlights card: heading on top, the buttons pinned at the bottom, and the rows between them scroll when they
    // don't all fit (a 360×640 phone, or a paragraph open). A soft fade at the list's foot says there's more.
    '#oot-tutwelcome .tw-card.tw-welcome{display:flex;flex-direction:column;padding:16px 16px 14px;max-height:calc(100vh - 24px);max-height:calc(100dvh - 24px);overflow:hidden;}' +
    '#oot-tutwelcome .tw-head{flex:0 0 auto;}' +
    '#oot-tutwelcome .tw-welcome .onb-brand{margin-bottom:5px;}' +
    '#oot-tutwelcome .tw-welcome .onb-title{font-size:20px;margin:0 0 5px;text-wrap:balance;}' +
    '#oot-tutwelcome .tw-welcome .tw-lead{font-size:14px;line-height:1.4;}' +
    '#oot-tutwelcome .tw-rows{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:5px;margin:12px -4px 0;padding:0 4px 2px;text-align:left;}' +
    '#oot-tutwelcome .tw-rows.more{-webkit-mask-image:linear-gradient(#000 calc(100% - 28px),transparent);mask-image:linear-gradient(#000 calc(100% - 28px),transparent);}' +
    '#oot-tutwelcome .tw-row{flex:0 0 auto;border-radius:12px;background:rgba(74,158,255,.08);border:1px solid rgba(74,158,255,.28);transition:border-color .15s,background .15s;}' +
    '#oot-tutwelcome .tw-row.open{border-color:rgba(245,197,24,.7);background:rgba(245,197,24,.07);}' +
    '#oot-tutwelcome .tw-hl{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:5px 10px 5px 7px;margin:0;border:0;background:transparent;color:#fff;font:600 15px/1.2 "Exo 2",sans-serif;text-align:left;cursor:pointer;border-radius:12px;-webkit-tap-highlight-color:transparent;}' +
    '#oot-tutwelcome .tw-hl:focus-visible{outline:2px solid #f5c518;outline-offset:-2px;}' +
    '#oot-tutwelcome .tw-ic{flex:0 0 30px;width:30px;height:30px;border-radius:50%;background:rgba(245,197,24,.16);display:flex;align-items:center;justify-content:center;}' +
    '#oot-tutwelcome .tw-ic svg{fill:none;stroke:#f5c518;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;}' +
    '#oot-tutwelcome .tw-ht{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '#oot-tutwelcome .tw-chev{flex:0 0 auto;color:#f5c518;font-size:22px;line-height:1;transition:transform .15s;}' +
    '#oot-tutwelcome .tw-row.open .tw-chev{transform:rotate(90deg);}' +
    '#oot-tutwelcome .tw-nar p{margin:0;padding:0 12px 12px 47px;font:500 14px/1.5 "Exo 2",sans-serif;color:#cfe0ff;}' +
    '#oot-tutwelcome .tw-foot{flex:0 0 auto;padding-top:2px;}' +
    '#oot-tutwelcome .tw-welcome .onb-primary{margin-top:12px;min-height:46px;}' +
    '#oot-tutwelcome .tw-welcome .onb-secondary{margin-top:8px;min-height:44px;}' +
    '#oot-tutwelcome .tw-dots{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;border:1px solid rgba(74,158,255,.55);font-weight:800;color:#fff;vertical-align:middle;}';
  document.head.appendChild(css);
  setInterval(function () { try { tick(); } catch (e) {} }, 800);
  window._ootWelcomeTut = { due: due, open: open, HIGHLIGHTS: HIGHLIGHTS, preview: function () { open({ preview: true }); }, KEY: KEY, VERSION: VERSION };
})();
