#!/usr/bin/env node
// FILES-MIXED: is an update safe on a phone that has some of its files and some of the ones before? (browser/mixed-files.check.mjs)
//
//   node scripts/mix-check.mjs                            what was live when HEAD was made -> HEAD
//   node scripts/mix-check.mjs <old> <new>                any two commits; the changed app files are found by themselves
//   node scripts/mix-check.mjs <old> <new> --only js/oot-app.js,js/oot-legal.js
//   node scripts/mix-check.mjs <old> <new> --config firebase.mine.json     other emulator ports
//
// Every changed file under index.html, js/ and css/ is swapped, both ways, in five situations each: about half a minute a
// swap. Run it from the branch being checked (its test files and database rules are used).
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2), take = (f) => { const i = args.indexOf(f); return i < 0 ? '' : args.splice(i, 2)[1] || ''; };
const only = take('--only'), config = take('--config'), [old = '', now = ''] = args;
if (args.length > 2 || args.some((a) => !/^[\w./~^-]+$/.test(a) || a.startsWith('-'))) { console.error('Usage: node scripts/mix-check.mjs [<old> [<new>]] [--only file,file] [--config firebase.json]'); process.exit(2); }
const r = spawnSync('npx', ['firebase', ...(config ? ['--config', config] : []), 'emulators:exec', '--only', 'firestore,auth', '--project', 'demo-oot-workspace', 'node --test --test-concurrency=1 browser/mixed-files.check.mjs'],
  { cwd: ROOT, stdio: 'inherit', env: Object.assign({}, process.env, { OOT_MIX_OLD: old, OOT_MIX_NEW: now, OOT_MIX_ONLY: only }) });
process.exit(r.status ?? 1);
