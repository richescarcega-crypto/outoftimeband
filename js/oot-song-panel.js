/**
 * The song lookup's details panel, and Song details → ♪ Find lyrics and → 🔎 Find missing details (moved out of
 * index.html; the lookup itself is js/oot-song-lookup.js).
 *
 * Rich, Dec 8 (live app, Galaxy):
 *   - LYR-GENIUS-BTN: Find lyrics asked MusicBrainz only, while Find missing details also found the Genius page. Both now
 *     run the same lookup (_ootLkSuggest → OOT_SONG_LOOKUP.suggest, lyricsOnly for Find lyrics).
 *   - LOOK-ONESAVE: "Fill 1 ticked detail" only copied the finds into the form and he had to notice Save at the top.
 *     In Song details the yellow button now reads "Save N ticked details" and saves them at once (only those fields,
 *     merged onto the saved song; a blank a bandmate filled meanwhile is left alone), then says what was saved. Find
 *     lyrics: "Save this lyrics link" / "Use and save". Add Song (nothing to save yet) still fills the form, and says so.
 *   - LOOK-ONEPANEL: the lyrics panel and the details panel never show together: opening one closes the other.
 *   - LOOK-WORDS: "FOUND ONLINE · tick what to add", a short "from …" line per row, the sources linked.
 *   - FOUND-REPORT: "way too hard to read". The report is a card per field (Length, BPM, Lyrics first, then Title and
 *     Artist), every searched field shown found or not: the field and value big and bold, a status chip with icon and
 *     word (+ Found, ✓ Added/Saved, = Already set, ≠ Different, ? Pick one, – Not found), the source small beneath, the
 *     video's runtime inside the Length card. The button says what it does ("Save 2 details to the song"; nothing
 *     ticked: a quiet "Nothing to add"). The same report in Add Song, Suggest a Song and Find missing details.
 * Uses the app's globals: _ootE, toast, db, library, songDetails, editingSongId, _ootBandScopedCollection, _ootSiField,
 * _ootSiLkCtx, _ootSiMeta, _ootLkSuggest, _ootLkKeys, _ootBulkCur, OOT_SONG_PAGE, _openExternalUrl, …
 */
