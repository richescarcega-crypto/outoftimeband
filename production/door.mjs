// FIRST-DOOR: puts production/door.js at the top of a built page, ahead of every script and style, so a new phone sees the
// sign-in screen before the rest has downloaded. The page's own meta, title and icon tags go in front of it, so they stay
// in the head (a phone reads the Home Screen name and icon only from there). Used by both builds, before trimBuild.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { trimText } from './trim.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TAGS = /[ \t]*(?:<meta\b[^>]*>|<title>[^<]*<\/title>|<link\b[^>]*\brel="(?:icon|apple-touch-icon|manifest)"[^>]*>)[ \t]*\r?\n?/g;

export function addDoor(html) {
  const at = html.indexOf('<head>'), end = html.indexOf('</head>');
  if (at < 0 || end < at) throw new Error('door: the page has no head');
  const start = at + '<head>'.length, moved = [];
  // Only between tags: what sits inside a script, a style or a comment is left alone.
  const head = html.slice(start, end).split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->)/)
    .map((part, i) => (i % 2 ? part : part.replace(TAGS, (t) => { moved.push(t.trim()); return ''; }))).join('');
  if (!moved.some((t) => /name="viewport"/.test(t)) || !moved.some((t) => /rel="manifest"/.test(t))) throw new Error('door: the viewport or manifest tag was not found');
  const js = trimText('door.js', fs.readFileSync(path.join(HERE, 'door.js'), 'utf8').replace('__OOT_NAME__', createRequire(import.meta.url)('../js/oot-brand.js').name)).trim();
  if (js.includes('__OOT_NAME__')) throw new Error('door: the app\'s name is missing');
  if (/<\/script/i.test(js)) throw new Error('door: a closing script tag inside the script');
  return html.slice(0, start) + '\n' + moved.join('\n') + '\n<script>' + js + '</script>\n' + head + html.slice(end);
}
