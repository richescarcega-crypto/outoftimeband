// The lesson band (Dec 24, step 1 of the lesson-band plan): ONE shared, lived-in fictional world for every tutorial,
// so no lesson contradicts another (HARD RULE 4: "fixture data agrees across lessons").
//
//   Harbor Street Band   Pat Rivera (owner, guitar & vocals), Sam Okafor (bass), Eli Brooks (drums), Jo Marsh (keys),
//                        Dana Reyes (sax). Rosa Diaz is the band's sub DRUMMER (she covers Eli); she is not in the band
//                        at rest. 44 songs, 6 gigs (4 past, all paid out), 3 rehearsals, 6 setlists, 20 band-chat
//                        messages, 2 DM threads, 7 contacts, one ended announcement.
//   The Low Tide Trio    Dana Reyes (owner, keys & sax), Pat Rivera (ADMIN, acoustic guitar & vocals), Maya Torres (lead
//                        vocals; in no other band). 24 songs (7 shared), brunch gigs, the Winter Market set, 3 setlists,
//                        15 chat messages, 1 DM thread, 4 contacts.
//
// Every date is relative to the film clock, CLOCK (Thu Dec 10 2026, 6:20 PM Chicago): D(n) is n days from it. Move the
// clock only by whole weeks, so weekdays in the chat stay true.
//
// How it gets into the emulator (lessonBand):
//   1. Through the app's own screens, off camera: Pat starts Harbor Street Band, adds its logo and photo and his profile
//      photo; Sam, Eli, Jo and Dana join by their invitation links and add their photos; Pat sets instruments. Dana
//      starts The Low Tide Trio (Home ⋮ → Create another band), adds its art and her photo, invites Pat (already in the
//      app) and Maya (new), makes Pat an Admin (Mates ⋮ → Roles) and sets instruments; Pat adds his photo in the Trio.
//   2. SHORTCUT a customer can't take (named, per CLAUDE.md): seedHistory() writes the bands' past (songs, gigs, pay,
//      setlists, chat, contacts…) straight to the emulator database with admin access. Why: the rules stamp every chat
//      message with the server's time (ts == request.time), so the app itself can't post a message dated November;
//      and doing six weeks of band life through the screens would add minutes per lesson. Every document has exactly the
//      shape the app writes (proved by LB1 in lesson-band.browser.test.mjs) and the history counts as read (seenBy, the
//      Pay "seen" mark, every published-setlist notice acknowledged), so nothing on camera is a reminder or a badge.
//   3. SHORTCUT: joinOrder() rewrites the members' join stamps in join order (the test clock starts per phone, so the
//      stamps a test makes come out shuffled; a real band's never do).
//   The kit's own shortcuts also apply: invitation links handed between phones by the test, pictures handed to the
//   app's pickers (setInputFiles), the logo's size slider set directly, the phones' clock set by an init script.
//
// Song titles (the bandleader's decision, Dec 24): REAL cover titles are the default (SONG_TITLES = 'real'); the
// invented list stays as the fallback behind the same constant (OOT_LESSON_TITLES=invented). Either way: no album art
// (lesson phones block every outside host, so the app draws its own badges), no lyrics text and no lyrics links, and
// lookups or recordings only ever for the fictional songs (The Tidewaters, June Calloway, The Gulls).
//
// Busy time: Sam's personal "Cousin's birthday dinner" on Fri Dec 18, 6–9 PM, shared as busy with Harbor Street, the
// night before Pier Street Social. (The Month-grid busy marker, &busymark=1, is another change; nothing here touches it.)
import path from 'node:path';
import { createRequire } from 'node:module';
import { waitForToast } from './app-page.mjs';
import { mediaLogo, mediaPick, mediaFill } from './journeys.mjs';
import { clockScript, CTX2, freshenInvites, ART, toastsGone } from './tutorial-kit.mjs';
import { REPO_ROOT } from './test-app-server.mjs';

const require = createRequire(import.meta.url);
const PUBLISH = require(path.join(REPO_ROOT, 'js', 'oot-setlist-publish.js'));
const PAY_LEDGER = require(path.join(REPO_ROOT, 'js', 'oot-pay-ledger.js'));

// ── Clock and dates ──────────────────────────────────────────────────────────────────────────────────────────────
export const CLOCK = '2026-12-10T18:20:00-06:00';   // Thursday, Dec 10, 6:20 PM in Chicago
const CLOCK_YMD = CLOCK.slice(0, 10);
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** n days from the clock's date: { ymd, day, months (calendar months from the clock's month), weekday, pretty, short }. */
export function D(n) {
  const [y, m, d] = CLOCK_YMD.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  const wd = WEEKDAYS[t.getUTCDay()], mo = MONTHS[t.getUTCMonth()];
  return {
    n, ymd: t.toISOString().slice(0, 10), day: t.getUTCDate(), year: t.getUTCFullYear(),
    months: (t.getUTCFullYear() - y) * 12 + t.getUTCMonth() - (m - 1),
    weekday: wd, pretty: `${wd}, ${mo} ${t.getUTCDate()}`, short: `${wd.slice(0, 3)}, ${mo.slice(0, 3)} ${t.getUTCDate()}`
  };
}
/** Chicago's UTC offset on a date (CDT until Nov 1 2026, CST to Mar 14 2027: the range the story uses). */
const chiOffset = (ymd) => (ymd < '2026-11-01' || ymd >= '2027-03-14' ? '-05:00' : '-06:00');
/** Milliseconds for day n at a clock time like '7:42 PM' (Chicago). */
export function at(n, time = '12:00 PM') {
  const { ymd } = D(n);
  const [, h, mi, ap] = time.match(/^(\d{1,2}):(\d{2}) ([AP]M)$/);
  const hh = (Number(h) % 12) + (ap === 'PM' ? 12 : 0);
  return Date.parse(`${ymd}T${String(hh).padStart(2, '0')}:${mi}:00${chiOffset(ymd)}`);
}
export const CLOCK_MS = Date.parse(CLOCK);
/** The chat's own labels, as the app writes them: time "07:42 PM", day "Thu, Nov 19". */
const chatTime = (time) => time.replace(/^(\d):/, '0$1:');

// ── People ───────────────────────────────────────────────────────────────────────────────────────────────────────
// Emails are on example.com, one style for every lesson, members and contacts alike (request 480, F7): first name @example.com, never a real-looking
// band domain.
export const CAST = {
  pat: { name: 'Pat Rivera', email: 'pat@example.com', badge: "BANDLEADER · Pat's phone", bg: '0xf5c518', ink: '0x0d2050' },
  sam: { name: 'Sam Okafor', email: 'sam@example.com', badge: "BANDMATE · Sam's phone", bg: '0x4a9eff', ink: '0xffffff' },
  eli: { name: 'Eli Brooks', email: 'eli@example.com', badge: "BANDMATE · Eli's phone", bg: '0x4a9eff', ink: '0xffffff' },
  jo: { name: 'Jo Marsh', email: 'jo@example.com', badge: "BANDMATE · Jo's phone", bg: '0x4a9eff', ink: '0xffffff' },
  dana: { name: 'Dana Reyes', email: 'dana@example.com', badge: "BANDMATE · Dana's phone", bg: '0x4a9eff', ink: '0xffffff' },
  rosa: { name: 'Rosa Diaz', email: 'rosa@example.com', badge: "SUB · Rosa's phone", bg: '0xc47dff', ink: '0xffffff' },
  maya: { name: 'Maya Torres', email: 'maya@example.com', badge: "BANDMATE · Maya's phone", bg: '0x4a9eff', ink: '0xffffff' }
};
/** People outside the bands who appear in a lesson (cancel-invite's Lee Park, invited by mistake), from the same source. */
export const OUTSIDERS = { lee: { name: 'Lee Park', email: 'lee@example.com' } };
/** The portraits (overview/art). Eli uses the drummer's portrait file (named ed-portrait.jpg before the rename).
 *  Maya's portrait was added Dec 24. */
export const PORTRAITS = { pat: 'pat-portrait.jpg', sam: 'sam-portrait.jpg', eli: 'ed-portrait.jpg', jo: 'jo-portrait.jpg', dana: 'dana-portrait.jpg', rosa: 'rosa-portrait.jpg', maya: 'maya-portrait.jpg' };

export const BANDS = {
  harbor: {
    name: 'Harbor Street Band', logo: path.join(ART, 'harbor-street-logo.png'), photo: path.join(ART, 'harbor-street-stage.jpg'),
    owner: 'pat', members: ['pat', 'sam', 'eli', 'jo', 'dana'], admins: [],
    inst: { pat: 'Guitar & vocals', sam: 'Bass', eli: 'Drums', jo: 'Keys', dana: 'Saxophone', rosa: 'Drums' }
  },
  trio: {
    name: 'The Low Tide Trio', logo: path.join(ART, 'low-tide-trio-logo.png'), photo: path.join(ART, 'low-tide-trio-photo.png'),
    owner: 'dana', members: ['dana', 'pat', 'maya'], admins: ['pat'],
    inst: { dana: 'Keys & sax', pat: 'Acoustic guitar & vocals', maya: 'Lead vocals' }
  }
};
/** Name → instrument in Harbor Street (the shape tutorial-kit's INSTRUMENTS has). Rosa is the sub drummer. */
export const INSTRUMENTS = Object.fromEntries(Object.entries(BANDS.harbor.inst).map(([k, v]) => [CAST[k].name, v]));

/** Jo's other bands (named when Jo leaves, in remove-member): never "Lantern Bay" (that's a song). */
export const JO_OTHER_BANDS = ['Northside Swing Collective', 'Copper Kettle Quartet'];

