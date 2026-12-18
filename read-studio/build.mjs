// Bundles src/ into one self-contained public/scholi-read.html on top of the user's backdrop code.
import { build } from 'esbuild'; // devDependency: npm i -D esbuild
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const r = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const out = await build({ absWorkingDir: fileURLToPath(new URL('../', import.meta.url)), entryPoints: [fileURLToPath(new URL('src/app.js', import.meta.url))], bundle: true, write: false, format: 'iife', target: 'es2022', loader: { '.sql': 'text' }, legalComments: 'none', logLevel: 'warning', minify: false });
let appJs = out.outputFiles[0].text;
let bg = r('src/bg.js'), css = r('src/bg.css');
// ---- patches to the supplied backdrop code (each asserted so a mismatch fails the build) ----
const patch = (s, a, b, label) => { if (!s.includes(a)) throw new Error('backdrop patch failed: ' + label); return s.replace(a, b); };
bg = patch(bg, "if (!(opts && opts.fromHash)) { try { history.replaceState(null, '', '#' + id); } catch (e) { /* hash is optional */ } }", '', 'no hash writes (router owns the hash)');
bg = patch(bg, "    var n = parseInt(e.key, 10);\n    if (n >= 1 && n <= ORDER.length) select(ORDER[n - 1]);", "    if (document.body.dataset.view === 'reader') return;\n    var n = parseInt(e.key, 10);\n    if (n >= 1 && n <= ORDER.length) select(ORDER[n - 1]);", 'digit shortcuts off inside reader');
const tail = `
  /* --------------------------------------------------------------------- start */
  if (!HAS_THREE) {
    document.querySelectorAll('.opt').forEach(function (b) { if (b.getAttribute('data-id') !== 'graphic') { b.disabled = true; b.title = '3D library unavailable'; } });
    say('The 3D library could not load. Showing the graphic background.');
  }
  var want = store('scholi-read-backdrop');
  if (!SCENES[want]) want = 'armillary';
  if (reduceMq.matches && want !== 'graphic') want = 'graphic';
  if (!HAS_THREE) want = 'graphic';
  setRadios(want);
  select(want, { fromHash: true });
  window.__scholi = {
    select: select,
    setPaused: function (v) { if (v) { window.__readerPaused = true; paused = true; } else { window.__readerPaused = false; paused = !!window.__userPaused; if (!paused) last = performance.now(); } setPauseUI(); },
    state: function () { return { current: current, paused: paused, active: active && active.id }; }
  };
})();`;
bg = bg + '\n' + tail;
bg = patch(bg, "paused = !paused; setPauseUI();", "paused = !paused; window.__userPaused = paused; setPauseUI();", 'track user pause');
let html = r('src/template.html');
const put = (tag, val) => { html = html.replace(tag, () => val); };
put('/*BGCSS*/', css); put('/*APPCSS*/', r('src/app.css') + '\n' + r('src/hall.css')); put('/*BGJS*/', bg.replace(/<\/script/gi, '<\\/script')); put('/*APPJS*/', appJs.replace(/<\/script/gi, '<\\/script'));
 writeFileSync(new URL('../public/scholi-read.html', import.meta.url), html);
console.log('public/scholi-read.html', (html.length / 1024).toFixed(0) + ' KB');
