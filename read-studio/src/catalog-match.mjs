const fold = value => String(value ?? '').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const texts = new WeakMap();
export function catalogMatch(work, query) {
  let text = texts.get(work);
  if (!text) {
    const identifiers = Object.values(work.identifiers || {}).flat();
    const fields = [work.title,work.subtitle,...(work.altTitles||[]),
      ...(work.creators||[]).map(c=>c.name),work.publisher,work.year,
      ...(work.subjects||[]),...(work.tags||[]),...identifiers];
    text = fold(fields.join(' ')+' '+identifiers.map(id=>String(id).replace(/-/g,'')).join(' '));
    texts.set(work,text);
  }
  const term = fold(query);
  return !String(query).trim() || (!!term && term.split(' ').every(word=>text.includes(word)));
}
