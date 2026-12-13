// The bandleader's rules of Dec 13 for every lesson, on top of tutorial-kit.mjs and tutorial-paced.mjs.
//
//   1. A finished entry is seen: after anything is typed or picked in a field, the finished value is ringed and held
//      about 1.7 s before the lesson scrolls or moves on (done, type, fill).
//   2. A ⋮ menu is walked: when it opens, every option is ringed in order, top to bottom (about 1 s each, 0.7 s on a
//      long menu), while one short line names a few of them; the next line says "In our example, let's …" and taps
//      the one the lesson uses (menu).
//
// Shortcuts a musician can't take (named, per CLAUDE.md): fill() stands in for a phone's own date and time pickers;
// the ring is a footage helper (page.evaluate), as in tutorial-kit.mjs.
import assert from 'node:assert/strict';
import { RECORD } from './tutorial-kit.mjs';

export function richRules(R) {
  const loc = (s, sel) => (typeof sel === 'string' ? s.page.locator(sel) : sel);
  /** The finished value, ringed and held. */
  const done = async (s, sel) => {
    if (!RECORD) return;
    await R.spot(s, loc(s, sel)); await s.page.waitForTimeout(1700); await R.unspot(s);
  };
  /** Typed key by key, then held. */
  const type = async (s, sel, text) => { await R.type(s, loc(s, sel), text); await done(s, sel); };
  /** Set directly (a phone's own picker stands behind it), then held. */
  const fill = async (s, sel, v) => { await loc(s, sel).fill(v); await done(s, sel); };
  /** The open ⋮ sheet's options, top to bottom: their labels must start with `expect` (the ones the line names, in
   *  order, may be a subset), then `id` is said while each is ringed in turn. */
  const menu = async (s, sheet, id, expect = []) => {
    const btns = sheet.locator('.songs-sheet-btn');
    await btns.first().waitFor({ state: 'visible', timeout: 10000 });
    const all = [], labels = [];
    for (let i = 0, n = await btns.count(); i < n; i++) {
      const b = btns.nth(i);
      if (!(await b.isVisible())) continue;
      all.push(b);
      const lb = b.locator('.songs-sheet-btn-label');
      labels.push((await ((await lb.count()) ? lb.first() : b).innerText()).replace(/\s+/g, ' ').trim());
    }
    let k = 0;
    for (const e of expect) { while (k < labels.length && !labels[k].startsWith(e)) k++; assert.ok(k < labels.length, `the menu has ${e}, in order: ${JSON.stringify(labels)}`); k++; }
    console.log(`[menu ${id}]`, JSON.stringify(labels));
    R.say(s, id);
    await R.showEach(s, all, all.length > 6 ? 700 : 1000);
    return labels;
  };
  return { done, type, fill, menu };
}
