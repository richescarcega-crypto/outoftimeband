// APP-VERSION (the bandleader, Dec 27: "I never know whether I'm looking at the most current version"). A number that goes
// up by itself with every publish, carrying on from the original app's last one (r968): 968 + how many publish requests
// the commit's history holds, + 1. Shown with the build's date at the top of What's new, on its line in Home ⋮, and in
// App version & updates. Nobody types it, so it can't be forgotten.
import { execFileSync } from 'node:child_process';
export const LAST_ORIGINAL = 968;
export function appVersion(root, now = new Date()) {
  const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' }).trim();
  // On GitHub the count must be right (it is what bands see); a partial copy on a developer's machine may count low.
  if (process.env.GITHUB_ACTIONS && git('rev-parse', '--is-shallow-repository') === 'true') throw new Error('the version number needs the full git history (fetch-depth: 0)');
  // Every side of the history counts. Without --full-history git skips one side of a join, and the Jan 1 and Jan 2
  // releases both came out as 1043 (VERSION-SAME).
  const n = Number(git('rev-list', '--full-history', '--no-merges', '--count', 'HEAD', '--', 'production/publish-request.json'));
  if (process.env.GITHUB_ACTIONS && !(n > 0)) throw new Error('no publish requests found in the history: cannot number this version');
  return { n: LAST_ORIGINAL + n + 1, at: now.toISOString() };
}
export const versionLine = (v) => 'window.OOT_APP_VERSION = ' + JSON.stringify({ n: Number(v.n), at: String(v.at) }) + '; // production/app-version.mjs';
