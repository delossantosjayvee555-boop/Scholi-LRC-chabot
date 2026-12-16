// Built-in catalogue: public-domain classics (read via Project Gutenberg) and one ORIGINAL demo webcomic drawn for SCHOLI READ.
// Gutenberg ids are given only where known; otherwise the reader resolves the title through Gutendex at open time.
import { normalizeWork } from '../../lib/read/schema.mjs';

const pd = (id, title, author, born, died, year, lang, subjects, extra = {}) => normalizeWork({
  source: 'gutenberg', sourceId: id ? String(id) : 'q-' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40), sourceUrl: id ? 'https://www.gutenberg.org/ebooks/' + id : 'https://www.gutenberg.org/ebooks/search/?query=' + encodeURIComponent(title + ' ' + author),
  title, creators: [{ name: author, born, died }], kind: 'novel', language: lang, year, publisher: 'Project Gutenberg', subjects, rating: 'general',
  access: 'read-here', rights: { status: 'public-domain', statement: 'Public domain in the United States (Project Gutenberg). Check local copyright law elsewhere.', license: 'Project Gutenberg License' },
  readable: id ? { type: 'gutenberg', id: String(id) } : { type: 'gutenberg', query: title + ' ' + author.split(',')[0] },
  identifiers: id ? { gutenberg: id } : {}, links: [{ label: 'Project Gutenberg', url: id ? 'https://www.gutenberg.org/ebooks/' + id : 'https://www.gutenberg.org/ebooks/search/?query=' + encodeURIComponent(title), kind: 'read' }], ...extra
});

export const SEED_WORKS = [
  pd(1342, 'Pride and Prejudice', 'Austen, Jane', 1775, 1817, 1813, 'en', ['Domestic fiction', 'England -- Fiction']),
  pd(84, 'Frankenstein; Or, The Modern Prometheus', 'Shelley, Mary Wollstonecraft', 1797, 1851, 1818, 'en', ['Science fiction', 'Horror tales']),
  pd(11, "Alice's Adventures in Wonderland", 'Carroll, Lewis', 1832, 1898, 1865, 'en', ["Children's stories", 'Fantasy fiction'], { kind: 'picture-book' }),
  pd(2701, 'Moby Dick; Or, The Whale', 'Melville, Herman', 1819, 1891, 1851, 'en', ['Whaling -- Fiction', 'Adventure fiction']),
  pd(1400, 'Great Expectations', 'Dickens, Charles', 1812, 1870, 1861, 'en', ['Bildungsromans', 'England -- Fiction']),
  pd(1260, 'Jane Eyre: An Autobiography', 'Brontë, Charlotte', 1816, 1855, 1847, 'en', ['Governesses -- Fiction', 'Love stories']),
  pd(55, 'The Wonderful Wizard of Oz', 'Baum, L. Frank', 1856, 1919, 1900, 'en', ["Children's stories", 'Fantasy fiction'], { kind: 'picture-book' }),
  pd(120, 'Treasure Island', 'Stevenson, Robert Louis', 1850, 1894, 1883, 'en', ['Adventure stories', 'Pirates -- Fiction']),
  pd(236, 'The Jungle Book', 'Kipling, Rudyard', 1865, 1936, 1894, 'en', ["Children's stories", 'Animals -- Fiction'], { kind: 'picture-book' }),
  pd(2680, 'Meditations', 'Marcus Aurelius, Emperor of Rome', 121, 180, null, 'en', ['Stoics', 'Philosophy, Ancient'], { kind: 'nonfiction' }),
  pd(1497, 'The Republic', 'Plato', null, null, null, 'en', ['Political science -- Early works to 1800', 'Philosophy, Ancient'], { kind: 'nonfiction' }),
  pd(2009, 'The Origin of Species by Means of Natural Selection', 'Darwin, Charles', 1809, 1882, 1859, 'en', ['Natural selection', 'Evolution (Biology)'], { kind: 'nonfiction' }),
  pd(205, 'Walden, and On The Duty Of Civil Disobedience', 'Thoreau, Henry David', 1817, 1862, 1854, 'en', ['Nature -- Literary collections', 'Simple living'], { kind: 'nonfiction' }),
  pd(132, 'The Art of War', 'Sunzi', null, null, null, 'en', ['Military art and science -- Early works to 1800'], { kind: 'nonfiction' }),
  // Filipiniana: resolved through Gutendex at open time (ids not asserted here)
  pd(null, 'Noli me tangere', 'Rizal, José', 1861, 1896, 1887, 'es', ['Philippines -- Fiction'], { kind: 'filipiniana' }),
  pd(null, 'El Filibusterismo', 'Rizal, José', 1861, 1896, 1891, 'es', ['Philippines -- Fiction'], { kind: 'filipiniana' }),
  pd(null, 'The Social Cancer', 'Rizal, José', 1861, 1896, 1887, 'en', ['Philippines -- Fiction'], { kind: 'filipiniana' }),
  pd(null, 'The Reign of Greed', 'Rizal, José', 1861, 1896, 1891, 'en', ['Philippines -- Fiction'], { kind: 'filipiniana' }),
  ...[{ source: 'peppercarrot', sourceId: 'series', sourceUrl: 'https://www.peppercarrot.com/en/webcomic/index.html', title: 'Pepper&Carrot', kind: 'webcomic', creators: [{ name: 'Revoy, David', role: 'author' }], language: 'en', rating: 'general', access: 'official-link', rights: { status: 'open-license', statement: 'Open-source webcomic, CC BY 4.0. Credit David Revoy.', license: 'CC BY 4.0' }, subjects: ['Fantasy', 'Witches', 'Humor'], links: [{ label: 'Read on peppercarrot.com', url: 'https://www.peppercarrot.com/en/webcomic/index.html', kind: 'official' }] }].map(normalizeWork)
];

