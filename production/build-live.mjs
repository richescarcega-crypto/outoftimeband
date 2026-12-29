#!/usr/bin/env node
// Builds the page to PUBLISH at the usual address (switch-over step 8) into production/dist/. Builds only — it never
// publishes; Rich copies dist/ to the GitHub Pages branch on the day (SWITCHOVER.md).
//
//   node production/build-live.mjs                → production/dist/ for the LIVE project (outoftimeband-27c19)
//   node production/build-live.mjs --emulators --project demo-x [--firestore-port 8085 --auth-port 9099]
//                                                 → the same page talking to local emulators (tests only)
//
// What changes from index.html (and nothing else):
//   - the sign-in library (firebase-auth-compat.js) is loaded; r968 never needed it
//   - accounts are on (window.OOT_ACCOUNTS = true)
//   - every local script and stylesheet link gets ?v=<commit>, so no phone runs the new page with old cached files
//     (GitHub Pages caches for 10 minutes) — and a meta tag names the commit
// The live Firebase config stays as it is. Phone alerts (ALERTS-PLAN.md step 4) are off unless production/push.json
// names the live alert relay: { "bandPushUrl": "https://oot-push-live.<you>.workers.dev" }. Then the page keeps the
// live OneSignal app (the same one r968 used, so phones that already allowed alerts keep them), sets
// window.OOT_BAND_PUSH, and signs each phone in to alerts by its account. Without the file, push stays as r968 has it.
// Refuses: uncommitted changes to the app files (the build must be a known commit), a missing live config, or a
// stray staging/demo project in the page.
import { releaseNotesForBuild } from './release-notes.mjs';
import { appVersion, versionLine } from './app-version.mjs';
import { trimBuild } from './trim.mjs';
import { addDoor } from './door.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { isMain } from '../workspace-proof/migration/is-main.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
export const LIVE_PROJECT = 'outoftimeband-27c19';
// The live OneSignal web app ("Out of Time App", the one r968 set up for the usual address). Public: it is in the page.
export const LIVE_ONESIGNAL_APP = 'e06e94e9-9159-4218-a2e0-50a9ea8d9138';
export const LIVE_PUSH_URL_RE = /^https:\/\/oot-push-live\.[a-z0-9-]+\.workers\.dev\/?$/;
// ASSIST-P4: the live band assistant (staging/assist-worker deployed as oot-assist-live, production/LIVE-ASSIST-SETUP.md).
// Only that worker's address is accepted; no address means no Assistant in the live app.
export const LIVE_ASSIST_URL_RE = /^https:\/\/oot-assist-live\.[a-z0-9-]+\.workers\.dev\/?$/;
const OS_INIT = '<script src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js" defer></script>';

/** Pure: the page's OneSignal block with the live alert relay switched on (ALERTS-PLAN.md step 4). Same as staging's
 *  (staging/build-staging.mjs), with the live app id: window.OOT_BAND_PUSH, window.OneSignal once ready, and a phone
 *  that already allowed alerts is signed in to them by its account uid (the relay addresses phones by uid). */
