// RIFFLEY-TALK browser story (request 546; local emulators, a fictional band): a bandleader, a musician and a sub ask
// Riffley follow-up questions on their own phones ("When's our next gig?", "What's the setlist?", "who's busy that day?",
// "and the one after that?"), tap through to the real screens, ask something it can't read, and change bands.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; the band, joins, gigs, rehearsal, songs, setlist, busy day and the
//     sub's role are all made through the screens;
//   - the staging build's flags and the worker's address are injected (addInitScript: OOT_STAGING, OOT_RIFFLEY_TALK,
//     OOT_ASSIST_URL), standing in for staging/build-staging.mjs;
//   - the worker runs locally in stub mode (browser/assist-sender.mjs): its fixtures stand in for the AI's pick, and
//     "allowance used up" is its own STUB_FAIL switch;
//   - Firestore is read with rules off to check that nothing was written; never written;
//   - "no signal" is a Playwright route;
//   - pictures only (OOT_ASSIST_SHOTS=dir): the light theme is switched with body.classList, the width with setViewportSize.
//
// Run with: firebase emulators:exec --only firestore,auth --project demo-oot-workspace "node --test browser/assist-talk.browser.test.mjs"

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { startAssistSender } from './assist-sender.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys, homeMenuItem } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SHOTS = process.env.OOT_ASSIST_SHOTS || '';
const PHONE = { viewport: { width: 390, height: 844 } };
let testEnv, server, browser, worker;
const J = journeys(() => server);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const flags = () => `window.OOT_STAGING = true; window.OOT_RIFFLEY_TALK = true; window.OOT_ASSIST_URL = ${JSON.stringify(worker.url)};`;
const BAND = 'Harbor Lights Band';
// This machine may not reach the font server; OOT_FONTS_CSS names a file with the same fonts inside it (never in the repo).
const FONTS = process.env.OOT_FONTS_CSS ? readFileSync(process.env.OOT_FONTS_CSS, 'utf8') : '';
const phone = async (label) => { const ph = await J.phone(label, [], flags(), PHONE); if (FONTS) { await ph.page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: FONTS })); await ph.page.reload(); } return ph; };

