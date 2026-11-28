import crypto from 'node:crypto';

const WIKI_LINK_RE = /\[\[([^[\]|#]+?)(?:\|[^[\]]+)?\]\]/g;

/**
 * Extract unique wiki-link target titles from Markdown content.
 */
export function extractWikiLinks(content = '') {
  const titles = new Set();
  if (typeof content !== 'string') return [];
  let match;
  WIKI_LINK_RE.lastIndex = 0;
  while ((match = WIKI_LINK_RE.exec(content)) !== null) {
    const title = match[1].trim();
    if (title) titles.add(title);
  }
  return Array.from(titles);
}

/**
 * Synchronize outgoing note_links for a given source note based on [[Title]] references.
 */
export function syncNoteLinks(db, sourceNoteId, content) {
  const titles = extractWikiLinks(content);
  db.prepare('DELETE FROM note_links WHERE source_note_id = ?').run(sourceNoteId);

  if (titles.length === 0) return [];

  const findByTitle = db.prepare('SELECT id FROM notes WHERE LOWER(TRIM(title)) = LOWER(TRIM(?)) LIMIT 1');
  const insertLink = db.prepare(
    'INSERT OR IGNORE INTO note_links (id, source_note_id, target_note_id, created_at) VALUES (?, ?, ?, ?)'
  );

  const now = Date.now();
  const linkedIds = [];
  for (const title of titles) {
    const target = findByTitle.get(title);
    if (target && target.id !== sourceNoteId) {
      insertLink.run(crypto.randomUUID(), sourceNoteId, target.id, now);
      linkedIds.push(target.id);
    }
  }
  return linkedIds;
}

/**
 * Re-sync incoming links when a note is created or renamed so existing [[Title]] references resolve.
 */
export function resyncLinksForTitle(db, targetNoteId, targetTitle) {
  if (!targetTitle || !targetTitle.trim()) return;
  const candidates = db
    .prepare('SELECT id, content FROM notes WHERE id != ? AND content LIKE ?')
    .all(targetNoteId, `%[[%`);

  const lowerTarget = targetTitle.trim().toLowerCase();
  const insertLink = db.prepare(
    'INSERT OR IGNORE INTO note_links (id, source_note_id, target_note_id, created_at) VALUES (?, ?, ?, ?)'
  );
  const now = Date.now();

  for (const note of candidates) {
    const refs = extractWikiLinks(note.content);
    if (refs.some((r) => r.toLowerCase() === lowerTarget)) {
      insertLink.run(crypto.randomUUID(), note.id, targetNoteId, now);
    }
  }
}

/**
 * Query backlinks for a note along with a short context snippet.
 */
export function getBacklinks(db, noteId, noteTitle = '') {
  const rows = db
    .prepare(
      `SELECT n.id, n.title, n.content, n.updated_at
       FROM note_links nl
       JOIN notes n ON n.id = nl.source_note_id
       WHERE nl.target_note_id = ?
       ORDER BY n.updated_at DESC`
    )
    .all(noteId);

  const needle = noteTitle ? `[[${noteTitle}` : '[[';
  return rows.map((row) => {
    const lines = (row.content || '').split('\n');
    const matchLine =
      lines.find((line) => line.toLowerCase().includes(needle.toLowerCase())) ||
      lines.find((line) => line.trim().length > 0) ||
      '';
    return {
      id: row.id,
      title: row.title,
      updated_at: row.updated_at,
      snippet: matchLine.trim().slice(0, 140),
    };
  });
}