var _ootSiOne = null;
var _OOT_LK_CREDIT = { MusicBrainz: 'https://musicbrainz.org', YouTube: 'https://www.youtube.com', Deezer: 'https://www.deezer.com', GetSongBPM: 'https://getsongbpm.com', Genius: 'https://genius.com', Wikidata: 'https://www.wikidata.org' };
var _OOT_LK_SAY = { title: 'title', artist: 'artist', dur: 'length', bpm: 'BPM', lyrics: 'lyrics page', yt: 'recording' };
(function(){
  if(typeof document === 'undefined' || document.getElementById('oot-lk-style')) return;
  var st = document.createElement('style'); st.id = 'oot-lk-style';
  st.textContent = '.lk-saved{color:#06d6a0;font-weight:700;padding:6px 0 4px}.lk-saved small{display:block;font-weight:400;color:#c9d6ea;font-size:11.5px;margin-top:2px}.lk-saved[data-ok="false"]{color:#ffb4a8}' +
    '.lk-lyr-opt{display:flex;align-items:center;gap:8px;justify-content:space-between;padding:4px 0}.lk-lyr-site{word-break:break-all}.lyr-save{width:100%;margin-top:8px}' +
    'body.light .lk-saved{color:#0a7a5c}body.light .lk-saved small{color:#41557a}body.light .lk-saved[data-ok="false"]{color:#a3271b}' +
    // FOUND-REPORT: one card per field; name and value big and bold; a status chip with icon and word; the source small.
    '.lk-panel.fr{padding:10px;background:#0b1830;border-color:rgba(138,168,214,.4);font-size:13px}' +
    '.fr .fr-head{font-family:inherit;margin:0 2px 8px;display:flex;flex-direction:column;gap:1px;letter-spacing:0}' +
    '.fr .fr-h{font-size:16px;font-weight:800;color:#fff}' +
    '.fr .fr-h.fr-ok{color:#3ddc84;animation:frFlash 1.1s ease-out 1}.fr .fr-h.fr-miss{color:#ff6b6b}' +
    '@keyframes frFlash{0%{text-shadow:0 0 0 rgba(61,220,132,0);transform:scale(1)}25%{text-shadow:0 0 14px rgba(61,220,132,.9);transform:scale(1.06)}100%{text-shadow:0 0 0 rgba(61,220,132,0);transform:scale(1)}}' +
    '@media (prefers-reduced-motion:reduce){.fr .fr-h.fr-ok{animation:none}}' +
    'body.light .fr .fr-h.fr-ok{color:#0b6b33}body.light .fr .fr-h.fr-miss{color:#c62828}' +
    '.sg-msg.af-miss{color:#ff6b6b;font-weight:700}body.light .sg-msg.af-miss{color:#c62828}' +
    '.af-miss-acts{display:flex;gap:8px;margin:6px 0 2px;flex-wrap:wrap}.af-miss-acts button{flex:1;min-height:44px;border-radius:12px;border:1.5px solid rgba(138,168,214,.55);background:transparent;color:inherit;font:inherit;font-weight:700;cursor:pointer}' +
    '.fr .fr-h-dummy{}.fr .fr-head small{margin:0;font-size:12px;color:#b9c7dd;letter-spacing:0}' +
    '.fr .fr-cards{display:flex;flex-direction:column;gap:8px}' +
    '.fr .fr-card{display:block;padding:9px 12px 10px;border:1px solid rgba(138,168,214,.28);border-left:4px solid #5d6f8c;border-radius:12px;background:#11223f}' +
    '.fr .fr-card[data-st="new"],.fr .fr-card[data-st="added"]{border-left-color:#06d6a0}.fr .fr-card[data-st="set"]{border-left-color:#4a9eff}' +
    '.fr .fr-card[data-st="diff"],.fr .fr-card[data-st="check"],.fr .fr-card[data-st="choose"]{border-left-color:#f5c518}' +
    '.fr .fr-top{display:flex;align-items:center;justify-content:space-between;gap:8px}' +
    '.fr .fr-name{min-width:0;font-size:15px;font-weight:800;color:#fff;letter-spacing:.2px}' +
    '.fr .fr-chip{flex:none;font-size:12px;font-weight:800;line-height:1;padding:5px 9px;border-radius:999px;border:1px solid;white-space:nowrap}' +
    '.fr .fr-chip[data-st="new"],.fr .fr-chip[data-st="added"]{color:#6ff2c9;background:rgba(6,214,160,.14);border-color:rgba(6,214,160,.55)}' +
    '.fr .fr-chip[data-st="set"]{color:#a9cdff;background:rgba(74,158,255,.16);border-color:rgba(74,158,255,.55)}' +
    '.fr .fr-chip[data-st="diff"],.fr .fr-chip[data-st="check"],.fr .fr-chip[data-st="choose"]{color:#ffd666;background:rgba(245,197,24,.13);border-color:rgba(245,197,24,.55)}' +
    '.fr .fr-chip[data-st="none"]{color:#cdd6e4;background:rgba(205,214,228,.08);border-color:rgba(205,214,228,.35)}' +
    '.fr .fr-val{margin-top:3px;font-size:21px;line-height:1.2}.fr .fr-val .lk-v,.fr .fr-cmp .lk-v{color:#fff;font-weight:800}.fr a.lk-v{color:#8fd3ff;font-size:18px}' +
    '.fr .fr-cmp{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:4px}.fr .fr-side{display:flex;flex-direction:column;min-width:0}' +
    '.fr .fr-side small,.fr .fr-yours small{font-size:11px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:#b9c7dd}' +
    '.fr .fr-side b,.fr .fr-yours b{font-size:19px;font-weight:800;color:#fff;overflow-wrap:anywhere}.fr .fr-side .lk-mine{color:#d6deea;font-weight:700}.fr .fr-side a.lk-v{font-size:16px}' +
    '.fr .fr-yours{display:flex;align-items:baseline;gap:8px}.fr .fr-yours b{font-size:17px;color:#d6deea}' +
    '.lk-panel.fr .fr-card .fr-src{margin-top:3px;font-size:12px;color:#b9c7dd}.fr .fr-src .lk-src{color:#8fd3ff}.lk-panel.fr .fr-card[data-st="set"] .fr-val,.lk-panel.fr .fr-card[data-f="title"] .fr-val,.lk-panel.fr .fr-card[data-f="artist"] .fr-val{font-size:18px}' +
    '.fr .fr-note{margin-top:6px;padding:0;border:0;font-size:12px;color:#b9c7dd}.fr .fr-note b{color:#e8f0ff}' +
    '.fr .fr-tick{margin-top:8px;min-height:40px;padding:6px 10px;border-radius:10px;border:1px solid rgba(6,214,160,.45);background:rgba(6,214,160,.07);color:#e8f0ff;font-size:14px;font-weight:700;flex-wrap:nowrap}' +
    '.fr .fr-tick.lk-replace{border-color:rgba(245,197,24,.5);background:rgba(245,197,24,.07);color:#ffe7a0}' +
    '.fr .fr-tick input{width:22px;height:22px;flex:none;accent-color:#06d6a0}' +
    '.fr .fr-use,.fr .lk-opts,.fr .lk-lyr-opts{margin-top:8px}.fr .lk-use,.fr .lk-opt{min-height:40px;font-size:13px}' +
    '.fr .fr-go{width:100%;margin-top:10px}.fr .fr-idle{padding:11px;border-radius:12px;border:1px dashed rgba(143,180,255,.45);background:transparent;color:#b9c7dd;font:inherit;font-size:14px;font-weight:700;opacity:1;cursor:default}' +
    '.fr .lk-credit{margin-top:8px;font-size:11px;color:#a9b8cf}' +
    'body.light .lk-panel.fr{background:#eef2f8;border-color:#c4d0e2}body.light .fr .fr-h{color:#0f1c30}body.light .fr .fr-head small{color:#44597d}' +
    'body.light .fr .fr-card{background:#fff;border-color:#c9d4e6;border-left-color:#8a97ad}' +
    'body.light .fr .fr-card[data-st="new"],body.light .fr .fr-card[data-st="added"]{border-left-color:#0a9a74}body.light .fr .fr-card[data-st="set"]{border-left-color:#2f6fd0}' +
    'body.light .fr .fr-card[data-st="diff"],body.light .fr .fr-card[data-st="check"],body.light .fr .fr-card[data-st="choose"]{border-left-color:#d4a200}' +
    'body.light .fr .fr-name,body.light .fr .fr-val .lk-v,body.light .fr .fr-cmp .lk-v,body.light .fr .fr-side b,body.light .fr .fr-yours b{color:#0f1c30}' +
    'body.light .fr a.lk-v,body.light .fr .fr-src .lk-src{color:#1557b0}body.light .fr .fr-side .lk-mine,body.light .fr .fr-yours b{color:#2a3a55}' +
    'body.light .fr .fr-side small,body.light .fr .fr-yours small,body.light .lk-panel.fr .fr-card .fr-src,body.light .fr .fr-note,body.light .fr .lk-credit{color:#44597d}body.light .fr .fr-note b{color:#0f1c30}' +
    'body.light .fr .fr-chip[data-st="new"],body.light .fr .fr-chip[data-st="added"]{color:#075e47;background:#d9f6ec;border-color:#7fd3b8}' +
    'body.light .fr .fr-chip[data-st="set"]{color:#12458f;background:#e1ecfc;border-color:#9cbfee}' +
    'body.light .fr .fr-chip[data-st="diff"],body.light .fr .fr-chip[data-st="check"],body.light .fr .fr-chip[data-st="choose"]{color:#664700;background:#fdf1cc;border-color:#e3c35a}' +
    'body.light .fr .fr-chip[data-st="none"]{color:#3f4c63;background:#eef1f5;border-color:#c3cad6}' +
    'body.light .fr .fr-tick{color:#0f1c30;background:#effbf6;border-color:#8fd8bf}body.light .fr .fr-tick.lk-replace{color:#4d3600;background:#fff8e2;border-color:#e3c35a}' +
    'body.light .fr .fr-idle{color:#44597d;border-color:#9fb2d4}';
  (document.head || document.documentElement).appendChild(st);
})();
/** FOUND-REPORT (Rich, Dec 8: "way too hard to read … my eyes should be drawn to Length, BPM, Lyrics"): a card per field,
 *  Length, BPM and Lyrics first; the status in one of a few chips, each with an icon and a word as well as a colour. */
