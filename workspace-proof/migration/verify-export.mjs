#!/usr/bin/env node
// Did the read-only r968 export work? Reads the file only (no network, no Firestore) and prints counts, date
// ranges and checks — never message text, phone numbers or emails — so the output is safe to paste to Claude.
//
//   node workspace-proof/migration/verify-export.mjs ~/oot-private/r968-export-YYYY-MM-DD.json
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { MINIMUM } from './export-production.mjs';
import { isMain } from './is-main.mjs';
import { classifyMembers } from './members-r968.mjs';

const expand = (p) => (p && p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p);

/** Pure: a summary of an export (counts, ranges, PASS/FAIL checks). */
export function summarize(snap) {
  const C = (snap && snap.collections) || {};
  const n = (c) => Object.keys(C[c] || {}).length;
  const checks = [];
  const check = (name, ok, detail) => checks.push({ ok: !!ok, name, detail: detail || '' });
  const missing = MINIMUM.filter((c) => !(c in C));
  check('every collection the copy needs is in the file', !missing.length, missing.length ? 'missing: ' + missing.join(', ') : MINIMUM.length + ' collections');
  // Musicians are the numbered records; r968 also keeps preference-only documents in `members` (members-r968.mjs).
  const cls = classifyMembers(C.members);
  const ids = cls.records.map((r) => Number(r.d.id)).sort((a, b) => a - b);
  check('members: each has its r968 number', cls.records.length > 0 && !cls.malformed.length,
    cls.records.length + ' members, numbers ' + ids.join(',') + (cls.malformed.length ? '; ' + cls.malformed.length + ' document(s) with no number that are not a known r968 preference' : ''));
  if (cls.prefs.length) check('member preferences (bandImagePref): kept, not counted as musicians', true,
    cls.prefs.map((p) => p.owner ? 'belongs to musician ' + p.owner : 'owner unclear (' + p.review + ') — kept for review').join('; '));
  const gigs = Object.values(C.events || {}).filter((e) => e.type === 'gig');
  const dates = gigs.map((g) => g.date).filter(Boolean).sort();
  check('gigs are in the calendar', gigs.length > 0, gigs.length + ' gigs' + (dates.length ? ', ' + dates[0] + ' → ' + dates[dates.length - 1] : ''));
  const badLinks = Object.values(C.setlists || {}).filter((s) => s.linkedGigId && !(C.events || {})[s.linkedGigId]).length;
  check('setlists point at gigs that exist', badLinks === 0, badLinks ? badLinks + ' setlist(s) link a missing gig (they show "Linked gig not found" in r968 too)' : n('setlists') + ' setlists');
  const msgs = Object.values(C.messages || {});
  const unknown = msgs.filter((m) => m.who != null && !ids.includes(Number(m.who))).length;
  check('every message has a known sender', unknown === 0, unknown ? unknown + ' message(s) from a number not on the roster' : msgs.length + ' messages');
  const flyers = Object.values(C.gigdetails || {}).filter((g) => g.flyerData);
  const big = flyers.filter((g) => g.flyerData.length > 1000000).length;
  check('saved flyers fit (≤ 1 MB each)', big === 0, flyers.length + ' saved flyers' + (big ? ', ' + big + ' too large' : ''));
  const ts = msgs.map((m) => m.ts && m.ts.__ts).filter(Boolean).sort((a, b) => a - b);
  return {
    exportedAt: snap.meta && snap.meta.at ? new Date(snap.meta.at).toISOString() : '(not recorded)',
    counts: Object.fromEntries(Object.keys(C).sort().map((c) => [c, n(c)])),
    chat: ts.length ? new Date(ts[0]).toISOString().slice(0, 10) + ' → ' + new Date(ts[ts.length - 1]).toISOString().slice(0, 10) : '(none)',
    checks
  };
}

if (isMain(import.meta.url)) {
  const f = path.resolve(expand(process.argv[2] || ''));
  if (!process.argv[2] || !fs.existsSync(f)) { console.error('Give the export file: node workspace-proof/migration/verify-export.mjs ~/oot-private/r968-export-….json'); process.exit(2); }
  const raw = fs.readFileSync(f);
  const s = summarize(JSON.parse(raw.toString('utf8')));
  console.log('Export: ' + path.basename(f) + ' · ' + (raw.length / 1e6).toFixed(1) + ' MB · fingerprint ' + crypto.createHash('sha256').update(raw).digest('hex').slice(0, 12) + ' · exported ' + s.exportedAt);
  console.log('Documents:'); for (const [k, v] of Object.entries(s.counts)) console.log('  ' + k.padEnd(16) + v);
  console.log('Chat history: ' + s.chat);
  console.log('Checks:'); for (const c of s.checks) console.log('  ' + (c.ok ? 'PASS' : 'FAIL') + '  ' + c.name + (c.detail ? '  (' + c.detail + ')' : ''));
  const ok = s.checks.every((c) => c.ok);
  console.log(ok ? '\nThe export looks complete. Next: the offline rehearsal (EXPORT-R968.md, step 7).' : '\nSomething is missing or off (FAIL above). Paste this output to Claude; it holds no messages, phone numbers or emails.');
  process.exit(ok ? 0 : 1);
}
