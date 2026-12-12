import {cards, defaults} from './library-data.mjs';
const normalize=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const byId=new Map(cards.map(c=>[c.id,c]));
const phrases=new Map();
for(const card of cards) for(const phrase of [...card.q,card.lab].filter(Boolean)){
  const key=normalize(phrase);
  if(!phrases.has(key))phrases.set(key,card.id);
}
const rules=[
 ['A1',/\b(?:tell me about|what is) (?:our |the )?(?:gs |grade school )?(?:library|lrc)$/],
 ['A4',/\b(?:library|lrc) (?:staff|personnel|team)$/],
 ['F5',/\b(?:online catalog|library link|catalog website|destiny website)\b/],
 ['F5',/\b(?:follet+t? destiny|follet+t? library manager|destiny (?:library|manager|catalog|link|system|opac)|opac|online library catalog|library catalog link|(?:link|open|access|login|url|use) (?:to |for )?(?:the )?destiny)\b|^destiny$/],
 ['B6',/\b(?:library|lrc|aklatan)\b.*\b(?:open|closed|bukas|sarado)\b.*\b(?:today|now|ngayon)\b/],
 ['B1',/\b(?:library|lrc|aklatan)\b.*\b(?:hours|open|close|closes|schedule|oras|bukas)\b|\b(?:hours|opening time|closing time|oras)\b.*\b(?:library|lrc|aklatan)\b/],
 ['B3',/\b(?:where is|location of|saan ang) (?:the |our |gs )*(?:library|lrc|aklatan)\b|^library location$/],
 ['B4',/\b(?:library|librarian|lrc)\b.*\b(?:email|contact)\b|\b(?:email|contact)\b.*\b(?:library|librarian|lrc)\b/],
 ['C5',/\b(?:late|overdue)\b.*\b(?:returns?|books?|fees?|fines?)\b|\b(?:fine|penalty|multa)\b.*\b(?:late|overdue|books?|libro)\b/],
 ['C6',/\b(?:lost|lose|nawala)\b.*\b(?:book|libro|aklat)\b/],
 ['C11',/\b(?:renew|renewal|how long|loan period)\b.*\b(?:books?|loan|borrow|library)\b|^loan period$/],
 ['C1',/\b(?:how many|maximum|limit|ilang|ilan)\b.*\b(?:borrow|hiram|hiramin|mahiram|humiram)\b|\bborrowing (?:rules|policy|limits?)\b/],
 ['C2',/\b(?:when|what time|kailan)\b.*\b(?:borrow|humiram)\b/],
 ['C3',/\b(?:how (?:do i|can i|to)|paano)\b.*\b(?:borrow|humiram)\b.*\b(?:books?|libro|aklat)\b/],
 ['C4',/\b(?:how|when|where)\b.*\breturn\b.*\bbooks?\b/],
 ['D1',/\bhow (?:do i|can i|to) (?:find|locate|search for) (?:a |the )?book$/],
 ['H1',/\breserve (?:a |the )?library(?: section| room)?$/],
 ['A2',/\b(?:library|lrc) services\b/]
];
export function guide(text,audience='learner',settings={},previous=''){
 const q=normalize(text);
 if(!q||q.length>220||/^\s*(?:\/|(?:search|find|hanap)\s*:)/i.test(text))return null;
 const allowed=c=>c?.aud.includes(audience||'learner');
 if(/^(?:please )?(?:(?:show|give|list)(?: me)? )?(?:all )?(?:the )?library (?:related )?(?:help|questions|topics|faqs|guide)$/.test(q)){
   const directory=cards.filter(allowed).map(c=>({category:c.cat,label:c.lab||c.q[0],q:c.q[0]}));
   return {guideId:'directory',category:'Library guide',intent:'library_info',reply:'Choose a topic and select a question to see the library’s answer.',directory};
 }
 let id=phrases.get(q)||phrases.get(q.replace(/^(?:please |can you |could you )/,'').replace(/ please$/,''));
 if(!id && /\b(?:scholarly|research papers?|literature review|peer reviewed|python|javascript)\b/.test(q))return null;
 if(!id && /^(?:what about |how about )?(?:grade |g)[1-6]$/.test(q)&&/borrowing limits/i.test(previous))id='C1';
 id ||= rules.find(([,re])=>re.test(q))?.[0];
 const card=byId.get(id);
 if(!allowed(card))return null;
 const cfg={...defaults,...settings};
 const vars={hours:(cfg.hours||[]).map(h=>'- '+h.days+' • '+h.time).join('\n'),email:cfg.email,location:cfg.location,
   status:cfg.status?.text?cfg.status.text+'\n':'',phoneline:cfg.phone?' Phone: '+cfg.phone:'',
   notices:'\nCheck the library announcements for schedule changes.',announce:'Check announcements for temporary closures.\n'};
 let answer=id==='B5'&&cfg.phone?'Library phone: '+cfg.phone:card.a;
 if(id==='B2')answer='Regular library hours\n{{hours}}\nSunday hours are not listed.{{notices}}';
 if(id==='C1')answer='Borrowing limits per person at one time\n- Grade 1 • 1 book\n- Grade 2 • 2 books\n- Grades 3–6 • 5 books\n- Teachers and employees • No limit\nFor Nursery and Kinder, please ask the librarian.';
 if(id==='C1'&&/rules|policy/.test(q))answer+='\n\n'+byId.get('C2').a+' '+byId.get('C5').a;
 const reply=[answer,...(card.steps||[]).map((s,i)=>(i+1)+'. '+s)].join('\n').replace(/{{(\w+)}}/g,(_,k)=>vars[k]||'');
 return {reply,intent:'library_info',category:card.cat,guideId:id,book:['F5','D1','F1','D14','D6','A9'].includes(id),
   sources:[card.src||'LRC service schedule'],chips:(card.fu||[]).map(k=>byId.get(k)).filter(allowed).slice(0,3).map(c=>({label:c.lab||c.q[0],q:c.q[0]}))};
}
