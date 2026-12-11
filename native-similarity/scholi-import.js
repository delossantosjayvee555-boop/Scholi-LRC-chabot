const $=i=>document.getElementById(i);
['Kindergarten',...Array.from({length:12},(_,i)=>'Grade '+(i+1))].forEach(g=>$('grade').add(new Option(g)));
const VERB=/^(identify|describe|explain|analy[sz]e|compare|create|use|solve|demonstrate|recognize|apply|evaluate|classify|illustrate|compose|read|write|discuss|infer|give|show|perform|design|produce|determine|distinguish|examine|interpret|construct|express|relate|summar|measure|observe|practi[cs]e|name|list|differentiate)/i;
function pick(text){const out=[];for(const raw of text.split('\n')){const l=raw.replace(/\s+/g,' ').trim();
 const term=/^(?:term|quarter)\s*([1-4]|IV|III|II|I)\b/i.exec(l);if(term){out.push('Term '+({I:1,II:2,III:3,IV:4}[term[1].toUpperCase()]||term[1]));continue}
 const body=l.replace(/^(\d{1,2}[.)]|[a-z][.)]|[•\-])\s*/,'');if(body.length>20&&(VERB.test(body)||body!==l))out.push(body);}return out.join('\n');}
$('pdf').onchange=async e=>{const f=e.target.files[0];if(!f)return;$('msg').textContent='Reading…';
 try{pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const doc=await pdfjsLib.getDocument({data:await f.arrayBuffer(),isEvalSupported:false}).promise;let text='';
  for(let n=1;n<=doc.numPages;n++){const c=await (await doc.getPage(n)).getTextContent();text+=c.items.map(i=>i.str+(i.hasEOL?'\n':' ')).join('')+'\n';}
  $('lines').value=pick(text);$('msg').textContent='Check every line against the guide. Tables often split sentences.';}
 catch{$('msg').textContent='Could not read this PDF. Paste the competencies instead.';}};
$('save').onclick=async()=>{const grade=$('grade').value,subject=$('subject').value.trim();if(!subject){$('msg').textContent='Type the subject.';return}
 let old;try{const r=await fetch('/curriculum.json',{cache:'no-store'});if(!r.ok)throw 0;old=await r.json();}catch{$('msg').textContent='Could not read the current curriculum, so nothing was saved. Try again.';return}
 let term='';const add=[];for(const l of $('lines').value.split('\n').map(s=>s.trim()).filter(Boolean)){if(/^Term [1-3]$/i.test(l)){term='Term '+l.slice(-1);continue}add.push({grade,subject,term,code:'',text:l});}
 const all=old.filter(c=>!(c.grade===grade&&c.subject===subject)).concat(add),a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([JSON.stringify(all)],{type:'application/json'}));a.download='curriculum.json';a.click();$('msg').textContent=add.length+' competencies saved. Upload the file to public/ before loading the next guide.';};
