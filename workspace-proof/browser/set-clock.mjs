// The phones' clock for tests that check "this year" on Pay against a gig played days or weeks ago: a Thursday in October, so the gig,
// today and the next gig are in one year whatever day the tests run (Jan 1, 2027: a gig "three days ago" was last year's, and the app
// rightly said $0.00). Give SET_CLOCK to J.phone as its init script and work every date out from now(). Shortcut: the clock is set.
import { clockScript } from './tutorial-kit.mjs';
export const AT = '2026-10-15T12:00:00Z';
export const SET_CLOCK = clockScript(AT);
/** The day the phones think it is. */
export const now = () => new Date(Date.parse(AT));
/** How many months the phones' Calendar must go from this month to show d. */
export const months = (d) => { const n = now(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
