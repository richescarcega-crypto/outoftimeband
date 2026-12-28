// FIND-ANYTHING (the bandleader, Dec 25: "where do i find the Stage Mode thing...i looked in setlist, songs home help
// menu, then thought, we need a search function, so i could type in a word like Stage, and id get a list of tappable
// options, including take me there.").
// Kit leads Copper Lane (a fictional band); Rue plays bass and joins with Kit's invite link on her own phone. Kit adds
// two songs, next month's gig and its setlist through the app, and sends it. Then Rue, a musician with no shortcuts:
//   FIND1 Home ⋮ → Find anything (the box at the top) → the empty box suggests searches → "stage" lists Stage mode, Stage
//         setlist and On stage (quiet alerts) with where each lives, and the lesson about it → Take me there opens
//         Stage mode on the next gig's setlist. "lyrics" → Take me there lands on Songs with a one-line hint, and the
//         song she opens shows its Lyrics ringed. "alerts" → Take me there opens her notification settings; "on stage"
//         rings the On stage row. "harbor" finds the song under In your band and opens it.
//   FIND2 role-aware: Rue sees Publish and Invite only as "Bandleader only" (no Take me there); Kit, on his phone, gets
//         Take me there for both. A search with no match says so kindly and offers Send feedback, filled in.
//   FIND3 Help: Help keeps its one search box, and typing "stage" there lists Stage mode (where it lives, Take me there)
//         above the lessons; Take me there opens it. The phone's Back closes Find.
//   FIND4 no signal: with Rue's phone offline, Find still lists everything and Take me there still opens Stage mode.
// Shortcuts a musician can't take (named, per CLAUDE.md): emulator accounts and the test build (`?accounts=1`); no signal
// is Playwright's offline switch on Rue's browser (a phone in a basement venue); the phone's Back is page.goBack();
// screenshots switch the theme with toggleDarkMode (page.evaluate), and the proposal pictures (OOT_FIND_SHOTS only) set
// window.OOT_FIND_IN_TAB_MENUS and draw a mock magnifier in Home's header with page.evaluate: neither is shipped.
// Kit's part (songs, gig, setlist, publish) is done through the app's screens, not seeded.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, openHomeMenu } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const SHOTS = process.env.OOT_FIND_SHOTS || '';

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

function friday() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  return { months: 1, day: d.getDate() + 7 };
}
async function addSong(page, title, artist) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-artist-edit', artist);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
async function setlistMenu(page, name, label) {
  await J.openTab(page, 'sets', '#sll .slc');
  const card = page.locator('#sll .slc', { hasText: name }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  if (label === 'Stage mode') return page.locator('#sll .sl-stage-go').first().click();   // its own button, under the setlist's title
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn', { hasText: label }).first().click();
}
async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const mode of ['dark', 'light']) {
    await page.evaluate((m) => { if (document.body.classList.contains('light') !== (m === 'light')) window.toggleDarkMode(); }, mode);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + mode + '.png') });
  }
  await page.evaluate(() => { if (document.body.classList.contains('light')) window.toggleDarkMode(); });
}
/** Home ⋮ → the Find anything box at the top, as a person taps it. */
async function openFind(page) {
  // FIND-BACK (CLOSE-BACK-ALL): closing what Take me there opened brings Find back, with its words; start again from there.
  // (It comes back a moment after that screen closes: let that moment pass first; read-only.)
  await page.waitForFunction(() => !(window.OOT_BACK && OOT_BACK.returning && OOT_BACK.returning()), null, { timeout: 3000 }).catch(() => {});
  if (await page.locator('#oot-find #fnd-input').count()) { await page.fill('#oot-find #fnd-input', ''); await page.focus('#oot-find #fnd-input'); return; }
  await J.openTab(page, 'home', '#home-menu-btn');
  await openHomeMenu(page);
  const entry = page.locator('#home-action-sheet .oot-find-entry');
  assert.equal(await entry.count(), 1, 'Find anything is in Home ⋮');
  // It's the first thing in the sheet under the header, above Help.
  assert.ok(await page.$eval('#home-action-sheet', (s) => { const e = s.querySelector('.oot-find-entry'), h = s.querySelector('.hm-group'); return !!(e && h && (e.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING)); }), 'above the Help group');
  await entry.click();
  await page.waitForSelector('#oot-find #fnd-input');
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'fnd-input');
}
async function search(page, q) {
  await page.fill('#oot-find #fnd-input', q);
  await page.waitForTimeout(80);
}
const featureNames = (page) => page.$$eval('#oot-find .fnd-res:not(.fnd-lo) .fnd-name', (els) => els.map((e) => e.textContent));
const featureCard = (page, name) => page.locator('#oot-find .fnd-res:not(.fnd-lo)', { has: page.locator('.fnd-name', { hasText: new RegExp('^' + name.replace(/[()]/g, '\\$&') + '$') }) });

