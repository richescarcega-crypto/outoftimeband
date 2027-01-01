// The database library's real crash, on purpose (DB-CRASH). SHORTCUT a person can't take: the page's library is handed a
// message through its own connection to the server that the server shouldn't have sent, and stops by itself, in its own
// code; no error is thrown by the test. The two kinds seen on the test server:
//   realCrash: "this read has started" once more than it was asked. It counts below zero (the place named in the log of
//     GD-UNAV, Jan 1; the known trigger, a refused read stopped and started again, ends in the same place);
//   quietCrash: a message it can't read, as a save's connection opens. It stops without its second line, the one with the
//     place, and every later call ends in the same error (as TUT-REMOVE and GO1, Jan 1: one line, several page errors).
// The short names are 10.7.1's own; another version needs its own here, and this says so.
const give = (stream, open, message, then) => `(() => {
  const remote = db._delegate._firestoreClient._onlineComponents.remoteStore, s = remote && remote.${stream};
  if (!s || !s.onMessage || !(${open})) throw new Error('no open connection to crash (or not Firestore 10.7.1)');
  for (let i = 0; i < 2; i++) s.i_(s.Uo)(() => s.onMessage(${message}));   // twice: an answer still on its way takes the first
  ${then}
})()`;
export const realCrash = (page, then = '') => page.evaluate(give('O_', 's.Ho() && remote.x_', "{ targetChange: { targetChangeType: 'ADD', targetIds: [[...remote.D_.keys()][0] || 2] } }", then));
export const quietCrash = (page, then = '') => page.evaluate(give('N_', 's.Ho()', '{}', then));
