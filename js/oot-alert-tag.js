// Phone-alert choices as OneSignal tags (Dec 16, PUSH-TAG-LIMIT). Shared by the app (index.html writes them) and the
// alert relay (staging/push-worker reads them), so both always mean the same thing.
//
// OneSignal's free plan may keep as few as 2 tags per person, so a musician in several bands can't have one tag per
// band. Every band's choices go in one tag, 'oot', spilling into 'oot2' when 'oot' is full (TAG_MAX characters each).
// An entry: "<bandId>|<schedule><setlist><direct><chatter>|<quiet from-to in minutes, or empty>|<tz>|<On stage until>"
//   each choice a = alert, r = just keep a record, q = quietly, m = mute; tz = the phone's getTimezoneOffset();
//   On stage until = minutes since 1970 in base 36 (0 = off). Entries are joined by ';'.
// Example: "harbor-st|aaqa|1320-480|-480|0".
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_ALERT_TAG = api;
})(typeof self !== 'undefined' ? self : this, function () {
  var TAG_MAX = 250;
  var KEYS = ['oot', 'oot2'];

  function letter(v) { return v === 'record' ? 'r' : (v === 'mute' ? 'm' : (v === 'quiet' ? 'q' : 'a')); }
  function minutes(t) { var a = String(t || '0:0').split(':'); return Number(a[0]) * 60 + Number(a[1] || 0); }

  /** One band's entry from its notification settings (p.tz: the phone's getTimezoneOffset()). */
  function bandEntry(bandId, p) {
    p = p || {};
    return [String(bandId), letter(p.schedule) + letter(p.setlist) + letter(p.direct) + letter(p.chatter),
      p.quiet && p.quiet.on ? minutes(p.quiet.from) + '-' + minutes(p.quiet.to) : '', Number(p.tz || 0),
      Math.floor(Number(p.onStageUntil || 0) / 60000).toString(36)].join('|');
  }

  function entries(tags) {
    var out = [];
    KEYS.forEach(function (k) { String((tags && tags[k]) || '').split(';').forEach(function (e) { if (e.split('|').length === 5) out.push(e); }); });
    return out;
  }

  /**
   * The tags to write after this band's entry changes: { oot, oot2 } (an empty string removes a tag). This band
   * goes first and the others keep their order; a band that no longer fits is dropped (its alerts use the defaults).
   */
  function pack(tags, bandId, entry) {
    var list = [entry].concat(entries(tags).filter(function (e) { return e.split('|')[0] !== String(bandId); }));
    var out = { oot: '', oot2: '' }, k = 0;
    list.forEach(function (e) {
      while (k < KEYS.length && out[KEYS[k]] && (out[KEYS[k]] + ';' + e).length > TAG_MAX) k++;
      if (k >= KEYS.length || e.length > TAG_MAX) return;
      out[KEYS[k]] = out[KEYS[k]] ? out[KEYS[k]] + ';' + e : e;
    });
    return out;
  }

  /** This band's choices in the relay's older form ("s:a,l:a,d:a,c:a,q:..,tz:..,st:.."), or '' (the defaults). Reads
   *  the one-tag form first, then the older one-tag-per-band form ('oot_<bandId>'). */
  function tagFor(tags, bandId) {
    tags = tags || {};
    var list = entries(tags);
    for (var i = 0; i < list.length; i++) {
      var f = list[i].split('|');
      if (f[0] !== String(bandId) || !/^[arqm]{4}$/.test(f[1])) continue;
      var out = ['s:' + f[1][0], 'l:' + f[1][1], 'd:' + f[1][2], 'c:' + f[1][3]];
      if (/^\d+-\d+$/.test(f[2])) out.push('q:' + f[2]);
      out.push('tz:' + (Number(f[3]) || 0), 'st:' + ((parseInt(f[4], 36) * 60000) || 0));
      return out.join(',');
    }
    return tags['oot_' + bandId] || '';
  }

  return { TAG_MAX: TAG_MAX, KEYS: KEYS, bandEntry: bandEntry, pack: pack, tagFor: tagFor };
});
