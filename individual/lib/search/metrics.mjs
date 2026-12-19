/* In-process latency and error metrics with exact percentiles over a bounded window. Per-instance only: aggregate across instances in your log platform. */
export class Metrics {
  constructor(window = 2000) { this.window = window; this.s = new Map(); this.c = new Map(); }
  observe(name, ms) { const a = this.s.get(name) || []; a.push(ms); if (a.length > this.window) a.shift(); this.s.set(name, a); }
  inc(name, n = 1) { this.c.set(name, (this.c.get(name) || 0) + n); }
  pct(name, p) { const a = [...(this.s.get(name) || [])].sort((x, y) => x - y); if (!a.length) return null; return a[Math.min(a.length - 1, Math.ceil((p / 100) * a.length) - 1)]; }
  snapshot() { const lat = {}; for (const k of this.s.keys()) lat[k] = { n: this.s.get(k).length, p50: this.pct(k, 50), p95: this.pct(k, 95), p99: this.pct(k, 99) }; const c = Object.fromEntries(this.c); const q = c.queries || 0; return { latency: lat, counters: c, errorRate: q ? +((c.errors || 0) / q).toFixed(4) : 0, timeoutRate: q ? +((c.timeouts || 0) / q).toFixed(4) : 0 }; }
}
export const metrics = new Metrics();
