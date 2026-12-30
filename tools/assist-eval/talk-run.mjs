// RIFFLEY-TALK: runs the conversation test sets against js/oot-assist-talk.js. No network and no AI: where the phone's
// rules can't read a line, the set's own stand-in answers with the kind a well-behaved model would pick.
//   node tools/assist-eval/talk-run.mjs            the seen set
//   node tools/assist-eval/talk-run.mjs --unseen   the ten kept back
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { view, NEVER_SAID, NEVER_SENT } from './talk-band.mjs';
const require = createRequire(import.meta.url);
const T = require('../../js/oot-assist-talk.js');

/** → { id, tag, ok, turns, ai (turns that needed the AI), wrong: [text], leaks: [text], log } */
export function runCase(c) {
  const d = view(c.who, c.view), wrong = [], leaks = [], log = [];
  let st = T.fresh(), ai = 0;
  c.talk.forEach(([words, want], i) => {
    const bad = (why) => wrong.push(`${c.id}.${i + 1} "${words}": ${why}`);
    let r = T.turn(st, words, d);
    if (r.reply.ai) {
      ai++;
      const sent = T.aiText(words, d);
      if (NEVER_SENT.test(sent)) leaks.push(`${c.id}.${i + 1} sent: ${sent}`);
      if (want.ai === undefined) bad('needed the AI and shouldn\'t');
      r = T.fromAi(st, words, want.ai, d);
    }
    st = r.st;
    const a = r.reply, text = a.text || '';
    log.push([words, a]);
    if (NEVER_SAID.test(text) || NEVER_SAID.test(JSON.stringify(a))) leaks.push(`${c.id}.${i + 1} said: ${text}`);
    if (want.form) { if (!a.form) bad('should go to the forms, got: ' + text); return; }
    if (a.form) return bad('went to the forms');
    for (const re of want.has || []) if (!re.test(text)) bad(`${re} not in: ${text}`);
    for (const re of want.not || []) if (re.test(text)) bad(`${re} must not be in: ${text}`);
    if (want.ask) { if (!a.options || !a.options.length) bad('should ask back, got: ' + text); else if (want.ask !== true && !a.options.some((o) => want.ask.test(o.label))) bad('choices: ' + a.options.map((o) => o.label).join(' | ')); }
    else if (a.options && !a.off && !a.unsure) bad('asked back: ' + text);
    if (want.open && (!a.open || a.open.to !== want.open)) bad(`button ${a.open && a.open.to}, not ${want.open} (${text})`);
    if (!want.ask && !want.off && !(a.open && a.open.to && a.open.label)) bad('no button: ' + text);
    if (want.off && !a.off) bad('should say it can\'t help, got: ' + text);
  });
  return { id: c.id, tag: c.tag, ok: !wrong.length && !leaks.length, turns: c.talk.length, ai, wrong, leaks, log };
}
export function score(cases) {
  const rs = cases.map(runCase), sum = (f) => rs.reduce((a, r) => a + f(r), 0), perm = rs.filter((r) => r.tag === 'permission');
  return { rs, total: rs.length, ok: rs.filter((r) => r.ok).length, turns: sum((r) => r.turns), rightTurns: sum((r) => r.turns) - new Set(rs.flatMap((r) => r.wrong.concat(r.leaks).map((w) => w.split(/[ ]/)[0]))).size, ai: sum((r) => r.ai), perm: perm.length, permOk: perm.filter((r) => r.ok).length, leaks: rs.flatMap((r) => r.leaks), wrong: rs.flatMap((r) => r.wrong) };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const unseen = process.argv.includes('--unseen');
  const cases = unseen ? (await import('./talk-unseen.mjs')).UNSEEN : (await import('./talk-cases.mjs')).CASES;
  const s = score(cases);
  if (process.argv.includes('--log')) for (const r of s.rs) { console.log('\n' + r.id + ' ' + r.tag); for (const [w, a] of r.log) console.log('  > ' + w + '\n    ' + (a.form ? '[form]' : a.text) + (a.open ? ' [' + a.open.to + ']' : '') + (a.options ? ' {' + a.options.map((o) => o.label).join(' | ') + '}' : '')); }
  for (const w of s.wrong.concat(s.leaks)) console.log('WRONG ' + w);
  console.log(`${unseen ? 'unseen' : 'seen'}: ${s.ok}/${s.total} conversations, ${s.rightTurns}/${s.turns} turns; permission ${s.permOk}/${s.perm}; AI needed in ${s.ai} turns; leaks ${s.leaks.length}`);
}