var _OOT_FR_ORDER = ['dur', 'bpm', 'lyrics', 'title', 'artist'];
var _OOT_FR_NAME = { dur: 'Length', bpm: 'BPM', lyrics: 'Lyrics', title: 'Title', artist: 'Artist' };
var _OOT_FR_CHIP = { 'new': ['+', 'Found'], added: ['✓', 'Added'], set: ['=', 'Already set'], diff: ['≠', 'Different'], check: ['?', 'Check it'], choose: ['?', 'Pick one'], none: ['–', 'Not found'] };
/** A card's small source line: "from MusicBrainz", "from Deezer · the recording's tempo; your band's own wins". */
function _ootFrFrom(f, src, fromVideo){
  if(!src || !src.name) return '';
  if(fromVideo) return 'from the video on ' + _ootLkSrc(src) + ' · edit it for an intro or outro you don\'t play';
  return 'from ' + _ootLkSrc(src) + (f === 'bpm' ? ' · the record\'s tempo; your band\'s own wins' : '');
}
/** One card. c: { f, act, st, chip?, val? (html), cmp? [yours, found], mine?, src? (html), act_? (html) } */
function _ootFrCard(c, extra){
  var chip = _OOT_FR_CHIP[c.st] || _OOT_FR_CHIP.none;
  var val = c.cmp ? '<div class="fr-cmp"><span class="fr-side"><small>Yours</small>' + (c.f === 'lyrics' ? _ootLkVal('lyrics', c.cmp[0]) : '<b class="lk-mine">' + _ootE(c.cmp[0]) + '</b>') + '</span><span class="fr-side"><small>Found</small>' + _ootLkVal(c.f, c.cmp[1]) + '</span></div>'
    : c.val ? '<div class="fr-val">' + c.val + '</div>'
    : c.mine ? '<div class="fr-yours"><small>Yours</small><b class="lk-mine">' + _ootE(c.mine) + '</b></div>' : '';
  return '<div class="lk-row fr-card" data-f="' + c.f + '" data-act="' + c.act + '" data-st="' + c.st + '"><div class="fr-top"><span class="lk-l fr-name">' + _ootE(_OOT_FR_NAME[c.f] || c.f) + '</span>' +
    '<span class="fr-chip" data-st="' + c.st + '"><span aria-hidden="true">' + chip[0] + '</span> ' + _ootE(c.chip || chip[1]) + '</span></div>' +
    val + (c.src ? '<div class="lk-why fr-src">' + c.src + '</div>' : '') + (c.act_ || '') + (extra || '') + '</div>';
}

function _ootLkSrc(src){
  if(!src || !src.name) return '';
  return src.url ? '<a class="lk-src" href="' + _ootE(src.url) + '" target="_blank" rel="noopener">' + _ootE(src.name) + '</a>' : '<span class="lk-src">' + _ootE(src.name) + '</span>';
}
function _ootLkVal(field, v){
  if(field === 'lyrics' && v) return '<a class="lk-v lk-link" href="' + _ootE(v) + '" target="_blank" rel="noopener">' + _ootE(String(v).replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, '')) + ' ↗</a>';
  return '<b class="lk-v">' + _ootE(v) + '</b>';
}
/** The short "from …" line of a row: the source linked; BPM says the band's own tempo wins. */
function _ootLkFrom(f, src, fromVideo){
  if(f === 'bpm' && src && src.name) return 'Tempo of the recording (' + _ootLkSrc(src) + '); your band\'s own tempo wins';
  if(fromVideo) return 'from the video on ' + _ootLkSrc(src) + ' · edit it for an intro or outro you don\'t play';
  return src && src.name ? 'from ' + _ootLkSrc(src) : '';
}
/** The sources this lookup used, credited and linked: "Found with MusicBrainz, YouTube and Deezer." */
function _ootLkCredit(res){
  var names = res && res.quick ? [] : ['MusicBrainz'];   // LK-NOT-ASKED (Dec 30): not named when the helper answered
  var add = function(n){ if(n && _OOT_LK_CREDIT[n] && names.indexOf(n) < 0) names.push(n); };
  if(res){
    if(res.runtime && res.runtime.source) add(res.runtime.source.name);
    Object.keys(res.fields || {}).forEach(function(k){ var f = res.fields[k]; if(f && f.source) add(f.source.name); (f && f.options || []).forEach(function(o){ add(o.source && o.source.name); }); });
  }
  if(!names.length) return '';
  var order = Object.keys(_OOT_LK_CREDIT); names.sort(function(a, b){ return order.indexOf(a) - order.indexOf(b); });
  var links = names.map(function(n){ return '<a href="' + _OOT_LK_CREDIT[n] + '" target="_blank" rel="noopener">' + n + '</a>'; });
  return '<div class="lk-credit">Found with ' + (links.length > 1 ? links.slice(0, -1).join(', ') + ' and ' + links[links.length - 1] : links[0]) + '.</div>';
}
/** "✓ Saved: lyrics page added, BPM added" (or why not), under the panel's header. */
function _ootLkSavedHtml(st){
  if(st.saving) return '<div class="lk-saved" role="status" data-ok="true">Saving…</div>';
  if(st.saveErr) return '<div class="lk-saved" role="status" data-ok="false">Not saved — ' + _ootE(st.saveErr) + '</div>';
  var s = st.saved; if(!s) return '';
  var parts = s.saved.map(function(f){ return _OOT_LK_SAY[f] + (s.was && s.was[f] ? ' updated' : ' added'); });
  var html = parts.length ? '✓ Saved: ' + _ootE(parts.join(', ')) : 'Nothing new saved';
  var small = [];
  if(s.skipped.length) small.push('Not saved: ' + s.skipped.map(function(f){ return _OOT_LK_SAY[f]; }).join(', ') + ' — a bandmate saved ' + (s.skipped.length === 1 ? 'it' : 'them') + ' first; theirs is kept.');
  if(s.unsaved) small.push('Your other edits aren\'t saved yet: tap Save at the top to keep them.');
  return '<div class="lk-saved" role="status" data-ok="' + !!parts.length + '">' + html + (small.length ? '<small>' + _ootE(small.join(' ')) + '</small>' : '') + '</div>';
}
/**
 * The details panel. st: { busy, res, filled: { field: source }, ticks: { field: bool }, chosen: { field: option }, saved }.
 * ctx: { cur() → the band's values (blank where nothing is the band's own yet), set(field, value, source),
 *        mode: 'auto' (blanks filled into the form as soon as they're found: Add Song, Suggest a Song) | 'review' (ticked),
 *        save(take) → Promise<{ saved, skipped, was }> (Song details: the ticked finds are saved at once) — without it the
 *        ticked finds only fill the form; readOnly: a guest sees the finds without a button; done(applied) }
 */
