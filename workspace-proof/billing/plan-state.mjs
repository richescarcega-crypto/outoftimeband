// What a band may do, from its dates alone. Groundwork for piece 4 of SUBSCRIPTIONS-NEXT.md.
// NOT IN THE APP: no build copies this folder, nothing imports it, and it takes no payments.
//
// Decided: $9 a month for the payer's first band, $3 for each extra band they own ($90 and $30 a year); members and subs
// free; full access through the paid period, then 90 days read-only, then hidden; 12 months kept in all; the owner is told
// before anything is deleted; the original band is complimentary.
// PROPOSED, not yet decided: the trial's length (30 days, 30 more if no gig has been played), and the owner being able to
// download for the whole 12 months (the Dec 6 plan stops at day 90).
export const PRICE = { month: { first: 9, extra: 3 }, year: { first: 90, extra: 30 } };
export const TERMS = { trialDays: 30, trialExtraDays: 30, readOnlyDays: 90, keepMonths: 12, noticeDays: [30, 7] };

const DAY = 86400000, ISO = /^\d{4}-\d{2}-\d{2}$/;
const ms = (d) => {
  const t = ISO.test(String(d)) ? Date.parse(d + 'T00:00:00Z') : NaN;
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== d) throw new Error('not a date: ' + d);
  return t;
};
export const addDays = (d, n) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);
/** The same day n months on; Jan 31 plus one month is the last day of February, never March. */
export function addMonths(d, n) {
  const t = new Date(ms(d)), day = t.getUTCDate();
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + n, Math.min(day, last))).toISOString().slice(0, 10);
}

/** What one payer owes for the bands they own. A band that is free (complimentary) isn't counted. */
export function price(bands, every = 'month') {
  const p = PRICE[every];
  if (!p || !Number.isInteger(bands) || bands < 0) throw new Error('price: a whole number of bands, by month or year');
  return bands ? p.first + (bands - 1) * p.extra : 0;
}

const can = (see, change, download) => ({ see, change, download });
/**
 * plan: { free?, trialStart?, gigPlayed?, paidThrough? }; dates are yyyy-mm-dd, and paidThrough is the last paid day.
 * Returns { state, can: { see, change, download }, until, notice }. `see` and `change` are the most any member may do:
 * roles still limit each person. `download` is the owner's. No state says a band may be deleted by a program.
 */
export function bandState(plan, today) {
  ms(today);
  if (plan.free) return { state: 'free', can: can(true, true, true), until: '', notice: '' };
  if (!plan.paidThrough && !plan.trialStart) throw new Error('a band needs a trial start or a paid-through date');
  const trialEnd = plan.trialStart ? addDays(plan.trialStart, TERMS.trialDays + (plan.gigPlayed ? 0 : TERMS.trialExtraDays) - 1) : '';
  if (plan.paidThrough) ms(plan.paidThrough);
  if (plan.paidThrough && today <= plan.paidThrough) return { state: 'paid', can: can(true, true, true), until: plan.paidThrough, notice: '' };
  if (trialEnd && today <= trialEnd) return { state: 'trial', can: can(true, true, true), until: trialEnd, notice: '' };
  const end = [plan.paidThrough || '', trialEnd].sort().pop();
  const readOnlyTo = addDays(end, TERMS.readOnlyDays), keepTo = addMonths(end, TERMS.keepMonths);
  const left = Math.round((ms(keepTo) - ms(today)) / DAY);
  const due = TERMS.noticeDays.filter((n) => left >= 0 && left <= n).pop();
  const notice = due ? `delete-in-${due}` : '';
  if (today <= readOnlyTo) return { state: 'read-only', can: can(true, false, true), until: readOnlyTo, notice };
  if (today <= keepTo) return { state: 'hidden', can: can(false, false, true), until: keepTo, notice };
  return { state: 'past-keeping', can: can(false, false, false), until: keepTo, notice: 'ask-the-owner-first' };
}