// ── Places (one believable city for every venue) ─────────────────────────────────────────────────────────────────
export const CITY = 'Harbor City';
export const VENUES = {
  anchor: { venue: 'The Anchor Taproom', street: '48 Dock Street' },
  barn: { venue: 'Willow Creek Barn', street: '9 Mill Lane' },
  park: { venue: 'Harbor Park', street: '1 Park Street' },
  pier: { venue: 'Pier Street Hall', street: '200 Pier Road' },
  driftwood: { venue: 'Driftwood Café', street: '3 Shore Lane' },
  market: { venue: 'Harbor City Winter Market', street: 'Town Square' }
};
export const GARAGE = 'The Garage, 12 Elm Street';
export const DANAS = "Dana's place, 41 Bay Street";

// ── Songs ────────────────────────────────────────────────────────────────────────────────────────────────────────
/** 'real' (the default, approved Dec 24) or 'invented'. */
export const SONG_TITLES = process.env.OOT_LESSON_TITLES === 'invented' ? 'invented' : 'real';
// [slug, real title, real original artist, invented title, invented artist, key, bpm, length, lead vocal (cast key)]
const COVERS = [
  ['september', 'September', 'Earth, Wind & Fire', 'Brass Lanterns', 'The Copper Lanterns', 'A', 126, '3:35', 'pat'],
  ['superstition', 'Superstition', 'Stevie Wonder', 'Front Street Shuffle', 'Big Ray & the Tidelines', 'Eb', 100, '4:26', 'pat'],
  ['valerie', 'Valerie', 'Amy Winehouse', 'Velvet Weekend', 'Marisol Vega', 'Eb', 106, '3:39', 'jo'],
  ['proudmary', 'Proud Mary', 'Creedence Clearwater Revival', 'Riverboat Sunday', 'The Saturday Strays', 'D', 122, '3:07', 'pat'],
  ['mustang', 'Mustang Sally', 'Wilson Pickett', 'Copper Penny Blues', 'Big Ray & the Tidelines', 'C', 104, '3:07', 'pat'],
  ['browneyed', 'Brown Eyed Girl', 'Van Morrison', 'Dockside Sweetheart', 'Danny Coast', 'G', 150, '3:03', 'pat'],
  ['twist', 'Twist and Shout', 'The Beatles', 'Shake the Pier', 'The Saturday Strays', 'D', 126, '2:35', 'sam'],
  ['johnnyb', 'Johnny B. Goode', 'Chuck Berry', 'Highway Sparks', 'Lou Barrow', 'Bb', 168, '2:41', 'pat'],
  ['respect', 'Respect', 'Aretha Franklin', 'Hold Your Ground', 'Marisol Vega', 'C', 115, '2:28', 'jo'],
  ['feelgood', 'I Got You (I Feel Good)', 'James Brown', 'Gold Tooth Strut', 'Big Ray & the Tidelines', 'D', 144, '2:47', 'sam'],
  ['signed', "Signed, Sealed, Delivered I'm Yours", 'Stevie Wonder', 'Postmarked Yours', 'Ruby Hollow', 'F', 106, '2:40', 'pat'],
  ['uptown', 'Uptown Funk', 'Mark Ronson ft. Bruno Mars', 'Neon Boulevard Stomp', 'Bay Street Horns', 'Dm', 115, '4:30', 'pat'],
  ['getlucky', 'Get Lucky', 'Daft Punk', 'Lucky Static', 'Velvet Avenue', 'Bm', 116, '4:08', 'sam'],
  ['shutup', 'Shut Up and Dance', 'Walk the Moon', 'Dance Floor Alibi', 'Velvet Avenue', 'Db', 128, '3:19', 'pat'],
  ['dontstop', "Don't Stop Believin'", 'Journey', 'Keep the Engine Running', 'Lou Barrow', 'E', 119, '4:10', 'pat'],
  ['caroline', 'Sweet Caroline', 'Neil Diamond', 'Carolina Porchlight', 'Danny Coast', 'B', 127, '3:21', 'pat'],
  ['prayer', "Livin' on a Prayer", 'Bon Jovi', 'Pray for Sunrise', 'Ruby Hollow', 'Em', 123, '4:09', 'pat'],
  ['summer69', "Summer of '69", 'Bryan Adams', 'Summer on Route 9', 'Lou Barrow', 'D', 139, '3:36', 'pat'],
  ['africa', 'Africa', 'Toto', 'Monsoon Radio', 'The Copper Lanterns', 'B', 93, '4:55', 'jo'],
  ['mountain', "Ain't No Mountain High Enough", 'Marvin Gaye & Tammi Terrell', 'No Hill Too High', 'Marisol Vega & Danny Coast', 'Eb', 130, '2:31', 'jo'],
  ['shout', 'Shout', 'The Isley Brothers', 'Holler Back', 'The Saturday Strays', 'E', 132, '4:28', 'pat'],
  ['celebration', 'Celebration', 'Kool & The Gang', 'Block Party Jubilee', 'Bay Street Horns', 'Ab', 121, '3:38', 'sam'],
  ['funky', 'Play That Funky Music', 'Wild Cherry', 'Funky Motor Inn', 'Bay Street Horns', 'Em', 109, '3:12', 'sam'],
  ['longtrain', "Long Train Runnin'", 'The Doobie Brothers', 'Long Road Running', 'The Copper Lanterns', 'Gm', 116, '3:28', 'pat'],
  ['crazylittle', 'Crazy Little Thing Called Love', 'Queen', 'Jukebox Fever', 'Danny Coast', 'D', 154, '2:44', 'pat'],
  ['brightside', 'Mr. Brightside', 'The Killers', 'Paper Crown', 'Velvet Avenue', 'Db', 148, '3:42', 'pat'],
  ['rolling', 'Rolling in the Deep', 'Adele', 'Deep Water Rolling', 'Ruby Hollow', 'Cm', 105, '3:48', 'jo'],
  ['locked', 'Locked Out of Heaven', 'Bruno Mars', 'Midtown Heartbeat', 'Velvet Avenue', 'Dm', 144, '3:53', 'sam'],
  ['jessie', "Jessie's Girl", 'Rick Springfield', "Jenny's Convertible", 'Lou Barrow', 'A', 132, '3:14', 'pat'],
  ['billiejean', 'Billie Jean', 'Michael Jackson', 'Moonwalk Alley', 'Bay Street Horns', 'F#m', 117, '4:54', 'sam'],
  ['wonderful', 'Wonderful Tonight', 'Eric Clapton', 'Candlelight Waltz', 'Ruby Hollow', 'G', 96, '3:42', 'pat'],
  ['standbyme', 'Stand By Me', 'Ben E. King', 'Stay Close Tonight', 'Marisol Vega', 'A', 118, '2:58', 'pat'],
  ['sunshine', "Ain't No Sunshine", 'Bill Withers', 'Rain on Cedar Street', 'Ruby Hollow', 'Am', 78, '2:05', 'pat'],
  ['moondance', 'Moondance', 'Van Morrison', 'Moonlit Avenue', 'The Copper Lanterns', 'Am', 130, '4:32', 'pat'],
  ['tequila', 'Tequila', 'The Champs', 'Chili Pepper Mambo', 'Bay Street Horns', 'F', 176, '2:15', 'pat'],
  ['pieces', 'Pick Up the Pieces', 'Average White Band', 'Pick Up the Tempo', 'Bay Street Horns', 'Fm', 108, '4:00', 'pat']
];
// The band's own fictional songs (the only ones a lesson ever looks up or plays a recording of): the same in both modes.
const ORIGINALS = [
  ['harborlights', 'Harbor Lights', 'The Tidewaters', 'G', 96, '4:12', 'pat'],
  ['papermoon', 'Paper Moon Waltz', 'The Tidewaters', 'F', 84, '3:18', 'jo'],
  ['lighthouse', 'Lighthouse Road', 'June Calloway', 'A', 118, '3:44', 'jo'],
  ['saltwater', 'Saltwater Radio', 'The Gulls', 'E', 132, '3:07', 'sam'],
  ['midnightferry', 'Midnight Ferry', 'The Tidewaters', 'E', 104, '3:48', 'pat'],
  ['saltroad', 'Salt Road', 'The Tidewaters', 'C', 112, '3:35', 'pat'],
  ['lastcall', 'Last Call', 'The Tidewaters', 'D', 98, '4:20', 'pat'],
  ['lastferry', 'Last Ferry Home', 'The Tidewaters', 'G', 88, '4:05', 'jo']
];
// The Trio's own repertoire (beyond the songs it shares with Harbor Street).
const TRIO_COVERS = [
  ['landslide', 'Landslide', 'Fleetwood Mac', 'Sand Dollar Morning', 'June Calloway', 'G', 80, '3:19', 'maya'],
  ['dreams', 'Dreams', 'Fleetwood Mac', 'Porch Light Dreams', 'Ruby Hollow', 'Am', 120, '4:14', 'maya'],
  ['fastcar', 'Fast Car', 'Tracy Chapman', 'Gravel Road Home', 'Lou Barrow', 'C', 104, '4:56', 'maya'],
  ['jolene', 'Jolene', 'Dolly Parton', 'Peony', 'Marisol Vega', 'C#m', 110, '2:41', 'maya'],
  ['rain', 'Have You Ever Seen the Rain', 'Creedence Clearwater Revival', 'Rain Over Shore Lane', 'The Copper Lanterns', 'C', 116, '2:40', 'pat'],
  ['riptide', 'Riptide', 'Vance Joy', 'Undertow Waltz', 'June Calloway', 'C#m', 101, '3:24', 'pat'],
  ['hohey', 'Ho Hey', 'The Lumineers', 'Kitchen Table Song', 'The Saturday Strays', 'C', 80, '2:43', 'pat'],
  ['pancakes', 'Banana Pancakes', 'Jack Johnson', 'Pancake Sunday', 'Danny Coast', 'G', 94, '3:12', 'pat'],
  ['freefallin', "Free Fallin'", 'Tom Petty', "Free Wheelin' Westward", 'Lou Barrow', 'F', 84, '4:15', 'pat'],
  ['wagonwheel', 'Wagon Wheel', 'Old Crow Medicine Show', 'Wagon Ruts', 'The Saturday Strays', 'A', 146, '3:58', 'maya'],
  ['flyme', 'Fly Me to the Moon', 'Frank Sinatra', 'Moonlight on Bay Street', 'Ruby Hollow', 'C', 120, '2:28', 'maya'],
  ['records', 'Put Your Records On', 'Corinne Bailey Rae', 'Spin That Record', 'Marisol Vega', 'A', 96, '3:35', 'maya'],
  ['waylook', 'The Way You Look Tonight', 'Frank Sinatra', 'The Way the Light Falls', 'June Calloway', 'Eb', 118, '3:22', 'maya'],
  ['sundaymorning', 'Sunday Morning', 'Maroon 5', 'Slow Sunday', 'Velvet Avenue', 'C', 88, '4:05', 'maya'],
  ['rhiannon', 'Rhiannon', 'Fleetwood Mac', 'Seabird', 'Ruby Hollow', 'Am', 126, '4:12', 'maya']
];
const TRIO_SHARED = ['valerie', 'browneyed', 'wonderful', 'standbyme', 'sunshine', 'moondance', 'harborlights'];
const TRIO_ORIGINALS = ['papermoon', 'lighthouse'];
// Trio arrangements of the shared songs (their own key and singer).
const TRIO_ARR = { valerie: ['C', 'maya'], browneyed: ['G', 'pat'], wonderful: ['G', 'pat'], standbyme: ['A', 'maya'], sunshine: ['Am', 'pat'], moondance: ['Am', 'maya'], harborlights: ['G', 'maya'], papermoon: ['F', 'maya'], lighthouse: ['A', 'maya'] };

