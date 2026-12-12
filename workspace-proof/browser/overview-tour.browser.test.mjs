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
    const pat = await J.phone('TUT-TOUR-pat', [], null, CTX);
    const p = pat.page;
    await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
    const sam = await J.phone('TUT-TOUR-sam', [], null, CTX);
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
    await p.evaluate(async (rows) => {
      for (const [i, [title, artist, dur]] of rows.entries()) {
        const item = { id: 99001 + i, title, artist, dur };
        await _saveLibrarySong(item);
        await _ootSongDetailsWrite(item.id, { dur, key: 'A', bpm: i ? '100' : '126', vocal: 'Pat',
          yt: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(title + ' ' + artist),
          lyrics: 'https://genius.com/search?q=' + encodeURIComponent(title + ' ' + artist) });
      }
    }, songs);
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
    await p.locator('#pay-balances .pb-log-open', { hasText: /Pay log · 1 entry/ }).waitFor();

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
    await J.openTab(p, 'cal', '#sc-cal .dc');
    await J.toMonth(p, show.months);
    await shot('calendar', '#sc-cal .dc');
    await J.openGig(p, show);
    await shot('calendar-detail', '#gig-detail-modal.on #r366-gig-flyer');
    await p.click('#r366-gig-flyer');
    await shot('flyer', '#oot-flyer .fly-canvas');
    await J.closeOverlays(p);
    await J.openTab(p, 'songs', '#songs-menu-btn');
    await shot('songs', '#songs-menu-btn');
    await p.locator('#sc-songs.on').getByText('September', { exact: true }).first().click();
    await shot('song-detail', '#song-info-modal.on #si-title-edit');
    await p.click('#song-info-modal [aria-label="Close song details"]');
    await J.openTab(p, 'sets', '#sll');
    await p.locator('#sll .slc', { hasText: SET }).first().click();
    await shot('setlists', '#sll .setlist-expanded-panel');
    await J.openBandChat(p);
    await shot('chat', '#cmsgs');
    await J.openTab(p, 'band', '#contacts-pill');
    if (!(await p.locator('#contacts-list [data-contact-id]').count()) || !(await p.locator('#contacts-list [data-contact-id]').first().isVisible())) await p.click('#contacts-pill');
    await shot('mates', '#contacts-list [data-contact-id]');
    await J.openTab(p, 'pay', '#pay-balances .pb-log-open');
    await shot('pay', '#pay-balances .pb-log-open');
    await p.click('#pay-balances .pb-log-open');
    await p.locator('#oot-pay-log #pl .pay-log-row').first().click();
    await shot('pay-detail', '#oot-pay-split .ps-row');
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser.close();
    await server.close();
    await env.cleanup();
  }
});
