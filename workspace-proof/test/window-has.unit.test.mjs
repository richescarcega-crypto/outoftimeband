// WINDOW-HAS: "is that window open anywhere?" asked of the whole page (body:has(…)) makes the browser restyle the whole tab at every small
// change from the first time it is true until the app is opened again. Windows sit side by side: ask the window itself (#a:has(~ #b), #b ~ #a).
// #app and #cnt hold every tab, and a class of the page's own (.oot-tablet) or no name at all (*) is the page too: asking them is the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL('../../', import.meta.url), list = (d, x) => fs.readdirSync(new URL(d, root)).filter((f) => f.endsWith(x)).map((f) => d + f);
const files = [...list('css/', '.css'), ...list('js/', '.js'), 'index.html'], text = Object.fromEntries(files.map((f) => [f, fs.readFileSync(new URL(f, root), 'utf8')]));
// The classes the app puts on <html> and <body>, read from the app itself.
const own = new Set(['oot-tablet', 'oot-side', 'oot-band-mode', 'oot-accounts', 'light']);
for (const t of Object.values(text)) for (const m of t.matchAll(/(?:documentElement|\bbody)\.classList\.(?:add|toggle)\(['"]([\w-]+)['"]/g)) own.add(m[1]);
const END = /[\s>+~,{};'"`]/;
/** The element each :has( is asked of: its names, with what it stands in (body:is(.a,:has(…))) when it has none of its own. */
function asked(css) {
  const out = [];
  for (const m of css.matchAll(/:has\(/g)) {
    let i = m.index, d = 0, names = '', inside = false;
    for (;;) {
      let a = i; for (d = 0; a > 0; a--) { const c = css[a - 1]; if (c === ')' || c === ']') d++; else if (c === '(' || c === '[') { if (!d) break; d--; } else if (!d && END.test(c)) break; }
      let z = m.index + 4; for (d = 0; z < css.length; z++) { const c = css[z]; if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') { if (!d) break; d--; } else if (!d && END.test(c)) break; }
      names += ' ' + css.slice(a, i) + (i === m.index ? css.slice(z, z) : '');
      if (/[#.\[\w*]/.test(names.replace(/:{1,2}(?!root)[\w-]+/g, ''))) break;
      // No name of its own: go out to what it stands in.
      for (d = 0; a > 0; a--) { const c = css[a - 1]; if (c === ')' || c === ']') d++; else if (c === '(' || c === '[') { if (!d) break; d--; } else if (!d && /[{};'"`]/.test(c)) { a = 0; break; } }
      if (a <= 0) break;
      const fn = /:([\w-]+)$/.exec(css.slice(Math.max(0, a - 20), a - 1)); if (!fn) break; if (fn[1] === 'has') { inside = true; break; }
      i = a - 1 - fn[0].length;
    }
    if (!inside) out.push({ names: names.trim(), at: m.index });
  }
  return out;
}
const page = ({ names }) => { const n = names.replace(/:(?:not|has)\([^()]*\)/g, ''); return !/[#.\[\w]/.test(n.replace(/:{1,2}(?!root)[\w-]+/g, '')) || /(?<![\w#.-])(?:body|html)(?![\w-])|:root|#(?:app|cnt)(?![\w-])/.test(n) || [...n.matchAll(/\.([\w-]+)/g)].some((m) => own.has(m[1])); };
const clean = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/html:has\(> body\.oot-stage-printing\)/g, '');   // (that one is for the printer alone)
// A rule written as NAME + ':has(…)' is read with the end of what NAME holds in that file.
const whole = (t) => t.replace(/\b([A-Z]\w*) \+ '/g, (m, n) => {
  const at = t.search(new RegExp('\\b' + n + " = ['A-Z]")); if (at < 0) return m;
  let d = 0, last = "''"; for (const [x] of t.slice(at, at + 400).matchAll(/'[^']*'|[(){}[\];,]/g)) { if ('({['.includes(x)) d++; else if (')}]'.includes(x)) d--; else if (!d && /[;,]/.test(x)) break; else if (!d) last = x; }
  return "'" + last.slice(1, -1);
});
test('WH1 no style rule asks the whole page whether a window is open', () => {
  for (const s of ['body:has(#x) #y{', 'body.light:has(#x){', 'html.a body:not(:has(#x)){', ':where(#app):has(~ #x) #y{', '#cnt:has(#x){', ':root:has(#x) #y{', 'html.oot-tablet:is(.oot-side,:has(#x)) #y{', '.oot-tablet:has(#x) #y{', '.oot-band-mode:has(#x) #y{', '*:has(#x) #y{', ':has(#x) #y{', 'body:is(:has(#x)) #y{', 'body:is(:not(:has(#x)),.a) #y{', ':is(body,#z):has(#x) #y{']) assert.ok(asked(s).some(page), 'must be caught: ' + s);
  for (const s of ['body #y:is(:has(~ #x),#x ~ *){', 'body #sc-pay:has(.a){', 'html.oot-tablet body.light #y.on:not(:has(.z)){', '#gd-body:not(:has(.p))>div:has(>#n){', '#x:has(.a) ~ #y{', 'html.oot-tablet #a .b>span:has(.c,.d){', 'body .w [data-f="s"]:not(:has(+[data-f="c"] .e)) .v{']) assert.ok(!asked(s).some(page), 'must be let through: ' + s);
  assert.ok(files.length > 60); let n = 0;
  const bad = files.flatMap((f) => { const t = whole(clean(text[f])), all = asked(t); n += all.length; return all.filter(page).map((x) => f + ': ' + t.slice(Math.max(0, x.at - 70), x.at + 60).replace(/\s+/g, ' ')); });
  assert.ok(n > 100, 'it read the rules: ' + n); assert.deepEqual(bad, []);
});
