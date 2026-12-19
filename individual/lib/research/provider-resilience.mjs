/** Instance-local circuit breaker with bounded deadlines and named diagnostics. */
export function createProviderRunner({clock=Date.now,threshold=3,cooldown=15000}={}){
 const states=new Map();
 return async function run(name,load,deadline){
   const state=states.get(name)||{failures:0,until:0,probing:false};
   if(state.until>clock()||state.probing)return {values:[],failed:name};
   const probe=state.failures>=threshold;
   if(probe){state.probing=true;states.set(name,state);}
   let timer;
   try{
     const values=await Promise.race([Promise.resolve().then(load),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Provider deadline')),deadline);})]);
     states.delete(name);return {values,failed:null};
   }catch{
     const current=states.get(name)||state;
     current.failures++;current.probing=false;
     if(current.failures>=threshold)current.until=clock()+cooldown;
     states.set(name,current);
     return {values:[],failed:name};
   }finally{clearTimeout(timer);}
 };
}
