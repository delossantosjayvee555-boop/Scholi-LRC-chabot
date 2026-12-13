import {structuredReply} from './adaptive.mjs';

// Editorial paraphrases of IPCC AR6 Synthesis Report, Summary for Policymakers,
// sections A.1 and A.2. https://www.ipcc.ch/report/ar6/syr/summary-for-policymakers/
export function climateAnswer(p) {
  if (p.resolved.resolved || p.learning.language !== 'english') return;
  const topic = p.topicText.trim().replace(/[?.!]+$/, '');
  if (!/^(?:(?:what (?:is|are)|explain|describe|list|tell me about) )?(?:the )?(?:(?:main |major )?(?:causes?(?: and (?:effects?|impacts?))?|effects?|impacts?) of )?climate change$/i.test(topic)) return;

  const url = 'https://doi.org/10.59327/IPCC/AR6-9789291691647.001';
  const title = 'Climate change 2023: Synthesis report';
  const author = 'Intergovernmental Panel on Climate Change';
  const runs = [
    {t: author + '. (2023). Summary for policymakers. In Core Writing Team, H. Lee, & J. Romero (Eds.), '},
    {t: title, i: true},
    {t: ' (pp. 1–34). ' + url}
  ];
  const ref = {id:'IPCC-AR6-SPM', kind:'educational', url, runs,
    text:runs.map(r=>r.t).join(''), intext:'('+author+', 2023)'};
  const reply = structuredReply(
    'Human activities have warmed the planet, mainly by releasing greenhouse gases ('+author+' [IPCC], 2023).',
    [
      {title:'Causes',body:'Burning coal, oil and gas releases carbon dioxide. Farming and changes in land use, including clearing forests, also contribute to greenhouse gas emissions (IPCC, 2023, Section A.1).'},
      {title:'Effects',body:'Heat waves have become more frequent and intense in many regions. Sea levels have risen, and changes in rainfall and drought have made it harder for some communities to grow food and access water (IPCC, 2023, Section A.2).'}
    ], '', 'Learning guide');
  return {...p,reply,references:[ref],consulted:[{title,url,provider:'IPCC'}],status:'Reviewed climate summary · IPCC (2023)'};
}