function _ootLkRender(host, st, ctx){
  if(!host) return;
  var L = window.OOT_SONG_LOOKUP;
  if(!st || (!st.busy && !st.res && !st.err)){ host.innerHTML = ''; return; }
  var review = ctx.mode === 'review';
  var sub = review ? (ctx.readOnly ? 'What the lookup found' : 'Check what to add' + (ctx.save ? ', then save' : '')) : (ctx.autoNote || 'filled in below · nothing is saved until you tap Save');
  // FOUND-FLASH (the bandleader, Dec 12): found is a green "Found it 🙂" that flashes once; nothing found is a red
  // "Didn't find this song 🙁" that says what to do instead. While looking, and on an error, the heading stays neutral.
  var headOf = function(kind){
    if(kind === 'ok') return '<div class="lk-head fr-head"><span class="fr-h fr-ok" role="status">Found it 🙂</span><small>' + sub + '</small></div>';
    if(kind === 'miss') return '<div class="lk-head fr-head"><span class="fr-h fr-miss" role="status">Didn\'t find this song 🙁</span><small>Try other words or a link in the search above, or type the details in yourself below.</small></div>';
    return '<div class="lk-head fr-head"><span class="fr-h">Looking it up online</span><small>' + sub + '</small></div>';
  };
  var head = headOf('');
  if(st.busy){ host.innerHTML = '<div class="lk-panel fr" data-state="busy">' + head + '<div class="lk-busy" role="status">Looking the song up online…</div></div>'; return; }
  if(st.err){ host.innerHTML = '<div class="lk-panel fr" data-state="err">' + head + '<div class="lk-note">' + _ootE(st.err) + '</div></div>'; return; }
  var current = ctx.cur();
  var rows = L.propose(current, st.res.fields).filter(function(r){ return r.field !== 'yt'; });
  st.ticks = st.ticks || {}; st.filled = st.filled || {}; st.chosen = st.chosen || {};
  var doneWord = function(f){ return !ctx.save ? 'Added' : (st.saved && (st.saved.saved || []).indexOf(f) >= 0) ? 'Saved' : 'Filled in'; };
  var tickBox = function(f, on){ return '<input type="checkbox" class="lk-tick" data-f="' + f + '"' + (on ? ' checked' : '') + (ctx.readOnly ? ' disabled' : '') + '>'; };
  var tick = function(f, on, words, cls){ return '<label class="lk-tickrow fr-tick' + (cls ? ' ' + cls : '') + '">' + tickBox(f, on) + '<span>' + words + '</span></label>'; };
  var use = function(f, v){ return '<button type="button" class="lk-use fr-use" data-f="' + f + '">Use ' + _ootE(f === 'lyrics' ? 'this page' : v) + '</button>'; };
  var cards = rows.map(function(r){
    var f = r.field, act = r.action, src = _ootLkSrc(r.source), c = { f: f, act: act };
    if(st.filled[f] && act === 'same'){ c.act = 'filled'; c.st = 'added'; c.chip = doneWord(f); c.val = _ootLkVal(f, r.current); c.src = _ootFrFrom(f, st.filled[f]); }
    else if(act === 'same'){ c.st = 'set'; c.val = _ootLkVal(f, r.current); c.src = src ? 'matches ' + src : ''; }
    else if(act === 'fill'){ c.st = review ? 'new' : 'added'; c.chip = review ? '' : doneWord(f); c.val = _ootLkVal(f, r.proposed); c.src = _ootFrFrom(f, r.source, r.fromVideo);
      if(review) c.act_ = tick(f, st.ticks[f] !== false, 'Add it'); }
    else if(act === 'replace?'){ c.st = 'diff'; c.cmp = [r.current, r.proposed];
      c.src = (src ? 'from ' + src + (f === 'bpm' || f === 'dur' ? ', for the recording' : '') + ' · ' : '') + (r.tidy ? 'yours has a video\'s extra words' : 'yours is kept');
      c.act_ = review ? tick(f, st.ticks[f], (r.tidy ? 'Fix it: ' : 'Replace with ') + _ootE(r.proposed), 'lk-replace') : use(f, r.proposed); }
    else if(act === 'review'){ c.st = 'check'; c.val = _ootLkVal(f, r.proposed); c.src = _ootFrFrom(f, r.source, r.fromVideo) + (r.note && !r.fromVideo ? ' · ' + _ootE(r.note) : '');
      c.act_ = review ? tick(f, st.ticks[f], 'Use ' + _ootE(r.proposed), 'lk-replace') : use(f, r.proposed); }
    else if(act === 'choose'){ c.st = 'choose';
      if(f === 'lyrics'){ c.src = _ootE(r.note) + ' — tap the right one'; c.act_ = '<span class="lk-lyr-opts">' + (r.options || []).map(function(o, i){ return '<span class="lk-lyr-opt"><span class="lk-lyr-site">' + _ootE(o.label) + '</span><button type="button" class="lk-opt" data-f="lyrics" data-i="' + i + '" aria-pressed="' + (st.chosen[f] === i) + '"' + (ctx.readOnly ? ' disabled' : '') + '>' + (st.chosen[f] === i ? '✓ This one' : 'Use this link') + '</button></span>'; }).join('') + '</span>'; }
      else { c.src = 'More than one version — which one does the band play?'; c.act_ = '<span class="lk-opts">' + (r.options || []).map(function(o, i){ return '<button type="button" class="lk-opt" data-f="' + f + '" data-i="' + i + '" aria-pressed="' + (st.chosen[f] === i) + '"' + (ctx.readOnly ? ' disabled' : '') + '>' + _ootE(o.label) + '</button>'; }).join('') + '</span>'; } }
    else if(r.current){ c.st = 'none'; c.mine = r.current; c.src = _ootE(r.note || 'Nothing found online') + ' · yours is kept'; }
    else { c.st = 'none'; c.src = _ootE(r.note || ''); }
    return c;
  });
  // Every field the lookup looks for gets a card, found or not (FOUND-REPORT): a lyrics page already linked isn't searched
  // again; a title and artist MusicBrainz couldn't place say so, when it was asked (LK-NOT-ASKED, Dec 30).
  var has = function(f){ return cards.some(function(c){ return c.f === f; }); };
  if(current.lyrics && !has('lyrics')) cards.push({ f: 'lyrics', act: 'kept', st: 'set', val: _ootLkVal('lyrics', current.lyrics), src: 'already linked, so not looked up again' });
  if(st.res.fields.dur && !st.res.quick) ['title', 'artist'].forEach(function(f){ if(!has(f)) cards.push({ f: f, act: 'none', st: 'none', mine: current[f] || '', src: 'Not found in MusicBrainz' + (current[f] ? ' · yours is kept' : '') }); });
  cards.sort(function(a, b){ return _OOT_FR_ORDER.indexOf(a.f) - _OOT_FR_ORDER.indexOf(b.f); });
  var foundAny = cards.some(function(c){ return c.st !== 'none' && c.act !== 'kept'; });
  head = headOf(foundAny ? 'ok' : 'miss');
  var rt = st.res.runtime ? '<div class="lk-runtime fr-note">▶ Video runs <b>' + _ootE(st.res.runtime.value) + '</b> on ' + _ootLkSrc(st.res.runtime.source) + ' · not used as the length (videos can add intros)</div>' : '';
  var html = cards.map(function(c){ return _ootFrCard(c, c.f === 'dur' ? rt : ''); }).join('');
  if(rt && !has('dur')) html = rt + html;
  var nTick = review ? rows.filter(function(r){ return (r.action === 'fill' && st.ticks[r.field] !== false) || ((r.action === 'replace?' || r.action === 'review') && st.ticks[r.field]) || (r.action === 'choose' && st.chosen[r.field] != null); }).length : 0;
  var n = nTick + ' detail' + (nTick === 1 ? '' : 's');
  var btn = !review ? '' : ctx.readOnly ? '<div class="lk-note">Only the band\'s members can save song details.</div>'
    : st.saving ? '<button type="button" class="onb-primary lk-fill fr-go" disabled>Saving…</button>'
    : nTick ? '<button type="button" class="onb-primary lk-fill fr-go">' + (ctx.save ? 'Save ' + n + ' to the song' : 'Fill in ' + n) + '</button>'
    : '<button type="button" class="lk-fill fr-go fr-idle" disabled>Nothing to add</button>';
  host.innerHTML = '<div class="lk-panel fr" data-state="' + (st.saved ? 'saved' : 'done') + '" data-mode="' + ctx.mode + '">' + head + _ootLkSavedHtml(st) + '<div class="lk-rows fr-cards">' + html + '</div>' + btn + _ootLkCredit(st.res) + '</div>';
  var rowOf = function(f){ return rows.find(function(r){ return r.field === f; }); };
  host.querySelectorAll('.lk-tick').forEach(function(c){ c.onchange = function(){ st.ticks[c.getAttribute('data-f')] = c.checked; _ootLkRender(host, st, ctx); }; });
  host.querySelectorAll('.lk-use').forEach(function(b){ b.onclick = function(){ var r = rowOf(b.getAttribute('data-f')); if(!r) return; ctx.set(r.field, r.proposed, r.source); st.filled[r.field] = r.source; _ootLkRender(host, st, ctx); }; });
  host.querySelectorAll('.lk-opt').forEach(function(b){ b.onclick = function(){
    var f = b.getAttribute('data-f'), i = +b.getAttribute('data-i'), r = rowOf(f), o = r && r.options[i]; if(!o) return;
    st.chosen[f] = i;
    if(!review){ ctx.set(f, o.value, o.source); st.filled[f] = o.source; }
    _ootLkRender(host, st, ctx);
  }; });
  var fill = host.querySelector('.lk-fill'); if(fill) fill.onclick = function(){
    if(st.saving) return;
    var take = [];
    rows.forEach(function(r){
      var f = r.field, ticked = (r.action === 'fill' && st.ticks[f] !== false) || ((r.action === 'replace?' || r.action === 'review') && st.ticks[f]);
      if(ticked) take.push({ field: f, value: r.proposed, source: r.source, onlyIfBlank: !r.current });
      else if(r.action === 'choose' && st.chosen[f] != null){ var o = r.options[st.chosen[f]]; take.push({ field: f, value: o.value, source: o.source, onlyIfBlank: !r.current }); }
    });
    // The finds go into the form first, so nothing is lost if the save can't be made (Save at the top still keeps them).
    take.forEach(function(t){ ctx.set(t.field, t.value, t.source); st.filled[t.field] = t.source; });
    st.ticks = {}; st.chosen = {}; st.saved = null; st.saveErr = '';
    if(!ctx.save){ _ootLkRender(host, st, ctx); if(ctx.done) ctx.done(take.map(function(t){ return t.field; })); return; }
    st.saving = true; _ootLkRender(host, st, ctx);
    ctx.save(take).then(function(out){
      st.saving = false; st.saved = out;
      (out.skipped || []).forEach(function(f){ delete st.filled[f]; });
      _ootLkRender(host, st, ctx);
      if(ctx.done) ctx.done(out.saved);
    }, function(e){
      st.saving = false; st.saveErr = _ootSiSaveWhy(e);
      _ootLkRender(host, st, ctx);
    });
  };
}