// ---- original demo webcomic: "The Lantern Library" (CC0, drawn in SVG) --------------------------
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const W = 900, H = 1350;
function wrap(text, max) { const out = []; let line = ''; for (const w of text.split(' ')) { if ((line + ' ' + w).trim().length > max && line) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); } if (line) out.push(line); return out; }
function bubble(x, y, w, text, lang, tail = 'down') {
  const per = lang === 'ko' || lang === 'ja' ? 11 : 20, lines = text.includes(' ') || lang === 'en' ? wrap(text, per) : text.match(new RegExp('.{1,' + per + '}', 'g'));
  const lh = 44, h = lines.length * lh + 40, cx = x + w / 2;
  const svg = `<g><ellipse cx="${cx}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2 + 8}" fill="#fff" stroke="#1b1b2b" stroke-width="5"/>` +
    `<path d="M${cx - 22} ${y + h - 6} L${cx + (tail === 'down' ? 30 : -30)} ${y + h + 46} L${cx + 22} ${y + h - 6} Z" fill="#fff" stroke="#1b1b2b" stroke-width="5" stroke-linejoin="round"/>` +
    `<ellipse cx="${cx}" cy="${y + h / 2 - 2}" rx="${w / 2 - 3}" ry="${h / 2 + 4}" fill="#fff"/>` +
    lines.map((l, i) => `<text x="${cx}" y="${y + 40 + i * lh}" text-anchor="middle" font-family="'Noto Sans KR','Noto Sans JP','Malgun Gothic',Arial,sans-serif" font-size="34" font-weight="700" fill="#14141f">${esc(l)}</text>`).join('') + '</g>';
  return { svg, region: { x: (x + 20) / W, y: (y + 4) / H, w: (w - 40) / W, h: (h - 4) / H, text, lang, bg: '#ffffff' } };
}
function caption(x, y, w, text, lang) {
  const lines = lang === 'ko' ? text.match(/.{1,16}/g) : wrap(text, 30), lh = 40, h = lines.length * lh + 28;
  return { svg: `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f6e7b4" stroke="#1b1b2b" stroke-width="4"/>` + lines.map((l, i) => `<text x="${x + 18}" y="${y + 42 + i * lh}" font-family="'Noto Sans KR',Georgia,serif" font-size="30" font-style="italic" fill="#2a2418">${esc(l)}</text>`).join('') + '</g>', region: { x: (x + 14) / W, y: (y + 4) / H, w: (w - 28) / W, h: (h - 8) / H, text, lang, bg: '#f6e7b4' } };
}
const lantern = (x, y, s = 1, glow = .5) => `<g transform="translate(${x} ${y}) scale(${s})"><circle r="${150 * (0.6 + glow)}" fill="#ffd36b" opacity="${glow * .35}"/><circle r="${90 * (0.6 + glow)}" fill="#ffd36b" opacity="${glow * .45}"/><rect x="-30" y="-48" width="60" height="96" rx="14" fill="#ffe9a8" stroke="#1b1b2b" stroke-width="5"/><rect x="-22" y="-62" width="44" height="14" fill="#1b1b2b"/><path d="M-12 -86 Q0 -108 12 -86" fill="none" stroke="#1b1b2b" stroke-width="5"/><circle cx="-10" cy="-4" r="5" fill="#1b1b2b"/><circle cx="10" cy="-4" r="5" fill="#1b1b2b"/><path d="M-9 14 Q0 24 9 14" fill="none" stroke="#1b1b2b" stroke-width="4" stroke-linecap="round"/></g>`;
const mara = (x, y, s = 1, book = false) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-60 200 Q-70 40 0 40 Q70 40 60 200 Z" fill="#c8453d" stroke="#1b1b2b" stroke-width="5"/><circle cy="-10" r="52" fill="#f2c9a0" stroke="#1b1b2b" stroke-width="5"/><path d="M-54 -14 Q-50 -66 0 -64 Q52 -66 54 -14 Q30 -40 0 -36 Q-30 -40 -54 -14Z" fill="#2b1d17" stroke="#1b1b2b" stroke-width="4"/><circle cx="-18" cy="-4" r="5" fill="#1b1b2b"/><circle cx="18" cy="-4" r="5" fill="#1b1b2b"/><path d="M-12 16 Q0 26 12 16" fill="none" stroke="#1b1b2b" stroke-width="4" stroke-linecap="round"/>${book ? '<path d="M-70 110 L0 90 L70 110 L70 170 L0 150 L-70 170 Z" fill="#3a63b5" stroke="#1b1b2b" stroke-width="5"/><path d="M0 90 V150" stroke="#1b1b2b" stroke-width="4"/>' : ''}</g>`;
function shelves(glow) {
  let s = ''; const cols = ['#7a3f2c', '#2f5d8a', '#4f7a3d', '#8a6a2a', '#5b3a7a', '#a3463a'];
  for (let r = 0; r < 4; r++) { const y = 120 + r * 190; s += `<rect x="40" y="${y + 150}" width="${W - 80}" height="18" fill="#3a2518"/>`; for (let i = 0; i < 18; i++) { const bw = 34 + (i * 7 + r * 5) % 22, bh = 100 + (i * 13 + r * 17) % 40; s += `<rect x="${52 + i * 46}" y="${y + 150 - bh}" width="${bw > 44 ? 42 : bw}" height="${bh}" fill="${cols[(i + r) % 6]}" stroke="#1b1b2b" stroke-width="3" opacity="${.75 + glow * .25}"/>`; } }
  return s;
}
function page({ glow, L, M, bubbles = [], captions = [] }) {
  const regions = []; let over = '';
  for (const c of captions) { const r = caption(c.x, c.y, c.w, c.text, c.lang); over += r.svg; regions.push(r.region); }
  for (const b of bubbles) { const r = bubble(b.x, b.y, b.w, b.text, b.lang, b.tail); over += r.svg; regions.push(r.region); }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${glow > .6 ? '#3b2f66' : '#17203f'}"/><stop offset="1" stop-color="#0c1122"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>${shelves(glow)}<rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="#1b1b2b" stroke-width="14"/>${L ? lantern(L[0], L[1], L[2], glow) : ''}${M ? mara(M[0], M[1], M[2], M[3]) : ''}${over}</svg>`;
  return { url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), w: W, h: H, regions };
}
export const DEMO_CHAPTERS = [
  { title: 'Chapter 1: After Closing Time (English)', lang: 'en', pages: [
    page({ glow: .15, M: [270, 840, 1.5], captions: [{ x: 60, y: 60, w: 560, text: 'After closing time, the library was never quite empty.', lang: 'en' }], bubbles: [{ x: 470, y: 330, w: 380, text: 'Who left a lantern on the shelf?', lang: 'en' }] }),
    page({ glow: .5, L: [650, 800, 1.7], M: [250, 860, 1.4], bubbles: [{ x: 70, y: 280, w: 400, text: 'I am Lumi. I glow when stories are read aloud.', lang: 'en', tail: 'down' }, { x: 470, y: 90, w: 380, text: 'Then let us read!', lang: 'en' }] }),
    page({ glow: .8, L: [640, 640, 1.9], M: [260, 880, 1.5, true], captions: [{ x: 60, y: 60, w: 600, text: 'One page. Two pages. The whole room began to shine.', lang: 'en' }] }),
    page({ glow: 1, L: [660, 720, 2], M: [250, 880, 1.5, true], bubbles: [{ x: 60, y: 200, w: 400, text: 'Every reader lights a lamp.', lang: 'en' }, { x: 470, y: 1000, w: 380, text: 'Same time tomorrow?', lang: 'en' }] })
  ] },
  { title: '2장: 다시 만난 날 (Korean)', lang: 'ko', pages: [
    page({ glow: .3, M: [260, 870, 1.5], L: [680, 840, 1.5], captions: [{ x: 60, y: 60, w: 560, text: '도서관은 다시 조용해졌어요.', lang: 'ko' }], bubbles: [{ x: 70, y: 330, w: 340, text: '안녕, 루미!', lang: 'ko' }] }),
    page({ glow: .7, M: [260, 880, 1.5, true], L: [660, 700, 1.8], bubbles: [{ x: 440, y: 120, w: 420, text: '오늘은 어떤 이야기를 읽을까요?', lang: 'ko' }, { x: 70, y: 330, w: 380, text: '용감한 거북이 이야기!', lang: 'ko' }] })
  ] }
];

export const DEMO_WORK = normalizeWork({
  source: 'demo', sourceId: 'lantern-library', sourceUrl: 'https://scholi-nexus.vercel.app/', title: 'The Lantern Library', subtitle: 'A short demo webcomic',
  creators: [{ name: 'SCHOLI READ Studio', role: 'author' }], kind: 'webcomic', language: 'en', originalLanguage: 'en', year: 2026, publisher: 'SCHOLI READ',
  description: 'An original six-page demo comic made for SCHOLI READ. Chapter 1 is in English, chapter 2 in Korean, so you can try auto-translate, dim and light modes, page transitions and bookmarks.',
  status: 'completed', chapters: 2, rating: 'general', tags: ['demo', 'library', 'friendship'], access: 'read-here',
  rights: { status: 'open-license', statement: 'Original artwork and text released under CC0 for SCHOLI READ.', license: 'CC0 1.0' }, readable: { type: 'demo', id: 'lantern-library' }, harvestedAt: '2026-12-16T00:00:00Z'
});
