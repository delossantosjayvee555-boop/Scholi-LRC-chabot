// Retire the former public guide cache on the individual origin only.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('scholi-public-guide-'))await caches.delete(name);
 await self.registration.unregister();
})()));
