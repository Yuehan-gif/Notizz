import type { PersistStorage, StorageValue } from 'zustand/middleware';
import type { Note, PersistedState, TrashedNote } from '@/store/types';
import { DURABLE, getDb } from './db';
import {
  clearJournals, clearOwnJournal, readJournals, writeJournal, type Changes,
} from './journal';
import { LEGACY_KEY, parseLegacyBlob } from './legacy';

/**
 * Zustand persistence on IndexedDB with one record per note.
 *
 * Notes are immutable in the store, so comparing references is enough to find
 * what changed; only those records are written. A failed write is retried and
 * reported until it succeeds.
 */

export type SaveStatus = 'saved' | 'saving' | 'failed';

type AnyNote = Note | TrashedNote;
type Meta = Record<string, unknown>;

const META_KEY = 'app';
const RETRY_MS = 3000;
const KEEP_LEGACY_MS = 30 * 24 * 60 * 60 * 1000;

/** What IndexedDB is known to contain. Null until loaded: nothing may be written before that. */
let stored: { notes: Map<string, AnyNote>; meta: Meta } | null = null;
let latest: StorageValue<PersistedState> | null = null;
let staleJournals: string[] = [];
let flushing: Promise<void> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

/* ---------------------------- Save status ---------------------------- */

let status: SaveStatus = 'saved';
const listeners = new Set<() => void>();

function setStatus(next: SaveStatus) {
  if (status === next) return;
  status = next;
  listeners.forEach((listener) => listener());
}

export function subscribeSaveStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getSaveStatus = (): SaveStatus => status;

/* ------------------------------ Diffing ------------------------------ */

function splitState(value: StorageValue<PersistedState>): { notes: AnyNote[]; meta: Meta } {
  const { notes, trash, ...rest } = value.state;
  return { notes: [...notes, ...trash], meta: { ...rest, version: value.version } };
}

function findChanges(value: StorageValue<PersistedState>): Changes | null {
  if (!stored) return null;
  const next = splitState(value);

  const puts = next.notes.filter((note) => stored!.notes.get(note.id) !== note);
  const ids = new Set(next.notes.map((note) => note.id));
  const deletes = [...stored.notes.keys()].filter((id) => !ids.has(id));
  const metaChanged = Object.keys(next.meta).some((key) => next.meta[key] !== stored!.meta[key]);

  if (puts.length === 0 && deletes.length === 0 && !metaChanged) return null;
  return { puts, deletes, meta: metaChanged ? next.meta : null };
}

function markStored(changes: Changes) {
  if (!stored) return;
  changes.puts.forEach((note) => stored!.notes.set(note.id, note));
  changes.deletes.forEach((id) => stored!.notes.delete(id));
  if (changes.meta) stored.meta = changes.meta;
}

/* ------------------------------ Writing ------------------------------ */

async function commit(changes: Changes) {
  const db = await getDb();
  const tx = db.transaction(['notes', 'meta'], 'readwrite', DURABLE);
  const notes = tx.objectStore('notes');
  // A failing request also rejects tx.done, which is what we wait for
  const ignore = () => {};
  changes.puts.forEach((note) => notes.put(note).catch(ignore));
  changes.deletes.forEach((id) => notes.delete(id).catch(ignore));
  if (changes.meta) tx.objectStore('meta').put(changes.meta, META_KEY).catch(ignore);
  await tx.done;
}

async function flushLoop() {
  try {
    let changes: Changes | null;
    while (latest && (changes = findChanges(latest))) {
      await commit(changes);
      markStored(changes);
      channel?.postMessage(changes);
    }
    clearOwnJournal();
    clearJournals(staleJournals);
    staleJournals = [];
    setStatus('saved');
  } catch (error) {
    if (status !== 'failed') console.error('Notizen konnten nicht gespeichert werden:', error);
    setStatus('failed');
    retryTimer = setTimeout(() => void flush(), RETRY_MS);
  }
}

/** Write everything outstanding. Resolves when done or after a failed attempt. */
export function flush(): Promise<void> {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  flushing ??= flushLoop().finally(() => {
    flushing = null;
  });
  return flushing;
}

/* ------------------------------ Loading ------------------------------ */

function applyJournals(notes: Map<string, AnyNote>, meta: Meta): Meta {
  const { keys, entries } = readJournals();
  staleJournals = keys;
  let result = meta;
  for (const entry of entries) {
    for (const note of entry.puts) {
      const existing = notes.get(note.id);
      if (!existing || note.updatedAt >= existing.updatedAt) notes.set(note.id, note);
    }
    entry.deletes.forEach((id) => notes.delete(id));
    if (entry.meta) result = entry.meta;
  }
  return result;
}

const isTrashed = (note: AnyNote): note is TrashedNote => 'deletedAt' in note;

function joinState(notes: AnyNote[], meta: Meta): StorageValue<PersistedState> {
  const { version, ...rest } = meta;
  const sorted = [...notes].sort((a, b) => a.order - b.order || b.createdAt - a.createdAt);
  return {
    state: {
      ...rest,
      notes: sorted.filter((n) => !isTrashed(n)),
      trash: sorted.filter(isTrashed),
    } as PersistedState,
    version: Number(version),
  };
}

async function load(): Promise<StorageValue<PersistedState> | null> {
  const db = await getDb();
  const [notes, meta, migratedAt] = await Promise.all([
    db.getAll('notes'),
    db.get('meta', META_KEY) as Promise<Meta | undefined>,
    db.get('meta', 'migratedAt') as Promise<number | undefined>,
  ]);

  if (meta) {
    stored = { notes: new Map(notes.map((n) => [n.id, n])), meta };
    if (migratedAt && Date.now() - migratedAt > KEEP_LEGACY_MS) clearJournals([LEGACY_KEY]);

    const current = new Map(stored.notes);
    const currentMeta = applyJournals(current, meta);
    latest = joinState([...current.values()], currentMeta);
    if (staleJournals.length > 0) void flush();
    return latest;
  }

  // First start with IndexedDB: take over the old single entry, if there is one
  const raw = localStorage.getItem(LEGACY_KEY);
  if (raw) {
    const { state, version, salvaged } = parseLegacyBlob(raw);
    if (salvaged) await db.put('meta', raw, `damaged-${Date.now()}`);
    await db.put('meta', Date.now(), 'migratedAt');
    stored = { notes: new Map(), meta: {} };
    return { state: state as unknown as PersistedState, version };
  }

  stored = { notes: new Map(), meta: {} };
  return null;
}

export const persistStorage: PersistStorage<PersistedState> = {
  getItem: load,
  setItem: (_name, value) => {
    if (!stored) return;
    latest = value;
    const changes = findChanges(value);
    if (!changes) return;
    writeJournal(changes);
    if (status !== 'failed') setStatus('saving');
    void flush();
  },
  removeItem: () => {},
};

/** Remove every leftover copy of old data. Used when the user erases everything. */
export async function eraseLeftovers() {
  clearJournals([LEGACY_KEY]);
  const db = await getDb();
  await db.clear('backups');
  for (const key of await db.getAllKeys('meta')) {
    if (key !== META_KEY) await db.delete('meta', key);
  }
}

/* ----------------------------- Other tabs ---------------------------- */

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('notizz');

/** Pass on what other tabs have saved. */
export function onExternalChange(apply: (changes: Changes) => void) {
  channel?.addEventListener('message', (event: MessageEvent<Changes>) => {
    if (!stored) return;
    markStored(event.data);
    apply(event.data);
  });
}
