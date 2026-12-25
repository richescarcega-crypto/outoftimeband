#!/usr/bin/env node
// Builds the table in docs/audit/2026-11-29-app-audit/CLOSE-BACK-AUDIT.md from the walk the browser test writes
// (closeback.browser.test.mjs with OOT_WRITE_CLOSEBACK_SAMPLES=1: walk-before.json from the previous build,
// walk-after.json from this one). Prints the table rows (Markdown) to stdout.
//
//   node samples-tools/closeback-audit.mjs > /tmp/rows.md
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'close-back');
const read = (n) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, n), 'utf8')); } catch (e) { return []; } };
const before = read('walk-before.json'), after = read('walk-after.json');
const key = (r) => [r.who, r.from, String(r.item || '').replace(/\s*\d+$/, '')].join(' | ');
const B = new Map(before.map((r) => [key(r), r]));
const ctl = (c) => !c ? '**none**' : (c.kind === 'x' ? (c.std ? 'standard ×' : '× (other)') : c.kind === 'back' ? '‹ Back' : 'Cancel') + ', ' + c.where + ', ' + c.w + '×' + c.h + (c.ring || c.w >= 44 ? '' : ' (tap area under 44)');
const esc = (s) => String(s == null ? '' : s).replace(/\|/g, '/').replace(/\n/g, ' ');
const rows = [];
rows.push('| Who | Opened from | Screen | Kind | Close control before | Close control now | Back before | Back now | History (open → after Back) |');
rows.push('|---|---|---|---|---|---|---|---|---|');
const seen = new Set();
for (const r of after) {
  const k = key(r); if (seen.has(k)) continue; seen.add(k);
  const b = B.get(k);
  rows.push('| ' + [r.who, r.from, r.item, r.kind || '', b ? ctl(b.ctl) : '(not walked)', /no screen|goes to tab/.test(r.kind || '') ? '—' : ctl(r.ctl),
    b ? (b.back || b.note || '') : '', r.back || r.note || '', (r.lenOpen != null ? r.lenOpen : '') + (r.lenAfterBack != null ? ' → ' + r.lenAfterBack : '')].map(esc).join(' | ') + ' |');
}
console.log(rows.join('\n'));
const n = after.filter((r) => !/no screen|goes to tab/.test(r.kind || '')).length;
const noneBefore = [...seen].map((k) => B.get(k)).filter((b) => b && !b.ctl && !/no screen|goes to tab/.test(b.kind || ''));
const deadBack = [...seen].map((k) => B.get(k)).filter((b) => b && /nothing happened|LEFT/.test(b.back || ''));
const noMenu = [...seen].map((k) => B.get(k)).filter((b) => b && /menu gone/.test(b.back || ''));
console.error(JSON.stringify({ screens: n, walkedBefore: before.length, noCloseBefore: noneBefore.map(key), deadBackBefore: deadBack.map(key), menuLostBefore: noMenu.length }, null, 1));