/** Next month's 9th, 16th and 23rd: the first gig, the second gig, a day with nothing on it. */
function dates() {
  const at = (n) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(n); return { day: n, say: WD[d.getDay()] + ' ' + MON[d.getMonth()] + ' ' + n, words: MON[d.getMonth()] + ' ' + n }; };
  return { one: at(9), two: at(16), reh: at(5), sam: at(27) };
}
async function idle(page) { await page.waitForFunction(() => !document.getElementById('oot-splash'), null, { timeout: 15000 }); }
async function openRiffley(page) {
  await idle(page); await J.closeOverlays(page);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Ask Riffley')).click();
  await page.waitForSelector('#oot-assist .as-step-find:not([hidden]) .as-find');
}
/** Types in the bar and presses Enter; → the newest answer. */
async function say(page, words) {
  await page.fill('#oot-assist .as-find', words);
  await page.press('#oot-assist .as-find', 'Enter');
  await page.waitForFunction((w) => { const t = document.querySelectorAll('#oot-assist .as-turn'), x = t[t.length - 1]; return !!x && x.querySelector('.as-you').textContent === w && !x.querySelector('.as-wait'); }, words, { timeout: 15000 });   // the newest exchange (the screen keeps the last 12)
  return flat(await page.locator('#oot-assist .as-turn').last().locator('.as-rif').evaluate((e) => e.firstChild.textContent));
}
const button = async (page) => { const b = page.locator('#oot-assist .as-goto'); assert.equal(await b.count(), 1, 'one button, on the newest answer only'); return flat(await b.innerText()); };
async function shoot(page, name) {
  if (!SHOTS) return;
  for (const w of [360, 390]) {
    await page.setViewportSize({ width: w, height: w === 360 ? 740 : 844 });
    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => { document.body.classList.toggle('light', t === 'light'); const x = document.getElementById('app-toast'); if (x) x.style.display = 'none'; }, theme);
      await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(450);
      const b = await page.locator('#oot-assist .oot-action-sheet').boundingBox();   // the smaller window: swipe to the end, as after an answer
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.wheel(0, 4000); await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SHOTS, `${name}-${w}-${theme}.png`) });
    }
  }
  await page.evaluate(() => document.body.classList.remove('light'));
  await page.setViewportSize(PHONE.viewport);
}
/** The conversation on screen: nothing wider than the sheet, 13 px or larger, the newest answer and the bar both in view. */
async function readable(page) {
  await page.waitForTimeout(700);
  const m = await page.evaluate(() => {
    const sh = document.querySelector('#oot-assist .oot-action-sheet'), r = sh.getBoundingClientRect(), last = document.querySelector('#oot-assist .as-log').lastElementChild.getBoundingClientRect(), bar = document.querySelector('#oot-assist .as-field').getBoundingClientRect(), head = document.querySelector('#oot-assist .as-head').getBoundingClientRect();
    const px = Array.from(document.querySelectorAll('#oot-assist .as-log *, #oot-assist .as-over')).filter((e) => e.childNodes.length && e.offsetParent).map((e) => parseFloat(getComputedStyle(e).fontSize));
    return { wide: sh.scrollWidth - sh.clientWidth, min: Math.min(...px), lastTop: last.top - r.top, barBottom: r.bottom - bar.bottom, head: head.bottom - r.top };
  });
  assert.ok(m.wide <= 1, 'no sideways scroll: ' + JSON.stringify(m)); assert.ok(m.min >= 13, JSON.stringify(m));
  assert.ok(m.lastTop >= 0 && m.barBottom >= 0, 'the newest exchange and the bar are both in view: ' + JSON.stringify(m));
}
async function addSong(page, title, key) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title); await page.fill('#si-key', key); await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
/** Every band's own records. Not `activity`: the app's count of tabs opened goes up whoever opens a tab, Riffley or not. */
async function everything() { const out = {}; await testEnv.withSecurityRulesDisabled(async (ctx) => { const bs = await ctx.firestore().collection('bands').get(); for (const b of bs.docs) for (const c of ['events', 'gigdetails', 'setlists', 'proposals', 'messages', 'announcements', 'suggestions', 'activityLog', 'busy', 'setlistPubs', 'pay', 'contacts', 'library']) out[b.id + '/' + c] = await listDocs(testEnv, 'bands/' + b.id + '/' + c); }); return JSON.stringify(out); }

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

