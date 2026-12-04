// Renders harbor-street.html's two canvases: the logo (PNG, transparent outside the badge) and the stage (JPG).
// Usage: node tools/tutorials/art/render.mjs <out dir>
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../workspace-proof/package.json'));
const { chromium } = require('playwright');
const out = process.argv[2]; if (!out) throw new Error('Give an output folder');
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch(); const p = await b.newPage();
await p.goto('file://' + path.join(path.dirname(fileURLToPath(import.meta.url)), 'harbor-street.html'));
for (const [id, file, type] of [['logo', 'harbor-street-logo.png', 'image/png'], ['stage', 'harbor-street-stage.jpg', 'image/jpeg']]) {
  const data = await p.evaluate(([i, t]) => document.getElementById(i).toDataURL(t, 0.9), [id, type]);
  fs.writeFileSync(path.join(out, file), Buffer.from(data.split(',')[1], 'base64'));
  console.log('wrote', path.join(out, file));
}
await b.close();
