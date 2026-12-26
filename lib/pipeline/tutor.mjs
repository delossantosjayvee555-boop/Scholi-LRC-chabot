import {noteReference} from './academic-citations.mjs';
import {structuredReply} from './adaptive.mjs';

export function conversation(p){
  const t=p.text.toLowerCase().replace(/[.,!?…]+/g,' ').replace(/\s+/g,' ').trim();
  const prior=p.history.filter(m=>m.role==='user').at(-1)?.content;
  if(/^(?:hi|hello|hey|good morning|good afternoon|good evening)?\s*(?:scholi(?:nexus)? )?(?:how are you(?: doing)?(?: today)?|how s it going|what s up)$/.test(t))
    return 'Hi! I’m ready to help. How’s your day going?';
  if(/^(?:hello|hey|hi)(?: there)?(?: scholi(?:nexus)?)?$/.test(t))return 'Hi! What’s on your mind?';
  if(/^(?:can|could|will|would) you (?:please )?help me(?: please)?$|^i need help$/.test(t))
    return prior?'Of course. Which part are you stuck on?':'Of course. Tell me what you’re working on and where you got stuck.';
  if(/^(?:i(?: am|['’]m) |i feel )?(?:fine|good|great|okay|ok|doing well)(?: thanks| thank you)?$/.test(t)&&prior)return 'Glad to hear it. What would you like to talk about?';
  if(/^(?:i(?: am|['’]m)|i feel) (?:so |really )?(?:sad|upset|worried|stressed|overwhelmed|nervous)(?: today| right now)?$/.test(t))
    return 'That sounds hard. Would you like to talk about what happened, or work out one small thing you can do next?';
  if(/^(?:thank you|thanks|salamat)(?: so much| a lot| po| for your help| scholi)?$/.test(t))return t.startsWith('salamat')?'Walang anuman!':'You’re welcome!';
  if(/^(?:bye|goodbye|see you later|good night)$/.test(t))return 'See you next time!';
  if(/^(?:can we (?:chat|talk)|let['’]s (?:chat|talk))$/.test(t))return 'Sure. What would you like to talk about?';
}

export const applied=q=>/\b(?:what if|suppose|imagine|scenario|situation|case study|what should|how should|what can (?:i|we) do|help me (?:decide|solve|plan)|solve|calculate|work out|figure out|which option|my (?:team|friend|group|class|project|teacher)|i (?:feel|need|have|want|am struggling)|we (?:have|need|must|want)|trade[- ]?offs?|word problem|analy[sz]e this|step by step)\b/i.test(q)||/\d.*\d.*\b(?:how many|how much|find|what is|how far|how long)\b/i.test(q);
const n=x=>String(Number(x.toFixed(6)));
const worked=(answer,steps,check)=>structuredReply(answer,[{title:'Work it out',body:steps},{title:'Check',body:check}],'','Math');
export function wordProblem(q){
  const values=q.match(/\d+(?:\.\d+)?/g);
  if(values?.length!==2||/[-−]\d|\d,\d|\/\d/.test(q))return;
  const [a,b]=values.map(Number);
  if(![a,b].every(x=>x>0&&x<=1e7))return;
  const speed=q.match(/\b(\d+(?:\.\d+)?)\s*(km|kilometers?|kilometres?|miles?|meters?|metres?)\s+in\s+(\d+(?:\.\d+)?)\s*(hours?|minutes?|seconds?)\b/i);
  if(speed&&/\b(?:average speed|how fast|its speed|the speed)\b/i.test(q)){
    const u=speed[2].toLowerCase().replace(/s$/,'')+'/'+speed[4].toLowerCase().replace(/s$/,'');
    return worked('The average speed is **'+n(a/b)+' '+u+'** (rounded if needed).','Divide the total distance by the elapsed time.\n'+a+' ÷ '+b+' = '+n(a/b)+' '+u,'Multiply the unrounded speed by '+b+' to recover the original distance of '+a+' '+speed[2]+'.');
  }
  const percent=q.match(/(\d+(?:\.\d+)?)\s*%\s*(?:off|discount)/i);
  if(percent&&/\b(?:price|costs?|pay|sale|discount)\b/i.test(q)&&!/\b(?:tax|increase|interest|markup|extra)\b/i.test(q)){
    const rate=Number(percent[1]),price=rate===a?b:a;
    if(rate>100||!Number.isInteger(price*100)||!Number.isInteger(rate*price))return;
    const saving=price*rate/100,final=price-saving;
    return worked('The sale price is **'+n(final)+'**. You save **'+n(saving)+'**.',
      '1. Calculate the discount: '+price+' × '+rate+'/100 = '+n(saving)+'.\n2. Subtract it from the original price: '+price+' − '+n(saving)+' = '+n(final)+'.',
      n(final)+' + '+n(saving)+' = '+price+', the original price.');
  }
}

export function situationFallback(p){
  const previous=p.history.filter(m=>m.role==='user').slice(-3).map(m=>m.content).join(' ');
  const q=(/^(?:what if|and if|how (?:about|can we)|what about|then|can you give|give me|what should we say)/i.test(p.text)?previous+' ':'')+p.text;
  if(/\b(?:group|team|classmate|partner|member)\b/i.test(q)&&/\b(?:absent|missing|not helping|isn.t helping|not contributing|unavailable|sick|left|hasn.t done|not responding)\b/i.test(q)){
    const deadline=q.match(/\b(?:one|two|three|four|five|\d+) (?:days?|hours?)\b/i)?.[0];
    return structuredReply('Check in with the missing member privately, then make a plan that can work without waiting for a reply.',[
      {title:'Protect the deadline',body:(deadline?'With '+deadline+' available, ':'For now, ')+'list the required work and mark what is unfinished. Assign each essential part to someone available. Keep the last quarter of your time for combining and checking the work.'},
      {title:'Keep the workload fair',body:'If the member returns, offer a small task that will not hold up the others. If nobody can cover a required part, show your teacher the task list and ask whether to reduce the scope or extend the deadline.'},
      {title:'A message you could send',body:'“We hope you’re okay. We’re dividing the remaining tasks now. Could you let us know if you can review the draft? If not, we’ll arrange another reviewer.”'}
    ],'','Suggested plan');
  }
  if(/\b(?:friend|classmate|teammate)\b/i.test(q)&&/\b(?:argument|argued|disagree|upset|angry|fight|misunderstanding)\b/i.test(q))
    return 'Give both of you time to cool down. Then ask privately, “I think we saw what happened differently. Can I hear your side?”\n\n## What to try\nDescribe one specific action and how it affected you. Listen before proposing a change. If the situation feels unsafe, get help from a trusted adult instead of meeting alone.\n\nWhat happened just before the disagreement?';
}

// Short explanations for common misconceptions. Match the question, not a stray keyword.
const topics=[
 [/^why (?:do|does) (?:a |my |some )?(?:cats?|kittens?) purr(?: when (?:they are|they['’]re|happy|content|relaxed|being petted|you pet them)(?: happy| content| relaxed)?)?$/i,
  'Cats often purr to communicate that they feel comfortable and safe. A relaxed cat may purr during petting as a friendly signal.',
  'Kittens and mother cats also use purring to stay in contact. Cats sometimes purr when frightened or in pain, so the sound alone does not prove a cat is happy.',
  'A cat curled up on your lap with loose muscles and half-closed eyes is probably content. A cat hiding with a tense body may be distressed even if it purrs.',
  'Purring and communication','https://www.loc.gov/everyday-mysteries/categories/zoology/item/why-and-how-do-cats-purr/'],

 [/^how (?:do|does|can) (?:an? )?(?:airplanes?|aeroplanes?|planes?|aircraft) (?:fly|stay (?:up|in the air|aloft)|generate lift)$/i,
  'Airplanes stay in the air because their wings generate lift. In steady, level flight, the upward lift balances the downward pull of gravity.',
  'As the plane moves forward, the shape and angle of its wings redirect air downward. The air pushes back upward on the wings. Engines supply thrust to overcome air resistance.',
  'A glider can fly without an engine. It gradually loses altitude to maintain the forward speed its wings need for lift.',
  'Lift and flight','https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/what-is-lift/'],

 [/^(?:why|how)\b(?=.*\b(?:metal|steel|aluminum)\b)(?=.*\b(?:wood|plastic|cloth)\b)(?=.*\b(?:cold|cooler|colder|feel|temperature)\b).*/i,
  'At room temperature, metal usually feels colder than wood because it draws heat away from your warmer skin more quickly. A thermometer can still read the same temperature for both.',
  'Your skin responds to changes in temperature. Metal conducts heat well, so heat moves away from the contact surface quickly. Wood conducts heat more slowly, allowing its surface to warm near your hand.',
  'Compare a metal spoon with a wooden spoon kept in the same room. If both were warmer than your hand, the metal would instead feel hotter because heat would flow toward your skin faster.',
  'Heat transfer and thermal conductivity','https://openstax.org/books/university-physics-volume-2/pages/1-6-mechanisms-of-heat-transfer'],

 [/^(?:why (?:is (?:the )?sky blue|does the sky (?:appear|look) blue)|what makes the sky blue|explain rayleigh scattering)$/i,
  'Sunlight contains many colors. Air molecules scatter shorter wavelengths, such as blue, more strongly than red. This is called Rayleigh scattering.',
  'Blue light reaches your eyes from many directions, even when you look away from the Sun. Violet scatters even more, but our eyes are less sensitive to it and sunlight contains less violet.',
  'At sunset, sunlight takes a longer path through the air. Much of the blue light scatters away from the direct path, so the horizon can look orange or red.',
  'Why is the sky blue?','https://spaceplace.nasa.gov/blue-sky/en/'],
 [/^(?:what is|explain|define|give (?:me )?(?:an? |some )?examples? of) (?:situational )?irony$/i,
  'Irony involves a contrast between what is expected and what actually happens or is meant.',
  'Situational irony reverses an expectation. Verbal irony occurs when a speaker means something different from the literal words. In dramatic irony the audience knows something a character does not.',
  'A fire station burns down during a fire prevention demonstration. That is situational irony because the very place expected to prevent fires experiences one.',
  'Irony','https://www.britannica.com/art/irony'],
 [/^(?:why did the philippine revolution (?:start|begin)|what caused the philippine revolution)(?: in 1896)?$/i,
  'The Philippine Revolution grew from opposition to Spanish colonial rule. The discovery of the Katipunan in 1896 helped trigger open revolt.',
  'Long-standing grievances included unequal treatment and limited political representation. After reform efforts failed to secure major changes, the Katipunan organized for independence.',
  'Separate an underlying cause from a trigger. Unequal treatment explains why support grew over time. Discovery of the secret society helps explain why fighting broke out when it did.',
  'Philippine Revolution','https://www.britannica.com/event/Philippine-Revolution'],
 [/^(?:what is|explain|define|give (?:me )?(?:an? |some )?examples? of) opportunity cost$/i,
  'Opportunity cost is the value of the best alternative you give up when you make a choice.',
  'List the choices you can actually make. After choosing one, identify the most valuable remaining option. Do not add together all the options you declined.',
  'If you spend your only free hour practicing guitar instead of playing basketball, the opportunity cost is the basketball practice you gave up.',
  'Opportunity cost','https://www.britannica.com/money/opportunity-cost']
];
export function concept(p){
  if(p.learning.language!=='english')return;
  const clean=s=>s.trim().replace(/[?.!]+$/,'');
  const follow=/^(?:give (?:me )?(?:a |an )?(?:real.life |practical )?example|example|why|explain further|simpler please)$/i.test(clean(p.text));
  const q=follow?(p.resolved?.topic||p.history.filter(m=>m.role==='user').at(-1)?.content):p.topicText;
  if(!q)return;
  const hit=topics.find(([re])=>re.test(clean(q)));
  if(!hit)return;
  const [,lead,detail,example,title,url]=hit;
  const ref=noteReference(title,url);
  const cite=text=>ref?text.replace(/([.!?]?)$/, ' '+ref.intext+'$1'):text;
  const reply=follow?cite(/^why|^explain/i.test(p.text)?detail:example):
    structuredReply(cite(lead),[{title:'Explanation',body:detail},{title:'Example',body:example}],'','Learning guide');
  return {reply,status:'Learning guide',references:ref?[ref]:[],consulted:ref?[]:[{title,url,provider:'Further reading'}]};
}

// Compare complete offers in integer cents. Never infer a budget or quantity
// from a number unless the surrounding words specify its role.
const amounts='(?:₱|php\\s*|pesos?\\s*)?(\\d+(?:\\.\\d{1,2})?)(?:\\s*(?:pesos?|php))?';
function purchaseData(text){
  const offers=[...text.matchAll(new RegExp('\\b(\\d+)\\s+([a-z]+)\\s+(?:at|for)\\s+'+amounts+'\\s*(?:each|apiece)\\b','gi'))];
  const second=text.match(new RegExp('\\bor\\s+(\\d+)\\s+at\\s+'+amounts+'\\s*(?:each|apiece)\\b','i'));
  const budget=text.match(new RegExp('(?:budget(?: of| is)?|have|has|with)\\s+'+amounts,'i'));
  const need=text.match(/(?:for|serve|need|cover|there are)\s+(\d+)\s+(pupils?|students?|people|kids?|children|participants?|members?)\b/i);
  if(!budget||!need||!offers.length||!/\b(?:one|1) (?:per|each|for each)\b/i.test(text))return;
  if(/tax|discount|fees?|shipping|per (?:pair|pack)|\d,\d/i.test(text))return;
  if(second)offers.push([null,second[1],offers[0][2],second[2]]);
  if(offers.length<2||offers.some(o=>o[2].toLowerCase()!==offers[0][2].toLowerCase()))return;
  return {limit:Math.round(Number(budget[1])*100),need:Number(need[1]),item:offers[0][2],
    offers:offers.map(o=>({qty:Number(o[1]),unit:Math.round(Number(o[3])*100)}))};
}
export function purchasePlan(p){
  let data=purchaseData(p.text);
  if(!data&&/^(?:what if|how about|suppose|and if|instead)/i.test(p.text)){
    const prior=p.history.filter(m=>m.role==='user').at(-1);
    data=prior&&purchaseData(prior.content);
    if(!data)return;
    const total=p.text.match(/(?:there are|for|we have|we need)\s+(\d+)\s+(?:pupils|students|people|participants|members|children)/i);
    const add=p.text.match(/(one|another|a|an? \w+(?:th|st|nd|rd)|\d+) (?:more )?(?:pupils?|students?|members?|participants?) (?:joins?|arrives?)/i);
    if(total)data.need=Number(total[1]);
    else if(add)data.need+=Number(add[1])||1;
    else return;
  }
  if(!data)return;
  const {limit,need,item,offers}=data;
  if(!need||need>100000||!limit||limit>1e10||offers.some(o=>!o.unit||o.unit>1e9||!o.qty||o.qty>100000))return;
  const money=cents=>n(cents/100);
  const costs=offers.map(({qty,unit},i)=>({qty,unit,cost:qty*unit,label:'Option '+(i+1)}));
  const best=costs.filter(o=>o.qty>=need&&o.cost<=limit).sort((a,b)=>a.cost-b.cost)[0];
  const rows=costs.map(o=>[o.label,o.qty+' × '+money(o.unit)+' = '+money(o.cost),o.qty>=need?(o.qty-need)+' spare':(need-o.qty)+' short',o.cost>limit?money(o.cost-limit)+' over':money(limit-o.cost)+' left']);
  return structuredReply(best?best.label+' covers all '+need+' people for '+money(best.cost)+', leaving '+money(limit-best.cost)+' from the budget.':'None of the listed options covers all '+need+' people within the budget.',[
    {title:'Compare the options',body:'Assuming fixed quantities and one item per person, choose the lowest total cost that meets both limits.\n\n| Plan | Total cost | '+item+' | Budget |\n| --- | --- | --- | --- |\n'+rows.map(r=>'| '+r.join(' | ')+' |').join('\n')},
    {title:'Check',body:best?best.qty+' items cover '+need+' people. '+money(best.cost)+' + '+money(limit-best.cost)+' = '+money(limit)+'.':'Ask about buying exactly '+need+' items for at most '+money(Math.floor(limit/need))+' each.'}
  ],'','Math');
}

// A whole vehicle must be reserved even for a partial final group.
export function transportPlan({text,learning}){
  const trip=text.trim().match(/^(?:we have |there are |may )?(\d{1,6}) (?:students|people|pupils|passengers|estudyante|tao|pasahero)[,. ]+(?:each (bus|van) (?:holds|seats|can carry) (\d{1,4})|(\d{1,4}) (?:seats |people |passengers |tao |pasahero )?(?:per|bawat) (bus|van))[,. ]+(?:how many (buses|vans)(?: do we need| are needed)?|ilang (bus|van)(?: ang kailangan)?)\??$/i);
  if(!trip)return;
  const total=Number(trip[1]), seats=Number(trip[3]||trip[4]);
  const vehicle=(trip[2]||trip[5]).toLowerCase();
  if(!total||!seats||!(trip[6]||trip[7]).toLowerCase().startsWith(vehicle))return;
  const count=Math.ceil(total/seats), spare=count*seats-total;
  const en=learning.language==='english', mixed=learning.language==='taglish';
  const label=en&&count>1?vehicle==='bus'?'buses':'vans':vehicle;
  const answer=en?'You need **'+count+' '+label+'** for one trip.':'Kailangan ng **'+count+' '+label+'** para sa isang biyahe.';
  const explanation=en?'One fewer would leave '+(seats-spare)+(seats-spare===1?' person without a seat.':' people without seats.'):
    mixed?'Kung kulang ng isang '+vehicle+', '+(seats-spare)+' ang walang seat.':'Kung babawasan ng isa, '+(seats-spare)+' ang walang upuan.';
  const check=count+' × '+seats+' = '+count*seats+' → '+spare+(en?(spare===1?' spare seat.':' spare seats.'):' bakanteng upuan.');
  return answer+'\n\n'+total+' ÷ '+seats+' → '+count+' '+label+'. '+explanation+'\n\n'+check;
}
