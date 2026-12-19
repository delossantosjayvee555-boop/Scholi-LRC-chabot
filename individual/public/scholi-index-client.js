/* Shared worker with bounded requests, stale-result protection in the views, and synchronous fallback. */
(function(root){
 'use strict';
 function createClient({read,workerFactory,timeout=2500}){
  let worker=null,records=null,uploaded=null,dirty=true,id=0,failed=false;const pending=new Map();
  function cancel(){for(const [,p] of pending){clearTimeout(p.timer);p.reject(Error('Worker unavailable'));}pending.clear();}
  function close(){worker?.terminate();worker=null;uploaded=null;cancel();}
  function disable(){failed=true;close();}
  function invalidate(){dirty=true;cancel();}
  function refresh(){if(dirty){records=read();dirty=false;}return records;}
  function fallback(mode,q){const rows=refresh();return mode==='semantic'?root.ScholiSemantic.discover(rows,q):{count:rows.length,records:root.ScholiMetadataLibrary.search(rows,q)};}
  async function search(mode,q){
   const rows=refresh();if(failed||!workerFactory)return fallback(mode,q);
   try{
    if(!worker){worker=workerFactory();worker.onmessage=({data:m})=>{if(m.type==='update-error'){disable();return;}const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error)):p.resolve(m.result);};worker.onerror=disable;}if(uploaded!==rows){worker.postMessage({type:'update',records:rows});uploaded=rows;}
    if(pending.size>=8){disable();return fallback(mode,q);}
    const result=await new Promise((resolve,reject)=>{const token=++id,timer=setTimeout(disable,timeout);pending.set(token,{resolve,reject,timer});worker.postMessage({type:'search',id:token,mode,query:String(q||'').slice(0,300)});});
    return result;
   }catch{return fallback(mode,q);}
  }
  return {search,invalidate,close};
 }
 root.ScholiIndexClientFactory={createClient};
 if(typeof document==='undefined')return;
 const client=createClient({read:()=>root.ScholiMetadataLibrary.createStore(root.localStorage).read(),workerFactory:typeof Worker==='function'?()=>new Worker('/scholi-index-worker.js'):null});
 root.ScholiIndexClient=client;
 // Register before DOMContentLoaded handlers so saved/cleared records invalidate old results first.
 for(const event of ['scholi-metadata-change','scholi-metadata-cleared','storage'])root.addEventListener(event,client.invalidate);
 root.addEventListener('pagehide',client.close);
 root.addEventListener('pageshow',e=>{if(e.persisted){client.invalidate();root.dispatchEvent(new Event('scholi-metadata-change'));}});
})(typeof window==='undefined'?globalThis:window);
