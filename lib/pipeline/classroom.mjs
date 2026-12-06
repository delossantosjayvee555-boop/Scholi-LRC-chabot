/** Reviewed introductory teaching notes and original, fixed-label classroom diagrams.
 * These are authored explanations, not copied extracts or AI-generated illustrations.
 */
import {CURRICULUM} from './curriculum.mjs';
const oc='https://www.oclc.org/content/dam/oclc/dewey/resources/summaries/deweysummaries.pdf#page=9';
const open='https://openstax.org/books/biology-2e/pages/';
const source=(author,year,title,url,reference)=>({author,year,title,url,reference:reference||author+'. ('+year+'). '+title+'. '+url});
const bio=(title,url)=>source('Clark et al.','2018',title,url,'Clark, M. A., Douglas, M., & Choi, J. (2018). '+title+'. In Biology 2e. OpenStax. '+url);
export const CLASSROOM = {
 photosynthesis:{match:/^(?:what is|explain|describe|how does)\s+photosynthesis(?:\s+work)?(?:\s+in (?:simple|easy) (?:words|terms))?(?:\s+and\s+(?:show me|give me|draw)\s+(?:a )?(?:labell?ed )?(?:diagram|picture|image))?[?.!]*$/i,
 title:'Photosynthesis',simple:'A plant makes its own food. Its leaves take in sunlight and air, and its roots take in water. The plant makes sugar and lets out oxygen.',text:'Plants use light energy to make sugars. Leaves absorb sunlight using chlorophyll in chloroplasts. Water comes from the roots and carbon dioxide comes from the air. The plant uses these to make sugars for growth and releases oxygen.\n\nRemember: light energy + water + carbon dioxide → sugars + oxygen.',
 source:bio('Overview of photosynthesis',open+'8-1-overview-of-photosynthesis'),labels:['Sunlight','Water','Carbon dioxide','Leaf: photosynthesis','Sugar (food)','Oxygen']},
 'water-cycle':{match:/^(?:what is|explain|describe|how does)\s+(?:the )?water cycle(?:\s+work)?(?:\s+and\s+(?:show me|draw)\s+(?:a )?(?:labell?ed )?(?:diagram|picture))?[?.!]*$/i,title:'The water cycle',simple:'The Sun warms water and turns some of it into vapor. The vapor forms clouds. Rain falls back to the ground. Then it starts again.',text:'Water moves continually around Earth. Heat from the Sun helps water evaporate. Water vapor cools and condenses into tiny droplets in clouds. Precipitation returns water to Earth, where it collects, flows or soaks into the ground. The cycle continues.',source:source('U.S. Geological Survey','n.d.','Water cycle','https://www.usgs.gov/special-topics/water-science-school/water-cycle'),labels:['Evaporation','Condensation','Precipitation','Collection and runoff']},
 'solar-system':{match:/^(?:what is|explain|describe)\s+(?:the )?solar system(?:\s+and\s+(?:show me|draw)\s+(?:a )?(?:labell?ed )?(?:diagram|picture))?[?.!]*$/i,title:'Our solar system',simple:'Our solar system is the Sun and everything that travels around it, including eight planets. Earth is one of those planets.',text:'The solar system includes the Sun and objects that orbit it. The eight planets, moving outward from the Sun, are Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus and Neptune. The solar system also includes moons, dwarf planets, asteroids and comets.',source:source('National Aeronautics and Space Administration','n.d.','About the planets','https://science.nasa.gov/solar-system/planets/'),labels:['Sun','Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune']},
 'plant-cell':{match:/^(?:what is|explain|describe)\s+(?:a |the )?plant cell(?:\s+and\s+(?:show me|draw)\s+(?:a )?(?:labell?ed )?(?:diagram|picture))?[?.!]*$/i,title:'A plant cell',simple:'A plant is made of tiny cells. A cell wall helps each cell keep its shape, and green parts called chloroplasts help it make food from sunlight.',text:'Plant cells contain a nucleus, cytoplasm and a cell membrane. A strong cell wall helps support the cell. A large central vacuole stores water and helps the cell stay firm. In green plant tissues, chloroplasts use light energy during photosynthesis.',source:bio('Eukaryotic cells',open+'4-3-eukaryotic-cells'),labels:['Cell wall','Cell membrane','Nucleus','Central vacuole','Chloroplasts']},
 'human-evolution':{match:/^(?:what is|explain|describe)\s+human evolution[?.!]*$/i,title:'Human evolution',simple:'Humans have changed over a very long time. Fossils and DNA help scientists learn about earlier humans and their relatives.',text:'Human evolution describes how ancestral human populations changed over millions of years. Humans and living chimpanzees share an extinct common ancestor; humans did not descend from chimpanzees alive today. Walking upright evolved before the larger brains of later human species. Homo sapiens appeared in Africa about 300,000 years ago. Fossils and DNA help scientists learn about the branching human family tree.',source:source('Smithsonian Institution','n.d.-a','Introduction to human evolution','https://humanorigins.si.edu/education/introduction-human-evolution'),secondary:source('Smithsonian Institution','n.d.-b','Homo sapiens','https://humanorigins.si.edu/evidence/human-fossils/species/homo-sapiens'),labels:[]},
 dewey:{title:'The ten Dewey classes',source:source('OCLC','n.d.','Dewey Decimal Classification: Summaries',oc),labels:['000 Computers & information','100 Philosophy & psychology','200 Religion','300 Social sciences','400 Language','500 Science','600 Technology','700 Arts & recreation','800 Literature','900 History & geography']},
};
export function classroomLesson(text) {return Object.values(CLASSROOM).find(c=>c.match?.test(String(text).trim()))||null;}
export function classroomReference(c,secondary=false) {
 const s=secondary?c.secondary:c.source;return {id:secondary?'CURATED2':'CURATED',kind:'educational',text:s.reference,intext:'('+s.author+', '+s.year+')',url:s.url};
}
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const text=(x,y,t,size=23,color='#153047',anchor='middle',weight=600)=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" font-family="Arial,sans-serif" text-anchor="'+anchor+'" font-weight="'+weight+'">'+esc(t)+'</text>';
const box=(x,y,w,h,label,fill='#e3f2e7')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="14" fill="'+fill+'" stroke="#27576b" stroke-width="2"/>'+text(x+w/2,y+h/2+7,label,22);
const arrow=(x1,y1,x2,y2)=>'<path d="M '+x1+' '+y1+' L '+x2+' '+y2+'" stroke="#426f85" stroke-width="4" fill="none" marker-end="url(#arrow)"/>';
export function classroomDiagram(id) {
 const c=CLASSROOM[id]||CURRICULUM[id];if(!c?.labels.length)return null;
 let content='',height=420,note='Conceptual diagram • not to scale';
 if(id==='photosynthesis'){
  content=box(30,100,215,60,'Sunlight','#fff4c6')+box(30,180,215,60,'Water','#dcecff')+box(30,260,215,60,'Carbon dioxide','#e9edf2')+box(315,175,245,78,'Leaf: photosynthesis','#bce5c7')+box(630,135,220,65,'Sugar (food)','#fff4c6')+box(630,245,220,65,'Oxygen','#dcecff')+arrow(245,130,315,194)+arrow(245,210,315,210)+arrow(245,290,315,237)+arrow(560,195,630,167)+arrow(560,236,630,277);
 } else if(id==='water-cycle'){
  content=box(50,108,350,75,'Evaporation','#dcecff')+box(480,108,350,75,'Condensation','#e9edf2')+box(480,248,350,75,'Precipitation','#dcecff')+box(50,248,350,75,'Collection and runoff','#bce5c7')+arrow(400,145,480,145)+arrow(655,183,655,248)+arrow(480,285,400,285)+arrow(225,248,225,183);
 } else if(id==='solar-system'){
  height=390; note='Order from the Sun • sizes and distances not to scale';
  const colors=['#eab944','#a9a9a9','#e4b88a','#3896d3','#b95c48','#d6a47b','#d6c180','#97d7dc','#5576b5'];
  const radii=[34,12,18,19,15,30,25,21,21];
  c.labels.forEach((l,i)=>{const x=52+i*97;content+='<circle cx="'+x+'" cy="190" r="'+radii[i]+'" fill="'+colors[i]+'" stroke="#30485a" stroke-width="2"/>'+text(x,250,l,16);if(i===6)content+='<ellipse cx="'+x+'" cy="190" rx="35" ry="9" fill="none" stroke="#9a855b" stroke-width="4" transform="rotate(-18 '+x+' 190)"/>';});
 } else if(id==='plant-cell'){
  content='<rect x="50" y="100" width="470" height="255" rx="40" fill="#a9dbb3" stroke="#356d38" stroke-width="9"/><rect x="65" y="115" width="440" height="225" rx="31" fill="#e5f7df" stroke="#4c9270" stroke-width="4"/><ellipse cx="200" cy="215" rx="75" ry="63" fill="#d3bde7" stroke="#644790" stroke-width="3"/><rect x="285" y="145" width="165" height="155" rx="25" fill="#c6defa" stroke="#4e77a9" stroke-width="3"/><ellipse cx="155" cy="310" rx="32" ry="12" fill="#68b96b"/><ellipse cx="340" cy="120" rx="32" ry="12" fill="#68b96b"/>'+text(200,222,'Nucleus',20)+text(367,215,'Central',20)+text(367,239,'vacuole',20)+text(665,113,'Cell wall',22)+arrow(600,109,520,109)+text(665,157,'Cell membrane',22)+arrow(600,151,505,151)+text(665,305,'Chloroplasts',22)+arrow(600,299,188,310);
 } else if(id==='fractions'){
  height=360;note='Three of four equal parts are shaded.';
  for(let i=0;i<4;i++)content+='<rect x="'+(100+i*170)+'" y="110" width="170" height="110" fill="'+(i<3?'#bce5c7':'#fff')+'" stroke="#27576b" stroke-width="3"/>';
  content+=text(440,262,'3/4 = three fourths',29)+text(440,296,'Numerator: 3 • Denominator: 4',22);
 } else if(id==='food-chain'){
  height=330;note='Example food chain • arrows show energy transfer';
  content=box(24,125,244,90,'Grass (producer)','#bce5c7')+box(317,125,245,90,'Grasshopper','#fff4c6')+box(612,125,245,90,'Frog (consumer)','#dcecff')+arrow(268,170,317,170)+arrow(562,170,612,170);
  content+=text(440,243,'Grasshopper: primary consumer',20);
 } else if(id==='dewey'){
  height=500; note='Use the main class to start, then narrow the subject.';
  c.labels.forEach((l,i)=>{const x=i<5?30:460,y=100+(i%5)*67;content+=box(x,y,390,53,l,i%2?'#e7eff9':'#e4f4e5');});
 }
 if(!content)return null;
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 '+height+'" width="880" height="'+height+'"><defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="#426f85"/></marker></defs><rect width="880" height="'+height+'" rx="22" fill="#f8fbff"/>'+text(440,50,c.title,32)+content+text(440,height-24,note,18,'#526477','middle',400)+'</svg>';
 return {title:c.title,alt:c.title+': '+c.labels.join(', '),mime:'image/svg+xml',image_data:Buffer.from(svg).toString('base64'),source_title:c.source.title,source_url:c.source.url,notice:note,kind:'classroom-diagram'};
}
