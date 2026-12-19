/* Generated from shared presentation rules. */
(function(root){
/** Safe, bounded learning aids. No generated citation or invented statistical data. */
const clean = (v,n=240) => String(v??'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
const cell = v => clean(v,900).replace(/\|/g,' / ');
const visualRequest = /\b(chart|graph|plot)\b/i;
const diagramRequest = /\b(diagram|flowchart|concept map|mind map)\b/i;
const asNumber = v => /^-?\d+(?:\.\d+)?$/.test(String(v)) && Number.isFinite(Number(v)) ? Number(v) : null;
function suppliedChart(text){
  if(!visualRequest.test(text))return null;
  // Explicit named data pairs only, not arbitrary numbers in a question.
  const pairs=[...String(text).matchAll(/(?:^|[:,;])\s*([\p{L}][\p{L}\p{N} _-]{0,45})\s*[:=]\s*(-?\d+(?:\.\d+)?)\s*(%|[a-zA-Z]{1,12})?(?=\s*[,;]|\s*$)/gu)];
  if(pairs.length>16)return null;
  const rows=pairs.slice(0,16).map(m=>({label:clean(m[1],46),value:asNumber(m[2]),unit:m[3]||''}));
  if(rows.length<2||rows.some(x=>x.value===null||x.unit!==rows[0].unit)||new Set(rows.map(x=>x.label.toLowerCase())).size!==rows.length)return null;
  const values=rows.map(r=>r.value);
  const low=Math.min(...values),high=Math.max(...values);
  const names=value=>rows.filter(r=>r.value===value).map(r=>r.label).join(', ');
  const suffix=rows[0].unit?' '+rows[0].unit:'';
  const spread=Number((high-low).toPrecision(12));
  const summary=low===high?'All '+rows.length+' values are equal at '+low+suffix+'.':
    'Highest value — '+names(high)+' ('+high+suffix+'). Lowest value — '+names(low)+' ('+low+suffix+'). '+
    'The difference is '+spread+(suffix===' %'?' percentage points':suffix)+'.';
  if(!Number.isFinite(spread))return null;
  return {kind:'chart',summary,title:'Chart of your supplied data',unit:rows[0].unit,chartType:/\bline\b/i.test(text)?'line':'bar',rows,notice:'Values supplied by you; not independently sourced.'};
}
function evidenceChart(spec,claims,refs,text){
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
function enrichAnswer(result,requestedChart,requestedSuggestions){
  const q=result.text||'',refs=result.references||[],claims=result.claims||[];
  if(['catalog','library_info','practice'].includes(result.intent?.type)||result.status==='Conversational response')return result;
  // Ask new, open-ended questions rather than asserting new facts. Keep prior-topic context.
  const filipino=['filipino','taglish'].includes(result.learning?.language);
  const topic=clean(result.resolved?.topic||result.topicLabel||result.lessonTitle||result.topicText||q,100)
    .replace(/^(?:please |can you )?(?:what (?:is|are)|define|explain|describe|tell me about|what causes|how (?:does|do)|why (?:does|do|is|are)|find (?:research )?papers on|ano ang|ipaliwanag ang)\s+/i,'')
    .replace(/\s+(?:with|and show|in a|in detail|in simple terms)\b.*$/i,'').replace(/[?!.]+$/,'').trim();
  const suggestions=topic?(filipino?['Paano nauugnay ang '+topic+' sa pang-araw-araw na buhay?','Ano ang mga halimbawa ng '+topic+'?','Anong sanggunian ang nagpapaliwanag sa '+topic+'?']:
    result.intent?.type==='comparison'?['What are the similarities in '+topic+'?','What are practical examples of '+topic+'?','What evidence explains the differences in '+topic+'?']:
    result.intent?.type==='research'?['What methods have researchers used to study '+topic+'?','What limitations are reported in research on '+topic+'?','What Philippine studies examine '+topic+'?']:
    ['What are practical examples of '+topic+'?','What are the key principles behind '+topic+'?','What sources explain '+topic+' in more detail?']):[];
  const specific=Array.isArray(requestedSuggestions)?[...new Set(requestedSuggestions.filter(x=>typeof x==='string'&&x.length>=12&&x.length<=180&&/\?$/.test(x.trim())&&/^(?:what|why|how|when|where|which|who|in what|paano|bakit|ano|saan|kailan|sino)\b/i.test(x)&&!/[<>]|https?:|ignore.*instructions/i.test(x)).map(x=>x.trim()))].slice(0,3):[];
  const asked=new Set([q,...(result.history||[]).filter(m=>m.role==='user').map(m=>m.content)].map(v=>String(v).toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()));
  const terms=v=>v.toLowerCase().match(/[\p{L}]{4,}/gu)?.filter(w=>!['what','when','where','which','would','could','this','that','about','have','with','from','does','explain','example','examples','paano','bakit'].includes(w))||[];
  const relevant=new Set(terms(topic+' '+result.reply));
  const useful=specific.filter(v=>terms(v).some(w=>relevant.has(w)));
  const resultWithExtras={...result,suggestions:(useful.length?useful:suggestions).filter(v=>!asked.has(v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()))};
  const closed=result.resolved?.resolved||result.intent?.type==='factual'||result.deviceTutor||/\b(?:calculation|calculated|kinalkula|nalutas|arithmetic|solved|unavailable|insufficient|no matching|math)\b/i.test(result.status)||/\b(?:just the answer|one sentence|no follow[- ]?ups?|answer only)\b/i.test(q)||/\?\s*$/.test(result.reply)||/[\d]\s*[-+*/÷×=]/.test(q);
  if(closed||!topic||topic.split(/\s+/).length>12)resultWithExtras.suggestions=[];
  else if(!useful.length)resultWithExtras.suggestions=resultWithExtras.suggestions.filter(s=>!(/examples?|halimbawa/i.test(s)&&/examples?|halimbawa/i.test(result.reply))&&!(/sources|sanggunian/i.test(s)&&refs.length)).slice(0,1);
  const fromUser=suppliedChart(q);
  if(fromUser)return {...resultWithExtras,presentation:fromUser,suggestions:[]};
  const chart=evidenceChart(requestedChart,claims,refs,q);
  if(chart)return {...resultWithExtras,presentation:chart};
  if(visualRequest.test(q)){
    resultWithExtras.visualNote='A quantitative chart needs comparable, sourced values. I can chart a dataset you supply (for example: A: 10, B: 20), or use the cited evidence when comparable figures are available.';
  }
  if(!refs.length)return resultWithExtras;
  const paragraphs=String(result.reply).split(/\n\n+/).filter(p=>!p.includes('| ---')).map(p=>p.replace(/^#{1,6}\s+/gm,'').replace(/^>\s*/gm,'').replace(/^General knowledge: |^Learning guide: /,'').trim()).filter(Boolean);
  const evidenceRows=claims.length?claims.slice(0,10).map(c=>({label:c.label||({mechanism:'Mechanism',comparison:'Comparison',example:'Example',importance:'Importance',steps:'Step',context:'Background',evidence:'Evidence',limitations:'Limitations',implications:'Implications'}[c.section]||'Concept'),detail:c.text+' '+(refs.find(r=>r.id===c.source)?.intext||'')})):paragraphs.filter(p=>!p.startsWith('Learning activity')).slice(0,6).map((p,i)=>({label:i?'Explanation '+i:'Overview',detail:p}));
  const rows=result.curatedOverview?[{label:'Foundational explanation',detail:clean(result.curatedOverview,580)},...evidenceRows]:evidenceRows;
  if((/\b(?:table|talahanayan)\b/i.test(q)||result.intent?.type==='comparison'&&claims.filter(c=>c.section==='comparison').length>=2)&&!result.reply.includes('| ---')&&rows.length){
    resultWithExtras.reply+=(filipino?'\n\n## Buod\n| Paksa | Paliwanag |':'\n\n## Summary table\n| Topic | Explanation |')+'\n| --- | --- |\n'+rows.map(r=>'| '+cell(r.label)+' | '+cell(r.detail)+' |').join('\n');
  }
  const steps=claims.filter(c=>c.section==='steps');
  const complex=claims.length>=5&&new Set(claims.map(c=>c.section).filter(Boolean)).size>=3&&claims.some(c=>['mechanism','steps','comparison'].includes(c.section));
  if(rows.length>=2&&(diagramRequest.test(q)||result.learning?.approach==='visual'||result.depth!=='simple'&&(complex||steps.length>=3||(result.visual?.needed&&claims.length>=3)))){
    const flow=steps.length>=2;
    const chosen=flow?steps.slice(0,6).map((c,i)=>({label:c.label||'Step '+(i+1),detail:c.text+' '+(refs.find(r=>r.id===c.source)?.intext||'')})):
      [...new Map(rows.map(r=>[r.label,r])).values()].slice(0,5);
    const visualRows=chosen.length>=2?chosen:rows.slice(0,4);
    const nodes=visualRows.map(r=>({label:clean(r.label,50),detail:clean(r.detail,580)}));
    resultWithExtras.presentation={kind:'diagram',layout:flow?'flow':'concept',title:flow?'Process at a glance':'Concept map',topic:clean(result.topicLabel||result.resolved?.topic||result.topicText||q,120),nodes,notice:flow?'Sequence of cited steps.':'Conceptual overview of the cited explanation; not a physical illustration or scale model.'};
  }
  return resultWithExtras;
}

root.ScholiPresentation={suppliedChart,enrichAnswer};
})(typeof window==="undefined"?globalThis:window);