test('RT1 a bandleader, a musician and a sub each ask follow-up questions and get the band\'s own records with one button to the real screen; no question is sent anywhere, and one it can\'t read whole gets others to tap; nothing is written, and the conversation goes with the band', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const D = dates();
  const dana = await phone('RT1-dana'), p = dana.page;
  await J.startBand(dana, 'Dana Reyes', 'dana@hl.example.test', BAND);
  const eli = await phone('RT1-eli'); await J.join(eli, await J.inviteLink(p), 'Eli Park', 'eli@hl.example.test', BAND);
  const theo = await phone('RT1-theo'); await J.join(theo, await J.inviteLink(p), 'Theo Quill', 'theo@hl.example.test', BAND);

  // The band's records, made on its own screens.
  await J.openTab(p, 'songs', '#library-list');
  for (const [t, k] of [['September', 'A'], ['Valerie', 'Eb'], ['Proud Mary', 'D']]) await addSong(p, t, k);
  await J.addGig(p, { months: 1, day: D.one.day, name: 'Maple Hall Night', venue: 'Maple Hall', street: '14 Elm Row', city: 'Port Fiction', loadin: '6', settime: '9' });
  await J.addGig(p, { months: 1, day: D.two.day, name: 'Blue Moon Night', venue: 'Blue Moon Saloon', settime: '8' });
  await J.addRehearsal(p, { months: 1, day: D.reh.day, title: 'Rehearsal', loc: 'Sam’s garage', start: '7:00 PM', end: '10:00 PM' });
  await J.openTab(p, 'sets', '#setlists-menu-btn');
  await p.click('#setlists-menu-btn'); await p.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await p.fill('#r636-setlist-name', 'Maple Hall set');
  const opt = await p.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Maple Hall/.test(x[1])));
  await p.selectOption('#r636-setlist-gig', opt[0]); await p.click('#r636-create-save');
  await waitForToast(p, (t) => t.text === 'Linked setlist created');
  await p.click('#r639-empty-add-songs'); await p.waitForSelector('#song-picker', { state: 'visible' });
  for (const t of ['September', 'Valerie', 'Proud Mary']) await p.locator('#picker-list > div', { hasText: t }).first().click();
  await p.click('#song-picker button[onclick="addPickedSongs()"]');
  await p.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 3, null, { timeout: 15000 });
  await p.click('.setlist-edit-x-r886');
  // Theo becomes a sub (Mates ⋮ → role).
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.locator('#ml [data-mid]', { hasText: 'Theo Quill' }).first().locator('.oot-pop-kebab').click();
  await p.locator('.cal-ev-menu .mbr-role-item').click();
  await p.locator('#oot-roles .roles-row', { hasText: 'Theo Quill' }).locator('.roles-set[data-role="guest"]').click();
  await J.closeOverlays(p);
  await theo.page.waitForFunction(() => /Guest/.test((document.querySelector('#oot-band-bar .bb-role') || {}).textContent || ''), null, { timeout: 20000 });
  // Dana gives Eli an instrument on Mates.
  await J.openTab(p, 'band', '#band-roster-menu-btn'); await p.locator('#ml [data-mid]', { hasText: 'Eli Park' }).first().locator('.oot-pop-kebab').click();
  await p.locator('.cal-ev-menu .mbr-edit').click(); await p.fill('#oot-mbr-edit .me-inst', 'Drums'); await p.click('#oot-mbr-edit .me-save'); await waitForToast(p, (t) => /Drums/.test(t.text));
  // Eli says he's busy that night, to Riffley: a form as before, not a chat line (the switch changes no form).
  const e = eli.page; await e.reload(); await J.homeShows(e, BAND);
  await openRiffley(e);
  await e.fill('#oot-assist .as-find', `I can't make ${D.one.words}`); await e.press('#oot-assist .as-find', 'Enter');
  await e.waitForSelector('#oot-assist .as-best .as-rn');
  assert.equal(await e.locator('#oot-assist .as-turn').count(), 0, 'not a chat line');
  await e.click('#oot-assist .as-open'); await e.waitForSelector('#gd-body .av-save');
  await e.click('#gd-body .av-save'); await waitForToast(e, (t) => /unavailable/.test(t.text), 15000);

  // ── The bandleader ──
  await p.reload(); await J.homeShows(p, BAND);
  await p.waitForFunction((w) => (window.events || []).some((x) => x.type === 'blackout'), null, { timeout: 15000 });   // inspection only: Eli's day has arrived
  worker.got.length = 0;
  const before1 = await everything();
  await openRiffley(p);
  assert.equal(await p.locator('#oot-assist .as-turn').count(), 0);
  assert.equal(await p.isVisible('#oot-assist .as-over'), false, 'nothing to start over yet');
  // Typing a question shows one button, no form cards.
  await p.fill('#oot-assist .as-find', 'When’s our next gig?');
  await p.waitForSelector('#oot-assist .as-ask-now .as-open');
  assert.equal(await p.locator('#oot-assist .as-rcard').count(), 0);
  await p.click('#oot-assist .as-ask-now .as-open');
  await p.waitForSelector('#oot-assist .as-rif');
  assert.equal(flat(await p.locator('#oot-assist .as-rif').evaluate((x) => x.firstChild.textContent)), `Next gig: ${D.one.say} at Maple Hall, set at 9:00 PM.`);
  assert.equal(await button(p), 'Open the gig');
  assert.match(await say(p, 'What’s the setlist?'), new RegExp(`^The ${D.one.say} setlist is “Maple Hall set”, 3 songs.*: September, Valerie, Proud Mary`));
  assert.equal(await button(p), 'Open the setlist');
  await readable(p);
  assert.equal(await say(p, 'who’s busy that day?'), `Busy on ${D.one.say}: Eli.`);
  assert.match(await say(p, 'and the one after that?'), new RegExp(`^After that: ${D.two.say} at Blue Moon Saloon, set at 8:00 PM\\. Nobody has marked ${D.two.say} as busy\\.$`));
  await readable(p);
  await shoot(p, 'talk-leader');
  assert.equal(await say(p, 'what’s the load in?'), `No load-in is set for the ${D.two.say} gig at Blue Moon Saloon.`);
  assert.equal(worker.got.length, 0, 'five questions, no AI');
  // Unclear: it asks back, and a tap answers.
  assert.equal(await say(p, 'is he free?'), 'Who do you mean?');
  await readable(p); await shoot(p, 'talk-which');
  await p.locator('#oot-assist .as-pick', { hasText: 'Eli' }).click();
  await p.waitForFunction(() => /Eli hasn’t marked/.test(document.querySelector('#oot-assist .as-log').lastElementChild.textContent));
  // The button opens the real screen; coming back, the conversation is still there.
  await say(p, 'when do we play Maple Hall?'); const kept = await p.locator('#oot-assist .as-turn').count();
  await p.click('#oot-assist .as-goto');
  await p.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title', { timeout: 10000 });
  assert.match(await p.innerText('#gd-body .r366-gig-title'), /Maple Hall Night/);
  await J.closeOverlays(p); await openRiffley(p);
  assert.equal(await p.locator('#oot-assist .as-turn').count(), kept, 'still there after a look at the gig');
  await say(p, 'who’s busy?'); await p.click('#oot-assist .as-goto');   // the calendar, on that day
  await p.waitForFunction((t) => { const d = document.getElementById('cal-drawer'); return document.querySelector('#sc-cal.on, #sc-cal.active') || (d && d.innerText.includes(t)); }, 'Maple Hall Night', { timeout: 10000 });
  await p.waitForFunction(() => /Eli/.test((document.getElementById('cal-drawer') || {}).innerText || ''), null, { timeout: 10000 });
  await J.closeOverlays(p); await openRiffley(p);
  await say(p, 'what did we open with at Maple Hall?'); await p.click('#oot-assist .as-goto');
  await p.waitForFunction(() => Array.from(document.querySelectorAll('.setlist-expanded-panel, #se')).some((x) => x.offsetParent && /September/.test(x.innerText)), null, { timeout: 10000 });
  await J.closeOverlays(p).catch(() => {}); await openRiffley(p);

  // A question it can't read whole: it says so and offers some it can answer. Nothing is sent, whatever was asked.
  for (const w of ['whereabouts has Eli got the band performing after Maple Hall', 'what’s our cheapest gig?', 'which venues are the band performing at near the coast']) assert.match(await say(p, w), /^I’m not sure I read all of that right, so I won’t guess\. I can answer these:/, w);
  await readable(p); await shoot(p, 'talk-unsure');
  const offer = p.locator('#oot-assist .as-pick').first(), label = flat(await offer.innerText()); await offer.click();
  await p.waitForFunction((t) => [...document.querySelectorAll('#oot-assist .as-you')].pop().textContent === t, label);
  assert.match(flat(await p.locator('#oot-assist .as-rif').last().innerText()), /Maple Hall|gig/, 'a tapped one is answered');
  assert.match(await say(p, 'when’s rehearsal?'), new RegExp(`^Next rehearsal: ${D.reh.say} at 7:00 PM, Sam’s garage`));
  assert.match(await say(p, 'who won the game last night?'), /only answer about Harbor Lights Band/);
  assert.equal(worker.got.length, 0, 'no question was sent');
  assert.equal(await everything(), before1, 'reading only: nothing in the band changed');
  // Start over.
  await p.click('#oot-assist .as-over');
  assert.equal(await p.locator('#oot-assist .as-turn').count(), 0);
  assert.equal(await p.getAttribute('#oot-assist .as-find', 'placeholder'), 'What do you want to do?');
  assert.equal(await p.isVisible('#oot-assist .as-try'), true, 'the examples are back');

  // ── A musician ──
  await openRiffley(e);
  assert.match(await say(e, 'next gig?'), /Maple Hall/);
  assert.match(await say(e, 'whats the set lift'), /“Maple Hall set”, 3 songs \(a draft, not sent yet, so it may change\)/, 'misheard, and a setlist that hasn’t been sent says so');
  assert.equal(await say(e, 'am I busy then?'), `You’re marked busy on ${D.one.say}. There’s a gig at Maple Hall that day.`);
  assert.match(await say(e, 'how much does it pay?'), /^I don’t read out pay\./);
  assert.equal(await button(e), 'Open Pay');

  // ── A sub: things to ask, and no more than the app shows him ──
  const t = theo.page; await t.reload(); await J.homeShows(t, BAND);
  // What Mates shows this sub: names, instruments, who is a guest. The answer has those people and parts and nothing else.
  await J.openTab(t, 'band', '#ml [data-mid]');
  const mates = await t.$$eval('#ml .mc', (cs) => cs.filter((c) => c.offsetParent).map((c) => ({ name: c.querySelector('.mbr-col span').textContent.trim(), part: ((c.querySelector('.mbr-inst:not(.mbr-inst-add)') || {}).textContent || '').trim(), sub: (c.querySelector('.mbr-role') || { getAttribute() {} }).getAttribute('data-role') === 'guest' })));
  assert.deepEqual(mates.map((m) => m.name).sort(), ['Dana Reyes', 'Eli Park', 'Theo Quill']); assert.equal(mates.find((m) => m.name === 'Eli Park').part, 'Drums');
  await openRiffley(t);
  const inBand = await say(t, 'who’s in this band again?'); console.log('[RT1 sub]', inBand);
  const told = inBand.replace(/^In Harbor Lights Band: /, '').replace(/ Subs?: /, ' ').split(/[;.] ?/).map((x) => x.trim()).filter(Boolean).sort();
  assert.deepEqual(told, mates.map((m) => m.name + (m.part ? ` (${m.part})` : '') + (m.name === 'Theo Quill' ? ', you' : '')).sort(), 'the people and parts Mates shows him, and nothing more');
  assert.match(inBand, /Sub: Theo Quill, you\./); assert.doesNotMatch(inBand, /@|\d/); assert.equal(await button(t), 'Open Mates');
  assert.equal(await say(t, 'who plays drums?'), 'Eli Park (Drums). That’s from Mates.');
  await shoot(t, 'talk-sub-mates'); await t.click('#oot-assist .as-over');
  assert.deepEqual(await t.$$eval('#oot-assist .as-ex', (b) => b.map((x) => x.textContent)), ['When’s our next gig?', 'What’s the setlist?', 'Who’s busy this weekend?']);
  await t.locator('#oot-assist .as-ex').first().click();
  await t.waitForSelector('#oot-assist .as-rif');
  assert.match(await say(t, 'who hasn’t voted on rehearsal?'), /regular members; the app doesn’t show them to subs/);
  assert.equal(await button(t), 'Open Calendar');
  assert.match(await say(t, 'what’s Dana’s phone number?'), /doesn’t show bandmates’ to subs/);
  await readable(t); await shoot(t, 'talk-sub');
  // The list's own row for questions leads back to the bar (one place to ask), with the conversation still there.
  const said0 = await t.locator('#oot-assist .as-turn').count();
  await t.click('#oot-assist .as-all'); await t.locator('#oot-assist .as-task', { hasText: 'Ask about the band' }).click();
  await t.waitForSelector('#oot-assist .as-step-find:not([hidden]) .as-find');
  assert.equal(await t.locator('#oot-assist .as-turn').count(), said0);

  // ── Another band: the conversation doesn't follow ──
  await t.click('#oot-assist .as-close');
  await J.openTab(t, 'home', '#home-menu-btn'); await t.click('#home-menu-btn');
  await t.locator('button:visible', { hasText: 'Create another band' }).click();
  await t.waitForSelector('#oot-onboard .onb-band-name'); await t.fill('#oot-onboard .onb-band-name', 'Tin Roof Trio'); await t.click('#oot-onboard .onb-create-band');
  await J.homeShows(t, 'Tin Roof Trio');
  await openRiffley(t);
  assert.equal(await t.locator('#oot-assist .as-turn').count(), 0, 'a new band starts with nothing said');
  assert.match(await say(t, 'what’s the setlist?'), /No gigs are on the calendar/, 'and knows nothing of the other band');
  assert.match(await say(t, 'when does Harbor Lights Band play next?'), /I’m answering for Tin Roof Trio/);
  await t.click('#oot-assist .as-close');
  await J.switchBand(t, BAND); await openRiffley(t);
  assert.equal(await t.locator('#oot-assist .as-turn').count(), 0, 'nor does it come back');
  assert.deepEqual(pageErrors, []);
});

