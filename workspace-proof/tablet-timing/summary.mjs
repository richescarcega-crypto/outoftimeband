// The numbers in words: the middle one and the slowest one, in seconds. Shared by the run and "test table".
export const middle = (a) => { const b = a.filter((x) => x != null).sort((x, y) => x - y); return !b.length ? null : b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2; };
const NAMES = { home: 'Home', cal: 'Calendar', songs: 'Songs', sets: 'Setlists', chat: 'Chat', band: 'Mates', pay: 'Pay' }, STATES = ['first', 'again', 'after a note', 'after a gig'];
const SAID = { first: 'first time since opening', again: 'again', 'after a note': 'after a "Saved" note', 'after a gig': 'after a gig page' };
const sec = (x) => x == null ? '-' : (x / 1000).toFixed(x < 9950 ? 2 : 1);
const val = (r, k) => r.over ? r.over : r[k];
const both = (rows, k) => { const a = rows.map((r) => val(r, k)).filter((x) => x != null); return a.length ? `${sec(middle(a))} / ${sec(Math.max(...a))}` : '-'; };
/** Usable, and never before it can be seen (the two are read by different clocks' ticks, a few hundredths apart). */
const ready = (rows, k) => both(rows.map((r) => r.over || r[k] == null ? r : { [k]: Math.max(r[k], r.glass || 0) }), k);
const pick = (D, o) => D.rows.filter((r) => Object.entries(o).every(([k, v]) => r[k] === v));
const line = (name, cells) => '  ' + name.padEnd(34) + cells.map((c) => String(c).padEnd(16)).join('');
// The slowed desktop (Jan 1; Chromium at a sixth of its speed, 1280 x 800, same band and pictures, 60 taps a version): usable, first and repeats together.
const DESK = { sideways: ['10.4 / 19.7', '0.35 / 2.04'], upright: ['9.57 / 17.1', '0.31 / 1.40'] };
const four = (D, o, k = 'usable') => ['live', 'faster'].flatMap((version) => [both(pick(D, { ...o, version }), 'glass'), ready(pick(D, { ...o, version }), k)]), some = (c) => c.some((x) => x !== '-');

export function summary(D) {
  const taps = D.rows.filter((r) => r.state !== 'turn').length, turns = D.rows.length - taps, out = [];
  out.push(`Tablet timing test${D.finished ? '' : ` (stopped early: ${D.stopped || 'not finished'})`}: ${taps} taps and ${turns} turns timed in ${D.minutes ?? '?'} minutes.`,
    'Seconds from the finger touching a tab: middle / slowest. "Seen" is when the tab is on the screen, "usable" when it would answer a tap.', '', line('', ['LIVE seen', 'LIVE usable', 'FASTER seen', 'FASTER usable']));
  for (const way of ['sideways', 'upright']) {
    if (!pick(D, { way }).length) continue; out.push('Held ' + way);
    for (const state of STATES) { const c = four(D, { way, state }); if (some(c)) out.push(line('Any tab, ' + SAID[state], c)); }
    for (const state of ['first', 'again']) { const c = four(D, { way, state, to: 'songs' }, 'songs'); if (some(c)) out.push(line('Songs, ' + (state === 'first' ? 'first time' : state) + ' (every song)', c)); }
    out.push(line('(any tab, a slowed computer)', ['', DESK[way][0], '', DESK[way][1]]));
  }
  if (turns) out.push('Turning the tablet', ...['upright', 'sideways'].map((turn) => line('to ' + turn, four(D, { state: 'turn', turn }))));
  const heat = (D.health || []).map((h) => h.heat), over = D.rows.filter((r) => r.over).length, rest = D.rows.filter((r) => r.restless).length, miss = (D.missed || []).length - over;
  out.push('', `${miss} tap${miss === 1 ? '' : 's'} missed and not counted. ${over} took over 60 seconds (counted as 60). ${rest} times the app never went quiet afterwards.`);
  if (heat.length) out.push(`The tablet was ${Math.min(...heat)} to ${Math.max(...heat)} °C. Battery ${D.health[0].level}% at the start, ${D.health[D.health.length - 1].level}% at the last check.`);
  if ((D.pageErrors || []).length) out.push('The app reported problems: ' + D.pageErrors.join(' | '));
  return out.join('\n') + '\n';
}
/** Every tab on its own: drawn, on the glass, usable. */
export function table(D) {
  const out = [`${D.test}, started ${D.started}. Seconds, middle / slowest (how many).`, 'drawn: worked out and handed to be painted. glass: on the screen. usable: a tap would be answered.'];
  for (const way of ['sideways', 'upright']) for (const state of STATES) {
    if (!pick(D, { way, state }).length) continue; out.push('', `${way}, ${SAID[state]}`, line('', ['live drawn', 'faster drawn', 'live glass', 'faster glass', 'live usable', 'faster usable', 'how many']));
    for (const [from, to] of ['cal', 'songs', 'sets', 'chat', 'band', 'pay'].flatMap((t) => [['home', t], [t, 'home']])) { const g = (version) => pick(D, { way, state, version, from, to }); out.push(line(`${NAMES[from]} to ${NAMES[to]}`, [...['drawn', 'glass', 'usable'].flatMap((k) => [both(g('live'), k), both(g('faster'), k)]), g('live').length + ' ' + g('faster').length])); }
  }
  if (pick(D, { state: 'turn' }).length) { out.push('', 'turning', line('', ['live drawn', 'faster drawn', 'live glass', 'faster glass', 'live usable', 'faster usable']));
    for (const turn of ['upright', 'sideways']) for (const to of Object.keys(NAMES)) out.push(line(`${NAMES[to]}, to ${turn}`, ['drawn', 'glass', 'usable'].flatMap((k) => ['live', 'faster'].map((version) => both(pick(D, { state: 'turn', turn, to, version }), k))))); }
  return out.join('\n');
}
