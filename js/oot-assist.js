/**
 * ASSIST-P0 (request 429, Dec 24): the groundwork for the band assistant. Nothing here calls an AI.
 *
 * Any form can open already filled in from a plain object (a "prefill"), so a later phase (a rules quick-fill, then
 * the AI) only has to turn a venue's message into that object. Our own code still owns every fact, check and save:
 *
 *   OOT_ASSIST.register(action, { roles, open(prefill), button, sends, deny, suggest, toSuggest })
 *   OOT_ASSIST.list(role)            → the actions that role may open, in registration order
 *   OOT_ASSIST.open(action, prefill) → checks the person's band role first, then opens that form filled in
 *
 * A member asking for a leader-only action gets the app's own permission wording ("Only the bandleader (owner or
 * admin) can …"), plus an offer to suggest it instead where a suggest path exists (`suggest` names another action).
 *
 * The "filled" look: each field set from a prefill gets a thin gold bar on its left (.oot-af), and the form gets a
 * "From your message · Clear all" note at its top. Clear all puts back what the form held before (fields the
 * person has since edited stay as they typed them). Editing a field takes its mark off. A required field still empty
 * shows "Required" (ASSIST-REDESIGN, Dec 26; an Assistant fill also lights up the fields it couldn't fill). Fields are set only through each form's own inputs and handlers (an `input`/`change` event, or
 * a tap on its own segmented button), so nothing is written to the band until the person taps that form's Save.
 *
 * Every action finishes the whole job (request 430): open(prefill) lands on the form whose main button (`button`) is
 * that feature's own send step, the same one the manual path uses, so one tap sends to the band and starts its
 * responses and reminders. `sends` says what that tap starts, for the Assistant box to say ("Tap Post proposal to …").
 * Still nothing is sent before that tap.
 *
 * Registered actions (the app's own forms):
 *   gig · gigChange · rehearsal · suggestSong · addSongs · busy · announcement · flyer · payTerms
 * GIG-OFFER reuses 'gig': Confirm on an offer calls OOT_ASSIST.open('gig', OOT_ASSIST.gigPrefill(offer)) (or passes
 * its own object with the same keys) and the person saves the booked gig with the normal Add gig.
 *
 * No entry point is shown yet (the Assistant box is a later phase). The pure part (top) is unit-tested in
 * workspace-proof/test/assist.unit.test.mjs; the browser part uses index.html's globals (events, ME, db, …).
 */
