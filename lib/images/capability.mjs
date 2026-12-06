import {hasAI} from '../ai.mjs';
import {getSettings,hasRedis,generationsToday} from './store.mjs';
/** Non-secret readiness check. Configured is not the same as provider-verified. */
export async function generationStatus(settings) {
 const s=settings||await getSettings();
 const provider=hasAI()&&process.env.SCHOLI_IMAGE_PROVIDER!=='openai'?'text-to-svg':process.env.OPENAI_API_KEY?'image-provider':null;
 if(!s.generationEnabled)return {available:false,reason:'disabled'};
 if(!provider)return {available:false,reason:'provider-not-configured'};
 if(process.env.VERCEL==='1'&&!hasRedis())return {available:false,reason:'shared-quota-not-configured'};
 try { if(s.dailyGenerationLimit<=await generationsToday(true))return {available:false,reason:'daily-limit'}; } catch { return {available:false,reason:'shared-quota-unavailable'}; }
 return {available:true,provider,reason:'configured-not-provider-verified'};
}
