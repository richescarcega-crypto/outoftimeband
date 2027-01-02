/**
 * LATER-PARTS (FIRST-OPEN-SPEED, Dec 29): parts nobody needs at sign-in load right after the first screen is up, so a new
 * phone on a slow signal gets in sooner. In index.html they are <script type="oot/later" src="…">: the phone doesn't fetch
 * those by itself, the builds still stamp their version, and the offline copy still saves them on install, so Stage mode's
 * spoken words work with no signal. They load once, in page order. Code that uses one checks it's there first.
 * _ootLater() starts them at once (or says they're ready): await it before using a part straight after opening.
 */
(function () {
  if (window._ootLater) return;
  var ready = null, missed = [];
  window._ootLater = function () {
    if (ready) { missed.splice(0).forEach(function (again) { again(); }); return ready; }   // asked for again: the ones that failed are tried now
    var tags = Array.prototype.slice.call(document.querySelectorAll('script[type="oot/later"]'));
    ready = Promise.all(tags.map(function (t) {
      return new Promise(function (done) {
        var tries = 0;
        (function get() {
          var s = document.createElement('script');
          s.async = false; s.src = t.getAttribute('src');
          s.onload = function () { done(true); };
          // A dropped signal: try again, waiting longer each time, up to a minute between tries.
          s.onerror = function () {
            s.remove(); var t1, again = function () { clearTimeout(t1); var i = missed.indexOf(again); if (i >= 0) missed.splice(i, 1); get(); };
            missed.push(again); t1 = setTimeout(again, Math.min(60000, 3000 * Math.pow(2, tries++)));
          };
          document.head.appendChild(s);
        })();
      });
    })).then(function () { try { window.dispatchEvent(new Event('oot-later')); } catch (e) {} return true; });
    return ready;
  };
  function soon() { setTimeout(window._ootLater, 300); }
  if (document.readyState === 'complete') soon(); else window.addEventListener('load', soon);
})();
