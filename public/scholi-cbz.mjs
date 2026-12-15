export async function readCbz(file){
 if(file.size>50*1024*1024)throw Error('Archive too large');
 const b=new Uint8Array(await file.arrayBuffer()),v=new DataView(b.buffer);
 let end=-1;for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--){if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===b.length){end=i;break}}
 if(end<0||v.getUint16(end+4,true)||v.getUint16(end+6,true))throw Error('Unsupported ZIP');
 const count=v.getUint16(end+10,true);let p=v.getUint32(end+16,true),total=0;const out=[];
 if(count>500||p>end||p+v.getUint32(end+12,true)!==end)throw Error('Invalid archive directory');
 for(let i=0;i<count;i++){
 if(p+46>end||v.getUint32(p,true)!==0x02014b50)throw Error('Invalid entry');
 const flags=v.getUint16(p+8,true),method=v.getUint16(p+10,true),compressed=v.getUint32(p+20,true),size=v.getUint32(p+24,true),n=v.getUint16(p+28,true),extra=v.getUint16(p+30,true),comment=v.getUint16(p+32,true),offset=v.getUint32(p+42,true);
 if(p+46+n+extra+comment>end)throw Error('Invalid entry length');
 const name=new TextDecoder().decode(b.subarray(p+46,p+46+n));p+=46+n+extra+comment;
 if(!/\.(png|jpe?g|webp)$/i.test(name))continue;
 if(flags&1||![0,8].includes(method)||size>20*1024*1024||(total+=size)>100*1024*1024||out.length>=100)throw Error('Unsupported or oversized image');
 if(offset+30>b.length||v.getUint32(offset,true)!==0x04034b50)throw Error('Invalid local header');
 const start=offset+30+v.getUint16(offset+26,true)+v.getUint16(offset+28,true);if(start+compressed>end)throw Error('Invalid data');
 let data=b.slice(start,start+compressed);
 if(method===8){const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();const chunks=[];let length=0;try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>size)throw Error('Expanded size exceeded');chunks.push(value)}}finally{await reader.cancel()}data=new Uint8Array(length);let pos=0;for(const chunk of chunks){data.set(chunk,pos);pos+=chunk.length}}
 if(data.length!==size)throw Error('Invalid image size');
 const ext=name.split('.').pop().toLowerCase(),type=ext==='png'?'image/png':ext==='webp'?'image/webp':'image/jpeg';
 const valid=type==='image/png'?data.length>=8&&[137,80,78,71,13,10,26,10].every((x,i)=>data[i]===x):type==='image/jpeg'?data[0]===255&&data[1]===216&&data[2]===255:data.length>=12&&String.fromCharCode(...data.slice(0,4))==='RIFF'&&String.fromCharCode(...data.slice(8,12))==='WEBP';
 if(!valid)throw Error('Invalid image signature');
 out.push(new File([data],name.split(/[\\/]/).pop(),{type}));
 }
 if(!out.length)throw Error('No supported images');return out.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
}
