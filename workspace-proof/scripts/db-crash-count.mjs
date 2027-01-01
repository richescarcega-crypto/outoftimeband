// DB-CRASH: how often the database library stopped in a browser run, and whether the app came back by itself each time.
// browser/app-page.mjs adds a line per crash to the file named in OOT_DB_CRASH_LOG; the runners print the count.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Two came in one full run of eight parts (Jan 1). More than this in one part isn't chance: something in the change sets
// it off, and the part fails even though the app came back each time.
export const MOST = 2;
/** lines: one JSON per crash { test, page, ok, ms, why } -> { text, bad }. */
export function crashSummary(lines) {
  const all = lines.filter(Boolean).map((l) => JSON.parse(l)), back = all.filter((c) => c.ok), many = all.length > MOST;
  const text = [`DB-CRASH COUNT: the database library stopped ${all.length} time(s) in this run; the app came back by itself ${back.length} time(s).` + (many ? ` More than ${MOST} isn't chance: this run fails.` : '')]
    .concat(all.map((c) => `  ${c.ok ? 'came back in ' + (c.ms / 1000).toFixed(1) + ' s' : 'NOT PROVEN (' + c.why + ')'}: [${c.page}] in "${String(c.test).slice(0, 90)}"`)).join('\n');
  return { text, bad: many || back.length < all.length };   // one not proven fails its test too, unless it came as the file ended, with no test left
}
/** For a runner: the env for the tests, and what to do when they're over (prints the count; gives the exit code). */
export function countCrashes() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-crash-')), file = path.join(dir, 'crashes.jsonl');
  return { env: Object.assign({}, process.env, { OOT_DB_CRASH_LOG: file }), done(status) {
    const lines = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n') : []; fs.rmSync(dir, { recursive: true, force: true });
    const { text, bad } = crashSummary(lines); console.log(text);
    if (lines.some(Boolean) && process.env.GITHUB_ACTIONS) console.log('::warning title=Database library crash::' + text.replace(/%/g, '%25').split('\n').map((x) => x.trim()).join('%0A'));
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text.split('\n').join('\n\n') + '\n\n');
    return status || (bad ? 1 : 0);
  } };
}
