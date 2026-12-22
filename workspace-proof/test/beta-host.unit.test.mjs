// BETA-NAME-HARDCODED (Dec 22): the beta screens name whoever runs the beta from one setting (OOT_BRAND.betaHost),
// never a name typed into the screen text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

test('BH1 the beta host is one setting; no beta screen types a person\'s name', () => {
  const brand = require('../../js/oot-brand.js');
  assert.equal(typeof brand.betaHost, 'string');
  assert.ok(brand.betaHost.length > 0);
  const src = fs.readFileSync(new URL('../../js/oot-app.js', import.meta.url), 'utf8').split('\n');
  const beta = src.filter((l) => /who runs the|beta administrator|private beta|band code to|can end a tester/.test(l) && !/^\s*(\/\/|\*|\/\*)/.test(l));
  assert.ok(beta.length >= 6, 'found the beta screen lines: ' + beta.length);
  const typed = beta.filter((l) => /['"][^'"]*\b[A-Z][a-z]+(’s|'s)? (who runs|beta administrator|private beta)/.test(l.replace(/OOT_BRAND\.betaHost/g, '')) || /band code to [A-Z][a-z]+/.test(l) || /ask [A-Z][a-z]+\./.test(l));
  assert.deepEqual(typed, [], 'a name typed into beta text');
});
