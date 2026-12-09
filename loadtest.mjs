// Usage: node loadtest.mjs https://your-preview.vercel.app /api/health 200 20   (url, path, users, seconds)
const [base,path='/api/health',users='100',secs='20']=process.argv.slice(2);
const end=Date.now()+secs*1000,times=[],codes={};
await Promise.all(Array.from({length:+users},async()=>{while(Date.now()<end){const t=Date.now();try{const r=await fetch(base+path);await r.arrayBuffer();codes[r.status]=(codes[r.status]||0)+1;}catch{codes.error=(codes.error||0)+1;}times.push(Date.now()-t);await new Promise(d=>setTimeout(d,1000));}}));
times.sort((a,b)=>a-b);console.log({requests:times.length,codes,medianMs:times[times.length>>1],p95Ms:times[Math.floor(times.length*.95)]});
