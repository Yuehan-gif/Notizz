import { currentBackupData } from '@/lib/backup';
import { dateStamp, saveFile } from '@/lib/saveFile';
import { stripHtml } from '@/lib/utils';
import { useStore } from '@/store/useStore';

/** Complete backup: notes with all their settings, folders and trash. */
export function exportNotesAsJson(): Promise<void> {
  const json = JSON.stringify(currentBackupData(), null, 2);
  return saveFile(`notizz-export-${dateStamp()}.json`, json, 'application/json');
}

/** Readable copy of all notes. */
export function exportNotesAsMarkdown(): Promise<void> {
  const sections = useStore.getState().notes.map((note) => {
    const meta = [
      `Ordner: ${note.folder || '(keiner)'}`,
      `Angepinnt: ${note.isPinned ? 'ja' : 'nein'}`,
      `Archiviert: ${note.isArchived ? 'ja' : 'nein'}`,
      `Erstellt: ${new Date(note.createdAt).toISOString()}`,
      `Geändert: ${new Date(note.updatedAt).toISOString()}`,
    ].join('\n');
    const text = stripHtml(note.content) || '(leer)';
    return `# ${note.title || 'Ohne Titel'}\n\n<!--\n${meta}\n-->\n\n${text}`;
  });
  return saveFile(`notizz-export-${dateStamp()}.md`, sections.join('\n\n---\n\n'), 'text/markdown');
}
