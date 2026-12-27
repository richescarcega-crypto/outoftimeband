// SAFE-TEXT (Dec 22): whatever a bandmate saves, other phones show it as text and never run it.
// Kit (bandleader) builds a band from nothing in the app: a song, a gig and a rehearsal. Rue joins as a musician.
// Then Rue does what a hostile bandmate could do from their own phone: using their own sign-in and the app's own
// database connection, they copy every record they're allowed to write, adding markup that would run code
// (an <img onerror>, quotes that break out of attributes). The database rules decide what gets saved.
// Kit then walks the app; any markup that runs is recorded, with the record and field it came from.
// Shortcuts a customer can't take, named:
// - Rue's writes go through page.evaluate on Rue's own page (an attacker's console). They use only Rue's sign-in,
//   so the database rules still apply.
// - Kit's page gets one recorder function through addInitScript. It only records calls and changes nothing else.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, gigMenu } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);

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

/** Rue's hostile copies: every string a person would read gets markup that calls __xh(n) if it ever runs as HTML. */
// The blackout Rue saves is two weeks out unless that is the gig's or the rehearsal's day (it was on Dec 25, 2026: the
// gig is the second Friday of next month, Jan 8, and the blackout's card came first in that day's list, so "open the gig"
// opened the blackout). It moves a day at a time until it is clear of both.
async function hostileCopies(page, collections, F) {
  return page.evaluate(async ([cols, gigMonths, gigDay]) => {
    const fields = [], saved = [], refused = [];
    const SKIP = /^(id|uid|by|byUid|createdBy|type|status|role|date|start|end|endDate|startDate|time|createdAt|updatedAt|at|ts|eventId|songId|setlistId|gigId|bandId|memberId|order|v|rev|version)$/i;
    const mark = (val, where) => { fields.push(where); const n = fields.length - 1; return val + '"\'><img src=x onerror=__xh(' + n + ')>'; };
    function poison(o, where) {
      if (Array.isArray(o)) return o.map((x, i) => poison(x, where + '[' + i + ']'));
      if (o && typeof o === 'object') { const r = {}; for (const k of Object.keys(o)) r[k] = SKIP.test(k) ? o[k] : poison(o[k], where + '.' + k); return r; }
      if (typeof o === 'string' && /[a-z]{2}/i.test(o) && !/^https?:/.test(o) && !/^\d/.test(o)) return mark(o, where);
      return o;
    }
    for (const c of cols) {
      let snap; try { snap = await window._ootBandScopedCollection(c).get(); } catch (e) { refused.push(c + ' (read)'); continue; }
      for (const d of snap.docs) {
        const id = /^\d+$/.test(d.id) ? String(Number(d.id) + 7) : d.id + 'x';
        const data = poison(Object.assign({}, d.data(), d.data().id !== undefined ? { id: /^\d+$/.test(String(d.data().id)) ? Number(d.data().id) + 7 : id } : {}), c);
        // First edit the real record in place (what the band already looks at); if the rules refuse, add a copy.
        try { await window._ootBandScopedCollection(c).doc(d.id).set(poison(d.data(), c)); saved.push(c + '/' + d.id + ' (edited)'); }
        catch (e0) {
          try { await window._ootBandScopedCollection(c).doc(id).set(data); saved.push(c + '/' + id); }
          catch (e) { refused.push(c + '/' + id); }
        }
      }
    }
    // Records a musician starts themselves (none exist yet to copy): their own name and colour, a song suggestion,
    // an important date, a rehearsal proposal and a busy date, all written as the app would but with markup in.
    const band = window._ootBandScopedCollection('library').parent, me = String(window.ME), today = new Date();
    const ymd = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
    const local = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const gigAt = new Date(today.getFullYear(), today.getMonth() + gigMonths, gigDay), busyDays = [local(gigAt), local(new Date(gigAt.getFullYear(), gigAt.getMonth(), gigAt.getDate() + 1))];
    // Days of their own, off the gig and the rehearsal: an important date 12 days out landed on the gig's Friday on some
    // dates (Dec 27 → Jan 8), so the day's sheet listed it first and the walk opened its editor instead of the gig.
    const taken = (n) => busyDays.includes(ymd(n)) || busyDays.includes(local(new Date(today.getFullYear(), today.getMonth(), today.getDate() + n)));
    let away = 14; while (taken(away)) away++;
    let marked = 12; while (taken(marked) || marked === away) marked++;
    let voteOn = 9; while ([voteOn, voteOn + 1].some((n) => taken(n) || n === away || n === marked)) voteOn++;
    const own = [
      ['members/' + me, 'update', { name: mark('Rue Park', 'members.name'), inst: mark('Bass', 'members.inst') }],
      // A colour that isn't a colour is refused by the band's rules (roster hardening, Dec 22); written on its own so
      // the name and instrument above are still saved and checked.
      ['members/' + me + '#color', 'update', { color: '#4a9eff;"><img src=x onerror=__xh(' + (fields.push('members.color') - 1) + ')>' }],
      ['suggestions/sug' + Date.now(), 'set', { title: mark('Night Ferry', 'suggestions.title'), artist: mark('June Vale', 'suggestions.artist'), note: mark('Good opener', 'suggestions.note'), by: me, byName: mark('Rue Park', 'suggestions.byName'), createdAt: Date.now(), yes: [me], no: [], status: 'open' }],
      ['importantDates/d' + Date.now(), 'set', { title: mark('Rue birthday', 'importantDates.title'), date: ymd(marked), note: mark('Cake after', 'importantDates.note') }],
      ['proposals/p' + Date.now(), 'set', { id: 'p' + Date.now(), type: 'rehearsal', title: mark('Extra run', 'proposals.title'), location: mark('Rue garage', 'proposals.location'), notes: mark('Bring cables', 'proposals.notes'), options: [{ date: ymd(voteOn), start: '19:00', end: '21:00' }, { date: ymd(voteOn + 1), start: '19:00', end: '21:00' }], votes: { [me]: {} }, responses: { [me]: 'yes' }, expectedResponderIds: [], date: ymd(voteOn), status: 'open', proposedBy: me, proposedAt: Date.now(), reminderState: {} }],
      ['events/' + (Date.now() + 99), 'set', { id: Date.now() + 99, type: 'blackout', title: mark('Rue away', 'events.blackout.title'), note: mark('Family trip', 'events.blackout.note'), date: ymd(away), memberId: me, scope: 'member', updatedBy: me, onBehalf: false }]
    ];
    for (const [path, how, data] of own) {
      try { const [c, id] = path.split('#')[0].split('/'); await band.collection(c).doc(id)[how](data); saved.push(path); } catch (e) { refused.push(path + ' (' + String(e.code || e.message).slice(0, 40) + ')'); }
    }
    return { fields, saved, refused };
  }, [collections, F.months, F.day]);
}

