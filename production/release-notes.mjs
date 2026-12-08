// What's New at publish time (CHECKLIST WN-1): refuse notes that aren't written for bandmates, and date the newest
// ('unreleased') entry in the published copy. Used by production/build-live.mjs and staging/build-staging.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

export function releaseNotesForBuild(rootDir, outDir, isoDate) {
  const file = path.join(rootDir, 'js', 'oot-release-notes.js');
  delete require.cache[require.resolve(file)];
  const R = require(file);
  const problems = R.check(R.RELEASES);
  if (problems.length) throw new Error('What\'s New (js/oot-release-notes.js) isn\'t ready to publish:\n - ' + problems.join('\n - '));
  const top = R.RELEASES[0];
  const unreleased = top.date === 'unreleased';
  // A second publish on the same day: '2026-12-08-2' (then -3 …), so phones that saw the first one show this as new.
  const sameDay = R.RELEASES.filter((r) => r.date === isoDate || String(r.date).startsWith(isoDate + '-')).length;
  if (unreleased && sameDay) isoDate = isoDate + '-' + (sameDay + 1);
  if (outDir) {
    const src = fs.readFileSync(file, 'utf8');
    const n = src.split("date: 'unreleased'").length - 1;
    if (unreleased && n !== 1) throw new Error('expected one unreleased entry in js/oot-release-notes.js, found ' + n);
    fs.mkdirSync(path.join(outDir, 'js'), { recursive: true });
    fs.writeFileSync(path.join(outDir, 'js', 'oot-release-notes.js'), unreleased ? src.replace("date: 'unreleased'", `date: '${isoDate}'`) : src);
  }
  return { date: unreleased ? isoDate : top.date, notes: top.notes.length, unreleased };
}
