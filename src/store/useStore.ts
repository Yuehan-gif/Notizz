'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { v4 as uuidv4 } from 'uuid';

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
export type SyncInterval = 'manual' | 'onExit' | '10m' | '1h';

export interface NotizzState {
  /* data */
  notes: Note[];
  folders: string[];
  folderOrder: string[];       // manual folder ordering
  pinnedFolders: string[];     // pinned folder names

  /* ui */
  activeView: string;       // 'all' | 'archive' | folder name
  searchQuery: string;
  theme: 'dark' | 'light';
  defaultFolder: string;
  sortField: SortField;
  sortDirection: SortDirection;
  isEditMode: boolean;        // transient: DnD edit mode
  checkboxSortMode: CheckboxSortMode; // 'move' = sort checked to bottom, 'stay' = keep in place
  useAbbreviations: boolean;   // abbreviate long names instead of truncating with '...'
  swipeMode: SwipeMode;        // 'both' | 'left-only' | 'none'
  enableHashtags: boolean;
  activeTag: string | null;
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
  deleteNote: (id: string) => void;
  restoreNotes: (notes: Note[]) => void;
  togglePin: (id: string) => void;
  toggleArchive: (id: string) => void;
  reorderNotes: (ids: string[]) => void;
  snapshotOrder: (ids: string[]) => void;
  resolveConflict: (id: string, choice: 'local' | 'remote' | 'merged', mergedData?: Partial<Note>) => void;

  /* folder CRUD */
  addFolder: (name: string) => void;
  removeFolder: (name: string) => void;
  renameFolder: (oldName: string, newName: string) => void;
  reorderFolders: (ordered: string[]) => void;
  toggleFolderPin: (name: string) => void;

  /* ui actions */
  setActiveView: (view: string) => void;
  setSearchQuery: (q: string) => void;
  setTheme: (t: 'dark' | 'light') => void;
  setDefaultFolder: (f: string) => void;
  setSortField: (f: SortField) => void;
  setSortDirection: (d: SortDirection) => void;
  setEditMode: (v: boolean) => void;
  setCheckboxSortMode: (mode: CheckboxSortMode) => void;
  setUseAbbreviations: (v: boolean) => void;
  setSwipeMode: (mode: SwipeMode) => void;
  toggleHashtags: () => void;
  setActiveTag: (tag: string | null) => void;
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
  importNotes: (notes: Note[], folders: string[]) => void;
  deduplicateNotes: () => number;
}

/* ------------------------------------------------------------------ */
/*  Store                                                              */
/* ------------------------------------------------------------------ */

