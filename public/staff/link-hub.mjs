const destination=path=>new URL(path,path.startsWith('/librarian?')?location.origin:'https://scholinexus.com').href;
// Build share targets from a fixed directory. Never copy the current URL,
// which could contain an invitation, owner pass or other private state.
export const publicPage=['ScholiNexus links','/links'];
export const publicGroups=[
 ['Website & school previews',[
  ['School pilot preview','/pilot','play','For prospects to try a fictional school without signing up.'],
  ['Guided pilot tour','/pilot?tour=1','play','For a first meeting. Walk through chat, books and library tools.'],
  ['Sample librarian view','/pilot?role=admin','school','For librarians to try sample settings. Edits reset on reload.'],
  ['ScholiNexus website','/','globe','For anyone discovering ScholiNexus and its services.'],
  ['Product video','/#product-tour','play','For a quick introduction at a meeting or in an email.'],
  ['Plans & pricing','/#pricing','book','For decision makers comparing subscription options.']
 ]],
 ['Accounts & workspaces',[
  ['Register account','/#register','person','For adults starting a personal account. School access is separate.'],
  ['Personal login','/#individual','person','For individuals returning to their personal study workspace.'],
  ['Individual chat','https://chat.scholinexus.com/','chat','For personal study with an individual chat account.'],
  ['School sign-in','/#loginSection','school','For school members with an account or a private invitation.'],
  ['Log in with an email code','/#email-code','person','For adults who prefer a one-time personal sign-in code.'],
  ['Account recovery','/recover.html','person','For account holders who need to reset a password.']
 ]],
 ['Features & school subscriptions',[
  ['School licensing','/#licensing','school','For procurement teams reviewing school license terms.'],
  ['Customization','/#customization','grid','For schools choosing branding and library options.'],
  ['Free app','/#free-plan','person','For individual users exploring the free plan and app.'],
  ['Research sources','/#research-sources','book','For researchers reviewing the available collections.'],
  ['Features','/#features','grid','For faculty comparing teaching and research tools.'],
  ['Workspace options','/#workspaces','grid','For visitors choosing between personal and school access.']
 ]],
 ['Help & policies',[
  ['Contact support','/#support','chat','For users who need help with access or subscriptions.'],
  ['Common questions','/#questions','book','For prospective clients reviewing frequently asked questions.'],
  ['Privacy','/privacy.html','book','For users and schools reviewing how the website handles data.'],
  ['Terms & billing','/terms.html','book','For subscribers reviewing payments and service terms.'],
  ['Chat privacy','https://chat.scholinexus.com/privacy.html','chat','For individual chatbot users reviewing data practices.']
 ]]
];
export function schoolLinks(slug,assistant=true){
 if(typeof slug!=='string'||!/^[a-z0-9][a-z0-9-]{1,62}$/.test(slug))throw Error('Invalid school link.');
 const links=[
  ['School link page','/links?campus='+slug,'grid','For the school community. Shows the school name and available sign-in links.']
 ];
 if(assistant)links.push(['School chatbot','/?school='+slug+'&chat=1#loginSection','chat','For enrolled learners and faculty. Opens the assistant after school sign-in.']);
 links.push(['School workspace','/?school='+slug+'#loginSection','school','For assigned librarians and members. Each person sees tools for their role.']);
 return links;
}
const paths={
 arrow:'M5 19 19 5M6 5h13v13',
 school:'M2 9 12 4l10 5-10 5z M6 11v6q6 5 12 0v-6 M22 9v7',
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 chat:'M4 4h16q2 0 2 2v10q0 2-2 2H9l-6 4v-5q-1 0-1-2V6q0-2 2-2z M7 9h10 M7 13h6',
 person:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 7 0 0 1 16 0',
 globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20 M12 2q-9 10 0 20 9-10 0-20',
 play:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M10 8l6 4-6 4z',
 book:'M12 6q-4-3-10-2v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
 copy:'M8 8h12v13H8z M4 16H3V3h12v1',
 share:'M12 16V2m-5 5 5-5 5 5 M5 11H3v10h18V11h-2',
 qr:'M3 3h6v6H3z M15 3h6v6h-6z M3 15h6v6H3z M15 15h2v2h-2z M21 15v6h-6'
};
function icon(key){
 const ns='http://www.w3.org/2000/svg';
 const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 path.setAttribute('d',paths[key]);svg.append(path);return svg;
}

