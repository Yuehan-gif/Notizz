import type { Note } from '@/store/types';

/** Remove title prefixes that the Nextcloud sync adds. Counters like "(2)" are the user's own text. */
export function stripSyncTitleMarkers(title: string): string {
  return title
    .replace(/^_pos[a-z0-9_-]+_ts-?\d+_/i, '')
    .replace(/^_pos[a-z0-9_-]+_/i, '')
    .replace(/^_ts-?\d+_/i, '')
    .replace(/\s*_archived_\s*/gi, '')
    .trim();
}

/** Title reduced to what identifies a note for the sync: no markers, no counter, lower case. */
export function normalizeTitle(title?: string): string {
  let current = title ?? '';
  let previous: string;
  do {
    previous = current;
    current = stripSyncTitleMarkers(current).replace(/\s*\(\d+\)\s*$/, '').trim();
  } while (current !== previous);
  return current.toLowerCase();
}

/** First 500 characters of the plain text, for the sync's content matching. */
export function normalizeContent(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .substring(0, 500);
}

export function isEmptyNote(note: Pick<Note, 'title' | 'content'>): boolean {
  return !note.title.trim() && !note.content.replace(/<[^>]*>/g, '').trim();
}
