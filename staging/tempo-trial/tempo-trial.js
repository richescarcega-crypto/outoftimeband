// The tempo trial page (test site only): GetSongBPM beside Deezer beside the musician's own taps. Saved on this phone only.
(function () {
  'use strict';
  var T = window.TEMPO_TRIAL || {}, SAVE = 'oot.tempotrial', rows = {}, user = null, running = false, $ = function (id) { return document.getElementById(id); };
  try { rows = JSON.parse(localStorage.getItem(SAVE) || '{}') || {}; } catch (e) {}
  function save() { try { localStorage.setItem(SAVE, JSON.stringify(rows)); } catch (e) {} }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function note(t) { $('note').textContent = t || ''; }
  function row(i) { return rows[i] = rows[i] || {}; }
  /** 'right' (within 3%), 'half' (right at half or double time), 'off', or '' when there is nothing to compare. */
  function verdict(bpm, tap) {
    if (!bpm || !tap) return '';
    var near = function (x) { return Math.abs(x - tap) <= Math.max(2, tap * 0.03); };
    return near(bpm) ? 'right' : near(bpm * 2) || near(bpm / 2) ? 'half' : 'off';
  }
  var SAY = { right: ['good', 'matches your taps'], half: ['half', 'half or double time'], off: ['bad', 'doesn’t match'] };
  /** The tempo of a run of taps: the middle gap, so one early or late tap doesn't move it. */
  function tempoOf(times) {
    if (times.length < 8) return 0;
    var g = times.slice(1).map(function (t, i) { return t - times[i]; }).sort(function (a, b) { return a - b; }), m = g.length >> 1;
    return Math.round(60000 / (g.length % 2 ? g[m] : (g[m - 1] + g[m]) / 2));
  }
  var WHY = { 'no-match': 'Song not found', 'no-tempo': 'No tempo listed', busy: 'Busy; look up again later', key: 'The key was refused', 'not-configured': 'Waiting for the key', 'sign-in': 'Sign in again', getsongbpm: 'Didn’t answer', fail: 'Didn’t answer', several: 'Lists different tempos' };
  function box(name, v, tap) {
    var b = el('div', 'v'); b.appendChild(el('small', '', name));
    if (!v) { b.appendChild(el('span', 'sub', 'Not looked up yet')); return b; }
    if (!v.bpm) { b.appendChild(el('strong', '', 'None')); b.appendChild(el('span', 'sub', WHY[v.why] || WHY.fail)); return b; }
    b.appendChild(el('strong', '', v.bpm + ' BPM'));
    var s = SAY[verdict(v.bpm, tap)]; if (s) b.appendChild(el('span', 'sub ' + s[0], s[1]));
    if (v.key) b.appendChild(el('span', 'sub', 'Key ' + v.key + (v.time ? ' · ' + v.time + ' (beta)' : '')));
    if (v.title) b.appendChild(el('span', 'sub', v.title + ' · ' + v.artist));
    if (v.others && v.others.length) b.appendChild(el('span', 'sub', 'Also listed at ' + v.others.join(', ')));
    return b;
  }
  function draw(i) {
    var s = T.songs[i], r = rows[i] || {}, c = $('s' + i), vals = c.querySelector('.vals');
    vals.textContent = ''; vals.appendChild(box('GetSongBPM', r.g, r.tap)); vals.appendChild(box('Deezer', r.d, r.tap));
    var t = el('div', 'v'); t.appendChild(el('small', '', 'Your taps')); t.appendChild(r.tap ? el('strong', '', r.tap + ' BPM') : el('span', 'sub', 'Tap 8 beats or more')); vals.appendChild(t);
    c.querySelector('.wrong').setAttribute('aria-pressed', r.wrong ? 'true' : 'false'); sum();
    return s;
  }
  function count(k) {
    var o = { asked: 0, found: 0, wrong: 0, tapped: 0, right: 0, half: 0, off: 0, ms: 0 };
    T.songs.forEach(function (s, i) {
      var r = rows[i] || {}, v = r[k]; if (!v) return; o.asked++; o.ms += v.ms || 0; if (k === 'g' && r.wrong) o.wrong++;
      if (v.bpm) { o.found++; var d = verdict(v.bpm, r.tap); if (d) { o.tapped++; o[d]++; } }
    });
    return o;
  }
  function line(name, o) { return name + ': found ' + o.found + ' of ' + o.asked + '. Checked against your taps: ' + o.tapped + ' (' + o.right + ' match, ' + o.half + ' half or double time, ' + o.off + ' don’t match).' + (o.asked ? ' About ' + (o.ms / o.asked / 1000).toFixed(1) + ' seconds each.' : ''); }
  function sum() { var g = count('g'), d = count('d'), b = $('sum'); b.textContent = ''; if (!g.asked && !d.asked) return; b.appendChild(el('div', '', line('GetSongBPM', g) + (g.wrong ? ' Marked as the wrong song: ' + g.wrong + '.' : ''))); b.appendChild(el('div', '', line('Deezer', d))); }
  function get(url, path, s) {
    var t0 = Date.now();
    return user.getIdToken().then(function (tok) {
      return fetch(url.replace(/\/+$/, '') + path + '?title=' + encodeURIComponent(s[1]) + '&artist=' + encodeURIComponent(s[2]), { headers: { Authorization: 'Bearer ' + tok } });
    }).then(function (r) { return r.json(); }).then(function (j) {
      return j.ok && j.found ? { bpm: j.bpm, key: j.key || '', time: j.time || '', title: j.title || '', artist: j.artist || '', others: j.others || [], ms: Date.now() - t0 } : { why: j.why || j.error || 'fail', ms: Date.now() - t0 };
    }).catch(function () { return { why: 'fail', ms: Date.now() - t0 }; });
  }
  function run() {
    if (running) return; running = true; $('run').disabled = true;
    var next = 0, done = 0, n = T.songs.length;
    (function step() {   // two songs at a time: kind to both services
      if (next >= n) return; var i = next++;
      Promise.all([T.tempoUrl ? get(T.tempoUrl, '/tempo', T.songs[i]) : null, T.deezerUrl ? get(T.deezerUrl, '/bpm', T.songs[i]) : null]).then(function (x) {
        var r = row(i); if (x[0]) r.g = x[0]; if (x[1]) r.d = x[1]; save(); draw(i); done++;
        note(done < n ? 'Looked up ' + done + ' of ' + n + '…' : 'All ' + n + ' looked up.' + (T.tempoUrl ? '' : ' GetSongBPM is waiting for its key.'));
        if (done === n) { running = false; $('run').disabled = false; } else step();
      });
      if (i === 0) step();
    })();
  }
  function results() {
    var out = ['Tempo trial, ' + new Date().toLocaleDateString('en-US'), line('GetSongBPM', count('g')), 'Marked as the wrong song: ' + count('g').wrong, line('Deezer', count('d')), '', ['Kind', 'Song', 'Artist', 'Your taps', 'GetSongBPM', 'Result', 'Key', 'Time', 'Matched song', 'Wrong song', 'Deezer', 'Result'].join('\t')];
    T.songs.forEach(function (s, i) {
      var r = rows[i] || {}, g = r.g || {}, d = r.d || {};
      out.push([s[0], s[1], s[2], r.tap || '', g.bpm || g.why || '', verdict(g.bpm, r.tap), g.key || '', g.time || '', g.title ? g.title + ' / ' + g.artist : '', r.wrong ? 'yes' : '', d.bpm || d.why || '', verdict(d.bpm, r.tap)].join('\t'));
    });
    return out.join('\n');
  }
  var kind = '';
  T.songs.forEach(function (s, i) {
    if (s[0] !== kind) { kind = s[0]; $('list').appendChild(el('h2', '', kind)); }
    var c = el('div', 'song'); c.id = 's' + i; c.appendChild(el('b', '', s[1])); c.appendChild(el('div', 'by', s[2])); c.appendChild(el('div', 'vals'));
    var a = el('div', 'row'), tap = el('button', 'tap', 'Tap the beat'), times = [];
    tap.type = 'button';
    tap.addEventListener('pointerdown', function () {
      var now = performance.now(); if (times.length && now - times[times.length - 1] > 3000) times = [];
      times.push(now); var b = tempoOf(times); tap.textContent = b ? b + ' BPM' : 'Tap… ' + times.length + ' of 8'; if (b) { row(i).tap = b; save(); draw(i); }
    });
    var wrong = el('button', 'wrong', 'Wrong song'); wrong.type = 'button'; wrong.onclick = function () { row(i).wrong = !row(i).wrong; save(); draw(i); };
    var l = el('a', '', 'Listen ↗'); l.href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(s[1] + ' ' + s[2]); l.target = '_blank'; l.rel = 'noopener';
    a.appendChild(tap); a.appendChild(wrong); a.appendChild(l); c.appendChild(a); $('list').appendChild(c); draw(i);
  });
  $('run').onclick = run;
  $('copy').onclick = function () { navigator.clipboard.writeText(results()).then(function () { note('Results copied.'); }, function () { note('Copying didn’t work on this phone.'); }); };
  var sure = false; $('clear').onclick = function () { if (!sure) { sure = true; $('clear').textContent = 'Tap again to erase'; setTimeout(function () { sure = false; $('clear').textContent = 'Start over'; }, 4000); return; } rows = {}; save(); location.reload(); };
  window.TEMPO_TRIAL_TEST = { verdict: verdict, tempoOf: tempoOf, results: results };
  firebase.auth().onAuthStateChanged(function (u) {
    user = u; $('run').disabled = !u || running;
    note(!u ? 'Sign in to the test site first, then come back to this page.' : T.tempoUrl ? '' : 'GetSongBPM is waiting for its key. Deezer can be looked up now.');
  });
})();