/** May this phone save the open song's details (Song details, a private band: owners, admins and members)? */
function _ootSiCanSave(){
  try { return editingSongId != null && _ootIsBandMode() && ['owner', 'admin', 'member'].indexOf(_ootMyBandRole()) >= 0; } catch(e){ return false; }
}
function _ootSiSaveWhy(e){
  var code = e && (e.code || (e.cause && e.cause.code));
  if(code === 'gone') return 'this song was deleted.';
  if(code === 'permission-denied') return 'you don\'t have permission to change songs.';
  return (code === 'unavailable' ? 'no connection. ' : 'something went wrong. ') + 'The details are filled in below: tap Save at the top to try again.';
}
/** The open song's form fields that differ from what's saved (a musician's own edits, not yet saved). */
function _ootSiUnsavedEdits(s, det){
  var t = function(v){ return String(v == null ? '' : v).trim(); };
  var pairs = [['si-title-edit', s.title], ['si-artist-edit', s.artist], ['si-key', det.key || s.key], ['si-bpm', (det.bpm || s.bpm) ? String(det.bpm || s.bpm) : ''], ['si-dur', det.dur || s.dur],
    ['si-yt', det.yt || s.yt], ['si-lyrics', det.lyrics || s.lyrics], ['si-practice', _ootSiLinksWas && _ootSiLinksWas.dup ? '' : det.practice || s.practice]];
  var tsEdited = typeof _ootSiTsVal === 'function' && document.getElementById('si-ts') && _ootSiTsVal() !== String(det.ts || '4/4');   // STAGE-LYRICS
  var out = pairs.filter(function(p){ var el = document.getElementById(p[0]); if(!el) return false; var v = t(el.value); if(p[0] === 'si-bpm' && v === '0') v = ''; return p[0].indexOf('title') > 0 || p[0].indexOf('artist') > 0 ? v.toLowerCase() !== t(p[1]).toLowerCase() : v !== t(p[1]); }).map(function(p){ return p[0]; });
  if(tsEdited) out.push('si-ts');
  return out;
}
/**
 * Save finds on a song at once (LOOK-ONESAVE). take: [{ field, value, source, onlyIfBlank }]. Only these fields are
 * written, merged onto the saved song (the header Save is untouched and still saves hand-typed edits). A blank that a
 * bandmate filled meanwhile is left as theirs (and put back in the form). -> Promise<{ saved, skipped, was, unsaved }>
 */
