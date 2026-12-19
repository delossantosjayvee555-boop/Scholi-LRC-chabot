/** Bounded per-instance cache for explicitly public, allowlisted topics only. */
export function createPublicCache({ttl=300000,max=24,now=Date.now}={}){
  const values=new Map(),pending=new Map();
  return async function get(key,load){
    if(!key)return load();
    const hit=values.get(key);
    if(hit&&now()-hit.time<ttl)return structuredClone(hit.value);
    if(hit)values.delete(key);
    if(pending.has(key))return structuredClone(await pending.get(key));
    const job=Promise.resolve().then(load);
    pending.set(key,job);
    try{
      const value=await job;
      if(value.sources?.length>=2&&!value.failed?.length){
        if(values.size>=max)values.delete(values.keys().next().value);
        values.set(key,{time:now(),value:structuredClone(value)});
      }
      return structuredClone(value);
    }finally{pending.delete(key);}
  };
}
