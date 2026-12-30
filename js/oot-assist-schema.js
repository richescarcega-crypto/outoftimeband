/**
 * ASSIST-P2 (request 432, Dec 24): the band assistant's actions, who may use each, and the exact fields each may fill.
 * Shared by the phone (js/oot-assist-ui.js: which chips a person sees) and the worker (staging/assist-worker: the role
 * check, the JSON schema the model must answer in, and the check of what it answered). One list, so the two can't drift.
 *
 *   ACTIONS[action] = { roles, label, fields: { key: spec } }
 *   spec: { t: 'str', max, enum?, re? } · { t: 'int', min, max } · { t: 'bool' } · { t: 'obj', props } · { t: 'arr', of, max }
 *   validate(action, fields) → { fields, dropped: [keys] }   unknown keys and values that don't fit are dropped
 *   jsonSchema(action)       → a JSON schema (for the model's JSON mode)
 *   allowedFor(role, band)   → the actions this role may use (band.setlistEdit 'everyone' lets musicians draft setlists)
 *   fallback(action, role)   → what a role that can't do `action` is offered instead ('suggestGig' for a musician's gig)
 *   forRole(action, f, role) → takes out what the role can't fill (a musician's offer has no fee); returns the keys
 *
 * Never in any schema: phone numbers, emails, birthdays, payment handles (the phone strips them before sending), and no
 * field that sends, saves, invites or deletes. The person's own tap on the form's button does that.
 */
