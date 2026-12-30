'use strict';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;};
const add=(parent,...nodes)=>{parent.append(...nodes);return parent;};
const btn=(label,fn,cls)=>{const b=el('button',label,cls);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){notice(e.message,true);}finally{b.disabled=false;}};return b;};
let token='',school=null,schools=[],isOwner=false,history=[],tab='',epoch=0,patron=false;
let packages={},access={},featureLabels={},chatFeatureLabels={};
const sessionEvents=[];
const modLabels={assistant:'✦ Learning assistant',research:'Research',catalog:'Catalog discovery',visuals:'Visual learning',arcade:'Learning arcade',resources:'School resources',library_tools:'Library studio'};
const api=async(action,data={})=>{
 const r=await fetch('/school-platform',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(65000),method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify({action,school:school?.slug,...data})});
 const j=await r.json().catch(()=>({error:'The service returned an unexpected response. Please try again.'}));if(!r.ok||!j.ok)throw Error(j.error||'Request failed');
 if(j.adminEvent&&isOwner){sessionEvents.unshift(j.adminEvent);sessionEvents.length=Math.min(100,sessionEvents.length);}return j;
};
const content=()=>$('content');
const hubUI={api,el,btn,field,check,add,select};
const portalHas=key=>school?.account_kind!=='institution'||(school.feature_access==null||Array.isArray(school.feature_access)&&school.feature_access.includes(key));
const portalModule=m=>school?.account_kind!=='institution'?true:m==='assistant'?portalHas('assistant'):m==='research'?portalHas('research_search'):m==='catalog'?portalHas('catalog'):m==='resources'?portalHas('resources')||portalHas('videos'):m==='arcade'?portalHas('arcade')||portalHas('certificates'):m==='library_tools'?Object.entries(featureLabels).some(([k,v])=>v[1]===m&&portalHas(k)):true;
const onFreePlan=()=>school?.account_kind==='individual'&&(school.personal_plan||'free')==='free';
function viewPaidPlans(){
 tab='billing';
 drawNav();
 $('content').scrollIntoView({block:'start'});
}
const billingReturn=librarianPage?null:signInQuery.get('billing');
if(billingReturn==='return'||billingReturn==='cancel'){
  $('loginStatus').textContent=billingReturn==='return'
    ?'Returned from PayMongo. Sign in to check the verified order status.'
    :'Checkout was closed. Sign in to check payment history.';
  $('loginSection').scrollIntoView({block:'start'});
}
function notice(text,bad=false){const p=el('p',text,bad?'error':'ok');p.setAttribute('role','status');content().prepend(p);}
function field(container,label,type='text',value=''){const box=el('label',label);const x=el(type==='textarea'?'textarea':'input');if(type!=='textarea')x.type=type;x.value=value??'';box.append(x);container.append(box);return x;}
function select(container,label,choices,selected){const box=el('label',label);const x=el('select');for(const [value,l] of choices){const o=el('option',l);o.value=value;x.append(o);}x.value=selected??choices[0]?.[0]??'';box.append(x);container.append(box);return x;}
function check(container,label,checked){const x=el('input');x.type='checkbox';x.checked=checked;const l=el('label',undefined,'check');l.append(x,document.createTextNode(label));container.append(l);return x;}
function heading(title,desc){const section=el('section');section.append(el('h2',title),el('p',desc,'muted'));content().replaceChildren(section);return section;}
function link(href,label){try{const u=new URL(href);if(u.protocol!=='https:')return el('span',label);}catch{return el('span',label);}const a=el('a',label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;}
function tableRows(parent,rows){for(const r of rows){parent.append(el('div',r,'tile'));}}
// An existing school link follows the saved license. Refresh an open session
// when its permissions change, without rebuilding unchanged forms on every poll.
const accessSignature=s=>JSON.stringify([s.package,s.modules,s.feature_access,s.studyTools,s.role,s.enabled,s.license_until,s.subscription_status]);
let checkingAccess=false;
async function checkAccess(){
 if(checkingAccess||document.hidden||!token||isOwner||school?.account_kind!=='institution')return;
 const before=school;
 checkingAccess=true;
 try{
  const data=await (librarianPage?api('librarianWorkspace',{school:before.slug}):api('schools'));
  if(before!==school)return;
  const next=data.schools.find(s=>s.slug===before.slug);
  if(!next||accessSignature(before)!==accessSignature(next)){
   await refresh(data);notice('School access updated.');
  }
 }catch{ /* A temporary outage must not grant access. Each action rechecks scope. */ }
 finally{checkingAccess=false;}
}
document.addEventListener('visibilitychange',checkAccess);
setInterval(checkAccess,60000);
function licensed(key){
 return school.enabled&&school.subscription_status!=='awaiting_payment'&&Date.parse(school.license_until)>Date.now()&&
  school.modules.includes(key)&&portalModule(key);
}
function planPanel(p){
 const label=school.package||'custom';
 p.append(el('h3',label[0].toUpperCase()+label.slice(1)+' subscription'),el('p',$('licenseInfo').textContent));
 const locked=[];
 for(const [key,[title,mod]] of Object.entries(featureLabels)){
  if(key==='lesson'&&school.role==='learner')continue;
  if(!licensed(mod)||!portalHas(key))locked.push(title);
 }
 if(!school.studyTools?.length)locked.push('Study Studio');
 if(locked.length){
  const group=el('details');
  group.append(el('summary','🔒 Locked tools ('+locked.length+')'));
  const list=el('ul');for(const name of locked)list.append(el('li',name));
  group.append(list);p.append(group);
  if(!isOwner){
   if(school.role==='admin'){
    const request=el('a','Request subscription upgrade');
    request.href='mailto:support@scholinexus.com?subject='+encodeURIComponent('School upgrade request — '+school.slug)+
      '&body='+encodeURIComponent('Please send upgrade options for '+school.name+' ('+school.slug+'). Current package: '+label+'.');
    p.append(request,el('p','Opens your email app. Access changes after the owner approves and saves your new plan.'));
   }else p.append(el('p','Ask your school librarian about upgrading or enabling restricted tools.'));
  }
 }
 p.append(btn('Refresh access',()=>refresh(),'ghost'));
}
async function refresh(initial){
 const data=initial??await (librarianPage?api('librarianWorkspace',{school:school?.slug||targetSchool}):api('schools'));
 if(librarianPage&&(data.schools?.length!==1||!data.schools[0]?.slug||
    ((targetSchool||school?.slug)&&data.schools[0].slug!==(targetSchool||school?.slug))||
    data.schools[0].role!=='admin'||data.schools[0].account_kind!=='institution')){
  throw Error('This school requires an assigned librarian account.');
 }
 if(data.owner!==ownerPage||!Array.isArray(data.schools))throw Error('This account cannot sign in here.');
 schools=data.schools;access=data.access||{};isOwner=data.owner===true;packages=data.packages||{};featureLabels=data.features||{};chatFeatureLabels=data.chatFeatures||{};
 const requested=!school && signInQuery.has('school');
 const prev=school?.slug||targetSchool;
 const sel=$('schoolSelect');sel.replaceChildren();for(const s of schools){const o=el('option',s.name);o.value=s.slug;sel.append(o);}school=requested
  ? schools.find(s=>s.slug===targetSchool && s.account_kind==='institution')
  : prev ? schools.find(s=>s.slug===prev) : schools[0];
 if(!school){
  school=null;
  history=[];
  const prompt=el('option',requested||prev?'Requested school unavailable':'No workspace');
  prompt.value='';prompt.disabled=true;prompt.selected=true;sel.prepend(prompt);
 }
 if(school)sel.value=school.slug;drawNav();}
function drawNav(){
 replySpeech.stop();
 if(mainSite)$('joinSchool').hidden=!access.accountCodes||patron||isOwner||token.startsWith('personal_');
 epoch++;$('schoolName').textContent=school?.name||(isOwner?'Platform owner workspace':'Your account');$('schoolLabel').textContent=school?.name||(isOwner?'Owner':'Account');
 $('licenseInfo').textContent=school?(school.account_kind==='individual'?'Personal '+(school.personal_plan||'free'):(school.subscription_status==='awaiting_payment'?'Awaiting annual payment':school.enabled&&new Date(school.license_until)>new Date()?'Licensed until '+new Date(school.license_until).toLocaleDateString():'License inactive'))+' · '+school.credits+' AI requests remaining':(schools.length?'Select an authorized workspace.':isOwner?'Create the first school.':'Ask your librarian for a school access code.');
 consoleHeader();if(librarianPage)staffMetrics();
 const nav=$('nav');nav.replaceChildren();
 const options=school&&school.subscription_status!=='awaiting_payment'&&school.enabled&&Date.parse(school.license_until)>Date.now()?school.modules.filter(m=>m!=='visuals'&&portalModule(m)).map(m=>[m,modLabels[m]]):[];
 if(school?.studyTools?.length&&school.enabled&&Date.parse(school.license_until)>Date.now())options.push(['study','Study Studio']);
 if(school&&(school.account_kind==='individual'||isOwner||school.role==='admin'))options.push(['billing','Subscription & billing']);
 if(school&&school.account_kind!=='individual'&&(isOwner||school.role==='admin'))options.unshift(['admin','School administration'],['usage','School usage'],['branding','School identity']);
 if(school?.role==='admin'&&school.enabled&&Date.parse(school.license_until)<=Date.now()&&!tab)tab='billing';
 if(school?.account_kind==='institution'&&!isOwner)options.push(['plan','School subscription']);
 if(isOwner)ownerNavigation(options);
 const hasLinks=isOwner||schools.some(s=>s.account_kind==='institution'&&s.role==='admin');
 if(hasLinks)options.splice(1,0,['links','All links']);
 if(!options.some(([m])=>m===tab))tab=options[0]?.[0]||'empty';
 for(const [m,l] of options){const b=btn(l,()=>{tab=m;drawNav();});b.classList.toggle('active',m===tab);nav.append(b);}
 if(school?.account_kind==='institution'&&!isOwner){
  for(const [key,label] of Object.entries(modLabels)){
   if(licensed(key)&&(key!=='visuals'||portalHas('visual_search')||portalHas('diagram')))continue;
   nav.append(btn('🔒 '+label,()=>{tab='plan';drawNav();},'ghost'));
  }
 }
 document.body.classList.toggle('link-view',tab==='links');
 if(tab==='links'){
  const panel=el('section');
  content().replaceChildren(panel);
  const current=epoch;
  const managed=schools.filter(s=>s.account_kind==='institution'&&(isOwner||s.role==='admin'));
  const chosen=managed.includes(school)?school:null;
  const choose=s=>{school=s;$('schoolSelect').value=s.slug;history=[];drawNav();};
  import('./private-links.mjs').then(m=>{
   if(current===epoch&&panel.isConnected)m.privateHub(panel,hubUI,{
    managed,chosen,choose,owner:isOwner,onboarding:access.onboarding,
    options,sectionButton,ownerGuide:isOwner?ownerGuide:null,launchOwnerChat:isOwner?launchOwnerChat:null
   });
  }).catch(e=>notice(e.message,true));
  window.scrollTo(0,0);
  return;
 }
 render().catch(e=>notice(e.message,true));
}
async function enter(j,isPatron=false){
 token=j.token;patron=isPatron;
 if(ownerPage)tab=location.hash==='#bundles'?'bundles':location.hash==='#inbox'?'inbox':'links';
 else if(librarianPage)tab='admin';
 else if(!isPatron&&['return','cancel'].includes(billingReturn))tab='billing';
 else if(targetSchool&&signInQuery.get('chat')==='1')tab='assistant';
 await refresh(j.workspace);$('welcome').hidden=true;$('loginSection').hidden=true;$('workspace').hidden=false;$('account').hidden=false;if(mainSite)$('personalWorkspace').hidden=patron||token.startsWith('personal_');$('loginStatus').textContent='';$('workspace').scrollIntoView({block:'start'});if(mainSite&&pendingCode&&!$('joinSchool').hidden)$('joinSchool').click();else {pendingCode=null;if(targetSchool&&!isOwner&&school?.slug!==targetSchool){if(mainSite&&!$('joinSchool').hidden)$('joinSchool').click();notice('This account has no access to the requested school. Ask its librarian for a code.');}}}
function leave(){
 if(librarianPage&&$('assignedSchools')?.childElementCount){$('assignedSchools').replaceChildren();$('manualSchool').hidden=false;$('login').hidden=false;}
 document.body.classList.remove('link-view');
 for(const id of ['nav','schoolSelect','schoolBrand','schoolName','schoolLabel','licenseInfo'])$(id).replaceChildren();
 if(!mainSite){$('login').reset();$('password').type='password';}
 else {resetIndividual();$('login').reset();$('signup').reset();$('patronLogin').reset();}
 sessionEvents.length=0;pendingCode=null;replySpeech.stop();token='';school=null;schools=[];packages={};history=[];tab='';patron=false;isOwner=false;epoch++;$('workspace').hidden=true;$('account').hidden=true;$('welcome').hidden=false;$('loginSection').hidden=false;content().replaceChildren();}
$('login').onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;$('loginStatus').textContent='Signing in…';try{const j=await api(ownerPage?'ownerLogin':librarianPage?'librarianLogin':'login',{...(librarianPage?(targetSchool?{school:targetSchool}:{autoSchool:true}):{}),includeWorkspace:true,email:$('email').value,password:$('password').value});$('password').value='';if(librarianPage&&j.choices){chooseAssignment(j);return}await enter(j);}catch(e){leave();$('loginStatus').textContent=e.message;}finally{b.disabled=false;}};
if(mainSite)$('signup').onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{if($('repeatPassword').value!==$('signupPassword').value)throw Error('Passwords must match.');const j=await api('register',{email:$('signupEmail').value,password:$('signupPassword').value,adult:$('signupAdult').checked});$('signup').reset();$('loginStatus').textContent=j.message;}catch(e){$('loginStatus').textContent=e.message;}finally{b.disabled=false;}};
if(mainSite)$('patronLogin').onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{const j=await api('patronLogin',{includeWorkspace:true,code:$('patronCode').value});$('patronCode').value='';await enter(j,true);}catch(e){leave();$('loginStatus').textContent=e.message;}finally{b.disabled=false;}};
$('logout').onclick=async()=>{
 const personal=mainSite&&token.startsWith('personal_');
 const pending=api('logout');
 leave();
 if(personal){
  window.history.replaceState(null,'','/#individual');
  personalRoute();
 }
 const status=mainSite&&!$('individual').hidden?$('personalStatus'):$('loginStatus');
 status.textContent='Logged out on this device.';
 if(!ownerPage)status.closest('section').scrollIntoView({block:'start'});
 try{await pending;}catch{if(!token)status.textContent='Logged out on this device. Server logout could not be confirmed.';}
};
if(mainSite)$('personalWorkspace').onclick=async()=>{try{if(!confirm('Confirm you are an adult and accept the terms and privacy notice for personal access. Your verified email can be reviewed for account administration.'))return;await api('personalWorkspace',{adult:true,accepted:true});await refresh();const personal=schools.find(s=>s.account_kind==='individual');if(personal){school=personal;$('schoolSelect').value=school.slug;tab='assistant';history=[];drawNav();}}catch(e){notice(e.message,true);}};
$('schoolSelect').onchange=e=>{school=schools.find(s=>s.slug===e.target.value);history=[];tab='';drawNav();};
async function bookList(parent,books,{text,more,query}={}){
 if(!books.length){parent.append(el('p','No matching catalog records.'));return}
 const selected=school,session=token,holder=el('div');
 parent.append(holder);
 const current=()=>selected===school&&session===token&&holder.isConnected;
 const fetchPage=async page=>{
  if(!current())throw Error('Reopen the catalog.');
  return api('catalog',{text:text||query,page});
 };
 try{
  const {displayBooks}=await import('./catalog-cards.mjs');
  if(!current())return;
  displayBooks(holder,books,{more,fetchPage,all:query?async()=>{
   const result=await fetchPage(0);
   if(current()){holder.replaceChildren();displayBooks(holder,result.books,{more:result.more,fetchPage})}
  }:null});
 }catch{
  if(current())for(const b of books)holder.append(el('p',[b.title,b.author,b.call_number,b.subject,b.isbn,b.available==null?'Check availability':b.available+' available'].filter(Boolean).join(' · ')));
 }
}
function showVisual(parent,v){const fig=el('figure',undefined,'tile');const im=el('img');im.src=v.image_url;im.alt=v.alt||v.title;im.loading='lazy';im.referrerPolicy='no-referrer';im.onerror=()=>fig.remove();add(fig,im,el('figcaption',v.attribution_text),link(v.original_source_url,'Original source'),' · ',link(v.license_url,v.license));fig.append(btn('Report image',async()=>{await api('report',{image_id:v.image_id,reason:'Learner reported a concern'});fig.remove();notice('Image reported for school review.');},'ghost'));parent.append(fig);}
async function assist(){
 const p=heading('Learning assistant','Ask a curriculum, library or research question. Sources are linked only when a retrieved phrase matches; check the full context.');
 schoolHighlights(p);
 if(onFreePlan()){
  const plan=el('div',undefined,'tile');add(plan,el('p','Free plan · Up to 3 AI requests per day with available units.'),btn('View paid plans',viewPaidPlans,'ghost'));p.append(plan);
 }
 const log=el('div',undefined,'chatlog');p.append(log);
 for(const m of history){const row=el('div',undefined,'message '+(m.role==='user'?'me':''));add(row,el('h4',m.role==='user'?'You':'ScholiNexus'),el('p',m.content));if(m.role==='assistant')row.append(replySpeech.controls(m.content));log.append(row);}
 const audience=select(p,'Answer level',[['learner','Learner'],['teacher','Teacher'],['researcher','Researcher']]);
 const grade=select(p,'Grade level',[['','General'],...Array.from({length:12},(_,i)=>[String(i+1),'Grade '+(i+1)])]);const subject=select(p,'Subject',['General','English','Filipino','Mathematics','Science','Araling Panlipunan','Library and information literacy','Technology'].map(x=>[x,x]));const mode=select(p,'Learning mode',[['explain','Explain concepts'],['guide','Guided problem solving'],['practice','Practice and feedback'],['quiz','Formative quiz']]);p.append(el('small','Grade and subject preferences guide explanations; official DepEd competency alignment is not verified.'));const q=field(p,'Your question','textarea');q.placeholder='Explain photosynthesis, or list books about plants…';
 if(school.modules.includes("research")&&school.account_kind==="institution")p.append(el("small","Research and current questions may use external web search. Leave out personal details."));
 const examples=el('div',undefined,'row');for(const example of [...(school.account_kind==='institution'&&licensed('resources')&&portalHas('resources')?['Search school resources for astronomy']:[]),'Explain the water cycle','What are the ten Dewey main classes?','Find research about reading comprehension'])examples.append(btn(example,()=>{q.value=example;q.focus();},'ghost'));p.append(examples);const actions=el('div',undefined,'row');p.append(actions);
 const scholarly=licensed('research')&&portalHas('research_search')&&portalHas('research_citation')?check(p,'Scholarly sources only',false):null;
 const ask=btn('Ask ScholiNexus',async()=>{
  const text=q.value.trim();if(!text)return;const now=epoch, prior=history.slice(-8);
  const row=el('div',undefined,'message me');add(row,el('h4','You'),el('p',text));log.append(row);q.value='';
  const out=el('div',undefined,'message');out.textContent='Looking for relevant evidence…';log.append(out);
  let a;
  try{a=(await api('ask',{text: (grade.value||subject.value!=='General'||mode.value!=='explain') ? 'Learning preferences: '+(grade.value?'Grade '+grade.value:'general level')+'; subject: '+subject.value+'; mode: '+mode.value+'. Use age-appropriate language, guide rather than simply give answers in guided mode, and do not claim verified curriculum alignment. Question: '+text : text,history:prior,sourceFocus:scholarly?.checked?"scholar":undefined,audience:audience.value})).answer;}catch(e){out.textContent=e.message;q.value=text;return;}
  if(now!==epoch)return;
  if(!a.localLookup)history.push({role:'user',content:text},{role:'assistant',content:a.reply});history=history.slice(-16);
  out.replaceChildren(el('h4','ScholiNexus'),el('p',a.reply),el('small',a.status),replySpeech.controls(a.reply));
  showVideos(out,a.videos);
  if(a.books)bookList(out,a.books,{query:a.catalogQuery});
  if(a.schoolResources?.length){
   out.append(el('h4','Related resources from your library'));
   for(const r of a.schoolResources)out.append(add(el('p'),link(r.url,r.title)));
  }
  if(a.references?.length){out.append(el('h4','References (APA 7)'));for(const r of a.references){const card=el('div',undefined,'tile');const ref=el('p');for(const run of (r.runs||[{t:r.text||r.intext}]))ref.append(el(run.i?'em':'span',run.t));card.append(ref);if(r.url)card.append(link(r.url,'Source'));out.append(card);}}
  if(a.passages?.length){
   const panel=el('details');panel.append(el('summary','Read supporting excerpts'));
   for(const r of a.passages)panel.append(el('blockquote',r.quote),link(r.url,r.title));
   out.append(panel);
  }
  if(a.questions?.length){
   out.append(el('h4','Explore further'));
   for(const question of a.questions)out.append(btn(question,()=>{q.value=question;q.focus();},'ghost'));
  }
  if(a.consulted?.length){const d=el('details');d.append(el('summary','Retrieved materials (not all support claims)'));for(const src of a.consulted)d.append(add(el('p'),link(src.url,src.title),el('small',' · '+src.provider)));out.append(d);}
  out.append(btn('Copy answer',async()=>{await navigator.clipboard.writeText(a.reply);},'ghost'));if(!a.localLookup&&school.modules.includes('visuals')&&portalHas('visual_search'))try{const v=await api('visuals',{text,history:prior});if(now!==epoch)return;const holder=el('div');out.insertBefore(holder,out.children[2]||null);for(const x of v.visuals)showVisual(holder,x);if(v.generate)holder.append(btn('Draw labelled AI diagram',async()=>{const {diagram}=await api('diagram',{text:v.label});const tile=el('div',undefined,'tile');tile.append(el('h3',diagram.title));diagram.steps.forEach((step,i)=>{if(i)tile.append(el('div','↓','arrow'));tile.append(el('div',step,'step'));});tile.append(el('small',diagram.notice));holder.replaceChildren(tile);diagramDownloads(tile,diagram);},'ghost'));}catch{}
 });actions.append(ask,btn('New conversation',()=>{history=[];drawNav();},'ghost'));q.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!ask.disabled){e.preventDefault();ask.click();}});p.append(el('small','Ctrl/⌘ + Enter to send.'));
}
// Export only the bounded diagram already returned to this member.
function diagramDownloads(tile,diagram){
 const canvas=el('canvas'),ctx=canvas.getContext('2d');
 if(!ctx)return;
 canvas.width=1600;canvas.height=1200;
 function draw(active){
  ctx.fillStyle='#eef4fa';ctx.fillRect(0,0,1600,1200);
  ctx.fillStyle='#102b49';ctx.fillRect(0,0,1600,196);
  ctx.fillStyle='#7ee4d3';ctx.font='bold 26px sans-serif';ctx.fillText('SCHOLI   /   VISUAL LEARNING',76,64);
  ctx.fillStyle='white';ctx.font='bold 52px sans-serif';ctx.fillText(diagram.title,76,146,1440);
  const h=880/diagram.steps.length;
  diagram.steps.forEach((step,i)=>{
   const y=236+i*h;
   ctx.fillStyle=active===i?'#075e60':'white';ctx.fillRect(76,y,1448,h-14);
   ctx.fillStyle=active===i?'#a1f5dc':'#087570';ctx.font='bold 42px sans-serif';ctx.fillText(String(i+1).padStart(2,'0'),114,y+h/2+7);
   ctx.fillStyle=active===i?'white':'#102b49';ctx.font='34px sans-serif';
   const lines=[''];
   for(const word of step.split(/\s+/)){
    const line=(lines.at(-1)+' '+word).trim();
    if(ctx.measureText(line).width>1240&&lines.at(-1)&&lines.length<3)lines.push(word);
    else lines[lines.length-1]=line;
   }
   lines.forEach((line,j)=>ctx.fillText(line,218,y+h/2+4+(j-(lines.length-1)/2)*38,1240));
  });
  ctx.fillStyle='#425975';ctx.font='26px sans-serif';ctx.fillText(diagram.notice,76,1160,1440);
 }
 const save=(blob,ext)=>{
  if(!blob?.size)throw Error('Export unavailable. Try another browser.');
  const a=el('a');a.download='scholi-diagram.'+ext;a.href=URL.createObjectURL(blob);
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 };
 const row=el('div',undefined,'actions');
 tile.append(row);
 const studio=el('details');
 studio.append(el('summary','OpenHiggsfield project export'),el('p','Review the prompt before sharing. This saves a local JSON file. Generating media separately requires a provider account and may cost credits.'));
 const prompt=el('textarea');
 prompt.setAttribute('aria-label','Classroom media prompt');
 prompt.rows=4;prompt.value='Educational visual of '+diagram.title+'. '+diagram.steps.join(' → ');
 const aspect=el('select');aspect.setAttribute('aria-label','Media aspect ratio');
 for(const value of ['16:9','1:1','9:16'])aspect.append(el('option',value));
 studio.append(prompt,aspect);
 for(const [label,model,path] of [['Image','soul-2','higgsfield-ai/soul/v2/standard'],['Video','wan-2.7','wan/v2.7/text-to-video']]){
  studio.append(btn('Export '+label+' JSON',()=>{
   const text=prompt.value.trim();
   if(!text||text.length>1800)throw Error('Use a prompt of 1 to 1800 characters.');
   const body={prompt:text,aspect_ratio:aspect.value,resolution:'720p',...(model==='soul-2'?{batch_size:1,enhance_prompt:false}:{duration:5})};
   save(new Blob([JSON.stringify({model,path,body},null,2)],{type:'application/json'}),model+'.json');
  },'ghost'));
 }
 tile.append(studio);
 const png=btn('Download PNG',async()=>{
  draw(-1);save(await new Promise(resolve=>canvas.toBlob(resolve)),'png');
 },'ghost');
 row.append(png);
 if(!canvas.captureStream||!window.MediaRecorder?.isTypeSupported?.('video/webm'))return;
 const video=btn('Download video (WebM)',async()=>{
  const stream=canvas.captureStream(10);
  png.disabled=true;
  try{
   const recorder=new MediaRecorder(stream,{mimeType:'video/webm'}),chunks=[];
   recorder.ondataavailable=e=>chunks.push(e.data);
   await new Promise((resolve,reject)=>{
    let index=0,timer,pulse;
    recorder.onerror=()=>{clearInterval(pulse);clearTimeout(timer);reject(Error('Video export failed.'));};
    recorder.onstop=()=>{clearInterval(pulse);clearTimeout(timer);resolve();};
    function next(){
     if(!tile.isConnected||index===diagram.steps.length){recorder.stop();return;}
     video.textContent='Recording step '+(index+1)+' of '+diagram.steps.length;
     draw(index++);timer=setTimeout(next,3500);
    }
    recorder.start();next();
    let ticks=0;
    pulse=setInterval(()=>{
     ctx.fillStyle='#0e978c';
     ctx.fillRect(0,1190,1600*Math.min(1,++ticks/(14*diagram.steps.length)),10);
    },250);
   });
   if(tile.isConnected)save(new Blob(chunks,{type:'video/webm'}),'webm');
  }finally{
   stream.getTracks().forEach(track=>track.stop());png.disabled=false;video.textContent='Download video (WebM)';
  }
 },'ghost');
 row.append(video);
}
function exportResearch(refs,format){const clean=v=>String(v??'').replace(/[\r\n]+/g,' ').trim();const esc=v=>clean(v).replace(/[{}\\]/g,'');return refs.map((r,i)=>{const m=r.record||{},title=clean(m.title),url=clean(r.url),doi=clean(m.doi)||url.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'');const authors=(m.authors||[]).map(a=>clean(a.family?[a.family,a.given].filter(Boolean).join(', '):a.name)).filter(Boolean);const fields={title,author:authors.join(' and '),year:m.year,journal:m.container_title,publisher:m.publisher,volume:m.volume,number:m.issue,pages:m.pages,doi:doi.startsWith('10.')?doi:'',url};if(format==='ris')return ['TY  - '+(m.type==='book'?'BOOK':m.container_title?'JOUR':'GEN'),'TI  - '+title,...authors.map(x=>'AU  - '+x),...Object.entries({PY:m.year,JO:m.container_title,PB:m.publisher,VL:m.volume,IS:m.issue,SP:m.pages,DO:fields.doi,UR:url}).filter(([,v])=>v).map(([k,v])=>k+'  - '+clean(v)),'ER  - '].join('\n');return '@'+(m.type==='book'?'book':m.container_title?'article':'misc')+'{scholi'+(i+1)+',\n'+Object.entries(fields).filter(([,v])=>v).map(([k,v])=>'  '+k+' = {'+esc(v)+'}').join(',\n')+'\n}';}).join('\n\n');}
function downloadResearch(refs,format){if(!refs.length)throw Error('Find publications first.');const url=URL.createObjectURL(new Blob([exportResearch(refs,format)],{type:'text/plain'}));const a=el('a');a.href=url;a.download='scholi-references.'+(format==='ris'?'ris':'bib');a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function research(){const p=heading('Academic discovery','Search publication metadata or public repositories, or look up an exact DOI with Crossref.');const source=select(p,'Research source',[['all','All integrated sources'],['philippines','Philippine journals (DOAJ)'],['doaj','DOAJ'],['eric','ERIC'],['crossref','Crossref'],['datacite','DataCite'],['zenodo','Zenodo']]);const q=field(p,'Research keywords or DOI');q.placeholder='e.g. parental involvement and academic performance';const directory=el('a','Explore HERDIN and Philippine journal portals');directory.href='/#research-sources';directory.target='_blank';directory.rel='noopener';p.append(add(el('p'),directory));const out=el('div');out.setAttribute('aria-live','polite');let refs=[];const search=btn('Find publications',async()=>{if(!q.value.trim()){q.focus();return;}const now=epoch;out.replaceChildren(el('p','Searching scholarly metadata…'));refs=[];try{const r=await api('discover',{text:q.value.trim(),source:source.value});if(now!==epoch)return;refs=r.references||[];out.replaceChildren(el('p',r.notice,'muted'),el('p',refs.length+' results'));if(r.unavailable?.length)out.append(el('p','Temporarily unavailable: '+r.unavailable.join(', '),'muted'));if(!refs.length)out.append(el('p','Try broader keywords or a DOI.'));for(const ref of refs){const t=el('article',undefined,'tile');const citation=el('p');for(const run of ref.runs||[{t:ref.text}])citation.append(el(run.i?'em':'span',run.t));add(t,el('h3',ref.record.title),el('small',[ref.record.year,ref.record.container_title,ref.record.source].filter(Boolean).join(' · ')),citation,link(ref.url,ref.record.doi?'Open DOI':'Open repository record'),btn('Copy APA 7',async()=>{await navigator.clipboard.writeText(ref.text);},'ghost'));if(ref.openAccessUrl)t.append(document.createTextNode(' · '),link(ref.openAccessUrl,'View full text'));out.append(t);}}catch(e){out.replaceChildren(el('p',e.message,'error'));}});q.addEventListener('keydown',e=>{if(e.key==='Enter'&&!search.disabled){e.preventDefault();search.click();}});p.append(add(el('div',undefined,'row'),search,btn('Copy all citations',async()=>{if(!refs.length)throw Error('Find publications first.');await navigator.clipboard.writeText(refs.map(r=>r.text).join('\n\n'));},'ghost'),btn('Download citations',()=>{if(!refs.length)throw Error('Find publications first.');const url=URL.createObjectURL(new Blob([refs.map(r=>r.text).join('\n\n')],{type:'text/plain'}));const a=el('a');a.href=url;a.download='scholi-references.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},'ghost'),btn('Export RIS',()=>downloadResearch(refs,'ris'),'ghost'),btn('Export BibTeX',()=>downloadResearch(refs,'bib'),'ghost')),el('small','Exports include available author, year, journal, publisher and DOI metadata. Verify records before submission.'),out);
 const comparison=el('details',undefined,'tile');p.append(comparison);
 comparison.append(el('summary','Compare text passages'),el('p','Compare a draft with a source you provide. Both passages stay in this browser. Shared wording is a prompt to review citations, not a plagiarism verdict.'));
 const draft=field(comparison,'Draft passage','textarea');
 const excerpt=field(comparison,'Source excerpt','textarea');
 draft.maxLength=excerpt.maxLength=12000;
 const report=el('pre',undefined,'comparison-report');
 report.setAttribute('aria-live','polite');
 comparison.append(btn('Compare passages',async()=>{
  const draftText=draft.value.trim(),sourceText=excerpt.value.trim();
  if(!draftText||!sourceText){report.textContent='Enter both passages to compare them.';return;}
  const {analyzeSimilarity,similarityReport}=await import('./scholi-integrity-core.mjs');
  report.textContent=similarityReport(analyzeSimilarity(draftText,[{title:'Provided excerpt',text:sourceText}]));
 }),report);
}
function catalog(){const p=heading('Catalog discovery','Search the selected school’s catalog by title, author, subject, call number or ISBN.');const q=field(p,'Title, author, subject, call number or ISBN');const results=el('div');p.append(btn('Search',async()=>{const text=q.value.trim(),j=await api('catalog',{text,page:0});results.replaceChildren();await bookList(results,j.books,{text,more:j.more});}),results);}
async function resources(){const p=heading('Institutional resources','Your school decides which documents and services to offer.');const j=portalHas('resources')?await api('resourceList'):{resources:[],directory:[]};
 if(!p.isConnected)return;
 if(school.account_kind==='institution'&&portalHas('videos')){
  const search=field(p,'Search learning videos by topic','search');
  const results=el('div');
  p.append(btn('Find videos',async()=>{
   const {videos}=await api('videoSearch',{text:search.value});
   results.replaceChildren();
   if(videos.length)showVideos(results,videos);
   else results.append(el('p','No matching videos yet.'));
  }),results);
 }
 if(j.directory?.length){
  const directory=el('details',undefined,'tile');
  directory.append(el('summary','Teaching resources'));
  for(const item of j.directory)directory.append(link(item.url,item.name),el('p',item.note));
  p.append(directory);
 }
 if(!j.resources.length)p.append(el('p','No resources have been added yet.'));for(const r of j.resources){const card=el('article',undefined,'tile');add(card,el('small',r.kind+(r.staff_only?' • Staff only':'')),el('h3',r.title),el('p',r.content,'answer'));if(r.url)card.append(link(r.url,'Open school resource'));p.append(card);}}
function studio(){
 const p=heading('Library studio','Use excerpt-based abstracting, indexing, literature review and citation tools. AI suggestions require librarian review.');
 const tools=[['dewey','Dewey main classes'],['abstract','Abstracting'],['index','Indexing'],['matrix','Literature review matrix'],['evaluate','Research evaluation'],['apa','APA 7 formatting']];
 tools.push(['summarize','Summarize'],['paraphrase','Paraphrase'],['synthesis','Synthesize study excerpts']);
 if(school.account_kind==='institution'&&(isOwner||['teacher','admin'].includes(school.role)))tools.push(['lesson','Lesson planning']);
 const free=onFreePlan();
 if(free)p.append(el('p','Free includes the Dewey guide. Paid plans unlock the other Library Studio tools.'),btn('View paid plans',viewPaidPlans,'ghost'));
 const available=(free?tools.slice(0,1):tools).filter(([k])=>portalHas(k));
 if(!available.length){p.append(el('p','No tools are licensed.'));return;}
 const type=select(p,'Tool',available);
 const input=free?null:field(p,'Text or bibliographic details (do not paste confidential data)','textarea');
 const output=el('div',undefined,'answer tile');
 p.append(btn('Run tool',async()=>{output.textContent=(await api('libraryTool',{tool:type.value,text:input?.value||''})).result;}),output);
}
async function arcade(){const p=heading('Learning arcade','13 information-literacy and curriculum challenges. Scores are graded server-side; only pseudonyms appear on school leaderboards.');const {modes}=portalHas('arcade')?await api('arcade'):{modes:[]};const modesGrid=el('div',undefined,'grid');p.append(modesGrid);const arena=el('section',undefined,'tile');p.append(arena);for(const mode of modes)modesGrid.append(btn(mode,async()=>{
  const j=await api('quizStart',{mode});arena.replaceChildren(el('h3',mode));const answers=[];
  j.questions.forEach((q,i)=>{const fs=el('fieldset');fs.append(el('legend',q.prompt));q.options.forEach((v,k)=>{const input=el('input');input.type='radio';input.name='q'+i;input.onchange=()=>answers[i]=k;const l=el('label',undefined,'check');l.append(input,document.createTextNode(v));fs.append(l);});arena.append(fs);});
  arena.append(btn('Submit challenge',async()=>{if(j.questions.some((_,i)=>answers[i]==null))throw Error('Answer every question first.');const r=await api('quizSubmit',{attempt:j.attempt,answers});arena.replaceChildren(el('h3',r.score+' / '+r.total),el('p',r.score===r.total?'Well done! A teacher can issue your achievement certificate.':'Try another round.'));for(const f of r.feedback)arena.append(el('p',f.prompt+' — '+f.correct));if(portalHas('leaderboard'))arena.append(btn('School leaderboard',async()=>{const l=await api('leaderboard',{mode});const box=el('div',undefined,'tile');tableRows(box,l.leaders.map((x,i)=>i+1+'. '+x.alias+' — '+x.score+'/'+x.total));arena.append(box);},'ghost'));}));}));
 if(portalHas('certificates'))p.append(btn('My results and certificates',async()=>{const r=await api('certificates');arena.replaceChildren(el('h3','My achievements'));for(const c of r.certificates){const x=el('div',undefined,'tile');add(x,el('h3',c.mode),el('p',c.score+'/'+c.total+' • '+(c.certificate_id?'Teacher-issued achievement':'Not certified')));if(c.certificate_id)x.append(el('p','Certificate ID: '+c.certificate_id),el('p','Issued by '+school.name+' on '+new Date(c.certified_at).toLocaleDateString()),btn('Print achievement',()=>{const w=window.open('','_blank');if(!w)throw Error('Allow popups to print.');w.opener=null;const d=w.document;d.title='ScholiNexus achievement';const h=d.createElement('h1');h.textContent='Certificate of achievement';const t=d.createElement('p');t.textContent=school.name+' · '+c.mode+' · '+c.score+'/'+c.total+' · '+c.certificate_id;d.body.append(h,t);w.print();}));arena.append(x);}}));
 if(portalHas('certificates')&&(isOwner||school.role!=='learner'))p.append(btn('Issue certificates',async()=>{const r=await api('certificates',{all:true});arena.replaceChildren(el('h3','Eligible completed challenges'));for(const c of r.certificates.filter(c=>c.score===c.total&&!c.certificate_id))arena.append(add(el('div',undefined,'tile'),el('p',c.mode+' · attempt '+c.id),btn('Issue',async()=>{await api('certify',{attempt:c.id});notice('Achievement certificate issued.');})));},'ghost'));
}
function parseCSV(text){const rows=[];let row=[],v='',quoted=false;for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(quoted&&text[i+1]==='"'){v+='"';i++;}else quoted=!quoted;}else if(!quoted&&ch===','){row.push(v);v='';}else if(!quoted&&ch==='\n'){row.push(v.replace(/\r$/,''));rows.push(row);row=[];v='';}else v+=ch;}if(quoted)throw Error('CSV has an unclosed quote.');if(row.length||v)rows.push([...row,v]);const aliases=new Map([['book_title','title'],['authors','author'],['subjects','subject'],['call_no','call_number'],['callnumber','call_number'],['isbn_13','isbn'],['isbn_10','isbn'],['isbn13','isbn'],['isbn10','isbn']]);
 const headers=rows.shift()?.map(x=>{const h=x.trim().toLowerCase().replace(/\.$/,'').replace(/[ -]+/g,'_');return aliases.get(h)||h});if(headers&&new Set(headers).size!==headers.length)throw Error('Duplicate CSV column.');if(rows.some(r=>r.some(Boolean)&&r.length!==headers.length))throw Error('Check CSV column counts.');if(!headers?.includes('title'))throw Error('CSV must contain a title column.');return rows.filter(r=>r.some(Boolean)).map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]||''])));}
