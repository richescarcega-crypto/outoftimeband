// SHARD-U1: the browser suite split into groups for GitHub (scripts/browser-shard.mjs). No file is left out or run twice.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { suiteFiles, shards } from '../scripts/browser-shard.mjs';

test('SHARD-U1 every browser file runs in exactly one of four groups of about equal time, in the suite\'s order', () => {
  const files = suiteFiles(), seconds = JSON.parse(fs.readFileSync(new URL('../browser/durations.json', import.meta.url), 'utf8'));
  assert.ok(files.length > 50);
  for (const f of files) assert.ok(fs.existsSync(new URL('../' + f, import.meta.url)), f);
  const g = shards(files, seconds, 4);
  assert.deepEqual(g.flat().sort(), [...files].sort(), 'each file exactly once');
  for (const part of g) assert.deepEqual(part, files.filter((f) => part.includes(f)), 'the suite\'s order kept');
  const t = g.map((p) => p.reduce((s, f) => s + (seconds[f] ?? 30), 0));
  assert.ok(Math.max(...t) - Math.min(...t) < 240, 'groups within 4 minutes of each other: ' + t.join(', '));
  assert.deepEqual(shards(['a', 'b', 'c'], { a: 60 }, 2), [['a'], ['b', 'c']], 'a new file counts 30 s');
});
