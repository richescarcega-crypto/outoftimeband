#!/usr/bin/env node
// Publishes the band app to the usual address in one guarded step (Rich, Dec 10: "update the original app without me
// reviewing it"). Run on Rich's PC, in the repo folder, by Rich or by a Claude session he starts there:
//
//   node production/publish-live.mjs            → checks, builds and publishes the newest tested commit
//   node production/publish-live.mjs --dry-run  → every check and the build, but nothing is pushed
//   node production/publish-live.mjs --rollback → puts the previous published version back (one step)
//   add --rules-are-live only after Rich has deployed the matching database rules himself
//
// It refuses to publish (and changes nothing) when:
//   - any GitHub check on the commit isn't finished and green (all of them, at least 10);
//   - the database rules changed since the version that is live now (rules go out first, by Rich, with his approval);
//   - app files have uncommitted changes, or the commit isn't on the development branch;
//   - the built copy would carry a private file or anything that looks like a secret (a GitHub token, a private key,
//     a service-account file, an export of the band's data).
// It never signs in to Firebase, never changes database rules or data, and pushes only to `main` of this repo with
// the PC's saved GitHub token (limited to this one repository).
// The same script runs in .github/workflows/publish-live.yml (Dec 10, approved by Rich): a push of
// production/publish-request.json to the development branch publishes without the PC; changed rules wait for Rich's
// approval on GitHub (the live-rules environment) and are deployed there first, then --rules-are-live is passed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isPrivateBandImage } from '../workspace-proof/migration/band-images.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = process.env.GITHUB_REPOSITORY || 'richescarcega-crypto/outoftimeband';
// Where the live site is served from. Today the same repository's `main`; once development moves to a private repository
// (CODE-PRIVATE), the repository variable OOT_SITE_REPO names the public site-only repository that keeps the address.
const SITE_REPO = process.env.OOT_SITE_REPO || REPO;
const BRANCH = 'claude/peaceful-maxwell-hw7kjr';
const PUB = path.join(os.tmpdir(), 'oot-publish');
const RULE_PATHS = ['workspace-proof/firestore.rules', 'production/firestore.r968-closed.rules', 'production/firestore.indexes.json'];
const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');

const git = (a, cwd = ROOT) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const say = (m) => console.log(m);
function stop(m) { console.error('\nNOT PUBLISHED: ' + m); process.exit(1); }