/** The song catalogue for a title mode: { slug: { title, artist, key, bpm, dur, vocal, fictional } }. */
export function catalogue(mode = SONG_TITLES) {
  const out = {};
  for (const [slug, rt, ra, it, ia, key, bpm, dur, vocal] of [...COVERS, ...TRIO_COVERS]) out[slug] = { slug, title: mode === 'real' ? rt : it, artist: mode === 'real' ? ra : ia, key, bpm, dur, vocal, fictional: mode !== 'real' };
  for (const [slug, t, a, key, bpm, dur, vocal] of ORIGINALS) out[slug] = { slug, title: t, artist: a, key, bpm, dur, vocal, fictional: true };
  return out;
}
/** Both title lists, for review (neither has art, lyrics, or a lookup for a real artist). */
export const TITLE_LISTS = { real: COVERS.map((c) => [c[1], c[2]]).concat(TRIO_COVERS.map((c) => [c[1], c[2]])), invented: COVERS.map((c) => [c[3], c[4]]).concat(TRIO_COVERS.map((c) => [c[3], c[4]])) };
export const HARBOR_SONGS = COVERS.map((c) => c[0]).concat(ORIGINALS.map((o) => o[0]));                 // 44
export const TRIO_SONGS = TRIO_SHARED.concat(TRIO_COVERS.map((c) => c[0]), TRIO_ORIGINALS);              // 24
/** The new batch the import-songs lesson brings in on camera (Group B in the plan). */
export const NEW_BATCH = ['harborlights', 'papermoon', 'lighthouse', 'saltwater'];
/** Request 480 (T1): the song Add a song with its recording and lyrics adds on camera (song 45). A lesson later in Help
 *  order passes { added: ['saltshuffle'] } so its library has it too, with what that lesson saved. */
export const ADDED = {
  saltshuffle: { title: 'Saltwater Shuffle', artist: 'The Tidewaters', key: 'A', bpm: 96, dur: '3:29', vocal: 'pat', made: at(0, '6:10 PM'),
    yt: 'https://www.youtube.com/watch?v=J0LZUAevhoh', ytLen: '3:41', lyrics: 'https://genius.com/The-tidewaters-saltwater-shuffle-lyrics' }
};

// ── Events: gigs and rehearsals (rid = record id: a lesson removes the records it makes on camera by rid) ─────────
// booked: when the band put it on the calendar (records booked after a lesson's clock are left out).
// Days the lessons book on camera (request 480, Dec 27: the Assistant's Winter Ball and the gig offer were both on
// Sat Dec 26). One day each, clear of every Harbor Street gig and rehearsal here; lesson-facts LF8 checks it.
export const BOOKED_IN_LESSONS = { assistant: 16, 'gig-offer': 2 };   // Sat Dec 26 (Winter Ball), Sat Dec 12 (Willow Creek Barn)
export const GIGS = [
  { rid: 'halloween', band: 'harbor', n: -40, name: 'Halloween Bash', ...VENUES.anchor, loadin: '7:00 PM', sc: '8:00 PM', settime: '9:00 PM', notes: 'Costumes on stage. Park in the back lot.', contact: 'Tess Nguyen, 555-0123', booked: [-75, '2:10 PM'] },
  { rid: 'wedding', band: 'harbor', n: -26, name: 'Riverside Wedding Reception', ...VENUES.barn, loadin: '4:00 PM', sc: '5:00 PM', settime: '6:00 PM', notes: 'First dance is Wonderful Tonight. PA from the rental shop.', contact: 'Priya Shah, 555-0167', booked: [-70, '11:30 AM'] },
  { rid: 'blackfriday', band: 'harbor', n: -13, name: 'Black Friday at The Anchor', ...VENUES.anchor, loadin: '7:30 PM', sc: '8:15 PM', settime: '9:00 PM', notes: 'Two sets, 45 minutes each.', contact: 'Tess Nguyen, 555-0123', booked: [-40, '10:00 AM'] },
  { rid: 'harborfest', band: 'harbor', n: -5, name: 'Harbor Fest', ...VENUES.park, loadin: '5:00 PM', sc: '6:00 PM', settime: '7:00 PM', notes: 'Outdoor stage. Load in at the Park Street gate.', contact: '', booked: [-21, '7:30 PM'] },
  { rid: 'pier', band: 'harbor', n: 9, name: 'Pier Street Social', ...VENUES.pier, loadin: '5:30 PM', sc: '6:30 PM', settime: '8:00 PM', notes: 'Use the side door on Pier Road', contact: 'Jordan Vale, 555-0186', booked: [-2, '9:10 PM'] },
  { rid: 'nye', band: 'harbor', n: 21, name: "New Year's Eve at The Anchor", ...VENUES.anchor, loadin: '7:00 PM', sc: '8:00 PM', settime: '9:00 PM', notes: 'Countdown at midnight. Three sets.', contact: 'Tess Nguyen, 555-0123', booked: [-18, '1:15 PM'] },
  { rid: 'brunch-nov8', band: 'trio', n: -32, name: 'Sunday Brunch', ...VENUES.driftwood, loadin: '9:30 AM', sc: '10:00 AM', settime: '10:30 AM', notes: 'Acoustic. Tip jar by the register.', contact: 'Nora Quinn, 555-0158', booked: [-34, '3:00 PM'] },
  { rid: 'brunch-nov22', band: 'trio', n: -18, name: 'Sunday Brunch', ...VENUES.driftwood, loadin: '9:30 AM', sc: '10:00 AM', settime: '10:30 AM', notes: 'Acoustic. Tip jar by the register.', contact: 'Nora Quinn, 555-0158', booked: [-34, '3:01 PM'] },
  { rid: 'brunch-dec6', band: 'trio', n: -4, name: 'Sunday Brunch', ...VENUES.driftwood, loadin: '9:30 AM', sc: '10:00 AM', settime: '10:30 AM', notes: 'Acoustic. Tip jar by the register.', contact: 'Nora Quinn, 555-0158', booked: [-34, '3:02 PM'] },
  { rid: 'market', band: 'trio', n: 9, name: 'Winter Market Set', ...VENUES.market, loadin: '12:15 PM', sc: '12:40 PM', settime: '1:00 PM', notes: 'Covered stage by the clock tower. Two hours, 1 to 3.', contact: 'Gus Ortega, 555-0174', booked: [-10, '6:30 PM'] },
  { rid: 'brunch-dec20', band: 'trio', n: 10, name: 'Sunday Brunch', ...VENUES.driftwood, loadin: '9:30 AM', sc: '10:00 AM', settime: '10:30 AM', notes: 'Acoustic. Tip jar by the register.', contact: 'Nora Quinn, 555-0158', booked: [-34, '3:03 PM'] }
];
export const REHEARSALS = [
  { rid: 'reh-nov24', band: 'harbor', n: -16, title: 'Rehearsal', loc: GARAGE, start: '7:00 PM', end: '9:00 PM', focus: 'Harbor Fest set, and the new Uptown Funk ending', notes: '', booked: [-23, '9:00 AM'] },
  { rid: 'reh-dec1', band: 'harbor', n: -9, title: 'Rehearsal', loc: GARAGE, start: '7:00 PM', end: '9:00 PM', focus: 'Harbor Fest set top to bottom', notes: 'Outdoor patch on the keys', booked: [-16, '10:10 PM'] },
  { rid: 'reh-dec15', band: 'harbor', n: 5, title: 'Run-through for Pier Street', loc: GARAGE, start: '7:00 PM', end: '9:00 PM', focus: 'Run the Pier Street Set top to bottom, with the new ending on Harbor Lights', notes: 'Bring the in-ear packs', booked: [-1, '9:40 AM'] },
  { rid: 'reh-dec16', band: 'trio', n: 6, title: 'Rehearsal', loc: DANAS, start: '7:00 PM', end: '9:00 PM', focus: 'Winter Market set', notes: 'Bring the tambourine', booked: [-3, '7:40 PM'] }
];
/** Pier Street Social as the lessons spread it into J.addGig: J.addGig(p, { months: PIER.months, day: PIER.day, ...PIER }). */
const pierGig = GIGS.find((g) => g.rid === 'pier');
export const PIER = { months: D(pierGig.n).months, day: D(pierGig.n).day, name: pierGig.name, venue: pierGig.venue, street: pierGig.street, city: CITY, loadin: pierGig.loadin, sc: pierGig.sc, settime: pierGig.settime, notes: pierGig.notes, bookedLoadin: '6:00 PM' };

