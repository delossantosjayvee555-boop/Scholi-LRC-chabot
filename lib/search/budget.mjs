/* Model routing, token budgeting and per-institution usage/quota. Costs are ESTIMATES from configured per-million-token prices. */
export const estimateTokens = (s) => Math.ceil(String(s ?? '').length / 4);
export function modelFor(tier, env = process.env) {
  const t = { light: env.SCHOLI_MODEL_LIGHT, standard: env.SCHOLI_MODEL_STANDARD, strong: env.SCHOLI_MODEL_STRONG }[tier];
  return t || env.OPENAI_MODEL || '';
}
/** Keep the best passages that fit the budget (input is ranked best-first). Whole passages only. */
export function compressContext(items, budgetTokens = 1800) {
  const out = []; let used = 0;
  for (const it of items) { const t = estimateTokens(it.text); if (used + t > budgetTokens) { if (!out.length) { out.push({ ...it, text: it.text.slice(0, budgetTokens * 4) }); used = budgetTokens; } break; } out.push(it); used += t; }
  return { items: out, tokens: used, dropped: items.length - out.length };
}
export function trimHistory(history = [], maxTokens = 600) {
  const keep = []; let used = 0;
  for (const m of [...history].reverse()) { const t = estimateTokens(m.content); if (used + t > maxTokens) break; keep.unshift({ role: m.role, content: String(m.content).slice(0, 1200) }); used += t; }
  return keep;
}
export class UsageMeter {
  constructor({ env = process.env, now = Date.now } = {}) { this.env = env; this.now = now; this.t = new Map(); }
  day() { return new Date(this.now()).toISOString().slice(0, 10); }
  row(tenant) { const k = tenant + '|' + this.day(); if (!this.t.has(k)) this.t.set(k, { tenant, day: this.day(), queries: 0, aiCalls: 0, tokensIn: 0, tokensOut: 0, cachedQueries: 0, tokensSaved: 0, costUsd: 0 }); return this.t.get(k); }
  quota(tenant) { const lim = Number(this.env.SCHOLI_TENANT_DAILY_TOKENS) || 0; const r = this.row(tenant); return { limit: lim, used: r.tokensIn + r.tokensOut, ok: !lim || r.tokensIn + r.tokensOut < lim }; }
  record(tenant, { tokensIn = 0, tokensOut = 0, cached = false, saved = 0, ai = false } = {}) {
    const r = this.row(tenant), pi = Number(this.env.SCHOLI_PRICE_IN_PER_M) || 0, po = Number(this.env.SCHOLI_PRICE_OUT_PER_M) || 0;
    r.queries++; if (cached) { r.cachedQueries++; r.tokensSaved += saved; } if (ai) r.aiCalls++; r.tokensIn += tokensIn; r.tokensOut += tokensOut; r.costUsd += (tokensIn * pi + tokensOut * po) / 1e6; return r;
  }
  report(tenant) { return [...this.t.values()].filter((r) => !tenant || r.tenant === tenant).map((r) => ({ ...r, costUsd: +r.costUsd.toFixed(6), cacheHitRatio: r.queries ? +(r.cachedQueries / r.queries).toFixed(3) : 0 })); }
}
export const usage = new UsageMeter();
