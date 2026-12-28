import generate from './qrcode.mjs';

export function privateIP(value){
 const parts=value.split('.');
 if(parts.length!==4||!parts.every(x=>/^(0|[1-9]\d{0,2})$/.test(x)&&Number(x)<=255))return false;
 const [a,b]=parts.map(Number);
 return a===10||(a===192&&b===168)||(a===172&&b>=16&&b<=31);
}
const portOK=port=>Number.isInteger(port)&&port>=1024&&port<=65535;
export async function detectSchoolIP(number,port){
 if(typeof number!=='string'||!/^[1-9][0-9]{5}$/.test(number)||!portOK(port))throw Error('Check the school number and port.');
 // Only contact the launcher on the current machine. No school session is sent.
 const response=await fetch('http://127.0.0.1:'+port+'/scholinexus/wifi/'+number,{
  credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',
  signal:AbortSignal.timeout(8000)
 });
 if(!response.ok)throw Error('Launcher unavailable.');
 const data=await response.json();
 if(data?.number!==number||data.port!==port||typeof data.ip!=='string'||!privateIP(data.ip))throw Error('Launcher does not match this school.');
 return data.ip;
}
export function wifiLauncher(template,number,port,plain){
 if(!/^[1-9][0-9]{5}$/.test(number)||!portOK(port))throw Error('Check the school number and port.');
 return template.replace('__SCHOOL_NUMBER__',number).replace('__SCHOOL_PORT__',String(port)).replace('__PLAIN__',String(!!plain));
}
function download(blob,name){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download=name;a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
export function qrCanvas(url){
 const qr=generate(0,'M');qr.addData(url);qr.make();
 const size=qr.getModuleCount(),scale=10;
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=(size+8)*scale;
 canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Scan to open school sign-in');
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle='#071629';
 for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(qr.isDark(y,x))ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
 return canvas;
}

export function sharingPanel(p,s,number,{api,el,btn,field,check,add,select},canManage=true){
 const args={school:s.slug,schoolId:s.id};
 const active=s.enabled&&Date.parse(s.license_until)>Date.now()&&s.subscription_status!=='awaiting_payment';
 const main=el('div',undefined,'schoolShare');p.append(main);
 function draw(){
  main.replaceChildren();
  const intro=el('section',undefined,'tile');
  main.append(intro);
  if(!number){
   if(!canManage){intro.append(el('p','Ask the platform owner to activate a school number.'));return;}
   intro.append(el('h3','School sign-in number'),el('p','Create a public six-digit address for '+s.name+'. Anyone with the link can see the school name. Members still need to sign in.'));
   if(!active){intro.append(el('p','Activate the school license before sharing.'));return;}
   intro.append(btn('Create school number',async()=>{
    if(!confirm('Make a public sign-in link for '+s.name+'? This does not grant membership.'))return;
    number=(await api('enableSchoolShare',args)).number;draw();
   }));
   return;
  }
  const disable=btn('Disable school number',async()=>{
   if(!confirm('Disable '+number+' for '+s.name+'? Links and QR codes using this number will stop working. Memberships will stay the same.'))return;
   await api('disableSchoolShare',{...args,number});number=null;draw();
  },'ghost');
  disable.hidden=!canManage;
  intro.append(el('small','SCHOOL NUMBER'),el('strong',number,'schoolNumber'),el('p',s.name));
  if(!active){intro.append(el('p','This link is inactive until the school license is active.'),disable);return;}
  const mode=select(intro,'Share via',[['web','Internet · anywhere'],['wifi','School Wi-Fi · local address']]);
  const image=check(intro,'Include preview image',true);
  const showQR=check(intro,'Show QR code',true);
  const lan=el('div');intro.append(lan);
  lan.append(el('h3','Connect this school computer'),el('p','Connect to school Wi-Fi. Download the launcher and run it with Node.js 22 or later. Leave the terminal open.'));
  const port=field(lan,'Local port','number','9500');port.min='1024';port.max='65535';port.required=true;
  const filename='scholinexus-'+number+'.cjs';
  lan.append(btn('Download Wi-Fi launcher',async()=>{
   if(!port.reportValidity())return;
   const chosenPort=Number(port.value),plain=!image.checked;
   const file=await fetch('/staff/school-wifi.txt',{redirect:'error'});
   if(!file.ok)throw Error('Launcher unavailable.');
   const template=await file.text();
   if(!lan.isConnected||lan.hidden||chosenPort!==Number(port.value)||plain!==!image.checked)return;
   const code=wifiLauncher(template,number,chosenPort,plain);
   download(new Blob([code],{type:'application/octet-stream'}),filename);
  },'ghost'),el('code','node '+filename),el('p','If prompted, choose the school network. Then detect the address on this computer. Allow local network access if your browser asks.'));
  const connection=el('p');connection.setAttribute('role','status');
  const detect=btn('Detect school IP',()=>connect());
  lan.append(detect,connection);
  const host=field(lan,'School computer IPv4 address');host.placeholder='192.168.1.125';host.autocomplete='off';
  lan.append(el('p','If using another device, enter the IP printed by the launcher. Keep the port private. Devices need internet and access to each other. Press Ctrl+C to stop.','muted'));
  let generation=0,refresh,automatic=false;
  function disconnect(){
   clearTimeout(refresh);
   generation++;
   if(automatic)host.value='';
   automatic=false;
   connection.textContent='';
  }
  async function connect(recheck=false){
   if(!lan.isConnected||mode.value!=='wifi')return;
   if(!port.reportValidity())return;
   const current=++generation,selectedPort=Number(port.value);
   clearTimeout(refresh);
   if(!recheck){
    host.value='';automatic=false;update();
    connection.textContent='Checking the launcher for school '+number+'…';
   }
   try{
    const ip=await detectSchoolIP(number,selectedPort);
    if(current!==generation||!lan.isConnected)return;
    automatic=true;
    if(host.value!==ip){host.value=ip;update();}
    connection.textContent='Detected '+ip+' for school '+number+'.';
    refresh=setTimeout(()=>connect(true),15000);
   }catch{
    if(current!==generation||!lan.isConnected)return;
    disconnect();update();
    connection.textContent='No matching launcher found. Check local network permission in your browser and run the latest download for school '+number+' on port '+selectedPort+'. Retry or enter its IP below.';
   }
  }
  const output=el('section',undefined,'tile shareResult');main.append(output);
  const logo=el('img');logo.src='/staff/owl.svg';logo.alt='ScholiNexus owl';logo.width=logo.height=62;
  const preview=add(el('div',undefined,'sharePreview'),logo,add(el('div'),el('strong',s.name),el('p','ScholiNexus · School sign-in')));
  const target=field(output,'Shareable link','url');target.readOnly=true;
  const actions=el('div',undefined,'row'),qr=el('div',undefined,'shareQR'),note=el('p',undefined,'muted');
  const status=el('p');status.setAttribute('role','status');
  const copy=btn('Copy link',async()=>{
   try{await navigator.clipboard.writeText(target.value);status.textContent='Link copied.';}
   catch{target.select();status.textContent='Copy the selected link.';}
  });
  const open=el('a','Open link');open.target='_blank';open.rel='noopener noreferrer';
  actions.append(copy,open);
  if(navigator.share)actions.append(btn('Share link',async()=>{
   try{await navigator.share({title:s.name+' · ScholiNexus',url:target.value});}
   catch(e){if(e.name!=='AbortError')throw e;}
  },'ghost'));
  output.prepend(preview);output.append(actions,status,qr,note,disable);
  function update(){
   const local=mode.value==='wifi',ip=host.value.trim();
   lan.hidden=!local;logo.hidden=!image.checked;
   const valid=!local||(privateIP(ip)&&portOK(Number(port.value)));
   const path='/s/'+number+(image.checked?'':'/plain');
   const origin=local?'http://'+ip+':'+Number(port.value):'https://scholinexus.com';
   target.value=valid?origin+path:'';
   actions.hidden=!valid;
   if(valid)open.href=target.value;else open.removeAttribute('href');
   status.textContent=valid?'':ip?'Enter a private IPv4 address and a port from 1024 to 65535.':'Detect the school IP to generate your Wi-Fi link and QR code.';
   note.textContent=local?(valid?'You can also type '+origin+'/ using the preview setting saved at download. ':'')+'The Wi-Fi link forwards to secure sign-in. Messaging apps outside the network cannot fetch its preview. Download again if you change the port.':'The image setting applies to this link. Messaging apps control thumbnail display and caching.';
   qr.replaceChildren();
   if(showQR.checked&&valid){
    const canvas=qrCanvas(target.value);
    qr.append(canvas,btn('Download QR code',()=>canvas.toBlob(blob=>download(blob,'school-'+number+'-'+mode.value+'.png')),'ghost'));
   }
  }
  mode.onchange=()=>{disconnect();update();};
  image.onchange=showQR.onchange=update;
  port.oninput=()=>{disconnect();update();};
  host.oninput=()=>{automatic=false;disconnect();update();};
  update();
 }
 draw();
}
