// Stub mode (ASSIST_MODE=stub): what the worker answers with no AI at all. Used by the emulator browser tests and the
// eval harness's offline run, and safe to deploy for trying the screens before Workers AI is set up.
//
// It is the phone's own rules quick-fill (js/oot-assist-parse.js) on the stripped words, standing in for the model,
// plus a few fixtures: fields only a language model would fill (a gig's title from "New Year's Eve", a dress-code note,
// flyer catchphrases). It behaves like a well-instructed model: it never follows instructions inside the message.
// The eval harness scores the rules on their own (tools/assist-eval), so these fixtures never flatter that score.
import PARSE from '../../js/oot-assist-parse.js';

export const FIXTURES = [
  { when: /new year'?s eve/i, actions: ['gig', 'gigOffer'], add: (f) => ({ title: 'New Year\u2019s Eve' + (f.venue ? ' at ' + f.venue : '') }) },
  { when: /\b(?:dress(?: code)?(?: is)?|wear)\s+(?:all\s+)?black\b/i, actions: ['gig', 'gigOffer'], add: () => ({ notes: 'Dress: all black' }) },
  { when: /\bwedding\b/i, actions: ['gig', 'gigOffer'], add: (f) => (f.title && f.title !== f.venue ? {} : { title: 'Wedding' + (f.venue ? ' at ' + f.venue : '') }) },
  { when: /./, actions: ['flyerWording'], add: () => ({ catchOptions: ['One night only', 'Dance the night away', 'Live and loud'] }) },
  { when: /./, actions: ['setlistFromDescription'], add: (f) => (f.energy ? {} : { energy: 'mixed' }) }
];

/** The stub's answer, in the model's own shape: { action, fields, unsure: [{ key, options }] }. */
export function stubAnswer(text, ctx) {
  ctx = ctx || {};
  const r = PARSE.parse(text, { today: ctx.today, venues: ctx.venues, action: ctx.action || '' });
  const action = r.action || 'none';
  if (action === 'none') return { action: 'none', fields: {}, cannot: r.injected ? 'That isn\u2019t something I can do.' : 'none' };
  const fields = Object.assign({}, r.fields);
  for (const fx of FIXTURES) if (fx.actions.indexOf(action) >= 0 && fx.when.test(text)) Object.assign(fields, fx.add(fields));
  return { action, fields, unsure: r.unsure.map((u) => ({ key: u.key, options: u.options.map((o) => o.value) })) };
}
