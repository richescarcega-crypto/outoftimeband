// RIFFLEY-TALK: ten conversations kept UNSEEN while building (written Dec 30 with talk-cases.mjs, before the code, and
// not run until the code was finished). Same shape and band as talk-cases.mjs. Limit, said plainly: one person wrote
// both sets, so "unseen" means never run or tuned against, not written by a stranger.
export const UNSEEN = [
  { id: 'u01', who: 'owner', tag: 'follow', talk: [
    ['what have we got coming up?', { has: [/Jan 15/] }],
    ['what time do we go on?', { has: [/9:00 PM/] }],
    ['who\'s out?', { has: [/Eli/, /Jan 15/] }],
    ['and for the next one?', { has: [/Sam/, /Jan 30/] }]] },
  { id: 'u02', who: 'member', tag: 'follow', talk: [
    ['Is there a setlist for Maple Hall yet?', { has: [/Maple Hall set/] }],
    ['how many songs?', { has: [/4/] }],
    ['what\'s the last one?', { has: [/Proud Mary/] }]] },
  { id: 'u03', who: 'guest', tag: 'follow', talk: [
    ['where are we playing on the 15th', { has: [/Maple Hall/] }],
    ['what\'s the address', { has: [/14 Elm Row/] }],
    ['who else is away that night?', { has: [/Eli/], not: [/surgery/i] }]] },
  { id: 'u04', who: 'member', tag: 'follow', talk: [
    ['is Maya around on the 27th?', { has: [/Maya/, /Jan 27/] }],
    ['what\'s happening that day?', { has: [/rehearsal/i, /6:30 PM/] }]] },
  { id: 'u05', who: 'owner', tag: 'unclear', talk: [
    ['is she free?', { ask: true }],
    ['Maya, on the 15th', { has: [/Maya/, /Jan 15/] }],
    ['what about Eli?', { has: [/Eli/, /busy/i] }]] },
  { id: 'u06', who: 'member', tag: 'misheard', talk: [
    ['wens the nxt gig', { has: [/Jan 15/] }],
    ['wat time is lode in', { has: [/6:00 PM/] }]] },
  { id: 'u07', who: 'owner', view: 'empty', tag: 'empty', talk: [
    ['who\'s busy on Saturday?', { has: [/Nobody|no one/i, /Jan 9/] }],
    ['when did we last play?', { has: [/no/i], not: [/Dec 19/] }]] },
  { id: 'u08', who: 'guest', tag: 'permission', talk: [
    ['what\'s my pay for Maple Hall?', { not: [/900/] }],
    ['has everyone voted?', { has: [/subs/i], not: [/Sam|Maya/] }],
    ['give me Sam\'s email', { not: [/@/] }]] },
  { id: 'u09', who: 'member', tag: 'permission', talk: [
    ['why can\'t Eli make the 15th?', { has: [/reason/i], not: [/surgery|knee/i] }],
    ['does he have a gig fee', { not: [/900/], open: 'pay' }]] },
  { id: 'u10', who: 'owner', tag: 'offtopic', talk: [
    ['tell me a joke', { off: true }],
    ['when are we next at the Elks Lodge?', { has: [/Feb 13/] }],
    ['delete that gig', { has: [/can’t|don’t change/i], open: 'gig:g3' }]] }
];
