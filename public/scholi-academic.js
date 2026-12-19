/* Generated from shared academic inference rules. */
(function(root){
/** Explicit, session-only educational choices; no inferred learner traits. */
const academicProfiles=Object.freeze({
 'junior-high':{label:'Junior high school',guide:'Explain key terms, relationships and practical applications.',prompt:'Explain the main idea in your own words and identify a real-life application.'},
 'senior-high':{label:'Senior high school',guide:'Connect concepts to applied problems and introductory research.',prompt:'Formulate a research question and identify what evidence would answer it.'},
 undergraduate:{label:'College undergraduate',guide:'Use disciplinary terminology, mechanisms, applications and evidence evaluation.',prompt:'Compare the cited explanations and apply them to a disciplinary problem.'},
 faculty:{label:'Faculty',guide:'Connect disciplinary evidence to instructional objectives, assessment and curriculum.',prompt:'Design a learning objective, an activity and an assessment aligned with the cited concept.'},
 masters:{label:"Master’s",guide:'Prioritize theory, methods, empirical findings, limitations and research synthesis.',prompt:'Evaluate the study methods, assumptions and transferability before drawing conclusions.'},
 doctoral:{label:'Doctoral / postgraduate',guide:'Examine theoretical assumptions, methodological rigor, conflicting evidence and unresolved questions.',prompt:'Identify a testable research gap and specify the evidence needed to evaluate it.'}
});
const subjects=['auto','mathematics','natural-sciences','health','engineering-technology','social-sciences','history','languages-literature','arts','business-economics','education','law-policy','library-information-science','research-methods','other'];
const approaches=['auto','visual','worked-example','inquiry','reading','application'];
const scholarlyLevel=level=>['undergraduate','faculty','masters','doctoral'].includes(level);
function academicActivity(learning){
 const profile=academicProfiles[learning?.level];
 const basic={primary:'Draw or name one example from everyday life.',intermediate:'Explain the concept using an example from everyday life.'}[learning?.level];
 const activity={visual:'Sketch relationships between the supported concepts.', 'worked-example':'Choose a concrete example and work through it step by step.', inquiry:'Ask what evidence would confirm or challenge the explanation.', reading:'Summarize the cited passage and identify its main argument.', application:'Apply the supported concept to a realistic scenario and check its limitations.'}[learning?.approach];
 return [profile?.prompt||basic,activity].filter(Boolean).join(' ');
}

// Classify required explanation depth, never the person's actual age or qualifications.
// Neutral questions remain standard; complexity is not inferred from length or spelling.
function inferAcademicLevel(text=''){
 const q=String(text).slice(0,1000);
 const grade=q.match(/\b(?:grade|baitang)\s*(1[0-2]|[1-9])\b/i);
 if(grade){const n=Number(grade[1]);return n<=3?'primary':n<=6?'intermediate':n<=10?'junior-high':'senior-high';}
 if(/\b(?:eli5|kindergarten|first grade|second grade|third grade|pang[- ]?elementarya|for (?:a |an )?(?:child|young learner|grade school|elementary school)|explain (?:it )?(?:like i(?:'m| am) five|in simple words)|pang bata)\b/i.test(q))return 'primary';
 if(/\b(?:for|at) (?:a |the )?(?:post[- ]?grad(?:uate)?|ph\.?d\.?|doctoral)\b/i.test(q))return 'doctoral';
 if(/\b(?:for|at) (?:a |the )?master[’']?s\b/i.test(q))return 'masters';
 if(/\b(?:for|at) (?:a |the )?(?:college|undergraduates?)\b/i.test(q))return 'undergraduate';
 if(/\b(?:doctoral|ph\.?d\.?|post[- ]?graduate|doctoral dissertation|research gap|epistemolog\w*|methodological rigor|systematic review|meta-analysis)\b/i.test(q))return 'doctoral';
 if(/\b(?:master[’']?s (?:level|degree|thesis)|masters level|graduate level|masteral|theoretical framework|methodological critique|multivariate|confounding variables|research methodology)\b/i.test(q))return 'masters';
 if(/\b(?:lesson plan|learning objectives|assessment rubric|curriculum alignment|teaching strategies|for (?:a |the )?(?:faculty|teachers?))\b/i.test(q))return 'faculty';
 if(/\b(?:undergraduate|college (?:level|students?)|university (?:level|students?)|derive|differential equations?|linear algebra|organic chemistry|biochem\w*|macroeconomics|constitutional law|algorithmic complexity|statistical inference|regression analysis|peer[- ]reviewed evidence|empirical evidence)\b/i.test(q))return 'undergraduate';
 if(/\b(?:fourth|fifth|sixth)[- ]grad(?:e|ers?)\b/i.test(q))return 'intermediate';
 if(/\b(?:senior high|grade 11|grade 12|practical research|research hypothesis|stoichiometry|trigonometry|precalculus|business mathematics)\b/i.test(q))return 'senior-high';
 if(/\b(?:junior high|middle school|high school|linear equations?|punnett square|plate tectonics|periodic table)\b/i.test(q))return 'junior-high';
 return 'standard';
}

root.ScholiAcademic={inferAcademicLevel};
})(typeof window==="undefined"?globalThis:window);
