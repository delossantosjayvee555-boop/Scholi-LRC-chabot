/* Invites visitors to install SCHOLINEXUS. Stays hidden inside the installed app and inside embeds (Teams, iframes). */
(function(){
  'use strict';
  const KEY='scholi-install-dismissed', WAIT=7*24*60*60*1000;
  const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  if(standalone||window.top!==window.self)return;

  const ua=navigator.userAgent;
  const ios=/iPad|iPhone|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
  const android=/Android/i.test(ua);
  const inApp=/FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\/|TikTok|; wv\)/i.test(ua);
  const macSafari=!ios&&/Macintosh/.test(ua)&&/Version\/\d+.*Safari/.test(ua)&&!/Chrome|Chromium|Edg/.test(ua);
  let promptEvent=null, box=null;

  const snoozed=()=>{try{return Date.now()-Number(localStorage.getItem(KEY)||0)<WAIT}catch{return false}};
  const snooze=()=>{try{localStorage.setItem(KEY,String(Date.now()))}catch{}};
  const close=()=>{box?.remove();box=null};

  function steps(){
    if(inApp)return 'To install, open this page in '+(ios?'Safari':'Chrome')+' first (menu ⋯ → Open in browser).';
    if(ios)return 'Tap the Share button, then “Add to Home Screen”, then “Add”.';
    if(macSafari)return 'In the menu bar, choose File → “Add to Dock”.';
    if(android)return 'Open the browser menu (⋮ or ☰), then tap “Install app” or “Add to Home screen”.';
    return 'Open the browser menu, then choose “Install ScholiNexus” (in Chrome, under “Cast, save and share”).';
  }

  function show(){
    if(box||snoozed())return;
    box=document.createElement('aside');
    box.id='scholi-install';
    box.setAttribute('role','dialog');
    box.setAttribute('aria-labelledby','scholi-install-title');
    box.innerHTML='<style>'+
      '#scholi-install{position:fixed;z-index:2147483000;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));max-width:420px;margin:0 auto;display:grid;grid-template-columns:48px 1fr;gap:12px;padding:16px;border-radius:18px;background:#081d42;color:#fff;border:1px solid #f2b705;box-shadow:0 18px 50px -12px rgba(0,0,0,.55);font:500 15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;text-align:left}'+
      '#scholi-install img{width:48px;height:48px}#scholi-install strong{display:block;font-size:16px}#scholi-install p{margin:4px 0 0;color:#dbe4fb;font-size:14px}'+
      '#scholi-install .row{grid-column:1/-1;display:flex;justify-content:flex-end;gap:8px}'+
      '#scholi-install button{min-height:44px;padding:0 18px;border-radius:999px;font:700 14px system-ui,sans-serif;cursor:pointer;border:1px solid #ffd966;background:transparent;color:#fff}'+
      '#scholi-install button.go{background:#f2b705;color:#081d42}'+
      '@media print{#scholi-install{display:none}}</style>'+
      '<img src="/icons/icon-192.png" alt=""><div><strong id="scholi-install-title">Install ScholiNexus</strong><p></p></div><div class="row"><button type="button" class="later">Not now</button></div>';
    box.querySelector('p').textContent=promptEvent?'Add it to your device for one-tap access, in its own window.':steps();
    box.querySelector('.later').addEventListener('click',()=>{snooze();close()});
    if(promptEvent){
      const go=document.createElement('button');
      go.type='button';go.className='go';go.textContent='Install';
      go.addEventListener('click',async()=>{
        const event=promptEvent;promptEvent=null;close();
        event.prompt();
        const choice=await event.userChoice;
        if(choice.outcome!=='accepted')snooze();
      });
      box.querySelector('.row').appendChild(go);
    }
    document.body.appendChild(box);
  }

  addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;close();show()});
  addEventListener('appinstalled',()=>{promptEvent=null;snooze();close()});
  /* Browsers without a native install event get written steps. Desktop Firefox is left alone. */
  const manual=ios||android||macSafari||inApp;
  const later=()=>setTimeout(()=>{if(manual)show()},3500);
  if(document.readyState==='complete')later();else addEventListener('load',later);
})();
