import {writeFile,readFile} from 'node:fs/promises';
import {CLASSROOM,classroomDiagram} from '../lib/pipeline/classroom.mjs';
import {CURRICULUM} from '../lib/pipeline/curriculum.mjs';
import {DDC} from '../lib/pipeline/answer.mjs';
const lessons=Object.entries({...CLASSROOM,...CURRICULUM}).filter(([,c])=>c.text&&c.source).map(([id,c])=>({id,title:c.title,aliases:[id.replaceAll('-',' '),c.title.toLowerCase(),...(c.aliases||[])],text:c.text,simple:c.simple,source:c.source,secondary:c.secondary}));
lessons.push({id:'dewey',title:'Dewey Decimal Classification',aliases:['ddc','dewey decimal classification','ten main classes of the dewey decimal classification system','ten main classes of ddc','dewey decimal classification system'],text:DDC.map((v,i)=>i+'00 — '+v).join('\n'),source:CLASSROOM.dewey.source});
await writeFile(new URL('../public/scholi-offline-lessons.js',import.meta.url),'/* Generated from reviewed teaching notes. */\nwindow.SCHOLI_OFFLINE_LESSONS = '+JSON.stringify(lessons)+';\n');

const diagrams=Object.fromEntries(lessons.map(l=>[l.id,classroomDiagram(l.id)]).filter(([,d])=>d));
await writeFile(new URL('../public/scholi-offline-diagrams.js',import.meta.url),'/* Generated original classroom diagrams. */\nwindow.SCHOLI_OFFLINE_DIAGRAMS = '+JSON.stringify(diagrams)+';\n');
const presentation=await readFile(new URL('../lib/pipeline/presentation.mjs',import.meta.url),'utf8');
await writeFile(new URL('../public/scholi-presentation-core.js',import.meta.url),'/* Generated from shared presentation rules. */\n(function(root){\n'+presentation.replace(/^export /gm,'')+'\nroot.ScholiPresentation={suppliedChart,enrichAnswer};\n})(typeof window==="undefined"?globalThis:window);\n');

const academic=await readFile(new URL('../lib/pipeline/academic-profile.mjs',import.meta.url),'utf8');
await writeFile(new URL('../public/scholi-academic.js',import.meta.url),'/* Generated from shared academic inference rules. */\n(function(root){\n'+academic.replace(/^export /gm,'')+'\nroot.ScholiAcademic={inferAcademicLevel};\n})(typeof window==="undefined"?globalThis:window);\n');

const followup=await readFile(new URL('../lib/pipeline/followup-context.mjs',import.meta.url),'utf8');
await writeFile(new URL('../public/scholi-followup-context.js',import.meta.url),'/* Generated from shared follow-up rules. */\n(function(root){\n'+followup.replace(/^export /gm,'')+'\nroot.ScholiFollowupContext={contextualFollowUp,contextualMessages,questionLanguage,sessionWindow};\n})(typeof window==="undefined"?globalThis:window);\n');
