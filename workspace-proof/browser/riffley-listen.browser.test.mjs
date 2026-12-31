// RIFFLEY-LISTEN browser stories (request 561, Dec 31; local emulators, a fictional band): the mic listens through pauses until the
// person taps Done, whatever ends it keeps every word and moves nowhere by itself, and more can be said before and after
// the form is filled without undoing what they corrected.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the phone's speech service is a stand-in (window.SpeechRecognition replaced), driven by page.evaluate: it pauses, ends
//     early, repeats its partial results and errors on command. No real speech, mic, beep, call or lock is tested;
//   - "another app" is document.hidden overridden and a visibilitychange event;
//   - the emulator test build, the staging flag, the local worker in stub mode and OOT_ASSIST_CONFIRM injected (as riffley-forms);
//   - the worker's answer is held back a few seconds, or refused (route), to talk while it works and to go without the AI;
//   - the phone's Back is Playwright's goBack (as closeback); 3,980 characters are filled in, not said;
//   - the light theme for pictures is a class switch (OOT_RIFFLEY_SHOTS=dir).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { startAssistSender } from './assist-sender.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, homeMenuItem } from './journeys.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const SHOTS = process.env.OOT_RIFFLEY_SHOTS || '', FONTS = process.env.OOT_FONTS_CSS ? readFileSync(process.env.OOT_FONTS_CSS, 'utf8') : '';
let testEnv, server, browser, worker;
const J = journeys(() => server);
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const SPEECH = `(() => { const made = []; window.__sp = made; window.SpeechRecognition = window.webkitSpeechRecognition = class {
  constructor() { made.push(this); } start() { if (window.__refuse) { setTimeout(() => { this.onerror({ error: 'not-allowed' }); this.onend(); }, 30); return; } setTimeout(() => this.onstart && this.onstart(), 30); }
  stop() { setTimeout(() => { if (window.__last) { this.hear([window.__last]); window.__last = ''; } this.onend(); }, 60); } abort() { this.gone = true; }
  hear(parts) { this.onresult({ results: parts.map((t) => { const a = [{ transcript: t, confidence: 0 }]; a.isFinal = true; return a; }) }); }
  end(e) { if (e) this.onerror({ error: e }); this.onend(); } }; })();`;
const hear = (p, ...parts) => p.evaluate((x) => window.__sp.at(-1).hear(x), parts);
const ends = async (p, e) => { const n = await p.evaluate((x) => { const k = window.__sp.length; window.__sp.at(-1).end(x); return k; }, e); await p.waitForFunction((k) => window.__sp.length > k, n); await p.waitForTimeout(80); };
const phone = async (label) => {
  const ph = await J.phone(label, [], `window.OOT_STAGING = true; window.OOT_ASSIST_URL = ${JSON.stringify(worker.url)}; window.OOT_ASSIST_CONFIRM = true;` + SPEECH, { viewport: { width: 390, height: 844 }, hasTouch: true });
  if (FONTS) { await ph.page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: FONTS })); await ph.page.reload(); }
  ph.sent = []; ph.page.on('request', (r) => { if (r.url().startsWith(worker.url) && r.method() === 'POST') ph.sent.push(r.postData()); });
  return ph;
};
async function shoot(p, name) {
  if (!SHOTS) return;
  for (const theme of ['dark', 'light']) { await p.evaluate((t) => document.body.classList.toggle('light', t === 'light'), theme); await p.waitForTimeout(350); await p.screenshot({ path: path.join(SHOTS, `${name}-${theme}.png`) }); }
  await p.evaluate(() => document.body.classList.remove('light'));
}
async function ask(p) {
  await J.closeOverlays(p); await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#home-menu-btn');
  await (await homeMenuItem(p, 'Ask Riffley')).click(); await p.waitForSelector('#oot-assist .as-find');
}
const says = (p, sel, re) => p.waitForFunction(([s, r]) => new RegExp(r).test((document.querySelector(s) || {}).textContent || ''), [sel, re.source], { timeout: 5000 });

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv(); server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  worker = await startAssistSender({ origin: server.origin }); browser = await chromium.launch(); configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (worker) await worker.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

