import type { BackupData } from '@/lib/storage/db';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface NoteConflict {
  remoteTitle: string;
  remoteContent: string; // HTML
  remoteFolder: string;
  remoteIsPinned: boolean;
  remoteColor: string;
  remoteUpdatedAt: number;
}

export interface Note {
  id: string;
  title: string;             // dedicated title (separate from content)
  content: string;           // TipTap HTML
  folder: string;            // '' = no folder
  isArchived: boolean;
  isPinned: boolean;
  color: string;             // color key e.g. 'default','coral','peach'…
  createdAt: number;
  updatedAt: number;
  showCheckedItems: boolean;
  order: number;
  manualOrder: boolean;      // true = user dragged this note; false = auto-chronological
  reminder: number | null;
  reminderFired: boolean;
  conflict: NoteConflict | null;
}

/** A deleted note. Kept for TRASH_DAYS, then removed for good. */
export interface TrashedNote extends Note {
  deletedAt: number;
  /** Link to the remote copy at the time of deletion, needed to undo */
  syncEntry?: SyncMapEntry;
}

export type SortField = 'updatedAt' | 'createdAt';
export type SortDirection = 'desc' | 'asc';
export type SyncStatus = 'idle' | 'syncing' | 'success' | 'error' | 'cancelled';
export type CheckboxSortMode = 'move' | 'stay';
export type SwipeMode = 'both' | 'left-only' | 'none';

export interface SyncMapEntry {
  ncId: number;
  etag: string;
  lastSyncedAt: number;
}

export interface SyncProgress {
  phase: string;
  current: number;
  total: number;
}

export interface SyncCursor {
  phase: 'delete' | 'pull' | 'push';
  pendingIds: string[];
  startedAt: number;
}

export interface SyncLogEntry {
  timestamp: number;
  durationMs: number;
  pushed: number;
  pulled: number;
  deleted: number;
  errors: string[];
  status: 'success' | 'error' | 'cancelled';
}

export type Language = 'en' | 'de';

export type SyncInterval = 'manual' | 'onExit' | '10m' | '1h';

/** State that only matters while the app is open */
export type TransientKey =
  | 'activeView' | 'searchQuery' | 'editingNoteId'
  | 'syncStatus' | 'syncError' | 'syncProgress';

type Persisted<T> = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [K in keyof T as K extends TransientKey ? never : T[K] extends (...args: any[]) => any ? never : K]: T[K];
};

/** Everything that is written to storage */
export type PersistedState = Persisted<NotizzState>;

/** What is needed to bring back a deleted folder */
export interface RemovedFolder {
  name: string;
  noteIds: string[];
  folderOrder: string[];
  wasPinned: boolean;
}

export interface NotizzState {
  /* data */
  notes: Note[];
  trash: TrashedNote[];
  folders: string[];
  folderOrder: string[];       // manual folder ordering
  pinnedFolders: string[];     // pinned folder names

  /* ui */
  activeView: string;       // 'all' | 'archive' | folder name
  searchQuery: string;
  theme: 'dark' | 'light';
  language: Language;
  defaultFolder: string;
  sortField: SortField;
  sortDirection: SortDirection;
  checkboxSortMode: CheckboxSortMode; // 'move' = sort checked to bottom, 'stay' = keep in place
  useAbbreviations: boolean;   // abbreviate long names instead of truncating with '...'
  swipeMode: SwipeMode;        // 'both' | 'left-only' | 'none'
  enableHashtags: boolean;
  editingNoteId: string | null;

  /* Nextcloud sync */
  ncServerUrl: string;
  ncUsername: string;
  ncAppPassword: string;
  ncSyncMap: Record<string, SyncMapEntry>;  // localId → { ncId, etag, lastSyncedAt }
  ncLastSync: number;
  syncInterval: SyncInterval;
  syncStatus: SyncStatus;
  syncError: string | null;
  pendingDeletes: number[];    // Nextcloud note IDs queued for deletion
  pendingTitleDeletes: string[]; // Normalized titles queued for remote deletion
  pendingContentDeletes: string[]; // Normalized content hashes queued for remote deletion
  syncProgress: SyncProgress | null;
  syncCursor: SyncCursor | null;