// ── Setlists (by song slug; '|' is the set break) ───────────────────────────────────────────────────────────────
export const SETLISTS = [
  { rid: 'set-halloween', band: 'harbor', gig: 'halloween', name: 'Halloween at The Anchor', made: [-42, '8:00 PM'], songs: ['superstition', 'shout', 'feelgood', 'johnnyb', 'getlucky', 'billiejean', 'brightside', '|', 'twist', 'celebration', 'funky', 'locked', 'uptown', 'dontstop', 'prayer'] },
  { rid: 'set-wedding', band: 'harbor', gig: 'wedding', name: 'Riverside Wedding', made: [-29, '7:15 PM'], songs: ['wonderful', 'standbyme', 'september', 'signed', 'mountain', 'caroline', 'browneyed', 'respect', '|', 'shutup', 'uptown', 'celebration', 'twist', 'crazylittle', 'shout', 'dontstop', 'getlucky'] },
  { rid: 'set-blackfriday', band: 'harbor', gig: 'blackfriday', name: 'Black Friday Set', made: [-15, '9:00 PM'], songs: ['september', 'valerie', 'superstition', 'jessie', 'longtrain', 'rolling', 'tequila', '|', 'funky', 'locked', 'summer69', 'brightside', 'pieces', 'prayer', 'dontstop'] },
  { rid: 'set-harborfest', band: 'harbor', gig: 'harborfest', name: 'Harbor Fest Set', made: [-7, '8:30 PM'], songs: ['september', 'proudmary', 'valerie', 'tequila', 'superstition', 'browneyed', '|', 'uptown', 'mustang', 'africa', 'pieces', 'caroline', 'dontstop'] },
  // Pier Street Set at rest is the republished revision 2: Last Call opens (rev 1 had it sixth, before Brown Eyed Girl:
  // a drag a phone can make in one screen, since the app's reorder doesn't scroll the list during a drag).
  { rid: 'set-pier', band: 'harbor', gig: 'pier', name: 'Pier Street Set', made: [-1, '9:30 AM'],
    rev1: ['september', 'harborlights', 'valerie', 'midnightferry', 'superstition', 'lastcall', 'browneyed', '|', 'saltroad', 'uptown', 'proudmary', 'mustang', 'dontstop'],
    // Revision 2 is revision 1 with Last Call dragged to the top (republish-setlist does it on camera): the break stays
    // where it was, after Brown Eyed Girl, so Set 1 has 7 songs and Set 2 has 5.
    songs: ['lastcall', 'september', 'harborlights', 'valerie', 'midnightferry', 'superstition', 'browneyed', '|', 'saltroad', 'uptown', 'proudmary', 'mustang', 'dontstop'],
    pubs: [[-1, '8:00 PM'], [0, '12:30 PM']] },   // request 480 (F1): the times publish-setlist and republish-setlist are filmed at (PUBS)
  { rid: 'set-nye', band: 'harbor', gig: 'nye', name: 'NYE Countdown Set', made: [-3, '9:15 PM'], songs: ['celebration', 'september', 'uptown', 'shutup', 'getlucky', '|', 'mountain', 'twist', 'shout', 'prayer', 'dontstop'] },
  { rid: 'set-trio-dec6', band: 'trio', gig: 'brunch-dec6', name: 'Dec 6 Brunch', made: [-5, '6:00 PM'], songs: ['landslide', 'valerie', 'fastcar', 'browneyed', 'pancakes', 'riptide', '|', 'flyme', 'records', 'standbyme', 'hohey', 'moondance', 'wagonwheel'] },
  { rid: 'set-market', band: 'trio', gig: 'market', name: 'Winter Market Set', made: [-2, '7:45 PM'], songs: ['rain', 'landslide', 'harborlights', 'jolene', 'riptide', '|', 'fastcar', 'wagonwheel', 'freefallin', 'hohey', 'browneyed'] },
  { rid: 'set-brunch', band: 'trio', gig: 'brunch-dec20', name: 'Sunday Brunch Set', made: [-3, '8:20 PM'], songs: ['sundaymorning', 'pancakes', 'waylook', 'papermoon', 'flyme', 'records', 'sunshine', '|', 'dreams', 'wonderful', 'lighthouse', 'standbyme', 'rhiannon', 'moondance', 'valerie'] }
];

/** Request 480 (F1): the film clocks of publish-setlist (revision 1) and republish-setlist (revision 2): a minute before
 *  each revision's time in SETLISTS (set-pier pubs), so the published time and Sam's Got it on camera are the ones every
 *  other lesson shows. */
export const PUBS = { rev1: '2026-12-09T19:59:00-06:00', rev2: '2026-12-10T12:29:00-06:00' };
/** A setlist's rows as the app shows them: titles, with 'Set 2' (…) where a break falls. rev: 1 for revision 1's order. */
export function setRows(rid, rev = 2, mode = SONG_TITLES) {
  const sl = SETLISTS.find((x) => x.rid === rid), cat = catalogue(mode);
  let brk = 1;
  return (rev === 1 && sl.rev1 ? sl.rev1 : sl.songs).map((x) => (x === '|' ? 'Set ' + (++brk) : cat[x].title));
}
/** The songs alone (no breaks), in order. */
export const setTitles = (rid, rev = 2, mode = SONG_TITLES) => setRows(rid, rev, mode).filter((t) => !/^Set \d+$/.test(t));

// ── Pay: each past gig's payout (equal split) and everyone marked paid ───────────────────────────────────────────
export const PAY = [
  { rid: 'pay-halloween', band: 'harbor', gig: 'halloween', gross: 800, logged: [-39, '11:00 AM'], by: 'pat', paid: [-38, '6:30 PM'] },
  { rid: 'pay-wedding', band: 'harbor', gig: 'wedding', gross: 2250, logged: [-25, '10:20 AM'], by: 'pat', paid: [-24, '7:05 PM'] },
  { rid: 'pay-blackfriday', band: 'harbor', gig: 'blackfriday', gross: 900, logged: [-12, '11:00 AM'], by: 'pat', paid: [-11, '5:45 PM'] },
  { rid: 'pay-harborfest', band: 'harbor', gig: 'harborfest', gross: 900, logged: [-4, '10:00 AM'], by: 'pat', paid: [-3, '6:10 PM'] },
  { rid: 'pay-brunch-nov8', band: 'trio', gig: 'brunch-nov8', gross: 360, logged: [-31, '9:00 AM'], by: 'dana', paid: [-31, '9:05 AM'] },
  { rid: 'pay-brunch-nov22', band: 'trio', gig: 'brunch-nov22', gross: 345, logged: [-17, '9:10 AM'], by: 'dana', paid: [-17, '9:15 AM'] },
  { rid: 'pay-brunch-dec6', band: 'trio', gig: 'brunch-dec6', gross: 375, logged: [-3, '7:45 PM'], by: 'pat', paid: [-3, '7:50 PM'] }
];
const METHOD = { pat: 'cash', sam: 'venmo', eli: 'zelle', jo: 'venmo', dana: 'venmo', maya: 'venmo' };

// ── Contacts ─────────────────────────────────────────────────────────────────────────────────────────────────────
// Every phone number is unique (no 555-0142 shared by two people); emails on example.com (request 480, F7).
export const CONTACTS = [
  { rid: 'ct-jordan', band: 'harbor', name: 'Jordan Vale', role: 'Bookings', org: 'Pier Street Hall', ph: '555-0186', em: 'jordan@example.com', made: [-2, '9:05 PM'] },
  { rid: 'ct-tess', band: 'harbor', name: 'Tess Nguyen', role: 'Talent buyer', org: 'The Anchor Taproom', ph: '555-0123', em: 'tess@example.com', made: [-76, '1:00 PM'] },
  { rid: 'ct-priya', band: 'harbor', name: 'Priya Shah', role: 'Events', org: 'Willow Creek Barn', ph: '555-0167', em: 'priya@example.com', made: [-71, '11:00 AM'] },
  { rid: 'ct-marco', band: 'harbor', name: 'Marco Ruiz', role: 'Sound engineer', org: 'Pier Street Hall', ph: '555-0142', em: 'marco@example.com', made: [-2, '9:20 PM'] },
  // The bandleader (Dec 24): a fuller list, so the Contacts drop-down shows a working band's people (7 and 4).
  { rid: 'ct-andre', band: 'harbor', name: 'Andre Wallace', role: 'Photographer', org: 'Wallace Photo, Harbor City', ph: '555-0131', em: 'andre@example.com', made: [-45, '4:40 PM'] },
  { rid: 'ct-kim', band: 'harbor', name: 'Kim Alvarez', role: 'Sub keys player', org: 'Freelance, Harbor City', ph: '555-0149', em: 'kim@example.com', made: [-60, '8:15 PM'] },
  { rid: 'ct-grace', band: 'harbor', name: 'Grace Holloway', role: 'Wedding planner', org: 'Bayside Events', ph: '555-0195', em: 'grace@example.com', made: [-72, '10:30 AM'] },
  { rid: 'ct-nora', band: 'trio', name: 'Nora Quinn', role: 'Café manager', org: 'Driftwood Café', ph: '555-0158', em: 'nora@example.com', made: [-35, '2:30 PM'] },
  { rid: 'ct-gus', band: 'trio', name: 'Gus Ortega', role: 'Stage manager', org: 'Harbor City Winter Market', ph: '555-0174', em: 'gus@example.com', made: [-10, '6:20 PM'] },
  { rid: 'ct-theo', band: 'trio', name: 'Theo Lin', role: 'Sub bass player', org: 'Freelance, Harbor City', ph: '555-0113', em: 'theo@example.com', made: [-30, '5:50 PM'] },
  { rid: 'ct-ivy', band: 'trio', name: 'Ivy Moreno', role: 'Booking agent', org: 'Tideline Agency', ph: '555-0162', em: 'ivy@example.com', made: [-25, '11:45 AM'] }
];

