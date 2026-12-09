/** Explicit, session-only educational choices; no inferred learner traits. */
export const academicProfiles=Object.freeze({
 'junior-high':{label:'Junior high school',guide:'Explain key terms, relationships and practical applications.',prompt:'Explain the main idea in your own words and identify a real-life application.'},
 'senior-high':{label:'Senior high school',guide:'Connect concepts to applied problems and introductory research.',prompt:'Formulate a research question and identify what evidence would answer it.'},
 undergraduate:{label:'College undergraduate',guide:'Use disciplinary terminology, mechanisms, applications and evidence evaluation.',prompt:'Compare the cited explanations and apply them to a disciplinary problem.'},
 faculty:{label:'Faculty',guide:'Connect disciplinary evidence to instructional objectives, assessment and curriculum.',prompt:'Design a learning objective, an activity and an assessment aligned with the cited concept.'},
 masters:{label:"Master’s",guide:'Prioritize theory, methods, empirical findings, limitations and research synthesis.',prompt:'Evaluate the study methods, assumptions and transferability before drawing conclusions.'},
 doctoral:{label:'Doctoral / postgraduate',guide:'Examine theoretical assumptions, methodological rigor, conflicting evidence and unresolved questions.',prompt:'Identify a testable research gap and specify the evidence needed to evaluate it.'}
});
export const subjects=['auto','mathematics','natural-sciences','health','engineering-technology','social-sciences','history','languages-literature','arts','business-economics','education','law-policy','library-information-science','research-methods','other'];
export const approaches=['auto','visual','worked-example','inquiry','reading','application'];
export const scholarlyLevel=level=>['undergraduate','faculty','masters','doctoral'].includes(level);
export function academicActivity(learning){
 const profile=academicProfiles[learning?.level];
 const basic={primary:'Draw or name one example from everyday life.',intermediate:'Explain the concept using an example from everyday life.'}[learning?.level];
 const activity={visual:'Sketch relationships between the supported concepts.', 'worked-example':'Choose a concrete example and work through it step by step.', inquiry:'Ask what evidence would confirm or challenge the explanation.', reading:'Summarize the cited passage and identify its main argument.', application:'Apply the supported concept to a realistic scenario and check its limitations.'}[learning?.approach];
 return [profile?.prompt||basic,activity].filter(Boolean).join(' ');
}