test('SAFE1 markup a bandmate saves never runs on the leader\'s phone: Home, Calendar, gig and rehearsal, Songs, song page, Setlists, Mates, Chat', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  const kit = await J.phone('SAFE1-kit');
  await kit.page.addInitScript(() => { window.__xhits = []; window.__xh = (n) => { window.__xhits.push(n); }; });   // shortcut: recorder (named above)
  await J.startBand(kit, 'Kit Lane', 'kit@copperlane.example.test', 'Copper Lane');
  const rue = await J.phone('SAFE1-rue');
  await J.join(rue, await J.inviteLink(kit.page), 'Rue Park', 'rue@copperlane.example.test', 'Copper Lane');

  await J.openTab(kit.page, 'songs', '#library-list');
  await addSong(kit.page, 'Harbor Lights', 'Mira Holt');
  await J.addGig(kit.page, { months: F.months, day: F.day, name: 'Dockside Friday', venue: 'The Copper Kettle', street: '12 Wharf Road', city: 'Bayport', settime: '8', notes: 'Park behind the kitchen' });
  await J.addRehearsal(kit.page, { months: F.months, day: F.day + 1, title: 'Run the set', loc: 'Rue garage', start: '7', focus: 'Harbor Lights' });

  const r = await hostileCopies(rue.page, ['events', 'library', 'songdetails', 'gigdetails', 'agendas', 'setlists', 'proposals', 'suggestions', 'importantDates', 'busy', 'venues', 'contacts', 'members'], F);
  console.log('# saved by a musician:', r.saved.join(', '));
  console.log('# refused by the rules:', r.refused.join(', '));
  assert.ok(r.saved.includes('members/' + (await rue.page.evaluate(() => String(window.ME)))), 'the musician\'s own name and instrument were saved (and are checked below)');
  assert.ok(r.refused.some((x) => /#color/.test(x)), 'a colour with markup in it is refused');
  assert.ok(r.saved.some((p) => p.startsWith('library/')), 'a musician can add songs (the main path)');

  // Rue also posts in the band chat (as any musician would), so her name shows beside a message.
  await J.openBandChat(rue.page); await rue.page.fill('#cin', 'See you Friday'); await rue.page.click('#send-btn'); await rue.page.waitForTimeout(800);

  // Kit walks the app.
  await kit.page.reload(); await J.homeShows(kit.page, 'Copper Lane'); await kit.page.waitForTimeout(1500);
  if (process.env.OOT_SAFE_SHOT) await kit.page.screenshot({ path: process.env.OOT_SAFE_SHOT.replace('.png', '-home.png') });
  const visits = [];
  const step = async (name, fn) => { try { await fn(); visits.push(name); } catch (e) { visits.push(name + ' (could not open: ' + String(e.message).split('\n')[0].slice(0, 80) + ')'); } await kit.page.waitForTimeout(600); await J.closeOverlays(kit.page).catch(() => {}); await kit.page.keyboard.press('Escape').catch(() => {});
    const x = kit.page.locator('#song-info-modal.on button[aria-label="Close song details"]'); if (await x.count()) await x.first().click().catch(() => {}); };
  await step('Calendar month', async () => { await J.openTab(kit.page, 'cal', '#sc-cal .dc'); await J.toMonth(kit.page, F.months); });
  await step('Calendar day', async () => { await kit.page.locator('#sc-cal .dc', { has: kit.page.locator('.dn', { hasText: new RegExp('^' + F.day + '$') }) }).first().click(); await kit.page.waitForTimeout(800); });
  await step('Gig details', () => J.openGig(kit.page, F));
  await step('Rehearsal details', () => J.openGig(kit.page, { months: F.months, day: F.day + 1 }));
  await step('Agenda', async () => { await J.openTab(kit.page, 'cal', '#cal-viewseg'); await kit.page.click('#cal-viewseg button[data-v="agenda"]'); await kit.page.waitForTimeout(1200); await kit.page.click('#cal-viewseg button[data-v="month"]'); });
  await step('Songs', () => J.openTab(kit.page, 'songs', '#library-list .song-lib-card'));
  await step('Song page', async () => { await kit.page.locator('#library-list .song-lib-card .song-card-title').last().click(); await kit.page.waitForTimeout(1200); });
  await step('Setlists', () => J.openTab(kit.page, 'sets', '#setlists-menu-btn'));
  await step('Mates', () => J.openTab(kit.page, 'band', '#tb-band'));
  await step('Chat', () => J.openTab(kit.page, 'chat', '#tb-chat'));
  await step('Band chat', async () => { await J.openBandChat(kit.page); await kit.page.waitForTimeout(1200); await kit.page.keyboard.press('Escape'); });
  await step('Rehearsal proposals', async () => { await J.openTab(kit.page, 'cal', '#calendar-hero'); await kit.page.click('#cal-viewbar .cal-more'); await kit.page.click('#cal-more-menu [data-k="proposals"]'); await kit.page.waitForTimeout(1500);
    if (await kit.page.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await kit.page.click('#proposals-list .r828-proposal-close-btn'); });
  await step('Song suggestions', async () => { await J.openTab(kit.page, 'songs', '#songs-menu-btn'); await kit.page.click('#songs-menu-btn'); await kit.page.locator('.ss-sugg').click(); await kit.page.waitForSelector('#oot-sugg .sg-card'); await kit.page.waitForTimeout(1200); await kit.page.click('#oot-sugg .sg-close'); });
  await step('Pay', () => J.openTab(kit.page, 'pay', '#tb-pay'));
  await step('Home', () => J.openTab(kit.page, 'home', '#home-menu-btn'));
  console.log('# visited:', visits.join(' · '));
  if (process.env.OOT_SAFE_SHOT) await kit.page.screenshot({ path: process.env.OOT_SAFE_SHOT });
  assert.deepEqual(visits.filter((v) => /could not open/.test(v)), [], 'every screen opened');

  const hits = await kit.page.evaluate(() => window.__xhits.slice());
  const ran = [...new Set(hits)].map((n) => r.fields[n]);
  assert.deepEqual(ran, [], 'markup ran on Kit\'s phone from: ' + ran.join(', '));
});

async function setlistMenu(page, name, label) {
  await J.openTab(page, 'sets', '#sll .slc');
  const card = page.locator('#sll .slc', { hasText: name }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  if (label === 'Stage mode') return page.locator('#sll .sl-stage-go').first().click();   // its own button, under the setlist's title
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn', { hasText: label }).first().click();
}

test('SAFE2 the same for the show itself: a setlist with the song, the song picker, Open show view, Stage mode and the printed gig sheet', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  const kit = await J.phone('SAFE2-kit');
  await kit.page.addInitScript(() => { window.__xhits = []; window.__xh = (n) => { window.__xhits.push(n); }; });   // shortcut: recorder (named above)
  await J.startBand(kit, 'Kit Lane', 'kit@copperlane.example.test', 'Copper Lane');
  const rue = await J.phone('SAFE2-rue');
  await J.join(rue, await J.inviteLink(kit.page), 'Rue Park', 'rue@copperlane.example.test', 'Copper Lane');
  await J.openTab(kit.page, 'songs', '#library-list');
  await addSong(kit.page, 'Harbor Lights', 'Mira Holt');
  await addSong(kit.page, 'Salt and Rain', 'June Vale');
  await J.addGig(kit.page, { months: F.months, day: F.day, name: 'Dockside Friday', venue: 'The Copper Kettle', settime: '8' });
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
  await kit.page.locator('#picker-list > div', { hasText: 'Harbor Lights' }).first().click();
  await kit.page.click('#song-picker button[onclick="addPickedSongs()"]');
  await kit.page.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 1, null, { timeout: 15000 });
  await kit.page.click('.setlist-edit-x-r886');
  await setlistMenu(kit.page, 'Dockside Set', 'Publish for the gig');
  await kit.page.click('#oot-pub .pub-save');
  await waitForToast(kit.page, (t) => /^Published revision 1/.test(t.text));
  await J.closeOverlays(kit.page);

  const r = await hostileCopies(rue.page, ['library', 'songdetails', 'agendas'], F);
  console.log('# saved by a musician:', r.saved.join(', '));
  await kit.page.reload(); await J.homeShows(kit.page, 'Copper Lane'); await kit.page.waitForTimeout(1500);
  await kit.page.evaluate(() => { window.print = () => {}; });   // shortcut: print stubbed (a test can't press a printer's buttons)
  const visits = [];
  const step = async (name, fn) => { const h0 = await kit.page.evaluate(() => window.__xhits.length); try { await fn(); visits.push(name); } catch (e) { visits.push(name + ' (could not open: ' + String(e.message).split('\n')[0].slice(0, 80) + ')'); } await kit.page.waitForTimeout(700);
    const h1 = await kit.page.evaluate(() => window.__xhits.length); if (h1 > h0) visits.push('↑ markup ran on ' + name); await J.closeOverlays(kit.page).catch(() => {}); await kit.page.keyboard.press('Escape').catch(() => {}); };
  await step('Setlist opened', async () => { await J.openTab(kit.page, 'sets', '#sll .slc'); await kit.page.locator('#sll .slc', { hasText: 'Dockside Set' }).first().click(); await kit.page.waitForTimeout(1200); });
  await step('Song picker', async () => { await setlistMenu(kit.page, 'Dockside Set', 'Add song to setlist'); await kit.page.waitForSelector('#song-picker', { state: 'visible' }); await kit.page.waitForTimeout(1200); await kit.page.click('#song-picker .song-picker-x-r886').catch(() => {}); await kit.page.waitForTimeout(400);
    if (await kit.page.locator('.setlist-edit-x-r886').isVisible().catch(() => false)) await kit.page.click('.setlist-edit-x-r886'); });
  if (process.env.OOT_SAFE_SHOT) await kit.page.screenshot({ path: process.env.OOT_SAFE_SHOT });
  await step('Open show view', async () => { await J.openGig(kit.page, F); await gigMenu(kit.page, 'Open show view'); await kit.page.waitForSelector('#oot-show'); await kit.page.waitForTimeout(1200); });
  await step('Stage mode', async () => { await setlistMenu(kit.page, 'Dockside Set', 'Stage mode'); await kit.page.waitForSelector('#oot-stagemode'); await kit.page.waitForTimeout(1200); await kit.page.keyboard.press('Escape'); });
  await step('Print gig sheet', async () => { await J.openGig(kit.page, F); await gigMenu(kit.page, 'Print gig sheet'); await kit.page.waitForTimeout(1500); await kit.page.evaluate(() => window.dispatchEvent(new Event('afterprint'))); });
  console.log('# visited:', visits.join(' · '));
  assert.deepEqual(visits.filter((v) => /could not open/.test(v)), [], 'every screen opened');
  const hits = await kit.page.evaluate(() => window.__xhits.slice());
  const ran = [...new Set(hits)].map((n) => r.fields[n]);
  assert.deepEqual(ran, [], 'markup ran on Kit\'s phone from: ' + ran.join(', '));
});
