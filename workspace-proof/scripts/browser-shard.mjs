#!/usr/bin/env node
// Split the browser suite (the files in package.json's test:browser, the one list) into N groups of about equal run
// time, so GitHub runs them side by side: staging updates in about 15–20 minutes instead of an hour.
//
//   node scripts/browser-shard.mjs 2 4        → the files for group 2 of 4, one per line
//   npm run test:browser:shard -- 2 4         → run group 2 of 4 in the emulators
//
// Each file stays whole and keeps its place in the suite's order within its group (tests in one file build on each
// other). Run times come from browser/durations.json (seconds, measured from a full run); a new file counts as 30 s
// until the table is refreshed. Every file lands in exactly one group (SHARD-U1).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { countCrashes } from './db-crash-count.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

export function suiteFiles(pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))) {
  return pkg.scripts['test:browser'].match(/browser\/[\w.-]+\.browser\.test\.mjs/g) || [];
}

/** -> N arrays of files: longest first onto the lightest group, then each group in the suite's order. */
export function shards(files, seconds, n) {
  const groups = Array.from({ length: n }, () => ({ total: 0, files: [] }));
  const order = new Map(files.map((f, i) => [f, i]));
  [...files].sort((a, b) => (seconds[b] ?? 30) - (seconds[a] ?? 30) || order.get(a) - order.get(b)).forEach((f) => {
    const g = groups.reduce((lo, x) => (x.total < lo.total ? x : lo));
    g.files.push(f); g.total += seconds[f] ?? 30;
  });
  return groups.map((g) => g.files.sort((a, b) => order.get(a) - order.get(b)));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2).filter((a) => a !== '--run');
  const run = process.argv.includes('--run');
  const i = Number(args[0]), n = Number(args[1]);
  if (!Number.isInteger(n) || n < 1 || !Number.isInteger(i) || i < 1 || i > n) { console.error('Usage: browser-shard.mjs <group> <groups> [--run]'); process.exit(2); }
  const seconds = JSON.parse(fs.readFileSync(path.join(ROOT, 'browser/durations.json'), 'utf8'));
  const mine = shards(suiteFiles(), seconds, n)[i - 1];
  if (!run) { console.log(mine.join('\n')); process.exit(0); }
  console.log(`Browser group ${i} of ${n}: ${mine.length} files, about ${Math.round(mine.reduce((s, f) => s + (seconds[f] ?? 30), 0) / 60)} min`);
  const inner = 'node --test --test-concurrency=1 ' + mine.join(' ');
  const crashes = countCrashes();
  const r = spawnSync('npx', ['firebase', 'emulators:exec', '--only', 'firestore,auth', '--project', 'demo-oot-workspace', inner], { cwd: ROOT, stdio: 'inherit', env: crashes.env });
  process.exit(crashes.done(r.status ?? 1));
}