export function withLivePush(html, pushUrl) {
  if (!LIVE_PUSH_URL_RE.test(pushUrl || '')) throw new Error('the live alert relay must be https://oot-push-live.<you>.workers.dev');
  const at = html.indexOf(OS_INIT);
  const end = at < 0 ? -1 : html.indexOf('</script>', html.indexOf('OneSignal.init', at)) + '</script>'.length;
  if (at < 0 || end < at || html.indexOf(OS_INIT, at + 1) >= 0) throw new Error('expected exactly one OneSignal block');
  const block = html.slice(at, end);
  if (!block.includes('appId: "' + LIVE_ONESIGNAL_APP + '"')) throw new Error('the page\'s OneSignal app is not the live one');
  const url = pushUrl.replace(/\/$/, '');
  return html.slice(0, at) + OS_INIT + '\n<script>window.OOT_BAND_PUSH = ' + JSON.stringify({ url, appId: LIVE_ONESIGNAL_APP }) + '; // live alert relay (production/push.json)\n' +
    'window.OneSignalDeferred = window.OneSignalDeferred || [];\n' +
    'OneSignalDeferred.push(async function(OneSignal){ await OneSignal.init({ appId: ' + JSON.stringify(LIVE_ONESIGNAL_APP) + ' }); window.OneSignal = OneSignal; try { firebase.auth().onAuthStateChanged(function(u){ if(u && Notification.permission === "granted") OneSignal.login(u.uid); }); } catch(e){} });</script>' +
    html.slice(end);
}
const EXCLUDE = new Set(['.git', '.github', 'docs', 'tests', 'workspace-proof', 'functions', 'staging', 'production', 'node_modules', '.firebaserc', 'firebase.json', 'CLAUDE.md', 'README.md']);

function replaceOnce(html, search, replacement, label) {
  const n = html.split(search).length - 1;
  if (n !== 1) throw new Error(`expected exactly one ${label}, found ${n}`);
  return html.replace(search, replacement);
}

/** The commit the build is made from, and whether app files differ from it. */
/** Tracked files whose names differ only in capital letters: Windows and macOS keep only one of each pair, so a
 *  checkout there always looks modified and the published copy can lose an image. */
export function caseCollisions(root = ROOT) {
  const files = execFileSync('git', ['-C', root, 'ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean);
  const seen = new Map(), out = [];
  for (const f of files) { const k = f.toLowerCase(); if (seen.has(k)) out.push(seen.get(k) + ' / ' + f); else seen.set(k, f); }
  return out;
}

export function buildCommit(root = ROOT) {
  const sha = execFileSync('git', ['-C', root, 'rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8' }).trim();
  const dirty = execFileSync('git', ['-C', root, 'status', '--porcelain', '--', '.', ':!docs', ':!workspace-proof', ':!staging', ':!production', ':!tests', ':!functions'], { encoding: 'utf8' }).trim();
  return { sha, dirty };
}

/** UPD-1: phones compare the published page's WHATS_NEW_VERSION with the one they run and show "A fresh update is
 *  ready" when they differ. Each build appends its commit, so every publish is noticed, including by phones still
 *  running an older build's update check. Pure. */
export function stampUpdateMarker(html, build) {
  const re = /var WHATS_NEW_VERSION = '([^']+)';/g;
  const n = (html.match(re) || []).length;
  if (n !== 1) throw new Error('expected exactly one WHATS_NEW_VERSION, found ' + n);
  return html.replace(re, (m, v) => "var WHATS_NEW_VERSION = '" + v + '-b' + String(build).replace(/[^0-9A-Za-z+]/g, '') + "';");
}

