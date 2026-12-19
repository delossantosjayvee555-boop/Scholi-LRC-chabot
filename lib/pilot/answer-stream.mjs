// Snapshots replace earlier previews, including when the primary provider fails.
export function streamAnswer(run,headers,release){
  let closed=false;
  const encoder=new TextEncoder();
  const stream=new ReadableStream({
    cancel(){closed=true;},
    async start(controller){
      const send=data=>{if(!closed)controller.enqueue(encoder.encode(JSON.stringify(data)+'\n'));};
      try{
        const answer=await run(preview=>send({preview}));
        send({answer});
      }catch{
        send({error:'Could not complete the answer. Please try again.'});
      }finally{
        release();
        if(!closed)controller.close();
      }
    }
  });
  headers.set('content-type','application/x-ndjson; charset=utf-8');
  headers.set('cache-control','no-store, no-transform');
  return new Response(stream,{headers});
}
