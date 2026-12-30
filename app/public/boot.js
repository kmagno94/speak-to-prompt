/* Runs before the first paint (AGT-149), so it stays tiny and never throws. Reads what decides how the page looks first: the saved
   theme, whether the tagline is gone (stp-started), and whether this visit opens in another mode (Guide me, Cards, Simple, or a link
   that opens something), where an empty words box would be the wrong screen, so only the title shows. Saves nothing. main.js and
   lib/theme.js set the same things again. data-k is staging's key prefix (lib/channel.js), put in by vite.config.js. */
(function () {
  var html = document.documentElement, k = (document.currentScript && document.currentScript.getAttribute('data-k')) || '';
  function read(store, name) { try { return window[store].getItem(k + name) || ''; } catch (e) { return ''; } }
  var L = 'localStorage', S = 'sessionStorage', theme = read(L, 'jp-theme');
  if (/^(paper|night|classic)$/.test(theme)) html.setAttribute('data-theme', theme);
  if (read(L, 'stp-started') === '1') html.classList.add('used');
  if (k && read(L, 'stp-dev') === '1') html.classList.add('bootdev');
  if (location.hash.length > 1 || read(L, 'stp-simple-keep') === '1' || read(L, 'stp-walk-keep') === '1' || read(L, 'stp-play-keep') === '1' ||
    read(S, 'stp-simple') === '1' || read(S, 'stp-walk') === '1' || read(S, 'stp-play') === '1') html.classList.add('boot-bare');
  /* The app's own script or styles never arrived: say so instead of showing an empty box forever. */
  window.addEventListener('error', function (e) {
    var t = e.target, late = document.getElementById('bootLate');
    if (late && t && (t.tagName === 'SCRIPT' && t.type === 'module')) late.hidden = false;
  }, true);
})();
