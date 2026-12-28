import {toDocxBytes} from './study-docx.mjs';

export function flashcards(text){
 const cards=[];
 for(const line of text.split(/\r?\n/)){
  const i=line.indexOf('::');
  if(i<1)continue;
  const front=line.slice(0,i).trim(),back=line.slice(i+2).trim();
  if(front&&back)cards.push({front,back});
 }
 return cards;
}

export function studyStudio(p,tools,{el,btn,field,select,add}){
 const has=key=>tools.includes(key);
 p.replaceChildren(el('h2','Study Studio'),el('p','Your notes stay in this tab. Save a copy before leaving this screen.','muted'));
 const title=field(p,'Study topic','text','My study notes');
 title.maxLength=140;
 const notes=field(p,'Notes','textarea');
 notes.maxLength=60000;
 notes.rows=10;
 notes.autocomplete='off';
 title.autocomplete='off';
 const stats=el('p',undefined,'muted'),actions=el('div',undefined,'row'),result=el('div');
 p.append(stats,actions,result);
 const message=text=>result.replaceChildren(el('p',text));
 const update=()=>{
  result.replaceChildren();
  const words=notes.value.match(/\S+/g)?.length||0;
  stats.textContent=words+' words · '+Math.ceil(words/200)+' min read'+(has('assessments')?' · '+flashcards(notes.value).length+' cards':'');
 };
 notes.oninput=update;
 update();
 if(has('private_workspace')){
  const file=field(p,'Open a local text or Markdown file','file');
  file.accept='.txt,.md';
  file.onchange=async()=>{
   const f=file.files[0];
   if(!f)return;
   file.value='';
   if(!/\.(txt|md)$/i.test(f.name)||f.size>60000)return message('Choose a text or Markdown file up to 60 KB.');
   const prior=notes.value;
   if(prior&&!confirm('Replace your current notes with this local file?'))return;
   try{
    const text=await f.text();
    if(!p.isConnected||notes.value!==prior)return;
    if(text.includes('\0'))return message('Choose a UTF-8 text file.');
    notes.value=text;
    update();
   }catch{message('Could not open the file.');}
  };
 }
 const templates=[];
 if(has('framework'))templates.push(['Research framework',['Research question','Key concepts','Expected relationships','Variables and measures','Evidence to collect','Limitations']]);
 if(has('research_gap'))templates.push(['Research gap worksheet',['Topic and population','Studies reviewed','What the evidence supports','Conflicting findings','Missing evidence','Proposed question','Why the gap matters']]);
 if(templates.length){
  const template=select(p,'Research outline',templates.map(([name],i)=>[String(i),name]));
  p.append(btn('Append outline',()=>{
   const outline=templates[Number(template.value)][1].map(t=>t+'\n').join('\n');
   if(notes.value.length+outline.length+2>notes.maxLength)return message('There is no room left for this outline.');
   notes.value+=(notes.value?'\n\n':'')+outline;
   update();notes.focus();
  },'ghost'));
 }
 function save(name,data,type){
  const url=URL.createObjectURL(new Blob([data],{type}));
  const a=el('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 const topic=()=>title.value.trim()||'Study notes';
 actions.append(btn('Save text',()=>save('study-notes.txt',notes.value,'text/plain;charset=utf-8'),'ghost'));
 if(has('documents_export')){
  actions.append(btn('Download DOCX',()=>save('study-notes.docx',toDocxBytes(notes.value,topic()),
   'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),'ghost'));
  actions.append(btn('Print or save PDF',()=>{
   const w=window.open('','_blank');
   if(!w)return message('Allow a print window to save a PDF.');
   w.opener=null;w.document.title=topic();
   w.document.body.append(el('h1',topic()));
   for(const line of notes.value.split('\n'))w.document.body.append(el('p',line));
   w.print();
  },'ghost'));
 }
 if(has('read_studio'))actions.append(btn('Reading view',()=>{
  if(!notes.value.trim())return message('Add some notes to read.');
  const article=add(el('article',undefined,'tile'),el('h3',topic()));
  for(const line of notes.value.split('\n'))article.append(el('p',line));
  result.replaceChildren(article);
  article.scrollIntoView({block:'start'});
 },'ghost'));
 if(has('assessments')){
  notes.placeholder='Add one flashcard per line, for example\nCapital of Japan :: Tokyo';
  p.insertBefore(el('p','To practice, write one question and answer per line separated by ::','muted'),notes.parentElement);
  actions.append(btn('Practice flashcards',()=>{
   const cards=flashcards(notes.value);
   if(!cards.length)return message('Add a card in the form Question :: Answer.');
   let i=0,score=0;
   const retry=[];
   function next(){
    if(i===cards.length){
     message('Recalled '+score+' of '+cards.length+' cards.');
     if(retry.length)result.append(btn('Review missed cards',()=>{
      cards.splice(0,cards.length,...retry);retry.length=0;i=0;score=0;next();
     }));
     return;
    }
    const {front,back}=cards[i];
    const panel=add(el('article',undefined,'tile'),el('small','Card '+(i+1)+' of '+cards.length),el('h3',front));
    const reveal=btn('Show answer',()=>{
     reveal.remove();
     panel.append(el('p',back),btn('Remembered',()=>{score++;i++;next();}),
      btn('Review again',()=>{retry.push(cards[i++]);next();},'ghost'));
    });
    panel.append(reveal);result.replaceChildren(panel);
   }
   next();
  }));
 }
}