(function (root) {
  'use strict';

  // ── Pure ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  var ROLES = ['owner', 'admin', 'member', 'guest'];
  var LEADERS = ['owner', 'admin'];
  var MEMBERS = ['owner', 'admin', 'member'];

  function str(v) { return v == null ? '' : String(v); }
  function isDay(s) { return /^\d{4}-\d{2}-\d{2}$/.test(str(s)); }
  /** "7", "7pm", "7:30 PM", "19:00" → "19:30"-style 24-hour time for <input type="time">; '' when it isn't a time. */
  function time24(t) {
    var s = str(t).trim().toLowerCase().replace(/\./g, '');
    var m = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?$/);
    if (!m) return '';
    var h = Number(m[1]), min = m[2] || '00', ap = m[3] ? m[3].charAt(0) : '';
    if (h > 23 || Number(min) > 59) return '';
    if (ap === 'p' && h < 12) h += 12;
    if (ap === 'a' && h === 12) h = 0;
    if (!ap && !m[2] && h >= 1 && h <= 11) h += 12;   // a bare "7" for a band means the evening
    return String(h).padStart(2, '0') + ':' + min;
  }
  /** Known keys only, as trimmed strings capped at `max` (default 500); blanks dropped. Nested objects are passed by `keep`. */
  function pick(p, keys, max, keep) {
    var o = {};
    if (!p || typeof p !== 'object') return o;
    keys.forEach(function (k) {
      if (!(k in p) || p[k] == null) return;
      if (keep && keep.indexOf(k) >= 0) { o[k] = p[k]; return; }
      var v = str(p[k]).trim().slice(0, max || 500);
      if (v) o[k] = v;
    });
    return o;
  }

  /**
   * A registry. env: { role() → 'owner'|'admin'|'member'|'guest'|null, refuse({ action, role, text, suggest, prefill }) }.
   * The browser one below uses the person's live band role; tests pass their own.
   */
  function create(env) {
    env = env || {};
    var order = [], actions = {};
    function register(action, spec) {
      if (!action || typeof action !== 'string') throw new Error('register: an action name');
      if (!spec || typeof spec.open !== 'function') throw new Error('register: ' + action + ' needs open(prefill)');
      var roles = (spec.roles || MEMBERS).filter(function (r) { return ROLES.indexOf(r) >= 0; });
      if (!roles.length) throw new Error('register: ' + action + ' needs at least one role');
      if (!actions[action]) order.push(action);
      actions[action] = { action: action, roles: roles, open: spec.open, label: str(spec.label) || action, deny: str(spec.deny), button: str(spec.button), sends: str(spec.sends),
        suggest: spec.suggest ? str(spec.suggest) : '', toSuggest: typeof spec.toSuggest === 'function' ? spec.toSuggest : null, clean: typeof spec.clean === 'function' ? spec.clean : null };
      return api;
    }
    function allowed(action, role) { var a = actions[action]; return !!a && !!role && a.roles.indexOf(role) >= 0; }
    function list(role) { return order.filter(function (k) { return allowed(k, role); }); }
    function get(action) { var a = actions[action]; return a ? { action: a.action, roles: a.roles.slice(), label: a.label, button: a.button, sends: a.sends, suggest: a.suggest } : null; }
    /** The suggest path open to this role for a refused action ('' when there is none). */
    function suggestFor(action, role) { var a = actions[action]; return a && a.suggest && allowed(a.suggest, role) ? a.suggest : ''; }
    function open(action, prefill) {
      var a = actions[action];
      if (!a) return { ok: false, reason: 'unknown' };
      var role = env.role ? env.role() : null;
      var p = a.clean ? a.clean(prefill || {}) : (prefill && typeof prefill === 'object' ? prefill : {});
      if (!allowed(action, role)) {
        var sug = suggestFor(action, role);
        var sp = sug ? (a.toSuggest ? a.toSuggest(p) : p) : null;
        if (env.refuse) env.refuse({ action: action, role: role, text: a.deny || 'Only the bandleader (owner or admin) can do that.', suggest: sug, prefill: sp });
        return { ok: false, reason: role ? 'role' : 'no-band', suggest: sug };
      }
      a.open(p);
      return { ok: true };
    }
    var api = { register: register, list: list, open: open, allowed: allowed, get: get, suggestFor: suggestFor };
    return api;
  }

  var pure = { ROLES: ROLES, LEADERS: LEADERS, MEMBERS: MEMBERS, create: create, time24: time24, pick: pick, isDay: isDay };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }
  if (!root || !root.document) return;

  // ── In the app ───────────────────────────────────────────────────────────────────────────────────────────────────
  var W = root, doc = root.document;
  function call(name) { var f = W[name]; if (typeof f !== 'function') return undefined; return f.apply(null, [].slice.call(arguments, 1)); }
  function role() {
    try { if (!call('_ootIsBandMode')) return null; return call('_ootMyBandRole') || null; } catch (e) { return null; }
  }
  function toast(t, o) { try { call('toast', t, o || { tone: 'info' }); } catch (e) {} }
  function $(sel, rootEl) { return (rootEl || doc).querySelector(sel); }

  // The app's sheets style their fields and buttons with strong selectors (some with !important), so these carry the
  // raised specificity the other modules use (css/oot-menu-consistency.css goes to 11), one step above it.
  var X = ':root' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map(function (n) { return ':not(#_' + n + ')'; }).join('') + ' ';
  var css = [
    // A thin bar in the app's gold accent on the field's left edge (inset, so nothing moves), and its note. Only for a fill
    // that isn't the Assistant's (a past gig, a gig offer booked): ASSIST-FIELDS-C (Dec 26) leaves the Assistant's
    // filled fields plain, so the empty ones stand out.
    X + '.oot-af-bar:is(input,textarea,select){box-shadow:inset 4px 0 0 #f5c518 !important;}',
    X + 'body.light .oot-af-bar:is(input,textarea,select){box-shadow:inset 4px 0 0 #b8860b !important;}',
    X + '.oot-af-bar:not(input):not(textarea):not(select){box-shadow:none !important;border-left:3px solid #f5c518 !important;padding-left:4px !important;border-radius:4px;}',
    X + 'body.light .oot-af-bar:not(input):not(textarea):not(select){border-left-color:#b8860b !important;}',
    X + '.oot-af-note{display:flex;align-items:center;flex-wrap:wrap;gap:2px 8px;margin:0 0 10px !important;padding:4px 10px !important;border-left:3px solid #f5c518;border-radius:4px;background:rgba(245,197,24,.08);font:500 13px/1.35 "Exo 2",sans-serif;color:#d6e4f7;text-align:left;letter-spacing:0;text-transform:none;min-height:0 !important;height:auto !important;box-sizing:border-box;}',
    X + 'body.light .oot-af-note{border-left-color:#b8860b;background:#fff8df;color:#3a4a66;}',
    X + '.oot-af-note .oot-af-from{flex:1;min-width:0;}',
    X + '.oot-af-note .oot-af-clear{background:none !important;border:0 !important;box-shadow:none !important;margin:0 !important;padding:6px 0 !important;min-height:36px !important;height:auto !important;width:auto !important;align-self:center;border-radius:0 !important;color:inherit !important;-webkit-text-fill-color:currentColor !important;font:600 13px/1.2 "Exo 2",sans-serif !important;letter-spacing:0 !important;text-transform:none !important;text-decoration:underline;text-underline-offset:3px;cursor:pointer;}',
    X + '.oot-af-need{display:inline-block;margin-left:6px;padding:0 6px;border:1px solid #f5c518;border-radius:999px;font:600 10px/16px "Exo 2",sans-serif;letter-spacing:.2px;text-transform:none;color:#ffd84d;vertical-align:1px;}',
    X + 'body.light .oot-af-need{border-color:#b8860b;color:#7a5600;}',
    // ASSIST-TAP-FEEDBACK (Dec 26): what the Assistant just filled glows gold for a moment as the form opens.
    X + '.oot-af-flash:is(input,textarea,select){animation:oot-af-flash 1.6s ease-out 1;}',
    X + '.oot-af-flash:not(input):not(textarea):not(select){animation:oot-af-flash 1.6s ease-out 1;}',
    '@keyframes oot-af-flash{0%,35%{outline:2px solid rgba(245,197,24,.95);outline-offset:1px;background-color:rgba(245,197,24,.16)}100%{outline:2px solid rgba(245,197,24,0);outline-offset:1px}}',
    '@media (prefers-reduced-motion: reduce){' + X + '.oot-af-flash:is(input,textarea,select),' + X + '.oot-af-flash:not(input):not(textarea):not(select){animation:none;}}',
    X + '.oot-af-note .oot-af-from b{font-weight:700;}',
    // ASSIST-FIELDS-C (Dec 26, the bandleader picked option C): what the Assistant couldn't fill gets a 1.5px gold edge
    // with a soft gold glow, a gold "+ Add city" prompt inside it, and a grey "optional" by its label. A hint, never a
    // blocker, and never red: a value or a tap into the field takes it off. Light mode: deeper gold.
    // ASSIST-FIELDS-C2 (Dec 26, the bandleader: "staying with the brighter gold color"): every "+ Add …" prompt, a text
    // field's placeholder and the label over a time or date box alike, is the same bright gold as the edge (#f5c518);
    // light mode: the deeper #7a5800 for contrast. ::placeholder plus -webkit-text-fill-color for iOS Safari, opacity 1
    // because Firefox and older Android Chrome fade placeholders.
    X + '.oot-af-gap:is(input,textarea,select){border:1.5px solid #f5c518 !important;box-shadow:0 0 0 4px rgba(245,197,24,.32),0 0 14px 2px rgba(245,197,24,.32) !important;}',
    X + 'body.light .oot-af-gap:is(input,textarea,select){border-color:#b88a00 !important;box-shadow:0 0 0 4px rgba(245,197,24,.45),0 0 14px 2px rgba(245,197,24,.45) !important;}',
    X + '.oot-af-gap:is(input,textarea)::placeholder{color:#f5c518 !important;-webkit-text-fill-color:#f5c518 !important;opacity:1 !important;font-style:normal !important;font-weight:600 !important;}',
    X + '.oot-af-gap:is(input,textarea)::-webkit-input-placeholder{color:#f5c518 !important;-webkit-text-fill-color:#f5c518 !important;opacity:1 !important;font-style:normal !important;font-weight:600 !important;}',
    X + 'body.light .oot-af-gap:is(input,textarea)::placeholder{color:#7a5800 !important;-webkit-text-fill-color:#7a5800 !important;}',
    X + 'body.light .oot-af-gap:is(input,textarea)::-webkit-input-placeholder{color:#7a5800 !important;-webkit-text-fill-color:#7a5800 !important;}',
    // A time or date box can't show a placeholder: its empty "--:--" is hidden and a label sits over it instead.
    X + '.oot-af-gap.oot-af-native::-webkit-datetime-edit{opacity:0;}',
    X + '.oot-af-ph{position:absolute;z-index:4;pointer-events:none;display:flex;align-items:center;white-space:nowrap;overflow:hidden;color:#f5c518 !important;-webkit-text-fill-color:#f5c518 !important;font:600 16px/1 "Exo 2",sans-serif;letter-spacing:0;text-transform:none;}',
    X + 'body.light .oot-af-ph{color:#7a5800 !important;-webkit-text-fill-color:#7a5800 !important;}',
    X + '.oot-af-opt{display:inline;margin-left:6px;font:600 13px/1 "Exo 2",sans-serif;letter-spacing:0;text-transform:none;color:#a9b8d2;-webkit-text-fill-color:currentColor;}',
    X + 'body.light .oot-af-opt{color:#5b6b88;}',
    // The Assistant's one line at the top (it stands in for the form's own intro): "Tap any field to edit." and nothing else.
    X + '.oot-af-note.oot-af-one:has(.oot-af-more){display:flex;}', X + '.oot-af-note .oot-af-more{min-height:44px !important;padding:6px 4px !important;}',
    X + '.oot-af-note.oot-af-one{display:block;padding:0 !important;border:0;background:none;font:600 15px/1.35 "Exo 2",sans-serif;color:#e8f0ff;}',
    X + 'body.light .oot-af-note.oot-af-one{background:none;color:#0b1830;}'
  ].join('\n');
  function inject() {
    if (doc.getElementById('oot-af-style')) return;
    var st = doc.createElement('style'); st.id = 'oot-af-style'; st.textContent = css;
    (doc.head || doc.documentElement).appendChild(st);
  }
  /** The grey "optional" tag the Assistant puts by an empty optional field's label, for a form's own always-optional
   *  field (the gig offer's and rehearsal's "Answer by"). It stays when the Assistant ends; the Assistant adds none
   *  beside it (the label already says optional). */
  function optionalTag() {
    inject();
    var tag = doc.createElement('span'); tag.className = 'oot-af-opt oot-af-opt-keep'; tag.textContent = 'optional';
    return tag;
  }

  // ── Fill engine ──
  /**
   * spec: {
   *   fields: [{ key, value, find() → element, get?() → string, set?(v), mark?() → element to tint, quiet? (no mark) }],
   *   required: [{ key, find() → element, label?() → element for the tag, text? (the form's own validation words) }],
   *   note() → { parent, before } | element (the note goes first in it),
 *   intro?() → the form's own intro paragraph, hidden while the Assistant's one line shows,
   *   alive() → false once this form is closed or replaced,
   *   afterClear?()
   * }
   * Fields whose value is blank are skipped. Returns the session (tests read .fields).
   */
  var active = null;
  // ASSIST-FILL-GUIDE (Dec 26): the next fill comes from the Assistant (js/oot-assist-ui.js sets this just before it
  // opens the form), so the form's note says what the Assistant did and what's left. Any other fill keeps
  // "From your message". Used once.
  var nextFromAssistant = false, nextSaid = null;
  // RIFFLEY-LISTEN (request 561): the last tap or key, to tell a form that was closed from one that was sent.
  var lastTap = null;
  // RIFFLEY-EVERYWHERE (Dec 30): the next fill lands in a form the person already has open. keep(field, cur) → the value
  // to set, or null to leave what's there (js/oot-assist-forms.js: what they typed stays). Used once.
  var nextKeep = null;
  function valueOf(f) {
    if (f.get) return f.get();
    var el = f.find();
    if (!el) return undefined;
    return el.type === 'checkbox' ? String(el.checked) : str(el.value);
  }
  function setValue(f, v) {
    if (f.set) { f.set(v); return; }
    var el = f.find(); if (!el) return;
    if (el.type === 'checkbox') el.checked = v === 'true'; else el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function markOf(f) { if (f.quiet) return null; return f.mark ? f.mark() : f.find(); }
  function fill(spec) {
    inject();
    end();
    var s = { spec: spec, fields: [], ended: false, assistant: nextFromAssistant, blank: [], seen: [], said: nextFromAssistant ? nextSaid : null };
    nextFromAssistant = false; nextSaid = null;
    var keep = nextKeep; nextKeep = null;
    if (keep) (spec.fields || []).forEach(function (f) { if (f.value == null || str(f.value) === '') return; var cur = valueOf(f); if (cur !== undefined && !f.quiet) f.value = keep(f, str(cur)); });
    (spec.fields || []).forEach(function (f) {
      if (f.value == null || str(f.value) === '') { if (!f.quiet) s.blank.push(f); return; }
      var prev = valueOf(f);
      if (prev === undefined) { if (!f.get) return; prev = ''; }
      var want = str(f.value);
      if (prev !== want) setValue(f, want);
      var now = valueOf(f);
      // What the form holds after its own handler (a time it tidied, say) is the filled value.
      s.fields.push({ f: f, key: f.key, prev: prev, value: now === undefined ? want : now, edited: false });
    });
    active = s;
    s.count = s.fields.filter(function (r) { return !r.f.quiet; }).length;
    s.refresh = function () { refresh(s); };
    s.obs = new MutationObserver(function () { refresh(s); });
    s.obs.observe(doc.body, { childList: true, subtree: true });
    s.onInput = function () { refresh(s); };
    doc.addEventListener('input', s.onInput, true);
    doc.addEventListener('change', s.onInput, true);
    doc.addEventListener('click', s.onInputLater = function () { setTimeout(function () { refresh(s); }, 0); }, true);
    // Tapping into a lit-up field takes its glow off, typed in or not.
    doc.addEventListener('focusin', s.onFocus = function (e) {
      var t = e.target; if (!t || !t.classList || !t.classList.contains('oot-af-gap')) return;
      unlit(t); if (s.seen.indexOf(t) < 0) s.seen.push(t); refresh(s);
    }, true);
    refresh(s);
    // A brief gold glow on each field just filled, so it's clear what the Assistant did (the bar stays after).
    if (s.assistant) {
      var lit = [];
      s.fields.forEach(function (r) { var el = markOf(r.f); if (el && lit.indexOf(el) < 0) { lit.push(el); el.classList.add('oot-af-flash'); } });
      setTimeout(function () { lit.forEach(function (el) { el.classList.remove('oot-af-flash'); }); }, 1700);
    }
    return s;
  }
  function refresh(s) {
    if (s.ended || s.busy) return;
    s.busy = true;
    try {
      if (s.spec.alive && !s.spec.alive()) { var said = s.said; end(s); if (said) said.gone(closed()); return; }
      var left = 0;
      s.fields.forEach(function (r) {
        var el = markOf(r.f);
        if (!r.edited) {
          var cur = valueOf(r.f);
          if (cur !== undefined && cur !== r.value) r.edited = true;
        }
        if (!r.edited && !r.f.quiet) left++;
        if (el) {
          var on = !r.edited;
          if (on !== el.classList.contains('oot-af')) el.classList.toggle('oot-af', on);
          var bar = on && !s.assistant;
          if (bar !== el.classList.contains('oot-af-bar')) el.classList.toggle('oot-af-bar', bar);
          if (on) el.setAttribute('data-af', r.key); else el.removeAttribute('data-af');
        }
      });
      var needed = 0, gaps = 0;
      var reqEls = (s.spec.required || []).map(function (q) { return q.find(); }).filter(Boolean);
      var lit = function (el) {
        var want = s.assistant && el && !(el.closest && el.closest('#si-find')) && !/^search\b/.test(fieldName(el)) &&   // a finder isn't a missing answer
          /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.type !== 'hidden' && el.type !== 'checkbox' &&
          !el.disabled && el.offsetParent !== null && !str(el.value).trim() && s.seen.indexOf(el) < 0 && doc.activeElement !== el;
        if (want) { glow(el, reqEls.indexOf(el) < 0); gaps++; } else unlit(el);
      };
      if (s.assistant) {
        var done = [];
        s.blank.forEach(function (f) { var el = f.find(); if (el && el.classList && done.indexOf(el) < 0) { done.push(el); lit(el); } });
        // Every other empty field of the form (the forms list only what was filled): what the Assistant couldn't fill.
        var at = s.spec.note ? s.spec.note() : null, box = at && (at.nodeType === 1 ? at : at.parent);
        if (box && box.querySelectorAll) Array.prototype.forEach.call(box.querySelectorAll('input, textarea'), function (el) {
          if (done.indexOf(el) >= 0 || el.readOnly || /^(button|submit|reset|file|range|color|radio|checkbox|hidden|search)$/.test(el.type)) return;
          done.push(el); lit(el);
        });
        Array.prototype.forEach.call(doc.querySelectorAll('.oot-af-gap'), function (el) { if (done.indexOf(el) < 0) unlit(el); });
        (s.spec.required || []).forEach(function (q) { var el = q.find(); if (el && el.classList && done.indexOf(el) < 0) { done.push(el); lit(el); } });
      }
      s.gaps = gaps;
      (s.spec.required || []).forEach(function (q) {
        var el = q.find(); if (!el) return;
        var host = q.label ? q.label() : (el.closest('label') || (el.parentNode && el.parentNode.querySelector('label')));
        if (!host) return;
        var tag = host.querySelector(':scope > .oot-af-need');
        var empty = !str(el.value).trim();
        if (empty) needed++;
        if (empty && !tag) {
          tag = doc.createElement('span'); tag.className = 'oot-af-need'; tag.textContent = 'Required';
          if (q.text) { tag.title = q.text; tag.setAttribute('aria-label', 'Required: ' + q.text); }
          // Inside a <label> around its input, the tag goes after the label's words (before the input).
          if (host.contains(el)) host.insertBefore(tag, el); else host.appendChild(tag);
        } else if (!empty && tag) tag.remove();
      });
      placeNote(s, left > 0 || (s.assistant && s.count > 0), needed);
      intro(s);
    } finally { s.busy = false; s.obs && s.obs.takeRecords(); }
  }
  /** The note's words. ASSIST-ONE-LINE (Dec 26, the bandleader: "way too much narrative… be very concise"): the
   *  Assistant's fill gets one short line saying the filled fields can be changed; any other fill: as before. */
  function noteText(s) {
    if (!s.assistant || !s.count) return 'From your message';
    // ASSIST-FIELDS-C2 (Dec 26, the bandleader: "just say tap any field to edit because that covers blank fields and
    // populated fields"): one line for the filled fields and the glowing "+ Add …" ones alike.
    return 'Tap any field to edit.';
  }
  /** The note's link. A fill that isn't the Assistant's (a past gig, a booked gig offer: "From your message") keeps its
   *  Clear all, which puts the form back. The Assistant's line has none (ASSIST-FIELDS-C2, Dec 26, the bandleader:
   *  "Remove the clear all"; Leave them blank went with it): each field is edited or emptied on its own, and closing
   *  the form discards it, since nothing is sent before the form's own button. OOT_ASSIST.clear() still does the same. */
  // RIFFLEY-LISTEN: the bandleader (Dec 31): "there needs to be a way to tell Riffley, let me add more to the message".
  var MORE = '<button type="button" class="oot-af-clear oot-af-more">Add more</button>';
  function noteActs(s) {
    if (!s.assistant || !s.count) return '<button type="button" class="oot-af-clear">Clear all</button>';
    return s.said && s.said.can() ? MORE : '';
  }
  /** The form went by its ×, Cancel, Discard or Escape, not by its own button. */
  function closed() {
    var t = lastTap && Date.now() - lastTap.at < 8000 ? lastTap : null; if (!t) return false;
    if (t.key) return true;
    var b = t.el.closest ? t.el.closest('button,[role="button"],a') : null;
    if (!b) return t.el.id !== '' && /(?:modal|sheet|ov|vm)$/.test(t.el.id) || /-ov\b|backdrop/.test(str(t.el.className));   // a tap outside it
    return /^(?:\u00d7|\u2715|x|\u2039?\s*back|close|cancel|discard|leave|don[\u2019']t save|exit)\b|^[\u00d7\u2715]/i.test((b.getAttribute('aria-label') || b.textContent || '').trim());
  }
  doc.addEventListener('click', function (e) { if (active && active.said) lastTap = { el: e.target, at: Date.now() }; }, true);
  // The phone's Back closes the form. (A Back just after a tap is the app giving its history entry back.)
  W.addEventListener('popstate', function () { if (active && active.said && !(lastTap && !lastTap.key && Date.now() - lastTap.at < 1500)) lastTap = { key: 1, at: Date.now() }; });
  doc.addEventListener('keydown', function (e) { if (active && active.said && e.key === 'Escape') lastTap = { key: 1, at: Date.now() }; }, true);
  function placeNote(s, want, needed) {
    var cur = doc.querySelector('.oot-af-note');
    var where = want && s.spec.note ? s.spec.note() : null;
    if (where && where.nodeType === 1) where = { parent: where, before: where.firstChild };
    if (!where || !where.parent) { if (cur) cur.remove(); return; }
    var words = noteText(s);
    if (cur && cur.parentNode === where.parent && (cur === where.before || cur.nextSibling === where.before)) {
      // Only the Assistant's note changes as fields fill in (another fill's note may carry its form's own words:
      // "From the gig offer").
      var fr = cur.querySelector('.oot-af-from'); if (s.assistant && fr) { if (fr.innerHTML !== words) fr.innerHTML = words; actsOf(s, cur); }
      return;
    }
    if (!cur) {
      cur = doc.createElement('div'); cur.className = 'oot-af-note'; cur.setAttribute('role', 'status');
      cur.innerHTML = '<span class="oot-af-from">' + words + '</span>' + noteActs(s);
      if (s.assistant && s.count) cur.classList.add('oot-af-one');
    } else if (s.assistant) { var f0 = cur.querySelector('.oot-af-from'); if (f0 && f0.innerHTML !== words) f0.innerHTML = words; }
    actsOf(s, cur);
    where.parent.insertBefore(cur, where.before && where.before.parentNode === where.parent ? where.before : where.parent.firstChild);
  }
  /** The note's link, if it has one: Clear all puts the form back. */
  function actsOf(s, cur) {
    var want = noteActs(s), box = cur.querySelector('.oot-af-clear');
    if (!box && want) cur.insertAdjacentHTML('beforeend', want);
    if (box && box.outerHTML !== want) {
      if (want) { var t = doc.createElement('div'); t.innerHTML = want; box.replaceWith(t.firstChild); } else box.remove();
    }
    var u = cur.querySelector('.oot-af-clear');
    if (u) u.onclick = function (e) { e.preventDefault(); e.stopPropagation(); if (u.classList.contains('oot-af-more')) s.said.more(); else clear(s); };
  }
  /** Clear all: what the form held before, for every field the person hasn't changed since. */
  function clear(s) {
    s = s || active; if (!s || s.ended) return;
    s.busy = true;
    try {
      s.fields.slice().reverse().forEach(function (r) {
        if (r.edited) return;
        var cur = valueOf(r.f);
        if (cur !== undefined && cur !== r.value) return;
        setValue(r.f, r.prev);
      });
      if (s.spec.afterClear) s.spec.afterClear(s);
    } finally { s.busy = false; }
    end(s);
  }
  function end(s) {
    s = s || active; if (!s) return;
    s.ended = true;
    if (s.obs) s.obs.disconnect();
    if (s.onInput) { doc.removeEventListener('input', s.onInput, true); doc.removeEventListener('change', s.onInput, true); }
    if (s.onInputLater) doc.removeEventListener('click', s.onInputLater, true);
    if (s.onFocus) doc.removeEventListener('focusin', s.onFocus, true);
    if (active === s) active = null;
    Array.prototype.forEach.call(doc.querySelectorAll('.oot-af'), function (el) { el.classList.remove('oot-af', 'oot-af-bar'); el.removeAttribute('data-af'); });
    Array.prototype.forEach.call(doc.querySelectorAll('.oot-af-note, .oot-af-need'), function (el) { el.remove(); });
    Array.prototype.forEach.call(doc.querySelectorAll('.oot-af-gap'), unlit);
    Array.prototype.forEach.call(doc.querySelectorAll('.oot-af-ph, .oot-af-opt:not(.oot-af-opt-keep)'), function (el) { el.remove(); });
    showIntro(s);
  }

  // ── ASSIST-FIELDS-C: an empty field's glow, its "+ Add …" prompt and its "optional" tag ──
  /** The field's own label element (around it, for= it, or the label beside it in its box). */
  function labelEl(el) {
    var l = el.closest && el.closest('label');
    if (!l && el.id) l = doc.querySelector('label[for="' + el.id + '"]');
    if (!l && el.parentNode && el.parentNode.querySelector) { // the nearest label above it, else the box's one
      var cs = Array.prototype.filter.call(el.parentNode.querySelectorAll(':scope > label, :scope > .oot-form-label'), function (c) { return !c.contains(el) && !c.querySelector('input,select,textarea'); });
      l = cs.filter(function (c) { return c.compareDocumentPosition(el) & 4; }).pop() || cs[0]; }
    return l || null;
  }
  /** The label's own words (not the tags we add), lower case: "Street address" → "street address". */
  function fieldName(el) {
    var l = labelEl(el), t = '';
    if (l) t = Array.prototype.filter.call(l.childNodes, function (n) { return n.nodeType === 3; }).map(function (n) { return n.textContent; }).join(' ');
    if (!t.trim()) t = el.getAttribute('aria-label') || '';
    return t.replace(/\([^)]*\)/g, '').split('\u00b7')[0].replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function prompt(el) {
    if (el.type === 'time') return '+ Add time';
    if (el.type === 'date') return '+ Add date';
    var n = fieldName(el);
    return n ? '+ Add ' + n : '';
  }
  /** Lights an empty field: the gold edge, the prompt (a label over a time or date box), "optional" by its label. */
  function glow(el, optional) {
    if (!el.classList.contains('oot-af-gap')) {
      el.classList.add('oot-af-gap');
      var words = el.tagName === 'SELECT' ? '' : prompt(el);
      if (words && (el.type === 'time' || el.type === 'date')) {
        el.classList.add('oot-af-native');
        var ph = doc.createElement('span'); ph.className = 'oot-af-ph'; ph.setAttribute('aria-hidden', 'true'); ph.textContent = words;
        var host = el.parentNode;
        if (host && root.getComputedStyle(host).position === 'static') { host.style.position = 'relative'; host.setAttribute('data-af-pos', '1'); }
        el._afPh = ph; host.appendChild(ph);
      } else if (words && el.tagName !== 'SELECT') {
        if (!el.hasAttribute('data-af-ph')) el.setAttribute('data-af-ph', el.getAttribute('placeholder') || '');
        el.setAttribute('placeholder', words);
      }
      var l = optional ? labelEl(el) : null;
      if (l && !/optional|required/i.test(l.textContent || '') && !l.querySelector('.oot-af-opt')) {
        var tag = doc.createElement('span'); tag.className = 'oot-af-opt'; tag.textContent = 'optional';
        if (l.contains(el)) { var first = Array.prototype.filter.call(l.childNodes, function (n) { return n.nodeType === 1; })[0]; l.insertBefore(tag, first || null); } else l.appendChild(tag);
        el._afOpt = tag;
      }
    }
    // The label over a time or date box follows the box (a form can redraw around it).
    var p = el._afPh;
    if (p) {
      var cs = root.getComputedStyle(el);
      p.style.left = (el.offsetLeft + (parseFloat(cs.paddingLeft) || 12) + (parseFloat(cs.borderLeftWidth) || 0)) + 'px';
      p.style.top = el.offsetTop + 'px'; p.style.height = el.offsetHeight + 'px';
      p.style.maxWidth = Math.max(0, el.offsetWidth - 48) + 'px';
    }
  }
  function unlit(el) {
    if (!el || !el.classList) return;
    el.classList.remove('oot-af-gap', 'oot-af-native');
    if (el._afPh) { var host = el._afPh.parentNode; el._afPh.remove(); el._afPh = null; if (host && host.getAttribute('data-af-pos') === '1' && !host.querySelector('.oot-af-ph')) { host.style.position = ''; host.removeAttribute('data-af-pos'); } }
    if (el.hasAttribute('data-af-ph')) { var o = el.getAttribute('data-af-ph'); if (o) el.setAttribute('placeholder', o); else el.removeAttribute('placeholder'); el.removeAttribute('data-af-ph'); }
    if (el._afOpt) { el._afOpt.remove(); el._afOpt = null; }
  }
  /** ASSIST-ONE-LINE: while the Assistant's line shows, the form's own intro paragraph steps aside (one line, not two). */
  function intro(s) {
    if (!s.spec.intro) return;
    var on = s.assistant && s.count > 0 && !!doc.querySelector('.oot-af-note.oot-af-one');
    var el = s.spec.intro();
    if (on && el && el.getAttribute('data-af-hid') !== '1') { el.setAttribute('data-af-hid', '1'); el.style.display = 'none'; s.introEl = el; }
    else if (!on) showIntro(s);
  }
  function showIntro(s) {
    var el = s && s.introEl; if (!el) return;
    el.style.display = ''; el.removeAttribute('data-af-hid'); s.introEl = null;
  }
  /** Waits for test() to be truthy (a form that draws after a load), up to ms. */
  function when(test, ms) {
    return new Promise(function (resolve) {
      var t0 = Date.now();
      (function poll() { var v = null; try { v = test(); } catch (e) {} if (v) return resolve(v); if (Date.now() - t0 > (ms || 8000)) return resolve(null); setTimeout(poll, 60); })();
    });
  }

  // ── Field helpers ──
  function byId(id) { return function () { return doc.getElementById(id); }; }
  function inside(rootSel, sel) { return function () { var r = $(rootSel); return r ? r.querySelector(sel) : null; }; }
  /** A segmented control (the app's own buttons): its value is the pressed button; setting it taps that button. */
  function seg(key, value, groupFind, mirrorFind) {
    return { key: key, value: value, mark: groupFind, find: groupFind,
      get: function () { var g = groupFind(); if (!g) return undefined; var b = g.querySelector('button[aria-pressed="true"]'); return b ? b.getAttribute('data-v') : ''; },
      set: function (v) { var g = groupFind(); if (!g) return; var b = v ? g.querySelector('button[data-v="' + v + '"]') : null; if (b) b.click(); else if (!v) {
        // Back to "none chosen" (Clear all), which no button gives: unpress them and blank the form's hidden copy.
        Array.prototype.forEach.call(g.querySelectorAll('button'), function (o) { o.setAttribute('aria-pressed', 'false'); });
        var h = mirrorFind && mirrorFind(); if (h) { h.value = ''; h.dispatchEvent(new Event('change', { bubbles: true })); }
      } } };
  }
  function gigTime(t) { var v = str(t).trim(); if (!v) return ''; try { return call('formatTimeInput', v) || v; } catch (e) { return v; } }
  function findGig(p) {
    var list = (typeof W.events !== 'undefined' && W.events) ? W.events : [];
    var gigs = list.filter(function (e) { return e && e.type === 'gig' && !e.canceled; });
    if (p.gigId) return gigs.filter(function (e) { return String(e.id) === String(p.gigId); })[0] || null;
    if (isDay(p.date)) { var on = gigs.filter(function (e) { return e.date === p.date; }); if (on.length === 1) return on[0]; }
    return null;
  }
  /** A prefill is a plain object (never a tap's Event, when a form's open function is used as a click handler). */
  function isPrefill(o) { return !!o && typeof o === 'object' && !Array.isArray(o) && !(typeof Event !== 'undefined' && o instanceof Event); }
  function noGig() { toast('Which gig? Open the gig, then try again.', { tone: 'info' }); }

  // ── Payment terms (inside the gig sheet; js/oot-pay-terms.js) ──
  var PT = function () { return W.OOT_PAY_TERMS; };
  function ptBox() { return $('#gd-body .oot-pt'); }
  function ptFields(terms) {
    var P = PT(); if (!P || !terms || typeof terms !== 'object') return [];
    var t = P.normalize(terms); if (!t) return [];
    var box = function (sel) { return function () { var b = ptBox(); return b ? b.querySelector(sel) : null; }; };
    var money = function (c) { return c ? P.inputText(c) : ''; };
    var f = [
      // The section opens with its own "+ Add payment terms" (Clear all folds it away again).
      { key: 'terms.on', value: '1', quiet: true, find: box('#pt-on'),
        set: function (v) { var b = ptBox(); if (!b) return; var btn = b.querySelector(v === '1' ? '.pt-add' : '.pt-remove'); if (btn) btn.click(); } },
      seg('terms.fee', t.fee, box('.pt-seg.pt-fee'))
    ];
    if (t.cents) f.push({ key: 'terms.cents', value: money(t.cents), find: box('#pt-cents') });
    if (t.fee === 'door' && t.pct) f.push({ key: 'terms.pct', value: String(t.pct), find: box('#pt-pctv') });
    if (t.fee === 'each' && t.players) f.push({ key: 'terms.players', value: String(t.players), find: box('#pt-players') });
    if (t.depCents) f.push({ key: 'terms.dep', value: money(t.depCents), find: box('#pt-dep') });
    if (t.depDue) f.push({ key: 'terms.depDue', value: t.depDue, find: box('#pt-depdue') });
    if (terms.bal) f.push(seg('terms.bal', t.bal, box('.pt-seg.pt-bal')));
    if (t.bal === 'net' && t.net) f.push({ key: 'terms.net', value: String(t.net), find: box('#pt-netv') });
    if (t.how) f.push(seg('terms.how', t.how, box('.pt-seg.pt-how'), box('#pt-how')));
    if (t.notes) f.push({ key: 'terms.notes', value: t.notes, find: box('#pt-notes') });
    return f;
  }

  // ── The gig sheet (New gig; Edit gig for payment terms) ──
  var GIG_KEYS = ['date', 'title', 'venue', 'street', 'city', 'loadin', 'sc', 'settime', 'contact', 'notes', 'booking'];
  /** A prefill for 'gig' from any object with these keys (GIG-OFFER's offer, or a message read later). */
  function gigPrefill(o) {
    var p = pick(o, GIG_KEYS.concat(['name', 'terms']), 2000, ['terms']);
    if (!p.title && p.name) p.title = p.name;
    delete p.name;
    if (p.date && !isDay(p.date)) delete p.date;
    if (p.booking && ['hold', 'confirmed', 'paid'].indexOf(p.booking) < 0) delete p.booking;
    return p;
  }
  function gigSpec(p, isNew) {
    var gd = function (id) { return byId(id); };
    var fields = [];
    if (isNew && p.date) fields.push({ key: 'date', value: p.date, find: gd('gd-date') });
    if (p.title) fields.push({ key: 'title', value: p.title, find: gd('gd-name') });
    if (p.booking) fields.push(seg('booking', p.booking, function () { return $('#gd-body .oot-booking .ob-seg'); }));
    fields = fields.concat(ptFields(p.terms));
    [['venue', 'gd-venue'], ['street', 'gd-street'], ['city', 'gd-city']].forEach(function (k) { if (p[k[0]]) fields.push({ key: k[0], value: p[k[0]], find: gd(k[1]) }); });
    [['loadin', 'gd-loadin'], ['sc', 'gd-sc'], ['settime', 'gd-settime']].forEach(function (k) { if (p[k[0]]) fields.push({ key: k[0], value: gigTime(p[k[0]]), find: gd(k[1]) }); });
    if (p.contact) fields.push({ key: 'contact', value: p.contact, find: gd('gd-contact') });
    if (p.notes) fields.push({ key: 'notes', value: p.notes, find: gd('gd-notes') });
    var anchor = doc.getElementById('gd-name'), modal = doc.getElementById('gig-detail-modal');
    return {
      fields: fields,
      required: [{ key: 'date', find: gd('gd-date'), label: function () { var i = doc.getElementById('gd-date'); return i && i.parentNode ? i.parentNode.querySelector('label') : null; } },
        { key: 'title', find: gd('gd-name'), text: 'Gig name is required.', label: function () { var i = doc.getElementById('gd-name'); return i && i.parentNode ? i.parentNode.querySelector('label') : null; } }],
      note: function () { return doc.getElementById('gd-body'); },
      alive: function () { return !!anchor && anchor.isConnected && !!modal && modal.classList.contains('on'); }
    };
  }
  /** Called by openGigSheet(null, { prefill }) once the New gig sheet is drawn. */
  function fillGig(p) { if (!isPrefill(p)) return null; return fill(gigSpec(gigPrefill(p), true)); }

  // ── Registrations ──
  var R = create({
    role: role,
    refuse: function (r) {
      if (!r.role) { toast('Open your band first, then try again.', { tone: 'info' }); return; }
      if (!r.suggest) { toast(r.text, { tone: 'error' }); return; }
      var a = R.get(r.suggest);
      call('appConfirm', { title: 'Suggest it instead?', message: r.text + ' You can suggest it to the band instead.', okLabel: 'Suggest instead', cancelLabel: 'Not now', destructive: false })
        .then(function (ok) { if (ok && a) R.open(r.suggest, r.prefill || {}); });
    }
  });

  R.register('gig', {
    label: 'New gig', button: 'Add gig', sends: 'Adds the gig to the band\u2019s calendar and alerts bandmates who have phone alerts on.', roles: LEADERS, deny: 'Only the bandleader (owner or admin) can book gigs.', clean: gigPrefill,
    open: function (p) { call('openGigSheet', null, { prefill: p }); }
  });

  R.register('payTerms', {
    label: 'Payment terms', button: 'Save changes', sends: 'Saves the terms for owners and admins only; with "Show each player their own pay" on, each player sees their own pay.', roles: LEADERS, deny: 'Only the bandleader (owner or admin) can set payment terms.',
    clean: function (o) { var p = pick(o, ['gigId', 'date', 'terms'], 200, ['terms']); if (!p.terms || typeof p.terms !== 'object') p.terms = pick(o, PT() ? PT().KEYS : [], 500); return p; },
    open: function (p) {
      var ev = findGig(p);
      if (!ev) { call('openGigSheet', null, { prefill: { date: p.date, terms: p.terms } }); return; }   // a gig that isn't booked yet: New gig, with its terms
      call('_r366OpenGigEdit', ev);
      var spec = gigSpec({ terms: p.terms }, false);
      spec.note = function () { return ptBox(); };
      fill(spec);
    }
  });

  R.register('gigChange', {
    label: 'Change a gig', button: 'Save and notify', sends: 'Sends the change notice to the bandmates picked; each acknowledges it, and the leader sees who has.', roles: LEADERS, deny: 'Only the bandleader (owner or admin) can change a gig.',
    clean: function (o) { return pick(o, ['gigId', 'date', 'loadin', 'settime', 'venue', 'street', 'city', 'dayContact', 'note'], 300); },
    open: function (p) {
      var ev = findGig(p); if (!ev) { noGig(); return; }
      call('_ootOpenGigChange', ev, {});
      fillGigChange(p);
    }
  });
  /** The open Change the gig sheet, filled. */
  function fillGigChange(p) {
      var GC = W.OOT_GIG_CHANGE, ov = doc.getElementById('oot-gc'), first = ov && ov.querySelector('.gc-f');
      var fields = ['loadin', 'settime', 'venue', 'street', 'city', 'dayContact'].filter(function (k) { return p[k]; }).map(function (k) {
        return { key: k, value: (k === 'loadin' || k === 'settime') && GC ? GC.normTime(p[k]) : p[k], find: inside('#oot-gc', '.gc-f[data-k="' + k + '"]') };
      });
      if (p.note) fields.push({ key: 'note', value: p.note, find: inside('#oot-gc', '.gc-note') });
      return fill({ fields: fields, note: function () { var g = $('#oot-gc .gc-gig'); return g ? { parent: g.parentNode, before: g.nextSibling } : null; },
        alive: function () { return !!first && first.isConnected; } });
  }

  R.register('rehearsal', {
    label: 'Propose rehearsal', button: 'Post proposal', sends: 'Sends the proposal to the band: everyone votes, reminders follow, then it\u2019s Ready to confirm.', roles: MEMBERS, deny: 'Only band members can propose rehearsals.',
    clean: function (o) {
      var p = pick(o, ['title', 'location', 'notes'], 500);
      var dates = Array.isArray(o.dates) ? o.dates : (o.date ? [{ date: o.date, start: o.start, end: o.end }] : []);
      p.dates = dates.slice(0, 8).map(function (d) { return { date: isDay(d && d.date) ? d.date : '', start: time24(d && d.start), end: time24(d && d.end) }; }).filter(function (d) { return d.date; });
      return p;
    },
    open: function (p) { W.openNewProposalModal(p); }
  });
  /** openNewProposalModal(prefill) → the private band's Propose rehearsal sheet, then this. */
  function fillRehearsal(p) {
    if (!isPrefill(p)) return null;
    var draft = W._ootRehFormDraft;
    if (!draft || draft.id) return null;
    var rows = function () { return doc.querySelectorAll('#reh-sheet .reh-date-row'); };
    var start = rows().length, added = 0;
    // d.row: which row a day goes in (the first empty one, for "or Wednesday at 7"); otherwise in order.
    var at = function (d, i) { return d.row == null ? i : d.row; }, need = (p.dates || []).reduce(function (n, d, i) { return Math.max(n, at(d, i) + 1); }, 0);
    // More dates than the sheet shows: its own "+ Add another date" makes each row.
    while (rows().length < need) { var add = $('#reh-sheet .reh-add-date'); if (!add) break; add.click(); added++; }
    var cell = function (i, cls) { return function () { var r = rows()[i]; return r ? r.querySelector('.' + cls) : null; }; };
    var fields = [];
    if (p.title) fields.push({ key: 'title', value: p.title, find: inside('#reh-sheet', '.reh-field-title') });
    if (p.location) fields.push({ key: 'location', value: p.location, find: inside('#reh-sheet', '.reh-field-location') });
    (p.dates || []).forEach(function (d, i0) {
      var i = at(d, i0);
      fields.push({ key: 'date' + i, value: d.date, find: cell(i, 'reh-date') });
      if (d.start) fields.push({ key: 'start' + i, value: d.start, find: cell(i, 'reh-startTime') });
      if (d.end) fields.push({ key: 'end' + i, value: d.end, find: cell(i, 'reh-endTime') });
    });
    if (p.notes) fields.push({ key: 'notes', value: p.notes, find: inside('#reh-sheet', '.reh-field-notes') });
    return fill({
      fields: fields,
      required: [{ key: 'date0', find: cell(0, 'reh-date'), label: function () { return $('#reh-sheet .reh-date-row') ? $('#reh-sheet .reh-date-row').previousElementSibling : null; } }],
      note: function () { var b = $('#reh-sheet .reh-sheet-box'); return b && b.firstChild ? { parent: b, before: b.firstChild.nextSibling } : null; },
      alive: function () { return W._ootRehFormDraft === draft && !!doc.getElementById('reh-sheet'); },
      // The rows the prefill added go again (each with its own ×), so the sheet is as it was.
      afterClear: function () { for (var i = 0; i < added && rows().length > start; i++) { var r = rows()[rows().length - 1], x = r && r.querySelector('.reh-remove-date'); if (!x) break; x.click(); } }
    });
  }

  R.register('suggestSong', {
    label: 'Suggest a song', button: 'Suggest song', sends: 'Sends the suggestion to the band to listen and vote; a leader accepts it into Songs.', roles: MEMBERS, deny: 'Only band members can suggest songs.',
    clean: function (o) { var p = pick(o, ['title', 'artist', 'version', 'note', 'link'], 500); if (!p.title && o && o.name) p.title = str(o.name).trim().slice(0, 120); return p; },
    open: function (p) { W.openSongSuggestModal(p); }
  });
  /** openSongSuggestModal(prefill) → the private band's New suggestion form, then this. */
  function fillSuggestion(p) {
    if (!isPrefill(p)) return null;
    var S = W._ootSugg, d = S && S.draft;
    if (!d || !S.form) return null;
    var f = function (k, cls) { return { key: k, value: p[k === 'find' ? 'link' : k], find: inside('#oot-sugg', '.' + cls) }; };
    return fill({
      fields: [f('find', 'sg-find'), f('title', 'sg-title'), f('artist', 'sg-artist'), f('version', 'sg-version'), f('note', 'sg-note')],
      required: [{ key: 'title', find: inside('#oot-sugg', '.sg-title'), text: 'Give the song a title' }],
      note: function () { return $('#oot-sugg .sg-form'); },
      alive: function () { return W._ootSugg === S && S.draft === d && S.form && !!doc.getElementById('oot-sugg'); }
    });
  }

  R.register('addSongs', {
    label: 'Add songs', button: 'Import selected', sends: 'Adds the checked songs to the band\u2019s Songs after the preview.', roles: MEMBERS, deny: 'Only band members can add songs.', suggest: 'suggestSong',
    toSuggest: function (p) { var s = (p.songs || [])[0] || {}; return { title: s.title, artist: s.artist }; },
    clean: function (o) {
      var songs = Array.isArray(o.songs) ? o.songs : [];
      songs = songs.slice(0, 300).map(function (s) { return typeof s === 'string' ? { title: s.trim() } : pick(s, ['title', 'artist'], 120); }).filter(function (s) { return s.title; });
      return { songs: songs, text: str(o.text).slice(0, 20000) };
    },
    open: function (p) {
      call('openQuickPasteSongs');
      fillSongs(p);
    }
  });
  /** The open Quick Paste songs, filled. */
  function fillSongs(p) {
      var ov = doc.getElementById('import-songs-modal');
      // Quick Paste reads "Title - Artist" lines, one per song; its preview shows each song before anything is added.
      var text = p.text || (p.songs || []).map(function (s) { return s.artist ? s.title + ' - ' + s.artist : s.title; }).join('\n');
      return fill({
        fields: [{ key: 'songs', value: text, find: byId('import-songs-textarea') }],
        required: [{ key: 'songs', find: byId('import-songs-textarea'), label: function () { return doc.getElementById('import-songs-help'); } }],
        note: function () { var h = doc.getElementById('import-songs-help'); return h ? { parent: h.parentNode, before: h } : null; },
        alive: function () { return !!ov && ov.style.display !== 'none' && ov.isConnected; }
      });
  }

  R.register('busy', {
    label: 'Mark unavailable', button: 'Mark unavailable', sends: 'Marks the dates on the band\u2019s calendar, so gig and rehearsal checks warn whoever books them.', roles: MEMBERS, deny: 'Only band members can mark themselves unavailable.',
    clean: function (o) {
      var p = pick(o, ['date', 'until', 'from', 'to', 'note', 'who'], 300);
      if (p.date && !isDay(p.date)) delete p.date;
      if (p.until && !isDay(p.until)) delete p.until;
      if (p.from) p.from = time24(p.from); if (p.to) p.to = time24(p.to);
      return p;
    },
    open: function (p) {
      call('openBlackoutSheet', null);
      fillBusy(p);
    }
  });
  /** The open New blackout, filled. */
  function fillBusy(p) {
      var st = W._ootAvEditor;
      if (!st) return;
      var b = '#gd-body';
      var fields = [];
      // Whose entry: a leader's own choice (a member's is always their own).
      if (p.who && call('_ootIsBandAdmin')) fields.push({ key: 'who', value: p.who, find: inside(b, '.av-who') });
      [['date', 'av-start'], ['until', 'av-end'], ['from', 'av-startTime'], ['to', 'av-endTime'], ['note', 'av-note']].forEach(function (k) { if (p[k[0]]) fields.push({ key: k[0], value: p[k[0]], find: inside(b, '.' + k[1]) }); });
      return fill({
        fields: fields,
        required: [{ key: 'date', find: inside(b, '.av-start'), text: 'Pick a start date' }],
        note: function () { return doc.getElementById('gd-body'); },
        alive: function () { return W._ootAvEditor === st && !!doc.querySelector('#gd-body[data-av-editor]'); }
      });
  }

  R.register('announcement', {
    label: 'New announcement', button: 'Post to the band', sends: 'Posts it on every bandmate\u2019s Home and alerts bandmates who have phone alerts on.', roles: LEADERS, deny: 'Only the bandleader (owner or admin) can post announcements.',
    clean: function (o) { var p = pick(o, ['text', 'until'], 500); if (p.until && !isDay(p.until)) delete p.until; return p; },
    open: function (p) { W.openAnnouncementsModal(p); }
  });
  /** openAnnouncementsModal(prefill) → the private band's Announcements with the composer open, then this. */
  function fillAnnouncement(p) {
    if (!isPrefill(p)) return null;
    var ov = doc.getElementById('oot-ann'); if (!ov) return null;
    var c = ov.querySelector('.ann-composer'); if (c) c.open = true;
    var fields = [{ key: 'text', value: p.text, find: inside('#oot-ann', '.ann-new') }];
    if (p.until) {
      fields.push({ key: 'untilKind', value: 'date', find: inside('#oot-ann', '.ann-until') });
      fields.push({ key: 'until', value: p.until, find: inside('#oot-ann', '.ann-until-date') });
    }
    return fill({
      fields: fields,
      required: [{ key: 'text', find: inside('#oot-ann', '.ann-new'), text: 'Write the announcement first' }],
      note: function () { var s = $('#oot-ann .ann-composer > summary'); return s ? { parent: s.parentNode, before: s.nextSibling } : null; },
      alive: function () { return ov.isConnected && ov.style.display !== 'none'; }
    });
  }

  R.register('flyer', {
    label: 'Flyer words', button: 'Save flyer', sends: 'Saves the flyer; Share → Band chat then posts it for everyone.', roles: LEADERS, deny: 'Only the bandleader (owner or admin) can make the gig\u2019s flyer.',
    // Only the wording: date, time, venue and address always come from the gig itself; the picture and layout stay
    // with the person.
    clean: function (o) { return pick(o, ['gigId', 'date', 'catch', 'message', 'doors', 'cover', 'tickets'], 300); },
    open: function (p) {
      var ev = findGig(p); if (!ev) { noGig(); return; }
      var before = W._ootFly;
      W.openFlyerForGig(ev);
      when(function () { var F = W._ootFly; return F && F !== before && F.ev && String(F.ev.id) === String(ev.id) && doc.getElementById('oot-flyer') ? F : null; }).then(function (F) {
        if (!F) return;
        call('_ootFlyerPanel', 'details');
        fillFlyer(p);
      });
    }
  });
  /** The open flyer's words, filled. */
  function fillFlyer(p) {
        var F = W._ootFly; if (!F) return;
        var text = function (k) { return { key: k, value: p[k], find: inside('#oot-flyer-panel', '.fly-text[data-key="' + k + '"]') }; };
        var extra = function (k) { return { key: k, value: p[k], find: inside('#oot-flyer-panel', '.fly-extra[data-key="' + k + '"]') }; };
        // The catchphrase is under Look: it's set on the flyer the way its own box sets it, and marked when Look is open.
        var catchF = { key: 'catch', value: p['catch'], find: inside('#oot-flyer-panel', '.fly-catch'),
          get: function () { return str(F.text['catch']); },
          set: function (v) { var el = $('#oot-flyer-panel .fly-catch'); if (el) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); return; } F.text['catch'] = v; F.touched = true; call('_ootFlyerPreview'); } };
        return fill({
          fields: [catchF, extra('doors'), extra('cover'), extra('tickets'), text('message')],
          note: function () { return $('#oot-flyer-panel .flp-body') || $('#oot-flyer .fly-card'); },
          alive: function () { return W._ootFly === F; }
        });
  }

  W.OOT_ASSIST = {
    register: R.register, list: R.list, open: R.open, allowed: R.allowed, get: R.get,
    /** The person's own role in this band (null outside a band). */
    role: role,
    // ASSIST-P4: every staging build, and the live app only when its build names the live assistant worker
    // (production/assist.json → OOT_ASSIST_LIVE and OOT_ASSIST_URL). No address: no Assistant in the live app.
    // Here, not with the Assistant's own parts: those arrive after the first screen (js/oot-later.js), and Home ⋮ must know before that.
    on: function () { return W.OOT_STAGING === true || (W.OOT_ASSIST_LIVE === true && /^https:\/\/oot-assist-live\.[a-z0-9-]+\.workers\.dev\/?$/.test(W.OOT_ASSIST_URL == null ? '' : String(W.OOT_ASSIST_URL))); },
    /** The bandleader's small mark (Riffley-small-dark.svg and -light.svg from the approved artwork), for Home ⋮: white on dark, navy on light, cyan wave. */
    ICON: '<svg class="rif-ic" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M4.2 21 L6.5 3.3 H12.8 C17.4 3.3 20.2 5.7 20.2 9.3 C20.2 13 17.1 15 12.4 15 L20.5 21" stroke="currentColor" stroke-width="2.7"/><path d="M3.7 6.2 H5.8 M3.2 9.3 H5.4" stroke="currentColor" stroke-width="1.9"/><path d="M6.4 11.5 H9.4 L11.5 7.7 L13.8 14.9 L15.7 10.9 L17.5 11.5 H19.9" stroke="#00C7E6" stroke-width="1.8"/></g></svg>',
    gigPrefill: gigPrefill, isPrefill: isPrefill,
    // For the forms' own open functions and tests: fill a drawn form, read or clear the current fills.
    fill: fill, clear: function () { clear(active); }, end: function () { end(active); }, session: function () { return active; },
    /** The next fill is the Assistant's (its note counts what it filled). js/oot-assist-ui.js calls this before it opens a form. */
    /** said (RIFFLEY-LISTEN): the words this fill came from, kept with the open form: { more() Add more, can() is it offered,
     *  gone(closed) the form went, by its × or by its own button }. */
    fromAssistant: function (said) { nextFromAssistant = true; if (said) nextSaid = said; setTimeout(function () { nextFromAssistant = false; nextSaid = null; }, 10000); },
    optionalTag: optionalTag,
    keepNext: function (fn) { nextKeep = typeof fn === 'function' ? fn : null; },
    fillGigChange: fillGigChange, fillSongs: fillSongs, fillBusy: fillBusy, fillFlyer: fillFlyer,
    fillGig: fillGig, fillRehearsal: fillRehearsal, fillSuggestion: fillSuggestion, fillAnnouncement: fillAnnouncement,
    time24: time24, pick: pick
  };
})(typeof window !== 'undefined' ? window : null);
