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
  const q=follow?p.history.filter(m=>m.role==='user').at(-1)?.content:p.topicText;
  if(!q)return;
  const hit=topics.find(([re])=>re.test(clean(q)));
  if(!hit)return;
  const [,lead,detail,example,title,url]=hit;
  return {reply:follow?(/^why|^explain/i.test(p.text)?detail:example):structuredReply(lead,[{title:'Explanation',body:detail},{title:'Example',body:example}],'','Learning guide'),
    status:'Learning guide',references:[],consulted:[{title,url,provider:'Further reading'}]};
}
