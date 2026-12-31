/**
 * OOT_FEATURES: the special features, the app's best features, best first. ONE list, drawn in two places: the
 * Welcome page (js/oot-welcome-tutorials.js) and Help, folded under the overview (js/oot-help.js).
 * WELCOME-PAGE (the bandleader, Dec 31: "the welcome page... i like"; "use your order"; his earlier ask: "somehow
 * incorporate this list into the tutorial under overview... grabbing the best features, no fluff... ordered in priority").
 *
 * Each feature: title, icon, the words for everyone (`text`), a bandleader's version where the example differs (`lead`),
 * and a sub's version where a sub's part differs (`sub`: it says who does the job). Everyone sees every feature and can
 * play its film, whatever their role (the bandleader, request 596: a sub may start a band one day). Every sentence is checked
 * against the code (CHECKLIST WELCOME-PAGE); change the words here and nowhere else.
 *   film    the lesson that shows it. Its play mark, length and "See how" come from the lesson itself (OOT_HELP), so
 *           a row gains them the day its lesson is filmed, and never states a length a film doesn't have.
 *   homes   lessons that are only about this feature: Help lists them here and not again under a topic, once filmed.
 *   pic     a picture of the finished screen: { dark, light, w, h, alt }, or by role ({ lead, all }); `after`: under the words.
 *   when    shown only while this build has the feature (the assistant).
 */
