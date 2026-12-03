// Photos and reports kept with her records (Session 3 steps 13 and 14). Pure functions, so
// they can be tested without a phone.

// The file ids a record uses: a receipt photo (expenses, second tithe expenses), a lab report,
// a recipe's photos and its page picture, a My Collection item's finished and in the box photos, or
// a Feast journal entry's photos (0.62.0).
export function filesOf(table, data) {
  if (!data) return [];
  if (table === 'recipe') return [...new Set([...(data.photoFileIds || []), data.picture?.id].filter(Boolean))];
  if (table === 'feast_journal') return [...new Set((data.photos || []).map((x) => x?.id).filter(Boolean))];
  if (table === 'collection') return [...new Set([data.photos?.finished?.id, data.photos?.box?.id].filter(Boolean))];
  return data.file?.id ? [data.file.id] : [];
}

// The files a record used before an edit and doesn't any more (a recipe photo replaced).
export function droppedFiles(table, before, after) {
  const now = new Set(filesOf(table, after));
  return filesOf(table, before).filter((id) => !now.has(id));
}

// Photos and reports opened on a phone are kept there to open fast, up to this much. Older
// ones are fetched again when opened; they stay on the server.
export const FILE_CACHE_BYTES = 60 * 1024 * 1024;

// Which kept files to let go: the least recently opened first, until what's left fits.
// Never one still waiting to be sent (or deleted) there, and never `keep` (the one just opened).
// rows: { id, size, usedAt, pending }
export function filesToForget(rows, limit = FILE_CACHE_BYTES, keep = null) {
  let total = rows.reduce((n, r) => n + (r.size || 0), 0);
  const out = [];
  for (const r of rows.filter((x) => !x.pending && x.id !== keep).sort((a, b) => (a.usedAt || 0) - (b.usedAt || 0))) {
    if (total <= limit) break;
    out.push(r.id); total -= r.size || 0;
  }
  return out;
}
