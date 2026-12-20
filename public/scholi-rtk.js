/* Research Toolkit page: Filipiniana repository, chapter guide, outline builder, RRL basket + synthesis matrix, quick references.
   Dynamic text is only ever inserted with textContent or the esc() helper; links are limited to http(s). */
(function () {
  'use strict';
  const D = window.ScholiRTKData, B = window.ScholiBasket, X = window.ScholiExport;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeHref = (u) => (/^https?:\/\//i.test(String(u || '')) ? esc(u) : '#');
  const md = (s) => esc(s).replace(/\*([^*]+)\*/g, '<i>$1</i>');
  const KEY = 'scholi.rtk.v1';

  /* ---------- small persisted state (per browser) ---------- */
  let st = { design: 'quantitative', focus: '', checks: {}, outline: null, synth: {}, abs: {} };
  try { const raw = JSON.parse(localStorage.getItem(KEY) || 'null'); if (raw && typeof raw === 'object') st = Object.assign(st, raw); } catch { /* private mode or damaged: start fresh */ }
  let warned = false;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { if (!warned) { warned = true; toast('This browser could not store your progress (private mode?). It will be lost when you close the page.'); } } };

  function toast(msg) { let t = $('rtkToast'); if (!t) { t = document.createElement('div'); t.id = 'rtkToast'; t.className = 'rtk-warn'; t.setAttribute('role', 'status'); t.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:50;max-width:92vw'; document.body.appendChild(t); } t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, 4500); }
  async function api(path, opts) {
    const r = await fetch(path, Object.assign({ headers: { 'content-type': 'application/json' } }, opts));
    let j = null; try { j = await r.json(); } catch { /* handled below */ }
    if (!r.ok || !j || j.ok === false) throw new Error((j && j.error) || 'The service is unavailable right now. Please try again.');
    return j;
  }
  const copyText = async (text, btn) => { try { await navigator.clipboard.writeText(text); } catch { const a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch { /* ignore */ } a.remove(); } if (btn) { const o = btn.textContent; btn.textContent = 'Copied ✓'; setTimeout(() => { btn.textContent = o; }, 1500); } };
  const download = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const csvCell = (v) => { let s = String(v ?? ''); if (/^\s*[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };

  /* ---------- basket bridge (shared with Study & Research) ---------- */
  let basket = B.load();
  const persistBasket = () => { if (!B.save(basket)) toast('Could not store the basket in this browser (private mode?).'); count(); };
  const count = () => { const c = $('rtkCount'); c.textContent = basket.length; c.hidden = !basket.length; };
  const toBasket = (r) => ({ title: r.title, authors: r.authors, year: r.year || '', journal: r.kind === 'paper' ? r.venue : '', publisher: r.kind === 'paper' ? '' : r.venue, type: r.kind === 'paper' ? 'article' : r.kind, doi: r.doi || '', url: r.landing || r.url, apa7: r.apa7 });
  const bkey = (r) => B.keyOf(toBasket(r));
  function toggleBasket(r) {
    basket=B.load(); across=null;
    const k = bkey(r);
    if (B.has(basket, k)) basket = B.remove(basket, k);
    else { const res = B.add(basket, toBasket(r)); if (res.full) { toast('The basket is full (200 items).'); return false; } basket = res.list; st.abs[k] = { abstract: r.abstract || '', venue: r.venue || '', intext: r.intext || '' }; save(); }
    persistBasket(); return B.has(basket, k);
  }

  /* ---------- tabs ---------- */
  const TABS = ['repo', 'guide', 'outline', 'basket', 'quick'];
  const rendered = {};
  function show(tab, push) {
    if (!TABS.includes(tab)) tab = 'repo';
    document.querySelectorAll('.tabs [data-tab]').forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    TABS.forEach((t) => { $(t).hidden = t !== tab; });
    if (tab === 'basket') renderBasket(); else if (!rendered[tab]) { rendered[tab] = true; ({ guide: renderGuide, quick: renderQuick })[tab]?.(); }
    if (push) history.replaceState(null, '', '#' + tab + location.search.replace(/^\?$/, ''));
  }
  document.querySelectorAll('.tabs [data-tab]').forEach((b) => b.addEventListener('click', () => show(b.dataset.tab, true)));
  const go = (tab, q) => { if (q != null) { $('rq').value = q; } show(tab, true); window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };

  /* ================= Filipiniana repository ================= */
  const rs = { page: 1, field: '', last: null };
  function paperCard(r, i) {
    const c = document.createElement('article'); c.className = 'rtk-card' + (r.tag && /Philippine/.test(r.tag) ? ' ph' : ''); c.style.animationDelay = Math.min(i, 12) * 40 + 'ms';
    const who = r.authors.slice(0, 4).map((a) => a.name || a.family + (a.given ? ', ' + a.given.charAt(0) + '.' : '')).join('; ') + (r.authors.length > 4 ? ' et al.' : '');
    c.innerHTML = `<div class="chips"><span class="chip">${esc(r.tag)}</span>${r.license ? `<span class="chip ok">${esc(r.license)}</span>` : '<span class="chip">Check licence at source</span>'}</div>
      <h3><a href="${safeHref(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a></h3>
      <p class="rtk-meta">${esc(who || 'Author not listed')}${r.year ? ' (' + r.year + ')' : ''}${r.venue ? ' · ' + esc(r.venue) : ''}</p>
      ${r.phInstitutions.length ? `<p class="rtk-meta">🇵🇭 ${esc(r.phInstitutions.slice(0, 2).join(', '))}</p>` : ''}
      <div class="rtk-actions"><button type="button" data-a="bk"></button><button type="button" data-a="syn">✨ Synthesize</button><button type="button" data-a="apa">Copy APA 7</button></div><div class="syn-slot"></div>`;
    const bk = c.querySelector('[data-a=bk]'), paint = () => { const on = B.has(basket, bkey(r)); bk.textContent = on ? '✓ In RRL basket' : '＋ RRL basket'; bk.classList.toggle('on', on); bk.setAttribute('aria-pressed', on); };
    paint(); bk.onclick = () => { toggleBasket(r); paint(); };
    c.querySelector('[data-a=apa]').onclick = (e) => copyText(r.apa7.replace(/\*/g, ''), e.target);
    const sb = c.querySelector('[data-a=syn]'), slot = c.querySelector('.syn-slot');
    sb.onclick = async () => { sb.disabled = true; sb.textContent = 'Synthesizing…'; try { const s = await synthOne(r); slot.replaceChildren(synthView(s, r)); sb.textContent = 'Re-synthesize'; } catch (e) { slot.textContent = e.message; sb.textContent = '✨ Synthesize'; } sb.disabled = false; };
    return c;
  }
  async function synthOne(r) { const key = bkey(r); st.abs[key] = { abstract: r.abstract || '', venue: r.venue || '', intext: r.intext || '' }; const j = await api('/api/research/synthesis', { method: 'POST', body: JSON.stringify({ scope: 'each', focus: st.focus, items: [recordForSynth(r, key)] }) }); st.synth[key] = j.syntheses[0]; save(); return j.syntheses[0]; }
  const recordForSynth = (r, key) => ({ id: key, title: r.title, authors: r.authors, year: r.year, venue: r.venue, abstract: r.abstract, intext: r.intext });
  function synthView(s, r) {
    const d = document.createElement('div'); d.className = 'syn';
    d.innerHTML = `<span class="chip">${s.mode === 'ai' ? 'AI synthesis, checked against the abstract' : 'Extracted from the abstract'}</span> <span class="small">confidence: ${esc(s.confidence)}</span><dl>${[['Aim', s.aim], ['Method', s.method], ['Participants', s.evidence?.participants?.quote||s.participants||'Not identified'], ['Findings', s.findings], ['Limitations and gaps', s.limitations], ['Relevance to your topic', s.relevance]].map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <div class="frame rtk-frame">${esc(s.rrl_sentence)}</div><div class="rtk-actions"><button type="button" data-c="s">Copy sentence</button><button type="button" data-c="i">Copy in-text citation</button></div>
      <p class="small">Written from the abstract only${r && !r.abstract ? ' (this record has no abstract, so only the title was available)' : ''}. Read the full text before you cite it.</p>`;
    d.querySelector('[data-c=s]').onclick = (e) => copyText(s.rrl_sentence, e.target); d.querySelector('[data-c=i]').onclick = (e) => copyText((r && r.intext) || '', e.target);
    return d;
  }
  function gapCard(c, topic) {
    if (!c) return '';
    const pct = Math.min(100, (c.sharePercent / 5) * 100), nf = (n) => Number(n).toLocaleString('en');
    const word = { wide: 'a wide gap', moderate: 'a moderate gap', narrow: 'a narrow gap' }[c.gapLevel];
    return `<section class="gap-card gap-${esc(c.gapLevel)}" aria-label="Knowledge gap meter"><h3>Knowledge-gap meter: ${word}</h3><p>${nf(c.philippineOpenAccess)} of ${nf(c.globalOpenAccess)} open-access works ${topic ? 'on “' + esc(topic) + '” ' : ''}have a Philippine institution (<b>${c.sharePercent}%</b>). This measures institutional coverage. Compare the actual findings below to investigate a possible research gap.</p><div class="meter" role="img" aria-label="${c.sharePercent} percent"><span style="width:${pct}%"></span></div><p class="small">Counts come from OpenAlex and depend on how institutions are recorded. Use as a guide, not as proof of novelty.</p></section>`;
  }
  async function search(page) {
    rs.page = page || 1; const out = $('repoOut'), q = $('rq').value.trim();
    out.innerHTML = '<p class="busy" role="status">Searching Philippine open-access sources…</p>';
    const p = new URLSearchParams({ q, collection: $('rc').value, page: rs.page }); if ($('ryf').value) p.set('from', $('ryf').value); if ($('ryt').value) p.set('to', $('ryt').value); if (rs.field) p.set('field', rs.field);
    try {
      const j = await api('/api/research/filipiniana?' + p); rs.last = j; st.focus = q || st.focus; save();
      const frag = document.createDocumentFragment(), head = document.createElement('div');
      head.innerHTML = gapCard(j.coverage, q) + (j.warnings.length ? `<p class="rtk-warn">Some sources did not answer (${esc(j.warnings.join(', '))}). Results may be incomplete; try again in a moment.</p>` : '');
      frag.append(head);
      if(j.papers.length>1){
        const {compare,studyRow}=await import('/review-evidence.mjs');
        const rows=j.papers.map((r,i)=>studyRow({...r,id:'R'+(i+1),citation:r.intext},i));
        const result=compare(rows,q);
        const panel=document.createElement('details');
        panel.className='gap-card';
        panel.innerHTML='<summary>Research Gap Analyzer · '+result.count+' abstracts with findings</summary><p>'+esc(result.research_gap)+'</p>'+
          result.themes.map(t=>'<p>'+esc(t.paragraph)+'</p>').join('')+
          '<ol>'+rows.map(r=>'<li>'+esc(r.id+' — '+r.title)+'<br>'+esc(r.fields.findings?.quote||'No finding identified')+'</li>').join('')+'</ol>';
        frag.append(panel);
      }
      if (j.facets.fields.length) { const f = document.createElement('div'); f.className = 'rtk-facets'; f.setAttribute('role', 'group'); f.setAttribute('aria-label', 'Filter by field'); j.facets.fields.forEach((x) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = `${x.label} (${x.count})`; b.setAttribute('aria-pressed', rs.field === x.key); b.onclick = () => { rs.field = rs.field === x.key ? '' : x.key; search(1); }; f.append(b); }); frag.append(f); }
      if (j.papers.length) { const h = document.createElement('h3'); h.textContent = `Philippine scholarship${j.totalScholarship != null ? ' (' + j.totalScholarship.toLocaleString('en') + ' matches)' : ''}`; frag.append(h); const bar = document.createElement('div'); bar.className = 'rtk-actions'; const all = document.createElement('button'); all.type = 'button'; all.textContent = '＋ Add all to RRL basket'; all.onclick = () => { let n = 0; j.papers.forEach((r) => { if (!B.has(basket, bkey(r)) && toggleBasket(r)) n++; }); toast(n + ' added to your RRL basket.'); search(rs.page); }; const sy = document.createElement('button'); sy.type = 'button'; sy.textContent = '✨ Synthesize first 8'; sy.onclick = async () => { sy.disabled = true; sy.textContent = 'Synthesizing…'; try { const items = j.papers.slice(0, 8); const r = await api('/api/research/synthesis', { method: 'POST', body: JSON.stringify({ scope: 'each', focus: st.focus, items: items.map((x) => recordForSynth(x, bkey(x))) }) }); items.forEach((x, i) => { st.abs[bkey(x)] = { abstract: x.abstract || '', venue: x.venue || '', intext: x.intext || '' }; st.synth[bkey(x)] = r.syntheses[i]; const slot = cards.get(x); if (slot) slot.replaceChildren(synthView(r.syntheses[i], x)); }); save(); } catch (e) { toast(e.message); } sy.disabled = false; sy.textContent = '✨ Synthesize first 8'; }; bar.append(all, sy); if(window.ScholiMetadataLibrary)bar.append(window.ScholiMetadataLibrary.saveButton(j.papers)); frag.append(bar); }
      const cards = new Map(); j.papers.forEach((r, i) => { const c = paperCard(r, i); cards.set(r, c.querySelector('.syn-slot')); frag.append(c); });
      if (!j.papers.length) { const e = document.createElement('p'); e.className = 'note'; e.textContent = 'No open-access scholarship matched. Try broader keywords, remove the year range, or search the Philippine sources linked below.'; frag.append(e); }
      if (j.heritage.length) { const h = document.createElement('h3'); h.textContent = 'Heritage images and archival records'; frag.append(h); const g = document.createElement('div'); g.className = 'rtk-tile-grid'; j.heritage.forEach((r, i) => { const t = document.createElement('article'); t.className = 'rtk-tile'; t.style.animationDelay = i * 40 + 'ms'; t.innerHTML = `<a href="${safeHref(r.landing)}" target="_blank" rel="noopener noreferrer"><img src="${safeHref(r.imageUrl)}" alt="${esc(r.title)}" loading="lazy" referrerpolicy="no-referrer"></a><div><h4>${esc(r.title)}</h4><p class="rtk-meta">${esc(r.authors.map((a) => a.name).join(', ').slice(0, 90))}${r.year ? ' · ' + r.year : ''}</p><span class="chip ok">${esc(r.license)}</span> <span class="chip">${esc(r.provider)}</span><div class="rtk-actions"><button type="button" data-a="apa">Copy APA 7</button><button type="button" data-a="bk"></button></div></div>`; const bk = t.querySelector('[data-a=bk]'), paint = () => { const on = B.has(basket, bkey(r)); bk.textContent = on ? '✓ In basket' : '＋ Basket'; bk.classList.toggle('on', on); }; paint(); bk.onclick = () => { toggleBasket(r); paint(); }; t.querySelector('[data-a=apa]').onclick = (e) => copyText(r.apa7.replace(/\*/g, ''), e.target); g.append(t); }); frag.append(g); }
      const pg = document.createElement('div'); pg.className = 'rtk-pager'; const prev = document.createElement('button'), next = document.createElement('button'), lab = document.createElement('span'); prev.type = next.type = 'button'; prev.className = next.className = 'secondary'; prev.textContent = '← Previous'; next.textContent = 'Next →'; lab.textContent = 'Page ' + rs.page; prev.disabled = rs.page <= 1; next.disabled = !j.papers.length && !j.heritage.length; prev.onclick = () => search(rs.page - 1); next.onclick = () => search(rs.page + 1); pg.append(prev, lab, next); frag.append(pg);
      const ln = document.createElement('div'); ln.innerHTML = '<h3>Search these Philippine sources directly</h3><div class="rtk-links">' + j.links.map((l) => `<a href="${safeHref(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.name)}</a>`).join('') + '</div>'; frag.append(ln);
      out.replaceChildren(frag);
    } catch (e) { out.innerHTML = `<p class="rtk-warn" role="alert">${esc(e.message)} You can still use the Philippine sources in the Research Hub.</p>`; }
  }
  $('repoForm').addEventListener('submit', (e) => { e.preventDefault(); rs.field = ''; search(1); });
  $('repoDiag').addEventListener('click', async () => { const out = $('repoOut'); out.innerHTML = '<p class="busy">Checking each source from the server…</p>'; try { const j = await api('/api/research/filipiniana?diagnostics=1'); out.innerHTML = `<section class="gap-card"><h3>Source status</h3><ul>${j.sources.map((s) => `<li>${s.ok ? '<span class="rtk-ok">OK</span>' : '<span class="rtk-bad">Not responding</span>'} ${esc(s.name.replace(/_/g, ' '))} <span class="small">${s.ms} ms${s.error ? ' · ' + esc(s.error) : ''}</span></li>`).join('')}</ul><p class="small">Checked ${esc(j.checkedAt)}. A source that does not respond is skipped in searches.</p></section>`; } catch (e) { out.innerHTML = `<p class="rtk-warn">${esc(e.message)}</p>`; } });

  /* ================= Chapter guide ================= */
  const items = (ch) => ch.checklist.concat((ch.byDesign && ch.byDesign[st.design] && ch.byDesign[st.design].checklist) || []);
  const ckey = (ch, t) => st.design + '|' + ch.id + '|' + t;
  const prog = (ch) => { const l = items(ch), d = l.filter((t) => st.checks[ckey(ch, t)]).length; return { d, n: l.length, p: l.length ? Math.round((d / l.length) * 100) : 0 }; };
  let openCh = 'ch1';
  function engineAction(a, q) {
    const topic = q || st.focus || '';
    if (a === 'repo') go('repo', topic); else if (a === 'basket') go('basket'); else if (a === 'outline') { if (topic) $('oTopic').value = topic; go('outline'); } else if (a === 'quick') go('quick'); else if (a === 'concept') window.open('/framework.html', '_blank', 'noopener');
  }
  function renderGuide() {
    const fi = $('gFocus'); fi.value = st.focus; fi.oninput = () => { across=null; $('bkAcross')?.replaceChildren(); st.focus = fi.value; save(); };
    const dz = $('gDesign'); dz.replaceChildren(); Object.keys(D.DESIGN_LABEL).forEach((k) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', st.design === k); b.title = D.DESIGN_HINT[k]; b.textContent = D.DESIGN_LABEL[k]; if (st.design === k) b.classList.add('on'); b.onclick = () => { st.design = k; save(); renderGuide(); }; dz.append(b); });
    let done = 0, total = 0; D.CHAPTERS.forEach((ch) => { const p = prog(ch); done += p.d; total += p.n; });
    const pct = total ? Math.round((done / total) * 100) : 0; $('gPct').textContent = `${done} of ${total} checks · ${pct}%`; const bar = $('gBar'); bar.setAttribute('aria-valuenow', pct); bar.firstElementChild.style.width = pct + '%';
    const list = $('gList'); list.replaceChildren();
    D.CHAPTERS.forEach((ch, i) => {
      const p = prog(ch), extra = ch.byDesign && ch.byDesign[st.design], el = document.createElement('article'); el.className = 'rtk-ch' + (openCh === ch.id ? ' open' : ''); el.style.animationDelay = i * 45 + 'ms';
      el.innerHTML = `<h3><button type="button" aria-expanded="${openCh === ch.id}" aria-controls="body-${ch.id}"><span class="ico" aria-hidden="true">${esc(ch.icon)}</span><span class="ttl"><small>${esc(ch.number)}</small><b>${esc(ch.title)}</b></span><span class="ring" style="--p:${p.p}" role="img" aria-label="${p.p}% complete"><span>${p.p}%</span></span><span class="chev" aria-hidden="true">⌄</span></button></h3>
        <div class="rtk-body" id="body-${ch.id}"><p class="rtk-purpose"><b>Purpose. </b>${esc(ch.purpose)}</p><h4>What to do</h4><ol>${ch.steps.map((s) => `<li>${esc(s)}</li>`).join('')}${((extra && extra.steps) || []).map((s) => `<li class="extra"><b>${esc(D.DESIGN_LABEL[st.design])}: </b>${esc(s)}</li>`).join('')}</ol>
        <h4>Checklist</h4><ul>${items(ch).map((t, k) => `<li class="rtk-check"><input type="checkbox" id="c-${ch.id}-${k}" data-k="${esc(ckey(ch, t))}" ${st.checks[ckey(ch, t)] ? 'checked' : ''}><label for="c-${ch.id}-${k}">${esc(t)}</label></li>`).join('')}</ul>
        <div class="rtk-two"><div><h4>Write it like this</h4>${ch.frames.map((f, k) => `<div class="rtk-frame">${esc(f)}<div class="rtk-actions"><button type="button" data-f="${k}">Copy frame</button></div></div>`).join('')}</div><div><h4>Common mistakes</h4><ul>${ch.mistakes.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></div></div>
        <div class="rtk-actions" style="margin-top:12px"><b class="small">Use the toolkit:</b>${ch.engine.map((e, k) => `<button type="button" data-e="${k}">${esc(e.label)}</button>`).join('')}</div></div>`;
      el.querySelector('h3 button').onclick = () => { openCh = openCh === ch.id ? '' : ch.id; renderGuide(); };
      el.querySelectorAll('input[data-k]').forEach((c) => { c.onchange = () => { st.checks[c.dataset.k] = c.checked; if (!c.checked) delete st.checks[c.dataset.k]; save(); const p2 = prog(ch); el.querySelector('.ring').style.setProperty('--p', p2.p); el.querySelector('.ring span').textContent = p2.p + '%'; let d2 = 0, n2 = 0; D.CHAPTERS.forEach((x) => { const q = prog(x); d2 += q.d; n2 += q.n; }); const pc = n2 ? Math.round((d2 / n2) * 100) : 0; $('gPct').textContent = `${d2} of ${n2} checks · ${pc}%`; bar.firstElementChild.style.width = pc + '%'; bar.setAttribute('aria-valuenow', pc); }; });
      el.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => copyText(ch.frames[b.dataset.f], b); });
      el.querySelectorAll('[data-e]').forEach((b) => { b.onclick = () => { const e = ch.engine[b.dataset.e]; engineAction(e.action, e.query); }; });
      list.append(el);
    });
  }

  /* ================= Outline builder ================= */
  const dsel = $('oDesign'); Object.keys(D.DESIGN_LABEL).forEach((k) => { const o = document.createElement('option'); o.value = k; o.textContent = D.DESIGN_LABEL[k]; dsel.append(o); });
  const list = (a) => (a && a.length ? `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
  function outlineView(o, topic) {
    const root = document.createElement('div'), body = document.createElement('article'); body.className = 'syn-out'; root.append(body);
    body.innerHTML = `<h3>Outline for: ${esc(topic)}</h3><p class="small"><span class="chip">${o.mode === 'ai' ? 'AI-tailored (review before use)' : 'Template: standard skeleton filled with your topic'}</span> ${o.mode !== 'ai' ? 'Ask the librarian to enable the school AI service for a fully tailored outline.' : ''}</p>
      <h4>Title options</h4>${list(o.title_options)}<h4>Statement of the problem</h4><p>${esc(o.problem_statement)}</p><p><b>General objective: </b>${esc(o.general_objective)}</p><ol>${o.specific_questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>
      ${o.variables.length ? `<h4>Variables</h4><div class="tw"><table><thead><tr><th>Variable</th><th>Role</th><th>How measured</th></tr></thead><tbody>${o.variables.map((v) => `<tr><td>${esc(v.name)}</td><td>${esc(v.role)}</td><td>${esc(v.how_measured)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${o.framework_suggestions.length ? `<h4>Framework options</h4>${list(o.framework_suggestions)}<p class="small">Sketch it on the <a href="/framework.html" target="_blank" rel="noopener">Framework Canvas</a>.</p>` : ''}
      ${o.ethics_flags.length ? `<h4>Ethics flags</h4>${list(o.ethics_flags)}` : ''}
      ${o.chapters.map((c) => `<h4>Chapter ${c.number}: ${esc(c.title)}</h4><ul>${c.items.map((x) => `<li><b>${esc(x.heading)}. </b>${esc(x.content)}</li>`).join('')}</ul>`).join('')}`;
    const kw = document.createElement('div'); kw.innerHTML = '<h3>Search these in the repository</h3>'; const bar = document.createElement('div'); bar.className = 'rtk-actions';
    o.search_keywords.forEach((k) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = k; b.onclick = () => { go('repo', k); search(1); }; bar.append(b); });
    o.filipiniana_angles.forEach((k) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = '🇵🇭 ' + k; b.onclick = () => { go('repo', k); search(1); }; bar.append(b); });
    kw.append(bar); root.append(kw);
    if (X) X.attach(body, { name: 'research-outline', title: 'Research outline: ' + topic });
    return root;
  }
  $('outForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const topic = $('oTopic').value.trim(), out = $('outOut'); if (topic.length < 4) return;
    out.innerHTML = '<p class="busy" role="status">Building your outline…</p>';
    try { const o = await api('/api/research/outline', { method: 'POST', body: JSON.stringify({ topic, level: $('oLevel').value, design: $('oDesign').value, field: $('oField').value }) }); st.outline = { topic, data: o }; st.focus = topic; st.design = o.design; save(); out.replaceChildren(outlineView(o, topic)); }
    catch (err) { out.innerHTML = `<p class="rtk-warn" role="alert">${esc(err.message)}</p>`; }
  });

  /* ================= RRL basket + synthesis matrix ================= */
  const synthItems = () => basket.map((b) => { const a = st.abs[b.key] || {}; return { id: b.key, title: b.title, authors: b.authors, year: b.year, venue: b.journal || b.publisher || a.venue || '', abstract: a.abstract || '', intext: a.intext || '' }; });
  const shortCite = (b) => { const n = b.authors.map((a) => a.family || a.name); const y = b.year || 'n.d.'; return !n.length ? `${b.title.slice(0, 40)} (${y})` : n.length === 1 ? `${n[0]} (${y})` : n.length === 2 ? `${n[0]} & ${n[1]} (${y})` : `${n[0]} et al. (${y})`; };
  const rows = () => basket.map((b) => { const s = st.synth[b.key] || {}; return { Study: shortCite(b), Title: b.title, DOI:b.doi, URL:b.url, Year:b.year, Notes:b.note, Reference:B.referenceOf(b), Aim: s.evidence?.aim?.quote || s.aim || '', Method: s.evidence?.method?.quote || s.method || '', Participants:s.evidence?.participants?.quote || s.participants || '', Findings: s.evidence?.findings?.quote || s.findings || '', 'Limitations and gaps': s.evidence?.limitations?.quote || s.limitations || '', Relevance: s.relevance || '' }; });
  const comparisonKey=()=>JSON.stringify([st.focus,basket.slice(0,8).map(b=>b.key)]);
  let compared='', across = null, order='saved';
  function renderBasket() {
    basket = B.load();
    if(order==='year') basket.sort((a,b)=>(Number(b.year)||0)-(Number(a.year)||0));
    if(order==='title') basket.sort((a,b)=>a.title.localeCompare(b.title));
    count(); const out = $('bkOut');
    if (!basket.length) { out.innerHTML = '<div class="note"><b>Your RRL basket is empty.</b> Search the Filipiniana Repository (or Study &amp; Research) and choose “＋ RRL basket” on any paper. Synthesis, the matrix and your APA 7 reference list build themselves.</div><button type="button" class="go" id="bkGo">Search the repository</button>'; $('bkGo').onclick = () => go('repo'); return; }
    const missing = basket.filter((b) => !st.synth[b.key]).length;
    out.innerHTML = `<div class="f"><label>Order studies<select id="bkOrder"><option value="saved">Saved order</option><option value="year">Newest publication</option><option value="title">Title A–Z</option></select></label><label for="bkFocus">Your research focus (sharpens relevance and the gap statement)</label><input id="bkFocus" maxlength="300"></div>
      <div class="rtk-actions"><button type="button" data-b="miss" ${missing ? '' : 'disabled'}>✨ Synthesize ${Math.min(missing, 8)} missing</button><button type="button" data-b="across" ${basket.length > 1 ? '' : 'disabled'}>🔗 Synthesize across studies</button><button type="button" data-b="apa">Copy APA 7 reference list</button><button type="button" data-b="csv">Matrix .csv</button><button type="button" data-b="mdm">Copy matrix (Markdown)</button><button type="button" data-b="clear">Clear basket</button></div>
      <p class="small">${basket.length} stud${basket.length === 1 ? 'y' : 'ies'}. Across-study synthesis uses the first 8 in this order. Studies saved from Study &amp; Research have no stored abstract, so they are summarized from the title only; add them here from the repository for a fuller synthesis. Syntheses are study aids written from abstracts only.</p><div id="bkAcross"></div>
      <div class="tw"><table id="bkTable"><thead><tr><th>Study</th><th>Aim</th><th>Method</th><th>Participants</th><th>Findings</th><th>Limitations and gaps</th><th>Relevance</th><th><span class="sr-only">Remove</span></th></tr></thead><tbody></tbody></table></div>`;
    $('bkOrder').value=order;
    $('bkOrder').onchange=e=>{order=e.target.value;across=null;renderBasket();};
    const fi = $('bkFocus'); fi.value = st.focus; fi.oninput = () => { across=null; $('bkAcross')?.replaceChildren(); st.focus = fi.value; save(); };
    const tb = out.querySelector('tbody'); rows().forEach((r, i) => { const tr = document.createElement('tr'); const dash = (v) => (v ? esc(v) : '<span class="small" title="Not synthesized yet">—</span>'); tr.innerHTML = `<td><a href="${safeHref(basket[i].url)}" target="_blank" rel="noopener noreferrer">${esc(basket[i].title)}</a><br><span class="small">${esc(r.Study)}</span></td><td>${dash(r.Aim)}</td><td>${dash(r.Method)}</td><td>${dash(r.Participants)}</td><td>${dash(r.Findings)}</td><td>${dash(r['Limitations and gaps'])}</td><td>${dash(r.Relevance)}</td><td><button type="button" class="rtk-btn" aria-label="Remove ${esc(basket[i].title)}">✕</button></td>`; tr.querySelector('button').onclick = () => { across=null; basket = B.remove(B.load(), basket[i].key); persistBasket(); renderBasket(); }; tb.append(tr); });
    if (across && compared===comparisonKey()) $('bkAcross').append(acrossView(across));
    out.querySelector('[data-b=miss]').onclick = async (e) => { const btn = e.target; btn.disabled = true; btn.textContent = 'Synthesizing…'; try { const need = synthItems().filter((x) => !st.synth[x.id]).slice(0, 8); const j = await api('/api/research/synthesis', { method: 'POST', body: JSON.stringify({ scope: 'each', focus: st.focus, items: need }) }); need.forEach((x, i) => { st.synth[x.id] = j.syntheses[i]; }); save(); renderBasket(); } catch (er) { toast(er.message); renderBasket(); } };
    out.querySelector('[data-b=across]').onclick = async (e) => { const btn = e.target; btn.disabled = true; btn.textContent = 'Comparing…'; const key=comparisonKey(); try { const j = await api('/api/research/synthesis', { method: 'POST', body: JSON.stringify({ scope: 'across', focus: st.focus, items: synthItems().slice(0, 8) }) }); compared=key; across = j.status === 'success' ? j : null; if (j.status !== 'success') toast(j.message || 'Nothing to compare yet.'); renderBasket(); } catch (er) { toast(er.message); renderBasket(); } };
    out.querySelector('[data-b=apa]').onclick = (e) => copyText(B.bibliography(basket), e.target);
    out.querySelector('[data-b=csv]').onclick = () => { const r = rows(), cols = Object.keys(r[0]); download('rrl-synthesis-matrix.csv', '﻿' + [cols.map(csvCell).join(',')].concat(r.map((x) => cols.map((c) => csvCell(x[c])).join(','))).join('\r\n'), 'text/csv;charset=utf-8'); };
    out.querySelector('[data-b=mdm]').onclick = (e) => { const r = rows(), cols = ['Study', 'Aim', 'Method', 'Participants', 'Findings', 'Limitations and gaps', 'Relevance'], c = (v) => String(v).replace(/\|/g, '\\|').replace(/\n/g, ' '); copyText(`| ${cols.join(' | ')} |\n|${cols.map(() => '---').join('|')}|\n` + r.map((x) => `| ${cols.map((k) => c(x[k])).join(' | ')} |`).join('\n'), e.target); };
    out.querySelector('[data-b=clear]').onclick = () => { if (confirm('Remove all studies from the basket? This basket is shared with Study & Research.')) { basket = []; across = null; persistBasket(); renderBasket(); } };
  }
  function acrossView(a) {
    const d = document.createElement('section'); d.className = 'gap-card';
    d.innerHTML = `<h3>Synthesis across studies</h3><span class="chip">${a.mode === 'ai' ? 'AI synthesis' : 'Evidence comparison'}</span>
      ${a.themes && a.themes.length ? `<h4>Themes</h4><ul>${a.themes.map((t) => `<li><b>${esc(t.name)}. </b>${esc(t.summary)} <span class="small">(studies ${t.indices.map((n) => n + 1).join(', ')})</span></li>`).join('')}</ul>` : ''}
      ${a.agreements && a.agreements.length ? `<h4>Where studies agree</h4>${list(a.agreements)}` : ''}${a.contradictions && a.contradictions.length ? `<h4>Where they conflict</h4>${list(a.contradictions)}` : ''}
      ${a.research_gap ? `<h4>Research gap</h4><p>${esc(a.research_gap)}</p>` : ''}<h4>Draft RRL paragraph</h4><div class="rtk-frame">${esc(a.draft_paragraph)}</div><div class="rtk-actions"><button type="button">Copy paragraph</button></div><p class="small">Rewrite in your own words and check each claim against the full text. Study numbers match the table order.</p>`;
    d.querySelector('button').onclick = (e) => copyText(a.draft_paragraph, e.target); return d;
  }

  /* ================= Quick references ================= */
  function renderQuick() {
    const table = (rows2) => `<div class="tw"><table><tbody>${rows2.map(([a, b]) => `<tr><td><b>${esc(a)}</b></td><td>${esc(b)}</td></tr>`).join('')}</tbody></table></div>`;
    const goals = [...new Set(D.TEST_CHOOSER.map((t) => t.goal))];
    $('qkOut').innerHTML = `<div class="rtk-qk">
      <section><h3>Sample size (Slovin's formula)</h3><p class="small">n = N ÷ (1 + N × e²). Use only for a survey of a finite population, and justify the margin of error.</p><div class="row"><div class="f"><label for="sN">Population (N)</label><input id="sN" inputmode="numeric" value="500"></div><div class="f"><label for="sE">Margin of error (e)</label><select id="sE"><option value="0.05">0.05 (95%)</option><option value="0.03">0.03</option><option value="0.1">0.10 (90%)</option></select></div></div><p>Required sample: <span class="rtk-answer" id="sAns" aria-live="polite">—</span> respondents</p></section>
      <section><h3>Likert mean to verbal meaning</h3><p class="small">Type a weighted mean to get its descriptor from the tables below.</p><div class="row"><div class="f"><label for="lkM">Mean</label><input id="lkM" inputmode="decimal" placeholder="e.g. 3.87"></div><div class="f"><label for="lkS">Scale</label><select id="lkS"><option value="5">5-point</option><option value="4">4-point</option></select></div></div><p>Interpretation: <span class="rtk-answer" id="lkOut" aria-live="polite">—</span></p></section>
      <section><h3>Sample size (Cochran, for proportions)</h3><p class="small">n0 = z² × p(1 − p) ÷ e². Add a population size to apply the finite-population correction. Use p = 0.5 when unsure.</p><div class="row"><div class="f"><label for="chZ">Confidence</label><select id="chZ"><option value="1.645">90%</option><option value="1.96" selected>95%</option><option value="2.576">99%</option></select></div><div class="f"><label for="chP">Proportion (p)</label><input id="chP" inputmode="decimal" value="0.5"></div><div class="f"><label for="chE">Margin of error (e)</label><input id="chE" inputmode="decimal" value="0.05"></div><div class="f"><label for="chN">Population (optional)</label><input id="chN" inputmode="numeric" placeholder="e.g. 1200"></div></div><p>Required sample: <span class="rtk-answer" id="chOut" aria-live="polite">—</span></p></section>
      <section><h3>Effect size (Cohen's d)</h3><p class="small">Compares two groups using their means, standard deviations and sizes. Report it beside the p-value.</p><div class="row"><div class="f"><label for="cdM1">Mean, group 1</label><input id="cdM1" inputmode="decimal"></div><div class="f"><label for="cdS1">SD, group 1</label><input id="cdS1" inputmode="decimal"></div><div class="f"><label for="cdN1">n, group 1</label><input id="cdN1" inputmode="numeric"></div></div><div class="row"><div class="f"><label for="cdM2">Mean, group 2</label><input id="cdM2" inputmode="decimal"></div><div class="f"><label for="cdS2">SD, group 2</label><input id="cdS2" inputmode="decimal"></div><div class="f"><label for="cdN2">n, group 2</label><input id="cdN2" inputmode="numeric"></div></div><p><span class="rtk-answer" id="cdOut" aria-live="polite">Enter both groups to see the effect size.</span></p></section>
      <section><h3>Choosing a statistical test</h3><div class="f"><label for="tG">What do you want to do?</label><select id="tG">${goals.map((g) => `<option>${esc(g)}</option>`).join('')}</select></div><ul id="tList"></ul><p class="small">Check the test's assumptions and report an effect size as well as the p-value.</p></section>
      <section><h3>Likert mean interpretation</h3><p class="small">5-point scale</p>${table(D.LIKERT_5)}<p class="small">4-point scale</p>${table(D.LIKERT_4)}<p class="small">State your scale and descriptors in Chapter 3.</p></section>
      <section><h3>Reliability (Cronbach's alpha)</h3>${table(D.ALPHA_SCALE)}<p class="small">Report alpha from your own pilot sample, not only from the source of an adapted instrument.</p></section>
      <section><h3>Ethics checklist (Philippine context)</h3><ul>${D.ETHICS_CHECKLIST.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="small">Requirements differ by institution. Confirm with your ethics committee and current DepEd or CHED guidance.</p></section>
      <section><h3>APA 7th Edition patterns</h3><dl>${D.APA_PATTERNS.map((p) => `<dt><b>${esc(p.type)}</b></dt><dd class="rtk-frame">${esc(p.pattern)}</dd>`).join('')}</dl></section></div>`;
    const calc = () => { const n = Number($('sN').value.replace(/\D/g, '')), e = Number($('sE').value); $('sAns').textContent = n > 0 ? Math.ceil(n / (1 + n * e * e)) : '—'; };
    $('sN').oninput = calc; $('sE').onchange = calc; calc(); quickCalcs();
    const tl = () => { $('tList').innerHTML = D.TEST_CHOOSER.filter((t) => t.goal === $('tG').value).map((t) => `<li><b>${esc(t.test)}</b><br><span class="small">${esc(t.data)}</span></li>`).join(''); }; $('tG').onchange = tl; tl();
  }

  function quickCalcs() {
    const num = (id) => Number(String($(id).value).replace(/,/g, ''));
    const lk = () => {
      const four = $('lkS').value === '4', rows = four ? D.LIKERT_4 : D.LIKERT_5, max = four ? 4 : 5, m = num('lkM');
      if (!$('lkM').value.trim()) { $('lkOut').textContent = '—'; return; }
      if (!(m >= 1 && m <= max)) { $('lkOut').textContent = 'Enter a mean between 1 and ' + max + '.'; return; }
      const row = rows.find(([r]) => m >= parseFloat(r) - 0.005); $('lkOut').textContent = row ? row[1] : '—';
    };
    const ch = () => {
      const z = Number($('chZ').value), p = num('chP'), e = num('chE'), N = num('chN');
      if (!(p > 0 && p < 1 && e > 0 && e < 1)) { $('chOut').textContent = 'Use p and e between 0 and 1, such as 0.5 and 0.05.'; return; }
      const n0 = (z * z * p * (1 - p)) / (e * e);
      $('chOut').textContent = N > 0 ? Math.ceil(n0 / (1 + (n0 - 1) / N)) + ' respondents (adjusted for N = ' + N + '; ' + Math.ceil(n0) + ' without adjustment)' : Math.ceil(n0) + ' respondents';
    };
    const cd = () => {
      const m1 = num('cdM1'), s1 = num('cdS1'), n1 = num('cdN1'), m2 = num('cdM2'), s2 = num('cdS2'), n2 = num('cdN2');
      if (!(s1 > 0 && s2 > 0 && n1 > 1 && n2 > 1)) { $('cdOut').textContent = 'Enter both SDs above 0 and both group sizes above 1.'; return; }
      const sp = Math.sqrt(((n1 - 1) * s1 * s1 + (n2 - 1) * s2 * s2) / (n1 + n2 - 2)), d = (m1 - m2) / sp, a = Math.abs(d);
      $('cdOut').textContent = 'd = ' + d.toFixed(2) + ', ' + (a < 0.2 ? 'negligible' : a < 0.5 ? 'small' : a < 0.8 ? 'medium' : 'large') + ' by Cohen\'s benchmarks. Pooled SD = ' + sp.toFixed(2) + '.';
    };
    [['lkM', lk], ['lkS', lk], ['chZ', ch], ['chP', ch], ['chE', ch], ['chN', ch], ['cdM1', cd], ['cdS1', cd], ['cdN1', cd], ['cdM2', cd], ['cdS2', cd], ['cdN2', cd]].forEach(([id, fn]) => { $(id).addEventListener('input', fn); $(id).addEventListener('change', fn); });
    lk(); ch();
  }

  /* ---------- start ---------- */
  count();
  const params = new URLSearchParams(location.search), hash = location.hash.replace('#', '');
  const initial = TABS.includes(hash) ? hash : params.get('q') ? 'repo' : 'repo';
  if (st.outline && st.outline.data) { $('oTopic').value = st.outline.topic; $('outOut').replaceChildren(outlineView(st.outline.data, st.outline.topic)); }
  if (st.focus && !$('rq').value) $('rq').value = params.get('q') || '';
  show(initial, false);
  if (params.get('q')) { $('rq').value = params.get('q').slice(0, 200); search(1); }
})();
