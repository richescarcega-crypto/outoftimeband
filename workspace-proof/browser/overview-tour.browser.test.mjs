/** Captures the actual seven tabs on a fictional phone account. All writes are emulator-only. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { setInstruments } from './tutorial-kit.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const ART = path.join(REPO_ROOT, 'docs/audit/2026-11-29-app-audit/samples/tutorials/overview/art');
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const songs = [['September', 'Earth, Wind & Fire', '3:35'], ['Superstition', 'Stevie Wonder', '4:26'], ['Valerie', 'Amy Winehouse', '3:39'], ['Proud Mary', 'Creedence Clearwater Revival', '3:07'], ['Mustang Sally', 'Wilson Pickett', '3:07']];
const COVERS = ['september', 'superstition', 'valerie', 'proud-mary', 'mustang-sally'];
const COVER_IDS = ['ootSept0001', 'ootSupe0002', 'ootVale0003', 'ootProu0004', 'ootMust0005'];   // fictional video ids
const BAND = 'Harbor Street Band';
const SHOW = 'Friday Night Show';
const SET = 'Friday at Marigold Hall';
const OUT = process.env.OOT_OVERVIEW_CAPTURES;

test('TUT-TOUR The overview can show all seven tabs with a real gig, rehearsal, setlist, bandmates and pay', { timeout: 180000 }, async () => {
  assert.ok(PROJECT_ID.startsWith('demo-'));
  const env = await initTestEnv();
  const server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  const browser = await chromium.launch();
  const J = journeys(() => server);
  configureHarness({ browser, origin: server.origin });
  try {
    await loadRules(composeBrowserRules()); await env.clearFirestore(); await clearAuthUsers();
    // SHORTCUT (seeding): Home's "New here?" banner starts dismissed (localStorage oot_newhere_off, as its ✕ leaves it),
    // so it never covers the tour's stills. The tour is the overview the banner points to.
    const NEWHERE_OFF = "try { localStorage.setItem('oot_newhere_off', '1'); } catch (e) {}";
    const pat = await J.phone('TUT-TOUR-pat', [], NEWHERE_OFF, CTX);
    const p = pat.page;
    // SHORTCUT (seeding): every song gets album art. Each fictional song links a fictional YouTube video (the app's own
    // yt field), and the video's thumbnail is answered by the test with a local placeholder cover (page.route), since
    // the emulator run has no YouTube. So no row in Songs or Setlists is blank.
    await p.route('https://i.ytimg.com/vi/**', (route) => {
      const id = new URL(route.request().url()).pathname.split('/')[2];
      const k = COVER_IDS.indexOf(id);
      if (k < 0) return route.abort();
      return route.fulfill({ status: 200, contentType: 'image/jpeg', body: fs.readFileSync(path.join(ART, 'covers', COVERS[k] + '.jpg')) });
    });
    await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
    const sam = await J.phone('TUT-TOUR-sam', [], NEWHERE_OFF, CTX);
    await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam@example.test', BAND);
    await setInstruments(J, p, ['Pat Rivera', 'Sam Okafor']);   // MATES-INSTRUMENT: what each plays, through Mates ⋮
    const today = new Date();
    const day = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return {
      months: (d.getFullYear() - today.getFullYear()) * 12 + d.getMonth() - today.getMonth(), day: d.getDate()
    }; };
    const friday = Array.from({ length: 7 }, (_, i) => i + 3).find(n => (today.getDay() + n) % 7 === 5);
    const show = day(friday);
    await J.addGig(p, { ...day(-4), name: 'Pier Street Social', venue: 'Pier Street Hall', settime: '8:00 PM' });
    await J.addGig(p, { ...show, name: SHOW, venue: 'Marigold Hall', loadin: '6:00 PM', sc: '7:00 PM', settime: '8:00 PM' });
    await J.addRehearsal(p, { ...day(friday - 2), title: 'Run-through for Friday', loc: 'Harbor Rehearsal Room', start: '7:00 PM', end: '9:00 PM' });

    await J.openTab(p, 'home', '#oot-home-logo');
    await p.click('#oot-home-logo .oot-logo-add, #oot-home-logo .oot-logo-edit');
    await p.setInputFiles('#oot-media .med-file-any', path.join(ART, 'harbor-street-logo.png'));
    await p.click('#oot-media .med-shape[data-v="circle"]');
    await p.locator('#oot-media .med-place-size').fill('0.7');   // the size slider: the whole badge fills the Home panel's height
    await p.click('#oot-media .med-save');
    await waitForToast(p, t => t.text === 'Band logo saved');
    await p.click('#oot-home-photo .oot-home-photo-add');
    await p.setInputFiles('#oot-media .med-file-any', path.join(ART, 'harbor-street-stage.jpg'));
    await p.click('#oot-media .med-save');
    await waitForToast(p, t => t.text.startsWith('Band photo saved'));
    // Rich (request 111): Home shows the band's social media buttons. Through the app's own screen: Home ⋮ → Add social
    // links → Facebook and Instagram (the two the app supports) → Save links. Fictional pages.
    await p.click('#home-menu-btn');
    const addLinks = p.locator('#home-menu-popup button', { hasText: 'Add social links' });
    if (!(await addLinks.isVisible())) await p.locator('#home-menu-popup details:has(button:has-text("Add social links")) > summary').click();
    await addLinks.click();
    await p.fill('#oot-links .links-fb', 'facebook.com/harborstreetband');
    await p.fill('#oot-links .links-ig', '@harborstreetband');
    await p.click('#oot-links .links-save');
    await waitForToast(p, t => t.text === 'Band links saved');
    await p.locator('#oot-home-photo .oot-home-links .oot-link-ig').waitFor();
    await p.click('#home-menu-btn');
    await p.locator('#home-menu-popup button', { hasText: 'Announcements' }).click();
    await p.click('.ann-composer summary');
    await p.locator('.ann-composer textarea').fill('Friday at Marigold Hall is confirmed. See you at rehearsal!');
    await p.click('.ann-post');
    await p.locator('#oot-ann .ann-row', { hasText: 'Marigold Hall is confirmed' }).waitFor();
    await p.click('.ann-close');
    await p.locator('#announce-card', { hasText: 'Marigold Hall is confirmed' }).waitFor();

    await J.openTab(p, 'songs', '#songs-menu-btn');
    // Capture fixture only: seed the fictional library through the app's writers, not production data.
    await p.evaluate(async ([rows, COVER_IDS]) => {
      for (const [i, [title, artist, dur]] of rows.entries()) {
        const item = { id: 99001 + i, title, artist, dur };
        await _saveLibrarySong(item);
        await _ootSongDetailsWrite(item.id, { dur, key: 'A', bpm: i ? '100' : '126', vocal: 'Pat',
          yt: 'https://www.youtube.com/watch?v=' + COVER_IDS[i],
          lyrics: 'https://genius.com/search?q=' + encodeURIComponent(title + ' ' + artist) });
      }
    }, [songs, COVER_IDS]);
    await p.waitForFunction(() => (library || []).some(x => x.title === 'September'));
    await J.openTab(p, 'sets', '#sll');
    await p.locator('#sll .oot-needsl .nsl-row', { hasText: SHOW }).locator('.nsl-add').click();
    await p.waitForSelector('.nsl-new, #r636-setlist-name');
    if (await p.locator('.nsl-new').count()) await p.locator('.nsl-new').first().click();
    await p.fill('#r636-setlist-name', SET);
    await p.click('#r636-create-save');
    await p.click('#r639-empty-add-songs');
    for (const [name] of songs) {
      await p.fill('#picker-search', name);
      await p.locator('#picker-list > div', { hasText: name }).first().click();
    }
    await p.click('#song-picker button.sb');
    await p.waitForFunction(n => document.querySelectorAll('#ssl .sr').length === n, songs.length);
    await p.click('.setlist-edit-x-r886');

    await J.openBandChat(p);
    await p.fill('#cin', 'Setlist is ready. See everyone at rehearsal Wednesday.');
    await p.click('#send-btn');
    await p.locator('#cmsgs', { hasText: 'Setlist is ready' }).waitFor();

    await J.openTab(p, 'band', '#contacts-pill');
    // Pat answers the profile-photo card (Not now) so Mates opens on the roster, not half a card scrolled off the top.
    const notNow = p.locator('#sc-band button', { hasText: 'Not now' }).first();
    if (await notNow.isVisible()) { await notNow.click(); await notNow.waitFor({ state: 'hidden' }); }
    if (!(await p.locator('#contacts-add-btn button').isVisible())) await p.click('#contacts-pill');
    await p.click('#contacts-add-btn button');
    await p.fill('#ct-name', 'Dana Reyes');
    await p.fill('#ct-role', 'Sound engineer');
    await p.fill('#ct-org', 'Marigold Hall');
    await p.fill('#ct-ph', '555-0142');
    await p.click('#contact-save-btn');
    await p.locator('#contacts-list', { hasText: 'Dana Reyes' }).waitFor();

    await J.openTab(p, 'pay', '#sc-pay button.ab');
    await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
    await p.fill('#pg', '600');
    await p.fill('#pe', '100');
    await p.click('#pf button.sb');
    await p.waitForFunction(() => document.querySelectorAll('#pl .pay-log-row').length === 1, null, { timeout: 15000 });   // PAY-REWORK: the log is in Pay ⋮

    async function shot(name, selector) {
      await p.locator(selector).first().waitFor({ state: 'visible' });
      if (!OUT) return;
      fs.mkdirSync(OUT, { recursive: true });
      // Keep the actual tab selected and clear transient messages from the capture, not app state.
      await p.addStyleTag({ content: '#app-banner, #top-toast, #toast, #app-toast, .toast { visibility:hidden !important }' });
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(350);
      await p.screenshot({ path: path.join(OUT, name + '.png'), animations: 'disabled' });
    }
    await J.openTab(p, 'home', '#oot-home-logo');
    await shot('home', '#oot-home-logo');
    // Where the social media buttons sit on the Home still (screenshot pixels), for the overview's ring.
    const soc = await p.locator('#oot-home-photo .oot-home-links').boundingBox();
    const box = (name, bb) => { if (OUT) fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify({ x: bb.x * 2, y: bb.y * 2, w: bb.width * 2, h: bb.height * 2, W: CTX.viewport.width * 2, H: CTX.viewport.height * 2 })); };
    box('home.social', soc);
    // Rich (request 118): each tab is named over Home with its button in the bottom bar ringed, then its page.
    for (const t of ['cal', 'songs', 'sets', 'chat', 'band', 'pay']) box('home.tab-' + t, await p.locator('#tb-' + t).boundingBox());
    await J.openTab(p, 'cal', '#sc-cal .dc');
    await J.toMonth(p, show.months);
    await shot('calendar', '#sc-cal .dc');
    // Rich, Dec 13: the Calendar section sells Personal events. Through the app's own screens: tap a date, + Add event,
    // Personal · only me, shared with the band as busy; then the month with it, and the key open.
    const pday = show.day > 1 ? show.day - 1 : show.day + 1;
    await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + pday + '$') }) }).first().click();
    if (!(await p.locator('#evm.on').count())) { await p.waitForSelector('#cal-drawer .cal-drawer-add-btn'); await p.locator('#cal-drawer .cal-drawer-add-btn').first().click(); }
    await p.locator('#evm button[data-type="personal"]').click();
    await p.waitForSelector('#oot-personal .ps-title');
    await p.fill('#oot-personal .ps-title', 'Dentist');
    await p.fill('#oot-personal .ps-start', '2'); await p.click('#oot-personal .ps-end');
    await p.fill('#oot-personal .ps-end', '3'); await p.click('#oot-personal .ps-note');
    await p.locator('#oot-personal .ps-band').first().check();
    await shot('calendar-personal-sheet', '#oot-personal .ps-save');
    await p.click('#oot-personal .ps-save');
    await waitForToast(p, (t) => /only that you're busy/.test(t.text));
    await J.closeOverlays(p);
    await p.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });   // SHORTCUT (capture only): close the day drawer
    await p.waitForTimeout(600);
    await shot('calendar-personal', '#sc-cal .dc');
    await p.click('#calendar-hero-menu-btn');
    await p.locator('#cal-legend-panel .cal-legend-personal').waitFor({ state: 'visible' });
    assert.deepEqual((await p.locator('#cal-legend-panel .cal-legend-item').allInnerTexts()).map((t) => t.trim()), ['Gig', 'Rehearsal', 'Blackout', 'Custom', 'Personal', 'Holiday', 'Birthday'], 'the key, in order');
    await shot('calendar-key', '#cal-legend-panel');
    await p.click('#cal-key-sheet .songs-sheet-x');   // the key's × closes it
    await p.locator('#cal-key-backdrop').waitFor({ state: 'detached' });
    await J.openGig(p, show);
    await shot('calendar-detail', '#gig-detail-modal.on #r366-gig-flyer');
    await p.click('#r366-gig-flyer');
    await shot('flyer', '#oot-flyer .fly-canvas');
    await J.closeOverlays(p);
    await J.openTab(p, 'songs', '#songs-menu-btn');
    // Every song shows its album art before the still is taken (no blank row).
    await p.waitForFunction((n) => { const im = [...document.querySelectorAll('#sc-songs .song-cover-box img.song-video-thumb')]; return im.length === n && im.every((i) => !i.hidden && i.complete && i.naturalWidth > 0); }, songs.length, { timeout: 15000 });
    await shot('songs', '#songs-menu-btn');
    // Where the first song's album art sits on the Songs still (screenshot pixels), for the overview's ring and zoom.
    const art = p.locator('#sc-songs .song-cover-box').first();
    const ab = await art.boundingBox();
    if (OUT) fs.writeFileSync(path.join(OUT, 'songs.art.json'), JSON.stringify({ x: ab.x * 2, y: ab.y * 2, w: ab.width * 2, h: ab.height * 2, W: CTX.viewport.width * 2, H: CTX.viewport.height * 2 }));
    await p.locator('#sc-songs.on').getByText('September', { exact: true }).first().click();
    await shot('song-detail', '#song-info-modal.on #si-title-edit');
    await p.click('#song-info-modal [aria-label="Close song details"]');
    await J.openTab(p, 'sets', '#sll');
    await p.locator('#sll .slc', { hasText: SET }).first().click();
    await p.locator('#sll .setlist-expanded-panel').first().waitFor();
    await p.waitForFunction(() => { const im = [...document.querySelectorAll('#sll .setlist-expanded-panel .song-cover-box img.song-video-thumb')]; return im.length > 0 && im.every((i) => !i.hidden && i.complete && i.naturalWidth > 0); }, null, { timeout: 15000 });
    await shot('setlists', '#sll .setlist-expanded-panel');
    await J.openBandChat(p);
    await shot('chat', '#cmsgs');
    await J.openTab(p, 'band', '#contacts-pill');
    if (!(await p.locator('#contacts-list [data-contact-id]').count()) || !(await p.locator('#contacts-list [data-contact-id]').first().isVisible())) await p.click('#contacts-pill');
    await shot('mates', '#contacts-list [data-contact-id]');
    await J.openTab(p, 'pay', '#pay-menu-btn');
    await shot('pay', '#pay-sum');
    await p.click('#pay-menu-btn'); await p.click('#pay-action-sheet .pay-menu-log');
    // Rich (request 120): the list of gigs (the Pay log) with the gig ringed, then its payout.
    const payRow = p.locator('#oot-pay-log #pl .pay-log-row').first();
    await payRow.waitFor({ state: 'visible' });
    await shot('pay-log', '#oot-pay-log #pl .pay-log-row');
    box('pay-log.row', await payRow.boundingBox());
    await payRow.click();
    await shot('pay-detail', '#oot-pay-split .ps-row');
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser.close();
    await server.close();
    await env.cleanup();
  }
});
