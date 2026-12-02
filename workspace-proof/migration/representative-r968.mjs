// REPRESENTATIVE r968 records — not an export of Out of Time's production data.
//
// No authorized offline snapshot of production exists in this repository, so this file builds records
// in exactly the shapes r968 (production commit 41a64c9) writes, field for field (see MIGRATION-R968.md,
// "What r968 stores"). The six members are r968's built-in roster (hardcoded in r968's index.html, with
// their bundled photos); everything else — gigs, venues, songs, links, chat text, pay, contacts — is
// fictional. Dates are relative to `today` so the band always has a gig coming up.
//
// Shape: { collection: { docId: data } } with Firestore Timestamps as { __ts: millis } — the same JSON
// that export-r968 writes from a Firestore, so a real snapshot can replace this file one for one.

const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');
const key = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

export const R968_MEMBERS = [
  { id: 1, name: 'Jim Loughrie', inst: 'Lead Guitar', av: 'JL', color: '#ff6b6b', photo: 'Jim.png' },
  { id: 2, name: 'Amy Eisenberg Ritz', inst: 'Bass Guitar', av: 'AR', color: '#06d6a0', photo: 'Amy.png' },
  { id: 3, name: 'Rich Escarcega', inst: 'Drums', av: 'RE', color: '#4a9eff', photo: 'Rich.png' },
  { id: 4, name: 'Ed Escarcega', inst: 'Lead Guitar', av: 'EE', color: '#ff8a3c', photo: 'Ed.png' },
  { id: 5, name: 'Rachel Cervantes', inst: 'Vocals', av: 'RC', color: '#ff9ef5', photo: 'Rachel.png' },
  { id: 6, name: 'Zach Dennert', inst: 'Keyboards', av: 'ZD', color: '#00d4d4', photo: 'Zach.png' }
];

/** The gig followed from r968 into the new app ("the familiar gig"). */
export const FAMILIAR = { title: 'Lantern Room Saturday', venue: 'The Lantern Room', setlist: 'Lantern Room — two sets' };

/**
 * @param today Date
 * @param flyerData JPEG data URL of the gig's saved r968 flyer (made by make-r968-flyer in the browser)
 */
