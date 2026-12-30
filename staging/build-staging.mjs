#!/usr/bin/env node
// Builds the STAGING copy of the app into staging/dist/ for the two-phone onboarding test.
//
//   node staging/build-staging.mjs                 → staging/dist/ for the staging Firebase project
//   node staging/build-staging.mjs --emulators     → same build, but talking to the local emulators
//                                                    (used by the tests to check this exact output)
//
// What changes from index.html (and nothing else):
//   - Firebase web config → staging project (staging/firebase-web-config.json)
//   - accounts are always on (window.OOT_ACCOUNTS = true); no test switch, no emulator unless --emulators
//   - Out of Time's push (OneSignal app + push worker) removed: no pushes from staging
//   - name, title, icon and a "STAGING" ribbon so it can't be mistaken for the live app
// The build refuses to finish if any trace of the live project remains.

import { releaseNotesForBuild } from '../production/release-notes.mjs';
import { appVersion, versionLine } from '../production/app-version.mjs';
import { trimBuild } from '../production/trim.mjs';
import { addDoor } from '../production/door.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'dist');
const args = process.argv.slice(2);
const EMU = args.includes('--emulators');
const opt = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };

const LIVE_PROJECT = 'outoftimeband-27c19';
const LIVE_MARKERS = [LIVE_PROJECT, 'AIzaSyCMg2p0ey80TUgsqtMc0owsxpzGoOlTyQ8', '310888502812', 'e06e94e9-9159-4218-a2e0-50a9ea8d9138', 'oot-push.rich-escarcega.workers.dev'];
const EXCLUDE = new Set(['.git', '.github', 'docs', 'tests', 'workspace-proof', 'functions', 'staging', 'production', 'node_modules', '.firebaserc', 'firebase.json', 'CLAUDE.md', 'README.md']);

