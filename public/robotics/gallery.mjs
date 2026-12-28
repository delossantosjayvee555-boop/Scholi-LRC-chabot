import {validProject} from './validate.mjs';
import {review} from './review.mjs';
const $ = s => document.querySelector(s);
let token;
let sessionVersion=0;
function clearSession() {
  sessionVersion++;
  token=null;
  review(null);
  $('#gallery').replaceChildren();
  $('#class-code').value='';
}
async function request(path,method='GET',body) {
  const response=await fetch('/api/'+path,{method,headers:{'content-type':'application/json',
    ...(token ? {authorization:'Bearer '+token} : {})},body:body && JSON.stringify(body)});
  const data=await response.json();
  if(!response.ok) throw Error(data.error || 'Try signing in again.');
  return data;
}
export function preview(project) {
  const img=document.createElement('img');
  img.width=160;
  img.alt='Robot preview';
  if(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(project.image)) img.src=project.image;
  else img.hidden=true;
  return img;
}
export function startGallery(button,save) {
  const note=text=>$('#class-note').textContent=text;
  const action=(label,fn)=>button(label,async()=>{try{await fn();}catch(e){note(e.message);}});
  const email=()=>$('#class-email').value.trim();
  const refresh=async()=>{
    const version=sessionVersion;
    const {projects,teacher}=await request('robotics/gallery');
    if(version!==sessionVersion) return;
    review(teacher ? projects : null);
    $('#gallery').replaceChildren(...projects.map(({id,project,visible})=>{
      const li=document.createElement('li');
      li.append(preview(project),String(project.name).slice(0,40),visible?' · Published in exhibition':' · Private',
        action('Save a copy',async()=>{if(!validProject(project)) throw Error('Invalid project.');await save({...project,id:crypto.randomUUID()});note('Copy saved here.');}));
      if(teacher) li.append(action(visible?'Hide':'Publish',async()=>{
        await request('robotics/gallery','PUT',{id,visible:!visible}); await refresh();
      }));
      return li;
    }));
    note(teacher?'Teacher view. Check for personal details before publishing.':'Only published work and your own submissions are shown.');
  };
  $('#class-actions').append(
    action('Send code',async()=>{await request('robotics/account/start','POST',{email:email()});note('Check your school email.');}),
    action('Sign in',async()=>{
      const code=$('#class-code').value.trim();
      clearSession();
      const version=sessionVersion;
      const session=await request('robotics/account/verify','POST',{email:email(),code});
      if(version!==sessionVersion) return;
      token=session.token; $('#class-code').value=''; await refresh();
    }),action('Refresh gallery',refresh),action('Sign out',()=>{clearSession();$('#class-email').value='';note('Signed out.');}));
  return project=>action('Submit to class',async()=>{
    if(!token) return note('Sign in below before submitting.');
    if(!confirm('Send this robot, picture and program for teacher review? Leave out personal information.')) return;
    if(!validProject(project)) throw Error('Check your project before submitting.');
    const {name,image,design,blocks}=project;
    await request('robotics/gallery','POST',{project:{name,image,design,blocks}});
    await refresh();
  });
}
