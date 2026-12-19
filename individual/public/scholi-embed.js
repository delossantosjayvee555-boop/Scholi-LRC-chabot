/* SCHOLI — embedding helper (Microsoft Teams tab / third-party site iframe).
   Does nothing on a normal visit. Inside a frame it (1) marks the page as embedded for CSS and
   (2) tries to initialize the vendored TeamsJS: Microsoft requires app.initialize() or Teams will not show the tab.
   Outside Teams the initialize call simply times out and is ignored. No data leaves the page here. */
(() => {
  'use strict';
  let framed = false;
  try { framed = window.self !== window.top; } catch (_) { framed = true; }
  if (!framed) return;

  const root = document.documentElement;
  root.classList.add('scholi-embedded');

  const s = document.createElement('script');
  s.src = '/vendor/teams-js/MicrosoftTeams.min.js';
  s.async = true;
  s.onload = async () => {
    const t = window.microsoftTeams;
    if (!t || !t.app) return;
    try {
      await Promise.race([t.app.initialize(), new Promise((_, no) => setTimeout(() => no(new Error('not-teams')), 4000))]);
      root.classList.add('scholi-teams');
      const theme = (name) => { root.dataset.teamsTheme = name === 'dark' || name === 'contrast' ? name : 'default'; };
      try { const c = await t.app.getContext(); theme(c && c.app && c.app.theme); } catch (_) { /* theme is optional */ }
      try { t.app.registerOnThemeChangeHandler(theme); } catch (_) { /* optional */ }
      t.app.notifyAppLoaded();
      t.app.notifySuccess();
    } catch (_) { /* framed by something other than Teams: fine */ }
  };
  document.head.appendChild(s);
})();
