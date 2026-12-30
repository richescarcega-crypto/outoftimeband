// RIFFLEY-TALK: the four blind question sets, kept as regression sets. No AI, no network.
//
//   node tools/assist-eval/talk-blind.mjs [1-4]   print each question, the answer its writer wanted, and ours now
//   node tools/assist-eval/talk-blind.mjs --write  keep today's replies as the accepted ones (read the changes first)
//
// Scores are from each set's FIRST run, before anything was changed because of it. A set has been tuned on since, so
// running it again shows what changed, not how good the answers are. Marked by reading, by the person who wrote the code.
//   set 1: 48 of 60 right, 4 wrong or misleading          set 3: everyday 34 of 40, 1 wrong; hard 8 of 20, 0 wrong
//   set 2: 36 of 60 right, 5 wrong or misleading          set 4: everyday 34 of 40, 0 wrong; hard 9 of 20, 1 wrong (new band)
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as one from './talk-band.mjs';
import * as two from './talk-band-2.mjs';
const T = createRequire(import.meta.url)('../../js/oot-assist-talk.js'), at = (f) => new URL('./talk-blind/' + f, import.meta.url);

/** [{ set, n, who, q, want, got, leak }] for every question, asked on its own. */
export function replies() {
  return [1, 2, 3, 4].flatMap((set) => readFileSync(at(`set${set}.txt`), 'utf8').split('\n').filter((l) => l.includes('|')).map((l, i) => {
    const p = l.split('|').map((x) => x.trim()); if (set > 2) p.shift();
    const band = set === 4 ? two : one, r = T.turn(T.fresh(), p[1], band.view(p[0])).reply;
    const got = (r.form ? '[forms]' : r.unsure ? '[unsure]' : r.text) + (r.options && !r.unsure && !r.off ? ' {' + r.options.map((o) => o.label).join(' | ') + '}' : '');
    return { set, n: i + 1, who: p[0], q: p[1], want: p.slice(2).join(' | '), got, leak: band.NEVER_SAID.test(JSON.stringify(r)) };
  }));
}
export const accepted = () => JSON.parse(readFileSync(at('accepted.json'), 'utf8'));
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = replies(), pick = process.argv[2];
  if (pick === '--write') writeFileSync(at('accepted.json'), JSON.stringify(Object.fromEntries(all.map((r) => [`${r.set}.${r.n} ${r.q}`, r.got])), null, 1) + '\n');
  else for (const r of all) if (!pick || +pick === r.set) console.log(`${r.set}.${r.n} ${r.who} | ${r.q}\n   want: ${r.want}\n   got:  ${r.got}${r.leak ? '  **LEAK**' : ''}`);
}
