// Browser story CS1: Chat search, Shared items, View member, the two share paths Rich tested, and the band's logo
// on the tab headers.
//
// Rich (owner) and Dana and Sam (musicians) in a fictional practice band.
//  - Setlists ⋮ → Share all setlists says it's ALL of them and shows the message; "just one" is unmistakable; Text
//    message hands the phone readable text (no file); Songs ⋮ → Share library → Email hands it a subject and body;
//    the files (spreadsheet, document, text) stay one tap away.
//  - Rich sends one setlist and then all setlists to the band chat; on Dana's phone both read like the share preview:
//    no band title line, no ━ rule, no ALL CAPS, breaks as "— Set 2 —". Dana opens the one setlist; Back → the conversation; Search chats finds it again →
//    its conversation, highlighted → Open setlist → Back → the conversation; Shared items lists it.
//  - Search only reaches what the musician may read: Sam doesn't find Rich and Dana's direct message.
//  - An older message (beyond what the conversation loads) opens with the messages around it.
//  - View member from a direct thread → Mates, that card open, with the viewer's own permissions; Back → the thread.
//  - Tab headers show the band's initials (no logo yet) and follow a switch to another band.
//
// Shortcuts (named, per CLAUDE.md): `?accounts=1&samples=1` and the emulator test build; the practice band is filled
// by its own Home ⋮ button. SEEDED: 110 older band messages (to push the shared setlist beyond what the conversation
// loads). PROBES (read-only): the chat bubbles' text is read with $$eval; the address handed to the phone for Text message / Email is read from the page (a
// headless browser has no Messages or Mail app); the receiving apps themselves need Rich's Galaxy.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { homeMenuItem, journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Fridays Practice';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_CHATSHARE_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'chatshare') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-chatshare-'));

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

const shot = async (page, name) => { await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const back = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(800); };
/** PROBE: the mailto:/sms: address the app hands to the phone (headless Chromium has no Mail or Messages). */
async function catchHandOff(page) { await page.evaluate(() => { window.__handoffs = []; const o = window._ootHandOff; window._ootHandOff = function (u) { window.__handoffs.push(u); }; window.__ootHandOffOrig = o; }); }
const handoffs = (page) => page.evaluate(() => window.__handoffs.slice());
async function setlistsMenu(page, label) {
  await J.openTab(page, 'sets', '#setlists-menu-btn');
  await page.click('#setlists-menu-btn');
  await page.locator('button.songs-sheet-btn', { hasText: label }).click();
}
/** A notification banner (e.g. "Rich shared a setlist") sits over the top of the screen for a few seconds. */
const noBanner = (page) => page.waitForFunction(() => { const b = document.getElementById('app-banner'); return !b || getComputedStyle(b).display === 'none' || getComputedStyle(b).visibility === 'hidden' || b.getBoundingClientRect().height === 0 || getComputedStyle(b).opacity === '0'; }, null, { timeout: 15000 }).catch(() => {});
const threadOpen = (page) => page.evaluate(() => { const t = document.getElementById('chat-thread-screen'); return !!t && getComputedStyle(t).display !== 'none' && document.getElementById('sc-chat').classList.contains('on') ? document.getElementById('thread-name').textContent : ''; });

