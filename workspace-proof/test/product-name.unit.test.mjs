// PRODUCT-NAME (Dec 14): the app is called BandRoom. "Out of Time" is the name of the band the app was first built for
// (r968), so it stays wherever it means that band: its name in the original app, its own logo and poster art, the
// upgrade from the original app, and the original app's frozen release notes. Everywhere else a customer reads the
// product's name, it says BandRoom. This test fails when a new customer-facing "Out of Time" appears outside the
// allow-list below, so a copy-paste from an old screen can't bring the old product name back.
// Record of what was kept and why: docs/audit/2026-11-29-app-audit/RENAME-BANDROOM.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

/** Customer-facing sources: the page, every script and stylesheet it loads, the install manifest, the credits page. */
function sources() {
  const out = ['index.html', 'manifest.json', 'credits.html'];
  for (const dir of ['js', 'js/guides', 'css']) {
    for (const f of fs.readdirSync(path.join(ROOT, dir))) if (/\.(js|css)$/.test(f)) out.push(dir + '/' + f);
  }
  return out;
}

// Each entry: where "Out of Time" is allowed to stay, and why. Every entry must still match something (a stale
// entry fails too, so the list never grows quietly).
const ALLOW = [
  { why: 'Out of Time\'s own logo image (Logo.png) in the original app; hidden in every private band',
    re: /(src="Logo\.png[^"]*"[^>]*alt="Out of Time")|(logo\.alt = 'Out of Time';)|(querySelector\('img\[alt="Out of Time"\]'\))/ },
  { why: 'the original app\'s name picker and first-run welcome (r968 only; never shown with accounts on)',
    re: /(#name-picker-overlay > div\[style\*="OUT OF TIME"\])|(>OUT OF TIME<\/div>)|(' just joined Out of Time')|(Welcome to Out of Time\.)|(add Out of Time to your home screen)|(Out of Time will appear on your home screen)/ },
  { why: 'the band\'s name in the original app (private bands use their own name)',
    re: /(_ootIsBandMode\(\) \? _ootBandName\(\) : 'Out of Time')|(if\(!_ootIsBandMode\(\)\) return 'Out of Time';)|(band \? _ootBandName\(\) : 'Out of Time')|(name:'Out of Time', inst:'THE WHOLE BAND')|(member\.name \|\| 'Out of Time')|('Out of Time Band image')|(_flyerCtx\.venue \|\| 'Out of Time')/ },
  { why: 'offered only to Out of Time\'s own band (by band ID): its original logo and poster art',
    re: /(Use Out of Time\\'s original logo)|('Out of Time original logo \(r968\)')|(Out of Time\\'s poster art couldn)|(>Out of Time poster art<)/ },
  { why: 'the upgrade from the original app, which its musicians knew as Out of Time',
    re: /(The Out of Time app is now BandRoom)|(from the original Out of Time app)|(Earlier: the original Out of Time app)/ },
  { why: 'reading band-chat messages sent before Dec 10 (their first line is the old header)',
    re: /(t\.indexOf\('OUT OF TIME — ALL SETLISTS'\))|(t\.indexOf\('OUT OF TIME\\n━)/ },
];

/** Comments are for the code's readers, not customers: a whole-line comment, a block comment, or a trailing // note. */
function isComment(line, at) {
  const t = line.trim();
  if (/^(\/\/|\/\*|\*|<!--)/.test(t)) return true;
  if (/\*\/\s*$/.test(t) && !/['"`]/.test(line.slice(0, at).replace(/[a-z]'[a-z]/gi, ''))) return true;   // the end of a block comment
  return /(^|[\s;)}])\/\/ /.test(line.slice(0, at));
}

/** Lines inside a block comment that starts a line (slash-star ... star-slash, or an HTML comment): true per line. */
function blockCommentLines(lines) {
  let open = null;
  return lines.map((l) => {
    const t = l.trim();
    if (!open && t.startsWith('/*')) open = '*/';
    else if (!open && t.startsWith('<!--')) open = '-->';
    if (!open) return false;
    if (l.includes(open)) open = null;
    return true;
  });
}

/** Lines of index.html inside the original app's frozen release notes (WHATS_NEW_LOG): r968's history. */
function legacyNotesRange(lines) {
  const start = lines.findIndex((l) => l.startsWith('var WHATS_NEW_LOG = ['));
  assert.ok(start > 0, 'WHATS_NEW_LOG found');
  const end = lines.findIndex((l, i) => i > start && /^\];/.test(l));
  assert.ok(end > start, 'WHATS_NEW_LOG ends');
  return [start, end];
}

test('PN1 the installed app, the browser tab and the iPhone home screen say BandRoom', () => {
  const m = JSON.parse(read('manifest.json'));
  assert.equal(m.name, 'BandRoom');
  assert.equal(m.short_name, 'BandRoom');
  assert.doesNotMatch(m.description, /Out of Time|Rock & Roll/i);
  assert.equal(m.start_url, '/outoftimeband/', 'the address stays (changing it needs the bandleader\'s approval)');
  const html = read('index.html');
  assert.match(html, /<title>BandRoom<\/title>/);
  assert.match(html, /<meta name="apple-mobile-web-app-title" content="BandRoom">/);
  assert.match(read('staging/build-staging.mjs'), /'<title>BandRoom<\/title>'/, 'the staging build still finds the title it swaps');
});

test('PN2 no customer-facing "Out of Time" outside the allow-list (the band, its art, the upgrade, old messages)', () => {
  const unexpected = [], used = new Set();
  for (const f of sources()) {
    const lines = read(f).split('\n');
    const [ls, le] = f === 'index.html' ? legacyNotesRange(lines) : [-1, -1];
    const inBlock = blockCommentLines(lines);
    lines.forEach((line, i) => {
      const re = /out of time/gi; let m;
      while ((m = re.exec(line))) {
        if (i > ls && i < le) { used.add('legacy-notes'); continue; }
        if (inBlock[i] || isComment(line, m.index)) continue;
        const hit = ALLOW.findIndex((a) => a.re.test(line));
        if (hit >= 0) { used.add(hit); continue; }
        unexpected.push(f + ':' + (i + 1) + ': ' + line.trim().slice(0, 160));
      }
    });
  }
  assert.deepEqual(unexpected, [], 'say BandRoom for the app (or the band\'s own name); if this one really means the band, add it to ALLOW with why');
  ALLOW.forEach((a, i) => assert.ok(used.has(i), 'stale allow-list entry: ' + a.why));
  assert.ok(used.has('legacy-notes'), 'the original app\'s release notes are still where this test expects');
});

test('PN3 the comment filter still catches strings: a product line in a string is reported, a comment is not', () => {
  const c = (line) => isComment(line, line.indexOf('Out of Time'));
  assert.equal(c("  toast('Out of Time saved it');"), false);
  assert.equal(c("  var u = 'https://example.test/x'; toast('Out of Time');"), false);
  assert.equal(c("  // Out of Time's shared data"), true);
  assert.equal(c("  if(x) return; // Out of Time's shared data"), true);
  assert.equal(c("   and the band's logo fills it like Out of Time's does. */"), true);
  assert.deepEqual(blockCommentLines(['/** one', '    Out of Time two', ' */', "toast('Out of Time');"]), [true, true, true, false]);
});
