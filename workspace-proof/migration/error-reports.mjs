#!/usr/bin/env node
// ERROR-REPORTS (Dec 24): read the app errors phones sent on their own (errorReports, js/oot-error-log.js), and keep
// the collection within the Privacy policy (90 days). Run by Rich only, on his PC (production/PURGE-AND-ERRORS.md).
// Nobody can read reports in the app: only a key Rich holds. Claude never runs it against production.
//
//   list  --project <id> [--days 7]
//         The last N days' reports, the same error grouped: how many times, how many reports, first and last seen,
//         builds, screens, browsers, and one stack. Read-only (the backup reader key is enough).
//   prune --project <id> [--keep 90] [--apply]
//         DRY RUN unless --apply: reports older than --keep days, and the daily counters (errorGate) from before today.
import { openLiveDb } from './live-db.mjs';
import { isMain } from './is-main.mjs';

const DAY = 24 * 3600 * 1000;
const ms = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : Number(t) || 0);
const utcDay = (t) => { const d = new Date(t); return d.getUTCFullYear() + '-' + (d.getUTCMonth() + 1) + '-' + d.getUTCDate(); };

/** Reports since N days ago, grouped by message and file, most frequent first. */
export async function summarize(db, { days = 7, now = Date.now() } = {}) {
  const qs = await db.collection('errorReports').where('at', '>=', new Date(now - days * DAY)).get();
  const groups = new Map();
  for (const d of qs.docs) {
    const r = d.data(), key = r.m + '|' + r.f;
    const g = groups.get(key) || { m: r.m, f: r.f, reports: 0, times: 0, first: Infinity, last: 0, builds: new Set(), screens: new Set(), browsers: new Set(), st: '' };
    g.reports++; g.times += Number(r.n) || 1;
    g.first = Math.min(g.first, ms(r.at)); g.last = Math.max(g.last, ms(r.at));
    if (r.b) g.builds.add(r.b); if (r.s) g.screens.add(r.s); if (r.br) g.browsers.add(r.br);
    if (!g.st && r.st) g.st = r.st;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.times - a.times || b.last - a.last)
    .map((g) => ({ ...g, builds: [...g.builds], screens: [...g.screens], browsers: [...g.browsers] }));
}

export async function prune(db, { keep = 90, apply = false, now = Date.now() } = {}) {
  const old = await db.collection('errorReports').where('at', '<', new Date(now - keep * DAY)).get();
  const today = utcDay(now);
  const gates = (await db.collection('errorGate').get()).docs.filter((d) => d.get('d') !== today);
  if (apply) {
    const refs = [...old.docs, ...gates].map((d) => d.ref);
    for (let i = 0; i < refs.length; i += 400) { const b = db.batch(); refs.slice(i, i + 400).forEach((r) => b.delete(r)); await b.commit(); }
  }
  return { reports: old.size, gates: gates.length };
}

async function main(argv) {
  const cmd = argv[0], a = {};
  for (let i = 1; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); a[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; }
  try {
    if (cmd !== 'list' && cmd !== 'prune') throw Object.assign(new Error('Use: list --project <id> [--days 7]   or   prune --project <id> [--keep 90] [--apply]'), { code: 'refused' });
    const { db, target } = openLiveDb(a.project);
    if (cmd === 'list') {
      const days = a.days === undefined ? 7 : Number(a.days);
      const groups = await summarize(db, { days });
      console.log(`App errors sent in the last ${days} day${days === 1 ? '' : 's'} (${target}, read-only): ${groups.length} different error${groups.length === 1 ? '' : 's'}`);
      for (const g of groups) {
        console.log(`\n${g.times}× in ${g.reports} report${g.reports === 1 ? '' : 's'}  ${g.m}${g.f ? '  (' + g.f + ')' : ''}`);
        console.log(`   seen ${new Date(g.first).toISOString().slice(0, 16).replace('T', ' ')} to ${new Date(g.last).toISOString().slice(0, 16).replace('T', ' ')} UTC`);
        console.log(`   builds: ${g.builds.join(', ') || '-'} · screens: ${g.screens.join(', ') || '-'} · browsers: ${g.browsers.join(', ') || '-'}`);
        if (g.st) console.log('   ' + g.st.split('\n').join('\n   '));
      }
      if (!groups.length) console.log('Nothing broke that a phone reported.');
      process.exit(0);
    }
    const keep = a.keep === undefined ? 90 : Number(a.keep);
    if (!(keep >= 1 && keep <= 90)) throw Object.assign(new Error('--keep is 1 to 90 days (the policy keeps error reports at most 90 days).'), { code: 'refused' });
    const r = await prune(db, { keep, apply: !!a.apply });
    console.log(`${a.apply ? 'Deleted' : 'DRY RUN (nothing written). Would delete'}: ${r.reports} report${r.reports === 1 ? '' : 's'} older than ${keep} days and ${r.gates} old daily counter${r.gates === 1 ? '' : 's'} (${target}).`);
    if (!a.apply && (r.reports || r.gates)) console.log('Add --apply to delete them.');
    process.exit(0);
  } catch (e) {
    console.error((e.code ? '' : 'Failed: ') + e.message);
    process.exit(e.code === 'refused' ? 2 : 1);
  }
}
if (isMain(import.meta.url)) main(process.argv.slice(2));
