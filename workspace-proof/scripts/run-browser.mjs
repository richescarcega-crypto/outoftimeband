#!/usr/bin/env node
// Run chosen browser test files (or a named group) in the local emulators: a minute or two instead of the full suite.
//
//   npm run test:browser:some -- browser/migration.browser.test.mjs
//   npm run test:browser:some -- browser/migration.browser.test.mjs --name 'MIG1|MIG2|MIG3'
//   npm run test:browser:some -- --group home
//
// --name is node's --test-name-pattern. Tests that build on earlier ones in the same file (the MIG story) need those
// earlier tests in the pattern too: MIG5 needs MIG1–MIG3.
// Reproduce a CI failure with its file first, then run the group for the area you changed, then the full suite.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { countCrashes } from './db-crash-count.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// Files that read the Home layout: a change to anything shown on Home (notices, cards, the photo panel) can move them.
const GROUPS = {
  home: ['migration', 'homelayout', 'homereminders', 'hometwin', 'homepills', 'homephoto', 'home-calendar', 'galaxyreview', 'designaudit', 'phoneaudit', 'homegaps', 'homelogo', 'homevote', 'rehvotecard', 'rehcardtap', 'rehdelete', 'mediasheet', 'homephotohint', 'logo'],
  migration: ['migration', 'upgrade', 'r968closed', 'r968dupes'],
  songs: ['songs', 'songlookup', 'songtiming', 'sugsearch', 'songpicker', 'adddrawer', 'setlistflow'],
  calendar: ['calendaredit', 'calendarviews', 'nextgig', 'gigflow', 'agendafilter', 'phonecal', 'eventtypes', 'privacy', 'sharesched', 'calkeyspot'],
  tutorials: ['help', 'tutorial-join', 'tutorial-overview']
};

const args = process.argv.slice(2);
const files = [];
let name = '';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--name') name = args[++i] || '';
  else if (args[i] === '--group') {
    const g = GROUPS[args[++i]];
    if (!g) { console.error('Groups: ' + Object.keys(GROUPS).join(', ')); process.exit(2); }
    files.push(...g.map((f) => `browser/${f}.browser.test.mjs`));
  } else files.push(args[i]);
}
if (!files.length) { console.error('Give test files or --group <' + Object.keys(GROUPS).join('|') + '>'); process.exit(2); }
for (const f of files) {
  if (!/^[\w./-]+$/.test(f)) { console.error('Unexpected file name: ' + f); process.exit(2); }
  if (!fs.existsSync(path.join(ROOT, f))) { console.error('No such test file: ' + f); process.exit(2); }
}
if (name && !/^[\w |.()-]+$/.test(name)) { console.error('Keep --name to letters, digits, spaces and | ( ) . -'); process.exit(2); }

const inner = 'node --test --test-concurrency=1' + (name ? ` --test-name-pattern='${name}'` : '') + ' ' + files.join(' ');
const crashes = countCrashes();
const r = spawnSync('npx', ['firebase', 'emulators:exec', '--only', 'firestore,auth', '--project', 'demo-oot-workspace', inner], { cwd: ROOT, stdio: 'inherit', env: crashes.env });
process.exit(crashes.done(r.status ?? 1));
