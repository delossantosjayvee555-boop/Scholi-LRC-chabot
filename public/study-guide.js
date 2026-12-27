'use strict';
// Only categories and page offsets travel with a document in an opt-in save.
const guideIndex = new WeakMap();
let guideGroup = '';
function guideTerms(text) {
  const counts = new Map();
  for (const w of text.toLowerCase().match(/[\p{L}]{4,}/gu) || []) {
    if (STOP.has(w) || /^(page|chapter|which|these|their|where|when|only|also|than|from|been|some|would|could|should|more|that|will|into|about|because|through|between|there|such|isang|para|mula|hindi|mga|tungkol)$/.test(w)) continue;
    counts.set(w, (counts.get(w)||0)+1);
  }
  return [...counts].sort((a,b)=>b[1]-a[1]).slice(0,12).map(([w])=>w);
}
function guideTopics(d) {
  if (!guideIndex.has(d)) guideIndex.set(d,guideTerms(d.parts.map(p=>p.text.slice(0,5000)).join(' ')));
  return guideIndex.get(d);
}
function guideAction(label, click, cls='') {
  const b=el('button',label,cls);
  b.type='button';
  b.onclick=click;
  return b;
}
function refreshGuide() {
  const old=$('#readerGuide');
  if(old){old.close();old.remove()}
  const box=$('#groups');
  box.replaceChildren();
  const groups=new Set(docs.map(d=>d.group||'Unfiled'));
  if(!groups.has(guideGroup)) guideGroup='';
  if(!docs.length)return;
  const filter=el('select');
  filter.setAttribute('aria-label','Filter source list by category');
  filter.add(new Option('All sources · '+docs.length,''));
  for(const group of groups) filter.add(new Option(group,group));
  filter.value=guideGroup;
  filter.onchange=()=>{guideGroup=filter.value;list();$('#groups select').focus()};
  box.append(filter,el('small','Filters this list only. Questions use all sources.'));
}
function guideButton(d) {
  const b=guideAction('',()=>openGuide(d),'guideOpen');
  b.textContent='Explore · '+(d.group||'Unfiled')+' · ★ '+(d.clips?.length||0);
  b.setAttribute('aria-label','Explore '+d.name+' · '+(d.clips?.length||0)+' highlights');
  return b;
}
function openGuide(d, initial='', first=0) {
  const dialog=el('dialog');
  dialog.id='readerGuide';
  dialog.setAttribute('aria-labelledby','guideTitle');
  const top=el('div',null,'guideTop'), title=el('strong',d.name);
  title.id='guideTitle';
  top.append(title,guideAction('Close',()=>dialog.close()));
  const body=el('div',null,'guideBody'), rail=el('div'), view=el('div');
  const group=el('input'), search=el('input'), pages=el('div',null,'guidePages');
  group.maxLength=40;
  group.placeholder='e.g. Biology';
  group.value=d.group||'';
  group.setAttribute('aria-label','Source category');
  const row=el('div',null,'guideRow');
  row.append(group,guideAction('Apply',()=>{
    d.group=group.value.trim();
    guideGroup='';
    group.value=d.group;
    notice.textContent='Category · '+(d.group||'Unfiled');
  }));
  const notice=el('small','Category · '+(d.group||'Unfiled'));
  notice.role='status';
  search.type='search';
  search.placeholder='Find text in this source';
  search.setAttribute('aria-label',search.placeholder);
  search.value=initial;
  const topics=el('div',null,'guideTags');
  for(const term of guideTopics(d).slice(0,6)) topics.append(guideAction(term,()=>{
    search.value=search.value===term?'':term;
    render();
  }));
  rail.append(notice,row,el('h3','Topics'),topics,search,pages);
  const picks=el('details',null,'guidePicks');
  picks.append(el('summary','Suggested passages'));
  const keywords=guideTopics(d).slice(0,6);
  const candidates=d.parts.map((p,i)=>{
    const lines=p.text.slice(0,5000).split(/(?<=[.!?])\s+/).filter(s=>s.length>=30&&s.length<=260);
    return lines.map(line=>({line,i,score:keywords.filter(k=>line.toLowerCase().includes(k)).length}))
      .sort((a,b)=>b.score-a.score)[0];
  }).filter(x=>x?.score).sort((a,b)=>b.score-a.score).slice(0,3);
  for(const {line,i} of candidates){
    picks.append(guideAction(d.parts[i].at+' · '+line,()=>{
      saved=false;
      search.value=line;
      picks.open=false;
      render(i);
      view.querySelector('h3').focus();
    }));
  }
  if(candidates.length)rail.insertBefore(picks,search);
  const clips=d.clips ||= [];
  let saved=false;
  const switcher=guideAction('',()=>{saved=!saved;render()});
  rail.prepend(switcher);
  function render(preferred, offset) {
    pages.replaceChildren();
    view.replaceChildren();
    switcher.textContent=saved?'← All pages':'★ Highlights ('+clips.length+')';
    search.hidden=topics.hidden=picks.hidden=saved;
    rail.querySelector('h3').hidden=saved;
    const q=saved?'':search.value.trim().toLowerCase();
    const items=saved?clips:d.parts.map((p,i)=>({i})).filter(({i})=>!q||d.parts[i].text.toLowerCase().includes(q));
    if(!items.length){
      view.append(el('p',saved?'Select text on a page and choose Highlight selection to keep it here.':'No matching pages. Try a shorter phrase.'));
      return;
    }
    const current=items.find(c=>c.i===preferred && (offset==null||c.start===offset))||items[0];
    const {i}=current, p=d.parts[i];
    for(const item of items){
      const part=d.parts[item.i];
      const start=saved?item.start:Math.max(0,part.text.toLowerCase().indexOf(q)-24);
      const b=guideAction('',()=>{render(item.i,item.start);view.querySelector('h3').focus()});
      b.append(el('strong',part.at),el('span',part.text.slice(start,Math.min(start+85,item.end??Infinity))));
      b.setAttribute('aria-pressed',String(item===current));
      pages.append(b);
    }
    const heading=el('h3',p.at+' · Extracted text');
    heading.tabIndex=-1;
    const text=el('div',null,'guideText'), message=el('small','Select a passage to highlight it.');
    message.role='status';
    const marks=clips.filter(c=>c.i===i);
    const cuts=new Set([0,p.text.length]);
    for(const c of marks){cuts.add(c.start);cuts.add(c.end)}
    const hits=[];
    if(q){
      const lower=p.text.toLowerCase();
      for(let j=lower.indexOf(q);j>=0 && hits.length<300;j=lower.indexOf(q,j+q.length)){
        hits.push([j,j+q.length]);cuts.add(j);cuts.add(j+q.length);
      }
    }
    let pos=0;
    for(const end of [...cuts].sort((a,b)=>a-b)){
      if(end<=pos)continue;
      const marked=marks.some(c=>c.start<=pos&&c.end>=end);
      const hit=hits.some(([a,b])=>a<=pos&&b>=end);
      const span=el(marked||hit?'mark':'span',p.text.slice(pos,end),hit?'match':'');
      if(current.start===pos)span.classList.add('chosen');
      text.append(span);
      pos=end;
    }
    const action=guideAction(saved?'Remove highlight':'Highlight selection',()=>{
      if(saved){clips.splice(clips.indexOf(current),1);render();return}
      const sel=window.getSelection();
      if(!sel.rangeCount||sel.isCollapsed||!text.contains(sel.anchorNode)||!text.contains(sel.focusNode)){
        message.textContent='Select text in the page below first.';return;
      }
      const r=sel.getRangeAt(0), prefix=r.cloneRange();
      prefix.selectNodeContents(text);
      prefix.setEnd(r.startContainer,r.startOffset);
      const start=prefix.toString().length,end=start+r.toString().length;
      if(!r.toString().trim()||clips.some(c=>c.i===i&&c.start===start&&c.end===end)){
        message.textContent='Choose a new passage.';return;
      }
      clips.push({i,start,end});render(i);
      view.querySelector('small').textContent='Highlight saved in this session.';
    });
    action.onmousedown=e=>e.preventDefault();
    const toggle=guideAction('Hide text',()=>{
      text.hidden=!text.hidden;
      action.hidden=message.hidden=text.hidden;
      toggle.textContent=text.hidden?'Show text':'Hide text';
      toggle.setAttribute('aria-expanded',String(!text.hidden));
    },'toggleText');
    toggle.setAttribute('aria-expanded','true');
    view.append(heading,toggle,action,message,text);
    const target=text.querySelector('.chosen,.match');
    if(target)text.scrollTop=target.offsetTop-40;
    const related=el('div',null,'guideLinks'), keys=guideTerms(p.text);
    for(const other of docs){
      if(other===d)continue;
      const common=keys.filter(w=>guideTopics(other).includes(w)).slice(0,3);
      if(!common.length)continue;
      related.append(guideAction(other.name+' · '+common.join(', '),()=>{
        dialog.close();dialog.remove();list();openGuide(other,common[0]);
      }));
    }
    if(related.childElementCount)view.append(el('h3','Shared terms in other sources'),related);
  }
  search.oninput=()=>render();
  body.append(rail,view);
  dialog.append(top,body);
  dialog.onclose=()=>{
    if(!dialog.isConnected)return;
    // The close event may arrive after a keyboard user has already focused the question.
    const restore=document.activeElement===document.body||$('#sources').contains(document.activeElement);
    dialog.remove();list();
    if(restore)$('#sources li:not([hidden]) .guideOpen')?.focus();
  };
  document.body.append(dialog);
  dialog.showModal();
  render(first);
}
