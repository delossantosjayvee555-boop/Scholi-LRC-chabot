'use strict';
(() => {
 const status=$('loginStatus');
 const form=$('login');
 const picker=$('schoolPicker');
 picker.school.oninput=()=>{picker.school.value=picker.school.value.toLowerCase().trim();};
 const showPicker=message=>{
  picker.hidden=false;
  status.textContent=message;
 };
 const manual=$('manualSchool');
 const automatic=!signInQuery.has('school');
 manual.hidden=false;
 manual.onclick=e=>{
  if(!automatic)return;
  e.preventDefault();
  const useCode=picker.hidden;
  form.hidden=useCode;picker.hidden=!useCode;
  status.textContent='';$('password').value='';
  manual.textContent=useCode?'Use staff email instead':'Use a school identifier instead';
  (useCode?picker.school:$('email')).focus();
 };
 if(!automatic){
  manual.textContent='Use staff email instead';
  if(!targetSchool||signInQuery.getAll('school').length!==1){
   showPicker('Check your school identifier or use your assigned dashboard link.');
   return;
  }
 }
 if(targetSchool){
  location.replace('https://scholinexus.com/librarian?school='+encodeURIComponent(targetSchool));
  return;
 }
 const recovery='https://scholinexus.com/recover.html';
 if(targetSchool){
  $('staffReset').href=recovery+'?librarian='+targetSchool;
  $('memberSignIn').href='/school?school='+targetSchool;
 }
 $('revealPassword').onchange=e=>$('password').type=e.target.checked?'text':'password';
 $('staffPassword').onclick=async e=>{
  e.preventDefault();
  if(!confirm('Log out and verify your email to change your password? This updates every ScholiNexus sign-in that uses this email.'))return;
  const url=recovery+'?librarian='+encodeURIComponent(school.slug);
  await $('logout').onclick();
  location.assign(url);
 };
 if(automatic){
  $('setupHelp').hidden=form.hidden=false;
  $('staffSchool').textContent='Sign in with your staff email. We’ll find your assigned library.';
  return;
 }
 status.textContent='Checking the school link…';
 api('schoolBrand',{slug:targetSchool,linkPage:true}).then(({name})=>{
  if(!name)throw Error();
  $('staffSchool').textContent=name;
  document.title=name+' · Librarian dashboard | ScholiNexus';
  $('staffInfo').hidden=$('setupHelp').hidden=form.hidden=false;
  status.textContent='';
 }).catch(()=>{
  showPicker('School unavailable. Check your link and license with your school contact.');
 });
})();

// Keep each form mounted when switching between administration sections.
function staffBoard(root){
 root.className='staffBoard';
 root.replaceChildren();
 const tabs=el('div',undefined,'staffTabs');
 tabs.setAttribute('role','group');
 tabs.setAttribute('aria-label','Library administration');
 root.append(tabs);
 const sections={},controls=[];
 const show=key=>{
  for(const [name,button] of controls){
   sections[name].hidden=name!==key;
   button.setAttribute('aria-pressed',String(name===key));
  }
 };
 function section(key,label){
  const panel=el('section',undefined,'staffSection');
  panel.id='staff-'+key;panel.setAttribute('aria-label',label);
  const button=btn(label,()=>show(key));
  button.setAttribute('aria-controls',panel.id);
  sections[key]=panel;controls.push([key,button]);
  tabs.append(button);root.append(panel);
 }
 if(licensed('catalog'))section('catalog','Catalog');
 section('access','Patron access');
 if(licensed('resources')&&portalHas('resources'))section('resources','Resources');
 section('settings','Settings & reports');
 const share=document.createElement('a');
 share.href='/school?school='+encodeURIComponent(school.slug);
 share.textContent='Open student catalog ↗';share.target='_blank';share.rel='noopener';
 if(sections.catalog)sections.catalog.append(share,btn('Copy student link',async()=>{
  await navigator.clipboard.writeText(share.href);notice('School catalog link copied.');
 },'ghost'));
 const security=el('div',undefined,'tile');
 security.append(el('h3','Staff account'),
  el('p','You can keep your current password. To change it, verify your email after signing out. This changes your own account across SCHOLI. The shared desk PIN stays the same.'),
  btn('Change my password',()=>$('staffPassword').click(),'ghost'));
 sections.settings.append(security,el('h3','Library settings and reports'));
 show(controls[0][0]);
 return sections;
}
function staffMetrics(){
 const metrics=$('staffMetrics');
 metrics.replaceChildren();
 if(!school)return;
 for(const [title,value] of [['Subscription',school.package||'Custom'],['AI requests left',Number(school.credits||0).toLocaleString()],['License expires',new Date(school.license_until).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})]]){
  metrics.append(add(el('div'),el('small',title),el('strong',value)));
 }
}

function chooseAssignment(j){
 const panel=$('assignedSchools');
 token=j.token;
 $('login').hidden=true;
 $('manualSchool').hidden=true;
 $('loginStatus').textContent='';
 panel.replaceChildren(el('h2','Choose your library'));
 for(const item of j.choices){
  const choice=btn(item.name||item.slug,async()=>{
   const session=token;
   for(const button of panel.querySelectorAll('button'))button.disabled=true;
   try{
    const workspace=await api('librarianWorkspace',{school:item.slug});
    if(token!==session)return;
    if(workspace.schools?.[0]?.slug!==item.slug)throw Error('Check your assignment.');
    await enter({token:session,workspace});
   }catch(e){
    if(token===session)$('loginStatus').textContent=e.message;
   }finally{
    for(const button of panel.querySelectorAll('button'))button.disabled=false;
   }
  });
  panel.append(choice);
 }
 panel.append(btn('Cancel and sign out',()=>$('logout').onclick(),'ghost'));
 panel.querySelector('button')?.focus();
}
