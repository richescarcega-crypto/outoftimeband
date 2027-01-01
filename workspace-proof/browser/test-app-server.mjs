// Local test build of the real Out of Time app (index.html) for browser tests.
//
// The build is made in memory and served on 127.0.0.1 only. It changes nothing
// in the repo. Compared with index.html it:
//   - loads Firebase 10.7.1 compat bundles from node_modules (same version r968
//     loads from gstatic) instead of the CDN, and adds auth-compat 10.7.1;
//   - swaps the production Firebase config for the emulator-only demo project;
//   - connects Firestore and Auth to the local emulators before any read/write;
//   - reads ?setlists=band&band=<id>&as=<email> to choose setlist storage and to
//     sign in to the Auth emulator (no query = r968 legacy behavior).
// The build refuses to produce output if any production project setting remains.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { standInFor } from '../migration/band-images.mjs';
import { trimText, trimHtml } from '../../production/trim.mjs';

// OOT_TRIM=1: serve the app's scripts and styles trimmed, exactly as the published copy has them.
const trimmed = new Map();
function appFile(file, rel) {
  if (process.env.OOT_TRIM !== '1' || !/^(js|css)\/.*\.(js|css)$/.test(rel) || /\.min\./.test(rel)) return fs.readFileSync(file);
  const key = file + ':' + fs.statSync(file).mtimeMs;
  if (!trimmed.has(key)) trimmed.set(key, trimText(rel, fs.readFileSync(file, 'utf8')));
  return trimmed.get(key);
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '../..');
const FIREBASE_1071_DIR = path.join(__dirname, '..', 'node_modules', 'firebase-10-7-1');

export const FIREBASE_VERSION = '10.7.1';
export const TEST_PASSWORD = 'demo-password-123';
const PROD_MARKERS = ['outoftimeband-27c19', 'AIzaSy', '310888502812', 'gstatic.com/firebasejs'];

function replaceOnce(html, search, replacement, label) {
  const count = html.split(search).length - 1;
  if (count !== 1) throw new Error(`test build: expected exactly one ${label}, found ${count}`);
  return html.replace(search, replacement);
}

/**
 * `sourceHtml` builds from another copy of index.html (e.g. r968 from git) so the
 * tests can compare the current screen with the original side by side.
 */
