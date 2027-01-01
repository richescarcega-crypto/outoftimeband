// YOUTUBE-LINK: what the band can type for its Facebook, Instagram and YouTube, and how a phone opens each one.
// The functions are read out of js/oot-app.js (it isn't a module) and run on their own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../../js/oot-app.js', import.meta.url), 'utf8');
const fn = (n) => { const m = src.match(new RegExp('^function ' + n + '\\([\\s\\S]*?^}', 'm')); assert.ok(m, n); return m[0]; };
const { clean, launch } = new Function(fn('_ootSocialHref') + fn('_ootSocialLaunchUrl') + fn('_ootCleanBandLink') + 'return { clean: _ootCleanBandLink, launch: _ootSocialLaunchUrl };')();
const yt = (v) => clean('youtube', v), P = 'https://www.youtube.com/';

test('YT-U1 a band\'s YouTube page, however it is typed or copied', () => {
  for (const [typed, want] of [['@copperlane', P + '@copperlane'], ['copperlane', P + '@copperlane'], ['copper.lane-band', P + '@copper.lane-band'],
    ['youtube.com/@copperlane', 'https://youtube.com/@copperlane'], ['http://m.youtube.com/@copperlane', 'https://m.youtube.com/@copperlane'],
    [P + '@copperlane?si=AbC123&feature=shared', P + '@copperlane'], [P + '@copperlane/videos', P + '@copperlane/videos'],
    [P + 'channel/UCabc_123', P + 'channel/UCabc_123'], [P + 'c/CopperLane', P + 'c/CopperLane'], [P + 'user/copperlane', P + 'user/copperlane'], [P + 'copperlane', P + 'copperlane'], ['', '']])
    assert.equal(yt(typed), want, typed);
});
test('YT-U2 one video, another site or no page at all is refused, not saved', () => {
  for (const v of ['https://youtu.be/abc123', P + 'watch?v=abc123', P + 'shorts/abc', P + 'playlist?list=x', P + 'live/x', 'youtube.com', P, P + '@', 'https://youtube.com.evil.example/@x', 'https://example.com/@band', 'javascript:alert(1)', 'my band page'])
    assert.equal(yt(v), null, v);
});
test('YT-U3 Facebook and Instagram are read as before', () => {
  assert.equal(clean('facebook', 'facebook.com/copperlane?mibextid=1'), 'https://facebook.com/copperlane');
  assert.equal(clean('instagram', '@copperlane'), 'https://www.instagram.com/copperlane/');
  assert.equal(clean('facebook', P + '@copperlane'), null); assert.equal(clean('instagram', P + '@copperlane'), null);
});
test('YT-U4 Android opens it in place (one Back returns to Home); other phones in a new tab', () => {
  assert.deepEqual(launch(P + '@copperlane?si=x', 'youtube', 'Mozilla/5.0 (Linux; Android 14)'), { how: 'here', url: P + '@copperlane' });
  assert.deepEqual(launch(P + '@copperlane', 'youtube', 'Mozilla/5.0 (iPhone)'), { how: 'tab', url: P + '@copperlane' });
});
