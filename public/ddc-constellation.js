'use strict';
/* DDC constellation for the DDC Tutor. Division labels are short learning descriptions, not the official captions. */
(()=>{
const box=document.getElementById('ddcSky');if(!box)return;
const C=['Computers & general works','Philosophy & psychology','Religion','Social sciences','Language','Science','Technology','Arts & recreation','Literature','History & geography'];
const D=[
'Computing & knowledge|Bibliographies|Library science|Encyclopedias|Unassigned|Magazines & serials|Organizations & museums|News & publishing|Collected works|Rare books',
'Philosophy|Metaphysics|Knowledge & causes|Occult & paranormal|Schools of thought|Psychology|Logic|Ethics|Ancient & Eastern thought|Modern Western thought',
'Religion in general|Philosophy of religion|The Bible|Christianity|Christian life|Christian ministry|Church & society|History of Christianity|Christian denominations|Other religions',
'Society & culture|Statistics|Political science|Economics|Law|Government & military|Social problems & services|Education|Trade & transport|Customs & folklore',
'Language & linguistics|English|German|French|Italian|Spanish & Portuguese|Latin|Greek|Other languages|Unassigned',
'Science in general|Mathematics|Astronomy|Physics|Chemistry|Earth science|Fossils|Biology|Plants|Animals',
'Technology in general|Medicine & health|Engineering|Agriculture|Home & family|Business management|Chemical engineering|Manufacturing|Specific products|Building',
'The arts|Landscape & planning|Architecture|Sculpture|Drawing & crafts|Painting|Printmaking|Photography|Music|Sports & performance',
'Literature & rhetoric|American|English|German|French|Italian|Spanish & Portuguese|Latin|Greek|Other literatures',
'History|Geography & travel|Biography|Ancient world|Europe|Asia|Africa|North America|South America|Other places'].map(s=>s.split('|'));
D[4][9]='Other languages';D[4][8]='Unassigned';
const HUE=[200,275,45,15,170,130,95,320,350,230];
const NS='http://www.w3.org/2000/svg';
const h=(t,x,c)=>{const n=document.createElement(t);if(x!=null)n.textContent=x;if(c)n.className=c;return n};
const s=(t,a,p)=>{const n=document.createElementNS(NS,t);for(const k in a)n.setAttribute(k,a[k]);p?.append(n);return n};
const num=n=>String(n).padStart(3,'0');
const bar=h('div',null,'sky-bar'),svg=s('svg',{viewBox:'0 0 600 520',role:'group','aria-label':'DDC knowledge constellation'}),info=h('p',null,'sky-info'),shelf=h('div',null,'sky-shelf'),mark=h('i');
info.setAttribute('aria-live','polite');
C.forEach((n,i)=>{const b=h('button',num(i*100));b.type='button';b.title=n;b.style.setProperty('--h',HUE[i]);b.onclick=()=>show(i);shelf.append(b)});shelf.append(mark);
let tour=null;const stop=()=>{clearInterval(tour);tour=null};
const btn=(t,fn)=>{const b=h('button',t);b.type='button';b.onclick=()=>{stop();fn()};bar.append(b)};
const at=(i,r)=>[300+Math.cos(i/10*6.283-1.571)*r*1.15,260+Math.sin(i/10*6.283-1.571)*r];
function star(x,y,hue,top,sub,fn,r){
 const g=s('g',{class:'sky-star',tabindex:0,role:'button','aria-label':top+' '+sub},svg);
 s('circle',{cx:x,cy:y,r,fill:`hsl(${hue} 80% 65%)`},g);
 s('text',{x,y:y-r-6,class:'n'},g).textContent=top;s('text',{x,y:y+r+14},g).textContent=sub;
 g.onclick=()=>{stop();fn()};g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();g.onclick()}};
}
const place=n=>{mark.style.left=(n/10)+'%';mark.hidden=false};
function home(){
 svg.textContent='';mark.hidden=true;
 C.forEach((n,i)=>{const [x,y]=at(i,190);s('line',{x1:300,y1:260,x2:x,y2:y},svg);star(x,y,HUE[i],num(i*100),n.split(' &')[0],()=>show(i),14)});
 star(300,260,50,'DDC','All knowledge',home,24);
 info.textContent='Every subject has an address. Ten classes split into ten divisions, then ten sections, and decimals narrow further. Pick a star.';
}
function show(c,d,full){
 svg.textContent='';
 D[c].forEach((n,i)=>{const [x,y]=at(i,190);s('line',{x1:300,y1:260,x2:x,y2:y,class:i===d?'lit':''},svg);star(x,y,HUE[c],num(c*100+i*10),n.length>20?n.slice(0,19)+'…':n,()=>show(c,i),i===d?17:10)});
 star(300,260,HUE[c],num(c*100),C[c].split(' &')[0],()=>show(c),24);
 const code=full||num(c*100+(d||0)*10);place(parseFloat(code));
 info.textContent=d==null?`${num(c*100)} ${C[c]}: ten neighbouring divisions, so related books sit together.`:
  `Path: Knowledge → ${num(c*100)} ${C[c]} → ${num(c*100+d*10)} ${D[c][d]}${full?' → '+full:''}. A reader who finds this shelf also finds its neighbours.`;
}
/* Same 100 books, unsorted and then classified. */
let sorted=false;
function books(){
 svg.textContent='';mark.hidden=true;sorted=false;const dots=[];
 for(let i=0;i<100;i++){const c=i%10,el=s('circle',{r:7,fill:`hsl(${HUE[c]} 80% 65%)`,class:'book'},svg),r=[20+(i*137)%560,20+(i*263)%470],o=[48+c*56+(Math.floor(i/10)%2)*18,150+Math.floor(i/20)*40];
  el.style.transform=`translate(${r[0]}px,${r[1]}px)`;dots.push([el,r,o])}
 C.forEach((n,i)=>s('text',{x:57+i*56,y:390,class:'n col'},svg).textContent=num(i*100));
 const flip=()=>{sorted=!sorted;dots.forEach(([el,r,o])=>{const p=sorted?o:r;el.style.transform=`translate(${p[0]}px,${p[1]}px)`});svg.classList.toggle('sorted',sorted);
  info.textContent=sorted?'Classified: each subject has one predictable area, so browsing and finding get easier and new books slot in without rearranging the system.':'Unclassified: 100 books in no order. To find one subject you may have to check them all.';};
 sorted=true;flip();svg.onclick=()=>{if(dots[0][0].isConnected)flip()};info.textContent+=' Tap the sky to classify them.';
}
btn('✦ Constellation',()=>{svg.classList.remove('sorted');home()});
btn('📚 Why it matters',books);
btn('▶ Tour',()=>{let i=0;show(0);tour=setInterval(()=>{if(++i>9||!box.offsetParent){stop();home()}else show(i)},2600)});
box.append(bar,svg,shelf,info);
const go=n=>{const m=/\d{3}(\.\d+)?/.exec(n||'');if(!m)return;stop();svg.classList.remove('sorted');const v=+m[0].slice(0,3);show(Math.floor(v/100),Math.floor(v/10)%10,m[0])};
addEventListener('ddc',e=>go(String(e.detail||'')));
const q=new URLSearchParams(location.search).get('class');
if(/^[0-9]00$/.test(q))show(+q[0]);else home();
})();