(function (root, factory) {
  var node = typeof module === 'object' && module.exports;
  var api = factory(root, node ? require('./oot-brand.js') : root.OOT_BRAND);
  if (node) module.exports = api; else root.OOT_FEATURES = api;
})(typeof self !== 'undefined' ? self : this, function (root, BRAND) {
  'use strict';
  var APP = BRAND.name, AI = BRAND.assistant, DIR = 'brand/features/';
  var LIST = [
    { id: 'gigmode', title: 'Gig mode, with lyrics that scroll', icon: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
      film: 'stage-mode', homes: ['stage-mode', 'lyrics-import', 'lyrics-timing', 'play-along'],
      words: 'stage mode lyrics scroll scrolling teleprompter pedal count in click practice play along',
      pic: { dark: 'gig-mode', w: 1134, h: 735, alt: 'Gig mode: the line to sing now is the brightest, and the next lines wait under it' },
      text: 'Leave the binder at home. Your phone or tablet on the mic stand shows one song at a time in large type. Add a song’s lyrics and they scroll by themselves after a count-in. Between songs, swipe or press a pedal. At home, practice with the same scrolling lyrics and the song’s YouTube recording.',
      sub: 'Your phone or tablet on the mic stand shows tonight’s songs one at a time in large type. If the band has added a song’s lyrics, they scroll by themselves after a count-in. Between songs, swipe or press a pedal.' },
    { id: 'riffley', title: AI + ' fills in the form', icon: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
      film: 'assistant', homes: ['assistant'], words: 'assistant ai auto fill voice dictate speak type',
      when: function () { try { return !!(root.OOT_ASSIST_UI && root.OOT_ASSIST_UI.offered()); } catch (e) { return false; } },
      pic: { after: true,
        lead: { dark: 'offer-dark', light: 'offer-light', w: 972, h: 633, alt: 'The gig offer form, filled in from that sentence: the venue and the date' },
        all: { dark: 'busy-dark', light: 'busy-light', w: 972, h: 648, alt: 'The form for dates you can’t make, filled in from that sentence: both dates and the note' } },
      text: 'Tell ' + AI + ', your AI assistant, what you need, out loud or typed: “I can’t make February 12 to 15, family trip.” The right form opens with those details in it, for dates you can’t make, songs, rehearsals and gig offers. You check it, and nothing reaches the band until you send it.',
      sub: 'A bandmate tells ' + AI + ', the AI assistant, “I can’t make February 12 to 15, family trip.” The right form opens with those details in it. Band members use it for songs, rehearsals and gig offers; a leader books gigs with it. As a sub, ask it “What time is load-in?” or “What’s the setlist?”',
      lead: 'Tell ' + AI + ', your AI assistant, what you need, out loud or typed: “Pier Street Hall offered us Friday the 15th, load-in 6.” The right form opens with those details in it, for gigs, offers, rehearsals and songs. You check it, and nothing reaches the band until you send it.' },
    { id: 'whosin', title: 'See who’s in before you book', icon: 'M4 12.5l5 5L20 6.5', film: 'gig-offer',
      text: 'Stop chasing a group text. Send a gig offer or a few rehearsal dates, and everyone answers on their own phone. You see who’s in, who’s out and who hasn’t answered, and reminders go out by themselves. Then a leader books the gig, with the form already filled in.',
      sub: 'No more chasing a group text. A band member sends a gig offer or a few rehearsal dates, and the band answers on their own phones. They see who’s in, who’s out and who hasn’t answered, and a leader books the gig. Subs aren’t asked to vote: a leader brings you in for the gig.' },
    { id: 'seen', title: 'Gig changes, and who’s seen them', icon: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', film: 'change-gig',
      text: 'Load-in moved? A leader changes it once and picks who needs to know. They get a notice of exactly what changed and tap Got it. The leader sees who has read it, who has confirmed and who still needs a call.',
      sub: 'Load-in moved? When the leader sends you the change, the notice says exactly what’s different. Tap Got it, and the leader knows you have it.' },
    { id: 'songs', title: 'Song details fill themselves in', icon: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', film: 'import-songs',
      text: 'Pick the recording you play, and ' + APP + ' fills in what it finds: artist, length, BPM, album art and a lyrics link. Or paste in your whole list, then tap Find missing details. Anything you typed yourself is kept.',
      sub: 'A band member picks the recording the band plays, and ' + APP + ' fills in what it finds: artist, length, BPM, album art and a lyrics link. Or they paste in the whole list and tap Find missing details. Band members do this, not subs.' },
    { id: 'setlist', title: 'One setlist on every phone', icon: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', film: 'publish-setlist',
      text: 'A leader builds the night from the band’s songs, with set breaks and an encore, and the running time adds itself up. Publish it, and the whole band has it. Change a song and publish again, and everyone has the new version.',
      sub: 'The setlist a leader publishes is on your phone, with the set breaks and the encore. If a song changes and it’s published again, you have the new version too.' },
    { id: 'pay', title: 'Gig pay, split and tracked', icon: 'M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6', film: 'pay',
      text: 'A leader enters what the gig paid, and ' + APP + ' splits it: evenly, with extra shares, a sub’s flat fee or expenses paid back. Leaders mark who’s been paid and how. Musicians see their own pay, and a band can choose to share it all.',
      sub: 'A leader enters what the gig paid, and ' + APP + ' splits it: evenly, with extra shares, a sub’s flat fee or expenses paid back. Leaders mark who’s been paid and how. As a sub, you see your own pay, not the band’s.' },
    { id: 'bands', title: 'All your bands on one calendar', icon: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
      words: 'busy clash conflict overlap double booked second band multiple bands',
      text: 'See every band’s gigs and rehearsals beside your own plans, and only you see it all. If the times cross, ' + APP + ' warns you before you say yes. If you choose, each band sees when you’re busy, never what or where.',
      sub: 'Play in more than one band on ' + APP + '? See all their dates beside your own plans, on one calendar. Only you see it all.' },
    { id: 'flyer', title: 'A gig flyer in a few taps', icon: 'M5 3h14v18H5zM8 7h8M8 11h8M8 15h5', film: 'flyer', homes: ['flyer'], words: 'poster promo social instagram facebook qr',
      text: 'A leader picks a gig, and the flyer already has its date, time and venue, with the band’s photo and logo. Change any line, add a QR code for tickets, and size it for a post, a story or print.' }
  ];
  var TITLE = APP + ' Special Features';
  function leads(role) { return role === 'owner' || role === 'admin'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /** The lesson `id` if it can be played now (filmed, and in this build), or null: the same for every role. */
  function filmed(id, H) {
    H = H || root.OOT_HELP; if (!id || !H) return null;
    var l = H.byId(H.TUTORIALS, id);
    return l && l.file && H.lessonShown(l, {}) ? l : null;
  }
  /** What this person sees, best first: [{ id, title, icon, text, lesson, pic, words, homes }]. */
  function forRole(role, H) {
    return LIST.filter(function (f) { return !f.when || f.when(); }).map(function (f) {
      var pic = f.pic && (f.pic.all ? (leads(role) ? f.pic.lead : f.pic.all) : f.pic);
      return { id: f.id, title: f.title, icon: f.icon, text: role === 'guest' ? f.sub || f.text : (leads(role) && f.lead) || f.text,
        lesson: filmed(f.film, H), film: f.film || '', homes: f.homes || [], words: f.words || '', pic: pic || null, after: !!(f.pic && f.pic.after) };
    });
  }
  /** Lessons Help lists only inside their feature: { lessonId: featureId }. */
  function homed(role, H) {
    var out = {};
    forRole(role, H).forEach(function (f) { f.homes.forEach(function (id) { if (filmed(id, H)) out[id] = f.id; }); });
    return out;
  }
  var PLAY = '<svg viewBox="0 0 9 10" aria-hidden="true" focusable="false"><path d="M0 0L9 5L0 10z"/></svg>';
  function picHtml(p) {
    var one = function (n, cls) { return '<img class="ft-pic' + cls + '" src="' + DIR + n + '.webp" width="' + p.w + '" height="' + p.h + '" loading="lazy" alt="' + esc(p.alt) + '">'; };
    return p.light ? one(p.dark, ' ft-dk') + one(p.light, ' ft-lt') : one(p.dark, '');
  }
  /** The rows. `at` names the place (its ids start with it): 'wg' the Welcome page, 'hf' Help. */
  function html(role, at, H) {
    H = H || root.OOT_HELP;
    return '<div class="ft">' + forRole(role, H).map(function (f) {
      var b = at + '-' + f.id, l = f.lesson;
      // The feature's own film, then any other lesson that lives only here.
      var more = f.homes.filter(function (id) { return id !== f.film; }).map(function (id) { return filmed(id, H); }).filter(Boolean);
      var see = (l ? [l] : []).concat(more).map(function (x) {
        return '<button type="button" class="ft-see" data-l="' + esc(x.id) + '" aria-label="' + esc('Watch ' + x.title + ', ' + x.len) + '">' + PLAY + '<span>' + esc(x === l ? 'See how' : x.title) + ' · ' + esc(x.len) + '</span></button>';
      }).join('');
      var p = '<p>' + esc(f.text).replace(/load-in/gi, '<span class="ft-nb">$&</span>') + '</p>';   // never "load-" at a line's end
      var body = !f.pic ? p + see : f.after ? '<div class="ft-side aft">' + p + picHtml(f.pic) + see + '</div>' : '<div class="ft-side">' + picHtml(f.pic) + '<div>' + p + see + '</div></div>';
      return '<div class="ft-row" data-f="' + esc(f.id) + '"><button type="button" class="ft-b" id="' + b + '" aria-expanded="false" aria-controls="' + b + '-n">' +
        '<span class="ft-i" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="' + f.icon + '"/></svg></span><span class="ft-t">' + esc(f.title) + '</span>' +
        (see ? '<span class="ft-p" role="img" aria-label="has a film">' + PLAY + '</span>' : '') + '<span class="ft-c" aria-hidden="true">›</span></button>' +
        '<div class="ft-n" id="' + b + '-n" role="region" aria-labelledby="' + b + '" hidden>' + body + '</div></div>';
    }).join('') + '</div>';
  }
  /**
   * One row open at a time: a tap opens it in place and closes the last one; a tap on the open one closes it. A row that
   * wouldn't fit goes to the top of what scrolls. o: { scroller(): { el, head } (head: px a sticky heading covers),
   * onOpen(id), play(lessonId, button) }.
   */
  function wire(box, o) {
    var btns = Array.prototype.slice.call(box.querySelectorAll('.ft-b'));
    btns.forEach(function (b) {
      b.onclick = function () {
        var open = b.getAttribute('aria-expanded') !== 'true';
        btns.forEach(function (x) {
          var on = open && x === b;
          x.setAttribute('aria-expanded', String(on)); x.parentNode.classList.toggle('open', on); x.nextSibling.hidden = !on;
        });
        if (open) {
          var s = o.scroller(), v = s.el.getBoundingClientRect(), r = b.parentNode.getBoundingClientRect(), top = v.top + (s.head || 0);
          if (r.top < top || r.bottom > v.bottom - 10) s.el.scrollTop += r.top - top - 6;
          if (o.onOpen) o.onOpen(b.parentNode.getAttribute('data-f'));
        }
        if (o.changed) o.changed();
      };
    });
    box.querySelectorAll('.ft-see').forEach(function (b) { b.onclick = function () { o.play(b.getAttribute('data-l'), b); }; });
  }
  var CSS = [
    '.ft,.ft *{box-sizing:border-box;}',
    '.ft{display:flex;flex-direction:column;gap:7px;text-align:left;}',
    '.ft-row{flex:0 0 auto;border-radius:13px;background:var(--sh-card);box-shadow:inset 0 0 0 1px rgba(160,200,255,.28);}',
    'body.light .ft-row{box-shadow:inset 0 0 0 1px var(--sh-card-edge),0 1px 3px rgba(20,33,61,.07);}',
    '.ft-row.ft-row.open{box-shadow:inset 0 0 0 2px #f5c518;}',
    'button.ft-b{display:flex;align-items:center;gap:11px;width:100%;min-height:55px;margin:0;padding:6px 11px 6px 10px;border:0;border-radius:13px;background:transparent;color:var(--sh-value);font:700 16.5px/1.2 "Exo 2",sans-serif;text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent;}',
    '.ft-b:focus-visible{outline:2px solid #f5c518;outline-offset:-3px;} body.light .ft-b:focus-visible{outline-color:#12346e;}',
    '.ft-i{flex:0 0 35px;height:35px;border-radius:50%;background:#f5c518;display:flex;align-items:center;justify-content:center;}',
    '.ft-i svg{width:20px;height:20px;fill:none;stroke:#0b1a36;stroke-width:2.1;stroke-linecap:round;stroke-linejoin:round;}',
    '.ft-t{flex:1;min-width:0;text-wrap:balance;}',
    '.ft-p{flex:0 0 22px;height:22px;border-radius:50%;border:1.6px solid #ffd84a;display:flex;align-items:center;justify-content:center;} .ft-p svg{width:9px;height:10px;margin-left:1.5px;fill:#ffd84a;}',
    'body.light .ft-p{border-color:#12346e;} body.light .ft-p svg{fill:#12346e;}',
    '.ft-c{flex:0 0 12px;text-align:center;font-size:24px;line-height:1;color:#ffd84a;} body.light .ft-c{color:#12346e;} .ft-row.open .ft-c{transform:rotate(90deg);}',
    '.ft-n{padding:0 14px 14px;} .ft-n[hidden]{display:none;} .ft-n p{margin:0;font:500 16px/1.45 "Exo 2",sans-serif;color:var(--sh-value);text-wrap:pretty;}',
    '.ft-pic{display:block;width:100%;height:auto;border-radius:10px;margin:2px 0 11px;box-shadow:0 0 0 1px rgba(160,200,255,.4);} body.light .ft-pic{box-shadow:0 0 0 1px #c3d4ec;}',
    'body:not(.light) .ft-lt,body.light .ft-dk{display:none;}',
    '.ft-side.aft .ft-pic{margin:11px 0 0;}',
    'button.ft-see{display:flex;width:fit-content;max-width:100%;align-items:center;gap:9px;min-height:46px;margin:11px 0 0;padding:6px 16px;border-radius:12px;border:1.5px solid #ffd84a;background:transparent;color:#ffd84a;font:700 16px/1.2 "Exo 2",sans-serif;text-align:left;cursor:pointer;}',
    '.ft-see svg{flex:none;width:11px;height:12px;fill:currentColor;} body.light button.ft-see{color:#12346e;border-color:#12346e;}',
    '.ft-nb{white-space:nowrap;}',
    // A phone held sideways: the picture beside the words, not filling the screen under them.
    '@media (max-height:480px) and (orientation:landscape){.ft-side{display:grid;grid-template-columns:280px minmax(0,1fr);gap:0 16px;align-items:start;}.ft-side .ft-pic{margin:2px 0 0;}.ft-side.aft{grid-template-columns:minmax(0,1fr) 280px;grid-template-rows:auto 1fr;}.ft-side.aft .ft-pic{grid-column:2;grid-row:1/3;margin:2px 0 0;}}',
    '@media (max-width:379px){button.ft-b{font-size:15.5px;gap:9px;}}'
  ].join('\n');
  function css(doc) {
    if (!doc || doc.getElementById('oot-features-css')) return;
    var s = doc.createElement('style'); s.id = 'oot-features-css'; s.textContent = CSS; doc.head.appendChild(s);
  }
  return { TITLE: TITLE, LIST: LIST, forRole: forRole, homed: homed, filmed: filmed, html: html, wire: wire, css: css, CSS: CSS };
});
