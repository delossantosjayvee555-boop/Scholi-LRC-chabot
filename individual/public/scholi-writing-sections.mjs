// Preserve all input, preferring paragraph and sentence boundaries.
export function sections(text) {
  const parts = [];
  while (text.length > 12000) {
    const end = Math.min(12000, text.length - 100);
    const prefix = text.slice(0, end);
    let cut = ['\n\n', '\n', '. ', ' '].map(s => prefix.lastIndexOf(s) + s.length)
      .find(n => n >= 8000) || end;
    if (/[\uD800-\uDBFF]/.test(text[cut-1])) cut--;
    parts.push(text.slice(0, cut));
    text = text.slice(cut);
  }
  parts.push(text);
  return parts;
}

export function pastedSources(text) {
  const parts = text.split(/^---[ \t]*\r?$/m).map(s=>s.trim()).filter(Boolean);
  return parts.map((text,i)=>({title:'Pasted reference'+(parts.length>1?' '+(i+1):''),text}));
}
