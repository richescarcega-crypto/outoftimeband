// "Was this file run directly (node path/to/script.mjs)?" — on Windows (C:\…, file:///C:/…), in a checkout whose
// path has spaces (%20 in the URL) or runs through a symlink. The naive `import.meta.url === 'file://' + argv[1]`
// is false in all three, so the script would exit 0 having done nothing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function isMain(metaUrl, argv1 = process.argv[1]) {
  if (!argv1) return false;
  const real = (p) => { try { return fs.realpathSync.native(p); } catch (e) { return path.resolve(p); } };
  const self = real(fileURLToPath(metaUrl));
  let run = real(path.resolve(argv1));
  if (run !== self && !/\.m?js$/i.test(run)) run = real(path.resolve(argv1 + '.mjs'));   // `node script` without the extension
  return process.platform === 'win32' ? run.toLowerCase() === self.toLowerCase() : run === self;
}
