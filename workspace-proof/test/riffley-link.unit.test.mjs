// THE FORM LINK IS LOCKED (Dec 30): "yes, lock that in." The whole logo at 99x40, "Auto-fill form" and the arrow in gold on
// electric blue, the same on every form, dark and light. Don't change these values to make this pass; put the link back.
// Only the bandleader can ask for a different one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
const { link } = createRequire(import.meta.url)('../../js/oot-assist-forms.js');
const js = new URL('../../js/', import.meta.url);
/** Every rule for a selector ending, outside the small-screen blocks: its declarations. */
const rules = (end) => link.css.split('\n').filter((l) => !l.startsWith('@media')).flatMap((l) => [...l.matchAll(/([^{}]+)\{([^{}]*)\}/g)]).filter((m) => m[1].trim().endsWith(end)).map((m) => m[2]);
const value = (css, name) => (css.match(new RegExp('(?:^|;)' + name + ':([^;]+)')) || [])[1];

test('RLK1 the words are "Auto-fill form" and nothing else', () => {
  assert.equal(link.words, 'Auto-fill form');
  assert.equal(link.html.replace(/<[^>]+>/g, ''), 'Auto-fill form');
});
test('RLK2 the whole logo, one file for dark and light, at 99x40', () => {
  assert.deepEqual([...link.html.matchAll(/<img[^>]*>/g)].map((m) => m[0]), ['<img class="rl-logo" src="brand/Riffley-dark.svg" width="99" height="40" alt="">']);
  const logo = rules('.rl-logo').join(';');
  assert.deepEqual([value(logo, 'width'), value(logo, 'height')], ['99px !important', '40px !important']);
});
test('RLK3 gold words and arrow on electric blue, and light mode changes none of them', () => {
  const [dark, light] = rules('button.rl');
  assert.deepEqual(['--bg', '--head', '--arrow'].map((v) => value(dark, v)), ['#1f6bff', '#ffdd55', '#ffdd55']);
  assert.match(light, /--edge/); for (const v of ['--bg', '--head', '--arrow', 'color', 'background']) assert.equal(value(light, v), undefined, 'light mode sets ' + v);
  assert.equal(value(dark, 'background'), 'var(--bg) !important');
  assert.equal(value(rules('.rl-words').join(';'), 'color'), 'var(--head) !important');
  assert.equal(value(rules('.rl-arrow').join(';'), 'stroke'), 'var(--arrow)');
});
test('RLK4 the link is made in one place', () => {
  const made = readdirSync(js).filter((f) => f.endsWith('.js') && f !== 'oot-release-notes.js' /* What's new names it */ && /Auto-fill form|rl-words/.test(readFileSync(new URL(f, js), 'utf8')));
  assert.deepEqual(made, ['oot-assist-forms.js']);
});
