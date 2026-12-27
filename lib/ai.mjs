import {enabled,reserve} from './allocation.mjs';
import {multi,plan} from './model-plan.mjs';
import {schoolProfile,schoolRoute} from './school-routing.mjs';
import {metrics} from './metrics.mjs';
import {freeOnly} from './free-api-policy.mjs';
import {readCompletion} from './chat-stream.mjs';
/** Shared AI client for ScholiNexus. Keys come only from Vercel Environment Variables. */
import { hasGroq } from './groq-pool.mjs';
const env = (k, d = '') => process.env[k] || d;

export const hasOpenCheap = () => !freeOnly() && !/^(off|false|0)$/i.test(env('OPENCHEAP_ENABLED')) && !!env('OPENCHEAP_API_KEY').trim();
export const hasNvidia = () => !!env('NVIDIA_API_KEY');
export const hasAI = () => hasGroq() || hasOpenCheap() || hasNvidia() || (!freeOnly() && !!(env('OPENAI_API_KEY') && env('OPENAI_MODEL')));

let active = 0;
const positive = (key, fallback) => {
  const n = Number(env(key));
  return Number.isSafeInteger(n) && n > 0 ? n : fallback;
};

// Keep legacy overrides outside the bounded school profile.
export function selectModel(task, size) {
  if(schoolProfile())return schoolRoute(task,size).model;
  const standard = env('OPENCHEAP_DEFAULT_MODEL', env('OPENCHEAP_MODEL', 'claude-sonnet-5'));
  if (size > 8000 && env('OPENCHEAP_LONG_CONTEXT_MODEL')) return env('OPENCHEAP_LONG_CONTEXT_MODEL');
  if (task === 'research') return env('OPENCHEAP_RESEARCH_MODEL', standard);
  return standard;
}

export async function openCheapChat(system, messages, options = {}) {
  if (!hasOpenCheap()) throw Object.assign(new Error('Gateway disabled'), {status:503});
  if (active >= positive('AI_MAX_CONCURRENT_REQUESTS', Infinity)) {
    metrics.inc('opencheap.busy');
    throw Object.assign(new Error('Gateway busy'), {status:429, localBusy:true});
  }
  const start = Date.now();
  active++;
  try {
    if(!multi())return await complete(system,messages,options);
    const routes=plan(system,messages,options);
    const deadline=start+Math.min(options.timeout??55000,positive('AI_REQUEST_TIMEOUT',55000));
    for(let i=0;routes.length;i++){
      let hold;
      if(enabled()){
        try{hold=await reserve(routes)}
        catch{throw Object.assign(Error('Allocation unavailable'),{status:402})}
      }
      const selected=hold?.route??routes[0];
      routes.splice(routes.indexOf(selected),1);
      const left=deadline-Date.now();
      if(left<100){await hold?.settle(0).catch(()=>{});break}
      const timeout=Math.floor(left*(i===0&&routes.length>0?.65:1));
      metrics.inc('opencheap.model.'+selected.model);
      try{return await complete(system,messages,{...options,timeout,selected,hold})}
      catch(error){
        if(!routes.length||![404,408,429,500,502,503,504].includes(error.status??503))throw error;
        metrics.inc('opencheap.modelFallback');
      }
    }
    throw Object.assign(new Error('No eligible model'),{status:503});
  } finally {
    active--;
    metrics.observe('opencheap.ms', Date.now() - start);
  }
}