let kit, rue;
test('FIND1 a musician types "stage", "lyrics", "alerts" and a song name, and Take me there opens each one', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  kit = await J.phone('FIND-kit');
  await J.startBand(kit, 'Kit Lane', 'kit@copperlane.example.test', 'Copper Lane');
  rue = await J.phone('FIND-rue');
  await J.join(rue, await J.inviteLink(kit.page), 'Rue Park', 'rue@copperlane.example.test', 'Copper Lane');

  // Kit's part, through the app: songs, next month's gig, its setlist, sent to the band.
  await J.openTab(kit.page, 'songs', '#library-list');
  await addSong(kit.page, 'Harbor Lights', 'Mira Holt');
  await addSong(kit.page, 'Salt and Rain', 'The Fictionals');
  await J.addGig(kit.page, { months: F.months, day: F.day, name: 'Dockside Friday', venue: 'The Copper Kettle', loadin: '6', settime: '8' });
  await J.openTab(kit.page, 'sets', '#setlists-menu-btn');
  await kit.page.click('#setlists-menu-btn');
  await kit.page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await kit.page.fill('#r636-setlist-name', 'Dockside Set');
  const opt = await kit.page.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Dockside Friday/.test(x[1])));
  await kit.page.selectOption('#r636-setlist-gig', opt[0]);
  await kit.page.click('#r636-create-save');
  await waitForToast(kit.page, (t) => t.text === 'Linked setlist created');
  await kit.page.click('#r639-empty-add-songs');
  await kit.page.waitForSelector('#song-picker', { state: 'visible' });
  for (const t of ['Harbor Lights', 'Salt and Rain']) await kit.page.locator('#picker-list > div', { hasText: t }).first().click();
  await kit.page.click('#song-picker button[onclick="addPickedSongs()"]');
  await kit.page.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 2, null, { timeout: 15000 });
  await kit.page.click('.setlist-edit-x-r886');
  await setlistMenu(kit.page, 'Dockside Set', 'Publish for the gig');
  await kit.page.click('#oot-pub .pub-save');
  await waitForToast(kit.page, (t) => /^Published revision 1/.test(t.text));

  const p = rue.page;
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForFunction(() => (window.sets || []).some((s) => s.name === 'Dockside Set') && (window.library || []).length === 2, null, { timeout: 15000 });
  if (SHOTS) { await openHomeMenu(p); await shot(p, 'home-menu-entry'); await J.closeSheet(p); }

  // The empty box suggests common searches; a suggestion fills the box.
  await openFind(p);
  const chips = await p.$$eval('#oot-find .fnd-chip', (b) => b.map((x) => x.textContent));
  assert.ok(chips.includes('Stage mode') && chips.includes('Lyrics') && chips.includes('Alerts'), 'suggestions: ' + chips);
  await shot(p, 'find-empty');

  // "stage": the three stage things, each with where it lives, and the lesson about it.
  await search(p, 'stage');
  const names = await featureNames(p);
  for (const n of ['Stage mode', 'Printable setlist: print or phone copy', 'On stage (quiet alerts)', 'Stage settings: click, count-in, text size, pedal']) assert.ok(names.includes(n), n + ' in ' + names);
  assert.equal(names[0], 'Stage mode');
  assert.equal(await featureCard(p, 'Stage mode').locator('.fnd-where').innerText(), 'Setlists → a setlist → Stage');
  assert.equal(await featureCard(p, 'On stage (quiet alerts)').locator('.fnd-where').innerText(), 'Home → ⋮ → My notifications → On stage');
  assert.equal(await featureCard(p, 'Printable setlist: print or phone copy').locator('.fnd-how').count(), 1, 'Show me how where a lesson exists');
  // The lesson about it is its card's Show me how, and is not listed a second time under Lessons (FIND-RETURN).
  assert.ok(!(await p.$$eval('#oot-find .fnd-lesson b', (b) => b.map((x) => x.textContent))).includes('Print or share a setlist'), 'the lesson about it, once (on its card)');
  assert.ok((await p.innerText('#oot-find .fnd-body')).includes('In your band') === false, 'no band item is called stage');
  await shot(p, 'find-stage');
  await featureCard(p, 'Stage mode').locator('.fnd-go').click();
  await p.waitForSelector('#oot-stagemode');
  assert.equal(await p.locator('#oot-find').count(), 0, 'Find closed');
  assert.equal(await p.innerText('#oot-stagemode .sm-title'), 'Harbor Lights', 'Stage mode on the next gig\'s setlist');
  assert.ok(await p.locator('#sc-sets.on').count(), 'behind it: Setlists, where Stage mode lives');
  await p.click('#oot-stagemode .sm-x');
  await p.waitForSelector('#oot-stagemode', { state: 'detached' });
  assert.equal(await p.locator('#sll .expanded-setlist-header', { hasText: 'Dockside Set' }).count(), 1, 'the setlist is open underneath');

  // "lyrics": Songs with a one-line hint; the song she opens has its Lyrics ringed.
  await openFind(p);
  await search(p, 'lyrics');
  assert.equal((await featureNames(p))[0], 'Song lyrics');
  assert.equal(await featureCard(p, 'Song lyrics').locator('.fnd-where').innerText(), 'Songs → a song → ⋮ → Add lyrics or Edit lyrics');
  await featureCard(p, 'Song lyrics').locator('.fnd-go').click();
  await waitForToast(p, (t) => /Tap a song, and its lyrics show here/.test(t.text));
  await p.waitForSelector('#sc-songs.on');
  await p.locator('#library-list .song-lib-card', { hasText: 'Harbor Lights' }).first().click();
  await p.waitForSelector('.song-menu .sd-lyr-item.oot-find-spot', { timeout: 6000 });
  assert.ok(await p.isVisible('.song-menu .oot-find-spot'), 'its ⋮ is open with the lyrics ringed, in view');
  await p.click('.song-menu .songs-sheet-x');
  await p.locator('#song-info-modal.on [aria-label="Close song details"]').first().click();

  // "alerts": her notification settings; "on stage" rings the On stage row.
  await openFind(p);
  await search(p, 'alerts');
  assert.equal((await featureNames(p))[0], 'Alerts and notification settings');
  await featureCard(p, 'Alerts and notification settings').locator('.fnd-go').click();
  await p.waitForSelector('#oot-prefs .np-stage-state', { state: 'visible' });
  await p.locator('#oot-prefs .oot-close, #oot-prefs [aria-label^="Close"]').first().click();
  await p.waitForFunction(() => { const o = document.getElementById('oot-prefs'); return !o || !o.offsetParent; });
  await openFind(p);
  await search(p, 'on stage');
  await featureCard(p, 'On stage (quiet alerts)').locator('.fnd-go').click();
  await p.waitForSelector('#oot-prefs .np-stage-state.oot-find-spot', { timeout: 6000 });
  await p.locator('#oot-prefs .oot-close, #oot-prefs [aria-label^="Close"]').first().click();

  // In your band: a song by name opens Song details.
  await openFind(p);
  await search(p, 'harbor');
  assert.equal((await featureNames(p)).length, 0);
  assert.match(await p.innerText('#oot-find .fnd-body'), /In your band\s*Songs\s*📀?\s*Harbor Lights/);
  await shot(p, 'find-inyourband');
  await p.locator('#oot-find .fnd-song', { hasText: 'Harbor Lights' }).click();
  await p.waitForSelector('#song-info-modal.on');
  assert.match(await p.innerText('#song-info-modal.on'), /Harbor Lights/);
  await p.locator('#song-info-modal.on [aria-label="Close song details"]').first().click();
});

