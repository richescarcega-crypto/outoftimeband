// FIRST-OPEN-SPEED (Dec 29): the published copy leaves out the comments and spare spaces in the app's own scripts and
// styles, which phones never use. Names and logic stay as written, so a phone runs the same code that is in the
// repository. Used by production/build-live.mjs, staging/build-staging.mjs and, with OOT_TRIM=1, the browser tests' server.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'workspace-proof', 'package.json'));

/** One file's text, trimmed. A file that can't be read as code stops the build: it is never shipped half done. */
export function trimText(name, text) {
  const { transformSync } = require('esbuild');
  return transformSync(text, { loader: name.endsWith('.css') ? 'css' : 'js', sourcefile: name, charset: 'utf8', legalComments: 'none',
    minifyWhitespace: true, minifyIdentifiers: false, minifySyntax: false }).code;
}

/** Every script and style in a built copy, trimmed in place. Service workers are at the root and are left alone. */
export function trimBuild(out) {
  let files = 0, before = 0, after = 0;
  for (const dir of ['js', 'css']) {
    if (!fs.existsSync(path.join(out, dir))) continue;
    for (const f of fs.readdirSync(path.join(out, dir), { recursive: true })) {
      const p = path.join(out, dir, f);
      if (!/\.(js|css)$/.test(f) || /\.min\./.test(f) || !fs.statSync(p).isFile()) continue;
      const src = fs.readFileSync(p, 'utf8'), txt = trimText(dir + '/' + f, src);
      fs.writeFileSync(p, txt); files++; before += Buffer.byteLength(src); after += Buffer.byteLength(txt);
    }
  }
  const page = path.join(out, 'index.html');
  if (fs.existsSync(page)) fs.writeFileSync(page, trimHtml(fs.readFileSync(page, 'utf8')));
  if (files < 50) throw new Error('trim: expected the app\'s scripts and styles, found ' + files);
  return { files, before, after };
}

/** The page without its comments. Scripts, styles and text boxes are left exactly as written. */
export function trimHtml(html) {
  return html.split(/(<(script|style|textarea|pre)\b[\s\S]*?<\/\2>)/i)
    .filter((_, i) => i % 3 !== 2)   // the captured tag names
    .map((part, i) => (i % 2 ? part : part.replace(/<!--(?!\[if)[\s\S]*?-->/g, '').replace(/\n[ \t]*(?:\n[ \t]*)+/g, '\n'))).join('');
}
