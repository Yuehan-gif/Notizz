import type { Note, PersistedState } from './types';

export const STORE_VERSION = 17;

// Old versions have shapes that no current type describes
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;

/** Fill in whatever a stored or recovered note is missing. */
export function completeNote(raw: AnyRecord, order: number): Note {
  const now = Date.now();
  return {
    ...raw,
    id: String(raw.id),
    title: raw.title ?? '',
    content: raw.content ?? '',
    folder: raw.folder ?? '',
    isArchived: !!raw.isArchived,
    isPinned: !!raw.isPinned,
    color: raw.color ?? 'default',
    createdAt: Number(raw.createdAt) || now,
    updatedAt: Number(raw.updatedAt) || now,
    showCheckedItems: raw.showCheckedItems ?? true,
    order,
    manualOrder: !!raw.manualOrder,
    reminder: raw.reminder ?? null,
    reminderFired: !!raw.reminderFired,
    conflict: raw.conflict ?? null,
  };
}

/** Bring stored state of any older version up to STORE_VERSION. */
export function migrate(persisted: unknown, version: number): PersistedState {
  const state = persisted as AnyRecord;

  if (version < 2) {
    // Backfill title on every note
    if (Array.isArray(state.notes)) {
      state.notes = state.notes.map((n: AnyRecord) => ({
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
      state.notes = state.notes.map((n: AnyRecord) => ({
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
  }

  if (version < 13) {
    if (Array.isArray(state.notes)) {
      state.notes = state.notes.map((n: AnyRecord) => ({
        ...n,
        reminder: n.reminder ?? null,
        reminderFired: n.reminderFired ?? false,
      }));
    }
  }

  if (version < 14) {
    if (Array.isArray(state.notes)) {
      state.notes = state.notes.map((n: AnyRecord) => ({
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

  if (version < 17) {
    // One record per note now: array order is gone, so ties in `order` must be resolved
    state.notes = [...(state.notes ?? [])]
      .sort((a: AnyRecord, b: AnyRecord) => (a.order ?? 0) - (b.order ?? 0))
      .map(completeNote);
    state.trash = state.trash ?? [];
    delete state.activeView;
    delete state.activeTag;
  }

  return state as PersistedState;
}
