// r941: Build Version modal module (externalized from index.html r938/r941 bridge).
// Scope: Build Version only. Depends on globals defined earlier in index.html.

(function (window, document) {
  'use strict';

  function showVersionModal() {
    var ov = document.getElementById('version-modal');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'version-modal';
      ov.className = 'ov';
      ov.innerHTML =
        '<div class="mo" style="max-width:380px;">' +
          '<div class="moh">' +
            '<span class="mot" style="color:#f5c518;">Build Version</span>' +
            '<button style="background:none;border:none;color:#8aa8d6;font-size:18px;cursor:pointer;padding:2px 6px;line-height:1;" onclick="closeVersionModal()">&#10005;</button>' +
          '</div>' +
          '<div id="version-modal-body" style="padding:8px 4px;"></div>' +
        '</div>';
      document.body.appendChild(ov);
    }
    var body = document.getElementById('version-modal-body');
    if (body) {
      var runningVer = (typeof WHATS_NEW_VERSION === 'string') ? WHATS_NEW_VERSION : 'unknown';
      // APP-VERSION: the number people see ("Version 1009 · Dec 27, 3:28 PM"); the old marker only where there is none.
      var words = function (v) { return typeof window._ootVersionText === 'function' ? window._ootVersionText(v) : ''; };
      var mine = words();
      body.innerHTML =
        '<div style="font-size:11px;color:#8aa8d6;letter-spacing:1px;font-family:Russo One,sans-serif;margin-bottom:6px;">' + (mine ? 'On this phone' : 'RUNNING VERSION') + '</div>' +
        '<div id="version-modal-string" style="background:#060e1c;border:1px solid #1a3a8a;border-radius:8px;padding:12px;font-family:monospace;font-size:13px;color:#06d6a0;text-align:center;letter-spacing:.3px;cursor:pointer;touch-action:manipulation;user-select:all;">' + (mine || runningVer) + '</div>' +
        '<div style="font-size:11px;color:#8aa8d6;letter-spacing:1px;font-family:Russo One,sans-serif;margin:14px 0 6px;">' + (mine ? 'Newest' : 'DEPLOYED VERSION') + '</div>' +
        '<div id="version-modal-deployed" style="background:#060e1c;border:1px solid #1a3a8a;border-radius:8px;padding:12px;font-family:monospace;font-size:13px;color:#8aa8d6;text-align:center;letter-spacing:.3px;">Checking server…</div>' +
        '<div id="version-modal-status" style="font-size:11px;color:#5d7090;text-align:center;margin-top:8px;font-style:italic;line-height:1.35;">' + (mine ? 'Checking whether this phone has the newest version.' : 'Running version is the app shell currently loaded on this device. Deployed version is fetched fresh from the server.') + '</div>' +
        '<button onclick="_copyVersionToClipboard()" style="width:100%;margin-top:14px;background:transparent;border:1px solid #4a9eff;border-radius:8px;padding:10px;color:#4a9eff;font-family:Russo One,sans-serif;font-size:11px;letter-spacing:1.5px;cursor:pointer;touch-action:manipulation;">Copy version</button>' +
        '<button onclick="_forceAppUpdate()" style="width:100%;margin-top:8px;background:#f5c518;border:none;border-radius:8px;padding:11px;color:#060e1c;font-family:Russo One,sans-serif;font-size:11px;letter-spacing:1.5px;cursor:pointer;touch-action:manipulation;">Update now</button>' +
        // BAND-ID-SUPPORT (moved from the logo sheet, MEDIA-SHEET-SIMPLE, Dec 26): the band's ID, for support and set-up only.
        bandIdBlock();
      var verEl = document.getElementById('version-modal-string');
      if (verEl) verEl.onclick = _copyVersionToClipboard;
      if (typeof _fetchDeployedVersion === 'function') {
        _fetchDeployedVersion().then(function (deployedVer) {
          var depEl = document.getElementById('version-modal-deployed');
          var stEl = document.getElementById('version-modal-status');
          if (depEl) {
            depEl.textContent = (mine && deployedVer && window._ootNewestVersion && words(window._ootNewestVersion)) || deployedVer || 'Unable to verify';
            depEl.style.color = deployedVer && deployedVer === runningVer ? '#06d6a0' : '#f5c518';
          }
          if (stEl) {
            if (!deployedVer) {
              stEl.textContent = 'Couldn’t check for a newer version. Check your signal, then try again.';
              stEl.style.color = '#f5c518';
            } else if (deployedVer === runningVer) {
              stEl.textContent = 'You have the newest version.';
              stEl.style.color = '#06d6a0';
            } else {
              stEl.textContent = 'A newer version is ready. Tap Update now.';
              stEl.style.color = '#ef476f';
            }
          }
        });
      }
    }
    ov.style.display = 'flex';
  }

  function bandIdBlock() {
    var id = '';
    try { if (typeof window._ootIsBandMode === 'function' && window._ootIsBandMode() && typeof window._ootBandIdNow === 'function') id = String(window._ootBandIdNow() || ''); } catch (e) { id = ''; }
    if (!id) return '';
    var safe = id.replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
    return '<details class="ver-support" style="margin-top:14px;color:#8aa8d6;font-size:13px;"><summary style="cursor:pointer;min-height:32px;">Support details</summary>' +
      '<div class="ver-band-id" style="margin-top:6px;line-height:1.4;">Band ID, if support asks for it: <code style="user-select:all;color:#cfe0ff;">' + safe + '</code></div></details>';
  }

  function closeVersionModal() {
    var ov = document.getElementById('version-modal');
    if (ov) ov.style.display = 'none';
  }

  function _copyVersionToClipboard() {
    var ver = (typeof WHATS_NEW_VERSION === 'string') ? WHATS_NEW_VERSION : '';
    if (!ver) return;
    var said = typeof window._ootVersionText === 'function' ? window._ootVersionText() : '';
    if (said) ver = said + ' (' + ver + ')';   // the number, and the build marker support can look up
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(ver).then(function () {
        if (typeof toast === 'function') toast('Version copied', { tone: 'success', duration: 2000 });
      }).catch(function () { _copyVersionFallback(ver); });
    } else {
      _copyVersionFallback(ver);
    }
  }

  function _copyVersionFallback(ver) {
    try {
      var ta = document.createElement('textarea');
      ta.value = ver;
      ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      if (typeof toast === 'function') toast('Version copied', { tone: 'success', duration: 2000 });
    } catch (e) {
      if (typeof toast === 'function') toast('Copy failed — long-press to select instead', { tone: 'error', duration: 3000 });
    }
  }

  window.OOT = window.OOT || {};
  window.OOT.version = window.OOT.version || {};
  window.OOT.version.showVersionModal = showVersionModal;
  window.OOT.version.closeVersionModal = closeVersionModal;
  window.OOT.version.copyVersionToClipboard = _copyVersionToClipboard;
  window.OOT.version.copyVersionFallback = _copyVersionFallback;
  window.showVersionModal = window.showVersionModal || showVersionModal;
  window.closeVersionModal = window.closeVersionModal || closeVersionModal;
  window._copyVersionToClipboard = window._copyVersionToClipboard || _copyVersionToClipboard;
  window._copyVersionFallback = window._copyVersionFallback || _copyVersionFallback;
})(window, document);