export function directory(root,{el,add,btn},title,caption,page,{showPublicLink=false}={}){
 root.className='linkHub';
 const status=el('div',undefined,'hubStatus');
 status.setAttribute('role','status');
 let timer;
 function announce(message){
  clearTimeout(timer);status.textContent=message;
  timer=setTimeout(()=>status.textContent='',2700);
 }
 const head=el('div',undefined,'hubHead');
 const intro=add(el('div'),el('small','SCHOLINEXUS  /  LINKS'),el('h1',title),el('p',caption));
 const actions=el('div',undefined,'hubActions');
 head.append(intro,actions);root.append(head,status);
 function controls(row,[name,path],full=false){
  const url=destination(path);
  function action(label,key,fn){
   const button=btn(full?label:'',fn,'ghost');
   button.prepend(icon(key));
   button.title=label+' · '+name;
   button.setAttribute('aria-label',label+' · '+name);
   row.append(button);
  }
  const copyLabel=showPublicLink?'Copy public link':'Copy page';
  action(full?copyLabel:'Copy link','copy',async()=>{
   try{await navigator.clipboard.writeText(url);announce(name+' copied.');}
   catch{window.prompt('Copy this link',url);}
  });
  if(navigator.share)action('Share','share',async()=>{
   try{await navigator.share({title:name,url});}
   catch(e){if(e.name!=='AbortError')announce('Use Copy link to share.');}
  });
  action('QR code','qr',async()=>{
   try{
    const {qrCanvas}=await import('./school-share.mjs');
    if(!row.isConnected)return;
    const canvas=qrCanvas(url);
    canvas.setAttribute('aria-label','Scan to open '+name);
    const dialog=el('dialog',undefined,'hubDialog');
    dialog.setAttribute('aria-label',name+' QR code');
    dialog.append(el('h2',name),canvas,el('p',url),btn('Download QR',()=>canvas.toBlob(blob=>{
     if(!blob)return;
     const a=el('a');a.download='scholinexus-'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.png';
     a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
    })),btn('Close',()=>dialog.close(),'ghost'));
    dialog.onclose=()=>dialog.remove();
    root.append(dialog);dialog.showModal();
   }catch{announce('Unable to show the QR code. Try copying the link.');}
  });
 }
 if(showPublicLink){
  const open=el('a','Open public links','hubOpen');
  open.href=destination(publicPage[1]);open.target='_blank';open.rel='noopener noreferrer';
  open.append(icon('arrow'));actions.append(open);
 }
 controls(actions,page,true);
 function group(parent,label,items){
  const section=el('section',undefined,'hubGroup');
  if(label)section.append(el('h2',label));
  const grid=el('div',undefined,'hubGrid');
  for(const entry of items){
   const [name,path,key,purpose]=entry;
   const a=el('a');
   a.href=destination(path);a.target='_blank';a.rel='noopener noreferrer';
   const label=add(el('span',undefined,'hubLabel'),el('span',name),el('small',purpose));
   a.setAttribute('aria-label',name);
   a.append(icon(key),label,add(el('span',undefined,'hubArrow'),icon('arrow')));
   const row=add(el('div',undefined,'hubRow'),a);
   controls(row,entry);grid.append(row);
  }
  section.append(grid);parent.append(section);
 }
 function common(){
  const [previews,accounts,...more]=publicGroups;
  group(root,...previews);
  group(root,...accounts);
  for(const [name,items] of more){
   const details=add(el('details',undefined,'hubMore'),el('summary',name));
   group(details,null,items);root.append(details);
  }
 }
 return {group,common};
}

export async function publicHub(root,ui){
 const {el,api}=ui;
 const params=new URLSearchParams(location.search);
 const scoped=params.has('campus');
 let entries,name;
 if(scoped){
  root.textContent='Checking the school link…';
  try{
   const slug=params.get('campus');
   entries=schoolLinks(slug);
   const brand=await api('schoolBrand',{slug,linkPage:true});
   name=brand.name;
   if(brand.assistant===false)entries=schoolLinks(slug,false);
   if(!name)throw Error();
   root.replaceChildren();
  }catch{
   const back=el('a','Open ScholiNexus links');back.href='/links';
   root.className='linkHub';root.replaceChildren(el('h1','School unavailable'),el('p','Ask your librarian for a current link.'),back);
   return;
  }
 }
 const hub=directory(root,ui,name||'All links',scoped?'Use your school account to sign in.':'Try a fictional school without an account, or sign in to your own workspace.',entries?.[0]||publicPage);
 if(scoped)hub.group(root,'Your school',entries.slice(1));
 hub.common();
}
