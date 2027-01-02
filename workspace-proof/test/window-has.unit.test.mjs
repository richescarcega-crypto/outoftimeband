// WINDOW-HAS: "is that window open anywhere?" asked of the whole page (body:has(…)) makes the browser restyle the whole tab at every small
// change from the first time it is true until the app is opened again. Windows sit side by side: ask the window itself (#a:has(~ #b), #b ~ #a).
// #app and #cnt hold every tab, so asking them is the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../../', import.meta.url), list = (d, x) => fs.readdirSync(new URL(d, root)).filter((f) => f.endsWith(x)).map((f) => d + f);
const PAGE = /(?:(?<![\w#.-])(?:body|html)|:root|#app|#cnt)(?:[.#][\w-]+|:(?:not|where|is)\([^()]*\)|\[[^\]]*\]|\))*:(?:not\(:)?has\(/;
const clean = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/html:has\(> body\.oot-stage-printing\)/g, '');   // (that one is for the printer alone)
test('WH1 no style rule asks the whole page whether a window is open', () => {
  assert.ok(PAGE.test('body:has(#x) #y{') && PAGE.test('body.light:has(#x){') && PAGE.test('html.a body:not(:has(#x)){') && PAGE.test(':where(#app):has(#x){') && PAGE.test(':where(#app):has(~ #x) #y{') && !PAGE.test('body #y:is(:has(~ #x),#x ~ *){') && !PAGE.test('body #sc-pay:has(.a){'), 'the check itself');
  const files = [...list('css/', '.css'), ...list('js/', '.js'), 'index.html']; assert.ok(files.length > 60);
  const bad = files.flatMap((f) => clean(fs.readFileSync(new URL(f, root), 'utf8')).split('\n').filter((l) => PAGE.test(l)).map((l) => f + ': ' + l.trim().slice(0, 120)));
  assert.deepEqual(bad, []);
});
