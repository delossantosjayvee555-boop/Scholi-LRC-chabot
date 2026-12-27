import {AsyncLocalStorage} from 'node:async_hooks';
import {validTenant} from './entitlements.mjs';

const context=new AsyncLocalStorage();
export const withScope=fn=>context.run({},fn);
export const school=()=>context.getStore()?.school;
export function bindSchool(session,entitlement){
 const store=context.getStore();
 if(!store||!session.school)return;
 if(entitlement.expired||!validTenant(session.school)||session.school!==entitlement.tenant)
   throw Error('School membership unavailable');
 if(store.school&&store.school!==session.school)throw Error('Conflicting school');
 store.school=session.school;
}
export function monthlyLimit(tenant){
 if(!tenant)return Number(process.env.SCHOLI_MONTH_PHP??4166.66);
 const budgets=JSON.parse(process.env.SCHOLI_SCHOOL_LIMITS_JSON||'{}');
 if(!validTenant(tenant)||!Object.hasOwn(budgets,tenant)||typeof budgets[tenant]!=='number')
   throw Error('No school allocation');
 return budgets[tenant];
}
