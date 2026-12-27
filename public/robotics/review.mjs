import {preview} from './gallery.mjs';
export function review(projects) {
  const root=document.querySelector('#review');
  root.replaceChildren();
  if(!projects) return;
  const summary=document.createElement('p');
  summary.textContent=projects.length+' submissions · '+projects.filter(p=>p.visible).length+' in the class exhibition';
  root.append(summary);
  for (const {project,id} of projects) {
    const group=document.createElement('fieldset'), title=document.createElement('legend');
    title.textContent=String(project.name).slice(0,40)+' · '+id.slice(0,8);
    group.append(title,preview(project));
    const criteria=['Design fits the task','Program runs correctly','Student explains a revision'];
    const scores=criteria.map(c=>{
      const label=document.createElement('label'), select=document.createElement('select');
      for(const level of ['Not assessed','Needs support','Developing','Independent']) select.add(new Option(level));
      label.append(c,select);group.append(label); return select;
    });
    const save=document.createElement('button');
    save.textContent='Download assessment';
    save.onclick=()=>{
      const lines=[title.textContent,...criteria.map((c,i)=>c+' — '+scores[i].value)];
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain'}));
      a.download='assessment-'+id+'.txt'; a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    };
    group.append(save);root.append(group);
  }
}
