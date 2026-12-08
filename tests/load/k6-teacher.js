// NOT RUN. k6 scenario for the teacher routes on a production-equivalent STAGING site with synthetic data only.
// Usage: k6 run -e BASE=https://staging.example.org tests/load/k6-teacher.js
// Provider calls are real network calls: point TEACHER_RESOURCE_PROVIDERS at a simulator first, live providers second.
import http from 'k6/http';
import { check, sleep } from 'k6';
export const options = {
  scenarios: { ramp: { executor: 'ramping-vus', stages: [{ duration: '5m', target: 50 }, { duration: '5m', target: 150 }, { duration: '5m', target: 300 }, { duration: '60m', target: 300 }, { duration: '5m', target: 0 }] } },
  thresholds: { http_req_failed: ['rate<0.01'], http_req_duration: ['p(95)<2000'] }
};
const BASE = __ENV.BASE, H = { headers: { 'content-type': 'application/json', origin: BASE } };
export default function () {
  check(http.get(`${BASE}/teacher.html`), { page: (r) => r.status === 200 });
  check(http.get(`${BASE}/api/teacher/microsoft`), { ms: (r) => r.status === 200 });
  const r = http.post(`${BASE}/api/teacher/resources`, JSON.stringify({ q: 'reading comprehension strategies', providers: ['crossref'] }), H);
  check(r, { search: (x) => x.status === 200 || x.status === 429 });
  // Signed-in routes need a session cookie. Create synthetic teacher sessions on STAGING (a test tenant), then pass them in:
  //   k6 run -e BASE=... -e COOKIES='scholi_ms=...;scholi_ms=...' (one per virtual user, semicolon-free values joined by '|')
  const jar = (__ENV.COOKIES || '').split('|').filter(Boolean), cookie = jar.length ? jar[(__VU - 1) % jar.length] : '';
  if (cookie) {
    const h = { headers: { 'content-type': 'application/json', origin: BASE, cookie } };
    check(http.get(`${BASE}/api/teacher/workspace?action=shared`, h), { shared: (r) => r.status === 200 });
    check(http.post(`${BASE}/api/teacher/workspace`, JSON.stringify({ action: 'push', data: { classes: [], plans: [], notes: [] }, baseVersion: 0 }), h), { push: (r) => r.status === 200 || r.status === 409 });
  }
  sleep(8 + Math.random() * 4);
}
