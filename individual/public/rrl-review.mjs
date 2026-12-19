import {fields,compare} from './review-evidence.mjs';

const el=(tag,text,cls)=>{
 const node=document.createElement(tag);
 if(text)node.textContent=text;
 if(cls)node.className=cls;
 return node;
};
const cell=value=>'"'+String(value??'').replace(/^\s*[=+\-@]/,"'$&").replaceAll('"','""')+'"';
export function matrixCsv(rows){
 const data=[['ID','Study','Year','DOI','Link','Coverage','License',...fields,...fields.map(k=>k+' source and character range'),'Reference']];
 for(const row of rows)data.push([row.id,row.title,row.year,row.doi,row.url,row.kind,row.license,...fields.map(k=>row.fields[k]?.quote||'Not identified'),...fields.map(k=>{const q=row.fields[k];return q?(q.origin||row.kind)+' '+(q.start+1)+'–'+q.end:'';}),row.apa7]);
 return data.map(r=>r.map(cell).join(',')).join('\r\n');
}
function download(name,text,type){
 const a=el('a');
 a.href=URL.createObjectURL(new Blob([text],{type}));
 a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
export function mountReview(root,{sources,query,grade,failed=[],year_range}){
 const counts=el('p',null,'muted'),draft=el('section'),matrix=el('div'),actions=el('div',null,'actions');
 counts.setAttribute('role','status');
 root.append(el('h3','Evidence review'),counts);
 if(failed.length)root.append(el('p','Unavailable databases — '+failed.join(', '),'muted'));
 if(!sources.length){root.append(el('p','No matching studies. Try fewer search terms or a wider range of years.'));return;}
 root.append(el('p','Open each study to check its extracted sentences. Uncheck a study or a misclassified sentence to update the synthesis and exports. These choices last for this search only.','muted'),matrix,draft,actions);
 root.append(el('p',/College|Graduate/.test(grade)?'Compare sampling frames, estimates and uncertainty before combining results. Distinguish association from causation.':'Check who took part, what the researchers measured and whether each finding answers your question.','muted'));
 const selection=new Set(sources),rows=sources.map(r=>({...r,fields:{...r.fields}}));
 const chosen=()=>rows.filter((_,i)=>selection.has(sources[i]));
 function render(){
   const current=chosen(),result=compare(current,query);
   counts.textContent=current.length+' of '+sources.length+' studies included · '+result.count+' with findings · '+year_range.from+'–'+year_range.to;
   draft.replaceChildren(el('h3','Thematic synthesis'));
   for(const p of result.draft_paragraph.split('\n\n'))draft.append(el('p',p));
   if(result.missing.length)draft.append(el('p','No finding used from '+result.missing.join(', ')+'.','muted'));
   draft.append(el('h3','Research gap to investigate'),el('p',result.research_gap));
   if(current.length){
     const bibliography=el('details');
     bibliography.append(el('summary','Included references ('+current.length+')'));
     for(const r of current)bibliography.append(el('p','['+r.id+'] '+(r.apa7||r.title)));
     draft.append(bibliography);
     globalThis.ScholiExport?.attach(draft,{title:'Screened review — '+query,name:'rrl-screened',records:current});
   }
   for(const button of actions.children)button.disabled=!current.length;
 }
 sources.forEach((r,i)=>{
   const wrap=el('article',null,'item'),label=el('label',null,'check'),use=el('input');
   use.type='checkbox';use.checked=true;
   label.append(use,el('strong','['+r.id+'] '+r.title));
   const details=el('details');
   details.append(el('summary',r.kind+' · '+Object.keys(r.fields).length+' of 5 fields identified'));
   use.onchange=()=>{if(use.checked)selection.add(r);else selection.delete(r);render();};
   for(const field of fields){
     const q=r.fields[field],name=field[0].toUpperCase()+field.slice(1);
     if(!q){details.append(el('p',name+' — Not identified in available text','muted'));continue;}
     const check=el('input'),line=el('label',null,'check');
     check.type='checkbox';check.checked=true;
     check.onchange=()=>{if(check.checked)rows[i].fields[field]=q;else delete rows[i].fields[field];render();};
     line.append(check,el('span',name+' — “'+q.quote+'”'));
     details.append(line,el('small',(q.origin||r.kind)+' · characters '+(q.start+1)+'–'+q.end,'muted'));
   }
   if(r.metadata_warning)details.append(el('p',r.metadata_warning));
   if(r.license)details.append(el('p','Reuse license — '+r.license,'muted'));
   if(/^https:\/\//i.test(r.url)){
     const a=el('a','Check publication ↗');a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';details.append(a);
   }
   wrap.append(label,details);matrix.append(wrap);
 });
 for(const [title,action] of [
   ['Export evidence matrix',()=>download('rrl-evidence.csv','\uFEFF'+matrixCsv(chosen()),'text/csv;charset=utf-8')],
   ['Export review and references',()=>{
     const current=chosen(),summary=compare(current,query);
     download('rrl-review.txt',[query,summary.draft_paragraph,'Gap to investigate',summary.research_gap,...current.map(r=>'['+r.id+'] '+(r.apa7||r.title)+'\n'+r.kind+' · '+r.url+(r.license?' · '+r.license:''))].join('\n\n'),'text/plain;charset=utf-8');
   }]
 ]){
   const button=el('button',title,'secondary');button.type='button';button.onclick=action;actions.append(button);
 }
 render();
}
