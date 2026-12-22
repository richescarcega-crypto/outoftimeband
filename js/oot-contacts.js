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
 * so a role typed before the chips (or one of the band's own) still shows and stays editable. The list can be filtered
 * by role; any role is placed in a chip's group by a few keywords (roleGroup), the rest are Other.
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
  function groupLabel(k) {
    for (var i = 0; i < ROLES.length; i++) if (ROLES[i].k === k) return ROLES[i].label;
    return 'Other';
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
    '#contact-modal.ov{align-items:flex-end;padding:12px;}',
    '#contact-modal .ct-card{position:relative;max-height:calc(100dvh - 24px);overflow-y:auto;overscroll-behavior:contain;padding:16px 16px calc(18px + env(safe-area-inset-bottom));}',
    '#contact-modal .ct-card > .ct-top{margin:0 0 6px;}',
    '#contact-modal .onb-label{margin-top:14px;}',
    '#contact-modal .onb-label > :is(input,select,textarea){width:100%;box-sizing:border-box;}',
    '#contact-modal textarea.onb-input{resize:vertical;min-height:76px;line-height:1.4;}',
    '#contact-modal .ct-chips,#contact-modal .ct-venues{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;}',
    '#contact-modal .ct-chip,#contacts-list .ct-filter button{min-height:40px;padding:8px 12px;border-radius:999px;border:1.5px solid var(--sh-secondary-line,rgba(169,201,242,.75));background:transparent;color:var(--sh-secondary-ink,#e6f0ff);font:600 14px/1.2 "Exo 2",system-ui,sans-serif;cursor:pointer;touch-action:manipulation;}',
    '#contact-modal .ct-chip[aria-pressed="true"],#contacts-list .ct-filter button[aria-pressed="true"]{background:var(--sh-icon,#8fb6e6);border-color:var(--sh-icon,#8fb6e6);color:var(--sh-bg,#13305f);font-weight:700;}',
    '#contact-modal .ct-venues:empty{display:none;}',
    '#contact-modal .ct-venues > span{flex-basis:100%;font-size:12.5px;color:var(--sh-muted,#c3d3ec);}',
    '#contact-modal .ct-venue{min-height:36px;padding:6px 12px;border-radius:10px;border:1px dashed var(--sh-secondary-line,rgba(169,201,242,.75));background:transparent;color:var(--sh-secondary-ink,#e6f0ff);font:600 14px/1.2 "Exo 2",system-ui,sans-serif;cursor:pointer;}',
    '#contact-modal .ct-hint{margin:14px 0 0;font-size:13.5px;}',
    '#contact-modal #contact-save-btn{margin-top:16px;min-height:48px;font-size:16px;}',
    'body:not(.oot-band-mode) #contact-modal .oot-band-only{display:none !important;}',
    /* The list: name and role on the left, call / text / email on the right; a role filter above. */
    '#contacts-list .ct-filter{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:0 2px 10px;font:600 13px "Exo 2",sans-serif;color:#a9c9f2;}',
    '#contacts-list .ct-filter-pick{min-height:40px;max-width:60%;padding:6px 30px 6px 12px;border-radius:10px;border:1px solid rgba(169,201,242,.45);background:#101e34;color:#e6f0ff;font:600 14px "Exo 2",sans-serif;}',
    'body.light #contacts-list .ct-filter{color:#41639a;} body.light #contacts-list .ct-filter-pick{background:#fff;color:#12346e;border-color:#9fb6d8;}',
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
    'body.light #contacts-list .ct-filter button{border-color:#5b7fb6;color:#12346e;}',
    'body.light #contacts-list .ct-filter button[aria-pressed="true"]{background:#143c84;border-color:#143c84;color:#fff;}',
    '#contacts-list .ct-line a{color:inherit;text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(169,201,242,.5);}',
    '#contacts-list .ct-empty-filter{padding:8px;font-size:13px;opacity:.85;}',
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
    var editingId = null, filterKey = 'all', venueNames = [];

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
    function line(cls, html) { var d = doc.createElement('div'); d.className = 'ct-line ' + cls; d.style.cssText = 'font-size:12px;color:#e8f0ff;margin-top:6px;'; d.innerHTML = html; return d; }
    /** The Contacts card on Mates (request 272, option C): CONTACTS, how many, and up to two of their roles as chips
     *  ("+N" for the rest), so a bandleader sees who's inside before opening it. Open: the count and "tap to close". */
    win._ootContactsPillText = function () {
      var pill = $('contacts-pill'); if (!pill) return;
      var list = win.contacts || [], n = list.length, open = !!$('sc-band') && $('sc-band').classList.contains('contacts-open');
      var t = pill.querySelector('.oot-expand-pill-title'); if (t) t.textContent = 'Contacts';
      var sub = $('contacts-pill-sub');
      if (sub) sub.textContent = !n ? (open ? 'Tap to close' : 'Venues, sound, booking: the people you call') : n + (n === 1 ? ' contact' : ' contacts') + (open ? ' · tap to close' : '');
      var roles = [], seen = {};
      list.forEach(function (c) { var r = String(c.role || '').trim(); var k = r.toLowerCase(); if (r && !seen[k]) { seen[k] = 1; roles.push(r); } });
      var chips = pill.querySelector('.cd-chips');
      if (!roles.length) { if (chips) chips.remove(); return; }
      if (!chips) { chips = doc.createElement('div'); chips.className = 'cd-chips'; chips.setAttribute('aria-hidden', 'true'); if (sub) sub.parentNode.appendChild(chips); else return; }
      chips.innerHTML = roles.slice(0, 2).map(function (r) { return '<span>' + E(r) + '</span>'; }).join('') + (roles.length > 2 ? '<span>+' + (roles.length - 2) + '</span>' : '');
    };
    win.rContacts = function () {
      var el = $('contacts-list'); if (!el) return;
      var contacts = win.contacts || [], cardStates = win.cardStates || (win.cardStates = {});
      win._ootContactsPillText();
      el.innerHTML = '';
      if (!contacts.length) {
        el.innerHTML = bandMode()
          ? '<div class="oot-first" data-contacts-state="empty"><b>No contacts yet.</b> Venues, sound techs, promoters — people you call. Contacts don\'t join the band; to add a bandmate, use <b>Mates ⋮ → Invite a musician</b>. Tap <b>+ Add contact</b> to save one.</div>'
          : '<div style="color:#aaa;font-style:italic;padding:8px;font-size:13px;">No contacts yet.</div>';
        return;
      }
      // Role filter: only when the contacts fall in two or more groups.
      var counts = {}, order = ROLES.map(function (r) { return r.k; }).concat('other');
      contacts.forEach(function (c) { var k = roleGroup(c.role) || 'other'; counts[k] = (counts[k] || 0) + 1; });
      var present = order.filter(function (k) { return counts[k]; });
      if (filterKey !== 'all' && !counts[filterKey]) filterKey = 'all';
      if (present.length >= 2) {
        // Dec 10 (Rich): a row of role pills made the list busy. One quiet "Show" picker instead (the phone's own list).
        var bar = doc.createElement('label'); bar.className = 'ct-filter';
        bar.innerHTML = '<span>Show</span><select class="ct-filter-pick" aria-label="Show contacts by role">' +
          [['all', 'All', contacts.length]].concat(present.map(function (k) { return [k, groupLabel(k), counts[k]]; })).map(function (f) {
            return '<option value="' + f[0] + '"' + (filterKey === f[0] ? ' selected' : '') + '>' + E(f[1]) + ' (' + f[2] + ')</option>';
          }).join('') + '</select>';
        bar.querySelector('select').onchange = function () { filterKey = this.value; win.rContacts(); };
        el.appendChild(bar);
      } else filterKey = 'all';
      contacts.forEach(function (c) {
        if (filterKey !== 'all' && (roleGroup(c.role) || 'other') !== filterKey) return;
        if (cardStates['ct_' + c.id] === undefined) cardStates['ct_' + c.id] = true; // collapsed
        var isOpen = !cardStates['ct_' + c.id];
        var card = doc.createElement('div');
        card.className = 'mc'; card.setAttribute('data-contact-id', String(c.id)); card.setAttribute('data-role-group', roleGroup(c.role) || 'other');
        card.style.cssText = 'padding:0;overflow:hidden;margin-bottom:8px;';
        var header = doc.createElement('div');
        header.style.cssText = 'display:flex;align-items:center;padding:10px 12px;cursor:pointer;gap:8px;';
        var sub = [c.role, c.org].filter(Boolean).join(' · ');
        header.innerHTML = '<div class="ct-id"><span style="font-size:14px;font-weight:600;color:#e8f0ff;">' + E(c.name || '') + '</span>' +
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
        el.appendChild(card);
      });
      if (filterKey !== 'all' && !el.querySelector('[data-contact-id]')) el.insertAdjacentHTML('beforeend', '<div class="ct-empty-filter">No contacts with this role.</div>');
    };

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

  return { ROLES: ROLES, roleGroup: roleGroup, actions: actions, webHref: webHref, pickLine: pickLine, venueMatches: venueMatches, install: install };
});
