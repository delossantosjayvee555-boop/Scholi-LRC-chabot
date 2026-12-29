/* ScholiNexus visual learning: adds a license-verified open-access image (or an offer to draw a labelled diagram) next to the explanation it supports. */
(function (root) {
  'use strict';
  const el = (tag, props, kids) => { const n = document.createElement(tag); Object.assign(n, props || {}); (kids || []).forEach((k) => n.appendChild(typeof k === 'string' ? document.createTextNode(k) : k)); return n; };
  const httpsOnly = (u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };

  /** Place the figure after the first block of the answer (the definition or opening idea), never at the bottom. */
  function place(bub, fig) {
    if(root.ScholiResponse?.placeVisual){root.ScholiResponse.placeVisual(bub,fig);return;}
    const blocks = Array.from(bub.children).filter((c) => !/^(SCRIPT|STYLE)$/.test(c.tagName) && !c.classList.contains('chips') && !c.classList.contains('src'));
    const anchor = blocks.length > 1 ? blocks[0] : null;
    if (anchor) anchor.after(fig); else bub.appendChild(fig);
  }

  function figure(v) {
    const img = el('img', { alt: v.alt || v.title, loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer' });
    img.style.cssText = 'max-width:100%;height:auto;border-radius:10px;display:block;margin:0 auto;background:#f1f5f9;min-height:80px';
    img.onerror = () => { fig.remove(); };
    if (httpsOnly(v.image_url)) img.src = v.image_url;
    const links = [];
    if (httpsOnly(v.original_source_url)) links.push(el('a', { href: v.original_source_url, target: '_blank', rel: 'noopener noreferrer', textContent: 'Source' }));
    if (v.license_url && httpsOnly(v.license_url)) links.push(el('a', { href: v.license_url, target: '_blank', rel: 'noopener noreferrer', textContent: v.license }));
    const cap = el('figcaption', {}, [el('strong', { textContent: v.title + ' ' }), el('span', { textContent: '(' + (v.image_type === 'diagram' ? 'retrieved diagram' : 'retrieved image') + ') ' }), el('br'), el('small', { textContent: v.attribution_text + ' ' })]);
    links.forEach((a, i) => { cap.querySelector('small').appendChild(a); if (i < links.length - 1) cap.querySelector('small').appendChild(document.createTextNode(' · ')); });
    const rep = el('button', { type: 'button', className: 'chip alt', textContent: 'Report this image' });
    rep.style.marginTop = '6px';
    rep.onclick = async () => { rep.disabled = true; try { const response = await fetch('/api/visual-admin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'report', image_id: v.image_id, reason: 'reported by learner' }) }); if(!response.ok)throw new Error('Report failed'); rep.textContent = 'Thank you. The librarian will review it.'; } catch { rep.textContent = 'Could not send report'; } };
    const fig = el('figure', { className: 'scholi-visual' }, [img, cap, rep]);
    fig.style.cssText = 'margin:12px 0;padding:8px;border:1px solid #cbd5e1;border-radius:12px;background:#fff';
    cap.style.cssText = 'font-size:.85em;color:#334155;margin-top:6px';
    root.ScholiVisualTools?.figure(fig);
    return fig;
  }

  function aiFigure(r, g) {
    const src = 'data:' + r.mime + ';base64,' + r.image_data;
    const img = el('img', { src, alt: 'AI-generated educational illustration: ' + g.label, loading: 'lazy' });
    img.style.cssText = 'max-width:100%;height:auto;border-radius:10px;display:block;margin:0 auto;background:#fff';
    const cap = el('figcaption', {}, [el('strong', { textContent: (g.photo?'AI-generated photorealistic scene: ':'AI-generated illustration: ') + g.label + '. ' }), el('small', { textContent: g.photo?r.notice:'Made by AI to explain this idea; it is not a photograph or a source. ' + (r.notice || 'Check labels and details with a trusted source.') })]);
    cap.style.cssText = 'font-size:.85em;color:#334155;margin-top:6px';
    const fig = el('figure', { className: 'scholi-visual ai' }, [img, cap]);
    fig.style.cssText = 'margin:12px 0;padding:8px;border:1px dashed #6366f1;border-radius:12px;background:#fff';
    root.ScholiVisualTools?.figure(fig);
    return fig;
  }

  async function generate(g, row, holder) {
    holder.textContent = g.photo?'Generating a photorealistic image…':'Drawing a classroom diagram…';
    const ac=new AbortController();const timer=setTimeout(()=>ac.abort(),65000);
    try {
      const r = await fetch('/api/images', { method: 'POST', headers: { 'content-type': 'application/json', ...(root.scholiOwnerView?{'x-scholi-view':'owner'}:{}) }, body: JSON.stringify(g.photo?{mode:'photo',prompt:g.prompt}:{ prompt: g.prompt, size: '1536x1024', style: 'clean labelled classroom diagram' }),signal:ac.signal });
      const j = await r.json();
      if (!r.ok || !j.ok) { holder.textContent = j.error || 'The image could not be generated right now.'; return; }
      if(!holder.isConnected)return false;
      holder.replaceWith(aiFigure(j, g));
      return true;
    } catch { holder.textContent = 'The image could not be generated right now. The text answer remains available.'; } finally {clearTimeout(timer);}
  }

  function classroomFigure(d) {
    const img=el('img',{src:'data:image/svg+xml;base64,'+d.image_data,alt:d.alt,loading:'lazy',decoding:'async'});
    img.style.cssText='width:100%;height:auto;border-radius:10px;display:block;background:#f8fbff';
    const cap=el('figcaption',{},[el('strong',{textContent:d.title+' — classroom diagram'}),el('br'),el('small',{textContent:'Original ScholiNexus illustration, not AI-generated. '+d.notice+' · '})]);
    if(httpsOnly(d.source_url))cap.querySelector('small').appendChild(el('a',{href:d.source_url,target:'_blank',rel:'noopener noreferrer',textContent:'Learning source: '+d.source_title}));
    const fig=el('figure',{className:'scholi-visual'},[img,cap]);
    fig.style.cssText='margin:12px 0;padding:8px;border:1px solid #cbd5e1;border-radius:12px;background:#fff';
    cap.style.cssText='font-size:.85em;color:#334155;margin-top:6px';
    root.ScholiVisualTools?.figure(fig);
    return fig;
  }

  async function attach(row, text, history, audience, options={}) {
    const bub = row && row.querySelector && row.querySelector('.bub');
    if (!bub || !text) return;
    try {
      const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 12000);
      const r = await fetch('/api/visuals', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, history: (history || []).slice(-8), audience }), signal: ac.signal }); clearTimeout(to);
      const j = await r.json(); if (!r.ok || !j.ok) return;
      if(j.diagram?.kind==='classroom-diagram'&&!bub.querySelector('[data-local-classroom]'))place(bub,classroomFigure(j.diagram));
      (j.visuals || []).forEach((v) => place(bub, figure(v)));
      if (!options.noAI && j.generate && j.generate.available && !(j.visuals || []).length) {
        const holder = el('div', { className: 'chips' });
        const btn = el('button', { type: 'button', className: 'chip', textContent: j.diagram?'✨ Draw an alternate diagram (AI)':'✨ Draw a labelled diagram (AI)' });
        btn.onclick = () => generate(j.generate, row, holder);
        holder.appendChild(btn); place(bub, holder);
        if (j.generate.auto && !j.diagram && audience==='teacher') btn.click();
      }
    } catch { /* the text answer stands on its own */ }
  }
  function requested(text,previous){
    const photo=/^(?:\/photo\b|(?:(?:can|could|would) you\s+)?(?:please\s+)?(?:generate|create|draw|make|produce|render)\s+(?:me\s+)?(?:(?:a|an|the)\s+)?(?:photo(?:graph)?|(?:(?:highly|ultra|hyper|very)[ -]?)?(?:photo[ -]?)?realistic\s+(?:photo(?:graph)?|image|picture|portrait|scene)))\b\s*(?:(?:of|showing|depicting)\s+|[:–-]\s*)?([\s\S]*)$/i.exec(text);
    if(photo)return {photo:true,subject:photo[1].trim()};
    const m=/^(?:(?:can|could|would) you\s+)?(?:please\s+)?(?:(?:generate|create|draw|make|produce|render)\s+(?:me\s+)?(?:(?:a|an|the)\s+)?(?:(?:simple|educational|labelled|labeled|classroom|ai|detailed|colorful|scientific)\s+){0,3}(?:image|illustration|picture|diagram|visual|infographic)\b|(?:gumawa|lumikha) (?:ka )?ng (?:larawan|diagram)\b|\/image\b)\s*(?:(?:of|ng|tungkol sa|for|on|about|showing|depicting)\s+|[:–-]\s*)?(.*)$/i.exec(text);
    if(!m)return null;
    let subject=m[1].trim().replace(/[?.!]+$/,'');
    if(/^(?:it|that|this|this topic|the above|ito|nito)?$/i.test(subject))subject=previous||'';
    return subject;
  }
  async function draw(row,request,options){
    const photo=request?.photo===true;
    const subject=photo?request.subject:request;
    const bubble=row.querySelector('.bub');
    if(!subject||subject.length>600||/@|https?:|\d{6}/i.test(subject)){
      bubble.textContent=photo?'Try “/photo A mountain lake at sunset” without private details.':'Name a classroom topic without private details. Try “Generate an image of the water cycle.”';return false;
    }
    if(!options.online||options.noAI){
      bubble.textContent=options.online?'AI drawing is off. Uncheck “No paid AI in chat” to request a new image.':'Connect to the internet to draw a new image.';return false;
    }
    if(!root.scholiAccess?.can('visuals')){
      bubble.textContent='Your current plan does not include classroom visuals.';return false;
    }
    const holder=el('div',{className:'scholi-drawing'});
    holder.setAttribute('role','status');bubble.replaceChildren(holder);
    return generate({label:subject.slice(0,100),photo,prompt:photo?subject:'Create a classroom diagram about '+subject},row,holder);
  }
  root.ScholiVisuals = { requested, draw, attach, attachLocal(row,diagram){const bub=row?.querySelector(".bub");if(bub&&diagram?.kind==="classroom-diagram"&&!bub.querySelector("[data-local-classroom]")){const fig=classroomFigure(diagram);fig.dataset.localClassroom="1";place(bub,fig);}} };
})(typeof self !== 'undefined' ? self : globalThis);
