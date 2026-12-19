import {pinEquals} from '../security/admin-gate.mjs';
import {download,secureURL} from './report.mjs';
import {mergeTotals} from './sync.mjs';
import * as store from './store.mjs';

const env=process.env;
const strong=s=>!!s && s.trim().length>=32 && ![env.ADMIN_PIN,env.REPORT_TOKEN].includes(s);
const cronReady=()=>strong(env.CRON_SECRET)&&env.CRON_SECRET!==env.SCHOLI_SYNC_TOKEN;
const localReady=()=>strong(env.SCHOLI_SYNC_TOKEN)&&env.CRON_SECRET!==env.SCHOLI_SYNC_TOKEN;
const result=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}});

export async function checkSync(){
  const storage=store.secureStorage();
  const report=secureURL(env.REPORT_URL)&&!!env.REPORT_TOKEN?.trim();
  let verified=false;
  if(report)try {await download(env.REPORT_URL,env.REPORT_TOKEN); verified=true;}catch{}
  return {storage,report,verified,cron:cronReady(),local:localReady(),
    enabled:env.CIRCULATION_SYNC==='on',last:await store.syncLog()};
}

export async function scheduled(request,mode){
  const cron=mode==='cron';
  const secret=cron?env.CRON_SECRET:env.SCHOLI_SYNC_TOKEN;
  if(request.method!==(cron?'GET':'POST'))return result({ok:false},405);
  if(!(cron?cronReady():localReady())||!pinEquals(request.headers.get('authorization'),'Bearer '+secret))
    return result({ok:false},401);
  if(!store.secureStorage()||cron&&env.CIRCULATION_SYNC!=='on')return result({ok:false},503);
  try {
    let totals;
    if(cron)totals=await download(env.REPORT_URL,env.REPORT_TOKEN);
    else {
      const body=await request.text();
      if(body.length>600000)return result({ok:false},413);
      totals=JSON.parse(body);
    }
    const next=mergeTotals(await store.getBoard(),totals);
    if(!next)return result({ok:false},400);
    const {updated}=await store.saveBoard(next);
    await store.syncLog({mode,at:updated,ok:true});
    return result({ok:true,updated});
  } catch {
    await store.syncLog({mode,at:new Date().toISOString(),ok:false}).catch(()=>{});
    return result({ok:false},502);
  }
}