// ── Chat (txt may name a song: {slug} is replaced by its title in the current mode) ──────────────────────────────
// Each line only mentions what exists: "tonight" on an evening with an event, dates that are on the calendar.
export const CHAT = [
  ['harbor', 'pat', -21, '7:42 PM', 'Harbor Fest is confirmed for Saturday, Dec 5. 7:00 PM set at Harbor Park.'],
  ['harbor', 'dana', -21, '7:50 PM', 'Yes! Can we bring back {tequila} for that one?'],
  ['harbor', 'eli', -21, '8:03 PM', "I'm in. Outdoor stage, so I'll bring the small kit."],
  ['harbor', 'jo', -20, '9:15 AM', "Works for me. I'll set up the outdoor patch on the keys."],
  ['harbor', 'sam', -20, '12:30 PM', 'In. Anyone have a spare XLR cable? Mine died at the Barn.'],
  ['harbor', 'pat', -16, '9:58 PM', 'Great rehearsal tonight. {uptown} is finally tight.', ['🔥', 'jo', 'dana']],
  ['harbor', 'jo', -16, '10:06 PM', 'That last chorus 🔥'],
  ['harbor', 'pat', -12, '11:20 AM', 'Black Friday at The Anchor was packed. Pay is in the Pay tab.'],
  ['harbor', 'sam', -12, '11:34 AM', 'Got it, thanks Pat!'],
  ['harbor', 'dana', -9, '6:05 PM', 'Running 10 minutes late to rehearsal tonight, start without me.'],
  ['harbor', 'eli', -8, '8:40 PM', 'Can we run {superstition} with the new ending at the next rehearsal?'],
  ['harbor', 'pat', -6, '4:12 PM', 'Weather looks clear for tomorrow. Load-in 5:00 at the Park Street gate.', ['👍', 'sam', 'eli', 'jo', 'dana']],
  ['harbor', 'jo', -5, '11:48 PM', 'What a crowd tonight! Thanks everyone 🎉', ['❤️', 'pat', 'dana']],
  ['harbor', 'eli', -5, '11:52 PM', 'Best Harbor Fest yet.'],
  ['harbor', 'pat', -4, '10:15 AM', 'Harbor Fest pay is logged: $180 each. Paying out this week.'],
  ['harbor', 'dana', -4, '10:31 AM', 'Thanks! Venmo works best for me.'],
  ['harbor', 'pat', -2, '8:05 PM', 'Pier Street Hall wants us Saturday the 19th. Booking it this week.', ['🎉', 'sam', 'jo']],
  ['harbor', 'sam', -2, '8:14 PM', 'Love that room. Count me in.'],
  ['harbor', 'jo', -1, '9:02 AM', 'Same. Can we try {valerie} in the first set?'],
  ['harbor', 'pat', -1, '9:20 AM', "Good call. I'll start the setlist."],
  // Request 480 (F3): Jo's last word to the band and to Pat, in the shared history, so the overview and remove-member
  // show the same chats (remove-member used to send them on the lesson's own evening).
  ['harbor', 'jo', 0, '2:40 PM', "The spare keyboard stand is in the rehearsal room."],
  ['trio', 'dana', -34, '3:10 PM', 'Driftwood wants us every other Sunday through the holidays!'],
  ['trio', 'maya', -34, '3:24 PM', 'Yes! Brunch sets are my favorite.'],
  ['trio', 'pat', -34, '4:02 PM', "I'm in. I'll bring the small amp."],
  ['trio', 'maya', -33, '10:15 AM', 'Can we do {landslide} in G tomorrow?'],
  ['trio', 'dana', -32, '1:40 PM', 'Great first brunch, everyone. Tips were $60!', ['🎉', 'pat', 'maya']],
  ['trio', 'dana', -31, '9:20 AM', 'Brunch pay is logged and paid. Thanks, both!'],
  ['trio', 'dana', -18, '1:30 PM', 'Busy room today. Tips were $45.'],
  ['trio', 'maya', -18, '1:52 PM', 'That {fastcar} singalong though 🎉'],
  ['trio', 'dana', -10, '6:20 PM', 'The Winter Market asked us for Saturday the 19th, 1 to 3. On the calendar.'],
  ['trio', 'pat', -10, '6:41 PM', 'Works for me.'],
  ['trio', 'dana', -4, '1:35 PM', 'Tips were great today, $75 split three ways.'],
  ['trio', 'maya', -4, '1:50 PM', 'Best brunch yet!'],
  ['trio', 'dana', -3, '7:15 PM', 'Rehearsal Wednesday the 16th at my place, 7 to 9?'],
  ['trio', 'maya', -3, '7:30 PM', "I'll be there."],
  ['trio', 'pat', -1, '8:10 PM', 'Me too. Heads up: Harbor Street plays Pier Street Social at 8 on the 19th. The market ends at 3, so I’m good.']
];
// Direct messages: [band, from, to, n, time, text]. All read, so a lesson's new message still counts from zero. Jo
// mostly keeps to Band Chat: Jo's only direct message is to Pat (Thursday afternoon, the one remove-member shows kept;
// request 480, F3), so Jo's rows on Sam's phone, and Eli's and Dana's, read "No messages yet", as on a real band.
export const DMS = [
  ['harbor', 'dana', 'pat', -7, '2:10 PM', 'Can you send me the horn chart for {pieces}?'],
  ['harbor', 'pat', 'dana', -7, '2:26 PM', "Added it to the song's notes."],
  ['harbor', 'dana', 'pat', -7, '2:28 PM', 'Perfect, thanks!'],
  ['harbor', 'eli', 'pat', -2, '8:30 PM', "Saw the Pier Street news. I'm at my sister's wedding that weekend, sorry."],
  ['harbor', 'pat', 'eli', -2, '8:41 PM', 'No worries. Should I ask Rosa to sit in on drums?'],
  ['harbor', 'eli', 'pat', -2, '8:44 PM', "Yes, Rosa knows our book. I'll send her my charts."],
  ['harbor', 'dana', 'sam', -13, '5:40 PM', 'Want a ride to The Anchor tonight? I have room for your amp.'],
  ['harbor', 'sam', 'dana', -13, '5:52 PM', 'Yes please! I can be ready by 6:45.'],
  ['harbor', 'sam', 'pat', -7, '6:30 PM', 'Can I borrow your DI box for Harbor Fest?'],
  ['harbor', 'pat', 'sam', -7, '6:44 PM', "Sure, it's in the trailer. I'll bring it Saturday."],
  ['harbor', 'jo', 'pat', 0, '3:05 PM', 'Pat, I left the setlist binder in your trunk.'],   // request 480 (F3)
  ['harbor', 'eli', 'sam', -20, '12:41 PM', "I've got a spare XLR cable. I'll bring it Tuesday."],
  ['harbor', 'sam', 'eli', -20, '12:47 PM', 'Lifesaver, thanks!'],
  ['trio', 'maya', 'pat', -33, '10:20 AM', 'Do you have the capo chart for {landslide}?'],
  ['trio', 'pat', 'maya', -33, '10:32 AM', 'Sending it now. Capo 3.'],
  ['trio', 'dana', 'pat', -3, '7:20 PM', "Can you post Sunday's brunch pay? You're faster at it."],
  ['trio', 'pat', 'dana', -3, '7:34 PM', 'On it.']
];
export const ANNOUNCEMENTS = [
  { rid: 'ann-harborfest', band: 'harbor', by: 'pat', text: 'Harbor Fest: load-in 5:00 PM at the Park Street gate', made: [-6, '4:15 PM'], endsOn: -5, gig: 'harborfest' }
];
/** Sam's personal event, shared as busy with Harbor Street (the night before Pier Street Social). Private title. */
export const BUSY = [{ rid: 'busy-sam-dec18', who: 'sam', band: 'harbor', id: 'pdec18cousin', title: "Cousin's birthday dinner", n: 8, start: '6:00 PM', end: '9:00 PM', made: [-1, '7:00 PM'] }];

// ── The written history ─────────────────────────────────────────────────────────────────────────────────────────
const msOf = (pair) => at(pair[0], pair[1]);
const fill = (txt, cat) => txt.replace(/\{(\w+)\}/g, (_, s) => { if (!cat[s]) throw new Error('unknown song ' + s); return cat[s].title; });
/** The chat as it reads in the current title mode: [{ band, who, n, time, txt }] (also used by the narrative check). */
export function chatLines(mode = SONG_TITLES) {
  const cat = catalogue(mode);
  return CHAT.map(([band, who, n, time, txt, react]) => ({ band, who, n, time, txt: fill(txt, cat), react }))
    .concat(DMS.map(([band, who, to, n, time, txt]) => ({ band, who, to, n, time, txt: fill(txt, cat) })));
}

/**
 * Every document of the bands' history, as [path, data] (dates as Date objects become Firestore timestamps).
 * ctx: { bands: { harbor, trio }, uid: { pat, sam, … }, at (ms: leave out what happened after), without: [rid…], mode,
 *        gigs: { rid: { field: value } } (a gig as it was before the lesson's on-camera change) }.
 */