async function billing(){const p=heading('Subscription & billing','Payment is verified on the server. Renew manually before expiry; payment confirmations are not tax invoices.');
 const current=epoch;const j=await api('billing');if(current!==epoch)return;p.append(el('p',school.account_kind==='individual'?'Current plan: '+(school.personal_plan||'free')+(!onFreePlan()&&school.personal_paid_until?' · term ends '+new Date(school.personal_paid_until).toLocaleDateString():''):'Annual institutional license'));
 if(school.account_kind==='individual'){
  p.append(el('h3','Compare workspace tools'),
   el('p','Free includes the learning assistant, academic search, read-aloud, Learning Arcade and the Dewey guide.'),
   el('p','Plus and Professional add visual learning and Library Studio tools for APA 7 citations, review matrices, evaluation, abstracting, indexing, summaries, paraphrasing and synthesis.'),
   el('p','With available units, Plus allows up to 15 AI requests per day and Professional allows up to 30.'));
 }
 if(onFreePlan())p.append(el('p','Free includes 5 starter AI request units total, with up to 3 per day when AI is enabled. Paid terms and credit packs are one-time prepaid purchases.'));
 if(!j.enabled)p.append(el('p','Online checkout is unavailable. Ask your school or ScholiNexus account contact about payment arrangements.','muted'));
 if(j.mode==='test')p.append(el('p','PayMongo test mode. Checkout uses test payment methods.','muted'));
 if(school.account_kind==='institution'){
  const labels={starter:'Starter',campus:'Campus',network:'Network',custom:'Custom'};
  p.append(el('p','School package: '+(labels[school.package]||'Custom')));
  if(school.included_services)p.append(el('p',school.included_services,'included-services'));
 }
 const method=j.enabled&&j.methods?.length
  ?select(p,'Payment method',[['','Choose on PayMongo'],...j.methods.map(item=>[item.id,item.label])])
  :null;
 const labels={plus_month:'Plus · 30 days',plus_year:'Plus · 365 days',professional_month:'Professional · 30 days',professional_year:'Professional · 365 days',credits:'15 AI request units',institution:'Annual institutional renewal'};
 for(const [key,plan] of Object.entries(j.plans)){const tile=el('div',undefined,'tile');tile.append(el('h3',labels[key]||key),el('p',new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(plan.amount_minor/100)),el('small',plan.credit_units+' included AI request units; not unlimited AI.'));const buy=btn('Continue to secure checkout',async()=>{if(!confirm('Continue to PayMongo for a one-time payment of '+new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(plan.amount_minor/100)+'?'))return;const r=await api('checkout',{product:key,expectedAmount:plan.amount_minor,...(method?.value?{paymentMethod:method.value}:{})});const url=new URL(r.checkoutUrl);if(url.protocol!=='https:'||url.host!=='checkout.paymongo.com'||url.username||url.password)throw Error('Invalid checkout address.');location.assign(url.href);});buy.disabled=!j.enabled||!school.enabled||plan.amount_minor<1000;tile.append(buy);p.append(tile);}
 p.append(el('h3','Payment history'));tableRows(p,j.orders.map(o=>o.product+' · PHP '+(o.amount_minor/100).toFixed(2)+(o.mode==='test'?' · Test payment':'')+' · '+o.status+' · '+new Date(o.created_at).toLocaleDateString()+' · '+o.id));if(!j.orders.length)p.append(el('p','No payment records.'));
}
function adminPanel(){const root=heading('School administration','Manage the catalog, resources, and visual settings for '+school.name+'.');
 const board=librarianPage?staffBoard(root):null;
 let p=board?.settings||root;
 const summary=el('div',undefined,'tile');add(summary,el('h3','Workspace overview'),el('p',$('licenseInfo').textContent),el('p','Enabled modules: '+(school.modules.map(key=>modLabels[key]).filter(Boolean).join(', ')||'None')));if(!board){p.append(summary);planPanel(summary);}
 p=board?.access||root;
 const codes=el('div',undefined,'tile');p.append(codes);codes.append(el('p',access.accountCodes?'Verified account access is on. Patrons sign in, then choose Join school.':'Verified account access is off.'));codes.append(el('h3','Institution access codes'),el('p','Codes are displayed once. Share only with authorized patrons. Revocation invalidates access.'));const role=select(codes,'Access type',[['learner','Learner'],['teacher','Faculty']]);const days=field(codes,'Valid for days','number',30);codes.append(btn('Create access code',async()=>{if(!access.accountCodes&&!access.anonymousCodes)throw Error('Enable patron access before issuing codes.');const r=await api('createCode',{role:role.value,days:Number(days.value)});showCode(codes,role.value,r.code);}),btn('View access codes',async()=>{const r=await api('codes');const list=el('div');for(const c of r.codes){const row=el('div',undefined,'tile');row.append(el('p',c.role+' · '+new Date(c.expires_at).toLocaleDateString()+' · '+(c.revoked_at?'Revoked':Date.parse(c.expires_at)<=Date.now()?'Expired':'Issued')));if(!c.revoked_at)row.append(btn('Revoke',async()=>{if(confirm('Revoke this code and its sessions?')){await api('revokeCode',{id:c.id});row.replaceChildren(el('p','Revoked'));}}));list.append(row);}codes.append(list);},'ghost'));
 p=board?.settings||root;
 if(licensed('visuals')&&portalHas('visual_search')){
 const vis=check(p,'Enable retrieved visual learning',school.settings?.visuals),gen=check(p,'Allow on-demand AI diagrams',school.settings?.generation);if(!portalHas('diagram')){gen.checked=false;gen.disabled=true;}const providers=['wikimedia','openverse','smithsonian','europeana'].map(m=>[m,check(p,'Enable '+m,!school.settings?.disabledProviders?.includes(m))]);p.append(btn('Save visual settings',async()=>{await api('settings',{visuals:vis.checked,generation:gen.checked,disabledProviders:providers.filter(([,c])=>!c.checked).map(([m])=>m)});await refresh();notice('Settings saved.');}));
 }
 p=board?.catalog||root;
 if(licensed('catalog')){
  const cat=el('div',undefined,'tile'),selected=school,current=()=>selected===school&&cat.isConnected;
  p.append(cat);
  import('./catalog-editor.mjs').then(({catalogEditor})=>{
   if(current())catalogEditor(cat,selected.slug,{el,btn,field,parseCSV,api,notice,current});
  }).catch(()=>{cat.textContent='Catalog editor unavailable. Refresh the page to retry.';});
 }
 p=board?.resources||root;
 if(!board||licensed('resources')&&portalHas('resources'))highlightEditor(p);
 if(licensed('resources')&&portalHas('resources')){
 p.append(el('p','Add approved YouTube watch links as school resources. Include topic keywords in the title and clear Staff only to include learners.'));
 const resource=el('div',undefined,'tile');p.append(resource);resource.append(el('h3','School resource / optional service'));const rid=field(resource,'Record ID (leave blank to add)','number');const kind=select(resource,'Type',['policy','hours','services','reading','reservation','catalog_link','plan','report','other'].map(v=>[v,v]));const title=field(resource,'Title'),body=field(resource,'Content','textarea'),url=field(resource,'Approved HTTPS service link','url');const staff=check(resource,'Staff only',true);
 resource.append(btn('Save resource',async()=>{await api('resourceSave',{id:rid.value?Number(rid.value):undefined,kind:kind.value,title:title.value,content:body.value,url:url.value,staff_only:staff.checked});notice('Resource saved.');}),btn('Remove resource',async()=>{if(!confirm('Remove this resource?'))return;await api('resourceRemove',{id:Number(rid.value)});notice('Resource removed.');},'ghost'),btn('View resources',async()=>{const r=await api('resourceList');tableRows(resource,r.resources.map(x=>x.id+' · '+x.title+' · '+x.kind));},'ghost'));
 }
 p=board?.settings||root;
 p.append(btn('Usage ledger',async()=>{const j=await api('ledger');tableRows(p,j.ledger.map(x=>x.delta+' · '+x.reason+' · '+new Date(x.at).toLocaleString()));},'ghost'),btn('Review reported images',async()=>{const j=await api('reports');for(const r of j.reports){const x=el('div',undefined,'tile');add(x,el('p',r.image_id+' · '+r.reason+' · '+r.status),btn('Approve',async()=>{await api('review',{id:r.id,status:'approved'});x.remove();}),btn('Keep hidden',async()=>{await api('review',{id:r.id,status:'rejected'});x.remove();},'ghost'));p.append(x);}},'ghost'));
}
async function render(){switch(tab){
 case 'plan':return planPanel(heading('School access','Your school subscription and role determine which tools are available.'));
 case'study':{
  const current=epoch;
  const p=heading('Study Studio','Checking school access…');
  const [{tools},{studyStudio}]=await Promise.all([api('schoolStudyTools'),import('./school-study.mjs')]);
  if(current===epoch&&p.isConnected)studyStudio(p,tools,{el,btn,field,select,add});
  return;
 }
 case'usage':return usagePanel();
 case'branding':return branding();
case'assistant':return assist();case'catalog':return catalog();case'research':return research();case'resources':return resources();case'library_tools':return studio();case'arcade':return arcade();case'billing':return billing();case'admin':return adminPanel();default:
 if(isOwner)return renderOwner();
 if(!school&&!schools.length){
  const p=heading('Connect your school','Use an invitation from your school or ask the librarian for an access code.');
  const demo=el('a','Explore the school pilot with sample data');demo.href='https://scholinexus.com/pilot';demo.target='_blank';demo.rel='noopener';
  p.append(demo);return;
 }
 if(!school&&signInQuery.has('school'))return heading('School access required','Select an authorized workspace or ask your school for an invitation.');heading('No modules available','Ask your administrator to enable access.');}}