function _ootSiSaveFound(songId, take, res){
  var L = window.OOT_SONG_LOOKUP, saved = [], skipped = [], was = {}, theirs = {};
  var lref = _ootBandScopedCollection('library').doc(String(songId)), dref = _ootBandScopedCollection('songdetails').doc(String(songId));
  var lp = {}, nd = {};
  return db.runTransaction(function(tx){
    saved = []; skipped = []; was = {}; theirs = {}; lp = {}; nd = {};
    return Promise.all([tx.get(lref), tx.get(dref)]).then(function(ds){
      if(!ds[0].exists) throw { code: 'gone' };
      var det = ds[1].exists ? (ds[1].data() || {}) : {}, cur = _ootBulkCur(ds[0].data(), det);
      var ok = take.filter(function(t){
        var now = String(cur[t.field] == null ? '' : cur[t.field]).trim();
        if(t.field === 'bpm' && now === '0') now = '';
        if(t.onlyIfBlank && now){ skipped.push(t.field); theirs[t.field] = now; return false; }
        if(now) was[t.field] = now;
        return true;
      });
      if(!ok.length) return;
      var out = L.apply(ok), patch = out.patch;
      if(patch.title != null) lp.title = patch.title;
      if(patch.artist != null) lp.artist = patch.artist;
      if(patch.dur != null) lp.dur = nd.dur = patch.dur;
      if(patch.bpm != null) lp.bpm = nd.bpm = patch.bpm;
      if(patch.lyrics != null) nd.lyrics = patch.lyrics;
      if(res && res.runtime && !det.ytLen) nd.ytLen = res.runtime.value;
      if(Object.keys(out.sources).length) nd.sources = out.sources;
      if(Object.keys(lp).length) tx.update(lref, lp);
      if(Object.keys(nd).length) tx.set(dref, nd, { merge: true });
      saved = ok.map(function(t){ return t.field; });
    });
  }).then(function(){
    // This phone shows it at once (the band's listeners bring the same to every bandmate's phone).
    var s = (library || []).find(function(x){ return String(x.id) === String(songId); });
    var det = Object.assign({}, songDetails[String(songId)] || {}, nd);
    if(nd.sources) det.sources = Object.assign({}, (songDetails[String(songId)] || {}).sources || {}, nd.sources);
    songDetails[String(songId)] = det;
    if(s) Object.assign(s, lp);
    if(lp.title && String(editingSongId) === String(songId)) try { _applySITitle(lp.title); } catch(e){}
    Object.keys(theirs).forEach(function(f){ var el = _ootSiField(f); if(el) el.value = theirs[f]; });
    var open = String(editingSongId) === String(songId) && s;
    if(open){
      try { OOT_SONG_PAGE.links(); } catch(e){}
    }
    try { rLib(); } catch(e){}
    try { var sc = document.getElementById('sc-sets'); if(sc && sc.classList.contains('on')){ if(setsViewState === 'edit' && aSL) rEd(); else rSets(); } } catch(e){}
    return { saved: saved, skipped: skipped, was: was, unsaved: open ? _ootSiUnsavedEdits(s, det).length > 0 : false };
  });
}
function _ootSiSavedToast(title, out){
  if(!out.saved.length){ toast('Nothing new saved', {tone:'info'}); return; }
  toast('Saved to ' + title + ': ' + out.saved.map(function(f){ return _OOT_LK_SAY[f] + (out.was && out.was[f] ? ' updated' : ' added'); }).join(', '), {tone:'success', duration:4000});
}

