/* Heavy text comparison off the main thread. Receives sentences, returns index pairs. Cancelled by terminate(). */
const STOP=new Set('the and for that with this from are was were has have had not but they their its can will also which these those into than then such been being more most may about between our your other some each used using study ang mga ito para nang kung'.split(' '));
const words=t=>(t.toLowerCase().match(/[a-zñ]{3,}/g)||[]).filter(w=>!STOP.has(w)),stem=w=>w.replace(/(ing|ed|es|s)$/,'');
onmessage=({data:{task,list}})=>{const out=[];
 if(task==='sim'){const sh=list.map(x=>{const w=words(x.s);return new Set(w.slice(0,-2).map((_,i)=>w.slice(i,i+3).join(' ')))});
  for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){if(list[i].di===list[j].di||sh[i].size<2||sh[j].size<2)continue;let k=0;sh[i].forEach(g=>sh[j].has(g)&&k++);const v=k/(sh[i].size+sh[j].size-k);if(v>=.5)out.push([i,j,v])}}
 else{const L=list.map(x=>({t:new Set(words(x.s).map(stem)),neg:/\b(not|no|never|cannot|without|hindi|walang)\b|n't/i.test(x.s),num:new Set(x.s.match(/\d+(\.\d+)?/g)||[])}));
  for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];let k=0;a.t.forEach(w=>b.t.has(w)&&k++);if(k<3||k/(a.t.size+b.t.size-k)<.35)continue;
   const nums=a.num.size&&b.num.size&&![...a.num].some(n=>b.num.has(n));if(a.neg!==b.neg)out.push([i,j,'one sentence is negated']);else if(nums)out.push([i,j,'different numbers'])}}
 postMessage(out)};
