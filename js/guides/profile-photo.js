/** Show me: Add your profile photo (everyone). Mates ⋮ → My profile photo → Choose a photo → Save; it ends on the photo
 *  beside your own name on Mates. */
(function () {
  var G = window.OOT_GUIDE; if (!G) return;
  var media = function () { return document.getElementById('oot-media'); };
  G.add('profile-photo', {
    title: 'Add your profile photo',
    steps: [
      { tab: 'band', target: '#band-roster-menu-btn', text: 'Tap ⋮ for the Mates options.', say: 'Tap the three dots for the Mates options.' },
      { target: '#band-roster-action-sheet .rm-photo', text: 'Tap My profile photo.' },
      { target: '#oot-media .pc-pick-choose', text: 'Tap Choose a photo, then choose a photo from your phone.',
        done: function () { var s = document.querySelector('#oot-media .med-stage'); return !!(s && s.getBoundingClientRect().height > 0); } },
      { target: '#oot-media .med-stage', text: 'Drag the photo so your face sits in the middle.', next: true },
      { target: '#oot-media .med-save', text: 'Tap Save.', done: function () { return !media(); } },
      { get target() { return '#ml .band-member-photo-tap[data-mid="' + window.ME + '"]'; },
        text: 'Done. Your photo is beside your name on Mates and in Chat, on every bandmate’s phone.', final: true }
    ]
  });
})();
