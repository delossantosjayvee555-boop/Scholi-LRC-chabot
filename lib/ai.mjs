import {freeOnly} from './free-api-policy.mjs';
import {readCompletion} from './chat-stream.mjs';
/** Shared AI client for ScholiNexus. Keys come only from Vercel Environment Variables. */
import { hasGroq } from './groq-pool.mjs';
const env = (k, d = '') => process.env[k] || d;

export const hasOpenCheap = () => !freeOnly() && !!env('OPENCHEAP_API_KEY');
export const hasNvidia = () => !!env('NVIDIA_API_KEY');
export const hasAI = () => hasGroq() || hasOpenCheap() || hasNvidia() || (!freeOnly() && !!(env('OPENAI_API_KEY') && env('OPENAI_MODEL')));

function friendly(status, detail) {
  if (status === 401) return 'The AI key was rejected (401). Check OPENCHEAP_API_KEY in Vercel, then redeploy.';
  if (status === 402) return 'The OpenCheap account has insufficient balance (402). Add credits in the OpenCheap console.';
  if (status === 429) return 'The AI service is busy or the limit was reached (429). Please try again in a minute.';
  return `AI provider error ${status}: ${String(detail).slice(0, 200)}`;
}

/** OpenAI-compatible chat completion through OpenCheap. */
export async function openCheapChat(system, messages, { maxTokens = 1500, timeout = 55000 } = {}) {
  if(freeOnly())throw Object.assign(new Error('Paid AI is disabled.'),{status:503});
  const base = env('OPENCHEAP_BASE_URL', 'https://api.opencheap.si/v1').replace(/\/+$/, '');
  const r = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env('OPENCHEAP_API_KEY')}` },
    body: JSON.stringify({
      model: env('OPENCHEAP_MODEL', 'opencheap/claude-sonnet-5'),
      max_tokens: Math.min(maxTokens, 4096),
      messages: [{ role: 'system', content: system }, ...messages.map((m) => ({ role: m.role, content: m.content }))],
    }),
    signal: AbortSignal.timeout(timeout),
  });
  if (!r.ok) {
    const err = new Error(friendly(r.status, await r.text().catch(() => '')));
    err.status = r.status;
    throw err;
  }
  const j = await r.json();
  const c = j.choices?.[0]?.message?.content;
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
export const hasVision = () => hasNvidia() && env('SCHOLI_VISION') !== 'off';
export async function nvidiaVision(system, prompt, imageUrl, { maxTokens = 900, timeout = 45000 } = {}) {
  if (!/^data:image\/(?:jpeg|png|webp);base64,/.test(String(imageUrl))) throw Object.assign(new Error('Only inline images are accepted.'), { status: 400 });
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

