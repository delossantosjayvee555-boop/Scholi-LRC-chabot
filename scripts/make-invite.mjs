// School links must reference a real patron code issued in the commercial Super Admin.
// Do not mint school subscriptions or seat caps locally. The database is authoritative.
import {createHmac} from 'node:crypto';
const [slug,expiresOn]=process.argv.slice(2);
const code=process.env.SCHOLI_EXISTING_SCHOOL_CODE||'',secret=process.env.SCHOLI_INVITE_SECRET||'';
const expires=Date.parse((expiresOn||'')+'T23:59:59+08:00'),now=Date.now();
if(!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(slug||'')||!/^sch_[A-Za-z0-9_-]{32}$/.test(code)||secret.length<32||!Number.isSafeInteger(expires)||expires<=now||expires>now+365*86400000){
 console.error('Use the existing Super Admin Generate signed chatbot link option. CLI alternative: supply SCHOLI_EXISTING_SCHOOL_CODE and SCHOLI_INVITE_SECRET securely, then node scripts/make-invite.mjs <school-slug> <link-expiry YYYY-MM-DD>.');
 process.exitCode=1;
}else{
 const url=new URL(process.env.SCHOLI_SITE_URL||'https://chat.scholinexus.com');
 if(url.protocol!=='https:'||url.pathname!=='/'||url.username||url.password||url.search||url.hash)throw Error('Invalid chat site origin');
 const body=Buffer.from(JSON.stringify({v:1,slug,code,expires})).toString('base64url');
 const sig=createHmac('sha256',secret).update(body).digest('base64url');
 url.hash='invite='+body+'.'+sig;
 console.log(url.href);
}
