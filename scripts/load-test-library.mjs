const base=process.argv[2];if(!base)throw Error('Supply authorized preview deployment URL');
const url=new URL('/api/library/discover?q=Alice',base);
if(url.protocol!=='https:')throw Error('HTTPS required');
const start=performance.now();
const results=await Promise.all(Array.from({length:300},async()=>{const t=performance.now();try{const r=await fetch(url,{signal:AbortSignal.timeout(20000)});const data=await r.json();return {ms:performance.now()-t,ok:r.ok&&Array.isArray(data.records),status:r.status}}catch{return {ms:performance.now()-t,ok:false,status:0}}}));
const times=results.map(r=>r.ms).sort((a,b)=>a-b);const failures=results.filter(r=>!r.ok).length;
console.log(JSON.stringify({requests:300,failures,p95:times[284],elapsed:performance.now()-start,statuses:results.reduce((a,r)=>(a[r.status]=(a[r.status]||0)+1,a),{})}));if(failures||times[284]>3000)process.exitCode=1;
