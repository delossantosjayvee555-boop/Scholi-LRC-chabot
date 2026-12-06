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
  function start(items){
   let i=0,correct=0,missed=[];
   function draw(){
    area.replaceChildren();
    if(i===items.length){
     area.append(el('p','You got '+correct+' out of '+items.length+' correct.','scholi-score'));
     area.append(el('p',missed.length?'Review the questions you missed or try again.':'Great work! You understood these ideas.','small'));
     if(missed.length)area.append(button('Practice missed questions',()=>start(missed)));
     area.append(button('Try all again',()=>start(all)));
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
 }
 function research(records,bub){
  if(!Array.isArray(records)||!records.length)return;
  const box=el('section','','scholi-learning-card');box.append(el('strong','Research discovery — candidate reading list'),el('p','Source records are not verified findings. Confirm the full paper and access rights before citing.','small'));
  records.slice(0,6).forEach((r,i)=>{
   const article=el('article','','scholi-research-record');article.append(el('strong',(i+1)+'. '+r.title),el('p',[r.year||'Year unknown',r.journal,r.evidence,r.provider].filter(Boolean).join(' · '),'small'));
   const doi=safeLink(r.url,'Open DOI / publisher record');if(doi)article.append(doi);
   const oa=safeLink(r.oaUrl,'Open-access landing page (check access)');if(oa){const p=el('p');p.append(oa);article.append(p);}
   if(r.metadataWarning)article.append(el('p',r.metadataWarning,'small'));
   if(r.reference?.text){const details=el('details');details.append(el('summary','APA 7 reference candidate'));const p=el('p');if(Array.isArray(r.reference.runs))r.reference.runs.forEach(run=>p.append(el(run.i?'em':'span',run.t)));else p.textContent=r.reference.text;details.append(p);article.append(details);}
   box.append(article);
  });
  box.append(el('p','For a literature matrix: record the question, method, sample, key findings, limitations, and relevance only after reviewing the actual study.','small'));bub.append(box);
 }
 function attach(row,reply){const bub=row?.querySelector('.bub');if(!bub)return;practice(reply.practice,bub,reply.intent==='practice');research(reply.research,bub);}
 root.ScholiLearning={attach,validQuestion};
})(typeof self!=='undefined'?self:globalThis);
