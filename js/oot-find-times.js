/**
 * Setlist → Find missing times (moved out of index.html; Rich, Dec 8: it found nothing for songs with no recording linked).
 *
 *   1. Songs with a linked recording: its length, in one request (as before).
 *   2. Songs still without a time (no recording, or the recording has no length): looked up online the same way as
 *      Find details (MusicBrainz's studio recording; when it has no single answer, the official audio on YouTube). One clear match is saved. Several versions are offered as
 *      buttons, the earliest and most common first, and the one tapped is saved. Nothing found: Open song / Type time.
 *
 * Every time found is saved on the library song (as before), so the setlist total and every other setlist update.
 * Every found row says where its time came from (TIMES-SRC, Rich Dec 8: times from a song's own YouTube link had none).
 * Uses the app's globals: library, songDetails, _ootRecLenFetch, _ootLkSuggest, _saveLibrarySong, _ootSongDetailsWrite, …
 */
var _OOT_FT_REC = 'from the song\'s YouTube link';
function _ootFindMissingTimes(sl){
  var rows = (sl.songs || []).filter(function(sg){ return !_ootIsBreak(sg) && !_ootSetSongSecs(sg); }).map(function(sg){
    var libS = (sg.libId != null && library.find(function(l){ return String(l.id) === String(sg.libId); })) || null;
    var det = libS ? (songDetails[String(libS.id)] || {}) : {};
    var link = det.yt || (libS && libS.yt) || '';
    return { sg: sg, libS: libS, title: libS ? libS.title : (sg.t || 'Untitled song'), artist: libS ? (libS.artist || '') : '', vid: libS ? _ootYtIdOf(link) : '', dur: '', from: '', opts: null, note: '' };
  });
  var ov = document.getElementById('oot-findtimes');
  if(!ov){ ov = document.createElement('div'); ov.id = 'oot-findtimes'; ov.className = 'oot-sheet-ov'; ov.onclick = function(e){ if(e.target === ov) ov.remove(); }; document.body.appendChild(ov); }
  if(!document.getElementById('oot-ft-style')){
    var st = document.createElement('style'); st.id = 'oot-ft-style';
    st.textContent = '#oot-findtimes .ft-vers{flex-wrap:wrap;justify-content:flex-end;max-width:62%}#oot-findtimes .ft-choose small{max-width:100%}#oot-findtimes .ft-pick b{display:block;font-size:13px}#oot-findtimes .ft-pick span{display:block;font-size:10.5px;opacity:.85;max-width:150px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}';
    document.head.appendChild(st);
  }
  var why = '';
  var save = function(r, du, from){
    r.dur = du; r.from = from; r.opts = null;
    var det = Object.assign({}, songDetails[String(r.libS.id)] || {}, { dur: du });
    r.libS.dur = du;
    try { _saveLibrarySong(r.libS); } catch(e){}
    _ootSongDetailsWrite(r.libS.id, det);
    songDetails[String(r.libS.id)] = det;
  };
  var reason = function(r){
    if(!r.libS) return 'not in Songs — type its time';
    if(r.note) return r.note;
    return !r.vid ? 'no recording linked' : why === 'nokey' ? 'recording lengths aren\'t set up here' : why === 'fail' ? 'couldn\'t reach YouTube' : 'its recording has no length';
  };
  var draw = function(state, msg){
    var got = rows.filter(function(r){ return r.dur; });
    var choose = rows.filter(function(r){ return !r.dur && r.opts; });
    var left = rows.filter(function(r){ return !r.dur && !r.opts; });
    var fromRec = got.filter(function(r){ return r.from === _OOT_FT_REC; }).length, online = got.length - fromRec;
    ov.innerHTML = '<div class="onb-card oot-sheet-card ft-card" role="dialog" aria-label="Find missing times"><div style="display:flex;align-items:center;gap:8px"><div class="onb-brand" style="flex:1;margin:0">FIND MISSING TIMES</div>' + _ootCloseBtn('ft-close') + '</div>' +
      (state === 'busy' ? '<p class="onb-muted ft-sum" role="status">' + _ootE(msg) + '</p>'
        : '<p class="ft-sum" role="status"><b>Found ' + got.length + ' of ' + rows.length + '</b> from the songs\' recordings' + (online ? ' and online' : '') + (got.length ? ' and saved them.' : '.') +
            (choose.length ? ' ' + choose.length + ' ha' + (choose.length === 1 ? 's' : 've') + ' more than one version: tap the one you play.' : '') +
            (left.length ? ' ' + left.length + ' still need' + (left.length === 1 ? 's' : '') + ' a time.' : '') + '</p>' +
          (got.length ? '<div class="ft-group"><div class="ft-h">FOUND</div>' + got.map(function(r){ return '<div class="ft-row ft-found"><span>' + _ootE(r.title) + '<small>' + _ootE(r.from) + '</small></span><b>' + _ootE(r.dur) + '</b></div>'; }).join('') + '</div>' : '') +
          (choose.length ? '<div class="ft-group"><div class="ft-h">CHOOSE THE VERSION YOU PLAY</div>' + choose.map(function(r){
            return '<div class="ft-row ft-choose" data-sg="' + _ootE(r.sg.id) + '"><span>' + _ootE(r.title) + '<small>From MusicBrainz · earliest and most common first</small></span><span class="ft-acts ft-vers">' +
              r.opts.map(function(o, i){ return '<button type="button" class="ft-pick" data-i="' + i + '" aria-label="' + _ootE(o.len + ', ' + o.release) + '"><b>' + _ootE(o.len) + '</b><span>' + _ootE(o.release) + '</span></button>'; }).join('') +
              '<button type="button" class="ft-type">Type time</button></span></div>';
          }).join('') + '</div>' : '') +
          (left.length ? '<div class="ft-group"><div class="ft-h">STILL NEED A TIME</div>' + left.map(function(r){ return '<div class="ft-row ft-left" data-sg="' + _ootE(r.sg.id) + '"><span>' + _ootE(r.title) + '<small>' + _ootE(reason(r)) + '</small></span><span class="ft-acts">' + (r.libS ? '<button type="button" class="ft-open">Open song</button>' : '') + '<button type="button" class="ft-type">Type time</button></span></div>'; }).join('') + '</div>' : '') +
          (why === 'fail' ? '<button type="button" class="onb-secondary ft-retry">Try again</button>' : '') +
          '<p class="onb-muted ft-note">A song without a time still counts in the setlist total as untimed.' + '</p>') + '</div>';
    ov.querySelector('.ft-close').onclick = function(){ ov.remove(); };
    var rt = ov.querySelector('.ft-retry'); if(rt) rt.onclick = run;
    ov.querySelectorAll('.ft-left, .ft-choose').forEach(function(el){
      var r = rows.find(function(x){ return String(x.sg.id) === el.getAttribute('data-sg'); }); if(!r) return;
      var o = el.querySelector('.ft-open'); if(o) o.onclick = function(){ ov.remove(); _ootOpenSong(r.libS.id, 'setlist'); };
      el.querySelector('.ft-type').onclick = function(){ ov.remove(); _ootAddSongLength(sl, r.sg.id); };
      el.querySelectorAll('.ft-pick').forEach(function(b){
        b.onclick = function(){
          var op = r.opts[+b.getAttribute('data-i')]; if(!op) return;
          save(r, op.len, 'from MusicBrainz · you chose ' + op.release);
          draw('done');
          try { rSets(); } catch(e){}
        };
      });
    });
  };
  // Step 2: the songs still without a time, one at a time (MusicBrainz asks for about one request a second).
  var online = function(){
    var todo = rows.filter(function(r){ return !r.dur && r.libS && String(r.title || '').trim(); });
    var i = 0;
    var next = function(){
      if(!document.body.contains(ov)) return;
      if(i >= todo.length){ draw('done'); try { rSets(); } catch(e){} return; }
      var r = todo[i++];
      draw('busy', 'Looking up ' + r.title + ' online (' + i + ' of ' + todo.length + ')…');
      _ootLkSuggest({ title: r.title, artist: r.artist, skipLyrics: true }).then(function(res){
        var d = res && res.fields && res.fields.dur;
        if(d && d.state === 'found' && d.value) save(r, d.value, d.source && d.source.name === 'YouTube' ? 'from ' + (String(d.note || '').replace(/^Length of /, '') || 'YouTube') : 'from MusicBrainz' + (d.note ? ' · ' + d.note : ''));
        else if(d && d.state === 'ambiguous' && d.options && d.options.length){
          r.opts = d.options.map(function(o){ return { len: o.value, release: String(o.label || '').replace(/^[^·]*·\s*/, '') }; }).filter(function(o){ return o.len; });
          if(!r.opts.length) r.opts = null;
        } else if(d && d.note) r.note = (r.vid ? 'its recording has no length; ' : 'no recording linked; ') + d.note;
      }, function(){ r.note = (r.vid ? 'its recording has no length' : 'no recording linked') + '; couldn\'t look it up online'; }).then(next);
    };
    next();
  };
  var run = function(){
    why = '';
    rows.forEach(function(r){ if(!r.dur){ r.note = ''; r.opts = null; } });
    var ids = rows.filter(function(r){ return !r.dur; }).map(function(r){ return r.vid; }).filter(Boolean);
    draw('busy', 'Checking ' + ids.length + ' linked recording' + (ids.length === 1 ? '' : 's') + '…');
    (ids.length ? _ootRecLenFetch(ids) : Promise.resolve({})).then(function(m){
      rows.forEach(function(r){ var du = m[r.vid]; if(du && r.libS && !r.dur) save(r, du, _OOT_FT_REC); });
    }, function(w){ why = w === 'nokey' ? 'nokey' : 'fail'; }).then(function(){
      try { rSets(); } catch(e){}
      online();
    });
  };
  if(!rows.length){ toast('Every song in this setlist has a time.', {tone:'info'}); ov.remove(); return; }
  run();
}
