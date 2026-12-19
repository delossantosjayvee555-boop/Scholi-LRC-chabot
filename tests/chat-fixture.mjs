export function chatHeaders(t){
 const real=globalThis.fetch;
 const env={UPSTASH_REDIS_REST_URL:'https://redis.invalid',UPSTASH_REDIS_REST_TOKEN:'fixture'};
 for(const [key,value] of Object.entries(env)){
  const before=process.env[key];
  process.env[key]=value;
  t.after(()=>{if(before===undefined)delete process.env[key];else process.env[key]=before});
 }
 t.mock.method(globalThis,'fetch',(url,opts)=>String(url)==='https://redis.invalid/multi-exec'?
  Response.json(JSON.parse(opts.body).map(([cmd])=>({result:cmd==='GET'?'reader@example.org':1}))):real(url,opts));
 return {cookie:'__Host-scholi-chat='+'a'.repeat(64)};
}
