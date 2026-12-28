'use strict';
const ownerPage=document.body.hasAttribute('data-owner-portal');
const librarianPage=document.body.hasAttribute('data-librarian-portal');
const mainSite=!ownerPage&&!librarianPage;
const signInQuery=new URLSearchParams(ownerPage?'':location.search);
let pendingCode=!mainSite?null:new URLSearchParams(location.hash.slice(1)).get('join');
if(pendingCode){
 window.history.replaceState(null,'',location.pathname+'#loginSection');
 if(!/^sch_[a-zA-Z0-9_-]{32}$/.test(pendingCode))pendingCode=null;
 else document.getElementById('loginStatus').textContent='School code received. Sign in to review your access.';
}
const targetSchool=/^[a-z0-9][a-z0-9-]{1,62}$/.test(signInQuery.get('school')||'')?signInQuery.get('school'):null;
if(targetSchool&&mainSite){
 const login=document.querySelector('#login h2');
 const header=document.querySelector('#loginSection h2');
 login.textContent='School sign-in';
 header.textContent='School workspace';
 document.querySelector('#loginSection > div > p:not(.eyebrow)').textContent='Use your verified account. New patrons can select Join school after signing in and enter their private code.';
 document.addEventListener('DOMContentLoaded',async()=>{
  try{
   const brand=await api('schoolBrand',{slug:targetSchool});
   const name=brand.name;
   login.textContent=name+' sign-in';
   header.textContent=name+' workspace';
   document.title=name+' | ScholiNexus';
   const strip=el('div',undefined,'brandStrip '+brand.color);
   if(brand.badge)strip.append(el('strong',brand.badge));
   if(brand.tagline)strip.append(el('span',brand.tagline));
   header.after(strip);
  }catch{header.textContent='School unavailable. Check the link with your librarian.';}
 });
}
function sectionButton(label,target){
 return btn(label,()=>{tab=target;drawNav();content().scrollIntoView({block:'start'});},'ghost');
}
function consoleHeader(){
 const area=$('schoolBrand');area.replaceChildren();
 if(!school)return;
 const brand=school.settings?.brand;
 if(brand){
  area.className='brandStrip '+brand.color;
  if(brand.badge)area.append(el('strong',brand.badge));
  if(brand.tagline)area.append(el('span',brand.tagline));
 }
 if((isOwner||school.role==='admin')&&school.account_kind==='institution'&&school.enabled){
  const left=Math.ceil((Date.parse(school.license_until)-Date.now())/86400000);
  if(left<=30){
   area.append(el('span',left<=0?'License expired.':'Renew in '+left+' days.'),sectionButton('Review billing','billing'));
  }
 }
}
function bars(p,items,format){
 const max=Math.max(1,...items.map(pair=>pair[1]));
 for(const [name,n] of items){
  const bar=el('progress');bar.max=max;bar.value=n;bar.setAttribute('aria-label',name);
  p.append(add(el('div',undefined,'reportBar'),el('span',name),bar,el('strong',format(n))));
 }
}
async function usagePanel(){
 const p=heading('School usage',school.name+' · Last 30 days. Activity counts accounts that spent AI units, not all visitors.');
 const data=await api('usage');if(!p.isConnected)return;
 p.append(el('h3',data.people+' AI users · '+data.units+' units consumed'));
 bars(p,data.modules.map(([key,n])=>[modLabels[key]||key,n]),String);
 if(!data.units)p.append(el('p','No AI units used during this period.'));
}
function branding(){
 const p=heading('School identity',school.name+' · Visible to members in this workspace.');
 const old=school.settings?.brand||{};
 const badge=field(p,'School initials','text',old.badge);badge.maxLength=8;
 const tagline=field(p,'Welcome message','text',old.tagline);tagline.maxLength=100;
 const color=select(p,'Accent',[['teal','Teal'],['gold','Gold'],['blue','Blue'],['violet','Violet']],old.color||'teal');
 const sample=el('div');
 const draw=()=>{sample.className='brandStrip '+color.value;sample.replaceChildren(el('strong',badge.value.toUpperCase()||school.name),el('span',tagline.value));};
 badge.oninput=tagline.oninput=color.onchange=draw;draw();
 p.append(sample,btn('Save identity',async()=>{
  await api('brand',{badge:badge.value.trim().toUpperCase(),tagline:tagline.value.trim(),color:color.value});
  if(p.isConnected){await refresh();notice('School identity saved.');}
 }));
}
async function qrButton(row,code){
 const {qrCanvas}=await import('./school-share.mjs');
 const img=qrCanvas('https://scholinexus.com/#join='+encodeURIComponent(code));
 img.className='privateCodeQR';
 row.append(el('p','Anyone with this QR can use the code. Share privately. Sign-in is still required.'),img);
}
