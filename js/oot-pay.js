/**
 * Pay tab for private bands (Rich, Dec 9: PAY-SHARES, PAY-REIMB, PAY-PAID, PAY-SETTLE, PAY-REPORT).
 *
 *   - Log gig pay: equal split by default (one sentence, "Change" to open it). Who played (untick who missed it; a
 *     sub by name), shares per person (whole or fractional: 1.5 for the drummer who brought the PA and ran sound, with
 *     a reason), a flat amount off the top instead (a sub's $150), and expenses a bandmate paid out of pocket (paid
 *     back to them, apart from their pay). Who played and each person's amount are frozen on the payout.
 *   - The payout sheet: each person's pay, what's paid back to them, Paid · Venmo or Owed; owners and admins mark
 *     people paid (cash, Venmo, Zelle, check, other) one at a time or all at once; share it as text.
 *   - Balances: "Band owes you $85.00" for everyone; owners and admins see everyone's, settle up, and add a
 *     reimbursement not tied to a gig.
 *   - Pay report: a year, per month, pay and reimbursements apart; .csv and share as text. Musicians see their own;
 *     owners and admins anyone's, or everyone's.
 *
 * Arithmetic: js/oot-money.js (shares) and js/oot-pay-ledger.js (balances, reports). r968's original app is unchanged:
 * everything here runs only in a private band (body.oot-band-mode). index.html calls the hooks at the end of this file.
 */