function showCode(panel,role,code){
 const row=el('div',undefined,'tile');
 const box=field(row,(role==='teacher'?'Faculty':'Learner')+' · save this code now','text',code);
 box.readOnly=true;
 row.append(btn('Copy code',async()=>{
  box.select();
  try{await navigator.clipboard.writeText(code);notice('Code copied.');}
  catch{notice('Code selected. Use your device’s copy command.');}
 },'ghost'));
 if(access.accountCodes){
  const show=btn('Show private QR',async()=>{await qrButton(row,code);show.remove();},'ghost');
  row.append(show);
 }
 panel.append(row);
}

if(mainSite)$('joinSchool').onclick=()=>{
 epoch++;
 const p=heading('Join school','Enter the access code your librarian gave you. Access lasts up to eight hours. You can re-enter a valid code to renew it.');
 const input=field(p,'School access code','password');
 input.autocomplete='off';input.maxLength=36;if(pendingCode){input.value=pendingCode;pendingCode=null;}
 p.append(btn('Activate access',async()=>{
  const chat=!!targetSchool&&signInQuery.get('chat')==='1';
  const result=await api('joinSchool',{code:input.value.trim(),...(targetSchool?{targetSchool,chat}:{})});
  if(!p.isConnected)return;
  input.value='';school={slug:result.slug};tab=chat?'assistant':'';history=[];
  await refresh();
  if(school?.slug!==result.slug)throw Error('Access could not be confirmed. Sign in again.');
  notice('Access confirmed for '+school.name+'.');
 }),btn('Cancel',drawNav,'ghost'));input.focus();
};

