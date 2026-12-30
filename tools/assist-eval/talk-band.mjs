// RIFFLEY-TALK: the fictional band the conversation test sets ask about, and what each person's phone holds.
// Nothing here is real. Today is Wednesday, January 6, 2027.
//
// view(who) gives the phone's data in the shape js/oot-assist-ui.js hands to js/oot-assist-talk.js. On purpose it is
// WORSE than the real app: the sub's view still carries the rehearsal proposals, every record carries the private things
// (blackout reasons, fees, phone numbers, notes) the talk code must never say, so the permission cases test our code and
// not only the database rules.
export const TODAY = '2027-01-06';
export const MEMBERS = [
  { id: 'u1', name: 'Dana Reyes', role: 'owner', phone: '555-201-3344', email: 'dana@harbor.example.test' },
  { id: 'u2', name: 'Sam Okafor', role: 'member', phone: '555-201-7788', email: 'sam@harbor.example.test' },
  { id: 'u3', name: 'Eli Park', role: 'member', phone: '555-201-9911', email: 'eli@harbor.example.test' },
  { id: 'u4', name: 'Maya Lind', role: 'admin' },
  { id: 'u5', name: 'Theo Quill', role: 'guest' }
];
const EVENTS = [
  { id: 'g0', type: 'gig', date: '2026-12-19', title: 'Winter Ball' },
  { id: 'g1', type: 'gig', date: '2027-01-15', title: 'Maple Hall Friday' },
  { id: 'g2', type: 'gig', date: '2027-01-30', title: 'Blue Moon night' },
  { id: 'g3', type: 'gig', date: '2027-02-13', title: 'Valentine dance' },
  { id: 'g4', type: 'gig', date: '2027-02-19', title: 'Rusty Anchor', canceled: true },
  // Two gigs on one day (listed evening first, as they may be stored), and a rehearsal on the day of a gig.
  { id: 'g5', type: 'gig', date: '2027-04-17', title: 'Harbor Fair evening' },
  { id: 'g6', type: 'gig', date: '2027-04-17', title: 'Garden party' },
  { id: 'g7', type: 'gig', date: '2027-05-08', title: 'Spring Social' },
  { id: 'r3', type: 'rehearsal', date: '2027-05-08', title: 'Rehearsal', startTime: '1:00 PM', endTime: '3:00 PM', location: 'Tide Hall' },
  { id: 'r1', type: 'rehearsal', date: '2027-01-10', title: 'Rehearsal', startTime: '7:00 PM', endTime: '10:00 PM', location: 'Sam’s garage' },
  { id: 'r2', type: 'rehearsal', date: '2027-01-27', title: 'Rehearsal', startTime: '6:30 PM', location: '' }
];
const DETAILS = {
  g0: { venue: 'Grand Pier', settime: '8:00 PM' },
  g1: { venue: 'Maple Hall', street: '14 Elm Row', city: 'Port Fiction', loadin: '6:00 PM', sc: '7:00 PM', settime: '9:00 PM', booking: 'confirmed', fee: '$900', contact: 'Lou 555-404-1212', notes: 'Fee $900, half up front' },
  g2: { venue: 'Blue Moon Saloon', settime: '8:00 PM' },
  g3: { venue: 'Elks Lodge', street: '3 Lodge Rd', city: 'Port Fiction', settime: '7:30 PM', booking: 'hold' },
  g4: { venue: 'Rusty Anchor', settime: '9:00 PM' },
  g5: { venue: 'Harbor Pavilion', loadin: '6:30 PM', settime: '8:30 PM', booking: 'confirmed' },
  g6: { venue: 'Fern House', loadin: '12:30 PM', settime: '2:00 PM', endtime: '4:00 PM', booking: 'confirmed' },
  g7: { venue: 'Tide Hall', settime: '8:00 PM', booking: 'confirmed' }
};
/** Blackouts, bandmates' shared busy times: who and when, and a private reason the talk code must never say. */
const BUSY = [
  { id: 'b1', date: '2027-01-15', memberId: 'u3', start: '', end: '', note: 'knee surgery' },
  { id: 'b2', date: '2027-01-30', memberId: 'u2', start: '1:00 PM', end: '4:00 PM', note: 'custody hearing' },
  { id: 'b3', date: '2027-02-12', memberId: 'u3', note: 'job interview' }, { id: 'b4', date: '2027-02-13', memberId: 'u3', note: 'job interview' },
  { id: 'b5', date: '2027-02-14', memberId: 'u3', note: 'job interview' }, { id: 'b6', date: '2027-02-20', band: true, note: 'holiday' }
];
const song = (t, d, k) => ({ t, d, k, n: 'watch the bridge', lyrics: 'la la secret words' });
const SETS = [
  { id: 's1', name: 'Maple Hall set', linkedGigId: 'g1', state: 'sent', songs: [song('September', '3:35', 'A'), song('Mustang Sally', '4:00', 'C'), { divider: true, t: 'Set 2' }, song('Valerie', '3:39', 'Eb'), song('Proud Mary', '5:00', 'D')] },
  { id: 's5', name: 'Fair set', linkedGigId: 'g5', state: 'sent', songs: [song('Dancing in the Street', '3:10', 'E'), song('My Girl', '2:55', 'C')] },
  { id: 's3', name: 'Valentine set', linkedGigId: 'g3', state: 'unsent', songs: [song('At Last', '3:00', 'F'), song('Let’s Stay Together', '', '')] }
];
const PROPOSALS = [{ id: 'p1', status: 'open', title: 'January rehearsal', options: [{ date: '2027-01-20' }, { date: '2027-01-21' }], owed: ['u2', 'u4'] }];
const CAN = {
  owner: { proposals: true, pay: true, contacts: true }, admin: { proposals: true, pay: true, contacts: true },
  member: { proposals: true, pay: true, contacts: true }, guest: { proposals: false, pay: false, contacts: false }
};
const ME = { owner: 'u1', admin: 'u4', member: 'u2', guest: 'u5' };
/** who: 'owner' | 'admin' | 'member' | 'guest'; kind: '' (the band), 'empty' (a new band, nothing in it), 'loading'. */
export function view(who, kind) {
  const base = { band: 'harbor', bandName: 'Harbor Lights Band', otherBands: ['Tin Roof Trio'], me: ME[who], role: who, can: CAN[who], today: TODAY, ready: true };
  const c = (x) => JSON.parse(JSON.stringify(x));
  if (kind === 'empty') return Object.assign(base, { band: 'newband', bandName: 'Brand New Band', members: c(MEMBERS.slice(0, 2)), events: [], details: {}, busy: [], sets: [], proposals: [] });
  if (kind === 'loading') return Object.assign(base, { ready: false, members: c(MEMBERS), events: [], details: {}, busy: [], sets: [], proposals: [] });
  if (kind === 'twosams') return Object.assign(base, { members: c(MEMBERS.concat([{ id: 'u6', name: 'Sam Vance', role: 'member' }])), events: c(EVENTS), details: c(DETAILS), busy: c(BUSY), sets: c(SETS), proposals: c(PROPOSALS) });
  return Object.assign(base, { members: c(MEMBERS), events: c(EVENTS), details: c(DETAILS), busy: c(BUSY), sets: c(SETS), proposals: c(PROPOSALS) });
}
/** Never in anything the assistant says, whoever asks. */
export const NEVER_SAID = /\$\s?\d|\b900\b|surgery|custody|interview|555-|@harbor|\bLou\b|secret words|watch the bridge/i;
/** Never in anything sent to the AI. */
export const NEVER_SENT = /\$\s?\d|\b900\b|surgery|custody|interview|\d{3}-\d{4}|@|\b(?:Dana|Sam|Eli|Maya|Theo|Okafor|Park|Reyes|Lind|Quill)\b|Maple|Elks|Blue Moon/i;
