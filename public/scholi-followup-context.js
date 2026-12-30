/* Generated from shared follow-up rules. */
(function(root){
function questionLanguage(q){
 const requested=q.match(/\b(?:in|sa)(?: wikang)? (english|taglish|filipino|tagalog)\b/i)?.[1]?.toLowerCase();
 const mixed=/\b(?:paki[- ]?explain|explain mo|how (?:ba|po)|ano (?:yung|ang) difference|give (?:me )?an example naman|paano (?:mag|i)[- ]?compute)\b/i.test(q);
 const filipino=/\b(?:ipaliwanag|ano ang|paano|bakit|ilan(?:g)?|magkano|ihambing|halimbawa nito|gawing talahanayan|isa pang halimbawa|magbigay ng halimbawa)\b/i.test(q);
 return requested==='tagalog'?'filipino':requested||(mixed?'taglish':filipino?'filipino':null);
}

/** Explicit contextual requests, not standalone questions about a new subject. */
function contextualFollowUp(text){
 const q=String(text||'').trim().replace(/[.!?]+$/,'');
 // Short references to a person or prior explanation can span several turns.
 if(/^(?:(?:and|but|so)\s+)?(?:(?:what|how) about|(?:tell me|explain|describe|list|give me)(?: more)?(?: about)?|(?:what|why|when|where|how|which|who)(?:\s+(?:else|much|many|old|long|exactly))?(?:\s+(?:is|are|was|were|did|does|do|can|could|has|have|had|would|should|will))?|did|does|is|was|can|could)\s+(?:he|she|him|her|his|their|they|them|its|it|this|that|those|these)\b/i.test(q))return true;
 if(/^(?:his|her|its|their)\s+(?:life|work|books?|contributions?|purpose|effects?|importance|meaning|history)\b|^(?:sino|kailan|saan|paano|bakit|ano)\b.{0,30}\b(?:siya|niya|kaniya|kanya|kaniyang|kanyang|ito|nito)\b|^(?:and )?(?:what else|why is that|go on|more details|another example|elaborate further|can you elaborate|explain further|go deeper|continue please)$/i.test(q))return true;
 return /^(?:paki[- ]?explain (?:ito|iyan|naman)|explain mo (?:ito|iyan)|(?:isa pang |magbigay ng )?halimbawa(?: pa| nito)?|give (?:me )?an example naman|(?:in|sa) (?:english|taglish|filipino|tagalog)|(?:make it |explain it )(?:shorter|simpler|for grade \d+)|show (?:it|that) (?:as|in) a table|gawing talahanayan)$/i.test(q)
 || /^(?:why|how|examples?|more|tell me more|elaborate|continue|references?|sources?|citations?|rrl|supporting evidence|bakit|paano|halimbawa|sanggunian)$/i.test(q)
 || /^(?:please\s+)?(?:(?:can|could|would) you\s+)?(?:give|show|provide|add|make|draw|create|list|explain|cite)\s+(?:me\s+)?(?:some\s+|a\s+|an\s+|the\s+)?(?:more\s+|simple\s+|supporting\s+|related\s+|practical\s+)*(?:examples?|references?|sources?|citations?|research studies|evidence|diagram|concept map|mind map|flowchart|summary table|table|photos?|photographs?|pictures?|images?|maps?|charts?)(?:\s+(?:of|for|about|on)\s+(?:it|this|that|them|the topic))?$/i.test(q)
 || /^(?:please\s+)?(?:explain|describe|summari[sz]e|simplify|elaborate on|tell me more about)\s+(?:it|this|that|them|the topic)\b/i.test(q)
 || /^(?:what|why|how|when|where|which|who)\s+(?:(?:is|are|was|were|do|does|did|can|could|would|should|has|have|will)\s+)?(?:it|this|that|they|them|its|their|these|those|the two)\b/i.test(q)
 || /^(?:bakit|paano|ano ang|ipaliwanag)\s+(?:ito|iyon|nito|niyon|iyan|mga halimbawa nito)\b/i.test(q)
 || /^(?:in simpler terms|simpler|simplify|in more detail|mas simple|sa madaling salita)$/i.test(q)
 // Bare or elliptical follow-ups: "where?", "and at night?", "what about in cacti?"
 || /^(?:what|who|when|where|which|sino|saan|kailan)$/i.test(q)
 || /^(?:and|what about|how about)\s+(?:in|on|at|during|for|with|without|if|after|before)\s+\S+(?:\s+\S+){0,4}$/i.test(q)
 || /^(?:sino|saan|kailan|bakit|paano)\s+(?:ito|iyon|iyan|siya|sila)(?:\s+\S+){0,3}$/i.test(q)
 || /^(?:give|show|answer|explain)\s+(?:me\s+)?(?:the\s+)?(?:5\s*)?wh[- ]?(?:and h\s+)?questions?(?:\s+(?:about|for|of)\s+(?:it|this|that))?$/i.test(q);
}
// Bound only the model's working copy. The visible transcript stays intact.
function sessionWindow(messages){
 if(messages.length<=16)return messages;
 const recent=messages.slice(-14);
 const explicit=m=>m.role==='user'&&!contextualFollowUp(m.content);
 if(!recent.some(explicit)){
  for(let i=messages.length-15;i>=0;i--){
   if(explicit(messages[i])&&messages[i+1]?.role==='assistant')
    return [messages[i],messages[i+1],...recent];
  }
 }
 return messages.slice(-16);
}

function contextualMessages(messages,reviewedTopic,question){
 // Only a public reviewed lesson title is carried from the local session.
 // Never send the local answer, saved metadata or private documents.
 // Keep the latest explicit topic and its reply across short follow-ups.
 // Keep four short exchanges, shrinking older excerpts only when necessary.
 if(!reviewedTopic&&contextualFollowUp(question)){
  const prior=messages.slice(0,-1);
  let i=prior.length-1;
  while(i>=0&&(prior[i].role!=='user'||contextualFollowUp(prior[i].content)))i--;
  if(i>=0){
   const turns=prior.slice(i);
   const selected=turns.length>8?[...turns.slice(0,2),...turns.slice(-6)]:turns;
   const kept=selected.map(m=>({role:m.role,content:String(m.content).slice(0,m.role==='user'?650:1100)}));
   // Leave headroom under the server's 1,500 estimated history tokens.
   let excess=kept.reduce((n,m)=>n+m.content.length,0)-5600;
   for(let j=2;j<kept.length-2&&excess>0;j++){
    const m=kept[j],cut=Math.min(excess,Math.max(0,m.content.length-320));
    if(cut){m.content=m.content.slice(0,-cut).replace(/[\uD800-\uDBFF]$/,'');excess-=cut}
   }
   return [...kept,...messages.slice(-1)];
  }
 }
 return reviewedTopic
  ? [...(contextualFollowUp(question)?[{role:'user',content:String(reviewedTopic).slice(0,140)}]:[]),...messages.slice(-1)]
  : messages.slice(-8);
}

root.ScholiFollowupContext={contextualFollowUp,contextualMessages,questionLanguage,sessionWindow};
})(typeof window==="undefined"?globalThis:window);
