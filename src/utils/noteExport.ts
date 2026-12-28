import { currentBackupData } from '@/lib/backup';
import { t } from '@/lib/i18n';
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
      `${t('Folder')}: ${note.folder || t('(none)')}`,
      `${t('Pinned')}: ${t(note.isPinned ? 'yes' : 'no')}`,
      `${t('Archived')}: ${t(note.isArchived ? 'yes' : 'no')}`,
      `${t('Created')}: ${new Date(note.createdAt).toISOString()}`,
      `${t('Changed')}: ${new Date(note.updatedAt).toISOString()}`,
    ].join('\n');
    const text = stripHtml(note.content) || t('(empty)');
    return `# ${note.title || t('Untitled')}\n\n<!--\n${meta}\n-->\n\n${text}`;
  });
  return saveFile(`notizz-export-${dateStamp()}.md`, sections.join('\n\n---\n\n'), 'text/markdown');
}
