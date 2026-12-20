import { Note } from '@/store/useStore';
import { stripHtml } from '@/lib/utils';

/* ------------------------------------------------------------------ */
/*  Export Types                                                        */
/* ------------------------------------------------------------------ */

interface ExportedNote {
  title: string;
  content: string;
  plainText: string;
  folder: string;
  isPinned: boolean;
  isArchived: boolean;
  color: string;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/*  JSON Export                                                         */
/* ------------------------------------------------------------------ */

export function exportNotesAsJson(notes: Note[]): void {
  const exportData: ExportedNote[] = notes.map((note) => ({
    title: note.title || '',
    content: note.content || '',
    plainText: stripHtml(note.content),
    folder: note.folder || '',
    isPinned: note.isPinned,
    isArchived: note.isArchived,
    color: note.color || 'default',
    createdAt: new Date(note.createdAt).toISOString(),
    updatedAt: new Date(note.updatedAt).toISOString(),
  }));

  const json = JSON.stringify(exportData, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  downloadBlob(blob, `notizz-export-${formatDate()}.json`);
}

/* ------------------------------------------------------------------ */
/*  Markdown Export                                                     */
/* ------------------------------------------------------------------ */

export function exportNotesAsMarkdown(notes: Note[]): void {
  const sections = notes.map((note) => {
    const title = note.title || 'Untitled';
    const plainText = stripHtml(note.content) || '(empty)';
    const meta = [
      `folder: ${note.folder || '(none)'}`,
      `pinned: ${note.isPinned ? 'yes' : 'no'}`,
      `archived: ${note.isArchived ? 'yes' : 'no'}`,
      `color: ${note.color || 'default'}`,
      `created: ${new Date(note.createdAt).toISOString()}`,
      `updated: ${new Date(note.updatedAt).toISOString()}`,
    ].join('\n');

    return `# ${title}\n\n<!--\n${meta}\n-->\n\n${plainText}`;
  });

  const markdown = sections.join('\n\n---\n\n');
  const blob = new Blob([markdown], { type: 'text/markdown' });
  downloadBlob(blob, `notizz-export-${formatDate()}.md`);
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 100);
}

function formatDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