export function historyDocs(ctx) {
  const mode = ctx.mode || SONG_TITLES, cat = catalogue(mode), cut = ctx.at || CLOCK_MS, skip = new Set(ctx.without || []);
  const U = (k) => { const u = ctx.uid[k]; if (!u) throw new Error('no uid for ' + k); return u; };
  const B = (b) => 'bands/' + ctx.bands[b];
  const out = [];
  const put = (p, d) => out.push([p, d]);
  const keep = (rid, when, band) => !skip.has(rid) && when <= cut && (!band || !!ctx.bands[band]);
  // Songs: one library doc and one songdetails doc each, as Songs → Add new song writes them.
  const libId = {};
  for (const [band, slugs, base] of [['harbor', HARBOR_SONGS, at(-100, '7:00 PM')], ['trio', TRIO_SONGS, at(-36, '7:00 PM')]]) {
    if (!ctx.bands[band]) continue;
    libId[band] = {};
    slugs.forEach((slug, i) => {
      const s = cat[slug], id = base + i * 61000;
      if (skip.has('song:' + slug) || skip.has(band + '-song:' + slug)) return;
      libId[band][slug] = id;
      const arr = band === 'trio' ? TRIO_ARR[slug] : null;
      const key = arr ? arr[0] : s.key, vocal = CAST[arr ? arr[1] : s.vocal].name;
      // The lyrics page is the band's own lyric sheet on its own (fictional) site: never a real lyrics site, never lyrics text.
      const det = { keys: false, key, bpm: s.bpm, vocal, dur: s.dur, yt: '', lyrics: `https://${band === 'trio' ? 'lowtidetrio' : 'harborstreetband'}.com/charts/${slug}`, discog: '', practice: '', notes: '', ts: '4/4' };   // ts: the song editor's time signature (STAGE-LYRICS; 4/4 unless set)
      if (skip.has('details:' + slug)) Object.assign(det, { key: '', bpm: 0, vocal: '', dur: '', lyrics: '' });
      put(`${B(band)}/library/${id}`, { id, title: s.title, artist: s.artist, ...pick(det, ['key', 'bpm', 'vocal', 'dur', 'keys', 'yt', 'lyrics', 'discog', 'practice', 'notes']) });
      put(`${B(band)}/songdetails/${id}`, det);
    });
  }
  // Request 480 (T1): songs a lesson earlier in Help adds on camera (ctx.added), as that lesson's Save leaves them.
  if (ctx.bands.harbor) for (const k of ctx.added || []) {
    const a = ADDED[k]; if (!a) throw new Error('unknown added song ' + k);
    const id = a.made, vocal = CAST[a.vocal].name;
    const det = { keys: false, key: a.key, bpm: a.bpm, vocal, dur: a.dur, yt: a.yt, ytLen: a.ytLen, lyrics: a.lyrics, discog: '', practice: a.yt, notes: '', ts: '4/4' };
    put(`${B('harbor')}/library/${id}`, { id, title: a.title, artist: a.artist, ...pick(det, ['key', 'bpm', 'vocal', 'dur', 'keys', 'yt', 'lyrics', 'discog', 'practice', 'notes']) });
    put(`${B('harbor')}/songdetails/${id}`, det);
  }
  // Gigs: events + gigdetails (+ the leaders-only booking contact in gigPrivate), as Calendar → Show, performance writes them.
  const evId = {};
  for (const g0 of GIGS) {
    // A lesson that films a change starts from the gig as it was booked: ctx.gigs = { pier: { loadin: '6:00 PM' } }.
    const g = Object.assign({}, g0, (ctx.gigs || {})[g0.rid] || {});
    const booked = msOf(g.booked);
    if (!keep(g.rid, booked, g.band)) continue;
    const id = booked, d = D(g.n); evId[g.rid] = id;
    put(`${B(g.band)}/events/${id}`, { id, date: d.ymd, type: 'gig', title: g.name, note: g.venue });
    put(`${B(g.band)}/gigdetails/${id}`, { venue: g.venue, street: g.street, city: CITY, address: `${g.street}, ${CITY}`, loadin: g.loadin, sc: g.sc, settime: g.settime, contact: '', notes: g.notes, booking: 'confirmed' });
    put(`${B(g.band)}/gigPrivate/${id}`, { contact: g.contact });
  }
  // Rehearsals: events + agendas, as Calendar → Practice, run-through, prep writes them.
  for (const r of REHEARSALS) {
    const booked = msOf(r.booked);
    if (!keep(r.rid, booked, r.band)) continue;
    const id = booked, d = D(r.n); evId[r.rid] = id;
    put(`${B(r.band)}/events/${id}`, { id, date: d.ymd, type: 'rehearsal', title: r.title, note: r.loc, startTime: r.start, endTime: r.end, focus: r.focus });
    put(`${B(r.band)}/agendas/${id}`, { songs: [], notes: r.notes, startTime: r.start, endTime: r.end, focus: r.focus });
  }
  // Setlists, linked to their gig; Pier Street Set published twice (rev 2 at rest), every notice acknowledged.
  const members = (b) => BANDS[b].members;
  for (const s of SETLISTS) {
    const made = msOf(s.made);
    if (!keep(s.rid, made, s.band) || !evId[s.gig]) continue;
    const g = GIGS.find((x) => x.rid === s.gig);
    let seq = 0;
    const rowSeq = {};
    const rows = (slugs) => {
      let brk = 1;
      return slugs.filter((slug) => slug === '|' || libId[s.band][slug]).map((slug) => {
        // One row keeps one id in the draft and in every sent version, as sending a setlist does (STAGE-UNSENT-CHANGES
        // compares them: with new ids, Stage mode would say the band doesn't have the latest changes).
        const key = slug === '|' ? '|' + brk : slug;
        const n = rowSeq[key] || (rowSeq[key] = (seq += 1));
        if (slug === '|') { brk += 1; return { id: 'div-' + (made + n).toString(36), t: 'Set ' + brk, divider: true, d: '', k: '', n: '', libId: null }; }
        const lib = libId[s.band][slug], song = cat[slug], arr = s.band === 'trio' ? TRIO_ARR[slug] : null;
        return { id: made + n + 0.5, t: song.title, d: '', k: arr ? arr[0] : song.key, n: '', libId: lib };
      });
    };
    // without: '<rid>:pub' leaves the setlist unsent (revision 1's order); '<rid>:pub2' leaves it at revision 1, sent.
    const pubTimes = (s.pubs || []).map(msOf).filter((t, i) => t <= cut && !skip.has(s.rid + ':pub') && !skip.has(s.rid + ':pub' + (i + 1)));
    const current = s.pubs && pubTimes.length < 2 ? s.rev1 : s.songs;
    const songs = rows(current);
    const id = String(made);
    put(`${B(s.band)}/setlists/${id}`, { name: s.name, songs, id, gd: '', created: made, linkedGigId: String(evId[s.gig]), createdBy: U(BANDS[s.band].owner), updatedAt: made + 300000, updatedBy: U(BANDS[s.band].owner) });
    let prev = null;
    pubTimes.forEach((t, i) => {
      const rev = i + 1, snap = PUBLISH.snapshot(rows(rev === 1 ? s.rev1 : s.songs).map((r) => ({ ...r })));
      const summary = PUBLISH.summarize(prev, snap); prev = snap;
      const changeId = `chg-${s.rid}-r${rev}`, by = U(BANDS[s.band].owner), byName = CAST[BANDS[s.band].owner].name;
      const recips = members(s.band).filter((k) => k !== BANDS[s.band].owner);
      put(`${B(s.band)}/setlistPubs/${id}__r${rev}`, { setlistId: id, gigId: String(evId[s.gig]), rev, name: s.name, songs: snap, summary, by, byName, at: t, changeId });
      put(`${B(s.band)}/gigChanges/${changeId}`, { changeId, gigId: String(evId[s.gig]), kind: 'setlist', changes: [{ field: 'setlist', label: 'Setlist', audience: 'band', from: rev === 1 ? '' : 'revision ' + (rev - 1), to: 'revision ' + rev }], recipients: recips.map(U), note: '', by, at: t, supersedes: null, sourceMessageId: null, gigTitle: g.name, gigDate: D(g.n).ymd });
      recips.forEach((k, j) => {
        // Request 480 (F1): Sam says Got it a minute after each revision, as publish-setlist and republish-setlist film it
        // (rev 1 Wed 8:00 → 8:01 PM, rev 2 Thu 12:30 → 12:31 PM); the others follow through the afternoon.
        const seen = Math.min(t + (1 + j * 17) * 60000, cut - 60000);
        put(`${B(s.band)}/gigNotices/${changeId}__${U(k)}`, { changeId, gigId: String(evId[s.gig]), to: U(k), by, at: t, kind: 'setlist', title: (rev === 1 ? 'New setlist: ' : 'Setlist updated: ') + s.name + ' (revision ' + rev + ')', lines: summary, note: '', byName, gigTitle: g.name, gigDate: D(g.n).ymd, readAt: seen, ackAt: seen, remindedAt: null, reminders: 0, supersededBy: null });
      });
      // The gig remembers its latest change (as publishing writes it onto gigdetails).
      const gd = out.find(([p]) => p === `${B(s.band)}/gigdetails/${evId[s.gig]}`);
      if (gd) gd[1].lastChange = { at: t, kind: 'setlist', by, id: changeId };
    });
  }
  // Pay: the payout (who played, each person's amount, frozen) and a payment to each person when they were paid.
  for (const p of PAY) {
    const logged = msOf(p.logged);
    if (!keep(p.rid, logged, p.band) || !evId[p.gig]) continue;
    const g = GIGS.find((x) => x.rid === p.gig), who = members(p.band), each = Math.round((p.gross * 100) / who.length);
    const by = U(p.by), byName = CAST[p.by].name;
    put(`${B(p.band)}/pay/${logged}`, { id: logged, date: D(g.n).ymd, venue: g.venue, gross: p.gross, exp: 0, gigId: String(evId[p.gig]), v: 2, lineup: who.map((k) => ({ id: U(k), name: CAST[k].name, cents: each, shares: 1 })), costs: [], createdBy: by, createdByName: byName, createdAt: logged });
    const paid = msOf(p.paid);
    if (!keep(p.rid + ':paid', paid)) continue;
    who.forEach((k, i) => {
      const id = `pm-${paid}-${i + 1}`;
      put(`${B(p.band)}/pay/${id}`, { id, kind: 'payment', to: U(k), toName: CAST[k].name, cents: each, method: METHOD[k], date: D(p.paid[0]).ymd, forPay: logged, note: '', venue: 'Payment to ' + CAST[k].name, gross: 0, exp: 0, createdBy: by, createdByName: byName, createdAt: paid });
    });
  }
  // PAY-PRIVATE (Dec 24): a musician reads only their own part of each payout (payShares), as a leader's app (or the
  // migration tool, workspace-proof/migration/pay-private.mjs) writes them from the pay log.
  for (const b of Object.keys(BANDS)) {
    if (!ctx.bands[b]) continue;   // a lesson without the trio (trio: false) has no trio members to share pay with
    const pays = out.filter(([p]) => p.startsWith(`${B(b)}/pay/`)).map(([, d]) => d);
    const parts = PAY_LEDGER.shareDocs(pays, members(b).map((k) => ({ id: U(k), name: CAST[k].name })));
    for (const [id, d] of Object.entries(parts)) put(`${B(b)}/payShares/${id}`, d);
  }
  // Contacts.
  for (const c of CONTACTS) {
    const made = msOf(c.made);
    if (!keep(c.rid, made, c.band)) continue;
    put(`${B(c.band)}/contacts/${made}`, { id: made, name: c.name, role: c.role, ph: c.ph, em: c.em, note: '', org: c.org });
  }
  // Band chat, reactions and DMs. ts is the story time; seenBy holds everyone else, so nothing is unread.
  const lines = chatLines(mode);
  lines.forEach((m, i) => {
    const t = at(m.n, m.time);
    const rid = (m.to ? 'dm-' : 'chat-') + i;
    if (!keep(rid, t, m.band) || skip.has(m.band + '-chat')) return;
    const day = D(m.n).short, time = chatTime(m.time);
    if (!m.to) {
      const id = `${m.band}-${String(i).padStart(3, '0')}-${t.toString(36)}`;
      put(`${B(m.band)}/messages/${id}`, { who: U(m.who), to: 'band', txt: m.txt, time, day, notificationId: `oot-chat-band-${t}-${(t * 7).toString(36).slice(-8)}`, ts: new Date(t), seenBy: members(m.band).filter((k) => k !== m.who).map(U) });
      if (m.react) put(`${B(m.band)}/reactions/${id}`, { [m.react[0]]: m.react.slice(1).map(U) });
    } else {
      const pair = [U(m.who), U(m.to)].sort().join('__');
      const id = `dm-${String(i).padStart(3, '0')}-${t.toString(36)}`;
      put(`${B(m.band)}/dms/${pair}/messages/${id}`, { who: U(m.who), to: U(m.to), txt: m.txt, time, day, notificationId: `oot-chat-dm-${pair.toLowerCase().replace('__', '-')}-${t}-${(t * 7).toString(36).slice(-8)}`, ts: new Date(t), seenBy: [U(m.to)] });
    }
  });
  // Ended announcement (in the archive, off Home).
  for (const a of ANNOUNCEMENTS) {
    const made = msOf(a.made);
    if (!keep(a.rid, made, a.band)) continue;
    const g = GIGS.find((x) => x.rid === a.gig), doc = { text: a.text, by: U(a.by), byName: CAST[a.by].name, createdAt: made, dismissedBy: [], active: true, endsOn: D(a.endsOn).ymd };
    if (g && evId[g.rid]) doc.forEvent = { id: String(evId[g.rid]), kind: 'gig', date: D(g.n).ymd, title: g.name };   // what it's about (the app links the gig)
    put(`${B(a.band)}/announcements/${a.rid}`, doc);
  }
  // Busy time: the private entry on the member's own account, and the band's "busy" copy (no title, no note).
  for (const b of BUSY) {
    const made = msOf(b.made);
    if (!keep(b.rid, made, b.band)) continue;
    const d = D(b.n).ymd, u = U(b.who);
    put(`users/${u}/personal/${b.id}`, { title: b.title, date: d, start: b.start, end: b.end, note: '', shareWith: [ctx.bands[b.band]], updatedAt: made });
    put(`${B(b.band)}/busy/${u}__${b.id}`, { memberId: u, date: d, start: b.start, end: b.end, updatedAt: made });
  }
  // ALL-BANDS-CAL: whoever plays in both bands has already answered "Busy with another band" (Don't share), so the one-time
  // question isn't on screen in a lesson. The app's own two records (js/oot-all-bands-ui.js save); a band made on camera is still asked.
  if (ctx.bands.harbor && ctx.bands.trio) for (const k of members('harbor')) if (ctx.uid[k] && members('trio').includes(k)) for (const [id, l] of [['other-bands-yes', []], ['other-bands-asked', [ctx.bands.harbor, ctx.bands.trio]]]) put(`users/${U(k)}/personal/${id}`, { title: 'Busy sharing', date: '1970-01-01', shareWith: l, updatedAt: cut - 3600e3 });
  // Everyone has opened Pay since the last payment (no red dot, no "marked you paid" notice for old pay).
  for (const b of Object.keys(BANDS)) if (ctx.bands[b]) for (const k of members(b)) if (ctx.uid[k]) put(`${B(b)}/members/${U(k)}/settings/seen`, { pay: cut - 3600e3 });
  return out.filter(([p]) => !p.includes('/undefined'));
}
function pick(o, keys) { return Object.fromEntries(keys.map((k) => [k, o[k]])); }

