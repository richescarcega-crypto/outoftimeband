// The whole lyrics story, as a band does it (the bandleader, Dec 27; request 487: "the tap along timing should have been
// something that you set up for each song so that when you pull it into a set list to use in stage mode it scrolls").
//   LST1 Kit adds a new song, pastes its lyrics, sets them to scroll, practices it, adds it to a setlist from the song page.
//        The setlist shows Stage mode under its title with how many songs still need their lyrics set
//        to scroll; songs with no lyrics, and an instrumental, aren't counted; the count lists them, each goes to its own
//        setup, and the count goes down. A line added to a song that was done counts it again. An empty setlist has no button.
//   LST2 Rosa, a guest on her own phone: the same button, no count; Stage mode opens on the lyrics Kit set, and they scroll.
//        With no signal: no words beside the button, and it still opens Stage mode. How lyrics work in her words.
// Shortcuts a customer can't take (named, per CLAUDE.md): emulator accounts and the test build (`?accounts=1`); a stand-in
// YouTube player whose clock the test sets (window.__ytT), as in stagelyrics; no signal is Playwright's setOffline; sizes
// are measured with page.evaluate; screenshots (OOT_VER_SHOTS only) switch the theme with toggleDarkMode.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, openInvite, songMenu, songMenuText } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser, kit, rosa;
const J = journeys(() => server);
const SHOTS = process.env.OOT_VER_SHOTS || '';
const SM = '#oot-stagemode', SET = 'Friday at the Pier', YT = 'https://www.youtube.com/watch?v=hrbrLights1';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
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
const YT_STUB = () => {
  window.__ytT = 0;
  window.YT = { Player: function (el, o) {
    const self = this; self.state = -1;
    self.getCurrentTime = () => window.__ytT; self.getPlayerState = () => self.state;
    self.playVideo = () => { self.state = 1; }; self.pauseVideo = () => { self.state = 2; }; self.seekTo = (s) => { window.__ytT = s; }; self.destroy = () => {};
    const f = document.createElement('div'); f.className = 'yt-stub'; f.style.cssText = 'display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#1a1a1a;color:#aaa';
    f.textContent = '▶ The recording'; el.appendChild(f);
    setTimeout(() => o.events.onReady({ target: self }), 0);
  } };
};
async function shots(page, name) {
  if (!SHOTS) return;
  for (const w of [412, 360]) for (const light of [false, true]) {
    await page.setViewportSize({ width: w, height: w === 412 ? 915 : 800 });
    if ((await page.evaluate(() => document.body.classList.contains('light'))) !== light) await page.evaluate(() => toggleDarkMode());
    await page.waitForFunction(() => { const t = document.getElementById('app-toast'); return !t || !t.getClientRects().length || getComputedStyle(t).opacity === '0' || getComputedStyle(t).display === 'none'; }, null, { timeout: 9000 }).catch(() => {});
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/lyrstory-${name}-${w}-${light ? 'light' : 'dark'}.png` });
  }
  if (await page.evaluate(() => document.body.classList.contains('light'))) await page.evaluate(() => toggleDarkMode());
  await page.setViewportSize({ width: 412, height: 915 });
}
async function addSong(page, title, artist, yt) {
  await J.openTab(page, 'songs', '#library-list');
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title); await page.fill('#si-artist-edit', artist);
  if (yt) await page.fill('#si-yt', yt);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
async function openSong(page, title) {
  await J.openTab(page, 'songs', '#library-list');
  await page.locator('#library-list .song-lib-card', { hasText: title }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-facts'); await page.waitForTimeout(300);
}
const closeSong = (page) => page.locator('#song-info-modal.on [aria-label="Close song details"]').first().click();
async function lyrics(page, title, words, row = '.sd-lyr-add') {
  await openSong(page, title); await songMenu(page, row);
  await page.fill('#oot-lyred .lyr-text', words); await page.click('#oot-lyred .lyr-save');
  await waitForToast(page, (t) => t.text.startsWith('Lyrics saved for ' + title));
}
async function tapAlong(page, at) {
  await page.waitForSelector('#oot-lyrtime .yt-stub');
  await page.click('#oot-lyrtime .lt-next'); await page.waitForFunction(() => /Song starts/.test(document.querySelector('#oot-lyrtime .lt-next').textContent));   // ▶ Play the song
  for (const t of at) { await page.evaluate((x) => { window.__ytT = x; }, t); await page.click('#oot-lyrtime .lt-next'); await page.waitForTimeout(180); }
  await page.click('#oot-lyrtime .lt-save');
  await page.waitForSelector('#oot-lyrtime', { state: 'detached' });
}
async function openSet(page, name) {
  await J.openTab(page, 'sets', '#sll .slc');
  const card = page.locator('#sll .slc', { hasText: name }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await page.waitForSelector('#sll .setlist-expanded-kebab');
}
const said = (page, text) => page.waitForFunction((t) => (document.querySelector('#sll .sl-stage-say') || {}).textContent === t, text, { timeout: 15000 });
/** None left, no signal, or someone who can't edit songs: the button alone. No words, and nothing empty left beside it. */
const quiet = async (page) => {
  const now = () => { const h = document.querySelector('#sll .expanded-setlist-header'), r = h && h.querySelector('.sl-stage'); return r ? [Array.from(r.children).map((c) => c.className), r.textContent.trim(), Array.from(h.querySelector('.sl-left').children).map((c) => c.className), /gig night|scroll/i.test(h.textContent)] : null; };
  const want = JSON.stringify([['sl-stage-go'], 'Stage', ['sl-time'], false]);
  await page.waitForFunction(([f, w]) => JSON.stringify((0, eval)('(' + f + ')')()) === w, [now.toString(), want], { timeout: 15000 });
  await page.waitForTimeout(900);
  assert.equal(JSON.stringify(await page.evaluate(now)), want, 'still only the button a moment later');
};
const fits = async (page) => {
  for (const w of [412, 360]) {
    await page.setViewportSize({ width: w, height: 915 }); await page.waitForTimeout(250);
    const m = await page.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom, b.height]; };
      return { go: r('#sll .sl-stage-go'), say: document.querySelector('#sll .sl-stage-say') ? r('#sll .sl-stage-say') : null, head: r('#sll .expanded-setlist-header'), ttl: r('#sll .setlist-expanded-kebab'), side: document.documentElement.scrollWidth <= innerWidth + 1,
        tap: [0, 1, 2].map((i) => { const b = document.querySelector('#sll .sl-stage-go').getBoundingClientRect(), y = i === 0 ? b.top - 7 : i === 1 ? b.top + b.height / 2 : b.bottom + 7; const e = document.elementFromPoint(b.left + b.width / 2, y); return !!(e && e.closest('.sl-stage-go')); }) }; });
    assert.ok(m.side, 'no sideways scroll at ' + w);
    assert.ok(m.go[4] <= 24.5 && m.go[1] - m.go[0] <= 72, 'the button is small in the header at ' + w + ': ' + m.go[4]);   // the bandleader, Dec 28: "way too big"
    assert.deepEqual(m.tap, [true, true, true], 'still 44 px to tap at ' + w);
    assert.ok(m.go[0] >= m.head[0] && m.go[1] <= m.head[1] + 1 && m.go[3] <= m.head[3] + 1, 'the button inside the header at ' + w + ': ' + JSON.stringify(m));
    if (m.say) assert.ok(m.say[4] <= 30, 'the words stay on one line at ' + w + ': ' + m.say[4]);
    if (m.say) assert.ok(m.say[0] >= m.head[0] && m.say[1] <= m.go[0] && Math.abs((m.say[2] + m.say[3]) - (m.go[2] + m.go[3])) <= 4 && m.say[3] <= m.head[3] + 1, 'words on the left, button on the right, level, inside the header at ' + w + ': ' + JSON.stringify(m));
    assert.ok(m.go[2] >= m.ttl[3] - 1, 'under the title row at ' + w + ': ' + JSON.stringify(m));
  }
  await page.setViewportSize({ width: 412, height: 915 });
};

test('LST1 a new song, its lyrics, set to scroll, practiced, into a setlist; the setlist offers Stage mode and says what is left', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  kit = await J.phone('LST-kit', [], null, { viewport: { width: 412, height: 915 } });
  await kit.ctx.addInitScript(YT_STUB); await kit.page.evaluate(YT_STUB).catch(() => {});
  const k = kit.page;
  await J.startBand(kit, 'Kit Lane', 'kit@pierlane.example.test', 'Pier Lane');
  await J.addGig(k, { months: 1, day: 12, name: 'Pier Lane Friday', venue: 'The Pier', loadin: '6', settime: '8' });
  // The setlist first, empty: nothing to play, no button.
  await J.openTab(k, 'sets', '#setlists-menu-btn');
  await k.click('#setlists-menu-btn'); await k.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await k.fill('#r636-setlist-name', SET);
  const gig = await k.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Pier Lane Friday/.test(x[1])));
  await k.selectOption('#r636-setlist-gig', gig[0]); await k.click('#r636-create-save');
  await k.click('.setlist-edit-x-r886');
  await openSet(k, SET);
  assert.equal(await k.locator('#sll .sl-stage').count(), 0, 'an empty setlist has nothing to play');

  await addSong(k, 'Harbor Lights', 'The Tidewater Kings', YT);
  await lyrics(k, 'Harbor Lights', '[Verse 1]\nThe harbor hums a quiet tune\nUnder a borrowed paper moon\nEvery rope is tied for night');
  await songMenu(k, '.sd-lyr-time');
  await tapAlong(k, [10, 14, 18, 22]);
  assert.equal(await songMenuText(k, '.sd-lyr-time'), 'Set lyrics to scroll Done. Tap to redo it');
  // Practice: the line follows the recording.
  await songMenu(k, '.sd-lyr-play');
  await k.waitForSelector('#oot-playalong .yt-stub');
  await k.click('#oot-playalong .pa-play');
  await k.evaluate(() => { window.__ytT = 18.5; });
  await k.waitForFunction(() => /Under a borrowed paper moon/.test((document.querySelector('#oot-playalong .cur') || {}).textContent || ''), null, { timeout: 8000 });
  // SCROLL-SHIFT (request 497): the words run behind the singer. Every line moves together, saved for the band.
  const gold = (t, re) => k.evaluate((x) => { window.__ytT = x; }, t).then(() => k.waitForFunction((r) => new RegExp(r).test((document.querySelector('#oot-playalong .cur') || {}).textContent || ''), re, { timeout: 8000 }));
  const shot = async (n) => { if (process.env.SHIFT_SHOTS) { await k.waitForTimeout(500); await k.screenshot({ path: `${process.env.SHIFT_SHOTS}/${n}.png` }); } };
  await gold(17.6, 'harbor hums'); await shot('1-link');
  await k.click('#oot-playalong .pa-off');
  assert.equal(await k.isDisabled('#oot-playalong .pa-move-save'), true, 'nothing moved: nothing to save');
  await shot('2-open');
  await k.click('#oot-playalong .pa-earlier'); await k.click('#oot-playalong .pa-earlier');
  assert.equal(await k.innerText('#oot-playalong .pa-move-say'), 'Every line 0.5 seconds earlier');
  await gold(17.6, 'borrowed paper moon'); await shot('3-moved');
  // Closing without Save asks; Keep editing stays.
  await k.click('#oot-playalong .pa-x'); await k.waitForSelector('#app-confirm', { state: 'visible' });
  await k.click('#app-confirm-cancel'); await k.waitForSelector('#app-confirm', { state: 'hidden' });
  await k.click('#oot-playalong .pa-move-save');
  await waitForToast(k, (t) => t.text.startsWith('Saved. The words moved for the whole band'));
  assert.equal(await k.isVisible('#oot-playalong .pa-move'), false, 'the buttons fold away');
  await k.click('#oot-playalong .pa-x'); await k.waitForSelector('#oot-playalong', { state: 'detached' });
  // Opened again: still moved. Only opened: it just closes.
  await songMenu(k, '.sd-lyr-play');
  await k.waitForSelector('#oot-playalong .yt-stub');
  await gold(17.6, 'borrowed paper moon'); await gold(17.4, 'harbor hums');
  await k.click('#oot-playalong .pa-x'); await k.waitForSelector('#oot-playalong', { state: 'detached' });
  await k.waitForSelector('.song-menu .songs-sheet-x'); await k.click('.song-menu .songs-sheet-x');
  // Into the setlist, from the song's page.
  const toSet = async () => {
    await k.click('#si-adds .sd-add-setlist'); await k.waitForSelector('#oot-song-pick .sp-add');
    await k.locator('#oot-song-pick button.sp-row', { hasText: SET }).first().click(); await k.click('#oot-song-pick .sp-add');
    await k.waitForSelector('#oot-song-pick', { state: 'detached' });
    if (await k.isVisible('#song-info-modal.on')) await closeSong(k);
  };
  await toSet();
  await openSet(k, SET); await quiet(k);
  await addSong(k, 'Midnight Ferry', 'June Avenue', YT);
  await lyrics(k, 'Midnight Ferry', 'The ferry leaves at midnight\nWith nobody on the deck'); await toSet();
  await addSong(k, 'Paper Lanterns', 'Coastline Radio'); await openSong(k, 'Paper Lanterns'); await toSet();   // no lyrics
  await addSong(k, 'Slow Tide Home', 'The Tidewater Kings');
  await openSong(k, 'Slow Tide Home'); await songMenu(k, '.sd-lyr-add');   // an instrumental
  await k.click('#oot-lyred .lyr-addinst'); await k.click('#oot-lyred .lyr-save');
  await waitForToast(k, (t) => t.text.startsWith('Lyrics saved for Slow Tide Home')); await toSet();

  await openSet(k, SET);
  await said(k, '1 song not set to scroll yet');
  await fits(k); await shots(k, 'setlist-1');
  await k.locator('#sll .setlist-expanded-kebab').click();
  await k.waitForSelector('#setlist-expanded-action-sheet');
  const rows = await k.$$eval('#setlist-expanded-action-sheet .songs-sheet-btn-label', (e) => e.map((x) => x.textContent.trim()));
  assert.ok(!rows.includes('Stage mode') && rows.includes('Stage settings'), 'Stage mode is offered once: ' + rows);
  await k.click('#setlist-expanded-action-sheet .songs-sheet-x');

  // A line added to a song that was done: its taps no longer match, so it counts again.
  await lyrics(k, 'Harbor Lights', '[Verse 1]\nThe harbor hums a quiet tune\nUnder a borrowed paper moon\nEvery rope is tied for night\nAnd the lighthouse keeps the light', '.sd-lyr-edit'); await closeSong(k);
  await openSet(k, SET);
  await said(k, '2 songs not set to scroll yet');
  await k.click('#sll .sl-stage-need');
  await k.waitForSelector('#oot-scrollset .ss-song');
  assert.deepEqual(await k.$$eval('#oot-scrollset .ss-song b', (e) => e.map((x) => x.textContent)), ['Harbor Lights', 'Midnight Ferry']);
  await shots(k, 'list');
  await k.locator('#oot-scrollset .ss-song', { hasText: 'Midnight Ferry' }).click();
  await tapAlong(k, [5, 9, 13]);
  await k.waitForSelector('#oot-scrollset .ss-song.done');
  await k.locator('#oot-scrollset .ss-song', { hasText: 'Harbor Lights' }).click();
  await tapAlong(k, [10, 14, 18, 22, 26]);
  await k.waitForFunction(() => document.querySelectorAll('#oot-scrollset .ss-song.done').length === 2);
  assert.match(await k.innerText('#oot-scrollset .ss-say'), /^All done\./);
  await shots(k, 'list-done');
  await k.click('#oot-scrollset .ss-close');
  await k.waitForSelector('#oot-scrollset', { state: 'detached' });
  await quiet(k);
  assert.ok(await k.isVisible('#sll .setlist-expanded-kebab'), 'still on the open setlist');
  await fits(k); await shots(k, 'setlist-0');
  await k.click('#sll .sl-stage-go'); await k.waitForSelector(SM + ' .sl');
  await shots(k, 'stage');
  await k.click(SM + ' .sm-x'); await k.waitForSelector(SM, { state: 'detached' });
  assert.ok(await k.isVisible('#sll .sl-stage-go'), 'Stage mode closes onto the setlist');
  // Sent to the band.
  await k.locator('#sll .setlist-expanded-kebab').click();
  await k.locator('#setlist-expanded-action-sheet .songs-sheet-btn', { hasText: 'Publish for the gig' }).click();
  await k.click('#oot-pub .pub-save'); await waitForToast(k, (t) => /^Published revision 1/.test(t.text));
  await J.closeOverlays(k);
});

test('LST2 a guest\'s own phone: the button, no count, the lyrics scroll; with no signal the button still works', { timeout: 300000 }, async () => {
  assert.ok(kit, 'LST1 ran');
  const k = kit.page;
  // Kit invites her as a guest: she plays with the band and changes nothing.
  await J.closeOverlays(k); await J.openTab(k, 'band', '#band-roster-menu-btn');
  await openInvite(k); await k.waitForSelector('#oot-invite .inv-create');
  await k.click('#oot-invite .inv-role[data-v="guest"]'); await k.click('#oot-invite .inv-create');
  await k.waitForSelector('#oot-invite .inv-link');
  const link = await k.inputValue('#oot-invite .inv-link'); await k.click('#oot-invite .inv-close');
  rosa = await J.phone('LST-rosa', [], null, { viewport: { width: 412, height: 915 } });
  await J.join(rosa, link, 'Rosa Vale', 'rosa@pierlane.example.test', 'Pier Lane');
  const r = rosa.page;
  // A song still to do, so a leader would see a count.
  await J.closeOverlays(k);
  await lyrics(k, 'Paper Lanterns', 'Paper lanterns down the line\nEvery one of them is mine'); await closeSong(k);
  await openSet(k, SET); await said(k, '1 song not set to scroll yet');

  await openSet(r, SET);
  await r.waitForTimeout(1500);
  await quiet(r);
  assert.equal(await r.locator('#sll .sl-stage-need').count(), 0);
  await fits(r); await shots(r, 'guest-setlist');
  await openSong(r, 'Harbor Lights');
  assert.equal(await r.isVisible('#si-rec-add'), false, 'nothing to add for someone who changes nothing');
  await songMenu(r, '.sd-lyr-how'); await r.waitForSelector('#oot-lyrhow .lh-step');
  assert.match(await r.innerText('#oot-lyrhow'), /Whoever edits the songs taps along once\./);
  await shots(r, 'guest-how');
  await r.click('#oot-lyrhow .lh-back'); await r.waitForSelector('.song-menu .songs-sheet-x'); await r.click('.song-menu .songs-sheet-x'); await closeSong(r);

  await openSet(r, SET); await r.click('#sll .sl-stage-go'); await r.waitForSelector(SM + ' .sl');
  assert.match(await r.innerText(SM), /The harbor hums a quiet tune/);
  assert.doesNotMatch(await r.innerText(SM), /Not set to scroll/i, 'the words will scroll');
  await r.click(SM + ' .sm-x'); await r.waitForSelector(SM, { state: 'detached' });

  await kit.ctx.setOffline(true);
  await quiet(k);
  await k.click('#sll .sl-stage-go'); await k.waitForSelector(SM + ' .sl', { timeout: 15000 });
  assert.match(await k.innerText(SM), /The harbor hums a quiet tune/);
  await k.click(SM + ' .sm-x'); await kit.ctx.setOffline(false);
  await said(k, '1 song not set to scroll yet');
});

// ── The fixes from the review of Dec 28 ──
// Shortcuts (named, per CLAUDE.md): LST4 puts the phone back to "the sent setlist hasn't arrived" with page.evaluate (a slow
// signal, held still); LST5 writes 30 songs, their lyrics and a setlist as an administrator, and counts the lyrics reads by
// wrapping the database's own get().
const again = async (page) => { await page.reload(); await page.waitForSelector('#tb-sets', { state: 'visible', timeout: 20000 }); await page.waitForFunction(() => (window.sets || []).length > 0 && (window.library || []).length > 0, null, { timeout: 20000 }); await page.waitForTimeout(500); };
test('LST4 while the sent setlist is on its way: the button in its place, dimmed, the header says Loading…, and no jump', { timeout: 120000 }, async () => {
  const r = rosa.page; await again(r);
  await openSet(r, SET); await r.waitForSelector('#sll .sl-stage-go');
  const at = () => r.evaluate(() => { const h = document.querySelector('#sll .expanded-setlist-header').getBoundingClientRect(), g = document.querySelector('#sll .sl-stage-go').getBoundingClientRect(); return [h.top, h.height, g.left, g.top, g.width, g.height].map(Math.round); });
  for (const w of [412, 360]) {
    await r.setViewportSize({ width: w, height: 915 });
    await r.evaluate(() => { window.__pubs = Object.assign({}, _ootPubs); Object.keys(_ootPubs).forEach((k) => delete _ootPubs[k]); _ootPubsLive.state = 'loading'; rSets(); });
    await r.waitForSelector('#sll .sl-stage-go', { timeout: 3000 });
    assert.match(await r.innerText('#sll .expanded-setlist-header'), /Loading…/, 'the header says it is on its way');
    assert.equal(await r.isDisabled('#sll .sl-stage-go'), true);
    const before = await at();
    if (SHOTS && w === 412) await r.screenshot({ path: SHOTS + '/lyrstory-waiting.png' });
    await r.evaluate(() => { Object.assign(_ootPubs, window.__pubs); _ootPubsLive.state = 'ready'; rSets(); });
    await quiet(r);
    assert.equal(await r.isDisabled('#sll .sl-stage-go'), false);
    assert.deepEqual(await at(), before, 'nothing moved at ' + w);
  }
  await r.setViewportSize({ width: 412, height: 915 });
});

test('LST3 the count is for the version Stage mode plays', { timeout: 240000 }, async () => {
  const k = kit.page;
  await J.closeOverlays(k);
  if (await k.isVisible('#song-info-modal.on')) await closeSong(k);
  // Kit adds a song to the working draft after the setlist went out. Its lyrics aren't set, but Stage mode won't play it yet.
  await addSong(k, 'Copper Kettle Reel', 'June Avenue', YT);
  await lyrics(k, 'Copper Kettle Reel', 'Copper kettle on the fire\nSing it low and sing it higher');
  await k.click('#si-adds .sd-add-setlist'); await k.waitForSelector('#oot-song-pick .sp-add');
  await k.locator('#oot-song-pick button.sp-row', { hasText: SET }).first().click(); await k.click('#oot-song-pick .sp-add');
  await k.waitForSelector('#oot-song-pick', { state: 'detached' });
  if (await k.isVisible('#song-info-modal.on')) await closeSong(k);
  await openSet(k, SET); await k.waitForTimeout(1500);
  assert.equal(await k.innerText('#sll .sl-stage-say'), '1 song not set to scroll yet', 'Paper Lanterns only');
  await k.click('#sll .sl-stage-need');
  assert.deepEqual(await k.$$eval('#oot-scrollset .ss-song b', (e) => e.map((x) => x.textContent)), ['Paper Lanterns']);
  await k.click('#oot-scrollset .ss-close');
  await k.click('#sll .sl-stage-go'); await k.waitForSelector(SM + ' .sl');
  assert.doesNotMatch(await k.innerText(SM), /Copper kettle/i); await k.click(SM + ' .sm-x'); await k.waitForSelector(SM, { state: 'detached' });
});

test('LST3b a timing tapped live says only what is true', { timeout: 120000 }, async () => {
  const k = kit.page; await again(k);
  // Tapped along live at rehearsal: Stage mode scrolls by it; Practice, with the recording, can't.
  await openSong(k, 'Copper Kettle Reel'); await songMenu(k, '.sd-lyr-time');
  await k.waitForSelector('#oot-lyrtime .lt-src-live'); await k.click('#oot-lyrtime .lt-src-live');
  if (await k.isVisible('#oot-lyrtime .lt-ask-skip')) await k.click('#oot-lyrtime .lt-ask-skip');
  for (let i = 0; i < 3; i++) { await k.click('#oot-lyrtime .lt-next'); await k.waitForTimeout(300); }
  await k.click('#oot-lyrtime .lt-save');
  await waitForToast(k, (t) => t.text === 'Lyrics set to scroll for Copper Kettle Reel, for Stage mode at the gig');
  await k.waitForSelector('#oot-lyrtime', { state: 'detached' }); await k.waitForTimeout(400);
  if (await k.locator('.song-menu').count()) { await k.click('.song-menu .songs-sheet-x'); await k.waitForTimeout(300); }
  assert.equal(await songMenuText(k, '.sd-lyr-time'), 'Set lyrics to scroll Done for Stage mode only. Tap to redo it');
  await songMenu(k, '.sd-lyr-how');
  assert.deepEqual(await k.$$eval('#oot-lyrhow .lh-done', (e) => e.map((x) => x.textContent.trim())), ['Done for this song', 'Done for Stage mode, not for Practice']);
  await shots(k, 'how-live');
  await k.click('#oot-lyrhow .lh-back'); await k.waitForTimeout(400); if (await k.locator('.song-menu').count()) await k.click('.song-menu .songs-sheet-x');
  await closeSong(k);
});

test('LST5 a 30-song setlist: lyrics are read from the phone first', { timeout: 240000 }, async () => {
  const k = kit.page, BIG = 'Thirty at the Pier';
  const bandId = await k.evaluate(() => _ootBandIdNow());
  await testEnv.withSecurityRulesDisabled(async (c) => {
    const band = c.firestore().doc('bands/' + bandId), one = (await band.collection('setlists').get()).docs[0].data(), songs = [];
    for (let i = 1; i <= 30; i++) {
      const id = String(990000 + i), title = 'Pier Song ' + i;
      await band.collection('library').doc(id).set({ id: 990000 + i, title, artist: 'The Tidewater Kings' });
      if (i <= 20) await band.collection('lyrics').doc(id).set({ songId: id, text: 'One line', parts: [{ label: 'Verse 1', lines: ['One line'] }], timing: null, updatedBy: '1', updatedAt: new Date() });
      songs.push({ t: title, libId: 990000 + i });
    }
    const { linkedGigId, ...rest } = one;
    await band.collection('setlists').doc('880001').set(Object.assign(rest, { id: 880001, name: BIG, songs }));
  });
  const count = () => { const P = firebase.firestore.DocumentReference.prototype, was = P.get; window.__reads = []; P.get = function (o) { if (/\/lyrics\//.test(this.path) && !(o && o.source === 'cache')) window.__reads.push(this.id); return was.apply(this, arguments); }; };
  const reads = async () => { const n = await k.evaluate(() => { const r = window.__reads.length; window.__reads = []; return r; }); return n; };
  // Closed and opened again: the phone's copy needs a few seconds to be free (js/oot-offline.js), as when a person comes back later.
  const fresh = async () => { await k.goto('about:blank'); await k.waitForTimeout(6000); await k.goto(server.origin + '/?accounts=1'); await k.waitForSelector('#tb-sets', { state: 'visible', timeout: 20000 }); await k.waitForFunction(() => window.firebase && (window.library || []).length > 30 && (window.sets || []).some((s) => s.name === 'Thirty at the Pier'), null, { timeout: 20000 }); await k.evaluate(count); };
  const left = '20 songs not set to scroll yet';
  await fresh();
  await openSet(k, BIG); await said(k, left);
  const first = await reads();
  await J.openTab(k, 'songs', '#library-list'); await J.openTab(k, 'sets', '#sll .expanded-setlist-header'); await said(k, left); await k.waitForTimeout(500);
  const second = await reads();
  await k.click('#sll .sl-stage-need'); await k.waitForSelector('#oot-scrollset .ss-song'); await k.waitForTimeout(1500);
  const list = await reads();
  await k.click('#oot-scrollset .ss-close'); await k.click('#sll .sl-stage-need'); await k.waitForSelector('#oot-scrollset .ss-song'); await k.waitForTimeout(1000); await k.click('#oot-scrollset .ss-close');
  const list2 = await reads();
  await fresh(); await openSet(k, BIG); await said(k, left); await k.waitForTimeout(1000);
  const next = await reads();
  console.log('LYRICS READS, 30 songs (20 with lyrics): first open ' + first + ', opened again ' + second + ', the list ' + list + ', the list again ' + list2 + ', the app reopened ' + next);
  assert.equal(first, 30, 'this phone has none yet: one each');
  assert.equal(second, 0); assert.equal(list, 0, 'just asked: not asked again'); assert.equal(list2, 0);
  assert.equal(next, 0, 'the app reopened: the phone\'s own copy answers');
  // A bandmate sets one meanwhile: opening the list asks once this session, and shows it.
  await testEnv.withSecurityRulesDisabled(async (c) => { await c.firestore().doc('bands/' + bandId + '/lyrics/990001').set({ timing: { t: [0], start: 1, src: 'live', yt: '', bpm: 0, by: '1', at: 1 } }, { merge: true }); });
  await k.click('#sll .sl-stage-need'); await said(k, '19 songs not set to scroll yet');
  assert.equal(await reads(), 20, 'the 20 listed, once');
  await k.click('#oot-scrollset .ss-close');
  // Stage mode itself asks for what it plays, once while the app is open.
  await k.click('#sll .sl-stage-go'); await k.waitForSelector(SM + ' .sl'); const stage = await reads();
  await k.click(SM + ' .sm-x'); await k.waitForSelector(SM, { state: 'detached' });
  await k.click('#sll .sl-stage-go'); await k.waitForSelector(SM + ' .sl'); const stage2 = await reads();
  console.log('LYRICS READS, Stage mode: ' + stage + ', opened again ' + stage2);
  assert.equal(stage, 10, 'the 10 not asked yet'); assert.equal(stage2, 0);
  await k.click(SM + ' .sm-x');
});

test('LST6 TAP-SCREEN: gold is the line being sung, as in Practice; tap the white line or Next line; pause, Back one, Start over, Cancel; a song tapped one line late is fixed in one tap', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const u = await J.phone('LST6-kit', [], null, { viewport: { width: 412, height: 835 }, deviceScaleFactor: 2 });
  await u.ctx.addInitScript(YT_STUB); await u.page.evaluate(YT_STUB).catch(() => {});
  const k = u.page, T = '#oot-lyrtime';
  await J.startBand(u, 'Kit Lane', 'kit5@pierlane.example.test', 'Pier Lane');
  const SUNG = [10, 14, 18, 22, 26, 30, 34, 38, 42, 46];
  const WORDS = ['The harbor hums a quiet tune', 'Under a borrowed paper moon', 'Every rope is tied for night', 'And every window holds a light', 'So row me home, row me slow', 'Past the lamps along the shore', 'Leave the city far below', 'And sing me out to sea once more', 'The tide came in without a sound', 'And turned the whole wide world around'];
  await addSong(k, 'Harbor Lights', 'The Tidewater Kings', YT);
  await lyrics(k, 'Harbor Lights', '[Verse 1]\n' + WORDS.slice(0, 4).join('\n') + '\n\n[Chorus]\n' + WORDS.slice(4, 8).join('\n') + '\n\n[Verse 2]\n' + WORDS.slice(8).join('\n'));
  await songMenu(k, '.sd-lyr-time'); await k.waitForSelector(T + ' .yt-stub');
  if (await k.locator(T + ' .lt-ask-skip').count()) await k.click(T + ' .lt-ask-skip');
  const at = (t) => k.evaluate((x) => { window.__ytT = x; }, t);
  const line = (c) => k.evaluate((x) => { const e = document.querySelector('#oot-lyrtime .lt-row.' + x + ' .lt-l'); return e ? e.textContent : ''; }, c);
  const big = () => k.innerText(T + ' .lt-next'), say = () => k.innerText(T + ' .lt-help');
  const pic = async (n) => { if (process.env.TAP_SHOTS) { await k.waitForTimeout(300); await k.screenshot({ path: `${process.env.TAP_SHOTS}/${n}.png` }); } };
  const next = async (t) => { await at(t); await k.click(T + ' .lt-next'); await k.waitForTimeout(180); };
  await pic('1-before');
  assert.equal(await big(), '▶ Play the song');
  await k.click(T + ' .lt-next');
  assert.equal(await big(), '♩ Song starts'); assert.equal(await line('next'), '', 'no line to tap before beat 1');
  await next(8);
  assert.equal(await big(), 'First line ›'); assert.equal(await line('lit'), '', 'nothing is being sung yet'); assert.equal(await line('next'), WORDS[0]);
  await pic('2-first');
  await next(SUNG[0]);
  assert.equal(await line('lit'), WORDS[0]); assert.equal(await line('next'), WORDS[1]); assert.equal(await say(), 'Tap as the next line starts.');
  await at(SUNG[1]); await k.locator(T + ' .lt-row.next').click(); await k.waitForTimeout(180);   // the white line is a button too
  await next(SUNG[2]);
  assert.equal(await line('lit'), WORDS[2]);
  await pic('3-tapping');
  const room = await k.evaluate(() => { const L = document.querySelector('#oot-lyrtime .lt-list').getBoundingClientRect(); const pl = document.querySelector('#oot-lyrtime .lt-player').getBoundingClientRect(); return { rows: [...document.querySelectorAll('#oot-lyrtime .lt-row')].filter((r) => { const b = r.getBoundingClientRect(); return b.height && b.top >= L.top - 1 && b.bottom <= L.bottom + 1; }).length, h: pl.height, w: pl.width }; });
  assert.ok(room.rows >= 7, 'the lyrics have room: ' + JSON.stringify(room)); assert.ok(room.h >= 200 && room.w >= 200, 'the video keeps the size YouTube asks for');
  // Another line while it plays: nothing is marked and nothing opens.
  await k.locator(T + ' .lt-row', { hasText: WORDS[0] }).click();
  assert.match(await say(), /Tap the white line/); assert.equal(await k.locator(T + ' .lt-fix:visible').count(), 0);
  // Paused, a tap only plays.
  await k.click(T + ' .lt-play'); assert.equal(await big(), '▶ Play'); await pic('4-paused');
  await k.click(T + ' .lt-next'); assert.equal(await line('lit'), WORDS[2], 'not marked'); assert.equal(await big(), 'Next line ›');
  // One too many: Back one takes it back and rewinds.
  await next(20); assert.equal(await line('lit'), WORDS[3]);
  await k.click(T + ' .lt-back'); assert.equal(await line('lit'), WORDS[2]); assert.equal(await k.evaluate(() => window.__ytT), 17);
  // Start over asks; the pedal does nothing behind the question; Keep going plays on.
  await k.click(T + ' .lt-over'); await k.waitForSelector('#app-confirm', { state: 'visible' }); await pic('5-start-over');
  await k.keyboard.press('ArrowRight'); assert.equal(await line('lit'), WORDS[2]);
  await k.click('#app-confirm-cancel'); await k.waitForFunction(() => /^Next line/.test(document.querySelector('#oot-lyrtime .lt-next').textContent), null, { timeout: 3000 });
  await k.click(T + ' .lt-over'); await k.click('#app-confirm-ok'); await k.waitForFunction(() => /Play the song/.test(document.querySelector('#oot-lyrtime .lt-next').textContent));
  assert.equal(await k.evaluate(() => window.__ytT), 0);
  // Cancel mid-song: it asks, stops, and nothing is saved.
  await k.click(T + ' .lt-next'); await next(8); await k.click(T + ' .lt-x'); await k.click('#app-confirm-ok'); await k.waitForSelector(T, { state: 'detached' });
  // Now every line one late, as the old screen invited: tapped when the line after it started.
  await songMenu(k, '.sd-lyr-time'); await k.waitForSelector(T + ' .yt-stub'); if (await k.locator(T + ' .lt-ask-skip').count()) await k.click(T + ' .lt-ask-skip');
  await k.click(T + ' .lt-next'); await next(6); for (const t of SUNG.slice(1).concat(50)) await next(t);
  assert.equal(await say(), 'Every line has a time. Check it, then save.'); await k.waitForTimeout(700); await pic('6-done');
  await k.locator(T + ' .lt-row', { hasText: WORDS[8] }).click(); await pic('7-fix'); { const row = await k.innerText(T + ' .lt-row.sel .lt-t'); assert.ok((await k.innerText(T + ' .lt-fix-say')).endsWith(row.split('\n')[0]), 'the same time in both places: ' + row); } await k.click(T + ' .lt-fix-done');
  await k.click(T + ' .lt-save'); await k.waitForSelector(T, { state: 'detached' });
  await songMenu(k, '.sd-lyr-play'); await k.waitForSelector('#oot-playalong .yt-stub'); await k.click('#oot-playalong .pa-play');
  // PRACTICE-TOP (request 499): the words start at the top, not halfway down; the gold line stays in the top half.
  const from = (sel) => k.evaluate((x) => { const L = document.querySelector('#oot-playalong .pa-list').getBoundingClientRect(), e = document.querySelector(x).getBoundingClientRect(); return [e.top - L.top, L.height]; }, sel);
  await pic('8-practice-start'); assert.ok((await from('#oot-playalong .pa-part'))[0] < 24, 'the first part starts at the top');
  const gold = async (t, w) => { await at(t); await k.waitForFunction((x) => ((document.querySelector('#oot-playalong .cur') || {}).textContent || '').includes(x), w, { timeout: 6000 }); };
  await gold(19, WORDS[1]);   // the singer is on line 3
  await gold(47, WORDS[8]); await k.waitForTimeout(900); { const [y, h] = await from('#oot-playalong .cur'); assert.ok(y > 0 && y < h / 2, 'the gold line is in the top half: ' + y + ' of ' + h); }
  await gold(19, WORDS[1]);
  await k.click('#oot-playalong .pa-off'); await k.click('#oot-playalong .pa-line'); await gold(19, WORDS[2]); await pic('9-one-line');
  await k.click('#oot-playalong .pa-move-save'); await waitForToast(k, (t) => t.text.startsWith('Saved. The words moved'));
  for (const i of [0, 4, 9]) await gold(SUNG[i] + 1, WORDS[i]);
  // Landscape: two columns, the lyrics beside the video.
  await k.click('#oot-playalong .pa-x'); await k.waitForSelector('#oot-playalong', { state: 'detached' });
  if (await k.locator('.song-menu .songs-sheet-x').count()) await k.click('.song-menu .songs-sheet-x');
  await songMenu(k, '.sd-lyr-time'); await k.waitForSelector(T + ' .yt-stub');
  assert.equal(await k.innerText(T + ' .lt-already'), '✓ Already set to scroll'); assert.equal(await k.innerText(T + ' .lt-x'), '✕ Close');
  assert.equal(await k.locator(T + ' .lt-ask').count(), 0, 'its tempo was skipped once: not asked again'); assert.equal(await k.isVisible(T + ' .lt-save'), false, 'nothing to save');
  await k.waitForTimeout(200); await pic('12-already');
  await k.click(T + ' .lt-over'); await k.click('#app-confirm-ok'); await k.waitForSelector(T + ' .lt-next', { state: 'visible' });
  await k.click(T + ' .lt-next'); await next(8); await next(10);
  await k.setViewportSize({ width: 860, height: 390 }); await pic('10-landscape');
  assert.equal(await k.evaluate(() => { const a = document.querySelector('#oot-lyrtime .lt-player').getBoundingClientRect(), b = document.querySelector('#oot-lyrtime .lt-list').getBoundingClientRect(), c = document.querySelector('#oot-lyrtime .lt-next').getBoundingClientRect(); return a.right <= b.left + 1 && a.height >= 200 && b.height > 100 && c.bottom <= innerHeight; }), true);
  await k.setViewportSize({ width: 360, height: 720 }); await pic('11-small');
  await u.ctx.close();
});
