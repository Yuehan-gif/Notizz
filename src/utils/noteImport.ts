import { v4 as uuidv4 } from 'uuid';
import { Note } from '@/store/useStore';
import { escapeHtml } from '@/lib/utils';
import { parseGoogleKeepFiles } from './googleKeepImport';

export interface ImportResult {
  notes: Note[];
  folders: string[];
  type: 'notizz_export' | 'notizz_backup' | 'google_keep' | 'unknown';
}

interface ExportedNoteJson {
  id?: string;
  title?: string;
  content?: string;
  plainText?: string;
  folder?: string;
  isPinned?: boolean;
  isArchived?: boolean;
  color?: string;
  createdAt?: string | number;
  updatedAt?: string | number;
  showCheckedItems?: boolean;
  order?: number;
  manualOrder?: boolean;
  reminder?: number | null;
  reminderFired?: boolean;
}

/**
 * Universal JSON file parser for Notizz backups, Notizz JSON exports, and Google Keep Takeouts.
 */
export async function parseImportFiles(files: FileList): Promise<ImportResult> {
  const fileArray = Array.from(files);
  const jsonFiles = fileArray.filter((f) => f.name.toLowerCase().endsWith('.json'));

  if (jsonFiles.length === 0) {
    return { notes: [], folders: [], type: 'unknown' };
  }

  // Try parsing the first JSON file to detect structure
  let firstParsed: unknown;
  try {
    const firstText = await jsonFiles[0].text();
    firstParsed = JSON.parse(firstText);
  } catch {
    // Malformed JSON
  }

  // Case A: Notizz Full Backup object ({ notes: [...], folders: [...] })
  if (
    firstParsed &&
    typeof firstParsed === 'object' &&
    !Array.isArray(firstParsed) &&
    'notes' in firstParsed &&
    Array.isArray((firstParsed as { notes: unknown[] }).notes)
  ) {
    const backupObj = firstParsed as { notes: unknown[]; folders?: string[]; folderOrder?: string[] };
    const notes: Note[] = [];
    // folderOrder has the same names in the order the user chose
    const folderSet = new Set<string>([...(backupObj.folderOrder || []), ...(backupObj.folders || [])]);

    backupObj.notes.forEach((item, index) => {
      const parsedNote = convertToNote(item as ExportedNoteJson, index);
      if (parsedNote) {
        notes.push(parsedNote);
        if (parsedNote.folder) folderSet.add(parsedNote.folder);
      }
    });

    return { notes, folders: Array.from(folderSet), type: 'notizz_backup' };
  }

  // Case B: Notizz JSON Export array ([ { title, content, ... }, ... ])
  if (firstParsed && Array.isArray(firstParsed)) {
    const firstItem = firstParsed[0];
    const isNotizzExport =
      firstItem &&
      typeof firstItem === 'object' &&
      ('content' in firstItem || 'plainText' in firstItem || 'isPinned' in firstItem);

    if (isNotizzExport) {
      const importedNotes: Note[] = [];
      const folderSet = new Set<string>();

      for (const file of jsonFiles) {
        try {
          const text = await file.text();
          const arr = JSON.parse(text);
          if (Array.isArray(arr)) {
            arr.forEach((item, index) => {
              const note = convertToNote(item as ExportedNoteJson, importedNotes.length + index);
              if (note) {
                importedNotes.push(note);
                if (note.folder) folderSet.add(note.folder);
              }
            });
          }
        } catch {
          // ignore invalid file
        }
      }

      return { notes: importedNotes, folders: Array.from(folderSet), type: 'notizz_export' };
    }
  }

  // Case C: Single Keep Note or Multiple Keep Takeout JSON files
  const keepResult = await parseGoogleKeepFiles(files);
  return {
    notes: keepResult.notes,
    folders: keepResult.folders,
    type: keepResult.notes.length > 0 ? 'google_keep' : 'unknown',
  };
}

function convertToNote(raw: ExportedNoteJson, order: number): Note | null {
  if (!raw || typeof raw !== 'object') return null;

  const now = Date.now();
  let createdAt = now;
  if (typeof raw.createdAt === 'number') {
    createdAt = raw.createdAt;
  } else if (typeof raw.createdAt === 'string') {
    const parsed = Date.parse(raw.createdAt);
    if (!isNaN(parsed)) createdAt = parsed;
  }

  let updatedAt = createdAt;
  if (typeof raw.updatedAt === 'number') {
    updatedAt = raw.updatedAt;
  } else if (typeof raw.updatedAt === 'string') {
    const parsed = Date.parse(raw.updatedAt);
    if (!isNaN(parsed)) updatedAt = parsed;
  }

  let content = raw.content || '';
  if (!content && raw.plainText) {
    content = `<p>${escapeHtml(raw.plainText)}</p>`;
  }

  return {
    // Keeping the id lets a repeated import recognise the note
    id: typeof raw.id === 'string' && raw.id ? raw.id : uuidv4(),
    title: raw.title || '',
    content,
    folder: raw.folder || '',
    isArchived: !!raw.isArchived,
    isPinned: !!raw.isPinned,
    color: raw.color || 'default',
    createdAt,
    updatedAt,
    showCheckedItems: raw.showCheckedItems ?? true,
    order: raw.order ?? order,
    manualOrder: !!raw.manualOrder,
    reminder: typeof raw.reminder === 'number' ? raw.reminder : null,
    reminderFired: !!raw.reminderFired,
    conflict: null,
  };
}
