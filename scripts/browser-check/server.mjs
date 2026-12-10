/* Local stand-in for Vercel: serves public/ and answers /api/ask with the real pipeline (fake AI, no network). */
import http from 'node:http';import {readFile} from 'node:fs/promises';import path from 'node:path';
import {answerQuestion} from '../../lib/pipeline/answer.mjs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../public',import.meta.url));const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const ai=async sys=>/Return JSON only/.test(sys)?'{"claims":[]}':'Direct answer that is long enough to pass.\n\n## Detail\nA useful detail line for the learner.';
const retrieveFn=async()=>({sources:[],failed:[]});
http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://x');
  if(u.pathname==='/api/ask'&&req.method==='POST'){let b='';for await(const c of req)b+=c;const j=JSON.parse(b);const m=j.messages.at(-1);
    const r=await answerQuestion({text:m.content,history:j.messages.slice(0,-1),learning:j.learning},{ai,retrieveFn,generalKnowledge:true,autoLocal:true});
    res.setHeader('content-type','application/json');return res.end(JSON.stringify({reply:r.reply,intent:r.intent.type,answerStatus:r.status,references:r.references||[],consulted:r.consulted||[],suggestions:r.suggestions||[],general:!!r.general}));}
  if(u.pathname.startsWith('/api/')){res.setHeader('content-type','application/json');return res.end('{}');}
  let f=path.join(root,u.pathname==='/'?'index.html':u.pathname);
  try{const d=await readFile(f);res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(d);}catch{res.statusCode=404;res.end('nf');}
}).listen(Number(process.env.PORT)||8787,()=>console.log('up'));
