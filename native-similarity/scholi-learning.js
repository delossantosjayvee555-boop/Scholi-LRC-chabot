/* Practice scores are transient local page state. No identity, network calls, or grades. */
(function(root){
 'use strict';
 function el(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
 const validQuestion=q=>q&&typeof q.question==='string'&&Array.isArray(q.options)&&q.options.length===3&&q.options.every(x=>typeof x==='string')&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3&&typeof q.explanation==='string';
 function safeLink(url,title){try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)return null;const a=el('a',title);a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a;}catch{return null;}}
 function button(label,fn){const b=el('button',label,'chip');b.type='button';b.addEventListener('click',fn);return b;}
 function practice(data,bub,immediate){
  if(!data||!Array.isArray(data.questions)||!data.questions.length||data.questions.length>10||!data.questions.every(validQuestion))return;
  const box=el('section','','scholi-learning-card');box.setAttribute('aria-label','Practice quiz on '+data.topic);
  box.append(el('strong','Practice: '+data.topic));
  const intro=el('p','Choose an answer and get an explanation. Your score stays on this page.','small');box.append(intro);
  const area=el('div');box.append(area);bub.append(box);
  const all=data.questions.slice(),source=safeLink(data.source,'Review the learning source');
  function start(items,isChallenge=false){
   let i=0,correct=0,missed=[];
   function draw(){
    area.replaceChildren();
    if(i===items.length){
     area.append(el('p','You got '+correct+' out of '+items.length+' correct.','scholi-score'));
     area.append(el('p',missed.length?'Review the questions you missed or try again.':'Great work! You understood these ideas.','small'));
     if(missed.length)area.append(button('Practice missed questions',()=>start(missed,isChallenge)));
     else if(!isChallenge&&Array.isArray(data.challenge)&&data.challenge.length&&data.challenge.every(validQuestion))area.append(button('Try a harder challenge',()=>start(data.challenge,true)));
     area.append(button('Try all again',()=>start(isChallenge?data.challenge:all,isChallenge)));
     if(source){const p=el('p');p.append(source);area.append(p);}
     return;
    }
    const q=items[i];area.append(el('p','Question '+(i+1)+' of '+items.length,'small'),el('p',q.question));
    const opts=el('div','','scholi-quiz-options');area.append(opts);
    const feedback=el('p','','scholi-quiz-feedback');feedback.setAttribute('aria-live','polite');area.append(feedback);
    const buttons=q.options.map((label,index)=>button(label,()=>{
     if(buttons.some(b=>b.disabled))return;
     buttons.forEach(b=>{b.disabled=true;});
     if(index===q.correct){correct++;feedback.textContent='Correct! '+q.explanation;}else{missed.push(q);feedback.textContent='Not quite. Correct answer: '+q.options[q.correct]+'. '+q.explanation;}
     const next=button(i+1===items.length?'See my score':'Next question',()=>{i++;draw();});area.append(next);next.focus();
    }));
    buttons.forEach(b=>opts.append(b));
   }
   draw();
  }
  if(immediate)start(all);else area.append(button('Start 3-question practice',()=>start(all)));
  if(!immediate&&data.level==='advanced'&&Array.isArray(data.challenge)&&data.challenge.length&&data.challenge.every(validQuestion))area.append(button('Start harder practice',()=>start(data.challenge,true)));
 }
 function download(text,name){
  const url=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/csv;charset=utf-8'}));
  const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function matrix(records,box){
  const d=el('details');d.append(el('summary','Build a literature matrix (private notes)'));
  d.append(el('p','Review the paper yourself. ScholiNexus does not fill in unverified methods, findings or evidence. Notes remain on this page until you export or leave.','small'));
  const rows=records.slice(0,6).map(r=>({record:r,fields:['','','','','']}));
  const headers=['Research question','Method / sample','Findings','Limitations','Relevance'];
  for(const [index,row] of rows.entries()){
   const a=el('article','','scholi-matrix-row');
   a.append(el('strong',row.record.title));
   headers.forEach((header,i)=>{const label=el('label',header);const t=el('textarea');t.rows=2;t.maxLength=1000;t.setAttribute('aria-label',header+' for record '+(index+1));t.oninput=()=>row.fields[i]=t.value;label.append(t);a.append(label);});d.append(a);
  }
  const status=el('p','','small');status.setAttribute('role','status');
  d.append(button('Download literature matrix CSV',async()=>{try{const {csvRows}=await import('/scholi-document-core.mjs');download(csvRows([['Title','Year','DOI / publisher record','Evidence status','Reference candidate or warning',...headers],...rows.map(({record:r,fields})=>[r.title,r.year,r.url,r.evidence,r.reference?.text||r.metadataWarning||'',...fields])]),'scholi-literature-matrix.csv');status.textContent='CSV prepared with your notes.';}catch{status.textContent='Could not prepare the CSV. Try again.';}}),status);
  box.append(d);
 }
 function research(records,bub){
  if(!Array.isArray(records)||!records.length)return;
  const box=el('section','','scholi-learning-card');box.append(el('strong','Research discovery — candidate reading list'),el('p','Source records are not verified findings. Confirm the full paper and access rights before citing.','small'));
  records.slice(0,6).forEach((r,i)=>{
   const article=el('article','','scholi-research-record');article.append(el('strong',(i+1)+'. '+r.title),el('p',[r.year||'Year unknown',r.journal,r.publisher,r.repositoryTag,r.isOpenAccess?'Open access':'Access not verified',r.evidence,r.provider].filter(Boolean).join(' · '),'small'));
   const doi=safeLink(r.url,'Open DOI / publisher record');if(doi)article.append(doi);
   const oa=safeLink(r.oaUrl,'Open-access landing page (check access)');if(oa){const p=el('p');p.append(oa);article.append(p);}
   if(r.abstractPreview){const preview=el('details');preview.append(el('summary','Retrieved abstract preview (not full text)'),el('p',r.abstractPreview,'small'));article.append(preview);}
   if(r.metadataWarning)article.append(el('p',r.metadataWarning,'small'));
   if(r.reference?.text){const details=el('details');details.append(el('summary','APA 7 reference candidate'));const p=el('p');if(Array.isArray(r.reference.runs))r.reference.runs.forEach(run=>p.append(el(run.i?'em':'span',run.t)));else p.textContent=r.reference.text;details.append(p);article.append(details);}
   box.append(article);
  });
  box.append(el('p','For a literature matrix: record the question, method, sample, key findings, limitations, and relevance only after reviewing the actual study.','small'));matrix(records,box);bub.append(box);
 }
 function stopReading(){if(root.ScholiVoice)root.ScholiVoice.stop();else if(root.speechSynthesis)root.speechSynthesis.cancel();}
 function chooseVoice(voices,lang){
  const matching=voices.filter(v=>v.localService===true&&(v.lang.toLowerCase().startsWith(lang)||(lang==='fil'&&v.lang.toLowerCase().startsWith('tl'))));
  const female=/\b(female|zira|samantha|victoria|karen|moira|tessa|fiona|susan|hazel|heera|jenny|aria|emma|ava|michelle|sonia|linda|catherine|joanna|kelsey|natalia|rosa|isabella|ligaya)\b/i;
  return matching.find(v=>female.test(v.name))||matching[0]||null;
 }
 function reader(reply,bub,language){
  if(!reply.reply||!reply.answerStatus)return;
  // Shared engine: natural / neutral / child-like voices, sentence-by-sentence reading, works on phones, tablets and desktops.
  if(root.ScholiVoice){const lvl=root.document&&root.document.getElementById('study-level');bub.append(root.ScholiVoice.control({getText:()=>reply.reply,language,level:lvl?lvl.value:''}));return;}
  if(!root.speechSynthesis||!root.SpeechSynthesisUtterance)return;
  const wrap=el('div','','scholi-study-settings scholi-reader'),status=el('span','','small');status.setAttribute('role','status');
  const read=button('🔊 Read aloud',()=>{
   const lang=language==='filipino'||language==='taglish'?'fil':'en';
   const voices=root.speechSynthesis.getVoices().filter(v=>v.localService===true);
   const voice=chooseVoice(voices,lang);
   if(!voice){status.textContent='No matching offline voice is installed on this device.';return;}
   stopReading();const text=reply.reply.replace(/^#{1,6}\s+/gm,'').replace(/^>\s*/gm,'').replace(/[*`]/g,'').slice(0,6000);
   const u=new SpeechSynthesisUtterance(text);u.voice=voice;u.lang=voice.lang;u.rate=.96;u.pitch=1.08;u.onend=()=>status.textContent='Reading finished.';u.onerror=()=>status.textContent='Reading stopped or unavailable.';status.textContent='Reading with '+voice.name+' (device voice)…';root.speechSynthesis.speak(u);
  });
  wrap.append(read,button('■ Stop',()=>{stopReading();status.textContent='Reading stopped.';}),status);bub.append(wrap);
 }
 function attach(row,reply,language='english'){const bub=row?.querySelector('.bub');if(!bub)return;practice(reply.practice,bub,reply.intent==='practice');research(reply.research,bub);reader(reply,bub,reply.learning?.language||language);}
 root.ScholiLearning={attach,validQuestion,stopReading,chooseVoice};
})(typeof self!=='undefined'?self:globalThis);