test('FIND2 leader-only actions show to a musician as Bandleader only; the bandleader gets Take me there; no match offers feedback', { timeout: 180000 }, async () => {
  const p = rue.page;
  await openFind(p);
  await search(p, 'publish');
  assert.equal(await p.locator('#oot-find .fnd-res:not(.fnd-lo)', { hasText: 'Publish the setlist' }).count(), 0, 'not a feature Rue can use');
  const lo = p.locator('#oot-find .fnd-res.fnd-lo', { hasText: 'Publish the setlist for the gig' });
  assert.equal(await lo.count(), 1);
  assert.equal(await lo.locator('.fnd-go').count(), 0, 'no Take me there');
  assert.equal(await lo.locator('.fnd-pill').innerText(), 'Bandleader only');
  await shot(p, 'find-member-leaderonly');
  await search(p, 'invite');
  assert.equal(await p.locator('#oot-find .fnd-go[data-f="invite"]').count(), 0);
  assert.equal(await p.locator('#oot-find .fnd-res.fnd-lo[data-f="invite"]').count(), 1);
  // No match: said kindly, with Send feedback filled in.
  await search(p, 'zzqx karaoke machine');
  assert.match(await p.innerText('#oot-find .fnd-none'), /Nothing matches “zzqx karaoke machine” yet\.\s*Try another word/);
  assert.equal(await p.locator('#oot-find .fnd-res[data-f="song-lyrics"] .fnd-go').count(), 1, 'Closest matches: Song lyrics ("karaoke")');
  await shot(p, 'find-noresult');
  await p.click('#oot-find .fnd-fb');
  await p.waitForSelector('#oot-fb .fb-text');
  assert.equal(await p.inputValue('#oot-fb .fb-text'), 'I couldn’t find: zzqx karaoke machine');
  await p.click('#oot-fb .fb-x');

  // Kit, the bandleader: Publish and Invite are features with Take me there; Take me there on Invite opens the invite sheet.
  const k = kit.page;
  await openFind(k);
  await search(k, 'publish');
  assert.equal(await k.locator('#oot-find .fnd-go[data-f="publish"]').count(), 1);
  assert.equal(await k.locator('#oot-find .fnd-lo').count(), 0);
  await search(k, 'invite');
  await k.click('#oot-find .fnd-go[data-f="invite"]');
  await k.waitForSelector('#oot-invite .inv-card', { state: 'visible' });
  assert.equal(await k.locator('#band-roster-action-backdrop').count(), 0, 'the Mates ⋮ it went through is gone');
  await k.click('#oot-invite .inv-close');
  // Stage settings opens straight from Find (no setlist needed).
  await openFind(k);
  await search(k, 'count-in');
  assert.equal((await featureNames(k))[0], 'Stage settings: click, count-in, text size, pedal');
  await k.click('#oot-find .fnd-go[data-f="stage-settings"]');
  await k.waitForSelector('#oot-stageset', { state: 'visible' });
  await k.click('#oot-stageset .ss-done');
  // "move a gig" points at Edit gig (Send a gig change has no date): the gig's menu is up, and Edit gig opens on the date.
  await openFind(k);
  await search(k, 'move a gig');
  assert.equal((await featureNames(k))[0], 'Move a gig to another day');
  await k.click('#oot-find .fnd-go[data-f="move-gig"]');
  const edit = k.locator('.oot-action-backdrop .oot-find-spot');
  await edit.waitFor({ state: 'visible' });
  assert.match(await edit.innerText(), /Edit gig/);
  await shot(k, 'find-move-gig');
  await edit.click();
  await k.waitForFunction(() => (document.getElementById('gd-title') || {}).textContent === 'Edit gig');
  assert.match(await k.innerText('#gig-detail-modal'), /(^|\n)\s*Date/i, 'the gig form has its date');
});

