// Shared fixture for the cleanup evidence: one fictional band, the same records and the same Galaxy-width screens
// before and after the cleanup. Used by cleanup.browser.test.mjs (after) and by the one-off "before" capture.
// Shortcuts (named, per CLAUDE.md): `?accounts=1` and the emulator test build; phones emulated with Playwright;
// Firestore is never read or written directly here — every record is made through the app's own screens.
import path from 'node:path';

export const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
export const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
/** The reference day: a Thursday at least two days out (Rich's December 3 rehearsal was a Thursday). */
export function referenceDay() {
  const d = plus(new Date(new Date().setHours(12, 0, 0, 0)), 2);
  while (d.getDay() !== 4) d.setDate(d.getDate() + 1);
  return d;
}

export function shooter(OUT, tag) {
  const hide = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
  return async (page, name) => { await hide(page); await page.waitForTimeout(350); await page.screenshot({ path: path.join(OUT, tag + '-' + name + '.png') }); };
}

/** Rich (owner) + Dana (member), the reference day's two rehearsals, a gig, a contact and a song — all through the UI. */
export async function buildBand(J, { rowan, dana }, waitForToast) {
  await J.startBand(rowan, 'Rowan', 'rowan@example.test', 'Fictional Fridays');
  await J.join(dana, await J.inviteLink(rowan.page), 'Dana', 'dana@example.test', 'Fictional Fridays');
  const page = rowan.page;
  const D = referenceDay();
  await J.addRehearsal(page, { months: monthsFrom(D), day: D.getDate(), title: 'Rehearsal', loc: 'The Garage, 12 Elm Street', start: '7:00 PM', end: '9:00 PM' });
  await J.addRehearsal(page, { months: monthsFrom(D), day: D.getDate(), title: 'Horn section run-through', loc: 'Studio B', start: '5:00 PM', end: '6:30 PM' });
  const G = plus(D, 2);
  await J.addGig(page, { months: monthsFrom(G), day: G.getDate(), name: 'Harbor Night', venue: 'Harbor Lights Supper Club', loadin: '5:30 PM', settime: '7:30 PM' });
  // A contact (Band tab → Contacts → +).
  await openContacts(J, page);
  await page.locator('#contacts-add-btn button').click();
  await page.waitForSelector('#contact-modal.on #ct-name');
  await page.fill('#ct-name', 'Pat Promoter (fictional)');
  await page.fill('#ct-role', 'Promoter');
  await page.fill('#ct-ph', '555-0100');
  await page.click('#contact-save-btn');
  await page.waitForFunction(() => document.getElementById('contacts-list').innerText.includes('Pat Promoter'), null, { timeout: 15000 });
  // A song (Songs ⋮ → Add new song).
  await J.openTab(page, 'songs', '#songs-menu-btn');
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', 'Midnight Ferry (fictional)');
  await page.fill('#si-artist-edit', 'The Fictional Fridays');
  await page.click('#si-save-btn');
  await page.waitForFunction(() => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes('Midnight Ferry')), null, { timeout: 15000 });
  return { D, G };
}

export async function openDay(J, page, d) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, monthsFrom(d));
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d.getDate() + '$') }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card');
  await page.waitForTimeout(400);
}

/** Mates → the CONTACTS pill (expanded). */
export async function openContacts(J, page) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  if (!(await page.locator('#contacts-add-btn button').isVisible())) await page.click('#contacts-pill');
  await page.waitForSelector('#contacts-add-btn button', { state: 'visible' });
}
