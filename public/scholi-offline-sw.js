/* Explicit opt-in. Only these public, same-origin static assets may be stored. */
const CACHE='scholi-public-guide-v20';
const FILES=['/library-guide.css','/library-guide.mjs','/library-data.mjs','/research-toolkit.html','/scholi-pages.css','/scholi-rtk.css','/scholi-copy.js','/scholi-basket.js','/scholi-rtk-data.js','/scholi-rtk.js','/scholi-metadata-library.js','/scholi-metadata-harvest.js','/scholi-semantic.js','/scholi-index-client.js','/scholi-index-worker.js','/scholi-academic.js','/scholi-followup-context.js','/scholi-home-retrieval.js','/scholi-home-presentation.js','/scholi-presentation-core.js','/scholi-offline-diagrams.js','/','/favicon.svg','/study-studio.svg','/scholi-theme.css','/scholi-nexus.css','/scholi-quote.css','/scholi-pro.css','/scholi-learning.css','/scholi-layout.css','/scholi-effects.css','/scholi-mobile.css','/scholi-nexus.js','/scholi-motion.js','/scholi-embed.js','/scholi-back.js','/scholi-back.css','/scholi-answer.js','/scholi-export.js','/scholi-references.js','/scholi-companion.js','/scholi-visuals.js','/scholi-learning.js','/scholi-response.js','/scholi-dialog.js','/scholi-showcase.js','/scholi-quote.js','/scholi-home.js','/scholi-mobile.js','/scholi-offline-lessons.js','/scholi-local-knowledge.js','/scholi-offline.js','/scholi-videos.js'];
const allowed=new Set(FILES);
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(url=>new Request(url,{cache:'reload',credentials:'omit'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('scholi-public-guide-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==self.location.origin||u.search||!allowed.has(u.pathname))return;
 e.respondWith(fetch(e.request).catch(async()=>{const cache=await caches.open(CACHE);return (await cache.match(u.pathname))||Response.error()}));
});
