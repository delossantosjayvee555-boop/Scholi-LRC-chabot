/* Focus management for every modal dialog ([role=dialog][aria-modal=true]).
   The markup already promises "modal"; without this, Tab walked out into the page behind it and focus was lost on close.
   - opening: remember the element that had focus
   - Tab / Shift+Tab: loop inside the top-most open dialog
   - closing: return focus to the opener if it is still on the page
   Escape and the Close buttons keep the handlers each page already has. */
(function () {
  'use strict';
  var SEL = '[role="dialog"][aria-modal="true"]';
  var FOCUSABLE = 'a[href],button,input,select,textarea,summary,[tabindex]:not([tabindex="-1"])';
  var openers = new Map();
  var lastOutside = null; // the page already focuses into the dialog before the observer runs, so track focus outside dialogs
  document.addEventListener('focusin', function (e) { if (!e.target.closest || !e.target.closest(SEL)) lastOutside = e.target; }, true);
  function isOpen(d) {
    if (d.hidden) return false;
    var cs = getComputedStyle(d);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && d.getClientRects().length > 0;
  }
  function focusables(d) {
    return Array.prototype.filter.call(d.querySelectorAll(FOCUSABLE), function (e) {
      return !e.disabled && e.tabIndex >= 0 && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    });
  }
  function topDialog() {
    var open = Array.prototype.filter.call(document.querySelectorAll(SEL), isOpen);
    return open.length ? open[open.length - 1] : null;
  }
  function sync(d) {
    var open = isOpen(d), known = openers.has(d);
    if (open && !known) {
      var a = document.activeElement;
      var from = a && a !== document.body && !d.contains(a) ? a : lastOutside;
      openers.set(d, from && document.contains(from) ? from : null);
      if (!d.contains(document.activeElement)) {
        var f = focusables(d)[0];
        if (f) setTimeout(function () { if (isOpen(d) && !d.contains(document.activeElement)) f.focus(); }, 0);
      }
    } else if (!open && known) {
      var back = openers.get(d); openers.delete(d);
      if (back && document.contains(back)) setTimeout(function () { if (!topDialog()) back.focus(); }, 0);
    }
  }
  function watch(d) {
    new MutationObserver(function () { sync(d); }).observe(d, { attributes: true, attributeFilter: ['hidden', 'class', 'style'] });
    sync(d);
  }
  function init() { Array.prototype.forEach.call(document.querySelectorAll(SEL), watch); }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab' || e.defaultPrevented) return;
    var d = topDialog(); if (!d) return;
    var f = focusables(d); if (!f.length) { e.preventDefault(); return; }
    var first = f[0], last = f[f.length - 1], a = document.activeElement;
    if (!d.contains(a)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
