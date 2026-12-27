// Manual operator check. No credentials or inference calls.
import {catalog} from '../lib/model-plan.mjs';
for(const [id,[context,input,output]] of catalog){
 const r=await fetch('https://app.opencheap.si/api/v1/models?q='+encodeURIComponent(id),{redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('Catalog unavailable '+r.status);
 const item=(await r.json()).data.find(m=>m.id===id&&!m.uncensored&&m.kind==='chat');
 const p=item?.price;
 const ok=item?.contextLength>=context&&Number.isFinite(p?.promptUsdPerM)&&Number.isFinite(p?.completionUsdPerM)&&p.promptUsdPerM<=input&&p.completionUsdPerM<=output;
 console.log(id,ok?'within ceilings':'review required',item?.contextLength,p?.promptUsdPerM,p?.completionUsdPerM);
 if(!ok)process.exitCode=1;
}