async function complete(system, messages, {maxTokens=1500, timeout=55000, task, selected,hold} = {}) {
  const base = env('OPENCHEAP_BASE_URL', 'https://api.opencheap.si/v1').replace(/\/+$/, '');
  const size=messages.reduce((n,m)=>n+String(m.content).length,system.length);
  if(selected&&base!=='https://api.opencheap.si/v1')throw Object.assign(new Error('Invalid gateway origin'),{status:400});
  const route=selected??(schoolProfile()?schoolRoute(task,size):null);
  if(route)metrics.inc('opencheap.requests.'+route.tier);
  const r = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env('OPENCHEAP_API_KEY')}` },
    body: JSON.stringify({
      model: selected?.model??selectModel(task,size),
      ...(route?{provider:{max_price:route.max_price,allow_price_fallover:false}}:{}),
      max_tokens: Math.min(maxTokens, 4096),
      messages: [{ role: 'system', content: system }, ...messages.map((m) => ({ role: m.role, content: m.content }))],
    }),
    redirect: 'error',
    signal: AbortSignal.timeout(Math.min(timeout, positive('AI_REQUEST_TIMEOUT', timeout))),
  });
  if (!r.ok) {
    metrics.inc('opencheap.http.' + r.status);
    await r.body?.cancel().catch(()=>{});
    const err = new Error('Gateway request failed');
    err.status = r.status;
    throw err;
  }
  const j = await r.json();
  for (const field of ['prompt_tokens','completion_tokens','total_tokens']) {
    const count = j?.usage?.[field];
    if (Number.isSafeInteger(count) && count >= 0) metrics.inc('opencheap.' + field, count);
  }
  const cost=j?.usage?.cost;
  if(typeof cost==='number'&&Number.isFinite(cost)&&cost>=0){
    await hold?.settle(cost).catch(()=>metrics.inc('opencheap.pending'));
    metrics.inc('opencheap.costNanoUSD.'+(route?.tier||'default'), Math.round(cost*1e9));
  }else metrics.inc('opencheap.missingCost');
  const c = j?.choices?.[0]?.message?.content;
  const text = (Array.isArray(c) ? c.map((p) => p.text || '').join('') : c || '').trim();
  if (!text) throw Object.assign(new Error('The AI provider returned an empty response.'),{status:502});
  return text;
}

const NVIDIA_VL_DEFAULT = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
const thinkingOpt = () => (['on', 'off'].includes(env('NVIDIA_THINKING')) ? { chat_template_kwargs: { enable_thinking: env('NVIDIA_THINKING') === 'on' } } : {});

/** One POST to NVIDIA NIM chat/completions; returns the reply text. Key comes only from NVIDIA_API_KEY in Vercel. */
async function nvidiaPost(payload, timeout, onText) {
  const base = env('NVIDIA_BASE_URL', 'https://integrate.api.nvidia.com/v1').replace(/\/+$/, '');
  const r = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env('NVIDIA_API_KEY')}` },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeout),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => '');
    const msg = r.status === 401 || r.status === 403
      ? `The NVIDIA key was rejected (${r.status}). Check NVIDIA_API_KEY in Vercel, then redeploy.`
      : r.status === 404 || r.status === 410 ? `The NVIDIA model is not available (${r.status}); it may be retired. Set NVIDIA_MODEL in Vercel to a model marked Free Endpoint on build.nvidia.com.`
      : r.status === 429 ? 'The NVIDIA service is busy or the limit was reached (429). Please try again in a minute.'
      : `NVIDIA provider error ${r.status}: ${String(detail).slice(0, 200)}`;
    throw Object.assign(new Error(msg), { status: r.status });
  }
  if(onText&&r.headers.get('content-type')?.includes('text/event-stream'))return readCompletion(r,onText);
  const j = await r.json();
  const c = j.choices?.[0]?.message?.content;
  const text = (Array.isArray(c) ? c.map((p) => p.text || '').join('') : c || '').trim();
  if (!text) throw Object.assign(new Error('The AI provider returned an empty response.'), { status: 502 });
  return text;
}

/** OpenAI-compatible chat completion through NVIDIA NIM (build.nvidia.com). */
export async function nvidiaChat(system, messages, { maxTokens = 1500, timeout = 55000, model, onText } = {}) {
  return nvidiaPost({
    model: model || env('NVIDIA_MODEL', NVIDIA_VL_DEFAULT),
    max_tokens: Math.min(maxTokens, 4096),
    temperature: 0.2,
    top_p: 0.7,
    stream: !!onText,
    // NVIDIA_THINKING=off skips the model's reasoning phase (faster, cheaper); on enables it; unset leaves the model default.
    ...(model === 'nvidia/nemotron-3.5-lightning-30b-a3b' ? {chat_template_kwargs:{enable_thinking:false}} : model ? {} : thinkingOpt()),
    messages: [{ role: 'system', content: system }, ...messages.map((m) => ({ role: m.role, content: m.content }))],
  }, timeout, onText);
}

/** Image reading through a NVIDIA vision-language model. `imageUrl` must be a data: URL (never a remote address). */
const gatewayVision=()=>multi()&&hasOpenCheap()&&env('OPENCHEAP_VISION','on')==='on';
export const hasVision = () => (hasNvidia()||gatewayVision()) && env('SCHOLI_VISION') !== 'off';
export async function nvidiaVision(system, prompt, imageUrl, { maxTokens = 900, timeout = 45000 } = {}) {
  if (!/^data:image\/(?:jpeg|png|webp);base64,/.test(String(imageUrl))) throw Object.assign(new Error('Only inline images are accepted.'), { status: 400 });
  if(gatewayVision()){
    const content=[{type:'text',text:prompt},{type:'image_url',image_url:{url:imageUrl}}];
    return openCheapChat(system,[{role:'user',content}],{task:'vision',maxTokens,timeout});
  }
  return nvidiaPost({
    model: env('NVIDIA_VISION_MODEL', NVIDIA_VL_DEFAULT),
    max_tokens: Math.min(maxTokens, 2048),
    temperature: 0.2,
    top_p: 0.7,
    stream: false,
    ...thinkingOpt(),
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: imageUrl } }] },
    ],
  }, timeout);
}

