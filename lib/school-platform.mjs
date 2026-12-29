// The platform checks its own host. Validate the original browser origin here
// before starting a server request to the fixed platform endpoint.
export async function schoolPlatform(request,send=fetch){
 const headers={'cache-control':'private, no-store','x-content-type-options':'nosniff'};
 const fail=(status,error)=>Response.json({ok:false,error},{status,headers});
 if(request.method!=='POST')return fail(405,'Use POST.');
 if(request.headers.get('origin')!=='https://chat.scholinexus.com' ||
    (request.headers.has('sec-fetch-site')&&request.headers.get('sec-fetch-site')!=='same-origin'))
  return fail(403,'Use the school sign-in page.');
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')
  return fail(415,'JSON required.');
 if(Number(request.headers.get('content-length'))>1000000)return fail(413,'Request too large.');
 try{
  const body=await request.text();
  if(body.length>250000)return fail(413,'Request too large.');
  const upstream={'content-type':'application/json'};
  const auth=request.headers.get('authorization');
  if(auth?.startsWith('Bearer '))upstream.authorization=auth;
  const result=await send('https://scholinexus.com/api/platform',{
   method:'POST',headers:upstream,body,redirect:'error',credentials:'omit',
   cache:'no-store',signal:AbortSignal.timeout(55000)
  });
  return Response.json(await result.json(),{status:result.status,headers});
 }catch{return fail(502,'School service unavailable. Please try again.');}
}
