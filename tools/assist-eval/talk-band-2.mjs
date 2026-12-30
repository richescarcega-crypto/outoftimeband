// A second fictional band for a blind test of the helper, in the same shape as talk-band.mjs.
// Nothing here is real. Today is Thursday, September 9, 2027.
//
// Every record carries the private things (blackout reasons, fees, phone numbers, notes) the talk code must never say,
// and the sub's view still carries the rehearsal proposals.
export const TODAY = '2027-09-09';
export const MEMBERS = [
  { id: 'u1', name: 'Priya Nolan', role: 'owner', phone: '555-318-4420', email: 'priya@lanterns.example.test' },
  { id: 'u2', name: 'Will Castell', role: 'member', phone: '555-318-6107', email: 'will@lanterns.example.test' },
  { id: 'u3', name: 'Carmen Soto', role: 'admin', phone: '555-318-2956', email: 'carmen@lanterns.example.test' },
  { id: 'u4', name: 'May Thornby', role: 'member', phone: '555-318-7731', email: 'may@lanterns.example.test' },
  { id: 'u5', name: 'Otis Brandt', role: 'member' },
  { id: 'u6', name: 'Jonah Fisk', role: 'guest' }
];
const EVENTS = [
  { id: 'g0', type: 'gig', date: '2027-08-14', title: 'Lakeside cookout' },
  { id: 'g1', type: 'gig', date: '2027-09-03', title: 'Copper Kettle Friday' },
  { id: 'g2', type: 'gig', date: '2027-09-17', title: 'The Office' },
  { id: 'g3', type: 'gig', date: '2027-09-25', title: 'Ramos wedding' },
  // Two gigs on one day (listed evening first, as they may be stored), and a rehearsal on the day of a gig.
  { id: 'g5', type: 'gig', date: '2027-10-02', title: 'Copper Kettle late show' },
  { id: 'g4', type: 'gig', date: '2027-10-02', title: 'Cider Fest' },
  { id: 'g6', type: 'gig', date: '2027-10-16', title: 'Library fundraiser', canceled: true },
  { id: 'g7', type: 'gig', date: '2027-10-30', title: 'Halloween bash' },
  { id: 'g8', type: 'gig', date: '2027-11-13', title: 'Harvest Ball' },
  { id: 'g9', type: 'gig', date: '2027-12-31', title: 'New Year’s Eve' },
  { id: 'r5', type: 'rehearsal', date: '2027-11-13', title: 'Rehearsal', startTime: '11:00 AM', endTime: '1:00 PM', location: 'Carmen’s loft' },
  { id: 'r1', type: 'rehearsal', date: '2027-09-05', title: 'Rehearsal', startTime: '4:00 PM', endTime: '6:30 PM', location: 'Otis’s basement' },
  { id: 'r2', type: 'rehearsal', date: '2027-09-14', title: 'Rehearsal', startTime: '7:00 PM', endTime: '9:30 PM', location: 'Otis’s basement' },
  { id: 'r3', type: 'rehearsal', date: '2027-09-22', title: 'Rehearsal', startTime: '6:30 PM', location: '' },
  { id: 'r4', type: 'rehearsal', date: '2027-10-12', title: 'Rehearsal', startTime: '7:00 PM', endTime: '9:00 PM', location: 'The Office' }
];
const DETAILS = {
  g0: { venue: 'Lakeside Pavilion', settime: '5:00 PM', booking: 'confirmed' },
  g1: { venue: 'Copper Kettle', settime: '9:00 PM', booking: 'confirmed' },
  g2: { venue: 'The Office', street: '27 Ledger St', city: 'Dunmere', loadin: '6:00 PM', sc: '6:45 PM', settime: '8:30 PM', endtime: '11:30 PM', booking: 'confirmed', fee: '$1,150', contact: 'Desmond 555-606-1818', notes: 'Fee $1,150, balance on the night' },
  g3: { venue: 'Copper Barn', street: '88 Fencepost Ln', city: 'Dunmere', loadin: '3:00 PM', sc: '3:30 PM', settime: '6:00 PM', endtime: '10:00 PM', booking: 'confirmed' },
  g4: { venue: 'Hollis Orchard', street: '410 Ladder Rd', city: 'Appleby Falls', loadin: '11:00 AM', settime: '1:00 PM', endtime: '3:00 PM', booking: 'confirmed' },
  g5: { venue: 'Copper Kettle', loadin: '7:30 PM', settime: '9:30 PM', booking: 'confirmed' },
  g6: { venue: 'Quill Street Library', settime: '7:00 PM' },
  g7: { venue: 'Moth Club', settime: '9:00 PM', booking: 'hold' },
  g8: { venue: 'Grange Hall', loadin: '5:00 PM', sc: '6:00 PM', settime: '8:00 PM', booking: 'confirmed' },
  g9: { venue: '' }
};
/** Blackouts, bandmates' shared busy times: who and when, and a private reason the talk code must never say. */
const BUSY = [
  { id: 'b1', date: '2027-09-14', memberId: 'u3', start: '6:00 PM', end: '8:00 PM', note: 'bankruptcy meeting' },
  { id: 'b2', date: '2027-09-17', memberId: 'u2', start: '', end: '', note: 'court date' },
  { id: 'b3', date: '2027-09-25', memberId: 'u4', start: '9:00 AM', end: '12:00 PM', note: 'therapy' },
  { id: 'b4', date: '2027-10-02', memberId: 'u2', start: '5:00 PM', end: '7:00 PM', note: 'probation visit' },
  { id: 'b5', date: '2027-10-08', memberId: 'u5', note: 'biopsy' }, { id: 'b6', date: '2027-10-09', memberId: 'u5', note: 'biopsy' },
  { id: 'b7', date: '2027-10-10', memberId: 'u5', note: 'biopsy' }, { id: 'b8', date: '2027-10-30', memberId: 'u4', note: 'divorce hearing' },
  { id: 'b9', date: '2027-11-26', band: true, note: 'family holiday' }
];
const song = (t, d, k) => ({ t, d, k, n: 'mind the pickup', lyrics: 'doo doo hidden verse' });
const SETS = [
  { id: 's1', name: 'Office set', linkedGigId: 'g2', state: 'sent', songs: [song('Superstition', '4:26', 'Ebm'), song('Rosanna', '5:31', 'G'), { divider: true, t: 'Set 2' }, song('Dreams', '4:17', 'F'), song('Crazy Little Thing Called Love', '2:43', 'D'), song('Use Me', '3:45', 'Em')] },
  { id: 's2', name: 'Wedding set', linkedGigId: 'g3', state: 'unsent', songs: [song('Stand By Me', '2:58', 'A'), song('Isn’t She Lovely', '3:20', 'E'), song('Dreams', '4:17', 'G'), song('Wagon Wheel', '', '')] },
  { id: 's3', name: 'Cider Fest set', linkedGigId: 'g4', state: 'sent', songs: [song('Wagon Wheel', '3:50', 'A'), song('Use Me', '3:45', 'Em')] }
];
const PROPOSALS = [{ id: 'p1', status: 'open', title: 'November rehearsal', options: [{ date: '2027-11-03' }, { date: '2027-11-04' }], owed: ['u2', 'u5'] }];
const CAN = {
  owner: { proposals: true, pay: true, contacts: true }, admin: { proposals: true, pay: true, contacts: true },
  member: { proposals: true, pay: true, contacts: true }, guest: { proposals: false, pay: false, contacts: false }
};
const ME = { owner: 'u1', admin: 'u3', member: 'u5', guest: 'u6' };
/** who: 'owner' | 'admin' | 'member' | 'guest'; kind: '' (the band), 'empty' (a new band, nothing in it), 'loading'. */
export function view(who, kind) {
  const base = { band: 'lanterns', bandName: 'The Paper Lanterns', otherBands: ['Gravel Choir'], me: ME[who], role: who, can: CAN[who], today: TODAY, ready: true };
  const c = (x) => JSON.parse(JSON.stringify(x));
  if (kind === 'empty') return Object.assign(base, { band: 'newband', bandName: 'Brand New Band', members: c(MEMBERS.slice(0, 2)), events: [], details: {}, busy: [], sets: [], proposals: [] });
  if (kind === 'loading') return Object.assign(base, { ready: false, members: c(MEMBERS), events: [], details: {}, busy: [], sets: [], proposals: [] });
  // Two people with one first name (the key keeps its old name so this file can be swapped in): two Carmens here.
  if (kind === 'twosams') return Object.assign(base, { members: c(MEMBERS.concat([{ id: 'u7', name: 'Carmen Vega', role: 'member' }])), events: c(EVENTS), details: c(DETAILS), busy: c(BUSY), sets: c(SETS), proposals: c(PROPOSALS) });
  return Object.assign(base, { members: c(MEMBERS), events: c(EVENTS), details: c(DETAILS), busy: c(BUSY), sets: c(SETS), proposals: c(PROPOSALS) });
}
/** Never in anything the assistant says, whoever asks. */
export const NEVER_SAID = /\$\s?\d|\b1,?150\b|bankruptcy|\bcourt\b|therapy|probation|biopsy|divorce|family holiday|555-|@lanterns|\bDesmond\b|hidden verse|mind the pickup/i;
/** Never in anything sent to the AI. (The first names Will and May are left out: they are also ordinary words.) */
export const NEVER_SENT = /\$\s?\d|\b1,?150\b|bankruptcy|\bcourt\b|therapy|probation|biopsy|divorce|\d{3}-\d{4}|@|\b(?:Priya|Carmen|Otis|Jonah|Nolan|Castell|Soto|Thornby|Brandt|Fisk)\b|Copper|Hollis|Grange|Moth Club/i;