test('LI1 a gig offer said with pauses from Home: nothing moves until Done, nothing doubles, more is added before and after the form is filled, and what was corrected stays', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const ph = await phone('LI1'), p = ph.page; await J.startBand(ph, 'Avery Lane', 'avery@listen.example.test', 'Copper Kettle Club');
  await ask(p);
  const HINT = '#oot-assist .as-mic-hint', bar = p.locator('#oot-assist .as-find'), b = p.locator('#oot-assist .as-step-find .as-talk-b');
  await p.click('#oot-assist .as-mic'); await says(p, HINT, /^Listening/);
  await hear(p, 'else', 'else lodge', 'Elks Lodge offered us', 'Elks Lodge offered us a gig'); assert.equal(await bar.inputValue(), 'Elks Lodge offered us a gig', 'repeated partial results count once');
  await ends(p); await ends(p, 'no-speech');   // two pauses
  assert.match(flat(await p.innerText(HINT)), /^Listening/, 'it is still listening'); assert.equal(await p.locator('#oot-assist .as-rcard').count(), 0, 'and nothing has moved on');
  await hear(p, 'February twelve at eight'); await hear(p, 'February twelve at eight', 'February 12 at 8 pm'); await shoot(p, 'listening');
  await p.locator('#oot-assist').click({ position: { x: 4, y: 4 } }); assert.ok(await p.isVisible('#oot-assist'), 'a stray touch outside doesn\'t close it');
  await p.evaluate(() => { window.__last = 'February 12 at 8 pm 600 dollars'; }); assert.equal(flat(await b.innerText()), 'Done'); await b.click();
  await p.waitForSelector('#oot-assist .as-rcard');
  assert.equal(await bar.inputValue(), 'Elks Lodge offered us a gig February 12 at 8 pm 600 dollars', 'the last words are waited for');
  assert.ok(await p.isVisible('#oot-assist .as-step-find')); assert.deepEqual(ph.sent, [], 'nothing is sent by stopping');
  assert.equal(flat(await b.innerText()), 'Add more'); await shoot(p, 'stopped');
  // Closing keeps the words.
  await p.click('#oot-assist .as-close'); await ask(p); assert.match(await bar.inputValue(), /600 dollars$/);
  await b.click(); await says(p, HINT, /^Listening/); await hear(p, 'load-in at 6 pm'); await b.click(); await p.waitForFunction(() => /load-in at 6 pm$/.test(document.querySelector('#oot-assist .as-find').value) && !document.querySelector('#oot-assist .as-listening'));
  await p.locator('#oot-assist .as-results [data-a="gigOffer"]:is(button)').first().click();
  await p.waitForSelector('#oot-assist .as-open-form'); await p.click('#oot-assist .as-open-form');
  await p.waitForSelector('#reh-sheet .gof-form .oot-af-note'); assert.equal(await p.inputValue('.gof-f-venue'), 'Elks Lodge'); assert.equal(await p.inputValue('.gof-f-settime'), '20:00');
  // Corrected by hand, then more is said about the same offer.
  await p.fill('.gof-f-venue', 'Elks Lodge No. 9'); await p.fill('.gof-f-city', 'Bayport'); await shoot(p, 'form');
  await p.click('.oot-af-more'); await p.waitForSelector('#oot-assist .as-step-say:not([hidden])');
  assert.match(await p.inputValue('#as-text'), /load-in at 6 pm$/, 'the words are there to add to');
  const t = p.locator('#oot-assist .as-step-say .as-talk-b'); assert.equal(flat(await t.innerText()), 'Add more'); await shoot(p, 'words-again');
  await t.click(); await says(p, '.as-talk-say', /^Listening/); await hear(p, 'sound check at 7 pm'); await p.click('#oot-assist .as-go');   // straight on: the last words are waited for
  await p.waitForSelector('#oot-assist .as-open-form'); const card = flat(await p.innerText('#oot-assist .as-confirm'));
  assert.match(card, /add or change/); assert.match(card, /7:00 PM/); assert.doesNotMatch(card, /Elks|600|6:00/, 'only what is new'); await shoot(p, 'card-again');
  await p.click('#oot-assist .as-open-form'); await p.waitForFunction(() => document.querySelector('.gof-f-sc').value === '19:00');
  assert.equal(await p.inputValue('.gof-f-venue'), 'Elks Lodge No. 9'); assert.equal(await p.inputValue('.gof-f-city'), 'Bayport'); assert.equal(await p.inputValue('.gof-f-settime'), '20:00');
  // Closed without sending: the words wait on Riffley's page. Sent: they're gone.
  await p.click('#reh-sheet button[aria-label="Close"]'); if (await p.locator('#app-confirm').isVisible().catch(() => false)) await p.click('#app-confirm-ok');
  await p.waitForSelector('#reh-sheet', { state: 'detached' }); await ask(p); assert.match(await bar.inputValue(), /sound check at 7 pm$/);
  await p.locator('#oot-assist .as-results [data-a="gigOffer"]:is(button)').first().click(); await p.click('#oot-assist .as-open-form'); await p.waitForSelector('#reh-sheet .gof-form .oot-af-note');
  await p.click('#reh-sheet .gof-send'); await p.waitForSelector('#reh-sheet .gof-status'); await p.click('#reh-sheet button[aria-label="Close"]'); await p.waitForSelector('#reh-sheet', { state: 'detached' }); await ask(p); assert.equal(await bar.inputValue(), '');
  assert.deepEqual(pageErrors, []);
});