function acceptInvitation(){
 const params=new URLSearchParams(location.hash.slice(1));
 const hash=params.get('invite_hash');
 if(params.get('type')!=='invite'||(!hash&&!params.get('access_token')))return;
 const bearer=params.get('access_token');
 window.history.replaceState(null,'',location.pathname+location.search+'#loginSection');
 const form=el('form',undefined,'tile');
 form.append(el('h2','Complete your invitation'),el('p','Choose a password for your invited account.'));
 const pass=field(form,'Password (12–128 characters)','password');
 const repeat=field(form,'Confirm password','password');
 for(const input of [pass,repeat]){input.required=true;input.minLength=12;input.maxLength=128;input.autocomplete='new-password';}
 const save=el('button','Set password');save.type='submit';form.append(save);
 $('login').hidden=true;
 $('login').before(form);
 form.onsubmit=async e=>{
  e.preventDefault();
  if(pass.value!==repeat.value){$('loginStatus').textContent='Passwords do not match.';return;}
  save.disabled=true;
  try{
   const response=await fetch('/school-platform',{credentials:'omit',cache:'no-store',method:'POST',headers:{'content-type':'application/json',...(hash?{}:{authorization:'Bearer '+bearer})},
    body:JSON.stringify({action:hash?'acceptMailInvite':'finishInvite',hash,password:pass.value}),signal:AbortSignal.timeout(20000)});
   const result=await response.json();
   if(!response.ok||!result.ok)throw Error(result.error||'Account setup failed.');
   form.reset();form.remove();$('login').hidden=false;$('loginStatus').textContent=result.message;
  }catch(err){$('loginStatus').textContent=err.message;}finally{save.disabled=false;}
 };
 $('loginSection').scrollIntoView({block:'start'});pass.focus();
}
if(mainSite)acceptInvitation();
if(mainSite)api('accessOptions').then(({access:options})=>{
 if(options){
  $('patronLogin').closest('details').hidden=!options.anonymousCodes;
  $('codeHint').hidden=!options.accountCodes;
 }
}).catch(()=>{});

