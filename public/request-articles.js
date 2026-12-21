'use strict';
/* Self-service article requests: search open access first, then message the library directly. */
(()=>{
const box=document.getElementById('request');if(!box)return;
const id=i=>document.getElementById(i),val=i=>id(i).value.trim();
const node=(t,x,c)=>{const n=document.createElement(t);if(x)n.textContent=x;if(c)n.className=c;return n};
const get=u=>fetch(u,{signal:AbortSignal.timeout(12000),referrerPolicy:'no-referrer'}).then(r=>r.ok?r.json():Promise.reject());
const SOURCES={
 ERIC:q=>get('https://api.ies.ed.gov/eric/?format=json&rows=30&search='+q).then(j=>(j.response?.docs||[]).filter(r=>String(r.id).startsWith('ED')&&r.e_fulltextauth).slice(0,4).map(r=>({title:r.title,year:r.publicationdateyear,url:'https://files.eric.ed.gov/fulltext/'+r.id+'.pdf'}))),
 'Europe PMC':q=>get('https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&pageSize=4&query='+q+'%20AND%20OPEN_ACCESS%3Ay').then(j=>j.resultList.result.map(r=>({title:r.title,year:r.pubYear,url:'https://europepmc.org/article/'+r.source+'/'+r.id}))),
 DOAJ:q=>get('https://doaj.org/api/search/articles/'+q+'?pageSize=4').then(j=>j.results.map(r=>({title:r.bibjson.title,year:r.bibjson.year,url:r.bibjson.link?.find(l=>/^https:/.test(l.url))?.url||'https://doaj.org/article/'+r.id})))};
id('reqFind').onclick=async()=>{
 const out=id('reqOut'),q=val('reqDetails').replace(/[^\p{L}\p{N}\s-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,120);
 if(q.length<3){out.textContent='Type your topic or article title first.';return}
 out.textContent='Searching free full-text sources…';
 const names=Object.keys(SOURCES),res=await Promise.allSettled(names.map(n=>SOURCES[n](encodeURIComponent(q))));
 out.textContent='';let total=0;
 res.forEach((r,i)=>(r.value||[]).forEach(a=>{if(!a.title)return;total++;const p=node('p'),l=node('a',a.title.replace(/<[^>]+>/g,''));l.href=a.url;l.target='_blank';l.rel='noopener noreferrer';p.append(l,' · '+(a.year||'n.d.')+' · '+names[i]);out.append(p)}));
 const failed=names.filter((_,i)=>res[i].status==='rejected');
 out.prepend(node('p',total?'Free to open now. Check that each one suits your topic:':'No free article found. Try fewer words, or message the library below.'));
 if(failed.length)out.append(node('p','Did not respond: '+failed.join(', ')+'.','muted'));
};
function message(){
 if(val('reqName').length<2||val('reqDetails').length<5){id('reqOut').textContent='Add your name and what you need first.';return null}
 const list=id('reqBasket').checked?basket.slice(0,5).map((x,i)=>(i+1)+'. '+String(x.title).slice(0,150)+(x.doi?' (DOI '+x.doi+')':'')):[];
 return ['Good day! I would like to request articles.','Name: '+val('reqName'),'Grade/Section or position: '+(val('reqGrade')||'-'),'I need: '+val('reqDetails').slice(0,600),...list].join('\n');
}
const to=box.dataset.to,done=t=>{id('reqOut').textContent=t};
id('reqTeams').onclick=()=>{const m=message();if(!m)return;window.open('https://teams.microsoft.com/l/chat/0/0?users='+encodeURIComponent(to)+'&message='+encodeURIComponent(m),'_blank','noopener');done('Teams is opening. Press Send there to deliver your request.')};
id('reqMail').onclick=()=>{const m=message();if(!m)return;location.href='mailto:'+to+'?subject='+encodeURIComponent('Article request: '+val('reqName'))+'&body='+encodeURIComponent(m.slice(0,1200));done('Your email app is opening. Press Send there. If nothing opens, use Copy message.')};
id('reqCopy').onclick=async()=>{const m=message();if(!m)return;try{await navigator.clipboard.writeText(m);done('Copied. Paste it in Teams or an email to '+to+'.')}catch{done(m)}};
})();
