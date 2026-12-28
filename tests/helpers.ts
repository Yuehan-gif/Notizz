import { IDBFactory } from 'fake-indexeddb';
import { vi } from 'vitest';
import type { Note } from '@/store/types';

export function makeNote(patch: Partial<Note> & { id: string }): Note {
  return {
    title: '', content: '', folder: '', isArchived: false, isPinned: false, color: 'default',
    createdAt: 1000, updatedAt: 1000, showCheckedItems: true, order: 0, manualOrder: false,
    reminder: null, reminderFired: false, conflict: null, ...patch,
  };
}

/** Start the app's storage and store from scratch, like opening the app again. */
export async function openApp() {
  vi.resetModules();
  const { useStore } = await import('@/store/useStore');
  const storage = await import('@/lib/storage/persistStorage');
  const { getDb } = await import('@/lib/storage/db');
  let error: unknown;
  useStore.persist.setOptions({ onRehydrateStorage: () => (_state, e) => { error = e; } });
  await useStore.persist.rehydrate();
  return { useStore, storage, getDb, error, notes: () => useStore.getState().notes };
}

export function resetDevice() {
  globalThis.indexedDB = new IDBFactory();
  localStorage.clear();
}

export const legacyBlob = (notes: unknown[], extra = {}, version = 16) =>
  JSON.stringify({ state: { notes, folders: [], folderOrder: [], pinnedFolders: [], ...extra }, version });
