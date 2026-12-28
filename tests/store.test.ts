import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeNote, openApp, resetDevice } from './helpers';

let app: Awaited<ReturnType<typeof openApp>>;
const state = () => app.useStore.getState();
const ids = () => state().notes.map((n) => n.id).sort();

beforeEach(async () => {
  vi.useRealTimers();
  resetDevice();
  app = await openApp();
});

// Otherwise an unfinished write would land in the next test's database
afterEach(() => app.storage.flush());

describe('Papierkorb', () => {
  it('bewahrt gelöschte Notizen auf und holt sie zurück', async () => {
    state().addFolder('Privat');
    state().importNotes([makeNote({ id: 'a', title: 'A', folder: 'Privat' })], []);
    state().deleteNotes(['a']);
    expect(ids()).toEqual([]);
    await app.storage.flush();

    app = await openApp();
    expect(state().trash).toMatchObject([{ id: 'a' }]);
    state().restoreFromTrash(['a']);
    expect(state().trash).toEqual([]);
    expect(state().notes[0]).toMatchObject({ id: 'a', folder: 'Privat' });
    expect(state().notes[0]).not.toHaveProperty('deletedAt');
  });

  it('hebt leere Notizen nicht auf', () => {
    state().importNotes([makeNote({ id: 'a', content: '<p></p>' })], []);
    state().deleteNotes(['a']);
    expect(state().trash).toEqual([]);
  });

  it('räumt erst nach 30 Tagen auf', () => {
    state().importNotes([makeNote({ id: 'a', title: 'A' })], []);
    state().deleteNotes(['a']);
    const day = 24 * 60 * 60 * 1000;
    const start = Date.now();
    vi.useFakeTimers({ now: start + 29 * day, toFake: ['Date'] });
    state().purgeExpiredTrash();
    expect(state().trash).toHaveLength(1);
    vi.setSystemTime(start + 31 * day);
    state().purgeExpiredTrash();
    expect(state().trash).toHaveLength(0);
  });

  it('nimmt beim Zurückholen die Löschung auf dem Server zurück', () => {
    const entry = { ncId: 7, etag: '', lastSyncedAt: 1 };
    app.useStore.setState({ showNextcloudSync: true, ncServerUrl: 'https://cloud.test', ncSyncMap: { a: entry } });
    state().importNotes([makeNote({ id: 'a', title: 'A' })], []);
    state().deleteNotes(['a']);
    expect(state()).toMatchObject({ pendingDeletes: [7], pendingTitleDeletes: ['a'], ncSyncMap: {} });
    state().restoreFromTrash(['a']);
    expect(state()).toMatchObject({ pendingDeletes: [], pendingTitleDeletes: [], ncSyncMap: { a: entry } });
  });

  it('merkt ohne Nextcloud keine Titel zum Löschen vor', () => {
    state().importNotes([makeNote({ id: 'a', title: 'Einkauf' })], []);
    state().deleteNotes(['a']);
    expect(state().pendingTitleDeletes).toEqual([]);
  });
});

describe('Ordner', () => {
  it('lässt sich nach dem Löschen wiederherstellen', () => {
    ['Eins', 'Zwei', 'Drei'].forEach(state().addFolder);
    state().toggleFolderPin('Zwei');
    state().importNotes([makeNote({ id: 'a', title: 'A', folder: 'Zwei' }), makeNote({ id: 'b', title: 'B' })], []);
    const removed = state().removeFolder('Zwei');
    expect(state().notes.every((n) => n.folder === '')).toBe(true);

    state().undoRemoveFolder(removed);
    expect(state()).toMatchObject({ folderOrder: ['Eins', 'Zwei', 'Drei'], pinnedFolders: ['Zwei'] });
    expect(state().notes.find((n) => n.id === 'a')?.folder).toBe('Zwei');
    expect(state().notes.find((n) => n.id === 'b')?.folder).toBe('');
  });
});

