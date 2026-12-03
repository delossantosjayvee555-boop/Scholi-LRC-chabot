/** Scholi educational image generation. Requires OPENAI_API_KEY. */
const MAX=4000;
const buckets=new Map();
function limited(req){const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();const now=Date.now();const recent=(buckets.get(ip)||[]).filter(t=>now-t<60000);if(recent.length>=3)return true;recent.push(now);buckets.set(ip,recent);return false;}
function send(res,status,data){res.statusCode=status;res.setHeader('content-type','application/json; charset=utf-8');res.setHeader('cache-control','no-store');res.setHeader('x-content-type-options','nosniff');res.end(JSON.stringify(data));}
function clean(v,n=MAX){return String(v??'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n)}
export default async function handler(req,res){
 if(req.method!=='POST'){res.setHeader('allow','POST');return send(res,405,{ok:false,error:'Use POST.'});}
 if(limited(req))return send(res,429,{ok:false,error:'Image generation limit reached. Please wait one minute before trying again.'});
 if(!process.env.OPENAI_API_KEY)return send(res,503,{ok:false,error:'Image generation is not configured. Add OPENAI_API_KEY in Vercel Environment Variables.'});
 let body=req.body;if(typeof body==='string'){try{body=JSON.parse(body)}catch{return send(res,400,{ok:false,error:'Invalid JSON.'})}}
 const prompt=clean(body?.prompt);if(prompt.length<8)return send(res,400,{ok:false,error:'Please describe the educational image you want.'});
 const grade=clean(body?.grade||'Grade School',80),style=clean(body?.style||'clear educational illustration',120),ratio=['1024x1024','1536x1024','1024x1536'].includes(body?.size)?body.size:'1024x1024';
 const composed=`Create an original, age-appropriate educational visual for ${grade} learners. Visual style: ${style}. Topic and required content: ${prompt}. Make the visual clear, accurate, inclusive, uncluttered, and suitable for classroom learning. Use readable labels only when necessary. Do not invent factual data, citations, logos, or school insignia.`;
 try{const r=await fetch('https://api.openai.com/v1/images/generations',{method:'POST',headers:{authorization:`Bearer ${process.env.OPENAI_API_KEY}`,'content-type':'application/json'},body:JSON.stringify({model:process.env.OPENAI_IMAGE_MODEL||'gpt-image-1',prompt:composed,size:ratio,n:1,quality:'medium'}) ,signal:AbortSignal.timeout(120000)});const j=await r.json().catch(()=>({}));if(!r.ok)return send(res,r.status===429?429:502,{ok:false,error:clean(j.error?.message||`Image provider returned ${r.status}`,500)});const item=j.data?.[0];if(!item?.b64_json)return send(res,502,{ok:false,error:'The image provider returned no image data.'});return send(res,200,{ok:true,mime:'image/png',image_data:item.b64_json,revised_prompt:item.revised_prompt||composed,notice:'AI-generated educational illustration. Verify labels and factual details before classroom use.'});}
 catch(e){return send(res,504,{ok:false,error:'Image generation timed out or could not connect. Please try again.'})}
}