  /* advanced tools */
  advancedToolsEnabled: boolean;
  showNextcloudSync: boolean;
  syncPaused: boolean;
  syncLogs: SyncLogEntry[];

  /* note CRUD */
  addNote: (partial?: Partial<Note>) => string;
  updateNote: (id: string, patch: Partial<Note>) => void;
  updateNoteFromSync: (id: string, patch: Partial<Note>) => void;
  /** Move notes to the trash. Notes without any text are dropped right away. */
  deleteNotes: (ids: string[]) => void;
  deleteNote: (id: string) => void;
  restoreFromTrash: (ids: string[]) => void;
  /** Remove from the trash for good */
  deleteForever: (ids: string[]) => void;
  purgeExpiredTrash: () => void;
  togglePin: (id: string) => void;
  setArchived: (ids: string[], isArchived: boolean) => void;
  /** @param pin a note that was dragged into or out of the pinned ones */
  reorderNotes: (ids: string[], pin?: { id: string; isPinned: boolean }) => void;
  resolveConflict: (id: string, choice: 'local' | 'remote' | 'merged', mergedData?: Partial<Note>) => void;

  /* folder CRUD */
  addFolder: (name: string) => void;
  removeFolder: (name: string) => RemovedFolder;
  undoRemoveFolder: (removed: RemovedFolder) => void;
  renameFolder: (oldName: string, newName: string) => void;
  reorderFolders: (ordered: string[]) => void;
  toggleFolderPin: (name: string) => void;

  /* ui actions */
  setActiveView: (view: string) => void;
  setSearchQuery: (q: string) => void;
  setLanguage: (language: Language) => void;
  setTheme: (t: 'dark' | 'light') => void;
  setDefaultFolder: (f: string) => void;
  setSortField: (f: SortField) => void;
  setSortDirection: (d: SortDirection) => void;
  setCheckboxSortMode: (mode: CheckboxSortMode) => void;
  setUseAbbreviations: (v: boolean) => void;
  setSwipeMode: (mode: SwipeMode) => void;
  toggleHashtags: () => void;
  setEditingNoteId: (id: string | null) => void;

  /* nextcloud sync */
  setNcCredentials: (url: string, user: string, pass: string) => void;
  clearNcCredentials: () => void;
  setSyncStatus: (status: SyncStatus, error?: string | null) => void;
  updateSyncMap: (localId: string, ncId: number, etag?: string) => void;
  updateSyncMapEntry: (localId: string, entry: Partial<SyncMapEntry>) => void;
  removeSyncMapEntry: (localId: string) => void;
  setNcLastSync: (ts: number) => void;
  setSyncProgress: (progress: SyncProgress | null) => void;
  setSyncCursor: (cursor: SyncCursor | null) => void;
  setSyncInterval: (interval: SyncInterval) => void;

  /* advanced tools actions */
  setAdvancedToolsEnabled: (v: boolean) => void;
  setShowNextcloudSync: (v: boolean) => void;
  setSyncPaused: (v: boolean) => void;
  addSyncLog: (entry: SyncLogEntry) => void;
  clearSyncLogs: () => void;
  resetSyncMap: () => void;
  purgePendingDeletes: () => void;
  clearArchive: () => void;
  clearAllData: () => void;

  /* import & maintenance */
  /** Add notes that are not here yet. Existing notes are never overwritten. */
  importNotes: (notes: Note[], folders: string[]) => { added: number; skipped: number };
  /** Move exact copies to the trash. Returns their ids. */
  deduplicateNotes: () => string[];
  /** Replace all notes and folders with a backup */
  restoreBackup: (data: BackupData) => void;
}
