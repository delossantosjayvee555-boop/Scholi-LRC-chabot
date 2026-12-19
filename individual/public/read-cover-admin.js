'use strict';
const $=id=>document.getElementById(id);
let loaded=false;
async function call(action,covers){const r=await fetch('/api/read/cover-admin',{method:'POST',headers:{'content-type':'application/json','x-admin-pin':$('pin').value},body:JSON.stringify({action,covers})});const j=await r.json();if(!r.ok||!j.ok)throw Error(j.error||'Request failed');return j;}
function status(s){$('status').textContent=s;}
$('load').onclick=async()=>{loaded=false;$('save').disabled=$('add').disabled=$('records').disabled=true;try{const j=await call('get');$('records').value=JSON.stringify(j.covers,null,2);loaded=true;$('save').disabled=$('add').disabled=$('records').disabled=false;status('Registry loaded.');}catch(e){status(e.message);}};
$('add').onclick=()=>{try{const a=JSON.parse($('records').value);a.push({workId:'',coverUrl:'',authorizer:'',permissionReference:'',attribution:'',scope:'commercial-cover-display',grantedOn:new Date().toISOString().slice(0,10),expiresOn:''});$('records').value=JSON.stringify(a,null,2);}catch(e){status(e.message);}};
$('save').onclick=async()=>{if(!loaded)return;try{const a=JSON.parse($('records').value);if(!confirm('Replace the managed cover registry with these records?'))return;$('save').disabled=true;const j=await call('save',a);$('records').value=JSON.stringify(j.covers,null,2);status('Saved successfully.');}catch(e){status(e.message);}finally{$('save').disabled=false;}};