export const useStore = create<NotizzState>()(
  persist(
    (set, get) => ({
      notes: [],
      folders: [],
      folderOrder: [],
      pinnedFolders: [],
      activeView: 'all',
      searchQuery: '',
      theme: 'dark',
      defaultFolder: 'all',
      sortField: 'createdAt',
      sortDirection: 'desc',
      isEditMode: false,
      checkboxSortMode: 'stay' as CheckboxSortMode,
      useAbbreviations: false,
      swipeMode: 'both' as SwipeMode,
      enableHashtags: true,
      activeTag: null,
      editingNoteId: null,

      /* Nextcloud sync defaults */
      ncServerUrl: '',
      ncUsername: '',
      ncAppPassword: '',
      ncSyncMap: {},
      ncLastSync: 0,
      syncInterval: 'manual' as SyncInterval,
      syncStatus: 'idle',
      pendingDeletes: [],
      pendingTitleDeletes: [],
      pendingContentDeletes: [],
      syncError: null,
      syncProgress: null,
      syncCursor: null,

      /* Advanced tools defaults */
      advancedToolsEnabled: false,
      showNextcloudSync: false,
      syncPaused: false,
      syncLogs: [],

      /* ---- Note CRUD ---- */

      addNote: (partial) => {
        const id = uuidv4();
        const now = Date.now();
        const { notes, sortDirection } = get();
        // Place new note at top or bottom based on sort direction
        const minOrder = notes.reduce((m, n) => Math.min(m, n.order), 0);
        const maxOrder = notes.reduce((m, n) => Math.max(m, n.order), -1);
        const newOrder = sortDirection === 'desc' ? minOrder - 1 : maxOrder + 1;
        const note: Note = {
          id,
          title: '',
          content: '',
          folder: get().activeView !== 'all' && get().activeView !== 'archive'
            ? get().activeView
            : '',
          isArchived: false,
          isPinned: false,
          color: 'default',
          createdAt: now,
          updatedAt: now,
          showCheckedItems: true,
          order: newOrder,
          manualOrder: false,
          reminder: null,
          reminderFired: false,
          conflict: null,
          ...partial,
        };
        set((s) => ({ notes: [note, ...s.notes] }));
        return id;
      },

      updateNote: (id, patch) =>
        set((s) => {
          const isContentChange = 'content' in patch || 'title' in patch;
          let orderPatch: Partial<Note> = {};

          // Auto-reposition when sortField is 'updatedAt' and content/title changed
          if (isContentChange && s.sortField === 'updatedAt') {
            const minOrder = s.notes.reduce((m, n) => Math.min(m, n.order), 0);
            const maxOrder = s.notes.reduce((m, n) => Math.max(m, n.order), 0);
            orderPatch = {
              order: s.sortDirection === 'desc' ? minOrder - 1 : maxOrder + 1,
            };
          }

          return {
            notes: s.notes.map((n) =>
              n.id === id ? { ...n, ...patch, ...orderPatch, updatedAt: Date.now() } : n,
            ),
          };
        }),

      // Sync-specific update: does NOT auto-set updatedAt, preserving
      // the remote timestamp so the next sync delta-check works correctly.
      updateNoteFromSync: (id, patch) =>
        set((s) => ({
          notes: s.notes.map((n) =>
            n.id === id ? { ...n, ...patch } : n,
          ),
        })),

      deleteNote: (id) =>
        set((s) => {
          const targetNote = s.notes.find((n) => n.id === id);
          const entry = s.ncSyncMap[id];
          const ncId = entry?.ncId;
          const newSyncMap = { ...s.ncSyncMap };
          delete newSyncMap[id];

          // Normalize title for title-based deletion backup
          let cleanT = targetNote?.title || '';
          cleanT = cleanT
            .replace(/^_pos[a-z0-9_-]+_ts-?\d+_/i, '')
            .replace(/^_pos[a-z0-9_-]+_/i, '')
            .replace(/^_ts-?\d+_/i, '')
            .replace(/\s*_archived_\s*/gi, '')
            .replace(/\s*\(\d+\)\s*$/gi, '')
            .trim()
            .toLowerCase();

          const cleanC = (targetNote?.content || '')
            .replace(/<[^>]*>/g, '')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase()
            .substring(0, 500);

          const newPendingTitleDeletes = cleanT && cleanT !== 'untitled'
            ? [...(s.pendingTitleDeletes || []), cleanT]
            : (s.pendingTitleDeletes || []);

          const newPendingContentDeletes = cleanC
            ? [...(s.pendingContentDeletes || []), cleanC]
            : (s.pendingContentDeletes || []);

          return {
            notes: s.notes.filter((n) => n.id !== id),
            ncSyncMap: newSyncMap,
            pendingDeletes: ncId != null
              ? [...s.pendingDeletes, ncId]
              : s.pendingDeletes,
            pendingTitleDeletes: newPendingTitleDeletes,
            pendingContentDeletes: newPendingContentDeletes,
          };
        }),

      restoreNotes: (restoredNotes) =>
        set((s) => {
          const restoredNcIds = new Set(
            restoredNotes
              .map((rn) => s.ncSyncMap[rn.id]?.ncId)
              .filter((ncId): ncId is number => ncId != null)
          );
          const restoredTitles = new Set(
            restoredNotes
              .map((rn) =>
                (rn.title || '')
                  .replace(/^_pos[a-z0-9_-]+_ts-?\d+_/i, '')
                  .replace(/^_pos[a-z0-9_-]+_/i, '')
                  .replace(/^_ts-?\d+_/i, '')
                  .replace(/\s*_archived_\s*/gi, '')
                  .replace(/\s*\(\d+\)\s*$/gi, '')
                  .trim()
                  .toLowerCase()
              )
              .filter((t) => t && t !== 'untitled')
          );
          const restoredContents = new Set(
            restoredNotes
              .map((rn) =>
                (rn.content || '')
                  .replace(/<[^>]*>/g, '')
                  .replace(/\s+/g, ' ')
                  .trim()
                  .toLowerCase()
                  .substring(0, 500)
              )
              .filter(Boolean)
          );

          const existingIds = new Set(s.notes.map((n) => n.id));
          const toAdd = restoredNotes.filter((n) => !existingIds.has(n.id));

          return {
            notes: [...toAdd, ...s.notes],
            pendingDeletes: s.pendingDeletes.filter((id) => !restoredNcIds.has(id)),
            pendingTitleDeletes: (s.pendingTitleDeletes || []).filter((t) => !restoredTitles.has(t)),
            pendingContentDeletes: (s.pendingContentDeletes || []).filter((c) => !restoredContents.has(c)),
          };
        }),

      togglePin: (id) =>
        set((s) => ({
          notes: s.notes.map((n) =>
            n.id === id ? { ...n, isPinned: !n.isPinned, updatedAt: Date.now() } : n,
          ),
        })),

      toggleArchive: (id) =>
        set((s) => ({
          notes: s.notes.map((n) =>
            n.id === id
              ? { ...n, isArchived: !n.isArchived, updatedAt: Date.now() }
              : n,
          ),
        })),

      reorderNotes: (ids) =>
        set((s) => ({
          notes: s.notes.map((n) => {
            const idx = ids.indexOf(n.id);
            return idx !== -1 ? { ...n, order: idx, manualOrder: true } : n;
          }),
        })),

      // Snapshot current visual order into order fields WITHOUT marking as manualOrder.
      // Used when entering edit mode to preserve the current display arrangement.
      snapshotOrder: (ids) =>
        set((s) => ({
          notes: s.notes.map((n) => {
            const idx = ids.indexOf(n.id);
            return idx !== -1 ? { ...n, order: idx } : n;
          }),
        })),

      resolveConflict: (id, choice, mergedData) =>
        set((s) => ({
          notes: s.notes.map((n) => {
            if (n.id !== id) return n;

            if (choice === 'local') {
              return { ...n, conflict: null, updatedAt: Date.now() };
            }

            if (choice === 'remote' && n.conflict) {
              return {
                ...n,
                title: n.conflict.remoteTitle,
                content: n.conflict.remoteContent,
                folder: n.conflict.remoteFolder,
                isPinned: n.conflict.remoteIsPinned,
                color: n.conflict.remoteColor,
                updatedAt: n.conflict.remoteUpdatedAt,
                conflict: null,
              };
            }

            if (choice === 'merged' && mergedData) {
              return {
                ...n,
                ...mergedData,
                conflict: null,
                updatedAt: Date.now(),
              };
            }

            return n;
          }),
        })),

      /* ---- Folder CRUD ---- */

      addFolder: (name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        set((s) => {
          if (s.folders.includes(trimmed)) return {};
          return {
            folders: [...s.folders, trimmed],
            folderOrder: [...s.folderOrder, trimmed],
          };
        });
      },

      removeFolder: (name) =>
        set((s) => ({
          folders: s.folders.filter((f) => f !== name),
          folderOrder: s.folderOrder.filter((f) => f !== name),
          pinnedFolders: s.pinnedFolders.filter((f) => f !== name),
          notes: s.notes.map((n) => (n.folder === name ? { ...n, folder: '' } : n)),
          activeView: s.activeView === name ? 'all' : s.activeView,
          defaultFolder: s.defaultFolder === name ? 'all' : s.defaultFolder,
        })),

      renameFolder: (oldName, newName) => {
        const trimmed = newName.trim();
        if (!trimmed || trimmed === oldName) return;
        set((s) => {
          if (s.folders.includes(trimmed)) return {};
          return {
            folders: s.folders.map((f) => (f === oldName ? trimmed : f)),
            folderOrder: s.folderOrder.map((f) => (f === oldName ? trimmed : f)),
            pinnedFolders: s.pinnedFolders.map((f) => (f === oldName ? trimmed : f)),
            notes: s.notes.map((n) =>
              n.folder === oldName ? { ...n, folder: trimmed } : n,
            ),
            activeView: s.activeView === oldName ? trimmed : s.activeView,
            defaultFolder: s.defaultFolder === oldName ? trimmed : s.defaultFolder,
          };
        });
      },

      reorderFolders: (ordered) => set({ folderOrder: ordered }),

      toggleFolderPin: (name) =>
        set((s) => ({
          pinnedFolders: s.pinnedFolders.includes(name)
            ? s.pinnedFolders.filter((f) => f !== name)
            : [...s.pinnedFolders, name],
        })),

      /* ---- UI ---- */

      setActiveView: (view) => set({ activeView: view }),
      setSearchQuery: (q) => set({ searchQuery: q }),
      toggleHashtags: () => set((s) => ({ enableHashtags: !s.enableHashtags, activeTag: null })),
      setActiveTag: (tag) => set({ activeTag: tag }),
      setEditingNoteId: (id) => set({ editingNoteId: id }),
      setTheme: (t) => set({ theme: t }),
      setDefaultFolder: (f) => set({ defaultFolder: f }),
      setSortField: (f) =>
        set((s) => {
          // Re-sort all notes by the new field and write order values
          const sorted = [...s.notes].sort((a, b) => {
            const aVal = a[f];
            const bVal = b[f];
            return s.sortDirection === 'desc' ? bVal - aVal : aVal - bVal;
          });
          return {
            sortField: f,
            notes: sorted.map((n, idx) => ({ ...n, order: idx })),
          };
        }),
      setSortDirection: (d) =>
        set((s) => {
          // Re-sort all notes by current field with new direction and write order values
          const sorted = [...s.notes].sort((a, b) => {
            const aVal = a[s.sortField];
            const bVal = b[s.sortField];
            return d === 'desc' ? bVal - aVal : aVal - bVal;
          });
          return {
            sortDirection: d,
            notes: sorted.map((n, idx) => ({ ...n, order: idx })),
          };
        }),
      setEditMode: (v) => set({ isEditMode: v }),
      setCheckboxSortMode: (mode) => set({ checkboxSortMode: mode }),
      setUseAbbreviations: (v) => set({ useAbbreviations: v }),
      setSwipeMode: (mode) => set({ swipeMode: mode }),

      /* ---- Nextcloud Sync ---- */

      setNcCredentials: (url, user, pass) =>
        set({ ncServerUrl: url.replace(/\/+$/, ''), ncUsername: user, ncAppPassword: pass }),

      clearNcCredentials: () =>
        set({
          ncServerUrl: '',
          ncUsername: '',
          ncAppPassword: '',
          ncSyncMap: {},
          ncLastSync: 0,
          syncStatus: 'idle',
          syncError: null,
          syncProgress: null,
          syncCursor: null,
        }),

      setSyncStatus: (status, error = null) =>
        set({ syncStatus: status, syncError: error }),

      updateSyncMap: (localId, ncId, etag) =>
        set((s) => ({
          ncSyncMap: {
            ...s.ncSyncMap,
            [localId]: {
              ncId,
              etag: etag || s.ncSyncMap[localId]?.etag || '',
              lastSyncedAt: Date.now(),
            },
          },
        })),

      updateSyncMapEntry: (localId, entry) =>
        set((s) => {
          const existing = s.ncSyncMap[localId];
          if (!existing) return {};
          return {
            ncSyncMap: {
              ...s.ncSyncMap,
              [localId]: { ...existing, ...entry },
            },
          };
        }),

      removeSyncMapEntry: (localId) =>
        set((s) => {
          const copy = { ...s.ncSyncMap };
          delete copy[localId];
          return { ncSyncMap: copy };
        }),

      setNcLastSync: (ts) => set({ ncLastSync: ts }),
      setSyncInterval: (interval) => set({ syncInterval: interval }),
      setSyncProgress: (progress) => set({ syncProgress: progress }),
      setSyncCursor: (cursor) => set({ syncCursor: cursor }),

      /* ---- Advanced Tools ---- */

      setAdvancedToolsEnabled: (v) => set({ advancedToolsEnabled: v }),
      setShowNextcloudSync: (v) => set({ showNextcloudSync: v }),
      setSyncPaused: (v) => set({ syncPaused: v }),
      addSyncLog: (entry) =>
        set((s) => ({
          syncLogs: [entry, ...s.syncLogs].slice(0, 10),
        })),
      clearSyncLogs: () => set({ syncLogs: [] }),
      resetSyncMap: () =>
        set({ ncSyncMap: {}, ncLastSync: 0, syncCursor: null, pendingDeletes: [] }),
      purgePendingDeletes: () =>
        set({ pendingDeletes: [] }),
      clearArchive: () =>
        set((s) => {
          const archived = s.notes.filter((n) => n.isArchived);
          const remaining = s.notes.filter((n) => !n.isArchived);
          const ncIdsToDelete: number[] = [];
          const titlesToDelete: string[] = [];
          const cleanedMap = { ...s.ncSyncMap };
          for (const note of archived) {
            const entry = cleanedMap[note.id];
            if (entry?.ncId) {
              ncIdsToDelete.push(entry.ncId);
            }
            let cleanT = note.title || '';
            cleanT = cleanT
              .replace(/^_pos[a-z0-9_-]+_ts-?\d+_/i, '')
              .replace(/^_pos[a-z0-9_-]+_/i, '')
              .replace(/^_ts-?\d+_/i, '')
              .replace(/\s*_archived_\s*/gi, '')
              .replace(/\s*\(\d+\)\s*$/gi, '')
              .trim()
              .toLowerCase();
            if (cleanT && cleanT !== 'untitled') {
              titlesToDelete.push(cleanT);
            }
            delete cleanedMap[note.id];
          }
          return {
            notes: remaining,
            ncSyncMap: cleanedMap,
            pendingDeletes: [...s.pendingDeletes, ...ncIdsToDelete],
            pendingTitleDeletes: [...(s.pendingTitleDeletes || []), ...titlesToDelete],
          };
        }),
      clearAllData: () =>
        set({
          notes: [],
          folders: [],
          folderOrder: [],
          pinnedFolders: [],
          ncSyncMap: {},
          ncLastSync: 0,
          pendingDeletes: [],
          pendingTitleDeletes: [],
          pendingContentDeletes: [],
          syncLogs: [],
          syncProgress: null,
          syncCursor: null,
          activeView: 'all',
          searchQuery: '',
          activeTag: null,
        }),

      /* ---- Import ---- */

      importNotes: (newNotes, newFolders) =>
        set((s) => {
          const existingFolders = new Set(s.folders);
          const existingOrder = [...s.folderOrder];
          newFolders.forEach((f) => {
            existingFolders.add(f);
            if (!existingOrder.includes(f)) existingOrder.push(f);
          });
          return {
            notes: [...s.notes, ...newNotes],
            folders: Array.from(existingFolders),
            folderOrder: existingOrder,
          };
        }),

      deduplicateNotes: () => {
        const { notes, ncSyncMap } = get();

        const stripHtml = (html: string): string => {
          return html
            .replace(/<[^>]*>/g, ' ')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>')
            .replace(/&quot;/gi, '"')
            .replace(/&#39;/gi, "'")
            .replace(/^[\s\-*+]*\[[ xX]\]\s*/gm, ' ')
            .replace(/^[\s\-*+]+/gm, ' ')
            .replace(/[\-*+]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
        };

        const normalizeTitle = (t?: string): string => {
          if (!t) return '';
          let str = t;
          str = str.replace(/^_pos[a-z0-9_-]+_ts-?\d+_/i, '');
          str = str.replace(/^_pos[a-z0-9_-]+_/i, '');
          str = str.replace(/^_ts-?\d+_/i, '');
          str = str.replace(/\s*_archived_\s*/gi, '');
          str = str.replace(/\s*\(\d+\)\s*$/gi, '');
          return str.trim().toLowerCase();
        };

        // Group notes by normalized title + normalized content + folder
        // so distinct notes sharing a title (e.g. two "Meeting" notes) are never merged/lost.
        const groupMap = new Map<string, Note[]>();
        for (const n of notes) {
          const normT = normalizeTitle(n.title);
          const normC = stripHtml(n.content || '').substring(0, 500);
          const key = `title:${normT}|||content:${normC}|||folder:${n.folder || ''}`;
          const group = groupMap.get(key) || [];
          group.push(n);
          groupMap.set(key, group);
        }

        const toDeleteIds = new Set<string>();
        const ncIdsToDelete: number[] = [];
        const noteTitleFixes: { id: string; title: string }[] = [];

        for (const [, group] of groupMap) {
          if (group.length > 1) {
            // Sort notes in group: prefer synced notes, then notes with longer content, then newest
            const sorted = [...group].sort((a, b) => {
              const aLinked = ncSyncMap[a.id] ? 1 : 0;
              const bLinked = ncSyncMap[b.id] ? 1 : 0;
              if (aLinked !== bLinked) return bLinked - aLinked;
              const aLen = (a.content || '').length + (a.title || '').length;
              const bLen = (b.content || '').length + (b.title || '').length;
              if (aLen !== bLen) return bLen - aLen;
              return b.updatedAt - a.updatedAt;
            });

            const keep = sorted[0];

            // Fix keep note title if it has (2) or _pos... stuck in it
            const cleanTitleStr = keep.title
              .replace(/^_pos[a-z0-9_-]+_ts-?\d+_/i, '')
              .replace(/^_pos[a-z0-9_-]+_/i, '')
              .replace(/^_ts-?\d+_/i, '')
              .replace(/\s*_archived_\s*/gi, '')
              .replace(/\s*\(\d+\)\s*$/gi, '')
              .trim();

            if (cleanTitleStr !== keep.title) {
              noteTitleFixes.push({ id: keep.id, title: cleanTitleStr });
            }

            const removeList = sorted.slice(1);
            for (const rem of removeList) {
              toDeleteIds.add(rem.id);
              const entry = ncSyncMap[rem.id];
              if (entry?.ncId) {
                ncIdsToDelete.push(entry.ncId);
              }
            }
          } else if (group.length === 1) {
            // Only strip internal Nextcloud sync prefixes on unique notes; preserve user titles like "Part (1)"
            const single = group[0];
            const cleanTitleStr = single.title
              .replace(/^_pos[a-z0-9_-]+_ts-?\d+_/i, '')
              .replace(/^_pos[a-z0-9_-]+_/i, '')
              .replace(/^_ts-?\d+_/i, '')
              .replace(/\s*_archived_\s*/gi, '')
              .trim();

            if (cleanTitleStr !== single.title) {
              noteTitleFixes.push({ id: single.id, title: cleanTitleStr });
            }
          }
        }

        if (toDeleteIds.size > 0 || noteTitleFixes.length > 0) {
          set((s) => {
            const titleFixMap = new Map(noteTitleFixes.map((f) => [f.id, f.title]));
            const updatedNotes = s.notes
              .filter((n) => !toDeleteIds.has(n.id))
              .map((n) => {
                const fixedTitle = titleFixMap.get(n.id);
                return fixedTitle !== undefined ? { ...n, title: fixedTitle } : n;
              });

            const cleanedMap = { ...s.ncSyncMap };
            for (const id of toDeleteIds) {
              delete cleanedMap[id];
            }

            return {
              notes: updatedNotes,
              ncSyncMap: cleanedMap,
              pendingDeletes: [...s.pendingDeletes, ...ncIdsToDelete],
            };
          });
        }

        return toDeleteIds.size;
      },
    }),
    {
      name: 'notizz-storage',
      version: 16,
      migrate: (persisted: unknown, version: number) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const state = persisted as any;

        if (version < 2) {
          // Backfill title on every note
          if (Array.isArray(state.notes)) {
            state.notes = state.notes.map((n: Record<string, unknown>) => ({
              ...n,
              title: n.title ?? '',
            }));
          }

          // Convert old sortOrder → sortField + sortDirection
          if ('sortOrder' in state) {
            state.sortField = 'updatedAt';
            state.sortDirection = state.sortOrder === 'oldest' ? 'asc' : 'desc';
            delete state.sortOrder;
          } else {
            state.sortField = state.sortField ?? 'updatedAt';
            state.sortDirection = state.sortDirection ?? 'desc';
          }
        }

        if (version < 3) {
          // Backfill Nextcloud sync fields
          state.ncServerUrl = state.ncServerUrl ?? '';
          state.ncUsername = state.ncUsername ?? '';
          state.ncAppPassword = state.ncAppPassword ?? '';
          state.ncSyncMap = state.ncSyncMap ?? {};
          state.ncLastSync = state.ncLastSync ?? 0;
        }

        if (version < 4) {
          state.syncInterval = state.syncInterval ?? 'manual';
        }

        if (version < 5) {
          state.folderOrder = state.folderOrder ?? (state.folders ?? []);
          state.pinnedFolders = state.pinnedFolders ?? [];
        }

        if (version < 6) {
          state.pendingDeletes = state.pendingDeletes ?? [];
          if (Array.isArray(state.notes)) {
            state.notes = state.notes.map((n: Record<string, unknown>) => ({
              ...n,
              manualOrder: n.manualOrder ?? false,
            }));
          }
        }

        if (version < 7) {
          state.advancedToolsEnabled = state.advancedToolsEnabled ?? false;
          state.syncPaused = state.syncPaused ?? false;
          state.syncLogs = state.syncLogs ?? [];
        }

        if (version < 8) {
          state.checkboxSortMode = state.checkboxSortMode ?? 'stay';
          // Sanitize sortField: 'manual' was removed as a valid SortField
          if (state.sortField && state.sortField !== 'updatedAt' && state.sortField !== 'createdAt') {
            state.sortField = 'createdAt';
            state.sortDirection = state.sortDirection ?? 'desc';
          }
        }

        if (version < 9) {
          // Sanitize sortField: 'manual' was removed as a valid SortField
          if (!state.sortField || (state.sortField !== 'updatedAt' && state.sortField !== 'createdAt')) {
            state.sortField = 'createdAt';
            state.sortDirection = state.sortDirection ?? 'desc';
          }
        }

        if (version < 10) {
          state.useAbbreviations = state.useAbbreviations ?? false;
        }

        if (version < 11) {
          state.swipeMode = state.swipeMode ?? 'both';
        }

        if (version < 12) {
          state.enableHashtags = state.enableHashtags ?? true;
          state.activeTag = state.activeTag ?? null;
        }

        if (version < 13) {
          if (Array.isArray(state.notes)) {
            state.notes = state.notes.map((n: any) => ({
              ...n,
              reminder: n.reminder ?? null,
              reminderFired: n.reminderFired ?? false,
            }));
          }
        }

        if (version < 14) {
          if (Array.isArray(state.notes)) {
            state.notes = state.notes.map((n: any) => ({
              ...n,
              conflict: n.conflict ?? null,
            }));
          }
        }

        if (version < 15) {
          // Migrate ncSyncMap from Record<string, number> to Record<string, SyncMapEntry>
          if (state.ncSyncMap && typeof state.ncSyncMap === 'object') {
            const oldMap = state.ncSyncMap as Record<string, unknown>;
            const newMap: Record<string, { ncId: number; etag: string; lastSyncedAt: number }> = {};
            for (const [localId, value] of Object.entries(oldMap)) {
              if (typeof value === 'number') {
                // Old format: plain number → convert
                newMap[localId] = { ncId: value, etag: '', lastSyncedAt: 0 };
              } else if (typeof value === 'object' && value !== null && 'ncId' in (value as object)) {
                // Already new format
                newMap[localId] = value as { ncId: number; etag: string; lastSyncedAt: number };
              }
            }
            state.ncSyncMap = newMap;
          }
          state.syncCursor = state.syncCursor ?? null;
          state.syncProgress = state.syncProgress ?? null;
        }

        if (version < 16) {
          state.showNextcloudSync = state.showNextcloudSync ?? false;
        }

        return state as NotizzState;
      },
      // Don't persist transient sync status or UI query/active edit state
      partialize: (state: NotizzState) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { syncStatus, syncError, syncProgress, isEditMode, searchQuery, editingNoteId, ...rest } = state;
        return rest;
      },
    },
  ),
);

