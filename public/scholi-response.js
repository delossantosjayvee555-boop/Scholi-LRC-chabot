/* Local presentation and sharing. No chat data is sent to Teams by ScholiNexus. */
(function(root){
 'use strict';
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
 const button=(text,fn)=>{const n=el('button',text,'scholi-action');n.type='button';n.onclick=fn;return n;};
 function copyText(j){
  const refs=(j.references||[]).map(r=>[r.text||(r.runs||[]).map(x=>x.t).join(''),r.url&&!String(r.text||'').includes(r.url)?r.url:'',r.openAccessUrl&&r.openAccessUrl!==r.url?r.openAccessUrl:''].filter(Boolean).join('\n'));
  const v=j.presentation;
  const classroom=j.classroomDiagram?.kind==='classroom-diagram'?[j.classroomDiagram.alt||j.classroomDiagram.title,j.classroomDiagram.notice,j.classroomDiagram.source_url].filter(Boolean).join("\n"):"";
  const diagram=v?.kind==='diagram'?[v.title,...(v.nodes||[]).map(r=>r.label+': '+r.detail),v.notice].filter(Boolean).join('\n'):'';
  const chart=v?.kind==='chart'&&Array.isArray(v.rows)?['\n'+v.title,...v.rows.map(r=>r.label+': '+r.value+(v.unit?' '+v.unit:'')+(r.citation?' '+r.citation:'')),v.notice].join('\n'):'';
  const additional=(j.consulted||[]).filter(r=>r.title&&r.url&&!refs.some(t=>t.includes(r.url))).map(r=>r.title+' — '+r.url);
  const saved=(j.savedMetadata||[]).map(r=>[r.title,r.apa7||r.url,r.provider].filter(Boolean).join(' — '));
  const research=(j.research||[]).map(r=>[r.title,r.reference?.text||r.url,r.evidence].filter(Boolean).join(' — '));
  const institutional=(j.sources||[]).filter(x=>typeof x==='string');
  return [j.reply,chart,diagram,classroom,institutional.length?'Institutional sources\n'+institutional.join('\n'):'',saved.length?'Saved scholarly metadata (discovery only)\n'+saved.join('\n'):'',additional.length?'Further reading (consulted, not necessarily cited)\n'+additional.join('\n'):'',research.length?'Research discovery (candidate records)\n'+research.join('\n'):'',refs.length?'References (APA 7)\n'+refs.join('\n\n'):''].filter(Boolean).join('\n\n');
 }
 async function copy(text){
  if(navigator.clipboard?.writeText){try{await navigator.clipboard.writeText(text);return;}catch{}}
  const t=el('textarea');t.value=text;t.style.cssText='position:fixed;left:-9999px;top:0';document.body.append(t);t.select();let ok=false;try{ok=document.execCommand('copy');}finally{t.remove();}if(!ok)throw Error('Copy unavailable');
 }
 function svg(tag,attrs,text){const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text)n.textContent=text;return n;}
 // A single visual rail per answer keeps related learning aids beside the prose.
 // On a narrow viewport the exact same content stacks beneath it.
 function placeVisual(bub,visual){
  const answer=bub.querySelector('.gk');
  if(!answer){const ref=bub.querySelector('.scholi-ref-list');if(ref)ref.before(visual);else bub.append(visual);return;}
  let rail=bub.querySelector('.scholi-visual-rail');
  if(!rail){const layout=el('div','','scholi-answer-layout');rail=el('aside','','scholi-visual-rail');rail.setAttribute('aria-label','Visual learning aids');rail.append(el('h3','Visual learning','scholi-rail-title'));answer.before(layout);layout.append(answer,rail);bub.classList.add('scholi-has-visuals');}
  rail.append(visual);
 }
 function visual(v,bub){
  if(!v)return;
  const section=el('section','','scholi-learning-card scholi-presentation');section.append(el('h3',v.title));
  if(v.kind==='chart'&&Array.isArray(v.rows)&&v.rows.length>=2&&v.rows.length<=16&&v.rows.every(r=>Number.isFinite(r.value))){
   const labels=v.rows.map(r=>r.label),values=v.rows.map(r=>r.value),min=Math.min(0,...values),max=Math.max(0,...values),range=max-min||1;
   if(v.chartType==='line'){
    const w=640,h=240,px=55,py=25,x=i=>px+i*(w-2*px)/(values.length-1),y=n=>h-py-(n-min)/range*(h-2*py);
    const g=svg('svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':v.title,class:'scholi-line-chart'});
    g.append(svg('line',{x1:px,x2:w-px,y1:y(0),y2:y(0),stroke:'#8294a9'}),svg('polyline',{points:values.map((n,i)=>x(i)+','+y(n)).join(' '),fill:'none',stroke:'#166b85','stroke-width':3}));
    values.forEach((n,i)=>{g.append(svg('circle',{cx:x(i),cy:y(n),r:5,fill:'#166b85'}),svg('text',{x:x(i),y:y(n)>h-45?y(n)-10:y(n)+17,'text-anchor':'middle','font-size':13,fill:'currentColor'},String(n)));});section.append(g);
    section.append(el('p','Data points follow the order in the table below.','small'));
   }else{
    const bars=el('div','','scholi-bars');
    v.rows.forEach(r=>{const item=el('div','','scholi-bar-row');const track=el('div','','scholi-bar-track');const bar=el('span','','scholi-bar');bar.style.left=((Math.min(r.value,0)-min)/range*100)+'%';bar.style.width=(Math.abs(r.value)/range*100)+'%';track.append(bar);item.append(el('span',r.label),track,el('strong',String(r.value)+(v.unit?' '+v.unit:'')));bars.append(item);});section.append(bars);
   }
   const table=el('table','','scholi-data-table'),head=el('thead'),tr=el('tr');['Category','Value'+(v.unit?' ('+v.unit+')':''),'Source'].forEach(t=>{const th=el('th',t);th.scope='col';tr.append(th);});head.append(tr);table.append(head);const body=el('tbody');v.rows.forEach(r=>{const row=el('tr');[r.label,String(r.value),r.citation||'User supplied'].forEach(t=>row.append(el('td',t)));body.append(row);});table.append(body);section.append(table);
  }else if(v.kind==='diagram'&&Array.isArray(v.nodes)&&v.nodes.length>=2){
   const map=el('div','','scholi-concept-map'+(v.layout==='flow'?' scholi-flow-map':''));map.append(el('div',v.topic||'Main idea','scholi-concept-root'));const nodes=el('div','','scholi-concept-nodes');
   v.nodes.slice(0,6).forEach((n,i)=>{if(v.layout==='flow'&&i>0){const arrow=el('span','↓','scholi-flow-arrow');arrow.setAttribute('aria-hidden','true');nodes.append(arrow);}const card=el('article','','scholi-concept-node');card.append(el('strong',n.label),el('p',n.detail));nodes.append(card);});map.append(nodes);section.append(map);
  }else return;
  if(v.notice)section.append(el('p',v.notice,'small'));placeVisual(bub,section);
 }
 function attach(row,j,ask){
  const bub=row?.querySelector('.bub');if(!bub||!j.reply)return;

  const tools=el('div','','scholi-response-actions'),status=el('span','','small');status.setAttribute('role','status');
  // Copy full plain-text answer, APA references and separately identified further reading.
  const copyBtn=button('Copy answer',async()=>{try{await copy(copyText(j));status.textContent='Copied answer and references.';}catch{status.textContent='Copy blocked. Select the answer and copy manually.';}});
  const teams=button('Copy & open Teams',async()=>{
   // Open synchronously to avoid popup blockers. No message or recipient is embedded in the URL.
   const pending=copy(copyText(j));
   root.open('https://teams.microsoft.com/','_blank','noopener,noreferrer');
   try{await pending;status.textContent='Copied! Paste into your chosen Teams chat or channel.';}catch{status.textContent='Copy blocked. Copy the answer manually before pasting into Teams.';}
  });
  tools.append(copyBtn,teams,status);
  // Use the existing local exporters, never the old second citation/retrieval request.
  const X=root.ScholiExport;
  if(X){
   const exported=()=>{const box=el('div');for(const part of copyText(j).split(/\n\n+/)){const p=el('p');part.split('\n').forEach((line,i)=>{if(i)p.append(el('br'));p.append(document.createTextNode(line));});box.append(p);}return box;};
   const title='ScholiNexus answer';
   const menu=el('details','','scholi-response-export');menu.append(el('summary','Export'));
   menu.append(button('Word (.docx)',()=>X.download('scholi-answer.docx',X.toDocxBytes(exported(),title),'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
    button('Print / PDF',()=>X.printPdf(exported(),title)),
    button('TXT',()=>X.download('scholi-answer.txt',copyText(j),'text/plain;charset=utf-8')),
    button('Markdown',()=>X.download('scholi-answer.md',copyText(j),'text/markdown;charset=utf-8')),button('HTML',()=>X.download('scholi-answer.html',X.toHtmlDoc(exported(),title),'text/html;charset=utf-8')));
   const records=(j.references||[]).map(r=>r.record).filter(r=>r?.title);
   if(records.length)menu.append(button('BibTeX',()=>X.download('scholi-references.bib',X.toBibtex(records),'application/x-bibtex')),button('RIS',()=>X.download('scholi-references.ris',X.toRis(records),'application/x-research-info-systems')),button('CSV',()=>X.download('scholi-references.csv',X.toCsv(records),'text/csv;charset=utf-8')));
   tools.append(menu);
  }
  if(j.confidence&&typeof j.confidence.label==='string'&&typeof j.confidence.why==='string'){
   const fil=j.learning?.language==='filipino',level=String(j.confidence.level||'general').replace(/[^a-z]/g,''),box=el('section','','scholi-confidence scholi-conf-'+level);
   box.setAttribute('aria-label',fil?'Gaano katiyak ito?':'How sure is this?');
   box.append(el('span',fil?'Gaano katiyak ito?':'How sure is this?','scholi-conf-title'),el('strong',j.confidence.label,'scholi-conf-label'),el('span',j.confidence.why,'scholi-conf-why'));
   bub.append(box);
  }
  bub.append(tools);
  try{visual(j.presentation,bub);if(j.visualNote)bub.append(el("p",j.visualNote,"scholi-visual-note small"));}catch{/* Sharing remains available if an optional visual fails. */}
  if(Array.isArray(j.suggestions)&&j.suggestions.length&&typeof ask==='function'){
   const section=el('section','','scholi-learning-card scholi-next-questions');section.append(el('h3',j.learning?.language==='filipino'?'Mga susunod na tanong':'Explore further'),el('p',j.learning?.language==='filipino'?'Pumili ng susunod na tanong.':'Continue the conversation with a deeper question.','small'));section.querySelector('h3').setAttribute('aria-level','2');
   j.suggestions.slice(0,3).forEach(q=>{if(typeof q==='string'&&q.length<260)section.append(button(q,()=>ask(q)));});bub.append(section);
  }
 }
 if(root.document&&root.document.head&&!root.document.head.querySelector('style[data-scholi-confidence]')){const st=root.document.createElement('style');st.setAttribute('data-scholi-confidence','');st.textContent='.scholi-confidence{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;margin:10px 0 4px;padding:9px 12px;border-radius:12px;border:1px solid #d3dcf1;background:#f4f7fd;font-size:.88em;line-height:1.45}.scholi-conf-title{font-weight:800;font-size:.78em;letter-spacing:.07em;text-transform:uppercase;color:#244266}.scholi-conf-label{border-radius:999px;padding:1px 11px;background:#e7effd;color:#194a98}.scholi-conf-strong .scholi-conf-label{background:#dcf5e7;color:#0b5d33}.scholi-conf-moderate .scholi-conf-label{background:#fff1d0;color:#7a4b00}.scholi-conf-limited .scholi-conf-label{background:#fde4e1;color:#8c2b20}.scholi-conf-why{flex:1 1 220px;color:#3d4c70}';root.document.head.appendChild(st);}
root.ScholiResponse={attach,copyText,placeVisual};
})(typeof self!=='undefined'?self:globalThis);
