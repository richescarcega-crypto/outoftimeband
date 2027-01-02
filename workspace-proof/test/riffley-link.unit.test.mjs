// THE FORM LINK IS LOCKED (Dec 30, "yes, lock that in"; new colors, then smaller, Jan 2: "it's too big, it dominates... make
// that much smaller and make it a different color"). A row like the others: the whole logo on its blend, then "Auto-fill form" in
// small quiet words, the same on every form. Don't change these values to make this pass; put the link back.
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
test('RLK2 the whole logo on its blend, one file for dark and light, a 114x40 pill', () => {
  assert.deepEqual([...link.html.matchAll(/<img[^>]*>/g)].map((m) => m[0]), ['<img class="rl-logo" src="brand/Riffley.svg" width="114" height="40" alt="">']);
  const logo = rules('.rl-logo').join(';');
  assert.deepEqual(['width', 'height', 'padding', 'border-radius', 'background'].map((v) => value(logo, v)), ['114px !important', '40px !important', '5px 20px !important', '20px !important', 'linear-gradient(100deg,#2FF5DC,#6ACBFF,#FF8FD8) !important']);
});
test('RLK3 a row no taller than its neighbors, with small quiet words: the logo is what stands out', () => {
  const [dark, light] = rules('button.rl'), words = rules('.rl-words').join(';');
  assert.equal(value(dark, 'min-height'), '54px !important');   // the choices around it are 53 to 57
  assert.match(value(words, 'font'), /^500 15px\/20px /);         // the choices' own names are 600 to 700 at 15 and up
  assert.deepEqual(['--bg', '--head'].map((v) => value(dark, v)), ['rgba(150,190,255,.13)', '#d3e3fc']);
  assert.deepEqual(['--bg', '--head'].map((v) => value(light, v)), ['#fff', '#3a5078']);
  assert.equal(value(dark, 'background'), 'var(--bg) border-box !important');
  assert.equal(value(words, 'color'), 'var(--head) !important');
  // The words are centered beside the logo, and there is no arrow: it read as a drop-down menu (the bandleader, Jan 2).
  assert.equal(value(words, 'text-align'), 'center !important'); assert.equal(value(words, 'margin'), '0 7px 0 14px !important'); assert.equal(value(dark, 'padding'), '0 7px !important');
  assert.doesNotMatch(link.html, /<svg|rl-arrow/);
});
test('RLK4 the link is made in one place', () => {
  const made = readdirSync(js).filter((f) => f.endsWith('.js') && f !== 'oot-release-notes.js' /* What's new names it */ && /Auto-fill form|rl-words/.test(readFileSync(new URL(f, js), 'utf8')));
  assert.deepEqual(made, ['oot-assist-forms.js']);
});
