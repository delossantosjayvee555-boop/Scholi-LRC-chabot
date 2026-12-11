/* Points chat users to the tool that fits their question. */
(function (root) {
  'use strict';
  const RULES = [
    [/\b(?:private document|uploaded (?:documents?|files?)|study studio|chat with (?:a |my )?documents?)\b/i, '📂 Study Studio', '/study-studio.html', ''],
    [/\b(?:filipiniana|philippine (?:history|scholarship|research|journals|studies)|local (?:research|studies|journals))\b/i, '🇵🇭 Filipiniana Research', '/research-toolkit.html', ''],
    [/\b(?:literature review|rrl|research gap|related literature)\b/i, '📚 Research Toolkit', '/research-toolkit.html', ''],
    [/\b(?:copy cataloging|original cataloging|cataloging toolkit)\b/i, '🗂️ Copy Cataloging Toolkit', '/librarian-catalog.html', ''],
    [/\b(recommend|suggest me|magrekomenda|irekomenda)\b[\s\S]*\b(books?|stor(y|ies)|aklat|libro|read)/i, '💡 Get book recommendations', '/discover.html', 'recommend', true],
    [/\b(do you have|find|search|looking for|may (libro|aklat))\b[\s\S]*\b(books?|libro|aklat|title|author)/i, '🔎 Search with the AI OPAC', '/discover.html', 'opac', true],
    [/literature (review )?matrix|review of related literature matrix|synthesis matrix/i, '🗂️ Literature Review Matrix', '/discover.html', 'matrix'],
    [/(evaluate|check|assess|review|critique)\b[\s\S]*\b(research|thesis|study|paper|manuscript)/i, '🏅 Research Quality Evaluator', '/discover.html', 'evaluate'],
    [/\babstract(ing)?\b/i, '📝 Abstracting Assistant', '/toolkit.html', 'abstract'],
    [/\b(index(ing)?|descriptors?|subject terms?|keywords? for)\b/i, '🏷️ Automatic Indexing', '/toolkit.html', 'index'],
    [/\b(metadata|doi)\b/i, '🌐 Metadata Harvester', '/toolkit.html', 'harvest'],
    [/\b(dewey|ddc|classif(y|ication))\b/i, '📚 DDC Classifier', '/toolkit.html', 'ddc'],
    [/\bcutter\b/i, '🔢 Cutter Number Generator', '/toolkit.html', 'cutter'],
    [/\bmarc( ?21)?\b/i, '🧾 MARC 21 Generator', '/toolkit.html', 'marc'],
    [/authority (control|record|file)|authorized heading/i, '🪪 Authority Control', '/toolkit.html', 'authority'],
    [/(duplicate|missing|quality|inconsistent)\b[\s\S]*\b(metadata|records?|catalog)/i, '✅ Metadata Quality Checker', '/toolkit.html', 'quality'],
    [/\b(rrl|related literature|apa|research (article|source)s?)\b/i, '🎓 Study & Research workspace', '/academic.html', ''],
  ];
  const match = (text) => RULES.filter((r) => r[0].test(text)).slice(0, 2).map((r) => ({ label: r[1], href: r[2] + (r[4] ? '?q=' + encodeURIComponent(text.slice(0, 300)) : '') + (r[3] ? '#' + r[3] : '') }));
  function attach(row, text) {
    const found = match(String(text || '')), bub = row && row.querySelector('.bub');
    if (!found.length || !bub) return;
    const d = document.createElement('div'); d.className = 'chips tool-links';
    found.forEach((f) => { const a = document.createElement('a'); a.className = 'chip'; a.style.textDecoration = 'none'; a.href = f.href; a.textContent = f.label; d.appendChild(a); });
    bub.appendChild(d);
  }
  root.ScholiCompanion = { match, attach };
})(typeof self !== 'undefined' ? self : globalThis);
