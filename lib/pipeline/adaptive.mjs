import {questionLanguage} from './followup-context.mjs';
/** Optional, session-only learning preferences, never identity or school grade records. */
import {CLASSROOM} from './classroom.mjs';
import {CURRICULUM} from './curriculum.mjs';
import {academicProfiles,subjects,approaches,inferAcademicLevel} from './academic-profile.mjs';
const levels=['standard','primary','intermediate','advanced',...Object.keys(academicProfiles)];
const langs=['english','filipino','taglish'];
export function learningPreferences(raw={},text=''){
 const q=String(text||'');
 const g=q.match(/\b(?:for|pang|grade level)\s*(?:grade|baitang)\s*((?:1[0-2]|[1-9]))\b|\b(?:grade|baitang)\s*((?:1[0-2]|[1-9]))\b/i);
 const explicitLanguage=questionLanguage(q);
 const value=g?Number(g[1]||g[2]):null;
 return {level:value?(value<=3?'primary':value<=6?'intermediate':value<=10?'junior-high':'senior-high'):levels.includes(raw?.level)&&raw.level!=='standard'?raw.level:inferAcademicLevel(q),language:explicitLanguage||(langs.includes(raw?.language)?raw.language:'english'),...(subjects.includes(raw?.subject)&&raw.subject!=='auto'?{subject:raw.subject}:{}),...(approaches.includes(raw?.approach)&&raw.approach!=='auto'?{approach:raw.approach}:{})};
}
export function stripLearningModifiers(text){
 return String(text).replace(/\b(?:for|pang)\s*(?:grade|baitang)\s*(?:1[0-2]|[1-9])\b/gi,'').replace(/\b(?:in|sa)\s+(?:english|filipino|tagalog|taglish)\b/gi,'').replace(/^ipaliwanag\s+(?:ang\s+)?/i,'Explain ').replace(/^ano ang\s+/i,'What is ').replace(/\s+([?.!])/g,'$1').replace(/\s+/g,' ').trim();
}
const filipino={
 seasons:['Nakakiling ang aksis ng Daigdig. Habang umiikot ito sa Araw, nagbabago ang haba ng araw at ang anggulo ng sikat ng araw sa bawat hemispero.','Sa Hunyo, tag-init sa Canada at taglamig sa Australia.'],
 'weather-climate':['Ang panahon ay kalagayan ng atmospera sa isang lugar at oras. Ang klima ay padron ng panahon sa loob ng maraming taon.','Ang ulan ngayong hapon ay halimbawa ng panahon. Ang karaniwang dami ng ulan sa loob ng maraming taon ay bahagi ng klima.'],
 fractions:['Ang fraction o praksiyon ay bahagi ng isang buo na hinati sa magkakapantay na piraso. Sa 3/4, ang 3 ay bilang ng pirasong kinukuha; ang 4 ay bilang ng lahat ng pantay na piraso.','Kung may walong pantay na hiwa ng pizza at kumain ka ng dalawa, 2/8 o 1/4 ang nakain mo.'],
 decimals:['Ang decimal ay paraan ng pagsulat ng bahagi ng isang buo. Ang 0.35 ay 35/100.','Mas malaki ang 0.70 kaysa 0.35.'],
 percentages:['Ang porsiyento ay bilang sa bawat 100. Ang 50% ay kalahati.','Ang 10% ng 60 ay 6.'],
 'food-chain':['Ipinapakita ng food chain ang daloy ng enerhiya mula sa isang organismo patungo sa isa pa. Gumagawa ng pagkain ang halaman; kumakain ang mga hayop ng halaman o ibang hayop.','Damo → tipaklong → palaka.'],
 'moon-phases':['Nagbabago ang nakikitang bahagi ng Buwan na naiilawan ng Araw habang umiikot ito sa Daigdig. Hindi nagbabago ang tunay na hugis nito.','Sa full Moon, halos buong nakaharap na bahagi ay naiilawan.'],
 inertia:['Ang inertia ay ang hilig ng bagay na manatiling nakahinto o magpatuloy sa parehong galaw kung walang netong puwersang kumikilos dito.','Mananatiling nakahinto ang bola hanggang may puwersang magpapagalaw dito.'],
 agreement:['Sa English, kailangang magtugma ang subject at verb. Sa simple present, karaniwang may -s o -es ang verb para sa third-person singular subject.','The dog runs. The dogs run.'],
 'primary-sources':['Ang primary source ay orihinal o direktang ebidensiya. Ang secondary source ay nagpapaliwanag o nagsusuri ng ebidensiya.','Ang talaarawan ng nakasaksi sa pangyayari ay maaaring primary source; ang aklat na nagpapaliwanag nito ay maaaring secondary source.'],
 'online-safety':['Panatilihing pribado ang password, tirahan at numero ng telepono. Magtanong sa pinagkakatiwalaang nakatatanda bago magbukas ng kahina-hinalang link.','Kung may humihingi ng tirahan mo sa game chat, huwag itong ibigay.'],
 independence:['Ipinahayag ang kalayaan ng Pilipinas noong Hunyo 12, 1898 sa Kawit, Cavite. Hindi natapos agad ang lahat ng pakikibaka para sa soberanya.','Ang Kawit ay lugar na kaugnay ng proklamasyon.'],
 photosynthesis:['Gumagamit ang mga halaman ng liwanag, tubig at carbon dioxide upang makagawa ng asukal. Naglalabas din sila ng oxygen.','Ang chlorophyll sa dahon ay tumutulong sa pagsipsip ng liwanag.'],
 'water-cycle':['Pinapainit ng Araw ang tubig at nagiging singaw ang ilan. Lumalamig ang singaw, nabubuo ang mga ulap at bumabagsak ang ulan.','Naiipon ang tubig sa lupa at muling umiikot ang proseso.'],
 'solar-system':['Binubuo ng Araw at mga bagay na umiikot dito ang solar system. May walong planeta.','Ang Daigdig ay isa sa walong planeta.'],
 'plant-cell':['Ang plant cell ay may cell wall na nagbibigay-suporta, nucleus, cell membrane at iba pang bahagi. Ang chloroplast ay tumutulong sa photosynthesis.','Ang central vacuole ay nag-iimbak ng tubig.'],
 'human-evolution':['Ang ebolusyon ng tao ay pagbabago sa mga populasyon ng ating mga ninuno sa napakahabang panahon. Ang tao at kasalukuyang chimpanzee ay may pangkaraniwang ninunong extinct na.','Ang fossil at DNA ay ebidensiyang ginagamit ng mga siyentipiko.'],
 dewey:['Ang Dewey Decimal Classification ay sistema ng pag-aayos ng mga aklat ayon sa paksa. May sampung pangunahing klase.','Ang 500 ay Science at ang 900 ay History and Geography.'],
};
const taglish={
 photosynthesis:['Sa photosynthesis, ginagamit ng plants ang light energy para gawing sugar ang tubig at carbon dioxide. Oxygen ang isa pang produkto ng prosesong ito.','Sa dahon, ang chlorophyll ang sumisipsip ng light energy.'],
 'water-cycle':['Sa water cycle, ang init ng araw ang tumutulong sa evaporation ng tubig. Kapag lumamig ang water vapor, puwede itong maging maliliit na patak sa ulap.','Kapag bumigat ang mga patak, bumabagsak sila bilang rain.'],
 fractions:['Ang fraction ay bahagi ng isang whole na hinati sa equal parts. Sa 3/4, tatlo sa apat na pantay na bahagi ang tinutukoy.','Kung may eight equal slices ang pizza, 3/8 ang tatlong slice.']
};
export function lessonPresentation(card,preferences,explicitSimple=false){
 const id=Object.entries({...CLASSROOM,...CURRICULUM}).find(([,c])=>c===card)?.[0];
 const simple=explicitSimple||preferences.level==='primary';
 const translated=preferences.language!=='english'&&((preferences.language==='taglish'&&taglish[id])||filipino[id]);
 const text=translated?translated[0]:simple&&card.simple?card.simple:card.text;
 const chunks=text.split(/(?<=[.!?])\s+(?=[A-ZÀ-ÖØ-Þ])/).filter(Boolean);
 const summary=(!explicitSimple&&chunks.length>1)?chunks[0]:text;
 const detail=(!explicitSimple&&chunks.length>1)?chunks.slice(1).join(' '):'';
 const example=translated?translated[1]:!explicitSimple&&card.example?card.example:'';
 const lang=preferences.language;
 const heading=lang==='english'?'Learning guide':lang==='filipino'?'Gabay sa pag-aaral':'Learning guide';
 return {summary,detail,example,heading,translated:!!translated,practicePrompt:preferences.level==='advanced'?(lang==='english'?'Explain the concept in your own words and give a different example.':'Ipaliwanag ang konsepto sa sariling salita at magbigay ng ibang halimbawa.'):'',language:translated?lang:'english'};
}
export function structuredReply(summary,sections=[],takeaway='',label='General knowledge'){
 return label+': '+summary+(sections.length?'\n\n'+sections.filter(x=>x.body).map(x=>'## '+x.title+'\n'+x.body).join('\n\n'):'')+(takeaway?'\n\n> '+takeaway:'');
}
