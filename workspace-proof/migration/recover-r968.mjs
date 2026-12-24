#!/usr/bin/env node
// RECOVERY after the switch: the band has worked in the new app for a while (a message, a moved gig, an edited
// setlist…) and Rich decides to reopen the original r968 app. What can go back, what conflicts with a late edit
// made in r968 itself, and what would be lost.
//
// Rehearsal, on an isolated emulator copy (demo-* project):
//   node migration/recover-r968.mjs report --project demo-… --band <bandId> --manifest man.json --final export.json --out recovery
//   node migration/recover-r968.mjs apply  --project demo-… --band <bandId> --manifest man.json --final export.json --out recovery
// LIVE (Rich only, after a rollback decision; through live-db.mjs: a service-account key, no emulator):
//   … report --project <live id> --band <bandId> --manifest <…> --final <…> --out <folder outside the repo>
//        reads only; prints the Firebase project and a BACK-PORT FINGERPRINT; writes recovery.md/json to --out
//   … apply  … the same … --plan <that fingerprint> --confirm "<live id>/<bandId>"
//        refuses if the fingerprint no longer matches (anything changed since the report)
//
//  --manifest  the manifest of the LAST copy into the band (what the copy wrote, by hash);
//  --final     the r968 export that copy was made from (to spot r968 edits made after it).
// "report" reads only. "apply" writes the back-port into r968's root collections of the same project and skips
// every conflict.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { openDb, exportTree, exportRootCollections, commitOps, fromPlain } from './store.mjs';
import { openLiveDb, insideRepo, expand } from './live-db.mjs';
import { hash, forCompare, pick, R968_COLLECTIONS } from './migrate-r968.mjs';
import { isMain } from './is-main.mjs';

/** Collections whose documents go back to r968's root collection of the same name (r968 shapes). */
const BACK = ['events', 'gigdetails', 'setlists', 'library', 'songdetails', 'pay', 'contacts', 'agendas', 'gigdebriefs', 'importantDates'];
/** Band-only: nothing in r968 can show these; listed as what would be lost. */
const BAND_ONLY = { flyers: 'saved flyer versions made in the new app', gigChanges: 'gig-change notices', gigNotices: 'notices and who acknowledged them', setlistPubs: 'published setlist versions',
  venues: 'saved venues', busy: 'personal busy times', proposals: 'rehearsal proposals and votes', r968Links: 'account links', memberships: 'accounts and roles', memberContacts: 'contact details edited in the new app', gigPrivate: 'booking contacts changed in the new app (leaders only; type them into r968 again)',
  media: 'uploaded images', mediaData: 'uploaded images', branding: 'band images and catchphrase', invites: 'invitations', activity: 'activity', activityLog: 'activity log', notices: 'notices', reminders: 'reminders',
  suggestions: 'song suggestions and votes', announcements: 'announcements and dismissals', members: 'musicians who joined in the new app' };
const SET_BREAK = (r) => ({ id: r.id, t: '— SET BREAK —', d: '', k: '', n: '' });

/** r968 member number for a band member id: an account linked to r968, or a stand-in r968-N. */
function numberMap(tree, B) {
  const m = {};
  for (const [p, d] of Object.entries(tree)) {
    const mm = new RegExp('^' + B + '/members/([^/]+)$').exec(p);
    if (mm && d && d.r968Id != null) m[mm[1]] = Number(d.r968Id);
  }
  return (id) => { if (id == null || id === '') return null; if (m[id] != null) return m[id]; const r = /^r968-(\d+)$/.exec(String(id)); return r ? Number(r[1]) : null; };
}