describe('Duplikate', () => {
  const head = 'Gleicher Anfang. '.repeat(40);
  const list = (checked: boolean) =>
    `<ul data-type="taskList"><li data-type="taskItem" data-checked="${checked}"><div><p>Milch</p></div></li></ul>`;

  it('entfernt nur vollständige Kopien, und nur in den Papierkorb', () => {
    state().addNote({ id: 'x1', title: 'Kopie', content: '<p>x</p>' });
    state().addNote({ id: 'x2', title: 'Kopie', content: '<p>x</p>' });
    state().addNote({ id: 'p1', title: 'Protokoll', content: `<p>${head}Montag</p>` });
    state().addNote({ id: 'p2', title: 'Protokoll', content: `<p>${head}Dienstag</p>` });
    state().addNote({ id: 'l1', title: 'Liste', content: list(true) });
    state().addNote({ id: 'l2', title: 'Liste', content: list(false) });

    const removed = state().deduplicateNotes();
    expect(removed).toHaveLength(1);
    expect(['x1', 'x2']).toContain(removed[0]);
    expect(state().notes).toHaveLength(5);
    expect(state().trash.map((n) => n.id)).toEqual(removed);
  });
});

describe('Import und Export', () => {
  it('übersteht einen Export mit Import auf einem neuen Gerät', async () => {
    state().addFolder('Leer');
    state().addFolder('Arbeit');
    const note = makeNote({
      id: 'a', title: 'A', content: '<p>Text</p>', folder: 'Arbeit', color: 'mint', isPinned: true,
      reminder: 99999, showCheckedItems: false, order: 3,
    });
    state().importNotes([note], []);
    const { currentBackupData } = await import('@/lib/backup');
    const file = new File([JSON.stringify(currentBackupData())], 'backup.json');

    resetDevice();
    app = await openApp();
    const { parseImportFiles } = await import('@/utils/noteImport');
    const { notes, folders } = await parseImportFiles([file] as unknown as FileList);
    expect(state().importNotes(notes, folders)).toEqual({ added: 1, skipped: 0 });
    expect(state().notes).toEqual([note]);
    expect(state().folderOrder).toEqual(['Leer', 'Arbeit']);
    // Zweimal importieren legt nichts doppelt an
    expect(state().importNotes(notes, folders)).toEqual({ added: 0, skipped: 1 });
  });

  it('überschreibt eine geänderte Notiz nicht', () => {
    state().importNotes([makeNote({ id: 'a', title: 'Neu' })], []);
    state().importNotes([makeNote({ id: 'a', title: 'Alt' })], []);
    expect(state().notes.map((n) => n.title).sort()).toEqual(['Alt', 'Neu']);
  });
});

describe('Backups', () => {
  it('sichert einmal am Tag und kann zurück', async () => {
    const { listBackups, restoreFromBackup, runDailyBackup } = await import('@/lib/backup');
    await runDailyBackup();
    expect(await listBackups()).toHaveLength(0); // leere App

    state().importNotes([makeNote({ id: 'a', title: 'Gut' })], []);
    await runDailyBackup();
    await runDailyBackup();
    expect(await listBackups()).toHaveLength(1);

    state().updateNote('a', { title: 'Kaputt' });
    await restoreFromBackup((await listBackups())[0]);
    expect(state().notes[0].title).toBe('Gut');

    // Der Stand davor ist ebenfalls gesichert
    const before = (await listBackups()).find((b) => b.reason === 'before-restore')!;
    expect(before.data.notes[0].title).toBe('Kaputt');
  });

  it('behält die letzten 7 Tage', async () => {
    const { listBackups, runDailyBackup } = await import('@/lib/backup');
    state().importNotes([makeNote({ id: 'a', title: 'A' })], []);
    vi.useFakeTimers({ toFake: ['Date'] });
    for (let day = 1; day <= 9; day++) {
      vi.setSystemTime(new Date(2026, 0, day, 12));
      await runDailyBackup();
    }
    const days = (await listBackups()).map((b) => new Date(b.createdAt).getDate());
    expect(days).toEqual([9, 8, 7, 6, 5, 4, 3]);
  });

  it('löscht mit „Alles löschen“ auch Papierkorb, Backups und alte Daten', async () => {
    const { listBackups, runDailyBackup } = await import('@/lib/backup');
    localStorage.setItem('notizz-storage', 'alt');
    state().importNotes([makeNote({ id: 'a', title: 'A' }), makeNote({ id: 'b', title: 'B' })], []);
    await runDailyBackup();
    state().deleteNotes(['a']);
    state().clearAllData();
    await app.storage.flush();
    await vi.waitFor(async () => expect(await listBackups()).toHaveLength(0));
    expect(localStorage.getItem('notizz-storage')).toBeNull();
    app = await openApp();
    expect([state().notes, state().trash]).toEqual([[], []]);
  });
});
