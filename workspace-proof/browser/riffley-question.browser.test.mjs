// RIFFLEY-QUESTION-SEEN (Dec 31, the bandleader on a phone: Prepare gig offer "grinds away but comes back"; "it was asking
// for clarification below… needs to be more prominent, maybe another color"): a question Riffley has is the first thing
// on the page, in gold, with the hello and Prepare out of the way, with and without the phone's keyboard closing.
//
// Shortcuts a customer can't take (named, per CLAUDE.md): local emulators and a fictional band; the staging flag, the
// worker's address and the card switch are injected; the worker answers in stub mode; words are typed in one go; the
// keyboard is a shorter window that grows when it closes.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { startAssistSender } from './assist-sender.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, isSuccess, pageErrors } from './app-page.mjs';
import { journeys, homeMenuItem, homeMenuLabels, closeEditorDiscarding } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const H = require('../../js/oot-help.js');   // the lesson's length as Help lists it (it changes with each re-film)
const SHOTS = process.env.OOT_ASSIST_SHOTS || '';
const PHONE = { viewport: { width: 412, height: 915 } };
let testEnv, server, browser, worker;
const J = journeys(() => server);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const iso = (x) => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/** Second Friday of next month (always ahead), with its Saturday and the next Tuesday/Wednesday, as words and days. */
function dates() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  d.setDate(d.getDate() + 7);
  const add = (n) => { const x = new Date(d); x.setDate(d.getDate() + n); return x; };
  const say = (x) => MON[x.getMonth()] + ' ' + x.getDate();
  return { months: 1, day: d.getDate(), fri: iso(d), sat: iso(add(1)), tue: iso(add(4)), wed: iso(add(5)), sun: iso(add(2)),
    sayFri: say(d), saySat: say(add(1)), sayTue: say(add(4)), sayWed: say(add(5)), satDay: add(1).getDate(), satMonths: add(1).getMonth() === d.getMonth() ? 1 : 2 };
}
async function bandId(name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', name).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}
const WATCHED = ['events', 'gigdetails', 'gigPrivate', 'gigTerms', 'gigPay', 'proposals', 'suggestions', 'announcements', 'flyers', 'library', 'gigChanges', 'gigNotices', 'venues', 'messages', 'pay', 'payShares', 'setlists', 'setlistPubs', 'availability', 'busy'];
async function bandData(b) { const out = {}; for (const c of WATCHED) out[c] = await listDocs(testEnv, 'bands/' + b + '/' + c); return JSON.stringify(out); }
const evs = async (b) => Object.entries(await listDocs(testEnv, 'bands/' + b + '/events')).map(([id, d]) => Object.assign({ id }, d));
/** The staging build's flag and the worker's address (named shortcut). */
const staging = (url) => `window.OOT_STAGING = true; window.OOT_ASSIST_URL = ${JSON.stringify(url)};`;
async function phone(label, url) { return J.phone(label, [], staging(url === undefined ? worker.url : url), PHONE); }

/** The filled marks now on the page: key → value. */
const marks = (page) => page.evaluate(() => {
  const o = {};
  document.querySelectorAll('.oot-af').forEach((el) => {
    const pressed = el.querySelector && el.querySelector('button[aria-pressed="true"]');
    o[el.getAttribute('data-af')] = el.matches('input,textarea,select') ? el.value : (pressed ? pressed.getAttribute('data-v') : '');
  });
  return o;
});
async function waitNote(page) { await page.waitForFunction(() => { const n = document.querySelector('.oot-af-note'); return n && n.offsetParent !== null; }, null, { timeout: 15000 }); }
/** Home ⋮ → Assistant (as a person would). */
async function openAssistant(page) {
  await idle(page);
  await J.closeOverlays(page);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Ask Riffley')).click();
  // ASSIST-SEARCH-BAR: it opens on the bar and the mic (or on the words, when opened for a form).
  await page.waitForSelector('#oot-assist .as-step-find:not([hidden]) .as-find, #oot-assist .as-step-say:not([hidden]) .as-text');
}
/** The full list ("Show everything I can do ›" under the bar; from the words: Change, then the list). */
async function toList(page) {
  if (await page.isVisible('#oot-assist .as-task-chip')) await page.click('#oot-assist .as-task-chip');
  // A best match from an unsent draft stands where the link was: clear the bar first, as a person would.
  if (await page.isVisible('#oot-assist .as-find') && !(await page.isVisible('#oot-assist .as-all'))) { await page.fill('#oot-assist .as-find', ''); await page.waitForSelector('#oot-assist .as-all', { state: 'visible' }); }
  if (await page.isVisible('#oot-assist .as-all')) await page.click('#oot-assist .as-all');
  await page.waitForSelector('#oot-assist .as-step-pick:not([hidden]) .as-task');
}
/** Step 2 with no task picked (the list's "Or just tell me"), unless the words already show. */
async function toWords(page) { if (!(await page.isVisible('#oot-assist .as-text'))) { await toList(page); await page.click('#oot-assist .as-free'); } await page.waitForSelector('#oot-assist .as-text'); }
/** Pick a task from the full list. */
async function pick(page, label) {
  await toList(page);
  await page.locator('#oot-assist .as-task', { hasText: label }).click();
  await page.waitForSelector('#oot-assist .as-text');
}
/** The app has finished starting (the opening screen has faded and gone), as a person waits for it. */
async function idle(page) { await page.waitForFunction(() => !document.getElementById('oot-splash'), null, { timeout: 15000 }); }
/** "Fill the form" is wholly in view at the sheet's bottom and nothing lies over it (pinned footer; the sheet's own
 *  bottom fade is off in this sheet). */
async function goClear(page) {
  await page.waitForFunction(() => {
    const sh = document.querySelector('#oot-assist .oot-action-sheet'), b = document.querySelector('#oot-assist .as-go');
    if (!sh || !b) return false;
    const r = sh.getBoundingClientRect(), q = b.getBoundingClientRect(), fade = getComputedStyle(sh, '::after').display;
    const x = q.left + q.width / 2, y = q.top + q.height / 2, top = document.elementFromPoint(x, y);
    return (fade === 'none' || !sh.classList.contains('oot-more-below')) && q.top >= r.top && q.bottom <= r.bottom && !!top && b.contains(top);
  }, null, { timeout: 5000 });
}
const chips = (page) => page.$$eval('#oot-assist .as-tasks .as-task', (b) => b.map((x) => x.firstElementChild.textContent.trim()));
/** Pick the task (or "Or just tell me"), type (the keyboard's mic types the same way) and tap Prepare <form> / Ask. */
async function tell(page, words, chip) {
  if (chip) await pick(page, chip); else await toWords(page);
  await page.fill('#oot-assist .as-text', words);
  await goClear(page);
  await page.click('#oot-assist .as-go');
  if (chip) return;
  // With no form picked, the bar offers the one it could be; its Open button is the person's say-so.
  // (Riffley opens on the form left chosen last time: then the answer is that form's card or question, with nothing to pick.)
  await page.waitForSelector('#oot-assist .as-results .as-open:visible, #oot-assist .as-suggest-gig:visible, #oot-assist .as-ask:not([hidden]):visible', { timeout: 15000 });
  if (await page.isVisible('#oot-assist .as-results .as-open')) await page.click('#oot-assist .as-results .as-open');
}
const asked = (page) => page.waitForSelector('#oot-assist .as-ask:not([hidden]) .as-q', { timeout: 15000 }).then(() => page.innerText('#oot-assist .as-q'));
const said = async (page, re) => { await page.waitForFunction((s) => new RegExp(s).test((document.querySelector('#oot-assist .as-msg') || {}).innerText || ''), re.source, { timeout: 15000 }); return flat(await page.innerText('#oot-assist .as-msg')); };
async function shoot(page, name, sel) {
  if (!SHOTS) return;
  await idle(page);
  if (sel) await page.evaluate((s) => { const n = document.querySelector(s); if (n) n.scrollIntoView({ block: 'start' }); }, sel);
  for (const theme of ['dark', 'light']) {
    await page.evaluate((t) => { document.body.classList.toggle('light', t === 'light'); const x = document.getElementById('app-toast'); if (x) x.style.display = 'none'; }, theme);   // pictures only
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + theme + '.png') });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
}
/** No request the phone sent the worker held a phone number, an email or a payment handle. */
function noPersonalData(extra = []) {
  for (const r of worker.got) {
    assert.doesNotMatch(r.raw, /\d{3}[-. )]+\d{3}[-. ]\d{4}/, 'no phone number: ' + r.raw);
    assert.doesNotMatch(r.raw, /[\w.+-]+@[\w-]+\.[\w.]+/, 'no email: ' + r.raw);
    for (const x of extra) assert.ok(!r.raw.includes(x), x + ' never left the phone: ' + r.raw);
  }
}

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  worker = await startAssistSender({ origin: server.origin });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (worker) await worker.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

