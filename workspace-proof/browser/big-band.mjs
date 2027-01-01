// A busy fictional band for the speed checks: 8 members, 160 songs, 12 setlists of 20, 40 gigs and 20 rehearsals, 300 chat
// messages, 40 contacts and a year of pay (50 payouts). SMALL is a band nearer the usual size.
// SHORTCUTS a customer can't take (named, per CLAUDE.md): the band is started through the screens, then its history and the
// seven bandmates (who have no accounts) are written straight to the local database.
import { listDocs, seed } from './emulator-helpers.mjs';

const NAMES = ['Sam Okafor', 'Eli Brandt', 'Jo Castell', 'Dana Whitlock', 'Maya Trent', 'Rosa Quill', 'Theo Marsh'];
const INST = ['Bass', 'Drums', 'Keys', 'Guitar', 'Vocals', 'Sax', 'Percussion'];
const COLORS = ['#06d6a0', '#f5c518', '#c47dff', '#ff8a5c', '#5ce1e6', '#ff6b9a', '#ff6b6b'];
const A = ['Harbor', 'Paper', 'Copper', 'Midnight', 'Gravel', 'Winter', 'Neon', 'Quiet', 'Broken', 'Golden'];
const B = ['Lights', 'Train', 'River', 'Avenue', 'Letters', 'Engine', 'Garden', 'Signal', 'Window', 'Harvest', 'Ladder', 'Mirror', 'Ferry', 'Orchard', 'Canyon', 'Lantern'];
const KEYS = ['A', 'Bm', 'C', 'D', 'Em', 'F#', 'G'];
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

export const BIG = { mates: 7, songs: 160, sets: 12, dates: 60, msgs: 300, contacts: 40, pays: 50 };
export const SMALL = { mates: 3, songs: 25, sets: 4, dates: 12, msgs: 40, contacts: 6, pays: 3 };
export async function fillBand(testEnv, bandId, uid, N = BIG) {
  const P = 'bands/' + bandId, W = [], put = (p, d) => W.push([P + '/' + p, d]);
  const me = (await listDocs(testEnv, P + '/members'))[uid], ship = (await listDocs(testEnv, P + '/memberships'))[uid];
  const ids = [uid], base = Date.now() - 90 * 864e5;
  NAMES.slice(0, N.mates).forEach((name, i) => {
    const id = 'mate' + i; ids.push(id);
    put('members/' + id, { ...me, name, inst: INST[i], color: COLORS[i], order: 1000 + i, role: 'member', av: name.split(' ').map((x) => x[0]).join(''), ph: '555010' + i, em: `mate${i}@example.test`, bday: '' });
    put('memberships/' + id, { ...ship, uid: id, memberId: id, role: 'member', displayName: name });
  });
  const names = [me.name, ...NAMES.slice(0, N.mates)], M = ids.length, songs = [];
  for (let i = 0; i < N.songs; i++) {
    const id = base + i * 61000, title = A[i % 10] + ' ' + B[Math.floor(i / 10)], det = { keys: false, key: KEYS[i % 7], bpm: 80 + (i % 60), vocal: names[i % M], dur: '3:' + pad(i % 60), yt: '', lyrics: '', discog: '', practice: '', notes: i % 5 ? '' : 'Watch the ending', ts: '4/4' };
    songs.push({ id, title }); put('library/' + id, { id, title, artist: 'The ' + B[i % 16], ...det }); put('songdetails/' + id, det);
  }
  const gigs = [];
  for (let i = 0; i < N.dates; i++) {
    const id = base + 9e6 + i * 61000, days = -2 * N.dates + i * 4, gig = i % 3 !== 2, date = ymd(days);
    if (gig) {
      const venue = ['Pier Street Hall', 'The Blue Lantern', 'Orchard Barn', 'Low Tide Bar'][i % 4]; gigs.push({ id, date, venue });
      put('events/' + id, { id, date, type: 'gig', title: 'Friday at ' + venue, note: venue });
      put('gigdetails/' + id, { venue, street: '12 Pier St', city: 'Ashford, IL', address: '12 Pier St, Ashford, IL', loadin: '6:00 PM', sc: '7:00 PM', settime: '8:00 PM', contact: '', notes: 'Bring the small PA', booking: 'confirmed' });
    } else { put('events/' + id, { id, date, type: 'rehearsal', title: 'Rehearsal', note: 'Room 4', startTime: '7:00 PM', endTime: '9:00 PM', focus: 'New songs' }); put('agendas/' + id, { songs: [], notes: '', startTime: '7:00 PM', endTime: '9:00 PM', focus: 'New songs' }); }
  }
  const ahead = gigs.filter((g) => g.date >= ymd(0)).concat(gigs);
  for (let i = 0; i < N.sets; i++) {
    const id = String(base + 18e6 + i * 61000);
    put('setlists/' + id, { id, name: 'Set ' + (i + 1), gd: '', created: Number(id), linkedGigId: String(ahead[i].id), createdBy: uid, updatedAt: Number(id), updatedBy: uid,
      songs: Array.from({ length: 20 }, (_, j) => { const s = songs[(i * 7 + j) % N.songs]; return { id: Number(id) + j + 0.5, t: s.title, d: '', k: KEYS[j % 7], n: '', libId: s.id }; }) });
  }
  for (let i = 0; i < N.msgs; i++) {
    const t = Date.now() - (N.msgs - i) * 36e5, id = 'm' + String(i).padStart(3, '0');
    put('messages/' + id, { who: ids[i % M], to: 'band', txt: 'Message ' + (i + 1) + ': can we run the ending of ' + songs[i % N.songs].title + ' again on Thursday?', time: '7:0' + (i % 10) + ' PM', day: 'Mon', notificationId: 'n' + i, ts: new Date(t), seenBy: ids });
  }
  for (let i = 0; i < N.pays; i++) {
    const id = base + 27e6 + i * 61000, g = gigs[i % gigs.length];
    put('pay/' + id, { id, date: ymd(-Math.round((i + 1) * 360 / N.pays)), venue: g.venue, gross: 800, exp: 0, gigId: String(g.id), v: 2, lineup: ids.map((m, j) => ({ id: m, name: names[j], cents: 10000, shares: 1 })), costs: [], createdBy: uid, createdByName: me.name, createdAt: id });
  }
  for (let i = 0; i < N.contacts; i++) { const id = base + 36e6 + i * 61000; put('contacts/' + id, { id, name: 'Contact ' + A[i % 10] + ' ' + (i + 1), role: 'Booking', ph: '55502' + pad(i), em: `c${i}@example.test`, note: '', org: 'Pier Street Hall' }); }
  await seed(testEnv, W);
}
