// A promotion of the older school project can reassign its historical domain.
// Always route that host to the isolated individual deployment, even then.
export default function middleware(request) {
  const url = new URL(request.url);
  if (url.hostname !== 'chat.scholinexus.com') return;
  url.hostname = 'scholi-individual-chat.vercel.app';
  url.protocol = 'https:';
  url.port = '';
  return new Response(null, {headers: {'x-middleware-rewrite':url.href}});
}
