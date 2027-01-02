/**
 * OOT_LEGAL — TERMS-AT-SIGNUP (Dec 24, request 434): the Terms and the Privacy policy, readable inside the app, and the
 * agreement each account gives to them.
 *
 *   - The text is docs/audit/2026-11-29-app-audit/BETA-TERMS.md ("The full terms") and PRIVACY-POLICY-DRAFT.md, word
 *     for word except the app's name (OOT_BRAND.name), who runs the beta (OOT_BRAND.betaHost) and the blanks below.
 *   - CONFIG is the one place for what changes: the version people agree to, the "Last updated" date, and the privacy
 *     contact address. Until the address is set, the pages give "Send feedback in the app" as the way to reach us, and
 *     the console says so once (PRIVACY-CONTACT).
 *   - Bumping CONFIG.version asks everyone again on their next open (the policy's "Changes" section promises it).
 *   - The agreement lives on the account's own record, users/{uid}: { termsV, termsAt (server time) }. Only that
 *     account reads or writes it (workspace-proof/firestore.rules, match /users/{uid}).
 *
 * Pages open at ?legal=terms or ?legal=privacy too, signed in or not (the public beta page links there).
 */
(function (root) {
  'use strict';

  var CONFIG = {
    // Bump when the Terms or the Privacy policy change in a way that matters: every account is asked again.
    version: '2026-12-24',
    // "Last updated" on both pages (YYYY-MM-DD).
    lastUpdated: '2026-12-30',
    // PRIVACY-CONTACT: the dedicated address the bandleader creates. Empty until then (pages say "Send feedback in the app").
    privacyEmail: 'giglinesupport@gmail.com',
    // Who runs the app, as the policy's "Who we are" names them.
    operator: 'Rich Escarcega'
  };

  function brand() { return (root.OOT_BRAND && root.OOT_BRAND.name) || 'the app'; }
  function host() { return (root.OOT_BRAND && root.OOT_BRAND.betaHost) || 'the beta host'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  var warned = false;
  /** The way to reach us about privacy: the address once it's set, else Send feedback (said once on the console). */
  function contactHtml(cfg) {
    var email = String((cfg || CONFIG).privacyEmail || '').trim();
    if (email && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) return '<a class="lg-mail" href="mailto:' + esc(email) + '">' + esc(email) + '</a>';
    if (!warned) { warned = true; try { console.info('[legal] PRIVACY-CONTACT not set (js/oot-legal.js CONFIG.privacyEmail): the pages say "Send feedback in the app".'); } catch (e) {} }
    return '<b>Send feedback in the app</b> (Home ⋮ → Send feedback)';
  }
  function contactSet(cfg) { return !!String((cfg || CONFIG).privacyEmail || '').trim(); }

  /** "2026-12-24" → "December 24, 2026". */
  function longDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return String(iso || '');
    var months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return months[Number(m[2]) - 1] + ' ' + Number(m[3]) + ', ' + m[1];
  }

  /** {app} {host} {operator} {contact}; **bold**. The source strings are ours (no outside text), so only the tokens are escaped. */
  function fill(s, cfg) {
    return String(s)
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/\{app\}/g, esc(brand()))
      .replace(/\{host\}/g, esc(host()))
      .replace(/\{operator\}/g, esc((cfg || CONFIG).operator))
      .replace(/\{contact\}/g, function () { return contactHtml(cfg); });
  }

  // ASSIST-LIVE-SOAK (Dec 26, approved by Rich): what the band assistant sends and counts is said only in builds that
  // include the Assistant: every staging build, and the live app when its build names the live assistant worker
  // (production/assist.json → OOT_ASSIST_LIVE and OOT_ASSIST_URL; the same test js/oot-assist-ui.js uses). Tests pass
  // cfg.assist to choose.
  function assistOn(cfg) {
    if (cfg && typeof cfg.assist === 'boolean') return cfg.assist;
    return root.OOT_STAGING === true || (root.OOT_ASSIST_LIVE === true && /^https:\/\/oot-assist-live\.[a-z0-9-]+\.workers\.dev\/?$/.test(String(root.OOT_ASSIST_URL || '')));
  }
  /** Only in builds with the Assistant: a paragraph (string) or a table row (array). */
  function assistOnly(x) { return { assist: true, v: x }; }
  /** A section's items as this build shows them. */
  function shown(list, cfg) {
    return (list || []).filter(function (x) { return !(x && x.assist) || assistOn(cfg); }).map(function (x) { return x && x.assist ? x.v : x; });
  }

  // Each section: { h, p: [paragraphs], ul: [items], rows: [[what, why, who]] }. Order as in the drafts. An item wrapped
  // in assistOnly() shows only in builds with the Assistant.
  var PRIVACY = {
    title: 'Privacy policy',
    intro: '{app} is an app for running a band: gigs, rehearsals, songs, setlists, flyers, chat and pay. This page says what {app} keeps about you, who can see it, and how to get it deleted.',
    sections: [
      { h: '1. Who we are', p: ['{app} is run by {operator} ("we"). Questions about your information: {contact}.'] },
      { h: '2. What we keep, and why', rows: [
        ['Your sign-in email and the name you give (with "Continue with Google": the email and name on your Google account; we don\'t receive your Google password, contacts or photos)', 'To sign you in and show bandmates who you are', 'Your bands. Your email is shown only where you choose to share contact details'],
        ['Your band\'s content: songs, setlists, gigs, rehearsals, flyers, photos, logos, messages, pay records', 'It is the app', 'Members of that band, by role. Booking contacts are for bandleaders. Each band chooses whether bandmates see the band\'s pay and payment terms or only their own pay; subs always see only their own'],
        ['Your availability and personal events', 'So the band can plan around you', 'Bandmates see "busy" only, never what a personal event is'],
        ['Feedback you send', 'To fix and improve {app}', '{host}\'s beta administrator account only'],
        ['Error lines (only if you leave the box ticked when sending feedback)', 'To find what broke', '{host}\'s beta administrator account only'],
        ['Error reports the app sends on its own when something breaks: the error, where in the app\'s code, the screen, the app version and the browser type. Emails, phone numbers, names and sign-in codes are removed first, and a report isn\'t linked to your account', 'To find and fix what broke', 'Only {host}'],
        ['Beta usage reports (only while you\'re in the beta and agreed to it)', 'To learn which screens help bands', '{host}\'s beta administrator account only'],
        ['Alert settings and a device alert token', 'To send the alerts you turned on', 'Nobody; the app uses it to deliver alerts'],
        assistOnly(['A daily count of how often you ask Riffley (no words)', 'To keep within the free daily limits', 'Nobody; it is deleted after two days'])
      ] },
      { h: '3. What we never collect', p: ['Your location, your contacts list, your personal calendar, screen or audio recordings, and anything for advertising. Photos you upload have their hidden location and camera details removed on your phone before they are stored.'] },
      { h: '4. Who stores it', p: [
        '{app} runs on Google Firebase (Google\'s sign-in, database and file storage). Google stores the data for us and is not allowed to use it for its own purposes. Alerts to your phone are passed on by a small Cloudflare service, which keeps only what it needs to deliver them.',
        assistOnly('If you use Riffley, the AI assistant (the button on Home, or Home ⋮ → Riffley), the words you type or say to it are read on your device first. They go to Cloudflare\'s AI service only after you pick a form, so it can help fill it in. Words for “I\'m busy” and Personal events are never sent to it. Before any words are sent, the app removes the phone numbers, emails, birthdays and payment usernames it recognizes. If you tap Riffley\'s microphone, your phone or browser turns your speech into words, and it may use its maker\'s internet service to do that. Along with your words it sends your band\'s saved venue names and today\'s date. Cloudflare doesn\'t keep the words after answering (except in rare cases its safety and legal rules require) and doesn\'t use them to train AI. We don\'t save them either: they aren\'t added to your band or kept in our logs. Nothing goes to your band until you tap the form\'s own button. You don\'t have to use Riffley; every form works without it.'),
        'Links you open (YouTube, lyrics, music sites) take you to those services, which have their own policies. We do not sell or rent your information, and we do not share it for advertising.'] },
      { h: '5. How long we keep it', ul: [
        'Band content stays while the band uses {app}.',
        'Feedback and error lines: kept until 90 days after the issue is fixed.',
        'Error reports the app sends on its own: deleted after 90 days.',
        'Beta usage reports: deleted 90 days after the beta ends. You can delete yours any time in Home ⋮ → About the beta → Leave and delete my usage history.',
        'After you delete your account: removed within 30 days, except band records your bandmates still need, such as a past gig you played, which keep your name.'
      ] },
      { h: '6. Your choices', ul: [
        'Leave the beta and delete your usage history: Home ⋮ → About the beta.',
        'Turn alerts off: Home ⋮ → My notifications.',
        'Leave a band: Home ⋮ → Privacy & data → Leave band. Your messages, votes and setlists stay with the band, marked "(left the band)". If you run the band, you first hand it to a bandmate or delete it.',
        'Delete a band you run: Home ⋮ → Privacy & data → Delete band. Everyone in the band loses it at once, and its records are deleted within 30 days.',
        'Delete your account: Home ⋮ → Privacy & data → Delete account. Your phone, email, address, birthday, payment handles, private song notes, photo, busy times and your own calendar entries are removed, you leave every band, and your sign-in is deleted. Messages, votes and setlists you added stay with each band, marked "(left the band)". If you run a band, you first choose, for each one: hand it to a bandmate, or delete it.',
        'See, correct or delete anything else: ask at the contact address above.'
      ] },
      { h: '7. Children', p: ['{app} is for people 18 and older. We don\'t knowingly keep information about anyone younger; if you think a child has an account, tell us at the contact address and we\'ll delete it.'] },
      { h: '8. Changes', p: ['If this policy changes in a way that matters, for example what is collected, the app shows the new version and asks you again before collecting anything new.'] },
      { h: '9. Law', p: [
        'This policy is governed by the laws of the State of California, without taking away any protection the law where you live gives you.',
        '**California residents.** You can ask what personal information we hold about you, ask us to correct or delete it, and we will not treat you differently for asking. Send requests to the contact address above; we answer within 45 days. We do not sell or share personal information as California law defines those words.',
        '**If you live outside the United States** (including the EU, the UK, Canada and Australia). {app} is run from California and your information is stored on Google\'s servers, mostly in the United States; by using {app} your information is transferred there, under Google\'s standard data-protection terms. We use your information to provide the app you signed up for (that\'s the legal basis: running the service you asked for), to keep it secure, and, only if you agree, for beta usage reports. You can ask us to see, correct, delete or download your information, to stop using it for anything optional, and you can complain to your local data-protection authority. We answer within 30 days.',
        '**Do Not Track.** {app} has no advertising or cross-site tracking, so it treats every visitor the same whatever their browser\'s Do Not Track setting.'
      ] }
    ]
  };

  var TERMS = {
    title: 'Terms',
    sections: [
      { h: '1. Who runs the beta', p: ['{operator} runs the {app} beta ("{host}", "we"). The beta is a test of an app that is still being built. It is free.'] },
      { h: '2. Joining is personal', p: ['Each musician joins for themselves, on their own account. A bandleader can put the band forward for the beta, but cannot accept these terms for anyone else. You must be 18 or older to join. If you decline, nothing about you is recorded, and the band stays closed on your phone until you join.'] },
      { h: '3. Usage reporting is a condition of the beta', p: ['While you\'re in the beta, the app reports to {host}:'], ul: [
        'your name and band;',
        'the names of the screens you visit (for example "Setlists" or "Make flyer");',
        'the names of the features you use (for example "Saved a setlist" or "Opened Share");',
        'how long a screen is showing, and how long you\'re actively using it.'
      ], after: ['It never collects message text, anything else you type, pay amounts, contacts, your location, your personal calendar, or screen or audio recordings. Only {host}\'s beta administrator account can see reports about named people. Your bandmates and your bandleader can\'t. {host} uses them only to improve {app}. They are not sold or shared for advertising.'] },
      { h: '4. Leaving', p: ['You can leave at any time in Home ⋮ → **About the beta** → **Leave the beta**. You can also choose **Leave and delete my usage history**, which deletes the usage reports already sent for that band. Because usage reporting is part of the beta, leaving closes the band on your phones until you join again. Your band\'s information (songs, setlists, gigs, messages) stays with the band.'] },
      { h: '5. {host} can end access', p: ['{host} can end one tester\'s access, or remove a whole band from the beta, at any time. Its musicians are told on their phones. Nothing more is collected after that, and the band\'s information is kept for the band.'] },
      { h: '6. Your band\'s content stays yours', p: ['Songs, setlists, flyers, photos, logos, messages and anything else your band uploads or makes belongs to your band (or to whoever owns it, such as the photographer). You give {app} only the permission it needs to store your content and show it to your band, and to the people you choose to share it with, while you use the app. You confirm you have the right to upload what you upload.'] },
      { h: '7. Sharing your finished work is fine', p: ['Share your finished flyers, setlists and gig details as you normally would: on social media, by text, at the venue. That is what the app is for.'] },
      { h: '8. Keep unreleased features confidential', p: ['The beta app itself is not public yet. Please don\'t post screenshots, recordings or descriptions of the app\'s unreleased screens or features outside your band without {host}\'s OK. Your own band\'s content (point 7) is not covered by this.'] },
      { h: '9. Feedback', p: ['If you send ideas or reports (⋮ → Send feedback), {host} may use them to improve {app} without paying you or crediting you. You don\'t have to send any. Feedback reports include the text you write, the screen you sent it from, the app build, a screenshot only if you choose to attach one, and, only if you leave the box ticked, a short list of app problems your phone noticed (the error message, the screen and the time; emails and long numbers are removed first).'] },
      { h: '10. It\'s a beta', p: ['The app may change, break, lose data or end. Keep your own copies of anything important (setlists, contacts, pay records). The app is provided as it is, without promises that it will work for any particular purpose, as far as the law allows.'] },
      { h: '11. Changes', p: ['If these terms change in a way that matters, for example what is collected, the app shows the new terms and asks you again before collecting anything new.'] },
      { h: '12. Questions', p: ['Ask {host}.'] }
    ]
  };

  var DOCS = { terms: TERMS, privacy: PRIVACY };

  /** The page's body as HTML (no header): Last updated, intro, sections. */
  function bodyHtml(kind, cfg) {
    cfg = cfg || CONFIG;
    var d = DOCS[kind] || TERMS;
    var out = '<p class="lg-updated">Last updated: ' + esc(longDate(cfg.lastUpdated)) + '</p>' + (d.intro ? '<p class="lg-p">' + fill(d.intro, cfg) + '</p>' : '');
    d.sections.forEach(function (s) {
      out += '<h3 class="lg-h">' + fill(s.h, cfg) + '</h3>';
      shown(s.p, cfg).forEach(function (p) { out += '<p class="lg-p">' + fill(p, cfg) + '</p>'; });
      if (s.ul) out += '<ul class="lg-ul">' + s.ul.map(function (li) { return '<li>' + fill(li, cfg) + '</li>'; }).join('') + '</ul>';
      (s.after || []).forEach(function (p) { out += '<p class="lg-p">' + fill(p, cfg) + '</p>'; });
      if (s.rows) out += '<div class="lg-rows">' + shown(s.rows, cfg).map(function (r) {
        return '<div class="lg-row"><b class="lg-what">' + fill(r[0], cfg) + '</b><span><i>Why:</i> ' + fill(r[1], cfg) + '</span><span><i>Who can see it:</i> ' + fill(r[2], cfg) + '</span></div>';
      }).join('') + '</div>';
    });
    return out;
  }
  /** Every word a reader sees on a page (for tests): tags stripped. */
  function plainText(kind, cfg) {
    return bodyHtml(kind, cfg).replace(/<\/(p|h3|li|div|span)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  }

  // ── The page: a full-height sheet over whatever is open (the sign-up form, a gate card, Privacy & data). ──
  var stack = [];
  function closeSvg() { return root._ootCloseSvg || '×'; }
  /** Opens a page. Closing it (✕, Back at the bottom, or the phone's Back) returns to exactly what was under it. */
  function open(kind) {
    if (!root.document) return null;
    kind = kind === 'privacy' ? 'privacy' : 'terms';
    var doc = root.document;
    var ov = doc.getElementById('oot-legal');
    if (!ov) { ov = doc.createElement('div'); ov.id = 'oot-legal'; doc.body.appendChild(ov); }
    ov.className = 'oot-sheet-ov oot-legal-ov';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'oot-legal-t');
    ov.setAttribute('data-kind', kind);
    var d = DOCS[kind];
    var other = kind === 'terms' ? 'privacy' : 'terms';
    ov.innerHTML = '<div class="onb-card oot-sheet-card oot-legal-card">' +
      '<div class="lg-head"><div class="onb-brand" id="oot-legal-t">' + esc(d.title) + '</div>' +
      '<button type="button" class="oot-x oot-close lg-close" aria-label="Back">' + closeSvg() + '</button></div>' +
      '<div class="lg-tabs" role="tablist">' +
        '<button type="button" role="tab" class="lg-tab" data-k="terms" aria-selected="' + (kind === 'terms') + '">Terms</button>' +
        '<button type="button" role="tab" class="lg-tab" data-k="privacy" aria-selected="' + (kind === 'privacy') + '">Privacy policy</button></div>' +
      '<div class="lg-body">' + bodyHtml(kind) + '</div>' +
      '<button type="button" class="onb-link lg-other">Read the ' + esc(DOCS[other].title === 'Terms' ? 'Terms' : 'Privacy policy') + '</button>' +
      '<button type="button" class="onb-secondary lg-back">Back</button></div>';
    ov.style.display = 'flex';
    if (stack.indexOf(ov) < 0) stack.push(ov);
    var q = function (s) { return ov.querySelector(s); };
    q('.lg-close').onclick = close;
    q('.lg-back').onclick = close;
    q('.lg-other').onclick = function () { open(other); };
    Array.prototype.forEach.call(ov.querySelectorAll('.lg-tab'), function (b) { b.onclick = function () { if (b.getAttribute('data-k') !== kind) open(b.getAttribute('data-k')); }; });
    var card = q('.oot-legal-card'); if (card) card.scrollTop = 0;
    try { q('.lg-close').focus({ preventScroll: true }); } catch (e) {}
    return ov;
  }
  function isOpen() { var ov = root.document && root.document.getElementById('oot-legal'); return !!(ov && ov.style.display !== 'none'); }
  /** Closes the page (the phone's Back calls this first). true when there was one to close. */
  function close() {
    var ov = root.document && root.document.getElementById('oot-legal');
    if (!ov || ov.style.display === 'none') return false;
    ov.remove(); stack.length = 0;
    try { if (/[?&]legal=/.test(root.location.search)) { var u = new URL(root.location.href); u.searchParams.delete('legal'); root.history.replaceState(null, '', u.toString()); } } catch (e) {}
    return true;
  }

  // ── The agreement ──
  /** The one checkbox (sign-up, and a new Google account's step). Names are buttons that open the pages. */
  function agreeHtml(cls) {
    return '<div class="onb-agree ' + (cls || '') + '"><label class="lg-agree-row"><input type="checkbox" class="onb-terms" aria-describedby="onb-terms-txt">' +
      '<span id="onb-terms-txt">I\u2019m 18 or older and agree to the <button type="button" class="lg-link lg-open-terms">Terms</button> and <button type="button" class="lg-link lg-open-privacy">Privacy policy</button></span></label></div>';
  }
  /** Wires a card's checkbox: its links open the pages (the form stays as typed), and `gate` buttons wait for the tick. */
  function wireAgree(card, gate) {
    var box = card.querySelector('.onb-terms');
    var btns = (gate || []).filter(Boolean);
    var sync = function () { btns.forEach(function (b) { b.disabled = !box.checked; b.setAttribute('aria-disabled', String(!box.checked)); }); };
    Array.prototype.forEach.call(card.querySelectorAll('.lg-open-terms, .lg-open-privacy'), function (b) {
      b.onclick = function (e) { e.preventDefault(); e.stopPropagation(); open(b.classList.contains('lg-open-privacy') ? 'privacy' : 'terms'); };
    });
    if (box) { box.onchange = sync; sync(); }
    return { ticked: function () { return !!(box && box.checked); }, sync: sync };
  }
  /** Writes the agreement to users/{uid} (server time). Resolves once saved. */
  function record(db, uid, serverTime) {
    var doc = { termsV: CONFIG.version, termsAt: serverTime };
    return db.doc('users/' + uid).set(doc, { merge: true }).then(function () { remember(uid); });
  }
  function storeKey(uid) { return 'oot_terms_ok:' + uid; }
  /** They agreed to this version on this phone, whether or not the save got there. Only the card's words depend on it. */
  function gave(uid) { try { root.localStorage.setItem('oot_terms_gave:' + uid, CONFIG.version); } catch (e) {} }
  function hasGiven(uid) { try { return root.localStorage.getItem('oot_terms_gave:' + uid) === CONFIG.version; } catch (e) { return false; } }
  function remember(uid) { try { root.localStorage.setItem(storeKey(uid), CONFIG.version); } catch (e) {} }
  /** true when this account has agreed to the current version (this phone remembers it; else the record says so). A record
   *  still on its way from this phone counts for this opening only: it's remembered once the server has it, else asked again. */
  function agreed(db, uid) {
    try { if (root.localStorage.getItem(storeKey(uid)) === CONFIG.version) return Promise.resolve(true); } catch (e) {}
    return db.doc('users/' + uid).get().then(function (s) {
      var ok = !!(s.exists && (s.data() || {}).termsV === CONFIG.version);
      if (ok && !(s.metadata && s.metadata.hasPendingWrites)) remember(uid);
      return ok;
    });
  }
  /** Version-change rule: an agreement counts only for the version it names. */
  function current(rec, cfg) { return !!(rec && rec.termsV === (cfg || CONFIG).version); }

  var api = {
    CONFIG: CONFIG, DOCS: DOCS, bodyHtml: bodyHtml, plainText: plainText, longDate: longDate, contactSet: contactSet,
    assistOn: assistOn, open: open, close: close, isOpen: isOpen, agreeHtml: agreeHtml, wireAgree: wireAgree, record: record, agreed: agreed, gave: gave, hasGiven: hasGiven, current: current
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.OOT_LEGAL = api;
  // ?legal=terms | ?legal=privacy (the public beta page's links, or a link anyone shares): the page opens on load.
  if (root.document && root.location) root.document.addEventListener('DOMContentLoaded', function () {
    try { var k = new URLSearchParams(root.location.search).get('legal'); if (k === 'terms' || k === 'privacy') open(k); } catch (e) {}
  });
})(typeof window !== 'undefined' ? window : globalThis);
