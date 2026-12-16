// Pure validation for curated publisher records. No network fetching or chapter hosting.
export function officialUrl(value, provider) {
 if(typeof value !== 'string' || !provider || !Array.isArray(provider.allowedHosts)) return null;
 try { const u=new URL(value); if(u.protocol!=='https:' || u.username || u.password || u.port || !provider.allowedHosts.includes(u.hostname)) return null; return u.href; } catch { return null; }
}
export function approvedRecord(record, provider, now=Date.now()) {
 if(!record || !provider || record.publisherId!==provider.id || provider.metadataPermission!=='approved' || record.metadataApproved!==true || record.schoolApproved!==true || record.rating!=='general') return null;
 if(typeof record.title!=='string'||!record.title.trim()||typeof record.author!=='string'||!record.author.trim()||!['Manga','Manhwa','Manhua','Webtoon','Novels'].includes(record.category)) return null;
 const url=officialUrl(record.url,provider); if(!url) return null;
 const rights=record.coverRights;
 if(!rights || rights.permission!=='approved'||rights.commercialUse!==true||!rights.evidence||!Number.isFinite(Date.parse(rights.reviewedAt))||Date.parse(rights.reviewedAt)>now|| (rights.expiresAt && (!Number.isFinite(Date.parse(rights.expiresAt))||Date.parse(rights.expiresAt)<=now))) return null;
 let cover;try{const u=new URL(record.cover);if(u.protocol!=='https:'||u.username||u.password||u.port||rights.assetUrl!==u.href)return null;cover=u.href}catch{return null}
 return {title:record.title.trim(),author:record.author.trim(),category:record.category,url,cover,approved:true,schoolApproved:true,coverApproved:true};
}
