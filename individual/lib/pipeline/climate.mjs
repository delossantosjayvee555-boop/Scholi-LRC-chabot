import {structuredReply} from './adaptive.mjs';

// Reviewed paraphrases. Keep references local so the same evidence works during outages.
const sources = {
  ipcc:['Intergovernmental Panel on Climate Change','2023','Climate change 2023: Synthesis report','https://doi.org/10.59327/IPCC/AR6-9789291691647.001'],
  nasa:['National Aeronautics and Space Administration','2026, October 23','The causes of climate change','https://science.nasa.gov/climate-change/causes/'],
  pagasa:['Philippine Atmospheric, Geophysical and Astronomical Services Administration','n.d.','Climate change in the Philippines','https://www.pagasa.dost.gov.ph/information/climate-change-in-the-philippines'],
  bank:['World Bank','2022, November 9','Philippines country climate and development report','https://www.worldbank.org/en/country/philippines/publication/philippines-country-climate-and-development-report'],
  who:['World Health Organization','2023, October 12','Climate change','https://www.who.int/news-room/fact-sheets/detail/climate-change-and-health']
};

function reference(id) {
  const [author,date,title,url]=sources[id];
  const chapter=id==='ipcc';
  const runs=[
    {t:author+'. ('+date+'). '},
    ...(chapter?[{t:'Summary for policymakers. In Core Writing Team, H. Lee, & J. Romero (Eds.), '}]:[]),
    {t:title,i:true},
    {t:(chapter?' (pp. 1–34). ':'. ')+url}
  ];
  return {id,kind:'educational',url,runs,text:runs.map(r=>r.t).join(''),intext:'('+author+', '+date.split(',')[0]+')'};
}

const extensions = {
  intermediate:['Follow the water','When seawater warms, it takes up more space. Melting ice on land also adds water to the ocean. Both changes raise sea level (IPCC, 2023).'],
  'junior-high':['Weather and climate','A hot afternoon is weather. To investigate climate, compare how often equally hot afternoons occurred over many years. A warming climate makes unusually hot days more likely (IPCC, 2023).'],
  'senior-high':['How scientists identify the cause','Scientists compare observed warming with the effects expected from human and natural influences. For 2010–2019 compared with 1850–1900, the estimated human contribution was 1.07°C. Natural factors alone contributed between −0.1°C and +0.1°C (IPCC, 2023, Section A.1.2).'],
  undergraduate:['Interpreting the evidence','Relative to 1850–1900, the best estimate of human-caused warming in 2010–2019 was 1.07°C. Greenhouse gases alone would have warmed Earth more, but other human influences, mainly airborne particles, offset part of that warming (IPCC, 2023, Section A.1.2).'],
  faculty:['Classroom investigation','Give students two observations: a hot day at school and the Philippine temperature trend above. Ask which observation describes climate and why. Then ask them to explain how a flooded road might affect two families differently. Look for a distinction between a physical hazard and people’s exposure to it (IPCC, 2023).'],
  masters:['Attribution and uncertainty','For 2010–2019 relative to 1850–1900, the IPCC estimated human-induced warming at 1.07°C, with a likely range of 0.8–1.3°C. The estimated contribution from natural drivers was −0.1°C to +0.1°C. These ranges describe contributions to the global trend. Estimating the contribution to a particular flood requires separate evidence (IPCC, 2023, Section A.1.2).'],
  doctoral:['Counterfactuals and limits of inference','The IPCC estimates 1.07°C of human-induced warming in 2010–2019 relative to 1850–1900, with a likely range of 0.8–1.3°C. That estimate includes partially offsetting aerosol cooling (IPCC, 2023, Section A.1.2). To study a particular flood, compare its probability in simulations with and without human influence. To estimate losses, separately test how changes in settlement, drainage and household resources affect the result.']
};

