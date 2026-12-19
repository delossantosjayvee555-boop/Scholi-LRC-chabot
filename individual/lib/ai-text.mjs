import {AsyncLocalStorage} from 'node:async_hooks';
import {service} from './relay.mjs';
export const context=new AsyncLocalStorage();
export const providerOrder=()=>['scholi'];
export const hasOpenAIText=()=>false;
export async function aiText(system,input,{onText,onFailure}={}){
 const state=context.getStore();
 const text=typeof input==='string'?input:JSON.stringify(input);
 const prompt=String(system);
 const result=await service(state.req,'chat',{mode:prompt.slice(0,650),question:text.slice(0,8000),references:[prompt.slice(650),text.slice(8000)].join('\n')});
 state.called=true;
 if(!result.ok){state.denied=result;onFailure?.('scholi',result.status);throw Error('Assistant unavailable')}
 const {reply}=await result.json();
 if(reply)onText?.(reply);
 return reply;
}
