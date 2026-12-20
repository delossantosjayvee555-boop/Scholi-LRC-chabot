// Server-owned entitlement definitions. Feature flags never confer administrator roles.
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';

export const FEATURES = Object.freeze({
 chat:'General knowledge chatbot and reasoning', search:'Search and metadata discovery', read_aloud:'Read aloud', citation_export:'Citation and APA 7 exports', study_studio:'Study Studio and private documents', deep_research:'Deep research', video_library:'Scholi Video and Beyond the Library', teacher_toolkit:'Teacher Toolkit and lesson plans', librarian_toolkit:'Cataloging, MARC 21, DDC, indexing and abstracting', librarian_dashboard:'Librarian Dashboard (staff authorization still required)', showcase_films:'Showcase and borrower films', usage_analytics:'Usage analytics (owner authorization still required)', research_toolkit:'Research Toolkit and RRL', literature_matrix:'Literature Review Matrix', research_gap:'Research Gap Analyzer', academic_writing:'Writing, summarizing and paraphrasing', similarity:'Similarity checker', filipiniana:'Filipiniana research', framework:'Research frameworks and outlines', visuals:'Visuals, charts, illustrations and concept maps', lens:'Scholi Lens', read_studio:'Read Studio and Collection Hall', arcade:'Educational Arcade', multiplayer:'Multiplayer games', certificates:'Leaderboards and certificates', library_catalog:'Institutional catalog and OPAC', reservation:'Faculty reservation', reading_list:'Professional reading list', article_requests:'Article requests', teams:'Microsoft Teams sharing', documents_export:'PDF and DOCX exports', private_workspace:'Private workspace', assessments:'Assessments, flashcards and study notes', metadata_admin:'Metadata maintenance (staff authorization still required)', collection_development:'Collection development and library analytics', top_borrowers:'Top borrowers (staff authorization still required)', live_librarian:'Live librarian desk (staff authorization still required)'
});
const ALL=Object.freeze(Object.keys(FEATURES));
const FREE=Object.freeze(['chat','search','read_aloud']);
const PERSONAL=Object.freeze(ALL.filter(f=>!['librarian_dashboard','usage_analytics','library_catalog','reservation','reading_list','metadata_admin','collection_development','top_borrowers','live_librarian','showcase_films'].includes(f)));
export const DEFAULT_PLAN='free';
export const PLANS=Object.freeze(Object.fromEntries(Object.entries({
 free:{label:'Free (individual)',audience:'individual',dailyLimit:30,features:FREE},
 individual:{label:'Individual Plus',audience:'individual',dailyLimit:100,features:PERSONAL},
 starter:{label:'School Starter',audience:'school',dailyLimit:60,features:ALL},
 campus:{label:'School Campus',audience:'school',dailyLimit:150,features:ALL},
 network:{label:'School Network',audience:'school',dailyLimit:null,features:ALL},
}).map(([k,v])=>[k,Object.freeze(v)])));
export const hasPlan=p=>typeof p==='string'&&Object.hasOwn(PLANS,p);
export const isSchool=p=>hasPlan(p)&&PLANS[p].audience==='school';
export const validTenant=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(s);
export const validFeatures=a=>Array.isArray(a)&&a.length<=ALL.length&&a.every(f=>typeof f==='string'&&Object.hasOwn(FEATURES,f))&&new Set(a).size===a.length;
export const validLimit=n=>Number.isSafeInteger(n)&&n>=0&&n<=100000;
const validTime=n=>Number.isSafeInteger(n)&&n>0;
const expiredAt=(n,now)=>n!==undefined&&n!==null&&n!==''&&(!validTime(Number(n))||Number(n)<=now);

// Explicit custom features are an allowlist, not additive grants. Expiration discards all paid overrides.
export function resolveEntitlement(record={},now=Date.now()) {
 const expired=Boolean(record.expired)||expiredAt(record.planUntil,now);
 const planKey=hasPlan(record.plan)&&!expired?record.plan:DEFAULT_PLAN;
 const p=PLANS[planKey];
 const features=!expired&&validFeatures(record.features)?p.features.filter(f=>record.features.includes(f)):[...p.features];
 const dailyLimit=!expired&&validLimit(record.limit)?record.limit:p.dailyLimit;
 return {plan:planKey,label:p.label,audience:p.audience,features,dailyLimit,expired};
}
export const can=(e,f)=>Object.hasOwn(FEATURES,f)&&e.features.includes(f);
export const planFor=f=>Object.entries(PLANS).find(([,p])=>p.features.includes(f))?.[0]??null;
export function effectiveRecord(user={},school=null,now=Date.now()) {
 if(user.tenant){
  if(!school||school.enabled===false||!isSchool(school.plan)||!validTime(Number(school.until))||Number(school.until)<=now)return {plan:DEFAULT_PLAN,expired:true};
  return {plan:school.plan,planUntil:Number(school.until),features:school.features,limit:user.limit};
 }
 // A direct personal plan must not accidentally confer institutional access.
 return {plan:hasPlan(user.plan)&&!isSchool(user.plan)?user.plan:DEFAULT_PLAN,planUntil:user.planUntil,limit:user.limit};
}
const sign=(body,secret)=>createHmac('sha256',secret).update(body).digest('base64url');
const validSecret=s=>typeof s==='string'&&s.length>=32;
export function createInvite({plan,tenant='',seats=0,days=30,until=0,secret=process.env.SCHOLI_INVITE_SECRET,now=Date.now()}) {
 if(!validSecret(secret))throw Error('SCHOLI_INVITE_SECRET must be configured (32+ characters).');
 if(!hasPlan(plan)||!Number.isSafeInteger(days)||days<1||days>365||!validLimit(seats)||!Number.isSafeInteger(now)||now<0)throw Error('Invalid plan, link duration or seats.');
 if(isSchool(plan)&&(!validTenant(tenant)||!validTime(until)||until<=now||seats<1))throw Error('School links require a tenant, positive seat cap and future subscription end.');
 if(!isSchool(plan)&&(tenant||seats||until))throw Error('Only school links may specify a tenant, seats or end date.');
 const e=Math.min(now+days*864e5,isSchool(plan)?until:Number.MAX_SAFE_INTEGER);
 const body=Buffer.from(JSON.stringify({v:2,p:plan,t:tenant,s:seats,e,u:until,n:randomBytes(16).toString('hex')})).toString('base64url');
 return body+'.'+sign(body,secret);
}
export function verifyInvite(token,{secret=process.env.SCHOLI_INVITE_SECRET,now=Date.now()}={}) {
 if(!validSecret(secret)||typeof token!=='string'||token.length>600)return null;
 const [body,mac,extra]=token.split('.');if(!body||!mac||extra!==undefined||!/^[-_A-Za-z0-9]+$/.test(body+mac))return null;
 const want=Buffer.from(sign(body,secret)),got=Buffer.from(mac);if(want.length!==got.length||!timingSafeEqual(want,got))return null;
 try {const d=JSON.parse(Buffer.from(body,'base64url').toString());
  if(d.v!==2||!hasPlan(d.p)||!validTime(d.e)||d.e<=now||!validLimit(d.s)||!/^\p{ASCII_Hex_Digit}{32}$/u.test(d.n||''))return null;
  if(isSchool(d.p)?!validTenant(d.t)||d.s<1||!validTime(d.u)||d.u<=now||d.e>d.u:!!(d.t||d.s||d.u))return null;
  return {plan:d.p,tenant:d.t,seats:d.s,expires:d.e,until:d.u,nonce:d.n};
 }catch{return null}
}
