/* RIVL real fixtures, boot. Load this as a plain (not deferred, not module) script before ../config.js. It does
   nothing unless the address has ?fx=real; then it loads loader.js synchronously, so the clock and fetch are in
   place before RV or HW run. See README.md in this folder. */
(function () {
  try { if (new URLSearchParams(location.search).get('fx') !== 'real') return; } catch (e) { return; }
  var src = (document.currentScript && document.currentScript.src) || '';
  window.RVREAL_BASE = src.replace(/boot\.js(\?.*)?$/, '');
  var x = new XMLHttpRequest(); x.open('GET', src.replace(/boot\.js(\?.*)?$/, 'loader.js'), false); x.send();
  if (x.status === 200) (0, eval)(x.responseText + '\n//# sourceURL=' + src.replace(/boot\.js(\?.*)?$/, 'loader.js'));
}());
