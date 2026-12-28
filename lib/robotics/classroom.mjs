import {createAccountApi} from '../account.mjs';
import {admit,busyResponse,sameOrigin,boundedJson} from '../admission.mjs';
import {gallery} from './gallery.mjs';

// The classroom cannot use school administration credentials or create accounts.
export function classroom(request, config=process.env, fetchFn=globalThis.fetch) {
  const env={
    SUPABASE_URL:config.ROBOTICS_SUPABASE_URL,
    SUPABASE_ANON_KEY:config.ROBOTICS_SUPABASE_PUBLISHABLE_KEY
  };
  const path=new URL(request.url).pathname;
  if(path==='/api/robotics/gallery') return gallery(request,env,fetchFn);
  const auth=createAccountApi({allowSignup:false,admit,busyResponse,sameOrigin,boundedJson,env,fetchFn});
  if(path==='/api/robotics/account/start') return auth.start(request);
  if(path==='/api/robotics/account/verify') return auth.verify(request);
  return new Response(null,{status:404});
}
