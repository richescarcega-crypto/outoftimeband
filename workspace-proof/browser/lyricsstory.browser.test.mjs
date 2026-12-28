// The whole lyrics story, as a band does it (the bandleader, Dec 27; request 487: "the tap along timing should have been
// something that you set up for each song so that when you pull it into a set list to use in stage mode it scrolls").
//   LST1 Kit adds a new song, pastes its lyrics, sets them to scroll, practices it, adds it to a setlist from the song page.
//        The setlist shows Stage mode under its title with "For gig night." and how many songs still need their lyrics set
//        to scroll; songs with no lyrics, and an instrumental, aren't counted; the count lists them, each goes to its own
//        setup, and the count goes down. A line added to a song that was done counts it again. An empty setlist has no button.
//   LST2 Rosa, a guest on her own phone: the same button, no count; Stage mode opens on the lyrics Kit set, and they scroll.
//        With no signal: "For gig night." only, and the button still opens Stage mode. How lyrics work in her words.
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
  for (const t of at) { await page.evaluate((x) => { window.__ytT = x; }, t); await page.click('#oot-lyrtime .lt-next'); }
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
const fits = async (page) => {
  for (const w of [412, 360]) {
    await page.setViewportSize({ width: w, height: 915 }); await page.waitForTimeout(250);
    const m = await page.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom, b.height]; };
      return { go: r('#sll .sl-stage-go'), say: r('#sll .sl-stage-say'), head: r('#sll .expanded-setlist-header'), ttl: r('#sll .setlist-expanded-kebab'), side: document.documentElement.scrollWidth <= innerWidth + 1,
        tap: [0, 1, 2].map((i) => { const b = document.querySelector('#sll .sl-stage-go').getBoundingClientRect(), y = i === 0 ? b.top - 7 : i === 1 ? b.top + b.height / 2 : b.bottom + 7; const e = document.elementFromPoint(b.left + b.width / 2, y); return !!(e && e.closest('.sl-stage-go')); }) }; });
    assert.ok(m.side, 'no sideways scroll at ' + w);
    assert.ok(m.go[4] <= 30, 'the button is small in the header at ' + w + ': ' + m.go[4]);   // the bandleader, Dec 28: "way too big"
    assert.deepEqual(m.tap, [true, true, true], 'still 44 px to tap at ' + w);
    assert.ok(m.say[4] <= 30, 'the words stay on one line at ' + w + ': ' + m.say[4]);
    assert.ok(m.go[0] >= m.head[0] && m.go[1] <= m.say[0] && m.say[1] <= m.head[1] + 1 && m.say[3] <= m.head[3] + 1, 'button and words side by side, inside the header at ' + w + ': ' + JSON.stringify(m));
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
  await openSet(k, SET); await said(k, 'For gig night.');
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
  await said(k, 'For gig night.');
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
  assert.equal(await r.innerText('#sll .sl-stage-say'), 'For gig night.');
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
  await said(k, 'For gig night.');
  await k.click('#sll .sl-stage-go'); await k.waitForSelector(SM + ' .sl', { timeout: 15000 });
  assert.match(await k.innerText(SM), /The harbor hums a quiet tune/);
  await k.click(SM + ' .sm-x'); await kit.ctx.setOffline(false);
  await said(k, '1 song not set to scroll yet');
});
