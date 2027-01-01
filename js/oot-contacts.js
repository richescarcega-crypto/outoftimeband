/**
 * OOT_CONTACTS — the band's Contacts: the Add / Edit contact sheet, the list on Mates, and "Pick from Contacts" in
 * Edit gig (Rich, Dec 9: CONTACT-SHEET, CONTACT-ROLES, CONTACT-TAP, CONTACT-PICK; moved out of index.html).
 *
 * The sheet is a Stage Blue .oot-sheet-card (css/oot-sheets.css) inside the #contact-modal overlay, so opM/clM, phone
 * Back and the existing field ids (#ct-name, #ct-role, #ct-org, #ct-ph, #ct-em, #ct-pref, #ct-note) keep working. Every
 * field has a visible label; Notes is a textarea. It replaces ~90 stacked #contact-modal rules (r694–r866) that fought
 * each other (the title touched the left edge and the top of Name was cut off).
 *
 * Role: chips for the people a band calls (ROLES), plus Other. The chips fill the Role box, which stays a plain text box,
 * so a role typed before the chips (or one of the band's own) still shows and stays editable. Any role is placed in a
 * chip's group by a few keywords (roleGroup), the rest are Other.
 * The list on Mates (MATES-CONTACTS-COMPACT, Dec 26): A to Z by first name, no role picker; a search box from 8
 * contacts (name, role, venue, email or phone) and, from 15, an A–Z index down the right edge.
 * Venue or company suggests the band's saved venues and the venues of its gigs.
 * One optional Website / social field (`web`). Nothing else is new.
 * Each row has call / text / email buttons (tel:, sms:, mailto:) for every way that has data, the contact's preferred
 * way first with a gold outline and a small "Preferred" label; the number and address still show as text when the row
 * is open. Phones and emails go through js/oot-contact-format.js: "(555) 555-0142" as you type, a dictated
 * "Marcus Dot sample@example.test" cleaned to "marcus.sample@example.test" on blur and on Save, and older contacts shown
 * the same way (they are stored cleaned the next time someone saves them; nothing is rewritten in bulk).
 * Edit gig's Booking contact (and the Day-of contact where a sheet has one) gets "Pick from Contacts".
 *
 * Data: bands/{b}/contacts/{id} { id, name, role, ph, em, note, org?, pref?, web? } — the rules allow any fields with a
 * name (workspace-proof/firestore.rules), and contacts without the newer fields open and save as they are.
 */