/** The r968 document for a band document, or { lost: why }. */
function toR968(p, d, B, num, tree = {}) {
  const rest = p.slice(B.length + 1).split('/');
  const col = rest[0];
  // PAY-PRIVATE (Dec 24): each musician's own line of a payout is worked out from the payout (which goes back itself).
  if (col === 'payShares') return { skip: true };
  // The debrief's payment notes live with the leaders (debriefPay); r968 keeps them on the debrief: a changed note goes
  // back as that debrief with its note.
  if (rest.length === 2 && col === 'debriefPay') return toR968(`${B}/gigdebriefs/${rest[1]}`, { ...(tree[`${B}/gigdebriefs/${rest[1]}`] || {}), payment: String(d.payment || '') }, B, num, {});
  if (rest.length === 2 && BACK.includes(col)) {
    const x = JSON.parse(JSON.stringify(d));
    for (const k of ['createdBy', 'updatedBy', 'addedBy', 'lastEditedBy', 'memberId']) if (x[k] != null && typeof x[k] === 'string' && num(x[k]) != null) x[k] = num(x[k]);
    if (col === 'setlists') {
      const keep = {}; for (const k of ['id', 'name', 'gd', 'songs', 'created', 'linkedGigId']) if (x[k] !== undefined) keep[k] = x[k];
      keep.songs = (keep.songs || []).map((r) => (r && r.divider ? SET_BREAK(r) : r));
      return { path: `setlists/${rest[1]}`, data: keep };
    }
    if (col === 'pay') delete x.split;
    if (col === 'gigdebriefs' && tree[`${B}/debriefPay/${rest[1]}`]) x.payment = String(tree[`${B}/debriefPay/${rest[1]}`].payment || '');   // r968 works the split out from its roster; the stored split stays in the band
    return { path: `${col}/${rest[1]}`, data: x };
  }
  if (rest.length === 2 && col === 'messages') {
    const who = num(d.who);
    if (who == null) return { lost: 'band-chat message from someone with no r968 number (joined in the new app)' };
    return { path: `messages/${rest[1]}`, data: { ...d, ts: r968Ts(d), who, to: 'band', seenBy: (d.seenBy || []).map(num).filter((v) => v != null) } };
  }
  if (rest.length === 4 && col === 'dms' && rest[2] === 'messages') {
    const who = num(d.who), to = num(d.to);
    if (who == null || to == null) return { lost: 'direct message with someone who has no r968 number' };
    return { path: `messages/${rest[3]}`, data: { ...d, ts: r968Ts(d), who, to, seenBy: (d.seenBy || []).map(num).filter((v) => v != null) } };
  }
  if (rest.length === 4 && col === 'members' && rest[2] === 'songNotes') return { lost: 'private song notes written in the new app (r968 keeps them by name in songpersonal; not copied back automatically)' };
  if (col === 'r968Archive') return { skip: true };
  if (rest.length === 2 && col === 'reactions' || (col === 'dms' && rest[2] === 'reactions')) return { lost: 'reactions added in the new app' };
  return { lost: BAND_ONLY[col] || ('band-only: ' + col) };
}
// r968's chat lists messages by a Firestore time (orderBy('ts')): a message without one would never show there.
const r968Ts = (d) => (d.ts && typeof d.ts === 'object' && typeof d.ts.__ts === 'number') ? d.ts : { __ts: Number(d.ts) || Number(d.createdAt) || Date.now() };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const label = (p, d) => {
  const col = p.split('/')[2];
  if (col === 'events') return `${d.type || 'event'} "${d.title || ''}" ${d.date || ''}`.trim();
  if (col === 'setlists') return `setlist "${d.name || ''}"`;
  if (col === 'pay') return `payout ${d.date || ''} ${d.venue || ''}`.trim();
  if (/messages/.test(p)) return `message "${String(d.txt || '').slice(0, 40)}"`;
  return p.split('/').slice(2).join('/');
};

/**
 * Pure-ish: reads the band, r968's root collections now, the manifest and the final export; returns the plan.
 * { backport: [{path, data, from, why}], conflicts: [...], lost: [...], lateR968: [...], payouts: [...], counts }
 */