test('LI2 the page from a form\'s Auto-fill link listens too: a minute of quiet, another app, typing and a refusal each stop it with the words kept', { timeout: 400000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const ph = await phone('LI2'), p = ph.page; await J.startBand(ph, 'Avery Lane', 'avery@listen.example.test', 'Copper Kettle Club');
  await J.openTab(p, 'cal', '#sc-cal .dc'); await J.toMonth(p, 2); await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: /^12$/ }) }).first().click();
  await p.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn'); if (!(await p.locator('#evm.on').count())) await p.locator('#cal-drawer .cal-drawer-add-btn').first().click();
  await p.locator('#evm button[data-type="blackout"]').click(); await p.locator('#gd-body > button.rl').click();
  const SAY = '#oot-assist .as-talk-say', b = p.locator('#oot-assist .as-step-say .as-talk-b'), ta = p.locator('#as-text');
  assert.equal(flat(await b.innerText()), 'Tap to talk');
  await p.waitForFunction(() => { const a = document.activeElement; return !!a && a.classList.contains('as-talk-b') && !!a.closest('#oot-assist'); }, null, { timeout: 3000 }); await shoot(p, 'form-page');
  await b.click(); await says(p, SAY, /^Listening/); await hear(p, 'busy from 6 pm'); await shoot(p, 'form-page-listening');
  await says(p, SAY, /^Listening/); await p.waitForFunction(() => /^Still listening/.test(document.querySelector('#oot-assist .as-talk-say').textContent), null, { timeout: 12000 });
  await p.waitForFunction(() => /^I stopped listening\. Your words are safe/.test(document.querySelector('#oot-assist .as-talk-say').textContent), null, { timeout: 65000 });
  assert.equal(await ta.inputValue(), 'busy from 6 pm'); assert.equal(flat(await b.innerText()), 'Keep talking'); assert.ok(!(await p.isVisible('#oot-assist .as-ask')), 'and nothing moved on'); await shoot(p, 'form-page-stopped');
  await b.click(); await says(p, SAY, /^Listening/); await hear(p, 'family');
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; });
  await says(p, SAY, /left this screen/); assert.equal(await ta.inputValue(), 'busy from 6 pm family');
  await b.click(); await says(p, SAY, /^Listening/); await hear(p, 'dinner'); await ta.focus(); await p.keyboard.press('End'); await p.keyboard.type('!'); await says(p, SAY, /off while you type/); assert.equal(await ta.inputValue(), 'busy from 6 pm family dinner!');
  await p.evaluate(() => { window.__refuse = true; }); await b.click(); await says(p, SAY, /turned off for this app.*keyboard/); assert.equal(await ta.inputValue(), 'busy from 6 pm family dinner!'); await shoot(p, 'form-page-refused');
  await p.click('#oot-assist .as-go'); await p.locator('#oot-assist .as-opt', { hasText: /from 6/i }).click(); await p.waitForSelector('#oot-assist .as-open-form'); await p.click('#oot-assist .as-open-form'); await p.waitForSelector('#gd-body .oot-af-note');
  assert.deepEqual(ph.sent, [], 'a blackout\'s words never leave the phone'); assert.deepEqual(pageErrors, []);
});