(function () {
  'use strict';
  var personBack = null;   // Who’s owed → a person: closing that person's sheet goes back to Who’s owed (PAY-CONSISTENCY).
  var M = function () { return window.OOT_MONEY; };
  var L = function () { return window.OOT_PAY_LEDGER; };
  function editing() { try { return !!(window.OOT_PAY_EDIT && OOT_PAY_EDIT.active()); } catch (e) { return false; } }
  function editHook(name) { try { if (window.OOT_PAY_EDIT && OOT_PAY_EDIT[name]) return OOT_PAY_EDIT[name].apply(null, [].slice.call(arguments, 1)); } catch (e) { try { console.warn('[pay-edit] ' + name, e); } catch (_) {} } return undefined; }
  function on() { try { return typeof _ootIsBandMode === 'function' && _ootIsBandMode(); } catch (e) { return false; } }
  function admin() { try { return _ootIsBandAdmin(); } catch (e) { return false; } }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function me() { return String(typeof ME !== 'undefined' ? ME : ''); }
  function roster() { try { return _ootPayRoster(); } catch (e) { return []; } }
  function entries() { return (typeof pay !== 'undefined' && pay) ? pay : []; }
  function fmt(c) { return M().format(c); }
  function today() { try { return _ootLocalDateKey(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function dateLabel(k) { try { return _ootPayDateLabel(k); } catch (e) { return k; } }
  function slug(s) { return String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
  /** A request's person, by name from the roster (PAY-FIX: the saved toName is the asker's own words). */
  function whoIs(r, fallback) {
    var m = roster().find(function (x) { return String(x.id) === String(r && r.to); });
    return (m && m.name) || fallback || 'Bandmate';
  }
  function sharesText(n) { return String(Math.round(n * 100) / 100); }

  // ── Styles (Stage Blue, COLOUR-E: tokens from css/oot-sheets.css; Stage Blue page and #244a85 cards in dark, white cards in light)
  var css = [
    // Split gig pay (#pf) inside its Pay sheet (PAY-CONSISTENCY, Dec 11): the sheet gives the title, ×, surface, gold
    // sentence-case labels (.onb-label), inputs (.onb-input) and the gold Add (.onb-primary); this only spaces it.
    '.oot-pay-sheet #pf.pay-form{gap:0;}',
    '.oot-pay-sheet #pf .onb-label{display:block;margin:12px 0 0;}',
    '.oot-pay-sheet #pf .onb-label:first-child{margin-top:0;}',
    '.oot-pay-sheet #pf .onb-input{margin-top:6px;}',
    '.oot-pay-sheet #pf .ps-actions .onb-primary{width:100%;}',
    '.oot-pay-sheet #pf #pay-split{margin-top:16px;}',
    '#pay-split{margin:6px 0 4px;display:flex;flex-direction:column;gap:8px;font-family:"Exo 2",sans-serif;}',
    '#pay-split .psx-card{background:var(--sh-card,#244a85);border:1px solid rgba(169,201,242,.28);border-radius:12px;padding:10px 12px;}',
    'body.light #pay-split .psx-card{background:#fff;border-color:#c3d4ec;}',
    '#pay-split .psx-head{display:flex;align-items:center;gap:10px;}',
    '#pay-split .psx-what{flex:1;min-width:0;}',
    '#pay-split .psx-line{font-size:15px;font-weight:700;color:#fff;}',
    '#pay-split .psx-pick{margin-top:10px;padding:10px;border-radius:12px;border:1px solid rgba(74,158,255,.45);background:rgba(10,22,40,.35);display:grid;gap:8px;}',
    'body.light #pay-split .psx-pick{background:#f3f7fd;border-color:#9db4d8;}',
    '#pay-split .psx-picks{display:grid;gap:6px;max-height:260px;overflow:auto;}',
    '#pay-split .psx-pickone{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;min-height:48px;padding:8px 12px;border-radius:10px;border:1px solid rgba(74,158,255,.45);background:transparent;color:inherit;font:inherit;cursor:pointer;}',
    '#pay-split .psx-pickone b{font-size:15px;} #pay-split .psx-pickone small{font-size:13px;color:var(--sh-muted,#c3d3ec);}',
    'body.light #pay-split .psx-pickone{border-color:#9db4d8;} body.light #pay-split .psx-pickone small{color:var(--sh-muted,#4a5d7e);}',
    '#pay-split .psx-pickacts{display:flex;justify-content:space-between;}',
    '#pay-split .psx-sub{font-size:13px;color:var(--sh-muted,#c3d3ec);margin-top:2px;}',
    'body.light #pay-split .psx-line{color:#0b1830;} body.light #pay-split .psx-sub{color:var(--sh-muted,#4a5d7e);}',
    '#pay-split .psx-btn{min-height:40px;padding:0 14px;border-radius:12px;border:1.5px solid rgba(169,201,242,.75);background:transparent;color:#e6f0ff;font:600 14px "Exo 2",sans-serif;cursor:pointer;touch-action:manipulation;white-space:nowrap;}',
    'body.light #pay-split .psx-btn{border-color:#5b7fb6;color:#12346e;}',
    '#pay-split .psx-link{background:none;border:0;padding:8px 2px;color:#d6e4f7;font:600 14px "Exo 2",sans-serif;text-decoration:underline;text-underline-offset:3px;cursor:pointer;text-align:left;}',
    'body.light #pay-split .psx-link{color:#1e3f74;}',
    '#pay-split .psx-people{margin-top:8px;border-top:1px solid rgba(255,255,255,.14);}',
    'body.light #pay-split .psx-people{border-top-color:#cfdcef;}',
    '#pay-split .psx-p{padding:9px 0;border-bottom:1px solid rgba(255,255,255,.10);}',
    'body.light #pay-split .psx-p{border-bottom-color:#e1e9f5;}',
    '#pay-split .psx-row{display:flex;align-items:center;gap:8px;}',
    '#pay-split .psx-name{flex:1;min-width:0;display:flex;align-items:center;gap:8px;font-size:15px;font-weight:600;color:#fff;}',
    '#pay-split .psx-name input[type=checkbox]{width:22px;height:22px;accent-color:#f5c518;flex:0 0 auto;margin:0;}',
    '#pay-split .psx-name span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
    '#pay-split .psx-p[data-on="0"] .psx-name{color:#8ea3c4;font-weight:400;}',
    'body.light #pay-split .psx-name{color:#0b1830;} body.light #pay-split .psx-p[data-on="0"] .psx-name{color:#7b8aa3;}',
    '#pay-split .psx-amt{min-width:76px;text-align:right;font-size:15px;font-weight:700;color:#fff;font-variant-numeric:tabular-nums;}',
    'body.light #pay-split .psx-amt{color:#0b1830;}',
    '#pay-split .psx-ctl{display:flex;align-items:center;gap:6px;margin:8px 0 0 30px;flex-wrap:wrap;}',
    '#pay-split .psx-step{display:flex;align-items:center;border:1.5px solid rgba(169,201,242,.6);border-radius:12px;overflow:hidden;}',
    'body.light #pay-split .psx-step{border-color:#9db4d6;}',
    '#pay-split .psx-step button{width:40px;height:40px;border:0;background:transparent;color:#e6f0ff;font-size:20px;cursor:pointer;touch-action:manipulation;}',
    'body.light #pay-split .psx-step button{color:#12346e;}',
    '#pay-split .psx-step input{width:52px;height:40px;border:0;border-left:1px solid rgba(169,201,242,.4);border-right:1px solid rgba(169,201,242,.4);background:transparent;color:#fff;text-align:center;font:700 16px "Exo 2",sans-serif;-moz-appearance:textfield;}',
    '#pay-split input::-webkit-outer-spin-button,#pay-split input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0;}',
    'body.light #pay-split .psx-step input{color:#0b1830;}',
    '#pay-split .psx-unit{font-size:13px;color:var(--sh-muted,#c3d3ec);}',
    '#pay-split .psx-in{height:40px;box-sizing:border-box;border-radius:12px;border:1px solid rgba(169,201,242,.45);background:var(--sh-input-bg,#0d2650);color:#fff;font:16px "Exo 2",sans-serif;padding:0 10px;min-width:0;}',
    'body.light #pay-split .psx-in{background:#fff;border-color:#9db4d6;color:#0b1830;}',
    '#pay-split .psx-in::placeholder{color:#9fb3d1;font-style:italic;} body.light #pay-split .psx-in::placeholder{color:#6b7f9e;}',
    '#pay-split .psx-in:focus,#pay-split .psx-step input:focus{outline:2px solid #f5c518;outline-offset:1px;}',
    '#pay-split .psx-money{width:110px;}',
    '#pay-split .psx-note{flex:1 1 150px;}',
    '#pay-split .psx-mode{background:none;border:0;color:#d6e4f7;font:600 13px "Exo 2",sans-serif;text-decoration:underline;text-underline-offset:3px;cursor:pointer;padding:8px 4px;}',
    'body.light #pay-split .psx-mode{color:#1e3f74;}',
    '#pay-split .psx-x{width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.10);color:#d6e4f7;font-size:18px;cursor:pointer;flex:0 0 auto;}',
    'body.light #pay-split .psx-x{background:#dce7f6;color:#1e3f74;}',
    '#pay-split .psx-cost{display:grid;grid-template-columns:1fr 110px 40px;gap:6px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.10);}',
    '#pay-split .psx-cost select{grid-column:1 / span 3;}',
    'body.light #pay-split .psx-cost{border-bottom-color:#e1e9f5;}',
    '#pay-split .psx-sum{font-size:14px;color:var(--sh-muted,#c3d3ec);font-variant-numeric:tabular-nums;}',
    '#pay-split .psx-sum div{display:flex;justify-content:space-between;gap:10px;padding:2px 0;}',
    '#pay-split .psx-sum .psx-total{border-top:1px solid rgba(255,255,255,.2);margin-top:4px;padding-top:6px;color:#fff;font-weight:700;font-size:15px;}',
    'body.light #pay-split .psx-sum{color:var(--sh-muted,#4a5d7e);} body.light #pay-split .psx-sum .psx-total{color:#0b1830;border-top-color:#cfdcef;}',
    '#pay-split .psx-warn{color:#ffd36b;font-size:13px;margin-top:6px;} body.light #pay-split .psx-warn{color:#6b4d00;}',
    // The Pay tab: balances and the report button.
    '#pay-balances{margin:0;font-family:"Exo 2",sans-serif;}',
    // PAY-CONSISTENCY (Dec 11): one heading pattern on Pay, a gold section title above its card ("Who’s owed", "Pay log",
    // "My requests"…), with the same 24 px between the green + New pay entry and each section.
    '#sc-pay .sh.pay-sec-head{margin:24px 0 10px !important;padding-left:10px !important;}',   // the inset index.html gives "Pay log" (r669)
    // Who’s owed: one row in its card, how many and how much (the bandleader: "it dominates that screen"); a tap opens its sheet.
    '#pay-split .psx-why-wrap{display:flex;flex-wrap:wrap;gap:6px;flex:1 1 100%;min-width:0;}',
    '#pay-split .psx-why{flex:1 1 180px;min-width:0;min-height:40px;}',
    '#pay-split .psx-why-wrap .psx-note{flex:1 1 100%;min-width:0;}',
    '#pay-split .psx-why.psx-need{border-color:#ff8a8a !important;box-shadow:0 0 0 2px rgba(255,138,138,.35);}',
    '#pay-balances .pb-card{background:#101e34;border:1px solid rgba(169,201,242,.22);border-radius:12px;padding:4px 12px;}',
    'body.light #pay-balances .pb-card{background:#fff;border-color:#c3d4ec;}',
    '#pay-balances .pb-row{display:flex;align-items:center;gap:10px;width:100%;background:none;border:0;border-bottom:1px solid rgba(255,255,255,.08);padding:11px 0;text-align:left;cursor:pointer;color:#fff;font:600 15px "Exo 2",sans-serif;touch-action:manipulation;min-height:48px;}',
    '#pay-balances .pb-row:last-child{border-bottom:0;}',
    'body.light #pay-balances .pb-row{color:#0b1830;border-bottom-color:#e1e9f5;}',
    '#pay-balances .pb-row .pb-who{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
    '#pay-balances .pb-row .pb-amt{font-variant-numeric:tabular-nums;color:#ffd36b;font-weight:700;}',
    'body.light #pay-balances .pb-row .pb-amt{color:#6b4d00;}',
    '#pay-balances .pb-row[data-sign="neg"] .pb-amt{color:#ffb0b6;} body.light #pay-balances .pb-row[data-sign="neg"] .pb-amt{color:#a8241c;}',
    '#pay-balances .pb-row[data-sign="zero"] .pb-amt{color:#6fe3b8;} body.light #pay-balances .pb-row[data-sign="zero"] .pb-amt{color:#0a6e4c;}',
    '#pay-balances .pb-chev{color:#8ea3c4;font-size:18px;}',
    '#pay-balances .pb-sub{font-size:12.5px;color:#c2d2ea;font-weight:400;} body.light #pay-balances .pb-sub{color:#46597a;}',
    '#pay-balances .pb-links{display:flex;gap:8px;margin:8px 0 2px;flex-wrap:wrap;}',
    // Status on a payout row: a dot and a word.
    '.pay-log-row .pl-status{white-space:nowrap;}',
    '.pl-dot{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:5px;vertical-align:1px;background:currentColor;}',
    '.pl-paid{color:#6fe3b8 !important;} .pl-owed{color:#ffd36b !important;} .pl-neg{color:#ffb0b6 !important;}',
    'body.light .pl-paid{color:#0a6e4c !important;} body.light .pl-owed{color:#6b4d00 !important;} body.light .pl-neg{color:#a8241c !important;}',
    // Sheets (the Stage Blue .oot-sheet-card gives surface, title, buttons): rows and amounts.
    '.oot-pay-sheet .ps-row{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:10px 2px;border-bottom:1px solid var(--sh-line);font-size:15px;}',
    '.oot-pay-sheet .ps-row > div:first-child{flex:1;min-width:0;}',
    '.oot-pay-sheet .ps-row b{font-variant-numeric:tabular-nums;font-size:16px;color:var(--sh-value);}',
    '.oot-pay-sheet .ps-who{font-weight:600;color:var(--sh-value);}',
    '.oot-pay-sheet .ps-how,.oot-pay-sheet .ps-back{font-size:13px;color:var(--sh-muted);margin-top:2px;}',
    '.oot-pay-sheet .ps-right{text-align:right;flex:0 0 auto;display:flex;flex-direction:column;align-items:flex-end;gap:4px;}',
    '.oot-pay-sheet .ps-st{font-size:13px;font-weight:600;}',
    '.oot-pay-sheet .ps-st.paid{color:var(--sh-ok);} .oot-pay-sheet .ps-st.owed{color:var(--sh-warn);} .oot-pay-sheet .ps-st.neg{color:var(--sh-bad);} .oot-pay-sheet .ps-st.self{color:var(--sh-muted);}',
    '.oot-pay-sheet .ps-mini{min-height:36px;padding:0 12px;border-radius:10px;border:1.5px solid var(--sh-secondary-line);background:transparent;color:var(--sh-secondary-ink);font:600 13px "Exo 2",sans-serif;cursor:pointer;}',
    '.oot-pay-sheet .ps-quiet{background:none;border:0;color:var(--sh-quiet-ink);font:600 13px "Exo 2",sans-serif;text-decoration:underline;text-underline-offset:3px;cursor:pointer;padding:6px 0;}',
    '.oot-pay-sheet .ps-basis{font-size:13.5px;color:var(--sh-muted);margin:4px 0 8px;line-height:1.4;}',
    // A payout's "Split by shares…" line: index.html's #oot-pay-split rule painted it #c5cee0, 1.3:1 on the light sheet.
    '#oot-pay-split.oot-pay-sheet .ps-basis{color:var(--sh-muted);} #oot-pay-split.oot-pay-sheet .ps-basis[data-basis="unestablished"]{color:var(--sh-warn);}',
    '.oot-pay-sheet .ps-costs{font-size:13.5px;color:var(--sh-muted);margin:0 0 8px;line-height:1.45;}',
    '.oot-pay-sheet .ps-actions{display:flex;flex-direction:column;gap:8px;margin-top:14px;}',
    '.oot-pay-sheet .ps-actions .onb-primary,.oot-pay-sheet .ps-actions .onb-secondary{margin-top:0;min-height:48px;font-size:15px;}',
    '.oot-pay-sheet .ps-remove{width:100%;min-height:44px;border-radius:12px;border:1.5px solid var(--sh-bad);background:transparent;color:var(--sh-bad);font:700 14px "Exo 2",sans-serif;cursor:pointer;}',
    '.oot-pay-sheet .ps-big{font-family:"Russo One","Exo 2",sans-serif;font-size:22px;color:var(--sh-value);margin:2px 0 4px;}',
    '.oot-pay-sheet .ps-big.owed{color:var(--sh-warn);} .oot-pay-sheet .ps-big.neg{color:var(--sh-bad);} .oot-pay-sheet .ps-big.paid{color:var(--sh-ok);}',
    '.oot-pay-sheet .fly-seg{flex-wrap:wrap;}',
    '.oot-pay-sheet .fly-seg button{min-height:44px;flex:1 1 30%;}',
    '.oot-pay-sheet table{width:100%;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums;}',
    '.oot-pay-sheet th{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--sh-label);text-align:right;padding:6px 4px;font-weight:700;}',
    '.oot-pay-sheet th:first-child,.oot-pay-sheet td:first-child{text-align:left;}',
    '.oot-pay-sheet td{padding:8px 4px;border-top:1px solid var(--sh-line);text-align:right;color:var(--sh-value);}',
    '.oot-pay-sheet tr.pr-total td{font-weight:700;border-top:2px solid var(--sh-line-strong);}',
    '.oot-pay-sheet .pr-note{font-size:12.5px;color:var(--sh-muted);margin-top:10px;line-height:1.4;}',
    '.oot-pay-sheet .onb-label{margin-top:12px;}',
    '#pay-split .psx-cost.psx-locked{grid-template-columns:1fr auto;align-items:center;}',
    '#pay-split .psx-locked .psx-sub b{color:#fff;} body.light #pay-split .psx-locked .psx-sub b{color:#0b1830;}',
    '.oot-pay-sheet .pm-links{display:flex;flex-direction:column;gap:8px;margin-top:6px;}',
    '.oot-pay-sheet .pm-links .onb-secondary{margin-top:0;min-height:48px;font-size:15px;}',
    '.oot-pay-sheet .pm-zelle{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;border:1px solid var(--sh-line);border-radius:12px;color:var(--sh-value);font-size:15px;}',
    '.oot-pay-sheet .rq-photo-preview{display:block;max-width:100%;max-height:200px;border-radius:10px;margin-top:6px;object-fit:contain;}',
    '.oot-pay-sheet .rq-photo-pick{box-sizing:border-box;}',
    '.oot-pay-sheet .rq-for{margin:0 0 10px;}',
    '#pay-balances .pb-card + .pb-card{margin-top:10px;}',
    '#pay-balances .pb-row[data-request] .pb-who{white-space:normal;line-height:1.3;}',
    // The log's rows inside its sheet: the Pay tab's card look (css/oot-colour-e.css scopes it to #sc-pay).
    '#oot-pay-log#oot-pay-log #pl .pay-log-row{background:var(--sh-card) !important;background-image:none !important;border:1px solid var(--sh-card-edge,transparent) !important;border-radius:13px !important;box-shadow:none !important;padding:12px 14px !important;margin:0 0 8px !important;min-height:64px;}',
    '#oot-pay-log#oot-pay-log #pl .pay-log-row > div:nth-child(2) > div:first-child{color:var(--sh-value) !important;font-size:15px !important;}',
    '#oot-pay-log#oot-pay-log #pl .pay-log-row > div:nth-child(2) > div:nth-child(2){color:var(--sh-muted) !important;font-size:13px !important;}',
    '#oot-pay-log#oot-pay-log #pl .pay-log-row [data-pay-net]{color:var(--sh-value) !important;font-family:"Exo 2",sans-serif !important;font-weight:700 !important;font-size:16px !important;}',
    '#oot-pay-log#oot-pay-log #pl .pay-log-row [data-pay-net] + div{color:var(--sh-muted) !important;font-size:13px !important;margin-top:2px;}',
    '#oot-pay-log#oot-pay-log #pl .pay-log-row .pay-log-icon{background:var(--sh-quiet-bg) !important;border:0 !important;box-shadow:none !important;color:var(--sh-icon) !important;}',
    '#oot-pay-log#oot-pay-log #pl .pay-empty{color:var(--sh-muted) !important;}',
    '#oot-pay-log #pl{margin-top:10px;}',
    // Remove this payout…: "Also undo the N payments" in the confirm.
    '#app-confirm .ps-undo-pm{display:flex;align-items:center;gap:10px;margin-top:12px;font-weight:600;text-align:left;cursor:pointer;}',
    '#app-confirm .ps-undo-pm input{width:22px;height:22px;flex:0 0 auto;margin:0;accent-color:#f5c518;}',
    '.oot-pay-sheet .pp-pm-acts{display:flex;gap:14px;}',
    // How to pay me → I prefer, and Settle up / Mark paid → How: the chosen method keeps the sheets' selected chip
    // (filled, css/oot-sheets.css) with a check mark, so in dark mode the pale fill reads as chosen, not greyed out.
    '.oot-pay-sheet :is(.hp-prefer, .pm-how) button[aria-pressed="true"]::before{content:"\\2713\\00a0";}',
    // PAY-REWORK (Dec 26): "3 bandmates to pay · $313.33 ›", a slim notice under the summary (only when someone is owed);
    // a tap opens Who’s owed. Nothing owed: a quiet "✓ Everyone’s paid" line.
    '#pay-balances .pb-notice{background:rgba(16,30,52,.92);border:1px solid rgba(255,211,107,.38);border-radius:12px;padding:0 12px;}',
    'body.light #pay-balances .pb-notice{background:#fffaf0;border-color:#e6c766;}',
    '#pay-balances .pb-notice .pb-row{min-height:46px;padding:8px 0;font-size:14.5px;}',
    '#pay-balances .pb-notice .pb-ico{font-size:17px;line-height:1;flex:0 0 auto;}',
    '#pay-balances .pb-notice .pb-amt{color:#ffd36b;} body.light #pay-balances .pb-notice .pb-amt{color:#6b4d00;}',
    '#pay-balances .pb-settled{display:flex;align-items:center;gap:6px;margin:2px 6px 0;font:600 13.5px "Exo 2",sans-serif;color:#fff;}',
    '#pay-balances .pb-settled > span{color:#6fe3b8;font-weight:800;}',   // white words on the bright blue; the green check carries the colour
    'body.light #pay-balances .pb-settled{color:#0a6e4c;}',
    'body.light #pay-balances .pb-settled > span{color:#0a6e4c;}',
    '#pay-balances .pb-you{display:inline-block;font:700 11px "Exo 2",sans-serif;color:#9cc7ff;background:rgba(127,178,255,.16);border-radius:6px;padding:1px 6px;margin-right:3px;vertical-align:1px;}',
    'body.light #pay-balances .pb-you{color:#1a56c4;background:#e8f0fb;}',
    '#pay-balances > :first-child{margin-top:0;}',
    '#pay-balances .pb-card + .pb-card, #pay-balances .pb-card + .pb-settled{margin-top:10px;}',
    // The musician's lock line: who sees their pay (PAY-OPEN-SETTING's words).
    '#sc-pay #pay-vis.pay-vis-mine{display:flex;flex-wrap:nowrap;gap:8px;align-items:flex-start;margin:14px 8px 0;padding:0;font:400 13px/1.45 "Exo 2",sans-serif;color:#dbe6f7;}',
    'body.light #sc-pay #pay-vis.pay-vis-mine{color:#4a5d7e;}',
    // + New transaction → "What kind of transaction?": large rows, an icon tile, the name and a plain line under it.
    '#oot-pay-kind .pk-list{display:flex;flex-direction:column;gap:10px;margin-top:6px;}',
    '#oot-pay-kind .pk-row{display:flex;align-items:center;gap:14px;width:100%;min-height:72px;padding:12px 14px;border-radius:14px;border:1px solid var(--sh-card-edge,rgba(169,201,242,.28));background:var(--sh-card,#244a85);color:var(--sh-value,#fff);text-align:left;font:inherit;cursor:pointer;touch-action:manipulation;}',
    '#oot-pay-kind .pk-ico{width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:21px;background:var(--sh-quiet-bg,rgba(127,178,255,.2));flex:0 0 auto;}',
    '#oot-pay-kind .pk-w{flex:1;min-width:0;}',
    '#oot-pay-kind .pk-row b{display:block;font:700 16.5px "Exo 2",sans-serif;color:var(--sh-value,#fff);}',
    '#oot-pay-kind .pk-row small{display:block;font-size:13.5px;line-height:1.35;color:var(--sh-muted,#c3d3ec);margin-top:3px;}',
    '.oot-pay-sheet #pf .pay-income-note{margin:0 0 4px;font-size:14px;line-height:1.45;}',
    '#pf[data-kind="income"] .psx-costs{display:none !important;}',
    // SHEET-ACTIONS (the bandleader approved, Dec 26): a centred equal pair, 140 x 44 with a 10 px gap (or one centred
    // primary at 290), never full width; the one solid primary on the left; a decline-type choice solid grey (red is
    // only for delete); extra choices quiet links; the delete can (the standard 40 px) centred at the bottom, alone.
    '.oot-pay-sheet .ps-actions.oot-acts{flex-direction:row;flex-wrap:wrap;justify-content:center;align-items:center;gap:10px;}',
    // The :not(#…) chain outranks the app's full-width sheet buttons (css/oot-accounts.css), as theirs outranks legacy rules.
    '.oot-pay-sheet .oot-sheet-card .ps-actions.oot-acts > button:not(#oot-z1):not(#oot-z2):not(#oot-z3):not(#oot-z4){display:inline-flex !important;align-items:center;justify-content:center;width:140px !important;flex:0 0 140px !important;min-width:0 !important;max-width:100% !important;min-height:44px !important;height:44px !important;padding:0 8px !important;border-radius:12px !important;font-size:15px !important;font-weight:700 !important;margin:0 !important;white-space:nowrap !important;}',
    '.oot-pay-sheet .oot-sheet-card .ps-actions.oot-acts > button:only-of-type:not(#oot-z1):not(#oot-z2):not(#oot-z3):not(#oot-z4){width:290px !important;flex-basis:290px !important;}',
    '.oot-pay-sheet .ps-actions.oot-acts > label{flex:1 1 100%;}',
    '.oot-pay-sheet .oot-sheet-card .ps-actions.oot-acts > button.ps-grey:not(#oot-z1):not(#oot-z2):not(#oot-z3):not(#oot-z4){background:#4f6688 !important;color:#fff !important;-webkit-text-fill-color:#fff !important;border:0 !important;}',
    'body.light .oot-pay-sheet .oot-sheet-card .ps-actions.oot-acts > button.ps-grey:not(#oot-z1):not(#oot-z2):not(#oot-z3):not(#oot-z4){background:#bfcbde !important;color:#0b1830 !important;-webkit-text-fill-color:#0b1830 !important;}',
    '.oot-pay-sheet .ps-links{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 16px;margin-top:4px;}',
    '.oot-pay-sheet .ps-quiet.ps-link{font-size:14px;min-height:44px;padding:10px 2px;}',
    '.oot-pay-sheet .oot-trash-foot{display:flex;justify-content:center;align-items:center;margin-top:12px;}',
    '#oot-pay-kind .pk-chev{color:var(--sh-muted,#c3d3ec);font-size:22px;flex:0 0 auto;}'
  ].join('\n');
  function injectCss() {
    if (document.getElementById('oot-pay-style')) return;
    var st = document.createElement('style'); st.id = 'oot-pay-style'; st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }

  // ── The Log gig pay form ──────────────────────────────────────────────────────────────────────────────────────────
  var form = null;   // { people: [{id, name, on, shares, flat (cents|null), mode, note, sub, unavailable}], costs: [{paidBy, label, cents}], open }

  function blackoutOn(memberId, date) {
    try {
      var A = window.OOT_AVAILABILITY;
      return (typeof events !== 'undefined' ? events : []).some(function (e) {
        return e && e.type === 'blackout' && e.date === date && String(e.memberId) === String(memberId) && (!A || A.scopeOf(e) === 'member');
      });
    } catch (e) { return false; }
  }
  function knownSubs() { return subChoices().map(function (x) { return x.name; }); }
  /** SUB-PICK (Rich, Dec 15: "a band with 10 or 20 subs"): everyone who has subbed, one entry each, most recent first:
   *  subs who joined the band (Guests) and subs paid before by name. Each keeps its last gig and last flat fee, so the
   *  same sub is the same person on every payout. */
  function subChoices() {
    var by = {}, key = function (n) { return String(n || '').trim().toLowerCase(); };
    roster().forEach(function (m) { if (m.role === 'guest' && m.name) by[key(m.name)] = { id: String(m.id), name: m.name, joined: true, last: '', flat: null }; });
    entries().forEach(function (e) {
      (e && e.lineup || []).forEach(function (p) {
        if (!p || !p.name) return;
        var k = key(p.name), x = by[k];
        if (!p.sub && !(x && x.joined && String(x.id) === String(p.id))) return;
        if (!x) x = by[k] = { id: String(p.id || ('sub-' + slug(p.name))), name: p.name, joined: false, last: '', flat: null };
        if (String(e.date || '') >= x.last) { x.last = String(e.date || ''); x.flat = p.flat != null ? p.flat : null; }
      });
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return a.last === b.last ? String(a.name || "").localeCompare(String(b.name || "")) : (a.last < b.last ? 1 : -1); });
  }
  function cents(id) { var el = document.getElementById(id); return el ? M().toCents(el.value) : 0; }
  function gigDate() {
    var sel = document.getElementById('pgig');
    try { var g = sel && sel.value ? _ootPayPastGigs().find(function (x) { return x.id === sel.value; }) : null; return g ? g.date : today(); } catch (e) { return today(); }
  }

  function formOpened() {
    if (!on()) return;
    injectCss();
    labelFields();
    var pfEl = document.getElementById('pf'); if (pfEl) pfEl.classList.add('psx-form');
    var date = gigDate();
    form = { open: false, picking: false, costs: [], people: roster().filter(function (m) { return m.role !== 'guest'; }).map(function (m) {
      var away = blackoutOn(m.id, date);
      return { id: String(m.id), name: m.name || 'Bandmate', on: m.role !== 'guest' && !away, shares: 1, flat: null, mode: 'shares', note: '', sub: false, unavailable: away, guest: m.role === 'guest' };
    }) };
    // Paid-back requests approved "with the next gig pay" ride on this payout (owners and admins log it).
    if (admin() && !editing()) nextRequests().forEach(function (r) { form.costs.push({ paidBy: String(r.to), name: whoIs(r), label: r.label, cents: r.cents, requestId: String(r.id), locked: true }); });
    var host = document.getElementById('pay-split');
    if (!host) {
      host = document.createElement('div'); host.id = 'pay-split';
      var addRow = document.querySelector('#pf .r2');
      addRow.parentNode.insertBefore(host, addRow);
      ['pg', 'pe'].forEach(function (id) { var el = document.getElementById(id); if (el) el.addEventListener('input', function () { if (form) refresh(); }); });
    }
    drawForm();
  }
  /**
   * + New pay entry → Split gig pay: the form (#pf in index.html, its fields and adPay unchanged) moves into a Pay sheet
   * while it is open and back to its hidden place on Pay when it closes (×, the backdrop, Back, or after Add).
   */
  var pfEl = null;
  function openFormSheet(title, onClose) {
    closeFormSheet();
    var pf = document.getElementById('pf') || pfEl; if (!pf) return null;
    pfEl = pf;
    if (pf.getAttribute('data-kind')) formKind('gig');   // every sheet starts as gig pay; Other income re-labels it after
    // PAY-EDIT-HISTORY: Edit payout opens the same form, titled "Edit payout" (js/oot-pay-edit.js).
    var ov = sheet('oot-pay-new', typeof title === 'string' ? title : 'Split gig pay', '', { onClose: function () { restoreForm(); if (typeof onClose === 'function') onClose(); } });
    ov.querySelector('.oot-sheet-card').appendChild(pf);
    return ov;
  }
  /**
   * PAY-INCOME (Dec 26, the bandleader's third type): Other income (tips, merch, money that isn't gig pay) is the Split
   * gig pay form with no gig: "What was it?", the amount, any costs taken off, split between the band the same way.
   * It is saved as a payout not on the calendar (the same document and fields), so no new data, rules or sums.
   */
  var FIELDS = { gig: [['pv', 'Venue', 'Where you played'], ['pg', 'Gross pay ($)', 'e.g. 600'], ['pe', 'Expenses taken off the top ($)', 'e.g. bar tab, parking (0 if none)']],
    income: [['pv', 'What was it?', 'e.g. Tips, merch sales'], ['pg', 'Amount ($)', 'e.g. 120'], ['pe', 'Costs taken off the top ($)', 'e.g. merch stock (0 if none)']] };
  function formKind(kind) {
    var pf = document.getElementById('pf') || pfEl; if (!pf) return;
    var inc = kind === 'income';
    if (inc) pf.setAttribute('data-kind', 'income'); else pf.removeAttribute('data-kind');
    FIELDS[inc ? 'income' : 'gig'].forEach(function (x) {
      // Inside the form itself: on close it is already out of the page (its sheet removed) when it is put back.
      var el = pf.querySelector('#' + x[0]), lb = pf.querySelector('label[for="' + x[0] + '"]');
      if (lb && lb.classList.contains('pay-field-label')) lb.textContent = x[1];
      if (el) el.placeholder = x[2];
    });
    ['.pay-gig-label', '#pgig'].forEach(function (q) { var el = pf.querySelector(q); if (el) el.style.display = inc ? 'none' : ''; });
    var note = pf.querySelector('.pay-income-note');
    if (inc && !note) { note = document.createElement('div'); note.className = 'onb-muted pay-income-note'; note.textContent = 'Money that isn’t gig pay, like tips or merch. It’s split between the band the same way, and shows in the Pay log.'; pf.insertBefore(note, pf.firstChild); }
    if (!inc && note) note.remove();
  }
  function openIncome() {
    if (typeof _ootPayOpenForm !== 'function') return;
    _ootPayOpenForm();
    var sel = document.getElementById('pgig');
    if (sel && sel.value !== '') { sel.value = ''; if (typeof _ootPayPickGig === 'function') _ootPayPickGig(); }
    formKind('income');
    // Approved paid-back requests ride on the next gig pay, never on tips: keep them for Split gig pay.
    if (form && form.costs.length) { form.costs = form.costs.filter(function (c) { return !c.requestId; }); drawForm(); }
    var ov = document.getElementById('oot-pay-new');
    if (ov) { var t = ov.querySelector('.onb-brand'); if (t) t.textContent = 'Other income'; var d = ov.querySelector('[role="dialog"]'); if (d) d.setAttribute('aria-label', 'Other income'); }
    var pv = document.getElementById('pv'); if (pv) pv.focus();
  }
  function restoreForm() {
    var pf = pfEl; if (!pf) return;
    if (pf.getAttribute('data-kind')) formKind('gig');
    pf.style.display = 'none';
    var body = document.getElementById('pay-body'), before = document.getElementById('pay-actions');
    if (body && pf.parentNode !== body) body.insertBefore(pf, before && before.parentNode === body ? before : null);
  }
  function closeFormSheet() {
    var ov = document.getElementById('oot-pay-new');
    if (ov) ov.remove();
    restoreForm();
  }
  function gigPicked() {
    if (!form) return;
    var date = gigDate();
    form.people.forEach(function (p) { if (p.sub || p.guest) return; var away = blackoutOn(p.id, date); if (away !== p.unavailable) { p.unavailable = away; p.on = !away; } });
    drawForm();
  }
  /** Visible labels on the form's fields (not just placeholders that vanish as you type). */
  function labelFields() {
    [['pv', 'Venue'], ['pg', 'Gross pay ($)'], ['pe', 'Expenses taken off the top ($)']].forEach(function (x) {
      var el = document.getElementById(x[0]);
      if (!el || document.querySelector('label[for="' + x[0] + '"]')) return;
      var lb = document.createElement('label'); lb.className = 'onb-label pay-field-label'; lb.setAttribute('for', x[0]); lb.textContent = x[1];
      el.parentNode.insertBefore(lb, el);
      if (x[0] === 'pg') el.placeholder = 'e.g. 600';
      if (x[0] === 'pe') el.placeholder = 'e.g. bar tab, parking (0 if none)';
      if (x[0] === 'pv') el.placeholder = 'Where you played';
      el.setAttribute('inputmode', x[0] === 'pv' ? 'text' : 'decimal');
    });
  }

  /** The form's arithmetic: what the split would be now. */
  function compute() {
    var gross = cents('pg'), other = cents('pe');
    var playing = form.people.filter(function (p) { return p.on; });
    // PAY-FIX: a musician logs who played and the split is equal; shares, flat amounts and out-of-pocket costs are
    // owners' and admins' (the rules refuse them from a musician). A musician asks to be paid back instead.
    if (!admin()) playing.forEach(function (p) { p.mode = 'shares'; p.shares = 1; p.flat = null; });
    var oop = admin() ? form.costs.reduce(function (a, c) { return a + (c.cents || 0); }, 0) : 0;
    var net = gross - other - oop;
    var sp = M().shareSplit(net, playing.map(function (p) { return { shares: p.mode === 'flat' ? null : p.shares, flat: p.mode === 'flat' ? (p.flat == null ? 0 : p.flat) : null }; }));
    var by = {}; playing.forEach(function (p, i) { by[p.id] = sp.cents[i]; });
    var equal = playing.every(function (p) { return p.mode !== 'flat' && Number(p.shares) === 1; });
    return { gross: gross, other: other, oop: oop, net: net, split: sp, playing: playing, by: by, equal: equal };
  }

  // Dec 10 (Rich: "I don't see in the details why Rich's pay is greater"): an uneven share or a flat amount asks why,
  // from a short list or Other… (typed). Required for a bandmate, optional for a sub; kept on the payout as `note`, so
  // the payout sheet, each person's history, the report and Share as text all show it.
  var WHY = ['Ran sound', 'Brought the PA / gear', 'Sound and gear', 'Hauled gear / drove', 'Booked the gig', 'Bandleader', 'Played part of the night', 'Agreed flat rate'];
  function uneven(p) { return p.mode === 'flat' || Number(p.shares) !== 1; }
  function whyHtml(p) {
    if (!uneven(p)) return '';
    var note = String(p.note || ''), other = p.whyOther || (note && WHY.indexOf(note) < 0);
    return '<div class="psx-why-wrap"><select class="psx-in psx-why' + (p.whyNeed ? ' psx-need' : '') + '" aria-label="Why ' + esc(p.name || 'the sub') + (p.mode === 'flat' ? ' gets a flat amount' : ' gets ' + sharesText(p.shares) + ' shares') + '">' +
      '<option value="">' + (p.sub ? 'Why? (optional)' : 'Why? (pick one)') + '</option>' +
      WHY.map(function (w) { return '<option' + (!other && note === w ? ' selected' : '') + '>' + esc(w) + '</option>'; }).join('') +
      '<option value="__other"' + (other ? ' selected' : '') + '>Other…</option></select>' +
      (other ? '<input class="psx-in psx-note" maxlength="60" placeholder="Type the reason" aria-label="Reason for ' + esc(p.name || 'the sub') + '" value="' + esc(note) + '">' : '') + '</div>';
  }
  /** Subs who played: a short list to pick from (search past 6), not a row for every sub the band ever had. */
  function subPicker() {
    if (!form.picking) return '<button type="button" class="psx-link psx-addsub">+ Add a sub who played</button>';
    var have = {}; form.people.forEach(function (p) { if (p.sub && p.id) have[p.id] = true; });
    var list = subChoices().filter(function (x) { return !have[x.id]; }), q = String(form.subQ || '').trim().toLowerCase();
    var shown = list.filter(function (x) { return !q || x.name.toLowerCase().indexOf(q) >= 0; });
    return '<div class="psx-pick" role="group" aria-label="Pick the sub who played"><div class="psx-line" style="font-size:14px">Which sub played?</div>' +
      (list.length > 6 ? '<input class="psx-in psx-subq" type="search" placeholder="Search your subs" aria-label="Search your subs" value="' + esc(form.subQ || '') + '">' : '') +
      (list.length ? '' : '<div class="psx-sub">No subs yet. Add one by name below.</div>') +
      '<div class="psx-picks">' + shown.map(function (x) {
        var meta = x.last ? 'Last paid ' + dateLabel(x.last) + (x.flat != null ? ' · ' + fmt(x.flat) + ' flat' : '') : (x.joined ? 'Joined as a sub' : '');
        return '<button type="button" class="psx-pickone" data-sub="' + esc(x.id) + '"><b>' + esc(x.name) + '</b>' + (meta ? '<small>' + esc(meta) + '</small>' : '') + '</button>';
      }).join('') + (q && !shown.length ? '<div class="psx-sub">No sub matches “' + esc(form.subQ) + '”.</div>' : '') + '</div>' +
      '<div class="psx-pickacts"><button type="button" class="psx-link psx-subnew">+ Someone new</button><button type="button" class="psx-link psx-subcancel">Cancel</button></div></div>';
  }
  function drawForm() {
    var host = document.getElementById('pay-split'); if (!host || !form) return;
    var c = compute(), hl = headlines(c), lead = admin();
    var h = '<div class="psx-card"><div class="psx-head"><div class="psx-what"><div class="psx-line" data-split-line>' + esc(hl[0]) + '</div><div class="psx-sub" data-split-sub>' + esc(hl[1]) + '</div></div>' +
      '<button type="button" class="psx-btn psx-change" aria-expanded="' + form.open + '">' + (form.open ? 'Done' : 'Change') + '</button></div>';
    if (form.open) {
      h += '<div class="psx-people">' + form.people.map(function (p, i) {
        var amt = p.on ? fmt(c.by[p.id] || 0) : '';
        var row = '<div class="psx-p" data-i="' + i + '" data-on="' + (p.on ? 1 : 0) + '" data-person="' + esc(p.id) + '"><div class="psx-row">' +
          '<label class="psx-name">' + (p.sub ? '' : '<input type="checkbox" class="psx-on"' + (p.on ? ' checked' : '') + ' aria-label="' + esc(p.name) + ' played">') +
          (p.sub && p.picked ? '<span>' + esc(p.name) + ' <small class="psx-unit">(sub)</small></span>' : p.sub ? '<input class="psx-in psx-subname" maxlength="60" list="psx-subs" placeholder="Sub’s name" value="' + esc(p.name === 'Sub' ? '' : p.name) + '" style="flex:1;min-width:0">' : '<span>' + esc(p.name) + (p.unavailable ? ' <small class="psx-unit">(marked unavailable)</small>' : '') + (p.guest ? ' <small class="psx-unit">(sub)</small>' : '') + '</span>') + '</label>' +
          '<span class="psx-amt">' + amt + '</span>' + (p.sub ? '<button type="button" class="psx-x psx-drop" aria-label="Remove this sub">×</button>' : '') + '</div>';
        if (p.on && lead) {
          row += '<div class="psx-ctl">' + (p.mode === 'flat'
            ? '<input class="psx-in psx-money psx-flat" inputmode="decimal" type="number" step="0.01" min="0" placeholder="Flat $" aria-label="Flat amount for ' + esc(p.name) + '" value="' + (p.flat == null ? '' : M().plain(p.flat)) + '"><button type="button" class="psx-mode">Use shares</button>'
            : '<div class="psx-step"><button type="button" class="psx-minus" aria-label="Fewer shares">−</button><input class="psx-shares" type="number" inputmode="decimal" step="0.25" min="0.25" aria-label="Shares for ' + esc(p.name) + '" value="' + sharesText(p.shares) + '"><button type="button" class="psx-plus" aria-label="More shares">+</button></div><span class="psx-unit">' + (Number(p.shares) === 1 ? 'share' : 'shares') + '</span><button type="button" class="psx-mode">Flat amount</button>') +
            whyHtml(p) + '</div>';
        }
        return row + '</div>';
      }).join('') + '</div>' + subPicker() + '<datalist id="psx-subs">' + knownSubs().map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist>';
    }
    h += '</div>';
    // Out of pocket: paid back to who paid it, kept apart from their pay. Owners and admins enter it here; a musician
    // asks to be paid back (a request a leader approves).
    if (!lead) h += '<div class="psx-card psx-costs psx-ask-note"><div class="psx-sub" style="color:inherit">Paid for something yourself? Use <b>+ New transaction → Ask to be paid back</b> on Pay. An owner or admin approves it; it\u2019s paid back apart from your pay.</div></div>';
    else h += '<div class="psx-card psx-costs"><div class="psx-line" style="font-size:14px">Paid out of pocket</div><div class="psx-sub">Paid back to them, apart from their pay</div>' +
      form.costs.map(function (k, i) {
        if (k.locked) return '<div class="psx-cost psx-locked" data-i="' + i + '" data-request="' + esc(k.requestId) + '"><div class="psx-sub" style="grid-column:1 / span 2;color:inherit"><b>' + esc(k.name) + '</b> \u00b7 ' + esc(k.label) + '<br><span class="psx-unit">Approved paid-back request</span></div><div class="psx-amt">' + fmt(k.cents) + '</div></div>';
        return '<div class="psx-cost" data-i="' + i + '"><select class="psx-in psx-paidby" aria-label="Who paid"><option value="">Who paid?</option>' + form.people.filter(function (p) { return !p.sub || p.name; }).map(function (p) { return '<option value="' + esc(p.id) + '"' + (k.paidBy === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select>' +
          '<input class="psx-in psx-clabel" maxlength="60" placeholder="What for? e.g. gas" aria-label="What it was for" value="' + esc(k.label) + '">' +
          '<input class="psx-in psx-money psx-camt" type="number" inputmode="decimal" step="0.01" min="0" placeholder="$" aria-label="Amount paid" value="' + (k.cents ? M().plain(k.cents) : '') + '">' +
          '<button type="button" class="psx-x psx-cdrop" aria-label="Remove this expense">×</button></div>';
      }).join('') + '<button type="button" class="psx-link psx-addcost">+ A bandmate paid an expense</button></div>';
    h += '<div class="psx-card psx-sum" data-split-sum' + (c.gross ? '' : ' hidden') + '>' + sumHtml(c) + '</div>';
    host.innerHTML = h;
    wireForm(host);
    editHook('formChanged');
  }
  function headlines(c) {
    var n = c.playing.length;
    var who = incomeForm() ? (n === 1 ? ' person' : ' people') : (n === 1 ? ' player' : ' players');   // Other income: tips aren't "played"
    var headline = !n ? 'Nobody checked as playing' : c.equal ? 'Split equally \u00b7 ' + n + who : 'Split by shares \u00b7 ' + n + who;
    var sub = !c.gross ? (incomeForm() ? 'Add the amount to see each part' : 'Add the gross pay to see each part') : !n ? 'Check who played' :
      c.equal ? fmt(c.split.cents.reduce(function (a, x) { return Math.abs(x) < Math.abs(a) ? x : a; }, c.split.cents[0])) + ' each' + (c.split.cents.some(function (x) { return x !== c.split.cents[0]; }) ? ' (leftover cents to the first listed)' : '') :
      c.playing.map(function (p) { return (p.name || 'Sub').split(' ')[0] + ' ' + fmt(c.by[p.id] || 0); }).join(' \u00b7 ');
    return [headline, sub];
  }
  function incomeForm() { var pf = document.getElementById('pf'); return !!(pf && pf.getAttribute('data-kind') === 'income'); }
  /** The sum, line by line. */
  function sumHtml(c) {
    return '<div><span>Gross</span><span>' + fmt(c.gross) + '</span></div>' +
      (c.other ? '<div><span>\u2212 Expenses</span><span>' + fmt(c.other) + '</span></div>' : '') +
      (c.oop ? '<div><span>\u2212 Paid back</span><span>' + fmt(c.oop) + '</span></div>' : '') +
      (c.split.flatTotal ? '<div><span>\u2212 Flat amounts</span><span>' + fmt(c.split.flatTotal) + '</span></div>' : '') +
      '<div class="psx-total"><span>To split' + (c.split.shares ? ' \u00b7 ' + sharesText(c.split.shares) + ' shares' : '') + '</span><span>' + fmt(c.split.pool) + '</span></div>' +
      (c.split.shares && !c.equal ? '<div><span>A share</span><span>' + fmt(c.split.perShare) + '</span></div>' : '') +
      (c.split.pool < 0 ? '<div class="psx-warn">The flat amounts are more than the net: the others\u2019 parts are below zero.</div>' : '') +
      (c.split.unallocated ? '<div class="psx-warn">Nobody has a share, so ' + fmt(c.split.unallocated) + ' isn\u2019t anyone\u2019s yet.</div>' : '');
  }
  function wireForm(host) {
    function idx(el) { var r = el.closest('[data-i]'); return r ? Number(r.getAttribute('data-i')) : -1; }
    host.querySelector('.psx-change').onclick = function () { form.open = !form.open; drawForm(); };
    host.querySelectorAll('.psx-on').forEach(function (b) { b.onchange = function () { form.people[idx(b)].on = b.checked; drawForm(); }; });
    function step(d) { return function () { var p = form.people[idx(this)]; p.shares = Math.max(0.25, Math.round((Number(p.shares) + d) * 4) / 4); drawForm(); }; }
    host.querySelectorAll('.psx-minus').forEach(function (b) { b.onclick = step(-0.25); });
    host.querySelectorAll('.psx-plus').forEach(function (b) { b.onclick = step(0.25); });
    // Typed values update the numbers without redrawing the field being typed in.
    host.querySelectorAll('.psx-shares').forEach(function (b) { b.oninput = function () { var v = Number(b.value); if (v > 0) { form.people[idx(b)].shares = Math.round(v * 100) / 100; refresh(); } }; });
    host.querySelectorAll('.psx-flat').forEach(function (b) { b.oninput = function () { form.people[idx(b)].flat = b.value === '' ? null : M().toCents(b.value); refresh(); }; });
    host.querySelectorAll('.psx-note').forEach(function (b) { b.oninput = function () { var p = form.people[idx(b)]; p.note = b.value; if (b.value.trim()) p.whyNeed = false; }; });
    host.querySelectorAll('.psx-why').forEach(function (b) { b.onchange = function () {
      var i = idx(b), p = form.people[i];
      p.whyOther = b.value === '__other'; p.note = p.whyOther ? (WHY.indexOf(p.note) < 0 ? p.note : '') : b.value; if (b.value) p.whyNeed = false;
      drawForm(); if (p.whyOther) { var f = host.querySelector('[data-i="' + i + '"] .psx-note'); if (f) f.focus(); }
    }; });
    host.querySelectorAll('.psx-mode').forEach(function (b) { b.onclick = function () { var p = form.people[idx(b)]; p.mode = p.mode === 'flat' ? 'shares' : 'flat'; if (p.mode === 'shares' && !(p.shares > 0)) p.shares = 1; drawForm(); var f = host.querySelector('[data-i="' + idx(b) + '"] ' + (p.mode === 'flat' ? '.psx-flat' : '.psx-shares')); if (f) f.focus(); }; });
    host.querySelector('.psx-addsub') && (host.querySelector('.psx-addsub').onclick = function () { form.picking = true; form.subQ = ''; drawForm(); var q = host.querySelector('.psx-subq'); if (q) q.focus(); });
    host.querySelector('.psx-subcancel') && (host.querySelector('.psx-subcancel').onclick = function () { form.picking = false; drawForm(); });
    host.querySelector('.psx-subq') && (host.querySelector('.psx-subq').oninput = function (ev) {
      form.subQ = ev.target.value; var at = ev.target.selectionStart; drawForm();
      var q = host.querySelector('.psx-subq'); if (q) { q.focus(); try { q.setSelectionRange(at, at); } catch (e) {} }
    });
    host.querySelectorAll('.psx-pickone').forEach(function (b) { b.onclick = function () {
      var x = subChoices().find(function (c) { return c.id === b.getAttribute('data-sub'); }); if (!x) return;
      // The sub's last flat fee comes back, ready to change (owners and admins set amounts).
      form.people.push({ id: x.id, name: x.name, on: true, shares: 1, flat: admin() && x.flat != null ? x.flat : null, mode: admin() ? 'flat' : 'shares', note: '', sub: true, picked: true });
      form.picking = false; drawForm();
      var f = host.querySelector('[data-person="' + x.id + '"] .psx-flat'); if (f && !f.value) f.focus();
    }; });
    host.querySelector('.psx-subnew') && (host.querySelector('.psx-subnew').onclick = function () {
      form.picking = false;
      form.people.push({ id: '', name: '', on: true, shares: 1, flat: null, mode: admin() ? 'flat' : 'shares', note: '', sub: true });
      drawForm(); var f = host.querySelectorAll('.psx-subname'); if (f.length) f[f.length - 1].focus();
    });
    host.querySelectorAll('.psx-subname').forEach(function (b) { b.oninput = function () { var p = form.people[idx(b)]; p.name = b.value.trim(); var known = p.name && subChoices().find(function (x) { return x.name.toLowerCase() === p.name.toLowerCase(); }); p.id = known ? known.id : (p.name ? 'sub-' + slug(p.name) : ''); refresh(); }; });
    host.querySelectorAll('.psx-drop').forEach(function (b) { b.onclick = function () { form.people.splice(idx(b), 1); drawForm(); }; });
    if (host.querySelector('.psx-addcost')) host.querySelector('.psx-addcost').onclick = function () { form.costs.push({ paidBy: '', label: '', cents: 0 }); drawForm(); var s = host.querySelectorAll('.psx-paidby'); if (s.length) s[s.length - 1].focus(); };
    host.querySelectorAll('.psx-paidby').forEach(function (b) { b.onchange = function () { form.costs[idx(b)].paidBy = b.value; }; });
    host.querySelectorAll('.psx-clabel').forEach(function (b) { b.oninput = function () { form.costs[idx(b)].label = b.value; }; });
    host.querySelectorAll('.psx-camt').forEach(function (b) { b.oninput = function () { form.costs[idx(b)].cents = M().toCents(b.value); refresh(); }; });
    host.querySelectorAll('.psx-cdrop').forEach(function (b) { b.onclick = function () { form.costs.splice(idx(b), 1); drawForm(); }; });
  }
  /** Update the amounts in place while someone types (a redraw would take the keyboard away). */
  function refresh() {
    var host = document.getElementById('pay-split'); if (!host || !form) return;
    var c = compute();
    host.querySelectorAll('.psx-p').forEach(function (row) {
      var p = form.people[Number(row.getAttribute('data-i'))]; if (!p) return;
      var a = row.querySelector('.psx-amt'); if (a) a.textContent = p.on ? fmt(c.by[p.id] || 0) : '';
      var u = row.querySelector('.psx-unit:not(small)'); if (u && p.mode !== 'flat') u.textContent = Number(p.shares) === 1 ? 'share' : 'shares';
      var n = row.querySelector('.psx-note'); if (n) n.hidden = !(p.mode === 'flat' || Number(p.shares) !== 1);
    });
    var hl = headlines(c);
    var l = host.querySelector('[data-split-line]'); if (l) l.textContent = hl[0];
    var sb = host.querySelector('[data-split-sub]'); if (sb) sb.textContent = hl[1];
    var sm = host.querySelector('[data-split-sum]'); if (sm) { sm.hidden = !c.gross; sm.innerHTML = sumHtml(c); }
    editHook('formChanged');
  }

  /**
   * Add: the payout as r968 stored it plus who played, frozen. Returns the entry, or null (and says what's missing).
   * p: {id, date, venue, gross, exp, gigId}.
   */
  function decorate(p) {
    if (!on() || !form) return p;
    var c = compute();
    var bad = function (m) { toast(m, { tone: 'error' }); return null; };
    var subs = form.people.filter(function (x) { return x.sub; });
    if (subs.some(function (x) { return !x.name; })) return bad('Add the sub’s name');
    var ids = {}; for (var i = 0; i < c.playing.length; i++) { var q = c.playing[i]; if (ids[q.id]) return bad('Two people are named ' + q.name); ids[q.id] = 1; }
    if (!c.playing.length) return bad('Check who played');
    var noFlat = c.playing.find(function (x) { return x.mode === 'flat' && x.flat == null; });
    if (noFlat) return bad('Add the flat amount for ' + (noFlat.name || 'the sub'));
    if (c.split.unallocated) return bad('Give at least one person a share');
    var noWhy = c.playing.find(function (x) { return !x.sub && !x.guest && uneven(x) && !String(x.note || '').trim(); });
    if (noWhy) {
      noWhy.whyNeed = true; form.open = true; drawForm();
      var sel = document.querySelector('#pay-split [data-i="' + form.people.indexOf(noWhy) + '"] .psx-why');
      if (sel) { sel.scrollIntoView({ block: 'center' }); sel.focus(); }
      return bad('Pick why ' + String(noWhy.name).split(' ')[0] + ' gets ' + (noWhy.mode === 'flat' ? 'a flat amount' : sharesText(noWhy.shares) + ' shares'));
    }
    var cost = form.costs.find(function (k) { return k.cents && !k.paidBy; });
    if (cost) return bad('Who paid the ' + (cost.label || 'expense') + '?');
    if (!admin()) {
      // A musician's payout: who played, one share each, no amounts and no costs (see compute()).
      var plain = Object.assign({}, p, { gross: c.gross / 100, exp: c.other / 100, v: 2, createdBy: me(), createdByName: (typeof myName !== 'undefined' && myName) || '', createdAt: Date.now(),
        lineup: c.playing.map(function (x) { var o = { id: x.id, name: String(x.name || '').slice(0, 80), shares: 1 }; if (x.sub || x.guest) o.sub = true; return o; }) });
      form = null;
      var h0 = document.getElementById('pay-split'); if (h0) h0.innerHTML = '';
      return plain;
    }
    var lineup = c.playing.map(function (x) {
      var o = { id: x.id, name: x.name, cents: c.by[x.id] };
      if (x.mode === 'flat') o.flat = x.flat; else o.shares = Math.round(Number(x.shares) * 100) / 100;
      if (x.note && (x.mode === 'flat' || o.shares !== 1)) o.note = x.note.trim();
      if (x.sub || x.guest) o.sub = true;   // A2: a sub who joined the band (a guest) stays "(sub)" after Edit payout
      return o;
    });
    var costs = [];
    if (c.other) costs.push({ label: 'Expenses', cents: c.other, paidBy: '' });
    form.costs.forEach(function (k) {
      if (!k.cents) return;
      var who = form.people.find(function (x) { return x.id === k.paidBy; });
      var line = { label: (k.label || 'Expense').trim(), cents: k.cents, paidBy: k.paidBy, paidByName: who ? who.name : (k.name || '') };
      if (k.requestId) line.requestId = k.requestId;
      costs.push(line);
    });
    var out = Object.assign({}, p, { gross: c.gross / 100, exp: (c.other + c.oop) / 100, v: 2, lineup: lineup, costs: costs, createdBy: me(), createdByName: (typeof myName !== 'undefined' && myName) || '', createdAt: Date.now() });
    form = null;
    var host = document.getElementById('pay-split'); if (host) host.innerHTML = '';
    return out;
  }

  // ── Writes ────────────────────────────────────────────────────────────────────────────────────────────────────────
  function col() { return _ootBandScopedCollection('pay'); }
  function writeAll(docs, done) {
    var p = _ootBandWrite(function () { var b = db.batch(); docs.forEach(function (d) { b.set(col().doc(String(d.id)), d); }); return b.commit(); }, 'pay log');
    _ootAfterWrite(p, done);
    return p;
  }
  /**
   * PAY-DOUBLE-TAP (Dec 29): save from a sheet's button, once. The button used to wake after 4 seconds, so a second tap on
   * a slow signal recorded a second payment. It now says "Saving…" and wakes only if the save is refused; the save itself
   * waits on the phone for a signal, and after SLOW_MS the sheet says so. done(open): open is false when the sheet was
   * closed meanwhile, so nothing pops up later.
   */
  var SLOW_MS = 5000;
  function saveOnce(ov, btn, docs, done) {
    if (ov._saving) return;
    ov._saving = true;
    var btns = Array.prototype.slice.call(ov.querySelectorAll('.pm-go,.pm-yes,.rq-go,.aj-go')), words = btn.textContent;
    btns.forEach(function (b) { b.disabled = true; });
    btn.textContent = 'Saving…';
    var note = null;
    var slow = setTimeout(function () {
      if (!document.body.contains(ov)) return;
      note = document.createElement('div'); note.className = 'onb-muted ps-slow'; note.setAttribute('role', 'status'); note.style.marginTop = '8px';
      note.textContent = 'Not sent yet. It goes by itself when your signal is back, so there’s no need to tap again. You can close this.';
      btn.parentNode.insertBefore(note, btn.nextSibling);
    }, SLOW_MS);
    var p = writeAll(docs, function () { clearTimeout(slow); done(document.body.contains(ov)); });
    Promise.resolve(p).then(null, function () {
      clearTimeout(slow); if (note) note.remove();
      ov._saving = false; btn.textContent = words; btns.forEach(function (b) { b.disabled = false; });
    });
  }
  /** go() once the pay log counts these entries (there: true) or no longer does: a saved entry is normally in it already. Never waits
   *  longer than a second. */
  function whenCounted(ids, there, go) {
    var t0 = Date.now();
    (function look() {
      var has = entries().filter(function (e) { return e && ids.indexOf(String(e.id)) >= 0; }).length;
      if ((there ? has >= ids.length : !has) || Date.now() - t0 > 1000) go(); else setTimeout(look, 30);
    })();
  }
  var seq = 0;
  function newId(prefix) { seq++; return prefix + Date.now() + '-' + seq; }
  function paymentDoc(to, toName, amount, method, date, forPay, note) {
    return { id: newId('pm-'), kind: 'payment', to: String(to), toName: toName || '', cents: amount, method: method, date: date || today(), forPay: forPay || '', note: note || '',
      venue: (amount < 0 ? 'Payment from ' : 'Payment to ') + (toName || 'bandmate'), gross: 0, exp: 0, createdBy: me(), createdByName: (typeof myName !== 'undefined' && myName) || '', createdAt: Date.now() };
  }

  // ── Sheets ────
  // PAY-CONSISTENCY (Dec 11): every Pay sheet (Split gig pay, Request reimbursement, a payout, a person, Mark paid,
  // Who’s owed, the report…) is the app's standard sheet, .oot-action-backdrop > .oot-action-sheet, as the ⋮ menus are:
  // gold title top left, round × top right, the title row pinned while the body scrolls; × and the backdrop close it.────────────────────────────────────────────────────────────────────────────────────────────────────
  /** The sheet's delete: the standard red can, alone, centred at the bottom (js/oot-close.js's _ootTrashInFoot when it's there). */
  function trashInFoot(ov, btn) {
    var box = ov.querySelector('.oot-sheet-card');
    if (typeof window._ootTrashInFoot === 'function') return window._ootTrashInFoot(box, btn);
    var foot = document.createElement('div'); foot.className = 'oot-trash-foot'; foot.appendChild(btn); box.appendChild(foot);
  }
  function sheet(id, title, body, opts) {
    injectCss();
    var ov = document.getElementById(id); if (ov) ov.remove();
    ov = document.createElement('div'); ov.id = id; ov.className = 'oot-sheet-ov oot-pay-sheet oot-action-backdrop'; ov.style.display = 'flex';
    if (opts && opts.z) ov.style.zIndex = String(opts.z);
    ov.innerHTML = '<div class="onb-card oot-sheet-card oot-action-sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div style="display:flex;align-items:center;gap:8px"><div class="onb-brand" style="flex:1;margin:0">' + esc(title) + '</div>' +
      (typeof _ootCloseBtn === 'function' ? _ootCloseBtn('ps-close') : '<button type="button" class="oot-x ps-close" aria-label="Close">×</button>') + '</div>' + body + '</div>';   // the one close (js/oot-close.js)
    document.body.appendChild(ov);
    var close = function () { ov.remove(); if (opts && opts.onClose) opts.onClose(); };
    ov.querySelector('.ps-close').onclick = close;
    ov.onclick = function (e) { if (e.target === ov) close(); };
    if (id === 'oot-pay-split' && _ootTab()) OOT_TABLET_PANES.payPlace(ov);   // a tablet: a payout is beside the Pay log
    return ov;
  }
  function statusHtml(x, short) {
    if (x.status === 'paid') return '<span class="ps-st paid"><span class="pl-dot"></span>Paid' + (x.method ? ' · ' + esc(L().methodLabel(x.method)) : '') + '</span>';
    if (x.status === 'none') return '';
    var left = x.due - x.paid;
    if (left < 0) return '<span class="ps-st neg"><span class="pl-dot"></span>Owes the band ' + fmt(-left) + '</span>';
    return '<span class="ps-st owed"><span class="pl-dot"></span>' + (x.status === 'part' ? fmt(left) + ' still owed' : 'Owed ' + fmt(left)) + '</span>';
  }
  /** The method of the last payment toward a payout for a person (Paid · Venmo). */
  function methodFor(payId, personId) {
    var m = ''; entries().forEach(function (e) { if (e && e.kind === 'payment' && String(e.forPay) === String(payId) && String(e.to) === String(personId)) m = e.method || m; }); return m;
  }

  /** Tap a payout logged with who played: who got what, paid back, paid or owed. */
  function breakdown(row, rost) {
    var g = row.entry, lu = M().lineupCents(g), led = L().ledger(entries(), rost), st = led.pays[String(g.id)] || { people: [] };
    var stBy = {}; st.people.forEach(function (x) { stBy[x.id] = x; });
    var back = {}; (g.costs || []).forEach(function (k) { if (k && k.paidBy) (back[k.paidBy] = back[k.paidBy] || []).push(k); });
    var canPay = admin();
    var equal = lu.rows.every(function (r) { return r.flat == null && r.shares === 1; });
    var basis = equal ? 'Split equally among the ' + lu.rows.length + ' who played' + (lu.rows.length > 1 ? '. Leftover cents go one each to the first listed.' : '.')
      : 'Split by shares: ' + sharesText(lu.split.shares) + ' shares at ' + fmt(lu.split.perShare) + ' a share' + (lu.split.flatTotal ? ', after ' + fmt(lu.split.flatTotal) + ' in flat amounts off the top.' : '.');
    if (lu.recomputed) basis += ' The amounts were changed after it was logged, so the shares were worked out again.';
    basis += ' Saved as logged: it doesn’t change when someone joins or leaves.';
    var costs = (g.costs || []).filter(function (k) { return k && k.cents; });
    var people = lu.rows.map(function (r) { return r.id; });
    Object.keys(back).forEach(function (id) { if (people.indexOf(id) < 0) people.push(id); });
    // A1 (Dec 27): the owner or admin looking is the one paying everyone (PAY-OWED-SELF), so their own line is their
    // share: "Your share", never "Owed" with its own Mark paid, and it isn't counted in "N to pay".
    var payer = canPay ? me() : '';
    var rows = people.map(function (id) {
      var r = lu.rows.find(function (x) { return x.id === id; });
      var s = stBy[id] || { status: 'none', due: 0, paid: 0 };
      var self = id === payer && (s.status === 'owed' || s.status === 'none');
      var bk = (back[id] || []).reduce(function (a, k) { return a + (k.cents || 0); }, 0);
      var name = r ? r.name : ((back[id][0] && back[id][0].paidByName) || 'Bandmate');
      var how = r ? (M().shareLabel(r) + (r.note ? '</div><div class="ps-how ps-why">Why: ' + esc(r.note) : '')) : 'Didn’t play';
      var stx = Object.assign({}, s, { method: s.status === 'paid' ? methodFor(g.id, id) : '' });
      return '<div class="ps-row" data-member="' + esc(id) + '"' + (self ? ' data-self="1"' : '') + '><div><div class="ps-who">' + esc(name) + (id === me() ? ' (you)' : '') + (r && (r.sub || isGuest(id, rost)) ? ' (sub)' : '') + '</div><div class="ps-how">' + how + '</div>' +
        (bk ? '<div class="ps-back">+ ' + fmt(bk) + ' paid back (' + esc((back[id] || []).map(function (k) { return k.label; }).join(', ')) + ')</div>' : '') + '</div>' +
        '<div class="ps-right"><b>' + fmt(r ? r.cents : 0) + '</b>' + (self ? (r ? '<span class="ps-st self">Your share</span>' : '') : (editHook('rowStatus', g, id, s) || statusHtml(stx))) +
        (canPay && !self && (s.status === 'owed' || s.status === 'part') ? '<button type="button" class="ps-mini ps-mark">Mark paid</button>' : '') + '</div></div>';
    }).join('');
    // Mark all paid also records your own share as taken, so the Pay report adds up (its sheet lists "<you> (you)");
    // once everyone else is paid, the one button left says it is your share.
    var unpaidAll = st.people.filter(function (x) { return x.status === 'owed' || x.status === 'part'; });
    var unpaid = unpaidAll.filter(function (x) { return x.id !== payer; });
    var beside = _ootTab() && OOT_TABLET_PANES.payHere(), plainCost = costs.length === 1 && !costs[0].paidBy && (!costs[0].label || costs[0].label === 'Expenses');
    var body = (beside ? OOT_TABLET_PANES.paySums(dateLabel(g.date || '') + (canPay && unpaid.length ? ' · ' + unpaid.length + ' to pay' : ''), fmt(M().toCents(g.gross)), fmt(M().toCents(g.exp)), fmt(row.netCents))
      : '<div class="onb-muted" style="margin:4px 0 8px">' + esc(dateLabel(g.date || '')) + ' · Gross ' + fmt(M().toCents(g.gross)) + ' − expenses ' + fmt(M().toCents(g.exp)) + ' = <b>' + fmt(row.netCents) + '</b></div>') +
      (editHook('bannerHtml', g) || '') +
      '<div class="ps-basis" data-basis="lineup">' + esc(basis) + '</div>' +
      // Pay take-12 review: the expenses taken off the top are stored as "Expenses", so they read "Expenses: $150.00", not
      // "Expenses: Expenses $150.00"; a bandmate's own costs keep their label ("Gas for the PA run $40.00 (Sam, paid back)").
      (costs.length && !(beside && plainCost) ? '<div class="ps-costs">Expenses: ' + costs.map(function (k) { return (k.label && k.label !== 'Expenses' ? esc(k.label) + ' ' : '') + fmt(k.cents) + (k.paidBy ? ' (' + esc(k.paidByName || 'a bandmate') + ', paid back)' : ''); }).join(' · ') + '</div>' : '') +
      '<div class="ps-rows">' + rows + (editHook('extraRows', g, people) || '') + '</div><div class="ps-actions oot-acts">' +
      // SHEET-ACTIONS: a centred pair, the one solid primary on the left; Share as text is a quiet link.
      // PAY-EDIT-HISTORY (Dec 11): owners and admins correct a payout in place; a musician who played reports a problem.
      (canPay && unpaidAll.length ? '<button type="button" class="onb-primary ps-markall">' + (!unpaid.length ? 'Mark your share paid' : unpaidAll.length === 1 ? 'Mark paid' : 'Mark all paid') + '</button>' : '') +
      (canPay ? '<button type="button" class="onb-secondary ps-edit">Edit payout</button>' : '') +
      '</div><div class="ps-links"><button type="button" class="ps-quiet ps-link ps-share">Share as text</button></div>' +
      (editHook('reportHtml', g) || '');
    var ov = sheet('oot-pay-split', g.venue || 'Payout', body);
    ov.setAttribute('data-pay-id', String(g.id));
    editHook('wireBreakdown', ov, g);
    ov.querySelectorAll('.ps-mark').forEach(function (b) {
      b.onclick = function () {
        var id = b.closest('.ps-row').getAttribute('data-member'), s = stBy[id];
        markPaid([{ id: id, name: nameOf(id, lu, g), cents: s.due - s.paid }], g);
      };
    });
    var all = ov.querySelector('.ps-markall');
    if (all) all.onclick = function () { markPaid(unpaidAll.map(function (x) { return { id: x.id, name: nameOf(x.id, lu, g), cents: x.due - x.paid }; }), g); };
    ov.querySelector('.ps-share').onclick = function () { shareText((g.venue || 'Payout') + '.txt', L().gigText(g, rost, { dateLabel: dateLabel(g.date) })); };
    // Remove this payout… (asks first, wording unchanged): the standard red can, centred at the bottom (SHEET-ACTIONS).
    if (canPay) trashInFoot(ov, _ootTrashBtn('Remove this payout', function () { removePayout(g, row, ov); }, 'ps-remove'));
  }
  /**
   * Remove this payout… (PAY-EDIT, Dec 11): with payments recorded for it, the confirm offers "Also undo the N
   * payments" (off by default); otherwise they stay as payments. To correct a payout, Edit payout keeps it and its payments.
   */
  function removePayout(g, row, ov) {
    var linked = entries().filter(function (e) { return e && e.kind === 'payment' && String(e.forPay) === String(g.id); });
    var undo = false;
    var msg = esc((g.venue || 'This payout') + ' · ' + dateLabel(g.date) + ' · ' + fmt(row.netCents) + ' net. It comes off the band total and everyone’s pay.') +
      (linked.length ? ' ' + esc('The ' + linked.length + ' payment' + (linked.length === 1 ? '' : 's') + ' recorded for it stay as payments unless you undo them too.') +
        '<label class="ps-undo-pm"><input type="checkbox" class="ps-undo-pm-box"> ' +
        esc('Also undo the ' + (linked.length === 1 ? 'payment' : linked.length + ' payments')) + '</label>' : '') +
      ' ' + esc('To correct it instead, use Edit payout.');
    var p = appConfirm({ title: 'Remove this payout?', message: msg, allowHtml: true, okLabel: 'Remove' });
    var box = document.querySelector('#app-confirm .ps-undo-pm-box'); if (box) box.onchange = function () { undo = box.checked; };
    p.then(function (ok) {
      if (!ok) return;
      ov.remove();
      var gone = undo ? linked : [];
      // PAY-PRIVATE: each player's part of it goes in the same write (retried without them where the rules have no parts).
      var parts = partOps(entries().filter(function (e) { return e && String(e.id) !== String(g.id) && !gone.some(function (x) { return String(x.id) === String(e.id); }); }), g.id);
      var removeAll = function (withParts) { var b = db.batch(); b.delete(col().doc(String(g.id))); gone.forEach(function (e) { b.delete(col().doc(String(e.id))); }); if (withParts) writeParts(b, parts); return b.commit(); };
      _ootAfterWrite(_ootBandWrite(function () { return removeAll(parts.length > 0).catch(function (err) { if (parts.length && err && err.code === 'permission-denied') return removeAll(false); throw err; }); }, 'pay log'),
        function () { toast(gone.length ? 'Payout and ' + gone.length + ' payment' + (gone.length === 1 ? '' : 's') + ' removed' : 'Payout removed', { tone: 'info' }); });
    });
  }
  function nameOf(id, lu, g) {
    var r = lu.rows.find(function (x) { return x.id === id; }); if (r) return r.name;
    var k = (g.costs || []).find(function (x) { return x.paidBy === id; }); return (k && k.paidByName) || 'Bandmate';
  }

  /**
   * Mark paid / settle up. people: [{id, name, cents}]. g: the payout (or null: settle up). A negative amount is money
   * the person pays the band.
   */
  function markPaid(people, g, opts) {
    opts = opts || {};
    var single = people.length === 1, p0 = people[0];
    var neg = single && p0.cents < 0;
    var title = opts.title || (g ? (single ? 'Mark paid' : 'Mark everyone paid') : (neg ? p0.name + ' pays the band' : 'Settle up'));
    var h = single && !neg ? (handles[p0.id] || {}) : {};
    var note = payNote(g, single ? p0.id : null, opts.noteExtra);
    var links = single && !neg ? L().payLinks(h, p0.cents, note) : [];
    var prefer = h.prefer && L().METHODS.some(function (m) { return m[0] === h.prefer; }) ? h.prefer : 'cash';
    links.sort(function (a, b) { return (b.method === prefer) - (a.method === prefer); });
    var intro = opts.intro || (g ? esc(g.venue || 'Payout') + ' · ' + esc(dateLabel(g.date)) : (neg ? esc(p0.name) + ' owes the band ' + fmt(-p0.cents) + '.' : 'Band owes ' + esc(p0.name) + ' ' + fmt(p0.cents) + '. Paying it zeroes the balance.'));
    var body = '<div class="pm-form"><div class="onb-muted" style="margin:0 0 6px">' + intro + '</div>' +
      (single ? '<label class="onb-label">Amount ($)<input class="onb-input pm-amt" type="number" inputmode="decimal" step="0.01" min="0" value="' + M().plain(Math.abs(p0.cents)) + '"></label>'
        : '<div class="ps-rows">' + people.map(function (x) { return '<div class="ps-row" data-member="' + esc(x.id) + '"><div class="ps-who">' + esc(x.name) + (x.id === me() ? ' (you)' : '') + '</div><b>' + fmt(x.cents) + '</b></div>'; }).join('') +
          '<div class="ps-row"><div class="ps-who">Total</div><b>' + fmt(people.reduce(function (a, x) { return a + x.cents; }, 0)) + '</b></div></div>' +
          '<div class="onb-muted" style="margin-top:6px">To open Venmo, Cash App or PayPal for someone, use Mark paid on their own line.</div>') +
      (links.length || h.zelle ? '<div class="onb-label">Pay in your own app</div><div class="pm-links">' + links.map(function (l) { return '<button type="button" class="onb-secondary pm-link" data-url="' + esc(l.url) + '" data-m="' + l.method + '">Open ' + l.label + ' to pay ' + fmt(p0.cents) + '</button>'; }).join('') +
        (h.zelle ? '<div class="pm-zelle"><span>Zelle: <b>' + esc(h.zelle) + '</b></span><button type="button" class="ps-mini pm-copy">Copy</button></div>' : '') +
        '<div class="onb-muted pm-never" style="margin-top:6px">Opens the app with ' + esc(String(p0.name).split(' ')[0]) + ', the amount and a note filled in. ' + esc(window.OOT_BRAND.name) + ' never moves money and can’t see whether it went through.</div></div>' : '') +
      // PAY-NOTICE-DIRECT: with no pay link, say what the How buttons do (and, once loaded, that no details were saved).
      (single && !neg && !links.length && !h.zelle ? '<div class="onb-muted pm-how-why" style="margin-top:8px">No money moves here. Pick how you paid so the band’s records match.</div>' +
        (handlesReady && !h.venmo && !h.cashapp && !h.paypal && !h.zelle ? '<div class="onb-muted pm-no-handles" style="font-size:12.5px;opacity:.85">' + esc(String(p0.name).split(' ')[0]) + ' hasn’t added Venmo or other payment details yet.</div>' : '') : '') +
      '<div class="onb-label">How</div><div class="fly-seg pm-how" role="group" aria-label="How it was paid">' + L().METHODS.map(function (m) { return '<button type="button" data-m="' + m[0] + '" aria-pressed="' + (m[0] === prefer) + '">' + m[1] + '</button>'; }).join('') + '</div>' +
      '<label class="onb-label">Date<input class="onb-input pm-date" type="date" value="' + today() + '"></label>' +
      '<div class="ps-actions"><button type="button" class="onb-primary pm-go">' + (opts.goLabel || (neg ? 'Record payment' : (single ? 'Mark paid' : 'Mark ' + people.length + ' paid'))) + '</button></div></div>' +
      '<div class="pm-ask" hidden><div class="ps-big pm-ask-q">Did the payment go through?</div><div class="onb-muted pm-ask-why" style="margin-bottom:6px"></div>' +
      '<div class="ps-actions"><button type="button" class="onb-primary pm-yes"></button><button type="button" class="onb-secondary pm-notyet">Not yet</button></div></div>';
    var ov = sheet('oot-pay-mark', title, body, { z: 10010 });
    var method = prefer;
    // The person's payment details still loading (a slow signal, or the sheet opened straight from a notice): when they
    // arrive, the sheet is drawn again with them (pay links, or "hasn't added…"), keeping what was typed or picked.
    markWaiting = single && !neg && !handlesReady ? { ov: ov, people: people, g: g, opts: opts } : null;
    function pick(m) { method = m; ov.setAttribute('data-picked', m); ov.querySelectorAll('.pm-how button').forEach(function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-m') === m)); }); }
    ov.querySelectorAll('.pm-how button').forEach(function (b) { b.onclick = function () { pick(b.getAttribute('data-m')); }; });
    var cp = ov.querySelector('.pm-copy');
    if (cp) cp.onclick = function () { 
      // COPY-SAYS-COPIED: only when it was.
      var no = function () { toast('Not copied. Press and hold the Zelle address to copy it.', { tone: 'error' }); };
      try { navigator.clipboard.writeText(h.zelle).then(function () { toast('Copied ' + h.zelle + ': paste it in your bank’s Zelle', { tone: 'success' }); }, no); } catch (e) { no(); }
      pick('zelle');
     };
    // PAY-LINK-AMOUNT (Dec 29): the links always pay the amount in the box, which is what Mark paid records. They used to keep
    // the first amount: $300 changed to $150 opened Venmo at $300 and recorded $150. No amount: nothing to open yet.
    var amtBox = ov.querySelector('.pm-amt');
    function amtNow() { return amtBox ? M().toCents(amtBox.value) : p0.cents; }
    function syncLinks() {
      var c = amtNow(), now = c > 0 ? L().payLinks(h, c, note) : [];
      ov.querySelectorAll('.pm-link').forEach(function (b) {
        var l = now.find(function (x) { return x.method === b.getAttribute('data-m'); });
        b.disabled = !l;
        b.setAttribute('data-url', l ? l.url : '');
        b.textContent = 'Open ' + L().methodLabel(b.getAttribute('data-m')) + (l ? ' to pay ' + fmt(c) : ': add the amount first');
      });
    }
    if (amtBox && links.length) amtBox.addEventListener('input', syncLinks);
    // A pay link: open the payment app, then ask (the sheet waits with the question for when the leader is back).
    ov.querySelectorAll('.pm-link').forEach(function (b) {
      b.onclick = function () {
        pick(b.getAttribute('data-m'));
        var label = L().methodLabel(method);
        window._ootLastPayLink = b.getAttribute('data-url');
        try { _ootShareSheetOpen(); } catch (e) {}
        try { window.open(b.getAttribute('data-url'), '_blank', 'noopener'); } catch (e) {}
        ov.querySelector('.pm-form').hidden = true;
        var ask = ov.querySelector('.pm-ask'); ask.hidden = false;
        ov.querySelector('.pm-ask-why').textContent = 'You opened ' + label + ' to pay ' + p0.name + ' ' + fmt(amtNow()) + '. ' + window.OOT_BRAND.name + ' can’t see whether it went through: check ' + label + ', then answer here.';
        ov.querySelector('.pm-yes').textContent = 'Yes, mark paid (' + label + ')';
      };
    });
    ov.querySelector('.pm-notyet').onclick = function () { try { _ootShareSheetClosed(); } catch (e) {} ov.querySelector('.pm-ask').hidden = true; ov.querySelector('.pm-form').hidden = false; };
    function go(btn) {
      try { _ootShareSheetClosed(); } catch (e) {}
      var date = ov.querySelector('.pm-date').value || today();
      var docs = people.map(function (x) {
        var amt = single ? M().toCents(ov.querySelector('.pm-amt').value) * (neg ? -1 : 1) : x.cents;
        return paymentDoc(x.id, x.name, amt, method, date, opts.forPay || (g ? g.id : ''), g ? '' : (opts.payNoteText || 'Settle up'));
      }).filter(function (d) { return d.cents; });
      if (!docs.length) { toast('Add the amount', { tone: 'error' }); return; }
      saveOnce(ov, btn, docs.concat(opts.extra || []), function () { whenCounted(docs.map(function (d) { return d.id; }), true, function () {
        // PAY-OLD-SHEET-FLASH: the sheet under the question is drawn again before the question goes, so its old balance is never seen.
        if (opts.after && document.body.contains(ov)) opts.after();
        if (g && document.getElementById('oot-pay-split') && !(_ootTab() && OOT_TABLET_PANES.payAway())) reopenBreakdown(g.id);   // not if it was closed meanwhile
        ov.remove();
        toast(docs.length === 1 ? (docs[0].cents < 0 ? 'Payment from ' : 'Paid: ') + docs[0].toName + ' ' + fmt(Math.abs(docs[0].cents)) + ' · ' + L().methodLabel(method) : docs.length + ' people marked paid', { tone: 'success' });
        pushPaid(docs);
      }); });
    }
    ov.querySelector('.pm-go').onclick = function () { go(this); };
    ov.querySelector('.pm-yes').onclick = function () { go(this); };
  }
  /** Request 167: a phone alert to each bandmate just marked paid ("Pat marked you paid $120"); the push worker reads
   *  each payment itself and alerts only its payee. Best effort: the dot and the bell show it either way. */
  function pushPaid(docs) {
    var ids = docs.filter(function (d) { return d.cents > 0 && String(d.to) !== me(); }).map(function (d) { return String(d.id); });
    try { if (ids.length && typeof _ootBandPushConfigured === 'function' && _ootBandPushConfigured()) _ootBandPushSend({ kind: 'pay-marked', bandId: bandId(), ids: ids.slice(0, 20) }, null).catch(function () {}); } catch (e) {}
  }
  /** The note a pay link fills in: "Pier St Hall 12/12 + PA cable". */
  function payNote(g, personId, extra) {
    var bits = [];
    if (g) {
      var d = String(g.date || '');
      bits.push((g.venue || 'Gig') + (/^\d{4}-\d{2}-\d{2}$/.test(d) ? ' ' + Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10)) : ''));
      (g.costs || []).forEach(function (k) { if (k && personId && String(k.paidBy) === String(personId) && k.label) bits.push(k.label); });
    }
    if (extra) bits.push(extra);
    if (!bits.length) bits.push('Settle up · ' + (typeof _ootBandName === 'function' ? _ootBandName() : 'band'));
    return bits.join(' + ');
  }
  function reopenBreakdown(id) {
    if (_ootTab()) OOT_TABLET_PANES.payPick(id);
    if (privateView()) { partSheet(id); return; }
    var rost = roster(), po = M().payout(entries(), rost);
    var r = po.entries.find(function (x) { return String(x.entry.id) === String(id); });
    if (r && r.basis === 'lineup') breakdown(r, rost);
  }

  /**
   * A16 (Dec 27): what the balance counts. It used to say "from Dec 9, 2026", the day tracking was built, beside Oct and
   * Nov gigs: any payout split by who played counts, whatever its date; only payouts logged without who played don't.
   */
  function countsNote() {
    var older = entries().some(function (e) { return e && M().isGig(e) && !M().hasLineup(e); });
    return 'Counts payouts split by who played and payments recorded here.' + (older ? ' Older payouts logged without who played aren’t counted.' : '');
  }
  function isGuest(id, rost) { return (rost || []).some(function (m) { return String(m.id) === String(id) && m.role === 'guest'; }); }
  /** One person: their balance, what they were owed and paid; settle up and add a reimbursement (owners and admins). */
  function personSheet(id, back) {
    if (arguments.length > 1) personBack = back || null;   // a refresh of the open sheet keeps where it goes back to
    var rost = roster(), led = L().ledger(entries(), rost), p = led.byId[String(id)];
    if (!p) return;
    var you = p.id === me(), canPay = admin();
    var cls = p.balance > 0 ? 'owed' : (p.balance < 0 ? 'neg' : 'paid');
    var items = p.items.map(function (it) { return { date: it.date, html: '<div class="ps-row" data-item="' + esc(it.payId) + '"><div><div class="ps-who">' + esc(it.label || 'Payout') + '</div><div class="ps-how">' + esc(dateLabel(it.date)) + (it.pay ? ' · pay ' + fmt(it.pay) : '') + (it.reimb ? ' · paid back ' + fmt(it.reimb) : '') + (it.shares ? ' · ' + esc(it.shares) : '') + '</div>' + (it.why ? '<div class="ps-how ps-why">Why: ' + esc(it.why) + '</div>' : '') + '</div><div class="ps-right"><b>' + fmt(it.due) + '</b>' + statusHtml(it) + (canPay && it.adjust ? '<button type="button" class="ps-quiet pp-undo" data-doc="' + esc(it.payId) + '" data-what="reimbursement">Remove</button>' : '') + '</div></div>' }; })
      .concat(p.payments.map(function (pm) { return { date: pm.date, html: '<div class="ps-row" data-payment="' + esc(pm.payId) + '"><div><div class="ps-who">' + (pm.cents < 0 ? 'Paid the band' : 'Paid') + ' · ' + esc(L().methodLabel(pm.method)) + '</div><div class="ps-how">' + esc(dateLabel(pm.date)) + (pm.label ? ' · ' + esc(pm.label) : '') + (editHook('paymentEdited', pm.payId) ? ' · edited' : '') + '</div></div><div class="ps-right"><b>' + fmt(-pm.cents) + '</b>' + (canPay ? '<span class="pp-pm-acts"><button type="button" class="ps-quiet pp-edit" data-doc="' + esc(pm.payId) + '">Edit</button><button type="button" class="ps-quiet pp-undo" data-doc="' + esc(pm.payId) + '" data-what="payment">Undo</button></span>' : '') + '</div></div>' }; }))
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).map(function (x) { return x.html; }).join('');
    var body = '<div class="ps-big ' + cls + '" data-balance="' + p.balance + '">' + esc(L().balanceText(p, you)) + '</div>' +
      '<div class="onb-muted" style="margin-bottom:8px">Pay ' + fmt(p.pay) + ' · paid back ' + fmt(p.reimb) + ' · paid ' + fmt(p.paid) + '. ' + esc(countsNote()) + '</div>' +
      '<div class="ps-rows">' + (items || '<div class="onb-muted">Nothing yet.</div>') + '</div>' +
      '<div class="ps-actions">' + (canPay && p.balance ? '<button type="button" class="onb-primary pp-settle">' + (p.balance > 0 ? 'Settle up ' + fmt(p.balance) : 'Record ' + esc(p.name) + '’s payment') + '</button>' : '') +
      (canPay ? '<button type="button" class="onb-secondary pp-adjust">Record reimbursement</button>' : '') +
      '<button type="button" class="onb-secondary pp-report">' + (you ? 'My pay report' : 'Pay report') + '</button></div>';
    var ov = sheet('oot-pay-person', (p.name || 'Bandmate') + (you ? ' (you)' : '') + (p.sub ? ' (sub)' : ''), body, { onClose: function () { var b = personBack; personBack = null; if (b) b(); } });
    var s = ov.querySelector('.pp-settle');
    if (s) s.onclick = function () { markPaid([{ id: p.id, name: p.name, cents: p.balance }], null, { after: function () { personSheet(p.id); } }); };
    var a = ov.querySelector('.pp-adjust'); if (a) a.onclick = function () { adjustSheet(p.id); };
    ov.querySelector('.pp-report').onclick = function () { personBack = null; ov.remove(); reportSheet(p.id); };
    ov.querySelectorAll('.pp-edit').forEach(function (b) { b.onclick = function () { editHook('editPayment', b.getAttribute('data-doc'), function () { personSheet(p.id); }); }; });
    ov.querySelectorAll('.pp-undo').forEach(function (b) {
      b.onclick = function () {
        var what = b.getAttribute('data-what');
        appConfirm({ title: what === 'payment' ? 'Undo this payment?' : 'Remove this reimbursement?', message: 'It comes off ' + (p.name || 'their') + '’s record and the balance changes.', okLabel: what === 'payment' ? 'UNDO' : 'REMOVE' }).then(function (ok) {
          if (!ok) return;
          _ootAfterWrite(_ootBandWrite(function () { return col().doc(b.getAttribute('data-doc')).delete(); }, 'pay log'), function () { whenCounted([b.getAttribute('data-doc')], false, function () { if (document.body.contains(ov)) personSheet(p.id); }); toast(what === 'payment' ? 'Payment undone' : 'Reimbursement removed', { tone: 'info' }); });
        });
      };
    });
  }

  /** A reimbursement (or extra pay) not tied to a gig: the band owes someone for strings, a cable, a deposit… */
  function adjustSheet(personId) {
    var rost = roster(), led = L().ledger(entries(), rost);
    var people = led.people.filter(function (p) { return p.member || p.sub; });
    var body = '<label class="onb-label">Who<select class="onb-input aj-who">' + people.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === String(personId) ? ' selected' : '') + '>' + esc(p.name) + (p.sub ? ' (sub)' : '') + '</option>'; }).join('') + '</select></label>' +
      '<div class="onb-label">What is it</div><div class="fly-seg aj-type" role="group"><button type="button" data-t="reimb" aria-pressed="true">Paid back (expense)</button><button type="button" data-t="pay" aria-pressed="false">Extra pay</button></div>' +
      '<label class="onb-label">What for<input class="onb-input aj-label" maxlength="60" placeholder="e.g. new mic cable for the band"></label>' +
      '<label class="onb-label">Amount ($)<input class="onb-input aj-amt" type="number" inputmode="decimal" step="0.01" min="0" placeholder="e.g. 25"></label>' +
      '<label class="onb-label">Date<input class="onb-input aj-date" type="date" value="' + today() + '"></label>' +
      '<div class="onb-muted" style="margin-top:8px">No approval needed. The band owes them this until it’s paid. Expenses paid back are kept apart from pay in reports.</div>' +
      '<div class="ps-actions"><button type="button" class="onb-primary aj-go">Add</button></div>';
    var ov = sheet('oot-pay-adjust', 'Record reimbursement', body, { z: 10010 });
    var type = 'reimb';
    ov.querySelectorAll('.aj-type button').forEach(function (b) { b.onclick = function () { type = b.getAttribute('data-t'); ov.querySelectorAll('.aj-type button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); }; });
    ov.querySelector('.aj-go').onclick = function () {
      var who = ov.querySelector('.aj-who').value, label = ov.querySelector('.aj-label').value.trim(), amt = M().toCents(ov.querySelector('.aj-amt').value);
      if (!label) { toast('Say what it’s for', { tone: 'error' }); return; }
      if (!amt) { toast('Add the amount', { tone: 'error' }); return; }
      var p = led.byId[who];
      var d = { id: newId('aj-'), kind: 'adjust', type: type, to: who, toName: p ? p.name : '', cents: amt, label: label, venue: label, gross: 0, exp: 0, date: ov.querySelector('.aj-date').value || today(), createdBy: me(), createdByName: (typeof myName !== 'undefined' && myName) || '', createdAt: Date.now() };
      saveOnce(ov, this, [d], function () { ov.remove(); toast('Added: ' + label + ' ' + fmt(amt) + ' for ' + d.toName, { tone: 'success' }); if (document.getElementById('oot-pay-person')) personSheet(who); });
    };
  }

  /** Pay report: one year; musicians see their own, owners and admins anyone's or everyone's. */
  function reportSheet(personId) {
    var rost = roster(), all = entries(), led = L().ledger(all, rost);
    var canAll = admin();
    var who = canAll ? (personId == null ? '' : String(personId)) : me();
    var yrs = L().years(all, new Date().getFullYear());
    var year = yrs[0];
    function draw(ov) {
      var rep = L().report(all, rost, { year: year, personId: who || null });
      var h = '';
      if (!who) {
        h = '<table class="pr-table"><thead><tr><th>Person</th><th>Pay</th><th>Paid back</th><th>Paid</th></tr></thead><tbody>' +
          rep.people.map(function (p) { return '<tr data-person="' + esc(p.id) + '"><td>' + esc(p.name) + (p.sub ? ' (sub)' : '') + '</td><td>' + fmt(p.total.pay) + '</td><td>' + fmt(p.total.reimb) + '</td><td>' + fmt(p.total.paid) + '</td></tr>'; }).join('') +
          '<tr class="pr-total"><td>Everyone</td><td>' + fmt(rep.total.pay) + '</td><td>' + fmt(rep.total.reimb) + '</td><td>' + fmt(rep.total.paid) + '</td></tr></tbody></table>';
      } else {
        var p = rep.people[0] || { months: [], total: { pay: 0, reimb: 0, paid: 0 }, untracked: 0 };
        h = '<table class="pr-table"><thead><tr><th>Month</th><th>Pay</th><th>Paid back</th><th>Paid</th></tr></thead><tbody>' +
          p.months.map(function (m, i) { return (m.pay || m.reimb || m.paid) ? '<tr data-month="' + (i + 1) + '"><td>' + L().MONTHS[i] + '</td><td>' + fmt(m.pay) + '</td><td>' + fmt(m.reimb) + '</td><td>' + fmt(m.paid) + '</td></tr>' : ''; }).join('') +
          '<tr class="pr-total"><td>' + year + '</td><td>' + fmt(p.total.pay) + '</td><td>' + fmt(p.total.reimb) + '</td><td>' + fmt(p.total.paid) + '</td></tr></tbody></table>' +
          (led.byId[who] ? '<div class="onb-muted pr-balance" style="margin-top:10px">Now: ' + esc(L().balanceText(led.byId[who], who === me())) + '</div>' : '') +
          (p.untracked ? '<div class="pr-note">' + fmt(p.untracked) + ' of this pay was logged before payments were recorded in the app.</div>' : '');
      }
      h += '<div class="pr-note">Paid back is expenses repaid, kept apart from pay. For your records.</div>';
      ov.querySelector('.pr-body').innerHTML = h;
      ov.querySelectorAll('.pr-years button').forEach(function (b) { b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-y')) === year)); });
    }
    var body = '<div class="fly-seg pr-years" role="group" aria-label="Year">' + yrs.slice(0, 4).map(function (y) { return '<button type="button" data-y="' + y + '" aria-pressed="false">' + y + '</button>'; }).join('') + '</div>' +
      (canAll ? '<label class="onb-label">Who<select class="onb-input pr-who"><option value="">Everyone</option>' + led.people.filter(function (p) { return p.member || p.items.length || p.payments.length || p.sub; }).map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === who ? ' selected' : '') + '>' + esc(p.name) + (p.sub ? ' (sub)' : '') + '</option>'; }).join('') + '</select></label>' : '') +
      '<div class="pr-body" style="margin-top:10px"></div>' +
      '<div class="ps-actions"><button type="button" class="onb-primary pr-csv">Download .csv</button><button type="button" class="onb-secondary pr-text">Share as text</button></div>';
    var ov = sheet('oot-pay-report', who && who !== me() && led.byId[who] ? 'Pay report · ' + led.byId[who].name : (who ? 'My pay report' : 'Pay report'), body);
    ov.querySelectorAll('.pr-years button').forEach(function (b) { b.onclick = function () { year = Number(b.getAttribute('data-y')); draw(ov); }; });
    var sel = ov.querySelector('.pr-who'); if (sel) sel.onchange = function () { who = sel.value; draw(ov); };
    function base() { var n = who && led.byId[who] ? '-' + _ootSlug(led.byId[who].name) : ''; return _ootExportPrefix() + '-Pay-' + year + n; }
    ov.querySelector('.pr-csv').onclick = function () { _ootDownloadFile(base() + '.csv', L().csv(all, rost, { year: year, personId: who || null }), 'text/csv;charset=utf-8'); };
    ov.querySelector('.pr-text').onclick = function () { shareText(base() + '.txt', L().reportText(all, rost, { year: year, personId: who || null, band: _ootBandName() })); };
    draw(ov);
  }

  /** Share text: the phone's share menu (a text message, the band chat app…); else save it as a .txt. */
  function shareText(filename, text) {
    if (navigator.share) {
      try { _ootShareSheetOpen(); } catch (e) {}
      navigator.share({ title: filename.replace(/\.txt$/, ''), text: text }).then(function () { try { _ootShareSheetClosed(); } catch (e) {} }, function (err) {
        try { _ootShareSheetClosed(); } catch (e) {}
        if (!err || err.name !== 'AbortError') _ootDownloadFile(filename, text, 'text/plain;charset=utf-8');
      });
      return;
    }
    _ootDownloadFile(filename, text, 'text/plain;charset=utf-8');
  }

  // ── How to pay me (bands/{b}/payHandles/{memberId}: the person and the band's owners and admins only) ───────────────
  var handles = {}, handlesFor = '', handlesUnsub = null, handlesReady = false, markWaiting = null;
  /** Mark paid opened before the payment details loaded: draw it again now, with what was typed, picked or dated. */
  function markRefresh() {
    var w = markWaiting; markWaiting = null;
    if (!w || !w.ov.isConnected || w.ov.querySelector('.pm-form').hidden || w.ov.querySelector('.pm-go:disabled, .pm-yes:disabled')) return;   // closed, or already being saved
    var p0 = w.people[0], h = handles[p0.id] || {};
    if (!h.venmo && !h.cashapp && !h.paypal && !h.zelle) {
      // No payment app to open: only the line saying so is added, in place.
      var why = w.ov.querySelector('.pm-how-why');
      if (why && !w.ov.querySelector('.pm-no-handles')) why.insertAdjacentHTML('afterend', '<div class="onb-muted pm-no-handles" style="font-size:12.5px;opacity:.85">' + esc(String(p0.name).split(' ')[0]) + ' hasn’t added Venmo or other payment details yet.</div>');
      return;
    }
    var amt = w.ov.querySelector('.pm-amt'), dt = w.ov.querySelector('.pm-date'), picked = w.ov.getAttribute('data-picked');
    var keep = { amt: amt ? amt.value : null, date: dt ? dt.value : null, focus: document.activeElement && w.ov.contains(document.activeElement) ? document.activeElement.className : '' };
    markPaid(w.people, w.g, w.opts);
    var ov = document.getElementById('oot-pay-mark'); if (!ov) return;
    if (keep.amt != null && ov.querySelector('.pm-amt')) { ov.querySelector('.pm-amt').value = keep.amt; ov.querySelector('.pm-amt').dispatchEvent(new Event('input')); }   // the links pay it too
    if (keep.date != null && ov.querySelector('.pm-date')) ov.querySelector('.pm-date').value = keep.date;
    var b = picked && ov.querySelector('.pm-how button[data-m="' + picked + '"]'); if (b) b.click();
    if (keep.focus === 'onb-input pm-amt' || keep.focus === 'onb-input pm-date') { try { ov.querySelector('.' + keep.focus.split(' ')[1]).focus(); } catch (e) {} }
  }
  function bandId() { try { return String(_ootBandIdNow() || ''); } catch (e) { return ''; } }
  function handlesCol() { return db.collection('bands/' + bandId() + '/payHandles'); }
  function ensureHandles() {
    var b = bandId(); if (!b || !me()) return;
    var key = b + '|' + me() + '|' + (admin() ? 'a' : 'm');
    if (key === handlesFor) return;
    if (handlesUnsub) { try { handlesUnsub(); } catch (e) {} handlesUnsub = null; }
    handlesFor = key; handles = {}; handlesReady = false;
    var fail = function (err) { try { console.warn('[pay] handles', err && err.code); } catch (e) {} };
    try {
      if (admin()) handlesUnsub = handlesCol().onSnapshot(function (snap) { var h = {}; snap.forEach(function (d) { h[d.id] = d.data(); }); handles = h; handlesReady = true; nudge(); markRefresh(); }, fail);
      else handlesUnsub = handlesCol().doc(me()).onSnapshot(function (d) { handles = {}; if (d.exists) handles[me()] = d.data(); handlesReady = true; nudge(); markRefresh(); }, fail);
    } catch (e) { fail(e); }
  }
  /** Shows "Add how bandmates can pay you" under Request reimbursement until you've saved at least one way. */
  // STARTHERE-AUTOTICK: my details arrived; Help's Start here list ticks its step.
  function nudge() { try { window.dispatchEvent(new Event('oot-steps')); } catch (e) {} }
  /** Have I saved a way to be paid? */
  function hasHandles() { ensureHandles(); var h = handles[me()] || {}; return !!(h.venmo || h.cashapp || h.paypal || h.zelle || h.prefer); }
  /** What the band still owes this person, as money ('' = nothing): asked before they're removed. */
  function owes(id) {
    if (!admin()) return '';
    var p = L().ledger(entries(), roster()).people.filter(function (x) { return String(x.id) === String(id); })[0];
    return p && p.balance > 0 ? fmt(p.balance) : '';
  }
  // Dec 10: the "Add how bandmates can pay you" line was removed (How to pay me is in Pay ⋮)
  /** Pay ⋮: the less frequent jobs that used to be buttons at the bottom of Pay. */
  function menuItems() {
    // SUB-OWN-PAY: a sub's menu is their own report and how to pay them (subs don't log pay or ask to be paid back).
    if (on() && role() === 'guest') return [
      { label: 'Pay log', sub: 'Every payout you played, newest first', ico: '📒', action: openLogSheet, cls: 'pay-menu-log' },
      { label: 'My pay report', sub: 'Your pay and payments', ico: '📄', action: function () { reportSheet(who()); } },
      { label: 'How to pay me', sub: 'Your Venmo, Cash App, PayPal or Zelle', ico: '💳', action: handlesSheet, cls: 'pay-menu-handles' }
    ].slice(_ootTab() ? 1 : 0);
    // PAY-REWORK (Dec 26): what used to sit on the page lives here: the Pay log first, then the report, who sees the
    // band's money (leaders), your paid-back requests, how to pay you, past gigs.
    var canPay = admin(), mine = me(), logHere = _ootTab();   // a tablet has the log on the page
    var logSub = logInfo.n ? logInfo.n + (logInfo.n === 1 ? ' payout' : ' payouts') + (logInfo.last ? ' · last ' + shortDate(logInfo.last) : '') + ' · newest first' : 'Every payout, newest first · nothing yet';
    var out = [{ label: 'Pay log', sub: logSub, ico: '📒', action: openLogSheet, cls: 'pay-menu-log' },
      { label: canPay ? 'Pay report' : 'My pay report', sub: canPay ? 'Everyone’s pay, paid back and payments' : 'Your pay, paid back and payments', ico: '📄', action: function () { reportSheet(canPay ? null : mine); } }];
    // PAY-OPEN-SETTING: "Who sees the band's money", owners and admins (js/oot-pay-open.js).
    if (canPay && window.OOT_PAY_OPEN) out.push({ label: OOT_PAY_OPEN.TITLE, sub: OOT_PAY_OPEN.rowSub(), ico: '👁', action: function () { OOT_PAY_OPEN.open(); }, cls: 'pay-menu-payopen' });
    out.push({ label: 'My paid-back requests', sub: 'Everything you’ve asked for, and what happened', ico: '🧾', action: myRequestsSheet, cls: 'pay-menu-myreq' });
    out.push({ label: 'How to pay me', sub: 'Your Venmo, Cash App, PayPal or Zelle', ico: '💳', action: handlesSheet, cls: 'pay-menu-handles' });
    out.push({ label: 'Past gigs', sub: 'Each past gig with its notes and pay', ico: '🎤', action: pastGigsSheet });
    return logHere ? out.slice(1) : out;
  }
  var PREFER = [['venmo', 'Venmo'], ['cashapp', 'Cash App'], ['paypal', 'PayPal'], ['zelle', 'Zelle'], ['cash', 'Cash'], ['check', 'Check']];
  function handlesSheet() {
    ensureHandles();
    var h = handles[me()] || {};
    var f = function (cls, label, ph, val, mode) { return '<label class="onb-label">' + label + '<input class="onb-input ' + cls + '" maxlength="80" autocomplete="off" autocapitalize="none" spellcheck="false"' + (mode ? ' inputmode="' + mode + '"' : '') + ' placeholder="' + ph + '" value="' + esc(val || '') + '"></label>'; };
    var body = '<div class="onb-muted" style="margin:0 0 4px">So your bandleader knows where to send your pay. The money goes through Venmo, Cash App, PayPal or Zelle; ' + esc(window.OOT_BRAND.name) + ' only keeps track. Only you and the band’s owners and admins can see this.</div>' +
      f('hp-venmo', 'Venmo', '@your-username', h.venmo) + f('hp-cashapp', 'Cash App', '$yourcashtag', h.cashapp) + f('hp-paypal', 'PayPal.me', 'your PayPal.me name', h.paypal) +
      f('hp-zelle', 'Zelle phone or email', 'e.g. 555-0101 or you@example.com', h.zelle, 'email') +
      '<div class="onb-label">I prefer</div><div class="fly-seg hp-prefer" role="group" aria-label="Preferred way to be paid">' + PREFER.map(function (m) { return '<button type="button" data-m="' + m[0] + '" aria-pressed="' + (h.prefer === m[0]) + '">' + m[1] + '</button>'; }).join('') + '</div>' +
      '<div class="ps-actions"><button type="button" class="onb-primary hp-save">Save</button></div>';
    var ov = sheet('oot-pay-handles', 'How to pay me', body);
    var prefer = h.prefer || '';
    ov.querySelectorAll('.hp-prefer button').forEach(function (b) { b.onclick = function () { prefer = b.getAttribute('data-m'); ov.querySelectorAll('.hp-prefer button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); }; });
    ov.querySelector('.hp-save').onclick = function () {
      var v = function (c) { return ov.querySelector('.' + c).value.trim(); };
      var d = { venmo: v('hp-venmo').replace(/^@+/, ''), cashapp: v('hp-cashapp').replace(/^\$+/, ''), paypal: v('hp-paypal').replace(/^(https?:\/\/)?(www\.)?paypal\.me\//i, ''), zelle: v('hp-zelle'), prefer: prefer, updatedAt: Date.now() };
      var p = _ootBandWrite(function () { return handlesCol().doc(me()).set(d); }, 'payment details');
      _ootAfterWrite(p, function () { handles[me()] = d; ov.remove(); toast('Saved: how to pay you', { tone: 'success' }); });
    };
    if (window._ootSaveWatch) window._ootSaveWatch(ov, { save: '.hp-save', close: '.ps-close' });   // Save dims until something changes
  }

  // ── Paid-back requests: any musician asks; owners and admins approve (pay now, or with the next gig pay) or decline ──
  function requests() { return entries().filter(function (e) { return e && e.kind === 'request'; }); }
  function waitingRequests() { return requests().filter(function (r) { return r.status === 'waiting' || !r.status; }); }
  /** Approved "with the next gig pay", not yet added to a payout. */
  function nextRequests() { return requests().filter(function (r) { return r.status === 'approved' && r.next && !r.inPay; }); }

  /** A photo from the phone → a compressed JPEG data URL under ~200 KB (stored in the request, like the app's other images). */
  function compressPhoto(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var max = 1280, out = null;
        for (var tries = 0; tries < 6 && !out; tries++) {
          var s = Math.min(1, max / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          for (var q = 0.8; q >= 0.45 && !out; q -= 0.12) { var d = c.toDataURL('image/jpeg', q); if (d.length <= 200000) out = d; }
          max = Math.round(max * 0.75);
        }
        URL.revokeObjectURL(url);
        out ? resolve(out) : reject(new Error('too big'));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('not an image')); };
      img.src = url;
    });
  }

  function askSheet() {
    // Owners and admins can also record one for a bandmate from here (no approval); musicians only see their own request.
    var body = (admin() ? '<div class="fly-seg rq-for" role="group"><button type="button" data-for="me" aria-pressed="true">For me</button><button type="button" data-for="mate" aria-pressed="false">For a bandmate</button></div>' : '') +
      '<div class="onb-muted" style="margin:0 0 4px">Bought something for the band? Send it here. An owner or admin approves it, and it’s paid back apart from your pay.</div>' +
      '<label class="onb-label">What it was for<input class="onb-input rq-label" maxlength="60" placeholder="e.g. PA cable, business cards"></label>' +
      '<label class="onb-label">Amount ($)<input class="onb-input rq-amt" type="number" inputmode="decimal" step="0.01" min="0" placeholder="e.g. 24.99"></label>' +
      '<label class="onb-label">Date you paid<input class="onb-input rq-date" type="date" value="' + today() + '"></label>' +
      '<label class="onb-label">Note (optional)<input class="onb-input rq-note" maxlength="140" placeholder="e.g. Guitar Center, for Saturday’s gig"></label>' +
      '<div class="onb-label">Receipt photo (optional)</div><div class="rq-photo-wrap"><img class="rq-photo-preview" alt="Receipt" hidden>' +
      // Dec 10 (Rich): one button opened only the gallery on his Galaxy. Two choices, as receipt apps offer: the camera
      // (capture asks the phone for the back camera) or a photo already on the phone.
      '<div class="rq-photo-row" style="display:flex;gap:8px;margin-top:6px">' +
      '<label class="onb-secondary rq-photo-pick rq-photo-cam-pick" style="flex:1 1 0;min-width:0;display:flex;align-items:center;justify-content:center;min-height:44px;cursor:pointer;text-align:center"><span class="rq-pick-t">📷 Camera</span><input class="rq-photo-cam" type="file" accept="image/*" capture="environment" hidden></label>' +
      '<label class="onb-secondary rq-photo-pick rq-photo-gal-pick" style="flex:1 1 0;min-width:0;display:flex;align-items:center;justify-content:center;min-height:44px;cursor:pointer;text-align:center"><span class="rq-pick-t">🖼 Gallery</span><input class="rq-photo" type="file" accept="image/*" hidden></label>' +
      '</div><div class="onb-muted rq-photo-status" style="margin-top:4px" hidden></div>' +
      '<button type="button" class="ps-quiet rq-photo-drop" hidden>Remove photo</button></div>' +
      '<div class="ps-actions"><button type="button" class="onb-primary rq-go">Send request</button></div>';
    var ov = sheet('oot-pay-ask', admin() ? 'Reimbursement' : 'Ask to be paid back', body);
    var mate = ov.querySelector('.rq-for [data-for="mate"]'); if (mate) mate.onclick = function () { ov.remove(); adjustSheet(''); };
    var photo = '';
    var inps = [ov.querySelector('.rq-photo-cam'), ov.querySelector('.rq-photo')], prev = ov.querySelector('.rq-photo-preview'), drop = ov.querySelector('.rq-photo-drop'), stat = ov.querySelector('.rq-photo-status');
    var say = function (t) { stat.textContent = t || ''; stat.hidden = !t; };
    inps.forEach(function (inp) {
      inp.onchange = function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        say('Shrinking the photo…');
        compressPhoto(f).then(function (d) { photo = d; prev.src = d; prev.hidden = false; drop.hidden = false; say(''); inp.value = ''; },
          function () { say(''); inp.value = ''; toast('That photo couldn’t be used. Try another.', { tone: 'error' }); });
      };
    });
    drop.onclick = function () { photo = ''; prev.hidden = true; prev.removeAttribute('src'); drop.hidden = true; inps.forEach(function (i) { i.value = ''; }); };
    ov.querySelector('.rq-go').onclick = function () {
      var label = ov.querySelector('.rq-label').value.trim(), amt = M().toCents(ov.querySelector('.rq-amt').value);
      if (!label) { toast('Say what it was for', { tone: 'error' }); return; }
      if (!(amt > 0)) { toast('Add the amount', { tone: 'error' }); return; }
      if (amt > 10000000) { toast('That’s more than $100,000. Check the amount.', { tone: 'error' }); return; }
      var d = { id: newId('rq-'), kind: 'request', status: 'waiting', to: me(), toName: String((typeof myName !== 'undefined' && myName) || '').slice(0, 80), cents: amt, label: label, note: ov.querySelector('.rq-note').value.trim(),
        date: ov.querySelector('.rq-date').value || today(), venue: 'Paid back: ' + label, gross: 0, exp: 0, createdBy: me(), createdAt: Date.now() };
      if (photo) d.photo = photo;
      var btn = this;
      // PAY-SOLE-APPROVER (the bandleader, Dec 26, option A): when nobody else could approve it (the only owner or
      // admin asking for themselves), it is recorded as approved straight away: no step approving your own request.
      // Owners and admins may already write any pay entry, so this is the same create, approved (no rules change).
      if (soleApprover()) {
        d.status = 'approved'; d.decidedBy = me(); d.decidedByName = d.toName; d.decidedAt = Date.now();
        saveOnce(ov, btn, [d], function () { ov.remove(); toast('Recorded \u2014 ' + fmt(amt) + ' for ' + lowerFirst(label), { tone: 'success' }); });
      } else saveOnce(ov, btn, [d], function () { ov.remove(); toast('Sent: ' + label + ' ' + fmt(amt) + '. Waiting for approval.', { tone: 'success' }); });
    };
  }

  /** One request: what, how much, the receipt; owners and admins decide here. */
  /** True when I'm an owner or admin and no other active owner or admin could approve my request. */
  function soleApprover() {
    if (!admin()) return false;
    var all = (typeof members !== 'undefined' && members) || [];
    return !all.some(function (m) { return m && String(m.id) !== me() && (m.role === 'owner' || m.role === 'admin') && (m.status || 'active') === 'active' && !m.sample; });
  }
  /** "Cables I bought" → "cables I bought" in a sentence; leaves "PA hire" and "Guitar Center" alone. */
  function lowerFirst(t) { t = String(t || ''); return /^[A-Z][a-z]+(\s+([a-z0-9]|I\b)|$)/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t; }
  function requestSheet(id) {
    var r = requests().find(function (x) { return String(x.id) === String(id); }); if (!r) return;
    var rost = roster(), led = L().ledger(entries(), rost), st = L().requestState(r, led, entries());
    if (String(r.to) === me()) markSeen(r, st);
    var canDecide = admin() && (r.status === 'waiting' || !r.status);
    if (canDecide) ensureHandles();   // Approve and pay now offers their Venmo / Cash App / PayPal
    var who = whoIs(r);
    var body = '<div class="ps-big ' + (st.state === 'paid' ? 'paid' : st.state === 'declined' ? 'neg' : 'owed') + '">' + fmt(r.cents) + '</div>' +
      '<div class="onb-muted">' + esc(who) + (String(r.to) === me() ? ' (you)' : '') + ' · paid ' + esc(dateLabel(r.date)) + '</div>' +
      (r.note ? '<div class="ps-how" style="margin-top:6px">“' + esc(r.note) + '”</div>' : '') +
      '<div class="rq-state" data-state="' + st.state + '" style="margin:10px 0 4px"><span class="ps-st ' + (st.state === 'paid' ? 'paid' : st.state === 'declined' ? 'neg' : 'owed') + '"><span class="pl-dot"></span>' + esc(st.text) + '</span></div>' +
      (r.photo ? '<img class="rq-receipt" alt="Receipt for ' + esc(r.label) + '" src="' + esc(r.photo) + '" style="display:block;max-width:100%;max-height:260px;border-radius:10px;margin:8px 0;object-fit:contain">' : '<div class="onb-muted" style="margin:6px 0">No receipt photo.</div>') +
      '<div class="onb-muted" style="font-size:12.5px">A reimbursement: kept apart from pay in every report.</div>' +
      (canDecide ? '<div class="ps-actions oot-acts"><button type="button" class="onb-primary rq-paynow">Approve and pay</button><button type="button" class="ps-grey rq-decline">Decline…</button></div>' +
        '<div class="ps-links"><button type="button" class="ps-quiet ps-link rq-next">Approve, add to the next gig pay</button></div>' : '');
    var ov = sheet('oot-pay-req', r.label || 'Paid-back request', body);
    // PAY-REQ-DELETE (the bandleader, Dec 26: "there should always be a delete… a trash can"): owners and admins may
    // delete any request (the rules let only them delete pay entries; a musician deleting their own waiting request
    // needs a rules change: CHECKLIST PAY-REQ-DELETE-OWN-RULES). It asks first. The standard can, centred at the bottom.
    if (admin()) {
      trashInFoot(ov, _ootTrashBtn('Delete reimbursement request', function () {
        var paidOut = st.state === 'paid' || r.inPay;
        appConfirm({ title: 'Delete this reimbursement request?', message: who + (String(r.to) === me() ? ' (you)' : '') + ' · ' + r.label + ' · ' + fmt(r.cents) +
          (paidOut ? ' (any payment already recorded for it stays in the Pay log)' : '') + '. This can’t be undone.', okLabel: 'Delete', cancelLabel: 'Keep it', destructive: true }).then(function (ok) {
          if (!ok) return;
          _ootAfterWrite(_ootBandWrite(function () { return col().doc(String(r.id)).delete(); }, 'pay log'), function () { ov.remove(); toast('Reimbursement request deleted', { tone: 'info' }); });
        });
      }, 'rq-delete'));
    }
    function decided(extra) { return Object.assign({}, r, extra, { decidedBy: me(), decidedByName: (typeof myName !== 'undefined' && myName) || '', decidedAt: Date.now() }); }
    var pn = ov.querySelector('.rq-paynow');
    if (pn) pn.onclick = function () {
      ov.remove();
      markPaid([{ id: String(r.to), name: who, cents: r.cents }], null, { title: 'Approve and pay', intro: esc(r.label) + ' · ' + fmt(r.cents) + ' paid back to ' + esc(who) + '.', noteExtra: r.label, forPay: String(r.id), payNoteText: r.label, extra: [decided({ status: 'approved' })], goLabel: 'Approve and mark paid' });
    };
    var nx = ov.querySelector('.rq-next');
    if (nx) nx.onclick = function () { writeAll([decided({ status: 'approved', next: true })], function () { ov.remove(); toast('Approved: ' + who + '’s ' + r.label + ' goes in the next gig pay', { tone: 'success' }); }); };
    var dc = ov.querySelector('.rq-decline');
    if (dc) dc.onclick = function () {
      var acts = ov.querySelector('.ps-actions'), links = ov.querySelector('.ps-links'); if (links) links.remove();
      acts.innerHTML = '<label class="onb-label">Why not? (they’ll see this)<input class="onb-input rq-why" maxlength="140" placeholder="e.g. the band already has a spare"></label><button type="button" class="ps-grey rq-decline-go">Decline</button><button type="button" class="onb-secondary rq-decline-back">Back</button>';
      acts.querySelector('.rq-why').focus();
      acts.querySelector('.rq-decline-back').onclick = function () { requestSheet(id); };
      acts.querySelector('.rq-decline-go').onclick = function () {
        var why = acts.querySelector('.rq-why').value.trim();
        if (!why) { toast('Say why, so ' + who.split(' ')[0] + ' knows', { tone: 'error' }); return; }
        writeAll([decided({ status: 'declined', declineReason: why })], function () { ov.remove(); toast('Declined: ' + r.label, { tone: 'info' }); });
      };
    };
  }

  // Each outcome reaches the musician once: in Needs my attention (and a toast if the app is open) until they look.
  function seenKey() { return 'oot_pay_seen_' + bandId() + '_' + me(); }
  function seenMap() { try { return JSON.parse(localStorage.getItem(seenKey()) || '{}') || {}; } catch (e) { return {}; } }
  function markSeen(r, st) { try { var m = seenMap(); m[r.id] = st.state; localStorage.setItem(seenKey(), JSON.stringify(m)); } catch (e) {} }
  var toasted = {};
  /** What needs me on Pay: owners and admins, each waiting request; a musician, each new outcome of their own requests. */
  function attention() {
    if (!on() || !me()) return [];
    var out = [], all = entries(), led = null, band = '';
    try { band = _ootBandName(); } catch (e) {}
    if (admin()) waitingRequests().forEach(function (r) { out.push({ id: 'pay-' + r.id, payRequest: String(r.id), decide: true, bandName: band, title: whoIs(r, 'A bandmate') + ' asks to be paid back ' + fmt(r.cents), gigTitle: r.label, gigDate: '' }); });
    var seen = seenMap();
    requests().forEach(function (r) {
      if (String(r.to) !== me() || r.status === 'waiting' || !r.status) return;
      led = led || L().ledger(all, roster());
      var st = L().requestState(r, led, all);
      if (seen[r.id] === st.state) return;
      out.push({ id: 'pay-' + r.id + '-' + st.state, payRequest: String(r.id), bandName: band, title: 'Paid-back request: ' + st.text, gigTitle: r.label + ' · ' + fmt(r.cents), gigDate: '' });
    });
    // PAY-EDIT-HISTORY / PAY-REPORT-PROBLEM (Dec 11): a payout or payment changed for me; a report to decide or its answer.
    // Request 167: a payment to me, until I open Pay; with the edit and report notices, newest first.
    return out.concat(paidNotices(band).concat(editHook('attention', band) || []).sort(function (x, y) { return (y.at || 0) - (x.at || 0); }));
  }
  // ── What's new on Pay (request 167): the Pay tab's red dot, and the bell's "marked you paid" notice ──────────────
  // "Seen" is when I last opened Pay, kept with my member record (bands/{b}/members/{me}/settings/seen {pay: ms}) so
  // opening Pay on one phone clears the dot on my others. Until it has loaded nothing counts as new (no flash).
  var seenPay = { key: '', at: 0, ready: false, unsub: null };
  function seenRef() { return db.doc('bands/' + bandId() + '/members/' + me() + '/settings/seen'); }
  function watchSeen() {
    var k = on() && me() ? bandId() + '/' + me() : '';
    if (k === seenPay.key) return;
    if (seenPay.unsub) { try { seenPay.unsub(); } catch (e) {} }
    seenPay = { key: k, at: 0, ready: false, unsub: null };
    if (!k) return;
    readSeen(k, 0);
  }
  /** PAY-DOT-READ-FAIL (Dec 27): a failed read isn't "never opened Pay": that turned two weeks of seen pay red again. It
   *  stays unknown (no dot) and is asked for again, a little later each time. */
  function readSeen(k, tries) {
    var again = function () {
      if (seenPay.key !== k) return;
      seenPay.unsub = null;
      setTimeout(function () { if (seenPay.key === k) readSeen(k, tries + 1); }, Math.min(60000, 2000 * Math.pow(2, tries)));
    };
    try {
      seenPay.unsub = seenRef().onSnapshot({ includeMetadataChanges: true }, function (d) {
        if (seenPay.key !== k) return;
        // "Nothing here" from the phone's own copy while online isn't an answer yet: wait for the server's.
        if (!d.exists && d.metadata && d.metadata.fromCache && navigator.onLine !== false) return;
        var v = d.exists ? Number((d.data() || {}).pay) || 0 : 0;
        if (seenPay.ready && v <= seenPay.at) return;   // nothing new (a metadata-only change)
        seenPay.at = Math.max(seenPay.at, v);
        seenPay.ready = true; changed();
      }, again);
    } catch (e) { again(); }
  }
  function changed() { try { if (typeof _ootRenderNoticeBadges === 'function') _ootRenderNoticeBadges(); } catch (e) {} }
  function seenSince() { return seenPay.at || Date.now() - 14 * 864e5; }   // never opened Pay: the last two weeks are new
  /** Pay was opened (or is on screen while something arrives): everything on it so far is seen, on all my phones. */
  function markTabSeen() {
    watchSeen();
    if (!seenPay.key || !seenPay.ready) return;
    // Everything on Pay now, even if a bandmate's phone clock runs ahead of mine (its time stamps are theirs).
    var now = newOnPay(), had = now.length;
    var t = now.reduce(function (m, x) { return Math.max(m, Number(x.createdAt || x.at) || 0); }, Date.now());
    if (t <= seenPay.at) return;
    seenPay.at = t;
    try { seenRef().set({ pay: t }).catch(function () {}); } catch (e) {}
    if (had) changed();
  }
  /** Money paid to me by someone else since I last looked at Pay. */
  function newPayments() {
    watchSeen();
    if (!on() || !me() || !seenPay.ready) return [];
    var since = seenSince(), mine = me();
    return entries().filter(function (e) { return e && e.kind === 'payment' && String(e.to) === mine && String(e.createdBy) !== mine && Number(e.cents) > 0 && e.createdAt > since; });
  }
  /** Everything that puts a red dot on Pay: a payment to me; a new payout I'm in; for owners and admins, a report or a
   *  paid-back request waiting on them; a payout or payment changed for me. Never what I did myself. */
  function newOnPay() {
    var out = newPayments();
    if (!seenPay.ready) return out;
    var since = seenSince(), mine = me();
    entries().forEach(function (e) {
      if (!e || e.kind === 'payment' || e.kind === 'request' || String(e.createdBy) === mine || !(e.createdAt > since)) return;
      if (e.kind === 'share') { if (String(e.to) === mine && typeof e.pay === 'number') out.push(e); return; }   // PAY-PRIVATE: my part of a new payout
      if (Array.isArray(e.lineup) && e.lineup.some(function (x) { return x && String(x.id) === mine; })) out.push(e);
    });
    if (admin()) waitingRequests().forEach(function (r) { if (String(r.createdBy) !== mine && r.createdAt > since) out.push(r); });
    (editHook('attention', '') || []).forEach(function (n) { if ((n.at || 0) > since) out.push(n); });
    return out;
  }
  function paidNotices(band) {
    return newPayments().map(function (e) {
      var g = e.forPay ? entries().find(function (x) { return String(x.id) === String(e.forPay); }) : null;
      var who = String(e.createdByName || '').trim().split(/\s+/)[0] || 'Your bandleader';
      return { id: 'paid-' + e.id, bandName: band, title: who + ' marked you paid ' + fmt(e.cents), gigTitle: (g && g.venue ? g.venue : (e.note || 'Settle up')) + ' · ' + L().methodLabel(e.method) + ' · ' + dateLabel(e.date),
        gigDate: '', button: 'Open it on Pay', at: e.createdAt || 0, info: true, open: function () { var ns = document.getElementById('oot-notice-sheet'); if (ns) ns.remove(); try { window._ootUserNavAt = Date.now(); _gotoTab('pay'); } catch (x) {} } };
    });
  }
  var attnOpen = {};   // notice id → what a tap opens (edit and report notices: js/oot-pay-edit.js)
  function attentionHtml() {
    attnOpen = {};
    return attention().map(function (n) {
      if (n.open) attnOpen[n.id] = n.open;
      return '<div class="ns-item ns-pay"' + (n.open ? ' data-pay-key="' + esc(n.id) + '"' : ' data-pay-request="' + esc(n.payRequest) + '"') + '><div class="ns-band">' + esc(n.bandName) + ' · Pay</div><b>' + esc(n.title) + '</b><div class="onb-muted" style="margin:2px 0">' + esc(n.gigTitle) + '</div>' +
        '<button type="button" class="onb-secondary ns-pay-open" style="margin-top:6px">' + esc(n.button || (n.decide ? 'Review and approve' : 'Open it on Pay')) + '</button></div>';
    }).join('');
  }
  // PAY-NOTICE-DIRECT (Dec 10): a tap anywhere on a pay row opens that request on Pay, its sheet already up.
  function wireAttention(ov) {
    ov.querySelectorAll('.ns-pay').forEach(function (row) {
      row.style.cursor = 'pointer';
      var k = row.getAttribute('data-pay-key');
      row.onclick = function () { if (k && attnOpen[k]) attnOpen[k](); else openRequest(row.getAttribute('data-pay-request')); };
    });
  }
  /**
   * A pay notice was tapped (Home, the bell's list): the Pay tab, with that request's sheet open on it: the decision
   * (approve, pay now, decline) one tap from the notice. Waits a moment for the pay log if it isn't in yet.
   */
  function openRequest(id, tries) {
    tries = tries || 0;
    if (!tries) {
      var ns = document.getElementById('oot-notice-sheet'); if (ns) ns.remove();
      var sc = document.getElementById('sc-pay');
      if (!(sc && sc.classList.contains('on'))) { try { window._ootUserNavAt = Date.now(); _gotoTab('pay'); } catch (e) {} }
    }
    var have = requests().some(function (x) { return String(x.id) === String(id); });
    if (!have) { if (tries < 30) setTimeout(function () { openRequest(id, tries + 1); }, 150); else toast('That request is no longer on Pay.', { tone: 'info' }); return; }
    requestSheet(id);
  }
  /** The pay log changed: tell a musician about a new outcome while the app is open. */
  function onPay() {
    watchSeen();
    scheduleSync();
    var sc = document.getElementById('sc-pay');
    if (sc && sc.classList.contains('on') && !document.hidden) markTabSeen();   // on screen: it's seen as it arrives
    if (!on() || admin()) return;
    attention().forEach(function (n) { if (toasted[n.id]) return; toasted[n.id] = true; toast(n.title + ' · ' + n.gigTitle, { tone: 'info', duration: 6000 }); });
  }

  /** Requests on the Pay tab: owners and admins, "Paid-back requests (N)"; everyone, "My requests". */
  /** Pay ⋮ → Past gigs: what used to be the collapsed Gig history section at the bottom of Pay. */
  function pastGigsSheet() {
    var ov = sheet('oot-pay-past', 'Past gigs', '<div class="pg-list"></div>');
    try { if (typeof rGigHistory === 'function') rGigHistory(ov.querySelector('.pg-list')); } catch (e) {}
    ov.querySelectorAll('.pay-gig-history-row').forEach(function (r) { r.addEventListener('click', function () { ov.remove(); }); });
  }
  /**
   * + New transaction (PAY-REWORK, Dec 26: the bandleader's "one button"): a sheet asks "What kind of transaction?",
   * with a large row for each kind this person may enter. Owners and admins: Split gig pay, Reimbursement (for
   * themselves, or recorded for a bandmate) and Other income. A musician: only Ask to be paid back, so the button says
   * that and opens it directly (ONLY-LEADER-SPLITS, Dec 26).
   * (The bandleader, Dec 26: no "Band expense"; expenses are covered by Reimbursement.)
   */
  function kinds() {
    var lead = admin();
    // ONLY-LEADER-SPLITS (the bandleader, Dec 26: "Only the leader can split gig pay"; owner and admins, who always have
    // full access): a musician enters one kind, Ask to be paid back. Split gig pay and Other income are leaders'.
    if (!lead) return [{ cls: 'pm-ask-btn', ico: '🧾', t: 'Ask to be paid back', sub: 'You bought something for the band. Ask for it back.', go: askSheet }];
    return [
      { cls: 'pay-new-split', ico: '💵', t: 'Split gig pay', sub: 'The venue paid the band. Divide it between who played.', go: function () { if (typeof _ootPayOpenForm === 'function') _ootPayOpenForm(); } },
      { cls: 'pm-ask-btn', ico: '🧾', t: 'Reimbursement', sub: 'Someone bought something for the band. Record paying them back.', go: askSheet },
      { cls: 'pay-new-income', ico: '💰', t: 'Other income', sub: 'Tips, merch or other money that isn’t gig pay. Split it the same way.', go: openIncome }
    ];
  }
  function toggleNew() {
    if (!on()) { if (typeof _ootPayOpenForm === 'function') _ootPayOpenForm(); return null; }
    if (document.getElementById('oot-pay-kind')) { closeNew(); return null; }
    var list = kinds();
    if (list.length === 1) { list[0].go(); return null; }   // a musician: the one kind opens straight away
    var ov = sheet('oot-pay-kind', 'What kind of transaction?', '<div class="pk-list" id="pay-more" role="list">' + list.map(function (k, i) {
      return '<button type="button" class="pk-row ' + k.cls + '" data-i="' + i + '"><span class="pk-ico" aria-hidden="true">' + k.ico + '</span><span class="pk-w"><b>' + esc(k.t) + '</b><small>' + esc(k.sub) + '</small></span><span class="pk-chev" aria-hidden="true">›</span></button>';
    }).join('') + '</div>');
    ov.querySelectorAll('.pk-row').forEach(function (b) { b.onclick = function () { closeNew(); list[Number(b.getAttribute('data-i'))].go(); }; });
    return ov;
  }
  function closeNew() { var ov = document.getElementById('oot-pay-kind'); if (ov) ov.remove(); }
  function myRequests() { return requests().filter(function (r) { return String(r.to) === me(); }).sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); }); }
  /** Pay ⋮ → My paid-back requests: every request you've sent, newest first, each opening its sheet. */
  function myRequestsSheet() {
    var all = entries(), led = L().ledger(all, roster()), list = myRequests();
    var body = list.length ? '<div class="ps-rows">' + list.map(function (r) {
      var st = L().requestState(r, led, all);
      return '<div class="ps-row mr-row" data-request="' + esc(r.id) + '" style="cursor:pointer"><div><div class="ps-who">' + esc(r.label) + ' · ' + fmt(r.cents) + '</div><div class="ps-how">' + esc(st.text) + '</div></div></div>';
    }).join('') + '</div>' : '<div class="onb-muted">No requests yet. When you buy something for the band, tap ' + (admin() ? '+ New transaction → Reimbursement' : '+ Ask to be paid back') + ' on Pay.</div>';
    var ov = sheet('oot-pay-myreq', 'My paid-back requests', body);
    ov.querySelectorAll('.mr-row').forEach(function (row) { row.onclick = function () { ov.remove(); requestSheet(row.getAttribute('data-request')); }; });
  }
  /** Pay's one heading pattern: a gold section title above its card, as "Pay log" is (PAY-CONSISTENCY). */
  function secHead(t, due) { return '<div class="sh pay-sec-head"><span>' + esc(t) + (due ? '<span class="oot-count" aria-label="' + due + ' waiting for you">' + due + '</span>' : '') + '</span></div>'; }
  function requestsHtml() {
    var h = '', all = entries(), led = L().ledger(all, roster()), mine = me();
    var waiting = waitingRequests();
    // PAY-REWORK: "Needs your OK (n)" only while something waits. An owner's or admin's own request is in it once,
    // marked You (PAY-OWNER-DUP: it was also listed under My requests on the same page).
    if (admin() && waiting.length) {
      h += secHead('Needs your OK', waiting.length) + '<div class="pb-card pb-requests">' + waiting.map(function (r) {
        var own = String(r.to) === mine;
        return '<button type="button" class="pb-row" data-request="' + esc(r.id) + '" data-sign="pos"><span class="pb-who">' + (own ? '<span class="pb-you">You</span> ' : esc(whoIs(r)) + ' · ') + esc(r.label) + (r.photo ? ' <span class="pb-sub">receipt</span>' : '') + '</span><span class="pb-amt">' + fmt(r.cents) + '</span><span class="pb-chev" aria-hidden="true">›</span></button>';
      }).join('') + '</div>';
    }
    // Dec 10 (Rich): settled requests don't belong on Pay. Only ones waiting, or an outcome you haven't seen yet, show
    // here; the full list is Pay ⋮ → My paid-back requests (myRequestsSheet). One you approve yourself is above.
    var seen = seenMap();
    var mineList = myRequests().filter(function (r) { var st = L().requestState(r, led, all); if (st.state === 'waiting') return !admin(); return seen[r.id] !== st.state; });
    if (mineList.length) {
      h += secHead('My requests') + '<div class="pb-card pb-mine">' + mineList.slice(0, 6).map(function (r) {
        var st = L().requestState(r, led, all), isNew = st.state !== 'waiting' && seen[r.id] !== st.state;
        return '<button type="button" class="pb-row" data-request="' + esc(r.id) + '" data-state="' + st.state + '" data-sign="' + (st.state === 'paid' ? 'zero' : st.state === 'declined' ? 'neg' : 'pos') + '"><span class="pb-who">' + esc(r.label) + ' · ' + fmt(r.cents) + '<br><span class="pb-sub">' + (isNew ? '<b>New · </b>' : '') + esc(st.text) + '</span></span><span class="pb-chev" aria-hidden="true">›</span></button>';
      }).join('') + '</div>';
    }
    return h;
  }
  /** PAY-OWED-SELF: who the band owes, leaving out whoever is looking (the bandleader doesn't pay himself). */
  function owedPeople(led) { var mine = me(); return led.people.filter(function (p) { return p.balance !== 0 && p.id !== mine; }); }
  /**
   * Pay → Who’s owed (owners and admins): a Pay sheet with the total and one row per person, amount and ›. A person
   * opens their sheet; closing it comes back here, redrawn (someone just settled drops off).
   */
  function owedSheet() {
    var led = L().ledger(entries(), roster());
    var owed = owedPeople(led);
    if (!owed.length) return null;
    var sum = owed.reduce(function (t, p) { return t + (p.balance > 0 ? p.balance : 0); }, 0);
    var body = '<div class="po-total"><span>' + owed.length + (owed.length === 1 ? ' bandmate' : ' bandmates') + ' · band owes</span><b data-owed-total>' + fmt(sum) + '</b></div>' +
      '<div class="po-list">' + owed.map(function (p) {
        return '<button type="button" class="po-row" data-person="' + esc(p.id) + '" data-sign="' + (p.balance > 0 ? 'pos' : 'neg') + '"><span class="po-who">' + esc(p.name) + (p.sub ? ' <span class="po-sub">sub</span>' : '') + '</span>' +
          '<span class="po-amt">' + (p.balance > 0 ? fmt(p.balance) : 'owes ' + fmt(-p.balance)) + '</span><span class="po-chev" aria-hidden="true">›</span></button>';
      }).join('') + '</div>';
    var ov = sheet('oot-pay-owed', 'Who’s owed', body);
    ov.querySelectorAll('.po-row').forEach(function (b) {
      b.onclick = function () { ov.remove(); personSheet(b.getAttribute('data-person'), owedSheet); };
    });
    return ov;
  }
  // ── The Pay tab: status on each payout, balances, the report button ───────────────────────────────────────────────
  var logInfo = { n: 0, last: '' };   // the Pay log's count and latest date, for its Pay ⋮ row
  /**
   * PAY-REWORK, a musician's card: "Band owes you $X" across its top (or ✓ all paid up); a tap opens their balance
   * sheet, as the Your balance pill did. Owners and admins don't have it: they pay, so the band doesn't owe them here.
   */
  function owe(led, canPay) {
    var sum = document.getElementById('pay-sum'); if (!sum) return;
    var el = document.getElementById('pay-owe'), p = canPay ? null : led.byId[me()];
    if (!p || !(p.items.length || p.payments.length)) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('button'); el.type = 'button'; el.id = 'pay-owe'; el.className = 'pay-owe pb-mybal'; sum.insertBefore(el, sum.firstChild); }
    var b = p.balance, open = p.items.filter(function (it) { return it.status === 'owed' || it.status === 'part'; });
    var why = open.length === 1 ? (open[0].label || 'Gig') + (open[0].date ? ', ' + shortDate(open[0].date) : '') + ' · not paid yet' : open.length ? open.length + ' not paid yet' : '';
    el.setAttribute('data-sign', b > 0 ? 'pos' : b < 0 ? 'neg' : 'zero');
    el.setAttribute('aria-haspopup', 'dialog');
    el.innerHTML = '<span class="pay-owe-w"><span class="fcl" style="display:block">' + (b < 0 ? 'You owe the band' : 'Band owes you') + '</span>' +
      (b ? '<span class="fca" style="display:block">' + fmt(Math.abs(b)) + '</span>' + (why && b > 0 ? '<span class="fcs" style="display:block">' + esc(why) + '</span>' : '') : '<span class="pay-owe-ok" style="display:block">✓ You’re all paid up</span>') +
      '</span><span class="pb-chev" aria-hidden="true">›</span>';
    el.onclick = function () { personSheet(me(), null); };
  }
  /** A tablet's first-time card: the same words, a step to a card, beside the page's heading (css/oot-tablet.css). */
  function firstSteps(lead) {
    var ic = { plus: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v9M7.5 12h9"/>', split: '<circle cx="12" cy="12" r="9"/><path d="M12 3v9M12 12l7.8 4.5M12 12l-7.8 4.5"/>', phone: '<rect x="6.5" y="3" width="11" height="18" rx="2"/><path d="M9.5 12l2 2 3.2-3.8"/>' };
    var step = function (n, t, i) { return '<li>' + (n ? '<i aria-hidden="true">' + n + '</i>' : '') + '<span>' + t + '</span><svg aria-hidden="true" viewBox="0 0 24 24">' + ic[i] + '</svg></li>'; };
    return '<h2>No pay yet.</h2><ol class="pay-steps">' + (lead
      ? step(1, 'After a gig, tap <b>+ New transaction</b>.', 'plus') + step(2, 'Then tap <b>Split gig pay</b>.', 'split') + step(3, 'Each bandmate sees their own share on their phone, and you see who’s still owed.', 'phone')
      : step(0, 'Your pay from each gig shows here once the bandleader splits it.', 'split') + step(0, 'Bought something for the band? Ask to be paid back.', 'plus')) + '</ol>';
  }
  /** A new band (nothing on Pay yet): the button sits in a dashed first-time card that says what Pay is for. */
  function firstTime(isNew) {
    var act = document.getElementById('pay-actions'), sum = document.getElementById('pay-sum'); if (!act) return;
    var btn = act.querySelector('button.ab');
    if (btn) { var lbl = admin() ? '+ New transaction' : '+ Ask to be paid back'; if (btn.textContent !== lbl) btn.textContent = lbl; if (admin()) btn.setAttribute('aria-haspopup', 'dialog'); }
    act.classList.toggle('pay-first', !!isNew); act.classList.toggle('oot-first', !!isNew);
    var t = act.querySelector('.pay-first-t');
    if (isNew && !t) { t = document.createElement('div'); t.className = 'pay-first-t'; act.insertBefore(t, act.firstChild); }
    if (isNew && window._ootTab && _ootTab()) t.innerHTML = firstSteps(admin());
    else if (isNew) t.innerHTML = admin() ? '<b>No pay yet.</b> After a gig, tap <b>+ New transaction</b>, then <b>Split gig pay</b>. Each bandmate sees their own share on their phone, and you see who’s still owed.'
      : '<b>No pay yet.</b> Your pay from each gig shows here once the bandleader splits it. Bought something for the band? Ask to be paid back.';
    else if (t) t.remove();
    if (sum) sum.hidden = !!isNew;
  }
  function afterRender(po, rost) {
    if (!on()) return;
    injectCss();
    ensureFeed();
    scheduleSync();
    var all = entries(), led = L().ledger(all, rost), mine = me(), canPay = admin();
    // Each payout logged with who played: your part (or that you didn't play) and whether it's paid.
    po.entries.forEach(function (row) {
      if (row.basis !== 'lineup') return;
      var el = document.querySelector('#pl .pay-log-row[data-pay-id="' + cssEsc(String(row.entry.id)) + '"]'); if (!el) return;
      var st = led.pays[String(row.entry.id)] || { people: [], unpaid: 0, status: 'none' };
      var minePart = M().lineupCents(row.entry).rows.find(function (r) { return r.id === mine; });
      var you = el.querySelector('[data-pay-net] + div');
      if (you && !minePart) you.textContent = 'You didn’t play';
      var sub = el.querySelector('div[style*="flex:1"] > div:nth-child(2)'); if (!sub) return;
      var x = st.people.find(function (q) { return q.id === mine; });
      var tag = '';
      var toPay = st.people.filter(function (q) { return q.id !== mine && (q.status === 'owed' || q.status === 'part'); }).length;   // PAY-OWED-SELF
      var othersPaid = st.people.some(function (q) { return q.id !== mine && q.status === 'paid'; });   // A1: your own share isn't "to pay"
      if (canPay) tag = toPay ? '<span class="pl-status pl-owed"><span class="pl-dot"></span>' + toPay + ' to pay</span>' : (st.status === 'paid' || othersPaid ? '<span class="pl-status pl-paid"><span class="pl-dot"></span>All paid</span>' : '');
      else if (x && x.status !== 'none') tag = x.status === 'paid' ? '<span class="pl-status pl-paid"><span class="pl-dot"></span>You’re paid</span>' : '<span class="pl-status pl-owed"><span class="pl-dot"></span>Owed ' + fmt(x.due - x.paid) + '</span>';
      if (tag) sub.innerHTML = esc(dateLabel(row.entry.date)) + ' · ' + tag;
    });
    // PAY-REWORK (Dec 26): under the summary card, only what needs someone: the "bandmates to pay" notice (leaders),
    // Needs your OK, My requests. The Pay log and who sees the money are in Pay ⋮.
    var host = document.getElementById('pay-balances');
    if (!host) { host = document.createElement('div'); host.id = 'pay-balances'; var anchor = document.getElementById('pay-sum') || document.getElementById('pay-actions'); if (anchor) anchor.parentNode.insertBefore(host, anchor.nextSibling); }
    var tracked = led.people.some(function (p) { return p.items.length || p.payments.length; });
    var h = '';
    if (canPay) {
      // Who's owed is not opened up on the page (the bandleader, Dec 26): one slim notice, only when someone is owed;
      // a tap opens the Who's owed sheet, where he pays or marks paid.
      var owed = owedPeople(led), toPay = owed.filter(function (p) { return p.balance > 0; });
      var owedSum = toPay.reduce(function (t, p) { return t + p.balance; }, 0);
      if (owed.length) {
        var n = toPay.length || owed.length, word = n === 1 ? ' bandmate' : ' bandmates';
        var what = toPay.length ? n + word + ' to pay' : n + word + (n === 1 ? ' owes' : ' owe') + ' the band';
        var amt = toPay.length ? owedSum : owed.reduce(function (t, p) { return t - p.balance; }, 0);
        h = '<div class="pb-card pb-owed pb-notice"><button type="button" class="pb-row pb-toggle" aria-haspopup="dialog" data-sign="pos"><span class="pb-ico" aria-hidden="true">💵</span><span class="pb-who">' + what + '</span><span class="pb-amt pb-sum">' + fmt(amt) + '</span><span class="pb-chev" aria-hidden="true">›</span></button></div>';
      } else if (tracked) h = '<div class="pb-settled" role="status"><span aria-hidden="true">✓</span> Everyone’s paid</div>';
    }
    host.innerHTML = h + requestsHtml();
    var gigs = po.entries.filter(function (r) { return r && r.entry; });
    logInfo = { n: gigs.length, last: gigs.reduce(function (a, r) { var d = String(r.entry.date || ''); return d > a ? d : a; }, '') };
    owe(led, canPay);
    firstTime(!all.length);
    visLine();
    editHook('ensure');
    if (_ootTab()) OOT_TABLET_PANES.payFill();
    var tg = host.querySelector('.pb-toggle');
    if (tg) tg.onclick = function () { owedSheet(); };
    host.querySelectorAll('.pb-row[data-request]').forEach(function (b) { b.onclick = function () { requestSheet(b.getAttribute('data-request')); }; });
    var stale = document.getElementById('pay-more'); if (stale && !stale.closest('#oot-pay-kind')) stale.remove();
    var oldNudge = document.getElementById('pay-nudge'); if (oldNudge) oldNudge.remove();
    ensureHandles();
    // Musicians' own requests have been looked at once the Pay tab has shown them for a moment. PAY-FIX (Dec 10):
    // only the outcomes on screen now, and only if Pay is still on screen when the moment is up. (It used to check
    // the tab when the timer was set, so an outcome that arrived while the musician was on Home could be marked
    // seen and drop out of Needs my attention before they saw it.)
    var payOn = function () { var sc = document.getElementById('sc-pay'); return !!(sc && sc.classList.contains('on')) && document.visibilityState !== 'hidden'; };
    if (payOn()) {
      var shown = requests().filter(function (r) { return String(r.to) === me() && r.status && r.status !== 'waiting'; })
        .map(function (r) { return { r: r, st: L().requestState(r, led, all) }; });
      if (shown.length) setTimeout(function () {
        if (!payOn()) return;
        shown.forEach(function (x) { markSeen(x.r, x.st); });
        try { _ootRenderNoticeBadges(); } catch (e) {}
      }, 1500);
    }
  }
  /** "Dec 10" (the year too when it isn't this year). */
  function shortDate(k) {
    var d = new Date(String(k) + 'T00:00:00'); if (isNaN(d.getTime())) return String(k || '');
    var o = { month: 'short', day: 'numeric' }; if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric';
    return d.toLocaleDateString('en-US', o);
  }
  /**
   * Pay log (Dec 11, Rich): a standard sheet holding the payout list (#pl moves in while it is open, as Split gig pay's
   * form does, so the rows keep their taps and live updates), back to its hidden place on Pay when it closes.
   */
  var plEl = null;   // the list, held while it is in the sheet (the sheet leaves the page before its onClose runs)
  function openLogSheet() {
    if (_ootTab()) { OOT_TABLET_PANES.payLog(); return null; }   // a tablet has the log on the page
    var pl = document.getElementById('pl') || plEl; if (!pl) return null;
    plEl = pl;
    var ov = sheet('oot-pay-log', 'Pay log', '', { onClose: restoreLog });
    ov.querySelector('.oot-sheet-card').appendChild(pl);
    return ov;
  }
  function restoreLog() {
    var pl = plEl || document.getElementById('pl'), body = document.getElementById('pay-body'); if (!pl || !body) return;
    var anchor = document.getElementById('pay-balances');
    if (pl.parentNode !== body) body.insertBefore(pl, anchor ? anchor.nextSibling : null);
  }
  function cssEsc(s) { return window.CSS && CSS.escape ? CSS.escape(s) : s.replace(/"/g, '\\"'); }

  /**
   * + Log gig pay → Add: write the payout and, in the same batch, mark the paid-back requests it carries as added to it
   * (owners and admins only; their requests become "+ $X paid back" on that person's line). Returns true when handled.
   */
  function save(p) {
    if (!on() || !p || !p.v) return false;
    if (!admin()) { savePlain(p); return true; }
    var reqIds = (p.costs || []).filter(function (k) { return k.requestId; }).map(function (k) { return k.requestId; });
    var upd = requests().filter(function (r) { return reqIds.indexOf(String(r.id)) >= 0; }).map(function (r) { return Object.assign({}, r, { status: 'added', inPay: String(p.id), addedAt: Date.now() }); });
    if (_ootTab()) OOT_TABLET_PANES.payPick(p.id);
    writeAll([p].concat(upd), function () { toast(p.venue + ' logged. Tap it to mark people paid.', { tone: 'success' }); });
    return true;
  }


  // ── PAY-PRIVATE (Rich, Dec 24: "Members should only see their own pay") ──────────────────────────────────────────
  // A payout holds the gross, the expenses and everyone's part, so only owners and admins read the pay log. Their
  // phones keep each person's part (bands/{b}/payShares/{payId}_{personId}, js/oot-pay-ledger.js shareDocs) in step
  // with it. A musician's phone reads only their own: the pay entries made out to them (payments, reimbursements,
  // paid-back requests) and their parts, which `pay` holds as entries of kind 'share'. Balances, Mark paid's
  // statuses, requests, notices and the report work out from those exactly as before, for that one person.
  // If the live database rules don't know payShares yet, a musician's phone reads the pay log as it used to.
  var feed = { mode: '', col: null, changed: null, gen: 0, unsubs: [], own: [], parts: [], have: {}, payReady: false, partsReady: false, fellBack: false, syncT: 0, id: "", retries: 0 };
  function privateView() { return on() && !admin() && feed.mode !== 'all'; }
  // PAY-OPEN-SETTING (request 433): in a band whose money is open (js/oot-pay-open.js), a musician (never a guest)
  // reads the whole pay log as before PAY-PRIVATE; leaders' controls stay the leaders'.
  function openToMe() { try { return on() && !admin() && !!(window.OOT_PAY_OPEN && OOT_PAY_OPEN.openToMe()); } catch (e) { return false; } }
  function wantMode() { return admin() || openToMe() ? 'all' : 'mine'; }
  function sharesCol() { return db.collection('bands/' + bandId() + '/payShares'); }
  function myParts() { var mine = who(); return entries().filter(function (e) { return e && e.kind === 'share' && String(e.to) === mine; }); }
  /** Who I am in this band, from the band session (ME can still be another band's id, or unset, while a band opens). */
  function who() { return feedId() || me(); }
  function feedId() { try { var s = _ootSetlistStore().session(); if (s && s.memberId) return String(s.memberId); } catch (e) {} return ''; }
  function warnFeed(err) { try { console.warn('[pay] ' + (err && err.code || err)); } catch (e) {} }
  function stopFeed() { feed.unsubs.forEach(function (u) { try { u(); } catch (e) {} }); feed.unsubs = []; clearTimeout(feed.syncT); }
  function docs(snap) { var l = []; snap.forEach(function (d) { l.push(Object.assign({ id: d.id }, d.data())); }); return l; }
  function publish() {
    if (feed.mode === 'mine') {
      var list = feed.own.concat(feed.parts.map(L().shareEntry));
      list.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')) || String(a.id).localeCompare(String(b.id)); });
      window.pay = list;
    }
    if (typeof feed.changed === 'function') feed.changed();
    // A musician's payout sheet open while their part changes (a leader edited it): it redraws with the new figures.
    if (feed.mode === 'mine') {
      var ov = document.getElementById('oot-pay-split');
      if (ov && !document.getElementById('oot-pay-problem') && !document.getElementById('oot-pay-new') && !document.getElementById('oot-pay-mark') && !(_ootTab() && OOT_TABLET_PANES.payAway())) {
        var id = ov.getAttribute('data-pay-id'), g = myParts().find(function (x) { return String(x.id) === String(id); });
        if (g && ov.getAttribute('data-part') !== partKey(g)) partSheet(id);
      }
    }
  }
  function partKey(g) {
    // The part and my payments against it (Mark paid redraws the sheet too).
    var paid = feed.own.filter(function (e) { return e && String(e.forPay || '') === String(g.id); }).map(function (e) { return [e.id, e.cents, e.method, e.editedAt || 0]; });
    try { return JSON.stringify([g.pay, g.shares, g.note, g.reimb, (g.edits || []).length, paid]); } catch (e) { return ''; }
  }
  /** listenPay (js/oot-app.js) in a private band: col is bands/{b}/pay; changed() redraws Pay. Returns the unsubscribe. */
  function listen(col, changed) {
    stopFeed();
    var gen = ++feed.gen;
    feed.col = col; feed.changed = changed; feed.mode = ''; feed.fellBack = false; feed.retries = 0;
    (function start(tries) {
      if (gen !== feed.gen) return;
      var role = null; try { role = _ootMyBandRole(); } catch (e) {}
      // PAY-OPEN-SETTING: a musician also waits for the band's setting, so an open band's log doesn't flash "mine" first.
      var known = role === 'owner' || role === 'admin' || role === 'guest' || !!(window.OOT_PAY_OPEN && OOT_PAY_OPEN.loaded());
      if ((!role || !feedId() || !known) && tries < 80) { setTimeout(function () { start(tries + 1); }, 250); return; }
      attach(role === 'owner' || role === 'admin' || (role === 'member' && openToMe()) ? 'all' : 'mine');
    })(0);
    return function () { feed.gen++; stopFeed(); feed.mode = ''; feed.col = null; };
  }
  function attach(mode) {
    // PAY-OPEN-SETTING: the view changes under an open payout sheet (the band's setting flipped): close it, as its
    // figures belong to the other view.
    if (feed.mode && feed.mode !== mode) { var open = document.getElementById('oot-pay-split'); if (open) open.remove(); }
    stopFeed();
    feed.mode = mode; feed.own = []; feed.parts = []; feed.have = {}; feed.payReady = false; feed.partsReady = false; feed.id = feedId();
    var gen = feed.gen;
    var live = function (fn) { return function (x) { if (gen === feed.gen && feed.mode === mode) fn(x); }; };
    try {
      if (mode === 'all') {
        // A musician here only because their own pay was refused (older rules let them read the whole log). If this is
        // refused too, the newer rules are in place: back to their own pay, a few times at most.
        var allDenied = live(function (err) {
          warnFeed(err);
          if (!admin() && feed.fellBack && err && err.code === 'permission-denied' && (feed.retries = (feed.retries || 0) + 1) <= 3) {
            feed.fellBack = false; setTimeout(live(function () { attach('mine'); }), 500 * feed.retries);
          } else if (!admin() && !feed.fellBack && err && err.code === 'permission-denied') {
            // PAY-OPEN-SETTING: the band made its money private again (the rules said so first): back to my own pay.
            setTimeout(live(function () { attach('mine'); }), 300);
          }
        });
        feed.unsubs.push(feed.col.orderBy('date', 'desc').onSnapshot(live(function (snap) { window.pay = docs(snap); feed.payReady = true; publish(); scheduleSync(); }), allDenied));
        if (admin()) feed.unsubs.push(sharesCol().onSnapshot(live(function (snap) { var h = {}; snap.forEach(function (d) { h[d.id] = d.data(); }); feed.have = h; feed.partsReady = true; scheduleSync(); }), warnFeed));
      } else {
        var mine = feed.id || me();
        var fallBack = live(function (err) {
          if (!err || err.code !== 'permission-denied' || feed.fellBack) { warnFeed(err); return; }
          feed.fellBack = true; attach('all');
        });
        feed.unsubs.push(feed.col.where('to', '==', mine).onSnapshot(live(function (snap) { feed.own = docs(snap); feed.payReady = true; publish(); }), fallBack));
        feed.unsubs.push(sharesCol().where('to', '==', mine).onSnapshot(live(function (snap) { feed.parts = docs(snap).map(function (d) { delete d.id; return d; }); feed.partsReady = true; publish(); }), fallBack));
      }
    } catch (e) { warnFeed(e); }
  }
  /** My role changed while the app was open (made an admin, or no longer one): read what the new role reads. */
  function ensureFeed() {
    if (!feed.col || !feed.mode || !on()) return;
    var want = wantMode();
    if (want !== feed.mode && !(want === 'mine' && feed.fellBack)) attach(want);
    else if (feed.mode === 'mine' && feedId() && feedId() !== feed.id) attach('mine');   // the band session says who I am now
  }
  function scheduleSync() {
    if (feed.mode !== 'all' || !admin()) return;
    clearTimeout(feed.syncT);
    feed.syncT = setTimeout(syncShares, 700);
  }
  /** Owners and admins: write the parts that differ from the pay log, remove the ones it no longer has. */
  function syncShares() {
    if (feed.mode !== 'all' || !admin() || !feed.payReady || !feed.partsReady || !bandId()) return;
    var rost = roster(); if (!rost.length) return;
    var want = L().shareDocs(entries(), rost), have = feed.have, ops = [];
    Object.keys(want).forEach(function (k) { if (!L().sameShare(want[k], have[k])) ops.push([k, want[k]]); });
    Object.keys(have).forEach(function (k) { if (!want[k]) ops.push([k, null]); });
    for (var i = 0; i < ops.length; i += 400) {
      var b = db.batch();
      ops.slice(i, i + 400).forEach(function (op) { if (op[1]) b.set(sharesCol().doc(op[0]), op[1]); else b.delete(sharesCol().doc(op[0])); });
      b.commit().catch(warnFeed);   // quiet: the next change tries again
    }
  }
  /** The parts of one payout as the pay log will be after a change (next: the log's entries with the change made):
   *  [[shareId, doc]] to write and [[shareId, null]] to remove. Owners and admins only; [] when there is nothing to do.
   *  Edit and Remove write these in the same transaction as the payout, so a musician's own line changes with it. */
  function partOps(next, payId) {
    if (!on() || !admin() || !bandId()) return [];
    var rost = roster(); if (!rost.length) return [];
    var pre = String(payId) + '_', want = L().shareDocs(next, rost), have = feed.mode === 'all' ? feed.have : {}, ops = [];
    Object.keys(want).forEach(function (k) { if (k.indexOf(pre) === 0 && !L().sameShare(want[k], have[k])) ops.push([k, want[k]]); });
    Object.keys(have).forEach(function (k) { if (k.indexOf(pre) === 0 && !want[k]) ops.push([k, null]); });
    return ops;
  }
  /** Adds partOps to a transaction or batch (t.set / t.delete). */
  function writeParts(t, ops) { (ops || []).forEach(function (op) { if (op[1]) t.set(sharesCol().doc(op[0]), op[1]); else t.delete(sharesCol().doc(op[0])); }); }
  /** A musician's payout: it and each player's part in one batch, so each bandmate sees their part at once. */
  function savePlain(p) {
    var parts = L().shareDocs([p], roster());
    var write = function (withParts) {
      var b = db.batch();
      b.set(col().doc(String(p.id)), p);
      if (withParts) Object.keys(parts).forEach(function (k) { b.set(sharesCol().doc(k), parts[k]); });
      return b.commit();
    };
    var w = write(true).catch(function (err) { if (err && err.code === 'permission-denied') return write(false); throw err; });
    _ootAfterWrite(_ootBandWrite(function () { return w; }, 'pay log'), function () { toast(p.venue + ' logged. Your part is on Pay; the bandleader sees the whole payout.', { tone: 'success' }); });
  }

  // ── A musician's Pay tab: only their own pay ───────────────────────────────────────────────────────────────────
  function card(id, label, value, sub, subId) {
    var el = document.getElementById(id); if (!el) return;
    var c = el.parentNode, l = c.querySelector('.fcl'), s = subId ? document.getElementById(subId) : c.querySelector('.fcs');
    if (l && label != null) l.textContent = label;
    el.textContent = value;
    if (s && sub != null) s.textContent = sub;
  }
  /** A musician's private Pay shows one cell (their own pay); owners and admins see the band's too. */
  function oneCard(on) { var c = document.getElementById('pay-sum'); if (c) c.classList.toggle('pay-sum-one', !!on); }
  /** rPay for owners and admins (or a musician made an admin mid-session): both cells, their usual titles. */
  function leaderCards() {
    oneCard(false);
    var bt = document.getElementById('bt'), mc = document.getElementById('mc2');
    if (bt) { var l = bt.parentNode.querySelector('.fcl'); if (l) l.textContent = 'Band this year'; }
    if (mc) { var l2 = mc.parentNode.querySelector('.fcl'); if (l2) l2.textContent = 'Your pay this year'; }
    heroCount('');
  }
  /**
   * PAY-OPEN-SETTING: a musician's 🔒 line at the foot of Pay, who sees their pay. Owners and admins have it in
   * Pay ⋮ → Who sees the band’s money (PAY-REWORK: no line on their page).
   */
  function visLine() {
    var el = document.getElementById('pay-vis');
    if (!window.OOT_PAY_OPEN || admin()) { if (el) el.remove(); return; }
    var after = document.getElementById('pay-balances') || document.getElementById('pay-sum'); if (!after) return;
    if (!el) { el = document.createElement('div'); el.id = 'pay-vis'; el.className = 'pay-vis pay-vis-mine'; el.setAttribute('role', 'note'); }
    if (el.previousElementSibling !== after) after.parentNode.insertBefore(el, after.nextSibling);
    var html = '<span aria-hidden="true">🔒</span><span>' + OOT_PAY_OPEN.payLineHtml() + '</span>';
    if (el.getAttribute('data-html') !== html) { el.setAttribute('data-html', html); el.innerHTML = html; }
  }
  /** The line under the Pay title: the band's totals for owners and admins, your own pay for everyone else. */
  function heroCount(t) { var h = document.querySelector('#pay-hero .oot-hero-count'); if (h && h.textContent !== t) h.textContent = t; }
  function role() { try { return _ootMyBandRole() || ''; } catch (e) { return ''; } }
  /** SUB-OWN-PAY (Dec 24): a sub (a guest) who has played a paid gig has a Pay tab with their own pay on it. */
  function hasOwnPay() { return on() && feed.mode === 'mine' && myParts().some(function (g) { return typeof g.pay === 'number'; }); }
  function partStatus(g, led) {
    var mine = who(), st = (led.pays[String(g.id)] || { people: [] }).people.find(function (x) { return x.id === mine; });
    return st || { status: 'none', due: 0, paid: 0 };
  }
  function backLabel(r, g) {
    var t = String(r.label || ''), tail = ' \u00b7 ' + (g.venue || 'Gig');
    return t.slice(-tail.length) === tail ? t.slice(0, -tail.length) : t;
  }
  /** rPay for a musician: what the band still owes them and their cut on top; the log lists only their own parts. */
  function renderMine() {
    injectCss();
    var all = entries(), rost = roster(), mine = who(), led = L().ledger(all, rost), parts = myParts();
    var yr = String(new Date().getFullYear()), total = 0, year = 0;
    L().movements(all, rost).forEach(function (x) { if (x.personId !== mine || x.type !== 'pay') return; total += x.cents; if (String(x.date || '').slice(0, 4) === yr) year += x.cents; });
    heroCount('');
    // PAY-MUSICIAN-SAME-NUMBER (audit Dec 25): "This year" beside "Your cut · all gigs" showed one figure twice until pay
    // spanned two years. A musician has one figure, so one card: Your cut, with this year's part under it once the two
    // differ. (What the band still owes them is already the Your balance pill just below; a second card for it, or for
    // the last payout, would repeat a figure on the same screen.)
    // PAY-REWORK (Dec 26): Your pay this year, how many gigs, and the all-time figure once it differs.
    oneCard(true);
    var gigsY = parts.filter(function (g) { return typeof g.pay === 'number' && String(g.date || '').slice(0, 4) === yr; }).length;
    card('mc2', 'Your pay this year', fmt(year), (gigsY ? gigsY + ' payout' + (gigsY === 1 ? '' : 's') : 'Nothing yet this year') + (total !== year ? ' · ' + fmt(total) + ' all time' : ''), 'cs');
    var pl = document.getElementById('pl');
    if (pl) {
      pl.innerHTML = parts.length ? parts.map(function (g) {
        var st = partStatus(g, led), played = typeof g.pay === 'number';
        var tag = st.status === 'paid' ? '<span class="pl-status pl-paid"><span class="pl-dot"></span>You’re paid</span>'
          : (st.status === 'owed' || st.status === 'part') ? '<span class="pl-status pl-owed"><span class="pl-dot"></span>Owed ' + fmt(st.due - st.paid) + '</span>' : '';
        return '<div class="pay-log-row" data-pay-id="' + esc(String(g.id)) + '" data-basis="share" role="button" tabindex="0" style="background:#101e34;border-radius:8px;padding:9px 11px;margin-bottom:6px;display:flex;align-items:center;gap:10px;">' +
          '<div class="pay-log-icon" style="width:30px;height:30px;border-radius:7px;background:rgba(245,197,24,.1);color:#f5c518;display:flex;align-items:center;justify-content:center;font-size:14px;flex-shrink:0;">$</div>' +
          '<div style="flex:1;min-width:0;"><div style="font-size:13px;font-weight:600;color:#fff;">' + esc(g.venue || 'Gig') + '</div><div style="font-size:11px;color:#aaa;margin-top:2px;">' + esc(dateLabel(g.date)) + (tag ? ' · ' + tag : '') + '</div></div>' +
          '<div style="text-align:right;flex-shrink:0;"><div style="font-family:Russo One,sans-serif;font-size:15px;color:#f5c518;" data-pay-net>' + (played ? fmt(g.pay) : '—') + '</div><div style="font-size:10px;color:#4a9eff;">' + (played ? 'Your pay' : (g.reimb && g.reimb.length ? 'Paid back only' : 'Not in the lineup now')) + '</div></div>' +
          '</div>';
      }).join('') : '<div class="pay-empty" style="color:#dbe6f7;padding:10px 8px;">No activity to report yet.</div>';
      Array.prototype.forEach.call(pl.querySelectorAll('.pay-log-row[data-pay-id]'), function (el) { el.onclick = function () { partSheet(el.getAttribute('data-pay-id')); }; });
    }
    afterRender({ entries: parts.map(function (g) { return { entry: g, basis: 'share' }; }) }, rost);
  }
  /** A musician taps one of their payouts: their pay on it, why, paid back, Paid · Venmo or Owed. Nobody else's. */
  function partSheet(id) {
    var g = myParts().find(function (x) { return String(x.id) === String(id); }); if (!g) return;
    var all = entries(), led = L().ledger(all, roster()), mine = who(), st = partStatus(g, led);
    var stx = Object.assign({}, st, { method: st.status === 'paid' ? methodFor(g.id, mine) : '' });
    var played = typeof g.pay === 'number', back = (g.reimb || []).filter(function (r) { return r && r.cents; });
    var backSum = back.reduce(function (a, r) { return a + r.cents; }, 0);
    var name = (roster().find(function (m) { return String(m.id) === mine; }) || {}).name || g.toName || 'You';
    var row = '<div class="ps-row" data-member="' + esc(mine) + '"><div><div class="ps-who">' + esc(name) + ' (you)' + (g.sub ? ' (sub)' : '') + '</div><div class="ps-how">' + (played ? esc(g.shares || '') + (g.note ? '</div><div class="ps-how ps-why">Why: ' + esc(g.note) : '') : 'Not in the lineup now') + '</div>' +
      (backSum ? '<div class="ps-back">+ ' + fmt(backSum) + ' paid back (' + esc(back.map(function (r) { return backLabel(r, g); }).join(', ')) + ')</div>' : '') + '</div>' +
      '<div class="ps-right"><b>' + fmt(played ? g.pay : 0) + '</b>' + (editHook('rowStatus', g, mine, st) || statusHtml(stx)) + '</div></div>';
    var body = '<div class="onb-muted" style="margin:4px 0 8px">' + esc(dateLabel(g.date || '')) + '</div>' +
      (editHook('bannerHtml', g) || '') +
      '<div class="ps-basis" data-basis="share">Your own pay on this gig. Only the band’s owners and admins see the whole payout.</div>' +
      '<div class="ps-rows">' + row + '</div>' +
      '<div class="ps-links"><button type="button" class="ps-quiet ps-link ps-share">Share as text</button></div>' +
      (editHook('reportHtml', g) || '');
    var ov = sheet('oot-pay-split', g.venue || 'Payout', body);
    ov.setAttribute('data-pay-id', String(g.id)); ov.setAttribute('data-part', partKey(g));
    editHook('wireBreakdown', ov, g);
    ov.querySelector('.ps-share').onclick = function () {
      var t = (g.venue || 'Gig') + ' · ' + dateLabel(g.date) + '\n' +
        (played ? 'Your pay: ' + fmt(g.pay) + ' (' + (g.shares || '') + (g.note ? ', ' + g.note : '') + ')\n' : '') +
        (backSum ? '+ ' + fmt(backSum) + ' paid back (' + back.map(function (r) { return backLabel(r, g); }).join(', ') + ')\n' : '') +
        (stx.status === 'paid' ? 'Paid' + (stx.method ? ' · ' + L().methodLabel(stx.method) : '') + '\n' : (stx.status === 'owed' || stx.status === 'part') ? fmt(stx.due - stx.paid) + ' still owed\n' : '');
      shareText((g.venue || 'Payout') + '.txt', t);
    };
  }
  /** Pay ⋮ → Share Pay log, for a musician: their own pay only (as text or a .csv). */
  function myLogText(opts) {
    var chat = !!(opts && opts.chat), all = entries(), rost = roster(), led = L().ledger(all, rost), mine = who(), parts = myParts();
    var t = chat ? 'My pay · ' + parts.length + (parts.length === 1 ? ' gig' : ' gigs') + '\n\n' : (function () { try { return _ootExportBandLabel(); } catch (e) { return 'Band'; } })() + ' — my pay log\n\n';
    if (!parts.length) return t + 'No pay entries found.' + (chat ? '' : '\n');
    var total = 0;
    parts.forEach(function (g) {
      var st = partStatus(g, led), back = (g.reimb || []).reduce(function (a, r) { return a + (r.cents || 0); }, 0);
      t += (g.venue || 'Gig') + (g.date ? ' (' + g.date + ')' : '') + '\n';
      if (typeof g.pay === 'number') { t += '  Your pay: ' + fmt(g.pay) + (g.shares ? ' (' + g.shares + (g.note ? ', ' + g.note : '') + ')' : '') + '\n'; total += g.pay; }
      if (back) t += '  Paid back: ' + fmt(back) + '\n';
      if (st.status === 'paid') t += '  Paid' + (methodFor(g.id, mine) ? ' · ' + L().methodLabel(methodFor(g.id, mine)) : '') + '\n';
      else if (st.status === 'owed' || st.status === 'part') t += '  Still owed: ' + fmt(st.due - st.paid) + '\n';
      t += '\n';
    });
    t += 'Your total: ' + fmt(total) + '\n';
    if (led.byId[mine]) t += 'Now: ' + L().balanceText(led.byId[mine], true) + '\n';
    return chat ? t.replace(/\n+$/, '') : t;
  }
  function myLogCsv() {
    var all = entries(), led = L().ledger(all, roster()), mine = who();
    var c = function (v) { var x = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(x)) x = "'" + x; return /[",\r\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    var rows = [['Date', 'Venue', 'Your pay', 'Shares', 'Paid back', 'Status']];
    myParts().forEach(function (g) {
      var st = partStatus(g, led), back = (g.reimb || []).reduce(function (a, r) { return a + (r.cents || 0); }, 0);
      rows.push([c(g.date || ''), c(g.venue || ''), typeof g.pay === 'number' ? M().plain(g.pay) : '', c(g.shares || ''), back ? M().plain(back) : '',
        st.status === 'paid' ? 'Paid' + (methodFor(g.id, mine) ? ' (' + L().methodLabel(methodFor(g.id, mine)) + ')' : '') : (st.status === 'owed' || st.status === 'part') ? 'Owed ' + M().plain(st.due - st.paid) : '']);
    });
    return '\uFEFF' + rows.map(function (r) { return r.join(','); }).join('\r\n') + '\r\n';
  }

  window.OOT_PAY_UI = { hasHandles: hasHandles, owes: owes, formOpened: formOpened, gigPicked: gigPicked, decorate: decorate, save: save, breakdown: breakdown, afterRender: afterRender, personSheet: personSheet, reportSheet: reportSheet, adjustSheet: adjustSheet, markPaid: markPaid,
    newOnPay: newOnPay, markTabSeen: markTabSeen,
    askSheet: askSheet, requestSheet: requestSheet, handlesSheet: handlesSheet, attention: attention, attentionHtml: attentionHtml, wireAttention: wireAttention, openRequest: openRequest, onPay: onPay, menuItems: menuItems, toggleNew: toggleNew, owedSheet: owedSheet, openFormSheet: openFormSheet, closeFormSheet: closeFormSheet,
    openLogSheet: openLogSheet, restoreLog: restoreLog, reopenBreakdown: reopenBreakdown, openIncome: openIncome,
    // PAY-PRIVATE (Dec 24): who reads what; a musician's own Pay tab, payout sheet and Share Pay log.
    listen: listen, ensureFeed: ensureFeed, visLine: visLine, openToMe: openToMe, hasOwnPay: hasOwnPay, partOps: partOps, writeParts: writeParts, privateView: privateView, renderMine: renderMine, leaderCards: leaderCards, partSheet: partSheet, myLogText: myLogText, myLogCsv: myLogCsv, syncShares: syncShares,
    // For js/oot-pay-edit.js (Edit payout reuses this form, its sums and its sheets).
    _k: { getForm: function () { return form; }, setForm: function (f) { form = f; }, compute: compute, drawForm: drawForm, decorate: decorate, sheet: sheet, esc: esc, fmt: fmt, col: col, entries: entries, roster: roster,
      admin: admin, me: me, on: on, today: today, dateLabel: dateLabel, shortDate: shortDate, newId: newId, blackoutOn: blackoutOn, bandId: bandId, injectCss: injectCss, labelFields: labelFields, personSheet: personSheet, methodFor: methodFor } };
})();
