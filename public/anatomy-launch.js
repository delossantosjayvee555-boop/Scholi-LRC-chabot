(()=>{
  const topics=[
    ['breathing','diaphragm',/\b(?:diaphragm|diaphgram|dayapragm)\b/i],
    ['breathing','bronchi',/\b(?:bronchi|bronchus|bronchial tubes?)\b/i],
    ['breathing','trachea',/\b(?:trachea|windpipe)\b/i],
    ['breathing','',/\b(?:lungs?|respiratory system|breathing|inhale|exhale|baga|paghinga)\b/i],
    ['skeleton','skull',/\b(?:skull|cranium|bungo)\b/i],
    ['skeleton','ribs',/\b(?:ribs?|rib ?cage|tadyang)\b/i],
    ['skeleton','spine',/\b(?:spine|vertebrae|backbone|spinal column)\b/i],
    ['skeleton','femur',/\b(?:femur|thighbone)\b/i],
    ['skeleton','tibia',/\b(?:tibia|shinbone)\b/i],
    ['skeleton','humerus',/\b(?:humerus|upper arm bone)\b/i],
    ['skeleton','pelvis',/\b(?:pelvis|hip bones?)\b/i],
    ['skeleton','',/\b(?:skeleton|skeletal system|human bones|skeletal anatomy|bones of the body|kalansay|mga buto)\b/i],
    ['circulation','aorta',/\baorta\b/i],
    ['circulation','',/\b(?:human heart|the heart|heart (?:works|pump\w*|chambers?|function|anatomy)|circulatory system|cardiovascular system|blood circulation|ventricles?|atrium|puso)\b/i],
    ['digestion','stomach',/\b(?:stomach|sikmura)\b/i],
    ['digestion','liver',/\b(?:liver|atay)\b/i],
    ['digestion','small',/\bsmall intestine\b/i],
    ['digestion','colon',/\blarge intestine\b/i],
    ['digestion','esophagus',/\besophagus\b/i],
    ['digestion','',/\b(?:digestive system|digestion|intestines?|colon anatomy|esophagus|bituka)\b/i],
    ['urinary','kidneys',/\b(?:kidneys?|bato sa katawan)\b/i],
    ['urinary','',/\b(?:bladder|ureters?|urinary system|renal system)\b/i],
    ['breathing','',/\b(?:human anatomy|human body systems|anatomy model)\b/i]
  ];
  let opening=false;
  async function open(system,part){
    if(opening||document.documentElement.classList.contains('chat-locked'))return;
    opening=true;
    try{await (await import('/anatomy/lab.mjs')).launch(system,part)}
    catch{alert('The anatomy viewer could not load. Please check your connection and try again.')}
    finally{opening=false}
  }
  document.getElementById('anatomyLab').addEventListener('click',()=>open('breathing','diaphragm'));
  window.ScholiAnatomy={attach(row,question){
    const match=topics.find(t=>t[2].test(question));
    if(!match)return;
    const button=document.createElement('button');
    button.type='button';button.className='chip';button.textContent='Explore in 3D · Anatomy Lab';
    button.onclick=()=>open(match[0],match[1]);
    row.querySelector('.bub')?.append(button);
  }};
  function fromLink(){
    const match=/^#anatomy(?:\/(breathing|skeleton|circulation|digestion|urinary))?$/.exec(location.hash);
    if(!match)return;
    if(!document.documentElement.classList.contains('chat-locked'))return open(match[1]||'breathing',match[1]?'':'diaphragm');
    const observer=new MutationObserver(()=>{
      if(!document.documentElement.classList.contains('chat-locked')){observer.disconnect();fromLink()}
    });
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  }
  fromLink();
})();
