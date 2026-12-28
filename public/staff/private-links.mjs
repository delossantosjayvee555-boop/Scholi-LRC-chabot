import {directory,schoolLinks,publicPage} from './link-hub.mjs';

const purposes={
 overview:'Onboard a school and review every license.',
 chatUsage:'Review personal accounts and chat usage.',
 schoolChat:'Grant a teacher or learner access by email.',
 owner:'Set the school license, features and librarian role.',
 ai:'Check the AI provider, credits and refill schedule.',
 admin:'Manage the catalog, resources and patron codes.',
 usage:'Review activity for the selected school.',
 branding:'Edit the school badge, colors and greeting.',
 assistant:'Try a question in the selected workspace.',
 research:'Search academic sources and references.',
 catalog:'Find titles in this school’s collection.',
 arcade:'Open practice activities and quizzes.',
 resources:'Browse approved school information.',
 library_tools:'Use library and writing tools.',
 study:'Open the licensed study tools.',
 billing:'Review subscription and payment details.',
 finance:'Review verified revenue and orders.',
 renewals:'Check expiry dates and prepare reminders.',
 inbox:'Read and reply to website inquiries.',
 share:'Manage the school number, QR code and Wi-Fi link.',
 bulk:'Import a roster of school members.',
 audit:'Review school administration changes.'
};

export function privateHub(root,ui,{managed,chosen,choose,owner,onboarding,options,sectionButton,launchOwnerChat,ownerGuide}){
 const {el,add,select,btn,api}=ui;
 const hub=directory(root,ui,'All links',owner?
  'Keep this bookmark private. Share the public directory with clients or choose a school below.':
  'Share the public directory with visitors or choose a school below. Your tools stay private.',
  publicPage,{showPublicLink:true});
 if(owner){
  root.append(add(el('div',undefined,'hubShortcut'),sectionButton('Chatbot bundles','bundles'),el('small','Assign tools and issue private school invitations.')));
  const inbox=sectionButton('Website inbox','inbox');
  root.append(add(el('div',undefined,'hubShortcut'),inbox,el('small','Read visitor conversations and reply privately.')));
 }
 const tools=add(el('details',undefined,'hubMore hubPrivate'),el('summary',owner?'Owner tools':'Admin tools'));
 const shortcuts=el('div',undefined,'hubTools');
 tools.append(el('p','Private shortcuts for your account. Use the link cards below to share with others.'));
 function shortcut(button,note){
  const item=el('div',undefined,'hubShortcut');
  item.append(button,el('small',note));shortcuts.append(item);
 }
 if(owner)shortcut(btn('Open owner chat',launchOwnerChat),'Launch your private chat session.');
 for(const [key,label] of options){
  if(key!=='links'&&key!=='inbox'&&key!=='bundles')shortcut(sectionButton(label,key),purposes[key]||'Open this workspace tool.');
 }
 tools.append(shortcuts);root.append(tools);
 if(owner&&!managed.length)ownerGuide(root,null);
 if(managed.length){
  const box=el('section',undefined,'hubSchool');
  const picker=select(box,'Manage school',[['','Choose a school'],...managed.map(s=>[s.slug,s.name])],chosen?.slug||'');
  picker.options[0].disabled=true;
  picker.onchange=()=>{const next=managed.find(s=>s.slug===picker.value);if(next)choose(next);};
  root.append(box);
  if(owner)ownerGuide(box,chosen);
  if(chosen){
   const live=chosen.enabled&&Date.parse(chosen.license_until)>Date.now()&&chosen.subscription_status!=='awaiting_payment';
   if(live){
    const assistant=chosen.modules?.includes('assistant')&&(chosen.feature_access==null||chosen.feature_access.includes('assistant'));
    box.append(el('p','These links open sign-in. Send private invitations and access codes separately.'));
    const destinations=schoolLinks(chosen.slug,assistant);
    destinations.push(['Librarian dashboard','/librarian?school='+chosen.slug,'person',
     'Staff only. Send privately to assigned librarians. Each signs in with their own verified email and password.']);
    hub.group(box,null,destinations);
    if(!assistant)box.append(el('p','The learning assistant is outside this school’s current feature selection.'));
   }else box.append(el('p','This school needs an active license to share links.'));
   if(onboarding&&(live||owner)){
    const extra=add(el('details',undefined,'hubMore'),el('summary','School number, preview image & Wi-Fi'));
    extra.append(el('p','Use Internet for email and posters if the school agrees to a public number. Choose School Wi-Fi for devices on the same campus network. The image toggle changes link previews.'));
    box.append(extra);
    extra.ontoggle=async()=>{
     if(!extra.open)return;
     extra.ontoggle=null;
     const wrap=el('div','Loading school number…');extra.append(wrap);
     try{
      const [module,{number}]=await Promise.all([import('./school-share.mjs'),api('schoolShare',{school:chosen.slug,schoolId:chosen.id})]);
      if(!extra.isConnected)return;
      wrap.replaceChildren();module.sharingPanel(wrap,chosen,number,ui,owner);
     }catch(e){wrap.textContent=e.message;}
    };
   }
  }
 }
 hub.common();
}
