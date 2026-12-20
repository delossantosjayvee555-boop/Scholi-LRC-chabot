// Feature-based access control for one site serving individuals and subscribed schools.
// Pure functions only (no storage), so they are easy to test and reuse from any API route.
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';

export const FEATURES = Object.freeze({
  chat: 'Chat with SCHOLI',
  search: 'Library and research search',
  read_aloud: 'Read-aloud voices',
  citation_export: 'Citation export (APA and more)',
  study_studio: 'SCHOLI Study Studio',
  deep_research: 'Deep research',
  video_library: 'Curated video library',
  teacher_toolkit: 'Teacher toolkit and MS Teams export',
  librarian_dashboard: 'Librarian dashboard',
  showcase_films: 'Top borrowers and Top 10 showcase',
  usage_analytics: 'Usage analytics for administrators',
});

// dailyLimit: questions per Manila day, null = unlimited. Edit this table to change pricing tiers.
export const PLANS = Object.freeze({
  free:       {label:'Free (individual)',  audience:'individual', dailyLimit:10,   features:['chat','search','read_aloud']},
  individual: {label:'Individual Plus',    audience:'individual', dailyLimit:100,  features:['chat','search','read_aloud','citation_export','study_studio','deep_research','video_library']},
  starter:    {label:'School Starter',     audience:'school',     dailyLimit:60,   features:['chat','search','read_aloud','citation_export','study_studio','video_library','teacher_toolkit','librarian_dashboard']},
  campus:     {label:'School Campus',      audience:'school',     dailyLimit:150,  features:['chat','search','read_aloud','citation_export','study_studio','deep_research','video_library','teacher_toolkit','librarian_dashboard','showcase_films','usage_analytics']},
  network:    {label:'School Network',     audience:'school',     dailyLimit:null, features:Object.keys(FEATURES)},
});
export const DEFAULT_PLAN = 'free';

/** Resolve what an account may do right now. `record` is the stored account: {plan, planUntil, features?, limit?} */
export function resolveEntitlement(record = {}, now = Date.now()) {
  const expired = record.planUntil && Number(record.planUntil) < now;
  const planKey = PLANS[record.plan] && !expired ? record.plan : DEFAULT_PLAN;
  const plan = PLANS[planKey];
  const extra = Array.isArray(record.features) ? record.features.filter(f => f in FEATURES) : [];
  const features = [...new Set([...plan.features, ...extra])];
  const limit = Number.isSafeInteger(record.limit) && record.limit >= 0 ? record.limit : plan.dailyLimit;
  return {plan: planKey, label: plan.label, audience: plan.audience, features, dailyLimit: limit, expired: !!expired};
}
export const can = (entitlement, feature) => entitlement.features.includes(feature);

/** The cheapest plan that unlocks a feature, for "upgrade to continue" messages. */
export function planFor(feature) {
  return Object.entries(PLANS).find(([, p]) => p.features.includes(feature))?.[0] ?? null;
}

// ---- Invite links: https://site/?invite=<token>. Signed, expiring, tamper-evident. ----
const b64 = b => Buffer.from(b).toString('base64url');
const sign = (body, secret) => createHmac('sha256', secret).update(body).digest('base64url');

/** Create a link token. kind 'school' carries a tenant slug and optional seat cap; 'individual' carries the free plan. */
export function createInvite({plan, tenant = '', seats = 0, days = 30, until = 0, secret = process.env.SCHOLI_INVITE_SECRET, now = Date.now()}) {
  if (!secret || secret.length < 32) throw Error('SCHOLI_INVITE_SECRET must be set (32+ characters).');
  if (!PLANS[plan]) throw Error('Unknown plan.');
  if (PLANS[plan].audience === 'school' && (!tenant || !(until > now))) throw Error('School links need a school slug and a subscription end date in the future.');
  if (tenant && !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(tenant)) throw Error('Invalid tenant slug.');
  const body = b64(JSON.stringify({v: 1, p: plan, t: tenant, s: Math.max(0, seats | 0), e: now + days * 864e5, u: until | 0 ? Number(until) : 0, n: randomBytes(6).toString('hex')}));
  return body + '.' + sign(body, secret);
}

/** Returns the invite payload, or null when the token is malformed, forged or expired. */
export function verifyInvite(token, {secret = process.env.SCHOLI_INVITE_SECRET, now = Date.now()} = {}) {
  if (!secret || typeof token !== 'string' || token.length > 400) return null;
  const [body, mac, extra] = token.split('.');
  if (!body || !mac || extra !== undefined) return null;
  const want = Buffer.from(sign(body, secret)), got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const d = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (d.v !== 1 || !PLANS[d.p] || !(d.e > now)) return null;
    return {plan: d.p, tenant: d.t || '', seats: d.s || 0, expires: d.e, until: d.u || 0, nonce: d.n};
  } catch { return null; }
}

/** A school's subscription is stored once per school, so extending or ending it affects every member at once. */
export function effectiveRecord(user = {}, school = null, now = Date.now()) {
  if (user.tenant && school && PLANS[school.plan] && Number(school.until) > now) return {plan: school.plan, planUntil: Number(school.until), limit: user.limit};
  return {plan: user.plan, planUntil: user.planUntil, limit: user.limit};
}
