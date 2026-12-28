import type { Note } from '@/store/types';
import { stripSyncTitleMarkers } from './noteText';

/**
 * Full content, ignoring only editor markup that carries no meaning.
 * Checkbox state, formatting and links stay in, so they count as differences.
 */
function contentKey(html: string): string {
  return html
    .replace(/<li\b[^>]*data-checked="(true|false)"[^>]*>/gi, '<task-$1>')
    .replace(/<\/?(?:label|input|span|div)\b[^>]*>/gi, '')
    .replace(/>\s+</g, '><')
    .trim();
}

/** Two notes with the same key are complete copies of each other. */
export function duplicateKey(note: Note): string {
  return JSON.stringify([
    stripSyncTitleMarkers(note.title || ''),
    contentKey(note.content || ''),
    note.folder || '',
    note.color || 'default',
    note.isArchived,
    note.isPinned,
    note.reminder ?? null,
  ]);
}

/** Notes that are complete copies of another note. One note per group is always kept. */
export function findDuplicateNotes(notes: Note[], isSynced: (id: string) => boolean): Note[] {
  const groups = new Map<string, Note[]>();
  for (const note of notes) {
    if (note.conflict) continue; // holds an unresolved second version
    const key = duplicateKey(note);
    const group = groups.get(key);
    if (group) group.push(note);
    else groups.set(key, [note]);
  }

  return [...groups.values()].flatMap((group) =>
    [...group]
      .sort((a, b) => Number(isSynced(b.id)) - Number(isSynced(a.id)) || b.updatedAt - a.updatedAt)
      .slice(1),
  );
}
