/** License verification for open-access images. A publicly visible image is NOT automatically reusable. */
const env = (k, d = '') => process.env[k] ?? d;

const CC = (code, name, url, extra = {}) => ({ code, name, url, attribution: true, nc: false, nd: false, sa: false, ...extra });
export const LICENSES = {
  cc0: CC('cc0', 'CC0 1.0 (public domain dedication)', 'https://creativecommons.org/publicdomain/zero/1.0/', { attribution: false }),
  pdm: CC('pdm', 'Public Domain Mark 1.0', 'https://creativecommons.org/publicdomain/mark/1.0/', { attribution: false }),
  'public-domain': CC('public-domain', 'Public domain', '', { attribution: false }),
  'nasa': CC('nasa', 'NASA media usage guidelines (generally not copyrighted)', 'https://www.nasa.gov/nasa-brand-center/images-and-media/', { attribution: true }),
  by: CC('by', 'CC BY', 'https://creativecommons.org/licenses/by/'),
  'by-sa': CC('by-sa', 'CC BY-SA', 'https://creativecommons.org/licenses/by-sa/', { sa: true }),
  'by-nc': CC('by-nc', 'CC BY-NC', 'https://creativecommons.org/licenses/by-nc/', { nc: true }),
  'by-nd': CC('by-nd', 'CC BY-ND', 'https://creativecommons.org/licenses/by-nd/', { nd: true }),
  'by-nc-sa': CC('by-nc-sa', 'CC BY-NC-SA', 'https://creativecommons.org/licenses/by-nc-sa/', { nc: true, sa: true }),
  'by-nc-nd': CC('by-nc-nd', 'CC BY-NC-ND', 'https://creativecommons.org/licenses/by-nc-nd/', { nc: true, nd: true }),
};

/** Turn any provider's license text or URL into a known code, or null when it cannot be recognised. */
export function normalizeLicense(raw, version = '') {
 const s=String(raw??'').trim().toLowerCase();
 let code='',v=String(version||'');
 if(/^https?:\/\//.test(s)){
   try{const u=new URL(s);if(u.hostname!=='creativecommons.org')return null;
    const parts=u.pathname.split('/').filter(Boolean);
    if(parts[0]==='publicdomain'&&parts[1]==='zero')code='cc0';
    else if(parts[0]==='publicdomain'&&parts[1]==='mark')code='pdm';
    else if(parts[0]==='licenses'){code=parts[1];v=parts[2]||v;}
   }catch{return null;}
 }else if(/^(cc0(?: 1\.0)?|cc zero(?: 1\.0)?)$/.test(s)) code='cc0';
 else if(/^(pdm|public domain mark(?: 1\.0)?)$/.test(s)) code='pdm';
 else if(/^public domain$/.test(s))code='public-domain';
 else {const m=s.match(/^(?:cc[- ]?)?(by(?:[- ]nc)?(?:[- ]nd|[- ]sa)?)(?:[ /-]+([0-9]\.[0-9]))?$/);if(m){code=m[1].replace(/ /g,'-');v=m[2]||v;}}
 const base=LICENSES[code];if(!base)return null;
 v=/^[1-4]\.0$/.test(v)?v:'';
 if(code.startsWith('by')&&!v)return null;
 return {...base,version:v,url:code.startsWith('by')?base.url+v+'/':base.url};
}

/** Only licenses suitable for a paid, institution-facing service are allowed unless the owner opts in. */
export function isAllowed(lic, { allowNc = env('IMAGE_ALLOW_NC') === 'on', allowNd = false } = {}) {
  if (!lic) return false;
  if (lic.nc && !allowNc) return false;
  if (lic.nd && !allowNd) return false;
  return true;
}

export function attributionText({ title, creator, license, source, sourceUrl }) {
  const parts = [];
  parts.push(title ? `"${String(title).slice(0, 160)}"` : 'Untitled image');
  parts.push(creator ? `by ${String(creator).slice(0, 120)}` : 'creator not stated');
  if (source) parts.push(`via ${source}`);
  if (license) parts.push(`licensed under ${license.name}${license.version ? ` ${license.version}` : ''}`);
  return parts.join(', ') + '.';
}
