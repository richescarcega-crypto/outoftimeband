// LABEL-DRIFT (request 480, Dec 27: the Bands button was still "Switch" in five lessons filmed before the rename). While
// a lesson is filmed, the kit reads the words on the visible controls and headings at every line; the ones that are the
// app's own fixed words (written in its source, not built from the band's data) are stamped into tutorials/<id>.json
// as `labels`. Unit test TS-LABELS then fails for a lesson whose stamped label is no longer anywhere in the app: the
// screen in the video no longer matches the app, so the lesson is re-filmed.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
let cache = null;
/** The app's source text: index.html and js/*.js. */
export function appSource(root = ROOT) {
  if (cache && cache.root === root) return cache.text;
  const js = path.join(root, 'js');
  const text = [path.join(root, 'index.html')].concat(fs.readdirSync(js).filter((f) => f.endsWith('.js')).map((f) => path.join(js, f)))
    .filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  cache = { root, text };
  return text;
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Is `label` written in the app's source as a whole string or element text (a quote or tag edge on both sides)? Also
 *  matched with & written &amp; and ' written \'. */
export function isAppLabel(label, src = appSource()) {
  if (!label || label.length < 3 || label.length > 40 || /\n/.test(label) || /^\d/.test(label)) return false;
  const forms = [esc(label), esc(label.replace(/&/g, '&amp;')), esc(label).replace(/'/g, "\\\\'")];
  return forms.some((f) => new RegExp('[>\'"`]\\s*' + f + '\\s*[<\'"`]').test(src));
}
/** In the page: the words on visible controls and headings. */
export const READ_LABELS = () => [...document.querySelectorAll('button, [role=button], [role=tab], a, h1, h2, h3, label, .bb-role')]
  .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')
  .map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim()).filter((t) => t && t.length <= 40);
