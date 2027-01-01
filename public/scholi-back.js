// Follow the current tab's history. Never send a direct visitor to an external referrer.
(() => {
  'use strict';
  if (document.getElementById('scholi-back')) return;
  const $ = selector => document.querySelector(selector);
  const home = !!$('#homeTiles');
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'scholi-back';
  button.innerHTML = '<span aria-hidden="true">←</span> Back';
  button.title = 'Return to the previous screen';

  // Put the control alongside each page's own navigation, outside forms.
  const anchor = home ? $('.feature-heading') :
    $('header nav a[href="/"], .topbar .toplink[href="/"], nav.noprint a[href="/"]') ||
    $('header > a[href="/"], .glass.top h1, body > a[href="/"], .app-top .mark') ||
    $('header > a, header > img, header > strong, main h1, h1');
  if (anchor) anchor.before(button);
  else document.body.prepend(button);

  const internal = url => {
    try { return !!url && new URL(url).origin === location.origin; }
    catch { return false; }
  };
  const fromSite = internal(document.referrer);
  const previous = () => {
    const nav = window.navigation;
    if (nav?.currentEntry) {
      const prior = nav.entries()[nav.currentEntry.index - 1];
      return prior && internal(prior.url);
    }
    return history.length > 1 && (fromSite || history.state?.scholiHashStep);
  };

  // Tool tabs replace their URL, so remember their selections independently.
  // Store only control identifiers, never text, queries or account details.
  const controls = home ? '.tabs-home [role="tab"]' :
    '[data-tab][role="tab"], .tabbtn[data-tab], .tabs [data-tab], button[data-tool][aria-pressed], #areas button[data-a]';
  const key = node => node && (node.dataset.tab ?? node.dataset.tool ?? node.dataset.a ?? node.id);
  const options = () => Array.from(document.querySelectorAll(controls));
  const selected = () => key(options().find(n => n.matches('[aria-selected="true"],[aria-pressed="true"]')));
  const find = id => options().find(n => key(n) === id);
  // Study Studio adds result cards without changing the URL. Revisit the
  // previous result or tool without dismissing a card or running it again.
  const study = $('#tools') && $('#chat') && $('#toolSearch');
  const results = [];
  if (study) {
    $('#tools').addEventListener('click', event => {
      const source = event.target.closest('button');
      if (!source) return;
      const last = $('#chat').lastElementChild;
      setTimeout(() => {
        if ($('#chat').lastElementChild !== last) {
          results.push(last?.matches('article') ? last : source);
        }
      });
    }, true);
    document.addEventListener('study-clear', () => { results.length = 0; });
  }
  const trail = [];
  let active;
  const chatting = () => home && document.body.classList.contains('chatting');
  function update() {
    if (home) {
      const place = chatting() ? $('#goHome') : anchor;
      if (button.nextElementSibling !== place) place.before(button);
    }
    button.hidden = home && !chatting() && !trail.length && !previous();
  }
  function remember() {
    const next = selected();
    if (next !== undefined && next !== active) {
      if (active !== undefined) trail.push(active);
      active = next;
    }
    update();
  }
  function start() {
    const saved = history.state?.scholiTabs;
    if (Array.isArray(saved) && saved.length) {
      find(saved.at(-1))?.click();
      trail.push(...saved.slice(0,-1));
    }
    remember();
    if (active !== undefined || $('#areas')) {
      const monitor = new MutationObserver(remember);
      for (const node of options()) monitor.observe(node, {attributes:true,attributeFilter:['aria-selected','aria-pressed']});
      if ($('#areas')) monitor.observe($('#areas'), {childList:true});
      addEventListener('pagehide', () => {
        if (active !== undefined) history.replaceState({...history.state,scholiTabs:[...trail.slice(-40),active]}, '');
      });
    }
    if (home) new MutationObserver(update).observe(document.body,{attributes:true,attributeFilter:['class']});
  }
  if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
  addEventListener('pageshow',update);
  // Older browsers lack Navigation API entries for hash-based routes.
  if (!window.navigation) {
    if (!history.state?.scholiHashStep) {
      history.replaceState({...history.state,scholiLanding:true},'');
    }
    addEventListener('hashchange', () => {
      if (!history.state?.scholiLanding) history.replaceState({...history.state,scholiHashStep:true},'');
    });
  }

  // Some toolkits jump straight to a panel below their navigation on mobile.
  const header = button.closest('header.top');
  if (header && $('.tabs [data-tab]') && 'IntersectionObserver' in window) {
    const slot = document.createElement('span');
    button.before(slot);
    slot.append(button);
    new IntersectionObserver(([entry]) => {
      const float = entry.boundingClientRect.bottom < 0;
      if (float) slot.style.minWidth = button.offsetWidth + 'px';
      else slot.style.minWidth = '';
      button.classList.toggle('scholi-floating',float);
    }).observe(header);
  }
  button.addEventListener('click', () => {
    if (chatting()) { $('#goHome').click(); return; }
    while (results.length) {
      const item = results.pop();
      if (!item.isConnected || !item.getClientRects().length) continue;
      if (item.tagName === 'ARTICLE') item.tabIndex = -1;
      item.scrollIntoView({block:'center'});
      item.focus({preventScroll:true});
      return;
    }
    while (trail.length) {
      const target = find(trail.pop());
      if (!target || key(target) === active) continue;
      active = key(target);
      target.click();
      (find(active) || target).focus({preventScroll:true});
      update();
      return;
    }
    if (previous()) { history.back(); return; }
    if (!home) {
      const source = fromSite ? new URL(document.referrer) : null;
      location.replace(source && source.pathname !== location.pathname ? source.pathname : '/');
    }
  });
})();

// Share quota notices across standalone tools without discarding their work.
(()=>{
 if(typeof window.fetch!=='function')return;
 const original=window.fetch;
 window.fetch=async function(...args){
  const r=await original.apply(this,args);
  if(!r.url||new URL(r.url).origin!==location.origin)return r;
  const path=new URL(r.url).pathname;
  if(!path.startsWith('/api/'))return r;
  const reason=r.headers.get('x-scholi-quota');
  if(document.getElementById('personalPlan')){
   if(reason)window.dispatchEvent(new Event('scholi-quota'));
   if(reason||['/api/ask','/api/chat','/api/deep-research','/api/study','/api/visuals','/api/images','/api/vision'].includes(path))
    window.dispatchEvent(new Event('chat-request'));
  }else if(reason&&!document.getElementById('pointNotice')){
   const box=document.createElement('dialog'),link=document.createElement('a'),close=document.createElement('button');
   box.id='pointNotice';
   box.textContent=reason==='upgrade'?'Need more access? Daily points reset at midnight in Manila. ':'Daily points reset at midnight in Manila. ';
   link.href='/#individual-plans';link.target='_blank';link.rel='noopener';link.textContent=reason==='upgrade'?'View Plus · ₱299 for 30 days':'View point costs';
   close.textContent='Close';close.onclick=()=>box.close();box.onclose=()=>box.remove();
   box.append(link,' ',close);document.body.append(box);box.showModal();
  }
  return r;
 };
})();
