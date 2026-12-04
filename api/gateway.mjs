/**
 * Vercel (without Next.js) does not send two-part addresses such as /api/catalog/search to api/[...path].mjs.
 * vercel.json rewrites them here, and this file restores the original address for the main handler.
 */
import * as main from './[...path].mjs';
export const config = { maxDuration: 60 };

export function restore(request) {
  const url = new URL(request.url);
  const path = url.searchParams.get('__p');
  if (path === null) return request;
  for (const k of ['__p', 'first', 'rest']) url.searchParams.delete(k);
  url.pathname = `/api/${path}`;
  return new Request(url, request);
}
const run = (method) => (request) => main[method](restore(request));
export const GET = run('GET');
export const POST = run('POST');
export const PUT = run('PUT');
export const PATCH = run('PATCH');
export const DELETE = run('DELETE');
export const HEAD = run('HEAD');
export const OPTIONS = run('OPTIONS');