test('FIND3 Help keeps one search box, and it finds features too: "stage" lists Stage mode with Take me there, plus the lessons', { timeout: 120000 }, async () => {
  const p = rue.page;
  await J.openTab(p, 'home', '#home-menu-btn');
  await openHomeMenu(p);
  await p.click('#home-action-sheet .hm-help');
  await p.waitForSelector('#oot-help #hlp-find-input');
  // The bandleader, Dec 25: "you added a second search bar get rid of that second one". One search on Help.
  assert.equal(await p.locator('#oot-help input').count(), 1, 'Help has exactly one search input');
  assert.equal(await p.locator('#oot-help input[type="search"]').count(), 1);
  assert.equal(await p.locator('#oot-help .oot-find-entry, #oot-help .hlp-findall').count(), 0, 'no second entry point to search');
  assert.ok(await p.locator('#oot-help .hlp-feats').isHidden(), 'nothing extra before typing');
  await p.fill('#oot-help #hlp-find-input', 'stage');
  await p.waitForTimeout(80);
  const feats = await p.$$eval('#oot-help .hlp-feats .hlp-ff:not(.hlp-ff-lo) .hlp-ff-n', (els) => els.map((e) => e.textContent));
  assert.equal(feats[0], 'Stage mode', 'the feature first: ' + feats);
  const card = p.locator('#oot-help .hlp-ff[data-f="stage-mode"]');
  assert.equal(await card.locator('.hlp-ff-w').innerText(), 'Setlists → a setlist → Stage');
  const lessons = await p.$$eval('#oot-help .hlp-topic:not([hidden]) .hlp-item:not([hidden]) b', (els) => els.filter((e) => e.offsetParent).map((e) => e.textContent));
  assert.ok(lessons.includes('Print or share a setlist'), 'and the lessons, in the same list: ' + lessons);
  assert.ok(await p.locator('#oot-help .hlp-nofind').isHidden());
  await shot(p, 'help-search-stage');
  await card.locator('.hlp-ff-go').click();
  await p.waitForSelector('#oot-stagemode');
  assert.equal(await p.locator('#oot-help').count(), 0, 'Help closed');
  assert.equal(await p.innerText('#oot-stagemode .sm-title'), 'Harbor Lights', 'Stage mode on the next gig\'s setlist');
  await p.click('#oot-stagemode .sm-x');
  await p.waitForSelector('#oot-stagemode', { state: 'detached' });
  // The phone's Back closes Find and stays in the app (Playwright's goBack is the history step Android's Back takes).
  await J.openTab(p, 'home', '#home-menu-btn');
  await openFind(p);
  await p.goBack({ waitUntil: 'commit' }).catch(() => {});
  await p.waitForSelector('#oot-find', { state: 'detached', timeout: 5000 });
  assert.ok(await p.locator('#tb-home').isVisible(), 'still in the app');
});