/** Song details → ♪ Find lyrics (Lyrics blank): the same lookup as Find missing details, lyrics only (MusicBrainz's
 *  linked pages, then Genius through the lyrics helper). One page: "Save this lyrics link". Several: "Use and save" on
 *  each. None: says so, with a web search and how to paste a link. Saved at once; a guest's phone fills the form only. */
function _ootSiFindLyrics(s, det, ret){
  var body = document.getElementById('si-body'); if(!body || !window.OOT_SONG_LOOKUP) return;
  _ootSiOne = null; var other = document.getElementById('si-lkone'); if(other) other.remove();   // one panel at a time
  var wrap = document.getElementById('si-lyrfind');
  if(!wrap){ wrap = document.createElement('div'); wrap.id = 'si-lyrfind'; wrap.className = 'lk-panel'; var lr = document.getElementById('si-lyrics-row'); lr.parentNode.insertBefore(wrap, lr.nextSibling); }   // under the Lyrics link box
  var title = String((_ootSiField('title') || {}).value || s.title || '').trim(), artist = String((_ootSiField('artist') || {}).value || s.artist || '').trim();
  var sid = editingSongId, canSave = _ootSiCanSave(), fld = _ootSiField('lyrics'), job = wrap._job = {};
  // Another song (or Add new song) is open now: this lookup is over, whatever comes back.
  var over = function(){ return wrap._job !== job || !wrap.isConnected || String(editingSongId) !== String(sid); };
  var show = function(html, state){ wrap.setAttribute('data-state', state || 'done'); wrap.innerHTML = '<div class="lk-head">Lyrics <small>for ' + _ootE(title) + (artist ? ' · ' + _ootE(artist) : '') + '</small></div>' + html; };
  var webBtn = '<button type="button" class="onb-secondary lyr-web">Search the web for lyrics</button><div class="lk-note">Found the page yourself? Copy its address from the browser, come back and paste it into Lyrics link above, then Save.</div>';
  var site = function(u){ return String(u).replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, ''); };
  var fill = function(pg){
    if(!fld) return;
    fld.value = pg.url; _ootSiMeta.sources.lyrics = (pg.source && pg.source.name) || '';
    try { fld.dispatchEvent(new Event('input', { bubbles: true })); } catch(e){}
    _ootSiMeta.sources.lyrics = (pg.source && pg.source.name) || '';
  };
  var use = function(pg){
    if(over()) return;
    fill(pg);
    if(!canSave){ show('<div class="lk-row" data-act="filled"><span class="lk-l">Lyrics page</span><b class="lk-v">' + _ootE(site(pg.url)) + '</b><span class="lk-why">Filled in above · tap Save to keep it</span></div>'); toast('Lyrics link filled — tap Save to keep it', {tone:'success'}); return; }
    show('<div class="lk-saved" role="status" data-ok="true">Saving…</div>', 'busy');
    _ootSiSaveFound(sid, [{ field: 'lyrics', value: pg.url, source: pg.source, onlyIfBlank: true }], null).then(function(out){
      if(over()) return;
      show(_ootLkSavedHtml({ saved: out }) + (out.saved.length ? '<div class="lk-row" data-act="filled"><span class="lk-l">Lyrics page</span>' + _ootLkVal('lyrics', pg.url) + '<span class="lk-why">✓ Saved · ' + _ootLkFrom('lyrics', pg.source) + '</span></div>' : ''), out.saved.length ? 'saved' : 'done');
      _ootSiSavedToast(title, out);
    }, function(e){ if(!over()) show('<div class="lk-saved" role="status" data-ok="false">Not saved — ' + _ootE(_ootSiSaveWhy(e)) + '</div>', 'err'); });
  };
  var wire = function(pages){
    wrap.querySelectorAll('.lyr-use').forEach(function(b){ b.onclick = function(){ var pg = pages[+b.getAttribute('data-i')]; if(pg) use(pg); }; });
    var w = wrap.querySelector('.lyr-web'); if(w) w.onclick = function(){ _openExternalUrl(_songResourceSearchUrl('lyrics', s, det), ret); };
  };
  if(!title){ show('<div class="lk-note">Type the title first.</div>' + webBtn); wire([]); return; }
  show('<div class="lk-busy" role="status">Looking for this song\'s lyrics page…</div>', 'busy');
  try { wrap.scrollIntoView({ block: 'nearest' }); } catch(e){}
  _ootLkSuggest({ title: title, artist: artist, lyricsOnly: true }).then(function(res){
    if(over()) return;
    var l = (res && res.fields && res.fields.lyrics) || { state: 'unavailable', note: '' }, pages = [];
    if(l.state === 'found' && l.value) pages = [{ url: l.value, source: l.source }];
    else if(l.state === 'ambiguous') pages = (l.options || []).map(function(o){ return { url: o.value, source: o.source }; });
    var credit = _ootLkCredit(res);
    if(pages.length === 1){
      show('<div class="lk-row" data-f="lyrics" data-act="fill"><span class="lk-l">Lyrics page</span>' + _ootLkVal('lyrics', pages[0].url) + '<span class="lk-why">' + _ootLkFrom('lyrics', pages[0].source) + '</span></div>' +
        '<button type="button" class="onb-primary lyr-use lyr-save" data-i="0">' + (canSave ? 'Save this lyrics link' : 'Use this link') + '</button>' + credit);
    } else if(pages.length > 1){
      show('<div class="lk-why">' + pages.length + ' lyrics pages are linked to this song. Tap ' + (canSave ? 'Use and save' : 'Use this link') + ' beside the right one.</div><div class="lk-lyr-opts">' + pages.map(function(pg, i){ return '<span class="lk-lyr-opt"><span class="lk-lyr-site">' + _ootE(pg.url.replace(/^https:\/\/(www\.)?/, '')) + ' <small>· from ' + _ootE((pg.source || {}).name || '') + '</small></span><button type="button" class="lk-opt lyr-use" data-i="' + i + '">' + (canSave ? 'Use and save' : 'Use this link') + '</button></span>'; }).join('') + '</div>' + credit);
    } else {
      var helper = !!_ootLkKeys().lyrics, why = /MusicBrainz (busy|no connection|didn)/.test(l.note || '') ? ' (' + l.note + ')' : '';
      show('<div class="lk-note">No lyrics page found for this song on ' + (helper ? 'MusicBrainz or Genius' : 'MusicBrainz') + _ootE(why) + '.</div>' + webBtn + credit);
    }
    wire(pages);
  }, function(){ if(!over()){ show('<div class="lk-note">Couldn\'t look for lyrics just now.</div>' + webBtn); wire([]); } });
}

