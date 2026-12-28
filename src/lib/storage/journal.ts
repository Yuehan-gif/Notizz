import type { Note, TrashedNote } from '@/store/types';

/**
 * IndexedDB writes are asynchronous, so a page that is killed right after a
 * change could lose it. Every change is therefore first noted synchronously in
 * localStorage and removed once IndexedDB has confirmed the write. Leftovers
 * are applied on the next start.
 */

export interface Changes {
  puts: (Note | TrashedNote)[];
  deletes: string[];
  meta: Record<string, unknown> | null;
}

interface JournalEntry extends Changes {
  ts: number;
}

const PREFIX = 'notizz-journal:';
const ownKey = PREFIX + Math.random().toString(36).slice(2);

export function writeJournal(changes: Changes) {
  try {
    localStorage.setItem(ownKey, JSON.stringify({ ...changes, ts: Date.now() }));
  } catch {
    // Too large or storage full: an outdated entry must not stay behind
    clearJournals([ownKey]);
  }
}

export function clearOwnJournal() {
  clearJournals([ownKey]);
}

export function clearJournals(keys: string[]) {
  try {
    keys.forEach((key) => localStorage.removeItem(key));
  } catch {
    // storage unavailable, nothing to clear
  }
}

export function readJournals(): { keys: string[]; entries: JournalEntry[] } {
  const keys: string[] = [];
  const entries: JournalEntry[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(PREFIX)) keys.push(key);
    }
    for (const key of keys) {
      try {
        const entry = JSON.parse(localStorage.getItem(key) ?? '');
        if (Array.isArray(entry.puts) && Array.isArray(entry.deletes)) entries.push(entry);
      } catch {
        // unreadable entry
      }
    }
  } catch {
    // storage unavailable
  }
  return { keys, entries: entries.sort((a, b) => a.ts - b.ts) };
}