(function (root, factory) {
  var F = (typeof module === 'object' && module.exports) ? require('./oot-contact-format.js') : root.OOT_CONTACT_FORMAT;
  var api = factory(F);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.OOT_CONTACTS = api; api.install(root); }
})(typeof self !== 'undefined' ? self : this, function (F) {
  'use strict';

  var ROLES = [
    { k: 'venue', label: 'Venue / talent buyer', re: /venue|talent|buyer|club|owner|manager of/i },
    { k: 'booker', label: 'Booker / agent', re: /book|agent|agency/i },
    { k: 'promoter', label: 'Promoter', re: /promot/i },
    { k: 'sound', label: 'Sound engineer', re: /sound|audio|foh|monitor|engineer|\bpa\b/i },
    { k: 'lighting', label: 'Lighting', re: /light|lx\b/i },
    { k: 'stage', label: 'Stage manager', re: /stage|production/i },
    { k: 'photo', label: 'Photo / video', re: /photo|video|film|camera|shoot/i }
  ];
  var PREF_WORD = { call: 'a call', text: 'a text', email: 'email' };

  /** The chip group a role belongs to: a chip's own label first, then keywords; '' for no role, 'other' for the rest. */
  function roleGroup(role) {
    var r = String(role || '').trim();
    if (!r) return '';
    var low = r.toLowerCase();
    for (var i = 0; i < ROLES.length; i++) if (ROLES[i].label.toLowerCase() === low) return ROLES[i].k;
    for (var j = 0; j < ROLES.length; j++) if (ROLES[j].re.test(r)) return ROLES[j].k;
    return 'other';
  }
  // ── The list's order, letters and search (MATES-CONTACTS-COMPACT, the bandleader's Dec 26 yes to option A) ──
  // A to Z by the name as written (first name first), "The " ignored; a search box from SEARCH_FROM contacts and an
  // A–Z index from AZ_FROM (the list itself has no letter headings: the bandleader, Dec 27).
  var SEARCH_FROM = 8, AZ_FROM = 15;
  function plain(s) { return String(s == null ? '' : s).normalize ? String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '') : String(s == null ? '' : s); }
  function sortKey(name) { return String(name || '').trim().replace(/^the\s+/i, ''); }
  /** The contacts A to Z by first name; ties by id so the order never jumps. A copy: the band's array is untouched. */
  function sorted(list) {
    return (list || []).slice().sort(function (a, b) {
      return sortKey(a && a.name).localeCompare(sortKey(b && b.name), undefined, { sensitivity: 'base', numeric: true }) ||
        String(a && a.id).localeCompare(String(b && b.id));
    });
  }
  /** The letter a contact files under: A–Z (accents dropped), '#' for anything else. */
  function letterOf(name) { var ch = plain(sortKey(name)).charAt(0).toUpperCase(); return /[A-Z]/.test(ch) ? ch : '#'; }
  function words(q) { return plain(q).toLowerCase().split(/[\s,]+/).filter(Boolean); }
  /** Where each query word starts a word in `text`: [[from, to], …], merged; null when a word is missing. */
  function hits(text, q) {
    var t = plain(text).toLowerCase(), out = [], ws = words(q);
    for (var i = 0; i < ws.length; i++) {
      var w = ws[i], at = -1, from = 0;
      while ((at = t.indexOf(w, from)) >= 0) { if (at === 0 || /[\s(\-\/@._&+·]/.test(t.charAt(at - 1))) break; from = at + 1; }
      if (at < 0) return null;
      out.push([at, at + w.length]);
    }
    out.sort(function (a, b) { return a[0] - b[0]; });
    var m = [];
    out.forEach(function (r) { var l = m[m.length - 1]; if (l && r[0] <= l[1]) l[1] = Math.max(l[1], r[1]); else m.push(r.slice()); });
    return m;
  }
  /** 'name' when the query matches the name, 'other' when it matches the role, venue, email or phone, '' when not. */
  function matchKind(c, q) {
    c = c || {};
    if (!words(q).length) return 'name';
    if (hits(c.name, q)) return 'name';
    if (hits([c.name, c.role, c.org, F.cleanEmail(c.em)].join(' \u00b7 '), q)) return 'other';
    // A number: digits typed with or without spaces, brackets or dashes, three or more.
    var d = String(q).replace(/\D/g, '');
    if (!/[a-z]/i.test(q) && d.length >= 3 && String(c.ph || '').replace(/\D/g, '').indexOf(d) >= 0) return 'other';
    return '';
  }
  var telDigits = F.telDigits;
  /** Call / text / email links for a contact, the preferred one first (then call, text, email). */
  function actions(c) {
    c = c || {};
    var out = [], d = telDigits(c.ph), em = F.cleanEmail(c.em);
    if (d.replace(/\D/g, '').length >= 3) {
      out.push({ kind: 'call', href: 'tel:' + d, label: 'Call' });
      out.push({ kind: 'text', href: 'sms:' + d, label: 'Text' });
    }
    if (em && F.emailProblem(em) !== 'invalid') out.push({ kind: 'email', href: 'mailto:' + em, label: 'Email' });
    var pref = c.pref;
    out.forEach(function (a, i) { a.pref = a.kind === pref; a.i = i; });
    out.sort(function (a, b) { return (b.pref - a.pref) || (a.i - b.i); });
    out.forEach(function (a) { delete a.i; });
    return out;
  }
  /** A website or social handle as a safe link: http(s) only; "instagram.com/x" gets https://. Null when it isn't one. */
  function webHref(v) {
    var s = String(v || '').trim();
    if (!s || /\s/.test(s)) return null;
    if (/^https?:\/\//i.test(s)) return s;
    if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return null;           // javascript:, mailto: … are not a website
    if (/^@[\w.]{2,}$/.test(s)) return null;                    // a bare @handle: shown as text, no guessing the site
    if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(s)) return 'https://' + s;
    return null;
  }
  /** One line for a gig's contact field: "Name · phone · email". */
  function pickLine(c) {
    return [c.name, F.formatPhone(c.ph), F.cleanEmail(c.em)].map(function (x) { return String(x || '').trim(); }).filter(Boolean).join(' · ');
  }
  /** Venue names to suggest for "Venue or company": matches of what's typed, at most `max`, not the exact value. */
  function venueMatches(names, typed, max) {
    var t = String(typed || '').trim().toLowerCase(), seen = {}, out = [];
    (names || []).forEach(function (n) {
      n = String(n || '').trim(); var key = n.toLowerCase();
      if (!n || seen[key]) return; seen[key] = 1;
      if (t && (key === t || key.indexOf(t) < 0)) return;
      out.push(n);
    });
    out.sort(function (a, b) { return a.localeCompare(b); });
    return out.slice(0, max || 4);
  }

  var ICON = {
    call: '<path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/>',
    text: '<path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2z" fill="none" stroke-width="2" stroke-linejoin="round"/>',
    email: '<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke-width="2"/><path d="M3.5 6.5 12 13l8.5-6.5" fill="none" stroke-width="2" stroke-linejoin="round"/>'
  };

  var CSS = [
    /* The overlay: a bottom sheet like the other module sheets. */
    '#contact-modal.ov{align-items:center;padding:12px;}',
    '#contact-modal .ct-card{position:relative;max-height:calc(100dvh - 24px);overflow-y:auto;overscroll-behavior:contain;padding:16px 16px calc(18px + env(safe-area-inset-bottom));}',
    '#contact-modal .ct-card > .ct-top{margin:0 0 6px;}',
    '#contact-modal .onb-label{margin-top:14px;}',
    '#contact-modal .onb-label > :is(input,select,textarea){width:100%;box-sizing:border-box;}',
    '#contact-modal textarea.onb-input{resize:vertical;min-height:76px;line-height:1.4;}',
    '#contact-modal .ct-chips,#contact-modal .ct-venues{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;}',
    '#contact-modal .ct-chip{min-height:40px;padding:8px 12px;border-radius:999px;border:1.5px solid var(--sh-secondary-line,rgba(169,201,242,.75));background:transparent;color:var(--sh-secondary-ink,#e6f0ff);font:600 14px/1.2 "Exo 2",system-ui,sans-serif;cursor:pointer;touch-action:manipulation;}',
    '#contact-modal .ct-chip[aria-pressed="true"]{background:var(--sh-icon,#8fb6e6);border-color:var(--sh-icon,#8fb6e6);color:var(--sh-bg,#13305f);font-weight:700;}',
    '#contact-modal .ct-venues:empty{display:none;}',
    '#contact-modal .ct-venues > span{flex-basis:100%;font-size:12.5px;color:var(--sh-muted,#c3d3ec);}',
    '#contact-modal .ct-venue{min-height:36px;padding:6px 12px;border-radius:10px;border:1px dashed var(--sh-secondary-line,rgba(169,201,242,.75));background:transparent;color:var(--sh-secondary-ink,#e6f0ff);font:600 14px/1.2 "Exo 2",system-ui,sans-serif;cursor:pointer;}',
    '#contact-modal .ct-hint{margin:14px 0 0;font-size:13.5px;}',
    '#contact-modal #contact-save-btn{margin-top:16px;min-height:48px;font-size:16px;}',
    'body:not(.oot-band-mode) #contact-modal .oot-band-only{display:none !important;}',
    /* The list: name and role on the left, call / text / email on the right (search, letters and A–Z: css/oot-contacts-card.css). */
    '#contacts-list .ct-id{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;}',
    '#contacts-list .ct-id > span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
    '#contacts-list .ct-acts{display:flex;gap:6px;flex:0 0 auto;}',
    '#contacts-list a.ct-act{width:40px;height:40px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;border:1.5px solid rgba(169,201,242,.75);color:#e6f0ff;background:transparent;text-decoration:none;}',
    '#contacts-list a.ct-act svg{width:18px;height:18px;fill:currentColor;stroke:currentColor;}',
    /* The preferred way: a gold outline and a small "Preferred" under it (not a filled button). */
    '#contacts-list a.ct-act.is-pref{position:relative;border:2px solid #f5c518;color:#f5c518;margin-bottom:12px;}',
    '#contacts-list a.ct-act .ct-pref-tag{position:absolute;top:calc(100% + 1px);left:50%;transform:translateX(-50%);font:700 9.5px/1 "Exo 2",system-ui,sans-serif;color:#f5c518;white-space:nowrap;letter-spacing:.2px;}',
    'body.light #contacts-list a.ct-act{border-color:#5b7fb6;color:#12346e;}',
    'body.light #contacts-list a.ct-act.is-pref{border-color:#a87a00;color:#7a5600;}',
    'body.light #contacts-list a.ct-act .ct-pref-tag{color:#7a5600;}',
    'body.light #contact-modal .oot-em-note{color:#b3261e !important;}',
    '#contacts-list .ct-line a{color:inherit;text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(169,201,242,.5);}',
    /* Pick from Contacts (Edit gig). */
    '.ct-pick-btn{display:inline-flex;align-items:center;gap:6px;min-height:40px;margin:6px 0 10px;padding:8px 14px;border-radius:12px;border:1.5px solid var(--sh-secondary-line,rgba(169,201,242,.75));background:transparent;color:var(--sh-secondary-ink,#e6f0ff);font:600 14px/1.2 "Exo 2",system-ui,sans-serif;cursor:pointer;}',
    '#oot-ct-pick .ct-pick-row{display:block !important;width:100%;text-align:left !important;margin-top:8px;padding:10px 12px;min-height:52px;}',
    '#oot-ct-pick .ct-pick-row span{display:block;font-weight:400;font-size:13px;margin-top:2px;opacity:.85;}',
    'body.light #contacts-list .ct-sub{color:#7a5600 !important;}',
    '#oot-ct-pick{z-index:10050;}'
  ].join('\n');

  function install(win) {
    var doc = win.document;
    var g = function (name) { return win[name]; };
    var E = function (v) { return typeof win._ootE === 'function' ? win._ootE(v) : String(v == null ? '' : v).replace(/[&<>"']/g, function (ch) { return '&#' + ch.charCodeAt(0) + ';'; }); };
    var bandMode = function () { try { return !!win._ootIsBandMode(); } catch (e) { return false; } };
    var $ = function (id) { return doc.getElementById(id); };
    var editingId = null, venueNames = [];

    function addStyle() {
      if ($('oot-contacts-css')) return;
      var st = doc.createElement('style'); st.id = 'oot-contacts-css'; st.textContent = CSS;
      (doc.head || doc.documentElement).appendChild(st);
    }

    // ── The Add / Edit contact sheet ──
    function sheet() {
      var ov = $('contact-modal');
      if (ov) return ov;
      ov = doc.createElement('div');
      ov.className = 'ov'; ov.id = 'contact-modal';
      ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'contact-modal-title');
      ov.innerHTML = '<div class="onb-card oot-sheet-card ct-card">' +
        '<div class="ct-top"><div class="onb-brand" id="contact-modal-title">Add contact</div>' +
        window._ootCloseHtml({ cls: 'inv-close', onclick: "clM('contact-modal')" }) + '</div>' +   // the one close (js/oot-close.js)
        '<label class="onb-label">Name<input class="onb-input" id="ct-name" maxlength="120" autocomplete="off"></label>' +
        '<div class="onb-label" id="ct-role-label">Role</div>' +
        '<div class="ct-chips" role="group" aria-labelledby="ct-role-label">' +
          ROLES.map(function (r) { return '<button type="button" class="ct-chip" data-role="' + E(r.label) + '" aria-pressed="false">' + E(r.label) + '</button>'; }).join('') +
          '<button type="button" class="ct-chip" data-role="" data-other="1" aria-pressed="false">Other</button></div>' +
        '<label class="onb-label">Role in your words<input class="onb-input" id="ct-role" maxlength="80" placeholder="Tap one above, or type your own" autocomplete="off"></label>' +
        '<label class="onb-label oot-band-only">Venue or company (optional)<input class="onb-input" id="ct-org" maxlength="120" autocomplete="off"></label>' +
        '<div class="ct-venues oot-band-only" aria-live="polite"></div>' +
        '<label class="onb-label">Phone<input class="onb-input" id="ct-ph" type="tel" inputmode="tel" autocomplete="tel" maxlength="40"></label>' +
        '<label class="onb-label">Email<input class="onb-input" id="ct-em" type="email" inputmode="email" autocomplete="email" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="120"></label>' +
        '<label class="onb-label oot-band-only"><span id="ct-pref-l">Preferred way to reach them (optional)</span><select class="onb-input" id="ct-pref" aria-labelledby="ct-pref-l"><option value="">No preference</option><option value="call">Call</option><option value="text">Text</option><option value="email">Email</option></select></label>' +
        '<label class="onb-label oot-band-only">Website / social (optional)<input class="onb-input" id="ct-web" maxlength="200" inputmode="url" placeholder="e.g. instagram.com/thelanternroom" autocomplete="off"></label>' +
        '<label class="onb-label">Notes<textarea class="onb-input" id="ct-note" rows="3" maxlength="1000"></textarea></label>' +
        '<div class="onb-muted ct-hint oot-band-only">Bandmates can see this — keep fees in the gig\'s Booking contact.</div>' +
        '<div class="onb-error ct-err" role="alert" hidden></div>' +
        '<button type="button" class="onb-primary" id="contact-save-btn">Add contact</button></div>';
      doc.body.appendChild(ov);
      ov.addEventListener('click', function (e) { if (e.target === ov) win.clM('contact-modal'); });
      ov.querySelectorAll('.ct-chip').forEach(function (b) {
        b.onclick = function () {
          var inp = $('ct-role');
          if (b.getAttribute('data-other')) {
            if (roleGroup(inp.value) !== 'other') inp.value = '';
            syncChips(true); inp.focus(); return;
          }
          inp.value = b.getAttribute('data-role'); syncChips();
        };
      });
      $('ct-role').addEventListener('input', function () { syncChips(); });
      $('ct-org').addEventListener('input', renderVenues);
      $('ct-name').addEventListener('input', function () { showErr(''); });
      F.attachPhone($('ct-ph')); F.attachEmail($('ct-em'));
      $('contact-save-btn').onclick = function () { win.addContact(); };
      return ov;
    }
    function syncChips(otherChosen) {
      var v = String(($('ct-role') || {}).value || '').trim().toLowerCase(), hit = false;
      doc.querySelectorAll('#contact-modal .ct-chip[data-role]').forEach(function (b) {
        var r = b.getAttribute('data-role');
        var on = !!r && r.toLowerCase() === v; if (on) hit = true;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      var other = doc.querySelector('#contact-modal .ct-chip[data-other]');
      if (other) other.setAttribute('aria-pressed', (!hit && (v || otherChosen)) ? 'true' : 'false');
    }
    function showErr(msg) {
      var el = doc.querySelector('#contact-modal .ct-err'); if (!el) return;
      el.textContent = msg; el.hidden = !msg;
    }
    function loadVenues() {
      var names = [];
      try { var gd = win.gigDetails || {}; Object.keys(gd).forEach(function (k) { if (gd[k] && gd[k].venue) names.push(gd[k].venue); }); } catch (e) {}
      venueNames = names;
      renderVenues();
      if (!bandMode() || typeof win._ootVenuesCached !== 'function') return;
      try {
        win._ootVenuesCached().then(function (vs) {
          venueNames = names.concat((vs || []).map(function (v) { return v && v.name; }));
          renderVenues();
        }, function () {});
      } catch (e) {}
    }
    function renderVenues() {
      var box = doc.querySelector('#contact-modal .ct-venues'), inp = $('ct-org'); if (!box || !inp) return;
      var list = venueMatches(venueNames, inp.value, 4);
      box.innerHTML = list.length ? '<span>Your venues</span>' + list.map(function (n) { return '<button type="button" class="ct-venue">' + E(n) + '</button>'; }).join('') : '';
      box.querySelectorAll('.ct-venue').forEach(function (b) { b.onclick = function () { inp.value = b.textContent; renderVenues(); }; });
    }
    function fill(c) {
      sheet();
      $('ct-name').value = c.name || ''; $('ct-role').value = c.role || ''; $('ct-org').value = c.org || '';
      $('ct-ph').value = F.formatPhone(c.ph); $('ct-em').value = F.cleanEmail(c.em); $('ct-pref').value = c.pref || '';
      var note = doc.querySelector('#contact-modal .oot-em-note'); if (note) note.hidden = true;
      $('ct-web').value = c.web || ''; $('ct-note').value = c.note || '';
      syncChips(); showErr(''); loadVenues();
    }
    function mode(isEdit) {
      $('contact-modal-title').textContent = isEdit ? 'Edit contact' : 'Add contact';
      $('contact-save-btn').textContent = isEdit ? 'Save changes' : 'Add contact';
    }
    function open() {
      win.opM('contact-modal');
      var card = doc.querySelector('#contact-modal .ct-card'); if (card) card.scrollTop = 0;
    }
    win.openAddContactModal = function () { editingId = null; if (win._ootSaveForget) win._ootSaveForget('contact-modal'); fill({}); mode(false); open(); };
    // Editing: Save changes stays dimmed until something changes, and closing with changes asks first (js/oot-close.js).
    win.openEditContactModal = function (c) {
      if (!c) return; editingId = c.id; fill(c); mode(true); open();
      if (win._ootSaveWatch) win._ootSaveWatch($('contact-modal'), { save: '#contact-save-btn', what: 'contact', skip: '.ct-chip' });
    };
    win.addContact = function () {
      var n = $('ct-name').value.trim();
      if (!n) { showErr('Add a name first.'); $('ct-name').focus(); return; }
      var wasEditing = editingId != null;
      var id = wasEditing ? editingId : Date.now();
      // Save blocks only an email that is clearly not one (no @, two @s, nothing on one side); an unusual one gets the note.
      var em = F.cleanEmailInput($('ct-em'));
      if (em.problem === 'invalid') { showErr(F.EMAIL_NOTE + '. Fix it or clear it to save.'); $('ct-em').focus(); return; }
      var c = { id: id, name: n, role: $('ct-role').value.trim(), ph: F.formatPhone($('ct-ph').value), em: em.value, note: $('ct-note').value.trim() };
      // Private bands: optional fields. Older contacts without them open and save as they are (no migration).
      if (bandMode()) {
        var org = $('ct-org').value.trim(), pref = $('ct-pref').value, web = $('ct-web').value.trim();
        if (org) c.org = org.slice(0, 120);
        if (pref) c.pref = pref;
        if (web) c.web = web.slice(0, 200);
      }
      try { win._knownContactIds[String(id)] = true; } catch (e) {}   // added here: no "New contact added" banner on your own phone
      // ADD-AT-TOP: the list brings a new contact into view once it arrives (the button stays up top, so the row may be far down).
      if (!wasEditing) { justAdded = String(id); win.clearTimeout(addedT); addedT = win.setTimeout(function () { justAdded = ''; }, 15000); }
      // CONTACT-EDIT-JUMP: the card just edited is the one that stays put when the list is drawn again.
      else { justEdited = String(id); win.clearTimeout(editedT); editedT = win.setTimeout(function () { justEdited = ''; }, 15000); }
      var saved = win._ootBandWrite(function () { return win._ootBandScopedCollection('contacts').doc(String(id)).set(c); }, 'contact');
      // Private bands: like every other save, a green note once the band has it (Dec 13: Add contact showed nothing).
      if (bandMode() && win._ootAfterWrite) {
        var first = n.split(/\s+/)[0];
        win._ootAfterWrite(saved, function () { win.toast(wasEditing ? first + '\u2019s contact updated.' : first + ' added to band contacts.', { tone: 'success' }); });
      }
      editingId = null;
      if (win._ootSaveDone) win._ootSaveDone('contact-modal');   // saved: nothing left to discard
      win.clM('contact-modal');
      win.notifyBand('contacts', wasEditing ? 'Contact updated' : 'New contact added', n + (c.role ? ' — ' + c.role : ''));
    };

    // ── The list on Mates ──
    function actsHtml(c) {
      return actions(c).map(function (a) {
        var who = c.name || 'contact';
        return '<a class="ct-act ct-act-' + a.kind + (a.pref ? ' is-pref' : '') + '" href="' + E(a.href) + '" aria-label="' + E(a.label + ' ' + who + (a.pref ? ' (preferred)' : '')) + '" title="' + E(a.label + (a.pref ? ' (preferred)' : '')) + '"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICON[a.kind] + '</svg>' +
          (a.pref ? '<span class="ct-pref-tag" aria-hidden="true">Preferred</span>' : '') + '</a>';
      }).join('');
    }
    /** The same three buttons for a bandmate's own page on a tablet (js/oot-tablet-panes.js). */
    win._ootContactActs = function (name, ph, em) { return actsHtml({ name: name, ph: ph, em: em }); };
    function line(cls, html) { var d = doc.createElement('div'); d.className = 'ct-line ' + cls; d.style.cssText = 'font-size:12px;color:#e8f0ff;margin-top:6px;'; d.innerHTML = html; return d; }
    var CHEV = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><polyline points="6 9.5 12 15.5 18 9.5"/></svg>';
    var MAG = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2.4"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
    var AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#'.split('');
    var query = '', seq = [], justAdded = '', addedT = 0, justEdited = '', editedT = 0;
    /** The Contacts strip on Mates (MATES-CONTACTS-COMPACT, option A): CONTACTS and a 40px round chevron button, like
     *  the roster's ⋮ (gold while open). No role chips and no count (the bandleader, Dec 26). A band with no contacts
     *  yet still gets one line saying what Contacts is for. */
    win._ootContactsPillText = function () {
      var pill = $('contacts-pill'); if (!pill) return;
      var n = (win.contacts || []).length, open = !!$('sc-band') && $('sc-band').classList.contains('contacts-open');
      var t = pill.querySelector('.oot-expand-pill-title'); if (t && t.textContent !== 'Contacts') t.textContent = 'Contacts';
      var sub = $('contacts-pill-sub');
      if (sub) { sub.textContent = n ? '' : 'Venues, sound, booking: the people you call'; sub.hidden = !!n; }
      var chips = pill.querySelector('.cd-chips'); if (chips) chips.remove();
      var ch = pill.querySelector('.cd-chev');
      if (!ch) { ch = doc.createElement('span'); ch.className = 'cd-chev'; ch.setAttribute('aria-hidden', 'true'); ch.innerHTML = CHEV; pill.appendChild(ch); }
      if (tab()) pill.removeAttribute('aria-expanded'); else pill.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (!open && !tab()) return;   // closed: nothing to measure (it is measured as it opens)
      var el = $('contacts-list'), st = stickTop() + 'px'; if (el && el.style.getPropertyValue('--ct-stick') !== st) el.style.setProperty('--ct-stick', st);
      var az = open && $('ct-az'); if (az && !(tab() && az._fit === win.innerWidth + 'x' + win.innerHeight)) fitAz();   // a tablet's list is as tall as the screen lets it be: fitted already
    };
    /** A tablet has Contacts beside the roster, open for good (js/oot-tablet-panes.js): the list scrolls there by itself. */
    function tab() { return typeof win._ootTab === 'function' && win._ootTab(); }
    function bandBody() { return tab() ? $('contacts-list') : $('band-body'); }
    function stickTop() { if (tab()) return 0; var pill = $('contacts-pill'); return (pill && pill.offsetHeight) || 64; }
    /** Highlight what matched: the query's words where they start a word. */
    function marked(text, q) {
      var r = q ? hits(text, q) : null; text = String(text == null ? '' : text);
      if (!r) return E(text);
      var out = '', at = 0;
      r.forEach(function (x) { out += E(text.slice(at, x[0])) + '<mark class="ct-hit">' + E(text.slice(x[0], x[1])) + '</mark>'; at = x[1]; });
      return out + E(text.slice(at));
    }
    /** Scroll Mates so `y` (a point on screen) sits just under the stuck Contacts strip and search box. */
    function scrollToY(y, extra) {
      var body = bandBody(), el = $('contacts-list'); if (!body || !el) return;
      var s = el.querySelector('.ct-strip');
      var want = body.getBoundingClientRect().top + stickTop() + (s ? s.offsetHeight : 0) + (extra || 0);
      body.scrollTop = Math.max(0, body.scrollTop + y - want);
    }
    /** The A–Z fits the part of the screen below the search box: 27 letters, at most 20px each. */
    function fitAz() {
      var nav = $('ct-az'), body = bandBody(); if (!nav || !body) return;
      var b = body.getBoundingClientRect(), room = b.height - stickTop() - 56 - 24;
      var h = Math.max(11, Math.min(20, Math.floor(room / AZ.length)));
      nav._fit = b.height > 100 ? win.innerWidth + 'x' + win.innerHeight : '';   // 0: not showing yet
      nav.style.setProperty('--ct-az-h', h + 'px');
      var rail = nav.parentNode; rail.style.height = (h * AZ.length + 12) + 'px'; rail.style.marginBottom = -(h * AZ.length + 12) + 'px';
    }
    function hideBubble(ms) {
      clearTimeout(jump.t);
      jump.t = setTimeout(function () {
        var bub = $('ct-az-bubble'), nav = $('ct-az');
        if (bub) bub.hidden = true;
        if (nav) [].forEach.call(nav.children, function (b) { b.classList.remove('is-on'); });
      }, ms);
    }
    function jump(L, btn, holding) {
      // One plain list (the bandleader, Dec 27): no letter headings in it; a letter goes to its first contact.
      var first = $('contacts-list') && $('contacts-list').querySelector('[data-contact-id][data-letter="' + L + '"]'); if (!first) return;
      scrollToY(first.getBoundingClientRect().top, 8);
      // AZ-LANDS (Dec 28): a list still gliding from a flick can carry on past the letter's place, so it is put right over the next
      // few frames, until another letter or a touch on the list takes over.
      var body = bandBody(), turn = jump.turn = (jump.turn || 0) + 1, frames = 0;
      var stop = function (e) { if (!(e.target.closest && e.target.closest('#ct-az'))) jump.turn++; };
      ['touchstart', 'wheel'].forEach(function (k) { body.addEventListener(k, stop, { once: true, passive: true }); });
      (function settle() {
        if (jump.turn !== turn || !first.isConnected || ++frames > 10) { ['touchstart', 'wheel'].forEach(function (k) { body.removeEventListener(k, stop); }); return; }
        scrollToY(first.getBoundingClientRect().top, 8);
        win.requestAnimationFrame(settle);
      })();
      var nav = $('ct-az');
      if (nav) [].forEach.call(nav.children, function (b) { b.classList.toggle('is-on', b === btn); });
      // The letter, big, beside the thumb while it's down (and for a moment after a tap).
      var bub = $('ct-az-bubble');
      if (!bub) { bub = doc.createElement('div'); bub.id = 'ct-az-bubble'; bub.className = 'ct-az-bubble'; bub.setAttribute('aria-hidden', 'true'); doc.body.appendChild(bub); }
      bub.textContent = L; bub.hidden = false;
      if (btn) { var r = btn.getBoundingClientRect(); bub.style.top = Math.round(r.top + r.height / 2 - 30) + 'px'; }
      clearTimeout(jump.t);
      if (!holding) hideBubble(900);
    }
    function azNav(have) {
      var rail = doc.createElement('div'); rail.className = 'ct-az-rail';
      var nav = doc.createElement('nav'); nav.id = 'ct-az'; nav.setAttribute('aria-label', 'Jump to a letter');
      nav.innerHTML = AZ.map(function (L) {
        return '<button type="button" data-l="' + L + '"' + (have[L] ? '' : ' disabled') + ' aria-label="' + (L === '#' ? 'Jump to numbers and symbols' : 'Jump to ' + L) + '">' + L + '</button>';
      }).join('');
      // Tap a letter, or slide a thumb down the index: the list follows the letter under it.
      var down = false, last = '';
      function at(e) {
        var b = doc.elementFromPoint(e.clientX, e.clientY); b = b && b.closest ? b.closest('#ct-az button') : null;
        if (b && !b.disabled && b.getAttribute('data-l') !== last) { last = b.getAttribute('data-l'); jump(last, b, true); }
      }
      nav.addEventListener('pointerdown', function (e) { down = true; last = ''; try { nav.setPointerCapture(e.pointerId); } catch (x) {} at(e); e.preventDefault(); });
      nav.addEventListener('pointermove', function (e) { if (down) at(e); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (k) { nav.addEventListener(k, function () { if (down) hideBubble(700); down = false; }); });
      // The keyboard (Enter / Space on a letter) has no pointer.
      nav.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('button'); if (b && e.detail === 0) jump(b.getAttribute('data-l'), b); });
      rail.appendChild(nav);
      return rail;
    }
    /** Show the contacts that match the search (name matches first), or all of them A to Z. */
    function applyQuery(scroll) {
      var el = $('contacts-list'); if (!el) return;
      var q = query.trim(), shown = 0, named = [], others = [];
      seq.forEach(function (node) {
        var kind = matchKind(node._ct, q);
        node.hidden = !kind;
        var nm = node.querySelector('.ct-name'), sb = node.querySelector('.ct-sub');
        if (nm) nm.innerHTML = marked(node._ct.name || '', kind ? q : '');
        if (sb) sb.innerHTML = marked([node._ct.role, node._ct.org].filter(Boolean).join(' \u00b7 '), kind ? q : '');
        if (kind) { shown++; (kind === 'name' ? named : others).push(node); }
      });
      // Searching: name matches first, then role, venue, email or phone matches. Not searching: back to A to Z.
      (q ? named.concat(others) : seq).forEach(function (node) { el.appendChild(node); });
      var found = el.querySelector('.ct-found');
      if (found) { found.hidden = !q; found.textContent = !q ? '' : shown ? shown + (shown === 1 ? ' contact matches' : ' contacts match') + ' \u201c' + q + '\u201d' : 'No contacts match \u201c' + q + '\u201d.'; }
      var x = el.querySelector('.ct-search-x'); if (x) x.hidden = !q;
      var rail = el.querySelector('.ct-az-rail'); if (rail) rail.hidden = !!q;
      el.classList.toggle('has-az', !!rail && !q);
      // A search from far down the list: bring the results up under the search box.
      if (scroll && tab()) el.scrollTop = 0;
      else if (scroll) { var body = bandBody(), pill = $('contacts-pill'); if (body && pill) { var d = el.getBoundingClientRect().top - (body.getBoundingClientRect().top + stickTop()); if (d < 0) body.scrollTop = Math.max(0, body.scrollTop + d); } }
    }
    function searchBox() {
      var s = doc.createElement('div'); s.className = 'ct-search'; s.setAttribute('role', 'search');
      s.innerHTML = '<span class="ct-search-ico">' + MAG + '</span><input id="ct-search-input" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Search contacts" placeholder="Search contacts">' +
        '<button type="button" class="ct-search-x" aria-label="Clear search" hidden>\u00d7</button>';
      var inp = s.querySelector('input'); inp.value = query;
      inp.addEventListener('input', function () { query = inp.value; applyQuery(true); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Escape' && inp.value) { e.preventDefault(); e.stopPropagation(); inp.value = ''; query = ''; applyQuery(); } else if (e.key === 'Enter') inp.blur(); });
      s.querySelector('.ct-search-x').addEventListener('click', function (e) { e.stopPropagation(); inp.value = ''; query = ''; applyQuery(); inp.focus(); });
      // The wrap is what sticks: a solid strip of the list's own colour, so no card shows round the box's corners.
      var w = doc.createElement('div'); w.className = 'ct-strip ct-search-wrap'; w.appendChild(s);
      return w;
    }
    /** ADD-AT-TOP (the bandleader, Dec 26: "the add contacts button needs to be and remain at the top no matter how many
     *  contacts you have"): + Add contact moves from the foot of the list into the strip that sticks under CONTACTS.
     *  Under SEARCH_FROM contacts it is a full-width row; from SEARCH_FROM a compact "+ Add" beside the search box. The
     *  one #contacts-add-btn from index.html is moved here, so there is never a second one at the bottom. */
    function addInto(strip, compact) {
      var wrap = $('contacts-add-btn'); if (!wrap) return strip;
      var b = wrap.querySelector('button'), head = tab() && doc.querySelector('#contacts-pane .cp-head');
      if (head) { compact = false; strip = strip || head; }   // beside the word Contacts
      if (b) { b.textContent = compact ? '+ Add' : '+ Add contact'; b.setAttribute('aria-label', 'Add contact'); }
      wrap.classList.toggle('is-compact', !!compact);
      (head || strip).appendChild(wrap);
      return strip;
    }
    function addStrip() { if (tab()) { addInto(null, false); return doc.createDocumentFragment(); } var w = doc.createElement('div'); w.className = 'ct-strip ct-add-only'; return addInto(w, false); }
    /** A contact just added on this phone: scroll it into view below the strip (the list may be long). */
    function showJustAdded() {
      if (!justAdded) return;
      var el = $('contacts-list'), body = bandBody(); if (!el || !body) return;
      var card = el.querySelector('[data-contact-id="' + justAdded + '"]'); if (!card) return;
      justAdded = '';
      win.setTimeout(function () {
        var s = el.querySelector('.ct-strip'), b = body.getBoundingClientRect(), r = card.getBoundingClientRect();
        var top = b.top + stickTop() + (s ? s.offsetHeight : 0) + 8, bottom = b.bottom - 8;
        if (r.top >= top && r.bottom <= bottom) return;
        body.scrollTop = Math.max(0, body.scrollTop + r.top - top);
      }, 60);
    }
    /** CONTACT-EDIT-JUMP: drawing the list again keeps your place. Before the list is emptied, note one card you can see
     *  (the one just saved here, else the first on screen below the strip); once drawn, put that card back where it was. */
    function holdPlace(el) {
      var body = bandBody(); if (!body || !body.clientHeight) return function () {};
      var b = body.getBoundingClientRect(), strip = el.querySelector('.ct-strip'), top = strip ? strip.getBoundingClientRect().bottom : b.top;
      var was = body.scrollTop, held = null, find = function (id) { return Array.prototype.filter.call(el.querySelectorAll('[data-contact-id]'), function (n) { return n.getAttribute('data-contact-id') === id; })[0]; };
      var seen = seq.filter(function (n) { if (n.hidden) return false; var h = (n.firstChild || n).getBoundingClientRect(); return h.height && h.top >= top - 1 && h.top < b.bottom; });
      var mine = justEdited && seen.filter(function (n) { return n.getAttribute('data-contact-id') === justEdited; })[0];
      if (mine) seen = [mine].concat(seen);
      held = seen.map(function (n) { return { id: n.getAttribute('data-contact-id'), y: n.getBoundingClientRect().top }; });
      return function () {
        body.scrollTop = was;
        for (var i = 0; i < held.length; i++) {   // the first one still in the list (a deleted card can't hold the place)
          var n = find(held[i].id);
          if (n && !n.hidden) { body.scrollTop = Math.max(0, body.scrollTop + n.getBoundingClientRect().top - held[i].y); return; }
        }
      };
    }
    // TAP-SPEED: the list is drawn when it can be seen, and only when something in it has changed. Every tab change used to
    // draw the whole list again (two or three times into Mates), closed and on a hidden tab. With no contacts it is
    // cleared at once wherever we are: another band's contacts never wait in it.
    var drawn = '', due = 0;
    function seen() { var sc = $('sc-band'); return !sc || (sc.classList.contains('on') && (tab() || sc.classList.contains('contacts-open'))); }
    function face() {
      var st = win.cardStates || {}, list = win.contacts || [];
      return JSON.stringify([tab(), !!$('contacts-pane'), bandMode(), bandMode() && win._ootBandIdNow ? win._ootBandIdNow() : '', list, list.filter(function (c) { return st['ct_' + c.id] === false; }).map(function (c) { return c.id; })]);
    }
    win.rContacts = function (now) {
      var el = $('contacts-list'), sc = $('sc-band'); if (!el) return;
      var on = !sc || sc.classList.contains('on'), open = !sc || tab() || sc.classList.contains('contacts-open');
      if (now !== true && !(on && open) && (win.contacts || []).length) {
        if (on && !due) due = win.setTimeout(function () { due = 0; if (sc.classList.contains('on')) win.rContacts(true); }, 400);   // Mates is showing, Contacts closed: ready before it is opened
        return;
      }
      var f = face();
      if (f === drawn && el.firstChild && !justAdded && !justEdited) return;
      draw(); drawn = f;
    };
    function draw() {
      var el = $('contacts-list'); if (!el) return;
      var open = seen(), putBack = open ? holdPlace(el) : function () {};   // drawn while closed: nothing to measure until it opens (_ootContactsPillText)
      var contacts = win.contacts || [], cardStates = win.cardStates || (win.cardStates = {});
      win._ootContactsPillText();
      // Typing in the search box survives a new contact arriving or a row opening (both draw the list again).
      var act = doc.activeElement, typing = act && act.id === 'ct-search-input', caret = typing ? act.selectionStart : 0;
      var keep = $('contacts-add-btn'); if (keep && el.contains(keep)) el.parentNode.insertBefore(keep, el.nextSibling);   // not wiped with the list
      el.innerHTML = ''; seq = [];
      el.classList.remove('has-az');
      if (open) el.style.setProperty('--ct-stick', stickTop() + 'px');
      if (!contacts.length) {
        query = '';
        el.appendChild(addStrip());
        el.insertAdjacentHTML('beforeend', bandMode()
          ? '<div class="oot-first" data-contacts-state="empty"><b>No contacts yet.</b> Venues, sound techs, promoters — people you call. Contacts don\'t join the band; to add a bandmate, use <b>Mates ⋮ → Invitations</b>. Tap <b>+ Add contact</b> to save one.</div>'
          : '<div style="color:#aaa;font-style:italic;padding:8px;font-size:13px;">No contacts yet.</div>');
        return;
      }
      var list = sorted(contacts), n = list.length, many = n >= AZ_FROM;
      if (justAdded && list.some(function (c) { return String(c.id) === justAdded; })) query = '';   // a search would hide it
      if (n < SEARCH_FROM) { query = ''; el.appendChild(addStrip()); }
      else {
        el.appendChild(addInto(searchBox(), true));
        var found = doc.createElement('div'); found.className = 'ct-found'; found.setAttribute('role', 'status'); found.hidden = true; el.appendChild(found);
      }
      if (many) { var have = {}; list.forEach(function (c) { have[letterOf(c.name)] = 1; }); el.appendChild(azNav(have)); }
      list.forEach(function (c) {
        if (cardStates['ct_' + c.id] === undefined) cardStates['ct_' + c.id] = true; // collapsed
        var isOpen = !cardStates['ct_' + c.id];
        var card = doc.createElement('div');
        card.className = 'mc'; card.setAttribute('data-contact-id', String(c.id)); card.setAttribute('data-role-group', roleGroup(c.role) || 'other'); card.setAttribute('data-letter', letterOf(c.name));
        card.style.cssText = 'padding:0;overflow:hidden;margin-bottom:8px;';
        var header = doc.createElement('div');
        header.style.cssText = 'display:flex;align-items:center;padding:10px 12px;cursor:pointer;gap:8px;';
        var sub = [c.role, c.org].filter(Boolean).join(' · ');
        header.innerHTML = '<div class="ct-id"><span class="ct-name" style="font-size:14px;font-weight:600;color:#e8f0ff;">' + E(c.name || '') + '</span>' +
          (sub ? '<span class="ct-sub" style="font-size:11.5px;color:#f5c518;font-family:Russo One,sans-serif;">' + E(sub) + '</span>' : '') + '</div>' +
          '<div class="ct-acts">' + actsHtml(c) + '</div>';
        header.setAttribute('data-cid2', c.id);
        header.querySelectorAll('.ct-act').forEach(function (a) { a.addEventListener('click', function (e) { e.stopPropagation(); }); });
        header.onclick = function () {
          var id = this.getAttribute('data-cid2'), willOpen = !!cardStates['ct_' + id];
          cardStates['ct_' + id] = !cardStates['ct_' + id];
          win.rContacts();
          if (willOpen && typeof win._scrollBandContactDetailIntoView === 'function') win._scrollBandContactDetailIntoView(id);
        };
        card.appendChild(header);
        if (isOpen) {
          var detail = doc.createElement('div');
          detail.style.cssText = 'padding:0 12px 12px;border-top:1px solid #0d1f3a;';
          var d = telDigits(c.ph), w = webHref(c.web), phShown = F.formatPhone(c.ph), emShown = F.cleanEmail(c.em);
          if (phShown) detail.appendChild(line('ct-ph-line', '📞 ' + (d ? '<a href="tel:' + E(d) + '">' + E(phShown) + '</a>' : E(phShown))));
          if (emShown) {
            var emL = line('ct-em-line', '✉️ ' + (F.emailProblem(emShown) !== 'invalid' ? '<a href="mailto:' + E(emShown) + '">' + E(emShown) + '</a>' : E(emShown)));
            // Copy (Rich, Dec 10): the email link hands off to Gmail, whose ← goes to its inbox, not back here. Copying the
            // address keeps him in the app (EMAIL-HANDOFF-BACK).
            var cp = doc.createElement('button'); cp.type = 'button'; cp.className = 'ct-copy-em'; cp.textContent = 'Copy';
            cp.setAttribute('aria-label', 'Copy ' + emShown);
            cp.style.cssText = 'margin-left:8px;padding:4px 10px;min-height:32px;border-radius:999px;border:1px solid rgba(74,158,255,.5);background:transparent;color:inherit;font-size:12px;font-weight:600;cursor:pointer;';
            cp.addEventListener('click', (function (addr) { return function (e) {
              e.stopPropagation();
              var ok = function () { win.toast('Email address copied', { tone: 'success' }); };
              var show = function () { win.toast(addr, { duration: 6000 }); };
              try { if (win.navigator.clipboard && win.navigator.clipboard.writeText) win.navigator.clipboard.writeText(addr).then(ok, show); else show(); } catch (x) { show(); }
            }; })(emShown));
            emL.appendChild(cp);
            detail.appendChild(emL);
          }
          if (c.org) detail.appendChild(line('ct-org-line', '🏢 ' + E(c.org)));
          if (c.web) detail.appendChild(line('ct-web-line', '🔗 ' + (w ? '<a href="' + E(w) + '" target="_blank" rel="noopener noreferrer">' + E(c.web) + '</a>' : E(c.web))));
          if (c.pref && PREF_WORD[c.pref]) { var pr = line('ct-pref-line', 'Prefers: ' + PREF_WORD[c.pref]); pr.style.color = '#06d6a0'; detail.appendChild(pr); }
          if (c.note) { var n = line('ct-note-line', E(c.note)); n.style.cssText = 'font-size:11px;color:#aaa;margin-top:6px;white-space:pre-wrap;'; detail.appendChild(n); }
          // One ⋮ for the contact's actions (Edit, Delete).
          var row = doc.createElement('div'); row.className = 'oot-contact-actions';
          row.appendChild(win._ootPopKebab('Contact options: ' + (c.name || ''), (function (contact) { return function (btn) {
            win._ootPopMenu(btn, 'ct-' + contact.id, [
              { label: '✎ Edit contact', cls: 'oot-contact-edit', fn: function () { win.openEditContactModal(contact); } },
              (bandMode() && !win._ootIsBandAdmin()) ? null : { label: '🗑 Delete contact…', cls: 'oot-contact-delete', danger: true, fn: function () {
                win.appConfirm({ title: 'Delete ' + (contact.name || 'this contact') + '?', message: 'Remove "' + (contact.name || 'this contact') + '"' + (contact.role ? ' (' + contact.role + ')' : '') + ' from the band\'s contacts? This can\'t be undone.', okLabel: 'Delete', cancelLabel: 'Keep it' }).then(function (ok) {
                  if (!ok) return;
                  var p = win._ootBandWrite(function () { return win._ootBandScopedCollection('contacts').doc(String(contact.id)).delete(); }, 'contact');
                  win._ootAfterWrite(p, function () { win.toast((contact.name || 'Contact') + ' deleted', { tone: 'success' }); });
                });
              } }
            ], { title: 'Contact options', sub: (contact.name || 'Contact') + (contact.role ? ' · ' + contact.role : '') });
          }; })(c)));
          detail.appendChild(row);
          card.appendChild(detail);
        }
        card._ct = c;
        el.appendChild(card); seq.push(card);
      });
      applyQuery();
      if (many && open) fitAz();
      putBack();
      if (typing) { var inp = $('ct-search-input'); if (inp) { try { inp.focus({ preventScroll: true }); inp.setSelectionRange(caret, caret); } catch (e) {} } }
      showJustAdded();
    }
    win.addEventListener('resize', function () { if ($('ct-az') && seen()) fitAz(); });

    // ── Pick from Contacts: Edit gig's Booking contact, and a Day-of contact field where a sheet has one ──
    function openPicker(input) {
      var list = (win.contacts || []).slice().sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
      var ov = $('oot-ct-pick'); if (ov) ov.remove();
      ov = doc.createElement('div'); ov.id = 'oot-ct-pick'; ov.className = 'oot-sheet-ov';
      ov.innerHTML = '<div class="onb-card oot-sheet-card" role="dialog" aria-modal="true" aria-labelledby="oot-ct-pick-t"><div style="display:flex;align-items:center;gap:8px;"><div class="onb-brand" id="oot-ct-pick-t" style="flex:1;margin:0">Pick from Contacts</div>' + window._ootCloseHtml({ cls: 'inv-close ct-pick-close' }) + '</div>' +
        (list.length ? list.map(function (c, i) {
          var sub = [c.role, c.org, c.ph || c.em].filter(Boolean).join(' · ');
          return '<button type="button" class="onb-secondary ct-pick-row" data-i="' + i + '">' + E(c.name || '') + (sub ? '<span>' + E(sub) + '</span>' : '') + '</button>';
        }).join('') : '<div class="onb-muted">No contacts yet. Add them in Mates → Contacts, then pick one here.</div>') +
        '</div>';
      doc.body.appendChild(ov);
      var close = function () { ov.remove(); };
      ov.querySelector('.ct-pick-close').onclick = close;
      ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
      ov.querySelectorAll('.ct-pick-row').forEach(function (b) {
        b.onclick = function () {
          input.value = pickLine(list[+b.getAttribute('data-i')]);
          input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
          close(); try { input.focus({ preventScroll: true }); } catch (e) {}
        };
      });
    }
    function decorate() {
      ['#gd-contact', '#oot-gc .gc-f[data-k="dayContact"]'].forEach(function (sel) {
        var input = doc.querySelector(sel);
        if (!input || input.getAttribute('data-ct-pick')) return;
        input.setAttribute('data-ct-pick', '1');
        var b = doc.createElement('button');
        b.type = 'button'; b.className = 'ct-pick-btn'; b.textContent = '👥 Pick from Contacts';
        b.setAttribute('aria-label', 'Pick ' + (sel === '#gd-contact' ? 'the booking contact' : 'the day-of contact') + ' from Contacts');
        b.onclick = function (e) { e.preventDefault(); openPicker(input); };
        // After the field (or after its label when the field sits inside one).
        // A US number typed into the line gets the same format when the field is left.
        input.addEventListener('blur', function () { var f = F.formatPhonesInText(input.value); if (f !== input.value) { input.value = f; input.dispatchEvent(new Event('input', { bubbles: true })); } });
        var after = input.parentNode && input.parentNode.tagName === 'LABEL' ? input.parentNode : input;
        after.parentNode.insertBefore(b, after.nextSibling);
      });
    }
    var queued = false;
    function start() {
      addStyle();
      decorate();
      if (typeof win.MutationObserver === 'function') {
        new win.MutationObserver(function () {
          if (queued) return; queued = true;
          win.requestAnimationFrame(function () { queued = false; decorate(); });
        }).observe(doc.body, { childList: true, subtree: true });
      }
    }
    if (doc.body) start(); else doc.addEventListener('DOMContentLoaded', start);
  }

  return { ROLES: ROLES, roleGroup: roleGroup, actions: actions, webHref: webHref, pickLine: pickLine, venueMatches: venueMatches,
    SEARCH_FROM: SEARCH_FROM, AZ_FROM: AZ_FROM, sorted: sorted, letterOf: letterOf, hits: hits, matchKind: matchKind, install: install };
});