// Which staging band is Out of Time's (optional): staging/oot-band.json { "r968BandIds": ["<band ID>"] }.
const R968_BAND_IDS = (() => {
  const p = path.join(__dirname, 'oot-band.json');
  if (!fs.existsSync(p)) return [];
  const ids = (JSON.parse(fs.readFileSync(p, 'utf8')).r968BandIds || []).map(String).filter((x) => /^[A-Za-z0-9_-]{4,64}$/.test(x));
  return ids;
})();
// YouTube search key (optional, gitignored). The key is visible in the page like any browser key: restrict it in
// Google Cloud to the YouTube Data API and to the staging address (staging/README.md).
// The build says whether search is on, and why not, without ever printing the key.
let YT_NOTE = 'off: no staging/youtube.json (pasting a YouTube link still works; see staging/README.md)';
const YT_KEY = (() => {
  const p = path.join(__dirname, 'youtube.json');
  if (!fs.existsSync(p)) return '';
  let k = '';
  try { k = String(JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')).searchKey || '').trim(); }
  catch (e) { YT_NOTE = 'off: staging/youtube.json isn\'t valid JSON; it should read { "searchKey": "YOUR-KEY" }'; return ''; }
  if (!k) { YT_NOTE = 'off: staging/youtube.json has no "searchKey"'; return ''; }
  if (!/^[A-Za-z0-9_-]{20,60}$/.test(k)) { YT_NOTE = 'off: the searchKey in staging/youtube.json doesn\'t look like a Google API key (' + k.length + ' characters; check for spaces, quotes or a partial copy)'; return ''; }
  YT_NOTE = 'on (key ending …' + k.slice(-4) + '; restrict it to https://oot-staging.web.app/* and YouTube Data API v3)';
  return k;
})();
// The tempo trial's helper (optional, not secret): staging/tempo.json { "url": "https://oot-staging-tempo.<you>.workers.dev" }.
// The GetSongBPM key lives in that worker (staging/tempo-trial/worker.mjs), never in this page. Test site only.
const TEMPO_URL = (() => {
  const p = path.join(__dirname, 'tempo.json');
  if (!fs.existsSync(p)) return '';
  const u = String(JSON.parse(fs.readFileSync(p, 'utf8')).url || '').trim();
  return /^https:\/\/oot-staging-tempo\.[a-z0-9-]+\.workers\.dev\/?$/.test(u) ? u : '';
})();
// Lyrics helper (optional, not secret): staging/lyrics.json { "helperUrl": "https://<name>.<you>.workers.dev" }, the Cloudflare
// worker in staging/lyrics-worker that holds the Genius token. Without it, lyrics pages come only from MusicBrainz.
const LYRICS_URL = (() => {
  const p = path.join(__dirname, 'lyrics.json');
  if (!fs.existsSync(p)) return '';
  const u = String(JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')).helperUrl || '').trim();
  return /^https:\/\/[a-z0-9.-]+\.workers\.dev\/?$/.test(u) ? u : '';
})();
// Band assistant (optional, not secret): staging/assist.json { "url": "https://oot-staging-assist.<you>.workers.dev" }, the
// Cloudflare worker in staging/assist-worker (DEPLOY-GUIDE.md). Without it, the Assistant still fills forms from the rules
// quick-fill on the phone. The Assistant is on in every staging build (window.OOT_STAGING) and never in the live app.
const ASSIST_URL = (() => {
  const p = path.join(__dirname, 'assist.json');
  if (!fs.existsSync(p)) return '';
  const u = String(JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')).url || '').trim();
  return /^https:\/\/[a-z0-9.-]+\.workers\.dev\/?$/.test(u) ? u : '';
})();
function fail(msg) { console.error('staging build: ' + msg); process.exit(1); }
function replaceOnce(html, search, replacement, label) {
  const n = html.split(search).length - 1;
  if (n !== 1) fail(`expected exactly one ${label}, found ${n}`);
  return html.replace(search, replacement);
}

// 1. Staging web config (public values from the Firebase console; not secrets).
let cfg;
if (EMU) {
  cfg = { apiKey: 'demo-api-key', authDomain: opt('--project', 'demo-oot-workspace') + '.firebaseapp.test', projectId: opt('--project', 'demo-oot-workspace'), storageBucket: '', messagingSenderId: '0', appId: 'demo-app-id' };
} else {
  const p = path.join(__dirname, 'firebase-web-config.json');
  if (!fs.existsSync(p)) fail('missing staging/firebase-web-config.json (copy the web app config from the staging project; see staging/README.md)');
  cfg = JSON.parse(fs.readFileSync(p, 'utf8'));
  for (const k of ['apiKey', 'authDomain', 'projectId', 'appId']) if (!cfg[k] || /REPLACE|TODO/.test(cfg[k])) fail('firebase-web-config.json: fill in ' + k);
}
if (!cfg.projectId || cfg.projectId === LIVE_PROJECT || cfg.projectId.startsWith('outoftimeband-27c19')) fail('refusing: the staging config points at the live Out of Time project');

let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

// 2. Firebase config.
const cfgStart = html.indexOf('const firebaseConfig = {');
const cfgEnd = html.indexOf('};', cfgStart) + 2;
if (cfgStart < 0 || cfgEnd < cfgStart) fail('firebaseConfig block not found');
html = html.slice(0, cfgStart) + 'const firebaseConfig = ' + JSON.stringify({
  apiKey: cfg.apiKey, authDomain: cfg.authDomain, projectId: cfg.projectId, storageBucket: cfg.storageBucket || '',
  messagingSenderId: cfg.messagingSenderId || '', appId: cfg.appId
}, null, 2) + ';' + html.slice(cfgEnd);

// 2b. Sign-in library. The live r968 page never loads it (it has no sign-in); the test build
//     adds it separately, so without this the phones would have no firebase.auth().
html = replaceOnce(html, '<script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js"></script>',
  '<script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js"></script>\n<script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js"></script>', 'Firestore SDK tag');

// 3. Accounts on; emulators only for the local check.
html = replaceOnce(html, '<html>', '<html class="oot-accounts-on">', 'html tag');   // css/oot-accounts.css: FIRST-OPEN-SPEED
html = replaceOnce(html, 'var db = firebase.firestore();', [
  'var db = firebase.firestore();',
  '// STAGING BUILD — accounts on; separate project; no push.',
  'window.OOT_ACCOUNTS = true;',
  'window.OOT_STAGING = true;',
  'window.OOT_RIFFLEY_TALK = true;',   // RIFFLEY-TALK: follow-up questions. Staging only; production/build-live.mjs never writes it
  versionLine(appVersion(ROOT)),   // the number this copy would publish as
  // Out of Time's own staging band (band ID from staging/oot-band.json): offered r968's logo and tagline.
  'window.OOT_R968_BAND_IDS = ' + JSON.stringify(R968_BAND_IDS) + ';',
  // Song suggestions' YouTube search (optional): staging/youtube.json { "searchKey": "<YouTube Data API key>" }.
  // Without it, pasting a link still works and Find says search isn't set up.
  YT_KEY ? 'window.OOT_YT_SEARCH_KEY = ' + JSON.stringify(YT_KEY) + ';' : '',
  LYRICS_URL ? 'window.OOT_LYRICS_URL = ' + JSON.stringify(LYRICS_URL) + ';' : '',
  ASSIST_URL ? 'window.OOT_ASSIST_URL = ' + JSON.stringify(ASSIST_URL) + ';' : '',
  EMU ? `db.useEmulator('127.0.0.1', ${Number(opt('--firestore-port', 8085))}); firebase.auth().useEmulator('http://127.0.0.1:${Number(opt('--auth-port', 9099))}', { disableWarnings: true });` : ''
].join('\n'), 'Firestore init line');

// 4. No push from staging: drop OneSignal (live app id) and the push worker URL.
const osStart = html.indexOf('<script src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js" defer></script>');
const osEnd = html.indexOf('</script>', html.indexOf('OneSignal.init', osStart)) + '</script>'.length;
if (osStart < 0 || osEnd < osStart) fail('OneSignal block not found');
// Optional, off by default: staging/push.json { "oneSignalAppId": "<a STAGING OneSignal app>", "bandPushUrl": "<a sender that checks
// the leader's Firebase ID token>" } turns on phone alerts for private bands in staging. Never the live app's id or worker.
const PUSH_CFG = (() => {
  const p = path.join(__dirname, 'push.json');
  if (!fs.existsSync(p)) return null;
  const c = JSON.parse(fs.readFileSync(p, 'utf8'));
  if (!c.oneSignalAppId || !c.bandPushUrl) fail('staging/push.json needs oneSignalAppId and bandPushUrl');
  if (c.oneSignalAppId === 'e06e94e9-9159-4218-a2e0-50a9ea8d9138' || /oot-push\.rich-escarcega/.test(c.bandPushUrl)) fail('staging/push.json must not use the live app\'s OneSignal app or push worker');
  return c;
})();
html = html.slice(0, osStart) + (PUSH_CFG
  ? '<script src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js" defer></script>\n<script>window.OOT_BAND_PUSH = ' + JSON.stringify({ url: PUSH_CFG.bandPushUrl, appId: PUSH_CFG.oneSignalAppId }) + ';\nwindow.OneSignalDeferred = window.OneSignalDeferred || [];\nOneSignalDeferred.push(async function(OneSignal){ await OneSignal.init({ appId: ' + JSON.stringify(PUSH_CFG.oneSignalAppId) + ' }); window.OneSignal = OneSignal; try { firebase.auth().onAuthStateChanged(function(u){ if(u && Notification.permission === "granted") OneSignal.login(u.uid); }); } catch(e){} });</script>'
  : '<!-- staging: push (OneSignal) removed -->') + html.slice(osEnd);
// The app code itself lives in js/oot-app.js since the index split (Dec 21): its push address and links to the
// live address get the same staging edits, and the edited copy is written over the plain one below.
let appJs = fs.readFileSync(path.join(ROOT, 'js', 'oot-app.js'), 'utf8');
appJs = replaceOnce(appJs, "var PUSH_WORKER_URL = 'https://oot-push.rich-escarcega.workers.dev';", "var PUSH_WORKER_URL = ''; // staging: no push worker", 'push worker URL');
appJs = appJs.split('https://richescarcega-crypto.github.io/outoftimeband/').join('/');
html = html.split('https://richescarcega-crypto.github.io/outoftimeband/').join('/');

// 5. Distinct name, icon and a visible ribbon.
html = replaceOnce(html, (html.match(/<title>[^<]*<\/title>/) || [''])[0] || '<title>', '<title>OOT Staging</title>', 'title');   // whatever the product is called (js/oot-brand.js)
html = replaceOnce(html, '<link rel="apple-touch-icon" href="apple-touch-icon.png">', '<link rel="apple-touch-icon" href="icon-staging.png">\n<meta name="apple-mobile-web-app-title" content="OOT Staging">', 'apple-touch-icon');
// The commit this build is made from, shown on the ribbon ("STAGING · a92e2dd") and in a meta tag, so anyone
// can tell which build oot-staging is serving. A trailing + means files were changed after that commit.
let BUILD = 'unknown';
try {
  const root = path.join(__dirname, '..');
  BUILD = execFileSync('git', ['-C', root, 'rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8' }).trim();
  if (execFileSync('git', ['-C', root, 'status', '--porcelain', '--', 'index.html', 'js'], { encoding: 'utf8' }).trim()) BUILD += '+';
} catch (e) {}
html = replaceOnce(html, '</head>', '<meta name="oot-build" content="' + BUILD + '">\n</head>', 'head end');
// UPD-1: each staging build has its own update marker, so open phones are told a new build is ready.
{ const re = /var WHATS_NEW_VERSION = '([^']+)';/g; if ((html.match(re) || []).length !== 1) fail('expected exactly one WHATS_NEW_VERSION');
  html = html.replace(re, (m, v) => "var WHATS_NEW_VERSION = '" + v + '-b' + BUILD.replace(/[^0-9A-Za-z+]/g, '') + "';"); }
html = replaceOnce(html, '</body>', '<div id="oot-staging-ribbon" aria-hidden="true" style="position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:30000;background:#ff7a00;color:#000;font:700 10px/1 sans-serif;letter-spacing:2px;padding:3px 10px;border-radius:0 0 8px 8px;pointer-events:none;">STAGING · ' + BUILD + '</div>\n</body>', 'body end');

for (const m of LIVE_MARKERS) if (html.includes(m)) fail('live marker still present in index.html: ' + m);

// 6. Output: index.html + the app's static files.
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const name of fs.readdirSync(ROOT)) {
  if (EXCLUDE.has(name) || name.startsWith('.') || name === 'index.html' || name === 'manifest.json') continue;
  if (/\.(md|log)$/i.test(name) || /^index_r\d+\.html$/.test(name)) continue;
  // Old r9NN files at the repo root that are not app code (the page loads only two of them): only the
  // *_rNNN.js files this page actually loads are shipped (oot_compat_r941.js, oot_version_r941.js).
  if (/_r\d+\.js$/i.test(name) && !(html.includes('src="' + name + '"') || html.includes('src="' + name + '?'))) continue;
  // Out of Time's photography and flyer art: never shown to private bands, so not shipped
  // (keeps staging inside the free Hosting transfer and off Out of Time's photos).
  // One exception: logo.jpg, r968's Home logo, which Out of Time's own band is offered in the logo editor.
  // The app icons (icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png) are the GigLine logo
  // since Dec 15, not Out of Time's art, and the app shows icon-192.png itself (Home ⋮ menu header; the tab icon):
  // they ship (LOGO-SWEEP). icon.png is still Out of Time's band photo (the home-screen icon before Dec 5): not shipped.
  if (name !== 'logo.jpg' && /^(band_image_\d+|band\d*|Band|oot_flyer_.*|flyer_.*|Amy|Ed|Jim|Rachel|Rich|Zach|band_group_chat|icon|logo|Logo|Logo-display)\.(png|jpg)$/i.test(name)) continue;
  if (name === 'tools' || (/^\d\d_[A-Z_]+$/.test(name) && fs.statSync(path.join(ROOT, name)).isDirectory())) continue;
  fs.cpSync(path.join(ROOT, name), path.join(OUT, name), { recursive: true });
}
fs.writeFileSync(path.join(OUT, 'index.html'), addDoor(html));
fs.writeFileSync(path.join(OUT, 'js', 'oot-app.js'), appJs);
// The tempo trial page (request 515): /tempo-trial.html on the test site; production/build-live.mjs never ships the staging folder.
{ const from = path.join(__dirname, 'tempo-trial'), songs = JSON.parse(fs.readFileSync(path.join(from, 'songs.json'), 'utf8')), json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
  const setup = ['<script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js"></script>', '<script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js"></script>',
    '<script>firebase.initializeApp(' + json({ apiKey: cfg.apiKey, authDomain: cfg.authDomain, projectId: cfg.projectId, appId: cfg.appId }) + ');' +
    (EMU ? `firebase.auth().useEmulator('http://127.0.0.1:${Number(opt('--auth-port', 9099))}', { disableWarnings: true });` : '') +
    'window.TEMPO_TRIAL = ' + json({ songs, tempoUrl: TEMPO_URL, deezerUrl: LYRICS_URL }) + ';</script>'].join('\n');
  fs.writeFileSync(path.join(OUT, 'tempo-trial.html'), replaceOnce(fs.readFileSync(path.join(from, 'tempo-trial.html'), 'utf8'), '<!--TRIAL-CONFIG-->', setup, 'trial settings mark'));
  fs.copyFileSync(path.join(from, 'tempo-trial.js'), path.join(OUT, 'tempo-trial.js')); }
const WHATS_NEW = releaseNotesForBuild(ROOT, OUT, new Date().toISOString().slice(0, 10));
fs.copyFileSync(path.join(__dirname, 'icon-staging.png'), path.join(OUT, 'icon-staging.png'));
fs.copyFileSync(path.join(__dirname, 'icon-staging-192.png'), path.join(OUT, 'icon-staging-192.png'));
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({
  name: 'OOT Staging (test band app)', short_name: 'OOT Staging',
  description: 'Staging copy for onboarding tests. Not the live Out of Time app.',
  start_url: '/', scope: '/', display: 'standalone', orientation: 'any',
  background_color: '#060e1c', theme_color: '#ff7a00',
  icons: [{ src: 'icon-staging-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: 'icon-staging.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }]
}, null, 2));
// The service worker's OneSignal part is only shipped when staging push is set up (staging/push.json). Without it the
// worker keeps only the app's own files for opening with no signal (SHOW-1).
if (!PUSH_CFG) fs.writeFileSync(path.join(OUT, 'OneSignalSDKWorker.js'), '// Staging: the app\'s own files for opening with no signal (SHOW-1); no push.\nimportScripts("oot-offline-sw.js");\n');

