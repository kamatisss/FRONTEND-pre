// Staff queues grouped by WHEN (backend work_queues.with_sections, ?grouped=1): which headers go where on a page,
// and the ?show= value for opening or folding a section. The header itself: components/ui/QueueSections.jsx.

/**
 * This page's rows under their section headers, plus the headers of folded sections (in section order).
 * Folded sections that come after this page's rows are listed on the last page only, so they don't sit between
 * two pages of the same open section. → [{ type: 'header', section, continued } | { type: 'row', row }]
 */
export function sectionItems(rows, sections, { page = 1, pages = 1 } = {}) {
  if (!Array.isArray(sections) || !sections.length) return rows.map((row) => ({ type: 'row', row }));
  const at = Object.fromEntries(sections.map((s, i) => [s.key, i]));
  const first = rows.length ? (at[rows[0].section] ?? 0) : Infinity;
  const last = rows.length ? (at[rows[rows.length - 1].section] ?? sections.length) : -1;
  const out = [];
  sections.forEach((s, i) => {
    if (!s.count) return;
    if (s.open) {
      const mine = rows.filter((r) => r.section === s.key);
      if (!mine.length) return;
      out.push({ type: 'header', section: s, continued: page > 1 && i === first });
      mine.forEach((row) => out.push({ type: 'row', row }));
    } else if (!rows.length || i < first || (i > last && page >= pages)) {
      out.push({ type: 'header', section: s });
    }
  });
  return out;
}

/** The ?show= value after opening or folding one section ('none' when every section is folded). */
export function toggledShow(sections, key) {
  const open = new Set((sections || []).filter((s) => s.open).map((s) => s.key));
  if (open.has(key)) open.delete(key); else open.add(key);
  return [...open].join(',') || 'none';
}

/** Everything in the queue, folded sections included (a grouped page's own count is only what's shown). */
export const queueTotal = (data) => (Array.isArray(data?.sections) ? data.sections.reduce((n, s) => n + s.count, 0) : data?.count);