export function buildTestApp({ projectId, firestorePort, authPort, sourceHtml }) {
  if (!String(projectId).startsWith('demo-')) throw new Error('test build: project id must start with demo-');
  let html = sourceHtml != null ? sourceHtml : fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');

  // 1. Firebase SDK: same 10.7.1 compat bundles, served locally.
  for (const name of ['app', 'firestore', 'messaging']) {
    const cdn = `<script src="https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-${name}-compat.js"></script>`;
    const local = `<script src="/__vendor/firebase/${FIREBASE_VERSION}/firebase-${name}-compat.js"></script>`;
    html = replaceOnce(html, cdn, name === 'firestore'
      ? local + `\n<script src="/__vendor/firebase/${FIREBASE_VERSION}/firebase-auth-compat.js"></script>`
      : local, `firebase-${name}-compat ${FIREBASE_VERSION} script tag`);
  }

  // 2. Emulator-only project config.
  const configRe = /const firebaseConfig = \{[\s\S]*?\};/;
  if (!configRe.test(html)) throw new Error('test build: firebaseConfig block not found');
  html = html.replace(configRe, [
    'const firebaseConfig = {',
    '  apiKey: "demo-api-key",',
    `  authDomain: "${projectId}.firebaseapp.test",`,
    `  projectId: "${projectId}",`,
    '  appId: "demo-app-id"',
    '};'
  ].join('\n'));

  // 3. Connect to the local emulators before any Firestore use, then pick setlist mode.
  html = replaceOnce(html, 'var db = firebase.firestore();', [
    'var db = firebase.firestore();',
    '// TEST BUILD ONLY — local emulators.',
    `db.useEmulator('127.0.0.1', ${firestorePort});`,
    `firebase.auth().useEmulator('http://127.0.0.1:${authPort}', { disableWarnings: true });`,
    // Count every top-level collection the page touches (reads and writes both start here).
    "(function(){ window.__fsTop = {}; ['collection','doc','collectionGroup'].forEach(function(n){ var orig = db[n]; db[n] = function(p){ try { var top = String(p).split('/')[0]; window.__fsTop[top] = (window.__fsTop[top] || 0) + 1; } catch(e){} return orig.apply(db, arguments); }; }); })();",
    '(function(){',
    '  var q = new URLSearchParams(window.location.search);',
    "  var mode = q.get('setlists');",
    "  if(mode === 'band') window.OOT_DATA_CONFIG = { setlists: { mode: 'band', bandId: q.get('band') || '' } };",
    "  else if(mode && mode !== 'legacy') window.OOT_DATA_CONFIG = { setlists: { mode: mode } };",
    "  if(q.get('accounts') === '1') window.OOT_ACCOUNTS = true; // stands in for the deploy setting that turns accounts on",
    "  if(q.get('google') === '0') window.OOT_GOOGLE_SIGNIN = false; // stands in for switching Google off",
    "  if(q.get('google') === '1') { window.OOT_GOOGLE_SIGNIN = true; // the stand-in Google window below",
    // Google's sign-in script (apis.google.com) can't load here, so its window is a stand-in page on this server
    // (/__fake-google) that hands the chosen fictional account to the Auth emulator as a Google sign-in. (?accounts=1 so
    // the harness's first-run script, which also runs in that window, doesn't plant an original-app name.)
    "    var A = firebase.auth(); A.signInWithPopup = function(){ return new Promise(function(res, rej){",
    "      var w = window.open('/__fake-google?accounts=1', 'fakegoogle', 'width=420,height=640'); if(!w) return rej({ code: 'auth/popup-blocked' });",
    "      var done = false; function onMsg(e){ if(e.source !== w || !e.data || e.data.fakeGoogle !== 1) return; done = true; window.removeEventListener('message', onMsg); clearInterval(t); try { w.close(); } catch(x){}",
    "        var tok = JSON.stringify({ sub: 'g-' + e.data.email, email: e.data.email, email_verified: true, name: e.data.name });",
    "        A.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(tok)).then(res, rej); }",
    "      window.addEventListener('message', onMsg);",
    "      var t = setInterval(function(){ if(w.closed && !done){ clearInterval(t); window.removeEventListener('message', onMsg); rej({ code: 'auth/popup-closed-by-user' }); } }, 250);",
    "    }); }; }",
    "  var as = q.get('as');",
    `  if(as) firebase.auth().signInWithEmailAndPassword(as, '${TEST_PASSWORD}').catch(function(e){ console.warn('[test-build] sign-in failed', e && e.code); });`,
    '})();'
  ].join('\n'), 'Firestore init line');

  html = html.replace('<head>', '<head>\n<!-- OOT LOCAL TEST BUILD — emulators only; never deploy -->');

  for (const marker of PROD_MARKERS) {
    if (html.includes(marker)) throw new Error(`test build: production marker still present: ${marker}`);
  }
  // The published builds put this class on <html>; here it follows ?accounts=1 (css/oot-accounts.css: FIRST-OPEN-SPEED).
  html = html.replace('</head>', "<script>if(new URLSearchParams(location.search).get('accounts')==='1')document.documentElement.classList.add('oot-accounts-on')</script>\n</head>");
  return process.env.OOT_TRIM === '1' ? trimHtml(html) : html;
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.map': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.vtt': 'text/vtt; charset=utf-8'
};

function send(res, status, body, type, cache) {
  res.writeHead(status, { 'Content-Type': type || 'text/plain; charset=utf-8', 'Cache-Control': cache || 'no-store' });
  res.end(body);
}

