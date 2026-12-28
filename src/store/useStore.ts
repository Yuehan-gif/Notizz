'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { v4 as uuidv4 } from 'uuid';
import { duplicateKey, findDuplicateNotes } from '@/lib/duplicates';
import { isEmptyNote, normalizeContent, normalizeTitle, stripSyncTitleMarkers } from '@/lib/noteText';
import { eraseLeftovers, onExternalChange, persistStorage } from '@/lib/storage/persistStorage';
import { migrate, STORE_VERSION } from './migrate';
import type {
  CheckboxSortMode, Note, NotizzState, PersistedState, SwipeMode, SyncInterval, TransientKey, TrashedNote,
} from './types';

export type * from './types';

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

export const TRASH_DAYS = 30;
const TRASH_MS = TRASH_DAYS * 24 * 60 * 60 * 1000;

function moveToTrash(s: NotizzState, ids: Set<string>): Partial<NotizzState> {
  const removed = s.notes.filter((n) => ids.has(n.id));
  if (removed.length === 0) return {};

  const deletedAt = Date.now();
  const trashed: TrashedNote[] = removed
    .filter((n) => !isEmptyNote(n))
    .map((n) => ({ ...n, deletedAt, syncEntry: s.ncSyncMap[n.id] }));

  const patch: Partial<NotizzState> = {
    notes: s.notes.filter((n) => !ids.has(n.id)),
    trash: [...trashed, ...s.trash],
  };

  // Tell the sync what to delete on the server, but only if there is one
  if (s.showNextcloudSync && s.ncServerUrl) {
    const ncIds = removed.map((n) => s.ncSyncMap[n.id]?.ncId).filter((id) => id != null);
    const titles = removed.map((n) => normalizeTitle(n.title)).filter((t) => t && t !== 'untitled');
    const contents = removed.map((n) => normalizeContent(n.content)).filter(Boolean);
    patch.pendingDeletes = [...s.pendingDeletes, ...ncIds];
    patch.pendingTitleDeletes = [...s.pendingTitleDeletes, ...titles];
    patch.pendingContentDeletes = [...s.pendingContentDeletes, ...contents];
  }
  patch.ncSyncMap = Object.fromEntries(Object.entries(s.ncSyncMap).filter(([id]) => !ids.has(id)));
  return patch;
}

/* ------------------------------------------------------------------ */
/*  Store                                                              */
/* ------------------------------------------------------------------ */