export function climateAnswer(p) {
  if(p.resolved.resolved || p.learning.language!=='english') return null;
  const topic=p.topicText.trim().replace(/[?.!]+$/,'');
  const match=topic.match(/^(?:(?:what (?:is|are)|explain|describe|list|tell me about|discuss|analy[sz]e) )?(?:the )?(?:(?:main |major )?(causes?(?: and (?:effects?|impacts?))?|effects?|impacts?) of )?climate change$/i);
  if(!match)return null;
  const level=p.learning.level;
  const young=['primary','intermediate'].includes(level);
  const causes=!match[1]||/^cause/i.test(match[1]);
  const effects=!match[1]||/effect|impact/i.test(match[1]);
  const used=new Set(['ipcc']);
  const intro=(young
    ? 'Climate change means that the usual weather of a place changes over many years. People are warming Earth by adding gases to the air that hold in heat'
    : 'Climate change is a lasting shift in patterns such as temperature and rainfall. Human activities have increased the amount of heat that Earth retains, driving the warming observed today')+
    ' (Intergovernmental Panel on Climate Change [IPCC], 2023, Section A.1).';
  const sections=[];
  const add=(title,body)=>sections.push({title,body});
  if(causes) {
    used.add('nasa');
    add('Why Earth is warming',young
      ? 'Burning coal, oil or gas adds carbon dioxide to the air. Cutting down forests leaves fewer trees to take in that gas. Cows and flooded rice fields also release methane. These gases slow the escape of heat into space (National Aeronautics and Space Administration, 2026).'
      : 'Sunlight warms the ground and ocean. They release heat as infrared radiation. Greenhouse gases absorb and reemit some of that radiation, slowing the loss of heat to space (National Aeronautics and Space Administration [NASA], 2026).\n\n- **Energy and transport.** Burning coal, oil and gas releases carbon dioxide that had been stored underground (NASA, 2026).\n- **Forest clearing.** Clearing forests releases stored carbon and leaves fewer trees to absorb carbon dioxide (NASA, 2026).\n- **Food production.** Cattle and flooded rice fields release methane. Fertilizer use can release nitrous oxide. Both gases contribute to warming (NASA, 2026).');
    add('Natural influences',young
      ? 'A large volcanic eruption can cool Earth for a few years. The Sun’s brightness also changes a little. These natural changes cannot explain the long warming trend (IPCC, 2023, Sections A.1 and B.1.5).'
      : 'Changes in sunlight affect the energy reaching Earth. A large explosive volcanic eruption can temporarily cool the surface for one to three years (IPCC, 2023, Section B.1.5). Together, natural influences are too small to explain the recent global warming trend (IPCC, 2023, Section A.1.2).');
    const extension=extensions[level];
    if(extension && level!=='faculty')add(...extension);
  }
  if(effects) {
    used.add('who');used.add('bank');used.add('pagasa');
    add('How warming affects people and nature',young
      ? 'Hotter days can make people sick. Higher seas can flood homes near the coast. Too little rain can hurt crops, so farmers may earn less and families may struggle to buy food (IPCC, 2023, Section A.2).'
      : '- **Environment.** Warmer oceans expand. Melting land ice adds water to the ocean. Both raise sea level and increase coastal flood risk (IPCC, 2023, Section A.2).\n- **Livelihoods.** A drought can damage crops, reducing farmers’ income and putting food out of reach for some families (IPCC, 2023, Section A.2).\n- **Communities.** Repeated flooding can force families to move, disrupting school, work and social ties (IPCC, 2023, Section A.2).\n- **Health.** Extreme heat can cause heat illness. Flooding can contaminate drinking water and increase the risk of disease (World Health Organization, 2023).');
    const local=young
      ? 'PAGASA found that the average temperature in the Philippines rose by about 0.65°C from 1951 to 2010 (Philippine Atmospheric, Geophysical and Astronomical Services Administration, n.d.). Heat can make outdoor play risky (World Health Organization, 2023).'
      : 'PAGASA reported a rise of about 0.65°C in Philippine mean temperature from 1951 to 2010 (Philippine Atmospheric, Geophysical and Astronomical Services Administration, n.d.). This is a historical national trend. It cannot tell us what caused a particular storm.';
    add('An example from the Philippines',local+'\n\nImagine a flooded road between a farm and a market. A farmer could lose a day’s sales, and children could miss school. The World Bank (2022) found that damage to roads and other infrastructure can disrupt work. Poorer households face the greatest financial risk.');
    if(level==='faculty')add(...extensions.faculty);
  }
  const takeaway=causes&&effects
    ? 'Burning fossil fuels adds heat-trapping gases to the air. The resulting warming can make outdoor work more dangerous and coastal flooding more likely (IPCC, 2023).'
    : causes?'Human greenhouse gas emissions explain the long-term warming trend (IPCC, 2023).':'The same hazard can cause more harm where people have fewer resources to prepare and recover (IPCC, 2023).';
  const references=Object.keys(sources).filter(id=>used.has(id)).map(reference);
  return {...p,reply:structuredReply(intro,sections,takeaway,'Learning guide'),references,
    consulted:[...used].map(id=>({title:sources[id][2],url:sources[id][3],provider:sources[id][0]})),
    status:'Reviewed climate explanation · APA 7'};
}
