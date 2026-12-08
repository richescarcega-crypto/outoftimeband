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
 * Uses the app's globals: _ootE, toast, db, library, songDetails, editingSongId, _ootBandScopedCollection, _ootSiField,
 * _ootSiLkCtx, _ootSiMeta, _ootLkSuggest, _ootLkKeys, _ootBulkCur, _ootSongSummary, _openExternalUrl, …
 */
var _ootSiOne = null;
var _OOT_LK_CREDIT = { MusicBrainz: 'https://musicbrainz.org', YouTube: 'https://www.youtube.com', Deezer: 'https://www.deezer.com', GetSongBPM: 'https://getsongbpm.com', Genius: 'https://genius.com', Wikidata: 'https://www.wikidata.org' };
var _OOT_LK_SAY = { title: 'title', artist: 'artist', dur: 'length', bpm: 'BPM', lyrics: 'lyrics page', yt: 'recording' };
(function(){
  if(typeof document === 'undefined' || document.getElementById('oot-lk-style')) return;
  var st = document.createElement('style'); st.id = 'oot-lk-style';
  st.textContent = '.lk-saved{color:#06d6a0;font-weight:700;padding:6px 0 4px}.lk-saved small{display:block;font-weight:400;color:#c9d6ea;font-size:11.5px;margin-top:2px}.lk-saved[data-ok="false"]{color:#ffb4a8}' +
    '.lk-lyr-opt{display:flex;align-items:center;gap:8px;justify-content:space-between;padding:4px 0}.lk-lyr-site{word-break:break-all}.lyr-save{width:100%;margin-top:8px}' +
    'body.light .lk-saved{color:#0a7a5c}body.light .lk-saved small{color:#41557a}body.light .lk-saved[data-ok="false"]{color:#a3271b}';
  (document.head || document.documentElement).appendChild(st);
})();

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
  var names = ['MusicBrainz'];
  var add = function(n){ if(n && _OOT_LK_CREDIT[n] && names.indexOf(n) < 0) names.push(n); };
  if(res){
    if(res.runtime && res.runtime.source) add(res.runtime.source.name);
    Object.keys(res.fields || {}).forEach(function(k){ var f = res.fields[k]; if(f && f.source) add(f.source.name); (f && f.options || []).forEach(function(o){ add(o.source && o.source.name); }); });
  }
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
  var head = '<div class="lk-head">FOUND ONLINE <small>' + (review ? 'tick what to add' : (ctx.autoNote || 'filled in below · nothing is saved until you tap Save')) + '</small></div>';
  if(st.busy){ host.innerHTML = '<div class="lk-panel" data-state="busy">' + head + '<div class="lk-busy" role="status">Looking the song up online…</div></div>'; return; }
  if(st.err){ host.innerHTML = '<div class="lk-panel" data-state="err">' + head + '<div class="lk-note">' + _ootE(st.err) + '</div></div>'; return; }
  var current = ctx.cur();
  var rows = L.propose(current, st.res.fields).filter(function(r){ return r.field !== 'yt'; });
  st.ticks = st.ticks || {}; st.filled = st.filled || {}; st.chosen = st.chosen || {};
  var done = function(f){ return !ctx.save ? '✓ Added' : (st.saved && (st.saved.saved || []).indexOf(f) >= 0) ? '✓ Saved' : '✓ Filled in below'; };
  var tickBox = function(f, on){ return '<input type="checkbox" class="lk-tick" data-f="' + f + '"' + (on ? ' checked' : '') + (ctx.readOnly ? ' disabled' : '') + '>'; };
  var html = rows.map(function(r){
    var f = r.field, lab = '<span class="lk-l">' + _ootE(r.label) + '</span>', src = _ootLkSrc(r.source), body = '', act = r.action;
    var from = _ootLkFrom(f, r.source, r.fromVideo);
    if(st.filled[f] && act === 'same'){ act = 'filled'; body = lab + _ootLkVal(f, r.current) + '<span class="lk-why">' + done(f) + ' · ' + (_ootLkFrom(f, st.filled[f]) || 'from the lookup') + '</span>'; }
    else if(act === 'same') body = lab + _ootLkVal(f, r.current) + '<span class="lk-why">✓ Matches ' + src + '</span>';
    else if(act === 'fill' && review) body = '<label class="lk-tickrow">' + tickBox(f, st.ticks[f] !== false) + lab + _ootLkVal(f, r.proposed) + '</label><span class="lk-why">' + from + '</span>';
    else if(act === 'fill') body = lab + _ootLkVal(f, r.proposed) + '<span class="lk-why">' + from + '</span>';
    else if(act === 'replace?') body = lab + '<span class="lk-mine">Yours: <b>' + _ootE(r.current) + '</b> (kept)</span><span class="lk-why">' + src + ' has ' + _ootLkVal(f, r.proposed) + (f === 'bpm' || f === 'dur' ? ' for the recording' : '') + '</span>' +
      (review ? '<label class="lk-tickrow lk-replace">' + tickBox(f, st.ticks[f]) + 'Replace with ' + _ootE(r.proposed) + '</label>' : '<button type="button" class="lk-use" data-f="' + f + '">Use ' + _ootE(f === 'lyrics' ? 'this page' : r.proposed) + '</button>');
    else if(act === 'review') body = lab + _ootLkVal(f, r.proposed) + '<span class="lk-why">' + (from || src) + (r.note && !r.fromVideo ? ' · ' + _ootE(r.note) : '') + '</span>' +
      (review ? '<label class="lk-tickrow lk-replace">' + tickBox(f, st.ticks[f]) + 'Use ' + _ootE(r.proposed) + '</label>' : '<button type="button" class="lk-use" data-f="' + f + '">Use ' + _ootE(r.proposed) + '</button>');
    else if(act === 'choose' && f === 'lyrics') body = lab + '<span class="lk-why">' + _ootE(r.note) + ' — tap the right one</span><span class="lk-lyr-opts">' + (r.options || []).map(function(o, i){ return '<span class="lk-lyr-opt"><span class="lk-lyr-site">' + _ootE(o.label) + '</span><button type="button" class="lk-opt" data-f="lyrics" data-i="' + i + '" aria-pressed="' + (st.chosen[f] === i) + '"' + (ctx.readOnly ? ' disabled' : '') + '>' + (st.chosen[f] === i ? '✓ This one' : 'Use this link') + '</button></span>'; }).join('') + '</span>';
    else if(act === 'choose') body = lab + '<span class="lk-why">More than one version — which one does the band play?</span><span class="lk-opts">' + (r.options || []).map(function(o, i){ return '<button type="button" class="lk-opt" data-f="' + f + '" data-i="' + i + '" aria-pressed="' + (st.chosen[f] === i) + '"' + (ctx.readOnly ? ' disabled' : '') + '>' + _ootE(o.label) + '</button>'; }).join('') + '</span>';
    else if(r.current) body = lab + _ootLkVal(f, r.current) + '<span class="lk-why">Already saved · nothing different found, so it\'s kept</span>';
    else body = lab + '<span class="lk-none">Not found</span><span class="lk-why">' + _ootE(r.note || '') + '</span>';
    return '<div class="lk-row" data-f="' + f + '" data-act="' + act + '">' + body + '</div>';
  }).join('');
  if(review && current.lyrics && !st.res.fields.lyrics){
    html += '<div class="lk-row" data-f="lyrics" data-act="kept"><span class="lk-l">Lyrics page</span><b class="lk-v">Already linked</b></div>';
  }
  var rt = st.res.runtime ? '<div class="lk-runtime">▶ Video runs <b>' + _ootE(st.res.runtime.value) + '</b> on ' + _ootLkSrc(st.res.runtime.source) + ' · not used as the setlist length (videos can add intros)</div>' : '';
  var nTick = review ? rows.filter(function(r){ return (r.action === 'fill' && st.ticks[r.field] !== false) || ((r.action === 'replace?' || r.action === 'review') && st.ticks[r.field]) || (r.action === 'choose' && st.chosen[r.field] != null); }).length : 0;
  var word = ctx.save ? 'Save' : 'Fill';
  var btn = !review ? '' : ctx.readOnly ? '<div class="lk-note">Only the band\'s members can save song details.</div>'
    : '<button type="button" class="onb-primary lk-fill"' + (nTick && !st.saving ? '' : ' disabled') + '>' + (st.saving ? 'Saving…' : nTick ? word + ' ' + nTick + ' ticked detail' + (nTick === 1 ? '' : 's') : 'Nothing ticked') + '</button>';
  host.innerHTML = '<div class="lk-panel" data-state="' + (st.saved ? 'saved' : 'done') + '" data-mode="' + ctx.mode + '">' + head + _ootLkSavedHtml(st) + rt + '<div class="lk-rows">' + html + '</div>' + btn + _ootLkCredit(st.res) + '</div>';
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
    ['si-yt', det.yt || s.yt], ['si-lyrics', det.lyrics || s.lyrics], ['si-discog', det.discog || s.discog], ['si-practice', det.practice || s.practice]];
  return pairs.filter(function(p){ var el = document.getElementById(p[0]); if(!el) return false; var v = t(el.value); if(p[0] === 'si-bpm' && v === '0') v = ''; return p[0].indexOf('title') > 0 || p[0].indexOf('artist') > 0 ? v.toLowerCase() !== t(p[1]).toLowerCase() : v !== t(p[1]); }).map(function(p){ return p[0]; });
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
      var sum = document.querySelector('#si-body .sd-summary');
      if(sum) try { sum.replaceWith(_ootSongSummary(s, det)); } catch(e){}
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
  if(!wrap){ wrap = document.createElement('div'); wrap.id = 'si-lyrfind'; wrap.className = 'lk-panel'; var sum = body.querySelector('.sd-summary'); body.insertBefore(wrap, sum ? sum.nextSibling : body.firstChild); }
  var title = String((_ootSiField('title') || {}).value || s.title || '').trim(), artist = String((_ootSiField('artist') || {}).value || s.artist || '').trim();
  var sid = editingSongId, canSave = _ootSiCanSave(), fld = _ootSiField('lyrics'), job = wrap._job = {};
  var show = function(html, state){ wrap.setAttribute('data-state', state || 'done'); wrap.innerHTML = '<div class="lk-head">LYRICS <small>for ' + _ootE(title) + (artist ? ' · ' + _ootE(artist) : '') + '</small></div>' + html; };
  var webBtn = '<button type="button" class="onb-secondary lyr-web">Search the web for lyrics</button><div class="lk-note">Found the page yourself? Copy its address from the browser, come back and paste it into Lyrics below, then Save.</div>';
  var site = function(u){ return String(u).replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, ''); };
  var fill = function(pg){
    if(!fld) return;
    fld.value = pg.url; _ootSiMeta.sources.lyrics = (pg.source && pg.source.name) || '';
    try { fld.dispatchEvent(new Event('input', { bubbles: true })); } catch(e){}
    _ootSiMeta.sources.lyrics = (pg.source && pg.source.name) || '';
  };
  var use = function(pg){
    fill(pg);
    if(!canSave){ show('<div class="lk-row" data-act="filled"><span class="lk-l">Lyrics page</span><b class="lk-v">' + _ootE(site(pg.url)) + '</b><span class="lk-why">Filled in Lyrics below · tap Save to keep it</span></div>'); toast('Lyrics link filled — tap Save to keep it', {tone:'success'}); return; }
    show('<div class="lk-saved" role="status" data-ok="true">Saving…</div>', 'busy');
    _ootSiSaveFound(sid, [{ field: 'lyrics', value: pg.url, source: pg.source, onlyIfBlank: true }], null).then(function(out){
      if(wrap._job !== job) return;
      show(_ootLkSavedHtml({ saved: out }) + (out.saved.length ? '<div class="lk-row" data-act="filled"><span class="lk-l">Lyrics page</span>' + _ootLkVal('lyrics', pg.url) + '<span class="lk-why">✓ Saved · ' + _ootLkFrom('lyrics', pg.source) + '</span></div>' : ''), out.saved.length ? 'saved' : 'done');
      _ootSiSavedToast(title, out);
    }, function(e){ if(wrap._job === job) show('<div class="lk-saved" role="status" data-ok="false">Not saved — ' + _ootE(_ootSiSaveWhy(e)) + '</div>', 'err'); });
  };
  var wire = function(pages){
    wrap.querySelectorAll('.lyr-use').forEach(function(b){ b.onclick = function(){ var pg = pages[+b.getAttribute('data-i')]; if(pg) use(pg); }; });
    var w = wrap.querySelector('.lyr-web'); if(w) w.onclick = function(){ _openExternalUrl(_songResourceSearchUrl('lyrics', s, det), ret); };
  };
  if(!title){ show('<div class="lk-note">Type the title first.</div>' + webBtn); wire([]); return; }
  show('<div class="lk-busy" role="status">Looking for this song\'s lyrics page…</div>', 'busy');
  try { wrap.scrollIntoView({ block: 'nearest' }); } catch(e){}
  _ootLkSuggest({ title: title, artist: artist, lyricsOnly: true }).then(function(res){
    if(wrap._job !== job || String(editingSongId) !== String(sid)) return;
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
  }, function(){ if(wrap._job === job){ show('<div class="lk-note">Couldn\'t look for lyrics just now.</div>' + webBtn); wire([]); } });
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
  }, function(){ if(_ootSiOne === st){ st.busy = false; st.err = 'Couldn\'t look the song up just now.'; _ootLkRender(wrap, st, ctx); } });
}
