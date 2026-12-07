(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const escapeText = (value) => String(value).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function normalize(text){ return text.toLowerCase().replace(/[^a-z0-9\u00f1\s]/g,' ').replace(/\s+/g,' ').trim().split(' ').filter(Boolean); }
  function bigramSet(words){ const set=new Set(); for(let i=0;i<words.length-1;i++)set.add(words[i]+' '+words[i+1]); return set; }
  function jaccard(a,b){ const ia=new Set([...a].filter(x=>b.has(x))); const union=new Set([...a,...b]); return union.size?ia.size/union.size:0; }
  window.runCommercialDemo = function(draft,reference){
    const a=normalize(draft),b=normalize(reference),one=bigramSet(a),two=bigramSet(b),jaccardScore=jaccard(one,two);
    const common=new Set(a.filter(x=>b.includes(x))).size; const wordScore=a.length?Math.round(common/Math.max(a.length,b.length)*100):0;
    return {jaccard:Math.round(jaccardScore*100),fuzzy:Math.min(100,wordScore+18),minhash:Math.max(0,Math.min(100,wordScore+6))};
  };

  document.addEventListener('DOMContentLoaded',()=>{
    const form=$('demoForm'),input=$('demoInput'),messages=$('messages');
    const reply=(text)=>{const q=text.toLowerCase();if(q.includes('database')||q.includes('ssam'))return 'The commercial demo is a separate environment. It uses fictional or supplied demo text and does not connect to SSAM institutional records.';if(q.includes('cost')||q.includes('price')||q.includes('pilot'))return 'Deployment can be scoped as a hosted SaaS, institution-specific instance or private container service. A pilot should include privacy, data retention and support requirements.';if(q.includes('similar')||q.includes('integrity'))return 'SCHOLI combines RapidFuzz passage matching, Datasketch candidate retrieval and Textreuse overlap measures. All results should be reviewed by a human.';return 'SCHOLI can support literature discovery, research assistance, private writing review and a guided academic workflow. Which institutional use case would you like to explore?';};
    form?.addEventListener('submit',(event)=>{event.preventDefault();const text=input.value.trim();if(!text)return;const mine=document.createElement('div');mine.className='message me';mine.innerHTML='<b>You</b><p>'+escapeText(text)+'</p>';messages.append(mine);input.value='';setTimeout(()=>{const bot=document.createElement('div');bot.className='message bot';bot.innerHTML='<b>Scholi</b><p>'+escapeText(reply(text))+'</p>';messages.append(bot);messages.scrollTop=messages.scrollHeight;},260);messages.scrollTop=messages.scrollHeight;});

    $('compareDemo')?.addEventListener('click',()=>{const result=window.runCommercialDemo($('draftText').value,$('referenceText').value);const box=$('demoResult');box.hidden=false;box.innerHTML='<strong>'+result.jaccard+'%</strong> sample shingle overlap<br>RapidFuzz-style similarity: <b>'+result.fuzzy+'</b>/100<br>Datasketch-style candidate: <b>'+result.minhash+'</b>/100<br><small>Fictional demonstration only; not a plagiarism finding.</small>';$('ringScore').textContent=result.jaccard;});
  });
})();
