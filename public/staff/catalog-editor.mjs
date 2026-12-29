const fields={title:'Title',author:'Author',call_number:'Call number',subject:'Subject',isbn:'ISBN',copies:'Copies',available:'Available'};
const keys=Object.keys(fields);
const columns=['action','school','id','version',...keys];
const unsafe=/^\s*[=+@\-']/;
const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';
export function catalogCSV(slug,books){
 const rows=books.map(b=>['keep',slug,b.id,'v:'+b.updated_at,...keys.map(k=>{
  const value=b[k]??'';
  return unsafe.test(value)?"'"+value:value;
 })].map(quote).join(','));
 return '\uFEFF'+[columns.join(','),...rows].join('\r\n')+'\r\n';
}
export function changes(rows,slug){
 const seen=new Set(),result=[];
 for(const [index,row] of rows.entries()){
  const fail=msg=>{throw Error('Row '+(index+2)+': '+msg);};
  const action=String(row.action||'').trim().toLowerCase()||'add';
  if(row.school&&row.school!==slug)fail('This file belongs to another school.');
  if(action==='keep')continue;
  if(!['add','update','remove'].includes(action))fail('Use keep, add, update or remove.');
  const id=Number(row.id),version=row.version?.slice(2);
  if(action==='add'){
   if(row.id||row.version)fail('Clear ID and version for a new book.');
  }else{
   if(row.school!==slug||!Number.isSafeInteger(id)||id<1||seen.has(id)||
      !row.version?.startsWith('v:')||!Number.isFinite(Date.parse(version)))fail('Use the original school, unique ID and version from the download.');
   seen.add(id);
   if(action==='update'&&keys.some(k=>!Object.hasOwn(row,k)))fail('Keep all the downloaded columns.');
  }
  const record={};
  if(action!=='remove'){
   for(const [i,k] of keys.entries()){
    let value=String(row[k]??'').trim();
    if(row.school&&value.startsWith("'")&&unsafe.test(value.slice(1)))value=value.slice(1);
    if(value.length>[300,240,100,240,30,6,6][i])fail(fields[k]+' is too long.');
    record[k]=value;
   }
   if(!record.title)fail('Enter a title.');
   const {copies,available}=record;
   if([copies,available].some(v=>v!==''&&(!/^\d+$/.test(v)||Number(v)>100000))||
     available!==''&&(copies===''||Number(available)>Number(copies)))fail('Check copies and availability.');
  }
  result.push({action,id,version,record});
 }
 return result;
}

export function catalogEditor(panel,slug,{el,btn,field,parseCSV,api,notice,current}){
 const call=(action,data)=>{
  if(!current())throw Error('School changed. Reopen the catalog.');
  return api(action,{...data,school:slug});
 };
 const status=el('p');status.setAttribute('role','status');
 const list=el('div',undefined,'recordList'),editor=el('div',undefined,'recordEdit'),pager=el('div',undefined,'recordPages');
 let busy=false,offsets=[0],shown=[];
 const run=fn=>async()=>{
  if(busy)return;
  busy=true;
  try{await fn();}finally{busy=false;}
 };
 const page=async after=>{
  const {records}=await call('catalogPage',{after});
  if(records.some((r,i)=>!Number.isSafeInteger(r.id)||r.id<=(i?records[i-1].id:after)))throw Error('Invalid catalog page. Download stopped.');
  return records;
 };
 async function refresh(){
  const records=await page(offsets.at(-1));
  if(!current())return;
  if(!records.length&&offsets.length>1){offsets.pop();return refresh();}
  shown=records;
  draw();
 }
 function draw(){
  list.replaceChildren();pager.replaceChildren();
  if(!shown.length)list.append(el('p','No imported records yet.'));
  for(const b of shown){
   const row=el('article',undefined,'tile');
   row.append(el('strong',b.title),el('p',[b.author,b.call_number,b.isbn].filter(Boolean).join(' · ')),
    btn('Edit',()=>edit(b),'ghost'),btn('Remove',run(async()=>{
     if(!confirm('Remove “'+b.title+'” (#'+b.id+') from '+slug+'?'))return;
     await call('catalogRemove',{id:b.id,version:b.updated_at});
     editor.replaceChildren();status.textContent='Record removed.';await refresh();
    }),'ghost'));
   list.append(row);
  }
  pager.append(el('p','Page '+offsets.length));
  if(offsets.length>1)pager.append(btn('Previous',run(async()=>{offsets.pop();await refresh();}),'ghost'));
  if(shown.length===100)pager.append(btn('Next',run(async()=>{offsets.push(shown.at(-1).id);await refresh();}),'ghost'));
 }
 function edit(b){
  editor.replaceChildren(el('h4',b?'Edit record #'+b.id:'New catalog record'));
  const inputs=keys.map(k=>[k,field(editor,fields[k],['copies','available'].includes(k)?'number':'text',b?.[k]??'')]);
  editor.append(btn('Save record',run(async()=>{
   const record=Object.fromEntries(inputs.map(([k,x])=>[k,x.value]));
   if(b)await call('catalogUpdate',{record,id:b.id,version:b.updated_at});
   else await call('catalogImport',{records:[record]});
   editor.replaceChildren();status.textContent='Record saved.';await refresh();
  })),btn('Cancel',()=>editor.replaceChildren(),'ghost'));
  inputs[0][1].focus();
 }
 async function allBooks(){
  const books=[];
  for(;;){
   const rows=await page(books.at(-1)?.id||0);
   books.push(...rows);
   if(rows.length<100)return books;
  }
 }
 panel.append(el('h3','Manage catalog'),el('p','Only imported records for '+slug+' are editable here. Linked external holdings stay at their source.'),
  btn('Add book',()=>edit()),btn('Browse records',run(async()=>{offsets=[0];await refresh();}),'ghost'),
  btn('Download catalog CSV',run(async()=>{
   const books=await allBooks();
   if(!current())return;
   const a=el('a');a.href=URL.createObjectURL(new Blob([catalogCSV(slug,books)],{type:'text/csv;charset=utf-8'}));
   a.download=slug+'-catalog.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
   status.textContent=books.length+' records exported.';
  }),'ghost'),editor);
 const offline=el('details');panel.append(offline);
 offline.append(el('summary','Offline catalog for public sharing'),
  el('p','Only use this for an entirely public collection. Anyone with a copy can keep it after access expires. Includes title, author, subject, call number and ISBN only.'),
  btn('Export public snapshot',run(async()=>{
   if(!confirm('Confirm that all imported catalog descriptions for '+slug+' are approved for public sharing. Copies cannot be revoked.'))return;
   const books=await allBooks();if(!current())return;
   const file=new Blob([JSON.stringify(publicSnapshot(slug,books))],{type:'application/json'});
   if(file.size>16000000)throw Error('Snapshot exceeds 16 MB.');
   const a=el('a');a.href=URL.createObjectURL(file);a.download=slug+'-public.json';a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),10000);
   status.textContent=books.length+' public descriptions exported.';
  }),'ghost'));
 const help=el('details');panel.append(help);
 help.append(el('summary','Import or update from CSV'),el('p','In a download, change keep to update or remove for selected rows. Leave school, ID and version unchanged. For new rows use add and leave ID and version blank. Omitted rows stay unchanged. Preserve ISBNs as text.'),
  el('p','A plain CSV with a title column adds records. Optional columns are author, call_number, subject, isbn, copies and available. Do not include borrower data.'));
 const file=field(help,'Catalog CSV','file');file.accept='.csv,text/csv';
 help.append(btn('Review changes',run(async()=>{
  const source=file.files[0];
  if(!source||source.size>10000000)throw Error('Choose a CSV file up to 10 MB.');
  const items=changes(parseCSV(await source.text()),slug);
  if(!items.length)throw Error('No changes. Mark rows add, update or remove.');
  const summary=['add','update','remove'].map(a=>a+' '+items.filter(x=>x.action===a).length).join(', ');
  if(!current()||!confirm(slug+' — '+summary+'. Changes save in file order. Apply now?'))return;
  let done=0;
  try{
   while(done<items.length){
    const {action,id,version,record}=items[done];
    if(action==='add'){
     const records=[];
     while(records.length<50&&items[done+records.length]?.action==='add')records.push(items[done+records.length].record);
     await call('catalogImport',{records});done+=records.length;
    }else{
     await call(action==='remove'?'catalogRemove':'catalogUpdate',{id,version,record});done++;
    }
    status.textContent=done+' of '+items.length+' changes saved.';
   }
  }catch(e){throw Error(done+' changes confirmed. Check a fresh download before retrying. '+e.message);}
  file.value='';editor.replaceChildren();offsets=[0];await refresh();notice('Catalog changes saved.');
 })));
 panel.append(status,list,pager);
}

export function publicSnapshot(school,rows){
 if(rows.length>50000)throw Error('Snapshot exceeds 50,000 titles.');
 const books=rows.map(row=>Object.fromEntries(['title','author','subject','call_number','isbn'].map(k=>{
  const value=String(row[k]??'').trim();
  if(value.length>500||(!value&&k==='title'))throw Error('Check catalog fields before exporting.');
  return [k,value];
 })));
 return {school,books,date:new Date().toISOString().slice(0,10),format:'scholi-public-v1'};
}
