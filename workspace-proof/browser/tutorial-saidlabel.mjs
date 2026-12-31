// TAP-SAID (overview review, Dec 30: the Calendar tab, Post to the band and Publish revision 1 were tapped with their
// names never said). HARD RULE 3 says a tapped label is said in its line; checkScript only knew the labels a line lists in
// `taps`. This reads what is on the control as it is tapped, on plain runs and takes alike, and looks for it in the line.
// Report only (Dec 30): it prints, and fails nothing, until the list over every lesson has been read.

/** Taps that need no name said: closing or going back (request 322), and a ⋮, which is said as "three dots" or not at all. */
export const NO_NAME = [
  [/^(x|×|✕|✖|close\b.*|dismiss\b.*)$/i, 'an X'],
  [/^(‹|←|<)?\s*back\b.*$|^(‹|←)$/i, 'a Back'],
  [/^(⋮|…|⋯|more|menu|.*\b(options|menu|actions))$/i, 'three dots']
];
const plain = (t) => String(t || '').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
const words = (t) => plain(t).toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}'$.:]+/gu, ' ').replace(/[.:]+(?=\s|$)/g, '').trim();
/** Page function, on the element tapped: its control, the control's words (one entry per line it shows) and its name. */
export const readTapped = (el) => {
  const c = el.closest('button, a, label, summary, [role="button"], [role="tab"], [role="menuitem"], [role="switch"], [role="checkbox"], [onclick], select') || el;
  const f = /^(input|select|textarea)$/i.test(c.tagName) ? c : null;
  const lab = f && f.labels && f.labels[0];
  return { shown: ((f ? (lab ? lab.innerText : '') : c.innerText) || '').split('\n').map((x) => x.trim()).filter(Boolean),
    name: c.getAttribute('aria-label') || c.getAttribute('title') || (f && f.getAttribute('placeholder')) || '', field: !!f, day: !!c.closest('.dc') };
};
const said = (label, text) => { const l = words(label), t = words(text); return !!l && (` ${t} `).includes(` ${l} `); };
/** One tap against its line: { ok, why } where why is how it was said, or what makes it exempt. `before` is the line before. */
export function tapSaid(ctl, text, before = '') {
  const shown = (ctl.shown || []).map((x) => plain(x).replace(/^[^\p{L}\p{N}$⋮…⋯×✕✖‹←]+/u, '').replace(/[\s›▾▸…]+$/u, '')).filter(Boolean);
  const all = [...shown, plain(ctl.name)].filter(Boolean), label = shown.find((x) => /[\p{L}]{2}/u.test(x)) || plain(ctl.name) || shown[0] || '';
  // Only what the control itself reads decides an exemption; a control with words of its own is never "an icon".
  const has = (x) => /[\p{L}\p{N}]{2}/u.test(x), own = shown.some(has) ? shown.filter(has) : [plain(ctl.name) || shown[0] || ''];
  for (const [re, what] of NO_NAME) if (own.length === 1 && re.test(own[0])) return { ok: true, label, why: what };
  if (!label) return { ok: false, label: '(no words, no name)', why: 'nothing to say it by' };
  if (ctl.field) return { ok: true, label, why: 'a form field (its value is what the line names)' };
  if (ctl.day) return { ok: true, label, why: 'a day on the Calendar' };
  const hit = all.find((x) => said(x, text));
  if (hit) return { ok: true, label, why: `says "${hit}"` };
  // A row or card (several things on it) opened in the line after the one that names it.
  const prev = all.find((x) => /[\p{L}]{3}/u.test(x) && said(x, before));
  return { ok: false, label, why: prev ? `said in the line before ("${prev}")` : 'not said' };
}
/** The report's lines, for a lesson's taps: [{ line, text, before, ctl }]. */
export const saidReport = (slug, taps) => {
  const rows = taps.map((t) => ({ ...t, r: tapSaid(t.ctl, t.text, t.before) })), miss = rows.filter((x) => !x.r.ok);
  return [`TAP-SAID ${slug}: ${rows.length} taps, ${miss.length} not said in their line`,
    ...miss.map((x) => `TAP-SAID ${slug} ${x.line}: "${x.r.label}" ${x.r.why} | ${x.text}`)];
};
