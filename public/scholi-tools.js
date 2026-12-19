/* Interface for the Smart Discovery page and the Librarian Toolkit. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const X = window.ScholiExport, C = window.ScholiCat;
  const val = (id) => ($(id) ? $(id).value.trim() : '');
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } } };

  async function api(data, path) {
    const r = await fetch(path || '/api/tools', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw new Error(j.error || 'Request failed (' + r.status + ').');
    return j;
  }
  async function run(out, btn, message, job) {
    btn.disabled = true; out.innerHTML = '<p class="busy" role="status"><i></i>' + esc(message) + '</p>';
    try { await job(); } catch (e) { out.innerHTML = '<p class="err" role="alert">' + esc(e.message) + '</p>'; }
    btn.disabled = false;
  }
  function show(out, html, title, records) {
    out.innerHTML = '<div class="out">' + html + '</div>';
    X.attach(out.firstChild, { name: 'scholi-' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), title, records });
  }
  const table = (head, rows) => '<div class="tw"><table><thead><tr>' + head.map((h) => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' + rows.map((r) => '<tr>' + r.map((c) => '<td>' + (c && c.html ? c.html : esc(c)) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  const chips = (a) => (a.length ? '<p>' + a.map((x) => '<span class="chip">' + esc(x) + '</span>').join(' ') + '</p>' : '<p>None suggested.</p>');
  const note = (t) => '<p class="note">' + esc(t) + '</p>';
  const extra = (out, label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'secondary'; b.textContent = label; b.onclick = () => fn(b); out.querySelector('.exportbar').appendChild(b); };
  const csv = (rows) => '﻿' + rows.map((r) => r.map((v) => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(',')).join('\r\n');
  const bookCard = (b, i) => '<article class="book"><h3>' + (i != null ? (i + 1) + '. ' : '') + esc(b.title) + '</h3><p>' + esc(b.author || 'No author listed') + (b.year ? ' (' + esc(b.year) + ')' : '') + '</p><p><span class="chip gold">Call no. ' + esc(b.callNumber) + '</span> <span class="chip">' + esc(b.collection) + '</span>' + (b.lexile ? ' <span class="chip">' + esc(b.lexile) + '</span>' : '') + ' <span class="chip ' + (b.available > 0 ? 'ok' : 'warn') + '">' + (b.available > 0 ? b.available + ' of ' + b.copies + ' listed available' : 'None listed available') + '</span></p>' + (b.reason ? '<p class="why">' + esc(b.reason) + '</p>' : '') + '</article>';

  const history = () => store.get('scholi_searches') || [];
  const remember = (q) => { store.set('scholi_searches', [q, ...history().filter((x) => x !== q)].slice(0, 6)); drawHistory(); };
  function drawHistory() { const h = $('recHistory'); if (h) h.textContent = history().length ? history().join(' · ') : 'None yet'; }

  const TOOLS = {
    opac: (out, btn) => run(out, btn, 'Searching the library catalog…', async () => {
      const q = val('opacQ'); const j = await api({ action: 'opac', query: q, by: val('opacBy'), library: val('opacLib') }); remember(q);
      const p = j.plan, read = j.understood ? note('ScholiNexus understood: ' + [p.title && 'title "' + p.title + '"', p.author && 'author ' + p.author, p.subject && 'subject ' + p.subject, p.keywords && p.keywords.length && 'keywords ' + p.keywords.join(', ')].filter(Boolean).join('; ')) : '';
      show(out, '<h2>' + j.books.length + ' catalog result' + (j.books.length === 1 ? '' : 's') + ' for “' + esc(q) + '”</h2>' + read + (j.books.map((b) => bookCard(b)).join('') || '<p>No matching title is listed. Try other words or ask the librarian.</p>') + note('From the accession record' + (j.asof ? ' of ' + j.asof : '') + '. Please confirm shelf availability with the librarian.'), 'Catalog search results');
    }),
    recommend: (out, btn) => run(out, btn, 'Choosing books from our collection…', async () => {
      const j = await api({ action: 'recommend', interests: val('recInterests'), grade: val('recGrade'), level: val('recLevel'), count: val('recCount'), history: $('recUse').checked ? history() : [] }); remember(val('recInterests'));
      show(out, '<h2>Recommended for ' + esc(j.grade) + '</h2>' + j.picks.map(bookCard).join('') + (j.message ? note(j.message) : '') + note('All titles are listed in the library catalog. Reading levels are a guide; books without a Lexile measure are matched by collection.'), 'Book recommendations');
    }),
    matrix: (out, btn) => run(out, btn, 'Reading the articles…', async () => {
      const parts = val('mxText').split(/\n\s*(?:-{3,}|={3,})\s*\n/).map((s) => s.trim()).filter(Boolean).slice(0, 8);
      const dois = val('mxDoi').split(/[\s,]+/).filter(Boolean).slice(0, 8);
      if (!parts.length && !dois.length) throw new Error('Paste article text or enter DOIs.');
      const failed = [];
      for (const d of dois) { try { const r = (await api({ action: 'doi', doi: d })).record; if (!r.abstract) throw new Error('Crossref has no abstract. Paste the article text instead.'); parts.push('Authors: ' + r.authors.join('; ') + '\nYear: ' + r.year + '\nTitle: ' + r.title + '\nAbstract: ' + r.abstract); } catch (e) { failed.push(d + ': ' + e.message); } }
      const rows = [];
      for (let i = 0; i < Math.min(8, parts.length); i++) { out.firstChild.innerHTML = '<i></i>Analyzing article ' + (i + 1) + ' of ' + Math.min(8, parts.length) + '…'; try { rows.push((await api({ action: 'matrix', text: parts[i], study: val('mxStudy') })).row); } catch (e) { failed.push('Article ' + (i + 1) + ': ' + e.message); } }
      if (!rows.length) throw new Error(failed.join(' '));
      const {compare}=await import('/review-evidence.mjs');
      const comparison=compare(rows.map((r,index)=>({index,id:'Row '+(index+1),fields:{
        findings:r.findings&&!/^Not stated/i.test(r.findings)?{quote:r.findings}:null
      }})),val('mxStudy'));
      const gap=rows.length>1?'<h3>Research Gap Analyzer</h3><p>'+esc(comparison.research_gap)+'</p>'+comparison.themes.map(t=>'<p>'+esc(t.paragraph)+'</p>').join(''):'';
      const head = ['Author and year', 'Research objectives', 'Methodology', 'Participants', 'Findings', 'Reported limitations', 'Research gaps', 'Relevance to the current study'];
      const keys = ['authorYear', 'objectives', 'methodology', 'participants', 'findings', 'limitations', 'gaps', 'relevance'];
      show(out, '<h2>Literature review matrix</h2>' + (val('mxStudy') ? '<p><strong>Current study:</strong> ' + esc(val('mxStudy')) + '</p>' : '') + table(head, rows.map((r) => keys.map((k) => r[k]))) + gap + (failed.length ? '<p class="err">' + esc(failed.join(' ')) + '</p>' : '') + note('Built only from the text provided. Check every cell against the original article before using it.'), 'Literature review matrix');
      extra(out, 'Excel (CSV)', () => X.download('literature-review-matrix.csv', csv([['Title', ...head], ...rows.map((r) => [r.title, ...keys.map((k) => r[k])])]), 'text/csv;charset=utf-8'));
    }),
    evaluate: (out, btn) => run(out, btn, 'Evaluating the research paper…', async () => {
      const j = await api({ action: 'evaluate', text: val('evText') });
      const label = ['Not found', 'Weak', 'Developing', 'Good', 'Strong'];
      show(out, '<h2>Research quality feedback</h2><p class="score">' + (j.local?'Evidence checklist':j.total + ' / ' + j.max) + '</p>' + j.criteria.map((c) => '<h3>' + esc(c.name) + ' — ' + (j.local?'Review':label[c.score]) + (c.score ? ' (' + c.score + '/4)' : '') + '</h3><div class="meter"><span style="width:' + c.score * 25 + '%"></span></div><p>' + esc(c.comment) + '</p>' + (c.quote ? '<blockquote>' + esc(c.quote) + '</blockquote>' : '') + (c.improve ? '<p><strong>To improve:</strong> ' + esc(c.improve) + '</p>' : '')).join('') + '<h3>Strengths</h3><ul>' + j.strengths.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ul><h3>Top priorities</h3><ul>' + j.priorities.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ul>' + note((j.truncated ? 'Only the first 24,000 characters were read. ' : '') + 'Formative feedback, not a grade. The teacher or research adviser makes the final judgment.'), 'Research quality feedback');
    }),
    abstract: (out, btn) => run(out, btn, 'Writing abstracts…', async () => {
      const j = await api({ action: 'abstract', title: val('abTitle'), text: val('abText') });
      show(out, '<h2>' + esc(j.title || 'Abstracts') + '</h2><h3>Informative abstract</h3><p>' + esc(j.informative) + '</p><h3>Indicative abstract</h3><p>' + esc(j.indicative) + '</p>' + note('AI draft from the supplied text. Review before publishing.'), 'Abstracts');
    }),
    index: (out, btn) => run(out, btn, 'Indexing the document…', async () => {
      const j = await api({ action: 'abstract', title: val('ixTitle'), text: val('ixText') });
      show(out, '<h2>Index terms</h2><h3>Keywords</h3>' + chips(j.keywords) + '<h3>Descriptors</h3>' + chips(j.descriptors) + '<h3>Suggested subject headings</h3>' + chips(j.subjects) + '<h3>Names</h3>' + chips(j.names) + '<h3>Places</h3>' + chips(j.places) + note('Suggestions only. Confirm headings in Authority Control before cataloging.'), 'Index terms');
    }),
    harvest: (out, btn) => run(out, btn, 'Retrieving metadata…', async () => {
      const q = val('mhQ'); if (!q) throw new Error('Enter a DOI, title or keywords.');
      let list;
      if (/10\.\d{4,9}\//.test(q)) list = [(await api({ action: 'doi', doi: q })).record];
      else list = (await api({ action: 'search', query: q, limit: 8 }, '/api/metadata')).records.map((r) => ({ ...r, journal: r.container_title, authors: (r.authors || []).map((a) => a.name || [a.family, a.given].filter(Boolean).join(', ')) }));
      show(out, '<h2>' + list.length + ' metadata record' + (list.length === 1 ? '' : 's') + '</h2>' + list.map((r, i) => '<article class="book"><h3>' + esc(r.title) + '</h3>' + table(['Field', 'Value'], [['Authors', r.authors.join('; ')], ['Published', r.publicationDate||r.year], ['DOI resolution',r.linkStatus], ['Index',r.snapshot?'Saved metadata. Recheck current publication status.':r.source], ['Currency',r.freshness==='older'?'Over ten years old. Check for newer editions or findings.':''], ['Source', r.journal || ''], ['Volume / issue / pages', [r.volume, r.issue, r.pages].filter(Boolean).join(' / ')], ['Publisher', r.publisher || ''], ['DOI', r.doi || ''], ['ISBN / ISSN', [r.isbn, r.issn].filter(Boolean).join(' / ')]].filter((x) => x[1])) + (r.abstract ? '<p>' + esc(r.abstract) + '</p>' : '') + '<button type="button" class="to-marc" data-i="' + i + '">Send to MARC 21</button></article>').join(''), 'Harvested metadata', list.map((r) => ({ ...r, authors: r.authors.map((name) => ({ name })), container_title: r.journal })));
      out.querySelectorAll('.to-marc').forEach((b) => { b.onclick = () => { const r = list[b.dataset.i]; const set = { mTitle: r.title, mAuthors: r.authors.join('\n'), mYear: r.year, mPublisher: r.publisher || '', mDoi: r.doi || '', mIsbn: r.isbn || '', mUrl: r.url || '', mSummary: r.abstract || '', mSubjects: (r.subjects || []).join('\n'), mNote: r.journal ? 'In: ' + r.journal : '', mSubtitle: '', mEdition: '', mPlace: '', mPages: '', mSeries: '', mDdc: '', mCall: '' }; Object.keys(set).forEach((k) => { $(k).value = set[k] || ''; }); go('marc'); }; });
    }),
    ddc: (out, btn) => run(out, btn, 'Analyzing the subject…', async () => {
      const j = await api({ action: 'ddc', title: val('dTitle'), about: val('dAbout') });
      show(out, '<h2>Suggested Dewey classes</h2>' + j.suggestions.map((s) => '<article class="book"><h3>' + esc(s.number) + ' — ' + esc(s.caption) + '</h3><p><span class="chip">' + esc(s.confidence) + ' confidence</span></p><p>' + esc(s.why) + '</p>' + (s.shelf.length ? '<p><strong>Already on our shelves in this class:</strong></p><ul>' + s.shelf.map((b) => '<li>' + esc(b.callNumber) + ' — ' + esc(b.title) + '</li>').join('') + '</ul>' : '') + '</article>').join('') + (j.question ? note('Check: ' + j.question) : '') + note('Preliminary suggestion. Verify in the DDC schedules and your local cataloging policy.'), 'DDC suggestions');
    }),
    cutter: (out, btn) => run(out, btn, 'Building the Cutter number…', async () => {
      const name = val('cName'), family = C.surname(name), title = val('cTitle');
      const own = store.get('scholi_cutter_table') || [];
      const mine = own.length ? C.tableCutter(family, own) : null;
      const lc = C.lcCutter(family, 2), lc3 = C.lcCutter(family, 3);
      if (!lc) throw new Error('Enter at least two letters of the author or main-entry name.');
      let local = []; try { local = (await api({ action: 'names', name })).variants.filter((v) => v.cutters.length); } catch (e) { /* the rules above still work */ }
      const mark = C.workMark(title);
      show(out, '<h2>Cutter numbers for ' + esc(family) + '</h2>' + (mine ? '<p class="score">' + esc(mine.cutter + mark) + '</p><p>From your uploaded table (entry “' + esc(mine.entry) + '”).</p>' : '') + '<h3>Library of Congress Cutter table</h3>' + table(['Length', 'Cutter', 'With work mark'], [['2 figures', lc, lc + mark], ['3 figures', lc3, lc3 + mark]]) + (local.length ? '<h3>Already used in our catalog</h3>' + table(['Author form', 'Cutter on shelf', 'Titles'], local.map((v) => [v.form, v.cutters.join(', '), v.titles])) + note('Keep the Cutter already used for the same author, so the books stay together.') : note('No Cutter for this surname was found in the catalog.')) + note('The LC table differs from Cutter-Sanborn. Upload your Cutter-Sanborn table to use it here, and always check the shelflist.'), 'Cutter number');
    }),
    marc: (out, btn) => run(out, btn, 'Generating the MARC record…', async () => {
      const rec = C.marcRecord({ title: val('mTitle'), subtitle: val('mSubtitle'), authors: val('mAuthors'), edition: val('mEdition'), place: val('mPlace'), publisher: val('mPublisher'), year: val('mYear'), pages: val('mPages'), series: val('mSeries'), isbn: val('mIsbn'), ddc: val('mDdc'), callNumber: val('mCall'), subjects: val('mSubjects'), summary: val('mSummary'), note: val('mNote'), doi: val('mDoi'), url: val('mUrl'), language: val('mLang') });
      const bad = val('mIsbn') && !C.isbnValid(val('mIsbn'));
      show(out, '<h2>MARC 21 bibliographic record</h2>' + (bad ? '<p class="err">The ISBN fails its check digit. Please verify it.</p>' : '') + table(['Tag', 'Indicators', 'Content'], [['LDR', '', rec.leader], ...rec.fields.map((f) => [f.tag, f.data != null ? '' : f.ind.replace(/ /g, '#'), f.data != null ? f.data : f.subs.map((s) => '$' + s[0] + ' ' + s[1]).join(' ')])]) + note('Draft record. Review the fixed fields (008), headings and punctuation before importing into your library system.'), 'MARC 21 record');
      extra(out, 'MARC (.mrc)', () => X.download('record.mrc', C.toIso2709(rec), 'application/marc'));
      extra(out, 'MARCXML', () => X.download('record.xml', C.toMarcXml(rec), 'application/xml'));
      extra(out, 'MarcEdit (.mrk)', () => X.download('record.mrk', C.toMrk(rec), 'text/plain;charset=utf-8'));
    }),
    authority: (out, btn) => run(out, btn, 'Checking headings…', async () => {
      const type = val('auType'), term = val('auName');
      const titleCase = (s) => s.replace(/\s+/g, ' ').replace(/[.\s]+$/, '').replace(/\b(\w)(\w*)/g, (m, a, b) => (/^(of|and|the|a|an|in|on|for|ng|sa)$/i.test(m) ? m.toLowerCase() : a.toUpperCase() + b)).replace(/^./, (c) => c.toUpperCase());
      if (type === 'title') { if (!term) throw new Error('Enter a title.'); const t = titleCase(term), art = t.match(/^(The|An|A|Ang) /); return show(out, '<h2>Standardized title</h2>' + table(['Use', 'Form'], [['Display title', t], ['Filing form', art ? t.slice(art[0].length) + ', ' + art[1] : t], ['MARC 245 non-filing characters', art ? art[0].length : 0]]) + note('Check proper nouns and the form printed on the title page.'), 'Title authority'); }
      const j = await api({ action: 'authority', type, name: term });
      show(out, '<h2>Authority check: ' + esc(term) + '</h2><p><strong>Suggested form:</strong> ' + esc(j.suggested) + '</p><h3>Library of Congress authorized headings</h3>' + (j.lc.length ? table(['Heading', 'Authority record'], j.lc.map((h) => [h.label, h.uri ? { html: '<a href="' + esc(h.uri) + '" target="_blank" rel="noopener">' + esc(h.uri) + '</a>' } : ''])) : note(j.lcError || 'No Library of Congress match.')) + (j.local.length ? '<h3>Forms in our catalog</h3>' + table(['Form', 'Titles', 'Example'], j.local.map((v) => [v.form, v.titles, v.sample])) : '') + note('Open the authority record to confirm it is the same person or topic.'), 'Authority control');
    }),
    quality: (out, btn) => run(out, btn, 'Checking metadata…', async () => {
      const text = val('qText');
      let q;
      if (text) { const rows = C.parseCsv(text); if (!rows.length) throw new Error('Paste CSV data with a header row, for example: title,author,year,isbn'); q = C.qualityCheck(rows); q.found = q.issues.length; }
      else q = await api({ action: 'quality', library: val('qLib') });
      const where = text ? 'pasted file' : q.library + ' catalog';
      show(out, '<h2>Metadata quality report: ' + esc(where) + '</h2><p>' + q.total.toLocaleString() + ' records checked · ' + q.found.toLocaleString() + ' issues</p>' + chips(Object.entries(q.counts).map((e) => e[0] + ': ' + e[1].toLocaleString())) + table(['Record', 'Title', 'Issue', 'Detail'], q.issues.slice(0, 200).map((i) => [i.row, i.title, i.type, i.detail])) + (q.found > 200 ? note('The first 200 issues are shown. Download the CSV for up to 2,000.') : '') + note('Possible duplicates may be separate editions or copies. Check the item before merging.'), 'Metadata quality report');
      extra(out, 'Issues (CSV)', () => X.download('metadata-issues.csv', csv([['Record', 'Title', 'Issue', 'Detail'], ...q.issues.map((i) => [i.row, i.title, i.type, i.detail])]), 'text/csv;charset=utf-8'));
    }),
  };

  function go(name) {
    const tab = document.querySelector('[data-tab="' + name + '"]'); if (!tab) return;
    document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b === tab)));
    document.querySelectorAll('.pane').forEach((p) => { p.hidden = p.id !== name; });
    window.history.replaceState(null, '', '#' + name);
  }
  document.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => go(b.dataset.tab); });
  document.querySelectorAll('form[data-tool]').forEach((f) => { f.onsubmit = (e) => { e.preventDefault(); TOOLS[f.dataset.tool](f.parentElement.querySelector('.results'), f.querySelector('button[type=submit]')); }; });
  document.querySelectorAll('[data-example]').forEach((b) => { b.onclick = () => { $(b.dataset.for).value = b.dataset.example; }; });
  document.querySelectorAll('input[type=file][data-into]').forEach((f) => { f.onchange = async () => { const file = f.files[0]; if (!file) return; if (file.size > 2e6) { alert('Please choose a file under 2 MB.'); return; } $(f.dataset.into).value = await file.text(); }; });
  if ($('cTable')) {
    const status = () => { const n = (store.get('scholi_cutter_table') || []).length; $('cTableInfo').textContent = n ? n + ' table entries saved in this browser.' : 'No table uploaded.'; };
    $('cTable').onchange = async () => { const f = $('cTable').files[0]; if (!f) return; const rows = C.parseCutterTable(await f.text()); if (!rows.length) { $('cTableInfo').textContent = 'No rows were read. Use lines like: Santos,237'; return; } store.set('scholi_cutter_table', rows); status(); };
    $('cClear').onclick = () => { store.set('scholi_cutter_table', []); status(); }; status();
  }
  if ($('recClear')) $('recClear').onclick = () => { store.set('scholi_searches', []); drawHistory(); };
  if ($('recGrade')) $('recGrade').value = 'Grade 4';
  drawHistory();
  const params = new URLSearchParams(location.search), q = (params.get('q') || '').slice(0, 300);
  const first = location.hash.slice(1) || document.querySelector('[data-tab]').dataset.tab;
  go(document.querySelector('[data-tab="' + first + '"]') ? first : document.querySelector('[data-tab]').dataset.tab);
  if (q && first === 'recommend') { $('recInterests').value = q; const g = q.match(/grade\s*(\d{1,2})/i); if (g) $('recGrade').value = +g[1] > 10 ? 'Senior High School' : +g[1] > 6 ? 'Junior High School' : 'Grade ' + g[1]; const n = q.match(/\b(\d{1,2}|three|five|ten)\b(?=[^.]*books?)/i); if (n) $('recCount').value = { three: 3, five: 5, ten: 10 }[n[1].toLowerCase()] || Math.min(10, +n[1]) || 5; document.querySelector('form[data-tool=recommend] button[type=submit]').click(); }
  if (q && first === 'opac') { $('opacQ').value = q; document.querySelector('form[data-tool=opac] button[type=submit]').click(); }
})();