export async function planRecovery(db, { bandId, manifest, final }) {
  const B = 'bands/' + bandId;
  const tree = await exportTree(db, B);
  const num = numberMap(tree, B);
  const written = (manifest && manifest.written) || {};
  const finalC = (final && final.collections) || {};
  const r968Now = await exportRootCollections(db, R968_COLLECTIONS);
  const plan = { backport: [], conflicts: [], lost: [], lateR968: [], deletedInApp: [], payouts: [], counts: {} };
  // 1. What r968 itself changed after the final copy (someone on a stale r968 page, or before the switch finished).
  const lateIds = new Set();
  for (const col of Object.keys(r968Now)) {
    const now = r968Now[col] || {}, then = finalC[col] || {};
    for (const id of new Set([...Object.keys(now), ...Object.keys(then)])) {
      if (same(now[id], then[id])) continue;
      lateIds.add(col + '/' + id);
      plan.lateR968.push({ path: col + '/' + id, change: !then[id] ? 'added in r968 after the final copy' : !now[id] ? 'deleted in r968 after the final copy' : 'changed in r968 after the final copy', what: label(B + '/' + col + '/' + id, now[id] || then[id]) });
    }
  }
  // 2. What the band changed or added since the copy.
  for (const [p, d] of Object.entries(tree)) {
    if (p === B) continue;
    const w = written[p];
    let why;
    if (w) { const cur = forCompare(p, w.fields ? pick(d, w.fields) : d); if (hash(cur) === w.hash) continue; why = 'changed in the new app'; }
    else why = 'added in the new app';
    const r = toR968(p, d, B, num, tree);
    if (r.skip) continue;
    if (r.lost) { if (why === 'added in the new app' || !/^(members|branding)$/.test(p.split('/')[2])) plan.lost.push({ path: p, what: label(p, d), why: r.lost, change: why }); continue; }
    const r968Id = r.path;
    if (lateIds.has(r968Id)) { plan.conflicts.push({ path: p, r968: r968Id, what: label(p, d), band: d, r968Then: (finalC[r968Id.split('/')[0]] || {})[r968Id.split('/')[1]] || null, r968Now: (r968Now[r968Id.split('/')[0]] || {})[r968Id.split('/')[1]] || null }); continue; }
    const cur = (r968Now[r968Id.split('/')[0]] || {})[r968Id.split('/')[1]];
    if (cur && same(cur, r.data)) continue;
    if (plan.backport.some((b) => b.path === r968Id)) continue;   // a debrief and its payment notes: one r968 debrief
    plan.backport.push({ path: r968Id, data: r.data, from: p, what: label(p, d), why });
  }
  // 3. Deleted in the band since the copy (r968 still has them; reopening r968 brings them back).
  for (const p of Object.keys(written)) if (!(p in tree) && !written[p].pending) plan.deletedInApp.push({ path: p, what: p.split('/').slice(2).join('/') });
  // 4. Payouts: r968 recomputes splits from its own roster; a stored split "not on record" stays unknown.
  for (const [p, d] of Object.entries(tree)) if (new RegExp('^' + B + '/pay/[^/]+$').test(p)) {
    const sp = d.split || {};
    if (sp.status === 'unestablished') plan.payouts.push({ id: p.split('/').pop(), date: d.date, venue: d.venue, split: 'not on record — ' + (sp.reason || ''), note: 'r968 will show its own split across today\'s roster; the band\'s record says the split is unknown' });
    else if (sp.shares) plan.payouts.push({ id: p.split('/').pop(), date: d.date, venue: d.venue, split: sp.count + ' ways (stored)', note: 'r968 recomputes; matches only while the roster is the same' });
  }
  plan.counts = { backport: plan.backport.length, conflicts: plan.conflicts.length, lost: plan.lost.length, lateR968: plan.lateR968.length, deletedInApp: plan.deletedInApp.length };
  return plan;
}

/** The back-port's fingerprint: exactly what it would write (the live --apply must match the reviewed report). */
export function recoveryFingerprint(plan) {
  return crypto.createHash('sha256').update(JSON.stringify(plan.backport.map((b) => [b.path, JSON.stringify(b.data)]).sort((x, y) => (x[0] < y[0] ? -1 : 1)))).digest('hex').slice(0, 16);
}
/**
 * Writes the back-port into r968's root collections. Conflicts are never written. An isolated demo-* copy needs
 * nothing more; any other project needs { confirmed: true, expectFingerprint } from the live tool's --apply.
 */
export async function applyRecovery(db, projectId, plan, opts = {}) {
  if (opts.live || !String(projectId).startsWith('demo-')) {
    if (!opts.confirmed) throw new Error('recovery writes to a live project only with --apply --plan <fingerprint> --confirm "<project>/<band>"');
    if (opts.expectFingerprint !== recoveryFingerprint(plan)) { const e = new Error('the back-port changed since the report you reviewed: nothing was written — run the report again'); e.code = 'plan-changed'; throw e; }
  }
  await commitOps(db, plan.backport.map((b) => ({ set: b.path, data: fromPlain(b.data) })));
  return { written: plan.backport.length, skippedConflicts: plan.conflicts.length };
}

