(()=>{
 const el=id=>document.getElementById(id);
 const gate=el('chatGate'),form=el('chatLogin'),status=el('chatStatus'),email=el('chatEmail'),code=el('chatCode'),report=el('chatReport');
 let expiry,active='',offset=0,busy=false;
 async function api(body){
  const r=await fetch('/api/chat/account',{cache:'no-store',signal:AbortSignal.timeout(35000),headers:{...(window.scholiOwnerView?{'x-scholi-view':'owner'}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{method:'POST',body:JSON.stringify(body)}:{})});
  const j=await r.json();
  if(j.signin&&active)location.reload();
  if(!r.ok)throw Error(j.error||'Please try again.');
  return j;
 }
 function open(j){
  if(window.scholiOwnerView){
   if(!j.privateView){if(active)location.reload();else el('ownerWaiting').querySelector('p').textContent='Your owner session is inactive.';return}
   active=j.email;
   el('ownerWaiting').hidden=true;
   document.documentElement.classList.remove('chat-locked');
   clearTimeout(expiry);
   expiry=setTimeout(()=>location.reload(),j.ttl*1000);
   return;
  }
  if(!j.email){if(active)location.reload();else status.textContent='';return}
  if(active&&active!==j.email){location.reload();return}
  el('chatAllowance').textContent=j.limit==null?(j.used??0)+' requests today':Math.max(0,j.limit-j.used)+' of '+j.limit+' left today · Resets at midnight in Manila';
  clearTimeout(expiry);
  expiry=setTimeout(()=>location.reload(),Math.max(1,j.ttl??3600)*1000);
  if(active)return;
  active=j.email;
  gate.close();form.reset();
  document.documentElement.classList.remove('chat-locked');
  el('chatBar').hidden=false;el('chatIdentity').textContent=active;
  el('chatUsage').hidden=!j.owner;
 }
 function step(on){
  code.value='';
  el('chatStep').hidden=code.disabled=el('chatResend').hidden=!on;
  email.readOnly=on;
  el('chatSubmit').textContent=on?'Verify and start chatting':'Email me a code';
  el('chatSwitch').textContent=on?'Change email':'I already have a code';
  status.textContent='';
  (on?code:email).focus();
 }
 async function submit(verify){
  if(busy)return;
  busy=true;form.inert=true;status.textContent=verify?'Verifying…':'Sending code…';
  try{
   const j=await api({action:verify?'verify':'send',email:email.value,accepted:el('chatAdult').checked,code:code.value});
   if(verify)open(await api());
   else{step(true);status.textContent='Enter the code here, even if the email links to the main site. Check spam if needed.'}
  }catch(e){status.textContent=e.message}
  finally{busy=false;form.inert=false;if(!code.disabled&&gate.open)code.focus()}
 }
 form.onsubmit=e=>{e.preventDefault();submit(!code.disabled)};
 el('chatSwitch').onclick=()=>{if(!code.disabled||form.reportValidity())step(code.disabled)};
 el('chatResend').onclick=()=>{if(el('chatAdult').reportValidity())submit(false)};
 el('chatExit').onclick=async()=>{
  try{await api({action:'logout'});localStorage.setItem('scholi-signout',String(Date.now()));location.replace('/')}
  catch{if(await api().then(j=>!j.email).catch(()=>false))location.replace('/');else alert('Sign-out could not be confirmed. Please try again.')}
 };
 window.addEventListener('storage',e=>{if(e.key==='scholi-signout'&&active)location.reload()});
 let records=[],visible=[],defaultCap=null;
 const stamp=v=>v?new Date(Number(v)).toLocaleString():'—';
 function draw(start=0){
  offset=start;
  visible=records.filter(r=>r.email.toLowerCase().includes(el('chatSearch').value.trim().toLowerCase()));
  el('chatTotal').textContent=visible.length+' of '+records.length+' accounts · Requests by Manila date';
  el('chatPrev').disabled=!offset;el('chatNext').disabled=offset+50>=visible.length;
  el('chatExport').disabled=!visible.length;
  el('chatRows').replaceChildren();
  for(const r of visible.slice(start,start+50)){
   const item=document.createElement('article'),name=document.createElement('strong');
   name.textContent=r.email+(r.disabled?' · Suspended':'');
   item.append(name,'Joined '+stamp(r.joined)+' · Signed in '+stamp(r.signedIn),document.createElement('br'),'Last chat '+stamp(r.lastChat)+' · '+r.today+' today · '+r.requests+' total');
   if(r.email!==active){
    const controls=document.createElement('div'),limit=document.createElement('input'),save=document.createElement('button'),toggle=document.createElement('button');
    limit.type='number';limit.min=0;limit.max=100000;limit.placeholder='Default ('+(defaultCap??'unlimited')+')';limit.value=r.limit??'';
    limit.setAttribute('aria-label','Daily limit for '+r.email);
    save.textContent='Save daily limit';toggle.textContent=r.disabled?'Restore access':'Suspend';
    async function update(changeStatus){
     if(!limit.reportValidity())return;
     if(changeStatus&&!confirm(toggle.textContent+' for '+r.email+'?'))return;
     save.disabled=toggle.disabled=true;
     const next={limit:changeStatus?r.limit:limit.value===''?null:Number(limit.value),disabled:changeStatus?!r.disabled:r.disabled};
     try{
      await api({action:'manage',id:r.id,...next});
      Object.assign(r,next);draw(offset);el('chatFeedback').textContent='Updated '+r.email;
     }catch(e){el('chatFeedback').textContent=e.message;save.disabled=toggle.disabled=false}
    }
    save.onclick=()=>update(false);toggle.onclick=()=>update(true);
    controls.append(limit,save,toggle);item.append(controls);
   }
   el('chatRows').append(item);
  }
 }
 async function loadReport(){
  el('chatRows').replaceChildren();el('chatTotal').textContent='Loading…';el('chatFeedback').textContent='';
  records=[];el('chatExport').disabled=true;
  try{
   const all=new Map();
   for(let start=0;report.open;start+=50){
    const {total,rows,series,days,defaultLimit}=await api({action:'report',offset:start});
    if(!report.open)return;
    if(!start){
     defaultCap=defaultLimit;
     el('chatChart').replaceChildren();
     const max=Math.max(1,...series.map(Number));
     days.forEach((day,i)=>{
      const count=Number(series[i]),column=document.createElement('span'),bar=document.createElement('i');
      column.title=day+' · '+count+' requests';
      bar.style.height=Math.max(2,80*count/max)+'px';column.append(String(count),bar,day.slice(-2));
      el('chatChart').append(column);
     });
    }
    rows.forEach(r=>all.set(r.id,r));
    if(!rows.length||start+50>=total)break;
   }
   records=[...all.values()];draw();
  }catch(e){el('chatTotal').textContent=e.message}
 }
 el('chatSearch').oninput=()=>draw();
 el('chatExport').onclick=()=>{
  const quote=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';
  const iso=v=>v?new Date(Number(v)).toISOString():'';
  const lines=['Email,Joined UTC,Last sign-in UTC,Last chat UTC,Today (Manila),Total,Limit,Status',...visible.map(r=>[r.email,iso(r.joined),iso(r.signedIn),iso(r.lastChat),r.today,r.requests,r.limit??defaultCap??'unlimited',r.disabled?'Suspended':'Active'].map(quote).join(','))];
  const a=document.createElement('a');a.download='scholi-chat-usage.csv';a.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 el('chatUsage').onclick=()=>{report.showModal();loadReport()};
 report.onclose=()=>{records=[];visible=[];el('chatRows').replaceChildren();el('chatSearch').value=''};
 el('chatClose').onclick=()=>report.close();
 el('chatPrev').onclick=()=>draw(offset-50);
 el('chatNext').onclick=()=>draw(offset+50);
 gate.oncancel=e=>e.preventDefault();
 if(window.scholiOwnerView)el('ownerWaiting').hidden=false;
 else gate.showModal();
 const check=()=>api().then(open).catch(()=>{if(window.scholiOwnerView){if(active)location.reload();else el('ownerWaiting').querySelector('p').textContent='Unable to check owner access.';return}status.textContent='Could not check your session. Please retry.'});
 window.addEventListener('chat-request',check);
 if(window.scholiOwnerView&&window.scholiOwnerPass){
  const pass=window.scholiOwnerPass;delete window.scholiOwnerPass;
  api({action:'launch',pass}).then(check).catch(()=>{el('ownerWaiting').querySelector('p').textContent='Owner link expired. Open a new session.'});
 }else check();
 document.addEventListener('visibilitychange',()=>{if(active&&!document.hidden)check()});
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
})();
