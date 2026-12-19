window.scholiOwnerView=new URLSearchParams(location.search).get('owner')==='1';
if(window.scholiOwnerView&&location.hash.startsWith('#pass=')){
 window.scholiOwnerPass=location.hash.slice(6);
 window.history.replaceState(null,'','/?owner=1');
}
if('serviceWorker' in navigator)navigator.serviceWorker.getRegistrations().then(async regs=>{
 for(const reg of regs)if(reg.active?.scriptURL===location.origin+'/scholi-offline-sw.js')await reg.unregister();
 if('caches' in window)for(const key of await caches.keys())if(key.startsWith('scholi-public-guide-'))await caches.delete(key);
}).catch(()=>{});
