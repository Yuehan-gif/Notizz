import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Note, TrashedNote } from '@/store/types';

export interface Backup {
  id: string;
  createdAt: number;
  /** Why it was taken: the daily snapshot, or right before a restore */
  reason: 'daily' | 'before-restore';
  data: BackupData;
}

export interface BackupData {
  app: 'notizz';
  formatVersion: 1;
  createdAt: number;
  notes: Note[];
  trash: TrashedNote[];
  folders: string[];
  folderOrder: string[];
  pinnedFolders: string[];
}

interface NotizzDB extends DBSchema {
  /** One record per note. Trashed notes carry a `deletedAt`. */
  notes: { key: string; value: Note | TrashedNote };
  /** Everything else: app state under 'app', recovery leftovers under other keys */
  meta: { key: string; value: unknown };
  backups: { key: string; value: Backup };
}

let connection: Promise<IDBPDatabase<NotizzDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<NotizzDB>> {
  connection ??= openDB<NotizzDB>('notizz', 1, {
    upgrade(db) {
      db.createObjectStore('notes', { keyPath: 'id' });
      db.createObjectStore('meta');
      db.createObjectStore('backups', { keyPath: 'id' });
    },
    blocking(_current, _next, event) {
      // A newer app version in another tab wants to upgrade
      (event.target as IDBDatabase).close();
      connection = null;
    },
    terminated() {
      connection = null;
    },
  }).catch((error) => {
    connection = null; // allow a retry
    throw error;
  });
  return connection;
}

/** Ask the OS to flush to disk before reporting success, so a dead battery loses nothing. */
export const DURABLE = { durability: 'strict' } as const;