test('RT2 with follow-up questions on: a personal event is never sent and shows a bandmate only "busy"; a used-up allowance and no signal still fill the form from the words', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers(); worker.got.length = 0; delete worker.env.STUB_FAIL;
  const D = dates();
  const dana = await phone('RT2-dana'), p = dana.page; await J.startBand(dana, 'Dana Reyes', 'dana@hl.example.test', BAND);
  const eli = await phone('RT2-eli'), e = eli.page; await J.join(eli, await J.inviteLink(p), 'Eli Park', 'eli@hl.example.test', BAND);
  const wire = []; for (const x of [p, e]) x.on('request', (r) => { const b = r.postData(); if (b && r.url().startsWith(worker.url)) wire.push(b); });
  // Eli's own event, made on its form, shared as busy with the band (the form's own tick, on already).
  await J.closeOverlays(e); await J.openTab(e, 'cal', '#sc-cal .dc'); await J.toMonth(e, 1);
  await e.locator('#sc-cal .dc', { has: e.locator('.dn', { hasText: new RegExp('^' + D.sam.day + '$') }) }).first().click();
  await e.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn'); if (!(await e.locator('#evm.on').count())) await e.locator('#cal-drawer .cal-drawer-add-btn').first().click();
  await e.click('#evm.on button[data-type="personal"]'); await e.waitForSelector('#oot-personal .ps-save');
  await e.fill('#oot-personal .ps-title', 'Zebra viewing'); await e.fill('#oot-personal .ps-start', '2:00 PM'); await e.fill('#oot-personal .ps-end', '5:00 PM'); await e.fill('#oot-personal .ps-note', 'Ask for Marigold');
  assert.equal(await e.isChecked('#oot-personal .ps-band'), true); await e.click('#oot-personal .ps-save'); await e.waitForSelector('#oot-personal', { state: 'detached' });
  await p.waitForFunction(() => (_ootBusyNamed() || []).length > 0, null, { timeout: 20000 });   // inspection only: it has reached Dana's phone
  // Dana asks: the name and "busy", never what it is.
  await J.closeOverlays(p); await openRiffley(p);
  const a = await say(p, `who’s busy on ${D.sam.words}?`); console.log('[RT2 busy]', a);
  assert.match(a, new RegExp(`^Busy on ${D.sam.say}: Eli`)); assert.doesNotMatch(flat(await p.innerText('#oot-assist')), /zebra|viewing|marigold/i);
  // Eli's own questions about it, and any personal event said out loud: answered or not, nothing leaves the phone.
  await openRiffley(e);
  for (const w of ['whereabouts is the zebra viewing happening', 'what did Marigold tell me to bring', 'whereabouts is my dentist appointment', 'dentist appointment on Friday, bring the referral']) {
    await e.fill('#oot-assist .as-find', w); await e.press('#oot-assist .as-find', 'Enter'); await e.waitForTimeout(1200);
    assert.deepEqual(wire, [], 'nothing sent for: ' + w); assert.equal(await e.locator('#oot-assist .as-wait').count(), 0);
  }
  assert.equal(worker.got.length, 0);
  await e.fill('#oot-assist .as-find', 'whereabouts is the band performing in summer'); await e.press('#oot-assist .as-find', 'Enter'); await e.waitForTimeout(1200);
  assert.deepEqual(wire, [], 'nor an ordinary question the phone can’t read');
  // The allowance used up, then no signal: the form still fills from the words, and says why.
  const book = async (words, why) => {
    if (await p.locator('#oot-assist').count()) await p.click('#oot-assist .as-close');
    await openRiffley(p); await p.click('#oot-assist .as-all'); await p.locator('#oot-assist .as-task', { hasText: 'Book a gig' }).click();
    await p.fill('#oot-assist .as-text', words); await p.click('#oot-assist .as-go');
    await waitForToast(p, (t) => why.test(t.text), 25000); await p.waitForSelector('.oot-af-note', { state: 'visible' });
    assert.equal(await p.inputValue('#gd-venue'), 'Rusty Anchor'); assert.match(await p.inputValue('#gd-date'), new RegExp('-' + String(D.two.day).padStart(2, '0') + '$'));
    await p.reload(); await J.homeShows(p, BAND);
  };
  worker.env.STUB_FAIL = 'quota';
  await book(`Gig at the Rusty Anchor on ${D.two.say}, 8 to 11, $500`, /Riffley has used up today’s free allowance, so the app filled in what it could from your words/);
  delete worker.env.STUB_FAIL;
  await dana.ctx.route(worker.url + '/**', (r) => r.abort('internetdisconnected'));
  await book(`Gig at the Rusty Anchor on ${D.two.say}, 8 to 11, $500`, /The app couldn’t reach Riffley, so it filled in what it could from your words/);
  assert.deepEqual(pageErrors, []);
});
