/** Explicit school-library requests use the established library engine, never web evidence.
 * Keep broad curricular, scholarly and generic book questions in the current pipeline. */
const RULES=[
 [/^\s*(?:(?:advanced\s+)?(?:search|hanap|find)\s*[:=]|(?:advanced\s+)?search(?:\s+help)?[?.!\s]*$|boolean(?: search)?(?: help)?[?.!\s]*$)/i,'catalog',null],
 [/\b(?:title|author|section|topic|subject|grade|year|type|area):\S/i,'catalog',null],
 [/\S\s+(?:AND|OR|NOT)\s+\S/,'catalog',null],
 [/^(?:(?:barcode|accession(?:\s*(?:no|number|#))?|acc\.?\s*no\.?|copy)\s*[:#]?\s*)?(?:EL|SUEL|ELAVE|JHS|SHS|GS|SRC|FM|ARC)[-\s]?\d{2,7}\s*[?.!]*$/i,'catalog',null],
 [/\b(?:barcode|accession number|isbn)\s*[:#-]?\s*[\d-]{4,}/i,'catalog',''],
 [/\b(?:how (?:do|can) i|where (?:can|do) i|paano)\b.{0,45}\b(?:reserve|reservation|magreserve)\b.{0,45}\b(?:library|section|facility|room)\b|\b(?:library|faculty) (?:section |facility )?reservation\b/i,'library_info','reservation'],
 [/\b(?:teachers?'?|faculty|professional)\s+(?:professional\s+)?(?:reading list|books list)\b/i,'library_info','professional reading list'],
 [/\b(?:collection (?:development )?(?:plan|policy|evaluation)|annual (?:collection )?evaluation report|library (?:meet (?:the )?standards|accreditation))\b/i,'library_info','collection development'],
 [/\b(?:late (?:book )?fine|overdue (?:fine|fee|book)|lost (?:library )?book|return (?:a |my |the )?book late|magkano.{0,20}(?:multa|bayad))\b/i,'library_info','late fine'],
 [/\b(?:donate (?:a |some )?books?|book donations?|concern about a book|complain about a book|library choose books?|selection of library books)\b/i,'library_info','book donation OR book concern OR selection'],
 [/\b(?:librarian (?:teach|help) (?:my|our) class|library instruction program|library orientation|request books? for my subject)\b/i,'library_info','library instruction OR request books'],
 [/\b(?:online resources can my child use|school library resources|library (?:sections|facilities|services)|what (?:can|may) i do in the library)\b/i,'library_info','library resources'],
 [/\b(?:gusto ko ng|naghahanap ako ng|hanap(?:in)? (?:ako ng|ng)|may (?:libro|aklat)|meron bang)\b.{0,70}\b(?:libro|aklat|book)\b/i,'catalog',''],
 [/\b(?:ilan|ilang|paano|kailan|saan|ano|anong|pwede|puwede|may|meron|mayroon)\b.{0,55}\b(?:hiram|humiram|mahiram|library|librarian|libro|aklat)\b/i,'library_info','library borrowing'],
 [/\b(?:recommend|suggest|irekomenda|magrekomenda|looking for|want to read)\b.{0,80}\b(?:books?|novels?|storybooks?|stories|libro|aklat)\b/i,'catalog',''],
 [/\b(?:books?|libro|aklat)\s+(?:tungkol sa|para sa)\b/i,'catalog',''],
 [/\b(?:library hours|opening hours|closing time|when (?:does|will) (?:the |your )?library (?:open|close)|what (?:time|day)|kailan|anong oras)\b.{0,45}\b(?:library|aklatan)\b/i,'library_info','library hours'],
 [/^\s*(?:tell me (?:a |another )?joke|joke please|magbigay ng biro|patawanin mo ako)[?.!\s]*$/i,'library_info','joke']
];
export function legacyIntent(question){
 const q=String(question||'').trim();
 // Boolean operators in scholarly searches or a question about Boolean principles
 // must not cause a generic academic question to be treated as a catalog query.
 if(/^(?:what (?:is|are)|define|explain|describe)\s+(?:boolean|information retrieval|isbn|accession|call number|cataloging)\b/i.test(q))return null;
 if(/^(?:explain|compare|why|how does|what (?:is|are|causes))\b/i.test(q)&&/\S\s+(?:AND|OR|NOT)\s+\S/.test(q)&&!/\b(?:title|author|section|topic|subject|grade|year|type|area):\S/i.test(q))return null;
 if(!/^\s*(?:advanced\s+)?(?:search|hanap|find)\s*[:=]/i.test(q)&&/\b(?:scholarly|research papers?|research articles?|peer[- ]reviewed|open[- ]access|literature review|rrl)\b/i.test(q))return null;
 const rule=RULES.find(([re])=>re.test(q));
 return rule?{type:rule[1],search:rule[2]}:null;
}
