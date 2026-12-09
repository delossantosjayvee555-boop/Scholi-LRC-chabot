/* Builds one MARC 21 (ISO 2709, UTF-8) record from [tag,value] and [tag,indicators,[[code,value]]] fields. */
function toMarc(fields){
  const enc=new TextEncoder(),clean=s=>String(s).replace(/[\x1d\x1e\x1f]/g,' ');
  const parts=[...fields].sort((a,b)=>a[0].localeCompare(b[0])).map(f=>[f[0],enc.encode((f.length===2?clean(f[1]):f[1]+f[2].map(([c,v])=>'\x1f'+c+clean(v)).join(''))+'\x1e')]);
  let at=0,dir='';for(const [t,b] of parts){dir+=t+String(b.length).padStart(4,'0')+String(at).padStart(5,'0');at+=b.length;}
  const base=24+dir.length+1,len=base+at+1;
  const head=enc.encode(String(len).padStart(5,'0')+'nam a22'+String(base).padStart(5,'0')+'   4500'+dir+'\x1e');
  const out=new Uint8Array(len);out.set(head);let p=head.length;for(const [,b] of parts){out.set(b,p);p+=b.length;}out[p]=0x1d;return out;
}
if(typeof module!=='undefined')module.exports=toMarc;