/** SHORTCUT a customer can't take (named in reports, per CLAUDE.md): the bands' past is written straight to the
 *  emulator database with admin access. The rules stamp chat messages with the server's time, so the app can't post
 *  history dated in the past; every document has the app's own shape (LB1). Returns the paths written. */
export async function seedHistory(testEnv, ctx) {
  const docs = historyDocs(ctx);
  await testEnv.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (let i = 0; i < docs.length; i += 400) {
      const batch = db.batch();
      for (const [p, d] of docs.slice(i, i + 400)) batch.set(db.doc(p), d);
      await batch.commit();
    }
  });
  return docs.map(([p]) => p);
}

/** Each member's colour (from the app's COLORS in js/oot-band-setup.js): distinct within a band, the same person the same
 *  colour in both bands. The app picks a joining member's colour from the join time, which a test's clock makes random. */
export const COLOURS = { pat: '#4a9eff', sam: '#06d6a0', eli: '#f5c518', jo: '#c47dff', dana: '#ff8a5c', maya: '#5ce1e6', rosa: '#ff6b9a' };
/** SHORTCUT (named): the members' join stamps rewritten in join order (a test's per-phone clock shuffles them), and
 *  each member given their colour (COLOURS). Both are admin writes; a real band's come out this way by themselves. */
/** Request 480 (F8): when each founding member joined, in days from the film clock (the bands have months of history, so
 *  nobody's invitation reads "Accepted · Dec 10"). Harbor Street formed before its first songs (day -100); the trio
 *  before its first (day -36). */
export const JOINED = { harbor: { pat: -112, sam: -110, eli: -109, jo: -108, dana: -107 }, trio: { dana: -40, pat: -39, maya: -38 } };
export async function joinOrder(testEnv, bands) {
  await testEnv.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (const [b, id] of Object.entries(bands)) {
      const order = BANDS[b].members.map((k) => CAST[k].name);
      const ms = await db.collection(`bands/${id}/members`).get();
      for (const m of ms.docs) {
        const i = order.indexOf(m.data().name), k = BANDS[b].members[i];
        if (i >= 0) await m.ref.update(Object.assign(i > 0 ? { order: 1000 + i } : {}, { color: COLOURS[k] }));
      }
      // SHORTCUT (named, F8): each founder's join stamp and the invitation they joined with are backdated to the band's
      // start (JOINED), as a band that has played together for months has them.
      const when = {};
      const mships = await db.collection(`bands/${id}/memberships`).get();
      for (const m of mships.docs) {
        const k = BANDS[b].members[order.indexOf(m.data().displayName)];
        if (!k || JOINED[b][k] == null) continue;
        const t = at(JOINED[b][k], '7:00 PM');
        when[m.data().inviteToken || ''] = t;
        await m.ref.update({ joinedAt: t });
      }
      const inv = await db.collection(`bands/${id}/invites`).get();
      for (const d of inv.docs) {
        const t = when[d.id] || when[d.data().token || ''];
        if (t == null || !d.data().acceptedBy) continue;
        const up = { createdAt: t - 3600000 };
        if (d.data().acceptedAt != null) up.acceptedAt = t;
        if (d.data().expiresAt != null) up.expiresAt = t - 3600000 + (Number(d.data().expiresAt) - Number(d.data().createdAt || d.data().expiresAt));
        await d.ref.update(up);
      }
    }
  });
}

