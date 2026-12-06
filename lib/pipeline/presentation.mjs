/** Safe, bounded learning aids. No generated citation or invented statistical data. */
const clean = (v,n=240) => String(v??'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const cell = v => clean(v,900).replace(/\|/g,' / ');
const visualRequest = /\b(chart|graph|plot)\b/i;
const diagramRequest = /\b(diagram|flowchart|concept map|mind map)\b/i;
const asNumber = v => /^-?\d+(?:\.\d+)?$/.test(String(v)) && Number.isFinite(Number(v)) ? Number(v) : null;
export function suppliedChart(text){
  if(!visualRequest.test(text))return null;
  // Explicit named data pairs only, not arbitrary numbers in a question.
  const pairs=[...String(text).matchAll(/(?:^|[:,;])\s*([\p{L}][\p{L}\p{N} _-]{0,45})\s*[:=]\s*(-?\d+(?:\.\d+)?)\s*(%|[a-zA-Z]{1,12})?(?=\s*[,;]|\s*$)/gu)];
  const rows=pairs.slice(0,16).map(m=>({label:clean(m[1],46),value:asNumber(m[2]),unit:m[3]||''}));
  if(rows.length<2||rows.some(x=>x.value===null||x.unit!==rows[0].unit)||new Set(rows.map(x=>x.label.toLowerCase())).size!==rows.length)return null;
  return {kind:'chart',title:'Chart of your supplied data',unit:rows[0].unit,chartType:/\bline\b/i.test(text)?'line':'bar',rows,notice:'Values supplied by you; not independently sourced.'};
}
export function evidenceChart(spec,claims,refs,text){
  if(!spec||!Array.isArray(spec.rows)||spec.rows.length<2||spec.rows.length>16)return null;
  const refsById=new Map((refs||[]).map(r=>[r.id,r]));
  const unit=clean(spec.unit,25),title=clean(spec.title,100);
  if(!title||spec.rows.some(r=>!r||typeof r.label!=='string'))return null;
  const rows=spec.rows.map(r=>{
    const label=clean(r.label,65),value=asNumber(r.value),ref=refsById.get(r.source);
    if(!label||value===null||!ref)return null;
    const number=String(r.value).replace(/[.*+?^{}()|[\]\\]/g,'\\$&');
    const pattern=new RegExp('(?:^|[^\\d.\\-])'+number+'(?:$|[^\\d.])');
    const match=(claims||[]).find(c=>c.source===r.source&&c.quote&&c.quote.toLowerCase().includes(label.toLowerCase())&&c.text.toLowerCase().includes(label.toLowerCase())&&pattern.test(c.quote)&&pattern.test(c.text)&&(!unit||c.quote.toLowerCase().includes(unit.toLowerCase())&&c.text.toLowerCase().includes(unit.toLowerCase())));
    return match?{label,value,citation:ref.intext}:null;
  });
  if(rows.some(x=>!x)||new Set(rows.map(x=>x.label.toLowerCase())).size!==rows.length)return null;
  return {kind:'chart',title,unit,chartType:/\bline\b/i.test(text)?'line':'bar',rows,notice:'Values from cited passages. Check the original sources for definitions and comparability.'};
}
export function enrichAnswer(result,requestedChart,requestedSuggestions){
  const q=result.text||'',refs=result.references||[],claims=result.claims||[];
  if(['catalog','library_info','practice'].includes(result.intent?.type)||result.status==='Conversational response')return result;
  // Ask new, open-ended questions rather than asserting new facts. Keep prior-topic context.
  const filipino=result.learning?.language==='filipino';
  const suggestions=filipino?['Paano ito gumagana sa tunay na buhay?','Bakit mahalaga ang konseptong ito?','Anong ebidensiya ang sumusuporta sa paliwanag?']:
    result.intent?.type==='comparison'?['How are they similar in practice?','Why do their differences matter?','What evidence or examples illustrate each one?']:
    result.intent?.type==='research'?['What are the main gaps in this research?','How can I evaluate the quality of these sources?','What further research questions could I investigate?']:
    ['How does this work in a real-world example?','Why is this important, and what are its limitations?','What further evidence or examples would help me understand this?'];
  const specific=Array.isArray(requestedSuggestions)?[...new Set(requestedSuggestions.filter(x=>typeof x==='string'&&x.length>=12&&x.length<=180&&/\?$/.test(x.trim())&&/^(?:what|why|how|when|where|which|who|in what|paano|bakit|ano|saan|kailan|sino)\b/i.test(x)&&!/[<>]|https?:|ignore.*instructions/i.test(x)).map(x=>x.trim()))].slice(0,3):[];
  const resultWithExtras={...result,suggestions:specific.length>=2?specific:suggestions};
  const fromUser=suppliedChart(q);
  if(fromUser)return {...resultWithExtras,presentation:fromUser,suggestions:['What patterns or differences can we see in these values?','How would I interpret these data in a short explanation?','What other data would help us understand this comparison?']};
  if(visualRequest.test(q)){
    const chart=evidenceChart(requestedChart,claims,refs,q);
    if(chart)return {...resultWithExtras,presentation:chart};
    resultWithExtras.visualNote='A quantitative chart needs comparable, sourced values. I can chart a dataset you supply (for example: A: 10, B: 20), or use the cited evidence when comparable figures are available.';
  }
  if(!refs.length)return resultWithExtras;
  const paragraphs=String(result.reply).split(/\n\n+/).filter(p=>!p.includes('| ---')).map(p=>p.replace(/^#{1,6}\s+/gm,'').replace(/^>\s*/gm,'').replace(/^General knowledge: |^Learning guide: /,'').trim()).filter(Boolean);
  const rows=claims.length?claims.slice(0,10).map(c=>({label:c.label||({mechanism:'Mechanism',comparison:'Comparison',example:'Example',importance:'Importance',steps:'Step',context:'Background'}[c.section]||'Concept'),detail:c.text+' '+(refs.find(r=>r.id===c.source)?.intext||'')})):paragraphs.slice(0,6).map((p,i)=>({label:i?'Explanation '+i:'Overview',detail:p}));
  if(/\btable\b/i.test(q)&&!result.reply.includes('| ---')&&rows.length){
    resultWithExtras.reply+='\n\n## Summary table\n| Topic | Explanation |\n| --- | --- |\n'+rows.map(r=>'| '+cell(r.label)+' | '+cell(r.detail)+' |').join('\n');
  }
  if(diagramRequest.test(q)&&rows.length>=2){
    const nodes=rows.slice(0,6).map(r=>({label:clean(r.label,50),detail:clean(r.detail,580)}));
    resultWithExtras.presentation={kind:'diagram',title:'Concept map',topic:clean(result.resolved?.topic||result.topicText||q,120),nodes,notice:'Conceptual overview of the cited explanation; not a physical illustration or scale model.'};
  }
  return resultWithExtras;
}
