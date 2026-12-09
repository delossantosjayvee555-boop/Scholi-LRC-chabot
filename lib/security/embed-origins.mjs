/**
 * Who may put SCHOLI pages inside an <iframe>.
 * Microsoft hosts: from Microsoft's Teams tab requirements (frame-ancestors for Teams, Microsoft 365 app, Outlook).
 * Anything else must be added explicitly with scripts/set-embed-origins.mjs, never with a wildcard or plain http.
 */
export const MICROSOFT_HOSTS = [
  'https://*.cloud.microsoft', 'https://teams.microsoft.com', 'https://*.teams.microsoft.com', 'https://*.skype.com',
  'https://*.microsoft365.com', 'https://*.office.com', 'https://outlook.office.com', 'https://outlook.office365.com', 'https://outlook.live.com',
];

/** Accepts https://host[:port] or https://*.host only. Returns the normalized origin or throws. */
export function normalizeEmbedOrigin(input) {
  const raw = String(input || '').trim();
  const wildcard = raw.startsWith('https://*.');
  let u;
  try { u = new URL(wildcard ? raw.replace('https://*.', 'https://') : raw); } catch { throw new Error(`Not a valid origin: ${raw}`); }
  if (u.protocol !== 'https:') throw new Error(`Only https origins are allowed: ${raw}`);
  if (u.username || u.password || (u.pathname !== '/' && u.pathname !== '') || u.search || u.hash) throw new Error(`Give an origin only (no path, query or credentials): ${raw}`);
  if (!u.hostname.includes('.')) throw new Error(`Host must be a real domain: ${raw}`);
  if (/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname) || u.hostname.includes(':')) throw new Error(`IP addresses are not allowed: ${raw}`);
  return `https://${wildcard ? '*.' : ''}${u.host}`;
}

export function frameAncestorsValue(extra = []) {
  const all = ["'self'", ...MICROSOFT_HOSTS, ...extra.map(normalizeEmbedOrigin)];
  return `frame-ancestors ${[...new Set(all)].join(' ')}`;
}
