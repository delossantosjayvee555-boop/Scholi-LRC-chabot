/** Librarian-authorised override of School mode. Stateless: token = expiry.HMAC(key derived from ADMIN_PIN). */
import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
export const UNLOCK_HEADER = 'x-scholi-school-unlock';
export const UNLOCK_TTL_MS = 8 * 3600 * 1000;
const key = pin => createHash('sha256').update('scholi-read-school-unlock:' + pin).digest();
const mac = (pin, exp) => createHmac('sha256', key(pin)).update(String(exp)).digest('hex');
export function issueUnlock(pin, now = Date.now()) {
  if (!pin) return null;
  const exp = now + UNLOCK_TTL_MS; return { token: exp + '.' + mac(pin, exp), expiresAt: exp };
}
export function verifyUnlock(token, pin, now = Date.now()) {
  if (!pin || typeof token !== 'string' || token.length > 100) return false;
  const [exp, sig, extra] = token.split('.'); if (extra !== undefined) return false; if (!/^\d{10,16}$/.test(exp || '') || !/^[0-9a-f]{64}$/.test(sig || '') || Number(exp) <= now) return false;
  return timingSafeEqual(Buffer.from(sig), Buffer.from(mac(pin, exp)));
}