(function (root) {
  'use strict';
  var LEADERS = ['owner', 'admin'];
  var MEMBERS = ['owner', 'admin', 'member'];
  var EVERYONE = ['owner', 'admin', 'member', 'guest'];
  var DAY = { t: 'str', max: 10, re: /^\d{4}-\d{2}-\d{2}$/ };
  var TIME = { t: 'str', max: 5, re: /^([01]\d|2[0-3]):[0-5]\d$/ };
  var CENTS = { t: 'int', min: 0, max: 100000000 };
  var TERMS = { t: 'obj', props: {
    fee: { t: 'str', max: 5, enum: ['flat', 'each', 'door', 'none', 'tbd'] }, cents: CENTS, players: { t: 'int', min: 1, max: 40 },
    pct: { t: 'int', min: 1, max: 100 }, depCents: CENTS, depDue: DAY, bal: { t: 'str', max: 6, enum: ['night', 'net', 'mailed', 'other'] },
    net: { t: 'int', min: 1, max: 180 }, how: { t: 'str', max: 7, enum: ['cash', 'check', 'venmo', 'zelle', 'invoice', 'other'] }, notes: { t: 'str', max: 300 } } };
  var GIG = { date: DAY, title: { t: 'str', max: 80 }, venue: { t: 'str', max: 120 }, street: { t: 'str', max: 120 }, city: { t: 'str', max: 60 },
    loadin: TIME, sc: TIME, settime: TIME, endtime: TIME, notes: { t: 'str', max: 500 }, booking: { t: 'str', max: 9, enum: ['hold', 'confirmed'] }, terms: TERMS };
  function only(o, keys) { var r = {}; keys.forEach(function (k) { r[k] = o[k]; }); return r; }

  var ACTIONS = {
    gig: { roles: LEADERS, label: 'Book a gig', fields: GIG },
    // GIG-OFFER-ANY-MEMBER (Dec 25): any bandmate but a guest sends a gig offer (the fee field is filled for leaders only).
    gigOffer: { roles: MEMBERS, label: 'Gig offer', fields: only(GIG, ['date', 'title', 'venue', 'street', 'city', 'loadin', 'sc', 'settime', 'endtime', 'notes', 'terms']) },
    payTerms: { roles: LEADERS, label: 'Payment terms', fields: { gigDate: DAY, terms: TERMS } },
    gigChange: { roles: LEADERS, label: 'Change a gig', fields: { gigDate: DAY, loadin: TIME, sc: TIME, settime: TIME, venue: { t: 'str', max: 120 }, street: { t: 'str', max: 120 }, city: { t: 'str', max: 60 }, note: { t: 'str', max: 300 } } },
    rehearsal: { roles: MEMBERS, label: 'Propose rehearsal', fields: { title: { t: 'str', max: 80 }, location: { t: 'str', max: 120 }, notes: { t: 'str', max: 500 },
      dates: { t: 'arr', max: 8, of: { t: 'obj', props: { date: DAY, start: TIME, end: TIME } } } } },
    suggestSong: { roles: MEMBERS, label: 'Suggest a song', fields: { title: { t: 'str', max: 120 }, artist: { t: 'str', max: 120 }, note: { t: 'str', max: 300 } } },
    addSongs: { roles: MEMBERS, label: 'Add songs', fields: { songs: { t: 'arr', max: 60, of: { t: 'obj', props: { title: { t: 'str', max: 120 }, artist: { t: 'str', max: 120 } } } } } },
    busy: { phoneOnly: true, roles: MEMBERS, label: 'I\u2019m busy', fields: { date: DAY, until: DAY, from: TIME, to: TIME, note: { t: 'str', max: 140 } } },
    setlistFromDescription: { roles: LEADERS, label: 'Setlist from a description', fields: { name: { t: 'str', max: 80 }, gigDate: DAY, minutes: { t: 'int', min: 5, max: 600 }, sets: { t: 'int', min: 1, max: 6 },
      opener: { t: 'str', max: 120 }, closer: { t: 'str', max: 120 }, energy: { t: 'str', max: 5, enum: ['low', 'mixed', 'high'] },
      include: { t: 'arr', max: 20, of: { t: 'str', max: 120 } }, exclude: { t: 'arr', max: 20, of: { t: 'str', max: 120 } } } },
    paySplit: { roles: LEADERS, label: 'Split gig pay', fields: { gigDate: DAY, venue: { t: 'str', max: 120 }, totalCents: CENTS, equal: { t: 'bool' },
      expenses: { t: 'arr', max: 10, of: { t: 'obj', props: { label: { t: 'str', max: 60 }, cents: CENTS } } } } },
    reimbursement: { roles: MEMBERS, label: 'Pay me back', fields: { label: { t: 'str', max: 60 }, cents: CENTS, date: DAY, note: { t: 'str', max: 140 } } },
    announcement: { roles: LEADERS, label: 'Announcement', fields: { text: { t: 'str', max: 500 }, until: DAY } },
    flyerWording: { roles: LEADERS, label: 'Flyer words', fields: { gigDate: DAY, catchOptions: { t: 'arr', max: 3, of: { t: 'str', max: 60 } }, doors: { t: 'str', max: 20 }, cover: { t: 'str', max: 40 }, tickets: { t: 'str', max: 120 } } },
    // RIFFLEY-EVERYWHERE (Dec 30): the forms that add something and had no action. `named`: the worker fills these only
    // when the phone names the form (never a guess from free words, so its choices there are the same as before).
    // `phoneOnly`: its words are never sent to the AI. `formOnly`: only from its own open form. No phone or email here.
    rehearsalNew: { roles: LEADERS, named: true, label: 'New rehearsal', fields: { date: DAY, title: { t: 'str', max: 80 }, location: { t: 'str', max: 120 }, start: TIME, end: TIME, focus: { t: 'str', max: 160 }, notes: { t: 'str', max: 500 } } },
    customDate: { roles: MEMBERS, named: true, label: 'New custom date', fields: { title: { t: 'str', max: 120 }, date: DAY, start: TIME, end: TIME, allDay: { t: 'bool' }, yearly: { t: 'bool' }, note: { t: 'str', max: 300 } } },
    personal: { roles: MEMBERS, named: true, phoneOnly: true, label: 'Personal', fields: { title: { t: 'str', max: 120 }, date: DAY, start: TIME, end: TIME, note: { t: 'str', max: 300 } } },
    addSong: { roles: MEMBERS, named: true, label: 'Add new song', fields: { title: { t: 'str', max: 120 }, artist: { t: 'str', max: 120 }, key: { t: 'str', max: 4, re: /^[A-G](?:#|b)?m?$/ }, bpm: { t: 'int', min: 30, max: 300 }, vocal: { t: 'str', max: 60 },
      dur: { t: 'str', max: 5, re: /^\d{1,2}:[0-5]\d$/ }, note: { t: 'str', max: 300 }, yt: { t: 'str', max: 200, re: /^https:\/\/\S+$/ } } },
    addContact: { roles: MEMBERS, named: true, label: 'Add contact', fields: { name: { t: 'str', max: 120 }, role: { t: 'str', max: 60 }, org: { t: 'str', max: 120 }, pref: { t: 'str', max: 5, enum: ['call', 'text', 'email'] }, web: { t: 'str', max: 160 }, note: { t: 'str', max: 300 } } },
    otherIncome: { roles: LEADERS, named: true, label: 'Other income', fields: { what: { t: 'str', max: 80 }, cents: CENTS, costs: CENTS } },
    reimburseMate: { roles: LEADERS, named: true, label: 'Record reimbursement', fields: { who: { t: 'str', max: 60 }, kind: { t: 'str', max: 5, enum: ['reimb', 'pay'] }, label: { t: 'str', max: 60 }, cents: CENTS, date: DAY } },
    venueDetails: { roles: LEADERS, named: true, formOnly: true, label: 'Venue details', fields: { name: { t: 'str', max: 120 }, street: { t: 'str', max: 120 }, city: { t: 'str', max: 60 }, website: { t: 'str', max: 160 } } },
    question: { roles: EVERYONE, label: 'Ask about the band', fields: { kind: { t: 'str', max: 16, enum: ['whoNotAnswered', 'nextGig', 'nextRehearsal', 'whoIsBusy', 'setlistFor', 'gigDetails', 'myPay'] }, date: DAY } },
    // A musician who asks to book a gig: their words become a message to the band (Band chat), sent by their own tap.
    suggestGig: { roles: MEMBERS, label: 'Suggest a gig', internal: true, fields: only(GIG, ['date', 'venue', 'settime', 'endtime', 'notes']) }
  };
  var ORDER = ['gig', 'gigOffer', 'rehearsal', 'busy', 'suggestSong', 'addSongs', 'gigChange', 'payTerms', 'setlistFromDescription', 'paySplit', 'reimbursement', 'announcement', 'flyerWording', 'question'];
  ORDER = ORDER.concat(Object.keys(ACTIONS).filter(function (a) { return ACTIONS[a].named; }));

  function allowedFor(role, band) {
    if (!role) return [];
    return ORDER.filter(function (a) {
      if (a === 'setlistFromDescription' && role === 'member') return !!band && band.setlistEdit === 'everyone';
      return ACTIONS[a].roles.indexOf(role) >= 0;
    });
  }
  /** What the worker may choose between when the phone named no form, and what it may ever be asked for. */
  function guessable(role, band) { return allowedFor(role, band).filter(function (a) { return !ACTIONS[a].named; }); }
  function sendable(action) { return !!ACTIONS[action] && !ACTIONS[action].phoneOnly; }
  function allowed(action, role, band) { return action === 'suggestGig' ? MEMBERS.indexOf(role) >= 0 : allowedFor(role, band).indexOf(action) >= 0; }
  function fallback(action, role) {
    if (action === 'gig' && role === 'member') return 'suggestGig';
    if (action === 'addSongs' && role === 'guest') return '';
    return '';
  }
  /**
   * ASSIST-P4 (set D, D18): what a role may see filled in a form, after the action is settled. A musician's gig offer
   * carries no fee (the fee is owners' and admins' only, GIG-OFFER-ANY-MEMBER), whoever read it: the AI, or the
   * phone's rules. Changes fields in place and returns the keys taken out.
   */
  function forRole(action, fields, role) {
    var out = [];
    if (action === 'gigOffer' && LEADERS.indexOf(role) < 0 && fields && fields.terms) { delete fields.terms; out.push('terms'); }
    return out;
  }

  function check(spec, v) {
    if (v == null) return undefined;
    switch (spec.t) {
      case 'str': {
        if (typeof v === 'number' && isFinite(v)) v = String(v);
        if (typeof v !== 'string') return undefined;
        var s = v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
        if (!s) return undefined;
        // ASSIST-P3: a date, time or choice is checked whole, before any cut. Cutting first let a broken answer pass:
        // Llama 3.3 70B sent the date "2027-01-05','start':'19:00'…", which cut to 10 characters looked fine.
        if (spec.enum && spec.enum.indexOf(s) < 0) return undefined;
        if (spec.re && !spec.re.test(s)) return undefined;
        return s.slice(0, spec.max || 500);
      }
      case 'int': {
        var n = typeof v === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(v) ? Number(v) : v;
        if (typeof n !== 'number' || !isFinite(n)) return undefined;
        n = Math.round(n);
        if (n < spec.min || n > spec.max) return undefined;
        return n;
      }
      case 'bool': return typeof v === 'boolean' ? v : undefined;
      case 'obj': {
        if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
        var o = {}, any = false;
        Object.keys(spec.props).forEach(function (k) { var x = check(spec.props[k], v[k]); if (x !== undefined) { o[k] = x; any = true; } });
        return any ? o : undefined;
      }
      case 'arr': {
        if (!Array.isArray(v)) return undefined;
        var a = v.slice(0, spec.max || 20).map(function (x) { return check(spec.of, x); }).filter(function (x) { return x !== undefined; });
        return a.length ? a : undefined;
      }
    }
    return undefined;
  }
  /** Only the action's own keys, each of the right kind and size. Everything else is dropped (and listed). */
  function validate(action, fields) {
    var A = ACTIONS[action], out = {}, dropped = [];
    if (!A || !fields || typeof fields !== 'object' || Array.isArray(fields)) return { fields: out, dropped: fields && typeof fields === 'object' ? Object.keys(fields) : [] };
    Object.keys(fields).forEach(function (k) {
      if (!A.fields[k]) { dropped.push(k); return; }
      var x = check(A.fields[k], fields[k]);
      if (x === undefined) { if (fields[k] != null && fields[k] !== '') dropped.push(k); return; }
      out[k] = x;
    });
    return { fields: out, dropped: dropped };
  }
  function js(spec) {
    switch (spec.t) {
      case 'str': { var s = { type: 'string', maxLength: spec.max }; if (spec.enum) s.enum = spec.enum.slice(); if (spec === DAY) s.description = 'YYYY-MM-DD'; if (spec === TIME) s.description = '24-hour HH:MM'; return s; }
      case 'int': return { type: 'integer', minimum: spec.min, maximum: spec.max };
      case 'bool': return { type: 'boolean' };
      case 'obj': { var p = {}; Object.keys(spec.props).forEach(function (k) { p[k] = js(spec.props[k]); }); return { type: 'object', properties: p, additionalProperties: false }; }
      case 'arr': return { type: 'array', items: js(spec.of), maxItems: spec.max };
    }
    return {};
  }
  function jsonSchema(action) { var A = ACTIONS[action]; return A ? js({ t: 'obj', props: A.fields }) : null; }
  /** The one answer shape the model must give: which action, its fields, and what it isn't sure of. */
  function answerSchema(actions) {
    return { type: 'object', additionalProperties: false, required: ['action', 'fields'], properties: {
      action: { type: 'string', enum: actions.concat(['none']) },
      fields: { type: 'object' },
      unsure: { type: 'array', maxItems: 2, items: { type: 'object', properties: { key: { type: 'string', maxLength: 40 }, options: { type: 'array', maxItems: 3, items: { type: ['string', 'number'] } } } } },
      cannot: { type: 'string', maxLength: 160 } } };
  }

  var api = { ACTIONS: ACTIONS, ORDER: ORDER, LEADERS: LEADERS, MEMBERS: MEMBERS, EVERYONE: EVERYONE, allowedFor: allowedFor, allowed: allowed, fallback: fallback, forRole: forRole, guessable: guessable, sendable: sendable,
    validate: validate, jsonSchema: jsonSchema, answerSchema: answerSchema, check: check, KINDS: { DAY: DAY, TIME: TIME, CENTS: CENTS } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.OOT_ASSIST_SCHEMA = api;
})(typeof window !== 'undefined' ? window : null);
