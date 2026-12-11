/* Public reviewed learning notes only. No network, storage, or AI provider. */
(function(root){
  'use strict';
  const normalize=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const stop=new Set('a an the of in on to for and or is are what how why explain describe define tell me about ang ng mga ano sa'.split(' '));
  const tokens=value=>normalize(value).split(' ').filter(t=>t.length>1&&!stop.has(t));
  function createIndex(lessons){
    const aliases=new Map(), postings=new Map(), docs=new Map();
    for(const lesson of lessons){
      if(!lesson?.id||!lesson.text||!lesson.source?.reference||!/^https:\/\//i.test(lesson.source.url||'')||docs.has(lesson.id))continue;
      docs.set(lesson.id,lesson);
      for(const alias of lesson.aliases||[]){
        const key=normalize(alias);if(!key)continue;
        if(!aliases.has(key))aliases.set(key,lesson.id);
        else if(aliases.get(key)!==lesson.id)aliases.set(key,null);
      }
      const counts=new Map();
      for(const [value,weight] of [[lesson.title,4],[(lesson.aliases||[]).join(' '),3],[lesson.text,1]]){
        for(const token of tokens(value))counts.set(token,(counts.get(token)||0)+weight);
      }
      for(const [token,count] of counts){
        if(!postings.has(token))postings.set(token,new Map());
        postings.get(token).set(lesson.id,count);
      }
    }
    function exact(query){return docs.get(aliases.get(normalize(query)))||null;}
    function related(query,limit=3){
      const terms=[...new Set(tokens(String(query||'').slice(0,1000)))];
      if(!terms.length)return [];
      const scores=new Map();
      for(const token of terms){
        const matches=postings.get(token);if(!matches)continue;
        const idf=Math.log(1+docs.size/matches.size);
        for(const [id,tf] of matches){
          const entry=scores.get(id)||{score:0,matched:0};
          entry.score+=(1+Math.log(tf))*idf;entry.matched++;scores.set(id,entry);
        }
      }
      return [...scores].filter(([,s])=>s.matched>=Math.max(1,Math.ceil(terms.length*0.6)))
        .sort((a,b)=>b[1].score-a[1].score||a[0].localeCompare(b[0]))
        .slice(0,Math.max(0,Math.min(10,Number.isFinite(limit)?limit:3)))
        .map(([id])=>docs.get(id));
    }
    return {exact,related,size:docs.size};
  }
  root.ScholiLocalKnowledge={createIndex};
})(window);