/** The readable report Rich reviews before reopening the original app. */
export function recoveryMarkdown(plan) {
  const L = [];
  L.push('# Reopening the original app: recovery report', '');
  L.push(`- **Goes back to r968:** ${plan.counts.backport} record(s)`, `- **Rich must decide (conflicts):** ${plan.counts.conflicts}`, `- **Would be lost or hidden in r968:** ${plan.counts.lost}`,
    `- **Edited in r968 after the final copy:** ${plan.counts.lateR968}`, `- **Deleted in the new app (r968 still has them):** ${plan.counts.deletedInApp}`, '');
  L.push('## Review before reopening r968 (conflicts — both sides changed; nothing was written)');
  for (const c of plan.conflicts) L.push(`- ${c.what} (${c.r968}): changed in the new app AND in r968 after the final copy. Keep one by hand.`);
  if (!plan.conflicts.length) L.push('- None.');
  L.push('', '## Goes back automatically');
  for (const b of plan.backport) L.push(`- ${b.what} — ${b.why}`);
  L.push('', '## Lost or hidden if r968 reopens');
  for (const l of plan.lost) L.push(`- ${l.what} — ${l.why}`);
  if (!plan.lost.length) L.push('- Nothing.');
  L.push('', '## Edited in r968 after the final copy (not in the band; check before switching again)');
  for (const l of plan.lateR968) L.push(`- ${l.what} — ${l.change}`);
  if (!plan.lateR968.length) L.push('- None.');
  L.push('', '## Payouts');
  for (const p of plan.payouts) L.push(`- ${p.date} ${p.venue}: ${p.split}. ${p.note}`);
  return L.join('\n') + '\n';
}

async function main(argv) {
  const [cmd, ...rest] = argv;
  const a = {}; for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) { const k = rest[i].slice(2); a[k] = rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[++i] : true; }
  if (cmd !== 'report' && cmd !== 'apply') throw new Error('report | apply');
  // demo-* → an isolated emulator copy (rehearsal). Anything else → the LIVE project through live-db.mjs (a key,
  // no emulator; the report only reads; apply needs --plan and --confirm).
  // (The switch-over test sets OOT_LIVE_TOOL_TEST=1 to take the live path against a local emulator.)
  const demo = a.project && String(a.project).startsWith('demo-') && process.env.OOT_LIVE_TOOL_TEST !== '1';
  let db, target;
  if (demo) { if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('run under firebase emulators:exec'); db = openDb(a.project); target = 'LOCAL EMULATOR ' + a.project; }
  else {
    if (!a.out || insideRepo(a.out)) throw new Error('Give --out <a folder outside this repository> for the report.');
    if (cmd === 'apply' && (!a.plan || a.confirm !== `${a.project}/${a.band}`)) throw new Error(`apply needs --plan <the fingerprint the report printed> and --confirm "${a.project}/${a.band}"`);
    ({ db, target } = openLiveDb(a.project));
  }
  const plan = await planRecovery(db, { bandId: a.band, manifest: JSON.parse(fs.readFileSync(expand(a.manifest), 'utf8')), final: JSON.parse(fs.readFileSync(expand(a.final), 'utf8')) });
  plan.target = target; plan.fingerprint = recoveryFingerprint(plan);
  if (a.out) { fs.mkdirSync(expand(a.out), { recursive: true }); fs.writeFileSync(path.join(expand(a.out), 'recovery.json'), JSON.stringify(plan, null, 1)); fs.writeFileSync(path.join(expand(a.out), 'recovery.md'), `Firebase: ${target}\nBack-port fingerprint: ${plan.fingerprint}\n\n` + recoveryMarkdown(plan)); }
  let applied = null;
  if (cmd === 'apply') applied = await applyRecovery(db, a.project, plan, { live: !demo, confirmed: !demo, expectFingerprint: a.plan });
  console.log(JSON.stringify({ target, ...plan.counts, fingerprint: plan.fingerprint, applied }));
}
if (isMain(import.meta.url)) main(process.argv.slice(2)).then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
