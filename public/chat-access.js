(()=>{
 const el=id=>document.getElementById(id);
 const staffStyle=document.createElement('link');
 staffStyle.rel='stylesheet';staffStyle.href='/staff/desk.css?v=3';document.head.append(staffStyle);
 const panel=el('adm')?.querySelector('.panel');
 if(panel&&el('admLogin')){
  const title=document.createElement('h3');title.textContent='Staff PIN access';
  const tools=document.createElement('section');
  tools.className='deskLibrary';
  tools.setAttribute('aria-label','School library tools');
  tools.innerHTML='<h3>School library tools</h3><p>Sign in with your school account to edit titles, upload covers and export an approved catalog.</p><a href="/librarian" id="deskCatalog" target="_blank" rel="noopener">Catalog &amp; book covers ↗</a><a href="/offline.html" target="_blank" rel="noopener">Offline library ↗</a><a href="/campus-download.html" target="_blank" rel="noopener">Campus server &amp; guide ↗</a>';
  el('admLogin').before(tools);
  el('admLogin').prepend(title);
  el('pinGo').textContent='Open staff panel';
 }
 const schoolSearch=document.createElement('a');
 schoolSearch.href='/school';schoolSearch.textContent='School chatbot & catalog';
 schoolSearch.id='schoolCatalogLink';
 schoolSearch.style.cssText='display:block;text-align:center;padding:10px;font-weight:650;color:inherit;text-decoration:underline';
 el('chatLogin')?.querySelector('small')?.before(schoolSearch);
 function schoolTools(j){
  const member=j.phase9===true&&/^[a-z0-9][a-z0-9-]{1,62}$/.test(j.tenant||'');
  const url=member?'https://scholinexus.com/librarian?school='+encodeURIComponent(j.tenant):'/librarian';
  if(el('deskCatalog'))el('deskCatalog').href=url;
  let search=el('memberCatalog');
  if(!search){
   search=document.createElement('a');search.id='memberCatalog';search.textContent='School chat & catalog';
   search.style.cssText='color:inherit;text-decoration:underline;font-weight:600';
   el('chatBar')?.insertBefore(search,el('chatUsage'));
  }
  search.href=member?'/school?school='+encodeURIComponent(j.tenant):'/school';
  if(member){
   const desk=el('staffDesk');
   if(desk)desk.onclick=()=>{
    if(!window.scholiAccess.can('librarian_dashboard'))return alert('Ask your assigned school librarian for access.');
    location.assign(url);
   };
  }
 }
 const gate=el('chatGate'),form=el('chatLogin'),submitBtn=el('chatSubmit'),status=el('chatStatus'),email=el('chatEmail'),code=el('chatCode'),report=el('chatReport');
 let expiry,checking,active='',offset=0,busy=false,fresh=false,passwordMode=false,schoolAccess=false,formMode='legacy',codeStep=false,configured=false;
 const password=el('chatPassword'),confirmPassword=el('chatConfirmPassword'),consent=el('chatAdult'),schoolChoice=el('chatSchool');
 // School or individual access links look like /?invite=TOKEN. Keep the token for this tab only and remove it from the address bar.
 try{const q=new URLSearchParams(location.search),h=new URLSearchParams(location.hash.slice(1)),t=q.get('invite')||h.get('invite');
  if(t){sessionStorage.setItem('scholi-invite',t.slice(0,600));q.delete('invite');history.replaceState(null,'',location.pathname+(q.toString()?'?'+q:'')+(h.has('invite')?'':location.hash))}}catch{}
 const invite=()=>{try{return sessionStorage.getItem('scholi-invite')||''}catch{return ''}};
 if(invite()){const n=el('chatInvite');if(n){n.textContent='You are joining with a school access link. Register or sign in to activate it.';n.hidden=false;el('chatDismissInvite').hidden=false}}
 el('chatDismissInvite').onclick=()=>{try{sessionStorage.removeItem('scholi-invite')}catch{}schoolChoice.checked=false;el('chatInvite').hidden=true;el('chatDismissInvite').hidden=true;if(configured)renderMode(formMode,codeStep);};
 async function api(body){
  const r=await fetch('/api/chat/account',{cache:'no-store',signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(35000):undefined,headers:{...(window.scholiOwnerView?{'x-scholi-view':'owner'}:{}),...(body?{'content-type':'application/json'}:{})},...(body?{method:'POST',body:JSON.stringify(body)}:{})});
  const j=await r.json();
  if(j.signin&&active)location.reload();
  if(!r.ok)throw Error(j.error||'Please try again.');
  return j;
 }
 let snapshot,midnight,shown=false;
 let billing=new URLSearchParams(location.search).get('billing'),paymentTimer,attempts=0;
 function paymentStatus(j){
  if(!['return','cancel'].includes(billing))return;
  clearTimeout(paymentTimer);
  const activePlus=j.plan==='individual';
  const waiting=billing==='return'&&!activePlus;
  const message=activePlus?'Individual Plus is active. Your personal tools are unlocked.':
   !waiting?'Checkout closed. Your account still shows Free.':
   attempts>=12?'Confirmation is taking longer than usual. If you paid, please avoid another purchase. Access updates automatically after verification.':
   'Checking payment confirmation… Your tools will unlock automatically once payment is verified.';
  if(!attempts||el('personalPlan').open||activePlus)plans(message);
  el('buyPlus').disabled=waiting;
  if(waiting&&attempts++<12){
   paymentTimer=setTimeout(async()=>{
    await check();
    if(billing==='return'&&snapshot===j)paymentStatus(j);
   },5000);
   return;
  }
  billing=null;
  const url=new URL(location.href);
  url.searchParams.delete('billing');
  history.replaceState(null,'',url);
 }

 function plans(message=''){
  if(!snapshot?.points)return;
  const free=snapshot.plan==='free',box=el('personalPlan');
  el('planHeading').textContent=free?'Individual Plus':'Your daily allowance';
  el('planStatus').textContent=message;
  el('planOffer').hidden=!free;
  el('buyPlus').disabled=billing==='return';
  if(free&&billing!=='return'){
   const buy=el('buyPlus'),help=el('paymentHelp');
   buy.hidden=true;buy.disabled=true;
   help.textContent='Checking payment availability…';
   api({action:'individualAvailability'}).catch(()=>({open:false})).then(({open})=>{
    if(snapshot?.plan!=='free'||billing==='return')return;
    buy.hidden=buy.disabled=!open;
    help.textContent=open?'Scan the QR code and submit your payment reference. Plus unlocks after verification.':'Checkout is paused. You can keep using Free when your points reset at midnight in Manila.';
   });
  }
  if(!box.open)box.showModal();
 }
 el('buyPlus').onclick=async e=>{
  e.currentTarget.disabled=true;
  el('planStatus').textContent='Checking plan and payment availability…';
  try{
   const result=await api({action:'individualCheckout',expectedAmount:29900});
   location.assign(result.checkoutUrl);
  }catch(err){el('planStatus').textContent=err.message;el('buyPlus').disabled=false}
 };
 function meter(j,plan,upgrade){
  snapshot=j;
  clearTimeout(midnight);
  if(!j.points){if(upgrade){upgrade.onclick=null;upgrade.hidden=true}return;}
  const left=Math.max(0,j.limit-j.used),free=j.plan==='free';
  plan.textContent=(free?'Free':'Plus')+' · '+left+'/'+j.limit+' pts';
  plan.title='Daily points refresh at midnight in Manila';
  upgrade.hidden=false;
  upgrade.textContent=free?'See Plus':'Point costs';
  upgrade.onclick=e=>{e.preventDefault();plans()};
  midnight=setTimeout(check,86401000-(Date.now()+28800000)%86400000);
  if(left>=3)shown=false;
  if(billing==='return'||billing==='cancel'){shown=true;paymentStatus(j);return}
  if(!shown&&(left<3||location.hash==='#individual-plans')){
   shown=true;
   if(location.hash==='#individual-plans')history.replaceState(null,'',location.pathname+location.search);
   plans(left<3?'You have fewer than 3 points left today.':'');
  }
 }
 window.addEventListener('scholi-quota',()=>plans('This action needs more points or a higher plan.'));
 window.addEventListener('focus',()=>{if(snapshot?.points)check()});
 let lastBeat=0;
 function heartbeat(){
  if(!active||window.scholiOwnerView||document.hidden||Date.now()-lastBeat<40000)return;
  lastBeat=Date.now();
  api({action:'presence'}).catch(()=>{});
 }
 setInterval(heartbeat,45000);
 document.addEventListener('visibilitychange',heartbeat);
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
  if(!j.email){if(active)location.reload();else if(!configured){configured=true;passwordMode=j.passwordAuth===true;schoolAccess=j.schoolAccess===true;el('chatRetry').hidden=true;el('chatSwitch').disabled=false;renderMode(passwordMode?'login':'legacy',false,{focus:false});}return}
  if(active&&active!==j.email){location.reload();return}
  const plan=el('chatPlan'),upgrade=el('chatUpgrade');
  if(plan){plan.textContent=j.planLabel||'Free';plan.dataset.plan=j.plan||'free'}
  if(upgrade)upgrade.hidden=!(j.plan==='free'&&!j.owner);
  meter(j,plan,upgrade);
  window.scholiAccess={plan:j.plan||'free',features:j.features||[],enforced:j.phase9===true,can:f=>j.phase9!==true||(j.features||[]).includes(f)};
  schoolTools(j);
  window.dispatchEvent(new CustomEvent('scholi-access',{detail:window.scholiAccess}));
  clearTimeout(expiry);
  expiry=setTimeout(()=>location.reload(),Math.max(1,j.ttl??3600)*1000);
  if(active)return;
  active=j.email;
  heartbeat();
  const hit=el('chatSubmit').getBoundingClientRect();
  const reveal=()=>{
   if(gate.open)gate.close();
   gate.classList.remove('out');form.reset();
   document.documentElement.classList.remove('chat-locked');
   // Retain the established glass-break effect after a successful server-verified sign-in.
   try{if(fresh||!sessionStorage.getItem('scholi-glass')){sessionStorage.setItem('scholi-glass','1');window.scholiGlassBreak?.({x:hit.left+hit.width/2,y:hit.top+hit.height/2})}}catch{window.scholiGlassBreak?.()}
   el('chatBar').hidden=false;el('chatIdentity').textContent=active;
   el('chatUsage').hidden=!j.owner;
  };
  if(!gate.open||matchMedia('(prefers-reduced-motion: reduce)').matches)reveal();
  else{gate.classList.add('out');setTimeout(reveal,180)}
 }
 function field(id,input,visible){el(id).hidden=!visible;input.disabled=!visible}
 function renderMode(mode,nextCode=false,{focus=true}={}){
  formMode=mode;codeStep=nextCode;
  const login=mode==='login',registration=mode==='register',legacy=!login&&!registration;
  code.value='';password.value='';confirmPassword.value='';confirmPassword.setCustomValidity('');
  email.readOnly=nextCode;
  field('chatStep',code,nextCode);
  field('chatPasswordField',password,login||registration&&nextCode);
  field('chatConfirmField',confirmPassword,registration&&nextCode);
  password.autocomplete=login?'current-password':'new-password';
  password.minLength=login?1:12;
  field('chatConsent',consent,!login);
  field('chatSchoolField',schoolChoice,login&&schoolAccess&&!invite());
  el('chatForgotPassword').hidden=legacy;
  el('chatResend').hidden=!nextCode;
  el('chatTitle').textContent=registration?'Register your SCHOLI account':'Sign in to SCHOLI';
  el('chatIntro').textContent=registration?(nextCode?'Enter your email verification code and choose a password. You will use that password for future sign-ins.':'Verify your email once to create an account or set up your existing email-only account. Free users receive 30 points daily (10 standard questions), resetting at midnight in Manila.'):(login?'Welcome back. Sign in with your email and password. Free users receive 30 points daily (10 standard questions), resetting at midnight in Manila.':'Use your email to open a personal SCHOLI account. We’ll send a one-time code. The standard allowance is 30 points daily (10 standard questions), resetting at midnight in Manila.');
  el('chatSubmit').textContent=login?'Sign in':nextCode?(registration?'Verify email and register':'Verify and start chatting'):'Email me a code';
  el('chatSwitch').textContent=login?'Register account':registration?(nextCode?'Change email':'Already registered? Sign in'):(nextCode?'Change email':'I already have a code');
  el('chatSubmit').disabled=false;
  status.textContent='';
  if(focus)(nextCode?code:email).focus();
 }
 function setBusy(value){
  busy=value;
  form.classList.toggle('busy',value);form.setAttribute('aria-busy',String(value));
  for(const id of ['chatSwitch','chatResend','chatDismissInvite','chatRetry'])el(id).disabled=value;
  submitBtn.disabled=value||!configured||!!active;
 }
 const completeSnapshot=j=>typeof j?.email==='string'&&Number.isFinite(j.ttl)&&
  Object.hasOwn(j,'limit')&&Number.isFinite(j.used)&&Array.isArray(j.features)&&typeof j.phase9==='boolean';
 async function submit(resend=false){
  if(busy||!configured||active)return;
  const login=formMode==='login',registration=formMode==='register',verify=codeStep&&!resend;
  if(verify&&registration&&password.value!==confirmPassword.value){confirmPassword.setCustomValidity('Passwords do not match.');confirmPassword.reportValidity();return}
  setBusy(true);status.textContent=login?'Signing in…':verify?'Verifying…':'Sending code…';
  try{
   const action=login?'loginPassword':registration?(verify?'registerVerify':'registerSend'):(verify?'verify':'send');
   const result=await api({action,email:email.value,accepted:consent.checked,...(verify?{code:code.value}:{}),...(login||verify&&registration?{password:password.value}:{}),...((login||verify)&&invite()?{invite:invite()}:{}),...(login&&schoolChoice.checked&&schoolAccess&&!invite()?{school:true}:{})});
   if(login||verify){try{sessionStorage.removeItem('scholi-invite')}catch{}fresh=true;open(completeSnapshot(result)?result:await api())}
   else{renderMode(formMode,true);status.textContent='Check your inbox or spam folder for the code.'}
  }catch(e){status.textContent=e.message}
  finally{setBusy(false)}
 }
 confirmPassword.oninput=()=>confirmPassword.setCustomValidity('');
 password.oninput=()=>confirmPassword.setCustomValidity('');
 form.onsubmit=e=>{e.preventDefault();submit()};
 el('chatSwitch').onclick=()=>{
  if(!configured||busy||active)return;
  if(!passwordMode){if(codeStep||form.reportValidity())renderMode('legacy',!codeStep);return}
  if(formMode==='login')renderMode('register');
  else if(codeStep)renderMode('register');
  else renderMode('login');
 };
 el('chatResend').onclick=()=>{if(consent.reportValidity()&&email.reportValidity())submit(true)};
 el('chatExit').onclick=async()=>{
  const exit=el('chatExit');if(exit.disabled)return;
  exit.disabled=true;exit.textContent='Signing out…';exit.setAttribute('aria-busy','true');
  try{await api({action:'logout'});try{localStorage.setItem('scholi-signout',String(Date.now()))}catch{}location.replace('/')}
  catch{if(await api().then(j=>!j.email).catch(()=>false))location.replace('/');else{exit.disabled=false;exit.textContent='Sign out';exit.removeAttribute('aria-busy');alert('Sign-out could not be confirmed. Please try again.')}}
 };
 // Keep tools visible; guide restricted users to the existing subscription portal.
 const pages={'/study-studio.html':'study_studio','/documents.html':'study_studio','/research-toolkit.html':'research_toolkit','/research-hub.html':'research_toolkit','/academic.html':'search','/framework.html':'framework','/writing.html':'academic_writing','/teacher-toolkit.html':'teacher_toolkit','/teacher.html':'teacher_toolkit','/video-library.html':'video_library','/library-studio.html':'librarian_toolkit','/librarian-catalog.html':'librarian_dashboard','/catalog.html':'library_catalog','/arcade.html':'arcade','/scholi-read.html':'read_studio','/reservation.html':'reservation','/reading-list.html':'reading_list','/film.html':'showcase_films'};
 document.addEventListener('click',e=>{
  const a=e.target.closest?.('a[href]');if(!a||!window.scholiAccess?.enforced)return;
  const u=new URL(a.href,location.href);if(u.origin!==location.origin)return;
  const feature=pages[u.pathname];
  if(feature&&!window.scholiAccess.can(feature)){e.preventDefault();if(snapshot?.points&&snapshot.plan==='free'&&!['library_catalog','librarian_dashboard','reservation','reading_list','showcase_films'].includes(feature))return plans('This tool requires a higher plan.');alert('This feature is not included in your access plan. Use Subscribe or ask your school administrator.');}
 });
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
 else if(!gate.open)gate.showModal();
 const check=()=>{
  if(checking)return checking;
  const probe=window.scholiProbe;window.scholiProbe=null;
  checking=(probe?probe.then(j=>j&&!j.error?j:api()):api()).then(open).catch(()=>{
   if(window.scholiOwnerView){if(active)location.reload();else el('ownerWaiting').querySelector('p').textContent='Unable to check owner access.';return}
   status.textContent='Could not check your session. Please retry.';
   if(!configured)el('chatRetry').hidden=false;
  }).finally(()=>{checking=null;});
  return checking;
 };
 el('chatRetry').onclick=()=>{el('chatRetry').hidden=true;status.textContent='Checking your session…';check()};
 window.addEventListener('chat-request',check);
 if(window.scholiOwnerView&&window.scholiOwnerPass){
  const pass=window.scholiOwnerPass;delete window.scholiOwnerPass;
  api({action:'launch',pass}).then(check).catch(()=>{el('ownerWaiting').querySelector('p').textContent='Owner link expired. Open a new session.'});
 }else check();
 document.addEventListener('visibilitychange',()=>{if(active&&!document.hidden)check()});
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
})();
