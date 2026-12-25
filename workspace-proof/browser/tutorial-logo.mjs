// Every video uses the current logo (the bandleader, Dec 25: "the new logo is not on the overview video. make sure the
// old logo's been replaced throughout."). The app draws its logo from these files (the welcome and sign-up screens, the
// Home ⋮ wordmark, Help's header, the overview's closing card), so a take filmed on a build with other files shows
// another logo. The kit writes this stamp into each cut's summary (tutorials/<id>.json `logo`); TS-LOGO compares it.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
/** The logo pack the app uses today (the navy light-mode word is cut from GigLine-wordmark.png). */
export const BRAND_FILES = ['brand/GigLine-stacked-gold.png', 'brand/GigLine-stacked-gold-480.png',
  'brand/GigLine-wordmark-gold-shadow.png', 'brand/GigLine-wordmark.png'];
/** sha1 (first 12) of every earlier version of the logo pack and the app icons (git history before 84efe65). */
export const OLD_LOGO_SHA1 = ['cb93397369d9', '9abb58fa8a39', '59586e35e3ee', 'e2dd887c3c1e', '87177f457db9', '4838f31748a9',
  'cc4ab5ae2f98', '6123af512c95', '19d33f6c6bc6', '493cef673ed7', 'e9512498e3d6', 'bd7e76b3df6c', '421be0c4e100',
  '86099a4dc386', 'a4ef289f7930', 'd859d6ec0ec3', '7e4511fdd111', '1a520d07b072', '70171d4ada8a', '82133757b269',
  '80d8889a4e92', '65e3fb44f6fe', '880e0cfc5bbf', '45d27ccfe74c', '38d06743b7cc', '1eb780c1ea04', '6c732494c324',
  '1375660ba522', 'bb947fa95f50', 'a605234ab93d', '6268fff0a252'];
export const sha1 = (buf) => crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12);
/** One stamp for the whole pack, as it is in this checkout. */
export function brandStamp(root = REPO) {
  const h = crypto.createHash('sha1');
  for (const f of BRAND_FILES) h.update(fs.readFileSync(path.join(root, f)));
  return h.digest('hex').slice(0, 8);
}
/** Lessons whose footage shows the GigLine logo or wordmark (onboarding card, Home ⋮, Help, the overview's card). */
export const LOGO_LESSONS = ['overview', 'notifications', 'band-look', 'invite', 'cancel-invite', 'second-band',
  'announcement'];   // Dec 25 audit: announcement's Home ⋮ shows the wordmark too

// The lesson bands' photos (Dec 25 audit: 20 lessons still showed Harbor Street's pre-Dec 24 concert photo on Home, so a
// viewer watching two lessons in a row saw the band's Home change). The kit stamps these files into each cut's summary
// (tutorials/<id>.json `photo`); TS-PHOTO compares it, and fails on any earlier photo file left where the kit reads it.
export const PHOTO_FILES = ['docs/audit/2026-11-29-app-audit/samples/tutorials/overview/art/harbor-street-stage.jpg',
  'docs/audit/2026-11-29-app-audit/samples/tutorials/overview/art/low-tide-trio-photo.png'];
/** sha1 (first 12) of the earlier band photos: Harbor Street's concert photos (8f8476b, e54c7da) and the trio's (a848103). */
export const OLD_PHOTO_SHA1 = ['8d184c7ba2ea', 'ce8f727ce5d9', 'e1dc182de195'];
export function photoStamp(root = REPO) {
  const h = crypto.createHash('sha1');
  for (const f of PHOTO_FILES) h.update(fs.readFileSync(path.join(root, f)));
  return h.digest('hex').slice(0, 8);
}
/** The Dec 25 audit's list: lessons whose footage showed the old concert photo (a re-film with the stamp clears each). */
export const OLD_PHOTO_LESSONS = ['band-look', 'invite', 'change-role', 'remove-member', 'cancel-invite', 'contacts',
  'phone-calendar', 'propose-rehearsal', 'share-rehearsal', 'sub-gig', 'flyer', 'import-songs', 'propose-song', 'build-setlist',
  'republish-setlist', 'stage-setlist', 'announcement', 'pay', 'pay-me', 'settle-up'];