// ── Off-camera setup through the app's own screens ──────────────────────────────────────────────────────────────
// Off camera, with the camera running, the logo's save took 11 to 14 s on a loaded machine (Dec 30, three takes lost at the usual 8 s);
// the same note must still come up.
const SAVE_WAIT = process.env.OOT_RECORD_TUTORIAL ? 30000 : 8000;
/** The band's logo (circle, size 0.7, as tutorial-kit's bandArt) and its Home photo, through Home's own pickers. */
async function art(J, page, band) {
  await J.openTab(page, 'home', '#oot-home-logo');
  await page.click('#oot-home-logo .oot-logo-add, #oot-home-logo .oot-logo-edit');
  await mediaLogo(page, band.logo, { round: true, size: 0.7 });
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved', SAVE_WAIT);
  await page.click('#oot-home-photo .oot-home-photo-add');
  await page.waitForSelector('#oot-media[data-slot="home"]');
  await mediaPick(page, band.photo);
  await mediaFill(page);   // as before MEDIA-SHEET-SIMPLE: the photo fills Home's frame
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text.startsWith('Band photo saved'), SAVE_WAIT);
  await page.waitForSelector('#oot-home-photo img.oot-home-photo-img');
}
/** Mates ⋮ → My profile photo → choose → Save (then Done on "How your bandmates see you"), on the member's own phone. */
export async function myPhoto(J, page, k) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.click('#band-roster-menu-btn');
  await page.click('#band-roster-action-sheet .rm-photo');
  await page.waitForSelector('#oot-media .med-file-any', { state: 'attached' });
  await page.setInputFiles('#oot-media .med-file-any', path.join(ART, PORTRAITS[k]));
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await page.click('#oot-media .med-save');
  // Off camera. At load 14 to 27 this save took over 30 s, twice (Dec 30); if it never ends, say what the app shows.
  await page.waitForSelector('#oot-media', { state: 'detached', timeout: 60000 }).catch(async (e) => {
    throw new Error('the profile photo was not saved in 60 s; the app shows: ' + (await page.innerText('#oot-media')).replace(/\s+/g, ' ').slice(0, 200) + ' | ' + e.message.split('\n')[0]); });
  const done = page.locator('#oot-bv-card .oot-bv-done');
  await done.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
  if (await done.count()) { await done.click(); await page.waitForSelector('#oot-bv-card', { state: 'detached' }).catch(() => {}); }
  await J.openTab(page, 'home', '#home-menu-btn');
}
/** Mates → each bandmate's ⋮ → Edit name & instrument → Save (owner or admin), for the band's cast. */
export async function setInstruments(J, page, bandKey) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  for (const [k, inst] of Object.entries(BANDS[bandKey].inst)) {
    const row = page.locator('#ml [data-mid]', { hasText: CAST[k].name }).first();
    if (!(await row.count())) continue;
    await row.waitFor({ state: 'visible', timeout: 15000 });
    await row.locator('.oot-pop-kebab').click();
    await page.click('.cal-ev-menu .mbr-edit');
    // Already set (a second call, e.g. after a sub joins): Save stays dimmed, so the sheet is closed with its X.
    if ((await page.inputValue('#oot-mbr-edit .me-inst')) === inst) { await page.click('#oot-mbr-edit .me-close'); }
    else {
      await page.fill('#oot-mbr-edit .me-inst', inst);
      await page.click('#oot-mbr-edit .me-save');
      await waitForToast(page, (t) => t.text.includes('· ' + inst));
    }
    await page.waitForSelector('#oot-mbr-edit', { state: 'detached' }).catch(() => {});
    // A screen closed here that was opened from a ⋮ brings that ⋮ back at once (MENU-RETURN-FLASH): its ×.
    await page.waitForTimeout(150);
    for (let i = 0; i < 3 && await page.locator('.oot-action-backdrop[data-oot-returned] .songs-sheet-x').count(); i++) await page.locator('.oot-action-backdrop[data-oot-returned] .songs-sheet-x').first().click();
  }
  await J.openTab(page, 'home', '#home-menu-btn');
}
/** Mates ⋮ → Roles → <name> → Admin. */
async function makeAdmin(J, page, name) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.waitForFunction((n) => document.getElementById('sc-band').innerText.includes(n), name, { timeout: 15000 });
  await page.click('#band-roster-menu-btn');
  await page.locator('#band-roster-action-sheet button', { hasText: 'Roles' }).first().click();
  await page.locator('#oot-roles .roles-row', { hasText: name }).locator('.roles-set[data-role="admin"]').click();
  await waitForToast(page, (t) => t.text === 'Role updated');
  if (await page.locator('#oot-roles .roles-close').count()) await page.click('#oot-roles .roles-close').catch(() => {});
  await J.openTab(page, 'home', '#home-menu-btn');
}

async function bandIdByName(testEnv, name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (c) => {
    const qs = await c.firestore().collection('bands').where('name', '==', name).get();
    qs.forEach((d) => { id = d.id; });
  });
  return id;
}
async function uidsByName(testEnv, bandId) {
  const out = {};
  await testEnv.withSecurityRulesDisabled(async (c) => {
    const qs = await c.firestore().collection(`bands/${bandId}/members`).get();
    qs.forEach((d) => { const k = Object.keys(CAST).find((x) => CAST[x].name === d.data().name); if (k) out[k] = d.id; });
  });
  return out;
}

/**
 * Both bands, ready to film. phones: { pat, sam?, dana? } (pat required; any phone passed in stays open, signed in,
 * on Harbor Street Band). opts: { trio = true, at (ISO clock of the lesson; default CLOCK), without: [rid…], mode,
 * gigs: { rid: { field: value } }, noPhoto: [castKey…] (who adds their profile photo on camera) }.
 * Returns { bands: { harbor, trio }, uid, written } (written: the paths seedHistory wrote).
 */
export async function lessonBand(J, testEnv, phones, opts = {}) {
  const init = clockScript(opts.at || CLOCK);
  const pat = phones.pat, p = pat.page, H = BANDS.harbor, T = BANDS.trio;
  await J.startBand(pat, CAST.pat.name, CAST.pat.email, H.name);
  await art(J, p, H);
  const noPhoto = new Set(opts.noPhoto || []);
  if (!noPhoto.has('pat')) await myPhoto(J, p, 'pat');
  const open = { pat };
  for (const k of ['sam', 'eli', 'jo', 'dana']) {
    const link = await J.inviteLink(p);
    const s = phones[k] || await J.phone('lb-' + k, [], init, CTX2);
    await freshenInvites();   // INVITE-CLOCK (tutorial-kit.mjs)
    await J.join(s, link, CAST[k].name, CAST[k].email, H.name);
    if (!noPhoto.has(k)) await myPhoto(J, s.page, k);
    open[k] = s;
  }
  await setInstruments(J, p, 'harbor');
  for (const k of ['eli', 'jo']) if (!phones[k]) await open[k].ctx.close();
  if (opts.trio !== false) {
    const d = open.dana.page;
    await J.openTab(d, 'home', '#home-menu-btn');
    await d.click('#home-menu-btn');
    await d.locator('button:visible', { hasText: 'Create another band' }).click();
    await J.waitOnb(d, 'create-band');
    await d.fill('#oot-onboard .onb-band-name', T.name);
    await d.click('#oot-onboard .onb-create-band');
    await J.waitOnb(d, 'none');
    await J.homeShows(d, T.name);
    await art(J, d, T);
    await myPhoto(J, d, 'dana');
    let link = await J.inviteLink(d);
    await freshenInvites();
    await J.join(pat, link, CAST.pat.name, CAST.pat.email, T.name);   // Pat is already in the app: he just joins
    await myPhoto(J, p, 'pat');
    link = await J.inviteLink(d);
    const maya = await J.phone('lb-maya', [], init, CTX2);
    await freshenInvites();
    await J.join(maya, link, CAST.maya.name, CAST.maya.email, T.name);
    await myPhoto(J, maya.page, 'maya');   // Maya adds her own portrait on her own phone
    await maya.ctx.close();
    await makeAdmin(J, d, CAST.pat.name);
    await setInstruments(J, d, 'trio');
    await J.switchBand(p, H.name);
    if (phones.dana) await J.switchBand(d, H.name);
  }
  if (!phones.dana) await open.dana.ctx.close();
  const bands = { harbor: await bandIdByName(testEnv, H.name) };
  if (opts.trio !== false) bands.trio = await bandIdByName(testEnv, T.name);
  const uid = await uidsByName(testEnv, bands.harbor);
  if (bands.trio) Object.assign(uid, await uidsByName(testEnv, bands.trio));
  await joinOrder(testEnv, bands);
  const written = await seedHistory(testEnv, { bands, uid, at: Date.parse(opts.at || CLOCK), without: opts.without, mode: opts.mode, gigs: opts.gigs, added: opts.added });
  // The phones reopen the app, so the history arrives as history (never a "new message" banner).
  for (const s of Object.values(phones)) {
    await s.page.reload();
    try { await reopened(J, s.page, H.name); } catch (e) {
      if (process.env.OOT_LB_DEBUG) await s.page.screenshot({ path: path.join(process.env.OOT_LB_DEBUG, 'reload-fail.png') });
      throw e;
    }
  }
  for (const s of Object.values(phones)) await bandReady(J, s.page, H.name);
  return { bands, uid, written };
}

/** After the app is reopened: an account in two bands is asked "Choose a band" and taps it, as a person does. */
export async function reopened(J, page, bandName) {
  await page.waitForFunction((n) => { const o = document.getElementById('oot-onboard'), up = o && o.style.display !== 'none'; return (up && o.getAttribute('data-onb') === 'choose-band') || (!up && (document.querySelector('#sc-home .hero-tagline') || {}).textContent === n); }, bandName, { timeout: 20000 });
  if (await page.evaluate(() => { const o = document.getElementById('oot-onboard'); return !!o && o.style.display !== 'none' && o.getAttribute('data-onb') === 'choose-band'; })) {
    await page.locator('#oot-onboard .onb-band', { hasText: bandName }).click();
  }
  await J.homeShows(page, bandName);
}
/** The band is on screen with its data: band bar named, logo drawn, songs and calendar loaded (no "No songs yet" flash). */
export async function bandReady(J, page, bandName) {
  await J.homeShows(page, bandName);
  await page.waitForFunction((n) => { const b = document.querySelector('#oot-band-bar .bb-name'); return b && b.textContent === n; }, bandName, { timeout: 15000 });
  await page.waitForFunction(() => typeof library !== 'undefined' && library.length > 0 && typeof events !== 'undefined' && events.length > 0 && typeof msgs !== 'undefined' && msgs.length > 0, null, { timeout: 20000 });
  await toastsGone(page).catch(() => {});
}
