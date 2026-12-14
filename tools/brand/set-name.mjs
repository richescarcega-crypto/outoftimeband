#!/usr/bin/env node
// PRODUCT-NAME: set the app's name in every place that holds it, in one step.
//   node tools/brand/set-name.mjs "New Name"
// Rewrites js/oot-brand.js (the one constant every screen reads) and the static copies that can't run code:
// manifest.json (name, short_name), index.html (<title>, apple-mobile-web-app-title), credits.html (title and lead line).
// Then run: cd workspace-proof && node --test test/product-name.unit.test.mjs
// It changes nothing else: the address (/outoftimeband/), project ids, storage keys and code names stay.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const name = String(process.argv[2] || '').trim();
if (!name || /['"<>&\\\n]/.test(name) || name.length > 30) {
  console.error('usage: node tools/brand/set-name.mjs "New Name"  (plain text, up to 30 characters, no quotes or < > & \\)');
  process.exit(1);
}
const file = (f) => path.join(ROOT, f);
function edit(f, pairs) {
  let s = fs.readFileSync(file(f), 'utf8');
  for (const [re, to] of pairs) {
    if (!re.test(s)) throw new Error(f + ': not found: ' + re);
    s = s.replace(re, to);
  }
  fs.writeFileSync(file(f), s);
  console.log('updated ' + f);
}
const old = (fs.readFileSync(file('js/oot-brand.js'), 'utf8').match(/var NAME = '([^']*)';/) || [])[1];
if (!old) throw new Error('js/oot-brand.js: NAME not found');
edit('js/oot-brand.js', [[/var NAME = '[^']*';/, `var NAME = '${name}';`]]);
const m = JSON.parse(fs.readFileSync(file('manifest.json'), 'utf8'));
m.name = name; m.short_name = name;
fs.writeFileSync(file('manifest.json'), JSON.stringify(m, null, 2) + '\n');
console.log('updated manifest.json');
edit('index.html', [[/<title>[^<]*<\/title>/, `<title>${name}</title>`], [/<meta name="apple-mobile-web-app-title" content="[^"]*">/, `<meta name="apple-mobile-web-app-title" content="${name}">`]]);
edit('credits.html', [[/<title>Credits · [^<]*<\/title>/, `<title>Credits · ${name}</title>`], [/Where [^<]*'s song details come from\./, `Where ${name}'s song details come from.`]]);
console.log(`"${old}" → "${name}". Docs that name it in prose (BETA-TERMS.md, RENAME-BANDROOM.md) are edited by hand.`);
