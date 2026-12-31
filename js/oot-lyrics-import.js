/**
 * Songs ⋮ → Import lyrics files (LYR-FOLDER, Rich Dec 25). He keeps a folder of lyrics files, one per song, copied
 * from lyrics sites into Notepad (sometimes ChordPro, and other musicians use Word or PDF): "can I just point the app
 * at that folder, have it imported and identify each with a song?"
 *
 *  - Computer: choose the whole folder. Phone: choose several files at once.
 *  - .txt .text (plain words, through the paste-and-split), .cho .chopro .chordpro .pro .crd (and a .txt with
 *    ChordPro in it: through the ChordPro reader), .docx (Word), .pdf (its text; PDF.js is loaded only now), .rtf, and a
 *    spreadsheet (.csv, Excel .xlsx: a row per song under Title / Artist / Lyrics, or one song with a line per row).
 *    An old .doc, a picture-only PDF, an empty or unreadable file is listed with what to do, and skipped.
 *  - Each file is matched to a song by its ChordPro title, else its name (js/oot-lyrics-files.js: forgiving about
 *    case, punctuation, "the", "&"/"and" and small typos; the artist breaks ties).
 *  - A review before anything is saved: ✓ Matched to <song> (change it), ? Pick a song, + Add as a new song, Skip.
 *    A song that already has lyrics asks "Replace current lyrics?" (off: its lyrics are kept). The first lines show.
 *  - One Import button, progress, and an honest finish ("Imported 47 · 2 skipped · 1 needs a song"). A file too big
 *    for the lyrics rule (20,000 characters, 80 parts) is flagged, never cut.
 * Nothing is fetched from the internet: the words are the band's own files. SAFE-TEXT: file text goes in through
 * textContent and input values only.
 */