function showVideos(parent,videos){
 if(!videos?.length)return;
 parent.append(el('h3','Recommended videos'));
 for(const v of videos){
  const card=el('article',undefined,'tile');
  const play=btn('Watch here',()=>{
   const frame=el('iframe');
   frame.title=v.title;
   frame.src='https://www.youtube-nocookie.com/embed/'+v.id;
   frame.allowFullscreen=true;
   frame.className='lessonVideo';
   play.replaceWith(frame);
  });
  card.append(el('h4',v.title),play,link('https://www.youtube.com/watch?v='+v.id,'Open on YouTube'));
  parent.append(card);
 }
}

function schoolHighlights(parent){
 if(school.account_kind!=='institution'||!school.modules.includes('resources'))return;
 const box=el('section');
 parent.append(box);
 api('resourceList').then(({resources})=>{
  if(!box.isConnected)return;
  for(const title of ['Most borrowed books','Top borrowers']){
   const entries=resources.filter(r=>r.kind==='reading'&&r.title===title);
   if(!entries.length)continue;
   const card=el('details',undefined,'tile');
   card.append(el('summary',title));
   for(const r of entries)card.append(el('p',r.content,'answer'));
   box.append(card);
  }
 }).catch(()=>{ /* Optional highlights must never interrupt chat. */ });
}

function highlightEditor(parent){
 if(!school.modules.includes('resources'))return;
 const panel=el('details',undefined,'tile');
 panel.append(el('summary','Publish borrowing highlights'),el('p','Use ranked book titles or approved aliases only. Do not include student names, IDs or borrowing histories. These entries appear to members of this school.'));
 const title=select(panel,'Showcase',[['Most borrowed books','Most borrowed books'],['Top borrowers','Top borrowers']]);
 const body=field(panel,'Ranked list, one entry per line','textarea');
 panel.append(btn('Publish to school',async()=>{
  if(!body.value.trim())throw Error('Enter a ranked list.');
  const {resources}=await api('resourceList');
  const old=resources.find(r=>r.title===title.value&&r.kind==='reading'&&!r.staff_only);
  if(old&&!confirm('Replace the existing '+title.value+' list?'))return;
  await api('resourceSave',{id:old?.id,kind:'reading',title:title.value,content:body.value.trim(),staff_only:false,url:''});
  body.value='';notice('Highlights published.');
 }));
 parent.append(panel);
}

