(() => {
  const key = 'sn_usage_v1';
  const privateMode = navigator.globalPrivacyControl || navigator.doNotTrack === '1';
  const choice = () => {
    try { return localStorage.getItem(key); } catch { return 'essential'; }
  };
  if (privateMode) {
    const settings = document.getElementById('usageSettings');
    if (settings) settings.textContent = 'Optional counts are off because of your browser privacy settings.';
    return;
  }
  const page = document.currentScript.dataset.page;
  function count(event) {
    if (choice() !== 'allow') return;
    fetch('/api/usage-counts', {
      method:'POST', credentials:'omit', referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json'}, body:JSON.stringify({event})
    }).catch(()=>{});
  }
  if (page === 'home') document.addEventListener('scholi:ask',()=>count('ask'));
  const settings = document.getElementById('usageSettings');
  if (page && choice() === 'allow') count(page);
  if (choice() && !settings) return;
  const panel = document.createElement('div');
  panel.setAttribute('role','region');
  panel.setAttribute('aria-label','Cookie and storage choices');
  panel.style.cssText = 'display:flex;flex-wrap:wrap;flex:none;align-items:center;justify-content:center;gap:8px;padding:9px 12px;background:#081d42;color:white;font:15px/1.4 system-ui;position:relative;z-index:2';
  panel.innerHTML = '<span>We save settings on this device. May we count page views and Ask submissions? <a style="color:#ffdc75" href="/privacy.html">Privacy</a></span>';
  const status = document.createElement('span');
  status.setAttribute('role','status');
  function update() {
    status.textContent = choice() === 'allow' ? 'Counts on.' : 'Counts off.';
  }
  for (const [value,label] of [['essential','Essential only'],['allow','Allow counts']]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.style.cssText = 'width:auto;margin:0;min-height:44px;padding:6px 12px;border:1px solid white;border-radius:9px;background:white;color:#081d42;font:600 15px system-ui;cursor:pointer';
    button.textContent = label;
    button.onclick = () => {
      try { localStorage.setItem(key,value); } catch { status.textContent = 'Storage unavailable. Counts off.'; return; }
      if (page) count(page);
      if (!settings) panel.remove();
      update();
    };
    panel.append(button);
  }
  panel.append(status);
  if (settings) { settings.append(panel); update(); }
  else document.body.prepend(panel);
})();
