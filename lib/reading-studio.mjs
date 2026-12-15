export const readingCapabilities=Object.freeze({localReader:true,authorizedImport:true,remoteDownload:false,externalExtensions:false,translationWorker:false,animeStreaming:false});
export function validateReadingImport({name,bytes,rights}={}){
 if(typeof name!=='string'||name.length>255||/[\\/\x00-\x1f]/.test(name))return {ok:false,reason:'Invalid filename'};
 if(!/\.(pdf|cbz|zip|png|jpe?g|webp)$/i.test(name))return {ok:false,reason:'Unsupported format'};
 if(!Number.isSafeInteger(bytes)||bytes<1||bytes>50*1024*1024)return {ok:false,reason:'Invalid file size'};
 if(!['owned','licensed','public-domain'].includes(rights))return {ok:false,reason:'Content authorization required'};
 return {ok:true,requiresServerInspection:true};
}
