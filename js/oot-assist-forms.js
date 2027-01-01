/**
 * RIFFLEY-EVERYWHERE (Dec 30, the bandleader: "all event set up pages should have [the] option … when someone opens up
 * those screens to add an event, they should be directed to do it via" the assistant, by one link that goes to its page).
 *
 *   offer()   the form now on screen that the assistant can fill, or null:
 *             { host, before, action, name, el }            a form (put the link in host, before `before`)
 *             { host, before, action: '', chooser: true, actions, date }   "What kind of event?"
 *   place()   puts the link first under the title of every such form (js/oot-assist-ui.js calls it as the page changes)
 *   land()    brings the words back: into the SAME open form. What the person typed stays unless their words give that
 *             field a new value; a picked day stays unless they name another. Nothing is saved, sent or posted: that is
 *             the form's own button, as always.
 *   openNew() the forms that had no action before, opened from Home and filled.
 *
 * New forms only: an edit form gets no link. Who gets one is who may use the form today (js/oot-assist-schema.js); a
 * sub or guest gets none. No link where the words couldn't fill the form.
 */
(function (root) {
  'use strict';

  // ── Pure (workspace-proof/test/assist-forms.unit.test.mjs) ──
  function str(v) { return v == null ? '' : String(v); }
  function words(s) { return str(s).toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9]+/).filter(Boolean); }
  // A line that is added to, not replaced.
  var ADDS = { notes: '\n', note: '. ', text: '\n', songs: '\n', message: '. ' };
  // Text that must be in the person's own words to replace what they typed.
  var SPOKEN = ['title', 'venue', 'street', 'city', 'location', 'focus', 'name', 'org', 'artist', 'version', 'label', 'what', 'contact', 'dayContact', 'catch'];
  /**
   * What an open form's field becomes. cur: what it holds; val: what was read; raw: the person's words; derived: the
   * value is ours (a gig named after its venue), so it only fills an empty field.
   */
  function keepValue(key, cur, val, raw, derived) {
    cur = str(cur).trim(); val = str(val).trim();
    if (!val || !cur || cur === val) return val || cur;
    if (ADDS[key]) {
      if (cur.toLowerCase().indexOf(val.toLowerCase()) >= 0) return cur;
      return ADDS[key] === '. ' ? cur.replace(/[.\s]+$/, '') + '. ' + val : cur + ADDS[key] + val;
    }
    if (derived) return cur;
    if (SPOKEN.indexOf(key) >= 0) {
      var said = words(raw), w = words(val);
      if (!w.length || w.filter(function (x) { return said.indexOf(x) >= 0; }).length < Math.ceil(w.length * 0.6)) return cur;
    }
    return val;
  }
  /**
   * RIFFLEY-LISTEN: more was said about a form already filled. What the form gets: only what the new words change, so a
   * box the person corrected, or emptied, stays as they left it.
   * was, now: what was read before and is read with the new words in (the AI's part included); ruleWas, ruleNow: the
   * same by the phone's rules alone, which read the same words the same way every time (the AI may word a venue afresh);
   * added: the new words by themselves, or null when the old ones were changed too.
   */
  function newOnly(was, now, ruleWas, ruleNow, added) {
    var out = {}, J = JSON.stringify, plain = function (x) { return x && typeof x === 'object' && !Array.isArray(x); };
    was = was || {}; now = now || {}; ruleWas = ruleWas || {}; ruleNow = ruleNow || {};
    Object.keys(now).forEach(function (k) {
      var a = was[k], b = now[k];
      if (b == null || b === '' || J(a) === J(b)) return;
      if (k === 'songs' && Array.isArray(b)) {   // only the songs just said: the rest may have been corrected or taken off
        var name = function (x) { return words(x && x.title).join(' '); }, had = (Array.isArray(a) ? a : []).map(name);
        b = b.filter(function (x) { return had.indexOf(name(x)) < 0; }); if (b.length) out[k] = b; return;
      }
      if (k === 'terms' && plain(b)) {
        var t = newOnly(a, b, ruleWas[k], ruleNow[k], added); if (!Object.keys(t).length) return;
        ['fee', 'bal'].forEach(function (x) { if (b[x] != null) t[x] = b[x]; }); out[k] = t; return;
      }
      if (typeof b === 'string' && ADDS[k] && a) {
        if (b.toLowerCase().indexOf(str(a).toLowerCase()) === 0) { b = b.slice(str(a).length).replace(/^[\s.,;]+/, ''); if (b) out[k] = b; return; }
        if (k === 'text') { if (added) out[k] = added.charAt(0).toUpperCase() + added.slice(1); return; }
      }
      var heard = added == null ? null : words(added), v = typeof b === 'string' ? words(b) : [];
      if (a == null || a === '' || J(ruleWas[k]) !== J(ruleNow[k]) || heard === null || v.length && v.every(function (w) { return heard.indexOf(w) >= 0; })) out[k] = b;
    });
    return out;
  }
  /** The songs in the new words, read by themselves: "… and Proud Mary" then "Wagon Wheel" would else read as one song.
      had: the songs read before. ai: the AI's songs, or null without it. It knows a song's name from the talk around it, so
      its new ones count when their names are in the new words, and none new means none; otherwise the phone's rules. */
  function songsAdded(added, read, had, ai) {
    if (!added) return [];
    if (ai) {
      var name = function (x) { return words(x && x.title).join(' '); }, old = (had || []).map(name), heard = words(added);
      var fresh = ai.filter(function (x) { return old.indexOf(name(x)) < 0; });
      if (!fresh.length) return [];
      fresh = fresh.filter(function (x) { return words(x && x.title).every(function (w) { return heard.indexOf(w) >= 0; }); });
      if (fresh.length) return fresh;
    }
    return read(added).songs || [];
  }
  /** The new words by themselves: what follows the old ones (null when those were changed too). */
  function addedWords(was, now) { was = str(was).trim(); now = str(now).trim(); return now.indexOf(was) === 0 ? now.slice(was.length).trim() : null; }
  /** More days for Propose rehearsal: a day already there is updated, one that took another's place goes in its row, a new one gets its own. */
  function rowsAgain(days, was, has) {
    var said = days.map(function (d) { return d.date; }), left = (was || []).filter(function (d) { return said.indexOf(d.date) < 0; }).map(function (d) { return d.date; });
    var taken = has.map(function (h) { return h.date; }), out = [];
    days.forEach(function (d) {
      if ((was || []).some(function (x) { return JSON.stringify(x) === JSON.stringify(d); })) return;
      var i = taken.indexOf(d.date);
      if (i < 0 && left.length) i = taken.indexOf(left.shift());
      if (i < 0) { i = 0; while (taken[i]) i++; }
      taken[i] = d.date; out.push(Object.assign({}, d, { row: i }));
    });
    return out;
  }
  /** "5552013344" → "(555) 201-3344". */
  function phoneText(d) {
    if (/^\+(?!1\d{10}$)/.test(str(d))) return str(d);   // from another country: as said, with its +
    d = str(d).replace(/\D/g, '');
    if (d.length === 11 && d[0] === '1') d = d.slice(1);
    return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : d.length === 7 ? d.slice(0, 3) + '-' + d.slice(3) : d;
  }
  /** A placeholder the strip left ("[phone]") never lands in a box. */
  function unstrip(f) {
    if (typeof f === 'string') return f.replace(/\s*[,(]?\s*\[(?:phone|email|birthday|birth date|handle|payment|removed)[^\]]*\]\)?/gi, '').trim();
    if (Array.isArray(f)) return f.map(unstrip);
    if (f && typeof f === 'object') { var o = {}; Object.keys(f).forEach(function (k) { o[k] = unstrip(f[k]); }); return o; }
    return f;
  }
  /** Which row of Propose rehearsal each day goes in. has: the rows as they are ({ date, start }). */
  function rowsFor(days, has, raw) {
    var more = /^\W*(?:(?:um+|uh+|ok(?:ay)?|so|maybe)\W+)*(?:or|and|also|another|plus|add|as well)\b|\b(?:as well|too|another option|or else)\W*$/i.test(str(raw)) || (has[0] && has[0].date && has[0].start);
    if (!more || !has.some(function (h) { return h.date; })) return days;
    var taken = has.map(function (h) { return h.date; });
    return days.map(function (d) {
      var i = taken.indexOf(d.date);
      if (i < 0) { i = 0; while (taken[i]) i++; taken[i] = d.date; }
      return Object.assign({}, d, { row: i });
    });
  }
  /** Asks test() until it's true, stop() is, or ms have passed (not counting while hold() is): then(what test gave) or then(null), once. */
  function waitFor(test, stop, hold, ms, then) {
    var left = ms, last = Date.now();
    (function poll() {
      var x = null, now = Date.now();
      if (stop()) { then(null); return; }
      try { x = test(); } catch (e) {}
      if (x) { then(x); return; }
      if (!hold()) left -= now - last;
      last = now;
      if (left > 0) setTimeout(poll, 60); else then(null);
    })();
  }
  // The chooser's buttons and what the assistant calls them.
  var TYPES = { gig: 'gig', gigoffer: 'gigOffer', rehearsal: 'rehearsalNew', blackout: 'busy', custom: 'customDate', propose: 'rehearsal', personal: 'personal' };
  /** From the chooser: which kind these words mean. A leader's rehearsal is booked, unless they want the band to vote. */
  function kind(a, text, allowed) {
    var votes = /\b(?:votes?|voting|poll|propos\w*|which (?:day|date|night)|ask (?:the band|everyone|them))\b/i.test(str(text)) || /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\s+or\s/i.test(str(text));
    if ((a === 'rehearsal' || a === 'rehearsalNew') && allowed.indexOf('rehearsalNew') >= 0) return votes ? 'rehearsal' : 'rehearsalNew';
    return a;
  }
  // ── The link. LOCKED (the bandleader, Dec 30): its words, whole logo, size and colours are the same on every form, in dark and
  //    light, and this is the one place that says them. riffley-link.unit.test.mjs fails if they change. ──
  var LINK = 'Auto-fill form';
  var LOGO = { src: 'brand/Riffley-dark.svg', w: 99, h: 40 };
  var LOOK = {
    dark: '--bg:#1f6bff;--edge:#84aeff;--head:#ffdd55;--arrow:#ffdd55;--bg-down:#1756d6;--edge-down:#fff;--ring:#fff;',
    light: '--edge:#1756d6;--edge-down:#0f3f9f;--ring:#0b2f63;'
  };
  var X = ':root' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map(function (n) { return ':not(#_' + n + ')'; }).join('') + ' ';
  var css = [
    X + 'button.rl{' + LOOK.dark + 'box-sizing:border-box !important;display:flex !important;align-items:center !important;justify-content:flex-start !important;width:100% !important;max-width:none !important;height:auto !important;min-height:64px !important;margin:2px 0 16px !important;padding:0 13px 0 11px !important;border:1.5px solid var(--edge) !important;border-radius:12px !important;background:var(--bg) !important;box-shadow:none !important;color:var(--head) !important;-webkit-text-fill-color:currentColor !important;text-align:left !important;text-transform:none !important;letter-spacing:0 !important;font:500 15px/19px "Exo 2",Arial,sans-serif !important;font-variant-ligatures:none !important;touch-action:manipulation;-webkit-tap-highlight-color:transparent;-webkit-appearance:none;appearance:none;cursor:pointer;grid-column:1/-1;flex:none !important;transition:transform .12s ease-out,background-color .12s,border-color .12s !important;}',
    X + 'body.light button.rl{' + LOOK.light + '}',
    X + '.rl .rl-logo{display:block !important;flex:none;width:' + LOGO.w + 'px !important;height:' + LOGO.h + 'px !important;max-width:none !important;margin:0 !important;padding:0 !important;border-radius:0 !important;filter:none !important;}',
    X + '.rl .rl-words{display:block;flex:1;min-width:0;margin:0 8px 0 18px !important;font:700 20px/24px "Exo 2",Arial,sans-serif !important;letter-spacing:0 !important;text-transform:none !important;white-space:nowrap;color:var(--head) !important;}',
    X + '.rl .rl-arrow{flex:none;width:9px !important;height:16px !important;fill:none;stroke:var(--arrow);stroke-width:2.25;stroke-linecap:round;stroke-linejoin:round;}',
    X + 'button.rl:active{background:var(--bg-down) !important;border-color:var(--edge-down) !important;transform:scale(.985) !important;}',
    X + 'button.rl:focus-visible{outline:3px solid var(--ring) !important;outline-offset:2px !important;}',
    X + '.flp-body>button.rl,' + X + '.flp-body>.oot-af-note{margin-top:12px !important;}', X + '.ann-composer>button.rl,' + X + '.ann-composer>.oot-af-note{margin-top:10px !important;}',
    '@media (max-width:374px){' + X + 'button.rl{padding:0 11px 0 9px !important;}' + X + '.rl .rl-words{margin:0 6px 0 14px !important;}}',
    '@media (max-width:374px){' + X + '.ann-composer>button.rl{padding:0 8px !important;}' + X + '.ann-composer>button.rl .rl-words{margin:0 5px 0 9px !important;}}',   // the announcement's own frame is narrower
    '@media (max-width:350px){' + X + 'button.rl{padding:0 9px 0 8px !important;}' + X + '.rl .rl-logo{width:86px !important;height:36px !important;}' + X + '.rl .rl-words{margin:0 4px 0 10px !important;font-size:19px !important;line-height:22px !important;}}',
    '@media (prefers-reduced-motion:reduce){' + X + 'button.rl{transition:none !important;}' + X + 'button.rl:active{transform:none !important;}}'
  ].join('\n');
  var LINK_HTML = '<img class="rl-logo" src="' + LOGO.src + '" width="' + LOGO.w + '" height="' + LOGO.h + '" alt="">' +
      '<span class="rl-words">' + LINK + '</span><svg class="rl-arrow" viewBox="0 0 9 16" aria-hidden="true"><path d="M1.5 1.5l6 6.5-6 6.5"/></svg>';
  var pure = { newOnly: newOnly, songsAdded: songsAdded, addedWords: addedWords, rowsAgain: rowsAgain, waitFor: waitFor, rowsFor: rowsFor, keepValue: keepValue, phoneText: phoneText, unstrip: unstrip, kind: kind, TYPES: TYPES, link: { words: LINK, html: LINK_HTML, css: css } };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }
  if (!root || !root.document) return;

  // ── In the app ──
  var W = root, doc = root.document;
  function A() { return W.OOT_ASSIST; }
  function UI() { return W.OOT_ASSIST_UI; }
  function P() { return W.OOT_ASSIST_PARSE; }
  function S() { return W.OOT_ASSIST_SCHEMA; }
  function call(name) { var f = W[name]; return typeof f === 'function' ? f.apply(null, [].slice.call(arguments, 1)) : undefined; }
  function id(x) { return doc.getElementById(x); }
  function q(sel) { return doc.querySelector(sel); }
  function text(el) { return el ? str(el.textContent).trim() : ''; }
  function shown(el) { return !!el && el.isConnected && (el.offsetParent !== null || getComputedStyle(el).position === 'fixed') && getComputedStyle(el).display !== 'none'; }


  var WHO = (W.OOT_BRAND && W.OOT_BRAND.assistant) || 'Riffley';

  /** The form's own box, just under its title. */
  function after(el) { return el ? { host: el.parentNode, before: el.nextSibling } : null; }
  function firstIn(el) { return el ? { host: el, before: el.firstChild } : null; }
  /** name: the form's own title, word for word (riffley-forms.browser checks each against the screen).
   *  Every form, the one most likely on top last. at(): where the link goes, or null when that form isn't open for something new. */
  var FORMS = [
    { action: '', chooser: true, name: 'an event', at: function () { var m = id('evm'), e = id('eex'); return m && m.classList.contains('on') && e && e.querySelector('button[data-type]') ? firstIn(e) : null; } },
    { action: 'gig', name: 'New gig', at: function () { return sheetIs('New gig') && id('gd-name') ? firstIn(id('gd-body')) : null; } },
    { action: 'rehearsalNew', name: 'New rehearsal', at: function () { return sheetIs('New rehearsal') && id('rh-date') ? firstIn(id('gd-body')) : null; } },
    { action: 'busy', name: 'New blackout', at: function () { return sheetIs('New blackout') && q('#gd-body .av-start') ? firstIn(id('gd-body')) : null; } },
    { action: 'customDate', name: 'New custom date', at: function () { var m = id('idate-modal'); return m && m.classList.contains('on') && text(id('idate-title')) === 'New custom date' ? after(m.querySelector('.moh')) : null; } },
    { action: 'addSong', name: 'Add new song', at: function () { var m = id('song-info-modal'); return m && m.classList.contains('on') && text(id('si-title')) === 'Add new song' ? { host: id('si-body').parentNode, before: id('si-body') } : null; } },
    { action: 'addSongs', name: 'Import or paste songs', at: function () { var m = id('import-songs-modal'), h = id('import-songs-help'); return shown(m) && h ? { host: h.parentNode, before: h } : null; } },
    { action: 'announcement', name: 'New announcement', at: function () { var d = q('#oot-ann .ann-composer'); return d && d.open && shown(d) ? after(d.querySelector('summary')) : null; } },
    { action: 'suggestSong', name: 'New suggestion', at: function () { return W._ootSugg && W._ootSugg.form ? firstIn(q('#oot-sugg .sg-form')) : null; } },
    { action: 'setlistFromDescription', name: 'New setlist', at: function () {
      var c = q('#r636-setlist-create-backdrop > div'); if (!c || !id('r636-setlist-name')) return null;
      try { if (W.OOT_SETLIST_PERMS && W.OOT_SETLIST_PERMS.blocked && W.OOT_SETLIST_PERMS.blocked()) return null; } catch (e) {}
      return after(c.firstElementChild); } },
    { action: 'gigChange', name: 'Change the gig', at: function () { var g = q('#oot-gc .gc-gig'); return g && q('#oot-gc .gc-f') && shown(g) ? { host: g.parentNode, before: g } : null; } },
    { action: 'flyerWording', name: 'Edit words', at: function () { var p = id('oot-flyer-panel'); return p && p.getAttribute('data-tab') === 'details' && W._ootFly && shown(p) ? firstIn(p.querySelector('.flp-body')) : null; } },
    { action: 'rehearsal', name: 'Propose rehearsal', at: function () { var b = q('#reh-sheet .reh-sheet-box'), d = W._ootRehFormDraft; return b && d && !d.id && b.querySelector('.reh-date-row') ? after(b.firstElementChild) : null; } },
    { action: 'gigOffer', name: 'Gig offer', at: function () { var f = q('#reh-sheet .gof-form'); return f ? { host: f, before: f.querySelector(':scope > .gof-help') || (f.firstElementChild && f.firstElementChild.nextSibling) } : null; } },
    { action: 'paySplit', name: 'Split gig pay', at: function () { return pay(false); } },
    { action: 'otherIncome', name: 'Other income', at: function () { return pay(true); } },
    { action: 'reimbursement', name: 'Reimbursement', title: function () { return text(q('#oot-pay-ask .onb-brand')); }, at: function () { return q('#oot-pay-ask .rq-go') ? after(q('#oot-pay-ask .oot-sheet-card').firstElementChild) : null; } },
    { action: 'reimburseMate', name: 'Record reimbursement', at: function () { return q('#oot-pay-adjust .aj-go') ? after(q('#oot-pay-adjust .oot-sheet-card').firstElementChild) : null; } },
    { action: 'personal', name: 'Personal', at: function () { var c = q('#oot-personal .oot-sheet-card'); return c && shown(id('oot-personal')) && !c.querySelector('.ps-delete') ? after(c.firstElementChild) : null; } },
    { action: 'addContact', name: 'Add contact', at: function () { var m = id('contact-modal'); return m && m.classList.contains('on') && text(id('contact-modal-title')) === 'Add contact' ? after(m.querySelector('.ct-top')) : null; } },
    // (A saved venue opened to correct it isn't a new one: no link.)
    { action: 'venueDetails', name: 'Venue details', at: function () { var c = q('#oot-venue .oot-sheet-card'); return c && c.querySelector('.ven-f') && text(c.querySelector('.onb-brand')) === 'Venue details' && W._ootFly && !W._ootFly.venue ? after(c.firstElementChild) : null; } }
  ];
  function sheetIs(t) { var m = id('gig-detail-modal'); return !!m && m.classList.contains('on') && text(id('gd-title')) === t; }
  function pay(income) {
    var ov = id('oot-pay-new'), pf = id('pf'); if (!ov || !pf || !ov.contains(pf) || (pf.getAttribute('data-kind') === 'income') !== income) return null;
    if (text(ov.querySelector('.onb-brand')) === 'Edit payout') return null;
    return after(ov.querySelector('.oot-sheet-card').firstElementChild);
  }

  function allowedNow() {
    if (!UI() || !UI().offered() || !S()) return [];
    return S().allowedFor(A().role(), UI().band());
  }
  function describe(f, allowed) {
    var at = null; try { at = f.at(); } catch (e) {}
    if (!at || !at.host) return null;
    var o = { host: at.host, before: at.before, action: f.action, name: (f.title && f.title()) || f.name, form: f };   // (a musician's is titled "Ask to be paid back")
    if (!f.chooser) return allowed.indexOf(f.action) < 0 ? null : o;
    o.chooser = true;
    o.actions = Array.prototype.map.call(at.host.querySelectorAll('button[data-type]'), function (b) { return TYPES[b.getAttribute('data-type')]; }).filter(function (a, i, all) { return a && allowed.indexOf(a) >= 0 && all.indexOf(a) === i; });
    if (o.actions.indexOf('rehearsalNew') >= 0) o.actions.splice(o.actions.indexOf('rehearsalNew') + 1, 0, 'rehearsal');   // "let the band vote on Tuesday or Wednesday"
    o.date = str(call('fD', W.CY, W.CM, W.sDay));
    return o.actions.length ? o : null;
  }
  function open() { var al = allowedNow(); return al.length ? FORMS.map(function (f) { return describe(f, al); }).filter(Boolean) : []; }
  function offer() { var o = open(); return o[o.length - 1] || null; }

  function link(o) {
    if (!id('oot-rl-style')) { var st = doc.createElement('style'); st.id = 'oot-rl-style'; st.textContent = css; doc.head.appendChild(st); }
    var b = doc.createElement('button'); b.type = 'button'; b.className = 'rl'; b.setAttribute('data-a', o.chooser ? 'chooser' : o.action);
    b.setAttribute('aria-label', WHO + ', AI Assistant: ' + LINK);
    b.innerHTML = LINK_HTML;
    b.onclick = function (e) {
      e.preventDefault(); e.stopPropagation();
      var now = open().filter(function (x) { return x.form === o.form; })[0]; if (!now) return;
      try { if (doc.activeElement && doc.activeElement !== b) doc.activeElement.blur(); } catch (x) {}
      now.anchor = b.parentNode;
      UI().open({ action: now.action, from: now });
    };
    return b;
  }
  /**
   * Already filled from the person's words (its note shows): the link steps aside. Once every filled field has been
   * emptied or put back, the form is as it was, so the note goes and the link returns; never while they're typing in it.
   */
  function filled(host) {
    var note = host.querySelector('.oot-af-note'); if (!note) return false;
    var s = A().session(); if (!s || !s.assistant || !s.count) return true;
    if (host.contains(doc.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(doc.activeElement.tagName)) return true;
    var still = s.fields.some(function (x) { var e = x.f.find && x.f.find(), v = x.f.get ? x.f.get() : e ? e.value : x.value; return !x.f.quiet && str(v) !== '' && str(v) !== str(x.prev); });
    if (!still) A().end();
    return still;
  }
  doc.addEventListener('focusout', function () { if (A() && A().session && A().session()) setTimeout(function () { if (UI() && UI().decorate) UI().decorate(); }, 120); }, true);
  /** Each open form has its one link; a form that's closed, filled already, or not this person's has none. */
  function place() {
    var want = open().filter(function (o) { return !filled(o.host); });
    Array.prototype.forEach.call(doc.querySelectorAll('button.rl'), function (b) {
      if (!want.some(function (o) { return o.host === b.parentNode && (o.chooser ? 'chooser' : o.action) === b.getAttribute('data-a'); })) b.remove();
    });
    want.forEach(function (o) {
      var have = o.host.querySelector(':scope > button.rl');
      if (have) { if (have !== o.before && o.host.firstElementChild === o.before && have.previousElementSibling) o.host.insertBefore(have, o.before); return; }
      var b = link(o);
      o.host.insertBefore(b, o.before && o.before.parentNode === o.host ? o.before : o.host.firstChild);
    });
  }

  // ── Filling ──
  function t24(t) { return A().time24(t); }
  function t12(t) { return t ? P().timeLabel(t) : ''; }
  function f(key, value, find, more) { return Object.assign({ key: key, value: value == null ? '' : str(value), find: find }, more || {}); }
  function by(x) { return function () { return id(x); }; }
  function sel(s) { return function () { return q(s); }; }
  function money(c) { c = Math.round(Number(c) || 0); return c ? (Math.floor(c / 100) + (c % 100 ? '.' + String(c % 100).padStart(2, '0') : '')) : ''; }
  /** A time as this box takes it. */
  function tm(t, find) { var el = find(); return !t ? '' : el && el.type === 'time' ? t24(t) : t12(t); }
  function toggle(key, on, find) { return { key: key, value: on ? 'true' : '', find: find, mark: find, get: function () { var e = find(); return e ? e.getAttribute('aria-checked') : undefined; }, set: function (v) { var e = find(); if (e && e.getAttribute('aria-checked') !== v) e.click(); } }; }
  function option(select, name) { var n = str(name).trim().toLowerCase(); if (!select || !select.options || !n) return ''; var os = Array.prototype.slice.call(select.options), hit = os.filter(function (o) { return text(o).toLowerCase() === n; })[0] || os.filter(function (o) { return o.value && text(o).toLowerCase().indexOf(n.split(' ')[0]) === 0; })[0]; return hit ? hit.value : ''; }
  /** The note ("Tap any field to edit.") goes where the link was. */
  function noteAt(name) { var fm = FORMS.filter(function (x) { return x.name === name; })[0]; return function () { var at = null; try { at = fm.at(); } catch (e) {} return at ? { parent: at.host, before: skip(at.before) } : null; }; }
  function skip(n) { while (n && n.nodeType === 1 && (n.classList.contains('rl') || n.classList.contains('oot-af-note'))) n = n.nextSibling; return n; }
  function fill(name, fields, required, extra) {
    var fm = FORMS.filter(function (x) { return x.name === name; })[0];
    var alive = function () { try { return !!fm.at(); } catch (e) { return false; } };
    return A().fill(Object.assign({ fields: fields, required: required || [], note: noteAt(name), alive: alive }, extra || {}));
  }
  var FILL = {
    gig: function (v) { return A().fillGig(UI()._.gigFields(v)); },
    gigOffer: function (v, more) { if (v.terms && more.again && more.again.terms) v = Object.assign({}, v, { terms: more.again.terms }); var p = UI()._.gigFields(v); delete p.booking; if (Array.isArray(v.dates)) p.dates = v.dates.map(function (d) { return d && d.date || d; }).filter(Boolean); if (v.answerBy) p.answerBy = v.answerBy; if (A().role() === 'member') delete p.terms; return W.OOT_GIG_OFFER_UI.fillForm(p); },
    rehearsal: function (v, more) {
      var ds = (v.dates || []).slice(0, 8), rows = doc.querySelectorAll('#reh-sheet .reh-date-row');
      // Only a time was said: it goes on the day already picked.
      if (!ds.length && more.local.start && rows[0]) ds = [{ date: (rows[0].querySelector('.reh-date') || {}).value, start: more.local.start, end: more.local.end || '' }];
      // "Or Wednesday at 7" adds a day; so does a day said once the first row has its day and time. One already there is updated.
      var has = Array.prototype.map.call(rows, function (r) { var x = function (c) { return str((r.querySelector(c) || {}).value); }; return { date: x('.reh-date'), start: x('.reh-startTime') }; });
      ds = more.again ? rowsAgain(ds, more.again.dates, has) : rowsFor(ds, has, more.raw);
      return A().fillRehearsal({ title: v.title, location: v.location, notes: v.notes, dates: ds });
    },
    busy: function (v) { return A().fillBusy({ date: v.date, until: v.until, from: v.from ? t24(v.from) : '', to: v.to ? t24(v.to) : '', note: v.note }); },
    suggestSong: function (v) { return A().fillSuggestion({ title: v.title, artist: v.artist, version: v.version, note: v.note }); },
    addSongs: function (v) { return A().fillSongs({ songs: v.songs || [] }); },
    announcement: function (v) { return A().fillAnnouncement({ text: v.text, until: v.until }); },
    gigChange: function (v) { return A().fillGigChange(UI()._.changeFields(v)); },
    flyerWording: function (v) { return A().fillFlyer({ 'catch': v['catch'], doors: v.doors, cover: v.cover, tickets: v.tickets, message: v.message }); },
    paySplit: function (v) { return UI()._.fillers.paySplit(v); },
    reimbursement: function (v) { return UI()._.fillers.reimbursement(v); },
    rehearsalNew: function (v) {
      return fill('New rehearsal', [f('date', v.date, by('rh-date')), f('title', v.title, by('rh-title')), f('location', v.location, by('rh-loc')), f('start', tm(v.start, by('rh-start')), by('rh-start')), f('end', tm(v.end, by('rh-end')), by('rh-end')),
        f('focus', v.focus, by('rh-focus')), f('notes', v.notes, by('rh-notes'))], [{ key: 'date', find: by('rh-date') }]);
    },
    customDate: function (v) {
      return fill('New custom date', [f('title', v.title, by('idate-name')), f('date', v.date, by('idate-date')), toggle('allDay', v.allDay, by('idate-all-day-toggle')), f('start', v.allDay ? '' : tm(v.start, by('idate-start-time')), by('idate-start-time')),
        f('end', v.allDay ? '' : tm(v.end, by('idate-end-time')), by('idate-end-time')), toggle('yearly', v.yearly, by('idate-rec-toggle')), f('note', v.note, by('idate-note'))], [{ key: 'title', find: by('idate-name'), label: function () { var e = id('idate-name'); return e && e.previousElementSibling; } }]);
    },
    personal: function (v) {
      var s = function (c) { return sel('#oot-personal .' + c); };
      return fill('Personal', [f('title', v.title, s('ps-title')), f('date', v.date, s('ps-date')), f('start', tm(v.start, s('ps-start')), s('ps-start')), f('end', tm(v.end, s('ps-end')), s('ps-end')), f('note', v.note, s('ps-note'))], []);
    },
    addSong: function (v) {
      return fill('Add new song', [f('title', v.title, by('si-title-edit')), f('artist', v.artist, by('si-artist-edit')), f('key', v.key ? option(id('si-key'), v.key) || (id('si-key') && id('si-key').tagName === 'SELECT' ? '' : v.key) : '', by('si-key')), f('bpm', v.bpm, by('si-bpm')),
        f('vocal', option(id('si-vocal'), v.vocal), by('si-vocal')), f('dur', v.dur, by('si-dur')), f('yt', v.yt, by('si-yt')), f('note', v.note, by('si-notes'))], [{ key: 'title', find: by('si-title-edit') }]);
    },
    addContact: function (v, more) {
      return fill('Add contact', [f('name', v.name, by('ct-name')), f('role', v.role, by('ct-role')), f('org', v.org, by('ct-org')), f('ph', phoneText(more.local.ph), by('ct-ph')), f('em', more.local.em, by('ct-em')), f('pref', v.pref, by('ct-pref')), f('web', v.web, by('ct-web')), f('note', v.note, by('ct-note'))],
        [{ key: 'name', find: by('ct-name') }]);
    },
    otherIncome: function (v) { return fill('Other income', [f('what', v.what, by('pv')), f('cents', money(v.cents), by('pg')), f('costs', money(v.costs), by('pe'))], []); },
    reimburseMate: function (v) {
      var s = function (c) { return sel('#oot-pay-adjust .' + c); }, seg = s('aj-type');
      return fill('Record reimbursement', [f('who', option(s('aj-who')(), v.who), s('aj-who')),
        { key: 'kind', value: v.kind || '', find: seg, mark: seg, get: function () { var b = seg() && seg().querySelector('[aria-pressed="true"]'); return b ? b.getAttribute('data-t') : undefined; }, set: function (x) { var b = seg() && seg().querySelector('[data-t="' + x + '"]'); if (b) b.click(); } },
        f('label', v.label, s('aj-label')), f('cents', money(v.cents), s('aj-amt')), f('date', v.date, s('aj-date'))], [{ key: 'label', find: s('aj-label') }, { key: 'cents', find: s('aj-amt') }]);
    },
    venueDetails: function (v, more) {
      var k = function (n) { return sel('#oot-venue .ven-f[data-k="' + n + '"]'); };
      return fill('Venue details', [f('name', v.name, k('name')), f('street', v.street, k('street')), f('city', v.city, k('city')), f('phone', phoneText(more.local.phone), k('phone')), f('website', v.website, k('website'))], [{ key: 'name', find: k('name') }]);
    },
    // Just a name and a gig: the two boxes. (A described set is the draft on the assistant's own page.)
    setlistFromDescription: function (v) {
      var g = v.gigDate ? (W.events || []).filter(function (e) { return e && e.type === 'gig' && e.date === v.gigDate && !e.canceled; })[0] : null, box = id('r636-setlist-gig');
      var has = g && box && Array.prototype.some.call(box.options, function (o) { return o.value === String(g.id); });
      return fill('New setlist', [f('name', v.name, by('r636-setlist-name')), f('gig', has ? String(g.id) : '', by('r636-setlist-gig'))], []);
    }
  };
  /** "Cables for Saturday's gig" says which gig, not the day it was paid. */
  function paid(action, v, raw) {
    return /^reimburse/.test(action) && v && v.date && /day(?:['’]s)?\s+(?:gig|show|set|rehearsal)\b/i.test(raw) && !/\b(?:paid|bought|got|spent|picked up|grabbed)\b[^.]*\b(?:\w+day|yesterday|today|\d)/i.test(raw) ? Object.assign({}, v, { date: '' }) : v;
  }
  /** What the open form will be given, for the "Here's what I understood" card: not the gig's day, which the form has. */
  function given(action, v, raw) { return Object.assign({}, paid(action, v, raw), { gigDate: '' }); }
  /** Change the gig is about one gig: the one that's open, when the words name another day. */
  function otherGig(action, v) {
    var g = action === 'gigChange' && v && v.gigDate && q('#oot-gc .gc-gig'), d = g && str(call('_ootNoticeDate', v.gigDate));
    return d && text(g).indexOf(d) < 0 ? { said: d, open: text(g.querySelector('b')) + (text(g).split('\u00b7')[1] ? ' on ' + text(g).split('\u00b7')[1].trim() : '') } : null;
  }
  function put(action, v, more, inPlace) {
    v = paid(action, v, more && more.raw);
    v = unstrip(v || {}); more = Object.assign({ local: {}, raw: '' }, more || {});
    var O = A();
    if (O.fromAssistant) O.fromAssistant(more.said);
    if (inPlace) O.keepNext(function (fd, cur) {
      var derived = (action === 'gig' || action === 'gigOffer') && fd.key === 'title' && str(fd.value).toLowerCase() === str(v.venue).toLowerCase();
      if (fd.key === 'title' && cur === 'Rehearsal') cur = '';   // the form's own starting name
      return keepValue(fd.key, cur, fd.value, more.raw, derived);
    });
    var s = FILL[action](v, more);
    O.keepNext(null);
    if (!s || !s.count) call('toast', 'I couldn\u2019t find anything for this form in your words. Try saying it another way, or fill it in yourself.', { tone: 'info' });
    place();
    return s;
  }
  /**
   * The form is about to open; its words go in once it has. That ends for good if the person says no to the question
   * it asks first ("Choose different date"), taps anything else, or changes band, person or role: words are never kept
   * for a form opened later. Time spent on the question doesn't count.
   */
  function fillWhenOpen(action, v, more, ms, settle) {
    var who = function () { return [UI().bandId(), str(W.ME), A().role()].join('|'); }, was = who(), off = false;
    var asking = function () { var c = id('app-confirm'); return !!c && c.style.display === 'flex'; };
    var tap = function (e) { var c = id('app-confirm'), t = e.target, no = id('app-confirm-cancel'); if (!e.isTrusted) return; if (!asking() || !c.contains(t) || t === c || (no && no.contains(t))) off = true; };
    var key = function (e) { if (asking() && (e.key === 'Escape' || e.key === 'Enter' && !e.repeat && doc.activeElement !== id('app-confirm-ok'))) off = true; };   // both mean no there, unless the yes button has the focus
    doc.addEventListener('click', tap, true); doc.addEventListener('keydown', key, true);
    var ok = function () { return !off && who() === was && (!more.band || UI().bandId() === more.band); };
    waitFor(function () { return find(action); }, function () { return !ok(); }, asking, ms, function (found) {
      if (!found) { end(); return; }
      setTimeout(function () { var go = ok() && find(action); end(); if (go) put(action, v, more, true); }, settle);
    });
    function end() { doc.removeEventListener('click', tap, true); doc.removeEventListener('keydown', key, true); }
  }
  function find(action) { return open().filter(function (o) { return o.action === action && !o.chooser; })[0] || null; }

  /** The words come back: into the open form, or (from the chooser) into the kind of form they mean, on the tapped day. */
  function land(from, action, v, more) {
    if (more.band && UI().bandId() !== more.band) return;
    if (!from.chooser) {
      var now = find(action);
      if (action === from.action && now && now.host === from.host || now && from.anchor && from.anchor.isConnected) { put(action, v, more, true); return; }
      if (action === from.action && now) { put(action, v, more, true); return; }   // the form drew itself again meanwhile
      UI().openAction(action, v, more.band, more);
      return;
    }
    var type = Object.keys(TYPES).filter(function (k) { return TYPES[k] === action; })[0];
    var btn = type && q('#eex button[data-type="' + type + '"]');
    if (btn) btn.click();   // (not a person's tap, so it doesn't end the wait below)
    else if (action === 'rehearsal') { call('clM', 'evm'); call('_ootRehOpenForm', null, { date: from.date }); }
    else { call('clM', 'evm'); UI().openAction(action, v, more.band, more); return; }
    // Its own form opens (a day someone can't make asks first, as always), then the words fill it. The custom date
    // gets the tapped day a moment after it opens.
    fillWhenOpen(action, v, more, 6000, action === 'customDate' ? 130 : 30);
  }
  /** From Home: the form opens, then fills. */
  function openNew(action, v, more) {
    var OPEN = {
      rehearsalNew: function () { call('_gotoTab', 'cal'); call('openRehearsalSheet', null); },
      customDate: function () { call('_gotoTab', 'cal'); call('openImportantDateModal', null); },
      personal: function () { call('_gotoTab', 'cal'); call('_ootOpenPersonalSheet', str(v.date) || str(call('_ootLocalDateKey', new Date())), null); },
      addSong: function () { call('showAddSongForm'); },
      addContact: function () { call('openAddContactModal'); },
      otherIncome: function () { call('_gotoTab', 'pay'); W.OOT_PAY_UI.openIncome(); },
      reimburseMate: function () { call('_gotoTab', 'pay'); W.OOT_PAY_UI.adjustSheet(); }
    };
    if (!OPEN[action] || allowedNow().indexOf(action) < 0 || (more.band && UI().bandId() !== more.band)) return;
    OPEN[action]();
    fillWhenOpen(action, v, more, 6000, 0);
  }

  W.OOT_ASSIST_FORMS = {
    offer: offer, find: find, newOnly: newOnly, songsAdded: songsAdded, addedWords: addedWords, place: place, land: land, otherGig: otherGig, given: given, openNew: openNew, kind: kind, nameOf: function (a) { var x = FORMS.filter(function (o) { return a && o.action === a; })[0]; return x ? x.name : ''; }, names: function () { return FORMS.map(function (x) { return x.name; }); },
    /** The chooser's "Try saying" lines. */
    TRY: [['gig', '\u201cElks Lodge, Sat Jan 16, 8 to 11, $900\u201d'], ['rehearsalNew', '\u201cRehearsal Monday at 7, Sam\u2019s garage\u201d'], ['rehearsal', '\u201cLet the band vote on Tuesday or Wednesday at 7\u201d'], ['busy', '\u201cI can\u2019t play the 22nd\u201d'], ['customDate', '\u201cBand anniversary, June 5\u201d'], ['personal', '\u201cDentist Monday, 2 to 3\u201d']],
    _: pure
  };
})(typeof window !== 'undefined' ? window : null);