test('RQ1 a question from Riffley is seen at once: first, gold, no hello and no Prepare; an answer goes on to the card; new words bring Prepare back; the keyboard finishing the same words does not', { timeout: 200000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('RQ1', [], staging(worker.url) + ' window.OOT_ASSIST_CONFIRM = true;', { viewport: { width: 412, height: 780 }, isMobile: true, hasTouch: true });
  await J.startBand(rich, 'Rich Rivers', 'rich@ff.example.test', 'Fictional Fridays');
  // "next" and a weekday two days off could be this week or the one after, so it's asked; on that very day it isn't.
  const soon = new Date(); soon.setDate(soon.getDate() + 2); const dayName = (w) => soon.toLocaleDateString('en-US', { weekday: w });
  const p = rich.page, next = 'next ' + dayName('long'), words = `Maple Hall Social Club wants us ${next}. Load in at 6, we play 9 to midnight, $900 flat`;
  const look = () => p.evaluate(() => {
    const o = document.getElementById('oot-assist'), a = o.querySelector('.as-ask'), r = a.getBoundingClientRect(), s = o.querySelector('.oot-action-sheet').getBoundingClientRect();
    const seen = (q) => { const x = o.querySelector(q); return !!x && x.getClientRects().length > 0; };
    return { ask: !a.hidden && a.classList.contains('as-question'), bg: getComputedStyle(a).backgroundColor, whole: r.top >= s.top && r.bottom <= s.bottom && r.bottom <= innerHeight, aboveWords: r.bottom <= o.querySelector('.as-text').getBoundingClientRect().top, hello: seen('.as-hello'), go: seen('.as-go'), opts: [...a.querySelectorAll('.as-opt')].map((b) => Math.round(b.getBoundingClientRect().height)) };
  });
  for (const theme of ['dark', 'light']) for (const kb of [false, true]) {
    await p.evaluate((t) => { localStorage.removeItem('oot_riffley_hello'); document.body.classList.toggle('light', t === 'light'); }, theme);
    await openAssistant(p); await pick(p, 'Gig offer');
    assert.equal((await look()).hello, true, 'the hello shows before anything is said');
    await p.fill('#oot-assist .as-text', words); await p.click('#oot-assist .as-text');
    if (kb) await p.setViewportSize({ width: 412, height: 470 });
    await goClear(p); await p.tap('#oot-assist .as-go');
    assert.match(await asked(p), new RegExp(`${dayName('short')} .* or ${dayName('short')} .*\\?`));
    if (kb) { await p.waitForTimeout(250); await p.setViewportSize({ width: 412, height: 780 }); }
    await p.waitForTimeout(500);
    const q = await look(), at = theme + (kb ? ', keyboard' : '');
    assert.deepEqual({ ask: q.ask, bg: q.bg, whole: q.whole, aboveWords: q.aboveWords, hello: q.hello, go: q.go }, { ask: true, bg: 'rgb(245, 197, 24)', whole: true, aboveWords: true, hello: false, go: false }, at + ': ' + JSON.stringify(q));
    assert.ok(q.opts.length === 2 && q.opts.every((h) => h >= 44), at + ': answers a finger can hit: ' + q.opts);
    await p.evaluate(() => document.querySelector('#oot-assist .as-text').dispatchEvent(new Event('input', { bubbles: true })));   // the keyboard finishing the same words
    assert.equal((await look()).ask, true, at + ': the question stays');
    if (kb) {
      await p.fill('#oot-assist .as-text', words.replace(next, 'Jan 16'));
      const e = await look(); assert.equal(e.ask, false); assert.equal(e.go, true, at + ': new words bring Prepare back'); assert.equal(e.hello, false);
    } else {
      await p.tap('#oot-assist .as-opt');
      await p.waitForSelector('#oot-assist .as-open-form');
      assert.equal((await look()).ask, false, at + ': the card is not a question');
    }
    // Change (the form) puts the page back whole.
    await p.click('#oot-assist .as-task-chip'); await toList(p); await p.locator('#oot-assist .as-task', { hasText: 'Gig offer' }).click(); await p.waitForSelector('#oot-assist .as-go:visible');
    await p.click('#oot-assist .as-close'); await p.waitForTimeout(200);
  }
  await p.evaluate(() => document.body.classList.remove('light'));
});
