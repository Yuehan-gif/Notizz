import { beforeEach, describe, expect, it, vi } from 'vitest';
import { legacyBlob, makeNote, openApp, resetDevice } from './helpers';

beforeEach(() => {
  vi.restoreAllMocks();
  resetDevice();
});

const journals = () => Object.keys(localStorage).filter((k) => k.startsWith('notizz-journal:'));

describe('Speichern und Laden', () => {
  it('findet Notizen und Einstellungen nach einem Neustart wieder', async () => {
    const app = await openApp();
    const id = app.useStore.getState().addNote({ title: 'Einkauf', content: '<p>Milch</p>' });
    app.useStore.getState().addFolder('Privat');
    app.useStore.getState().setTheme('light');
    await app.storage.flush();
    expect(app.storage.getSaveStatus()).toBe('saved');

    const again = await openApp();
    expect(again.notes()).toMatchObject([{ id, title: 'Einkauf', content: '<p>Milch</p>' }]);
    expect(again.useStore.getState()).toMatchObject({ folders: ['Privat'], theme: 'light' });
  });

  it('schreibt nur die geänderte Notiz', async () => {
    const app = await openApp();
    app.useStore.getState().importNotes([makeNote({ id: 'a', title: 'A' }), makeNote({ id: 'b', title: 'B' })], []);
    await app.storage.flush();

    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    app.useStore.getState().updateNote('a', { title: 'A2' });
    await app.storage.flush();
    expect(put.mock.calls.map(([value]) => (value as { id?: string }).id)).toEqual(['a']);
  });

  it('schreibt nichts, bevor geladen wurde', async () => {
    const app = await openApp();
    app.useStore.getState().addNote({ title: 'Da' });
    await app.storage.flush();

    vi.resetModules();
    const { useStore } = await import('@/store/useStore');
    useStore.getState().setTheme('light'); // würde sonst den leeren Stand sichern
    await useStore.persist.rehydrate();
    expect(useStore.getState().notes).toHaveLength(1);
  });
});

describe('Absturz', () => {
  it('holt eine Änderung zurück, die IndexedDB nicht mehr erreicht hat', async () => {
    const app = await openApp();
    app.useStore.getState().importNotes([makeNote({ id: 'a', content: 'alt' })], []);
    await app.storage.flush();

    vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(() => {
      throw new Error('App beendet');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    app.useStore.getState().updateNote('a', { content: 'neu' });
    expect(journals()).toHaveLength(1); // sofort, ohne zu warten
    await app.storage.flush();
    vi.restoreAllMocks();

    const again = await openApp();
    expect(again.notes()[0].content).toBe('neu');
    await again.storage.flush();
    expect(journals()).toHaveLength(0);

    const third = await openApp();
    expect(third.notes()[0].content).toBe('neu');
  });

  it('überschreibt neuere Daten nicht mit einem alten Eintrag', async () => {
    const app = await openApp();
    app.useStore.getState().importNotes([makeNote({ id: 'a', content: 'neuer', updatedAt: 5000 })], []);
    await app.storage.flush();
    localStorage.setItem('notizz-journal:alt', JSON.stringify({
      ts: 1, puts: [makeNote({ id: 'a', content: 'älter', updatedAt: 2000 })], deletes: [], meta: null,
    }));
    expect((await openApp()).notes()[0].content).toBe('neuer');
  });
});

describe('Speicherfehler', () => {
  it('meldet den Fehler und speichert, sobald es wieder geht', async () => {
    const app = await openApp();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(() => {
      throw new DOMException('voll', 'QuotaExceededError');
    });
    app.useStore.getState().addNote({ title: 'Wichtig' });
    await app.storage.flush();
    expect(app.storage.getSaveStatus()).toBe('failed');

    broken.mockRestore();
    await app.storage.flush();
    expect(app.storage.getSaveStatus()).toBe('saved');
    expect((await openApp()).notes()).toMatchObject([{ title: 'Wichtig' }]);
  });
});

describe('Umzug vom alten Speicher', () => {
  it('übernimmt alles und lässt die alten Daten liegen', async () => {
    const blob = legacyBlob(
      [makeNote({ id: 'b', title: 'Zwei', order: 1 }), makeNote({ id: 'a', title: 'Eins', order: 0 })],
      { folders: ['Arbeit'], folderOrder: ['Arbeit'], theme: 'light' },
    );
    localStorage.setItem('notizz-storage', blob);

    const app = await openApp();
    await app.storage.flush();
    expect(localStorage.getItem('notizz-storage')).toBe(blob);

    localStorage.removeItem('notizz-storage');
    const again = await openApp();
    expect(again.notes().map((n) => n.title)).toEqual(['Eins', 'Zwei']);
    expect(again.useStore.getState()).toMatchObject({ folders: ['Arbeit'], theme: 'light', trash: [] });
  });

  it('versteht auch sehr alte Stände', async () => {
    localStorage.setItem('notizz-storage', JSON.stringify({
      state: { notes: [{ id: 'x', content: '<p>Alt</p>', folder: '', updatedAt: 5, createdAt: 5 }], folders: [], sortOrder: 'oldest' },
      version: 1,
    }));
    const app = await openApp();
    expect(app.notes()).toMatchObject([{ id: 'x', title: '', content: '<p>Alt</p>', isPinned: false }]);
    expect(app.useStore.getState().sortDirection).toBe('asc');
  });

  it('rettet vollständige Notizen aus abgeschnittenen Daten', async () => {
    const full = legacyBlob([
      makeNote({ id: 'a', title: 'Mit "Zeichen" } ]', folder: 'Arbeit' }), makeNote({ id: 'b' }), makeNote({ id: 'c' }),
    ]);
    localStorage.setItem('notizz-storage', full.slice(0, full.indexOf('"id":"c"')));
    const app = await openApp();
    expect(app.notes().map((n) => n.id)).toEqual(['a', 'b']);
    expect(app.notes()[0].title).toBe('Mit "Zeichen" } ]');
    expect(app.useStore.getState().folders).toEqual(['Arbeit']);
  });

  it('meldet unlesbare Daten, statt leer zu starten', async () => {
    localStorage.setItem('notizz-storage', '{kaputt');
    const app = await openApp();
    expect(app.error).toBeInstanceOf(Error);
    app.useStore.getState().addNote({ title: 'x' });
    await app.storage.flush();
    expect(await (await app.getDb()).count('notes')).toBe(0);
    expect(localStorage.getItem('notizz-storage')).toBe('{kaputt');
  });
});
