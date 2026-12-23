/**
 * OOT_CONTACT_FORMAT — one place for how phone numbers and email addresses are typed, cleaned and shown
 * (bandleader's Galaxy review, Dec 10: "5555550142" stayed unformatted; a dictated email flashed right, then became
 * "Marcus Dot sample@example.test").
 *
 * Phones: US numbers format as you type, "(555) 555-0142"; a 1-prefixed 11-digit number is the same number, saved
 * as "(555) 555-0142". A number that starts with + (international) or has letters (an "ext") is left as typed, and so is
 * any other length, except a 7-digit local number, shown "555-0100". What's saved is the display string; tel: and sms:
 * links always use the digits (telDigits).
 *
 * Emails: cleanEmail turns dictation back into an address — " dot " → ".", " at " → "@" (only when there is no @),
 * " underscore " → "_", " dash " / " hyphen " → "-", no spaces, lower case, no trailing full stop.
 * emailProblem says whether what's left is clearly not an address (blocks Save) or only looks unusual (a note).
 *
 * attachPhone / attachEmail wire an <input>: the right keyboard and autofill, format as you type (keeping the cursor
 * after the same digit), and the cleanup on blur. Saved records are never bulk-rewritten: a stored "5555550142"
 * shows formatted and is saved formatted the next time someone saves that contact.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_CONTACT_FORMAT = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function digitsOf(s) { return String(s == null ? '' : s).replace(/\D/g, ''); }
  /** Digits for tel: / sms:, keeping a leading + for international numbers. */
  function telDigits(s) {
    var t = String(s == null ? '' : s).trim();
    return (t.charAt(0) === '+' ? '+' : '') + digitsOf(t);
  }
  /** A phone number we format: only digits and ( ) - . spaces, not starting with +. */
  function formattable(t) { return /^[\d\s().-]+$/.test(t) && t.charAt(0) !== '+'; }
  function ten(d) { return '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6); }

  /** The saved / shown form of a phone number (see the header). */
  function formatPhone(s) {
    var t = String(s == null ? '' : s).trim();
    if (!t || !formattable(t)) return t;
    var d = digitsOf(t);
    if (d.length === 10) return ten(d);
    if (d.length === 11 && d.charAt(0) === '1') return ten(d.slice(1));
    if (d.length === 7) return d.slice(0, 3) + '-' + d.slice(3);
    // Another length: as typed, unless it's our own half-formatted "(555) 55" — then just the digits.
    return /^\(\d/.test(t) ? d : t;
  }

  /** The phone box while typing: partial US formatting, "(555) 555-01"; "1 (555) 555-0142" for a leading 1. */
  function phoneAsYouType(s) {
    var t = String(s == null ? '' : s);
    if (!t.trim() || !formattable(t.trim())) return t;
    // PHONE-FORMAT-FLIP: someone typing "555-01" is writing a 7-digit local number; leave it as they write it rather
    // than flash "(555) 01" as if it were an area code. A second separator ("555-555-") means a 10-digit number.
    if (/^\d{3}[-.]\d{0,4}$/.test(t.trim())) return t.trim();
    var d = digitsOf(t), lead = '';
    if (d.charAt(0) === '1' && d.length > 1) { lead = '1 '; d = d.slice(1); if (d.length > 10) return digitsOf(t); }
    else if (d.length > 10) return d;
    if (!d.length) return lead ? '1' : t;
    if (d.length <= 3) return lead + d;   // no "(555)" yet: the next key says whether it's an area code (PHONE-FORMAT-FLIP)
    if (d.length <= 6) return lead + '(' + d.slice(0, 3) + ') ' + d.slice(3);
    return lead + '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6);
  }
  /** Where the cursor goes in `formatted` so it sits after the same number of digits as before. */
  function caretAfterDigits(formatted, nDigits) {
    if (nDigits <= 0) { var m = /\d/.exec(formatted); return m ? m.index : formatted.length; }
    var seen = 0;
    for (var i = 0; i < formatted.length; i++) if (/\d/.test(formatted.charAt(i)) && ++seen === nDigits) return i + 1;
    return formatted.length;
  }

  /** Dictated or typed email → an address (see the header). */
  function cleanEmail(s) {
    var t = String(s == null ? '' : s).trim().replace(/^mailto:/i, '');
    if (!t) return '';
    if (t.indexOf('@') < 0) {
      var i = t.toLowerCase().lastIndexOf(' at ');
      if (i > 0) t = t.slice(0, i) + '@' + t.slice(i + 4);
    }
    t = t.replace(/\s+dot\s+/gi, '.').replace(/\s+underscore\s+/gi, '_').replace(/\s+(?:dash|hyphen)\s+/gi, '-');
    t = t.replace(/\s+/g, '').toLowerCase().replace(/[.,;:]+$/, '');
    return t;
  }
  /** '' when the address looks fine; 'invalid' when clearly not one (blocks Save); 'odd' when it only looks unusual. */
  function emailProblem(s) {
    var t = String(s == null ? '' : s);
    if (!t) return '';
    var parts = t.split('@');
    if (parts.length !== 2 || !parts[0] || !parts[1] || /\s/.test(t)) return 'invalid';
    if (!/^[^@]+@[^@.]+(\.[^@.]+)*\.[a-z]{2,}$/i.test(t) || /\.\./.test(t)) return 'odd';
    return '';
  }
  /** Free text such as a gig's "Name · phone · email": US numbers inside it get the same format, the rest is untouched. */
  function formatPhonesInText(s) {
    return String(s == null ? '' : s).replace(/(^|[^\d+])((?:1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4})(?!\d)/g, function (m, pre, ph) { return pre + formatPhone(ph); });
  }
  var EMAIL_NOTE = "That doesn't look like an email address";

  /** Wire a phone <input>: keyboard, autofill, format as you type, final form on blur. */
  function attachPhone(input) {
    if (!input || input.getAttribute('data-oot-phone')) return input;
    input.setAttribute('data-oot-phone', '1');
    input.type = 'tel'; input.setAttribute('inputmode', 'tel'); input.setAttribute('autocomplete', 'tel');
    var prev = input.value;
    input.addEventListener('input', function (e) {
      var v = input.value, pos = input.selectionStart == null ? v.length : input.selectionStart;
      var before = digitsOf(v.slice(0, pos)).length;
      // Backspace over a ")" or "-" we added: remove the digit before it instead, or the cursor would be stuck.
      if (e && e.inputType === 'deleteContentBackward' && digitsOf(v) === digitsOf(prev) && before > 0) {
        var k = 0, cut = -1;
        for (var i = 0; i < v.length; i++) if (/\d/.test(v.charAt(i)) && ++k === before) { cut = i; break; }
        if (cut >= 0) { v = v.slice(0, cut) + v.slice(cut + 1); before -= 1; }
      }
      var f = phoneAsYouType(v);
      if (f !== input.value) {
        input.value = f;
        if (formattable(f.trim()) || !f.trim()) {
          var c = caretAfterDigits(f, before);
          try { if (doc(input).activeElement === input) input.setSelectionRange(c, c); } catch (err) {}
        }
      }
      prev = input.value;
    });
    input.addEventListener('blur', function () {
      var f = formatPhone(input.value);
      if (f !== input.value) { input.value = f; input.dispatchEvent(new Event('change', { bubbles: true })); }
      prev = input.value;
    });
    if (input.value) input.value = formatPhone(input.value);
    prev = input.value;
    return input;
  }
  function doc(el) { return el.ownerDocument || document; }

  /** Wire an email <input>: keyboard, no auto-capitals/corrections, cleanup on blur and a short red note under it. */
  function attachEmail(input) {
    if (!input || input.getAttribute('data-oot-email')) return input;
    input.setAttribute('data-oot-email', '1');
    input.type = 'email'; input.setAttribute('inputmode', 'email'); input.setAttribute('autocomplete', 'email');
    input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocorrect', 'off'); input.setAttribute('spellcheck', 'false');
    var d = doc(input), note = d.createElement('div');
    note.className = 'oot-em-note'; note.setAttribute('role', 'status'); note.hidden = true; note.textContent = EMAIL_NOTE;
    note.style.cssText = 'color:#ff6b6b;font-size:13px;font-weight:600;margin-top:4px;text-transform:none;letter-spacing:0;';
    // Right under the box: after its <label> when the box sits in one, so the label still names only the box.
    var after = input.parentNode && input.parentNode.tagName === 'LABEL' ? input.parentNode : input;
    after.parentNode.insertBefore(note, after.nextSibling);
    input._ootEmNote = note;
    input.addEventListener('blur', function () { cleanEmailInput(input); });
    input.addEventListener('input', function () { if (!note.hidden && !emailProblem(cleanEmail(input.value))) note.hidden = true; });
    // Dictation (Rich, Dec 10): a spoken address lands with spaces ("Mike the sound guy. engineer@example.test"). Once the
    // box holds an @, an address has no spaces, so tidy it as soon as the words land, not only when the box is left.
    var tidySoon = function () { setTimeout(function () { var v = input.value; if (v.indexOf('@') >= 0 && /\s/.test(v)) cleanEmailInput(input); }, 0); };
    input.addEventListener('compositionend', tidySoon);
    input.addEventListener('input', function (e) { if (!e || !e.isComposing) tidySoon(); });
    return input;
  }
  /** Clean an email box now (blur and Save); returns { value, problem } and shows or hides the note. */
  function cleanEmailInput(input) {
    var v = cleanEmail(input.value);
    if (v !== input.value) input.value = v;
    var p = emailProblem(v), note = input._ootEmNote;
    if (note) note.hidden = !p;
    return { value: v, problem: p };
  }

  return { digitsOf: digitsOf, telDigits: telDigits, formatPhone: formatPhone, phoneAsYouType: phoneAsYouType,
    caretAfterDigits: caretAfterDigits, formatPhonesInText: formatPhonesInText, cleanEmail: cleanEmail, emailProblem: emailProblem, EMAIL_NOTE: EMAIL_NOTE,
    attachPhone: attachPhone, attachEmail: attachEmail, cleanEmailInput: cleanEmailInput };
});