/* ------------------------------------------------------------------ */
/*  Cross-tab synchronization via 'storage' event                      */
/* ------------------------------------------------------------------ */

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'notizz-storage' && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue);
        if (parsed?.state) {
          // Only merge defined data keys, never overwrite store action functions or defaults
          const dataKeys: Array<keyof NotizzState> = [
            'notes', 'folders', 'folderOrder', 'pinnedFolders', 'activeView',
            'theme', 'defaultFolder', 'sortField', 'sortDirection', 'checkboxSortMode',
            'useAbbreviations', 'swipeMode',
            'ncServerUrl', 'ncUsername', 'ncAppPassword', 'ncSyncMap', 'ncLastSync',
            'syncInterval', 'pendingDeletes', 'pendingTitleDeletes', 'pendingContentDeletes',
            'advancedToolsEnabled', 'showNextcloudSync', 'syncPaused', 'syncLogs',
            'enableHashtags', 'activeTag', 'syncCursor',
          ];
          const patch: Partial<NotizzState> = {};
          for (const key of dataKeys) {
            if (key in parsed.state && parsed.state[key] !== undefined) {
              (patch as Record<string, unknown>)[key] = parsed.state[key];
            }
          }
          useStore.setState(patch);
        }
      } catch {
        // ignore parse errors
      }
    }
  });
}
