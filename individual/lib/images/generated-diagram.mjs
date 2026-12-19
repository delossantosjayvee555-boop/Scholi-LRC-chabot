/** Render bounded AI-suggested content in our own static, accessible diagram layout.
 * Model output is plain data only; it cannot supply SVG, HTML, URLs or styles.
 */
import {parseJson} from '../references.mjs';
const clean=(s,n)=>typeof s==='string'?s.replace(/[\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n):'';
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function wrap(s,max){
 const lines=[];let line='';
 for(const word of s.split(' ')){if(word.length>max)return null;if(line.length+word.length+1>max){lines.push(line);line=word;}else line+=(line?' ':'')+word;}
 if(line)lines.push(line);return lines;
}
export function renderGeneratedDiagram(raw){
 let data;try{data=parseJson(raw);}catch{return null;}
 if(!data||typeof data!=='object'||!Array.isArray(data.items)||data.items.length<2||data.items.length>6)return null;
 const title=clean(data.title,65),titleLines=wrap(title,43);
 const layout=['flow','cycle','groups'].includes(data.layout)?data.layout:'groups';
 const items=data.items.map(x=>({label:wrap(clean(x?.label,45),23),detail:wrap(clean(x?.detail,100),26)}));
 if(!titleLines?.length||items.some(x=>!x.label?.length||!x.detail?.length||x.label.length>2||x.detail.length>4))return null;
 // Flow/cycle follows a numbered reading order; groups has no implied sequence.
 const columns=items.length===2?2:3,rows=Math.ceil(items.length/columns),w=990,h=155+rows*253;
 const tx=(x,y,value,size,weight=400,color='#153047')=>'<text x="'+x+'" y="'+y+'" font-family="Arial,sans-serif" font-size="'+size+'" font-weight="'+weight+'" text-anchor="middle" fill="'+color+'">'+esc(value)+'</text>';
 let svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'"><title>'+esc(title)+'</title><rect width="'+w+'" height="'+h+'" rx="20" fill="#f8fbff"/>';
 titleLines.forEach((t,i)=>svg+=tx(w/2,42+i*33,t,31,700));
 const colors=['#e8f1ff','#e0f2e6','#fff2cb','#f1e5ff','#dff1f7','#ffe9df'];
 items.forEach((it,i)=>{
  const col=i%columns,row=Math.floor(i/columns),cardW=columns===2?424:290,x=columns===2?50+col*466:26+col*324,y=105+row*253,cx=x+cardW/2;
  svg+='<rect x="'+x+'" y="'+y+'" width="'+cardW+'" height="219" rx="18" fill="'+colors[i]+'" stroke="#557286" stroke-width="2"/>';
  if(layout!=='groups'){svg+='<circle cx="'+(x+26)+'" cy="'+(y+24)+'" r="16" fill="#28556d"/>'+tx(x+26,y+30,String(i+1),18,700,'#fff');}
  it.label.forEach((line,j)=>svg+=tx(cx,y+56+j*26,line,21,700));
  it.detail.forEach((line,j)=>svg+=tx(cx,y+117+j*23,line,18));
 });
 svg+=tx(w/2,h-20,layout==='cycle'?'Follow the numbered steps; the cycle repeats.':layout==='flow'?'Follow the numbered steps.':'Related ideas shown together.',18,400,'#526477')+'</svg>';
 return svg;
}
