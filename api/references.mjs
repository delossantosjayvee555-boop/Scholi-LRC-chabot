import {account,requireFeature,phase9Enabled} from '../lib/chat-access.mjs';
import {withScope,school} from '../lib/school-scope.mjs';
import {checkAnswer} from '../lib/post-references.mjs';
/**
 * ScholiNexus APA 7 references.
 * Route: POST /api/references  { question, statements: [] }
 */
import { createHash } from 'node:crypto';
import { hasAI } from '../lib/ai.mjs';
import { aiText as ai } from '../lib/ai-text.mjs';
import { findReferences, readRequest } from '../lib/references.mjs';

export const config = { maxDuration: 60 };
const MAX_BODY = 20_000;
const buckets = new Map();
const cache = new Map();

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  res.end(JSON.stringify(data));
}

/* A whole school often shares one network address, so the limit is generous. */
function rateLimited(req, max = Number(process.env.REFERENCES_RATE_PER_MIN) || 200) {
  const ip = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  const now = Date.now();
  const recent = (buckets.get(ip) || []).filter((t) => now - t < 60000);
  if (recent.length >= max) return true;
  recent.push(now);
  buckets.set(ip, recent);
  if (buckets.size > 2000) for (const [k, v] of buckets) if (!v.length || now - v.at(-1) > 120000) buckets.delete(k);
  return false;
}

async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Use POST.' });
  if (rateLimited(req)) return send(res, 429, { ok: false, error: 'Many references are being prepared right now. Please wait a minute and try again.' });
  let input,post;
  try {
    let raw = '';
    if (typeof req.body === 'object' && req.body) raw = JSON.stringify(req.body);
    else if (typeof req.body === 'string') raw = req.body;
    else for await (const c of req) { raw += c.toString(); if (raw.length > MAX_BODY) break; }
    if (raw.length > MAX_BODY) return send(res, 413, { ok: false, error: 'The answer is too long to reference.' });
    const body=JSON.parse(raw || '{}');
    input=readRequest(body);
    post=body.mode==='after-answer';
  } catch (e) { return send(res, 400, { ok: false, error: e instanceof SyntaxError ? 'The request was not readable.' : e.message }); }
  if(post){
    // Legacy sessions can check public evidence only. No school DB or embedding calls.
    const library=phase9Enabled()&&school()?undefined:async()=>[];
    if(input.statements.length>3||/@|https?:|www\.|\d{5}|\b(?:password|student id|email|phone|private|account|borrower)\b/i.test([input.question,...input.statements].join(' ')))
      return send(res,400,{ok:false,error:'Use short public facts only.'});
    try{return send(res,200,{ok:true,...await checkAnswer(input,{ai,library})})}
    catch{return send(res,502,{ok:false})}
  }
  if (!hasAI()) return send(res, 503, { ok: false, error: 'References need the AI service. Ask the librarian to set OPENCHEAP_API_KEY.' });
  const key = createHash('sha256').update(JSON.stringify(input)).digest('hex');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 3_600_000) return send(res, 200, hit.data);
  try {
    const data = { ok: true, ...(await findReferences(input, ai)) };
    if (data.references.length) { cache.set(key, { at: Date.now(), data }); if (cache.size > 200) cache.delete(cache.keys().next().value); }
    return send(res, 200, data);
  } catch (e) {
    console.error('references', e);
    return send(res, 502, { ok: false, error: 'References could not be prepared. Please try again.' });
  }
}


export default function protectedHandler(req,res){
 return withScope(async()=>{
  const request=new Request('https://chat.scholinexus.com/api/references',{method:req.method,headers:req.headers});
  if(!phase9Enabled()){
   const state=await account(new Request(request.url,{headers:request.headers}));
   if(!state.ok)return send(res,state.status,await state.json());
   if(!(await state.json()).email)return send(res,401,{ok:false,error:'Sign in to check references.'});
   return handler(req,res);
  }
  const denied=await requireFeature(request,'citation_export');
  if(denied)return send(res,denied.status,await denied.json());
  return handler(req,res);
 });
}
