// Made-up sample data for the private band workspace proof.
// No real people, bands, songs or accounts. Used only with the local emulator.

export const PROJECT_ID = 'demo-oot-workspace';

export const BANDS = {
  neon: {
    bandId: 'neon-lanterns',
    name: 'The Neon Lanterns',
    ownerUid: 'uid-nl-owner'
  },
  velvet: {
    bandId: 'velvet-static',
    name: 'Velvet Static',
    ownerUid: 'uid-vs-owner'
  }
};

// Each entry becomes bands/{bandId}/memberships/{uid}.
export const MEMBERS = {
  // The Neon Lanterns
  nlOwner:   { bandId: 'neon-lanterns', uid: 'uid-nl-owner',   memberId: 'nl1', role: 'owner',  status: 'active',  displayName: 'Avery Stone' },
  nlAdmin:   { bandId: 'neon-lanterns', uid: 'uid-nl-admin',   memberId: 'nl2', role: 'admin',  status: 'active',  displayName: 'Dakota Reyes' },
  nlMemberA: { bandId: 'neon-lanterns', uid: 'uid-nl-member-a', memberId: 'nl3', role: 'member', status: 'active',  displayName: 'Blake Rivers' },
  nlMemberB: { bandId: 'neon-lanterns', uid: 'uid-nl-member-b', memberId: 'nl4', role: 'member', status: 'active',  displayName: 'Casey Moon' },
  nlGuest:   { bandId: 'neon-lanterns', uid: 'uid-nl-guest',   memberId: 'nl5', role: 'guest',  status: 'active',  displayName: 'Jordan Sub' },
  nlRemoved: { bandId: 'neon-lanterns', uid: 'uid-nl-removed', memberId: 'nl6', role: 'member', status: 'removed', displayName: 'Former Member' },
  // Velvet Static
  vsOwner:   { bandId: 'velvet-static', uid: 'uid-vs-owner',   memberId: 'vs1', role: 'owner',  status: 'active',  displayName: 'Drew Hollis' },
  vsMember:  { bandId: 'velvet-static', uid: 'uid-vs-member',  memberId: 'vs2', role: 'member', status: 'active',  displayName: 'Emery Vale' }
};

// Shapes match the existing app's setlist records ({id,name,gd,songs,created,linkedGigId})
// plus the workspace fields createdBy / updatedAt / updatedBy.
export const SETLISTS = {
  neon: {
    id: 'nl-set-1',
    name: 'Friday at the Pier',
    gd: '',
    songs: [
      { id: 's1', t: 'Lantern Light', d: '3:40', k: 'E', n: '', libId: 101 },
      { id: 's2', t: 'Harbor Static', d: '4:05', k: 'A', n: '', libId: 102 }
    ],
    created: 1700000000000,
    linkedGigId: 'gig-nl-1',
    createdBy: 'nl1'
  },
  velvet: {
    id: 'vs-set-1',
    name: 'Spring Showcase',
    gd: '',
    songs: [
      { id: 's1', t: 'Copper Skyline', d: '3:15', k: 'D', n: '', libId: 201 }
    ],
    created: 1700000000000,
    createdBy: 'vs1'
  }
};

export const SONG_ID = '101';
export const NOTES = {
  memberA: 'Capo 2. Watch the bridge — hold the last chord.',
  memberB: 'Harmony on the second chorus only.'
};