(function (root) {
  'use strict';
  var L = root.OOT_LYRICS, F = root.OOT_LYRICS_FILES;
  var MAX_FILES = 300;
  var KINDS_OR = 'PDF, Word (.docx), plain text (.txt), a spreadsheet (.xlsx or .csv), .rtf or ChordPro';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, aria) { var b = el('button', cls, text); b.type = 'button'; if (aria) b.setAttribute('aria-label', aria); return b; }
  function toast(t, tone) { try { root.toast(t, { tone: tone || 'info' }); } catch (e) {} }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function lib() { return (root.library || []).filter(function (s) { return s && s.title; }); }
  function songById(id) { return lib().find(function (s) { return String(s.id) === String(id); }) || null; }
  function canEdit() { try { return root._ootCan ? root._ootCan('library.create') : true; } catch (e) { return false; } }

  function css() {
    if (document.getElementById('oot-lyrimp-css')) return;
    var s = document.createElement('style'); s.id = 'oot-lyrimp-css';
    s.textContent = [
      '#oot-lyrimp .oot-sheet-card{max-width:640px}',
      '#oot-lyrimp .li-pick{display:flex;flex-direction:column;gap:8px;margin-top:12px}',
      '#oot-lyrimp .li-pick button{margin:0}',
      '#oot-lyrimp .li-kinds{font-size:13px;color:var(--sh-muted,#d8e4f8);margin-top:8px;line-height:1.4}',
      '#oot-lyrimp .li-sum{font-size:14px;color:var(--sh-value,#fff);margin:10px 0 4px;line-height:1.4}',
      '#oot-lyrimp .li-list{display:flex;flex-direction:column;gap:10px;margin-top:8px}',
      '#oot-lyrimp .li-row{border:1.5px solid var(--sh-secondary-line,#5b7fb6);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:6px}',
      '#oot-lyrimp .li-row.li-off{opacity:.8;border-style:dashed}',
      '#oot-lyrimp .li-file{font-size:12.5px;color:var(--sh-muted,#d8e4f8);overflow-wrap:anywhere}',
      '#oot-lyrimp .li-st{font-size:16px;font-weight:700;color:var(--sh-value,#fff);line-height:1.3;overflow-wrap:anywhere}',
      '#oot-lyrimp .li-st.ok{color:var(--sh-good,#3ddc84)}',
      '#oot-lyrimp .li-st.ask{color:var(--sh-label,#f5c518)}',
      '#oot-lyrimp .li-st.bad{color:var(--sh-bad,#ff7180)}',
      'body.light #oot-lyrimp .li-st.ok{color:#0b6b33}body.light #oot-lyrimp .li-st.ask{color:#8a5a00}body.light #oot-lyrimp .li-st.bad{color:#a3271b}',
      '#oot-lyrimp .li-why{font-size:13.5px;color:var(--sh-value,#fff);line-height:1.4}',
      '#oot-lyrimp .li-song{width:100%;min-height:44px;font-size:16px;box-sizing:border-box}',
      '#oot-lyrimp .li-new{width:100%;min-height:44px;font-size:16px;box-sizing:border-box}',
      '#oot-lyrimp .li-acts{display:flex;gap:8px;flex-wrap:wrap}',
      '#oot-lyrimp .li-acts button{flex:1 1 140px;min-height:44px;margin:0;border-radius:12px;border:1.5px solid var(--sh-secondary-line,#5b7fb6);background:transparent;color:var(--sh-secondary-ink,#e6f0ff);font:600 14.5px "Exo 2",sans-serif;cursor:pointer}',
      '#oot-lyrimp .li-rep{display:flex;align-items:center;gap:10px;min-height:44px;font-size:14.5px;color:var(--sh-value,#fff);padding:4px 8px;border-radius:10px;background:rgba(245,197,24,.12);border:1px solid rgba(245,197,24,.5)}',
      '#oot-lyrimp .li-rep input{width:24px;height:24px;flex:0 0 auto}',
      '#oot-lyrimp .li-rep small{display:block;color:var(--sh-muted,#d8e4f8);font-size:12.5px}',
      '#oot-lyrimp .li-prev{font-size:14px;line-height:1.4;color:var(--sh-muted,#d8e4f8);font-style:italic;border-left:3px solid var(--sh-label,#f5c518);padding-left:8px;white-space:pre-wrap;overflow-wrap:anywhere}',
      '#oot-lyrimp .li-prev b{font-style:normal;font-weight:600;color:var(--sh-value,#fff);display:block;font-size:12.5px;letter-spacing:.3px}',
      '#oot-lyrimp .li-left{font-size:14px;line-height:1.4;color:var(--sh-value,#fff);overflow-wrap:anywhere}#oot-lyrimp .li-left b{display:block;font-weight:600}',
      '#oot-lyrimp .li-group{font-family:"Russo One",sans-serif;font-size:11px;letter-spacing:1.5px;color:var(--sh-label,#f5c518);text-transform:uppercase;margin:14px 0 0}',
      '#oot-lyrimp .li-foot{position:sticky;bottom:-20px;margin:12px -20px -20px;padding:2px 20px 16px;background:var(--sh-bg,#0d2050);border-top:1px solid var(--sh-line,#344862);display:flex;flex-direction:column;z-index:1;border-radius:0 0 18px 18px}',
      '#oot-lyrimp .li-prog{font-size:14px;color:var(--sh-value,#fff);min-height:1.2em}',
      '#oot-lyrimp .li-bar{height:6px;border-radius:3px;background:rgba(138,168,214,.25);overflow:hidden}',
      '#oot-lyrimp .li-bar i{display:block;height:100%;width:0;background:var(--sh-label,#f5c518);transition:width .2s}',
      '#oot-lyrimp .li-done{font-size:17px;font-weight:700;color:var(--sh-value,#fff);margin-top:12px;line-height:1.35}',
      '#oot-lyrimp .li-done-list{font-size:14px;color:var(--sh-value,#fff);margin:8px 0 0;padding-left:18px;line-height:1.45}',
      '@media (min-width:760px){#oot-lyrimp .li-list{display:grid;grid-template-columns:1fr 1fr;align-items:start}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ── Reading files ───────────────────────────────────────────────────────────────────────────────────────
  function bytesOf(f) {
    if (f.arrayBuffer) return f.arrayBuffer();
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; r.readAsArrayBuffer(f); });
  }
  var pdfjs = null;
  function loadPdf() {
    if (pdfjs) return pdfjs;
    var base = document.baseURI || location.href;
    var url = new URL('js/vendor/pdfjs/pdf.min.mjs', base).href, worker = new URL('js/vendor/pdfjs/pdf.worker.min.mjs', base).href;
    // A module import, only when a PDF is chosen (the app's start-up never loads PDF.js).
    pdfjs = import(url).then(function (m) { m.GlobalWorkerOptions.workerSrc = worker; return m; });
    pdfjs.catch(function () { pdfjs = null; });
    return pdfjs;
  }
  function pdfPages(buf) {
    return loadPdf().then(function (P) {
      return P.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, enableXfa: false }).promise.then(function (doc) {
        var n = Math.min(doc.numPages, 40), pages = [], chain = Promise.resolve();
        for (var i = 1; i <= n; i++) (function (k) {
          chain = chain.then(function () { return doc.getPage(k); }).then(function (pg) {
            var vw = pg.getViewport({ scale: 1 }).width;
            return pg.getTextContent().then(function (tc) {
              pages.push({ width: vw, items: tc.items.map(function (it) { var t = it.transform || [1, 0, 0, 1, 0, 0]; return { str: it.str, x: t[4], y: t[5], w: it.width, h: it.height || Math.hypot(t[2], t[3]) }; }) });
            });
          });
        })(i);
        return chain.then(function () { try { doc.destroy(); } catch (e) {} return pages; });
      });
    });
  }
  /** A file → { items: [{ title, artist, parts, meta, chordPro, text }] } or { bad: 'what to do' }. One song's Import a lyrics
   *  file (js/oot-lyrics-ui.js) reads its file here too, so both take the same kinds. */
  function readOne(f) {
    var kind = F.kindOf(f.name);
    if (!kind) return Promise.resolve({ bad: 'Not a lyrics file the app reads. Use ' + KINDS_OR + '.' });
    if (kind === 'doc') return Promise.resolve({ bad: 'This is an old Word file (.doc). Open it in Word and save it as .docx or .txt, then try again.' });
    if (kind === 'sheet') return Promise.resolve({ bad: 'Save this spreadsheet as Excel (.xlsx) or CSV (.csv) first, then try again.' });
    if (kind === 'word') return Promise.resolve({ bad: 'Save or export this as Word (.docx) or PDF first, then try again.' });
    if (f.size > 5 * 1024 * 1024) return Promise.resolve({ bad: 'Too big to be one song\'s lyrics (' + Math.round(f.size / 1048576) + ' MB).' });
    if (!f.size) return Promise.resolve({ bad: 'The file is empty.' });
    return bytesOf(f).then(function (buf) {
      if (kind === 'text' || kind === 'chordpro') return { items: F.fromText(f.name, F.decode(buf)) };
      if (kind === 'rtf') return { items: F.fromText(f.name.replace(/\.rtf$/i, '.txt'), F.rtfText(F.decode(buf))) };
      if (kind === 'csv') return F.fromRows(f.name, F.csvRows(F.decode(buf)));
      if (kind === 'xlsx') {
        return Promise.all([F.unzipEntry(buf, 'xl/worksheets/sheet1.xml'), F.unzipEntry(buf, 'xl/sharedStrings.xml')]).then(function (x) {
          if (!x[0]) return { bad: 'This spreadsheet couldn\'t be opened. Save it as CSV (.csv) and try again.' };
          return F.fromRows(f.name, F.xlsxRows(F.decode(x[0]), x[1] ? F.decode(x[1]) : ''));
        }, function () { return { bad: 'This browser can\'t open Excel files. Save it as CSV (.csv) and try again.' }; });
      }
      if (kind === 'docx') {
        return F.unzipEntry(buf, 'word/document.xml').then(function (x) {
          if (!x) return { bad: 'This Word file couldn\'t be opened. Save it again as .docx or .txt and try again.' };
          var d = F.docxText(F.decode(x));
          var items = F.fromText(f.name.replace(/\.docx$/i, '.txt'), d.text);
          if (d.title && items[0] && !items[0].title) items[0].title = d.title;
          return { items: items };
        }, function () { return { bad: 'This browser can\'t open Word files. Save it as .txt and try again.' }; });
      }
      // PDF: its text, line by line from where the words sit. A scan (pictures of words) has no text to read.
      return pdfPages(buf).then(function (pages) {
        var r = F.pdfText(pages);
        if (r.chars < 12) return { bad: 'This PDF is a photo of the words, so the app can\'t read it. Paste the words instead.', picture: true };
        return { items: F.fromText(f.name.replace(/\.pdf$/i, '.txt'), r.text) };
      }, function (err) {
        if (err && /password/i.test(String(err.name || err.message))) return { bad: 'This PDF has a password. Save a copy without one, or paste the words instead.' };
        if (err && /import|module|fetch|load/i.test(String(err.message || err))) return { bad: 'The PDF reader couldn\'t load (no signal?). Try again with a connection.' };
        return { bad: 'This PDF couldn\'t be read. Paste the words instead.' };
      });
    }, function () { return { bad: 'The file couldn\'t be read.' }; });
  }

  // ── The sheet ───────────────────────────────────────────────────────────────────────────────────────────
  function open() {
    css();
    if (!L || !F || !canEdit()) return null;
    var old = document.getElementById('oot-lyrimp'); if (old) old.remove();
    var ov = el('div', 'oot-sheet-ov'); ov.id = 'oot-lyrimp'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Import lyrics files');
    var card = el('div', 'onb-card oot-sheet-card');
    var head = el('div'); head.style.cssText = 'display:flex;align-items:center;gap:8px';
    var brand = el('div', 'onb-brand', 'Import lyrics files'); brand.style.cssText = 'flex:1;margin:0';
    head.appendChild(brand);
    head.insertAdjacentHTML('beforeend', root._ootCloseBtn ? root._ootCloseBtn('li-x', 'Close import lyrics') : '<button type="button" class="li-x" aria-label="Close import lyrics">✕</button>');
    card.appendChild(head);
    var body = el('div', 'li-body'); card.appendChild(body);
    ov.appendChild(card); document.body.appendChild(ov); ov.style.display = 'flex';

    var st = { rows: [], bad: [], busy: false, done: false, other: 0 };
    var folderIn = el('input'); folderIn.type = 'file'; folderIn.multiple = true; folderIn.hidden = true; folderIn.className = 'li-folder-in';
    folderIn.setAttribute('webkitdirectory', ''); folderIn.setAttribute('directory', '');
    var filesIn = el('input'); filesIn.type = 'file'; filesIn.multiple = true; filesIn.hidden = true; filesIn.className = 'li-files-in'; filesIn.accept = F.ACCEPT;
    card.appendChild(folderIn); card.appendChild(filesIn);
    var canFolder = ('webkitdirectory' in folderIn) && !!(root.matchMedia && root.matchMedia('(pointer: fine)').matches);

    function start() {
      body.textContent = '';
      body.appendChild(el('div', 'onb-muted', 'Bring in the lyrics you keep on your computer or phone: one file per song, or a spreadsheet of them. Each file is matched to a song in your list by its name (or the title inside it), and you check every match before anything is saved.'));
      var pick = el('div', 'li-pick');
      if (canFolder) {
        var fb = btn('onb-primary li-choose-folder', '📁 Choose a folder');
        fb.onclick = function () { folderIn.click(); };
        pick.appendChild(fb);
      }
      var fl = btn(canFolder ? 'onb-secondary li-choose-files' : 'onb-primary li-choose-files', canFolder ? '📄 Or choose files' : '📄 Choose files');
      fl.onclick = function () { filesIn.click(); };
      pick.appendChild(fl);
      body.appendChild(pick);
      body.appendChild(el('div', 'li-kinds', 'Works with ' + KINDS_OR + '. In a spreadsheet, put each song on its own row, with the headings Title, Artist and Lyrics. ' +
        (canFolder ? 'On a phone, choose several files at once.' : 'Tap and hold to choose several files at once.') + ' Lyrics stay private to your band.'));
    }
    function take(input) {
      var all = Array.prototype.slice.call(input.files || []);
      try { input.value = ''; } catch (e) {}
      var seen = all.filter(function (f) { return !/(^|\/)\./.test(f.webkitRelativePath || f.name); });   // hidden files (.DS_Store) aren't mentioned
      var files = seen.filter(function (f) { return F.kindOf(f.name); });
      st.other = seen.length - files.length;
      if (!files.length) { toast(all.length ? 'No lyrics files in there. Use ' + KINDS_OR + '.' : 'No files chosen', 'error'); return; }
      if (files.length > MAX_FILES) { toast('That\'s ' + files.length + ' files. Choose up to ' + MAX_FILES + ' at a time.', 'error'); return; }
      files.sort(function (a, b) { return String(a.webkitRelativePath || a.name).localeCompare(String(b.webkitRelativePath || b.name)); });
      readAll(files);
    }
    folderIn.onchange = function () { take(folderIn); };
    filesIn.onchange = function () { take(filesIn); };

    function readAll(files) {
      body.textContent = '';
      var prog = el('div', 'li-prog', 'Reading ' + plural(files.length, 'file') + '…'), bar = el('div', 'li-bar'), fill = el('i');
      bar.appendChild(fill); body.appendChild(prog); body.appendChild(bar);
      st.rows = []; st.bad = [];
      var done = 0, chain = Promise.resolve();
      files.forEach(function (f) {
        chain = chain.then(function () { return readOne(f); }).then(function (r) {
          done++; prog.textContent = 'Reading ' + done + ' of ' + files.length + '…'; fill.style.width = Math.round(done / files.length * 100) + '%';
          if (r.bad) { st.bad.push({ name: f.name, why: r.bad }); return; }
          var items = (r.items || []).filter(function (x) { return x.parts && x.parts.length; });
          if (!items.length) { st.bad.push({ name: f.name, why: ['No words found in it.'].concat(F.leftText([].concat.apply([], (r.items || []).map(function (x) { return x.left || []; })))).join(' ') }); return; }
          (r.items || []).forEach(function (x) { if (items.indexOf(x) < 0) st.bad.push({ name: f.name + (x.title ? ' · ' + x.title : ''), why: 'No words found in it.' }); });
          items.forEach(function (it, k) { st.rows.push(rowFor(f.name, it, items.length > 1 ? k + 1 : 0)); });
        });
      });
      chain.then(function () {
        F.assign(st.rows);
        st.rows.forEach(function (r) { if (r.clash) { r.choice = ''; r.why = 'Another file (' + r.clash + ') matches ' + (r.guess ? r.guess.title : 'this song') + ' better.'; } });
        var ids = st.rows.map(function (r) { return r.songId; }).filter(Boolean);
        return L.many(ids, 6000).then(function (have) { st.rows.forEach(function (r) { if (r.songId && have[String(r.songId)]) r.had = have[String(r.songId)]; }); });
      }).then(order, order).then(review);
    }
    /** Once, before the review: the files that need a choice first, then the songs that already have lyrics, then the
     *  sure matches, then the ones too big (they don't move while choices are made). */
    function order() {
      var rank = function (r) { return r.limit ? 3 : !r.songId ? 0 : r.had ? 1 : 2; };
      st.rows = st.rows.map(function (r, i) { return { r: r, i: i }; }).sort(function (a, b) { return rank(a.r) - rank(b.r) || a.i - b.i; }).map(function (x) { return x.r; });
    }
    function rowFor(name, it, nth) {
      var cands = F.candidates(name, { title: it.title, artist: it.artist, first: it.meta && it.meta.first });
      var m = F.match(cands, lib());
      var title = it.title || F.cleanName(name).split(/\s+[-–—]\s+/).pop();
      var r = { name: name + (nth ? ' · song ' + nth : ''), parts: it.parts, title: title, artist: it.artist || '', match: m, score: m.score,
        guess: m.guess, songId: m.sure ? String(m.song.id) : '', choice: m.sure ? String(m.song.id) : '', newTitle: title, replace: false, had: null, limit: F.limits(it.parts), chordPro: it.chordPro, left: F.leftText(it.left, it.tabs) };
      return r;
    }
    function setChoice(r, v) {
      r.choice = v; r.songId = v && v.indexOf('__') !== 0 ? v : ''; r.replace = false; r.had = null; r.clash = null; r.why = '';
      // the same song picked for two files: the earlier pick keeps it
      var other = r.songId && st.rows.find(function (x) { return x !== r && x.songId === r.songId; });
      if (other) { r.why = (songById(r.songId) || {}).title + ' is already taken by ' + other.name + '. Pick another song, or change that one first.'; r.choice = ''; r.songId = ''; }
      if (r.songId) L.get(r.songId).then(function (d) { if (r.songId && d) { r.had = d; draw(); } }, function () {});
      draw();
    }
    function fate(r) {
      if (r.limit) return 'big';
      if (r.choice === '__skip') return 'skip';
      if (r.choice === '__new') return r.newTitle.trim() ? 'new' : 'pick';
      if (!r.songId) return 'pick';
      if (r.had && !r.replace) return 'keep';
      return 'save';
    }
    function limitText(lm) {
      if (lm.why === 'text') return 'Too long for one song: ' + lm.n.toLocaleString('en-US') + ' characters (the limit is ' + lm.max.toLocaleString('en-US') + '). Is it two songs in one file? Split or trim it, then import it again.';
      if (lm.why === 'parts') return 'Too many parts for one song: ' + lm.n + ' (the limit is ' + lm.max + '). Split or trim it, then import it again.';
      if (lm.why === 'lines') return 'One part has ' + lm.n + ' lines (the limit is ' + lm.max + '). Add blank lines between the parts, then import it again.';
      if (lm.why === 'line') return 'A line is ' + lm.n + ' characters long (the limit is ' + lm.max + '). The file may have no line breaks: put each sung line on its own line, then import it again.';
      return 'No words found in it.';
    }

    var listBox = null, sumBox = null, foot = null, goBtn = null, prog = null;
    function review() {
      body.textContent = '';
      sumBox = el('div', 'li-sum'); sumBox.setAttribute('aria-live', 'polite'); body.appendChild(sumBox);
      listBox = el('div', 'li-wrap'); body.appendChild(listBox);
      foot = el('div', 'li-foot');
      prog = el('div', 'li-prog'); prog.setAttribute('aria-live', 'polite');
      goBtn = btn('onb-primary li-go', 'Import');
      var again = btn('onb-secondary li-again', 'Choose other files');
      again.onclick = function () { start(); };
      foot.appendChild(prog); foot.appendChild(goBtn); foot.appendChild(again);
      body.appendChild(foot);
      goBtn.onclick = run;
      draw();
    }
    function songSelect(r) {
      var s = el('select', 'onb-input mi li-song'); s.setAttribute('aria-label', 'Song for ' + r.name);
      var add = function (v, t) { var o = el('option', '', t); o.value = v; s.appendChild(o); };
      add('', r.choice ? 'Pick a song…' : 'Pick a song…');
      lib().slice().sort(function (a, b) { return String(a.title).localeCompare(String(b.title)); }).forEach(function (song) { add(String(song.id), song.title + (song.artist ? ' · ' + song.artist : '')); });
      add('__new', '+ Add as a new song');
      add('__skip', 'Skip this file');
      s.value = r.choice || '';
      s.onchange = function () { setChoice(r, s.value); };
      return s;
    }
    function preview(r) {
      var p = el('div', 'li-prev'), sm = L.summary(r.parts);
      p.appendChild(el('b', '', plural(sm.parts, 'part') + ' · ' + plural(sm.lines, 'line') + (r.chordPro ? ' · ChordPro' : '')));
      var first = L.lines(r.parts).filter(function (l) { return !l.inst; }).slice(0, 3).map(function (l) { return l.text; });
      p.appendChild(document.createTextNode(first.join('\n') + (sm.lines > 3 ? '\n…' : '')));
      return p;
    }
    function leftBox(list) {
      var b = el('div', 'li-left'); b.appendChild(el('b', '', 'Not brought in'));
      list.forEach(function (t) { b.appendChild(el('div', '', t)); });
      return b;
    }
    function draw() {
      if (!listBox) return;
      var keepY = card.scrollTop;
      listBox.textContent = '';
      var counts = { save: 0, new: 0, keep: 0, skip: 0, pick: 0, big: 0 };
      var list = el('div', 'li-list');
      st.rows.forEach(function (r, i) {
        var f = fate(r); counts[f]++;
        var row = el('div', 'li-row' + (f === 'skip' || f === 'big' ? ' li-off' : '')); row.setAttribute('data-i', String(i)); row.setAttribute('data-fate', f);
        row.appendChild(el('div', 'li-file', '📄 ' + r.name));
        var song = songById(r.songId);
        var stEl;
        if (f === 'big') stEl = el('div', 'li-st bad', '⚠ Too big to import');
        else if (r.choice === '__skip') stEl = el('div', 'li-st', 'Skip');
        else if (r.choice === '__new') stEl = el('div', 'li-st ok', '+ Add as a new song');
        else if (song) stEl = el('div', 'li-st ok', '✓ Matched to ' + song.title);
        else stEl = el('div', 'li-st ask', '? Pick a song');
        row.appendChild(stEl);
        if (f === 'big') { row.appendChild(el('div', 'li-why', limitText(r.limit))); row.appendChild(preview(r)); list.appendChild(row); return; }
        if (r.why) row.appendChild(el('div', 'li-why', r.why));
        if (!song && r.choice !== '__new' && r.choice !== '__skip') {
          if (r.guess && !r.why) row.appendChild(el('div', 'li-why', 'Closest in your songs: ' + r.guess.title + '. Is it that one?'));
          else if (!r.guess && !r.why) row.appendChild(el('div', 'li-why', 'No song called “' + r.title + '” in your songs.'));
          var acts = el('div', 'li-acts');
          if (r.guess && !st.rows.some(function (x) { return x !== r && x.songId === String(r.guess.id); })) {
            var use = btn('li-use', 'Use ' + r.guess.title); use.onclick = function () { setChoice(r, String(r.guess.id)); }; acts.appendChild(use);
          }
          var nw = btn('li-addnew', '+ Add as a new song'); nw.onclick = function () { setChoice(r, '__new'); }; acts.appendChild(nw);
          var sk = btn('li-skip', 'Skip'); sk.onclick = function () { setChoice(r, '__skip'); }; acts.appendChild(sk);
          row.appendChild(acts);
        }
        row.appendChild(songSelect(r));
        if (r.choice === '__new') {
          var nt = el('input', 'onb-input mi li-new'); nt.value = r.newTitle; nt.setAttribute('aria-label', 'New song\'s title'); nt.placeholder = 'Song title';
          nt.oninput = function () { r.newTitle = nt.value; paintCounts(); };
          row.appendChild(nt);
        }
        if (song && r.had) {
          var sm = L.summary(r.had.parts);
          var lab = el('label', 'li-rep'), cb = el('input'); cb.type = 'checkbox'; cb.className = 'li-replace'; cb.checked = !!r.replace;
          cb.onchange = function () { r.replace = cb.checked; draw(); };
          var tx = el('span', '', 'Replace current lyrics?');
          tx.appendChild(el('small', '', song.title + ' already has lyrics (' + plural(sm.parts, 'part') + ' · ' + plural(sm.lines, 'line') + (L.timingFor(r.had) ? ', set to scroll' : '') + '). ' + (r.replace ? 'These replace them' + (L.timingFor(r.had) ? ', and they have to be set to scroll again.' : '.') : 'Left unticked, they are kept.')));
          lab.appendChild(cb); lab.appendChild(tx); row.appendChild(lab);
        }
        row.appendChild(preview(r));
        if (r.left.length) row.appendChild(leftBox(r.left));
        list.appendChild(row);
      });
      listBox.appendChild(list);
      if (st.bad.length || st.other) {
        listBox.appendChild(el('div', 'li-group', 'Can\'t be imported · ' + st.bad.length));
        var bl = el('div', 'li-list li-badlist');
        st.bad.forEach(function (b) {
          var row = el('div', 'li-row li-off li-bad'); row.appendChild(el('div', 'li-file', '📄 ' + b.name));
          row.appendChild(el('div', 'li-why', b.why)); bl.appendChild(row);
        });
        listBox.appendChild(bl);
        if (st.other) listBox.appendChild(el('div', 'li-kinds', plural(st.other, 'other file') + ' in the folder (not lyrics files) left out.'));
      }
      st.counts = counts;
      paintCounts();
      card.scrollTop = keepY;
    }
    function paintCounts() {
      var c = { save: 0, new: 0, keep: 0, skip: 0, pick: 0, big: 0 };
      st.rows.forEach(function (r) { c[fate(r)]++; });
      var n = c.save + c.new, bits = [plural(st.rows.length + st.bad.length, 'file')];
      if (c.save) bits.push(c.save + ' matched');
      if (c.new) bits.push(c.new + ' new song' + (c.new === 1 ? '' : 's'));
      if (c.keep) bits.push('keeping ' + c.keep + ' song' + (c.keep === 1 ? '\'s' : 's\'') + ' lyrics');
      if (c.pick) bits.push(c.pick + ' to pick');
      if (c.skip) bits.push(c.skip + ' skipped');
      if (c.big + st.bad.length) bits.push((c.big + st.bad.length) + ' can\'t be imported');
      sumBox.textContent = bits.join(' · ');
      goBtn.textContent = n ? 'Import ' + n : 'Nothing to import yet';
      goBtn.disabled = !n || st.busy;
    }

    function run() {
      if (st.busy) return;
      var jobs = st.rows.filter(function (r) { var f = fate(r); return f === 'save' || f === 'new'; });
      if (!jobs.length) return;
      st.busy = true; paintCounts();
      goBtn.textContent = 'Importing…';
      var total = jobs.length, done = 0, ok = 0, failed = [], added = [];
      prog.textContent = 'Importing 0 of ' + total + '…';
      // New songs first (the lyrics rule needs the song in the band's list), then the lyrics, a few at a time.
      var news = jobs.filter(function (r) { return fate(r) === 'new'; });
      var made = Promise.all(news.map(function (r, k) {
        var T = r.newTitle.trim(); try { if (root._ootTitleCaseText) T = root._ootTitleCaseText(T) || T; } catch (e) {}
        var s = { id: Date.now() + Math.floor(Math.random() * 100000) + k, title: T, artist: r.artist || '', key: '', dur: '', addedBy: root.ME };
        try { root.library.push(s); } catch (e) {}
        r.target = s; added.push(s);
        return Promise.resolve(root._saveLibrarySong ? root._saveLibrarySong(s) : null).then(function () { return true; }, function () { r.failed = true; return false; });
      }));
      made.then(function () {
        try { if (typeof root.rLib === 'function') root.rLib(); } catch (e) {}
        jobs.forEach(function (r) { if (!r.target) r.target = songById(r.songId); });
        var queue = jobs.slice(), BATCH = 4;
        function next() {
          var r = queue.shift(); if (!r) return Promise.resolve();
          var p = (r.failed || !r.target) ? Promise.reject(new Error('no-song')) : L.save(r.target.id, r.parts, null, r.had ? { countBars: r.had.countBars, countBy: r.had.countBy, countSec: r.had.countSec, settleBars: r.had.settleBars } : null);
          return p.then(function () { ok++; r.saved = true; }, function () { failed.push(r); }).then(function () {
            done++; prog.textContent = 'Importing ' + done + ' of ' + total + '…';
            return next();
          });
        }
        var workers = []; for (var w = 0; w < Math.min(BATCH, queue.length); w++) workers.push(next());
        return Promise.all(workers);
      }).then(function () { finish(ok, failed, added); });
    }
    function finish(ok, failed, added) {
      st.busy = false; st.done = true;
      var c = { keep: 0, skip: 0, pick: 0, big: 0 };
      st.rows.forEach(function (r) { var f = fate(r); if (c[f] != null) c[f]++; });
      var skipped = c.skip + c.keep + c.big + st.bad.length;
      var bits = ['Imported ' + ok];
      if (skipped) bits.push(skipped + ' skipped');
      if (c.pick) bits.push(c.pick + ' need' + (c.pick === 1 ? 's' : '') + ' a song');
      if (failed.length) bits.push(failed.length + ' not saved');
      var line = bits.join(' · ');
      body.textContent = '';
      body.appendChild(el('div', 'li-done', line));
      var ul = el('ul', 'li-done-list');
      var li = function (t) { ul.appendChild(el('li', '', t)); };
      if (added.length) li(plural(added.length, 'new song') + ' added to your songs: ' + added.map(function (s) { return s.title; }).join(', ') + '.');
      if (c.keep) li(plural(c.keep, 'song') + ' kept ' + (c.keep === 1 ? 'its' : 'their') + ' current lyrics.');
      if (c.skip) li(plural(c.skip, 'file') + ' skipped, as chosen.');
      if (c.big) li(plural(c.big, 'file') + ' too big to import: split or trim ' + (c.big === 1 ? 'it' : 'them') + ' and import again.');
      if (st.bad.length) li(plural(st.bad.length, 'file') + ' couldn\'t be read: ' + st.bad.map(function (b) { return b.name; }).join(', ') + '.');
      if (c.pick) li(plural(c.pick, 'file') + ' had no song picked: ' + st.rows.filter(function (r) { return fate(r) === 'pick'; }).map(function (r) { return r.name; }).join(', ') + '. Import ' + (c.pick === 1 ? 'it' : 'them') + ' again and pick the song.');
      if (failed.length) li(plural(failed.length, 'song') + ' not saved (check the connection and import ' + (failed.length === 1 ? 'it' : 'them') + ' again): ' + failed.map(function (r) { return (r.target && r.target.title) || r.name; }).join(', ') + '.');
      var part = st.rows.filter(function (r) { return r.saved && r.left.length; });
      if (part.length) li('Some lines weren\'t brought in: ' + part.map(function (r) { return r.target.title + ' (' + r.left.join(' ') + ')'; }).join('; ') + '');
      if (ok) li('Open a song in Songs to see its lyrics, match them to the song, or practice with its recording.');
      body.appendChild(ul);
      var doneB = btn('onb-primary li-close', 'Done'); doneB.onclick = close; body.appendChild(doneB);
      toast(line, failed.length ? 'error' : 'success');
      card.scrollTop = 0;
    }
    function close() { ov.remove(); }
    function tryClose() {
      if (st.busy) return;
      if (st.done || !st.rows.length) return close();
      Promise.resolve(root.appConfirm ? root.appConfirm({ title: 'Leave without importing?', message: 'Nothing has been saved yet.', okLabel: 'Leave', cancelLabel: 'Keep checking' }) : true).then(function (ok) { if (ok) close(); });
    }
    ov.querySelector('.li-x').onclick = tryClose;
    ov.addEventListener('click', function (e) { if (e.target === ov) tryClose(); });
    start();
    return ov;
  }

  root.OOT_LYRICS_IMPORT = { open: open, readFile: readOne, KINDS: KINDS_OR, _readOne: readOne };
})(typeof self !== 'undefined' ? self : this);