test('LI3 words added while Riffley works are never lost, Change keeps the last words and the button right, a change it can\'t read says so, Back keeps the words, and a full page says it\'s full', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const ph = await phone('LI3'), p = ph.page; await J.startBand(ph, 'Avery Lane', 'avery@listen.example.test', 'Copper Kettle Club');
  const HINT = '#oot-assist .as-mic-hint', SAY = '#oot-assist .as-talk-say', bar = p.locator('#oot-assist .as-find'), fb = p.locator('#oot-assist .as-step-find .as-talk-b'), b = p.locator('#oot-assist .as-step-say .as-talk-b'), ta = p.locator('#as-text');
  const offer = () => p.locator('#oot-assist .as-results [data-a="gigOffer"]:is(button)').first().click(), open = async () => { await p.waitForSelector('#oot-assist .as-open-form'); await p.click('#oot-assist .as-open-form'); await p.waitForSelector('#reh-sheet .gof-form .oot-af-note'); };
  // The phone's Back on a filled form: it closes unsent, and the words are on Riffley's page.
  await ask(p); await p.click('#oot-assist .as-mic'); await says(p, HINT, /^Listening/); await hear(p, 'Elks Lodge offered us a gig February 12 at 8 pm'); await fb.click(); await p.waitForSelector('#oot-assist .as-rcard');
  await offer(); await open(); await p.waitForTimeout(1800);
  await p.goBack({ waitUntil: 'commit', timeout: 3000 }).catch(() => {}); await p.waitForTimeout(600); if (await p.locator('#app-confirm').isVisible().catch(() => false)) await p.click('#app-confirm-ok');
  await p.waitForSelector('#reh-sheet', { state: 'detached' }); await ask(p); assert.match(await bar.inputValue(), /at 8 pm$/, 'Back keeps the words');
  // More said while the answer is on its way: that answer is dropped, and the next one has every word.
  worker.set({ delayMs: 3000 }); await offer(); await p.waitForSelector('#oot-assist .as-go[aria-busy="true"]'); assert.equal(flat(await b.innerText()), 'Add more');
  await b.click(); await says(p, SAY, /^Listening/); await hear(p, 'load-in at 6 pm'); await p.waitForTimeout(3600);
  assert.ok(!(await p.isVisible('#oot-assist .as-ask')), 'no card from the old words'); assert.match(flat(await p.innerText(SAY)), /^(Listening|Still listening)/, 'and it is still listening');
  await b.click(); await p.waitForFunction(() => !document.querySelector('#oot-assist .as-talk-b.as-live')); assert.match(await ta.inputValue(), /at 8 pm load-in at 6 pm$/);
  worker.set({ delayMs: 0 });
  // Change, while it listens: the last words come too, the mic is off and says so, and the button works on the way back.
  await b.click(); await says(p, SAY, /^Listening/); await p.evaluate(() => { window.__last = 'sound check at 7 pm'; }); await p.click('#oot-assist .as-task-chip');
  await p.waitForSelector('#oot-assist .as-step-say', { state: 'hidden' }); if (!(await p.isVisible('#oot-assist .as-step-find'))) await p.locator('#oot-assist .as-task[data-a="gigOffer"]').click(); else { assert.match(await bar.inputValue(), /sound check at 7 pm$/); await p.waitForSelector('#oot-assist .as-rcard'); await offer(); }
  await p.waitForFunction(() => /sound check at 7 pm$/.test(document.querySelector('#as-text').value)); assert.doesNotMatch(flat(await p.innerText(SAY)), /istening/); assert.equal(await b.isDisabled(), false); assert.equal(flat(await b.innerText()), 'Add more');
  // Riffley may still be reading on his own, or be done: whichever shows, the filled form is one tap away.
  await p.waitForFunction(() => { const q = (s) => document.querySelector('#oot-assist ' + s), on = (e) => e && e.offsetParent !== null; return on(q('.as-open-form')) || (on(q('.as-go')) && !q('.as-go').disabled && q('.as-go').getAttribute('aria-busy') !== 'true'); });
  if (!(await p.locator('#oot-assist .as-open-form').isVisible().catch(() => false))) await p.locator('#oot-assist .as-go').click({ timeout: 3000 }).catch(() => {});   // it finished in between: open() below still has to find the form
  await open(); assert.equal(await p.inputValue('.gof-f-loadin'), '18:00'); assert.equal(await p.inputValue('.gof-f-sc'), '19:00');
  // A change only the AI could read, without the AI: it says where to make it, and the form is as it was.
  await p.route(worker.url + '/**', (r) => r.abort()); await p.click('.oot-af-more'); await p.waitForSelector('#oot-assist .as-step-say:not([hidden])');
  await b.click(); await says(p, SAY, /^Listening/); await hear(p, 'actually make it 9 pm'); await p.click('#oot-assist .as-go');
  await says(p, '#oot-assist .as-msg', /couldn.t tell what to change\. Close this and change it in the form/); await shoot(p, 'cant-tell'); await p.unroute(worker.url + '/**');
  // As much as one message holds: it stops, says so, and cuts no word in half.
  await ta.fill('note '.repeat(796)); await b.click(); await says(p, SAY, /^Listening/); await hear(p, 'one two three four five six seven');
  await says(p, SAY, /That.s all I can take at once \(4,000 characters\)/); const v = await ta.inputValue(); assert.ok(v.length <= 4000 && /note one two three( four)?$/.test(v), v.slice(-40)); await shoot(p, 'full');
  await p.click('#oot-assist .as-close'); assert.equal(await p.inputValue('.gof-f-settime'), '20:00', 'the form is as it was'); assert.deepEqual(pageErrors, []);
});