/** Starts the static server on 127.0.0.1 with a random port. */
export async function startTestAppServer(opts) {
  let html = buildTestApp(opts);
  // A test can serve an earlier build's page and files (e.g. from a git commit) and switch back,
  // on the same origin, so a signed-in owner keeps their session across the two builds.
  let overrides = {};
  let cacheControl = opts.cacheControl || '';
  const vendorPrefix = `/__vendor/firebase/${FIREBASE_VERSION}/`;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    let p = decodeURIComponent(url.pathname);
    // basePath: serve the app under a folder, as GitHub Pages serves Out of Time at /outoftimeband/.
    const base = opts.basePath || '';
    if (base && !p.startsWith('/__vendor/')) {
      if (p === base) { res.writeHead(301, { Location: base + '/' + (url.search || '') }); return res.end(); }
      if (!p.startsWith(base + '/')) return send(res, 404, 'not found');
      p = p.slice(base.length);
    }
    // cacheControl: e.g. 'max-age=600', as GitHub Pages serves the original app (default: never cached).
    if (p === '/' || p === '/index.html') return send(res, 200, html, TYPES['.html'], cacheControl);
    // GOOGLE-SIGNIN tests: a stand-in for Google's account window (see the ?google=1 lines above).
    if (p === '/__fake-google') return send(res, 200, '<!doctype html><meta name="viewport" content="width=device-width"><title>Google (test stand-in)</title>' +
      '<form id="f"><label>Email <input id="email-input" type="email"></label><label>Name <input id="display-name-input"></label>' +
      '<button id="sign-in" type="submit">Sign in with Google</button></form><script>document.getElementById("f").onsubmit=function(e){e.preventDefault();' +
      'window.opener.postMessage({fakeGoogle:1,email:document.getElementById("email-input").value,name:document.getElementById("display-name-input").value},"*");};</script>', TYPES['.html']);
    // SHOW-1: the app's service worker without OneSignal's push part (cdn.onesignal.com can't load here). TEST BUILD ONLY.
    if (p === '/OneSignalSDKWorker.js' && !Object.prototype.hasOwnProperty.call(overrides, p)) {
      const sw = fs.readFileSync(path.join(REPO_ROOT, 'OneSignalSDKWorker.js'), 'utf8').replace(/^importScripts\("https:\/\/cdn\.onesignal\.com[^\n]*\n?/m, '// (test build: OneSignal push left out)\n');
      return send(res, 200, sw, TYPES['.js'], cacheControl);
    }
    if (overrides[p] === null) return send(res, 404, 'not found');   // a file that build doesn't have
    if (Object.prototype.hasOwnProperty.call(overrides, p)) return send(res, 200, overrides[p], TYPES[path.extname(p).toLowerCase()] || 'application/octet-stream', cacheControl);
    if (p.startsWith(vendorPrefix)) {
      const name = p.slice(vendorPrefix.length);
      if (!/^firebase-[a-z-]+-compat\.js(\.map)?$/.test(name)) return send(res, 404, 'not found');
      const file = path.join(FIREBASE_1071_DIR, name);
      if (!fs.existsSync(file)) return send(res, 404, 'not found');
      return send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)]);
    }
    const file = path.resolve(REPO_ROOT, '.' + p);
    const rel = path.relative(REPO_ROOT, file);
    if (rel.startsWith('..') || rel.split(path.sep).some((seg) => seg.startsWith('.') || seg === 'node_modules' || seg === 'workspace-proof')) {
      return send(res, 404, 'not found');
    }
    // PHOTOS-PRIVATE: the original app's pictures of the band's members are no longer in the repository. A page asking
    // for one (r968's build, served by the tests) gets a fictional stand-in of the same size, never a real picture.
    if ((!fs.existsSync(file) || !fs.statSync(file).isFile()) && path.dirname(rel) === '.' && standInFor(rel)) return send(res, 200, fs.readFileSync(standInFor(rel)), TYPES['.png'], cacheControl);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, 'not found');
    return send(res, 200, appFile(file, rel), TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', cacheControl);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    origin: `http://127.0.0.1:${port}`,
    /** Serve another build: its index.html source and any files by path ({'/js/x.js': '...'}; null = it has no such file); none = this repo. */
    useBuild: (build) => { html = buildTestApp(Object.assign({}, opts, { sourceHtml: build && build.html != null ? build.html : null })); overrides = (build && build.files) || {}; if (build && build.cacheControl != null) cacheControl = build.cacheControl; },
    close: () => new Promise((resolve) => server.close(resolve))
  };
}
