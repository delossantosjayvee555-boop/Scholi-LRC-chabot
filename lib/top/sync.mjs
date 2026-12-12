import {cleanBoard, titleKey, MAX_BOOKS, MAX_BORROWERS} from '../../public/top-core.mjs';

export function mergeTotals(before, {borrowers, books}) {
  const valid = (rows, limit, key, max) => Array.isArray(rows) && rows.length && rows.length <= limit &&
    rows.every(r => typeof r?.[key] === 'string' && r[key].trim() && Number.isSafeInteger(r.count) && r.count > 0 && r.count <= max);
  if (!valid(borrowers, MAX_BORROWERS, 'name', 9999) || !valid(books, MAX_BOOKS, 'title', 99999)
      || borrowers.some(r => typeof r.grade !== 'string' || !r.grade.trim())
      || new Set(books.map(b => titleKey(b.title))).size !== books.length) return null;
  const old = new Map(before.books.map(b => [titleKey(b.title), b]));
  const next = cleanBoard({settings: before.settings, borrowers,
    books: books.map(({title,count}) => ({...old.get(titleKey(title)), title, borrowed:count}))});
  if (next.borrowers.length !== borrowers.length || next.books.length !== books.length) return null;
  // Require a deliberate first publication from the dashboard.
  if (!before.updated) next.settings.showBorrowers = next.settings.showBooks = false;
  return next;
}
