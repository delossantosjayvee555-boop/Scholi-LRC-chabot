/** Plain text completion through whichever AI provider is configured. */
import { hasOpenCheap, openCheapChat } from './ai.mjs';

export async function aiText(system, input, { maxTokens, timeout }) {
  if (hasOpenCheap()) return openCheapChat(system, [{ role: 'user', content: input }], { maxTokens, timeout });
  const r = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({ model: process.env.OPENAI_MODEL, instructions: system, input, max_output_tokens: maxTokens, store: false }),
    signal: AbortSignal.timeout(timeout),
  });
  if (!r.ok) throw new Error(`AI provider error ${r.status}`);
  const j = await r.json();
  return j.output_text || (j.output || []).flatMap((x) => x.content || []).filter((x) => x.type === 'output_text').map((x) => x.text).join('\n');
}
