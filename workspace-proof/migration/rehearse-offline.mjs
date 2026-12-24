#!/usr/bin/env node
// OFFLINE rehearsal of moving Out of Time, on a read-only export, in LOCAL EMULATORS only.
//
//   cd workspace-proof && npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace \
//     "node migration/rehearse-offline.mjs --snapshot ~/oot-private/r968-export-YYYY-MM-DD.json --out ~/oot-private/rehearsal-YYYY-MM-DD --serve"
//
// What it does (nothing leaves this computer; no invitation, message, e-mail or alert is sent to anyone):
//  1. puts the export into a stand-in r968 emulator project (demo-oot-r968), where the ORIGINAL r968 app can read it;
//  2. makes the band "Out of Time" in the destination emulator with you (r968 member --owner, default 3) as owner.
//     SHORTCUT (named): the band, your membership and your account are written directly instead of through
//     the app's screens — in the real switch you create the band in the app;
//  3. copies the export into the band (the same tool and checks as the rehearsal story MIG1–7), with r968's images;
//  4. checks every record arrived once, links resolve, senders map, payouts reconcile; writes a report to --out;
//  5. with --serve: starts the new app and the original r968 app on this computer, side by side, until Ctrl-C.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openDb, exportTree } from './store.mjs';
import { loadSource, migrate, OOT_TAGLINE, OOT_LINKS } from './migrate-r968.mjs';
import { encodeR968Images } from './images-r968.mjs';
import { R968_MEMBERS } from './representative-r968.mjs';
import { isMain } from './is-main.mjs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..', '..');
const SOURCE = 'demo-oot-r968', DEST = 'demo-oot-workspace', PASSWORD = 'demo-password-123';
const FLYER = require(path.join(REPO, 'js', 'oot-band-flyer.js'));
const GC = require(path.join(REPO, 'js', 'oot-gig-change.js'));
/** The original app exactly as published (41a64c9): its page and the two scripts that have changed since. */
export function r968Build() {
  const git = (spec) => execFileSync('git', ['show', spec], { cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { html: git('41a64c9:index.html'), files: { '/js/calendar-date-helpers.js': git('41a64c9:js/calendar-date-helpers.js'), '/oot_home_band_image.js': git('41a64c9:oot_home_band_image.js') } };
}

/**
 * Every saved flyer in the backup, compared with the band's copy: the same image byte for byte, what the new app's
 * button will say (View or Update, and why), and whether the gig shows on each calendar. Returns rows with ids and
 * dates only; the images go into a private side-by-side page (flyers.html in --out).
 */
export function flyerRows(C, t, bandId, bandName) {
  const rows = [];
  for (const [id, g] of Object.entries(C.gigdetails || {})) {
    if (!g.flyerData) continue;
    const ev = (C.events || {})[id] || null;
    const f = t[`bands/${bandId}/flyers/gig-${id}`] || null;
    const bandEv = t[`bands/${bandId}/events/${id}`] || null, bandDet = t[`bands/${bandId}/gigdetails/${id}`] || {};
    const nowText = bandEv ? FLYER.gigText(bandEv, bandDet, bandName, null) : null;
    const reasons = f && nowText ? GC.flyerReasons(f.source || f.text, nowText, !!bandDet.canceled) : [];
    rows.push({ id, date: (ev && ev.date) || (bandEv && bandEv.date) || '', identical: !!(f && f.export === g.flyerData), original: !!(f && f.design === 'r968'),
      button: !f ? 'MAKE FLYER (no copy!)' : (reasons.length ? 'UPDATE FLYER' : 'VIEW FLYER'), reasons: reasons.map((r) => r.replace(/ changed from .*/, ' changed')),
      onOldCalendar: !!(ev && typeof ev.date === 'string' && ev.date), onNewCalendar: !!(bandEv && bandEv.date), backup: g.flyerData, copy: f ? f.export : '' });
  }
  return rows.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}
export function flyersPage(rows) {
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  return '<!doctype html><meta charset="utf-8"><title>Saved flyers: backup vs the band</title><style>body{font:15px system-ui;background:#111;color:#eee;margin:16px}figure{display:inline-block;margin:0 12px 0 0;vertical-align:top}img{max-height:60vh;max-width:44vw;border:1px solid #444}h2{margin:28px 0 6px}.ok{color:#5d5}.bad{color:#f66}</style>' +
    '<h1>Saved flyers: your backup (left) and the band\'s copy (right)</h1><p>Private: keep this file in oot-private. It contains your band\'s flyer images.</p>' +
    rows.map((r) => '<h2>' + esc(r.date) + ' · gig ' + esc(r.id) + '</h2><div class="' + (r.identical ? 'ok' : 'bad') + '">' + (r.identical ? 'Same image, byte for byte' : 'DIFFERENT image') + ' · ' + esc(r.button) + (r.reasons.length ? ' (' + esc(r.reasons.join(', ')) + ')' : '') +
      ' · original calendar: ' + (r.onOldCalendar ? 'shown' : 'NOT shown') + ' · new calendar: ' + (r.onNewCalendar ? 'shown' : 'NOT shown') + '</div>' +
      '<figure><img alt="backup" src="' + r.backup + '"><figcaption>Backup</figcaption></figure><figure>' + (r.copy ? '<img alt="band copy" src="' + r.copy + '">' : '<b class="bad">no copy</b>') + '<figcaption>Band copy</figcaption></figure>').join('');
}
const expand = (p) => (p && p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p);

async function authUser(email, displayName) {
  const host = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  if (!host) throw new Error('run under: firebase emulators:exec --only firestore,auth');
  const res = await fetch(`http://${host}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD, displayName, returnSecureToken: true }) });
  const b = await res.json(); if (!res.ok) throw new Error('auth emulator: ' + JSON.stringify(b)); return b.localId;
}

export async function rehearse({ snapshot, out, owner = 3, ownerEmail = 'rich@example.test', rosterSince = '', rosterHistory = [], imagesDir }) {
  fs.mkdirSync(out, { recursive: true, mode: 0o700 });
  const snap = JSON.parse(fs.readFileSync(snapshot, 'utf8'));
  const C = snap.collections;
  // 1. The stand-in r968.
  const src = openDb(SOURCE);
  await loadSource(src, snap);
  // 2. The band, with the owner (SHORTCUT, see above).
  const db = openDb(DEST);
  const me = Object.values(C.members || {}).find((m) => Number(m.id) === Number(owner)) || { name: 'Owner', inst: '' };
  const uid = await authUser(ownerEmail, me.name);
  const bandId = 'out-of-time-rehearsal';
  await db.doc(`bands/${bandId}`).set({ bandId, name: 'Out of Time', ownerUid: uid, createdAt: Date.now(), createdBy: uid });
  await db.doc(`bands/${bandId}/memberships/${uid}`).set({ uid, memberId: uid, role: 'owner', status: 'active', displayName: me.name, joinedAt: Date.now() });
  await db.doc(`bands/${bandId}/members/${uid}`).set({ name: me.name, inst: me.inst || '', color: me.color || '#4a9eff', status: 'active', order: 0, role: 'owner', uid });
  const baseline = await exportTree(db, `bands/${bandId}`);
  fs.writeFileSync(path.join(out, 'baseline.json'), JSON.stringify(baseline));
  // 3. Images and the copy.
  const roster = Object.values(C.members || {}).filter((m) => m && m.id != null).map((m) => ({ id: m.id, photo: (R968_MEMBERS.find((r) => r.name === m.name) || {}).photo }));   // musicians only (not preference documents)
  const images = await encodeR968Images({ members: roster, homeIndex: 9, homeFrame: { w: 388, h: 277 }, ownerId: 'OWNER', at: 1, imagesDir });
  const run = await migrate(db, { bandId, snapshot: snap, identity: { [owner]: uid }, ownerR968Id: owner, images, tagline: OOT_TAGLINE, links: OOT_LINKS, manifestFile: path.join(out, 'manifest.json'),
    rosterSince, rosterHistory, log: () => {} });
  // 4. Checks.
  const t = await exportTree(db, `bands/${bandId}`);
  const have = (col) => Object.keys(t).filter((p) => p.startsWith(`bands/${bandId}/${col}/`) && p.split('/').length === 4).map((p) => p.split('/')[3]);
  const checks = [];
  const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail || '' });
  for (const col of ['events', 'gigdetails', 'setlists', 'library', 'songdetails', 'pay', 'contacts', 'agendas', 'gigdebriefs', 'importantDates']) {
    const want = Object.keys(C[col] || {}).sort(), got = have(col).sort();
    check(`${col}: every r968 record once`, JSON.stringify(want) === JSON.stringify(got), `${want.length} in r968, ${got.length} in the band`);
  }
  const msgs = Object.keys(t).filter((p) => /\/messages\/[^/]+$/.test(p)).map((p) => p.split('/').pop());
  check('messages: every r968 message once (band chat + direct)', msgs.length === Object.keys(C.messages || {}).length && new Set(msgs).size === msgs.length, `${Object.keys(C.messages || {}).length} in r968, ${msgs.length} in the band`);
  const badLinks = Object.values(C.setlists || {}).filter((s) => s.linkedGigId && !(C.events || {})[s.linkedGigId]).map((s) => s.name);
  check('setlists: each linked gig exists', !badLinks.length, badLinks.join(', '));
  const pays = Object.entries(C.pay || {}).map(([id]) => t[`bands/${bandId}/pay/${id}`]);
  const off = pays.filter((p) => p.split && p.split.shares && p.split.shares.reduce((a, s) => a + s.cents, 0) !== p.split.netCents);
  check('payouts: every stored split adds up to its net, to the cent', !off.length, off.map((p) => p.venue).join(', '));
  const bigFlyers = Object.entries(C.gigdetails || {}).filter(([, g]) => g.flyerData && g.flyerData.length > 1000000).map(([id]) => id);
  check('flyers: each saved r968 flyer fits (≤ 1 MB)', !bigFlyers.length, bigFlyers.join(', '));
  const fl = flyerRows(C, t, bandId, 'Out of Time');
  fs.writeFileSync(path.join(out, 'flyers.html'), flyersPage(fl), { mode: 0o600 });
  check('flyers: each saved flyer is the same image in the band, byte for byte', fl.every((r) => r.identical), fl.filter((r) => !r.identical).map((r) => r.date + ' (gig ' + r.id + ')').join(', ') || fl.length + ' flyers');
  const flyerSummary = fl.map(({ backup, copy, ...r }) => r);
  // A gig the original calendar can't show: r968 lists events ordered by a text date, so one without it never appears.
  const hidden = Object.entries(C.events || {}).filter(([, e]) => !(typeof e.date === 'string' && e.date)).map(([id]) => id);
  const detailsOnly = Object.keys(C.gigdetails || {}).filter((id) => !(C.events || {})[id]);
  // Not a migration failure (the new calendar lists them); it explains a gig missing from the old preview.
  // Gig details with no event: leftovers of gigs deleted in r968 (its plain Delete removed only the event). Neither app shows
  // them. What could still matter is anything attached to the same gig: a debrief, an agenda, a saved flyer or a setlist link.
  const attached = detailsOnly.filter((id) => (C.gigdebriefs || {})[id] || (C.agendas || {})[id] || (C.gigdetails[id] || {}).flyerData || Object.values(C.setlists || {}).some((x) => String(x.linkedGigId) === String(id)));
  const calendar = { notOnOriginalCalendar: hidden, detailsWithoutEvent: detailsOnly, detailsWithoutEventButAttached: attached, notOnNewCalendar: Object.keys(C.events || {}).filter((id) => !(t[`bands/${bandId}/events/${id}`] || {}).date) };
  check('calendar: every r968 gig is on the new calendar', !calendar.notOnNewCalendar.length, calendar.notOnNewCalendar.length ? 'gig ids ' + calendar.notOnNewCalendar.join(', ') : '');
  const report = { at: new Date().toISOString(), snapshot: path.basename(snapshot), bandId, ownerEmail, password: PASSWORD, checks, counts: { r968: Object.fromEntries(Object.entries(C).map(([k, v]) => [k, Object.keys(v).length])) },
    flyers: flyerSummary, calendar, moved: run.report.moved, archived: run.report.archived, changed: run.report.changed, problems: run.report.problems, unlinkedMusicians: run.report.unlinked, payouts: run.report.payouts, identity: run.report.identity };
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
  return { report, bandId, uid };
}

async function main(argv) {
  const a = {}; for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); a[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; }
  if (!a.snapshot || !a.out || a.snapshot === true || a.out === true) throw new Error('Give --snapshot <the export .json> and --out <a folder outside the repo>, e.g. --snapshot ~/oot-private/r968-export-2026-12-03.json --out ~/oot-private/rehearsal-2026-12-03');
  const out = path.resolve(expand(a.out));
  if (!fs.existsSync(path.resolve(expand(a.snapshot)))) throw new Error('No export at ' + path.resolve(expand(a.snapshot)) + ' — check the file name (EXPORT-R968.md step 5).');
  const realOf = (p) => { let d = path.resolve(p), tail = []; while (!fs.existsSync(d) && path.dirname(d) !== d) { tail.unshift(path.basename(d)); d = path.dirname(d); } try { d = fs.realpathSync.native(d); } catch (e) {} return path.join(d, ...tail); };
  const rel = path.relative(realOf(REPO), realOf(out));
  if (!rel.startsWith('..') && !path.isAbsolute(rel)) throw new Error('--out is inside the Git checkout; use a folder such as ~/oot-private/rehearsal-<date>');
  const { report } = await rehearse({ snapshot: path.resolve(expand(a.snapshot)), out, owner: Number(a.owner || 3), rosterSince: a['roster-since'] || '', rosterHistory: a['roster-history'] ? JSON.parse(fs.readFileSync(expand(a['roster-history']), 'utf8')) : [], imagesDir: a['images-dir'] ? expand(a['images-dir']) : undefined });
  if (!fs.existsSync(path.join(out, 'report.json'))) throw new Error('the rehearsal report was not written to ' + out);
  console.log('Checks:'); for (const c of report.checks) console.log(`  ${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? '  (' + c.detail + ')' : ''}`);
  console.log('Saved flyers (side by side, private): ' + path.join(out, 'flyers.html'));
  for (const f of report.flyers) console.log(`  ${f.date}  gig ${f.id}: ${f.identical ? 'same image' : 'DIFFERENT image'} · ${f.button}${f.reasons.length ? ' (' + f.reasons.join(', ') + ')' : ''} · original calendar ${f.onOldCalendar ? 'shows it' : 'does NOT show it'}`);
  if (report.calendar.notOnOriginalCalendar.length) console.log('The ORIGINAL app\'s calendar cannot list gig ids ' + report.calendar.notOnOriginalCalendar.join(', ') + ' (no text date); the new calendar does.');
  if (report.calendar.detailsWithoutEvent.length) console.log('Gig details with no calendar event (leftovers of deleted gigs; neither calendar shows them): ' + report.calendar.detailsWithoutEvent.length + ' · with a debrief, agenda, flyer or setlist attached: ' + (report.calendar.detailsWithoutEventButAttached.length ? 'gig ids ' + report.calendar.detailsWithoutEventButAttached.join(', ') : 'none'));
  console.log('Payout splits not on record: ' + report.payouts.filter((p) => /^not on record/.test(p.split)).length + ' (listed in report.json)');
  console.log('Problems: ' + report.problems.length + '  ·  Report: ' + path.join(out, 'report.json'));
  if (a.serve) {
    const { startTestAppServer } = await import('../browser/test-app-server.mjs');
    const [fh, fp] = process.env.FIRESTORE_EMULATOR_HOST.split(':'), [, ap] = process.env.FIREBASE_AUTH_EMULATOR_HOST.split(':');
    const now = await startTestAppServer({ projectId: DEST, firestorePort: Number(fp), authPort: Number(ap) });
    // The original app exactly as published: its page AND its own versions of the scripts it loads.
    const r968 = r968Build();
    const old = await startTestAppServer({ projectId: SOURCE, firestorePort: Number(fp), authPort: Number(ap), sourceHtml: r968.html });
    old.useBuild(r968);
    console.log(`\nNew app (the migrated band): ${now.origin}/?accounts=1   sign in: ${report.ownerEmail} / ${PASSWORD}`);
    console.log(`Original r968 (the same records): ${old.origin}/   tap your name`);
    console.log('Both read only the local emulators. Ctrl-C to stop (the emulators and everything in them go away).');
    void fh; await new Promise(() => {});
  }
}
if (isMain(import.meta.url)) main(process.argv.slice(2)).then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