/** The published copy must not carry private files or secrets. Returns the problems found. */
export function leakCheck(dir) {
  const bad = [];
  const NAMES = /^(youtube|bpm|lyrics|oot-band)\.json$|service-account|r968-export|gha-creds-|\.env$|\.pem$|\.key$/i;
  const SECRETS = [/github_pat_[A-Za-z0-9_]{20,}/, /\bghp_[A-Za-z0-9]{30,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /"private_key"\s*:/, /"type"\s*:\s*"service_account"/];
  (function walk(d) {
    for (const n of fs.readdirSync(d)) {
      const p = path.join(d, n), rel = path.relative(dir, p);
      if (n === '.git') continue;
      const st = fs.statSync(p);
      if (st.isDirectory()) { walk(p); continue; }
      if (NAMES.test(n)) bad.push(rel + ' (a private file)');
      if (isPrivateBandImage(n)) bad.push(rel + ' (a picture of the band\'s members: these stay private, PHOTOS-PRIVATE)');
      if (st.size < 8e6 && /\.(html|js|json|txt|css|map|webmanifest)$/i.test(n)) {
        const t = fs.readFileSync(p, 'utf8');
        for (const re of SECRETS) if (re.test(t)) { bad.push(rel + ' (looks like it holds a secret: ' + re.source.slice(0, 24) + '…)'); break; }
      }
    }
  })(dir);
  return bad;
}

async function checksGreen(sha) {
  const headers = { 'User-Agent': 'oot-publish', Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN; // in the publish workflow
  const r = await fetch(`https://api.github.com/repos/${REPO}/commits/${sha}/check-runs?per_page=100`, { headers });
  if (!r.ok) stop('could not read the GitHub checks (' + r.status + ')');
  const runs = (await r.json()).check_runs || [];
  const notDone = runs.filter((c) => c.status !== 'completed');
  const failed = runs.filter((c) => c.status === 'completed' && !['success', 'skipped', 'neutral'].includes(c.conclusion));
  return { runs, notDone, failed, ok: runs.length >= 10 && !notDone.length && !failed.length };
}

function freshClone() {
  fs.rmSync(PUB, { recursive: true, force: true });
  git(['clone', '-q', '--depth', '2', '--single-branch', '--branch', 'main', `https://github.com/${SITE_REPO}.git`, PUB]);
}

async function rollback() {
  freshClone();
  const head = git(['log', '--oneline', '-1'], PUB), prev = git(['rev-parse', 'HEAD~1'], PUB);
  say('Live now: ' + head + '\nPutting back: ' + git(['log', '--oneline', '-1', prev], PUB));
  const c = git(['commit-tree', prev + '^{tree}', '-p', 'HEAD', '-m', 'Roll back to the previous app version'], PUB);
  if (DRY) return say('Dry run: nothing pushed.');
  git(['push', '-q', 'origin', c + ':main'], PUB);
  say('Rolled back. Pages commit ' + c.slice(0, 7) + '. Phones get it within about 10 minutes.');
}

async function publish() {
  if (!fs.existsSync(path.join(ROOT, 'production', 'build-live.mjs'))) stop('run this from the repo folder');
  const dirty = git(['status', '--porcelain', '--untracked-files=no']);
  if (dirty) stop('this folder has uncommitted changes:\n' + dirty);
  say('1. Getting the newest tested version…');
  git(['fetch', '-q', 'origin', BRANCH]);
  const sha = args.find((a) => /^[0-9a-f]{7,40}$/.test(a)) || git(['rev-parse', 'FETCH_HEAD']);
  try { git(['merge-base', '--is-ancestor', sha, 'FETCH_HEAD']); } catch { stop(sha + ' is not on ' + BRANCH); }
  say('   candidate ' + git(['log', '--oneline', '-1', sha]));

  say('2. Checking that every GitHub check passed…');
  const ci = await checksGreen(sha);
  if (!ci.ok) stop(`checks on ${sha.slice(0, 7)}: ${ci.runs.length} found, ${ci.notDone.length} still running, ${ci.failed.length} failed` +
    (ci.failed.length ? ' (' + ci.failed.map((c) => c.name).join(', ') + ')' : '') + '. Publish only a fully green commit.');
  say(`   ${ci.runs.length} checks, all green`);

  say('3. Checking what is live now…');
  freshClone();
  const liveBuild = fs.existsSync(path.join(PUB, 'BUILD.txt')) ? fs.readFileSync(path.join(PUB, 'BUILD.txt'), 'utf8') : '';
  const liveSha = (liveBuild.match(/Built from ([0-9a-f]{7,40})/) || [])[1];
  const pagesBefore = git(['rev-parse', 'HEAD'], PUB);
  if (!liveSha) stop('could not tell which version is live (BUILD.txt on main)');
  say('   live: ' + liveSha.slice(0, 7) + ' (Pages ' + pagesBefore.slice(0, 7) + ', the rollback point)');
  try { git(['cat-file', '-e', liveSha + '^{commit}']); } catch { git(['fetch', '-q', 'origin', liveSha]); }
  const rulesChanged = git(['diff', '--name-only', liveSha, sha, '--', ...RULE_PATHS]);
  if (rulesChanged && !args.includes('--rules-are-live')) stop('the database rules changed since the live version (' + rulesChanged.split('\n').join(', ') + '). ' +
    'Rules go live first, by Rich, with his approval; once they are deployed, run this again with --rules-are-live.');
  if (rulesChanged) say('   rules changed (' + rulesChanged.split('\n').join(', ') + '); Rich confirmed they are deployed (--rules-are-live)');
  if (liveSha.startsWith(sha) || sha.startsWith(liveSha)) stop('that version is already live');
  let older = false;
  try { git(['merge-base', '--is-ancestor', sha, liveSha]); older = true; } catch { /* newer than the live version: go on */ }
  if (older) stop('that version is older than the live one. To go back a version, use the rollback, never a publish.');

  say('4. Building…');
  const back = git(['rev-parse', 'HEAD']);
  git(['checkout', '-q', '--detach', sha]);
  let out;
  try { out = execFileSync(process.execPath, [path.join(ROOT, 'production', 'build-live.mjs')], { cwd: ROOT, encoding: 'utf8' }); }
  finally { git(['checkout', '-q', '--detach', back]); }
  say(out.split('\n').filter((l) => /What's New|Built /.test(l)).map((l) => '   ' + l.slice(0, 160)).join('\n'));

  say('5. Checking the built copy for private files and secrets…');
  const dist = path.join(ROOT, 'production', 'dist');
  const leaks = leakCheck(dist);
  if (leaks.length) stop('the built copy would carry:\n  ' + leaks.join('\n  '));
  say('   clean');

  say('6. Publishing…');
  for (const n of fs.readdirSync(PUB)) if (n !== '.git') fs.rmSync(path.join(PUB, n), { recursive: true, force: true });
  fs.cpSync(dist, PUB, { recursive: true });
  fs.writeFileSync(path.join(PUB, '.nojekyll'), ''); // GitHub Pages serves the files as they are (no Jekyll step), as before
  const leaks2 = leakCheck(PUB);
  if (leaks2.length) stop('the publish copy would carry:\n  ' + leaks2.join('\n  '));
  git(['add', '-A'], PUB);
  git(['commit', '-q', '-m', 'Publish ' + sha.slice(0, 7)], PUB);
  say('   ' + git(['diff', '--stat', 'HEAD~1', 'HEAD'], PUB).split('\n').pop().trim());
  if (DRY) return say('\nDry run: everything passed; nothing was pushed.');
  git(['push', '-q', 'origin', 'HEAD:main'], PUB);
  const pagesAfter = git(['rev-parse', 'HEAD'], PUB);
  say(`\nPUBLISHED ${sha.slice(0, 7)} — Pages ${pagesBefore.slice(0, 7)}..${pagesAfter.slice(0, 7)}. Phones get it within about 10 minutes.` +
    `\nUndo: node production/publish-live.mjs --rollback`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
/** --rules-check <sha>: prints rules_changed=true|false (the rules differ from the live version's), for the workflow. */
async function rulesCheck() {
  const sha = args.find((a) => /^[0-9a-f]{7,40}$/.test(a));
  if (!sha) stop('--rules-check needs a commit');
  freshClone();
  const liveBuild = fs.existsSync(path.join(PUB, 'BUILD.txt')) ? fs.readFileSync(path.join(PUB, 'BUILD.txt'), 'utf8') : '';
  const liveSha = (liveBuild.match(/Built from ([0-9a-f]{7,40})/) || [])[1];
  if (!liveSha) stop('could not tell which version is live (BUILD.txt)');
  try { git(['cat-file', '-e', liveSha + '^{commit}']); } catch { git(['fetch', '-q', 'origin', liveSha]); }
  const changed = git(['diff', '--name-only', liveSha, sha, '--', ...RULE_PATHS]);
  say('live ' + liveSha.slice(0, 7) + ', candidate ' + sha.slice(0, 7) + ': ' + (changed ? 'rules changed (' + changed.split('\n').join(', ') + ')' : 'rules unchanged'));
  say('rules_changed=' + (changed ? 'true' : 'false'));
}

if (isMain) (args.includes('--rollback') ? rollback() : args.includes('--rules-check') ? rulesCheck() : publish()).catch((e) => stop(e.message));
