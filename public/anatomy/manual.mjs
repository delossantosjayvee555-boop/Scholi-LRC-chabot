import {chapters} from './lesson.mjs';
import {systems,guide} from './guide.mjs';

// Questions progress from recognizing a structure to explaining its role.
export const challenges={
  breathing:[
    ['Which tube is your windpipe?','trachea','It carries air from your throat toward your lungs.'],
    ['Which muscle moves down when you breathe in?','diaphragm','When this muscle moves down, there is more room for the lungs to expand.'],
    ['Which branches send air from the windpipe into the two lungs?','bronchi','Each main bronchus leads to one lung and divides into smaller airways.']
  ],
  skeleton:[
    ['Which bones protect your brain?','skull','Your skull forms a hard shell around your brain.'],
    ['Which bone runs from your hip to your knee?','femur','The femur supports your weight in your thigh.'],
    ['What cushions the bones along your backbone?','discs','These flexible pads help absorb shocks when you move.']
  ],
  circulation:[
    ['Which large artery carries blood from the heart to the body?','aorta','The heart pumps blood into this large blood vessel.'],
    ['Which upper chamber receives blood returning from the body?','rightatrium','Blood from the body enters this chamber before moving into the right ventricle.'],
    ['Which chamber receives oxygen-rich blood from the lungs?','leftatrium','Blood then flows to the left ventricle, which pumps it to the body.']
  ],
  digestion:[
    ['Where does food get churned after you swallow it?','stomach','Muscles here mix food with digestive juices.'],
    ['Where do most nutrients from food enter the body after digestion?','small','Tiny folds and finger-like villi help this organ absorb nutrients.'],
    ['Which organ makes bile to help digest fats?','liver','Bile breaks large drops of fat into smaller drops so enzymes can work more easily.']
  ],
  urinary:[
    ['Where is urine stored until you go to the bathroom?','bladder','This stretchy organ fills up like a small balloon.'],
    ['Which pair of organs filters blood to make urine?','kidneys','They remove wastes and extra water from blood.'],
    ['Which tubes use muscle contractions to carry urine to storage?','ureters','Waves of muscle movement push urine from the kidneys to the bladder.']
  ]
};

export const manualMarkup=`
<dialog id="manual" aria-labelledby="manualTitle">
  <div class="manualTop"><strong id="manualTitle">Anatomy guide</strong><button id="returnLab">← Back to model</button></div>
  <div class="pages">
    <div class="intro"><small>FIRST EXPLORATION</small><h3>What happens inside your body?</h3>
      <ol><li>Choose a body system below. Tap a part to see its name and job.</li>
      <li>Drag to turn it. Pinch or press + to zoom. Try Isolate to see one part alone.</li>
      <li>Choose Restore system, then Animate. Pause and drag the time slider to study one moment.</li></ol>
      <button id="hearManual">Listen to steps</button><span id="readStatus" role="status"></span>
    </div>
    <div class="settings"><label>Grade <select id="level"><option>1–2</option><option>3–4</option><option>5–6</option></select></label>
    <label>Graphics <select id="detail"><option value="low">Low</option><option value="auto" selected>Auto</option><option value="high">High</option></select></label>
    <label><input type="checkbox" id="still"> Reduce motion</label>
    <label><input type="checkbox" id="outline" checked> Outline parts</label></div>
    <div class="challenge"><small id="topic"></small><h3 id="question"></h3><div id="answers"></div>
    <p id="feedback" role="status"></p><button id="seeAnswer" hidden>Find it in 3D →</button></div>
    <h3>Body systems &amp; structures</h3>
    <input id="lookup" type="search" placeholder="Search parts, like lung or windpipe" aria-label="Search structures">
    <p id="matches" role="status"></p><div id="directory"></div>
    <details><summary>How to read the model</summary>
    <p>The bright outline shows the part you picked. A cutaway lets you see through other parts. Show all restores the whole system. Paths show direction. The colors and timing are teaching aids.</p>
    <p>Present visits each part in order. Voice on reads the lesson aloud. Use the speed menu to slow it down. Choose Low graphics if the model moves slowly.</p>
    <p>Use the arrow keys to rotate. Hold Shift with an arrow to move the view. Press 0 to reset.</p></details>
  </div>
</dialog>`;

export function bindManual({$,system,open,pause,narration,redraw,view,motion}){
  const panel=$('#manual'),level=$('#level'),directory=$('#directory');
  const button=(label,action)=>{
    const el=document.createElement('button');
    el.textContent=label;el.onclick=action;
    return el;
  };
  function visit(name,id=''){
    panel.close();
    open(name,id);
  }
  function outline(){
    const query=$('#lookup').value.trim().toLowerCase();
    let total=0;
    directory.replaceChildren();
    for(const [name,keys] of Object.entries(chapters)){
      const [title,full]=systems[name];
      const found=keys.filter(key=>[title,full,...guide[key].slice(0,2)].join(' ').toLowerCase().includes(query));
      if(!found.length)continue;
      total+=found.length;
      const item=document.createElement('details'),summary=document.createElement('summary');
      item.open=!!query||name===system();
      summary.textContent=title+' · '+found.length;
      item.append(summary,button('Whole system →',()=>visit(name)));
      for(const id of found)item.append(button(guide[id][0],()=>visit(name,id)));
      directory.append(item);
    }
    $('#matches').textContent=total ? total+' matching structure'+(total===1?'':'s') : 'No match. Try a shorter word.';
  }
  function quiz(){
    const key=system(),n=level.selectedIndex,[question,answer,why]=challenges[key][n];
    $('#topic').textContent=systems[key][0]+' · Grades '+level.value;
    $('#question').textContent=question;
    $('#feedback').textContent='';
    $('#seeAnswer').hidden=true;
    $('#seeAnswer').onclick=()=>visit(key,answer);
    const options=chapters[key].filter(id=>id!==answer).slice(0,2);
    options.splice((n+Object.keys(chapters).indexOf(key))%3,0,answer);
    $('#answers').replaceChildren(...options.map(id=>button(guide[id][0],()=>{
      const right=id===answer;
      $('#feedback').textContent=right?'Yes! '+why:'Try again. '+guide[id][1];
      $('#seeAnswer').hidden=!right;
    })));
  }
  level.onchange=quiz;
  $('#lookup').oninput=outline;
  $('#still').onchange=e=>motion(e.target.checked);
  $('#outline').onchange=e=>{view.outline=e.target.checked;redraw()};
  $('#detail').onchange=e=>{view.detail=e.target.value;redraw()};
  $('#manualButton').onclick=()=>{
    pause();quiz();$('#lookup').value='';outline();
    panel.showModal();$('.pages').scrollTop=0;
  };
  $('#returnLab').onclick=()=>panel.close();
  const steps=Array.from(panel.querySelectorAll('li'));
  function mark(index){
    steps.forEach((li,i)=>li.classList.toggle('current',i===index));
    $('#readStatus').textContent=index<0?'':'Step '+(index+1)+' of '+steps.length;
  }
  function stop(){
    narration.stop();mark(-1);
    $('#hearManual').textContent='Listen to steps';
  }
  panel.onclose=stop;
  $('#hearManual').onclick=()=>{
    const b=$('#hearManual');
    if(b.textContent==='Stop reading'){stop();return}
    b.textContent='Stop reading';
    narration.read(steps.map(li=>li.textContent),true,mark,stop);
  };
}
