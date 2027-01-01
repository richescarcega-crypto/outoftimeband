// The phones' clock for tests that check "this year" on Pay against a gig played days or weeks ago: a Thursday in October, so the gig,
// today and the next gig are in one year whatever day the tests run (Jan 1, 2027: a gig "three days ago" was last year's, and the app
// rightly said $0.00). Give SET_CLOCK to J.phone as its init script and work every date out from now(). Shortcut: the clock is set.
//
// One clock for every phone in the file: it runs on from one start, a fixed step away from the real time. (clockScript starts again at
// the set moment on every page load, so people who joined one after the other could get the same or reversed joining times; the roster
// then comes in another order, and with it who is listed first and who gets a payout's spare penny.)
import { clockScript } from './tutorial-kit.mjs';   // also keeps invitations usable while the clock is set (freshenInvites)
export const AT = '2026-10-15T12:00:00Z';
const STARTED = Date.now();
/** A page script: the time is iso when this file was loaded, and runs on from there, the same on every phone and after every reload. */
export function runningClock(iso) {
  const s = clockScript(iso), from = '- R.now();';
  if (s.split(from).length !== 2) throw new Error('clockScript has changed: set-clock.mjs must follow it');
  return s.replace(from, '- ' + STARTED + ';');
}
export const SET_CLOCK = runningClock(AT);
/** The day the phones think it is. */
export const now = () => new Date(Date.parse(AT));
/** How many months the phones' Calendar must go from this month to show d. */
export const months = (d) => { const n = now(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