export function representativeR968({ today = new Date(), flyerData = '' } = {}) {
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12).getTime();
  const at = (days, h = 12, m = 0) => { const d = new Date(t0 + days * DAY); d.setHours(h, m, 0, 0); return d; };
  const id = (days, n = 0) => String(at(days).getTime() - 40 * DAY + n * 1000);   // r968 ids: String(Date.now()) when it was made
  const ts = (days, h, m) => ({ __ts: at(days, h, m).getTime() });
  const time = (d) => d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const day = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  const G1 = id(16, 1), G2 = id(30, 2), G3 = id(-20, 3), G4 = id(-45, 4), R1 = id(5, 5), B1 = id(10, 6);
  const S1 = id(-3, 7), S2 = id(-2, 8), S3 = id(-60, 9);

  const members = {};
  for (const m of R968_MEMBERS) {
    members[m.name] = { id: m.id, name: m.name, inst: m.inst, av: m.av, color: m.color,
      ph: '555-01' + pad(m.id * 7), em: m.name.split(' ')[0].toLowerCase() + '@example.test', addr: '', bday: '0' + m.id + '-1' + m.id,
      firstPickAt: ts(-300), lastSeenAt: ts(-1), deviceType: m.id % 2 ? 'android' : 'iphone' };
  }
  members['Rich Escarcega'].admin = true;
  // Someone who played with the band before and left (not on r968's built-in roster): fictional.
  members['Lee Former'] = { id: 7, name: 'Lee Former', inst: 'Saxophone', av: 'LF', color: '#c47dff', ph: '', em: '', addr: '', bday: '' };
  members['Rich Escarcega'].bandImagePref = '9';

  const events = {
    [G1]: { id: G1, date: key(at(16)), type: 'gig', title: FAMILIAR.title, note: FAMILIAR.venue },
    [G2]: { id: G2, date: key(at(30)), type: 'gig', title: 'Mill Street Block Party', note: 'Mill Street Commons' },
    [G3]: { id: G3, date: key(at(-20)), type: 'gig', title: 'Harbor Days Festival', note: 'Harbor Green' },
    [G4]: { id: G4, date: key(at(-45)), type: 'gig', title: 'Riverside Grill', note: 'Riverside Grill' },
    [R1]: { id: R1, date: key(at(5)), type: 'rehearsal', title: 'Rehearsal', note: "Rich's garage", startTime: '19:00', endTime: '21:30', focus: 'New songs for the Lantern Room' },
    [B1]: { id: B1, date: key(at(10)), type: 'blackout', title: 'Ed unavailable', note: 'Family trip', memberId: 4, memberName: 'Ed Escarcega', createdBy: 4, createdByName: 'Ed Escarcega' }
  };
  const flyerSaved = at(-4, 21, 15);
  const gigdetails = {
    [G1]: { venue: FAMILIAR.venue, street: '120 Harbor Ave', city: 'Fairview', address: '', loadin: '6:30 PM', sc: '7:30 PM', settime: '8:00 PM', contact: 'Dana (booker) 555-0188', notes: 'Two 50-minute sets. Park behind the building.',
      ...(flyerData ? { flyerData, flyerTemplateKey: 'story-01', flyerFormat: 'story', flyerVenue: FAMILIAR.venue, flyerStreet: '120 Harbor Ave', flyerCity: 'Fairview',
        flyerDateOnly: at(16).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), flyerTimeOnly: '8:00 PM', flyerAddress: '120 Harbor Ave, Fairview',
        flyerDate: at(16).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) + ' · 8:00 PM', flyerAnnouncement: 'LIVE THIS SATURDAY',
        flyerTemplateSrc: 'oot_flyer_story_01_r513.png', flyerTemplateAssetVersion: 'r513', flyerSavedAt: flyerSaved.getTime() } : {}) },
    [G2]: { venue: 'Mill Street Commons', street: '9 Mill St', city: 'Fairview', address: '', loadin: '3:00 PM', sc: '', settime: '4:30 PM', contact: '', notes: 'Outdoor stage, bring the canopy.' },
    [G3]: { venue: 'Harbor Green', street: '1 Pier Rd', city: 'Bayside', address: '', loadin: '1:00 PM', sc: '', settime: '2:00 PM', contact: '', notes: '',
      // An older flyer: a past gig's saved r968 flyer.
      ...(flyerData ? { flyerData, flyerTemplateKey: 'story-01', flyerFormat: 'story', flyerVenue: 'Harbor Green', flyerTimeOnly: '2:00 PM', flyerTemplateSrc: 'oot_flyer_story_01_r513.png', flyerSavedAt: at(-30).getTime() } : {}) },
    [G4]: { venue: 'Riverside Grill', street: '44 River Rd', city: 'Fairview', address: '', loadin: '6:00 PM', sc: '', settime: '7:00 PM', contact: '', notes: '' }
  };

  const songs = [
    ['Neon Highway', 'The Late Arrivals', 'E', 128, '3:42'], ['Paper Lanterns', 'Juno Vale', 'G', 96, '4:05'], ['Gold Coast Shuffle', 'The Tidewaters', 'A', 118, '3:20'],
    ['Midnight Ferry', 'Harbor Lights', 'D', 104, '3:58'], ['Back Porch Stomp', 'Dusty Rails', 'C', 140, '2:55'], ['Silver Mile', 'Juno Vale', 'Bm', 88, '4:30'],
    ['Dance Floor Fever', 'The Groove Merchants', 'F#m', 122, '3:35'], ['Last Call Lullaby', 'Harbor Lights', 'Eb', 72, '3:10'], ['Rocket Radio', 'The Late Arrivals', 'A', 150, '2:48'],
    ['Saturday Static', 'The Tidewaters', 'E', 132, '3:15'], ['Coastline', 'Dusty Rails', 'G', 100, '3:50'], ['Heartbeat Boulevard', 'The Groove Merchants', 'C#m', 116, '4:12']
  ];
  const library = {}, songdetails = {};
  songs.forEach(([title, artist, k, bpm, dur], i) => {
    const sid = String(i + 1);
    const yt = 'https://www.youtube.com/watch?v=oot' + pad(i + 1) + 'demoX';
    const lyrics = 'https://lyrics.example.test/' + title.toLowerCase().replace(/\s+/g, '-');
    library[sid] = { id: i + 1, title, artist, key: k, bpm, dur, vocal: i % 3 === 0 ? 'Rachel' : 'Jim', keys: i % 2 === 0, notes: '', addedBy: (i % 6) + 1, yt, lyrics, discog: '', practice: '' };
    songdetails[sid] = { keys: i % 2 === 0, key: k, bpm, vocal: i % 3 === 0 ? 'Rachel' : 'Jim', dur, yt, lyrics, discog: '', practice: '', notes: i === 0 ? 'Big ending — watch Rich.' : '' };
  });
  const row = (sid, n = '') => { const s = songs[Number(sid) - 1]; return { id: 'r' + sid + '-' + n.length, t: s[0], d: s[4], k: s[2], n, libId: sid }; };
  const setlists = {
    [S1]: { id: S1, name: FAMILIAR.setlist, gd: key(at(16)), created: at(-3).getTime(), linkedGigId: G1,
      // r968 has no set-break rows; bands typed one as a song line. This one is how a break looks in r968.
      songs: [row('1'), row('2', 'Rachel starts a cappella'), row('3'), row('7'), { id: 'brk-1', t: '— SET BREAK —', d: '', k: '', n: '', libId: null }, row('10'), row('4'), row('9', 'Encore if the room is up')] },
    [S2]: { id: S2, name: 'Block Party set', gd: key(at(30)), created: at(-2).getTime(), linkedGigId: G2, songs: [row('5'), row('11'), row('12'), row('6')] },
    [S3]: { id: S3, name: 'Practice list', gd: '', created: at(-60).getTime(), linkedGigId: '', songs: [row('8'), row('2')] }
  };

  const msg = (d, h, m, who, to, txt, extra = {}) => { const dt = at(d, h, m); return { who, to, txt, ts: { __ts: dt.getTime() }, time: time(dt), day: day(dt), notificationId: 'n' + dt.getTime(), seenBy: extra.seenBy || [who], ...extra }; };
  const messages = {
    m00: msg(-200, 20, 0, 7, 'band', 'Thanks for the great years — last show with you all!'),
    m01: msg(-12, 18, 2, 3, 'band', 'Harbor Days paid out — logging it in Pay tonight.'),
    m02: msg(-12, 18, 9, 5, 'band', 'Best crowd of the summer 🎉', { seenBy: [5, 3, 1] }),
    m03: msg(-6, 20, 40, 1, 'band', 'Can we run Silver Mile slower at rehearsal?'),
    m04: msg(-4, 21, 16, 3, 'band', '🎨 Flyer for ' + FAMILIAR.title + ' — share it everywhere!', flyerData ? { image: flyerData, imageKind: 'flyer', shareType: 'flyer:' + G1, exportFilename: 'lantern-room-flyer' } : {}),
    m05: msg(-3, 9, 30, 3, 'band', 'Setlist for the Lantern Room is up.', { shareType: 'setlist:' + S1, exportFilename: 'lantern-room-setlist' }),
    m06: msg(-3, 10, 5, 2, 'band', 'Looks great. I can do the Paper Lanterns harmony.'),
    m07: msg(-2, 19, 0, 6, 'band', 'New patch for Dance Floor Fever is ready.'),
    m08: msg(-1, 8, 15, 4, 'band', "Reminder: I'm out the 10th, family trip."),
    d01: msg(-2, 12, 0, 3, 2, 'Can you bring the spare DI box Saturday?'),
    d02: msg(-2, 12, 7, 2, 3, 'Yes — it is already in the car.'),
    d03: msg(-1, 22, 30, 1, 6, 'Private: thinking about a new amp, keep it quiet.')
  };
  const reactions = { m02: { '🎉': [3, 1, 6] }, m05: { '👍': [2, 5] } };

  const pay = {
    [id(-19, 10)]: { id: Number(id(-19, 10)), date: key(at(-20)), venue: 'Harbor Days Festival', gross: 875, exp: 62.5 },
    [id(-44, 11)]: { id: Number(id(-44, 11)), date: key(at(-45)), venue: 'Riverside Grill', gross: 600, exp: 0 },
    // Before today's six were all in the band (the test says the roster is known only from a year ago).
    [id(-399, 16)]: { id: Number(id(-399, 16)), date: key(at(-400)), venue: 'Spring Fling', gross: 500, exp: 20 },
    // r968 saved it without amounts (an empty form field).
    [id(-89, 17)]: { id: Number(id(-89, 17)), date: key(at(-90)), venue: 'Benefit Night', gross: '', exp: '' }
  };
  const contacts = {
    [id(-90, 12)]: { id: Number(id(-90, 12)), name: 'Dana Booker', role: 'Booker — The Lantern Room', ph: '555-0188', em: 'dana@lanternroom.example', note: 'Prefers texts' },
    [id(-80, 13)]: { id: Number(id(-80, 13)), name: 'Sam Soundco', role: 'Sound engineer', ph: '555-0142', em: '', note: '' }
  };
  const agendas = { [R1]: { songs: ['6', '12'], notes: 'Silver Mile slower; new harmony on Paper Lanterns', startTime: '19:00', endTime: '21:30', focus: 'New songs for the Lantern Room' } };
  const gigdebriefs = { [G3]: { vibe: 'great', well: 'Crowd sang along to Neon Highway', poorly: 'Monitor mix late', payment: 'Paid same day', audience: '300', lastEditedBy: 3, lastEditedAt: at(-19).getTime() } };
  const activity = { 3: { memberId: 3, memberName: 'Rich Escarcega', total: { open: 40, chat: 12 }, byDay: {}, recent: [{ action: 'chat', target: 'band', ts: at(-1).getTime() }], lastSeenAt: at(-1).getTime() } };
  const songpersonal = { '5__Rich_Escarcega': { songId: '5', member: 'Rich Escarcega', notes: 'Count in at 140, half-time feel in the bridge' } };

  // r968-only features without a private-band screen are kept in the archive (see the migration report); important dates move.
  const announcements = { a01: { id: at(-7).getTime(), who: 3, name: 'Rich Escarcega', txt: 'New merch shirts arrive next week', time: '9:00 AM', date: key(at(-7)), dismissedBy: [2] } };
  const suggestions = { s01: { title: 'Harbor Moon', artist: 'Juno Vale', note: 'Good closer?', ytUrl: 'https://www.youtube.com/watch?v=oot99demoX', suggestedBy: 'Rachel Cervantes', suggestedById: 5, votes: 3, voters: [5, 3, 1], created: at(-9).getTime() } };
  const importantDates = {
    i01: { title: "Rachel's birthday", date: '05-15', recurring: true, allDay: true, note: '', color: '#ff9ef5', updated: at(-30).getTime() },
    i02: { title: 'Band photo shoot', date: key(at(9)), recurring: false, allDay: false, startTime: '17:00', endTime: '18:30', note: 'Wear the black shirts', color: '#06d6a0', updated: at(-5).getTime() },
    i03: { title: 'Old merch deadline', date: key(at(-50)), recurring: false, allDay: true, note: '', color: '#06d6a0', updated: at(-60).getTime() }
  };
  const notiflog = { l01: { category: 'chat', title: 'Out of Time', message: 'New setlist', sender: 'Rich Escarcega', senderId: 3, targetIds: [1, 2, 4, 5, 6], targetNames: [], result: 'sent', note: '', ts: ts(-3, 9, 30), tsClient: at(-3, 9, 30).getTime() } };
  const notifprefs = { 'Rich Escarcega': { chat: true, gigs: true, rehearsals: true, quietHours: false } };
  const availability = { [id(9, 14)]: { id: Number(id(9, 14)), who: 4, name: 'Ed Escarcega', startDate: key(at(10)), endDate: key(at(10)), note: 'Family trip' } };
  const proposals = { [id(-30, 18)]: { id: id(-30, 18), type: 'rehearsal', date: key(at(-20)), title: 'Canceled jam', location: '', startTime: '19:00', endTime: '21:00', focus: '', songs: [], notes: '', proposedBy: 1, proposedAt: at(-30).getTime(), status: 'cancelled', expectedResponderIds: [], responses: {}, responseState: {} },
    [id(-1, 15)]: { id: id(-1, 15), type: 'rehearsal', date: key(at(12)), title: 'Extra rehearsal', location: "Rich's garage", startTime: '19:00', endTime: '21:00', focus: 'Block Party set', songs: ['5', '11'], notes: '', proposedBy: 3, proposedAt: at(-1).getTime(), status: 'open', expectedResponderIds: ['1', '2', '4', '5', '6'], responses: { 3: 'yes', 2: 'yes' }, responseState: {} } };

  return {
    meta: { at: t0, kind: 'REPRESENTATIVE r968-format records (fictional except the built-in roster)', today: key(today), familiarGigId: G1, ids: { G1, G2, G3, G4, R1, B1, S1, S2, S3 } },
    collections: { members, events, gigdetails, setlists, library, songdetails, songpersonal, messages, reactions, pay, contacts, agendas, gigdebriefs, activity,
      announcements, suggestions, importantDates, notiflog, notifprefs, availability, proposals }
  };
}