export const useStore = create<NotizzState>()(
  persist(
    (set, get) => ({
      notes: [],
      trash: [],
      folders: [],
      folderOrder: [],
      pinnedFolders: [],
      activeView: 'all',
      searchQuery: '',
      theme: 'dark',
      language: 'en',
      defaultFolder: 'all',
      sortField: 'createdAt',
      sortDirection: 'desc',
      checkboxSortMode: 'stay' as CheckboxSortMode,
      useAbbreviations: false,
      swipeMode: 'both' as SwipeMode,
      enableHashtags: true,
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
          folder: get().folders.includes(get().activeView) ? get().activeView : '',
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

      deleteNotes: (ids) => set((s) => moveToTrash(s, new Set(ids))),
      deleteNote: (id) => get().deleteNotes([id]),

      restoreFromTrash: (ids) =>
        set((s) => {
          const wanted = new Set(ids);
          const restored = s.trash.filter((n) => wanted.has(n.id));
          const ncSyncMap = { ...s.ncSyncMap };
          const relinked = new Set<number>();

          const notes = restored.map(({ deletedAt: _, syncEntry, ...note }): Note => {
            // The remote copy still exists as long as its deletion is queued
            if (syncEntry && s.pendingDeletes.includes(syncEntry.ncId)) {
              ncSyncMap[note.id] = syncEntry;
              relinked.add(syncEntry.ncId);
            }
            return { ...note, folder: s.folders.includes(note.folder) ? note.folder : '' };
          });
          const titles = new Set(notes.map((n) => normalizeTitle(n.title)));
          const contents = new Set(notes.map((n) => normalizeContent(n.content)));

          return {
            notes: [...notes, ...s.notes],
            trash: s.trash.filter((n) => !wanted.has(n.id)),
            ncSyncMap,
            pendingDeletes: s.pendingDeletes.filter((id) => !relinked.has(id)),
            pendingTitleDeletes: s.pendingTitleDeletes.filter((t) => !titles.has(t)),
            pendingContentDeletes: s.pendingContentDeletes.filter((c) => !contents.has(c)),
          };
        }),

      deleteForever: (ids) => {
        const doomed = new Set(ids);
        set((s) => ({ trash: s.trash.filter((n) => !doomed.has(n.id)) }));
      },

      purgeExpiredTrash: () => {
        const cutoff = Date.now() - TRASH_MS;
        const expired = get().trash.filter((n) => n.deletedAt < cutoff);
        if (expired.length > 0) get().deleteForever(expired.map((n) => n.id));
      },

      togglePin: (id) =>
        set((s) => ({
          notes: s.notes.map((n) =>
            n.id === id ? { ...n, isPinned: !n.isPinned, updatedAt: Date.now() } : n,
          ),
        })),

      setArchived: (ids, isArchived) => {
        const wanted = new Set(ids);
        set((s) => ({
          notes: s.notes.map((n) =>
            wanted.has(n.id) ? { ...n, isArchived, updatedAt: Date.now() } : n,
          ),
        }));
      },

      reorderNotes: (ids, pin) => {
        const position = new Map(ids.map((id, index) => [id, index]));
        set((s) => ({
          notes: s.notes.map((n) => {
            const order = position.get(n.id);
            if (order === undefined) return n;
            const moved = { ...n, order, manualOrder: true };
            return n.id === pin?.id ? { ...moved, isPinned: pin.isPinned, updatedAt: Date.now() } : moved;
          }),
        }));
      },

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

      removeFolder: (name) => {
        const { notes, folderOrder, pinnedFolders } = get();
        const removed = {
          name,
          noteIds: notes.filter((n) => n.folder === name).map((n) => n.id),
          folderOrder,
          wasPinned: pinnedFolders.includes(name),
        };
        set((s) => ({
          folders: s.folders.filter((f) => f !== name),
          folderOrder: s.folderOrder.filter((f) => f !== name),
          pinnedFolders: s.pinnedFolders.filter((f) => f !== name),
          notes: s.notes.map((n) => (n.folder === name ? { ...n, folder: '' } : n)),
          activeView: s.activeView === name ? 'all' : s.activeView,
          defaultFolder: s.defaultFolder === name ? 'all' : s.defaultFolder,
        }));
        return removed;
      },

      undoRemoveFolder: ({ name, noteIds, folderOrder, wasPinned }) => {
        const ids = new Set(noteIds);
        set((s) =>
          s.folders.includes(name)
            ? {}
            : {
                folders: [...s.folders, name],
                folderOrder: [
                  ...folderOrder.filter((f) => f === name || s.folders.includes(f)),
                  ...s.folderOrder.filter((f) => !folderOrder.includes(f)),
                ],
                pinnedFolders: wasPinned ? [...s.pinnedFolders, name] : s.pinnedFolders,
                notes: s.notes.map((n) =>
                  ids.has(n.id) && !n.folder ? { ...n, folder: name } : n,
                ),
              },
        );
      },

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
            trash: s.trash.map((n) =>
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
      toggleHashtags: () => set((s) => ({ enableHashtags: !s.enableHashtags })),
      setEditingNoteId: (id) => set({ editingNoteId: id }),
      setLanguage: (language) => set({ language }),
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
        set((s) => moveToTrash(s, new Set(s.notes.filter((n) => n.isArchived).map((n) => n.id)))),
      clearAllData: () => {
        set({
          notes: [],
          trash: [],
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
          defaultFolder: 'all',
          searchQuery: '',
        });
        void eraseLeftovers();
      },

      /* ---- Import ---- */

      importNotes: (newNotes, newFolders) => {
        const { notes } = get();
        const knownIds = new Set(notes.map((n) => n.id));
        const knownKeys = new Set(notes.map(duplicateKey));
        const added: Note[] = [];

        for (const note of newNotes) {
          const key = duplicateKey(note);
          if (knownKeys.has(key)) continue;
          // Same note with different text: keep both versions
          const id = knownIds.has(note.id) ? uuidv4() : note.id;
          knownIds.add(id);
          knownKeys.add(key);
          added.push({ ...note, id });
        }

        const addedIds = new Set(added.map((n) => n.id));
        set((s) => ({
          notes: [...s.notes, ...added],
          trash: s.trash.filter((n) => !addedIds.has(n.id)),
          folders: [...new Set([...s.folders, ...newFolders])],
          folderOrder: [...new Set([...s.folderOrder, ...newFolders])],
        }));
        return { added: added.length, skipped: newNotes.length - added.length };
      },

      deduplicateNotes: () => {
        const { notes, ncSyncMap } = get();
        const copies = findDuplicateNotes(notes, (id) => id in ncSyncMap).map((n) => n.id);
        if (copies.length > 0) {
          set((s) => {
            const patch = moveToTrash(s, new Set(copies));
            return {
              ...patch,
              // The kept note must not be deleted remotely because it looks like its copy
              pendingTitleDeletes: s.pendingTitleDeletes,
              pendingContentDeletes: s.pendingContentDeletes,
              notes: patch.notes?.map((n) => {
                const title = stripSyncTitleMarkers(n.title);
                return title === n.title.trim() ? n : { ...n, title };
              }),
            };
          });
        }
        return copies;
      },

      restoreBackup: (data) =>
        set((s) => {
          const ids = new Set(data.notes.map((n) => n.id));
          return {
            notes: data.notes,
            trash: data.trash,
            folders: data.folders,
            folderOrder: data.folderOrder,
            pinnedFolders: data.pinnedFolders,
            ncSyncMap: Object.fromEntries(Object.entries(s.ncSyncMap).filter(([id]) => ids.has(id))),
            activeView: 'all',
            defaultFolder: data.folders.includes(s.defaultFolder) ? s.defaultFolder : 'all',
          };
        }),
    }),
    {
      name: 'notizz-storage',
      storage: persistStorage,
      version: STORE_VERSION,
      // Started by useHydration, so that load errors can be shown
      skipHydration: true,
      migrate,
      partialize: (state): PersistedState => {
        const transient: Record<TransientKey, true> = {
          activeView: true, searchQuery: true, editingNoteId: true,
          syncStatus: true, syncError: true, syncProgress: true,
        };
        return Object.fromEntries(
          Object.entries(state).filter(([key, value]) => !(key in transient) && typeof value !== 'function'),
        ) as unknown as PersistedState;
      },
    },
  ),
);

/* ------------------------------------------------------------------ */
/*  Changes saved by other tabs                                        */
/* ------------------------------------------------------------------ */

onExternalChange(({ puts, deletes, meta }) => {
  useStore.setState((s) => {
    const all = new Map<string, Note | TrashedNote>([...s.notes, ...s.trash].map((n) => [n.id, n]));
    puts.forEach((n) => all.set(n.id, n));
    deletes.forEach((id) => all.delete(id));
    const { version: _, ...settings } = meta ?? {};
    return {
      ...settings,
      notes: [...all.values()].filter((n) => !('deletedAt' in n)),
      trash: [...all.values()].filter((n): n is TrashedNote => 'deletedAt' in n),
    };
  });
});
