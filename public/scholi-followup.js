/* Follow-up conversation shown under a result. */
(function () {
  'use strict';
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const css = '.sf{margin-top:14px;border:2px solid #dce4f2;border-radius:16px;padding:14px;background:#f7f9fd;color:#1d2a44}.sf h3{margin:0 0 8px;color:#0b2a5b;font-size:1.05rem}.sf-log{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;margin-bottom:10px}.sf-q{justify-self:end;max-width:85%;background:#0b2a5b;color:#fff;border-radius:14px 14px 4px 14px;padding:9px 13px;overflow-wrap:anywhere}.sf-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.sf .sf-chips button{background:#fff;color:#0b2a5b;border:1px solid #1a49a8;border-radius:999px;padding:7px 12px;font:600 .86rem system-ui,sans-serif;cursor:pointer}.sf form{display:flex;gap:8px}.sf input{flex:1;min-width:0;width:auto;padding:11px;border:1px solid #bac8df;border-radius:10px;font:inherit}.sf form button{background:#0b2a5b;color:#fff;border:0;border-radius:10px;padding:10px 18px;font:700 .95rem system-ui,sans-serif;cursor:pointer}.sf button:disabled{opacity:.5}.sf .sf-err{color:#a4262c}';
  document.head.appendChild(el('style', '', css));

  function mount(result, opts) {
    if (result._follow) result._follow.remove();
    const box = el('div', 'sf'), log = el('div', 'sf-log'), chips = el('div', 'sf-chips'), form = el('form'), input = el('input'), send = el('button', '', 'Ask');
    log.setAttribute('aria-live', 'polite');
    input.maxLength = 1000; input.placeholder = 'Ask a follow-up, or ask about the library…'; input.setAttribute('aria-label', 'Follow-up question'); send.type = 'submit';
    form.append(input, send); box.append(el('h3', '', '💬 Keep asking ScholiNexus'), log, chips, form);
    result.after(box); result._follow = box;
    const history = []; let busy = false;
    function suggest(list) {
      chips.textContent = '';
      for (const q of list) { const b = el('button', '', q); b.type = 'button'; b.onclick = () => ask(q); chips.append(b); }
    }
    async function ask(q) {
      q = q.trim(); if (!q || busy) return;
      busy = true; send.disabled = true; input.value = '';
      const mine = el('div', 'sf-q', q), reply = el('div', '', 'ScholiNexus is thinking…'); log.append(mine, reply);
      try {
        const r = await fetch('/api/academic', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'followup', question: q, feature: opts.feature, context: String(opts.context || '').slice(0, 6000), history: history.slice(-6).map((m) => ({ role: m.role, content: m.content.slice(0, 1200) })) }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.error || 'ScholiNexus cannot answer right now. Please try again.');
        reply.innerHTML = ScholiRender.markdown(j.answer);
        history.push({ role: 'user', content: q }, { role: 'assistant', content: j.answer });
        suggest(j.suggestions && j.suggestions.length ? j.suggestions : opts.starters);
      } catch (e) { reply.className = 'sf-err'; reply.textContent = e.message; input.value = q; }
      busy = false; send.disabled = false;
    }
    form.onsubmit = (e) => { e.preventDefault(); ask(input.value); };
    suggest(opts.starters || []);
  }
  window.ScholiFollow = { mount };
})();
