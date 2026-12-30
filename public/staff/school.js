'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const valid=s=>/^[a-z0-9][a-z0-9-]{1,62}$/.test(s);
 const requested=new URLSearchParams(location.search).getAll('school');
 if(requested.length===1&&valid(requested[0]))$('slug').value=requested[0];
 function links(){
  const slug=$('slug').value.trim().toLowerCase();
  const base='https://scholinexus.com/'+(valid(slug)?'?school='+slug:'');
  $('join').href=base+'#loginSection';
  $('full').href=base+'#loginSection';
 }
 links();$('slug').oninput=links;
 let token='',school='',timer;
 async function call(action,data={},auth=token){
  const r=await fetch('/school-platform',{method:'POST',cache:'no-store',credentials:'omit',
   headers:{'content-type':'application/json',...(auth?{authorization:'Bearer '+auth}:{})},
   signal:AbortSignal.timeout(65000),body:JSON.stringify({action,school,...data})});
  const j=await r.json();
  if(!r.ok||!j.ok)throw Object.assign(Error(j.error||'School service unavailable.'),{status:r.status});
  return j;
 }
 function close(message){
  clearTimeout(timer);
  if(token)call('logout').catch(()=>{});
  token='';school='';$('scholar').checked=false;
  $('desk').hidden=$('exit').hidden=true;
  $('welcome').hidden=false;
  $('results').replaceChildren();$('query').value=$('name').textContent=$('status').textContent='';
  $('loginStatus').textContent=message;
 }
 $('exit').onclick=()=>close('Signed out.');
 window.addEventListener('pageshow',e=>{if(e.persisted)close('Sign in again to continue.');});
 $('access').onsubmit=async e=>{
  e.preventDefault();
  const slug=$('slug').value.trim().toLowerCase();
  if(!valid(slug)){$('loginStatus').textContent='Use the school identifier from your link.';return;}
  links();
  const button=$('access').querySelector('button');
  button.disabled=true;$('loginStatus').textContent='Checking school membership…';
  try{
   const j=await call('login',{school:slug,email:$('email').value,password:$('password').value,includeWorkspace:true});
   token=j.token;
   const s=j.workspace.schools.find(x=>x.account_kind==='institution'&&x.slug===slug);
   if(!s)throw Error('Your account is not enrolled at this school. Use your school invitation first.');
   const has=(key)=>s.modules.includes(key)&&(s.feature_access==null||s.feature_access.includes(key));
   if(!s.enabled||!(Date.parse(s.license_until)>Date.now())||s.subscription_status==='awaiting_payment'||(!has('catalog')&&!has('assistant')))throw Error('School access is unavailable. Please contact your librarian.');
   school=slug;
   $('catalogSearch').disabled=$('catalogSearch').hidden=!has('catalog');
   $('ask').disabled=$('ask').hidden=!has('assistant');
   $('focusLabel').hidden=!has('assistant')||!s.modules.includes('research')||
    (s.feature_access!=null&&(!s.feature_access.includes('research_search')||!s.feature_access.includes('research_citation')));
   $('resourceHint').hidden=!has('assistant')||!has('resources');
   $('name').textContent=[s.settings?.brand?.badge,s.name].filter(Boolean).join(' · ');
   $('welcome').hidden=true;$('desk').hidden=$('exit').hidden=false;
   $('query').focus();
   timer=setTimeout(()=>close('Session expired. Sign in again.'),Math.min(Date.parse(s.license_until)-Date.now(),(j.expiresIn||3600)*1000));
  }catch(err){close(err.message);}
  finally{button.disabled=false;$('password').value='';}
 };
 for(const button of document.querySelectorAll('[data-question]')){
  button.onclick=()=>{
   if(!token||$('ask').disabled||$('ask').hidden)return;
   $('query').value=button.dataset.question;
   $('scholar').checked=false;
   $('search').requestSubmit($('ask'));
  };
 }
 $('search').onsubmit=async e=>{
  e.preventDefault();
  const text=$('query').value.trim(),session=token;
  if(!text||!session)return;
  const ask=e.submitter===$('ask')||$('catalogSearch').hidden;
  $('results').replaceChildren();$('status').textContent='Searching…';
  const buttons=$('search').querySelectorAll('button');
  buttons.forEach(b=>b.disabled=true);
  try{
   const data=await call(ask?'ask':'catalog',{text,page:ask?undefined:0,sourceFocus:ask&&!$('focusLabel').hidden&&$('scholar').checked?'scholar':undefined});
   if(token!==session)return;
   const books=data.answer?.books||data.books||[];
   $('status').textContent=data.answer?.reply||(books.length?'Matching records · Availability reflects the last catalog update.':'No matching records in this school’s catalog.');
   function links(title,rows){
    if(!rows?.length)return;
    const heading=document.createElement('h3');heading.textContent=title;
    const list=document.createElement('ul');
    for(const r of rows){
     const label=r.text||r.title||r.intext;
     if(!label)continue;
     const li=document.createElement('li');li.textContent=label;
     if(r.url){
      try{
       const url=new URL(r.url);
       if(url.protocol==='https:'&&!url.username&&!url.password){
        const a=document.createElement('a');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';
        a.textContent=label;li.replaceChildren(a);
       }
      }catch{}
     }
     list.append(li);
    }
    if(list.children.length)$('results').append(heading,list);
   }
   links('Related resources from your library',data.answer?.schoolResources);
   links('References',data.answer?.references);
   if(data.answer?.passages?.length){
    const details=document.createElement('details'),summary=document.createElement('summary');
    summary.textContent='Read supporting excerpts';details.append(summary);
    for(const r of data.answer.passages){
     const quote=document.createElement('blockquote'),source=document.createElement('cite');
     quote.textContent=r.quote;source.textContent=r.title;quote.append(source);details.append(quote);
    }
    $('results').append(details);
   }
   if(data.answer?.questions?.length){
    const heading=document.createElement('h3');heading.textContent='Explore further';$('results').append(heading);
    for(const question of data.answer.questions){
     const choice=document.createElement('button');choice.type='button';choice.textContent=question;
     choice.onclick=()=>{$('query').value=question;$('query').focus();};
     $('results').append(choice);
    }
   }
   if(books.length){
    const target=$('results');
    const {displayBooks}=await import('./catalog-cards.mjs');
    if(token!==session)return;
    const fetchPage=async page=>{
     if(token!==session)throw Error('Sign in again.');
     return call('catalog',{text,page});
    };
    const all=data.answer?.catalogQuery?()=>{
     $('query').value=data.answer.catalogQuery;$('search').requestSubmit();
    }:null;
    displayBooks(target,books,{more:data.more,fetchPage,all});
   }
  }catch(err){
   if(token!==session)return;
   if(err.status===401||err.status===403)close(err.message);
   else $('status').textContent=err.message;
  }finally{buttons.forEach(b=>b.disabled=b.hidden);}
 };
})();