test('CS1 share previews (all vs one setlist, Text message, Email, files); a shared setlist opened, searched for, found in Shared items; search respects privacy; an older message in context; View member with the right permissions; tab logos follow the band', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  // SHORTCUT (named): the phone's share menu (navigator.share) is a stand-in that records what it was handed.
  const SHARE = () => { window.__sent = []; navigator.canShare = () => true; navigator.share = async (d) => { const files = d && d.files ? d.files.map((f) => ({ name: f.name, type: f.type })) : []; window.__sent.push({ title: d.title, text: d.text || '', files }); }; };
  const rich = await J.phone('CS1-rich', [], SHARE, CTX), dana = await J.phone('CS1-dana', [], null, CTX), sam = await J.phone('CS1-sam', [], null, CTX);
  const rp = rich.page, dp = dana.page, sp = sam.page;
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  await rp.goto(J.appUrl() + '&samples=1'); await J.homeShows(rp, BAND);
  await J.openTab(rp, 'home', '#home-menu-btn');
  await rp.click('#home-menu-btn');
  await (await homeMenuItem(rp, 'Fill practice band')).click();
  await rp.click('#app-confirm-ok');
  await waitForToast(rp, (t) => t.text.startsWith('Practice band filled'), 90000);
  await J.join(dana, await J.inviteLink(rp), 'Dana', 'dana@example.test', BAND);
  await J.join(sam, await J.inviteLink(rp), 'Sam', 'sam@example.test', BAND);
  const setNames = await rp.evaluate(() => (sets || []).map((s) => s.name));   // PROBE (read-only)
  assert.ok(setNames.length >= 2, JSON.stringify(setNames));

  // 1. Setlists ⋮ → Share all setlists: says ALL, lists them, shows the message; Text message hands readable text.
  await catchHandOff(rp);
  await setlistsMenu(rp, 'Share all setlists');
  await rp.waitForSelector('#oot-share-pv[data-kind="setlists"]');
  assert.equal((await rp.innerText('#oot-share-pv .spv-title')).trim(), 'Share all ' + setNames.length + ' setlists');
  const scopeAll = await rp.innerText('#oot-share-pv .spv-scope');
  for (const n of setNames) assert.ok(scopeAll.includes(n), 'the scope names ' + n);
  const textAll = await rp.innerText('#oot-share-pv .spv-text');
  for (const n of setNames) assert.ok(textAll.includes(n), 'the message has ' + n);
  assert.ok(!/OUT OF TIME/.test(textAll), 'the band\'s own name, not Out of Time');
  assert.ok(!/━|ALL SETLISTS/.test(textAll), 'no wrapping rule line, no ALL CAPS (Rich, Dec 10)');
  await shot(rp, 'cs1-a-share-all-setlists');
  await rp.click('#oot-share-pv .spv-sms');
  let h = await handoffs(rp);
  assert.match(h[0], /^sms:\?body=/);
  assert.equal(decodeURIComponent(h[0].slice('sms:?body='.length)), textAll.replace(/\r/g, ''), 'the text message is the message shown — readable, no file');
  // …and "just one": unmistakably one setlist.
  await setlistsMenu(rp, 'Share all setlists');
  await rp.click('#oot-share-pv .spv-one');
  await rp.locator('#oot-song-pick .sp-row', { hasText: setNames[0] }).first().click();
  await rp.waitForSelector('#oot-share-pv[data-kind="setlist"]');
  assert.equal((await rp.innerText('#oot-share-pv .spv-title')).trim(), 'Share one setlist');
  assert.match(await rp.innerText('#oot-share-pv .spv-scope'), new RegExp('Only this setlist: ' + setNames[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '.*Not the others'));
  const textOne = await rp.innerText('#oot-share-pv .spv-text');
  assert.ok(textOne.includes(setNames[0]) && !textOne.includes(setNames[1]), 'only that setlist');
  await shot(rp, 'cs1-b-share-one-setlist');
  // A file is still one tap away (spreadsheet).
  await rp.click('#oot-share-pv .spv-file[data-key="csv"]');
  await rp.waitForFunction(() => window.__sent.some((x) => x.files.some((f) => /\.csv$/.test(f.name))), null, { timeout: 5000 });
  assert.equal((await rp.evaluate(() => window.__sent)).flatMap((x) => x.files).find((f) => /\.csv$/.test(f.name)).name, 'Fictional-Fridays-Practice-' + setNames[0].replace(/[^\w\-]+/g, '_') + '.csv');
  // "Other apps…" hands the phone's share menu the readable text — no file.
  await setlistsMenu(rp, 'Share all setlists');
  await rp.click('#oot-share-pv .spv-other');
  await rp.waitForFunction(() => window.__sent.some((x) => !x.files.length && /all \d+ setlists/.test(x.text)), null, { timeout: 5000 });

  // 2. Songs ⋮ → Share library → Email: subject and the readable list.
  await J.openTab(rp, 'songs', '#songs-menu-btn');
  await rp.click('#songs-menu-btn');
  await rp.locator('button.songs-sheet-btn', { hasText: 'Share library' }).click();
  await rp.waitForSelector('#oot-share-pv[data-kind="songs"]');
  assert.match(await rp.innerText('#oot-share-pv .spv-scope'), /The whole song library: \d+ songs, A to Z\./);
  const textSongs = await rp.innerText('#oot-share-pv .spv-text');
  await shot(rp, 'cs1-c-share-library');
  await rp.click('#oot-share-pv .spv-email');
  h = await handoffs(rp);
  const mail = new URL(h[h.length - 1]);
  assert.equal(mail.protocol, 'mailto:');
  assert.equal(mail.searchParams.get('subject'), BAND + ' song library');
  assert.equal(mail.searchParams.get('body'), textSongs.replace(/\r/g, ''));
  assert.match(mail.searchParams.get('body'), /^Fictional Fridays Practice — song library \(\d+ songs\)\n\n1\. /);

  // 3. One setlist → the band chat; Dana opens it; Back → the conversation.
  await setlistsMenu(rp, 'Share all setlists');
  await rp.click('#oot-share-pv .spv-one');
  await rp.locator('#oot-song-pick .sp-row', { hasText: setNames[0] }).first().click();
  await rp.click('#oot-share-pv .spv-chat');
  await waitForToast(rp, (t) => t.text === 'Sent to Band Chat');
  // …and all setlists too (Setlists ⋮ → Share all setlists → Send to <band> chat).
  await setlistsMenu(rp, 'Share all setlists');
  await rp.waitForSelector('#oot-share-pv[data-kind="setlists"]');
  await rp.click('#oot-share-pv .spv-chat');
  await J.openBandChat(dp);
  const shareRow = dp.locator('#cmsgs [data-msg-id]', { has: dp.locator('.chat-open-setlist') }).last();
  await shareRow.waitFor({ timeout: 15000 });
  // In band chat both read like the share preview on a 412px phone (Rich, Dec 10): no band title line (everyone there
  // is in the band; the bubble names the sender), no ━ rule that wraps, no ALL CAPS, set breaks in sentence case.
  await dp.waitForFunction(() => /\nSetlist 2: /.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  // The bubbles are read as Dana sees them: innerText of a row that isn't on screen falls back to its raw text (the
  // avatar letter, the name and the buttons run together: "RRichPractice Set A…", CI Dec 27), so the conversation
  // must be on screen with every row drawn, and Dana still in it.
  await dp.waitForFunction(() => { const rs = Array.from(document.querySelectorAll('#cmsgs [data-msg-id]')); return document.getElementById('sc-chat').classList.contains('on') && getComputedStyle(document.getElementById('chat-thread-screen')).display !== 'none' && rs.length > 0 && rs.every((r) => r.getClientRects().length > 0); }, null, { timeout: 8000 }).catch(() => {});
  assert.equal(await threadOpen(dp), BAND + ' chat', 'Dana is still in the band chat when both shares have arrived (screen: ' + (await dp.evaluate(() => (document.querySelector('.sc.on') || {}).id + ' / thread ' + getComputedStyle(document.getElementById('chat-thread-screen')).display)) + ')');
  // Read again if the conversation was being redrawn at that instant (CI Dec 30: raw text once more, the message itself right).
  const readRows = () => dp.$$eval('#cmsgs [data-msg-id]', (rs) => rs.map((r) => r.innerText));   // PROBE (read-only)
  let bubbles = await readRows();
  for (let i = 0; i < 20 && !bubbles.some((t) => /\nopen setlist/i.test(t) && t.includes('\n' + setNames[0] + ' · ')); i++) { await dp.waitForTimeout(250); bubbles = await readRows(); }
  const oneMsg = bubbles.filter((t) => /open setlist/i.test(t)).pop(), allMsg = bubbles.filter((t) => /Setlist 1: /.test(t)).pop();
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  assert.match(oneMsg, new RegExp('(^|\\n)' + esc(setNames[0]) + ' · \\d+ songs?( · \\d+:\\d\\d)?( · for [^\\n]+)?\\n1\\. '), 'one setlist: name · songs · length, then numbered songs');
  assert.match(allMsg, new RegExp('(^|\\n)Setlist 1: ' + esc(setNames[0]) + ' · \\d+ songs?( · \\d+:\\d\\d)?\\n1\\. '), 'all setlists: one line per setlist, then its songs');
  for (const [what, t] of [['one setlist', oneMsg], ['all setlists', allMsg]]) {
    assert.ok(!/━/.test(t), what + ': no rule line');
    assert.ok(!t.includes(BAND + ' — '), what + ': no band title line in band chat');
    assert.ok(!/ALL SETLISTS|OUT OF TIME|Songs: |Total time/.test(t) && !setNames.some((n) => t.includes(n.toUpperCase())), what + ': no ALL CAPS: ' + t);
    assert.ok(!/— [A-Z]{2,}[A-Z ]* —/.test(t), what + ': set breaks in sentence case');
  }
  await noBanner(dp);
  await dp.setViewportSize({ width: 412, height: 2200 });   // one picture with both messages; the phone itself scrolls
  await dp.evaluate(() => { const c = document.getElementById('cmsgs'); c.scrollTop = c.scrollHeight; });   // SHORTCUT (named): scrolled by script for the picture, a finger would swipe
  await shot(dp, 'cs1-c2-band-chat-setlist-shares');
  await dp.setViewportSize(CTX.viewport);
  const shareId = await shareRow.getAttribute('data-msg-id');
  await shareRow.locator('.chat-open-setlist').click();
  await dp.waitForSelector('#sll .setlist-expanded-panel');
  assert.match(await dp.innerText('#sll .expanded-setlist-header'), new RegExp(setNames[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  await back(dp);
  await dp.waitForFunction(() => document.getElementById('sc-chat').classList.contains('on') && getComputedStyle(document.getElementById('chat-thread-screen')).display !== 'none', null, { timeout: 8000 });
  assert.equal(await threadOpen(dp), BAND + ' chat', 'Back → the same conversation');

  // 4. Later: Search chats finds it → its conversation, highlighted → Open setlist → Back → the conversation.
  await noBanner(dp);
  // Nothing from another tab shows through over the conversation (the band logo on Setlists once did).
  assert.ok(await dp.evaluate(() => { const b = document.querySelector('#chat-thread-screen .chat-back-btn').getBoundingClientRect(); const el = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!(el && el.closest('.chat-back-btn')); }), 'the back button is on top');   // PROBE (read-only)
  await dp.click('#chat-thread-screen .chat-back-btn');
  // Dec 10 (Rich): the Chat ⋮ is there in every band (not only beta testers) and the two pills above the list are gone.
  assert.equal(await dp.locator('#oot-chat-tools').count(), 0);
  assert.ok(await dp.isVisible('#chat-menu-btn'), 'Chat ⋮ shows');
  await dp.click('#chat-menu-btn'); await dp.click('#chat-action-sheet .ct-search');   // Chat ⋮ → Search chats
  await dp.fill('#oot-chat-search .cs-q', setNames[0].split(' ').slice(-2).join(' ').toLowerCase());
  await dp.waitForSelector(`#oot-chat-search .cs-hit[data-id="${shareId}"]`, { timeout: 10000 });
  assert.match(await dp.innerText(`#oot-chat-search .cs-hit[data-id="${shareId}"]`), /Rich · Fictional Fridays Practice chat/);
  await shot(dp, 'cs1-d-dana-search');
  await dp.click(`#oot-chat-search .cs-hit[data-id="${shareId}"]`);
  await dp.waitForSelector(`#msg-${shareId}.chat-hit`, { timeout: 8000 });
  await dp.locator(`#msg-${shareId} .chat-open-setlist`).click();
  await dp.waitForSelector('#sll .setlist-expanded-panel');
  await back(dp);
  await dp.waitForFunction(() => getComputedStyle(document.getElementById('chat-thread-screen')).display !== 'none' && document.getElementById('sc-chat').classList.contains('on'), null, { timeout: 8000 });

  // 5. Shared items: the setlist under SETLISTS; Open setlist works from there too.
  await noBanner(dp);
  await dp.click('#chat-thread-screen #thread-more');
  await dp.click('#chat-action-sheet .ct-shared');
  await dp.waitForSelector('#oot-chat-shared .cs-sec-setlists');
  assert.ok((await dp.innerText('#oot-chat-shared')).includes(setNames[0]));
  await shot(dp, 'cs1-e-dana-shared-items');
  await dp.locator('#oot-chat-shared .cs-item[data-kind="setlist"] .cs-act').first().click();
  await dp.waitForSelector('#sll .setlist-expanded-panel', { timeout: 10000 });
  await back(dp);

  // 6. Privacy: Rich writes Dana privately; Dana finds it, Sam doesn't.
  await J.openDm(rp, 'Dana');
  await rp.fill('#cin', 'Private: bring the spare capo Friday');
  await rp.click('#send-btn');
  await rp.waitForFunction(() => /spare capo/.test(document.getElementById('cmsgs').innerText));
  for (const [p, sees] of [[dp, true], [sp, false]]) {
    await J.openTab(p, 'chat', '#chat-threads .chat-band-row');
    await p.click('#chat-menu-btn'); await p.click('#chat-action-sheet .ct-search');   // Chat ⋮ → Search chats
    await p.fill('#oot-chat-search .cs-q', 'capo');
    await p.waitForFunction(() => /^(\d+\+? messages?|No messages with)/.test((document.querySelector('#oot-chat-search .cs-status') || {}).textContent || ''), null, { timeout: 10000 });
    assert.equal(await p.locator('#oot-chat-search .cs-hit').count() > 0, sees, sees ? 'Dana finds her own direct message' : 'Sam can\'t search what he can\'t read');
    await p.click('#oot-chat-search .cs-close');
  }

  // 7. An older message: 110 newer band messages push the shared setlist beyond what the conversation loads.
  const bandId = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await testEnv.withSecurityRulesDisabled(async (ctx) => {   // SEEDED
    const db = ctx.firestore();
    const b = db.batch(); const t0 = Date.now();
    for (let i = 0; i < 110; i++) b.set(db.doc(`bands/${bandId}/messages/filler-${String(i).padStart(3, '0')}`), { who: 'nobody', to: 'band', txt: 'Filler ' + i, ts: new Date(t0 + i * 1000), time: '9:00 PM', day: 'Today' });
    await b.commit();
  });
  await dp.reload(); await J.homeShows(dp, BAND);
  await J.openTab(dp, 'chat', '#chat-threads .chat-band-row');
  await dp.click('#chat-menu-btn'); await dp.click('#chat-action-sheet .ct-search');   // Chat ⋮ → Search chats
  await dp.fill('#oot-chat-search .cs-q', setNames[0].toLowerCase());
  await dp.waitForSelector(`#oot-chat-search .cs-hit[data-id="${shareId}"]`, { timeout: 15000 });
  await dp.click(`#oot-chat-search .cs-hit[data-id="${shareId}"]`);
  await dp.waitForSelector('#oot-chat-ctx .cs-ctx-hit', { timeout: 10000 });
  assert.ok(await dp.locator('#oot-chat-ctx .cs-ctx-msg').count() >= 2, 'shown with the messages around it');
  await shot(dp, 'cs1-f-older-message-in-context');
  await dp.click('#oot-chat-ctx .cs-ctx-go');
  assert.equal(await threadOpen(dp), BAND + ' chat');

  // 8. View member from a direct thread → Mates, that card open, with the viewer's own permissions; Back → the thread.
  await J.openDm(dp, 'Rich');
  await noBanner(dp);
  await dp.click('#chat-thread-screen #thread-more');
  await dp.click('#chat-action-sheet .ct-member');
  await dp.waitForSelector('#sc-band.on #ml .mc.mbr-hit', { timeout: 8000 });
  await dp.evaluate(() => rBand());   // SHORTCUT: band news arriving while the card is pointed out (MATES-HIT-LOST)
  assert.equal(await dp.locator('#ml .mc.mbr-hit').count(), 1, 'the highlight outlives a redraw');
  assert.match(await dp.innerText('#ml .mc.mbr-hit'), /Rich/);
  await dp.locator('#ml .mc.mbr-hit .oot-pop-kebab').first().click().catch(() => {});
  const danaItems = await dp.$$eval('.cal-ev-menu button', (b) => b.map((x) => x.className));
  assert.ok(!danaItems.some((c) => /mbr-remove|mbr-role-item/.test(c)), 'a musician gets no leader tools on Rich\'s card: ' + danaItems);
  await dp.keyboard.press('Escape').catch(() => {});
  await back(dp);
  await dp.waitForFunction(() => document.getElementById('sc-chat').classList.contains('on') && /Rich/.test(document.getElementById('thread-name').textContent), null, { timeout: 8000 });
  await J.openDm(rp, 'Dana');
  await noBanner(rp);
  await rp.click('#chat-thread-screen #thread-title-tap');   // a tap on her name in a direct thread
  await rp.waitForSelector('#sc-band.on #ml .mc.mbr-hit', { timeout: 8000 });
  await rp.locator('#ml .mc.mbr-hit .oot-pop-kebab').first().click();
  const richItems = await rp.$$eval('.cal-ev-menu button', (b) => b.map((x) => x.className));
  assert.ok(richItems.some((c) => /mbr-remove/.test(c)) && richItems.some((c) => /mbr-role-item/.test(c)), 'the owner gets Change role and Remove: ' + richItems);
  await shot(rp, 'cs1-g-rich-views-dana');
  await rp.keyboard.press('Escape').catch(() => {});

  // 9. The tab headers show this band's own logo (the practice band has one) — never Out of Time's — and follow a
  //    switch to a band with no logo yet (its initials), and back.
  const heads = (p) => p.evaluate(() => ['cal', 'songs', 'sets', 'chat', 'band', 'pay'].map((t) => {   // PROBE (read-only)
    const img = document.querySelector('#sc-' + t + ' .oot-band-logo-on'), mark = document.querySelector('#sc-' + t + ' .oot-hero-mark');
    return img ? 'logo:' + img.getAttribute('data-band') : mark ? 'mark:' + mark.textContent : 'none';
  }));
  await rp.reload(); await J.homeShows(rp, BAND);
  await J.openTab(rp, 'sets', '#setlists-menu-btn');
  await rp.waitForFunction(() => !!document.querySelector('#sc-sets .oot-band-logo-on'), null, { timeout: 15000 });
  assert.deepEqual(await heads(rp), Array(6).fill('logo:' + bandId));
  assert.ok(!(await rp.evaluate(() => [...document.querySelectorAll('.oot-hero-logo, #songs-hero-logo')].some((i) => /Logo\.png/.test(i.getAttribute('src') || '') && getComputedStyle(i).display !== 'none'))), 'never Out of Time\'s logo');
  await shot(rp, 'cs1-h-band-logo-on-setlists');
  await J.openTab(rp, 'home', '#home-menu-btn');
  await rp.click('#home-menu-btn');
  await rp.locator('button:visible', { hasText: 'Create another band' }).click();
  await J.waitOnb(rp, 'create-band');
  await rp.fill('#oot-onboard .onb-band-name', 'Night Owls');
  await rp.click('#oot-onboard .onb-create-band');
  await J.homeShows(rp, 'Night Owls');
  await J.openTab(rp, 'chat', '#chat-threads .chat-band-row');
  await rp.waitForFunction(() => (document.querySelector('#sc-chat .oot-hero-mark') || {}).textContent === 'NO', null, { timeout: 8000 });
  assert.deepEqual(await heads(rp), Array(6).fill('mark:NO'), 'a band with no logo yet: its initials, not the other band\'s logo');
  await shot(rp, 'cs1-i-night-owls-chat-header');
  await J.switchBand(rp, BAND);
  await rp.waitForFunction(() => !!document.querySelector('#sc-chat .oot-band-logo-on'), null, { timeout: 15000 });
  assert.deepEqual(await heads(rp), Array(6).fill('logo:' + bandId));
  for (const s of [rich, dana, sam]) await s.ctx.close();
});