// 7. Rules and index for the staging project (the tested private-band rules).
fs.copyFileSync(path.join(ROOT, 'workspace-proof', 'firestore.rules'), path.join(__dirname, 'firestore.rules'));
fs.copyFileSync(path.join(ROOT, 'workspace-proof', 'firestore.indexes.json'), path.join(__dirname, 'firestore.indexes.json'));

// 8. The same trimmed scripts and styles as the live build, so staging tests what phones get (production/trim.mjs).
const TRIM = trimBuild(OUT);
console.log(`trimmed: ${TRIM.files} files, ${Math.round(TRIM.before / 1024)} → ${Math.round(TRIM.after / 1024)} KB`);

// Final check over every text file shipped.
for (const f of fs.readdirSync(OUT, { recursive: true })) {
  const p = path.join(OUT, String(f));
  if (!fs.statSync(p).isFile() || !/\.(html|js|css|json)$/.test(p)) continue;
  const t = fs.readFileSync(p, 'utf8');
  for (const m of LIVE_MARKERS) if (t.includes(m)) fail(`live marker in ${path.relative(OUT, p)}: ${m}`);
}
console.log(`YouTube search: ${YT_NOTE}`);
console.log(`What's New: ${WHATS_NEW.notes} notes dated ${WHATS_NEW.date}.`);
console.log(`staging build: ${EMU ? 'emulator check build' : 'project ' + cfg.projectId} → ${path.relative(ROOT, OUT)}/`);
