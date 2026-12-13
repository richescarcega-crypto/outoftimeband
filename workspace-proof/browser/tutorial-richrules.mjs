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

/** The bandleader's wording rules, checked on the script before anything is filmed (Dec 13): a notice on Home is
 *  "a banner shows up on Home", never "Home says / shows / has" or the sheet's own title; a phone switch has no role
 *  aside (the whose-phone banner shows the role). */
export function checkWording(lines) {
  const bad = [];
  for (const l of lines) {
    if (/\bHome (says|shows|has)\b/i.test(l.text)) bad.push(`${l.id}: "Home says/shows/has" (say "a banner shows up on Home")`);
    if (/needs my attention/i.test(l.text)) bad.push(`${l.id}: "Needs my attention" (say "a banner shows up on Home")`);
    if (/, (a band member|the admin|the bandleader),/i.test(l.text)) bad.push(`${l.id}: a role aside after the phone`);
    // Which calendar (Dec 13): the band app's Calendar, or the phone's native calendar (the iPhone's Calendar app,
    // Google Calendar). A bare "calendar" leaves the viewer guessing.
    if (/calendar/i.test(l.text) && !/band app|band's|native|iPhone|Google|calendar file/i.test(l.text)) bad.push(`${l.id}: "calendar" without saying which (the band app's, or your phone's native calendar)`);
  }
  // The first "calendar file" says what it's for (your phone's native calendar), in that line or an earlier one.
  const cf = lines.findIndex((l) => /calendar file/i.test(l.text));
  if (cf >= 0 && !lines.slice(0, cf + 1).some((l) => /calendar file.*(native|iPhone|Google)|calendar file for your phone/i.test(l.text))) bad.push(`${lines[cf].id}: the first "calendar file" doesn't say it's for your phone's native calendar`);
  assert.deepEqual(bad, [], 'the narration follows the bandleader\'s wording rules');
}

export function richRules(R, L) {
  if (L) checkWording(L.SCRIPT.lines);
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
  /** A note the app pops up (#app-toast): the line about it starts while it's up, it's ringed, and it must still be on
   *  screen when the line ends (Rich, Dec 13: nothing is described after it's gone). The kit never holds a toast longer
   *  than the app does. */
  const note = async (s, id, re) => {
    const up = (src) => { const el = document.getElementById('app-toast'); return !!el && el.style.display !== 'none' && getComputedStyle(el).opacity !== '0' && new RegExp(src).test(el.textContent); };
    await s.page.waitForFunction(up, re.source, { timeout: 10000 });
    R.say(s, id);
    if (!RECORD) return;
    await R.spot(s, s.page.locator('#app-toast'));
    await R.until(1, 0);
    assert.ok(await s.page.evaluate(up, re.source), `the note is still on screen when "${id}" ends`);
    await s.page.waitForTimeout(800);
    await R.unspot(s);
  };
  return { done, type, fill, menu, note };
}