/** Pure: the published page from index.html. */
export function transformLive(src, { version, emulators = null, ytKey = '', bpmKey = '', lyricsUrl = '', ootBandIds = [], pushUrl = '', assistUrl = '', appVer = null } = {}) {
  if (assistUrl && !LIVE_ASSIST_URL_RE.test(assistUrl)) throw new Error('the live assistant must be https://oot-assist-live.<you>.workers.dev');
  if (!/^[0-9a-f]{7,40}$/.test(version || '')) throw new Error('version must be a commit id');
  let html = src;
  const cfgAt = html.indexOf('const firebaseConfig = {'), cfg = html.slice(cfgAt, html.indexOf('};', cfgAt));
  if (cfgAt < 0 || !cfg.includes(LIVE_PROJECT) || /staging|demo-/.test(cfg)) throw new Error('index.html\'s firebaseConfig is not the live project only');
  html = replaceOnce(html, '<script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js"></script>',
    '<script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js"></script>\n<script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js"></script>', 'Firestore SDK tag');
  html = replaceOnce(html, 'var db = firebase.firestore();', [
    'var db = firebase.firestore();',
    '// PUBLISHED BUILD ' + version + ' — accounts on (production/build-live.mjs).',
    'window.OOT_ACCOUNTS = true;',
    appVer ? versionLine(appVer) : '',
    // Out of Time's own band (production/oot-band.json): offered its original logo, tagline and poster art. By band ID only.
    ootBandIds.length ? 'window.OOT_R968_BAND_IDS = ' + JSON.stringify(ootBandIds) + '; // production/oot-band.json' : '',
    ytKey ? 'window.OOT_YT_SEARCH_KEY = ' + JSON.stringify(ytKey) + '; // Song suggestions search (production/youtube.json)' : '',
    bpmKey ? 'window.OOT_BPM_KEY = ' + JSON.stringify(bpmKey) + '; // Song lookup tempos, GetSongBPM (production/bpm.json)' : '',
    lyricsUrl ? 'window.OOT_LYRICS_URL = ' + JSON.stringify(lyricsUrl) + '; // Lyrics helper, Genius (production/lyrics.json)' : '',
    // ASSIST-P4: the band assistant, only with the live assistant worker (production/assist.json). Unset: no Assistant.
    // ASSIST-LIVE-SOAK (Dec 26): the live Assistant goes up on Rich's decision before the blind-test gate was met, so
    // every live build with it shows the confirm card ("Here's what I understood") before any form is filled.
    assistUrl ? 'window.OOT_ASSIST_LIVE = true; window.OOT_ASSIST_URL = ' + JSON.stringify(assistUrl.replace(/\/$/, '')) + '; window.OOT_ASSIST_CONFIRM = true; // band assistant (production/assist.json), confirm card on' : '',
    emulators ? `db.useEmulator('127.0.0.1', ${Number(emulators.firestorePort)}); firebase.auth().useEmulator('http://127.0.0.1:${Number(emulators.authPort)}', { disableWarnings: true }); // TEST BUILD ONLY` : ''
  ].filter(Boolean).join('\n'), 'Firestore init line');
  html = replaceOnce(html, '<html>', '<html class="oot-accounts-on">', 'html tag');   // css/oot-accounts.css: FIRST-OPEN-SPEED
  if (pushUrl) html = withLivePush(html, pushUrl);
  let stamped = 0;
  html = html.replace(/(<(?:script[^>]*\ssrc|link[^>]*\shref)=")((?!https?:|\/\/|data:)[^"?#]+\.(?:js|css))(")/g, (m, a, file, z) => { stamped++; return a + file + '?v=' + version + z; });
  if (stamped < 20) throw new Error('expected the app\'s script and style links to version, found ' + stamped);
  html = replaceOnce(html, '</head>', '<meta name="oot-build" content="' + version + '">\n</head>', 'head end');
  html = stampUpdateMarker(html, version);
  if (emulators) {
    if (!/^demo-/.test(emulators.projectId)) throw new Error('emulator builds use a demo- project');
    html = html.split(LIVE_PROJECT).join(emulators.projectId);
  }
  return { html, stamped };
}

export function buildLive({ out = path.join(__dirname, 'dist'), emulators = null, allowDirty = false } = {}) {
  const clash = caseCollisions();
  if (clash.length) throw new Error('files whose names differ only in capital letters (Windows keeps only one of each): ' + clash.join(', '));
  const { sha, dirty } = buildCommit();
  if (dirty && !allowDirty) throw new Error('uncommitted changes to the app — commit first, so the published page is a known version:\n' + dirty);
  // Optional, gitignored: production/youtube.json { "searchKey": "…" } (a key restricted to the YouTube Data API and the
  // usual address). Without it, pasting a link still works and Find says search isn't set up.
  const ytFile = path.join(__dirname, 'youtube.json');
  const ytKey = !emulators && fs.existsSync(ytFile) ? String(JSON.parse(fs.readFileSync(ytFile, 'utf8')).searchKey || '').trim() : '';
  if (ytKey && !/^[A-Za-z0-9_-]{20,60}$/.test(ytKey)) throw new Error('production/youtube.json: searchKey doesn\'t look like an API key');
  // Optional, gitignored: production/bpm.json { "apiKey": "…" } (GetSongBPM, free; BPM in the song lookup). Without it, BPM
  // is left for the band to type. The key is visible in the page and can't be limited to our address (docs/audit/2026-11-29-app-audit/song-lookup-providers.md).
  const bpmFile = path.join(__dirname, 'bpm.json');
  const bpmKey = !emulators && fs.existsSync(bpmFile) ? String(JSON.parse(fs.readFileSync(bpmFile, 'utf8')).apiKey || '').trim() : '';
  if (bpmKey && !/^[A-Za-z0-9_-]{16,80}$/.test(bpmKey)) throw new Error('production/bpm.json: apiKey doesn\'t look like an API key');
  // Optional, gitignored: production/lyrics.json { "helperUrl": "https://<name>.<you>.workers.dev" } (the Cloudflare lyrics
  // helper, staging/lyrics-worker; not secret, it holds the Genius token itself and accepts only signed-in band members of
  // the projects and addresses set on it). Without it, lyrics pages come only from MusicBrainz.
  const lyFile = path.join(__dirname, 'lyrics.json');
  const lyricsUrl = !emulators && fs.existsSync(lyFile) ? String(JSON.parse(fs.readFileSync(lyFile, 'utf8').replace(/^\uFEFF/, '')).helperUrl || '').trim() : '';
  if (lyricsUrl && !/^https:\/\/[a-z0-9.-]+\.workers\.dev\/?$/.test(lyricsUrl)) throw new Error('production/lyrics.json: helperUrl must be a https://….workers.dev address');
  // Optional, gitignored: production/oot-band.json { "r968BandIds": ["<the live band's ID>"] } (SWITCHOVER.md, before the day step 4).
  const ootFile = path.join(__dirname, 'oot-band.json');
  const ootBandIds = !emulators && fs.existsSync(ootFile) ? (JSON.parse(fs.readFileSync(ootFile, 'utf8')).r968BandIds || []).map(String) : [];
  for (const id of ootBandIds) if (!/^[A-Za-z0-9_-]{4,64}$/.test(id)) throw new Error('production/oot-band.json: "' + id + '" doesn\'t look like a band ID');
  // Optional, not secret: production/push.json { "bandPushUrl": "https://oot-push-live.<you>.workers.dev" } turns on phone
  // alerts through the live relay (staging/push-worker, deployed as oot-push-live; ALERTS-PLAN.md step 4). The publish
  // workflow writes it from the live-app variable LIVE_PUSH_URL. Without it, no relay: alerts stay off, as today.
  const pushFile = path.join(__dirname, 'push.json');
  const pushUrl = !emulators && fs.existsSync(pushFile) ? String(JSON.parse(fs.readFileSync(pushFile, 'utf8').replace(/^\uFEFF/, '')).bandPushUrl || '').trim() : '';
  if (pushUrl && !LIVE_PUSH_URL_RE.test(pushUrl)) throw new Error('production/push.json: bandPushUrl must be https://oot-push-live.<you>.workers.dev');
  // Optional, not secret: production/assist.json { "url": "https://oot-assist-live.<you>.workers.dev" } turns on the band
  // assistant (Home ⋮ → Assistant) through the live assistant worker (production/LIVE-ASSIST-SETUP.md). The publish workflow
  // writes it from the live-app variable LIVE_ASSIST_URL. Without it, the live app has no Assistant.
  const assistFile = path.join(__dirname, 'assist.json');
  const assistUrl = !emulators && fs.existsSync(assistFile) ? String(JSON.parse(fs.readFileSync(assistFile, 'utf8').replace(/^\uFEFF/, '')).url || '').trim() : '';
  if (assistUrl && !LIVE_ASSIST_URL_RE.test(assistUrl)) throw new Error('production/assist.json: url must be https://oot-assist-live.<you>.workers.dev');
  const { html, stamped } = transformLive(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), { version: sha, emulators, ytKey, bpmKey, lyricsUrl, ootBandIds, pushUrl, assistUrl, appVer: appVersion(ROOT) });
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  // Only files git tracks are published: a stray file at the root of a PC's copy (an export, a photo, notes) never is.
  const tracked = new Set(), trackedDirs = new Set();
  for (const f of execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean)) {
    tracked.add(f);
    const parts = f.split('/'); for (let i = 1; i < parts.length; i++) trackedDirs.add(parts.slice(0, i).join('/'));
  }
  const isTracked = (src) => { const rel = path.relative(ROOT, src).split(path.sep).join('/'); return tracked.has(rel) || trackedDirs.has(rel); };
  for (const name of fs.readdirSync(ROOT)) {
    if (!isTracked(path.join(ROOT, name))) continue;
    if (EXCLUDE.has(name) || name.startsWith('.') || name === 'index.html') continue;
    if (/\.(md|log)$/i.test(name)) continue;
    // Old r9NN files at the repo root that are not app code (the page loads only two of them): only the
    // *_rNNN.js files the page actually loads are shipped.
    if (/_r\d+\.js$/i.test(name) && !(html.includes('src="' + name + '"') || html.includes('src="' + name + '?'))) continue;
    // Internal planning docs (02_HOME_…/, 03_…/, 16_…/) and the tutorial-making tools: not part of the app.
    if (name === 'tools' || (/^\d\d_[A-Z_]+$/.test(name) && fs.statSync(path.join(ROOT, name)).isDirectory())) continue;
    fs.cpSync(path.join(ROOT, name), path.join(out, name), { recursive: true, filter: isTracked });
  }
  fs.writeFileSync(path.join(out, 'index.html'), addDoor(html));
  // What's New: checked, and the newest entry dated today in the published copy (the release procedure commits that date).
  const whatsNew = releaseNotesForBuild(ROOT, out, new Date().toISOString().slice(0, 10));
  const trimmed = trimBuild(out);   // last, after What's New is dated
  fs.writeFileSync(path.join(out, 'BUILD.txt'), `Built from ${sha}${dirty ? ' (TEST BUILD with uncommitted changes)' : ''}${emulators ? ' for local emulators (' + emulators.projectId + ') — NOT for publishing' : ' for ' + LIVE_PROJECT}\n`);
  return { out, sha, stamped, dirty: !!dirty, whatsNew, pushUrl, assistUrl, trimmed };
}

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
  const emulators = args.includes('--emulators') ? { projectId: opt('--project', 'demo-oot-workspace'), firestorePort: opt('--firestore-port', 8085), authPort: opt('--auth-port', 9099) } : null;
  try {
    const r = buildLive({ emulators, allowDirty: !!emulators && args.includes('--allow-dirty'), out: opt('--out', undefined) });
    console.log(`Built ${r.out} from ${r.sha} — ${r.stamped} script/style links versioned (?v=${r.sha}); accounts on; ${r.pushUrl ? 'phone alerts through ' + r.pushUrl : 'phone alerts off (no production/push.json)'}; ${r.assistUrl ? 'assistant through ' + r.assistUrl : 'no assistant (no production/assist.json)'}; ${emulators ? 'EMULATORS (' + emulators.projectId + '), not for publishing' : 'Firebase: ' + LIVE_PROJECT}.`);
    console.log(`What's New: ${r.whatsNew.notes} notes dated ${r.whatsNew.date}${r.whatsNew.unreleased ? ' (stamped today: after publishing, commit that date in js/oot-release-notes.js)' : ' (no new entry: if this release changes anything bandmates use, add one first)'}.`);
    console.log('Nothing was published.');
  } catch (e) { console.error('production build: ' + e.message); process.exit(1); }
}