/** Song details → 🔎 Find missing details: the saved recording (or the title) → the panel, ticked for blanks;
 *  "Save N ticked details" saves them at once. */
function _ootSiFindMissing(){
  var body = document.getElementById('si-body'); if(!body) return;
  var other = document.getElementById('si-lyrfind'); if(other) other.remove();   // one panel at a time
  var wrap = document.getElementById('si-lkone');
  if(!wrap){ wrap = document.createElement('div'); wrap.id = 'si-lkone'; body.appendChild(wrap); }
  var vid = _ootYtIdOf((_ootSiField('yt') || {}).value), title = String((_ootSiField('title') || {}).value || '').trim(), artist = String((_ootSiField('artist') || {}).value || '').trim();
  var st = _ootSiOne = { busy: true, res: null, filled: {}, ticks: {} }, sid = editingSongId;
  var ctx = _ootSiLkCtx('review');
  if(_ootSiCanSave()){
    ctx.save = function(take){ return _ootSiSaveFound(sid, take, st.res); };
    ctx.done = function(saved){ var s = (library || []).find(function(x){ return String(x.id) === String(sid); }); _ootSiSavedToast((s && s.title) || title, { saved: saved, was: (st.saved || {}).was }); };
  } else if(_ootIsBandMode()) ctx.readOnly = true;
  else ctx.done = function(applied){ toast(applied.length ? 'Filled ' + applied.length + ' detail' + (applied.length === 1 ? '' : 's') + ' — tap Save to keep ' + (applied.length === 1 ? 'it' : 'them') : 'Nothing filled', {tone: applied.length ? 'success' : 'info'}); };
  _ootLkRender(wrap, st, ctx);
  try { wrap.scrollIntoView({ block: 'nearest' }); } catch(e){}
  _ootLkSuggest({ title: title, artist: artist, videoId: vid, skipLyrics: !!ctx.cur().lyrics }).then(function(res){
    if(_ootSiOne !== st) return;
    st.busy = false; st.res = res;
    if(res.runtime) _ootSiMeta.ytLen = res.runtime.value;
    _ootLkRender(wrap, st, ctx);
    // Remember what this lookup checked and couldn't find (STILL-MISSING, js/oot-song-fixes.js), for the saved song.
    try {
      var saved = sid != null && (library || []).find(function(x){ return String(x.id) === String(sid); });
      if(saved && _ootSiCanSave()){
        var cur = _ootBulkCur(saved), rows = window.OOT_SONG_LOOKUP.propose(cur, res.fields);
        if(window.OOT_SONG_FIXES.sig(cur) === window.OOT_SONG_FIXES.sig({ title: title, artist: artist, yt: cur.yt })) window.OOT_SONG_FIXES.rememberLookups([{ s: saved, cur: cur, rows: rows }]);
      }
    } catch(e){}
  }, function(){ if(_ootSiOne === st){ st.busy = false; st.err = 'Couldn\'t look the song up just now.'; _ootLkRender(wrap, st, ctx); } });
}
