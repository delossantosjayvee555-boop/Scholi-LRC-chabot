function parse(raw){
 const tokens=String(raw).trim().split(/\s*,\s*|\s+/);
 if(tokens.length<2||tokens.length>10000||tokens.some(t=>!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(t)||Math.abs(Number(t))>1e12))
   throw Error('Enter 2–10,000 decimal values per series, up to ±10¹². Check missing values and separators.');
 return tokens.map(Number);
}
function describe(x){
 const n=x.length, sorted=[...x].sort((a,b)=>a-b);
 const offset=x[0],center=x.reduce((s,v)=>s+(v-offset)/n,0);
 const residual=x.map(v=>v-offset-center);
 const ss=residual.reduce((s,v)=>s+v*v,0);
 return {n,mean:offset+center,median:(sorted[Math.floor(n/2)]+sorted[Math.floor((n-1)/2)])/2,
   min:sorted[0],max:sorted[n-1],sd:Math.sqrt(ss/(n-1)),residual,ss};
}
export function statistics(raw,paired=''){
 const x=describe(parse(raw));
 if(!paired.trim())return {x};
 const y=describe(parse(paired));
 if(x.n!==y.n||x.n<3)throw Error('Enter at least three matched pairs in the same order.');
 if(!x.ss||!y.ss)throw Error('Pearson correlation requires variation in both series.');
 const r=x.residual.reduce((s,v,i)=>s+v*y.residual[i],0)/Math.sqrt(x.ss)/Math.sqrt(y.ss);
 if(!Number.isFinite(r))throw Error('Rescale the measurements and try again.');
 return {x,y,r:Math.max(-1,Math.min(1,r))};
}
const form=globalThis.document?.getElementById('sampleStats');
if(form)form.onsubmit=e=>{
 e.preventDefault();
 const out=form.querySelector('output');
 const fmt=n=>Number(n.toPrecision(6));
 const summary=a=>'n = '+a.n+' · mean '+fmt(a.mean)+' · median '+fmt(a.median)+' · sample SD '+fmt(a.sd)+' · min–max '+fmt(a.min)+' to '+fmt(a.max);
 try{
  const {x,y,r}=statistics(form.elements.series.value,form.elements.paired.value);
  out.textContent='X — '+summary(x)+'\nSample SD describes spread around the mean using n − 1. Inspect outliers and compare the median for skewed data.'+
   (y?'\nY — '+summary(y)+'\nPearson r = '+fmt(r)+' ('+(Math.abs(r)<1e-12?'near-zero':r>0?'positive':'negative')+' linear association in this sample). Check a scatterplot for curvature and outliers. This does not establish causation or statistical significance.':'');
 }catch(error){out.textContent=error.message;}
};
