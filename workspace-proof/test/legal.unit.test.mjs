// TERMS-AT-SIGNUP (Dec 24): the in-app Terms and Privacy policy (js/oot-legal.js) say what the drafts say, word for word,
// with only the blanks filled from one config; the app's name is never typed into them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
globalThis.OOT_BRAND = require('../../js/oot-brand.js');
const L = require('../../js/oot-legal.js');
const AUDIT = path.join(ROOT, 'docs/audit/2026-11-29-app-audit');
const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const NO_MAIL = Object.assign({}, L.CONFIG, { privacyEmail: '' });
const CONTACT_TEXT = 'Send feedback in the app (Home ⋮ → Send feedback)';

/** The draft's reader-facing sentences, markdown stripped; the contact blank becomes what the app shows for it. */
function draftSentences(md) {
  const out = [];
  for (let line of md.split('\n')) {
    line = line.trim();
    if (!line || /^(---|#|\*\*Last updated|\|---)/.test(line)) continue;
    line = line.replace(/\*\*\[privacy contact address[^\]]*\]\*\*/g, CONTACT_TEXT);
    if (line.startsWith('|')) {
      const cells = line.split('|').slice(1, -1).map((c) => c.trim());
      if (cells[0] === 'What') continue;   // the table's header row ("What | Why | Who can see it") is the row labels in the app
      out.push(...cells);
      continue;
    }
    line = line.replace(/^- /, '').replace(/^\*\*(\d+\. [^*]+?)\.\*\* /, (m, h) => { out.push(h); return ''; }).replace(/\*\*/g, '');
    out.push(line);
  }
  return out.map(flat).filter(Boolean);
}
function section(md, start, end) {
  const a = md.indexOf(start); assert.ok(a >= 0, 'draft has ' + start);
  const b = end ? md.indexOf(end, a + start.length) : -1;
  return md.slice(a + start.length, b < 0 ? undefined : b);
}

test('LEGAL1 the Privacy policy page says every sentence of PRIVACY-POLICY-DRAFT.md', () => {
  const md = fs.readFileSync(path.join(AUDIT, 'PRIVACY-POLICY-DRAFT.md'), 'utf8');
  // The draft now names the real contact address (Dec 24). The band assistant's row and paragraph show in builds with
  // the Assistant (LEGAL5), so the whole draft is read against such a build.
  const shown = flat(L.plainText('privacy', Object.assign({}, L.CONFIG, { assist: true })));
  const want = draftSentences(section(md, '## ' + OOT_BRAND.name + ' privacy policy'));
  assert.ok(want.length > 30, 'read the draft: ' + want.length);
  const missing = want.filter((s) => !shown.includes(s));
  assert.deepEqual(missing, [], 'draft sentences missing from the app page');
  // Every section heading, in order.
  const heads = [...md.matchAll(/^### (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(L.DOCS.privacy.sections.map((s) => s.h), heads);
});

test('LEGAL5 the band assistant\'s privacy wording (approved Dec 26) shows only in builds that include the Assistant', () => {
  const md = fs.readFileSync(path.join(AUDIT, 'PRIVACY-POLICY-DRAFT.md'), 'utf8');
  const policy = section(md, '## ' + OOT_BRAND.name + ' privacy policy');
  const para = policy.split('\n').find((l) => l.startsWith('If you use Riffley'));
  const row = draftSentences(policy.split('\n').filter((l) => l.startsWith('| A daily count of how often you ask Riffley')).join('\n'));
  assert.ok(para && row.length === 3, 'the draft has the Assistant paragraph and row');
  const text = (cfg) => flat(L.plainText('privacy', cfg));
  const keys = ['OOT_STAGING', 'OOT_ASSIST_LIVE', 'OOT_ASSIST_URL'];
  const saved = keys.map((k) => globalThis[k]);
  try {
    keys.forEach((k) => { delete globalThis[k]; });
    const off = text(L.CONFIG);
    assert.equal(L.assistOn(L.CONFIG), false, 'a live build without production/assist.json has no Assistant');
    assert.ok(!off.includes(flat(para)) && !/Assistant|Riffley/.test(off), 'no Riffley wording without the Assistant');
    for (const c of row) assert.ok(!off.includes(c), c);
    // Section 4 still reads in order without it.
    assert.ok(off.includes('which keeps only what it needs to deliver them. Links you open (YouTube'), 'section 4 joins up');
    globalThis.OOT_ASSIST_LIVE = true; globalThis.OOT_ASSIST_URL = 'https://oot-assist-live.example-test.workers.dev';
    const live = text(L.CONFIG);
    assert.ok(live.includes(flat(para)), 'a live build with the Assistant says what it sends');
    for (const c of row) assert.ok(live.includes(c), c);
    assert.ok(live.indexOf('deliver them.') < live.indexOf('If you use Riffley') && live.indexOf('If you use Riffley') < live.indexOf('Links you open'), 'after the Cloudflare alerts sentence');
    globalThis.OOT_ASSIST_URL = 'https://oot-staging-assist.example-test.workers.dev';
    assert.equal(L.assistOn(L.CONFIG), false, 'the live switch with another worker is not the Assistant (oot-assist-ui refuses it too)');
    delete globalThis.OOT_ASSIST_LIVE; delete globalThis.OOT_ASSIST_URL; globalThis.OOT_STAGING = true;
    assert.ok(text(L.CONFIG).includes(flat(para)), 'staging builds have the Assistant, so they say it');
  } finally {
    keys.forEach((k, i) => { if (saved[i] === undefined) delete globalThis[k]; else globalThis[k] = saved[i]; });
  }
});

test('LEGAL2 the Terms page says every point of BETA-TERMS.md "The full terms"', () => {
  const md = fs.readFileSync(path.join(AUDIT, 'BETA-TERMS.md'), 'utf8');
  const shown = flat(L.plainText('terms', NO_MAIL));
  const want = draftSentences(section(md, '## The full terms', '\n---'));
  assert.ok(want.length >= 24, 'read the draft: ' + want.length);
  const missing = want.filter((s) => !shown.includes(s));
  assert.deepEqual(missing, [], 'draft sentences missing from the app page');
  assert.equal(L.DOCS.terms.sections.length, 12);
});

test('LEGAL3 the privacy contact is one config value; until it is set the pages say Send feedback in the app', () => {
  const none = L.plainText('privacy', NO_MAIL);
  assert.match(none, /Questions about your information: Send feedback in the app \(Home ⋮ → Send feedback\)\./);
  assert.equal(L.contactSet(NO_MAIL), false);
  const set = Object.assign({}, L.CONFIG, { privacyEmail: 'privacy@example.test' });
  assert.equal(L.contactSet(set), true);
  const html = L.bodyHtml('privacy', set);
  assert.match(html, /Questions about your information: <a class="lg-mail" href="mailto:privacy@example\.test">privacy@example\.test<\/a>\./);
  assert.ok(!html.includes('Send feedback in the app'), 'the address replaces the fallback');
  // A broken value never becomes a link (or markup).
  assert.ok(!L.bodyHtml('privacy', Object.assign({}, L.CONFIG, { privacyEmail: '"><script>x</script>' })).includes('<script>'));
});

test('LEGAL4 "Last updated" and the agreed version read from config; a new version asks again', () => {
  assert.match(L.CONFIG.version, /^\d{4}-\d{2}-\d{2}/);
  assert.equal(L.longDate('2026-12-24'), 'December 24, 2026');
  for (const k of ['terms', 'privacy']) assert.match(L.plainText(k, Object.assign({}, L.CONFIG, { lastUpdated: '2027-01-05' })), /^Last updated: January 5, 2027/);
  assert.equal(L.current({ termsV: L.CONFIG.version }), true);
  assert.equal(L.current({ termsV: '2026-01-01' }), false, 'an older agreement no longer counts');
  assert.equal(L.current(null), false);
  assert.equal(L.current({ termsV: L.CONFIG.version }, Object.assign({}, L.CONFIG, { version: '2027-02-01' })), false, 'bumping the version asks everyone again');
});

test('LEGAL5 the app name and the beta host are never typed into the pages\' source', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js/oot-legal.js'), 'utf8');
  assert.ok(!src.includes(OOT_BRAND.name), 'the app name is OOT_BRAND.name');
  const code = src.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l));
  const typedHost = code.filter((l) => new RegExp("'[^']*\\b" + OOT_BRAND.betaHost + "\\b(?! Escarcega)").test(l) && !/operator:/.test(l));
  assert.deepEqual(typedHost, [], 'who runs the beta is OOT_BRAND.betaHost');
  // The checkbox wording, as asked.
  assert.match(L.agreeHtml().replace(/<[^>]+>/g, ''), /^I’m 18 or older and agree to the Terms and Privacy policy$/);
});

test('LEGAL5 an agreement still on its way counts for now but is noted on the phone only once the server has it', async () => {
  const kept = {}, was = globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: { getItem: (k) => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = String(v); } } });
  try {
    const db = (data, pending) => ({ doc: () => ({ get: async () => ({ exists: !!data, data: () => data, metadata: { hasPendingWrites: pending } }) }) });
    const rec = { termsV: L.CONFIG.version };
    assert.equal(await L.agreed(db(rec, true), 'u1'), true); assert.deepEqual(kept, {});
    assert.equal(await L.agreed(db(null, false), 'u1'), false, 'it never got there: asked again');
    assert.equal(await L.agreed(db(rec, false), 'u1'), true); assert.equal(Object.keys(kept).length, 1);
  } finally { if (was === undefined) delete globalThis.localStorage; else globalThis.localStorage = was; }
});
