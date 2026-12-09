// The sheets ("sub-menus") these mockups restyle, and how a musician reaches each one. Shared by shots.mjs.
// Every step is a tap a bandleader makes on his phone.
import { editFromDetails } from '../../../../workspace-proof/browser/journeys.mjs';

// The practice fill (Home ⋮ → Fill practice band) only goes into a band whose name says "Practice".
export const BAND = 'Velvet Static Practice';

/** Calendar → the day → the event's card title → Details. */
export async function openDay(J, page, { months, day }, kind) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, months);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  const card = page.locator('#cal-drawer .cal-event-detail-card', { hasText: kind }).first();
  await card.locator('.cal-event-title').first().click();
  await page.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
}
/** Songs → search the title → tap it → Song details (the editor). */
export async function openSong(J, page, title) {
  await J.openTab(page, 'songs', '#song-search');
  await page.fill('#song-search', title); await page.waitForTimeout(600);
  if (!(await page.locator('#song-info-modal.on').count())) await page.locator('#library-list .song-lib-card', { hasText: title }).first().locator('.song-card-title').click();
  await page.waitForSelector('#song-info-modal.on .sd-summary');
}

/** key → { name, sel (the sheet that is measured), open(page) }. D: the band's fictional records (shots.mjs). */
export function sheets(J, D) {
  return [
    { key: 'gig-details', name: 'Gig Details pop-up', sel: '#gig-detail-modal', open: (p) => openDay(J, p, D.gig, D.gigName) },
    { key: 'rehearsal-details', name: 'Rehearsal Details pop-up', sel: '#gig-detail-modal', open: (p) => openDay(J, p, D.reh, D.rehName) },
    { key: 'song-editor', name: 'Song editor', sel: '#song-info-modal', open: (p) => openSong(J, p, D.song) },
    { key: 'show-view', name: 'Gig page (from Home)', sel: '#oot-show', open: async (p) => {
      await J.openTab(p, 'home', '#oot-twin .oot-pill-gig');
      await p.click('#oot-twin .oot-pill-gig');
      await p.waitForSelector('#oot-show .sv-title');
    } },
    { key: 'edit-gig', name: 'Edit gig (editor)', sel: '#gig-detail-modal', open: async (p) => {
      await openDay(J, p, D.gig, D.gigName);
      await editFromDetails(p);
      await p.waitForSelector('#gd-name');
    } },
    { key: 'add-event', name: 'What kind of event?', sel: '#evm', open: async (p) => {
      await J.openTab(p, 'cal', '#sc-cal .dc');
      await J.toMonth(p, D.empty.months);
      await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + D.empty.day + '$') }) }).first().click();
      await p.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 });
      if (!(await p.locator('#evm.on').count())) await p.locator('#cal-drawer .cal-drawer-add-btn').first().click();
      await p.waitForSelector('#evm.on');
    } },
    { key: 'details-menu', name: 'Gig options (⋮ menu)', sel: '#detail-action-sheet', open: async (p) => {
      await openDay(J, p, D.gig, D.gigName);
      await p.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
      await p.waitForSelector('#detail-action-sheet .songs-sheet-btn');
    } },
    { key: 'add-to-rehearsal', name: 'Add song to a rehearsal', sel: '#oot-song-pick', open: async (p) => {
      await openSong(J, p, D.song2);
      await p.click('#song-info-modal .sd-add-reh');
      await p.waitForSelector('#oot-song-pick .sp-add');
    } },
    { key: 'member-contact', name: 'Member phone & email', sel: '#oot-mbr-contact', open: async (p) => {
      await J.openTab(p, 'band', '#band-roster-menu-btn');
      const row = p.locator('#ml [data-mid]', { hasText: D.mate }).first();
      await row.locator('.oot-pop-kebab').tap();
      await p.click('.cal-ev-menu .mbr-contact');
      await p.waitForSelector('#oot-mbr-contact .mc-ph');
    } },
    { key: 'suggest-song', name: 'Suggest a song', sel: '#oot-sugg', open: async (p) => {
      await J.openTab(p, 'songs', '#songs-menu-btn');
      await p.click('#songs-menu-btn');
      await p.locator('.songs-sheet-btn', { hasText: 'Suggest a song' }).first().click();
      await p.waitForSelector('#oot-sugg .sg-card[data-view="form"]');
    } },
  ];
}
