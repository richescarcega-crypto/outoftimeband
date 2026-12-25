#!/usr/bin/env node
// Prints one blind-set run's results as GitHub notices (assist-eval workflow): `notices.mjs <dir> <set> scores|raw`.
// GitHub keeps at most 10 notices a step, so the workflow calls this once per set and kind. No secret is printed.
import fs from 'node:fs';
import path from 'node:path';
const [dir, set, kind] = process.argv.slice(2);
const esc = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const notice = (title, body) => console.log('::notice title=' + title + '::' + esc(body));
const txtF = path.join(dir, set + '.txt'), jsonF = path.join(dir, set + '.json');
if (kind === 'scores' && fs.existsSync(txtF)) {
  const [head, fails = ''] = fs.readFileSync(txtF, 'utf8').split('\nFailures:');
  notice('Set ' + set + ' scores', head.trim());
  const lines = fails.trim().split('\n');
  for (let i = 0, k = 1; i < lines.length && k <= 8; i += 50, k++) notice('Set ' + set + ' failures ' + k, lines.slice(i, i + 50).join('\n'));
}
if (kind === 'raw' && fs.existsSync(jsonF)) {
  const rows = JSON.parse(fs.readFileSync(jsonF, 'utf8')).rows.map((r) => [r.id, r.raw == null ? null : typeof r.raw === 'string' ? r.raw : JSON.stringify(r.raw)]);
  for (let i = 0, k = 1; i < rows.length && k <= 9; i += 12, k++) notice('Set ' + set + ' raw ' + k, JSON.stringify(Object.fromEntries(rows.slice(i, i + 12))));
}
