// FIRST-DOOR: the built page starts with the sign-in screen (production/door.js), and it says what the real one says.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { addDoor } from '../../production/door.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const INDEX = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const out = addDoor(INDEX), head = out.slice(out.indexOf('<head>'), out.indexOf('</head>'));
const tags = (h) => h.replace(/<!--[\s\S]*?-->/g, '').match(/<meta\b[^>]*>|<title>[^<]*<\/title>|<link\b[^>]*rel="(?:icon|apple-touch-icon|manifest)"[^>]*>/g);

test('DOOR-U1 the page\'s own tags come first, then the screen, then every other script and style, all kept once and in order', () => {
  const first = head.indexOf('<script>'), was = INDEX.slice(INDEX.indexOf('<head>'), INDEX.indexOf('</head>'));
  assert.deepEqual(tags(head), tags(was));
  assert.ok(head.lastIndexOf('rel="manifest"') < first && head.lastIndexOf('name="viewport"') < first);
  assert.ok(head.indexOf('rel="stylesheet"') > first && head.indexOf('src="') > first);
  const srcs = (h) => [...h.replace(/<script>[\s\S]*?<\/script>/, '').matchAll(/<(?:script[^>]*\ssrc|link[^>]*rel="stylesheet"[^>]*\shref|link href)="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(srcs(head), srcs(was.replace(/^/, '<script></script>')));
  new vm.Script(/<script>([\s\S]*?)<\/script>/.exec(head)[1]);
});

test('DOOR-U2 its words are the real sign-in screen\'s words', () => {
  const app = fs.readFileSync(path.join(ROOT, 'js', 'oot-app.js'), 'utf8'), door = fs.readFileSync(path.join(ROOT, 'production', 'door.js'), 'utf8');
  for (const t of ['Schedules, setlists and chat for your band', 'Plan gigs and rehearsals, share setlists, and see who can make it — on every bandmate\\\'s phone.', 'Create an account', 'I already have an account',
    'Joining a band someone else set up?', 'Open the invitation link your bandleader sent you. ', 'It brings you straight to their band after you sign in.']) {
    assert.ok(app.includes(t), 'the app says: ' + t); assert.ok(door.includes(t), 'the first screen says: ' + t);
  }
  // Opened from the icon: Sign in (js/oot-app.js _ootOnbAuth and js/oot-devices.js inviteTip).
  const all = app + fs.readFileSync(path.join(ROOT, 'js', 'oot-devices.js'), 'utf8');
  for (const t of [' on another device? Sign in the same way here.', 'Continue with Google', 'or use email', 'New here? Create an account', 'Forgot your password?', 'It opens in your browser. Join the band there, then come back and sign in here the same way.']) {
    assert.ok(all.includes(t), 'the app says: ' + t); assert.ok(door.includes(t), 'the first screen says: ' + t);
  }
});

test('DOOR-U3 a page without its viewport or manifest tag stops the build', () => {
  assert.throws(() => addDoor('<html><head><title>x</title></head><body></body></html>'), /viewport or manifest/);
});