test('FIND4 with no signal, Find still lists everything and Take me there still opens Stage mode', { timeout: 120000 }, async () => {
  const p = rue.page;
  await rue.ctx.setOffline(true);
  try {
    assert.equal(await p.evaluate(() => navigator.onLine), false, 'the phone is offline');
    await openFind(p);
    await search(p, 'stage');
    assert.ok((await featureNames(p)).includes('Stage mode'));
    await search(p, 'dockside');
    assert.equal(await p.locator('#oot-find .fnd-setlist', { hasText: 'Dockside Set' }).count(), 1, 'the setlist, from what the phone has');
    assert.equal(await p.locator('#oot-find .fnd-event', { hasText: 'Dockside Friday' }).count(), 1, 'the gig');
    await search(p, 'stage');
    await featureCard(p, 'Stage mode').locator('.fnd-go').click();
    await p.waitForSelector('#oot-stagemode');
    assert.equal(await p.innerText('#oot-stagemode .sm-title'), 'Harbor Lights');
    await p.click('#oot-stagemode .sm-x');
  } finally {
    await rue.ctx.setOffline(false);
  }

  // Proposal pictures only (not shipped): Find anything at the top of every tab's ⋮, and a magnifier in Home's header.
  if (SHOTS) {
    await J.openTab(p, 'sets', '#setlists-menu-btn');
    await p.click('#setlists-menu-btn'); await p.waitForSelector('#setlists-action-sheet');
    await shot(p, 'proposal-tabmenu-before'); await J.closeSheet(p);
    await p.evaluate(() => { window.OOT_FIND_IN_TAB_MENUS = true; });
    await p.click('#setlists-menu-btn'); await p.waitForSelector('#setlists-action-sheet .oot-find-entry');
    await shot(p, 'proposal-tabmenu-after'); await J.closeSheet(p);
    await p.evaluate(() => { window.OOT_FIND_IN_TAB_MENUS = false; });
    await J.openTab(p, 'home', '#home-menu-btn');
    await shot(p, 'proposal-homeheader-before');
    await p.evaluate(() => {
      const m = document.getElementById('home-menu-btn'), cs = getComputedStyle(m), b = document.createElement('button');
      b.id = 'mock-find-btn'; b.setAttribute('aria-label', 'Find anything'); b.textContent = '🔎';
      for (const k of ['width', 'height', 'borderRadius', 'border', 'background', 'color', 'boxShadow', 'display', 'alignItems', 'justifyContent', 'padding', 'flexShrink', 'backdropFilter']) b.style[k] = cs[k];
      b.style.fontSize = '18px'; b.style.marginRight = '8px';
      m.parentNode.insertBefore(b, m);
    });
    await shot(p, 'proposal-homeheader-after');
    await p.evaluate(() => document.getElementById('mock-find-btn').remove());
  }
});
