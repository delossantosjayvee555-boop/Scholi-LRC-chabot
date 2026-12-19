/* Curriculum picker and lesson framework builder. Rule-based: no AI cost, teacher edits the draft. */
(function(){
const LEVELS=[
 ['Create',/\b(create|design|compose|produce|construct|develop|formulate|plan|write)(?:s|es|d|ed|ing)?\b/i,'plan and make an original output','A short product with a 3-point rubric'],
 ['Evaluate',/\b(evaluate|judge|justify|assess|critique|defend|argue)(?:s|es|d|ed|ing)?\b/i,'judge options against criteria and give reasons','A position with two pieces of evidence'],
 ['Analyze',/\b(analy[sz]e|compare|contrast|differentiate|examine|classify|distinguish|infer)(?:s|es|d|ed|ing)?\b/i,'sort, compare and find patterns','A comparison chart plus one conclusion'],
 ['Apply',/\b(apply|solve|use|demonstrate|perform|compute|measure|illustrate|show)(?:s|es|d|ed|ing)?\b/i,'practise the skill with a model, then alone','Three practice tasks, the last in a new situation'],
 ['Understand',/\b(explain|describe|summar\w+|interpret|discuss|give examples)(?:s|es|d|ed|ing)?\b/i,'put the idea into their own words','Explain it to a partner, then in two sentences'],
 ['Remember',/./,'recall and name the key ideas','Five quick recall items']];
const $=i=>document.getElementById(i);
let all=[];
const add=(sel,t,v)=>sel.add(new Option(t,v));
fetch('/curriculum.json').then(r=>r.json()).then(j=>{all=j;fill();}).catch(fill);
function fill(){const s=$('pick');s.length=0;
 const list=all.filter(c=>c.grade===$('grade').value&&(!c.term||c.term===$('term').value)&&(!$('subject').value||c.subject.toLowerCase().includes($('subject').value.toLowerCase())));
 add(s,list.length?'Choose a competency ('+list.length+')':'None loaded for this choice. Type it below.','');
 list.forEach(c=>add(s,(c.code?c.code+' ':'')+c.text,all.indexOf(c)));}
['grade','term','subject'].forEach(i=>$(i).addEventListener('input',fill));
$('pick').onchange=()=>{const c=all[$('pick').value];if(!c)return;$('subject').value=c.subject;$('comp').value=(c.code?c.code+' ':'')+c.text;
 $('q').value=c.text.toLowerCase().split(/[^a-zñ]+/).filter(w=>w.length>4&&!LEVELS.slice(0,5).some(l=>l[1].test(w))).slice(0,3).join(' ');if($('q').value)$('find').click();};
$('plan').onclick=()=>{const comp=$('comp').value.trim();if(!comp){$('msg').textContent='Choose or type a competency first.';return}
 const [level,,doing,check]=LEVELS.slice(0,5).filter(l=>l[1].test(comp)).sort((a,b)=>comp.search(a[1])-comp.search(b[1]))[0]||LEVELS[5],min=+$('mins').value||50,t=p=>Math.round(min*p)+' min';
 const aim=comp.replace(/^[A-Z0-9][A-Z0-9_.-]*\d[a-z]?\s+/,'');
 const res=[...document.querySelectorAll('#found input:checked')].map(c=>c.value);
 $('lesson').value=[`DRAFT LESSON FRAMEWORK: review and adapt before use`,`${$('grade').value} · ${$('subject').value} · ${$('term').value}, Week ${$('week').value} · ${min} minutes`,'',`COMPETENCY: ${comp}`,`THINKING LEVEL (from the action verb): ${level}`,'',
 'OBJECTIVES: by the end, learners can',`1. Know: name the key ideas needed to ${aim}`,`2. Do: ${aim}`,'3. Value: say why this matters in daily life or the community','',
 `1. ENGAGE (${t(.1)}): a question, picture or short story linked to learners' experience.`,`2. EXPLORE (${t(.2)}): pairs investigate one resource and note what they notice.`,`3. EXPLAIN (${t(.25)}): teacher models the idea; learners ${doing}.`,`4. ELABORATE (${t(.25)}): groups ${doing} with a new example.`,`5. EVALUATE (${t(.2)}): ${check}.`,'',
 'SUPPORT: word bank, worked example, peer buddy.','CHALLENGE: apply it to a harder or local case.','MATERIALS AND REFERENCES (open each before class):',...(res.length?res:['(tick resources, then generate again)']),'','REFLECTION: What worked? Who needs follow-up?'].join('\n');};
const esc=s=>s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
$('lword').onclick=()=>{if(!$('lesson').value)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff<html><meta charset="utf-8"><body style="font-family:Calibri">'+esc($('lesson').value).replace(/\n/g,'<br>')+'</body></html>'],{type:'application/msword'}));a.download='lesson-plan.doc';a.click();};
$('lcopy').onclick=()=>navigator.clipboard.writeText($('lesson').value).then(()=>$('msg').textContent='Lesson copied. Paste it into Teams.',()=>$('msg').textContent='Copy was blocked. Download the Word file instead.');
})();
