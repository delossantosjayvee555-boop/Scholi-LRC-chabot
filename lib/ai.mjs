/** Shared AI client for ScholiNexus. Keys come only from Vercel Environment Variables. */
const env = (k, d = '') => process.env[k] || d;

export const hasOpenCheap = () => !!env('OPENCHEAP_API_KEY');
export const hasAI = () => hasOpenCheap() || !!(env('OPENAI_API_KEY') && env('OPENAI_MODEL'));

function friendly(status, detail) {
  if (status === 401) return 'The AI key was rejected (401). Check OPENCHEAP_API_KEY in Vercel, then redeploy.';
  if (status === 402) return 'The OpenCheap account has insufficient balance (402). Add credits in the OpenCheap console.';
  if (status === 429) return 'The AI service is busy or the limit was reached (429). Please try again in a minute.';
  return `AI provider error ${status}: ${String(detail).slice(0, 200)}`;
}

/** OpenAI-compatible chat completion through OpenCheap. */
export async function openCheapChat(system, messages, { maxTokens = 1500, timeout = 55000 } = {}) {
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
